import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {assignmentId,TYPE_TABLE,typeRegistry,typeOptions} from '../engine/object-registry.mjs';
import {compileBookTypes} from '../engine/worldbook-types.mjs';
import {characterOriginChanges} from '../engine/character-identity.mjs';
import {createRecordSource} from '../engine/record-source.mjs';
import {compileRecordRoutes,renderRecordRoutes} from '../engine/record-macros.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';

const place='T_STATIC_PLACES',scene='T_DYN_SCENE_SPACE',dossier='T_CHAR_DOSSIER',entity='T_SYS_ENTITIES';
const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known'])),metadata:{}});
const type=(id,parents=[],capabilities=[])=>({kind:'type',id,data:{label:id,parents,capabilities}});
const assignment=(recordId,types,table=place)=>({kind:'assignment',id:recordId,data:{table,recordId,types}});
const port=type('码头',['地点'],['靠泊']),dock=assignment('dock',['码头']);
const requires={types:['地点','码头'],capabilities:['靠泊']};
const stage={name:'可靠泊',mode:'membership',table:place,subject:'scene',requires};
const matching={name:'泊位',mode:'value',table:place,subject:'matching',requires,field:'name'};
function story(){
 const scope={world_ref:'w',branch_ref:'b',session_ref:'s',scene_ref:'here'};
 const schema=Object.fromEntries(catalog.tables.map(t=>[t.id,t]));
 const tables={
  [place]:{dock:row({name:'东港',fixed_layout:'长堤'}),west:row({name:'西港'}),private:row({name:'隐藏',lock_level:'L2'})},
  [scene]:{here:row({name:'入港',place_ref:'dock'})},
  [TYPE_TABLE]:{
   definitions:row({entry:[{id:'地点',label:'地点',parents:[],capabilities:['通行']}]}),
   [assignmentId(place,'dock')]:row({entry:{table:place,recordId:'dock',types:['地点']}})
  }
 };
 return {state:{schema,tables,runtime:{scope}},revision:1};
}
const denied=(table,recordId,field)=>row({owner_table:table,owner_row_uuid:recordId,owner_field:field,
 permission:'read',decision:'deny',audience_kind:'public',value_state:'known'});

test('book memberships extend existing assignments on an isolated projection and vanish without changing the story',()=>{
 const snapshot=story(),before=JSON.stringify(snapshot);
 assert.equal(compileBookTypes([{kind:'formula'}])(snapshot),snapshot);
 const projected=compileBookTypes([dock,port,assignment('west',['码头'])])(snapshot);
 assert.equal(projected.state.tables,snapshot.state.tables);
 const source=createRecordSource(projected);
 assert.equal(source.membership(stage),true);
 assert.deepEqual(source.resolve(matching),['dock','west']);
 assert.deepEqual(typeOptions(projected.state).capabilities,['通行','靠泊']);
 assert.deepEqual([...typeRegistry(projected.state).assignments(place)].map(a=>a.types),[['地点','码头'],['码头']]);
 assert.equal(createRecordSource(snapshot).membership(stage),null);
 assert.deepEqual(createRecordSource(snapshot).resolve(matching),[]);
 assert.equal(JSON.stringify(projected),before);
 assert.equal(JSON.stringify(snapshot),before);
 assert.equal(createRecordSource(structuredClone(projected)).membership(stage),null);
});

test('a scene gate and type-filtered template share the same visible objects without opening locked rows or fields',async()=>{
 const source=story(),tables=source.state.tables;
 const view=compileBookTypes([port,dock,assignment('private',['码头']),assignment('missing',['码头'])]);
 const plan=compileRecordRoutes({
  macros:[stage,matching],commands:[],templates:[{name:'现状',enabled:true,ruleRef:'可用',template:'通过 {{泊位}}'}],
  rules:[{name:'可用',id:'可用',when:{all:[{macro:'可靠泊',compare:'eq',value:'是'}]}}]
 },new Map());
 async function render(){
  const snapshot=view(source);
  return (await renderRecordRoutes(plan,{snapshot,current:()=>true,
   queries:(options,frame,cell)=>createWorkspaceQueries({...options,select:async f=>f(frame)},cell)})).text;
 }
 assert.equal(await render(),'通过 东港');
 assert.equal(typeRegistry(view(source).state).describe(place,'private'),null);
 tables.M_ACCESS_RULES={scope:denied(scene,'here','place_ref')};
 assert.equal(await render(),'');
 tables.M_ACCESS_RULES={field:denied(place,'dock','fixed_layout')};
 assert.equal(createRecordSource(view(source)).cell(place,'dock','fixed_layout'),null);
 assert.equal(await render(),'通过 东港');
 tables.M_ACCESS_RULES={scope:denied(place,'dock','')};
 assert.equal(await render(),'');
 assert.equal(createRecordSource(view(source)).membership(stage),null);
});

test('live aliases use the canonical dossier, and missing story data cannot copy over from another projection',()=>{
 const first=story(),{tables,runtime}=first.state;
 runtime.scope.playerBinding={database:true,entityId:'actor',dossierId:'home'};
 tables[dossier]={home:row({name:'船长'})};
 for(const change of characterOriginChanges({entityId:'actor',dossierId:'home',originId:'link'}))
  (tables[change.tableId]??={})[change.recordId]=row(change.values);
 const captain=type('船员',[],['掌舵']);
 const enabled=compileBookTypes([captain,assignment('actor',['船员'],entity)]);
 const person={table:dossier,subject:'player',requires:{capabilities:['掌舵']}};
 const projected=enabled(first),read=createRecordSource(projected);
 assert.equal(read.membership(person),true);
 assert.equal(read.membership({...person,table:entity}),true);
 assert.deepEqual([...typeRegistry(projected.state).assignments(dossier)].map(a=>a.recordId),['home']);
 assert.equal(createRecordSource(enabled(story())).membership(person),null);
 assert.equal(createRecordSource(first).membership(person),null);
});

test('type graphs and references are checked per story, including hidden or unbound coordinates',()=>{
 const source=story(),before=JSON.stringify(source);
 for(const [rows,code] of [
  [[type('地点')],'TYPE_DUPLICATE'],[[type('a',['b']),type('b',['a'])],'TYPE_CYCLE'],
  [[port,assignment('missing',['失效'])],'TYPE_REFERENCE'],[[type('子',['失效'])],'TYPE_REFERENCE'],
  [[dock,port,assignment('dock',['地点'])],'TYPE_DUPLICATE'],[[type('bad.name')],'TYPE_KEY'],
  [[{...port,data:{...port.data,id:'替换'}}],'TYPE_SCHEMA'],[[{...dock,data:{...dock.data,write:true}}],'TYPE_SCHEMA']
 ])assert.throws(()=>compileBookTypes(rows)(source),{code});
 assert.equal(JSON.stringify(source),before);
 delete source.state.tables[TYPE_TABLE];
 assert.throws(()=>compileBookTypes([port])(source),{code:'TYPE_REFERENCE'});
 const view=compileBookTypes([port,type('地点'),dock])(source);
 assert.equal(createRecordSource(view).membership(stage),true);
 assert.equal(source.state.tables[TYPE_TABLE],undefined);
});

test('layered definitions can depend on one another without repairing stale story bindings',()=>{
 const source=story(),base=compileBookTypes([port,dock])(source);
 const extra=compileBookTypes([type('船坞',['码头'],['维修']),assignment('dock',['船坞'])])(base);
 const repairs={...stage,requires:{capabilities:['维修']}};
 assert.equal(createRecordSource(base).membership(repairs),null);
 assert.equal(createRecordSource(extra).membership(repairs),true);
 assert.deepEqual([...typeRegistry(extra.state).assignments(place)].map(a=>a.types),[['地点','码头','船坞']]);
 source.state.tables[TYPE_TABLE][assignmentId(place,'dock')].values.entry.types=['码头'];
 assert.throws(()=>compileBookTypes([port,dock])(source),{code:'TYPE_STORAGE'});
 const overlay=compileBookTypes([port])(source);
 assert.throws(()=>createRecordSource(overlay).membership(stage),{code:'TYPE_STORAGE'});
});

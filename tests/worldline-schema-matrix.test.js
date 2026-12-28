import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {worldlineFormSchemas,missingWorldlineSchemas,ensureWorldlineSchemas,worldlineFormTableId} from '../engine/worldline-schema.mjs';
import {createWorldlineMatrixReader} from '../engine/worldline-matrix.mjs';
import {defaultWorldlineConfig,worldlineValues,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';

const source={id:'world.schema',version:'1.0.0',characters:[{id:'hero',label:'主角',binding:'user',form:'hero'}],forms:[{id:'hero',label:'世界人物扩展',fields:[{id:'favor',label:'信任',type:'integer'},{id:'rank',label:'位阶',type:'enum',options:['低','高']},{id:'secret',label:'秘密',type:'text'}]}],resources:[],bindings:[],panels:[],blocks:[]};
function fixture(){
 const workspace=createWorldlineWorkspace();workspace.importPackage(source);const schemas=worldlineFormSchemas(source),tableId=worldlineFormTableId('world.schema','hero'),state={runtime:{scope:{}},schema:{T_CHAR_DOSSIER:{fields:[{key:'name',label:'名称',type:'TEXT'},{key:'life_stage',label:'阶段',type:'TEXT'},{key:'private_note',label:'私密',type:'TEXT',lock_level:'D'}]},[tableId]:schemas[0]},tables:{T_SYS_ENTITIES:{hero:{values:{name:'角色A',origin_record_ref:'origin'}}},M_FIELD_REFERENCES:{origin:{values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'hero',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier'}}},T_CHAR_DOSSIER:{dossier:{values:{name:'角色A',life_stage:'青年',private_note:'不可见'},states:{name:'known',life_stage:'known',private_note:'known'}}},[tableId]:{status:{values:{owner_ref:'hero',favor:12,rank:'高',secret:'界面秘密'},states:{owner_ref:'known',favor:'known',rank:'known',secret:'known'}}}}};
 state.schema[tableId].fields.find(row=>row.key==='secret').lock_level='D';const config={...defaultWorldlineConfig(),user_ref:'hero'};state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:worldlineValues(config)}};return {workspace,state,tableId,bundle:{state,contextKey:'synthetic',revision:3}};
}

test('world package forms become stable additive Matrix schemas and conflicting migrations fail',async()=>{
 const f=fixture(),schemas=worldlineFormSchemas(f.workspace.packDefinitions());assert.equal(schemas[0].id,f.tableId);assert.equal(schemas[0].fields.find(row=>row.key==='favor').type,'INTEGER');assert.equal(missingWorldlineSchemas({schema:{}},source).length,1);assert.equal(missingWorldlineSchemas(f.state,source).length,0);
 const changed=structuredClone(source);changed.forms[0].fields[0].type='text';assert.throws(()=>missingWorldlineSchemas(f.state,changed),{code:'WORLDLINE_SCHEMA_CONFLICT'});
 let call=null;const database={read:async()=>({state:{schema:{},tables:{}},revision:2,contextKey:'synthetic'}),commit:async input=>{call=input;return {...input,revision:3};}};const result=await ensureWorldlineSchemas(database,source);assert.equal(result.status,'committed');assert.equal(call.changes.length,0);assert.equal(call.schema.length,1);assert.equal(call.source.kind,'worldline-schema');
});

test('panel reader binds the basepoint user and returns only live declared readable fields',async()=>{
 const f=fixture(),reader=createWorldlineMatrixReader({workspace:f.workspace,read:async()=>f.bundle});assert.equal(await reader.resolveRole('character.hero'),'hero');const values=await reader.readFields({role:'character.hero',form:'hero',package_id:'world.schema',fields:['name','life_stage','favor','rank','secret','private_note']});assert.deepEqual(values,{name:'角色A',life_stage:'青年',favor:12,rank:'高'});assert(!JSON.stringify(values).includes('不可见'));assert(!JSON.stringify(values).includes('界面秘密'));
 const fields=await reader.describeRole('character.hero');assert(fields.some(row=>row.key==='favor'&&row.value===12));assert(!fields.some(row=>row.key==='secret'||row.key==='private_note'));
});

test('manual field rules share the package selector and retain dynamic fallback',()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.bind',version:'1.0.0',resources:[{id:'calm',kind:'portrait'},{id:'angry',kind:'portrait'}],bindings:[{role:'character.hero',default:true,use:'calm'}]});workspace.syncConfiguration({binding_rules:[{id:'mood',role:'character.hero',use:'portrait',field:'mood',operator:'equals',value:'愤怒',resource:'world.bind:angry',priority:1000,enabled:true}]});
 assert.equal(workspace.selectResource({role:'character.hero',use:'portrait',context:{fields:{mood:'愤怒'}}}).resource.id,'world.bind:angry');assert.equal(workspace.selectResource({role:'character.hero',use:'portrait',context:{fields:{mood:'平静'}}}).resource.id,'world.bind:calm');
});

test('basepoint prose protagonist is inherited without inventing a Matrix entity',async()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.prose',version:'1.0.0',characters:[{id:'hero',label:'主控',binding:'user'}],resources:[],bindings:[],panels:[],forms:[],blocks:[]});const bundle={state:{schema:{T_CHAR_DOSSIER:{fields:[{key:'name',type:'TEXT'}]}},tables:{},runtime:{scope:{}}}},reader=createWorldlineMatrixReader({workspace,read:async()=>bundle,getStoryBinding:()=>({sourceMode:'prose',name:'基点主控',book:'基点书',uid:3})});assert.deepEqual(await reader.readFields({role:'character.hero',fields:['name','life_stage']}),{name:'基点主控'});assert.equal(await reader.resolveRole('character.hero'),'');assert.equal((await reader.describeRole('character.hero'))[0].value,'基点主控');
});

test('L07 local form references use the owning Matrix table, including forward and qualified targets',()=>{
 const first={id:'queue',label:'队列',fields:[
  {id:'spot',label:'场地',type:'ref',ref:'place'},
  {id:'other',label:'备选',type:'ref',ref:'world.schema:place'},
  {id:'owner',label:'人员',type:'ref',ref:'T_SYS_ENTITIES'}]};
 const pack={...source,characters:[],forms:[first,{id:'place',label:'场地',fields:[]}]};
 const fields=worldlineFormSchemas(pack)[0].fields;
 const ref=worldlineFormTableId(pack.id,'place');
 assert.deepEqual(fields.slice(2).map(f=>f.ref),[ref,ref,'T_SYS_ENTITIES']);
 assert.equal(first.fields[0].ref,'place');
});
test('L07 a panel resolves its own local character even if another book declares the same alias',async()=>{
 const f=fixture();
 f.workspace.importPackage({...source,id:'world.neighbor',characters:[{id:'hero',binding:'entity',entity_ref:'stranger'}]});
 const reader=createWorldlineMatrixReader({workspace:f.workspace,read:async()=>f.bundle});
 assert.deepEqual(await reader.readFields({role:'character.hero',form:'hero',package_id:source.id,fields:['favor','secret']}),{favor:12});
 assert.throws(()=>f.workspace.roleDefinition('character.hero'),{code:'WORLDLINE_ROLE_AMBIGUOUS'});
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './workspace-fixture.mjs';
import {characterOriginValues} from '../engine/character-identity.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {readFieldHistory} from '../engine/field-history.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {indexedAtlas} from '../tables/matrix-atlas-index.mjs';

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES';
const set=(tableId,recordId,values)=>({tableId,recordId,values});
const remove=(tableId,recordId)=>({tableId,recordId,remove:true});
const rename=(id,name)=>set(D,id,{name});
const idOf=(table,id)=>table+'#'+id;
const archived=(snapshot,op)=>Object.values(snapshot.state.tables.X_ATLAS_WRITE_QUEUE)
 .map(r=>r.values).filter(v=>v.operation_id===op).map(v=>[idOf(v.source_table,v.source_record_id),v.change_kind,v.status]).sort();
function setup(e){
 const register=id=>e.registerTable(id,catalog.tables.find(t=>t.id===id).fields);
 for(const id of [D,E,R])register(id);
 e.declareField(D,{key:'scope_branch_id',type:'TEXT'});
 for(const [id,name]of [['a','甲'],['b','乙'],['c','丙']])e.newRecord(D,{name},id);
 e.newRecord(E,{kind:'character',origin_record_ref:'link'},'actor');
 e.set([E,'actor','name',[]],'甲','derived');
 e.newRecord(R,characterOriginValues('actor','a'),'link');
 register('T_SYS_CHANGE_LOG');register('M_TYPED_VALUES');
}
async function request(host,operationId,changes){
 const {revision,contextKey}=await host.readDatabase();
 return {operationId,expectedRevision:revision,contextKey,changes};
}

test('same-coordinate edits preserve business history but archive the surviving rows once, including a derived actor',async()=>{
 const {host,create,storage,owner}=await fixture(setup);
 const changes=[rename('a','甲一'),rename('a','甲二'),remove(D,'b'),rename('b','乙二'),rename('c','丙二'),remove(D,'c')];
 const input=await request(host,'names',changes),before=structuredClone(input);
 const result=await host.commitDatabase(input);
 assert.deepEqual(input,before);
 assert.equal(result.receipt.result.changed,6);
 assert.deepEqual(archived(result,'names'),[
  [D+'#a','upsert','archived'],[D+'#b','upsert','archived'],[D+'#c','remove','archived'],[E+'#actor','upsert','archived']
 ]);
 assert.equal(result.state.tables[E].actor.values.name,'甲二');
 assert.equal(result.state.tables[E].actor.states.name,'derived');
 assert.deepEqual(readFieldHistory(result.state,{tableId:D,recordId:'a',field:'name'}).map(row=>row.after),['甲一','甲二']);
 const cold=create(),snapshot=await cold.readDatabase(),index=indexedAtlas(snapshot),truth=createMatrixAtlas(snapshot);
 for(const id of [D+'#a',D+'#b',E+'#actor']){
  assert.equal(index.detail(id).record.keys.name,truth.detail(id).record.keys.name);
 }
 assert.equal(snapshot.state.tables.X_ATLAS_INDEX[D+'#c'],undefined);
 const head=await storage.stat(owner);
 const replay=await cold.commitDatabase(input);
 assert.equal(replay.receipt.replayed,true);
 assert.deepEqual(await storage.stat(owner),head);
 assert.deepEqual(archived(replay,'names'),archived(result,'names'));
});

test('final binding wins over change order and unmodified derived names need no index update',async()=>{
 const {host}=await fixture(setup);
 const changes=[rename('b','乙二'),set(R,'link',{target_row_uuid:'b'}),remove(D,'a')];
 const result=await host.commitDatabase(await request(host,'move',changes));
 assert.equal(indexedAtlas(result).detail(E+'#actor').record.keys.name,'乙二');
 assert.equal(result.receipt.result.changed,3);
 assert.equal(archived(result,'move').length,4);
 const unchanged=await host.commitDatabase(await request(host,'again',[rename('b','乙二')]));
 assert.deepEqual(archived(unchanged,'again'),[[D+'#b','upsert','archived']]);
});

test('source removal, hidden targets and an earlier forbidden action cannot be masked by later operations',async()=>{
 const {host,storage,owner}=await fixture(setup);
 const before=await storage.stat(owner);
 const attempts=[
  [[set(E,'actor',{name:'forged'}),remove(E,'actor')],'DERIVED_WRITE'],
  [[remove(D,'a')],'ATLAS_ORIGIN_INVALID'],
  [[remove(R,'link')],'ATLAS_ORIGIN_INVALID'],
  [[set(R,'link',{owner_row_uuid:'another'})],'ATLAS_ORIGIN_INVALID'],
  [[set(R,'link',{target_field:'true_name'})],'ATLAS_ORIGIN_INVALID'],
  [[set(D,'b',{scope_branch_id:'other'}),set(R,'link',{target_row_uuid:'b'})],'ATLAS_ORIGIN_INVALID']
 ];
 for(const [changes,code]of attempts){
  await assert.rejects(host.commitDatabase(await request(host,'refused',changes)),{code});
  assert.deepEqual(await storage.stat(owner),before);
 }
});

test('an unrelated legacy orphan never blocks a new edit or reinitializes the atlas',async()=>{
 const {host,edit}=await fixture(e=>{
  setup(e);e.newRecord(E,{kind:'character',origin_record_ref:'old-link'},'legacy');
 });
 const before=await host.readDatabase();
 const result=await edit({left:77});
 assert.deepEqual(archived(result,result.receipt.operation_id),[['T#a','upsert','archived']]);
 assert.deepEqual(result.state.tables.X_ATLAS_INDEX[D+'#a'],before.state.tables.X_ATLAS_INDEX[D+'#a']);
});

test('recreating the same entity with an unchanged link restores its summary; removing the owner cannot leave the link behind',async()=>{
 const {host}=await fixture(setup);
 const result=await host.commitDatabase(await request(host,'rebuild',[
  remove(E,'actor'),set(E,'actor',{kind:'character',origin_record_ref:'link'})
 ]));
 assert.equal(result.state.tables[E].actor.values.name,'甲');
 assert.equal(result.state.tables[E].actor.states.name,'derived');
 assert.deepEqual(archived(result,'rebuild'),[[E+'#actor','upsert','archived']]);
 await assert.rejects(host.commitDatabase(await request(host,'detach',[remove(E,'actor')])),{code:'ATLAS_ORIGIN_INVALID'});
 const deleted=await host.commitDatabase(await request(host,'remove',[remove(E,'actor'),remove(R,'link')]));
 assert.deepEqual(archived(deleted,'remove'),[[R+'#link','remove','archived'],[E+'#actor','remove','archived']]);
});

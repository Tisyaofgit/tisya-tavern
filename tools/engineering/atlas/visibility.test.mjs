import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {selectPerson} from './origins.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=path=>import(pathToFileURL(resolve(root,path)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {matrixRecordVisible,matrixFieldVisible}=await load('engine/prompt-boundary.mjs')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {createMatrixAtlas}=await load('tables/matrix-atlas.js')
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const engine=new Runtime(initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))))
const api={characterOrigin,matrixRecordVisible,matrixFieldVisible}
for(const lock of ['L1','L2','L3']){
 const name='Public'+lock
 engine.newRecord(D,{name,true_name:'PRIVATE_TRUE_'+lock,true_name_lock:lock},lock)
 for(const change of characterOriginChanges({entityId:'e'+lock,dossierId:lock,originId:'r'+lock}))
  engine.newRecord(change.tableId,change.values,change.recordId)
 engine.set([E,'e'+lock,'name',[]],name,'derived')
}
function sample(){
 const keys=[D,E,R]
 const pick=obj=>structuredClone(Object.fromEntries(keys.map(k=>[k,obj[k]])))
 return {schema:pick(engine.data.schema),tables:pick(engine.data.tables),runtime:{scope:{branch_ref:'main'}}}
}
const read=(state,entity='eL3',role='reader')=>selectPerson(state,api,role,entity)?.card??null
const original=state=>createMatrixAtlas({state,revision:1},{scope:{branch_ref:'main',audience:'reader'}})
test('pinned reader projection control finds three locked values, restricted window receives none',()=>{
 const state=sample(),before=structuredClone(state)
 assert.equal(original(state).list({query:'PRIVATE_TRUE_'}).items.length,3)
 for(const lock of ['L1','L2','L3']){
  const name='Public'+lock
  assert.deepEqual(read(state,'e'+lock,'author'),{name,trueName:'PRIVATE_TRUE_'+lock})
  assert.deepEqual(read(state,'e'+lock),{name})
 }
 assert.deepEqual(state,before)
})
test('a field lock at the origin also hides its entity name even when the original search still finds the entity',()=>{
 const s=sample()
 s.schema[D].fields.find(f=>f.key==='name').lock_level='D'
 assert.equal(original(s).list({query:'PublicL3'}).items.length,1)
 assert.equal(read(s),null)
 assert.equal(read(s,'eL3','author').name,'PublicL3')
})
test('a display name containing the locked name cannot return through the derived name',()=>{
 const s=sample()
 for(const name of ['PRIVATE_TRUE_L3','Alias (private_true_L3)','ＰＲＩＶＡＴＥ_ＴＲＵＥ_Ｌ３','private_ true_L3']){
  s.tables[D].L3.values.name=s.tables[E].eL3.values.name=name
  assert.equal(read(s),null)
  assert.equal(read(s,'eL3','author').name,name)
 }
})
test('check origin, link and derived value individually. Unrelated hidden people do not hide the selected one',()=>{
 for(const change of [
  s=>s.tables[D].L3.metadata.phone_projection=true,
  s=>s.tables[R].rL3.values.scope_branch_id='other',
  s=>s.tables[D].L3.values.scope_branch_id='other',
  s=>s.tables[E].eL3.values.name='outdated',
  s=>s.tables[E].eL3.values.deleted=true,
  s=>s.tables[R].rL3.values.resolution_status='pending',
  s=>delete s.tables[D].L3
 ]){
  const s=sample()
  change(s)
  assert.equal(read(s),null)
  assert.deepEqual(read(s,'eL2'),{name:'PublicL2'})
 }
 assert.equal(read(sample(),'eL2','unknown'),null)
 assert.equal(read(sample(),'__proto__'),null)
})
test('only visible, typed, correctly owned aliases participate. Shared nicknames remain ambiguous',async()=>{
 const {personNames}=await import('./names.mjs')
 const {normalizeIdentityName}=await load('engine/object-identity.mjs')
 const {matrixRecordIndex}=await load('engine/prompt-boundary.mjs')
 const L='M_LIST_VALUES',s=sample()
 s.schema[L]=engine.data.schema[L]
 s.tables[L]={}
 for(const [i,owner,value] of [
  [1,'L1','船夫'],[2,'L2','船夫'],[3,'L1','East'],[4,'L1','PRIVATE_TRUE_L1'],[5,'L1','UNKNOWN'],
  [6,'L2','FALSE_OWNER'],[7,'L1','HIDDEN'],[8,'L1','NOT_TEXT']]){
  const v={row_uuid:String(i),owner_table:D,owner_row_uuid:owner,owner_field:'aliases',sequence:i,
   item_type:i===8?'number':'text',value_state:i===5?'unknown':'known',text_value:value}
  s.tables[L][i]={values:v,states:Object.fromEntries(Object.keys(v).map(k=>[k,'known'])),metadata:{phone_projection:i===7}}
 }
 for(const [key,ids] of [['L1',['1','3','4','5','6','7','8']],['L2',['2']]]){
  s.tables[D][key].values.aliases=ids
  s.tables[D][key].states.aliases='known'
 }
 let allowed=true
 const make=()=>personNames({state:s,api:{...api,normalizeIdentityName,matrixRecordIndex},
  audience:'reader',entities:['eL1','eL2','eL1'],current:()=>allowed})
 const {terms,person}=make()
 assert.equal(terms.resolve('船夫').status,'ambiguous')
 assert.equal(terms.requireId('ＥＡＳＴ'),'eL1')
 assert.equal(terms.requireId('PublicL1'),'eL1')
 for(const word of ['PRIVATE_TRUE_L1','UNKNOWN','FALSE_OWNER','HIDDEN','NOT_TEXT','absent'])
  assert.deepEqual(terms.resolve(word),{status:'unavailable'})
 s.schema[D].fields.find(f=>f.key==='aliases').lock_level='D'
 allowed=false
 assert.equal(terms.resolve('east').status,'unavailable')
 assert.equal(person('eL1'),undefined)
 assert.equal(terms.report(),null)
 const fresh=personNames({state:s,api:{...api,normalizeIdentityName,matrixRecordIndex},
  audience:'reader',entities:['eL1'],current:()=>true})
 assert.equal(fresh.terms.resolve('east').status,'unavailable')
 assert.equal(fresh.terms.requireId('PublicL1'),'eL1')
})

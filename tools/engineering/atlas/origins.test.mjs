import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {verifyOrigins} from './origins.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=path=>import(pathToFileURL(resolve(root,path)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {matrixRecordVisible,matrixFieldVisible}=await load('engine/prompt-boundary.mjs')
const api={characterOrigin,matrixRecordVisible,matrixFieldVisible}
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const engine=new Runtime(initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))))
for(const id of ['a','b'])engine.newRecord(D,{name:'NAME_CANARY'},id)
for(const row of characterOriginChanges({entityId:'e',dossierId:'a',originId:'r'}))
 engine.newRecord(row.tableId,row.values,row.recordId)
engine.set([E,'e','name',[]],'NAME_CANARY','derived')
const fixture=()=>({runtime:{scope:{session_ref:'here'}},schema:engine.data.schema,
 tables:Object.fromEntries([D,E,R,'X_RECORD_META'].map(k=>[k,structuredClone(engine.rows(k))]))})
const bad=e=>e.code==='ATLAS_ORIGIN_INVALID'&&e.message===e.code&&!JSON.stringify(e).includes('CANARY')
function reject(mutate){
 const state=fixture()
 mutate(state.tables)
 assert.throws(()=>verifyOrigins(state,api),bad)
}
test('stable bindings tolerate same names and rebinding before deletion, without changing the input',()=>{
 const state=fixture()
 assert.deepEqual(verifyOrigins(state,api),{checked:1})
 state.tables[R].r.values.target_row_uuid='b'
 delete state.tables[D].a
 const before=structuredClone(state.tables)
 assert.deepEqual(verifyOrigins(state,api),{checked:1})
 assert.deepEqual(state.tables,before)
})
test('deleting a selected dossier, entity or reference cannot leave a hidden orphan',()=>{
 for(const [t,id] of [[D,'a'],[E,'e'],[R,'r']])reject(rows=>{delete rows[t][id]})
 reject(rows=>{delete rows[E].e.values.origin_record_ref})
 reject(rows=>{rows[E].e.values.origin_record_ref=['r']})
})
test('the chosen reference must be a resolved name projection owned by this character',()=>{
 for(const [k,value] of Object.entries({owner_table:D,owner_field:'other',owner_row_uuid:'other',
   target_table:E,target_field:'other',target_row_uuid:'absent',reference_kind:'field',resolution_status:'pending'}))
  reject(rows=>{rows[R].r.values[k]=value})
 reject(rows=>{rows[R].r.values.target_field='other';rows[R].r.states.target_field='known'})
 reject(rows=>{rows[E].e.values.name='outdated'})
 reject(rows=>{rows[E].e.states.name='known'})
})
test('duplicate origin edges and two entities bound to one dossier fail even with equal names',()=>{
 reject(rows=>{
  rows[R].extra=structuredClone(rows[R].r)
  rows[R].extra.values.row_uuid='extra'
 })
 reject(rows=>{
  rows[R].other=structuredClone(rows[R].r)
  Object.assign(rows[R].other.values,{row_uuid:'other',owner_row_uuid:'another'})
  rows[E].another=structuredClone(rows[E].e)
  Object.assign(rows[E].another.values,{row_uuid:'another',entity_id:'another',origin_record_ref:'other'})
 })
})
test('unknown states, hidden sources, cross-history origins and stale metadata are rejected',()=>{
 for(const [t,id,k] of [[D,'a','name'],[E,'e','kind'],[E,'e','origin_record_ref'],[R,'r','target_row_uuid'],
  [R,'r','owner_field'],[R,'r','resolution_status']])reject(rows=>{rows[t][id].states[k]='unknown'})
 reject(rows=>{rows[D].a.metadata.phone_projection=true})
 for(const patch of [{record_status:'废弃'},{scope_session_id:'other'},{scope_world_id:'unbound'}])
  reject(rows=>{rows.X_RECORD_META.m={values:{table_id:D,record_id:'a',...patch}}})
 assert.throws(()=>verifyOrigins(fixture(),{...api,matrixFieldVisible:f=>f.key!=='name'}),bad)
 assert.throws(()=>verifyOrigins(fixture(),{...api,characterOrigin(){throw Error('NAME_CANARY')}}),bad)
})
test('ordinary dossier links and non-character origins are outside the character audit',()=>{
 const state=fixture(),rows=state.tables
 rows[E].e.values.kind='place'
 rows[R].r.values.target_table='T_STATIC_PLACES'
 rows[R].ordinary={values:{owner_field:'other',target_table:D,target_row_uuid:'a'}}
 assert.deepEqual(verifyOrigins(state,api),{checked:0})
})

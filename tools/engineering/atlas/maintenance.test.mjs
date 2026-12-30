import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyMaintenance} from './author.mjs'
import {maintenanceChanges,takeMaintenance} from '../assembly/atlas-trial.mjs'

const log='T_SYS_CHANGE_LOG',typed='M_TYPED_VALUES',meta='X_RECORD_META',index='X_ATLAS_INDEX'
const before={runtime:{events:['open']},tables:{people:{a:{name:'A'}},[log]:{prior:{}},[meta]:{},[typed]:{},[index]:{}}}
function sample(){
 const state=structuredClone(before),rows=state.tables
 rows[index].i={}
 rows[meta].book={values:{table_id:log,record_id:'new'}}
 const values={sheet_id:index,operation_id:'op',commit_status:'已提交',target_row_uuid:'i'}
 rows[log].new={values}
 for(const field of ['old_value','new_value','readback_value']){
  values[field]=field
  rows[typed][field]={values:{owner_table:log,owner_row_uuid:'new',owner_field:field}}
 }
 return state
}
test('maintenance can add index bookkeeping without editing a previous row or world events',()=>{
 verifyMaintenance(before,sample(),'op')
 for(const change of [
  s=>s.runtime.events.push('world'),
  s=>delete s.tables[log].prior,
  s=>s.tables.people.a.name='B',
  s=>s.tables[log].new.values.sheet_id='people',
  s=>s.tables[log].new.values.operation_id='another',
  s=>s.tables[typed].new_value.values.owner_row_uuid='prior',
  s=>delete s.tables[typed].readback_value,
  s=>s.tables[meta].book.values.table_id='people',
  s=>s.tables.X_ATLAS_FAKE={}
 ]){
  const state=sample()
  change(state)
  assert.throws(()=>verifyMaintenance(before,state,'op'),{code:'ATLAS_BUSINESS_CHANGE'})
 }
})
test('maintenance targets are detached, single use and cannot be copied into an ordinary submission',()=>{
 const rows=[{tableId:'people',recordId:'a'}],initial=structuredClone(rows)
 const grant=maintenanceChanges(rows)
 rows[0].recordId='b'
 assert.deepEqual(takeMaintenance(structuredClone(grant)),[])
 assert.deepEqual(takeMaintenance(grant),initial)
 assert.deepEqual(takeMaintenance(grant),[])
})

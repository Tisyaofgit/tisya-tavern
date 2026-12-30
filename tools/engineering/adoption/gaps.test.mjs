import test from 'node:test'
import assert from 'node:assert/strict'
import {livePeople} from './person.mjs'
import {checkObjects} from '../identity/operations.mjs'
import {sample,D,E,R,assertObjectUniqueness} from './planner-fixture.mjs'

test('an omitted field keeps its own comparison version until the same edition grants that field',()=>{
 const {rt,id,plan,seed}=sample()
 const partial=plan(2,{name:'白洲'})
 assert.deepEqual(partial.changes[0].values,{name:'白洲'})
 seed(partial)
 const {fields}=rt.record(D,id).metadata.personAdoption
 assert.equal(fields.name.version,2)
 assert.equal(fields.voice.version,1)
 assert.equal(rt.record(D,id).values.voice,'低声')
 const restored=plan(2,{name:'白洲',voice:'高声'})
 assert.equal(restored.changes.length,1)
 assert.equal(restored.changes[0].recordId,id)
 assert.deepEqual(restored.changes[0].values,{voice:'高声'})
 seed(restored)
 assert.equal(rt.record(D,id).metadata.personAdoption.fields.voice.version,2)
 assert.equal(plan(2,{name:'白洲',voice:'高声'}).changes.length,0)
 assert.throws(()=>plan(2,{name:'白洲',voice:'第三种声线'}),{code:'ADOPTION_STALE'})
})

test('a missing dossier, entity or origin metadata row prevents a second adoption',()=>{
 for(const table of [D,E,R]){
  const {rt,plan}=sample()
  const meta=rt.rows('X_RECORD_META')
  const [id]=Object.keys(meta).filter(k=>meta[k].values.table_id===table)
  assert.ok(id)
  delete meta[id]
  const before=structuredClone(rt.data)
  assert.throws(()=>plan(2,{name:'白洲'}),err=>['ADOPTION_REVIEW','ADOPTION_DENIED'].includes(err.code))
  assert.deepEqual(rt.data,before)
 }
})

test('a different source snapshot invalidates the write lease even with unchanged key and version',()=>{
 const {plan,select,access}=sample()
 const {leases}=plan(2,{name:'白洲',voice:'高声'})
 assert.equal(livePeople(access,leases),true)
 select(2,{name:'白洲',voice:'低声'})
 assert.equal(livePeople(access,leases),false)
})

test('deleting and recreating a dossier with identical ID and name must not erase adoption evidence',()=>{
 const {rt,id}=sample()
 const before=structuredClone(rt.data)
 const values={name:rt.record(D,id).values.name}
 rt.removeRecord(D,id)
 rt.newRecord(D,values,id)
 assert.ok(before.tables[D][id].metadata.personAdoption)
 assert.equal(rt.record(D,id).metadata.personAdoption,undefined)
 const changes=[{tableId:D,recordId:id,remove:true},{tableId:D,recordId:id,values}]
 assert.throws(()=>checkObjects(before,rt.data,changes,'raw',assertObjectUniqueness),{code:'IDENTITY_DENIED'})
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {selectEra} from './era.mjs'
import {sourceFixture} from './source-fixture.mjs'
import {worldNames} from './world-names.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {advanceObjectArchive,archiveStoryTime,projectArchiveVersion}=await load('engine/object-archive.mjs')
const {archiveMoment}=await load('engine/database-snapshot.mjs')
const {messageSignature}=await load('engine/message-identity.mjs')
const {inversePatch}=await load('engine/journal.mjs')
const {sha256}=await load('engine/common.mjs')
const P='T_STATIC_PLACES',L='M_LIST_VALUES',E='T_SYS_ENTITIES'
function bundle(revision,year,name='王宫',branch='east',alias='金殿'){
 const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))})
 const runtime={scope:{session_ref:'river',branch_ref:branch}}
 if(year!==null)runtime.calendar={mode:'MONTH_FIXED',year,month:1,day:1,months_per_year:12,days_per_month:30}
 const tables={
  [P]:name===null?{}:{gate:row({row_uuid:'gate',name,aliases:['alias']})},
  [L]:{alias:row({row_uuid:'alias',owner_table:P,owner_row_uuid:'gate',owner_field:'aliases',
   item_type:'text',value_state:'known',text_value:alias})},
  [E]:{key:row({row_uuid:'key',kind:'item',instance_name:'宫门钥匙'})}
 }
 return {local_revision:revision,state:{runtime,tables}}
}
const time=(year,branch)=>archiveStoryTime(bundle(0,year,'',branch).state)
const series=(...inputs)=>inputs.reduce((previous,b)=>advanceObjectArchive(b,previous),undefined).dossiers[0]
const at=(entry,time,revision=entry.observed_revision)=>selectEra({entry,time,revision,projectArchiveVersion})

test('same-minute rename, revision ceiling and backdated edit retain the original version objects',()=>{
 const entry=series(bundle(4,1),bundle(5,4,'旧王宫'),bundle(6,4,'故宫'),bundle(7,2,'西宫'))
 const before=structuredClone(entry),[first,second,third,fourth]=entry.versions
 assert.equal(at(entry,time(1),3),null)
 assert.equal(at(entry,time(4),4),first)
 assert.equal(at(entry,time(4),5),second)
 assert.equal(at(entry,time(4)),third)
 assert.equal(at(entry,time(3)),fourth)
 assert.equal(at(entry,time(3),6),first)
 assert.equal(at(entry,time(4),8),null)
 assert.deepEqual(entry,before)
})
test('unknown time, inconsistent calendars, duplicate revisions and damaged identity cannot revive an older row',()=>{
 const entry=series(bundle(1,1),bundle(2,null,'候选'))
 assert.equal(projectArchiveVersion(entry,time(null)),entry.versions[1])
 assert.equal(at(entry,time(null)),null)
 assert.equal(at(entry,time(3)),null)
 assert.equal(at(entry,time(3),1),entry.versions[0])
 for(const change of [
  e=>e.versions[1].time.calendar_ref='other',
  e=>e.versions[1].time.ordinal=1.5,
  e=>e.versions[1].revision=1,
  e=>e.versions[1].snapshot.values.row_uuid='wrong',
  e=>e.versions[1].snapshot.values.deleted=true,
  e=>e.identity.identity.record_id='wrong',
  e=>e.identity.archive_id='other'
 ]){
  const changed=series(bundle(1,1),bundle(2,2,'旧王宫'))
  change(changed)
  assert.equal(at(changed,time(3)),null)
 }
})
test('a deletion covers only its branch and epoch. No implicit fallback to the parent or to a later rebuild',()=>{
 const entry=series(bundle(1,1),bundle(2,2,'海宫','west'),bundle(3,3,null),bundle(4,5,'新宫'))
 assert.equal(at(entry,time(1,'west')),null)
 assert.equal(at(entry,time(3,'south')),null)
 assert.equal(at(entry,time(3,'west')),entry.versions[1])
 assert.equal(at(entry,time(2)),entry.versions[0])
 assert.equal(at(entry,time(3)),null)
 assert.equal(at(entry,time(5),3),null)
 assert.equal(at(entry,time(5)),entry.versions[3])
})
test('a child-only edit changes neither the parent version nor its alias ID. Rewind the accepted message instead',()=>{
 const {api,scope,state}=sourceFixture()
 const first=bundle(10,1),last=bundle(11,2,'王宫','east','白殿')
 for(const b of [first,last]){
  b.state.schema=state.schema
  b.state.runtime.scope=scope
 }
 const lookup=state=>worldNames({state,api,scope:{...state.runtime.scope,audience:'reader'},
  requests:[{kind:'place',id:'gate'}],current:()=>true})
 const archive=advanceObjectArchive(last,advanceObjectArchive(first))
 assert.deepEqual(archive.dossiers.map(d=>d.table_id),[P])
 const entry=archive.dossiers[0],version=at(entry,time(2))
 assert.equal(entry.versions.length,1)
 assert.equal(version.revision,10)
 assert.deepEqual(version.snapshot.values.aliases,['alias'])
 assert.equal(version.snapshot.values.text_value,undefined)
 const m={uid:'floor',role:'assistant',text:'登岸'},ref={uid:m.uid,hash:sha256(m.text)}
 last.journal={entries:[
  {uid:m.uid,role:m.role,revision:1,signature:messageSignature(m),settlement_status:'COMMITTED'},
  {uid:'later',role:'manual',revision:1,pre_turn_snapshot:{inverse_patch:inversePatch(first.state,last.state)}}
 ]}
 const before=structuredClone(last)
 const old=archiveMoment(last,[m],ref,scope.session_ref)
 assert.equal(old.point.revision,1)
 assert.equal(at(entry,time(1),old.point.revision),null)
 assert.equal(old.state.tables[L].alias.values.text_value,'金殿')
 assert.equal(last.state.tables[L].alias.values.text_value,'白殿')
 const then=lookup(old.state),now=lookup(last.state)
 const match={status:'matched',id:'gate'},miss={status:'unavailable'}
 for(const [name,past,present] of [['金殿',match,miss],['白殿',miss,match],['王宫',match,match]]){
  assert.deepEqual(then.resolve({kind:'place',name}),past)
  assert.deepEqual(now.resolve({kind:'place',name}),present)
 }
 assert.equal(archiveMoment(last,[{...m,text:'改写'}],ref,scope.session_ref),null)
 assert.deepEqual(last,before)
})

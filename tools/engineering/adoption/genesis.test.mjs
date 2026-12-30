import test from 'node:test'
import assert from 'node:assert/strict'
import {genesisProfile} from './genesis.mjs'
import {genesisFixture as fixture} from './genesis-fixture.mjs'

const reject=args=>assert.throws(()=>genesisProfile(args),
 {message:'GENESIS_SOURCE_UNAVAILABLE',code:'GENESIS_SOURCE_UNAVAILABLE'})

test('the reviewed lead and another cast member yield only their own portable fields',()=>{
 const lead=fixture(),other=fixture({record:2})
 const {snapshot,api:{digest}}=lead
 const before=structuredClone(snapshot.state.tables.T_PREF_WORLD_WORKSHOP)
 const first=genesisProfile(lead),second=genesisProfile(other)
 assert.ok(lead.api.castFields(snapshot,lead.api.worldCast(snapshot,lead.selection)[0]).some(r=>r.key==='diction'))
 assert.deepEqual(first,{namespace:'genesis',sourceId:digest(['ferry','lead']),version:1,
  fields:{name:'青洲',voice:'轻声'}})
 assert.deepEqual(second.fields,{name:'小满',diction:'快语'})
 assert.notEqual(first.sourceId,second.sourceId)
 assert.doesNotMatch(JSON.stringify([first,second]),/CANARY|一米八|同学/)
 assert.deepEqual(snapshot.state.tables.T_PREF_WORLD_WORKSHOP,before)
})
test('a new edition can rename a selected person, another lead with the same name is independent',()=>{
 const first=genesisProfile(fixture())
 const next=genesisProfile(fixture({edition:2}))
 const other=genesisProfile(fixture({edition:3}))
 assert.equal(next.sourceId,first.sourceId)
 assert.equal(next.version,2)
 assert.equal(next.fields.name,'白洲')
 assert.equal(first.fields.name,other.fields.name)
 assert.notEqual(first.sourceId,other.sourceId)
 assert.equal(genesisProfile(fixture({record:2})).sourceId,genesisProfile(fixture({edition:2,record:2})).sourceId)
})
test('a returning guest becomes the lead without inheriting the previous lead’s identity',()=>{
 const first=genesisProfile(fixture()),guest=genesisProfile(fixture({record:2}))
 const promoted=genesisProfile(fixture({edition:4}))
 const moved=genesisProfile(fixture({edition:4,record:2}))
 assert.equal(promoted.sourceId,guest.sourceId)
 assert.equal(moved.sourceId,first.sourceId)
 assert.notEqual(promoted.sourceId,first.sourceId)
 assert.equal(promoted.version,3)
})
test('unmapped, stale and mismatched source selections never fall back to a name or position',()=>{
 const a=fixture()
 reject({...a,resolve:null})
 reject({...a,resolve:()=>null})
 for(const patch of [{workId:''},{personId:''},{revision:0},{editionDigest:'old'},{record:2},{uid:'V2'}])
  reject({...a,resolve:()=>({...a.resolve(),...patch})})
 for(const patch of [{contextKey:'elsewhere'},{book:'elsewhere'},{version:'stale'},{uid:'V88'},{record:3}]){
  const selection={...a.selection,...patch}
  reject({...a,selection,resolve:()=>({...a.resolve(),...patch})})
 }
 reject({...a,selection:{...a.selection,personId:'lead'}})
 reject({...a,selection:fixture({record:2}).selection})
})
test('field grants, mapping and workspace validity survive the final check or withhold the result',()=>{
 const a=fixture()
 assert.deepEqual(genesisProfile({...a,grant:key=>key==='name'}).fields,{name:'青洲'})
 reject({...a,grant:key=>key!=='name'})
 let access=true
 reject({...a,grant:key=>{if(key!=='voice')return true;const old=access;access=false;return old}})
 let calls=0
 reject({...a,current:()=>++calls===1})
 let n=0
 reject({...a,resolve:()=>({...a.resolve(),personId:String(++n)})})
 reject({...a,resolve:()=>{throw Error('CANARY')}})
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {genesisProfile} from './genesis.mjs'
import {editionFixture} from './genesis-fixture.mjs'
import {editionResolver,planEdition} from './edition-links.mjs'

const {api,snapshot:blank,next}=await editionFixture()
const current=()=>true
const review=fn=>assert.throws(fn,{code:'EDITION_LINK_REVIEW'})
function prepare(snapshot,n,previous,from,extra={}){
 const decision={previous,people:from.map((value,i)=>({record:i+1,from:value}))}
 return planEdition({snapshot,api,progress:next(n),current,grant:current,decision,
  expected:api.worldEditions(snapshot).version??null,...extra})
}
// Mirror the native workshop patch application and host metadata merge.
function save(snapshot,patch){
 assert.equal(patch.expectedRevision,snapshot.revision)
 const copy=structuredClone(snapshot)
 for(const {tableId,recordId,values,metadata} of patch.changes){
  const rows=copy.state.tables[tableId]??={}
  const row=rows[recordId]??={}
  row.values=values
  row.metadata={...row.metadata,...metadata}
 }
 copy.revision++
 return JSON.parse(JSON.stringify(copy))
}
function read(snapshot,uid,record){
 const {book,version}=api.worldEditions(snapshot)
 const selection={contextKey:snapshot.contextKey,book,version,uid,record}
 const resolve=editionResolver({snapshot,api,current})
 const profile=genesisProfile({snapshot,api,current,grant:current,selection,resolve})
 return {...resolve(selection),...profile}
}
const first=prepare(blank,1,null,[null,null])
const one=save(blank,first()),a=read(one,'V1',1),b=read(one,'V1',2)
const second=prepare(one,2,'V1',[a.personId,b.personId])
const two=save(one,second())
const three=save(two,prepare(two,3,null,[null])())
test('one native patch, same work and person IDs across retry, rename and explicit reordering',()=>{
 const patch=first()
 assert.deepEqual(first(),patch)
 const linked=patch.changes.filter(c=>c.metadata)
 assert.equal(linked.length,1)
 assert.equal(linked[0].recordId,api.stableId(['world-workshop','genesis/'+a.book]))
 assert.doesNotMatch(JSON.stringify(linked[0].metadata),/CANARY|青洲|小满|轻声/)
 linked[0].metadata.editionLinks=[]
 assert.notDeepEqual(first(),patch)
 assert.notEqual(a.sourceId,b.sourceId)
 assert.equal(read(two,'V2',1).fields.name,'白洲')
 assert.equal(read(two,'V2',1).sourceId,a.sourceId)
 const other=read(three,'V3',1)
 assert.equal(other.fields.name,a.fields.name)
 assert.notEqual(other.workId,a.workId)
 const four=save(three,prepare(three,4,'V2',[b.personId,a.personId])())
 const moved=read(four,'V4',1)
 assert.equal(moved.revision,3)
 assert.equal(moved.sourceId,b.sourceId)
 assert.equal(read(four,'V4',2).sourceId,a.sourceId)
 assert.equal(read(four,'V1',1).fields.name,'青洲')
})
test('requires complete explicit decisions, latest version and an authorized predecessor',()=>{
 review(()=>prepare(one,2,'V1',[a.personId,a.personId]))
 review(()=>prepare(one,2,'V1',[a.personId]))
 review(()=>prepare(one,2,null,[a.personId,b.personId]))
 review(()=>prepare(one,2,'V1',[a.personId,undefined]))
 review(()=>prepare(three,4,'V1',[a.personId,b.personId]))
 review(()=>prepare(three,4,'V2',[a.personId,read(three,'V3',1).personId]))
 review(()=>prepare(three,4,'V2',[a.personId,b.personId],{expected:a.version}))
 const resolve=editionResolver({snapshot:two,api,current})
 review(()=>resolve({contextKey:a.contextKey,book:a.book,version:a.version,uid:'V1',record:1}))
})
test('missing mappings, stale permissions and changed source content fail closed',()=>{
 const bad=structuredClone(one)
 const row=Object.values(bad.state.tables.T_PREF_WORLD_WORKSHOP).find(x=>x.metadata.editionLinks)
 const old=row.metadata
 row.metadata={}
 review(()=>prepare(bad,2,'V1',[a.personId,b.personId]))
 row.metadata=old
 old.editionLinks[0].digest='wrong'
 review(()=>prepare(bad,2,'V1',[a.personId,b.personId]))
 let allowed=true
 const readPatch=prepare(one,2,'V1',[a.personId,b.personId],{grant:()=>allowed})
 allowed=false
 review(readPatch)
})
test('replacing only the stored person IDs cannot steal an unchanged, approved dossier',()=>{
 const bad=structuredClone(one)
 const row=Object.values(bad.state.tables.T_PREF_WORLD_WORKSHOP).find(x=>x.metadata.editionLinks)
 const [left,right]=row.metadata.editionLinks[0].people
 left.personId=b.personId
 right.personId=a.personId
 const {book,version}=api.worldEditions(bad)
 const resolve=editionResolver({snapshot:bad,api,current})
 review(()=>resolve({contextKey:bad.contextKey,book,version,uid:'V1',record:1}))
 review(()=>prepare(bad,2,'V1',[a.personId,b.personId]))
})

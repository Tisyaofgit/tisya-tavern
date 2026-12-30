// Synthetic native Matrix host, using the original workshop commit and reload.
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {old,launchFor,admin,NS} from '../atlas/fixture.mjs'
import {editionFixture} from './genesis-fixture.mjs'
import {genesisProfile} from './genesis.mjs'
import {editionResolver,planEdition} from './edition-links.mjs'

export async function rehearseEditions(){
 const {api,next}=await editionFixture()
 const ctx={chatId:'author',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
 const launch=()=>launchFor(ctx,old)
 let snapshot=await launch().ensureDatabase(),saves=0
 const current=()=>true,grant=()=>true
 function inspect(uid,record){
  const {book,version}=api.worldEditions(snapshot)
  const selection={contextKey:snapshot.contextKey,book,version,uid,record}
  const resolve=editionResolver({snapshot,api,current})
  return {binding:resolve(selection),profile:genesisProfile({snapshot,api,current,selection,resolve,grant})}
 }
 async function write(n,previous,from){
  const expected=api.worldEditions(snapshot).version??null
  const decision={previous,people:from.map((id,i)=>({record:i+1,from:id}))}
  const readPatch=planEdition({snapshot,api,progress:next(n),current,grant,decision,expected})
  const first=readPatch()
  const receipt=await launch().commitDatabase(first)
  assert.equal(receipt.revision,snapshot.revision+1)
  assert.equal(receipt.receipt.result.changed,first.changes.length)
  saves++
  if(n===1){
   const retry=await launch().commitDatabase(readPatch())
   assert.equal(retry.receipt.replayed,true)
   assert.equal(retry.revision,receipt.revision)
  }
  snapshot=await launch().readDatabase()
  assert.equal(snapshot.revision,receipt.revision)
  assert.equal(api.worldEditions(snapshot).library.length,n)
  const {book}=api.worldEditions(snapshot)
  const row=snapshot.state.tables.T_PREF_WORLD_WORKSHOP[api.stableId(['world-workshop','genesis/'+book])]
  assert.equal(row.metadata.editionLinks.length,n)
  assert.doesNotMatch(JSON.stringify(row.metadata.editionLinks),/青洲|小满|CANARY|轻声/)
 }
 await write(1,null,[null,null])
 const lead=inspect('V1',1),guest=inspect('V1',2)
 assert.notEqual(lead.profile.sourceId,guest.profile.sourceId)
 assert.equal(lead.profile.fields.name,'青洲')
 const before=await admin.get(ctx.chatMetadata[NS].chat_uid)
 await assert.rejects(write(2,'V1',[lead.binding.personId,lead.binding.personId]),{code:'EDITION_LINK_REVIEW'})
 assert.deepEqual(await admin.get(ctx.chatMetadata[NS].chat_uid),before)
 await write(2,'V1',[lead.binding.personId,guest.binding.personId])
 assert.equal(inspect('V2',1).profile.sourceId,lead.profile.sourceId)
 assert.equal(inspect('V2',1).profile.fields.name,'白洲')
 await write(3,null,[null])
 assert.notEqual(inspect('V3',1).profile.sourceId,lead.profile.sourceId)
 assert.equal(inspect('V3',1).profile.fields.name,'青洲')
 await write(4,'V2',[guest.binding.personId,lead.binding.personId])
 assert.equal(inspect('V4',1).profile.sourceId,guest.profile.sourceId)
 assert.equal(inspect('V4',2).profile.sourceId,lead.profile.sourceId)
 assert.equal(inspect('V4',2).profile.version,3)
 assert.deepEqual(inspect('V1',1).profile,lead.profile)
 return {read:(uid,record)=>inspect(uid,record).profile,
  report:{workshopSaves:saves,coldReads:saves,replay:true,duplicateRejected:true,
   separateWork:true,positionsSwapped:true,originalIntact:true}}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)
 console.log(JSON.stringify((await rehearseEditions()).report))

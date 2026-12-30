// A02. Synthetic IndexedDB and native world-book boundary. No world data or account is accessed.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
if(!process.argv[2])throw Error('Expected product root with npm ci')
const root=resolve(process.argv[2])
const load=n=>import(pathToFileURL(resolve(root,'engine',n+'.mjs')).href)
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {indexedStorage}=await load('controller')
const {createMatrixHost}=await load('host')
const {baseline}=await load('config')
const {personImportPatch,personEditPatch}=await load('atlas-transfer')
const {createNativeChatArchiveBooks}=await load('chat-archive-book')
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const base=indexedStorage(new IDBFactory())
let cas=0,reads=0,attempts=0,saves=0,rejectAt='',book,backupKeys=[]
const storage={...base,async set(key,value){
  if(key.includes(':backup:'))backupKeys.push(key)
  return base.set(key,value)
},async commit(...args){
  const ok=await base.commit(...args)
  if(ok&&args[1]!==args[2].local_revision)cas++
  return ok
}}
const ctx={chatId:'demo',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},
  saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){},getRequestHeaders:()=>({})}
const native={world_names:[],async updateWorldInfoList(){},async flushWorldInfoSaves(){},
  async saveWorldInfo(name,data,immediate){
    assert.equal(immediate,true)
    attempts++
    if(rejectAt==='before')throw Error('PROBE_WRITE_FAILED')
    if(!this.world_names.length)this.world_names.push(name)
    assert.equal(this.world_names[0],name)
    saves++
    book=structuredClone(data)
    if(rejectAt==='after')throw Error('PROBE_ACK_LOST')
  }}
const books=createNativeChatArchiveBooks({native,getContext:()=>ctx,
  async fetchImpl(endpoint,options){
    assert.equal(endpoint,'/api/worldinfo/get')
    assert.equal(options.cache,'no-store')
    reads++
    return {ok:true,json:async()=>structuredClone(book)}
  }})
const makeHost=storage=>createMatrixHost({getContext:()=>ctx,manualReview:true,lowMemory:true,
  getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  storage,archiveBooks:books,loadCatalog:async()=>catalog,persistSettings:async()=>true,persistMetadata:async()=>true})
const host=makeHost(storage)
await host.ensureBound({syncArchive:false})
const initial=await host.readDatabase()
const patch=personImportPatch(initial,[{key:'name',value:'一'}])
const person=patch.changes[0].recordId
let db=await host.commitDatabase(patch)
assert.equal(attempts,0)
await host.verifyArchive()
assert.equal(saves,1)
const before=book
const action=async name=>{
  const prev=cas,last=db.revision,prior=attempts
  db=await host.commitDatabase(personEditPatch(db,person,{name}))
  assert.equal(cas,prev+1)
  assert.equal(db.revision,last+1)
  assert.equal(attempts,prior)
}
const queue=state=>Object.values(state.tables.X_ATLAS_WRITE_QUEUE)
const initialQueue=queue(db.state).length
const localBase=cas,savedBase=saves
await action('二')
const queueDelta=queue(db.state).length-initialQueue
assert.equal(queueDelta,1)
assert(queue(db.state).every(x=>x.values.status==='archived'))
assert.equal(host.archiveStatus().status,'pending')
assert.equal(backupKeys.length,0)
const afterLocal=cas
const startReads=reads
const report=await host.verifyArchive()
const snapshot=await host.export()
const after=book
assert.equal(cas,afterLocal)
assert.equal(saves,2)
assert.equal(report.metrics.exactReadbacks,1)
const blocks=data=>new Map(Object.values(data.entries)
  .filter(x=>x.extensions?.block_slot!==undefined)
  .map(x=>[x.extensions.block_slot,x]))
const prior=blocks(before),next=blocks(after)
const changed=[...next.keys()].filter(k=>prior.get(k)?.content!==next.get(k).content)
const retained=[...next.keys()].filter(k=>prior.has(k)&&prior.get(k).content===next.get(k).content)
for(const k of retained)assert.equal(prior.get(k).uid,next.get(k).uid)
const records=b=>Object.values(b.entries).filter(r=>r.extensions?.tisyaArchiveRecord)
const changedRecords=records(after).filter(r=>r.content!==before.entries[r.uid]?.content)
const manifest=d=>Object.values(d.entries).filter(x=>x.extensions?.tisyaChatArchive&&!x.extensions.block_slot)
assert.equal(manifest(after).length,1)
assert.notEqual(manifest(after)[0].content,manifest(before)[0].content)
const counts={nameFields:1,localCommits:afterLocal-localBase,queueDelta,saveCalls:saves-savedBase,reads:reads-startReads,blocks:next.size,
  changed:changed.length,retained:retained.length,removed:[...prior.keys()].filter(k=>!next.has(k)).length,
  yamlRows:records(after).length,yamlChanged:changedRecords.length,manifests:1,
  totalRows:Object.keys(after.entries).length,exactReadbacks:report.metrics.exactReadbacks}
assert.deepEqual(changed.sort(),['meta','journal',...['T_CHAR_DOSSIER','T_SYS_ENTITIES',
  'T_SYS_CHANGE_LOG','M_TYPED_VALUES','X_RECORD_META','X_ATLAS_INDEX','X_ATLAS_WRITE_QUEUE',
  'X_ATLAS_META'].map(t=>'table:'+t)].sort())
assert.equal(report.metrics.localHashedBlocks,changed.length)
assert.equal(report.metrics.localReusedBlocks,retained.length)
assert.equal(counts.totalRows,counts.manifests+counts.yamlRows+counts.blocks)
assert.equal(counts.reads,3)
await action('三')
rejectAt='before'
const retryCas=cas
const rejected=()=>assert.rejects(host.verifyArchive(),e=>e.code==='ARCHIVE_SAVE_FAILED'&&e.databaseCommitReceipt?.revision===db.revision)
await rejected()
assert.equal(saves,2)
assert.equal((await host.readDatabase()).state.tables.T_CHAR_DOSSIER[person].values.name,'三')
rejectAt=''
const beforeRetry=saves
const retry=await host.verifyArchive()
assert.equal(retry.revision,db.revision)
assert.equal(cas,retryCas)
assert.equal(saves,3)
const retryData={retryCommits:cas-retryCas,retrySaves:saves-beforeRetry}
await action('四')
rejectAt='after'
const ackCas=cas
await rejected()
assert.equal(saves,4)
rejectAt=''
const beforeAck=saves
const ack=await host.verifyArchive()
assert.equal(ack.revision,db.revision)
assert.equal(ack.reused,true)
assert.equal(cas,ackCas)
assert.equal(saves,4)
assert.equal(attempts,5)
Object.assign(retryData,{ackRetryCommits:cas-ackCas,ackRetrySaves:saves-beforeAck,ackReused:ack.reused})
// Local cold reopen, missing data, content corruption, and explicit local backup import.
const newest=await host.export()
const startCold=reads,initialAttempts=attempts
const cold=makeHost(storage)
await cold.ensureBound()
assert.equal((await cold.readDatabase()).state.tables.T_CHAR_DOSSIER[person].values.name,'四')
assert.equal(reads,startCold)
const missing=makeHost(indexedStorage(new IDBFactory()))
await assert.rejects(missing.ensureBound(),e=>e.code==='ENGINE_STATE_MISSING')
assert.equal(reads,startCold)
const recovery={coldAutomaticReads:reads-startCold,missingBlocked:1}
const verified=await cold.verifyArchive()
assert.equal(verified.reused,true)
recovery.coldExplicitReads=reads-startCold
const target=blocks(book).get('table:T_CHAR_DOSSIER'),original=target.content
target.content+=' '
await assert.rejects(cold.verifyArchive(),e=>e.cause?.code==='ARCHIVE_BOOK_INVALID')
target.content=original
assert.equal(attempts,initialAttempts)
recovery.corruptionWrites=attempts-initialAttempts
assert.equal(backupKeys.length,0)
await cold.import(snapshot)
const restored=await cold.readDatabase()
assert.equal(restored.state.tables.T_CHAR_DOSSIER[person].values.name,'二')
assert(restored.revision>newest.local_revision)
recovery.olderSnapshotRestored=1
assert.equal(backupKeys.length,1)
assert.deepEqual(await base.get(backupKeys[0]),newest)
assert.equal(attempts,initialAttempts)
recovery.importBackups=backupKeys.length
recovery.importNativeWrites=attempts-initialAttempts
console.log(JSON.stringify({counts,retryData,recovery},null,2))

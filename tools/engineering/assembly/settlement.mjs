// Isolated product probe. The four routes are registered by this fixture, not real UI clicks.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
if (!process.argv[2]) throw Error('Pass the product checkout as the first argument')
const root=resolve(process.argv[2])
const load=k=>import(pathToFileURL(resolve(root,'engine',k+'.mjs')))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {createMatrixHost}=await load('host')
const {indexedStorage,NS}=await load('controller')
const {objectArchiveIdentity}=await load('object-archive')
const {Runtime}=await load('runtime')
const {initializeState}=await load('materials')
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const I='T_STATIC_ITEMS_SKILLS',H='T_DYN_HOLDINGS_INVENTORY'
const world={world_ref:'room',session_ref:'trip',branch_ref:'main'}
const indexedDB=new IDBFactory()
const ctx={chatId:'trip',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
let accepted=0,attempts=0,barrier
// Two different hosts have separate promise queues. Hold both at the adapter to force a real race.
function launch(){
 const storage=indexedStorage(indexedDB),commit=storage.commit
 storage.commit=async (...args)=>{
  attempts++
  if(barrier)await barrier()
  const result=await commit(...args)
  if(result)accepted++
  return result
 }
 return createMatrixHost({manualReview:true,getContext:()=>ctx,storage,getSource:()=>({}),
  loadCatalog:async()=>catalog,persistMetadata:async()=>{},persistSettings:async()=>{},assertIdle:()=>{}})
}
// Supply an explicit synthetic world before testing its first business action.
await launch().ensureDatabase()
const store=indexedStorage(indexedDB),owner=ctx.chatMetadata[NS].chat_uid
const empty=await store.get(owner)
Object.assign(empty.state.runtime.scope,world)
Object.assign(empty.journal.scope,world)
await store.set(owner,empty)
const setup=launch()
const initial=await setup.readDatabase()
const seed=await setup.commitDatabase({operationId:'seed',contextKey:initial.contextKey,expectedRevision:initial.revision,
 changes:[{tableId:I,recordId:'pass',values:{name:'ticket'}},
   {tableId:H,recordId:'h',values:{item_ref:'pass',instance_name:'ticket copy',charges:2}}]})
for(const key in world)assert.equal(seed.state.runtime.scope[key],world[key])
const balance=db=>db.state.tables[H].h.values.charges
const archive=objectArchiveIdentity(seed.state,I,'pass').archive_id
const channels=['story','map','inventory','quest']
const flags={read:true,signed:true,undo:true}
const arg={target:'h',times:1}
const member={
 key:'gate',object:{table:I,record:'pass'},scope:{...world,archive,scenario:'entry',instance:'gate'},
 domain:{key:'level',owner:'archive',values:['low','high'],level:1,visible:{flag:'read'},adopt:{flag:'signed'},
  binding:{table:H,record:'h',field:'charges',cases:[{value:'low',min:0,below:2},{value:'high',min:2}]}},
 graph:{domain:'level',start:'high',nodes:['high','low'].map(id=>({id,value:id,next:['low','high'],ongoing:true}))},
 events:['use'],rules:['high','low'].map(from=>({key:from,from,to:'low',on:'use',when:{flag:'signed'},
  priority:1,level:1,effects:['spend']})),effects:[{key:'spend',line:'fee',target:'gate',kind:'cost',value:1}],limit:10}
function open(host,source,version='1'){
 const frame=()=>({...world,actor:'owner',epoch:'v1',purpose:'travel',now:2})
 return host.openActionEntries({
  action:'use',subject:'gate',entries:channels.map(key=>({key,propose:{flag:'read'},confirm:{flag:'signed'},
   inspect:{flag:'read'},undo:{flag:'undo'}})),frame,
  event:()=>({...world,source,version,from:1,until:4,witnesses:[{key:'gate',kind:'use',sender:'gate'}]}),
  access:q=>({...q,allowed:true,revoked:false,flags}),
  linkage:{members:[member],execution:{steps:[{member:'gate',after:[]}]},
   frame:(_,db)=>({...frame(),node:balance(db)>=2?'high':'low'}),
   access:(_,q)=>({...q,allowed:true,adopt:true,revoked:false,clearance:1,facts:{flags}})}})
}
async function check(amount,revision,active){
 const db=await launch().readDatabase()
 assert.equal(balance(db),amount)
 assert.equal(db.revision-seed.revision,revision)
 assert.equal(Object.keys(db.state.runtime.receipts).filter(id=>id.startsWith('state-link:')).length,active)
}
async function race(views,together=false){
 const quotes=await Promise.all(views.map(v=>v.preview(arg)))
 for(const x of quotes)assert.equal(x.status,'ready')
 const start=accepted,tries=attempts
 let waiting=0,timeout
 if(together){
  const gate=new Promise((resolve,reject)=>{
   timeout=setTimeout(()=>reject(Error('RACE_TIMEOUT')),90000)
   barrier=()=>{if(++waiting===views.length)resolve();return gate}
  })
 }
 try{
  const results=await Promise.all(views.map((v,i)=>v.confirm(quotes[i])))
  if(together)assert.equal(waiting,views.length)
  assert.equal(accepted-start,1)
  return {attempts:attempts-tries,commits:accepted-start,statuses:results.map(x=>x.status)}
 }finally{clearTimeout(timeout);barrier=null}
}
const group=open(launch(),'A')
const single=await race(channels.map(group.at))
assert.deepEqual(single.statuses.sort(),['committed','replay','replay','replay'])
assert.equal(single.attempts,1)
await check(1,1,1)
const undo=open(launch(),'A').at('map')
assert.equal((await undo.receipt()).status,'replay')
assert.equal((await undo.confirmUndo(await undo.previewUndo())).status,'undone')
await check(2,2,0)
const same=await race([open(launch(),'A').at('quest'),open(launch(),'A').at('inventory')],true)
assert.deepEqual(same.statuses.sort(),['committed','replay'])
await check(1,3,1)
assert.equal((await open(launch(),'A','2').at('story').preview(arg)).status,'conflict')
const next=['B','C'].map((key,i)=>open(launch(),key).at(channels[i]))
const distinct=await race(next,true)
assert.deepEqual([...distinct.statuses].sort(),['committed','stale'])
const loser=next[distinct.statuses.indexOf('stale')]
assert.equal((await loser.receipt()).status,'empty')
assert.equal((await loser.preview(arg)).status,'blocked')
assert.equal((await open(launch(),'A').at('map').previewUndo()).status,'blocked')
await check(0,4,2)
console.log(JSON.stringify({single,same,distinct,remaining:0,revisionDelta:4,receipts:2}))

// A separate product Runtime experiment. The schedule is synthetic and uses an isolated operator.
function scheduled(parts,reverse){
 let e=new Runtime(initializeState(catalog,world))
 e.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1}
 const resource='X_RESOURCE_CYCLES#ticket.quantity'
 e.newRecord('X_RESOURCE_CYCLES',{quantity:0,regeneration:1,capacity:1,enabled:true,next_at:3,interval_minutes:3},'ticket')
 const order=['priority','ordinary']
 if(reverse)order.reverse()
 for(const key of order)e.newRecord('X_SCHEDULES',{name:key,action_ref:'USE_TEST',arguments:{key},
  priority:key==='priority'?5:1,enabled:true,next_at:3,condition:'GET("'+resource+'") >= 1'},key)
 const trace=[]
 for(const [i,n] of parts.entries()){
  e.operators.USE_TEST=({key})=>{
   trace.push([key,e.clock().ordinal(),e.get(resource)])
   e.delta(resource,-1)
   return key
  }
  const id='advance-'+i
  const result=e.transaction(id,{n},()=>e.tick(n))
  assert.equal(result.status,'COMMITTED',JSON.stringify(result.error))
  e=new Runtime(JSON.parse(JSON.stringify(e.data)))
  assert.equal(e.transaction(id,{n},()=>assert.fail('replayed schedule')).status,'REPLAY')
 }
 assert.deepEqual(trace,[['priority',3,1]])
 const jobs=Object.values(e.rows('X_SCHEDULES')).filter(r=>r.values.enabled).length
 const childReceipts=Object.keys(e.data.runtime.receipts).filter(k=>k.startsWith('schedule:')).length
 assert.equal(jobs,0)
 assert.equal(childReceipts,0)
 assert.equal(e.clock().ordinal(),6)
 assert.equal(e.get(resource),1)
 return {executed:trace.length,active:jobs,childReceipts,remaining:e.get(resource)}
}
const elapsed=scheduled([6],false)
assert.deepEqual(scheduled([2,1,3],true),elapsed)
console.log(JSON.stringify({scheduled:elapsed}))

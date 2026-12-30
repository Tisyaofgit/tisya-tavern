// STORE + derived fields on an isolated copy of the real Matrix CAS path.
// This fixture advances only from one birthday to another on the same calendar.
// Calendar interpretation and partial dates have separate domain tests.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {updateOnly} from '../store/write.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createGraph} from './graph.mjs'

export async function verifyPersistence(root,connect){
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 'f3469974a8bad4752d06ae69730092b85ed3e702')
const file=resolve(root,'engine/controller.mjs')
const {indexedStorage}=await import(pathToFileURL(file))
const {Runtime}=await import(pathToFileURL(resolve(root,'engine/runtime.mjs')))
const {openExistingDatabase,transact}=await import(pathToFileURL(resolve(root,'engine/idb-framework.mjs')))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')

// Only trusted glue can add writes. All additional requests use the original
// transaction and queue before its head. Abort after the final put to exercise
// rollback of source, receipt, derived rows and head together.
const candidate=await updateOnly(file,patch=>{
 patch('before,commonPrefix,expectedHead}={}){','before,commonPrefix,expectedHead,project,injectFailure}={}){')
 patch('const writeHead=()=>{s.put(nextHead,headKey(key));committedToken=nextHead.token;};',
  `const writeHead=()=>{
     try{
       project(s,previousHead,nextHead);
       s.put(nextHead,headKey(key));
       if(injectFailure)throw Object.assign(Error('injected'),{code:'INJECTED_FAILURE'});
       committedToken=nextHead.token;
     }catch(error){tx.abort();reject(error);}
   };`)
})

const owner='b0000000-0000-4000-8000-000000000003'
const headKey='workspace:head:'+owner
const fields=['age','adult']
const cell=k=>'derived:delta:v1:'+owner+':'+k
const factory=new IDBFactory()
const admin=indexedStorage(factory)
const seed=new Runtime()
const sources={year:125,birthYear:108,adultAt:18}
seed.registerTable('PROBE',Object.keys(sources).map(key=>({key,type:'INTEGER'})))
seed.newRecord('PROBE',sources,'actor')
await admin.set(owner,{local_revision:0,state:seed.data})
const notices=[]
const values=state=>state.tables.PROBE.actor.values
const rules=[
 {key:'age',needs:['year','birthYear'],compute:({year,birthYear})=>year-birthYear},
 {key:'adult',needs:['age','adultAt'],compute:({age,adultAt})=>age>=adultAt}
]

async function capture(read){
 const db=await openExistingDatabase({indexedDB:factory,name:'tisya-engine-v1',requireStores:['chats']})
 try{
  const requests=await transact(db,'chats','readonly',(s,set)=>set(read(s)))
  return requests.map(r=>r.result)
 }finally{db.close()}
}
function checkRows(head,keys,rows){
 assert.equal(head.owner,owner)
 assert.equal(head.format,'tisya.workspace-head/1')
 assert.ok(head.token)
 assert.equal(head.delta?.token,head.token)
 rows.forEach((r,i)=>{
  assert.ok(r.version)
  assert.equal(r.version,head.delta[keys[i]])
  assert.equal(r.owner,owner)
  assert.equal(r.field,keys[i])
 })
}
// Full reads for offline assertions are outside the display counter.
async function disk(){
 const [bundle,head,...rows]=await capture(s=>[s.get(owner),s.get(headKey),...fields.map(k=>s.get(cell(k)))])
 checkRows(head,fields,rows)
 assert.equal(head.revision,bundle.local_revision)
 const {year,birthYear,adultAt}=values(bundle.state)
 assert.deepEqual(rows.map(r=>r.value),[year-birthYear,year-birthYear>=adultAt])
 return {bundle,head,rows}
}

// One display scope, two already-authorized consumers. No main bundle get.
const refreshes=[],displayed=[]
let displayToken
const workspace=createWorkspace({
 signal:new AbortController().signal,allowed:key=>fields.includes(key),
 async load(keys){
  const [head,key,...rows]=await capture(s=>{
   const h=s.get(headKey),k=s.getKey(owner),cells=keys.map(field=>s.get(cell(field)))
   refreshes.push({heads:1,keys:1,cells:cells.length})
   return [h,k,...cells]
  })
  assert.equal(key,owner)
  checkRows(head,keys,rows)
  assert.equal(head.token,displayToken)
  return {revision:head.revision,token:head.token,values:Object.fromEntries(rows.map(r=>[r.field,r.value]))}
 }
})
const present=(field,{revision,values})=>{
 assert.deepEqual(Object.keys(values),[field])
 displayed.push({revision,field,value:values[field]})
}
const render=connect?connect({workspace,fields,present}):changed=>{
 workspace.invalidate()
 return Promise.all(changed.map(async k=>present(k,await workspace.read([k]))))
}

async function open(bootstrap=false){
 const storage=candidate(factory)
 let expectedHead
 const bundle=await storage.get(owner,{onProjectionHead:h=>{expectedHead=h}})
 assert.equal(expectedHead?.revision,bundle.local_revision)
 if(bootstrap)assert.equal(bundle.local_revision,0)
 else assert.equal(expectedHead.delta?.token,expectedHead.token)
 const {year,birthYear,adultAt}=values(bundle.state)
 const graph=createGraph({sources:{year,birthYear,adultAt},rules})
 let committed,used=false,refresh
 graph.subscribe(fields,event=>{
  notices.push([...event.changed])
  displayToken=committed
  refresh=render(event.changed)
 })
 // Each tab stages one edit. A failed save discards the provisional Runtime.
 async function edit(id,toYear,injectFailure=false){
  assert.equal(used,false)
  used=true
  const runtime=new Runtime(bundle.state)
  let plan
  const receipt=runtime.transaction(id,{toYear},()=>{
   plan=graph.plan({year:toYear})
   if(toYear!==year)runtime.set('PROBE#actor.year',toYear)
   return {changed:plan.changed.length}
  })
  if(receipt.status==='REPLAY'){
   assert.equal(plan,undefined)
   return {status:'replay',revision:receipt.receipt.revision,indexPuts:0}
  }
  assert.equal(receipt.status,'COMMITTED')
  const changes=bootstrap?fields:fields.filter(k=>plan.changed.includes(k))
  const next={local_revision:bundle.local_revision+1,state:runtime.data}
  let indexPuts=0
  const project=(store,previous,head)=>{
   const proof=head.delta={...previous.delta,token:head.token}
   for(const field of changes){
    proof[field]=head.token
    store.put({owner,field,version:head.token,value:plan.read(field)},cell(field))
    indexPuts++
   }
  }
  // The unchanged controller resolves only at the transaction's completion.
  const accepted=await storage.commit(owner,bundle.local_revision,next,
   {before:bundle,expectedHead,project,injectFailure})
  if(!accepted)return {status:'conflict',indexPuts}
  assert.equal(indexPuts,changes.length)
  committed=storage.workspaceToken(next)
  assert.ok(committed)
  if(!bootstrap){
   graph.accept(plan)
   // Observe asynchronously dispatched work outside graph listener isolation.
   assert.ok(refresh)
   await refresh
   assert.equal(graph.report().deliveryErrors,0)
  }
  return {status:'saved',revision:receipt.revision,indexPuts}
 }
 return {edit,age:()=>graph.read('age')}
}
const initial=await (await open(true)).edit('prime',125)
const original=await disk()
assert.equal(initial.indexPuts,2)
assert.equal(notices.length,0)
assert.equal(refreshes.length,0)

// Both tabs started with the same proof. Nothing escapes from an aborted save.
const failed=await open(),a=await open(),b=await open()
await assert.rejects(failed.edit('birthday',126,true),{code:'INJECTED_FAILURE'})
assert.deepEqual(await disk(),original)
assert.equal(failed.age(),17)
assert.equal(notices.length,0)
assert.equal(refreshes.length,0)
const race=await Promise.all([a.edit('birthday',126),b.edit('birthday',126)])
const winner=race.findIndex(r=>r.status==='saved')
assert.notEqual(winner,-1)
assert.equal(race[winner].indexPuts,2)
assert.deepEqual(race[1-winner],{status:'conflict',indexPuts:0})
assert.equal([a,b][winner].age(),18)
assert.equal([a,b][1-winner].age(),17)
assert.equal(notices.length,1)
assert.deepEqual([...notices[0]].sort(),['adult','age'])
assert.deepEqual(refreshes,[{heads:1,keys:1,cells:2}])
const after=await disk()
assert.equal(after.rows[0].value,18)
assert.equal(after.rows[1].value,true)

// Advance by another year. The derived boolean remains true, retaining the
// earlier physical row and its stamp. Replay the first operation from disk.
const later=await (await open()).edit('later',127)
assert.equal(later.indexPuts,1)
const current=await disk()
assert.equal(current.rows[0].value,19)
assert.deepEqual(current.rows[1],after.rows[1])
assert.deepEqual(notices[1],['age'])
assert.deepEqual(displayed.slice().sort((a,b)=>a.revision-b.revision||fields.indexOf(a.field)-fields.indexOf(b.field)),[{revision:2,field:'age',value:18},{revision:2,field:'adult',value:true},
 {revision:3,field:'age',value:19}])
assert.deepEqual(refreshes,[{heads:1,keys:1,cells:2},{heads:1,keys:1,cells:1}])
assert.equal(workspace.report().requests,3)
const replay=await (await open()).edit('birthday',126)
assert.deepEqual(replay,{status:'replay',revision:race[winner].revision,indexPuts:0})
await assert.rejects((await open()).edit('birthday',128),{code:'OPERATION_CONFLICT'})
assert.deepEqual(await disk(),current)
assert.equal(notices.length,2)
assert.equal((await open()).age(),19)

// A same-revision replacement by a writer outside this projection protocol
// must defeat an outstanding proof, not attach the old index to new facts.
const stale=await open()
const replacement=structuredClone(current.bundle)
values(replacement.state).year=128
await admin.set(owner,replacement)
assert.deepEqual(await stale.edit('stale',129),{status:'conflict',indexPuts:0})
assert.equal((await admin.stat(owner)).delta,undefined)
assert.deepEqual(await admin.get(owner),replacement)
assert.equal(notices.length,2)
assert.equal(workspace.report().invalidations,2)
assert.equal(refreshes.length,2)
assert.equal(displayed.length,3)
workspace.dispose()
assert.equal(workspace.report().retained,0)
return {indexPuts:[initial.indexPuts,race[winner].indexPuts,later.indexPuts,replay.indexPuts],
 notifications:notices.length,refreshes,consumers:fields.length,consumerUpdates:displayed.length,
 conflicts:2,rollback:true,tokenRejected:true,reopen:true,
 receiptRevision:replay.revision,currentRevision:current.head.revision}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 console.log(JSON.stringify(await verifyPersistence(resolve(process.argv[2]))))

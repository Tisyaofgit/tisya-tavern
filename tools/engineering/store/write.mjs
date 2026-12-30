// STORE experiment for ordinary updates of an existing workspace. Independent
// of the field-index experiment. No production modules or prototype changes.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRequire,registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const owner='b0000000-0000-4000-8000-000000000002'
const headKey='workspace:head:'+owner
const data=(revision,n)=>({local_revision:revision,state:{schema:{},tables:{}},testValue:n})

// The host owns both the prepared bundle and its original proof. Never use a
// separately refreshed token with a mutation planned against an older snapshot.
// Initial creation, missing-head repair and import need separate guarded paths.
export async function updateOnly(file,extend=()=>{}){
 const url=pathToFileURL(file).href+'?existing-owner='+randomUUID()
 let source=readFileSync(file,'utf8')
 const patch=(from,to)=>{
  assert.equal(source.split(from).length,2,'Unexpected controller version')
  source=source.replace(from,to)
 }
 patch('async function commit(key,expected,value,{before,commonPrefix}={}){',
  `async function commit(key,expected,value,{before,commonPrefix,expectedHead}={}){
   if(!validHead(key,expectedHead)||expectedHead.revision!==expected||!isBundle(value)||
      !Number.isSafeInteger(value.local_revision)||
      !(value.local_revision===expected||value.local_revision===expected+1))return false;
   const token=expectedHead.token;`)
 patch('if(sameRevision||!validHead(key,previousHead)){readBundle(previousHead);return;}',
  `if(!validHead(key,previousHead)||previousHead.revision!==expected||previousHead.token!==token)return;
   if(sameRevision){readBundle(previousHead);return;}`)
 patch('if(keyRead.result===undefined)readBundle(previousHead);else apply(previousHead.revision,undefined,previousHead);',
  'if(keyRead.result===key)apply(previousHead.revision,undefined,previousHead);')
 extend(patch)
 patch('before,commonPrefix,expectedHead','before,commonPrefix,expectedHead,stillCurrent')
 // Optional synchronous check at the actual IDB compare-and-write.
 // The author can leave while the storage requests are in flight.
 patch('if(revision!==expected)return;',`if(revision!==expected)return;
                if(stillCurrent){try{if(stillCurrent()!==true)return;}catch{return;}}`)
 const hook=registerHooks({load(id,context,next){
  return id===url?{shortCircuit:true,format:'module',source}:next(id,context)
 }})
 try{return (await import(url)).indexedStorage}finally{hook.deregister()}
}

// Count accepted requests per readwrite transaction in this synthetic DB.
function track(factory){
 const logs=[],open=factory.open.bind(factory)
 factory.open=(...args)=>{
  const req=open(...args)
  req.addEventListener('success',()=>{
   const db=req.result,transaction=db.transaction.bind(db)
   db.transaction=(...args)=>{
    const tx=transaction(...args)
    if(tx.mode!=='readwrite')return tx
    const s=tx.objectStore('chats'),log={heads:0,keys:0,bundles:0,other:0,writes:0}
    logs.push(log)
    for(const op of ['get','getKey','put','delete']){
     const call=s[op].bind(s)
     s[op]=(...args)=>{
      const r=call(...args),key=args[0]
      const k=op==='get'?(key===headKey?'heads':key===owner?'bundles':'other'):
       op==='getKey'?'keys':'writes'
      log[k]++
      return r
     }
    }
    return tx
   }
  })
  return req
 }
 return logs
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
const root=resolve(process.argv[2])
const file=resolve(root,'engine/controller.mjs')
const {indexedStorage}=await import(pathToFileURL(file))
const {openExistingDatabase,transact}=await import(pathToFileURL(resolve(root,'engine/idb-framework.mjs')))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const candidate=await updateOnly(file)
async function probe(guarded){
 const factory=new IDBFactory(),logs=track(factory)
 const writer=guarded?candidate:indexedStorage
 const admin=indexedStorage(factory),a=writer(factory),b=writer(factory)
 const open=async store=>{
  let proof
  const bundle=await store.get(owner,{onProjectionHead:h=>{proof=h}})
  assert.equal(proof.owner,owner)
  assert.equal(proof.revision,bundle.local_revision)
  return proof
 }
 const save=(store,proof,next)=>store.commit(owner,proof.revision,next,{expectedHead:proof})
 const drop=async key=>{
  const db=await openExistingDatabase({indexedDB:factory,name:'tisya-engine-v1',requireStores:['chats']})
  try{await transact(db,'chats','readwrite',s=>{s.delete(key)})}finally{db.close()}
 }
 await admin.set(owner,data(1,0))
 const old=await open(a)
 await admin.set(owner,data(1,1))
 const replacement=await open(b)
 assert.equal(old.revision,replacement.revision)
 assert.notEqual(old.token,replacement.token)
 const accepted=await save(a,old,data(2,2))
 const stale=logs.at(-1)
 assert.equal(accepted,!guarded)
 assert.deepEqual(await admin.get(owner),accepted?data(2,2):data(1,1))
 if(!guarded)return {accepted,stale}
 assert.deepEqual(stale,{heads:1,keys:0,bundles:0,other:0,writes:0})
 assert.deepEqual(await open(a),replacement)
 // Both writers hold the same current proof. Only one may advance.
 const [one,two]=await Promise.all([open(a),open(b)])
 const start=logs.length
 const winners=await Promise.all([save(a,one,data(2,3)),save(b,two,data(2,4))])
 assert.equal(winners.filter(Boolean).length,1)
 const race=logs.slice(start)
 assert.equal(race.length,2)
 const write=race.find(r=>r.writes>0)
 assert.deepEqual(write,{heads:1,keys:1,bundles:0,other:1,writes:2})
 assert.deepEqual(race.find(r=>r.writes===0),stale)
 const stored=data(2,winners[0]?3:4)
 assert.deepEqual(await admin.get(owner),stored)
 const current=await open(b)
 // A stale retry returns conflict. The business layer checks its own durable
 // operation receipt. An exact, current replay cannot rotate the head.
 assert.equal(await save(a,one,stored),false)
 assert.deepEqual(logs.at(-1),stale)
 assert.equal(await save(a,current,stored),true)
 const replay=logs.at(-1)
 assert.deepEqual(replay,{heads:1,keys:0,bundles:1,other:0,writes:0})
 assert.equal(await save(b,current,data(2,5)),false)
 assert.deepEqual(logs.at(-1),replay)
 assert.deepEqual(await open(a),current)
 const before=logs.length
 for(const options of [{},{expectedHead:{...current,owner:'elsewhere'}},
   {expectedHead:{...current,revision:1}},{expectedHead:{...current,token:''}}])
  assert.equal(await a.commit(owner,2,data(3,9),options),false)
 for(const rev of [1,4])assert.equal(await save(a,current,data(rev,9)),false)
 assert.equal(logs.length,before)
 await drop(headKey)
 assert.equal(await save(a,current,data(3,5)),false)
 assert.deepEqual(logs.at(-1),stale)
 assert.deepEqual(await admin.get(owner),stored)
 // At revision zero a missing owner must not be mistaken for a fresh creation.
 await admin.set(owner,data(0,6))
 const zero=await open(b)
 await drop(owner)
 assert.equal(await save(b,zero,data(1,7)),false)
 const deleted=logs.at(-1)
 assert.deepEqual(deleted,{heads:1,keys:1,bundles:0,other:0,writes:0})
 assert.equal(await admin.get(owner),undefined)
 assert.equal(await admin.stat(owner),null)
 return {accepted,stale,write,replay,deleted,winners:winners.filter(Boolean).length}
}
console.log(JSON.stringify({baseline:await probe(false),candidate:await probe(true)}))
}

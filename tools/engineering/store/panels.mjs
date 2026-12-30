// Real, unmodified f3469974 panel reader and Matrix host. Synthetic stores only.
// Compare three independent readFields calls with a host-private opening snapshot.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain','-uno'),'')
const load=file=>import(pathToFileURL(resolve(root,'engine',file+'.mjs')).href)
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {createMatrixHost}=await load('host')
const {indexedStorage,NS}=await load('controller')
const {characterOriginChanges}=await load('character-identity')
const {createWorldlineMatrixReader}=await load('worldline-matrix')
const {createWorldlineWorkspace}=await load('worldline-workspace')
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const context={chatId:'fixture',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const errors=[]
const launch=storage=>createMatrixHost({storage,lowMemory:false,getContext:()=>context,getSource:()=>({}),
 loadCatalog:async()=>catalog,persistMetadata:async()=>true,persistSettings:async()=>true,
 assertIdle:()=>{},onError:error=>errors.push(error)})
const zero=()=>({
  calls:{readDatabase:0,stat:0,getOwner:0,getOther:0,commit:0,set:0},
  idb:{getHead:0,getKey:0,getOwner:0,getOther:0,mainWrites:0,otherWrites:0,scans:0}
})
let owner,counts=zero()
// Listen only to this fixture's requests. IDs, values and raw keys stay private.
function factory(){
 const db=new IDBFactory(),open=db.open.bind(db)
 db.open=(...args)=>{
  const req=open(...args)
  req.addEventListener('success',()=>{
   const conn=req.result,transaction=conn.transaction.bind(conn)
   conn.transaction=(...args)=>{
    const tx=transaction(...args),s=tx.objectStore('chats')
    for(const op of ['get','getKey','put','add','delete','clear','getAll','getAllKeys','openCursor','openKeyCursor']){
     const invoke=s[op].bind(s)
     s[op]=(...args)=>{
      const accepted=invoke(...args)
      const key=op==='put'||op==='add'?args[1]:args[0]
      const head=key==='workspace:head:'+owner
      const metric=op==='get'?(head?'getHead':key===owner?'getOwner':'getOther'):
       op==='getKey'?'getKey':['put','add','delete','clear'].includes(op)?
        (key===owner||head||op==='clear'?'mainWrites':'otherWrites'):'scans'
      counts.idb[metric]++
      return accepted
     }
    }
    return tx
   }
  })
  return req
 }
 return db
}
function instrument(db){
 const storage=indexedStorage(db)
 for(const op of ['get','stat','set','commit']){
  const invoke=storage[op]
  storage[op]=(...args)=>{
   counts.calls[op==='get'?(args[0]===owner?'getOwner':'getOther'):op]++
   return invoke(...args)
  }
 }
 return storage
}
const prime=factory(),seedStorage=indexedStorage(prime),seed=launch(seedStorage)
const empty=await seed.ensureDatabase()
owner=context.chatMetadata[NS].chat_uid
const people=[{name:'青禾',life_stage:'青年'},{name:'白露',life_stage:'成年'}]
const saved=await seed.commitDatabase({operationId:'store-panel-sample',
 contextKey:empty.contextKey,expectedRevision:empty.revision,
 changes:people.flatMap((values,i)=>[
  {tableId:'T_CHAR_DOSSIER',recordId:'person'+i,values:{...values,manifest:'SYNTHETIC_PRIVATE'}},
  ...characterOriginChanges({entityId:'role'+i,dossierId:'person'+i,originId:'origin'+i})
 ])})
await seed.flushProjectionCache()
const bundle=await seedStorage.get(owner)
assert.equal(bundle.local_revision,saved.revision)
const targets=[{role:'role0',fields:['name']},{role:'role0',fields:['name','life_stage']},
 {role:'role1',fields:['name']}]
const expected=[{name:people[0].name},people[0],{name:people[1].name}]
async function measure(db,shared){
 const host=launch(instrument(db))
 const read=()=>{counts.calls.readDatabase++;return host.readDatabase()}
 const reader=createWorldlineMatrixReader({workspace:createWorldlineWorkspace(),read})
 const project=snapshot=>Promise.all(targets.map(target=>reader.readFields(target,snapshot)))
 counts=zero()
 const snapshot=shared?await read():undefined
 const values=await project(snapshot)
 assert.deepEqual(values,expected)
 const opening=counts
 assert.equal(opening.calls.stat,shared?1:3)
 assert.equal(opening.calls.readDatabase,shared?1:3)
 assert.equal(opening.idb.getKey,opening.calls.stat)
 assert.equal(opening.calls.commit+opening.calls.set+opening.idb.mainWrites+opening.idb.otherWrites+opening.idb.scans,0)
 assert.equal(opening.idb.getOwner,opening.calls.getOwner)
 assert.equal(opening.idb.getHead,opening.calls.stat+opening.calls.getOwner)
 let redraw
 if(shared){
  assert.equal(snapshot.revision,saved.revision)
  values[0].name='SYNTHETIC_DIRTY'
  assert.deepEqual(values[1],people[0])
  counts=zero()
  // A pure redraw in the same opening. No freshness claim after a change.
  assert.deepEqual(await project(snapshot),expected)
  redraw=counts
  assert.deepEqual(redraw,zero())
 }
 // Count deferred cache maintenance outside the open and redraw intervals.
 counts=zero()
 await host.flushProjectionCache()
 const flush=counts
 counts=zero()
 assert.equal(flush.idb.mainWrites+flush.calls.commit,0)
 return {opening,redraw,flush}
}
const results={}
for(const mode of ['cold','restored']){
 results[mode]={}
 for(const shared of [false,true]){
  // Cold trials start from the same saved business bundle and no projection.
  // Restored trials open the prepared database with a new host for each trial.
  const db=mode==='cold'?factory():prime
  if(mode==='cold')await indexedStorage(db).set(owner,bundle)
  const sample=await measure(db,shared)
  assert.equal(sample.opening.calls.getOwner,mode==='cold'?1:0)
  assert.equal(sample.opening.idb.getOther,mode==='cold'?2:1)
  assert.equal(sample.flush.calls.set,mode==='cold'?1:0)
  assert.equal(sample.flush.idb.otherWrites,mode==='cold'?2:0)
  results[mode][shared?'shared':'independent']=sample
 }
}
assert.deepEqual(errors,[])
console.log(JSON.stringify({targets:targets.length,equal:true,...results}))

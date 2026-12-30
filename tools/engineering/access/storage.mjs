// Read/write instrumentation on an isolated IDBFactory. Never use a live workspace.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'
if(!process.argv[2])throw Error('Pass the product checkout after npm ci')
const root=resolve(process.argv[2])
const {IDBFactory,IDBObjectStore}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const mod=path=>import(pathToFileURL(resolve(root,path+'.mjs')))
const {indexedStorage,NS}=await mod('engine/controller')
const {createMatrixHost}=await mod('engine/host')
const {Runtime}=await mod('engine/runtime')
const {indexedAtlas}=await mod('tables/matrix-atlas-index')
const {createMatrixAtlas}=await import(pathToFileURL(resolve(root,'tables/matrix-atlas.js')))
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const linked=n=>[
 {tableId:D,recordId:'d'+n,values:{name:'原名'+n}},
 {tableId:R,recordId:'r'+n,values:{owner_table:E,owner_row_uuid:'e'+n,owner_field:'origin_record_ref',
    target_table:D,target_row_uuid:'d'+n,reference_kind:'record',resolution_status:'resolved'}},
 {tableId:E,recordId:'e'+n,values:{kind:'character',origin_record_ref:'r'+n}}
]
const view=(db,fn)=>Object.fromEntries(fn(db).catalog().filter(x=>x.id===D+'#d0'||x.id===E+'#e0')
  .map(x=>[x.sourceTable,x.keys.name]))
const bytes=x=>Buffer.byteLength(JSON.stringify(x))
const indexedDB=new IDBFactory(),storage=indexedStorage(indexedDB)
const context={chatId:'db-only',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>{}}
const launch=store=>createMatrixHost({getContext:()=>context,storage:store,getSource:()=>({}),
  loadCatalog:async()=>catalog,persistMetadata:async()=>{},persistSettings:async()=>{},assertIdle:()=>{}})
const host=launch(storage)
const initial=await host.ensureDatabase()
const owner=context.chatMetadata[NS].chat_uid
const recordCount=5
const seed=await host.commitDatabase({operationId:'seed',expectedRevision:initial.revision,contextKey:initial.contextKey,
 changes:Array.from({length:recordCount},(_,i)=>linked(i)).flat()})
const nameAt=(records,id)=>records.find(x=>x.dossierId===id)?.values?.name
assert.equal(nameAt(await storage.listSharedCharacters(null),'d0'),'原名0')
const request={operationId:'change',expectedRevision:seed.revision,contextKey:seed.contextKey,
 changes:[{tableId:D,recordId:'d0',values:{name:'新名0'}}]}
const counts={sets:0,derived:0,unchanged:0,cas:0,getBundle:0,putBundle:0,putHead:0,putDirectory:0}
const proto=IDBObjectStore.prototype
const old={get:proto.get,put:proto.put,set:Runtime.prototype.set,commit:storage.commit}
let bundleBytes,headBytes,directoryBytes,db
try{
  proto.get=function(k,...args){
    if(k===owner)counts.getBundle++
    return old.get.call(this,k,...args)
  }
  proto.put=function(v,k,...args){
    if(k===owner){counts.putBundle++;bundleBytes=bytes(v)}
    if(k==='workspace:head:'+owner){counts.putHead++;headBytes=bytes(v)}
    if(k==='derived:shared-characters:v1:'+owner){counts.putDirectory++;directoryBytes=bytes(v)}
    return old.put.call(this,v,k,...args)
  }
  Runtime.prototype.set=function(t,v,state,...args){
    if(this.activeOperation===request.operationId&&t[2]==='name'){
      if(t[0]===D)counts.sets++
      if(t[0]===E&&state==='derived'){
        counts.derived++
        if(this.record(E,t[1]).values.name===v)counts.unchanged++
      }
    }
    return old.set.call(this,t,v,state,...args)
  }
  storage.commit=async function(k,...args){
    if(k===owner)counts.cas++
    return old.commit.call(this,k,...args)
  }
  db=await host.commitDatabase(request)
}finally{
  proto.get=old.get;proto.put=old.put;Runtime.prototype.set=old.set;storage.commit=old.commit
}
assert.equal(db.receipt.status,'COMMITTED')
const history=Object.values(db.state.tables.T_SYS_CHANGE_LOG).map(r=>r.values)
  .filter(v=>v.operation_id===request.operationId&&v.col_key==='name'&&[D,E].includes(v.sheet_id))
const after=await storage.get(owner)
const directory=await storage.listSharedCharacters(null)
const observed={counts,historyChanges:history.length,bytes:{batch:bytes(request.changes),bundle:bundleBytes,head:headBytes,directory:directoryBytes},
  sharedCurrent:nameAt(directory,'d0')==='新名0'}
console.log(JSON.stringify(observed))
const beforeHead=await storage.stat(owner)
const cold=launch(indexedStorage(indexedDB))
const restored=await cold.readDatabase()
for(const [when,snap] of [['same',db],['cold',restored]]){
 const inc=view(snap,indexedAtlas),full=view(snap,createMatrixAtlas)
 const result={when,live:snap.state.tables[E].e0.values.name==='新名0',dossier:inc[D]===full[D],
   indexedEntity:inc[E]===full[E],indexedEntityOld:inc[E]==='原名0',freshEntity:full[E]==='新名0'}
 console.log(JSON.stringify(result))
 assert.equal(result.live,true)
 assert.equal(result.indexedEntityOld,true)
 assert.equal(result.freshEntity,true)
 assert.equal(result.dossier,true)
 assert.equal(full[D],'新名0')
}
const replay=await cold.commitDatabase(request)
assert.equal(replay.receipt.replayed,true)
await assert.rejects(cold.commitDatabase({...request,changes:[]}),{code:'OPERATION_CONFLICT'})
await assert.rejects(cold.commitDatabase({...request,operationId:'stale'}),{code:'SAVE_CONFLICT'})
assert.equal((await storage.stat(owner)).token,beforeHead.token)
assert.equal((await storage.get(owner)).local_revision,after.local_revision)
assert.equal(db.revision,seed.revision+1)
assert.equal(counts.cas,1)
assert.deepEqual(counts,{sets:1,derived:5,unchanged:4,cas:1,getBundle:1,putBundle:1,putHead:1,putDirectory:1})
assert.equal(counts.putBundle,1)
assert.equal(counts.putHead,1)
assert.equal(history.length,2)
assert.equal(observed.sharedCurrent,true)
console.log('receipt, conflict, stale revision, unchanged head: OK')

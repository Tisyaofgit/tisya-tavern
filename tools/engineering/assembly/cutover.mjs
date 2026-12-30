// A10 rehearsal. Two application versions read the same synthetic IndexedDB.
// Never load this overlay into a real browser or existing workspace.
import {createRequire,registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
if(!process.argv[2])throw Error('Pass product checkout')
const root=resolve(process.argv[2])
const url=path=>pathToFileURL(resolve(root,path)).href
const source=file=>readFileSync(resolve(root,file),'utf8')
const host='engine/host.mjs',index='tables/matrix-atlas-index.mjs'
const old=await import(url(host))
const {indexedStorage,NS}=await import(url('engine/controller.mjs'))
const {IDBFactory}=createRequire(url('package.json'))('fake-indexeddb')
const {indexedAtlas}=await import(url(index))
const {createMatrixAtlas}=await import(url('tables/matrix-atlas.js'))
const {characterOriginChanges}=await import(url('engine/character-identity.mjs'))
const catalog=JSON.parse(source('engine/catalog.json'))
function swap(text,before,after){
 assert.equal(text.split(before).length,2,'Product shape changed')
 return text.replace(before,()=>after)
}
// Leave the original ordered changes, permissions, history, receipt counts and business writes intact.
// Reduce just the validation targets by final existence before validating surviving rows.
let candidate=swap(source(host),"from '../tables/matrix-atlas-index.mjs';","from '../tables/matrix-atlas-index.mjs?a10';")
candidate=swap(candidate,'// Entity summaries are derived','const indexChanges=[...touched];\n   // Entity summaries are derived')
candidate=swap(candidate,"if(typeof name==='string')e.set(['T_SYS_ENTITIES',rid,'name',[]],name,'derived');",`if(typeof name==='string'){
  const changed=row.values.name!==name||row.states.name!=='derived';
  e.set(['T_SYS_ENTITIES',rid,'name',[]],name,'derived');
  if(changed)indexChanges.push({tableId:'T_SYS_ENTITIES',recordId:rid});
}`)
candidate=swap(candidate,'updateMatrixAtlasIndex(e,{changes:touched,operationId','updateMatrixAtlasIndex(e,{changes:indexChanges,operationId')
candidate=swap(candidate,'for(const change of touched){if(change.remove)continue;const tid=change.tableId??change.table,rid=change.recordId??change.id,row=e.record(tid,rid);',
 `const finalRows=new Map();
  for(const c of touched){
    const tableId=c.tableId??c.table,recordId=c.recordId??c.id;
    finalRows.set(JSON.stringify([tableId,recordId]),{tableId,recordId});
  }
  for(const {tableId:tid,recordId:rid} of finalRows.values()){
    if(!Object.hasOwn(e.rows(tid),rid))continue;
    const row=e.record(tid,rid);`)
const patchIndex=swap(source(index),'const seen=new Set();for(const change of touched){',
 'const seen=new Set();for(const change of touched){change.remove=!Object.hasOwn(state.tables[change.tableId]??{},change.recordId);')
const overlay=new Map([[url(host)+'?a10',candidate],[url(index)+'?a10',patchIndex]])
const handle=registerHooks({load(href,ctx,next){
 if(overlay.has(href))return {format:'module',shortCircuit:true,source:overlay.get(href)}
 return next(href,ctx)
}})
const trial=await import(url(host)+'?a10')
handle.deregister()

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const record=(id,name)=>({tableId:D,recordId:id,values:{name}})
const del=id=>({tableId:D,recordId:id,remove:true})
const ctx={chatId:'test',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const db=new IDBFactory()
const store=indexedStorage(db)
let commits=0,refuse=false
function launch(version){
 const adapter=indexedStorage(db),commit=adapter.commit
 adapter.commit=async(...args)=>{
  if(refuse)return false
  const accepted=await commit(...args)
  if(accepted)commits++
  return accepted
 }
 return version.createMatrixHost({getContext:()=>ctx,storage:adapter,getSource:()=>({}),loadCatalog:async()=>catalog,
  persistMetadata:async()=>true,persistSettings:async()=>true,assertIdle:()=>{}})
}
const initial=launch(old)
const empty=await initial.ensureDatabase()
const owner=ctx.chatMetadata[NS].chat_uid
function divergent(snap){
 const names=which=>new Map(which(snap).catalog().filter(r=>[D,E].includes(r.sourceTable))
   .map(r=>[r.id,r.keys.name]))
 const inc=names(indexedAtlas),full=names(createMatrixAtlas)
 return [...new Set([...inc.keys(),...full.keys()])].filter(k=>inc.has(k)!==full.has(k)||inc.get(k)!==full.get(k)).sort()
}
const request=(snap,operationId,changes)=>({operationId,changes,contextKey:snap.contextKey,expectedRevision:snap.revision})
const seed=await initial.commitDatabase(request(empty,'seed',[record('a','青'),record('b','白'),record('other','丙'),
 ...characterOriginChanges({entityId:'e',dossierId:'a',originId:'r'})]))
const fault=await initial.commitDatabase(request(seed,'old-edit',[record('a','青二'),del('other'),record('other','丁')]))
const damaged=divergent(fault)
assert.deepEqual(damaged,[D+'#other',E+'#e'])
const backup=structuredClone(await store.get(owner))
const updateThenRemove=[record('other','改后删'),del('other')]
await assert.rejects(initial.commitDatabase(request(fault,'control',updateThenRemove)),{code:'RECORD_MISSING'})
assert.deepEqual(await store.get(owner),backup)
const start=commits
const reopened=launch(trial)
const oldView=await reopened.readDatabase()
assert.deepEqual(divergent(oldView),damaged)
assert.equal(commits,start)
// Only for this fixture: submit the two already-verified existing records with empty field deltas.
// Production needs a distinct reviewed maintenance operation and proof for deletions.
const affected=damaged.map(key=>{
 const [tableId,recordId]=key.split('#')
 assert.ok(oldView.state.tables[tableId][recordId])
 return {tableId,recordId,values:{}}
})
const repair=request(oldView,'repair',affected)
refuse=true
await assert.rejects(reopened.commitDatabase(repair),{code:'SAVE_CONFLICT'})
refuse=false
assert.deepEqual(await store.get(owner),backup)
assert.equal(commits,start)
let snap=await reopened.commitDatabase(repair)
for(const t of [D,E,R])assert.deepEqual(snap.state.tables[t],oldView.state.tables[t])
assert.deepEqual(divergent(snap),[])
assert.equal(commits,start+1)
assert.equal((await reopened.commitDatabase(repair)).receipt.replayed,true)
assert.equal(commits,start+1)
const batches=[
 [record('a','更新')],
 [del('other'),record('other','重建')],
 [{tableId:R,recordId:'r',values:{target_row_uuid:'b'}}],
 [record('a','前身'),record('b','另一个名字')],
 [record('b','改一次'),record('b','再改一次')],
 updateThenRemove
]
// An invalid write must still fail even if its row would be removed later in the batch.
const atRepair=await store.get(owner)
await assert.rejects(reopened.commitDatabase(request(snap,'denied',[
 {tableId:E,recordId:'e',values:{name:'forged'}},{tableId:E,recordId:'e',remove:true}
])),{code:'DERIVED_WRITE'})
assert.deepEqual(await store.get(owner),atRepair)
const names=['更新','更新','白','另一个名字','再改一次','再改一次']
for(const [i,changes] of batches.entries()){
 const live=launch(trial),arg=request(snap,'edit'+i,changes)
 const before=commits
 snap=await live.commitDatabase(arg)
 assert.deepEqual(divergent(snap),[])
 const cold=launch(trial)
 snap=await cold.readDatabase()
 assert.deepEqual(divergent(snap),[])
 assert.equal(snap.state.tables[E].e.values.name,names[i])
 assert.equal((await cold.commitDatabase(arg)).receipt.replayed,true)
 assert.equal(commits,before+1)
}
const prior=await launch(old).readDatabase()
assert.deepEqual(divergent(prior),[])
assert.equal(prior.revision,snap.revision)
assert.equal(prior.state.tables[E].e.values.name,names.at(-1))
assert.equal(commits,start+batches.length+1)
console.log(JSON.stringify({oldDiscrepancies:damaged.length,oldFinalDeleteRejected:true,deniedStillBlocked:true,reopenDidNotRepair:true,refusedCommitPreservedBundle:true,
 explicitReindex:1,batches:batches.length,coldReads:batches.length,replays:batches.length+1,
 priorVersionCanRead:true,finalDiscrepancies:divergent(prior).length}))

// Run the existing product check unchanged, resolving only its two tested modules to the overlay.
const check=url('tools/architecture/atlas-check.mjs')
const resolver=registerHooks({resolve(specifier,context,next){
 const original=next(specifier,context)
 if(context.parentURL===check&&overlay.has(original.url+'?a10'))
  return {...original,url:original.url+'?a10',shortCircuit:true}
 return original
}})
try{await import(check)}finally{resolver.deregister()}
assert.equal(process.exitCode??0,0)

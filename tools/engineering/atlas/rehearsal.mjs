import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {loadTrial} from '../assembly/atlas-trial.mjs'
import {updateOnly} from '../store/write.mjs'
import {auditAtlas} from './audit.mjs'
import {verifyOrigins} from './origins.mjs'
import {bindAuthor} from './author.mjs'

if(!process.argv[2])throw Error('Pass product checkout')
const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain'),'')
const load=p=>import(pathToFileURL(resolve(root,p)))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {indexedStorage,NS}=await load('engine/controller.mjs')
const old=await load('engine/host.mjs')
const {indexedAtlas}=await load('tables/matrix-atlas-index.mjs')
const {createMatrixAtlas,projectMatrixAtlasRecord}=await load('tables/matrix-atlas.js')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {matrixFieldVisible,matrixRecordVisible}=await load('engine/prompt-boundary.mjs')
const {digest}=await load('engine/common.mjs')
const {Timeline}=await load('engine/timeline.mjs')
const api={projectMatrixAtlasRecord,characterOrigin,matrixRecordVisible,matrixFieldVisible,digest,Timeline}
const {trial}=await loadTrial(root)
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const edit=(recordId,name)=>({tableId:D,recordId,values:{name}})
const drop=(recordId,tableId=D)=>({tableId,recordId,remove:true})
const ctx={chatId:'atlas-synthetic',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const factory=new IDBFactory(),admin=indexedStorage(factory)
const launch=(version,storage=admin)=>version.createMatrixHost({getContext:()=>ctx,storage,getSource:()=>({}),
 loadCatalog:async()=>catalog,persistMetadata:async()=>true,persistSettings:async()=>true,assertIdle:()=>{}})
const legacy=launch(old)
const request=(snap,operationId,changes)=>({contextKey:snap.contextKey,expectedRevision:snap.revision,operationId,changes})
const seed=await legacy.commitDatabase(request(await legacy.ensureDatabase(),'init',[
 edit('a','甲'),edit('b','乙'),edit('c','丙'),...characterOriginChanges({entityId:'e',originId:'r',dossierId:'a'})]))
const damaged=await legacy.commitDatabase(request(seed,'old',[
 edit('a','甲一'),drop('c'),edit('c','丙一')]))
const owner=ctx.chatMetadata[NS].chat_uid
const disk=()=>admin.get(owner)
const backup=await disk()
const audit=s=>auditAtlas(s,{projectMatrixAtlasRecord,audience:'author'})
assert.equal(audit(seed).code,'OK')
assert.equal(audit(damaged).different,2)
const notifications=[],ctl=new AbortController()
let grants=true,refuse=false,replace=false,reads=0
const update=await updateOnly(resolve(root,'engine/controller.mjs'))
const adapter=update(factory)
const session=()=>bindAuthor({api,owner,contextKey:seed.contextKey,signal:ctl.signal,
 scope:structuredClone(seed.state.runtime.scope),guard:()=>grants&&ctx.chat.length===0&&ctx.chatMetadata[NS].chat_uid===owner,
 launch:storage=>launch(trial,storage),notify:e=>notifications.push(e),
 storage:{
  get(...args){reads++;return adapter.get(...args)},
  async commit(...args){
   if(refuse)return false
   if(replace){replace=false;await admin.set(owner,await disk())}
   return adapter.commit(...args)
  }
 }})
const author=session()
const brief=()=>({saved:author.report().saved,notices:notifications.length})
async function denied(fn,code){
 const state=await disk(),before=brief()
 await assert.rejects(fn(),{code})
 assert.deepEqual(brief(),before)
 assert.deepEqual(await disk(),state)
}
const log={}
const queue=(snap,id)=>Object.values(snap.state.tables.X_ATLAS_WRITE_QUEUE)
 .map(r=>r.values).filter(v=>v.operation_id===id)
const sorted=rows=>rows.sort((a,b)=>a.id.localeCompare(b.id))
async function verify(){
 const cold=await launch(trial).readDatabase()
 assert.equal(audit(cold).code,'OK')
 assert.equal(verifyOrigins(cold.state,api).checked,1)
 assert.deepEqual(sorted(createMatrixAtlas(cold).catalog()),sorted(indexedAtlas(cold).catalog()))
 return cold
}
const preview=await author.preview()
assert.deepEqual(preview.report,audit(damaged))
assert.equal(author.report().attempts,0)
assert.equal(preview.report.fields,1)
assert.equal(preview.report.missing,1)
assert.deepEqual(await disk(),backup)
const openEditor=site=>site.editor({link:'r',destination:'b'})
const unfinished=openEditor(author)
await denied(()=>unfinished.apply({intentRef:'denied',expected:damaged.revision,name:'乙二'}),'ATLAS_REVIEW_REQUIRED')
await unfinished.close()
grants=false
await denied(preview.confirm,'ATLAS_DENIED')
grants=true
await admin.set(owner,backup)
await denied(preview.confirm,'ATLAS_PREVIEW_STALE')
const reviewed=await author.preview()
refuse=true
await denied(reviewed.confirm,'SAVE_CONFLICT')
refuse=false
assert.deepEqual(await disk(),backup)
const saved=await reviewed.confirm()
assert.equal(saved.changed,0)
assert.equal(saved.replayed,false)
assert.equal((await reviewed.confirm()).replayed,true)
assert.equal((await author.preview()).report.code,'OK')
assert.equal(notifications.length,1)
const repaired=await verify()
const repairId=repaired.state.tables.X_ATLAS_META.current.values.operation_id
assert.equal(queue(repaired,repairId).length,2)
for(const t of [D,E,R])assert.deepEqual(repaired.state.tables[t],backup.state.tables[t])
log.repair={before:preview.report,after:audit(repaired),businessChanges:saved.changed,
 targets:2,refused:true,replay:true,stalePreviewRejected:true,withdrawnPermissionRejected:true}

function expectQueue(snapshot,operationId,keys){
 const done=queue(snapshot,operationId)
 assert.deepEqual(done.map(v=>[v.source_table,v.source_record_id,v.change_kind,v.status]).sort(),
  keys.map(([t,k,kind='upsert'])=>[t,k,kind,'archived']).sort())
}
expectQueue(repaired,repairId,[[D,'c'],[E,'e']])
// Control: capture the previous A10 candidate at the storage boundary,
// withholding commit. Both catalogs agree even though the name has no source.
{
 let observed=false
 const withoutOriginGate=launch(trial,{
  get:(...args)=>admin.get(...args),
  async commit(key,rev,next){
   assert.equal(key,owner)
   assert.equal(rev,repaired.revision)
   const snap={state:next.state,contextKey:seed.contextKey,revision:next.local_revision}
   assert.equal(audit(snap).code,'OK')
   assert.deepEqual(sorted(createMatrixAtlas(snap).catalog()),sorted(indexedAtlas(snap).catalog()))
   assert.throws(()=>verifyOrigins(snap.state,api),{code:'ATLAS_ORIGIN_INVALID'})
   observed=true
   return false
  }
 })
 await denied(()=>withoutOriginGate.commitDatabase(request(repaired,'control',[drop('a')])),'SAVE_CONFLICT')
 assert.equal(observed,true)
 log.control={matchingCatalogs:true,missingOriginDetected:true,saved:false}
}

const editor=openEditor(author)
const arg={intentRef:'assign',expected:repaired.revision,name:'乙二'}
const baseReads=reads
const reuses=author.report().reuses
const [first,dup]=await Promise.all([editor.apply(arg),editor.apply(arg)])
assert.deepEqual(first,dup)
assert.equal(first.changed,2)
assert.equal(reads-baseReads,1)
assert.equal(author.report().reuses-reuses,1)
assert.equal(notifications.length,2)
const assigned=await verify()
assert.equal(assigned.revision,repaired.revision+1)
assert.equal(assigned.state.tables[D].b.values.name,arg.name)
assert.equal(assigned.state.tables[E].e.values.name,arg.name)
assert.equal(assigned.state.tables[R].r.values.target_row_uuid,'b')
expectQueue(assigned,'assign',[[D,'b'],[E,'e'],[R,'r']])
const records=assigned.state.runtime.receipts.assign.result.source.records
assert.equal(records.length,1)
assert.equal(records[0].code,'ATLAS_BINDING_CHECKED')
log.assignment={oneRead:true,changes:first.changed,targets:3,oneNotice:true,checked:true}
await denied(()=>editor.apply({...arg,name:'别名'}),'OPERATION_CONFLICT')
await denied(()=>editor.apply({...arg,intentRef:'stale'}),'SAVE_CONFLICT')
await editor.close()
const reopened=session(),next=openEditor(reopened)
const rename={expected:assigned.revision,intentRef:'rename',name:'乙三'}
replace=true
await denied(()=>next.apply(rename),'SAVE_CONFLICT')
assert.equal(reopened.report().saved,0)
const renamed=await next.apply(rename)
assert.equal(renamed.changed,1)
const latest=await verify()
assert.equal(latest.state.tables[E].e.values.name,rename.name)
expectQueue(latest,'rename',[[D,'b'],[E,'e']])
const replay=await next.apply(arg)
assert.equal(replay.replayed,true)
assert.equal(replay.applied,first.applied)
assert.equal(replay.revision,latest.revision)
assert.equal(notifications.length,3)
assert.equal(reopened.report().saved,1)
assert.deepEqual((await disk()).state,latest.state)
await next.close()
log.retry={raceRejected:true,afterReopen:true,keptNewerName:true}
await denied(()=>author.exercise('dangling',[drop('b')]),'ATLAS_ORIGIN_INVALID')
await denied(()=>author.exercise('orphan',[drop('e',E)]),'ATLAS_ORIGIN_INVALID')
await denied(()=>author.exercise('forged',[
 {tableId:E,recordId:'e',values:{name:'伪造'}},drop('e',E)]),'DERIVED_WRITE')
const link={tableId:R,recordId:'r',values:{target_row_uuid:'a'}}
const batch=await author.exercise('switch',[link,drop('b'),drop('c'),edit('c','重建'),edit('a','更名'),edit('a','定名')])
assert.equal(batch.changed,6)
const switched=await verify()
assert.equal(switched.state.tables[E].e.values.name,'定名')
assert.equal(switched.state.tables[D].c.values.name,'重建')
assert.equal(Object.hasOwn(switched.state.tables[D],'b'),false)
expectQueue(switched,'switch',[[D,'b','remove'],[D,'a'],[D,'c'],[E,'e'],[R,'r']])
const history=Object.values(switched.state.tables.T_SYS_CHANGE_LOG).map(r=>r.values)
 .filter(v=>v.operation_id==='switch'&&v.sheet_id===D&&v.target_row_uuid==='a'&&v.col_key==='name')
assert.equal(history.length,2)
assert.ok(history.every(v=>v.commit_status==='已提交'))
const last=await author.exercise('gone',[edit('c','改'),drop('c')])
assert.equal(last.changed,2)
const final=await verify()
expectQueue(final,'gone',[[D,'c','remove']])
assert.equal(Object.hasOwn(final.state.tables[D],'c'),false)
assert.equal(notifications.length,5)
assert.equal(final.revision,damaged.revision+5)
assert.equal(author.report().saved+reopened.report().saved,5)
log.ordered={danglingRejected:true,orphanRejected:true,forgedRejected:true,switchTargets:5,nameHistory:history.length,editDeleteTargets:1}
ctl.abort()
await denied(reviewed.confirm,'ATLAS_DENIED')
log.summary={saves:5,notifications:notifications.length,final:audit(final)}
console.log(JSON.stringify(log,null,2))

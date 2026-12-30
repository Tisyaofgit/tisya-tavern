// One author binding and a pinned host version. Node rehearsal
// only. The application-facing API never exposes the pinned package or keys.
import {isDeepStrictEqual as equal} from 'node:util'
import {maintenanceChanges} from '../assembly/atlas-trial.mjs'
import {previewObjects} from '../identity/operations.mjs'
import {previewNames} from './registration.mjs'
import {auditAtlas,inspectAtlas} from './audit.mjs'
import {verifyOrigins} from './origins.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'
import {createWorkspace} from '../store/workspace.mjs'

const D='T_CHAR_DOSSIER',R='M_FIELD_REFERENCES',E='T_SYS_ENTITIES'
const sourceTables=new Set([D,R,E])
const valid=x=>typeof x==='string'&&!!x.trim()
const fail=code=>{throw Object.assign(Error(code),{code})}
const check=(ok,code='ATLAS_PROOF')=>{if(!ok)fail(code)}
const clone=structuredClone

// Runtime.set maintains its own change log, typed values and row metadata.
// Preserve every prior row and require a path back to this maintenance job
// for every new bookkeeping row.
export function verifyMaintenance(before,next,operationId){
 const unchanged=ok=>check(ok,'ATLAS_BUSINESS_CHANGE')
 const index=new Set(['X_ATLAS_INDEX','X_ATLAS_META','X_ATLAS_WRITE_QUEUE'])
 const log='T_SYS_CHANGE_LOG',typed='M_TYPED_VALUES',meta='X_RECORD_META'
 const added=(table,id)=>!Object.hasOwn(before.tables[table]??{},id)&&Object.hasOwn(next.tables[table]??{},id)
 unchanged(equal(before.runtime.events,next.runtime.events))
 for(const table of new Set([...Object.keys(before.tables),...Object.keys(next.tables)])){
  if(index.has(table))continue
  const prior=before.tables[table],after=next.tables[table]
  unchanged(prior&&after)
  if(![log,typed,meta].includes(table)){unchanged(equal(prior,after));continue}
  for(const [id,row] of Object.entries(prior))unchanged(equal(row,after[id]))
  for(const [id,{values:v}] of Object.entries(after)){
   if(!added(table,id))continue
   if(table===log){
    unchanged(v.operation_id===operationId&&index.has(v.sheet_id)&&v.commit_status==='已提交')
    for(const field of ['old_value','new_value','readback_value']){
     const owner=next.tables[typed][v[field]]?.values
     unchanged(added(typed,v[field])&&owner?.owner_row_uuid===id&&owner.owner_field===field)
    }
   }else if(table===typed){
    unchanged(v.owner_table===log&&added(log,v.owner_row_uuid)&&
     ['old_value','new_value','readback_value'].includes(v.owner_field)&&
     next.tables[log][v.owner_row_uuid].values[v.owner_field]===id)
   }else unchanged((index.has(v.table_id)||[log,typed].includes(v.table_id))&&added(v.table_id,v.record_id))
  }
 }
}

// storage is the tested existing-owner writer. launch() mounts an isolated
// real Matrix host. No view, model or saved source string can mint authority.
export function bindAuthor({storage,owner,contextKey,api,launch,guard,notify,signal,scope,aligned,principal,nameAccess,identityAccess}){
 const counts={opens:0,reuses:0,attempts:0,saved:0,replays:0,notifications:0,displayErrors:0}
 const inspect={projectMatrixAtlasRecord:api.projectMatrixAtlasRecord,audience:'author',expectedContext:contextKey}
 const current=permission=>{
  check(!signal.aborted&&guard(permission)===true,'ATLAS_DENIED')
 }
 async function pin(permission){
  current(permission)
  let head
  counts.opens++
  const before=await storage.get(owner,{onProjectionHead:h=>{head=h}})
  current(permission)
  check(before&&head?.owner===owner&&valid(head.token)&&head.revision===before.local_revision)
  const snapshot={state:before.state,revision:head.revision,contextKey}
  check(equal(snapshot.state.runtime.scope,scope))
  if(aligned)check(aligned(before),'ATLAS_HISTORY_CHANGED')
  verifyOrigins(snapshot.state,api)
  const assertCurrent=()=>current(permission)
  // A new isolated host uses this single capsule only for this action.
  // The original CAS checks that the owner and content token still match.
  let used=false
  async function submit(operationId,changes,source,validate=()=>true){
   check(!used)
   used=true
   assertCurrent()
   const adapter={
    async get(key,{onProjectionHead}={}){
     assertCurrent()
     check(key===owner)
     counts.reuses++
     onProjectionHead?.(head)
     return before
    },
    async commit(key,revision,next,options){
     assertCurrent()
     check(key===owner&&revision===head.revision&&options.before===before)
     check(next.local_revision===revision+1)
     // Oracle only: audit the post-reconciliation candidate BEFORE it can
     // hit the disk. This full scan is not a production hot-path proposal.
     verifyOrigins(next.state,api)
     check(auditAtlas({state:next.state,revision:revision+1,contextKey},inspect).code==='OK','ATLAS_INDEX_DIVERGENCE')
     if(permission==='repair')verifyMaintenance(before.state,next.state,operationId)
     assertCurrent()
     counts.attempts++
     const ok=await storage.commit(key,revision,next,{...options,expectedHead:head,stillCurrent:()=>{assertCurrent();return validate()===true}})
     if(ok)counts.saved++
     return ok
    }
   }
   const host=launch(adapter)
   const saved=await host.commitDatabase({operationId,contextKey,expectedRevision:head.revision,changes,source},{assertCurrent})
   const replayed=saved.receipt.replayed===true
   if(replayed)counts.replays++
   else{
    counts.notifications++
    try{await notify({revision:saved.revision,maintenance:permission==='repair'})}
    catch{counts.displayErrors++}
   }
   return {revision:saved.revision,applied:saved.receipt.revision,replayed,changed:saved.receipt.result.changed}
  }
  // A verified empty host can build the index atomically with its first
  // business change. A missing or partial index on an old owner is not empty.
  const pristine=permission==='identity'&&head.revision===1&&
   !Object.keys(before.database_operations??{}).length&&!before.manual_edits?.length&&
   !Object.keys(snapshot.state.runtime.receipts??{}).length&&
   Object.values(snapshot.state.tables).every(t=>Object.keys(t).length===0)
  return {snapshot,pristine,token:head.token,submit,detached:id=>Object.hasOwn(before.database_operations??{},id)&&
   !Object.hasOwn(snapshot.state.runtime.receipts??{},id)}
 }
 async function preview(){
  const {snapshot,token}=await pin('repair')
  const {report,targets}=inspectAtlas(snapshot,inspect)
  check(report.code!=='ATLAS_AUDIT_UNAVAILABLE','ATLAS_UNVERIFIED')
  if(report.code==='OK')return {report}
  check(report.different===targets.length&&targets.every(t=>sourceTables.has(t.tableId)),'ATLAS_UNVERIFIED')
  const revision=snapshot.revision
  const source={kind:'atlas-index-review',proof:api.digest([owner,contextKey,token,revision,targets])}
  const operationId='atlas-review:'+source.proof
  return {report,async confirm(){
   const latest=await pin('repair')
   const prior=latest.snapshot.state.runtime.receipts?.[operationId]
   if(prior){
    check(equal(prior.result?.source,source),'OPERATION_CONFLICT')
    return latest.submit(operationId,[],source)
   }
   check(latest.token===token&&latest.snapshot.revision===revision,'ATLAS_PREVIEW_STALE')
   const next=inspectAtlas(latest.snapshot,inspect)
   check(equal(targets,next.targets)&&equal(report,next.report),'ATLAS_PREVIEW_STALE')
   return latest.submit(operationId,maintenanceChanges(targets),source)
  }}
 }

 // This command handles one known reference, one selected destination and
 // its name. Roles are already bound by the trusted owner, never paths in input.
 function editor({link,destination},opening){
  check(valid(link)&&valid(destination))
  const fields=['personName','origin']
  const workspace=createWorkspace({signal,allowed:()=>false,load:()=>fail('ATLAS_UNPLANNED_READ')})
  const d=createDispatcher({workspace,owners:['CAST'],allow:()=>guard('edit')===true})
  const spec={owner:'CAST',id:'cast.origin.assign',version:1,kind:'command',scope:'story',
   inputs:['intentRef','expected','name'],returns:['receipt'],permissions:['edit-character'],
   reads:fields,writes:fields,receipt:'origin-assigned',onDisable:'release',checks:['matched-origin']}
  const slot={owner:'CAST',check:valid}
  const tasks=[
   {id:'name',owner:'CAST',priority:20,needs:[],reads:['personName'],writes:['personName'],
    when:()=>true,run:({input})=>({changes:{personName:input.name},output:input.name})},
   {id:'link',owner:'CAST',priority:20,needs:[],reads:['origin'],writes:['origin'],
    when:()=>true,run:()=>({changes:{origin:destination},output:destination})},
   {id:'check',owner:'CAST',priority:30,needs:['name','link'],reads:fields,writes:[],
    when:()=>true,run:({values,upstream})=>{
     check(values.personName===upstream.name&&values.origin===upstream.link)
     return {records:[{kind:'check',code:'ATLAS_BINDING_CHECKED',count:1}]}
    }}
  ]
  function edits(mask,name){
   const rows=[]
   if(mask&1)rows.push({tableId:D,recordId:destination,values:{name}})
   if(mask&2)rows.push({tableId:R,recordId:link,values:{target_row_uuid:destination}})
   return rows
  }
  const unit=d.action(spec,{Timeline:api.Timeline,limit:2,tasks,parameters:{personName:slot,origin:slot},
   async open({intentRef,input}){
    check(valid(input.name)&&Number.isSafeInteger(input.expected),'ATLAS_INPUT')
    const {snapshot,submit,token,detached}=await pin('edit')
    check(!detached(intentRef),'OPERATION_DETACHED')
    const state=snapshot.state,prior=state.runtime.receipts?.[intentRef]
    const parts=[owner,contextKey,link,destination,input]
    if(principal)parts.push(principal)
    const proof=api.digest(parts)
    if(prior){
     const source=prior.result?.source
     check(source?.kind==='atlas-person'&&source.proof===proof,'OPERATION_CONFLICT')
     return {replay:await submit(intentRef,edits(source.mask,input.name),source)}
    }
    check(snapshot.revision===input.expected,'SAVE_CONFLICT')
    if(opening)check(opening.token===token&&opening.revision===input.expected,'SAVE_CONFLICT')
    check(auditAtlas(snapshot,inspect).code==='OK','ATLAS_REVIEW_REQUIRED')
    const ref=state.tables[R]?.[link]?.values
    check(ref?.target_table===D&&ref.owner_table===E&&ref.owner_field==='origin_record_ref'&&
     state.tables[E]?.[ref.owner_row_uuid]?.values?.kind==='character'&&
     state.tables[E][ref.owner_row_uuid].values.origin_record_ref===link,'ATLAS_ORIGIN_INVALID')
    const row=state.tables[D]?.[destination]
    check(row&&api.matrixRecordVisible(state,D,destination,{...scope,audience:'author'})&&
     ['known','derived'].includes(row.states.name),'ATLAS_ORIGIN_INVALID')
    return {values:{personName:row.values.name,origin:ref.target_row_uuid},commit:async({changes,records})=>{
     const mask=Number(Object.hasOwn(changes,'personName'))+2*Number(Object.hasOwn(changes,'origin'))
     const name=changes.personName??row.values.name
     check(name===input.name&&(changes.origin??ref.target_row_uuid)===destination)
     const source={kind:'atlas-person',proof,mask,records}
     return submit(intentRef,edits(mask,name),source)
    }}
   }
  })
  const ready=d.preview([unit]).apply()
  return {async apply(input){await ready;return (await d.call(spec.id,input)).receipt},
   async close(){await d.dispose();workspace.dispose()}}
 }
 // The additional exercise uses real ordered operations. This branch is
 // deliberately private to the verifier, not a generic UI change API.
 async function exercise(id,changes){
  check(changes.every(c=>sourceTables.has(c.tableId)),'ATLAS_DENIED')
  const {snapshot,submit}=await pin('edit')
  check(auditAtlas(snapshot,inspect).code==='OK','ATLAS_REVIEW_REQUIRED')
  return submit(id,clone(changes),{kind:'atlas-ordered-test'})
 }
 async function stage(input,permission,access,prepare){
  check(typeof access==='function'&&valid(principal),'ATLAS_DENIED')
  const assert=()=>{current(permission);return true}
  const open=async()=>{
   const bound=await pin(permission)
   check(bound.pristine||auditAtlas(bound.snapshot,inspect).code==='OK','ATLAS_REVIEW_REQUIRED')
   return bound
  }
  return prepare({pin:open,api,owner,scope,principal,access,current:assert},input)
 }
 const names=input=>stage(input,'names',nameAccess,previewNames)
 const checks={checks:0,errors:0},intake={checks:0,errors:0}
 const diagnostics=counts=>({report(){
  try{current('identity');return {...counts}}catch{return null}
 }})
 const identities=diagnostics(checks),adoptions=diagnostics(intake)
 async function objects(input){
  const counts=Array.isArray(input?.steps)&&input.steps.some(s=>s?.action==='adopt'&&s?.kind==='person')?intake:checks
  counts.checks++
  try{return await stage(input,'identity',identityAccess,previewObjects)}
  catch(error){counts.errors++;throw error}
 }
 return {preview,editor,exercise,names,objects,identities,adoptions,report:()=>({...counts})}
}

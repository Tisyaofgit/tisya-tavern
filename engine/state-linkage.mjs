// S05 joins already authorized S03 plans on one original occurrence. No
// independent counter, state cursor, ledger, queue or transaction lives here.
import {compileStateExecution} from './state-execution.mjs'
import {compileActionRule} from './action-rules.mjs'
import {createParameterRegistry} from './parameter-registry.mjs'
import {variableWritable} from './archive-variables.mjs'
import {digest} from './common.mjs'
import {validKey} from './condition-engine.mjs'
import {settleBalances} from './settlement.mjs'
import {matrixRecordIndex} from './prompt-boundary.mjs'
import {archiveFieldReader,objectArchiveIdentity} from './object-archive.mjs'
import {bindStateDomains,compileArchiveSelector} from './state-domains.mjs'
import {bindStateTransitions} from './state-transitions.mjs'

const world=['world_ref','session_ref','branch_ref']
const text=v=>typeof v==='string'&&v.length>0&&v.length<=256&&v.trim()===v
const num=v=>Number.isSafeInteger(v)&&v>=0
const shape=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).every(k=>keys.includes(k))
const ordered=(a,b)=>a.key<b.key?-1:a.key>b.key?1:0
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid state linkage'),{code:'STATE_LINKAGE_RULE'})}
const stop=status=>({status})
const sameWorld=(a,b)=>world.every(k=>text(a?.[k])&&a[k]===b?.[k])

// Members, grants, source stamps and effect definitions belong to trusted
// adapters. The original source is stable across retries and delivery paths.
// Witnesses cannot supply amounts, write coordinates, priorities or grants.
export function bindStateLinkage({database,members,frame,access,content,parameters,commandTerms,rule,execution}){
 check([database?.read,database?.commit,frame,access].every(x=>typeof x==='function'))
 check(Array.isArray(members)&&members.length>=1&&members.length<=256)
 const rows=structuredClone(members),keys=new Set(),base=rows[0]?.scope
 for(const m of rows){
  check(validKey(m?.key)&&!keys.has(m.key)&&sameWorld(m.scope,base))
  keys.add(m.key)
 }
 if(content!==undefined)check(shape(content,['member','stamp','access'])&&keys.has(content.member)&&
  typeof content.stamp==='function'&&typeof content.access==='function')
 const ruling=rule===undefined?null:compileActionRule(rule,keys)
 if(execution!==undefined)check(typeof database.commitExecution==='function')
 else if(ruling)check(typeof database.commitRule==='function')
 rows.sort(ordered)
 const specs=rows.map(m=>{
  const {scope,domain,object,graph,limit}=m,b=domain.binding
  check(b&&domain.owner==='archive'&&num(limit)&&Array.isArray(m.effects)&&m.effects.length<=256)
  const select=compileArchiveSelector(domain),lines=new Map()
  for(const line of m.effects){
   check(shape(line,['key','line','target','kind','value','formula'])&&validKey(line.key)&&!lines.has(line.key)&&
    validKey(line.line)&&keys.has(line.target)&&['cost','gain'].includes(line.kind)&&
    (Object.hasOwn(line,'formula')?!Object.hasOwn(line,'value')&&ruling?.has(line.formula):num(line.value)&&line.value>0))
   lines.set(line.key,line)
  }
  const table=b.table??object.table,record=b.record??object.record,field=b.field
  const coord=JSON.stringify([table,record,field]),nodes=new Map(graph.nodes.map(n=>[n.id,n.value]))
  const readFrame=db=>{
   const f=frame(m.key,db)
   return {...scope,actor:f.actor,purpose:f.purpose,now:f.now,epoch:f.epoch,node:f.node,
    state:db.state,revision:db.state.runtime.revision}
  }
  // Bind once. DB snapshots and grants below are scoped to one synchronous
  // evaluation only, never shared by pending async commits.
  let active=null
  const current=()=>({...readFrame(active.db),recordIndex:active.meta})
  const projection=bindStateDomains({scope,object,domains:[domain,...(m.peers??[])],exclusions:m.exclusions,
   registry:m.registry,frame:current,readOutcome:()=>active.outcome,access:(key,value,version,viewer)=>{
    if(active.viewing)return content.access(key,value,version,viewer,active.db,active.source)
    const g=active.grant
    return {...g.facts,...viewer,key,value,version,clearance:g.clearance,
     allowed:g.allowed,adopt:g.adopt,revoked:g.revoked}
   }})
  function authorize(q){
   active.grant=access(m.key,q,active.db)
   return active.grant?{...active.grant,projection}:null
  }
  // Only the group transaction issues a receipt. A single member cannot
  // mark this occurrence as paid or turn a group replay into a fresh claim.
  const planner=bindStateTransitions({...m,effects:[...lines.keys()],frame:current,access:authorize,receipt:()=>null})
  function preview(db,event,meta){
   if(active)return stop('unavailable')
   active={db,meta}
   try{return planner.preview(event)}finally{active=null}
  }
  function fragments(db,meta,outcome,source){
   if(active)return []
   active={db,meta,outcome,source,viewing:true}
   try{return projection.get(domain.key)?.contents??[]}finally{active=null}
  }
  return {m,b,table,record,field,coord,lines,select,nodes,readFrame,preview,fragments}
 })
 const flow=execution===undefined?null:compileStateExecution(execution,specs)
 // Matrix snapshots already carry the catalog. Resolve its parameter
 // coordinates once per binding, then validate only the touched records.
 let guards
 function writable(state){
  if(!guards){
   const registry=parameters??(state.definition_meta?.parameter_definitions?.length?createParameterRegistry(state):null)
   guards=specs.map(({table,record,field})=>{
    const p=registry?.forField(table,field)
    if(registry&&(!p||!['NUMBER','INTEGER'].includes(p.type)))return ()=>false
    const current=registry?registry.guard(p.parameter_key):s=>!s.definition_meta?.parameter_definitions?.length
    return s=>current(s)&&variableWritable(s,table,record,field,p)
   })
  }
  return guards.every(checkRow=>checkRow(state))
 }
 const page=content&&specs.find(x=>x.m.key===content.member)
 if(page)check(page.m.domain.contents?.some(x=>x.kind==='action'))
 // Presentation, temporary access and edition stamps must never mint a
 // different payment or invalidate the owner's receipt for the same terms.
 const bound=digest(rows.map(({key,scope,object,domain,limit,effects})=>({key,scope,object,domain:domain.key,
  binding:domain.binding,limit,effects:[...effects].sort(ordered)})))
 // Optional issuer-defined parameters affect the terms, never the receipt
 // key. Existing S05 callers and parameter-free entries share the same terms.
 const terms=commandTerms===undefined?bound:digest([bound,commandTerms])
 const priced=ruling?digest([terms,ruling.version]):terms
 const definition=flow?digest([priced,flow.version]):priced
 function normalize(event,reading=false){
  if(!shape(event,[...world,'source','version','from','until','witnesses'])||!sameWorld(event,base)||
   !text(event.source)||!text(event.version)||!num(event.from)||!num(event.until)||event.from>=event.until||
   !Array.isArray(event.witnesses)||event.witnesses.length>1024)return stop('invalid')
  const byKey=new Map()
  for(const w of event.witnesses){
   if(!shape(w,['key','kind','sender'])||!keys.has(w.key)||!validKey(w.kind)||!text(w.sender))return stop('invalid')
   const prior=byKey.get(w.key)
   if(prior&&(prior.kind!==w.kind||prior.sender!==w.sender))return stop('conflict')
   byKey.set(w.key,w)
  }
  if(byKey.size!==keys.size&&!reading)return stop('blocked')
  // Do not partition the receipt by triggering member, observer, revision,
  // delivery order or current node. Changed terms on one source conflict.
  const operationId='state-link:'+digest([...world.map(k=>base[k]),event.source])
  const fingerprint=digest([definition,{...event,witnesses:[...byKey.values()].sort(ordered)}])
  return {operationId,fingerprint,event,byKey,incomplete:byKey.size!==keys.size}
 }
 function prior(db,input){
  if(!sameWorld(db?.state?.runtime?.scope,base)||!text(db.contextKey)||!num(db.revision))return stop('stale')
  const ledger=db.state.runtime.receipts
  if(!ledger||typeof ledger!=='object'||Array.isArray(ledger))return stop('unavailable')
  if(!Object.hasOwn(ledger,input.operationId))return null
  const r=ledger[input.operationId],s=r?.result?.source
  if(r?.operation_id!==input.operationId||r.status!=='COMMITTED'||s?.kind!=='state-link'||!text(s.fingerprint))return stop('unavailable')
  return stop(s.fingerprint===input.fingerprint?'replay':'conflict')
 }
 function available(db,input,meta,found){
  const outcome=found?.status??'open'
  return page.fragments(db,meta,outcome,input.event.source)
 }
 function visiblePrior(db,input,index){
  const found=prior(db,input)
  if(page&&found?.status==='replay'&&!available(db,input,index??matrixRecordIndex(db.state),found).some(x=>x.kind==='receipt'))return stop('blocked')
  return found
 }
 function plan(db,input,index,shown,selected){
  const found=visiblePrior(db,input,index)
  if(found)return found
  const {source,version,from,until}=input.event,meta=index??matrixRecordIndex(db.state)
  let permit
  if(page){
   const stamp=content.stamp()
   const actions=(shown??available(db,input,meta,found)).filter(x=>x.kind==='action')
   if(!text(stamp)||!actions.length)return stop('blocked')
   if(actions.length!==1)return stop('ambiguous')
   permit={stamp,session,action:digest(actions[0])}
  }
  const chosen=[],writes=new Map(),lines=new Map(),targets=new Map()
  let now,claims=0
  const planned=flow&&new Map()
  for(const spec of flow?.order??specs){
   const {m,b,coord,table,record,field}=spec,w=input.byKey.get(m.key)
   if(flow&&!flow.allows(m.key,planned))return stop('blocked')
   const event={...m.scope,id:source,requests:[{kind:w.kind,sender:w.sender,source,version,from,until}]}
   const x=spec.preview(db,event,meta)
   if(x.status!=='ready')return stop(x.status)
   const {expected:f}=x.plan
   now??=f.now
   if(f.now!==now||objectArchiveIdentity(db.state,m.object.table,m.object.record).archive_id!==m.scope.archive)return stop('stale')
   const read=archiveFieldReader(db.state,m.object,{...m.scope,audience:'character',subject_ref:f.actor},meta)
   const amount=read(b)
   if(!num(amount)||db.state.tables[table]?.[record]?.states[field]!=='known'||
      spec.select(amount)!==spec.nodes.get(x.plan.from))return stop('blocked')
   const old=writes.get(coord)
   if(old&&(old.amount!==amount||old.limit!==m.limit))return stop('conflict')
   if(!old)writes.set(coord,{table,record,field,amount,limit:m.limit,ops:[]})
   targets.set(m.key,coord)
   chosen.push({spec,read,plan:x.plan})
   planned?.set(m.key,x.plan)
   for(const key of x.plan.effects){
    const {line,target,kind,value,formula}=spec.lines.get(key)
    const item=lines.get(line)
    if(item&&(item.target!==target||item.kind!==kind||item.value!==value||item.formula!==formula))return stop('conflict')
    if(!item)lines.set(line,{target,kind,value,formula,owned:m.key===target})
    else if(m.key===target)item.owned=true
    claims++
   }
  }
  let decision
  if(ruling){
   try{
    const balances=new Map(chosen.map(({spec})=>[spec.m.key,writes.get(spec.coord).amount]))
    decision=ruling.prepare(db,now,balances,lines)
    if(!decision)return stop('blocked')
   }catch{return stop('blocked')}
  }
  // Every debit and credit needs its owner's own winning proposal. Equal
  // amounts alone never merge two entitlements. Costs use the opening balance.
  for(const entry of lines.values()){
   if(!entry.owned)return stop('blocked')
   writes.get(targets.get(entry.target)).ops.push({key:'balance',kind:entry.kind,value:entry.value})
  }
  const changes=[]
  for(const item of writes.values()){
   const {table,record,field,amount,limit,ops}=item
   if(!ops.length)return stop('blocked')
   ops.sort((a,b)=>Number(a.kind==='gain')-Number(b.kind==='gain'))
   try{
    const outcome=settleBalances({balance:amount},{balance:limit},ops)
    if(outcome.overflow.balance)return stop('blocked')
    item.after=outcome.values.balance
   }catch{return stop('blocked')}
   if(item.after!==amount)changes.push({tableId:table,recordId:record,values:{[field]:item.after}})
  }
  const staged=(table,id,field)=>writes.get(JSON.stringify([table,id,field]))?.after
  for(const {spec,read,plan:p} of chosen){
   const f=spec.readFrame(db),after=writes.get(spec.coord).after
   if(!Object.keys(p.expected).every(k=>p.expected[k]===f[k]))return stop('stale')
   if(!read.allows(spec.b,after,staged)||spec.select(after)!==spec.nodes.get(p.to))return stop('conflict')
  }
  // First preserve the aggregate conflict diagnosis for incompatible
  // ceilings. Even a consistent plan cannot spend from the definition.
  if(!writable(db.state))return stop('blocked')
  const patch={operationId:input.operationId,expectedRevision:db.revision,contextKey:db.contextKey,changes,
   source:{kind:'state-link',fingerprint:input.fingerprint}}
  if(permit&&permit.stamp!==content.stamp())return stop('stale')
  if(decision)patch.source.rule=decision.stamp
  if(flow)patch.source.execution=flow.version
  const proof=[patch,chosen.map(x=>x.plan)]
  if(permit)proof.push(permit)
  const token=digest(proof)
  return {status:'ready',members:chosen.length,claims,lines:lines.size,token,patch,meta,decision,
   ...(flow?{writes:changes.length}:{}),
   ...(flow&&selected?{pending:chosen.flatMap(({spec,plan})=>{
    if(!selected.has(spec.m.key))return []
    const {amount,after}=writes.get(spec.coord)
    return [{member:spec.m.key,from:plan.from,to:plan.to,before:amount,after}]
   })}:{})}
 }
 // One reader per binding. A late result may not replace a newer page.
 // The host advances the stamp on principal, edition, time, scope, permission
 // or database changes. No prose or entitlement survives in this counter.
 let generation=0,session=0
 async function readContent(raw,replace){
  const turn=++generation,empty={items:[]}
  try{
   replace?.(empty)
   const stamp=content.stamp(),input=normalize(structuredClone(raw),true)
   if(!text(stamp)||input.status)return empty
   const db=await database.read()
   if(turn!==generation||stamp!==content.stamp())return empty
   const priorResult=prior(db,input)
   const found=input.incomplete&&priorResult?.status!=='stale'?stop('blocked'):priorResult
   if(found?.status==='stale')return empty
   const meta=matrixRecordIndex(db.state)
   const parts=available(db,input,meta,found)
   const ready=parts.some(x=>x.kind==='action')?plan(db,input,meta,parts):null
   if(turn!==generation||stamp!==content.stamp())return empty
   const next=ready?.status==='ready'?{items:parts,token:ready.token}:{items:parts.filter(x=>x.kind!=='action')}
   replace?.(next)
   return next
  }catch{return empty}
 }
 // Receipt lookup never plans a write. Use the same source, terms and
 // disclosure check as a replay, including after a lost acknowledgment.
 async function receipt(raw,detail=false){
  try{
   const input=normalize(structuredClone(raw))
   if(input.status)return input
   const stamp=content?.stamp(),db=await database.read()
   if(page&&(!text(stamp)||stamp!==content.stamp()))return stop('stale')
   const result=visiblePrior(db,input)??stop('empty')
   if(detail&&ruling&&result.status==='replay'){
    return {...result,ruling:ruling.review(db.state.runtime.receipts[input.operationId])}
   }
   return result
  }catch{return stop('unavailable')}
 }
 async function run(raw,confirm,token,guard){
  try{
   const input=normalize(structuredClone(raw))
   if(input.status)return input
   const stamp=content?.stamp()
   const db=await database.read()
   if(page&&(!text(stamp)||stamp!==content.stamp()))return stop('stale')
   if(guard&&guard()!==true)return stop('stale')
   const {patch,meta,decision,...result}=plan(db,input)
   if(!confirm||!patch)return result
   if(!text(token)||token!==result.token)return stop('stale')
   const assertCurrent=()=>{
    if(guard&&guard()!==true||plan(db,input,meta).token!==token)throw Object.assign(Error('Link changed'),{code:'STATE_LINKAGE_STALE'})
   }
   if(page)generation++
   try{
    // Check the reconciliation result inside the host queue, before any roll
    // or debit. A revision match alone does not prove the same journal view.
    const verify=current=>{
     const fresh=plan(current,input)
     if(current.contextKey!==db.contextKey||current.revision!==db.revision||fresh.token!==token||digest(fresh.patch)!==digest(patch))
      throw Object.assign(Error('State plan changed'),{code:'STATE_LINKAGE_STALE'})
    }
    const saved=flow?await database.commitExecution(patch,{assertCurrent,verify,settle:decision?.settle}):
     decision?await database.commitRule(patch,{assertCurrent,settle:decision.settle}):await database.commit(patch,{assertCurrent})
    const r=saved?.receipt
    // A racing submit can be reported as replay by the database itself.
    // In that case re-read the current receipt grant just as for a lost ack.
    if((!page||!r?.replayed)&&r?.operation_id===patch.operationId&&r.status==='COMMITTED'&&r.result?.source?.fingerprint===input.fingerprint)
     return {...result,status:r.replayed?'replay':'committed'}
   }catch(e){
    // A lost acknowledgment is not a failed payment. Look up the same
    // receipt; do not retry, compensate or submit under a new operation.
    const seen=visiblePrior(await database.read(),input)
    if(seen)return seen
    if(['SAVE_CONFLICT','CHAT_CHANGED','STATE_LINKAGE_STALE'].includes(e?.code))return stop('stale')
    if(['OPERATION_CONFLICT','OPERATION_DETACHED'].includes(e?.code))return stop('conflict')
    return stop(e?.databaseCommitReceipt?'unavailable':'failed')
   }finally{if(page)generation++}
   return visiblePrior(await database.read(),input)??stop('unavailable')
  }catch{return stop('unavailable')}
 }
 const commands={receipt,preview:event=>run(event,false),commit:(event,token,guard)=>run(event,true,token,guard)}
 if(flow){
  commands.execution=flow.counts
  // An explicitly authorized adapter may read its own half of a still
  // pending offer. Do not cache values on the handle or expose write paths.
  commands.pending=async(raw,token,selection,guard)=>{
   try{
    if(typeof guard!=='function'||guard()!==true||!text(token))return stop('blocked')
    const selected=new Set(selection)
    if(!selected.size||[...selected].some(k=>!keys.has(k)))return stop('invalid')
    const input=normalize(structuredClone(raw))
    if(input.status)return input
    const db=await database.read()
    if(guard()!==true)return stop('stale')
    const result=plan(db,input,undefined,undefined,selected)
    if(result.token!==token||guard()!==true)return stop('stale')
    return {status:'ready',items:result.pending}
   }catch{return stop('unavailable')}
  }
 }
 // The host owns the journal. A caller may name only the bound occurrence,
 // never a snapshot, a patch, a row to refund, or another entry's receipt.
 if(flow&&typeof database.undoExecution==='function')commands.undo=async(raw,token,guard)=>{
  try{
   const input=normalize(structuredClone(raw))
   if(input.status)return input
   const stamp=content?.stamp()
   const current=()=>guard()===true&&(!page||text(stamp)&&stamp===content.stamp())
   if(!current())return stop('stale')
   const checkReceipt=db=>current()&&visiblePrior(db,input)?.status==='replay'
   return await database.undoExecution({operationId:input.operationId,fingerprint:input.fingerprint,token,current,checkReceipt})
  }catch{return stop('unavailable')}
 }
 if(ruling)commands.review=event=>receipt(event,true)
 if(page)Object.assign(commands,{readContent,invalidate:replace=>{generation++;session++;replace?.({items:[]})}})
 return Object.freeze(commands)
}

const stages={ready:'available',committed:'available',replay:'available',blocked:'empty',stale:'empty',
 invalid:'error',failed:'error',ambiguous:'error',conflict:'error',unavailable:'unavailable',timeout:'timeout'}
export function safeLinkageSummary(row){
 if(!row||row.code==='STATE_LINKAGE_EMPTY')return {stage:'empty',code:'STATE_LINKAGE_EMPTY'}
 if(typeof row.code==='string'){
  const status=Object.keys(stages).find(k=>'STATE_LINKAGE_'+k.toUpperCase()===row.code)
  row={...row,status}
 }
 if(typeof row.status!=='string'||!Object.hasOwn(stages,row.status))return {stage:'error',code:'STATE_LINKAGE_DIAGNOSTIC'}
 const out={stage:stages[row.status],code:'STATE_LINKAGE_'+row.status.toUpperCase()}
 if(num(row.members)&&num(row.claims)&&num(row.lines)&&row.lines<=row.claims&&row.claims<=8192&&row.members<=256)
  Object.assign(out,{members:row.members,claims:row.claims,lines:row.lines,merged:row.claims-row.lines})
 return out
}
export const stateLinkageDataReader=(read,reader)=>async()=>{
 const base=await reader?.()
 try{return {...base,stateLinkage:safeLinkageSummary(await read())}}
 catch{return {...base,stateLinkage:safeLinkageSummary({status:'error'})}}
}

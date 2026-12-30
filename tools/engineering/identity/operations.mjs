// Trusted Node rehearsal, never a generic patch endpoint.
import {isDeepStrictEqual as equal} from 'node:util'
import {planPeople,livePeople} from '../adoption/person.mjs'
import {provide} from '../base/base.mjs'
import {matrixSources,readScope,tableForKind} from '../atlas/sources.mjs'
import {selectPerson} from '../atlas/origins.mjs'
import {sourcePlan,sourceProof} from './source.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const named=new Set([D,...['place','organization','asset','facility'].map(tableForKind)])
const text=x=>typeof x==='string'&&Boolean(x.trim())
const only=(obj,keys)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).every(k=>keys.includes(k))
const check=(ok,code='IDENTITY_REVIEW')=>{if(!ok)throw Object.assign(Error(code),{code})}
const addr=(table,id)=>JSON.stringify([table,id])
const live=(state,t,id)=>Object.hasOwn(state.tables[t]??{},id)
const tickets=new WeakMap()

// Only an exact in-flight array from a confirmed unit can relax name checks.
// Keep the native key for character origins and every other structural key.
// Protect a previously bound origin against reassignment even by a link-only edit.
export function checkObjects(before,after,changes,operationId,native){
 const ticket=tickets.get(changes)
 tickets.delete(changes)
 if(ticket)check(ticket.operationId===operationId&&equal(ticket.rows,changes),'IDENTITY_DENIED')
 const remaining=[]
 for(const [id,row] of Object.entries(before.tables[E]??{})){
  const key=row.values.origin_record_ref
  if(row.values.kind!=='character'||!key)continue
  const next=after.tables[E]?.[id]
  check(next,'IDENTITY_ORIGIN_CHANGED')
  const prior=before.tables[R]?.[key]?.values,now=after.tables[R]?.[key]?.values
  check(next.values.kind==='character'&&next.values.origin_record_ref===key&&prior&&now&&
   ['owner_table','owner_row_uuid','owner_field','target_table','target_row_uuid','target_field','reference_kind','resolution_status']
    .every(k=>prior[k]===now[k]),'IDENTITY_ORIGIN_CHANGED')
 }
 for(const change of changes){
  const t=change.tableId??change.table,id=change.recordId??change.id
  const a=before.tables[t]?.[id]?.values,b=after.tables[t]?.[id]?.values
  if(!ticket){
   check(!['sourceDefinition','personAdoption'].some(key=>Object.hasOwn(change.metadata??{},key)),'IDENTITY_DENIED')
   for(const k of ['personAdoption','sourceDefinition']){
    const prior=before.tables[t]?.[id]?.metadata?.[k]
    if(prior)check(!change.remove&&equal(prior,after.tables[t]?.[id]?.metadata?.[k]),'IDENTITY_DENIED')
   }
   if(t===E)check(a&&b&&a.kind===b.kind&&a.origin_record_ref===b.origin_record_ref&&
    a.type_ref===b.type_ref&&a.instance_name===b.instance_name,'IDENTITY_DENIED')
   if(t===R&&[a,b].some(v=>v?.owner_table===E&&['type_ref','origin_record_ref'].includes(v.owner_field)))
    check(equal(a,b),'IDENTITY_DENIED')
  }
  if(b&&named.has(t)&&(!a||a.name!==b.name)){
   check(ticket,'IDENTITY_DENIED')
   continue
  }
  if(t===E&&b?.kind==='item'&&(!a||a.instance_name!==b.instance_name)){
   check(ticket&&b.type_ref&&!b.origin_record_ref,'IDENTITY_DENIED')
   continue
  }
  remaining.push(change)
 }
 native(before,after,remaining)
}

function plan({state,scope,api,owner,current,access},request){
 const {intentRef,steps}=request
 check(readScope(state,scope)&&current()===true,'IDENTITY_DENIED')
 const meta=api.matrixRecordIndex(state)
 check(meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
 const changes=[],items=[],slots=new Set(),targets=new Set(),sources=[],imports=[]
 const fresh=(table,id)=>!live(state,table,id)&&!meta.has(table+'#'+id)
 function reserve(table,id){
  const key=addr(table,id)
  check(text(id)&&!targets.has(key))
  targets.add(key)
 }
 function insert(tableId,recordId,values,metadata){
  reserve(tableId,recordId)
  check(fresh(tableId,recordId))
  changes.push({tableId,recordId,values,...(metadata?{metadata}:{})})
 }
 function select(kind,id){
  check(text(id))
  const [row]=matrixSources({state,api,scope,requests:[{kind,id}],meta,current})
  check(row?.id===id&&row.kind===kind)
  return row
 }
 for(const step of steps){
  const {action,kind,name,id,slot,template}=step??{}
  const table=kind==='person'?D:tableForKind(kind)
  check(table)
  if(action==='adopt'){
   check(only(step,['action','kind','sourceKey'])&&text(step.sourceKey)&&table!==D&&table!==E)
   const doc=access.source(step.sourceKey),proof=sourceProof(doc,api.digest)
   check(proof?.kind==='world'&&proof.records.length===1)
   const row=doc.definition.matrix.changes[0]
   check(only(row,['tableId','recordId','values'])&&row.tableId===table&&
    only(row.values,['name'])&&text(row.values.name))
   sources.push(proof)
   imports.push({row,kind,index:items.length})
   items.push(null)
   continue
  }
  check(text(name))
  if(action==='rename'){
   check(only(step,['action','kind','name','id'])&&text(id))
   let target=id,from
   if(kind==='person'){
    const p=selectPerson(state,api,'author',id,meta)
    check(p)
    target=p.destination
    from=p.card.name
   }else{
    from=select(kind,id).label
    if(kind==='instance'){
     const v=state.tables[E][id].values
     check(v.kind==='item'&&v.type_ref&&!v.origin_record_ref)
    }
   }
   reserve(table,target)
   if(from!==name)changes.push({tableId:table,recordId:target,values:table===E?{instance_name:name}:{name}})
   items.push({kind,action:from===name?'reuse':action,name,from})
   continue
  }
  check(action==='create'&&only(step,['action','kind','name','slot',...(table===E?['template']:[])])&&
   text(slot)&&!slots.has(slot))
  slots.add(slot)
  const key=role=>'obj-'+api.digest([owner,intentRef,slot,kind,role])
  const recordId=key('primary')
  if(table===E){
   check(only(template,['kind','id'])&&template.kind==='asset')
   select('asset',template.id)
   insert(E,recordId,{kind:'item',instance_name:name,type_ref:key('link')})
   insert(R,key('link'),{owner_table:E,owner_row_uuid:recordId,owner_field:'type_ref',
    target_table:tableForKind('asset'),target_row_uuid:template.id,reference_kind:'record',resolution_status:'resolved'})
  }else{
   insert(table,recordId,{name})
   if(table===D)for(const c of api.characterOriginChanges({entityId:key('person'),dossierId:recordId,originId:key('link')}))
    insert(c.tableId,c.recordId,c.values)
  }
  items.push({kind,action,name})
 }
 if(sources.length){
  const result=sourcePlan({state,api,scope,current,sources,metadata:meta})
  check(result.status==='ready'&&result.items.length===imports.length)
  for(const [i,{row,kind,index}] of imports.entries()){
   const {tableId,recordId,values}=row
   const {records,...sourceDefinition}=sources[i]
   const action=result.items[i].status
   if(action==='create')insert(tableId,recordId,structuredClone(values),{sourceDefinition})
   else reserve(tableId,recordId)
   items[index]={kind,action,name:action==='reuse'?select(kind,recordId).label:values.name}
  }
 }
 check(current()===true,'IDENTITY_DENIED')
 return {review:{items,rows:changes.length},changes,sources}
}
export async function previewObjects({pin,api,scope,owner,principal,access,current},input){
 const request=structuredClone(input)
 check(only(request,['intentRef','steps'])&&text(request.intentRef)&&text(owner)&&text(principal)&&
  Array.isArray(request.steps)&&request.steps.length>0&&request.steps.length<=100)
 const {intentRef}=request
 const isPerson=s=>s?.kind==='person'&&s.action==='adopt'
 const people=request.steps.some(isPerson)
 check(!people||request.steps.every(isPerson))
 const operationId='identity:'+api.digest([owner,intentRef])
 const expected={kind:people?'cast-adoption':'stable-object',proof:api.digest([owner,principal,scope,request])}
 function authorize(stage){
  check(current()===true,'IDENTITY_DENIED')
  const policy=access(stage.snapshot)
  check(request.steps.every(s=>policy.grant(intentRef,structuredClone(s))===true),'IDENTITY_DENIED')
  const prior=stage.snapshot.state.runtime.receipts?.[operationId]
  if(prior)check(prior.result?.source?.kind===expected.kind&&prior.result.source.proof===expected.proof,'OPERATION_CONFLICT')
  else check(!stage.detached(operationId),'OPERATION_DETACHED')
  return {prior,policy}
 }
 const prepare=(stage,policy)=>{
  const options={state:stage.snapshot.state,scope:{...scope,audience:'author'},owner,api,current,access:policy,
   principal,token:stage.token}
  return people?planPeople(options,request.steps):plan(options,request)
 }
 async function initial(){
  const stage=await pin()
  const {prior,policy}=authorize(stage)
  if(prior)return {replayed:true,applied:prior.revision}
  return {plan:prepare(stage,policy),token:stage.token,revision:stage.snapshot.revision}
 }
 const {plan:prepared,token,revision,replayed,applied}=await initial()
 if(replayed)return {status:'replayed',applied}
 const {review,changes,sources}=prepared
 // Normal previews and diagnostics never contain conflict values. A
 // separate authorized request reads just one person's current comparison.
 const privateView=people?{async compare(position){
  check(Number.isSafeInteger(position)&&position>=0&&position<request.steps.length,'ADOPTION_DENIED')
  const latest=await pin()
  const {prior,policy}=authorize(latest)
  check(!prior&&latest.token===token&&latest.snapshot.revision===revision,'ADOPTION_STALE')
  const next=prepare(latest,policy)
  check(equal(next,prepared)&&current()===true,'ADOPTION_STALE')
  return structuredClone(next.comparisons[position])
 }}:{}
 if(prepared.blocked)return {status:'review',review,...privateView}
 if(!changes.length)return {status:'reuse',review,...privateView}
 const source=people?{...expected,adoptions:prepared.adoptions}:sources.length?{...expected,sourceArchives:sources}:expected
 const unit=provide({owner:people?'CREATE':'WORLD',id:people?'cast.person.adopt':'world.identity.apply',
  kind:'command',scope:'story',version:1,inputs:['intentRef'],returns:['receipt'],
  reads:people?['object-identities','portable-profiles']:['object-identities'],writes:['object-identities'],
  receipt:'identity-applied',permissions:people?['adopt-person']:['edit-world-identity'],checks:['verified-identity'],onDisable:'release'},
 async({guard,input})=>{
  guard()
  check(input.intentRef===intentRef,'IDENTITY_DENIED')
  const latest=await pin()
  guard()
  const {prior,policy}=authorize(latest)
  if(prior)check(equal(prior.result.source,source),'OPERATION_CONFLICT')
  else{
   check(latest.token===token&&latest.snapshot.revision===revision,'ATLAS_PREVIEW_STALE')
   check(equal(prepare(latest,policy),prepared),'ATLAS_PREVIEW_STALE')
  }
  guard()
  const rows=structuredClone(changes)
  tickets.set(rows,{operationId,rows:changes})
  // The last IDB comparison must stay synchronous. Consult only live
  // grants and the already pinned book gateway, never a second database.
  const valid=()=>{
   guard()
   let index=0
   for(const step of request.steps){
    if(policy.grant(intentRef,structuredClone(step))!==true)return false
    if(!people&&step.action==='adopt'&&!equal(sources[index++],sourceProof(policy.source(step.sourceKey),api.digest)))return false
   }
   return current()===true&&(!people||livePeople(policy,prepared.leases))
  }
  try{return {receipt:await latest.submit(operationId,rows,source,valid)}}
  finally{tickets.delete(rows)}
 })
 return {status:'ready',review:structuredClone(review),unit,intentRef,...privateView}
}

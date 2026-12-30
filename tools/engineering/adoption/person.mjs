// Isolated author planner. Inputs are selected source references, never
// user-supplied rows. Existing Matrix dossiers own their adoption evidence.
import {isDeepStrictEqual as equal} from 'node:util'
import {absent,known} from '../atlas/evidence.mjs'
import {readScope} from '../atlas/sources.mjs'
import {selectPerson,containsLockedName} from '../atlas/origins.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const plain=x=>!!x&&Object.getPrototypeOf(x)===Object.prototype
const only=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k))
const text=v=>typeof v==='string'&&!!v.trim()
const hash=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v)
const version=n=>Number.isSafeInteger(n)&&n>0
const check=(ok,code='ADOPTION_REVIEW')=>{if(!ok)throw Object.assign(Error(code),{code})}
const deny=ok=>check(ok,'ADOPTION_DENIED')
const here=(state,t,id)=>Object.hasOwn(state.tables[t]??{},id)
const signature=(api,key,value)=>api.digest([key,value])

function reference(api,step){
 check(only(step,['kind','action','namespace','sourceKey','copy','decision'])&&
  step.kind==='person'&&step.action==='adopt'&&['genesis','shared'].includes(step.namespace)&&
  hash(step.sourceKey)&&(!Object.hasOwn(step,'copy')||text(step.copy)))
 return api.digest([step.namespace,step.sourceKey,step.copy??null])
}

function indexOf(state){
 const bindings=new Map(),prior=new Set(),links=new Map()
 for(const [id,row] of Object.entries(state.tables[E])){
  const origin=row.values.origin_record_ref
  if(text(origin))links.set(origin,links.has(origin)?null:id)
 }
 for(const [id,row] of Object.entries(state.tables[D])){
  if(!Object.hasOwn(row.metadata??{},'personAdoption'))continue
  const ref=row.metadata.personAdoption
  check(hash(ref?.association)&&!bindings.has(ref.association))
  bindings.set(ref.association,id)
 }
 for(const receipt of Object.values(state.runtime.receipts??{})){
  if(receipt.result?.source?.kind!=='cast-adoption')continue
  for(const key of receipt.result.source.adoptions??[])prior.add(key)
 }
 return {bindings,prior,links}
}

function locate({state,scope,api,owner,meta,index},step,association){
 const id=index.bindings.get(association)
 if(!id){
  check(!index.prior.has(association))
  // A legacy shared import has a product-defined deterministic address.
  // It has no comparable baseline. Do not silently claim it or clone it.
  if(step.namespace==='shared'){
   check(text(api.SHARED_CHARACTER_PREFIX))
   const legacy=api.SHARED_CHARACTER_PREFIX+step.sourceKey
   check(!here(state,D,legacy)&&!meta.has(D+'#'+legacy))
  }
  const key=role=>'cast-'+api.digest([owner,association,role])
  return {dossierId:key('dossier'),entityId:key('entity'),originId:key('origin')}
 }
 const row=state.tables[D][id],ref=row.metadata.personAdoption
 check(only(ref,['association','entityId','originId','version','fields'])&&
  version(ref.version)&&plain(ref.fields)&&ref.fields.name&&Object.values(ref.fields)
   .every(v=>only(v,['version','stamp'])&&version(v.version)&&v.version<=ref.version&&hash(v.stamp)))
 check(index.links.get(ref.originId)===ref.entityId&&
  (absent(row,'entity_ref')||known(row,'entity_ref')===ref.entityId))
 for(const [table,key] of [[D,id],[E,ref.entityId],[R,ref.originId]]){
  const binding=meta.get(table+'#'+key)
  check(binding?.scope_session_id&&binding.scope_branch_id&&
   known(state.tables[table]?.[key],'row_uuid')===key&&api.matrixRecordVisible(state,table,key,scope,meta))
 }
 const selected=selectPerson(state,api,'author',ref.entityId,meta)
 check(selected?.destination===id&&selected.link===ref.originId&&
  api.matrixRecordVisible(state,D,id,scope,meta)&&!row.metadata.sourceDefinition)
 return {dossierId:id,entityId:ref.entityId,originId:ref.originId,row,ref}
}

function localValue(state,scope,api,entry,spec){
 const {row,dossierId}=entry,key=spec.key
 if(!row)return undefined
 deny(api.matrixFieldVisible(spec,row,scope,D,state,dossierId)===true)
 check(!Object.hasOwn(row.formulas??{},key))
 if(!Object.hasOwn(row.values,key)&&!Object.hasOwn(row.states,key))return undefined
 if(row.states[key]==='cleared'&&row.values[key]===null)return null
 check(row.states[key]==='known'&&typeof row.values[key]==='string')
 return row.values[key]
}

function validateField(api,spec,value){
 check(spec&&api.portableCharacterField(spec)&&!spec.ref&&spec.key!=='life_stage')
 // Explicit null is reserved for a trusted, separately authorized clearing.
 if(value===null){check(!spec.required&&spec.key!=='name');return}
 check(text(value)&&value.length<=8000&&(spec.key!=='name'||value===value.trim()))
 let parsed
 try{parsed=api.decode(value,spec)}catch{check(false)}
 check(parsed[1]==='known'&&parsed[0]===value)
}

function reconcile(options,step,profile,association,entry){
 const {api,scope,access,state,specs,principal,token,owner}=options
 const {dossierId,entityId,originId,ref}=entry
 const {fields}=profile
 check(only(profile,['namespace','sourceId','version','fields'])&&profile.namespace===step.namespace&&
  profile.sourceId===step.sourceKey&&version(profile.version)&&plain(fields)&&text(fields.name))
 check(!ref||profile.version>=ref.version,'ADOPTION_STALE')
 const baseline={...ref?.fields},values={},states={},outcomes={},conflicts=[],comparison=[]
 const choice=step.decision
 const proof=api.digest([owner,principal,token,association,profile])
 if(choice!==undefined)check(only(choice,['proof','fields'])&&choice.proof===proof&&plain(choice.fields),'ADOPTION_STALE')
 for(const [key,value] of Object.entries(fields)){
  const spec=specs.get(key)
  validateField(api,spec,value)
  deny(access.target(entityId,key)===true)
  if(value===null)deny(access.clear?.(step.namespace,step.sourceKey,key)===true)
  const local=localValue(state,scope,api,entry,spec)
  if(entry.row)for(const candidate of [value,local])
   if(typeof candidate==='string')deny(!containsLockedName(entry.row,candidate))
  const incoming=signature(api,key,value)
  const previous=ref?.fields[key],original=previous?.stamp
  if(previous&&previous.version===profile.version&&original!==incoming)check(false,'ADOPTION_STALE')
  let result
  if(!ref)result='new'
  else if(incoming===original)result=local===value?'same':'local'
  else if(local===value)result='agreed'
  else if(original?local!==undefined&&signature(api,key,local)===original:local===undefined)result='source'
  else{
   const answer=choice?.fields[key]
   conflicts.push(key)
   check(answer===undefined||['local','source'].includes(answer))
   result=answer===undefined?'conflict':answer==='local'?'keep':'accept'
  }
  outcomes[key]=result
  if(result!=='same')comparison.push({key,result,local,source:value})
  if(result==='conflict')continue
  if(original!==incoming)baseline[key]={stamp:incoming,version:profile.version}
  if(['new','source','accept'].includes(result)&&local!==value){
   values[key]=value
   if(value===null)states[key]='cleared'
  }
 }
 if(choice)check(Object.keys(choice.fields).every(key=>conflicts.includes(key)))
 if(Object.values(outcomes).includes('conflict')){
  return {review:{action:'review',outcomes,proof},comparison,changes:[]}
 }
 const changes=[]
 if(!ref||!equal(baseline,ref.fields)||Object.keys(values).length){
  // Advance visible fields together on a real edit. Never touch a field
  // the source omitted, or write merely to advertise an unchanged edition.
  for(const key of Object.keys(fields))baseline[key]={...baseline[key],version:profile.version}
  const personAdoption={association,entityId,originId,version:profile.version,fields:baseline}
  changes.push({tableId:D,recordId:dossierId,values,metadata:{personAdoption},
   ...(Object.keys(states).length?{states}:{})})
  if(!ref)changes.push(...api.characterOriginChanges({entityId,dossierId,originId}))
 }
 const action=!ref?'create':changes.length?'update':'reuse'
 return {review:{action,outcomes},comparison,changes}
}

// One batch, one metadata index. A source approved twice for two distinct
// local instances is read once per snapshot. No address is returned to views.
export function planPeople({state,scope,owner,api,access,principal,current,token},steps){
 scope=readScope(state,scope)
 deny(scope?.audience==='author'&&current()===true&&text(token)&&text(owner)&&text(principal))
 check(Array.isArray(steps)&&steps.length>0&&steps.length<=100)
 const meta=api.matrixRecordIndex(state),index=indexOf(state)
 check(meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
 const specs=new Map(state.schema[D].fields.map(f=>[f.key,f]))
 const options={state,scope,owner,api,access,principal,token,meta,index,specs}
 const changes=[],items=[],comparisons=[],adoptions=new Set(),profiles=new Map(),targets=new Set(),leases=[]
 for(const step of steps){
  const association=reference(api,step)
  check(!adoptions.has(association))
  adoptions.add(association)
  const {namespace,sourceKey}=step,key=namespace+':'+sourceKey
  deny(access.coverage(namespace,sourceKey)===true)
  if(!profiles.has(key))profiles.set(key,structuredClone(access.profile(namespace,sourceKey)))
  const profile=profiles.get(key)
  const stamp=api.digest(profile)
  deny(profile&&access.live(namespace,sourceKey,profile.version,stamp)===true)
  const entry=locate(options,step,association)
  check(!targets.has(entry.dossierId))
  targets.add(entry.dossierId)
  const part=reconcile(options,step,profile,association,entry)
  if(!entry.row)for(const {tableId,recordId} of part.changes)
   check(!here(state,tableId,recordId)&&!meta.has(tableId+'#'+recordId))
  items.push(part.review)
  comparisons.push(part.comparison)
  changes.push(...part.changes)
  leases.push({namespace,sourceKey,version:profile.version,stamp,entityId:entry.entityId,
   fields:Object.keys(profile.fields),clears:Object.keys(profile.fields).filter(k=>profile.fields[k]===null)})
 }
 deny(current()===true&&livePeople(access,leases))
 const review=items.some(p=>p.action==='review')
 return {blocked:review,review:{items,rows:review?0:changes.length},changes:review?[]:changes,
  adoptions:[...adoptions],comparisons,leases,sources:[]}
}

// No source reads inside IDB. Each live() is an instant check on a pinned
// source generation, invalidated by host history, content or grant changes.
export function livePeople(access,leases){
 return leases.every(({namespace,sourceKey,version,stamp,entityId,fields,clears})=>
  access.coverage(namespace,sourceKey)===true&&access.live(namespace,sourceKey,version,stamp)===true&&
  fields.every(key=>access.target(entityId,key)===true)&&
  clears.every(key=>access.clear?.(namespace,sourceKey,key)===true))
}

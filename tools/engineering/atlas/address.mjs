// Isolated CAST experiment. Bind exactly ONE approved scene + perspective
// outside the module. References come from the accepted historical snapshot.
// No user-supplied speaker, lookup text, recipients, clock or grants.
import {provide} from '../base/base.mjs'
import {compileTerms} from '../base/terms.mjs'
import {selectPerson,containsLockedName} from './origins.mjs'

const R='T_DYN_RELATIONS_PACTS',K='T_DYN_COGNITION',F='T_STATIC_FACTS',A='M_ACCESS_RULES'
const L='M_LIST_VALUES',E='T_DYN_EVENTS',P='T_DYN_EVENT_PARTICIPANTS',T='M_WORLD_TIME',D='T_CHAR_DOSSIER'
const text=v=>typeof v==='string'&&!!v.trim()
const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined
const absent=(row,key)=>!Object.hasOwn(row.values,key)&&!Object.hasOwn(row.states,key)
const unavailable=()=>({status:'unavailable'})

// Character projection for words and evidence. Only the trusted policy
// joins private disclosure rules and event pointers. Never forward a rule or raw record.
function projection(state,api,scene){
 const {subject,speaker,tick}=scene
 const anchor=state.runtime.scope
 if(!text(subject)||!text(speaker)||!Number.isSafeInteger(tick)||
    !['world_ref','session_ref','branch_ref'].every(k=>text(anchor[k])&&anchor[k]===scene[k]))return
 const meta=api.matrixRecordIndex(state)
 if(meta.size!==Object.keys(state.tables.X_RECORD_META??{}).length)return
 const scope=api.indexedKnowledgeScope(state,{...anchor,audience:'character',subject_ref:subject})
 const policy={...anchor,audience:'author'}
 const people=new Map()
 function person(id){
  if(!people.has(id)){
   const restricted={...api,
    matrixRecordVisible:(s,t,i)=>api.matrixRecordVisible(s,t,i,scope,meta),
    matrixFieldVisible:(field,row,_,t,s,i)=>api.matrixFieldVisible(field,row,scope,t,s,i)}
   people.set(id,selectPerson(state,restricted,'reader',id,meta))
  }
  return people.get(id)
 }
 if(!person(subject)||!person(speaker))return
 function record(table,id,role=scope){
  if(!text(id)||!Object.hasOwn(state.tables[table]??{},id))return
  const row=state.tables[table][id]
  if(known(row,'row_uuid')!==id||!api.matrixRecordVisible(state,table,id,role,meta))return
  return row
 }
 function read(table,id,key,role=scope){
  const row=record(table,id,role),field=state.schema[table]?.fields.find(f=>f.key===key)
  if(row&&field&&api.matrixFieldVisible(field,row,role,table,state,id))return known(row,key)
 }
 function owned(child,table,id,field){
  return known(child,'owner_table')===table&&known(child,'owner_row_uuid')===id&&known(child,'owner_field')===field
 }
 function time(table,id,field,role=scope){
  const ref=read(table,id,field,role),row=record(T,ref,role)
  if(!row||!owned(row,table,id,field)||known(row,'precision')!=='tick'||
     !absent(row,'calendar_ref')||!absent(row,'relative_anchor_ref')||known(row,'value_state')!=='known')return
  const value=read(T,ref,'tick',role)
  if(Number.isSafeInteger(value))return value
 }
 function disclose(id,listeners){
  const key='disclosure_permission',refs=read(K,id,key,policy)
  if(!Array.isArray(refs)||!refs.length)return false
  const recipients=new Set()
  let everyone=false
  for(const ref of refs){
   const row=record(A,ref,policy)
   if(!row||!owned(row,K,id,key)||known(row,'value_state')!=='known'||
      known(row,'permission')!=='disclose'||!absent(row,'condition_ref')||!absent(row,'task_key'))return false
   const kind=known(row,'audience_kind'),recipient=known(row,'audience_entity_ref')
   if(kind==='character'&&text(recipient)){
    if(!listeners.has(recipient))continue
    recipients.add(recipient)
   }else if(kind==='public'&&absent(row,'audience_entity_ref'))everyone=true
   else return false
   if(known(row,'decision')!=='allow')return false
  }
  return everyone||recipients.size===listeners.size
 }
 // Confirm the pair actually cites this fact. A second speaker with the
 // same addressee cannot borrow another pair's designation.
 function linked(relation,fact){
  const refs=read(R,relation,'formation_chain')
  return Array.isArray(refs)&&refs.some(ref=>{
   const row=record(L,ref)
   return row&&owned(row,R,relation,'formation_chain')&&known(row,'value_state')==='known'&&
    read(L,ref,'item_type')==='reference'&&read(L,ref,'target_table')===F&&
    read(L,ref,'target_row_uuid')===fact&&absent(row,'target_field')
  })
 }
 // The host supplies only registered term facts and their corresponding
 // directional edges. An arbitrary proposition is never parsed as a nickname.
 function form({relation,fact,knowledge,until},at,listeners){
  const target=read(R,relation,'target_ref')
  if(read(R,relation,'subject_ref')!==speaker||!person(target)||
     !linked(relation,fact)||read(F,fact,'domain')!=='称谓'||
     read(F,fact,'object_ref')!==target||read(K,knowledge,'subject_ref')!==subject||
     read(K,knowledge,'target_fact_ref')!==fact||read(K,knowledge,'epistemic_level')!=='K3'||
     known(record(K,knowledge),'belief_truth_status')!=='正确')return
  const start=time(R,relation,'effective_from'),end=until===null?Infinity:time(E,until,'story_time',policy)
  // A retired form can still be recognized if someone says it again.
  const begin=Math.max(start,time(F,fact,'effective_time'))
  if(!(begin<=at&&begin<end&&time(K,knowledge,'acquisition_time')<=tick))return
  if(listeners&&at>=end)return
  if(!absent(record(R,relation),'relation_validity_period')||!absent(record(K,knowledge),'understanding_scope')||
     !['condition','applicable_scope','world_rule_ref'].every(k=>absent(record(F,fact),k)))return
  if(listeners&&(target!==scene.target||!disclose(knowledge,listeners)))return
  const label=read(F,fact,'proposition'),card=person(target)
  if(!text(label)||containsLockedName(state.tables[D][card.destination],label))return
  return {id:target,label}
 }
 return {person,read,time,policy,form}
}

// A registration has one active source per pair, fact and perspective.
// Neither submission order nor a second unbounded copy can extend a grant.
function registrations(bindings){
 const rows=new Map()
 for(const item of bindings){
  const key=JSON.stringify([item.relation,item.fact])
  if(!rows.has(key))rows.set(key,item)
  const prior=rows.get(key)
  if(prior&&(item.until!==prior.until||item.knowledge!==prior.knowledge))rows.set(key,null)
 }
 return [...rows.values()].filter(Boolean)
}

function suggest(view,scene){
 if(scene.subject!==scene.speaker||!view.person(scene.target)||!Array.isArray(scene.audience)||
    !scene.audience.includes(scene.target)||!scene.audience.every(id=>view.person(id)))return unavailable()
 const listeners=new Set(scene.audience)
 const choices=new Set()
 for(const item of scene.bindings){
  const found=view.form(item,scene.tick,listeners)
  if(found)choices.add(found.label)
 }
 return choices.size?{status:'available',choices:[...choices]}:unavailable()
}

// Revisit a verified, literal address witnessed at the time of the event.
// The words are already in the subject's record. No substring search and
// no disclosure of the original addressee to the recognizing observer.
function recognize(view,scene,normalize,current){
 const {read,time,policy}=view,{hearing,participant,subject,speaker,tick}=scene
 if(read(K,hearing,'subject_ref')!==subject||read(K,hearing,'epistemic_level')!=='K1'||
    read(K,hearing,'acquisition_channel')!=='亲耳听见'||read(K,hearing,'proposition_granularity')!=='当面称呼原词')return unavailable()
 const event=read(K,hearing,'event_ref',policy),at=time(E,event,'story_time',policy)
 if(!(at<=tick)||time(K,hearing,'acquisition_time')!==at||
    read(P,participant,'event_ref',policy)!==event||read(P,participant,'entity_ref',policy)!==speaker||
    read(P,participant,'role',policy)!=='participant')return unavailable()
 const word=read(K,hearing,'subjective_belief')
 if(!text(word))return unavailable()
 const byPerson=new Map()
 for(const item of scene.bindings){
  const found=view.form(item,at)
  if(!found)continue
  if(!byPerson.has(found.id))byPerson.set(found.id,{...found,aliases:[]})
  else byPerson.get(found.id).aliases.push(found.label)
 }
 const terms=compileTerms({mode:'object',entries:byPerson.values(),normalize,current})
 const hit=terms.resolve(word)
 if(hit.status==='matched'){
  // Recognizing a familiar person is no proof of knowing their dossier
  // name. Offer another independently known, unambiguous handle if unique.
  const {label,aliases}=byPerson.get(hit.id)
  const other=new Set([label,...aliases].filter(x=>normalize(x)!==normalize(word)&&terms.resolve(x).id===hit.id))
  return other.size===1?{status:'recognized',as:[...other][0]}:{status:'recognized'}
 }
 return {status:hit.status==='ambiguous'?'ambiguous':'heard'}
}

// current() includes the host's irrevocable story, scene and authorization
// generation. Rebind on change, and abort the old dispatch workspace.
export function bindAddress({state,api,scene,current}){
 const bound=structuredClone(scene)
 bound.bindings=registrations(bound.bindings)
 const live=()=>{try{return current()===true}catch{return false}}
 let checks=0,errors=0
 function read(){
  if(!live())return unavailable()
  checks++
  try{
   if(bound.kind!=='direct')return unavailable()
   const view=projection(state,api,bound)
   if(!view)return unavailable()
   const answer=bound.purpose==='suggest'?suggest(view,bound):
    bound.purpose==='recognize'?recognize(view,bound,api.normalizeIdentityName,live):unavailable()
   if(live())return answer
  }catch{errors++}
  return unavailable()
 }
 const unit=provide({owner:'CAST',id:'cast.address.read',version:1,kind:'query',scope:'task',
  inputs:[],returns:['result'],permissions:['address-read'],reads:['registered-addresses'],
  writes:[],receipt:'none',checks:['scene-knowledge'],onDisable:'release'},
 ({guard})=>{guard();return {result:read()}})
 return Object.freeze({unit,read,report:()=>live()?{checks,errors}:null})
}

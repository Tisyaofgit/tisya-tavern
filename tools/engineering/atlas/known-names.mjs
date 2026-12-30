// A name learned by one observer is an observation, never an edit to the
// object's public aliases. Knowledge of a word does not prove a parent,
// ownership, template, narrator's description, or a second language.
import {tableForKind} from './sources.mjs'
import {evidence,known,absent} from './evidence.mjs'

const K='T_DYN_COGNITION',F='T_STATIC_FACTS',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const text=v=>typeof v==='string'&&!!v.trim()
const key=(kind,id)=>JSON.stringify([kind,id])
export function knownNames({state,api,meta,scope,sources,observations,tick}){
 if(scope.audience!=='character'||!text(scope.subject_ref)||!Number.isSafeInteger(tick))return []
 const {record,read,owned,time}=evidence({state,api,scope,meta})
 const candidates=new Map(sources.map(row=>[key(row.kind,row.id),row]))
 const result=new Map()
 function pointsTo(entity,kind,id){
  if(kind==='instance')return entity===id
  // Do not promote "I know the name of this key" to its entire type.
  if(!['place','organization'].includes(kind)||read(E,entity,'kind')!==kind)return false
  const field='origin_record_ref',ref=read(E,entity,field),link=record(R,ref)
  return !!link&&owned(link,E,entity,field)&&read(R,ref,'reference_kind')==='record'&&
   read(R,ref,'resolution_status')==='resolved'&&read(R,ref,'target_table')===tableForKind(kind)&&
   read(R,ref,'target_row_uuid')===id&&absent(link,'target_revision')&&
   (absent(link,'target_field')||read(R,ref,'target_field')==='name')
 }
 for(const {kind,id,knowledge} of observations){
  const ref=key(kind,id),row=candidates.get(ref)
  if(!row||read(K,knowledge,'subject_ref')!==scope.subject_ref||
     read(K,knowledge,'epistemic_level')!=='K3'||known(record(K,knowledge),'belief_truth_status')!=='正确'||
     !absent(record(K,knowledge),'understanding_scope')||!(time(K,knowledge,'acquisition_time')<=tick))continue
  const fact=read(K,knowledge,'target_fact_ref')
  const domain=read(F,fact,'domain')
  if(!['对象称名','个人指称'].includes(domain)||!(time(F,fact,'effective_time')<=tick)||
     !['condition','applicable_scope','world_rule_ref'].every(k=>absent(record(F,fact),k))||
     !pointsTo(read(F,fact,'object_ref'),kind,id))continue
  const word=read(F,fact,'proposition')
  if(!text(word)||domain==='对象称名'&&row.label!==word&&!row.aliases.includes(word))continue
  if(!result.has(ref))result.set(ref,{kind,id,words:new Set()})
  result.get(ref).words.add(word)
 }
 return [...result.values()].map(({kind,id,words})=>{
  const [label,...aliases]=[...words].sort()
  return {kind,id,label,aliases}
 })
}

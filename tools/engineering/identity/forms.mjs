// A trusted author rehearsal. Bind fresh handles for one verified, immutable
// workspace generation. Neither a person name nor a pasted form code is a handle.
import {isDeepStrictEqual as equal} from 'node:util'
import {selectPerson} from '../atlas/origins.mjs'
import {absent,known} from '../atlas/evidence.mjs'
import {readScope} from '../atlas/sources.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',S='T_DYN_ENTITY_STATE',R='T_DYN_RELATIONS_PACTS'
const allowed=new Map([[D,['voice','scene_personality_desc']],[S,['posture','live_appearance']],[R,['attitude_tag','interaction_pattern']]])
const text=x=>typeof x==='string'&&!!x.trim()
const record=x=>x&&Object.getPrototypeOf(x)===Object.prototype
const only=(obj,keys)=>record(obj)&&Object.keys(obj).every(k=>keys.includes(k))
const check=ok=>{if(!ok)throw Object.assign(Error('IDENTITY_FORM_DENIED'),{code:'IDENTITY_FORM_DENIED'})}
const coordinate=(table,id)=>JSON.stringify([table,id])

// Only the entity is a writable endpoint. An old dossier/state pointer is
// evidence to review, never permission to insert another row or rebind it.
function dynamicIndex(tables){
 const rows=new Map(),endpoints=new Set(),reverse=new Map()
 for(const [id,row] of Object.entries(tables[E]??{})){
  const stateId=row.values.runtime_state_ref
  if(text(stateId))reverse.set(stateId,reverse.has(stateId)?null:id)
 }
 for(const table of [S,R])for(const [id,row] of Object.entries(tables[table]??{})){
  const refs=table===S?['entity_id']:['subject_ref','target_ref']
  const ids=refs.map(k=>row.values[k])
  for(const ref of ids)if(text(ref))endpoints.add(ref)
  const key=coordinate(table,ids)
  const valid=known(row,'row_uuid')===id&&refs.every(k=>text(known(row,k)))
  rows.set(key,rows.has(key)||!valid?null:id)
 }
 function verify({id,dossier}){
  const entity=tables[E][id],card=tables[D][dossier]
  const live=rows.get(coordinate(S,[id]))
  check(live!==null)
  if(!absent(card,'entity_ref'))check(known(card,'entity_ref')===id)
  if(!absent(entity,'runtime_state_ref'))check(text(live)&&known(entity,'runtime_state_ref')===live)
  if(live&&reverse.has(live))check(reverse.get(live)===id)
  for(const alias of [dossier,live])if(alias&&alias!==id)check(!endpoints.has(alias))
 }
 return {rows,verify}
}

export function revisionForms({state,api,operationId,current,grant}){
 const scope=structuredClone(state.runtime.scope),revision=state.runtime.revision
 const handles=new WeakMap()
 let used=false
 function guard(){
  check(scope.audience==='author'&&readScope(state,scope)&&text(operationId)&&current()===true&&
   equal(scope,state.runtime.scope)&&revision===state.runtime.revision)
 }
 guard()
 const meta=api.matrixRecordIndex(state)
 check(meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
 function origin(id){
  guard()
  check(text(id)&&grant(id,E,'origin_record_ref')===true)
  const selected=selectPerson(state,api,'author',id,meta)
  check(selected)
  return {id,dossier:selected.destination,link:selected.link,name:selected.card.name}
 }
 function person(id){
  check(!used)
  const handle=Object.freeze({})
  handles.set(handle,origin(id))
  return handle
 }
 function selected(handle){
  const entry=handles.get(handle)
  check(entry&&equal(entry,origin(entry.id)))
  return entry
 }

 function compile(actions){
  guard()
  check(Array.isArray(actions)&&actions.length>0&&actions.length<=64)
  const sheet=api.prepareMatrixSheets({state},{operationId,task:'main',mode:'revise',scope})
  const codes=new Map(),seen=new Set()
  for(const {tableId,recordId,formCode} of sheet.references){
   if(![D,E,S,R].includes(tableId))continue
   const addr=coordinate(tableId,recordId)
   check(text(formCode)&&!codes.has(addr)&&!seen.has(formCode))
   seen.add(formCode)
   codes.set(addr,'【'+formCode+'】')
  }
  const code=(table,id)=>{
   const value=codes.get(coordinate(table,id))
   check(value)
   return value
  }
  const dynamic=dynamicIndex(state.tables)
  const expected=new Map(),sections=[],checks=[]
  function append(table,a,fields,b){
   const ids=b?[a.id,b.id]:[a.id],key=coordinate(table,ids)
   check(!expected.has(key)&&only(fields,allowed.get(table))&&Object.keys(fields).length)
   const existing=table===D?a.dossier:dynamic.rows.get(key)
   check(existing!==null)
   if(existing)check(api.matrixRecordVisible(state,table,existing,scope,meta)===true)
   const template=sheet.catalog.templates.find(t=>t.id===table)
   const title=existing?code(table,existing):'【'+template.label+'／'+(sections.length+1)+'】'
   const refs=table===D?{}:table===S?{entity_id:a.id}:{subject_ref:a.id,target_ref:b.id}
   const lines=[title]
   function authorize(field){
    const approve=()=>ids.every(id=>grant(id,table,field)===true)
    check(approve())
    checks.push(approve)
   }
   if(b&&!existing)authorize('name')
   for(const [field,value] of Object.entries({...refs,...fields})){
    check(text(value)&&!/[\r\n|｜]/u.test(value))
    authorize(field)
    const spec=template.fields.find(x=>x.key===field)
    check(spec)
    lines.push(spec.row+'：'+(Object.hasOwn(refs,field)?code(E,value):value)+' | P1')
   }
   const values={...refs,...fields}
   if(b)values.name=a.name+' → '+b.name
   expected.set(key,{existing,values})
   sections.push(lines.join('\n'))
  }
  const owners=[]
  for(const action of actions){
   check(only(action,['person','profile','state','relations']))
   const a=selected(action.person)
   owners.push(a)
   if(Object.hasOwn(action,'profile'))append(D,a,action.profile)
   if(Object.hasOwn(action,'state'))append(S,a,action.state)
   if(Object.hasOwn(action,'relations')){
    check(Array.isArray(action.relations))
    for(const relation of action.relations){
     check(only(relation,['to','values']))
     const b=selected(relation.to)
     owners.push(b)
     append(R,a,relation.values,b)
    }
   }
  }
  check(sections.length>0)
  for(const owner of owners)dynamic.verify(owner)
  const result=api.acceptMatrixSheets(sheet,{state},{blocks:{cells:sections.join('\n')}})
  const changes=structuredClone(result.proposal.matrix.changes)
  check(changes.length===expected.size)
  const visited=new Set()
  for(const change of changes){
   check(only(change,['tableId','recordId','values']))
   const {tableId:table,recordId:id,values:v}=change
   const address=coordinate(table,id)
   check(text(id)&&!Object.hasOwn(Object.prototype,id)&&!visited.has(address))
   visited.add(address)
   const matches=table===D?owners.find(a=>a.dossier===id):null
   const key=coordinate(table,matches?[matches.id]:table===S?[v.entity_id]:[v.subject_ref,v.target_ref])
   const target=expected.get(key)
   check(target&&equal(target.values,v))
   check(target.existing?id===target.existing:!Object.hasOwn(state.tables[table]??{},id)&&!meta.has(table+'#'+id))
   // The parser synthesizes a display name even on updates. Validate its
   // exact output first, then preserve the existing (possibly custom) name.
   if(table===R&&target.existing)delete v.name
   expected.delete(key)
  }
  check(!expected.size&&checks.every(fn=>fn())&&owners.every(a=>equal(a,origin(a.id))))
  guard()
  return changes
 }
 function propose(actions){
  try{
   check(!used)
   used=true
   return compile(actions)
  }catch{check(false)}
 }
 return Object.freeze({person,propose})
}

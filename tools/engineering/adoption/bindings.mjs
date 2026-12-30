// Trusted single-snapshot lookup. Positions are local to one audience and
// purpose. Never expose the config's cached label or the full identity text.
import {bindFields} from '../base/fields.mjs'
import {selectPerson,containsLockedName} from '../atlas/origins.mjs'
import {readScope} from '../atlas/sources.mjs'
import {known,absent} from '../atlas/evidence.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const text=x=>typeof x==='string'&&!!x.trim()
const schema={name:text,voice:text,scene_personality_desc:text}
const check=ok=>{if(!ok)throw Object.assign(Error('PERSON_BINDING_UNAVAILABLE'),{code:'PERSON_BINDING_UNAVAILABLE'})}

// The host supplies the local binding, focus selections and a live guard for
// the storage owner, effective history and permission generation.
export async function bindingRoster({snapshot,binding,focus,api,scope,purpose,current,grant,fields}){
 try{
  const {state,revision,contextKey}=snapshot
  const audience=scope.audience
  const guard=()=>check(current()===true&&snapshot.state===state&&snapshot.revision===revision&&
   snapshot.contextKey===contextKey&&scope.audience===audience&&readScope(state,scope))
  check(text(purpose)&&text(contextKey)&&['reader','author'].includes(audience))
  guard()
  check(Array.isArray(focus)&&focus.length<64)
  const rows=[binding,...focus]
  const selected=new Map()
  const refs=rows.map((entry,i)=>{
   check(entry?.database===true&&text(entry.entityId)&&text(entry.dossierId))
   const ref=i?'focus'+i:'main'
   selected.set(ref,{role:i?'focus':'main',index:i?i-1:0,entityId:entry.entityId,dossierId:entry.dossierId})
   return ref
  })
  const destinations=new Map()
  const read=bindFields({
   schema,
   resolve(ref){
    const position=selected.get(ref)
    const actual=position.role==='main'?binding:focus[position.index]
    check(focus.length+1===rows.length&&actual?.database===true&&
     actual.entityId===position.entityId&&actual.dossierId===position.dossierId)
    return position.entityId
   },
   grant(ref,id,field){
    const {role,index,dossierId}=selected.get(ref)
    if(grant(role,id,field,purpose,index)!==true)return false
    if(destinations.has(id)&&destinations.get(id)!==dossierId)return false
    destinations.set(id,dossierId)
    return true
   },
   load(ids,keys){
    const meta=api.matrixRecordIndex(state)
    check(meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
    const links=new Map()
    for(const [id,row] of Object.entries(state.tables[E])){
     const ref=row.values.origin_record_ref
     if(text(ref))links.set(ref,links.has(ref)?null:id)
    }
    return {revision,rows:ids.map(id=>{
     const source=selectPerson(state,api,audience,id,meta)
     check(source&&links.get(source.link)===id&&source.destination===destinations.get(id))
     const row=state.tables[D][source.destination],values={}
     check(absent(row,'entity_ref')||known(row,'entity_ref')===id)
     for(const [table,key] of [[E,id],[D,source.destination],[R,source.link]]){
      const data=state.tables[table][key],entry=meta.get(table+'#'+key)
      check(known(data,'row_uuid')===key&&entry?.scope_session_id&&entry.scope_branch_id&&
       (audience==='author'||!['L2','L3'].includes(data.values.lock_level)))
     }
     for(const key of keys){
      const spec=state.schema[D].fields.find(f=>f.key===key)
      check(spec&&['known','derived'].includes(row.states[key])&&
       api.matrixFieldVisible(spec,row,scope,D,state,source.destination)===true)
      const value=row.values[key]
      check(text(value)&&!containsLockedName(row,value))
      values[key]=value
     }
     return {id,values}
    })}
   }
  })
  const result=await read({refs,fields},guard)
  guard()
  return result
 }catch{check(false)}
}

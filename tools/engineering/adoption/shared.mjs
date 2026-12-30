// Read one person from a trusted, immutable source snapshot. The host pins
// the storage owner and history. A cached directory entry is never evidence.
import {selectPerson,containsLockedName} from '../atlas/origins.mjs'
import {readScope} from '../atlas/sources.mjs'
import {known,absent} from '../atlas/evidence.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const text=x=>typeof x==='string'&&!!x.trim()
const check=x=>{if(!x)throw Error()}

export function sharedProfile({owner,bundle,entityId,api,current,grant}){
 try{
  const {state,local_revision:version}=bundle
  const scope=readScope(state,{...(bundle.journal?.scope??state.runtime.scope),audience:'reader'})
  check(scope&&text(owner)&&text(entityId)&&Number.isSafeInteger(version)&&version>0&&current()===true)
  check(grant('name')===true)
  const meta=api.matrixRecordIndex(state)
  check(meta.size===Object.keys(state.tables.X_RECORD_META??{}).length)
  const choice=selectPerson(state,api,'reader',entityId,meta)
  check(choice)
  const dossierId=choice.destination,dossier=state.tables[D][dossierId]
  for(const [t,id] of [[E,entityId],[R,choice.link],[D,dossierId]]){
   const row=state.tables[t][id],binding=meta.get(t+'#'+id)
   check(known(row,'row_uuid')===id&&binding?.scope_session_id&&binding.scope_branch_id&&
    !['L2','L3'].includes(row.values.lock_level)&&api.matrixRecordVisible(state,t,id,scope,meta)===true)
  }
  // A duplicate entity can point at the same link without adding another
  // reference row. This source is no longer a unique paired origin.
  for(const [id,row] of Object.entries(state.tables[E]))
   if(id!==entityId)check(row.values.origin_record_ref!==choice.link)
  check(absent(dossier,'entity_ref')||known(dossier,'entity_ref')===entityId)
  // The native directory may reuse its selected lookup. Supply only the
  // freshly verified origin, never a caller's suggested dossier or label.
  const selected=new Map([[dossierId,{entityId}]])
  const rows=api.projectSharedCharacters(owner,bundle,selected)
  const profile=rows[0]
  check(rows.length===1&&profile.dossierId===dossierId&&profile.entityId===entityId)
  const fields={}
  for(const field of state.schema[D].fields){
   const key=field.key
   // Life stage belongs to the receiving world's calendar and species.
   if(key==='life_stage'||!api.portableCharacterField(field)||field.ref||!Object.hasOwn(profile.values,key)||
      Object.hasOwn(Object.prototype,key)||dossier.states[key]!=='known'||dossier.formulas?.[key]||
      !api.matrixFieldVisible(field,dossier,scope,D,state,dossierId)||grant(key)!==true)continue
   const value=profile.values[key]
   check(!Object.hasOwn(fields,key)&&value===dossier.values[key])
   if(text(value)&&!containsLockedName(dossier,value))fields[key]=value
  }
  check(fields.name===choice.card.name)
  const sourceId=api.digest([owner,dossierId])
  check(text(sourceId)&&Object.keys(fields).every(k=>grant(k)===true)&&
   bundle.local_revision===version&&current()===true)
  return {namespace:'shared',sourceId,version,fields}
 }catch{
  throw Object.assign(Error('SHARED_PROFILE_DENIED'),{code:'SHARED_PROFILE_DENIED'})
 }
}

// Read-only origin check for explicit character origins in this rehearsal.
// A catalog can agree with its source while both carry an obsolete derived name.
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const ref='origin_record_ref'
const text=x=>typeof x==='string'&&x.trim().length>0
const requireValid=ok=>{if(!ok)throw Error('ATLAS_ORIGIN_INVALID')}

export function containsLockedName(dossier,value){
 const secret=dossier.values.true_name
 if(!dossier.values.true_name_lock||!text(secret))return false
 const clean=v=>v.normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}]/gu,'')
 return clean(value).includes(clean(secret))
}

function checkOrigins(state,bindings,audience,requested,metadata){
 try{
  const {characterOrigin,matrixRecordVisible,matrixFieldVisible}=bindings
  const {tables,schema}=state
  const scope={...state.runtime?.scope,audience}
  const meta=metadata??new Map()
  if(!metadata)for(const {values:v} of Object.values(tables.X_RECORD_META??{})){
   const key=v.table_id+'#'+v.record_id
   requireValid(!meta.has(key))
   meta.set(key,v)
  }
  function record(table,id){
   requireValid(text(id)&&Object.hasOwn(tables[table]??{},id))
   const key=table+'#'+id,row=tables[table][id]
   requireValid(matrixRecordVisible(state,table,id,scope,meta)===true)
   requireValid(!Object.hasOwn(row.values,'row_uuid')||row.values.row_uuid===id)
   for(const [context,field] of [['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']]){
    if(!scope[context])requireValid([row.values[field],meta.get(key)?.[field]].every(v=>!v||v==='GLOBAL'))
   }
   return row
  }
  function read(table,id,row,key){
   const field=schema[table].fields.find(f=>f.key===key)
   requireValid(field&&Object.hasOwn(row.values,key)&&['known','derived'].includes(row.states?.[key]))
   requireValid(matrixFieldVisible(field,row,scope,table,state,id)===true)
   return row.values[key]
  }
  const used=new Set(),dossiers=new Set()
  let selected=null
  const subset=requested!==undefined
  const candidates=subset?[[requested,tables[E]?.[requested]]]:Object.entries(tables[E]??{})
  for(const [id,row] of candidates){
   if(row.values.kind!=='character'||!Object.hasOwn(row.values,ref))continue
   const entity=record(E,id)
   requireValid(read(E,id,entity,'kind')==='character')
   const linkId=read(E,id,entity,ref),link=record(R,linkId)
   requireValid(!used.has(linkId))
   used.add(linkId)
   for(const [key,value] of Object.entries({owner_table:E,owner_row_uuid:id,owner_field:ref,
      target_table:D,reference_kind:'record',resolution_status:'resolved'}))
    requireValid(read(R,linkId,link,key)===value)
   if(Object.hasOwn(link.values,'target_field'))requireValid(read(R,linkId,link,'target_field')==='name')
   const dossierId=read(R,linkId,link,'target_row_uuid'),dossier=record(D,dossierId)
   requireValid(!dossiers.has(dossierId))
   dossiers.add(dossierId)
   // Resolve the chosen stable edge, then check all reverse edges once below.
   const origin=characterOrigin({tables:{[E]:{[id]:entity},[R]:{[linkId]:link}}},id)
   requireValid(origin?.entityId===id&&origin.originId===linkId&&origin.dossierId===dossierId)
   const name=read(D,dossierId,dossier,'name')
   requireValid(text(name)&&entity.states.name==='derived'&&read(E,id,entity,'name')===name)
   if(subset){
    const secret=dossier.values.true_name
    requireValid(audience==='author'||!containsLockedName(dossier,name))
    const card={name}
    if(audience==='author'&&text(secret)&&['known','derived'].includes(dossier.states.true_name))
     card.trueName=read(D,dossierId,dossier,'true_name')
    selected={card,link:linkId,destination:dossierId}
   }
  }
  if(subset)requireValid(selected)
  for(const [id,{values:v}] of Object.entries(tables[R]??{})){
   if(v.owner_field!==ref)continue
   if(subset&&v.owner_row_uuid!==requested&&!(v.target_table===D&&dossiers.has(v.target_row_uuid)))continue
   if(v.target_table===D||(v.owner_table===E&&tables[E]?.[v.owner_row_uuid]?.values?.kind==='character'))
    requireValid(used.has(id))
  }
  return subset?selected:{checked:used.size}
 }catch{
  throw Object.assign(Error('ATLAS_ORIGIN_INVALID'),{code:'ATLAS_ORIGIN_INVALID'})
 }
}

export function verifyOrigins(state,bindings){
 return checkOrigins(state,bindings,'author')
}

// Trusted bridge only. The view receives card, never the binding or source.
// Missing permission, a broken link and a missing row look identical to it.
export function selectPerson(state,bindings,audience,entity,metadata){
 if(!['author','reader'].includes(audience)||!text(entity))return null
 try{return checkOrigins(state,bindings,audience,entity,metadata)}
 catch{return null}
}

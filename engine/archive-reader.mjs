import {matrixRecordIndex} from './prompt-boundary.mjs'

// Matrix handles reader ownership, locks, clues and reference targets. An
// explicit visibility rule can further restrict that projection, never widen
// it. Check row defaults and field rules separately so a field denial cannot
// be masked by a general grant on its owner.
export function readerAccess(snapshot){
 const source=snapshot?.state??{},schema=source.schema??{}
 const scope={...source.runtime?.scope,...snapshot?.journal?.scope,audience:'reader'}
 for(const key of ['world_ref','session_ref','branch_ref'])if(!scope[key])scope[key]='GLOBAL'
 const meta=matrixRecordIndex(source),policies=new Map()
 const locked=value=>['D','E','Access D','Access E','L2','L3'].includes(value)
 const known=(row,k)=>!Object.hasOwn(row.states??{},k)||['known','derived'].includes(row.states[k])
 const unavailable=new Set()
 for(const row of Object.values(source.tables?.X_RECORD_META??{})){
  const v=row.values,key=v.table_id+'#'+v.record_id
  if(v.record_status==='废弃'||row.states?.default_disclosure==='unknown'||['world','session','branch'].some(k=>{
   const field='scope_'+k+'_id'
   return row.states?.[field]==='unknown'||v[field]&&v[field]!=='GLOBAL'&&v[field]!==scope[k+'_ref']
  }))unavailable.add(key)
 }
 for(const [id,row] of Object.entries(source.tables?.M_ACCESS_RULES??{})){
  const v=row.values??row,table=v.owner_table??v.owner_form
  if(!table||!v.owner_row_uuid||known(row,'permission')&&['write_candidate','commit'].includes(v.permission))continue
  const key=table+'#'+v.owner_row_uuid
  if(!policies.has(key))policies.set(key,{ids:new Set(),fields:new Map()})
  const rules=policies.get(key)
  const field=known(row,'owner_field')&&v.owner_field||''
  if(!rules.fields.has(field))rules.fields.set(field,{allow:false,deny:false})
  const permission=rules.fields.get(field)
  const verified=['owner_table','owner_row_uuid','audience_kind','permission','decision','value_state'].every(k=>known(row,k))&&
   row.states?.owner_field!=='unknown'&&row.states?.condition_ref!=='unknown'&&!v.condition_ref&&
   !unavailable.has('M_ACCESS_RULES#'+id)&&['read','disclose',undefined].includes(v.permission)
  if(!verified||v.audience_kind==='public'&&(v.decision!=='allow'||v.value_state!=='known'))permission.deny=true
  else if(v.audience_kind==='public'){
   permission.allow=true
   rules.ids.add(id)
  }
 }
 function visiblePolicy(policy){return !policy||policy.allow&&!policy.deny}
 function allowed(table,id,row){
  const key=table+'#'+id,v=row.values,metadata=meta.get(key),rules=policies.get(key)
  if(unavailable.has(key)||locked(v.lock_level)||locked(v.default_disclosure)||v.deleted===true||
    row.states?.lock_level==='unknown'||row.states?.default_disclosure==='unknown')return false
  if(['world','session','branch'].some(k=>{
   const field='scope_'+k+'_id'
   return row.states?.[field]==='unknown'||v[field]&&v[field]!=='GLOBAL'&&v[field]!==scope[k+'_ref']
  }))return false
  for(const ref of [metadata?.default_disclosure,v.default_disclosure]){
   if(ref&&![ref].flat().every(x=>rules?.ids.has(x)))return false
  }
  // A secondary reference cannot make a denied parent field's atoms public.
  const owner=v.owner_table??v.owner_form
  if(owner&&v.owner_row_uuid&&!visiblePolicy(policies.get(owner+'#'+v.owner_row_uuid)?.fields.get(v.owner_field)))return false
  return visiblePolicy(rules?.fields.get(''))
 }
 function filter(table,id,row){
  if(!allowed(table,id,row))return null
  const rules=policies.get(table+'#'+id)
  if(!rules)return row
  const denied=[...rules.fields].filter(([,p])=>!p.allow||p.deny).map(([field])=>field)
  if(!denied.length)return row
  if(table==='T_SYS_CHANGE_LOG'||denied.some(k=>['name','title','visibility','lock_level','origin_record_ref','owner_table','owner_field',
   'owner_row_uuid','target_row_uuid','target_table'].includes(k)))return null
  // Do not touch a private value, even if it is backed by a lazy getter.
  const values=Object.getOwnPropertyDescriptors(row.values)
  for(const k of denied)delete values[k]
  return {...row,values:Object.defineProperties({},values)}
 }
 return {source,schema,scope,meta,filter}
}

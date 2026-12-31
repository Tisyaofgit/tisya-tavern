import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible,modelTableAllowed} from './prompt-boundary.mjs'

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
 // An omitted or never-filled column has no property for filter() to
 // remove. Editors still need its field policy after checking the row.
 const fieldAllowed=(table,id,key)=>visiblePolicy(policies.get(table+'#'+id)?.fields.get(key))
 return {source,schema,scope,meta,filter,fieldAllowed}
}

// Read preference decisions before slimming the host state for a warm
// request. A hidden local row still shadows an editor/global copy by ID.
const preferenceFields=['enabled','confirmation_state','contrib_id','owner_type','scope_type','subject_ref',
 'applicable_context','exceptions','expiry_handling','activation_mode','must_ban_boundary','tag_id','strength']
const presentationFields=['name','compiled_directive','projection_tier','tag_config_json','desired_frequency_weight',
 'action_role','user_selected_score','ai_estimated_score','confidence','expected_density','length_attention',
 'freshness_need','is_frozen','priority']
export function readablePreferences(state,{scope,presentation=false}={}){
 const table='T_PREF_SCOPES',rows=Object.entries(state?.tables?.[table]??{})
 if(!rows.length)return {}
 const access=readerAccess({state,journal:{scope}})
 const specs=state.schema?.[table]?.fields,fields=specs&&new Map(specs.map(field=>[field.key,field]))
 const keys=[...preferenceFields]
 // This administrative reference is used only for joining scope targets.
 if(presentation||Object.keys(state.tables.T_PREF_SCOPE_TARGETS??{}).length)keys.push('pref_id')
 if(presentation)keys.push(...presentationFields)
 return Object.fromEntries(rows.map(([id,raw])=>{
  const row=access.filter(table,id,raw),values={}
  const hidden=[id,{values:{enabled:false}}]
  if(!row||fields&&!matrixRecordVisible(state,table,id,access.scope,access.meta))return hidden
  for(const key of keys){
   if(!Object.hasOwn(raw.values,key)||row.states?.[key]==='unset')continue
   const descriptor=Object.getOwnPropertyDescriptor(row.values,key)
   if(!descriptor||!Object.hasOwn(descriptor,'value')||
      Object.hasOwn(row.states??{},key)&&!['known','derived'].includes(row.states[key])||
      key!=='pref_id'&&fields?.has(key)&&!matrixFieldVisible(fields.get(key),row,access.scope,table,state,id))return hidden
   values[key]=descriptor.value
  }
  return [id,{values}]
 }))
}

// Shared public record surface. Supporting tables are only read via typed references.
const helpers=new Set(['M_LIST_VALUES','M_QUANTITIES','M_WORLD_TIME','M_UNITS','M_FIELD_REFERENCES',
 'M_TIME_RANGES','M_CALENDAR_RULES','M_CONDITIONS','T_SYS_TIME_ANCHORS'])
const privateSheets=new Set(['T_DYN_MESSAGE_CONTENT','T_DYN_EXTENSION_BLOCKS','T_DYN_EXTENSION_ITEMS',
 'T_CHAR_SECRETS','T_DYN_COGNITION','T_PREF_SCOPES','T_SYS_SOURCE_FRAGMENTS'])
const internal=/^(?:row_uuid|true_name(?:_lock)?|archive_links|owner_.*|source_.*|legacy_.*|scope_.*|native_ref|lock_level|current_thought|inner_thought|multi_party_psychology|exact_dialogues|.*_(?:uuid|ids|token|url|path)|.*(?:password|secret|phone_number|home_address))$/i
export const readerTitleKeys=Object.freeze(['name','title','instance_name','label','matrix_name','proposition','summary_text','shown_content','content'])
export function readerTableAllowed(id,table){
 if(!Array.isArray(table?.fields)||table.phone_internal||privateSheets.has(id))return false
 if(helpers.has(id)||id==='T_SYS_ENTITIES')return true
 if(!modelTableAllowed(id,table)||['REG','M','IV'].includes(table.partition))return false
 if(id.startsWith('X_'))return table.partition==='EXT'&&!['偏好与演出','宿主与投影'].includes(table.sheet)
 return !/^(?:M_|R_|T_SYS_|T_PREF_)/.test(id)
}

export const readerAuxiliary=id=>helpers.has(id)
export const readerFieldAllowed=(key,ref)=>!internal.test(key)&&(!!ref||!/(?:_ref|_id)$/.test(key))

// Internal projection, never a public search surface. The caller must still
// prove precisely which names, qualifiers and identities each actor knows.
import {typedAliases} from './names.mjs'

const tables={place:'T_STATIC_PLACES',organization:'T_STATIC_ORGANIZATIONS',
 asset:'T_STATIC_ITEMS_SKILLS',facility:'T_STATIC_FACILITIES',instance:'T_SYS_ENTITIES'}
const P=tables.place,E=tables.instance,R='M_FIELD_REFERENCES'
const text=x=>typeof x==='string'&&!!x.trim()
const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined
const absent=(row,key)=>!Object.hasOwn(row.values,key)&&!Object.hasOwn(row.states,key)
const token=(kind,id)=>JSON.stringify([kind,id])

export function tableForKind(kind){
 return text(kind)&&Object.hasOwn(tables,kind)?tables[kind]:undefined
}

// The native host can open a story before its world is attached. Never
// interpret a missing world as permission to read every world's rows.
// GLOBAL is a filter for unbound/global records only. It is never stored.
export function readScope(state,scope){
 const base=state.runtime.scope
 if(!['author','reader','character'].includes(scope.audience)||
    !['session_ref','branch_ref'].every(k=>text(scope[k])&&scope[k]===base[k])||
    scope.owner_ref!==base.owner_ref||scope.world_ref!==base.world_ref||
    scope.audience==='character'&&!text(scope.subject_ref))return null
 if(!text(base.world_ref)&&!(base.world_ref==null&&text(base.owner_ref)))return null
 return {...base,...scope,world_ref:base.world_ref??'GLOBAL'}
}

// Optional indexes are trusted inputs for this synchronous snapshot only.
function collect(state,api,scope,requests,meta,characterScope){
 scope=readScope(state,scope)
 if(!scope)return []
 meta??=api.matrixRecordIndex(state)
 if(meta.size!==Object.keys(state.tables.X_RECORD_META??{}).length)return []
 if(scope.audience==='character'){
  if(characterScope&&!['world_ref','session_ref','branch_ref','audience','subject_ref'].every(k=>scope[k]===characterScope[k]))return []
  scope=characterScope?{...characterScope,...scope}:api.indexedKnowledgeScope(state,scope)
 }
 function record(table,id){
  if(!text(id)||!Object.hasOwn(state.tables[table]??{},id))return
  const row=state.tables[table][id]
  if(known(row,'row_uuid')===id&&api.matrixRecordVisible(state,table,id,scope,meta))return row
 }
 function read(table,id,key){
  const row=record(table,id),spec=state.schema[table]?.fields.find(f=>f.key===key)
  if(row&&spec&&api.matrixFieldVisible(spec,row,scope,table,state,id))return known(row,key)
 }
 if(scope.audience==='character'&&read(E,scope.subject_ref,'kind')!=='character')return []

 // A parent is evidence of containment only. Traverse at most once per
 // location, including shared ancestors. Do not expose unrequested IDs.
 const places=new Map()
 function place(id){
  const chain=new Set()
  while(!places.has(id)){
   const row=record(P,id)
   if(!row||chain.has(id)||!text(read(P,id,'name')))break
   chain.add(id)
   if(absent(row,'parent_place_ref')){
    places.set(id,true)
    break
   }
   id=read(P,id,'parent_place_ref')
  }
  const valid=places.get(id)===true
  for(const key of chain)places.set(key,valid)
  return valid
 }

 // A type link may address a template's name cell. An origin must name
 // the record itself. Simultaneous references must agree on one template.
 function template(id,row){
  const type=read(E,id,'kind')
  if(!['item','facility','container','object_group'].includes(type))return false
  const kind=type==='facility'?'facility':'asset'
  let target=null
  for(const field of ['origin_record_ref','type_ref']){
   if(absent(row,field))continue
   const ref=read(E,id,field),link=record(R,ref)
   if(!link||read(R,ref,'owner_table')!==E||read(R,ref,'owner_row_uuid')!==id||
      read(R,ref,'owner_field')!==field||read(R,ref,'resolution_status')!=='resolved'||
      read(R,ref,'target_table')!==tables[kind]||!absent(link,'target_revision'))return false
   const mode=read(R,ref,'reference_kind'),key=read(R,ref,'target_field')
   const whole=mode==='record'&&(absent(link,'target_field')||key==='name')
   const cell=field==='type_ref'&&mode==='cell'&&key==='name'
   if(!whole&&!cell)return false
   const source=read(R,ref,'target_row_uuid')
   if(!text(read(tables[kind],source,'name'))||target&&target!==source)return false
   target=source
  }
  return target?{kind,id:target}:null
 }

 const approved=new Map(),entries=[]
 for(const item of requests){
  if(tableForKind(item?.kind)&&text(item.id))approved.set(token(item.kind,item.id),item)
 }
 for(const {kind,id} of approved.values()){
  const table=tables[kind],row=record(table,id)
  if(!row)continue
  const label=read(table,id,kind==='instance'?'instance_name':'name')
  if(!text(label))continue
  const entry={kind,id,label}
  if(kind==='place'){
   if(!place(id))continue
   const parent=read(P,id,'parent_place_ref')
   if(approved.has(token('place',parent)))entry.within=parent
  }
  if(kind==='instance'){
   const source=template(id,row)
   if(source===false)continue
   if(source&&approved.has(token(source.kind,source.id)))entry.template=source
   if(!absent(row,'place_ref')){
    const location=read(E,id,'place_ref')
    if(!place(location))continue
    if(approved.has(token('place',location)))entry.within=location
   }
  }
  const aliases=new Set()
  if(kind==='organization'){
   const full=read(table,id,'full_name')
   if(text(full))aliases.add(full)
  }
  const field=kind==='instance'?'instance_aliases':'aliases'
  for(const value of typedAliases({state,api,scope,table,id,meta,field}))aliases.add(value)
  aliases.delete(label)
  entries.push({...entry,aliases:[...aliases]})
 }
 return entries
}

export function matrixSources({state,api,scope,requests,current,meta,characterScope,onError}){
 try{
  if(current()!==true)return []
  const entries=collect(state,api,scope,requests,meta,characterScope)
  return current()===true?entries:[]
 }catch{onError?.();return []}
}

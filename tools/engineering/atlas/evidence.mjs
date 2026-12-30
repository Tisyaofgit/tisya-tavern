// One verified Matrix snapshot, with the active character's knowledge
// projection. Only trusted policy code may pass its own role to a read.
const T='M_WORLD_TIME'
const text=v=>typeof v==='string'&&!!v.trim()
export const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined
export const absent=(row,key)=>!Object.hasOwn(row.values,key)&&!Object.hasOwn(row.states,key)

export function evidence({state,api,scope,meta}){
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
 return {record,read,owned,time}
}

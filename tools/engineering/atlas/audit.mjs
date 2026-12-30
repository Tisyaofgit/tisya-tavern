// Offline audit for one trusted author snapshot. Deliberately no storage,
// callbacks to repair data, names, source keys, revisions or raw error text
// in the public report. Compare raw projected rows before atlas path remapping.
import {isDeepStrictEqual as equal} from 'node:util'

const plain=value=>!!value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype
const revision=value=>Number.isSafeInteger(value)&&value>=0
const text=value=>typeof value==='string'&&!!value.trim()
const internal=new Set(['X_ATLAS_INDEX','X_ATLAS_WRITE_QUEUE','X_ATLAS_META',
 'X_RECORD_META','T_SYS_CHANGE_LOG','M_TYPED_VALUES','M_FIELD_HISTORY'])
const counts=()=>({checked:0,missing:0,extra:0,damaged:0,fields:0,links:0,different:0})
const unavailable=()=>({code:'ATLAS_AUDIT_UNAVAILABLE',...counts()})

function parseRow(row,key,head){
 const v=row?.values
 if(!plain(v)||v.status!=='archived'||v.row_uuid!==key||!text(v.source_table)||!text(v.source_record_id)||
    v.source_table+'#'+v.source_record_id!==key||!revision(v.source_revision)||
    v.source_revision>head.source_revision||!text(v.payload))return null
 let record
 try{record=JSON.parse(v.payload)}catch{return null}
 if(!plain(record)||record.id!==key||record.sourceTable!==v.source_table||
    record.recordId!==v.source_record_id||!revision(record.rev)||record.rev>head.source_revision||
    !plain(record.values)||!plain(record.keys)||!plain(record.definitions)||!Array.isArray(record.paths)||
    record.paths.some(p=>!plain(p)||!text(p.id)||!Array.isArray(p.path)))return null
 return record
}

function compare(snapshot,options,targets){
 try{
  const {projectMatrixAtlasRecord,audience,expectedRevision=snapshot.revision,expectedContext=snapshot.contextKey}=options
  const {state}=snapshot
  const {schema,tables}=state
  if(audience!=='author'||typeof projectMatrixAtlasRecord!=='function'||!revision(snapshot.revision)||
     snapshot.revision!==expectedRevision||snapshot.contextKey!==expectedContext||
     !plain(schema)||!plain(tables)||!plain(state.runtime?.scope)||
     !plain(tables.X_ATLAS_INDEX))return unavailable()
  const scope={...state.runtime.scope,audience}
  if(state.runtime.scope.audience!=null&&state.runtime.scope.audience!==audience)return unavailable()
  const head=tables.X_ATLAS_META?.current?.values
  if(head?.status!=='archived'||head.row_uuid!=='current'||!revision(head.index_version)||!head.index_version||
     !revision(head.source_revision)||head.source_revision>snapshot.revision||!text(head.operation_id)||
     !equal(JSON.parse(head.scope_key),scope))return unavailable()
  const meta=new Map()
  for(const {values:m} of Object.values(tables.X_RECORD_META??{})){
   if(!text(m.table_id)||!text(m.record_id))return unavailable()
   const key=m.table_id+'#'+m.record_id
   if(meta.has(key))return unavailable()
   meta.set(key,m)
  }
  const skip=t=>internal.has(t)||schema[t]?.program_owned===true||schema[t]?.record_kind==='runtime_internal'
  const index=tables.X_ATLAS_INDEX,left=new Set(Object.keys(index)),c=counts()
  // Use the writer's source eligibility, then the original projection's
  // visibility rules. Only one fresh record at a time is retained.
  for(const [table,rows] of Object.entries(tables)){
   if(skip(table))continue
   if(!plain(rows))return unavailable()
   for(const [id,row] of Object.entries(rows)){
    if(!Array.isArray(schema[table]?.fields)||!plain(row.values)||!plain(row.states))return unavailable()
    if(skip(row.values.owner_table))continue
    const pair=projectMatrixAtlasRecord(snapshot,scope,meta,table,id)
    if(pair===null)continue
    const [key,result]=pair
    if(key!==table+'#'+id||result?.id!==key)return unavailable()
    c.checked++
    const mark=()=>{
     c.different++
     targets?.push({tableId:table,recordId:id})
    }
    if(!left.delete(key)){c.missing++;mark();continue}
    const actual=parseRow(index[key],key,head)
    if(!actual){c.damaged++;mark();continue}
    // Projected rev can fall back to the revision of that specific indexing
    // operation. Unchanged rows legitimately retain earlier fallback values.
    const expected=JSON.parse(JSON.stringify(result))
    const links=!equal(expected.paths,actual.paths)
    delete expected.paths
    delete actual.paths
    if(meta.get(key)?.record_revision==null)expected.rev=index[key].values.source_revision
    const fields=!equal(expected,actual)
    if(fields)c.fields++
    if(links)c.links++
    if(fields||links)mark()
   }
  }
  for(const key of left){
   c.checked++
   c.different++
   if(parseRow(index[key],key,head))c.extra++
   else c.damaged++
  }
  return {code:c.different?'ATLAS_INDEX_DIVERGENCE':'OK',...c}
 }catch{return unavailable()}
}

export function auditAtlas(snapshot,options={}){
 return compare(snapshot,options)
}

// Author maintenance only. Targets are private source coordinates. Unknown
// or hidden sources cannot be authorized by their own persisted payloads.
// The host must reject a partial plan and recheck the complete proof on save.
export function inspectAtlas(snapshot,options={}){
 const targets=[]
 const report=compare(snapshot,options,targets)
 return {report,targets:report.code==='ATLAS_INDEX_DIVERGENCE'?targets:[]}
}

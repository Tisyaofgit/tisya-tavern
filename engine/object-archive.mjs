import {clone,decode,digest,fail,stableId} from './common.mjs';
import {matrixRecordVisible,matrixFieldVisible,matrixRecordIndex} from './prompt-boundary.mjs';
import {WorldClock} from './math.mjs';
import {worldClockConfiguration} from './world-clock.mjs';

export const OBJECT_ARCHIVE_FORMAT='tisya.object-archive/1';
export const OBJECT_ARCHIVE_TABLES=Object.freeze(['T_CHAR_DOSSIER','T_STATIC_ITEMS_SKILLS','T_STATIC_PLACES','T_STATIC_ORGANIZATIONS','T_STATIC_FACILITIES']);
const check=(ok,code,message)=>{if(!ok)fail(code,message);};
const rows=(state,table)=>Object.entries(state?.tables?.[table]??{});
const titleOf=row=>String(row?.values?.name??row?.values?.title??row?.values?.row_uuid??'未命名对象');

// A source definition is stable across sessions and source revisions. Session
// objects deliberately remain session-scoped: equal display names are not IDs.
export function objectArchiveIdentity(state,table,recordId){
 const row=state?.tables?.[table]?.[recordId];check(row,'ARCHIVE_OBJECT_MISSING','档案对象不存在');
 const source=row.metadata?.sourceDefinition,scope=state.runtime?.scope??{};
 const identity=source&&typeof source.book==='string'&&(typeof source.uid==='string'||Number.isSafeInteger(source.uid))&&typeof source.definitionId==='string'
  ?{kind:'source',book:source.book,uid:String(source.uid),definitionId:source.definitionId,table,record_id:recordId}
  :{kind:'session',session:String(scope.session_ref??''),table,record_id:recordId};
 return {archive_id:'dossier-'+stableId(digest(identity)),identity};
}

// S04 is a read through the existing dossier, never an additional stage field.
// Only a declared ownership edge can extend a dossier. An arbitrary REF (e.g.
// the location of a holding) does not grant ownership of another row.
const owners=new Map([
 ['T_CHAR_SKILLS','char_ref'],['T_CHAR_MEASURES','char_ref'],
 ['T_DYN_HOLDINGS_INVENTORY','item_ref'],['T_STATIC_FACILITY_LEVELS','fac_type_ref'],
 ['T_STATIC_RECIPE_COMPONENTS','recipe_ref'],['T_STATIC_REPUTATION_TIERS','org_ref'],
 ['T_STATIC_PLACE_LINKS','from_place_ref']
])
export function archiveFieldReader(state,object,scope,meta=matrixRecordIndex(state)){
 function visible(table,id,field){
  const row=state.tables?.[table]?.[id]
  return !!field&&!!row&&!['L2','L3'].includes(row.values.lock_level)&&
   matrixRecordVisible(state,table,id,scope,meta)&&matrixFieldVisible(field,row,scope,table,state,id)
 }
 function read(table,id,key){
  const row=state.tables?.[table]?.[id],field=state.schema?.[table]?.fields.find(x=>x.key===key)
  return ['known','derived'].includes(row?.states?.[key])&&visible(table,id,field)?row.values[key]:null
 }
 function resolve(binding,proposed,staged,typed=false){
  const {field,table=object.table,record=object.record,axis}=binding
  const def=state.schema?.[table]?.fields.find(f=>f.key===field)
  if(!def)return null
  if(table===object.table){
   if(record!==object.record||axis!==undefined)return null
  }else if(table==='M_QUANTITIES'){
   const link=state.schema[object.table]?.fields.find(f=>f.key===axis)
   if(field!=='value'||link?.type!=='CHILD_REF'||link.ref!==table||read(object.table,object.record,axis)!==record||
      read(table,record,'owner_table')!==object.table||read(table,record,'owner_row_uuid')!==object.record||
      read(table,record,'owner_field')!==axis||read(table,record,'quantity_mode')!=='exact'||
      read(table,record,'value_state')!=='known')return null
  }else if(table==='T_DYN_ENTITY_GAUGES'){
   const entity=read(table,record,'entity_id'),link=entity&&read('T_SYS_ENTITIES',entity,'origin_record_ref')
   const values=state.tables[table]?.[record]?.values
   if(!link||typeof link!=='string'||!axis||field!=='value'||read(table,record,'field_key')!==axis||
      read(table,record,'validity')!=='有效'||values.unknown_status||values.effective_from||values.effective_to)return null
   for(const [key,value] of Object.entries({owner_table:'T_SYS_ENTITIES',owner_row_uuid:entity,owner_field:'origin_record_ref',
    target_table:object.table,target_row_uuid:object.record,resolution_status:'resolved'})){
    if(read('M_FIELD_REFERENCES',link,key)!==value)return null
   }
  }else{
   const edge=owners.get(table),ref=state.schema[table].fields.find(f=>f.key===edge)
   if(!edge||ref?.type!=='REF'||ref.ref!==object.table||read(table,record,edge)!==object.record)return null
   if(table==='T_CHAR_MEASURES'){
    if(!axis||read(table,record,'axis_ref')!==axis)return null
   }else if(axis!==undefined)return null
  }
  if(table==='T_DYN_HOLDINGS_INVENTORY'&&state.tables[table][record].values.holding_end)return null
  const unitKey=table==='M_QUANTITIES'?'unit_ref':table==='T_DYN_HOLDINGS_INVENTORY'&&field==='expiry_remaining'?'expiry_unit':
   table==='T_DYN_ENTITY_GAUGES'||table==='T_DYN_HOLDINGS_INVENTORY'&&field==='quantity'?'unit':null
  if(unitKey&&state.tables[table][record].values[unitKey]!=null){
   if(!binding.unit||read(table,record,unitKey)!==binding.unit)return null
  }else if(binding.unit!==undefined)return null
  // Missing data has a state only after the very same owner, record and
  // field checks as a known value. Never infer missing from denied access.
  if(typed){
   const row=state.tables?.[table]?.[record],status=row?.states?.[field]??'unset'
   if(!visible(table,record,def))return null
   if(!['known','derived'].includes(status)){
    return proposed===undefined&&['unknown','unset','cleared','none','not_applicable'].includes(status)&&
     row.values[field]==null?{status}:null
   }
   if(!['NUMBER','INTEGER'].includes(def.type)){
    if(!['BOOLEAN','TEXT','ENUM'].includes(def.type))return null
    const value=proposed===undefined?row.values[field]:proposed
    try{
     const [v,s]=decode(value,def)
     return s==='known'&&v===value&&(def.type==='BOOLEAN'?typeof v==='boolean':typeof v==='string')?{status,value}:null
    }catch{return null}
   }
  }
  const current=typed?state.tables[table][record].values[field]:read(table,record,field)
  if(current==null)return null
  const value=proposed??current
  if(table==='T_CHAR_DOSSIER'&&field==='life_stage'&&def.type==='TEXT')return typeof value==='string'?value:null
  if(!['NUMBER','INTEGER'].includes(def.type)||!Number.isFinite(value)||def.type==='INTEGER'&&!Number.isSafeInteger(value)||
     def.minimum!=null&&value<def.minimum||def.maximum!=null&&value>def.maximum)return null
  function within(t,id,key,isFloor=false){
   const row=state.tables?.[t]?.[id]
   if(!row)return false
   if(row.values[key]==null&&!['known','derived'].includes(row.states?.[key]))return true
   const bound=read(t,id,key)
   if(!Number.isFinite(bound))return false
   const next=staged?.(t,id,key)??bound
   return Number.isFinite(next)&&(isFloor?value>=next:value<=next)
  }
  if(table==='T_CHAR_MEASURES'&&field==='value'&&(!read('T_TYPE_ATTRIBUTES',axis,'axis_key')||
    !within('T_TYPE_ATTRIBUTES',axis,'minimum',true)||!within('T_TYPE_ATTRIBUTES',axis,'maximum')||
    !within(table,record,'upper_limit')))return null
  if(table==='T_DYN_ENTITY_GAUGES'&&(!within(table,record,'minimum',true)||!within(table,record,'maximum')))return null
  if(table==='T_DYN_HOLDINGS_INVENTORY'&&field==='durability'&&(value<0||!within(object.table,object.record,'max_durability')))return null
  return typed?{status:state.tables[table][record].states[field],value}:value
 }
 const current=binding=>resolve(binding)
 current.inspect=(binding,proposed)=>resolve(binding,proposed,undefined,true)
 // Check proposed integer balances against the same field, scale and unit as
 // the live reading. A candidate never supplies the current archived value.
 current.allows=(binding,n,staged)=>Number.isSafeInteger(n)&&resolve(binding,n,staged)===n
 return current
}

// A broken or absent clock stays unknown; device time is never substituted.
export function archiveStoryTime(state){
 const scope=state?.runtime?.scope??{},branch=String(scope.branch_ref??'main');
 try{
  const clocks=rows(state,'X_WORLD_CLOCKS'),selected=state.runtime?.calendar_record_id??(clocks.length===1?clocks[0][0]:null),config=selected?worldClockConfiguration(state,selected):state.runtime?.calendar;
  if(!config)return {branch,status:'unknown',ordinal:null,text:null,calendar_ref:selected??null};
  const clock=new WorldClock(config);return {branch,status:'known',ordinal:clock.ordinal(),text:clock.text(),calendar_ref:selected??'legacy'};
 }catch{return {branch,status:'unknown',ordinal:null,text:null,calendar_ref:null};}
}

function snapshot(row,table,recordId){
 return row?{table_id:table,record_id:recordId,title:titleOf(row),values:clone(row.values??{}),states:clone(row.states??{})}:null;
}
function changes(before,after){
 const left=before?.values??{},right=after?.values??{},ls=before?.states??{},rs=after?.states??{},keys=[...new Set([...Object.keys(left),...Object.keys(right),...Object.keys(ls),...Object.keys(rs)])].sort(),out=[];
 for(const field of keys){const a={value:clone(left[field]??null),state:ls[field]??null,present:Object.hasOwn(left,field)},b={value:clone(right[field]??null),state:rs[field]??null,present:Object.hasOwn(right,field)};if(digest(a)!==digest(b))out.push({field,before:before?a:null,after:after?b:null});}
 return out;
}
function latest(versions){return [...versions].sort((a,b)=>a.revision-b.revision).at(-1)??null;}
// Select one whole version. Fields from different ages are never stitched.
export function projectArchiveVersion(entry,time){
 const candidates=(entry?.versions??[]).filter(v=>v.time?.branch===time?.branch).filter(v=>{
  if(time?.ordinal===null||time?.ordinal===undefined)return true;
  return v.time?.ordinal===null||v.time?.ordinal===undefined||v.time.ordinal<=time.ordinal;
 });
 if(time?.ordinal===null||time?.ordinal===undefined)return latest(candidates)??null;
 return [...candidates].sort((a,b)=>(a.time?.ordinal??-Infinity)-(b.time?.ordinal??-Infinity)||a.revision-b.revision).at(-1)??null;
}

function appendVersion(previous,current,{revision,time}){
 const versions=clone(previous?.versions??[]),before=latest(versions),hash=digest(current);
 check(!(before?.revision===revision&&before.hash!==hash),'ARCHIVE_REVISION_CONFLICT','同一存档修订出现不同对象内容，旧版本已保留');
 const sameBranch=versions.some(v=>v.time?.branch===time.branch),same=before?.hash===hash;
 if(same&&sameBranch)return {versions,version:latest(versions.filter(v=>v.time?.branch===time.branch))??before,before,changed:false};
 if(before?.revision===revision&&same)return {versions,version:before,before,changed:false};
 const version={id:'version-'+stableId(digest({archive:previous?.archive_id,revision,time,hash})),revision,time:clone(time),hash,snapshot:clone(current)};
 versions.push(version);return {versions,version,before,changed:true};
}

function historyChanges(entry){
 const versions=[...entry.versions].sort((a,b)=>a.revision-b.revision),rows=[];
 // Rebuild from the durable version chain. If the dossier write succeeded but
 // the history write failed, retry cannot lose the intervening field change.
 for(let i=1;i<versions.length;i++){const before=versions[i-1],version=versions[i],diff=changes(before.snapshot,version.snapshot);if(diff.length)rows.push({version_id:version.id,revision:version.revision,time:clone(version.time),fields:diff});}
 return rows;
}

export function advanceObjectArchive(bundle,previous={dossiers:[],histories:[]}){
 const state=bundle?.state;check(state?.tables&&state.runtime,'ARCHIVE_STATE_MISSING','对象存档缺少完整数据库状态');
 const revision=bundle.local_revision??0;check(Number.isSafeInteger(revision)&&revision>=0,'ARCHIVE_REVISION_INVALID','对象存档修订无效');
 const time=archiveStoryTime(state),oldDossiers=new Map((previous.dossiers??[]).map(x=>[x.archive_id,x])),oldHistories=new Map((previous.histories??[]).map(x=>[x.archive_id,x])),ids=new Set(oldDossiers.keys()),current=new Map();
 for(const table of OBJECT_ARCHIVE_TABLES)for(const [recordId,row]of rows(state,table)){
  const identity=objectArchiveIdentity(state,table,recordId);ids.add(identity.archive_id);current.set(identity.archive_id,{table,recordId,row,identity});
 }
 const dossiers=[],histories=[];
 for(const archive_id of [...ids].sort()){
  const prior=oldDossiers.get(archive_id),now=current.get(archive_id),table=now?.table??prior?.table_id,recordId=now?.recordId??prior?.record_id;
  check(prior||now,'ARCHIVE_OBJECT_MISSING','档案对象映射损坏');
  const nextSnapshot=snapshot(now?.row,table,recordId),advanced=appendVersion(prior?{...prior,archive_id}:null,nextSnapshot,{revision,time});
  const entry={format:OBJECT_ARCHIVE_FORMAT,kind:'dossier',archive_id,identity:now?.identity??clone(prior.identity),table_id:table,record_id:recordId,title:nextSnapshot?.title??prior.title,versions:advanced.versions,observed_revision:revision};
  dossiers.push(entry);
  const oldHistory=oldHistories.get(archive_id),history={format:OBJECT_ARCHIVE_FORMAT,kind:'history',archive_id,table_id:table,record_id:recordId,title:entry.title,changes:historyChanges(entry),observed_revision:revision};
  if(history.changes.length||oldHistory)histories.push(history);
 }
 const events=rows(state,'T_DYN_EVENTS').map(([recordId,row])=>({event_id:recordId,...clone(row.values),value_states:clone(row.states??{})}));
 return {revision,time,dossiers,histories,events:{format:OBJECT_ARCHIVE_FORMAT,kind:'events',archive_id:'tisya-world-events',events,observed_revision:revision}};
}

import YAML from 'yaml';
import {clone,digest,fail} from './common.mjs';
import {readFieldHistory} from './field-history.mjs';

export const ARCHIVE_RECORD_FORMAT='tisya.archive-record/1',ARCHIVE_RECORD_MARKER='tisyaArchiveRecord',GLOBAL_ARCHIVE_RECORD_MARKER='tisyaGlobalArchiveRecord',ARCHIVE_RECORD_PROJECTION='yaml-records-v2';
const check=(value,code,message)=>{if(!value)fail(code,message);};
const nativeEntry=(value,title)=>({uid:0,key:[],keysecondary:[],comment:title,content:'',constant:false,selective:true,selectiveLogic:0,order:100,position:1,disable:true,excludeRecursion:true,preventRecursion:true,probability:100,useProbability:true,depth:0,role:0,extensions:{[ARCHIVE_RECORD_MARKER]:ARCHIVE_RECORD_FORMAT,archive_id:value.archive_id,kind:value.kind}});
const nextUid=data=>Object.values(data.entries??{}).reduce((n,row)=>{const uid=Number(row.uid);return Number.isSafeInteger(uid)?Math.max(n,uid+1):n;},1);
const titleOf=(table,row)=>String(row.values?.name??row.values?.title??row.values?.label??row.values?.short_code??table.label??table.id);
const kindOf=(table,id)=>id==='T_CHAR_DOSSIER'||/^T_STATIC_/u.test(id)?'dossier':table.sheet==='历史与记忆'||/^T_DYN_(?:EVENT|COGNITION)/u.test(id)?'history':'form';
function ownerMatches(value,owner){return value?.owner?.chat_uid===owner.id&&(value.owner.owner_chat_key===owner.key||owner.meta?.origin_chat_keys?.includes(value.owner.owner_chat_key));}
export function archiveRecordDigest(rows){return digest(rows.map(row=>({id:row.archive_id??row.value?.archive_id,content:row.content??YAML.stringify(row.value)})).sort((a,b)=>a.id.localeCompare(b.id)));}
export function decodeArchiveRecordBook(data,owner,{verifiedRows=null,metrics=null}={}){
 const out=[],ids=new Set();
 for(const row of Object.values(data?.entries??{})){
  if(row.extensions?.[ARCHIVE_RECORD_MARKER]!==ARCHIVE_RECORD_FORMAT)continue;
  const prior=verifiedRows?.get(row.extensions.archive_id);
  let value;
  if(prior&&prior.content===row.content){value=prior.value;if(metrics)metrics.reusedRecords++;}
  else{
   if(metrics)metrics.parsedRecords++;
   try{value=YAML.parse(row.content,{maxAliasCount:100});}catch{fail('ARCHIVE_RECORD_INVALID','逐条存档 YAML 无法解析');}
  }
  check(row.disable===true&&value?.format===ARCHIVE_RECORD_FORMAT&&value.archive_id===row.extensions.archive_id&&ownerMatches(value,owner),'ARCHIVE_RECORD_OWNER','逐条存档所有者或内容无效');
  check(!ids.has(value.archive_id),'ARCHIVE_RECORD_DUPLICATE','逐条存档身份重复');
  ids.add(value.archive_id);out.push({row,value,archive_id:value.archive_id,content:row.content});
 }
 return out.sort((a,b)=>a.archive_id.localeCompare(b.archive_id));
}
export function projectArchiveRecordBook(bundle,owner){
 const desired=[{format:ARCHIVE_RECORD_FORMAT,kind:'index',archive_id:'index',owner:{chat_uid:owner.id,owner_chat_key:owner.key},observed_revision:bundle.local_revision??0,archive_ids:[],counts:{dossier:0,history:0,form:0}}],meta=new Map(Object.values(bundle.state.tables.X_RECORD_META??{}).map(row=>[row.values.table_id+'#'+row.values.record_id,row.values])),historyTargets=new Set(Object.values(bundle.state.tables.T_SYS_CHANGE_LOG??{}).map(row=>row.values.sheet_id+'#'+row.values.target_row_uuid));
 for(const [tableId,records]of Object.entries(bundle.state.tables??{})){if(tableId.startsWith('M_')||tableId==='X_RECORD_META'||tableId.startsWith('T_SYS_')&&tableId!=='T_SYS_ENTITIES')continue;const table=bundle.state.schema[tableId];if(!table)continue;for(const [recordId,row]of Object.entries(records)){const kind=kindOf(table,tableId),archive_id=tableId+'#'+recordId,history=historyTargets.has(archive_id)?readFieldHistory(bundle.state,{tableId,recordId}).map(item=>({field:item.field,label:table.fields.find(field=>field.key===item.field)?.label??item.field,revision:item.afterRevision,before:clone(item.before),after:clone(item.after),before_state:item.beforeState,after_state:item.afterState,story_time:clone(item.storyTime??null),event_ref:item.eventRef??null})):[];const value={format:ARCHIVE_RECORD_FORMAT,kind,archive_id,owner:{chat_uid:owner.id,owner_chat_key:owner.key},observed_revision:meta.get(archive_id)?.record_revision??0,title:titleOf(table,row),table:{id:tableId,label:table.label??tableId,sheet:table.sheet??''},record:{id:recordId,values:clone(row.values??{}),states:clone(row.states??{})},fields:table.fields.map(field=>({key:field.key,label:field.label??field.key,type:field.type})),life_line:history,metadata:clone(row.metadata??{})};desired.push(value);desired[0].archive_ids.push(archive_id);desired[0].counts[kind]++;}}
 desired[0].archive_ids.sort();return desired.map(value=>({value,archive_id:value.archive_id,title:value.title??'缇斯亚 · 三合一存档索引',content:YAML.stringify(value)})).sort((a,b)=>a.archive_id.localeCompare(b.archive_id));
}
export function materializeArchiveRecordBook(data,{bundle,owner,existing=decodeArchiveRecordBook(data,owner),desired=projectArchiveRecordBook(bundle,owner)}){
 const byId=new Map(existing.map(row=>[row.archive_id,row.row])),wanted=new Set(desired.map(row=>row.archive_id)),next={...data,entries:{...data.entries}};let uid=nextUid(next);
 for(const [key,row]of Object.entries(next.entries)){const id=row.extensions?.[ARCHIVE_RECORD_MARKER]===ARCHIVE_RECORD_FORMAT?row.extensions.archive_id:null;if(id&&!wanted.has(id))delete next.entries[key];}
 for(const item of desired){
  const saved=byId.get(item.archive_id),kind=item.value.kind;
  const comment='缇斯亚 · '+(kind==='history'?'历史':kind==='dossier'?'档案':'表单')+' · '+item.title;
  if(saved?.content===item.content&&saved.comment===comment&&saved.constant===false&&saved.extensions.kind===kind&&next.entries[saved.uid]===saved)continue;
  const row=saved??{...nativeEntry(item.value,comment),uid:uid++};
  next.entries[row.uid]={...row,comment,content:item.content,disable:true,constant:false,
   extensions:{...row.extensions,[ARCHIVE_RECORD_MARKER]:ARCHIVE_RECORD_FORMAT,archive_id:item.archive_id,kind}};
 }
 return {book:next,rows:desired,hash:archiveRecordDigest(desired),counts:clone(desired.find(row=>row.value.kind==='index').value.counts)};
}
export async function copyArchiveRecordToGlobal({books,archiveBook,archiveId,targetBook,owner,visibleValues=null}){
 check(books&&archiveBook&&archiveId&&targetBook&&targetBook!==archiveBook,'GLOBAL_ARCHIVE_TARGET','请选择不同的全局目标书');const sourceData=await books.readBook(archiveBook),row=decodeArchiveRecordBook(sourceData,owner).find(item=>item.archive_id===archiveId&&item.value.kind!=='index');check(row,'GLOBAL_ARCHIVE_SOURCE','所选存档条目不存在');const names=await books.listBooks();check(names.includes(targetBook),'GLOBAL_ARCHIVE_TARGET','目标全局书不存在');const target=await books.readBook(targetBook);check(!Object.values(target.entries??{}).some(entry=>entry.extensions?.tisyaChatArchive),'GLOBAL_ARCHIVE_TARGET','受管聊天存档不能作为全局目标书');
 const existing=Object.values(target.entries??{}).find(entry=>entry.extensions?.[GLOBAL_ARCHIVE_RECORD_MARKER]===ARCHIVE_RECORD_FORMAT&&entry.extensions.source_archive===archiveBook&&entry.extensions.source_id===archiveId),value={...clone(row.value),global_source:{archive_book:archiveBook,archive_id:archiveId,copied_from_revision:row.value.observed_revision}};if(visibleValues&&typeof visibleValues==='object'&&!Array.isArray(visibleValues)){const allowed=new Set(Object.keys(visibleValues));value.record.values=clone(visibleValues);value.record.states=Object.fromEntries([...allowed].map(key=>[key,row.value.record.states?.[key]??'known']));value.fields=value.fields.filter(field=>allowed.has(field.key));value.life_line=[];value.metadata={};}const content=YAML.stringify(value);if(existing){check(existing.content===content,'GLOBAL_ARCHIVE_CONFLICT','全局书已有同源条目但内容已修改，未覆盖');return {status:'reused',uid:existing.uid};}
 const uid=nextUid(target),entry={...nativeEntry(value,row.value.title),uid,key:[row.value.title],comment:row.value.title,content,disable:false,constant:false,extensions:{[GLOBAL_ARCHIVE_RECORD_MARKER]:ARCHIVE_RECORD_FORMAT,source_archive:archiveBook,source_id:archiveId}};target.entries[uid]=entry;await books.writeBook(targetBook,target);const verified=await books.readBook(targetBook);check(verified.entries?.[uid]?.content===content&&verified.entries[uid].disable===false,'GLOBAL_ARCHIVE_UNCONFIRMED','全局条目写入后回读不一致');return {status:'copied',uid};
}

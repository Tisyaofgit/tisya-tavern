import {stableId,sha256} from './common.mjs';
import {matrixFieldVisible,matrixRecordVisible,modelWriteFieldAllowed} from './prompt-boundary.mjs';
import {audienceScope,channels,levels,normalizePlan,sourcePlanOf,selectEvidence,measureSource,visibleLength} from './extension-sources.mjs';
import {EXTENSION_PREFERENCE_TABLE as prefs,normalizeExtensionPreferences} from '../extension-preferences.mjs';

const blocks='T_DYN_EXTENSION_BLOCKS',items='T_DYN_EXTENSION_ITEMS';
const rules=[
 "逐组按 source 和 evidence 编号取材。public 只看本组获准的公开渠道。levels 另可用本组明确列出的秘密级别，各级互不包含。all 仅限用户单独授权的本组，可知当前分支截至发言时已发生的秘密、角色心声、私信与幕后记录。权限不明不使用。",
 "身份、口吻、关注点和高维称谓不授予权限。禁止引用未到时点的内容、其他来源独有材料或未列入本组 evidence 的叙事信息。各组发言不转授其他来源或局内角色知情。",
 "按各组画风写不同人，允许误会、纠正、追问和跑题。传闻标明出处，猜测保留疑问。",
 "每帖一个论坛区块，标题与主帖分填 title、text，回帖逐条关联本帖。per_post 为每帖回帖数，total 为本组本轮回帖总数。弹幕按组建区块，逐条对应已播时点或公开段落。",
 "区块的 source_key 填本组 source。各组独立计数，字数区间只计单条可见正文。获准依据不足时少发或省略。",
 "观众模板不是已存在的角色或真实在线人数。",
 "内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。",
 "多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。"
];
const known=(r,k)=>!r?.states||['known','derived'].includes(r.states[k])?r?.values?.[k]:undefined;
const context=(state,s)=>({world:s.worldId,branch:state.runtime?.scope?.branch_ref,session:state.runtime?.scope?.session_ref,at:state.runtime?.turn_order?.length??0});
const binding=(state,scope)=>stableId({...scope,...context(state,scope),at:0});
const textRow=(kind,text,scope)=>({kind,text,scope});
const safeText=text=>typeof text==='string'&&text.trim()&&!/[<>]|@record|〔|〕|\[(?:EXTENSION.CONFIG|RECORD.PRESENTATION)\]/iu.test(text);
const accessOf=s=>s.mode==='all'?{mode:'all'}:{mode:s.mode,channels:s.channels.map(k=>channels[k]).join('、'),...(s.mode==='levels'?{levels:s.levels}:{})};

// Offer pointers, never a copy of player text in a preference or worldbook.
// Paragraphs require an explicit public-scene selection. Only settled body text
// is eligible. Never scrape memory, hidden tags, requests or user messages.
export function sourceEvidence(state,requested={},contextKey='',authorizeRecord){
 const scope=audienceScope(state,requested),where=context(state,scope),r=state.runtime??{},out=[];
 if(!where.world||!where.session||!where.branch||!state.tables.T_STATIC_WORLDS?.[where.world])return out;
 const stamp=binding(state,scope),accepted=new Map();
 // When a chat contains more than one world, unbound paragraphs cannot be attributed by name.
 const only=Object.keys(state.tables.T_STATIC_WORLDS).length===1;
 if(r.scope?.world_ref&&r.scope.world_ref!==where.world)return out;
 function add(row,key){
  if(!safeText(row.text))return;
  out.push({...where,adopted:true,fieldApproved:true,...row,ref:stableId([stamp,key,row])});
 }
 for(const [i,key]of (r.turn_order??[]).entries()){
  const src=r.sources?.[key];
  if(!src?.settlement||src.branch!==where.branch||typeof src.body_raw!=='string'||sha256(src.body_raw)!==src.body_sha256)continue;
  if(src.world_ref?src.world_ref!==where.world:!only&&r.scope?.world_ref!==where.world)continue;
  accepted.set(key,i+1);
  for(const fragment of src.fragments??[]){
   if(!safeText(fragment.chunk_text)||!src.body_raw.includes(fragment.chunk_text))continue;
   add({kind:'public',channel:'scene',text:fragment.chunk_text,type:'scene',at:i+1,label:'第 '+(i+1)+' 轮 · '+fragment.paragraph_id},[key,fragment.paragraph_id,src.body_sha256]);
  }
 }
 const meta=new Map(Object.values(state.tables.X_RECORD_META??{}).map(row=>[row.values.table_id+'#'+row.values.record_id,row.values]));
 const viewer={...r.scope,world_ref:scope.worldId,phone_context_key:contextKey};
 for(const [tableId,field]of [['T_DYN_MESSAGE_CONTENT','text'],['T_CHAR_SECRETS','fact_proposition'],['T_DYN_EVENTS','spine_digest']]){
  const spec=state.schema?.[tableId]?.fields.find(f=>f.key===field);if(!spec)continue;
  for(const [recordId,row]of Object.entries(state.tables[tableId]??{})){
   const text=known(row,field);if(!safeText(text)||!matrixRecordVisible(state,tableId,recordId,viewer,meta)||
    !matrixFieldVisible(spec,row,viewer,tableId,state,recordId))continue;
   const mark=meta.get(tableId+'#'+recordId),pointer=row.metadata?.[field]?.source_pointer;
   const at=accepted.get(pointer?.source_key);
   if(!at||pointer.body_sha256!==r.sources[pointer.source_key].body_sha256||['候选','废弃'].includes(mark?.record_status))continue;
   if(authorizeRecord&&authorizeRecord({state,tableId,recordId,row:structuredClone(row),scope:{...scope},contextKey})!==true)continue;
   const level=known(row,'lock_level'),visibility=known(row,'visibility'),owner=scope.ownerId;
   const mine=owner&&(known(row,'owner_ref')===owner||known(row,'recipient_ref')===owner||known(row,'sender_ref')===owner||
    ['audience_refs','allowed_reader_refs','knowers'].some(k=>Array.isArray(known(row,k))&&known(row,k).includes(owner)));
   const info={tableId,recordId,at,text,type:known(row,'kind')??'message'};
   if(levels.includes(level)&&(mine||viewer.audience==='author'))add({...info,kind:'secret',level,type:'secret',label:level+' 秘密'},pointer);
   else if(level==null&&tableId==='T_DYN_MESSAGE_CONTENT'){
    if(visibility==='public')add({...info,kind:'public',channel:info.type==='news'?'notice':'scene',label:'公开消息'},pointer);
    else if(visibility==='private'&&mine)add({...info,kind:'private',type:'message',label:'私信'},pointer);
   }
  }
 }
 return out;
}

function plansAt(state,scope){
 const map=new Map();
 for(const [rid,row]of Object.entries(state.tables[prefs]??{})){
  const raw=sourcePlanOf(row),view=known(row,'view_id');
  if(!raw||!['forum','danmaku'].includes(view)||known(row,'world_ref')!==scope.worldId||
    (known(row,'owner_ref')??null)!==scope.ownerId||(known(row,'output_config_ref')??null)!==scope.outputConfigId)continue;
  if(map.has(view)){map.set(view,null);continue}
  try{
   const plan=normalizePlan(view,raw);
   if(plan.sources.length)map.set(view,{plan,rid,p:normalizeExtensionPreferences(row)});
  }catch{map.set(view,null)}
 }
 return map;
}
const writable=(state,table,key)=>{
 const schema=state.schema?.[table],f=schema?.fields.find(f=>f.key===key);
 return !!f&&modelWriteFieldAllowed(f,schema,'main');
};
export function compileSourceGroups(state,requested={},options={}){
 const scope=audienceScope(state,requested),where=context(state,scope),plans=plansAt(state,scope);
 const evidence={},views=[],groups=new Map(),seen=new Map(),claimed=new Set(plans.keys());
 const result={claimed,groups,prompt:'',excluded:0};
 if(!plans.size||options.displayOnly||!writable(state,blocks,'source_key')||!writable(state,items,'block_ref'))return result;
 if(![...plans.values()].some(x=>x?.plan.enabled&&(x.plan.materials?.length||x.p.world_sources.length)))return result;
 const materials=sourceEvidence(state,scope,options.contextKey,options.authorizeRecord);
 for(const view of ['forum','danmaku']){
  const active=plans.get(view);if(!active?.plan.enabled)continue;
  const {plan,rid,p}=active,sources=[],refs=new Set(plan.materials??[]);
  const chosen=materials.filter(m=>refs.has(m.ref)||p.world_sources.some(s=>s.kind==='record'&&s.tableId===m.tableId&&s.recordId===m.recordId&&
   s.snapshotId===undefined&&s.revision===undefined));
  for(const [i,s]of plan.sources.entries()){
   const n=measureSource(s);if(!s.enabled||!options.history&&!n.posts&&!n.lines)continue;
   const eligible=selectEvidence(s,chosen,where);
   const allowed=options.publicOnly?eligible.filter(m=>m.kind==='public'):eligible;
   result.excluded+=chosen.length-allowed.length;
   if(!allowed.length)continue;
   const source=(view==='forum'?'F':'D')+(i+1);
   if(options.publicOnly){
    groups.set(source,{view,source:s,publicTexts:allowed.slice(0,3).map(m=>m.text)});
    continue;
   }
   const ids=allowed.map(m=>{
    const projected=textRow(m.type,m.text,m.level??m.kind),hash=stableId(projected);
    if(!seen.has(hash)){const name='E'+(seen.size+1);seen.set(hash,name);evidence[name]=projected}
    return seen.get(hash);
   });
   sources.push({source,name:s.name,identity:s.identity,style:s.style,voice:s.voice,focus:s.focus,access:accessOf(s),evidence:[...new Set(ids)],
    ...(view==='forum'?{posts:s.posts,replies:{mode:s.distribution,count:s.replies},postChars:[s.postMin,s.postMax],replyChars:[s.replyMin,s.replyMax]}:
     {count:s.count,chars:[s.min,s.max]})});
   groups.set(source,{view,rid,source:s,stamp:binding(state,scope),refs:allowed.map(m=>m.ref)});
  }
  if(sources.length)views.push({view,kinds:[view],media:options.media?.[view]??{enabled:false,kinds:[]},
   audienceKind:p.audience_kind??'world_fans',topics:p.topic_preferences,sources});
 }
 if(views.length)result.prompt='[EXTENSION.CONFIG]\n'+JSON.stringify({evidence,views,rules}).replace(/</gu,'\\u003c').replace(/>/gu,'\\u003e')+'\n[/EXTENSION.CONFIG]';
 return result;
}
const range=(text,lo,hi)=>{const n=visibleLength(String(text??''));return +(n<(lo??0)||n>hi)};
export function stampSourceGroups(state,changes,requested={},prepared){
 const rows=changes.filter(c=>c.tableId===blocks),report={rejected:0,blocks:0,items:0,outOfRange:0};
 if(!rows.length)return report;
 const {groups,claimed}=prepared??compileSourceGroups(state,requested);
 for(const c of rows){
  const row=state.tables[blocks][c.recordId],v=row.values,key=known(row,'source_key');
  if(!['forum','danmaku'].includes(v.kind)||!key&&!claimed.has(v.kind))continue;
  const g=groups.get(key);row.metadata??={};
  if(!g||g.view!==v.kind||v.preference_ref&&v.preference_ref!==g.rid||row.metadata.extension_group){
   row.metadata.extension_group={rejected:true};report.rejected++;continue;
  }
  const s=g.source,forum=s.view==='forum',entries=changes.filter(change=>change.tableId===items)
   .map(change=>state.tables[items][change.recordId]?.values).filter(x=>x?.block_ref===c.recordId&&!x.deleted);
  const outOfRange=(forum?range(v.text,s.postMin,s.postMax):0)+entries.reduce((n,x)=>n+range(x.text,forum?s.replyMin:s.min,forum?s.replyMax:s.max),0);
  row.metadata.extension_group={stamp:g.stamp,rid:g.rid,sourceId:s.id,version:s.version,refs:g.refs,count:entries.length,outOfRange};
  report.blocks++;report.items+=entries.length;report.outOfRange+=outOfRange;
 }
 return report;
}
export function resolveSourceGroup(row,prior,live){
 const mark=row.metadata?.extension_group,code=known(row,'source_key');
 if(!mark||mark.rejected)return null;
 const old=prior.groups.get(code);
 if(!old||old.stamp!==mark.stamp||old.rid!==mark.rid||old.source.id!==mark.sourceId||old.source.version!==mark.version)return null;
 const now=[...live.groups.values()].find(g=>g.stamp===old.stamp&&g.rid===old.rid&&g.source.id===mark.sourceId);
 if(!now||!mark.refs?.length||mark.refs.some(ref=>!old.refs.includes(ref)||!now.refs.includes(ref)))return null;
 const result={id:mark.sourceId,name:old.source.name,layout:old.source.layout,show:now.source.show,limit:now.view==='forum'?now.source.showReplies:now.source.show};
 // A destination needs the complete evidence set both at publication and today.
 // Pass only opaque routing keys and labels to the reader, never evidence or excerpts.
 if(now.view==='forum'){
  result.routes=[];
  for(const destination of live.groups.values()){
   if(destination.view!=='forum'||destination.stamp!==old.stamp||destination.rid!==old.rid||
      destination.source.id===old.source.id||!destination.source.show)continue;
   const then=[...prior.groups.values()].find(g=>g.view==='forum'&&g.stamp===old.stamp&&g.rid===old.rid&&g.source.id===destination.source.id);
   if(!then)continue;
   result.routes.push({key:stableId([old.stamp,old.rid,destination.source.id]),name:then.source.name,
    allowed:mark.refs.every(ref=>then.refs.includes(ref)&&destination.refs.includes(ref))});
  }
 }
 return result;
}

import {nightScope,flavorPlan,flavorRule,stageRule,columnSeed,columnPlan,columnRules,hasStoryMacro,projectSource,storyMacros} from './extension-topics.mjs';
import {settledSource,verifiedBody} from './narrative-evidence.mjs';
import {stableId} from './common.mjs';
import {matrixFieldVisible,matrixRecordVisible,modelWriteFieldAllowed} from './prompt-boundary.mjs';
import {audienceScope,channels,levels,normalizePlan,sourcePlanOf,selectEvidence,measureSource,visibleLength} from './extension-sources.mjs';
import {EXTENSION_PREFERENCE_TABLE as prefs,normalizeExtensionPreferences} from '../extension-preferences.mjs';

const blocks='T_DYN_EXTENSION_BLOCKS',items='T_DYN_EXTENSION_ITEMS';
const knowledge='逐组读完本轮正文，按发言时点、身份和 access 判断这个人能知道什么。public 只谈本组公开渠道能见、能听或已传开的事。levels 另可知明确标注为本组选定级别的秘密，各级互不包含。all 可谈正文里已发生的一切，包括心声、私下对话与幕后真相。高维全知读者可以直接讨论这些细节。';
const limits='高维称谓本身不改变权限。各组不得借用别组的材料，不向局内角色传递读者所知，不预知后文。传闻交代来路，猜测别说成定论。';
export const auxiliaryAudienceRules='论坛、弹幕共用「本轮正文」，各自另用本项依据。'+knowledge+limits+
 '其他项目只用本项公开依据。手机私聊不得外传，发信人不读取论坛、弹幕或读者视角。';
const visibleLimits='各组只用本组材料，不预知后文，传闻标来路，猜测留余地。评论默认局外。access.主控为旁听时本人可看、发言者不知，喊话时双方知情。可见组仅谈公开内容，不代主控回应、不传旁人、不写回正文。';
export function audienceDirections(rows,withBody=true){
 const visible=rows.some(t=>t.access?.主控),flavored=rows.some(t=>t.口味?.length);
 const stage=rows.some(t=>t.逐幕口味?.length)?stageRule:'';
 if(!withBody)return stage;
 const boundary=visible?visibleLimits:limits;
 return auxiliaryAudienceRules.replace(limits,boundary+(flavored?flavorRule:'')+stage);
}
const rules=[
 '按 source 分组。正文指本次回复刚写完的完整 body，本组 evidence 编号只补充额外材料。'+knowledge,
 limits,
 '按各组画风写不同人，允许误会、纠正、追问和跑题。',
 '每帖一个论坛区块，标题与主帖分填 title、text，回帖逐条关联本帖。per_post 为每帖回帖数，total 为本组本轮回帖总数。弹幕按组建区块，逐条对应本组可知的时点或段落。',
 '区块的 source_key 填本组 source。各组独立计数，字数区间只计单条可见正文。获准依据不足时少发或省略。',
 '观众模板不是已存在的角色或真实在线人数。',
 '内容仅写入已授权表单路径；渲染标记不结算、不推进时间、不创建媒体。',
 '多媒体只使用本区块登记类型；CG另须条件服务通过，未知或未通过不可调用。'
];
const known=(r,k)=>!r?.states||['known','derived'].includes(r.states[k])?r?.values?.[k]:undefined;
const context=(state,s)=>({world:s.worldId,branch:state.runtime?.scope?.branch_ref,session:state.runtime?.scope?.session_ref,at:state.runtime?.turn_order?.length??0});
const binding=(state,scope)=>stableId({...scope,...context(state,scope),at:0});
const textRow=(kind,text,scope)=>({kind,text,scope});
const safeText=text=>typeof text==='string'&&text.trim()&&!/[<>]|@record|〔|〕|\[(?:EXTENSION.CONFIG|RECORD.PRESENTATION)\]/iu.test(text);
const accessOf=s=>s.mode==='all'?{mode:'all'}:{mode:s.mode,channels:s.channels.map(k=>channels[k]).join('、'),...(s.mode==='levels'?{levels:s.levels}:{})};

// Offer pointers, never a copy of player text in a preference or worldbook.
// Extra paragraphs require an explicit public-scene selection. Only settled body text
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
  const src=settledSource(r,key,where.branch);
  if(!verifiedBody(src))continue;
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

// The current body is shared reading context, never a public evidence
// grant. Only the selected tip supplies an auxiliary turn. For historical
// display verify the exact original position, even after later turns.
function bodyAt(state,where,at=where.at,accepting){
 const r=state.runtime,key=r.turn_order?.[at-1];
 if(!key||!Number.isSafeInteger(at)||at<1||at>where.at)return null;
 const src=accepting===key&&at===where.at?r.sources?.[key]:settledSource(r,key,where.branch);
 if(src?.branch!==where.branch||!verifiedBody(src)||!src.body_raw.trim())return null;
 if(src.world_ref?src.world_ref!==where.world:
  r.scope.world_ref!==where.world&&Object.keys(state.tables.T_STATIC_WORLDS).length!==1)return null;
 return {text:src.body_raw,ref:stableId([key,src.body_sha256,at])};
}
function covers(source,other){
 if(source.mode==='all')return true;
 if(other.mode==='all'||other.channels.some(k=>!source.channels.includes(k)))return false;
 return other.mode!=='levels'||source.mode==='levels'&&other.levels.every(k=>source.levels.includes(k));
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
 let names,scheduled=false,nightKey;
 const evidence={},views=[],groups=new Map(),seen=new Map(),claimed=new Set(plans.keys());
 const result={claimed,groups,prompt:'',excluded:0};
 if(!plans.size||options.displayOnly||!writable(state,blocks,'source_key')||!writable(state,items,'block_ref'))return result;
 const activePlans=[...plans.values()].filter(x=>x?.plan.enabled);
 if(!activePlans.length||!where.world||!where.branch||!where.session||!Object.hasOwn(state.tables.T_STATIC_WORLDS??{},where.world)||
   state.runtime.scope.world_ref&&state.runtime.scope.world_ref!==where.world)return result;
 const tip=state.runtime.sources?.[state.runtime.turn_order?.at(-1)];
 if(tip?.branch&&tip.branch!==where.branch)return result;
 // The main request refers forward to its own body. No last-turn prose or
 // archive scan is needed for that. An auxiliary request needs a settled tip.
 const body=options.publicOnly||options.sourceKey?bodyAt(state,where,where.at,options.sourceKey):null;
 if((options.publicOnly||options.sourceKey)&&!body)return result;
 if(options.history){
  const verified=new Map();
  result.bodyRef=at=>{
   if(!verified.has(at))verified.set(at,bodyAt(state,where,at)?.ref);
   return verified.get(at);
  };
 }
 const materials=activePlans.some(x=>x.plan.materials?.length||x.p.world_sources.length)
  ?sourceEvidence(state,scope,options.contextKey,options.authorizeRecord):[];
 for(const view of ['forum','danmaku']){
  const active=plans.get(view);if(!active?.plan.enabled)continue;
  const {plan,rid,p}=active,sources=[],refs=new Set(plan.materials??[]);
  const chosen=materials.filter(m=>refs.has(m.ref)||p.world_sources.some(s=>s.kind==='record'&&s.tableId===m.tableId&&s.recordId===m.recordId&&
   s.snapshotId===undefined&&s.revision===undefined));
  for(const [i,raw]of plan.sources.entries()){
   const n=measureSource(raw);if(!raw.enabled||!options.history&&!n.posts&&!n.lines)continue;
   const s=hasStoryMacro(raw)?projectSource(raw,names??=storyMacros(state,scope,requested.storyBinding)):raw;
   const access=accessOf(s);
   if(s.receipt&&(names??=storyMacros(state,scope,requested.storyBinding)).actor)access.主控=s.receipt;
   const eligible=selectEvidence(s,chosen,where);
   const allowed=options.publicOnly?eligible.filter(m=>m.kind==='public'):eligible;
   result.excluded+=chosen.length-allowed.length;
   const source=(view==='forum'?'F':'D')+(i+1);
   if(options.publicOnly){
    groups.set(source,{view,source:s,template:raw,publicTexts:allowed.slice(0,3).map(m=>m.text),body:body.text,access,stamp:binding(state,scope)});
    continue;
   }
   groups.set(source,{view,rid,source:s,access,stamp:binding(state,scope),refs:allowed.map(m=>m.ref),
    ...(body?{bodyRef:body.ref,at:where.at}:{})});
   if(options.history||options.sourceKey)continue;
   const ids=allowed.map(m=>{
    const projected=textRow(m.type,m.text,m.level??m.kind),hash=stableId(projected);
    if(!seen.has(hash)){const name='E'+(seen.size+1);seen.set(hash,name);evidence[name]=projected}
    return seen.get(hash);
   });
   const seed=columnSeed(state,scope);
   const columns=s.columns&&columnPlan(s,names,seed);
   const flavors=flavorPlan(s,names,seed,s.flavors?.night?(nightKey??=nightScope(state,scope,requested.storyBinding)):undefined);
   if(columns)scheduled=true;
   sources.push({source,name:s.name,identity:s.identity,style:s.style,voice:s.voice,focus:s.focus,access,evidence:[...new Set(ids)],
    ...(view==='forum'?{posts:n.posts,replies:{mode:s.distribution,count:s.replies},postChars:[s.postMin,s.postMax],replyChars:[s.replyMin,s.replyMax]}:
     {count:n.lines,chars:[s.min,s.max]}),...(columns?{栏目:columns}:{}),...(flavors?{口味:flavors}:{})});
  }
  if(sources.length)views.push({view,kinds:[view],media:options.media?.[view]??{enabled:false,kinds:[]},
   audienceKind:p.audience_kind??'world_fans',topics:p.topic_preferences,sources});
 }
 const directions=scheduled?[...rules.slice(0,3),columnRules,...rules.slice(3)]:[...rules];
 if(views.some(v=>v.sources.some(s=>s.access.主控)))directions[1]=visibleLimits;
 if(views.some(v=>v.sources.some(s=>s.口味)))directions.splice(2,0,flavorRule);
 if(views.length)result.prompt='[EXTENSION.CONFIG]\n'+JSON.stringify({evidence,views,rules:directions}).replace(/</gu,'\\u003c').replace(/>/gu,'\\u003e')+'\n[/EXTENSION.CONFIG]';
 return result;
}
const range=(text,lo,hi)=>{const n=visibleLength(String(text??''));return +(n<(lo??0)||n>hi)};
export function stampSourceGroups(state,changes,requested={},prepared){
 const rows=changes.filter(c=>c.tableId===blocks),report={rejected:0,blocks:0,items:0,outOfRange:0};
 if(!rows.length)return report;
 const {groups,claimed}=prepared??compileSourceGroups(state,requested,{sourceKey:state.runtime.turn_order?.at(-1)});
 for(const c of rows){
  const row=state.tables[blocks][c.recordId],v=row.values,key=known(row,'source_key');
  if(!['forum','danmaku'].includes(v.kind)||!key&&!claimed.has(v.kind))continue;
  const g=groups.get(key);row.metadata??={};
  if(!g||!g.bodyRef||g.view!==v.kind||v.preference_ref&&v.preference_ref!==g.rid||row.metadata.extension_group){
   row.metadata.extension_group={rejected:true};report.rejected++;continue;
  }
  const s=g.source,forum=s.view==='forum',entries=changes.filter(change=>change.tableId===items)
   .map(change=>state.tables[items][change.recordId]?.values).filter(x=>x?.block_ref===c.recordId&&!x.deleted);
  const outOfRange=(forum?range(v.text,s.postMin,s.postMax):0)+entries.reduce((n,x)=>n+range(x.text,forum?s.replyMin:s.min,forum?s.replyMax:s.max),0);
  row.metadata.extension_group={stamp:g.stamp,...(g.access?.主控?{receipt:g.access.主控}:{}),rid:g.rid,sourceId:s.id,version:s.version,refs:g.refs,bodyRef:g.bodyRef,at:g.at,count:entries.length,outOfRange};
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
 if(!now||!Array.isArray(mark.refs)||mark.refs.some(ref=>!old.refs.includes(ref)||!now.refs.includes(ref)))return null;
 if(mark.bodyRef){
  if(!covers(now.source,old.source)||prior.bodyRef?.(mark.at)!==mark.bodyRef||live.bodyRef?.(mark.at)!==mark.bodyRef)return null;
 }else if(!mark.refs.length)return null;
 const result={id:mark.sourceId,name:old.source.name+(mark.receipt==='喊话'||mark.receipt==='旁听'?' · '+mark.receipt:''),layout:old.source.layout,show:now.source.show,limit:now.view==='forum'?now.source.showReplies:now.source.show};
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
    allowed:(!mark.bodyRef||covers(then.source,old.source)&&covers(destination.source,old.source))&&
     mark.refs.every(ref=>then.refs.includes(ref)&&destination.refs.includes(ref))});
  }
 }
 return result;
}

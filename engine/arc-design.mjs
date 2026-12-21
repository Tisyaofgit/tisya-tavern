// Private planning data belongs to the existing per-story Matrix phone workspace.
// Only the reviewed outline crosses the narrative boundary.
import {fail} from './common.mjs';
import {settledSource,verifiedBody} from './narrative-evidence.mjs';
import {anchor,belongs,parsePlan} from './companion-policy.mjs';
import {envelope,paragraphs} from './reply.mjs';
import {planningMemory} from './story-index.mjs';

const invalid=()=>fail('PHONE_PLAN_INVALID','设计、规划或纲要不完整。原稿未替换。');
const badRow=()=>fail('PHONE_PROGRESS_INVALID','请核对进度的条目、状态、节点和本轮正文段号。');
function record(v,keys,bad=invalid){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))bad();
 return v;
}
function array(a,max,bad=invalid,min=0){
 if(!Array.isArray(a)||a.length<min||a.length>max)bad();
 return a;
}
function line(s,max=500,optional=false,bad=invalid){
 if(typeof s!=='string'||s.length>max||(!optional&&!s.trim())||/[<>\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s))bad();
 return s.trim();
}
function key(s,set){
 if(!/^[\p{L}\p{N}_-]{1,24}$/u.test(line(s,24))||s.trim()!==s||set.has(s))invalid();
 set.add(s);
}
function refs(a,set,bad=invalid){
 array(a,12,bad);
 if(new Set(a).size!==a.length||a.some(v=>!set.has(v)))bad();
}
function decode(s,bad=invalid){
 try{return JSON.parse(s)}catch{bad()}
}
export function parseDesign(raw){
 if(typeof raw!=='string'||raw.length>64000)invalid();
 const m=raw.match(/^\s*<reply>\s*<design>([^<>]+)<\/design>\s*<plan>([^<>]+)<\/plan>\s*<outline>([^<>]+)<\/outline>\s*<\/reply>\s*$/u);
 if(!m)fail('PHONE_PLAN_INVALID','请按顺序核对 design、plan、outline 的起止标签与区块边界。原稿未替换。');
 const design=decode(m[1]),text=parsePlan('<reply><plan>'+m[2]+'</plan></reply>'),outline=decode(m[3]);
 record(design,['复盘','时间主线锚','整卷','本段','照应']);
 line(design.复盘,4000,true);line(design.整卷,4000);line(design.本段,8000);line(design.照应,3000,true);
 const ids=new Set(),visible=new Set(),entries=new Set();
 for(const a of array(design.时间主线锚,32,invalid,1)){
  const fields=['来源','期限','必然','先兆','可变','消息','余波'];
  record(a,['编号',...fields]);key(a.编号,ids);
  for(const k of fields)line(a[k],500,['先兆','消息','余波'].includes(k));
 }
 record(outline,['当前','相关节点','长线','本段','条目','笔意','已落实']);
 if(m[3].length>4800)invalid();
 for(const f of ['当前','长线','本段','笔意'])line(outline[f],420,f==='笔意');
 for(const n of array(outline.相关节点,12)){
  record(n,['编号','期限','机会']);key(n.编号,visible);
  if(!ids.has(n.编号))fail('PHONE_PLAN_INVALID','纲要相关节点的编号必须沿用设计中的时间主线锚。原稿未替换。');
  line(n.期限,120);line(n.机会,320);
 }
 for(const t of array(outline.条目,12,invalid,1)){
  record(t,['编号','节点','方向','条件','收手']);key(t.编号,entries);
  refs(t.节点,visible,()=>fail('PHONE_PLAN_INVALID','纲要条目的节点须从相关节点中选取，不能重复。原稿未替换。'));
  for(const f of ['方向','条件','收手'])line(t[f],360);
 }
 for(const x of array(outline.已落实,16))line(x,360);
 return {text,design,outline};
}
export const states=['铺垫','推进','兑现','受阻','改道','失效'];
// Read review outcomes from the current branch and planning edition only.
// Earlier implementation records stay intact for audit and correction.
export const closesTopic=status=>status==='兑现'||status==='改道'||status==='失效';
export function closedTopics(db,plan,readProgressAt,world){
 if(!plan?.edition||!plan.outline||!belongs(db,plan.at))return [];
 const rt=db.state.runtime,order=rt.turn_order??[],selected=new Map();
 const ids=new Set(plan.outline.条目.map(t=>t.编号));
 for(let i=order.length-1;i>=plan.at.count&&ids.size;i--){
  const source=order[i],src=settledSource(rt,source,plan.at.branch,world);
  if(!src)continue;
  const saved=readProgressAt(source);
  if(saved?.edition!==plan.edition||saved.issue||saved.at?.source!==source||
   saved.at.count!==i+1||!belongs(db,saved.at))continue;
  for(const row of saved.rows){
   if(!ids.delete(row.条目))continue;
   if(closesTopic(row.状态))selected.set(row.条目,{条目:row.条目,状态:row.状态,变化:row.变化});
  }
 }
 return plan.outline.条目.flatMap(t=>selected.has(t.编号)?[selected.get(t.编号)]:[]);
}
// A decision removes the old direction, not the evidence or the other routes.
// Reuse the same view for writing, accepting implementation and editing it.
export function activeOutline(outline,closed){
 if(!closed.length)return outline;
 const retired=new Set(closed.map(row=>row.条目));
 const entries=outline.条目.filter(t=>!retired.has(t.编号));
 const used=new Set(entries.flatMap(t=>t.节点));
 return {相关节点:outline.相关节点.filter(n=>used.has(n.编号)).map(({编号,期限})=>({编号,期限})),
  条目:entries,笔意:outline.笔意,已落实:outline.已落实};
}
export function parseProgress(input,topics,paragraphs){
 const rows=typeof input==='string'?decode(input,badRow):input;
 const used=new Set();
 for(const row of array(rows,12,badRow)){
  record(row,['条目','状态','变化','段号','未决','关联节点'],badRow);
  const topic=topics.find(t=>t.编号===row.条目);
  if(!topic||used.has(row.条目)||!states.includes(row.状态))badRow();
  used.add(row.条目);line(row.变化,480,false,badRow);line(row.未决,480,true,badRow);
  // The former example was sometimes echoed verbatim as an implementation result.
  if(row.变化.trim()==='成稿事实')badRow();
  refs(row.关联节点,new Set(topic.节点),badRow);
  const nums=array(row.段号,96,badRow,1);
  if(new Set(nums).size!==nums.length||nums.some(n=>!Number.isInteger(n)||n<1||n>paragraphs))badRow();
 }
 return rows;
}
export function readProgress(extra,outline,src){
 const topics=outline.条目.map(({编号,节点})=>({编号,节点}));
 const paragraphs=src.fragments?.length??src.paragraph_mapping?.length??0;
 const result={topics,nodes:outline.相关节点.map(n=>n.编号),paragraphs,rows:[]};
 try{
  if(typeof extra!=='string')extra=envelope(src.reply_raw).blocks.extra;
  const matches=[...String(extra??'').matchAll(/<arcprogress\s*\/>|<arcprogress>([^<>]+)<\/arcprogress>/gu)];
  if(matches.length!==1||(String(extra).match(/<arcprogress\b/gu)??[]).length!==1)badRow();
  result.rows=parseProgress(matches[0][1]??'[]',topics,paragraphs);
 }catch{result.issue='PHONE_PROGRESS_INVALID'}
 return result;
}
// Local verification only. Rebuild the numbered view from the accepted
// body rather than displaying candidate fragments or the original envelope.
export function progressEvidence(db,item,world){
 if(!item?.at||!belongs(db,item.at))return null;
 const here=anchor(db);
 if(item.at.source!==here.source||item.at.count!==here.count)return null;
 const src=settledSource(db.state.runtime,here.source,here.branch,world);
 if(!src||!verifiedBody(src))return null;
 const {fragments}=paragraphs(src.body_raw,{sign:false});
 if(!fragments.length||fragments.length!==item.paragraphs)return null;
 return fragments.map(f=>f.chunk_text);
}
// Resolve user text against the accepted assistant identity, never against the
// currently visible draft. Do not include system rows, private SMS or other chats.
export function playerInput(chat,uid){
 if(!Array.isArray(chat))return '';
 let i=chat.findLastIndex(m=>!m.is_user&&!m.is_system&&m.extra?.tisya_engine?.uid===uid);
 const lines=[];
 while(--i>=0){
  const m=chat[i];if(m.is_system)continue;
  if(!m.is_user)break;
  if(typeof m.mes==='string')lines.unshift(m.mes);
 }
 return lines.join('\n').slice(-4000);
}
export function designContext(db,scope,prior,readProgressAt,world){
 const rt=db.state.runtime??{},order=rt.turn_order??[],at=anchor(db);
 const start=prior?.design?prior.at.count:Math.max(0,order.length-4);
 const progress=[],recent=[];
 // A note added after automatic planning belongs to the next review.
 const first=Math.max(0,start-1);
 for(let i=Math.min(first,Math.max(0,order.length-4));i<order.length;i++){
  const id=order[i],src=settledSource(rt,id,at.branch,world);
  if(!src)continue;
  if(i>=first&&prior?.edition){
   const saved=readProgressAt(id);
   if(saved&&belongs(db,saved.at)&&saved.at.source===id&&((i>=start&&saved.edition===prior.edition)||saved.correctedFor===prior.edition))
    progress.push({轮:i+1,时刻:saved.time,用户输入与反馈:saved.input,实施:saved.rows.map(row=>
     closesTopic(row.状态)&&row.未决?{...row,未决:''}:row),补充反馈:saved.note,
     核对:saved.issue?'进度待补':saved.correctedFor?'已手动修订':'格式通过，实绩待核'});
  }
  if(i>=order.length-4&&verifiedBody(src))
   recent.push({轮:i+1,输入:playerInput(scope.chat,src.entry_id),正文:src.body_raw.slice(-3600)});
 }
 const memory=planningMemory(db,{world,branch:at.branch,readProgressAt});
 return {上次设计:prior?.design??null,上版纲要:prior?.outline??null,整段进度:progress,近期:recent,...memory};
}

export function storyTime(db,world){
 const state=db.state,t=state.tables?.X_WORLD_CLOCKS??{},r=state.runtime??{};
 const row=t[r.calendar_record_id]??(Object.keys(t).length===1?Object.values(t)[0]:null);
 if(world&&row?.values.world_ref&&row.values.world_ref!==world)return {};
 const v=row?.values??r.calendar??{};
 return Object.fromEntries(['year','month','season','day','hour','minute'].filter(k=>Number.isSafeInteger(v[k])).map(k=>[k,v[k]]));
}

// Private planning data belongs to the existing per-story Matrix phone workspace.
// Only the reviewed outline crosses the narrative boundary.
import {fail,sha256} from './common.mjs';
import {anchor,belongs,parsePlan} from './companion-policy.mjs';
import {envelope} from './reply.mjs';
import {storyIndex} from './story-index.mjs';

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
 if(!m)invalid();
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
  if(!ids.has(n.编号))invalid();
  line(n.期限,120);line(n.机会,320);
 }
 for(const t of array(outline.条目,12,invalid,1)){
  record(t,['编号','节点','方向','条件','收手']);key(t.编号,entries);refs(t.节点,visible);
  for(const f of ['方向','条件','收手'])line(t[f],360);
 }
 for(const x of array(outline.已落实,16))line(x,360);
 return {text,design,outline};
}
export const states=['铺垫','推进','兑现','受阻','改道','失效'];
export function parseProgress(input,topics,paragraphs){
 const rows=typeof input==='string'?decode(input,badRow):input;
 const used=new Set();
 for(const row of array(rows,12,badRow)){
  record(row,['条目','状态','变化','段号','未决','关联节点'],badRow);
  const topic=topics.find(t=>t.编号===row.条目);
  if(!topic||used.has(row.条目)||!states.includes(row.状态))badRow();
  used.add(row.条目);line(row.变化,480,false,badRow);line(row.未决,480,true,badRow);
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
 const progress=[],recent=[],archive=[];
 // A note added after automatic planning belongs to the next review.
 const first=Math.max(0,start-1);
 for(let i=Math.min(first,Math.max(0,order.length-4));i<order.length;i++){
  const id=order[i],src=rt.sources?.[id];
  if(!src?.settlement||src.branch!==at.branch||world&&(src.world_ref??rt.scope?.world_ref)!==world)continue;
  if(i>=first&&prior?.edition){
   const saved=readProgressAt(id);
   if(saved&&belongs(db,saved.at)&&saved.at.source===id&&((i>=start&&saved.edition===prior.edition)||saved.correctedFor===prior.edition))
    progress.push({轮:i+1,时刻:saved.time,用户输入与反馈:saved.input,实施:saved.rows,补充反馈:saved.note,核对:saved.issue?'进度待补':'已核对'});
  }
  if(i>=order.length-4&&typeof src.body_raw==='string'&&sha256(src.body_raw)===src.body_sha256)
   recent.push({轮:i+1,输入:playerInput(scope.chat,src.entry_id),正文:src.body_raw.slice(-3600)});
 }
 const batches=rt.archive??[];
 for(let i=batches.length-1;i>=0&&archive.length<8;i--){
  const b=batches[i],s=rt.sources?.[b.source_key];
  if(b.status!=='formal'||!s?.settlement||s.branch!==at.branch||order[b.sequence-1]!==b.source_key||
    world&&(s.world_ref??rt.scope?.world_ref)!==world||typeof b.raw!=='string'||!b.raw.trim())continue;
  archive.unshift({轮:b.sequence,确认归档:b.raw.slice(0,1200)});
 }
 return {上次设计:prior?.design??null,上版纲要:prior?.outline??null,整段进度:progress,近期:recent,归档:archive,
  叙事索引:storyIndex(db,{world,branch:at.branch,readProgressAt})};
}

export function storyTime(db,world){
 const state=db.state,t=state.tables?.X_WORLD_CLOCKS??{},r=state.runtime??{};
 const row=t[r.calendar_record_id]??(Object.keys(t).length===1?Object.values(t)[0]:null);
 if(world&&row?.values.world_ref&&row.values.world_ref!==world)return {};
 const v=row?.values??r.calendar??{};
 return Object.fromEntries(['year','month','season','day','hour','minute'].filter(k=>Number.isSafeInteger(v[k])).map(k=>[k,v[k]]));
}

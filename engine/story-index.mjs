// CRAFT-02. A read projection of the canonical Matrix rows. No second ledger:
// staged proposals have not written these rows, and rollback restores the rows
// and their per-field source pointers in the same transaction.
import {matrixRecordVisible,matrixFieldVisible,matrixRecordIndex} from './prompt-boundary.mjs';
import {formNumberIndex,recordFormCode} from './form-record-codes.mjs';
import {fail} from './common.mjs';
import {archiveEvidence} from './narrative-evidence.mjs';

const events='T_DYN_EVENTS',clues='T_DYN_CLUES';
const kinds=['主线','支线','个人线'];
const tokenList=s=>[...new Set((s??'').split(/[、,，\n]/u).map(t=>t.trim()).filter(Boolean))];
const text=s=>typeof s==='string'&&s.trim()?s.trim():undefined;
const trace=p=>p?.paragraphs?.join('、');
const terminal=s=>s==='已兑现'||s==='失效';
const pending='STORY_INDEX_REVIEW';

// Keep a terminal edit from retiring an old record on a bare stage label.
// A partial reveal from an earlier turn is not proof of this turn's payoff.
export function checkClueClosures(changes){
 for(const {tableId,values:v} of changes){
  if(tableId!==clues||!terminal(v?.stage))continue;
  if(v.stage==='已兑现'?!text(v.revealed_content)&&!text(v.result_event_ref):!text(v.archive_reason))
   fail('ARCHIVE_CLUE_EVIDENCE','请为兑现补上实际事件或揭示内容，为失效注明历史保留原因。');
 }
}

// The receipt map never crosses the projection boundary. Callers supply a
// scope, never a pre-authorised list of IDs. Diagnostics don't read prose.
export function storyIndex(db,options={}){
 return planningMemory(db,options,0,true).叙事索引;
}
export function planningMemory(db,{world,branch,readProgressAt}={},limit=8,includeImagery=false){
 const rt=db?.state?.runtime??{};
 const scope={...rt.scope,world_ref:world??rt.scope?.world_ref,branch_ref:branch??rt.scope?.branch_ref};
 const {formal,recent}=archiveEvidence(rt,scope.branch_ref,scope.world_ref,limit);
 return {归档:recent,叙事索引:project(db,scope,readProgressAt,formal,includeImagery)};
}
function project(db,scope,readProgressAt,formal,includeImagery){
 const output={主线:[],支线:[],个人线:[],事件:[],伏笔池:[],意象池:[],核销:[],待核:[]};
 const state=db?.state,tables=state?.tables,rt=state?.runtime;
 if(!state?.schema||!tables||!rt?.archive?.length)return output;
 const meta=matrixRecordIndex(state),numbers=formNumberIndex(state);
 function at(p){
  const n=p&&formal.get(p.source_key),src=n&&rt.sources[p.source_key];
  return src&&p.body_sha256===src.body_sha256&&p.entry_id===src.entry_id&&p.revision===src.revision?n:undefined;
 }
 const visible=(t,id)=>matrixRecordVisible(state,t,id,scope,meta);
 function read(t,id,k){
  const r=tables[t]?.[id],f=state.schema[t]?.fields.find(x=>x.key===k);
  if(!r||!f||!['known','derived'].includes(r.states?.[k])||!matrixFieldVisible(f,r,scope,t,state,id))return;
  const p=r.metadata?.[k]?.source_pointer;
  if(p&&!at(p))return;
  return r.values[k];
 }
 function rows(t){
  const selected=new Map();
  for(const [id,r]of Object.entries(tables[t]??{})){
   const p=r.metadata?.archive_source,n=at(p);
   if(!n||!trace(p)||!visible(t,id))continue;
   const code=recordFormCode(numbers,t,id,t===events?r.values.short_code:undefined);
   if(!code){output.待核.push({轮:n,原因:'缺少编号'});continue}
   selected.set(id,{code,n,p,r,get:k=>text(read(t,id,k))});
  }
  return selected;
 }
 const eventRows=rows(events),clueRows=rows(clues),lines=new Map(),linked=new Set();
 const eventCode=id=>{
  if(!eventRows.has(id))return;
  linked.add(id);
  return eventRows.get(id).code;
 };
 function observation(id,key){
  const ids=[read(clues,id,key)].flat().filter(Boolean);
  for(const child of ids){
   const t='M_CONDITIONS',v=tables[t]?.[child]?.values;
   if(v?.owner_table!==clues||v.owner_row_uuid!==id||v.owner_field!==key||!visible(t,child))continue;
   if(v.predicate_kind!=='observed_boolean')continue;
   const value=read(t,child,'observed_result');
   if(typeof value==='boolean')return value;
  }
 }
 for(const [id,{get,code,n,p,r}]of clueRows){
  const stage=get('stage'),kind=get('motif_kind')??'伏笔',name=get('name');
  const intro=r.metadata.shown_content?.source_pointer??r.metadata.name?.source_pointer;
  const base={编号:code,名称:name,阶段:stage,轮:n,段:trace(p)};
  if(!name||!['已埋下','可推进','部分揭示','已兑现','失效'].includes(stage)||
    !['意象','伏笔','默契梗'].includes(kind)){
   output.待核.push({...base,原因:'缺名称或类型、阶段待核'});continue;
  }
  if(terminal(stage)){
   const key=r.metadata.stage?.source_pointer?.source_key;
   const supported=k=>key&&r.metadata[k]?.source_pointer?.source_key===key&&get(k);
   const ok=stage==='已兑现'?supported('revealed_content')||eventRows.has(supported('result_event_ref')):supported('archive_reason');
   if(!ok){output.待核.push({...base,原因:'缺核销依据'});continue}
   // Keep a compact tombstone, not all the old descriptions and imagery.
   output.核销.push({编号:code,阶段:stage,轮:n});continue;
  }
  const shown=get('shown_content');
  if(!shown){output.待核.push({...base,原因:'未核到实际出现内容'});continue}
  const ref=get('event_ref'),event=eventCode(ref);
  const values={...base,类型:kind,已出现:shown,公开范围:get('visibility'),已揭示:get('revealed_content'),
   出现轮:at(intro),出现段:at(intro)?trace(intro):undefined,事件:event,
   前置:clueRows.get(get('previous_clue_ref'))?.code,后续:clueRows.get(get('next_clue_ref'))?.code,
   推进条件已满足:observation(id,'advance_cond'),失效条件已满足:observation(id,'expiry_condition')};
  if(ref&&!event)output.待核.push({编号:code,原因:'关联事件不可核'});
  output[kind==='意象'?'意象池':'伏笔池'].push(values);
 }
 const ordered=[...eventRows].sort((a,b)=>a[1].n-b[1].n||a[1].code.localeCompare(b[1].code));
 for(const [id,{code,n,p,r,get}]of ordered){
  const groups=tokenList(get('plot_lines')),nodes=tokenList(get('arc_nodes'));
  // An image in a scene is not a reusable clue. Preserve its event and
  // evidence on the local reading desk without manufacturing a pool entry.
  const image=includeImagery?get('core_imagery'):undefined;
  if(!groups.length&&!nodes.length&&!linked.has(id)&&!image)continue;
  // A copied sentence terminator does not form a separate plot line. Keep
  // stored labels intact and never infer aliases from similar wording.
  for(const line of groups){
   const m=/^(主线|支线|个人线)[/／]([^/／\n]+)$/u.exec(line),name=m?.[2].trim().replace(/。+$/u,'').trimEnd();
   if(!name){output.待核.push({编号:code,原因:'剧情线归属待核'});continue}
   const key=m[1]+'/'+name;
   if(!lines.has(key)){
    const item={线:name,事件:[]};
    lines.set(key,item);output[m[1]].push(item);
   }
   const item=lines.get(key);
   if(!item.事件.includes(code))item.事件.push(code);
  }
  // The active edition can differ from the one that originally supplied
  // the node. Verify against that source's saved topics, not today's outline.
  const pointer=r.metadata.arc_nodes?.source_pointer,confirmed=[];
  if(nodes.length&&readProgressAt){
   const progress=pointer&&readProgressAt?.(pointer.source_key);
   const allowed=new Set(progress?.nodes??progress?.topics?.flatMap(t=>t.节点)??[]);
   for(const node of nodes)if(allowed.has(node))confirmed.push(node);
   if(confirmed.length!==nodes.length)output.待核.push({编号:code,原因:'节点未见于当轮纲要'});
  }
  const time=get('time_anchor_ref'),clock=get('story_time');
  const actual=clock&&tables.M_WORLD_TIME?.[clock]?.values;
  const moment=actual?.owner_table===events&&actual.owner_row_uuid===id&&actual.owner_field==='story_time'&&visible('M_WORLD_TIME',clock)
   ?text(read('M_WORLD_TIME',clock,'original_text')):undefined;
  const anchor=time&&visible('T_SYS_TIME_ANCHORS',time)?text(read('T_SYS_TIME_ANCHORS',time,'time_original')):undefined;
  const fields=['year','month','day','hour','minute'];
  const parts=actual?.owner_table===events&&actual.owner_row_uuid===id&&actual.owner_field==='story_time'&&visible('M_WORLD_TIME',clock)
   ?fields.map(k=>[k,read('M_WORLD_TIME',clock,k)]).filter(([,v])=>Number.isSafeInteger(v)):[];
  output.事件.push({编号:code,轮:n,段:trace(p),发生时间:get('time_original_text')??moment??anchor??(parts.length?Object.fromEntries(parts):undefined),
   节点:confirmed.length?confirmed:undefined,节点来源轮:confirmed.length?at(pointer):undefined,
   经过:get('spine_digest'),结果:get('result'),...(image?{核心意象:image}:{}),未完:get('unfinished_followup'),阶段:get('lifecycle_status')});
 }
 return output;
}

// Counts only. No names, instance identifiers, input, proof text or timestamps.
export function storyIndexInspection(db){
 if(!db?.state?.tables)return {status:'unavailable'};
 try{
  const c=storyIndex(db);
  const stats={lines:kinds.reduce((n,k)=>n+c[k].length,0),events:c.事件.length,
   sideLines:c.支线.length,personalLines:c.个人线.length,eventImages:c.事件.filter(e=>e.核心意象).length,
   clues:c.伏笔池.length,motifs:c.意象池.length,retired:c.核销.length,
   pending:c.待核.length};
  return {status:Object.values(stats).some(Boolean)?'available':'empty',...stats,...(stats.pending?{code:pending}:{})};
 }catch{return {status:'error',code:'STORY_INDEX_INVALID'}}
}

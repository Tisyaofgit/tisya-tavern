// Templates belong to the editor. Only the transient source projection is
// expanded. In particular, evidence and serialized JSON/XML never enter here.
import {stableId,fail} from './common.mjs';
import {characterDossierId} from './character-identity.mjs';

const macro=/\x60[^\x60\n]*\x60|(?:[a-zA-Z][a-zA-Z\d+.-]*:\/\/|www\.)[^\s，。！？、《》]+|[\w.+-]+@[\w.-]+|\\(?:\{\{[^{}]+\}\}|\{user\}|user\b)|\{\{[^{}]+\}\}|\{user\}|\{[^{}\n]+\}|(?<![a-zA-Z\d_])user(?![a-zA-Z\d_])/gu;
const field=(row,k)=>!row?.states||['known','derived'].includes(row.states[k])?row?.values?.[k]:null;
const printable=v=>typeof v==='string'?v.replace(/[\p{Cc}\u2028\u2029]/gu,' ').trim():'';
export function storyMacros(state,scope={},binding){
 const tables=state?.tables??{},line=tables.T_PREF_WORLDLINE?.['worldline:current'];
 const wid=scope.worldId||state?.runtime?.scope?.world_ref;
 const current=wid&&tables.T_STATIC_WORLDS?.[wid];
 const world=printable(field(current,'name'));
 if(!current||state.runtime?.scope?.world_ref&&state.runtime.scope.world_ref!==wid)return {};
 const owner=binding===null?null:binding?.entityId??scope.ownerId??field(line,'user_ref');
 function name(id,expected){
  const entity=id&&tables.T_SYS_ENTITIES?.[id];
  if(!entity||field(entity,'world_ref')&&field(entity,'world_ref')!==wid)return '';
  const ref=field(entity,'origin_record_ref'),link=typeof ref==='string'&&tables.M_FIELD_REFERENCES?.[ref];
  let dossier=id;
  if(link&&field(link,'owner_table')==='T_SYS_ENTITIES'&&field(link,'owner_row_uuid')===id&&
     field(link,'owner_field')==='origin_record_ref'&&field(link,'target_table')==='T_CHAR_DOSSIER'){
   dossier=field(link,'target_row_uuid');
  }else if(expected||ref)dossier=characterDossierId(state,id);
  if(expected&&dossier!==expected)return '';
  const row=tables.T_CHAR_DOSSIER?.[dossier];
  if(field(row,'world_ref')&&field(row,'world_ref')!==wid)return '';
  const hidden=[row,entity].some(r=>r&&(r.values?.deleted===true||field(r,'record_status')==='废弃'||
   ['private','secret','hidden'].includes(field(r,'visibility'))||
   ['lock_level','default_disclosure'].some(k=>['D','E','Access D','Access E'].includes(field(r,k)))||
   Object.entries({scope_world_id:wid,scope_branch_id:state.runtime?.scope?.branch_ref,scope_session_id:state.runtime?.scope?.session_ref})
    .some(([k,v])=>field(r,k)&&field(r,k)!=='GLOBAL'&&field(r,k)!==v)));
  const display=printable(expected?field(row,'name'):field(entity,'instance_name')||field(entity,'name')||field(row,'name'));
  return hidden||display===field(row,'true_name')&&field(row,'true_name_lock')?'':display;
 }
 const actor=binding?.sourceMode==='prose'?printable(binding.name):name(owner,binding?.dossierId);
 return {actor,world,other:name(field(line,'interaction_target_ref'))};
}
export function macroText(value,names={},source=''){
 if(!value||!value.includes('{')&&!value.includes('user'))return value;
 const actor=names.actor||'主控';
 const map={'主控':actor,'故事主控':actor,user:actor,'互动对象':names.other||'互动对象','世界':names.world||'本世界','来源':source||'本组'};
 return value.replace(macro,m=>{
  if(m.startsWith('\\'))return m.slice(1);
  if(m==='user'||m==='{user}')return actor;
  const key=m.slice(2,-2);
  return m.startsWith('{{')&&Object.hasOwn(map,key)?map[key]:m;
 });
}
export function hasStoryMacro(s){
 const uses=value=>value&&/[{]|user/u.test(value);
 return [s.name,s.direction,s.identity,s.voice,s.style,s.focus].some(uses)||!!s.columns?.rows.some(t=>uses(t.name)||uses(t.text));
}
export function projectSource(source,names){
 const name=macroText(source.name,names),out={...source,name};
 for(const k of ['direction','identity','voice','style','focus'])if(source[k])out[k]=macroText(source[k],names,name);
 return out;
}
const invalid=()=>fail('EXTENSION_TOPICS_INVALID','请核对栏目名称和写法，份数与权重须为正整数，同一来源的栏目不能重名。');
const keys=(v,list)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>list.includes(k));
const amount=n=>Number.isSafeInteger(n)&&n>=0?n:invalid();
export function normalizeColumns(c){
 if(!keys(c,['mode','extra','free','rows'])||!['plus','fixed'].includes(c.mode)||typeof c.free!=='boolean'||!Array.isArray(c.rows))invalid();
 const seen=new Set();
 const rows=c.rows.map(t=>{
  if(!keys(t,['name','text','mode','n','share'])||!['pin','soft','off'].includes(t.mode)||
   !amount(t.n)||t.share!=null&&typeof t.share!=='boolean'||[t.name,t.text].some(v=>typeof v!=='string'||!v.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v)))invalid();
  const name=t.name.trim();if(seen.has(name))invalid();seen.add(name);
  return {name,text:t.text.trim(),mode:t.mode,n:t.n,...(t.share?{share:true}:{})};
 });
 return {mode:c.mode,extra:amount(c.extra),free:c.free,rows};
}
export function columnCounts(source){
 const base=source.posts??source.count??1,c=source.columns;
 let required=0,weighted=0;
 for(const t of c?.rows??[]){
  if(t.mode==='pin')required=amount(required+t.n);
  if(t.mode==='soft')weighted++;
 }
 const total=base===0?0:c?.mode==='plus'?amount(required+c.extra):amount(Math.max(base,required));
 return {required,weighted,total};
}
export function columnSeed(state,scope,session=''){
 const r=state?.runtime??{},s=r.scope??{};
 return [session,s.session_ref,s.branch_ref,scope?.worldId||s.world_ref,r.turn_order?.length??0,r.turn_order?.at(-1)].map(x=>x??null);
}
// Bound materialization by the size of the message, never by a business
// limit on saved counts. A user can reduce a batch before any connection runs.
export function checkCapacity(count,space,unit){
 const available=Math.floor(space/unit);
 if(count>available)fail('EXTENSION_BATCH_CAPACITY','本轮 '+count+' 项超过消息容量，至少需另排 '+(count-available)+' 项。请分次生成。');
}
export function columnPlan(source,names,seed,{limit=Infinity,space=2000000}={}){
 const c=source.columns,{total,required,weighted}=columnCounts(source);
 if(!total||!c||!required&&!weighted)return;
 const size=Math.min(total,limit);
 checkCapacity(size,space,3);
 const name=source.name??'',out=[],pool=[];
 let remaining=space;
 const add=(row,n)=>{
  const cost=JSON.stringify(row).length+1;
  checkCapacity(n,remaining,cost);
  remaining-=cost*n;
  for(let i=0;i<n;i++)out.push(row);
 };
 for(const t of c.rows){
  if(t.mode==='off')continue;
  const row=[macroText(t.name,names,name),macroText(t.text,names,name)];
  if(t.mode==='pin')add(row,Math.min(t.n,size-out.length));
  else pool.push({row,n:t.n});
  if(out.length===size)return out;
 }
 if(!pool.length){add([],size-out.length);return out}
 if(c.free)pool.push({row:[],n:1});
 // Weighted sampling without replacement, with a new bag on exhaustion.
 let state=parseInt(stableId([seed,source.view==='theater'?name:source.id??name,c]).slice(0,8),16);
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296};
 while(out.length<size){
  const bag=pool.map(t=>({rank:-Math.log(random())/t.n,row:t.row})).sort((a,b)=>a.rank-b.rank);
  for(const {row} of bag){add(row,1);if(out.length===size)break}
 }
 return out;
}
export const columnRules='只在本组内按栏目顺序写，每项占一帖或一条，空项随兴。论坛标题以【栏目名】开头，回帖可质疑、接梗或补证。弹幕贴住当下，不打印栏目名。栏目只定写法，推测和二创不当事实。';
export const batchColumnRules='编号区间按栏目顺序逐号对应，每号各交一个 item，逐项遵守原权限。论坛用【栏目名】起题，弹幕和小剧场直接写内容。空栏目随兴。栏目只定写法，推测和二创不当事实。';

// Selection, permissions and receipts stay source-based. Number intervals
// exist only in the request, never as extra phone apps or selectable sources.
export function topicBatch(targets,render=true){
 let start=1;
 const units={forum:'每号一帖',danmaku:'每号一条',theater:'每号一幕'};
 return targets.map(target=>{
  const setup=target.schedule,number=setup?.total??1;
  const end=amount(start-1+number);
  // The two phone parsers accept at most 64,000 characters per envelope.
  if(render)checkCapacity(end,64000,'<item n="1">字</item>'.length);
  const group={target,start,end,number:number===1?start:start+'–'+end};
  if(setup&&render){
   const rows=columnPlan(setup.source,setup.names,setup.seed,{space:64000});
   if(rows||number>1){
    group.unit=units[target.kind];group.columns=rows??Array.from({length:number},()=>[]);
   }
  }
  start=end+1;
  return group;
 });
}
export function batchRoster(targets){
 const groups=topicBatch(targets);
 const 清单=groups.map(({target:{label,style,evidence,access},number,unit,columns})=>({
  编号:number,项目:label,...(style?{风格:style}:{}),依据:evidence,...(access?{access}:{}),...(columns?{单位:unit,栏目:columns}:{})
 }));
 return {清单,...(groups.some(g=>g.columns)?{栏目写法:batchColumnRules}:{})};
}

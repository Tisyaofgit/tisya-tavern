import {settledSource,verifiedBody} from './narrative-evidence.mjs';
import {fail,stableId} from './common.mjs';
import {EXTENSION_PREFERENCE_TABLE,EXTENSION_VIEWS} from '../extension-preferences.mjs';
import {readPhoneTurn} from './phone-sheet.mjs';

export const destinations={phone:'手机资讯',forum:'论坛',danmaku:'弹幕',theater:'小剧场',news:'新闻',messages:'消息',notice:'公告',rumor:'传闻',settlement:'结算'};
export function defaults(){
 return {views:{phone:'off',...Object.fromEntries(EXTENSION_VIEWS.map(v=>[v,'main']))},
  every:0,planEvery:0,planner:null,intent:'',includeTasks:false,guide:false,design:false,sharePreferences:false};
}
const invalid=()=>fail('PHONE_BATCH_INVALID','请检查更新频率、所选连接与更新去向。');
export function validateOptions(input,routes){
 const config=defaults();
 for(const key of Object.keys(config.views)){
  const dest=input.views?.[key];
  if(!['main','aux','off'].includes(dest))invalid();
  config.views[key]=dest;
 }
 for(const k of ['every','planEvery']){
  if(!Number.isInteger(input[k])||input[k]<0||input[k]>999)invalid();
  config[k]=input[k];
 }
 if(input.planner){
  const {connection,model}=input.planner;
  if(!routes.some(r=>r.id===connection)||typeof model!=='string'||model.length>160)invalid();
  config.planner={connection,model:model.trim()};
 }
 if(config.planEvery&&!config.planner)invalid();
 if(typeof input.intent!=='string'||input.intent.length>2000)invalid();
 return {...config,intent:input.intent.trim(),includeTasks:input.includeTasks===true,guide:input.guide===true,design:input.design===true,
  sharePreferences:input.design===true&&!!config.planner&&input.sharePreferences===true};
}
// Filter only the transient prompt input. Saved source plans and the historical
// display projection retain their original owners and access checks.
export function mainProjection(db,views){
 const prefs=db?.state?.tables?.[EXTENSION_PREFERENCE_TABLE];
 if(!prefs||!views)return db;
 const entries=Object.entries(prefs).filter(([,row])=>{
  const key=row.values?.view_id;
  return (views[key==='message'?'messages':key]??'main')==='main';
 });
 if(entries.length===Object.keys(prefs).length)return db;
 return {...db,state:{...db.state,tables:{...db.state.tables,[EXTENSION_PREFERENCE_TABLE]:Object.fromEntries(entries)}}};
}
export function anchor(db){
 const r=db.state.runtime??{},order=r.turn_order??[],key=order.at(-1),src=r.sources?.[key];
 return {count:order.length,branch:r.scope?.branch_ref??src?.branch??'',source:key??'',hash:src?.host_message_sha256??src?.reply_sha256??src?.body_sha256??''};
}
export function belongs(db,at){
 if(!at)return false;
 const r=db.state.runtime??{},source=r.sources?.[at.source];
 return at.branch===anchor(db).branch&&(!at.count||!!source&&r.turn_order?.[at.count-1]===at.source&&
  (source.host_message_sha256??source.reply_sha256??source.body_sha256)===at.hash);
}
export function due(at,base,period,last){
 return period>0&&at.count>base&&(at.count-base)%period===0&&at.source&&last!==at.source;
}
export function scene(db,worldId){
 const rt=db.state.runtime??{},out=[],branch=anchor(db).branch;
 for(const key of (rt.turn_order??[]).slice(-4)){
  const s=settledSource(rt,key,branch,worldId);
  if(!verifiedBody(s))continue;
  out.push(s.body_raw.slice(-1200));
 }
 return out;
}
export function activity(db,worldId,owner){
 if(!worldId)return [];
 const tables=db.state.tables,runtime=db.state.runtime??{},rows=[];
 for(const row of Object.values(tables.T_DYN_ACTIVITIES_LIFELINES??{})){
  const v=row.values,person=tables.T_SYS_ENTITIES?.[v?.subject_ref];
  if(!row.metadata?.offstage_slot_task||!person||v.subject_ref===owner||v.status!=='等待')continue;
  if((v.world_ref??person.values?.world_ref??runtime.scope?.world_ref)!==worldId||
     (v.branch_ref??runtime.scope?.branch_ref)!==runtime.scope?.branch_ref)continue;
  const field=(r,k)=>(!r.states?.[k]||['known','derived'].includes(r.states[k]))&&typeof r.values?.[k]==='string'?r.values[k].slice(0,240):'';
  rows.push({人物:field(person,'name'),目标:field(row,'goal'),行动:field(row,'action'),下一步:field(row,'next_step')});
  if(rows.length===12)break;
 }
 return rows;
}
const badPlan=(reason='规划格式不完整')=>fail('PHONE_PLAN_INVALID',reason+'，上一版和正文都已保留。');
export function parsePlan(raw){
 if(typeof raw!=='string'||raw.length>48000)badPlan();
 const m=raw.match(/^\s*<reply>\s*<plan>\s*([^<>]+)\s*<\/plan>\s*<\/reply>\s*$/u);
 if(!m)badPlan();
 let plan;try{plan=JSON.parse(m[1])}catch{badPlan()}
 const string=s=>{if(typeof s!=='string'||s.length>1800||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))badPlan();return s.trim()};
 const list=(a,n,fn)=>{if(!Array.isArray(a)||a.length>n)badPlan();return a.map(fn)};
 const obj=(o,fields)=>{
  if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!fields.includes(k)))badPlan();
  return Object.fromEntries(fields.map(k=>[k,k==='分拍'?list(o[k],12,string):string(o[k])]));
 };
 const fields=['主线','章节','伏笔','人物','局势','引导'];
 if(!plan||typeof plan!=='object'||Array.isArray(plan)||Object.keys(plan).some(k=>!fields.includes(k)))badPlan();
 const missing=fields.filter(k=>!Object.hasOwn(plan,k));
 if(missing.length)badPlan('规划缺少'+missing.join('、'));
 const result={主线:string(plan.主线),章节:list(plan.章节,12,c=>obj(c,['章名','目标','分拍','高潮','转向'])),
  伏笔:list(plan.伏笔,24,f=>obj(f,['埋设','回收'])),人物:list(plan.人物,16,p=>obj(p,['姓名','现状','行动','成长','高光','交集'])),
  局势:string(plan.局势),引导:string(plan.引导)};
 if(!result.主线||!result.章节.length||!result.章节.every(c=>c.章名&&c.分拍.some(Boolean)))badPlan();
 return result;
}

const malformed=()=>fail('PHONE_BATCH_REPLY','合批结果未通过核对，待回消息和正文已保留。');
export function readHandset(raw,{recipient,targets,privateTexts},inline=false){
 if(typeof raw!=='string'||raw.length>64000)malformed();
 const part=inline?raw:raw.match(/^\s*<reply>\s*([\s\S]*?)\s*<\/reply>\s*$/u)?.[1];
 if(!recipient&&/^<handset\s*\/>$/u.test(part))return {};
 const match=part?.match(/^<handset>\s*(?:<sms>([^<>]+)<\/sms>\s*)?(?:<memo>([^<>]+)<\/memo>\s*)?((?:<item\s+n="[1-9]\d{0,3}">[^<>]+<\/item>\s*)*)<\/handset>$/u);
 if(!match||!!recipient!==!!match[1]||!recipient&&match[2])malformed();
 const body=match[1]??'未附带短信',archive=match[2]?'<archive>'+match[2]+'</archive>':'<archive/>';
 const parsed=readPhoneTurn('<reply><extra><sms>'+body+'</sms>'+match[3]+'</extra>'+archive+'</reply>',{recipient,targets,privateTexts});
 if(!recipient){delete parsed.text;if(parsed.itemsInvalid&&!parsed.items?.length)malformed()}
 return parsed;
}
export function inlineHandset(extra){
 const all=[...String(extra??'').matchAll(/<handset(?:\s*\/>|>[\s\S]*?<\/handset>)/gu)];
 if(all.length!==1)malformed();
 return all[0][0];
}
export const companionKey=scope=>stableId(['phone-desk',scope.key,scope.selection]);
export function companionRecord(db,scope){
 const area=companionKey(scope),r=db?.state?.tables?.X_PHONE_DESK?.[stableId([area,'companion','schedule'])]?.values;
 return r?.scope===area&&r.kind==='companion'?r.value:null;
}

import {sha256} from './common.mjs';
import {matrixFieldVisible,matrixRecordVisible} from './prompt-boundary.mjs';

const intervals={fast:1,normal:3,slow:6};
const score=(seed,domain)=>Number.parseInt(sha256(JSON.stringify([seed,domain])).slice(0,8),16)/0x100000000;
const allows=(seed,domain,percent)=>Number.isInteger(percent)&&percent>0&&percent<=100&&score(seed,domain)*100<percent;
const pick=(rows,seed,domain)=>rows.length?rows[Math.floor(score(seed,domain)*rows.length)]:null;
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;

export function journeyMailTurn(chat,type,contextKey,worldId,branchId){
 if(!['normal','regenerate','swipe'].includes(type)||!contextKey||!worldId)return null;
 const index=chat.findLastIndex(row=>row?.is_user&&!row.is_system);
 const uid=chat[index]?.extra?.tisya_engine?.uid;
 if(!uid || (type==='normal'&&chat.slice(index+1).some(row=>row&&!row.is_user&&!row.is_system&&row.mes)))return null;
 return {floor:index+1,history:chat.slice(0,index+1),seed:[contextKey,worldId,branchId,uid]};
}
export const journeyLetterRoll=(turn,chance)=>turn!=null&&allows(turn.seed,'letter',chance);

function correspondence(view,person,recipient,turn){
 const received=view.inbox.filter(m=>m.who===person.id&&(m.recipientId??view.traveler.id)===recipient.id&&m.day<turn.floor);
 const sent=(recipient.id===view.traveler.id?view.outbox:[]).filter(m=>m.who===person.id&&(m.atFloor??0)<turn.floor);
 const answered=new Set(received.map(m=>m.reply).filter(Boolean));
 const pending=sent.filter(m=>!answered.has(m.id)).sort((a,b)=>b.sequence-a.sequence)[0];
 const last=Math.max(0,...received.map(m=>m.day),pending?.atFloor??0);
 const elapsed=turn.history.slice(last).filter(row=>row?.is_user&&!row.is_system).length;
 if(last&&elapsed<(intervals[view.prefs.speed]??intervals.normal))return null;
 return {person,pending,received,sent,recipient};
}
function excerpt(value){
 const sentences=String(value??'').trim().split(/(?<=[。！？.!?])\s*|\n+/u).filter(Boolean);
 if(!sentences.length)return '';
 const body=sentences.length>2?sentences[0]+' … '+sentences.at(-1):sentences.join('');
 const chars=[...body];return chars.length>140?chars.slice(0,80).join('')+'…'+chars.slice(-50).join(''):body;
}
function summary(thread){
 if(!thread.sent.length)return [];
 // Anonymous and signed correspondence with the same recipient have distinct audiences.
 const anon=!!thread.pending?.anonymous, sent=thread.sent.filter(m=>!!m.anonymous===anon);
 if(!sent.length)return [];
 const anonymousIds=new Set(thread.sent.filter(m=>m.anonymous).map(m=>m.id));
 const received=thread.received.filter(m=>anon?anonymousIds.has(m.reply):!anonymousIds.has(m.reply));
 const entries=[...received.map(m=>({floor:m.day,author:thread.person.name,title:m.title,text:m.text})),
  ...sent.map(m=>({floor:m.atFloor??0,author:anon?'佚名笔友':'收件人',title:m.title,text:m.text}))];
 return entries.sort((a,b)=>a.floor-b.floor).slice(-6).map(m=>[m.author,excerpt(m.title),excerpt(m.text)]);
}
function publicRows(state,table,scope,select){
 const meta=new Map(Object.values(state.tables?.X_RECORD_META??{}).map(({values:v})=>[v.table_id+'#'+v.record_id,v]));
 return Object.entries(state.tables?.[table]??{}).flatMap(([id,row])=>{
  if(!matrixRecordVisible(state,table,id,scope,meta))return [];
  const get=key=>{
   const field=state.schema?.[table]?.fields?.find(f=>f.key===key);
   return field&&['known','derived'].includes(row.states?.[key])&&matrixFieldVisible(field,row,scope,table,state,id)?row.values[key]:undefined;
  };
  const entry=select(id,get);return entry?[entry]:[];
 }).sort(order);
}
export function journeyMailPlan(view,turn,state){
 const {prefs,traveler}=view;
 if(prefs.enabled===false||!traveler?.id||!journeyLetterRoll(turn,prefs.letterChance))return null;
 const scope={...state.runtime?.scope,audience:'player',subject_ref:traveler.id};
 const people=[traveler,...view.contacts];
 const recipient=prefs.recipientId?people.find(p=>p.id===prefs.recipientId):traveler;
 if(!recipient)return null;
 const eligible=c=>prefs.range==='all'||(prefs.range==='followed'?c.followed:c.met);
 const candidates=prefs.senderId?people.filter(p=>p.id===prefs.senderId):view.contacts.filter(eligible);
 const threads=(prefs.mode==='pen'||prefs.personal?candidates:[]).filter(p=>p.id!==recipient.id).slice().sort(order)
  .map(person=>correspondence(view,person,recipient,turn)).filter(Boolean);
 const pending=threads.filter(t=>t.pending).sort((a,b)=>a.pending.sequence-b.pending.sequence);
 const choices=threads.map(thread=>({kind:'personal',thread}));
 if(prefs.mode!=='pen'&&(prefs.notice||prefs.work)){
  const offices=publicRows(state,'T_SYS_ENTITIES',scope,(id,get)=>['organization','institution'].includes(get('kind'))&&get('name')?{id,name:get('name')}:null);
  for(const office of offices){
   if((prefs.senderId&&prefs.senderId!==office.id)||recipient.id===office.id)continue;
   const thread=correspondence(view,office,recipient,turn);
   if(thread)for(const kind of ['notice','work'])if(prefs[kind])choices.push({kind,thread});
  }
 }
 const source=pending.length?{kind:'personal',thread:pending[0]}:pick(choices,turn.seed,'sender');
 if(!source)return null;
 const {thread,kind}=source;
 let gift=null;
 if(kind==='personal'&&prefs.mode!=='pen'&&allows(turn.seed,'gift',prefs.giftChance)){
  const items=publicRows(state,'T_STATIC_ITEMS_SKILLS',scope,(id,get)=>{
   const name=get('name'),category=get('category'),bound=get('bound_owner_ref');
   if(!name||get('tradeable')!==true||bound||!category||/技能|功法|本领|skill|ability/i.test(category))return null;
   return {id,name};
  });
  gift=pick(items,turn.seed,'parcel')??{id:'',name:''};
 }
 return {kind,sender:thread.person,recipient,pending:thread.pending??null,summary:summary(thread),gift};
}

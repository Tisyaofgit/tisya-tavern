import {privateCapture} from '../config/private-response.js';
import {safeMainResponse} from '../config/main-response.js';
import {prepareSections,safeSectionDelivery} from './section-delivery.mjs';
import {clone,fail} from './common.mjs';

const OBSERVATION_KIND='tisya-matrix-main';
const SENSITIVE=/^(?:authorization|api[-_]?key|access[-_]?token|refresh[-_]?token|secret(?:[-_]?id)?|password|proxy_password|credentials?)$/i;

// Request diagnostics stay in memory and contain no connection credential values.
// The payload's messages, tools and generation parameters remain complete.
export function sanitizeContextValue(value){
 if(Array.isArray(value))return value.map(sanitizeContextValue);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,SENSITIVE.test(key)?'[已隐藏敏感字段]':sanitizeContextValue(item)]));
 return value;
}

function parametersOf(payload){
 return sanitizeContextValue(Object.fromEntries(Object.entries(payload).filter(([key])=>!['messages','tools'].includes(key))));
}

export function createMatrixContextRecorder({getKey,getScope=()=>null,transport=null,now=()=>new Date()}={}){
 const snapshots=[],responses=new WeakMap();
 let epoch=0;
 // Chat names can recur in another profile or a new story. Keep that
 // distinction private and out of both context exports and diagnostics.
 const scopes=new WeakMap();
 const current=()=>{
  const key=getKey(),scope=getScope();
  return snapshots.filter(row=>row.session===key&&scopes.get(row)===scope);
 };
 function capture(payload,session=getKey(),{sections=false,compatible=true,bindMessages=null}={}){
 if(!Array.isArray(payload?.messages))fail('CONTEXT_RECORD_MESSAGES','上下文记录缺少完整消息列表');
 const at=now().toISOString(),expectedMessages=clone(payload.messages),expectedTools=clone(payload.tools??[]),snapshot={
  at,session,world:session,task:'main',contextOwner:'matrix',observedOnly:true,
  dispatch:{stage:'assembled',at,observation:'pending'},
  messages:sanitizeContextValue(expectedMessages),tools:sanitizeContextValue(expectedTools),
  parameters:parametersOf(payload),
 };
 const ticket=++epoch,wire=privateCapture();
 scopes.set(snapshot,getScope());
 const belongs=()=>snapshot.session===getKey()&&scopes.get(snapshot)===getScope();
 const isCurrent=()=>ticket===epoch&&belongs();
 const delivery=snapshot.delivery=safeSectionDelivery(!sections?{status:'empty',code:'OFF'}:
  compatible?{status:'collecting',code:'PENDING'}:{status:'unavailable',code:'INCOMPATIBLE'});
 snapshot.requestNumber=ticket;
 responses.set(snapshot,wire);
 // Reuse the private, immutable-by-ownership copy for a host retry. Never
 // expose the original messages through the (sanitized) inspection snapshot.
 const matchesMessages=messages=>belongs()&&JSON.stringify(messages??[])===JSON.stringify(expectedMessages);
 bindMessages?.(matchesMessages);
 const observed=transport?.observeRequest?.(payload,{kind:OBSERVATION_KIND,capture:wire,
 adapt:sections&&compatible?body=>prepareSections(body,delivery,isCurrent):null,
 match:body=>matchesMessages(body.messages)
  &&JSON.stringify(body.tools??[])===JSON.stringify(expectedTools),
 onResponse:receipt=>{
  if(!isCurrent())return;
  snapshot.response=safeMainResponse(receipt);
  if(delivery.status==='collecting')Object.assign(delivery,{status:'error',code:receipt.code==='CANCELLED'?'CANCELLED':'NETWORK'});
 },
 notify:update=>{
  if(!snapshots.includes(snapshot)||!belongs())return;
  snapshot.dispatch={stage:update.stage,at:update.at,observation:'read-back'};
  snapshot.messages=sanitizeContextValue(clone(update.messages??[]));
  snapshot.tools=sanitizeContextValue(clone(update.tools??[]));
  if(update.parameters)snapshot.parameters=sanitizeContextValue(clone(update.parameters));
  snapshot.hostFetch={messageCount:snapshot.messages.length,toolCount:snapshot.tools.length};
 },});
 if(observed!==true){
  snapshot.dispatch.observation='unavailable';
  if(sections)Object.assign(delivery,{status:'unavailable',code:'UNAVAILABLE'});
 }
 snapshots.push(snapshot);
 const same=current();if(same.length>10)snapshots.splice(snapshots.indexOf(same[0]),1);
 return snapshot;
 }
 return {
  capture,
  response:saved=>{
   const snapshot=current().at(-1);
   if(saved&&snapshot?.response)snapshot.response=safeMainResponse({...snapshot.response,
    forms:saved.forms,savedChars:saved.chars,savedStartsReply:saved.startsReply,savedEndsReply:saved.endsReply,
    recovery:saved.recovery,readableBody:saved.readableBody,fragment:saved.fragment});
   return safeMainResponse(snapshot?.response);
  },
  privateResponse:requestNumber=>{
   const snapshot=current().find(s=>s.requestNumber===requestNumber);
   return snapshot?responses.get(snapshot)?.read()??null:null;
  },
  deliveryStatus:()=>{
   const d=current().at(-1)?.delivery;
   if(d?.status==='collecting'&&now()-Date.parse(current().at(-1).at)>600000)return safeSectionDelivery({...d,status:'timeout',code:'TIMEOUT'});
   return safeSectionDelivery(d??{status:'empty',code:'OFF'});
  },
  captureStatus:()=>responses.get(current().at(-1))?.info()??null,
  preview:()=>clone(current().at(-1)??null),
  snapshots:()=>clone(current()),
  invalidate:()=>{
   for(const s of snapshots)if(s.requestNumber===epoch&&s.delivery.status==='collecting')Object.assign(s.delivery,{status:'error',code:'CANCELLED'});
   epoch++;transport?.invalidate?.(OBSERVATION_KIND);
  },
 };
}

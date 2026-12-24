import {clone,createSha256,sha256,fail} from './common.mjs';
import {replyEnding} from './tags.mjs';
import {envelope} from './reply.mjs';
import {xmlTokens} from '../reader-core.js';

// Canonical keys are already in stable() order. Hash the same JSON bytes as
// digest(messages.map(...)), while retaining each completed SHA-256 prefix.
const contextMessage=m=>JSON.stringify({role:m.role,text:m.text??'',uid:m.uid});
export function enableTurnReview(bundle){
 if(bundle.turn_review)return bundle;
 const legacy=Object.values(bundle.state.runtime?.sources??{}).map(s=>({uid:s.entry_id,sourceHash:s.host_message_sha256??s.reply_sha256,reply:s.reply_raw}));
 return {...bundle,turn_review:{version:1,decisions:[],legacy}};
}
export function reviewProjection(bundle,messages){
 if(!bundle.turn_review)return {messages:clone(messages),reviews:[]};
 const projected=[],reviews=[],baseline=new Set((bundle.journal?.baseline_messages??[]).map(m=>m.uid)),prefix=createSha256().update('['),decisionIndex=new Map(),legacyIndex=new Map();
 // A chat imported as a baseline has no reviewable reply yet. No
 // consumer can use a prefix hash until a new assistant message exists.
 if(!messages.some(m=>(m.role==='assistant'||m.role==='assistant_pending')&&!baseline.has(m.uid)))
  return {messages:clone(messages),reviews:[]};
 for(const decision of bundle.turn_review.decisions??[])if(decision.active!==false){const rows=decisionIndex.get(decision.uid)??[];rows.push(decision);decisionIndex.set(decision.uid,rows);}
 for(const decision of bundle.turn_review.legacy??[]){const rows=legacyIndex.get(decision.uid)??[];rows.push(decision);legacyIndex.set(decision.uid,rows);}
 for(const [index,m]of messages.entries()){
  if(!['assistant','assistant_pending'].includes(m.role)||baseline.has(m.uid)){projected.push(clone(m));prefix.update((index?',':'')+contextMessage(projected.at(-1)));continue;}
  // Empty projected history is exactly digest([]). Later hashes reuse the
  // canonical prefix and only consume the newly projected message.
  const contextHash=prefix.digest(']'),sourceHash=sha256(m.text??''),decisions=(decisionIndex.get(m.uid)??[]).filter(d=>d.contextHash===contextHash);
  const exact=decisions.findLast(d=>d.sourceHash===sourceHash||sha256(d.reply)===sourceHash),prior=exact??decisions.at(-1);
  const legacy=(legacyIndex.get(m.uid)??[]).find(d=>d.sourceHash===sourceHash||sha256(d.reply)===sourceHash);
  if(prior)projected.push({uid:m.uid,role:'assistant',text:prior.reply,review_confirmed:prior.archive_pending!==true,...(prior.journeyMail?{journeyMail:prior.journeyMail}:{})});
  else if(legacy)projected.push({...clone(m),role:'assistant'});
  else projected.push({...clone(m),role:'assistant_pending'});
  prefix.update((index?',':'')+contextMessage(projected.at(-1)));
  reviews.push({uid:m.uid,index,sourceHash,contextHash,status:exact?.archive_pending===true?'pending':exact||legacy?'confirmed':'pending',previousConfirmed:!!prior&&!exact&&!prior.archive_pending,archivePending:exact?.archive_pending===true,decision:exact??null});
 }
 return {messages:projected,reviews};
}
export function reviewBlocks(raw,updates={}){
 const {canonical,blocks}=envelope(raw),ranges=[],stack=[],taskLiterals=[];let start;
 if(!Object.keys(updates).length)return {reply:canonical,cells:blocks.cells??'',archive:blocks.archive??'',body:blocks.body};
 for(const token of xmlTokens(canonical,{literalAmpersands:true,rawVarsJSON:true})){
  // Match the envelope boundary exactly: task prose never opens a protocol
  // block, including an unclosed <body > or closing-only cells/archive example.
  if(stack.at(-1)==='task'){
   if(token.kind==='open'){if(!token.selfClose)taskLiterals.push(token.name);continue;}
   if(token.kind==='close'&&taskLiterals.at(-1)===token.name){taskLiterals.pop();continue;}
   if(token.kind==='close'&&token.name!=='task')continue;
  }
  if(token.kind==='open'){
   if(stack.length===1&&['cells','archive'].includes(token.name)){
    start={key:token.name,start:token.start};if(token.selfClose){ranges.push({...start,end:token.end});start=null;}
   }
   if(!token.selfClose)stack.push(token.name);
  }else if(token.kind==='close'){
   if(stack.length===2&&start?.key===token.name){ranges.push({...start,end:token.end});start=null;}stack.pop();if(token.name==='task')taskLiterals.length=0;
  }
 }
 let text=canonical;
 for(const key of Object.keys(updates))if(!['cells','archive'].includes(key)||typeof updates[key]!=='string')fail('REVIEW_EDIT','每轮确认仅编辑 cells 与归档内容');
 for(const part of ranges.sort((a,b)=>b.start-a.start))if(Object.hasOwn(updates,part.key)){
  text=text.slice(0,part.start)+'<'+part.key+'>'+updates[part.key]+'</'+part.key+'>'+text.slice(part.end);
 }
 for(const key of ['cells','archive'])if(Object.hasOwn(updates,key)&&!ranges.some(r=>r.key===key)){
  const end=replyEnding(text);if(!end)fail('REVIEW_EDIT','回复结尾无效');
  text=text.slice(0,end.index)+'<'+key+'>'+updates[key]+'</'+key+'>'+end[0];
 }
 const after=envelope(text).blocks;for(const key of Object.keys(blocks))if(!['cells','archive'].includes(key)&&after[key]!==blocks[key])fail('REVIEW_EDIT','本轮正文在编辑表单时发生变化');
 return {reply:text,cells:after.cells??'',archive:after.archive??'',body:after.body};
}
export function addTurnDecision(bundle,messages,{uid,sourceHash,contextHash,cells,archive,responses={}}){
 const review=reviewProjection(bundle,messages).reviews.find(r=>r.uid===uid),message=messages.find(m=>m.uid===uid);
 if(!review||review.sourceHash!==sourceHash||review.contextHash!==contextHash)fail('REVIEW_STALE','本轮正文或前序存档已变化，请重新打开确认窗');
 if(review.status==='confirmed')fail('REVIEW_CONFIRMED','本轮已经确认');
 // Only the decision list changes here. Reconciliation takes ownership of
 // fresh state, journal and metadata copies before applying any changes.
 const edited=reviewBlocks(message.text,{cells,archive}),next={...bundle,turn_review:{...bundle.turn_review,decisions:[...bundle.turn_review.decisions]}};
 const decision={uid,sourceHash,contextHash,reply:edited.reply,responses:clone(responses),confirmedAt:new Date().toISOString()};
 next.turn_review.decisions.push(decision);return {bundle:next,decision};
}

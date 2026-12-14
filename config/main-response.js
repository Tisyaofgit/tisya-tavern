// Read-only probe of the *host* response to a matched Matrix request.
// Inspect bytes as the host consumes them, without cloning/teeing a stream,
// delaying a frame to its successor, or changing the bytes sent to the host.
import {createThoughtEvidence,safeThoughtEvidence} from '../engine/thought-evidence.mjs';
import {createSseParser} from '../vendor/vertex-transport/wire.mjs';

const finishes=new Set(['STOP','MAX_TOKENS','SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII','OTHER','MALFORMED_FUNCTION_CALL','TOOL_CALLS','UNKNOWN']);
const codes=new Set(['OK','HTTP_ERROR','NETWORK_ERROR','CANCELLED','READ_ERROR','UNREADABLE','BLOCKED','LIMIT','EMPTY','THOUGHT_ONLY','NO_FINISH','MISSING_HEAD','MISSING_END','MISSING_ROOT','OTHER_FINISH','TOOL']);
const recoveries=new Set(['EMPTY','BODY_JOINED','BODY_UNTRIMMED','BODY_CLOSED','HEAD_UNVERIFIED','TAIL_UNVERIFIED']);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
// Count heading shapes only, not names, values or references in other fields.
export function formHeadingCounts(raw){
 const forms={newGroups:0,recordCodes:0,otherHeadings:0};
 for(const block of raw.matchAll(/<(cells|archive|proposals)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
  for(const [,heading] of block[2].matchAll(/^[ \t]*【([^】\r\n]+)】[ \t]*(?:[|｜][^\r\n]*)?$/gm)){
   if(/^[a-z]+$/i.test(heading))forms.newGroups++;
   else if(/^[a-z]+\d+$/i.test(heading))forms.recordCodes++;
   else forms.otherHeadings++;
  }
 }
 return forms;
}
function safeFragment(row){
 if(!row||!['OPEN_BODY','HEAD_FRAGMENT'].includes(row.code))return null;
 const first=count(row.first),size=count(row.count);
 if(!first||size<2||!Number.isSafeInteger(first+size-1)||(row.code==='OPEN_BODY')!==(first===1))return null;
 return {code:row.code,first,count:size};
}
export function safeMainResponse(row){
 if(!row)return null;
 return {
  code:codes.has(row.code)?row.code:'UNREADABLE',finish:finishes.has(row.finish)?row.finish:null,
  http:count(row.http),frames:count(row.frames),done:row.done===true,blocked:row.blocked===true,
  headersMs:count(row.headersMs),firstVisibleMs:count(row.firstVisibleMs),elapsedMs:count(row.elapsedMs),
  toolParts:count(row.toolParts),
  forms:row.forms?{newGroups:count(row.forms.newGroups),recordCodes:count(row.forms.recordCodes),otherHeadings:count(row.forms.otherHeadings)}:null,
  visibleChars:count(row.visibleChars),thoughtChars:count(row.thoughtChars),
  thoughtEvidence:safeThoughtEvidence(row.thoughtEvidence),startsSecond:row.startsSecond===true,
  startsReply:row.startsReply===true,startsLater:row.startsLater===true,endsReply:row.endsReply===true,
  savedChars:count(row.savedChars),savedStartsReply:row.savedStartsReply===true,savedEndsReply:row.savedEndsReply===true,
  fragment:safeFragment(row.fragment),
  recovery:recoveries.has(row.recovery)?row.recovery:null,readableBody:typeof row.readableBody==='boolean'?row.readableBody:null,
  inputTokens:count(row.inputTokens),outputTokens:count(row.outputTokens),thoughtTokens:count(row.thoughtTokens),
 };
}

function probe(http,elapsed){
 const evidence=createThoughtEvidence();
 const row={http,frames:0,visibleChars:0,thoughtChars:0,toolParts:0};
 let head='',tail='',bad=false,tool=false;
 function text(value,thought){
  if(thought){evidence.push(value);return;}
  if(typeof value!=='string')return;
  if(value.trim()){
   row.firstVisibleMs??=elapsed();
   evidence.visible();
  }
  row.visibleChars+=value.length;
  if(head.length<64)head=(head+value).trimStart().slice(0,64);
  tail=(tail+value).trimEnd().slice(-64);
 }
 function packet(p){
  if(!p||typeof p!=='object'){bad=true;return;}
  if(Array.isArray(p)){for(const item of p)packet(item);return;}
  row.frames++;
  if(p.error)bad=true;
  if(p.promptFeedback?.blockReason)row.blocked=true;
  const u=p.usageMetadata??p.usage;
  if(u){
   row.inputTokens=count(u.promptTokenCount??u.prompt_tokens)??row.inputTokens;
   row.outputTokens=count(u.candidatesTokenCount??u.completion_tokens)??row.outputTokens;
   row.thoughtTokens=count(u.thoughtsTokenCount??u.completion_tokens_details?.reasoning_tokens)??row.thoughtTokens;
  }
  const choice=(p.candidates??p.choices)?.find(c=>(c?.index??0)===0);
  if(!choice)return;
  const finish=choice.finishReason??choice.finish_reason;
  if(typeof finish==='string'&&finish){
   const name=finish==='length'?'MAX_TOKENS':finish==='content_filter'?'SAFETY':finish.toUpperCase();
   row.finish=finishes.has(name)?name:'UNKNOWN';
   if(['SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII'].includes(row.finish))row.blocked=true;
  }
  if(Array.isArray(choice.content?.parts)){
   for(const part of choice.content.parts){
    if(part.functionCall||part.functionResponse)row.toolParts++;
    if(part.functionCall||part.functionResponse||part.inlineData)tool=true;
    text(part.text,!!part.thought);
   }
  }else{
   const message=choice.delta??choice.message;
   if(Array.isArray(message?.tool_calls)&&message.tool_calls.length){tool=true;row.toolParts+=message.tool_calls.length;}
   if(message?.function_call){tool=true;row.toolParts++;}
   text(message?.content,false);
   const summary=message?.reasoning_content??message?.reasoning;
   if(summary!=null)text(summary,true);
  }
 }
 return {
  parse(data){
   if(!data?.trim())return;
   if(data.trim()==='[DONE]'){row.done=true;return;}
   try{packet(JSON.parse(data));}catch{bad=true;}
  },
  done:()=>row.done===true,
  result(error){
   row.thoughtEvidence=evidence.result();
   row.thoughtChars=row.thoughtEvidence.chars;
   row.startsSecond=/^2(?=[ \t]|【)/.test(head);
   row.startsReply=/^<reply(?:\s|>)/.test(head);
   row.startsLater=/^(?:[2-9]|[1-9]\d+)(?=[ \t]|【)/.test(head);
   row.endsReply=/<\/reply>$/.test(tail);
   const code=error??(row.blocked?'BLOCKED':row.finish==='MAX_TOKENS'?'LIMIT':
    bad||!row.frames?'UNREADABLE':tool?'TOOL':!head?row.thoughtChars?'THOUGHT_ONLY':'EMPTY':
    !row.finish?'NO_FINISH':row.finish!=='STOP'?'OTHER_FINISH':
    row.startsLater?'MISSING_HEAD':row.startsReply&&!row.endsReply?'MISSING_END':
    !head.startsWith('<')?'MISSING_ROOT':'OK');
   return safeMainResponse({...row,code});
  },
 };
}

export async function observeMainResponse(send,notify,now=()=>globalThis.performance?.now?.()??Date.now()){
 // Elapsed time observed by the host includes the consumer's read cadence.
 const start=now(),elapsed=()=>Math.max(0,Math.round(now()-start));
 let headersMs=null;
 const report=value=>{try{notify({...value,headersMs,elapsedMs:elapsed()});}catch{/* Diagnostics never control generation. */}};
 let r;
 try{r=await send();}catch(error){
  report(safeMainResponse({code:error?.name==='AbortError'?'CANCELLED':'NETWORK_ERROR'}));throw error;
 }
 headersMs=elapsed();
 if(!r?.ok||!r.body||r.bodyUsed){
  report(safeMainResponse({http:r?.status,code:r?.ok?'UNREADABLE':'HTTP_ERROR'}));return r;
 }
 let reader;
 try{
  const state=probe(r.status,elapsed),mime=r.headers.get('content-type')??'';
  const sse=/text\/event-stream/i.test(mime);
  const parser=sse?createSseParser(({data})=>state.parse(data)):null;
  const decoder=sse?null:new TextDecoder();
  let json='',finished=false;
  function finish(error){
   if(finished)return;
   finished=true;
   if(!error)try{
    if(sse)parser.finish();else state.parse(json+decoder.decode());
   }catch{error='UNREADABLE';}
   json='';report(state.result(error));
  }
  reader=r.body.getReader();
  const stream=new ReadableStream({
   async pull(controller){
    let item;
    try{item=await reader.read();}catch(error){
     finish(error?.name==='AbortError'?'CANCELLED':'READ_ERROR');controller.error(error);return;
    }
    if(item.done){finish();controller.close();return;}
    if(!finished)try{
     if(sse){
      parser.push(item.value);
      // Some hosts return immediately on DONE without reading EOF.
      if(state.done())finish();
     }
     else if(json.length+item.value.byteLength<=2097152)json+=decoder.decode(item.value,{stream:true});
     else finish('UNREADABLE');
    }catch{finish('UNREADABLE');}
    controller.enqueue(item.value);
   },
   cancel(reason){finish('CANCELLED');return reader.cancel(reason);},
  },{highWaterMark:0});
  return new Response(stream,{status:r.status,statusText:r.statusText,headers:r.headers});
 }catch{
  reader?.releaseLock();report(safeMainResponse({http:r.status,code:'UNREADABLE'}));return r;
 }
}

export function responseNotice(receipt,recovery){
 // A rejected request may leave the previous assistant message selected.
 // Its recovery status must never mask the current transport failure.
 if(receipt?.code==='NETWORK_ERROR')return '请求未收到 HTTP 响应，请检查连接或中转服务。';
 if(receipt?.code==='HTTP_ERROR'){
  const status=count(receipt.http);
  return status>=400&&status<=599?'请求失败，宿主收到 HTTP '+status+'。':'宿主收到异常 HTTP 响应。';
 }
 const warning={
  BLOCKED:'宿主收到拦截标记。',LIMIT:'返回的结束原因为长度上限。',
  NO_FINISH:'宿主未收到明确结束原因，请核对末尾。',
  MISSING_ROOT:'收到可见文字，缺少回复起始标签。原文已保留，请核对格式。',
  MISSING_END:'可见回复缺少结束标签。',MISSING_HEAD:'可见回复从后续段落开始，开头无法核对。',
  THOUGHT_ONLY:'只收到思考分片，没有可核对的可见正文。',EMPTY:'本轮未收到可见正文。',
  READ_ERROR:'接收回复时连接中断。',OTHER_FINISH:'本轮以非正常原因结束。',
 }[receipt?.code];
 if(recovery==='BODY_JOINED')return '已从同一候选接回缺失的正文开头。原消息未改。';
 if(recovery==='BODY_UNTRIMMED')return '已从同一候选接回被裁短的正文。原消息未改。';
 if(recovery==='BODY_CLOSED')return (warning??'回复尾部不完整。')+'已只读显示完整正文，原消息保留，本轮表单未采纳。';
 if(recovery==='EMPTY'&&receipt?.visibleChars>0)return '接收时有可见文本，结束时聊天消息为空。';
 if(recovery==='TAIL_UNVERIFIED'&&receipt?.endsReply)return '返回时结尾完整，聊天消息未保留完整结尾。';
 if(receipt?.code==='MISSING_HEAD'&&receipt.startsSecond&&receipt.thoughtEvidence?.beforeVisible)
  return '可见回复从第 2 段开始，之前的思考摘要中检测到有序开头和第 1 段标记。未通过拼接验证，保留原文。';
 return warning??null;
}

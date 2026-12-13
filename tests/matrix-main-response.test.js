import test from 'node:test';
import assert from 'node:assert/strict';
import {createTextTransport} from '../config/text-transport.js';
import {createMatrixContextRecorder} from '../engine/context-recorder.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';
import {observeMainResponse,responseNotice} from '../config/main-response.js';

const headers={'content-type':'text/event-stream','x-test':'ok'};
const encode=s=>new TextEncoder().encode(s);
const frame=p=>'data: '+JSON.stringify(p)+'\r\n\r\n';
const gemini=(parts,finishReason)=>({candidates:[{content:{parts},finishReason}]});
const packet=(text,finish='STOP')=>gemini([{text}],finish);
const done='data: [DONE]\n\n';
const path='/api/backends/chat-completions/generate';
const request={messages:[{role:'user',content:'合成请求'}],tools:[],stream:true};
const post=payload=>({method:'POST',body:JSON.stringify(payload)});
function fixture(t,fetch){
 const target={location:{origin:'https://fixture.local'},fetch};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 let key='A';const recorder=createMatrixContextRecorder({getKey:()=>key,transport});
 recorder.capture(request);
 return {target,recorder,switchTo:k=>{key=k;}};
}

test('matched host stream delivers each chunk immediately and unmodified, including split UTF-8 and CRLF',async t=>{
 let producer,calls=0;
 const stream=new ReadableStream({start(c){producer=c;}});
 const {target,recorder}=fixture(t,async()=>{calls++;return new Response(stream,{headers});});
 const r=await target.fetch(path,post({...request,stream:true,model:'test'}));
 const reader=r.body.getReader();
 const bytes=encode(frame(gemini([{thought:true,text:'PRIVATE_NOTES'},{text:'<rep'}]))+
  frame({...packet('ly>你好。</reply>'),usageMetadata:{promptTokenCount:21,candidatesTokenCount:9,thoughtsTokenCount:4}})+done);
 for(const byte of bytes){
  producer.enqueue(Uint8Array.of(byte));
  assert.deepEqual((await reader.read()).value,Uint8Array.of(byte));
 }
 producer.close();assert.ok((await reader.read()).done);
 assert.equal(calls,1);assert.equal(r.headers.get('x-test'),'ok');
 const row=recorder.response();
 assert.equal(row.code,'OK');assert.equal(row.done,true);assert.equal(row.finish,'STOP');
 assert.equal(row.frames,2);assert.equal(row.thoughtChars,13);
 assert.equal(row.visibleChars,'<reply>你好。</reply>'.length);
 assert.equal(row.inputTokens,21);assert.equal(row.outputTokens,9);assert.equal(row.thoughtTokens,4);
 assert.ok(row.startsReply&&row.endsReply);
 recorder.response({chars:4,startsReply:true,recovery:'BODY_JOINED',readableBody:true,extra:'PRIVATE_NOTES'});
 assert.equal(recorder.preview().response.savedChars,4);
 assert.equal(recorder.preview().response.recovery,'BODY_JOINED');
 assert.doesNotMatch(JSON.stringify(recorder.preview()),/PRIVATE_NOTES|你好/);
});
test('DONE alone is not proof of an upstream STOP, and empty/blocked/length events remain distinct',async()=>{
 const cases=[
  [gemini([],'STOP'),'EMPTY'],[gemini([{thought:true,text:'PRIVATE'}],'STOP'),'THOUGHT_ONLY'],
  [gemini([{thought:true,text:'PRIVATE'}],'MAX_TOKENS'),'LIMIT'],[{promptFeedback:{blockReason:'PRIVATE'}},'BLOCKED'],
  [packet('2 续文</body></reply>'),'MISSING_HEAD'],[packet('<reply><body>1 文字'),'MISSING_END'],
  [gemini([{text:'<reply>文字'}]),'NO_FINISH'],[packet('','SAFETY'),'BLOCKED'],[packet('visible','PRIVATE'),'OTHER_FINISH'],
  [{choices:[{delta:{content:'字',reasoning_content:'PRIVATE'},finish_reason:'length'}]},'LIMIT'],
  [{choices:[{delta:{tool_calls:[{}]},finish_reason:'tool_calls'}]},'TOOL'],
 ];
 for(const [p,code] of cases){
  const body=frame(p)+done;let row;
  const r=await observeMainResponse(async()=>new Response(body,{headers}),v=>{row=v;});
  assert.equal(await r.text(),body);assert.equal(row.code,code);
  assert.equal(row.done,true);assert.doesNotMatch(JSON.stringify(row),/PRIVATE|文字/);
 }
});
test('unknown data, HTTP errors, oversized records and network failures never cause retry or replace host errors',async()=>{
 for(const [body,meta,code] of [
  [JSON.stringify(packet('<reply>text</reply>')),{},'OK'],
  ['data: PRIVATE\n\n',{headers},'UNREADABLE'],['PRIVATE',{status:429},'HTTP_ERROR'],
  ['x'.repeat(2097153),{},'UNREADABLE'],
 ]){
  let row;
  const r=await observeMainResponse(()=>new Response(body,meta),v=>{row=v;});
  assert.equal(await r.text(),body);assert.equal(row.code,code);assert.doesNotMatch(JSON.stringify(row),/PRIVATE/);
 }
 const original=Error('PRIVATE');let receipt;
 await assert.rejects(observeMainResponse(()=>{throw original;},v=>{receipt=v;}),e=>e===original);
 assert.equal(receipt.code,'NETWORK_ERROR');
 const r=await observeMainResponse(()=>new Response('bad'),()=>{throw original;});
 assert.equal(await r.text(),'bad');
});
test('cancel and read errors propagate to the owner and unrelated or stale requests cannot claim an observation',async t=>{
 let cancelled;
 const {target,recorder,switchTo}=fixture(t,()=>new Response(new ReadableStream({cancel(reason){cancelled=reason;}}),{headers}));
 const other=await target.fetch(path,post({messages:[]}));await other.body.cancel('other');
 assert.equal(recorder.response(),null);
 const r=await target.fetch(path,post(request));await r.body.cancel('cancel');
 assert.equal(cancelled,'cancel');assert.equal(recorder.response().code,'CANCELLED');
 for(const mode of ['changed','newer','invalidated']){
  recorder.capture(request);const next=await target.fetch(path,post(request));
  if(mode==='changed')switchTo('B');else if(mode==='newer')recorder.capture(request);else recorder.invalidate();
  await next.body.cancel(mode);switchTo('A');assert.equal(recorder.response(),null);
 }
 const original=Error('PRIVATE');let receipt;
 const failed=await observeMainResponse(()=>new Response(new ReadableStream({pull(c){c.error(original);}}),{headers}),v=>{receipt=v;});
 await assert.rejects(failed.text(),e=>e===original);
 assert.equal(receipt.code,'READ_ERROR');
});
test('runtime inspection allowlists only fixed statuses and counters',()=>{
 const row=safeRuntimeInspection({nativeGeneration:{response:{finish:'PRIVATE',code:'PRIVATE',visibleChars:'PRIVATE',inputTokens:5,extra:'PRIVATE'}}}).nativeGeneration.response;
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE/);
 assert.equal(row.inputTokens,5);assert.equal(row.finish,null);
 assert.match(responseNotice({code:'MISSING_HEAD'},'BODY_JOINED'),/接回/);
 assert.match(responseNotice({code:'LIMIT'},'TAIL_UNVERIFIED'),/上限/);
});

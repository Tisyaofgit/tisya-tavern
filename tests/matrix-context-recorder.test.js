import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatrixContextRecorder,sanitizeContextValue} from '../engine/context-recorder.mjs';
import {createTextTransport} from '../config/text-transport.js';
import {contextRecord} from '../config/context-export.js';

const payload=()=>({model:'fixture-model',stream:true,max_tokens:1234,api_key:'must-not-leak',headers:{Authorization:'Bearer must-not-leak'},messages:[{role:'system',content:'缇斯亚合同'},{role:'user',content:'完整原文🙂'}],tools:[{type:'function',function:{name:'fixture_tool',parameters:{type:'object'}}}],tool_choice:'auto'});

test('Matrix recorder captures complete assembly and upgrades only the matching tisya-host-fetch readback',async t=>{
 const target={location:{origin:'https://fixture.local'},fetch:async()=>new Response('{}',{status:200})},transport=createTextTransport({target});transport.install();t.after(()=>transport.dispose());
 let key='chat-one';const recorder=createMatrixContextRecorder({getKey:()=>key,transport}),request=payload(),assembled=recorder.capture(request);
 assert.equal(assembled.dispatch.stage,'assembled');assert.equal(assembled.dispatch.observation,'pending');
 assert.equal(assembled.parameters.api_key,'[已隐藏敏感字段]');assert.equal(assembled.parameters.headers.Authorization,'[已隐藏敏感字段]');assert.equal(assembled.parameters.max_tokens,1234);
 assert.equal(recorder.preview().messages[1].content,'完整原文🙂');
 await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(request)});
 const sent=recorder.preview();assert.equal(sent.dispatch.stage,'tisya-host-fetch');assert.equal(sent.dispatch.observation,'read-back');assert.equal(sent.hostFetch.messageCount,2);assert.equal(sent.hostFetch.toolCount,1);assert.equal(sent.parameters.model,'fixture-model');assert.equal(sent.parameters.tool_choice,'auto');
 const record=contextRecord(sent);assert.match(record.note,/宿主发送入口读回/);assert.match(record.note,/不是供应商接收回执/);assert(!JSON.stringify(record).includes('must-not-leak'));
 key='chat-two';assert.equal(recorder.preview(),null);assert.deepEqual(recorder.snapshots(),[]);
});

test('a different request cannot claim the current snapshot and unavailable observation stays explicit',async t=>{
 const target={location:{origin:'https://fixture.local'},fetch:async()=>new Response('{}',{status:200})},transport=createTextTransport({target});transport.install();t.after(()=>transport.dispose());
 const recorder=createMatrixContextRecorder({getKey:()=>'chat-one',transport}),request=payload();recorder.capture(request);
 const other={...request,messages:[{role:'user',content:'另一请求'}]};await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(other)});
 assert.equal(recorder.preview().dispatch.stage,'assembled');assert.equal(recorder.preview().messages[1].content,'完整原文🙂');
 const offline=createMatrixContextRecorder({getKey:()=>'chat-one'});offline.capture(request);assert.equal(offline.preview().dispatch.observation,'unavailable');assert.match(contextRecord(offline.preview()).note,/尚无宿主发送入口读回/);
});

test('sanitization redacts only credential fields and preserves generation parameters and Unicode',()=>{
 const value=sanitizeContextValue({access_token:'x',refresh_token:'y',secret_id:'z',password:'p',max_tokens:99,token_count:12,nested:{text:'正文🙂'}});
 assert.deepEqual(value,{access_token:'[已隐藏敏感字段]',refresh_token:'[已隐藏敏感字段]',secret_id:'[已隐藏敏感字段]',password:'[已隐藏敏感字段]',max_tokens:99,token_count:12,nested:{text:'正文🙂'}});
});

test('same chat key in a second story cannot inspect, claim or reassign a prior outgoing request',()=>{
 let scope='private-story-one',hook;
 const recorder=createMatrixContextRecorder({getKey:()=>'shared-key',getScope:()=>scope,transport:{
  observeRequest(_p,h){hook=h;return true;}
 }});
 const request=payload();
 recorder.capture(request);
 assert.equal(hook.match(request),true);
 assert.equal(JSON.stringify(recorder.preview()).includes(scope),false);
 scope='other-story';
 assert.equal(hook.match(request),false);
 assert.equal(recorder.preview(),null);assert.deepEqual(recorder.snapshots(),[]);
 assert.equal(recorder.privateResponse(1),null);
 hook.notify({...request,stage:'late'});
 scope='private-story-one';
 assert.equal(recorder.preview().dispatch.stage,'assembled');
});

test('the exact serialized fetch checks live ownership before it can consume a private response or a pending registration',async t=>{
 let scope='first',key='shared',calls=0;
 const target={location:{origin:'https://fixture.local'},fetch:async()=>new Response('PRIVATE_'+(++calls))};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 const recorder=createMatrixContextRecorder({getKey:()=>key,getScope:()=>scope,transport});
 const request=payload(),id=recorder.capture(request).requestNumber;
 const send=data=>target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(data)}).then(r=>r.text());
 scope='second';
 assert.equal(await send(request),'PRIVATE_1');
 assert.equal(await send({...request,temperature:0}),'PRIVATE_2');
 assert.equal(recorder.preview(),null);
 scope='first';key='other';
 assert.equal(await send(request),'PRIVATE_3');key='shared';
 assert.equal(recorder.preview().dispatch.stage,'assembled');
 assert.equal(recorder.privateResponse(id).bytes,0);
 assert.equal(recorder.privateResponse(id).status,'pending');
 assert.equal(recorder.response(),null);
 assert.equal(await send(request),'PRIVATE_4');
 assert.equal(recorder.preview().dispatch.stage,'tisya-host-fetch');
 assert.equal(await recorder.privateResponse(id).body.text(),'PRIVATE_4');
 assert.deepEqual(recorder.reuseReport(),{captures:1,reused:0,scopeRejected:2});
 assert.doesNotMatch(JSON.stringify([recorder.reuseReport(),recorder.snapshots()]),/PRIVATE_|must-not-leak/);
});

test('only the latest pending registration for the same payload and preparation can be reused',async t=>{
 let clock=0,calls=0,scope='first';
 const target={location:{origin:'https://fixture.local'},fetch:async()=>new Response('PRIVATE_'+(++calls))};
 const transport=createTextTransport({target,now:()=>clock}).install();t.after(()=>transport.dispose());
 const recorder=createMatrixContextRecorder({getKey:()=>1,getScope:()=>scope,transport,now:()=>new Date(clock)});
 const request=payload();
 let match;
 const repeat=(p=request,options={})=>recorder.capture(p,1,{reuse:true,bindMessages:check=>{match=check;},...options});
 const a=recorder.capture(request);
 assert.equal(repeat(),a);assert.equal(match(request.messages),true);
 assert.equal(recorder.snapshots().length,1);
 const send=p=>target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)}).then(r=>r.text());
 // The host may adjust a non-message parameter immediately before fetch.
 await send({...request,temperature:.2});
 assert.equal(recorder.preview().parameters.temperature,.2);
 assert.equal(await recorder.privateResponse(a.requestNumber).body.text(),'PRIVATE_1');
 const b=repeat();assert.notEqual(b,a);assert.equal(repeat(),b);
 await send(request);
 assert.equal(await recorder.privateResponse(b.requestNumber).body.text(),'PRIVATE_2');
 assert.equal(await recorder.privateResponse(a.requestNumber).body.text(),'PRIVATE_1');
 const c=repeat();assert.notEqual(c,b);
 const d=recorder.capture(request);assert.notEqual(d,c);
 const e=repeat(structuredClone(request));assert.notEqual(e,d);
 const f=repeat();assert.notEqual(f,d);assert.notEqual(f,e);
 request.tools.push({type:'function',function:{name:'tool'}});
 const g=repeat();assert.notEqual(g,f);
 request.max_tokens++;const h=repeat();assert.notEqual(h,g);
 request.messages[0].content='changed';const i=repeat();assert.notEqual(i,h);
 const j=repeat(request,{sections:true});assert.notEqual(j,i);
 const k=repeat(request,{sections:true,compatible:false});assert.notEqual(k,j);
 clock+=300001;const l=repeat(request,{sections:true,compatible:false});assert.notEqual(l,k);
 recorder.invalidate();const m=repeat(request,{sections:true,compatible:false});assert.notEqual(m,l);
 scope='second';assert.notEqual(repeat(request,{sections:true,compatible:false}),m);
 assert.equal(recorder.snapshots().length,1);
 assert.deepEqual(recorder.reuseReport(),{captures:14,reused:2,scopeRejected:0});
 assert.equal(calls,2);
});

test('offline assembly shares only revalidated input and invalidates detached callbacks',()=>{
 const request={messages:[{role:'user',content:'hello'}],stream:true};
 const r=createMatrixContextRecorder({getKey:()=>1});
 const first=r.capture(request);
 assert.equal(r.capture(request,1,{reuse:true}),first);
 request.stream=false;
 assert.notEqual(r.capture(request,1,{reuse:true}),first);
 assert.deepEqual(r.reuseReport(),{captures:2,reused:1,scopeRejected:0});
 let hook;
 const source=createMatrixContextRecorder({getKey:()=>1,transport:{observeRequest(_request,value){hook=value;return true;}}});
 source.capture(request);source.invalidate();
 hook.notify({stage:'late',messages:[]});
 assert.equal(source.preview().dispatch.stage,'assembled');
});

test('request index and selected reads stay scoped and detached without private text, tools or parameters',()=>{
 let owner='alpha';
 const recorder=createMatrixContextRecorder({getKey:()=>1,getScope:()=>owner,now:()=>new Date(0)});
 const a=recorder.capture(payload()),b=recorder.capture(payload());
 const rows=recorder.index();
 assert.deepEqual(rows,[a,b].map(r=>({requestNumber:r.requestNumber,at:r.at,dispatch:{stage:'assembled'},messageCount:2})));
 rows[0].dispatch.stage='outside';
 const selected=recorder.snapshot(a.requestNumber);
 selected.messages[0].content='OTHER';
 assert.equal(recorder.snapshot(a.requestNumber).dispatch.stage,'assembled');
 assert.notEqual(recorder.snapshot(a.requestNumber).messages[0].content,'OTHER');
 assert.deepEqual(recorder.privateInfo(a.requestNumber),{status:'pending',http:null,bytes:0});
 owner='beta';assert.deepEqual(recorder.index(),[]);
 assert.equal(recorder.snapshot(a.requestNumber),null);assert.equal(recorder.privateInfo(a.requestNumber),null);
 owner='alpha';for(let i=0;i<9;i++)recorder.capture(payload());
 assert.equal(recorder.index().length,10);
 assert.equal(recorder.snapshot(a.requestNumber),null);assert.equal(recorder.privateInfo(a.requestNumber),null);
});

test('generation stop releases only unclaimed fetches while owners of an in-flight response can still read it',async t=>{
 let calls=0,finish;
 const target={location:{origin:'https://fixture.local'},fetch:async()=>{
  if(++calls===1)return new Response('PRIVATE_UNRELATED');
  await new Promise(done=>{finish=done;});return new Response('PRIVATE_OWNER');
 }};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 const recorder=createMatrixContextRecorder({getKey:()=>1,transport}),request=payload();
 const send=()=>target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(request)}).then(r=>r.text());
 const old=recorder.capture(request,1,{sections:true});
 assert.equal(recorder.releasePending(),true);assert.equal(recorder.releasePending(),false);
 assert.equal(recorder.deliveryStatus().code,'CANCELLED');
 assert.equal(await send(),'PRIVATE_UNRELATED');
 assert.equal(recorder.privateInfo(old.requestNumber).status,'cancelled');
 assert.equal(recorder.privateInfo(old.requestNumber).bytes,0);
 const current=recorder.capture(request,1,{reuse:true});
 const call=send();
 assert.equal(recorder.preview().dispatch.stage,'tisya-host-fetch');
 assert.equal(recorder.releasePending(),false);
 finish();assert.equal(await call,'PRIVATE_OWNER');assert.equal(calls,2);
 assert.equal(await recorder.privateResponse(current.requestNumber).body.text(),'PRIVATE_OWNER');
});

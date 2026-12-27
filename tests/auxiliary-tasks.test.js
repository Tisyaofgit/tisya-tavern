import test from 'node:test';
import assert from 'node:assert/strict';
import {createHost} from '../config/host.js';
import {KEY,emptyConfig,defaultWorld,worldKey,createStore,registry} from '../config/core.js';
import {safeRuntimeInspection} from '../inspection-report.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(t){
 const data=emptyConfig(),profile={id:'test',api:'openai',model:'PRIVATE_MODEL'};
 const c={chatId:'a',characterId:0,characters:[{avatar:'PRIVATE_CARD'}],chatMetadata:{integrity:'1'},chat:[],
  extensionSettings:{[KEY]:data,connectionManager:{profiles:[profile]}},CONNECT_API_MAP:{openai:{selected:'openai',source:'openai'}},
  chatCompletionSettings:{model:profile.model,chat_completion_source:'openai'},getChatCompletionModel:s=>s.model,getRequestHeaders:()=>({})};
 data.worlds[worldKey(c)]=defaultWorld();
 const store=createStore({getContext:()=>c,persist:async()=>true});
 const host=createHost({getContext:()=>c,store,createParameters:async(s,model,type,messages)=>({generate_data:{messages,model}})});
 const calls=[],starts=[],messages=content=>[{role:'user',content}];
 t.mock.method(globalThis,'fetch',(_,req)=>new Promise(resolve=>{
  const text=JSON.parse(req.body).messages[0].content;
  calls.push({text,signal:req.signal,finish:()=>resolve(Response.json({choices:[{message:{content:text}}]}))});
 }));
 const post=(text,signal,guard=()=>{})=>host.phoneRequest({route:{connection:'profile:test'},messages:messages(text),signal,guard});
 const preview=text=>host.prepareGenesis(messages(text));
 const send=(p,signal)=>p.send(()=>{},signal,()=>starts.push(true));
 return {host,c,calls,starts,post,preview,send,profile};
}
test('L04 phone and confirmed genesis share two permits, queued abort has no dispatch receipt',async t=>{
 const {host,calls,starts,post,preview,send}=setup(t),stop=new AbortController();
 const a=post('one'),b=send(preview('two')),p=preview('three'),d=send(p,stop.signal),e=post('four');
 await tick();assert.deepEqual(calls.map(x=>x.text),['one','two']);assert.equal(starts.length,1);
 stop.abort();await assert.rejects(d,{name:'AbortError'});await assert.rejects(send(p));assert.equal(starts.length,1);
 calls[1].finish();assert.equal(await b,'two');await tick();assert.equal(calls[2].text,'four');
 calls[0].finish();calls[2].finish();assert.deepEqual(await Promise.all([a,e]),['one','four']);
 assert.equal(host.serviceReport().active,0);assert.equal(host.serviceReport().waiting,0);
});
test('L04 mixed registered service and phone queue counts physical in-flight until cancellation drains',async t=>{
 const {host,calls,post}=setup(t),gate=Promise.withResolvers(),stop=new AbortController();
 let seen;
 registry.executors.set('tableGenesis',{run:({signal})=>{seen=signal;return gate.promise}});
 t.after(()=>registry.executors.delete('tableGenesis'));
 const a=host.request('tableGenesis','PRIVATE',{signal:stop.signal}),b=post('second'),d=post('third');
 await tick();assert.equal(calls.length,1);stop.abort();await assert.rejects(a,{name:'AbortError'});assert(seen.aborted);
 assert.equal(calls.length,1);gate.resolve('old');await tick();assert.equal(calls.length,2);
 calls.forEach(x=>x.finish());await Promise.all([b,d]);assert.equal(host.serviceReport().late,1);
});
test('L04 A→B→A invalidates old previews, pending sends and in-flight replies, no old callbacks admitted',async t=>{
 const {host,c,calls,post,send,preview,starts}=setup(t),p=preview('old preview');
 const result=Promise.allSettled([post('a'),post('b'),send(preview('c'))]);await tick();
 c.chatId='b';host.cancelTransport();c.chatId='a';host.cancelTransport();
 calls.forEach(x=>x.finish());const settled=await result;
 assert(settled.every(x=>x.reason?.code==='AUX_STALE'));assert(calls.every(x=>x.signal.aborted));assert.equal(starts.length,0);
 await assert.rejects(send(p));assert.equal(calls.length,2);await tick();assert.equal(host.serviceReport().late,2);
});
test('L04 same label with replaced chat invalidates a late response even before host event',async t=>{
 const {calls,post,c}=setup(t);const p=post('late');await tick();c.chat=[];calls[0].finish();
 await assert.rejects(p,{code:'AUX_STALE'});
});
test('L04 saturation, queued deadline and pre-abort never dispatch, delayed drains occupy their real seats',async t=>{
 const {host,calls,starts,post,preview,send}=setup(t);
 t.mock.timers.enable({apis:['setTimeout','Date'],now:500});
 const work=Promise.allSettled([post('1'),post('2'),send(preview('3')),...Array.from({length:7},(_,i)=>post('waiting'+i))]);
 await tick();assert.equal(calls.length,2);assert.equal(host.serviceReport().waiting,8);
 await assert.rejects(post('overflow'),{code:'AUX_FULL'});
 await assert.rejects(post('never',AbortSignal.abort()),{name:'AbortError'});
 t.mock.timers.tick(300000);assert.equal(host.serviceReport().waiting,7);assert.equal(starts.length,0);
 t.mock.timers.tick(300000);const results=await work;
 assert(results.every(x=>x.reason?.code==='AUX_TIMEOUT'));
 assert.equal(calls.length,2);assert.equal(host.serviceReport().draining,2);
 assert(calls.every(x=>x.signal.aborted));calls.forEach(x=>x.finish());await tick();
 assert.equal(host.serviceReport().active,0);assert.equal(host.serviceReport().timeouts,10);
 t.mock.timers.reset();
 const again=post('fresh');await tick();calls[2].finish();assert.equal(await again,'fresh');
});
test('L04 target changes while waiting, no late admission, error frees the slot and inspection is read-only',async t=>{
 const {host,calls,post,profile}=setup(t);
 const work=Promise.allSettled([post('one'),post('two'),post('PRIVATE_TEXT')]);
 await tick();profile.model='changed';calls.forEach(x=>x.finish());
 assert((await work).every(x=>x.reason?.code==='AUX_STALE'));assert.equal(calls.length,2);
 await assert.rejects(post('failed',undefined,()=>{throw Error('PRIVATE_ERROR')}),/PRIVATE_ERROR/);
 const report=host.serviceReport(),read=()=>safeRuntimeInspection({services:{...report,label:'PRIVATE',code:'PRIVATE',active:-1}});
 assert.equal(read().services.code,'AUX_UNKNOWN');assert.equal(read().services.active,0);
 assert.equal(read().services.stale,3);assert(!JSON.stringify(read()).includes('PRIVATE'));assert.deepEqual(host.serviceReport(),report);
 host.disposeServices();await assert.rejects(post('no'),{code:'AUX_STALE'});
});
test('L04 cancelled or superseded asynchronous preparations stop before issuance, even without a cooperative backend',async t=>{
 const {host,c,calls,preview,send,starts}=setup(t);
 const stopped=new AbortController();
 const old=send(preview('stop before fetch'),stopped.signal);stopped.abort();
 await assert.rejects(old,{name:'AbortError'});await tick();assert.equal(starts.length,0);
 const switched=send(preview('changed settings'));c.extensionSettings[KEY].revision++;
 await assert.rejects(switched);assert.equal(starts.length,0);assert.equal(calls.length,0);
 assert.equal(host.serviceReport().active,0);
});

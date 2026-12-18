import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {historySendFixture} from './fixtures/history-send.mjs';
import {createConfiguration} from '../engine/config.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';
import {createMatrixContextRecorder} from '../engine/context-recorder.mjs';
import {createTextTransport} from '../config/text-transport.js';
import {sectionKeys,sectionPrompt} from '../engine/section-prompt.mjs';
import {prepareSections} from '../engine/section-delivery.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';
import {createSseParser,sseData} from '../vendor/vertex-transport/wire.mjs';
import {parseReply,envelope} from '../engine/reply.mjs';

const sample={task:'守夜',before:'下雨',title:'借伞|早|门厅|东街',
 body:'1 你把写有“A & B”的信封收进口袋。🌧️\n\n2 伞柄上刻着 C:\\Rain\\Inn。',
 after:'稍停',extra:'<panel>灯还亮着</panel>',cells:'',vars:'',archive:'',proposals:'',actions:'收伞|在门口收伞。|雨停了。',end:''};
const source=sectionKeys.map(k=>'[['+k+']]'+(sample[k]?'\n'+sample[k]:'')).join('\n');
const native=(text,finishReason)=>({candidates:[{content:{role:'model',parts:[{text}]},finishReason}]});
const compat=(content,finish_reason)=>({choices:[{index:0,delta:{content},finish_reason}]});
const stream=s=>new Response(s,{headers:{'content-type':'text/event-stream'}});
const url='/api/backends/chat-completions/generate';
const post=body=>({method:'POST',body:JSON.stringify(body)});
let messages;
test.before(async()=>{const f=await historySendFixture();messages=(await f.send()).payload.messages;});
function plan(current=()=>true){
 const report={},adapter=prepareSections({messages},report,current);
 assert.ok(adapter,report.code);return {report,adapt:adapter.restore};
}
function extract(p){
 return (p.candidates?.[0]?.content?.parts??[]).map(v=>v.thought?'':v.text).join('')||(p.choices?.[0]?.delta?.content??p.choices?.[0]?.message?.content??'');
}
function check(text){
 const result=envelope(text);
 for(const [key,value] of Object.entries(sample))if(key!=='end')assert.equal((result.blocks[key]??'').trim(),value,key);
 assert.equal(parseReply(text,'fixture').fragments.length,2);
 assert.equal((text.match(/<\/reply>/g)??[]).length,1);
 assert.doesNotMatch(text,/\[\[end\]\]/);
}

test('only five verified instructions change on the wire, retaining the effective length and the literal user input',()=>{
 const baseline=structuredClone(messages);
 const plan=sectionPrompt(messages);
 assert.deepEqual(messages,baseline);
 assert.equal(plan.messages.filter((m,i)=>m.content!==messages[i].content).length,5);
 assert.match(plan.messages.at(-1).content,/\[\[end\]\]/);
 const custom=structuredClone(messages);
 custom.find(m=>m.content.startsWith('[REGISTRY]')).content=custom.find(m=>m.content.startsWith('[REGISTRY]')).content.replace('min="2000"','min="1234"');
 const updated=sectionPrompt(custom);
 assert.match(updated.body,/1234/);
 assert.ok(updated.messages.some(m=>m.content.includes('正文 1234 至')));
 custom.splice(3,0,{role:'user',content:messages[0].content});
 assert.equal(sectionPrompt(custom).messages[3].content,messages[0].content);
 custom.push({role:'user',content:'PRIVATE'});
 assert.equal(sectionPrompt(custom),null);
 assert.equal(sectionPrompt([messages[0],...messages]),null);
 const flat=[{role:'system',content:messages.filter(m=>m.role==='system').map(m=>m.content).join('\n')},messages.at(-1)];
 assert.ok(sectionPrompt(flat));
});

test('native and compatible SSE preserve UTF-8, thoughts, usage and start the body before settlement',async()=>{
 for(const make of [native,compat]){
  const {report,adapt}=plan();
  const thought=make===native?{candidates:[{content:{parts:[{text:'private thought',thought:true,thoughtSignature:'sig'}]}}]}:
    {choices:[{delta:{reasoning_content:'private thought'}}]};
  const frames=[thought,...Array.from(source.replaceAll('\n','\r\n'),ch=>make(ch)),make('',make===native?'STOP':'stop'),{usage:{completion_tokens:123}},'[DONE]'];
  const bytes=new TextEncoder().encode(frames.map(sseData).join('').replaceAll('\n','\r\n'));
  let at=0,early=false,whole='',wire='';
  const upstream=new ReadableStream({pull(c){if(at>=bytes.length)return c.close();c.enqueue(bytes.slice(at,at+=23));}});
  const parser=createSseParser(({data})=>{
   wire+=data;
   if(data==='[DONE]')return;
   const p=JSON.parse(data);whole+=extract(p);
   if(!whole.includes('</reply>')&&whole.includes('信封')){early=true;assert.doesNotMatch(whole,/<cells>/);}
  });
  for await(const packet of (await adapt(stream(upstream))).body)parser.push(packet);
  parser.finish();check(whole);assert.ok(early&&report.preview);
  assert.equal(report.code,'OK');assert.equal(report.paragraphs,2);assert.equal(report.sections,12);
  assert.ok(report.chunks>1);assert.match(wire,/private thought/);assert.match(wire,/completion_tokens/);
 }
});

test('buffered replies and a combined STOP packet converge on the same canonical envelope',async()=>{
 for(const p of [native(source,'STOP'),{choices:[{message:{content:source},finish_reason:'stop'}]}]){
  const {adapt,report}=plan();
  check(extract(await (await adapt(Response.json(p))).json()));assert.equal(report.code,'OK');
 }
});

test('a broken stream cannot close the root or emit a terminal packet, even if STOP and a full body appeared',async()=>{
 for(const [mutant,finish,code,extra] of [
  [source.slice(10),'STOP','ORDER'],[source.replace('1 你','2 你'),'STOP','NUMBERING'],
  [source.replace('2 伞','3 伞'),'STOP','NUMBERING'],[source.replace('[[vars]]','[[cells]]'),'STOP','ORDER'],
  [source.replace('下雨','</reply>'),'STOP','CONTENT'],[source.replace('[[end]]',''),'STOP','END'],
  [source+'\n另交','STOP','END'],[source,'MAX_TOKENS','FINISH'],[source,undefined,'FINISH'],
  [source,'STOP','PACKET',sseData(native('尾巴'))],[source,'STOP','PACKET','data: {broken\n\n'],
  [source,'STOP','PACKET',sseData({choices:[{delta:{tool_calls:[{}]}}]})],
 ]){
  const {adapt,report}=plan();let wire='';
  const result=await adapt(stream(sseData(native(mutant))+sseData(native('',finish))+(extra??'')+sseData('[DONE]')));
  await assert.rejects(async()=>{for await(const chunk of result.body)wire+=new TextDecoder().decode(chunk);},{code:'SECTION_'+code});
  assert.doesNotMatch(wire,/<\/reply>|<cells>|\[DONE\]/);assert.equal(report.code,code);
 }
});

test('multiple candidates, tool calls and detached replies fail closed',async()=>{
 for(const packet of [{candidates:[{},{}]},{candidates:[{content:{parts:[{functionCall:{}}]}}]},{choices:[{delta:{tool_calls:[{}]}}]}]){
  await assert.rejects(plan().adapt(Response.json(packet)),{code:'SECTION_PACKET'});
 }
 let current=true;
 const {adapt}=plan(()=>current);current=false;
 await assert.rejects(adapt(Response.json(native(source,'STOP'))),{code:'SECTION_STALE'});
 for(const other of [{tools:[{}]},{json_schema:{}},{n:2},{request_images:true},{web_search:true}]){
  const status={};assert.equal(prepareSections({messages,...other},status,()=>true),null);assert.equal(status.code,'INCOMPATIBLE');
 }
});

test('the matching Matrix fetch alone switches format. Raw private and restored host receipts stay separate',async t=>{
 const sent=[];
 const target={location:{origin:'https://fixture.local'},fetch:async(_,init)=>{
  const payload=JSON.parse(init.body);sent.push(payload);return Response.json(native(payload.messages.at(-1).content.includes('[[end]]')?source:'original','STOP'));
 }};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 const f=await historySendFixture({requestTransport:transport});
 const send=async enabled=>{
  await f.send('normal',{dispatch:async payload=>{
   const baseline=structuredClone(payload);
   await target.fetch(url,post({messages:[{role:'user',content:'other'}]}));
   const r=await target.fetch(url,post({...payload,stream:false}));
   const text=extract(await r.json());
   assert.deepEqual(payload,baseline);
   if(!enabled){assert.equal(text,'original');assert.deepEqual(sent.at(-1).messages,payload.messages);return;}
   check(text);
   assert.deepEqual(f.host.contextPreview().messages,sent.at(-1).messages);
   assert.match(sent.at(-1).messages.at(-1).content,/\[\[end\]\]/);
   assert.equal(f.host.responseDiagnostic().code,'OK');
   assert.equal(f.host.deliveryDiagnostic().code,'OK');
   const raw=f.host.privateResponse(f.host.contextPreview().requestNumber);
   assert.ok(raw);assert.match(await raw.body.text(),/\[\[task\]\]/);
  }});
 };
 await send(false);
 const cfg=f.host.config.read();cfg.story.sectionDelivery=true;await f.host.config.save(cfg);
 await send(true);assert.equal(sent.length,4);
});

test('delivery diagnostics are fixed vocabulary only, never exposing private material or changing the input',()=>{
 let clock=0;
 const r=createMatrixContextRecorder({getKey:()=>1,transport:{observeRequest:()=>true},now:()=>new Date(clock)});
 assert.equal(r.deliveryStatus().status,'empty');
 r.capture({messages},1,{sections:true});assert.equal(r.deliveryStatus().status,'collecting');
 clock=610000;assert.equal(r.deliveryStatus().status,'timeout');
 r.invalidate();assert.equal(r.deliveryStatus().code,'CANCELLED');
 const input={nativeGeneration:{delivery:{status:'PRIVATE',code:'PRIVATE',paragraphs:2,sections:12,url:'PRIVATE',text:'PRIVATE'}}};
 const before=structuredClone(input),report=safeRuntimeInspection(input);
 assert.equal(report.nativeGeneration.delivery.paragraphs,2);assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 assert.deepEqual(input,before);
 const offline=createMatrixContextRecorder({getKey:()=>1});offline.capture({messages},1,{sections:true});
 assert.equal(offline.deliveryStatus().status,'unavailable');
});

test('the reply format picker persists only to this conversation',async t=>{
 const window=new Window();t.after(()=>window.close());
 const {document}=window,root=document.createElement('div');document.body.append(root);
 const ctx={chatId:'one',characterId:1,extensionSettings:{},chatCompletionSettings:{}};
 const config=createConfiguration({getContext:()=>ctx,persist:async()=>true});
 const service={config,catalog:async()=>({tables:[]}),export:async()=>null,latest:()=>null};
 const view=mountMatrixConfiguration(document,root,{service,initialTab:'tags'});await view.ready;
 const mode=root.querySelector('select');assert.equal(mode.value,'standard');
 mode.value='sections';mode.dispatchEvent(new window.Event('input',{bubbles:true}));
 await view.saveDraft();assert.equal(config.read().story.sectionDelivery,true);
 ctx.chatId='two';assert.equal(config.read().story.sectionDelivery,undefined);
});

test('a delayed stream cannot finish in a new chat and cancellation is propagated without another fetch',async t=>{
 let key=1,controller,sent=0,cancelled=false;
 const target={location:{origin:'https://test.local'},fetch:async()=>{
  sent++;
  return stream(new ReadableStream({start(c){controller=c;},cancel(){cancelled=true;}}));
 }};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 const recorder=createMatrixContextRecorder({getKey:()=>key,transport});
 const request={messages,stream:true};
 recorder.capture(request,key,{sections:true});
 let response=await target.fetch(url,post(request));
 const read=response.text();
 controller.enqueue(new TextEncoder().encode(sseData(native(source))));
 key=2;
 controller.enqueue(new TextEncoder().encode(sseData(native('','STOP'))));
 controller.close();
 await assert.rejects(read,{code:'SECTION_STALE'});
 assert.equal(recorder.deliveryStatus().status,'empty');
 recorder.capture(request,key,{sections:true});
 response=await target.fetch(url,post(request));
 await response.body.cancel();
 await new Promise(resolve=>setImmediate(resolve));
 assert.ok(cancelled);assert.equal(sent,2);
 assert.equal(recorder.deliveryStatus().code,'CANCELLED');
});

test('an unexpected provider, custom output rules and tool requests keep the original request intact',async()=>{
 for(const other of [{chat_completion_source:'claude'},{chat_completion_source:'custom',custom_api_format:'other'},
  {tool_choice:'required'},{responseMimeType:'application/json'},{best_of:2}]){
  const status={};assert.equal(prepareSections({messages,...other},status,()=>true),null);
  assert.equal(status.code,'INCOMPATIBLE');
 }
 const custom=structuredClone(messages);
 custom.at(-1).content+=' PRIVATE';
 const status={};assert.equal(prepareSections({messages:custom},status,()=>true),null);assert.equal(status.code,'PRESET');
 assert.ok(custom.at(-1).content.endsWith('PRIVATE'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createMatrixContextRecorder} from '../engine/context-recorder.mjs';
import {createTextTransport} from '../config/text-transport.js';
import {mountContextInspector} from '../config/context-inspector.js';
import {responseParts} from '../config/private-response.js';
import {exportContextText} from '../config/context-export.js';

const url='/api/backends/chat-completions/generate';
const request={messages:[{role:'user',content:'测试'}],tools:[],stream:true};
const headers={'content-type':'text/event-stream'};
const encode=text=>new TextEncoder().encode(text);
function setup(t,fetch){
 const target={location:{origin:'https://fixture.local'},fetch};
 const transport=createTextTransport({target}).install();t.after(()=>transport.dispose());
 let key='A';
 const host=createMatrixContextRecorder({getKey:()=>key,transport,now:()=>new Date(42)});
 const send=(data=request)=>target.fetch(url,{method:'POST',body:JSON.stringify(data)});
 const capture=()=>host.capture(request).requestNumber;
 return {host,send,capture,change:k=>{key=k;}};
}
const frame=p=>'data: '+JSON.stringify(p)+'\r\n\r\n';
const text=frame({candidates:[{content:{parts:[
 {thought:true,text:'可见思考'}, {text:'雪<script>x</script>'}, {functionCall:{name:'示例',args:{a:false}}}, {thoughtSignature:'私有签名'},
]}}],unknown:[null,false,'',0]})+frame({choices:[{index:1,delta:{reasoning_content:'另一路',tool_calls:[{function:{arguments:'{"a"'}}]}}]})+
 'data: {bad\r\n\r\ndata: [DONE]\r\n\r\n:尾部事件\r\n\r\n';

test('private bytes survive split UTF-8, unknown fields and trailing events, without entering shared snapshots',async t=>{
 const body=encode(text);
 const {host,capture,send,change}=setup(t,()=>new Response(new ReadableStream({start(c){for(const b of body)c.enqueue(Uint8Array.of(b));c.close();}}),{headers}));
 const id=capture();
 await (await send({...request,messages:[]})).text();
 assert.equal(host.privateResponse(id).bytes,0);
 assert.equal(await (await send()).text(),text);
 const raw=host.privateResponse(id);
 assert.equal(raw.status,'complete');
 assert.deepEqual(new Uint8Array(await raw.body.arrayBuffer()),body);
 const [first,second]=responseParts(await raw.body.text(),raw.mime);
 assert.equal(first.summary,'可见思考');assert.equal(first.visible,'雪<script>x</script>');
 assert.equal(first.tools[0].functionCall.args.a,false);
 assert.equal(second.summary,'另一路');assert.equal(second.tools[0][0].function.arguments,'{"a"');
 assert.doesNotMatch(JSON.stringify([host.preview(),host.snapshots(),host.captureStatus()]),/可见思考|私有签名|示例|尾部事件/);
 change('B');assert.equal(host.privateResponse(id),null);
 change('A');for(let i=0;i<10;i++)capture();assert.equal(host.privateResponse(id),null);
});
test('HTTP errors are captured without a consumer or size cutoff, including invalid UTF-8',async t=>{
 const data=new Uint8Array(2_300_001);data[0]=255;data[data.length-1]=137;
 const {host,capture,send}=setup(t,()=>new Response(data,{status:503}));
 const id=capture(),response=await send();
 await new Promise(resolve=>setTimeout(resolve,10));
 const raw=host.privateResponse(id);
 assert.equal(raw.http,503);assert.equal(raw.status,'complete');
 assert.deepEqual(new Uint8Array(await raw.body.arrayBuffer()),data);
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),data);
 let actual;
 await exportContextText(raw.body,'response.txt',{load:async()=>({downloadBlobWithRuntime:async blob=>{actual=blob;return {mode:'browser'};}})});
 assert.equal(actual,raw.body);
});
test('network failure, empty success and broken stream are distinct, including partial data',async t=>{
 let step=0,stream;
 const {host,capture,send}=setup(t,()=>{
  if(++step===1)throw Error('offline');
  if(step===2)return new Response(null,{status:204});
  return new Response(new ReadableStream({start(c){stream=c;c.enqueue(encode('半段'));}}),{headers});
 });
 const first=capture();await assert.rejects(send(),/offline/);assert.equal(host.privateResponse(first).status,'network_error');
 const second=capture();await send();assert.equal(host.privateResponse(second).status,'complete');
 const third=capture(),reader=(await send()).body.getReader();
 await reader.read();stream.error(Error('broken'));await assert.rejects(reader.read(),/broken/);
 const raw=host.privateResponse(third);
 assert.equal(raw.status,'read_error');assert.equal(await raw.body.text(),'半段');
});
test('viewer requires explicit action, selects by request even for identical timestamps and never interprets markup',async t=>{
 let second=false,download;
 const {host,capture,send}=setup(t,()=>new Response(second?'other':text,{headers}));
 capture();await (await send()).text();second=true;capture();await (await send()).text();
 const window=new Window();t.after(()=>window.close());
 const {document}=window;
 const view=mountContextInspector(document,document.body,{host,contextIO:{export:async x=>{download=await x.text();return {mode:'browser'};}}});
 const root=view.root.shadowRoot,click=label=>[...root.querySelectorAll('button')].find(b=>b.textContent===label).onclick();
 await click('查看完整响应（私人）');assert.match(root.textContent,/other/);
 const select=root.querySelector('select');select.value=select.options[0].value;select.onchange();
 assert.doesNotMatch(root.textContent,/私有签名|可见思考/);
 await click('查看完整响应（私人）');assert.match(root.textContent,/私有签名/);
 assert.equal(root.querySelector('script'),null);
 assert.ok([...root.querySelectorAll('pre')].some(p=>p.textContent==='可见思考'));
 await click('导出响应原文');assert.equal(download,text);
 await click('收起私人响应');assert.doesNotMatch(root.textContent,/私有签名/);
 view.dispose();
});

test('diagnostics count headings and calls without publishing IDs, snippets or response metadata',async t=>{
 const {formHeadingCounts}=await import('../config/main-response.js');
 const {safeRuntimeInspection}=await import('../inspection-report.js');
 const {host,capture,send}=setup(t,()=>new Response(frame({candidates:[{content:{parts:[{functionCall:{name:'PRIVATE',args:{a:1}}}]}}]}),{headers}));
 capture();await (await send()).text();
 const forms=formHeadingCounts('<body>【PRIVATE】</body><cells>【ch】\n3：PRIVATE\n【Ch01】\n6：PRIVATE</cells><archive>【e】\n20：PRIVATE | P2</archive>');
 const response=host.response({forms:{...forms,value:'PRIVATE'}});
 const current=safeRuntimeInspection({nativeGeneration:{capture:{...host.captureStatus(),secret:'PRIVATE'},response}}).nativeGeneration;
 assert.deepEqual(current.response.forms,{newGroups:2,recordCodes:1,otherHeadings:0});
 assert.equal(current.response.toolParts,1);assert.equal(current.capture.code,'OK');
 assert.doesNotMatch(JSON.stringify(current),/PRIVATE|Ch01/);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,selectFixtureChat,waitForShell,unexpectedErrors,nativeMatrixPayload,click,deferred} from './shell-fixture.js';

test('pending native clipboard on the actual message toolbar never blocks a new chat action',async()=>{
 const copy=deferred(),f=await setup();
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async()=>{await copy.promise;}});
 try{
  await click(f,'more');await click(f,'msg-copy');
  assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);
  assert.equal(f.w.Tisya.operationState(),null);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{copy.resolve();await f.w.happyDOM.abort();}
});


test('rendered target chat releases actual home navigation lock while native selection promise stays pending',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;let selections=0;
 f.ctx.selectCharacterById=async(id,o)=>{selections++;selectFixtureChat(f,id,o.chatFile);await f.emit('chat');await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>!d.querySelector('.tisya-home'),'chat event releases home while native promise waits');
  assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'home');assert(d.querySelector('.tisya-home'));
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(selections,1);assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('managed committed tail releases home lock even when host never emits CHAT_CHANGED',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;let participant,processor;
 f.w.__TAURITAVERN__={api:{chatSurface:{protocolVersion:1,isManagedOwnershipRequired:()=>true,registerContentProcessor:p=>{processor=p;},registerParticipant:p=>{participant=p;return {};}}}};
 f.w.eval('registerChatSurface()');
 assert.equal(processor.id,'tisya-ui/native-panel-source');
 assert.equal(await processor.prepare({message:f.ctx.chat[0],mesid:0},async()=>'base'),'base');
 f.ctx.selectCharacterById=async(id,o)=>{f.ctx.characterId=id;f.ctx.chatId=o.chatFile;await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();assert(f.w.Tisya.operationState());
  const element=d.querySelector('#chat .mes'),content=element.querySelector('.mes_text');
  participant.didCommitContent({element,content,mesid:0,signal:new f.w.AbortController().signal});
  await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.Tisya.operationState(),null);assert(!d.querySelector('.tisya-home'),'home remains open');
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('pending selection diagnostics remain reachable and show actual target mismatch without clearing the lock',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;
 f.ctx.selectCharacterById=async()=>{await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();assert(f.w.Tisya.operationState());
  await click(f,'menu');await click(f,'selection-diagnostic');
  const data=JSON.parse(d.querySelector('#tisya-selection-diagnostic').textContent);
  assert.equal(data.selection.status,'宿主调用未返回');assert.equal(data.selection.matchesChat,false);
  assert.equal(data.selection.chatEvents,0);assert.equal(data.selection.contentCommits,0);
  assert(f.w.Tisya.operationState());assert.equal(f.ctx.chat[0].mes,'正文');assert.equal(f.generated.length,0);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('complete inspection copies and exports one terminal safe display data runtime report',async()=>{
 const f=await setup({configureContext:async(_c,{window})=>{
  const create=window.fixture.createTableService;window.fixture.createTableService=options=>{
   const service=create(options);return Object.freeze({...service,state:()=>({busy:false,progress:{stage:'error',characters:19,text:'PRIVATE_FAILED_REPLY',responseDiagnostic:{httpStatus:200,done:true,finishReason:'length'}},jobs:[{task:'PRIVATE_TASK',status:'失败',detail:'PRIVATE_DETAIL',code:'CELL_FAILED',response:{text:'PRIVATE_JOB_REPLY'}}]})});
  };
 }}),d=f.w.document;let copied,file,filename;
 f.ctx.chat[0].mes='PRIVATE_CHAT_TEXT';
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;},configurable:true});
 const original=f.w.URL.createObjectURL,oldClick=f.w.HTMLAnchorElement.prototype.click;
 try{
  f.w.URL.createObjectURL=blob=>{file=blob;return 'blob:test'};f.w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
  await click(f,'menu');await click(f,'complete-inspection');
  await waitForShell(()=>!d.querySelector('[data-tisya-action="complete-inspection-copy"]')?.disabled,'complete inspection terminal state');
  const report=JSON.parse(d.querySelector('#tisya-complete-inspection').textContent);
  assert.equal(report.schema,'tisya.inspection-report/1');assert.equal(report.display.status,'available');assert.equal(report.data.status,'available');assert.equal(report.runtime.status,'available');
  assert.equal(report.display.report.messageIndex,0);assert.equal(report.display.report.archiveLinkInspection.schema,'tisya.archive-link-diagnostic/1');
  assert.equal(report.data.report.identity.nativeAvailable,true);
  assert.equal(report.data.report.database.statePresent,true);assert.equal(report.runtime.report.tasks.report.response.textPresent,true);assert.deepEqual(report.runtime.report.tasks.report.jobs.errorCodes,['CELL_FAILED']);
  assert.equal(report.boundaries.responseTextIncluded,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  await click(f,'complete-inspection-copy');assert.deepEqual(JSON.parse(copied),report);
  await click(f,'complete-inspection-export');assert.deepEqual(JSON.parse(await file.text()),report);assert.equal(filename,'缇斯亚-完整检查.json');
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{f.w.URL.createObjectURL=original;f.w.HTMLAnchorElement.prototype.click=oldClick;await f.w.happyDOM.abort();}
});

test('complete inspection invalidates a late report after candidate changes',async()=>{
 let finish;const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;}}),d=f.w.document;
 try{
  await click(f,'menu');await click(f,'complete-inspection');await Promise.resolve();
  assert.equal(d.querySelector('[data-tisya-action="complete-inspection-copy"]').disabled,true);
  f.ctx.chat[0].mes='另一个候选';finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('#tisya-complete-inspection-status')?.textContent.includes('已失效'),'complete inspection candidate invalidation');
  assert.equal(d.querySelector('[data-tisya-action="complete-inspection-copy"]').disabled,true);assert.equal(d.querySelector('[data-tisya-action="complete-inspection-export"]').disabled,true);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('a late complete inspection cannot overwrite a newer page',async()=>{
 let finish;const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;}}),d=f.w.document;
 try{
  await click(f,'menu');await click(f,'complete-inspection');await Promise.resolve();await click(f,'chat');
  finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-complete-inspection'),null);assert.equal(d.querySelector('.tisya-page-open'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('target data loaded without completion events closes the directory and releases chat operations',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;
 f.ctx.selectCharacterById=async(id,o)=>{f.ctx.characterId=id;f.ctx.chatId=o.chatFile;f.ctx.chatMetadata={integrity:'new-loaded-chat'};f.ctx.getCurrentChatId=()=>f.ctx.chatId;f.ctx.chat=[{...f.ctx.chat[0],mes:'已切换的聊天'}];await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await new Promise(r=>setTimeout(r,50));await f.w.happyDOM.whenAsyncComplete();
  assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});

test('a manually selected foreign preset passes native input through without either retired generation writer',async()=>{
 const f=await setup({nativePresets:true});try{
  f.presetHost.manager.selectPreset('0');await f.w.happyDOM.whenAsyncComplete();
  const before=await f.w.Tisya.matrix.readDatabase();f.ctx.chatMetadata.tisya_engine.enabled=false;let oldWrites=0;
  for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
  f.w.configurationHost.before=()=>{throw Error('retired configuration writer called');};f.w.configurationHost.payloadReady=()=>{throw Error('retired configuration payload called');};
  const payload={messages:[{role:'system',content:'Other preset unchanged'},{role:'user',content:'保留原生请求'}],model:'tisya-native-model'},original=structuredClone(payload);
  await f.emit('before','normal',{},false);await f.emit('payload',payload);await f.emit('generation-end');
  assert.deepEqual(payload,original);assert.equal(oldWrites,0);assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('native token-count dry runs do not invoke retired storage work or settle Matrix',async()=>{
 const f=await setup();let ends=0;const event=f.w.Tisya.matrix.event;f.w.Tisya.matrix.event=async(name,...args)=>{if(name==='GENERATION_ENDED')ends++;return event(name,...args);};
 for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
 await f.emit('before','normal',{},true);assert.equal(await f.w.tisyaHistoryInput([],100,()=>{},'normal'),null);await f.emit('generation-end');assert.equal(ends,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

test('token count between a real start and its end completes the Matrix lifecycle once without legacy settlement',async()=>{
 const f=await setup({nativePresets:true});let ends=0,oldWrites=0,checks=0;const event=f.w.Tisya.matrix.event,payloadReady=f.w.Tisya.matrix.payloadReady;
 f.w.Tisya.matrix.event=async(name,...args)=>{if(name==='GENERATION_ENDED')ends++;return event(name,...args);};
 f.w.Tisya.matrix.payloadReady=async payload=>{checks++;return payloadReady(payload);};
 for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
 await f.emit('before','normal',{},false);
 await f.emit('before','normal',{},true);
 await f.emit('after-combine',{dryRun:true});
 await f.emit('payload',await nativeMatrixPayload(f));
 assert.equal(checks,1);assert.equal(f.w.Tisya.matrix.accepted(),true);
 await f.emit('generation-end');assert.equal(ends,1);await f.emit('generation-end');assert.equal(ends,1);assert.equal(oldWrites,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatKey} from '../engine/controller.mjs';
import {fixture as replyFixture} from './fixtures/journey-r4.cjs';
import {setup,waitForShell,unexpectedErrors,nativeMatrixPayload,click,deferred,settleIdentityRoute,pressRouteButton} from './shell-fixture.js';

test('APP_READY selects Tisya through the native preset lifecycle and attaches an enabled empty engine',async()=>{
 const f=await setup({nativePresets:true});try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.equal(f.presetHost.saves(),1);assert.equal(f.presetHost.selections(),1);
  assert.deepEqual(f.presetHost.disk.get('Other'),{name:'Other',prompts:[{identifier:'other',content:'User-owned Other prompt'}],prompt_order:[],extensions:{other:true}});
  assert.equal(f.ctx.chatCompletionSettings.custom_model,'preserved-model');assert.equal(f.ctx.chatCompletionSettings.temp_openai,.73);assert.equal(f.ctx.chatCompletionSettings.bind_preset_to_connection,false);
  const metadata=f.ctx.chatMetadata.tisya_engine,bundle=await f.matrixStorage.get(metadata.chat_uid);
  assert.equal(metadata.enabled,true);assert.equal(metadata.owner_chat_key,chatKey(f.ctx));assert.equal(metadata.binding_pending,undefined);
  assert.equal(Object.keys(bundle.state.tables.T_CHAR_DOSSIER??{}).length,0);assert(Object.keys(bundle.state.schema).length>100);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('slow activation and builtin-book updates cannot block native takeover or generation guard registration',async()=>{
 let releaseActivation,releaseBooks,activationStarted=false,booksStarted=false;const activationGate=new Promise(resolve=>releaseActivation=resolve),booksGate=new Promise(resolve=>releaseBooks=resolve);
 const f=await setup({settle:false,presetInstaller:async()=>{activationStarted=true;await activationGate;return {name:'Tisya',status:'current',active:true};},configureContext:async(_c,{window})=>{
  const create=window.fixture.createNativeBuiltinBooks;window.fixture.createNativeBuiltinBooks=options=>{const books=create(options),update=books.update;return {...books,async update(...args){booksStarted=true;await booksGate;return update(...args);}};};
 }});
 try{
  assert(f.w.document.querySelector('#tisya-shell'),'shell did not mount before startup tasks settled');assert(f.w.document.body.classList.contains('tisya-active'));assert(f.w.Tisya,'generation guards and public service were not registered');
  await waitForShell(()=>activationStarted&&booksStarted,'background startup tasks');assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
  releaseActivation();releaseBooks();await Promise.allSettled(f.w.__testStartupTasks);await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'released post-paint activation');assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{releaseActivation();releaseBooks();await f.w.happyDOM.abort();}
});

test('loaded startup restores once if APP_READY follows native autoload; CHAT_CHANGED reuses that binding',async()=>{
 let activations=0;
 const f=await setup({settle:false,emitInitialChat:false,presetInstaller:async()=>{activations++;return {name:'Tisya',status:'current',active:true};}});
 try{
  await waitForShell(()=>f.w.__testStartupTasks,'deferred startup tasks');await f.w.happyDOM.whenAsyncComplete();
  await Promise.all(f.w.__testStartupTasks);
  assert.equal(activations,1);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);
  const owner=f.ctx.chatMetadata.tisya_engine.chat_uid;assert(owner);assert(f.w.document.querySelector('#tisya-shell'));
  await f.emit('chat');await f.w.__testLastChatTask;
  assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,owner);
  assert.equal(activations,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('first and second generations join initial activation before compiling the saved person',async()=>{
 let releaseActivation,activationStarted=false,firstSettled=false;const activationGate=new Promise(resolve=>releaseActivation=resolve);
 const f=await setup({nativePresets:true,settle:false,emitInitialChat:false,configureContext:async(_c,{window})=>{
  const create=window.fixture.createPresetUpdateController;window.fixture.createPresetUpdateController=options=>{const controller=create(options),update=controller.update;let first=true;return {...controller,update(opts){if(!first)return update(opts);first=false;activationStarted=true;return activationGate.then(()=>update(opts));}};};
 }});
 let first;
 try{
  const settings=f.w.Tisya.configuration.read();settings.story.play={choices:{N02:'N02-C'}};await f.w.Tisya.configuration.save(settings);
  first=f.emit('before','normal',{},false).finally(()=>{firstSettled=true;});await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(activationStarted,true,'the first request must join pending activation instead of passing through the old preset');assert.equal(firstSettled,false);
  releaseActivation();await first;
  for(let round=1;round<=2;round++){
   const payload=await nativeMatrixPayload(f);await f.emit('payload',payload);const text=payload.messages.filter(row=>row.role==='system').map(row=>row.content).join('\n');
   assert.equal(text.split('[EXTENSION.CONFIG]').length,2,`round ${round} must read the settled starter sources exactly once`);
   assert.match(text,/PERSON:=第二人称互动叙事/,`round ${round}`);assert.doesNotMatch(text,/POV\.PERSON|第三人称全知旁白/,`round ${round}`);await f.emit('generation-end');
   if(round===1)await f.emit('before','normal',{},false);
  }
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{releaseActivation();await first?.catch(()=>{});await f.w.happyDOM.abort();}
});

for(const opening of [false,true])test('slow starter installation finishes before the first direction read and does not rerun on the next send · '+(opening?'CHAT_CHANGED':'autoload'),async()=>{
 const gate=deferred();let installs=0,reads=0,started=false;
 const f=await setup({nativePresets:true,settle:false,emitInitialChat:opening,configureContext:async(_c,{window:w})=>{
  const make=w.fixture.createExtensionSources;
  w.fixture.createExtensionSources=options=>{
   const api=make(options);
   return {...api,async read(opts){
    if(opts?.onlyNew){installs++;started=true;await gate.promise;}
    return api.read(opts);
   }};
  };
  const host=w.fixture.createMatrixHost;
  w.fixture.createMatrixHost=options=>host({...options,getContractorMessages:opts=>{reads++;return options.getContractorMessages(opts)}});
 }});
 let preparing;
 try{
  await waitForShell(()=>started,'pending starter installation');
  preparing=f.emit('before','normal',{},false);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(reads,0);gate.resolve();await preparing;
  for(let i=0;i<2;i++){
   if(i)await f.emit('before','normal',{},false);
   const payload=await nativeMatrixPayload(f);await f.emit('payload',payload);
   assert.equal(payload.messages.map(m=>m.content).join('\n').split('[EXTENSION.CONFIG]').length,2);
   await f.emit('generation-end');
  }
  assert.equal(installs,1);assert.equal(reads,4);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{gate.resolve();await preparing?.catch(()=>{});await f.w.happyDOM.abort();}
});

test('actual startup waits for native chat metadata before writing, then binds on CHAT_CHANGED',async()=>{
 let writes=0;
 const f=await setup({mediaStorage:true,chatLoaded:false,configureContext:async(c,{window})=>{window.fixture.saveCharacterChatMetadata=async()=>{writes++;if(!c.chatMetadata.integrity)throw Object.assign(Error('integrity'),{code:'integrity'});};}});
 try{
  assert.equal(writes,0);assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
  f.ctx.chatMetadata={integrity:'actual-load-completed'};f.ctx.chat=[{is_user:false,mes:'已载入的完整聊天'}];
  await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  await f.w.__testLastChatTask;
  assert.equal(writes,2);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);
  const meta=f.ctx.chatMetadata.tisya_engine;
  assert.equal(meta.archive_book.chat_uid,meta.chat_uid);
  assert.equal(f.nativeBooks.has(meta.archive_book.name),false);
  await f.w.Tisya.matrix.syncArchive();
  assert.equal(writes,2);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);assert(f.nativeBooks.has(f.ctx.chatMetadata.tisya_engine.archive_book.name));
  assert.equal(f.ctx.chatMetadata.integrity,'actual-load-completed');assert.equal(f.ctx.chat[0].mes,'已载入的完整聊天');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('initial CHAT_CHANGED during slow builtin-book startup is observed before APP_READY finishes',async()=>{
 let emitted=false;
 const f=await setup({chatLoaded:false,configureContext:async(c,{window,emit})=>{
  const create=window.fixture.createNativeBuiltinBooks;
  window.fixture.createNativeBuiltinBooks=options=>{const books=create(options),update=books.update;return {...books,async update(...args){
   if(!emitted){emitted=true;c.chatMetadata={integrity:'loaded-during-books'};c.chat=[{is_user:false,mes:'载入在内置书更新期间完成'}];await emit('chat');}
   return update(...args);
  }};};
 }});
 try{assert.equal(emitted,true);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);assert.equal(f.ctx.chatMetadata.integrity,'loaded-during-books');assert.deepEqual(unexpectedErrors(f.errors),[]);}
 finally{await f.w.happyDOM.abort();}
});

test('native metadata integrity refusal stays blocked with actionable feedback and no successful engine state',async()=>{
 const native=Object.assign(Error('integrity'),{code:'integrity'});let writes=0;
 const f=await setup({configureContext:async(c,{window})=>{window.fixture.saveCharacterChatMetadata=async()=>{writes++;throw native;};}});
 try{
  assert.equal(writes,1);assert(f.errors.some(message=>/聊天保存冲突.*integrity/.test(message)));assert(!f.errors.includes('integrity'));
  assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,false);assert(f.ctx.chatMetadata.tisya_engine.binding_pending);
  assert.equal(await f.matrixStorage.get(f.ctx.chatMetadata.tisya_engine.chat_uid),undefined);
  assert.equal(f.ctx.chatMetadata.integrity,'synthetic-loaded-a');assert.equal(f.ctx.chat[0].mes,'正文');
 }finally{await f.w.happyDOM.abort();}
});

test('CHAT_CHANGED attaches each real chat once and reopening enables the original saved state without replacement',async()=>{
 const f=await setup({nativePresets:true});try{
  const a={chat:f.ctx.chat,metadata:f.ctx.chatMetadata},first=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:first.contextKey,expectedRevision:first.revision,operationId:'retain-default-binding',changes:[{tableId:'T_CHAR_DOSSIER',recordId:'retained-person',values:{name:'保留人物',manifest:'原来的设定'}}]});
  const id=a.metadata.tisya_engine.chat_uid,original=structuredClone((await f.matrixStorage.get(id)).state.tables);
  await f.emit('chat');assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);
  f.ctx.chatId='second';f.ctx.characterId=1;f.ctx.characters[1].chat='second';f.ctx.chatMetadata={integrity:'synthetic-loaded-second'};f.ctx.chat=[{is_user:true,mes:'另一个故事'}];
  await f.emit('chat');assert.equal(f.ctx.chatMetadata.tisya_engine,undefined,'native CHAT_CHANGED must return before engine activation');await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'second post-paint chat activation');const second=f.ctx.chatMetadata.tisya_engine;
  assert.equal(second.enabled,true,JSON.stringify(f.errors));assert.notEqual(second.chat_uid,id);assert.equal(second.owner_chat_key,chatKey(f.ctx));
  assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.T_CHAR_DOSSIER?.['retained-person'],undefined);
  a.metadata.tisya_engine.enabled=false;f.ctx.chatId='a';f.ctx.characterId=0;f.ctx.chatMetadata=a.metadata;f.ctx.chat=a.chat;
  await f.emit('chat');await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'reopened post-paint chat activation');assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);
  assert.deepEqual((await f.matrixStorage.get(id)).state.tables,original);assert.equal(f.presetHost.selections(),1);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('APP_READY reports an existing missing engine state and preserves its owner instead of resetting the chat',async()=>{
 const original={chat_uid:'missing-saved-engine',owner_chat_key:JSON.stringify(['character','0','a']),origin_chat_keys:[],enabled:true};
 const f=await setup({nativePresets:true,configureContext:ctx=>{ctx.chatMetadata.tisya_engine=structuredClone(original);}});try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.deepEqual(f.ctx.chatMetadata.tisya_engine,original);
  assert.equal(await f.matrixStorage.get(original.chat_uid),undefined);assert(f.errors.some(message=>/保存的状态无法读取/.test(message)));
  assert(f.w.document.querySelector('#tisya-shell'));assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  await assert.rejects(f.emit('before','normal',{},false),/保存的状态无法读取/);
  assert.deepEqual(f.ctx.chatMetadata.tisya_engine,original);assert.equal(f.generated.length,0);
 }finally{await f.w.happyDOM.abort();}
});

test('W71 actual welcome sidebar opens idea-only creation without a card and retains the draft across navigation',async()=>{
 const f=await setup({welcome:true}),d=f.w.document,baselineErrors=[...f.errors];await click(f,'menu');await click(f,'new-world');assert(d.querySelector('[aria-label="我的世界点子"]'));d.querySelector('[aria-label="我的世界点子"]').value='天空群岛与失落的朋友';
 await click(f,'menu');await click(f,'assistant');assert.equal(d.querySelector('[aria-label="我的世界点子"]').value,'天空群岛与失落的朋友');assert.equal(f.ctx.chatId,undefined);assert.equal(f.ctx.characters.length,0);assert.deepEqual(f.errors,baselineErrors);await f.w.happyDOM.abort();
});
test('mounted preset recovery is available on both settings and native preset page and clears startup failure',async()=>{
 let fail=true,calls=0;
 const f=await setup({presetInstaller:async(_c,_d,options)=>{calls++;if(fail)throw Object.assign(Error('preset load mismatch'),{tisyaPresetUpdate:true});assert.equal(options.force,true);return {name:'Tisya',status:'updated',active:true};}});
 const chat=structuredClone(f.ctx.chat);assert.match(f.w.Tisya.builtinPreset().error,/preset load mismatch/);
 assert.equal(f.w.document.querySelectorAll('#ai-config-button .tisya-preset-update button').length,2);
 await click(f,'menu');await click(f,'preset-update');assert.match(f.w.document.querySelector('#tisya-preset-update-page').textContent,/preset load mismatch/);
 fail=false;f.w.document.querySelector('#tisya-preset-update-page button').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls,2);assert.equal(f.w.Tisya.builtinPreset().error,null);assert.equal(f.w.Tisya.builtinPreset().receipt.status,'updated');assert.deepEqual(f.ctx.chat,chat);assert.match(f.w.document.querySelector('#ai-config-button .tisya-preset-update').textContent,/已就绪/);await f.w.happyDOM.close();
});
test('new configuration replaces legacy panels and preserves unsaved tag edits',async()=>{
 const f=await setup(),d=f.w.document;try{await click(f,'menu');await click(f,'settings-app');await waitForShell(()=>f.w.configurationPanel||f.errors.length,'configuration mount');assert(f.w.configurationPanel,f.errors.join('\n'));await f.w.configurationPanel.ready;const root=d.querySelector('#tisya-settings-app');assert(root.textContent.includes('游玩偏好'),root.textContent);assert.equal(d.querySelector('.tisya-config'),null);await pressRouteButton(f,root,'回复格式');const input=[...root.querySelectorAll('label')].find(n=>n.textContent==='正文').querySelector('input');input.value='replyboby';input.dispatchEvent(new f.w.Event('input'));await click(f,'home');assert(input.isConnected);assert.equal(d.querySelectorAll('[role=dialog][aria-label="保存未完成的修改"]').length,1);[...d.querySelectorAll('.tisya-unsaved-prompt button')].find(b=>b.textContent==='保存并切换').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.isConnected,false);assert.equal(f.w.Tisya.configuration.read().tags.body,'replyboby');assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);}finally{await f.w.happyDOM.abort();}
});
test('archive link API opens the production atlas directly at the requested record',async()=>{
 const f=await setup();try{
  await f.w.Tisya.matrix.ensureDatabase();const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'tisya-archive-route-fixture',changes:[
   {tableId:'T_CHAR_DOSSIER',recordId:'tisya-archive-person',values:{name:'阿青',public_identity:'河口旅人'}},
   {tableId:'T_SYS_ENTITIES',recordId:'tisya-archive-person',values:{kind:'character',origin_record_ref:'tisya-archive-origin'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'tisya-archive-origin',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'tisya-archive-person',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'tisya-archive-person',reference_kind:'record',resolution_status:'resolved'}}
  ]});
  assert.equal(await f.w.Tisya.archive.open({tableId:'T_SYS_ENTITIES',recordId:'tisya-archive-person'}),true,f.errors.join('\n'));
  const mounted=f.w.document.querySelector('.tisya-world-drawer .tisya-world-panel'),detail=mounted?.querySelector('.tw-atlas')?.shadowRoot?.querySelector('main.detail');
  assert.equal(mounted?.hidden,false,'unified world drawer must stay open after its ready barrier');assert(detail,'unified world drawer must render the requested detail: '+(mounted?.textContent??'missing world drawer').slice(0,800));assert.match(detail.textContent,/阿青/);
 }finally{f.w.archivePanel?.dispose();await f.w.happyDOM.abort();}
});

test('phone and sidebar open the same read-only notes and public memory pages',async()=>{
 const f=await setup(),d=f.w.document;f.ctx.chat[0].mes=replyFixture();const source=f.ctx.chat[0].mes;
 assert.equal(f.w.phoneOptions.onOpenApp('手记'),true);await f.w.happyDOM.whenAsyncComplete();assert.match(d.querySelector('.tisya-page h2').textContent,/会话手记/);assert.equal(d.querySelectorAll('.tisya-notebook-card').length,1);
 d.querySelector('.tisya-notebook-card button').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-reader-tab="body"]').getAttribute('aria-pressed'),'true');assert.equal(d.querySelector('#tisya-overlay').open,true);
 await click(f,'close');await click(f,'memory');assert.match(d.querySelector('.tisya-page h2').textContent,/公开记忆/);assert.equal(f.ctx.chat[0].mes,source);assert.equal(f.generated.length,0);
 assert.equal(f.w.phoneOptions.onOpenApp('图鉴'),true);assert.equal(f.w.phoneOptions.onOpenApp('不存在'),false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('native image and voice entries open existing settings without generating or rewriting controls',async()=>{
 const f=await setup(),d=f.w.document;
 for(const [name,selector]of [['生图','.sd_settings'],['语音','#tts_settings']]){
  const section=d.createElement('div');if(selector[0]==='.')section.className=selector.slice(1);else section.id=selector.slice(1);
  section.innerHTML='<div class="inline-drawer-toggle"><i class="inline-drawer-icon down"></i></div><input value="kept">';d.querySelector('#extensions-settings-button .drawer-content').append(section);let opened=0;section.querySelector('.inline-drawer-toggle').addEventListener('click',()=>opened++);
  assert.equal(f.w.phoneOptions.onOpenApp(name),true);await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,1);assert.equal(section.querySelector('input').value,'kept');assert.equal(d.querySelector(selector),section);
 }
 assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('unavailable native phone actions report failure, never substitute another configuration',async()=>{
 const f=await setup();f.w.phoneOptions.onOpenApp('生图');await f.w.happyDOM.whenAsyncComplete();assert.match(f.errors.at(-1),/扩展尚未就绪/);assert.equal(f.generated.length,0);f.w.happyDOM.abort();
});
test('phone settings opens the new configuration; theme and protocol keep native surfaces',async()=>{
 const f=await setup(),d=f.w.document;try{f.w.phoneOptions.onOpenApp('设置');await f.w.happyDOM.whenAsyncComplete();await click(f,'settings-app');await waitForShell(()=>f.w.configurationPanel||f.errors.length,'configuration mount');assert(f.w.configurationPanel,f.errors.join('\n'));await f.w.configurationPanel.ready;assert(d.querySelector('#tisya-settings-app').textContent.includes('游玩偏好'),d.querySelector('#tisya-settings-app').textContent);f.w.phoneOptions.onOpenApp('主题');await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('.tisya-theme-workbench'));let n=0;d.querySelector('#advanced-formatting-button .drawer-toggle').onclick=()=>n++;f.w.phoneOptions.onOpenApp('协议');await f.w.happyDOM.whenAsyncComplete();assert.equal(n,1);assert.equal(f.generated.length,0);}finally{await f.w.happyDOM.abort();}
});
test('theme workshop saves live effects without the removed configuration categories',async()=>{
 const f=await setup(),d=f.w.document;try{f.w.phoneOptions.onOpenApp('主题');await f.w.happyDOM.whenAsyncComplete();const root=d.querySelector('.tisya-theme-workbench').shadowRoot;root.querySelector('[data-page=effects]').click();await f.w.happyDOM.whenAsyncComplete();for(const [label,on]of [['落雪',true],['水纹',false]]){const i=root.querySelector('[aria-label="'+label+'"]');i.checked=on;i.onchange();}assert.equal(f.ctx.extensionSettings.缇斯亚界面,undefined);[...root.querySelectorAll('button')].find(b=>b.textContent==='保存').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.extensionSettings.缇斯亚界面.显示区块.extensions.落雪,true);assert.equal(f.ctx.extensionSettings.缇斯亚界面.显示区块.extensions.水纹,false);assert.match(root.querySelector('.status').textContent,/已保存/);}finally{await f.w.happyDOM.abort();}
});
test('editing or swiping invalidates an open reader and notebook without touching messages',async()=>{
 const f=await setup(),d=f.w.document;f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();d.querySelector('.tisya-notebook-card button').click();
 f.ctx.chat[0].mes='已更新';f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('.tisya-reader'),null);assert.match(d.querySelector('#tisya-overlay').textContent,/已变化/);assert.equal(d.querySelectorAll('.tisya-notebook-card').length,0);assert.match(d.querySelector('#tisya-notebook').textContent,/已变化/);assert.equal(f.ctx.chat[0].mes,'已更新');
 await click(f,'close');d.querySelector('.tisya-notebook-pager').lastElementChild.click();await f.w.happyDOM.whenAsyncComplete();assert.match(d.querySelector('.tisya-notebook-card').textContent,/已更新/);
 f.ctx.chatId='b';f.handlers.chat();assert.equal(d.querySelector('#tisya-notebook'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('notebook lookup works during a pending generation and tears down on return to native UI',async()=>{
 const stream=deferred(),f=await setup({generateWait:()=>stream.promise}),d=f.w.document;await click(f,'next');assert.equal(f.generated.length,1);
 f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelectorAll('.tisya-notebook-card').length,1);d.querySelector('.tisya-notebook-actions').children[1].click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#tisya-notebook'),null);assert.equal(f.generated.length,1);
 stream.resolve();await new Promise(resolve=>setTimeout(resolve,0));f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();const old=d.querySelector('.tisya-notebook-card button');await click(f,'menu');await click(f,'disable');old.click();assert.equal(d.querySelector('#tisya-overlay'),null);assert.equal(f.w.phoneOptions.onOpenApp('手记'),false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('contacts, labels, grouping and teardown keep native nodes',async()=>{const f=await setup();const native=f.w.document.querySelector('.mes_text');await click(f,'contacts');assert.equal(f.w.document.querySelectorAll('.tisya-contact').length,2);f.w.document.querySelector('.tisya-contact [data-tisya-action^="directory-menu:"]').click();await click(f,'directory-group');f.w.document.querySelector('#tisya-directory-group-name').value='世界卡';await click(f,'directory-group-save');assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.ctx.extensionSettings.缇斯亚界面.联系人分组['a.png'],'世界卡');await click(f,'menu');assert.match(f.w.document.querySelector('[data-tisya-action="drawer:backgrounds-button"]').textContent,/背景/);await click(f,'disable');assert.equal(f.w.document.querySelector('#tisya-shell'),null);assert.equal(f.w.document.querySelectorAll('.tisya-actions').length,0);assert.equal(f.w.document.querySelector('.mes_text'),native);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});
test('continue requests next normal response, never submits composer draft',async()=>{const f=await setup();f.w.document.querySelector('#send_textarea').value='未发送草稿';await click(f,'next');assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/草稿/);f.w.document.querySelector('#send_textarea').value='';await click(f,'next');assert.equal(f.generated.length,1);assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);f.w.happyDOM.abort();});
test('message menu refuses edited source and generation blocks editing',async()=>{const f=await setup();let edits=0;f.w.document.querySelector('.mes_edit').addEventListener('click',()=>edits++);await click(f,'more');f.ctx.chat[0].mes='变化';await click(f,'msg-edit');assert.equal(edits,0);assert.match(f.errors.at(-1),/变化/);f.ctx.chat[0].mes='正文';await click(f,'close');await click(f,'more');f.setGenerating(true);await click(f,'msg-edit');assert.equal(edits,0);assert.match(f.errors.at(-1),/生成/);f.w.happyDOM.abort();});

test('home lists every persisted chat and keeps same-name contacts separate',async()=>{const f=await setup();assert.equal(f.w.document.querySelectorAll('[data-home-chat]').length,2);assert.match(f.w.document.querySelector('[data-home-card="0"]').textContent,/a.png/);assert.match(f.w.document.querySelector('[data-home-card="1"]').textContent,/b.png/);f.w.fetch=async()=>{throw new Error('连接失败')};await click(f,'home');assert.equal(f.w.document.querySelectorAll('[role="alert"]').length,2);assert.equal(f.w.document.querySelectorAll('[data-home-chat]').length,0);f.w.happyDOM.abort();});

test('production home checks avatar identity and selects the exact persisted chat before closing',async()=>{
 const f=await setup(),d=f.w.document,calls=[];f.ctx.selectCharacterById=async(id,options)=>{calls.push({id,options});f.ctx.characterId=id;f.ctx.chatId=options.chatFile;};
 f.ctx.characters[0].avatar='replaced.png';d.querySelector('[data-home-card="0"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls.length,0);assert.match(f.errors.at(-1),/角色列表已变化/);
 d.querySelector('[data-home-card="1"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls.length,1);assert.equal(calls[0].id,1);assert.equal(calls[0].options.switchMenu,false);assert.equal(calls[0].options.chatFile,'b.png');assert.equal(d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);assert(!d.querySelector('.tisya-home'),'home remains open');await f.w.happyDOM.abort();
});
test('homepage USER opens the unified identity page and retains a real tisya-native-controls exit',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;let opened=0;d.querySelector('#persona-management-button .drawer-toggle').onclick=()=>opened++;
 await click(f,'drawer:persona-management-button');await settleIdentityRoute(f);assert.equal(opened,0);const identity=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(identity,'unified world drawer must contain the real identity workflow: '+(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config')?.outerHTML??d.querySelector('.tisya-world-drawer')?.textContent??'missing').slice(0,1200));await pressRouteButton(f,identity,'原生身份管理');assert.equal(d.querySelector('.tisya-world-panel').hidden,true,'the world panel must not cover persona management');assert.equal(opened,1,JSON.stringify({errors:f.errors,identity:f.w.identityPanel?.state?.(),status:d.querySelector('.tisya-identity-status')?.textContent}));await click(f,'home');
 d.querySelector('#WI-SP-button .drawer-toggle').onclick=()=>opened++;await click(f,'drawer:WI-SP-button');assert.equal(opened,1);assert.equal(f.w.worldbookOpened,1);await click(f,'home');
 d.querySelector('.tisya-home-role-open').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('.tisya-page h2').textContent,'同名');assert(d.querySelector('[data-tisya-action="select:0"]'));assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

test('worldbook entry stays accessible during streaming and chat editing stays locked',async()=>{const f=await setup();try{f.setGenerating(true);await click(f,'drawer:WI-SP-button');assert.equal(f.w.worldbookOpened,1);assert.deepEqual(unexpectedErrors(f.errors),[]);await click(f,'more');await click(f,'msg-edit');assert.match(f.errors.at(-1),/生成/);}finally{await f.w.happyDOM.abort();}});

test('streaming disables actions and generation end re-enables both on same mounted message',async()=>{
 const f=await setup(),regen=f.w.document.querySelector('[data-tisya-action="regen"]'),next=f.w.document.querySelector('[data-tisya-action="next"]');
 f.setGenerating(true);f.handlers['generation-start']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(regen.disabled,true);assert.equal(next.disabled,true);assert.match(next.title,/生成/);
 f.setGenerating(false);f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(regen.disabled,false);assert.equal(next.disabled,false);
 await click(f,'more');await click(f,'msg-revision');assert.equal(f.generated.length,0);assert.ok(f.w.document.querySelector('#tisya-revision-panel'));await click(f,'close');
 await click(f,'next');assert.equal(f.generated.length,1);assert.equal(f.generated[0][0],'normal');
 await click(f,'menu');await click(f,'disable');f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('.tisya-actions'),null);f.w.happyDOM.abort();
});

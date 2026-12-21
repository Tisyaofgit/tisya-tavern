import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,unexpectedErrors,click,addHistory,openActions,deferred} from './shell-fixture.js';

test('old AI advanced reroll opens review without deleting history',async()=>{
 const f=await setup(),log=addHistory(f);await click(f,'more');await click(f,'msg-revision');
 assert.deepEqual(log,[]);assert.equal(f.ctx.chat.length,3);assert.equal(f.generated.length,0);assert.ok(f.w.document.querySelector('#tisya-revision-panel'));assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('old user continue returns to that turn and requests next reply',async()=>{
 const f=await setup(),log=addHistory(f);f.ctx.chat[0].is_user=true;await click(f,'next');
 assert.deepEqual(log,['delete:2','delete:1','save']);assert.equal(f.ctx.chat[0].mes,'第一条');assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);f.w.happyDOM.abort();
});
test('rollback save failure prevents generation and reports partial deletion',async()=>{
 const f=await setup();addHistory(f);f.ctx.saveChat=async()=>{throw Error('保存失败');};await click(f,'next');
 assert.equal(f.generated.length,0);assert.deepEqual(f.ctx.chat.map(m=>m.mes),['第一条','用户第二条','最后条']);assert.match(f.errors.at(-1),/放回内存.*恢复保存或重载失败.*保存失败/);f.w.happyDOM.abort();
});
test('failed generation restores and saves the exact previous history',async()=>{
 const f=await setup({generateWait:async()=>{throw Error('TEMPLATE_SOURCE_MISSING');}}),log=addHistory(f),original=f.ctx.chat.slice();
 await click(f,'next');
 assert.deepEqual(f.ctx.chat,original);assert.equal(f.ctx.chat[1],original[1]);
 assert.deepEqual(log,['delete:2','delete:1','save','save']);
 assert.match(f.errors.at(-1),/后续 2 条消息已恢复并保存.*TEMPLATE_SOURCE_MISSING/);
 f.w.happyDOM.abort();
});
test('generation with a partial new message does not overwrite it with old history',async()=>{
 const f=await setup({generateWait:async()=>{f.ctx.chat.push({mes:'生成片段'});throw Error('流中断');}});addHistory(f);
 await click(f,'next');
 assert.deepEqual(f.ctx.chat.map(m=>m.mes),['第一条','生成片段']);
 assert.match(f.errors.at(-1),/会话已变化，未自动覆盖现有消息/);
 f.w.happyDOM.abort();
});
test('draft and disconnected model prevent any history deletion',async()=>{
 for(const offline of [false,true]){const f=await setup(),log=addHistory(f);if(offline)f.ctx.onlineStatus='no_connection';else f.w.document.querySelector('#send_textarea').value='草稿';await click(f,'next');assert.deepEqual(log,[]);assert.equal(f.ctx.chat.length,3);assert.equal(f.generated.length,0);f.w.happyDOM.abort();}
});
test('custom continue text persists and reaches native normal generation as user input',async()=>{
 const f=await setup();await click(f,'menu');await click(f,'continue-settings');f.w.document.querySelector('#tisya-continue-text').value='请从这里继续。';await click(f,'save-continue');
 assert.equal(f.ctx.extensionSettings.缇斯亚界面.继续用户消息,'请从这里继续。');
 await click(f,'next');assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,false);assert.equal(f.generated[0][2],'请从这里继续。');f.w.happyDOM.abort();
});

test('typing a draft during rollback preserves it and stops generation',async()=>{
 const f=await setup();addHistory(f);const remove=f.ctx.deleteMessage;
 f.ctx.deleteMessage=async id=>{await remove(id);f.w.document.querySelector('#send_textarea').value='刚写的草稿';};
 f.ctx.extensionSettings.缇斯亚界面={联系人分组:{},继续用户消息:'继续'};
 await click(f,'next');assert.equal(f.generated.length,0);assert.equal(f.w.document.querySelector('#send_textarea').value,'刚写的草稿');assert.match(f.errors.at(-1),/新增了草稿/);f.w.happyDOM.abort();
});
test('unloaded sparse history is rejected without deletion',async()=>{
 const f=await setup(),log=addHistory(f);delete f.ctx.chat[1];await click(f,'next');assert.deepEqual(log,[]);assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/完整加载/);f.w.happyDOM.abort();
});

test('workflow navigation retains the original expansion control without duplicate shortcuts',async()=>{
 const f=await setup(),d=f.w.document,container=d.createElement('div');container.id='mcp_manager_container';container.innerHTML='<div class="inline-drawer-toggle"><i class="inline-drawer-icon down"></i></div><input value="preserved">';d.querySelector('#extensions-settings-button .drawer-content').append(container);
 let clicks=0;container.querySelector('.inline-drawer-toggle').addEventListener('click',()=>clicks++);
 await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action="section:mcp"]'),null);await click(f,'drawer:extensions-settings-button');container.querySelector('.inline-drawer-toggle').click();assert.equal(clicks,1);assert.equal(container.querySelector('input').value,'preserved');assert.equal(d.querySelector('#mcp_manager_container'),container);assert.equal(d.querySelector('#tisya-overlay').open,false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});

test('chat menu keeps the native anchor and removes the duplicated settings entry',async()=>{
 const f=await setup(),d=f.w.document,anchor=d.querySelector('#options_button');anchor.setAttribute('tabindex','0');let focused=false;
 anchor.addEventListener('click',()=>{focused=d.activeElement===anchor;});
 await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action="chat-all"]'),null);await click(f,'chat');anchor.focus();anchor.click();assert.equal(d.querySelector('#tisya-input-more'),null);assert.equal(focused,true);f.w.happyDOM.abort();
});

test('sidebar shortcut entry closes the page and opens seven position selectors',async()=>{
 const f=await setup();await click(f,'menu');await click(f,'input-tools');const d=f.w.document;
 assert.equal(d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);
 assert.equal(d.querySelector('#tisya-overlay').open,false);assert.equal(d.querySelectorAll('#tisya-shortcuts select').length,7);
 assert.equal(d.querySelector('#tisya-input-more'),null);assert.equal(d.body.classList.contains('tisya-tools-collapsed'),false);f.w.happyDOM.abort();
});

test('supported system fullscreen routes to native action while app header stays removed',async()=>{
 const f=await setup(),d=f.w.document,control=d.createElement('button');control.id='option_toggle_fullscreen';d.body.append(control);let count=0;control.addEventListener('click',()=>count++);
 await click(f,'menu');await click(f,'fullscreen');assert.equal(count,1);assert.equal(d.body.style.getPropertyValue('--topBarBlockSize'),'0px');assert.equal(d.querySelector('#tisya-top'),null);assert.equal(d.querySelector('#tisya-overlay').open,false);f.w.happyDOM.abort();
});

test('message and bottom menu icons retain accessible names and native source nodes',async()=>{
 const f=await setup(),d=f.w.document;
 for(const [selector,label]of [['[data-tisya-action="regen"]','重骰'],['[data-tisya-action="next"]','继续'],['[data-tisya-action="more"]','更多'],['#tisya-menu-trigger','设置与功能']]){const b=d.querySelector(selector);if(selector!=='#tisya-menu-trigger')assert.equal(b.querySelector('.tisya-orb-caption')?.textContent.length,2);assert.equal(b.getAttribute('aria-label'),label);assert.equal(b.querySelector('svg').getAttribute('aria-hidden'),'true');}
 assert.equal(d.querySelectorAll('#tisya-previous-message').length,1);assert.equal(d.querySelectorAll('#tisya-next-message').length,1);
 await click(f,'menu');await click(f,'disable');assert.equal(d.querySelector('#tisya-previous-message'),null);assert.ok(d.querySelector('#option_regenerate'));f.w.happyDOM.abort();
});
test('reading formats body without rerunning regex; selecting action fills composer and never generates or rewinds',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),originalNode=f.w.document.querySelector('.mes_text'),button=await openActions(f),source=f.ctx.chat[0].mes;
 assert.ok(f.formatCalls.length);assert.equal(f.formatCalls[0][7].regexPrepared,true);assert.ok(f.formatCalls[0][5].FORBID_TAGS.includes('custom-style'));
 let inputEvents=0;f.w.document.querySelector('#send_textarea').addEventListener('input',()=>inputEvents++);
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('#send_textarea').value,'察看门锁');assert.equal(inputEvents,1);assert.equal(f.generated.length,0);assert.equal(f.ctx.chat[0].mes,source);assert.equal(f.w.document.querySelector('.mes_text'),originalNode);assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
for(const mode of ['append','replace'])test('inline action mode '+mode+' changes draft without a confirmation modal',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),button=await openActions(f),d=f.w.document,input=d.querySelector('#send_textarea');input.value='已有草稿';
 button.getRootNode().querySelector('.tisya-action-mode-toggle').click();button.getRootNode().querySelector('[data-mode="'+mode+'"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.value,'已有草稿');assert.equal(f.generated.length,0);
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.value,mode==='append'?'已有草稿\n察看门锁':'察看门锁');assert.equal(d.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
for(const change of ['message','chat'])test('action refuses changed '+change+' after opening inline mode menu',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),button=await openActions(f),d=f.w.document;d.querySelector('#send_textarea').value='原草稿';button.getRootNode().querySelector('.tisya-action-mode-toggle').click();
 const feedback=button.getRootNode().querySelector('.tisya-action-feedback');
 if(change==='message')f.ctx.chat[0].mes='发生变化';else f.ctx.getCurrentChatId=()=> 'another-chat';
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#send_textarea').value,'原草稿');assert.equal(f.generated.length,0);assert.match(feedback.textContent,/变化|会话/);await f.w.happyDOM.abort();
});
test('direct send is an explicit mode and native submission occurs only after an action click',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),button=await openActions(f),d=f.w.document;button.getRootNode().querySelector('.tisya-action-mode-toggle').click();button.getRootNode().querySelector('[data-mode="send"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,0);assert.equal(d.querySelector('#send_textarea').value,'');
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.deepEqual(f.generated,[['tisya-native-send','察看门锁']]);assert.equal(d.querySelector('#send_textarea').value,'');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('direct send preserves a nonempty draft with inline feedback',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),button=await openActions(f),d=f.w.document;d.querySelector('#send_textarea').value='我的草稿';button.getRootNode().querySelector('.tisya-action-mode-toggle').click();button.getRootNode().querySelector('[data-mode="send"]').click();await f.w.happyDOM.whenAsyncComplete();button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#send_textarea').value,'我的草稿');assert.equal(f.generated.length,0);assert.match(button.getRootNode().querySelector('.tisya-action-feedback').textContent,/已有草稿/);await f.w.happyDOM.abort();
});
test('chat change closes the menu and stale actions cannot write into the next conversation',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true}),button=await openActions(f);f.ctx.chatId='b';f.handlers.chat();button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('#send_textarea').value,'');assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);f.w.happyDOM.abort();
});


test('holding a shadow UI button never opens the native long-press message menu',async()=>{
 const f=await setup(),d=f.w.document;await click(f,'menu');await click(f,'chat');const host=d.createElement('div'),shadow=host.attachShadow({mode:'open'}),button=d.createElement('button');button.textContent='挂坠';shadow.append(button);d.querySelector('.mes_text').append(host);button.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,clientX:20,clientY:20}));await new Promise(resolve=>setTimeout(resolve,700));assert.equal(d.querySelector('#tisya-overlay').open,false);d.dispatchEvent(new f.w.PointerEvent('pointerup',{bubbles:true}));await f.w.happyDOM.abort();
});

test('stopping a hung native generation releases history after host idle and a late result cannot unlock a new run',async()=>{
 const first=deferred(),second=deferred(),idle=deferred();let calls=0;const f=await setup({generateWait:()=>++calls===1?first.promise:second.promise,idleWait:()=>idle.promise}),d=f.w.document;
 try{
  await click(f,'next');assert.equal(calls,1);f.setGenerating(true);await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-tisya-action="next"]').disabled,true);
  f.setGenerating(false);idle.resolve();await f.w.happyDOM.whenAsyncComplete();const next=d.querySelector('[data-tisya-action="next"]');assert.equal(next.disabled,false);assert.match(f.errors.at(-1),/生成已停止/);
  await click(f,'next');assert.equal(calls,2);first.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,true);next.disabled=false;await click(f,'next');assert.equal(calls,2);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,false);await click(f,'more');await click(f,'msg-edit');assert(d.querySelector('.edit_textarea'),'history editing works after confirmed stop');
 }finally{idle.resolve();first.resolve();second.resolve();await f.w.happyDOM.abort();}
});

test('stopping generation options cancels the pending action without a late send',async()=>{
 const options=deferred(),f=await setup({optionsWait:()=>options.promise});
 try{await click(f,'next');assert.equal(f.generated.length,0);await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('[data-tisya-action="next"]').disabled,false);options.resolve({});await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,0);}finally{options.resolve({});await f.w.happyDOM.abort();}
});
test('stop during rollback persists the completed deletion before unlocking and reports the actual count',async()=>{
 const deletion=deferred(),f=await setup();let saves=0;f.ctx.chat.push({mes:'后文'});f.ctx.deleteMessage=async id=>{await deletion.promise;f.ctx.chat.splice(id,1);};f.ctx.saveChat=async()=>{saves++;};
 try{await click(f,'next');await f.emit('generation-stop');assert.equal(f.generated.length,0);deletion.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.chat.length,2);assert.equal(saves,2);assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/后续 1 条消息已恢复并保存/);assert.equal(f.w.document.querySelector('[data-tisya-action="next"]').disabled,false);}finally{deletion.resolve();await f.w.happyDOM.abort();}
});

test('a pending stream allows all dialog dismissals, reading, settings and native navigation without interrupting generation',async()=>{
 const stream=deferred(),f=await setup({generateWait:()=>stream.promise}),d=f.w.document;
 try {
  await click(f,'next');assert.equal(f.generated.length,1);assert.equal(d.querySelector('[data-tisya-action="next"]').disabled,true);
  for(const dismiss of ['close','backdrop','escape','cancel']){
   await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));await click(f,'continue-settings');const dialog=d.querySelector('#tisya-overlay');assert.equal(dialog.open,true);
   if(dismiss==='close')await click(f,'close');
   else if(dismiss==='backdrop')dialog.querySelector('.tisya-backdrop').click();
   else if(dismiss==='escape')d.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   else dialog.dispatchEvent(new f.w.Event('cancel',{cancelable:true}));
   await f.w.happyDOM.whenAsyncComplete();assert.equal(dialog.open,false,dismiss);
  }
  await click(f,'more');assert.equal(d.querySelector('[data-tisya-action="msg-read"]'),null);await click(f,'close');
  await click(f,'menu');await click(f,'continue-settings');d.querySelector('#tisya-continue-text').value='以后继续用这条';await click(f,'save-continue');assert.equal(f.ctx.extensionSettings.缇斯亚界面.继续用户消息,'以后继续用这条');
  await click(f,'menu');await click(f,'motion-toggle');assert.equal(f.ctx.extensionSettings.缇斯亚界面.动态效果,false);
  let opened=0;d.querySelector('#backgrounds-button .drawer-toggle').addEventListener('click',()=>opened++);await click(f,'drawer:backgrounds-button');assert.equal(opened,1);assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.generated.length,1);
  const next=d.querySelector('[data-tisya-action="next"]');next.disabled=false;await click(f,'next');assert.equal(f.generated.length,1);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  stream.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,false);
 } finally {stream.resolve();await f.w.happyDOM.abort();}
});

test('UI completions cannot release the history lock while generation options are pending',async()=>{
 const options=deferred();let calls=0;const f=await setup({optionsWait:()=>{calls++;return options.promise;}});
 try {
  await click(f,'next');assert.equal(calls,1);assert.equal(f.generated.length,0);
  await click(f,'more');await click(f,'close');await click(f,'menu');await click(f,'input-tools');assert.deepEqual(unexpectedErrors(f.errors),[]);
  await click(f,'next');assert.equal(calls,1);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  options.resolve({});await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,1);
 } finally {options.resolve({});await f.w.happyDOM.abort();}
});

test('late clipboard completion leaves a newly opened menu intact',async()=>{
 const copy=deferred(),f=await setup(),d=f.w.document;let copied;
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;await copy.promise;}});
 try {
  await click(f,'more');await click(f,'msg-copy');assert.equal(copied,'正文');
  await click(f,'close');await click(f,'menu');copy.resolve();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-overlay').open,false);assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');assert.deepEqual(unexpectedErrors(f.errors),[]);
 } finally {copy.resolve();await f.w.happyDOM.abort();}
});

test('pending history save allows menu dismissal and does not close a later panel',async()=>{
 const save=deferred(),f=await setup(),d=f.w.document;addHistory(f);f.ctx.saveChat=()=>save.promise;
 try {
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);
  await click(f,'close');await click(f,'menu');save.resolve();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-overlay').open,false);assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');assert.deepEqual(f.errors.filter(e=>!e.includes('当前宿主不支持逐条显示缓存')),[]);
 } finally {save.resolve();await f.w.happyDOM.abort();}
});

test('a stuck archive projection cannot retain the deletion lock after host deletion and save finish',async()=>{
 const sync=deferred();let hold=false;const f=await setup({nativePresets:true,configureContext:async(c,{window})=>{
  const create=window.fixture.createMatrixHost;window.fixture.createMatrixHost=options=>{const host=create(options);return {...host,async sync(...args){if(hold)await sync.promise;return host.sync(...args);}};};
 }});addHistory(f);hold=true;
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{sync.resolve();await f.w.happyDOM.abort();}
});

test('archive synchronization failure is not misreported as an incomplete deletion and leaves history usable',async()=>{
 let failSync=false;const f=await setup({nativePresets:true,configureContext:async(c,{window})=>{
  const create=window.fixture.createMatrixHost;window.fixture.createMatrixHost=options=>{const host=create(options);return {...host,async sync(...args){if(failSync)throw Error('档案服务离线');return host.sync(...args);}};};
 }});addHistory(f);failSync=true;
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.match(f.errors.at(-1),/消息删除流程已结束，但档案同步未完成：档案服务离线/);assert.doesNotMatch(f.errors.at(-1),/删除未完整完成/);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));
 }finally{await f.w.happyDOM.abort();}
});

test('chat save failure reports the exact partial deletion and releases only after rejection',async()=>{
 const f=await setup();addHistory(f);f.ctx.saveChat=async()=>{throw Error('磁盘写入失败');};
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.match(f.errors.at(-1),/已调用删除 1 条，但聊天保存失败：磁盘写入失败/);assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));
 }finally{await f.w.happyDOM.abort();}
});

test('a pending host deletion keeps history protected and a late completion releases it',async()=>{
 const deletion=deferred(),f=await setup();addHistory(f);const remove=f.ctx.deleteMessage;f.ctx.deleteMessage=async id=>{await deletion.promise;return remove(id);};
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,3);assert.equal(f.w.Tisya.operationState().label,'确认删除');
  await click(f,'next');assert.equal(f.ctx.chat.length,3);assert.match(f.errors.at(-1),/当前操作尚未结束：确认删除/);
  deletion.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.chat.length,2);assert.equal(f.w.Tisya.operationState(),null);
 }finally{deletion.resolve();await f.w.happyDOM.abort();}
});

 test('message toolbar supports only more, custom order, full expansion, and persists independently',async()=>{const f=await setup(),d=f.w.document;await click(f,'more');await click(f,'message-tools');await click(f,'message-tools-collapse');await click(f,'message-tools-save');assert.deepEqual([...d.querySelectorAll('.tisya-actions button')].map(x=>x.dataset.tisyaAction),['more']);await click(f,'more');assert.ok(d.querySelector('[data-tisya-action="msg-regen"]'));await click(f,'message-tools');await click(f,'message-tools-expand');const selects=[...d.querySelectorAll('#tisya-message-slots select')];selects[0].value='more';assert.equal(selects.length,9);selects.at(-1).value='regen';await click(f,'message-tools-save');assert.equal(d.querySelectorAll('.tisya-actions button').length,9);assert.equal(d.querySelector('.tisya-actions button').dataset.tisyaAction,'more');assert.equal(f.ctx.extensionSettings.缇斯亚界面.消息快捷栏[0],'more');assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});

test('an explicitly disabled engine rejects generation without reopening it or starting old tables',async()=>{
 const f=await setup({nativePresets:true});try{
  const id=f.ctx.chatMetadata.tisya_engine.chat_uid;assert.equal(f.w.Tisya.matrix.active(),true);f.ctx.chatMetadata.tisya_engine.enabled=false;
  await assert.rejects(f.handlers.before('normal'),/已停用/);
  const payload={messages:[{role:'user',content:'继续'}]};await assert.rejects(f.handlers.payload(payload),/已停用/);assert.throws(()=>JSON.stringify(payload));
  assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,false);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
 }finally{await f.w.happyDOM.abort();}
});
test('native edit focus places confirmation controls below the editor and exit restores them',async()=>{
 const f=await setup(),d=f.w.document,node=d.querySelector('#chat .mes'),block=node.querySelector('.mes_block'),header=d.createElement('div');header.className='ch_name';header.innerHTML='<div class="nested"><div class="mes_edit_buttons"><button class="mes_edit_done">保存</button><button class="mes_edit_cancel">取消</button></div></div>';block.prepend(header);
 const toolbar=header.querySelector('.mes_edit_buttons'),origin=toolbar.parentElement,text=node.querySelector('.mes_text');let saves=0;toolbar.querySelector('.mes_edit_done').onclick=()=>saves++;
 text.innerHTML='<textarea class="edit_textarea">原生草稿</textarea>';text.querySelector('textarea').focus();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(block.lastElementChild,toolbar);toolbar.querySelector('.mes_edit_done').click();assert.equal(saves,1);assert.equal(text.querySelector('textarea').value,'原生草稿');
 text.textContent='已保存';f.handlers.edited();await f.w.happyDOM.whenAsyncComplete();assert.equal(toolbar.parentElement,origin);
 text.innerHTML='<textarea class="edit_textarea">另一次草稿</textarea>';text.querySelector('textarea').focus();await f.w.happyDOM.whenAsyncComplete();assert.equal(block.lastElementChild,toolbar);
 await click(f,'menu');await click(f,'disable');assert.equal(toolbar.parentElement,origin);assert.equal(text.querySelector('textarea').value,'另一次草稿');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

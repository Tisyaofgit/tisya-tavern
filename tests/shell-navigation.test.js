import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as configCore from '../config/core.js';
import {messageCardCover} from '../message-cover.js';
import * as paragraphActions from '../paragraph-actions.js';
import {fixture as replyFixture} from './fixtures/journey-r4.cjs';
import {setup,selectFixtureChat,waitForShell,waitForFormatQuiet,unexpectedErrors,nativeMatrixPayload,click,settleIdentityRoute,pressRouteButton,bindMatrixPhoneFixture} from './shell-fixture.js';

test('welcome startup mounts the pet and functional sidebar without a world or persistence',async()=>{
 for(const welcome of [true,'existing']){const f=await setup({welcome}),d=f.w.document;
 try{
  assert.deepEqual(unexpectedErrors(f.errors),[]);
  assert.ok(f.w.phoneOptions,'pet was mounted after the display pipeline');
  assert.equal(f.w.displayPipeline.state().enabled,false);
  await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');
  await click(f,'settings-app');assert.match(d.querySelector('.tisya-page').textContent,/先打开一段会话/);await click(f,'home');await click(f,'contacts');assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  assert.equal(f.w.Tisya.configuration.read().format,1);assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}}
});

test('welcome to chat to welcome keeps sidebar alive and reads only the selected world display settings',async()=>{
 const f=await setup({welcome:true}),d=f.w.document;
 try{
  assert.deepEqual(unexpectedErrors(f.errors),[]);const pet=f.w.phoneOptions,shell=d.querySelector('#tisya-shell');
  f.ctx.characters=[{avatar:'a.png',name:'甲',chat:'a'},{avatar:'b.png',name:'乙',chat:'b'}];
  f.ctx.chatId='a';f.ctx.characterId=0;await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,true);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined,'read-only defaults are not saved');
  const config=configCore.emptyConfig(),world=configCore.defaultWorld();world.theme.nativeRegex=false;
  f.ctx.chatId='b';f.ctx.characterId=1;config.worlds[configCore.worldKey(f.ctx)]=world;f.ctx.extensionSettings.缇斯亚配置=config;
  const before=JSON.stringify(config);await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,false);
  f.ctx.chatId='a';f.ctx.characterId=0;await f.emit('chat');assert.equal(f.w.displayPipeline.state().enabled,true);
  f.ctx.chatId=undefined;f.ctx.characterId=undefined;await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,false);assert.deepEqual(f.w.displayPipeline.state().scripts,[]);
  await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(f.w.phoneOptions,pet);assert.equal(d.querySelector('#tisya-shell'),shell);
  assert.equal(d.querySelectorAll('#tisya-menu-trigger').length,1);
  assert.equal(JSON.stringify(f.ctx.extensionSettings.缇斯亚配置),before);
  assert.equal(f.w.Tisya.configuration.read().format,1);assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.generated.length,0);
 }finally{await f.w.happyDOM.abort();}
});
for(const initializedPhone of [true,false])test('native composer persists requirements separately and clears the draft before awaiting the reply: '+(initializedPhone?'explicitly initialized phone':'uninitialized phone stays absent'),async()=>{
 const f=await setup({mediaStorage:true,nativePresets:true});if(initializedPhone){await bindMatrixPhoneFixture(f);await f.w.Tisya.phone.initializeLife();}else assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);const d=f.w.document,input=d.querySelector('#tisya-contractor-input');input.value='请让角色主动回应';input.dispatchEvent(new f.w.Event('input'));d.querySelector('#send_textarea').value='递出礼物';
 await f.emit('before','normal',{},false);f.ctx.chat.push({is_user:true,mes:'递出礼物'});const payload=await nativeMatrixPayload(f,[{role:'user',content:'递出礼物'}]);await f.emit('payload',payload);
 assert(payload.messages.some(row=>row.role==='user'&&row.content.includes('[CURRENT_USER_INPUT]\n递出礼物')));assert.equal(payload.messages.filter(row=>row.content?.includes('<recent_situation>\n')).length,1);const requirements=payload.messages.filter(m=>m.role==='user'&&m.content.startsWith('{\"format\":\"tisya.turn-direction/1\"')),phones=payload.messages.filter(m=>m.role==='user'&&m.content.startsWith('{\"format\":\"tisya.phone-turn-input/1\"'));assert.equal(requirements.length,1);assert.equal(JSON.parse(requirements[0].content).text,'请让角色主动回应');assert.equal(phones.length,initializedPhone?1:0);if(initializedPhone)assert.equal(JSON.parse(phones[0].content).requestId,f.w.Tisya.phone.state().requestId);else{assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);}assert.equal(input.value,'');
 f.ctx.chat.push({is_user:false,mes:'角色接过礼物并回应'});await f.emit('generation-end');assert.equal(input.value,'');assert.equal(f.ctx.chat.at(-2).mes,'递出礼物');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});


test('Android immersive entry remains discoverable and invokes the persistent native toggle',async()=>{const f=await setup(),d=f.w.document;let enabled=false,calls=0;f.w.TauriTavernAndroidSystemUiBridge={setImmersiveFullscreenEnabled:v=>{enabled=v;},isImmersiveFullscreenEnabled:()=>enabled};const control=d.createElement('button');control.id='option_toggle_fullscreen';control.onclick=()=>{calls++;enabled=!enabled;};d.body.append(control);await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action=fullscreen]').getAttribute('aria-label'),'沉浸全屏');await click(f,'fullscreen');assert.equal(calls,1);assert.equal(enabled,true);await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action=fullscreen]').getAttribute('aria-label'),'退出沉浸全屏');await click(f,'fullscreen');assert.equal(enabled,false);await f.w.happyDOM.abort();});

test('legacy native shortcut is hidden without overwriting settings; advanced revision remains in More',async()=>{const f=await setup(),d=f.w.document;f.ctx.extensionSettings.缇斯亚界面={联系人分组:{},消息快捷栏:['regen','msg-native','more']};f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-tisya-action=msg-native]'),null);assert.deepEqual(f.ctx.extensionSettings.缇斯亚界面.消息快捷栏,['regen','msg-native','more']);await click(f,'more');assert(d.querySelector('[data-tisya-action=msg-revision]'));assert(!d.querySelector('[data-tisya-action=msg-native]'));await f.w.happyDOM.abort();});

test('candidate navigation has its own final row after message tools',async()=>{const f=await setup(),d=f.w.document;f.ctx.chat[0].swipes=['旧版','正文','新版'];f.ctx.chat[0].swipe_id=1;f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();const actions=d.querySelector('.tisya-actions'),tools=actions.querySelector('.tisya-message-tools'),versions=actions.querySelector('.tisya-candidate-row');assert(versions);assert.equal(actions.lastElementChild,versions);assert.equal(tools.querySelector('[data-tisya-action=candidate-prev]'),null);assert(tools.querySelector('[data-tisya-action=more]'));assert.equal(versions.querySelectorAll('button').length,3);assert.equal(versions.querySelector('[aria-label="当前候选"]').textContent,'2/3');assert.equal(versions.querySelector('[data-tisya-action=candidate-prev]').disabled,false);assert.equal(versions.querySelector('[data-tisya-action=candidate-next]').disabled,false);await f.w.happyDOM.abort();});

// happy-dom has no layout. Deliver a viewport sample only for the rows
// actually observed by the host, without exposing the per-card motion hooks.
function historyViewport(){
 const tracked=new Map();
 return {
  attach(w){
   w.IntersectionObserver=class{
    constructor(callback){this.callback=callback}
    observe(node){if(node.matches('#chat .mes'))tracked.set(node,this)}
    unobserve(node){if(tracked.get(node)===this)tracked.delete(node)}
    disconnect(){for(const [node,observer] of tracked)if(observer===this)tracked.delete(node)}
   };
  },
  async reveal(d){
   await waitForShell(()=>tracked.size===4&&d.querySelectorAll('#chat .tisya-message-visual').length===2,'tail mounted, older rows pending');
   const rows=[...d.querySelectorAll('#chat .mes')];
   assert.deepEqual(rows.map(n=>tracked.has(n)),[true,true,true,true,false,false]);
   for(const observer of new Set(tracked.values())){
    const entries=rows.filter(n=>tracked.get(n)===observer).map(target=>({target,isIntersecting:true}));
    observer.callback(entries,observer);
   }
  }
 };
}

test('candidate round trips refresh only the selected message and keep historical visual instances mounted',async()=>{
 const viewport=historyViewport();
 const f=await setup({realMessages:true,mediaStorage:true,configureContext:async(ctx,{window})=>{
  viewport.attach(window);
  ctx.chat=Array.from({length:6},(_,i)=>({mes:'历史正文 '+i,name:'甲',send_date:'history-'+i,is_user:i%2===0,is_system:false}));
  Object.assign(ctx.chat.at(-1),{mes:'新版',is_user:false,swipes:['旧版','新版'],swipe_id:1});
  window.document.querySelector('#chat').innerHTML=ctx.chat.map((m,i)=>`<div class="mes" mesid="${i}"><div class="mes_block"><div class="mes_text">${m.mes}</div><div class="mes_buttons"></div></div></div>`).join('');
 }});try{
  await viewport.reveal(f.w.document);
  await waitForShell(()=>f.w.document.querySelectorAll('#chat .tisya-message-visual').length===6,'initial historical visuals');
  await waitForShell(()=>Array.from({length:5},(_,i)=>f.formatCalls.some(call=>call[0]==='历史正文 '+i)).every(Boolean)&&f.formatCalls.some(call=>call[0]==='新版'),'initial historical body formatting');
  const nodes=[...f.w.document.querySelectorAll('#chat .mes')],historyHosts=nodes.slice(0,-1).map(n=>n.querySelector('.tisya-message-visual'));
  await waitForFormatQuiet(f);
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};f.formatCalls.length=0;
  await click(f,'candidate-prev');await click(f,'candidate-next');await click(f,'candidate-prev');await new Promise(resolve=>setTimeout(resolve,90));
  assert.equal(f.ctx.chat.at(-1).mes,'旧版');assert.equal(refreshes,0,'candidate selection must not re-read global display rules');
  historyHosts.forEach((host,i)=>assert.equal(nodes[i].querySelector('.tisya-message-visual'),host,'other history stays mounted'));
  assert(f.formatCalls.every(call=>!String(call[0]).includes('历史正文')),'no historical body is reformatted during candidate round trips: '+JSON.stringify(f.formatCalls.map(call=>call[0])));
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('page navigation keeps historical visuals mounted and a no-op chat exit does not refresh display rules',async()=>{
 const viewport=historyViewport();
 const f=await setup({realMessages:true,mediaStorage:true,configureContext:async(ctx,{window})=>{
  viewport.attach(window);
  ctx.chat=Array.from({length:6},(_,i)=>({mes:'导航历史 '+i,name:'甲',send_date:'navigation-'+i,is_user:i%2===0,is_system:false}));
  window.document.querySelector('#chat').innerHTML=ctx.chat.map((m,i)=>`<div class="mes" mesid="${i}"><div class="mes_block"><div class="mes_text">${m.mes}</div><div class="mes_buttons"></div></div></div>`).join('');
 }});try{
  await viewport.reveal(f.w.document);
  await waitForShell(()=>f.w.document.querySelectorAll('#chat .tisya-message-visual').length===6,'navigation historical visuals');
  await waitForShell(()=>Array.from({length:6},(_,i)=>f.formatCalls.some(call=>call[0]==='导航历史 '+i)).every(Boolean),'navigation historical body formatting');
  const nodes=[...f.w.document.querySelectorAll('#chat .mes')],hosts=nodes.map(n=>n.querySelector('.tisya-message-visual'));
  await waitForFormatQuiet(f);
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};f.formatCalls.length=0;
  await click(f,'menu');assert(f.w.document.querySelector('#tisya-settings-home'));
  await click(f,'chat');assert.equal(f.w.document.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);
  await click(f,'chat');
  assert.equal(refreshes,0,'navigation and a repeated chat exit must not re-read display rules');
  hosts.forEach((host,i)=>assert.equal(nodes[i].querySelector('.tisya-message-visual'),host,'navigation retains every mounted historical view'));
  assert.equal(f.formatCalls.length,0,'navigation must not reformat message bodies');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('closing a reader during its first paint prevents a stale mount without refreshing display rules',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true});try{
  await waitForShell(()=>f.w.document.querySelector('#chat .tisya-message-visual'),'reader source visual');
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};
  const root=f.w.document.querySelector('#chat .tisya-message-visual').shadowRoot;
  assert.equal(root.querySelector('[data-orb=chapters]'),null);
  await f.w.Tisya.worldDrawer.open('chapters');
  const chapter='.tisya-world-panel [data-chapter-floor]';
  await waitForShell(()=>f.w.document.querySelector(chapter),'chapter link');
  f.w.document.querySelector(chapter).click();
  const close=f.w.document.querySelector('#tisya-overlay [data-tisya-action="close"]');assert(close,'lightweight reader sheet appears first');close.click();
  await f.w.happyDOM.whenAsyncComplete();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(f.w.document.querySelector('.tisya-reader'),null,'closed reader cannot mount after its paint wait');
  assert.equal(refreshes,0,'reader opening does not re-read all display rules');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('direct candidate jump edits the selected native text and deletes only selected version',async()=>{const f=await setup(),d=f.w.document;const m=f.ctx.chat[0];m.swipes=Array.from({length:11},(_,i)=>'版本'+(i+1));m.swipe_id=0;m.mes=m.swipes[0];f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();await click(f,'candidate-picker');d.querySelector('#tisya-candidate-select').value='10';await click(f,'candidate-select');assert.equal(m.swipe_id,10);assert.equal(m.mes,'版本11');await click(f,'more');await click(f,'msg-edit');assert.equal(d.querySelector('.edit_textarea').value,'版本11');d.querySelector('.edit_textarea').remove();f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();await click(f,'candidate-picker');assert.equal(d.querySelector('#tisya-candidate-select').value,'10');await click(f,'candidate-delete');await click(f,'candidate-delete-confirm');assert.equal(m.swipes.length,10);assert.equal(m.mes,'版本10');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();});

test('production initializer wires asynchronous message cache without disabling the shell',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true});try{f.ctx.chat[0].mes=replyFixture();await f.emit('updated',0);await waitForShell(()=>f.w.document.querySelector('#chat .tisya-message-visual')?.shadowRoot.querySelector('.story')?.textContent.includes('门开了'),'asynchronous message visual content');const visual=f.w.document.querySelector('#chat .tisya-message-visual');assert(visual);assert.match(visual.shadowRoot.querySelector('.story').textContent,/门开了/);assert.equal(visual.shadowRoot.querySelector('#cover').getAttribute('src'),messageCardCover(f.ctx,f.ctx.chat[0],avatar=>f.w.fixture.getThumbnailUrl('avatar',avatar)));await click(f,'menu');assert(f.w.document.querySelector('#tisya-settings-home'));assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);}finally{await f.w.happyDOM.abort();}
});
test('production long-press More saves manual order and keeps copy reachable',async()=>{
 const f=await setup(),d=f.w.document,node=d.querySelector('#chat .mes_text');node.textContent='正文';
 const press=async()=>{node.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,pointerId:1,isPrimary:true,clientX:80,clientY:120}));await new Promise(r=>setTimeout(r,600));};
 const menuButton=label=>[...d.querySelectorAll('#tisya-paragraph-menu button')].find(b=>b.textContent===label);
 await press();menuButton('更多').click();await f.w.happyDOM.whenAsyncComplete();menuButton('配置长按菜单').click();await f.w.happyDOM.whenAsyncComplete();
 const selects=[...d.querySelectorAll('#tisya-longpress-slots select')];assert.equal(selects.length,paragraphActions.LONG_PRESS_TOOLS.length);selects.forEach(s=>s.value='');selects[0].value='edit';selects[1].value='copy-source';selects[2].value='more';await click(f,'longpress-save');
 assert.deepEqual([...f.ctx.extensionSettings.缇斯亚界面.长按菜单],['edit','copy-source','more']);await press();assert.deepEqual([...d.querySelectorAll('#tisya-paragraph-menu button')].map(b=>b.textContent),['手工编辑','复制原消息','更多','关闭']);assert.deepEqual(f.errors.filter(e=>!e.includes('当前宿主不支持逐条显示缓存')),[]);await f.w.happyDOM.abort();
});
test('production display route saves the real host loading field without replacing history',async()=>{
 const f=await setup(),before=JSON.stringify(f.ctx.chat);try{await click(f,'menu');await click(f,'display-cache');const root=f.w.document.querySelector('#tisya-chat-loading'),press=text=>[...root.querySelectorAll('button')].find(n=>n.textContent===text).click();press('设为 10 条');press('保存');await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.fixture.power_user.chat_truncation,10);assert.equal(JSON.stringify(f.ctx.chat),before);assert.match(root.textContent,/已保存，下次进入会话生效/);assert.deepEqual(unexpectedErrors(f.errors),[]);}finally{await f.w.happyDOM.abort();}
});

test('settings has one destination per entry and discovers later native drawers',async()=>{
 const f=await setup(),d=f.w.document,extra=d.createElement('div');extra.className='drawer';extra.innerHTML='<button class="drawer-toggle"><i class="drawer-icon" title="新增扩展"></i></button><div class="drawer-content"><input value="kept"></div>';d.querySelector('#top-settings-holder').append(extra);
 await click(f,'menu');const menu=d.querySelector('#tisya-settings-home'),actions=[...menu.querySelectorAll('.tisya-settings-links [data-tisya-action]')].map(n=>n.dataset.tisyaAction);assert.equal(new Set(actions).size,actions.length);
 for(const obsolete of ['contacts','drawer:rightNavHolder','drawer:persona-management-button','cache-clear','memory','chat-all','section:mcp'])assert.equal(menu.querySelector(`[data-tisya-action="${obsolete}"]`),null);
 const entry=[...menu.querySelectorAll('button')].find(n=>n.getAttribute('aria-label')==='新增扩展');assert(entry);let opened=0;extra.querySelector('.drawer-toggle').onclick=()=>opened++;entry.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,1);assert.equal(extra.querySelector('input').value,'kept');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('groups use stable native IDs; inline management does not load a chat',async()=>{
 const f=await setup(),d=f.w.document;f.ctx.groups=[{id:'g:1',name:'同名群',members:['a.png'],chats:['chat-1'],chat_id:'chat-1'},{id:'g2',name:'同名群',members:['b.png'],chats:['chat-2'],chat_id:'chat-2'}];let reads=0;f.ctx.openGroupChat=async(id,file)=>{reads++;f.ctx.groupId=id;f.ctx.chatId=file;};
 await click(f,'groups');assert.equal(d.querySelectorAll('.tisya-group-row').length,2);await click(f,'group-menu:g%3A1');assert.equal(d.querySelectorAll('.tisya-directory-inline').length,1);assert.equal(d.querySelector('#tisya-overlay').open,false);await click(f,'group-edit:g%3A1');assert.equal(f.w.characterGroupTarget.id,'g:1');assert.equal(reads,0);assert.equal(f.ctx.chatId,'a');assert(d.querySelector('.tisya-group-row'));
 await click(f,'group-open:g2');assert.equal(reads,1);assert.equal(f.ctx.groupId,'g2');assert.equal(f.ctx.chatId,'chat-2');assert.equal(d.querySelector('.tisya-group-row'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('cache drafts block page and phone navigation until saved or discarded',async()=>{
 const f=await setup(),d=f.w.document;await click(f,'menu');await click(f,'display-cache');const input=d.querySelector('[aria-label="首批消息条数"]');input.value='17';await click(f,'home');assert.equal(d.querySelector('[aria-label="首批消息条数"]'),input);f.w.phoneOptions.onOpenApp('通信');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[aria-label="首批消息条数"]'),input);assert.equal(f.w.fixture.power_user.chat_truncation,100);
 assert.equal(d.querySelectorAll('[role=dialog][aria-label="保存未完成的修改"]').length,1);[...d.querySelectorAll('.tisya-unsaved-prompt button')].find(n=>n.textContent==='保存并切换').click();await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('.tisya-home'));assert.equal(f.w.fixture.power_user.chat_truncation,17);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('native API editor opens from clean configuration and preserves unsaved tags',async()=>{
 const f=await setup(),d=f.w.document;try{await click(f,'menu');await click(f,'settings-tab:api');let root=d.querySelector('#tisya-settings-app');let opens=0;d.querySelector('#ai-config-button .drawer-toggle').onclick=()=>opens++;const manage=[...root.querySelectorAll('button')].find(n=>n.textContent==='连接与模型');manage.click();await f.w.happyDOM.whenAsyncComplete();assert(root.isConnected);const openCount=opens;await pressRouteButton(f,root,'回复格式');const input=[...root.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');input.value='storyReply';input.dispatchEvent(new f.w.Event('input'));[...root.querySelectorAll('button')].find(n=>n.textContent==='连接与模型').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opens,openCount);assert.equal(root.querySelectorAll('[role=dialog]').length,1);assert.equal(input.value,'storyReply');[...root.querySelectorAll('.tisya-unsaved-prompt button')].find(n=>n.textContent==='继续编辑').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opens,openCount);assert.equal(input.isConnected,true);}finally{await f.w.happyDOM.abort();}
});
test('home settings invokes the menu; menu rename and pin persist with native names unchanged',async()=>{
 const f=await setup(),d=f.w.document;d.querySelector('.tisya-home-rail-bottom [data-tisya-action="menu"]').click();await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('#tisya-settings-home').textContent.includes('游玩偏好'));assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(d.querySelector('#tisya-overlay').open,false);await click(f,'home');
 d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-rename');d.querySelector('#tisya-directory-name').value='我喜欢的故事';await click(f,'directory-save');assert.match(d.querySelector('[data-home-chat]').textContent,/我喜欢的故事/);assert.equal(f.ctx.characters[0].name,'同名');assert.equal(f.ctx.chat[0].mes,'正文');
 d.querySelectorAll('.tisya-home-role>summary .tisya-home-menu')[1].click();await click(f,'directory-pin');assert.match(d.querySelector('.tisya-home-role-open').dataset.tisyaAction,/card:1/);assert.equal(d.querySelector('.tisya-home-form-note'),null);assert.equal(d.querySelector('.tisya-home-profile small').textContent,'用户入口 ↗');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('late host autoload leaves home visible, while choosing a row still opens exact chat',async()=>{
 const f=await setup(),d=f.w.document;const home=d.querySelector('.tisya-home');selectFixtureChat(f,0,'loaded-later');await f.emit('chat');assert(d.querySelector('.tisya-home')===home,'late host autoload replaced or closed the home');let selections=0;f.ctx.selectCharacterById=async(id,o)=>{selections++;selectFixtureChat(f,id,o.chatFile);await f.emit('chat');};
 d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>!d.querySelector('.tisya-home'),'selected chat leaves home');assert.equal(selections,1);assert(!d.querySelector('.tisya-home'),'home remains open');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('deletion requires confirmation and checks the native result instead of assuming success',async()=>{
 const f=await setup(),d=f.w.document;d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-delete');assert.equal(d.querySelector('#tisya-overlay').open,false);assert.match(d.querySelector('.tisya-directory-inline').textContent,/永久删除/);assert(d.querySelector('[data-tisya-action="directory-delete-confirm"]'));await click(f,'directory-delete-confirm');assert.match(f.errors.at(-1),/会话仍在/);assert(d.querySelector('[data-home-chat]'));await f.w.happyDOM.abort();
});

test('directory menus toggle in their own row, remain nonmodal, edit in place and dismiss with Escape',async()=>{
 const f=await setup(),d=f.w.document;try{
 const role=d.querySelector('.tisya-home-role'),arrow=role.querySelector('.tisya-home-menu');role.open=false;
 arrow.click();assert.equal(d.querySelector('#tisya-overlay').open,false);assert(role.querySelector('summary>.tisya-directory-inline'));assert.equal(arrow.getAttribute('aria-expanded'),'true');
 await click(f,'directory-rename');assert(role.querySelector('#tisya-directory-name'));await click(f,'directory-back');await click(f,'directory-group');assert(role.querySelector('#tisya-directory-group-name'));await click(f,'directory-back');await click(f,'directory-delete');assert(role.querySelector('.tisya-directory-warning'));await click(f,'directory-back');
 arrow.click();assert.equal(d.querySelector('.tisya-directory-inline'),null);assert.equal(arrow.getAttribute('aria-expanded'),'false');
 arrow.click();const other=d.querySelectorAll('.tisya-home-role .tisya-home-menu')[1];other.click();assert.equal(d.querySelectorAll('.tisya-directory-inline').length,1);assert.equal(arrow.getAttribute('aria-expanded'),'false');
 d.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(d.querySelector('.tisya-directory-inline'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});
test('detached inline edit is rejected instead of saving against a stale row',async()=>{
 const f=await setup(),d=f.w.document;try{
 d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-rename');d.querySelector('#tisya-directory-name').value='迟到保存';
 const stale=d.querySelector('[data-tisya-action="directory-save"]');d.querySelector('.tisya-directory-inline').remove();d.querySelector('.tisya-page').append(stale);stale.click();await f.w.happyDOM.whenAsyncComplete();assert.match(f.errors.at(-1),/目录页面已变化/);assert.equal(d.querySelector('#tisya-overlay').open,false);
 }finally{await f.w.happyDOM.abort();}
});


test('user message exposes reroll-next, preserves draft guard and sends edited comparison only once',async()=>{
 let f,payload;f=await setup({nativePresets:true,configureContext:ctx=>{ctx.chat[0].is_user=true;},generateWait:async()=>{await f.emit('before','normal',{},false);payload=await nativeMatrixPayload(f,[{role:'user',content:f.ctx.chat[0].mes}]);await f.emit('payload',payload);await f.emit('generation-end');}});
 await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
 await click(f,'more');await click(f,'msg-edit');f.ctx.chat[0].mes='改成停下来等他';await f.emit('edited',0);f.w.document.querySelector('.edit_textarea').remove();await f.emit('updated',0);await f.w.happyDOM.whenAsyncComplete();
 const regen=f.w.document.querySelector('[data-tisya-action=regen]');assert.equal(regen.disabled,false);assert.equal(regen.getAttribute('aria-label'),'重投下一条');
 f.w.document.querySelector('#send_textarea').value='没发送';await click(f,'regen');assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/草稿/);f.w.document.querySelector('#send_textarea').value='';
 await click(f,'regen');await waitForShell(()=>f.generated.length===1,'Matrix reroll starts: '+JSON.stringify(f.errors));await waitForShell(()=>payload&&f.w.Tisya.operationState()===null,'Matrix reroll payload completes: '+JSON.stringify(f.errors));assert.equal(f.generated.length,1,JSON.stringify(f.errors));assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);assert.ok(payload,'generation must reach payload; errors: '+JSON.stringify(f.errors));assert.deepEqual(JSON.parse(payload.messages.find(row=>typeof row.content==='string'&&row.content.startsWith('{')&&row.content.includes('user-rewrite-material')).content),{kind:'user-rewrite-material',previous:'正文',current:'改成停下来等他'});assert.deepEqual(payload.messages.slice(-3,-1).map(row=>row.content.match(/^\[([A-Z._]+)\]/)?.[1]),['COMMIT.READY','PREPARE_STEP']);assert.equal(payload.messages.at(-1).role,'user');assert.match(payload.messages.at(-1).content,/^开始响应吧。\n[\s\S]*完整的<reply>闭合块以结束。$/);
 await click(f,'next');await waitForShell(()=>f.generated.length===2&&f.w.Tisya.operationState()===null,'next Matrix request completes: '+JSON.stringify(f.errors));assert.equal(f.generated.length,2);assert.doesNotMatch(JSON.stringify(payload),/user-rewrite-material/);assert.equal(f.ctx.chat.length,1);await f.w.happyDOM.abort();
});

test('all settings entry points reuse one page, preserve search and discover a drawer installed while open',async()=>{
 const f=await setup(),d=f.w.document;try{
 await click(f,'menu');const page=d.querySelector('#tisya-settings-home'),input=page.querySelector('input');input.value='世界书';input.oninput();
 f.w.phoneOptions.onOpenApp('设置');await f.w.happyDOM.whenAsyncComplete();await click(f,'menu');assert.equal(d.querySelector('#tisya-settings-home'),page);assert.equal(page.querySelector('input'),input);assert.equal(input.value,'世界书');assert.equal(d.querySelectorAll('#tisya-settings-home').length,1);assert.equal(d.querySelector('#tisya-overlay').open,false);
 const extra=d.createElement('div');extra.id='late-plugin';extra.className='drawer';extra.innerHTML='<button class="drawer-toggle"><i class="drawer-icon" title="后装扩展"></i></button><div class="drawer-content"></div>';d.querySelector('#top-settings-holder').append(extra);await click(f,'menu');assert.equal(d.querySelector('#tisya-settings-home'),page);assert.equal(page.querySelector('input').value,'世界书');const search=page.querySelector('input');search.value='';search.oninput();assert(page.querySelector('[data-tisya-action="drawer:late-plugin"]'));
 for(const action of ['role-library','group-library','drawer:WI-SP-button','drawer:ai-config-button'])assert.equal(page.querySelectorAll(`[data-tisya-action="${action}"]`).length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('settings and identity headers return directly to current chat without changing its contents',async()=>{const f=await setup(),d=f.w.document,history=JSON.stringify(f.ctx.chat),chatId=f.ctx.chatId;await click(f,'menu');for(const route of ['settings-app','user-identity']){await click(f,route);await settleIdentityRoute(f);const back=route==='user-identity'?d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn'):d.querySelector('.tisya-sub-header [data-tisya-action="chat"]');assert(back);assert.equal(back.textContent,route==='user-identity'?'收起':'聊天 ›');back.click();await f.w.happyDOM.whenAsyncComplete();await f.w.identityPanel?.settled();assert(route==='user-identity'?d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden:!d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),JSON.stringify({errors:f.errors,identity:f.w.identityPanel?.state?.(),status:d.querySelector('.tisya-identity-status')?.textContent}));assert.equal(f.ctx.chatId,chatId);assert.equal(JSON.stringify(f.ctx.chat),history);await click(f,'menu');}assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});

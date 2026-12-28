import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatKey} from '../engine/controller.mjs';
import {setup,selectFixtureChat,waitForShell,unexpectedErrors,nativeMatrixPayload,click,deferred,pressRouteButton,unsavedDialog,bindMatrixPhoneFixture} from './shell-fixture.js';

test('pet life entry initializes the selected Matrix profile in the original phone frame',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);
  assert.equal(f.w.phoneOptions.getLifeDesktop().apps[0].id,'home');
  assert.equal(f.w.phoneOptions.onOpenApp('life:wallet'),true);await f.w.happyDOM.whenAsyncComplete();
  // The production Matrix bridge uses IndexedDB tasks outside Happy DOM's scheduler.
  for(let i=0;i<300&&!d.querySelector('#tisya-phone-host-slot iframe')&&!f.errors.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
  const frame=d.querySelector('#tisya-phone-host-slot iframe');assert.ok(frame,JSON.stringify(f.errors));assert.equal(new URL(frame.src).searchParams.get('app'),'wallet');assert.equal(new URL(frame.src).searchParams.get('chat'),chatKey(f.ctx));
  const service=await f.w.Tisya.phone.service(),life=service.readLife();assert.equal(life.state.wallet.accounts[0].balance,12345);assert.equal(life.binding.carrier.id,'a.png');assert.equal(life.binding.character.entityId,'ui-person');assert.equal(f.w.phoneOptions.getLifeDesktop().apps.length,2);const after=await f.w.Tisya.matrix.readDatabase();assert.equal(after.state.tables.T_DYN_CURRENCY_BALANCES.cash.values.balance,123.45);assert.equal(Object.keys(after.state.tables.T_DYN_CURRENCY_BALANCES).length,1);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});


test('canonical phone history events refresh the cached phone without legacy metadata',async()=>{
 const f=await setup({mediaStorage:true});
 try{
  await bindMatrixPhoneFixture(f);const service=await f.w.Tisya.phone.service();await f.w.Tisya.phone.initializeLife();
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);
  assert.equal(service.readLife().state.wallet.accounts[0].balance,12345);
  f.ctx.chat.push({is_user:true,mes:'下一时点'});
  const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'tisya-phone-later-balance',changes:[{tableId:'T_DYN_CURRENCY_BALANCES',recordId:'cash',values:{balance:100}}]});
  await service.refresh();assert.equal(service.readLife().state.wallet.accounts[0].balance,10000);
  f.ctx.chat.pop();await f.emit('deleted');
  for(let i=0;i<100&&service.readLife().state.wallet.accounts[0].balance!==12345&&!f.errors.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(service.readLife().state.wallet.accounts[0].balance,12345);
  assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.T_DYN_CURRENCY_BALANCES.cash.values.balance,123.45);
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('automatic phone history drops only superseded reads and reconciles the latest candidate once',async()=>{
 const release=deferred(),started=deferred(),seen=[];let armed=false;
 const f=await setup({configureContext:async(_ctx,{window})=>{
  const create=window.fixture.createPhoneTurnHost;
  window.fixture.createPhoneTurnHost=options=>{
   const phone=create(options);
   return {...phone,async reconcile(){
    if(!armed)return phone.reconcile();
    seen.push(options.getContext().chat.at(-1).mes);
    if(seen.length===1){started.resolve();await release.promise;throw Object.assign(Error('过期读取'),{code:'CHAT_CHANGED'});}
    if(seen.length===3)throw Object.assign(Error('读取失败仍报告'),{code:'CHAT_CHANGED'});
   }};
  };
 }});
 try{
  armed=true;
  const select=async text=>{f.ctx.chat.at(-1).mes=text;await f.emit('swiped',0);};
  await select('第一版');await waitForShell(()=>seen.length===1,'first automatic phone read');await started.promise;
  await select('第二版');await select('第三版');release.resolve();
  await waitForShell(()=>seen.length===2,'latest automatic phone read');
  assert.deepEqual(seen,['第一版','第三版']);assert.deepEqual(unexpectedErrors(f.errors),[]);
  await select('第四版');await waitForShell(()=>f.errors.includes('读取失败仍报告'),'current history error');
  assert.deepEqual(unexpectedErrors(f.errors),['读取失败仍报告']);
 }finally{release.resolve();await f.w.happyDOM.abort();}
});

test('history events preserve the automatically bound engine without initializing absent phone rows',async()=>{
 const f=await setup();
 try{
  for(const event of ['edited','deleted','swiped','chat'])await f.emit(event);
  await new Promise(resolve=>setTimeout(resolve,30));
  const database=await f.w.Tisya.matrix.peekDatabase();assert(database);
  assert.equal(database.state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

async function dirtySettingsForPhoneNavigation(f){
 await click(f,'menu');await click(f,'settings-app');
 const page=f.w.document.querySelector('#tisya-settings-app');
 await pressRouteButton(f,page,'回复格式');
 const body=[...page.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');
 body.value='phone_navigation_draft';body.dispatchEvent(new f.w.Event('input',{bubbles:true}));
 return {page,body,before:f.w.Tisya.configuration.read()};
}

test('direct phone opening waits for the settings leave decision and cancellation keeps the draft',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,body,before}=await dirtySettingsForPhoneNavigation(f);
  const opening=f.w.Tisya.phone.open();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected,'phone must not replace settings before confirmation');
  assert.equal(d.querySelector('#tisya-phone-host-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert.equal(await opening,false);assert(page.isConnected);assert.equal(body.value,'phone_navigation_draft');
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('direct phone close waits for the settings leave decision and only hides after confirmed discard',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,before}=await dirtySettingsForPhoneNavigation(f);
  const closing=f.w.Tisya.phone.close();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected,'a Promise is not leave permission');
  await pressRouteButton(f,unsavedDialog(f),'放弃修改');
  assert.equal(await closing,true);assert.equal(d.querySelector('#tisya-settings-app'),null);
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('life setup entry retains the boolean dispatch contract while awaiting the settings leave decision',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,body,before}=await dirtySettingsForPhoneNavigation(f);
  assert.equal(f.w.phoneOptions.onOpenApp('life:setup'),true);
  await f.w.happyDOM.whenAsyncComplete();assert(page.isConnected);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert(page.isConnected);assert.equal(body.value,'phone_navigation_draft');
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('phone desk enters from pet and archives actual selected identities without changing the chat or narrative forms',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);const before=structuredClone(f.ctx.chat.map(m=>m.mes));
  assert.equal(f.w.phoneOptions.onOpenApp('life:desk'),true);
  await waitForShell(()=>d.querySelector('#tisya-phone-desk')?.shadowRoot,'phone desktop');
  const desk=d.querySelector('#tisya-phone-desk').shadowRoot;
  assert(d.querySelector('dialog#tisya-device[open] #tisya-phone-desk'));assert(!d.querySelector('.tisya-page #tisya-phone-desk'));
  assert.equal(d.querySelector('#tisya-device').dataset.frame,'gem');
  const click=async name=>{
   const item=[...desk.querySelectorAll('button')].find(n=>n.textContent===name);
   assert.ok(item,'missing '+name+' '+desk.querySelector('main').textContent.slice(-200));item.click();
   await waitForShell(()=>!desk.querySelector('main').hasAttribute('aria-busy'),name);
  };
  await click('通讯录');assert.match(desk.querySelector('main').textContent,/UI世界/);
  await click('初始化填表');assert.match(desk.querySelector('main').textContent,/本人/);
  await click('确认入档');assert.match(desk.querySelector('output').textContent,/已更新/);
  const db=await f.w.Tisya.matrix.readDatabase();
  assert.ok(Object.values(db.state.tables.X_PHONE_DIRECTORY).some(r=>r.values.name==='界面角色'));
  assert.equal(db.state.tables.T_CHAR_DOSSIER['ui-person'].values.manifest,'角色介绍。');
  assert.deepEqual(f.ctx.chat.map(m=>m.mes),before);
  // A repeated notification for the same active chat is not a navigation.
  selectFixtureChat(f,f.ctx.characterId,'different-phone-story');
  await f.emit('chat');assert.equal(!!d.querySelector('#tisya-phone-desk'),false);
 }finally{await f.w.happyDOM.abort()}
});

test('phone deferred SMS reaches the actual final payload once, without changing the final instruction',async()=>{
 const f=await setup({nativePresets:true,configureContext:c=>{c.characters[c.characterId].avatar='port.png';c.characters[c.characterId].name='阿青'}});
 try{
  const desk=f.w.eval('deskService()');
  const id=desk.catalog.contacts[0].key;
  await desk.defer('builtin/sms',id,'渡口见_CANARY','main');
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'去渡口。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'去渡口。'}]);
  await f.emit('payload',payload);
  assert.equal(payload.messages.filter(x=>x.content.includes('渡口见_CANARY')).length,1);
  assert.equal(payload.messages.filter(x=>x.content.includes('[手机随正文]')).length,1);
  assert.doesNotMatch(payload.messages.at(-1).content,/渡口见_CANARY|handset/);
  f.ctx.chat.push({is_user:false,mes:'<reply><body>1 潮水退去。</body><extra><handset><sms>明天见。</sms></handset><cells/></extra><archive/><actions/></reply>'});
  await f.emit('generation-end');
  const host=f.w.Tisya.matrix;
  const list=await host.listTurnReviews();
  const pending=list.reviews.findLast(r=>r.status==='pending');
  assert.ok(pending);
  assert.equal((await desk.messages('builtin/sms',id)).rows.length,1);
  const result=await host.confirmTurn({...pending,contextKey:list.contextKey,expectedRevision:list.revision});
  assert.equal(result.status,'confirmed');
  await f.w.happyDOM.whenAsyncComplete();
  let rows;
  for(let i=0;i<8;i++){
   rows=(await desk.messages('builtin/sms',id)).rows;
   if(rows.length>1)break;
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(rows.at(-1).text,'明天见。');
 }finally{await f.w.happyDOM.abort()}
});

test('phone automation fires one selected batch and one planner after review and never during native preparation',async()=>{
 const f=await setup({nativePresets:true,configureContext:c=>{c.characters[c.characterId].avatar='port.png';c.characters[c.characterId].name='阿青'}});
 try{
  const calls=[],config=f.w.configurationHost;
  config.connections=()=>[{id:'profile:port'},{id:'profile:plan'}];
  config.phoneRequest=async({route,messages})=>{
   calls.push(route.connection);
   assert.equal(messages.length,23);
   if(route.connection==='profile:port')return '<reply><handset><sms>潮退了，来吧。</sms></handset></reply>';
   assert.doesNotMatch(JSON.stringify(messages),/SEALED_CANARY/);
   return '<reply><plan>{"主线":"航线","章节":[{"章名":"初航","目标":"取票","分拍":["候船","出发"],"高潮":"风暴","转向":"返航"}],"伏笔":[],"人物":[],"局势":"PLAN_PRIVATE","引导":"门前有一把伞。"}</plan></reply>';
  };
  const desk=f.w.eval('deskService()'),id=desk.catalog.contacts[0].key;
  await desk.saveRoute('profile:port','');
  const {options,token}=await desk.companion.preferences();
  await desk.companion.configure({...options,every:1,planEvery:1,guide:true,intent:'寻找航线',planner:{connection:'profile:plan',model:''}},token);
  await desk.defer('builtin/sms',id,'SEALED_CANARY','aux');
  await f.emit('before','normal',{},false);f.ctx.chat.push({is_user:true,mes:'我在等船。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'我在等船。'}]);await f.emit('payload',payload);
  assert.doesNotMatch(JSON.stringify(payload.messages),/SEALED_CANARY/);
  f.ctx.chat.push({is_user:false,mes:'<reply><body>1 潮退了。</body><extra><cells/></extra><archive/><actions/></reply>'});
  await f.emit('generation-end');
  const host=f.w.Tisya.matrix,list=await host.listTurnReviews(),pending=list.reviews.findLast(r=>r.status==='pending');
  assert.deepEqual(calls,[]);assert.ok(pending);
  await host.confirmTurn({...pending,contextKey:list.contextKey,expectedRevision:list.revision});
  await waitForShell(()=>calls.length===2,'both requests');
  await f.w.happyDOM.whenAsyncComplete();
  let status;
  for(let i=0;i<10;i++){
   status=await desk.companion.preferences();if(status.plan)break;
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(status.plan?.主线,'航线');
  assert.equal(status.queue,0);
  assert.deepEqual(calls,['profile:port','profile:plan']);
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'等雨停。'});
  const next=await nativeMatrixPayload(f,[{role:'user',content:'等雨停。'}]);await f.emit('payload',next);
  const all=JSON.stringify(next.messages);
  assert.match(all,/门前有一把伞/);assert.doesNotMatch(all,/PLAN_PRIVATE|SEALED_CANARY/);
  await f.emit('generation-end');assert.equal(calls.length,2);
 }finally{await f.w.happyDOM.abort()}
});

test('the extension phone shortcut opens the actual private thread without a request and acknowledges it on screen',async()=>{
 const f=await setup({mediaStorage:true,configureContext:c=>{c.characters[c.characterId].avatar='port.png';c.characters[c.characterId].name='阿青'}});
 try{
  const desk=f.w.eval('deskService()'),id=desk.catalog.contacts[0].key,app='builtin/sms';
  const draft=await desk.media();
  draft.profile.device='letter';await desk.saveMedia(draft);
  await desk.record(app,id,'〔拍一拍〕\n〔语音｜8秒〕CANARY语音','in');
  assert.ok(await desk.inbox());
  const host=f.w.Tisya.matrix;
  const before=await host.readPhoneIndicator(desk.mediaKeys[1].slice(5),{});
  assert.deepEqual(before,{device:'letter',unread:true});
  const doc=f.w.document;
  await f.w.Tisya.worldDrawer.open('extras');
  await doc.querySelector('[data-entry=phone]').onclick();
  await doc.querySelector('[data-entry=handset]').onclick();
  await waitForShell(()=>doc.querySelector('#tisya-phone-desk')?.shadowRoot?.querySelector('.tisya-phone-media-pat'),'private thread');
  const view=doc.querySelector('#tisya-phone-desk').shadowRoot;
  assert.equal(view.querySelector('.tisya-phone-media-pat').textContent,'阿青 拍了拍你');
  assert.match(view.querySelector('.tisya-phone-voice-play').textContent,/8″/);
  assert.ok(view.querySelector('.tisya-phone-media-face img'));
  await waitForShell(()=>!view.querySelector('main')?.hasAttribute('aria-busy'),'acknowledged thread');
  assert.equal(await desk.inbox(),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

test('the actual last story rail opens the same SMS and clears its private bubble on read',async()=>{
 const {fixture}=await import('./fixtures/journey-r4.cjs');
 const f=await setup({realMessages:true,mediaStorage:true,configureContext:c=>{c.characters[c.characterId].avatar='a.png';c.characters[c.characterId].name='阿青'}});
 try{
  const d=f.w.document;f.ctx.chat[0].mes=fixture();await f.emit('updated',0);
  const pin=()=>d.querySelector('#chat .tisya-message-visual')?.shadowRoot.querySelector('.tisya-pendant-dock>.tisya-phone-desk-pin');
  await waitForShell(pin,'current communication device');
  const service=f.w.eval('deskService()'),id=service.catalog.contacts[0].key;
  await service.record('builtin/sms',id,'CANARY_new','in');
  await waitForShell(()=>pin()?.querySelector('span'),'new message hint');
  assert.doesNotMatch(pin().outerHTML,/CANARY_new|阿青/);
  pin().click();
  await waitForShell(()=>d.querySelector('#tisya-phone-desk')?.shadowRoot.querySelector('.thread')?.textContent.includes('CANARY_new'),'real thread');
  await waitForShell(()=>pin()&&!pin().querySelector('span'),'read receipt');
  assert.equal(await service.inbox(),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

test('the visible review drawer opens private SMS on first expansion and leaves the device unread',async()=>{
 const f=await setup({mediaStorage:true,configureContext:c=>{c.characters[c.characterId].avatar='a.png';c.characters[c.characterId].name='阿青'}});
 try{
  const desk=f.w.eval('deskService()'),id=desk.catalog.contacts[0].key;
  await desk.record('builtin/sms',id,'CANARY_private','in');
  const root=f.w.document.querySelector('.tisya-turn-review');
  await waitForShell(()=>!root.hidden,'visible review notice');
  root.querySelector('.tisya-review-notice').click();
  root.querySelector('.tisya-review-tabs button:nth-child(2)').click();
  const fold=root.querySelector('.tisya-phone-archive');
  assert.doesNotMatch(fold.textContent,/CANARY_private/);fold.open=true;
  await waitForShell(()=>fold.querySelector('button'),'contact in phone archive');
  fold.querySelector('button').click();
  await waitForShell(()=>fold.textContent.includes('CANARY_private'),'archived private text');
  root.querySelector('.tisya-review-tabs button').click();
  assert.doesNotMatch(fold.textContent,/CANARY_private/);
  assert.ok(await desk.inbox());assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

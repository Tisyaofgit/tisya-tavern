import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXTENSION_PREFERENCE_TABLE} from '../extension-preferences.mjs';
import {baseline as matrixBaseline} from '../engine/config.mjs';
import {readMatrixDefinition} from '../tables/books.js';
import {setup,unexpectedErrors,click,routeButton,settleIdentityRoute,pressRouteButton,unsavedDialog,bindMatrixPhoneFixture} from './shell-fixture.js';

// These route regressions execute index.js with the actual Matrix identity UI,
// identity service and story-identity service. Only native host persistence and
// worldbook storage are in-memory fixtures; they never touch a user's data.
async function setupIdentityRoute({empty=false,persistSettings,cold=false,matrix=true,welcome=false,nativePresets=false,configureContext=null}={}){
 const books=cold?{}:{基点书:[{uid:0,name:'【角色】原角色',content:'原角色的完整设定',enabled:false}]};
 let bookWrites=0;
 const bookHelper={
  getWorldbookNames:async()=>Object.keys(books),
  getWorldbook:async name=>structuredClone(books[name]),
  createWorldbook:async(name,entries)=>{bookWrites++;books[name]=entries.map((entry,uid)=>({...entry,uid}));return true;},
  updateWorldbookWith:async(name,update)=>{bookWrites++;books[name]=update(structuredClone(books[name])).map((entry,uid)=>({...entry,uid:entry.uid??uid}));},
  getCharWorldbookNames:async()=>({primary:'',additional:[]})
 };
 const f=await setup({bookHelper,persistSettings,welcome,nativePresets,configureContext,nativeIdentity:{
  active:empty?'':'tisya-native-a',name1:empty?'用户':'原身份',
  chatCompletionSettings:{prompts:matrix?structuredClone(matrixBaseline.prompts):[],preset_settings_openai:matrix?'Tisya':'Other'},
  powerUserSettings:{
   personas:empty?{}:{'tisya-native-a':'原身份','tisya-native-b':'另一身份'},
   persona_descriptions:empty?{}:{'tisya-native-a':{description:'原心愿',connections:[]},'tisya-native-b':{description:'另一身份的心愿',connections:[]}},
   persona_description:'原心愿'
  }
 }});
 f.ctx.loadWorldInfo=async name=>Object.hasOwn(books,name)
  ?{entries:Object.fromEntries(books[name].map(entry=>[entry.uid,{...entry,comment:entry.name}]))}
  :structuredClone(f.nativeBooks.get(name)??{entries:{}});
 if(!cold){
  const config=f.w.Tisya.configuration.read();
  config.story={...config.story,userMode:'generic',userBinding:null,userName:'',play:{choices:{W:[]}}};
  await f.w.Tisya.configuration.save(config);
  await f.w.Tisya.matrix.ensureDatabase();const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'identity-route-fixture',changes:[
   {tableId:'T_CHAR_DOSSIER',recordId:'route-character',values:{name:'原角色',manifest:'原角色的完整设定'}},
   {tableId:'T_SYS_ENTITIES',recordId:'route-character',values:{kind:'character',origin_record_ref:'route-origin'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'route-origin',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'route-character',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'route-character',reference_kind:'record',resolution_status:'resolved'}}
  ]});
 }
 return {...f,books,bookWrites:()=>bookWrites};
}
function editIdentityField(f,selector,value,event='input'){
 const node=f.w.document.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity '+selector);assert(node,`missing identity field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event(event,{bubbles:true}));return node;
}
function assistantCreationRoot(f){
 const shadow=f.w.document.querySelector('#tisya-assistant-slot .tisya-assistant-app')?.shadowRoot;
 const page=shadow?.querySelector('.tisya-matrix-identity');
 assert(page?.querySelector('[data-database-creation]'),'the production assistant must mount the actual Matrix creation page');
 assert.equal(shadow.querySelector('.tisya-tables'),null,'creation must not mount the retired table setup');return page;
}
function editCreationField(f,page,selector,value,event='input'){
 const node=page.querySelector(selector);assert(node,`missing creation field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event(event,{bubbles:true}));return node;
}
async function openIdentityFromSettings(f){
 await click(f,'menu');await click(f,'settings-app');
 await pressRouteButton(f,f.w.document.querySelector('#tisya-settings-app'),'用户身份');
 const page=f.w.document.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
 assert(page?.classList.contains('tisya-matrix-identity'),'the production route must mount the actual Matrix identity page');return page;
}
test('cold-start without a chat opens unified identity and routes creation to the independent world start without writing',async()=>{
 const f=await setupIdentityRoute({cold:true,matrix:false,empty:true,welcome:true,nativePresets:true}),d=f.w.document;
 try{
  const native=structuredClone(f.ctx.powerUserSettings);
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');
  assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);
  assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  await click(f,'menu');await click(f,'user-identity');await settleIdentityRoute(f);
  let page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));
  assert(page.querySelector('[data-database-identity]'));assert(page.querySelector('[data-source-books]'));
  assert.equal(page.querySelector('[data-role-create]'),null);assert.equal(page.querySelector('[data-database-creation]'),null);
  assert(page.querySelector('.tisya-identity-content'));assert.equal(page.querySelectorAll('.tisya-settings-actions').length,1);
  assert.equal(page.querySelector('.tisya-user'),null);assert.equal(page.querySelector('[data-identity-preset-notice]'),null);
  assert.deepEqual(f.books,{});assert.equal(f.bookWrites(),0);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  let requests=0;f.w.configurationHost.request=async()=>{requests++;throw Error('无聊天不得调用模型');};
  await pressRouteButton(f,page,'前往缇斯亚助手创建人物');
  const seed=d.querySelector('#tisya-world-seed-slot .tisya-world-seed');assert(seed);
  assert(seed.querySelector('textarea[aria-label="我的世界点子"]'));
  assert.equal(d.querySelector('#tisya-assistant-slot'),null);assert.equal(requests,0);
  assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(f.ctx.powerUserSettings,native);assert.equal(f.bookWrites(),0);
  await pressRouteButton(f,seed,'返回');
  await click(f,'user-identity');await settleIdentityRoute(f);page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('cold-start source selection opens the production assistant and archives reviewed fields before binding the saved character',async()=>{
 const f=await setupIdentityRoute({cold:true,matrix:false,nativePresets:true}),d=f.w.document;
 try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);
  const history=structuredClone(f.ctx.chat),native=structuredClone(f.ctx.powerUserSettings);
  const original='初次角色是河口旅人。\n原文与 {{user}} 保留。';
  f.books.首次基点=[{uid:7,name:'【角色】初次角色',content:original,enabled:false}];
  const originalBook=structuredClone(f.books.首次基点),requests=[];
  f.w.configurationHost.request=async(task,text)=>{requests.push({task,input:JSON.parse(text)});return '<reply><task/><anchor phase="before"/><title>初次角色</title><body>1 初次角色是河口旅人。</body><anchor phase="after"/><extra/><cells>【人物原点档案／1】\n1 显示名称：初次角色\n20 公开身份：河口旅人</cells><vars/><archive/><actions/></reply>';};
  const before=await f.w.Tisya.matrix.readDatabase();let page=await openIdentityFromSettings(f);
  editIdentityField(f,'[data-role-book]','首次基点','change');await settleIdentityRoute(f);
  editIdentityField(f,'[data-source-entry]','7','change');await settleIdentityRoute(f);
  assert.match(page.querySelector('[data-simple-core-field=content]').value,/原文与 \{\{user\}\} 保留/);
  await pressRouteButton(f,page,'交给缇斯亚助手提炼');page=assistantCreationRoot(f);
  assert.equal(page.querySelector('[data-creation-kind]').value,'character');
  assert.equal(page.querySelector('[data-creation-persona]').checked,false);
  assert.equal(page.querySelector('[data-creation-book]').value,'首次基点');
  await pressRouteButton(f,page,'生成表单草稿');assert(page.querySelector('[data-creation-draft]'),page.textContent);
  assert.equal(requests.length,1);assert.equal(requests[0].task,'tableGenesis');
  assert.equal(requests[0].input.source.book,'首次基点');assert.equal(requests[0].input.source.uid,7);assert.equal(requests[0].input.source.content,original);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before,'generating and reviewing never commit');assert.deepEqual(f.books.首次基点,originalBook);assert.equal(f.bookWrites(),0);
  editCreationField(f,page,'[data-creation-key=public_identity]','核对后的河口旅人');
  editCreationField(f,page,'[data-creation-confirm]',true,'change');await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('.tisya-settings-actions [role="alert"]'),null,page.textContent);
  const after=await f.w.Tisya.matrix.readDatabase(),dossiers=Object.entries(after.state.tables.T_CHAR_DOSSIER),[dossierId,dossier]=dossiers[0];
  assert.equal(dossiers.length,1);assert.equal(dossier.values.name,'初次角色');assert.equal(dossier.values.public_identity,'核对后的河口旅人');assert.equal(Object.hasOwn(dossier.values,'manifest'),false);assert.equal(dossier.states.manifest??'unset','unset');
  assert.equal(f.books.首次基点.length,1);assert.equal(f.books.首次基点[0].uid,7);assert.equal(f.books.首次基点[0].enabled,false);assert.equal(f.bookWrites(),1);
  const definition=readMatrixDefinition(f.books.首次基点[0]);assert.equal(definition.kind,'character');assert.equal(definition.source.entry.content,original);
  assert.equal(definition.matrix.binding.dossierId,dossierId);assert.equal(definition.matrix.changes.find(row=>row.tableId==='T_CHAR_DOSSIER').values.public_identity,'核对后的河口旅人');
  assert.equal(f.w.Tisya.configuration.read().story.userBinding,null,'saving a definition does not choose the player character');
  assert.equal(routeButton(page,'保存').disabled,true);await f.w.creationPanel.saveDraft();assert.equal(f.bookWrites(),1);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),after);
  assert.deepEqual(f.ctx.chat,history);assert.deepEqual(f.ctx.powerUserSettings,native);
  page=await openIdentityFromSettings(f);editIdentityField(f,'[data-avatar-mode]','bound','change');
  editIdentityField(f,'[data-role-entry]',dossierId,'change');await settleIdentityRoute(f);await pressRouteButton(f,page,'保存');
  const saved=f.w.Tisya.configuration.read(),binding=saved.story.userBinding;
  assert.equal(saved.story.userMode,'bound');assert.equal(binding.database,true);assert.equal(binding.dossierId,dossierId);
  await pressRouteButton(f,page,'返回');const reopen=d.querySelector('[data-tisya-action="user-identity"]');assert(reopen,'identity entry must remain available after closing the world drawer');reopen.click();await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert.equal(page.querySelector('[data-role-entry]').value,binding.dossierId);
  assert.equal(Object.keys((await f.w.Tisya.matrix.readDatabase()).state.tables.T_CHAR_DOSSIER).length,1);
  assert.deepEqual(f.w.Tisya.configuration.read().story.userBinding,binding);assert.deepEqual(f.ctx.powerUserSettings,native);assert.equal(requests.length,1);assert.equal(f.bookWrites(),1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('manual preset navigation protects identity edits and does not reactivate Tisya until plugin enable',async()=>{
 const f=await setupIdentityRoute({cold:true,nativePresets:true}),d=f.w.document;
 try{
  f.presetHost.manager.selectPreset('0');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');
  let opened=0;d.querySelector('#ai-config-button .drawer-toggle').onclick=()=>opened++;
  const page=await openIdentityFromSettings(f);editIdentityField(f,'[data-identity-wish]','尚未保存的心愿');
  routeButton(page,'打开预设设置').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,0);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert.equal(opened,0);
  assert.equal(page.querySelector('[data-identity-wish]').value,'尚未保存的心愿');
  routeButton(page,'打开预设设置').click();await f.w.happyDOM.whenAsyncComplete();await pressRouteButton(f,unsavedDialog(f),'放弃修改');
  assert.equal(opened,1);assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('cold-start identity omits retired origin recovery and preserves existing native and form data',async()=>{
 const f=await setupIdentityRoute({cold:true,nativePresets:true}),d=f.w.document;
 try{
  const original=structuredClone(f.ctx.powerUserSettings),page=await openIdentityFromSettings(f),before=await f.w.Tisya.matrix.readDatabase();
  assert.equal(page.querySelector('[data-legacy-origins]'),null);
  assert.equal(page.querySelector('[data-origin-reviewed]'),null);
  assert.equal([...page.querySelectorAll('button')].some(b=>/核对未完成的原点绑定/.test(b.textContent)),false);
  assert(page.querySelector('[data-identity-wish]'));assert(page.classList.contains('tisya-matrix-identity'));
  assert.deepEqual(f.ctx.powerUserSettings,original);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('explicit retired origin target cannot invoke the removed recovery adapter or write either data owner',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  const ref={book:'旧原点书',originId:'origin-a',id:'person-a',rev:3},before=await f.w.Tisya.matrix.readDatabase(),native=structuredClone(f.ctx.powerUserSettings);
  assert.equal(f.w.tableService.previewIdentityOrigin,undefined);
  f.w.requestedOrigin=ref;await f.w.eval('openIdentity(window.requestedOrigin)');await settleIdentityRoute(f);
  const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(page.classList.contains('tisya-matrix-identity'));assert.equal(page.querySelector('.tisya-user'),null);
  assert.equal(f.w.tableService.previewIdentityOrigin,undefined);assert.equal(page.querySelector('[data-legacy-origins]'),null);assert.equal(page.querySelector('[data-origin-reviewed]'),null);
  assert.deepEqual(f.ctx.powerUserSettings,native);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{
  const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');if(page)await pressRouteButton(f,page,'取消修改');
  f.w.eval('clearNotebook()');await f.w.happyDOM.abort();
 }
});

test('identity keeps native editing available when the existing database cannot be read and never creates old tables',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const id=f.ctx.chatMetadata.tisya_engine.chat_uid;await f.matrixStorage.set(id,undefined);
  await click(f,'menu');await click(f,'user-identity');await settleIdentityRoute(f);const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));assert(page.querySelector('[data-identity-wish]'));
  assert.match(page.querySelector('[data-database-identity]').textContent,/暂不可读/);
  assert(routeButton(page,'原生身份管理'));assert.equal(page.getAttribute('aria-busy'),'false');
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(await f.matrixStorage.get(id),undefined);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route saves mixed profile, wish and story binding through its only save and reads them back',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document,history=structuredClone(f.ctx.chat),chatId=f.ctx.chatId;
 try{
  await click(f,'menu');await click(f,'settings-app');let settings=d.querySelector('#tisya-settings-app');
  await pressRouteButton(f,settings,'回复格式');
  const body=[...settings.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');
  body.value='identity_route_body';body.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  await pressRouteButton(f,settings,'游玩体验');
  assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity'),null);assert(body.isConnected);
  await pressRouteButton(f,unsavedDialog(f),'保存并切换');
  await pressRouteButton(f,settings,'用户身份');
  let page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(page?.classList.contains('tisya-matrix-identity'));
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);
  assert.equal(f.w.Tisya.configuration.read().tags.body,'identity_route_body');
  assert.deepEqual([...page.querySelectorAll('button')].filter(node=>node.textContent.includes('保存')).map(node=>node.textContent),['保存']);
  const beforeNative=structuredClone(f.ctx.powerUserSettings),beforeConfig=f.w.Tisya.configuration.read();
  editIdentityField(f,'[data-identity-name]','改后的身份');
  editIdentityField(f,'[data-identity-wish]','混改后的完整心愿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','bound','change');
  editIdentityField(f,'[data-role-entry]','route-character','change');await settleIdentityRoute(f);
  assert.deepEqual(f.ctx.powerUserSettings,beforeNative);assert.deepEqual(f.w.Tisya.configuration.read(),beforeConfig);
  await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('[role=alert]'),null,page.querySelector('[role=alert]')?.textContent);
  const saved=f.w.Tisya.configuration.read();
  assert.equal(f.ctx.powerUserSettings.personas['tisya-native-a'],'改后的身份');
  assert.equal(f.ctx.powerUserSettings.persona_descriptions['tisya-native-a'].description,'混改后的完整心愿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'混改后的完整心愿');
  assert.deepEqual(saved.story.play.choices.W,['W00','W07']);
  assert.equal(saved.story.userMode,'bound');assert.deepEqual(saved.story.userBinding,{database:true,entityId:'route-character',dossierId:'route-character'});
  assert.equal(saved.story.userName,'原角色');assert.equal(f.bookWrites(),0);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);
  page=await openIdentityFromSettings(f);
  assert.equal(page.querySelector('[data-identity-name]').value,'改后的身份');
  assert.equal(page.querySelector('[data-identity-wish]').value,'混改后的完整心愿');
  assert.equal(page.querySelector('[data-wish-option="W00"]').checked,true);
  assert.equal(page.querySelector('[data-avatar-mode]').value,'bound');assert.equal(page.querySelector('[data-role-entry]').value,'route-character');
  assert.equal(f.ctx.chatId,chatId);assert.deepEqual(f.ctx.chat,history);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route cancels a staged persona switch and all mixed changes without writing them',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  let page=await openIdentityFromSettings(f);
  const beforeNative=structuredClone(f.ctx.powerUserSettings),beforeConfig=f.w.Tisya.configuration.read(),beforeMetadata=structuredClone(f.ctx.chatMetadata),beforeDatabase=await f.w.Tisya.matrix.readDatabase();
  const hero=d.querySelector('.tisya-world-panel .tm-hero');
  assert.equal(hero.querySelector('small').textContent,'当前身份');
  assert.equal(hero.querySelector('strong').textContent,'原身份');
  assert.equal(hero.querySelector('span').textContent,'通用');
  editIdentityField(f,'[data-identity-picker]','tisya-native-b','change');await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);
  assert.equal(f.w.fixture.user_avatar,'tisya-native-a');assert.deepEqual(f.ctx.chatMetadata,beforeMetadata);
  assert.equal(hero.querySelector('small').textContent,'待切换身份');
  assert.equal(hero.querySelector('strong').textContent,'另一身份');
  editIdentityField(f,'[data-identity-name]','不应保存的名称');
  editIdentityField(f,'[data-identity-wish]','不应保存的心愿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','ensemble','change');
  assert.equal(hero.querySelector('span').textContent,'场外导演模式');
  assert.equal(hero.querySelector('strong').textContent,'不应保存的名称');
  editIdentityField(f,'[data-role-entry]','route-character','change');await settleIdentityRoute(f);
  editIdentityField(f,'[data-role-field="public_identity"]','不应保存的公开身份');
  routeButton(page,'前往缇斯亚助手创建人物').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-assistant-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert(page.isConnected);
  assert.equal(page.querySelector('[data-role-field="public_identity"]').value,'不应保存的公开身份');
  await pressRouteButton(f,page,'取消修改');
  assert.deepEqual(f.ctx.powerUserSettings,beforeNative);assert.deepEqual(f.w.Tisya.configuration.read(),beforeConfig);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),beforeDatabase);
  assert.deepEqual(f.ctx.chatMetadata,beforeMetadata);assert.equal(f.w.fixture.user_avatar,'tisya-native-a');assert.equal(f.bookWrites(),0);
  assert.equal(hero.querySelector('small').textContent,'当前身份');
  assert.equal(hero.querySelector('strong').textContent,'原身份');
  assert.equal(hero.querySelector('span').textContent,'通用');
  assert.equal(page.querySelector('[data-identity-picker]').value,'tisya-native-a');assert.equal(page.querySelector('[data-identity-name]').value,'原身份');
  assert.equal(page.querySelector('[data-identity-wish]').value,'原心愿');assert.equal(page.querySelector('[data-wish-option="W00"]').checked,false);
  assert.equal(page.querySelector('[data-avatar-mode]').value,'generic');assert.equal(page.querySelector('[data-role-entry]').value,'');assert.equal(page.querySelector('[data-role-edit]'),null);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);
  page=await openIdentityFromSettings(f);assert.equal(page.querySelector('[data-identity-picker]').value,'tisya-native-a');
  assert.equal(page.querySelector('[data-identity-wish]').value,'原心愿');assert.equal(page.querySelector('[data-avatar-mode]').value,'generic');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route preserves an empty-registry wish on stay and failed leave-save, then saves and leaves on retry',async()=>{
 let failSave=false;
 const f=await setupIdentityRoute({empty:true,persistSettings:async()=>{if(failSave)throw Error('模拟宿主保存失败');return true;}}),d=f.w.document;
 try{
  let page=await openIdentityFromSettings(f);
  editIdentityField(f,'[data-identity-wish]','无身份注册表的心愿草稿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','ensemble','change');
  const chat=()=>d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn').click();
  chat();await f.w.happyDOM.whenAsyncComplete();
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert(page.isConnected);
  assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');
  chat();await f.w.happyDOM.whenAsyncComplete();failSave=true;
  await pressRouteButton(f,unsavedDialog(f),'保存并切换');
  const failed=unsavedDialog(f);assert.match(failed.querySelector('[role="alert"]').textContent,/模拟宿主保存失败/);
  assert(page.isConnected);assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');assert.deepEqual(f.ctx.powerUserSettings.personas,{});
  failSave=false;await pressRouteButton(f,failed,'保存并切换');
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);
  assert.equal(f.ctx.powerUserSettings.persona_description,'无身份注册表的心愿草稿');
  assert.deepEqual(f.w.Tisya.configuration.read().story.play.choices.W,['W00','W07']);
  assert.equal(f.w.Tisya.configuration.read().story.userMode,'ensemble');
  page=await openIdentityFromSettings(f);assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(page.querySelector('[data-avatar-mode]').value,'ensemble');assert.equal(f.bookWrites(),0);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});


function editExtensionField(f,selector,value){
 const node=f.w.document.querySelector('#tisya-story-resources '+selector);assert(node,`missing presentation field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event('input',{bubbles:true}));return node;
}

test('identity production route owns presentation fields in its scroll region and saves both through one footer',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);
  // Startup has already installed world-wide defaults. A new identity may
  // add its own preference, but must never rewrite another scope's rows.
  const prefs=async()=>structuredClone((await f.w.Tisya.matrix.readDatabase()).state.tables[EXTENSION_PREFERENCE_TABLE]??{});
  const original=await prefs();
  assert.ok(Object.values(original).some(r=>r.values.view_id==='forum'&&r.values.source_plan&&!r.values.owner_ref));
  assert.equal(Object.values(original).some(r=>r.values.world_ref==='tisya-world-ui'&&r.values.owner_ref==='ui-person'),false);
  let page=await openIdentityFromSettings(f);
  const content=page.querySelector('.tisya-identity-content'),presentation=d.querySelector('#tisya-story-resources');
  assert(content.contains(presentation),'all same-page fields must scroll above the common footer');
  assert.equal(page.querySelectorAll('.tisya-settings-actions').length,1);
  assert.deepEqual([...page.querySelectorAll('button')].filter(node=>node.textContent==='保存').map(node=>node.textContent),['保存']);
  page.querySelector('[data-contractor-wish]').open=true;
  page.querySelector('[data-wish-original="W00"]').open=true;
  editIdentityField(f,'[data-identity-wish]','同时保存论坛偏好的心愿');
  const fold=presentation.querySelector('[data-identity-presentation]'),count=presentation.querySelector('[data-extension-count]');
  assert(fold.contains(count));assert(!fold.open);fold.open=true;count.focus();
  assert.equal(d.activeElement,count);
  editExtensionField(f,'[data-extension-count]','2');assert.equal(d.activeElement,count,'typing must not detach the editor');
  editExtensionField(f,'[data-extension-count]','3');editExtensionField(f,'[data-extension-enabled]',true);
  assert.deepEqual(await prefs(),original,'typing does not write any presentation record');
  await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('[role=alert]'),null,page.querySelector('[role=alert]')?.textContent);
  assert(page.querySelector('[data-contractor-wish]').open);
  assert(page.querySelector('[data-wish-original="W00"]').open);
  assert.equal(page.querySelectorAll('[data-wish-original][open]').length,1);
  assert.equal(f.ctx.powerUserSettings.persona_descriptions['tisya-native-a'].description,'同时保存论坛偏好的心愿');
  const saved=await prefs(),added=Object.keys(saved).filter(id=>!Object.hasOwn(original,id));
  assert.equal(added.length,1);
  const values=saved[added[0]].values;
  assert.equal(values.view_id,'forum');assert.equal(values.generate_count,3);assert.equal(values.enabled,true);
  assert.equal(values.owner_ref,'ui-person');assert.equal(values.world_ref,'tisya-world-ui');
  const previous={...saved};delete previous[added[0]];
  assert.deepEqual(previous,original,'all other settings remain identical');
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);page=await openIdentityFromSettings(f);
  assert.equal(page.querySelector('[data-extension-count]').value,'3');assert.equal(page.querySelector('[data-extension-enabled]').checked,true);
  assert.equal(page.querySelector('[data-identity-wish]').value,'同时保存论坛偏好的心愿');assert.deepEqual(await prefs(),saved,'reopening does not duplicate rows');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('presentation-only edits participate in the identity route leave prompt and common cancel without writing',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);const page=await openIdentityFromSettings(f),before=await f.w.Tisya.matrix.readDatabase();
  editExtensionField(f,'[data-extension-count]','9');
  const opening=f.w.Tisya.phone.open();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected);assert.equal(d.querySelector('#tisya-phone-host-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert.equal(await opening,false);
  assert.equal(page.querySelector('[data-extension-count]').value,'9');
  await pressRouteButton(f,page,'取消修改');
  assert.equal(page.querySelector('[data-extension-count]').value,'');
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button.tw-fold-btn').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('world identity expands in the drawer scrollport and reports clipped content without editing the draft',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  const drawer=f.w.Tisya.worldDrawer;
  await drawer.open('identity');await drawer.ready();
  const main=d.querySelector('.tisya-world-panel[data-tool=identity]>main');
  const page=main.querySelector('.tisya-world-embedded-config.tisya-matrix-identity');
  const form=page.querySelector('.tisya-identity-content'),footer=page.querySelector('.tisya-settings-actions');
  assert(form.querySelector('#tisya-story-resources'));
  assert.equal(f.w.getComputedStyle(page).height,'auto');
  assert.equal(f.w.getComputedStyle(page).maxHeight,'none');
  assert.equal(f.w.getComputedStyle(page).overflow,'visible');
  assert.equal(f.w.getComputedStyle(form).overflow,'visible');
  assert.equal(f.w.getComputedStyle(footer).position,'sticky');
  assert(form.querySelector('.tisya-identity-profile-column [data-contractor-wish]'));
  assert(form.querySelector('.tisya-identity-binding-column [data-identity-advanced]'));
  assert(form.querySelector('.tisya-identity-heading [data-identity-create]'));
  const scope=form.querySelector('[data-identity-scopes] summary small');
  assert.equal(scope.textContent,'本聊天');
  editIdentityField(f,'[data-identity-scope=global]',true,'change');assert.equal(scope.textContent,'2 项');
  editIdentityField(f,'[data-identity-scope=global]',false,'change');
  const books=form.querySelector('[data-identity-books]');
  assert(books);assert.match(books.querySelector('summary small').textContent,/^已启用 \d+ 本$/);
  assert.equal(form.querySelectorAll('[data-phone-world-entry]').length,1);
  const before=drawer.requestLeave();
  for(const name of ['identity-tools','identity-scopes','contractor-wish','identity-advanced'])form.querySelector('[data-'+name+']').open=true;
  // happy-dom has no layout engine. Supply the measured heights from the host regression.
  Object.defineProperties(page,{clientHeight:{value:800,configurable:true},scrollHeight:{value:1626}});
  assert.deepEqual(drawer.report().identity.layout,{clippedPx:826,overflowPx:0,openSections:form.querySelectorAll('details[open]').length});
  Object.defineProperty(page,'clientHeight',{value:1626});
  assert.equal(drawer.report().identity.layout.clippedPx,0);
  assert.deepEqual(drawer.requestLeave(),before);
  await drawer.close();assert.equal(drawer.report().identity,undefined);
 }finally{await f.w.happyDOM.abort();}
});

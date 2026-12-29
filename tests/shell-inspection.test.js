import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../layout.js';
import {fixture as replyFixture} from './fixtures/journey-r4.cjs';
import {setup,waitForShell,unexpectedErrors,click,pressRouteButton} from './shell-fixture.js';

test('message display check stays read-only while generation runs and copies only diagnostic facts',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  const source=d.querySelector('#chat .mes_text');
  source.innerHTML='<div class="TH-render"><pre><code>PRIVATE_CARD_SOURCE</code></pre><div class="TH-collapse-code-block-button">显示前端代码块</div></div>';
  f.ctx.chat[0].mes='PRIVATE_CHAT_TEXT';
  const sourceBefore=source.outerHTML,chatBefore=structuredClone(f.ctx.chat),databaseBefore=await f.w.Tisya.matrix.readDatabase();
  let copied;Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;}});
  f.setGenerating(true);await click(f,'more');await click(f,'msg-display-check');
  await waitForShell(()=>JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent).archiveLinkInspection.schema==='tisya.archive-link-diagnostic/1','archive link diagnostic completion');
  const report=JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent);
  assert.equal(report.runtime.state,'code-only');assert.equal(report.counts.codeToggles,1);
  assert.equal(report.version,layout.VERSION);assert.equal(report.runtime.activeIframeCount,0);
  assert.equal(report.archiveLinkInspection.schema,'tisya.archive-link-diagnostic/1',JSON.stringify(f.errors));assert.equal(report.archiveLinkInspection.available,true);assert.equal(report.archiveLinkInspection.message.uidPresent,true);assert.equal(report.archiveLinkInspection.identity.sourceReady,true);
  await click(f,'msg-display-check-copy');assert.deepEqual(JSON.parse(copied),report);
  assert.doesNotMatch(copied,/PRIVATE_CARD_SOURCE|PRIVATE_CHAT_TEXT/);
  assert.equal(source.outerHTML,sourceBefore);assert.deepEqual(f.ctx.chat,chatBefore);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),databaseBefore);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('a late runtime inspection cannot overwrite a newer sheet or copy an old message report',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRuntimeDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');
  d.querySelector('[data-tisya-action="msg-display-check"]').click();
  await Promise.resolve();
  assert.equal(started,true);
  assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();
  await click(f,'more');
  finish({status:'unavailable'});
  await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);
  assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});

test('changing the selected candidate during runtime inspection invalidates the copied report',async()=>{
 let finish;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRuntimeDiagnostic=async()=>waiting;
 }}),d=f.w.document;
 try{
  await click(f,'more');
  d.querySelector('[data-tisya-action="msg-display-check"]').click();
  await Promise.resolve();
  f.ctx.chat[0].mes='另一个候选';
  finish({status:'unavailable'});
  await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('.tisya-sheet').textContent.includes('消息或聊天已变化'),'stale runtime diagnostic invalidation');
  assert.match(d.querySelector('.tisya-sheet').textContent,/消息或聊天已变化/);
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);
  assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});


test('display checks separate host regex permission counts without exposing or running rules',async()=>{
 const calls=[];
 const rule={disabled:false,markdownOnly:true,placement:[2],scriptName:'PRIVATE_RULE_NAME',findRegex:'PRIVATE_PATTERN',replaceString:'PRIVATE_REPLACEMENT'};
 const f=await setup({configureContext:async(ctx,{window})=>{
  ctx.extensionSettings.disabledExtensions=[];
  window.fixture.getRegexScripts=options=>{calls.push(options.allowedOnly);return options.allowedOnly?[]:[rule];};
 }}),d=f.w.document;
 try{
  const before=d.querySelector('#chat .mes_text').outerHTML,chat=structuredClone(f.ctx.chat);
  calls.length=0;await click(f,'more');await click(f,'msg-display-check');
  await waitForShell(()=>JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent).archiveLinkInspection.schema==='tisya.archive-link-diagnostic/1','archive and regex diagnostic completion');
  const report=JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent),regex=report.regexInspection;
  assert.equal(regex.schema,'tisya.native-regex-diagnostic/1');
  assert.equal(regex.context.regexExtensionDisabled.value,false);
  assert.equal(regex.hostRules.allowedOnly.all.total,0);
  assert.equal(regex.hostRules.all.all.total,1);
  assert.equal(regex.hostRules.all.all.metadataEligible.true,1);
  assert.equal(regex.boundaries.regexExecuted,false);assert.equal(regex.boundaries.pipelineRefreshed,false);
  assert.ok(calls.includes(true));assert.ok(calls.includes(false));
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_RULE_NAME|PRIVATE_PATTERN|PRIVATE_REPLACEMENT/);
  assert.equal(d.querySelector('#chat .mes_text').outerHTML,before);assert.deepEqual(f.ctx.chat,chat);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('a late regex inspection cannot reopen a closed diagnostic or enable a stale copy',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRegexDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  assert.equal(started,true);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();await click(f,'more');
  finish({status:'unavailable'});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});


test('a late archive link inspection cannot reopen a closed diagnostic or enable a stale copy',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectArchiveLinkDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  assert.equal(started,true);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();await click(f,'more');
  finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('changing the selected candidate during archive link inspection invalidates the copied report',async()=>{
 let finish;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  f.ctx.chat[0].mes='另一个候选';finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('.tisya-sheet').textContent.includes('消息或聊天已变化'),'stale archive diagnostic invalidation');
  assert.match(d.querySelector('.tisya-sheet').textContent,/消息或聊天已变化/);
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('production workshop API preflights a declarative option without writing configuration',async()=>{
 const f=await setup();try{
  const before=f.w.Tisya.configuration.read(),check=await f.w.Tisya.workshop.preflight({format:'tisya.workshop-pack/1',manifest:{id:'studio.shell',version:'1.0.0',name:'合成扩展',host_range:'>=0.2.0 <1.0.0',capabilities:['preference.option']},entries:{text:'合成选项正文'},contributions:[{id:'option',point:'preference.option',target:'N02',data:{name:'合成选项',text_ref:'entry:text'}}]});
  assert.equal(check.contributions[0].record.kind,'custom');assert.equal(check.enabled,false);assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('saved day surface is applied after the other startup appearance refreshes',async()=>{
 const f=await setup({configureContext:ctx=>{ctx.extensionSettings.缇斯亚界面={联系人分组:{},界面夜间模式:false,正文背景:{color:'#03170f',opacity:.84}};}}),root=f.w.document.documentElement;
 assert.equal(root.dataset.tisyaTheme,'day');assert.equal(root.style.getPropertyValue('--tisya-surface-fill'),'rgba(213,211,202,0.84)');assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(213,211,202,0.84)');assert.equal(root.style.getPropertyValue('--tisya-ink'),'#23372f');assert.deepEqual(unexpectedErrors(f.errors),[]);
});

test('worldline settings save drives journey NPC status without replacing user identity',async()=>{
 const f=await setup({mediaStorage:true,realMessages:true,configureContext:async(ctx,{window})=>{ctx.chat[0].mes=replyFixture();window.document.querySelector('#chat .mes_text').textContent=ctx.chat[0].mes;}}),d=f.w.document;try{
  const db=await f.w.Tisya.matrix.readDatabase();await f.w.Tisya.matrix.commitDatabase({operationId:'worldline-e2e-cast',expectedRevision:db.revision,contextKey:db.contextKey,changes:['user','npc'].flatMap(id=>[
   {tableId:'T_CHAR_DOSSIER',recordId:'dossier-'+id,values:{name:id==='user'?'合成用户':'关注角色',age_raw:'age-'+id,life_stage:'青年'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'origin-'+id,values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier-'+id,reference_kind:'record',resolution_status:'resolved'}},
   {tableId:'M_QUANTITIES',recordId:'age-'+id,values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'dossier-'+id,owner_field:'age_raw',value:id==='npc'?19:22,quantity_mode:'exact',value_state:'known'}},
   {tableId:'T_SYS_ENTITIES',recordId:id,values:{kind:'character',origin_record_ref:'origin-'+id}}
  ]),source:{kind:'synthetic-worldline'}});await f.w.Tisya.mediaAtlas.refresh(true);
  await click(f,'menu');await click(f,'settings-app');await f.w.configurationPanel.ready;const root=d.querySelector('#tisya-settings-app');await pressRouteButton(f,root,'世界与角色配置');
  await waitForShell(()=>root.querySelector('select[aria-label="当前互动对象（可为 NPC）"]')?.options.length>=3,'worldline cast options');
  const user=root.querySelector('select[aria-label="当前用户实体（身份）"]'),target=root.querySelector('select[aria-label="当前互动对象（可为 NPC）"]');user.value='user';user.dispatchEvent(new f.w.Event('change'));target.value='npc';target.dispatchEvent(new f.w.Event('change'));
  const profile=root.querySelector('.worldline-json-field');profile.value=JSON.stringify([{id:'age',label:'关注对象年龄',source:'interaction',field:'age',type:'number'}]);profile.dispatchEvent(new f.w.Event('input'));
  [...root.querySelectorAll('.tisya-matrix-footer-actions button')].find(x=>x.textContent==='保存更改').click();await f.w.happyDOM.whenAsyncComplete();let saved;
  for(let i=0;i<100;i++){saved=await f.w.Tisya.worldline.read();if(saved.interaction_target_ref==='npc')break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal(saved.user_ref,'user');assert.equal(saved.interaction_target_ref,'npc');assert.equal(saved.status_profile.sections[0].fields[0].source,'interaction');
  await click(f,'chat');await waitForShell(()=>d.querySelector('.tisya-message-visual'),'message visual after settings');const visual=d.querySelector('.tisya-message-visual'),shadow=visual.shadowRoot;shadow.querySelector('[data-orb="world"]').click();
  await waitForShell(()=>[...shadow.querySelectorAll('.js-value')].some(n=>n.textContent==='19'),'journey NPC age from saved worldline');
  const plan=f.w.Tisya.initialization.plan({config:saved,bundle:await f.w.Tisya.matrix.readDatabase(),userMode:'existing',originRef:{entityId:'user'}});assert.equal(plan.interaction_target_ref,'npc');assert.equal(saved.user_ref,'user');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('production bookmark from chat long press persists and jumps from reader to the selected paragraph',async()=>{
 const f=await setup({configureContext(ctx){ctx.chat[0].mes='第一段\n\n第二段';}}),d=f.w.document;
 try{
  const node=d.querySelector('#chat .mes_text');
  node.innerHTML='<p>第一段</p><p>第二段</p>';
  node.lastElementChild.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,pointerId:1,isPrimary:true,clientX:80,clientY:120}));
  await waitForShell(()=>d.querySelector('[aria-label="选段收藏"]'),'bookmark action');
  d.querySelector('[aria-label="选段收藏"]').click();
  await waitForShell(()=>d.querySelector('[aria-label="收藏所选段落"]'),'selection');
  d.querySelector('[aria-label="收藏所选段落"]').click();
  await waitForShell(()=>d.querySelector('.tisya-reader-excerpt')||unexpectedErrors(f.errors).length,'bookmark saved');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
  assert.equal(d.querySelector('.tisya-reader-excerpt').textContent,'第二段');
  d.querySelector('.tisya-reader-link').click();
  await waitForShell(()=>d.querySelector('.tisya-reader-body'),'return to original');
  assert.equal(d.querySelector('.tisya-reader-located > div')?.textContent.trim(),'第二段');
  assert.equal(f.ctx.chat[0].mes,'第一段\n\n第二段');
 }finally{await f.w.happyDOM.abort();}
});

test('ordinary start locks mounted tools without rewriting the completed reply',async()=>{
 const f=await setup(),doc=f.w.document,row=doc.querySelector('#chat .mes'),controls=row.querySelector('.tisya-actions');
 const button=controls.querySelector('[data-tisya-action="regen"]'),native=row.querySelector('.mes_text');
 const original=native.innerHTML;
 f.setGenerating(true);f.handlers['generation-start']('normal',{},false);await f.w.happyDOM.whenAsyncComplete();
 assert.equal(button.disabled,true);assert.equal(controls.isConnected,true);
 assert.equal(row.querySelector('.mes_text'),native);assert.equal(native.innerHTML,original);
 const changes=[];const observer=new f.w.MutationObserver(events=>changes.push(...events));
 observer.observe(controls,{attributes:true,subtree:true});
 f.handlers['generation-start']('normal',{},false);await f.w.happyDOM.whenAsyncComplete();observer.disconnect();
 assert.equal(changes.length,0);
 f.setGenerating(false);f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(button.disabled,false);f.w.happyDOM.abort();
});

test('host chat changes clear the current effect scene and allow an identical key in the next chat',async()=>{
 const f=await setup(),r=f.w.Tisya.effects,node=f.w.document.createElement('div');
 try{
  f.w.document.body.append(node);
  node.animate=()=>{const d=Promise.withResolvers();return {finished:d.promise,cancel:()=>d.reject(Error('interrupted'))};};
  assert.equal(r.play('fade',{node,key:'shared'}).status,'started');
  assert.equal(r.report().active,1);
  f.ctx.chatId='next-chat';await f.handlers.chat();
  assert.equal(r.report().active,0);
  assert.equal(r.play('fade',{node,key:'shared'}).status,'started');
 }finally{r.dispose();await f.w.happyDOM.abort();}
});

test('replaying APP_READY does not install a second set of generation or world listeners',async()=>{
 const calls=new Map();
 const f=await setup({configureContext:c=>{
  const on=c.eventSource.on;c.eventSource.on=(name,fn)=>{calls.set(name,(calls.get(name)??0)+1);return on(name,fn);};
 }});
 try{
  const {APP_READY,CHAT_CHANGED,GENERATION_ENDED}=f.ctx.eventTypes;
  const counts=()=>[calls.get(CHAT_CHANGED),calls.get(GENERATION_ENDED)],first=counts();
  assert(first.every(n=>n>0));
  await f.emit(APP_READY);assert.deepEqual(counts(),first);
 }finally{await f.w.happyDOM.abort();}
});
test('identical chat signals keep the current scene while replacement metadata is a real reload',async()=>{
 const f=await setup(),r=f.w.Tisya.effects,node=f.w.document.createElement('div');
 try{
  f.w.document.body.append(node);
  node.animate=()=>{const d=Promise.withResolvers();return {finished:d.promise,cancel:()=>d.reject(Error('interrupted'))};};
  assert.equal(r.play('fade',{node,key:'one'}).status,'started');
  await f.handlers.chat();await f.w.__testLastChatTask;
  assert.equal(r.report().active,1);
  f.ctx.chatMetadata=structuredClone(f.ctx.chatMetadata);
  await f.handlers.chat();await f.w.__testLastChatTask;
  assert.equal(r.report().active,0);
 }finally{r.dispose();await f.w.happyDOM.abort();}
});
test('a cached page stays wired once and final exit releases the host lifecycle handlers',async()=>{
 const refs=new Map();
 const f=await setup({configureContext:c=>{
  const b=c.eventSource,on=b.on,remove=b.removeListener;
  b.on=(name,fn)=>{if(!refs.has(name))refs.set(name,new Set());refs.get(name).add(fn);return on(name,fn);};
  b.removeListener=(name,fn)=>{refs.get(name)?.delete(fn);remove(name,fn);};
 }});
 try{
  const hide=persisted=>f.w.dispatchEvent(Object.assign(new f.w.Event('pagehide'),{persisted}));
  const boot=refs.get(f.ctx.eventTypes.APP_READY),end=refs.get(f.ctx.eventTypes.GENERATION_ENDED);
  const counts=[boot.size,end.size];
  hide(true);await f.handlers.ready();assert.deepEqual([boot.size,end.size],counts);
  hide(false);assert(boot.size<counts[0]);assert(end.size<counts[1]);
  const final=[boot.size,end.size];await f.handlers.ready();assert.deepEqual([boot.size,end.size],final);
 }finally{await f.w.happyDOM.abort();}
});

test('L05 shell binds one Matrix opening to the selected dossier and preserves the separate NPC',async()=>{
 const f=await setup({mediaStorage:true,realMessages:true});
 try{
  const {matrix,worldline,initialization}=f.w.Tisya;
  const db=await matrix.readDatabase();
  const changes=['person','co'].flatMap(id=>[
   {tableId:'T_CHAR_DOSSIER',recordId:'d-'+id,values:{name:id}},
   {tableId:'M_FIELD_REFERENCES',recordId:'o-'+id,values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'d-'+id,reference_kind:'record',resolution_status:'resolved'}},
   {tableId:'T_SYS_ENTITIES',recordId:id,values:{kind:'character',origin_record_ref:'o-'+id}}
  ]);
  changes.push({tableId:'T_DYN_SCENE_SPACE',recordId:'room',values:{name:'room',era:'spring'}},{tableId:'T_STATIC_ITEMS_SKILLS',recordId:'pass',values:{name:'pass'}});
  await matrix.commitDatabase({operationId:'shell-start',expectedRevision:db.revision,contextKey:db.contextKey,changes});
  const archive_ref=matrix.archiveStatus?.()?.name??'';
  await worldline.save({...await worldline.read(),opening_ref:'T_DYN_SCENE_SPACE#room',worldline_ref:'scene:room',archive_ref,user_ref:'person',interaction_target_ref:'co'});
  const view=await initialization.previewOpening({items:[{itemRef:'pass',quantity:2}]});
  assert.equal(view.actor,'person');assert.deepEqual(view.others,['co']);
  assert.equal((await initialization.startOpening(view)).status,'started');
  assert.equal((await initialization.previewOpening()).status,'already-started');
  assert.equal((await worldline.read()).interaction_target_ref,'co');
  assert.equal(initialization.openingReport().committed,1);
 }finally{await f.w.happyDOM.abort();}
});

test('a streaming Matrix reply uses published media without re-reading the save, and persists only stream counts',async()=>{
 const {nativeMatrixPayload}=await import('./shell-fixture.js');
 let surface,requests=0;
 const f=await setup({nativePresets:true,mediaStorage:true,configureContext:(ctx,{window})=>{
  ctx.eventTypes.STREAM_TOKEN_RECEIVED='fixture-stream';
  const mount=window.fixture.mountMessageAppearance;
  window.fixture.mountMessageAppearance=(doc,options)=>{surface=options;return mount(doc,options);};
  const create=window.fixture.createChatMediaAtlas;
  window.fixture.createChatMediaAtlas=options=>{
   const atlas=create(options);
   return {...atlas,request(){requests++;return atlas.request();}};
  };
 }});
 try{
  await f.emit('before','normal',{},false);
  await f.emit('payload',await nativeMatrixPayload(f));
  const msg={is_user:false,mes:''},node=f.w.document.createElement('div'),id=f.ctx.chat.length;
  f.ctx.chat.push(msg);node.setAttribute('mesid',String(id));
  const p=f.ctx.streamingProcessor={result:'<reply><body>1 PRIVATE',messageId:id,messageDom:[node]};
  await f.emit('fixture-stream');
  const initial=requests;
  for(let n=1;n<=40;n++){
   msg.mes=p.result+='光';
   surface.getAppearance('body',{streaming:true});
   surface.onStreamProgress(node,msg,p.result.length,9+n,false);
  }
  assert.equal(requests,initial);
  const saved=f.w.localStorage.getItem('tisya:reply-health:1'),rows=JSON.parse(saved);
  assert.deepEqual(rows.slice(-2).map(r=>r.step),['token','body']);
  assert.doesNotMatch(saved,/PRIVATE/);
  p.messageDom=[f.w.document.createElement('div')];
  surface.onStreamProgress(node,msg,8000,5000,true);
  assert.equal(f.w.localStorage.getItem('tisya:reply-health:1'),saved);
  surface.getAppearance('body');assert.equal(requests,initial+1);
  f.ctx.streamingProcessor=null;await f.emit('generation-stop');
  assert.equal(JSON.parse(f.w.localStorage.getItem('tisya:reply-health:1')).at(-1).step,'stop');
 }finally{await f.w.happyDOM.abort();}
});

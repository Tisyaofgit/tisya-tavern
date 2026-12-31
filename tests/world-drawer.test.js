import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';

function sampleAtlas(){
 const values={name:'角色A',summary:'合成摘要',core_personality_tags:['uuid-title']};
 const schema={T_CHAR_DOSSIER:{fields:[{key:'name',label:'姓名'},{key:'summary',label:'简介'},{key:'core_personality_tags',label:'性格',ref:'M_LIST_VALUES'}]},M_LIST_VALUES:{fields:[{key:'text_value',label:'文本'}]}};
 const record=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))});
 return {state:{schema,tables:{T_CHAR_DOSSIER:{dossier:record(values)},M_LIST_VALUES:{'uuid-title':record({text_value:'冷静'})}},runtime:{scope:{}}}};
}
function fixture(detail=null,withReview=false,withIdentity=false,withExtras=false,withThemePack=false,withResourcesEmbedded=false,getInitialization=null){
 let worldConfig={worldline_ref:'world.test',user_ref:'user',interaction_target_ref:'npc'};
 const document=new Window().document,calls=[],workspace={report:()=>({packages:1,resources:2,panels:1,blocks:8}),registries:{mediaUses:{register:(...args)=>calls.push(['use',...args])}}},worldline={read:async()=>structuredClone(worldConfig),save:async next=>{calls.push(['worldline',next]);worldConfig=structuredClone(next);return next;}},mediaAtlas={view:()=>({targets:[{entity:'npc',label:'角色A',group:'人物',table:'T_CHAR_DOSSIER',origin_record_id:'dossier',life_stage:'青年'}],rows:[{id:'tisya-media-1',display_variant:'图片',target:{label:'角色A'}}]}),avatar:()=>({entity:'npc',url:'blob:avatar'}),audioCatalog:()=>[],importAsset:async input=>calls.push(['upload',input]),remove:async id=>calls.push(['remove',id])},audio={settings:()=>({bgmVolume:.5,ambVolume:.3,sfxVolume:.4}),state:()=>({playing:false}),setVolume:(...args)=>calls.push(['volume',...args]),stop(){},resume(){}},effects={play:(...args)=>calls.push(['effect',...args])};
 if(withReview){const aside=document.createElement('aside');aside.className='tisya-turn-review';const review=document.createElement('button');review.className='tisya-review-notice';review.dataset.placement='drawer';review.dataset.side='right';review.style.left='120px';review.style.top='200px';review.getBoundingClientRect=()=>({left:120,top:200,width:42,height:64,bottom:264});aside.append(review);document.body.append(aside);}
 const drawer=mountWorldDrawer(document,{getInitialization,workspace,worldline,mediaAtlas,audio,effects,readAtlasSnapshot:async()=>detail||sampleAtlas(),getProtagonist:withIdentity?async()=>({name:'基点主控',source:'基点书'}):undefined,listOpenings:withIdentity?async()=>[{label:'合成存档',worldline_ref:'archive',archive_ref:'合成聊天',opening_ref:'archive:current',description:'已确认历史'}]:undefined,getMotion:()=>true,setMotion:value=>calls.push(['motion',value]),onMountEmbedded:withExtras?(tab,container)=>{assert.equal(tab,'mail-settings');calls.push(['extras']);const marker=document.createElement('p');marker.textContent='收信设置';container.append(marker);return {dispose:()=>calls.push(['extras-dispose'])};}:withResourcesEmbedded?(tab,container)=>{calls.push(['embedded',tab]);const marker=document.createElement('p');marker.textContent='统一资源工作区';container.append(marker);return {dispose:()=>calls.push(['embedded-dispose',tab])};}:null,getThemes:withThemePack?()=>[{family:'rain',pack:{label:'雨夜'}}]:undefined,getTheme:()=>({night:false,background:{color:'#03170f',opacity:.84}}),setTheme:value=>calls.push(['theme',value])});return {document,drawer,calls};
}
const button=(document,label)=>[...document.querySelectorAll('button')].find(x=>x.textContent===label);

test('world drawer unifies overview, atlas cards, manual resources, audio and effects',async()=>{
 const f=fixture();await f.drawer.open();assert.match(f.document.body.textContent,/当前世界线/);assert.doesNotMatch(f.document.body.textContent,/world\.test/);assert.match(f.document.body.textContent,/1 个包/);
 await f.drawer.open('atlas');const root=f.document.querySelector('.tw-atlas').shadowRoot;
 root.querySelector('.volume').click();assert.equal(root.querySelector('.entry img').src,'blob:avatar');assert.match(root.querySelector('main').textContent,/角色A/);
 await f.drawer.open('resources');const file=f.document.querySelector('input[type=file]');Object.defineProperty(file,'files',{value:[new Blob(['audio'],{type:'audio/mpeg'})]});await button(f.document,'上传所选资源').onclick();assert.equal(f.calls.find(x=>x[0]==='upload')[1].kind,undefined);const id=f.document.querySelector('input[placeholder="用途 ID，例如 battle-cutin"]');id.value='battle-cutin';const label=f.document.querySelector('input[placeholder="显示名称"]');label.value='战斗切入';await button(f.document,'登记用途').onclick();assert.equal(f.calls.find(x=>x[0]==='use')[1],'battle-cutin');
 await f.drawer.open('audio');const volume=f.document.querySelector('input[aria-label="音乐"]');volume.value='70';volume.oninput();assert.deepEqual(f.calls.find(x=>x[0]==='volume'),['volume','bgm',.7]);
 await f.drawer.open('effects');const motion=f.document.querySelector('input[aria-label="全局动画"]');assert.equal(motion.checked,true);motion.checked=false;motion.onchange();assert.deepEqual(f.calls.find(x=>x[0]==='motion'),['motion',false]);await button(f.document,'预览 淡入').onclick();const effect=f.calls.find(x=>x[0]==='effect');assert.equal(effect[1],'淡入');assert.equal(effect[2].scope,'message');assert.equal(effect[2].node,f.document.querySelector('.tisya-world-preview'));assert.match(f.document.querySelector('.tisya-world-preview').textContent,/淡入/);f.drawer.dispose();
});

test('world physiology controls use the shared world draft and preserve an independently selected recovery gate',async()=>{
 const f=fixture();
 await f.drawer.open();
 const control=name=>f.document.querySelector('input[aria-label="'+name+'"]');
 for(const name of ['排泄需求','亲密生理','不应期','生理周期','繁育经营'])assert.equal(control(name).checked,false);
 assert.equal(control('不应期').disabled,true);
 const toggle=async(name,value)=>{const item=control(name);item.checked=value;await item.onchange();};
 await toggle('排泄需求',true);
 await toggle('亲密生理',true);
 assert.equal(control('不应期').disabled,false);
 await toggle('不应期',true);
 await toggle('亲密生理',false);
 assert.equal(control('不应期').disabled,true);
 const saved=f.calls.filter(row=>row[0]==='worldline').at(-1)[1];
 assert.deepEqual(saved.feature_gates,{'physiology.excretion':true,'physiology.intimacy':false,'physiology.refractory':true});
 assert.equal(saved.worldline_ref,'world.test');
 await toggle('亲密生理',true);
 assert.equal(control('不应期').checked,true);
 f.drawer.dispose();
});

test('world drawer expands a game dossier and changes NPC focus without replacing the protagonist',async()=>{
 const f=fixture();assert.equal(await f.drawer.openRecord('T_CHAR_DOSSIER#dossier'),true);
 const main=f.document.querySelector('.tw-atlas').shadowRoot.querySelector('main');assert.match(main.textContent,/合成摘要/);assert.match(main.textContent,/冷静/);assert.doesNotMatch(main.textContent,/uuid-title/);assert.equal(main.scrollTop,0);
 f.document.querySelector('.tw-atlas-action').click();assert.match(main.textContent,/修订记录/);assert.match(main.textContent,/档案字段/);
 await f.drawer.open();const select=f.document.querySelector('select[aria-label="当前互动 NPC"]');select.value='';await select.onchange();assert.equal(f.calls.find(row=>row[0]==='worldline')[1].user_ref,'user');assert.equal(f.calls.find(row=>row[0]==='worldline')[1].interaction_target_ref,'');f.drawer.dispose();
});

test('world entry shares review geometry and follows its drawer placement',async()=>{
 const f=fixture(null,true),toggle=f.document.querySelector('.tisya-world-toggle');assert.equal(toggle.style.left,'120px');assert.equal(toggle.style.top,'272px');assert.equal(toggle.style.right,'auto');assert(toggle.querySelector('svg'));const review=f.document.querySelector('.tisya-review-notice');review.style.left='8px';review.style.top='100px';review.dataset.side='left';review.dispatchEvent(new f.document.defaultView.Event('change'));f.document.defaultView.dispatchEvent(new f.document.defaultView.Event('resize'));assert.equal(toggle.style.left,'8px');assert.equal(toggle.dataset.side,'left');f.drawer.dispose();
});

test('overview inherits basepoint protagonist and saves a selected archive opening',async()=>{
 const f=fixture(null,false,true);await f.drawer.open();assert.match(f.document.body.textContent,/主控：基点主控 · 基点书/);const select=f.document.querySelector('select[aria-label="历史／时代开局线"]');select.value='0';await select.onchange();const saved=f.calls.filter(row=>row[0]==='worldline').at(-1)[1];assert.equal(saved.worldline_ref,'archive');assert.equal(saved.archive_ref,'合成聊天');assert.equal(saved.opening_ref,'archive:current');f.drawer.dispose();
});


test('world drawer owns extras, identity and resources while preferences stay outside',async()=>{
 const f=fixture(null,false,false,true),labels=[...f.document.querySelectorAll('[data-world-tab]')].map(node=>node.textContent);assert.deepEqual(labels,['总览','图鉴','章节','扩展','状态栏','工坊','管理']);assert(!labels.includes('偏好'));
 await f.drawer.open('extras');await f.document.querySelector('[data-entry=mail]').onclick();assert.match(f.document.querySelector('.tisya-world-embedded-config').textContent,/收信设置/);assert.deepEqual(f.calls.filter(row=>row[0]==='extras').length,1);await f.drawer.open('overview');assert.deepEqual(f.calls.filter(row=>row[0]==='extras-dispose').length,1);
 const night=f.document.querySelector('input[aria-label="全插件夜间模式"]');night.checked=true;night.onchange();const saved=f.calls.find(row=>row[0]==='theme');assert.equal(saved[1].night,true);assert.equal(saved[1].background.color,'#03170f');f.drawer.dispose();
});


test('world overview selects a contributed theme family through the original theme settings',async()=>{
 const f=fixture(null,false,false,false,true);await f.drawer.open();const select=f.document.querySelector('select[aria-label="当前主题族"]');assert(select);select.value='rain';select.onchange();assert.equal(f.calls.filter(row=>row[0]==='theme').at(-1)[1].family,'rain');f.drawer.dispose();
});


test('embedded configuration is a content region without a nested dialog or page shell',async()=>{
 const document=new Window().document,root=document.createElement('div'),service={config:{read:()=>({revision:0}),getThemeMode:()=>false}},view=mountMatrixConfiguration(document,root,{service,initialTab:'packages',embedded:true});await view.ready;
 assert.equal(root.getAttribute('role'),'region');assert.equal(root.getAttribute('aria-modal'),null);assert.equal(root.querySelector('.tisya-matrix-sidebar,.tisya-matrix-primary,.tisya-matrix-search'),null);assert.equal(root.querySelector('[role=dialog]'),null);assert(root.querySelector('.tisya-settings-actions button'));view.dispose();
});


test('resource tab mounts one unified manager and keeps only the collapsed custom-use advanced control',async()=>{
 const f=fixture(null,false,false,false,false,true);await f.drawer.open('resources');
 assert.match(f.document.querySelector('.tisya-world-embedded-config').textContent,/统一资源工作区/);
 const advanced=[...f.document.querySelectorAll('.tisya-world-panel details')].find(row=>row.querySelector('input[placeholder="用途 ID，例如 battle-cutin"]'));
 assert(advanced);assert.equal(advanced.open,false);assert.equal(button(f.document,'上传所选资源'),undefined);
 assert.equal(f.document.querySelectorAll('.tisya-world-resource-row').length,0);
 assert.deepEqual(f.calls.filter(row=>row[0]==='embedded'),[['embedded','resources']]);f.drawer.dispose();
});

test('vibration preview reports host fallback instead of silently doing nothing',async()=>{
 const f=fixture();await f.drawer.open('effects');await button(f.document,'预览 手机振动').onclick();
 assert.match(f.document.querySelector('[data-vibration-feedback]').textContent,/VIBRATE|未执行振动/);f.drawer.dispose();
});

test('世界扩展会保留关闭前的显示位置，重新开启不重置配置',async()=>{
 const f=fixture(null,false,false,true);
 await f.drawer.open('extras');
 await f.document.querySelector('[data-entry=position]').onclick();
 const check=()=>f.document.querySelector('[aria-label="开启旅途信箱"]');
 const position=()=>f.document.querySelector('[aria-label="旅途信箱显示位置"]');
 const save=()=>button(f.document,'保存面板位置').onclick();
 assert.equal(position().value,'ball');
 position().value='floor';position().onchange();check().click();await save();
 assert.equal(f.calls.filter(([key])=>key==='worldline').at(-1)[1].extra_placement.letter,'off-floor');
 assert.equal(position().disabled,true);assert.equal(position().value,'floor');
 check().click();await save();assert.equal(position().disabled,false);assert.equal(position().value,'floor');
 f.drawer.dispose();
});

test('late overview cannot cover identity, and the side toggle respects unsaved changes',async t=>{
 const window=new Window(),d=window.document;
 let resolve,canLeave=false,disposed=0;
 const slow=new Promise(done=>{resolve=done;});
 const drawer=mountWorldDrawer(d,{workspace:{report:()=>({})},worldline:{read:async()=>({})},mediaAtlas:{view:()=>({targets:[]})},getProtagonist:()=>slow,
  onMountEmbedded:(tab,node)=>{assert.equal(tab,'identity');node.textContent='身份草稿';return {dispose:()=>disposed++};},
  onRequestLeave:async()=>canLeave});
 t.after(async()=>{drawer.dispose();await window.happyDOM.abort();});
 const toggle=d.querySelector('.tisya-world-toggle'),overview=toggle.onclick();
 await drawer.open('identity');resolve(null);await overview;
 const main=d.querySelector('.tisya-world-panel>main');
 assert.equal(main.querySelectorAll('.tisya-world-embedded-config').length,1);assert.equal(main.querySelector('.tisya-world-embedded-config').textContent,'身份草稿');assert.ok(main.querySelector('.tm-hero'));assert.equal(main.childElementCount,2);
 await toggle.onclick();assert.equal(drawer.report().open,true);assert.equal(disposed,0);
 canLeave=true;await toggle.onclick();assert.equal(drawer.report().open,false);assert.equal(disposed,1);
});

test('seven tabs group the management destinations and direct links to mail',async()=>{
 const {document,drawer,calls}=fixture(null,false,false,true);
 await drawer.open('manage');
 assert.deepEqual([...document.querySelectorAll('[data-entry]')].map(node=>node.dataset.entry),
  ['identity','packages','context','resources','bindings','audio','effects']);
 await document.querySelector('[data-entry=audio]').onclick();
 assert.ok(document.querySelector('[aria-label="音乐"]'));
 await document.querySelector('.tw-back-btn').onclick();
 assert.equal(drawer.report().tab,'manage');
 await drawer.open('extras','mail');
 assert.equal(drawer.report().detail,'mail');
 assert.equal(calls.filter(([id])=>id==='extras').length,1);
 await document.querySelector('.tw-back-btn').onclick();
 assert.equal(drawer.report().detail,null);
 assert.deepEqual([...document.querySelectorAll('[data-entry]')].map(n=>n.dataset.entry).sort(),
  ['danmaku','forum','history','mail','position','presentation','templates','theater']);
 assert.equal(document.querySelector('.tisya-world-embedded-config'),null);
 drawer.dispose();
});

test('one active extension editor, late chat changes cannot retain its DOM or draft',async t=>{
 const window=new Window(),d=window.document,owner={},calls=[];
 let chat='A',dirty=true;
 const drawer=mountWorldDrawer(d,{workspace:{report:()=>({})},chatOwner:()=>owner,chatKey:()=>chat,
  onRequestLeave:async()=>!dirty,mountSources:(host,view,show)=>{
   calls.push(view);show({name:'合成档名',linked:true});host.textContent='草稿'+view;
   return {dispose:()=>calls.push('disposed')};
  }});
 t.after(async()=>{drawer.dispose();await window.happyDOM.abort()});
 await drawer.open('extras');
 assert.deepEqual(calls,[]);
 await d.querySelector('[data-entry=forum]').onclick();
 assert.equal(d.querySelector('.tw-world-caption strong').textContent,'合成档名');
 await d.querySelector('[data-entry=danmaku]').onclick();
 assert.deepEqual(calls,['forum']);
 dirty=false;await d.querySelector('[data-entry=danmaku]').onclick();
 assert.deepEqual(calls,['forum','disposed','danmaku']);
 drawer.chatChanged();assert.equal(drawer.report().open,true);
 dirty=true;chat='B';drawer.chatChanged();
 assert.equal(drawer.report().open,false);assert.equal(calls.at(-1),'disposed');
 assert.equal(d.querySelector('.tisya-world-panel>main').textContent,'');
});

test('first extension click waits for native chat reconciliation and drops superseded reads',async t=>{
 const window=new Window(),d=window.document,calls=[];
 let release,chat='first',revision=0;
 const ready=new Promise(resolve=>{release=()=>{revision++;resolve()}});
 const drawer=mountWorldDrawer(d,{workspace:{report:()=>({})},chatKey:()=>chat,readyChat:()=>ready,
  mountSources:(node,entry)=>{calls.push([entry,chat,revision]);node.textContent='本档来源';return {dispose(){}}}});
 t.after(async()=>{drawer.dispose();await window.happyDOM.abort()});
 const opening=drawer.open('extras','forum');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[]);
 chat='second';drawer.chatChanged();
 const next=drawer.open('extras','danmaku');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,[]);
 release();await Promise.all([opening,next]);
 assert.deepEqual(calls,[['danmaku','second',1]]);
});

test('placement lists each kind once, follows newly registered panels, and preserves an unsaved move',async()=>{
 const {createWorldlineRegistry}=await import('../engine/worldline-registries.mjs');
 const panels=createWorldlineRegistry('panel'),document=new Window().document;
 const drawer=mountWorldDrawer(document,{workspace:{registries:{panels}},worldline:{read:async()=>({})},getExtraTags:()=>['forum','forum','custom','__proto__']});
 try{
  await drawer.open('extras','position');
  const keys=()=>Array.from(document.querySelectorAll('[data-panel-tag]'),n=>n.dataset.panelTag);
  assert.deepEqual(keys(),['forum','danmaku','theater','letter','phone','custom']);
  const field=document.querySelector('[aria-label="论坛显示位置"]');
  assert.equal(field.value,'ball');field.value='floor';field.onchange();
  panels.register('harbor',{name:'海港'});
  assert.ok(document.querySelector('[aria-label="海港显示位置"]'));
  assert.equal(keys().length,7);assert.equal(field.isConnected,true);assert.equal(field.value,'floor');
  panels.unregister('harbor');assert.equal(keys().length,6);
 }finally{drawer.dispose();await document.defaultView.happyDOM.abort()}
});

test('cold overview offers a real chapter before activation, reads once, and never writes from a stale owner',async t=>{
 const window=new Window(),document=window.document;
 let ready,reads=0,opened=0,editor=0;
 const wait=new Promise(done=>ready=done);
 const drawer=mountWorldDrawer(document,{readyChat:()=>wait,workspace:{report:()=>({packages:0,resources:0})},
  readOverview:async()=>{reads++;return {config:{},openings:[],world:{name:'堤岸'}};},
  getLatest:()=>({title:'赶渡',floor:3,ordinal:1,open:()=>{opened++}}),
  bindingEditor:{mount(){editor++;},dispose(){}},mediaAtlas:{view:()=>({targets:[]})}
 });
 t.after(async()=>{drawer.dispose();await window.happyDOM.abort();});
 const pending=document.querySelector('.tisya-world-toggle').onclick();
 const latest=document.querySelector('.tisya-overview-latest');
 assert.match(latest.textContent,/赶渡/);await latest.onclick();
 assert.equal(opened,1);assert.equal(reads,0);assert.equal(editor,0);
 assert.equal(document.querySelector('.tisya-overview-world').disabled,true);
 assert.equal(document.querySelector('[data-overview=branch]'),null);
 assert.ok(document.querySelector('[data-overview=paint]'));
 ready();await pending;
 assert.equal(reads,1);assert.equal(editor,0);
 assert.equal(document.querySelector('.tisya-overview-world').disabled,false);
 assert.match(document.querySelector('.tisya-overview-world').textContent,/堤岸/);
 assert.equal(document.querySelectorAll('.tisya-overview-latest').length,1);
 assert.ok(document.querySelector('[data-overview="persona"]'));
});

test('L05 opening checklist is lazy, editable and requires one explicit final confirmation',async()=>{
 const previews=[],starts=[];
 const api={previewOpening:async({items=[],from})=>{
  const view={actor:'actor',others:['npc'],scene:'room',items,choices:[{itemRef:'test',name:'paper'}]};
  previews.push({from,view});return view;
 },startOpening:async(view,current)=>{assert(current());starts.push(view);return {status:'started'};}};
 const f=fixture(null,false,true,false,false,false,()=>api),d=f.document;
 await f.drawer.open();
 const select=d.querySelector('select[aria-label="历史／时代开局线"]');
 select.value='0';await select.onchange();
 d.querySelector('[data-overview=branch]').click();
 const press=text=>button(d,text).onclick();
 assert.equal(previews.length,0);await press('核对开局');
 const quantity=[...d.querySelectorAll('label')].find(n=>n.textContent==='数量').querySelector('input');
 quantity.value='3';await press('加入清单');await press('预览开演清单');
 assert.equal(previews[1].from,previews[0].view);
 assert.match(d.body.textContent,/paper × 3/);await press('返回调整');await press('移除paper');
 await press('预览开演清单');assert.equal(starts.length,0);
 assert.match(d.body.textContent,/本次不发物品/);
 await Promise.all([press('确认开演'),press('确认开演')]);
 assert.deepEqual(starts,[previews.at(-1).view]);assert.deepEqual(starts[0].items,[]);
 assert.match(d.body.textContent,/已开演/);f.drawer.dispose();
});

async function focusFixture(t){
 const window=new Window(),{document}=window,errors=[],writes=[];
 const state={owner:{},chat:'first',key:'story',config:{worldline_ref:'line',archive_ref:'archive',opening_ref:'opening',
  user_ref:'player',revision:1,interaction_target_ref:'',focus_character_refs:[]}};
 const worldline={
  readSnapshot:async()=>({config:structuredClone(state.config),contextKey:state.key}),
  save:async(next,{contextKey})=>{
   assert.equal(contextKey,state.key);
   if(next.revision!==state.config.revision)throw Object.assign(new Error('版本变化'),{code:'WORLDLINE_STALE'});
   if(state.block)await state.block;
   writes.push(next);state.config={...next,revision:next.revision+1};
  }
 };
 const drawer=mountWorldDrawer(document,{workspace:{report:()=>({packages:0})},worldline,
  chatOwner:()=>state.owner,chatKey:()=>state.chat,onError:e=>errors.push(e.code),
  mediaAtlas:{view:()=>({targets:['a','b'].map(entity=>({entity,label:entity,table:'T_CHAR_DOSSIER'}))})}});
 t.after(async()=>{drawer.dispose();await window.happyDOM.close();});
 await drawer.open();
 const check=()=>document.querySelector('.tisya-world-watchlist input');
 const save=()=>button(document,'保存关注角色');
 return {window,document,state,drawer,check,save,writes,errors};
}

test('focus edits survive redraw as a delta and cannot overwrite a newer world revision',async t=>{
 const {document,state,drawer,check,save,writes,errors}=await focusFixture(t);
 check().click();
 const target=document.querySelector('select[aria-label="当前互动 NPC"]');
 target.value='b';await target.onchange();
 assert.equal(writes.length,1);assert.deepEqual(writes[0].focus_character_refs,[]);
 assert.equal(check().checked,true);assert.equal(drawer.report().watchlist.restores,1);
 state.config.revision++;state.config.focus_character_refs=['PRIVATE_HIDDEN_REF','b'];
 await save().onclick();
 assert.deepEqual(errors,['WORLDLINE_STALE']);assert.equal(check().checked,true);
 assert.equal(drawer.report().watchlist.code,'WORLDLINE_STALE');
 await drawer.refresh();
 assert.doesNotMatch(document.body.textContent+JSON.stringify(drawer.report()),/PRIVATE_HIDDEN_REF/);
 await save().onclick();
 assert.equal(writes.length,2);assert.equal(state.config.interaction_target_ref,'b');
 assert.deepEqual(state.config.focus_character_refs,['PRIVATE_HIDDEN_REF','b','a']);
 assert.equal(drawer.report().watchlist.dirty,false);
 assert.equal(drawer.report().watchlist.code,'WATCHLIST_SAVED');
});

test('discarding focus edits is explicit and previous controls cannot change another story',async t=>{
 const {window,document,state,drawer,check,save,writes}=await focusFixture(t);
 window.confirm=()=>false;
 check().click();assert.equal(drawer.requestLeave().allowed,false);
 assert.equal(await drawer.open('overview'),true);assert.equal(check().checked,true);
 assert.equal(await drawer.close(),false);assert.equal(check().checked,true);
 await button(document,'放弃关注修改').onclick();assert.equal(check().checked,false);
 assert.equal(drawer.requestLeave().allowed,true);
 for(const key of ['worldline_ref','archive_ref','opening_ref']){
  check().click();state.config[key]+='2';await drawer.refresh();
  assert.equal(check().checked,false);
 }
 check().click();state.key='story-two';await drawer.refresh();assert.equal(check().checked,false);
 const old=check(),submit=save();old.click();
 state.owner={};drawer.chatChanged();assert.equal(drawer.report().open,false);
 await drawer.open();old.onchange();await submit.onclick();
 assert.equal(check().checked,false);assert.equal(save().disabled,true);assert.equal(writes.length,0);
 check().click();window.confirm=()=>true;assert.equal(await drawer.close(),true);
 await drawer.open();assert.equal(check().checked,false);
});

test('a redraw during focus save keeps one commit and releases the replacement controls',async t=>{
 const {state,drawer,check,save,writes}=await focusFixture(t);
 let release;state.block=new Promise(done=>{release=done;});
 check().click();const saving=save().onclick();await drawer.refresh();
 assert.equal(await drawer.close(),false);
 await save().onclick();release();await saving;
 assert.equal(writes.length,1);assert.equal(check().checked,true);
 assert.equal(check().closest('fieldset').disabled,false);
 assert.equal(drawer.requestLeave().allowed,true);
});

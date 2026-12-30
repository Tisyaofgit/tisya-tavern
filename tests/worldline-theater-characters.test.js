import assert from 'node:assert/strict';
import test from 'node:test';
import {Window} from 'happy-dom';
import {IDBFactory} from 'fake-indexeddb';
import {indexedStorage} from '../engine/controller.mjs';
import {createConfiguration} from '../engine/config.mjs';
import {createStoryIdentity} from '../engine/identity.mjs';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {applyWorldTheme} from '../engine/global-theme.mjs';
import {narrativeRoster,routeNarrativeRecord} from '../engine/narrative-material.mjs';
import {historyEvidence,archivalText} from '../engine/reply.mjs';
import {readWorldExtra} from '../world-extra.js';
import {WORLDLINE_TABLE,WORLDLINE_RECORD,WORLDLINE_SCHEMA,worldlineValues,defaultWorldlineConfig,worldlinePromptMaterial} from '../engine/worldline-config.mjs';
import {createJourneyMailTurn} from '../journey-mail-turn.js';
import {DEFAULT_THEATER} from '../engine/theater.mjs';
import {resolveProseStyleText} from '../engine/prose-style-policy.mjs';
import stock from '../presets/Tisya-Matrix.json' with {type:'json'};
import {scanStyle,styleRules} from '../tables/style-rules.js';
import {safeDataInspection} from '../inspection-report.js';

const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(key=>[key,'known']))});
const people={player:'主控甲',here:'互动乙',away:'离场丙',other:'无关丁'};
function fixture(config=defaultWorldlineConfig()){
 const fields=['name','voice','current_thought','true_name'].map(key=>({key,type:'TEXT'}));
 return {local_revision:1,journal:{scope:{branch_ref:'main'}},state:{schema:{
  T_CHAR_DOSSIER:{fields},T_SYS_ENTITIES:{fields},T_DYN_SCENE_PARTICIPANTS:{fields},
  T_STATIC_WORLDS:{fields},[WORLDLINE_TABLE]:WORLDLINE_SCHEMA
 },tables:{
  T_CHAR_DOSSIER:Object.fromEntries(Object.entries(people).map(([id,name])=>[id,row({name,voice:'说话极短',current_thought:'旧情节',true_name:'秘密真名'})])),
  T_SYS_ENTITIES:Object.fromEntries(Object.entries(people).map(([id,name])=>[id,row({name,kind:'character'})])),
  T_DYN_SCENE_PARTICIPANTS:{here:row({entity_ref:'here',scene_ref:'scene',focus_level:'在场焦点'})},
  T_STATIC_WORLDS:{world:row({name:'异世界'})},
  [WORLDLINE_TABLE]:{[WORLDLINE_RECORD]:row(worldlineValues(config))}
 }}};
}

test('world line persists a watchlist and only routes the watched offstage dossier as narrative material',()=>{
 const c={...defaultWorldlineConfig(),focus_character_refs:['away','away']};
 const bundle=fixture(c),scope={scene_ref:'scene'},roster=narrativeRoster(bundle.state,scope);
 assert.deepEqual([...roster.watchlist],['away']);
 assert.equal(roster.people.get('away').level,'离场索引');
 for(const [id,allowed]of [['away',true],['other',false]]){
  const dossier={table_id:'T_CHAR_DOSSIER',record_id:id,values:bundle.state.tables.T_CHAR_DOSSIER[id].values};
  const routed=routeNarrativeRecord(dossier,'ignored',bundle.state,scope,roster);
  assert.equal(routed.slot,allowed?'tisya_material_character_archives':'tisya_material_cast_registry');
  if(!allowed)assert.deepEqual(routed.row.values,{name:'无关丁'});
 }
 const diagnostic=safeDataInspection({database:bundle,sharedDirectory:{status:'available',count:2,rows:people}});
 assert.deepEqual(diagnostic.extraPlacement,{status:'available',floor:0,ball:5});
 assert.deepEqual(diagnostic.extensionPanels,{status:'available',total:5,hidden:0,mailboxEnabled:null,forumVisible:true,danmakuVisible:true});
 assert.deepEqual(diagnostic.worldlineCharacters,{status:'available',followed:1,theaterEnabled:false});
 assert.deepEqual(diagnostic.sharedCharacterDirectory,{status:'available',count:2,error:null});
});

test('theater limits cast by world line and selected time, and stays out of canonical prose',()=>{
 for(const [cast,timeline,expected]of [['player_interaction','current',['主控甲','互动乙']],['followed','offstage',['离场丙']],['player_followed','past',['主控甲','离场丙']],['interaction','offstage',null]]){
  const config={...defaultWorldlineConfig(),user_ref:'player',focus_character_refs:['away'],theater:{...DEFAULT_THEATER,enabled:true,cast,timeline}};
  const bundle=fixture(config),roster=narrativeRoster(bundle.state,{scene_ref:'scene',playerBinding:{database:true,entityId:'player'}});
  const prompt=worldlinePromptMaterial(bundle,{roster});
  if(expected){assert.match(prompt,/<theater title="小标题">纯叙事文本<\/theater>。小标题用 1 至 6 个字，正文约 300 字/u);assert.ok(prompt.includes('候选角色 '+JSON.stringify(expected)));}
  else {
   assert.equal(prompt.match(/<theater title=/gu)?.length,1);
   assert.match(prompt,/涉及角色：当前场上互动角色/u);
   assert.doesNotMatch(prompt,/候选角色|跳过小剧场/u);
  }
 }
 const custom=fixture({...defaultWorldlineConfig(),focus_character_refs:['away'],theater:{...DEFAULT_THEATER,enabled:true,cast:'followed',timeline:'offstage',length:520,direction:'给船夫留一道谜'}});
 const material=worldlinePromptMaterial(custom,{roster:narrativeRoster(custom.state,{scene_ref:'scene'})});
 assert.equal(material.match(/<theater title=/gu)?.length,1);
 assert.match(material,/正文约 520 字/u);assert.match(material,/给船夫留一道谜/u);
 const reply='<reply><anchor phase="before"/><title>渡口|白天|室外|测试</title><body>1 渡口见面。</body><anchor phase="after"/><extra><theater>屋里的人把茶煮糊了。</theater></extra><cells/><vars/><archive/><actions/></reply>';
 const panels=readWorldExtra(reply);
 assert.equal(panels.find(panel=>panel.tag==='theater')?.html.includes('把茶煮糊'),true);
 for(const project of [historyEvidence,archivalText])assert.doesNotMatch(project(reply),/茶煮糊/u);
});

test('cross-world directory persists, refreshes by workspace head and binds an independent instance',async()=>{
 const local=new IDBFactory(),storage=indexedStorage(local),owner=crypto.randomUUID(),currentOwner=crypto.randomUUID();
 const foreign=fixture(),destination=fixture();destination.contextKey='chat-two';destination.revision=1;
 const ownerRef='contractor:shared';
 for(const bundle of [foreign,destination])bundle.state.runtime={scope:{owner_ref:ownerRef}};
 await storage.set(owner,foreign);await storage.set(currentOwner,destination);
 assert.equal((await indexedStorage(local).listSharedCharacters(currentOwner,ownerRef)).length,4);
 const directoryKey='derived:shared-characters:v1:'+owner;
 const cached=await storage.get(directoryKey);
 assert.deepEqual(Object.keys(cached.entries[0].values),['name','voice']);
 let previous=structuredClone(foreign);
 foreign.local_revision=2;foreign.journal.entries=[{uid:'unchanged-for-profiles',signature:'1',pre_turn_snapshot:{inverse_patch:[{path:['tables','T_DYN_EVENTS','event']}]}}];
 assert.equal(await storage.commit(owner,1,foreign,{before:previous}),true);
 assert.deepEqual(await storage.get(directoryKey),cached);
 assert.equal((await storage.stat(owner)).profileToken,cached.token);
 previous=structuredClone(foreign);
 foreign.local_revision=3;foreign.state.tables.T_CHAR_DOSSIER.away.values.name='离场丙新名';
 foreign.journal.entries.push({uid:'edit-dossier',signature:'2',pre_turn_snapshot:{inverse_patch:[{path:['tables','T_CHAR_DOSSIER','away','values','name']}]}});
 assert.equal(await storage.commit(owner,2,foreign,{before:previous}),true);
 assert.equal(await storage.commit(owner,2,foreign,{before:previous}),false);
 assert.equal((await storage.get(directoryKey)).entries.find(entry=>entry.dossierId==='away').values.name,'离场丙新名');
 const ctx={chatId:'two',characterId:0,chatMetadata:{},extensionSettings:{}};
 const config=createConfiguration({getContext:()=>ctx,persist:async()=>true});
 const writes=[];
 const database={read:async()=>structuredClone(destination),listSharedCharacters:()=>storage.listSharedCharacters(currentOwner,ownerRef),commit:async input=>{
  assert.equal(input.contextKey,'chat-two');assert.equal(input.expectedRevision,destination.revision);writes.push(input);
  for(const {tableId,recordId,values}of input.changes)(destination.state.tables[tableId]??={})[recordId]=row(values);
  destination.revision++;return structuredClone(destination);
 }};
 const roles=createStoryIdentity({config,database,getContext:()=>ctx});
 const choice=(await roles.list({includeShared:true})).entries.find(entry=>entry.name.includes('离场丙新名'));
 assert.equal(choice.shared,true);
 await roles.bind({dossierId:choice.dossierId});await roles.bind({dossierId:choice.dossierId});
 assert.equal(writes.length,1);assert.equal(writes[0].changes[0].values.voice,'说话极短');
 assert.equal(config.read().story.userBinding.dossierId,choice.dossierId);
 assert.equal(destination.state.tables.T_CHAR_DOSSIER.away.values.name,'离场丙');
 assert.equal((await storage.get(directoryKey)).entries.find(entry=>entry.dossierId==='away').values.name,'离场丙新名');
});

test('world panel exposes controls in overview and extras with the day palette',async()=>{
 const win=new Window(),{document}=win;document.body.style.setProperty('--tisya-ink','#fff9ed');
 applyWorldTheme(document,{night:false});
 assert.equal(document.documentElement.style.getPropertyValue('--tisya-theme-ink'),'#23372f');
 let config=defaultWorldlineConfig();const calls=[];
 const drawer=mountWorldDrawer(document,{
  workspace:{report:()=>({packages:0})},worldline:{readSnapshot:async()=>({config,contextKey:'world-line'}),save:async(next,options)=>{calls.push(options);config=next;}},
  mediaAtlas:{avatar:()=>({}),view:()=>({targets:[{entity:'away',label:'离场丙',table:'T_CHAR_DOSSIER'}]})},
  onMountExtra:()=>{},audio:{},effects:{}
 });
 assert.match([...document.querySelectorAll('style')].map(style=>style.textContent).join(' '),/--wd-ink:var\(--tisya-theme-ink/u);
 await drawer.open('overview');
 const check=document.querySelector('.tisya-world-watchlist input');check.checked=true;check.onchange();
 const save=[...document.querySelectorAll('button')].find(b=>b.textContent==='保存关注角色');await save.onclick();
 assert.deepEqual(config.focus_character_refs,['away']);
 await drawer.open('extras');
 await document.querySelector('[data-entry=theater]').onclick();
 const settings=document.querySelector('.tisya-theater-settings'),enabled=settings.querySelector('input[type=checkbox]');
 assert.doesNotMatch(settings.textContent,/跳过小剧场/);
 enabled.checked=true;settings.querySelector('input[type=number]').value='320';
 settings.querySelectorAll('select')[0].value='followed';settings.querySelectorAll('select')[1].value='offstage';
 await [...document.querySelectorAll('button')].find(b=>b.textContent==='保存扩展设置').onclick();
 assert.deepEqual(config.theater,{...DEFAULT_THEATER,enabled:true,length:320,cast:'followed',timeline:'offstage'});
 assert.deepEqual(calls,[{contextKey:'world-line'},{contextKey:'world-line'}]);
 drawer.dispose();
});

test('known stock lexical text upgrades from the prior prompt and ordinary physics terms do not match',()=>{
 const current=stock.prompts.find(entry=>entry.identifier==='tisya_pref_lexical_ban').content;
 assert.match(current,/物理X/u);
 const old=current.replace('生理X / 生理性X / 物理X (生理反应、物理性排斥、物理层面的抗拒、物理变量、物理距离、物理接触等滥用术语的叙事写法)','生理X / 生理性X (生理反应/生理反馈/生理战栗/生理不适/生理厌恶等以生理作笼统修饰前缀的写法)')
  .replace('身体反应与情绪写具体知觉、动作或后果。禁止用生理X、物理X及其同义术语代替描写；距离、接触直接写相隔多远、谁碰到哪里；叙事中的变量写明实际变了什么。确有专业含义的术语保留。','生理X|生理性X=>具体身体变化，如呼吸变快|指尖发抖|皮肤泛红|肌肉绷紧；禁止以笼统术语概括反应。');
 assert.equal(resolveProseStyleText('tisya_pref_lexical_ban',old),current);
 assert.equal(resolveProseStyleText('tisya_pref_lexical_ban',old+'作者修改'),old+'作者修改');
 assert.deepEqual(scanStyle('物理变量、物理距离、物理接触、物理性排斥、物理层面的抗拒、物理性的触碰。他翻开物理课本。守卫关闭了物理开关。',styleRules({})).map(hit=>hit.text),['物理变量','物理距离','物理接触','物理性排斥','物理层面的抗拒','物理性的触碰']);
});

test('关闭信箱和小剧场后跳过新一轮投递和剧场生成，保留原有偏好',async()=>{
 const config={...defaultWorldlineConfig(),extra_placement:{letter:'off-ball',theater:'off-floor'},focus_character_refs:['away'],theater:{...DEFAULT_THEATER,enabled:true,cast:'followed',timeline:'offstage'}};
 const bundle=fixture(config);
 assert.doesNotMatch(worldlinePromptMaterial(bundle,{roster:narrativeRoster(bundle.state,{scene_ref:'scene'})}),/<theater\b/u);
 const turn=createJourneyMailTurn({getContext:()=>assert.fail('unexpected chat read'),getBinding:()=>assert.fail('unexpected binding read')});
 assert.equal(await turn({bundle,type:'normal'}),null);
});

test('主控和互动角色 · 当前事件在缺少参与者索引时仍按原配置生成一次',()=>{
 const config={...defaultWorldlineConfig(),user_ref:'player',theater:{...DEFAULT_THEATER,enabled:true,cast:'player_interaction',timeline:'current'}};
 const bundle=fixture(config);
 const player={id:'player',level:'主控',name:'主控甲'};
 for(const roster of [undefined,{people:new Map()},{people:new Map([['player',player]])}]){
  const routed=worldlinePromptMaterial(bundle,{roster,omitTheater:true,deliverTheater:()=>assert.fail('duplicate theater directive')});
  assert.doesNotMatch(routed,/小剧场：|<theater\b/);
  const text=worldlinePromptMaterial(bundle,{roster,extraTag:'panels'});
  assert.equal(text.match(/<theater title=/gu)?.length,1);
  assert.match(text,/在 <panels> 内必写一个/);
  assert.match(text,/正文约 300 字/);assert.match(text,/轻松诙谐，丰富人设，日常塑造/);
  assert.match(text,/涉及角色：主控和互动角色/);assert.match(text,/另一位在场参与者/);
  assert.doesNotMatch(text,/候选角色|跳过小剧场/);
 }
 const off=fixture({...config,theater:{...config.theater,enabled:false}});
 assert.doesNotMatch(worldlinePromptMaterial(off),/<theater\b/);
});

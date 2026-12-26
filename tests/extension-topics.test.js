import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {columnCounts,columnPlan,macroText,storyMacros,projectSource,topicBatch,batchRoster} from '../engine/extension-topics.mjs';
import {createSource,createExtensionSources,measureSource,normalizeSource,normalizePlan,theaterConfig,extensionSourceInspection} from '../engine/extension-sources.mjs';
import {parseSourceBook,serializeSourceBook} from '../engine/extension-source-book.mjs';
import {compileSourceGroups} from '../engine/extension-generation.mjs';
import {EXTENSION_PREFERENCE_TABLE as prefs} from '../extension-preferences.mjs';
import {EXTENSION_BLOCK_SCHEMA as block,EXTENSION_ITEM_SCHEMA as item} from '../extension-presentation.mjs';
import {readHandset} from '../engine/companion-policy.mjs';
import {readPhoneTurn} from '../engine/phone-sheet.mjs';
import {phoneTargets} from '../engine/phone-targets.mjs';
import {smsMessages} from '../engine/phone-prompt.mjs';
import {theaterPrompt} from '../engine/theater.mjs';
import {sha256} from '../engine/common.mjs';
import {readWorldExtra} from '../world-extra.js';
import {topicLibrary} from '../extension-topic-editor.js';
import {mountExtensionSources} from '../extension-source-settings.js';

const tag=(i,mode='pin',n=1,type=1)=>({name:topicLibrary[i][0],text:topicLibrary[i][type],mode,n});
const columns=(...rows)=>({mode:'fixed',extra:0,free:false,rows});
const scope={worldId:'w',ownerId:'p',storyBinding:{database:true,entityId:'p',dossierId:'p'}};
function setup(){
 const at='main/one@1',body='渡口公开了停航的消息。';
 const state={schema:{[block.id]:block,[item.id]:item},runtime:{scope:{world_ref:'w',branch_ref:'main',session_ref:'s',audience:'author'},turn_order:[at],sources:{[at]:{branch:'main',body_raw:body,body_sha256:sha256(body),fragments:[{paragraph_id:'P1',chunk_text:body}],settlement:{}}}},
  tables:{T_STATIC_WORLDS:{w:{values:{name:'渡口'}}},T_CHAR_DOSSIER:{p:{values:{name:'林舟'}}},T_SYS_ENTITIES:{p:{values:{name:'林舟'}}},[prefs]:{},[block.id]:{},[item.id]:{}}};
 const db={contextKey:'session',state,revision:1};
 const set=(s)=>{
  const view=s.view;
  state.tables[prefs][view]={values:{row_uuid:view,world_ref:'w',owner_ref:'p',view_id:view,source_plan:normalizePlan(view,{enabled:true,sources:[s]})}};
 };
 return {state,db,set};
}
test('story shorthand expands adjacent Chinese, leaves opaque identifiers, never rescans values or another world',()=>{
 const {state}=setup(),names=storyMacros(state,scope,scope.storyBinding);
 assert.equal(macroText('以user为中心，{{主控}}的{user}only，{{user}} {{故事主控}} {{世界}} {{互动对象}} {{来源}}',names,'组'),'以林舟为中心，林舟的林舟only，林舟 林舟 渡口 互动对象 组');
 const literals='username user_id superuser a.user@site.net https://example.com/user `user` {{unknown}}';
 assert.equal(macroText(literals,names),literals);
 assert.equal(macroText('\\user \\{{主控}} {{user}}',{actor:'$&{{世界}}'}),'user {{主控}} $&{{世界}}');
 assert.equal(macroText('user',storyMacros(state,scope,null)),'主控');
 assert.equal(macroText('user',storyMacros(state,scope,{sourceMode:'prose',name:'夏木'})),'夏木');
 assert.deepEqual(storyMacros(state,{...scope,worldId:'other'},scope.storyBinding),{});
 state.tables.T_CHAR_DOSSIER.p.values.visibility='private';
 assert.equal(macroText('user',storyMacros(state,scope,scope.storyBinding)),'主控');
});
test('stable weighted draw, depletion, high counts, zero generation and validation',()=>{
 const f={...createSource('forum'),columns:columns(tag(1),tag(2,'soft',2),tag(3,'soft',8))};
 const plan=i=>columnPlan(f,{},[i]).map(x=>x[0]);
 assert.deepEqual(plan(3),plan(3));assert.equal(new Set(plan(3)).size,3);
 const many=Array.from({length:240},(_,i)=>plan(i)[1]);assert.ok(many.filter(x=>x==='CP向').length>140);
 f.columns.rows[0].n=130;assert.equal(measureSource(f).posts,130);
 f.columns.mode='plus';f.columns.extra=2;assert.equal(columnCounts(f).total,132);
 f.posts=0;assert.equal(columnCounts(f).total,0);assert.equal(columnPlan(f,{},[]),undefined);
 f.posts=1;f.columns.rows[0].n=100000000;assert.equal(columnPlan(f,{},[],{limit:8}).length,8);
 assert.throws(()=>columnPlan(f,{},[]),{code:'EXTENSION_BATCH_CAPACITY'});
 f.columns.rows[0].n=1;f.columns.rows.push(tag(1));
 assert.throws(()=>normalizeSource('forum',f),{code:'EXTENSION_TOPICS_INVALID'});
});
test('forum, danmaku and theater keep scopes, project only selected columns and round-trip through YAML',()=>{
 const {state,db,set}=setup(),plans={};
 for(const [i,view] of ['forum','danmaku','theater'].entries()){
  const s={...createSource(view,0),name:'{user}only',columns:columns(tag(0,'pin',3,i+1),tag(1,'off',1,i+1))};
  if(i===1)s.count=2;
  set(s);plans[view]={enabled:true,sources:[s]};
 }
 const data=compileSourceGroups(state,scope),j=JSON.parse(data.prompt.split('\n')[1]);
 assert.equal(j.views[0].sources[0].name,'林舟only');
 assert.equal(j.views[0].sources[0].栏目[0][1].includes('林舟'),true);
 assert.equal(j.views[1].sources[0].count,3);
 assert.doesNotMatch(data.prompt,/同人段子/);
 assert.equal(j.rules.filter(x=>x.includes('按栏目顺序')).length,1);
 const portable=serializeSourceBook(plans);
 assert.doesNotMatch(portable,/林舟/);
 assert.deepEqual(parseSourceBook(portable).sources.map(x=>x.columns),Object.values(plans).map(p=>p.sources[0].columns));
 assert.equal(extensionSourceInspection(db).pinnedUnits,9);
 const targets=phoneTargets(db,scope,[],null,'渡口');
 const roster=batchRoster(targets);
 assert.deepEqual(roster.清单.map(r=>r.编号),['1–3','4–6','7–9']);
 const msgs=smsMessages({targets,persona:'',recipient:{name:'乙'},user:'甲',history:[{side:'out',text:'在吗？'}]});
 const content=msgs.map(m=>m.content).join('\n');assert.match(content,/1–3 论坛 · 林舟only/);assert.equal(content.split('[栏目写法]').length,2);
 const r=readHandset('<reply><handset>'+Array.from({length:9},(_,i)=>'<item n="'+(i+1)+'">第'+i+'项</item>').join('')+'</handset></reply>',{targets,privateTexts:[]});
 assert.equal(r.items.length,9);assert.equal(r.items[1].ordinal,2);assert.equal(r.items[1].target,targets[0].id);
 const one=readPhoneTurn('<reply><extra><sms>在的</sms><item n="2">二</item><item n="1">错</item><item n="1">重号</item><item n="10000">越界</item></extra><archive/></reply>',{recipient:{},targets});
 assert.equal(one.itemsInvalid,true);assert.deepEqual(one.items.map(r=>r.text),['二']);
 assert.throws(()=>topicBatch([{schedule:{total:1e8}}]),{code:'EXTENSION_BATCH_CAPACITY'});
});
test('each theater panel is readable and the delivery format is unique, even for multiple titles',()=>{
 const t={...createSource('theater',0),cast:'player_interaction',direction:'回看{{主控}}',columns:columns(tag(4),tag(1))};
 const active=theaterConfig({enabled:true,sources:[t]});let format;
 const prose=theaterPrompt(active,null,{},new Set(),'extra',v=>format=v,{names:{actor:'明棠'}});
 assert.match(format,/2 个 <theater/);assert.match(prose,/回看明棠/);assert.doesNotMatch(prose,/<theater/);
 assert.equal(theaterPrompt({...active,count:0},null,{}),'');
 const reply='<reply><anchor phase="before"/><title>渡口|白天|室外|测试</title><body>1 渡口见面。</body><anchor phase="after"/><extra><theater title="纸袋">第一幕。</theater><theater title="船票">第二幕。</theater></extra><cells/><vars/><archive/><actions/></reply>';
 assert.equal(readWorldExtra(reply).filter(x=>x.tag==='theater').length,2);
});
test('settings save, reload, undo, shared writing and theater changes use the same Matrix draft',async()=>{
 const {db,set}=setup();set(createSource('forum',0));set(createSource('danmaku',0));
 const database={read:async()=>structuredClone(db),commit:async p=>{
  for(const c of p.changes){const rows=db.state.tables[c.tableId]??={};const row=rows[c.recordId]??={values:{}};Object.assign(row.values,structuredClone(c.values))}
  db.revision++;return structuredClone(db)
 }};
 const service=createExtensionSources({database,getScope:()=>scope,assertIdle(){}});
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);
 const ui=mountExtensionSources(w.document,root,{service});
 const hit=async sel=>{const e=root.querySelector(sel);assert.ok(e,sel);e.click();await ui.settled()};
 try{
  await hit('[data-source-view=forum]');await hit('[data-topic-trio]');
  await hit('[data-topic-custom]');await hit('[data-source-undo]');assert.equal(root.querySelectorAll('[data-topic-field=name]').length,3);
  await hit('[data-source-field=topicShare]');await hit('[data-source-save]');
  assert.equal((await service.read()).forum.sources[0].columns.rows.length,3);
  await hit('[data-source-view=danmaku]');assert.match(root.textContent,/本世界共享写法/);
  await hit('[data-source-view=theater]');await hit('[data-topic-trio]');await hit('[data-source-save]');
  const saved=await service.read();assert.equal(saved.theater.sources.length,1);assert.equal(columnCounts(saved.theater.sources[0]).total,3);
 }finally{ui.dispose();w.close()}
});
test('a sparse receipt uses the actual request range, including five-digit numbers',()=>{
 const targets=[{id:'stage',label:'短篇',schedule:{total:10001}}];
 const row=readHandset('<reply><handset><item n="10001">后篇</item><item n="10002">越界</item></handset></reply>',{targets,privateTexts:[]});
 assert.equal(row.items.length,1);assert.equal(row.items[0].ordinal,10001);
 assert.equal(row.missingItems,10000);
});

import audience from '../data/extension-audience.json' with {type:'json'};
import {classicSource} from '../extension-topic-editor.js';
import {nightScope,flavorPlan,flavorRule,stageRule} from '../engine/extension-topics.mjs';
import {duplicateSource} from '../engine/extension-sources.mjs';
import {companionMessages} from '../engine/companion-prompt.mjs';
const choice=(name,text,mode='pin',n=1)=>({name,text,mode,n});
test('88 local templates and 112 independent three-way readings have unique keys and no grants',()=>{
 const seen=new Set();
 for(const p of audience.profiles){
  const s=classicSource(p);
  assert.ok(!s.columns&&!s.receipt&&!s.flavors&&!seen.has(s.id));
  seen.add(s.id);
  assert.ok(p.rec.every(n=>audience.themes[p.view].some(t=>t.name===n)));
  assert.equal(s.id,classicSource(p).id);
  if(s.view==='danmaku')assert.equal(s.min,1);
 }
 assert.equal(seen.size,88);
 assert.equal(new Set(audience.flavors.map(x=>x.name)).size,112);
 assert.equal(audience.flavors.filter(x=>x.kind==='深夜场').length,21);
 assert.ok(audience.flavors.every(x=>x.text.length===3&&x.text.every(t=>t.trim()&&!/成年|自愿/.test(t))));
 for(const [,group] of audience.recipes)for(const n of group)assert.ok(audience.flavors.some(x=>x.name===n));
});
test('main, batch and phone project only this group and only chosen voices, one policy per request',()=>{
 const {state,set,db}=setup();
 for(const [i,view] of ['forum','danmaku','theater'].entries()){
  const s=createSource(view,0);
  if(i<2)s.receipt=i?'喊话':'旁听';
  else {s.count=2;s.cast='player_interaction';s.timeline='current'}
  s.flavors={extra:0,rows:[choice('私有标签','写法'+i+'{{主控}}'),choice('私下','不要发送','soft',3),choice('不要发','未选写法','off')]};
  if(i===2)s.flavors.rows.push(choice('第二','第二幕'),choice('第三','又回第一幕'));
  set(s);
 }
 const text=compileSourceGroups(state,scope).prompt,config=JSON.parse(text.split('\n')[1]);
 assert.equal(config.views[0].sources[0].access.主控,'旁听');
 assert.equal(config.views[1].sources[0].access.主控,'喊话');
 assert.deepEqual(config.views[0].sources[0].口味,['写法0林舟']);
 assert.deepEqual(config.views[1].sources[0].口味,['写法1林舟']);
 assert.doesNotMatch(text,/写法2|不要发送|未选写法|私有标签/);
 assert.equal(text.split(flavorRule).length,2);
 assert.doesNotMatch(compileSourceGroups(state,{...scope,storyBinding:null}).prompt,/旁听|喊话/);
 const targets=phoneTargets(db,scope,[],null,'渡口');
 const roster=batchRoster(targets);
 assert.deepEqual(roster.清单[2].逐幕口味,[['写法2林舟','又回第一幕'],['第二幕']]);
 const reply=readHandset('<reply><handset><item n="1">已交付</item></handset></reply>',{targets,privateTexts:[]});
 assert.match(reply.items[0].label,/ · 旁听/);
 const combined=companionMessages('',{本轮正文:'正文',...roster});
 const phone=smsMessages({targets,persona:'',recipient:{name:'乙'},user:'甲',history:[{side:'out',text:'在吗'}]});
 for(const msgs of [combined,phone]){
  const raw=msgs.map(m=>m.content).join('\n');
  for(const key of [flavorRule,stageRule,'写法0林舟','写法1林舟','写法2林舟','又回第一幕'])assert.equal(raw.split(key).length,2,key);
  assert.doesNotMatch(raw,/未选写法|不要发送|私有标签/);
 }
 const t=theaterConfig(state.tables[prefs].theater.values.source_plan);
 assert.match(theaterPrompt(t,null,{},new Set(),'extra',null,{names:{actor:'林舟'}}),/逐幕口味 \[\["写法2林舟","又回第一幕"\],\["第二幕"\]\]/u);
 const only=companionMessages('',batchRoster(targets.slice(-1))).map(m=>m.content).join('\n');
 assert.ok(only.includes(stageRule)&&!only.includes(flavorRule));
 const stats=extensionSourceInspection(db);assert.equal(stats.flavorSources,3);assert.equal(stats.visibleGroups,2);
 assert.doesNotMatch(JSON.stringify(stats),/私下|私有标签|不要发送|林舟/);
});
test('night selections are scoped to cast, never copied or exported and never override zero or identity changes',()=>{
 const {state,set,db}=setup(),actor=state.tables.T_CHAR_DOSSIER.p.values;
 actor.age=27;
 const key=nightScope(state,scope,scope.storyBinding);
 state.tables.T_PREF_WORLDLINE={'worldline:current':{values:{focus_character_refs:'[]'}}};
 assert.equal(nightScope(state,scope,scope.storyBinding),key);
 state.tables.T_PREF_WORLDLINE['worldline:current'].values.focus_character_refs='["new-cast"]';
 assert.notEqual(nightScope(state,scope,scope.storyBinding),key);
 state.tables.T_PREF_WORLDLINE['worldline:current'].values.focus_character_refs=[];
 const s={...createSource('forum',0),flavors:{night:key,extra:1,rows:[choice('普通','正常偏爱','soft'),{...choice('单选','夜间作品'),night:true}]}};
 set(s);assert.match(compileSourceGroups(state,scope).prompt,/夜间作品/);
 assert.doesNotMatch(JSON.stringify(duplicateSource(s)),/夜间作品|night/);
 assert.throws(()=>normalizeSource('forum',{...s,receipt:'喊话'}));
 assert.throws(()=>normalizeSource('forum',{...s,flavors:{extra:-1,rows:[]}}),{code:'EXTENSION_FLAVOR_INVALID'});
 assert.throws(()=>normalizeSource('forum',{...s,mode:'all',flavors:undefined,receipt:'旁听'}));
 const plans={forum:{enabled:true,sources:[s]},danmaku:{enabled:false,sources:[]},theater:{enabled:false,sources:[]}};
 assert.doesNotMatch(serializeSourceBook(plans),/夜间作品|night|receipt/);
 actor.age=12;assert.doesNotMatch(compileSourceGroups(state,scope).prompt,/夜间作品/);
 assert.doesNotMatch(JSON.stringify(batchRoster(phoneTargets(db,scope,[],null,'渡口'))),/夜间作品/);
 assert.equal(flavorPlan({...s,posts:0},{},[],key),undefined);
 const options={...s,flavors:{rows:[choice('固','固'),choice('甲','甲','soft',3),choice('乙','乙','soft',12)],extra:1}};
 const first=flavorPlan(options,{},[11]);assert.deepEqual(first,flavorPlan(options,{},[11]));assert.equal(first[0],'固');assert.equal(first.length,2);
 const all=flavorPlan({...options,flavors:{...options.flavors,extra:1e12}},{},[11]);
 assert.equal(new Set(all).size,3);
});
test('classic picker and custom flavors persist through Matrix service for all views',async()=>{
 const {db}=setup();
 const database={read:async()=>structuredClone(db),commit:async p=>{
  for(const c of p.changes){const rows=db.state.tables[c.tableId]??={};const row=rows[c.recordId]??={values:{}};Object.assign(row.values,structuredClone(c.values))}
  db.revision++;return structuredClone(db)
 }};
 const service=createExtensionSources({database,getScope:()=>scope,assertIdle(){}});
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);
 const ui=mountExtensionSources(w.document,root,{service});
 const hit=async sel=>{const e=root.querySelector(sel);assert.ok(e,sel);e.click();await ui.settled()};
 const open=label=>{const el=[...root.querySelectorAll('summary')].find(x=>x.textContent.includes(label)).parentElement;el.open=true;el.dispatchEvent(new w.Event('toggle'))};
 try{
  for(const view of ['forum','danmaku','theater']){
   await hit('[data-source-view='+view+']');open('同好放映室');
   await hit('[data-classic-use='+view+']');open('同好放映室');await hit('[data-classic-use='+view+']');
   open('题材与口味 · 112');await hit('[data-tag-category="强制爱与败北"]');await hit('[data-flavor-tag="高岭之花"]');
   await hit('[data-flavor-custom]');
   const t=[...root.querySelectorAll('textarea[data-topic-field=text]')].find(n=>!n.value);
   t.value='只属于本来源的写法';t.dispatchEvent(new w.Event('input'));
   await hit('[data-source-save]');
   const saved=(await service.read())[view],fresh=saved.sources.filter(x=>x.origin);
   assert.equal(fresh.length,1);assert.equal(fresh[0].flavors.rows.length,2);assert.equal(fresh[0].flavors.rows[1].text,t.value);
  }
 }finally{ui.dispose();w.close()}
});

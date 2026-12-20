import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {applyGeneration,generationDefaults,generationValues} from '../engine/generation.mjs';
import {applyOutputConfiguration} from '../engine/output-config.mjs';
import {Window} from 'happy-dom';
import {indexedDB,IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {Runtime} from '../engine/runtime.mjs';
import {sha256,clone,stable} from '../engine/common.mjs';
import {evaluate,WorldClock} from '../engine/math.mjs';
import {configureTags,DEFAULT_TAGS,normalizeEnvelope,rewriteTagReferences,validateTags,isMatrixReply} from '../engine/tags.mjs';
import {acceptReply,parseReply} from '../engine/reply.mjs';
import {reconcile,inversePatch,rewind} from '../engine/journal.mjs';
import {initializeState,materials,extendMatrixCatalog} from '../engine/materials.mjs';
import {baseline,compilePrompts,identitySlots,applyCompiledMessages,createConfiguration} from '../engine/config.mjs';
import {inspectMessage} from '../reader.js';
import {Controller,indexedStorage} from '../engine/controller.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';
const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
function engine(){const e=new Runtime();e.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'},{key:'money',type:'NUMBER'},{key:'carry',type:'BAG'},{key:'tags',type:'TAGS'}]);e.newRecord('ACTOR',{name:'阿青',hp:10,money:30,carry:{草药:2},tags:[]},'u01');return e;}
function reply(cells='',body='1 门开了。'){return '<reply id="tisya-onepass-1"><task/><anchor phase="before">构想|开始\n与用户互动|开心|来了</anchor><title>门内|傍晚|屋内|世界</title><body>'+body+'</body><anchor phase="after">变局|灯亮了</anchor><extra/><cells>'+cells+'</cells><vars/><archive>事件|e01：门开了</archive><actions>观察|我看看窗外|风声</actions></reply>';}
test('browser hashes preserve Unicode bytes',()=>{for(const s of ['', 'abc','世界🌙'.repeat(500)])assert.equal(sha256(s),createHash('sha256').update(s).digest('hex'));});
// ACTOR has the identity row followed by name, hp and money. Values are absolute.
const actorCells=(hp,money)=>'【Act01】\n3：'+hp+' | P1'+(money===undefined?'':'\n4：'+money+' | P1');
const turn=(uid,hp,money)=>({uid,role:'assistant',text:reply(actorCells(hp,money))});
test('three turns retain raw source and committed fields while an unregistered semantic archive stays visibly pending',()=>{
 const e=engine(),raw=reply(actorCells(7,30.1)),r=acceptReply(e,raw,'a');
 assert.equal(r.status,'COMMITTED');assert.equal(r.result.operations[0].status,'COMMITTED');
 assert.equal(e.get('阿青.hp'),7);assert.equal(e.get('阿青.money'),30.1);
 assert.equal(e.data.runtime.sources['main/a@1'].reply_raw,raw);
 assert.equal(acceptReply(e,raw,'a').status,'REPLAY');assert.equal(e.get('阿青.hp'),7);
 acceptReply(e,reply(),'b');assert.equal(e.data.runtime.archive.length,0);
 acceptReply(e,reply(),'c');assert.equal(e.data.runtime.archive.length,0);
 assert.equal(e.data.runtime.archive_queue[0].status,'blocked');
 assert(r.result.warnings.some(w=>w.code.startsWith('ARCHIVE_')));
 assert.equal(e.data.runtime.sources['main/a@1'].reply_raw,raw);
});
test('a malformed field rejects the whole group and leaves its raw source available',()=>{
 const e=engine(),raw=reply(actorCells(7,30.1)+'\n999：1 | P1'),r=acceptReply(e,raw,'bad');
 assert.equal(r.status,'COMMITTED');assert.equal(r.result.operations[0].status,'FAILED');
 assert(r.result.warnings.some(w=>w.code==='CELL_FORM_FAILED'));
 assert.equal(e.get('阿青.hp'),10);assert.equal(e.get('阿青.money'),30);
 assert.equal(e.data.runtime.sources['main/bad@1'].reply_raw,raw);
 assert.equal(acceptReply(e,raw,'bad').status,'REPLAY');
});
test('edit, swipe and delete rebase a descendant once while retaining independent predecessor fields',()=>{
 const state=engine().data,a=turn('a',8,29),b=turn('b',5),edited=turn('a',9,28);
 const values=()=>r.bundle.state.tables.ACTOR.u01.values;
 let r=reconcile({state},[a,b]);assert.equal(values().hp,5);assert.equal(values().money,29);
 r=reconcile(r.bundle,[edited,b]);assert.equal(values().hp,5);assert.equal(values().money,28);
 assert.equal(r.result.rewound,2);assert.equal(r.result.replayed_descendants,1);
 r=reconcile(r.bundle,[edited]);assert.equal(values().hp,9);assert.equal(values().money,28);
 r=reconcile(r.bundle,[a]);assert.equal(values().hp,8);assert.equal(values().money,29);
 assert.equal(reconcile(r.bundle,[a]).result.processed,0);
});
test('manual edits retain chronological placement when earlier prose changes',()=>{
 const a=turn('a',8),b=turn('b',17),edited=turn('a',6);
 let r=reconcile({state:engine().data},[a]);
 r.bundle.manual_edits=[{uid:'manual:m',after_uid:'a',patch:[{op:'set',path:['tables','ACTOR','u01','values','hp'],value:20}]}];
 for(const first of [a,edited]){
  r=reconcile(r.bundle,[first,b]);assert.equal(r.bundle.state.tables.ACTOR.u01.values.hp,17);
  assert.deepEqual(r.bundle.journal.entries.map(entry=>entry.uid),['a','manual:m','b']);
  r=reconcile(r.bundle,[first]);assert.equal(r.bundle.state.tables.ACTOR.u01.values.hp,20);
 }
});
test('registered item action rolls back all costs and supports receipt replay',()=>{const e=engine();e.registerTable('X_ITEM_SPECS',[{key:'name',type:'TEXT'},{key:'use_effects',type:'JSON'}]);e.newRecord('X_ITEM_SPECS',{name:'草药',use_effects:[{op:'ADD',target:'阿青.hp',value:4}]},'herb');assert.equal(e.action('USE',{actor:'阿青',item:'草药'},'use1').status,'COMMITTED');assert.equal(e.get('阿青.hp'),14);assert.equal(e.action('USE',{actor:'阿青',item:'草药'},'use1').status,'REPLAY');assert.equal(e.get('阿青.carry').草药,1);e.set('X_ITEM_SPECS#herb.use_effects',[{op:'ADD',target:'阿青.missing',value:1}]);assert.equal(e.action('USE',{actor:'阿青',item:'草药'},'bad').status,'FAILED');assert.equal(e.get('阿青.carry').草药,1);});
test('Python MT19937 save continues exact rejection-sampled dice after restart',()=>{const e=engine();assert.deepEqual(Array.from({length:8},()=>e.roll(20)),[13,14,2,9,17,16,13,10]);const restored=new Runtime(JSON.parse(JSON.stringify(e.data)));assert.deepEqual(Array.from({length:4},()=>restored.roll(20)),[16,12,19,7]);assert.equal(restored.data.runtime.rng_state[1][624],22);});
test('formula lazy branches, decimals, chained dependencies and clocks',()=>{assert.equal(evaluate('IF(FALSE, 1/0, 0.1+0.2)'),.3);assert.equal(evaluate('SUM([1,2,3])'),6);assert.equal(evaluate('-2^2'),-4);const c=new WorldClock({mode:'MONTH_TABLE',year:2024,month:2,day:28,hour:23,minute:50});c.advance('+20m');assert.equal(c.c.day,29);assert.equal(c.c.hour,0);assert.throws(()=>new WorldClock(),/历法/);});
test('all catalog schemas load; secrets and foreign branch data do not leak into material slots',()=>{const e=new Runtime(initializeState(catalog,{world_ref:'w',session_ref:'s',branch_ref:'b'}));assert.equal(Object.keys(e.data.schema).length,225);for(const id of ['X_ATLAS_INDEX','X_ATLAS_WRITE_QUEUE','X_ATLAS_META']){assert.equal(e.data.schema[id].program_owned,true,id);assert.equal(e.data.schema[id].prompt_omit,true,id);assert.equal(e.data.schema[id].record_kind,'runtime_internal',id);}const core=JSON.parse(readFileSync(new URL('./fixtures/core-table-contract-1e7ba720.json',import.meta.url),'utf8'));assert.equal(Object.keys(core.tables).length,139);for(const [id,fields]of Object.entries(core.tables)){assert(e.data.schema[id],'core table retained: '+id);for(const [key,type]of Object.entries(fields)){const currentKey={overall_physique:'body_build',legacy_f0344:'fixed_layout',crowd_and_clothing:'common_crowds',ethnicity_culture:'ethnicity',nationality_legal_status:'nationality',sensory_impression:'body_scent',fatal_fracture_points:'fears',emotion_handling:'emotion_pattern',cadence:'sentence_length',ability_costs_limits:'shared_ability_costs',unique_narrative_role:'narrative_role',past_current_boundary:'past_fact_boundary',promises_tacit:'promises',access_changes:'temporary_access_rules',stage_validity:'relation_stage',relative_anchor:'relative_anchor_ref'}[key]??key;const expectedType=key==='stage_validity'?'LONG_TEXT':type;assert.equal(e.data.schema[id].fields.find(f=>f.key===currentKey)?.type,expectedType,id+'.'+currentKey);}}e.newRecord('T_CHAR_DOSSIER',{name:'阿青'},'u');const text=materials(e);assert.match(text.tisya_material_focus_entities,/【Ch01】【人物原点档案／已有：阿青〔1〕】/);assert.match(text.tisya_material_cell_prompts,/\[FORM\.ALL_TABLES\]/);assert.match(text.tisya_material_cell_prompts,/@TABLE\(人物原点档案\)\n【ch】\n/);assert.doesNotMatch(text.tisya_material_cell_prompts,/@ROW\+.*JSON/);assert.equal(Object.values(text).filter(s=>s.includes('【人物原点档案／已有：阿青〔1〕】')).length,1);});
test('host loading and state initialization share one idempotent catalog assembly',async()=>{
 const host=createMatrixHost({getContext:()=>({extensionSettings:{}}),getSource:()=>({}),loadCatalog:async()=>catalog,persistSettings:async()=>true,persistMetadata:async()=>true});
 const loaded=await host.catalog(),expected=extendMatrixCatalog(catalog),state=initializeState(catalog);
 assert.deepEqual(loaded,expected);const repeated=extendMatrixCatalog(loaded);assert.deepEqual(repeated,loaded);assert.equal(repeated,loaded,'an already complete catalog must not be deep-cloned and extended a second time');
 const damaged=clone(loaded),preferences=damaged.tables.find(table=>table.id==='T_PREF_SELECTION_OPTIONS');preferences.fields=preferences.fields.filter(field=>field.key!=='preference_group');
 const repaired=extendMatrixCatalog(damaged);assert.notEqual(repaired,damaged);assert(repaired.tables.find(table=>table.id==='T_PREF_SELECTION_OPTIONS').fields.some(field=>field.key==='preference_group'),'missing content still triggers completion');
 assert.deepEqual(Object.fromEntries(loaded.tables.map(table=>[table.id,table])),state.schema);
 for(const id of ['T_CHAR_MEASURES','T_SYS_OFFSTAGE_RULES','T_SYS_CHANGE_LOG'])assert(state.schema[id],id);
 assert(state.schema.T_PREF_SELECTION_OPTIONS.fields.some(field=>field.key==='preference_group'));
});
test('custom tags share reader, preset references and historical aliases; raw embedded payload stays exact',()=>{const a={...DEFAULT_TAGS,body:'replyboby',reply:'myReply'},b={...DEFAULT_TAGS,body:'storyBody',reply:'myReply'};configureTags(b,[a]);const raw=reply('', '1 文中含有 bodyguard 和 <span>body</span>。').replaceAll('<reply ','<myReply ').replaceAll('</reply>','</myReply>').replaceAll('<body>','<replyboby>').replaceAll('</body>','</replyboby>');assert(isMatrixReply(raw));assert.equal(parseReply(raw,'a').body_raw,'1 文中含有 bodyguard 和 <span>body</span>。');assert.equal(inspectMessage(raw).body.value,'1 文中含有 bodyguard 和 <span>body</span>。');assert.match(rewriteTagReferences('<body>body</body> @S.body bodyguard',DEFAULT_TAGS,b),/<storyBody>storyBody<\/storyBody> @S.body bodyguard/);assert.throws(()=>validateTags({body:'script'}));assert.throws(()=>validateTags({body:'title'}));configureTags();});
test('@u wish and database-bound user remain separate and missing binding is visible',async()=>{const config={tags:{...DEFAULT_TAGS,body:'narration'},prompts:{},story:{userName:'阿青',wish:'多写对话',userBinding:{database:true,entityId:'e',dossierId:'d'}}};const c={loadWorldInfo:async()=>({entries:{7:{uid:7,content:'青衣旅人名为{{user}}，同伴{{char}}；文档示例<body>片段</body>。'}}})};const rt=new Runtime(initializeState(catalog));rt.newRecord('T_CHAR_DOSSIER',{name:'阿青',public_identity:'青衣旅人名为{{user}}，同伴{{char}}；文档示例<body>片段</body>。'},'d');rt.newRecord('T_SYS_ENTITIES',{kind:'character',origin_record_ref:'r'},'e');rt.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'e',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'d',reference_kind:'record'},'r');c.tisyaReadDatabase=async()=>({state:rt.data});const slots=await identitySlots(c,config,'屏幕外的创作者');assert.match(slots.tisya_contractor_wish,/屏幕外的创作者/);assert.doesNotMatch(slots.tisya_user_identity,/屏幕外/);assert.match(slots.tisya_user_identity,/青衣旅人/);const p=compilePrompts(baseline,config,slots);assert.match(p.prompts.find(p=>p.identifier==='tisya_pref_narrative').content,/阿青/);assert.doesNotMatch(p.prompts.find(p=>p.identifier==='tisya_registry').content,/<body\b/);await assert.rejects(()=>identitySlots({tisyaReadDatabase:async()=>({state:initializeState(catalog)})},config,''),/不存在/);});
test('native merged prompt replacement leaves user and tool history exact',()=>{const source={prompts:[{identifier:'x',content:'one {{user}}',role:'system'}],order:[{identifier:'x',enabled:true}]},compiled={prompts:[{identifier:'x',content:'two 阿青',role:'system'}]},messages=[{role:'system',content:'head\none 原生名\ntail'},{role:'user',content:'one 原生名'},{role:'tool',content:'{"x":1}'}];const out=applyCompiledMessages(messages,source,compiled,s=>s.replace('{{user}}','原生名'));assert.equal(out[0].content,'head\ntwo 阿青\ntail');assert.deepEqual(out.slice(1),messages.slice(1));assert.equal(messages[0].content,'head\none 原生名\ntail');});
test('engine workspace storage uses the sole IndexedDB framework',()=>{const source=readFileSync(new URL('../engine/controller.mjs',import.meta.url),'utf8');assert.doesNotMatch(source,/indexedDB\.open\s*\(/);assert.match(source,/openDatabase\(/);assert.match(source,/idbTransact\(/);});
test('IndexedDB cold reopen and competing revision commit',async()=>{const s=indexedStorage(indexedDB);await s.set('test-save',{local_revision:1,state:engine().data});assert.equal(await s.commit('test-save',0,{local_revision:2}),false);assert.equal(await s.commit('test-save',1,{local_revision:2,state:engine().data}),true);assert.equal((await indexedStorage(indexedDB).get('test-save')).local_revision,2);});
test('advancing CAS loads only a verified head and falls back for a missing head',async t=>{
 const s=indexedStorage(new IDBFactory()),key='cas-head-fast-path',state=engine().data,bundle={local_revision:1,state};
 await s.set(key,bundle);
 const {get}=IDBObjectStore.prototype;
 let bundleReads=0;
 t.mock.method(IDBObjectStore.prototype,'get',function(requestKey){if(requestKey===key)bundleReads++;return get.call(this,requestKey);});
 assert.equal(await s.commit(key,0,{local_revision:2,state}),false);
 assert.equal(await s.commit(key,1,{local_revision:2,state}),true);
 assert.equal(bundleReads,0);
 assert.equal(await s.commit(key,2,{local_revision:2,state,different:true}),false);
 assert.equal(bundleReads,1);
 await s.set(key,{local_revision:6});
 assert.equal(await s.stat(key),undefined);
 assert.equal(await s.commit(key,6,{local_revision:7,state}),true);
 assert.equal(bundleReads,2);
});
test('IndexedDB workspace heads commit atomically and preserve clean identities only for equal content',async()=>{
 const s=indexedStorage(indexedDB),key='test-workspace-head',state=engine().data;await s.set(key,{local_revision:4,state});const first=await s.stat(key);assert.equal(first.format,'tisya.workspace-head/1');assert.equal(first.revision,4);
 const clean={state,local_revision:4};assert.equal(await s.commit(key,4,clean),true);assert.deepEqual(await s.stat(key),first,'unchanged commits retain the workspace token');assert.equal(s.workspaceToken(clean),first.token,'the exact committed object carries its token receipt for cache adoption');
 assert.equal(await s.commit(key,4,{state,local_revision:4,conflict:true}),false,'same revision with different bytes fails closed');assert.deepEqual((await s.get(key)).state,state);
 const changed={state,local_revision:5};assert.equal(await s.commit(key,4,changed),true);const second=await s.stat(key);assert.equal(second.revision,5);assert.notEqual(second.token,first.token);assert.equal(s.workspaceToken(changed),second.token);assert.deepEqual(await s.get(key),changed);
});
test('an existing same-owner binding accepts its workspace head without reading the authoritative bundle',async()=>{
 const key=JSON.stringify(['character','0','workspace-bound']),ctx={chatId:'workspace-bound',characterId:0,chat:[],chatMetadata:{tisya_engine:{chat_uid:'workspace-owner',owner_chat_key:key,enabled:true}},extensionSettings:{}};
 const controller=new Controller({getContext:()=>ctx,storage:{stat:async id=>({format:'tisya.workspace-head/1',owner:id,revision:9,token:'workspace-token'}),get:async()=>{throw Error('authoritative bundle read');}},createState:async()=>{throw Error('unexpected initialization');},request:async()=>{throw Error('unexpected reconcile');}});
 assert.deepEqual(await controller.ensureBound(async()=>{throw Error('unexpected state creation');}),{status:'existing',key,id:'workspace-owner',enabled:true});
});
test('database peeks share one evidenced workspace read and invalidate on native edits',async()=>{
 const base=indexedStorage(indexedDB);let stats=0;const storage={...base,stat:async(...args)=>{stats++;return base.stat(...args);}},ctx={chatId:'shared-peek',characterId:0,chat:[{is_user:true,mes:'开场'}],chatMetadata:{},extensionSettings:{},saveChat:async()=>true,saveSettingsDebounced(){}};
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true});await host.initialize();await host.flushProjectionCache();stats=0;
 const phone=await host.peekDatabase('phone-turn'),extension=await host.peekDatabase('extension-turn');
 assert.deepEqual(phone.state.tables,{});assert.deepEqual(extension.state.tables,{});
 assert.equal(host.historyPerformanceReport().emptyTurnReads,2);
 const first=await host.peekDatabase();first.state.tables.T_CHAR_DOSSIER.client_mutation={values:{name:'不得污染共享读取'}};
 const second=await host.peekDatabase();assert.equal(stats,1);assert.equal(second.state.tables.T_CHAR_DOSSIER.client_mutation,undefined);assert.notEqual(first,second);
 ctx.chat[0].mes='原地编辑后的开场';await host.peekDatabase();assert.equal(stats,2);await host.flushProjectionCache();
});
test('concurrent database readers share one bundle while a newer head can read independently',async()=>{
 const base=indexedStorage(new IDBFactory()),ctx={chatId:'database-flight',characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true};
 let id,unblock,started,reads=0;
 const pending=new Promise(resolve=>{unblock=resolve;}),firstRead=new Promise(resolve=>{started=resolve;});
 const storage={...base,async get(key){
  const value=await base.get(key);
  if(key===id&&++reads===1){started();await pending;}
  return value;
 }};
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true});
 await host.import({state:engine().data});await host.flushProjectionCache();id=ctx.chatMetadata.tisya_engine.chat_uid;
 const before=await base.get(id);
 ctx.chat.push({is_user:true,mes:'尚未保存身份的新楼'});
 const a=host.readDatabase(),b=host.peekDatabase();
 try{
  await firstRead;
  for(let i=0;i<20&&!host.projectionCacheReport().sharedBundleReads;i++)await new Promise(resolve=>setImmediate(resolve));
  assert.equal(host.projectionCacheReport().sharedBundleReads,1);assert.equal(reads,1);
  assert.equal(await base.commit(id,before.local_revision,{...before,local_revision:before.local_revision+1}),true);
  const fresh=await host.readDatabase();
  assert.equal(fresh.revision,before.local_revision+1);assert.equal(reads,2);
 }finally{unblock();}
 const [older,peek]=await Promise.all([a,b]);
 assert.equal(older.revision,before.local_revision);assert.equal(peek.revision,before.local_revision);
 assert.notEqual(older.state,peek.state);
});
test('new settings screen saves tag map without legacy configuration',async()=>{const w=new Window();globalThis.Option=w.Option;const c={extensionSettings:{}},store=createConfiguration({getContext:()=>c,persist:async()=>true});const root=w.document.createElement('div');w.document.body.append(root);const ui=mountMatrixConfiguration(w.document,root,{service:{config:store}});await ui.ready;assert(root.querySelector('[data-preference-group]'));root.querySelector('[data-ui-page="output"]').click();await new Promise(r=>setTimeout(r,0));[...root.querySelectorAll('button')].find(b=>b.textContent==='回复格式').click();await new Promise(r=>setTimeout(r,0));assert.equal(root.querySelectorAll('.tisya-sub-card input').length,10);const body=[...root.querySelectorAll('label')].find(l=>l.textContent.startsWith('正文')).querySelector('input');body.value='replyboby';body.dispatchEvent(new w.Event('input'));[...root.querySelectorAll('button')].find(b=>b.textContent==='保存更改').click();await new Promise(r=>setTimeout(r,0));assert.equal(store.read().tags.body,'replyboby');assert.equal(c.extensionSettings.缇斯亚配置,undefined);ui.dispose();configureTags();await w.happyDOM.close();});
test('native host round trip binds once, compiles all slots, settles and resumes from saved state',async()=>{
 const macros=new Map(),disk=new Map();let saves=0;const ctx={extensionSettings:{},chatMetadata:{},chatId:'tisya-matrix-chat',characterId:0,characters:[{name:'世界'}],chat:[{is_user:true,mes:'开场'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>{saves++;return true;},saveSettingsDebounced(){},loadWorldInfo:async()=>({entries:{7:{uid:7,content:'青衣旅人名为{{user}}，同伴{{char}}；文档示例<body>片段</body>。'}}})};const source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)},storage={get:async k=>clone(disk.get(k)),set:async(k,v)=>disk.set(k,clone(v)),commit:async(k,n,v)=>{if((disk.get(k)?.local_revision??0)!==n)return false;disk.set(k,clone(v));return true;}};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'屏幕用户':k==='char'?'世界':raw);
 const options={getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,persona:()=> '屏幕外的创作者',expand};
 const host=createMatrixHost(options);host.register();await host.initialize();const db=await host.readDatabase();await host.commitDatabase({operationId:'identity-fixture',expectedRevision:db.revision,contextKey:db.contextKey,changes:[{tableId:'T_CHAR_DOSSIER',recordId:'identity-dossier',values:{name:'阿青',manifest:'青衣旅人名为{{user}}，同伴{{char}}；文档示例<body>片段</body>。'}},{tableId:'T_SYS_ENTITIES',recordId:'identity-entity',values:{kind:'character',origin_record_ref:'identity-origin'}},{tableId:'M_FIELD_REFERENCES',recordId:'identity-origin',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'identity-entity',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'identity-dossier',reference_kind:'record'}}]});const config=host.config.read();config.tags.body='replyboby';config.story={userName:'阿青',userBinding:{database:true,entityId:'identity-entity',dossierId:'identity-dossier'},wish:'多写对话'};await host.config.save(config);host.setRevision({mode:'whole',selected:[],direction:'放慢',source:'旧候选',paragraphs:[]});host.setUserRevision({current:'开场',previous:'旧开场'});await host.before('normal');const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));const messages=source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}));const identityText=expand(source.prompts.find(p=>p.identifier==='tisya_user_identity').content);await assert.rejects(()=>host.payloadReady({messages:messages.filter(m=>!m.content.includes(identityText))}),e=>['USER_IDENTITY_COUNT','PROMPT_MATCH'].includes(e.code));await assert.rejects(()=>host.payloadReady({messages:[...messages,{role:'system',content:identityText}]}),e=>['USER_IDENTITY_COUNT','PROMPT_MATCH'].includes(e.code));const input={messages};await host.payloadReady(input);const prompt=JSON.stringify(input.messages);assert.match(prompt,/<replyboby /);assert.match(prompt,/青衣旅人名为阿青，同伴世界；文档示例<replyboby>片段<\/replyboby>。/);assert.match(prompt,/屏幕外的创作者/);assert(!prompt.includes('{{tisya_'));assert.equal(input.messages.filter(m=>/^\[REGISTRY\]/.test(m.content)).length,1);assert(!prompt.includes('<ONEPASS_STATE>'));assert.match(prompt,/revision-material/);assert.match(prompt,/user-rewrite-material/);assert.match(prompt,/放慢/);
 const person=name=>reply('【ch】\n3：'+name+' | P1','1 '+name+'进屋了。').replace('<archive>事件|e01：门开了</archive>','<archive/>').replaceAll('<body>','<replyboby>').replaceAll('</body>','</replyboby>');
 const find=(saved,name)=>Object.entries(saved.state.tables.T_CHAR_DOSSIER).filter(([,row])=>row.values.name===name).map(([id])=>id);
 ctx.chat.push({is_user:false,mes:person('来客甲')});
 await host.event('GENERATION_ENDED');
 const ids=find(await host.export(),'来客甲');assert.equal(ids.length,1);
 const reopened=createMatrixHost(options);await reopened.sync();
 assert.equal((await reopened.export()).state.runtime.turn_order.length,1);
 assert.deepEqual(find(await reopened.export(),'来客甲'),ids);assert(saves>=2);
 await reopened.before('normal');
 ctx.chat.push({is_user:false,mes:person('未采纳')});
 await reopened.event('GENERATION_STOPPED');await reopened.sync();
 assert.deepEqual(find(await reopened.export(),'未采纳'),[]);
 await reopened.event('MESSAGE_SWIPED',ctx.chat.length-1);
 assert.equal(find(await reopened.export(),'未采纳').length,1);configureTags();
});
test('all scalar generation settings reach native settings, preserve connection and rollback failed saves',async()=>{
 const ctx={extensionSettings:{},chatCompletionSettings:{temp_openai:.7,custom_url:'unchanged',custom_model:'unchanged'},ToolManager:{RECURSE_LIMIT:10}};
 const undo=applyGeneration(ctx,generationDefaults);assert.equal(Object.keys(generationDefaults).length,46);assert.equal(ctx.chatCompletionSettings.temp_openai,1.2);assert.equal(ctx.chatCompletionSettings.stream_openai,true);assert.equal(ctx.chatCompletionSettings.openai_max_context,128000);assert.deepEqual(generationValues(ctx),generationDefaults);assert.equal(ctx.chatCompletionSettings.custom_url,'unchanged');undo();assert.deepEqual(ctx.chatCompletionSettings,{temp_openai:.7,custom_url:'unchanged',custom_model:'unchanged'});
 const store=createConfiguration({getContext:()=>ctx,persist:async()=>{throw Error('disk full');}}),next=store.read();next.generation={temperature:.3,stream_openai:true};await assert.rejects(store.save(next),/disk full/);assert.equal(ctx.chatCompletionSettings.temp_openai,.7);assert.equal(ctx.chatCompletionSettings.stream_openai,undefined);assert.equal(store.read().revision,0);assert.throws(()=>applyGeneration(ctx,{custom_url:'replace'}),/不支持/);
});
test('a fork inherits the parent story binding and its own changes do not alter the parent',async()=>{
 const parent=JSON.stringify(['character','0','parent']),ctx={extensionSettings:{},chatMetadata:{},characterId:0,chatId:'parent'},store=createConfiguration({getContext:()=>ctx,persist:async()=>true});let value=store.read();value.story={userName:'阿青',userBinding:{database:true,entityId:'identity-entity',dossierId:'identity-dossier'},wish:'并肩'};await store.save(value);ctx.chatId='branch';ctx.chatMetadata.tisya_engine={origin_chat_keys:[parent]};assert.equal(store.read().story.userName,'阿青');value=store.read();value.story.userName='阿白';await store.save(value);ctx.chatId='parent';assert.equal(store.read().story.userName,'阿青');
});
test('selected narrative settings replace the contract length, action range and view, then custom body tags compile',()=>{
 const p=clone(baseline),values={person:'first',min_length:700,max_length:1100,actions_min:3,actions_max:5,length_unit:'字',language:'中文'};applyOutputConfiguration(p.prompts,values);const registry=p.prompts.find(p=>p.identifier==='tisya_registry').content;assert.match(registry,/<body min="700" max="1100" unit="字"/);assert.match(registry,/<actions min="3" max="5"/);assert.match(p.prompts.find(p=>p.identifier==='tisya_pref_narrative').content,/以故事主角的第一人称叙事/);assert.throws(()=>applyOutputConfiguration(clone(baseline).prompts,{min_length:2000,max_length:1}),/范围/);
 const compiled=compilePrompts(baseline,{tags:{...DEFAULT_TAGS,body:'replyboby'},prompts:{},story:{userName:'阿青',play:{parameters:{min_length:700,max_length:1100,actions_min:3,actions_max:5}}}},{tisya_output_configuration:JSON.stringify(values)});const finalRegistry=compiled.prompts.find(p=>p.identifier==='tisya_registry').content;assert.match(finalRegistry,/<replyboby min="700" max="1100"/);assert.match(finalRegistry,/<actions min="3" max="5"/);
});
test('action bounds fail closed and require the existing registry action skeleton',()=>{
 for(const values of [{actions_min:-1},{actions_min:1.5},{actions_min:5,actions_max:4},{actions_max:NaN}])assert.throws(()=>applyOutputConfiguration(clone(baseline).prompts,values),e=>e.code==='OUTPUT_ACTIONS');
 const missing=clone(baseline),registry=missing.prompts.find(p=>p.identifier==='tisya_registry');registry.content=registry.content.replace(/<actions(?=[\s>/])[^>]*>/,'<actions-disabled>');assert.throws(()=>applyOutputConfiguration(missing.prompts,{actions_min:2}),e=>e.code==='OUTPUT_ACTIONS_CONTRACT');
 const preserved=clone(baseline),row=preserved.prompts.find(p=>p.identifier==='tisya_registry');row.content=row.content.replace(/<actions\b[^>]*>/,'<actions tone="brief" actions_min="9" actions_max="10">');applyOutputConfiguration(preserved.prompts,{actions_min:2,actions_max:4});assert.match(row.content,/<actions tone="brief" min="2" max="4">/);assert.doesNotMatch(row.content,/actions_min=|actions_max=/);
});
test('Python expression syntax keeps lazy branches, membership, chained comparisons and list truth',()=>{assert.equal(evaluate('1 < 2 < 3'),true);assert.equal(evaluate('7 if 2 in (1,2,3) else 1/0'),7);assert.equal(evaluate('not []'),true);assert.equal(evaluate('"a" * 3'),'aaa');});

test('blank engine retains creation forms without an unused delta dictionary and attaches character filters only to their character slot',()=>{const e=new Runtime(initializeState(catalog));const blank=materials(e);assert.match(blank.tisya_material_cell_prompts,/人物原点档案/);assert.doesNotMatch(blank.tisya_material_cell_prompts,/T_CHAR_DOSSIER.*字段：/);e.newRecord('T_CHAR_DOSSIER',{name:'阿青'},'u');e.newRecord('T_PREF_CHAR_FILTER',{target_char_id:'u'},'f');const slots=materials(e);assert.match(slots.tisya_material_cell_prompts,/@TABLE\(人物原点档案\)\n【ch】\n/);assert.doesNotMatch(slots.tisya_material_cell_prompts,/T_CHAR_DOSSIER.*字段：/);assert.match(slots.tisya_material_focus_entities,/角色演出滤镜.*目标角色=人物原点档案／已有：阿青/);assert(!slots.tisya_material_task_material?.includes('T_PREF_CHAR_FILTER#f'));});

test('bound identity is a custom prompt eligible for the native PromptManager',()=>{const nativeUserPrompts=baseline.prompts.filter(p=>p.system_prompt===false&&p.marker===false);const identity=nativeUserPrompts.find(p=>p.identifier==='tisya_user_identity');assert(identity,'native getUserPrompts would omit the identity');assert.equal(identity.role,'system');assert.equal(identity.content,'{{tisya_user_identity}}');for(const order of baseline.prompt_order)assert.equal(order.order.find(p=>p.identifier==='tisya_user_identity').enabled,true);});

test('core library entries never enter native lore, including unselected enabled rows; unrelated books remain native',()=>{
 const ctx={extensionSettings:{},chatMetadata:{},chatId:'library-scan',characterId:0};const host=createMatrixHost({getContext:()=>ctx,getSource:()=>baseline,loadCatalog:async()=>catalog,persistSettings:async()=>true,persistMetadata:async()=>true});
 const rows=[{world:'基点书',uid:0,content:'所选角色'},{world:'基点书',uid:1,content:'未选角色',disable:false},{world:'普通世界书',uid:2,content:'世界信息'}];
 const scan=Object.fromEntries(['globalLore','characterLore','chatLore','personaLore'].map(k=>[k,structuredClone(rows)]));host.entriesLoaded(scan);for(const entries of Object.values(scan))assert.deepEqual(entries,[rows[2]]);
});
test('selected reference books must finish native scanning and remain unchanged at the final model request',async()=>{
 const macros=new Map(),disk=new Map(),book={entries:{8:{uid:8,comment:'参考',content:'当前世界叙述',disable:false,constant:false,key:['世界']}}};const reads=[];
 const ctx={extensionSettings:{},chatMetadata:{},chatId:'reference-round',characterId:0,characters:[{name:'世界'}],chat:[{is_user:true,mes:'开场'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true,saveSettingsDebounced(){},loadWorldInfo:async name=>{reads.push(name);assert.equal(name,'参考书');return clone(book);}};
 const source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)},storage={get:async key=>clone(disk.get(key)),set:async(key,value)=>disk.set(key,clone(value)),commit:async(key,expected,value)=>{if((disk.get(key)?.local_revision??0)!==expected)return false;disk.set(key,clone(value));return true;}};
 const expand=text=>text.replace(/\{\{([^{}]+)\}\}/g,(raw,key)=>macros.has(key)?macros.get(key)():raw),host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand});host.register();await host.initialize();const settings=host.config.read();settings.story.referenceBooks=['参考书'];settings.templateBook='用户编辑模板书';await host.config.save(settings);await host.before('normal');
 await assert.rejects(host.payloadReady({messages:[]}),e=>e.code==='REFERENCE_BOOK_NOT_SCANNED');
 const scan={globalLore:[{world:'用户编辑模板书',uid:2,content:'模板绝不进入主生成'}],characterLore:[],chatLore:[],personaLore:[]};await host.entriesLoaded(scan);assert.equal(scan.globalLore.length,0);assert.equal(scan.chatLore[0].world,'参考书');assert.deepEqual(scan.chatLore[0].key,['世界']);
 const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier)),messages=source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}));await host.payloadReady({messages});assert(reads.every(name=>name==='参考书'));
 book.entries[8].content='另一页面更新';await assert.rejects(host.payloadReady({messages}),e=>e.code==='REFERENCE_BOOK_STALE');configureTags();
});

test('concurrent projected database clients share work but cannot mutate one another',async()=>{
 const base=indexedStorage(new IDBFactory()),ctx={chatId:'projected-flight',characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true};
 let id,release;const gate=new Promise(resolve=>{release=resolve;});
 const storage={...base,get:async key=>{if(key===id)await gate;return base.get(key);}};
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true});
 await host.import({state:engine().data});await host.flushProjectionCache();id=ctx.chatMetadata.tisya_engine.chat_uid;
 ctx.chat.push({is_user:true,mes:'新消息',extra:{tisya_engine:{uid:'reader'}}});
 const clients=[host.readDatabase(),host.readDatabase(),host.readDatabase()];
 try{
  for(let i=0;i<100&&host.projectionCacheReport().sharedBundleReads<2;i++)await new Promise(resolve=>setTimeout(resolve,2));
 }finally{release();}
 const [a,b,c]=await Promise.all(clients);
 assert.equal(host.projectionCacheReport().sharedDatabaseViews,2);
 a.state.tables.clientWrite={};assert.equal(b.state.tables.clientWrite,undefined);assert.deepEqual(c,b);
 await host.flushProjectionCache();
});

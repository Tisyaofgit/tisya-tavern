import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import catalog from '../engine/catalog.json' with {type:'json'};
import {baseline} from '../engine/config.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {TYPE_TABLE,assignmentId,typeSchema} from '../engine/object-registry.mjs';
import {createObjectTypeService} from '../engine/object-type-service.mjs';
import {checkProgram} from '../engine/record-macros.mjs';
import {modelTableAllowed} from '../engine/prompt-boundary.mjs';
import {safeDataInspection} from '../inspection-report.js';
import {characterOriginChanges} from '../engine/character-identity.mjs';

const table='T_STATIC_PLACES',scene='T_DYN_SCENE_SPACE',dossier='T_CHAR_DOSSIER',entities='T_SYS_ENTITIES';
const type=(id,capabilities=[],parents=[])=>({id,label:id,parents,capabilities});
const types=[type('交通工具',['载客']),type('渡船',['航行'],['交通工具']),type('建筑',['容纳']),
 type('舞台',['搭景']),type('移动地图',['移动'],['建筑','舞台'])];
const boat={table,recordId:'ship',types:['渡船','移动地图']},port={table,recordId:'port',types:['建筑']};
const config={types,assignments:[boat,port]},requires={types:['交通工具','舞台'],capabilities:['载客','移动']};
const place=(recordId,values)=>({tableId:table,recordId,values});
const capability={name:'载具',mode:'value',field:'name',table,subject:'matching',requires};
const templates=[{name:'航线',enabled:true,template:'本轮载具 {{载具}}'}];
const routing={macros:[capability],templates,commands:[]};

async function fixture(){
 const storage=indexedStorage(new IDBFactory()),macros=new Map();
 const ctx={extensionSettings:{},chatMetadata:{integrity:'ok'},chatId:'vessel',characterId:0,characters:[{name:'海港'}],
  chat:[{is_user:true,mes:'登船。'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'读者':k==='char'?'世界':raw);
 const subset={tables:catalog.tables.filter(t=>[table,scene,entities,dossier,'M_FIELD_REFERENCES','M_ACCESS_RULES',
   'T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS','T_DYN_TASKS'].includes(t.id))};
 const create=()=>{
  const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>subset,
   lowMemory:true,storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand});
  host.register();return host;
 };
 const host=create();await host.initialize();
 async function write(changes,extra={}){
  const {contextKey,revision}=await host.readDatabase();
  return host.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),changes,...extra});
 }
 await write([place('ship',{name:'白鹭号',fixed_layout:'两层甲板'}),place('port',{name:'南岸',fixed_layout:'栈桥'}),
  {tableId:scene,recordId:'night',values:{name:'雨夜',weather:'薄雾',place_ref:'ship'}}]);
 const editor=host.objectTypes.open(),initial=await editor.read();
 const send=async(active=host)=>{
  await active.before('normal');
  const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
  const payload={messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
  await active.payloadReady(payload);
  await active.event('GENERATION_STOPPED');
  return payload.messages.filter(m=>m.content.startsWith('<WorldContext>')).map(m=>m.content).join('');
 };
 return {host,create,editor,initial,ctx,write,storage,send};
}
test('one canonical story record supplies multiple types, persists through a cold reopen, and is selectable from scene and search',async()=>{
 const {host,editor,initial,create,send}=await fixture();
 assert.deepEqual(initial.config,{types:[],assignments:[]});
 const before=await host.readDatabase();
 assert.equal(before.state.tables[TYPE_TABLE],undefined);
 const saved=await editor.save(config,initial.version);
 assert.deepEqual(saved.config,config);
 const after=await host.readDatabase();
 assert.equal(after.revision,before.revision+1);
 assert.equal(host.dispatchReport().work.committed,1);
 assert.deepEqual(after.state.tables[table],before.state.tables[table]);
 assert.equal(Object.keys(after.state.tables[TYPE_TABLE]).length,3);
 assert.equal(modelTableAllowed(TYPE_TABLE,after.state.schema[TYPE_TABLE]),false);
 assert.doesNotMatch(JSON.stringify(after.state.tables[TYPE_TABLE]),/白鹭号|两层甲板/);
 const current=create(),service=current.objectTypes;
 assert.deepEqual(await service.find(requires),[{table,recordId:'ship'}]);
 assert.deepEqual(new Set((await service.describe(table,'ship')).capabilities),new Set(['载客','航行','移动','容纳','搭景']));
 const macros=current.recordMacros.open(),draft=await macros.read();
 assert.equal(draft.objectTypes.types.length,5);
 assert.ok(draft.objectTypes.capabilities.includes('搭景'));
 const input={...routing,macros:[capability,{...capability,name:'现场',subject:'scene',field:'fixed_layout'}],
  templates:[...templates,{name:'地点',enabled:true,template:'可用场地 {{现场}}'}]};
 assert.match(await macros.preview(input),/本轮载具 白鹭号\n\n可用场地 两层甲板/);
 await macros.save(input,draft.version);
 const text=await send(current);
 assert.match(text,/本轮载具 白鹭号\n\n可用场地 两层甲板/);
 assert.doesNotMatch(text,/X_OBJECT_ROLES|移动地图|搭景|南岸/);
 assert.equal((await current.readDatabase()).revision,after.revision);
});

test('an edit joined by normal send removes a capability immediately, invalidates previous projections and never erases an independent binding',async()=>{
 const {host,editor,initial,send}=await fixture();
 const first=await editor.save(config,initial.version);
 const session=host.recordMacros.open(),draft=await session.read();
 await session.save(routing,draft.version);
 assert.match(await send(),/白鹭号/);
 const before=await host.readDatabase();
 const next={...config,types:types.map(t=>t.id==='交通工具'?{...t,capabilities:[]}:t)};
 const saving=editor.save(next,first.version);
 const [changed,text]=await Promise.all([saving,send()]);
 assert.equal(text,'');
 assert.deepEqual(await host.objectTypes.find(requires),[]);
 assert.equal(host.dispatchReport().work.committed,2);
 const after=await host.readDatabase();
 assert.equal(after.revision,before.revision+1);
 assert.deepEqual(after.state.tables[TYPE_TABLE][assignmentId(table,'ship')],before.state.tables[TYPE_TABLE][assignmentId(table,'ship')]);
 const again=await editor.save(next,changed.version);
 assert.equal(host.objectTypes.report().changed,0);
 assert.equal((await host.readDatabase()).revision,after.revision);
 await editor.save({...next,assignments:[port]},again.version);
 assert.equal(await host.objectTypes.describe(table,'ship'),null);
 assert.deepEqual(await host.objectTypes.find({types:['建筑']}),[{table,recordId:'port'}]);
});

test('classification is a read constraint, never a write authority; unknown type and matching lists cannot feed a single roll',async()=>{
 const {host,editor,initial,write}=await fixture();
 assert.throws(()=>host.openWork({id:'probe',version:'1',parameters:{x:{}},current:()=>true,permit:()=>true,
  bindings:{x:{tableId:TYPE_TABLE,recordId:'definitions',field:'entry'}},tasks:[]}),{code:'WORK_ACCESS'});
 await assert.rejects(write([],{schema:[typeSchema()]}),{code:'TYPE_SCOPE'});
 await assert.rejects(write([{tableId:TYPE_TABLE,recordId:'definitions',values:{entry:types}}]),{code:'TYPE_SCOPE'});
 await assert.rejects(editor.save({...config,assignments:[{...boat,recordId:'ghost'}]},initial.version),{code:'TYPE_SCOPE'});
 await assert.rejects(editor.save({types:[type('甲',[],['甲'])],assignments:[]},initial.version),{code:'TYPE_CYCLE'});
 const before=await host.readDatabase();assert.equal(before.state.tables[TYPE_TABLE],undefined);
 await editor.save(config,initial.version);
 assert.throws(()=>checkProgram({...routing,macros:[{...capability,requires:undefined}]}));
 assert.throws(()=>checkProgram({...routing,macros:[{...capability,requires:{}}]}));
 assert.throws(()=>checkProgram({...routing,triggers:[{name:'投骰',mode:'turn',enabled:true,dice:'d20',bonus:'载具'}]}),{code:'TRIGGER_REFERENCE'});
 assert.deepEqual(await host.objectTypes.find({types:['失效类型']}),[]);
 const session=host.recordMacros.open();await session.read();
 const text=await session.preview({...routing,macros:[{...capability,requires:{capabilities:['未登记']}}]});
 assert.equal(text,'');
 assert.deepEqual(session.commandOptions(TYPE_TABLE,'definitions'),[]);
});

test('concurrent editors, private rows, removed records and stale proof cannot silently transfer classifications',async()=>{
 const {host,editor,initial,create,write}=await fixture();
 const other=create().objectTypes.open(),old=await other.read();
 await editor.save(config,initial.version);
 await assert.rejects(other.save(config,old.version),e=>/STALE|CONFLICT/.test(e.code));
 const denial={tableId:'M_ACCESS_RULES',recordId:'private',values:{owner_table:table,owner_row_uuid:'ship',owner_field:'name',audience_kind:'public',
  permission:'read',decision:'deny',value_state:'known'}};
 await write([denial]);
 const hidden=await editor.read();
 assert.deepEqual(hidden.config.assignments,[port]);
 assert.deepEqual(await host.objectTypes.find(requires),[]);
 assert.equal(await host.objectTypes.describe(table,'ship'),null);
 await assert.rejects(editor.save({types:[types[2]],assignments:[port]},hidden.version),{code:'TYPE_SCOPE'});
 await editor.save({...hidden.config,assignments:[]},hidden.version);
 await write([{tableId:'M_ACCESS_RULES',recordId:'private',remove:true}]);
 assert.deepEqual(await host.objectTypes.find(requires),[{table,recordId:'ship'}]);
 await write([{tableId:scene,recordId:'night',values:{place_ref:'port'}},{tableId:table,recordId:'ship',remove:true}]);
 assert.equal((await host.readDatabase()).state.tables[TYPE_TABLE][assignmentId(table,'ship')],undefined);
 await write([place('ship',{name:'白鹭号'})]);
 assert.deepEqual(await host.objectTypes.find(requires),[]);
});

test('failed persistence and switching stories expose neither uncommitted assignments nor late private diagnostics',async()=>{
 const {host,editor,initial,storage,ctx}=await fixture();
 const saved=storage.commit,revision=(await host.readDatabase()).revision;
 storage.commit=async()=>false;
 await assert.rejects(editor.save(config,initial.version),{code:'SAVE_CONFLICT'});
 storage.commit=saved;
 assert.equal((await host.readDatabase()).revision,revision);
 assert.deepEqual(await host.objectTypes.find(requires),[]);
 await editor.save(config,initial.version);
 const original=ctx.chatMetadata.tisya_engine.chat_uid;
 ctx.chatMetadata.tisya_engine.chat_uid='switched';
 assert.equal(editor.current(),false);
 await assert.rejects(editor.read(),{code:'TYPE_STALE'});
 ctx.chatMetadata.tisya_engine.chat_uid=original;
 const active=host.objectTypes.open(),read=active.read();host.leaveChat();
 await assert.rejects(read);assert.equal(host.objectTypes.report().stage,'unavailable');
 const canary='白鹭号';
 const block=safeDataInspection({objectTypes:{stage:'error',code:canary,types:2,assignments:-1,capabilities:3,raw:config}}).objectTypes;
 assert.equal(block.types,2);assert.equal(block.assignments,0);
 assert.doesNotMatch(JSON.stringify(block),/白鹭号|ship|舞台|载客|raw/);
 const deferred=Promise.withResolvers();
 const service=createObjectTypeService({account:()=>1,story:()=>2,visit:()=>()=>true,settled:()=>deferred.promise,timeout:10});
 const pending=service.open().read();
 assert.equal(service.report().stage,'collecting');
 await assert.rejects(pending,{code:'TYPE_TIMEOUT'});
 deferred.resolve();await Promise.resolve();
 assert.equal(service.report().stage,'timeout');
});

test('the actor and the proven dossier share membership without merging namesakes',async()=>{
 const {host,editor,write}=await fixture();
 await write([{tableId:dossier,recordId:'person',values:{name:'阿芙'}},place('twin',{name:'阿芙'}),
  ...characterOriginChanges({entityId:'actor',dossierId:'person',originId:'link'})]);
 const catalog=await editor.read();
 await editor.save({types:[type('船员',['引航'])],assignments:[{table:dossier,recordId:'person',types:['船员']}]},catalog.version);
 assert.deepEqual(await host.objectTypes.describe(dossier,'person'),await host.objectTypes.describe(entities,'actor'));
 assert.equal(await host.objectTypes.describe(table,'twin'),null);
 assert.deepEqual(await host.objectTypes.find({capabilities:['引航']}),[{table:dossier,recordId:'person'}]);
});

test('a capability on the current scene gates one command across reloads without copying the source',async()=>{
 const {host,editor,initial,write,send,create}=await fixture();
 await editor.save(config,initial.version);
 await write([{tableId:'T_DYN_TASKS',recordId:'tickets',values:{name:'登船',progress_current:0}}]);
 const m=host.recordMacros.open(),draft=await m.read();
 const program={...routing,macros:[{...capability,subject:'scene'}],triggers:[
  {name:'启航',mode:'condition',macro:'载具',value:'白鹭号',compare:'eq',onPass:'出票',enabled:true}
 ],commands:[{name:'出票',table:'T_DYN_TASKS',recordId:'tickets',field:'progress_current',op:'add',value:'1'}]};
 await m.save(program,draft.version);
 assert.match(await send(),/白鹭号/);
 assert.match(await send(create()),/白鹭号/);
 assert.equal((await host.readDatabase()).state.tables.T_DYN_TASKS.tickets.values.progress_current,1);
});

test('same coordinates in another story have no membership until explicitly bound there',async()=>{
 const {host,editor,initial,ctx,write,send}=await fixture();
 await editor.save(config,initial.version);
 const macros=host.recordMacros.open(),draft=await macros.read();
 await macros.save(routing,draft.version);
 const original={chatId:ctx.chatId,chat:ctx.chat,chatMetadata:ctx.chatMetadata};
 host.leaveChat();
 Object.assign(ctx,{chatId:'harbor',chatMetadata:{integrity:'ok'},chat:[{is_user:true,mes:'开场。'}]});
 await host.initialize();
 await write([place('ship',{name:'同一编号的新船'})]);
 assert.deepEqual((await host.objectTypes.open().read()).config,{types:[],assignments:[]});
 assert.deepEqual(await host.objectTypes.find(requires),[]);
 assert.equal(await send(),'');
 host.leaveChat();Object.assign(ctx,original);
 assert.deepEqual(await host.objectTypes.find(requires),[{table,recordId:'ship'}]);
 assert.match(await send(),/本轮载具 白鹭号/);
});

const stage={name:'可搭景',mode:'membership',table,subject:'scene',requires:{capabilities:['搭景']}};
const stageProgram={macros:[stage],commands:[],templates:[{name:'现场',enabled:true,template:'允许布景 {{可搭景}}'}]};

test('membership distinguishes a visible unbound object from an unknown target or a removed definition',async()=>{
 const {host,editor,initial,write,send}=await fixture();
 const registry=host.objectTypes;
 await editor.save({types,assignments:[boat]},initial.version);
 const before=await host.readDatabase();
 assert.equal(await registry.test(table,'ship',requires),true);
 assert.equal(await registry.test(table,'port',stage.requires),false);
 assert.equal(registry.report().stage,'available');
 assert.equal(await registry.test(table,'absent',stage.requires),null);
 assert.equal(registry.report().stage,'empty');
 assert.equal(await registry.test(table,'port',{types:['渡船','失效类型']}),null);
 const m=host.recordMacros.open(),draft=await m.read();
 assert.match(await m.preview(stageProgram),/允许布景 是/);
 assert.equal(host.recordMacros.report().fields,0);
 assert.equal((await host.readDatabase()).revision,before.revision);
 await m.save(stageProgram,draft.version);
 assert.match(await send(),/允许布景 是/);
 await write([{tableId:scene,recordId:'night',values:{place_ref:'port'}}]);
 assert.match(await send(),/允许布景 否/);
 const current=await editor.read();
 const removed=await editor.save({...current.config,types:types.map(t=>t.id==='舞台'?{...t,capabilities:[]}:t)},current.version);
 assert.equal(await registry.test(table,'ship',stage.requires),null);
 assert.equal(await send(),'');
 await editor.save(current.config,removed.version);
 assert.match(await send(),/允许布景 否/);
});

test('a scene membership edge survives revoked visibility, settles once per confirmed change, and replays after restart',async()=>{
 const {host,editor,initial,write,send,create,ctx}=await fixture();
 await editor.save(config,initial.version);
 const task='T_DYN_TASKS',id='shows';
 await write([{tableId:task,recordId:id,values:{name:'演出记录',progress_current:0}}]);
 const gate={enabled:true,macro:stage.name,compare:'eq',value:'是',dice:'d6'};
 const command={table:task,recordId:id,field:'progress_current',op:'add'};
 const program={...stageProgram,triggers:[
  {...gate,mode:'enter',name:'开场',onPass:'布景'},{...gate,mode:'leave',name:'散场',onPass:'撤景'}
 ],commands:[{...command,name:'布景',value:'1'},{...command,name:'撤景',value:'10'}],
 templates:[...stageProgram.templates,{name:'入',enabled:true,template:'开场 {{开场.合计}}'},
  {name:'出',enabled:true,template:'散场 {{散场.合计}}'}]};
 const m=host.recordMacros.open(),draft=await m.read();
 await m.save(program,draft.version);
 const next=()=>ctx.chat.push({is_user:false,mes:'舞台日志第'+ctx.chat.length+'页。'});
 const count=db=>db.state.tables[task][id].values.progress_current;
 const start=await host.readDatabase(),first=await send(),entered=await host.readDatabase();
 assert.match(first,/允许布景 是\n\n开场 [1-6]/);
 assert.doesNotMatch(first,/散场|白鹭号|移动地图|X_OBJECT_ROLES/);
 assert.equal(entered.revision,start.revision+1);
 assert.equal(count(entered),1);
 const cold=create();
 assert.equal(await send(cold),first);
 assert.equal(cold.recordMacros.report().replayed,1);
 assert.equal((await cold.readDatabase()).revision,entered.revision);
 // Same accepted round, new visible location. The first dice belong to
 // the original entry. A retry must neither expose them here nor settle an exit.
 await write([{tableId:scene,recordId:'night',values:{place_ref:'port'}}]);
 const moved=await host.readDatabase(),retry=await send();
 assert.match(retry,/允许布景 否/);assert.doesNotMatch(retry,/开场|散场/);
 assert.equal(host.recordMacros.report().replayed,1);
 assert.equal(host.recordMacros.report().rolls,0);
 assert.equal((await host.readDatabase()).revision,moved.revision);
 await write([{tableId:scene,recordId:'night',values:{place_ref:'ship'}}]);
 assert.equal(await send(create()),first);
 assert.equal(count(await host.readDatabase()),1);
 next();
 const still=await send();
 assert.match(still,/允许布景 是/);assert.doesNotMatch(still,/开场|散场/);
 next();
 await write([{tableId:'M_ACCESS_RULES',recordId:'hide',values:{owner_table:table,owner_row_uuid:'ship',owner_field:'name',
  audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.equal(await host.objectTypes.test(table,'ship',stage.requires),null);
 assert.equal(await send(),'');
 const report=safeDataInspection({objectTypes:host.objectTypes.report(),recordMacros:host.recordMacros.report()});
 assert.equal(report.recordMacros.unknown,2);
 assert.equal(report.recordMacros.membershipChecks,2);
 assert.equal(report.recordMacros.membershipUnknown,2);
 assert.equal(report.recordMacros.rolls,0);
 assert.doesNotMatch(JSON.stringify(report),/搭景|白鹭号|移动地图|开场|布景|X_OBJECT_ROLES/);
 assert.equal(count(await host.readDatabase()),1);
 next();
 await write([{tableId:'M_ACCESS_RULES',recordId:'hide',remove:true},
  {tableId:scene,recordId:'night',values:{place_ref:'port'}}]);
 const ashore=await send();
 assert.match(ashore,/允许布景 否\n\n散场 [1-6]/);assert.doesNotMatch(ashore,/开场/);
 assert.equal(count(await host.readDatabase()),11);
 assert.equal(await send(create()),ashore);
 assert.equal(count(await host.readDatabase()),11);
 next();
 await write([{tableId:scene,recordId:'night',values:{place_ref:'ship'}}]);
 assert.match(await send(),/允许布景 是\n\n开场 [1-6]/);
 assert.equal(count(await host.readDatabase()),12);
});

test('draft condition trials share authorized inputs, respect parentheses and do not consume the first entry',async()=>{
 const {host,editor,initial,write,send}=await fixture();
 await editor.save(config,initial.version);
 await write([{tableId:'T_DYN_TASKS',recordId:'stock',values:{name:'道具',progress_current:19}},
  {tableId:scene,recordId:'night',values:{weather:'暴雨'}}]);
 const m=host.recordMacros.open(),draft=await m.read();
 const macros=[stage,{...stage,name:'许可',requires:{capabilities:['载客']}},
  {name:'天气',mode:'value',table:scene,subject:'scene',field:'weather'},
  {name:'材料',mode:'value',table:'T_DYN_TASKS',subject:'record',recordId:'stock',field:'progress_current'}];
 const [available,exception]=[stage.name,'许可'].map(macro=>({macro,compare:'eq',value:'是'}));
 const stock={macro:'材料',compare:'gte',value:'20'},dry={macro:'天气',compare:'ne',value:'暴雨'};
 const whole={any:[{all:[available,dry,stock]},exception]},partial={all:[available,dry,{any:[stock,exception]}]};
 const trial=when=>m.testCondition({when,enabled:false,dice:'unfinished'},macros);
 const before=await host.readDatabase();
 assert.equal(await trial(whole),true);
 assert.equal(await trial(partial),false);
 assert.equal(host.recordMacros.report().stage,'available');
 assert.equal(await trial({any:[stock,{conditionRef:'missing'}]}),null);
 assert.equal(host.recordMacros.report().unknown,1);
 assert.equal(await trial({any:[exception,exception,{conditionRef:'missing'}]}),true);
 assert.equal(host.recordMacros.report().membershipChecks,1);
 assert.deepEqual(await host.readDatabase(),before);
 await write([{tableId:scene,recordId:'night',values:{weather:'放晴'}}]);
 await assert.rejects(trial(partial),e=>e.code==='MACRO_STALE');
 const fresh=await m.read();
 assert.notEqual(fresh.version,draft.version);
 assert.equal(await trial(partial),true);
 await m.save({macros,commands:[],templates:[{name:'演出',enabled:true,template:'开幕 {{登台.合计}}'}],
  triggers:[{name:'登台',enabled:true,mode:'enter',when:partial,dice:'d6'}]},fresh.version);
 assert.equal(await trial(partial),true);
 assert.match(await send(),/开幕 [1-6]/);
});

test('retrying at another eligible place with identical text hides old dice without creating a new entry',async()=>{
 const {host,editor,initial,write,send,create,ctx}=await fixture();
 await editor.save({types,assignments:[boat,{...boat,recordId:'port'}]},initial.version);
 await write([place('port',{name:'夜鹭号',fixed_layout:'两层甲板'})]);
 const m=host.recordMacros.open(),draft=await m.read();
 const macros=[stage,{name:'布局',mode:'value',table,subject:'scene',field:'fixed_layout'}];
 const triggers=macros.map(({name},i)=>({
  name:'试演'+i,enabled:true,mode:'enter',dice:'d6',
  when:{all:[{macro:name,compare:'eq',value:i?'两层甲板':'是'}]}
 }));
 const templates=triggers.map(({name})=>({name,enabled:true,template:name+' {{'+name+'.合计}}'}));
 await m.save({macros,triggers,templates,commands:[]},draft.version);
 const first=await send();
 assert.match(first,/试演0 [1-6]\n\n试演1 [1-6]/);
 await write([{tableId:scene,recordId:'night',values:{place_ref:'port'}},
  {tableId:'M_ACCESS_RULES',recordId:'hide-layout',values:{owner_table:table,owner_row_uuid:'ship',owner_field:'fixed_layout',
   audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 const moved=await host.readDatabase();
 assert.equal(await send(create()),'');
 assert.equal((await host.readDatabase()).revision,moved.revision);
 ctx.chat.push({is_user:false,mes:'换了一艘布局相同的船。'});
 assert.equal(await send(),'');
 assert.equal(host.recordMacros.report().fired,0);
});

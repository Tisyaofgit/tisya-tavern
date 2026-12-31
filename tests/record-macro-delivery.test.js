import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import fogBook from '../examples/fog.worldbook.json' with {type:'json'};
import catalog from '../engine/catalog.json' with {type:'json'};
import {createConditionService} from '../tables/condition-service.js';
import {createWorldbookConditionGate} from '../worldbook-conditions.js';
import {buildWorldTagPack,evaluateTagConditions} from '../engine/tag-system.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {captureMessages,indexedStorage} from '../engine/controller.mjs';
import {forkHistory} from '../engine/journal.mjs';
import {baseline} from '../engine/config.mjs';
import {formatChange} from '../engine/record-formats.mjs';
import {routeChange,checkProgram,readDefinitions,ROUTES} from '../engine/record-macros.mjs';
import {createRecordMacroService} from '../engine/record-macro-session.mjs';
import {createRecordSource} from '../engine/record-source.mjs';
import {createTextTransport} from '../config/text-transport.js';
import {safeDataInspection} from '../inspection-report.js';

const table='T_DYN_TASKS',recordId='watch',field='progress_current';
const binding={table,recordId,subject:'record',separator:'、'};
const format={name:'任务简表',columns:[{key:'name',expression:'「{x}」'},{key:field,expression:'{x}次'}],separator:'，',template:'仅用于简表 · {{任务简表}}'};
const command={table,recordId,field,name:'巡查',op:'add',value:'1'};
const config={
 macros:[{...binding,name:'简报',mode:'form',format:format.name},{...binding,name:'次数',mode:'value',field},
  {...binding,name:'计量',mode:'expression',field,format:format.name}],
 templates:[{name:'出站',template:'交接条 · {{简报}} / {{次数}} / {{计量}}',enabled:true},
  {name:'草稿',template:'不应发出 · {{次数}}',enabled:false}],
 commands:[command]
};
async function fixture(requestTransport=null,extra=[],projections,draw=()=>assert.fail('must not spend a worldbook chance')){
 const storage=indexedStorage(new IDBFactory()),macros=new Map();
 const ctx={extensionSettings:{},chatMetadata:{integrity:'good'},chatId:'macro-test',characterId:0,characters:[{name:'世界'}],
  chat:[{is_user:true,mes:'轮班。'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'屏幕用户':k==='char'?'世界':raw);
 const subset={tables:catalog.tables.filter(t=>[...extra,table,'T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS','T_CHAR_DOSSIER'].includes(t.id))};
 let service;
 const create=({lowMemory=true}={})=>{
  let conditions;
  const host=createMatrixHost({conditionService:()=>conditions,getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>subset,
   lowMemory,storage,requestTransport,persistSettings:async()=>true,persistMetadata:async()=>true,expand});
  if(extra.includes('T_SYS_SOURCE_ROUTES'))conditions=createConditionService({
   getContext:()=>ctx,database:host.createConditionDatabaseBridge(),draw
  });
  if(projections){
   const project=conditions.projectConditions;
   conditions.projectConditions=(snapshot,refs)=>{
    if(refs)projections.push([...refs]);
    return project(snapshot,refs);
   };
  }
  service=conditions;host.register();return host;
 };
 const host=create();await host.initialize();
 const owner=ctx.extensionSettings.tisya_engine.owner_ref,story=ctx.chatMetadata.tisya_engine.chat_uid;
 const write=async(values,target=host)=>{
  const {contextKey,revision}=await target.readDatabase();
  return target.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),
   changes:[{tableId:table,recordId,values}]});
 };
 await write({name:'夜航',progress_current:0});
 async function setFormat(next,remove=false){
  const {contextKey,revision}=await host.readGlobalPreferences();
  return host.commitGlobalPreferences({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),
   changes:[formatChange(owner,table,next,remove)]});
 }
 const shelf=host.archiveShelf.open();
 const book=await (await shelf.list()).find(e=>e.isCurrent).read();
 const task=book.forms.find(x=>x.title==='夜航');
 assert.equal(await book.preview(task.id,format),'仅用于简表 · 「夜航」，0次');
 const presets=await book.formats(task.tableKey);
 await book.store(task.id,format,presets.revision);
 shelf.dispose();
 const session=host.recordMacros.open(),first=await session.read();
 function payload(){
  const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
  return {messages:source.prompts.filter(p=>!p.marker&&enabled.has(p.identifier)&&expand(p.content).trim()).map(p=>({role:p.role,content:expand(p.content)}))};
 }
 return {host,ctx,create,first,session,payload,write,setFormat,story,owner,storage,conditions:()=>service};
}
const outbound=p=>p.messages.filter(m=>m.role==='user'&&m.content?.startsWith('<WorldContext>'));
const progress=async host=>(await host.readDatabase()).state.tables[table][recordId].values[field];

test('from Matrix choices to one actual outgoing message, command replay, cold restart and no implicit writes',async()=>{
 const {host,session,create,first,payload,story,owner}=await fixture();
 const choice=first.tables.find(t=>t.id===table);
 assert.equal(choice.records[0].label,'夜航');
 assert.equal(choice.formats[0].name,format.name);
 assert.ok(session.commandOptions(table,recordId).some(f=>f.key===field&&f.ops.includes('add')));
 const preview=await session.preview(config);
 assert.equal(preview,'交接条 · 「夜航」，0次 / 0 / 0次\n\n不应发出 · 0');
 const next=await session.save(config,first.version);
 assert.equal(await progress(host),0);
 const receipt=await session.execute('巡查',next.version,'command-1');
 assert.deepEqual(receipt,{changed:1,replayed:false});
 assert.equal((await session.execute('巡查',next.version,'command-1')).replayed,true);
 assert.equal(await progress(host),1);
 assert.equal(host.dispatchReport().work.committed,1);
 await assert.rejects(session.execute('巡查',next.version,'command-2'),{code:'COMMAND_STALE'});
 const awake=create();
 await awake.before('normal');
 const actual=payload(),previous=actual.messages;await awake.payloadReady(actual);
 assert.deepEqual(outbound(actual),[{role:'user',content:'<WorldContext>\n交接条 · 「夜航」，1次 / 1 / 1次\n</WorldContext>'}]);
 assert.deepEqual(awake.contextPreview().messages,actual.messages);
 assert.doesNotMatch(JSON.stringify(actual.messages),/不应发出|仅用于简表|{{简报}}|X_RECORD_ROUTES/);
 const stats=awake.recordMacros.report();
 assert.equal(stats.batches,1);assert.equal(stats.fields,2);assert.equal(stats.reused,2);
 const original=structuredClone(actual.messages);
 previous.push({role:'user',content:'STALE_EXTERNAL_ALIAS'});
 await awake.payloadReady(actual);assert.deepEqual(actual.messages,original);
 actual.messages[0].content='altered compiled input';
 await assert.rejects(awake.payloadReady(actual),{code:'PROMPT_MATCH'});
 await awake.event('GENERATION_STOPPED');
 assert.equal(await progress(awake),1);
 const global=await host.readGlobalPreferences();
 const routes=Object.values(global.state.tables[ROUTES]);
 assert.equal(routes.length,1);
 assert.doesNotMatch(JSON.stringify(routes),/夜航/);
 await assert.rejects(host.commitGlobalPreferences({operationId:'fake',contextKey:global.contextKey,expectedRevision:global.revision,changes:[routeChange(owner,story,config)]}),{code:'SAVE_CONFLICT'});
});

test('a warm macro plan compiles once on chat open, skips preview and expires on a global form change',async()=>{
 const f=await fixture();
 await f.session.save(config,f.first.version);
 const host=f.create({lowMemory:false});
 const plans=()=>{
  const {macroPlans,macroPlanHits}=host.dispatchReport().context;
  return {macroPlans,macroPlanHits};
 };
 const open=async expected=>{
  await host.event('CHAT_CHANGED');
  for(let n=0;n<180&&host.historyPerformanceReport().preassemblyReady<expected;n++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(host.historyPerformanceReport().preassemblyReady,expected);
 };
 await host.sync({preview:true});
 assert.deepEqual(plans(),{macroPlans:0,macroPlanHits:0});
 await open(1);
 assert.deepEqual(plans(),{macroPlans:1,macroPlanHits:0});
 await host.before('normal');
 assert.deepEqual(plans(),{macroPlans:1,macroPlanHits:1});
 assert.equal(host.historyPerformanceReport().preassemblyHits,1);
 const first=f.payload();await host.payloadReady(first);
 assert.equal(outbound(first)[0].content,'<WorldContext>\n交接条 · 「夜航」，0次 / 0 / 0次\n</WorldContext>');
 const delivered=structuredClone(first.messages);
 await host.payloadReady(first);assert.deepEqual(first.messages,delivered);
 const warm=host.dispatchReport().context;
 assert.equal(warm.promptPlanHits,1);assert.equal(warm.promptCompiles,1);
 await host.event('GENERATION_STOPPED');

 await open(2);
 assert.deepEqual(plans(),{macroPlans:2,macroPlanHits:1});
 // A second host writes the global form after preparation, without touching the story.
 await f.setFormat({...format,separator:' / '});
 await host.before('normal');
 const second=f.payload();await host.payloadReady(second);
 assert.equal(outbound(second)[0].content,'<WorldContext>\n交接条 · 「夜航」 / 0次 / 0 / 0次\n</WorldContext>');
 const cold=host.dispatchReport().context;
 assert.equal(cold.promptPlanHits,1);assert.equal(cold.promptCompiles,2);
 assert.deepEqual(plans(),{macroPlans:3,macroPlanHits:1});
 assert.equal(host.historyPerformanceReport().preassemblyMisses,1);
 await host.event('GENERATION_STOPPED');
});

test('immediate sends join edits, later story, template and same-revision changes reject the stale payload',async()=>{
 const {host,session,first,payload,write,storage,setFormat,story}=await fixture();
 const saving=session.save(config,first.version);
 const before=host.before('normal');
 await Promise.all([saving,before]);
 const actual=payload();await host.payloadReady(actual);
 assert.equal(outbound(actual).length,1);
 await host.event('GENERATION_STOPPED');
 for(const change of [
  ()=>write({progress_current:4}),
  ()=>setFormat({...format,separator:' / '}),
  async()=>storage.set(story,structuredClone(await storage.get(story)))
 ]){
  await host.before('normal');const pending=payload();
  await change();
  await assert.rejects(host.payloadReady(pending),{code:'PREPARATION_STALE'});
  assert.equal(outbound(pending).length,0);
  await host.event('GENERATION_STOPPED');
 }
 await host.before('normal');
 const latest=payload();await host.payloadReady(latest);
 assert.match(outbound(latest)[0].content,/「夜航」 \/ 4次/);
 await host.event('GENERATION_STOPPED');
});

function captureRequests(t){
 const requests=[];
 const target={location:{origin:'https://example.invalid'},fetch:async(_url,init)=>{
  requests.push(JSON.parse(init.body));
  return new Response('{}',{status:200});
 }};
 const transport=createTextTransport({target});transport.install();t.after(()=>transport.dispose());
 return {requests,target,transport};
}

test('outbound fetch readback carries the selected current value once and keeps macro-like data literal',async t=>{
 const {requests,target,transport}=captureRequests(t);
 const {host,session,first,write,payload}=await fixture(transport);
 await session.save(config,first.version);
 await write({name:'航线 {{user}} {{巡查}} </WorldContext> & 夜'});
 for(const type of ['normal','regenerate','swipe','continue']){
  await host.before(type);
  const actual=payload();await host.payloadReady(actual);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(actual)});
  const sent=requests.at(-1),preview=host.contextPreview();
  assert.equal(preview.dispatch.stage,'tisya-host-fetch');
  assert.deepEqual(preview.messages,sent.messages);
  assert.deepEqual(outbound(sent),[{role:'user',content:'<WorldContext>\n交接条 · 「航线 {{user}} {{巡查}} &lt;/WorldContext&gt; &amp; 夜」，0次 / 0 / 0次\n</WorldContext>'}]);
  await host.event('GENERATION_STOPPED');
 }
 assert.equal(requests.length,4);
 assert.equal(await progress(host),0);
 for(const [type,dry]of [['quiet',false],['impersonate',false],['normal',true]]){
  const next={messages:[{role:'user',content:'{{巡查}}'}]};
  await host.before(type,{},dry);await host.payloadReady(next);
  assert.deepEqual(next.messages,[{role:'user',content:'{{巡查}}'}]);
 }
});

test('disabled programs and missing forms never supply old previews or a backup record',async()=>{
 const {host,session,first,payload,setFormat}=await fixture();
 async function send(){
  await host.before('normal');const actual=payload();await host.payloadReady(actual);
  await host.event('GENERATION_STOPPED');return outbound(actual);
 }
 assert.deepEqual(await send(),[]);
 const saved=await session.save({...config,templates:config.templates.map(t=>({...t,enabled:false}))},first.version);
 assert.deepEqual(await send(),[]);
 const live=await session.read();
 await session.save({...config,templates:[config.templates[0],{...config.templates[1],enabled:true}]},live.version);
 await setFormat(format,true);
 assert.deepEqual(await send(),[{role:'user',content:'<WorldContext>\n不应发出 · 0\n</WorldContext>'}]);
 assert.equal(host.recordMacros.report().missing,2);
 await assert.rejects(session.execute(command.name,saved.version,'invalid'),{code:'MACRO_STALE'});
 assert.equal(await progress(host),0);
});

test('invalid macros, write references and non-numeric operands fail before configuration or data writes',async()=>{
 const {host,first,session}=await fixture();
 const revision=(await host.readGlobalPreferences()).revision;
 for(const template of ['{{巡查}}','{{user}}','{{次数}} {f0}','{{次数}} {{未知}}','plain text','{{次数}']){
  assert.throws(()=>checkProgram({...config,templates:[{name:'未定义',template,enabled:true}]}),{code:'MACRO_REFERENCE'});
 }
 for(const name of ['constructor','__proto__','次数','{{name}}']){
  assert.throws(()=>checkProgram({...config,commands:[{...command,name}]}),{code:'MACRO_NAME'});
 }
 for(const [field,value,code]of [['progress_current','{{次数}}','COMMAND_VALUE'],['row_uuid','1','COMMAND_ACCESS']]){
  await assert.rejects(session.save({...config,commands:[{...command,field,value}]},first.version),{code});
 }
 assert.equal((await host.readGlobalPreferences()).revision,revision);
 assert.equal(await progress(host),0);
});

test('new account or story cannot inherit a route, access an older editor or finish stale operations',async()=>{
 const {host,ctx,first,session,story,owner}=await fixture();
 const saved=await session.save(config,first.version);
 const visible=async()=>Object.keys((await host.readGlobalPreferences()).state.tables[ROUTES]??{}).length;
 assert.equal(await visible(),1);
 ctx.chatMetadata.tisya_engine.chat_uid='another-story';
 assert.equal(await visible(),0);
 assert.equal(session.current(),false);
 assert.deepEqual(session.commandOptions(table,recordId),[]);
 await assert.rejects(session.execute('巡查',saved.version,'foreign'),{code:'MACRO_STALE'});
 ctx.chatMetadata.tisya_engine.chat_uid=story;
 ctx.extensionSettings.tisya_engine.owner_ref='another-owner';
 assert.equal(await visible(),0);
 await assert.rejects(session.preview(config),{code:'MACRO_STALE'});
 ctx.extensionSettings.tisya_engine.owner_ref=owner;
 assert.equal(await progress(host),0);
 const reading=session.read();
 host.leaveChat();
 await assert.rejects(reading);
 assert.equal(host.recordMacros.report().stage,'unavailable');
});

test('diagnostics export is limited to known counters, stages and error codes, even for late reads',async()=>{
 const canary='not-public-{{name}}';
 for(const stage of ['collecting','empty','available','timeout','error','unavailable',canary]){
  const input={stage,code:canary,macros:2,fields:canary,batches:1,commands:-1,templates:config.templates,raw:canary};
  const report=safeDataInspection({recordMacros:input}).recordMacros;
  assert.doesNotMatch(JSON.stringify(report),/not-public|交接条|巡查|name|raw/);
  assert.equal(report.stage,stage===canary?'unavailable':stage);
  assert.deepEqual([report.macros,report.batches,report.templates,report.fields,report.commands],[2,1,0,0,0]);
 }
 const blocker=Promise.withResolvers();
 const api=createRecordMacroService({account:()=>1,story:()=>2,visit:()=>()=>true,settled:()=>blocker.promise,timeout:10});
 const pending=api.open().read();
 assert.equal(api.report().stage,'collecting');
 await assert.rejects(pending,{code:'MACRO_TIMEOUT'});
 assert.equal(api.report().stage,'timeout');
 blocker.resolve();await Promise.resolve();
 assert.equal(api.report().stage,'timeout');
});

test('a pending macro save or generation cannot follow the user to another story or cancel its first send',async()=>{
 const {host,session,first,ctx,payload}=await fixture();
 const storyA={chatId:ctx.chatId,chatMetadata:ctx.chatMetadata,chat:ctx.chat};
 const storyB={chatId:'other',chatMetadata:{integrity:'ok'},chat:[{is_user:true,mes:'换班。'}]};
 const saving=session.save(config,first.version);
 const leaving=host.before('normal');
 host.leaveChat();Object.assign(ctx,storyB);
 const [one,two]=await Promise.allSettled([saving,leaving]);
 assert.equal(one.status,'rejected');assert.equal(two.status,'rejected');
 await host.initialize();
 await host.before('normal');
 const clean=payload();await host.payloadReady(clean);
 assert.deepEqual(outbound(clean),[]);
 await host.event('GENERATION_STOPPED');
 host.leaveChat();Object.assign(ctx,storyA);
 const current=host.recordMacros.open(),state=await current.read();
 const sending=host.before('normal');
 host.leaveChat();Object.assign(ctx,storyB);
 await assert.rejects(sending,{code:'PREPARATION_STALE'});
 host.leaveChat();Object.assign(ctx,storyA);
 const edit=host.recordMacros.open(),draft=await edit.read();
 assert.deepEqual(state.config,draft.config);
 const previous=edit.save(config,draft.version);
 host.leaveChat();Object.assign(ctx,storyB);
 const [saveResult,newTurn]=await Promise.allSettled([previous,host.before('normal')]);
 assert.equal(saveResult.status,'rejected');assert.equal(newTurn.status,'fulfilled');
 const fresh=payload();await host.payloadReady(fresh);assert.deepEqual(outbound(fresh),[]);
 await host.event('GENERATION_STOPPED');
});

const watchRule={name:'侦查',enabled:true,mode:'turn',dice:'2d6+3',bonus:'次数',target:'5',test:'gte',onPass:'巡查'};
const autoConfig={...config,triggers:[watchRule],templates:[
 {name:'掷骰',enabled:true,template:'检定 {{侦查.点数}} + {{侦查.修正}} = <%= dice("侦查").total %> · {{侦查.结果}}'},
 {name:'更新',enabled:true,template:'最新进度 <%= macro("次数") %>'}
]};
const turn=async (f,type='normal',host=f.host)=>{
 await host.before(type);
 const request=f.payload();await host.payloadReady(request);
 const text=outbound(request)[0]?.content;
 await host.event('GENERATION_STOPPED');
 return text;
};

test('real turn rolls first, settles once, sends refreshed data and reuses that result after a cold retry',async()=>{
 const f=await fixture();
 assert.match(await f.session.preview(autoConfig),/未投骰/);
 await f.session.save(autoConfig,f.first.version);
 const saved=await f.host.readDatabase();
 for(const [type,dry] of [['quiet',false],['normal',true],['impersonate',false]]){
  await f.host.before(type,{},dry);await f.host.payloadReady({messages:[]});
 }
 assert.equal((await f.host.readDatabase()).revision,saved.revision);
 const text=await turn(f);
 assert.match(text,/检定 ([1-6])、([1-6]) \+ 3 = (\d+) · 成功\n\n最新进度 1/);
 const [a,b,total]=text.match(/检定 (\d+)、(\d+) \+ 3 = (\d+)/).slice(1).map(Number);
 assert.equal(total,a+b+3);
 assert.equal(await progress(f.host),1);
 assert.equal((await f.host.readDatabase()).revision,saved.revision+1);
 assert.equal(f.host.dispatchReport().work.committed,1);
 assert.equal(f.host.recordMacros.report().rolls,1);
 const awake=f.create();
 for(const type of ['normal','regenerate','swipe','continue']){
  assert.equal(await turn(f,type,awake),text);
  assert.equal(awake.recordMacros.report().replayed,1);
 }
 assert.equal((await awake.readDatabase()).revision,saved.revision+1);
 assert.equal(await progress(awake),1);
 assert.doesNotMatch(JSON.stringify(safeDataInspection({recordMacros:awake.recordMacros.report()})),/巡查|侦查|夜航|faces|total|modifier/);
});

function nextRound(f,n){
 f.ctx.chat.push({is_user:false,mes:'巡查员交回第'+n+'份记录。'});
}

test('enter, stay, leave, and enter again survive reopen and a closed gate, independent of writing commands',async()=>{
 const f=await fixture();
 const gate={enabled:true,macro:'次数',compare:'gte',value:'3',dice:'1d6'};
 const data={...config,commands:[],triggers:[
  {...gate,mode:'enter',name:'进门'},{...gate,mode:'leave',name:'离开'},{...gate,mode:'condition',name:'在场'}
 ],templates:['进门','离开','在场'].map(name=>({name:name+'提示',enabled:true,template:name+' {{'+name+'.合计}}'}))};
 await f.session.save(data,f.first.version);
 assert.equal(await turn(f),undefined);
 nextRound(f,1);
 await f.write({progress_current:3});
 const inside=await turn(f);
 assert.match(inside,/进门 [1-6]\n\n在场 [1-6]/);
 nextRound(f,2);
 const other=f.create();
 const still=await turn(f,'normal',other);
 assert.match(still,/在场 [1-6]/);assert.doesNotMatch(still,/进门|离开/);
 nextRound(f,3);
 await f.write({progress_current:2},other);
 assert.match(await turn(f,'normal',other),/离开 [1-6]/);
 nextRound(f,4);
 await f.write({progress_current:4},other);
 assert.match(await turn(f,'normal',other),/进门 [1-6]\n\n在场 [1-6]/);
});

test('conditions choose successful and failed commands atomically, merge a shared command, and skip all writes on preview',async()=>{
 const f=await fixture(),saved=await f.host.readDatabase();
 const commands=[command,{...command,name:'额外',value:'2'}];
 const t={mode:'condition',enabled:true,macro:'次数',compare:'eq',value:'0',onPass:'巡查'};
 const settings={...config,commands,triggers:[{...t,name:'第一'},{...t,name:'第二'},
  {...t,name:'失败',dice:'d6',target:'9',test:'gte',onFail:'额外'}],
  templates:[{name:'结果',enabled:true,template:'{{失败.结果}} · 当前 {{次数}}'}]};
 await f.session.preview(settings);await f.session.save(settings,f.first.version);
 assert.equal(await progress(f.host),0);
 assert.match(await turn(f),/失败 · 当前 3/);
 assert.equal((await f.host.readDatabase()).revision,saved.revision+1);
 assert.equal(f.host.recordMacros.report().commands,2);
 assert.equal(f.host.recordMacros.report().fired,3);
 assert.equal(f.host.dispatchReport().work.committed,1);
 assert.equal(await progress(f.host),3);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(f.host),3);
});

test('a pure command trigger with no dice and no outgoing template still runs on an opted-in turn',async()=>{
 const f=await fixture();
 await f.session.save({macros:[],templates:[],commands:[command],triggers:[{name:'点卯',mode:'turn',enabled:true,onPass:'巡查'}]},f.first.version);
 assert.equal(await turn(f,'swipe'),undefined);
 assert.equal(await progress(f.host),0);
 assert.equal(await turn(f),undefined);assert.equal(await progress(f.host),1);
 assert.equal(await turn(f),undefined);assert.equal(await progress(f.host),1);
});

test('connection loss after local settlement reuses the roll and newest value on the next actual fetch',async t=>{
 const requests=[];
 const target={location:{origin:'https://example.invalid'},fetch:async(_url,init)=>{
  requests.push(JSON.parse(init.body));
  if(requests.length===1)throw Error('simulated disconnect');
  return new Response('{}',{status:200});
 }};
 const transport=createTextTransport({target});transport.install();t.after(()=>transport.dispose());
 const f=await fixture(transport),{host}=f;
 await f.session.save(autoConfig,f.first.version);
 for(let attempt=0;attempt<2;attempt++){
  await host.before('normal');
  const actual=f.payload();await host.payloadReady(actual);
  const request=target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(actual)});
  if(!attempt)await assert.rejects(request,/simulated disconnect/);
  else{
   await request;
   assert.equal(host.contextPreview().dispatch.stage,'tisya-host-fetch');
   assert.deepEqual(host.contextPreview().messages,requests[1].messages);
  }
  await host.event('GENERATION_STOPPED');
  assert.equal(await progress(host),1);
 }
 assert.deepEqual(outbound(requests[0]),outbound(requests[1]));
 assert.equal(outbound(requests[0]).length,1);
 assert.match(outbound(requests[0])[0].content,/成功\n\n最新进度 1/);
});

test('failed local CAS has no effect or receipt; distinct writes fold in trigger order on retry',async()=>{
 const f=await fixture(),{host,storage}=f;
 const settings={...config,commands:[command,{...command,name:'设置',op:'set',value:'9'}],
  triggers:[{...watchRule,onPass:'设置'},{mode:'turn',name:'末尾',enabled:true,onPass:'巡查'}]};
 await f.session.save(settings,f.first.version);
 const snapshot=await host.readDatabase(),commit=storage.commit;
 let blocked=false;
 storage.commit=async(key,...args)=>{
  if(key===f.story){blocked=true;return false;}
  return commit(key,...args);
 };
 await assert.rejects(host.before('normal'),{code:'SAVE_CONFLICT'});
 storage.commit=commit;
 await host.event('GENERATION_STOPPED');
 assert.equal(blocked,true);
 const after=await host.readDatabase();
 assert.equal(after.revision,snapshot.revision);
 assert.deepEqual(after.state.runtime.receipts,snapshot.state.runtime.receipts);
 assert.equal(await progress(host),0);
 assert.match(await turn(f),/「夜航」，10次/);
 assert.equal(await progress(host),10);
});

test('candidate replacement sees the preceding round while a newly accepted answer opens a fresh roll',async()=>{
 const f=await fixture();
 await f.session.save(autoConfig,f.first.version);
 const first=await turn(f);
 nextRound(f,1);
 for(const type of ['regenerate','continue','swipe'])assert.equal(await turn(f,type),first);
 assert.equal(await progress(f.host),1);
 const second=await turn(f);
 assert.match(second,/最新进度 2/);
 f.ctx.chat.push({is_user:true,mes:'下一班。'});
 assert.equal(await turn(f),second);
 nextRound(f,2);
 assert.equal(await turn(f,'regenerate',f.create()),second);
 assert.equal(await progress(f.host),2);
});

async function changeRows(host,changes){
 const {contextKey,revision}=await host.readDatabase();
 return host.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),changes});
}

async function gateFixture(projections,draw,transport=null){
 const extra=['T_SYS_SOURCE_ROUTES','M_CONDITIONS','M_FIELD_REFERENCES','M_ACCESS_RULES'];
 if(draw)extra.push('T_STATIC_WORLDS');
 const f=await fixture(transport,extra,projections,draw);
 const conditionRef='gate',node={owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:conditionRef,owner_field:'activation_condition',
  group_key:'check',combine:'any',predicate_kind:'comparison',comparator:'ge',rhs_kind:'number',value_state:'known'};
 await changeRows(f.host,[
  {tableId:'T_SYS_SOURCE_ROUTES',recordId:conditionRef,values:{source_name:'组合条件',source_type:'worldbook',activation_condition:'high',condition_chance:0}},
  ...['high','normal'].flatMap((id,i)=>[
   {tableId:'M_FIELD_REFERENCES',recordId:'ref-'+id,values:{owner_table:'M_CONDITIONS',owner_row_uuid:id,owner_field:'lhs_ref',
    target_table:table,target_row_uuid:recordId,target_field:field,reference_kind:'cell',resolution_status:'resolved'}},
   {tableId:'M_CONDITIONS',recordId:id,values:{...node,sequence:i,lhs_ref:'ref-'+id,rhs_number:i?1:4}}
  ])
 ]);
 return f;
}

test('use one shared any-group, skip worldbook draws, and never treat a missing or private source as a departure',async()=>{
 const f=await gateFixture(),conditionRef='gate';
 const session=f.host.recordMacros.open(),draft=await session.read();
 assert.deepEqual(draft.conditions,[{id:'gate',label:'组合条件'}]);
 const gate={enabled:true,conditionRef,dice:'d6'};
 const settings={macros:[],commands:[],triggers:[{...gate,name:'到达',mode:'enter'},{...gate,name:'离场',mode:'leave'}],
  templates:['到达','离场'].map(name=>({name,enabled:true,template:name+' {{'+name+'.合计}}'}))};
 await assert.rejects(session.save({...settings,triggers:[{...settings.triggers[0],conditionRef:'missing'},settings.triggers[1]]},draft.version),
  {code:'TRIGGER_REFERENCE'});
 await session.save(settings,draft.version);
 assert.equal(await turn(f),undefined);
 nextRound(f,1);await f.write({progress_current:1});
 assert.match(await turn(f),/到达 [1-6]/);
 nextRound(f,2);
 await changeRows(f.host,[{tableId:'M_ACCESS_RULES',recordId:'secret',values:{owner_table:table,owner_row_uuid:recordId,
  owner_field:field,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.deepEqual((await f.host.recordMacros.open().read()).conditions,[]);
 assert.equal(await turn(f),undefined);
 assert.equal(f.host.recordMacros.report().unknown,2);
 assert.equal(Object.values((await f.host.readDatabase()).state.runtime.receipts).some(r=>r.result?.source?.kind==='worldbook-condition'),false);
});

test('one reusable place supplies scene material, a linked condition and a field without copying place or scene data',async()=>{
 const scene='T_DYN_SCENE_SPACE',place='T_STATIC_PLACES';
 const f=await fixture(null,[scene,place]);
 await changeRows(f.host,[
  {tableId:place,recordId:'tower',values:{name:'废塔',fixed_layout:'地下室'}},
  {tableId:place,recordId:'dock',values:{name:'旧港',fixed_layout:'码头'}},
  {tableId:scene,recordId:'now',values:{name:'寻人',weather:'雨',place_ref:'tower'}}
 ]);
 const session=f.host.recordMacros.open(),draft=await session.read();
 assert.ok(draft.tables.find(t=>t.id===place).links.some(l=>l.table===scene&&l.field==='place_ref'));
 const slot={subject:'scene',mode:'value'};
 const settings={macros:[{...slot,name:'场所',table:place,field:'name'},{...slot,name:'天象',table:scene,field:'weather'},
   {name:'布局',table:place,subject:'linked',via:{table:scene,subject:'scene',field:'place_ref'},mode:'value',field:'fixed_layout'}],
  triggers:[{name:'查探',enabled:true,mode:'enter',macro:'布局',compare:'eq',value:'地下室',dice:'d6'}],
  templates:[{name:'舞台',enabled:true,template:'现场 {{场所}} · {{天象}} · {{布局}}'},
   {name:'投骰',enabled:true,template:'查探 {{查探.合计}}'}],commands:[]};
 assert.match(await session.preview(settings),/现场 废塔 · 雨 · 地下室/);
 await session.save(settings,draft.version);
 assert.match(await turn(f),/现场 废塔 · 雨 · 地下室\n\n查探 [1-6]/);
 nextRound(f,1);
 await changeRows(f.host,[{tableId:scene,recordId:'now',values:{weather:'晴'}}]);
 const clear=await turn(f);
 assert.match(clear,/现场 废塔 · 晴 · 地下室/);assert.doesNotMatch(clear,/查探/);
 nextRound(f,2);
 await changeRows(f.host,[{tableId:scene,recordId:'now',values:{place_ref:'dock'}}]);
 const changed=await turn(f);
 assert.match(changed,/现场 旧港 · 晴 · 码头/);assert.doesNotMatch(changed,/废塔|地下室|查探/);
 assert.equal(Object.keys((await f.host.readDatabase()).state.tables[place]).length,2);
});

test('combined triggers share conditions, test membership and settle one command once across rollback and retry',async()=>{
 const projections=[],f=await gateFixture(projections),{host,storage}=f;
 await f.write({progress_current:1});
 const types=host.objectTypes.open(),initial=await types.read();
 await types.save({types:[{id:'船班',label:'船班',parents:[],capabilities:['放行']}],
  assignments:[{table,recordId,types:['船班']}]},initial.version);
 const session=host.recordMacros.open(),draft=await session.read(),group={conditionRef:'gate'};
 const when={all:[group,{macro:'可通行',compare:'eq',value:'是'},{macro:'次数',compare:'eq',value:'1'},
  {any:[{macro:'次数',compare:'gte',value:'9'},group]}]};
 const rule={when,mode:'condition',enabled:true,onPass:command.name};
 const program={macros:[config.macros[1],{...binding,name:'可通行',mode:'membership',requires:{capabilities:['放行']}}],
  commands:[command],triggers:[{...rule,name:'登船',dice:'d6'},{...rule,name:'核验'}],
  templates:[{name:'船票',enabled:true,template:'登船 {{登船.合计}}'}]};
 assert.match(await session.preview(program),/未投骰/);
 assert.deepEqual(projections,[]);
 const trialStart=await host.readDatabase();
 assert.equal(await session.testCondition(rule,program.macros),true);
 assert.deepEqual(projections.splice(0),[['gate']]);
 assert.deepEqual(await host.readDatabase(),trialStart);
 await session.save(program,draft.version);
 assert.deepEqual(projections,[]);
 const before=await host.readDatabase(),commit=storage.commit;
 storage.commit=async(id,...args)=>id===f.story?false:commit(id,...args);
 try{await assert.rejects(host.before('normal'),{code:'SAVE_CONFLICT'});}
 finally{storage.commit=commit;await host.event('GENERATION_STOPPED');}
 const failed=await host.readDatabase();
 assert.equal(failed.revision,before.revision);assert.deepEqual(failed.state.runtime.receipts,before.state.runtime.receipts);
 const first=await turn(f),stats=host.recordMacros.report();
 assert.match(first,/登船 [1-6]/);
 assert.deepEqual([stats.fired,stats.membershipChecks,stats.commands],[2,1,1]);
 const safe=safeDataInspection({recordMacros:stats}).recordMacros;
 assert.deepEqual([safe.combinations,safe.clauses,safe.conditionGroups],[2,10,1]);
 assert.doesNotMatch(JSON.stringify(safe),/gate|组合条件|可通行|放行|次数|登船|核验|巡查|watch|progress_current/);
 // The command changed the exact-count predicate. A retry must not consume another turn.
 assert.equal(await progress(host),2);
 assert.equal(await turn(f,'normal',f.create()),first);
 assert.deepEqual(projections,[['gate'],['gate'],['gate']]);
 const after=await host.readDatabase();
 assert.equal(after.revision,before.revision+1);
 assert.equal(Object.values(after.state.runtime.receipts).some(r=>r.result?.source?.kind==='worldbook-condition'),false);
 // The group stays true through its second branch, but the saved roll belongs to an earlier definition.
 await changeRows(host,[{tableId:'M_CONDITIONS',recordId:'high',values:{rhs_number:7}}]);
 assert.equal(await turn(f),undefined);
 assert.equal(host.recordMacros.report().rolls,0);
 assert.equal(await progress(host),2);
});

test('combined conditions distinguish a hidden source from a confirmed exit and let a stale rule be disabled',async()=>{
 const f=await gateFixture(),{host}=f;
 await f.write({progress_current:1});
 const session=host.recordMacros.open(),draft=await session.read();
 const group={conditionRef:'gate'},shift={macro:'班次',compare:'eq',value:'夜航'};
 const rule={enabled:true,dice:'d6'};
 const triggers=[{...rule,name:'散场',mode:'leave',when:{all:[group,shift]}},
  {...rule,name:'开门',mode:'condition',when:{any:[group,shift]}}];
 const program={macros:[{...binding,mode:'value',name:'班次',field:'name'}],commands:[],triggers,
  templates:triggers.map(({name})=>({name,enabled:true,template:name+' {{'+name+'.合计}}'}))};
 await session.save(program,draft.version);
 assert.match(await turn(f),/开门 [1-6]/);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'hidden',values:{owner_table:table,owner_row_uuid:recordId,
  owner_field:field,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 // Old evidence was available. Revocation suppresses that roll even if another branch remains true.
 assert.equal(await turn(f),undefined);
 nextRound(f,1);
 const stay=await turn(f);
 assert.match(stay,/开门 [1-6]/);assert.doesNotMatch(stay,/散场/);
 assert.equal(host.recordMacros.report().unknown,1);
 assert.equal(await turn(f,'normal',f.create()),stay);
 nextRound(f,2);await f.write({name:'停航'});
 const exit=await turn(f);
 assert.match(exit,/散场 [1-6]/);assert.doesNotMatch(exit,/开门/);
 assert.equal(host.recordMacros.report().unknown,1);
 assert.equal(await turn(f,'normal',f.create()),exit);
 nextRound(f,3);assert.equal(await turn(f),undefined);
 const latest=await session.read();
 assert.deepEqual(latest.conditions,[]);
 await assert.rejects(session.save(program,latest.version),{code:'TRIGGER_REFERENCE'});
 await session.save({...program,triggers:triggers.map(t=>({...t,enabled:false}))},latest.version);
});

const showRule=(minimum,name='允许开演')=>({id:'show',name,when:{all:[
 {conditionRef:'gate'},{macro:'次数',compare:'gte',value:String(minimum)}
]}});
const showTriggers=['开幕','撤景'].map((name,i)=>({
 name,mode:i?'leave':'enter',ruleRef:'show',enabled:true,dice:'d6'
}));
const showRolls=showTriggers.map(({name})=>({name,enabled:true,template:name+' {{'+name+'.合计}}'}));

test('shared rule edits preserve independent edges, suppress obsolete retries and evaluate once per turn',async()=>{
 const projections=[],f=await gateFixture(projections),{host}=f;
 await f.write({progress_current:1});
 const session=host.recordMacros.open(),draft=await session.read();
 const program={macros:[config.macros[1]],rules:[showRule(1)],templates:showRolls,
  commands:[command,{...command,name:'清场',value:'2'}],
  triggers:showTriggers.map((trigger,i)=>({...trigger,onPass:i?'清场':command.name}))};
 const saved=await session.save(program,draft.version);
 assert.deepEqual(saved.config,program);
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 projections.length=0;
 assert.deepEqual(await host.recordMacros.listRules(),[{id:'show',name:'允许开演'}]);
 assert.deepEqual(await host.recordMacros.evaluateRules(['show','show','missing']),new Map([['show',true],['missing',null]]));
 assert.deepEqual(projections.splice(0),[['gate']]);
 assert.equal(session.current(),true);
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
 const first=await turn(f);
 assert.match(first,/开幕 [1-6]/);assert.doesNotMatch(first,/撤景|允许开演|show|gate/);
 assert.equal(await progress(host),2);
 assert.deepEqual(projections.splice(0),[['gate']]);
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([safe.sharedRules,safe.ruleChecks,safe.fired,safe.commands],[1,1,1,1]);
 assert.doesNotMatch(JSON.stringify(safe),/show|gate|允许开演|次数|开幕|撤景|巡查|清场|watch|progress_current/);
 assert.equal(await turn(f,'normal',f.create()),first);
 const edit=async rule=>{
  const current=await session.read();
  return session.save({...program,rules:[rule]},current.version);
 };
 await edit(showRule(1,'今晚开演'));
 assert.equal(await turn(f),first);
 assert.equal(await progress(host),2);
 await edit(showRule(5,'今晚开演'));
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),2);
 assert.equal(host.recordMacros.report().replayed,1);
 nextRound(f,1);
 const departure=await turn(f);
 assert.match(departure,/撤景 [1-6]/);assert.doesNotMatch(departure,/开幕/);
 assert.equal(await progress(host),4);
 nextRound(f,2);
 assert.equal(await turn(f,'regenerate',f.create()),departure);
 assert.equal(await progress(host),4);
 const current=await session.read();
 const saving=session.save({...program,rules:[showRule(4)]},current.version);
 const [,again]=await Promise.all([saving,turn(f)]);
 assert.match(again,/开幕 [1-6]/);assert.doesNotMatch(again,/撤景/);
 assert.equal(await progress(host),5);
});

test('shared rules filter preview drafts and re-evaluate gated paragraphs on post-command data',async()=>{
 const f=await fixture(),{host,session}=f;
 const rule=(id,compare,value)=>({id,name:id,when:{all:[{macro:'次数',compare,value}]}});
 const caption=(name,ruleRef)=>({name,ruleRef,enabled:true,template:name+' {{班次}}'});
 const program={macros:[config.macros[1],{...binding,mode:'value',name:'班次',field:'name'}],commands:[command],
  rules:[rule('待检','eq','0'),rule('已检','gte','1')],
  triggers:[{name:'首次',mode:'enter',ruleRef:'待检',enabled:true,onPass:command.name}],
  templates:[caption('排队','待检'),caption('入场','已检'),caption('就座','已检')]};
 assert.equal(await session.preview(program),'排队 夜航');
 assert.equal(await progress(host),0);
 await session.save(program,f.first.version);
 const text=await turn(f);
 assert.equal(text,'<WorldContext>\n入场 夜航\n\n就座 夜航\n</WorldContext>');
 assert.equal(await progress(host),1);
 assert.equal(host.recordMacros.report().ruleChecks,3);
 assert.equal(await turn(f,'normal',f.create()),text);
 assert.equal(await progress(host),1);
 const after=await session.read();
 assert.equal(await session.preview(after.config),'入场 夜航\n\n就座 夜航');
 assert.equal(await progress(host),1);
});

test('revocation hides shared roll and independent caption without fabricating a departure',async()=>{
 const f=await gateFixture(),{host}=f;
 await f.write({progress_current:1});
 const session=host.recordMacros.open(),draft=await session.read();
 const program={macros:[{...binding,mode:'value',name:'班次',field:'name'}],commands:[],
  rules:[{id:'show',name:'可登船',when:{all:[{conditionRef:'gate'}]}}],triggers:showTriggers,
  templates:[...showRolls,{name:'船票',ruleRef:'show',enabled:true,template:'登船 {{班次}}'}]};
 await session.save(program,draft.version);
 assert.match(await turn(f),/开幕 [1-6]\n\n登船 夜航/);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'secret',values:{owner_table:table,owner_row_uuid:recordId,
  owner_field:field,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.deepEqual(await host.recordMacros.evaluateRules(['show']),new Map([['show',null]]));
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(host.recordMacros.report().unknown,2);
 const current=await session.read();
 const disabled=showTriggers.map(t=>({...t,enabled:false}));
 await assert.rejects(session.save({...program,triggers:disabled},current.version),{code:'TRIGGER_REFERENCE'});
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'secret',remove:true}]);
 await f.write({progress_current:0});
 nextRound(f,2);
 assert.match(await turn(f),/撤景 [1-6]/);
});

test('public shared rule reads stay within the selected story, even with identical IDs and no active consumers',async()=>{
 const f=await fixture(),{host,ctx}=f;
 const only=(name,value)=>({macros:[config.macros[1]],commands:[],templates:[],
  rules:[{id:'show',name,when:{all:[{macro:'次数',compare:'eq',value}]}}]});
 await f.session.save(only('首场','0'),f.first.version);
 const a={chatId:ctx.chatId,chatMetadata:ctx.chatMetadata,chat:ctx.chat};
 const api=host.recordMacros;
 const ask=()=>api.evaluateRules(['show']);
 assert.deepEqual(await ask(),new Map([['show',true]]));
 const pending=ask();
 host.leaveChat();Object.assign(ctx,{chatId:'matinee',chatMetadata:{integrity:'ok'},chat:[{is_user:true,mes:'午场。'}]});
 await assert.rejects(pending);
 await host.initialize();
 assert.deepEqual(await api.listRules(),[]);
 assert.deepEqual(await ask(),new Map([['show',null]]));
 await f.write({name:'白天',progress_current:0});
 const session=api.open(),draft=await session.read();
 await session.save(only('午场','1'),draft.version);
 assert.deepEqual(await api.listRules(),[{id:'show',name:'午场'}]);
 assert.deepEqual(await ask(),new Map([['show',false]]));
 host.leaveChat();Object.assign(ctx,a);
 assert.deepEqual(await api.listRules(),[{id:'show',name:'首场'}]);
 assert.deepEqual(await ask(),new Map([['show',true]]));
 assert.equal(await turn(f),undefined);
});

test('promoting an unchanged combination reuses its interrupted roll and never repeats an entry',async()=>{
 const f=await fixture(),{session,host}=f;
 const when={all:[{macro:'次数',compare:'gte',value:'0'}]};
 const trigger={name:'开幕',mode:'enter',enabled:true,dice:'d6',onPass:command.name};
 const inline={macros:[config.macros[1]],commands:[command],templates:[showRolls[0]],triggers:[{...trigger,when}]};
 await session.save(inline,f.first.version);
 // The save settled, but no request reached the transport.
 await host.before('normal');
 await host.event('GENERATION_STOPPED');
 assert.equal(await progress(host),1);
 const shared={...inline,rules:[{id:'show',name:'允许开演',when}],triggers:[{...trigger,ruleRef:'show'}]};
 const current=await session.read();
 await session.save(shared,current.version);
 const replay=await turn(f,'normal',f.create());
 assert.match(replay,/开幕 [1-6]/);
 assert.equal(await progress(host),1);
 assert.equal(await turn(f),replay);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),1);
});

test('simultaneous rule consumers coalesce one projection and receive only their own results',async()=>{
 const projections=[],f=await gateFixture(projections),{host}=f,api=host.recordMacros;
 await f.write({progress_current:1});
 const session=api.open(),draft=await session.read();
 const rules=[showRule(1),{...showRule(5,'另一个条件'),id:'other'}];
 await session.save({rules,macros:[config.macros[1]],commands:[],templates:[]},draft.version);
 const first=['show','show'],reading=api.evaluateRules(first);
 first[0]='other';
 const [a,b,c,d]=await Promise.all([reading,api.evaluateRules(['other','missing']),api.listRules(),api.listRules()]);
 assert.deepEqual(a,new Map([['show',true]]));
 assert.deepEqual(b,new Map([['other',false],['missing',null]]));
 assert.deepEqual(projections,[['gate']]);
 assert.deepEqual(c,d);c[0].name='局部改动';assert.equal(d[0].name,'允许开演');
 assert.deepEqual([api.report().ruleChecks,api.report().unknown],[2,1]);
 assert.equal(session.current(),true);
 for(const bad of [null,undefined,'gate',Array(1),['__proto__'],Array(513).fill('show')]){
  await assert.rejects(api.evaluateRules(bad),{code:'MACRO_RULE'});
  assert.equal(safeDataInspection({recordMacros:api.report()}).recordMacros.code,'MACRO_RULE');
 }
 assert.deepEqual(await api.evaluateRules([]),new Map());
 assert.equal(api.report().stage,'empty');
});

test('rule query timeout and invalidation discard even a late result for the same owner and story',async()=>{
 const blocker=Promise.withResolvers();
 const api=createRecordMacroService({account:()=>1,story:()=>2,visit:()=>()=>true,settled:()=>blocker.promise,timeout:15});
 const pending=api.listRules();
 assert.equal(api.report().stage,'collecting');
 await assert.rejects(pending,{code:'MACRO_TIMEOUT'});
 assert.equal(api.report().stage,'timeout');
 const after=api.evaluateRules(['show']);
 api.invalidate();blocker.resolve();
 await assert.rejects(after,{code:'MACRO_STALE'});
 assert.deepEqual(api.report(),{stage:'unavailable'});
});

const useRule=ruleRef=>({ruleRef});
const depends=(id,...links)=>({id,name:id,when:{all:links.map(useRule)}});

test('nested diamond dependencies share each snapshot, keep draft trials private and filter after settlement',async()=>{
 const projections=[],f=await gateFixture(projections),{host}=f,api=host.recordMacros;
 await f.write({progress_current:1});
 const session=api.open(),draft=await session.read();
 const gate={id:'stock',name:'材料',when:{all:[{conditionRef:'gate'},{macro:'次数',compare:'eq',value:'1'}]}};
 // Parents deliberately precede their dependencies. Only the selected graph should be read.
 const rules=[depends('show','crew','stage'),depends('crew','stock'),
  {id:'stage',name:'场地',when:{any:[useRule('stock'),{macro:'次数',compare:'lt',value:'0'}]}},gate,
  {id:'unused',name:'闲置',when:{all:[{conditionRef:'unrelated'}]}}];
 const when={all:[useRule('show'),useRule('stock')]};
 const program={rules,macros:[config.macros[1]],commands:[command],
  triggers:[{name:'开幕',enabled:true,mode:'enter',when,dice:'d6',onPass:command.name}],
  templates:[showRolls[0],{name:'节目单',template:'余量 {{次数}}',enabled:true,ruleRef:'show'}]};
 const saved=await session.save(program,draft.version);
 assert.deepEqual(saved.config,program);
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 projections.length=0;
 const changed=structuredClone(rules);
 changed.find(r=>r.id==='stock').when.all[1].value='9';
 assert.equal(await session.testCondition({when},program.macros,changed),false);
 assert.equal(await session.testCondition({when},program.macros,rules),true);
 assert.deepEqual(projections.splice(0),[['gate'],['gate']]);
 const [a,b]=await Promise.all([api.evaluateRules(['show','show']),api.evaluateRules(['crew'])]);
 assert.deepEqual(a,new Map([['show',true]]));
 assert.deepEqual(b,new Map([['crew',true]]));
 assert.equal(api.report().ruleChecks,4);
 assert.deepEqual(projections.splice(0),[['gate']]);
 assert.match(await session.preview(program),/余量 1/);
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
 projections.length=0;
 const first=await turn(f);
 assert.match(first,/开幕 [1-6]/);
 assert.doesNotMatch(first,/余量|材料|场地|stock|crew|gate/);
 assert.equal(await progress(host),2);
 assert.deepEqual(projections,[['gate'],['gate']]);
 const safe=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.deepEqual([safe.ruleChecks,safe.filtered,safe.commands],[8,1,1]);
 assert.deepEqual([safe.ruleDepth,safe.ruleNodes],[3,14]);
 assert.doesNotMatch(JSON.stringify(safe),/材料|场地|闲置|次数|stock|crew|gate|unrelated/);
 assert.equal(await turn(f,'normal',f.create()),first);
 assert.equal(await progress(host),2);
});

test('nested threshold edits invalidate only dependent dice and retain the confirmed parent edge',async()=>{
 const f=await fixture(),{host,session}=f;
 const rules=(value,name='余量')=>[depends('show','ready'),depends('ready','stock'),
  {id:'stock',name,when:{all:[{macro:'次数',compare:'gte',value}]}}];
 const program={rules:rules('0'),macros:[config.macros[1]],commands:[],
  triggers:[...showTriggers,{name:'候场',mode:'enter',enabled:true,dice:'d6',when:{all:[useRule('ready')]}},
   {name:'报时',mode:'turn',enabled:true,dice:'d6'}],
  templates:[...showRolls,{name:'后台',enabled:true,template:'候场 {{候场.合计}}'},
   {name:'钟声',enabled:true,template:'报时 {{报时.合计}}'}]};
 await session.save(program,f.first.version);
 const first=await turn(f);
 assert.match(first,/开幕 [1-6]\n\n候场 [1-6]\n\n报时 [1-6]/);
 const before=await host.readDatabase();
 const edit=async updated=>{
  const draft=await session.read();
  await session.save({...program,rules:updated},draft.version);
 };
 await edit(rules('0','新余量'));
 assert.equal(await turn(f,'normal',f.create()),first);
 await edit(rules('1','新余量'));
 assert.equal(await turn(f),first.replace(/开幕 [1-6]\n\n候场 [1-6]\n\n/,''));
 assert.deepEqual(await host.readDatabase(),before);
 nextRound(f,1);
 const departure=await turn(f);
 assert.match(departure,/撤景 [1-6]\n\n报时 [1-6]/);
 assert.equal(await turn(f,'normal',f.create()),departure);
 nextRound(f,2);
 assert.doesNotMatch(await turn(f),/开幕|候场|撤景/);
});

test('nested revoked standard groups pause the edge and block saving active indirect consumers',async()=>{
 const f=await gateFixture(),{host}=f,api=host.recordMacros;
 await f.write({progress_current:1});
 const session=api.open(),draft=await session.read();
 const program={macros:[{...binding,mode:'value',name:'班次',field:'name'}],commands:[],
  rules:[depends('show','check'),{id:'check',name:'核票',when:{all:[{conditionRef:'gate'}]}}],
  triggers:showTriggers,templates:[...showRolls,{name:'节目单',ruleRef:'show',enabled:true,template:'登船 {{班次}}'}]};
 await session.save(program,draft.version);
 assert.match(await turn(f),/开幕 [1-6]\n\n登船 夜航/);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'secret',values:{owner_table:table,owner_row_uuid:recordId,
  owner_field:field,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.deepEqual(await api.evaluateRules(['show']),new Map([['show',null]]));
 nextRound(f,1);assert.equal(await turn(f),undefined);
 const current=await session.read(),before=await host.readGlobalPreferences();
 const disabled=showTriggers.map(t=>({...t,enabled:false}));
 await assert.rejects(session.save({...program,templates:showRolls},current.version),{code:'TRIGGER_REFERENCE'});
 await assert.rejects(session.save({...program,triggers:disabled},current.version),{code:'TRIGGER_REFERENCE'});
 assert.deepEqual(await host.readGlobalPreferences(),before);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'secret',remove:true}]);
 await f.write({progress_current:0});
 nextRound(f,2);assert.match(await turn(f),/撤景 [1-6]/);
});

test('cycles, missing nested targets and overlong chains fail before an unused definition can be saved',async()=>{
 const f=await fixture(),{host,session}=f;
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 const program={macros:[],commands:[],templates:[]};
 const bad=[
  [[depends('first','first')],'MACRO_RULE_CYCLE'],
  [[depends('first','second'),depends('second','third'),depends('third','first')],'MACRO_RULE_CYCLE'],
  [[depends('first','deleted')],'MACRO_RULE'],
  [[...Array.from({length:16},(_,i)=>depends('r'+i,'r'+(i+1))),
    {id:'r16',name:'r16',when:{all:[{conditionRef:'gate'}]}}],'MACRO_RULE_LIMIT']
 ];
 for(const [rules,code] of bad){
  await assert.rejects(session.save({...program,rules},f.first.version),{code});
  const report=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
  assert.equal(report.code,code);
  assert.doesNotMatch(JSON.stringify(report),/first|second|third|deleted|r16/);
 }
 const disabled={name:'停用',enabled:false,mode:'enter',when:{all:[useRule('deleted')]},dice:'d6'};
 await assert.rejects(session.save({...program,triggers:[disabled]},f.first.version),{code:'MACRO_RULE'});
 const rules=[depends('first','second'),depends('second','first')];
 await assert.rejects(session.testCondition({when:{any:[useRule('first')]}},[],rules),{code:'MACRO_RULE_CYCLE'});
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
});

test('inline nested triggers preserve confirmed changes even when a child selects a different scalar macro',async()=>{
 const f=await fixture(),{host,session}=f;
 await f.write({progress_target:2});
 const program={macros:[config.macros[1],{...config.macros[1],name:'目标',field:'progress_target'}],
  commands:[],templates:showRolls,triggers:showTriggers.map(({ruleRef,...t})=>({
   ...t,when:{all:[useRule(ruleRef),{macro:'次数',compare:'gte',value:'0'}]}
  }))};
 const choose=async macro=>{
  const draft=await session.read();
  const rules=[depends('show','stock'),{id:'stock',name:'材料',when:{all:[{macro,compare:'gte',value:'1'}]}}];
  await session.save({...program,rules},draft.version);
 };
 await choose('目标');
 assert.match(await turn(f),/开幕 [1-6]/);
 await choose('次数');
 assert.equal(await turn(f,'normal',f.create()),undefined);
 nextRound(f,1);
 assert.match(await turn(f),/撤景 [1-6]/);
 assert.equal(await progress(host),0);
});

test('wrapping a single shared predicate preserves the settled receipt and entry observation',async()=>{
 const f=await fixture(),{session,host}=f;
 const when={all:[{macro:'次数',compare:'gte',value:'0'}]};
 const trigger={name:'开幕',mode:'enter',enabled:true,dice:'d6',onPass:command.name};
 const base={macros:[config.macros[1]],commands:[command],templates:[showRolls[0]],rules:[{id:'show',name:'允许开演',when}]};
 const edit=async (source,rules=base.rules)=>{
  const cur=await session.read();
  await session.save({...base,rules,triggers:[{...trigger,...source}]},cur.version);
 };
 await edit({ruleRef:'show'});
 const first=await turn(f);
 assert.match(first,/开幕 [1-6]/);
 const wrapped={all:[{any:[{ruleRef:'show'}]}]};
 await edit({when:wrapped});
 assert.equal(await turn(f,'normal',f.create()),first);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),1);
 await edit({ruleRef:'show'});
 nextRound(f,2);
 assert.equal(await turn(f),undefined);
 await edit({ruleRef:'alias'},[...base.rules,{name:'再次共享',id:'alias',when:wrapped}]);
 nextRound(f,3);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),1);
});

// The stage flag is an ordinary, writable archive field. Stock, the stop
// signal and the count of completed performances live on separate records.
async function performanceFixture(extra=[]){
 const f=await fixture(null,['M_ACCESS_RULES',...extra]),{host,session}=f;
 const cells=[['stock','材料',1],['stage','开演中',0],['bell','散场铃',0]];
 const row=(recordId,value)=>({tableId:table,recordId,values:{[field]:value}});
 await changeRows(host,cells.map(([recordId,name,value])=>({tableId:table,recordId,values:{name,[field]:value}})));
 const drafts=await session.read();
 const gate=(id,macro)=>({id,name:id,when:{all:[{macro,compare:'eq',value:'1'}]}});
 const program={
  macros:cells.map(([recordId,name])=>({...binding,field,recordId,name,mode:'value'})),
  commands:[{...command,recordId:'stage',name:'升幕',op:'set',value:'1'},
   {...command,recordId:'stage',name:'落幕',op:'set',value:'0'},
   {...command,recordId:'stock',name:'扣料',value:'-1'},{...command,name:'计场'}],
  rules:[gate('有料','材料'),depends('准入','有料'),gate('响铃','散场铃'),depends('结束','响铃'),gate('在演','开演中')],
  triggers:[{name:'演出',mode:'state',enabled:true,ruleRef:'准入',untilRef:'结束',
   activate:'升幕',deactivate:'落幕',onEnter:'扣料',onLeave:'计场'}],
  templates:[{enabled:true,name:'节目单',ruleRef:'在演',template:'节目单 · 余料 {{材料}}'}]
 };
 await session.save(program,drafts.version);
 const values=async(target=host)=>{
  const rows=(await target.readDatabase()).state.tables[table];
  return ['stage','stock',recordId].map(id=>rows[id].values[field]);
 };
 const deny=(id,permission='read')=>({tableId:'M_ACCESS_RULES',recordId:'deny-'+id,
  values:{owner_table:table,owner_row_uuid:id,owner_field:field,audience_kind:'public',permission,decision:'deny',value_state:'known'}});
 const restore=id=>({tableId:'M_ACCESS_RULES',recordId:'deny-'+id,remove:true});
 return {...f,program,values,row,deny,restore};
}

test('state entry spends the last unit atomically, persists independently, and exits once before reopening',async()=>{
 const f=await performanceFixture(),{host,session,program,row,values}=f;
 const before=await host.readDatabase();
 assert.equal(await session.preview(program),'');
 assert.equal(await turn(f,'swipe'),undefined);
 assert.deepEqual(await host.readDatabase(),before);
 const text=await turn(f);
 assert.equal(text,'<WorldContext>\n节目单 · 余料 0\n</WorldContext>');
 assert.deepEqual(await values(),[1,0,0]);
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([safe.stateRules,safe.stateEntries,safe.stateExits,safe.stateUnknown,safe.commands,safe.rolls],[1,1,0,0,2,0]);
 assert.doesNotMatch(JSON.stringify(safe),/升幕|落幕|计场|扣料|散场铃|节目单|stock|bell|watch|progress_current/);
 assert.deepEqual(await host.recordMacros.evaluateRules(['准入','结束','在演']),new Map([['准入',false],['结束',false],['在演',true]]));
 assert.equal(await turn(f),text);
 const replay=host.recordMacros.report();
 assert.deepEqual([replay.stateEntries,replay.stateExits,replay.commands,replay.ruleChecks],[0,0,0,1]);
 const awake=f.create();
 for(const type of ['normal','swipe','regenerate','continue'])assert.equal(await turn(f,type,awake),text);
 assert.equal((await awake.readDatabase()).revision,before.revision+1);
 nextRound(f,1);
 assert.equal(await turn(f,'normal',awake),text);
 assert.deepEqual(await values(awake),[1,0,0]);
 // Both conditions are true. The bell ends the show and vetoes another entry.
 await changeRows(awake,[row('stock',1),row('bell',1)]);
 nextRound(f,2);
 assert.equal(await turn(f,'normal',awake),undefined);
 assert.equal(awake.recordMacros.report().stateExits,1);
 assert.deepEqual(await values(awake),[0,1,1]);
 const resumed=f.create();
 assert.equal(await turn(f,'normal',resumed),undefined);
 nextRound(f,3);
 assert.equal(await turn(f,'normal',resumed),undefined);
 assert.deepEqual(await values(resumed),[0,1,1]);
 await changeRows(resumed,[row('bell',0)]);
 nextRound(f,4);
 assert.equal(await turn(f,'normal',resumed),text);
 assert.deepEqual(await values(resumed),[1,0,1]);
});

test('state transitions pause on a hidden stop signal, a third value or lost permission, then use the live field',async()=>{
 const f=await performanceFixture(),{host,row,values,deny,restore}=f;
 let round=0;
 async function paused(expected){
  nextRound(f,++round);
  await turn(f);
  assert.equal(host.recordMacros.report().stateUnknown,1);
  assert.deepEqual(await values(),expected);
 }
 await changeRows(host,[deny('bell')]);
 await paused([0,1,0]);
 await changeRows(host,[restore('bell'),row('stage',2)]);
 await paused([2,1,0]);
 // Another module activated this field. Never replay the entry cost.
 await changeRows(host,[row('stage',1)]);
 nextRound(f,++round);
 assert.match(await turn(f),/节目单 · 余料 1/);
 assert.equal(host.recordMacros.report().stateEntries,0);
 await changeRows(host,[row('bell',1),deny('stage')]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 await paused([1,1,0]);
 await changeRows(host,[restore('stage'),deny('bell')]);
 await paused([1,1,0]);
 await changeRows(host,[restore('bell'),deny('stage','commit')]);
 await paused([1,1,0]);
 await changeRows(host,[restore('stage')]);
 // Restoration in an already settled round changes visibility, not history.
 assert.match(await turn(f),/节目单 · 余料 1/);
 assert.deepEqual(await values(),[1,1,0]);
 // Closing must not require the entry-only stock or its write grant.
 await changeRows(host,[deny('stock')]);
 nextRound(f,++round);
 assert.equal(await turn(f),undefined);
 assert.deepEqual(await values(),[0,1,1]);
});

test('state edge, charge and receipt roll back together after a failed save and retry once',async()=>{
 const f=await performanceFixture(),{host,storage,values}=f;
 const before=await host.readDatabase(),commit=storage.commit;
 storage.commit=async(id,...args)=>id===f.story?false:commit(id,...args);
 try{await assert.rejects(host.before('normal'),{code:'SAVE_CONFLICT'});}
 finally{storage.commit=commit;await host.event('GENERATION_STOPPED');}
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await values(),[0,1,0]);
 const text=await turn(f);
 assert.match(text,/节目单 · 余料 0/);
 assert.equal(await turn(f,'normal',f.create()),text);
 assert.deepEqual(await values(),[1,0,0]);
 assert.equal((await host.readDatabase()).revision,before.revision+1);
});

test('the state editor rejects equal typed values and competing owners before persisting, with safe fixed codes',async()=>{
 const {session,program,host}=await performanceFixture();
 const current=await session.read(),before=await host.readGlobalPreferences();
 const [start,stop]=program.commands;
 const sameValue={...program,commands:program.commands.map(c=>c===stop?{...stop,value:'01'}:c)};
 const competing={...program,triggers:[...program.triggers,{name:'抢占',mode:'turn',enabled:true,onPass:start.name}]};
 for(const [invalid,code] of [[sameValue,'MACRO_STATE'],[competing,'MACRO_STATE_CONFLICT']]){
  await assert.rejects(session.save(invalid,current.version),{code});
  const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
  assert.equal(safe.stage,'error');
  assert.equal(safe.code,code);
  assert.doesNotMatch(JSON.stringify(safe),/升幕|落幕|抢占|演出|扣料|stock|bell|watch|progress_current/);
 }
 assert.deepEqual(await host.readGlobalPreferences(),before);
});

test('a state and a dice trigger can share an entry charge, while a denied effect cannot half-open the stage',async()=>{
 const f=await performanceFixture(),{host,session,program,values,deny,restore}=f;
 const {version}=await session.read();
 await session.save({...program,triggers:[...program.triggers,
  {name:'开幕',enabled:true,mode:'enter',ruleRef:'准入',dice:'d6',onPass:'扣料'}],
  templates:[...program.templates,showRolls[0]]},version);
 await changeRows(host,[deny('stock','commit')]);
 const initial=await host.readDatabase();
 try{await assert.rejects(host.before('normal'),{code:'COMMAND_ACCESS'});}
 finally{await host.event('GENERATION_STOPPED');}
 assert.deepEqual(await host.readDatabase(),initial);
 assert.deepEqual(await values(),[0,1,0]);
 await changeRows(host,[restore('stock')]);
 const opened=await turn(f);
 assert.match(opened,/节目单 · 余料 0/);
 assert.match(opened,/开幕 [1-6]/);
 assert.equal(host.recordMacros.report().commands,2);
 assert.deepEqual(await values(),[1,0,0]);
 assert.equal(await turn(f,'normal',f.create()),opened);
 assert.deepEqual(await values(),[1,0,0]);
});

async function timedPerformance(override={}){
 const f=await performanceFixture(),{host,program,session,row}=f;
 const cells=[['cue','剧场时刻',100],['hold','中场休息',0],['salary','演资',0]];
 await changeRows(host,cells.map(([recordId,name,value])=>({tableId:table,recordId,values:{name,[field]:value}})));
 for(const [recordId,name] of cells)program.macros.push({...binding,recordId,name,mode:'value',field});
 program.rules.push({id:'break',name:'休息',when:{all:[{macro:'中场休息',compare:'eq',value:'1'}]}});
 program.commands.push({...command,recordId:'salary',name:'发放演资',value:'2'});
 program.templates.push({enabled:true,name:'结算',template:'累计 {{演资}}'});
 const trigger=program.triggers[0];
 Object.assign(trigger,{clock:'macro',clockMacro:'剧场时刻',budget:'10',every:'3',onPulse:'发放演资',pauseRef:'break'});
 for(const [key,value] of Object.entries(override)){
  if(value===undefined)delete trigger[key];
  else trigger[key]=value;
 }
 await session.save(program,(await session.read()).version);
 let round=0;
 async function advance(at,changes=[],target=host){
  await changeRows(target,[row('cue',at),...changes]);
  nextRound(f,++round);
  f.ctx.chat.push({is_user:true,mes:'请继续。'});
  return turn(f,'normal',target);
 }
 async function balances(target=host){
  const rows=(await target.readDatabase()).state.tables[table];
  return ['stage','stock','salary',recordId].map(id=>rows[id].values[field]);
 }
 return {...f,advance,balances};
}

test('timed state settles elapsed periods before a pause and resumes the partial period after a cold restart',async()=>{
 const f=await timedPerformance(),{host,advance,row,balances}=f;
 assert.match(await turn(f),/节目单 · 余料 0\n\n累计 0/);
 const paused=await advance(107,[row('hold',1)]);
 assert.match(paused,/节目单 · 余料 0\n\n累计 4/);
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([safe.timedRules,safe.pulses,safe.pauses,safe.expirations],[1,2,1,0]);
 assert.doesNotMatch(JSON.stringify(safe),/发放演资|中场休息|剧场时刻|salary|progress_current|cue|break/);
 const afterPause=await host.readDatabase(),awake=f.create();
 for(const type of ['normal','regenerate','swipe','continue']){
  assert.equal(await turn(f,type,awake),paused);
  assert.equal(awake.recordMacros.report().pulses,0);
 }
 assert.equal((await awake.readDatabase()).revision,afterPause.revision);
 assert.equal(await advance(150,[],awake),paused);
 assert.equal(await advance(165,[row('hold',0)],awake),paused);
 assert.equal(awake.recordMacros.report().resumes,1);
 assert.match(await advance(167,[],awake),/节目单 · 余料 0\n\n累计 6/);
 assert.deepEqual(await balances(awake),[1,0,6,0]);
 const ended=await advance(168,[],awake);
 assert.equal(ended,'<WorldContext>\n累计 6\n</WorldContext>');
 const expired=awake.recordMacros.report();
 assert.deepEqual([expired.expirations,expired.stateExits,expired.pulses],[1,1,0]);
 const reopened=f.create();
 assert.equal(await turn(f,'normal',reopened),ended);
 assert.deepEqual(await balances(reopened),[0,0,6,1]);
});

test('timed expiry beats a simultaneous pulse and requires a fresh start after a continuously true gate',async()=>{
 const f=await timedPerformance({budget:'9',untilRef:undefined,onEnter:undefined}),{advance,row,balances,host}=f;
 await turn(f);
 await advance(120);
 assert.deepEqual(await balances(),[0,1,4,1]);
 assert.equal(host.recordMacros.report().pulses,2);
 assert.equal(host.recordMacros.report().expirations,1);
 const awake=f.create();
 await turn(f,'normal',awake);
 await advance(121,[],awake);
 assert.deepEqual(await balances(awake),[0,1,4,1]);
 await advance(122,[row('stock',0)],awake);
 await advance(123,[row('stock',1)],awake);
 assert.deepEqual(await balances(awake),[1,1,4,1]);
 await advance(126,[],awake);
 assert.deepEqual(await balances(awake),[1,1,6,1]);
});

test('timed close beats the current pulse while leaving earlier periods intact',async()=>{
 const f=await timedPerformance({budget:undefined}),{advance,row,balances,host}=f;
 await turn(f);
 await advance(106,[row('bell',1)]);
 const result=host.recordMacros.report();
 assert.deepEqual([result.stateExits,result.expirations,result.pulses],[1,0,1]);
 assert.deepEqual(await balances(),[0,0,2,1]);
});

test('timed state never backfills an unobservable interval or pays for the same time twice',async()=>{
 const f=await timedPerformance({budget:'100'}),{host,advance,deny,restore,balances}=f;
 await turn(f);
 await advance(103);
 assert.deepEqual(await balances(),[1,0,2,0]);
 await advance(101);
 assert.equal(host.recordMacros.report().timeReversed,1);
 await advance(103);
 assert.deepEqual(await balances(),[1,0,2,0]);
 let at=103;
 for(const id of ['cue','hold','bell','stage']){
  await advance(at+=30,[deny(id)]);
  assert.equal(host.recordMacros.report().timeUnknown,1);
  await changeRows(host,[restore(id)]);
  await turn(f);
  assert.equal(host.recordMacros.report().replayed,1);
  await advance(at+=30);
  assert.deepEqual(await balances(),[1,0,2,0]);
 }
 await advance(at+3);
 assert.deepEqual(await balances(),[1,0,4,0]);
});

for(const other of [false,true]){
 test('timed re-enable starts a fresh interval '+(other?'with an unrelated turn receipt':'without another active trigger'),async()=>{
  const f=await timedPerformance(),{program,session,host,advance,balances}=f;
  const save=async()=>session.save(program,(await session.read()).version);
  await turn(f);
  assert.deepEqual(await balances(),[1,0,0,0]);
  program.triggers[0].enabled=false;
  if(other){
   program.commands.push({...command,name:'旁观',value:'0'});
   program.triggers.push({name:'旁听',enabled:true,mode:'turn',onPass:'旁观'});
  }
  await save();
  await advance(103);
  assert.deepEqual(await balances(),[1,0,0,0]);
  program.triggers[0].enabled=true;
  await save();
  await advance(109);
  const resumed=host.recordMacros.report();
  assert.deepEqual([resumed.stateEntries,resumed.pulses,resumed.expirations],[0,0,0]);
  assert.deepEqual(await balances(),[1,0,0,0]);
  await advance(112);
  assert.equal(host.recordMacros.report().pulses,1);
  assert.deepEqual(await balances(),[1,0,2,0]);
 });
}

test('timed catch-up, expiry, final command and receipt roll back and retry as a single transaction',async()=>{
 const f=await timedPerformance(),{host,storage,balances,row}=f;
 await turn(f);
 nextRound(f,1);
 await changeRows(host,[row('cue',112)]);
 const before=await host.readDatabase(),commit=storage.commit;
 storage.commit=async(id,...args)=>id===f.story?false:commit(id,...args);
 try{await assert.rejects(host.before('normal'),{code:'SAVE_CONFLICT'});}
 finally{storage.commit=commit;await host.event('GENERATION_STOPPED');}
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await balances(),[1,0,0,0]);
 const settled=await turn(f);
 assert.equal(settled,'<WorldContext>\n累计 6\n</WorldContext>');
 assert.equal(host.recordMacros.report().pulses,3);
 const cold=f.create();
 assert.equal(await turn(f,'normal',cold),settled);
 assert.equal((await cold.readDatabase()).revision,before.revision+1);
 assert.deepEqual(await balances(cold),[0,0,6,1]);
});

test('timed trigger diagnostics reject ambiguous periods and reused pulse commands without exposing their names',async()=>{
 const {host,session,program}=await timedPerformance();
 const {version}=await session.read(),before=await host.readGlobalPreferences();
 const [t]=program.triggers;
 for(const [triggers,code] of [
  [[{...t,every:'0'}],'MACRO_TIME'],
  [[t,{enabled:true,name:'重复操作',mode:'turn',onPass:t.onPulse}],'MACRO_TIME_CONFLICT']
 ]){
  await assert.rejects(session.save({...program,triggers},version),{code});
  const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
  assert.equal(safe.stage,'error');
  assert.equal(safe.code,code);
  assert.doesNotMatch(JSON.stringify(safe),/发放演资|中场休息|剧场时刻|重复操作|salary|progress_current|cue/);
 }
 assert.deepEqual(await host.readGlobalPreferences(),before);
});

async function theatreClock(){
 const f=await performanceFixture(['T_STATIC_WORLDS','M_CALENDAR_RULES','X_WORLD_CLOCKS']);
 const {host}=f;
 const clock=values=>({tableId:'X_WORLD_CLOCKS',recordId:'house',values});
 await changeRows(host,[
  {tableId:'T_STATIC_WORLDS',recordId:'theatre',values:{name:'浮岛',world_id:'theatre'}},
  {tableId:'M_CALENDAR_RULES',recordId:'season',values:{calendar_id:'season',world_ref:'theatre',mode:'FIXED',
   year_numbering:'astronomical',value_state:'known',months_per_year:4,days_per_month:3,hours_per_day:10,minutes_per_hour:40}},
  clock({world_ref:'theatre',year:2,month:4,day:3,hour:9,minute:38}),
  {tableId:table,recordId:'wage',values:{name:'津贴',[field]:0}}
 ]);
 return {...f,clock};
}

test('timed world state uses the selected calendar across its year boundary without consulting a wall clock',async()=>{
 const f=await theatreClock(),{host,program,session,values,clock}=f;
 const wage=async target=>(await target.readDatabase()).state.tables[table].wage.values[field];
 Object.assign(program.triggers[0],{clock:'world',budget:'6',every:'3',onPulse:'支付'});
 program.commands.push({...command,name:'支付',recordId:'wage'});
 await session.save(program,(await session.read()).version);
 await turn(f);
 assert.deepEqual(await values(),[1,0,0]);
 await changeRows(host,[clock({year:3,month:1,day:1,hour:0,minute:1})]);
 nextRound(f,1);
 await turn(f);
 assert.deepEqual(await values(),[1,0,0]);
 assert.equal(await wage(host),1);
 const cold=f.create();
 await turn(f,'normal',cold);
 await changeRows(cold,[clock({minute:4})]);
 nextRound(f,2);
 await turn(f,'normal',cold);
 assert.equal(cold.recordMacros.report().expirations,1);
 assert.equal(await wage(cold),1);
 assert.deepEqual(await values(cold),[0,0,1]);
});

test('timed state batches ten thousand periods into one revision and never repays them on retry',async()=>{
 const f=await timedPerformance({budget:undefined}),{host,balances,row}=f;
 await turn(f);
 await changeRows(host,[row('cue',30100)]);
 nextRound(f,1);
 const before=await host.readDatabase();
 assert.match(await turn(f),/累计 20000/);
 const result=host.recordMacros.report();
 assert.deepEqual([result.pulses,result.changed],[10000,1]);
 const awake=f.create();
 await turn(f,'normal',awake);
 assert.equal((await awake.readDatabase()).revision,before.revision+1);
 assert.deepEqual(await balances(awake),[1,0,20000,0]);
});

test('timed catch-up rejects an unsafe amount before saving and can retry the same interval with a valid anchor',async()=>{
 const f=await timedPerformance({budget:undefined,every:'1'}),{host,balances,row}=f;
 await turn(f);
 nextRound(f,1);
 await changeRows(host,[row('cue',100+2**52)]);
 const before=await host.readDatabase();
 try{await assert.rejects(host.before('normal'),{code:'MACRO_TIME_LIMIT'});}
 finally{await host.event('GENERATION_STOPPED');}
 const report=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.equal(report.code,'MACRO_TIME_LIMIT');
 assert.doesNotMatch(JSON.stringify(report),/发放演资|剧场时刻|450359962737/);
 assert.deepEqual(await host.readDatabase(),before);
 await changeRows(host,[row('cue',103)]);
 await turn(f);
 assert.deepEqual(await balances(),[1,0,6,0]);
});

test('change event compares scalar observations, suppresses unseen changes and reuses only the current roll',async()=>{
 const f=await performanceFixture(),{session,host,row,deny,restore}=f;
 const program={macros:[{...binding,recordId:'bell',name:'信号',mode:'value',field},config.macros[1]],
  commands:[command],triggers:[{enabled:true,name:'更新',mode:'change',macro:'信号',dice:'d6',onPass:'巡查'}],
  templates:[{name:'回执',enabled:true,template:'点数 {{更新.合计}} · 当前 {{次数}}'}]};
 const {version}=await session.read(),initial=await host.readDatabase();
 assert.match(await session.preview(program),/未投骰/);
 await session.save(program,version);
 assert.deepEqual(await host.readDatabase(),initial);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),0);
 let n=0;
 async function observe(value,changes=[]){
  await changeRows(host,[row('bell',value),...changes]);
  nextRound(f,++n);
  f.ctx.chat.push({is_user:true,mes:'继续。'});
  return turn(f);
 }
 assert.equal(await observe(0,[row('stock',2)]),undefined);
 const changed=await observe(17);
 assert.match(changed,/点数 [1-6] · 当前 1/);
 const original=await host.readDatabase(),awake=f.create();
 for(const type of ['normal','regenerate','swipe','continue'])assert.equal(await turn(f,type,awake),changed);
 assert.equal((await awake.readDatabase()).revision,original.revision);
 const report=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([report.fired,report.commands,report.rolls],[1,1,1]);
 assert.deepEqual([report.changeRules,report.changeBaselines,report.changesObserved],[1,0,1]);
 assert.doesNotMatch(JSON.stringify(report),/信号|更新|点数|巡查|bell|progress_current/);
 await changeRows(host,[deny('bell')]);
 assert.equal(await turn(f),undefined);
 assert.equal(await observe(22),undefined);
 assert.equal(await observe(23,[restore('bell')]),undefined);
 assert.equal(host.recordMacros.report().changeBaselines,1);
 assert.equal(await observe(23),undefined);
 assert.match(await observe(0),/点数 [1-6] · 当前 2/);
 assert.equal(await progress(host),2);
});

test('change event fires in both directions for one membership predicate, including a return to false',async()=>{
 const f=await fixture(),{host,session}=f;
 const editor=host.objectTypes.open(),types=[{id:'班次',label:'班次',parents:[],capabilities:['放行']}];
 async function assign(active){
  await editor.save({types,assignments:active?[{table,recordId,types:['班次']}]:[]},(await editor.read()).version);
 }
 await assign(false);
 const test={...binding,name:'通行',mode:'membership',requires:{capabilities:['放行']}};
 await session.save({macros:[test],commands:[command],
  triggers:[{enabled:true,name:'换班',mode:'change',macro:'通行',onPass:command.name,dice:'d6'}],
  templates:[{name:'记录',enabled:true,template:'变更 {{换班.合计}} · 许可 {{通行}}'}]},(await session.read()).version);
 assert.equal(await turn(f),undefined);
 await assign(true);
 nextRound(f,1);
 const granted=await turn(f);
 assert.match(granted,/变更 [1-6] · 许可 是/);
 assert.equal(await turn(f,'normal',f.create()),granted);
 nextRound(f,2);
 assert.equal(await turn(f),undefined);
 await assign(false);
 nextRound(f,3);
 const revoked=await turn(f);
 assert.match(revoked,/变更 [1-6] · 许可 否/);
 assert.equal(await turn(f,'normal',f.create()),revoked);
 assert.equal(await progress(host),2);
});

test('change event detects a new linked object with the same value and commits its baseline with the action',async()=>{
 const scene='T_DYN_SCENE_SPACE',place='T_STATIC_PLACES';
 const f=await fixture(null,[scene,place]),{host,session,storage}=f;
 const link=place_ref=>({tableId:scene,recordId:'now',values:{name:'寻人',place_ref}});
 await changeRows(host,[
  {tableId:place,recordId:'east',values:{name:'东港',fixed_layout:'码头'}},
  {tableId:place,recordId:'west',values:{name:'西港',fixed_layout:'码头'}},link('east')
 ]);
 const macro={name:'场地',table:place,subject:'linked',via:{table:scene,subject:'scene',field:'place_ref'},mode:'value',field:'fixed_layout'};
 const event={enabled:true,mode:'change',macro:'场地',onPass:command.name};
 await session.save({macros:[macro],commands:[command],templates:[],
  triggers:[{...event,name:'换场'},{...event,name:'巡场'}]},(await session.read()).version);
 await turn(f);
 assert.equal(await progress(host),0);
 nextRound(f,1);
 await changeRows(host,[link('west')]);
 const before=await host.readDatabase(),commit=storage.commit;
 storage.commit=async(id,...args)=>id===f.story?false:commit(id,...args);
 try{await assert.rejects(host.before('normal'),{code:'SAVE_CONFLICT'});}
 finally{storage.commit=commit;await host.event('GENERATION_STOPPED');}
 assert.deepEqual(await host.readDatabase(),before);
 await turn(f);
 const report=host.recordMacros.report();
 assert.deepEqual([report.fired,report.commands],[2,1]);
 assert.equal(await progress(host),1);
 assert.equal((await host.readDatabase()).revision,before.revision+1);
 nextRound(f,2);
 const awake=f.create();
 await turn(f,'normal',awake);
 assert.equal(await progress(awake),1);
});

const calendarOutput=(name,field,output)=>({name,mode:'calendar',field,output});

// There is no date in this story. Two raw increments make one beat and
// three unequal stretches of beats form one cycle. Declare the child first.
async function calendarFixture(){
 const f=await timedPerformance(),{program,session}=f;
 program.calendarFields=[
  {id:'wave',name:'潮汐',source:'field',ref:'beat',offset:'0',parts:[
   {label:'涨潮',size:'3'},{label:'退潮',size:'5'},{label:'平潮',size:'2'}]},
  {id:'beat',name:'鼓拍',source:'macro',ref:'剧场时刻',offset:'100',step:'2'}
 ];
 program.macros.push(calendarOutput('拍数','beat','total'),calendarOutput('潮名','wave','label'),
  calendarOutput('已过','wave','elapsed'),calendarOutput('剩余','wave','remaining'),
  calendarOutput('潮次','wave','total'),calendarOutput('段序','wave','index'),calendarOutput('轮数','wave','cycle'));
 program.rules.push({id:'flat',name:'平潮靠岸',when:{all:[{macro:'潮名',compare:'eq',value:'平潮'}]}});
 program.templates.push({enabled:true,name:'潮表',template:'{{拍数}}拍 第{{轮数}}轮 第{{段序}}段 {{潮名}} 已过{{已过}} 余{{剩余}}'},
  {enabled:true,name:'靠岸',ruleRef:'flat',template:'靠岸 · {{潮次}}'});
 Object.assign(program.triggers[0],{clock:'macro',clockMacro:'潮次',budget:'4',every:'1'});
 await session.save(program,(await session.read()).version);
 return f;
}

test('calendar field composes arbitrary units, conditions and unequal durations without a world date',async()=>{
 const f=await calendarFixture(),{host,session,program,advance,balances}=f;
 const before=await host.readDatabase();
 assert.match(await session.preview(program),/0拍 第1轮 第1段 涨潮 已过0 余3/);
 assert.deepEqual(await host.readDatabase(),before);
 assert.match(await turn(f),/0拍 第1轮 第1段 涨潮 已过0 余3/);
 const same=await advance(105);
 assert.match(same,/2拍 第1轮 第1段 涨潮 已过2 余1/);
 assert.doesNotMatch(same,/靠岸/);
 assert.deepEqual(await balances(),[1,0,0,0]);
 const crossed=await advance(116);
 assert.match(crossed,/累计 4\n\n8拍 第1轮 第3段 平潮 已过0 余2\n\n靠岸 · 2/);
 assert.equal(host.recordMacros.report().pulses,2);
 assert.equal((await host.recordMacros.evaluateRules(['flat'])).get('flat'),true);
 assert.deepEqual(await balances(),[1,0,4,0]);
 const awake=f.create(),revision=(await host.readDatabase()).revision;
 for(const type of ['normal','regenerate','swipe','continue'])assert.equal(await turn(f,type,awake),crossed);
 assert.equal((await awake.readDatabase()).revision,revision);
 const next=await advance(120,[],awake);
 assert.match(next,/累计 6\n\n10拍 第2轮 第1段 涨潮 已过0 余3/);
 assert.doesNotMatch(next,/靠岸/);
 const ended=await advance(126,[],awake);
 assert.match(ended,/累计 6\n\n13拍 第2轮 第2段 退潮 已过0 余5/);
 assert.doesNotMatch(ended,/节目单/);
 assert.deepEqual(await balances(awake),[0,0,6,1]);
 assert.equal(awake.recordMacros.report().expirations,1);
});

test('calendar field revocation hides all dependent projections and does not credit an unobserved interval',async()=>{
 const f=await calendarFixture(),{host,advance,deny,restore,balances}=f;
 await turn(f);
 assert.match(await advance(116),/靠岸 · 2/);
 await changeRows(host,[deny('cue')]);
 assert.doesNotMatch(await turn(f),/轮|拍|靠岸|平潮/);
 const hidden=await advance(136);
 assert.doesNotMatch(hidden,/轮|拍|靠岸|平潮/);
 const counts=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.equal(counts.calendarFields,2);
 assert.ok(counts.calendarUnknown>0);
 assert.equal((await host.recordMacros.evaluateRules(['flat'])).get('flat'),null);
 assert.deepEqual(await balances(),[1,0,4,0]);
 const back=await advance(156,[restore('cue')]);
 assert.match(back,/28拍 第3轮 第3段 平潮 已过0 余2\n\n靠岸 · 8/);
 assert.deepEqual(await balances(),[1,0,4,0]);
 await advance(160);
 assert.deepEqual(await balances(),[1,0,6,0]);
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.doesNotMatch(JSON.stringify(safe),/潮汐|涨潮|剧场时刻|拍数|靠岸|beat|wave|cue|progress_current/);
});

test('calendar field follows custom world minutes across a year boundary solely through its template binding',async()=>{
 const f=await theatreClock(),{session,host,clock}=f;
 // One year contains 4 * 3 * 10 * 40 minutes. The opening is two minutes
 // before the end of the second year, with no real-time clock involved.
 const calendarFields=[{id:'light',name:'灯时',source:'world',offset:'9598',parts:[
  {label:'照明',size:'3'},{label:'熄灯',size:'1'}]}];
 const macros=[calendarOutput('灯色','light','label'),calendarOutput('轮数','light','cycle')];
 await session.save({macros,calendarFields,commands:[],templates:[{name:'灯',enabled:true,
  template:'第{{轮数}}次 · {{灯色}}'}]},(await session.read()).version);
 assert.match(await turn(f),/第1次 · 照明/);
 await changeRows(host,[clock({year:3,month:1,day:1,hour:0,minute:1})]);
 nextRound(f,1);
 assert.match(await turn(f),/第1次 · 熄灯/);
 await changeRows(host,[clock({minute:2})]);
 nextRound(f,2);
 assert.match(await turn(f,'normal',f.create()),/第2次 · 照明/);
});

test('change event blocks direct and indirect feedback at the same coordinate without blocking other rules',async()=>{
 const f=await performanceFixture(),{program,session,host}=f;
 const {macros}=program;
 macros.push({...macros[0],name:'原值别名'},calendarOutput('轮值','round','total'));
 const calendarFields=[{id:'base',name:'基础刻度',source:'macro',ref:'材料',offset:'0',step:'1'},
  {id:'round',name:'大轮',source:'field',ref:'base',offset:'0',step:'2'}];
 const commands=[{...command,recordId:'stock',name:'改材料'},command];
 const event={name:'观察',enabled:true,mode:'change',onPass:'改材料'};
 const {version}=await session.read(),before=await host.readGlobalPreferences();
 for(const macro of ['原值别名','轮值']){
  await assert.rejects(session.save({calendarFields,macros,commands,templates:[],triggers:[{...event,macro}]},version),
   {code:'MACRO_EVENT_CONFLICT'});
  const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
  assert.equal(safe.code,'MACRO_EVENT_CONFLICT');
  assert.doesNotMatch(JSON.stringify(safe),/原值别名|轮值|材料|观察|stock|progress_current/);
 }
 assert.deepEqual(await host.readGlobalPreferences(),before);
 // The source changes from 1 to 2 only once. Observers use the initial
 // snapshot and will see the new derived value on the following round.
 const writer={name:'补料',enabled:true,mode:'enter',macro:'材料',compare:'eq',value:'1',onPass:'改材料'};
 await session.save({calendarFields,macros,commands,templates:[],triggers:[
  writer,{...event,macro:'轮值',onPass:command.name}]},version);
 await turn(f);
 assert.equal(await progress(host),0);
 nextRound(f,1);
 await turn(f);
 assert.equal(await progress(host),1);
 nextRound(f,2);
 await turn(f);
 assert.equal(await progress(host),1);
});

test('calendar field parallel projections reuse a scalar, reject stale assembly and read the new value on retry',async()=>{
 const f=await fixture(),{host,session,payload,first,write}=f;
 const source={source:'macro',ref:'次数',offset:'0'};
 const calendarFields=[{...source,id:'pair',name:'双拍',step:'2'},{...source,id:'trio',name:'三拍',step:'3'}];
 const macros=[config.macros[1],calendarOutput('双数','pair','total'),calendarOutput('三数','trio','total')];
 await session.save({macros,calendarFields,commands:[],templates:[
  {name:'节拍',enabled:true,template:'{{次数}}次 · {{双数}}双 · {{三数}}组'}]},first.version);
 await host.before('normal');
 const stale=payload();
 await write({progress_current:11});
 try{await assert.rejects(host.payloadReady(stale),{code:'PREPARATION_STALE'});}
 finally{await host.event('GENERATION_STOPPED');}
 assert.equal(outbound(stale).length,0);
 const before=await host.readDatabase();
 assert.equal(await turn(f),'<WorldContext>\n11次 · 5双 · 3组\n</WorldContext>');
 const stats=host.recordMacros.report();
 assert.deepEqual([stats.fields,stats.batches,stats.calendarReads],[1,1,2]);
 assert.equal((await host.readDatabase()).revision,before.revision);
});

test('calendar field cannot borrow a raw alias when the same cell fails its own type requirement',async()=>{
 const f=await fixture(),{host,session}=f;
 const types=[{id:'班次',label:'班次',parents:[],capabilities:['放行']}],editor=host.objectTypes.open();
 await editor.save({types,assignments:[]},(await editor.read()).version);
 const gated={...config.macros[1],name:'许可值',requires:{capabilities:['放行']}};
 const calendarFields=[{id:'pair',name:'双拍',source:'macro',ref:gated.name,offset:'0',step:'2'}];
 const macros=[config.macros[1],gated,calendarOutput('双数','pair','total')];
 const program={macros,calendarFields,commands:[],templates:[
  {name:'直读',enabled:true,template:'次数 {{次数}}'},
  {name:'限制',enabled:true,template:'许可 {{许可值}}'},
  {name:'衍生',enabled:true,template:'衍生 {{双数}}'}]};
 const {version}=await session.read();
 assert.equal(await session.preview(program),'次数 0');
 await session.save(program,version);
 assert.equal(await turn(f),'<WorldContext>\n次数 0\n</WorldContext>');
 await editor.save({types,assignments:[{table,recordId,types:['班次']}]},(await editor.read()).version);
 assert.match(await turn(f),/次数 0\n\n许可 0\n\n衍生 0/);
});

test('calendar field captions do not recreate edges and a retry cannot use a die from another time reading',async()=>{
 const f=await calendarFixture(),{host,program,session,advance,row}=f;
 program.triggers=[{name:'过闸',mode:'enter',enabled:true,macro:'潮名',compare:'eq',value:'涨潮',dice:'d6'}];
 program.templates=[{enabled:true,name:'公告',template:'此刻 {{潮名}}'},
  {enabled:true,name:'过闸结果',template:'凭证 {{过闸.合计}}'}];
 await session.save(program,(await session.read()).version);
 const first=await turn(f);
 assert.match(first,/凭证 [1-6]/);
 program.calendarFields[1].name='新名字';
 await session.save(program,(await session.read()).version);
 assert.equal(await turn(f),first);
 const same=await advance(102);
 assert.match(same,/此刻 涨潮/);
 assert.doesNotMatch(same,/凭证/);
 await advance(106);
 const next=await advance(120);
 assert.match(next,/凭证 [1-6]/);
 await changeRows(host,[row('cue',126)]);
 const version=(await host.readDatabase()).revision;
 const changed=await turn(f);
 assert.match(changed,/此刻 退潮/);
 assert.doesNotMatch(changed,/凭证/);
 assert.equal((await host.readDatabase()).revision,version);
});

test('module values coalesce with shared rules, load one physical field and return independent slices without settlement',async()=>{
 const projections=[],f=await gateFixture(projections),{host}=f,api=host.recordMacros;
 const session=api.open(),draft=await session.read();
 const program={...config,
  calendarFields:[{id:'pair',name:'内部时标',source:'macro',ref:'次数',step:'2'}],
  macros:[...config.macros,{...config.macros[1],name:'别名'},calendarOutput('双数','pair','total'),
   {...binding,name:'未请求',mode:'value',field:'name'}],
  rules:[showRule(1),depends('program','show')],
  triggers:[{name:'自动巡查',enabled:true,mode:'turn',dice:'d6',onPass:command.name}]};
 await session.save(program,draft.version);
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 const request=['双数','双数','缺失'],pending=api.readValues(request);
 request.splice(0,3,'未请求');
 const [a,b,c,d,e,shared]=await Promise.all([pending,api.readValues(['次数','别名','双数']),
  api.listValues(),api.listValues(),api.listRules(),api.evaluateRules(['program','show'])]);
 assert.deepEqual(a,new Map([['双数',0],['缺失',null]]));
 assert.deepEqual(b,new Map([['次数',0],['别名',0],['双数',0]]));
 assert.deepEqual(c,[{name:'次数',mode:'value'},{name:'别名',mode:'value'},
  {name:'双数',mode:'calendar'},{name:'未请求',mode:'value'}]);
 assert.deepEqual(c,d);
 assert.deepEqual(e,[{id:'show',name:'允许开演'},{id:'program',name:'program'}]);
 assert.deepEqual(shared,new Map([['program',false],['show',false]]));
 assert.deepEqual(projections,[['gate']]);
 c[0].name='local';a.set('双数',40);
 assert.equal(d[0].name,'次数');
 assert.equal(b.get('双数'),0);
 const safe=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.deepEqual([safe.valueRequests,safe.valueUnknown,safe.fields,safe.batches,safe.ruleChecks],[4,1,1,1,2]);
 assert.doesNotMatch(JSON.stringify(safe),/双数|缺失|内部时标|别名|未请求|夜航|progress_current|watch|巡查|gate|次数/);
 assert.equal(session.current(),true);
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
 await f.write({progress_current:7});
 const awake=f.create();
 const resumed=await awake.readDatabase();
 assert.deepEqual(await awake.recordMacros.readValues(['双数','未请求']),new Map([['双数',3],['未请求','夜航']]));
 assert.deepEqual(await awake.readDatabase(),resumed);
 assert.equal(await progress(awake),7);
});

test('module values distinguish false, zero and unknown, recheck type grants and never flatten a singleton list',async()=>{
 const {host,session,deny,restore}=await performanceFixture(),api=host.recordMacros;
 const types=[{id:'班次',label:'班次',parents:[],capabilities:['放行']}],editor=host.objectTypes.open();
 const grant=async enabled=>editor.save({types,assignments:enabled?[{table,recordId,types:['班次']}]:[]},(await editor.read()).version);
 await grant(false);
 const requires={capabilities:['放行']};
 const macros=[...config.macros,
  {...binding,name:'可通行',mode:'membership',requires},
  {...config.macros[1],name:'许可值',requires},
  {table,subject:'matching',name:'名单',mode:'value',field,requires},
  {...config.macros[1],name:'未填',field:'progress_target'},
  calendarOutput('许可拍','phase','total')];
 const calendarFields=[{id:'phase',name:'时标',source:'macro',ref:'许可值',step:'1'}];
 await session.save({macros,calendarFields,templates:[],commands:[]},(await session.read()).version);
 assert.deepEqual(await api.listValues(),[{name:'次数',mode:'value'},{name:'可通行',mode:'membership'},
  {name:'许可值',mode:'value'},{name:'未填',mode:'value'},{name:'许可拍',mode:'calendar'}]);
 const read=()=>api.readValues(['次数','可通行','许可值','许可拍','名单','未填','简报','计量']);
 const expected=(raw,allowed,derived)=>new Map([['次数',raw],['可通行',allowed],['许可值',derived],['许可拍',derived],
  ['名单',null],['未填',null],['简报',null],['计量',null]]);
 assert.deepEqual(await read(),expected(0,false,null));
 assert.equal(api.report().valueUnknown,6);
 await grant(true);
 assert.deepEqual(await read(),expected(0,true,0));
 await changeRows(host,[deny(recordId)]);
 assert.deepEqual(await read(),expected(null,true,null));
 assert.deepEqual(await api.readValues(['次数','许可拍']),new Map([['次数',null],['许可拍',null]]));
 assert.equal(api.report().stage,'empty');
 await changeRows(host,[restore(recordId)]);
 assert.deepEqual(await read(),expected(0,true,0));
 await grant(false);
 assert.deepEqual(await read(),expected(0,false,null));
});

test('module values reject malformed requests and invalidate a pending result before switching stories',async()=>{
 const f=await fixture(),{host,session,ctx}=f,api=host.recordMacros;
 await session.save(config,f.first.version);
 for(const bad of [undefined,null,'次数',{},Array(1),[''],['非法 名称'],['__proto__'],['x'.repeat(37)],Array(513).fill('次数')]){
  await assert.rejects(api.readValues(bad),{code:'MACRO_VALUE'});
  assert.equal(safeDataInspection({recordMacros:api.report()}).recordMacros.code,'MACRO_VALUE');
 }
 assert.deepEqual(await api.readValues([]),new Map());
 assert.equal(api.report().stage,'empty');
 assert.deepEqual(await api.readValues(Array(512).fill('次数')),new Map([['次数',0]]));
 const old={chatId:ctx.chatId,chatMetadata:ctx.chatMetadata,chat:ctx.chat};
 const pending=api.readValues(['次数']),listing=api.listValues();
 host.leaveChat();
 Object.assign(ctx,{chatId:'second',chatMetadata:{integrity:'ok'},chat:[{is_user:true,mes:'同名测试。'}]});
 await Promise.all([assert.rejects(pending,{code:'MACRO_STALE'}),assert.rejects(listing,{code:'MACRO_STALE'})]);
 await host.initialize();
 assert.deepEqual(await api.listValues(),[]);
 assert.deepEqual(await api.readValues(['次数']),new Map([['次数',null]]));
 await f.write({name:'第二场',progress_current:17});
 const other=api.open();
 await other.save({macros:[config.macros[1]],templates:[],commands:[]},(await other.read()).version);
 assert.deepEqual(await api.readValues(['次数']),new Map([['次数',17]]));
 host.leaveChat();Object.assign(ctx,old);
 assert.deepEqual(await api.readValues(['次数']),new Map([['次数',0]]));
});

test('module values discard delayed delivery after a timeout or changed projection head',async()=>{
 const blocker=Promise.withResolvers(),identity={account:()=>1,story:()=>2,visit:()=>()=>true};
 const slow=createRecordMacroService({...identity,settled:()=>blocker.promise,timeout:15});
 const pending=slow.readValues(['迟到']);
 assert.equal(slow.report().stage,'collecting');
 await assert.rejects(pending,{code:'MACRO_TIMEOUT'});
 assert.equal(slow.report().stage,'timeout');
 blocker.resolve();
 await Promise.resolve();
 assert.equal(slow.report().stage,'timeout');
 const before=Promise.withResolvers(),resume=Promise.withResolvers();
 const service=createRecordMacroService({...identity,settled:async()=>{},evidence:()=>0,
  preferences:{read:async({onProjectionHead})=>{onProjectionHead({token:'prefs'});return {state:{tables:{}}};}},
  select:async fn=>fn({state:{runtime:{scope:{owner_ref:1}}}},{token:'old'}),
  player:()=>null,heads:async()=>{before.resolve();await resume.promise;return {token:'new',global:'prefs'};}});
 const late=service.readValues(['迟到']),shared=service.listRules();
 await before.promise;
 resume.resolve();
 await Promise.all([assert.rejects(late,{code:'MACRO_STALE'}),assert.rejects(shared,{code:'MACRO_STALE'})]);
 assert.equal(service.report().code,'MACRO_STALE');
});

test('module values resolve ordered calendar boundaries only from readable registered cumulative outputs',async()=>{
 const f=await calendarFixture(),{host,row,deny,restore}=f,api=host.recordMacros;
 const before=await host.readDatabase();
 const wanted=[{name:'潮次'},{name:'潮次',total:4},{name:'潮次',total:0},{name:'拍数'},{name:'潮次'},
  {name:'轮数'},{name:'潮名'},{name:'剧场时刻'},{name:'wave'},{name:'未知'}];
 const boundary=api.readBoundaries(wanted);
 wanted[1].total=7;
 wanted[2].name='另一个';
 const [at,values,rules]=await Promise.all([boundary,api.readValues(['潮次','拍数']),api.evaluateRules(['flat'])]);
 assert.deepEqual(at,[106,126,100,102,106,null,null,null,null,null]);
 assert.deepEqual(values,new Map([['潮次',0],['拍数',0]]));
 assert.deepEqual(rules,new Map([['flat',false]]));
 assert.deepEqual([api.report().fields,api.report().batches,api.report().ruleChecks],[1,1,1]);
 assert.deepEqual(await host.readDatabase(),before);
 const request=[{name:'潮次'},{name:'潮次',total:4},{name:'拍数'}];
 await changeRows(host,[row('cue',116)]);
 assert.deepEqual(await api.readBoundaries(request),[120,126,118]);
 // The implicit next boundary and an explicit target share an inverse.
 // An unrepresentable position must not invalidate the rest of the batch.
 assert.deepEqual(await api.readBoundaries([{name:'潮次'},{name:'潮次',total:3},
  {name:'潮次',total:Number.MAX_SAFE_INTEGER},{name:'潮次'}]),[120,120,null,120]);
 const stats=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.deepEqual([stats.boundaryRequests,stats.boundaries,stats.boundaryUnknown],[3,2,1]);
 await changeRows(host,[deny('cue')]);
 assert.deepEqual(await api.readBoundaries(request),[null,null,null]);
 await changeRows(host,[restore('cue')]);
 assert.deepEqual(await api.readBoundaries(request),[120,126,118]);
 for(const bad of [null,'潮次',Array(1),['潮次'],[{}],[{name:'潮次',total:-1}],[{name:'潮次',total:1.2}],
  [{name:'潮次',total:Number.MAX_SAFE_INTEGER+1}],[{name:'潮次',table}]]){
  await assert.rejects(api.readBoundaries(bad),{code:'MACRO_VALUE'});
 }
});

test('module values isolate editor draft readings from saved queries and reject a superseded selection',async()=>{
 const {host,session,program,row,deny}=await calendarFixture(),api=host.recordMacros;
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 assert.deepEqual(await session.testValue('潮名'),{value:'涨潮'});
 assert.deepEqual(await session.testValue('潮次'),{value:0,boundary:106,unit:'tick'});
 const draft=structuredClone(program.calendarFields);
 draft.find(f=>f.id==='beat').step='3';
 const [trial,saved]=await Promise.all([
  session.testValue('潮次',program.macros,draft),
  api.readBoundaries([{name:'潮次'}])
 ]);
 assert.deepEqual(trial,{value:0,boundary:109,unit:'tick'});
 assert.deepEqual(saved,[106]);
 assert.deepEqual(await session.testValue('潮次'),{value:0,boundary:106,unit:'tick'});
 await assert.rejects(session.testValue('未注册'),{code:'MACRO_VALUE'});
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
 await changeRows(host,[row('cue',116)]);
 await assert.rejects(session.testValue('潮次'),{code:'MACRO_STALE'});
 await session.read();
 assert.deepEqual(await session.testValue('潮次'),{value:2,boundary:120,unit:'tick'});
 await changeRows(host,[deny('cue')]);
 await session.read();
 assert.deepEqual(await session.testValue('潮次'),{value:null,boundary:null,unit:'tick'});
 const safe=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.equal(safe.stage,'empty');
 assert.doesNotMatch(JSON.stringify(safe),/潮次|cue|剧场时刻|涨潮|progress_current/);
});

test('module values editor trials use world minutes and return the raw cross-year boundary without saving',async()=>{
 const {session,host}=await theatreClock();
 await session.read();
 const before=await host.readDatabase(),prefs=await host.readGlobalPreferences();
 const macros=[calendarOutput('相位','light','total')];
 const fields=[{id:'light',name:'灯时',source:'world',offset:'9598',parts:[
  {label:'照明',size:'3'},{label:'熄灯',size:'1'}]}];
 assert.deepEqual(await session.testValue('相位',macros,fields),{value:0,boundary:9601,unit:'minute'});
 assert.deepEqual(await host.recordMacros.readBoundaries([{name:'相位'}]),[null]);
 assert.deepEqual(await host.readDatabase(),before);
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
});

test('effective values use the same saved definition in the editor, a shared condition, commands and the sent message',async()=>{
 const f=await fixture(),{host,session,first}=f;
 const data={macros:[config.macros[1],
  {name:'评分',mode:'effective',base:'次数',steps:[{op:'add',value:'3'},{op:'multiply',value:'2'}]},
  {name:'等级',mode:'effective',base:'评分',steps:[{op:'add',macro:'次数',when:{macro:'评分',compare:'gte',value:'8'}}]}],
  rules:[{id:'allow',name:'门槛',when:{all:[{macro:'等级',compare:'gte',value:'6'}]}}],
  commands:[command],triggers:[{name:'到场',mode:'condition',ruleRef:'allow',enabled:true,onPass:'巡查'}],
  templates:[{name:'只发结果',ruleRef:'allow',enabled:true,template:'等级 {{等级}} · 原值 {{次数}}'}]};
 await session.save(data,first.version);
 assert.deepEqual(await session.testValue('等级'),{value:6});
 assert.equal(await session.preview(data),'等级 6 · 原值 0');
 const api=host.recordMacros;
 const [values,eligible]=await Promise.all([api.readValues(['次数','等级']),api.evaluateRules(['allow'])]);
 assert.deepEqual(values,new Map([['次数',0],['等级',6]]));
 assert.equal(eligible.get('allow'),true);
 const report=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.deepEqual([report.fields,report.batches,report.effectiveReads,report.effectiveSteps],[1,1,2,2]);
 assert.doesNotMatch(JSON.stringify(report),/次数|评分|等级|门槛|progress_current/);
 const text=await turn(f);
 assert.equal(text,'<WorldContext>\n等级 9 · 原值 1\n</WorldContext>');
 assert.equal(await turn(f,'normal',f.create()),text);
 assert.equal(await progress(host),1);
 const bad={...data,triggers:[{name:'循环',mode:'change',enabled:true,macro:'等级',onPass:'巡查'}]};
 assert.throws(()=>checkProgram(bad),{code:'MACRO_EVENT_CONFLICT'});
});

const fromMacro=(name,valueMacro,recordId,op='add')=>({name,valueMacro,table,recordId,field,op});

test('command operands read a live formula once across triggers and only the updated target reaches the sender',async()=>{
 const f=await performanceFixture(),{host,session,owner,story,row}=f;
 const data={
  macros:[config.macros[1],{...binding,recordId:'stock',field,mode:'value',name:'内部基数'},
   {name:'内部额度',mode:'effective',base:'内部基数',steps:[{op:'multiply',value:'2'},{op:'add',value:'3'}]}],
  commands:[fromMacro('领取','内部额度',recordId)],
  triggers:[{name:'点卯',mode:'turn',enabled:true,onPass:'领取'},
   {name:'签到',mode:'condition',enabled:true,macro:'次数',compare:'gte',value:'0',onPass:'领取'}],
  templates:[{name:'通知',enabled:true,template:'最新进度 {{次数}}'}]
 };
 assert.equal(await session.preview(data),'最新进度 0');
 await session.save(data,(await session.read()).version);
 const {config:projection}=readDefinitions(await host.readGlobalPreferences(),owner,story,{delivery:true});
 assert.deepEqual(projection.commands,[]);
 assert.deepEqual(projection.macros.map(m=>m.name),['次数']);
 assert.equal(await progress(host),0);
 await changeRows(host,[row('stock',7)]);
 const before=await host.readDatabase();
 const first=await turn(f);
 assert.equal(first,'<WorldContext>\n最新进度 17\n</WorldContext>');
 assert.equal((await host.readDatabase()).revision,before.revision+1);
 const report=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([report.fired,report.commands,report.valueCommands,report.valueApplications],[2,1,1,1]);
 assert.doesNotMatch(JSON.stringify(report),/内部额度|内部基数|领取|stock|progress_current/);
 const awake=f.create();
 assert.equal(await turn(f,'normal',awake),first);
 assert.equal((await awake.readDatabase()).revision,before.revision+1);
 await changeRows(awake,[row('stock',9)]);
 nextRound(f,1);
 assert.equal(await turn(f,'normal',awake),'<WorldContext>\n最新进度 38\n</WorldContext>');
 assert.equal(await progress(awake),38);
});

test('editing an entry command operand invalidates its roll evidence without creating another entry',async()=>{
 const f=await performanceFixture(),{host,session,row,deny,restore}=f;
 const data={
  macros:[...f.program.macros,{name:'票数',mode:'effective',base:'材料',steps:[{op:'multiply',value:'2'}]}],
  commands:[fromMacro('发票','票数',recordId)],
  triggers:[{name:'开幕',mode:'enter',enabled:true,macro:'散场铃',compare:'eq',value:'0',dice:'d6',onPass:'发票'}],
  templates:[showRolls[0]]
 };
 await session.save(data,(await session.read()).version);
 assert.match(await turn(f),/开幕 [1-6]/);
 assert.equal(await progress(host),2);
 await changeRows(host,[deny('stock')]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 await changeRows(host,[restore('stock')]);
 data.macros.at(-1).steps[0].value='3';
 await session.save(data,(await session.read()).version);
 assert.equal(await turn(f),undefined);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),2);
 await changeRows(host,[row('bell',1)]);
 nextRound(f,2);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[row('bell',0)]);
 nextRound(f,3);
 assert.match(await turn(f),/开幕 [1-6]/);
 assert.equal(await progress(host),5);
});

test('a revoked command operand rolls back the whole state transition and an authorized zero remains a real value',async()=>{
 const f=await performanceFixture(),{host,session,program,values,deny,restore}=f;
 program.macros.push(config.macros[1]);
 program.commands.push(fromMacro('同步余料','次数','stock','set'));
 program.triggers[0].onEnter='同步余料';
 await session.save(program,(await session.read()).version);
 await changeRows(host,[deny(recordId)]);
 const initial=await host.readDatabase();
 try{await assert.rejects(host.before('normal'),{code:'COMMAND_SOURCE'});}
 finally{await host.event('GENERATION_STOPPED');}
 assert.deepEqual(await host.readDatabase(),initial);
 await changeRows(host,[restore(recordId)]);
 assert.match(await turn(f),/节目单 · 余料 0/);
 assert.deepEqual(await values(),[1,0,0]);
});

test('a manual command reads the selected calendar only on a fresh confirmation and rechecks source access',async()=>{
 const {host,session,program,row,deny}=await calendarFixture();
 program.commands.push(fromMacro('记拍','拍数',recordId,'set'));
 const saved=await session.save(program,(await session.read()).version);
 await changeRows(host,[row('cue',116)]);
 await assert.rejects(session.execute('记拍',saved.version,'old'),{code:'COMMAND_STALE'});
 assert.equal(await progress(host),0);
 const {version}=await session.read();
 assert.deepEqual(await session.execute('记拍',version,'record-beat'),{changed:1,replayed:false});
 assert.equal((await session.execute('记拍',version,'record-beat')).replayed,true);
 assert.equal(await progress(host),8);
 await changeRows(host,[deny('cue')]);
 const next=await session.read(),initial=await host.readDatabase();
 await assert.rejects(session.execute('记拍',next.version,'denied'),{code:'COMMAND_SOURCE'});
 const report=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.equal(report.code,'COMMAND_SOURCE');
 assert.doesNotMatch(JSON.stringify(report),/记拍|拍数|cue|剧场时刻|progress_current/);
 assert.deepEqual(await host.readDatabase(),initial);
});

test('a command operand projects both a custom calendar and the evolving balance at each skipped boundary',async()=>{
 const f=await calendarFixture(),{host,session,program,advance,balances}=f;
 program.macros.push({name:'本次应付',mode:'effective',base:'演资',steps:[{op:'add',macro:'潮次'}]});
 program.commands.push(fromMacro('依潮发放','本次应付','salary'));
 program.triggers[0].onPulse='依潮发放';
 await session.save(program,(await session.read()).version);
 await turn(f);
 // The three boundaries add 0+1, 1+2, then 4+3. The fourth is exclusive.
 const paid=await advance(120);
 assert.match(paid,/累计 11/);
 assert.deepEqual(await balances(),[1,0,11,0]);
 assert.equal(host.recordMacros.report().pulseApplied,3);
 const awake=f.create();
 assert.equal(await turn(f,'normal',awake),paid);
 await advance(126,[],awake);
 assert.deepEqual(await balances(awake),[0,0,11,1]);
});

test('paired macros share one live threshold across nested queries, private trials, entry dice and gated text',async()=>{
 const f=await performanceFixture(),{host,session,row,deny,restore}=f,api=host.recordMacros;
 const macros=[...f.program.macros,config.macros[1],
  {name:'内部上限',mode:'effective',base:'散场铃',steps:[{op:'multiply',value:'2'}]}];
 const limit={id:'limit',name:'门槛',when:{any:[{macro:'材料',compare:'lte',valueMacro:'内部上限'}]}};
 const rules=[depends('show','limit'),limit];
 const data={macros,rules,commands:[command],triggers:[{...showTriggers[0],onPass:command.name},showTriggers[1]],
  templates:[...showRolls,{name:'已收',enabled:true,ruleRef:'show',template:'已收 {{次数}}'}]};
 await session.save(data,(await session.read()).version);
 const before=await host.readDatabase(),draft=structuredClone(rules);
 draft[1].when.any[0].valueMacro='材料';
 assert.equal(await session.testCondition(rules[0],macros,draft),true);
 assert.equal(await session.testCondition(rules[0],macros,rules),false);
 assert.doesNotMatch(await session.preview(data),/已收/);
 const [values,decisions]=await Promise.all([api.readValues(['材料']),api.evaluateRules(['show','limit'])]);
 assert.deepEqual(values,new Map([['材料',1]]));
 assert.deepEqual(decisions,new Map([['show',false],['limit',false]]));
 const stats=safeDataInspection({recordMacros:api.report()}).recordMacros;
 assert.deepEqual([stats.fields,stats.batches,stats.effectiveReads,stats.ruleChecks,stats.macroComparisons],[2,1,1,2,1]);
 assert.doesNotMatch(JSON.stringify(stats),/内部上限|材料|散场铃|门槛|bell|stock|progress_current/);
 assert.deepEqual(await host.readDatabase(),before);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[row('bell',1)]);nextRound(f,1);
 const paid=await turn(f);
 assert.match(paid,/^<WorldContext>\n开幕 [1-6]\n\n已收 1\n<\/WorldContext>$/);
 assert.equal(await turn(f,'normal',f.create()),paid);
 await changeRows(host,[deny('bell')]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.equal((await api.evaluateRules(['show'])).get('show'),null);
 assert.equal(api.report().comparisonUnknown,1);
 nextRound(f,2);
 assert.equal(await turn(f),undefined);
 assert.equal(api.report().unknown,2);
 await changeRows(host,[restore('bell'),row('bell',0)]);nextRound(f,3);
 assert.match(await turn(f),/撤景 [1-6]/);
 assert.equal(await progress(host),1);
});

test('paired macros in a direct trigger use pre-write facts, then refresh the right-hand template gate',async()=>{
 const f=await performanceFixture(),{host,session,deny,values}=f;
 const pair={macro:'材料',valueMacro:'散场铃'};
 const data={macros:f.program.macros,commands:[{...command,recordId:'bell'}],
  rules:[{id:'ready',name:'就绪',when:{all:[{...pair,compare:'eq'}]}}],
  triggers:[{...pair,name:'开幕',mode:'condition',compare:'gt',enabled:true,dice:'d6',onPass:command.name}],
  templates:[showRolls[0],{name:'状态',ruleRef:'ready',enabled:true,template:'已齐 {{材料}}'}]};
 await session.save(data,(await session.read()).version);
 assert.doesNotMatch(await session.preview(data),/已齐/);
 const first=await turn(f);
 assert.match(first,/开幕 [1-6]\n\n已齐 1/);
 assert.equal(await turn(f,'normal',f.create()),first);
 assert.equal((await host.readDatabase()).state.tables[table].bell.values[field],1);
 await changeRows(host,[deny('bell')]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 assert.equal(host.recordMacros.report().rolls,0);
 assert.deepEqual(await values(),[0,1,0]);
});

test('paired membership macros compare boolean answers and hide a settled die when only the second grant changes',async()=>{
 const f=await performanceFixture(),{host,session}=f,editor=host.objectTypes.open();
 const types=[{id:'场次',label:'场次',parents:[],capabilities:['可开演']}];
 const assign=async ids=>editor.save({types,assignments:ids.map(recordId=>({table,recordId,types:['场次']}))},(await editor.read()).version);
 await assign(['stock']);
 const macros=['stock','bell'].map((recordId,i)=>({...binding,recordId,name:i?'乙':'甲',mode:'membership',requires:{capabilities:['可开演']}}));
 const data={macros,commands:[],templates:[showRolls[0]],
  triggers:[{name:'开幕',mode:'enter',enabled:true,dice:'d6',macro:'甲',compare:'ne',valueMacro:'乙'}]};
 await session.save(data,(await session.read()).version);
 const text=await turn(f);
 assert.match(text,/开幕 [1-6]/);
 assert.equal(await turn(f,'normal',f.create()),text);
 await assign(['stock','bell']);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
});

test('paired state gates react to a changing right-hand limit and hold the stage while it is hidden',async()=>{
 const f=await performanceFixture(),{host,program,session,row,deny,restore,values}=f;
 const gate=compare=>({all:[{macro:'材料',compare,valueMacro:'散场铃'}]});
 program.rules.find(r=>r.id==='有料').when=gate('lte');
 program.rules.find(r=>r.id==='响铃').when=gate('gt');
 delete program.triggers[0].onEnter;
 await session.save(program,(await session.read()).version);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[row('bell',1)]);nextRound(f,1);
 const open=await turn(f);
 assert.match(open,/节目单 · 余料 1/);
 await changeRows(host,[deny('bell'),row('bell',0)]);nextRound(f,2);
 assert.equal(await turn(f),open);
 assert.equal(host.recordMacros.report().stateUnknown,1);
 assert.deepEqual(await values(),[1,1,0]);
 await changeRows(host,[restore('bell')]);nextRound(f,3);
 assert.equal(await turn(f),undefined);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.deepEqual(await values(),[0,1,1]);
});

test('paired macro gates in a modifier feed change events and cannot write back to their right-hand source',async()=>{
 const f=await performanceFixture(),{host,session,row,deny,restore}=f;
 const when={macro:'材料',compare:'lte',valueMacro:'散场铃'};
 const data={macros:[...f.program.macros,{name:'实得',mode:'effective',base:'材料',steps:[{op:'add',value:'4',when}]}],
  commands:[command],triggers:[{name:'变化',mode:'change',enabled:true,macro:'实得',onPass:command.name}],
  templates:[{name:'金额',enabled:true,template:'合计 {{实得}}'}]};
 assert.throws(()=>checkProgram({...data,commands:[{...command,recordId:'bell'}]}),{code:'MACRO_EVENT_CONFLICT'});
 await session.save(data,(await session.read()).version);
 assert.deepEqual(await session.testValue('实得'),{value:1});
 await turn(f);
 await changeRows(host,[row('bell',1)]);nextRound(f,1);
 assert.equal(await turn(f),'<WorldContext>\n合计 5\n</WorldContext>');
 assert.equal(await progress(host),1);
 await changeRows(host,[deny('bell')]);nextRound(f,2);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[restore('bell'),row('bell',0)]);nextRound(f,3);
 assert.equal(await turn(f),'<WorldContext>\n合计 1\n</WorldContext>');
 assert.equal(await progress(host),1);
});

test('paired text macros gate a template against a calendar label independently of an automatic trigger',async()=>{
 const f=await calendarFixture(),{host,session,program,advance}=f;
 await f.write({name:'涨潮'});
 const pair={macro:'班次',compare:'eq',valueMacro:'潮名'};
 const data={calendarFields:program.calendarFields,macros:[...program.macros,{...binding,field:'name',name:'班次',mode:'value'}],
  rules:[{id:'open',name:'当班',when:{all:[pair]}}],commands:[],
  templates:[{name:'开闸',enabled:true,ruleRef:'open',template:'开闸 {{拍数}}'}]};
 const saved=await session.save(data,(await session.read()).version);
 assert.equal(await session.preview(data),'开闸 0');
 const before=await host.readGlobalPreferences();
 const invalid=structuredClone(data);
 invalid.rules[0].when.all[0].valueMacro='拍数';
 await assert.rejects(session.save(invalid,saved.version),{code:'MACRO_COMPARE'});
 assert.deepEqual(await host.readGlobalPreferences(),before);
 assert.equal(await turn(f),'<WorldContext>\n开闸 0\n</WorldContext>');
 assert.equal(await advance(106),undefined);
 assert.equal(await advance(120),'<WorldContext>\n开闸 10\n</WorldContext>');
});

const liveCheck={name:'检票',mode:'turn',enabled:true,dice:'d2',test:'lte',targetMacro:'散场铃',onPass:'巡查'};
const checkedTicket={name:'票根',enabled:true,template:'验票 {{检票.合计}} · {{检票.结果}}'};

test('a live die target honors zero, records each branch once and hides a changed threshold on cold retry',async()=>{
 const f=await performanceFixture(),{host,session,row}=f;
 const data={macros:f.program.macros,commands:[command,{...command,name:'补票',value:'2'}],
  triggers:[{...liveCheck,onFail:'补票'}],templates:[checkedTicket]};
 await session.save(data,(await session.read()).version);
 const before=await host.readDatabase();
 assert.match(await session.preview(data),/未投骰/);
 assert.deepEqual(await host.recordMacros.readValues(['散场铃']),new Map([['散场铃',0]]));
 assert.deepEqual(await host.readDatabase(),before);
 const first=await turn(f);
 assert.match(first,/^<WorldContext>\n验票 [12] · 失败\n<\/WorldContext>$/);
 assert.equal(await progress(host),2);
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([safe.targetReads,safe.targetUnknown,safe.rolls,safe.commands],[1,0,1,1]);
 assert.doesNotMatch(JSON.stringify(safe),/散场铃|巡查|检票|补票|bell|progress_current/);
 const awake=f.create();
 assert.equal(await turn(f,'normal',awake),first);
 await changeRows(awake,[row('bell',2)]);
 const edited=await awake.readDatabase();
 for(const type of ['normal','regenerate','swipe','continue']){
  assert.equal(await turn(f,type,awake),undefined);
  assert.equal(awake.recordMacros.report().replayed,1);
 }
 assert.deepEqual(await awake.readDatabase(),edited);
 nextRound(f,1);
 assert.match(await turn(f,'normal',awake),/^<WorldContext>\n验票 [12] · 成功\n<\/WorldContext>$/);
 assert.equal(await progress(awake),3);
});

test('fractional and unreadable formula targets do not spend an entry or authorize an old result',async()=>{
 const f=await performanceFixture(),{host,session,row,deny,restore}=f;
 const target={name:'内部门槛',mode:'effective',base:'材料',steps:[{op:'divide',value:'2'}]};
 const data={macros:[...f.program.macros,target],commands:[command],
  triggers:[{...liveCheck,mode:'enter',macro:'散场铃',compare:'eq',value:'0',targetMacro:target.name}],
  templates:[checkedTicket]};
 await session.save(data,(await session.read()).version);
 const before=await host.readDatabase();
 assert.deepEqual(await session.testValue(target.name),{value:0.5});
 assert.deepEqual(await host.recordMacros.readValues([target.name]),new Map([[target.name,0.5]]));
 assert.deepEqual(await host.readDatabase(),before);
 async function unresolved(){
  assert.equal(await turn(f),undefined);
  const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
  assert.deepEqual([safe.targetReads,safe.targetUnknown,safe.unknown,safe.rolls,safe.commands],[1,1,1,0,0]);
 }
 await unresolved();
 await changeRows(host,[deny('stock')]);nextRound(f,1);
 await unresolved();
 await changeRows(host,[restore('stock'),row('stock',4)]);nextRound(f,2);
 const first=await turn(f);
 assert.match(first,/验票 [12] · 成功/);
 assert.equal(await turn(f,'normal',f.create()),first);
 await changeRows(host,[deny('stock')]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 nextRound(f,3);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[restore('stock')]);
 target.steps[0].value='1';
 await session.save(data,(await session.read()).version);
 nextRound(f,4);
 assert.equal(await turn(f),undefined);
 assert.equal(await progress(host),1);
});

test('a die target keeps independent evidence for upstream gate edits and never reopens a settled entry',async()=>{
 const f=await performanceFixture(),{session,host,row}=f;
 const target={name:'门槛',mode:'effective',base:'材料',steps:[{op:'add',value:'1'}]};
 const gate={name:'铃声',mode:'effective',base:'散场铃',steps:[{op:'multiply',value:'2'}]};
 const ticket={...liveCheck,mode:'enter',ruleRef:'检票中',targetMacro:target.name};
 const data={macros:[...f.program.macros,target,gate],commands:[command],
  rules:[depends('检票中','未响铃'),{id:'未响铃',name:'未响铃',when:{all:[{macro:gate.name,compare:'eq',value:'0'}]}}],
  triggers:[ticket,{name:'旁观',mode:'turn',enabled:true,dice:'d6'}],
  templates:[checkedTicket,{name:'旁观结果',enabled:true,template:'旁观 {{旁观.合计}}'}]};
 const save=async()=>session.save(data,(await session.read()).version);
 await save();
 const first=await turn(f);
 assert.match(first,/验票 [12] · 成功\n\n旁观 [1-6]/);
 const other=first.replace(/验票 [12] · 成功\n\n/,'');
 // The new source has the same value but did not authorize this die.
 const bell=data.macros.find(m=>m.name==='散场铃');
 bell.recordId='stage';
 await save();
 assert.equal(await turn(f,'normal',f.create()),other);
 bell.recordId='bell';
 target.steps[0].value='9';
 await save();
 assert.equal(await turn(f,'normal',f.create()),other);
 nextRound(f,1);
 assert.doesNotMatch(await turn(f),/验票/);
 ticket.targetMacro='散场铃';
 await save();
 nextRound(f,2);
 assert.doesNotMatch(await turn(f),/验票/);
 await changeRows(host,[row('bell',1)]);nextRound(f,3);
 assert.doesNotMatch(await turn(f),/验票/);
 await changeRows(host,[row('bell',0)]);nextRound(f,4);
 assert.match(await turn(f),/验票 [12] · 失败/);
 assert.equal(await progress(host),1);
});

test('a calendar target rechecks the roll but never becomes the observed change event',async()=>{
 const f=await calendarFixture(),{session,program,host,advance,row}=f;
 const data={macros:program.macros,calendarFields:program.calendarFields,commands:[command],
  triggers:[{...liveCheck,mode:'change',macro:'散场铃',targetMacro:'拍数'}],templates:[checkedTicket]};
 await session.save(data,(await session.read()).version);
 assert.equal(await turn(f),undefined);
 assert.equal(await advance(102),undefined);
 const sent=await advance(104,[row('bell',1)]);
 assert.match(sent,/验票 [12] · 成功/);
 assert.equal(await turn(f,'normal',f.create()),sent);
 await changeRows(host,[row('cue',106)]);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.equal(await advance(108),undefined);
 assert.equal(await progress(host),1);
});

test('a text field or unresolved die target cannot replace a saved program',async()=>{
 const f=await fixture(),{host,session,first}=f;
 const {version}=await session.save(autoConfig,first.version);
 const data={macros:[{...binding,field:'name',mode:'value',name:'私下称呼'}],commands:[command],
  triggers:[{...liveCheck,targetMacro:'私下称呼'}],templates:[checkedTicket]};
 const prefs=await host.readGlobalPreferences(),before=await host.readDatabase();
 await assert.rejects(session.save(data,version),{code:'MACRO_TARGET'});
 const safe=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.equal(safe.code,'MACRO_TARGET');
 assert.doesNotMatch(JSON.stringify(safe),/私下称呼|检票|巡查|夜航|watch/);
 data.triggers[0].targetMacro='未知来源';
 await assert.rejects(session.save(data,version),{code:'TRIGGER_REFERENCE'});
 assert.deepEqual(await host.readGlobalPreferences(),prefs);
 assert.deepEqual(await host.readDatabase(),before);
});

test('configuration editions restore to a private draft, persist only on save and recheck current permissions',async()=>{
 const f=await performanceFixture(),{program,session,host,owner,story,storage,deny}=f;
 const input=structuredClone(program);
 input.macros.push({name:'总计',mode:'effective',base:'材料',steps:[{op:'add',value:'7'}]});
 const initial=await session.save(input,(await session.read()).version);
 const first=initial.editions.at(-1).revision;
 input.macros.at(-1).steps[0].value='30';
 const changed=await session.save(input,initial.version);
 assert.equal((await session.testValue('总计')).value,31);
 const snapshot=await host.readGlobalPreferences();
 assert.ok(!Object.hasOwn(snapshot,'routeHistory'));
 const restore=await session.restoreDraft(first,changed.version);
 assert.equal((await session.testValue('总计',restore.macros)).value,8);
 assert.equal((await host.recordMacros.readValues(['总计'])).get('总计'),31);
 assert.deepEqual(await host.readGlobalPreferences(),snapshot);
 const restored=await session.save(restore,changed.version);
 assert.equal(restored.editions.at(-1).active,true);
 assert.equal(restored.editions.length,changed.editions.length+1);
 assert.equal((await f.create().recordMacros.readValues(['总计'])).get('总计'),8);
 assert.ok(story&&owner);
 const all=await storage.get('tisya-matrix-global-preferences');
 const history=Object.values(all.routeHistory)[0];
 assert.equal(Object.keys(history.programs).length,2);
 assert.doesNotMatch(JSON.stringify(history),/轮班。|夜航/);
 await assert.rejects(session.restoreDraft(-1,restored.version),{code:'MACRO_HISTORY'});
 assert.equal(safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros.code,'MACRO_HISTORY');
 await changeRows(host,[deny('stock')]);
 await assert.rejects(session.restoreDraft(first,restored.version),{code:'MACRO_STALE'});
 assert.equal((await host.recordMacros.readValues(['总计'])).get('总计'),null);
});

test('a skipped interval sees the same effective result after restore, cold retry and a later formula edit',async()=>{
 const f=await timedPerformance({budget:'60'}),{program,session,advance,balances,host}=f;
 const score={name:'实得',mode:'effective',base:'演资',steps:[{op:'add',value:'1'},{op:'multiply',value:'2'}]};
 program.macros.push(score);
 program.rules.push({id:'payable',name:'可领取',when:{all:[{macro:'实得',compare:'lt',value:'9'}]}});
 Object.assign(program.triggers[0],{pulseRef:'payable',pulseDice:'d6',pulseTarget:'1',pulseTest:'gte'});
 program.templates.push({enabled:true,name:'结果',template:'实得 {{实得}}'});
 const saved=await session.save(program,(await session.read()).version);
 await turn(f);
 const paid=await advance(112);
 assert.match(paid,/累计 4\n\n实得 10/);
 const stats=safeDataInspection({recordMacros:host.recordMacros.report()}).recordMacros;
 assert.deepEqual([stats.pulseChecks,stats.pulseRolls,stats.pulseApplied,stats.pulseSkipped],[4,2,2,2]);
 assert.doesNotMatch(JSON.stringify(stats),/payable|可领取|演资|实得|发放演资/);
 assert.equal(await turn(f,'normal',f.create()),paid);
 const editor=host.recordMacros.open();
 score.steps[1].value='1';
 await editor.save(program,(await editor.read()).version);
 await advance(115);
 assert.equal((await balances())[2],4);
 assert.equal(host.recordMacros.report().timeRebased,1);
 await advance(118);
 assert.equal((await balances())[2],6);
 const live=await editor.read(),original=await editor.restoreDraft(saved.editions.at(-1).revision,live.version);
 await editor.save(original,live.version);
 await advance(124);
 assert.equal((await balances())[2],6);
 assert.equal((await host.recordMacros.readValues(['实得'])).get('实得'),14);
});

test('an unanchored program stays usable locally, never invents a fork point, and can be anchored explicitly',async()=>{
 const {host,session,first,storage,create}=await fixture();
 await session.save(config,first.version);
 const id=(await host.readGlobalPreferences()).contextKey;
 const saved=await storage.get(id);
 delete saved.routeHistory;
 await storage.set(id,saved);
 const editor=create().recordMacros.open(),view=await editor.read();
 assert.equal(view.canAnchor,true);assert.deepEqual(view.editions,[]);
 assert.deepEqual(view.config,config);
 const anchored=await editor.save(view.config,view.version);
 assert.equal(anchored.editions.length,1);assert.equal(anchored.canAnchor,false);
 const again=await editor.save(anchored.config,anchored.version);
 assert.deepEqual(again.editions,anchored.editions);
 const tampered=await storage.get(id);
 Object.values(tampered.state.tables[ROUTES])[0].values.program.commands[0].value='99';
 await storage.set(id,tampered);
 await assert.rejects(create().recordMacros.readValues(['次数']),{code:'MACRO_HISTORY'});
});

test('switching between a fixed and a macro target never grants a second entry',async()=>{
 const f=await performanceFixture(),{session,host,row}=f;
 const {targetMacro,...base}=liveCheck;
 const ticket={...base,mode:'enter',macro:'散场铃',compare:'eq',value:'0',target:'2'};
 const data={macros:f.program.macros,commands:[command],triggers:[ticket],templates:[checkedTicket]};
 const save=async()=>session.save(data,(await session.read()).version);
 await save();
 assert.match(await turn(f),/验票 [12] · 成功/);
 delete ticket.target;ticket.targetMacro=targetMacro;
 await save();
 assert.equal(await turn(f,'normal',f.create()),undefined);
 nextRound(f,1);
 assert.equal(await turn(f),undefined);
 delete ticket.targetMacro;ticket.target='2';
 await save();
 nextRound(f,2);
 assert.equal(await turn(f,'normal',f.create()),undefined);
 assert.equal(await progress(host),1);
 await changeRows(host,[row('bell',1)]);nextRound(f,3);
 assert.equal(await turn(f),undefined);
 await changeRows(host,[row('bell',0)]);nextRound(f,4);
 assert.match(await turn(f),/验票 [12] · 成功/);
 assert.equal(await progress(host),2);
});

test('an observation change still rolls once if the target source switches in the same edit',async()=>{
 const f=await performanceFixture(),{session,host,row}=f;
 const ticket={...liveCheck,mode:'change',macro:'散场铃',targetMacro:'材料'};
 const data={macros:f.program.macros,commands:[command],triggers:[ticket],templates:[checkedTicket]};
 const save=async()=>session.save(data,(await session.read()).version);
 await save();
 assert.equal(await turn(f),undefined);
 const swap=async n=>{
  await save();
  await changeRows(host,[row('bell',n)]);nextRound(f,n);
  const text=await turn(f,'normal',f.create());
  assert.match(text,/验票 [12] · 成功/);
  assert.equal(await turn(f,'normal',f.create()),text);
  assert.equal(await progress(host),n);
 };
 ticket.target='2';delete ticket.targetMacro;
 await swap(1);
 ticket.targetMacro='材料';delete ticket.target;
 await changeRows(host,[row('stock',2)]);
 await swap(2);
});

test('a repeated host callback without macro output rechecks the original inputs and does not duplicate delivery',async()=>{
 const {host,ctx,payload}=await fixture();
 await host.before('normal');
 const actual=payload(),previous=actual.messages;
 await host.payloadReady(actual);
 const delivered=structuredClone(actual.messages);
 previous.push({role:'user',content:'STALE_EXTERNAL_ALIAS'});
 await host.payloadReady(actual);
 assert.deepEqual(actual.messages,delivered);
 assert.deepEqual(host.contextPreview().messages,delivered);
 assert.equal(host.historyPerformanceReport().deliveryReuses,1);
 const copy=structuredClone(actual);
 await assert.rejects(host.payloadReady(copy),{code:'PROMPT_MATCH'});
 actual.messages[0].content='changed after delivery';
 await assert.rejects(host.payloadReady(actual),{code:'PROMPT_MATCH'});
 actual.messages=delivered;ctx.chatId='second-chat';
 await assert.rejects(host.payloadReady(actual),{code:'PREPARATION_STALE'});
 assert.equal(host.historyPerformanceReport().deliveryReuses,1);
 await host.event('GENERATION_STOPPED');
});

const tagLine='渡口的灯亮了。';
const sentTags=p=>p.messages.filter(m=>typeof m.content==='string'&&m.content.includes(tagLine));
async function opportunityFixture({tag=true,minimum=0,roll=.3,transport=null}={}){
 let draws=0;
 const f=await gateFixture(null,()=>{draws++;return roll;},transport);
 const db=await f.host.readDatabase(),world=db.state.runtime.scope.world_ref??'pier';
 const pack=buildWorldTagPack({id:'crossing',name:'渡口',description:tagLine});
 pack.tags[0].trigger.condition_ref='gate';
 await changeRows(f.host,[
  {tableId:'T_SYS_SOURCE_ROUTES',recordId:'gate',values:{condition_chance:80,condition_limit:1}},
  {tableId:'M_CONDITIONS',recordId:'normal',values:{comparator:'eq',rhs_number:minimum}},
  ...(tag?[{tableId:'T_STATIC_WORLDS',recordId:world,values:{name:'渡口',tag_pack_json:JSON.stringify(pack),tag_pack_status:'enabled'}}]:[])
 ]);
 const opportunity=async()=>{
  const {state,revision}=await f.host.readDatabase();
  const receipts=Object.values(state.runtime.receipts).filter(r=>r.result?.source?.kind==='worldbook-condition');
  return {revision,draws,receipts:receipts.length};
 };
 const lore=async(previewOnly=false)=>{
  const engine=f.conditions(),gate=createWorldbookConditionGate({getContext:()=>f.ctx,engine});
  const {revision,provider}=(await engine.describeConditionRules()).find(r=>r.id==='gate');
  const scan=async(preview=false)=>{
   const condition={mode:'external',provider,ruleRef:'gate',ruleVersion:revision};
   const entry={world:'渡口',uid:21,content:'末班船已靠岸。',extensions:{tisyaWorldbook:{condition}}};
   const data={globalLore:[entry],characterLore:[],chatLore:[],personaLore:[]};
   await gate.entriesLoaded(data,{preview});
   if(preview)return assert.equal(data.globalLore.length,0);
   assert.equal(data.globalLore.length,1);
   await gate.scanDone({activated:{entries:new Map([[21,data.globalLore[0]]])}});
   await gate.assertReady();
   return data.globalLore[0].content;
  };
  if(previewOnly)return scan(true);
  const coordinator=f.host.contextJobs();
  assert.equal(typeof coordinator.join,'function');
  gate.begin('normal',{},coordinator);
  try{
   const shared=f.host.dispatchReport().context.shared;
   const [first,second]=await Promise.all([scan(),scan()]);
   assert.equal(first,second);
   assert.ok(f.host.dispatchReport().context.shared>shared);
   return await scan();
  }finally{gate.end();}
 };
 return {...f,opportunity,lore,tagId:pack.tags[0].id,world};
}

test('context gate unselected tag packs stay editable without leaking through world materials or macros',async()=>{
 const f=await opportunityFixture({roll:.9}),table='T_STATIC_WORLDS';
 const db=await f.host.readDatabase(),source=createRecordSource(db);
 const definition=db.state.tables[table][f.world].values.tag_pack_json;
 assert.ok(definition.includes(tagLine));
 assert.equal(source.cell(table,f.world,'name').value,'渡口');
 assert.equal(source.cell(table,f.world,'tag_pack_json'),null);
 await f.host.before('normal');
 const pending=f.payload();await f.host.payloadReady(pending);
 assert.equal(sentTags(pending).length,0);
 assert.doesNotMatch(JSON.stringify(pending.messages),/custom\.world\.crossing\.rules/);
 assert.deepEqual(await f.opportunity(),{revision:db.revision+1,draws:1,receipts:1});
 await f.host.event('GENERATION_STOPPED');
 assert.equal((await f.host.readDatabase()).state.tables[table][f.world].values.tag_pack_json,definition);
});

test('context gate preview spends no opportunity and a single tag receipt authorizes the first delivery',async()=>{
 const f=await opportunityFixture(),before=await f.opportunity();
 const projected=await evaluateTagConditions({state:(await f.host.readDatabase()).state,service:f.conditions(),dryRun:true});
 assert.equal(projected[f.tagId],'not_matched');
 await f.host.sync({preview:true});
 assert.equal(sentTags(f.payload()).length,0);
 await f.host.sync();
 assert.deepEqual(await f.opportunity(),before);
 await f.host.before('normal');
 const pending=f.payload();await f.host.payloadReady(pending);
 assert.equal(sentTags(pending).length,1);
 assert.match(sentTags(pending)[0].content,/\[TAG\.SYSTEM\]/);
 await f.host.payloadReady(pending);assert.equal(sentTags(pending).length,1);
 const second=f.payload();await f.host.payloadReady(second);assert.equal(sentTags(second).length,1);
 const expected={revision:before.revision+1,draws:1,receipts:1};
 assert.deepEqual(await f.opportunity(),expected);
 await f.host.event('GENERATION_STOPPED');
 const awake=f.create();await awake.before('normal');
 const replay=f.payload();await awake.payloadReady(replay);
 assert.equal(sentTags(replay).length,1);assert.deepEqual(await f.opportunity(),expected);
 await awake.event('GENERATION_STOPPED');
});

test('context gate worldbook receipt between preparation and validation belongs to this request only',async()=>{
 const f=await opportunityFixture({tag:false}),before=await f.opportunity();
 await f.host.before('normal');
 await f.lore();
 const pending=f.payload();await f.host.payloadReady(pending);
 assert.deepEqual(f.host.contextPreview().messages,pending.messages);
 assert.deepEqual(await f.opportunity(),{revision:before.revision+1,draws:1,receipts:1});
 await f.host.event('GENERATION_STOPPED');
});

test('context gate preview and fetch share one turn of form macros, EJS results, tags and worldbook rules',async t=>{
 const {requests,target,transport}=captureRequests(t);
 const f=await opportunityFixture({transport,minimum:1});
 const program={...autoConfig,rules:[showRule(1)],templates:[autoConfig.templates[0],
  {name:'验票',enabled:true,ruleRef:'show',template:'验票 · <%= macro("简报") %> / <%= macro("计量") %>'}]};
 await f.session.save(program,(await f.session.read()).version);
 await f.write({name:'潮汐号'});
 const before=await f.opportunity();
 const preview=await f.session.preview((await f.session.read()).config);
 assert.match(preview,/未投骰/);assert.doesNotMatch(preview,/验票/);
 await f.host.sync({preview:true});await f.lore(true);
 assert.deepEqual(await f.opportunity(),before);
 assert.equal(await progress(f.host),0);
 assert.equal(requests.length,0);

 await f.host.before('normal');
 // As in the host, only the scan's activated lore enters the native payload.
 const lore=await f.lore(),actual=f.payload();
 actual.messages.unshift({role:'system',content:lore});
 await f.host.payloadReady(actual);
 await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(actual)});
 assert.equal(requests.length,1);
 const [sent]=requests,recorded=f.host.contextPreview();
 assert.equal(recorded.dispatch.stage,'tisya-host-fetch');
 assert.deepEqual(recorded.messages,sent.messages);
 const native=sent.messages.filter(m=>m.content.includes('末班船已靠岸。'));
 assert.equal(native.length,1);
 assert.match(native[0].content,/<DreamMaterial\b[^>]*>\s*末班船已靠岸。\s*<\/DreamMaterial>/);
 assert.equal(sentTags(sent).length,1);
 const world=outbound(sent);assert.equal(world.length,1);
 const roll=world[0].content.match(/检定 ([1-6])、([1-6]) \+ 3 = (\d+) · 成功\n\n验票 · 「潮汐号」，1次 \/ 1次/);
 assert.ok(roll);
 const [first,second,total]=roll.slice(1).map(Number);assert.equal(total,first+second+3);
 assert.doesNotMatch(world[0].content,/未投骰|<%=|夜航|仅用于简表/);
 assert.equal(await progress(f.host),1);
 assert.deepEqual(await f.opportunity(),{revision:before.revision+3,draws:2,receipts:2});
 await f.host.event('GENERATION_STOPPED');
});

test('context gate automatic macros settle before evaluating tags and worldbook opportunities',async()=>{
 for(const minimum of [0,1]){
  const f=await opportunityFixture({minimum});
  await f.session.save(autoConfig,(await f.session.read()).version);
  const before=await f.opportunity();
  await f.host.before('normal');
  if(minimum===1)await f.lore();
  const pending=f.payload();await f.host.payloadReady(pending);
  assert.match(outbound(pending)[0].content,/最新进度 1/);
  assert.equal(sentTags(pending).length,minimum);
  assert.equal(await progress(f.host),1);
  assert.deepEqual(await f.opportunity(),{revision:before.revision+1+2*minimum,draws:2*minimum,receipts:2*minimum});
  await f.host.event('GENERATION_STOPPED');
 }
});

test('context gate receipts cannot authorize same-revision replacement, an unrelated write, or a chat change',async()=>{
 for(const kind of ['between','replace','write','chat']){
  const f=await opportunityFixture();
  await f.host.before('normal');
  if(kind==='between'){
   const before=await f.opportunity();
   await f.storage.set(f.story,structuredClone(await f.storage.get(f.story)));
   await assert.rejects(f.lore(),{code:'PREPARATION_STALE'});
   const after=await f.opportunity();
   assert.equal(after.revision,before.revision);
   assert.equal(after.receipts,before.receipts);
  }else await f.lore();
  const pending=f.payload();
  if(kind==='replace')await f.storage.set(f.story,structuredClone(await f.storage.get(f.story)));
  if(kind==='write')await f.write({progress_current:3});
  if(kind==='chat')f.ctx.chatId='other';
  await assert.rejects(f.host.payloadReady(pending),{code:'PREPARATION_STALE'});
  await f.host.event('GENERATION_STOPPED');
 }
});

// The raw book must never be handed to the native scanner, even if the
// same source is mounted both globally and as a story reference.
async function mounted(contents,{macros,extra,transport}={}){
 const f=await fixture(transport,extra);
 if(macros)await f.session.save(macros,f.first.version);
 const name='资料测试',rows=contents.map((content,uid)=>({content,uid,constant:true}));
 let reads=0;
 f.ctx.loadWorldInfo=async book=>{
  assert.equal(book,name);reads++;
  return {entries:Object.fromEntries(rows.map(row=>[row.uid,structuredClone(row)]))};
 };
 const settings=f.host.config.read();settings.story.referenceBooks=[name];
 await f.host.config.save(settings);
 async function scan(host=f.host){
  await host.before('normal');
  const scan={globalLore:rows.map(row=>({...row,world:name})),characterLore:[],chatLore:[],personaLore:[]};
  await host.entriesLoaded(scan);
  assert.deepEqual([...scan.globalLore,...scan.chatLore].map(row=>row.content),
   rows.filter(row=>!row.content.startsWith('@tisya')).map(row=>row.content));
 }
 async function send(host=f.host){
  await scan(host);
  const p=f.payload();await host.payloadReady(p);
  assert.deepEqual(host.contextPreview().messages,p.messages);
  const text=outbound(p);
  assert.equal(text.length,1);
  assert.doesNotMatch(JSON.stringify(p.messages),/@tisya|@item|@define|<%=|未选资料/);
  const stats=host.dispatchReport().worldbookProgram;
  await host.event('GENERATION_STOPPED');
  return {text:text[0].content,stats};
 }
 return {...f,rows,scan,send,reads:()=>reads};
}
const wrow=(header,text)=>'@tisya/1\n'+header+(text===undefined?'':'\n---\n'+text);
const dock=[
 wrow('@entry 码头','入港 <%= pick("见闻") %> / <%= pick("见闻") %>'),
 wrow('@item 见闻 潮\n@weight 3','涨潮'),
 wrow('@item 见闻 雨','大雨')
];
test('worldbook program joins saved macros, native scanning, current fields and single outgoing envelope',async()=>{
 const f=await mounted(['普通原生条目',
  wrow('@define 画像\n@macro 阅历 '+JSON.stringify({...binding,field,mode:'value'})+'\n@rule 年幼 {"macro":"阅历","compare":"lt","value":"12"}'),
  wrow('@entry 幼年\n@when {"ruleRef":"年幼"}','童年 {{阅历}} · {{计量}}'),
  wrow('@entry 少年\n@when {"macro":"阅历","compare":"gte","value":"12"}','少年 <%= macro("次数") %>'),
  wrow('@item 隐藏池 甲','未选资料')
 ],{macros:{...config,templates:[]}});
 await f.write({progress_current:5});
 const a=await f.send();
 assert.equal(a.text,'<WorldContext>\n童年 5 · 5次\n</WorldContext>');
 assert.equal(a.stats.draws,0);assert.equal(f.reads(),2);
 await f.write({progress_current:15});
 const b=await f.send();
 assert.equal(b.text,'<WorldContext>\n少年 15\n</WorldContext>');
 assert.equal(f.reads(),4);
 const settings=f.host.config.read();settings.story.referenceBooks=[];await f.host.config.save(settings);
 assert.equal(await turn(f),undefined);
 assert.equal(f.reads(),4);
});
test('worldbook draw settles once for repeated outlets, including a cold retry, with no raw book in receipt',async()=>{
 const f=await mounted(dock);
 const rev=(await f.host.readDatabase()).revision;
 await f.host.before('normal',{},true);
 assert.equal((await f.host.readDatabase()).revision,rev);
 const a=await f.send();
 assert.match(a.text,/入港 (涨潮|大雨) \/ \1/);
 assert.equal(a.stats.draws,1);assert.equal(a.stats.committed,1);
 const saved=await f.host.readDatabase();
 assert.equal(saved.revision,rev+1);
 const receipt=Object.values(saved.state.runtime.receipts).find(r=>r.result?.bookTurn);
 assert.ok(receipt);assert.doesNotMatch(JSON.stringify(receipt),/涨潮|大雨|入港|见闻|资料测试/);
 const awake=f.create();
 const b=await f.send(awake);
 assert.equal(b.text,a.text);assert.equal(b.stats.replayed,1);assert.equal(b.stats.draws,0);
 assert.equal((await awake.readDatabase()).revision,saved.revision);
});
test('worldbook program sees post-command values and the current dice from the same dispatch',async t=>{
 const {transport,target,requests}=captureRequests(t);
 const f=await mounted([...dock,wrow('@entry 观察\n@when {"macro":"次数","compare":"eq","value":"1"}','同轮 {{次数}} · <%= dice("侦查").total %>')],{macros:autoConfig,transport});
 await f.scan();
 const p=f.payload();
 await Promise.all([f.host.payloadReady(p),f.host.payloadReady(p)]);
 await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
 assert.equal(requests.length,1);
 assert.deepEqual(f.host.contextPreview().messages,requests[0].messages);
 assert.equal(outbound(requests[0]).length,1);
 assert.doesNotMatch(JSON.stringify(requests[0]),/@tisya|@item|<%=/);
 const a={text:outbound(requests[0])[0].content};
 await f.host.event('GENERATION_STOPPED');
 const total=a.text.match(/ = (\d+) · 成功/)[1];
 assert.ok(a.text.includes('同轮 1 · '+total));
 assert.equal((await f.send()).text,a.text);
 assert.equal(await progress(f.host),1);
});
test('worldbook source drift rejects before drawing and invalid definitions precede automatic commands',async()=>{
 const f=await mounted(dock);
 await f.scan();
 const p=f.payload(),copy=structuredClone(p),rev=(await f.host.readDatabase()).revision;
 f.rows[1].content+='已变更';
 await assert.rejects(f.host.payloadReady(p),{code:'REFERENCE_BOOK_STALE'});
 assert.deepEqual(p,copy);await f.host.event('GENERATION_STOPPED');
 assert.equal((await f.host.readDatabase()).revision,rev);
 const bad=await mounted([wrow('@entry 失效','<%= pick("无此池") %>')],{macros:autoConfig});
 await assert.rejects(bad.host.before('normal'),{code:'BOOK_POOL'});
 assert.equal(await progress(bad.host),0);
});

test('worldbook scene can spend one combined EJS opportunity at the current place only',async()=>{
 const scene='T_DYN_SCENE_SPACE',place='T_STATIC_PLACES';
 const f=await mounted([
  wrow('@entry 奇遇\n@macro 地点 {"subject":"scene","table":"T_STATIC_PLACES","field":"name","mode":"value"}\n@when {"macro":"地点","compare":"eq","value":"旧港"}',
   '<% if (chance(100)) { %>{{地点}}传来<%= pick("见闻") %>的消息。<% } %>'),
  ...dock.slice(1)
 ],{extra:[scene,place],macros:config});
 await changeRows(f.host,[
  {tableId:place,recordId:'tower',values:{name:'废塔'}},
  {tableId:place,recordId:'dock',values:{name:'旧港'}},
  {tableId:scene,recordId:'now',values:{name:'寻人',place_ref:'tower'}}
 ]);
 const a=await f.send();
 assert.equal(a.stats.draws,0);assert.doesNotMatch(a.text,/旧港|涨潮|大雨/);
 await changeRows(f.host,[{tableId:scene,recordId:'now',values:{place_ref:'dock'}}]);
 const b=await f.send();
 assert.equal(b.stats.draws,1);assert.match(b.text,/旧港传来(涨潮|大雨)的消息/);
 await changeRows(f.host,[{tableId:scene,recordId:'now',values:{place_ref:'tower'}}]);
 assert.doesNotMatch((await f.send()).text,/旧港|涨潮|大雨/);
});

test('worldbook programs cannot forge a business write or continue with an unsaved draw',async()=>{
 const f=await mounted(dock);
 const {revision,contextKey}=await f.host.readDatabase();
 await assert.rejects(f.host.commitDatabase({contextKey,expectedRevision:revision,operationId:'spoof',
  source:{kind:'worldbook-program'},changes:[{tableId:table,recordId,values:{[field]:10}}]}),{code:'BOOK_ACCESS'});
 assert.equal(await progress(f.host),0);
 await f.scan();
 const real=f.storage.commit;
 f.storage.commit=async()=>{throw Error('unavailable');};
 const p=f.payload(),copy=structuredClone(p);
 try{await assert.rejects(f.host.payloadReady(p));}
 finally{f.storage.commit=real;}
 assert.deepEqual(p,copy);
 await f.host.event('GENERATION_STOPPED');
 assert.equal((await f.host.readDatabase()).revision,revision);
 assert.equal((await f.send()).stats.committed,1);
});

test('worldbook declarations across two selected books settle one state and share the authorized view after a cold restart',async()=>{
 const provider=[
  wrow('@define 核心\n@package harbor.core {"version":"1.0.0"}'+
   '\n@macro 原值 {"table":"T_DYN_TASKS","subject":"record","recordId":"watch","field":"progress_current","mode":"value"}'+
   '\n@calendar 潮钟 {"source":"macro","ref":"原值","parts":[{"label":"进","size":"2"},{"label":"出","size":"3"}]}'+
   '\n@macro 潮名 {"mode":"calendar","field":"潮钟","output":"label"}'+
   '\n@formula 双倍 {"base":"原值","steps":[{"op":"multiply","value":"2"}]}'+
   '\n@form 标牌 {"table":"T_DYN_TASKS","columns":[{"key":"name","expression":"「{x}」"}]}'+
   '\n@type 港区 {"label":"港区","parents":[],"capabilities":["靠泊"]}'+
   '\n@assignment 港 {"table":"T_DYN_TASKS","recordId":"watch","types":["港区"]}'+
   '\n@state 港况 {"initial":"通航","transitions":[{"from":"通航","to":"警戒","when":{"macro":"双倍","compare":"gte","value":"4"}},{"from":"警戒","to":"封港","when":{"macro":"双倍","compare":"gte","value":"4"}}]}')
 ];
 const consumer=[wrow('@define 用法\n@package harbor.events {"version":"1.0.0","dependencies":[{"id":"harbor.core","range":">=1.0.0 <2.0.0"}]}'+
  '\n@macro 港名 {"table":"T_DYN_TASKS","subject":"record","recordId":"watch","mode":"form","format":"标牌"}'+
  '\n@macro 能泊 {"table":"T_DYN_TASKS","subject":"record","recordId":"watch","mode":"membership","requires":{"capabilities":["靠泊"]}}'),
  wrow('@entry 现场\n@when {"macro":"能泊","compare":"eq","value":"是"}','{{港名}} {{潮名}} {{双倍}} {{港况}} <%= pick("码头") %>'),
  wrow('@item 码头 钟','钟'),wrow('@item 码头 鼓','鼓')];
 const f=await fixture(),books={事件:consumer,资料:provider};
 f.ctx.loadWorldInfo=async name=>({entries:Object.fromEntries(books[name].map((content,uid)=>[uid,{uid,content}]))});
 async function select(names){
  const settings=f.host.config.read();
  settings.story.referenceBooks=names;
  await f.host.config.save(settings);
 }
 async function send(host=f.host){
  await host.before('normal');
  const scan={chatLore:[],globalLore:[]};
  await host.entriesLoaded(scan);
  assert.deepEqual(scan.chatLore,[]);
  const p=f.payload();
  await host.payloadReady(p);
  const report=host.dispatchReport().worldbookProgram;
  await host.event('GENERATION_STOPPED');
  return {text:outbound(p)[0]?.content,report};
 }
 await f.write({progress_current:2});
 await select(['事件','资料']);
 const db=await f.host.readDatabase();
 const first=await send();
 assert.match(first.text,/「夜航」 出 4 警戒 [钟鼓]/);
 assert.equal(first.report.transitions,1);assert.equal(first.report.draws,1);
 const saved=await f.host.readDatabase();
 assert.equal(saved.revision,db.revision+1);
 assert.equal(Object.keys(saved.state.runtime.bookHeads).length,2);
 assert.deepEqual(saved.state.tables.X_OBJECT_ROLES,db.state.tables.X_OBJECT_ROLES);
 assert.doesNotMatch(JSON.stringify(saved.state.runtime.receipts),/harbor\.core|警戒|潮钟|双倍|通航|标牌/);
 const replay=await send(f.create());
 assert.equal(replay.text,first.text);assert.equal(replay.report.replayed,1);assert.equal(replay.report.steps,0);
 assert.equal((await f.host.readDatabase()).revision,saved.revision);
 const before=provider[0];
 provider[0]=before.replace('"value":"2"','"value":"3"');
 await assert.rejects(f.host.before('normal'),{code:'BOOK_VERSION_CONTENT'});
 await f.host.event('GENERATION_STOPPED');
 assert.equal((await f.host.readDatabase()).revision,saved.revision);
 provider[0]=provider[0].replace('1.0.0','1.1.0');
 const upgrade=await send();
 assert.ok(upgrade.text.includes('出 6 警戒'));assert.equal(upgrade.text.replace('出 6','出 4'),first.text);
 assert.equal(upgrade.report.upgrades,1);assert.equal(upgrade.report.draws,0);
 provider[0]=before;
 await assert.rejects(f.host.before('normal'),{code:'BOOK_DOWNGRADE'});
 await f.host.event('GENERATION_STOPPED');
 provider[0]=before.replace('1.0.0','1.2.0');
 const parent=await f.storage.get(f.story);
 const prefix=captureMessages(f.ctx);
 nextRound(f,1);
 const second=await send();
 assert.match(second.text,/「夜航」 出 4 封港/);
 const fork=structuredClone(await f.storage.get(f.story));
 assert.notDeepEqual(fork.state.runtime.bookHeads,parent.state.runtime.bookHeads);
 assert.ok(forkHistory(fork,prefix).removed>0);
 assert.deepEqual(fork.state.runtime.bookHeads,parent.state.runtime.bookHeads);
 for(const id of Object.values(fork.state.runtime.bookHeads))
  assert.deepEqual(fork.state.runtime.receipts[id],parent.state.runtime.receipts[id]);
 assert.notDeepEqual((await f.storage.get(f.story)).state.runtime.bookHeads,parent.state.runtime.bookHeads);
 await select(['事件']);
 await assert.rejects(f.host.before('normal'),{code:'WORKSHOP_DEPENDENCY_MISSING'});
 await f.host.event('GENERATION_STOPPED');
 await select([]);
 assert.equal(await turn(f),undefined);
 await select(['事件','资料']);
 assert.match((await send()).text,/封港/);
 assert.equal(await progress(f.host),2);
});

test('worldbook package conflict prevents any automatic change and failed persistence publishes no state',async()=>{
 const f=await mounted([wrow('@define 框架\n@package harbor.core {"version":"1.0.0"}\n@formula 次数 {"base":"次数","steps":[]}')],{macros:autoConfig});
 await assert.rejects(f.host.before('normal'),{code:'BOOK_CONFLICT'});
 assert.equal(await progress(f.host),0);
 const g=await mounted([wrow('@define 状态\n@package pier {"version":"1.0.0"}\n@state 结果 {"initial":"未见","transitions":[{"from":"未见","to":"已见","when":{"macro":"次数","compare":"eq","value":"0"}}]}'),wrow('@entry 观测','{{结果}}')],{macros:config});
 const old=await g.host.readDatabase();
 await g.scan();
 const request=g.payload(),copy=structuredClone(request),real=g.storage.commit;
 g.storage.commit=async()=>{throw Error('write unavailable');};
 try{await assert.rejects(g.host.payloadReady(request));}finally{g.storage.commit=real;}
 assert.deepEqual(request,copy);
 await g.host.event('GENERATION_STOPPED');
 assert.deepEqual((await g.host.readDatabase()).state.runtime.bookHeads,old.state.runtime.bookHeads);
 const after=await g.send();
 assert.match(after.text,/已见/);assert.equal(after.stats.transitions,1);
});

import {builtinCreationBook} from '../engine/creation-book.mjs';

async function lightFixture(transport){
 const f=await fixture(transport),book=builtinCreationBook(),host=f.host;
 const names=['内置灯塔'];
 let reads=0;
 f.ctx.loadWorldInfo=async()=>{reads++;return structuredClone(book);};
 async function select(books=names){
  const s=host.config.read();s.story.referenceBooks=books;
  await host.config.save(s);
 }
 await select();
 const save=(view,hours,id=crypto.randomUUID(),more={})=>host.bookTables.commit({
  contextKey:view.contextKey,stamp:view.stamp,expectedRevision:view.revision,operationId:id,
  changes:[{tableId:'DLC_LIGHTHOUSE',recordId:'lamp',values:{hours},...more}]
 });
 return {...f,book,select,save,loads:()=>reads};
}

test('DLC tables mount from a creation book, persist only in Matrix and send current facts through fetch after reopen',async t=>{
 const {transport,target,requests}=captureRequests(t);
 const f=await lightFixture(transport),api=f.host.bookTables;
 const [first,page]=await Promise.all([api.open(),api.open({limit:20})]);
 assert.equal(f.loads(),1);
 assert.deepEqual(page.rows,[]);assert.equal(page.tableId,'DLC_LIGHTHOUSE');
 assert.equal(first.tables[0].packageId,'harbor.light');
 assert.equal((await f.host.readDatabase()).state.schema.DLC_LIGHTHOUSE,undefined);
 const saved=await f.save(first,4,'first',{create:true});
 assert.equal(saved.revision,first.revision+1);
 assert.equal((await f.save(first,4,'first',{create:true})).replayed,true);
 const cold=f.create();
 const row=await cold.bookTables.read('DLC_LIGHTHOUSE',{recordId:'lamp'});
 assert.deepEqual(row.rows,[{recordId:'lamp',values:{hours:4}}]);
 assert.equal((await cold.bookTables.read('DLC_LIGHTHOUSE',{query:'not found'})).total,0);
 async function request(){
  await cold.before('normal');
  const scan={chatLore:[],globalLore:[],characterLore:[],personaLore:[]};
  await cold.entriesLoaded(scan);assert.equal(scan.chatLore.length,0);
  const p=f.payload();await cold.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(cold.contextPreview().messages,sent.messages);
  assert.doesNotMatch(JSON.stringify(sent),/@field|@table|DLC_LIGHTHOUSE|@tisya\/1/);
  await cold.event('GENERATION_STOPPED');
  return outbound(sent)[0]?.content??'';
 }
 assert.match(await request(),/灯油还能支撑 4 小时/);
 await f.save(await api.open(),0);
 assert.match(await request(),/灯灭了/);
 await f.select([]);
 assert.deepEqual((await cold.bookTables.open()).tables,[]);
 await assert.rejects(api.read('DLC_LIGHTHOUSE'),{code:'BOOK_ACCESS'});
 assert.equal(await request(),'');
 const db=await f.host.readDatabase();
 assert.equal(db.state.schema.DLC_LIGHTHOUSE.prompt_omit,true);
 assert.equal(db.state.tables.DLC_LIGHTHOUSE.lamp.values.hours,0);
 await f.select();
 assert.equal((await api.read('DLC_LIGHTHOUSE')).rows[0].values.hours,0);
});

test('DLC write gate rejects stale native definitions, bypasses, type drift and partial batches without overwriting facts',async()=>{
 const {save,book,host,storage}=await lightFixture(),api=host.bookTables;
 const first=await api.open();
 await assert.rejects(save(first,-1),{code:'RANGE'});
 await assert.rejects(save(first,2,'a',{values:{keeper:'A'}}),{code:'REQUIRED_FIELD'});
 assert.equal((await api.open()).revision,first.revision);
 await assert.rejects(save(first,2,'b',{values:{hours:1,prototype:12}}),{code:'BOOK_SCHEMA'});
 await assert.rejects(save(first,2,'c',{recordId:'__proto__'}),{code:'BOOK_SCHEMA'});
 await assert.rejects(host.commitDatabase({contextKey:first.contextKey,expectedRevision:first.revision,operationId:'bypass',
  schema:[{id:'DLC_LIGHTHOUSE',fields:[]}],changes:[]}),{code:'BOOK_ACCESS'});
 const old=book.entries[0].content;
 book.entries[0].content=old.replace('1.0.0','1.0.1');
 await assert.rejects(save(first,10),{code:'BOOK_STALE'});
 book.entries[0].content=old;
 const actual=storage.commit;
 storage.commit=async()=>false;
 await assert.rejects(save(first,2),{code:'SAVE_CONFLICT'});
 const error=safeDataInspection({dispatch:host.dispatchReport()}).bookTables;
 assert.equal(error.stage,'error');assert.equal(error.code,'SAVE_CONFLICT');
 storage.commit=actual;
 assert.equal((await api.open()).revision,first.revision);
 await save(first,3);
 const fresh=await api.open();
 await assert.rejects(save(fresh,1,'again',{create:true}),{code:'DUPLICATE_ID'});
 await assert.rejects(save(first,9),{code:'SAVE_CONFLICT'});
 book.entries[0].content=old.replace('1.0.0','1.1.0').replace('"expression":"{x}小时"','"unit":"小时"');
 await assert.rejects(api.open(),{code:'BOOK_SCHEMA_CHANGE'});
 book.entries[0].content=old.replace('INTEGER','NUMBER');
 await assert.rejects(api.open(),{code:'BOOK_SCHEMA_CHANGE'});
 book.entries[0].content=old.replace('1.0.0','1.2.0').replace('INTEGER','NUMBER');
 await assert.rejects(api.open(),{code:'BOOK_SCHEMA_CHANGE'});
 book.entries[0].content=old.replace('1.0.0','1.2.0')+'\n@field 颜色 {"table":"DLC_LIGHTHOUSE","key":"color","type":"ENUM","enum":["蓝","白"]}';
 const next=await api.open();
 await assert.rejects(save(next,2,'bad',{values:{color:'绿'}}),{code:'ENUM_VALUE'});
 await save(next,2,'more',{values:{color:'蓝'}});
 assert.deepEqual((await api.read('DLC_LIGHTHOUSE')).rows[0].values,{hours:3,color:'蓝'});
 book.entries[0].content=old;
 await assert.rejects(api.open(),{code:'BOOK_SCHEMA_CHANGE'});
});

test('DLC table data is visible to a chosen macro and a manual command only while its book is active',async()=>{
 const f=await lightFixture(),api=f.host.bookTables;
 await f.save(await api.open(),2);
 const session=f.host.recordMacros.open(),before=await session.read();
 const target={table:'DLC_LIGHTHOUSE',field:'hours',recordId:'lamp'};
 const saved=await session.save({macros:[{...target,subject:'record',name:'油量',mode:'value'}],templates:[],
  commands:[{...target,name:'添油',op:'add',value:'3'}]},before.version);
 await session.execute('添油',saved.version,'refill');
 assert.equal((await api.read(target.table)).rows[0].values.hours,5);
 await f.select([]);
 const after=f.host.recordMacros.open(),disabled=await after.read();
 await assert.rejects(after.execute('添油',disabled.version,'absent'));
 assert.equal((await f.host.readDatabase()).state.tables.DLC_LIGHTHOUSE.lamp.values.hours,5);
});

test('DLC batch deduplicates a cell, rejects different values, and rewinds the first table with its registration',async()=>{
 const f=await lightFixture(),api=f.host.bookTables;
 const prefix=captureMessages(f.ctx);
 nextRound(f,1);
 const view=await api.open();
 const save=value=>api.commit({contextKey:view.contextKey,stamp:view.stamp,expectedRevision:view.revision,operationId:'batch',
  changes:[{hours:2},{hours:value,keeper:'本地'}].map(values=>({tableId:'DLC_LIGHTHOUSE',recordId:'lamp',values}))});
 await assert.rejects(save(3),{code:'BOOK_CONFLICT'});
 const saved=await save('2');
 assert.equal(saved.revision,view.revision+1);
 const source=await f.storage.get(f.story),fork=structuredClone(source);
 assert.equal(source.state.tables.DLC_LIGHTHOUSE.lamp.values.hours,2);
 assert.ok(forkHistory(fork,prefix).removed>0);
 assert.equal(fork.state.schema.DLC_LIGHTHOUSE,undefined);
 assert.equal(fork.state.tables.DLC_LIGHTHOUSE,undefined);
 assert.equal(Object.keys(fork.state.runtime.bookHeads??{}).length,0);
 assert.deepEqual((await f.storage.get(f.story)).state,source.state);
});

test('DLC automation and outbound worldbook observe the same post-write value while a retry spends no extra fuel',async()=>{
 const f=await lightFixture(),api=f.host.bookTables;
 await f.save(await api.open(),2);
 const session=f.host.recordMacros.open(),first=await session.read();
 const target={table:'DLC_LIGHTHOUSE',field:'hours',recordId:'lamp'};
 await session.save({macros:[{...target,subject:'record',name:'灯油',mode:'value'}],
  commands:[{...target,name:'点灯',op:'add',value:'-1'}],
  triggers:[{name:'过夜',mode:'condition',enabled:true,macro:'灯油',compare:'gt',value:'0',onPass:'点灯'}],
  templates:[{name:'计量',template:'余量 {{灯油}}',enabled:true}]},first.version);
 async function send(host){
  await host.before('normal');
  await host.entriesLoaded({chatLore:[],globalLore:[],characterLore:[],personaLore:[]});
  const p=f.payload();await host.payloadReady(p);
  await host.event('GENERATION_STOPPED');
  return outbound(p)[0].content;
 }
 const firstTurn=await send(f.host);
 assert.match(firstTurn,/余量 1/);assert.match(firstTurn,/灯油还能支撑 1 小时/);
 assert.equal(await send(f.create()),firstTurn);
 nextRound(f,1);
 const next=await send(f.host);
 assert.match(next,/余量 0/);assert.match(next,/灯灭了/);
 assert.equal((await api.read(target.table)).rows[0].values.hours,0);
});

test('DLC live query and calculated field lose the old source on unload, including callers already mounted',async()=>{
 const f=await lightFixture(),api=f.host.bookTables;
 await f.save(await api.open(),5);
 const cell={tableId:'DLC_LIGHTHOUSE',recordId:'lamp',field:'hours'};
 const options={current:()=>true,permit:()=>true,bindings:{oil:cell}};
 const queries=f.host.openQueries(options),q=queries.bind('STORY');
 const fields=await f.host.openFields({...options,bindings:{oil:{...cell,select:c=>c.value}},
  rules:[{key:'twice',needs:['oil'],compute:s=>s.oil*2}]});
 assert.equal((await q.read(['oil'])).oil.value,5);
 assert.equal(await fields.read('twice'),10);
 await f.select([]);
 await assert.rejects(q.read(['oil']));
 await assert.rejects(fields.read('twice'),{code:'BOOK_ACCESS'});
 await assert.rejects(f.host.mutate(engine=>engine.set(['DLC_LIGHTHOUSE','lamp','hours',[]],9)),{code:'BOOK_ACCESS'});
 await f.select();
 assert.equal((await q.read(['oil'])).oil.value,5);
 fields.close();queries.close();
});

test('DLC form commit cannot reuse a pending native read after a same-name edit',async()=>{
 const f=await lightFixture(),api=f.host.bookTables,view=await api.open();
 const taken=Promise.withResolvers(),release=Promise.withResolvers();
 const load=f.ctx.loadWorldInfo;
 let stale=true;
 f.ctx.loadWorldInfo=async name=>{
  const source=await load(name);
  if(stale){stale=false;taken.resolve();await release.promise;}
  return source;
 };
 const pending=api.open();
 await taken.promise;
 f.book.entries[0].content=f.book.entries[0].content.replace('1.0.0','1.1.0');
 try{await assert.rejects(f.save(view,4),{code:'BOOK_STALE'});}
 finally{release.resolve();}
 await assert.rejects(pending,{code:'BOOK_STALE'});
 assert.equal((await api.read('DLC_LIGHTHOUSE')).total,0);
});


import {creationBook} from '../engine/creation-book.mjs';
const portSource=[
 `@tisya/1
@define 潮线
@package sample.tideline {"version":"1.0.0","dependencies":[{"id":"tisya.world","range":">=1.0.0 <2.0.0"}]}
@table DLC_FERRY_LIMIT {"label":"停渡水位","fields":["基础名称","基础数值"]}
@macro 停渡线 {"table":"DLC_FERRY_LIMIT","subject":"record","recordId":"line","field":"value","mode":"value"}
@macro 水位 {"table":"T_DYN_GLOBAL_GAUGES","subject":"record","recordId":"tide","field":"value","mode":"value"}
@macro 渡口 {"table":"T_STATIC_PLACES","subject":"record","recordId":"pier","format":"地点速写","mode":"form"}
@macro 传闻 {"table":"T_DYN_RUMORS","subject":"record","recordId":"bell","format":"流言简报","mode":"form"}`,
 `@tisya/1
@entry 开渡
@when {"macro":"水位","compare":"lt","valueMacro":"停渡线"}
---
{{渡口}}。船夫解下缆绳，把最后一块跳板拖上了船。`,
 `@tisya/1
@entry 停渡
@when {"macro":"水位","compare":"gte","valueMacro":"停渡线"}
---
水位已到{{水位}}，渡船停航。候船棚里有人说起一桩旧事。{{传闻}}。`
];
const pierTable='T_STATIC_PLACES',tideTable='T_DYN_GLOBAL_GAUGES',rumorTable='T_DYN_RUMORS',limitTable='DLC_FERRY_LIMIT';
const portTables=[pierTable,tideTable,rumorTable];
const portBook=creationBook(portSource.map(content=>({content}))).book;
const setBooks=async(host,names)=>{
 const s=host.config.read();s.story.referenceBooks=names;await host.config.save(s);
};
const portChange=(view,changes,operationId=crypto.randomUUID())=>({
 contextKey:view.contextKey,stamp:view.stamp,expectedRevision:view.revision,operationId,changes
});

test('native book and DLC share a transaction, the existing atlas and the very next request across cold reopen',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,portTables);
 const {host,ctx}=f;
 await changeRows(host,[
  {tableId:pierTable,recordId:'pier',values:{name:'盐仓渡口',visual_atmosphere:'半截石阶浸在水里'}},
  {tableId:tideTable,recordId:'tide',values:{name:'潮位',value:39,maximum:80}},
  {tableId:rumorTable,recordId:'bell',values:{name:'水下的钟',content:'落潮时能听见第三声',confirmation_status:'未证实',origin_ref:'LOCAL_ONLY'}}
 ]);
 const old=await host.readDatabase();
 ctx.loadWorldInfo=async()=>structuredClone(portBook);
 const opening=await host.bookTables.open();
 assert.deepEqual(opening.tables,[]);
 await setBooks(host,['潮线']);
 const api=host.bookTables;
 const view=await api.open();
 assert.equal(view.revision,old.revision);
 assert.deepEqual(view.tables.filter(t=>t.native).map(t=>t.id).sort(),[...portTables].sort());
 assert.equal((await api.read(tideTable)).rows[0].values.value,39);
 assert.equal((await api.read(rumorTable,{query:'LOCAL_ONLY'})).total,0);
 assert.equal((await api.read(rumorTable)).rows[0].values.origin_ref,undefined);
 const changes=[
  {tableId:limitTable,recordId:'line',values:{name:'停渡线',value:40},create:true},
  {tableId:rumorTable,recordId:'bell',values:{spread_scope:'卖鱼人之间'}},
  {tableId:pierTable,recordId:'pier',values:{smell:'潮湿的麻绳味'}}
 ];
 const first=portChange(view,changes);
 const saved=await api.commit(first);
 assert.equal(saved.revision,view.revision+1);
 assert.equal((await api.commit(first)).replayed,true);
 const db=await host.readDatabase();
 for(const table of portTables)assert.deepEqual(db.state.schema[table],old.state.schema[table]);
 assert.deepEqual(Object.keys(db.state.tables).filter(id=>id.startsWith('DLC_')),[limitTable]);
 assert.equal(db.state.tables[rumorTable].bell.values.origin_ref,'LOCAL_ONLY');
 assert.equal(db.state.tables[rumorTable].bell.values.spread_scope,'卖鱼人之间');
 assert.equal(db.state.tables[pierTable].pier.values.smell,'潮湿的麻绳味');
 const cold=f.create();
 async function send(){
  await cold.before('normal');
  const scan={chatLore:[],globalLore:[],personaLore:[],characterLore:[]};
  await cold.entriesLoaded(scan);assert.equal(scan.chatLore.length,0);
  const p=f.payload();await cold.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,cold.contextPreview().messages);
  const messages=outbound(sent);
  assert.doesNotMatch(JSON.stringify(sent),/LOCAL_ONLY|@form |@package |@table |tisya\.world/);
  assert.equal(cold.dispatchReport().worldbookProgram.nativeForms,3);
  await cold.event('GENERATION_STOPPED');
  assert.equal(messages.length,1);
  return messages[0].content;
 }
 const normal=await send();
 assert.match(normal,/盐仓渡口，半截石阶浸在水里，潮湿的麻绳味/);
 assert.doesNotMatch(normal,/第三声/);
 const stale=await cold.bookTables.open();
 await changeRows(cold,[{tableId:tideTable,recordId:'tide',values:{value:40}}]);
 await assert.rejects(cold.bookTables.commit(portChange(stale,[{tableId:tideTable,recordId:'tide',values:{value:12}}])),{code:'SAVE_CONFLICT'});
 const high=await send();
 assert.match(high,/水位已到40/);
 assert.equal(high.split('落潮时能听见第三声').length,2);
 assert.doesNotMatch(high,/潮湿的麻绳味/);
 const current=await cold.bookTables.open();
 await cold.bookTables.commit(portChange(current,[{tableId:limitTable,recordId:'line',values:{value:41}}]));
 assert.equal(await send(),normal);
 const late=await cold.bookTables.open();
 await setBooks(cold,[]);
 assert.equal((await cold.bookTables.open()).tables.length,0);
 await assert.rejects(cold.bookTables.read(tideTable),{code:'BOOK_ACCESS'});
 await assert.rejects(cold.bookTables.commit(portChange(late,changes)),{code:'BOOK_STALE'});
 assert.equal((await cold.readDatabase()).state.tables[tideTable].tide.values.value,40);
 await setBooks(cold,['潮线']);
 assert.equal((await cold.bookTables.read(limitTable)).rows[0].values.value,41);
});

test('mixed edits reject unauthorized columns and duplicates, and branch rewind preserves the original table',async()=>{
 const f=await fixture(null,portTables),{host}=f;
 f.ctx.loadWorldInfo=async()=>structuredClone(portBook);
 await setBooks(host,['潮线']);
 const api=host.bookTables;
 const prefix=captureMessages(f.ctx);
 nextRound(f,1);
 const base=await api.open(),before=await host.readDatabase();
 const first={tableId:limitTable,recordId:'line',values:{name:'线',value:0},create:true};
 const place={tableId:pierTable,recordId:'bank',values:{name:'长堤'},create:true};
 for(const [bad,code] of [
  [{tableId:rumorTable,recordId:'bell',values:{origin_ref:'private'}},'BOOK_ACCESS'],
  [{tableId:rumorTable,recordId:'bell',values:{confirmation_status:'not-a-choice'}},'ENUM_VALUE'],
  [{...place,values:{name:'短堤'}},'BOOK_CONFLICT']
 ])await assert.rejects(api.commit(portChange(base,[first,place,bad])),{code});
 assert.equal((await host.readDatabase()).revision,before.revision);
 assert.equal((await api.read(pierTable)).total,0);
 await api.commit(portChange(base,[first,place,place]));
 const now=await api.open();
 await assert.rejects(api.commit(portChange(now,[place])),{code:'DUPLICATE_ID'});
 const source=await f.storage.get(f.story),fork=structuredClone(source);
 assert.equal(source.state.tables[pierTable].bank.values.place_id,'bank');
 assert.equal(Object.keys(source.state.runtime.bookHeads).length,6);
 assert.ok(forkHistory(fork,prefix).removed>0);
 assert.deepEqual(fork.state.schema[pierTable],before.state.schema[pierTable]);
 assert.equal(fork.state.tables[pierTable].bank,undefined);
 assert.equal(fork.state.tables[limitTable],undefined);
 assert.equal(Object.keys(fork.state.runtime.bookHeads??{}).length,0);
 assert.deepEqual((await f.storage.get(f.story)).state,source.state);
});

test('a blank chat previews registered columns without claiming a save or writing the previous story',async()=>{
 const f=await fixture(null,portTables);
 const before=await f.storage.get(f.story);
 f.ctx.chatId='blank';f.ctx.chat=[];f.ctx.chatMetadata={integrity:'fresh'};
 f.ctx.loadWorldInfo=async()=>structuredClone(portBook);
 const host=f.create();
 const api=host.bookTables;
 await api.preview('潮线',portBook);
 await setBooks(host,['潮线']);
 const view=await api.open({limit:20});
 assert.equal(view.contextKey,null);
 assert.equal(view.revision,0);
 assert.equal(host.dispatchReport().bookTables.nativeForms,3);
 assert.deepEqual(view.rows,[]);
 await assert.rejects(api.commit(portChange(view,[{tableId:pierTable,recordId:'pier',values:{name:'码头'}}])),{code:'BOOK_STALE'});
 assert.equal(f.ctx.chatMetadata.tisya_engine?.chat_uid,undefined);
 assert.deepEqual(await f.storage.get(f.story),before);
 await setBooks(host,[]);
 assert.equal(host.dispatchReport().bookTables.nativeForms,0);
});

const foundryBook=creationBook([
 {content:`@tisya/1
@define 铸铃街
@package sample.bellfoundry {"version":"1.0.0","dependencies":[{"id":"tisya.workshop","range":">=1.0.0 <2.0.0"}]}
@macro 钟社 {"table":"T_STATIC_ORGANIZATIONS","subject":"record","recordId":"guild","format":"组织概览","mode":"form"}
@macro 炉房 {"table":"T_STATIC_FACILITIES","subject":"record","recordId":"furnace","format":"设施概览","mode":"form"}
@macro 手铃 {"table":"T_STATIC_ITEMS_SKILLS","subject":"record","recordId":"bell","format":"物品技能外观","mode":"form"}`},
 {content:wrow('@entry 钟社见闻','{{钟社}}')},
 {content:wrow('@entry 炉房见闻','{{炉房}}')},
 {content:wrow('@entry 手铃见闻','{{手铃}}')}
]).book;

test('workshop foundations edit original definitions and follow the selected story through delivery and remount',async t=>{
 const org='T_STATIC_ORGANIZATIONS',site='T_STATIC_FACILITIES',asset='T_STATIC_ITEMS_SKILLS',tables=[org,site,asset];
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,[...tables,'M_ACCESS_RULES']);
 const {host,ctx}=f,api=host.bookTables;
 ctx.loadWorldInfo=async()=>structuredClone(foundryBook);
 await changeRows(host,[{tableId:org,recordId:'guild',values:{name:'归潮钟社'}}]);
 await setBooks(host,['铸铃街']);
 const view=await api.open(),before=await host.readDatabase();
 assert.deepEqual(view.tables.filter(x=>x.native).map(x=>x.id).sort(),[...tables].sort());
 const edits=[
  {tableId:org,recordId:'guild',values:{duty:'修复沿岸旧钟'}},
  {tableId:site,recordId:'furnace',values:{name:'熔炉间',base_function:'熔化旧钟片'},create:true},
  {tableId:asset,recordId:'bell',values:{name:'手铃',material:'青铜'},create:true}
 ];
 for(const [tableId,recordId,key] of [[org,'guild','history'],[asset,'bell','usage'],[asset,'bell','identified_full_desc']]){
  assert.ok(!view.tables.find(x=>x.id===tableId).fields.some(x=>x.key===key));
  await assert.rejects(api.commit(portChange(view,[...edits,{tableId,recordId,values:{[key]:'OUT_OF_FORM'}}])),{code:'BOOK_ACCESS'});
 }
 assert.equal((await host.readDatabase()).revision,before.revision);
 assert.equal((await api.read(site)).total,0);
 const change=portChange(view,edits);
 assert.equal((await api.commit(change)).revision,view.revision+1);
 assert.equal((await api.commit(change)).replayed,true);
 const db=await host.readDatabase();
 for(const {tableId,recordId,values} of edits){
  assert.deepEqual(db.state.schema[tableId],before.state.schema[tableId]);
  assert.deepEqual(Object.keys(db.state.tables[tableId]),[recordId]);
  for(const [k,v] of Object.entries(values))assert.equal(db.state.tables[tableId][recordId].values[k],v);
 }
 async function send(current){
  await current.before('normal');
  await current.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await current.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,current.contextPreview().messages);
  const messages=outbound(sent);
  assert.equal(messages.length,1);
  assert.doesNotMatch(messages[0].content,/OUT_OF_FORM|@macro|@package|tisya\.workshop/);
  await current.event('GENERATION_STOPPED');
  return messages[0].content;
 }
 const original=await send(host);
 for(const word of ['归潮钟社','修复沿岸旧钟','熔炉间','熔化旧钟片','手铃','青铜'])assert.equal(original.split(word).length,2);
 await changeRows(host,[{tableId:asset,recordId:'bell',values:{material:'黄铜'}}]);
 assert.equal(await send(host),original.replace('青铜','黄铜'));
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'hide-material',values:{owner_table:asset,owner_row_uuid:'bell',
  owner_field:'material',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.equal((await api.read(asset,{query:'黄铜'})).total,0);
 const redacted=await send(host);
 assert.match(redacted,/手铃/);
 assert.doesNotMatch(redacted,/黄铜|青铜/);
 await setBooks(host,[]);
 assert.equal((await api.open()).tables.length,0);
 assert.equal((await host.readDatabase()).state.tables[asset].bell.values.material,'黄铜');
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'hide-material',remove:true}]);
 await setBooks(host,['铸铃街']);
 assert.equal((await api.read(asset)).rows[0].values.material,'黄铜');
 const prior=await api.open();
 ctx.chatId='other-foundry';ctx.chatMetadata={integrity:'second-foundry'};ctx.chat=[{is_user:true,mes:'看一眼手铃。'}];
 const second=f.create();
 await second.initialize();
 await setBooks(second,['铸铃街']);
 for(const id of tables)assert.equal((await second.bookTables.read(id)).total,0);
 await assert.rejects(second.bookTables.commit(portChange(prior,edits)),{code:'BOOK_STALE'});
 await second.bookTables.commit(portChange(await second.bookTables.open(),[
  {tableId:asset,recordId:'bell',values:{name:'风铃',material:'瓷片'},create:true}
 ]));
 const other=await send(second);
 assert.match(other,/风铃.*瓷片/);
 assert.doesNotMatch(other,/归潮钟社|熔炉间|手铃|青铜|黄铜/);
 assert.equal((await f.storage.get(f.story)).state.tables[asset].bell.values.material,'黄铜');
});

import ferryDimensions from '../examples/ferry-dimensions.worldbook.json' with {type:'json'};

test('one registered tag scores live gauges in a transmitted book without exposing the vector or reusing revoked facts',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,[tideTable,'M_ACCESS_RULES']);
 const {host,ctx}=f;
 ctx.loadWorldInfo=async()=>structuredClone(ferryDimensions);
 const gauge=(recordId,value)=>({tableId:tideTable,recordId,values:{name:recordId,value,maximum:150}});
 await changeRows(host,[gauge('tide',40),gauge('wind',6)]);
 await setBooks(host,['渡口']);
 async function send(){
  await host.before('normal');
  await host.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await host.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,host.contextPreview().messages);
  const text=outbound(sent).map(m=>m.content).join('\n');
  assert.doesNotMatch(text,/ferry\.calm|@dimension|@locate|@tag|合宜|水尺|风表/);
  const stats=host.dispatchReport().worldbookProgram;
  assert.equal(stats.dimensions,2);assert.equal(stats.tags,1);
  assert.equal(stats.measured+stats.unresolved,1);
  await host.event('GENERATION_STOPPED');
  return text;
 }
 assert.match(await send(),/跳板/);
 await changeRows(host,[gauge('wind',9)]);
 assert.match(await send(),/板凳/);
 await changeRows(host,[gauge('wind',8),gauge('tide',34)]);
 assert.match(await send(),/跳板/);
 await changeRows(host,[gauge('tide',30)]);
 assert.match(await send(),/板凳/);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'hide-wind',values:{owner_table:tideTable,
  owner_row_uuid:'wind',owner_field:'value',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.doesNotMatch(await send(),/跳板|板凳/);
});

import umbrella from '../examples/umbrella-directions.worldbook.json' with {type:'json'};

test('one measured tag gates setting, observed gestures, retrieval and aesthetic direction in the actual outbound payload',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,[tideTable,'M_ACCESS_RULES']);
 const {host,ctx}=f;
 ctx.loadWorldInfo=async()=>structuredClone(umbrella);
 const gauge=(recordId,value)=>({tableId:tideTable,recordId,values:{name:recordId,value,maximum:150}});
 await changeRows(host,Object.entries({bridge:10,lane:14,door:22,first:1,second:2,now:4}).map(a=>gauge(...a)));
 await setBooks(host,['一把伞']);
 async function send(){
  await host.before('normal');
  await host.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await host.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,host.contextPreview().messages);
  const text=outbound(sent).map(m=>m.content).join('\n');
  const stats=host.dispatchReport().worldbookProgram;
  assert.deepEqual([stats.guides,stats.comparisons,stats.searches,stats.descriptions],[4,4,2,2]);
  assert.doesNotMatch(text,/rain\.shelter|@guide|@locate|偏伞程度|相近处|变化最大处/);
  assert.doesNotMatch(JSON.stringify(stats),/雨巷|干槐花|偏伞|木夹子|bridge|shelter/);
  await host.event('GENERATION_STOPPED');
  return {text,stats};
 }
 const a=await send();
 assert.equal(a.stats.guided,4);
 for(const word of ['木夹子','偏向了同行人','干槐花','巷口那一幕','从桥头写起','两件外套'])assert.equal(a.text.split(word).length,2);
 await changeRows(host,[gauge('second',4)]);
 const tied=await send();
 assert.doesNotMatch(tied.text,/干槐花/);
 assert.match(tied.text,/木夹子/);
 assert.match(tied.text,/两件外套/);
 await changeRows(host,[gauge('second',2),gauge('door',10)]);
 const b=await send();
 assert.equal(b.stats.guided,0);
 assert.doesNotMatch(b.text,/木夹子|干槐花|两件外套|那一幕/);
 await changeRows(host,[gauge('door',22),{tableId:'M_ACCESS_RULES',recordId:'veil',values:{owner_table:tideTable,
  owner_row_uuid:'door',owner_field:'value',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 const hidden=await send();
 assert.doesNotMatch(hidden.text,/木夹子|干槐花|两件外套|那一幕/);
 assert.equal(hidden.stats.guided,0);
 assert.ok(hidden.stats.unresolved>=1);
});

import candle from '../examples/candle.worldbook.json' with {type:'json'};

test('one tag at the same score keeps two biographies separate in preview, transport, reload and revoked access',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,['M_ACCESS_RULES']);
 const tableId='DLC_CANDLE';
 f.ctx.loadWorldInfo=async()=>structuredClone(candle);
 await setBooks(f.host,['散席以后']);
 const write=async(host,...rows)=>host.bookTables.commit(portChange(await host.bookTables.open(),
  rows.map(([recordId,values,create])=>({tableId,recordId,values,...(create?{create:true}:{})}))));
 await write(f.host,['yan',{before:20,change:60},true],['chuan',{before:80,change:0},true]);
 const host=f.create();
 async function send(yan,chuan){
  await host.before('normal');
  await host.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await host.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,host.contextPreview().messages);
  const text=outbound(sent).map(m=>m.content).join('\n'),stats=host.dispatchReport().worldbookProgram;
  assert.doesNotMatch(text,/DLC_CANDLE|persona\.indulgence|@locate|@guide|成长带来的/);
  for(const [name,expected] of [['阿砚',yan],['小川',chuan]]){
   const lines=text.split('\n').filter(line=>line.includes(name+'｜'));
   assert.equal(lines.length,expected?1:0);
   if(expected)assert.ok(lines[0].includes(expected));
  }
  assert.deepEqual([stats.journeys,stats.journeyChecks,stats.journeyActive,stats.journeyUnknown],[6,2,[yan,chuan].filter(Boolean).length,yan?0:1]);
  assert.doesNotMatch(JSON.stringify(stats),/阿砚|小川|persona\.indulgence|灯芯|灯油/);
  await host.event('GENERATION_STOPPED');
 }
 await send('灯芯','灯油');
 await send('灯芯','灯油');
 await write(host,['yan',{before:80,change:0}],['chuan',{before:20,change:60}]);
 await send('灯油','灯芯');
 await write(host,['chuan',{change:0}]);
 await send('灯油',null);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'veil-candle',values:{owner_table:tableId,
  owner_row_uuid:'yan',owner_field:'change',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 await send(null,null);
 const stored=await host.readDatabase();
 assert.deepEqual(Object.keys(stored.state.tables[tableId].yan.values).sort(),['before','change','row_uuid']);
 assert.doesNotMatch(JSON.stringify(stored.state.tables[tableId]),/persona\.indulgence|灯芯|灯油/);
});

test('warm delivery filters global and story tag preferences before dropping access metadata',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,['M_ACCESS_RULES']);
 const host=f.create({lowMemory:false});
 await host.sync();
 const tableId='T_PREF_SCOPES',recordId='shared',values={name:'共同记忆',enabled:true,
  tag_id:'plot.childhood_sweethearts',owner_type:'user',strength:'必须',scope_type:'global',
  compiled_directive:'GLOBAL_CANARY',confirmation_state:'用户明确',contrib_id:'tisya.preference-editor/1'};
 async function globalPreference(tagState){
  const {contextKey,revision}=await host.readGlobalPreferences();
  await host.commitGlobalPreferences({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),
   changes:[{tableId,recordId,values,states:{tag_id:tagState}}]});
 }
 async function sent(){
  await host.before('normal');
  const p=f.payload();await host.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const actual=requests.at(-1);
  assert.deepEqual(actual.messages,host.contextPreview().messages);
  await host.event('GENERATION_STOPPED');
  const text=actual.messages.map(m=>m.content).join('\n');
  return ['GLOBAL_CANARY','STORY_CANARY','corpus.relationship.bond'].filter(s=>text.includes(s));
 }
 await globalPreference('known');
 assert.deepEqual(await sent(),['GLOBAL_CANARY','corpus.relationship.bond']);
 await globalPreference('unknown');
 const {preassemblyReady,preassemblyHits}=host.historyPerformanceReport();
 await host.event('CHAT_CHANGED');
 for(let i=0;i<180&&host.historyPerformanceReport().preassemblyReady===preassemblyReady;i++)await new Promise(resolve=>setTimeout(resolve,20));
 assert.deepEqual(await sent(),[]);
 assert.equal(host.historyPerformanceReport().preassemblyHits,preassemblyHits+1);
 await globalPreference('known');
 const rule={tableId:'M_ACCESS_RULES',recordId:'hide-tag'};
 await changeRows(host,[{tableId,recordId,values:{...values,tag_id:'幼驯染',scope_type:'story',compiled_directive:'STORY_CANARY'}},
  {...rule,values:{owner_table:tableId,owner_row_uuid:recordId,owner_field:'tag_id',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 assert.deepEqual(await sent(),[]);
 await changeRows(host,[{...rule,remove:true}]);
 assert.deepEqual(await sent(),['STORY_CANARY','corpus.relationship.bond']);
});

import platform from '../examples/platform.worldbook.json' with {type:'json'};

test('a six-vertex object sends only the recorded path, with no implied action, observer, projected label or cached past',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,['M_ACCESS_RULES']);
 f.ctx.loadWorldInfo=async()=>structuredClone(platform);
 await setBooks(f.host,['末班车']);
 const tableId='DLC_PLATFORM',recordId='guest',origin={meet:75,leave:75,tell:85,hide:65,自持:80,纵意:80};
 const history=mid=>JSON.stringify([0,mid,0].map((meet,i)=>({at:i+1,growth:{meet,leave:0,tell:0,hide:0,自持:0,纵意:0}})));
 const save=async(host,values,create=false)=>host.bookTables.commit(portChange(await host.bookTables.open(),[
  {tableId,recordId,values,...(create?{create:true}:{})}
 ]));
 await save(f.host,{origin:JSON.stringify(origin),history:history(20)},true);
 const host=f.create();
 async function send(turn,unknown=false){
  await host.before('normal');
  await host.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await host.payloadReady(p);
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  const request=requests.at(-1);
  assert.deepEqual(request.messages,host.contextPreview().messages);
  const text=outbound(request).map(m=>m.content).join('\n'),stats=host.dispatchReport().worldbookProgram;
  assert.doesNotMatch(text,/DLC_PLATFORM|platform\.torn|进退两难|听筒|站务员|联动-1|推得|@graph|@locate/);
  assert.equal(text.includes('赴约75、抽身75、坦白85、隐瞒65、克制80、放纵80'),!unknown);
  assert.equal(text.includes('赴约折返1次，累计变化40，最近-20'),turn);
  assert.deepEqual([stats.graphs,stats.graphChecks,stats.graphUnknown],[1,1,Number(unknown)]);
  assert.doesNotMatch(JSON.stringify(stats),/赴约|站台|guest|platform\.torn/);
  await host.event('GENERATION_STOPPED');
 }
 await send(true);
 await save(host,{history:history(0)});await send(false);
 await changeRows(host,[{tableId:'M_ACCESS_RULES',recordId:'veil-trip',values:{owner_table:tableId,
  owner_row_uuid:recordId,owner_field:'history',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}}]);
 await send(false,true);
 const stored=await host.readDatabase();
 assert.deepEqual(Object.keys(stored.state.tables[tableId].guest.values).sort(),['history','origin','row_uuid']);
});

test('one model on two objects isolates rows, refreshes a condition and drops hidden parts on the wire',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport,['M_ACCESS_RULES']);
 const tableId='DLC_BEACON';
 const book=creationBook([
  wrow(`@define 灯群
@package sample.beacons {"version":"1.0.0"}
@table DLC_BEACON {"label":"灯群"}
@field 名称 {"table":"DLC_BEACON","key":"name","label":"名称","type":"TEXT"}
@field 强度 {"table":"DLC_BEACON","key":"gain","label":"强度","type":"INTEGER"}
@field 初值 {"table":"DLC_BEACON","key":"origin","label":"初值","type":"LONG_TEXT"}
@field 增量 {"table":"DLC_BEACON","key":"change","label":"增量","type":"LONG_TEXT"}
@model 摘要 {"parts":[{"key":"名称","field":"name","required":true},{"key":"强度","field":"gain","label":"强度"},{"key":"取舍","locate":{"graph":"取舍","base":"origin","growth":"change"}}],"separator":"｜"}
@object 灯台 {"model":"摘要","table":"DLC_BEACON","subject":"record","recordId":"first"}
@object 浮标 {"model":"摘要","table":"DLC_BEACON","subject":"record","recordId":"second","take":["强度","名称"]}
@formula 倍数 {"base":"灯台_强度","steps":[{"op":"multiply","value":"2"}]}`),
  wrow('@entry 明灯','{{灯台}}'),
  wrow('@entry 水面','{{浮标}}'),
  wrow('@entry 增辉\n@when {"macro":"灯台_强度","compare":"gte","value":"4"}','增辉{{倍数}}')
 ].map(content=>({content}))).book;
 f.ctx.loadWorldInfo=async()=>structuredClone(book);
 await setBooks(f.host,['灯群']);
 const write=async(host,...rows)=>host.bookTables.commit(portChange(await host.bookTables.open(),
  rows.map(([recordId,values,create])=>({tableId,recordId,values,...(create?{create:true}:{})}))));
 await write(f.host,
  ['first',{name:'北塔',gain:0,origin:'{"自持":70,"纵意":30}',change:'{"自持":-10,"纵意":10}'},true],
  ['second',{name:'近岸',gain:8,origin:'{"自持":94,"纵意":95}',change:'{"自持":0,"纵意":0}'},true]);
 const host=f.create({lowMemory:false});
 const ask=(...names)=>names.map(name=>({book:'灯群',name}));
 const {readObjects}=host.bookTables;
 const before=await host.readDatabase(),initial=host.dispatchReport().bookTables.reads;
 const query=ask('灯台_强度','浮标_强度','灯台_强度');
 const first=readObjects(query);
 query[0].name='浮标_名称';
 const [one,two]=await Promise.all([first,readObjects([
  ...ask('浮标_强度','灯台','灯台_取舍','浮标_取舍','倍数','未登记'),{book:'未选书',name:'灯台_强度'}
 ])]);
 assert.deepEqual(one,[0,8,0]);
 assert.deepEqual(two,[8,'北塔｜强度0｜0–100｜克制70→60、放纵30→40','0–100｜克制70→60、放纵30→40',null,null,null,null]);
 assert.equal(host.dispatchReport().bookTables.reads,initial+1);
 const after=await host.readDatabase();
 assert.equal(after.revision,before.revision);
 assert.deepEqual(after.state.runtime.receipts,before.state.runtime.receipts);
 assert.equal(requests.length,0);
 await assert.rejects(readObjects([{...ask('灯台_名称')[0],recordId:'second'}]),{code:'BOOK_MODEL'});
 assert.deepEqual(await readObjects([]),[]);
 async function send(host,expected){
  await host.before('normal');
  await host.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await host.payloadReady(p);
  const prior=requests.length;
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  assert.equal(requests.length,prior+1);
  const sent=requests.at(-1),stats=host.dispatchReport().worldbookProgram;
  assert.deepEqual(sent.messages,host.contextPreview().messages);
  const text=outbound(sent).map(m=>m.content).join('\n');
  assert.deepEqual(text.split('\n').filter(line=>/北塔|近岸|增辉|强度|克制/.test(line)).sort(),expected.slice().sort());
  assert.doesNotMatch(JSON.stringify(sent.messages),/DLC_BEACON|@object 灯台|@model 摘要|灯台_强度|克制94|放纵95/);
  assert.doesNotMatch(text,/自持|纵意/);
  assert.deepEqual([stats.models,stats.objects,stats.objectParts],[1,2,5]);
  assert.doesNotMatch(JSON.stringify(stats),/北塔|近岸|DLC_BEACON|灯台|浮标/);
  await host.event('GENERATION_STOPPED');
 }
 await send(host,['北塔｜强度0｜0–100｜克制70→60、放纵30→40','近岸｜强度8']);
 await write(host,['first',{gain:4,change:'{"自持":0,"纵意":40}'}]);
 assert.deepEqual(await readObjects(ask('灯台_强度','灯台_取舍')),[4,'0–100｜克制70、放纵30→70']);
 await send(host,['北塔｜强度4｜0–100｜克制70、放纵30→70','近岸｜强度8','增辉8']);
 const deny=(id,field)=>({tableId:'M_ACCESS_RULES',recordId:'veil-'+field,values:{owner_table:tableId,
  owner_row_uuid:id,owner_field:field,audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}});
 await changeRows(host,[deny('first','gain'),deny('second','name')]);
 assert.deepEqual(await readObjects(ask('灯台_强度','浮标_名称','浮标')),[null,null,null]);
 await send(host,['北塔｜0–100｜克制70、放纵30→70']);
 await changeRows(host,[deny('first','change')]);
 const cold=f.create();
 assert.deepEqual(await cold.bookTables.readObjects(ask('灯台_取舍','灯台')),[null,'北塔']);
 await send(cold,['北塔']);
 const stored=(await cold.readDatabase()).state.tables[tableId];
 assert.deepEqual(Object.keys(stored.first.values).sort(),['change','gain','name','origin','row_uuid']);
 assert.equal(stored.first.values.gain,4);
 const loading=Promise.withResolvers(),edited=Promise.withResolvers();
 f.ctx.loadWorldInfo=async()=>{loading.resolve();await edited.promise;return structuredClone(book);};
 const obsolete=cold.bookTables.readObjects(ask('灯台_名称'));
 await loading.promise;
 try{await f.setFormat({...format,separator:'｜'});}
 finally{edited.resolve();}
 await assert.rejects(obsolete,{code:'BOOK_STALE'});
 assert.deepEqual(await cold.bookTables.readObjects(ask('灯台_名称')),['北塔']);
 const waiting=Promise.withResolvers(),release=Promise.withResolvers();
 f.ctx.loadWorldInfo=async()=>{waiting.resolve();await release.promise;return structuredClone(book);};
 const late=cold.bookTables.readObjects(ask('灯台_名称'));
 await waiting.promise;
 const metadata=f.ctx.chatMetadata;
 f.ctx.chatMetadata={};
 release.resolve();
 try{
  await assert.rejects(late,{code:'BOOK_STALE'});
  assert.deepEqual(await cold.bookTables.readObjects(ask('灯台_名称','浮标_强度')),[null,null]);
 }finally{f.ctx.chatMetadata=metadata;}
});

test('one service event moves independently bound object axes, receipts survive reopen, previews and the wire agree',async t=>{
 const {transport,target,requests}=captureRequests(t),f=await fixture(transport);
 const sample=fogBook;
 f.ctx.loadWorldInfo=async()=>structuredClone(sample);
 const {host}=f,book='雾中声光',walk='DLC_FOG_WALK',light='DLC_FOG_LIGHT';
 await setBooks(host,[book]);
 await host.bookTables.commit(portChange(await host.bookTables.open(),[
  {tableId:walk,recordId:'guest',create:true,values:{name:'小满',berth:'西堤',sound:10,light:0,sound_delta:0,light_delta:0}},
  {tableId:light,recordId:'east',create:true,values:{plate:'三号灯',berth:'东堤',sound:0,light:95,sound_delta:0,light_delta:-60,remaining_power:0}}
 ]));
 const axis={owner:'FOG',check:Number.isSafeInteger};
 const open=h=>h.openServices({id:'signals',version:'1',permit:()=>true,current:()=>true,
  parameters:{voice:axis,beam:axis,originalVoice:axis,originalBeam:axis},bindings:{
   voice:{tableId:walk,recordId:'guest',field:'sound_delta'},beam:{tableId:light,recordId:'east',field:'light_delta'},
   originalVoice:{tableId:walk,recordId:'guest',field:'sound'},originalBeam:{tableId:light,recordId:'east',field:'light'}
  },
  modules:[{id:'FOG',params:{delta:{walk:'voice',east:'beam'},origin:{walk:'originalVoice',east:'originalBeam'}},slots:[
   {id:'brighten',each:['walk','east','walk'],field:'delta',event:'rise',
    scores:{fit:{
     dimensions:[{id:'base',label:'起点',min:0,max:100},{id:'shift',label:'累积',min:-100,max:100}],
     profile:{base:{min:1},shift:{max:0}},current:{起点:'origin',累积:'delta'}
    }},
    when:{macro:'fit',compare:'gte',value:'1'},steps:[{op:'add',value:'20'}]}
  ]}]
 });
 const ask=['来客_信号','信标_信号'].map(name=>({book,name}));
 async function send(h,one,two){
  assert.deepEqual(await h.bookTables.readObjects(ask),[one,two]);
  await h.before('normal');
  await h.entriesLoaded({globalLore:[],chatLore:[],personaLore:[],characterLore:[]});
  const p=f.payload();await h.payloadReady(p);
  const prior=requests.length;
  await target.fetch('/api/backends/chat-completions/generate',{method:'POST',body:JSON.stringify(p)});
  assert.equal(requests.length,prior+1);
  const sent=requests.at(-1);
  assert.deepEqual(sent.messages,h.contextPreview().messages);
  const text=outbound(sent).map(m=>m.content).join('\n');
  assert.deepEqual(text.split('\n').filter(line=>/小满|三号灯/.test(line)).sort(),['小满｜在西堤｜'+one,'三号灯｜在东堤｜'+two+'｜余量0'].sort());
  assert.doesNotMatch(JSON.stringify(sent.messages),/DLC_FOG|@object|@model|light_delta|sound_delta|originalVoice|originalBeam/);
  await h.event('GENERATION_STOPPED');
 }
 await send(host,'0–100｜声响10、亮光0','0–100｜声响0、亮光95→35');
 const service=open(host),event={intentRef:'rise-1',trigger:{event:'rise'}};
 const initial=(await host.readDatabase()).revision;
 const result=await service.run(event);
 assert.deepEqual([result.status,result.changed],['committed',2]);
 assert.equal((await host.readDatabase()).revision,initial+1);
 assert.equal((await service.run(event)).status,'replay');
 service.close();
 await send(host,'0–100｜声响10→30、亮光0','0–100｜声响0、亮光95→55');
 const cold=f.create(),again=open(cold);
 assert.equal((await again.run(event)).status,'replay');
 await send(cold,'0–100｜声响10→30、亮光0','0–100｜声响0、亮光95→55');
 // Only the light still has a nonpositive displacement. The score is
 // local to this step, never a proposed column, projected macro or action.
 assert.equal((await again.run({...event,intentRef:'rise-2'})).changed,1);
 again.close();
 await send(cold,'0–100｜声响10→30、亮光0','0–100｜声响0、亮光95→75');
 const {steps,scores,applied}=safeDataInspection({dispatch:cold.dispatchReport()}).services;
 assert.deepEqual([steps,scores,applied],[2,2,1]);
 const data=(await cold.readDatabase()).state.tables;
 for(const row of [data[walk].guest,data[light].east])assert.ok(!Object.hasOwn(row.values,'fit'));
});

test('DLC unit changes cannot rename the saved quantity across a cold load or a rejected update',async()=>{
 const f=await lightFixture(),content=f.book.entries[0].content;
 const original=content.replace('"expression":"{x}小时"','"unit":"潮时"');
 assert.notEqual(original,content);
 f.book.entries[0].content=original;
 const start=await f.host.bookTables.open();
 await f.save(start,4,'first',{create:true});
 const cold=f.create(),api=cold.bookTables;
 const snap=await cold.readDatabase();
 const field=snap.state.schema.DLC_LIGHTHOUSE.fields.find(v=>v.key==='hours');
 assert.equal(field.unit,'潮时');
 for(const changed of [original.replace('潮时','分钟'),content]){
  f.book.entries[0].content=changed.replace('1.0.0','1.1.0');
  await assert.rejects(api.open(),{code:'BOOK_SCHEMA_CHANGE'});
  const diag=safeDataInspection({dispatch:cold.dispatchReport()}).bookTables;
  assert.equal(diag.code,'BOOK_SCHEMA_CHANGE');
  assert.doesNotMatch(JSON.stringify(diag),/潮时|分钟|灯塔|hours|lamp/);
 }
 f.book.entries[0].content=original;
 const reopened=await api.read('DLC_LIGHTHOUSE');
 assert.equal(reopened.revision,snap.revision);
 assert.deepEqual(reopened.rows,[{recordId:'lamp',values:{hours:4}}]);
});

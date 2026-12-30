import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import catalog from '../engine/catalog.json' with {type:'json'};
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {baseline} from '../engine/config.mjs';
import {formatChange} from '../engine/record-formats.mjs';
import {routeChange,checkProgram,ROUTES} from '../engine/record-macros.mjs';
import {createRecordMacroService} from '../engine/record-macro-session.mjs';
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
async function fixture(requestTransport=null){
 const storage=indexedStorage(new IDBFactory()),macros=new Map();
 const ctx={extensionSettings:{},chatMetadata:{integrity:'good'},chatId:'macro-test',characterId:0,characters:[{name:'世界'}],
  chat:[{is_user:true,mes:'轮班。'}],registerMacro:(name,fn)=>macros.set(name,fn),saveChat:async()=>true};
 const source={prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'屏幕用户':k==='char'?'世界':raw);
 const subset={tables:catalog.tables.filter(t=>[table,'T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS','T_CHAR_DOSSIER'].includes(t.id))};
 const create=()=>{
  const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>subset,
   lowMemory:true,storage,requestTransport,persistSettings:async()=>true,persistMetadata:async()=>true,expand});
  host.register();return host;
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
 return {host,ctx,create,first,session,payload,write,setFormat,story,owner,storage};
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

test('outbound fetch readback carries the selected current value once and keeps macro-like data literal',async t=>{
 const requests=[];
 const target={location:{origin:'https://example.invalid'},fetch:async(_url,init)=>{
  requests.push(JSON.parse(init.body));
  return new Response('{}',{status:200});
 }};
 const transport=createTextTransport({target});transport.install();t.after(()=>transport.dispose());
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

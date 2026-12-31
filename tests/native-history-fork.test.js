import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage,NS} from '../engine/controller.mjs';
import {GLOBAL_PREFERENCE_CONTEXT} from '../engine/global-preferences.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';
import {baseline} from '../engine/config.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};

const copy=structuredClone,tableId='T_DYN_TASKS',field='progress_current';
const getId=f=>f.ctx.chatMetadata[NS].chat_uid;
const scalar=(name,recordId)=>({name,mode:'value',subject:'record',table:tableId,recordId,field});
const action=(name,recordId,value,op='add')=>({name,table:tableId,recordId,field,value:String(value),op});
const watch=(n=1)=>({
 macros:[scalar('次数','count')],commands:[action('计次','count',n)],
 triggers:[{name:'检定',enabled:true,mode:'turn',dice:'d6',onPass:'计次'}],
 templates:[{name:'检查',enabled:true,template:'本次 '+n+' · {{检定.合计}} · {{次数}}'}]
});
const program=async f=>(await f.host.recordMacros.open().read()).config;
const save=async(f,config)=>{
 const session=f.host.recordMacros.open();
 await session.save(config,(await session.read()).version);
};
async function write(f,fields){
 const {revision,contextKey}=await f.host.readDatabase();
 await f.host.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),
  changes:Object.entries(fields).map(([recordId,value])=>({tableId,recordId,values:{name:recordId,[field]:value}}))});
}
async function value(f,key='count'){
 return (await f.host.readDatabase()).state.tables[tableId][key]?.values[field];
}
async function turn(f){
 await f.host.before('normal');
 try{
  const messages=f.source.prompts.filter(p=>!p.marker&&f.enabled.has(p.identifier)&&f.expand(p.content).trim())
   .map(p=>({role:p.role,content:f.expand(p.content)}));
  const request={messages};await f.host.payloadReady(request);
  return request.messages.find(m=>m.role==='user'&&m.content?.startsWith('<WorldContext>'))?.content;
 }finally{await f.host.event('GENERATION_STOPPED');}
}
function next(f,n){f.ctx.chat.push({mes:'记录 '+n},{is_user:true,mes:'继续 '+n});}
function open(ctx,storage){
 const macros=new Map(),source={prompts:copy(baseline.prompts),order:copy(baseline.prompt_order[1].order)};
 const expand=s=>s.replace(/\{\{([^{}]+)\}\}/g,(raw,k)=>macros.has(k)?macros.get(k)():k==='user'?'用户':k==='char'?'世界':raw);
 const enabled=new Set(source.order.filter(p=>p.enabled).map(p=>p.identifier));
 const subset={tables:catalog.tables.filter(t=>[tableId,'T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS','T_CHAR_DOSSIER'].includes(t.id))};
 ctx.registerMacro=(name,fn)=>macros.set(name,fn);
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>subset,lowMemory:true,
  storage,persistSettings:async()=>true,persistMetadata:async()=>true,expand});
 host.register();
 return {ctx,storage,source,enabled,expand,host};
}
async function create(groupId){
 const f=open({extensionSettings:{},chatMetadata:{integrity:'verified'},chatId:'original',characterId:0,groupId,
  characters:[{name:'世界'}],chat:[{is_user:true,mes:'起始。'}],saveChat:async()=>true},indexedStorage(new IDBFactory()));
 await f.host.initialize();
 await write(f,{count:0});
 return f;
}
function branch(f,len=f.ctx.chat.length){
 return open({...f.ctx,chatId:crypto.randomUUID(),chat:copy(f.ctx.chat.slice(0,len)),
  chatMetadata:{...copy(f.ctx.chatMetadata),main_chat:f.ctx.chatId}},f.storage);
}

test('native fork carries the prefix program and settled roll once across cold reopen, rewind and another fork',async()=>{
 const a=await create();await save(a,watch());
 const first=await turn(a);assert.match(first,/本次 1 · [1-6] · 1/);
 const b=branch(a,1);
 next(a,1);await a.host.sync();await save(a,watch(10));
 assert.match(await turn(a),/本次 10 · [1-6] · 11/);
 const source=await a.storage.get(getId(a));
 assert.equal((await b.host.ensureBound()).status,'forked');
 assert.notEqual(getId(b),getId(a));
 assert.equal((await program(b)).commands[0]?.value,'1');
 assert.equal(await turn(b),first);
 assert.equal(await value(b),1);
 assert.equal(b.host.recordMacros.report().replayed,1);
 const cold=open(b.ctx,b.storage);
 assert.equal(await turn(cold),first);
 next(cold,2);await cold.host.sync();await save(cold,watch(3));
 assert.match(await turn(cold),/本次 3 · [1-6] · 4/);
 const c=branch(cold,1);await c.host.ensureBound();
 assert.equal((await program(c)).commands[0]?.value,'1');assert.equal(await turn(c),first);
 cold.ctx.chat.splice(1);await cold.host.sync();assert.equal(await value(cold),1);
 assert.equal((await program(cold)).commands[0].value,'1');
 await save(cold,watch(7));
 assert.equal((await program(cold)).commands[0].value,'7');
 await turn(cold);assert.equal(await value(cold),1,'new definition cannot reissue a settled turn');
 next(cold,3);await turn(cold);assert.equal(await value(cold),8);
 assert.equal((await program(c)).commands[0].value,'1');
 assert.equal(await value(c),1);
 assert.equal(await value(a),11);assert.equal((await program(a)).commands[0].value,'10');
 assert.deepEqual(await a.storage.get(getId(a)),source);
});

test('a changed imported baseline cannot retain its dependent writes or route',async()=>{
 const a=await create();await save(a,watch());
 const b=branch(a);b.ctx.chat[0].mes='另一个开局。';
 await b.host.ensureBound();
 const saved=await b.storage.get(getId(b));
 assert.equal(saved.state.tables[tableId].count,undefined);
 assert.deepEqual((await program(b)).commands,[]);
 assert.equal(await value(a),0);
});

test('an interrupted fork rejects replacement at the same revision and a changed native prefix',async()=>{
 for(const which of ['source','history']){
  const a=await create(),b=branch(a),commit=a.storage.commit;
  a.storage.commit=async()=>false;
  await assert.rejects(b.host.ensureBound(),{code:'SAVE_CONFLICT'});
  a.storage.commit=commit;
  if(which==='source'){
   const replaced=await a.storage.get(getId(a));
   replaced.state.tables[tableId].count.values[field]=99;
   await a.storage.set(getId(a),replaced);
  }else b.ctx.chat[0].mes='改变了目标历史';
  await assert.rejects(open(b.ctx,b.storage).host.ensureBound(),{code:which==='source'?'FORK_SOURCE_CHANGED':'FORK_HISTORY_CHANGED'});
  assert.equal(await b.storage.get(getId(b)),undefined);
  assert.equal(b.ctx.chatMetadata[NS].enabled,false);
 }
});

test('fork compares source and preference tokens in the target transaction, then resumes only the original definition',async()=>{
 for(const which of ['source','global']){
  const a=await create();await save(a,watch());const b=branch(a),commit=a.storage.commit;
  const ref=which==='global'?GLOBAL_PREFERENCE_CONTEXT:getId(a);
  const expected=await a.storage.get(ref),route=await a.storage.get(GLOBAL_PREFERENCE_CONTEXT);
  a.storage.commit=async(...args)=>{
   a.storage.commit=commit;
   await a.storage.set(ref,copy(expected));
   return commit(...args);
  };
  await assert.rejects(b.host.ensureBound(),{code:'SAVE_CONFLICT'});
  assert.equal(await b.storage.get(getId(b)),undefined);
  assert.deepEqual(await a.storage.get(GLOBAL_PREFERENCE_CONTEXT),route);
  if(which==='global'){
   await save(a,watch(7));
   await assert.rejects(b.host.ensureBound(),{code:'FORK_SOURCE_CHANGED'});
  }
 }
});

test('a fork resumes a partially elapsed timer, then a rewind removes only its own pulses',async()=>{
 const a=await create();
 await write(a,{active:0,clock:100});
 const config={macros:[scalar('累计','count'),scalar('时刻','clock')],
  commands:[action('开始','active',1,'set'),action('停止','active',0,'set'),action('增加','count',2)],
  rules:[{id:'ready',name:'准入',when:{all:[{macro:'时刻',compare:'gte',value:'100'}]}},
   {id:'stop',name:'结束',when:{all:[{macro:'时刻',compare:'gte',value:'500'}]}}],
  triggers:[{name:'状态',mode:'state',enabled:true,ruleRef:'ready',untilRef:'stop',activate:'开始',
   deactivate:'停止',clock:'macro',clockMacro:'时刻',every:'3',onPulse:'增加'}],
  templates:[{name:'显示',template:'累计 {{累计}}',enabled:true}]};
 await save(a,config);await turn(a);
 await write(a,{clock:107});next(a,1);await turn(a);
 assert.equal(await value(a),4);
 const before=await a.storage.get(getId(a)),length=a.ctx.chat.length;
 const b=branch(a);await b.host.ensureBound();
 assert.equal(await value(b),4);
 const child=open(b.ctx,b.storage);
 await write(child,{clock:109});next(child,2);await turn(child);
 assert.equal(await value(child),6);
 assert.equal(child.host.recordMacros.report().pulses,1);
 child.ctx.chat.splice(length);await child.host.sync();
 assert.equal(await value(child),4);
 assert.deepEqual(await a.storage.get(getId(a)),before);
});

test('a failed metadata acknowledgement resumes the exact fork once and refuses a replaced target',async()=>{
 for(const replace of [false,true]){
  const a=await create();await save(a,watch());
  const b=branch(a),parent=await a.storage.get(getId(a));
  let attempts=0;
  b.host=createMatrixHost({getContext:()=>b.ctx,getSource:()=>b.source,loadCatalog:async()=>catalog,
   lowMemory:true,storage:b.storage,persistSettings:async()=>true,persistMetadata:async()=>{
    if(++attempts===2)throw Error('lost metadata acknowledgement');
    return true;
   }});
  await assert.rejects(b.host.ensureBound(),/lost metadata acknowledgement/);
  const pending=b.ctx.chatMetadata[NS].binding_pending;
  assert.equal(pending.kind,'fork');
  assert.doesNotMatch(JSON.stringify(pending),/起始|检定|计次|次数|progress_current/);
  const before=await b.storage.get(GLOBAL_PREFERENCE_CONTEXT),child=await b.storage.get(getId(b));
  const fresh=open(b.ctx,b.storage);
  if(replace){
   child.state.tables[tableId].count.values[field]=999;
   await b.storage.set(getId(b),child);
   await assert.rejects(fresh.host.ensureBound(),{code:'FORK_TARGET_CHANGED'});
   assert.equal(b.ctx.chatMetadata[NS].enabled,false);
  }else{
   await fresh.host.ensureBound();
   assert.equal((await program(fresh)).commands[0].value,'1');
   assert.deepEqual(await b.storage.get(getId(b)),child);
  }
  assert.deepEqual(await b.storage.get(GLOBAL_PREFERENCE_CONTEXT),before);
  assert.deepEqual(await a.storage.get(getId(a)),parent);
 }
});

test('a target edit during commit cannot publish half of a fork',async()=>{
 const a=await create();await save(a,watch());
 const b=branch(a),before=await b.storage.get(GLOBAL_PREFERENCE_CONTEXT),original=b.storage.commit;
 b.storage.commit=async(...args)=>{
  b.ctx.chat[0].mes='临时改了选择';
  return original(...args);
 };
 await assert.rejects(b.host.ensureBound(),{code:'FORK_HISTORY_CHANGED'});
 assert.equal(await b.storage.get(getId(b)),undefined);
 assert.deepEqual(await b.storage.get(GLOBAL_PREFERENCE_CONTEXT),before);
 assert.equal(b.ctx.chatMetadata[NS].enabled,false);
});

test('a foreign owner cannot activate a copied route or take the original history',async()=>{
 const a=await create();await save(a,watch());
 const b=branch(a),before=await a.storage.get(GLOBAL_PREFERENCE_CONTEXT);
 b.ctx.extensionSettings=copy(a.ctx.extensionSettings);
 b.ctx.extensionSettings[NS].owner_ref='second-account';
 await assert.rejects(b.host.ensureBound(),{code:'SAVE_UNAVAILABLE'});
 assert.equal(getId(a),getId(b));
 assert.deepEqual(await a.storage.get(GLOBAL_PREFERENCE_CONTEXT),before);
 assert.equal((await program(a)).commands[0].value,'1');
});

test('an immediate native send joins the fork before reading its routes, without charging the common turn',async()=>{
 const a=await create();await save(a,watch());
 const first=await turn(a),source=await a.storage.get(getId(a)),b=branch(a);
 assert.equal(await turn(b),first);
 assert.notEqual(getId(b),getId(a));
 assert.equal(b.host.recordMacros.report().replayed,1);
 assert.equal(await value(b),1);
 assert.deepEqual(await a.storage.get(getId(a)),source);
});

test('plain copies, wrong direct parents and foreign actor or group cannot activate inherited writes',async()=>{
 const a=await create();await save(a,watch());
 const source=await a.storage.get(getId(a));
 for(const mutate of [
  ctx=>delete ctx.chatMetadata.main_chat,
  ctx=>delete ctx.chatMetadata.integrity,
  ctx=>{ctx.chatMetadata.main_chat='other';},
  ctx=>{ctx.characterId=1;}
 ]){
  const b=branch(a);mutate(b.ctx);
  await b.host.ensureBound();
  assert.deepEqual((await program(b)).commands,[]);
  await turn(b);assert.equal(await value(b),0);
 }
 assert.deepEqual(await a.storage.get(getId(a)),source);
 const g=await create('g1');await save(g,watch());
 const b=branch(g);await b.host.ensureBound();
 assert.equal((await program(b)).commands[0].value,'1');
 const c=branch(b);c.ctx.chatMetadata.main_chat=g.ctx.chatId;
 await c.host.ensureBound();assert.deepEqual((await program(c)).commands,[]);
 const d=branch(b);d.ctx.groupId='g2';
 await d.host.ensureBound();assert.deepEqual((await program(d)).commands,[]);
 const e=branch(b);await e.host.ensureBound();
 assert.equal((await program(e)).commands[0].value,'1');
 const history=e.host.historyPerformanceReport(),report=safeRuntimeInspection({nativeGeneration:{history}});
 assert.equal(report.nativeGeneration.branches.inheritedPrograms,1);
 assert.doesNotMatch(JSON.stringify(report),/起始|检定|次数|原程序|progress_current|route_stamp/);
});

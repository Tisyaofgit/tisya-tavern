import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost} from '../engine/host.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {Runtime} from '../engine/runtime.mjs';

async function fixture(){
 const base=indexedStorage(new IDBFactory());
 const ctx={chatId:'private',characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true};
 let owner,reads=0;
 const storage={...base,get:(id,...options)=>{if(owner&&id===owner)reads++;return base.get(id,...options);}};
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true});
 const e=new Runtime();e.registerTable('ACTOR',[{key:'name',type:'TEXT'}]);e.newRecord('ACTOR',{name:'PRIVATE'},'u01');
 await host.import({state:e.data});await host.flushProjectionCache();owner=ctx.chatMetadata.tisya_engine.chat_uid;
 return {ctx,base,owner,host,reads:()=>reads};
}

test('archive link revision reads no database state, reflects a commit and refuses an unowned chat',async()=>{
 const {base,owner,ctx,host,reads}=await fixture();
 const first=await host.peekDatabase('archive-version');
 assert.deepEqual(Object.keys(first).sort(),['contextKey','revision']);assert.equal(reads(),0);
 const before=await base.get(owner);
 assert.equal(await base.commit(owner,first.revision,{...before,local_revision:first.revision+1}),true);
 const next=await host.peekDatabase('archive-version');
 assert.equal(next.revision,first.revision+1);assert.equal(reads(),0);
 assert.equal(host.projectionCacheReport().archiveHeads,2);
 ctx.chatId='other';assert.equal(await host.peekDatabase('archive-version'),null);
});

test('private projection reads get a transaction-bound token even after same-revision replacement',async()=>{
 const {base,owner}=await fixture();let a,b;
 const first=await base.get(owner,{onProjectionHead:h=>{a=h;}});
 first.state.tables.ACTOR.u01.values.name='changed';await base.set(owner,first);
 const next=await base.get(owner,{onProjectionHead:h=>{b=h;}});
 assert.equal(a.revision,b.revision);assert.notEqual(a.token,b.token);
 assert.equal(b.token,(await base.stat(owner)).token);assert.equal(next.state.tables.ACTOR.u01.values.name,'changed');
});

test('world status shares work only for identical live input and drops late stale results',async()=>{
 const {base,owner,host,ctx}=await fixture();
 const wait=()=>new Promise(resolve=>setImmediate(resolve));
 let calls=0,release;
 const gate=new Promise(resolve=>{release=resolve;});
 const project=async value=>{calls++;await gate;return {n:value.revision};};
 const first=host.readJourneyStatus(project),other=host.readJourneyStatus(project);
 try{
  for(let i=0;i<100&&(!host.projectionCacheReport().journeyShared||!calls);i++)await wait();
  assert.equal(calls,1);assert.equal(host.projectionCacheReport().journeyShared,1);
  const bundle=await base.get(owner);await base.set(owner,bundle);
 }finally{release();}
 assert.deepEqual(await Promise.all([first,other]),[null,null]);assert.equal(host.projectionCacheReport().journeyStale,2);
 assert.ok((await host.readJourneyStatus(project)).n);assert.equal(calls,2);
 await assert.rejects(host.readJourneyStatus(async()=>{throw Error('failure');}),/failure/);
 assert.equal(host.projectionCacheReport().journeyErrors,1);
 assert.equal(await host.readJourneyStatus(async()=>{ctx.chat.push({mes:'new',is_user:true});return {old:true};}),null);
 assert.equal(host.projectionCacheReport().journeyStale,3);
});

test('a live world tab retries one stale status, but not after abort or a chat switch',async()=>{
 const {host,base,owner,ctx}=await fixture();let n=0;
 const update=async db=>{
  n++;
  if(n===1)await base.set(owner,await base.get(owner));
  return {n};
 };
 const controller=new AbortController();
 assert.deepEqual(await host.readJourneyStatus(update,controller.signal),{n:2});
 controller.abort();assert.equal(await host.readJourneyStatus(update,controller.signal),null);assert.equal(n,2);
 assert.equal(await host.readJourneyStatus(async()=>{ctx.chatId='changed';return 'stale';},new AbortController().signal),null);
 assert.equal(host.projectionCacheReport().journeyReads,3);
});

test('projection reuse cannot cross an edited reply, a deleted floor or a cold reopen',async()=>{
 const storage=indexedStorage(new IDBFactory());
 const ctx={chatId:'cold',characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true};
 const open=()=>createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true});
 const e=new Runtime();e.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'}]);e.newRecord('ACTOR',{name:'角色',hp:10},'u');
 const host=open();await host.import({state:e.data});
 const reply=value=>'<reply><body>1 进门了。</body><cells>【Act01】\n3：'+value+' | P1</cells><archive/></reply>';
 const hp=async h=>(await h.readDatabase()).state.tables.ACTOR.u.values.hp;
 ctx.chat.push({mes:reply(7)});await host.sync();
 const copies=await Promise.all([hp(host),hp(host)]);assert.deepEqual(copies,[7,7]);
 ctx.chat[0].mes=reply(5);await host.sync();assert.equal(await hp(host),5);await host.flushProjectionCache();
 const cold=open();assert.equal(await hp(cold),5);
 ctx.chat.length=0;await cold.sync();assert.equal(await hp(cold),10);await cold.flushProjectionCache();
});

test('read-only restored current forms remain private to each reader, including the peek batch',async()=>{
 const {host}=await fixture();
 const [a,b,peek]=await Promise.all([host.readDatabase(),host.readDatabase(),host.peekDatabase()]);
 a.state.tables.ACTOR.u01.values.name='edit';peek.state.tables.ACTOR.u01.values.name='another';
 assert.equal(b.state.tables.ACTOR.u01.values.name,'PRIVATE');
 assert.equal((await host.peekDatabase()).state.tables.ACTOR.u01.values.name,'PRIVATE');
 assert.equal((await host.readDatabase()).state.tables.ACTOR.u01.values.name,'PRIVATE');
 assert.equal((await host.export()).state.tables.ACTOR.u01.values.name,'PRIVATE');
 assert.ok(host.projectionCacheReport().shortWorkspaceReads>0);
});

test('opening a phone reads only ownership and revision before the authoritative load',async()=>{
 const {host,base,ctx,owner,reads}=await fixture();
 const first=await host.peekDatabase('phone-presence');
 assert.deepEqual(Object.keys(first).sort(),['contextKey','revision']);
 assert.equal(reads(),0);assert.equal(host.historyPerformanceReport().phonePresence,1);
 assert.equal(host.projectionCacheReport().archiveHeads,0);
 const before=await base.get(owner);
 await base.commit(owner,first.revision,{...before,local_revision:first.revision+1});
 const again=await host.peekDatabase('phone-presence');
 assert.equal(again.revision,first.revision+1);assert.equal(reads(),0);
 ctx.chatId='other';assert.equal(await host.peekDatabase('phone-presence'),null);
});

test('phone writes cannot use a previous workspace after same-revision replacement',async()=>{
 const {host,base,owner,reads}=await fixture();
 const {revision,contextKey}=await host.peekDatabase('phone-presence');
 const patch=(operationId,expectedRevision)=>({operationId,contextKey,expectedRevision,source:{kind:'phone'},
  changes:[{tableId:'ACTOR',recordId:'u01',values:{name:operationId}}]});
 const first=await host.commitDatabase(patch('first',revision));
 const second=await host.commitDatabase(patch('second',first.revision));
 assert.ok(host.historyPerformanceReport().phoneWriteReuses>0);
 const before=await base.get(owner),hits=host.historyPerformanceReport().phoneWriteReuses;
 await base.set(owner,before);
 const count=reads();
 const third=await host.commitDatabase(patch('third',second.revision));
 assert.ok(reads()>count);assert.equal(host.historyPerformanceReport().phoneWriteReuses,hits);
 assert.equal(third.revision,second.revision+1);
 await assert.rejects(host.commitDatabase(patch('stale',second.revision)),e=>e.code==='SAVE_CONFLICT');
});

test('settings read isolates one projected record and requires current owner, token and native evidence',async()=>{
 const {base,owner,host,ctx}=await fixture();
 const a=await host.readWorldlineSettings();
 assert.deepEqual(Object.keys(a.state.tables),['T_PREF_WORLDLINE']);
 a.state.tables.T_PREF_WORLDLINE.fake='PRIVATE';
 const b=await host.readWorldlineSettings();
 assert.equal(b.state.tables.T_PREF_WORLDLINE.fake,undefined);
 assert.equal(host.projectionCacheReport().worldHits,1);
 const current=await base.get(owner);await base.set(owner,current);
 assert.equal((await host.readWorldlineSettings()).revision,b.revision);
 assert.equal(host.projectionCacheReport().worldHits,1);
 ctx.chat.push({mes:'PRIVATE',is_user:true});
 await host.readWorldlineSettings();assert.equal(host.projectionCacheReport().worldReads,3);
 const pending=host.readWorldlineSettings();ctx.chatId='new';
 await assert.rejects(pending,{code:'CHAT_CHANGED'});
 assert.equal(host.projectionCacheReport().worldStale,1);
 assert.equal(await host.readWorldlineSettings(),null);
});

test('world overview, package and avatar reads never expose the whole workspace, stale owners or mutable config',async()=>{
 const {host,ctx,owner}=await fixture()
 const facts=await host.readWorldOverview(),packs=await host.readStoryPackages()
 assert.equal(facts.contextKey,JSON.stringify(['character','0','private']))
 assert.ok(!JSON.stringify([facts,packs]).includes('PRIVATE'))
 assert.deepEqual(Object.keys(packs.state.tables),['T_PREF_SCOPES'])
 facts.config.focus_character_refs.push('wrong')
 assert.deepEqual((await host.readWorldOverview()).config.focus_character_refs,[])
 ctx.chatMetadata.tisya_engine.chat_uid=owner
 ctx.chatId='other'
 assert.equal(await host.readWorldOverview(),null)
 assert.equal(await host.readStoryPackages(),null)
})

test('first chat projection consumes the verified read-back once and rejects same-revision replacement',async()=>{
 for(const replace of [false,true]){
  const base=indexedStorage(new IDBFactory());
  const ctx={chatId:'fresh',characterId:0,chat:[{is_user:true,mes:'hello'}],chatMetadata:{},extensionSettings:{},saveChat:async()=>true};
  let reads=0;
  const storage={...base,get:(id,...rest)=>{if(id===ctx.chatMetadata.tisya_engine?.chat_uid)reads++;return base.get(id,...rest)}};
  const {matrixPreset}=await import('../engine/config.mjs');
  const source=matrixPreset();
  const host=createMatrixHost({getContext:()=>ctx,getSource:()=>source,loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true});
  const {id}=await host.ensureBound();
  const before=reads;
  if(replace){
   const other=await base.get(id);
   other.state.runtime.probe='replacement';
   await base.set(id,other);
  }
  await host.event('CHAT_CHANGED');
  const after=await base.get(id);
  assert.equal(after.local_revision,2);
  assert.equal(after.state.runtime.probe==='replacement',replace);
  assert.equal(reads-before,replace?1:0);
  await host.flushProjectionCache();
 }
});

test('three long accepted replies on a phone preserve pending review, journal and an exact cold reopen',async()=>{
 const storage=indexedStorage(new IDBFactory());
 const {historySendFixture}=await import('./fixtures/history-send.mjs');
 const {safeDataInspection}=await import('../inspection-report.js');
 const {constrainedWorkspace}=await import('../engine/projection-cache.mjs');
 assert.equal(constrainedWorkspace({navigator:{userAgent:'Android'}}),true);
 assert.equal(constrainedWorkspace({navigator:{deviceMemory:4}}),true);
 assert.equal(constrainedWorkspace({navigator:{maxTouchPoints:5},innerWidth:420}),true);
 assert.equal(constrainedWorkspace({navigator:{deviceMemory:8,maxTouchPoints:0}}),false);
 const {host,ctx,send}=await historySendFixture({storage,lowMemory:true});
 for(let n=1;n<=3;n++){
  if(n>1)ctx.chat.push({is_user:true,mes:'继续'});
  await send('normal',{dispatch:async payload=>{
   assert(host.accepted());
   const wire=payload.messages.map(m=>m.content).join('\n');
   assert.equal(wire.split('长场别只在开头出声').length,2);
   const mes=`<reply><body>1 ${n} ${'落雨了。'.repeat(750)}</body><cells/><archive/></reply>`;
   ctx.chat.push({mes,swipe_id:0,swipes:[mes]});
   const end=host.event('GENERATION_ENDED'),review=host.listTurnReviews();
   await end;assert.equal((await review).reviews.at(-1).status,'pending');
  }});
 }
 await host.flushProjectionCache();const workspace=host.projectionCacheReport();
 assert.equal(workspace.lowMemory,true);assert.equal(workspace.serializedInputs,0);assert.equal(workspace.unsaved,0);
 assert(workspace.compactAdoptions>=3&&workspace.directProjects>=3);
 const safe=safeDataInspection({workspace:{...workspace,private:'PRIVATE'}}).workspace.report;
 assert.equal(safe.compactAdoptions,workspace.compactAdoptions);assert.equal(safe.directProjects,workspace.directProjects);
 assert.equal(safe.lowMemory,true);assert(!JSON.stringify(safe).includes('PRIVATE'));
 const original=await host.export();assert(original.journal.entries.length>0);
 const reopened=await historySendFixture({storage,context:ctx,lowMemory:true});await reopened.host.sync();
 assert(reopened.host.projectionCacheReport().workspaceHits>0);
 assert.deepEqual(await reopened.host.export(),original);
 const view=await reopened.host.listTurnReviews();
 assert.equal(view.reviews.filter(r=>r.status==='pending').length,3);
});

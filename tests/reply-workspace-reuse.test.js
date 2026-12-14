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

import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {indexedStorage} from '../engine/controller.mjs';
import {openExistingDatabase,transact} from '../engine/idb-framework.mjs';
import {fixture} from './workspace-fixture.mjs';

for(const kind of ['sync','mutate','import','commitDatabase']){
 test(kind+' never overwrites a same-revision restore after reading its source',async()=>{
  const {host,storage,owner,ctx,input}=await fixture();
  const commit=storage.commit,initial=await storage.stat(owner);
  let replacement;
  storage.commit=async(key,...args)=>{
   if(key===owner&&!replacement){
    replacement=await storage.get(key);
    replacement.state.tables.T.a.values.right=999;
    await storage.set(key,replacement);
   }
   return commit(key,...args);
  };
  async function save(){
   if(kind==='sync'){
    ctx.chat.push({is_user:true,mes:'继续'});
    return host.sync();
   }
   if(kind==='mutate')return host.mutate(e=>e.set(['T','a','left',[]],11));
   if(kind==='import')return host.import(await host.export());
   return host.commitDatabase(await input({left:11}));
  }
  await assert.rejects(save(),e=>e.code==='SAVE_CONFLICT'||e.message.includes('另一窗口'));
  const latest=await storage.stat(owner);
  assert.equal(latest.revision,initial.revision);
  assert.notEqual(latest.token,initial.token);
  assert.deepEqual(await storage.get(owner),replacement);
 });
}

const bundle=revision=>({local_revision:revision,state:{tables:{},schema:{}}});
test('first creation distinguishes an absent owner from an occupied zero revision',async()=>{
 const storage=indexedStorage(new IDBFactory());
 assert.equal(await storage.commit('fresh',0,bundle(1),{absent:true}),true);
 assert.equal((await storage.stat('fresh')).revision,1);
 assert.equal(await storage.commit('zero',0,bundle(0),{absent:true}),true);
 assert.equal(await storage.commit('zero',0,bundle(1),{absent:true}),false);
 const before=await storage.get('zero');
 assert.equal(await storage.commit('zero',0,bundle(1),{before}),true);
});

test('an initial global preference save cannot overwrite a zero-revision restore arriving during initialization',async()=>{
 const {host,storage}=await fixture();
 const {contextKey,revision}=await host.readGlobalPreferences();
 const commit=storage.commit,replacement={...bundle(0),different:true};
 storage.commit=async(key,...args)=>{
  if(key===contextKey)await storage.set(key,replacement);
  return commit(key,...args);
 };
 await assert.rejects(host.commitGlobalPreferences({contextKey,expectedRevision:revision,operationId:'first',changes:[]}),{code:'SAVE_CONFLICT'});
 assert.deepEqual(await storage.get(contextKey),replacement);
});

test('a normal import may replace the current owner even after writing the old state to backup',async()=>{
 const {host,storage,owner}=await fixture();
 const before=await storage.stat(owner);
 const data=await host.export();
 data.state.tables.T.a.values.right=42;
 await host.import(data);
 assert.ok((await storage.stat(owner)).revision>before.revision);
 assert.equal((await storage.get(owner)).state.tables.T.a.values.right,42);
});

test('ordinary reads prove a source without granting a committed cache identity, while guard failures stay atomic',async()=>{
 const storage=indexedStorage(new IDBFactory());
 await storage.set('world',bundle(1));
 const before=await storage.get('world'),next=bundle(2);
 assert.equal(storage.workspaceToken(before),null);
 const guard=()=>{throw Object.assign(Error('权限已变化'),{code:'WORK_ACCESS'});};
 await assert.rejects(storage.commit('world',1,next,{before,guard}),{code:'WORK_ACCESS'});
 assert.equal(storage.workspaceToken(next),null);
 assert.deepEqual(await storage.get('world'),before);
 assert.equal(await storage.commit('world',1,next,{before}),true);
 assert.equal(storage.workspaceToken(next),(await storage.stat('world')).token);
 await storage.set('world',{...bundle(2),replacement:true});
 assert.equal(await storage.commit('world',2,bundle(3),{before:next}),false);
});

test('a legacy bundle without a head remains writable but cannot replace a subsequently restored version',async()=>{
 const factory=new IDBFactory(),storage=indexedStorage(factory);
 await storage.set('world',bundle(2));
 const db=await openExistingDatabase({indexedDB:factory,name:'tisya-engine-v1'});
 const strip=()=>transact(db,'chats','readwrite',store=>store.delete('workspace:head:world'));
 try{
  await strip();
  const before=await storage.get('world');
  assert.equal(await storage.commit('world',2,bundle(3),{before}),true);
  assert.equal((await storage.stat('world')).revision,3);
  await strip();
  const stale=await storage.get('world');
  const restored={...bundle(3),different:true};
  await storage.set('world',restored);
  assert.equal(await storage.commit('world',3,bundle(4),{before:stale}),false);
  await strip();
  assert.equal(await storage.commit('world',3,bundle(4),{before:stale}),false);
  assert.deepEqual(await storage.get('world'),restored);
 }finally{db.close();}
});

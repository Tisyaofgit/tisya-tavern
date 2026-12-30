import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {Controller,indexedStorage,NS} from '../engine/controller.mjs';
import {openExistingDatabase,transact} from '../engine/idb-framework.mjs';

const a='contractor:synthetic-a',b='contractor:synthetic-b';
const id=()=>crypto.randomUUID();
const label='PRIVATE_SESSION_NAME';
const state=scope=>({schema:{},tables:{},runtime:{scope}});
function bundle(owner_ref,name=label){
 const scope={owner_ref,session_ref:name,world_ref:'world',branch_ref:'main'};
 return {state:state(scope),local_revision:1,journal:{scope,entries:[]},private:'PRIVATE_PAYLOAD'};
}
const context=(chatId,extensionSettings={})=>({extensionSettings,chatId,characterId:0,chat:[],chatMetadata:{},saveMetadata:async()=>true});
const open=factory=>openExistingDatabase({indexedDB:factory,name:'tisya-engine-v1'});
const head=key=>'workspace:head:'+key;

test('cross-window directory reads only the authorized lightweight heads and opens a single verified bundle',async t=>{
 const factory=new IDBFactory(),store=indexedStorage(factory),peer=indexedStorage(factory);
 const one=id(),two=id(),other=id(),none=id();
 const first=bundle(a);
 await store.set(one,first);
 await store.set(two,bundle(a,'second'));
 await store.set(other,bundle(b,'PRIVATE_OTHER'));
 await store.set(none,bundle(null));
 for(const key of [one+':backup:123','derived:'+one,'tisya-matrix-global-preferences'])await store.set(key,first);
 const original=IDBObjectStore.prototype.get,loads=[];
 t.mock.method(IDBObjectStore.prototype,'get',function(key){
  if(!key.startsWith('workspace:head:'))loads.push(key);
  return original.call(this,key);
 });
 assert.deepEqual(await peer.listSaves(null),[]);
 const entries=await peer.listSaves(a);
 assert.deepEqual(entries.map(e=>e.owner).sort(),[one,two].sort());
 const entry=entries.find(e=>e.owner===one);
 assert.deepEqual(entry,{name:label,owner:one,revision:1,worldRef:'world',branchRef:'main',updatedAt:entry.updatedAt,token:(await store.stat(one)).token});
 assert.ok(Number.isSafeInteger(entry.updatedAt));
 assert.doesNotMatch(JSON.stringify(entries),/PRIVATE_OTHER|PRIVATE_PAYLOAD|contractor:/);
 await assert.rejects(peer.readSave(b,one,entry.token),{code:'SAVE_UNAVAILABLE'});
 await assert.rejects(peer.readSave(a,one+':backup:123',entry.token),{code:'SAVE_UNAVAILABLE'});
 assert.deepEqual(loads,[]);
 const restored=await peer.readSave(a,one,entry.token);
 assert.deepEqual(restored,first);
 assert.deepEqual(loads,[one]);
 restored.private='edited in preview';
 assert.deepEqual(await store.get(one),first);
 const db=await open(factory);
 const keys=await transact(db,'chats','readonly',(s,done)=>{
  const request=s.getAllKeys();request.onsuccess=()=>done(request.result);
 });
 db.close();
 assert.doesNotMatch(JSON.stringify(keys),/PRIVATE_|contractor:|world|second/);
});

test('lost chat metadata and opening another chat leave both Matrix saves discoverable after reopening',async()=>{
 const factory=new IDBFactory(),storage=indexedStorage(factory);
 let ctx=context(label),settings,writes=0;
 const controller=new Controller({storage,getContext:()=>ctx,persistSettings:async()=>{
  writes++;settings=structuredClone(ctx.extensionSettings);return true;
 }});
 const first=await controller.ensureBound(state);
 const account=settings[NS].owner_ref;
 assert.ok(account);
 controller.leaveChat();
 ctx=context('another',structuredClone(settings));
 const second=await controller.ensureBound(state);
 assert.equal(writes,1);
 controller.leaveChat();
 ctx=context(null,structuredClone(settings));
 const peer=indexedStorage(factory),entries=await peer.listSaves(account);
 assert.deepEqual(entries.map(e=>e.owner).sort(),[first.id,second.id].sort());
 const original=entries.find(e=>e.owner===first.id);
 assert.equal(original.name,label);
 assert.equal((await peer.readSave(account,first.id,original.token)).state.runtime.scope.owner_ref,account);
 assert.equal(ctx.chatMetadata[NS],undefined);
});

test('first owner write is shared, failed registration creates no chat or save and retry succeeds',async()=>{
 const factory=new IDBFactory(),storage=indexedStorage(factory),other=indexedStorage(factory);
 const left=context('left'),right=context('right',left.extensionSettings);
 let writes=0;
 const started=Promise.withResolvers(),release=Promise.withResolvers();
 const persistSettings=async()=>{writes++;started.resolve();return release.promise;};
 const first=new Controller({storage,getContext:()=>left,persistSettings});
 const second=new Controller({storage:other,getContext:()=>right,persistSettings});
 const jobs=Promise.allSettled([first.ensureBound(state),second.attach(bundle(b))]);
 await started.promise;
 const owner=left.extensionSettings[NS].owner_ref;
 assert.deepEqual(await other.listSaves(owner),[]);
 release.resolve(false);
 const failed=await jobs;
 assert.equal(writes,1);
 for(const r of failed)assert.equal(r.reason?.code,'SAVE_OWNER_PERSIST');
 assert.equal(left.extensionSettings[NS].owner_ref,undefined);
 assert.equal(left.chatMetadata[NS],undefined);
 assert.equal(right.chatMetadata[NS],undefined);
 assert.deepEqual(await storage.listSaves(owner),[]);
 first.persistSettings=async()=>true;
 await first.ensureBound(state);
 await second.attach(bundle(b));
 const account=left.extensionSettings[NS].owner_ref;
 assert.equal((await storage.listSaves(account)).length,2);
 assert.deepEqual(await storage.listSaves(b),[]);
 const copy=await second.current();
 assert.equal(copy.state.runtime.scope.owner_ref,account);
 assert.equal(copy.journal.scope.owner_ref,account);
});

test('switching profiles during the first acknowledgement never assigns the pending chat to either profile',async()=>{
 const storage=indexedStorage(new IDBFactory()),ctx=context('first');
 const pending=Promise.withResolvers(),started=Promise.withResolvers();
 const controller=new Controller({storage,getContext:()=>ctx,persistSettings:()=>{
  started.resolve(ctx.extensionSettings[NS].owner_ref);
  return pending.promise;
 }});
 const opening=controller.ensureBound(state),first=await started.promise;
 ctx.extensionSettings={[NS]:{owner_ref:b}};
 pending.resolve(true);
 await assert.rejects(opening,{code:'CHAT_CHANGED'});
 assert.deepEqual(await storage.listSaves(first),[]);
 assert.deepEqual(await storage.listSaves(b),[]);
 assert.equal(ctx.chatMetadata[NS],undefined);
 assert.equal(ctx.extensionSettings[NS].owner_ref,b);
});

test('first listing indexes old bare and missing heads without replaying state, then avoids bundle loads',async t=>{
 const factory=new IDBFactory(),store=indexedStorage(factory),bare=id(),missing=id(),orphan=id();
 await store.set(bare,bundle(a));
 const previous=await store.stat(bare);
 const db=await open(factory);
 await transact(db,'chats','readwrite',s=>{
  const {save,...legacy}=previous;
  s.put(legacy,head(bare));
  s.put(bundle(a,'legacy'),missing);
  s.put({...previous,owner:orphan},head(orphan));
 });
 db.close();
 const original=IDBObjectStore.prototype.get,loads=[];
 t.mock.method(IDBObjectStore.prototype,'get',function(key){
  if([bare,missing,orphan].includes(key))loads.push(key);
  return original.call(this,key);
 });
 const listed=await store.listSaves(a);
 assert.deepEqual(listed.map(e=>e.owner).sort(),[bare,missing].sort());
 assert.ok(listed.every(e=>e.updatedAt===null&&e.revision===1));
 assert.equal(listed.find(e=>e.owner===bare).token,previous.token);
 assert.deepEqual(await indexedStorage(factory).listSaves(a),listed);
 assert.deepEqual(loads.sort(),[bare,missing].sort());
 assert.deepEqual(await store.get(bare),bundle(a));
 assert.deepEqual(await store.get(missing),bundle(a,'legacy'));
});

test('aborting the head write leaves neither a phantom save nor an advanced directory entry',async t=>{
 const storage=indexedStorage(new IDBFactory()),owner=id(),extra=id();
 const before=bundle(a);
 await storage.set(owner,before);
 const entries=await storage.listSaves(a);
 const put=IDBObjectStore.prototype.put;
 const mock=t.mock.method(IDBObjectStore.prototype,'put',function(value,key){
  if(key===head(owner)||key===head(extra)){this.transaction.abort();return;}
  return put.call(this,value,key);
 });
 const next={...bundle(a,'changed'),local_revision:2};
 await assert.rejects(storage.commit(owner,1,next,{before}));
 await assert.rejects(storage.set(extra,bundle(a)));
 mock.mock.restore();
 assert.deepEqual(await storage.listSaves(a),entries);
 assert.equal(await storage.get(extra),undefined);
 assert.deepEqual(await storage.get(owner),before);
 assert.equal(await storage.commit(owner,1,next,{before}),true);
 const [updated]=await storage.listSaves(a);
 assert.equal(updated.revision,2);
 assert.equal(updated.name,'changed');
 await assert.rejects(storage.readSave(a,owner,entries[0].token),{code:'SAVE_CONFLICT'});
 await storage.set(owner,structuredClone(next));
 await assert.rejects(storage.readSave(a,owner,updated.token),{code:'SAVE_CONFLICT'});
});

test('style and character directories discard other accounts, including already cached profiles',async()=>{
 const storage=indexedStorage(new IDBFactory()),own=id(),foreign=id(),here=id();
 for(const [key,profile,name] of [[own,a,'own'],[foreign,b,'PRIVATE_OTHER'],[here,a,'here']]){
  const save=bundle(profile,name);
  save.state.schema.T_CHAR_DOSSIER={fields:[{key:'name',type:'TEXT'}]};
  save.state.schema.T_SYS_ENTITIES={fields:[{key:'name',type:'TEXT'},{key:'kind',type:'TEXT'}]};
  save.state.tables.T_CHAR_DOSSIER={person:{values:{name}}};
  save.state.tables.T_SYS_ENTITIES={person:{values:{name,kind:'character'}}};
  await storage.set(key,save);
 }
 const shared=profile=>storage.listSharedCharacters(here,profile);
 assert.deepEqual((await shared(b)).map(e=>e.values.name),['PRIVATE_OTHER']);
 assert.deepEqual((await shared(a)).map(e=>e.values.name),['own']);
 assert.deepEqual((await storage.listStyleSources(here,a)).map(e=>e.name),['own']);
 assert.deepEqual(await shared(null),[]);
 assert.deepEqual(await storage.listStyleSources(here,null),[]);
});

test('the legacy character picker drops pre-filter caches and revokes fields and profiles on access changes',async()=>{
 const storage=indexedStorage(new IDBFactory()),owner=id(),here=id();
 const save=bundle(a),key='derived:shared-characters:v1:'+owner;
 save.state.schema.T_CHAR_DOSSIER={fields:[{key:'name',type:'TEXT'},{key:'voice',type:'TEXT'}]};
 save.state.schema.T_SYS_ENTITIES={fields:[{key:'name',type:'TEXT'}]};
 save.state.tables.T_CHAR_DOSSIER={p:{values:{name:'同行者',voice:'旧习惯'}}};
 save.state.tables.T_SYS_ENTITIES={p:{values:{name:'同行者'}}};
 save.state.tables.M_ACCESS_RULES={};
 await storage.set(owner,save);
 const list=()=>storage.listSharedCharacters(here,a);
 const original=await list();
 assert.equal(original[0].values.voice,'旧习惯');
 const {token}=await storage.get(key);
 await storage.set(key,{token,entries:[{values:{name:'OLD_PRIVATE'}}]});
 assert.deepEqual(await list(),original);
 async function restrict(field){
  const before=structuredClone(save);
  const revision=save.local_revision++;
  save.state.tables.M_ACCESS_RULES[field]={values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'p',owner_field:field,
   audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}};
  save.journal.entries.push({uid:field,signature:field,pre_turn_snapshot:{inverse_patch:[{path:['tables','M_ACCESS_RULES',field]}]}});
  assert.equal(await storage.commit(owner,revision,save,{before}),true);
 }
 await restrict('voice');
 assert.deepEqual((await list())[0].values,{name:'同行者'});
 await restrict('name');
 assert.deepEqual(await list(),[]);
});

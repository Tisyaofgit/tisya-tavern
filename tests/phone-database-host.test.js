import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createMatrixHost} from '../engine/host.mjs';
import {initializeState} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {NS,chatKey} from '../engine/controller.mjs';
const catalog=JSON.parse(fs.readFileSync(new URL('../engine/catalog.json',import.meta.url),'utf8'));
async function fixture(){let saves=0,busy=false;const disk=new Map(),ctx={chatId:'db-test',characterId:1,chat:[],extensionSettings:{},chatMetadata:{},saveChat:async()=>{saves++;}};const storage={get:async id=>structuredClone(disk.get(id)),set:async(id,v)=>disk.set(id,structuredClone(v)),commit:async(id,revision,v)=>{if((disk.get(id)?.local_revision??0)!==revision)return false;disk.set(id,structuredClone(v));return true;}};const options={getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>catalog,storage,persistSettings:async()=>{},persistMetadata:async()=>{saves++;},assertIdle:()=>{if(busy)throw Error('generation busy');}};const host=createMatrixHost(options);await host.ensureDatabase();return {host,ctx,disk,options,storage,saves:()=>saves,setBusy:v=>{busy=v;}};}
const change=(value=1)=>({tableId:'TEST_DATABASE',recordId:'one',values:{value}});
const schema=[{id:'TEST_DATABASE',fields:[{key:'row_uuid',type:'ID'},{key:'value',type:'INTEGER'}]}];

test('declared phone references resolve business IDs only in their world and reject ambiguity atomically',async()=>{
 const f=await fixture(),commit=async(id,changes,schema=[])=>{const db=await f.host.readDatabase();return f.host.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:id,changes,schema});};
 await commit('tisya-media-fixture',[
  {tableId:'T_STATIC_WORLDS',recordId:'w1',values:{name:'本世界'}},{tableId:'T_STATIC_WORLDS',recordId:'w2',values:{name:'另一世界'}},
  {tableId:'X_MEDIA_SONGS',recordId:'local-row',values:{id:'song',world_ref:'w1',title:'本地曲'}},{tableId:'X_MEDIA_SONGS',recordId:'foreign-row',values:{id:'song',world_ref:'w2',title:'另一首'}},
  {tableId:'X_MEDIA_PLAYBACK',recordId:'player',values:{world_ref:'w1',songId:'song'}}
 ]);
 assert.equal((await f.host.readDatabase()).state.tables.X_MEDIA_PLAYBACK.player.values.songId,'song');
 const before=await f.host.readDatabase();
 await assert.rejects(commit('ambiguous',[
  {tableId:'X_MEDIA_SONGS',recordId:'duplicate-row',values:{id:'song',world_ref:'w1',title:'冲突'}},
  {tableId:'X_MEDIA_PLAYBACK',recordId:'player',values:{songId:'song'}}
 ]),e=>e.code==='REFERENCE_AMBIGUOUS');assert.deepEqual(await f.host.readDatabase(),before);
 await assert.rejects(commit('foreign', [{tableId:'X_MEDIA_PLAYBACK',recordId:'player',values:{songId:'foreign-row'}}]),e=>e.code==='REFERENCE_MISSING');assert.deepEqual(await f.host.readDatabase(),before);
 await assert.rejects(commit('ordinary-ref',[{tableId:'TEST_EXACT_REF',recordId:'test',values:{song:'song'}}],[{id:'TEST_EXACT_REF',fields:[{key:'row_uuid',type:'ID'},{key:'song',type:'REF',ref:'X_MEDIA_SONGS'}]}]),e=>e.code==='REFERENCE_MISSING');assert.deepEqual(await f.host.readDatabase(),before);
});
async function write(host,id,value=1,source){const db=await host.readDatabase();return host.commitDatabase({contextKey:db.contextKey,operationId:id,expectedRevision:db.revision,changes:[change(value)],schema,source});}

test('read/peek do not assign message IDs or write; DB CAS and exact receipts survive cold host',async()=>{const f=await fixture();f.ctx.chat.push({is_user:true,mes:'一个未持久编号的消息'});const saves=f.saves(),metadata=structuredClone(f.ctx.chatMetadata);await f.host.readDatabase();await f.host.peekDatabase();assert.equal(f.saves(),saves);assert.deepEqual(f.ctx.chatMetadata,metadata);assert.equal(f.ctx.chat[0].extra,undefined);const db=await f.host.readDatabase(),request={contextKey:db.contextKey,operationId:'stable-op',expectedRevision:db.revision,changes:[change(7)],schema};const first=await f.host.commitDatabase(request);const cold=createMatrixHost(f.options),replay=await cold.commitDatabase(request);assert.equal(replay.receipt.replayed,true);assert.equal(replay.revision,first.revision);assert.equal((await cold.readDatabase()).state.runtime.receipts['stable-op'].operation_id,'stable-op');await assert.rejects(cold.commitDatabase({...request,operationId:'stale'}),e=>e.code==='SAVE_CONFLICT');await assert.rejects(cold.commitDatabase({...request,changes:[change(8)]}),e=>e.code==='OPERATION_CONFLICT');});

test('a cold short workspace restores reads and reattaches the authoritative journal before CAS commit',async()=>{
 const f=await fixture();f.ctx.chat.push({is_user:true,mes:'先记录'},{is_user:false,mes:'已确认正文'});await f.host.sync();await write(f.host,'before-short',3);const id=f.ctx.chatMetadata[NS].chat_uid,authoritative=f.disk.get(id);assert(authoritative.journal.entries.length>0);
 const heads=new Map(),tokens=new WeakMap(),stamp=(key,value)=>{const head={format:'tisya.workspace-head/1',owner:key,revision:value.local_revision??0,token:crypto.randomUUID()};heads.set(key,head);tokens.set(value,head.token);};
 let fullReads=0;
 const storage={get:async key=>{if(key===id)fullReads++;return f.storage.get(key);},stat:async key=>structuredClone(heads.get(key)),workspaceToken:value=>tokens.get(value)??null,set:async(key,value)=>{await f.storage.set(key,value);if(value?.state)stamp(key,value);},commit:async(key,revision,value)=>{if(!await f.storage.commit(key,revision,value))return false;stamp(key,value);return true;}};
 const options={...f.options,storage},firstCold=createMatrixHost(options);await firstCold.sync();await firstCold.flushProjectionCache();const derived=f.disk.get('derived:final-projection:'+id);assert.equal(derived.value.bundle.workspace_short,'tisya.runtime-workspace/1');assert.deepEqual(derived.value.bundle.journal.entries,[]);assert(f.disk.get(id).journal.entries.length>0,'the sole authoritative journal is never shortened');
 fullReads=0;
 const reopened=createMatrixHost(options),read=await reopened.readDatabase();assert.equal(read.state.tables.TEST_DATABASE.one.values.value,3);assert.equal(reopened.projectionCacheReport().workspaceHits,1);
 assert.equal((await reopened.peekDatabase()).state.tables.TEST_DATABASE.one.values.value,3);
 assert.equal(fullReads,0);assert.equal(reopened.projectionCacheReport().shortWorkspaceReads,2);
 const committed=await write(reopened,'after-short',9);assert.equal(committed.state.tables.TEST_DATABASE.one.values.value,9);assert.equal(fullReads,1);assert(f.disk.get(id).journal.entries.length>=authoritative.journal.entries.length);assert.equal(f.disk.get(id).database_operations['before-short'].hash,authoritative.database_operations['before-short'].hash);
 await reopened.flushProjectionCache();f.ctx.chat[1].mes='编辑后的正文';const dirty=createMatrixHost(options);await dirty.readDatabase();assert.equal(dirty.projectionCacheReport().workspaceHits,0);assert.equal(dirty.projectionCacheReport().dirty,1);
});

test('financial action anchor is detached on reroll and never relocated to older text',async()=>{const f=await fixture();f.ctx.chat.push({is_user:true,mes:'先前'},{is_user:false,mes:'已接纳正文'});await f.host.sync();await write(f.host,'first',3,{kind:'phone',newPhoneActions:[{id:'payment-1',amount:100}]});f.ctx.chat.push({is_user:true,mes:'继续'});await write(f.host,'second',5);assert.equal((await f.host.readDatabase()).state.tables.TEST_DATABASE.one.values.value,5);f.ctx.chat[1].mes='改掷后的另一正文';const read=await f.host.readDatabase();assert.equal(read.state.tables.TEST_DATABASE,undefined);await assert.rejects(write(f.host,'third',9,{kind:'phone',newPhoneActions:[{id:'payment-1',amount:100}]}),e=>e.code==='PHONE_LIFE_ACTION_BRANCH');const saved=f.disk.get(f.ctx.chatMetadata[NS].chat_uid);assert(saved.database_operations.first);assert(saved.phone_action_reservations['payment-1']);});

test('generation bypass is limited to internal phone turn lifecycle',async()=>{const f=await fixture(),db=await f.host.readDatabase();f.setBusy(true);const input={contextKey:db.contextKey,expectedRevision:db.revision,operationId:'during-turn',changes:[change(2)],schema,source:{kind:'phone',lifecycle:'turn-prepare'}};await assert.rejects(f.host.commitDatabase(input),/generation busy/);const bridge=f.host.createPhoneDatabaseBridge();await assert.rejects(async()=>bridge.commitLifecycle({...input,source:{kind:'phone',lifecycle:'state'}}),e=>e.code==='DATABASE_CAPABILITY');const result=await bridge.commitLifecycle(input);assert.equal(result.state.tables.TEST_DATABASE.one.values.value,2);});

test('real Matrix host initializes phone from form rows and transfers against the same canonical balances',async()=>{const f=await fixture();const {PHONE_DATABASE_SCHEMAS,readPhoneDatabaseProfile,createPhoneDatabaseStorage}=await import('../engine/phone-database.mjs');const {createPhoneService}=await import('../phone-core.mjs');const before=await f.host.readDatabase();await f.host.commitDatabase({contextKey:before.contextKey,expectedRevision:before.revision,operationId:'tisya-native-fixture',schema:PHONE_DATABASE_SCHEMAS,changes:[
 {tableId:'T_STATIC_WORLDS',recordId:'w',values:{name:'数据库世界'}},
 {tableId:'T_CHAR_DOSSIER',recordId:'p',values:{name:'本人'}},
 {tableId:'T_SYS_ENTITIES',recordId:'p',values:{kind:'character',origin_record_ref:'origin-p'}},
 {tableId:'M_FIELD_REFERENCES',recordId:'origin-p',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'p',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'p',reference_kind:'record',resolution_status:'resolved'}},
 {tableId:'T_STATIC_ITEMS_SKILLS',recordId:'coin',values:{name:'银元',category:'currency'}},
 {tableId:'T_DYN_CURRENCY_BALANCES',recordId:'bank',values:{owner_ref:'p',currency_ref:'coin',balance:100}},
 {tableId:'T_DYN_CURRENCY_BALANCES',recordId:'cash',values:{owner_ref:'p',currency_ref:'coin',balance:0}},
 {tableId:'X_PHONE_WORLD_CONFIG',recordId:'tisya-world-phone',values:{world_ref:'w',apps:['wallet'],currency_ref:'coin'}}]});const service=createPhoneService({seed:{accounts:{me:{name:'本人',role:'self'}},documents:[]},contextKey:chatKey(f.ctx),storage:createPhoneDatabaseStorage({database:f.host.createPhoneDatabaseBridge(),contextKey:chatKey(f.ctx)})});await service.init();const p=readPhoneDatabaseProfile((await f.host.readDatabase()).state,{worldId:'w',entityId:'p'});await service.initLife(p);await service.dispatchLife({id:'actual-transfer',type:'wallet.transfer',from:'bank',to:'cash',amount:125},{expectedRevision:service.getState().revision});const after=await f.host.readDatabase();assert.equal(after.state.tables.T_DYN_CURRENCY_BALANCES.bank.values.balance,98.75);assert.equal(after.state.tables.T_DYN_CURRENCY_BALANCES.cash.values.balance,1.25);assert.equal(Object.keys(after.state.tables.X_FIN_TRANSACTIONS).length,2);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);});

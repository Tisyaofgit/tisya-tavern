import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneService,importPhone} from '../phone-core.mjs';
import {PHONE_TURN_KEY,phoneSource} from '../phone-turn-host.js';
import {chatKey,NS} from '../engine/controller.mjs';
import {currentPhoneHost,matrixMemoryStorage} from './fixtures/phone-host-current.mjs';
import {readPhoneDatabaseProfile} from '../engine/phone-database.mjs';
import {seed,profile,setup,dispatch,cash,raw} from './fixtures/phone-life-host.mjs';

test('current database keeps life uninitialized until an explicit normalized profile is applied',async()=>{
  const {service}=await setup();assert.equal(service.readLife(),null);assert.equal('life' in JSON.parse(service.export()),false);
  const domain=await service.initLife(profile());assert.equal(cash(domain.state),100000);assert.equal(domain.state.social.posts.length,0);
  assert.equal(domain.state.identity.name,'本人');assert.equal(importPhone(service.export()).life.bindingKey,domain.bindingKey);
});

test('current media origin follows verified native branches and cold reopen without metadata copies',async()=>{
    const parent={chatId:'life-parent',characterId:7,groupId:null,chatMetadata:{},chat:[]},key=chatKey(parent),disk=matrixMemoryStorage();
    const make=async c=>{const db=await currentPhoneHost({context:c,storage:disk,profile:profile()}),service=createPhoneService({seed,contextKey:chatKey(c),storage:db.phoneStorage});await service.init();return service;};
    const source=await make(parent);await source.initLife(profile());
    await source.dispatchLife({id:'tisya-media-song',type:'music.song.add',song:{id:'song',title:'录音',artist:'本人',audioId:'original-audio'}},{expectedRevision:source.getState().revision});
    await source.prepareTurn({chatKey:key,requestId:'tisya-media-r1',anchorUid:'tisya-media-user'});
    const message={is_user:false,mes:raw('tisya-media-r1',['tisya-media-song']),extra:{tisya_engine:{uid:'tisya-media-assistant'}}},origin=phoneSource(message);
    await source.acceptTurn({chatKey:key,requestId:'tisya-media-r1',...origin});
    parent.chat.push({is_user:true,mes:'继续',extra:{tisya_engine:{uid:'tisya-media-user'},[PHONE_TURN_KEY]:{requests:[{requestId:'tisya-media-r1'}]}}},message);
    const copied=structuredClone(parent.chatMetadata),parentBundle=await disk.get(parent.chatMetadata[NS].chat_uid);
    const child={...parent,chatId:'life-child',chat:structuredClone(parent.chat),chatMetadata:{...copied,main_chat:parent.chatId,integrity:'tisya-native-parent-verified'}};
    const adopted=await make(child);assert.equal(adopted.getState().contextKey,chatKey(child));assert.equal(adopted.readLife().mediaOriginContextKey,key);assert.equal(adopted.snapshot(origin.sourceId).life.mediaOriginContextKey,key);
    assert.equal(adopted.getState().requests['tisya-media-r1'].lifeSnapshot.life.mediaOriginContextKey,key);assert.equal(adopted.readLife().state.media.songs[0].audioId,'original-audio');
    const nested={...child,chatId:'life-grandchild',chatMetadata:{...structuredClone(child.chatMetadata),main_chat:child.chatId,integrity:'tisya-native-child-verified'}};const grandchild=await make(nested);assert.equal(grandchild.readLife().mediaOriginContextKey,key);
    const cold=await make(child);assert.equal(cold.readLife().mediaOriginContextKey,key);assert.equal(parent.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(await disk.get(parent.chatMetadata[NS].chat_uid),parentBundle);
});

test('ordinary archive import cannot borrow another chat media namespace',async()=>{
  const {service}=await setup();await service.initLife(profile());const before=service.export(),altered=JSON.parse(before);
  const change=value=>{if(!value||typeof value!=='object')return;if(value.format==='tisya.phone-life/1')value.mediaOriginContextKey='another-chat';for(const v of Object.values(value))change(v);};change(altered);
  assert.doesNotThrow(()=>importPhone(altered));
  await assert.rejects(service.import(altered),/媒体原件属于另一聊天来源/);assert.equal(service.export(),before);
  const empty=await setup();await assert.rejects(empty.service.import(altered),/媒体原件属于另一聊天来源/);assert.equal(empty.service.readLife(),null);
});

test('real payment is one serialized commit, exact-id replay is free, stale caller cannot overwrite it',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'cart-1','cart.add',{productId:'book'});
  const quote=await dispatch(service,'quote-1','order.quote',{kind:'shop',payment:'balance',placeId:'home'}),oldRevision=service.getState().revision,action={id:'pay-1',type:'order.checkout',kind:'shop',quoteId:quote.result.quoteId};
  const first=await service.dispatchLife(action,{expectedRevision:oldRevision});assert.equal(cash(first.state),99900);assert.equal(first.state.inventory.length,0);
  const replay=await service.dispatchLife(action,{expectedRevision:oldRevision});assert.equal(replay.result.replayed,true);assert.equal(replay.revision,first.revision);
  await assert.rejects(service.dispatchLife({id:'stale-1',type:'cart.add',productId:'book'},{expectedRevision:oldRevision}),/进度已变化/);
  assert.equal(cash(service.readLife().state),99900);assert.equal(service.getState().actions.filter(a=>a.kind==='life').length,3);
});

test('persistence failure keeps financial state, journal, pending list and original archive intact',async()=>{
  const f=await setup();await f.service.initLife(profile());await dispatch(f.service,'cart-f','cart.add',{productId:'book'});
  const before=f.service.export(),saved=JSON.stringify(await f.saved());f.setFail(true);
  await assert.rejects(dispatch(f.service,'pay-f','order.checkout',{kind:'shop',payment:'balance',placeId:'home'}),/disk failure/);
  assert.equal(f.service.export(),before);assert.equal(JSON.stringify(await f.saved()),saved);
});

test('role/world binding switch refuses reseeding; style and application changes preserve all transactions',async()=>{
  const {service,database}=await setup();await service.initLife(profile());await dispatch(service,'transfer-1','wallet.transfer',{to:'person-b',amount:50});
  const original=service.readLife(),before=await database.snapshot(),config=Object.entries(before.state.tables.X_PHONE_WORLD_CONFIG).find(([,row])=>row.values.world_ref==='test-world')[0];
  await database.host.commitDatabase({contextKey:before.contextKey,expectedRevision:before.revision,operationId:'tisya-phone-style-form-edit',changes:[{tableId:'T_STATIC_WORLDS',recordId:'test-world',values:{name:'世界新显示名'}},{tableId:'X_PHONE_WORLD_CONFIG',recordId:config,values:{theme_background:'#123456',theme_accent:'#abcdef',apps:['wallet','album'],appNames:{wallet:'新钱包名称'}}}]});await service.refresh();assert.equal(cash(service.readLife().state),99950);assert.equal(service.readLife().world.theme.background,'#123456');
  assert.deepEqual(service.readLife().initialization,original.initialization);
  assert.equal(service.readLife().world.name,'世界新显示名');assert.equal(service.readLife().bindingKey,original.bindingKey);assert.equal(service.readLife().state.config.appNames.wallet,'新钱包名称');
  const restored=importPhone(service.export());assert.equal(restored.life.world.name,'世界新显示名');assert.deepEqual(restored.life.initialization,original.initialization);
  const current=readPhoneDatabaseProfile((await database.snapshot()).state,{worldId:'test-world',entityId:'person-a'});await service.initLife(current);assert.equal(cash(service.readLife().state),99950);
  await assert.rejects(service.initLife({database:true,worldId:'other-world',entityId:'person-a'}),/所选表单世界或角色/);
  await assert.rejects(dispatch(service,'disabled','social.publish',{text:'不可发'}),/未开放/);
  const beforeSwitch=service.export();await assert.rejects(service.initLife({database:true,worldId:'test-world',entityId:'other-person'}),/所选表单世界或角色/);assert.equal(service.export(),beforeSwitch);
});

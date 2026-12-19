import test from 'node:test';
import assert from 'node:assert/strict';
import {importPhone} from '../phone-core.mjs';
import {chatKey} from '../engine/controller.mjs';
import {profile,setup,dispatch,cash,frozenView,prepare,accept} from './fixtures/phone-life-host.mjs';

test('prepared native turn freezes life mutations and captures actual already-paid facts',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'transfer-2','wallet.transfer',{to:'person-b',amount:50});
  const turn=await prepare(service);const context=JSON.parse(turn.messages[1].content);
  assert.equal(context.actions[0].alreadyApplied,true);assert.equal(context.life.wallet.accounts[0].balance,99950);
  await assert.rejects(dispatch(service,'later','wallet.transfer',{to:'person-b',amount:50}),/正在收发/);
});

test('next-turn cannot pay or borrow for user, failed batch never consumes pending actions',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'cart-bad','cart.add',{productId:'book'});await prepare(service);
  const before=service.export();await assert.rejects(accept(service,{updates:[{type:'wallet.transfer',amount:10,to:'person-b'}]}),/不能代用户/);
  assert.equal(service.export(),before);assert.equal(service.getState().actions[0].status,'sent');
});

test('next-turn resolves invited person contacts without requiring a social account',async()=>{
  const {service}=await setup();await service.initLife(profile({}, {accounts:[{id:'main',name:'主账号',handle:'main',owned:true}]}));
  await dispatch(service,'calendar-contact','calendar.add',{title:'约见对方',day:10,minute:600,placeId:'home',participantId:'person-b'});
  const turn=await prepare(service),life=JSON.parse(turn.messages[1].content).life;
  assert.equal(life.calendar[0].participantId,'person-b');assert.deepEqual(life.contacts,[{id:'person-b',name:'对方'}]);
  assert.equal(life.social.accounts.some(a=>a.personId==='person-b'),false);
  assert.deepEqual(life.world,{id:'test-world',name:'有来源的世界',currency:{name:'银元',symbol:'¤',minorUnits:2}});assert.equal('catalog' in life.world,false);
});

test('delivery and story-time feedback freeze with original source; later changes cannot rewrite it',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'cart-del','cart.add',{productId:'book'});await dispatch(service,'pay-del','order.checkout',{kind:'shop',payment:'balance',placeId:'home'});
  const orderId=service.readLife().state.commerce.orders[0].id;await prepare(service);await accept(service,{updates:[{type:'order.advance',orderId},{type:'world.advance',minutes:60}]});
  const frozen=service.snapshot('uid-a:candidate-a');assert.equal(frozen.life.state.commerce.orders[0].status,'shipped');assert.equal(frozen.life.state.clock.totalMinutes,60);
  await dispatch(service,'after-transfer','wallet.transfer',{to:'person-b',amount:50});
  assert.equal(cash(service.readLife().state),99850);assert.equal(cash(service.snapshot('uid-a:candidate-a').life.state),99900);
  assert.deepEqual(service.snapshot('uid-a:candidate-a'),frozen);assert.equal(importPhone(service.export()).life.state.clock.totalMinutes,60);
});

test('reroll restores captured life boundary, detaches later local transactions, and keeps old frozen result',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'before-turn','wallet.transfer',{to:'person-b',amount:100});await prepare(service);await accept(service,{updates:[{type:'world.advance',minutes:60}]});
  const old=service.snapshot('uid-a:candidate-a');await dispatch(service,'abandoned-transfer','wallet.transfer',{to:'person-b',amount:500});
  await service.prepareTurn({chatKey:service.getState().contextKey,replayRequestId:'r1'});await accept(service,{sourceId:'uid-a:candidate-b',updates:[{type:'world.advance',minutes:120}]});
  assert.equal(cash(service.readLife().state),99900);assert.equal(service.readLife().state.clock.totalMinutes,120);
  assert.equal(service.getState().actions.find(a=>a.id==='abandoned-transfer').status,'detached');assert.deepEqual(frozenView(service.snapshot('uid-a:candidate-a')),frozenView(old));
  assert.equal(importPhone(service.export()).life.state.clock.totalMinutes,120);
});

test('native history truncation restores life before removed reply while preserving its snapshot',async()=>{
  const {service}=await setup();await service.initLife(profile());await dispatch(service,'before-history','wallet.transfer',{to:'person-b',amount:100});await prepare(service);const first=await accept(service,{updates:[{type:'world.advance',minutes:60}]});
  await dispatch(service,'after-history','wallet.transfer',{to:'person-b',amount:500});await prepare(service,'r2');await accept(service,{requestId:'r2',sourceId:'uid-b:candidate-a',updates:[{type:'world.advance',minutes:120}]});
  const oldSecond=service.snapshot('uid-b:candidate-a');await service.reconcile({chatKey:service.getState().contextKey,sources:[first]});
  // The later local action precedes the removed assistant source and remains at
  // that user's captured boundary; model consequences from the removed reply do not.
  assert.equal(service.readLife().state.clock.totalMinutes,60);assert.equal(cash(service.readLife().state),99400);
  assert.deepEqual(frozenView(service.snapshot('uid-b:candidate-a')),frozenView(oldSecond));assert.equal(importPhone(service.export()).life.state.clock.totalMinutes,60);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountJourneyMailbox} from '../journey-mail/view.mjs';

const settle=()=>new Promise(resolve=>setTimeout(resolve,0));

function fixture(initialView){
  const win=new Window({url:'https://tisya.test/'});
  const {document}=win;
  const host=document.createElement('main');
  document.body.append(host);
  const state={paper:'vellum',contacts:[{id:'c',name:'同行人'}],traveler:{id:'u',name:'行旅者'},
    fonts:{defaultId:'default-font',byRole:{c:'role-font'}},prefs:{},inventory:{},outbox:[],
    inbox:[{id:'l',who:'c',whoName:'同行人',title:'一道回音',text:'向你问好。',stamp:'秋日',read:false,gift:true,openingText:'筒盖轻响。'}],
    plays:[{id:'e',title:'同游',floor:7,text:'旧时同游。'}]};
  const calls=[],fontLoads=[],errors=[];
  const service={read:async()=>structuredClone(state),command:async(action,payload)=>{
    calls.push({action,payload});
    if(action==='markRead')state.inbox[0].read=true;
    if(action==='settings')Object.assign(state,payload);
    if(action==='send')state.outbox.unshift({...payload,text:payload.body,id:'sent'});
    if(action==='claim')state.inventory.l={letterId:'l',ownerId:'u',name:'青瓷',description:'釉面的裂纹',effect:'纪念',quantity:1};
  }};
  const fonts={list:()=>({rows:[{id:'role-font',name:'角色字迹'},{id:'default-font',name:'默认字迹'}]}),
    load:async(row)=>{fontLoads.push(row.id);return {family:'LoadedPen'};}};
  const box=mountJourneyMailbox(document,host,{service,fonts,initialView,onError:e=>errors.push(e)});
  const query=selector=>host.querySelector(selector);
  const click=async(action)=>{const node=query('[data-mail="'+action+'"]');assert.ok(node,action);node.click();await settle();};
  const change=async(selector,value)=>{const field=query(selector);assert.ok(field,selector);
    if(field.type==='checkbox')field.checked=value;else field.value=value;
    field.dispatchEvent(new win.Event('change',{bubbles:true}));await settle();};
  const finish=async()=>{box.dispose();await win.happyDOM.abort();assert.deepEqual(errors,[]);};
  return {host,state,box,click,change,query,calls,fontLoads,finish};
}

test('host letters use workshop faces, blind claims and archived sources',async()=>{
  const {host,box,click,query,calls,fontLoads,finish}=fixture();
  await box.ready;await click('open');assert.deepEqual(fontLoads,['role-font']);
  assert.equal(query('[role="tooltip"]'),null);assert.equal(host.textContent.includes('釉面的裂纹'),false);
  await click('claim');let modal=query('dialog[open]');assert.ok(modal);
  const tip=modal.querySelector('[role="tooltip"]');
  assert.ok(!modal.querySelector('.tisya-journey-mail-item-card > p'));
  assert.equal(tip.hidden,true);await click('item-effect');assert.equal(tip.hidden,false);
  assert.match(tip.textContent,/釉面的裂纹.*纪念/);assert.match(modal.querySelector('.tisya-journey-mail-opening').textContent,/筒盖轻响/);
  await click('dismiss-reward');await click('claim');await click('dismiss-reward');
  assert.equal(calls.filter(row=>row.action==='claim').length,1);
  await click('bag');assert.match(host.textContent,/青瓷/);await click('archive-open');
  assert.ok(!query('[data-mail="claim"]'));await click('eggs');await click('play');assert.match(host.textContent,/旧时同游/);
  await finish();
});

test('paper settings and anonymous reply use the scoped mailbox service',async()=>{
  const {box,click,change,query,calls,state,fontLoads,finish}=fixture();
  await box.ready;
  await change('[data-mail-field="paper"]','letter');assert.equal(state.paper,'letter');
  await click('open');await click('reply');await change('[data-mail-field="body"]','留给你的回音。');
  await change('[data-mail-field="anonymous"]',true);await click('send');
  const sent=calls.find(c=>c.action==='send').payload;assert.match(sent.clientId,/^[a-f0-9-]{36}$/i);assert.equal(sent.reply,'l');assert.equal(sent.anonymous,true);
  await click('open');assert.match(query('.tisya-journey-mail-sign').textContent,/佚名/);
  assert.equal(fontLoads.includes('default-font'),false);
  await finish();
});

test('changing to an empty world shows no previous letters or inventory',async()=>{
  const {box,state,host,finish}=fixture();
  await box.ready;state.inbox=[];state.outbox=[];state.plays=[];state.contacts=[];
  await box.refresh();
  assert.match(host.textContent,/还没有来信/);assert.ok(!host.textContent.includes('一道回音'));
  await finish();
});

test('the world extension settings expose independently validated delivery and enclosure chances',async()=>{
  const {box,query,change,state,calls,finish}=fixture('settings');
  await box.ready;
  const letter='[data-mail-pref="letterChance"]',gift='[data-mail-pref="giftChance"]';
  assert.equal(query(letter).value,'20');assert.equal(query(gift).value,'10');
  await change(letter,'0');await change(gift,'100');
  assert.equal(state.prefs.letterChance,0);assert.equal(state.prefs.giftChance,100);
  await change(letter,'101');await change(gift,'9.5');await change(letter,'');
  assert.equal(calls.length,2);
  await finish();
});

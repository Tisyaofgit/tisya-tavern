import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountJourneyMailbox} from '../journey-mail/view.mjs';

const settle=()=>new Promise(resolve=>setTimeout(resolve,0));

function fixture(initialView,mediaAtlas){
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
    if(action==='event')state.inbox.find(m=>m.id===payload.id).eventRecorded=true;
    if(action==='settings')Object.assign(state,{...payload,prefs:{...state.prefs,...payload.prefs}});
    if(action==='send')state.outbox.unshift({...payload,text:payload.body,id:'sent'});
    if(action==='claim')state.inventory.l={itemRef:'coin',letterId:'l',ownerId:'u',name:'青瓷',description:'釉面的裂纹',effect:'纪念',quantity:1};
  }};
  const fonts={list:()=>({rows:[{id:'role-font',name:'角色字迹'},{id:'default-font',name:'默认字迹'}]}),
    load:async(row)=>{fontLoads.push(row.id);return {family:'LoadedPen'};}};
  const box=mountJourneyMailbox(document,host,{mediaAtlas,service,fonts,initialView,onError:e=>errors.push(e)});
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
  assert.equal(query('[data-mail-field="paper"],[data-mail="settings"],.tisya-journey-mail-settings'),null);
  await click('open');await click('reply');await change('[data-mail-field="body"]','留给你的回音。');
  await change('[data-mail-field="anonymous"]',true);await click('send');
  const sent=calls.find(c=>c.action==='send').payload;assert.match(sent.clientId,/^[a-f0-9-]{36}$/i);assert.equal(sent.reply,'l');assert.equal(sent.anonymous,true);
  await click('open');assert.match(query('.tisya-journey-mail-sign').textContent,/匿名/);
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
  assert.equal(query('.tisya-journey-mail-sheet,.tisya-journey-mail-nav'),null);
  await change('[data-mail-field="paper"]','letter');assert.equal(state.paper,'letter');

  const letter='[data-mail-pref="letterChance"]',gift='[data-mail-pref="giftChance"]';
  assert.equal(query(letter).value,'25');assert.equal(query(gift).value,'5');
  await change(letter,'0');await change(gift,'100');
  assert.equal(state.prefs.letterChance,0);assert.equal(state.prefs.giftChance,100);
  await change(letter,'101');await change(gift,'9.5');await change(letter,'');
  assert.equal(calls.length,3);
  await finish();
});

for(const [kind,action,recorded] of [['notice','记下通知','已记下通知'],['work','接受委托','已接受委托']]){
  test('handling '+kind+' mail is explicit, idempotent and archived read-only',async()=>{
    const {box,state,host,click,query,calls,finish}=fixture();
    state.inbox[0].eventType=kind;
    await box.ready;await box.refresh();await click('open');
    assert.equal(query('[data-mail="event"]').textContent,action);
    assert.equal(calls.filter(c=>c.action==='event').length,0);
    await click('event');
    const handled=query('[data-mail="event"]');
    assert.equal(handled.textContent,recorded);assert.ok(handled.disabled);
    await click('event');
    assert.deepEqual(calls.filter(c=>c.action==='event'),[{action:'event',payload:{id:'l'}}]);
    await click('atlas');await click('archive-open');
    assert.equal(query('[data-mail="event"]'),null);assert.ok(host.textContent.includes(recorded));
    await finish();
  });
}

test('observer sees the public endpoints and can inspect a delivered NPC gift without acting',async()=>{
  const {state,box,host,click,query,fontLoads,calls,finish}=fixture();
  Object.assign(state.inbox[0],{senderName:'匿名',recipientName:'收件人乙',senderId:'c',observer:true,eventType:'work',giftPending:true});
  await box.ready;await box.refresh();await click('open');
  assert.match(host.textContent,/匿名 寄给 收件人乙/);assert.match(host.textContent,/随信物等待归档/);
  assert.ok(!host.textContent.includes('同行人'));assert.deepEqual(fontLoads,[]);
  for(const action of ['event','reply','claim','inspect-gift'])assert.equal(query('[data-mail="'+action+'"]'),null);
  state.inbox[0].giftPending=false;
  state.inventory.l={itemRef:'coin',letterId:'l',ownerId:'乙',name:'印章',description:'青石',effect:'盖印',quantity:1};
  await box.refresh();await click('inspect-gift');assert.ok(query('dialog[open]'));
  assert.deepEqual(calls,[]);await click('dismiss-reward');await click('bag');assert.ok(!host.textContent.includes('印章'));
  await finish();
});
test('settings independently bind real endpoints and anonymous public signatures',async()=>{
  const {box,query,change,state,finish}=fixture('settings');await box.ready;
  for(const key of ['senderId','recipientId'])assert.equal(query('[data-mail-pref="'+key+'"]').value,'');
  await change('[data-mail-pref="senderId"]','c');await change('[data-mail-pref="recipientId"]','u');
  await change('[data-mail-pref="anonymousSender"]',true);await change('[data-mail-pref="anonymousRecipient"]',true);
  assert.deepEqual(state.prefs,{senderId:'c',recipientId:'u',anonymousSender:true,anonymousRecipient:true});
  await finish();
});

test('mail uses scoped identities and hides anonymous artwork even when names match',async()=>{
 const media={contextKey:'A',targets:[{entity:'c',label:'同行人'},{entity:'b',label:'同行人'}],
  rows:[{id:'one',entity_ref:'c',media_use:'avatar',url:'https://tisya.test/c.png'}]};
 const f=fixture('list',{request:async()=>{},view:()=>media});
 await f.box.ready;
 f.state.contextKey='A';await f.box.refresh();
 assert.equal(f.query('.tisya-journey-mail-monogram img').getAttribute('src'),'https://tisya.test/c.png');
 f.state.inbox[0].anonymous=true;await f.box.refresh();
 assert.equal(f.query('img'),null);
 f.state.inbox[0].anonymous=false;media.contextKey='B';await f.box.refresh();
 assert.equal(f.query('img'),null);
 await f.finish();
});
test('gift artwork requires an unambiguous registered item and allowed media conditions',async()=>{
 const {mailArtwork}=await import('../journey-mail/media.mjs');
 const media={contextKey:'A',targets:[{entity:'token',table:'T_STATIC_ITEMS_SKILLS',origin_record_id:'coin'}],
  rows:[{id:'r',entity_ref:'token',media_use:'portrait',url:'coin.webp',trigger_condition:'found'}]};
 const image=()=>mailArtwork(media,'A',{itemRef:'coin'});
 assert.equal(image(),'');
 media.conditions={r:{state:'matched'}};assert.equal(image(),'coin.webp');
 media.targets.push({...media.targets[0],entity:'other'});assert.equal(image(),'');
});
test('a claimed gift shows the bound illustration with the original description and effects',async()=>{
 const media={contextKey:'A',targets:[{entity:'token',table:'T_STATIC_ITEMS_SKILLS',origin_record_id:'coin'}],
  rows:[{id:'r',entity_ref:'token',media_use:'portrait',url:'https://tisya.test/coin.webp'}]};
 const f=fixture('list',{request:async()=>{},view:()=>media});
 await f.box.ready;f.state.contextKey='A';await f.box.refresh();
 await f.click('open');assert.equal(f.query('.tisya-journey-mail-item-slot img'),null);
 await f.click('claim');
 const img=f.query('dialog .tisya-journey-mail-item-slot img');
 assert.equal(img.getAttribute('alt'),'青瓷');
 assert.equal(img.getAttribute('src'),'https://tisya.test/coin.webp');
 await f.click('item-effect');assert.match(f.query('[role="tooltip"]').textContent,/釉面的裂纹.*纪念/);
 await f.finish();
});

test('写信时后台刷新保留正在编辑的输入框和草稿',async()=>{
  const {box,query,click,change,finish}=fixture();
  await box.ready;await click('compose');
  const body=query('[data-mail-field="body"]');
  await change('[data-mail-field="body"]','没有落笔的后半句');
  await box.refresh();assert.equal(query('[data-mail-field="body"]'),body);
  assert.equal(body.value,'没有落笔的后半句');await finish();
});

test('rapid settings changes survive a slow first save and stay in the original scope',async()=>{
 const win=new Window(),root=win.document.body;
 let release;
 const first=new Promise(resolve=>{release=resolve;});
 const state={contacts:[],traveler:{id:'u'},prefs:{letterChance:0,giftChance:0},fonts:{byRole:{}},paper:'vellum'};
 const calls=[];
 const service={read:async()=>structuredClone(state),command:async(action,patch)=>{
   calls.push(patch);if(calls.length===1)await first;
   Object.assign(state.prefs,patch.prefs);
   return structuredClone(state);
 }};
 const box=mountJourneyMailbox(win.document,root,{service,initialView:'settings'});
 await box.ready;
 const edit=(key,n)=>{const field=root.querySelector('[data-mail-pref="'+key+'"]');field.value=n;field.dispatchEvent(new win.Event('change',{bubbles:true}));};
 edit('letterChance',85);edit('giftChance',77);
 await settle();assert.equal(calls.length,1);
 release();await settle();await box.settled?.();
 assert.deepEqual(state.prefs,{letterChance:85,giftChance:77});
 assert.equal(box.settingsReport().pending,0);
 assert.equal(box.settingsReport().queued,1);
 assert.equal(box.settingsReport().saved,2);
 assert.equal(box.requestLeave().allowed,true);
 box.dispose();await win.happyDOM.abort();
});

test('a context switch cancels queued settings instead of writing into another chat',async()=>{
 const win=new Window(),root=win.document.body;
 let reject,calls=0;
 const service={read:async()=>({contacts:[],traveler:{id:'u'},prefs:{},fonts:{byRole:{}},paper:'vellum'}),
   command:()=>{calls++;return new Promise((_,fail)=>{reject=fail;});}};
 const box=mountJourneyMailbox(win.document,root,{service,initialView:'settings'});
 await box.ready;
 for(const node of root.querySelectorAll('input[type="number"]')){
   node.value='88';node.dispatchEvent(new win.Event('change',{bubbles:true}));
 }
 assert.equal(box.requestLeave().allowed,false);
 await settle();reject(Object.assign(Error('聊天已变化'),{code:'MAIL_CONTEXT_CHANGED'}));
 assert.equal(await box.confirmLeave(),false);
 assert.equal(calls,1);assert.equal(box.settingsReport().error,'MAIL_SETTINGS_SAVE_FAILED');
 assert.equal(box.settingsReport().pending,0);
 assert.equal(root.querySelector('input'),null);
 box.dispose();await win.happyDOM.abort();
});

test('settings remain editable before binding, independently of mail actions',async()=>{
 const {host,state,box,query,change,finish}=fixture('settings');
 state.canWrite=false;state.traveler.id='';
 await box.ready;await box.refresh();
 assert.match(host.textContent,/自动保存到当前聊天/);
 assert.equal(host.querySelectorAll('input:disabled,select:disabled').length,0);
 await change('[data-mail-field="paper"]','letter');
 await change('[data-mail-pref="speed"]','slow');
 query('[data-mail-pref="anonymousSender"]').click();await box.settled();
 assert.equal(state.paper,'letter');assert.equal(state.prefs.speed,'slow');assert.equal(state.prefs.anonymousSender,true);
 await finish();
});

test('settings enable switch survives redraw, leaves delivery parameters editable and has no paper skin',async()=>{
 const {box,host,state,query,change,finish}=fixture('settings');
 try{
  await box.ready;
  const toggle='[data-mail-pref=enabled]';
  assert.equal(host.querySelector('.tisya-config-header '+toggle).checked,true);
  await change(toggle,false);
  assert.equal(state.prefs.enabled,false);
  await change('[data-mail-pref=letterChance]',71);
  assert.equal(query(toggle).checked,false);
  await change(toggle,true);
  assert.equal(query('[data-mail-pref=letterChance]').value,'71');
  assert.equal(state.prefs.enabled,true);
 }finally{await finish()}
});

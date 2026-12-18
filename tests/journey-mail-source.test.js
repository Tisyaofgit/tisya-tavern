import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {readFileSync} from 'node:fs';
import {initializeState} from '../engine/materials.mjs';
import {chatKey} from '../engine/controller.mjs';
import {createJourneyMailSource} from '../journey-mail-source.js';
import {safeDataInspection} from '../inspection-report.js';

const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
const envelope=extra=>'<reply><anchor phase="before"/><title>渡口|白天|测试|渡口</title><body>1 风起。</body><anchor phase="after"/><extra>'+extra+'</extra><cells/><vars/><archive/><actions/></reply>';
test('信箱按当前采纳楼层公开摘录，隐藏的机务正文、弃选版本、收件人和未认证的礼物均不投递',async()=>{
 const w=new Window(),ctx={name1:'旅人',characterId:1,chatId:'c',chatMetadata:{},chat:[]};
 try{
  const state=initializeState(catalog,{world_ref:'w',branch_ref:'main',session_ref:'c'});
  const source=createJourneyMailSource({document:w.document,getContext:()=>ctx});
  const ctxKey=chatKey(ctx),db={state,contextKey:ctxKey};
  const raw=envelope('<letter title="问安" from="一名旅人" reply-to="first">昨夜月明。<gift item-ref="hidden" opening="封藏"/></letter><theater title="月">旧正文。</theater>');
  const m={extra:{tisya_engine:{uid:'m1'}},mes:raw,swipes:[raw,envelope('<letter>不选这封。</letter>')]};
  ctx.chat.push(m,{is_user:true,mes:envelope('<letter>用户不发奖。</letter>'),extra:{tisya_engine:{uid:'u'}}},
   {mes:envelope('<letter to="别人">私函。</letter>'),extra:{tisya_engine:{uid:'m2'}}},
   {mes:envelope('<letter anonymous="true" from="不可见署名">一条匿名书信。</letter>'),extra:{tisya_engine:{uid:'m3'}}});
  const first=await source.read(db);
  assert.equal(first.inbox.length,2);assert.equal(first.plays[0].floor,1);
  assert.equal(first.inbox[1].text,'昨夜月明。');assert.equal(first.inbox[1].reply,'first');assert.equal(first.inbox[1].gift,undefined);
  assert.equal(first.inbox[0].whoName,'佚名');assert.ok(!JSON.stringify(first).includes('封藏'));
  m.mes=envelope('<letter>候选草稿。</letter>');m.extra.tisya_engine.pending_sha256='preview';m.extra.tisya_engine.pending_previous={text:raw,role:'assistant'};
  assert.equal((await source.read(db)).inbox[1].id,first.inbox[1].id);
  delete m.extra.tisya_engine.pending_sha256;assert.equal((await source.read(db)).plays.length,0);
  const diag=safeDataInspection({mail:source.diagnostic()}).journeyMail;assert.ok(!JSON.stringify(diag).includes('私函'));assert.equal(diag.letters,2);
  ctx.chatMetadata={};ctx.chatId='elsewhere';assert.equal(source.diagnostic().status,'unavailable');
  await assert.rejects(source.read(db),{code:'MAIL_CONTEXT_CHANGED'});
 }finally{await w.happyDOM.abort();}
});

test('标准信件只采纳匹配的真实投递，新物须等本轮物品定义，旁观者可读且没有领物权',async()=>{
 const w=new Window(),ctx={name1:'旅人',characterId:1,chatId:'scope',chatMetadata:{},chat:[]};
 try{
  const state=initializeState(catalog,{world_ref:'w',branch_ref:'main',session_ref:'scope'});
  function put(table,id,values){(state.tables[table]??={})[id]={values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known'])),metadata:{}};}
  put('T_SYS_ENTITIES','s',{name:'兰舟',kind:'character'});put('T_SYS_ENTITIES','r',{name:'温仲',kind:'character'});
  const ctxKey=chatKey(ctx),db={state,contextKey:ctxKey},uid='letter-floor';
  const text='小窗外，雨还在下。\n【信件：匿名｜温仲】\n见字安好。\n【礼物：铜扣｜信筒＠获得物品】\n拆礼物描述：一声轻响。\n物品描述：旧衣上落下的铜扣。\n物品引用：铜扣';
  const raw=envelope(text),{sha256}=await import('../engine/common.mjs');
  ctx.chat.push({mes:raw,extra:{tisya_engine:{uid}}});
  (state.runtime.sources??={})['main/'+uid+'@1']={entry_id:uid,revision:1,branch:'main',host_message_sha256:sha256(raw)};
  let receipt=null;
  const source=createJourneyMailSource({document:w.document,getContext:()=>ctx,readEnvelope:()=>receipt});
  assert.equal((await source.read(db)).inbox.length,0);
  receipt={senderId:'s',recipientId:'r',senderLabel:'匿名',recipientLabel:'温仲',kind:'personal',gift:true,itemRef:''};
  let m=(await source.read(db)).inbox[0];
  assert.equal(m.text,'见字安好。');assert.equal(m.whoName,'匿名');assert.equal(m.recipientName,'温仲');assert(m.observer);assert(m.giftPending);assert(!m.gift);
  put('T_STATIC_ITEMS_SKILLS','other',{name:'铜扣'});assert(!(await source.read(db)).inbox[0].gift);
  put('T_STATIC_ITEMS_SKILLS','new',{name:'铜扣',usage:'扣紧衣领'});state.tables.T_STATIC_ITEMS_SKILLS.new.metadata.archive_source={entry_id:uid,source_key:'main/'+uid+'@1'};
  m=(await source.read(db)).inbox[0];assert.equal(m.gift.itemRef,'new');assert.equal(m.gift.description,'旧衣上落下的铜扣。');assert.equal(m.openingText,'一声轻响。');
  receipt={...receipt,senderLabel:'兰舟'};assert.equal((await source.read(db)).inbox.length,0);
 }finally{await w.happyDOM.abort();}
});

test('同名信头的纯信件只投递一次，保留小剧场里的引用、错配和自定义内容',async()=>{
 const {readWorldExtra}=await import('../world-extra.js');
 const {journeyMailFields}=await import('../journey-mail/fields.mjs');
 const play='<theater title="窗边">雨落窗沿。</theater>';
 const wrapped='<theater title="信件：旅人|船夫">【信件：旅人｜船夫】\n一路平安。</theater>';
 const rows=readWorldExtra(envelope(play+'\n'+wrapped)).filter(r=>r.tag);
 assert.deepEqual(rows.map(r=>r.tag),['theater','letter']);assert.equal(rows[1].mail.text,'一路平安。');
 assert.deepEqual(journeyMailFields(rows),rows);
 const titled=wrapped.replace('信件：旅人|船夫','一纸平安');
 assert.deepEqual(readWorldExtra(envelope(play+'\n'+titled)).filter(r=>r.tag).map(r=>r.tag),['theater','letter']);
 assert.equal(readWorldExtra(envelope(titled)).find(r=>r.tag).tag,'theater');
 for(const other of [wrapped.replace('旅人|','来客|'),wrapped.replace('【','他写下【'),wrapped.replace('一路','<b>一路</b>'),wrapped.replace('一路','【信件：甲|乙】\n一路')]){
  const row={tag:'theater',html:other};assert.deepEqual(journeyMailFields([row]),[row]);
 }
 for(const extra of [{ruleName:'自定义'},{nativeHosted:true}]){
  const row={tag:'theater',html:wrapped,...extra};assert.deepEqual(journeyMailFields([row]),[row]);
 }
});

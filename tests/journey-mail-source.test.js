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

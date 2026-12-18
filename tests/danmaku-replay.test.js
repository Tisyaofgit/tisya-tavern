import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountDanmakuReplay} from '../danmaku-replay.js';
test('an authorized replay uses actual times, paragraph evidence and per-feed limits. Stale playback clears text',async()=>{
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);
 let current=true,disposed=false,notify;
 const ref={tableId:'T_DYN_EXTENSION_BLOCKS',recordId:'d',snapshotId:'s'};
 const packet={contextKey:'a',dispose:()=>{disposed=true},projections:[{reference:ref,contextKey:'a',kind:'danmaku',allowed:true,value:{sourceName:'本组',sourceLimit:1,items:[
  {id:'a',atSeconds:0,text:'初始'}, {id:'b',atSeconds:6,text:'尚未来到'}, {id:'c',paragraph:2,text:'第二段'}, {id:'d',deleted:true,atSeconds:1,text:'CANARY'}
 ]}}]};
 try{
  const ui=await mountDanmakuReplay(root,{read:async()=>packet,subscribe:f=>{notify=f;return ()=>{notify=null}},assertCurrent(){if(!current)throw Error()}});
  assert.equal(disposed,true);assert.match(root.textContent,/初始/);assert.doesNotMatch(root.textContent,/尚未来到|第二段|CANARY/);
  const range=root.querySelector('input');range.value='6';range.dispatchEvent(new w.Event('input'));
  assert.match(root.textContent,/尚未来到/);assert.doesNotMatch(root.textContent,/初始|CANARY/);
  root.querySelector('[data-replay-paragraph]').click();assert.doesNotMatch(root.textContent,/第二段/);
  range.value='2';range.dispatchEvent(new w.Event('input'));assert.match(root.textContent,/第二段/);
  notify();assert.doesNotMatch(root.textContent,/第二段|尚未来到|本组/);ui.dispose();assert.equal(notify,null);
 }finally{w.close()}
});
test('late replay after a candidate switch still releases its projection',async()=>{
 const win=new Window(),root=win.document.createElement('div');win.document.body.append(root);let released=false;
 try{
  const ui=await mountDanmakuReplay(root,{read:async()=>({dispose(){released=true}}),assertCurrent(){throw Error('closed')}});
  assert.equal(released,true);assert.ok(!root.querySelector('input'));ui.dispose();
 }finally{win.close()}
});

import {replayFeeds,visibleDanmaku} from '../danmaku-replay.js';
import {safeDanmakuInspection,safeDataInspection} from '../inspection-report.js';
const projection=(id,items,extra={})=>({kind:'danmaku',allowed:true,contextKey:'k',reference:{tableId:'T_DYN_EXTENSION_BLOCKS',recordId:id,snapshotId:'s'},value:{sourceName:'观众席',sourceGroup:id,items,...extra}});
test('two views share a cursor, rewind removes future rows and source changes choose a usable axis',async()=>{
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);
 const packet={contextKey:'k',projections:[
  projection('a',[{id:'x',text:'<img src=x>',atSeconds:0},{id:'y',text:'来了',atSeconds:2,author:'沐'},{id:'f',text:'CANARY_FUTURE',atSeconds:10}]),
  projection('b',[{id:'p',text:'换段',paragraph:1},{id:'d',text:'CANARY_DELETED',deleted:true,paragraph:1}]),
  projection('c',[{id:'z',text:'CANARY_LIMIT',atSeconds:0}],{sourceLimit:0})
 ]};
 try{
  const ui=await mountDanmakuReplay(root,{read:async()=>packet,assertCurrent(){}});
  const byLabel=s=>[...root.querySelectorAll('button')].find(b=>b.textContent===s);
  const scrub=root.querySelector('input'),filter=root.querySelector('select');
  scrub.value='2';scrub.dispatchEvent(new w.Event('input'));byLabel('直播间').click();
  assert.match(root.textContent,/来了/);assert(!root.querySelector('img'));assert.equal(scrub.value,'2');
  assert.doesNotMatch(root.textContent,/CANARY/);
  root.querySelector('.tisya-danmaku-log button').click();assert.equal(scrub.value,'0');
  assert.doesNotMatch(root.textContent,/来了/);
  byLabel('投影屏').click();assert.equal(root.querySelector('.tisya-danmaku-log').childElementCount,0);
  filter.value='1';filter.dispatchEvent(new w.Event('change'));assert.match(root.textContent,/换段/);
  assert.equal(scrub.getAttribute('aria-label'),'正文段号');assert.doesNotMatch(root.textContent,/CANARY|来了/);
  byLabel('播放').click();ui.dispose();assert.equal(root.textContent,'');
 }finally{w.close()}
});
test('per-source limits span blocks, not names. The 35s boundary is inclusive and zero is meaningful',()=>{
 const p=(id,t)=>projection(id,[{id,atSeconds:t,text:id}],{sourceGroup:'a',sourceLimit:1});
 const {feeds,unplaced}=replayFeeds({contextKey:'k',projections:[p('late',5),p('early',0),projection('b',[{id:'b',atSeconds:0,text:'other'},{id:'u',text:'unplaced'}])]});
 assert.equal(unplaced,1);assert.equal(feeds.length,2);
 const at=t=>visibleDanmaku(feeds,'time',t).map(r=>r.text);
 assert.deepEqual(at(35),['other','late']);assert.deepEqual(at(35.1),['late']);assert.deepEqual(at(41),[]);
});
test('read-only danmaku diagnostics export only positioning counts and fixed errors',()=>{
 assert.equal(safeDanmakuInspection(null).status,'unavailable');
 assert.equal(safeDanmakuInspection({state:{tables:{}}}).status,'empty');
 const db={state:{tables:{T_DYN_EXTENSION_BLOCKS:{CANARY:{values:{kind:'danmaku'}}},T_DYN_EXTENSION_ITEMS:{
  a:{values:{block_ref:'CANARY',text:'CANARY_SECRET',at_seconds:0}},b:{values:{block_ref:'CANARY',at_seconds:-1}},
  c:{values:{block_ref:'CANARY',deleted:true}}
 }}}};
 const original=structuredClone(db),report=safeDataInspection({database:db});
 assert.equal(report.danmaku.error,'DANMAKU_TIME_INVALID');assert.equal(report.danmaku.timed,1);assert.equal(report.danmaku.deleted,1);
 assert.doesNotMatch(JSON.stringify(report),/CANARY/);assert.deepEqual(db,original);
});
test('same-instant messages queue, freeze on pause, resume, and finish after the last timestamp',async()=>{
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);
 let clock=0,cb;
 w.requestAnimationFrame=action=>{cb=action;return 1};w.cancelAnimationFrame=()=>{cb=null};
 Object.defineProperty(w.performance,'now',{value:()=>clock});
 const rows=Array.from({length:12},(_,i)=>({id:String(i),atSeconds:0,text:'发言'+i}));
 const next=()=>{clock+=200;cb?.(clock)};
 try{
  const ui=await mountDanmakuReplay(root,{read:async()=>({contextKey:'k',projections:[projection('a',rows)]}),assertCurrent(){}});
  const play=root.querySelector('.tisya-danmaku-bar button');
  play.click();next();const span=root.querySelector('.tisya-danmaku-flight'),before=span.style.transform;
  play.click();next();assert.equal(span.style.transform,before);assert.equal(cb,null);
  play.click();next();assert.notEqual(span.style.transform,before);
  const delivered=new Set();
  for(let i=0;i<220&&cb;i++){
   for(const line of root.querySelectorAll('.tisya-danmaku-flight'))delivered.add(line.textContent);
   next();
  }
  assert.equal(delivered.size,12);assert.equal(play.textContent,'重播');assert.equal(cb,null);ui.dispose();
 }finally{w.close()}
});

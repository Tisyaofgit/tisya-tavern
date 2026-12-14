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

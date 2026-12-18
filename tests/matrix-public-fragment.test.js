import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {inspectMessage,mountMessageReader} from '../reader.js';
import {mountMessageVisual} from '../message-ui.js';
import {readingProjection} from '../engine/reply-recovery.mjs';
import {historyBody} from '../engine/history-layers.mjs';
import {envelope} from '../engine/reply.mjs';
import {parseNumberedBody} from '../six/paragraphs.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const run=Array.from({length:77},(_,i)=>(i+2)+(i===2?'【对白/客人】“再见。”':' 窗外的雨。')).join('\n\n');
const prefix='<reply><task>PRIVATE_TASK</task><anchor phase="before">情节|PRIVATE_ANCHOR</anchor><title>PRIVATE_TITLE</title><body>';
const tail='</body><anchor phase="after">PRIVATE_AFTER</anchor><extra><cells>PRIVATE_CELL</cells><vars/></extra><archive>PRIVATE_ARCHIVE</archive><actions>PRIVATE_ACTION</actions></reply>';
const cases=[
 [run,'HEAD_FRAGMENT',2,77],
 [run+tail,'HEAD_FRAGMENT',2,77],
 [prefix+'1 早晨。\r\n\r\n2 风吹过，雨还没停','OPEN_BODY',1,2],
];
test('public fragment preserves the received paragraph IDs without accepting or completing a failed turn',()=>{
 assert.throws(()=>parseNumberedBody(run,{firstNumber:2}),{code:'TISYA_V3_REPLY_NUMBER_SEQUENCE'});
 for(const [raw,code,first,count] of cases){
  const message={mes:raw,extra:{reasoning:'PRIVATE_HIDDEN'}},before=structuredClone(message);
  const view=readingProjection(message),data=inspectMessage(view.source),rows=data.body.paragraphs?.value;
  assert.deepEqual(data.fragment,{code,first,count});
  assert.equal(rows.length,count);assert.equal(rows[0].id,first);assert.equal(rows.at(-1).id,first+count-1);
  for(const row of rows)assert.equal(data.body.value.slice(row.start,row.end),row.raw);
  assert.equal(data.journey.value,null);assert.deepEqual(data.actions.value,[]);
  assert.doesNotMatch(JSON.stringify(data),/PRIVATE/);
  assert.equal(view.source,raw);assert.deepEqual(message,before);
  assert.throws(()=>envelope(raw));
  if(raw===run)assert.equal(historyBody(raw),raw);else assert.throws(()=>historyBody(raw));
 }
});
test('reader and chat show received prose with a visible break notice, never a hidden field or a fake first paragraph',async()=>{
 const win=new Window(),document=win.document;
 try{
  for(const [source,code,first,count] of cases){
   const root=document.createElement('div');document.body.append(root);
   const options={source,name:'测',formatBody:s=>s,getMotion:()=>false,getNativeDisplay:()=>{throw Error('must not project incomplete envelope');}};
   const reader=mountMessageReader(document,root,options);
   const chat=mountMessageVisual(document,root,options);
   try{
    for(const target of [root,chat.host.shadowRoot.querySelector('main')]){
     assert.match(target.textContent,code==='HEAD_FRAGMENT'?/第 2 段/ : /正文中断/);
     assert.match(target.textContent,first===2?/窗外的雨/ : /风吹过/);
     assert.doesNotMatch(target.textContent,/PRIVATE/);
     assert.equal(target.querySelectorAll('[data-paragraph]').length,count);
    }
   }finally{reader.dispose();chat.dispose();root.remove();}
  }
 }finally{await win.happyDOM.close();}
});
test('one line, gaps, fences, extra roots and invalid or hidden sections cannot become numbered fragments',()=>{
 for(const source of ['普通正文','2 是一行。','2 甲\n4 乙','2 甲\n3 乙\n3 丙','2 甲\nPRIVATE\n3 乙','2 甲\n3 <think>PRIVATE</think>',
  '2 ~~~\n3 乙',prefix+'1 甲\n2 乙<',prefix+'1 甲\n2 乙\n<cells>PRIVATE',prefix+'1 甲\n2 乙'+tail,
  '<reply><task><body>1 甲\n2 乙','<reply><extra><body>1 甲\n2 乙',prefix+'1 甲\n2 乙</body><extra>',run+tail+prefix+'1 甲\n2 乙']){
  assert.equal(inspectMessage(source).fragment,undefined);
 }
});
test('fragment diagnostics allow only fixed codes, safe paragraph counts and indices',()=>{
 const safe=fragment=>safeRuntimeInspection({nativeGeneration:{response:{code:'MISSING_HEAD',fragment}}}).nativeGeneration.response;
 const result=safe({code:'HEAD_FRAGMENT',first:2,count:77,text:'PRIVATE',hidden:'PRIVATE'});
 assert.deepEqual(result.fragment,{code:'HEAD_FRAGMENT',first:2,count:77});
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
 for(const fragment of [{code:'PRIVATE',first:2,count:5},{code:'OPEN_BODY',first:2,count:5},{code:'HEAD_FRAGMENT',first:-1,count:2},{code:'OPEN_BODY',first:1,count:NaN}])assert.equal(safe(fragment).fragment,null);
});

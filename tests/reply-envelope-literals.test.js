import test from 'node:test';
import assert from 'node:assert/strict';
import {envelope} from '../engine/reply.mjs';
import {parseDisplayEnvelope} from '../reader-core.js';
import {richFixture} from './fixtures/journey-r4.cjs';

const current=task=>`<reply><task>${task}</task><body>1 正文。</body><cells/><archive/><proposals/></reply>`;
const display=task=>richFixture().replace('任务：推门|交代现场|门口','任务：'+task+'|交代现场|门口');
const check=task=>{
 const result=envelope(current(task));assert.equal(result.blocks.task,task);assert.equal(result.blocks.cells,'');assert.equal(result.blocks.body.trim(),'1 正文。');
 const parsed=parseDisplayEnvelope(display(task));assert.match(parsed.blocks.task,new RegExp(task.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));assert.equal(parsed.blocks.body.includes(task),false);
};

test('closed and unclosed task pseudo cells stay complete text in business and display readers',()=>{
 check('先写<cells> 思路，不是协议。</cells> 再写<cells> 尚未结束');
});

test('act body and closing-only pseudo tags remain task text without becoming envelope blocks',()=>{
 check('说明<act>演出思路</act>、<body>伪正文</body>、</cells>与`<archive>反引号也一样</archive>`。');
});

test('nested same-name task markup is literal and does not capture the outer reply boundary',()=>{
 check('外层说明<task>内部示例<cells>仍只是文字</cells></task>，外层尚未结束');
});

test('real duplicate machine blocks and an incomplete outer reply still fail closed',()=>{
 assert.throws(()=>envelope(current('思路') .replace('</reply>','<cells/></reply>')),/REPLY_DUPLICATE_BLOCK/);
 assert.throws(()=>envelope(current('思路').replace('</reply>','')),error=>error.code==='REPLY_ROOT');
 assert.throws(()=>parseDisplayEnvelope(display('思路').replace('</reply>','')));
});


test('phase anchors close by their actual tag while preserving phase keys and body',()=>{
 const raw='<reply id="tisya-onepass-1"><task/><anchor phase="before">前</anchor><title>场景</title><body>1 正文。</body><anchor phase="after">后</anchor><extra/><cells/><vars/><archive/><actions/></reply>',result=envelope(raw);assert.equal(result.blocks.before,'前');assert.equal(result.blocks.after,'后');assert.equal(result.blocks.body,'1 正文。');assert.equal(result.blocks.cells,'');
});

test('two independent reply roots explicitly reject both without exposing either text',()=>{
 const first=current('隐私甲'),second=current('隐私乙');
 for(const separator of ['','\n'])assert.throws(()=>envelope(first+separator+second),e=>
  e.code==='REPLY_ROOT'&&e.message.includes('多份回复')&&!e.message.includes('隐私'));
});

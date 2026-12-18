import test from 'node:test';
import assert from 'node:assert/strict';
import {paragraphs} from '../engine/reply.mjs';
import {historyBody} from '../engine/history-layers.mjs';
import {parseNumberedBody} from '../six/paragraphs.mjs';
import {readingProjection} from '../engine/reply-recovery.mjs';

test('scene dividers preserve original spans, P numbers and the last readable body',()=>{
 for(const br of ['\n','\r\n']){
  const text=['1 开场。','2 【对白/甲】“你好。”','3 结尾。'];
  const body=br+text.join(br+br+'---'+br+br)+br;
  const out=paragraphs(body);
  assert.deepEqual(out.warnings,[]);
  assert.equal(out.normalized,text.join('\n\n'));
  assert.equal(out.fragments.map(p=>p.raw_block).join(''),body);
  for(const [i,p] of out.fragments.entries()){
   assert.equal(p.paragraph_id,'P'+(i+1));
   assert.equal(body.slice(p.source_start,p.source_end),p.raw_block);
  }
  const raw='<reply><body>'+body+'</body>';
  assert.equal(readingProjection({mes:raw}).code,'BODY_CLOSED');
  assert.equal(historyBody(raw+'</reply>'),body.replace(/^[1-3] /gm,''));
  assert.throws(()=>parseNumberedBody(body),{code:'TISYA_V3_REPLY_UNNUMBERED_PARAGRAPH'});
 }
});

test('unmarked prose, missing numbers and numbered hyphens retain their original meaning',()=>{
 for(const body of ['1 开场。\n\n另段\n\n2 后文','1 开场。\n\n---\n\n3 后文','1 开场。\n\n---\n\n']){
  assert.throws(()=>parseNumberedBody(body,{allowDividers:true}));
 }
 assert.equal(paragraphs('1 ---\n\n2 后文').fragments[0].chunk_text,'---');
 const fenced='1 ~~~\n\n---\n\n~~~\n\n2 后文';
 assert.equal(paragraphs(fenced).normalized,fenced);
});

import {historyNoticeText} from '../engine/history-notice.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readingMessage,readingProjection,savedThoughtEvidence} from '../engine/reply-recovery.mjs';
import {historyHeadCurrent,prepareReviewHistory} from '../engine/review-history.mjs';
import {baseline} from '../engine/config.mjs';
import {inspectMessage} from '../reader.js';
import {readPublicReplyEnvelope} from '../reply-formats.js';
import {envelope} from '../engine/reply.mjs';

const prefix='<reply><task>PRIVATE_TASK</task><anchor phase="before">情节|PRIVATE_BEFORE</anchor><title>PRIVATE_TITLE|~|~|~</title><body min="20" max="200" unit="字">1 窗外下起雨来。\n';
const visible='2 灯灭了。</body><anchor phase="after">余波|雨声</anchor><extra><cells>PRIVATE_CELL</cells><vars/></extra><archive>PRIVATE_ARCHIVE</archive><proposals/><actions>一|动作|理由\n二|动作|理由\n三|动作|理由\n四|动作|理由</actions></reply>';
const full=prefix+visible;
function reply(head=prefix,tail=visible){
 return {is_user:false,mes:tail,extra:{tisya_engine:{uid:'a'},native:{gemini:{content:{parts:[
  {thought:true,text:'PRIVATE_NOTES\n'},{thought:true,text:head},{text:tail.slice(0,1)},{text:tail.slice(1)},
 ]}}}}};
}
function history(m,role='assistant'){
 const messages=[{uid:'a',role,text:m.mes},{uid:'u',role:'user',text:'继续谈话。'}];
 return prepareReviewHistory({},messages,'room',10,{archives:[],recall:false,chat:[m]});
}

test('a verified join supplies only numbered body to the reader and history, never changes acceptance',()=>{
 const msg=reply(),before=structuredClone(msg),view=readingMessage(msg);
 assert.equal(readingMessage(msg),view);
 assert.equal(readingProjection(msg).code,'BODY_JOINED');
 const inspection=inspectMessage(view.mes);
 assert.equal(inspection.body.paragraphs.value.length,2);
 assert.equal(readPublicReplyEnvelope(view.mes).v3.actions.length,4);
 assert.doesNotMatch(view.mes,/PRIVATE_(NOTES|BEFORE|TASK|TITLE)/);
 assert.throws(()=>envelope(msg.mes));
 const result=history(msg);
 assert.equal(result.headCode,'BODY_JOINED');
 assert.equal(result.text,'<recent_situation>\n[PREVIOUS_REPLY_BODY]\n窗外下起雨来。\n灯灭了。\n\n[CURRENT_USER_INPUT]\n继续谈话。\n</recent_situation>');
 assert.doesNotMatch(result.text,/PRIVATE_|余波|动作/);
 assert.deepEqual(msg,before);
 assert.equal(result.messages[0].text,msg.mes);
 assert.equal(historyHeadCurrent(result,[msg]),true);
 msg.extra.native.gemini.content.parts[1].text=prefix.replace('窗外','屋外');
 assert.equal(historyHeadCurrent(result,[msg]),false);
 assert.notEqual(readingMessage(msg),view);
});

test('one selected candidate only, no mixed or unadopted projections',()=>{
 const msg=reply();
 msg.swipes=['旧文',msg.mes];msg.swipe_id=1;
 msg.swipe_info=[{}, {extra:structuredClone(msg.extra)}];
 assert.equal(readingProjection(msg).code,'BODY_JOINED');
 assert.doesNotMatch(history(msg,'assistant_pending').text,/窗外/);
 msg.extra.tisya_engine.pending_sha256='pending';
 assert.doesNotMatch(history(msg).text,/窗外/);
 msg.swipe_info[1].extra.native.gemini.content.parts[1].text=prefix.replace('窗外','另一个候选');
 assert.equal(readingMessage(msg),msg);
 msg.swipe_id=0;
 assert.equal(readingMessage(msg),msg);
});
test('no speculative joining of fenced examples, mismatched, incomplete, edited, stale or private-only replies',()=>{
 const changed=reply();changed.mes=visible.replace('灯','门');
 const invalid=reply();invalid.extra.native.gemini.content.parts.push({thought:true,text:'PRIVATE'});
 for(const m of [
  changed,invalid,{...reply(),is_user:true},{...reply(),is_system:true},{...reply(),edited:true},
  reply(prefix,'2 灯灭了。'),reply(full,''),reply(full,visible),reply(prefix,visible.replace('2 ','3 ')),
  reply(prefix+'PRIVATE\n'),reply(prefix.replace('<task>','<task><body>')),reply('~~~xml\n'+prefix),
  reply(prefix+'<vars/>'),reply(prefix+'@record{}'),reply('1 不完整\n'),reply(prefix,visible.slice(0,-8)),
  reply(prefix.replace('1 窗','2 窗')),reply(prefix.replace('1 窗','1 <think>隐藏</think>窗')),
 ]){
  assert.equal(readingMessage(m),m);
  assert.doesNotMatch(history(m).text,/PRIVATE|窗外/);
 }
 assert.equal(history(reply('',visible)).headCode,'BODY_UNREADABLE');
 assert.equal(history(reply('','2 留下的文字')).headCode,'HEAD_UNVERIFIED');
 assert.equal(history(reply('','')).headCode,'EMPTY');
});
test('separate reasoning field has the same contract, and cannot override contrary native evidence',()=>{
 const msg=reply();
 msg.extra.reasoning=prefix.trimEnd();
 delete msg.extra.native;
 assert.equal(readingProjection(msg).code,'BODY_JOINED');
 msg.extra.native={gemini:{content:{parts:[{text:visible}]}}};
 assert.equal(readingMessage(msg),msg);
});
test('host-trimmed public body and tail are read without restoring machine data',()=>{
 for(const at of [full.indexOf('灯')+1,full.indexOf('after')+6]){
  const m=reply('',full);m.mes=full.slice(0,at);
  const {source,code}=readingProjection(m);
  assert.equal(code,'BODY_UNTRIMMED');
  assert.equal(readPublicReplyEnvelope(source).v3.actions.length,4);
  assert.doesNotMatch(source,/PRIVATE_(CELL|ARCHIVE|TASK|NOTES)/);
  assert.equal(history(m).text,history(reply('',full)).text);
  m.mes+='用户编辑';
  assert.equal(readingMessage(m),m);
 }
});
test('verbatim copied anchor rows never suppress the public body in the next turn',()=>{
 const rows=baseline.prompts.find(p=>p.identifier==='tisya_registry').content.match(/<anchor phase="before">([\s\S]+?)<\/anchor>/)[1].trim().split('\n').slice(0,6);
 const msg=reply('',full.replace('情节|PRIVATE_BEFORE',rows.join('')));
 assert.equal(readingMessage(msg),msg);
 const cut=reply('',msg.mes.split('</body>')[0]+'<');
 assert.equal(history(cut).headCode,'BODY_UNREADABLE');
 assert.doesNotMatch(history(cut).text,/窗外|PRIVATE_/);
 assert.equal(history(msg).text,history(reply('',full)).text);
 assert.doesNotMatch(history(msg).text,/PRIVATE_|用户偏好/);
});

test('saved evidence is bound to one assistant candidate and cannot promote an unverified opening',()=>{
 const msg=reply(prefix,'2 灯灭了。'),before=structuredClone(msg);
 const evidence=savedThoughtEvidence(msg);
 assert.equal(evidence.code,'ORDERED_OPENING');
 assert.equal(evidence.beforeVisible,true);
 assert.equal(evidence.parts,2);
 assert.doesNotMatch(JSON.stringify(evidence),/PRIVATE|窗外|灯灭/);
 assert.deepEqual(msg,before);
 assert.equal(readingProjection(msg).code,'HEAD_UNVERIFIED');
 assert.equal(savedThoughtEvidence({...msg,is_user:true}),null);
 assert.equal(savedThoughtEvidence({...msg,edited:true}),null);
 assert.equal(savedThoughtEvidence({...msg,mes:'2 其他'}),null);
 assert.equal(savedThoughtEvidence({...msg,swipes:[msg.mes,'other'],swipe_id:0,swipe_info:[{extra:reply('PRIVATE').extra}]}),null);
 assert.equal(savedThoughtEvidence({mes:msg.mes,extra:{reasoning:prefix}}).code,'ORDERED_OPENING');
 assert.equal(savedThoughtEvidence({mes:msg.mes}),null);
});

test('signature-only flagged parts are countable without weakening the reading gate',()=>{
 const m=reply();
 m.extra.native.gemini.content.parts.splice(0,2,{thought:true,thoughtSignature:'PRIVATE'});
 const row=savedThoughtEvidence(m);
 assert.equal(row.parts,1);
 assert.equal(row.code,'NO_TEXT');
 assert.equal(row.chars,0);
 assert.doesNotMatch(JSON.stringify(row),/PRIVATE/);
 assert.equal(readingProjection(m).code,'HEAD_UNVERIFIED');
});

test('a cut after the public body keeps all numbered prose readable without making a valid transaction',()=>{
 for(const suffix of ['', '<an', '</reply','<anchor phase="after">余波|不完整','<extra><cells>【ch】','<archive>未写完','<actions>选择|一半']){
  const raw=full.slice(0,full.indexOf('</body>')+7)+suffix;
  for(const m of [reply('',raw),{mes:raw,extra:{tisya_engine:{uid:'a'}}}]){
   const original=structuredClone(m);
   const {code,source}=readingProjection(m);
   assert.equal(code,'BODY_CLOSED');
   assert.equal(inspectMessage(source).body.paragraphs.value.length,2);
   assert.equal(readPublicReplyEnvelope(source).v3.actions.length,0);
   assert.equal(envelope(source).blocks.body,envelope(full).blocks.body);
   assert.doesNotMatch(source,/PRIVATE_|余波|未写完|选择|<archive|<cells/);
   assert.throws(()=>envelope(m.mes),e=>['REPLY_ROOT','REPLY_BLOCK','TISHA_OUTPUT_XML_TAG'].includes(e.code));
   assert.equal(history(m).text,history(reply('',full)).text);
   assert.equal(history(m).messages[0].text,raw);
   assert.deepEqual(m,original);
  }
 }
});
test('a truncated envelope cannot borrow a different body, an incomplete paragraph or a stale swipe',()=>{
 const raw='<reply><body>1 清晨。\n\n2 下雨了。</body><extra>';
 for(const m of [
  {mes:raw,edited:true},{mes:raw,swipe_id:0,swipes:[raw+'已更改']},
  reply('',raw.replace('2 ', '3 ')),reply('',raw.replace('2 ','')),
  reply('',raw.replace('</body>','')),reply('',raw.replace('清晨。','<analysis>隐私</analysis>')),
  reply('',raw+raw),reply('',raw+'<body>1 另一份。</body>'),
  reply('',raw.replace('<extra>','无关内容')),{...reply('',raw),mes:raw.replace('清晨','夜晚')},
  {mes:'<reply><archive/><body>1 结尾。</body>'},
  {mes:raw,is_user:true},{mes:raw,is_system:true},
 ])assert.equal(readingMessage(m),m);
});

test('history accepts literal ampersands in text slots without admitting private fields or changing the strict reader',async()=>{
 const {extractXMLBody}=await import('../reader-core.js');
 const lines=Array.from({length:20},(_,i)=>'第'+(i+1)+'段。');
 const body=lines.map((line,i)=>(i+1)+' '+line).join('\n\n');
 for(const field of ['20：甲&乙','20:甲＆乙','20：甲&amp;乙','20: https://example.test/?a=1&b=2']){
  const raw=full.replace(/1 窗外[\s\S]*?<\/body>/,body+'</body>').replace('<proposals/>','<proposals>【pre】\nPRIVATE_PROPOSAL '+field+'</proposals>');
  const msg=reply('',raw),before=structuredClone(msg),result=history(msg);
  assert.equal(result.text,'<recent_situation>\n[PREVIOUS_REPLY_BODY]\n'+lines.join('\n\n')+'\n\n[CURRENT_USER_INPUT]\n继续谈话。\n</recent_situation>',field);
  assert.ok(!result.headCode);
  assert.deepEqual(msg,before);
  if(field==='20：甲&乙')assert.throws(()=>extractXMLBody(raw),{code:'TISHA_OUTPUT_XML_ENTITY'});
 }
 assert.match(history(reply('',full.replace('灯灭了','甲&乙＆丙'))).text,/甲&amp;乙＆丙/);
});
test('literal text recovery still rejects invalid entities and ambiguous or missing body boundaries',()=>{
 for(const raw of [full.replace('<proposals/>','<proposals>甲&bogus;乙</proposals>'),full.replace('灯灭了','&#x110000;'),full.replace('</body>','</body><body>1 甲&乙</body>'),prefix+'甲&乙']){
  const result=history(reply('',raw));
  assert.equal(result.headCode,'BODY_UNREADABLE');
  assert.doesNotMatch(result.text,/\[PREVIOUS_REPLY_BODY\]|PRIVATE_/);
 }
});

test('history exclusions distinguish structure, paragraph positions and unsafe content without quoting input',()=>{
 for(const [body,issue,detail] of [
  ['1 甲\n\n3 乙',{code:'NUMBER_SEQUENCE',expected:2,actual:3},'应为第2段，读到第3段'],
  ['1 甲\n\nPRIVATE_LINE',{code:'UNNUMBERED_PARAGRAPH',line:3,number:1},'正文第3行'],
  ['1 甲\n\n2',{code:'EMPTY_PARAGRAPH',number:2},'第2段'],
  ['1 &secret;',{code:'XML_ENTITY'},'字符引用'],
  ['1 <script>PRIVATE_TAG</script>',{code:'DISPLAY_UNSAFE_TAG'},'不允许显示'],
  ['1 甲</body><body>1 乙',{code:'BODY_BOUNDARY'},'一块完整正文']
 ]){
  const raw='<reply><body>'+body+'</body></reply>',h=history({mes:raw});
  assert.equal(h.headCode,'BODY_UNREADABLE');
  assert.deepEqual(h.headIssue,issue);
  const notice=historyNoticeText(h.headCode,h.headIssue);
  assert.ok(notice.includes(detail),notice);
  assert.doesNotMatch(notice+h.text,/PRIVATE_|secret|上轮正文边界不完整/);
  assert.equal(h.layers.recentSituation,'<recent_situation>\n[CURRENT_USER_INPUT]\n继续谈话。\n</recent_situation>');
 }
 assert.doesNotMatch(historyNoticeText('BODY_UNREADABLE',{code:'PRIVATE_CODE',line:'PRIVATE_LINE'}),/PRIVATE_/);
});

test('task examples do not steal a real 62-paragraph body, its Markdown, or other slots',()=>{
 const rows=Array.from({length:62},(_,i)=>String(i+1)+' '+({
  2:'**# 档案**',3:'> 编号',5:'| 项 | 记录 |\n|---|---|\n| 甲 | 乙 |',
  7:'**附录**\n1. 第一项\n2. 第二项',55:'- 项一\n- 项二'
 }[i+1]??'短文'+(i+1)+'。'));
 const numbered=rows.map((p,i)=>([1,3,7,15,18,25,32,40,45,50,53,55].includes(i)?'---\n\n':'')+p).join('\n\n');
 for(const body of [numbered,numbered.replaceAll('\n','')]){
  const raw=full.replace('<reply><task>PRIVATE_TASK','<reply id="tisya-onepass-1"><task format="pipes">叙事|PRIVATE_TASK；正文以示例形式呈现').replace('1 窗外下起雨来。\n2 灯灭了。',body);
  const plain=history({mes:raw});
  assert.ok(plain.text.includes('短文62。'));
  for(const literal of ['<body>','</title>','<cells>','<body>1 PRIVATE_EXAMPLE</body>','</title><body>1 PRIVATE_EXAMPLE</body>']){
   const mes=raw.replace('正文以',literal+'以'),msg={mes},result=history(msg);
   assert.equal(result.headCode,null,literal);
   assert.equal(result.text,plain.text);
   assert.equal(msg.mes,mes);
   assert.doesNotMatch(result.text,/PRIVATE_|示例形式/);
  }
 }
});

test('a task example never excuses a second body, missing boundary, unsafe tag or malformed entity',()=>{
 const raw=full.replace('PRIVATE_TASK','PRIVATE_TASK；<body>1 PRIVATE_EXAMPLE');
 for(const s of [raw.replace('</body>','</body><body>1 另一份。</body>'),raw.replace('</body>',''),
  raw.replace(/<body min=.*?<\/body>/s,''),raw.replace('灯灭了。','<script>bad</script>'),
  raw.replace('<proposals/>','<proposals>&bogus;</proposals>'),raw.replace('窗外','&#x110000;')]){
  const result=history({mes:s});
  assert.equal(result.headCode,'BODY_UNREADABLE');
  assert.doesNotMatch(result.text,/PRIVATE_|另一份|窗外|灯灭了/);
 }
});

test('history recognizes formatted labels without manufacturing missing numbers or rewriting numbers in prose',()=>{
 const source=body=>({mes:full.replace('1 窗外下起雨来。\n2 灯灭了。',body)});
 const first='1 窗外 38.5℃。\r\n1. 一\r\n2. 二',third='3 结束。';
 const expected=history(source(first+'\r\n\r\n2 【对白/甲#平静/看雨】\r\n雨停了。\r\n\r\n'+third));
 assert.ok(expected.text.includes('38.5℃。\r\n1. 一\r\n2. 二'));
 for(const label of ['  2 ','\t2 ','　２　','2：','2: ','２．','２、','２ ']){
  const msg=source(first+'\r\n\r\n'+label+'【对白/甲#平静/看雨】\r\n雨停了。\r\n\r\n'+third),before=structuredClone(msg);
  const projected=history(msg);
  assert.equal(projected.headCode,null,label);
  assert.equal(projected.text,expected.text,label);
  assert.deepEqual(msg,before);
 }
 const code='~~~\n\n　２：原样保留\n~~~';
 assert.ok(history(source('１：'+code+'\n\n  ２：结尾')).text.includes(code+'\n\n结尾'));
 for(const label of ['  3 ','　３：','1：','０２、','2.50 ','','　','  2：\n\n4 ']){
  const result=history(source('1 开头。\n\n'+label+'中间。\n\n'+third));
  assert.equal(result.headCode,'BODY_UNREADABLE',label);
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {formatProse} from '../prose.js';
import {hasStoryBlockHeaders} from '../engine/story-blocks.mjs';
import {mountStoryBlockDocument} from '../engine/story-block-renderer.mjs';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';
import {mountMessageVisual} from '../message-ui.js';
import {mountMessageReader} from '../reader.js';
import {fixture} from './fixtures/journey-r4.cjs';

async function scenario(fn){const w=new Window(),d=w.document;try{await fn(d,w);}finally{await w.happyDOM.abort();}}
function render(d,html,options={}){const root=d.createElement('div');root.innerHTML=formatProse(d,html,x=>x,options);return root;}
function story(d,source,options={}){
 const root=d.createElement('div');
 mountStoryBlockDocument(d,root,source,{registry:createBlockRegistry(),
  format:(value,block)=>formatProse(d,value,x=>x,options,block)});
 return root;
}
const translation='[data-tisya-aside=translation] .tisya-aside-content';
const thought='.tisya-thought-label + span';
test('numbered translation and thought preserve text, inline emphasis and surrounding paragraphs',()=>scenario(d=>{
 const root=story(d,['1 雨落下。“I will <em>wait</em>.”','2【翻译/甲】我会<strong>等你</strong>。','3 她笑了。',
  '4【心声/甲】<p>我本来想问，</p><p>她还会不会回来。</p>','5 明天见。'].join('\n'));
 assert.equal(root.querySelector(translation).textContent,'——「我会等你。」');
 assert.equal(root.querySelector(translation+' strong').textContent,'等你');
 assert.equal(root.querySelector(thought).textContent,'我本来想问，她还会不会回来。');
 assert.match(root.textContent,/雨落下.*我会等你.*她笑了。.*我本来想问.*明天见。/s);
 assert.equal(root.querySelectorAll('[data-paragraph]').length,5);
}));
test('adjacent translations and thoughts retain order, emphasis and distinct paragraph identities',()=>scenario(d=>{
 const root=story(d,'1 开头\n2【翻译/甲】第一译文\n3【翻译/甲】第二译文\n4【心声/甲】我听见“Stay.”\n5【翻译/乙】留下。\n6 却没回答。结尾');
 assert.deepEqual([...root.querySelectorAll(translation)].map(x=>x.textContent),['——「第一译文」','——「第二译文」','——「留下。」']);
 assert.match(root.textContent,/开头.*第一译文.*第二译文.*我听见.*留下。.*却没回答。.*结尾/s);
 assert.equal(root.querySelector('[data-paragraph=P4] .tisya-thought-name').textContent,'甲');
 assert.doesNotMatch(root.textContent,/【翻译|【心声/);
}));
test('literal code, authored cards, attributes, links and controls keep ownership',()=>scenario(d=>{
 const protectedHTML='<pre><code>◆字面◆ ■字面■</code></pre><section class="card"><p>■卡片■</p></section><a href="https://example.test/?q=◆字面◆">◆链接◆</a><button data-value="■载荷■">■按钮■</button>';
 const root=render(d,protectedHTML+'<p>◆正文◆■心声■</p>');
 const expected=d.createElement('div');expected.innerHTML=protectedHTML;
 for(const tag of ['pre','.card','a','button'])assert.equal(root.querySelector(tag).outerHTML,expected.querySelector(tag).outerHTML);
 assert.equal(root.querySelectorAll('[data-tisya-aside],.tisya-thought-name').length,0);
 assert.equal(root.lastElementChild.lastElementChild.textContent,'◆正文◆■心声■');
}));
test('partial streams and retired markers stay literal, only a complete numbered header projects',()=>scenario(d=>{
 for(const html of ['■未结束','◆未结束','◆◆','■前半<code>代码</code>后半■','■现已结束■','◆译文◆■心声内容■']){
  const root=render(d,html);assert.equal(root.querySelectorAll('[data-tisya-aside],.tisya-thought-name').length,0);
  assert.equal(root.textContent,html.replace(/<\/?code>/g,''));
 }
 const chunk='1【翻译/甲';assert.equal(hasStoryBlockHeaders(chunk),false);
 const partial=render(d,chunk);
 assert.equal(partial.querySelectorAll(translation).length,0);assert.match(partial.textContent,/【翻译/);
 assert.equal(story(d,'1【翻译/甲】现已结束').querySelectorAll(translation).length,1);
}));
test('marker switches preserve content and repeated rich-text formatting does not duplicate frames',()=>scenario(d=>{
 const source='1【翻译/甲】译文\n2【心声/乙】心声内容';
 const off=story(d,source,{标记美化:false});assert.equal(off.querySelectorAll(translation+','+thought).length,0);
 assert.match(off.textContent,/译文.*心声内容/s);
 const thoughtOff=story(d,source,{标记内心:false});assert.equal(thoughtOff.querySelectorAll(translation).length,1);
 assert.equal(thoughtOff.querySelectorAll(thought).length,0);assert.match(thoughtOff.textContent,/心声内容/);
 const first=story(d,source),second=render(d,first.innerHTML);
 for(const root of [first,second]){
  assert.equal(root.querySelectorAll(translation).length,1);assert.equal(root.querySelectorAll(thought).length,1);
 }
}));
test('message and reader share numbered translation and thought while source and private task stay untouched',()=>scenario((d,w)=>{
 d.body.innerHTML='<div id="chat"><div class="mes_block"></div></div><div id="reader"></div>';w.IntersectionObserver=class{observe(){}disconnect(){}};
 w.Tisya={worldlineWorkspace:{registries:{blocks:createBlockRegistry()}}};
 const body='1【对白/甲】“Stay.”\n2【翻译/甲】留下。\n3【心声/乙】我只是希望她留下。';
 const source=fixture({body,taskExtra:'PRIVATE_CANARY'}),formatBody=x=>x;
 const message=mountMessageVisual(d,d.querySelector('.mes_block'),{source,formatBody,onChooseAction(){},getMotion:()=>false});
 const reader=mountMessageReader(d,d.querySelector('#reader'),{source,formatBody,onChooseAction(){}});
 try{
  for(const root of [message.host.shadowRoot,d.querySelector('#reader')]){
   assert.equal(root.querySelector(translation).textContent,'——「留下。」');
   assert.equal(root.querySelector(thought).textContent,'我只是希望她留下。');
   assert.ok(!root.textContent.includes('PRIVATE_CANARY'));
  }
  assert.ok(source.includes(body));
 }finally{reader.dispose();message.dispose();}
}));

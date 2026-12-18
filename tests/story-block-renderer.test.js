import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountStoryBlockDocument} from '../engine/story-block-renderer.mjs';
import {createBlockRegistry} from '../engine/worldline-registries.mjs';
import {formatProse} from '../prose.js';
import {mountMessageReader} from '../reader.js';

test('story block renderer mounts safe paragraphs and deduplicates effects across streaming repaints',()=>{
 const document=new Window().document,root=document.createElement('div'),calls=[],seen=new Set();document.body.append(root);const effectRuntime={play:(name,input)=>calls.push({name,key:input.key})},options={registry:createBlockRegistry(),effectIds:new Set(['入场震动']),effectRuntime,format:value=>value.replace('<script>','&lt;script&gt;'),seen,visible:true};
 mountStoryBlockDocument(document,root,'6 【心声/角色A#烦躁/压低声音@入场震动】\n<script>内容',{...options});mountStoryBlockDocument(document,root,'6【心声/角色A#烦躁/压低声音@入场震动】\n<script>内容追加',{...options});
 assert.equal(root.querySelectorAll('.tisya-story-block').length,1);assert.equal(root.querySelector('.tisya-sb-content').textContent,'<script>内容追加');assert.equal(root.querySelectorAll('script').length,0);assert.equal(calls.length,1);assert.equal(root.querySelector('.tisya-story-block').dataset.paragraph,'P6');
 assert.deepEqual([...root.querySelector('.tisya-sb-meta').children].map(element=>element.textContent),['角色A','#烦躁','压低声音']);
});

test('story block media and audio resolve once and stale streaming sections cannot append',async()=>{
 const document=new Window().document,root=document.createElement('div'),audio=[],seen=new Set();document.body.append(root);const options={registry:createBlockRegistry(),effectIds:new Set(),seen,visible:true,resolveBlock:async()=>({images:[{use:'cg',id:'world:cg',url:'blob:cg',name:'合成CG'}],audio:[{use:'music',id:'world:bgm',url:'blob:bgm'}]}),playAudio:async row=>audio.push(row.id)};
 mountStoryBlockDocument(document,root,'6【CG//门前】\n雨声。',options);mountStoryBlockDocument(document,root,'6【CG//门前】\n雨声。追加',options);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(root.querySelectorAll('.tisya-sb-media img').length,1);assert.equal(root.querySelector('.tisya-sb-media img').src,'blob:cg');assert.deepEqual(audio,['world:bgm']);assert.equal(root.querySelector('.tisya-story-block').dataset.paragraph,'P6');
});

test('a hidden mount plays effects in header order on first visibility and keeps the target across formatting refreshes',()=>{
 const document=new Window().document,root=document.createElement('div'),calls=[];document.body.append(root);
 const effectIds=new Set(['入场震动','液化血字']),effectRuntime={playSequence:async(names,options)=>calls.push({names,node:options.node})};
 const view=mountStoryBlockDocument(document,root,'2【心声/乙#紧张/望向门口@入场震动@液化血字】脚步停了。',{registry:createBlockRegistry(),effectIds,effectRuntime,visible:false});
 assert.equal(calls.length,0);
 view.setVisible(true);view.refreshFormat(value=>'<strong>'+value+'</strong>');view.setVisible(false);view.setVisible(true);
 assert.deepEqual(calls.map(call=>call.names),[['入场震动','液化血字']]);
 assert.equal(calls[0].node,root.querySelector('[data-paragraph=P2]'));
 assert.equal(calls[0].node.querySelector('strong').textContent,'脚步停了。');
});

test('numbered dialogue, translation and thought reuse their reader styles and remain separate selectable paragraphs',()=>{
 const document=new Window().document,root=document.createElement('div'),media=[];document.body.append(root);
 const format=(value,block)=>formatProse(document,value,x=>x,{},block);
 const source=['1【对白/甲#平静】“Stay.”','2【翻译/甲】<p>请<strong>留下</strong>。</p>','3【心声/甲#迟疑】我该再等一会吗？'].join('\n');
 const view=mountStoryBlockDocument(document,root,source,{registry:createBlockRegistry(),format,resolveBlock:block=>media.push(block.paragraph_id)});
 assert.deepEqual(view.parsed.paragraphs.map(row=>[row.id,row.blockId]),[['P1','dialogue'],['P2','translation'],['P3','heart']]);
 assert.equal(root.querySelector('[data-paragraph=P1] .tisya-dialogue-text').textContent,'“Stay.”');
 assert.equal(root.querySelector('[data-paragraph=P2] [data-tisya-aside=translation] strong').textContent,'留下');
 assert.equal(root.querySelector('[data-paragraph=P3] .tisya-thought-name').textContent,'甲');
 assert.equal(root.querySelector('.tisya-bilingual [data-paragraph=P2] .tisya-aside-content').textContent,'——「请留下。」');
 assert.equal(root.querySelector('[data-paragraph=P2] .tisya-aside-label'),null);
 assert.deepEqual(media,['P1','P3']);
 view.refreshFormat((value,block)=>formatProse(document,value,x=>x,{角色对白框:false,署名心声:false,标记美化:false},block));
 assert.equal(root.querySelectorAll('[data-tisya-block],[data-tisya-aside]').length,0);
 assert.match(root.textContent,/Stay.*留下.*我该再等/s);
 const readerRoot=document.createElement('div');document.body.append(readerRoot);
 const reader=mountMessageReader(document,readerRoot,{source:'<reply><body>'+source+'</body><cells/><archive/></reply>',formatBody:x=>x});
 assert.equal(readerRoot.querySelector('[data-paragraph=P2] [data-tisya-aside=translation] strong').textContent,'留下');
 reader.dispose();
});

test('numbered speech stacks its action under the emotion once, without leaking markup',()=>{
 const document=new Window().document,root=document.createElement('div');document.body.append(root);
 const format=(value,block)=>formatProse(document,value,x=>x,{},block);
 mountStoryBlockDocument(document,root,'1【正文】夜深。\n2【对白/甲#迟疑/望向门外<img>】“谁？”\n3【心声/甲#困惑】有回音。\n4【翻译】何人？',{registry:createBlockRegistry(),format});
 const caption=root.querySelector('.tisya-reading-caption');
 assert.deepEqual([...caption.children].map(e=>e.textContent),['迟疑','望向门外<img>']);
 assert.equal(root.querySelectorAll('.tisya-reading-action').length,1);
 assert.equal(root.querySelector('[data-block=dialogue] .tisya-sb-meta'),null);
 assert.equal(root.querySelectorAll('img,.tisya-thought-kind').length,0);
 assert.equal(root.querySelectorAll('.tisya-story-block').length,4);
});

test('mount formats each paragraph once and a requested format refresh formats it once more',()=>{
 const document=new Window().document,root=document.createElement('div');document.body.append(root);
 const calls=[],format=text=>{calls.push(text);return text;};
 const view=mountStoryBlockDocument(document,root,'1 【对白/甲】\n早安。\n\n2 【心声/乙】\n雨停了。',{registry:createBlockRegistry(),format});
 const count=root.querySelectorAll('.tisya-sb-content').length;
 assert.equal(count,2);assert.equal(calls.length,count);
 view.refreshFormat(format);assert.equal(calls.length,count*2);
 view.dispose();
});

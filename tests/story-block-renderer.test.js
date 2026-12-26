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

test('ordinary bracketed headings keep numbered cards, inner lists and source spans in both readers',async()=>{
 const {mountMessageVisual}=await import('../message-ui.js');
 const {inspectMessage}=await import('../reader.js');
 const {runMatrixDisplay}=await import('../engine/display.mjs');
 const {inspectNativeRender}=await import('../native-render-diagnostic.js');
 const w=new Window(),d=w.document,node=d.createElement('div'),readerRoot=d.createElement('div');
 node.className='mes';d.body.append(node,readerRoot);
 w.Tisya={worldlineWorkspace:{registries:{blocks:createBlockRegistry()}},effects:{names:[]}};
 const paragraphs=['【一、PRIVATE_HEADING】','1. 第一项','2. 第二项','3. 第三项','【二、分组】',
  '◆ 甲\n- 第一行\n- 第二行','◆ 乙\n- 说明','◆ 丙\n- 分类\n  1. 子项\n  2. 子项',
  '【三、计划】\n- 明天\n  - 早上','确认？'];
 const body=paragraphs.map((line,i)=>i+1+' '+line).join('\n\n');
 const source='<reply><task>PRIVATE_TASK</task><anchor phase="before"/><title>题|晨|院|村</title><body>\n'+body+'\n</body><anchor phase="after"/><extra><cells>PRIVATE_CELLS</cells><vars/></extra><archive/><proposals/><actions>出门|去散步。|看花</actions></reply>';
 const errors=[],inspection=structuredClone(inspectMessage(source)),before=structuredClone(inspection);
 const options={source,inspection,getNativeDisplay:()=>runMatrixDisplay({source,groups:[]}),getMotion:()=>false,
  formatBody:s=>'<p>'+s+'</p>',onError:e=>errors.push(e.code??e.message)};
 let view,reader;
 try{
  view=mountMessageVisual(d,node,options);
  reader=mountMessageReader(d,readerRoot,options);
  assert.deepEqual(errors,[]);
  for(const root of [view.host.shadowRoot.querySelector('.story'),readerRoot.querySelector('.tisya-reader-body')]){
   const cards=[...root.querySelectorAll('.tisya-story-block[data-block=body]')];
   assert.deepEqual(cards.map(s=>s.dataset.paragraph),paragraphs.map((_,i)=>'P'+(i+1)));
   assert.deepEqual(cards.map(s=>s.querySelector('.tisya-sb-content').textContent),paragraphs);
   assert.equal(root.querySelectorAll('[data-story-header]').length,0);
   assert.deepEqual(cards.filter(s=>s.hasAttribute('data-story-heading')).map(s=>s.dataset.paragraph),['P1','P5']);
   assert.doesNotMatch(root.textContent,/PRIVATE_TASK|PRIVATE_CELLS|去散步/);
  }
  const report=inspectNativeRender(d,node);
  assert.deepEqual(report.storyHeaderFallback,{status:'available',code:'STORY_BLOCK_UNKNOWN',unknown:3,invalidEffect:0});
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  assert.deepEqual(inspection,before);
 }finally{reader?.dispose();view?.dispose();await w.happyDOM.abort();}
});

test('a literal heading never enables a role or effects and never disables adjacent registered blocks',async()=>{
 const {storyBlockLayout,parseStoryBlocks}=await import('../engine/story-blocks.mjs');
 const w=new Window(),d=w.document,root=d.createElement('div'),calls=[],errors=[];d.body.append(root);
 const text=['1【未注册/甲@淡入】  原样','2【对白/乙#平静@淡入】等等。','3【翻译】Wait.',
  '4 【心声/乙@无此动效】心声原文','5 【心声/乙】还好。','6【旧名：甲】','7 【尾声】\t【后记】'].join('\r\n');
 const registry=createBlockRegistry(),effectIds=new Set(['淡入']),layout=structuredClone(storyBlockLayout(text)),before=structuredClone(layout);
 const format=(value,block)=>formatProse(d,value,s=>s,{},block);
 try{
  assert.throws(()=>parseStoryBlocks(text,{registry,effectIds,layout,tolerant:true}),{code:'STORY_BLOCK_UNKNOWN'});
  const view=mountStoryBlockDocument(d,root,text,{registry,effectIds,layout,format,
   effectRuntime:{play:(name,{node})=>calls.push([name,node.dataset.paragraph])},onError:e=>errors.push(e.code)});
  assert.deepEqual(errors,[]);
  assert.deepEqual(view.parsed.blocks.map(row=>row.blockId),['body','dialogue','translation','body','heart','body','body']);
  assert.equal(root.querySelector('[data-paragraph=P1]').textContent,'【未注册/甲@淡入】  原样');
  assert.ok(root.querySelector('.tisya-bilingual [data-paragraph=P2] .tisya-dialogue-text'));
  assert.equal(root.querySelector('[data-paragraph=P4]').textContent,'【心声/乙@无此动效】心声原文');
  assert.equal(root.querySelector('[data-paragraph=P5] .tisya-thought-name').textContent,'乙');
  assert.equal(root.querySelector('[data-paragraph=P6]').textContent,'【旧名：甲】');
  assert.equal(root.querySelector('[data-paragraph=P7]').textContent,'【尾声】\t【后记】');
  view.refreshFormat(format);assert.deepEqual(calls,[['淡入','P2']]);assert.deepEqual(layout,before);
  view.dispose();
 }finally{await w.happyDOM.abort();}
});

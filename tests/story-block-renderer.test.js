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

test('a failed paragraph stays readable and keeps its role, translation, neighbors and reformat target',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const registry=createBlockRegistry(),calls=[],errors=[];
 const raw='1 开门。\n2 【对白/领班】还没走？\n3 【翻译】Still here?\n4 收工。';
 const bad=(value,b)=>{calls.push(b.number);if(b.number===2)throw Error('PRIVATE_FORMAT');return '<b>'+value+'</b>'};
 const view=mountStoryBlockDocument(d,root,raw,{registry,format:bad,onError:e=>errors.push(e.code)});
 try{
  const row=root.querySelector('[data-paragraph="P2"]'),text=row.querySelector('.tisya-sb-content');
  assert.deepEqual(calls,[1,2,3,4]);assert.equal(root.querySelectorAll('.tisya-story-block').length,4);
  assert.equal(text.textContent,'还没走？');assert.equal(row.querySelector('.tisya-sb-role').textContent,'领班');
  assert.equal(row.closest('.tisya-bilingual').lastElementChild.dataset.paragraph,'P3');
  assert.equal(root.querySelector('[data-paragraph="P4"] b').textContent,'收工。');
  const before=structuredClone(view.parsed);
  view.refreshFormat((v,b)=>b.number===2?'<span class="tisya-reading-action">领班</span>'+v:v);
  assert.equal(row.querySelector('.tisya-sb-meta'),null);assert.equal(row.hasAttribute('data-story-format-fault'),false);
  view.refreshFormat(bad);
  assert.equal(row.querySelectorAll('.tisya-sb-meta').length,1);assert.equal(row.querySelector('.tisya-sb-role').textContent,'领班');
  assert.deepEqual(calls,[1,2,3,4,1,2,3,4]);assert.deepEqual(view.parsed,before);
  assert.deepEqual(errors,['STORY_BLOCK_FORMAT','STORY_BLOCK_FORMAT']);
  assert.doesNotMatch(root.innerHTML,/PRIVATE_FORMAT/);
 }finally{view.dispose();await w.happyDOM.abort()}
});
test('a throwing media lookup does not cancel later sections, repeat effects or report retired work',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const errors=[],visits=[],plays=[],registry=createBlockRegistry();
 let late;
 const view=mountStoryBlockDocument(d,root,'1 首段\n2 【对白/乙@闪】慢点\n3 【翻译】Slowly\n4 尾段',{
  registry,effectIds:new Set(['闪']),effectRuntime:{play(){plays.push(1)}},
  resolveBlock:b=>{visits.push(b.number);if(b.number===2)throw Error('PRIVATE_MEDIA');if(b.number===4)return new Promise((_,reject)=>{late=reject})},
  onError:e=>errors.push(e.code)
 });
 try{
  assert.deepEqual(visits,[1,2,4]);assert.equal(root.querySelectorAll('.tisya-story-block').length,4);
  view.setVisible(false);view.setVisible(true);view.refreshFormat(x=>x);
  assert.deepEqual(plays,[1]);assert.deepEqual(errors,['STORY_BLOCK_MEDIA']);
  view.dispose();late(Error('PRIVATE_LATE'));await new Promise(r=>setImmediate(r));
  assert.deepEqual(errors,['STORY_BLOCK_MEDIA']);assert.equal(root.children.length,0);
 }finally{await w.happyDOM.abort()}
});
test('a rejected effect, a broken clip and an invalid media row leave adjacent sounds and paragraphs intact',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const errors=[],plays=[];
 const view=mountStoryBlockDocument(d,root,'1 【对白/乙@闪】慢点\n2 尾段',{
  registry:createBlockRegistry(),effectIds:new Set(['闪']),effectRuntime:{play(){return Promise.reject(Error('PRIVATE_EFFECT'))}},
  resolveBlock:b=>b.number===1?{audio:[{id:'one',use:'voice'},{id:'two',use:'voice'}]}:{audio:{}},
  playAudio:m=>{plays.push(m.id);if(m.id==='one')throw Error('PRIVATE_AUDIO')},
  onError:e=>{errors.push(e.code);throw Error('PRIVATE_HANDLER')}
 });
 try{
  await new Promise(r=>setImmediate(r));view.setVisible(false);view.setVisible(true);
  assert.deepEqual(plays,['one','two']);
  assert.deepEqual(errors.sort(),['STORY_BLOCK_AUDIO','STORY_BLOCK_EFFECT_PLAY','STORY_BLOCK_MEDIA']);
  assert.equal(root.querySelectorAll('.tisya-story-block').length,2);
  assert.doesNotMatch(root.innerHTML,/PRIVATE_/);
 }finally{view.dispose();await w.happyDOM.abort()}
});
test('chat and reader both keep later prose after a bad formatter; the floor selects only resolved media once',async()=>{
 const {mountMessageVisual}=await import('../message-ui.js');
 const {inspectNativeRender}=await import('../native-render-diagnostic.js');
 const {collectInspectionReport}=await import('../inspection-report.js');
 const w=new Window(),d=w.document,node=d.createElement('div'),readerRoot=d.createElement('div');
 node.className='mes';d.body.append(node,readerRoot);
 const body='1 首段。\n2 【对白/角色】排版中断。\n3 【翻译】译文。\n4 末段。';
 const source='<reply><task>PRIVATE_TASK</task><anchor phase="before"/><title>题|晨|里|外</title><body>\n'+body+'\n</body><anchor phase="after"/><extra><cells>PRIVATE_ROWS</cells><vars/></extra><archive/><proposals/><actions>出门|去散步。|看花</actions></reply>';
 const calls=[],errors=[],heard=[],phoneMessage={mes:source,swipe_id:0};
 w.IntersectionObserver=undefined;
 w.Tisya={worldlineWorkspace:{registries:{blocks:createBlockRegistry()}},worldlineStory:{
  createBlockResolver:()=>block=>{
   calls.push(block.number);
   if(block.number===1)throw Error('PRIVATE_RESOLVE');
   if(block.number===2)return Promise.reject(Error('PRIVATE_WAIT'));
   return {audio:[{id:'clip',use:'voice'}]};
  },
  playDocument:async(blocks,{resolve})=>{
   const media=await Promise.all(blocks.filter(b=>b.blockId!=='translation').map(resolve));
   heard.push(...media.flatMap(x=>x?.audio?.map(a=>a.id)??[]));
  }
 }};
 let view,reader;
 const options={source,phoneMessage,packagePanels:{current:()=>true,list:()=>[]},getPresentation:()=>null,getMotion:()=>false,
  formatBody:v=>{if(v.includes('排版中断'))throw Error('PRIVATE_FORMAT');return '<p>'+v+'</p>'},
  // The happy-dom window has no canvas for the decorative lamp.
  onError:e=>{if(e.message!=='CANVAS_UNAVAILABLE')errors.push(e.code)}};
 try{
  view=mountMessageVisual(d,node,options);reader=mountMessageReader(d,readerRoot,options);
  await new Promise(r=>setImmediate(r));
  for(const root of [view.host.shadowRoot.querySelector('.story'),readerRoot.querySelector('.tisya-reader-body')]){
   assert.equal(root.querySelectorAll('.tisya-story-block').length,4);
   assert.equal(root.querySelector('[data-paragraph=P2] .tisya-sb-content').textContent,'排版中断。');
   assert.ok(root.querySelector('.tisya-bilingual [data-paragraph=P3]'));
   assert.match(root.querySelector('[data-paragraph=P4]').textContent,/末段/);
   assert.doesNotMatch(root.textContent,/PRIVATE_/);
  }
  assert.deepEqual(calls,[1,2,4]);assert.deepEqual(heard,['clip']);
  // Both mounts format on first paint and on presentation refresh.
  assert.deepEqual(errors.sort(),[...Array(4).fill('STORY_BLOCK_FORMAT'),'STORY_BLOCK_MEDIA','STORY_BLOCK_MEDIA']);
  const original=view.host.shadowRoot.innerHTML;
  const report=await collectInspectionReport({version:'test',readDisplay:()=>inspectNativeRender(d,node)});
  assert.deepEqual(report.display.report.storyBlockFallback,{status:'available',code:'STORY_BLOCK_PARTIAL',affected:2,format:1,media:2,effect:0,audio:0});
  assert.doesNotMatch(JSON.stringify(report),/角色|排版中断|PRIVATE_|末段/);
  assert.equal(view.host.shadowRoot.innerHTML,original);
 }finally{reader?.dispose();view?.dispose();await w.happyDOM.abort()}
});
test('unsafe document source is not printed on failure and a successful refresh clears only the format mark',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div');d.body.append(root);
 const view=mountStoryBlockDocument(d,root,'1 【正文】<script>PRIVATE_SCRIPT</script>\n2 好。',{
  registry:createBlockRegistry(),format:()=>{throw Error('PRIVATE_ERROR')},resolveBlock:b=>{if(b.number===1)throw Error('PRIVATE_URL')}
 });
 try{
  assert.equal(root.querySelector('script'),null);assert.doesNotMatch(root.textContent,/PRIVATE/);
  view.refreshFormat(()=>'<b>复原</b>');
  assert.equal(root.querySelectorAll('[data-story-format-fault]').length,0);
  assert.equal(root.querySelectorAll('[data-story-media-fault]').length,1);
  assert.equal(root.querySelectorAll('b').length,2);
 }finally{view.dispose();await w.happyDOM.abort()}
});

test('hiding or replacing a mounted story releases exactly its own active effects',()=>{
 const w=new Window(),d=w.document,root=d.createElement('div'),cancelled=[],started=[];
 d.body.append(root);
 const options={registry:createBlockRegistry(),effectIds:new Set(['淡入','chapter-title']),effectRuntime:{
  play:(name,o)=>started.push(o.node),cancel:n=>cancelled.push(n)
 }};
 const source='1【心声/乙@淡入】回头。\n2【CG//台下@chapter-title】人群。\n3 走了。';
 const a=mountStoryBlockDocument(d,root,source,options);assert.equal(started.length,2);
 a.setVisible(false);assert.equal(cancelled.length,started.length);assert(cancelled.every((n,i)=>n===started[i]));
 a.setVisible(true);a.refreshFormat(x=>x);assert.equal(started.length,2);
 a.dispose();a.dispose();assert.equal(cancelled.length,2);
 const b=mountStoryBlockDocument(d,root,source,options);
 const c=mountStoryBlockDocument(d,root,source,options);
 assert.equal(cancelled.length,4);b.dispose();assert.equal(cancelled.length,4);
 c.dispose();assert.equal(cancelled.length,started.length);assert(cancelled.every((n,i)=>n===started[i]));
});
test('a replaced story keeps the current still and does not replay the effect or audio',async()=>{
 const w=new Window(),d=w.document,root=d.createElement('div'),seen=new Set(),calls=[];
 d.body.append(root);
 const options={registry:createBlockRegistry(),effectIds:new Set(['淡入']),seen,effectRuntime:{play:()=>calls.push('motion')},playAudio:()=>calls.push('sound'),
  resolveBlock:async()=>({images:[{id:'p',use:'portrait',url:'blob:still'}],audio:[{use:'voice',id:'v'}]})};
 for(let i=0;i<2;i++){
  const view=mountStoryBlockDocument(d,root,'1【心声/乙@淡入】回头。',options);
  await new Promise(ok=>setImmediate(ok));
  assert.equal(root.querySelectorAll('img').length,1);view.dispose();
 }
 assert.deepEqual(calls,['motion','sound']);
});
test('chat and reader close each release their own story effect owner once',async()=>{
 const {mountMessageVisual}=await import('../message-ui.js');
 const w=new Window(),d=w.document,a=d.createElement('div'),b=d.createElement('div'),starts=[],ends=[];
 d.body.append(a,b);w.IntersectionObserver=undefined;
 const effects={names:['淡入'],play:(name,{node})=>starts.push(node),cancel:node=>ends.push(node)};
 w.Tisya={worldlineWorkspace:{registries:{blocks:createBlockRegistry()}},effects};
 const source='<reply><task>任务</task><anchor phase="before"/><title>题|晨|里|外</title><body>\n1【心声/乙@淡入】回头。\n</body><anchor phase="after"/><extra><cells>资料</cells><vars/></extra><archive/><proposals/><actions>出门|去散步。|看花</actions></reply>';
 const opts={source,effectRuntime:effects,phoneMessage:{mes:source},getPresentation:()=>null,getMotion:()=>true,formatBody:x=>x,onError(){}};
 let chat,reader;
 try{
  chat=mountMessageVisual(d,a,opts);reader=mountMessageReader(d,b,opts);
  assert.equal(starts.length,2);chat.dispose();assert.equal(ends.length,1);assert(ends[0]===starts[0]);
  reader.dispose();assert.equal(ends.length,starts.length);assert(ends.every((n,i)=>n===starts[i]));
 }finally{reader?.dispose();chat?.dispose();await w.happyDOM.abort();}
});

test('body motion preference is respected on first mount and refresh, without rewriting the text',async()=>{
 const {mountMessageVisual}=await import('../message-ui.js');
 const w=new Window(),d=w.document,host=d.createElement('div'),starts=[],ends=[];
 d.body.append(host);w.IntersectionObserver=undefined;
 const effects={names:['淡入'],play:(name,{node})=>starts.push(node),cancel:node=>ends.push(node)};
 w.Tisya={worldlineWorkspace:{registries:{blocks:createBlockRegistry()}},effects};
 const source='<reply><task>任务</task><anchor phase="before"/><title>题|晨|里|外</title><body>\n1【心声/乙@淡入】回头。\n</body><anchor phase="after"/><extra><cells>资料</cells><vars/></extra><archive/><proposals/><actions>出门|去散步。|看花</actions></reply>';
 let motion=false,chat;
 try{
  chat=mountMessageVisual(d,host,{source,effectRuntime:effects,phoneMessage:{mes:source},getPresentation:()=>null,getMotion:()=>true,
   getAppearance:owner=>({动画效果:owner!=='body'||motion}),formatBody:x=>x,onError(){}});
  chat.refreshMotion();assert.equal(starts.length,0);
  assert(chat.host.shadowRoot.textContent.includes('回头。'));
  motion=true;chat.refresh();assert.equal(starts.length,1);
  motion=false;chat.refreshMotion();assert.equal(ends.length,1);assert(ends[0]===starts[0]);
  motion=true;chat.refresh();assert.equal(starts.length,1);
 }finally{chat?.dispose();await w.happyDOM.abort();}
});

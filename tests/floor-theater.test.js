import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {readWorldExtra} from '../world-extra.js';
import {mountFloorExtensions} from '../floor-extensions.js';
import {mountTheater} from '../theater-view.js';
import {normalizeWorldlineConfig} from '../engine/worldline-config.mjs';

const reply=extra=>'<reply><anchor phase="before"/><title>渡口|白天|室外|测试</title><body>1 渡口见面。</body><anchor phase="after"/><extra>'+extra+'</extra><cells/><vars/><archive/><actions/></reply>';
const dom=()=>new Window({settings:{disableCSSFileLoading:true,disableJavaScriptFileLoading:true}});
test('公开小剧场以纯文本分页，移动到扩展球以及还原楼层时保留开合',async()=>{
 const w=dom(),d=w.document,dock=d.createElement('div');d.body.append(dock);
 const source=reply('<theater title="另一只猫">一只猫。\n\n&lt;纸船&gt;</theater>');
 let placement={theater:'floor'},row;
 const rack={register(value){row=value;},setAvailable(){},setExpanded(){}};
 const make=()=>mountFloorExtensions(d,{dock,rack,source,formatBody:x=>x,placement:()=>placement});
 const view=make();view.refresh();
 try{
  const host=view.floor.querySelector('.tisya-theater-reader'),stage=host.shadowRoot;
  assert.deepEqual([...stage.querySelectorAll('p')].map(p=>p.textContent),['一只猫。','<纸船>']);
  const button=stage.querySelector('button');assert.equal(button.getAttribute('aria-label'),'揭幕《另一只猫》');
  button.click();placement={theater:'ball'};view.refresh();row.onToggle(true);
  assert.equal(view.region.querySelector('.tisya-theater-reader'),host);assert.equal(button.getAttribute('aria-expanded'),'true');
  const saved=view.capture();view.dispose();
  const next=make();next.restore(saved);assert.equal(next.region.querySelector('.tisya-theater-reader').shadowRoot.querySelector('button').getAttribute('aria-expanded'),'true');next.dispose();
 }finally{await w.happyDOM.abort();}
});
test('旧小剧场用默认篇名，无正文无幕布，旧配置带默认收纳位置',async()=>{
 const w=dom(),d=w.document;try{
  const [row]=readWorldExtra(reply('<theater>信到了。</theater>'));
  const view=mountTheater(d,d.body,row);assert.equal(view.element.shadowRoot.querySelector('button').getAttribute('aria-label'),'揭幕《小剧场》');view.dispose();
  assert.equal(mountTheater(d,d.body,{html:'<theater>   </theater>'}),null);
  assert.deepEqual(normalizeWorldlineConfig({}).extra_placement,{forum:'ball',danmaku:'ball',theater:'ball',letter:'ball',phone:'ball'});
  for(const locations of [{theater:'elsewhere'},JSON.parse('{"__proto__":"ball"}')])assert.throws(()=>normalizeWorldlineConfig({extra_placement:locations}));
 }finally{await w.happyDOM.abort();}
});

test('包面板只在实际展开时挂载，切换默认位置和关闭会释放实例',async()=>{
 const w=dom(),d=w.document,dock=d.createElement('div');d.body.append(dock);
 const id='world.test:panel',prefs={[id]:'ball'};let active=0,panel,show;
 const view=mountFloorExtensions(d,{dock,source:reply(''),display:{extraPanels:[]},placement:()=>prefs,
  packagePanels:{list:()=>[{id,name:'同行'}],current:()=>true,mount(){active++;return ()=>active--;}},
  setExtensions(node,toggle){panel=node;show=toggle;}});
 view.refresh();assert.equal(active,0);assert.match(panel.textContent,/同行/);
 d.body.append(panel);show(true);assert.equal(active,1);show(false);assert.equal(active,0);
 prefs[id]='floor';view.refresh();assert.equal(active,1);assert.match(view.floor.textContent,/同行/);
 prefs[id]='off-floor';view.refresh();assert.equal(active,0);assert(view.floor.hidden);
 view.dispose();await w.happyDOM.abort();
});

test('accepted audience entries have one working shortcut per kind and move with placement',async()=>{
 const w=dom(),d=w.document,dock=d.createElement('div'),seen=[];d.body.append(dock);
 let prefs={forum:'floor',danmaku:'ball'},panel,entries=['forum','danmaku','forum'];
 const view=mountFloorExtensions(d,{dock,source:reply(''),setExtensions:n=>{panel=n},getAudience:()=>entries,
  openAudience:kind=>seen.push(kind),placement:()=>prefs});
 try{
  view.refresh();
  assert.equal(view.floor.querySelectorAll('button').length,1);
  const link=view.floor.querySelector('button');
  assert.equal(link.textContent,'论坛互动');link.click();
  assert.equal(panel.textContent,'弹幕回看');panel.querySelector('button').click();
  await Promise.resolve();assert.deepEqual(seen,['forum','danmaku']);
  prefs={forum:'ball',danmaku:'off-floor'};view.refresh();
  assert.equal(view.floor.hidden,true);assert.equal(panel.querySelector('button'),link);
  entries=[];view.refresh();assert.equal(panel.childElementCount,0);
 }finally{view.dispose();await w.happyDOM.abort()}
});

test('旅程位置标记不占一页，公开论坛与正规互动入口共存，移动和重开保留正在看的帖子',async t=>{
 const w=dom(),d=w.document,dock=d.createElement('div');d.body.append(dock);t.after(()=>w.happyDOM.abort());
 const source=reply('@POSITION:after-body\n<forum source_key="F1" name="港湾">'+
   '<post author="茶馆" title="夜船"><text>出发</text><reply floor="4" author="渔夫">等一下</reply></post>'+
   '<post author="小钟" title="早班"><text>黎明</text><reply floor="1" author="市民">&lt;img&gt; @POSITION:top</reply></post></forum>');
 let placement={forum:'ball'},tab,opened=0;
 const rack={register(v){tab=v},setAvailable(){},setExpanded(){}};
 const make=()=>mountFloorExtensions(d,{dock,rack,source,formatBody:s=>s,placement:()=>placement,
  getAudience:()=>['forum'],openAudience:()=>{opened++}});
 const ui=make();ui.refresh();assert.deepEqual(ui.tags,['forum']);
 assert.equal(ui.region.querySelector('.tisya-forum-snapshot'),null);
 tab.onToggle(true);
 const stage=ui.region.querySelector('.tisya-forum-snapshot').shadowRoot;
 assert.equal(ui.region.querySelector('iframe'),null);
 const cards=stage.querySelectorAll('.tisya-forum-card');
 assert.equal(cards.length,2);cards[1].click();
 assert.equal(stage.querySelector('h3').textContent,'早班');
 assert.match(stage.querySelectorAll('article')[1].textContent,/<img> @POSITION:top/);
 assert.equal(stage.querySelector('img'),null);
 ui.region.querySelector('.tisya-audience-link').click();await Promise.resolve();assert.equal(opened,1);
 placement={forum:'floor'};ui.refresh();
 assert.equal(ui.floor.querySelector('.tisya-forum-snapshot').shadowRoot,stage);
 const state=ui.capture();ui.dispose();
 const next=make();next.restore(state);
 assert.equal(next.floor.querySelector('.tisya-forum-snapshot').shadowRoot.querySelector('h3').textContent,'早班');
 next.dispose();
});

test('旅程内逐行阅读公开弹幕与动态，手机只出现入口',async t=>{
 const w=dom(),d=w.document,dock=d.createElement('div');d.body.append(dock);t.after(()=>w.happyDOM.abort());
 const source=reply('<danmaku source_key="D1" name="渡口"><line at="P4" author="阿甲">开船了</line><line author="&lt;img&gt;">等等我</line></danmaku><news>港口复航</news><handset><item n="1">私有测试</item></handset>');
 let opened=0,holder,toggle;
 w.Tisya={phone:{desk(){opened++}}};
 const view=mountFloorExtensions(d,{dock,source,formatBody:s=>s,setExtensions:(n,f)=>{holder=n;toggle=f}});
 view.refresh();toggle(true);
 assert.equal(holder.querySelectorAll('.tisya-room-log p').length,2);
 assert.match(holder.innerText||holder.textContent,/P4.*阿甲.*开船了/s);
 assert.ok(holder.querySelector('.tisya-public-report').textContent.includes('港口复航'));
 assert.equal(holder.querySelector('img'),null);
 assert.ok(!holder.textContent.includes('私有测试'));
 holder.querySelector('[data-field=phone] button').click();
 await Promise.resolve();assert.equal(opened,1);
 view.dispose();
});

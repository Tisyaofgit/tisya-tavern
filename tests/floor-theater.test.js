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
  assert.deepEqual(normalizeWorldlineConfig({}).extra_placement,{theater:'floor',letter:'ball'});
  for(const locations of [{theater:'elsewhere'},JSON.parse('{"__proto__":"ball"}')])assert.throws(()=>normalizeWorldlineConfig({extra_placement:locations}));
 }finally{await w.happyDOM.abort();}
});

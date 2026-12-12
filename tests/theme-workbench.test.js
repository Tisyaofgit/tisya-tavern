import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountThemeWorkbench} from '../theme-workbench.js';

function fixture(){
 const settings={显示区块:{},界面主题族:'tisya',界面夜间模式:false,动态效果:false},calls=[],font={selected:'default',body:'inherit',title:'inherit',rows:[]};
 const fontService={list:()=>structuredClone(font),load:async()=>{},importURL:async url=>{const row={id:'pack-font',name:'包字体',family:'PackFont',url,format:'woff2'};font.rows.push(row);return row;},select:async(id,target)=>{font[target]=id;}};
 const themeService={themes:()=>[{family:'rain',pack:{label:'雨夜',day:{palette:{surface:'#e8eee8',ink:'#24382e'}},night:{palette:{surface:'#10231d',ink:'#eef0df'}}}}],fonts:()=>[{id:'studio:reading',name:'包阅读体',url:'https://assets.example.test/reading.woff2',license:'OFL-1.1'}],effects:()=>[{id:'studio:rain',label:'雨夜组合',background:{mode:'自选组合',values:{水纹:true,斜雨:true}},click:{ripple:true,sound:false,type:'drop',volume:30}}]};
 const document=new Window().document,container=document.createElement('div');document.body.append(container);
 const view=mountThemeWorkbench(document,container,{getSettings:()=>settings,saveAppearance:async(owner,value)=>{settings.显示区块[owner]=structuredClone(value);},saveAppearanceProfiles:async()=>{},fontService,onThemeFamily:async family=>{calls.push(family);settings.界面主题族=family;},themeService});
 return {document,container,view,root:container.firstElementChild.shadowRoot,settings,calls,font};
}
const click=(root,label)=>[...root.querySelectorAll('button')].find(button=>button.textContent.includes(label));

test('workbench applies contributed theme, effects and font through the existing draft save',async()=>{
 const f=fixture();click(f.root,'雨夜').click();await f.view.settled();assert.equal(f.view.requestLeave().allowed,false);assert.equal(await f.view.saveDraft(),true,f.root.querySelector('.status')?.textContent);assert.deepEqual(f.calls,['rain']);assert.equal(f.settings.界面主题族,'rain');
 f.root.querySelector('[data-page=effects]').click();await f.view.settled();click(f.root,'应用预设').click();await f.view.settled();assert.equal(await f.view.saveDraft(),true);assert.equal(f.settings.显示区块.extensions.背景特效模式,'自选组合');assert.equal(f.settings.显示区块.extensions.水纹,true);assert.equal(f.settings.显示区块.extensions.斜雨,true);assert.equal(f.settings.显示区块.extensions.点触涟漪,true);assert.equal(f.settings.显示区块.extensions.点触音效,false);assert.equal(f.settings.显示区块.extensions.音效类型,'drop');assert.equal(f.settings.显示区块.extensions.音效音量,30);
 f.root.querySelector('[data-page=fonts]').click();await f.view.settled();click(f.root,'导入字体').click();await f.view.settled();click(f.root,'导入并选用').click();await f.view.settled();assert.equal(await f.view.saveDraft(),true);assert.equal(f.font.selected,'pack-font');f.view.dispose();
});

test('workshop saves a sky and independent reading effect through the same draft and discards unsaved changes',async()=>{
 const f=fixture();
 try{
  click(f.root,'星空 · 银河').click();await f.view.settled();
  assert.equal(f.settings.显示区块.extensions,undefined);
  assert.equal(await f.view.saveDraft(),true);
  f.root.querySelector('[data-page=effects]').click();await f.view.settled();
  const change=value=>{
   const pick=f.root.querySelector('select[aria-label="点按效果"]');
   pick.value=JSON.stringify(value);pick.dispatchEvent(new f.document.defaultView.Event('change'));
  };
  change('云散');
  f.root.querySelector('input[aria-label="横划拖尾"]').click();
  assert.equal(await f.view.saveDraft(),true);
  assert.deepEqual(f.settings.显示区块.extensions,{底图色调:'星空',正文点击特效:'云散',正文拖尾:false});
  change('流星');await f.view.discardDraft();
  assert.equal(f.root.querySelector('select[aria-label="点按效果"]').value,JSON.stringify('云散'));
  change('关闭');await f.view.saveDraft();
  assert.equal(f.settings.显示区块.extensions.正文点击特效,'关闭');
 }finally{f.view.dispose();await f.document.defaultView.happyDOM.abort();}
});

test('first screen switches all scenes, previews tap mode, discards and reloads the shared draft',async()=>{
 const f=fixture();
 try{
  const panel=f.root.querySelector('.reading-picker'),preview=panel.querySelector('.preview'),picker=panel.querySelector('select');
  const options=[...panel.querySelectorAll('button')];
  assert.deepEqual(options.map(b=>b.getAttribute('aria-label')),['水相','云霞','星空']);
  for(const [idx,scene]of [[1,'dawn'],[2,'stars'],[0,'water'],[1,'dawn']]){
   options[idx].click();await f.view.settled();
   assert.equal(preview.dataset.scene,scene);
   assert.equal(options[idx].getAttribute('aria-pressed'),'true');
   assert.ok(preview.style.backgroundImage.includes(scene==='water'?'quiet-water.webp':scene+'.webp'));
  }
  picker.value=JSON.stringify('流星');picker.dispatchEvent(new f.document.defaultView.Event('change'));
  assert.equal(f.settings.显示区块.extensions,undefined);
  assert.equal(await f.view.saveDraft(),true);
  assert.deepEqual(f.settings.显示区块.extensions,{底图色调:'朝霞',正文点击特效:'流星'});
  options[0].click();await f.view.settled();await f.view.discardDraft();
  assert.equal(preview.dataset.scene,'dawn');assert.equal(picker.value,JSON.stringify('流星'));
 }finally{f.view.dispose();await f.document.defaultView.happyDOM.abort();}
});

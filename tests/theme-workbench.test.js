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

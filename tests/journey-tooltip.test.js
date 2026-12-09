import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountJourneyField} from '../engine/journey-panels.mjs';

function fixture(){
 const window=new Window({url:'https://tisya.test/'}),document=window.document;
 Object.defineProperty(window,'innerWidth',{configurable:true,value:390});Object.defineProperty(window,'innerHeight',{configurable:true,value:800});
 const root=document.createElement('div');root.className='journey-orbs';document.body.append(root);
 const button=mountJourneyField(document,{label:'持有物品',value:'纸鹤 × 2',tip:'数量：2 只\n描述：完整字段'});root.append(button);
 const tooltip=document.querySelector('.tisya-journey-tooltip');tooltip.getBoundingClientRect=()=>({width:300,height:140});
 return {window,document,button,tooltip};
}

test('tooltip stays in the top-level layer above its anchor and clamps to the viewport',async()=>{
 const {window,button,tooltip}=fixture();button.getBoundingClientRect=()=>({left:40,top:500,bottom:530,width:200,height:30});button.click();
 assert.equal(tooltip.hidden,false);assert.equal(tooltip.parentNode,window.document.body);assert.equal(tooltip.dataset.side,'top');assert.equal(tooltip.style.top,'350px');assert.equal(tooltip.style.left,'12px');
 assert.equal(button.getAttribute('aria-expanded'),'true');assert.equal(button.getAttribute('aria-describedby'),tooltip.id);assert.match(tooltip.textContent,/完整字段/);
 button.dispatchEvent(new window.Event('mouseleave'));await new Promise(resolve=>setTimeout(resolve,120));assert.equal(tooltip.hidden,false,'clicked tooltips remain readable after pointer leaves the anchor');
});

test('tooltip flips below only when above space is insufficient and keeps one active anchor',()=>{
 const {window,document,button,tooltip}=fixture();button.getBoundingClientRect=()=>({left:40,top:500,bottom:530,width:200,height:30});button.click();assert.equal(tooltip.dataset.side,'top');
 const second=mountJourneyField(document,{label:'状态',value:'疲劳中',tip:'持续时间：2 小时'});button.parentNode.append(second);second.getBoundingClientRect=()=>({left:40,top:50,bottom:80,width:200,height:30});second.click();
 assert.equal(tooltip.dataset.side,'bottom');assert.equal(tooltip.style.top,'90px');assert.equal(button.getAttribute('aria-expanded'),'false');assert.equal(second.getAttribute('aria-expanded'),'true');assert.equal(document.querySelectorAll('.tisya-journey-tooltip:not([hidden])').length,1);
});

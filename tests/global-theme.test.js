import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {applyWorldTheme,normalizeWorldTheme} from '../engine/global-theme.mjs';
import {readingFrameStyle} from '../reading-frame.js';

test('world theme normalizes one setting source and drives reading, panel, text and border contrast',()=>{
 const document=new Window().document;document.body.append(document.createElement('main'));
 const night=applyWorldTheme(document,{night:true,background:{color:'#122040',opacity:.5}}),root=document.documentElement;
 assert.deepEqual(night,{night:true,family:'tisya',background:{color:'#122040',opacity:.5}});assert.equal(root.dataset.tisyaTheme,'night');assert.equal(root.style.colorScheme,'dark');assert.equal(root.style.getPropertyValue('--tisya-surface-fill'),'rgba(18,32,64,0.5)');assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(18,32,64,0.5)');assert.equal(root.style.getPropertyValue('--tisya-theme-backdrop'),'#122040');assert.equal(document.body.style.backgroundColor,'#122040');assert.match(readingFrameStyle('.story'),/var\(--tisya-reading-fill,var\(--tisya-surface-fill/);
 const nightInk=root.style.getPropertyValue('--tisya-ink'),nightBorder=root.style.getPropertyValue('--tisya-panel-border'),nightPanel=root.style.getPropertyValue('--tisya-panel-fill');
 applyWorldTheme(document,{night:false,background:{color:'invalid',opacity:9}});assert.equal(root.dataset.tisyaTheme,'day');assert.equal(root.style.getPropertyValue('--tisya-theme-backdrop'),'#d5d3ca');assert.equal(root.style.getPropertyValue('--tisya-surface-fill'),'rgba(213,211,202,1)');assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(213,211,202,1)');assert.equal(document.body.style.backgroundColor,'#d5d3ca');assert.notEqual(root.style.getPropertyValue('--tisya-ink'),nightInk);assert.notEqual(root.style.getPropertyValue('--tisya-panel-border'),nightBorder);assert.notEqual(root.style.getPropertyValue('--tisya-panel-fill'),nightPanel);assert.equal(root.style.getPropertyValue('--tisya-reading-text-shadow'),'none');
 applyWorldTheme(document,night);assert.equal(root.style.getPropertyValue('--tisya-ink'),nightInk);assert.equal(root.style.getPropertyValue('--tisya-panel-border'),nightBorder);assert.equal(root.style.getPropertyValue('--tisya-panel-fill'),nightPanel);
 assert.equal(normalizeWorldTheme({night:'yes'}).night,false);
});


test('theme family variants apply day/night palettes and one managed style node with fallback',()=>{
 const document=new Window().document,packs=[{family:'rain',pack:{family:'rain',label:'雨夜',day:{palette:{surface:'#e8eee8',ink:'#24382e',accent:'#526c5a'},css:'.tisya-journey-panel{border-radius:12px}'},night:{palette:{surface:'#10231d',ink:'#eef0df',accent:'#d5be82'},css:'.tisya-world-panel{border-color:#334433}'}}}],input={family:'rain',night:true,background:{color:'#03170f',opacity:.84}};
 applyWorldTheme(document,input,packs);const root=document.documentElement;assert.equal(root.dataset.tisyaThemeFamily,'rain');assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(16,35,29,0.84)');assert.equal(root.style.getPropertyValue('--tisya-ink'),'#eef0df');assert.equal(document.querySelectorAll('#tisya-theme-pack-style').length,1);assert.match(document.querySelector('#tisya-theme-pack-style').textContent,/tisya-world-panel/);
 applyWorldTheme(document,{...input,night:false},packs);assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(232,238,232,0.84)');assert.equal(root.style.getPropertyValue('--tisya-ink'),'#24382e');assert.match(document.querySelector('#tisya-theme-pack-style').textContent,/tisya-journey-panel/);
 applyWorldTheme(document,input,[]);assert.equal(root.dataset.tisyaThemeFamily,'tisya');assert.equal(document.querySelector('#tisya-theme-pack-style'),null);assert.equal(root.style.getPropertyValue('--tisya-ink'),'#f0e7cf');
});

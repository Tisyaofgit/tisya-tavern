import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {applyWorldTheme,normalizeWorldTheme} from '../engine/global-theme.mjs';
import {readingFrameStyle} from '../reading-frame.js';

test('world theme normalizes one setting source and drives the actual reading surface variable',()=>{
 const document=new Window().document,theme=applyWorldTheme(document,{night:true,background:{color:'#122040',opacity:.5}});
 assert.deepEqual(theme,{night:true,background:{color:'#122040',opacity:.5}});assert.equal(document.documentElement.dataset.tisyaTheme,'night');assert.equal(document.documentElement.style.colorScheme,'dark');assert.equal(document.documentElement.style.getPropertyValue('--tisya-surface-fill'),'rgba(18,32,64,0.5)');assert.match(readingFrameStyle('.story'),/var\(--tisya-reading-fill,var\(--tisya-surface-fill/);
 applyWorldTheme(document,{night:false,background:{color:'invalid',opacity:9}});assert.equal(document.documentElement.dataset.tisyaTheme,'day');assert.equal(document.documentElement.style.getPropertyValue('--tisya-theme-backdrop'),'#03170f');assert.equal(document.documentElement.style.getPropertyValue('--tisya-surface-fill'),'rgba(3,23,15,1)');
 assert.equal(normalizeWorldTheme({night:'yes'}).night,false);
});

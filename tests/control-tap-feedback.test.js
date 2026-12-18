import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountControlTapFeedback, registerTapFrame} from '../control-tap-feedback.js';

const spot='.tisya-tap-glint';
function press(win,target,type='pointerdown',x=14){
 const input={bubbles:true,composed:true,clientX:x,clientY:30,button:0,pointerId:3,isPrimary:true,detail:type==='click'?1:0};
 target.dispatchEvent(new win.PointerEvent(type,input));
}
function tap(win,target){press(win,target);press(win,target,'pointerup');press(win,target,'click');}

test('feedback reaches only owned controls, follows shadow clicks once, and preserves click/focus behavior',async()=>{
 const win=new Window(),doc=win.document;
 let enabled=true,calls=0;
 doc.body.innerHTML='<main id="tisya-shell"><div id="nested"></div></main><button id="other">宿主</button>';
 const nested=doc.querySelector('#nested').attachShadow({mode:'open'});
 nested.innerHTML='<button><span>动作</span></button>';
 const button=nested.querySelector('button'),target=button.firstElementChild;
 button.onclick=()=>calls++;
 const stop=mountControlTapFeedback(doc,()=>enabled);
 tap(win,doc.querySelector('#other'));assert.equal(doc.querySelector(spot),null);
 tap(win,target);assert.equal(doc.querySelectorAll(spot).length,1);assert.equal(calls,1);
 let current=doc.querySelector(spot);
 tap(win,target);assert.equal(doc.querySelectorAll(spot).length,1);assert.notEqual(doc.querySelector(spot),current);
 current=doc.querySelector(spot);enabled=false;tap(win,target);assert.equal(doc.querySelector(spot),current);
 enabled=true;
 press(win,target);press(win,target,'pointermove',43);press(win,target,'click');assert.equal(doc.querySelector(spot),current);
 press(win,target);press(win,target,'pointercancel');press(win,target,'click');assert.equal(doc.querySelector(spot),current);
 button.focus();button.click();assert.equal(nested.activeElement,button);assert.equal(doc.querySelector(spot),current);
 stop();assert.equal(doc.querySelector(spot),null);
 tap(win,target);assert.equal(doc.querySelector(spot),null);await win.happyDOM.abort();
});

test('an owned dialog keeps its own glint and declines the system reduced-motion preference',async()=>{
 const win=new Window(), doc=win.document;
 const media={matches:false};win.matchMedia=()=>media;
 doc.body.innerHTML='<dialog open id="tisya-overlay"><button>确定</button></dialog>';
 const button=doc.querySelector('button'),stop=mountControlTapFeedback(doc,()=>true);
 media.matches=true;tap(win,button);assert.equal(doc.querySelector(spot),null);
 media.matches=false;tap(win,button);assert.equal(doc.querySelector(spot)?.parentNode,button.parentNode);
 stop();await win.happyDOM.abort();
});

test('controlled phone frame follows the host preference, alien and srcdoc frames are untouched',async()=>{
 const win=new Window(),doc=win.document;
 let enabled=true;
 const stop=mountControlTapFeedback(doc,()=>enabled);
 const frames=[];
 for(const name of ['../phone.html','../alien.html','about:srcdoc']){
  const url=new URL(name,import.meta.url).href,frame=doc.createElement('iframe');
  // Isolate test documents from navigation and network. Exercise the load hook, URL
  // filter, and iframe window independently of the shared document event path.
  const embedded=new Window({url});embedded.document.body.innerHTML='<button>触点</button>';
  Object.defineProperties(frame,{src:{value:url},contentDocument:{value:embedded.document}});
  registerTapFrame(frame);frame.dispatchEvent(new win.Event('load'));frames.push(embedded);
  tap(embedded,embedded.document.querySelector('button'));
  assert.equal(!!embedded.document.querySelector(spot),name==='../phone.html');
 }
 enabled=false;const own=frames[0];const existing=own.document.querySelector(spot);tap(own,own.document.querySelector('button'));assert.equal(own.document.querySelector(spot),existing);
 stop();for(const frame of frames){assert.equal(frame.document.querySelector(spot),null);await frame.happyDOM.abort();}
 await win.happyDOM.abort();
});

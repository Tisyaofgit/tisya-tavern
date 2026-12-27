import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createEffectRuntime} from '../engine/effect-runtime.mjs';

function fixture(reduced=false){
 const window=new Window(),document=window.document,animations=[];document.defaultView.matchMedia=()=>({matches:reduced});
 const animate=function(frames,options){const row={frames,options,cancelled:false,finished:Promise.resolve(),cancel(){this.cancelled=true;}};animations.push(row);return row;};
 return {window,document,animations,animate};
}

test('named effects support fullscreen, local portraits and journey emphasis',()=>{
 const f=fixture(),runtime=createEffectRuntime({document:f.document,win:f.window}),node=f.document.createElement('div');node.animate=f.animate;f.document.body.append(node);
 const entered=runtime.play('portrait-enter-left',{node,scope:'entity',key:'pose-a'});assert.equal(entered.status,'started');assert.equal(f.animations[0].options.duration,520);
 assert.equal(runtime.play('portrait-enter-left',{node,scope:'entity',key:'pose-a'}).status,'duplicate');assert.equal(f.animations.length,1);
 runtime.play('portrait-change',{node,scope:'entity',key:'pose-b'});assert.equal(f.animations.length,2);
 runtime.play('flash-white',{scope:'fullscreen',key:'scene-1'});assert.equal(f.document.querySelectorAll('.tisya-effect-flash').length,1);
 runtime.play('chapter-title',{scope:'fullscreen',key:'chapter-1',text:'合成章节'});assert.equal(f.document.querySelector('.tisya-effect-title').textContent,'合成章节');
 runtime.dispose();assert.equal(f.document.querySelector('.tisya-effect-layer'),null);
});

test('reduced motion and unknown effects fail safely without changing business state',()=>{
 const f=fixture(true),runtime=createEffectRuntime({document:f.document,win:f.window}),node=f.document.createElement('div');node.animate=f.animate;
 assert.equal(runtime.play('shake',{node,key:'x'}).status,'reduced');assert.equal(f.animations.length,0);assert.throws(()=>runtime.play('custom-script',{node}),{code:'EFFECT_UNKNOWN'});runtime.dispose();
});

test('a newer effect cancels the previous animation on the same owner',()=>{
 const f=fixture(),runtime=createEffectRuntime({document:f.document,win:f.window}),node=f.document.createElement('div');node.animate=f.animate;
 runtime.play('fade',{node,key:'a'});const first=f.animations[0];runtime.play('fade',{node,key:'b'});assert(first.cancelled);runtime.cancel(node);assert(f.animations[1].cancelled);runtime.dispose();
});

test('effects on one block play in order and cancellation stops the remaining sequence',async()=>{
 const f=fixture(),runtime=createEffectRuntime({document:f.document,win:f.window}),node=f.document.createElement('section');
 f.document.body.append(node);
 node.animate=(frames,options)=>{
  const row={duration:options.duration,cancelled:false};
  row.finished=new Promise((resolve,reject)=>{row.finish=resolve;row.cancel=()=>{row.cancelled=true;reject(Error('cancelled'));};});
  f.animations.push(row);
  return row;
 };
 const playback=runtime.playSequence(['入场震动','液化血字','淡入'],{node,key:'P2'});
 assert.deepEqual(f.animations.map(row=>row.duration),[460]);
 f.animations[0].finish();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(f.animations.map(row=>row.duration),[460,900]);
 assert.equal(f.animations[0].cancelled,false);
 runtime.cancel(node);await playback;
 assert.equal(f.animations.length,2);
 runtime.dispose();
});

test('Chinese effect aliases and registered custom effects share the same runtime',()=>{
 const f=fixture(),runtime=createEffectRuntime({document:f.document,win:f.window}),node=f.document.createElement('div');node.animate=f.animate;
 assert(runtime.names.includes('入场震动'));assert.equal(runtime.play('入场震动',{node,key:'cn'}).status,'started');runtime.register('world.custom',{duration:200,frames:[{opacity:0},{opacity:1}]});assert.equal(runtime.play('world.custom',{node,key:'custom'}).status,'started');runtime.dispose();
});


test('black flash, centered blood title and vibration have explicit dedup and fallback states',()=>{
 const f=fixture(),patterns=[];f.window.navigator.vibrate=pattern=>{patterns.push(pattern);return true;};const runtime=createEffectRuntime({document:f.document,win:f.window});
 assert.equal(runtime.play('黑闪',{scope:'fullscreen',key:'black'}).status,'started');assert.equal(f.document.querySelector('.tisya-effect-flash').style.background,'#000');runtime.play('中央血字',{scope:'fullscreen',key:'blood',text:'合成血字'});assert.equal(f.document.querySelector('.tisya-effect-blood').textContent,'合成血字');
 assert.equal(runtime.play('vibrate',{scope:'fullscreen',key:'v1',pattern:[30,20,30]}).status,'started');assert.equal(runtime.play('vibrate',{scope:'fullscreen',key:'v1',pattern:[30,20,30]}).status,'duplicate');assert.deepEqual(patterns,[[30,20,30]]);runtime.dispose();
 const unavailable=fixture(),other=createEffectRuntime({document:unavailable.document,win:unavailable.window});assert.equal(other.play('vibrate',{scope:'fullscreen',key:'v2'}).status,'unavailable');other.dispose();
});

test('vibration reports missing user activation and host exceptions without pretending success',()=>{
 const f=fixture();f.window.navigator.vibrate=()=>true;Object.defineProperty(f.window.navigator,'userActivation',{configurable:true,value:{hasBeenActive:false}});
 const runtime=createEffectRuntime({document:f.document,win:f.window});
 assert.deepEqual(runtime.play('vibrate',{scope:'fullscreen',key:'blocked'}),{status:'blocked',name:'vibrate',scope:'fullscreen',reason:'user-activation'});runtime.dispose();
 const other=fixture();other.window.navigator.vibrate=()=>{throw Error('native denied');};
 const fallback=createEffectRuntime({document:other.document,win:other.window}),result=fallback.play('vibrate',{scope:'fullscreen',key:'denied'});
 assert.equal(result.status,'unavailable');assert.equal(result.reason,'exception');assert.match(result.error,/native denied/);fallback.dispose();
});

function ongoing(){
 const f=fixture(),listeners=new Set(),patterns=[];
 const reduced={matches:false,addEventListener:(type,fn)=>listeners.add(fn),removeEventListener:(type,fn)=>listeners.delete(fn)};
 f.window.matchMedia=()=>reduced;
 f.window.navigator.vibrate=p=>{patterns.push(p);return true;};
 f.window.HTMLElement.prototype.animate=function(){
  const done=Promise.withResolvers();
  const a={finished:done.promise,finish:done.resolve,cancelled:0,cancel(){this.cancelled++;done.reject(Error('cancel'));}};
  f.animations.push(a);return a;
 };
 const runtime=createEffectRuntime({document:f.document});
 const add=()=>{const node=f.document.createElement('div');f.document.body.append(node);return node;};
 return {...f,patterns,runtime,add,listeners,reduce(value){reduced.matches=value;for(const fn of listeners)fn(reduced);}};
}

test('an old owner cannot cancel a newer title but the current owner can release it',()=>{
 const f=ongoing(),a=f.add(),b=f.add(),r=f.runtime;
 r.play('chapter-title',{scope:'fullscreen',key:'a',node:a,text:'before'});
 r.play('chapter-title',{scope:'fullscreen',key:'b',node:b,text:'after'});
 r.cancel(a);assert.equal(f.animations[1].cancelled,0);
 r.cancel(b);assert.equal(f.animations[1].cancelled,1);assert.equal(r.report().fullscreen,false);
 assert(!f.document.querySelector('.tisya-effect-title'));
 r.play('chapter-title',{scope:'fullscreen',key:'c'});r.cancel();
 assert.equal(r.report().fullscreen,false);assert.equal(r.report().active,0);r.dispose();
});
test('reduced motion interrupts current playback, haptics and sequence tails without replay',async()=>{
 const f=ongoing(),n=f.add(),r=f.runtime;
 const work=r.playSequence(['fade','shake'],{node:n,key:'run'});
 r.play('chapter-title',{scope:'fullscreen',key:'cover'});r.play('vibrate',{node:n,key:'touch'});
 f.reduce(true);
 assert.equal(r.report().active,0);assert.equal(r.report().fullscreen,false);
 assert.equal(f.patterns.at(-1),0);
 assert.equal(r.play('shake',{node:n,key:'off'}).status,'reduced');
 f.reduce(false);await work;assert.equal(f.animations.length,2);
 r.dispose();r.dispose();assert.equal(f.listeners.size,0);
});
test('hiding the page stops a running sequence even between completed frames',async()=>{
 const f=ongoing(),n=f.add(),r=f.runtime;
 const work=r.playSequence(['fade','shake'],{node:n,key:'run'});
 f.animations[0].finish();
 Object.defineProperty(f.document,'hidden',{configurable:true,value:true});
 f.document.dispatchEvent(new f.window.Event('visibilitychange'));
 assert.equal(r.report().active,0);
 assert.equal(r.play('fade',{node:n,key:'other'}).status,'hidden');
 Object.defineProperty(f.document,'hidden',{configurable:true,value:false});
 f.document.dispatchEvent(new f.window.Event('visibilitychange'));
 await work;assert.equal(f.animations.length,1);r.dispose();
});
test('a replacement or explicit release wins even after finish was resolved',async()=>{
 const f=ongoing(),r=f.runtime,n=f.add();
 const run=r.playSequence(['fade','shake'],{node:n,key:'one'});
 f.animations[0].finish();r.play('fade',{node:n,key:'two'});
 await new Promise(ok=>setImmediate(ok));
 assert.equal(f.animations.length,2);assert.equal(f.animations[1].cancelled,0);
 r.cancel(n);await run;r.dispose();
});
test('local effects do not create fullscreen layers and custom registrations stay with one runtime',()=>{
 const f=ongoing(),r=f.runtime,n=f.add();
 r.register('pack-local',{duration:25,frames:[{opacity:1}]});
 r.play('pack-local',{node:n});
 assert(!f.document.querySelector('.tisya-effect-layer'));
 const other=ongoing();assert.equal(other.runtime.definition('pack-local'),null);other.runtime.dispose();
 r.dispose();assert.equal(r.report().active,0);
});
test('failed fullscreen start leaves no mask and a retired chat drops the old title key',()=>{
 const f=ongoing(),r=f.runtime,proto=f.window.HTMLElement.prototype,original=proto.animate;
 proto.animate=()=>{throw Error('PRIVATE_BROWSER')};
 assert.throws(()=>r.play('chapter-title',{scope:'fullscreen',text:'PRIVATE_TITLE',key:'same'}));
 assert(!f.document.querySelector('.tisya-effect-title'));assert.equal(r.report().active,0);
 proto.animate=original;
 r.play('chapter-title',{scope:'fullscreen',text:'PRIVATE_TITLE',key:'same'});
 r.clearScene();assert.equal(r.report().fullscreen,false);
 assert.equal(r.play('chapter-title',{scope:'fullscreen',text:'new',key:'same'}).status,'started');
 assert.doesNotMatch(JSON.stringify(r.report()),/PRIVATE|same/);r.dispose();
});

test('only the active haptic owner may interrupt the current pattern and pagehide stops the scene',()=>{
 const f=ongoing(),r=f.runtime,a=f.add(),b=f.add();
 r.play('vibrate',{node:a,key:'a',pattern:[1500]});r.play('vibrate',{node:b,key:'b',pattern:[1200]});
 r.cancel(a);assert.deepEqual(f.patterns,[[1500],[1200]]);
 r.play('chapter-title',{scope:'fullscreen',node:b,key:'title'});
 f.window.dispatchEvent(new f.window.Event('pagehide'));
 r.cancel(b);r.dispose();assert.deepEqual(f.patterns,[[1500],[1200],0]);assert.equal(r.report().active,0);
});
test('older media query listener detaches once and the inspection never includes private title or key',async()=>{
 const {safeRuntimeInspection}=await import('../inspection-report.js');
 const f=fixture(),handlers=new Set();
 const motion={matches:false,addListener:h=>handlers.add(h),removeListener:h=>handlers.delete(h)};
 f.window.matchMedia=()=>motion;
 const r=createEffectRuntime({document:f.document});
 r.play('chapter-title',{key:'PRIVATE_KEY',scope:'fullscreen',text:'PRIVATE_TITLE'});
 assert.equal(handlers.size,1);motion.matches=true;for(const fn of handlers)fn();
 const safe=safeRuntimeInspection({worldline:{effects:{...r.report(),extra:'PRIVATE_META',failed:'PRIVATE_REASON'}}}).worldline.effects;
 assert.deepEqual(safe,{active:0,fullscreen:false,reduced:true,failed:0,interrupted:1});
 r.dispose();r.dispose();assert.equal(handlers.size,0);
});
test('journey hides empty status and drops emphasis on disposal without touching another page',async()=>{
 const {mountJourneyStatus}=await import('../engine/journey-status.mjs');
 const f=ongoing(),r=f.runtime,view=mountJourneyStatus(f.document,f.add(),{effectRuntime:r});
 const update=id=>view.update({empty:false,sections:[],profile:{id}});
 r.play('fade',{node:f.add()});update('one');update('two');assert.equal(r.report().active,2);
 view.update({empty:true});assert.equal(r.report().active,1);
 update('three');view.dispose();view.dispose();update('four');assert.equal(r.report().active,1);
 assert.equal(f.animations[0].cancelled,0);r.dispose();
});
test('an outgoing chapter cannot resume or erase the next chat after scene clearing',async()=>{
 const f=ongoing(),r=f.runtime;
 const playing=r.playSequence(['chapter-title','blackout'],{scope:'fullscreen',node:f.add(),key:'part'});
 f.animations[0].finish();r.clearScene();
 r.play('chapter-title',{scope:'fullscreen',node:f.add(),key:'part',text:'next'});
 await playing;assert.equal(f.animations.length,2);assert.equal(f.animations[1].cancelled,0);
 assert.equal(f.document.querySelector('.tisya-effect-title').textContent,'next');
 r.dispose();
});

test('event-only browser animations settle naturally or cancel without leaving the next step pending',async()=>{
 const f=ongoing(),r=f.runtime,node=f.add(),events=[];
 node.animate=()=>{const animation=new f.window.EventTarget();events.push(animation);animation.cancel=()=>{};return animation;};
 const chain=r.playSequence(['fade','shake','fade'],{node,key:'event'});
 events[0].dispatchEvent(new f.window.Event('finish'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(events.length,2);r.cancel(node);
 await chain;assert.equal(events.length,2);assert.equal(r.report().active,0);
 const second=r.playSequence(['fade','shake'],{node,key:'host'});
 events[2].dispatchEvent(new f.window.Event('cancel'));await second;
 assert.equal(events.length,3);assert.equal(r.report().active,0);r.dispose();
});

test('a missing animation API leaves local content visible and no fullscreen residue',()=>{
 const f=ongoing(),r=f.runtime,n=f.add();
 n.textContent='visible';f.window.HTMLElement.prototype.animate=undefined;
 assert.equal(r.play('fade',{node:n,key:'local'}).status,'unavailable');
 assert.equal(r.play('chapter-title',{scope:'fullscreen',text:'title'}).status,'unavailable');
 assert.equal(r.report().active,0);assert(!f.document.querySelector('.tisya-effect-layer'));
 assert.equal(n.textContent,'visible');r.dispose();
});

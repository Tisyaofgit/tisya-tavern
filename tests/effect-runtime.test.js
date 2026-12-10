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

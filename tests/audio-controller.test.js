import test from 'node:test';
import assert from 'node:assert/strict';
import {createAudioController} from '../engine/audio-controller.mjs';

class Param{constructor(){this.value=1;}setValueAtTime(v){this.value=v;}setTargetAtTime(v){this.value=v;}exponentialRampToValueAtTime(v){this.value=v;}cancelScheduledValues(){}}
class Source{constructor(ctx){this.ctx=ctx;this.loop=false;this.playback=[];}connect(node){this.node=node;}start(...args){this.playback.push(args);this.ctx.started.push(this);}stop(){this.stopped=true;}}
class FakeContext{
 constructor(){this.currentTime=10;this.state='running';this.destination={};this.started=[];this.sources=[];}
 createGain(){return {gain:new Param(),connect(){},disconnect(){}};}createBufferSource(){const row=new Source(this);this.sources.push(row);return row;}
 async decodeAudioData(buffer){const text=new TextDecoder().decode(buffer);return {duration:text==='intro'?2:4,text};}
 async resume(){this.state='running';}close(){this.state='closed';}
}
const cache={readBytes:async asset=>new Blob([asset.url.includes('intro')?'intro':'loop']),download:async()=>{}};

test('intro and loop decode in parallel and join at the actual intro duration',async()=>{
 const ctx=new FakeContext(),controller=createAudioController({cache,win:{AudioContext:function(){return ctx;}}});
 const result=await controller.play({id:'track.one',urls:{intro:'https://assets/intro.mp3',loop:'https://assets/loop.mp3'}},{manual:true});assert.equal(result.status,'playing');
 assert.equal(ctx.sources.length,2);assert.equal(ctx.sources[0].playback[0][0],10.02);assert.equal(ctx.sources[1].playback[0][0],12.02);assert.equal(ctx.sources[1].loop,true);
 controller.setVolume('bgm',.7);assert.equal(controller.settings().bgmVolume,.7);controller.dispose();assert.equal(ctx.state,'closed');
});

test('late audio loads cannot overwrite a newer track',async()=>{
 const ctx=new FakeContext(),resolvers=new Map(),slow={readBytes(asset){return new Promise(resolve=>resolvers.set(asset.url,resolve));},download:async()=>{}},controller=createAudioController({cache:slow,win:{AudioContext:function(){return ctx;}}});
 const first=controller.play({id:'track.old',urls:{loop:'https://assets/old.mp3'}},{manual:true}),second=controller.play({id:'track.new',urls:{loop:'https://assets/new.mp3'}},{manual:true});
 for(let i=0;i<30&&!resolvers.has('https://assets/new.mp3');i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(typeof resolvers.get('https://assets/new.mp3'),'function');resolvers.get('https://assets/new.mp3')(new Blob(['loop']));await second;resolvers.get('https://assets/old.mp3')(new Blob(['loop']));await first;assert.equal(controller.state().track,'track.new');controller.dispose();
});

test('native audio fallback remains a single complete-file player',async()=>{
 const played=[];class NativeAudio{constructor(url){this.url=url;this.volume=1;}async play(){played.push(this);}pause(){this.paused=true;}removeAttribute(){}load(){}}
 const controller=createAudioController({cache,win:{Audio:function(url){return new NativeAudio(url);}}});const result=await controller.play({id:'track.fallback',urls:{loop:'https://assets/full.mp3'}},{manual:true});assert.equal(result.status,'playing');assert.equal(played.length,1);assert.equal(played[0].url,'https://assets/full.mp3');controller.pause();assert(played[0].paused);controller.dispose();
});

test('suspended autoplay resumes after user interaction and ambience never replaces the BGM identity',async()=>{
 const ctx=new FakeContext();ctx.state='suspended';const controller=createAudioController({cache,win:{AudioContext:function(){return ctx;}}});
 const waiting=await controller.play({id:'track.auto',urls:{loop:'https://assets/auto.mp3'}});assert.equal(waiting.status,'pending');await controller.unlock();assert.equal(controller.state().track,'track.auto');assert.equal(controller.state().playing,true);
 await controller.play({id:'ambience.rain',url:'https://assets/rain.mp3'},{manual:true,ambience:true});assert.equal(controller.state().track,'track.auto');assert.equal(controller.state().ambience,'ambience.rain');controller.setEnabled('bgm',false);assert.equal(controller.state().ambience,'ambience.rain');controller.dispose();
});
test('local blob audio bypasses the HTTPS-only remote cache',async()=>{
 const played=[];class LocalAudio{constructor(url){this.url=url;}async play(){played.push(this.url);}pause(){}removeAttribute(){}load(){}}
 const controller=createAudioController({cache:{readBytes:async()=>{throw Error('remote cache must not read local blob');}},win:{Audio:function(url){return new LocalAudio(url);}}});await controller.play({id:'local.audio',url:'blob:local-audio'},{manual:true});assert.deepEqual(played,['blob:local-audio']);controller.dispose();
});
test('mute and channel switches suppress new effects without narrative writes',async()=>{
 const ctx=new FakeContext(),controller=createAudioController({cache,win:{AudioContext:function(){return ctx;}}});controller.setEnabled('sfx',false);assert.equal(await controller.sfx('effect'),false);controller.dispose();
});

test('pause, resume and seek retain the actual playback position',async()=>{
 const ctx=new FakeContext(),controller=createAudioController({cache,win:{AudioContext:function(){return ctx;}}});await controller.play({id:'track.position',urls:{loop:'https://assets/position.mp3'}},{manual:true});
 ctx.currentTime=11.5;controller.pause();assert.equal(controller.position().current,0);ctx.currentTime=20;await controller.resume();const loop=ctx.sources.at(-1);assert.equal(loop.playback[0][1],1.5);
 controller.setLoopMode('list');assert.equal(controller.settings().loopMode,'list');controller.dispose();
});

test('playlist advances in order, wraps at the end and preserves single-track looping',async()=>{
 const ctx=new FakeContext(),tracks=[{id:'one',name:'一',url:'https://assets/one.mp3'},{id:'two',name:'二',url:'https://assets/two.mp3'}],controller=createAudioController({cache,settings:{loopMode:'list',playlist:tracks},win:{AudioContext:function(){return ctx;}}});await controller.play(tracks[0],{manual:true});let source=ctx.sources.at(-1);assert.equal(source.loop,false);source.onended();for(let i=0;i<20&&controller.state().track!=='two';i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(controller.state().track,'two');await controller.next();assert.equal(controller.state().track,'one');controller.setLoopMode('single');assert.equal(ctx.sources.at(-1).loop,true);assert.deepEqual(controller.playlist().map(row=>row.id),['one','two']);controller.dispose();
});

test('native audio fallback advances the same persisted playlist',async()=>{
 const played=[];class NativeAudio{constructor(url){this.url=url;}async play(){played.push(this);}pause(){}removeAttribute(){}load(){}}const tracks=[{id:'one',url:'https://assets/one.mp3'},{id:'two',url:'https://assets/two.mp3'}],controller=createAudioController({cache,settings:{loopMode:'list',playlist:tracks},win:{Audio:function(url){return new NativeAudio(url);}}});await controller.play(tracks[0],{manual:true});assert.equal(played[0].loop,false);played[0].onended();for(let i=0;i<20&&played.length<2;i++)await new Promise(resolve=>setImmediate(resolve));assert.equal(played.length,2);assert.equal(played[1].url,'https://assets/two.mp3');controller.dispose();
});

test('playlist edits persist and shuffle never immediately repeats the current track',async()=>{
 const ctx=new FakeContext(),saved=[],tracks=[{id:'one',url:'https://assets/one.mp3'},{id:'two',url:'https://assets/two.mp3'}],controller=createAudioController({cache,settings:{loopMode:'shuffle',playlist:tracks},persist:value=>saved.push(value),win:{AudioContext:function(){return ctx;}}});await controller.play(tracks[0],{manual:true});await controller.next();assert.equal(controller.state().track,'two');controller.addTrack({id:'three',url:'https://assets/three.mp3'});assert.equal(saved.at(-1).playlist.length,3);controller.removeTrack('one');assert.deepEqual(controller.playlist().map(row=>row.id),['two','three']);assert.throws(()=>controller.setPlaylist([tracks[0],tracks[0]]),{code:'AUDIO_PLAYLIST_DUPLICATE'});controller.dispose();
});

test('stopping playback clears active and decoding one-shots without later delivery',async t=>{
 const ctx=new FakeContext(),wait=Promise.withResolvers();
 const audio=createAudioController({cache:{readBytes:a=>a.url.endsWith('live')?new Blob(['live']):wait.promise},win:{AudioContext:function(){return ctx;}}});
 t.after(()=>audio.dispose());
 await audio.sfx('https://test.invalid/live');
 const pending=audio.sfx('https://test.invalid/late');
 audio.stop();wait.resolve(new Blob(['late']));
 assert.equal(await pending,false);
 assert.equal(ctx.started.length,1);assert.equal(ctx.started[0].stopped,true);
 assert.equal(audio.report().discardedShort,2);
});
test('closing or zeroing the effects channel invalidates the old voice even if reopened immediately',async t=>{
 for(const volume of [true,false]){
  const ctx=new FakeContext(),wait=Promise.withResolvers(),errors=[];
  const audio=createAudioController({cache:{readBytes:()=>wait.promise},win:{AudioContext:function(){return ctx;}},onError:e=>errors.push(e)});
  t.after(()=>audio.dispose());
  const pending=audio.sfx('https://test.invalid/old');
  const enable=value=>volume?audio.setVolume('sfx',value ? .4 : 0):audio.setEnabled('sfx',value);
  enable(false);enable(true);wait.resolve(new Blob(['old']));
  assert.equal(await pending,false);assert.equal(ctx.started.length,0);
  assert.equal(await audio.sfx('https://test.invalid/new'),true);
  enable(false);assert.equal(ctx.started[0].stopped,true);
  assert.equal(await audio.sfx('https://test.invalid/quiet'),false);
  assert.equal(ctx.started.length,1);assert.deepEqual(errors,[]);
 }
});
test('late short failures from a previous chat stay silent, current failures are reported',async t=>{
 const ctx=new FakeContext(),wait=Promise.withResolvers(),errors=[];
 const audio=createAudioController({cache:{readBytes:()=>wait.promise},win:{AudioContext:function(){return ctx;}},onError:e=>errors.push(e)});
 t.after(()=>audio.dispose());
 const pending=audio.sfx('https://test.invalid/late');
 audio.clearScene();wait.reject(Error('old chat'));
 assert.equal(await pending,false);assert.equal(errors.length,0);
 assert.equal(await audio.sfx('https://test.invalid/current'),false);assert.equal(errors.length,1);
});
test('native fallback honours initial mute and resolves local ambience before playback',async t=>{
 const started=[];
 class Native{constructor(src){this.src=src;}async play(){started.push([this.src,this.volume]);}pause(){}removeAttribute(){}}
 const audio=createAudioController({settings:{muted:true},win:{Audio:Native},resolveLocal:async id=>'blob:'+id.slice(14)});
 t.after(()=>audio.dispose());
 await audio.play({id:'bg',url:'blob:bg'},{manual:true});
 await audio.play({id:'room',url:'tisya-media://room'},{ambience:true,manual:false});
 assert.deepEqual(started,[['blob:bg',0],['blob:room',0]]);
});
test('pause resumes music and same-scene ambience but never transports the room across chats',async t=>{
 const ctx=new FakeContext(),audio=createAudioController({win:{AudioContext:function(){return ctx;}},cache});
 t.after(()=>audio.dispose());
 await audio.play({id:'bg',url:'https://test.invalid/bg'},{manual:true});
 await audio.play({id:'room',url:'https://test.invalid/room'},{ambience:true,manual:false});
 ctx.currentTime=11.25;audio.pause();ctx.currentTime=19;
 assert.equal(audio.state().ambience,null);await audio.resume();
 assert.equal(audio.state().track,'bg');assert.equal(audio.state().ambience,'room');
 assert.equal(ctx.started.length,4);
 for(const s of ctx.started.slice(2))assert.equal(s.playback[0][1],1.25);
 audio.pause();audio.clearScene();await audio.resume();
 assert.equal(audio.state().track,'bg');assert.equal(audio.state().ambience,null);
});

test('stop silences a native player still waiting for play approval',async t=>{
 const wait=Promise.withResolvers(),players=[];
 class Native{constructor(){players.push(this);}play(){return wait.promise;}pause(){this.paused=true;}removeAttribute(){}}
 const controller=createAudioController({win:{Audio:Native}});
 t.after(()=>controller.dispose());
 const first=controller.play({id:'first',url:'blob:first'},{manual:true});
 const room=controller.play({id:'room',url:'blob:room'},{ambience:true,manual:false});
 controller.stop();
 const immediate=players.map(a=>a.paused);
 wait.resolve();await Promise.all([first,room]);
 assert.deepEqual(immediate,[true,true]);assert.equal(controller.state().track,null);assert.equal(controller.state().ambience,null);
});

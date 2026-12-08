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

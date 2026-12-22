import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {musicSources,timedLyrics,lineAt} from '../engine/music-sources.mjs';
import {createAudioController} from '../engine/audio-controller.mjs';
import {mountTopPlayer} from '../engine/music-player.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const lrc='[offset:+100]\n[00:04.1]later\n[00:01.10][00:02.100]PRIVATE_LINE\n[01:70]invalid';
test('multi-tag LRC, offset, early clock, rewind and invalid timestamps',()=>{
 const rows=timedLyrics(lrc);
 assert.deepEqual(rows.map(x=>Number(x.at.toFixed(3))),[1,2,4]);
 assert.deepEqual([0,1,2.5,7,1.2].map(x=>lineAt(rows,x)),[-1,0,1,2,0]);
 assert.deepEqual(timedLyrics('[00:00]'.repeat(1700)+'x'),[]);
});
test('only manual queries use the host, with no forwarded credentials or chat fields',async()=>{
 const calls=[],svc=musicSources(async(path,opts)=>{
  assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');assert.ok(!opts.headers);
  assert.match(path,/^\/proxy\//);const u=new URL(decodeURIComponent(path.slice(7)));calls.push(u);
  return Response.json([{result:{songs:[{id:9,name:'song',ar:[{name:'A'}]}]}},{lrc:{lyric:lrc}},
   {data:[{code:200,url:'http://m1.music.126.net/song.mp3'}]},
   {data:[{code:200,url:'https://m1.music.126.net.invalid/song.mp3'}]},
   {data:[{code:200,url:'https://m1.music.126.net/song.mp3',freeTrialInfo:{}}]}][calls.length-1]);
 });
 assert.equal(calls.length,0);
 const [t]=await svc.search('网易云','A & B');
 assert.equal(calls[0].searchParams.get('s'),'A & B');
 assert.equal(await svc.lyrics(t),lrc);assert.equal(await svc.stream(t),'https://m1.music.126.net/song.mp3');
 await assert.rejects(svc.stream(t),/原站/);await assert.rejects(svc.stream(t),/原站/);
});
test('QQ song id survives settings round trip and lyric data decodes even if playback is restricted',async()=>{
 const answers=[{data:{song:{itemlist:[{mid:'m_1',id:'7',name:'PRIVATE_NAME'}]}}},
  {req_0:{code:0,data:{lyric:Buffer.from('[00:01]合成歌词').toString('base64')}}},
  {req_0:{data:{midurlinfo:[{result:104003,purl:''}]}}},
  {req_0:{data:{midurlinfo:[{result:0,purl:'M000m_1.mp3?test'}]}}}];
 const source=musicSources(async()=>Response.json(answers.shift()));
 const a=createAudioController();a.setPlaylist(await source.search('QQ音乐','x'));
 const t=a.playlist()[0];assert.equal(t.songId,7);
 assert.equal(await source.lyrics(t),'[00:01]合成歌词');
 await assert.rejects(source.stream(t),/原站/);
 assert.equal(new URL(await source.stream(t)).hostname,'isure.stream.qqmusic.qq.com');
 a.dispose();
});
test('closing search aborts a host request even if the host does not handle signal',async()=>{
 const source=musicSources(()=>new Promise(()=>{})),control=new AbortController();
 const pending=source.search('QQ音乐','x',control.signal);control.abort();
 await assert.rejects(pending,/取消/);
});
class Audio {
 constructor(){this.currentTime=0;this.duration=12;this.paused=true}
 async play(){this.paused=false}
 pause(){this.paused=true}
}
test('one clock across chat DOM replacement, seek, hide, pause, failure and late completion',async t=>{
 const window=new Window(),{document}=window;
 let release,player;
 const audio=createAudioController({win:{Audio:class extends Audio{constructor(){super();player=this}}},sources:{
  stream:async t=>{if(t.id==='blocked')throw Error('PRIVATE_FAIL');if(t.id==='late')return new Promise(r=>release=r);return t.url}
 }});
 const track={id:'PRIVATE_ID',source:'QQ音乐',name:'PRIVATE_NAME',url:'https://example.org/PRIVATE',lrc};
 audio.setPlaylist([track]);document.body.innerHTML='<div id="chat"></div>';
 const ui=mountTopPlayer(document,{audio,mediaAtlas:{},assetBase:''});
 t.after(async()=>{ui.dispose();audio.dispose();await window.happyDOM.abort()});
 const bar=document.querySelector('.tisya-music-top');
 assert.ok(bar.hidden);audio.setPlayer({topPlayer:true});await audio.play(track,{manual:true});
 const original=player;player.currentTime=4.5;
 document.body.innerHTML='<div id="chat"></div>';ui.chatChanged();
 assert.equal(document.querySelectorAll('.tisya-music-top').length,1);
 assert.equal(bar.nextElementSibling.id,'chat');assert.equal(bar.querySelector('.subline').textContent,'later');
 audio.pause();await audio.seek(.1);assert.equal(bar.querySelector('.subline').textContent,'PRIVATE_LINE');
 await audio.resume();audio.setPlayer({topPlayer:false});assert.ok(bar.hidden);assert.equal(original.paused,false);
 await assert.rejects(audio.play({...track,id:'blocked'}),e=>e.code==='AUDIO_SOURCE');
 assert.equal(original.paused,false);assert.equal(audio.state().track,track.id);
 const report=safeRuntimeInspection({worldline:{audio:audio.report()}});
 assert.equal(report.worldline.audio.failed,true);assert.equal(report.worldline.audio.lyricTracks,1);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE|example\.org/);
 const pending=audio.play({...track,id:'late'});audio.stop();release('https://example.org/late');await pending;
 assert.equal(audio.state().playing,false);assert.equal(player,original);
});


test('Tauri playback allows complete public audio only and releases the object URL on stop',async()=>{
 let count=0;
 const src=musicSources(async (url,opts)=>{
  assert.equal(opts.credentials,'omit');assert.ok(opts.headers.Range.startsWith('bytes=0-'));
  count++;return new Response('abc',{status:206,headers:{'Content-Range':count===1?'bytes 0-2/8':'bytes 0-2/3','Content-Type':'audio/mpeg'}});
 });
 const signal=new AbortController().signal,u='https://m1.music.126.net/test.mp3';
 await assert.rejects(src.hostAudio('https://example.org/a',signal));
 await assert.rejects(src.hostAudio(u,signal));
 const released=[];
 const a=createAudioController({win:{location:{protocol:'tauri:'},Audio,URL:{
  createObjectURL(blob){assert.equal(blob.size,3);return 'blob:test'},
  revokeObjectURL(value){released.push(value)}
 }},sources:{...src,stream:async()=>u}});
 await a.play({id:'netease:7',source:'网易云',url:'https://music.163.com/song?id=7'});
 assert.equal(a.state().playing,true);assert.deepEqual(released,[]);
 a.stop();a.dispose();assert.deepEqual(released,['blob:test']);
});

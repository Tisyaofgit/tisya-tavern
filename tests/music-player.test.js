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
 const track={id:'PRIVATE_ID',source:'QQ音乐',name:'PRIVATE_NAME',url:'https://example.org/PRIVATE',lrc:'[00:00.00]IDLE_LINE\n'+lrc};
 audio.setPlaylist([track]);document.body.innerHTML='<div id="chat"></div>';
 const ui=mountTopPlayer(document,{audio,mediaAtlas:{},assetBase:''});
 t.after(async()=>{ui.dispose();audio.dispose();await window.happyDOM.abort()});
 const bar=document.querySelector('.tisya-music-top');
 assert.ok(bar.hidden);audio.setPlayer({topPlayer:true});
 assert.equal(bar.querySelector('.subline').textContent,'QQ音乐');
 await audio.play(track,{manual:true});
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

test('QQ preview requires the exact track, official trial metadata and a public QQ clip',async()=>{
 const track={id:'qq:m_7',source:'QQ音乐',songId:7,qqPreview:true};
 const sample={id:7,mid:'m_7',quality:'音乐试听',url:'http://ws.stream.qqmusic.qq.com/RS02m7.mp3?test'};
 const file={size_try:16,try_begin:23000};
 const calls=[];
 const service=musicSources(async(path,options)=>{
  const url=new URL(decodeURIComponent(path.slice(7)));
  assert.equal(options.credentials,'omit');calls.push(url.hostname);
  if(url.hostname==='api.vkeys.cn'){
   assert.equal(url.search,'?id=7');
   return Response.json({code:200,data:sample});
  }
  const request=JSON.parse(url.searchParams.get('data')).req_0;
  if(request.module==='vkey.GetVkeyServer')return Response.json({req_0:{data:{midurlinfo:[{result:104003}]}}});
  return Response.json({req_0:{data:{track_info:{id:7,mid:'m_7',interval:220,file}}}});
 });
 await assert.rejects(service.playback({...track,qqPreview:false}));
 assert.ok(!calls.includes('api.vkeys.cn'));
 assert.deepEqual(await service.playback(track),{url:sample.url.replace('http:','https:'),bytes:16,offset:23,preview:true});
 for(const patch of [{id:8},{mid:'other'},{quality:'unknown'},{url:'https://example.org/RS02m7.mp3'},{url:'https://ws.stream.qqmusic.qq.com/other.mp3'}]){
  const original={...sample};Object.assign(sample,patch);await assert.rejects(service.playback(track));Object.assign(sample,original);
 }
 file.try_begin=-20;await assert.rejects(service.playback(track));
});

test('one click plays, separate add only queues, preview lyric clock follows the excerpt and no signed URL is stored',async t=>{
 const window=new Window(),{document}=window;
 const song={id:'qq:m7',songId:7,name:'song',source:'QQ音乐',url:'https://y.qq.com/n/ryqq/songDetail/m7'};
 let plays=0,settings;
 const audio=createAudioController({win:{Audio,URL:{createObjectURL:()=> 'blob:sample',revokeObjectURL(){}}},settings:{topPlayer:true},persist:c=>settings=c,sources:{
  search:async()=>[song],
  lyrics:async()=> '[00:01]early\n[00:14]RIGHT\n[00:19]NEXT\n[01:22]late',
  playback:async track=>{plays++;assert.equal(track.qqPreview,true);return {url:'https://example.org/PRIVATE_TEMP',offset:15,preview:true,bytes:3}},
  hostAudio:async()=>new Blob(['abc'])
 }});
 document.body.innerHTML='<main id="chat"></main>';
 const ui=mountTopPlayer(document,{audio,mediaAtlas:{},assetBase:''});
 t.after(async()=>{ui.dispose();audio.dispose();await window.happyDOM.abort()});
 const root=document.querySelector('.tisya-music-top'),click=a=>root.querySelector('[data-a="'+a+'"]').click();
 const flush=()=>new Promise(r=>setTimeout(r,5));
 async function lookup(){
  click('online');click('source:QQ音乐');
  root.querySelector('form input').value='query';
  root.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true}));
  await flush();
 }
 click('expand');await lookup();click('hit:0');await flush();
 assert.equal(plays,1);assert.equal(audio.playlist().length,0);
 assert.equal(root.querySelector('.subline').textContent,'RIGHT');
 assert.match(root.querySelector('.summary').textContent,/试听/);
 click('at:1');await flush();assert.equal(audio.clock().current,4);
 assert.equal(root.querySelector('.subline').textContent,'NEXT');
 await lookup();click('enqueue:0');await flush();
 assert.equal(plays,1);assert.equal(audio.playlist().length,1);
 assert.doesNotMatch(JSON.stringify(settings),/PRIVATE_TEMP|RIGHT/);
 const report=safeRuntimeInspection({worldline:{audio:audio.report()}});
 assert.equal(report.worldline.audio.preview,true);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_TEMP|RIGHT|m7/);
});

test('host MP3 starts before transfer completes, combines small reads and releases the streaming owner',async()=>{
 let ms,readDone=false,endRead,signal,released=0;
 const writes=[];
 class Source {
  static isTypeSupported(type){return type==='audio/mpeg'}
  constructor(){ms=this;this.readyState='open'}
  addSourceBuffer(){
   return {appendBuffer(part){writes.push(part.byteLength);queueMicrotask(()=>this.onupdateend?.())}};
  }
  endOfStream(){this.readyState='ended'}
 }
 class Player extends Audio{
  set src(value){if(value==='blob:media')queueMicrotask(()=>ms.onsourceopen())}
  async play(){this.paused=false}
 }
 const win={location:{protocol:'tauri:'},Audio:Player,MediaSource:Source,URL:{
  createObjectURL(o){assert.equal(o,ms);return 'blob:media'},revokeObjectURL(){released++}
 }};
 const a=createAudioController({win,sources:{stream:async()=> 'https://m1.music.126.net/x.mp3',
  async hostAudio(url,s,{onChunk}){
   signal=s;
   for(let i=0;i<96;i++)onChunk(new Uint8Array(1024));
   await new Promise(resolve=>{endRead=resolve});onChunk(new Uint8Array(3));
   readDone=true;return new Blob(['x']);
  }}});
 await a.play({id:'netease:2',source:'网易云',duration:160});
 assert.equal(a.state().progressive,true);assert.equal(readDone,false);assert.deepEqual(writes,[96*1024]);
 endRead();await new Promise(r=>setTimeout(r,6));
 assert.deepEqual(writes,[96*1024,3]);assert.equal(ms.readyState,'ended');
 a.stop();assert.ok(signal.aborted);assert.equal(released,1);assert.equal(a.state().progressive,false);
 a.dispose();
});

test('public music searches use the host on desktop and keep only playable entries and stable links',async()=>{
 const id='2095d16b-18a5-4645-9143-3a9d4088f2e4';
 const clip={title:'Piano',artist_credit:[{credit:'Artist'}],is_playable:true,uploads:[{duration:316}],
  listen_url:'/api/v2/listen/'+id+'/'};
 const service=musicSources(async (path,options)=>{
  assert.equal(options.credentials,'omit');assert.ok(path.startsWith('/proxy/'));
  const url=new URL(decodeURIComponent(path.slice(7)));
  if(url.hostname==='open.audio'){
   assert.equal(url.searchParams.get('q'),'piano');
   return Response.json({results:[clip,{...clip,is_playable:false},{...clip,listen_url:'https://example.org/PRIVATE'}]});
  }
  assert.equal(url.hostname,'api.audius.co');
  return Response.json({data:[{id:'song',title:'Piano',user:{name:'A'},permalink:'/a/piano'},
   {id:'private',is_private:true},{id:'locked',is_stream_gated:true}]});
 },true);
 const fw=await service.search('Open Audio','piano'),au=await service.search('Audius','piano');
 assert.equal(fw.length,1);assert.equal(fw[0].url,'https://open.audio'+clip.listen_url);assert.equal(fw[0].duration,316);
 assert.equal(au.length,1);assert.equal(au[0].url,'https://api.audius.co/v1/tracks/song/stream');
 const audio=createAudioController();audio.setPlaylist([...fw,...au]);
 assert.deepEqual(audio.playlist().map(x=>x.source),['Open Audio','Audius']);
 assert.equal(audio.playlist()[1].permalink,'/a/piano');audio.dispose();
});

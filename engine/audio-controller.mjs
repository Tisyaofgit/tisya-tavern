import {musicSources} from './music-sources.mjs';
import {fail,clone} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));
export const AUDIO_DEFAULTS=Object.freeze({bgmOn:true,ambOn:true,sfxOn:true,bgmVolume:.48,ambVolume:.32,sfxVolume:.42,muted:false,loopMode:'single',keepBackground:false,autoMusic:false,topPlayer:false,showLyrics:true,playlist:[]});
const audioTrack=value=>{check(value&&typeof value.id==='string'&&value.id,'AUDIO_PLAYLIST_TRACK','歌单曲目缺少稳定 ID');const urls=value.urls?clone(value.urls):{loop:String(value.url??'')};check(typeof urls.loop==='string'&&urls.loop,'AUDIO_PLAYLIST_TRACK','歌单曲目缺少播放地址');const extra={};
 if(value.source==='QQ音乐'&&Number.isSafeInteger(value.songId)&&value.songId>0)extra.songId=value.songId;
 if(value.source==='QQ音乐'&&value.qqPreview===true)extra.qqPreview=true;
 if(value.favorite===true)extra.favorite=true;
 if(typeof value.lrc==='string'&&value.lrc.length<=65536)extra.lrc=value.lrc;
 if(value.artist)extra.artist=String(value.artist).slice(0,180);
 if(value.source==='Audius'&&/^\/[A-Za-z0-9_.-]+\/[^/\\?#\s]{1,180}$/u.test(value.permalink))extra.permalink=value.permalink;
 if(['网易云','QQ音乐','Audius','Open Audio'].includes(value.source))extra.source=value.source;
 if(Number.isFinite(value.duration))extra.duration=value.duration;
 return {...extra,id:value.id,name:String(value.name??value.id),url:String(value.url??urls.loop),...(value.urls?{urls}:{}),...(value.sha256?{sha256:String(value.sha256)}:{}),...(value.cache_key?{cache_key:String(value.cache_key)}:{})};};
const audioPlaylist=value=>{check(Array.isArray(value)&&value.length<=256,'AUDIO_PLAYLIST','歌单须为不超过 256 首的数组');const rows=value.map(audioTrack),ids=new Set();for(const row of rows){check(!ids.has(row.id),'AUDIO_PLAYLIST_DUPLICATE','歌单曲目 ID 重复');ids.add(row.id);}return rows;};

// One controller owns all long-lived audio. Long tracks can stay native streams;
// decoded buffers are reserved for exact intro/loop joins and short effects.
export function createAudioController({cache=null,resolveLocal=null,sources=musicSources(),win=globalThis.window,settings={},onState=()=>{},onError=()=>{},persist=()=>{}}={}){
 const cfg={...AUDIO_DEFAULTS,...clone(settings)};cfg.playlist=audioPlaylist(cfg.playlist??[]);check(['single','list','shuffle'].includes(cfg.loopMode),'AUDIO_LOOP','循环模式无效');let ctx=null,master=null,bgmBus=null,ambBus=null,sfxBus=null,active=null,amb=null,current=null,nativeBgm=null,nativeAmb=null,sequence=0,paused=false,disposed=false,resumeOffset=0,pendingBgm=null,pendingAmb=null;
 let preview=false,lyricOffset=0,automaticLrc='',progressive=false;
 const shortVoices=new Set();
 let worldQueue=null,sceneVersion=0,loadingMusic='',ambienceSeq=0,request=null,heldDuration=0,manualQueue=false,lastError='',nativePending=null;
 let floorVersion=0,discardedShort=0,sharedAmbience=0,heldAmbience=null,ambienceLoad=null;
 // A floor can still be resolving when the listener stops or mutes it.
 function capturePlayback(){
  const floor=floorVersion,short=sceneVersion,enabled=!paused;
  return use=>enabled&&!disposed&&floor===floorVersion&&(!['sfx','voice'].includes(use)||short===sceneVersion);
 }
 function clearShort(){
  sceneVersion++;
  for(const source of shortVoices){
   source.onended=null;
   try{source.stop();}catch{}
   discardedShort++;
  }
  shortVoices.clear();
 }
 const startingNative=new Map();
 function cancelNativeStart(channel){
  const player=startingNative.get(channel);
  if(!player)return;
  startingNative.delete(channel);
  try{player.pause();player.removeAttribute?.('src');player.load?.();}catch{}
 }
 const temporary=new WeakMap();
 function release(player){
  const clear=temporary.get(player);
  if(clear){temporary.delete(player);clear()}
 }
 // Drain one bounded host response. WebViews with MP3 MediaSource can play
 // the first frames while the rest arrives. Other hosts reuse the same bytes.
 async function hostPlay(player,media,op,duration){
  let ms=null,buffer=null,objectUrl='',closed=false,finished=false,started=false;
  const chunks=[];
  // IPC can deliver fragments smaller than one MP3 frame. Coalesce them so
  // the media decoder stays ahead of playback without waiting for the file.
  let queuedBytes=0,batchSize=96*1024;
  const reset=()=>{
   if(ms)ms.onsourceopen=null;
   if(buffer)buffer.onupdateend=buffer.onerror=null;
   ms=buffer=null;chunks.length=0;
   if(objectUrl)win.URL.revokeObjectURL(objectUrl);
   objectUrl='';
  };
  temporary.set(player,()=>{closed=true;op.abort();reset()});
  const link=object=>{objectUrl=win.URL.createObjectURL(object);player.src=objectUrl};
  let confirm;
  const ready=new Promise(resolve=>{confirm=resolve});
  const failed=()=>{
   if(closed)return;
   if(started){player.onerror?.();return}
   confirm(false);
  };
  const pump=()=>{
   if(closed||!buffer||buffer.updating||ms.readyState!=='open')return;
   try{
    if(queuedBytes&&(finished||queuedBytes>=batchSize)){
     const batch=new Uint8Array(queuedBytes);let offset=0;
     for(const part of chunks){batch.set(part,offset);offset+=part.byteLength}
     chunks.length=0;queuedBytes=0;batchSize=160*1024;buffer.appendBuffer(batch);
    }else if(finished&&!queuedBytes)ms.endOfStream();
   }catch{failed()}
  };
  if(win.MediaSource?.isTypeSupported?.('audio/mpeg')){
   try{
    ms=new win.MediaSource();
    ms.onsourceopen=()=>{
     if(!ms||buffer||closed)return;
     try{
      buffer=ms.addSourceBuffer('audio/mpeg');
      if(Number.isFinite(duration)&&duration>0)ms.duration=duration;
      buffer.onupdateend=pump;buffer.onerror=failed;pump();
      player.play().then(()=>confirm(true),failed);
     }catch{failed()}
    };
    link(ms);
   }catch{reset()}
  }
  const download=sources.hostAudio(media.url,op.signal,{expectedBytes:media.bytes,onChunk:value=>{
   if(!closed&&ms){chunks.push(value);queuedBytes+=value.byteLength;pump()}
  }});
  const complete=download.then(blob=>{finished=true;pump();return blob});
  const live=ms&&await Promise.race([ready,complete.then(()=>false)]);
  if(closed||op.signal.aborted)return;
  if(live){
   started=true;
   complete.catch(failed);
   return true;
  }
  const blob=await complete;
  if(closed||op.signal.aborted)return;
  player.pause();reset();link(blob);await player.play();
 }
 function cancelLoad(){cancelNativeStart('bgm');request?.abort();request=null;if(nativePending){const item=nativePending;nativePending=null;release(item);item.pause();item.removeAttribute?.('src');item.load?.()}}
 function retryPending(){
  if(disposed||(!pendingBgm&&!pendingAmb&&!shortVoices.size)){disarm();return;}
  void unlock().catch(onError);
 }
 function disarm(){for(const event of ['pointerdown','keydown'])win?.removeEventListener?.(event,retryPending,true);}
 function arm(){for(const event of ['pointerdown','keydown'])win?.addEventListener?.(event,retryPending,true);}
 const listeners=new Set(),state=()=>({status:disposed?'disposed':paused?'paused':active||nativeBgm?'playing':pendingBgm||pendingAmb?'pending':'idle',track:current?.id??null,ambience:amb?.id??null,playing:!paused&&!!(active||nativeBgm),loading:!!(request||pendingBgm||pendingAmb),manualQueue,worldQueue:!!worldQueue,autoMusic:cfg.autoMusic===true,loadingMusic,lastError,preview,progressive,decodedVoices:Number(!!active)+Number(!!amb),nativeVoices:Number(!!nativeBgm)+Number(!!nativeAmb),muted:cfg.muted,loopMode:cfg.loopMode,playlistCount:cfg.playlist.length,playlistIndex:cfg.playlist.findIndex(row=>row.id===current?.id),volume:{bgm:cfg.bgmVolume,ambience:cfg.ambVolume,sfx:cfg.sfxVolume}});
 function emit(){const value=state();onState(value);for(const fn of listeners)fn(value);}
 function ensure(){
  if(disposed)return null;if(ctx)return ctx;const AC=win?.AudioContext??win?.webkitAudioContext;if(!AC)return null;ctx=new AC();master=ctx.createGain();bgmBus=ctx.createGain();ambBus=ctx.createGain();sfxBus=ctx.createGain();bgmBus.connect(master);ambBus.connect(master);sfxBus.connect(master);master.connect(ctx.destination);volumes(true);return ctx;
 }
 function volumes(immediate=false){
  const values=[[bgmBus,cfg.muted||!cfg.bgmOn?0:clamp(cfg.bgmVolume)],[ambBus,cfg.muted||!cfg.ambOn?0:clamp(cfg.ambVolume)*.75],[sfxBus,cfg.muted||!cfg.sfxOn?0:clamp(cfg.sfxVolume)*.85]];
  if(ctx)for(const [bus,value]of values){if(immediate)bus.gain.setValueAtTime(value,ctx.currentTime);else bus.gain.setTargetAtTime(value,ctx.currentTime,.06);}
  for(const player of [nativeBgm,nativePending,startingNative.get('bgm')])if(player)player.volume=cfg.muted||!cfg.bgmOn?0:clamp(cfg.bgmVolume);
  for(const player of [nativeAmb,startingNative.get('amb')])if(player)player.volume=cfg.muted||!cfg.ambOn?0:clamp(cfg.ambVolume)*.75;
 }
 async function bytes(url){
  if(typeof url==='string'&&url.startsWith('tisya-media://')){url=await resolveLocal?.(url);check(url,'AUDIO_SOURCE','本地音频不可用');}
  if(cache&&/^https:\/\//iu.test(typeof url==='string'?url:url.url)){
   const asset=typeof url==='string'?{id:url,url}:url;let blob=await cache.readBytes(asset);if(!blob){await cache.download(asset);blob=await cache.readBytes(asset);}if(blob)return blob.arrayBuffer();
  }
  const res=await fetch(url,{mode:'cors'});if(!res.ok)fail('AUDIO_HTTP','音频下载失败：HTTP '+res.status);return res.arrayBuffer();
 }
 async function decode(url){const c=ensure();if(!c)fail('AUDIO_CONTEXT','当前宿主不支持 Web Audio');return c.decodeAudioData(await bytes(url));}
 function fade(voice,seconds=.45){
  if(!voice)return;if(ctx&&voice.gain){const now=ctx.currentTime;try{voice.gain.gain.cancelScheduledValues(now);voice.gain.gain.setValueAtTime(Math.max(.0001,voice.gain.gain.value),now);voice.gain.gain.exponentialRampToValueAtTime(.0001,now+Math.max(.08,seconds));}catch{}setTimeout(()=>{try{voice.intro?.stop()}catch{}try{voice.loop?.stop()}catch{}try{voice.source?.stop()}catch{}try{voice.gain.disconnect()}catch{}},seconds*1000+100);}
 }
 function stopNative(kind){const audio=kind==='amb'?nativeAmb:nativeBgm;if(audio){release(audio);audio.onended=null;audio.onerror=null;try{audio.pause();audio.removeAttribute('src');audio.load?.();}catch{}}if(kind==='amb')nativeAmb=null;else{nativeBgm=null;preview=false;lyricOffset=0;automaticLrc='';progressive=false}}
 function saveSettings(){void Promise.resolve(persist(clone(cfg))).catch(onError);}
 function ended(owner){if(disposed||paused||!manualQueue||loadingMusic||cfg.loopMode==='single')return;if(owner==='native'?!nativeBgm:active!==owner)return;void next({automatic:true}).catch(onError);}
 function syncLoopMode(){const loop=!manualQueue||cfg.loopMode==='single';if(active?.loop)active.loop.loop=loop;if(nativeBgm)nativeBgm.loop=loop;}
 async function next({automatic=false,previous=false}={}){const rows=worldQueue??cfg.playlist;if(!rows.length)return state();const index=rows.findIndex(row=>row.id===current?.id);let target;
  if(automatic&&cfg.loopMode==='single')target=index>=0?rows[index]:rows[0];
  else if(cfg.loopMode==='shuffle'&&!previous&&rows.length>1){const choices=rows.filter((_,i)=>i!==index);target=choices[Math.floor(Math.random()*choices.length)];}
  else if(previous)target=rows[index<=0?rows.length-1:index-1];
  else target=rows[(index+1+rows.length)%rows.length];
  return play(target,{manual:true,collection:worldQueue});
 }
 function setPlayer(options){
  for(const k of ['topPlayer','showLyrics','autoMusic'])if(typeof options[k]==='boolean')cfg[k]=options[k];
  if(options.autoMusic===false&&!manualQueue)releaseMusic();
  saveSettings();emit();
 }
 function setPlaylist(value){cfg.playlist=audioPlaylist(value);if(current&&!worldQueue&&manualQueue)current=cfg.playlist.find(t=>t.id===current.id)??current;saveSettings();emit();return clone(cfg.playlist);}
 function addTrack(value){const track=audioTrack(value),rows=cfg.playlist.filter(row=>row.id!==track.id);rows.push(track);return setPlaylist(rows);}
 function removeTrack(id){return setPlaylist(cfg.playlist.filter(row=>row.id!==id));}
 function play(track,options={}){
  if(!options.ambience)return startTrack(track,options);
  // Share identical automatic requests until the first one is installed.
  if(!disposed&&cfg.ambOn&&options.manual===false&&ambienceLoad&&ambienceLoad.id===track?.id&&ambienceLoad.seq===ambienceSeq){
   sharedAmbience++;return ambienceLoad.promise;
  }
  heldAmbience=null;
  const operation={id:track?.id,seq:ambienceSeq+1};
  const pending=startTrack(track,options);
  operation.promise=pending.finally(()=>{if(ambienceLoad===operation)ambienceLoad=null;});
  ambienceLoad=operation;
  return operation.promise;
 }
 async function startTrack(track,{manual=!!track?.source||!!track?.url?.startsWith('tisya-media://'),collection=null,ambience=false,fadeSeconds=.6,offset=0}={}){
  check(!disposed,'AUDIO_DISPOSED','音频控制器已释放');check(track&&typeof track.id==='string'&&track.id,'AUDIO_TRACK','音轨缺少稳定 ID');
  if(ambience?!cfg.ambOn:!cfg.bgmOn||(!manual&&manualQueue))return state();
  const previousManual=manualQueue,previousQueue=worldQueue;
  if(!ambience){worldQueue=collection;manualQueue=manual;loadingMusic=track.id;}
  const token=ambience?++ambienceSeq:++sequence;
  const stale=()=>disposed||token!==(ambience?ambienceSeq:sequence);
  if(ambience)cancelNativeStart('amb');
  else{cancelLoad();pendingBgm=null;lastError=''}
  if(manual&&(ensure()?.state==='suspended'||pendingAmb)){await unlock();if(stale())return state()}
  if(!manual&&ensure()?.state==='suspended'){
   if(ambience)pendingAmb=track;else{pendingBgm=track;loadingMusic='';}
   arm();emit();return state();
  }
  if(!ambience&&(track.source||track.url?.startsWith('tisya-media://'))){
   const op=request=new AbortController();emit();
   let timer;
   const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('timeout')),95000);
    op.signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true});
   });
   const guard=job=>Promise.race([job,timeout]);
   try{
    const getLyrics=!track.lrc&&['网易云','QQ音乐'].includes(track.source)&&sources.lyrics;
    const lyrics=getLyrics?Promise.resolve().then(()=>sources.lyrics(track,op.signal)).catch(()=>null):null;
    const media=await guard(track.source==='QQ音乐'&&track.qqPreview&&sources.playback?sources.playback(track,op.signal):
     Promise.resolve(track.source?sources.stream(track,op.signal):resolveLocal?.(track.url)).then(url=>({url})));
    if(stale())return state();
    check(media.url,'AUDIO_SOURCE','音源不可用');
    const viaHost=(media.preview||win.location?.protocol==='tauri:'||win.location?.hostname==='tauri.localhost')&&['网易云','QQ音乐'].includes(track.source)&&sources.hostAudio;
    const player=nativePending=new win.Audio();
    if(!viaHost)player.src=media.url;
    player.volume=cfg.muted?0:clamp(cfg.bgmVolume);player.loop=!manual||cfg.loopMode==='single';if(offset)player.currentTime=offset;
    const early=viaHost?await guard(hostPlay(player,media,op,media.preview?60:track.duration)):await guard(player.play());
    if(stale()){player.pause();return state()}
    nativePending=null;request=null;stopNative('bgm');if(active)fade(active,.12);active=null;
    nativeBgm=player;current=track;preview=!!media.preview;lyricOffset=media.offset||0;progressive=early===true;
    lyrics?.then(raw=>{
     if(nativeBgm!==player||disposed||current?.lrc||typeof raw!=='string'||raw.length>65536)return;
     automaticLrc=raw;emit();
    });
    loadingMusic='';paused=false;resumeOffset=0;
    player.onended=()=>{if(nativeBgm===player)ended('native')};
    player.onerror=()=>{if(nativeBgm===player){lastError='AUDIO_STREAM';stopNative('bgm');emit()}};
    emit();return state();
   }catch{
    if(stale())return state();cancelLoad();loadingMusic='';worldQueue=previousQueue;manualQueue=previousManual&&!!current;lastError='AUDIO_SOURCE';emit();
    fail('AUDIO_SOURCE',track.source?'平台没有可用的公开音源，请到原站查看或更换曲目。':'本地音频不可用，请检查原件。');
   }finally{clearTimeout(timer)}
  }
  if(!ambience)current=track;
  emit();const c=ensure();
  const urls=track.urls??{loop:track.url};check(urls?.loop,'AUDIO_URL','音轨缺少循环或完整文件地址');
  try{
   if(!c)fail('AUDIO_CONTEXT','使用原生音频播放');
   const loopPromise=decode(urls.loop),introPromise=urls.intro?decode(urls.intro):Promise.resolve(null),[intro,loop]=await Promise.all([introPromise,loopPromise]);
   if(stale())return state();
   const voice={id:track.id,gain:c.createGain(),intro:null,loop:null,startedAt:c.currentTime-offset,introDuration:intro?.duration??0,loopDuration:loop.duration};
   voice.gain.gain.setValueAtTime(.0001,c.currentTime);voice.gain.gain.exponentialRampToValueAtTime(1,c.currentTime+Math.max(.12,fadeSeconds));voice.gain.connect(ambience?ambBus:bgmBus);
   if(ambience){if(amb?.voice)fade(amb.voice,.5);stopNative('amb');amb={id:track.id,track,voice};}else{if(active)fade(active,fadeSeconds);stopNative('bgm');active=voice;}
   if(intro){const src=c.createBufferSource();src.buffer=intro;src.connect(voice.gain);if(offset<intro.duration)src.start(c.currentTime+.02,offset);voice.intro=src;const join=voice.startedAt+.02+intro.duration;const loopSrc=c.createBufferSource();loopSrc.buffer=loop;loopSrc.loop=ambience||!manual||cfg.loopMode==='single';loopSrc.connect(voice.gain);const now=c.currentTime;if(join>now+.01)loopSrc.start(join);else loopSrc.start(now,Math.max(0,(now-join)%loop.duration));voice.loop=loopSrc;if(!ambience)loopSrc.onended=()=>ended(voice);}
   else{const src=c.createBufferSource();src.buffer=loop;src.loop=ambience||!manual||cfg.loopMode==='single';src.connect(voice.gain);src.start(c.currentTime+.02,offset%loop.duration);voice.loop=src;if(!ambience)src.onended=()=>ended(voice);}
   if(ambience)pendingAmb=null;else{pendingBgm=null;loadingMusic='';paused=false;}emit();return state();
  }catch(error){
   if(stale())return state();
   // Native audio is the complete-file fallback, not an extra layer playing on top.
   try{
    const url=urls.loop.startsWith('tisya-media://')?await resolveLocal?.(urls.loop):urls.loop;
    if(stale())return state();
    check(url,'AUDIO_SOURCE','本地音频不可用');
    const audio=new win.Audio(url);
    audio.crossOrigin='anonymous';audio.loop=ambience||!manual||cfg.loopMode==='single';
    audio.volume=cfg.muted?0:clamp(ambience?cfg.ambVolume:cfg.bgmVolume)*(ambience ? .75 : 1);
    if(offset>0)audio.currentTime=offset;
    if(!ambience)audio.onended=()=>{if(nativeBgm===audio)ended('native');};
    const channel=ambience?'amb':'bgm';
    startingNative.set(channel,audio);
    try{await audio.play();}finally{if(startingNative.get(channel)===audio)startingNative.delete(channel);}
    if(stale()){audio.pause();return state();}
    if(ambience){
     if(amb?.voice)fade(amb.voice,.2);
     stopNative('amb');nativeAmb=audio;amb={id:track.id,track};pendingAmb=null;
    }else{
     if(active)fade(active,.2);active=null;stopNative('bgm');nativeBgm=audio;
     pendingBgm=null;loadingMusic='';paused=false;
    }
    volumes();emit();return state();
   }catch(fallback){if(stale())return state();if(ambience)pendingAmb=null;else{pendingBgm=null;loadingMusic='';manualQueue=false;lastError='AUDIO_STREAM'}onError(fallback);emit();return state();}
  }
 }
 function positionOf(player,voice){
  if(player)return {current:player.currentTime||0,duration:player.duration||0};
  if(!voice||!ctx)return {current:0,duration:0};
  const elapsed=Math.max(0,ctx.currentTime-voice.startedAt),intro=voice.introDuration||0,loop=voice.loopDuration||0;
  return {current:elapsed<=intro?elapsed:intro+(elapsed-intro)%Math.max(.1,loop),duration:intro+loop};
 }
 const position=()=>positionOf(nativeBgm,active);
 async function resume(){
  if(disposed)return state();
  const room=heldAmbience;
  if(nativeBgm){
   const token=sequence,player=nativeBgm;
   await player.play();
   if(disposed||token!==sequence||player!==nativeBgm)return state();
   paused=false;emit();
  }else if(current)await play(current,{manual:true,collection:worldQueue,offset:resumeOffset});
  if(room&&room===heldAmbience&&!disposed&&cfg.ambOn){
   if(!current)paused=false;
   await play(room.track,{manual:true,ambience:true,offset:room.offset});
  }
  return state();
 }
 async function seek(ratio){
  const duration=paused&&!nativeBgm?heldDuration:position().duration;
  if(!Number.isFinite(duration)||!duration)return state();
  const target=clamp(ratio)*duration;
  if(paused&&!nativeBgm){resumeOffset=target;emit();return state()}if(nativeBgm){nativeBgm.currentTime=target;emit();return state();}if(current)return play(current,{manual:true,collection:worldQueue,offset:target});return state();
 }
 function setLoopMode(mode){check(['single','list','shuffle'].includes(mode),'AUDIO_LOOP','循环模式无效');cfg.loopMode=mode;syncLoopMode();saveSettings();emit();return state();}
 async function unlock(){const c=ensure();if(c?.state==='suspended')try{await c.resume()}catch{}if(c?.state==='suspended')return state();disarm();if(pendingBgm&&!disposed){const next=pendingBgm;pendingBgm=null;await play(next,{manual:false});}if(pendingAmb&&!disposed){const next=pendingAmb;pendingAmb=null;await play(next,{manual:false,ambience:true});}return state();}
 function pause({fadeSeconds=.35}={}){
  sequence++;ambienceSeq++;cancelNativeStart('amb');floorVersion++;clearShort();cancelLoad();loadingMusic='';
  if(current)manualQueue=true;
  if(!paused){const time=position();heldDuration=time.duration;resumeOffset=time.current;}
  if(amb)heldAmbience={track:amb.track,offset:positionOf(nativeAmb,amb.voice).current};
  if(active){fade(active,fadeSeconds);active=null;}
  if(amb?.voice)fade(amb.voice,fadeSeconds);
  amb=null;stopNative('amb');
  if(nativeBgm)try{nativeBgm.pause();}catch{}
  paused=true;pendingBgm=null;pendingAmb=null;emit();return state();
 }
 function releaseMusic(){
  sequence++;cancelLoad();loadingMusic='';pendingBgm=null;
  if(active)fade(active,.15);active=null;stopNative('bgm');
  worldQueue=null;current=null;manualQueue=paused=false;lastError='';resumeOffset=heldDuration=0;emit();
 }
 function clearScene(){
  if(worldQueue)worldQueue=current?[current]:null;
  floorVersion++;ambienceSeq++;cancelNativeStart('amb');pendingAmb=null;heldAmbience=null;
  if(amb?.voice)fade(amb.voice,.15);amb=null;stopNative('amb');
  clearShort();
  if(!manualQueue)releaseMusic();else emit();
 }
 function stop(){pause({fadeSeconds:.15});heldAmbience=null;resumeOffset=heldDuration=0;worldQueue=null;current=null;manualQueue=paused=false;lastError='';stopNative('bgm');stopNative('amb');emit();return state();}
 async function sfx(track){
  if(disposed||!cfg.sfxOn||cfg.muted||!clamp(cfg.sfxVolume))return false;
  const version=sceneVersion,url=track?.url??track;
  check(typeof url==='string'&&url,'AUDIO_SFX','音效缺少地址');
  const c=ensure();if(!c)return false;
  try{
   const buffer=await decode(url);
   if(disposed||sceneVersion!==version){discardedShort++;return false;}
   const source=c.createBufferSource();source.buffer=buffer;source.connect(sfxBus);
   source.onended=()=>shortVoices.delete(source);
   source.start();shortVoices.add(source);if(c.state==='suspended')arm();return true;
  }catch(error){
   if(disposed||sceneVersion!==version)discardedShort++;else onError(error);
   return false;
  }
 }
 function setVolume(kind,value){check(['bgm','ambience','sfx'].includes(kind),'AUDIO_VOLUME','音量通道无效');const key={bgm:'bgmVolume',ambience:'ambVolume',sfx:'sfxVolume'}[kind];cfg[key]=clamp(value);if(kind==='sfx'&&!cfg[key])clearShort();void Promise.resolve(persist(clone(cfg))).catch(onError);volumes();emit();return state();}
 function setEnabled(kind,value){check(['bgm','ambience','sfx'].includes(kind),'AUDIO_CHANNEL','音频通道无效');cfg[{bgm:'bgmOn',ambience:'ambOn',sfx:'sfxOn'}[kind]]=!!value;if(!value&&kind==='bgm')releaseMusic();if(!value&&kind==='sfx')clearShort();if(!value&&kind==='ambience'){heldAmbience=null;ambienceSeq++;cancelNativeStart('amb');pendingAmb=null;if(amb?.voice)fade(amb.voice,.2);amb=null;stopNative('amb');}void Promise.resolve(persist(clone(cfg))).catch(onError);volumes();emit();return state();}
 function report(){return {format:'tisya.audio-report/1',...state(),discardedShort,sharedAmbience,topPlayer:cfg.topPlayer,showLyrics:cfg.showLyrics,lyricTracks:cfg.playlist.filter(row=>row.lrc).length,hasContext:!!ctx,contextState:ctx?.state??'unavailable',cacheAvailable:!!cache};}
 return {play,capturePlayback,pause,resume,releaseMusic,clearScene,position,clock:()=>paused&&!nativeBgm?{current:resumeOffset,duration:heldDuration}:position(),setPlayer,currentTrack:()=>current?{...clone(current),lrc:current.lrc||automaticLrc,lyricOffset,preview}:null,sources,seek,setLoopMode,setPlaylist,addTrack,removeTrack,next:()=>next(),previous:()=>next({previous:true}),playlist:()=>clone(cfg.playlist),stop,unlock,sfx,setVolume,setEnabled,state,report,settings:()=>clone(cfg),subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},dispose(){disposed=true;disarm();clearShort();heldAmbience=null;sequence++;ambienceSeq++;cancelNativeStart('amb');cancelLoad();if(active)fade(active,0);if(amb?.voice)fade(amb.voice,0);stopNative('bgm');stopNative('amb');listeners.clear();try{ctx?.close()}catch{}ctx=null;}};
}

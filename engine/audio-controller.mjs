import {fail,clone} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const clamp=value=>Math.max(0,Math.min(1,Number(value)||0));
export const AUDIO_DEFAULTS=Object.freeze({bgmOn:true,ambOn:true,sfxOn:true,bgmVolume:.48,ambVolume:.32,sfxVolume:.42,muted:false,loopMode:'single',keepBackground:false});

// One controller owns all long-lived audio. Long tracks can stay native streams;
// decoded buffers are reserved for exact intro/loop joins and short effects.
export function createAudioController({cache=null,win=globalThis.window,settings={},onState=()=>{},onError=()=>{},persist=()=>{}}={}){
 const cfg={...AUDIO_DEFAULTS,...clone(settings)};let ctx=null,master=null,bgmBus=null,ambBus=null,sfxBus=null,active=null,amb=null,current=null,nativeBgm=null,nativeAmb=null,sequence=0,paused=false,disposed=false,resumeOffset=0,pendingBgm=null,pendingAmb=null;
 const listeners=new Set(),state=()=>({status:disposed?'disposed':paused?'paused':active||nativeBgm?'playing':pendingBgm||pendingAmb?'pending':'idle',track:current?.id??null,ambience:amb?.id??null,playing:!paused&&!!(active||nativeBgm),loading:!!(pendingBgm||pendingAmb),decodedVoices:Number(!!active)+Number(!!amb),nativeVoices:Number(!!nativeBgm)+Number(!!nativeAmb),muted:cfg.muted,volume:{bgm:cfg.bgmVolume,ambience:cfg.ambVolume,sfx:cfg.sfxVolume}});
 function emit(){const value=state();onState(value);for(const fn of listeners)fn(value);}
 function ensure(){
  if(disposed)return null;if(ctx)return ctx;const AC=win?.AudioContext??win?.webkitAudioContext;if(!AC)return null;ctx=new AC();master=ctx.createGain();bgmBus=ctx.createGain();ambBus=ctx.createGain();sfxBus=ctx.createGain();bgmBus.connect(master);ambBus.connect(master);sfxBus.connect(master);master.connect(ctx.destination);volumes(true);return ctx;
 }
 function volumes(immediate=false){
  if(!ctx)return;const values=[[bgmBus,cfg.muted||!cfg.bgmOn?0:clamp(cfg.bgmVolume)],[ambBus,cfg.muted||!cfg.ambOn?0:clamp(cfg.ambVolume)*.75],[sfxBus,cfg.muted||!cfg.sfxOn?0:clamp(cfg.sfxVolume)*.85]];
  for(const [bus,value]of values){if(immediate)bus.gain.setValueAtTime(value,ctx.currentTime);else bus.gain.setTargetAtTime(value,ctx.currentTime,.06);}
  if(nativeBgm)nativeBgm.volume=cfg.muted?0:clamp(cfg.bgmVolume);if(nativeAmb)nativeAmb.volume=cfg.muted?0:clamp(cfg.ambVolume)*.75;
 }
 async function bytes(url){
  if(cache&&/^https:\/\//iu.test(typeof url==='string'?url:url.url)){
   const asset=typeof url==='string'?{id:url,url}:url;let blob=await cache.readBytes(asset);if(!blob){await cache.download(asset);blob=await cache.readBytes(asset);}if(blob)return blob.arrayBuffer();
  }
  const res=await fetch(url,{mode:'cors'});if(!res.ok)fail('AUDIO_HTTP','音频下载失败：HTTP '+res.status);return res.arrayBuffer();
 }
 async function decode(url){const c=ensure();if(!c)fail('AUDIO_CONTEXT','当前宿主不支持 Web Audio');return c.decodeAudioData(await bytes(url));}
 function fade(voice,seconds=.45){
  if(!voice)return;if(ctx&&voice.gain){const now=ctx.currentTime;try{voice.gain.gain.cancelScheduledValues(now);voice.gain.gain.setValueAtTime(Math.max(.0001,voice.gain.gain.value),now);voice.gain.gain.exponentialRampToValueAtTime(.0001,now+Math.max(.08,seconds));}catch{}setTimeout(()=>{try{voice.intro?.stop()}catch{}try{voice.loop?.stop()}catch{}try{voice.source?.stop()}catch{}try{voice.gain.disconnect()}catch{}},seconds*1000+100);}
 }
 function stopNative(kind){const audio=kind==='amb'?nativeAmb:nativeBgm;if(audio){try{audio.pause();audio.removeAttribute('src');audio.load?.();}catch{}}if(kind==='amb')nativeAmb=null;else nativeBgm=null;}
 async function play(track,{manual=false,ambience=false,fadeSeconds=.6,offset=0}={}){
  check(!disposed,'AUDIO_DISPOSED','音频控制器已释放');check(track&&typeof track.id==='string'&&track.id,'AUDIO_TRACK','音轨缺少稳定 ID');
  if(manual)await unlock();if(ambience&&!cfg.ambOn||!ambience&&!cfg.bgmOn)return state();const token=++sequence;if(!ambience)current=track;
  if(ambience){amb={id:track.id};}emit();const c=ensure();if(c?.state==='suspended'&&!manual){if(ambience)pendingAmb=track;else pendingBgm=track;emit();return state();}
  const urls=track.urls??{loop:track.url};check(urls?.loop,'AUDIO_URL','音轨缺少循环或完整文件地址');
  try{
   if(!c)fail('AUDIO_CONTEXT','使用原生音频播放');
   const loopPromise=decode(urls.loop),introPromise=urls.intro&&offset===0?decode(urls.intro):Promise.resolve(null),intro=await introPromise,loop=await loopPromise;
   if(token!==sequence||disposed)return state();
   const voice={id:track.id,gain:c.createGain(),intro:null,loop:null,startedAt:c.currentTime-offset,introDuration:intro?.duration??0,loopDuration:loop.duration};
   voice.gain.gain.setValueAtTime(.0001,c.currentTime);voice.gain.gain.exponentialRampToValueAtTime(1,c.currentTime+Math.max(.12,fadeSeconds));voice.gain.connect(ambience?ambBus:bgmBus);
   if(ambience){if(amb?.voice)fade(amb.voice,.5);amb={id:track.id,voice};}else{if(active)fade(active,fadeSeconds);stopNative('bgm');active=voice;}
   if(intro){const src=c.createBufferSource();src.buffer=intro;src.connect(voice.gain);src.start(c.currentTime+.02);voice.intro=src;const join=voice.startedAt+.02+intro.duration;const loopSrc=c.createBufferSource();loopSrc.buffer=loop;loopSrc.loop=true;loopSrc.connect(voice.gain);const now=c.currentTime;if(join>now+.01)loopSrc.start(join);else loopSrc.start(now,Math.max(0,(now-join)%loop.duration));voice.loop=loopSrc;}
   else{const src=c.createBufferSource();src.buffer=loop;src.loop=true;src.connect(voice.gain);src.start(c.currentTime+.02,offset%loop.duration);voice.loop=src;}
   if(ambience)pendingAmb=null;else pendingBgm=null;paused=false;emit();return state();
  }catch(error){
   if(token!==sequence||disposed)return state();
   // Native audio is the complete-file fallback, not an extra layer playing on top.
   try{
    if(ambience){if(amb?.voice)fade(amb.voice,.2);stopNative('amb');}else{if(active)fade(active,.2);active=null;stopNative('bgm');}
    const audio=new win.Audio(urls.loop);audio.crossOrigin='anonymous';audio.loop=cfg.loopMode==='single';audio.volume=clamp(ambience?cfg.ambVolume:cfg.bgmVolume);if(offset>0)audio.currentTime=offset;await audio.play();if(ambience)nativeAmb=audio;else nativeBgm=audio;if(ambience)pendingAmb=null;else pendingBgm=null;paused=false;emit();return state();
   }catch(fallback){if(ambience)pendingAmb=null;else pendingBgm=null;onError(fallback);emit();return state();}
  }
 }
 function position(){
  if(nativeBgm)return {current:nativeBgm.currentTime||0,duration:nativeBgm.duration||0};
  if(!active||!ctx)return {current:0,duration:0};const elapsed=Math.max(0,ctx.currentTime-active.startedAt),intro=active.introDuration||0,loop=active.loopDuration||0;
  return {current:elapsed<=intro?elapsed:intro+(elapsed-intro)%Math.max(.1,loop),duration:intro+loop};
 }
 async function resume(){
  if(disposed)return state();if(nativeBgm){await nativeBgm.play();paused=false;emit();return state();}if(current)return play(current,{manual:true,offset:resumeOffset});return state();
 }
 async function seek(ratio){
  const position=position(),target=clamp(ratio)*position.duration;if(nativeBgm){nativeBgm.currentTime=target;emit();return state();}if(current)return play(current,{manual:true,offset:Math.max(0,target-(active?.introDuration??0))});return state();
 }
 function setLoopMode(mode){check(['single','list','shuffle'].includes(mode),'AUDIO_LOOP','循环模式无效');cfg.loopMode=mode;void Promise.resolve(persist(clone(cfg))).catch(onError);emit();return state();}
 async function unlock(){const c=ensure();if(c?.state==='suspended')try{await c.resume()}catch{}if(pendingBgm&&!disposed){const next=pendingBgm;pendingBgm=null;await play(next,{manual:true});}if(pendingAmb&&!disposed){const next=pendingAmb;pendingAmb=null;await play(next,{manual:true,ambience:true});}return state();}
 function pause({fadeSeconds=.35}={}){sequence++;resumeOffset=position().current;if(active){fade(active,fadeSeconds);active=null;}if(amb?.voice){fade(amb.voice,fadeSeconds);amb=null;}if(nativeBgm)try{nativeBgm.pause()}catch{}if(nativeAmb)try{nativeAmb.pause()}catch{}paused=true;pendingBgm=null;pendingAmb=null;emit();return state();}
 function stop(){pause({fadeSeconds:.15});resumeOffset=0;current=null;stopNative('bgm');stopNative('amb');return state();}
 function sfx(track){if(disposed||!cfg.sfxOn||cfg.muted)return Promise.resolve(false);const url=track?.url??track;check(typeof url==='string'&&url,'AUDIO_SFX','音效缺少地址');return (async()=>{const c=ensure();if(!c)return false;try{const buffer=await decode(url);if(disposed)return false;const source=c.createBufferSource();source.buffer=buffer;source.connect(sfxBus);source.start();return true;}catch(error){onError(error);return false;}})();}
 function setVolume(kind,value){check(['bgm','ambience','sfx'].includes(kind),'AUDIO_VOLUME','音量通道无效');const key={bgm:'bgmVolume',ambience:'ambVolume',sfx:'sfxVolume'}[kind];cfg[key]=clamp(value);void Promise.resolve(persist(clone(cfg))).catch(onError);volumes();emit();return state();}
 function setEnabled(kind,value){check(['bgm','ambience','sfx'].includes(kind),'AUDIO_CHANNEL','音频通道无效');cfg[{bgm:'bgmOn',ambience:'ambOn',sfx:'sfxOn'}[kind]]=!!value;if(!value&&kind==='bgm'){if(active){fade(active,.2);active=null;}stopNative('bgm');current=null;}if(!value&&kind==='ambience'){if(amb?.voice)fade(amb.voice,.2);amb=null;stopNative('amb');}void Promise.resolve(persist(clone(cfg))).catch(onError);volumes();emit();return state();}
 function report(){return {format:'tisya.audio-report/1',...state(),hasContext:!!ctx,contextState:ctx?.state??'unavailable',cacheAvailable:!!cache};}
 return {play,pause,resume,position,seek,setLoopMode,stop,unlock,sfx,setVolume,setEnabled,state,report,settings:()=>clone(cfg),subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},dispose(){disposed=true;sequence++;if(active)fade(active,0);if(amb?.voice)fade(amb.voice,0);stopNative('bgm');stopNative('amb');listeners.clear();try{ctx?.close()}catch{}ctx=null;}};
}

import {layout} from './kokoro-layout.mjs';
import {kernel} from './kokoro-ort.mjs';
import {kokoroWorker} from './kokoro-worker.mjs';
import {problem,safeCode} from './synthesis-net.mjs';
import {normalizeMix} from './voice-recipe.mjs';

const sha='f350b705df88782a1309b92eaead01c6e1ab3fbcda2cac147a0f5a054d62ed4f';
const key='kokoro:'+sha;
const check=signal=>{if(signal?.aborted)throw problem('MEDIA_CANCEL');};
export function voiceWav(pcm,volume=100){
 if(!pcm?.length||pcm.length>24000*240||!Number.isInteger(volume)||volume<0||volume>100)throw problem('MEDIA_INFER');
 const data=new ArrayBuffer(44+pcm.length*2),v=new DataView(data);
 const str=(off,t)=>{for(const c of t)v.setUint8(off++,c.charCodeAt(0));};
 str(0,'RIFF');v.setUint32(4,data.byteLength-8,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);
 v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,data.byteLength-44,true);
 let peak=.01;for(const x of pcm)peak=Math.max(peak,Math.abs(x));
 if(!Number.isFinite(peak))throw problem('MEDIA_INFER');
 const gain=Math.min(3,.93/peak)*volume/100;
 for(let i=0;i<pcm.length;i++)v.setInt16(44+2*i,Math.round(pcm[i]*gain*32767),true);
 return new Blob([data],{type:'audio/wav'});
}
function spawn(win){
 const script=kernel+'\n;('+kokoroWorker.toString()+')('+JSON.stringify(layout)+',voiceOrt);';
 const url=win.URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
 try{return new win.Worker(url);}finally{win.URL.revokeObjectURL(url);}
}
// Shared immutable engine asset. Transient speech never enters Matrix or the media store.
export function offlineVoice(win,store,makeWorker=spawn){
 let worker=null,busy=null,sleep=null,serial=0,revision=0,bytes=0;
 const stats={stage:'empty',code:'OK',requests:0,hits:0,imports:0};
 const clips=new Map();
 const report=()=>({...stats,loaded:!!worker,cached:clips.size});
 const installed=async()=>!!(await store?.voicePack?.('has',key));
 function drop(){
  clearTimeout(sleep);const w=worker;worker=null;
  if(w){w.onmessage=w.onerror=null;w.terminate();}
 }
 function reset(){
  revision++;busy?.();drop();clips.clear();bytes=0;
  stats.stage='empty';stats.code='OK';
 }
 function finish(err){
  stats.code=err?safeCode(err,'MEDIA_ENGINE'):'OK';
  stats.stage=!err?'available':stats.code==='MEDIA_CANCEL'?'empty':stats.code==='MEDIA_TIMEOUT'?'timeout':
   ['MEDIA_NO_PACK','MEDIA_ENGINE','MEDIA_SAVE'].includes(stats.code)?'unavailable':'error';
 }
 async function install(file,signal){
  const id=++revision;stats.stage='collecting';stats.code='OK';
  try{
   check(signal);
   if(file?.size!==layout.bytes)throw problem('MEDIA_PACK');
   const buffer=await file.arrayBuffer();check(signal);
   if(!win.crypto?.subtle||!store?.voicePack)throw problem('MEDIA_ENGINE');
   const digest=await win.crypto.subtle.digest('SHA-256',buffer);check(signal);
   if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!==sha)throw problem('MEDIA_PACK');
   if(revision!==id)throw problem('MEDIA_CANCEL');
   await store.voicePack('put',key,new Blob([buffer],{type:'application/octet-stream'}),signal);
   check(signal);
   if(revision!==id||!await installed())throw problem('MEDIA_SAVE');
   if(revision===id){stats.imports++;finish();}
  }catch(err){
   const failure=problem(signal.reason?.name==='TimeoutError'?'MEDIA_TIMEOUT':signal.aborted?'MEDIA_CANCEL':safeCode(err,'MEDIA_SAVE'));
   if(revision===id)finish(failure);throw failure;
  }
 }
 async function remove(signal){
  reset();check(signal);
  if(!store?.voicePack)throw problem('MEDIA_SAVE');
  try{await store.voicePack('delete',key,null,signal);}
  catch{const err=problem(signal.aborted?'MEDIA_CANCEL':'MEDIA_SAVE');finish(err);throw err;}
 }
 function request(message,signal){
  return new Promise((resolve,reject)=>{
   check(signal);
   const active=worker;
   const abort=()=>{done(problem('MEDIA_CANCEL'));if(active===worker)drop();};
   function done(err,val){
    if(busy!==abort)return;
    busy=null;signal.removeEventListener('abort',abort);
    active.onmessage=active.onerror=null;
    if(err)reject(err);else resolve(val);
   }
   busy=abort;
   signal.addEventListener('abort',abort,{once:true});
   active.onerror=()=>done(problem('MEDIA_ENGINE'));
   active.onmessage=({data})=>{
    if(data.kind==='error')done(problem(data.code));
    if(data.kind===(message.kind==='load'?'ready':'sample'))done(null,data.pcm);
   };
   try{active.postMessage(message,message.file?[message.file]:[]);}catch{done(problem('MEDIA_ENGINE'));}
  });
 }
 async function speak(profile,line,signal){
  const mix=normalizeMix(profile.mix);
  const id=JSON.stringify([line,mix,profile.pause,profile.volume]);
  const rev=revision,ticket=++serial;
  stats.requests++;stats.stage='collecting';stats.code='OK';
  clearTimeout(sleep);
  try{
   check(signal);
   if(clips.has(id)){
    const audio=clips.get(id);clips.delete(id);clips.set(id,audio);stats.hits++;finish();return audio;
   }
   if(!worker){
    const blob=await store?.voicePack?.('get',key);check(signal);
    if(rev!==revision)throw problem('MEDIA_CANCEL');
    if(!blob)throw problem('MEDIA_NO_PACK');
    if(blob.size!==layout.bytes)throw problem('MEDIA_PACK');
    const file=await blob.arrayBuffer();check(signal);
    if(rev!==revision)throw problem('MEDIA_CANCEL');
    worker=makeWorker(win);
    await request({kind:'load',file},signal);
   }
   check(signal);
   const pcm=await request({kind:'speak',...mix,line,pause:profile.pause},signal);
   check(signal);
   const blob=voiceWav(pcm,profile.volume);
   if(blob.size<=8*1024*1024){
    clips.set(id,blob);bytes+=blob.size;
    while(clips.size>16||bytes>8*1024*1024){
     const old=clips.keys().next().value;bytes-=clips.get(old).size;clips.delete(old);
    }
   }
   finish();return blob;
  }catch(error){
   const e=problem(signal.reason?.name==='TimeoutError'?'MEDIA_TIMEOUT':safeCode(error,'MEDIA_ENGINE'));
   if(rev===revision&&ticket===serial){
    if(!['MEDIA_LENGTH','MEDIA_PHONEME'].includes(e.code))drop();
    finish(e);
   }
   throw e;
  }finally{
   if(worker&&rev===revision&&ticket===serial)sleep=setTimeout(drop,90000);
  }
 }
 return {speak,report,reset,installed,install,remove};
}

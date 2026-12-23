import {synthesisNet,problem,codes,safeCode,credential} from './synthesis-net.mjs';
import {offlineVoice} from './offline-voice.mjs';
import {readAs} from './local-voice.mjs';
import {forSpeaker,profileId,voiceTargets,isActor} from './synthesis-profiles.mjs';

export function localVoices(win){
 try{return (win.speechSynthesis?.getVoices?.()??[]).filter(v=>v.localService===true&&v.voiceURI)
  .map(v=>({id:v.voiceURI,label:[v.name,v.lang].filter(Boolean).join(' · '),raw:v}));}catch{return [];}
}
export function spokenLine(button){
 const frame=button.closest('.tisya-dialogue,[data-tisya-presentation="voice"]');
 if(!frame||!button.closest('[data-tisya-prose-root]'))return null;
 const dialogue=frame.matches('.tisya-dialogue');
 const body=frame.querySelector(dialogue?'.tisya-dialogue-text':'.tisya-presentation-transcript');
 if(!body||frame.querySelector('audio')||body.closest('[hidden],[aria-hidden=true]'))return null;
 const copy=body.cloneNode(true);
 for(const n of copy.querySelectorAll('[style]'))if(n.style.display==='none'||n.style.visibility==='hidden')n.remove();
 for(const n of copy.querySelectorAll('template,script,style,[hidden],[aria-hidden=true],button:not(.tisya-archive-link),rt,svg,.tisya-inline-thought,details,aside,audio,video'))n.remove();
 return {name:frame.querySelector('.tisya-dialogue-heading strong')?.textContent?.trim(),
  entity:dialogue?frame.dataset.entity:body.dataset.speaker,text:copy.textContent.trim()};
}
export function createMediaReader({win,store,offline=offlineVoice(win,store),atlas,scope,commit,notify=()=>{},net=synthesisNet()}){
 let current=null,dead=false,key='',keyOwner,stage='empty',code='OK',requests=0,played=0,stopped=0;
 let artJob=null;
 const image={stage:'empty',code:'OK',requests:0,retrieved:0,previews:0};
 const report=()=>({stage,code,requests,played,stopped,active:!!current,offline:offline.report(),image:{...image}});
 function trackImage(signal,recover){
  const id=artJob={};
  image[recover?'retrieved':'requests']++;image.stage='collecting';image.code='OK';
  const abort=()=>finish(signal.reason?.name==='TimeoutError'?problem('MEDIA_TIMEOUT'):problem('MEDIA_CANCEL'));
  function finish(error){
   signal.removeEventListener('abort',abort);
   if(id!==artJob)return;
   artJob=null;
   const failure=error?safeCode(error):'OK';
   image.code=failure;
   image.stage=!error?'available':failure==='MEDIA_CANCEL'?'empty':failure==='MEDIA_TIMEOUT'?'timeout':
    ['MEDIA_BUSY','MEDIA_LIMIT','MEDIA_STORAGE','MEDIA_KEY','MEDIA_AUTH','MEDIA_DENIED'].includes(failure)?'unavailable':'error';
   if(!error)image.previews++;
  }
  signal.addEventListener('abort',abort,{once:true});
  return finish;
 }
 const valid=(owner)=>!dead&&scope()===owner;
 const guard=owner=>{if(!valid(owner))throw problem('MEDIA_CHANGED');};
 function remember(raw){
  key=raw?credential('voice',raw):'';keyOwner=scope();
 }
 function token(){return valid(keyOwner)?key:'';}
 function end(job,err){
  if(job!==current||!job)return;
  current=null;clearTimeout(job.timer);job.ctrl.abort(err?.code==='MEDIA_TIMEOUT'?new DOMException('Timeout','TimeoutError'):undefined);
  job.button?.removeAttribute('aria-pressed');job.button?.removeAttribute('data-speaking');
  if(job.utterance){job.utterance.onend=job.utterance.onerror=null;win.speechSynthesis.cancel();}
  if(job.audio){job.audio.onended=job.audio.onerror=null;job.audio.pause();job.audio.removeAttribute('src');}
  if(job.url)win.URL.revokeObjectURL(job.url);
  code=err?safeCode(err):'OK';
  stage=!err?'available':code==='MEDIA_CANCEL'?'empty':code==='MEDIA_TIMEOUT'?'timeout':['MEDIA_OFF','MEDIA_TARGET','MEDIA_VOICE','MEDIA_KEY','MEDIA_NO_PACK','MEDIA_ENGINE'].includes(code)?'unavailable':'error';
  if(code==='MEDIA_CANCEL')stopped++;
  else if(err&&valid(job.owner))job.notify(codes[code]);
 }
 function stop(root){
  if(current&&(!root||root.contains(current.button)))end(current,problem('MEDIA_CANCEL'));
 }
 function reset(){stop();offline.reset();key='';keyOwner=null;artJob=null;image.stage='empty';image.code='OK';stage='empty';code='OK';}
 function live(job){
  if(current!==job)return false;
  if(!valid(job.owner)||job.button&&!job.button.isConnected){stop();return false;}
  return true;
 }
 // WebViews can require another gesture after synthesis. Reuse the received
 // audio on that gesture, retaining only one short-lived, chat-owned clip.
 async function playClip(job){
  try{
   job.waitForTap=false;
   await job.audio.play();
   if(live(job)){job.button?.setAttribute('data-speaking','playing');played++;}
  }catch(error){
   if(!live(job))return;
   if(error?.name!=='NotAllowedError'||!job.button||job.retried)return end(job,problem('MEDIA_PLAY'));
   job.waitForTap=true;
   job.button.setAttribute('data-speaking','ready');
   job.notify('音频已就绪。请再点一次播放，无需重新合成。');
  }
 }
 async function play({button,text,name,contact,entity,profile,notify:announce=notify,onJob,onClip}){
  const toggle=button&&current?.button===button;
  if(toggle&&current.waitForTap&&current.text===text){
   if(!live(current))return;
   current.retried=true;
   return playClip(current);
  }
  stop();if(dead||toggle)return;
  const job={owner:scope(),button,text,notify:announce,ctrl:new AbortController()};
  current=job;stage='collecting';code='OK';requests++;
  button?.setAttribute('aria-pressed','true');button?.setAttribute('data-speaking','waiting');
  job.timer=setTimeout(()=>end(job,problem('MEDIA_TIMEOUT')),185000);
  const done=()=>end(job),bad=()=>end(job,problem('MEDIA_PLAY'));
  try{
   if(!text?.trim()||text.length>1800||/lat_(?:sk|tk)_/iu.test(text))throw problem('MEDIA_INPUT');
   if(!profile){
    const view=await atlas.request();
    if(!live(job))return;
    if(view.contextKey!==job.owner)throw problem('MEDIA_CHANGED');
    const t=forSpeaker(view,{name,contact,entity});
    if(!t)throw problem('MEDIA_TARGET');
    profile=atlas.profile(t).profile;
   }
   if(!live(job))return;
   if(['local','multi','offline'].includes(profile.mode))text=readAs(text,profile.dictionary);
   if(profile.mode==='local'){
    const speech=win.speechSynthesis,voices=localVoices(win).filter(v=>v.id===profile.voice);
    if(voices.length!==1||!win.SpeechSynthesisUtterance)throw problem('MEDIA_VOICE');
    if(speech.speaking||speech.pending)throw problem('MEDIA_PLAY');
    const line=new win.SpeechSynthesisUtterance(text);
    line.voice=voices[0].raw;line.lang=line.voice.lang;line.rate=.5+profile.speed/100;line.pitch=.5+profile.pitch/100;line.volume=(profile.volume??100)/100;
    line.onend=()=>{if(current===job){job.utterance=null;done();}};line.onerror=bad;
    job.utterance=line;speech.speak(line);
   }else{
    if(profile.mode==='latent'){
     if(!token())throw problem('MEDIA_KEY');
     if(!win.confirm('将下面的文字发到 audio.latent.moe 合成，可能消耗额度。音色 '+profile.voice+
       (profile.tone?'\n演绎要求　'+profile.tone:'')+'\n\n'+text))return stop();
    }
    if(!live(job))return;
    const blob=profile.mode==='offline'?await offline.speak(profile,text,job.ctrl.signal):await net.speak(profile,text,{signal:job.ctrl.signal,key:profile.mode==='latent'?token():undefined,onJob});
    if(!live(job))return;
    if(profile.mode==='offline')onClip?.(blob);
    job.url=win.URL.createObjectURL(blob);
    const audio=job.audio=new win.Audio(job.url);audio.onended=done;audio.onerror=bad;
    return playClip(job);
   }
   if(live(job)){button?.setAttribute('data-speaking','playing');played++;}
  }catch(err){end(job,err);}
 }
 async function saveBatch(rows,active=()=>true){
  if(!rows.length||rows.length>100)throw problem('MEDIA_INPUT');
  const owner=scope(),check=()=>{guard(owner);if(!active())throw problem('MEDIA_CHANGED');};
  const view=await atlas.request();check();
  const available=new Map(voiceTargets(view).map(t=>[profileId(t),t]));
  if(view.contextKey!==owner)throw problem('MEDIA_CHANGED');
  let patch;
  for(const {target,version,data} of rows){
   const id=profileId(target),current=available.get(id);
   if(!current||current.label!==target.label||rows.length>1&&(!isActor(current)||version!==null))throw problem('MEDIA_CHANGED');
   available.delete(id);
   const next=atlas.profileChange(current,version,data);
   if(!patch)patch=next;else patch.changes.push(...next.changes);
  }
  await commit(patch,check);check();await atlas.afterCommit();check();
  return rows.map(r=>atlas.profile(r.target));
 }
 async function save(target,version,data,active){
  return (await saveBatch([{target,version,data}],active))[0];
 }
 const click=event=>{
  if(!event.isTrusted||event.defaultPrevented)return;
  const button=event.composedPath().find(n=>n?.matches?.('button.tisya-synthesis-read'));
  if(!button)return;
  const input=spokenLine(button);if(!input)return;
  event.preventDefault();event.stopPropagation();void play({button,...input});
 };
 win.document.addEventListener('click',click,true);
 return {net,offline,trackImage,voices:()=>localVoices(win),remember,token,report,play,stop,reset,save,saveBatch,scope,
  dispose(){reset();dead=true;win.document.removeEventListener('click',click,true);}};
}

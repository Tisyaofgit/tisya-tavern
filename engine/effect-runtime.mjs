import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const defaults={
 fade:{duration:380,frames:[{opacity:0},{opacity:1}]},
 'portrait-enter-left':{duration:520,frames:[{opacity:0,translate:'-3% 0'},{opacity:1,translate:'0 0'}]},
 'portrait-enter-right':{duration:520,frames:[{opacity:0,translate:'3% 0'},{opacity:1,translate:'0 0'}]},
 'portrait-change':{duration:380,frames:[{opacity:0},{opacity:1}]},
 'journey-emphasis':{duration:360,frames:[{opacity:.72},{opacity:1}]},
 shake:{duration:460,frames:[{translate:'0 0'},{translate:'-1.2% .6%'},{translate:'1% -.8%'},{translate:'-.8% .4%'},{translate:'.6% -.3%'},{translate:'0 0'}]},
 blackout:{duration:1400,overlay:'#000',frames:[{opacity:0},{opacity:1,offset:.35},{opacity:1,offset:.6},{opacity:0}]},
 'flash-white':{duration:650,overlay:'#fff',frames:[{opacity:0},{opacity:.9,offset:.12},{opacity:0}]},
 'flash-black':{duration:650,overlay:'#000',frames:[{opacity:0},{opacity:.92,offset:.12},{opacity:0}]},
 'flash-red':{duration:650,overlay:'#b3121a',frames:[{opacity:0},{opacity:.55,offset:.12},{opacity:0}]},
 'chapter-title':{duration:2600,frames:[{opacity:0,letterSpacing:'.6em'},{opacity:1,letterSpacing:'.18em',offset:.18},{opacity:1,letterSpacing:'.14em',offset:.8},{opacity:0,letterSpacing:'.12em'}]},
 'blood-title':{duration:1600,frames:[{opacity:0,filter:'blur(7px)'},{opacity:1,filter:'blur(0)',offset:.3},{opacity:1,filter:'blur(.3px)',offset:.75},{opacity:0,filter:'blur(2px)'}]},
 vibrate:{duration:0,frames:[]}
};
defaults['入场震动']=defaults.shake;defaults['液化血字']={duration:900,frames:[{opacity:0,filter:'blur(5px)',color:'#a41020'},{opacity:1,filter:'blur(0)',color:'#d34a5a',offset:.65},{opacity:.92,filter:'blur(.3px)',color:'#8f1424'}]};defaults['中央血字']=defaults['blood-title'];defaults['黑闪']=defaults['flash-black'];defaults['白闪']=defaults['flash-white'];defaults['淡入']=defaults.fade;
const builtinNames=new Set(Object.keys(defaults));
export const EFFECT_NAMES=Object.freeze(Object.keys(defaults));
const EFFECT_CSS=`.tisya-effect-layer{position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:grid;place-items:center;overflow:hidden}.tisya-effect-layer:empty{display:none}.tisya-effect-flash{position:absolute;inset:0;pointer-events:none}.tisya-effect-title{max-width:min(88vw,720px);padding:18px 24px;color:#fff4d5;text-align:center;font:500 clamp(22px,4vw,42px)/1.5 var(--tisya-title-font,serif);text-shadow:0 2px 18px #000;background:#06191666;border-radius:16px}.tisya-effect-blood{color:#c7283d;font-weight:700;letter-spacing:.12em;text-shadow:0 0 18px #5b000d,0 3px 2px #160004;background:#10000688}@media(prefers-reduced-motion:reduce){.tisya-effect-layer{display:none!important}}`;

export function validateEffect(name,definition){
 check(/^[a-zA-Z0-9_.:\-\u4e00-\u9fff]+$/u.test(name),'EFFECT_ID','动效 ID 无效');
 check(Number.isFinite(definition?.duration)&&definition.duration>=0&&Array.isArray(definition.frames)&&definition.frames.length,'EFFECT_DEFINITION','动效定义无效');
}
export function builtinEffect(name){return builtinNames.has(name)?structuredClone(defaults[name]):null;}

export function createEffectRuntime({document,win=document?.defaultView,now=()=>win?.performance?.now?.()??Date.now()}={}){
 check(document?.createElement,'EFFECT_DOCUMENT','动画运行时需要文档');
 const presets=Object.assign(Object.create(null),defaults),screen={},active=new Map(),vibrations=new WeakMap();
 const reduced=win?.matchMedia?.('(prefers-reduced-motion: reduce)')??{matches:false};
 let alive=true,overlay=null,style=null,serial=0,interrupted=0,failed=0,haptic=null;
 // A finished paragraph must not keep its DOM tree alive through the dedup table.
 let history=new WeakMap(),sequences=new WeakMap();
 function ensure(){if(overlay)return;style=document.createElement('style');style.textContent=EFFECT_CSS;overlay=document.createElement('div');overlay.className='tisya-effect-layer';overlay.setAttribute('aria-hidden','true');document.body.append(style,overlay);}
 function dropScreen(){overlay?.remove();style?.remove();overlay=style=null;}
 // Some mobile WebViews deliver finish/cancel events without Animation.finished.
 function playback(animation,owner){
  const promise=animation.finished;
  if(promise?.then)return {animation,owner,finished:promise.then(()=>true,()=>false)};
  if(!animation.addEventListener){animation.cancel?.();check(false,'EFFECT_TARGET','设备无法跟踪动画');}
  let resolve;
  const finished=new Promise(ok=>{resolve=ok;});
  function settle(event){
   animation.removeEventListener('finish',settle);
   animation.removeEventListener('cancel',settle);
   resolve(event?.type==='finish');
  }
  animation.addEventListener('finish',settle);
  animation.addEventListener('cancel',settle);
  return {animation,owner,finished,release:settle};
 }
 function stop(slot){
  const row=active.get(slot);if(!row)return;
  active.delete(slot);interrupted++;row.release?.();
  try{row.animation.cancel();}catch{failed++;}
  if(slot===screen)overlay?.replaceChildren();
 }
 function silence(owner){
  if(!haptic||owner&&vibrations.get(owner)!==haptic.id)return;
  if(now()<haptic.until)try{win.navigator.vibrate(0);}catch{failed++;}
  haptic=null;
 }
 function cancel(node=null){
  if(node){sequences.delete(node);stop(node);}
  // Fullscreen has a shared surface but belongs to the section that started it.
  if(!node||sequences.get(screen)?.owner===node)sequences.delete(screen);
  if(!node||active.get(screen)?.owner===node)stop(screen);
  silence(node??screen);
 }
 function halt(){
  sequences=new WeakMap();
  for(const slot of active.keys())stop(slot);
  silence();
 }
 function clearScene(){halt();history=new WeakMap();dropScreen();}
 function preference(){if(reduced.matches)halt();}
 function visibility(){if(document.hidden)halt();}
 document.addEventListener('visibilitychange',visibility);
 win?.addEventListener?.('pagehide',halt);
 if(reduced.addEventListener)reduced.addEventListener('change',preference);
 else reduced.addListener?.(preference);
 function dispose(){
  if(!alive)return;alive=false;
  document.removeEventListener('visibilitychange',visibility);
  win?.removeEventListener?.('pagehide',halt);
  if(reduced.addEventListener)reduced.removeEventListener?.('change',preference);
  else reduced.removeListener?.(preference);
  clearScene();
 }
 function play(name,options){return start(name,options);}
 function start(name,{node=null,scope='message',key='',text='',direction='',pattern}={},ticket){
  check(alive,'EFFECT_DISPOSED','动画运行时已释放');check(presets[name],'EFFECT_UNKNOWN','动画预设未登记');check(['fullscreen','message','entity','journey'].includes(scope),'EFFECT_SCOPE','动画作用域无效');
  const owner=node??screen,slot=scope==='fullscreen'?screen:owner;
  const actualKey=key||name+'@'+scope+'@'+String(node?.dataset?.effectKey??'');
  if(history.get(owner)===actualKey)return {status:'duplicate',name};
  if(reduced.matches)return {status:'reduced',name};
  if(document.hidden)return {status:'hidden',name};
  if(name==='vibrate'){
   const vibrate=win?.navigator?.vibrate;if(typeof vibrate!=='function')return {status:'unavailable',name,scope,reason:'api-missing'};
   const activation=win?.navigator?.userActivation;if(activation&&activation.hasBeenActive===false)return {status:'blocked',name,scope,reason:'user-activation'};
   const values=(Array.isArray(pattern)?pattern:[pattern??[70,45,70]]).flat().slice(0,9).map(value=>Math.max(0,Math.min(2000,Number(value)||0)));let accepted;
   try{accepted=vibrate.call(win.navigator,values);}catch(error){return {status:'unavailable',name,scope,reason:'exception',error:String(error?.message??error)};}
   if(accepted===false)return {status:'unavailable',name,scope,reason:'rejected'};
   history.set(owner,actualKey);const id=++serial;
   vibrations.set(owner,id);haptic={id,until:now()+values.reduce((a,b)=>a+b,0)};
   return {status:'started',name,scope,id};
  }
  if(scope!=='fullscreen')check(node,'EFFECT_TARGET','局部动画缺少有效挂载节点');
  if(!ticket)sequences.delete(slot);
  stop(slot);
  const preset=presets[name],options={duration:preset.duration,easing:name.startsWith('portrait-enter')?'cubic-bezier(.25,.7,.3,1)':'ease-out'};
  let target=node,frames=preset.frames;
  try{
   if(slot===screen){
    ensure();overlay.replaceChildren();
    target=document.createElement('div');
    if(['chapter-title','blood-title','中央血字','液化血字'].includes(name)){
     target.className='tisya-effect-title'+(name==='chapter-title'?'':' tisya-effect-blood');target.textContent=String(text??'');
    }else{target.className='tisya-effect-flash';target.style.background=preset.overlay??'transparent';}
    overlay.append(target);if(name==='shake')target=overlay;
   }else if(direction==='left'||direction==='right')frames=presets['portrait-enter-'+direction].frames;
   if(typeof target.animate!=='function'){
    if(slot===screen)dropScreen();
    return {status:'unavailable',name,scope,reason:'api-missing'};
   }
   const animation=target.animate(frames,options),row=playback(animation,owner);
   const done=()=>{if(active.get(slot)===row){active.delete(slot);if(slot===screen)overlay?.replaceChildren();}};
   row.finished.then(done);
   active.set(slot,row);history.set(owner,actualKey);
   return {status:'started',name,scope,id:++serial};
  }catch(error){
   failed++;if(slot===screen)dropScreen();throw error;
  }
 }
 async function playSequence(names,{node=null,scope='message',key='',...options}={}){
  const slot=scope==='fullscreen'?screen:node??screen,ticket={owner:node??screen};
  sequences.set(slot,ticket);
  try{
   for(const [index,name] of names.entries()){
    // Cancellation can arrive after finished resolves, before this continuation.
    if(!alive||sequences.get(slot)!==ticket||node?.isConnected===false||document.hidden||reduced.matches)return;
    const result=start(name,{...options,node,scope,key:key?key+':'+index:''},ticket);
    if(result.status!=='started'||name==='vibrate')continue;
    const row=active.get(slot);
    if(!row||!await row.finished)return;
   }
  }finally{if(sequences.get(slot)===ticket)sequences.delete(slot);}
 }
 function register(name,definition,{replace=false}={}){validateEffect(name,definition);check(!presets[name]||replace&&!builtinNames.has(name),'REGISTRY_DUPLICATE','动效 ID 重复');presets[name]=definition;return name;}
 function unregister(name){check(!builtinNames.has(name),'EFFECT_BUILTIN','内置动效不能注销');delete presets[name];}
 const api={play,playSequence,cancel,clearScene,dispose,register,unregister,definition:name=>presets[name]?structuredClone(presets[name]):null,report:()=>({format:'tisya.effect-report/1',active:active.size,serial,reduced:reduced.matches,fullscreen:active.has(screen),interrupted,failed})};Object.defineProperty(api,'names',{get:()=>Object.keys(presets)});return api;
}

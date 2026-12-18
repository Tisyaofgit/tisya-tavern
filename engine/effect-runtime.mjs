import {fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const presets={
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
presets['入场震动']=presets.shake;presets['液化血字']={duration:900,frames:[{opacity:0,filter:'blur(5px)',color:'#a41020'},{opacity:1,filter:'blur(0)',color:'#d34a5a',offset:.65},{opacity:.92,filter:'blur(.3px)',color:'#8f1424'}]};presets['中央血字']=presets['blood-title'];presets['黑闪']=presets['flash-black'];presets['白闪']=presets['flash-white'];presets['淡入']=presets.fade;
const builtinNames=new Set(Object.keys(presets));
export const EFFECT_NAMES=Object.freeze(Object.keys(presets));
const EFFECT_CSS=`.tisya-effect-layer{position:fixed;inset:0;z-index:2147483000;pointer-events:none;display:grid;place-items:center;overflow:hidden}.tisya-effect-layer:empty{display:none}.tisya-effect-flash{position:absolute;inset:0;pointer-events:none}.tisya-effect-title{max-width:min(88vw,720px);padding:18px 24px;color:#fff4d5;text-align:center;font:500 clamp(22px,4vw,42px)/1.5 var(--tisya-title-font,serif);text-shadow:0 2px 18px #000;background:#06191666;border-radius:16px}.tisya-effect-blood{color:#c7283d;font-weight:700;letter-spacing:.12em;text-shadow:0 0 18px #5b000d,0 3px 2px #160004;background:#10000688}@media(prefers-reduced-motion:reduce){.tisya-effect-layer{display:none!important}}`;

export function createEffectRuntime({document,win=document?.defaultView,now=()=>win?.performance?.now?.()??Date.now()}={}){
 check(document?.createElement,'EFFECT_DOCUMENT','动画运行时需要文档');let alive=true,overlay=null,style=null,fullscreen=null,fullscreenKey='',serial=0;const active=new Map(),history=new Map(),reduced=win?.matchMedia?.('(prefers-reduced-motion: reduce)')??{matches:false};
 function ensure(){if(overlay)return;style=document.createElement('style');style.textContent=EFFECT_CSS;overlay=document.createElement('div');overlay.className='tisya-effect-layer';overlay.setAttribute('aria-hidden','true');document.body.append(style,overlay);}
 function play(name,{node=null,scope='message',key='',text='',direction='',pattern}={}){
  check(alive,'EFFECT_DISPOSED','动画运行时已释放');check(presets[name],'EFFECT_UNKNOWN','动画预设未登记');check(['fullscreen','message','entity','journey'].includes(scope),'EFFECT_SCOPE','动画作用域无效');
  const actualKey=key||name+'@'+scope+'@'+String(node?.dataset?.effectKey??'');if(actualKey&&history.get(node??'fullscreen')===actualKey)return {status:'duplicate',name};
  if(reduced.matches)return {status:'reduced',name};
  if(name==='vibrate'){
   const vibrate=win?.navigator?.vibrate;if(typeof vibrate!=='function')return {status:'unavailable',name,scope,reason:'api-missing'};
   const activation=win?.navigator?.userActivation;if(activation&&activation.hasBeenActive===false)return {status:'blocked',name,scope,reason:'user-activation'};
   const values=(Array.isArray(pattern)?pattern:[pattern??[70,45,70]]).flat().slice(0,9).map(value=>Math.max(0,Math.min(2000,Number(value)||0)));let accepted;
   try{accepted=vibrate.call(win.navigator,values);}catch(error){return {status:'unavailable',name,scope,reason:'exception',error:String(error?.message??error)};}
   if(accepted===false)return {status:'unavailable',name,scope,reason:'rejected'};
   history.set(node??'fullscreen',actualKey);const id=++serial;return {status:'started',name,scope,id};
  }
  if(scope!=='fullscreen')check(node?.animate,'EFFECT_TARGET','局部动画缺少有效挂载节点');
  const signature=name+'@'+actualKey+'@'+direction;ensure();const target=scope==='fullscreen'?overlay:node,container=target===overlay?'fullscreen':target;
  if(active.has(container))active.get(container).cancel();let animation;
  const preset=presets[name],options={duration:preset.duration,easing:name.startsWith('portrait-enter')?'cubic-bezier(.25,.7,.3,1)':'ease-out'};
  if(scope==='fullscreen'){
   overlay.replaceChildren();let targetNode;
   if(['chapter-title','blood-title','中央血字','液化血字'].includes(name)){targetNode=document.createElement('div');targetNode.className='tisya-effect-title'+(name==='chapter-title'?'':' tisya-effect-blood');targetNode.textContent=String(text??'');overlay.append(targetNode);}
   else{targetNode=document.createElement('div');targetNode.className='tisya-effect-flash';targetNode.style.background=preset.overlay??'transparent';overlay.append(targetNode);}
   if(name==='shake')animation=overlay.animate(preset.frames,options);else animation=targetNode.animate(preset.frames,options);fullscreen=animation;fullscreenKey=actualKey;
  }else{
   let frames=preset.frames;if(direction==='left')frames=presets['portrait-enter-left'].frames;if(direction==='right')frames=presets['portrait-enter-right'].frames;
   animation=node.animate(frames,options);
  }
  active.set(container,animation);history.set(node??'fullscreen',actualKey);const id=++serial;
  animation.finished.catch(()=>{}).then(()=>{if(alive&&active.get(container)===animation){active.delete(container);if(scope==='fullscreen'&&fullscreen===animation){overlay.replaceChildren();fullscreen=null;fullscreenKey='';}}});
  return {status:'started',name,scope,id};
 }
 async function playSequence(names,{node=null,scope='message',key='',...options}={}){
  const container=scope==='fullscreen'?'fullscreen':node;
  for(const [index,name] of names.entries()){
   if(!alive||node?.isConnected===false)return;
   const result=play(name,{...options,node,scope,key:key?key+':'+index:''});
   if(result.status!=='started'||name==='vibrate')continue;
   const animation=active.get(container);
   if(animation&&!await animation.finished.then(()=>true,()=>false))return;
  }
 }
 function cancel(node=null){const key=node??'fullscreen',row=active.get(key);if(row){row.cancel();active.delete(key);}if(!node&&overlay)overlay.replaceChildren();}
 function dispose(){alive=false;for(const animation of active.values())animation.cancel();active.clear();overlay?.remove();style?.remove();overlay=null;}
 function register(name,definition,{replace=false}={}){check(/^[a-zA-Z0-9_.:\-\u4e00-\u9fff]+$/u.test(name),'EFFECT_ID','动效 ID 无效');check(!presets[name]||replace&&!builtinNames.has(name),'REGISTRY_DUPLICATE','动效 ID 重复');check(Number.isFinite(definition?.duration)&&definition.duration>=0&&Array.isArray(definition.frames)&&definition.frames.length,'EFFECT_DEFINITION','动效定义无效');presets[name]=definition;return name;}
 function unregister(name){check(!builtinNames.has(name),'EFFECT_BUILTIN','内置动效不能注销');delete presets[name];}
 const api={play,playSequence,cancel,dispose,register,unregister,definition:name=>presets[name]?structuredClone(presets[name]):null,report:()=>({format:'tisya.effect-report/1',active:active.size,serial,reduced:reduced.matches,fullscreen:!!fullscreen})};Object.defineProperty(api,'names',{get:()=>Object.keys(presets)});return api;
}

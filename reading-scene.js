import {sky,illuminate,trace} from './reading-light.js';
import {TAP_CONTROLS} from './control-tap-feedback.js';

export const readingScene=display=>({朝霞:'dawn',星空:'stars'})[display.底图色调]??'water';
export const skyImage=scene=>new URL('./assets/reading/'+scene+'.webp',import.meta.url).href;
export function tapScene(display){
 const mode=display.正文点击特效;
 if(mode==='关闭')return null;
 return ({云散:'dawn',流星:'stars',水波:'water'})[mode]??readingScene(display);
}

// One sky per visible surface. Replacing a theme releases its canvas and clock.
export function mountSky(document,container,{effects,playing,onError}){
 const win=document.defaultView,scene=readingScene(effects);
 const surface=document.createElement('div'),land=document.createElement('div'),canvas=document.createElement('canvas');
 surface.className='tisya-atmosphere tisya-reading-sky';
 surface.setAttribute('aria-hidden','true');
 surface.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;isolation:isolate';
 land.style.cssText='position:absolute;inset:-10%;background:center/cover no-repeat';
 land.style.backgroundImage='linear-gradient(#06151c15,#0517213b),url("'+skyImage(scene)+'")';
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 surface.append(land,canvas);container.prepend(surface);
 const pref=win.matchMedia('(prefers-reduced-motion: reduce)');
 let stop,pan,failed=false,held=false;
 function refresh(){
  const active=playing&&!document.hidden&&!pref.matches&&effects.背景特效模式!=='关闭';
  if(active&&held)return;
  if(active&&!stop&&!failed){
   try{
    stop=sky(canvas,scene,()=>effects);
    pan=land.animate?.([{transform:'translate3d(-7%,-2%,0)'},{transform:'translate3d(7%,2%,0)'}],
     {duration:scene==='stars'?23000:14000,iterations:Infinity,direction:'alternate',easing:'ease-in-out'});
    pan?.finished?.catch(error=>{if(error.name!=="AbortError")onError?.(error);});
   }catch(error){failed=true;stop?.();stop=null;onError?.(error);}
  }
  if(!active&&(stop||pan)){stop?.();stop=null;pan?.cancel();pan=null;canvas.width=0;}
 }
 document.addEventListener('visibilitychange',refresh);pref.addEventListener('change',refresh);refresh();
 return {
  hold(value){
   if(held===!!value)return;
   held=!!value;stop?.hold(held);
   if(held)pan?.pause();else{pan?.play();refresh();}
  },setPlaying(value){playing=value;refresh();},
  setEffects(value){effects=value;refresh();},
  resize(){},tap(){return false;},
  report:()=>({sky:true,animated:!!stop&&!held,failed}),
  dispose(){playing=false;refresh();document.removeEventListener('visibilitychange',refresh);pref.removeEventListener('change',refresh);surface.remove();}
 };
}

const exclude=TAP_CONTROLS+',input,textarea,summary,audio,video,[contenteditable=true],.mes_buttons';
const targets='.tisya-story-block,.reading-paragraph,.tisya-reader-paragraph,[data-tisya-touch-sample]';
function target(event){
 const path=event.composedPath();
 const block=path.find(n=>n.matches?.(targets));
 // A focusable host or paragraph must not swallow taps on its text.
 for(const node of path){
  if(node===block)break;
  if(node.matches?.(exclude))return null;
  if(node.matches?.('.story p,.tisya-reader-body p,.tisya-body-prose p,.story,.tisya-body-prose'))break;
 }
 if(block)return block.matches('.tisya-story-block:not(:is([data-block=body],[data-block=dialogue],[data-block=heart],[data-block=translation]))')?null:block;
 return path.find(n=>n.matches?.('.story p,.tisya-reader-body p,.tisya-body-prose p,.story,.tisya-body-prose'))??null;
}
export function mountReadingTouch(document,root,{getDisplay,getMotion,blocked=()=>false,onTap,onError}){
 const win=document.defaultView;
 let pointer,cleanup,bursts=0,trails=0,errors=0;
 function cancel(){pointer=null;}
 function stop(){cancel();cleanup?.();cleanup=null;}
 const enabled=()=>!document.hidden&&!blocked()&&!document.querySelector('#tisya-paragraph-menu,#tisya-paragraph-selection');
 const motion=()=>getMotion()&&!win.matchMedia('(prefers-reduced-motion: reduce)').matches;
 function down(e){
  cancel();
  if(e.button!==0||e.isPrimary===false||!enabled())return;
  const node=target(e);
  if(node)pointer={node,id:e.pointerId,x:e.clientX,y:e.clientY,time:win.performance.now()};
 }
 function move(e){
  const p=pointer;
  if(!p||p.id!==e.pointerId)return;
  const dx=Math.abs(e.clientX-p.x),dy=Math.abs(e.clientY-p.y);
  if(!p.trace&&Math.hypot(dx,dy)<9)return;
  if(!enabled()||!motion()||!p.node.isConnected)return cancel();
  if(!p.trace){
   const display=getDisplay(),scene=tapScene(display);
   if(!scene||!display.正文拖尾||dy>=dx||win.performance.now()-p.time>=450)return cancel();
   cleanup?.();p.trace=trace(p.node,scene);cleanup=p.trace.dispose;trails++;
   p.trace(p.x,p.y);
  }
  p.trace(e.clientX,e.clientY);
 }
 function up(e){
  const p=pointer;cancel();
  if(!p||p.trace||p.id!==e.pointerId||p.node!==target(e)||!enabled()||win.performance.now()-p.time>=450||
   Math.hypot(e.clientX-p.x,e.clientY-p.y)>=9||document.getSelection()?.toString())return;
  const display=getDisplay(),scene=tapScene(display);
  onTap?.(display);
  if(scene&&motion()){
   cleanup?.();cleanup=illuminate(p.node,scene,e.clientX,e.clientY);bursts++;
  }
 }
 const listeners=[['pointerdown',down],['pointermove',move],['pointercancel',cancel],['pointerup',up],['scroll',cancel]].map(([name,fn])=>{
  const handler=e=>{try{fn(e);}catch(error){errors++;stop();onError?.(error);}};
  root.addEventListener(name,handler,{passive:true,capture:true});return [name,handler];
 });
 return {stop,report:()=>({bursts,trails,errors}),dispose(){stop();for(const [name,handler]of listeners)root.removeEventListener(name,handler,true);}};
}

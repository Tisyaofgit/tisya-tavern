const shapes={
 phone:'<path d="M4 42v4l12 6h5l44-7q3-1 2-6" fill="#152c34"/><path d="M5 39L48 32Q51 31 54 32L66 38Q70 41 64 42L21 49Q18 50 15 48L4 43Q1 40 5 39Z" fill="#0e2834"/><path d="M9 40L50 33 62 40 20 47Z" fill="#347e7e" stroke-width=".6"/><path d="M16 41L33 37 24 45Z" fill="#7aced4" stroke="none"/><path d="M50 36l4 2M12 43l4 2" stroke-width="1.5" stroke-linecap="round"/><path d="M27 39L39 37 46 40 34 42 33 44 31 42Z" fill="#bdfff7" stroke="#e5eabc" stroke-width=".6"/><path d="M27 49l8-1m4-.6l5-.8" stroke="#8bbbb7"/>',
 letter:'<path d="M6 43L44 37 64 46 25 52Z" fill="#cda96c"/><path d="M5 39L45 32 65 43 24 50Z" fill="#f2d798"/><path d="M5 39L32 44 45 32M24 50L27 44M65 43L38 40" stroke="#9a744a"/><ellipse cx="32" cy="43" rx="6" ry="3.5" fill="#a74534"/><path d="M29 43l3-1 3 1-3 1z" fill="#ffdc90" stroke="none"/>',
 crystal:'<path d="M5 44L25 28 64 40 43 51Z" fill="#329f99"/><path d="M5 44L29 36 64 40 40 46Z" fill="#a6e6d6"/><path d="M5 44L25 28 29 36Z" fill="#edfff8"/><path d="M29 36L43 51M27 27Q19 53 40 52M49 35Q31 48 22 48"/><path d="M46 23v9m-4-4h8m-32-5v5m-2-2h4" stroke-linecap="round"/><ellipse cx="35" cy="41" rx="3.5" ry="3" fill="#fffbc1"/>',
 pad:'<path d="M3 40V44L20 52 64 46 68 42V39" fill="#172944"/><path d="M3 40L8 35 49 29 68 39 64 43 22 49Z" fill="#233454"/><path d="M10 39L14 36 47 31 61 39 57 42 24 47Z" stroke="#77cae9" fill="#2e5271"/><path d="M21 41L28 40 31 36 39 42 41 37 47 38 53 37" stroke="#aaf3ff"/><path d="M31 49l9-1m5-1l5-.6" stroke="#7ee7fa"/>'
};
export function phoneCharm(doc,open){
 const button=doc.createElement('button'),style=doc.createElement('style');
 style.textContent=`
 .tisya-pendant-dock:has(>.tisya-phone-desk-pin){margin-top:63px}
 .tisya-pendant-dock>.tisya-phone-desk-pin{position:absolute;display:block;bottom:100%;left:4px;z-index:5;width:74px;min-width:0;min-height:0;height:54px;margin:0;padding:0;background:none;border:0;box-shadow:none;overflow:visible;touch-action:manipulation;cursor:pointer}
 .tisya-phone-desk-pin svg{display:block;width:72px;height:54px;overflow:visible;filter:drop-shadow(0 0 6px #70dacc42);transform-origin:50% 100%}
 .tisya-phone-desk-pin::after{position:absolute;left:0;right:5px;bottom:0;height:2px;content:"";background:linear-gradient(90deg,transparent,#fff2be,transparent);filter:blur(1px)}
  .tisya-phone-desk-pin:focus-visible{outline:2px solid #ffedba;border-radius:14px}
 .tisya-phone-desk-pin:active svg{transform:scale(.94)}
 .tisya-phone-desk-pin[data-unread=true] svg{filter:drop-shadow(0 -3px 6px #7fe8d473)}
 .tisya-phone-desk-pin span{position:absolute;left:50px;top:2px;display:flex;align-items:center;justify-content:center;gap:3px;width:30px;height:20px;border-radius:12px;background:#ffedbc;box-shadow:0 0 11px #ffda7970,0 3px 5px #00141966}
 .tisya-phone-desk-pin span::before{position:absolute;content:"";left:3px;bottom:-3px;border-width:5px 6px 0 0;border-style:solid;border-color:#ffedbc transparent transparent;transform:skew(-16deg)}
 .tisya-phone-desk-pin i{width:3px;height:3px;border-radius:50%;background:#58462a}
 @media(prefers-reduced-motion:no-preference){.tisya-phone-desk-pin[data-motion=true] span{animation:tisya-phone-desk-arrive .45s ease-out both}}
 @keyframes tisya-phone-desk-arrive{0%{opacity:0;transform:translate(-6px,6px) scale(.55)}70%{transform:translateY(-2px)}100%{opacity:1;transform:none}}`;
 button.className='tisya-phone-desk-pin';button.type='button';button.onclick=open;
 let last='';
 function update({device='phone',unread=false}={},motion=true){
  button.dataset.motion=String(motion);
  if(last===device+unread)return;
  last=device+unread;button.dataset.unread=String(unread);
  button.title=unread?'手机消息 · 有未读，打开会话':'打开小手机';
  button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg viewBox="0 0 72 54" aria-hidden="true" fill="none" stroke="#f6daa1" stroke-width="1.35" stroke-linejoin="round">'+(shapes[device]??shapes.phone)+'</svg>'+(unread?'<span aria-hidden="true"><i></i><i></i><i></i></span>':'');
  button.prepend(style);
 }
 update();
 return {button,update};
}

// Only the current assistant floor subscribes. Opening an old chapter does
// not need a phone history read or an image decode.
export function bindPhoneCharm(dock,{isLatest,scope,read,subscribe,open,onError}){
 let unsubscribe,serial=0,disposed=false,running=false,stamp,motion=true;
 const charm=phoneCharm(dock.ownerDocument,async()=>{
  if(disposed||running||!isLatest())return;
  running=true;
  try{await open()}catch(e){onError(e)}finally{running=false}
 });
 function stop(){
  serial++;unsubscribe?.();unsubscribe=null;charm.button.remove();stamp=null;
 }
 async function update(receipt,owner){
  const turn=++serial;
  try{
   if(!isLatest())return stop();
   const start=scope();
   stamp=start.key;
   const result=await read(start,receipt,owner);
   if(disposed||turn!==serial||!isLatest()||scope().key!==start.key)return;
   charm.update(result??{},motion);
  }catch{if(!disposed&&turn===serial)charm.update({},false)}
 }
 function sync(enabled){
  if(disposed)return;
  motion=enabled;
  if(!isLatest()){if(unsubscribe)stop();return}
  if(!unsubscribe){
   dock.prepend(charm.button);
   unsubscribe=subscribe(update);
   void update();
  }else if(stamp!==scope().key)void update();
 }
 return {sync,dispose(){disposed=true;stop()}};
}

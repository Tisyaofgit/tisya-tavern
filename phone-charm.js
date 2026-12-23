const shapes={
 phone:'<rect x="3" y="47" width="66" height="6.4" rx="3.2" fill="#193c42" stroke-width="1"/><path d="M7 48.3h58" stroke="#78cbc8" stroke-width=".8"/><path d="M13 50.7h6m3 0h6m23 0h9" stroke-linecap="round"/><path d="M9 49v3m54-3v3" stroke="#88b5ad" stroke-width=".8"/>',
 letter:'<rect x="4" y="49" width="64" height="4" rx="1.7" fill="#dfba7a" stroke-width=".9"/><path d="M6 51h60" stroke="#926738" stroke-width=".8"/><path d="M8 48h56" stroke-linecap="round"/><rect x="30" y="46" width="12" height="7" rx="3.5" fill="#953f35" stroke-width=".9"/><path d="M34 49.5h4" stroke-linecap="round"/>',
 crystal:'<path d="M4 49L15 45.5H57L68 49 57 53H15Z" fill="#296d71" stroke-width=".9"/><path d="M5 49H67L56 46H16Z" fill="#b9f4e6" stroke="none"/><path d="M18 46v7m36-7v7" stroke-width="2.2"/><path d="M30 49l6-5 6 5-6 4z" fill="#83e7d3" stroke-width=".9"/><circle cx="36" cy="49" r="1.5" fill="#fff6ce" stroke="none"/>',
 pad:'<rect x="2" y="46.5" width="68" height="6.8" rx="1.6" fill="#283853" stroke-width="1"/><path d="M6 48.8h27m6 0h27" stroke="#79dcff"/><path d="M5 51h5m3 0h3m38 0h12" stroke-width=".85"/><path d="M35 47v6m3-6v6" stroke="#abf6ff" stroke-width="1"/>'
};
export function phoneCharm(doc,open){
 const button=doc.createElement('button'),style=doc.createElement('style');
 style.textContent=`
 .tisya-pendant-dock:has(>.tisya-phone-desk-pin){margin-top:54px}
 .tisya-pendant-dock>.tisya-phone-desk-pin{position:absolute;display:block;bottom:100%;left:4px;z-index:5;width:74px;min-width:0;min-height:0;height:54px;margin:0;padding:0;background:none;border:0;box-shadow:none;overflow:visible;touch-action:manipulation;cursor:pointer}
 .tisya-phone-desk-pin svg{display:block;width:72px;height:54px;overflow:visible;filter:drop-shadow(0 0 6px #70dacc42);transform-origin:50% 100%}
 .tisya-phone-desk-pin::after{position:absolute;left:0;right:5px;bottom:0;height:2px;content:"";background:linear-gradient(90deg,transparent,#fff2be,transparent);filter:blur(1px)}
  .tisya-phone-desk-pin:focus-visible{outline:2px solid #ffedba;border-radius:14px}
 .tisya-phone-desk-pin:active svg{transform:scale(.94)}
 .tisya-phone-desk-pin[data-unread=true] svg{filter:drop-shadow(0 -3px 6px #7fe8d473)}
 .tisya-phone-desk-pin span{position:absolute;left:50px;top:16px;display:flex;align-items:center;justify-content:center;gap:3px;width:30px;height:20px;border-radius:12px;background:#ffedbc;box-shadow:0 0 11px #ffda7970,0 3px 5px #00141966}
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

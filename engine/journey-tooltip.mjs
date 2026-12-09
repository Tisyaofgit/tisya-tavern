const managers=new WeakMap();

function createManager(document){
 const win=document.defaultView;let current=null,serial=0,hideTimer=null;
 const tooltip=document.createElement('div');tooltip.className='tisya-journey-tooltip';tooltip.setAttribute('role','tooltip');tooltip.hidden=true;document.body.append(tooltip);
 function clearHide(){if(hideTimer!==null){clearTimeout(hideTimer);hideTimer=null;}}
 function hide({immediate=false}={}){
  clearHide();if(!immediate&&current?.pinned)return;const close=()=>{if(!current)return;current.anchor.classList.remove('tisya-state-tip-open');current.anchor.setAttribute('aria-expanded','false');current.anchor.removeAttribute('aria-describedby');current=null;tooltip.hidden=true;};
  if(immediate)close();else hideTimer=setTimeout(close,90);
 }
 function position(anchor){
  const rect=anchor.getBoundingClientRect(),width=win?.innerWidth??document.documentElement.clientWidth??390,height=win?.innerHeight??document.documentElement.clientHeight??800;
  tooltip.style.visibility='hidden';tooltip.hidden=false;const box=tooltip.getBoundingClientRect(),gap=10,margin=12,tooltipWidth=box.width,tooltipHeight=box.height;
  const left=Math.max(margin,Math.min(rect.left+rect.width/2-tooltipWidth/2,width-tooltipWidth-margin));
  const above=rect.top-gap-tooltipHeight>=margin,top=above?rect.top-gap-tooltipHeight:Math.min(rect.bottom+gap,height-tooltipHeight-margin);
  tooltip.style.left=Math.round(left)+'px';tooltip.style.top=Math.round(Math.max(margin,top))+'px';tooltip.dataset.side=above?'top':'bottom';tooltip.style.visibility='';
 }
 function show(anchor,text,{pinned=false}={}){
  clearHide();if(current?.anchor===anchor){current.pinned=current.pinned||pinned;anchor.setAttribute('aria-expanded','true');position(anchor);return;}
  if(current)hide({immediate:true});const id='tisya-journey-tooltip-'+(++serial);tooltip.id=id;tooltip.textContent=text;tooltip.dataset.pinned=String(pinned);current={anchor,pinned};anchor.classList.add('tisya-state-tip-open');anchor.setAttribute('aria-expanded','true');anchor.setAttribute('aria-describedby',id);position(anchor);
 }
 function toggle(anchor,text){if(current?.anchor===anchor&&current.pinned)hide({immediate:true});else show(anchor,text,{pinned:true});}
 tooltip.addEventListener('mouseenter',clearHide);tooltip.addEventListener('mouseleave',()=>{if(!current?.pinned)hide();});
 win?.addEventListener?.('resize',()=>{if(current)position(current.anchor);});
 document.addEventListener('scroll',()=>{if(current)position(current.anchor);},true);
 return {show,hide,toggle,get anchor(){return current?.anchor??null;},destroy(){hide({immediate:true});tooltip.remove();}};
}

function manager(document){if(!managers.has(document))managers.set(document,createManager(document));return managers.get(document);}

export function bindJourneyTooltip(document,anchor,{text}){
 const api=manager(document),content=()=>String(typeof text==='function'?text():text??'');
 anchor.addEventListener('mouseenter',()=>api.show(anchor,content()));
 anchor.addEventListener('mouseleave',()=>{if(api.anchor===anchor)api.hide();});
 anchor.addEventListener('focus',()=>api.show(anchor,content()));
 anchor.addEventListener('blur',()=>{if(api.anchor===anchor)api.hide();});
 anchor.addEventListener('click',event=>{event.preventDefault();api.toggle(anchor,content());});
 return {show:()=>api.show(anchor,content()),hide:()=>api.hide({immediate:true}),destroy(){if(api.anchor===anchor)api.hide({immediate:true});}};
}

export function closeJourneyTooltip(document){managers.get(document)?.hide({immediate:true});}

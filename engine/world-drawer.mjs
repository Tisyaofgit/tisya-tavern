import {EXTRA_PANELS,DEFAULT_EXTRA_PLACEMENT,isExtraKey,extraLocation,readWorldlineConfig} from './worldline-config.mjs';
import {PHYSIOLOGY_GATES,PHYSIOLOGY_SETTINGS} from './physiology-features.mjs';
import {mountWorldOverview,overviewStyle} from './world-overview.mjs';
import {worldNavigation} from './world-navigation.mjs';
import {worldPanelStyle} from './world-panel-style.mjs';
import {DEFAULT_THEATER,THEATER_CAST,THEATER_TIMELINES} from './theater.mjs';


export function mountWorldDrawer(document,{assetBase='./assets/world-panel/',chatOwner=()=>null,chatKey=()=>null,readCover=null,getLatest=()=>null,mountChapters=null,readyChat=async()=>{},workspace,worldline,mediaAtlas,audio,effects,onOpenSettings=()=>{},onOpenAtlas=()=>{},onImportWorldbook=()=>{},onImportGit=()=>{},onSelectProtagonist=()=>{},readAtlasDetail=null,getProtagonist=async()=>null,listOpenings=async()=>[],listGlobalBooks=async()=>[],onCopyToGlobal=async()=>{},onMountEmbedded=null,mountSources=null,getExtraTags=()=>[],bindingEditor=null,onError=()=>{},onRequestLeave=async()=>true,getMotion=()=>true,setMotion=()=>{},getThemes=()=>[],getTheme=()=>({night:false,background:{}}),setTheme=()=>{}}={}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;},root=el('aside',null,'tisya-world-drawer'),toggle=el('button','世界','tisya-world-toggle'),panel=el('section',null,'tisya-world-panel'),header=el('header'),title=el('h2','世界'),close=el('button','收起'),nav=el('nav'),body=el('main'),status=el('p');let alive=true,active='overview',busy=false,embedded=null;
 close.type=toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.dataset.side='right';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','世界与角色资源');header.append(title,close);status.setAttribute("role","status");panel.append(header,body,status,nav);root.append(toggle,panel);document.body.append(root);
 const face=el('span',null,'tisya-world-toggle-face'),icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.5');icon.setAttribute('aria-hidden','true');const iconPath=document.createElementNS(icon.namespaceURI,'path');iconPath.setAttribute('d','M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18');icon.append(iconPath);face.append(icon,el('span','世界'));toggle.replaceChildren(face);
 const style=el('style');style.textContent=`
 .tisya-world-drawer{--wd-gold:var(--tisya-accent,#d8c18a);--wd-ink:var(--tisya-ink,#eee5cd);--wd-muted:var(--tisya-muted,#aebcaf);position:fixed;inset:0;z-index:9998;pointer-events:none;font:14px/1.65 var(--tisya-global-font,serif);color:var(--wd-ink)}.tisya-world-drawer *{box-sizing:border-box}.tisya-world-drawer [hidden]{display:none!important}.tisya-world-toggle{position:fixed;right:-4px;top:28%;pointer-events:auto;display:flex;align-items:center;justify-content:center;width:42px;min-height:64px;padding:7px 5px;border:1px solid #d1bb7d99;border-radius:13px 0 0 13px;border-right:0;background:linear-gradient(145deg,#254b3feb,#092b24f5);color:var(--wd-gold);box-shadow:0 3px 14px #0004;cursor:pointer;font-size:11px;line-height:1.4;touch-action:manipulation}.tisya-world-toggle[data-side=left]{border-radius:0 13px 13px 0;border-left:0;border-right:1px solid #d1bb7d99}.tisya-world-toggle-face{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}.tisya-world-toggle svg{width:16px;height:16px}.tisya-world-preview{min-height:96px;display:grid;place-items:center;margin:12px 0;padding:18px;border:1px solid #bda36966;background:#0b2b24;color:var(--wd-gold);font-size:20px}.tisya-world-motion-toggle{display:flex;align-items:center;gap:9px;min-height:44px}.tisya-world-motion-toggle input{width:20px;height:20px;accent-color:var(--wd-gold)}.tisya-world-panel{position:fixed;pointer-events:auto;right:8px;top:6vh;width:min(920px,calc(100vw - 16px));max-height:88dvh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #bda36988;clip-path:polygon(0 12px,12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%);background:var(--tisya-panel-fill,linear-gradient(145deg,#102f27f5,#061c18fa));box-shadow:0 24px 80px #0008,inset 0 0 40px #b59b5d0a}.tisya-world-panel header{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #c9ac7040}.tisya-world-panel h2{margin:0;font:400 25px/1.4 var(--tisya-title-font,serif);letter-spacing:.12em}.tisya-world-panel :is(header,main) button{min-height:40px;padding:7px 12px;border:1px solid var(--tisya-panel-border,#bda36966);border-radius:7px;background:var(--tisya-control-fill,#153c30);color:var(--wd-ink);font:inherit;cursor:pointer}.tisya-world-panel nav{display:block;flex:none;padding:10px 14px;border-bottom:1px solid #c9ac7030}.tisya-world-panel nav .tisya-journey-panel:empty{display:none}.tisya-world-panel main{min-height:0;padding:18px;overflow:auto}.tisya-world-panel>status,.tisya-world-panel>p{margin:0;padding:0 18px 12px;color:var(--wd-muted)}.tisya-world-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:12px}.tisya-world-card{position:relative;min-width:0;padding:16px;border:1px solid #bda36955;background:linear-gradient(135deg,#d9c1870a,#001a161f);clip-path:polygon(0 9px,9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%)}.tisya-world-card h3{margin:0 0 8px;color:var(--wd-gold);font-weight:500}.tisya-world-card p{color:var(--wd-muted);overflow-wrap:anywhere}.tisya-world-hero{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px}.tisya-world-hero img{width:96px;aspect-ratio:1;object-fit:cover;border:1px solid #bda36966;border-radius:8px;background:#071f1a}.tisya-world-tags{display:flex;flex-wrap:wrap;gap:5px}.tisya-world-tags span{padding:2px 7px;border:1px solid #bda36944;border-radius:999px;color:var(--wd-gold);font-size:12px}.tisya-world-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tisya-world-resource-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid #bda36926}.tisya-world-resource-row small{display:block;color:var(--wd-muted);overflow-wrap:anywhere}.tisya-world-mixer{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.tisya-world-mixer label{display:grid;gap:4px}.tisya-world-mixer input{width:100%}@media(max-width:600px){.tisya-world-panel{right:0;top:0;width:100vw;max-height:100dvh;height:100dvh;clip-path:none}.tisya-world-hero{grid-template-columns:74px minmax(0,1fr)}.tisya-world-hero img{width:74px}.tisya-world-mixer{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){.tisya-world-panel *{animation:none!important;transition:none!important}}
 `;root.append(style);
 const bindingsHost=el('div',null,'tisya-world-bindings-host');if(bindingEditor)void bindingEditor.mount(bindingsHost).catch(onError);
 style.textContent+=`.tisya-world-dossier-detail{margin-top:16px;border:1px solid #bda36966;background:#071e1a}.tisya-world-dossier-stage{display:grid;grid-template-columns:minmax(180px,.7fr) minmax(0,1.3fr);min-height:300px}.tisya-world-dossier-stage>img{width:100%;height:100%;max-height:520px;object-fit:cover;object-position:top;background:#04120f}.tisya-world-dossier-copy{padding:24px}.tisya-world-dossier-copy h3{margin:0 0 8px;font:400 30px/1.3 var(--tisya-title-font,serif);color:var(--wd-gold)}.tisya-world-dossier-summary{white-space:pre-wrap}.tisya-world-dossier-sections{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px;padding:16px}.tisya-world-dossier-section{padding:14px;border:1px solid #bda36940}.tisya-world-dossier-section h4{margin:0 0 8px;color:var(--wd-gold)}.tisya-world-dossier-section p{white-space:pre-wrap;overflow-wrap:anywhere}.tisya-world-dossier-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;padding:16px}.tisya-world-dossier-gallery img{width:100%;aspect-ratio:3/4;object-fit:cover}.tisya-world-binding-field{display:grid;gap:4px;margin:8px 0}.tisya-world-binding-field select,.tisya-world-binding-editor input{min-height:40px;padding:6px 9px;background:#0b2b24;color:var(--wd-ink);border:1px solid #bda36955}.tisya-world-binding-rule{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border-top:1px solid #bda36930}.tisya-world-binding-error{color:#edb19d}@media(max-width:600px){.tisya-world-dossier-stage{grid-template-columns:1fr}.tisya-world-dossier-stage>img{max-height:300px}.tisya-world-dossier-copy{padding:17px}}`;
 style.textContent+=`.tisya-world-embedded-config{min-width:0}`;
 style.textContent+=`.tisya-world-panel{--wd-gold:var(--tisya-accent,#dcc48c);--wd-ink:var(--tisya-ink,#f0e7cf);--wd-muted:var(--tisya-muted,#aebcaf)}.tisya-world-panel main{padding:14px 18px;overflow:auto}.tisya-world-card{position:relative;min-width:0;margin:0 0 14px;padding:16px;border:1px solid #c9ac7042;background:linear-gradient(135deg,#d8c18a07,transparent 58%);clip-path:polygon(0 10px,10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%);box-shadow:inset 0 0 22px #d8c18a06}.tisya-world-card>h3{margin:0 0 10px;font:400 20px/1.4 var(--tisya-title-font,serif);color:var(--wd-gold);text-shadow:0 0 14px #d8c18a20}.tisya-world-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:14px}.tisya-world-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.tisya-world-toolbar button,.tisya-world-dossier-copy button{min-height:36px;padding:6px 10px;border:1px solid #c9ac7042;border-radius:8px 2px 8px 2px;background:transparent;color:var(--wd-gold);font:12px/1.45 var(--tisya-global-font,serif)}.tisya-world-toolbar button:hover,.tisya-world-dossier-copy button:hover{background:#d8c18a0c;border-color:var(--wd-gold)}.tisya-world-panel input,.tisya-world-panel select,.tisya-world-panel textarea{max-width:100%;background:var(--tisya-control-fill,#071e1a);color:var(--wd-ink);border:1px solid var(--tisya-panel-border,#c9ac7042)}.tisya-world-dossier-copy>small{letter-spacing:.08em;color:var(--wd-muted)}.tisya-world-dossier-sections{gap:12px}.tisya-world-dossier-section{border-color:#c9ac7030;clip-path:polygon(0 8px,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%);background:linear-gradient(135deg,#d8c18a05,transparent 70%)}
`;
 let detail=null,scroll=0,owner=null,chat=null,backOverview=null;
 const navigation=worldNavigation({el,assetBase,panel,header,title,nav,close,go,exit:()=>backOverview?.()||requestClose()});
 async function go(tab,child=null){
  const version=generation;
  if(!await leaveEmbedded()||version!==generation||!alive)return false;
  if(active==='extras'&&!detail)scroll=body.scrollTop;
  if(tab!=='extras')scroll=0;
  active=tab;detail=child;
  await draw();return true;
 }
 style.textContent+=`
 :root[data-tisya-theme=day] .tisya-world-panel{--wd-ink:var(--tisya-theme-ink,#23372f);--wd-muted:var(--tisya-theme-muted,#5d6c64);color:var(--wd-ink);color-scheme:light;text-shadow:none}
 :root[data-tisya-theme=day] .tisya-world-panel :is(h2,label,legend,summary){color:var(--wd-ink);text-shadow:none}
 :root[data-tisya-theme=day] .tisya-world-panel option,:root[data-tisya-theme=day] .tisya-world-panel :is(input,textarea)::placeholder{color:var(--wd-muted)}
 :root[data-tisya-theme=day] .tisya-world-panel option{background:var(--tisya-tooltip-fill,#fffdf7)}
 .tisya-world-watchlist{margin:12px 0;min-width:0;border:1px solid var(--tisya-panel-border,#bda36966);border-radius:7px}
 .tisya-world-watchlist legend{padding:0 6px}
 .tisya-world-watchlist-options{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:2px 10px;max-height:224px;overflow:auto;padding:2px 0 8px}
 .tisya-world-watchlist-options label,.tisya-theater-settings label{display:flex;gap:8px;align-items:center;min-height:36px}
 .tisya-world-watchlist input,.tisya-theater-settings input[type=checkbox]{accent-color:var(--wd-gold)}
 .tisya-theater-settings{margin:0 0 12px}
 .tisya-theater-settings label:not(:first-of-type){display:grid;gap:3px;margin:8px 0}
 .tisya-extra-control,.tisya-extra-control label{display:flex;gap:9px;align-items:center;min-height:42px}
 .tisya-extra-control label{flex:1;justify-content:space-between;overflow-wrap:anywhere}
 .tisya-extra-control select{width:auto;max-width:50%}
 .tisya-theater-settings textarea{resize:vertical}
 `;
 style.textContent+=worldPanelStyle+overviewStyle;
 const win=document.defaultView,reviewToggle=()=>document.querySelector('.tisya-turn-review>.tisya-review-notice');function alignToggle(){if(!alive)return;const review=reviewToggle();if(review&&!review.hidden&&review.dataset.placement==='drawer'){const rect=review.getBoundingClientRect(),left=parseFloat(review.style.left)||rect.left,top=parseFloat(review.style.top)||rect.top,height=rect.height||64;toggle.dataset.side=review.dataset.side??'right';Object.assign(toggle.style,{left:left+'px',top:top+height+8+'px',right:'auto'});}else{toggle.style.left='';toggle.style.top='';toggle.style.right='-4px';toggle.dataset.side='right';}}
 const alignmentObserver=win?.MutationObserver?new win.MutationObserver(alignToggle):null,resizeObserver=win?.ResizeObserver?new win.ResizeObserver(alignToggle):null,review=reviewToggle();if(review){alignmentObserver?.observe(review,{attributes:true,attributeFilter:['style','data-placement','data-side','hidden']});resizeObserver?.observe(review);}win?.addEventListener?.('resize',alignToggle);alignToggle();
 // A slow overview or resource read must never append to a later tab.
 let generation=0;
 function run(fn){return async()=>{
  if(busy)return;
  const start=generation;busy=true;status.textContent='正在处理…';
  try{await fn();if(start===generation)await draw();}
  catch(error){if(alive&&start===generation){status.textContent=error.message;onError(error);}}
  finally{busy=false;}
 };}
 function card(titleText,...nodes){const c=el('section',null,'tisya-world-card');if(titleText)c.append(el('h3',titleText));c.append(...nodes);return c;}
 function button(label,fn,redraw=true){const b=el('button',label);b.type='button';b.onclick=run(fn);if(!redraw)b.onclick=async()=>{if(busy)return;busy=true;status.textContent='正在处理…';try{await fn();status.textContent='';}catch(error){status.textContent=error.message;onError(error);}finally{busy=false;}};return b;}
 function embed(tab){const host=el('div',null,'tisya-world-embedded-config');body.append(host);embedded=onMountEmbedded?.(tab,host);return embedded?.ready??embedded;}
 async function identityPage(){if(!onMountEmbedded){body.append(el('p','身份工作流尚未接入。'));return;}await embed('identity');}
 const readConfig=()=>worldline.readSnapshot?.()??worldline.read().then(config=>({config}));
 function inputLabel(title,input){const label=el('label',title);label.append(input);return label;}
 function choice(items,selected){const select=el('select');for(const [id,title]of Object.entries(items)){const option=el('option',title);option.value=id;select.append(option);}select.value=selected;return select;}
 async function extrasPage(current){
  const menu=navigation.list(false,detail),setCover=navigation.cover(menu);
  body.append(menu);
  if(!detail)body.scrollTop=scroll;
  const host=el('div',null,'tw-detail');
  if(detail){
   host.style.setProperty('--tisya-entry-art','url("'+assetBase+detail+'.png")');
   body.classList.add('tw-grid');body.append(host);
   host.textContent='正在读取当前存档…';
  }
  try{await readyChat()}catch(error){
   if(!current())return;
   setCover(null);host.replaceChildren();throw error;
  }
  if(!current())return;
  const editor=mountSources&&['forum','danmaku','theater'].includes(detail);
  const showCover=world=>{if(current())setCover(world)};
  if(!editor){
   if(readCover)void readCover().then(showCover,e=>showCover(e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null));
   else setCover(null);
  }
  if(!detail)return;
  host.replaceChildren();
  if(detail==='mail'){
   const node=el('div',null,'tisya-world-embedded-config');
   host.append(node);embedded=onMountEmbedded?.('mail-settings',node);
   await (embedded?.ready??embedded);return;
  }
  if(detail!=='position'&&mountSources){
   embedded=mountSources(host,detail,showCover);
   await embedded?.settled?.();return;
  }
  if(detail!=='position'&&detail!=='theater'){host.append(el('p','此区块暂不可用。'));return;}
  const {config,contextKey}=await readConfig(),settings=config.theater??DEFAULT_THEATER;
  if(!current())return;
  const enabled=el('input'),length=el('input'),direction=el('textarea');
  enabled.type='checkbox';enabled.checked=settings.enabled;
  length.type='number';length.min='50';length.max='1500';length.step='1';length.value=String(settings.length);
  direction.rows=2;direction.maxLength=300;direction.value=settings.direction;
  const cast=choice(THEATER_CAST,settings.cast),timeline=choice(THEATER_TIMELINES,settings.timeline);
  const controls=card('扩展区块 · 小剧场',inputLabel('生成小剧场',enabled),inputLabel('目标字数',length),inputLabel('内容方向',direction),inputLabel('涉及角色',cast),inputLabel('时间线',timeline));
  controls.classList.add('tisya-theater-settings');
  const positions={...DEFAULT_EXTRA_PLACEMENT,...config.extra_placement};
  const placement=el('section',null,'tisya-position-list');
  const summary=el('small');
  const intro=el('div',null,'tisya-config-header');
  intro.append(el('h3','阅读入口'),summary,el('small','新增面板会自动列出。关闭显示保留设置，信箱和小剧场会同时暂停生成。'));
  const registry=workspace.registries?.panels;
  const rows=new Map();
  function refreshSummary(){
   const where=[...rows.keys()].map(tag=>extraLocation(positions,tag));
   const total=value=>where.filter(v=>v===value).length;
   summary.textContent='心声下方 '+total('floor')+'　旅程内 '+total('ball')+'　隐藏 '+total(null);
  }
  function syncRows(){
   if(!current())return;
   const labels=new Map(Object.entries(EXTRA_PANELS).map(([key,row])=>[key,row.name]));
   for(const row of registry?.list?.()??[])if(!labels.has(row.id))labels.set(row.id,row.name||row.id);
   for(const tag of [...getExtraTags(),...Object.keys(positions)])if(!labels.has(tag))labels.set(tag,tag);
   for(const [key,node] of rows)if(!labels.has(key)){node.remove();rows.delete(key);}
   for(const [tag,name] of labels){
    if(!isExtraKey(tag))continue;
    const entry=Object.hasOwn(EXTRA_PANELS,tag)&&EXTRA_PANELS[tag].entry;
    if(rows.has(tag)&&rows.get(tag).dataset.title===name)continue;
    rows.get(tag)?.remove();
    const row=el('div',null,'tisya-extra-control'),check=el('input'),label=el('label');
    row.dataset.panelTag=tag;row.dataset.title=name;
    check.type='checkbox';check.checked=!!extraLocation(positions,tag);
    check.setAttribute('aria-label','开启'+name);
    const select=choice({floor:'心声下方',ball:'收入旅程'},Object.hasOwn(positions,tag)?positions[tag].replace(/^off-/,''):'ball');
    select.setAttribute('aria-label',name+'显示位置');
    const update=()=>{select.disabled=!check.checked;positions[tag]=(check.checked?'':'off-')+select.value;refreshSummary();};
    check.onchange=select.onchange=update;select.disabled=!check.checked;
    if(entry){
     const icon=el('img');icon.src=assetBase+entry+'.png';icon.alt='';label.append(icon);
    }else{
     const icon=el('span',tag==='phone'?'':Array.from(name)[0],'tisya-position-initial');
     icon.setAttribute('aria-hidden','true');label.append(icon);
    }
    label.append(el('span',name));
    row.append(label,select);
    label.append(check);
    placement.append(row);rows.set(tag,row);
   }
   refreshSummary();
  }
  const theaterPage=detail==='theater';
  let dirty=false;
  const leave=()=>dirty?{allowed:false,reason:'还有未保存的扩展设置'}:{allowed:true};
  if(!theaterPage)syncRows();
  const unsubscribe=theaterPage?null:registry?.subscribe?.(syncRows);
  embedded={dispose:()=>unsubscribe?.(),requestLeave:leave,confirmLeave(){
   if(dirty&&win.confirm('放弃尚未保存的扩展设置？')!==true)return false;
   dirty=false;return true;
  }};
  host.addEventListener('change',()=>{dirty=true});
  host.addEventListener('input',()=>{dirty=true});
  const save=button(theaterPage?'保存扩展设置':'保存面板位置',async()=>{
   if(!current()||!save.isConnected)return;
   const theater=theaterPage?{enabled:enabled.checked,length:length.valueAsNumber,direction:direction.value,cast:cast.value,timeline:timeline.value}:config.theater;
   await worldline.save({...config,extra_placement:positions,theater},{contextKey});
   dirty=false;
  });
  const actions=el('div',null,'tw-actions');actions.append(save,button('放弃修改并重读',()=>{dirty=false}));
  if(!theaterPage)host.append(intro);
  host.append(theaterPage?controls:placement,actions);
 }
 function watchlist(config,contextKey,targets){
  const selected=new Set(config.focus_character_refs??[]),people=new Map(targets.filter(row=>row.table==='T_CHAR_DOSSIER'&&row.entity).map(row=>[row.entity,row.label]));
  for(const ref of selected)if(!people.has(ref))people.set(ref,'档案暂不可见 · '+ref);
  const field=el('fieldset',null,'tisya-world-watchlist'),legend=el('legend','关注重要角色'),options=el('div',null,'tisya-world-watchlist-options');
  field.append(legend);
  if(!people.size){field.append(el('p','当前世界暂无可关注的角色档案。'));return field;}
  const save=button('保存关注角色',()=>worldline.save({...config,focus_character_refs:[...selected]},{contextKey}));
  save.disabled=true;
  for(const [ref,name]of people){
   const check=el('input');check.type='checkbox';check.checked=selected.has(ref);
   check.onchange=()=>{if(check.checked)selected.add(ref);else selected.delete(ref);save.disabled=false;};
   const label=el('label');label.append(check,document.createTextNode(name));options.append(label);
  }
  field.append(options,save);return field;
 }
 async function overview(isCurrent){
  if(readCover)await readyChat();
  if(!isCurrent())return;
  const [{config,contextKey},protagonist,openings,world]=await Promise.all([readConfig(),getProtagonist(),listOpenings(),
   readCover?Promise.resolve().then(readCover).catch(e=>e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null):null]),report=workspace.report(),targets=mediaAtlas.view().targets??[],name=ref=>targets.find(row=>row.entity===ref)?.label??(ref?'未登记对象':''),mainName=protagonist?.name||name(config.user_ref),currentOpening=openings.find(row=>config.opening_ref&&row.opening_ref===config.opening_ref&&(row.archive_ref??'')===(config.archive_ref??''));const current=card('当前世界线与历史',el('p','世界线：'+(currentOpening?.label??(config.worldline_ref?'当前世界线':'尚未确认'))),el('p','历史存档：'+(currentOpening?.label??(config.archive_ref?'已选择历史存档':'尚未选择'))));
  if(!isCurrent())return;
  const who=el('p','主控：'+(mainName||'尚未选择')+(protagonist?.source?' · '+protagonist.source:''));
  const theme=await getTheme(),appearance=card('全插件外观'),family=el('select');family.setAttribute('aria-label','当前主题族');for(const row of [{family:'tisya',pack:{label:'缇斯亚 · 默认'}},...getThemes()]){const option=el('option',row.pack?.label??row.family);option.value=row.family;family.append(option);}family.value=theme.family??'tisya';const familyLabel=el('label','主题皮肤');familyLabel.append(family);appearance.append(familyLabel);const night=el('input');night.type='checkbox';night.checked=theme.night;night.setAttribute('aria-label','全插件夜间模式');const nightLabel=el('label','全插件夜间模式');nightLabel.append(night);appearance.append(nightLabel);const color=el('input');color.type='color';color.value=theme.background?.color??'#03170f';color.setAttribute('aria-label','正文背景色');const colorLabel=el('label','正文背景色');colorLabel.append(color);appearance.append(colorLabel);const opacity=el('input');opacity.type='range';opacity.min='0';opacity.max='100';opacity.value=String(Math.round((theme.background?.opacity??.84)*100));opacity.setAttribute('aria-label','正文背景不透明度');opacity.oninput=()=>setTheme({...theme,background:{...theme.background,opacity:Number(opacity.value)/100}});const opacityLabel=el('label','正文背景不透明度');opacityLabel.append(opacity);appearance.append(opacityLabel);
  const opening=el('select');opening.setAttribute('aria-label','历史／时代开局线');const empty=el('option','选择存档、时代或世界包开局线');empty.value='';opening.append(empty);openings.forEach((row,index)=>{const option=el('option',row.label+(row.era?' · '+row.era:''));option.value=String(index);opening.append(option);});const selected=openings.findIndex(row=>config.opening_ref&&row.opening_ref===config.opening_ref&&(row.archive_ref??'')===(config.archive_ref??''));opening.value=selected>=0?String(selected):'';opening.onchange=run(async()=>{if(opening.value==='')return;const row=openings[Number(opening.value)];await worldline.save({...config,worldline_ref:row.worldline_ref,archive_ref:row.archive_ref??'',opening_ref:row.opening_ref});});current.append(el('label','历史／时代开局线'),opening);if(selected>=0&&openings[selected].description)current.append(el('p',openings[selected].description));
  const interaction=el('select');interaction.setAttribute('aria-label','当前互动 NPC');for(const [value,label]of [['','未选择'],...targets.filter(row=>row.table==='T_CHAR_DOSSIER').map(row=>[row.entity,row.label])]){const option=el('option',label);option.value=value;interaction.append(option);}interaction.value=config.interaction_target_ref;interaction.onchange=run(async()=>{await worldline.save({...config,interaction_target_ref:interaction.value});});
  const physiology=card('生理与繁育'),gates=config.feature_gates??{};
  for(const [key,name]of PHYSIOLOGY_SETTINGS){
   const label=el('label'),option=el('input');option.type='checkbox';option.checked=gates[key]===true;option.setAttribute('aria-label',name);
   if(key===PHYSIOLOGY_GATES.refractory&&gates[PHYSIOLOGY_GATES.intimacy]!==true){option.disabled=true;option.title='开启亲密生理后可选用';}
   option.onchange=run(async()=>{
    try{await worldline.save({...config,feature_gates:{...gates,[key]:option.checked}},{contextKey});}
    catch(error){option.checked=gates[key]===true;throw error;}
   });
   label.append(option,document.createTextNode(' '+name));physiology.append(label);
  }
  if(!isCurrent())return;
  const latest=getLatest();
  const themeLabel=()=>((family.value==='tisya'?'缇斯亚':family.selectedOptions?.[0]?.textContent)||'默认主题')+' · '+(night.checked?'夜间':'日间');
  const updateTheme=async()=>{
   if(!isCurrent())return;
   try{
    await setTheme({...theme,night:night.checked,family:family.value,background:{...theme.background,color:color.value,opacity:Number(opacity.value)/100}});
    if(isCurrent())body.querySelector('[data-overview=paint] small').textContent=themeLabel();
   }catch(error){if(isCurrent()){onError(error);await draw();status.textContent='外观设置未保存。'}}
  };
  night.onchange=family.onchange=color.onchange=opacity.onchange=updateTheme;
  mountWorldOverview({body,el,assetBase,world,latest,report,config,mainName,targetName:name(config.interaction_target_ref),opening:currentOpening,themeLabel:themeLabel(),
   onBack:fn=>{backOverview=fn},onConfigure:run(()=>onOpenSettings('worldline')),
   onRead:async()=>{if(!isCurrent())return;try{if(latest)await latest.open();else await go('chapters')}catch(e){if(isCurrent())onError(e)}},
   controls:{
    line:[current],identity:[who,button('选择本世界／跨世界／基点书主控',()=>onSelectProtagonist())],
    target:[inputLabel('切换互动对象（不改变主控）',interaction)],watch:watchlist(config,contextKey,targets),
    appearance,bio:physiology,assets:[card('已载入整合包',el('p',report.packages+' 个包 · '+report.resources+' 项资源 · '+report.panels+' 个面板')),
     card('手动与包资源共存',el('p','本地上传、Git 和整合包进入同一资源库，手动钉选优先。'),button('整理资源',()=>{active='resources';}))]
   }
  });
 }
 function readable(value){if(value==null)return '';if(Array.isArray(value))return value.map(readable).filter(Boolean).join('、');if(typeof value==='object')return Object.values(value).map(readable).filter(Boolean).join('、');return String(value);}
 function displaySection(row,references){
  const resolve=ref=>ref?.target?.name??null;if(Array.isArray(row.value))return row.value.map((value,index)=>{const ref=references.find(item=>item.path?.[0]===row.name&&item.path?.[1]===index);return resolve(ref)??value;}).join('、');const ref=references.find(item=>item.path?.[0]===row.name&&item.path.length===1);return resolve(ref)??readable(row.value);
 }
 async function atlasDetail(target){if(!readAtlasDetail)return onOpenAtlas(target.entity);const detail=await readAtlasDetail(target),article=el('article',null,'tisya-world-dossier-detail'),stage=el('div',null,'tisya-world-dossier-stage'),copy=el('div',null,'tisya-world-dossier-copy'),avatar=mediaAtlas.avatar(target.label);if(avatar.url){const image=el('img');image.src=avatar.url;image.alt=target.label;stage.append(image);}copy.append(el('small','CHARACTER DOSSIER · '+detail.kind),el('h3',detail.record.values['名称']??target.label),el('p',detail.record.values['描述']??'','tisya-world-dossier-summary'));const related=el('div',null,'tisya-world-toolbar');for(const row of detail.related??[])related.append(button(row.name,()=>onOpenAtlas(row.id)));if(detail.related?.length)copy.append(el('h4','关联档案'),related);copy.append(button('打开完整图鉴与字段历史',()=>onOpenAtlas(detail.record.id)));const globals=await listGlobalBooks();if(globals.length){const target=el('select');target.setAttribute('aria-label','全局目标书');for(const name of globals){const option=el('option',name);option.value=name;target.append(option);}const receipt=el('p');copy.append(el('label','把此档案／设定复制到全局书'),target,button('复制到全局书',async()=>{const result=await onCopyToGlobal({archiveId:detail.record.id,targetBook:target.value,title:detail.record.values['名称']??detail.kind,visibleValues:detail.record.keys??null});receipt.textContent=result?.status==='reused'?'全局书已存在同源条目，未重复复制。':'已复制到全局书；原存档与 Matrix 记录保留。';},false),receipt);}stage.append(copy);article.append(stage);const sections=el('div',null,'tisya-world-dossier-sections');for(const row of detail.sections??[]){if(row.value==null||row.value==='')continue;const section=el('section',null,'tisya-world-dossier-section');section.append(el('h4',row.name),el('p',displaySection(row,detail.references??[])));sections.append(section);}article.append(sections);const images=(mediaAtlas.view().rows??[]).filter(row=>row.entity_ref===target.entity&&row.url);if(images.length){const gallery=el('div',null,'tisya-world-dossier-gallery');for(const row of images){const image=el('img');image.src=row.url;image.alt=row.display_variant??target.label;gallery.append(image);}article.append(gallery);}const trace=el('details');trace.append(el('summary','次级资料 · 字段版本与稳定档案'),el('p','修订 '+detail.record.rev+' · '+(detail.history?.length??0)+' 条可见字段历史'));article.append(trace);body.replaceChildren(article);body.scrollTop=0;}
 async function atlas(){
  const targets=mediaAtlas.view().targets??[],grid=el('div',null,'tisya-world-grid');if(!targets.length)body.append(el('p','当前聊天还没有可显示的角色档案。'));for(const target of targets){const avatar=mediaAtlas.avatar(target.label),name=el('h3',target.label),tags=el('div',null,'tisya-world-tags');for(const value of [target.group,target.life_stage].filter(Boolean))tags.append(el('span',value));const hero=el('div',null,'tisya-world-hero');if(avatar.url){const image=el('img');image.src=avatar.url;image.alt=target.label;hero.append(image);}const text=el('div');text.append(name,tags,el('p','当前可读档案'));hero.append(text);const actions=el('div',null,'tisya-world-toolbar');actions.append(button('展开人设卡',()=>atlasDetail(target),false),button('完整图鉴',()=>onOpenAtlas(target.table+'#'+target.origin_record_id)));const c=card(null,hero,actions);c.dataset.entity=target.entity;grid.append(c);}body.append(grid);}
 async function resources(current){
  if(onMountEmbedded){
   await embed('resources');if(!current())return;const advanced=el('details');advanced.append(el('summary','自定义用途（高级）'));const id=el('input'),label=el('input');id.placeholder='用途 ID，例如 battle-cutin';label.placeholder='显示名称';advanced.append(id,label,button('登记用途',()=>{workspace.registries.mediaUses.register(id.value,{label:label.value,target:'character',media:'any',renderer:'body'});id.value='';label.value='';}));body.append(advanced);return;
  }
  body.append(card('手动上传',el('p','图片、歌曲和视频与整合包资源共用同一媒体库。')));const file=el('input');file.type='file';file.accept='image/*,audio/*,video/*';const upload=button('上传所选资源',async()=>{const selected=file.files?.[0];if(!selected)throw Error('请选择文件');await mediaAtlas.importAsset({file:selected,name:selected.name,licenseSource:'用户手动上传'});});body.append(file,upload);
  const custom=card('自定义用途',el('p','用途只组合已登记目标、文件类型和渲染位置。')),id=el('input'),label=el('input');id.placeholder='用途 ID，例如 battle-cutin';label.placeholder='显示名称';custom.append(id,label,button('登记用途',()=>{workspace.registries.mediaUses.register(id.value,{label:label.value,target:'character',media:'any',renderer:'body'});id.value='';label.value='';}));body.append(custom);
  const list=el('div');for(const row of mediaAtlas.view().rows??[]){const line=el('div',null,'tisya-world-resource-row'),text=el('div');text.append(el('span',row.display_variant??row.purpose??row.id),el('small',[row.target?.label,row.life_stage,row.media_group,row.binding_scope_label??row.binding_scope].filter(Boolean).join(' · ')));const actions=el('div');actions.append(button('解除绑定',async()=>{if(!document.defaultView.confirm('解除此绑定？本地原件仅在无其他引用时删除。'))return;await mediaAtlas.remove(row.id);}));line.append(text,actions);list.append(line);
   const editor=el('details'),summary=el('summary','整理／修改用途');editor.append(summary);const purpose=el('input');purpose.value=row.media_use??row.purpose??'';purpose.setAttribute('aria-label','资源用途');const group=el('input');group.value=row.media_group??'';group.placeholder='分组';const module=el('input');module.value=row.media_module??'';module.placeholder='模块';const tags=el('input');tags.value=Array.isArray(row.tags)?row.tags.join('、'):'';tags.placeholder='标签，以、分隔';editor.append(purpose,group,module,tags,button('保存整理',async()=>{await mediaAtlas.update(row.id,{media_use:purpose.value,purpose:purpose.value,media_group:group.value,media_module:module.value,tags:tags.value.split(/[,，、]/u).map(x=>x.trim()).filter(Boolean)});}));list.append(editor);
  }body.append(list);if(onMountEmbedded)await embed('resources');
 }
 async function audioPage(){const resolved=async row=>mediaAtlas.resolveAudio?mediaAtlas.resolveAudio(row.id):row.url,mixer=el('div',null,'tisya-world-mixer');for(const [kind,label,key]of [['bgm','音乐','bgmVolume'],['ambience','环境音','ambVolume'],['sfx','音效','sfxVolume']]){const control=el('input');control.type='range';control.min='0';control.max='100';control.value=String(Math.round(audio.settings()[key]*100));control.setAttribute('aria-label',label);control.oninput=()=>audio.setVolume(kind,Number(control.value)/100);const caption=el('label',label);caption.append(control);mixer.append(caption);}body.append(card('播放控制',mixer));const mode=el('select');mode.setAttribute('aria-label','轮播模式');for(const [value,label]of [['single','单曲循环'],['list','顺序轮播'],['shuffle','随机轮播']]){const option=el('option',label);option.value=value;mode.append(option);}mode.value=audio.settings().loopMode??'single';mode.onchange=()=>audio.setLoopMode?.(mode.value);body.append(el('label','歌单轮播模式'),mode);const tools=el('div',null,'tisya-world-toolbar');tools.append(button('上一首',()=>audio.previous?.()),button('暂停／续播',()=>audio.state().playing?audio.pause():audio.resume()),button('下一首',()=>audio.next?.()),button('停止',()=>audio.stop()));body.append(tools);const playlist=audio.playlist?.()??[],current=audio.state().track,queue=el('section',null,'tisya-world-playlist');queue.append(el('h3','我的歌单'),el('p',playlist.length+' 首 · '+(audio.state().loopMode??audio.settings().loopMode??'single')));if(!playlist.length)queue.append(el('p','从下方音频目录加入喜欢的曲目。'));for(const row of playlist){const line=el('div',null,'tisya-world-resource-row'),text=el('div');text.append(el('span',(row.id===current?'▶ ':'')+(row.name??row.id)));const actions=el('div');actions.append(button('播放',async()=>{await audio.unlock();await audio.play({...row,url:await resolved(row)},{manual:true});},false),button('移出歌单',()=>audio.removeTrack?.(row.id)));line.append(text,actions);queue.append(line);}body.append(queue);const catalog=el('section');catalog.append(el('h3','音频目录'));for(const row of mediaAtlas.audioCatalog?.()??[]){const inPlaylist=playlist.some(item=>item.id===row.id),actions=el('div',null,'tisya-world-toolbar');actions.append(button('播放',async()=>{await audio.unlock();await audio.play({id:row.id,url:await resolved(row),sha256:row.sha256,cache_key:row.cache_key},{manual:true});},false),button(inPlaylist?'移出歌单':'加入歌单',async()=>inPlaylist?audio.removeTrack?.(row.id):audio.addTrack?.({id:row.id,name:row.name,url:await resolved(row),sha256:row.sha256,cache_key:row.cache_key})));catalog.append(card(row.name,actions));}body.append(catalog);}
 async function effectsPage(){body.append(card('画面与演出',el('p','预览作用于下方实际卡片；正式动效仍由前置区块、字段绑定或世界包触发。')));const motion=el('label',null,'tisya-world-motion-toggle'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=getMotion();checkbox.setAttribute('aria-label','全局动画');checkbox.onchange=()=>setMotion(checkbox.checked);motion.append(checkbox,el('span','全局动画'));body.append(motion);const preview=el('div','预览卡片 · 等待触发','tisya-world-preview');body.append(preview);const tools=el('div',null,'tisya-world-toolbar');for(const name of ['淡入','入场震动','液化血字'])tools.append(button('预览 '+name,()=>{preview.textContent='预览 · '+name;return effects.play(name,{node:preview,scope:'message',key:'preview:'+name+':'+Date.now(),text:name});},false));for(const name of ['黑闪','白闪','中央血字'])tools.append(button('预览 '+name,()=>effects.play(name,{scope:'fullscreen',key:'preview:'+name+':'+Date.now(),text:'中央血字'}),false));tools.append(button('预览 手机振动',async()=>{const result=await effects.play('vibrate',{scope:'fullscreen',key:'preview:vibrate:'+Date.now()}),feedback=document.createElement('p');feedback.dataset.vibrationFeedback='true';feedback.textContent=result?.status==='started'?'已请求手机振动；若仍无反应，请检查宿主 VIBRATE 权限、系统振动开关与勿扰模式。':result?.status==='reduced'?'当前已关闭动画与振动效果。':result?.reason==='user-activation'?'浏览器要求先由用户点击页面，再触发振动。':'当前宿主未执行振动；Android WebView 需要宿主声明 VIBRATE 权限，旧 APK 需由宿主更新。';body.append(feedback);return result;},false));body.append(tools);}
 async function packages(){const report=workspace.report(),cardBody=card('世界整合包',el('p','支持 YAML／ZIP／世界书扩展与 Git 来源；导入后只注入当前必要投影。'),el('p',report.packages+' 个包 · '+report.blocks+' 个区块'),button('扫描世界书 YAML 条目',()=>onImportWorldbook()),button('导入／启停／更新世界包',()=>onOpenSettings('packages')));const git=el('input');git.type='url';git.placeholder='https://github.com/所有者/仓库/tree/分支/目录';git.setAttribute('aria-label','Git 世界包地址');cardBody.append(git,button('读取 Git 世界包',()=>onImportGit(git.value)));body.append(cardBody);if(onMountEmbedded)await embed('packages');}
 async function bindingsPage(){if(!bindingEditor){body.append(el('p','绑定编辑器尚未接入。'));return;}body.append(bindingsHost);await bindingEditor.refresh();}
 async function leaveEmbedded(){
  const editor=embedded;
  if(!editor)return true;
  if(!await onRequestLeave(editor)||editor!==embedded)return false;
  editor.dispose?.();embedded=null;return true;
 }
 function invalidate(){
  owner=chat=null;generation++;embedded?.dispose?.();embedded=null;body.replaceChildren();detail=null;scroll=0;
  panel.hidden=true;toggle.setAttribute('aria-expanded','false');status.textContent='';
 }
 async function requestClose(){if(!await leaveEmbedded())return false;invalidate();return true;}
 async function draw(){
  if(!alive)return;
  const version=++generation,current=()=>alive&&version===generation;
  embedded?.dispose?.();embedded=null;body.replaceChildren();status.textContent='';
  backOverview=null;owner=chatOwner();chat=chatKey();body.scrollTop=0;body.classList.remove('tw-grid');navigation.route(active,detail);
  async function chapters(){
   await readyChat();if(!current())return;
   if(!mountChapters){body.append(el('p','章节尚未接入。'));return}
   embedded=mountChapters(body);
   await embedded.ready;
  }
  const pages={overview,atlas,chapters,manage:()=>body.append(navigation.list(true)),identity:identityPage,extras:extrasPage,resources,bindings:bindingsPage,audio:audioPage,effects:effectsPage,packages};
  try{await pages[active](current);}
  catch(error){if(current()){status.textContent=error.message;onError(error);}}
 }
 toggle.onclick=()=>{
  if(!panel.hidden)return requestClose();
  panel.hidden=false;toggle.setAttribute('aria-expanded','true');return draw();
 };
 close.onclick=()=>{void requestClose().then(closed=>{if(closed)toggle.focus({preventScroll:true});});};root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!backOverview?.())void requestClose();});
 return {async open(tab='overview',entry=null){const next=navigation.valid(tab)?tab:'overview';alignToggle();panel.hidden=false;toggle.setAttribute('aria-expanded','true');return go(next,next==='extras'&&navigation.hasExtra(entry)?entry:null);},async openRecord(target){if(!target)return this.open('atlas');const key=typeof target==='string'?target:target.tableId+'#'+target.recordId;let found=(mediaAtlas.view().targets??[]).find(row=>row.table+'#'+row.origin_record_id===key||row.entity===key);if(!found&&readAtlasDetail&&key.includes('#')){const [table,origin_record_id]=key.split('#'),candidate={table,origin_record_id,entity:key,label:origin_record_id},detail=await readAtlasDetail(candidate);found={...candidate,label:detail.record.values['名称']??origin_record_id};}if(!found){if(await this.open('atlas')!==false)status.textContent='档案不存在或当前不可见';return false;}if(await this.open('atlas')===false)return false;await atlasDetail(found);return true;},invalidate,chatChanged(){if(!panel.hidden&&(owner!==chatOwner()||chat!==chatKey()))invalidate();},refresh:draw,close:requestClose,ready:()=>embedded?.ready??Promise.resolve(),settled:()=>embedded?.settled?.()??Promise.resolve(),requestLeave:()=>embedded?.requestLeave?.()??{allowed:true},confirmLeave:()=>embedded?.confirmLeave?.()??Promise.resolve(true),report:()=>({open:!panel.hidden,tab:active,detail,workspace:workspace.report(),identity:active==='identity'?embedded?.diagnostic?.():undefined,mailSettings:embedded?.settingsReport?.()}),dispose(){alive=false;alignmentObserver?.disconnect();resizeObserver?.disconnect();win?.removeEventListener?.('resize',alignToggle);embedded?.dispose?.();bindingEditor?.dispose();root.remove();}};
}

import {mountWorkshop} from './world-workshop.mjs';
import {renderSoundBindings} from './worldline-binding-editor.mjs';
import {worldSoundBank} from './world-sound.mjs';
import {mountMusic,mountTopPlayer} from './music-player.mjs';
import {managementStyle} from './management-style.mjs';
import {mountWorldAtlas} from './world-atlas.mjs';
import {worldAtlasData} from './world-atlas-data.mjs';
import {EXTRA_PANELS,DEFAULT_EXTRA_PLACEMENT,isExtraKey,extraLocation,readWorldlineConfig} from './worldline-config.mjs';
import {PHYSIOLOGY_GATES,PHYSIOLOGY_SETTINGS} from './physiology-features.mjs';
import {mountWorldOverview,overviewStyle} from './world-overview.mjs';
import {worldNavigation} from './world-navigation.mjs';
import {worldPanelStyle} from './world-panel-style.mjs';
import {DEFAULT_THEATER,THEATER_CAST,THEATER_TIMELINES} from './theater.mjs';


import {mountReading} from './world-reading.mjs';
export function mountWorldDrawer(document,{assetBase='./assets/world-panel/',getInitialization=null,chatOwner=()=>null,chatKey=()=>null,readCover=null,readOverview=null,resolveCover=null,getLatest=()=>null,mountChapters=null,openHandset=null,readyChat=async()=>{},workspace,worldline,mediaAtlas,audio,readingService=null,workshopService=null,worldlineStory,effects,onOpenSettings=()=>{},onImportWorldbook=()=>{},onImportGit=()=>{},onSelectProtagonist=()=>{},atlasTransfer=null,readAtlasSnapshot=async()=>null,getProtagonist=async()=>null,listOpenings=async()=>[],listGlobalBooks=async()=>[],onCopyToGlobal=async()=>{},onMountEmbedded=null,unifiedExtras=false,mountSources=null,getExtraTags=()=>[],bindingEditor=null,onError=()=>{},onRequestLeave=async()=>true,getMotion=()=>true,setMotion=()=>{},getThemes=()=>[],getTheme=()=>({night:false,background:{}}),setTheme=()=>{}}={}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;},root=el('aside',null,'tisya-world-drawer'),toggle=el('button','世界','tisya-world-toggle'),panel=el('section',null,'tisya-world-panel'),header=el('header'),title=el('h2','世界'),close=el('button','收起'),nav=el('nav'),body=el('main'),status=el('p');let alive=true,active='overview',busy=false,embedded=null;
 close.type=toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.dataset.side='right';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','世界与角色资源');header.append(title,close);status.setAttribute("role","status");panel.append(header,body,status,nav);root.append(toggle,panel);document.body.append(root);
 const face=el('span',null,'tisya-world-toggle-face'),icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.5');icon.setAttribute('aria-hidden','true');const iconPath=document.createElementNS(icon.namespaceURI,'path');iconPath.setAttribute('d','M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18');icon.append(iconPath);face.append(icon,el('span','世界'));toggle.replaceChildren(face);
 const style=el('style');style.textContent=`
 .tisya-world-drawer{--wd-gold:var(--tisya-accent,#d8c18a);--wd-ink:var(--tisya-ink,#eee5cd);--wd-muted:var(--tisya-muted,#aebcaf);position:fixed;inset:0;z-index:9998;pointer-events:none;font:14px/1.65 var(--tisya-global-font,serif);color:var(--wd-ink)}.tisya-world-drawer *{box-sizing:border-box}.tisya-world-drawer [hidden]{display:none!important}.tisya-world-toggle{position:fixed;right:-4px;top:28%;pointer-events:auto;display:flex;align-items:center;justify-content:center;width:42px;min-height:64px;padding:7px 5px;border:1px solid #d1bb7d99;border-radius:13px 0 0 13px;border-right:0;background:linear-gradient(145deg,#254b3feb,#092b24f5);color:var(--wd-gold);box-shadow:0 3px 14px #0004;cursor:pointer;font-size:11px;line-height:1.4;touch-action:manipulation}.tisya-world-toggle[data-side=left]{border-radius:0 13px 13px 0;border-left:0;border-right:1px solid #d1bb7d99}.tisya-world-toggle-face{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}.tisya-world-toggle svg{width:16px;height:16px}.tisya-world-preview{min-height:96px;display:grid;place-items:center;margin:12px 0;padding:18px;border:1px solid #bda36966;background:#0b2b24;color:var(--wd-gold);font-size:20px}.tisya-world-motion-toggle{display:flex;align-items:center;gap:9px;min-height:44px}.tisya-world-motion-toggle input{width:20px;height:20px;accent-color:var(--wd-gold)}.tisya-world-panel{position:fixed;pointer-events:auto;right:8px;top:6vh;width:min(920px,calc(100vw - 16px));max-height:88dvh;display:flex;flex-direction:column;overflow:hidden;border:1px solid #bda36988;clip-path:polygon(0 12px,12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%);background:var(--tisya-panel-fill,linear-gradient(145deg,#102f27f5,#061c18fa));box-shadow:0 24px 80px #0008,inset 0 0 40px #b59b5d0a}.tisya-world-panel header{display:flex;align-items:center;justify-content:space-between;padding:16px 20px;border-bottom:1px solid #c9ac7040}.tisya-world-panel h2{margin:0;font:400 25px/1.4 var(--tisya-title-font,serif);letter-spacing:.12em}.tisya-world-panel :is(header,main) button{min-height:40px;padding:7px 12px;border:1px solid var(--tisya-panel-border,#bda36966);border-radius:7px;background:var(--tisya-control-fill,#153c30);color:var(--wd-ink);font:inherit;cursor:pointer}.tisya-world-panel nav{display:block;flex:none;padding:10px 14px;border-bottom:1px solid #c9ac7030}.tisya-world-panel nav .tisya-journey-panel:empty{display:none}.tisya-world-panel main{min-height:0;padding:18px;overflow:auto}.tisya-world-panel>status,.tisya-world-panel>p{margin:0;padding:0 18px 12px;color:var(--wd-muted)}.tisya-world-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr));gap:12px}.tisya-world-card{position:relative;min-width:0;padding:16px;border:1px solid #bda36955;background:linear-gradient(135deg,#d9c1870a,#001a161f);clip-path:polygon(0 9px,9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%)}.tisya-world-card h3{margin:0 0 8px;color:var(--wd-gold);font-weight:500}.tisya-world-card p{color:var(--wd-muted);overflow-wrap:anywhere}.tisya-world-hero{display:grid;grid-template-columns:96px minmax(0,1fr);gap:14px}.tisya-world-hero img{width:96px;aspect-ratio:1;object-fit:cover;border:1px solid #bda36966;border-radius:8px;background:#071f1a}.tisya-world-tags{display:flex;flex-wrap:wrap;gap:5px}.tisya-world-tags span{padding:2px 7px;border:1px solid #bda36944;border-radius:999px;color:var(--wd-gold);font-size:12px}.tisya-world-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tisya-world-resource-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:center;padding:9px 0;border-bottom:1px solid #bda36926}.tisya-world-resource-row small{display:block;color:var(--wd-muted);overflow-wrap:anywhere}.tisya-world-mixer{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.tisya-world-mixer label{display:grid;gap:4px}.tisya-world-mixer input{width:100%}@media(max-width:600px){.tisya-world-panel{right:0;top:0;width:100vw;max-height:100dvh;height:100dvh;clip-path:none}.tisya-world-hero{grid-template-columns:74px minmax(0,1fr)}.tisya-world-hero img{width:74px}.tisya-world-mixer{grid-template-columns:1fr}}@media(prefers-reduced-motion:reduce){.tisya-world-panel *{animation:none!important;transition:none!important}}
 `;root.append(style);
 const bindingsHost=el('div',null,'tisya-world-bindings-host');let editorMounted=false;
 style.textContent+=`.tisya-world-embedded-config{min-width:0}`;
 style.textContent+=`.tisya-world-panel{--wd-gold:var(--tisya-accent,#dcc48c);--wd-ink:var(--tisya-ink,#f0e7cf);--wd-muted:var(--tisya-muted,#aebcaf)}.tisya-world-panel main{padding:14px 18px;overflow:auto}.tisya-world-card{position:relative;min-width:0;margin:0 0 14px;padding:16px;border:1px solid #c9ac7042;background:linear-gradient(135deg,#d8c18a07,transparent 58%);clip-path:polygon(0 10px,10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%);box-shadow:inset 0 0 22px #d8c18a06}.tisya-world-card>h3{margin:0 0 10px;font:400 20px/1.4 var(--tisya-title-font,serif);color:var(--wd-gold);text-shadow:0 0 14px #d8c18a20}.tisya-world-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:14px}.tisya-world-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.tisya-world-toolbar button,.tisya-world-dossier-copy button{min-height:36px;padding:6px 10px;border:1px solid #c9ac7042;border-radius:8px 2px 8px 2px;background:transparent;color:var(--wd-gold);font:12px/1.45 var(--tisya-global-font,serif)}.tisya-world-toolbar button:hover,.tisya-world-dossier-copy button:hover{background:#d8c18a0c;border-color:var(--wd-gold)}.tisya-world-panel input,.tisya-world-panel select,.tisya-world-panel textarea{max-width:100%;background:var(--tisya-control-fill,#071e1a);color:var(--wd-ink);border:1px solid var(--tisya-panel-border,#c9ac7042)}.tisya-world-dossier-copy>small{letter-spacing:.08em;color:var(--wd-muted)}.tisya-world-dossier-sections{gap:12px}.tisya-world-dossier-section{border-color:#c9ac7030;clip-path:polygon(0 8px,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%);background:linear-gradient(135deg,#d8c18a05,transparent 70%)}
`;
 let detail=null,scroll=0,owner=null,chat=null,backOverview=null;
 const navigation=worldNavigation({el,assetBase,panel,header,title,nav,close,go,exit:()=>backOverview?.()||requestClose()});
 const musicOptions={assetBase,audio,mediaAtlas,openBindings:()=>go("bindings"),follow:()=>worldlineStory?.follow(),openMusic:()=>{panel.hidden=false;toggle.setAttribute('aria-expanded','true');return go('audio')},openLibrary:()=>go('resources'),closePanel:()=>requestClose()};
 const player=audio?.settings&&mountTopPlayer(document,musicOptions);
 async function go(tab,child=null){
  const version=generation;
  if(!(tab==='overview'&&active===tab&&embedded===watchEditor)&&!await leaveEmbedded())return false;
  if(version!==generation||!alive)return false;
  if(tab==='extras'&&(child==='handset'||child==='schedule')&&openHandset){
   const opened=await openHandset(child);
   if(opened&&generation===version)invalidate();
   return !!opened;
  }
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
 style.textContent+=worldPanelStyle+overviewStyle+managementStyle;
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
 function embed(tab,options){const host=el('div',null,'tisya-world-embedded-config');body.append(host);embedded=onMountEmbedded?.(tab,host,options);return embedded?.ready??embedded;}
 function head(picture,label,name){
  const box=el('div',null,'tm-hero'),img=el('img');img.alt='';img.src=assetBase+'atlas/'+picture+'.webp';box.append(img,el('small',label),el('strong',name));body.append(box);return box;
 }
 async function identityPage(current){
  if(!onMountEmbedded){body.append(el('p','身份工作流尚未接入。'));return;}
  const hero=head('people','当前身份','选择身份');
  const caption=hero.querySelector('small'),name=hero.querySelector('strong'),mode=el('span');
  hero.append(mode);
  const artwork={sky:'manage/identity-sky.svg',dial:'../journey-stars/dial.svg',harbor:'harbor.webp',person:'manage/identity.svg',
   bindings:'manage/bindings.svg',tools:'manage/effects.svg',resources:'manage/resources.svg',scope:'branch.svg',
   wish:'lotus.svg',helper:'persona.svg',paint:'paint.svg',down:'down.png'};
  for(const [key,file]of Object.entries(artwork))body.style.setProperty('--tisya-identity-'+key,'url("'+assetBase+file+'")');
  const modes={ensemble:'场外导演模式',bound:'绑定角色',generic:'通用',unbound:'不绑定角色'};
  await embed('identity',{onIdentitySummary:summary=>{
   if(!current())return;
   if(caption.textContent!==summary.label)caption.textContent=summary.label;
   if(name.textContent!==summary.name)name.textContent=summary.name;
   const value=modes[summary.mode]??'';
   if(mode.textContent!==value)mode.textContent=value;
  }});
 }
 const readConfig=()=>worldline.readSnapshot?.()??worldline.read().then(config=>({config}));
 function inputLabel(title,input){const label=el('label',title);label.append(input);return label;}
 function choice(items,selected){const select=el('select');for(const [id,title]of Object.entries(items)){const option=el('option',title);option.value=id;select.append(option);}select.value=selected;return select;}
 async function extrasPage(current){
  if(unifiedExtras&&mountSources){
   const host=el('div',null,'tw-detail tw-ext-hub');body.append(host);
   host.textContent='正在读取扩展配置…';await readyChat();if(!current())return;
   embedded=mountSources(host,'templates',()=>{},id=>go('extras',id),{
    focus:detail,panels:()=>[...(workspace.registries?.panels?.list?.()??[]),...getExtraTags().map(id=>({id,name:id}))],
    openPhone:()=>go('extras','handset'),openBatch:()=>go('extras','schedule')
   });
   await embedded?.settled?.();return;
  }
  const menu=navigation.list(false,detail),setCover=navigation.cover(menu);
  if(!openHandset)menu.querySelector('[data-entry=handset]')?.remove();
  body.append(menu);
  if(!detail)body.scrollTop=scroll;
  const host=el('div',null,'tw-detail');
  if(detail){
   host.style.setProperty('--tisya-entry-art','url("'+assetBase+(detail==='templates'?'forum':detail==='presentation'?'position':detail)+'.png")');
   body.classList.add('tw-grid');body.append(host);
   host.textContent='正在读取当前存档…';
  }
  try{await readyChat()}catch(error){
   if(!current())return;
   setCover(null);host.replaceChildren();throw error;
  }
  if(!current())return;
  const editor=mountSources&&['templates','forum','danmaku','theater'].includes(detail);
  const showCover=world=>{if(current())setCover(world)};
  if(!editor){
   if(readCover)void readCover().then(showCover,e=>showCover(e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null));
   else setCover(null);
  }
  if(!detail)return;
  host.replaceChildren();
  if(detail==='presentation'){await embed('presentation');return;}
  if(detail==='mail'){
   const node=el('div',null,'tisya-world-embedded-config');
   host.append(node);embedded=onMountEmbedded?.('mail-settings',node);
   await (embedded?.ready??embedded);return;
  }
  if(detail!=='position'&&mountSources){
   embedded=mountSources(host,detail,showCover,id=>go('extras',id));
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
   const theater=theaterPage?{...settings,enabled:enabled.checked,length:length.valueAsNumber,direction:direction.value,cast:cast.value,timeline:timeline.value}:config.theater;
   await worldline.save({...config,extra_placement:positions,theater},{contextKey});
   dirty=false;
  });
  const actions=el('div',null,'tw-actions');actions.append(save,button('放弃修改并重读',()=>{dirty=false}));
  if(!theaterPage)host.append(intro);
  host.append(theaterPage?controls:placement,actions);
 }
 // Only pending checkbox deltas belong to this drawer. A redraw must pick up
 // the fresh revision, interaction target and all other committed selections.
 let watchDraft=null;
 const watchStats={restores:0,failures:0,code:null};
 function discardWatch(){
  if(watchDraft)watchStats.code='WATCHLIST_DISCARDED';
  watchDraft=null;
 }
 const watchEditor={
  requestLeave:()=>watchDraft?{allowed:false,reason:'还有未保存的关注修改'}:{allowed:true},
  confirmLeave(){
   if(!watchDraft)return true;
   if(watchDraft.saving||win.confirm('放弃尚未保存的关注修改？')!==true)return false;
   discardWatch();return true;
  }
 };
 function watchlist(config,contextKey,targets,isCurrent){
  const scope=[owner,chat,contextKey,config.worldline_ref,config.archive_ref,config.opening_ref];
  if(watchDraft&&scope.some((v,i)=>v!==watchDraft.scope[i]))discardWatch();
  const saved=new Set(config.focus_character_refs??[]),selected=new Set(saved);
  const draft=watchDraft??{scope,edits:new Map(),saving:false};
  for(const [ref,checked] of draft.edits){
   if(checked===saved.has(ref))draft.edits.delete(ref);
   else if(checked)selected.add(ref);else selected.delete(ref);
  }
  if(draft.edits.size)watchStats.restores++;
  const people=new Map(targets.filter(row=>row.table==='T_CHAR_DOSSIER'&&row.entity).map(row=>[row.entity,row.label]));
  for(const ref of selected)if(!people.has(ref))people.set(ref,'档案暂不可见');
  const field=el('fieldset',null,'tisya-world-watchlist'),legend=el('legend','关注重要角色'),options=el('div',null,'tisya-world-watchlist-options');
  const live=()=>isCurrent()&&owner===chatOwner()&&chat===chatKey()&&field.isConnected;
  const save=button('保存关注角色',async()=>{
   if(!live()||watchDraft!==draft||draft.saving)return;
   draft.saving=true;sync();
   let savedHere=false;
   try{
    await worldline.save({...config,focus_character_refs:[...selected]},{contextKey});
    if(watchDraft===draft){watchDraft=null;savedHere=true;watchStats.code='WATCHLIST_SAVED';}
   }catch(error){
    if(watchDraft===draft){
     watchStats.failures++;
     watchStats.code=['SAVE_CONFLICT','WORLDLINE_STALE'].includes(error?.code)?error.code:'WATCHLIST_SAVE_FAILED';
    }
    throw error;
   }finally{
    draft.saving=false;
    if(live())field.disabled=false;
    else if((savedHere||watchDraft===draft)&&alive&&!panel.hidden&&active==='overview')await draw();
   }
  });
  const cancel=button('放弃关注修改',()=>{if(live()&&watchDraft===draft&&!draft.saving)discardWatch();});
  function sync(){
   const dirty=draft.edits.size>0;
   watchDraft=dirty?draft:null;embedded=dirty?watchEditor:null;
   if(dirty)watchStats.code='WATCHLIST_DIRTY';else if(watchStats.code==='WATCHLIST_DIRTY')watchStats.code=null;
   legend.textContent=dirty?'关注重要角色（尚未保存）':'关注重要角色';
   field.disabled=draft.saving;save.disabled=!dirty;cancel.hidden=!dirty;
  }
  sync();field.append(legend);
  if(!people.size)field.append(el('p','当前世界暂无可关注的角色档案。'));
  for(const [ref,name]of people){
   const check=el('input');check.type='checkbox';check.checked=selected.has(ref);
   check.onchange=()=>{
    if(!live()||draft.saving)return;
    if(check.checked)selected.add(ref);else selected.delete(ref);
    if(saved.has(ref)===check.checked)draft.edits.delete(ref);else draft.edits.set(ref,check.checked);
    sync();
   };
   const label=el('label');label.append(check,document.createTextNode(name));options.append(label);
  }
  field.append(options,save,cancel);return field;
 }
 function openingControls(host,isCurrent,contextKey,configRevision){
  const panel=el('div'),items=new Map();
  const live=()=>isCurrent()&&panel.isConnected&&!panel.closest('[hidden]');
  function done(confirmed){
   panel.replaceChildren(el('p',confirmed?'已开演。初始清单已记入本档。':'本档已开演，沿用现有进度和余量。'));
  }
  function show(view,review=false){
   if(!live())return;
   if(view.status==='already-started')return done(false);
   panel.replaceChildren(el('p',view.scene+(view.version?' · '+view.version:'')),el('p','主控 · '+view.actor));
   if(view.others.length)panel.append(el('p','同场 · '+view.others.join('、')));
   if(review){
    panel.append(el('p',view.items.length?'本次发至主控背包':'本次不发物品'));
    for(const item of view.items)panel.append(el('p',item.name+' × '+item.quantity));
    panel.append(el('p','每份存档只开演一次，已用物品不会补发。'),
     button('返回调整',()=>show(view),false),
     button('确认开演',async()=>{
      const result=await getInitialization().startOpening(view,live);
      if(live())done(result.status==='started');
     },false));
    return;
   }
   panel.append(el('p','初始物品可留空。已有物品和余额保持原样。'));
   for(const [id,item]of items){
    panel.append(el('p',item.name+' × '+item.quantity),button('移除'+item.name,()=>{items.delete(id);show(view);},false));
   }
   if(view.choices.length>items.size){
    const select=el('select'),quantity=el('input');
    quantity.type='number';quantity.min='1';quantity.step='1';quantity.value='1';
    for(const row of view.choices)if(!items.has(row.itemRef)){
     const opt=el('option',row.name);opt.value=row.itemRef;select.append(opt);
    }
    panel.append(inputLabel('初始物品',select),inputLabel('数量',quantity),button('加入清单',()=>{
     const row=view.choices.find(r=>r.itemRef===select.value),n=Number(quantity.value);
     if(!row||!Number.isSafeInteger(n)||n<1)throw Error('请选择物品并填写正整数数量');
     items.set(row.itemRef,{...row,quantity:n});show(view);
    },false));
   }
   panel.append(button('预览开演清单',async()=>{
    if(live())show(await getInitialization().previewOpening({from:view,items:[...items.values()]}),true);
   },false));
  }
  host.append(button('核对开局',async()=>{
   if(!live())return;
   items.clear();panel.replaceChildren();
   show(await getInitialization().previewOpening({contextKey,configRevision}));
  },false),panel);
 }
 async function overview(isCurrent){
  if(watchDraft)embedded=watchEditor;
  const latest=getLatest();
  const surface=mountWorldOverview({body,el,assetBase,latest,pending:true,
   onBack:fn=>{backOverview=fn},
   onRead:async()=>{if(!isCurrent())return;try{if(latest)await latest.open();else await go('chapters')}catch(e){if(isCurrent())onError(e)}}
  });
  try{
  const theme=await getTheme(),appearance=card('全插件外观'),family=el('select');family.setAttribute('aria-label','当前主题族');for(const row of [{family:'tisya',pack:{label:'缇斯亚 · 默认'}},...getThemes()]){const option=el('option',row.pack?.label??row.family);option.value=row.family;family.append(option);}family.value=theme.family??'tisya';const familyLabel=el('label','主题皮肤');familyLabel.append(family);appearance.append(familyLabel);const night=el('input');night.type='checkbox';night.checked=theme.night;night.setAttribute('aria-label','全插件夜间模式');const nightLabel=el('label','全插件夜间模式');nightLabel.append(night);appearance.append(nightLabel);const color=el('input');color.type='color';color.value=theme.background?.color??'#03170f';color.setAttribute('aria-label','正文背景色');const colorLabel=el('label','正文背景色');colorLabel.append(color);appearance.append(colorLabel);const opacity=el('input');opacity.type='range';opacity.min='0';opacity.max='100';opacity.value=String(Math.round((theme.background?.opacity??.84)*100));opacity.setAttribute('aria-label','正文背景不透明度');opacity.oninput=()=>setTheme({...theme,background:{...theme.background,opacity:Number(opacity.value)/100}});const opacityLabel=el('label','正文背景不透明度');opacityLabel.append(opacity);appearance.append(opacityLabel);
  const themeLabel=()=>((family.value==='tisya'?'缇斯亚':family.selectedOptions?.[0]?.textContent)||'默认主题')+' · '+(night.checked?'夜间':'日间');
  const updateTheme=async()=>{
   if(!isCurrent())return;
   try{
    await setTheme({...theme,night:night.checked,family:family.value,background:{...theme.background,color:color.value,opacity:Number(opacity.value)/100}});
    if(isCurrent())body.querySelector('[data-overview=paint] small').textContent=themeLabel();
   }catch(error){if(isCurrent()){onError(error);await draw();status.textContent='外观设置未保存。'}}
  };
  night.onchange=family.onchange=color.onchange=opacity.onchange=updateTheme;
   if(!isCurrent())return;
   surface.appearance(themeLabel(),appearance);
   if(readCover||readOverview)await readyChat();
   if(!isCurrent())return;
   const [summary,protagonist]=await Promise.all([readOverview?readOverview():
    Promise.all([readConfig(),listOpenings(),readCover?Promise.resolve().then(readCover).catch(e=>e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null):null])
     .then(([snapshot,openings,world])=>({...snapshot,openings,world})),getProtagonist()]);
   if(!isCurrent())return;
   const {config,contextKey,openings,world}=summary,report=workspace.report(),targets=mediaAtlas.view().targets??[],name=ref=>targets.find(row=>row.entity===ref)?.label??(ref?'未登记对象':''),mainName=protagonist?.name||name(config.user_ref),currentOpening=openings.find(row=>config.opening_ref&&row.opening_ref===config.opening_ref&&(row.archive_ref??'')===(config.archive_ref??''));const current=card('当前世界线与历史',el('p','世界线：'+(currentOpening?.label??(config.worldline_ref?'当前世界线':'尚未确认'))),el('p','历史存档：'+(currentOpening?.label??(config.archive_ref?'已选择历史存档':'尚未选择'))));
  if(!isCurrent())return;
  const who=el('p','主控：'+(mainName||'尚未选择')+(protagonist?.source?' · '+protagonist.source:''));
  const opening=el('select');opening.setAttribute('aria-label','历史／时代开局线');const empty=el('option','选择存档、时代或世界包开局线');empty.value='';opening.append(empty);openings.forEach((row,index)=>{const option=el('option',row.label+(row.era?' · '+row.era:''));option.value=String(index);opening.append(option);});const selected=openings.findIndex(row=>config.opening_ref&&row.opening_ref===config.opening_ref&&(row.archive_ref??'')===(config.archive_ref??''));opening.value=selected>=0?String(selected):'';opening.onchange=run(async()=>{if(!isCurrent()||opening.value===''||!watchEditor.confirmLeave())return;const row=openings[Number(opening.value)];await worldline.save({...config,worldline_ref:row.worldline_ref,archive_ref:row.archive_ref??'',opening_ref:row.opening_ref},{contextKey});});current.append(el('label','历史／时代开局线'),opening);if(selected>=0&&openings[selected].description)current.append(el('p',openings[selected].description));
  if(selected>=0&&getInitialization)openingControls(current,isCurrent,contextKey,config.revision);
  const interaction=el('select');interaction.setAttribute('aria-label','当前互动 NPC');for(const [value,label]of [['','未选择'],...targets.filter(row=>row.table==='T_CHAR_DOSSIER').map(row=>[row.entity,row.label])]){const option=el('option',label);option.value=value;interaction.append(option);}interaction.value=config.interaction_target_ref;interaction.onchange=run(async()=>{await worldline.save({...config,interaction_target_ref:interaction.value},{contextKey});});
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
  surface.populate({world,report,config,mainName,targetName:name(config.interaction_target_ref),opening:currentOpening,themeLabel:themeLabel(),
   onConfigure:run(()=>onOpenSettings('worldline')),
   controls:{
    line:[current],identity:[who,button('选择本世界／跨世界／基点书主控',()=>onSelectProtagonist())],
    target:[inputLabel('切换互动对象（不改变主控）',interaction)],watch:watchlist(config,contextKey,targets,isCurrent),
    appearance,bio:physiology,assets:[card('已载入整合包',el('p',report.packages+' 个包 · '+report.resources+' 项资源 · '+report.panels+' 个面板')),
     card('手动与包资源共存',el('p','本地上传、Git 和整合包进入同一资源库，手动钉选优先。'),button('整理资源',()=>{if(isCurrent()&&watchEditor.confirmLeave())active='resources';}))]
   }
  });
  // A character book can require network IO. It only refines the
  // cover label, never keep the whole panel waiting for it.
  if(world?.kind==='archive'&&resolveCover)void Promise.resolve().then(resolveCover)
   .then(card=>{if(isCurrent()&&card)surface.identity(card);}).catch(()=>{});
  }catch(error){if(isCurrent())surface.failed();throw error;}
 }
 function readable(value){if(value==null)return '';if(Array.isArray(value))return value.map(readable).filter(Boolean).join('、');if(typeof value==='object')return Object.values(value).map(readable).filter(Boolean).join('、');return String(value);}
 let atlasStats={status:'unavailable'};
 const atlasAction=el('button',null,'tw-atlas-action');
 atlasAction.type='button';atlasAction.hidden=true;header.insertBefore(atlasAction,close);
 function restoreAtlasBar(){
  nav.hidden=false;atlasAction.hidden=true;atlasAction.onclick=null;close.hidden=false;
 }
 function atlasFrame({title:caption,prev,mode,back,action}){
  title.textContent=caption;
  const left=header.querySelector('.tw-back-btn');
  left.replaceChildren(left.querySelector('img'),prev);left.onclick=back;
  nav.hidden=['detail','record','transfer'].includes(mode);
  close.hidden=!!action;atlasAction.hidden=!action;atlasAction.onclick=action;
  atlasAction.textContent=mode==='detail'?'查档':mode==='category'?'搜索':'图鉴';
 }
 async function atlas(current,reentry){
  const live=()=>current()&&owner===chatOwner()&&chat===chatKey();
  const report=kind=>{if(live())atlasStats={...atlasStats,status:'error',error:kind==='copy'?'ATLAS_COPY':'ATLAS_READ'}};
  atlasStats={status:'collecting'};
  body.append(el('p','正在翻阅当前存档…','tw-atlas-notice'));
  let timer;
  try{
   const snapshot=await Promise.race([(async()=>{await readyChat();if(live())return readAtlasSnapshot()})(),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error(),{code:'ATLAS_TIMEOUT'})),30000)})]);
   if(!live())return;
   const book=worldAtlasData(snapshot,mediaAtlas),cards=book.rows.filter(x=>x.root);
   atlasStats={status:cards.length?'available':'empty',entries:cards.length,linked:book.rows.length-cards.length,illustrated:cards.filter(r=>r.art).length,
    stageFields:book.rows.reduce((n,r)=>n+Number(r.type==='person'&&!!r.v.life_stage||r.type==='talent'&&Number.isFinite(r.v.proficiency)||r.type==='hold'&&!r.ended&&Number.isFinite(r.v.durability)),0)};
   const scope=snapshot?.state?.runtime?.scope;
   const boundary=JSON.stringify([snapshot?.contextKey,scope?.world_ref,scope?.branch_ref,scope?.session_ref]);
   const resume=reentry&&snapshot?.contextKey&&reentry.boundary===boundary?reentry:null;
   if(reentry&&!resume)atlasStats.navigation={status:'unavailable',depth:0,error:'ATLAS_RETURN_SCOPE'};
   const onReturn=(status,depth)=>{
    if(live())atlasStats.navigation={status,depth,error:status==='empty'?'ATLAS_RETURN_MISSING':null};
   };
   body.replaceChildren();
   embedded=mountWorldAtlas({body,assetBase,book,frame:atlasFrame,leave:()=>go('overview'),current:live,listGlobalBooks,onCopyToGlobal,readSnapshot:readAtlasSnapshot,report,onVoice:null,resume,onReturn,
    transfer:atlasTransfer&&{...atlasTransfer(),revision:snapshot?.revision,contextKey:snapshot?.contextKey},
    stats:(status,fields=0,error=null)=>{if(live())atlasStats.transfer={status,fields,error}},
    refresh:(key,trail)=>live()&&draw({boundary,key,trail})
   });
   backOverview=embedded.back;
  }catch(error){
   if(!live())return;
   const timeout=error?.code==='ATLAS_TIMEOUT',missing=error?.code==='ENGINE_STATE_MISSING';
   atlasStats={status:timeout?'timeout':'error',error:timeout?'ATLAS_TIMEOUT':missing?'ENGINE_STATE_MISSING':'ATLAS_READ'};
   body.replaceChildren(el('p',timeout?'读取超时，请稍后重试。':missing?'此聊天已有绑定，请先恢复对应的 Matrix 工作区。':'暂时无法读取当前存档。','tw-atlas-notice'),button('重试',()=>go('atlas')));
  }finally{clearTimeout(timer)}
 }
 function workshop(current){
  const sourceOwner=owner,sourceChat=chat;
  const same=()=>sourceOwner===chatOwner()&&sourceChat===chatKey();
  embedded=mountWorkshop(body,{assetBase,service:workshopService,current,openEdition:atlasTransfer&& (async target=>{
   if(!current()||!same())return;
   if(await go('atlas')&&active==='atlas'&&same())embedded?.openEdition?.(target);
  })});
 }
 async function resources(current){
  if(audio)body.append(button('绑定声音与场景',()=>go('bindings'),false));
  if(onMountEmbedded){
   await embed('resources');if(!current())return;const advanced=el('details');advanced.append(el('summary','自定义用途（高级）'));const id=el('input'),label=el('input');id.placeholder='用途 ID，例如 battle-cutin';label.placeholder='显示名称';advanced.append(id,label,button('登记用途',()=>{workspace.registries.mediaUses.register(id.value,{label:label.value,target:'character',media:'any',renderer:'body'});id.value='';label.value='';}));body.append(advanced);return;
  }
  body.append(card('手动上传',el('p','图片、歌曲和视频与整合包资源共用同一媒体库。')));const file=el('input');file.type='file';file.accept='image/*,audio/*,video/*';const upload=button('上传所选资源',async()=>{const selected=file.files?.[0];if(!selected)throw Error('请选择文件');await mediaAtlas.importAsset({file:selected,name:selected.name,licenseSource:'用户手动上传'});});body.append(file,upload);
  const custom=card('自定义用途',el('p','用途只组合已登记目标、文件类型和渲染位置。')),id=el('input'),label=el('input');id.placeholder='用途 ID，例如 battle-cutin';label.placeholder='显示名称';custom.append(id,label,button('登记用途',()=>{workspace.registries.mediaUses.register(id.value,{label:label.value,target:'character',media:'any',renderer:'body'});id.value='';label.value='';}));body.append(custom);
  const list=el('div');for(const row of mediaAtlas.view().rows??[]){const line=el('div',null,'tisya-world-resource-row'),text=el('div');text.append(el('span',row.display_variant??row.purpose??row.id),el('small',[row.target?.label,row.life_stage,row.media_group,row.binding_scope_label??row.binding_scope].filter(Boolean).join(' · ')));const actions=el('div');actions.append(button('解除绑定',async()=>{if(!document.defaultView.confirm('解除此绑定？本地原件仅在无其他引用时删除。'))return;await mediaAtlas.remove(row.id);}));line.append(text,actions);list.append(line);
   const editor=el('details'),summary=el('summary','整理／修改用途');editor.append(summary);const purpose=el('input');purpose.value=row.media_use??row.purpose??'';purpose.setAttribute('aria-label','资源用途');const group=el('input');group.value=row.media_group??'';group.placeholder='分组';const module=el('input');module.value=row.media_module??'';module.placeholder='模块';const tags=el('input');tags.value=Array.isArray(row.tags)?row.tags.join('、'):'';tags.placeholder='标签，以、分隔';editor.append(purpose,group,module,tags,button('保存整理',async()=>{await mediaAtlas.update(row.id,{media_use:purpose.value,purpose:purpose.value,media_group:group.value,media_module:module.value,tags:tags.value.split(/[,，、]/u).map(x=>x.trim()).filter(Boolean)});}));list.append(editor);
  }body.append(list);if(onMountEmbedded)await embed('resources');
 }
 function audioPage(current){
  let snapshot;
  const getWorld=()=>snapshot?worldSoundBank({...snapshot,workspace,mediaAtlas,audio}).tracks:[];
  embedded=mountMusic(document,body,{...musicOptions,getWorld,startWorld:detail==='world'});
  void Promise.all([readConfig(),mediaAtlas.request?.()]).then(([data])=>{
   if(!current())return;
   snapshot=data;embedded?.refresh?.();
  }).catch(e=>{if(current())status.textContent='世界歌单暂不可用，可继续使用个人歌单。'});
 }
 async function manage(current){
  const view=navigation.list(true),hero=view.querySelector('.tm-hero'),report=workspace.report(),items=mediaAtlas.view()?.rows??[];
  body.append(view);
  const value=(name,text)=>{view.querySelector('[data-entry='+name+'] em').textContent=text};
  value('resources',items.length+' 项');value('bindings',items.filter(r=>r.entity_ref||r.target?.entity).length+' 处');
  value('effects',getMotion()?'已开启':'已关闭');value('packages',(report.packages??0)+' 个');
  const show=()=>value('audio',audio.state().playing?'播放中':audio.state().track?'已暂停':audio.state().loading?'加载中':'未播放');show();
  const unsub=audio.subscribe?.(show);embedded={dispose:()=>unsub?.()};
  const [world,person]=await Promise.all([Promise.resolve().then(()=>readCover?.()).catch(()=>null),Promise.resolve().then(getProtagonist).catch(()=>null)]);
  if(!current())return;
  hero.querySelector('strong').textContent=world?.name||'本档世界';
  hero.querySelector('span').textContent=world?.kind==='choice'?'待确认所属世界':world?.kind==='character'?'已识别角色书':world?.linked?'存档书已接入':world?'当前会话':'未读到世界资料';
  value('identity',person?.name||'选择主控');
  if(mediaAtlas.request)void mediaAtlas.request().then(()=>{
   if(!current())return;
   const rows=mediaAtlas.view().rows??[];
   value('resources',rows.length+' 项');value('bindings',rows.filter(r=>r.entity_ref||r.target?.entity).length+' 处');
  }).catch(()=>{if(current()){value('resources','待读取');value('bindings','待读取')}});
 }
 async function effectsPage(){head('buildings','画面与声音','演出');body.append(card('画面与演出',el('p','预览作用于下方实际卡片；正式动效仍由前置区块、字段绑定或世界包触发。')));const motion=el('label',null,'tisya-world-motion-toggle'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=getMotion();checkbox.setAttribute('aria-label','全局动画');checkbox.onchange=()=>setMotion(checkbox.checked);motion.append(checkbox,el('span','全局动画'));body.append(motion);const preview=el('div','预览卡片 · 等待触发','tisya-world-preview');preview.style.backgroundImage='linear-gradient(#001d19a6,#001d1966),url('+assetBase+'atlas/buildings.webp)';body.append(preview);const tools=el('div',null,'tisya-world-toolbar');for(const name of ['淡入','入场震动','液化血字'])tools.append(button('预览 '+name,()=>{preview.textContent='预览 · '+name;return effects.play(name,{node:preview,scope:'message',key:'preview:'+name+':'+Date.now(),text:name});},false));for(const name of ['黑闪','白闪','中央血字'])tools.append(button('预览 '+name,()=>effects.play(name,{scope:'fullscreen',key:'preview:'+name+':'+Date.now(),text:'中央血字'}),false));tools.append(button('预览 手机振动',async()=>{const result=await effects.play('vibrate',{scope:'fullscreen',key:'preview:vibrate:'+Date.now()}),feedback=document.createElement('p');feedback.dataset.vibrationFeedback='true';feedback.textContent=result?.status==='started'?'已请求手机振动；若仍无反应，请检查宿主 VIBRATE 权限、系统振动开关与勿扰模式。':result?.status==='reduced'?'当前已关闭动画与振动效果。':result?.reason==='user-activation'?'浏览器要求先由用户点击页面，再触发振动。':'当前宿主未执行振动；Android WebView 需要宿主声明 VIBRATE 权限，旧 APK 需由宿主更新。';body.append(feedback);return result;},false));body.append(tools);}
 async function packages(){head('places','当前世界','世界包');const report=workspace.report(),cardBody=card('世界整合包',el('p','支持 YAML／ZIP／世界书扩展与 Git 来源；导入后只注入当前必要投影。'),el('p',report.packages+' 个包 · '+report.blocks+' 个区块'),button('扫描世界书 YAML 条目',()=>onImportWorldbook()),button('导入／启停／更新世界包',()=>onOpenSettings('packages')));const git=el('input');git.type='url';git.placeholder='https://github.com/所有者/仓库/tree/分支/目录';git.setAttribute('aria-label','Git 世界包地址');cardBody.append(git,button('读取 Git 世界包',()=>onImportGit(git.value)));body.append(cardBody);if(onMountEmbedded)await embed('packages');}
 async function bindingsPage(current){
  head('items','素材与绑定','字段绑定');
  if(audio&&mediaAtlas){
   const [{config,contextKey}]=await Promise.all([readConfig(),mediaAtlas.request?.()]);
   if(!current())return;
   const bank=worldSoundBank({workspace,config,contextKey,mediaAtlas,audio});
   body.append(renderSoundBindings(document,{bank,config,openMusic:()=>go('audio','world'),openResources:()=>go('resources'),
    save:async binding_rules=>{
     if(!current())return;
     const saved=await worldline.save({...config,binding_rules},{contextKey});
     if(!current())return;
     workspace.syncConfiguration(saved);
     await draw();
    }}));
  }
  if(bindingEditor){body.append(bindingsHost);if(editorMounted)await bindingEditor.refresh();else{editorMounted=true;await bindingEditor.mount(bindingsHost);}}
  else if(!audio)body.append(el('p','绑定编辑器尚未接入。'));
 }
 async function leaveEmbedded(){
  const editor=embedded;
  if(!editor)return true;
  const version=generation;
  if(!await onRequestLeave(editor)||editor!==embedded||version!==generation)return false;
  if(editor===watchEditor&&!watchEditor.confirmLeave())return false;
  editor.dispose?.();embedded=null;return true;
 }
 function invalidate(){
  discardWatch();owner=chat=null;generation++;backOverview=null;atlasStats={status:'unavailable'};restoreAtlasBar();embedded?.dispose?.();embedded=null;body.replaceChildren();detail=null;scroll=0;
  panel.hidden=true;toggle.setAttribute('aria-expanded','false');status.textContent='';
 }
 async function requestClose(){if(!await leaveEmbedded())return false;invalidate();return true;}
 async function draw(reentry=null){
  if(!alive)return;
  if(watchDraft&&(owner!==chatOwner()||chat!==chatKey()))discardWatch();
  const version=++generation,current=()=>alive&&version===generation;
  embedded?.dispose?.();embedded=null;body.replaceChildren();status.textContent='';
  backOverview=null;owner=chatOwner();chat=chatKey();body.scrollTop=0;body.classList.remove('tw-grid');restoreAtlasBar();navigation.route(active,active==='extras'&&!unifiedExtras?detail:null);
  async function chapters(){
   await readyChat();if(!current())return;
   if(!mountChapters){body.append(el('p','章节尚未接入。'));return}
   embedded=mountChapters(body);
   await embedded.ready;
  }
  const pages={status:async current=>{
   await readyChat();if(!current())return;
   const slot=el('div',null,'tisya-status-slot');body.append(slot);
   embedded=onMountEmbedded?.('status',slot);
   if(!embedded){slot.textContent='状态栏尚未接入。';return}
   await embedded.ready;
  },context:current=>{embedded=mountReading(body,{service:readingService,current})},overview,atlas:current=>atlas(current,reentry),chapters,workshop,manage,identity:identityPage,extras:extrasPage,resources,bindings:bindingsPage,audio:audioPage,effects:effectsPage,packages};
  try{await pages[active](current);}
  catch(error){if(current()){status.textContent=error.message;onError(error);}}
 }
 toggle.onclick=()=>{
  if(!panel.hidden)return requestClose();
  panel.hidden=false;toggle.setAttribute('aria-expanded','true');return draw();
 };
 close.onclick=()=>{void requestClose().then(closed=>{if(closed)toggle.focus({preventScroll:true});});};root.addEventListener('keydown',event=>{if(event.key==='Escape'&&!backOverview?.())void requestClose();});
 return {async open(tab='overview',entry=null){const next=navigation.valid(tab)?tab:'overview';alignToggle();panel.hidden=false;toggle.setAttribute('aria-expanded','true');return go(next,next==='extras'&&navigation.hasExtra(entry)?entry:null);},async openShelfPerson(ticket){
  const user=chatOwner(),key=chatKey();
  await ticket.verify();
  if(user!==chatOwner()||key!==chatKey()||await this.open('atlas')===false||panel.hidden||active!=='atlas'||!embedded?.openShelfPerson)return false;
  if(user!==chatOwner()||key!==chatKey())return false;
  return embedded.openShelfPerson(ticket);
 },async openRecord(target){if(!target)return this.open('atlas');const key=typeof target==='string'?target:target.tableId+'#'+target.recordId;if(await this.open('atlas')===false||panel.hidden||active!=='atlas'||!embedded?.openRecord)return false;if(!embedded.openRecord(key)){status.textContent='档案不存在或当前不可见';return false}return true;},invalidate,chatChanged(){player?.chatChanged();if(!panel.hidden&&(owner!==chatOwner()||chat!==chatKey()))invalidate();},refresh:()=>active==='workshop'&&embedded?embedded.ready:draw(),close:requestClose,ready:()=>embedded?.ready??Promise.resolve(),settled:()=>embedded?.settled?.()??Promise.resolve(),requestLeave:()=>embedded?.requestLeave?.()??{allowed:true},confirmLeave:()=>embedded?.confirmLeave?.()??Promise.resolve(true),report:()=>({open:!panel.hidden,tab:active,detail,workspace:workspace.report(),watchlist:{...watchStats,dirty:!!watchDraft},atlas:{...atlasStats},statusControls:active==='status'?embedded?.diagnostic?.():undefined,reading:active==='context'?embedded?.diagnostic?.():undefined,workshop:active==='workshop'?embedded?.diagnostic?.():undefined,identity:active==='identity'?embedded?.diagnostic?.():undefined,mailSettings:embedded?.settingsReport?.()}),dispose(){discardWatch();alive=false;player?.dispose();alignmentObserver?.disconnect();resizeObserver?.disconnect();win?.removeEventListener?.('resize',alignToggle);embedded?.dispose?.();bindingEditor?.dispose();root.remove();}};
}

import {bindPhoneCharm} from './phone-charm.js';
import {extraLocation} from './engine/worldline-config.mjs';
import {mountReadingTouch} from './reading-scene.js';
import {readingStyles} from './reading-blocks.js';
import {mountFloorExtensions} from './floor-extensions.js';
import {mountBodyContent} from './body-content.js';
import {mountPhoneMarkers} from './phone-turn-host.js';
import {setReadingPalette,readingPalette} from './reading-palette.js';
import {readingFrameStyle} from './reading-frame.js';
import {mountAtmosphere} from './atmosphere-scene.js';
import {createTouchAudio} from './touch-audio.js';
import {paragraphInteractionCSS} from './paragraph-actions.js';
import {preserveNativePanels,captureNativePanelSources} from './native-panels.js';
import {mountScrollChain} from './scroll-chain.js';
import {TASK_TEMPLATE} from './reply-ui-original.js';
import {mountRoundPanel,WATER_CONTROL_CSS} from './round-panels.js';
import {DISPLAY_DEFAULTS} from './display-settings.js';
import {mountActionChoice} from './actions.js';
import {replyControlsCSS} from './reply-details.js';
import {appearanceValues} from './appearance-settings.js';
import {formatProse,proseCSS,proseStyles} from './prose.js';
import {fragmentNotice} from './engine/public-fragment.mjs';
import {inspectMessage,readerErrorText,readerErrorCode,journeyCompatibilityText,journeyEmptyText} from './reader.js';
import {readReplyBlock,readPublicReplyEnvelope} from './reply-formats.js';
import {waterStyle} from './visual-theme.js';
import {visualAssets,motionManifest,journeyArt,journeyIcons} from './visual-assets.js';
import {createWaterMotion,mountPendantRack,CHAT_DEFAULTS} from './visual-core.js';
import {mountStreamingMessage,readStreamingReply} from './streaming-message.js';
import {projectArchiveLinks,ARCHIVE_LINK_CSS} from './extension-presentation.mjs';
import {mountJourneyStatus} from './engine/journey-status.mjs';
import {createJourneyOrbRegistry,mountJourneyOrbs} from './engine/journey-orbs.mjs';
import {mountUserJourneyPanel,mountCharactersJourneyPanel,mountRelationsJourneyPanel,mountTimelineJourneyPanel,mountOffstageJourneyPanel} from './engine/journey-panels.mjs';
import {mountStoryBlockDocument} from './engine/story-block-renderer.mjs';
import {hasStoryBlockHeaders,displayStoryBlocks} from './engine/story-blocks.mjs';
const adaptation=`
#journey-toggle.tisya-pendant-pearl{background:var(--jo-emblem) center/84% no-repeat,radial-gradient(circle at 35% 26%,#687eb1,#152143 73%);box-shadow:inset 0 0 6px #b4c6f380,0 0 12px #b5c4ff66}

.tisya-audience-link{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;padding:8px 16px;margin:6px 0;cursor:pointer;border:1px solid #ba9e61a6;border-radius:8px;background:linear-gradient(110deg,#184b40,#082e29);color:#fff0ca;font:17px/1.45 var(--tisya-title-font,serif);letter-spacing:.12em}
.tisya-audience-link::after{content:"›";font-size:23px;line-height:1;color:#facf83}
.tisya-audience-link:is(:hover,:focus-visible){outline:2px solid #edc475;outline-offset:1px}
h1,h2,h3,.scene-heading h1,.tisya-action-heading h2,.tisya-journey-reader-header h2,.extension-heading h2{font-family:var(--tisya-title-font,var(--tisya-global-font,TisyaReading)),TisyaReading,serif}.tisya-heart-host[data-component=heart]{border:0;box-shadow:none}.tisya-heart-bubble{font-family:var(--tisya-global-font,TisyaReading),TisyaReading,serif}:host{display:block;max-width:100%;min-width:0;background:transparent;font:17px/1.85 var(--tisya-global-font,TisyaReading),TisyaReading,serif;color:var(--tisya-ink,#fff9ed);--ink:var(--tisya-ink,#fff9ed);--gold:var(--tisya-gold,#ffedbf);--muted:var(--tisya-muted,#e8f0ea)}.page{width:100%;max-width:900px;min-width:0;padding:0 0 14px;background:transparent;box-shadow:none}.story{font:17px/1.85 var(--tisya-body-font,var(--tisya-global-font,TisyaReading)),TisyaReading,serif;letter-spacing:.02em;overflow-wrap:anywhere;word-break:normal}.story{color:var(--ink);text-shadow:var(--tisya-reading-text-shadow,0 1px 1px #001b17,0 0 2px #001b1780)}.story .dialogue{color:var(--tisya-dialogue-color,#ffedbf)}.action .text,.action .copy{color:var(--ink);text-shadow:0 1px 1px #001b17}.action .number{color:var(--gold)}.small-note,.tisya-action-feedback{color:var(--muted)}.story :is(img,video,svg){max-width:100%;height:auto}.story :is(pre,table){max-width:100%;overflow:auto}.story pre{white-space:pre-wrap}.story-region{padding:12px 4px 4px}.tisya-task-region{margin:8px 0 0;padding:10px 12px 12px}.public-note{font:13px/1.7 system-ui,sans-serif;color:#adc5b6;margin:8px 0;overflow-wrap:anywhere}.tisya-action-region{padding:6px 0 10px}.tisya-action-heading h2{font-size:21px;letter-spacing:.06em}.action .text{font:15px/1.7 var(--tisya-global-font,TisyaReading),TisyaReading,serif;text-align:left}.action .number{font-size:20px}.action{padding:10px 12px;gap:12px;min-height:52px}.dateline{font-size:12px}.wave-rule{margin:10px 0 14px;width:55%}.tisya-pendant-dock{margin:12px 10px 0}.journey-region{margin-inline:0!important}.tisya-journey-reader-header h2{font-size:24px}.tisya-journey-reader-viewport{overscroll-behavior-y:auto;touch-action:pan-y}.tisya-journey-reader-nav button{min-height:52px}.tisya-journey-reader-nav button svg{width:20px;height:20px}.tisya-journey-reader-subtitle,.tisya-journey-reader-eyebrow{font:12px/1.6 system-ui}.tisya-journey-reader-empty p{font-size:15px}.tisya-journey-reader-skin{pointer-events:none}.tisya-scroll-sides{background:url("${visualAssets['tisya-scroll-sides.png']}") center top/100% auto repeat-y}.tisya-scroll-skin{pointer-events:none}.reading-number{display:none!important}.reading-paragraph{margin-bottom:1.2em}.reading-paragraph>div>p:last-child{margin-bottom:0}.loading-note{font:13px/1.7 system-ui;padding:12px 4px;color:#b7c9ba}button:focus-visible{outline:2px solid #dfc88d;outline-offset:2px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}:host([data-paused=true]) *, :host([data-paused=true]) *::after{animation-play-state:paused!important}`;
function maker(doc){return (tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;};}
function artSkin(document,kind,scale){const make=maker(document),n=make('div',null,'tisya-journey-reader-skin');n.setAttribute('aria-hidden','true');for(const piece of journeyArt.pieces[kind].crops){const p=make('i'),[w,h]=piece.size,[x,y]=piece.sourceRect,[sw,sh]=journeyArt.pieces[kind].sourceSize;Object.assign(p.style,{backgroundImage:`url("${visualAssets[piece.key]}")`,backgroundSize:`${w*scale}px ${h*scale}px`,width:w*scale+'px',height:h*scale+'px'});const name=piece.name;if(name.startsWith('rail-')){const edge=name.slice(5);if(edge==='top'||edge==='bottom'){p.style.left=(kind==='frame'?170:470)*scale+'px';p.style.right=p.style.left;p.style.width='auto';p.style[edge]=(edge==='top'?y:sh-y-h)*scale+'px';p.style.backgroundRepeat='repeat-x';}else{p.style.top=220*scale+'px';p.style.bottom=(kind==='frame'?220:324)*scale+'px';p.style.height='auto';p.style[edge]='0';p.style.backgroundRepeat='repeat-y';}}else if(name.startsWith('corner-')){p.style[name.endsWith('l')?'left':'right']='0';p.style[name.includes('-t')?'top':'bottom']='0';}else if(name.startsWith('diamond-')){p.style.left='50%';p.style.marginLeft=-w*scale/2+'px';p.style[name.endsWith('top')?'top':'bottom']=(name.endsWith('top')?y:sh-y-h)*scale+'px';}else{p.style[name.endsWith('left')?'left':'right']='0';p.style.top='50%';p.style.marginTop=-h*scale/2+'px';}n.append(p);}return n;}
const journeyArtURLs={
 sky:new URL('./assets/journey-stars/harbor.webp',import.meta.url).href,
 emblem:new URL('./assets/journey-stars/lodestar.svg',import.meta.url).href,
 dial:new URL('./assets/journey-stars/dial.svg',import.meta.url).href,
 feather:new URL('./assets/journey-stars/feather.svg',import.meta.url).href,
 comet:new URL('./assets/journey-stars/comet.svg',import.meta.url).href
};
export function mountLiveJourney(document,container,data,{source,onFold,scene=data.title?.value,onError,getJourneyStatus,getJourneyContext,getJourneyVersion=()=>0,getExtraPlacement,openHeart,mountMail,effectRuntime}){
 const make=maker(document),registry=createJourneyOrbRegistry();let live=null,seenVersion=getJourneyVersion();
 const line=value=>typeof value==='string'?value.trim():'';
 const header={title:line(scene?.world),kicker:line(scene?.place)};
 const rack=mountJourneyOrbs(document,container,{registry,art:journeyArtURLs,getCover:()=>header,onFold,onError});
 function worldFallback(name){
  if(line(scene?.world)||header.title===name)return;
  header.title=line(name);rack.refreshCover();
 }
 function context(){
  if(!live){
   const task=Promise.resolve().then(()=>getJourneyContext(source)).catch(error=>{if(live===task)live=null;throw error;});
   live=task;
  }
  return live;
 }
 const mount=(id,title,render)=>{registry.register(id,{title,mount:async({root,signal})=>{const value=await context();if(signal.aborted)return;return render(value,root);}});rack.register({id,title});};
 // The world status owns its own read. Restoring a different orb during this
 // same mount must cancel the initial read before any database work starts.
 registry.register('world',{title:'此刻',mount:async({root,signal})=>{
  await Promise.resolve();
  if(signal.aborted)return;
  const view=await (getJourneyStatus?.(source,signal)??{empty:true,sections:[]});
  if(signal.aborted||!view)return;
  worldFallback(view.worldName);
  if(view.empty&&(line(scene?.text)||line(scene?.time))){
   const current=make('div',null,'tisya-journey-scene');
   if(line(scene.time))current.append(make('time',line(scene.time)));
   if(line(scene.text))current.append(make('strong',line(scene.text)));
   root.append(current);
   return;
  }
  const status=mountJourneyStatus(document,root,{effectRuntime,avatar:view.avatar});
  status.update(view);return status.dispose;
 }});
 rack.register({id:'world',title:'此刻'});
 mount('journey','主控',(value,root)=>mountUserJourneyPanel(document,root,value));
 registry.register('characters',{title:'命途',mount:async({root,signal})=>{
  const value=await context();if(signal.aborted)return;
  if(openHeart){
   const button=make('button','状态栏设置　›','tisya-status-entry');button.type='button';
   button.style.cssText='display:block;margin:6px auto 10px;min-height:40px;padding:5px 16px;border:1px solid #d4bb7f80;border-radius:22px;color:inherit;background:#93805022;font:inherit';
   button.onclick=()=>Promise.resolve(openHeart()).catch(onError);root.append(button);
  }
  const shelf=make('div',null,'tisya-fate-shelf');
  const archives=make('div',null,'tisya-fate-archives');
  root.append(shelf,archives);
  const dispose=mountCharactersJourneyPanel(document,archives,value);
  let close;
  try{close=await value.mountFate?.(shelf,value.bundle,signal);}catch(err){if(!signal.aborted)onError?.(err);}
  return ()=>{close?.();dispose?.();};
 }});
 rack.register({id:'characters',title:'命途'});
 mount('relations','关系',(value,root)=>mountRelationsJourneyPanel(document,root,value));
 mount('timeline','时间线',(value,root)=>mountTimelineJourneyPanel(document,root,value));
 mount('offstage','场外动态',(value,root)=>mountOffstageJourneyPanel(document,root,value));
 function mountMemory(root){
  const model=data.journey?.value;if(!model){root.append(make('p',data.journey?.error?readerErrorText(data.journey.error):'本条记录暂未就绪，原消息保留。','tisya-journey-empty'));return;}
  let count=0;for(const memory of model.memories??[]){const card=make('section',null,'tisya-journey-details'),title=make('h3',memory.scene?.title??'旅程记录');card.append(title);if(memory.summary)card.append(make('p',memory.summary));if(memory.scene?.places?.length)card.append(make('p',memory.scene.places.join(' · '),'tisya-journey-meta'));for(const result of memory.results??[])card.append(make('p',result,'tisya-journey-meta'));if(memory.impact)card.append(make('p',memory.impact));root.append(card);count++;}
  for(const change of model.changes??[]){const card=make('section',null,'tisya-journey-details');card.append(make('h3',change.object+' · '+change.field));if(change.hasNewValue)card.append(make('p',typeof change.newValue==='string'?change.newValue:JSON.stringify(change.newValue)));if(change.deleted)card.append(make('p','已移除'));if(change.reason)card.append(make('p',change.reason,'tisya-journey-meta'));root.append(card);count++;}
  if(!count)root.append(make('p',journeyEmptyText,'tisya-journey-empty'));
 }
 registry.register('memory',{title:'记忆',mount:({root})=>mountMemory(root)});rack.register({id:'memory',title:'记忆'});
 let mailPage='list',mail=null,extensionHost=null;
 const mailEnabled=()=>!!extraLocation(getExtraPlacement?.(),'letter');
 registry.register('mailbox',{title:'信箱',mount:({root})=>{
  if(!mountMail)return;
  const page=mailPage;mailPage='list';
  const box=mail=mountMail(root,page);
  return ()=>{box.dispose();if(mail===box)mail=null;};
 }});
 const mailButton=rack.register({id:'mailbox',title:'信箱'}).button;
 function available(button,id,show){
  button.hidden=!show;
  if(!show&&rack.capture().active===id)void rack.open('world');
 }
 registry.register('extensions',{title:'扩展',mount:({root})=>{
  const target=extensionHost;
  if(!target?.panel.childElementCount){
   root.append(make('p','本层暂无收入旅程的扩展。可在世界面板的「扩展」中查看来源和面板位置。','tisya-journey-empty'));
   return;
  }
  root.append(target.panel);target.show(true);
  return ()=>target.show(false);
 }});
 rack.register({id:'extensions',title:'扩展'});
 function setExtensions(panel,show){
  const previous=extensionHost,filled=!!panel.childElementCount;
  extensionHost={panel,show,filled};
  if(rack.capture().active==='extensions'&&(previous?.panel!==panel||previous?.filled!==filled))void rack.refresh();
 }
 available(mailButton,'mailbox',mailEnabled());
 void rack.open(data.structured===false?'memory':'world');
 return {setExtensions,
  openMail(page){
   if(!mailEnabled())return false;
   mailPage=['atlas','eggs','bag'].includes(page)?page:'list';
   return rack.open('mailbox');
  },
  refresh(){
   available(mailButton,'mailbox',mailEnabled());
   const version=getJourneyVersion();if(version===seenVersion)return;
   seenVersion=version;live=null;worldFallback('');
   const active=rack.capture().active;
   if(active==='mailbox'){void mail?.refresh?.();return;}
   if(active&&active!=='extensions')void rack.refresh();
  },capture:()=>rack.capture(),restore(state){
   const id=state?.active;
   if(!registry.has(id)||id==='mailbox'&&!mailEnabled())return;
   return rack.restore(state);
  },dispose(){rack.dispose();}};
}
function mountJourney(document,container,data,{source,scene,onFold,name,cover,getDisplay,getPlayerName,saveDisplayPreference,onError,getJourneyStatus=null,getJourneyContext=null,getJourneyVersion,getExtraPlacement,openHeart,mountMail,effectRuntime=null}){
 if(getJourneyContext&&(data.structured||mountMail))return mountLiveJourney(document,container,data,{source,scene,onFold,getDisplay,getPlayerName,saveDisplayPreference,onError,getJourneyStatus,getJourneyContext,getJourneyVersion,getExtraPlacement,openHeart,mountMail,effectRuntime});
 let manualTheme=false,alive=true,busy=false,viewStamp=null,journey=data.journey;
 const make=maker(document),root=make('div',null,'journey-reader');root.dataset.theme='night';for(const k of ['day','night'])root.style.setProperty('--jr-paper-'+k,`url("${visualAssets['jr4-paper-'+k+'.png']}")`);
 const header=make('header',null,'tisya-journey-reader-header'),title=make('h2','记忆'),viewport=make('div',null,'tisya-journey-reader-viewport'),nav=make('nav',null,'tisya-journey-reader-nav');viewport.tabIndex=0;viewport.setAttribute('role','region');nav.setAttribute('aria-label','旅程页面');header.append(make('p','缇斯亚 · 旅程手记','tisya-journey-reader-eyebrow'),title,make('p','本条回复 · 读者记录','tisya-journey-reader-subtitle'));root.append(artSkin(document,'frame',.25),header,viewport,nav);container.append(root);
 const releaseScroll=mountScrollChain(viewport,container.getRootNode().host?.closest('#chat')??document.querySelector('#chat'));
 const tabs=[['status','状态','tisya-task-list'],['player','玩家','user'],['memory','记忆','book'],['characters','角色','group'],['tasks','任务','tisya-task-list'],['more','更多','ellipsis']],buttons=new Map();
 function empty(text,art){const card=make('section',null,'tisya-journey-reader-card tisya-journey-reader-card-ornate tisya-journey-reader-empty');card.append(artSkin(document,'card',.18));if(art){const im=make('img',null,'tisya-journey-reader-vignette');im.src=visualAssets['jr4-'+art+'.png'];im.alt='';card.append(im);}card.append(make('p',text));viewport.append(card);}
 function card(title,text){const c=make('section',null,'tisya-journey-reader-card');if(title)c.append(make('h3',title));if(text)c.append(make('p',text,'tisya-journey-reader-summary'));viewport.append(c);return c;}
 function person(row){const c=card(row.name);for(const r of row.cognition){c.append(make('p',r.kind==='自我'?'自己的认识':'TA 的理解','tisya-journey-reader-meta'),make('p',r.content));if(r.source)c.append(make('p',r.source,'tisya-journey-reader-provenance'));}for(const r of row.psychology){c.append(make('p','未说出口','tisya-journey-reader-meta'),make('p',r.content,'tisya-journey-reader-psychology'));if(r.evidence)c.append(make('p',r.evidence,'tisya-journey-reader-provenance'));}if(!row.cognition.length&&!row.psychology.length)c.append(make('p','本回合在场','tisya-journey-reader-meta'));}
 function update(values){if(!manualTheme)root.dataset.theme=values.旅程外观==='日间'?'day':'night';const options={showPsychology:values.显示角色心理===true,playerName:getPlayerName()},stamp=JSON.stringify(options);if(viewStamp!==stamp){viewStamp=stamp;journey=inspectMessage(source,options).journey;if(active)go(active);}else if(active==='status')go(active);}
 const positions=new Map();let active=null,statusToken=null;
 function go(id){if(active)positions.set(active,viewport.scrollTop);active=id;title.textContent=tabs.find(t=>t[0]===id)[1];viewport.replaceChildren();for(const [key,b]of buttons)b.setAttribute('aria-current',key===id?'page':'false');const model=journey.value;
  if(id==='status'){
   const c=card('世界与人物状态');const host=make('div');c.append(host);const status=mountJourneyStatus(document,host,{effectRuntime}),token=statusToken={};
   Promise.resolve(getJourneyStatus?getJourneyStatus(source):{empty:true,sections:[]}).then(view=>{if(alive&&active==='status'&&statusToken===token)status.update(view);}).catch(error=>{status.update({empty:true,sections:[]});onError(error);});
  }
  else if(id==='player'){if(model?.player)person(model.player);else empty('本条尚未匹配玩家身份，已有的人物记录保留在角色页。','backpack');}
  else if(id==='tasks'){empty('任务页面已就位，任务功能待接入。','tisya-task-scroll');}
  else if(id==='more'){const c=card('日夜之间','选择旅程的纸色与灯光');const options=make('div',null,'tisya-journey-reader-theme-options');for(const [k,text]of [['day','日间'],['night','夜间']]){const b=make('button',text,'tisya-journey-reader-theme-choice');b.type='button';b.setAttribute('aria-pressed',String(root.dataset.theme===k));b.onclick=()=>{manualTheme=true;root.dataset.theme=k;options.querySelectorAll('button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));};options.append(b);}c.append(options);const psych=card('角色心理'),toggle=make('button','显示角色心理','tisya-journey-reader-switch-row');toggle.type='button';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','显示角色心理');toggle.setAttribute('aria-checked',String(getDisplay().显示角色心理===true));toggle.disabled=busy;const mark=make('i',null,'tisya-journey-reader-switch');toggle.append(mark);const feedback=make('p','开启后，显示本条已记录的角色心理。','tisya-journey-reader-meta');psych.append(toggle,feedback);toggle.onclick=async()=>{if(busy||!alive)return;busy=true;toggle.disabled=true;const expected=getDisplay().显示角色心理===true;try{if(!saveDisplayPreference)throw Error('阅读设置保存接口未连接');await saveDisplayPreference('显示角色心理',!expected,expected);if(!alive)return;update(getDisplay());feedback.textContent='阅读设置已保存。';}catch(e){if(alive){feedback.textContent=e.message;feedback.setAttribute('role','alert');onError(e);}}finally{busy=false;if(alive){toggle.disabled=false;toggle.setAttribute('aria-checked',String(getDisplay().显示角色心理===true));root.querySelectorAll('[role=switch]').forEach(n=>{n.disabled=false;n.setAttribute('aria-checked',String(getDisplay().显示角色心理===true));});}}};}
  else if(!model){empty(journey.error?readerErrorText(journey.error):'本条记录暂未就绪，原消息保留。',id==='memory'?'memory-letter':null);}
  else if(id==='memory'){if(!model.memories.length&&!model.changes.length)empty(journeyEmptyText,'memory-letter');for(const memory of model.memories){const c=card(memory.scene?.title,memory.summary);if(memory.scene?.places?.length)c.prepend(make('p',memory.scene.places.join(' · '),'tisya-journey-reader-meta'));if(memory.quote){const d=make('details',null,'tisya-journey-reader-quote');d.append(make('summary','回看这一刻'),make('p',memory.quote.text,'tisya-journey-reader-quote-text'));c.append(d);}for(const result of memory.results??[])c.append(make('p',result,'tisya-journey-reader-meta'));if(memory.impact)c.append(make('p',memory.impact));}for(const change of model.changes){const c=card(change.object+' · '+change.field);if(change.hasNewValue)c.append(make('p',typeof change.newValue==='string'?change.newValue:JSON.stringify(change.newValue)));if(change.deleted)c.append(make('p','已移除'));if(change.reason)c.append(make('p',change.reason,'tisya-journey-reader-meta'));}}
  else if(id==='characters'){const rows=model.characters;if(!rows.length)empty('相遇，会在这里留下记录。');for(const row of rows)person(row);}
  if(['memory','characters'].includes(id))for(const row of [...(model?.diagnostics??[])].reverse()){
   const notice=make('details',null,'public-note record-notice round-empty');notice.append(make('summary','一条附加记录暂未关联'),make('p',`${row.section}${row.row?'第 '+row.row+' 条':''}：${readerErrorText(row.code)}`));notice.style.fontFamily='var(--tisya-global-font,TisyaReading),TisyaReading,serif';viewport.prepend(notice);
  }
  if(id==='more'){if(data.details?.value?.heartDiagnostic)card('心声检查',data.details.value.heartDiagnostic).classList.add('tisya-heart-diagnostic');const compatibility=journeyCompatibilityText(model);if(compatibility)card('旧记录兼容',compatibility).classList.add('record-compatibility');}
  viewport.scrollTop=positions.get(id)??0;
 }
 for(const [id,label,glyph]of tabs){const b=make('button');b.type='button';b.dataset.jrTab=id;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');p.setAttribute('d',journeyIcons[glyph]);svg.append(p);b.append(svg,make('span',label));b.onclick=()=>go(id);buttons.set(id,b);nav.append(b);}go('memory');
 return {dispose(){alive=false;releaseScroll();},refresh:update,capture(){return {tab:active,theme:root.dataset.theme,manualTheme,positions:[...positions, [active,viewport.scrollTop]]};},restore(state){if(!state)return;manualTheme=state.manualTheme===true;if(manualTheme&&['day','night'].includes(state.theme))root.dataset.theme=state.theme;for(const [id,scroll]of state.positions??[])if(tabs.some(t=>t[0]===id)&&Number.isFinite(scroll))positions.set(id,scroll);if(tabs.some(t=>t[0]===state.tab))go(state.tab);}};
}
// One immutable frame per document. Only nodes, live controls and message
// content are private to a floor. Never cache formatted HTML from a reply.
const readerFrames=new WeakMap();
function readerFrame(document){
 let frame=readerFrames.get(document);
 if(!frame){
  const template=document.createElement('template');template.innerHTML=TASK_TEMPLATE;
  frame={mast:template.content.firstElementChild,sheets:new Map()};
  readerFrames.set(document,frame);
 }
 return frame;
}
function applyReaderStyle(shadow,css){
 const document=shadow.ownerDocument,win=document.defaultView,frame=readerFrame(document);
 if('adoptedStyleSheets' in shadow&&typeof win?.CSSStyleSheet?.prototype?.replaceSync==='function'){
  try{
   let sheet=frame.sheets.get(css);
   if(!sheet){
    sheet=new win.CSSStyleSheet();sheet.replaceSync(css);
    if(frame.sheets.size>=4)frame.sheets.delete(frame.sheets.keys().next().value);
    frame.sheets.set(css,sheet);
   }
   if(shadow.adoptedStyleSheets[0]!==sheet)shadow.adoptedStyleSheets=[sheet];
   return;
  }catch{/* Use a private style on webviews without constructed sheets. */}
 }
 let style=shadow.querySelector('style[data-tisya-frame]');
 if(!style){style=document.createElement('style');style.dataset.tisyaFrame='';shadow.prepend(style);}
 if(style.textContent!==css)style.textContent=css;
}
export function mountMessageVisual(document,container,{source,name,phoneMessage=null,getPresentation=message=>document.defaultView?.Tisya?.presentation?.forMessage?.(message),phoneContextKey=document.defaultView?.Tisya?.phone?.contextKey?.(),cover=null,formatBody,formatNativeBody,formatPreparedBody,getNativeDisplay,inspection,onNativePresentation=()=>{},onChooseAction,getActionMode,setActionMode,getMotion=()=>true,getDisplay=()=>DISPLAY_DEFAULTS,getAppearance=owner=>appearanceValues({},owner),getPlayerName=()=>null,saveDisplayPreference,onError=()=>{},getJourneyStatus=null,getJourneyContext=null,getJourneyVersion,getExtraPlacement,openAudience,openHeart,mountMail,phonePin,packagePanels,effectRuntime=null}){
 const make=maker(document),host=make('div',null,'tisya-message-visual');container.append(host);const shadow=host.attachShadow({mode:'open'});let frameCSS=null;const root=make('main',null,'page');shadow.append(root);const data=inspection??inspectMessage(source);let display=null,displayError=null;try{if(!data.fragment)display=getNativeDisplay?.();}catch(error){displayError=error;onError(error);}let alive=true,motion=null,rack=null,observer=null,visible=false,createdMotion=false;const manualFolds={},knownMedia=new Set(),storySeen=new Set();
 const task=readerFrame(document).mast.cloneNode(true),mast=task.querySelector('.tisya-task-masthead'),heading=task.querySelector('h1'),subtitle=task.querySelector('.tisya-hero-text p'),flame=task.querySelector('#lamp-flame');task.querySelector('[data-asset="lamp-scene.png"]').src=visualAssets['lamp-scene.png'];const titleCover=task.querySelector('#cover');titleCover.removeAttribute('src');titleCover.hidden=true;heading.textContent=name||'月潮 · 回声';subtitle.textContent='此刻，潮声落在纸上。';root.append(task);
 let taskRound=null,nextRound=null,storyPlace='',scene=null;
 if(data.details?.value)taskRound=mountRoundPanel(document,task,data.details.value,'task');else{for(const n of task.querySelectorAll('.fold-head,#tisya-task-heart,#tisya-task-content'))n.remove();}
 const taskHeart=taskRound?.heart;
 try{const title=data.title?.value??(data.structured?readReplyBlock(readPublicReplyEnvelope(source),'title'):null);scene=title;storyPlace=typeof title?.place==='string'?title.place.trim():'';if(typeof title?.text==='string'&&title.text.trim())heading.textContent=title.text;const meta=[title?.time,title?.place,title?.world].filter(x=>typeof x==='string'&&x.trim());if(meta.length)subtitle.textContent=meta.join(' · ');}catch(error){subtitle.textContent=readerErrorText(readerErrorCode(error));}
 const story=make('article',null,'story-region'),body=make('div',null,'story');story.append(make('div',null,'wave-rule'),body);root.append(story);let bodyStamp=null,presentationVersion=0;const explicitPresentation=source.includes('@record{')||display?.body?.includes('@record{')||display?.bodyRuns?.map(run=>run.text).join('').includes('@record{'),needsPresentation=!!phoneMessage||explicitPresentation;let presentationOptions=needsPresentation?{pending:true,projections:[],contextKey:phoneContextKey}:null;const releasePresentation=value=>{try{Promise.resolve(value?.dispose?.()).catch(onError);}catch(error){onError(error);}};
 if(data.fragment)story.prepend(make('p',fragmentNotice(data.fragment),'public-note'));
 const rawBody=data.body.paragraphs?.value?.length?data.body.paragraphs.value.map(p=>p.raw).join('\n\n'):data.body.value;
 let bodyView=null,storyView=null,soundStarted=false;
 const portraitOwners=new Set();
 function releasePortraits(){for(const node of portraitOwners)effectRuntime?.cancel?.(node);portraitOwners.clear();}
 const player=document.defaultView?.Tisya?.worldlineStory;
 const atSwipe=phoneMessage?.swipe_id,atText=phoneMessage?.mes;
 const latest=()=>alive&&!!phoneMessage&&phoneMessage.swipe_id===atSwipe&&phoneMessage.mes===atText&&packagePanels?.current?.(phoneMessage)===true;
 const currentFloor=()=>host.isConnected&&latest();
 const resolved=new WeakMap();
 let selectMedia;
 function mediaFor(block){
  if(!selectMedia)selectMedia=player?.createBlockResolver?.({place:storyPlace,includeAudio:latest()})??player?.resolveBlock;
  if(!resolved.has(block))resolved.set(block,selectMedia?.(block));
  return resolved.get(block);
 }
 // Section rendering already requested and reported each lookup. Never
 // repeat a failed call or reject sound selection for the rest of the floor.
 async function resolvedAudio(block){
  try{
   const media=await resolved.get(block);
   return Array.isArray(media?.audio)?{audio:media.audio.filter(row=>row?.id!=null)}:null;
  }catch{return null;}
 }
 function playFloor(){
  if(soundStarted||!player?.playDocument||!visible||document.hidden||!currentFloor()||data.body?.error||data.fragment)return;
  soundStarted=true;
  try{
   let blocks=storyView?.parsed.blocks;
   if(!blocks&&hasStoryBlockHeaders(data.body.value)){
    const registry=document.defaultView.Tisya.worldlineWorkspace.registries.blocks;
    blocks=displayStoryBlocks(data.body.value,{registry,layout:data.body.layout,effectIds:new Set(effectRuntime?.names??[])}).blocks;
   }
   const options={place:storyPlace,message:phoneMessage,isCurrent:currentFloor,resolve:storyView?resolvedAudio:null};
   void player.playDocument(blocks?.length?blocks:[{blockId:'body'}],options).catch(onError);
  }catch(e){onError(e);}
 }
 function renderBody(){
  if(display?.nativeBody){story.hidden=true;onNativePresentation(presentationOptions);return;}
  const appearance=getAppearance('body'),options=presentationOptions?{...appearance,presentation:{...presentationOptions,onError}}:appearance,key=JSON.stringify([appearance,phoneMessage?.extra?.tisya_engine?.uid??null,presentationVersion]),paused=!visible||!getMotion()||document.hidden||appearance.动画效果===false;
  if(paused)releasePortraits();
  if(key===bodyStamp){bodyView?.refresh(options,paused);storyView?.setVisible(!paused);return;}
  const folds=[...body.querySelectorAll('details')].map(n=>n.open);
  try{
   if(data.body.error){body.replaceChildren(make('p','正文尚未完整就绪，可在消息菜单中查看或编辑原消息。','loading-note'));}
   else if(typeof display?.body==='string'&&(display.body!==rawBody||display.bodyRuns?.some(run=>run.ruleName))){
    if(!bodyView){body.replaceChildren();bodyView=mountBodyContent(document,body,{display,formatBody:formatPreparedBody??formatBody,options,onError});}
    bodyView.refresh(options,paused);
   }else if(storyView){
    storyView.refreshFormat((value,block)=>formatProse(document,value,display?(formatPreparedBody??formatBody):formatBody,options,block));
    storyView.setVisible(!paused);
   }else{
    body.replaceChildren();const rows=data.body.paragraphs?.value,format=display?(formatPreparedBody??formatBody):formatBody;
    const nativeHTML=!data.fragment&&!display&&!explicitPresentation?formatNativeBody?.(rawBody):null;
    if(nativeHTML!==null&&nativeHTML!==undefined){const nativeBody=make('div',null,'mes_text tisya-native-body');nativeBody.innerHTML=formatProse(document,nativeHTML,text=>text,options);body.append(nativeBody);}
    else if(hasStoryBlockHeaders(data.body.value)&&document.defaultView?.Tisya?.worldlineWorkspace){
     const effects=effectRuntime??document.defaultView.Tisya.effects,worldline=document.defaultView.Tisya.worldlineWorkspace,customEffects=worldline.registries.effects?.list?.().map(row=>row.id)??[];
     storyView=mountStoryBlockDocument(document,body,data.body.value,{layout:data.body.layout,registry:worldline.registries.blocks,effectIds:new Set([...(effects?.names??[]),...customEffects]),effectRuntime:effects,format:(value,block)=>formatProse(document,value,format,options,block),visible:!paused,seen:storySeen,resolveBlock:mediaFor,onError});
    }
    if(!storyView&&!body.hasChildNodes()){
     if(rows?.length){for(const p of rows){const section=make('section',null,'reading-paragraph'),text=make('div');text.innerHTML=formatProse(document,p.raw,format,options);section.dataset.paragraph=p.id;section.append(text);body.append(section);}}
     else body.innerHTML=formatProse(document,display?.body??data.body.value,format,options);
    }
    if(effectRuntime&&!paused)for(const node of body.querySelectorAll('[data-media-id]')){const key=node.dataset.mediaId;if(!key||knownMedia.has(key))continue;knownMedia.add(key);portraitOwners.add(node);effectRuntime.play('portrait-change',{node,scope:'entity',key});}
   }
  }catch(error){const note=make('p','正文排版暂不可用。'+readerErrorText(readerErrorCode(error)),'loading-note');note.setAttribute('role','status');body.append(note);onError(error);}
  if(!data.fragment&&phoneMessage?.extra?.tisya_engine?.uid&&source.includes('[[手机:'))try{mountPhoneMarkers(document,body,phoneMessage,{phoneUrl:new URL('./phone.html',import.meta.url).href,contextKey:phoneContextKey,onError});}catch(error){onError(error);}
  body.querySelectorAll('details').forEach((n,i)=>{if(folds[i]!==undefined)n.open=folds[i];});
  frameCSS=paragraphInteractionCSS+'\n'+waterStyle+'\n'+adaptation+'\n'+proseStyles(options)+'\n'+replyControlsCSS+'\n'+WATER_CONTROL_CSS+readingStyles;applyReaderStyle(shadow,frameCSS);bodyStamp=key;
 }
 renderBody();
 if(needsPresentation){const raw=phoneMessage?.mes;Promise.resolve().then(()=>phoneMessage?getPresentation(phoneMessage):null).then(value=>{
  if(!alive||phoneMessage&&phoneMessage.mes!==raw){releasePresentation(value);return;}const current=document.defaultView?.Tisya?.phone?.contextKey?.();if(current&&phoneContextKey&&current!==phoneContextKey){releasePresentation(value);return;}
  releasePresentation(presentationOptions);presentationOptions=value??{projections:[],contextKey:phoneContextKey};presentationVersion++;renderBody();playFloor();floorExtensions?.refresh();
 },error=>{if(!alive)return;onError(error);presentationOptions={projections:[],contextKey:phoneContextKey};presentationVersion++;renderBody();playFloor();floorExtensions?.refresh();}).catch(onError);}
 if(data.records?.error){const warning=make('p',[readerErrorText(data.records.error),data.records.detail].filter(Boolean).join(' '),'public-note');warning.setAttribute('role','status');story.append(warning);}
 const dock=make('div',null,'tisya-pendant-dock');dock.innerHTML='<div class="tisya-pendant-divider"><i></i><i></i></div><div class="tisya-pendant-hooks"></div>';root.append(dock);

 const pin=phonePin?bindPhoneCharm(dock,{...phonePin,onError}):null;
 const foldJourney=value=>{if(alive){manualFolds.journey=value;rack.setExpanded('journey',value,{animate:true});}};
 const journey=make('section',null,'journey-region tisya-scroll-region'),journeyLanding=make('div',null,'tisya-scroll-crest'),journeyPanel=make('div',null,'dashboard');journeyPanel.id='journey-dashboard';journey.append(journeyLanding,journeyPanel);root.append(journey);const journeyView=mountJourney(document,journeyPanel,data,{source,name,cover,scene,onFold:()=>{foldJourney(false);worldPearl.focus({preventScroll:true});},getDisplay,getPlayerName,saveDisplayPreference,onError,getJourneyStatus,getJourneyContext,getJourneyVersion,getExtraPlacement,openHeart,mountMail,effectRuntime});
 let worldPearl=null;
 rack=mountPendantRack({root,assets:visualAssets});{const row=rack.register({id:'journey',title:'旅程手记',region:journey,panel:journeyPanel,landing:journeyLanding,cover:visualAssets['journey-cover.png'],emptyCover:false,onToggle:foldJourney});worldPearl=row.button;worldPearl.style.setProperty('--jo-emblem','url("'+journeyArtURLs.emblem+'")');}
 let currentCover=undefined;
 function setCover(value){
  if(!alive)return;const next=typeof value==='string'&&value.trim()?value:null;if(next===currentCover)return;currentCover=next;journeyView.setCover?.(next);
  const images=[titleCover];worldPearl.replaceChildren();titleCover.hidden=true;titleCover.removeAttribute('src');titleCover.parentElement.removeAttribute('title');
  if(!next)return;
  const image=make('img',null,'tisya-pendant-cover');image.alt='';image.draggable=false;worldPearl.append(image);images.push(image);
  for(const img of images){img.hidden=false;img.onerror=()=>{if(!alive||currentCover!==next)return;img.hidden=true;img.removeAttribute('src');titleCover.parentElement.title='角色卡图片加载失败';onError(Error('角色卡图片加载失败'));};img.src=next;}
 }
 setCover(cover);

 const action=make('section',null,'tisya-action-region');if(data.details?.value)nextRound=mountRoundPanel(document,action,data.details.value,'next');else if(data.details?.error)action.append(make('p','任务、心声与核验暂不可用。'+readerErrorText(data.details.error),'loading-note'));const nextHeart=nextRound?.heart,actors=[];
 for(const [kind,label,asset,heart]of [['jelly','戳一下水母','jelly.png',taskHeart],['tadpole','戳一下蝌蚪','tadpole.png',nextHeart]]){if(!heart)continue;const b=make('button',null,'creature visual-creature');b.type='button';b.setAttribute('aria-label',label);const im=make('img');im.src=visualAssets[asset];im.alt='';b.append(im);heart.prepend(b);actors.push({kind,node:b});}
 let floorExtensions=null;
 if(data.structured&&!displayError&&(display||!data.journey?.error)){
  try{floorExtensions=mountFloorExtensions(document,{root,dock,floorHost:action,rack,source,display,formatBody:display?(formatPreparedBody??formatBody):formatBody,phoneContextKey,onError,placement:getExtraPlacement,setExtensions:journeyView.setExtensions,packagePanels,phoneMessage,openAudience,getAudience:()=>presentationOptions?.audienceEntries??[]});}catch(error){onError(error);}
 }
 const actionHeading=make('div',null,'tisya-action-heading');actionHeading.append(make('h2','下一步，往哪里？'));action.append(actionHeading);let actionChoice=null;
 if(data.actions.value?.length){actionChoice=mountActionChoice(document,action,{rows:data.actions.value,onChoose:onChooseAction,getMode:getActionMode,setMode:setActionMode,quill:visualAssets['quill.png'],onError});}else action.append(make('p',data.actions.error?'行动卡界面已就位，本条建议暂未接通。':'这一页暂时没有行动建议。','public-note'));root.append(action);
 // Keep helper frames in their native parent; place only our own action region after them.
 if(frameCSS===null){
  frameCSS=paragraphInteractionCSS+'\n'+waterStyle+'\n'+adaptation+'\n'+proseCSS+'\n'+replyControlsCSS+'\n'+WATER_CONTROL_CSS;
  applyReaderStyle(shadow,frameCSS);
 }
 let actionHost=null,actionShadow=null,actionCSS=null;
 if(display?.nativeBody||display?.extraPanels?.some(p=>p.nativeHosted)){actionHost=make('div',null,'tisya-message-actions-tail');actionShadow=actionHost.attachShadow({mode:'open'});applyReaderStyle(actionShadow,frameCSS);actionCSS=frameCSS;actionShadow.append(...(display?.nativeBody?[dock,floorExtensions?.region,journey].filter(Boolean):[]),action);const toolbar=[...container.children].find(node=>node.classList.contains('tisya-actions'));container.insertBefore(actionHost,toolbar??null);}
 const motionError=e=>{if(alive){let note=root.querySelector('.motion-error');if(!note){note=make('p',null,'public-note motion-error');note.setAttribute('role','status');task.append(note);}note.textContent='灯火与水中小动物加载失败，请更新后重启。';onError(e);}};
 function sync(){
  if(!alive)return;
  const theme=document.documentElement.dataset.tisyaTheme??'night';
  host.dataset.tisyaTheme=theme;
  if(actionHost)actionHost.dataset.tisyaTheme=theme;
  pin?.sync(getMotion()&&getAppearance('extensions').动画效果);
  renderBody();playFloor();floorExtensions?.refresh();if(actionShadow&&actionCSS!==frameCSS){applyReaderStyle(actionShadow,frameCSS);actionCSS=frameCSS;}const owners=[['title',mast],['task',task],['body',story],['extensions',journey],['next',action],...Array.from([...root.querySelectorAll('.tisya-heart-host'),...(actionHost?action.querySelectorAll('.tisya-heart-host'):[])],n=>['heart',n]),...Array.from([...root.querySelectorAll('.tisya-audit-ledger'),...(actionHost?action.querySelectorAll('.tisya-audit-ledger'):[])],n=>['records',n])];for(const [owner,n]of owners){const cfg=getAppearance(owner);n.dataset.component=owner;n.dataset.motion=String(cfg.动画效果);n.dataset.decoration=cfg.装饰程度;}rack.setMotion('journey',getAppearance('extensions').动画效果);const config=getDisplay();journeyView.refresh(config);rack.setExpanded('journey',Object.hasOwn(manualFolds,'journey')?manualFolds.journey:config.旅程球默认状态==='展开');actionChoice?.refresh();const paused=!visible||!getMotion()||document.hidden;host.dataset.paused=String(paused);if(actionHost)actionHost.dataset.paused=String(paused);rack.pause(paused);if(visible&&!createdMotion){createdMotion=true;try{motion=createWaterMotion({root,lampCanvas:flame,assets:visualAssets,manifest:Object.fromEntries(['flame','jelly','tadpole'].map(k=>[k,motionManifest[k]])),onError:motionError});motion.pause(paused);for(const a of actors){const actor=motion.attach(a.node,a.kind);a.node.onclick=()=>actor.poke();}motion.ready.catch(()=>{});}catch(e){motionError(e);}}motion?.pause(paused);motion?.refresh();}
 function refreshMotion(){if(!alive)return;const paused=!visible||!getMotion()||document.hidden,bodyPaused=paused||getAppearance('body').动画效果===false;if(bodyPaused)releasePortraits();host.dataset.paused=String(paused);if(actionHost)actionHost.dataset.paused=String(paused);rack.pause(paused);motion?.pause(paused);storyView?.setVisible(!bodyPaused);}
 const win=document.defaultView;if(win.IntersectionObserver){observer=new win.IntersectionObserver(entries=>{const next=entries.some(e=>e.isIntersecting);if(next!==visible){visible=next;sync();}},{root:document.querySelector('#chat'),rootMargin:'80px'});observer.observe(host);}else{visible=true;sync();}
 if(!observer&&!host.isConnected)queueMicrotask(playFloor);
 const visibility=()=>sync();document.addEventListener('visibilitychange',visibility);sync();return {host,data,setCover,extraTags:floorExtensions?.tags,
  openMail:journeyView.openMail&& (async page=>{
   if(!await journeyView.openMail(page))return false;
   manualFolds.journey=true;rack.setExpanded('journey',true,{animate:true});
   journey.scrollIntoView?.({block:'nearest'});return true;
  }),refresh:sync,refreshMotion,capture(){return {extensionFields:floorExtensions?.capture(),bodyDocuments:bodyView?.capture(),bodyFolds:[...body.querySelectorAll('details')].map(n=>n.open),folds:{...manualFolds},journey:journeyView.capture(),taskRound:taskRound?.capture(),nextRound:nextRound?.capture()};},restore(state){if(!state)return;floorExtensions?.restore(state.extensionFields);bodyView?.restore(state.bodyDocuments);body.querySelectorAll('details').forEach((n,i)=>{if(typeof state.bodyFolds?.[i]==='boolean')n.open=state.bodyFolds[i];});for(const [k,v]of Object.entries(state.folds??{}))if(k==='journey'&&typeof v==='boolean')manualFolds[k]=v;taskRound?.restore(state.taskRound);nextRound?.restore(state.nextRound);journeyView.restore(state.journey);sync();},dispose(){if(!alive)return;alive=false;releasePresentation(presentationOptions);bodyView?.dispose();storyView?.dispose();releasePortraits();observer?.disconnect();document.removeEventListener('visibilitychange',visibility);motion?.dispose();pin?.dispose();floorExtensions?.dispose();rack?.dispose();journeyView.dispose();taskRound?.dispose();nextRound?.dispose();actionChoice?.dispose();actionHost?.remove();host.remove();}};
}
export function mountMessageAppearance(document,{getMessage,getChatId=()=>null,getPhoneContext=()=>document.defaultView?.Tisya?.phone?.contextKey?.(),getPresentation=message=>document.defaultView?.Tisya?.presentation?.forMessage?.(message),getCover=()=>null,getMessageCount=()=>null,getInitialRenderCount=()=>10,getMountMargin=()=>800,getScope=()=>null,getPending=()=>false,getStreamingSource=(node,msg)=>msg.mes,onStreamProgress=null,onHistoryReady=()=>{},preferNative=null,formatBody,formatNativeBody,formatPreparedBody,getNativeDisplay,getRenderKey=()=>null,getCacheKey=()=>null,getStateKey=getCacheKey,prepareMessage=null,onChooseAction,getActionMode,setActionMode,getMotion=()=>true,getDisplay=()=>DISPLAY_DEFAULTS,getAppearance=owner=>appearanceValues({},owner),getPlayerName=()=>null,saveDisplayPreference,onError=()=>{},getJourneyStatus=null,getJourneyContext=null,getJourneyVersion,getExtraPlacement,openAudience,openHeart,mountMail,phonePin,packagePanels,effectRuntime=null}){
 const userFrameStyle=document.createElement('style');userFrameStyle.dataset.tisyaUserFrame='true';userFrameStyle.textContent=readingFrameStyle('#chat .mes[is_user=true]:not(.editing):not(:has(.edit_textarea)) .mes_text:not(.tisya-source-concealed)',{important:true});document.head.append(userFrameStyle);
 const views=new Map(),streamViews=new Map(),nativePresentations=new Map(),states=new WeakMap(),prepared=new WeakMap(),deferred=new Set();let near=new Set(),alive=true,scope=getScope(),historyDemand=true,nativeArchiveStyle=null;
 let deferredRefresh=0,deferredRefreshTimer=null,deferredRefreshResolve=null;
 function cancelDeferredRefresh(){deferredRefresh++;if(deferredRefreshTimer!==null)win.clearTimeout(deferredRefreshTimer);deferredRefreshTimer=null;const resolve=deferredRefreshResolve;deferredRefreshResolve=null;resolve?.(false);}
 const chat=document.querySelector('#chat'),win=document.defaultView;
 // The mount margin is a user display preference （楼层挂载范围， 200–4000px).
 // The release margin always trails at 3× so slow scrolling never churns.
 const mountMargin=()=>{const v=Number(getMountMargin());return Number.isSafeInteger(v)&&v>=200&&v<=4000?v:800;};
 let viewport=null,viewportMargin=0;
 function createViewport(){viewport?.disconnect();viewport=null;near=new Set();if(!win.IntersectionObserver)return;viewportMargin=mountMargin();viewport=new win.IntersectionObserver(entries=>{for(const entry of entries){if(!entry.target.isConnected)continue;if(entry.isIntersecting){near.add(entry.target);if(deferred.has(entry.target)&&allowed(entry.target)){sync(entry.target);onHistoryReady(entry.target);}}else near.delete(entry.target);}},{root:chat,rootMargin:viewportMargin+'px'});for(const node of deferred)viewport.observe(node);}
 createViewport();
 function outside(node){
  if(!viewport||near.has(node))return false;
  // A host may still be replacing the large native HTML in this task.
  // Observe the live tail once, including the user row. Do not force layout
  // between those writes. The normal visibility callback also mounts tools.
  const total=getMessageCount();
  const id=Number(node.getAttribute('mesid'));
  if(Number.isSafeInteger(total)&&total>0){
   if(id===total-1&&getPending(node))return true;
   // During a host history mount, alternate row insertions and forced layout
   // can stall the main thread. Let the existing observer measure earlier
   // messages in one pass. The newest pair still mounts immediately.
   if(Number.isSafeInteger(id)&&id>=0&&id<total-2)return true;
  }
  const bounds=chat.getBoundingClientRect(),box=node.getBoundingClientRect();return bounds.height>0&&box.height>0&&(box.bottom<bounds.top-mountMargin()||box.top>bounds.bottom+mountMargin());}
 // Mount at 800px, release only far beyond it: the hysteresis keeps slow
 // scrolling from churning mounts while a scrollbar jump still frees every
 // floor left behind. Release restores the native floor and re-defers it, so
 // approaching remounts from the derived cache with its saved folds intact.
 function farOutside(node,bounds,release){const box=node.getBoundingClientRect();return bounds.height>0&&box.height>0&&(box.bottom<bounds.top-release||box.top>bounds.bottom+release);}
 let releaseTimer=null;
 function releaseFarViews(){releaseTimer=null;if(!alive)return;checkScope();if(!viewport||!views.size)return;
  // Measure before restoring any native floor so writes cannot force a
  // fresh full chat layout for every remaining row.
  const bounds=chat.getBoundingClientRect(),release=mountMargin()*3;
  const far=[...views.keys()].filter(node=>node.isConnected&&!editing(node)&&!streamViews.has(node)&&farOutside(node,bounds,release));
  for(const node of far){restore(node);defer(node);if(!node.classList.contains('tisya-history-deferred'))node.classList.add('tisya-history-deferred');}}
 const scheduleRelease=()=>{if(releaseTimer!==null||!alive)return;releaseTimer=win.setTimeout(releaseFarViews,500);};
 chat.addEventListener('scroll',scheduleRelease,{passive:true});
 // classList.add on an existing token still emits an attribute mutation in browsers.
 // Our chat observer watches .mes classes: never write the marker on a no-op sync.
 function defer(node){if(!deferred.has(node)){deferred.add(node);viewport?.observe(node);}if(!node.classList.contains('tisya-presentation-pending'))node.classList.add('tisya-presentation-pending');}
 function checkScope(){const next=getScope();if(next===scope)return;cancelDeferredRefresh();scope=next;historyDemand=true;near=new Set();for(const node of new Set([...views.keys(),...streamViews.keys(),...nativePresentations.keys()]))restore(node);for(const node of deferred){viewport?.unobserve(node);node.classList.remove('tisya-presentation-pending','tisya-history-deferred');}deferred.clear();}
 function allowed(node){checkScope();if(views.has(node))return true;const count=getInitialRenderCount(),total=getMessageCount(),id=Number(node.getAttribute('mesid'));if(!Number.isSafeInteger(count)||count<0)throw Error('首批显示条数无效');if(count===0||!Number.isSafeInteger(total)||!Number.isSafeInteger(id)||id>=Math.max(0,total-count))return true;return historyDemand&&(near.has(node)||(!viewport&&nearby(node)));}
 function nearby(node){const a=chat.getBoundingClientRect(),b=node.getBoundingClientRect(),m=mountMargin();return a.height>0&&b.height>0&&b.bottom>=a.top-m&&b.top<=a.bottom+m;}
 function shouldRender(node){if(!alive||!node?.isConnected)return false;const msg=getMessage(node),native=node.querySelector('.mes_text');if(msg&&native)captureNativePanelSources(native,msg.mes);const visibleStream=streamViews.get(node);if(!allowed(node)||!views.has(node)&&!(visibleStream?.message===msg&&visibleStream?.native===native&&visibleStream?.view.host.isConnected)&&outside(node)){defer(node);if(!node.classList.contains('tisya-history-deferred'))node.classList.add('tisya-history-deferred');return false;}if(node.classList.contains('tisya-history-deferred'))node.classList.remove('tisya-history-deferred');return true;}
 function revealHistory(){checkScope();historyDemand=true;for(const node of [...(viewport?near:deferred)])if(deferred.has(node)&&(near.has(node)||(!viewport&&nearby(node)))){sync(node);onHistoryReady(node);}}
 const demand=e=>{if(e.type==='keydown'&&!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))return;checkScope();const direct=['click','keydown'].includes(e.type),target=e.target.closest?.('.mes');if(target&&direct&&deferred.has(target))near.add(target);if(direct||!historyDemand)revealHistory();else if(!viewport)historyScroll();};
 for(const event of ['wheel','touchmove','click','keydown'])chat.addEventListener(event,demand,{passive:true});
 let historyScrollTimer=null;const historyScroll=()=>{if(viewport||historyScrollTimer!==null)return;historyScrollTimer=win.setTimeout(()=>{historyScrollTimer=null;if(!alive)return;checkScope();if(historyDemand)revealHistory();},16);};chat.addEventListener('scroll',historyScroll,{passive:true});
const editing=n=>n.classList.contains('editing')||!!n.querySelector('.edit_textarea');
 function save(row){let state;try{state=row.view.capture?.();}catch(e){onError(e);return;}if(!state)return;if(row.message){let saved=states.get(row.message);if(!saved){saved=new Map();states.set(row.message,saved);}saved.set(row.stateKey,state);if(saved.size>8)saved.delete(saved.keys().next().value);}try{Promise.resolve(row.save?.(state)).catch(onError);}catch(e){onError(e);}}
 const releasePresentation=value=>{try{Promise.resolve(value?.dispose?.()).catch(onError);}catch(error){onError(error);}};
 function disposeNativePresentation(node){
  const row=nativePresentations.get(node);if(!row)return;nativePresentations.delete(node);row.alive=false;releasePresentation(row.value);
  // Remove only our inline wrappers. Host/card elements, scripts and listeners
  // stay exactly where the native renderer put them.
  for(const {anchor,text} of row.anchors.reverse())if(anchor.isConnected)anchor.replaceWith(document.createTextNode(text));
  if(!nativePresentations.size){nativeArchiveStyle?.remove();nativeArchiveStyle=null;}
 }
 function paintNativeArchiveLinks(row){
  for(const {anchor,text}of row.anchors)if(anchor.isConnected)anchor.replaceWith(document.createTextNode(text));row.anchors=[];
  const {native,value}=row;if(!value?.archiveLinks?.entries.length)return;
  const before=new Set(native.querySelectorAll('[data-tisya-archive-anchor]'));projectArchiveLinks(native,{...value,onError});
  row.anchors=[...native.querySelectorAll('[data-tisya-archive-anchor]')].filter(anchor=>!before.has(anchor)).map(anchor=>({anchor,text:anchor.querySelector('[data-tisya-archive-link]')?.textContent??''}));
  if(row.anchors.length&&!nativeArchiveStyle){nativeArchiveStyle=document.createElement('style');nativeArchiveStyle.dataset.tisyaNativeArchiveLinks='true';nativeArchiveStyle.textContent=ARCHIVE_LINK_CSS;document.head.append(nativeArchiveStyle);}
 }
 function mountNativePresentation(node,msg,native,force=false){
  const raw=msg.mes,contextKey=getPhoneContext(),old=nativePresentations.get(node);
  if(!force&&old?.message===msg&&old.native===native&&old.raw===raw&&old.contextKey===contextKey){if(old.anchors.some(({anchor})=>!anchor.isConnected))paintNativeArchiveLinks(old);return;}
  disposeNativePresentation(node);if(msg.is_user||typeof msg.extra?.tisya_engine?.uid!=='string')return;
  const row={message:msg,native,raw,contextKey,anchors:[],value:null,alive:true};nativePresentations.set(node,row);
  Promise.resolve().then(()=>getPresentation(msg)).then(value=>{
   const current=getPhoneContext(),valid=alive&&row.alive&&nativePresentations.get(node)===row&&getMessage(node)===msg&&msg.mes===raw&&native.isConnected&&(!contextKey||!current||current===contextKey);
   if(!valid){releasePresentation(value);return;}
   row.value=value;paintNativeArchiveLinks(row);
  },error=>{if(alive&&row.alive&&nativePresentations.get(node)===row)onError(error);}).catch(onError);
 }
 function restore(node,{keepNative=false}={}){if(!keepNative)disposeNativePresentation(node);const stream=streamViews.get(node);if(stream){stream.view.dispose();stream.native.classList.remove('tisya-source-concealed');streamViews.delete(node);}const row=views.get(node);if(!row)return;row.stopSaving?.();save(row);row.panels?.dispose();row.view.dispose();row.native.classList.remove('tisya-source-concealed');node.classList.remove('tisya-projected');views.delete(node);}
 function stream(node,msg,native,pending,source=getStreamingSource(node,msg)){
  let row=streamViews.get(node);
  if(row&&(row.message!==msg||row.native!==native||!row.view.host.isConnected)){restore(node);row=null;}
  const data=row&&row.source===source?row.data:readStreamingReply(source);if(!data)return false;
  if(!row){restore(node);const view=mountStreamingMessage(document,{formatBody:text=>formatBody(text,msg,node),getAppearance,styleText:waterStyle+'\n'+adaptation,onError});native.after(view.host);row={view,native,message:msg,baseMes:msg.mes};streamViews.set(node,row);}
  let pinned=false;
  row.source=source;row.data=data;
  row.view.update(source,{pending,data,beforePaint(){pinned=chat.scrollHeight-chat.scrollTop-chat.clientHeight<96;}});
  if(!native.classList.contains('tisya-source-concealed'))native.classList.add('tisya-source-concealed');
  if(pinned&&chat.scrollHeight>chat.clientHeight)chat.scrollTop=chat.scrollHeight;
  if(pending&&onStreamProgress)try{onStreamProgress(node,msg,source.length,data.body?.length??0,data.bodyClosed);}catch{/* Observation cannot interrupt a reply. */}
  return true;
 }
 function persistInteractions(row){let timer=null;const roots=[row.view.host.shadowRoot,...(row.view.host.parentElement?.querySelectorAll('.tisya-message-actions-tail')??[])].map(n=>n.shadowRoot??n).filter(Boolean),events=['click','toggle','scroll','change'];const changed=()=>{win.clearTimeout(timer);timer=win.setTimeout(()=>{timer=null;if(alive)save(row);},180);};for(const root of roots)for(const event of events)root.addEventListener(event,changed,true);row.stopSaving=()=>{win.clearTimeout(timer);for(const root of roots)for(const event of events)root.removeEventListener(event,changed,true);};}

 function sync(node,{pending=getPending(node)}={}){if(!alive||!node?.isConnected)return;checkScope();const msg=getMessage(node),native=node.querySelector('.mes_text');if(!msg||msg.is_system||!native||editing(node)){if(deferred.delete(node)){viewport?.unobserve(node);node.classList.remove('tisya-presentation-pending','tisya-history-deferred');}restore(node);return;}if(!shouldRender(node))return;const previous=views.get(node);if(pending&&!msg.is_user){stream(node,msg,native,true);return;}const stalled=streamViews.get(node);if(stalled&&msg.mes===stalled.baseMes&&stalled.source!==msg.mes){stream(node,msg,native,false,stalled.source);return;}if(deferred.delete(node))node.classList.remove('tisya-presentation-pending','tisya-history-deferred');const role=msg.is_user?'user':'assistant',renderKey=getRenderKey(msg,node),cacheKey=getCacheKey(msg,node),stateKey=getStateKey(msg,node)??msg.mes;if(previous?.source===msg.mes&&previous.role===role&&previous.name===msg.name&&previous.key===renderKey&&previous.cacheKey===cacheKey&&previous.native===native&&previous.view.host.isConnected){previous.view.setCover?.(getCover(msg,node));previous.panels?.refresh();if(!native.classList.contains('tisya-source-concealed'))native.classList.add('tisya-source-concealed');return;}let packet=prepared.get(node);if(prepareMessage&&(!packet||packet.key!==cacheKey||packet.message!==msg||packet.source!==msg.mes)){
   // Keep the same message on screen while its cache is refreshed. The final
   // replacement happens synchronously after preparation; other chats/sources
   // must still lose their old view immediately.
   const keepPrevious=previous?.message===msg&&previous.source===msg.mes&&previous.stateKey===stateKey&&previous.role===role&&previous.name===msg.name&&previous.native===native&&previous.view.host.isConnected;
   const keepStream=stalled?.message===msg&&stalled.native===native&&stalled.source===msg.mes&&stalled.view.host.isConnected;
   if(!keepPrevious&&!keepStream)restore(node);packet={key:cacheKey,message:msg,source:msg.mes,pending:true,result:null};prepared.set(node,packet);
   try{const result=prepareMessage(msg,node);if(result&&typeof result.then==='function'){
    Promise.resolve(result).then(value=>{packet.result=value;},e=>{onError(e);}).finally(()=>{packet.pending=false;if(alive&&node.isConnected&&prepared.get(node)===packet&&getMessage(node)===msg&&msg.mes===packet.source&&getCacheKey(msg,node)===packet.key)sync(node);}).catch(onError);return;
   }packet.result=result;packet.pending=false;}catch(e){packet.pending=false;onError(e);}
  }if(packet?.pending)return;const candidate=packet?.result?.inspection??inspectMessage(msg.mes);if(streamViews.has(node)&&candidate.body?.error&&stream(node,msg,native,false))return;if((msg.is_user||!candidate.fragment)&&preferNative?.(msg,native,candidate)){restore(node,{keepNative:true});if(native.classList.contains('tisya-source-concealed'))native.classList.remove('tisya-source-concealed');if(!native.classList.contains('tisya-native-beauty'))native.classList.add('tisya-native-beauty');mountNativePresentation(node,msg,native);return;}if(native.classList.contains('tisya-native-beauty'))native.classList.remove('tisya-native-beauty');
  let nativeDisplay=null,displaySignature=null,panelError=null;
  if(candidate.structured&&getNativeDisplay)try{nativeDisplay=getNativeDisplay(msg.mes,msg,node);displaySignature=JSON.stringify([nativeDisplay?.body,nativeDisplay?.bodyRuns,nativeDisplay?.extra,nativeDisplay?.extraPanels]);}catch(error){panelError=error;}
  // Host variable notifications can advance the regex revision several times
  // without changing a pixel. Revalidate the complete projection, but keep the
  // mounted body, frames, fold state and animation when its output is identical.
  if(!panelError&&displaySignature!==null&&previous?.displaySignature===displaySignature&&previous.message===msg&&previous.source===msg.mes&&previous.role===role&&previous.name===msg.name&&previous.cacheKey===cacheKey&&previous.stateKey===stateKey&&previous.native===native&&previous.view.host.isConnected){previous.key=renderKey;previous.view.setCover?.(getCover(msg,node));previous.panels?.refresh();return;}
  restore(node);
  // Embedded native interactive content keeps its tisya-host-owned document and listeners.
  if(!preferNative&&!candidate.structured&&native.querySelector('iframe,custom-style,style,script'))return;
  // User text shares body typography, never an AI reply/state/action envelope.
  // Literal protocol examples and native interactive content keep their live nodes.
  if(msg.is_user&&(candidate.fragment||candidate.structured||native.querySelector('iframe,custom-style,style,script,button,input,textarea,select,audio,video,[contenteditable=true]')))return;
  let panels=null;try{if(candidate.structured&&getNativeDisplay&&!panelError){try{panels=preserveNativePanels(document,native,nativeDisplay,{formatBody:text=>(formatPreparedBody??formatBody)(text,msg,node),getAppearance,onError});}catch(error){panelError=error;}}const source=msg.mes,chatId=getChatId(),swipe=msg.swipe_id,block=node.querySelector('.mes_block')??node,options={source,name:msg.name,phoneMessage:msg,phoneContextKey:getPhoneContext(),getPresentation,cover:getCover(msg,node),inspection:candidate,onNativePresentation:value=>panels?.setPresentation?.(value),formatPreparedBody:formatPreparedBody?text=>formatPreparedBody(text,msg,node):undefined,getNativeDisplay:candidate.structured&&getNativeDisplay?()=>{if(panelError)throw panelError;return panels?.display??getNativeDisplay(source,msg,node);}:undefined,formatBody:text=>formatBody(text,msg,node),formatNativeBody:formatNativeBody?text=>formatNativeBody(text,msg,node):undefined,onChooseAction:(text,mode)=>{
     if(getChatId()!==chatId||getMessage(node)!==msg||msg.swipe_id!==swipe||msg.mes!==source)throw Error('会话或消息已变化，请重新选择行动');
     return onChooseAction(node,source,text,mode);
    },getActionMode,setActionMode,getMotion,getDisplay,getAppearance,getPlayerName,saveDisplayPreference,onError,getJourneyStatus,getJourneyContext,getJourneyVersion,getExtraPlacement,
    openAudience:openAudience?(kind=>{if(getMessage(node)===msg&&msg.mes===source&&node.isConnected)return openAudience(msg,kind);}):null,
    openHeart,mountMail,phonePin:phonePin?{...phonePin,isLatest:()=>getChatId()===chatId&&phonePin.latest(node)&&getMessage(node)===msg}:null,packagePanels,effectRuntime},view=msg.is_user?mountUserProse(document,block,options):mountMessageVisual(document,block,options);view.restore?.(states.get(msg)?.get(stateKey)??packet?.result?.viewState);native.after(view.host);native.classList.add('tisya-source-concealed');node.classList.add('tisya-projected');const row={view,panels,native,source:msg.mes,role,name:msg.name,key:renderKey,cacheKey,stateKey,displaySignature,message:msg,save:packet?.result?.save};views.set(node,row);viewport?.unobserve?.(node);near.delete(node);if(row.save)persistInteractions(row);}catch(e){panels?.dispose();native.classList.remove('tisya-source-concealed');node.querySelectorAll('.tisya-message-visual').forEach(n=>n.remove());onError(e);}
 }
 const pendingNodes=new Set();let syncTimer=null;
 const schedule=node=>{if(!node)return;const msg=getMessage(node),native=node.querySelector('.mes_text');if(msg&&native)captureNativePanelSources(native,msg.mes);pendingNodes.add(node);if(syncTimer===null)syncTimer=win.setTimeout(()=>{syncTimer=null;const batch=[...pendingNodes];pendingNodes.clear();if(alive)for(const n of batch)sync(n);},0);};
 const observer=new document.defaultView.MutationObserver(records=>{for(const n of new Set([...views.keys(),...streamViews.keys(),...nativePresentations.keys()]))if(!n.isConnected)restore(n);for(const n of near)if(!n.isConnected)near.delete(n);for(const n of deferred)if(!n.isConnected){deferred.delete(n);viewport?.unobserve(n);n.classList.remove('tisya-presentation-pending','tisya-history-deferred');}const nodes=new Set();for(const r of records){if(r.type==='attributes'&&r.target.matches?.('.mes'))nodes.add(r.target);if(r.type==='characterData')nodes.add(r.target.parentElement?.closest('.mes'));if(r.type==='childList'&&(r.target.closest?.('.mes_text')||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&n.matches?.('.mes_text,.TH-render'))))nodes.add(r.target.closest('.mes'));if(r.type==='childList'&&[...r.addedNodes].some(n=>n.nodeType===1&&n.matches?.('.edit_textarea')))nodes.add(r.target.closest?.('.mes'));}for(const n of nodes)schedule(n);});observer.observe(document.querySelector('#chat'),{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']});
 const flushViews=()=>{for(const row of views.values())save(row);};const visibilityFlush=()=>{if(document.hidden)flushViews();};document.addEventListener('visibilitychange',visibilityFlush);win.addEventListener('pagehide',flushViews);
 // Variable-driven reprojection is time-sliced per mounted message. A newer
 // refresh, scope change or disposal supersedes the remaining queued rows.
 function refreshDeferred(){
  checkScope();cancelDeferredRefresh();const ticket=deferredRefresh,nodes=[...views.keys()];
  return new Promise((resolve,reject)=>{deferredRefreshResolve=resolve;
   const step=()=>{deferredRefreshTimer=null;if(!alive||ticket!==deferredRefresh){resolve(false);return;}
    try{const node=nodes.shift();if(!node){deferredRefreshResolve=null;resolve(true);return;}if(node.isConnected){const row=views.get(node);if(row){sync(node);if(views.get(node)===row)row.view.refresh();}}if(!alive||ticket!==deferredRefresh){resolve(false);return;}deferredRefreshTimer=win.setTimeout(step,0);}catch(error){deferredRefreshResolve=null;reject(error);}
   };deferredRefreshTimer=win.setTimeout(step,0);
  });
 }
 return {sync,restore,shouldRender,revealHistory,
  extraTags:()=>[...new Set([...views.values()].flatMap(row=>row.view.extraTags??[]))],
  openMail(page){
   const last=[...views].filter(([node,row])=>node.isConnected&&row.view.openMail)
    .sort(([a],[b])=>Number(b.getAttribute('mesid'))-Number(a.getAttribute('mesid')))[0];
   return last?.[1].view.openMail(page)??false;
  },refreshMotion(){for(const row of views.values())row.view.refreshMotion?.();},nativeStatus(node){const panels=views.get(node)?.panels;return panels?{body:panels.bodyStatus?.(),extra:panels.status?.()}:null;},flush:flushViews,refresh(){cancelDeferredRefresh();if(mountMargin()!==viewportMargin)createViewport();for(const [node,row]of [...views]){sync(node);if(views.get(node)===row)row.view.refresh();}for(const [node,row]of [...nativePresentations])if(node.isConnected)mountNativePresentation(node,row.message,row.native,true);},refreshDeferred,dispose(){alive=false;cancelDeferredRefresh();userFrameStyle.remove();win.clearTimeout(historyScrollTimer);win.clearTimeout(releaseTimer);releaseTimer=null;chat.removeEventListener('scroll',historyScroll);chat.removeEventListener('scroll',scheduleRelease);for(const event of ['wheel','touchmove','click','keydown'])chat.removeEventListener(event,demand);document.removeEventListener('visibilitychange',visibilityFlush);win.clearTimeout(syncTimer);pendingNodes.clear();win.removeEventListener('pagehide',flushViews);observer.disconnect();viewport?.disconnect();near.clear();for(const n of deferred)n.classList.remove('tisya-presentation-pending','tisya-history-deferred');deferred.clear();for(const n of new Set([...views.keys(),...streamViews.keys(),...nativePresentations.keys()]))restore(n);document.querySelectorAll('.tisya-native-beauty').forEach(n=>n.classList.remove('tisya-native-beauty'));},size:()=>views.size,report:()=>({mounted:views.size,nativePresentations:nativePresentations.size,deferred:deferred.size,historyDemand})};
}
function mountUserProse(document,container,{source,formatBody,onError,getAppearance=owner=>appearanceValues({},owner)}){
 const host=document.createElement('div');host.className='tisya-message-visual';host.dataset.prosePreview='user';
 const shadow=host.attachShadow({mode:'open'}),style=document.createElement('style'),body=document.createElement('article');
 body.className='story';let stamp=null;function refresh(){const options=getAppearance('body'),key=JSON.stringify(options);if(stamp===key)return;style.textContent=paragraphInteractionCSS+'\n'+adaptation+'\n'+proseStyles(options)+'\n'+readingFrameStyle('.story');
 try{body.innerHTML=formatProse(document,source,formatBody,options);}catch(error){const note=document.createElement('p');note.className='loading-note';note.setAttribute('role','status');note.textContent='正文排版暂不可用。'+readerErrorText(readerErrorCode(error));body.append(note);onError(error);}
 stamp=key;}refresh();shadow.append(style,body);container.append(host);return {host,refresh,dispose(){host.remove();}};
}
export function mountChatEffects(document,{getMotion=()=>true,getDisplay=()=>DISPLAY_DEFAULTS,onError=()=>{}}={}){
 const win=document.defaultView,sheld=document.querySelector('#sheld'),chat=document.querySelector('#chat');
 if(document.querySelector('#tisya-chat-effects'))throw Error('聊天背景已挂载');
 const host=document.createElement('div');host.id='tisya-chat-effects';host.setAttribute('aria-hidden','true');sheld.prepend(host);
 let effect=null,alive=true;
 const sound=createTouchAudio(document,{onError});
 const covered=()=>sheld.classList.contains('tisya-page-open')||document.body.querySelector('#tisya-shell.tisya-page-open')!==null;
 // Extend the same scene through the composer gutter. The chat viewport can
 // stop above send_form; limiting the canvas to it exposes the dark host base.
 const resize=()=>{if(!alive)return;const s=sheld.getBoundingClientRect(),c=chat.getBoundingClientRect(),top=c.top-s.top;Object.assign(host.style,{left:c.left-s.left+'px',top:top+'px',width:c.width+'px',height:Math.max(c.height,s.height-top)+'px'});effect?.resize();};resize();
 try{effect=mountAtmosphere(document,host,{playing:getMotion()&&!covered(),effects:getDisplay(),onError});}catch(e){onError(e);}
 const touch=mountReadingTouch(document,chat,{getDisplay,getMotion,blocked:covered,onError,
  onTap(display){if(display.点触音效)void sound.play(display.音效类型??'drop',(display.音效音量??55)/100);}
 });
 const observer=win.ResizeObserver?new win.ResizeObserver(resize):null;observer?.observe(chat);observer?.observe(sheld);win.addEventListener('resize',resize);
 const paletteStyle=document.documentElement.style,priorPalette=Object.fromEntries(Object.keys(readingPalette()).map(k=>[k,paletteStyle.getPropertyValue(k)]));
 const refresh=()=>{const display=getDisplay();setReadingPalette(paletteStyle,display);effect?.setEffects(display);effect?.setPlaying(getMotion()&&!covered());sound.setEnabled(display.点触音效&&!covered());if(covered()||!getMotion())touch.stop();};refresh();
 return {refresh,hold:value=>effect?.hold(value),report:()=>{
  const state=touch.report();
  return {...effect?.report(),tapBursts:state.bursts,trails:state.trails,touchErrors:state.errors};
 },dispose(){if(!alive)return;alive=false;for(const [k,v]of Object.entries(priorPalette))v?paletteStyle.setProperty(k,v):paletteStyle.removeProperty(k);effect?.dispose();sound.dispose();observer?.disconnect();win.removeEventListener('resize',resize);touch.dispose();host.remove();}};
}

import {extraLocation,isExtraKey} from './engine/worldline-config.mjs';
import {mountPublicForum,publicForum} from './forum-interactions.js';
import {registerTapFrame} from './control-tap-feedback.js';
import {journeyMailFields} from './journey-mail/fields.mjs';
import {mountTheater,theaterText} from './theater-view.js';
import {mountIsolatedCard} from './card-runtime.js';
import {runReplyDisplay as runDisplay} from './reply-protocol.js';
import {observeDisplaySize,CARD_MOTION_CSS} from './visual-core.js';
import {formatProse,proseStyles} from './prose.js';

// Original full-envelope partition and reader ACL; no regex rerun on individual
// pages, no raw-message fallback and no state write while displaying history.
function displayFields(panels){
 // Consume a standalone protocol line only. Keep examples in posts, authored
 // HTML and regex-owned output untouched. Placement remains a user setting.
 return journeyMailFields(panels).filter(row=>row.tag||row.nativeHosted||row.ruleName||
  !/^\s*@POSITION:(?:top|after-body|tail)\s*$/u.test(row.html));
}
export function readWorldExtra(source){return displayFields(runDisplay({source,groups:[]}).extraPanels);}
export const publicReportNames=Object.freeze({news:'新闻',notice:'公告',rumor:'风闻',messages:'留言',settlement:'结算'});
export function publicLines(template){
 const room=template.content.firstElementChild;
 if(template.content.childElementCount!==1||room?.localName!=='danmaku')return [];
 return Array.from(room.children).filter(n=>n.localName==='line'&&!n.children.length&&n.textContent.trim()).map(n=>({
  at:/^P[1-9]\d*$/u.test(n.getAttribute('at'))?n.getAttribute('at'):'',
  name:(n.getAttribute('author')||'观众').slice(0,50),text:n.textContent.trim()
 }));
}
function roomView(make,panel,room,lines){
 const box=make('section',undefined,'tisya-room-log');
 box.style.cssText='padding:14px;border-radius:14px;background:#101930;color:#f6f4ee;overflow-wrap:anywhere';
 box.append(make('strong',(room.getAttribute('name')||'直播间')+' · '+lines.length+' 条弹幕'));
 for(const line of lines){
  const row=make('p'),who=make('span',[line.at,line.name].filter(Boolean).join('  '));
  row.style.cssText='margin:0;padding:10px 0;border-bottom:1px solid #9ea9eb30;font:inherit;line-height:1.55';
  who.style.cssText='font-size:.85em;color:#a5d9ef;margin-right:9px';
  row.append(who,line.text);box.append(row);
 }
 panel.append(box);
}
export function chapterForum(document,row){
 if(!document||row.tag?.toLowerCase()!=='forum'||row.ruleName||row.nativeHosted)return null;
 const template=document.createElement('template');template.innerHTML=row.html;
 return publicForum(template,row);
}

// Both the live floor and the chapter index use this public partition.
// Native helper panels retain their original host. Unknown public tags get
// a placement and a chapter category without registering another renderer.
export function publicExtensionFields(source,display,document=globalThis.document){
 const rows=display?.extraPanels?displayFields(display.extraPanels):readWorldExtra(source);
 return rows.flatMap(row=>{
  if(/^handset$/i.test(row.tag)||row.nativeHosted||row.tag==='theater'&&!row.ruleName&&document&&!theaterText(document,row))return [];
  const type=isExtraKey(row.tag)?(/^phone$/i.test(row.tag)?'phone':row.tag):'其他扩展';
  return [{type,row}];
 });
}
const fail=code=>{throw Error(code);};
const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
// Port of r243 tisya-card-display.cjs splitDisplayDocuments. Fences own whole documents.
export function splitExtraDocuments(html){
 const lines=html.match(/[^\n]*\n|[^\n]+$/g)||[],parts=[];let plain='',fence=null,body='';
 const flush=()=>{if(plain.trim())parts.push(plain);plain='';};
 for(const line of lines){const start=/^ {0,3}(`{3,}|~{3,})([^\r\n]*)\r?\n?$/.exec(line);
  if(!fence){if(!start){plain+=line;continue;}fence={mark:start[1][0],length:start[1].length,info:start[2].trim().toLowerCase()};body='';continue;}
  if(start&&start[1][0]===fence.mark&&start[1].length>=fence.length&&!start[2].trim()){
   if(['html','htm'].includes(fence.info)||(!fence.info&&/^\s*(?:<!doctype\s+html\b|<html\b)/i.test(body))){flush();parts.push(body);}
   else plain+='<pre><code>'+escape(body)+'</code></pre>';fence=null;body='';
  }else body+=line;
 }
 if(fence)fail('TISYA_EXTRA_FENCE_INCOMPLETE');flush();if(parts.length>32)fail('TISYA_EXTRA_DOCUMENT_LIMIT');return parts;
}
function inspect(document,html){
 const template=document.createElement('template');template.innerHTML=html;
 if(/<%/.test(html)||template.content.querySelector('script[src],iframe,object,embed,form,meta[http-equiv],base')||[...template.content.querySelectorAll('script')].some(n=>/\b(?:parent|top|TavernHelper|SillyTavern|tavo)\s*[.[]/.test(n.textContent)))fail('TISYA_EXTRA_RUNTIME_REQUIRED');
 for(const node of template.content.querySelectorAll('*'))for(const attr of node.attributes)if(/^(?:href|src|xlink:href)$/i.test(attr.name)&&/^\s*(?:javascript|vbscript):/i.test(attr.value))fail('TISYA_EXTRA_RUNTIME_REQUIRED');
 return template;
}
export function mountDisplayDocument(document,container,html,label,{formatBody,onError}){
 const template=inspect(document,html);
 // A card may guard an unavailable host sender with typeof and silently do
 // nothing. Keep its display usable, but make that known limitation visible.
 if([...template.content.querySelectorAll('script')].some(n=>/\btriggerSlash\s*\(/.test(n.textContent))){const note=document.createElement('p');note.className='public-note tisya-card-capability-note';note.textContent='卡片可浏览，发送与直播控制按钮暂不可用。';container.append(note);}
 const interactive=!!template.content.querySelector('script,button,input,select,textarea,audio,video,link')||[...template.content.querySelectorAll('*')].some(n=>[...n.attributes].some(a=>/^on/i.test(a.name)));
 if(interactive){const box=document.createElement('div');container.append(box);const view=mountIsolatedCard({container:box,html,label,onError});view.ready.catch(onError);let paused=null;return {source:html,capture:()=>view.captureState().details,restore:folds=>view.restoreState({details:folds}),refresh(value){if(paused!==value){paused=value;view.setPaused(value);}},dispose(){view.dispose();box.remove();}};}
 const authored=/^\s*(?:<!doctype[^>]*>\s*)?<html\b/i.test(html)||!!template.content.querySelector('style,div,section,article,table,details,html');
 // Plain public marks use the shared prose presentation. Authored documents
 // retain their original markup and styles, without a second regex pass.
 const marked=!authored&&html.includes('〔');
 if(!authored)html=marked?formatProse(document,html,formatBody):formatBody(html);
 inspect(document,html);
 const frame=document.createElement('iframe');frame.title=label;frame.dataset.tisyaExtraDocument='';frame.sandbox='allow-same-origin';frame.referrerPolicy='no-referrer';
 frame.style.cssText='display:block;width:100%;max-width:100%;height:1px;border:0;background:transparent';
 let alive=true,sizing=null,paused=false,ready=false,pending=null;const added=[];
 const resourceError=()=>{if(alive)onError(Error('TISYA_EXTRA_RESOURCE_FAILED'));};
 function syncFonts(){const doc=frame.contentDocument;if(!doc?.fonts)return;for(const face of document.fonts??[])if(face.family.replace(/["']/g,'')==='TisyaReading'&&face.status==='loaded'&&!added.includes(face)){doc.fonts.add(face);added.push(face);}}
 const folds=()=>[...(frame.contentDocument?.querySelectorAll('details')??[])];
 function restore(state){if(!Array.isArray(state)||state.some(x=>typeof x!=='boolean'))return;pending=[...state];if(ready){folds().forEach((n,i)=>{if(i<pending.length)n.open=pending[i];});pending=null;}}
 const timer=setTimeout(()=>{if(alive&&!ready)onError(Error('TISYA_EXTRA_LOAD_TIMEOUT'));},15000);
 frame.onload=()=>{if(!alive||ready)return;try{
  const doc=frame.contentDocument;if(!doc?.body)fail('TISYA_EXTRA_DOCUMENT_UNAVAILABLE');
  syncFonts();doc.addEventListener('error',resourceError,true);for(const img of doc.images)if(img.complete&&!img.naturalWidth)resourceError();
  doc.documentElement.toggleAttribute('data-tisya-card-paused',paused);
  sizing=observeDisplaySize(doc,h=>{if(alive)frame.style.height=h+'px';},onError);ready=true;if(pending)restore(pending);clearTimeout(timer);
 }catch(error){clearTimeout(timer);onError(error);}};
 const night=document.documentElement.dataset.tisyaTheme!=='day',scheme=night?'dark':'light',ink=night?'#dce5d4':'#23372f';
 const head='<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'none\'; style-src \'unsafe-inline\'; img-src https: data: blob:; font-src \'none\'; frame-src \'none\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><style>html{color-scheme:'+scheme+';background:transparent}body{margin:0;display:flow-root;font:16px/1.8 var(--tisya-global-font,TisyaReading),TisyaReading,serif;color:'+ink+';overflow-wrap:anywhere;background:transparent}img,video,svg{max-width:100%;height:auto}pre{white-space:pre-wrap}'+CARD_MOTION_CSS+(marked?proseStyles():'')+'</style>';
 const h=/^\s*(?:<!doctype[^>]*>\s*)?<html\b[^>]*>\s*(?:<head\b[^>]*>)?/i.exec(html);
 frame.srcdoc=h?html.slice(0,h[0].length)+(/<head\b/i.test(h[0])?head:'<head>'+head+'</head>')+html.slice(h[0].length):'<!doctype html><html><head>'+head+'</head><body>'+html+'</body></html>';
 container.append(frame);
 return {source:html,capture:()=>pending??folds().map(n=>n.open),restore,refresh(value){const changed=paused!==value;paused=value;if(ready)syncFonts();frame.contentDocument?.documentElement?.toggleAttribute('data-tisya-card-paused',paused);if(changed&&!paused)sizing?.refresh();},dispose(){alive=false;clearTimeout(timer);sizing?.dispose();frame.contentDocument?.removeEventListener('error',resourceError,true);for(const face of added)frame.contentDocument?.fonts?.delete(face);frame.onload=null;frame.remove();}};
}
export function mountWorldExtra(document,container,{historical=false,forumTopic,positions,source,structured,formatBody,display=null,displayError=null,lazy=false,phoneContextKey=document.defaultView?.Tisya?.phone?.contextKey?.(),onError=()=>{}}){
 const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 let alive=true,children=[],active=null,paused=false,shown=!lazy,savedDocuments=[];const pages=[],nav=make('nav',undefined,'tisya-extra-tabs');nav.setAttribute('aria-label','世界扩展页面');
 container.replaceChildren();
 let rows;try{rows=structured?displayFields(display?.extraPanels??readWorldExtra(source)).filter(row=>(!positions||!row.tag||extraLocation(positions,row.tag))&&(row.tag!=='theater'||row.ruleName||theaterText(document,row))):[];}catch(error){container.append(make('p','本条扩展未通过结构或公开权限校验，原消息仍保留。','public-note'));onError(error);return {hasContent:true,refresh(){},capture(){},restore(){},dispose(){alive=false;container.replaceChildren();}};}
 const native=rows.some(row=>row.ruleName);
 container.dataset.presentation=native?'native':'pages';
 if(displayError)container.append(make('p','角色卡正则暂未能完成显示，原始扩展内容保留。','public-note round-empty'));
 if(!rows.length)container.append(make('p','本条没有可展示的世界扩展。','public-note'));
 else if(!native&&rows.length>1)container.append(nav);
 function select(id){if(!alive)return;active=id;for(const row of pages){row.panel.hidden=!native&&row.id!==id;row.button.setAttribute('aria-pressed',String(row.id===id));}if(shown)pages.filter(p=>native||p.id===active).forEach(p=>p.mount());for(const child of children)child.refresh(paused||!shown||(!native&&child.page!==active));}
 for(const [index,row]of rows.entries()){
  const panel=make('section',undefined,'tisya-extra-page'),button=make('button');button.type='button';panel.dataset.sourceTag=row.tag??'';
  const tag=String(row.tag??'').toLowerCase(),phone=tag==='phone';const template=document.createElement('template');if(!phone)template.innerHTML=row.html;
  // The live original card remains in its helper-owned native root. The world
  // toggle expands that root directly; no second placeholder or runtime.
  if(row.nativeHosted)continue;
  const title=phone?'手机':tag==='theater'?'小剧场':(row.label||template.content.querySelector('h1,h2,h3,title')?.textContent||row.ruleName||row.tag||'扩展 '+(index+1)).slice(0,100);button.textContent=title;button.onclick=()=>select(row.id);nav.append(button);container.append(panel);const page={id:row.id,panel,button,mounted:false};pages.push(page);
  if(!historical&&tag==='letter'&&!row.ruleName&&document.defaultView?.Tisya?.mail?.open){
   const open=make('button','打开旅途信箱','tisya-journey-mail-open');open.type='button';
   open.onclick=()=>Promise.resolve(document.defaultView.Tisya.mail.open()).catch(onError);panel.append(open);
   if(row.mail){panel.prepend(make('p',row.mail.text));page.mount=()=>{};continue;}
  }
  if(row.mail){const text=make('p',row.mail.text);panel.append(text);page.mount=()=>{};continue;}
  if(tag==='danmaku'&&!row.ruleName){
   const lines=publicLines(template);
   if(lines.length){
    page.mount=()=>{if(!alive||page.mounted)return;page.mounted=true;roomView(make,panel,template.content.firstElementChild,lines)};
    if(!lazy)page.mount();continue;
   }
  }
  if(Object.hasOwn(publicReportNames,tag)&&!row.ruleName&&template.content.childElementCount===1&&
   template.content.firstElementChild.localName===tag&&!template.content.firstElementChild.children.length){
   const note=make('article',undefined,'tisya-public-report');
   note.style.cssText='padding:12px 16px;border-inline-start:3px solid #c8b789;background:#8e9dd411;white-space:pre-wrap;overflow-wrap:anywhere';
   note.append(make('strong',publicReportNames[tag]),make('p',template.content.firstElementChild.textContent.trim()));
   panel.append(note);page.mount=()=>{};continue;
  }
  if(tag==='forum'&&!row.ruleName&&template.content.firstElementChild?.localName==='forum'&&template.content.childElementCount===1&&template.content.querySelector('forum > post')){
   page.mount=()=>{
    if(page.mounted||!alive)return;page.mounted=true;
    const child=mountPublicForum(document,panel,row,publicForum(template,row),forumTopic);
    children.push({...child,page:row.id});
    const saved=savedDocuments.find(d=>d.page===row.id&&d.source===child.source);
    if(saved)child.restore(saved.folds);
   };
   if(!lazy)page.mount();continue;
  }
  if(tag==='theater'&&!row.ruleName){
   page.mount=()=>{if(page.mounted||!alive)return;page.mounted=true;const child=mountTheater(document,panel,row);if(!child)return;children.push({...child,page:row.id});const saved=savedDocuments.find(d=>d.page===row.id&&d.source===child.source);if(saved)child.restore(saved.folds);};
   if(!lazy)page.mount();continue;
  }
  if(phone&&historical){panel.append(make('p','请从章节读取当时的手机记录。'));page.mount=()=>{};continue;}
  if(phone){
   page.mount=()=>{if(page.mounted||!alive)return;page.mounted=true;const frame=make('iframe'),url=new URL('./phone.html',import.meta.url),chat=phoneContextKey;if(!chat)throw Error('手机扩展尚未取得聊天归属');url.searchParams.set('chat',chat);registerTapFrame(frame);frame.src=url.href;frame.title='手机 · 当前状态';frame.loading='lazy';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');frame.style.cssText='display:block;width:100%;height:680px;max-height:85dvh;min-height:420px;border:0;border-radius:16px;background:#f4f5f1';panel.append(frame);children.push({page:row.id,source:'tisya-phone-live-v1',capture:()=>[],restore(){},refresh(){},dispose(){frame.remove();}});};if(!lazy)page.mount();continue;
  }
  const unformatted=native&&!row.ruleName&&!template.content.querySelector('style,script,div,section,article,table,details,h1,h2,h3');
  if(unformatted){const raw=make('details',undefined,'tisya-native-unformatted');raw.append(make('summary',title+' · 原始内容'),make('pre',row.html));panel.append(raw);page.mount=()=>{};page.raw=raw;continue;}
  const failed=error=>{if(!alive)return;let note=panel.querySelector('.tisya-extra-error');if(!note){note=make('p',undefined,'public-note tisya-extra-error');note.setAttribute('role','status');panel.append(note);const raw=make('details'),summary=make('summary','查看原始扩展文本'),pre=make('pre',row.html);raw.append(summary,pre);panel.append(raw);}note.textContent=error.message==='TISYA_EXTRA_RUNTIME_REQUIRED'?'这一页需要卡片脚本或交互运行时，尚未接入；原始内容保留。':error.message==='TISYA_EXTRA_RESOURCE_FAILED'?'这一页有图片未能加载，已显示的内容和原始文本均保留。':'这一页暂时无法显示，原始内容保留。';onError(error);};
  page.mount=()=>{if(page.mounted||!alive)return;page.mounted=true;try{for(const html of splitExtraDocuments(row.html)){const child={...mountDisplayDocument(document,panel,html,title,{formatBody,onError:failed}),page:row.id};children.push(child);const saved=savedDocuments.find(d=>d.page===child.page&&d.source===child.source);if(saved)child.restore(saved.folds);}}catch(error){failed(error);}};if(!lazy)page.mount();
 }
 if(pages.length)select(pages[0].id);nav.hidden=pages.length<2;
 return {hasContent:rows.length>0,presentation:native?'native':'pages',capture:()=>({active,raw:pages.filter(p=>p.raw).map(p=>({id:p.id,open:p.raw.open})),documents:[...savedDocuments.filter(d=>!children.some(c=>c.page===d.page&&c.source===d.source)),...children.map(c=>({page:c.page,source:c.source,folds:c.capture()}))]}),restore(state){if(!state)return;savedDocuments=state.documents??[];if(pages.some(p=>p.id===state.active))select(state.active);for(const page of pages)if(page.raw)page.raw.open=state.raw?.some(p=>p.id===page.id&&p.open)??false;for(const child of children){const saved=state.documents?.find(d=>d.page===child.page&&d.source===child.source);if(saved)child.restore(saved.folds);}},refresh(value,show=true){paused=value;shown=show;if(!alive)return;if(shown)pages.filter(p=>native||p.id===active).forEach(p=>p.mount());for(const child of children)child.refresh(paused||!shown||(!native&&child.page!==active));},dispose(){alive=false;children.forEach(c=>c.dispose());pages.forEach(p=>p.button.onclick=null);container.replaceChildren();}};
}
export const extraCSS='.tisya-native-card-stack,.tisya-native-card-content{display:block;min-width:0;width:100%;margin:0;padding:0;border:0;background:none;box-shadow:none}.tisya-native-card-content>.tisya-extra-page{margin:0;padding:0;max-width:100%}.tisya-native-unformatted{font:13px/1.6 var(--tisya-global-font,TisyaReading),TisyaReading,serif;color:#adc5b6;margin:8px 0}.tisya-native-unformatted summary{cursor:pointer;padding:8px 0;min-height:36px}.tisya-native-unformatted pre{margin:0 0 10px}.tisya-native-card-content .tisya-card-capability-note{font-size:12px}.tisya-extra-tabs{display:flex;gap:8px;overflow:auto;padding:2px 0 12px}.tisya-extra-tabs[hidden],.tisya-extra-page[hidden]{display:none!important}.tisya-extra-tabs button{white-space:nowrap;min-height:44px;border:1px solid #a6b98c66;border-radius:20px;padding:6px 14px;color:inherit;background:var(--tisya-control-fill,#103f3580);font:14px/1.6 var(--tisya-global-font,TisyaReading),TisyaReading,serif}.tisya-extra-tabs [aria-pressed=true]{color:var(--tisya-accent,#efd99a);background:var(--tisya-panel-border,#52796b55)}.tisya-extra-page{min-width:0}.tisya-extra-page pre{white-space:pre-wrap;overflow-wrap:anywhere;font:13px/1.6 monospace}';

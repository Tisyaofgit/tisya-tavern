import {registerTheaterFabric} from './theater-fabric.js';

const stylesheet = new URL('./assets/journey-theater/stage.css', import.meta.url).href;
const seal = new URL('./assets/journey-theater/serpent-seal.webp', import.meta.url).href;
export function theaterText(document, row) {
 const value = row.html.trim().replace(/^<theater\b(?:[^>"']|"[^"]*"|'[^']*')*>/iu, '').replace(/<\/theater>$/iu, '').trim();
 const decoder = document.createElement('textarea');
 decoder.innerHTML = value.replace(/</gu,'&lt;');
 return decoder.value.trim();
}
export function mountTheater(document, parent, row) {
 const prose = theaterText(document,row);
 if (!prose) return null;
 registerTheaterFabric(document.defaultView);
 const host = document.createElement('div');
 host.className = 'tisya-theater-reader';
 const root = host.attachShadow({mode:'open'});
 const link = document.createElement('link');
 link.rel='stylesheet'; link.href=stylesheet;
 const title = row.label?.trim() || '小剧场';
 const template=document.createElement('template');
 template.innerHTML='<article class="stage"><div class="stage-interior"><div class="stage-liner" id="lines"><div class="story"></div></div><tisya-theater-fabric class="theater-fabric" aria-hidden="true"></tisya-theater-fabric><button type="button" class="curtain-hit" aria-controls="lines"><span class="play-title"></span><img class="wax-seal" alt="" width="24" height="24"></button></div></article>';
 root.append(link,template.content);
 const stage=root.querySelector('article'), lines=root.querySelector('.stage-liner'), story=root.querySelector('.story'), fabric=root.querySelector('tisya-theater-fabric'), button=root.querySelector('button');
 button.querySelector('img').src=seal;
 button.querySelector('span').textContent=title;
 for(const text of prose.split(/\n\s*\n/u)){
  const paragraph=document.createElement('p');paragraph.textContent=text;story.append(paragraph);
 }
 function setOpen(open){
  stage.dataset.open=String(open);lines.inert=!open;lines.setAttribute('aria-hidden',String(!open));
  fabric.toggleAttribute('open',open);
  button.setAttribute('aria-expanded',String(open));
  button.setAttribute('aria-label',(open?'合幕':'揭幕')+'《'+title+'》');
 }
 setOpen(false);button.onclick=()=>setOpen(stage.dataset.open!=='true');parent.append(host);
 return {element:host,source:row.html,capture:()=>[stage.dataset.open==='true'],restore:state=>setOpen(state?.[0]===true),refresh(){},dispose(){button.onclick=null;host.remove();}};
}

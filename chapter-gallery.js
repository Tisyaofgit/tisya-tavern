import {chapterNav,chapterStyle} from './chapter-library.js';

// A transient, read-only catalogue. Selectors never contain chat data or record keys.
export function mountChapterGallery(root,{createShelf,openReader,subscribe,openTopic,openRoom,assetBase}){
 const el=(tag,text,cls)=>{
  const n=root.ownerDocument.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 };
 const area=el('div',null,'tisya-gallery'),nav=el('div',null,'tg-tabs'),bar=el('div',null,'tg-bar'),list=el('div',null,'tg-list');
 const status=el('span','整理章节中…');
 status.setAttribute('role','status');nav.setAttribute('aria-label','章节分类');
 bar.append(status);area.append(el('style',chapterStyle+galleryStyle),nav,bar,list);root.replaceChildren(area);
 const groups=new Map([['body','正文'],['forum','论坛'],['danmaku','直播间'],['theater','小剧场'],['letter','信件'],['phone','手机']]);
 let kind='body',page=0,following=false,controller,closed=false,shelf,rows=[];
 const size=12;
 function error(){
  if(closed)return;
  status.textContent='内容已变化，请重新进入章节。';list.replaceChildren();
 }
 function button(label,action,cls){
  const b=el('button',label,cls);b.type='button';
  b.onclick=async()=>{
   if(!b.isConnected||closed)return;
   try{await action()}catch{if(b.isConnected)error()}
  };
  return b;
 }
 function draw(at=0){
  shelf.guard();
  for(const tab of nav.children)tab.setAttribute('aria-pressed',String(tab.dataset.collection===kind));
  const body=kind==='body',forum=kind==='forum',grid=!body&&!forum;
  const items=rows.flatMap(row=>body?(row.body?[{row}]:[]):row.items.filter(i=>i.type===kind&&(!forum||!following||i.following)).map(item=>({row,item}))).reverse();
  const count=Math.ceil(items.length/size);
  page=Math.max(0,Math.min(count-1,at));
  const unit=body?'章':forum?'帖':kind==='letter'?'封':kind==='danmaku'?'间':'篇';
  status.textContent='共 '+items.length+' '+unit+(shelf.failed?' · 部分内容未能读取':'');
  list.replaceChildren();bar.replaceChildren(status);list.classList.toggle('tg-grid',grid);
  if(body&&rows.length)bar.append(button('我的书签',()=>{
   const token=rows.at(-1).token;shelf.guard(token);
   return openReader(token,'bookmarks',[],{shelf,filter:'body',novel:true});
  }));
  if(forum){
   const filter=button(following?'显示全部':'只看追帖',()=>{following=!following;draw()});
   filter.setAttribute('aria-pressed',String(following));bar.append(filter);
  }
  if(!items.length)list.append(el('p',body?'收到第一章正文后，就能在这里连读。':forum&&following?'还没有追帖。':'这段故事还没有收录'+groups.get(kind)+'。','tg-empty'));
  for(const {row,item} of items.slice(page*size,(page+1)*size)){
   const b=button(null,()=>{
    shelf.guard(row.token);
    if(body)return shelf.open(row,'body');
    if(item.via==='topic')return openTopic(row.token,item);
    if(kind==='danmaku')return openRoom(row.token,row.floor,shelf);
    return openReader(row.token,'body',[],{shelf,filter:'type:'+kind,item});
   },'tg-entry');
   b.dataset.chapterFloor=String(row.floor);
   const meta='第 '+row.floor+' 层';
   if(body)b.append(el('i',String(row.ordinal).padStart(2,'0')));
   if(grid){
    const icon=el('img');icon.alt='';
    icon.src=assetBase+({letter:'mail.png',theater:'theater.png',danmaku:'danmaku.png'}[kind]??'extras.png');
    b.append(icon,el('small',meta+' · '+groups.get(kind)));
   }
   b.append(el('strong',item?.label||row.title));
   if(forum)b.append(el('small',[item.following?'已追帖':'',item.source,meta,item.replies==null?'':item.replies+' 条回复'].filter(Boolean).join('　')));
   else b.append(el('small',grid?('第 '+row.ordinal+' 章　'+(row.title===item.label?row.time:row.title)):[row.time,row.place,meta].filter(Boolean).join('　')));
   list.append(b);
  }
  if(count>1)list.append(chapterNav(root,Array.from({length:count},(_,i)=>i),page,i=>{draw(i);root.scrollTop=0},error,true));
 }
 async function refresh(){
  if(closed)return;
  controller?.abort();controller=new AbortController();
  const {signal}=controller,offset=root.scrollTop;
  try{
   const next=createShelf(),loaded=await next.load(signal);
   if(signal.aborted||closed)return;
   shelf=next;rows=loaded;
   for(const row of rows)for(const type of row.types)if(!groups.has(type))groups.set(type,shelf.names.get(type)||type);
   nav.replaceChildren();
   for(const [key,name] of groups){
    const tab=button(name,()=>{kind=key;draw();root.scrollTop=0});tab.dataset.collection=key;nav.append(tab);
   }
   draw(page);root.scrollTop=offset;
  }catch{if(!signal.aborted)error()}
 }
 const stop=subscribe?.(refresh);
 return {ready:refresh(),dispose(){closed=true;stop?.();controller?.abort();area.remove()}};
}
const galleryStyle=`
.tisya-world-panel .tisya-gallery{--line:#bcaa704d;max-width:720px;margin:auto;color:var(--wd-ink);padding:15px clamp(12px,4vw,24px) 18px}
.tisya-world-panel .tisya-gallery :is(.tg-tabs,.tg-list){display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}
.tisya-world-panel .tisya-gallery button{color:inherit;font:inherit;margin:0;padding:6px 5px;border:1px solid transparent;background:none;box-shadow:none;border-radius:6px;min-height:44px;min-width:0;cursor:pointer}
.tisya-world-panel .tg-tabs button{border-color:var(--line);letter-spacing:.08em}
.tisya-world-panel .tisya-gallery button[aria-pressed=true]{color:var(--wd-gold);border-color:currentColor;background:#82b69b1f}
.tisya-world-panel .tg-bar{display:flex;align-items:center;justify-content:space-between;min-height:52px;color:var(--wd-muted);font-size:14px}
.tisya-world-panel .tg-bar button{color:var(--wd-gold)}
.tisya-world-panel .tisya-gallery .tg-list{grid-template-columns:minmax(0,1fr);gap:0}
.tisya-world-panel .tisya-gallery .tg-entry{display:grid;align-content:center;gap:4px 10px;grid-template-columns:minmax(0,1fr);text-align:left;padding:15px 4px;border-radius:0;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.tisya-world-panel .tisya-gallery .tg-entry:has(i){grid-template-columns:2em minmax(0,1fr)}
.tisya-world-panel .tg-entry i{grid-row:span 2;align-self:center;color:var(--wd-gold);font:21px Georgia,serif;text-align:center}
.tisya-world-panel .tg-entry strong{font-size:18px;line-height:1.55;font-weight:500}
.tisya-world-panel .tg-entry small{font-size:13px;color:var(--wd-muted);line-height:1.65}
.tisya-world-panel .tisya-gallery .tg-grid{grid-template-columns:repeat(auto-fill,minmax(min(43%,175px),1fr));gap:12px}
.tisya-world-panel .tisya-gallery .tg-grid button.tg-entry{position:relative;min-height:158px;padding:14px;border:1px solid var(--line);border-radius:13px 2px;background:linear-gradient(150deg,#76987920,transparent);align-content:start}
.tisya-world-panel .tg-grid img{height:35px;width:36px;object-fit:contain;margin-bottom:10px}
.tisya-world-panel .tg-grid strong{color:var(--wd-gold)}
.tisya-world-panel .tisya-gallery .tg-entry:is(:hover,:focus-visible){background-color:#88ba9e15}
.tisya-world-panel .tg-list :is(.tg-empty,.tisya-chapter-nav){grid-column:1/-1;text-align:center;padding:32px 8px;color:var(--wd-muted)}
`;

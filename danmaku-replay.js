import {compilePresentation} from './extension-presentation.mjs';

const secondsLabel=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
const stamp=(axis,n)=>axis==='time'?secondsLabel(n):'第 '+n+' 段';
const order=(a,b)=>a.time-b.time||a.serial-b.serial;
const recent=35;

// The packet is already scoped to one accepted message. Merge blocks from
// the same group before applying its limit. Equal display names confer no identity.
export function replayFeeds(packet){
 const groups=new Map();
 let unplaced=0,serial=0;
 for(const p of packet?.projections??[]){
  if(p.allowed!==true||p.kind!=='danmaku'||p.contextKey!==packet.contextKey||!p.reference?.snapshotId)continue;
  const view=compilePresentation({kind:p.kind,reference:p.reference},packet);
  if(view.hidden||view.limit===0)continue;
  const {sourceName,sourceGroup,items}=view.value;
  const key=sourceGroup?JSON.stringify([p.reference.snapshotId,sourceGroup]):p;
  if(!groups.has(key))groups.set(key,{label:sourceName||'弹幕组 '+(groups.size+1),limit:view.limit,timed:[],sections:new Map()});
  const feed=groups.get(key);
  for(const x of items??[]){
   if(x.deleted||x.allowed===false||typeof x.text!=='string'||!x.text.trim())continue;
   const time=Number.isFinite(x.atSeconds)&&x.atSeconds>=0?x.atSeconds:null;
   const paragraph=Number.isSafeInteger(x.paragraph)&&x.paragraph>0?x.paragraph:null;
   if(time===null&&paragraph===null){unplaced++;continue}
   const row={time,paragraph,author:x.author||'未署名',text:x.text,serial:serial++,source:feed.label};
   if(time!==null)feed.timed.push(row);
   if(paragraph!==null){
    if(!feed.sections.has(paragraph))feed.sections.set(paragraph,[]);
    feed.sections.get(paragraph).push(row);
   }
  }
 }
 const feeds=[...groups.values()].filter(f=>f.timed.length||f.sections.size);
 for(const f of feeds)f.timed.sort(order);
 return {feeds,unplaced};
}
function upperBound(rows,n){
 let lo=0,hi=rows.length;
 while(lo<hi){
  const i=(lo+hi)>>>1;
  if(rows[i].time<=n)lo=i+1;else hi=i;
 }
 return lo;
}
export function visibleDanmaku(feeds,axis,position){
 const rows=[];
 for(const f of feeds){
  const pool=axis==='time'?f.timed:f.sections.get(position)??[];
  const end=axis==='time'?upperBound(pool,position):pool.length;
  let i=end;
  while(i>0&&end-i<(f.limit??Infinity)&&(axis!=='time'||pool[i-1].time>=position-recent))i--;
  for(;i<end;i++)rows.push(pool[i]);
 }
 return rows.sort(axis==='time'?order:(a,b)=>a.serial-b.serial);
}

// Each track has one constant velocity. New lines wait behind the trailing
// edge of the last line, including on narrow screens and simultaneous arrivals.
function projection(layer,win){
 const motion=win.matchMedia?.('(prefers-reduced-motion: reduce)');
 let active=[],queue=[],width=0,tracks=[],speed=0;
 function reset(){
  active=[];queue=[];layer.replaceChildren();
  width=layer.clientWidth||360;
  const height=layer.clientHeight||210;
  tracks=Array.from({length:Math.max(3,Math.min(10,Math.floor(height/36)))},()=>0);
  speed=Math.max(65,width/6);
 }
 function add(row,lane,preview){
  const el=layer.ownerDocument.createElement('span');
  el.className='tisya-danmaku-flight';el.textContent=row.text;
  el.style.top=((lane+.5)*100/tracks.length)+'%';
  el.dataset.ink=String(row.serial%4);
  layer.append(el);
  const size=el.offsetWidth||100;
  const x=preview?Math.max(10,(width-size-18)*([.12,.74,.37,.84,.21,.58][lane%6])):width;
  tracks[lane]=x+size+30;
  active.push({el,lane,row,x,size});
 }
 function update(rows,seek=false,incoming=rows){
  if(seek||!tracks.length)reset();
  layer.classList.toggle('tisya-danmaku-static',!!motion?.matches);
  if(motion?.matches){
   layer.replaceChildren(...rows.map(r=>{
    const line=layer.ownerDocument.createElement('p');line.textContent=r.text;return line;
   }));
   return;
  }
  const valid=new Set(rows);
  active=active.filter(a=>{
   if(valid.has(a.row))return true;
   a.el.remove();return false;
  });
  queue=queue.filter(r=>valid.has(r));
  tracks.fill(0);
  for(const a of active)tracks[a.lane]=Math.max(tracks[a.lane],a.x+a.size+30);
  const existing=new Set([...active.map(a=>a.row),...queue]);
  for(const r of incoming)if(!existing.has(r))queue.push(r);
  if(seek){
   for(let i=0;i<tracks.length&&queue.length;i++)add(queue.shift(),i,true);
  }
  move(0);
 }
 function move(dt){
  if(motion?.matches)return false;
  const dx=speed*dt;
  active=active.filter(a=>{
   a.x-=dx;
   if(a.x+a.size>=0)return true;
   a.el.remove();return false;
  });
  for(let i=0;i<tracks.length;i++){
   tracks[i]=Math.max(0,tracks[i]-dx);
   if(queue.length&&tracks[i]<=width)add(queue.shift(),i,false);
  }
  for(const {el,x} of active)el.style.transform='translate3d('+x+'px,-50%,0)';
  return active.length+queue.length>0;
 }
 return {reset,update,move,motion};
}

export async function mountDanmakuReplay(root,{read,assertCurrent,subscribe,chapterPage,notes=[]}){
 const doc=root.ownerDocument,win=doc.defaultView;
 const el=(tag,value,cls)=>{
  const n=doc.createElement(tag);
  if(value!=null)n.textContent=value;
  if(cls)n.className='tisya-danmaku-'+cls;
  return n;
 };
 const btn=(label,run)=>{const b=el('button',label);b.type='button';b.onclick=()=>{if(guard())run()};return b};
 const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
 let closed=false,unsubscribe,observer,frame,playing=false,ended=false,room=false;
 let feeds=[],chosen=[],axis='time',position=0,end=0,start=0,visible=[],lastCheck=0;
 const ui={dispose};
 let page;
 const player=el('div',null,'player'),stage=el('div',null,'stage'),layer=el('div',null,'layer');
 const beam=projection(layer,win);
 const play=btn('播放',toggle),scrub=el('input'),out=el('output'),note=el('small',null,'note');
 const screen=btn('投影屏',()=>switchMode(false)),live=btn('直播间',()=>switchMode(true));
 const expand=btn('放大',()=>{
  const large=player.classList.toggle('tisya-danmaku-expanded');
  expand.textContent=large?'缩小':'放大';pressed(expand,large);resize();
 });
 const filter=el('select'),paragraph=btn('按段落',()=>selectAxis('paragraph')),time=btn('按时间',()=>selectAxis('time'));
 const log=el('div',null,'log'),side=el('section',null,'side'),count=el('span'),empty=el('span',null,'empty');
 const caption=el('div',null,'caption'),status=el('span'),bar=el('div',null,'bar');
 const prev=btn('上一段',()=>step(-1)),next=btn('下一段',()=>step(1));
 paragraph.dataset.replayParagraph='';filter.setAttribute('aria-label','选择弹幕组');
 scrub.type='range';log.setAttribute('aria-label','已播弹幕');
 function pause(){
  playing=false;if(frame!=null)win.cancelAnimationFrame(frame);frame=null;
  play.textContent=ended?'重播':'播放';status.textContent=ended?'回放结束':'已暂停';
 }
 function dispose(){
  if(closed)return;
  closed=true;pause();unsubscribe?.();observer?.disconnect();
  doc.removeEventListener('visibilitychange',pause);win.removeEventListener('resize',resize);
  beam.motion?.removeEventListener?.('change',resize);
  feeds=[];chosen=[];visible=[];beam.reset();log.replaceChildren();root.replaceChildren();
 }
 function stale(){if(closed)return;dispose();root.textContent='记录已变化，请重新打开弹幕。'}
 function guard(){if(closed)return false;try{assertCurrent();return true}catch{stale();return false}}
 function resize(){if(guard())beam.update(visible,true)}
 function paintLog(){
  if(!room)return;
  const atBottom=log.scrollHeight-log.clientHeight-log.scrollTop<32;
  const wanted=new Set(visible);
  for(const node of [...log.children])if(!wanted.has(node.row))node.remove();
  const known=new Set([...log.children].map(n=>n.row));
  for(const r of visible){
   if(known.has(r))continue;
   const item=btn('',()=>seek(r[axis]));
   item.row=r;
   const avatar=el('span',Array.from(r.author==='未署名'?r.source:r.author)[0],'avatar');
   avatar.setAttribute('aria-hidden','true');
   item.append(avatar,el('b',r.author==='未署名'?r.source:r.author),el('time',stamp(axis,r[axis])),el('span',r.text));
   if(r.author!=='未署名')item.querySelector('b').append(el('small',' · '+r.source));
   log.append(item);
  }
  count.textContent=visible.length+' 条';
  if(atBottom)log.scrollTop=log.scrollHeight;
 }
 function switchMode(value){
  room=value;pressed(screen,!room);pressed(live,room);side.hidden=!room;
  player.classList.toggle('tisya-danmaku-room',room);
  if(room)paintLog();else log.replaceChildren();
 }
 function render(seek=false){
  scrub.value=String(position);
  out.textContent=stamp(axis,position)+(axis==='time'?' / '+secondsLabel(end):'');
  scrub.setAttribute('aria-valuetext',out.textContent);
  prev.disabled=position<=start;next.disabled=position>=end;
  if(page&&axis==='paragraph'&&seek){
   const line=page.children[position-1];
   if(line)page.scrollTop=line.offsetTop;
  }
  const rows=visibleDanmaku(chosen,axis,position);
  if(!seek&&rows.length===visible.length&&rows.every((r,i)=>r===visible[i]))return;
  const incoming=seek?rows:rows.filter(r=>!visible.includes(r));
  visible=rows;
  empty.hidden=!!rows.length;
  empty.textContent=rows.length?'':'这段还没有弹幕';
  beam.update(rows,seek,incoming);
  if(seek)log.replaceChildren();
  paintLog();
 }
 function seek(value){
  if(!guard())return;
  ended=false;pause();position=Math.min(end,Math.max(start,value));render(true);
 }
 function step(direction){
  const places=chosen.flatMap(f=>[...f.sections.keys()]).filter(n=>(n-position)*direction>0);
  seek(places.length?places.sort((a,b)=>direction*(a-b))[0]:position+direction);
 }
 function selectAxis(nextAxis,preserve=false){
  if(!guard())return;
  chosen=feeds.filter((_,i)=>!filter.value||String(i)===filter.value);
  const hasTime=chosen.some(f=>f.timed.length),hasSections=chosen.some(f=>f.sections.size);
  time.hidden=!hasTime;paragraph.hidden=!hasSections;
  const prior=axis;
  axis=!hasTime?'paragraph':!hasSections?'time':nextAxis;
  const seconds=axis==='time';
  pressed(time,seconds);pressed(paragraph,!seconds);
  start=seconds?0:1;end=start;
  for(const f of chosen){
   if(seconds)end=Math.max(end,f.timed.at(-1)?.time??0);
   else for(const n of f.sections.keys())end=Math.max(end,n);
  }
  scrub.min=String(start);scrub.max=String(end);scrub.step=seconds?'any':'1';scrub.disabled=end===start;
  scrub.setAttribute('aria-label',seconds?'回放秒数':'正文段号');
  prev.hidden=next.hidden=seconds;caption.textContent=seconds?'最近 35 秒':'当前段落';
  seek(preserve&&prior===axis?position:start);
 }
 function toggle(){
  if(playing)return pause();
  if(ended)seek(start);
  if(axis==='paragraph'&&!visible.length)step(1);
  let before=win.performance.now();
  playing=true;play.textContent='暂停';status.textContent='回放中';
  function tick(now){
   if(!playing||closed)return;
   const dt=Math.max(0,(now-before)/1000);before=now;
   if(now-lastCheck>=100){
    if(!guard())return;
    lastCheck=now;
    if(axis==='time'){position=Math.min(end,position+dt+debt);debt=0;render()}
   }else debt+=dt;
   const moving=beam.move(dt);
   if((axis==='paragraph'||position>=end)&&!moving){
    ended=true;pause();beam.update(visible,true);return;
   }
   frame=win.requestAnimationFrame(tick);
  }
  let debt=0;
  lastCheck=before;frame=win.requestAnimationFrame(tick);
 }
 root.textContent='正在读取当时的弹幕…';
 unsubscribe=subscribe?.(stale);
 let packet,unplaced=0;
 try{
  packet=await read();if(!guard())return ui;
  ({feeds,unplaced}=replayFeeds(packet));
 }catch{
  if(guard()){dispose();root.textContent='弹幕暂时无法读取，请重新打开。'}
  return ui;
 }finally{await packet?.dispose?.()}
 if(!guard())return ui;
 note.textContent=unplaced?'有 '+unplaced+' 条缺少时间或段号，可在原消息查看。':'';
 const archive=el('section',null,'archive');
 if(notes.length){
  archive.append(el('h3','本层留言'));
  for(const text of notes)archive.append(el('p',text));
 }
 if(!feeds.length){
  if(chapterPage){
   const article=el('article');
   for(const line of chapterPage)article.append(el('p',line));
   root.replaceChildren(article,archive,note);
   if(!notes.length)root.append(el('p','没有带时间或段号的可回放弹幕。'));
  }else root.replaceChildren(el('p','没有带时间或段号的可回放弹幕。'),note);
  return ui;
 }
 function option(label,value){const o=el('option',label);o.value=value;filter.append(o)}
 option('全部来源','');feeds.forEach((f,i)=>option(f.label,String(i)));
 filter.onchange=()=>selectAxis(axis,true);
 scrub.oninput=()=>seek(Number(scrub.value));
 const tools=el('div',null,'tools'),modes=el('div',null,'modes'),axes=el('div',null,'axes');
 modes.append(screen,live);axes.append(time,paragraph);
 tools.append(modes,filter,axes);
 const layout=el('div',null,'layout'),main=el('div',null,'main'),rail=el('div',null,'rail'),head=el('div',null,'head');
 const meta=el('div',null,'meta');meta.append(status,caption);
 if(chapterPage){
  page=el('article',null,'page');
  for(const line of chapterPage)page.append(el('p',line));
  stage.append(page);
 }
 stage.append(meta,layer,empty);
 head.append(el('b','观众席'),count);side.append(head,log);
 rail.append(scrub);bar.append(play,prev,out,next,expand);main.append(stage,rail,bar);
 layout.append(main,side);player.append(tools,layout,note);root.replaceChildren(player,archive);
 switchMode(!!chapterPage);selectAxis('time');
 doc.addEventListener('visibilitychange',pause);
 win.addEventListener('resize',resize);beam.motion?.addEventListener?.('change',resize);
 if(win.ResizeObserver){observer=new win.ResizeObserver(resize);observer.observe(layer)}
 return ui;
}

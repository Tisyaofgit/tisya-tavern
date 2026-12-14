import {compilePresentation} from './extension-presentation.mjs';

export async function mountDanmakuReplay(root,{read,assertCurrent,subscribe}){
 const doc=root.ownerDocument,win=doc.defaultView;
 const el=(tag,value)=>{const n=doc.createElement(tag);if(value!=null)n.textContent=value;return n};
 let closed=false,unsubscribe,timer,feeds=[],mode='time',position=0,playing=false;
 const ui={dispose};
 const play=el('button','播放'),scrub=el('input'),out=el('output'),content=el('div');
 const filter=el('select'),paragraph=el('button','按段落'),time=el('button','按时间');
 for(const b of [play,paragraph,time])b.type='button';
 paragraph.dataset.replayParagraph='';filter.setAttribute('aria-label','选择弹幕组');
 scrub.type='range';scrub.style.width='100%';
 function pause(){playing=false;win.clearTimeout(timer);play.textContent='播放'}
 function dispose(){if(closed)return;closed=true;pause();unsubscribe?.();doc.removeEventListener('visibilitychange',pause);feeds=[];root.replaceChildren()}
 function stale(){dispose();root.textContent='记录已变化，请重新打开弹幕。'}
 function guard(){
  if(closed)return false;
  try{assertCurrent();return true}catch{stale();return false}
 }
 root.textContent='正在读取当时的弹幕…';
 // Always release the caller's packet, including on late candidate changes.
 let packet,unplaced=0;
 try{
  packet=await read();if(!guard())return ui;
  for(const p of packet?.projections??[]){
   if(!p.allowed||p.kind!=='danmaku'||p.contextKey!==packet.contextKey||!p.reference?.snapshotId)continue;
   const view=compilePresentation({kind:p.kind,reference:p.reference},packet);
   if(view.hidden||view.limit===0)continue;
   const rows=[];
   for(const x of view.value.items??[]){
    if(x.deleted||x.allowed===false||typeof x.text!=='string')continue;
    const at=Number.isFinite(x.atSeconds)&&x.atSeconds>=0?x.atSeconds:null;
    const index=Number.isSafeInteger(x.paragraph)&&x.paragraph>0?x.paragraph:null;
    if(at===null&&index===null){unplaced++;continue}
    rows.push({time:at,paragraph:index,author:x.author,text:x.text});
   }
   if(rows.length)feeds.push({label:view.value.sourceName||'弹幕组 '+(feeds.length+1),rows,limit:view.limit});
  }
 }finally{await packet?.dispose?.()}
 if(!guard())return ui;
 const note=el('small',unplaced?'有 '+unplaced+' 条缺少时间或段号，可在原消息查看。':'');
 if(!feeds.length){root.replaceChildren(el('p','没有带时间或段号的可回放弹幕。'),note);return ui}
 function option(label,value){const o=el('option',label);o.value=value;filter.append(o)}
 option('全部来源','');feeds.forEach((f,i)=>option(f.label,String(i)));
 const chosen=()=>feeds.filter((_,i)=>!filter.value||String(i)===filter.value);
 function render(){
  if(!guard())return;
  const seconds=mode==='time';
  out.textContent=seconds?position.toFixed(1)+' 秒 · 最近 35 秒':'第 '+position+' 段';
  content.replaceChildren();
  for(const feed of chosen()){
   let rows=feed.rows.filter(r=>r[mode]!=null&&(seconds?r.time<=position&&r.time>=position-35:r.paragraph===position));
   if(feed.limit!=null)rows=rows.slice(-feed.limit);
   if(!rows.length)continue;
   const section=el('section');section.className='tisya-forum-topic';section.append(el('h3',feed.label));
   for(const r of rows){const p=el('p');p.append(el('b',(r.author||'未署名')+'　'),doc.createTextNode(r.text));section.append(p)}
   content.append(section);
  }
  if(!content.childElementCount)content.append(el('p','这段还没有弹幕。'));
 }
 function reset(next){
  if(!guard())return;
  pause();mode=next;position=mode==='time'?0:1;
  let max=position;
  for(const f of chosen())for(const r of f.rows)if(r[mode]!=null)max=Math.max(max,r[mode]);
  scrub.min=String(position);scrub.max=String(max);scrub.step=mode==='time'?'any':'1';scrub.value=String(position);
  scrub.setAttribute('aria-label',mode==='time'?'回放秒数':'正文段号');
  play.hidden=mode!=='time';play.disabled=max===0;time.setAttribute('aria-pressed',String(mode==='time'));paragraph.setAttribute('aria-pressed',String(mode==='paragraph'));
  render();
 }
 const has=k=>feeds.some(f=>f.rows.some(r=>r[k]!=null));
 paragraph.hidden=!has('paragraph');time.hidden=!has('time');
 paragraph.onclick=()=>reset('paragraph');time.onclick=()=>reset('time');filter.onchange=()=>reset(mode);
 scrub.oninput=()=>{pause();position=Number(scrub.value);render()};
 play.onclick=()=>{
  if(!guard())return;
  if(playing)return pause();
  if(position>=Number(scrub.max))position=0;
  playing=true;play.textContent='暂停';const start=win.performance.now()-position*1000;
  function tick(){
   if(!playing||!guard())return;
   position=Math.min(Number(scrub.max),(win.performance.now()-start)/1000);scrub.value=String(position);render();
   if(position>=Number(scrub.max))pause();else timer=win.setTimeout(tick,200);
  }
  tick();
 };
 const tools=el('div');tools.className='tisya-forum-tools';tools.append(filter,time,paragraph,play);
 root.replaceChildren(tools,scrub,out,content,note);
 doc.addEventListener('visibilitychange',pause);unsubscribe=subscribe?.(stale);
 reset(has('time')?'time':'paragraph');return ui;
}

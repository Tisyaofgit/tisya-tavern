import {timedLyrics,lineAt} from './music-sources.mjs';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const icons={
 play:'<path fill="currentColor" stroke="none" d="M6 3.5v17l14-8.5z"/>',pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',prev:'<path d="M5 5v14"/><path fill="currentColor" d="M19 5 8 12l11 7z"/>',next:'<path d="M19 5v14"/><path fill="currentColor" d="m5 5 11 7-11 7z"/>',
 find:'<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6.3 6.3"/>',more:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',back:'<path d="m15 5-7 7 7 7"/>',close:'<path d="m5 5 14 14M5 19 19 5"/>',add:'<path d="M12 4v16M4 12h16"/>',tune:'<path d="M3 6h6m4 0h8M3 12h11m4 0h3M3 18h4m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
 heart:'<path d="M12 21S2 15.2 2 8.8C2 3.3 8 1.5 12 6c4-4.5 10-2.7 10 2.8C22 15.2 12 21 12 21Z"/>',note:'<path d="M8 17V6l12-3v11M8 10l12-3"/><ellipse cx="5" cy="18.5" rx="3.2" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3.2" ry="2.5"/>',list:'<path d="M3 5h17M3 11h9M3 17h6M16 17V9l5-1"/><ellipse cx="13.5" cy="18.5" rx="2.6" ry="2"/>',
 globe:'<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 12h18"/>',grid:'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z"/>',rows:'<path d="M4 5h16M4 12h16M4 19h16"/>',pen:'<path d="M3 21l1-5L17 3l4 4L8 20zM14 6l4 4"/>',upload:'<path d="M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5"/>',loop:'<path d="m15 2 4 4-4 4m4-4H7a4 4 0 0 0-4 4v2m6 10-4-4 4-4m-4 4h12a4 4 0 0 0 4-4v-2"/>',check:'<path d="m4 12 5 5L20 6"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',star:'<path d="M12 2q1 9 10 10-9 1-10 10Q11 13 2 12 11 11 12 2Z"/>',bind:'<path d="m9 15 6-6m-4-2 3-3a4.3 4.3 0 1 1 6 6l-3 3M7 11l-3 3a4.3 4.3 0 1 0 6 6l3-3"/>'
}
function ic(n,z=21){return `<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" width="${z}" height="${z}">${icons[n]??`<use href="#${n}"/>`}</svg>`}
function btn(a,txt,n='',cls='',lab=''){return `<button type="button" data-a="${a}" class="${cls}" ${lab?`aria-label="${esc(lab)}"`:''}>${n?ic(n):''}${txt}</button>`}
const toggle=(key,value,label)=>`<button type="button" role="switch" aria-checked="${!!value}" aria-label="${label}" data-a="${key}" class="switch"><i></i></button>`
const pad=i=>('0'+i).slice(-2),clock=n=>Number.isFinite(n)?`${Math.floor(n/60)}:${pad(Math.floor(n%60))}`:'–:––'
const modeNames=['顺序播放','单曲循环','随机播放']
function seek(){return `<div class="seekrow"><small data-now>0:00</small><input aria-label="播放进度" type="range" class="seek" min="0" max="1000" value="0"><small data-end></small></div>`}
function deck(mode){return `<div class="deck">${btn('like','','heart','ico','收藏')}${btn('prev','','prev','ico','上一首')}${btn('play','','play','central','播放')}${btn('next','','next','ico','下一首')}${btn('cycle','','loop','ico',modeNames[mode])}</div>`}

function player(document,root,{audio,mediaAtlas,assetBase,top=false,openMusic,openLibrary,openBindings,getWorld,startWorld=false,follow,closePanel}){
 const win=document.defaultView,$=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 const cover=esc(assetBase+'atlas/rules.webp');
 const main=document.createElement('div'),modal=document.createElement('dialog'),notice=document.createElement('div');
 root.className='tisya-music-player'+(top?' tisya-music-top':'');
 notice.className='tm-notice';notice.setAttribute('role','status');root.append(main,notice,modal);
 let world=startWorld,worldRows=[],timer,disposed=false,expanded=false,showLines=false,favorites=false,search=null,results=[],currentLine=-2,source='网易云',target=null,track=null,queue=[],catalog=[],config={},lyric=[],previous=null;
 const title=()=>(track?.preview?'试听 · ':'')+(track?.name||track?.id||'还没有选择歌曲');
 const canTry=t=>t?.source==='QQ音乐'&&Number.isSafeInteger(t.songId);
 const playable=t=>canTry(t)?{...t,qqPreview:true}:t;
 function playNow(t,collection=null){
  hide();
  return audio.play(playable(t),{manual:true,collection}).catch(e=>{
   if(disposed||!station(t)||root.hidden)throw e;
   sheet('暂时无法播放','<p>当前音源没有响应，或宿主不支持这次跳转。可到原站继续听。</p>'+station(t));
  });
 }
 function message(s){notice.textContent=s;win.clearTimeout(timer);timer=win.setTimeout(()=>notice.textContent='',4200)}
 function hide(){
  search?.abort();search=null;results=[];target=null;
  if(modal.open)modal.close();modal.replaceChildren();
 }
 function sheet(name,contents){
  hide();modal.innerHTML=`<div class="caption"><h3>${esc(name)}</h3>${btn('dismiss','','close','ico','关闭')}</div>`+contents+'<p role="status"></p>';
  modal.showModal();modal.scrollTop=0;
 }
 const pos=()=>audio.clock?.()??audio.position?.()??{current:0,duration:0};
 const modes=['list','single','shuffle'];
 const queueItem=t=>queue.find(x=>x.id===t?.id);
 function rows(list,library=false){

  return list.map((t,i)=>`<div class="track ${t.id===track?.id?'active':''}"><button type="button" data-a="${library?'libraryTrack':'track'}:${i}"><img alt="" loading="lazy" src="${cover}"><span>${esc(t.name)}<small>${esc(t.artist||t.source||t.trackKind||'配乐')+(canTry(t)?' · 可用 VKeys 试听':'')}</small></span>${t.id===track?.id?'<i class="bars"><b></b><b></b><b></b><b></b></i>':''}</button>${btn((library?'add:':'info:')+i,'',library?(queueItem(t)?'check':'add'):'more','ico',library?'加入歌单':'曲目详情')}</div>`).join('')||'<p class="blank">暂无曲目</p>';
 }
 function words(){
  return lyric.length?`<div class="lyrics">${lyric.map(({text},j)=>btn('at:'+j,esc(text),'','verse')).join('')}</div>`:
   `<div class="blank">暂无同步歌词${btn('lrc','配词','pen','soft')}</div>`;
 }
 function compact(){
  return `<div class="mini"><button type="button" data-a="expand" class="summary" aria-expanded="${expanded}"><img alt="" src="${cover}"><span>${esc(title())}<small class="subline"></small></span></button>${btn('prev','','prev','ico','上一首')}${btn('play','','play','ico','播放')}${btn('next','','next','ico','下一首')}${btn('expand','',expanded?'down':'list','ico','展开或收起播放器')}</div>`+
   (expanded?`<div class="expanded">${config.showLyrics?words():''}${seek()}<div class="links">${btn('list','歌单','list')}${btn('online','搜歌','find')}${btn('music','设置','tune')}${btn('hide','隐藏','close')}</div></div>`:'<input aria-label="播放进度" type="range" class="seek smallseek" min="0" max="1000" value="0">');
 }
 function mixer(){
  return `<details class="tm-mix"><summary>混音与轮播 · ${modeNames[modes.indexOf(config.loopMode)]||'单曲循环'}</summary>${[['音乐','bgm','bgmVolume'],['环境音','ambience','ambVolume'],['音效','sfx','sfxVolume']].map(([name,k,key])=>`<label class="fader">${name}<input type="range" data-channel="${k}" aria-label="${name}" min="0" max="100" value="${Math.round(config[key]*100)}"></label>`).join('')}${btn('cycle','切换轮播模式','loop')}${btn('stop','停止播放','','soft')}</details>`;
 }
 function full(){
  worldRows=world?getWorld():[];
  const items=world?worldRows:favorites?queue.filter(x=>x.favorite):queue;
  const manual=audio.state().manualQueue;
  const scenes=worldRows.map(({track:t,label},i)=>'<div class="track '+(t.id===track?.id?'active':'')+'">'+btn('scene:'+i,'<span>'+esc(t.name)+'<small>'+esc(label)+'</small></span>','play')+'</div>').join('');
  const collection=world?'<div class="tm-world">'+(scenes||'<p class="blank">还没有世界曲目。绑定背景音乐后会自动收录，也可以只收录、手动播放。</p>')+btn('bindings','管理声音绑定','bind','full')+'</div>':rows(items)+btn('catalog','从资源库添加','add','full');
  return `<div class="two"><div><div class="switches"><div class="field">${ic('note')}<span>聊天顶部播放器</span>${toggle('bar',config.topPlayer,'聊天顶部播放器')}</div>${config.topPlayer?`<div class="field">${ic('rows')}<span>显示同步歌词</span>${toggle('subtitle',config.showLyrics,'显示同步歌词')}</div>`:''}<div class="field">${ic('bind')}<span>剧情自动切歌</span>${toggle('auto',config.autoMusic,'剧情自动切歌')}</div>
  ${config.autoMusic?'<div class="tm-follow">'+(manual?'手动点歌优先'+btn('follow','交还剧情','','soft'):'优先人物曲，再选场景与默认曲。在线曲目会请求音源和歌词。')+'</div>':''}</div>
  <div class="stage" style="--cover:url('${cover}')"><div class="recordspace">${showLines?words():`<button type="button" class="sleeve" aria-label="查看滚动歌词" data-a="flip"><i class="record"></i><i class="album"></i></button>`}</div>
  <div class="songname">${esc(title())}</div><div class="artist">${esc(track?.artist||track?.source||(track?'当前配乐':'从资源库添加，或联网搜歌'))}</div>${seek()}${deck(Math.max(0,modes.indexOf(config.loopMode)))}
  <div class="links">${btn('flip',showLines?'唱片封面':'滚动歌词','rows')}${btn('lrc','配词','pen')}${btn('mixer','混音','tune')}</div></div></div>
  <div class="queue"><div class="tabs">${btn('list','歌单','',favorites||world?'':'selected')}${btn('favorites','收藏','',favorites?'selected':'')}${getWorld?btn('world','世界歌单','',world?'selected':''):'<small>'+items.length+' 首</small>'}${btn('online','联网搜歌','find','web')}</div>
  ${collection}${config.topPlayer?btn('chat','去聊天看播放器','note','primary full'):''}${mixer()}</div></div>`;
 }
 function tick(){
  if(root.hidden||disposed)return;
  const p=pos(),live=audio.state().track===track?.id,t=live?p.current:0,d=live?p.duration:track?.duration??0;
  for(const x of all('[data-now]'))x.textContent=clock(t);
  for(const x of all('[data-end]'))x.textContent=clock(d);
  for(const x of all('.seek')){
   if(x.dataset.dragging)continue;
   x.value=d?String(1000*t/d):'0';x.style.setProperty('--value',Number(x.value)/10+'%');
  }
  const i=live?lineAt(lyric,t):-1;
  if(i===currentLine)return;currentLine=i;
  const subtitle=$('.subline');if(subtitle)subtitle.textContent=(config.showLyrics&&lyric[i]?.text)||track?.artist||track?.source||'轻触展开';
  const node=$('.lyrics');
  if(node){node.querySelector('.now')?.classList.remove('now');const row=node.children[i];if(row){row.classList.add('now');node.scrollTop=row.offsetTop-node.clientHeight/2+row.offsetHeight/2}}
 }
 function draw(){
  if(disposed)return;
  win.clearInterval(previous);previous=null;
  config=audio.settings();root.hidden=top&&!config.topPlayer;
  if(root.hidden){hide();main.replaceChildren();return}
  queue=audio.playlist?.()??[];catalog=mediaAtlas?.audioCatalog?.()??[];
  const live=audio.currentTrack?.();track=live??queue[0]??catalog[0];
  lyric=timedLyrics(track?.lrc);
  if(track?.preview){
   const start=track.lyricOffset||0,at=lineAt(lyric,start);
   lyric=lyric.slice(Math.max(0,at)).filter(row=>row.at<start+60).map(row=>({...row,at:Math.max(0,row.at-start)}));
  }
  const wasOpen=$('.tm-mix')?.open,s=audio.state();
  root.classList.toggle('playing',s.playing);
  main.innerHTML=top?compact():full();
  if(wasOpen)$('.tm-mix').open=true;
  const play=$('[data-a="play"]');play.innerHTML=s.loading?'…':ic(s.playing?'pause':'play',top?22:27);
  play.setAttribute('aria-label',s.loading?'暂停并取消加载':s.playing?'暂停':'播放');
  const heart=$('[data-a="like"]');heart?.classList.toggle('loved',!!track?.favorite);
  for(const slider of all('[data-channel]')){
   slider.style.setProperty('--value',slider.value+'%');
   slider.oninput=()=>{slider.style.setProperty('--value',slider.value+'%');localVolume=true;try{audio.setVolume(slider.dataset.channel,Number(slider.value)/100)}finally{localVolume=false}};
  }
  if(s.lastError)message('未能播放该音源，可换一首或到原站查看。');
  currentLine=-2;tick();if(s.playing)previous=win.setInterval(tick,200);
 }
 function update(t,patch={}){
  const list=audio.playlist(),index=list.findIndex(row=>row.id===t.id);
  if(index<0)list.push({...t,...patch});else list[index]={...list[index],...patch};
  audio.setPlaylist(list);
 }
 const platform=t=>['网易云','QQ音乐'].includes(t?.source);
 const station=t=>{
  const id=encodeURIComponent(t.id.split(':')[1]);
  if(t.source==='Open Audio'&&/^[a-f0-9-]{36}$/i.test(id))return '<a target="_blank" rel="noopener noreferrer" href="https://open.audio/api/v2/listen/'+id+'/">在浏览器听全曲</a>';
  if(t.source==='Audius'&&/^\/[A-Za-z0-9_.-]+\/[^/\\?#\s]{1,180}$/u.test(t.permalink))return '<a target="_blank" rel="noopener noreferrer" href="https://audius.co'+esc(t.permalink)+'">到 Audius 收听</a>';
  if(!platform(t))return '';
  return `<a target="_blank" rel="noopener noreferrer" href="${t.source==='网易云'?'https://music.163.com/song?id=':'https://y.qq.com/n/ryqq/songDetail/'}${id}">到${t.source}查看</a>`;
 };
 function online(k){
  source=k;
  sheet(k==='歌词'?'查找同步歌词':'联网搜歌',`<div class="tm-sources">${['网易云','QQ音乐','Audius','Open Audio','公开歌单','歌词'].map(x=>btn('source:'+x,x,'',source===x?'selected':'')).join('')}</div>
   <form class="tools"><input type="search" maxlength="120" aria-label="联网搜索词" placeholder="${k==='公开歌单'?'歌单名':'歌名或歌手'}" value="${k==='歌词'&&track?.source?esc(track.name):''}"><button class="soft" type="submit">搜索</button></form>
   <small>${k==='歌词'?'LRCLIB · 选中后配给当前歌曲':k==='公开歌单'?'Audius · 公开歌单':k==='QQ音乐'?'点歌名播放，＋ 只加歌单。通过 VKeys 按歌曲编号查找 QQ 官方试听':'点歌名播放，＋ 只加歌单'}。只发送搜索词或曲目标识。</small><div class="hits"></div>`);
  target=track;modal.querySelector('form').onsubmit=e=>{e.preventDefault();const term=modal.querySelector('input').value.trim();if(term)void lookup(k,term)};
 }
 async function lookup(k,term,count=0){
  const box=$('.hits');search?.abort();const op=search=new AbortController();
  box.textContent='查找中…';results=[];
  try{
   const items=await audio.sources.search(k,term,op.signal);
   if(op.signal.aborted||!box.isConnected)return;
   results=items.map(playable);
   box.innerHTML=(k==='歌单曲目'&&items.length?`<small>歌单标注 ${count} 首，当前可读 ${items.length} 首</small>`+btn('batch','加入以下曲目','add','full'):'')+
    items.map((t,i)=>{
     const song=!t.collection&&!t.lrc;
     return '<div class="tm-result">'+btn('hit:'+i,'<span>'+esc(t.name)+'<small>'+esc(t.artist)+(t.duration?' · '+clock(t.duration):'')+'</small></span>'+ic(song?'play':t.lrc?'check':'more',17),'','hit')+
      (song?btn('enqueue:'+i,'',queueItem(t)?'check':'add','ico','加入歌单'):'')+station(t)+'</div>';
    }).join('');
   if(!items.length)box.textContent='没有符合条件的结果。';
  }catch(e){if(!op.signal.aborted)box.textContent=e.message}
 }
 function applyLyrics(raw){
  if(!target||target.id!==track?.id)throw Error('歌曲已切换，请重新选择');
  if(!timedLyrics(raw).length)throw Error('没有有效时间轴，请换一版歌词或导入 LRC');
  const next=target;hide();showLines=true;update(next,{lrc:raw});message('已绑定同步歌词');
 }
 function addSongs(items){
  const list=audio.playlist(),ids=new Set(list.map(t=>t.id)),before=list.length;
  for(const t of items)if(!ids.has(t.id)){list.push(t);ids.add(t.id)}
  if(list.length>256)throw Error('歌单上限 256 首，请分首添加或先移出部分曲目。');
  hide();world=favorites=false;audio.setPlaylist(list);message('歌单新增 '+(list.length-before)+' 首，重复曲目已跳过');
 }
 async function action(a,i){
  if(a==='dismiss')return hide();
  if(a==='music'){hide();return openMusic()}
  if(a==='library'){hide();return openLibrary()}
  if(a==='chat')return closePanel();
  if(a==='bar'||a==='hide'){expanded=false;return audio.setPlayer({topPlayer:!config.topPlayer})}
  if(a==='auto'){
   const enable=!config.autoMusic;
   audio.setPlayer({autoMusic:enable});
   if(enable&&!audio.state().manualQueue)await follow?.();
   return;
  }
  if(a==='follow')return follow?.();
  if(a==='bindings')return openBindings?.();
  if(a==='scene'&&worldRows[i])return playNow(worldRows[i].track,worldRows.map(r=>playable(r.track)));
  if(a==='subtitle')return audio.setPlayer({showLyrics:!config.showLyrics});
  if(a==='expand'){expanded=!expanded;return draw()}
  if(a==='flip'){showLines=!showLines;return draw()}
  if(a==='mixer'){const mix=$('.tm-mix');mix.open=true;mix.scrollIntoView({block:'nearest'});return}
  if(a==='cycle'){const index=(modes.indexOf(config.loopMode)+1)%3;audio.setLoopMode(modes[index]);message(modeNames[index]);return}
  if(a==='stop')return audio.stop();
  if(a==='catalog')return sheet('音频目录',rows(catalog,true)+btn('library','管理资源库','add','full'));
  if(a==='list'&&top)return sheet('歌单',rows(queue)+btn('music','音乐管理','tune','full'));
  if(a==='favorites'||a==='list'||a==='world'){world=a==='world';favorites=a==='favorites';return draw()}
  if(a==='online'||a==='source')return online(i||'网易云');
  if(a==='hit'){
   const t=results[i];if(!t)return;
   if(t.collection)return lookup('歌单曲目',t.collection,t.count);
   if(t.lrc)return applyLyrics(t.lrc);
   return playNow({...queueItem(t),...t});
  }
  if(a==='enqueue'&&results[i])return addSongs([results[i]]);
  if(a==='batch')return addSongs(results);
  if(a==='add')return addSongs([catalog[i]]);
  if(a==='info'){
   const t=(favorites?queue.filter(r=>r.favorite):queue)[i];sheet(t.name,station(t)+btn('remove','移出歌单','','full soft'));target=t;return;
  }
  if(a==='remove'){const id=target.id;hide();audio.removeTrack(id);return}
  if(a==='track'||a==='libraryTrack'){const t=(a==='libraryTrack'?catalog:favorites?queue.filter(r=>r.favorite):queue)[i];return playNow(t)}
  if(a==='play'&&audio.state().loading)return audio.pause();
  if(!track)return top?openMusic():action('catalog');
  if(a==='lrc'){
   sheet('配词 · '+title(),(platform(track)?btn('official','从原平台读取歌词','note','full'):'')+btn('source:歌词','搜索同步歌词','find','full')+'<label>导入 LRC<input type="file" accept=".lrc,.txt"></label><textarea aria-label="逐行歌词" placeholder="[00:00.00] 第一行">'+esc(track.lrc)+'</textarea>'+btn('apply','应用歌词','','primary full'));
   target=track;return;
  }
  if(a==='official'){
   search?.abort();const op=search=new AbortController();
   const raw=await audio.sources.lyrics(target,op.signal);
   if(!op.signal.aborted)applyLyrics(raw);return;
  }
  if(a==='apply')return applyLyrics(modal.querySelector('textarea').value);
  if(a==='like')return update(track,{favorite:!track.favorite});
  if(a==='play'){
   const s=audio.state();if(s.loading||s.playing)return audio.pause();
   if(s.status==='paused'&&s.track)return audio.resume();
   return playNow(track);
  }
  if(a==='at'){const d=pos().duration;if(d>0)return audio.seek(lyric[i].at/d);throw Error('请先播放歌曲')}
  if(a==='prev'||a==='next'){if(!queue.length&&!audio.state().worldQueue)return action('catalog');return a==='prev'?audio.previous():audio.next()}
 }
 function error(e){if(disposed)return;const node=modal.open&&modal.querySelector('[role=status]');if(node)node.textContent=e.message;else message(e.message)}
 root.onclick=e=>{const b=e.target.closest('button[data-a]');if(b)void action(...b.dataset.a.split(':')).catch(error)};
 root.oninput=e=>{if(e.target.matches('.seek')){e.target.dataset.dragging='1';e.target.style.setProperty('--value',e.target.value/10+'%')}};
 root.onchange=async e=>{
  const x=e.target;
  try{
   if(x.matches('.seek')){delete x.dataset.dragging;await audio.seek(Number(x.value)/1000);tick()}
   if(x.files?.[0]){if(x.files[0].size>262144)throw Error('歌词文件过大');const raw=await x.files[0].text();if(x.isConnected)modal.querySelector('textarea').value=raw}
  }catch(e){error(e)}
 };
 modal.oncancel=hide;
 modal.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
 let localVolume=false;
 const unsubscribe=audio.subscribe?.(()=>{if(!localVolume)draw()});
 draw();
 return {refresh:draw,reset(){hide();expanded=false;draw()},dispose(){disposed=true;hide();unsubscribe?.();win.clearInterval(previous);win.clearTimeout(timer);root.remove()}};
}
function mountMusic(document,body,options){
 const root=document.createElement('div');body.append(root);return player(document,root,options);
}
function mountTopPlayer(document,options){
 const root=document.createElement('div');
 const place=()=>{const chat=document.getElementById('chat');if(chat&&root.nextSibling!==chat)chat.before(root)};
 place();const p=player(document,root,{...options,top:true});
 return {chatChanged(){place();p.reset()},dispose:p.dispose};
}

export {mountMusic,mountTopPlayer};

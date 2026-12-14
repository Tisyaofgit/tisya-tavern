
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const e=escapeHTML
const symbols={globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z',forum:'M21 5v10a2 2 0 0 1-2 2H9l-5 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2ZM8 8h9M8 12h6',danmaku:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM7 8h3m3 0h4M7 12h10m-6 4h6',setup:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h5m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm7 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',star:'m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.6-4.5 6.4-.9Z',right:'m9 5 7 7-7 7',back:'m10 5-7 7 7 7M3 12h18',close:'M5 5l14 14M19 5 5 19',play:'M6 4v16l14-8Z',pause:'M7 4v16M17 4v16',restart:'M4 11a8 8 0 1 1 1 5M4 4v7h7',next:'M5 5v14l11-7ZM19 5v14',plus:'M12 4v16M4 12h16',check:'M4 12l5 5L20 6',eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',copy:'M9 9h12v12H9ZM5 15H3V3h12v2',spark:'m12 1 2 8 8 3-8 2-2 8-3-8-8-2 8-3Z'}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${symbols[k]}"/></svg>`
function action(act,text,id='',cls='link',title=''){
 return `<button type="button" data-act="${act}" data-id="${e(id)}" class="${cls}" ${title?`aria-label="${e(title)}" title="${e(title)}"`:''}>${text}</button>`
}
function btn(act,text,id='',cls=''){return action(act,text,id,'btn '+cls)}
const pill=(act,text,id,yes)=>action(act,text,id,'pill'+(yes?' active':''))
const tabNames={forum:'论坛',danmaku:'弹幕',setup:'来源设置'}
const blank=t=>`<div class="blank"><img alt="" src="@@visual/water/jelly.webp@@">${t}</div>`
const key='tisya:audience-preview:4'
let stores=[0,1].map(w=>({settings:seed(w),read:{},stars:[0]}))
let durable=true
try{const old=JSON.parse(localStorage.getItem(key));if(old?.length===2&&old.every(x=>Array.isArray(x.settings?.sources)))stores=old}catch{durable=false}
function persist(){try{localStorage.setItem(key,JSON.stringify(stores));durable=true}catch{durable=false}}
let w=0,round=0,page='forum',thread=null,filter='all',follow=false,position=0,group='all',cursor=15.1,playing=false,hidden=false,raf=0,stamp=0,prev='',draft=null,chosen='',dirty=false,timer,editTab=''
const book=()=>worlds[w], saved=()=>stores[w].settings, store=()=>stores[w]
const source=id=>draft.sources.find(x=>x.id===id)
const current=()=>source(chosen)
const original=id=>profiles.find(x=>x[0]===id)
const label=(id)=>`<span class="label ${id.endsWith('2')?'alt':''}">${e(original(id)[1])}</span>`
function toast(msg){clearTimeout(timer);$('#toast').textContent=msg;timer=setTimeout(()=>$('#toast').textContent='',3000)}
function modal(title,html){let d=$('#popup');d.innerHTML=`<div class="sectionHead"><h2 id="modalTitle">${title}</h2>${action('close',icon('close'),'','star','关闭')}</div>${html}`;if(!d.open)d.showModal();d.scrollTop=0}
function closeModal(){$('#popup').close()}
function topPage(){window.scrollTo(0,0)}
function showHead(){
 document.body.classList.toggle('old',!!w)
 $('#world').value=String(w)
 $('#worldIcon').innerHTML=icon('globe')
 const first=page==='forum',config=page==='setup'
 $('#banner').innerHTML=`<div class="caption">${icon('spark')}　${book().episode}　/　${config?'下一轮':first?'第 '+(round+1)+' 轮':'片段回放'}</div><h1>${config?'谁在看，知道多少':first?(w?'桥西茶话':'场外热议'):book().scene}</h1><div class="lead">${config?'逐组设置口吻、知情范围和条数。':first?(round?book().next:book().intro):'拖动进度，回看各组的弹幕。'}</div>`
 $('#nav').innerHTML=Object.entries(tabNames).map(([k,v])=>action('go',icon(k)+v,k,k===page?'active':'')).join('')
}
function go(next){
 if(page===next)return
 pause();page=next;thread=null
 if(page==='setup'&&!draft){draft=copy(saved());chosen=draft.sources[0]?.id||''}
 render();topPage()
}
function render(){
 showHead()
 if(page==='forum')forumPage()
 else if(page==='danmaku')danPage()
 else configPage()
}
const data=()=>historyData[w].map(([id,name,title,body,posts],index)=>({id,name,title,body,index,posts:index===0&&round?[...posts,...later[w]]:posts}))
function star(i){const yes=store().stars.includes(i);return action('star',icon('star'),i,'star'+(yes?' on':''),yes?'取消追帖':'追帖')}
function side(){
 const all=data()
 return `<aside><div class="sheet cover"><div class="spread"><span>${icon('danmaku')}　同场回放</span><span>00:24</span></div><h2>${book().scene}</h2><p>${w?'当时桥上看得清吗？':'一个镜头，两种听法。'}</p>${action('go',icon('play')+' 看当时的弹幕','danmaku')}</div>
 <div class="panel"><div class="sectionHead"><h3>帖子来源</h3>${action('go',icon('setup')+' 设置','setup')}</div>
 ${[...new Set(all.map(x=>x.id))].map(id=>{
 const group=all.filter(p=>p.id===id),n=group.reduce((a,p)=>a+p.posts.length,0)
 return `<div class="sourceStat"><div class="spread">${label(id)}<small>${group.length} 帖 · ${n} 回</small></div><div class="bar ${id==='F2'?'alt':''}"><i style="width:${100*n/all.reduce((a,p)=>a+p.posts.length,0)}%"></i></div></div>`}).join('')}
 <p class="footnote sep">${round?'公告已发，第一篇原帖下多了一条回复。早先的判断仍然保留。':'每组只看当时获准的材料。切到下一轮，看看公告发出后谁回了旧帖。'}</p></div>
 <p class="footnote">这里是已收录的样例。修改下一轮来源会保留历史帖子和弹幕。</p></aside>`
}
function forumPage(){
 const all=data()
 let inside=''
 if(thread!==null){
  const p=all[thread],rows=[[p.name,p.body],...p.posts]
  inside=`<div class="toolbar">${action('back',icon('back')+' 返回帖子')}<div class="row">${label(p.id)}${star(thread)}</div></div><div>${rows.map(([author,body,q],j)=>`<article class="floor" id="f${j+1}"><div class="postline">${body?`<span class="headicon c${j%4}">${author[0]}</span><b>${author}</b>${author===p.name?'<span class="label">楼主</span>':''}`:''}<time>${j===7?'第 2 轮 · ':''}${j+1} 楼</time></div>${j===0?`<h2>${p.title}</h2>`:''}
  ${q?action('jump',`回复 ${q} 楼　${rows[q-1][1]||'该层已删除'}`,q,'quote'):''}<p>${body||'<small>该层已删除</small>'}</p></article>`).join('')}</div><div class="toolbar">${action('back',icon('back')+' 返回帖子')}${action('round',round?'回到上一轮':'下一轮 · 新公告'+icon('right'))}</div>`
 }else{
 const items=all.filter(p=>(filter==='all'||p.id===filter)&&(!follow||store().stars.includes(p.index)))
 inside=`<div class="toolbar"><div class="navs">${pill('filter','全部 '+all.length,'all',filter==='all')}${[...new Set(all.map(x=>x.id))].map(id=>pill('filter',original(id)[1],id,filter===id)).join('')}</div>${action('follow',icon('star')+' 追帖','',follow?'pill active':'link')}</div><div>${items.map(p=>{
  const n=p.posts.length,last=p.posts[n-1],unread=Math.max(0,n-(store().read[p.index]??Math.max(0,n-(p.index===0?2+round:p.index===1?1:0))))
  return `<article class="thread" data-open="${p.index}"><div class="postline">${label(p.id)} <span>${p.name}</span><time>${w?'戌时':round&&p.index===0?'21:26':'21:'+String(18-p.index*2).padStart(2,'0')}</time>${star(p.index)}</div>
  <h2>${action('open',p.title,p.index,'')}</h2><p>${p.body}</p><div class="last"><span>${last?`<b>${last[0]}</b>　${last[1]}`:'等第一条回复'}</span><span>${icon('forum')} ${n}</span>${unread?`<span class="dot">${unread} 新</span>`:''}</div></article>`
 }).join('')||blank('这个来源下还没有追踪的帖子。<br>点帖子旁的星星就能追帖。')}</div>`
 }
 $('#app').innerHTML=`<div class="grid"><div><div class="sectionHead"><h3>${thread===null?'帖子列表':'楼内回复'}</h3>${action('round',round?icon('back')+' 回到第一轮':'下一轮 · 新公告 '+icon('right'))}</div><div class="sheet">${inside}</div></div>${side()}</div>`
}
function openThread(i){position=window.scrollY;thread=i;store().read[i]=Math.max(store().read[i]||0,data()[i].posts.length);persist();forumPage();showFeed()}
function showFeed(){window.scrollTo(0,Math.max(0,$('nav').getBoundingClientRect().top+window.scrollY-8))}
function jump(n){const floor=$('#f'+n);if(!floor)return;floor.scrollIntoView({block:'center'});floor.classList.add('mark');setTimeout(()=>floor.classList.remove('mark'),1900)}


function reaction(s,rows){
 const responses=w?{
  '幕后记录':'船舱里那位总该露面了吧？','角色心声':'他数到十，灯灭了。','私信':'纸条上说的原来是这一刻。',L3:'灯灭是暗号，接的谁？',L2:'十根引线系一块，怪不得！',L1:'这批油是哪家供的？',
  live:'有人看清桥那一头了吗？',old:'上元前夜也有青光。',notice:'告示说渡船要绕行！'
 }:{
  '幕后记录':'原来调音台这时就切了返听。','角色心声':'她还在心里数拍子，没乱。','私信':'那句「我来接」这下对上了。',L3:'她俩约好换声部的事，终于用上了？',L2:'排练两次杂音，怎么还没修好？',L1:'她一直用左耳，盯左边！',
  live:at<10?'她在招人吗？':'递出去的是耳返吧？',old:'上场这段本来就有两个人唱。',notice:'公告只说换设备，没提谁在唱。'
 }
 const has=key=>rows.some(m=>m.level===key)
 const topic=['幕后记录','私信','角色心声','L3','L2','L1'].find(has)||(rows.some(m=>m.channel===1)?'notice':rows.some(m=>m.channel===2)?'old':'live')
 const a=aim(s),txt=responses[topic]
 if(!a.valid||!a.n&&!a.r&&!a.d)return ''
 return `<div class="sep"><small>${s.type==='forum'?(a.n?'帖子标题':'楼内回复'):'弹幕'}示意 · ${e(s.name)} · 预写样例</small><p class="quote">${txt}</p></div>`
}
const time=t=>'00:'+String(Math.floor(t)).padStart(2,'0')
function pause(){playing=false;cancelAnimationFrame(raf);if($('#play')&&page==='danmaku')paint()}
function play(){
 if(playing)return pause()
 if(cursor>=24)cursor=0
 playing=true;stamp=performance.now()
 tick(stamp)
}
function tick(now){
 if(!playing||page!=='danmaku')return
 cursor=Math.min(24,cursor+Math.max(0,now-stamp)/1000);stamp=now
 if(cursor>=24)pause()
 paint()
 if(playing)raf=requestAnimationFrame(tick)
}
function seek(t){cursor=Math.min(24,Math.max(0,t));paint()}
const released=(items,t,chosen)=>items.filter(([at,id])=>at<=t&&(chosen==='all'||chosen===id))
function paint(){
 const list=released(streams[w],cursor,group)
 const key=[w,group,hidden,list.length,Math.min(4,Math.floor(cursor/5)),playing].join('|')
 const lanes=$('#lanes')
 if(!lanes)return
 if(key!==prev){
  prev=key
  $('#play').innerHTML=icon(playing?'pause':'play')
  $('#play').setAttribute('aria-label',playing?'暂停':'播放')
  $('#caption').textContent=book().captions[Math.min(4,Math.floor(cursor/5))]
  $('#cnt').textContent='已播 '+list.length+' 条'
  $('#lines').innerHTML=hidden?blank('弹幕已收起，播放进度不变。'):list.slice().reverse().map(([t,id,msg])=>action('seek',`<span class="timecode">${time(t)}</span>${label(id)}<span>${msg}</span>`,t,'')).join('')||blank('这个时点还没有弹幕。')
  lanes.innerHTML=hidden?'':list.map(([t,id,msg],idx)=>`<div data-at="${t}" class="fly ${id==='D2'?'alt':''}" style="top:${18+idx%5*11}%"><span>${original(id)[1]}</span>${msg}</div>`).join('')
  const width=$('#scene').clientWidth
  for(const el of lanes.children){
   el._width=el.offsetWidth
   el._stage=width
  }
 }
 $('#scrub').value=cursor
 $('#timer').textContent=time(cursor)+' / 00:24'
 for(const el of lanes.children){
  const progress=(cursor-Number(el.dataset.at))/6.3
  const offset=(el._stage-15)*(1-progress)-el._width*progress
  const x=playing?offset:Math.max(12,Math.min(offset,el._stage-el._width-12))
  el.style.transform='translate3d('+x+'px,0,0)'
  el.style.visibility=progress>=1||(!playing&&progress>0.9)?'hidden':'visible'
 }
}
function danPage(){
 const list=streams[w],ids=[...new Set(list.map(x=>x[1]))]
 prev=''
 $('#app').innerHTML=`<div class="grid"><div class="sheet">
 <div class="toolbar"><div class="navs">${pill('group','全部', 'all',group==='all')}${ids.map(id=>pill('group',original(id)[1],id,group===id)).join('')}</div>${action('hide',icon('eye')+(hidden?'展开':'收起'))}</div>
 <div class="scene" id="scene"><div class="beams"></div><div class="spread"><span>${icon('spark')}　${w?'桥头':'舞台全景'} · 模拟回放</span><span id="cnt"></span></div><div id="lanes" aria-hidden="true"></div><h3 id="caption"></h3></div>
 <div class="playbar"><button id="play" data-act="play" aria-label="播放"></button>${action('replay',icon('restart'),'','','重播')}<input id="scrub" type="range" min="0" max="24" step="0.1" aria-label="播放进度"><span id="timer"></span>${action('next',icon('next'),'','','下一段')}</div>
 <div id="lines" class="livefeed"></div></div>
 <aside><div class="panel"><div class="sectionHead"><h3>弹幕来源</h3>${action('go',icon('setup')+' 设置','setup')}</div>${ids.map(id=>`<div class="sourceStat"> <div class="spread">${label(id)}<small>${list.filter(x=>x[1]===id).length} 条</small></div><p class="footnote" style="margin-top:6px">${original(id)[4]} · ${original(id)[6].map(i=>book().channels[i]).join('、')}</p></div>`).join('')}<div class="footnote sep">只显示已播放到的弹幕。点下方任意一条，可以回看它出现的时刻。</div></div>
 <div class="panel"><h3>按正文段落回看</h3><div class="navs sep">${book().captions.map((_,i)=>pill('seek','第 '+(i+1)+' 段',i*5,false)).join('')}</div><p class="footnote" style="margin-top:10px">这段样例用五个段落模拟片段进度。</p></div></aside></div>`
 $('#scrub').oninput=ev=>{pause();seek(+ev.target.value)}
 paint()
}
window.addEventListener('resize',()=>{if(page==='danmaku'){prev='';paint()}})


const captions={identity:'观众身份',style:'来源画风',voice:'口吻',focus:'关注重点',layout:'排版画风',access:'知情范围',output:'产量与长度'}
const outputKeys=['posts','replies','distribution','postMin','postMax','replyMin','replyMax','count','min','max','show','showReplies']
const partKeys=k=>k==='output'?outputKeys:k==='access'?['channels','levels','mode']:[k]
const partValue=(x,k)=>Object.fromEntries(partKeys(k).map(a=>[a,copy(x[a])]))
const num=(key,title,placeholder='')=>`<label class="field">${title}<input type="number" inputmode="numeric" min="0" step="1" data-number="${key}" value="${current()[key]??''}" placeholder="${placeholder}"></label>`
const bounds=(lo,hi,title)=>`<div class="field">${title}<div class="range">${num(lo,'','不限')}<small>至</small>${num(hi,'','上限')}</div></div>`
const toggle=(act,on,id,title)=>`<label class="toggle"><input type="checkbox" role="switch" data-toggle="${act}" data-id="${id}" ${on?'checked':''} aria-label="${title}">${act==='single'?(on?'已启用':'已停用'):''}</label>`
function refButton(k){
 const x=current()
 return action('part',(x.refs[k]?e(x.refs[k])+' · ':'')+'引用 / 登记',k)
}
function typePanel(type){
 return `<div class="sheet"><div class="sectionHead"><h3>${icon(type)} ${tabNames[type]}</h3>${toggle('area',draft[type],type,tabNames[type]+'独立开关')}</div>
 ${draft.sources.filter(x=>x.type===type).map(x=>action('choose',`<span><b>${e(x.name)||'未命名'}</b><small>${x.id} · ${!draft[type]?'区块已关闭':!x.enabled?'已停用':accessLabel(x)}</small></span>${icon('right')}`,x.id,'sourceRow'+(x.id===chosen?' active':''))).join('')}
 ${action('add',icon('plus')+' 添加来源',type)}</div>`
}
function accessPanel(x){
 return `<section id="access"><div class="sectionHead"><h3>${icon('eye')} 知情范围</h3>${refButton('access')}</div>
 <div class="checks">${[['public','仅公开'],['levels','指定秘密层级'],['all','全知']].map(([m,t])=>`<label><input type="radio" name="visibility" data-mode="${m}" ${x.mode===m?'checked':''}>${t}</label>`).join('')}</div>
 ${x.mode==='all'?'<div class="notice">预览暂按全知包含私密材料处理。仅此来源可知本分支截至当前的全部已发生信息，含 L1–L3 秘密、角色心声、私信和幕后记录。不会转授给其他来源或局内角色。</div>':`<small>可看的公开渠道</small>
 <div class="checks">${book().channels.map((v,i)=>`<label><input type="checkbox" data-list="channels" value="${i}" ${x.channels.includes(i)?'checked':''}>${v}</label>`).join('')}</div>
 ${x.mode==='levels'?`<small>额外开放的秘密级别，可多选，级别之间不连带</small><div class="checks">${tiers.map(l=>`<label><input type="checkbox" data-list="levels" value="${l}" ${x.levels.includes(l)?'checked':''}>${l}</label>`).join('')}</div><p class="footnote">无级别的私信、角色心声和幕后记录仍然关闭。</p>`:''}`}
 <div class="previewList"><div class="spread"><b>此刻能看到什么</b><select id="at" aria-label="样例时点"><option value="7">第 1 轮 · 07 秒</option><option value="16">第 1 轮 · 16 秒</option><option value="24">第 1 轮 · 结束</option><option value="25">第 2 轮 · 公告后</option></select></div><div id="evidence"></div><div id="sample"></div></div>
 <p class="footnote" style="margin-top:9px">授权只给这一组。各组随正文一次生成，模型仍可能串用信息。</p></section>`
}
function outputPanel(x){
 const forum=x.type==='forum',olds=data().filter(p=>p.id===x.id)
 return `<section><div class="sectionHead"><h3>产量与长度</h3>${refButton('output')}</div>
 ${forum?`<div class="grid3">${num('posts','每轮新帖') }${num('replies','回帖数')}<label class="field wide">回帖分配<select data-field="distribution"><option value="per_post">每帖分别计算</option><option value="total" ${x.distribution==='total'?'selected':''}>本轮合计</option></select></label></div>
 <div class="grid2" style="margin-top:12px">${bounds('postMin','postMax','主帖字数')}${bounds('replyMin','replyMax','单条回帖字数')}</div>
 ${olds.length?`<details ${x.targets.length?'open':''}><summary>续接旧帖 · 已选 <span id="targets">${x.targets.length}</span> 篇</summary><div class="checks">${olds.map(p=>`<label><input type="checkbox" data-list="targets" value="${p.index}" ${x.targets.includes(p.index)?'checked':''}>${p.title}</label>`).join('')}</div><small>新帖设成 0 也可以只回旧帖。</small></details>`:''}`:
 `<div class="grid2">${num('count','每轮弹幕条数')}${bounds('min','max','单条弹幕字数')}</div>`}
 <div id="calc"></div><div class="grid2" style="margin-top:13px">${num('show',forum?'主帖显示上限':'弹幕显示上限')}${forum?num('showReplies','每帖回复显示上限'):''}</div>
 <p class="footnote" style="margin-top:8px">生成数填 0 就停发。显示上限填 0 只隐藏该项，历史保留。字数按单条可见内容计算。</p></section>`
}
let at=16
function configPage(){
 const x=current()
 $('#app').innerHTML=`<div class="summary" id="summary"></div><div class="config"><aside id="areas">${typePanel('forum')}${typePanel('danmaku')}</aside><div style="min-width:0">${x?`<div class="panel edit" id="editor">
 <div class="sectionHead"><h2>${tabNames[x.type]} <small>／ ${x.id}</small></h2>${toggle('single',x.enabled,x.id,'启用当前来源')}</div>
 <div class="grid2"><label class="field">来源名称<input data-field="name" value="${e(x.name)}" maxlength="40"></label><label class="field">一句话说明<input data-field="about" value="${e(x.about)}" placeholder="选填"></label></div>
 <div class="spread" style="margin-top:8px"><small>${x.origin?'来自 '+e(draft.templates.find(s=>s.id===x.origin)?.name||'已移除模板')+' · v1':'本世界自定义'}${x.local?' · 已修改':''}</small>${action('duplicate',icon('copy')+' 复制来源')}</div>
 ${accessPanel(x)}${outputPanel(x)}
 <section><div class="sectionHead"><h3>观众与表达</h3></div><div class="grid2">${['identity','voice','style','focus','layout'].map(k=>`<div class="part wide"><div class="spread"><b class="field">${captions[k]}</b>${refButton(k)}</div><label class="field"><textarea data-field="${k}" aria-label="${captions[k]}" rows="2">${e(x[k])}</textarea></label></div>`).join('')}</div></section>
 <div class="toolbar sep">${btn('register','登记为世界模板')}${btn('remove','移除此来源','','danger')}</div></div>`:`<div class="panel">${blank('在论坛或弹幕下添加第一个来源。')}</div>`}
 <div class="save"><small id="status"></small>${btn('cancel','撤销修改')}${btn('save',icon('check')+' 保存设置','','primary')}</div></div></div>`
 if(x){$('#at').value=at;$$('.range input').forEach((a,i)=>a.setAttribute('aria-label',a.closest('.field:has(.range)')?.firstChild.textContent+(i%2?'上限':'下限')))}
 refresh()
}
function calcText(x,a){
 if(!a.valid)return '请补齐来源名称、数量、字数上限和授权级别，最少字数不能大于最多。'
 if(!draft[x.type]||!x.enabled)return '当前已停用，不参加下一轮生成。'
 if(x.type==='forum'){
  if(!a.total)return '没有回帖对象，本轮不生成。可选择要续的旧帖。'
  return `${a.n} 篇新帖 + ${x.targets.length} 篇旧帖，${x.distribution==='total'?'本轮共 '+a.r+' 条回帖':a.total+' 帖 × '+x.replies+' 条 = '+a.r+' 条回帖'}`
 }
 return a.d+' 条弹幕，预计 '+a.min+'–'+a.max+' 字'
}
function refresh(){
 const x=current(),s=collect(draft,materials(w),scopeAt(w,at)),c=s.counts
 $('#summary').innerHTML=`<div><div class="total"><span><b>${c.n}</b>篇主帖</span><span><b>${c.r}</b>条回帖</span><span><b>${c.d}</b>条弹幕</span></div><small>当前时点可生成 · 正文外约 ${c.min}–${c.max} 字${s.diagnostic.noEvidence?' · '+s.diagnostic.noEvidence+' 组缺材料':''}</small></div>${action('review','核对各组 '+icon('right'))}`
 $('#status').textContent=dirty?'尚未保存':durable?'仅保存到本机样例':'仅本次预览有效'
 if(!x)return
 $('#calc').textContent=calcText(x,aim(x,draft[x.type]))
 const allowed=accessible(x,w,at)
 $('#evidence').innerHTML=!draft[x.type]||!x.enabled?'来源已停用':allowed.map(m=>`<div style="margin-top:6px"><span class="label ${m.level?'alt':''}">${m.level||book().channels[m.channel]}</span>${m.text}</div>`).join('')||'没有获准材料，本组跳过。'
 $('#sample').innerHTML=draft[x.type]&&x.enabled&&allowed.length?reaction(x,allowed):''
 if($('#targets'))$('#targets').textContent=x.targets.length
}
function choose(id){chosen=id;configPage();if(innerWidth<811&&current())$('#editor').scrollIntoView({block:'start'})}
function changed(part){
 dirty=true
 if(current()&&part){current().local=true;delete current().refs[part]}
}
function redraw(){
 const y=window.scrollY
 configPage();window.scrollTo(0,y)
}
function review(){
 const {counts,diagnostic,results,evidence}=collect(draft,materials(w),scopeAt(w,at))
 modal('各组本轮目标',`<p class="footnote">${at===25?'第二轮公告后':'第一轮 '+at+' 秒'} · 获准材料去重后共 ${evidence.length} 条，随正文一次生成。这里展示样例配置。</p>
 ${draft.sources.map(x=>{
  const a=results.find(y=>y.id===x.id)
  return `<div class="line"><div class="spread"><b>${x.id}　${e(x.name)}</b><small>${accessLabel(x)}</small></div><p>${!a?(!x.enabled||!draft[x.type]?'已停用':!aim(x).valid?'待配置':!accessible(x,w,at).length?'没有可用材料':'本轮不生成'):x.type==='forum'?a.n+' 篇主帖，'+a.r+' 条回帖':a.d+' 条弹幕'}</p>
  ${a?`<p class="footnote">${e(x.identity)} · ${e(x.voice)}<br>${e(x.style)} · 关注${e(x.focus)}<br>允许引用 ${a.allowed.join('、')}<br>最多显示 ${x.type==='forum'?x.show+' 帖，每帖 '+x.showReplies+' 回':x.show+' 条'}</p>`:''}</div>`
 }).join('')}
 <details><summary>核对材料编号</summary>${evidence.map(m=>`<p class="footnote">${m.short} · ${m.level||'公开'}　${m.text}</p>`).join('')}</details>
 <div class="footnote">目标合计 ${counts.n} 帖、${counts.r} 回、${counts.d} 条弹幕。缺材料 ${diagnostic.noEvidence} 组，待配置 ${diagnostic.invalid} 组。</div>`)
}


let pendingType='',pendingPart='',pendingWorld=0
function chooseTemplate(type){
 pendingType=type
 modal('添加'+tabNames[type]+'来源',`<p class="footnote">复制画风、渠道和数量。新来源默认仅公开，秘密需单独授权。</p>
 ${draft.templates.filter(x=>x.type===type).map(x=>action('from',`<b>${e(x.name)} <small>${x.id} · v1</small></b><small>${e(x.identity)} · ${e(x.voice)}</small>`,x.id,'choice')).join('')}
 ${btn('from',icon('plus')+' 从空白新建','','primary')}`)
}
function addSource(t,isCopy=false){
 const id=(pendingType==='forum'?'F':'D')+(++draft.serial)
 const x=t?copy(t):template([id,'自定义来源','','','','',[0]])
 Object.assign(x,{id,name:x.name+(isCopy?' · 副本':''),origin:t?(isCopy?t.origin:t.id):'',enabled:true,mode:'public',levels:[],targets:[],local:isCopy})
 delete x.refs.access
 draft.sources.push(x);closeModal();changed();choose(id)
}
function registerTitle(k){
 pendingPart=k
 const x=current()
 modal(k?'登记'+captions[k]:'登记来源模板',`<p class="footnote">仅在「${book().name}」中使用。${k==='access'?'登记范围供手动引用，启用前会显示授权内容。':k?'引用后仍可单独改写。':'不复制秘密权限、历史楼层和材料原文。'}</p>
 <label class="field">登记名称<input maxlength="40" id="regname" value="${e(x.name+(k?' · '+captions[k]:''))}"></label>
 <div class="actions">${btn('close','取消')}${btn('commitReg','登记到本世界','','primary')}</div>`)
}
function registerNow(){
 const name=$('#regname').value.trim(),x=current(),k=pendingPart
 if(!name){$('#regname').focus();return}
 const id='R'+(++draft.serial)
 if(k){
  draft.parts.push({id,k,type:x.type,name,values:partValue(x,k)})
  x.refs[k]=name+' v1'
 }else{
  const t=copy(x)
  Object.assign(t,{id,origin:id,name,mode:'public',levels:[],targets:[],local:false})
  delete t.refs.access
  draft.templates.push(t);x.origin=id;x.local=false
 }
 closeModal();changed();redraw();toast('已登记到当前草稿，保存后可复用')
}
function candidates(k){
 return [...draft.parts.filter(y=>y.k===k&&(k!=='output'||y.type===current().type)),
 ...draft.templates.filter(t=>k!=='output'||t.type===current().type).map(t=>({id:t.id,k,name:t.name,values:partValue(t,k)}))]
}
function parts(k){
 pendingPart=k
 modal('引用'+captions[k],`<div class="spread"><small>仅替换当前这一项</small>${btn('newPart','登记当前值')}</div>${candidates(k).map(p=>action('usePart',`<b>${e(p.name)} <small>${p.id} · v1</small></b>
 <small>${k==='access'?accessLabel(p.values)+' · '+p.values.channels.map(i=>book().channels[i]).join('、'):k==='output'?current().type==='forum'?p.values.posts+' 帖，'+(p.values.distribution==='total'?'全轮':'每帖')+p.values.replies+' 回':p.values.count+' 条，'+(p.values.min??'不限')+'–'+p.values.max+' 字':e(p.values[k])}</small>`,p.id,'choice')).join('')}`)
}
function save(){
 const x=draft.sources.find(x=>!aim(x).valid)
 if(x){choose(x.id);toast('请检查 '+x.id+' 的数量、名称和知情范围');return}
 store().settings=copy(draft);dirty=false;persist();refresh()
 toast(durable?'本世界设置已保存，历史样例保持原样':'当前浏览器未提供本地存储，设置仅本页有效')
}
function switchWorld(id){
 w=id;round=0;thread=null;page='forum';follow=false;filter=group='all';cursor=15.1;at=16;hidden=false;draft=null;chosen='';dirty=false;pause();render();topPage()
}
$('#world').onchange=ev=>{
 pendingWorld=+ev.target.value
 if(dirty){ev.target.value=w;modal('切换世界',`<p>本世界有未保存的来源设置。</p><div class="actions">${btn('close','返回')}${btn('discardSwitch','放弃后切换')}${btn('saveSwitch','保存并切换','','primary')}</div>`);return}
 switchWorld(pendingWorld)
}
const acts={
 go,open:i=>openThread(+i),back:()=>{thread=null;forumPage();window.scrollTo(0,position)},
 star:i=>{const id=+i,arr=store().stars;store().stars=arr.includes(id)?arr.filter(x=>x!==id):arr.concat(id);persist();forumPage();toast(store().stars.includes(id)?'已追帖':'已取消追帖')},
 follow:()=>{follow=!follow;forumPage()},filter:id=>{filter=id;forumPage()},
 jump:n=>jump(+n),round:()=>{round=1-round;if(thread!==null)store().read[thread]=Math.max(store().read[thread]||0,data()[thread].posts.length);persist();render();if(round&&thread===0)jump(8);else topPage()},
 group:id=>{group=id;danPage()},play,replay:()=>{pause();seek(0);play()},next:()=>{pause();seek(Math.floor(cursor/5)*5+5)},seek:t=>{pause();seek(+t)},hide:()=>{hidden=!hidden;paint()},
 choose,add:chooseTemplate,from:id=>addSource(draft.templates.find(t=>t.id===id)),
 duplicate:()=>{pendingType=current().type;addSource(current(),true)},
 remove:()=>modal('移除当前来源',`<p>移除「${e(current().name)}」的下一轮设置，保留已收录内容和登记过的模板。</p><div class="actions">${btn('close','取消')}${btn('doRemove','确认移除','','danger')}</div>`),
 doRemove:()=>{draft.sources=draft.sources.filter(s=>s.id!==chosen);changed();closeModal();choose(draft.sources[0]?.id||'')},
 review,close:closeModal,register:()=>registerTitle(''),commitReg:registerNow,part:parts,newPart:()=>registerTitle(pendingPart),
 usePart:id=>{const k=pendingPart,p=candidates(k).find(x=>x.id===id),x=current();Object.assign(x,copy(p.values));changed(k);x.refs[k]=p.name+' v1';closeModal();redraw()},
 save,cancel:()=>{draft=copy(saved());if(!current())chosen=draft.sources[0]?.id||'';dirty=false;redraw();toast('已恢复上一次保存的设置')},
 saveSwitch:()=>{closeModal();save();if(!dirty)switchWorld(pendingWorld)},
 discardSwitch:()=>{closeModal();switchWorld(pendingWorld)},
 reset:()=>modal('重置「'+book().name+'」',`<p>将清除本世界的预览设置、登记模板、追帖与阅读进度。</p><div class="actions">${btn('close','取消')}${btn('doReset','重置样例','','danger')}</div>`),
 doReset:()=>{stores[w]={settings:seed(w),read:{},stars:[0]};persist();closeModal();switchWorld(w)}
}
document.addEventListener('click',ev=>{
 const a=ev.target.closest('[data-act]')
 if(a){acts[a.dataset.act]?.(a.dataset.id);return}
 const t=ev.target.closest('[data-open]')
 if(t)openThread(+t.dataset.open)
})
document.addEventListener('input',ev=>{
 if(page!=='setup')return
 const el=ev.target,{number,field}=el.dataset
 if(!field&&!number)return
 const x=current(),k=number||field
 x[k]=number?(el.value===''?null:el.valueAsNumber):el.value
 const part=outputKeys.includes(k)?'output':k
 changed(part)
 if(k==='name')$('#areas').innerHTML=typePanel('forum')+typePanel('danmaku')
 const b=$('[data-act="part"][data-id="'+part+'"]')
 if(b)b.textContent='引用 / 登记'
 refresh()
})
document.addEventListener('change',ev=>{
 if(page!=='setup')return
 const el=ev.target,{toggle,id,mode,list}=el.dataset,x=current()
 if(toggle){
  if(toggle==='area')draft[id]=el.checked
  else x.enabled=el.checked
  changed();redraw()
 }else if(mode){
  x.mode=mode;x.levels=[];changed('access');redraw()
 }else if(list){
  const v=list==='levels'?el.value:+el.value
  x[list]=el.checked?[...new Set([...x[list],v])]:x[list].filter(a=>a!==v)
  const k=list==='targets'?'output':'access';changed(k)
  $('[data-act="part"][data-id="'+k+'"]').textContent='引用 / 登记'
  $('#areas').innerHTML=typePanel('forum')+typePanel('danmaku');refresh()
 }else if(el.id==='at'){at=+el.value;refresh()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&!$('#popup').open&&page==='forum'&&thread!==null)acts.back()
})
render()

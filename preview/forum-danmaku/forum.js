// Local interactions in the isolated review. Stable references never contain text.
function social() {
  return store().interaction ??= { sequence: 0, entries: [], ballots: {} }
}
const groupsForSharing = () => saved().forum ? saved().sources.filter(s => s.type === 'forum' && s.enabled) : []
const forumSource = id => groupsForSharing().find(s => s.id === id)
const sourceTitle = id => original(id)?.[1] || saved().sources.find(s => s.id === id)?.name || '已移除来源'
const forumTag = id => `<span class="label ${id==='F2'?'alt':''}">${e(sourceTitle(id))}</span>`
const shortText = (text,n=68) => Array.from(text).slice(0,n).join('') + (Array.from(text).length>n?'…':'')
const currentActor = () => store().persona?.trim() || (w ? '云笙' : '林夏')
function myPersona(){
  const world=w
  modal('我的身份',`<form id="personaForm">
    <label class="field">${e(book().name)} · 当前署名<input id="myName" required maxlength="24" value="${e(currentActor())}"></label>
    <p class="footnote">在样稿中模拟切换当前身份。已有发言保留当时的署名，其他世界不受影响。</p>
    <div class="actions">${btn('close','取消')}<button class="btn primary" type="submit" id="saveName">保存身份</button></div>
  </form>`)
  $('#personaForm').onsubmit=ev=>{
    ev.preventDefault()
    const name=$('#myName').value.trim()
    if(!name||name==='匿名观众'||world!==w){toast('请填写本世界的个人署名');return}
    store().persona=name
    persist();closeModal();forumPage()
    toast(durable?'已更新当前身份':'仅当前页面有效')
  }
}
const viewingAt = turn => turn ? 25 : 24
const forumTime = turn => turn ? '第 2 轮' : '第 1 轮'
const votesAt = id => social().ballots[id]?.[round] ?? social().ballots[id]?.[0] ?? 0
const permittedIds = (id,turn) => {
  const src=forumSource(id)
  return src ? accessible(src,w,viewingAt(turn)).map(m=>m.id) : []
}
function canCarry(sourceId, evidence, turn) {
  if(!evidence?.length || !forumSource(sourceId)) return false
  const valid=new Set(permittedIds(sourceId,turn))
  return evidence.every(id=>valid.has(id))
}
function samplePost([id,name,title,body,replies],index) {
  const material = materials(w)
  const channels = !w && index===3 ? [0,2] : [0]
  const proof=material.filter(m=>m.kind==='public' && channels.includes(m.channel)).map(m=>m.id)
  const rows=[[name,body],...replies].map(([author,text,parent],i)=>({
    key:index+'-b'+(i+1),number:i+1,author,text,turn:0,proof,
    parent:parent ? index+'-b'+parent : null,deleted:!text,
    up:i===0?[28,46,32,18,13,5][index]:[0,9,17,23,0,5,8][i]??0,
    down:i===0?[2,5,1,0,1,0][index]:[0,1,0,0,0,0,1][i]??0
  }))
  return {index,id,title,name,body,rows,turn:0}
}
function projectForum() {
  const all=historyData[w].map(samplePost)
  const byPost=new Map(all.map(p=>[p.index,p])), byLine=new Map()
  const register=(post,row)=>byLine.set(row.key,{post,row})
  for(const p of all) for(const row of p.rows) register(p,row)
  const entries=social().entries
  for(let turn=0;turn<=round;turn++){
    if(turn===1) {
      const p=all[0], [author,text]=later[w][0]
      const row={key:'0-next',number:p.rows.length+1,turn,author,text,parent:p.rows[0].key,
        proof:materials(w).filter(m=>m.channel===1||m.channel===0).map(m=>m.id),up:3,down:0}
      p.rows.push(row)
      register(p,row)
    }
    for(const item of entries) {
      if(item.turn!==turn || !Number.isSafeInteger(item.serial) || item.serial<=0) continue
      const origin=byLine.get(item.target)
      if(!origin) continue
      const ownKey='r'+item.serial
      const shared=item.type==='forward'
      if(!shared && item.type!=='comment')continue
      const source=shared ? item.destination : origin.post.id
      const deleted=item.deletedAt!=null && item.deletedAt<=round
      const proof=Array.isArray(item.proof) ? item.proof : []
      const valid=canCarry(source,proof,turn)
      // Replies keep their place when a parent is deleted. Reposts never copy its text.
      const restricted=!valid || origin.row.restricted ||
        (shared && (origin.row.deleted || !canCarry(origin.post.id,origin.row.proof,turn) ||
        !canCarry(source,origin.row.proof,turn)))
      const row={key:ownKey,author:item.actor==='role'&&item.authorName?item.authorName:'匿名观众',turn,
        anonymous:item.actor!=='role'||!item.authorName,
        text:deleted||restricted?'':item.text,deleted,restricted,own:true,proof,up:0,down:0,
        parent:shared ? null : item.target}
      if(shared) {
        if(restricted || deleted)continue
        const index=100+item.serial
        row.number=1
        row.forward=origin
        const post={index,id:source,title:'转发 · '+shortText(origin.post.title,42),name:row.author,
          body:row.text,turn,rows:[row],own:true}
        origin.row.shares=(origin.row.shares||0)+1
        all.push(post);byPost.set(index,post);register(post,row)
      } else {
        const p=origin.post
        row.number=p.rows.length+1
        p.rows.push(row);register(p,row)
        p.lastTurn=turn
      }
    }
  }
  // Flatten the layout at one indent but preserve the exact parent at any depth.
  for(const p of all) {
    const root=p.rows[0],groups=new Map()
    p.groups=[]
    for(const row of p.rows.slice(1)) {
      const parent=byLine.get(row.parent)?.row
      const group=parent && parent!==root ? groups.get(parent.key) : null
      if(group) {
        group.children.push(row);groups.set(row.key,group)
      }else{
        const g={row,children:[]}
        p.groups.push(g);groups.set(row.key,g)
      }
    }
    p.posts=p.rows.slice(1).filter(r=>!r.restricted)
    p.latest=p.posts.findLast(r=>!r.deleted)
  }
  return {all,byPost,byLine}
}
function data(){return projectForum().all}
let forumView, writing=null, returnStack=[]
const folded=new Set()
function lineTitle(row){
  return row.restricted?'该层当前不可见':row.deleted?'该层已删除':row.author
}
function sourceExcerpt(row){
  return row.deleted||row.restricted?lineTitle(row):shortText(row.text||'转发了一条帖子')
}
function actionBar(p,row,small=false){
  if(row.deleted||row.restricted)return ''
  const vote=votesAt(row.key)
  const item=(k,label,svg,count,pressed)=>`<button type="button" data-act="${k}" data-id="${row.key}" ${pressed===undefined?'':`aria-pressed="${pressed}"`} aria-label="${label}${count?' '+count:''}" class="tisya-forum-action ${pressed?'chosen '+k:''}">${icon(svg)}<span>${label}</span>${count?`<b>${count}</b>`:''}</button>`
  const isRoot=row.number===1
  return `<div class="tisya-forum-actions ${small?'compact':''}">
    ${item('up','赞','up',row.up+(vote===1),vote===1)}
    ${item('down','踩','down',row.down+(vote===-1),vote===-1)}
    ${item('forward','转发','forward',row.shares)}
    ${item('reply',isRoot?'评论':'回复','forum',isRoot?p.posts.length:0)}
  </div>`
}
function threadCard(p){
  const row=p.rows[0],n=p.posts.length,last=p.latest
  const seen=store().read[p.index]??Math.max(0,n-(p.index===0?2+round:p.index===1?1:0))
  const unread=Math.max(0,n-seen)
  return `<article class="thread" data-open="${p.index}">
  <div class="postline">${forumTag(p.id)}<span>${e(p.name)}</span>${p.own&&!row.anonymous?'<span class="mine">我</span>':''}<time>${p.own?forumTime(p.turn):w?'戌时':round&&p.index===0?'21:26':'21:'+String(18-p.index*2).padStart(2,'0')}</time>${star(p.index)}</div>
  <h2>${action('open',e(p.title),p.index,'')}</h2><p>${e(p.body)}</p>${embedded(row)}
  <div class="last"><span>${last?`<b>${e(last.author)}</b>　${e(last.text)}`:'等第一条回复'}</span>${unread?`<span class="dot">${unread} 新</span>`:''}</div>
  ${actionBar(p,row)}</article>`
}
function embedded(row){
  if(!row.forward||row.deleted||row.restricted)return ''
  const {post,row:originalRow}=row.forward
  return action('original',`<b>${e(sourceTitle(post.id))} · ${e(originalRow.author)}　${originalRow.number} 楼 ${icon('right')}</b><span>${e(sourceExcerpt(originalRow))}</span>`,originalRow.key,'tisya-forum-embed')
}
function renderLine(p,row,nested=false){
  const parent=forumView.byLine.get(row.parent)?.row
  const hidden=row.deleted||row.restricted
  const author=e(lineTitle(row)), letter=e(Array.from(row.author||'匿')[0])
  const owner=row.author===p.name&&!row.own&&!p.own
  const quote=parent && parent.number!==1 && !hidden ? action('jump',`回复 ${parent.number} 楼 · ${e(lineTitle(parent))} ${icon('right')}`,parent.number,'quote parent'):''
  return `<div class="floor ${nested?'inner':''} ${hidden?'removed':''}" id="f${row.number}" data-line="${row.key}">
    <div class="postline">${hidden?'':`<span class="headicon c${(row.number-1)%4}">${letter}</span><b>${author}</b>${owner?'<span class="label">楼主</span>':''}${row.own&&!row.anonymous?'<span class="mine">我</span>':''}`}
    <time>${row.turn?'第 2 轮 · ':''}${row.number} 楼</time>
    ${row.own&&!hidden?action('removeLine','删除',row.key,'removeLine'):''}</div>
    ${row.number===1?`<h2>${e(p.title)}</h2>`:''}${quote}
    ${hidden?`<small>${author}</small>`:row.text?`<p>${e(row.text)}</p>`:''}${embedded(row)}
    ${actionBar(p,row,nested)}
  </div>`
}
function detail(p){
  const groups=p.groups.map(({row,children})=>{
    const closed=folded.has(row.key)
    const replies=children.length ? `<div class="tisya-forum-children">
      ${action('fold',(closed?'展开':'收起')+' '+children.length+' 条楼中楼 '+icon('right'),row.key,'fold '+(closed?'closed':''))}
      ${closed?'':children.map(child=>renderLine(p,child,true)).join('')}</div>`:''
    return `<article class="groupFloor">${renderLine(p,row)}${replies}</article>`
  }).join('')
  return `<div class="toolbar">${action('back',icon('back')+(returnStack.length?' 返回转发帖':' 返回帖子'))}<div class="row">${forumTag(p.id)}${star(thread)}</div></div>
    <article class="rootFloor">${renderLine(p,p.rows[0])}</article>
    <div class="toolbar repliesHead"><b>全部评论 · ${p.posts.length}</b>${action('reply',icon('pen')+' 写评论',p.rows[0].key)}</div>
    ${groups||blank('这篇还没有评论，来坐沙发。')}
    <div class="toolbar">${action('back',icon('back')+' 返回帖子')}${action('reply','写评论 '+icon('pen'),p.rows[0].key)}</div>`
}
function forumPage(){
  forumView=projectForum()
  const {all,byPost}=forumView
  if(!byPost.has(thread))thread=null
  const ids=[...new Set(all.map(p=>p.id))]
  if(filter!=='all'&&!ids.includes(filter))filter='all'
  const items=all.filter(p=>(filter==='all'||p.id===filter)&&(!follow||store().stars.includes(p.index)))
    .sort((a,b)=>Number(b.own===true)-Number(a.own===true)||(a.own?b.index-a.index:a.index-b.index))
  const inside=thread!==null ? detail(byPost.get(thread)) :
    `<div class="toolbar"><div class="navs">${pill('filter','全部 '+all.length,'all',filter==='all')}${ids.map(id=>pill('filter',e(sourceTitle(id)),id,filter===id)).join('')}</div>${action('follow',icon('star')+' 追帖','',follow?'pill active':'link')}</div><div>${items.map(threadCard).join('')||blank('还没有追踪的帖子。<br>点帖子旁的星星就能追帖。')}</div>`
  $('#app').innerHTML=`<div class="grid"><div class="board"><div class="sectionHead"><h3>${thread===null?'帖子列表':'楼内回复'}</h3><div class="row">${action('persona',icon('pen')+' 我的身份')}${action('round',round?icon('back')+' 回到第一轮':'下一轮 · 新公告 '+icon('right'))}</div></div><div class="sheet">${inside}</div></div>${side()}</div>`
}
function markRead(p){store().read[p.index]=Math.max(store().read[p.index]||0,p.posts.length)}
function openThread(i,stack=false){
  const post=projectForum().byPost.get(i)
  if(!post)return
  if(!stack){returnStack=[];position=window.scrollY}
  thread=i;markRead(post);persist();forumPage();showFeed()
}
function returnFromThread(){
  const last=returnStack.pop()
  thread=last?.id??null;forumPage();window.scrollTo(0,last?.top??position)
}
function jump(n){
  let floor=$('#f'+n)
  if(!floor && thread!==null){
    const g=forumView.byPost.get(thread).groups.find(g=>g.children.some(row=>row.number===n))
    if(g){folded.delete(g.row.key);forumPage();floor=$('#f'+n)}
  }
  if(!floor)return
  floor.scrollIntoView({block:'center'})
  floor.classList.add('mark')
  setTimeout(()=>floor.classList.remove('mark'),1900)
}
function toOriginal(id){
  const target=projectForum().byLine.get(id)
  if(!target||target.row.deleted||target.row.restricted)return
  returnStack.push({id:thread,top:window.scrollY})
  openThread(target.post.index,true)
  jump(target.row.number)
}
function changeRound(){
  round=1-round
  returnStack=[]
  const target=projectForum().byPost.get(thread)
  if(target)markRead(target)
  persist();render()
  if(round && thread===0)jump(forumView.byLine.get('0-next').row.number)
  else topPage()
}


function voteFor(key,value){
  const target=projectForum().byLine.get(key)
  if(!target||target.row.deleted||target.row.restricted)return
  const next=votesAt(key)===value?0:value
  const choices=(social().ballots[key] ??= {})
  choices[round]=next
  persist()
  const bar=$('[data-act="up"][data-id="'+key+'"]')?.parentNode
  if(bar){
    bar.outerHTML=actionBar(target.post,target.row,bar.classList.contains('compact'))
    $('[data-act="'+(value===1?'up':'down')+'"][data-id="'+key+'"]')?.focus({preventScroll:true})
  }
}
function writeBox(key,type) {
  const target=projectForum().byLine.get(key)
  if(!target||target.row.deleted||target.row.restricted)return
  const {post,row}=target
  const forwarding=type==='forward'
  if(!canCarry(post.id,row.proof,round)){
    toast('来源已停用或材料权限已变化，当前仅可回看。')
    return
  }
  const destinations=groupsForSharing().map(src=>{
    const allowed=canCarry(src.id,row.proof,round)
    return `<option value="${e(src.id)}" ${allowed?'':'disabled'} ${src.id===post.id?'selected':''}>${e(src.name)} · ${src.id}${allowed?'':'（无权查看原文）'}</option>`
  }).join('')
  const parent=row.number>1
  const title=forwarding?'转发'+(parent?'回复':'帖子'):parent?'回复 '+e(row.author):'评论帖子'
  writing={target:key,world:w,turn:round,type,name:currentActor()}
  modal(title,`<form id="tisya-forum-form">
    <div class="tisya-forum-embed preview"><b>${e(sourceTitle(post.id))} · ${e(row.author)}　${row.number} 楼</b><span>${e(sourceExcerpt(row))}</span></div>
    ${forwarding?`<label class="field">转发到<select id="destination">${destinations}</select></label><p class="footnote">只列本世界启用的论坛。灰色来源缺少原文所需权限。</p>`:''}
    <label class="field">${forwarding?'转发附言':'内容'}<textarea rows="4" id="message" ${forwarding?'':'required'} placeholder="${forwarding?'说说你的看法，也可以直接转发':parent?'写下给这一层的回复…':'聊聊你看到的细节…'}"></textarea></label>
    <div class="actorLine" role="radiogroup" aria-label="发布身份">
      <label><input type="radio" name="actor" id="actor" value="role" checked><span>本人 · ${e(writing.name)}</span></label>
      <label><input type="radio" name="actor" id="anon" value="anonymous"><span>匿名观众</span></label>
    </div>
    <p id="warning" class="footnote" role="status">保留发送时的署名。仅在本机样稿中发布。</p>
    <div class="actions">${btn('close','取消')}<button class="btn primary" id="send" type="submit">${icon(forwarding?'forward':'pen')} ${forwarding?'确认转发':parent?'发送回复':'发表评论'}</button></div>
  </form>`)
  $('#tisya-forum-form').onchange=ev=>{
    if(ev.target.name!=='actor')return
    $('#send').lastChild.textContent=' '+($('#anon').checked?'匿名':'')+(forwarding?'转发':parent?'回复':'评论')
    $('#warning').textContent=$('#anon').checked?'仅本条匿名，引用和转发也隐藏姓名与头像。':'保留发送时的署名。仅在本机样稿中发布。'
  }
  $('#tisya-forum-form').onsubmit=ev=>{ev.preventDefault();submitEntry()}
  $('#message').focus({preventScroll:true})
}
function submitEntry(){
  if(!writing || !$('#popup').open)return
  const {target,world,turn,type}=writing
  const warn=t=>{$('#warning').textContent=t;$('#warning').classList.add('hot')}
  const entry=projectForum().byLine.get(target)
  if(w!==world||round!==turn||!entry||entry.row.deleted||entry.row.restricted){
    warn('原楼状态已变化，请重新打开。');return
  }
  const {post,row}=entry, forward=type==='forward'
  const text=$('#message').value.trim(),actor=$('[name=actor]:checked')?.value
  if(!['role','anonymous'].includes(actor)||writing.name!==currentActor()){
    warn('身份已变更，请重新打开发言框。');return
  }
  if(!text&&!forward){warn('请先填入内容。');$('#message').focus();return}
  const destination=forward?$('#destination').value:post.id
  if(!canCarry(post.id,row.proof,turn)||!canCarry(destination,row.proof,turn)){
    warn('此来源没有原文的完整权限。');return
  }
  // Text typed by the visitor may refer to anything visible to the composer.
  // Keep an upper bound on what was known, even if a source changes later.
  const proof=[...new Set([...row.proof,...(text?permittedIds(destination,turn):[])])]
  const board=social(),serial=++board.sequence
  board.entries.push({serial,turn,actor,...(actor==='role'?{authorName:writing.name}:{}),text,type,target,destination,proof})
  writing=null
  closeModal()
  if(thread===null)position=window.scrollY
  if(forward){returnStack=[];thread=100+serial;filter='all';follow=false}
  else thread=post.index
  const updated=projectForum().byLine.get('r'+serial)
  if(!updated){board.entries.pop();toast('原楼已不可见，未发布。');forumPage();return}
  markRead(updated.post)
  persist();forumPage()
  if(forward)showFeed()
  else jump(updated.row.number)
  toast((forward?'已转发到 '+sourceTitle(destination):row.number===1?'已发表评论':'已回复 '+row.author)+(durable?'':' · 仅当前页面有效'))
}
function removeEntry(key){
  const target=projectForum().byLine.get(key)
  if(!target?.row.own||target.row.deleted||target.row.restricted)return
  const root=target.row.number===1
  modal(root?'删除转发帖':'删除这条发言',`<p>${root?'本篇转发及其楼内内容将收起，原帖保留。':'这层将保留楼号和已有回复。引用不再显示原文，相关转发一起收起。'}</p>
    <div class="actions">${btn('close','取消')}${btn('confirmRemove','确认删除',key,'danger')}</div>`)
}
function confirmRemove(key){
  const entry=social().entries.find(x=>'r'+x.serial===key)
  if(!entry||entry.turn>round||!$('#popup').open)return
  entry.deletedAt=round
  closeModal();persist();forumPage()
  toast(entry.type==='forward'?'已撤下转发':'已删除发言')
}
function collapse(key) {
  if(folded.has(key))folded.delete(key)
  else folded.add(key)
  forumPage()
}
const forumActions={
  persona:myPersona,
  up:id=>voteFor(id,1),down:id=>voteFor(id,-1),
  reply:id=>writeBox(id,'comment'),forward:id=>writeBox(id,'forward'),
  removeLine:removeEntry,confirmRemove,fold:collapse,original:toOriginal,
  back:returnFromThread,round:changeRound
}

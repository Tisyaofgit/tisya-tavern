import {repairReview,waitingNotice,repeatedDetails,compareNotice,reviewToggle} from './genesis-revision.mjs'
import {stageChanges,applyChanges,registerSheet,selectedRows} from './genesis.mjs'
const titles={discuss:'讨论试写',core:'核心设计',profile:'完整档案',repair:'选栏返修'}
export function commission({root,sending,api,esc,box,button,live,source,draw,indicator,namesView=()=>''}){
 let job,timer
 function discard(){
  clearTimeout(timer)
  job?.controller?.abort()
  if(job?.busy)indicator('unavailable','OK')
  job=null
 }
 const fresh=q=>q===job&&live()&&q.signature===JSON.stringify(source())
 function assertLive(q){
  if(!fresh(q))throw Error('GENESIS_STALE')
 }
 async function task(q,fn,wait){
  if(q.busy)return
  const controller=q.controller=new AbortController()
  q.busy=true;q.error=''
  indicator('collecting','OK');draw()
  try{
   assertLive(q)
   await Promise.race([fn(controller.signal),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),wait)})])
   assertLive(q)
   indicator('available','OK')
  }catch(e){
   controller.abort()
   if(job!==q||!live())return
   const timeout=e?.message==='timeout'||e?.code==='WORKSHOP_TIMEOUT'||e?.code==='AUX_TIMEOUT'
   q.error=!fresh(q)?'稿件已变化，请返回后重新预览。':timeout?'等待超时，请核对请求记录。':q.packet?'未取得有效候选，请检查原答或重新导入。':'无法拼出这份委托，请检查选表和稿件。'
   if(!q.packet&&!timeout&&fresh(q)){
    // Display only local, known reasons. A host failure may contain private data.
    const reason={
     '本次没有可填栏':'本次没有可由 AI 补写的空栏。请返回手稿，选已有栏补设定或增选表单。',
     '勾选项中有未退回、未开放或只能手填的栏目':'请返回审稿，取消勾选只能手填、未退回或已停用的栏。',
     '请先核对本稿的核心状态':'校准后请回核心页确认方案，再打开档案。',
     '请重新读取本稿标签库':'请重新读取本稿标签库。'
    }
    if(Object.hasOwn(reason,e?.message))q.error=reason[e.message]
   }
   if(!timeout&&fresh(q)&&q.packet&&!q.raw&&q.attempt&&(!q.packet.tracked||q.issued)){
    const status=e?.code==='TISYA_RESPONSE_HTTP'?e.message.match(/HTTP (\d{3})/)?.[1]:null
    q.error='没有收到可用原答'+(status?'（HTTP '+status+'）':'')+'。先核对服务记录，可在这里导入原答。'
   }
   if(q.attempt&&q.packet?.tracked&&!q.issued&&!q.raw&&fresh(q)){
    q.error=timeout?'提交前检查超时。':e?.message?.includes('超出输入预算')?'发送前重新计数已超出输入上限。':
     '提交前核对未通过。请返回检查手稿、表单、模型和连接。'
   }
   if(!timeout&&q.raw&&fresh(q)&&/^[\u4e00-\u9fff]/.test(e?.message))q.error=e.message.slice(0,120)+'。可修改下方原答，再点「在本地读入」，无需重发。'
   if(q.measuring){
    q.failed=true
    q.error=fresh(q)?'未能核对用量。请检查分词服务和连接，或返回后重新预览。本次没有请求生成。':'稿件已变化，请重新预览。'
   }
   indicator(timeout?'timeout':'error',timeout?'WORKSHOP_TIMEOUT':'GENESIS_SCHEMA')
  }finally{
   if(job===q&&q.busy){clearTimeout(timer);q.busy=false;q.measuring=false;if(live())draw()}
  }
 }
 function start(stage,keys,batch,registry,supplement=false){
  discard()
  const original=source(),copy=registerSheet(structuredClone(original),registry.forms)
  // Only the disposable preview uses repair status. The saved draft keeps
  // its review state even if preparation, parsing or the connection fails.
  if(supplement){
   const allowed=new Set(api.profileTargets(copy,registry).existing.map(r=>r.key))
   if(stage!=='repair'||!copy.notes.length||!keys.length||keys.some(k=>!allowed.has(k)))throw Error('请勾选可补设定的已有栏')
   for(const key of keys)copy.cells[key].status='return'
  }
  const q=job={stage,copy,keys,batch,supplement,signature:JSON.stringify(original),raw:'',attempt:0}
  return task(q,async signal=>{
   const packet=await api.prepare(copy,stage,keys,batch)
   if(signal.aborted)return
   assertLive(q)
   if(!packet?.messages?.length)throw Error()
   q.packet=packet
   q.units=packet.messages.reduce((n,m)=>n+m.content.length,packet.messages.length-1)
  },20000)
 }
 const over=q=>q?.packet?.limit>0&&q.tokens>q.packet.limit
 const blocked=q=>over(q)||q?.failed&&q.packet?.limit>0
 function localOnly(){
  const q=job
  assertLive(q)
  if(!q.packet||q.busy||q.attempt||q.localOnly)return
  api.localOnly?.(q.packet)
  q.localOnly=true
  draw()
 }
 const canMeasure=q=>!q.localOnly&&q.packet?.ready&&q.packet.limit!=null&&typeof api.measure==='function'&&!q.attempt&&!q.result
 function measure(){
  const q=job
  assertLive(q)
  if(q.busy||!canMeasure(q))return
  q.measuring=true;q.failed=false;q.tokens=undefined
  return task(q,async signal=>{
   const {count,limit}=await api.measure(q.packet,signal)
   if(signal.aborted)return
   assertLive(q)
   if(!Number.isSafeInteger(count)||count<0||limit!==q.packet.limit)throw Error()
   q.tokens=count
  },20000)
 }
 function stats(){
  const q=job
  return {units:q?.units||0,tokens:q?.tokens??0,limit:q?.packet?.limit||0,checked:q?.tokens!=null,over:!!over(q),failed:!!q?.failed}
 }
 function read(send){
  const q=job
  assertLive(q)
  if(!q.packet||q.busy||send&&(q.localOnly||!q.packet.ready||q.attempt||blocked(q)))return
  if(!send&&!q.raw.trim())throw Error('先粘贴本轮原答')
  if(send){
   q.attempt++;q.imported=false
   if(!q.packet.tracked)sending?.()
  }else q.imported=true
  q.result=null;q.waiting=null
  return task(q,async signal=>{
   if(send){
    const raw=await api.send(q.packet,signal,{check:()=>assertLive(q),issued:()=>{
     if(signal.aborted||q.issued)throw Error('GENESIS_STALE')
     assertLive(q)
     q.issued=true
     if(q.packet.tracked)sending?.()
    }})
    if(signal.aborted)return
    assertLive(q)
    if(typeof raw!=='string'||!raw.trim())throw Error()
    q.raw=raw;q.received=true;q.imported=false
   }
   const r=await api.reply(q.copy,q.stage,q.keys,q.raw,q.batch)
   if(signal.aborted)return
   assertLive(q)
   const repair=q.stage==='repair'
   const allowed=new Set(repair?q.keys:selectedRows(q.copy).map(x=>x.key))
   const list=q.stage==='discuss'?[]:stageChanges(q.copy,r.values||{},repair).filter(x=>allowed.has(x.key))
   if(repair){
    q.waiting=repairReview(q.copy,selectedRows(q.copy),q.keys,list).waiting
    if(!list.length)throw Error('所选栏没有可采用的新值')
   }
   if(!list.length&&(!['discuss','core'].includes(q.stage)||!r.body&&!r.choices?.length))throw Error()
   q.result={body:r.body||'',choices:r.choices||[],list}
  },send?300000:20000)
 }
 function adopt(d){
  const q=job
  assertLive(q)
  if(!q.result||q.busy)throw Error('原答已变，请重新在本地读入')
  const {list,body,choices}=q.result
  const chosen=[...root.querySelectorAll('[data-candidate]:checked')].map(n=>list[Number(n.dataset.candidate)])
  if(list.length&&!chosen.length)throw Error('请至少选择一个候选')
  if(chosen.length&&q.supplement){
   // Reuse validated changes and keep the true pre-edit version in history.
   // Unchecked and unanswered columns never leave their original state.
   if(chosen.some(x=>!x||!q.keys.includes(x.key)))throw Error('GENESIS_STALE')
   applyChanges(q.copy,chosen,true)
   for(const {key} of chosen){
    const next=q.copy.cells[key]
    next.history.at(-1).status=d.cells[key].status
    d.cells[key]=next
   }
   d.round=q.copy.round
  }else if(chosen.length)applyChanges(d,chosen,q.stage==='repair')
  if(q.stage==='discuss'&&body)d.discussion=[d.discussion,body].filter(Boolean).join('\n\n')
  const remaining=q.stage==='repair'?q.keys.filter(k=>d.cells[k]?.status==='return'):[]
  return {stage:q.stage,choices,body,keys:chosen.map(x=>x.key),remaining}
 }
 // A user confirmation is consumed even if the final host checks prevent
 // dispatch. Never infer billing or server acceptance from the click.
 function audit(){
  const q=job,p=q?.packet
  if(!q||!live())return null
  return {ready:!!p?.ready&&!q.localOnly,localOnly:!!q.localOnly,tracked:!!p?.tracked,confirmed:!!q.attempt,issued:!!q.issued,
   received:!!q.received,local:!!q.imported,review:!!q.result,
   writable:p?.exposure?.writable||0,frozen:p?.exposure?.frozen||0,references:p?.exposure?.references||0,
   blocked:!!blocked(q)||!!(q.attempt&&p.tracked&&!q.issued&&!q.busy)}
 }
 function scopeView(p){
  const e=p.exposure
  if(!e)return ''
  const rows=e.groups.map(g=>'<p><b>'+esc(g.title)+'</b>　'+g.fields.map(f=>esc(f.row)+' · '+esc(f.label)).join('、')+'</p>').join('')
  const describe=f=>(f.row?esc(f.row)+' · ':'')+esc(f.label)
  const core=(e.coreFields||[]).map(describe).join('、')
  const frozen=(e.frozenFields||[]).map(f=>'<p>'+esc(f.title)+'／'+esc(f.record)+'　'+describe(f)+'</p>').join('')
  return '<div class="gs-card"><b>可写 '+e.writable+' 栏 · 同稿已过稿只读 '+e.frozen+' 栏</b>'+
   (rows?'<details '+(e.writable<=6?'open':'')+'><summary>本次开放的原表和栏号</summary>'+rows+'</details>':'<p>本次只讨论，没有开放表格。</p>')+
   '<p>核心依据 '+e.core+' 栏 · 参考定稿 '+e.references+' 份 · 校准意见 '+e.opinions+' 条'+
   (e.source?' · 含原始语料':'')+(e.discussion?' · 含讨论试写':'')+'</p>'+
   (core?'<p>随发核心　'+core+'</p>':'')+
   (frozen?'<details><summary>核对随发的已过稿栏</summary>'+frozen+'</details>':'')+
   '<small>只读材料也会随请求发送。请展开消息核对全文。若有不宜外发的内容，请返回调整或仅在本地导入。</small></div>'
 }
 function receipt(q){
  if(!q.attempt&&!q.imported)return ''
  const state=!q.attempt?'仅在本地读入，未请求生成。':q.received?'已收到服务原答。':
   q.packet.tracked&&!q.issued?'本次确认已用，未提交生成请求。':'已尝试提交，未确认生成结果。可能计费，请先查服务记录。'
  return '<div class="gs-card" role="status"><b>'+state+'</b>'+
   (q.imported&&q.attempt?'<p>当前按本地导入的原答复核，没有再次请求。</p>':'')+
   '<small>不会自动重发、切换连接或写入手稿。'+(q.result?'请核对事实和归属后再采用。':'可在本地重新读入。')+'</small></div>'
 }
 function view(selection){
  const q=job,{result:r,packet:p}=q
  const nav=button('cancelRequest',q.busy?'离开等待':'返回手稿')
  const heading='<div class="gs-line"><h2>'+(q.supplement?'按校准补设定':titles[q.stage])+' · '+(r?'审阅候选':q.attempt?'本次委托':'拟发')+'</h2>'+nav+'</div>'
  const note=(q.error?'<p role="alert"><em>'+esc(q.error)+'</em></p>':'')+(q.supplement?
   '<small>只对勾选的已有栏提出补写。采用前保留原稿，采用后转为待审。</small>'+
   (q.waiting?.length?'<p>没有新值，原样保留　'+q.waiting.map(esc).join('、')+'</p>':''):waitingNotice(q.waiting||[],esc))
  if(q.busy)return heading+'<p role="status">'+(!p?'正在拼装本次资料…':q.measuring?'正在核对输入用量，未请求生成。':q.imported||q.received?'正在本地复核原答，不会再次请求。':'正在核对并等候答复。离开后不会写回，已发出的请求可能计费。')+'</p>'
  if(!p)return heading+note
  const messages=`<div class="gs-index"><b>${q.localOnly?'仅本地 · 原预览目标':'拟发目标'}　${esc(p.target||'未配置连接')}</b><small>${p.messages.length} 条消息。请核对原始语料、私人资料与勾选的参考。</small></div>${p.messages.map((m,i)=>'<details class="gs-tools"><summary>'+esc(m.role)+' · '+(i+1)+'　'+m.content.length+' 字</summary><pre>'+esc(m.content)+'</pre></details>').join('')}`
  const input=`<details class="gs-tools" ${q.error?'open':''}><summary>${q.raw?'查看或替换原答':'已有原答？直接导入'}</summary>${box('raw',q.raw,'粘贴与本次委托对应的完整回答，不会发送',7,400000)}${button('importRaw','在本地读入')}</details>`
  const capacity=scopeView(p)+'<div class="gs-card"><b>拟发消息正文共 '+q.units+' 字符</b>'+
   (selection?.selected?'<p>其中临时语料采用 '+selection.selected+' 段 · '+selection.characters+' 字符。</p>':'')+
   '<p>宿主分词 '+(q.tokens==null?'未核对':q.tokens+' tokens')+(p.limit?' · 输入上限 '+p.limit:p.limit===0?' · 未设输入上限':'')+'</p>'+
   (canMeasure(q)?'<small>手动核对会将拟发文本交给宿主分词，可能调用分词服务。与发送前检查口径相同，实际计费以服务商为准。</small>'+button('measure','核对输入用量'):'')+
   (over(q)?'<em>超出上限 '+(q.tokens-p.limit)+' tokens。请返回手稿调整选材或选表。</em>':'')+'</div>'
  const boundary=q.localOnly?'<p role="status">本次仅本地。已关闭生成和后续宿主分词，可导入原答。重新启用须返回手稿另做预览。</p>':
   '<small>本次最多提交一次生成。输入上限仅核对消息文本，不能推算总费用。实际扣费请查服务记录。</small>'+
   (!q.attempt&&p.ready?button('localOnly','本次仅本地 · 停用生成与分词'):'')
  if(!r)return heading+receipt(q)+note+boundary+capacity+messages+
   '<div class="gs-sticky">'+(q.localOnly?'':blocked(q)?'<small>用量核对未通过，仍可在本地读入原答。</small>':p.ready&&!q.attempt?button('dispatch','确认并发送一次','main gs-wide'):'<small>'+(q.attempt?'再次请求需返回手稿重新预览。':'请检查创世配套预设与直接聊天补全连接，或在下方导入原答。')+'</small>')+'</div>'+input
  return heading+receipt(q)+note+(q.localOnly?boundary:'')+`<small>${q.stage==='discuss'?'点「采用到手稿」保留这次讨论，回到讨论页继续打磨。':q.supplement?'请对照旧稿。未采用的栏保持原状。':'仅勾选的候选会写入手稿。已过稿和留白的内容受保护。'}</small>
   ${['discuss','core'].includes(q.stage)?'<p class="gs-letter">'+esc(r.body)+'</p>':''}
   ${namesView(r.list)}
   ${r.list.map((v,i)=>`<div class="gs-card"><label><input type="checkbox" checked data-candidate="${i}"> ${esc(v.label)}</label>${v.prior?'<details><summary>原栏与意见</summary><p data-old-text>'+esc(v.prior)+'</p><em>'+esc(v.note)+'</em></details>':''}<p data-new-text>${esc(v.value)}</p>${v.prior?compareNotice(repeatedDetails(v.prior,v.value),esc):''}${reviewToggle}</div>`).join('')}
   ${input}<details><summary>查看本次委托</summary>${scopeView(p)}${messages}</details>
   <div class="gs-sticky">${nav+button('adoptAI','采用到手稿','main')}</div>`
 }
 function revisionStats(){
  return job?.waiting&&fresh(job)?{waiting:job.waiting.length,candidates:job.result?.list.length||0}:null
 }
 function raw(v){
  if(!job||job.busy||job.raw===v)return
  job.raw=v;job.result=null;job.waiting=null
  root.querySelector('[data-name-review]')?.remove()
  const button=root.querySelector('[data-g="adoptAI"]')
  if(button){
   button.disabled=true;button.textContent='原答已变，请重新在本地读入'
   for(const checkbox of root.querySelectorAll('[data-candidate]'))checkbox.disabled=true
  }
 }
 return {start,read,stats,audit,localOnly,revisionStats,measure,adopt,discard,view,raw}
}

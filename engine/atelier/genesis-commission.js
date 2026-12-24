import {stageChanges,applyChanges,registerSheet,selectedRows} from './genesis.mjs'
const titles={discuss:'讨论试写',core:'核心设计',profile:'完整档案',repair:'选栏返修'}
export function commission({root,api,esc,box,button,live,source,draw,indicator}){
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
   const timeout=e?.message==='timeout'||e?.code==='WORKSHOP_TIMEOUT'
   q.error=!fresh(q)?'稿件已变化，请返回后重新预览。':timeout?'等待超时，请核对请求记录。':q.packet?'未取得有效候选，请检查原答或重新导入。':'无法拼出这份委托，请检查选表和稿件。'
   if(!timeout&&fresh(q)&&q.packet&&!q.raw){
    const status=e?.code==='TISYA_RESPONSE_HTTP'?e.message.match(/HTTP (\d{3})/)?.[1]:null
    q.error='本次没有收到可读的答复'+(status?'（HTTP '+status+'）':'')+'。手稿已保留，核对连接和用量后可返回手稿重发。'
   }
   if(!timeout&&q.raw&&fresh(q)&&/^[\u4e00-\u9fff]/.test(e?.message))q.error=e.message.slice(0,120)+'。可修改下方原答，再点「在本地读入」，无需重发。'
   indicator(timeout?'timeout':'error',timeout?'WORKSHOP_TIMEOUT':'GENESIS_SCHEMA')
  }finally{
   if(job===q&&q.busy){clearTimeout(timer);q.busy=false;if(live())draw()}
  }
 }
 function start(stage,keys,batch,registry){
  discard()
  const original=source(),copy=registerSheet(structuredClone(original),registry.forms)
  const q=job={stage,copy,keys,batch,signature:JSON.stringify(original),raw:'',attempt:0}
  return task(q,async signal=>{
   const packet=await api.prepare(copy,stage,keys,batch)
   if(signal.aborted)return
   assertLive(q)
   if(!packet?.messages?.length)throw Error()
   q.packet=packet
  },20000)
 }
 function read(send){
  const q=job
  assertLive(q)
  if(!q.packet||q.busy||send&&(!q.packet.ready||q.attempt))return
  if(!send&&!q.raw.trim())throw Error('先粘贴本轮原答')
  if(send)q.attempt++
  q.result=null
  return task(q,async signal=>{
   if(send){
    const raw=await api.send(q.packet,signal)
    if(signal.aborted)return
    assertLive(q)
    if(typeof raw!=='string'||!raw.trim())throw Error()
    q.raw=raw
   }
   const r=await api.reply(q.copy,q.stage,q.keys,q.raw,q.batch)
   if(signal.aborted)return
   assertLive(q)
   const repair=q.stage==='repair'
   const allowed=new Set(repair?q.keys:selectedRows(q.copy).map(x=>x.key))
   const list=q.stage==='discuss'?[]:stageChanges(q.copy,r.values||{},repair).filter(x=>allowed.has(x.key))
   if(!list.length&&(!['discuss','core'].includes(q.stage)||!r.body&&!r.choices?.length))throw Error()
   q.result={body:r.body||'',choices:r.choices||[],list}
  },send?300000:20000)
 }
 function adopt(d){
  const q=job
  assertLive(q)
  const {list,body,choices}=q.result
  const chosen=[...root.querySelectorAll('[data-candidate]:checked')].map(n=>list[Number(n.dataset.candidate)])
  if(list.length&&!chosen.length)throw Error('请至少选择一个候选')
  if(chosen.length)applyChanges(d,chosen,q.stage==='repair')
  if(q.stage==='discuss'&&body)d.discussion=[d.discussion,body].filter(Boolean).join('\n\n')
  return {stage:q.stage,choices,body,keys:chosen.map(x=>x.key)}
 }
 function view(){
  const q=job,{result:r,packet:p}=q
  const nav=button('cancelRequest',q.busy?'离开等待':'返回手稿')
  const heading='<div class="gs-line"><h2>'+titles[q.stage]+' · '+(r?'审阅候选':'拟发')+'</h2>'+nav+'</div>'
  const note=q.error?'<p role="alert"><em>'+esc(q.error)+'</em></p>':''
  if(q.busy)return heading+'<p role="status">'+(p?'正在等候答复。离开后不会写回，已发出的请求可能计费。':'正在拼装本次资料…')+'</p>'
  if(!p)return heading+note
  const messages=`<div class="gs-index"><b>发送至　${esc(p.target||'未配置连接')}</b><small>${p.messages.length} 条消息。请核对原始语料、私人资料与勾选的参考。</small></div>${p.messages.map((m,i)=>'<details class="gs-tools"><summary>'+esc(m.role)+' · '+(i+1)+'　'+m.content.length+' 字</summary><pre>'+esc(m.content)+'</pre></details>').join('')}`
  const input=`<details class="gs-tools" ${q.error?'open':''}><summary>${q.raw?'查看或替换原答':'已有原答？直接导入'}</summary>${box('raw',q.raw,'粘贴与本次委托对应的完整回答，不会发送',7,400000)}${button('importRaw','在本地读入')}</details>`
  if(!r)return heading+note+messages+
   '<div class="gs-sticky">'+(p.ready&&!q.attempt?button('dispatch','确认并发送一次','main gs-wide'):'<small>'+(q.attempt?'已发起一次。重新发送请返回手稿再预览。':'请检查创世配套预设与直接聊天补全连接，或在下方导入原答。')+'</small>')+'</div>'+input
  return heading+note+`<small>${q.stage==='discuss'?'点「采用到手稿」保留这次讨论，回到讨论页继续打磨。':'仅勾选的候选会写入手稿。已过稿和留白的内容受保护。'}</small>
   ${['discuss','core'].includes(q.stage)?'<p class="gs-letter">'+esc(r.body)+'</p>':''}
   ${r.list.map((v,i)=>`<div class="gs-card"><label><input type="checkbox" checked data-candidate="${i}"> ${esc(v.label)}</label>${v.prior?'<details><summary>原栏与意见</summary><p>'+esc(v.prior)+'</p><em>'+esc(v.note)+'</em></details>':''}<p>${esc(v.value)}</p></div>`).join('')}
   ${input}<details><summary>查看本次委托</summary>${messages}</details>
   <div class="gs-sticky">${nav+button('adoptAI','采用到手稿','main')}</div>`
 }
 return {start,read,adopt,discard,view,raw(v){if(job)job.raw=v}}
}

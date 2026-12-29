// Small, origin-local diagnostic only. No messages, URLs, account or save keys.
const key='tisya:reply-health:1';
const phases={start:'开始生成',sent:'请求就绪',token:'首次检测到流式内容',body:'开始显示正文',progress:'正文显示中',closed:'检测到正文结束标签',
 reply:'生成结束',commit:'结束处理完成',idle:'处理后 5 秒',stop:'停止生成',failed:'结算中断',refresh:'刷新缇斯亚',reload:'重载酒馆',sample:'当前'};
const issues={EMPTY:'末条回复为空',PLACEHOLDER:'末条仅有省略号',NO_ASSISTANT:'末条不是回复'};
const count=n=>Number.isFinite(n)&&n>=0?Math.min(Math.round(n),1e9):0;
const memory=n=>Number.isFinite(n)&&n>0?count(n):null;
function sample(row){
 if(!row||typeof row.step!=='string'||!Object.hasOwn(phases,row.step))return null;
 const out={step:row.step,compact:row.compact===true,heapMiB:memory(row.heapMiB),limitMiB:memory(row.limitMiB)};
 for(const k of ['elapsedMs','messages','lastChars','pending','inflight','unsaved','workers','fallbacks','timeouts','direct','adoptions'])out[k]=count(row[k]);
 for(const k of ['streamChars','bodyChars','updates'])if(Number.isFinite(row[k]))out[k]=count(row[k]);
 if(typeof row.issue==='string'&&Object.hasOwn(issues,row.issue))out.issue=row.issue;
 return out;
}
const recent=rows=>Array.isArray(rows)?rows.slice(-15).map(sample).filter(Boolean):[];
export function safeHealth(value){
 return {format:'tisya.reply-health/1',local:value?.local===true,previous:recent(value?.previous),
  current:recent(value?.current),now:sample(value?.now)};
}
export function createHealth({win,stats,chat}){
 let previous=[],local=true,start=null,timer=null,stream=null;
 const current=[];
 try{
  const raw=win.localStorage.getItem(key);
  if(raw&&raw.length<10000)previous=recent(JSON.parse(raw));
 }catch{local=false;}
 function read(step){
  const p=win.performance,m=p.memory,r=stats(),rows=chat()??[],last=rows.at(-1);
  let issue=null;
  if(['reply','commit','idle'].includes(step)){
   if(!last||last.is_user||last.is_system)issue='NO_ASSISTANT';
   else if(!last.mes)issue='EMPTY';
   else if(last.mes==='...'||last.mes==='…')issue='PLACEHOLDER';
  }
  return sample({step,compact:r.lowMemory,elapsedMs:start===null?0:p.now()-start,
   heapMiB:m?.usedJSHeapSize/1048576,limitMiB:m?.jsHeapSizeLimit/1048576,
   messages:rows.length,lastChars:last?.mes?.length,pending:r.pending,inflight:r.inflight,unsaved:r.unsaved,issue,
   streamChars:stream?.chars,bodyChars:stream?.body,updates:stream?.updates,
   workers:r.workerCompleted,fallbacks:r.workerFallbacks,timeouts:r.workerTimeouts,direct:r.directProjects,adoptions:r.compactAdoptions});
 }
 function cancel(){stream=null;if(timer!==null)win.clearTimeout(timer);timer=null;}
 function record(step){
  const row=read(step);if(!row)return;
  // Keep the first visible chunk and just the latest in-progress checkpoint.
  if(step==='progress'&&current.at(-1)?.step==='progress')current.pop();
  current.push(row);if(current.length>15)current.shift();
  if(local)try{win.localStorage.setItem(key,JSON.stringify([...previous,...current].slice(-15)));}catch{local=false;}
 }
 function mark(step){
  try{
   if(step==='start'){cancel();start=win.performance.now();}
   if(step==='sent'){cancel();stream={chars:0,body:0,updates:0,last:0,started:false,closed:false};}
   record(step);
   if(step!=='sent'&&step!=='start')cancel();
   if(step==='commit')timer=win.setTimeout(()=>mark('idle'),5000);
  }catch{cancel();local=false;}
 }
 function token(chars){
  if(!stream||stream.chars||!count(chars))return;
  try{stream.chars=count(chars);record('token');}catch{local=false;}
 }
 function progress(chars,body,closed){
  if(!stream||stream.closed||!count(chars))return;
  try{
   stream.chars=count(chars);stream.body=count(body);stream.updates++;
   const now=win.performance.now();
   if(closed===true){stream.closed=true;record('closed');}
   else if(stream.body&&!stream.started){stream.started=true;record('body');}
   else if(stream.started&&now-stream.last>=3000)record('progress');
   else return;
   stream.last=now;
  }catch{local=false;}
 }
 function report(){
  let now=null;try{now=read('sample');}catch{}
  return safeHealth({local,previous,current,now});
 }
 return {report,mark,cancel,token,progress};
}
export function healthText(report){
 const data=safeHealth(report);
 const line=r=>phases[r.step]+' · '+r.messages+' 条 · 末条 '+r.lastChars+' 字符'+
  (r.streamChars?' · 流式 '+r.streamChars+' 字符':'')+(r.bodyChars?' · 正文段 '+r.bodyChars+' 字符':'')+
  (r.issue?' · '+issues[r.issue]:'')+' · '+r.elapsedMs+' ms'+(r.heapMiB===null?'':' · '+r.heapMiB+' MiB');
 return [data.now?line(data.now):'当前不可用',data.now?.compact?'省内存模式':'常规模式',
  data.now?.heapMiB?'仅统计 JS 堆，非整机用量。':'宿主未提供 JS 堆用量。',
  '流式和正文段显示临时内容的长度。处理完成仅表示程序已结束本轮处理，正文保存情况请核对聊天。',
  data.local?'本机最多保留 15 个节点。上次最后一步仅代表写入进度。':'本机留存不可用，请在本页复制。',
  '此前留存',...data.previous.map(line),data.previous.length?'':'暂无记录',
  '本次打开期间',...data.current.map(line),data.current.length?'':'暂无记录',
  JSON.stringify(data)].filter(Boolean).join('\n');
}

// Refresh only disposable projections. A navigation across an await must
// never repaint the new owner with results from the old one.
export function createRefreshActions({idle,owner,clear,packages,world,paint,confirm,reload,mark}){
 let busy=false;
 return async kind=>{
  if(busy)throw Error('正在刷新，请稍候');
  const captured=owner();
  const check=()=>{idle();if(owner()!==captured)throw Error('聊天已切换，请在当前聊天重新刷新');};
  busy=true;
  try{
   check();
   if(kind==='reload'){
    if(!confirm('重新加载整个酒馆页面？请先保存草稿和未提交的设置。'))return;
    check();mark('reload');reload();return;
   }
   if(kind!=='refresh')throw Error('未知刷新方式');
   await clear();check();
   await packages(()=>owner()===captured);check();
   await world();check();
   await paint();mark('refresh');
   return '已刷新缇斯亚的配置、阅读和显示缓存。';
  }finally{busy=false;}
 };
}

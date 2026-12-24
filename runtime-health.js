// Small, origin-local diagnostic only. No messages, URLs, account or save keys.
const key='tisya:reply-health:1';
const phases={start:'开始生成',sent:'请求就绪',reply:'收到回复',commit:'结算完成',idle:'回复后 5 秒',
 stop:'停止生成',failed:'结算中断',refresh:'刷新缇斯亚',reload:'重载酒馆',sample:'当前'};
const count=n=>Number.isFinite(n)&&n>=0?Math.min(Math.round(n),1e9):0;
const memory=n=>Number.isFinite(n)&&n>0?count(n):null;
function sample(row){
 if(!row||typeof row.step!=='string'||!Object.hasOwn(phases,row.step))return null;
 const out={step:row.step,compact:row.compact===true,heapMiB:memory(row.heapMiB),limitMiB:memory(row.limitMiB)};
 for(const k of ['elapsedMs','messages','lastChars','pending','inflight','unsaved','workers','fallbacks','timeouts','direct','adoptions'])out[k]=count(row[k]);
 return out;
}
const recent=rows=>Array.isArray(rows)?rows.slice(-15).map(sample).filter(Boolean):[];
export function safeHealth(value){
 return {format:'tisya.reply-health/1',local:value?.local===true,previous:recent(value?.previous),
  current:recent(value?.current),now:sample(value?.now)};
}
export function createHealth({win,stats,chat}){
 let previous=[],local=true,start=null,timer=null;
 const current=[];
 try{
  const raw=win.localStorage.getItem(key);
  if(raw&&raw.length<10000)previous=recent(JSON.parse(raw));
 }catch{local=false;}
 function read(step){
  const p=win.performance,m=p.memory,r=stats(),rows=chat()??[];
  return sample({step,compact:r.lowMemory,elapsedMs:start===null?0:p.now()-start,
   heapMiB:m?.usedJSHeapSize/1048576,limitMiB:m?.jsHeapSizeLimit/1048576,
   messages:rows.length,lastChars:rows.at(-1)?.mes?.length,pending:r.pending,inflight:r.inflight,unsaved:r.unsaved,
   workers:r.workerCompleted,fallbacks:r.workerFallbacks,timeouts:r.workerTimeouts,direct:r.directProjects,adoptions:r.compactAdoptions});
 }
 function cancel(){if(timer!==null)win.clearTimeout(timer);timer=null;}
 function mark(step){
  try{
   if(step!=='idle')cancel();
   if(step==='start')start=win.performance.now();
   const row=read(step);if(!row)return;
   current.push(row);if(current.length>15)current.shift();
   if(step==='commit')timer=win.setTimeout(()=>mark('idle'),5000);
   if(local)win.localStorage.setItem(key,JSON.stringify([...previous,...current].slice(-15)));
  }catch{local=false;}
 }
 function report(){
  let now=null;try{now=read('sample');}catch{}
  return safeHealth({local,previous,current,now});
 }
 return {report,mark,cancel};
}
export function healthText(report){
 const data=safeHealth(report);
 const line=r=>phases[r.step]+' · '+r.messages+' 条 · '+r.lastChars+' 字符 · '+r.elapsedMs+' ms'+
  (r.heapMiB===null?'':' · '+r.heapMiB+' MiB');
 return [data.now?line(data.now):'当前不可用',data.now?.compact?'省内存模式':'常规模式',
  data.now?.heapMiB?'仅统计 JS 堆，非整机用量。':'宿主未提供 JS 堆用量。',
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

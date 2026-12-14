// A worker owns only a copy of the requested projection. The host retains
// generation ownership, the storage handle, publication and the CAS boundary.
import {EngineError} from './engine/common.mjs';

export function createWorkspaceTasks({
 version=globalThis.__TISYA_WORKSPACE_BUILD__,
 spawn=typeof Worker==='function'?()=>new Worker(new URL('./workspace-worker.js?v='+version,import.meta.url),{type:'module'}):null,
 timeout=120000,idle=60000
}={}){
 const pending=new Map(),stats={workerCompleted:0,workerFallbacks:0,workerTimeouts:0,workerCode:'IDLE'};
 let worker=null,serial=0,disabled=false,idleTimer=null;
 function close(){
  clearTimeout(idleTimer);
  if(worker){worker.terminate();worker=null;}
 }
 function unavailable(code){
  disabled=true;stats.workerCode=code;close();
  for(const job of pending.values()){clearTimeout(job.timer);job.resolve({fallback:code});}
  pending.clear();
 }
 function start(){
  const current=worker=spawn();
  current.onerror=event=>{if(current===worker){event.preventDefault?.();unavailable('WORKER_ERROR');}};
  current.onmessageerror=()=>{if(current===worker)unavailable('WORKER_MESSAGE');};
  current.onmessage=({data})=>{
   if(current!==worker)return;
   if(!version||data?.version!==version){unavailable('WORKER_VERSION');return;}
   const job=pending.get(data.id);
   if(!job)return;
   pending.delete(data.id);clearTimeout(job.timer);
   if(!pending.size){idleTimer=setTimeout(close,idle);idleTimer.unref?.();}
   if(data.error){
    const {code,message,details}=data.error;
    job.reject(new EngineError(code,message,details));
   }else if(Object.hasOwn(data,'value'))job.resolve({value:data.value});
   else job.resolve({fallback:'WORKER_MESSAGE'});
  };
 }
 async function run(kind,input,fallback){
  let result;
  if(!disabled&&spawn&&version){
   clearTimeout(idleTimer);
   try{if(!worker)start();}catch{unavailable('WORKER_ERROR');}
   if(worker)result=await new Promise(resolve=>{
    const id=++serial;
    const timer=setTimeout(()=>{stats.workerTimeouts++;unavailable('WORKER_TIMEOUT');},timeout);
    pending.set(id,{timer,resolve,reject:error=>resolve({error})});
    try{worker.postMessage({id,version,kind,input});}
    catch{pending.delete(id);clearTimeout(timer);resolve({fallback:'WORKER_MESSAGE'});if(!pending.size)close();}
   });
  }
  if(result?.error){stats.workerCode='WORKER_TASK_ERROR';throw result.error;}
  if(result&&'value'in result){stats.workerCompleted++;stats.workerCode='OK';return result.value;}
  stats.workerFallbacks++;
  if(result?.fallback||stats.workerCode==='IDLE')stats.workerCode=result?.fallback??'WORKER_UNAVAILABLE';
  return fallback();
 }
 return {run,report:()=>({...stats})};
}

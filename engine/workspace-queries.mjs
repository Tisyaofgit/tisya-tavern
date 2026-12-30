import {immutableValue} from './common.mjs'
import {workContract} from './parameter-registry.mjs'
const {check,plain,name,list}=workContract

// Bind once for a trusted display scope. Give each consumer only bind(owner).
// A read borrows one verified Matrix selector, never a persistent second view.
export function createWorkspaceQueries({
 select,current,permit,bindings={},tools={},signal,limit=4,capacity=128,timeoutMs=10000
},projectCell=null){
 const definition=ok=>check(ok,'DISPATCH_DEFINITION')
 const stale='DISPATCH_STALE',failed='DISPATCH_FAILED',timeout='DISPATCH_TIMEOUT'
 const fault=code=>Object.assign(Error(code),{code})
 const exact=(spec,keys)=>plain(spec)&&Object.keys(spec).every(k=>keys.includes(k))
 const validSignal=s=>s===undefined||s instanceof AbortSignal
 definition([select,current,permit].every(f=>typeof f==='function')&&plain(bindings)&&plain(tools)&&validSignal(signal))
 definition(Number.isSafeInteger(limit)&&limit>0&&limit<=128&&Number.isSafeInteger(capacity)&&capacity>=0&&capacity<=4096)
 definition(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=2147483647)
 const cells=new Map(),providers=new Map()
 for(const [key,spec]of Object.entries(bindings)){
  definition(name(key)&&exact(spec,['tableId','recordId','field','validate']))
  const {tableId,recordId,field,validate}=spec
  definition([tableId,recordId,field].every(v=>typeof v==='string'&&v.trim()&&!Object.hasOwn(Object.prototype,v)))
  definition(validate===undefined||typeof validate==='function')
  cells.set(key,{tableId,recordId,field,validate,address:JSON.stringify([tableId,recordId,field])})
 }
 for(const [key,spec]of Object.entries(tools)){
  definition(name(key)&&exact(spec,['pure','compute','validate'])&&spec.pure===true&&
   typeof spec.compute==='function'&&typeof spec.validate==='function')
  providers.set(key,{compute:spec.compute,validate:spec.validate})
 }
 const stats={reads:0,batches:0,fields:0,requests:0,started:0,joined:0,reused:0,failed:0,timedOut:0,cancelled:0}
 const pending=new Set(),queue=new Set(),jobs=new Map(),ready=new Map()
 let batch=null,running=0,waiting=0,epoch=0,closed=false,scheduled=false
 function live(){
  try{return !closed&&!signal?.aborted&&current()===true}catch{return false}
 }
 function grant(owner,mode,keys,cancel){
  const stamp=epoch
  check(validSignal(cancel),'DISPATCH_INPUT')
  const active=()=>stamp===epoch&&live()&&!cancel?.aborted
  check(active(),stale)
  const valid=()=>{
   try{return active()&&keys.every(key=>permit(owner,key,mode)===true)&&active()}catch{return false}
  }
  check(valid(),'DISPATCH_DENIED')
  return valid
 }
 function canonical(value,code){
  try{
   const result=immutableValue(value,code)
   if(JSON.stringify(result).length<=262144)return result
  }catch{/* never forward a provider's error or a caller's payload */}
  throw fault(code)
 }
 function create(key){
  const job={key,epoch,slots:0,waiters:new Set(),controller:new AbortController()}
  pending.add(job)
  job.timer=setTimeout(()=>finish(job,timeout),timeoutMs)
  return job
 }
 function join(job,valid,signal,keys){
  return new Promise((resolve,reject)=>{
   function end(code,value){
    if(!job.waiters.delete(entry))return
    waiting--
    signal?.removeEventListener('abort',abort)
    if(code)reject(fault(code))
    else resolve(value)
   }
   function abort(){
    end(stale)
    if(!job.waiters.size)finish(job,stale)
   }
   const entry={keys,valid,end,index:job.slots++}
   waiting++
   job.waiters.add(entry)
   signal?.addEventListener('abort',abort,{once:true})
  })
 }
 function finish(job,code,value){
  if(!pending.delete(job))return
  clearTimeout(job.timer)
  if(batch===job)batch=null
  if(job.key){
   jobs.delete(job.key)
   queue.delete(job)
   if(job.running)running--
   schedule()
  }
  for(const w of job.waiters)if(!w.valid())w.end(stale)
  if(!job.waiters.size||job.epoch!==epoch)code=stale
  if(code){
   if(code===timeout)stats.timedOut++
   else if(code===stale)stats.cancelled++
   else stats.failed++
   job.controller.abort()
  }else if(job.key&&capacity){
   if(ready.size===capacity)ready.delete(ready.keys().next().value)
   ready.set(job.key,value)
  }
  for(const w of job.waiters){
   if(job.key||code)w.end(code,value)
   else if(Object.hasOwn(value,w.index))w.end(null,value[w.index])
   else{stats.failed++;w.end(failed)}
  }
 }
 // Cache only the requested coordinates inside this synchronous selection.
 // Alias validation and access are separate even for a shared physical cell.
 function project(job,snapshot){
  if(!pending.has(job))return null
  if(job===batch)batch=null
  const tables=snapshot?.state?.tables
  if(!tables)return null
  const seen=new Map(),results=[]
  function readCell({address,tableId,recordId,field,validate}){
   if(!seen.has(address)){
    // A trusted narrow projector may resolve units, locked child rows and
    // display names before the dispatcher sees any scalar or reference.
    if(projectCell){
     const cell=projectCell({tableId,recordId,field})??{state:'missing',value:null}
     seen.set(address,canonical(cell,failed))
    }else{
     const row=tables[tableId]?.[recordId]
     const has=Object.hasOwn(row?.values??{},field)
     const state=!row?'missing':row.states?.[field]??(has?'known':'unset')
     const known=state==='known'||state==='derived'
     check(known||['missing','unknown','unset','none','not_applicable','cleared','error'].includes(state),failed)
     seen.set(address,canonical({state,value:known?row.values[field]:null},failed))
    }
    stats.fields++
   }
   const cell=seen.get(address)
   if(validate&&(cell.state==='known'||cell.state==='derived'))check(validate(cell.value)===true,failed)
   return structuredClone(cell)
  }
  for(const w of job.waiters){
   if(!w.valid()){w.end(stale);continue}
   try{results[w.index]=Object.fromEntries(w.keys.map(k=>[k,readCell(cells.get(k))]))}
   catch{/* a rejected alias must not suppress another caller's result */}
  }
  return results
 }
 async function load(job){
  try{
   stats.batches++
   const values=await select(snapshot=>project(job,snapshot))
   finish(job,Array.isArray(values)?null:failed,values)
  }catch{finish(job,failed)}
 }
 async function read(owner,keys,{signal}={}){
  check(list(keys)&&keys.length>0&&keys.length<=1024,'DISPATCH_INPUT')
  keys=[...keys]
  const valid=grant(owner,'read',keys,signal)
  check(keys.every(k=>cells.has(k)),'DISPATCH_INPUT')
  check(waiting<1024,'DISPATCH_BUSY')
  stats.reads++
  const first=!batch,job=batch??=create(null)
  const work=join(job,valid,signal,keys)
  if(first){
   queueMicrotask(()=>{if(batch===job)batch=null})
   void load(job)
  }
  const result=await work
  check(valid(),stale)
  return result
 }
 async function execute(job){
  try{
   const {compute,validate}=job.provider
   const value=await compute(job.input,job.controller.signal)
   if(!pending.has(job))return
   const result=canonical(value,failed)
   check(validate(result)===true,failed)
   finish(job,null,result)
  }catch{finish(job,failed)}
 }
 function schedule(){
  if(scheduled||!queue.size||running>=limit)return
  scheduled=true
  queueMicrotask(pump)
 }
 function pump(){
  scheduled=false
  while(queue.size&&running<limit){
   const job=queue.values().next().value
   queue.delete(job)
   for(const w of job.waiters)if(!w.valid())w.end(stale)
   if(!job.waiters.size){finish(job,stale);continue}
   job.running=true;running++;stats.started++
   void execute(job)
  }
 }
 async function call(owner,key,input,{signal}={}){
  check(name(key),'DISPATCH_INPUT')
  const valid=grant(owner,'tool',[key],signal)
  check(providers.has(key),'DISPATCH_INPUT')
  const data=canonical(input,'DISPATCH_INPUT')
  const id=key+'|'+JSON.stringify(data)
  check(valid(),stale)
  stats.requests++
  let result
  if(ready.has(id)){
   result=ready.get(id)
   ready.delete(id);ready.set(id,result);stats.reused++
   await Promise.resolve()
  }else{
   check(waiting<1024,'DISPATCH_BUSY')
   let job=jobs.get(id)
   if(job)stats.joined++
   else{
    job=create(id)
    job.provider=providers.get(key);job.input=data
    jobs.set(id,job);queue.add(job)
    schedule()
   }
   result=await join(job,valid,signal)
  }
  check(valid(),stale)
  return structuredClone(result)
 }
 function reset(){
  epoch++;ready.clear()
  for(const job of [...pending])finish(job,stale)
 }
 function close(){
  closed=true
  signal?.removeEventListener('abort',close)
  reset()
 }
 function bind(owner){
  definition(name(owner))
  check(live(),stale)
  return Object.freeze({read:(...args)=>read(owner,...args),call:(...args)=>call(owner,...args)})
 }
 if(signal?.aborted)close()
 else signal?.addEventListener('abort',close,{once:true})
 return Object.freeze({bind,reset,close,report:()=>({...stats,active:pending.size,retained:ready.size})})
}

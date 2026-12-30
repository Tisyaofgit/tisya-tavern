// Trusted host facade, one per STORE display generation. BASE still binds each
// caller's use/guard. Never pass this facade or physical field keys to a module.
import {compose,provide} from '../base/base.mjs'
import {createWork} from './work.mjs'
import {canonical} from '../base/value.mjs'

const assigned=new WeakMap()
const fault=code=>Object.assign(Error(code),{code})
const check=(ok,code='DISPATCH_DEFINITION')=>{if(!ok)throw fault(code)}
const stale='DISPATCH_STALE',failed='DISPATCH_FAILED',timeout='DISPATCH_TIMEOUT'
const exact=(value,keys)=>!!value&&Object.getPrototypeOf(value)===Object.prototype&&
 Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k))

export function createDispatcher({workspace,owners,slots=[],allow,capacity=128,timeoutMs=10000}){
 const signal=workspace?.signal
 check(signal&&!signal.aborted&&typeof workspace.read==='function'&&typeof workspace.invalidate==='function')
 check(Number.isSafeInteger(capacity)&&capacity>=0&&Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=2147483647)
 const base=compose({owners,slots,allow,signal})
 const scope=Symbol(),pending=new Map(),ready=new Map()
 const metrics={requests:0,started:0,joined:0,reused:0,evicted:0,failed:0,timedOut:0,cancelled:0}
 let sequence=0
 const current=()=>!signal.aborted&&signal===workspace.signal
 // Domain providers call this only AFTER identity and field grants. STORE
 // already gathers simultaneous and in-flight reads, and owns the only snapshot.
 async function read(keys){
  check(current(),stale)
  const result=await workspace.read(keys)
  check(current(),stale)
  return result
 }
 function remember(key,result){
  if(!capacity)return
  if(ready.size>=capacity){
   ready.delete(ready.keys().next().value)
   metrics.evicted++
  }
  ready.set(key,result)
 }
 const live=job=>pending.get(job.key)===job
 function finish(job,code,result){
  if(!live(job))return
  pending.delete(job.key)
  clearTimeout(job.timer)
  if(code){
   if(code===timeout)metrics.timedOut++
   else if(code===stale)metrics.cancelled++
   else metrics.failed++
   job.controller.abort()
  }else remember(job.key,result)
  for(const w of job.waiters){
   w.signal.removeEventListener('abort',w.cancel)
   if(code)w.reject(fault(code))
   else w.resolve(result) // BASE rechecks the full caller chain and clones per caller.
  }
  job.waiters.clear()
 }
 async function start(job,compute,input,returns){
  if(!live(job))return
  for(const w of job.waiters){
   try{w.guard()}catch{w.cancel()}
  }
  if(!live(job))return
  metrics.started++
  job.timer=setTimeout(()=>finish(job,timeout),timeoutMs)
  try{
   // No caller's private use, signal or permissions enter shared work.
   const value=await compute(input,job.controller.signal)
   if(!live(job))return
   const result=canonical(value,failed)
   check(exact(result,returns),failed)
   finish(job,null,result)
  }catch{finish(job,failed)}
 }
 // Opt in per trusted provider instance. Inputs must carry all dependencies,
 // including locale, units and rule version whenever these affect the answer.
 function pure(definition,compute){
  check(current(),stale)
  check(typeof compute==='function')
  const serial=++sequence
  const unit=provide(definition,({input,guard,signal:caller})=>{
   check(current(),stale)
   guard()
   const data=canonical(input,'DISPATCH_INPUT')
   const key=serial+'|'+JSON.stringify(data)
   metrics.requests++
   if(ready.has(key)){
    metrics.reused++
    const result=ready.get(key)
    ready.delete(key)
    ready.set(key,result)
    return result
   }
   let job=pending.get(key)
   if(job)metrics.joined++
   else{
    job={key,controller:new AbortController(),waiters:new Set()}
    pending.set(key,job)
    queueMicrotask(()=>start(job,compute,data,unit.spec.returns))
   }
   return new Promise((resolve,reject)=>{
    const w={guard,signal:caller,resolve,reject,cancel(){
     if(!job.waiters.delete(w))return
     caller.removeEventListener('abort',w.cancel)
     reject(fault(stale))
     if(!job.waiters.size)finish(job,stale)
    }}
    job.waiters.add(w)
    caller.addEventListener('abort',w.cancel,{once:true})
   })
  })
  const d=unit.spec
  check(d.kind==='query'&&!d.reads.length&&!d.selects&&
   !Object.keys(d.dependsOn).length&&!Object.keys(d.optional).length)
  assigned.set(unit,scope)
  return unit
 }
 // The host registers a write-side workflow as a normal receipt-bearing
 // command. No pending computation, dry run or query holds a write handle.
 function action(definition,options){
  check(current(),stale)
  const run=createWork({...options,signal})
  const unit=provide(definition,async({input,guard})=>{
   guard()
   const {intentRef,...args}=input
   return {receipt:await run({intentRef,input:args},guard)}
  })
  check(unit.spec.kind==='command'&&unit.spec.returns.length===1)
  for(const t of options.tasks)for(const k of ['reads','writes'])
   check(t[k].every(field=>unit.spec[k].includes(field)),'DISPATCH_SCOPE')
  assigned.set(unit,scope)
  return unit
 }
 function preview(units,config){
  const list=[...units]
  check(list.every(unit=>!assigned.has(unit)||assigned.get(unit)===scope),'DISPATCH_SCOPE')
  return base.preview(list,config)
 }
 signal.addEventListener('abort',()=>{
  ready.clear()
  for(const job of [...pending.values()])finish(job,stale)
 },{once:true})
 function dispose(){
  // Late cleanup of the previous generation cannot invalidate its successor.
  if(current())workspace.invalidate()
  return base.dispose()
 }
 const report=()=>({...metrics,active:pending.size,retained:ready.size,closed:!current()})
 // Ordinary queries and commands use BASE unchanged. A command still goes
 // to its original owner with its own intentRef and durable receipt boundary.
 return Object.freeze({...base,preview,read,pure,action,dispose,report,baseReport:base.report})
}

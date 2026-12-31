import {workContract} from './parameter-registry.mjs'
const {check}=workContract

// Serialize admissions by owner. Only completion is shared: another
// caller must run its own guards, snapshot and receipt lookup.
export function createSerialQueue(){
 const tails=new Map()
 const idle=Promise.resolve()
 let pending=0
 function barrier(key){return tails.get(key)??idle}
 function enqueue(operation,key){
  const job=barrier(key).then(operation)
  ++pending
  function finish(){
   --pending
   if(tails.get(key)===tail)tails.delete(key)
  }
  const tail=job.then(finish,finish)
  tails.set(key,tail)
  return job
 }
 return Object.freeze({enqueue,barrier,pending:()=>pending})
}

// Bounded reuse of pure compiled definitions. Discarding a plan must
// only cost a recompile. Never cache an exception or a pending operation.
export function createPlanCache(capacity=256){
 check(Number.isSafeInteger(capacity)&&capacity>0,'DISPATCH_DEFINITION')
 const cache=new Map()
 let hits=0,built=0
 function get(key,make){
  if(cache.has(key)){
   const value=cache.get(key)
   cache.delete(key);cache.set(key,value)
   hits++
   return value
  }
  const result=make()
  if(cache.size===capacity)cache.delete(cache.keys().next().value)
  cache.set(key,result)
  built++
  return result
 }
 return Object.freeze({get,clear:()=>cache.clear(),report:()=>({built,hits})})
}

// A frozen selection from either a key list or a local-to-formal map.
export function pickFields(keys,get){
 const entry=keys instanceof Map?([local,key])=>[local,get(key)]:key=>[key,get(key)]
 return Object.freeze(Object.fromEntries(Array.from(keys,entry)))
}

// The caller owns the scope and decides what constitutes the same work.
// A missing key is distinct from a computed false, zero or null.
export function oncePerKey(map,key,make){
 if(!map.has(key))map.set(key,make())
 return map.get(key)
}

// Preserve registration order. Only the owner knows whether two rows
// represent the same occurrence and should be collapsed before indexing.
export function appendIndex(index,key,row){
 oncePerKey(index,key,()=>[]).push(row)
}

// Share the exact in-flight promise. Pure sources may retain successes
// within this scope. Deliveries have identity keys, no result cache and
// their own acceptance checks once the operation has started.
export function createJobShare({guard,delivery=false,count}){
 const jobs=delivery?new WeakMap():new Map()
 return (key,run,retain=false)=>{
  guard()
  const pending=jobs.get(key)
  count(!!pending)
  if(pending)return pending
  if(delivery)check(key!==null&&(typeof key==='object'||typeof key==='function'),'DISPATCH_INPUT')
  const start=Promise.resolve().then(()=>{guard();return run()})
  const result=delivery?start:start.then(value=>{guard();return value})
  const job=retain&&!delivery
   ?result.catch(error=>{jobs.delete(key);throw error})
   :result.finally(()=>jobs.delete(key))
  jobs.set(key,job)
  return job
 }
}

// Open only while requests can still enter the same snapshot. A selector
// may borrow synchronously, so the owner can close admission even earlier.
export function createBatchWindow(open,accepts=()=>true){
 let queued=null
 return key=>{
  if(!queued){
   queued=new Map()
   queueMicrotask(()=>{queued=null})
  }
  if(queued.has(key)&&!accepts(queued.get(key)))queued.delete(key)
  return oncePerKey(queued,key,()=>open(key))
 }
}

// Ordered requests over a shared authorization scope. Entries are already
// sanitized by the caller. An oversized append cannot pollute prior work.
export function createBatchReader({capture,prepare,identify,load,limit,overflow,stale}){
 const collect=createBatchWindow(()=>({current:capture(),entries:new Map()}),group=>group.current())
 return async request=>{
  const items=prepare(request)
  if(!items.length)return []
  const keys=items.map(identify)
  const group=collect(),added=new Map()
  for(const [i,key] of keys.entries())if(!group.entries.has(key))added.set(key,items[i])
  if(group.entries.size+added.size>limit)overflow()
  for(const [key,item] of added)group.entries.set(key,item)
  group.job??=Promise.resolve().then(async()=>{
   if(!group.current())stale()
   const entries=[...group.entries.values()]
   const values=await load(entries)
   if(!group.current()||!Array.isArray(values)||values.length!==entries.length)stale()
   const byKey=new Map()
   let i=0
   for(const key of group.entries.keys())byKey.set(key,values[i++])
   return byKey
  })
  const result=await group.job
  if(!group.current())stale()
  return keys.map(key=>{
   const value=result.get(key)??null
   return value&&typeof value==='object'?structuredClone(value):value
  })
 }
}

// A host can opt several read-only queues into the same in-flight scope.
// Only exact registered directories meet here. Waiters, deadlines, limits
// and completed results stay in the individual queues.
const flightScopes=new WeakMap()
export function createToolFlights(){
 const scope=Object.freeze({})
 flightScopes.set(scope,new WeakMap())
 return scope
}
function bindFlights(scope,directory){
 if(scope===undefined)return null
 const directories=flightScopes.get(scope)
 check(directories,'DISPATCH_DEFINITION')
 if(!directory)return null
 const pool=oncePerKey(directories,directory,()=>({pending:new Map(),epoch:0}))
 let floor=0
 function acquire(job,receive){
  const previous=pool.pending.get(job.key)
  const join=previous&&previous.epoch>=floor
  const flight=join?previous:{epoch:pool.epoch,listeners:new Set(),controller:new AbortController()}
  if(!join)pool.pending.set(job.key,flight)
  function forget(){
   if(pool.pending.get(job.key)===flight)pool.pending.delete(job.key)
  }
  // The last departing queue cancels the provider. An earlier departure
  // (including a timeout) has no authority over another queue's result.
  function leave(){
   flight.listeners.delete(deliver)
   if(!flight.listeners.size){forget();flight.controller.abort()}
  }
  function deliver(code,value){
   job.controller.signal.removeEventListener('abort',leave)
   receive(code,value)
  }
  flight.listeners.add(deliver)
  job.controller.signal.addEventListener('abort',leave,{once:true})
  if(join)return null
  return {signal:flight.controller.signal,complete(code,value){
   forget()
   for(const listener of flight.listeners)listener(code,value)
   flight.listeners.clear()
  }}
 }
 // A reset caller must not rejoin work kept alive by a different queue.
 return {acquire,reset(){floor=++pool.epoch}}
}

// A single trusted scope may combine field reads and pure computations.
// Reads share one synchronous resolver. Computations join by canonical
// input and provider identity. Each consumer keeps its own live grant.
export function createServiceQueue({select,limit,capacity,retainAll=false,timeoutMs,flights,directory}){
 const shared=bindFlights(flights,directory)
 const stale='DISPATCH_STALE',failed='DISPATCH_FAILED',timeout='DISPATCH_TIMEOUT'
 const fault=code=>Object.assign(Error(code),{code})
 const stats={reads:0,batches:0,requests:0,started:0,joined:0,reused:0,failed:0,timedOut:0,cancelled:0}
 const pending=new Set(),queue=new Set(),jobs=new Map(),ready=new Map()
 const pinned=retainAll?new Set():null
 let running=0,waiting=0,epoch=0,scheduled=false
 const collect=createBatchWindow(()=>create(null),job=>pending.has(job)&&!job.sealed)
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
  if(job.key){
   jobs.delete(job.key)
   queue.delete(job)
   if(job.running)running--
   schedule()
  }
  for(const w of job.waiters)if(!w.valid())w.end(stale)
  if(!job.waiters.size||job.epoch!==epoch)code=stale
  if(code){
   pinned?.delete(job.key)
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
 function project(job,resolve){
  if(!pending.has(job))return null
  job.sealed=true
  if(!resolve)return null
  const results=[]
  for(const w of job.waiters){
   if(!w.valid()){w.end(stale);continue}
   try{results[w.index]=resolve(w.keys)}
   catch{/* a rejected alias must not suppress another caller's result */}
  }
  return results
 }
 async function load(job){
  try{
   stats.batches++
   const values=await select(resolve=>project(job,resolve))
   finish(job,Array.isArray(values)?null:failed,values)
  }catch{finish(job,failed)}
 }
 async function read(keys,valid,signal){
  check(waiting<1024,'DISPATCH_BUSY')
  stats.reads++
  const job=collect()
  const work=join(job,valid,signal,keys)
  if(job.slots===1)void load(job)
  const result=await work
  check(valid(),stale)
  return result
 }
 async function execute(job){
  const complete=(code,value)=>finish(job,code,value)
  const owner=shared?shared.acquire(job,complete):{signal:job.controller.signal,complete}
  if(!owner){stats.joined++;return}
  stats.started++
  try{
   const value=await job.compute(owner.signal)
   owner.complete(null,value)
  }catch{owner.complete(failed)}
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
   job.running=true;running++
   void execute(job)
  }
 }
 async function call(id,compute,valid,signal){
  stats.requests++
  let result
  if(pinned&&!pinned.has(id)){
   check(pinned.size<capacity,'DISPATCH_BUSY')
   if(!ready.has(id))check(waiting<1024,'DISPATCH_BUSY')
   pinned.add(id)
  }
  if(ready.has(id)){
   result=ready.get(id)
   ready.delete(id);ready.set(id,result);stats.reused++
   await Promise.resolve()
  }else{
   check(waiting<1024,'DISPATCH_BUSY')
   const job=oncePerKey(jobs,id,()=>{
    const entry=create(id)
    entry.compute=compute
    queue.add(entry)
    schedule()
    return entry
   })
   if(job.slots)stats.joined++
   result=await join(job,valid,signal)
  }
  check(valid(),stale)
  return structuredClone(result)
 }
 // End a wave without forgetting its pure results. LRU promotion
 // keeps the current wave pinned while older calls make room for it.
 function advance(){
  for(const job of [...pending])finish(job,stale)
  pinned?.clear()
 }
 function reset(){
  shared?.reset()
  epoch++;ready.clear();advance()
 }
 return Object.freeze({read,call,advance,reset,report:()=>({...stats,active:pending.size,retained:ready.size})})
}

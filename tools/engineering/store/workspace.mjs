// STORE experiment. One trusted host binding per display scope, NOT a global cache.
// load(keys,signal) proves the owner, head and requested cells in one read transaction.
// Each key already denotes a concrete, permitted field in this binding.
const fault=code=>Object.assign(Error(code),{code})
const stale=()=>fault('STORE_STALE')
const unavailable=()=>fault('STORE_UNAVAILABLE')
const record=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype

export function createWorkspace({signal,load,allowed,subscribe}){
 if(!signal||signal.aborted||typeof load!=='function'||typeof allowed!=='function')throw stale()
 const counts={requests:0,loads:0,fields:0,reused:0,invalidations:0,denied:0,
  unavailable:0,stale:0,cleanupErrors:0}
 let closed=false,unsubscribe
 function empty(){
  return {controller:new AbortController(),stamp:null,values:new Map(),pending:new Set(),scheduled:false}
 }
 let current=empty()
 const valid=batch=>!closed&&!signal.aborted&&current===batch
 const ok=key=>{
  if(typeof key!=='string'||!key||Object.hasOwn(Object.prototype,key))return false
  try{return allowed(key)===true}catch{return false}
 }
 function reject(batch,call,error){
  if(!batch.pending.delete(call))return
  if(error.code==='STORE_STALE')counts.stale++
  else counts.unavailable++
  call.reject(error)
 }
 function clear(batch,error){
  if(batch!==current)return
  current=empty()
  batch.values.clear()
  batch.stamp=null
  for(const call of batch.pending)reject(batch,call,error)
  batch.controller.abort()
 }
 function invalidate(){
  if(closed)return
  counts.invalidations++
  clear(current,stale())
 }
 function dispose(){
  if(closed)return
  closed=true
  signal.removeEventListener('abort',dispose)
  clear(current,stale())
  current.controller.abort()
  try{unsubscribe?.()}catch{counts.cleanupErrors++}
  unsubscribe=undefined
 }
 async function drain(batch){
  if(!valid(batch))return
  const calls=[...batch.pending]
  const missing=new Set()
  for(const call of calls){
   if(!call.keys.every(ok)){reject(batch,call,unavailable());continue}
   for(const k of call.keys){
    if(batch.values.has(k)||missing.has(k))counts.reused++
    else missing.add(k)
   }
  }
  if(missing.size){
   const keys=[...missing]
   counts.loads++
   counts.fields+=keys.length
   const snapshot=await load(keys.slice(),batch.controller.signal)
   if(!valid(batch))return
   const {revision,token,values}=snapshot??{}
   if(!Number.isSafeInteger(revision)||revision<0||typeof token!=='string'||!token||
      !record(values)||Object.keys(values).some(k=>!missing.has(k)))throw unavailable()
   // A late first request for an unplanned field needs a new proof. Never
   // combine its value with fields from a different generation.
   if(batch.stamp&&(token!==batch.stamp.token||revision!==batch.stamp.revision))throw stale()
   batch.stamp={revision,token}
   for(const k of keys){
    if(!ok(k))throw stale()
    // Missing cells are not negative-cached. A consumer of other valid keys
    // can still succeed without learning of that failure.
    if(Object.hasOwn(values,k)&&values[k]!==undefined)batch.values.set(k,structuredClone(values[k]))
   }
  }
  for(const call of calls){
   if(!batch.pending.has(call))continue
   if(!valid(batch))return
   if(!call.keys.every(k=>ok(k)&&batch.values.has(k))){reject(batch,call,unavailable());continue}
   const values=Object.fromEntries(call.keys.map(k=>[k,structuredClone(batch.values.get(k))]))
   batch.pending.delete(call)
   call.resolve({revision:batch.stamp.revision,values})
  }
 }
 function schedule(batch){
  if(batch.scheduled||!batch.pending.size||!valid(batch))return
  batch.scheduled=true
  queueMicrotask(async()=>{
   try{await drain(batch)}
   catch(error){clear(batch,error?.code==='STORE_STALE'?stale():unavailable())}
   finally{batch.scheduled=false;schedule(batch)}
  })
 }
 async function read(keys){
  const batch=current
  if(!valid(batch))throw stale()
  counts.requests++
  if(!Array.isArray(keys)||!keys.length||keys.length>256||![...keys].every(ok)){
   counts.denied++
   throw unavailable()
  }
  const request=[...new Set(keys)]
  const result=await new Promise((resolve,reject)=>{
   batch.pending.add({keys:request,resolve,reject})
   schedule(batch)
  })
  if(!valid(batch)||!request.every(ok)){counts.stale++;throw stale()}
  return result
 }
 signal.addEventListener('abort',dispose,{once:true})
 try{
  if(subscribe){
   const off=subscribe(invalidate)
   if(typeof off!=='function')throw unavailable()
   if(closed)off()
   else unsubscribe=off
  }
 }catch{dispose();throw unavailable()}
 const report=()=>({...counts,closed,pending:current.pending.size,retained:current.values.size})
 // Bind each BASE display composition to this generation's signal. Changing
 // generation cancels even results already handed off for async formatting.
 return Object.freeze({read,invalidate,dispose,report,get signal(){return current.controller.signal}})
}

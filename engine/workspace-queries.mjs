import {oncePerKey,createServiceQueue} from './service-batch.mjs'
import {serviceProvider,serviceIndex} from './service-registry.mjs'
import {serviceData,createServiceScope,computeServiceTool} from './service-tools.mjs'
import {workContract} from './parameter-registry.mjs'
const {check,plain,name,list}=workContract

// Bind once for a trusted display scope. Give each consumer only bind(owner).
// A read borrows one verified Matrix selector, never a persistent second view.
export function createWorkspaceQueries({
 select,current,permit,bindings={},tools={},signal,limit=4,capacity=128,retainAll=false,timeoutMs=10000,flights
},projectCell=null,scope=createServiceScope(capacity)){
 const definition=ok=>check(ok,'DISPATCH_DEFINITION')
 const stale='DISPATCH_STALE',failed='DISPATCH_FAILED'
 const fault=code=>Object.assign(Error(code),{code})
 const exact=(spec,keys)=>plain(spec)&&Object.keys(spec).every(k=>keys.includes(k))
 const validSignal=s=>s===undefined||s instanceof AbortSignal
 definition([select,current,permit].every(f=>typeof f==='function')&&plain(bindings)&&plain(tools)&&validSignal(signal))
 definition(Number.isSafeInteger(limit)&&limit>0&&limit<=128&&Number.isSafeInteger(capacity)&&capacity>=0&&capacity<=4096)
 definition(typeof retainAll==='boolean'&&(!retainAll||capacity>0))
 definition(Number.isSafeInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=2147483647)
 const cells=new Map(),providers=new Map()
 for(const [key,spec]of Object.entries(bindings)){
  definition(name(key)&&exact(spec,['tableId','recordId','field','validate']))
  const {tableId,recordId,field,validate}=spec
  definition([tableId,recordId,field].every(v=>typeof v==='string'&&v.trim()&&!Object.hasOwn(Object.prototype,v)))
  definition(validate===undefined||typeof validate==='function')
  cells.set(key,{tableId,recordId,field,validate,address:JSON.stringify([tableId,recordId,field])})
 }
 const directory=serviceIndex(tools)
 for(const [key,spec]of Object.entries(tools))providers.set(key,directory?spec:serviceProvider(key,spec))
 let epoch=0,closed=false,fields=0
 const service=createServiceQueue({limit,capacity,retainAll,timeoutMs,flights,directory,
  select:borrow=>select(snapshot=>borrow(resolver(snapshot)))})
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
   const result=serviceData.snapshot(value)
   if(JSON.stringify(result).length<=262144)return result
  }catch{/* never forward a provider's error or a caller's payload */}
  throw fault(code)
 }
 // Resolve each physical coordinate once. Alias validation and access
 // remain independent even if two modules read the same cell.
 function resolver(snapshot){
  const tables=snapshot?.state?.tables
  if(!tables)return null
  const seen=new Map()
  function readCell({address,tableId,recordId,field,validate}){
   const cell=oncePerKey(seen,address,()=>{
    let result
    if(projectCell){
     result=projectCell({tableId,recordId,field})??{state:'missing',value:null}
    }else{
     const row=tables[tableId]?.[recordId]
     const has=Object.hasOwn(row?.values??{},field)
     const state=!row?'missing':row.states?.[field]??(has?'known':'unset')
     const known=state==='known'||state==='derived'
     check(known||['missing','unknown','unset','none','not_applicable','cleared','error'].includes(state),failed)
     result={state,value:known?row.values[field]:null}
    }
    const value=canonical(result,failed)
    fields++
    return value
   })
   if(validate&&(cell.state==='known'||cell.state==='derived'))check(validate(cell.value)===true,failed)
   return structuredClone(cell)
  }
  return keys=>Object.fromEntries(keys.map(k=>[k,readCell(cells.get(k))]))
 }
 async function read(owner,keys,{signal}={}){
  check(Array.isArray(keys)&&keys.length>0&&keys.length<=1024,'DISPATCH_INPUT')
  keys=canonical(keys,'DISPATCH_INPUT')
  check(list(keys),'DISPATCH_INPUT')
  const valid=grant(owner,'read',keys,signal)
  check(keys.every(k=>cells.has(k)),'DISPATCH_INPUT')
  const result=await service.read(keys,valid,signal)
  check(valid(),stale)
  return result
 }
 async function call(owner,key,input,{signal}={}){
  if(directory)key=directory.resolve(key)
  check(name(key),'DISPATCH_INPUT')
  const valid=grant(owner,'tool',[key],signal)
  check(providers.has(key),'DISPATCH_INPUT')
  let data=canonical(input,'DISPATCH_INPUT')
  if(directory){
   try{data=serviceData.snapshot(directory.input(key,data))}
   catch{throw fault(failed)}
  }
  const id=key+'|'+JSON.stringify(data)
  check(valid(),stale)
  const {compute,validate}=providers.get(key)
  const value=await service.call(id,async cancel=>{
   const computed=await computeServiceTool(compute,data,cancel,scope)
   if(cancel.aborted)return
   const result=canonical(computed,failed)
   check(validate(result)===true,failed)
   return result
  },valid,signal)
  check(valid(),stale)
  return value
 }
 function reset(){
  epoch++
  service.reset()
  scope.clear()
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
 return Object.freeze({bind,reset,close,advance:service.advance,report:()=>({...service.report(),...scope.report(),fields})})
}

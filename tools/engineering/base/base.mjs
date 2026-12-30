// BASE design experiment. Trusted product declarations only. No plugin evaluation,
// product registration, data store, automatic migration or global service locator.
const fail=code=>{throw Object.assign(new Error(code),{code})}
const check=(condition,code='BASE_DEFINITION')=>{if(!condition)fail(code)}
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const key=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const id=x=>typeof x==='string'&&x.split('.').length===3&&x.split('.').every(p=>key.test(p))
const version=x=>Number.isSafeInteger(x)&&x>0
const scopes=['host','story','window','task']
const freeze=x=>{
 if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}
 return x
}
const names=(xs,required=false)=>Array.isArray(xs)&&(!required||xs.length>0)&&
 [...xs].every(k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9-]*$/.test(k)&&!Object.hasOwn(Object.prototype,k))&&
 new Set(xs).size===xs.length
const trusted=new WeakSet()
const sameKeys=(obj,keys)=>plain(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
const copy=(obj,keys,code)=>{
 check(sameKeys(obj,keys),code)
 try{return structuredClone(obj)}catch{fail(code)}
}

// A definition travels with the owning function. Only the named ports are linked.
// Input/output lists constrain the envelope. Each domain still checks its values.
export function provide(definition,run){
 const d=structuredClone(definition)
 check(plain(d)&&id(d.id)&&version(d.version)&&typeof run==='function')
 check(typeof d.owner==='string'&&/^[A-Z]+$/.test(d.owner)&&scopes.includes(d.scope))
 check(['view','query','command'].includes(d.kind))
 check(names(d.inputs)&&names(d.returns,true)&&names(d.reads)&&names(d.writes))
 check(names(d.permissions,true)&&names(d.checks,true)&&d.onDisable==='release')
 for(const k of ['dependsOn','optional']){
  d[k]??={}
  check(plain(d[k])&&Object.entries(d[k]).every(([name,v])=>id(name)&&version(v)))
 }
 check(!Object.keys(d.optional).some(x=>Object.hasOwn(d.dependsOn,x)))
 if(d.kind==='command'){
  check(d.writes.length>0&&d.receipt!=='none'&&typeof d.receipt==='string'&&key.test(d.receipt)&&
    d.inputs.includes('intentRef')&&d.returns.includes('receipt'),'BASE_RECEIPT')
 }else check(!d.writes.length&&d.receipt==='none','BASE_QUERY_WRITE')
 if(d.kind==='view'){
  check(d.scope==='window'&&sameKeys(d.entry,['slot','title','order'])&&
   typeof d.entry.title==='string'&&d.entry.title.trim()&&Number.isSafeInteger(d.entry.order),'BASE_SLOT')
 }else check(!Object.hasOwn(d,'entry'),'BASE_SLOT')
 const fields=['id','owner','kind','version','scope','inputs','returns','permissions','checks','onDisable','reads','writes','receipt','dependsOn','optional']
 if(Object.hasOwn(d,'selects')){
  check(d.kind==='query'&&d.inputs.includes('fields')&&plain(d.selects)&&names(Object.keys(d.selects),true)&&
   Object.values(d.selects).every(p=>typeof p==='string'&&key.test(p)),'BASE_SELECT')
  fields.push('selects')
 }
 if(d.kind==='view')fields.push('entry')
 check(sameKeys(d,fields))
 const unit=Object.freeze({spec:freeze(d),run})
 trusted.add(unit)
 return unit
}

function link(units,off,owners,slots){
 const graph=new Map(),writers=new Map(),ordered=[],visiting=new Set()
 for(const unit of units){
  check(trusted.has(unit),'BASE_DEFINITION')
  const d=unit.spec
  check(owners.has(d.owner),'BASE_OWNER')
  check(!graph.has(d.id),'BASE_DUPLICATE')
  if(d.entry)check(slots.has(d.entry.slot),'BASE_SLOT')
  for(const fact of d.writes){
   check(!writers.has(fact)||writers.get(fact)===d.owner,'BASE_WRITER_CONFLICT')
   writers.set(fact,d.owner)
  }
  graph.set(d.id,{unit,deps:[],optional:[]})
 }
 const disabled=new Set(off)
 for(const name of disabled)check(graph.has(name),'BASE_UNKNOWN')
 function visit(node){
  if(node.finished)return
  check(!visiting.has(node),'BASE_CYCLE')
  visiting.add(node)
  const d=node.unit.spec
  node.active=!disabled.has(d.id)
  for(const optional of [false,true]){
   const edges=optional?d.optional:d.dependsOn
   for(const [name,v] of Object.entries(edges)){
    const source=graph.get(name)
    if(optional&&(!source||source.unit.spec.version!==v))continue
    check(source,'BASE_MISSING')
    const target=source.unit.spec
    check(target.version===v,'BASE_VERSION')
    check(scopes.indexOf(target.scope)<=scopes.indexOf(d.scope),'BASE_SCOPE')
    // Data dependencies are read-only. Commands are invoked separately by a trusted action.
    check(target.kind==='query','BASE_EDGE')
    visit(source)
    if(optional){if(source.active)node.optional.push(source)}
    else{node.deps.push(source);if(!source.active)node.active=false}
   }
  }
  visiting.delete(node)
  node.finished=true
  ordered.push(node)
 }
 for(const node of graph.values())visit(node)
 return {ordered,graph}
}

// One composition per host-owned story & permission epoch. The caller revokes
// the epoch irreversibly by aborting signal on switch, permission change or exit.
export function compose({owners,slots,signal,allow=()=>false}){
 check(signal&&!signal.aborted&&typeof signal.addEventListener==='function','BASE_STALE')
 const validOwners=new Set(owners),validSlots=new Set(slots)
 let state={graph:new Map(),ordered:[]},epoch=0,ended=false,publishing=false
 const listeners=new Set(),leases=new Set()
 const counters={published:0,opened:0,closed:0,cleanupErrors:0,refreshErrors:0,rejected:0}
 const active=()=>!ended&&!signal.aborted
 const valid=n=>active()&&n.active&&state.graph.get(n.unit.spec.id)?.stamp===n.stamp
 function permits(principals,p){
  try{return principals.every(c=>allow(c.owner,c.id,p)===true)}catch{return false}
 }
 function choices(d,principals){
  return Object.fromEntries(Object.entries(d.selects).filter(([,p])=>permits(principals,p)))
 }
 function allowed(n,chain=[]){
  if(!valid(n))return false
  const d=n.unit.spec,principals=[...chain,d]
  // Each caller must also have the provider's permission in the same scope.
  try{
   return d.permissions.every(p=>permits(principals,p))&&
    (!d.selects||Object.keys(choices(d,principals)).length>0)&&
    n.deps.every(x=>allowed(x,principals))
  }catch{return false}
 }
 function cleanup(fn){
  try{return Promise.resolve(fn()).catch(()=>{counters.cleanupErrors++})}
  catch{counters.cleanupErrors++;return Promise.resolve()}
 }
 function refresh(){
  for(const listener of [...listeners]){
   if(!active()||!listeners.has(listener))continue
   try{Promise.resolve(listener(epoch)).catch(()=>{counters.refreshErrors++})}
   catch{counters.refreshErrors++}
  }
 }
 function preview(units,{off=[]}={}){
  check(active()&&!publishing,'BASE_STALE')
  const original=state
  const next=link(units,off,validOwners,validSlots)
  for(const n of next.ordered){
   const prior=original.graph.get(n.unit.spec.id)
   const equal=k=>prior[k].length===n[k].length&&prior[k].every((p,i)=>p.stamp===n[k][i].stamp)
   const retain=prior?.unit===n.unit&&prior.active===n.active&&equal('deps')&&equal('optional')
   n.stamp=retain?prior.stamp:Symbol()
  }
  const changed=(a,b)=>a.ordered.filter(n=>b.graph.get(n.unit.spec.id)?.stamp!==n.stamp)
  const before=changed(original,next),after=changed(next,original)
  const stop=before.filter(n=>n.active).reverse()
  const impact=freeze({stop:stop.map(n=>n.unit.spec.id),start:after.filter(n=>n.active).map(n=>n.unit.spec.id),
   blocked:next.ordered.filter(n=>!n.active&&!off.includes(n.unit.spec.id)).map(n=>n.unit.spec.id)})
  let used=false
  async function apply(){
   check(!used&&active()&&state===original&&!publishing,'BASE_STALE')
   used=true
   if(!before.length&&!after.length)return epoch
   publishing=true
   try{
    state=next
    epoch++
    counters.published++
    const jobs=[]
    for(const node of stop)for(const lease of [...leases])if(lease.node.stamp===node.stamp)jobs.push(lease.close())
    refresh()
    await Promise.all(jobs)
    return epoch
   }finally{publishing=false}
  }
  return Object.freeze({impact,apply})
 }
 function start(node,input={}){
  check(node&&valid(node),'BASE_STALE')
  check(allowed(node),'BASE_DENIED')
  const controller=new AbortController(),releases=[]
  let closing
  const alive=()=>!controller.signal.aborted&&allowed(node)
  const close=()=>{
   if(closing)return closing
   const done=Promise.withResolvers()
   closing=done.promise
   leases.delete(lease)
   counters.closed++
   controller.abort()
   ;(async()=>{for(const fn of releases.reverse())await cleanup(fn);done.resolve()})()
   return closing
  }
  const lease={node,close}
  leases.add(lease)
  counters.opened++
  const defer=async fn=>{
   check(typeof fn==='function','BASE_CLEANUP')
   if(controller.signal.aborted)await cleanup(fn)
   else releases.push(fn)
  }
  // A query can await asynchronous resource release before returning. Keep
  // every successful field selection valid until delivery, including nested
  // requests. Closing the lease itself is expected, losing the scope is not.
  const approvals=node.unit.spec.kind==='query'?[]:null
  async function invoke(n,data,parents=[]){
   const d=n.unit.spec
   let requested
   const next=[...parents,d]
   const permitted=()=>allowed(n,parents)&&(!requested||requested.every(p=>permits(next,p)))
   const guard=()=>check(alive()&&permitted(),'BASE_STALE')
   guard()
   const use=Object.freeze(Object.fromEntries([...n.deps,...n.optional].filter(p=>allowed(p,next))
    .map(p=>[p.unit.spec.id,(args={})=>invoke(p,args,next)])))
   const input=copy(data,d.inputs,'BASE_INPUT')
   if(d.selects){
    check(Array.isArray(input.fields)&&input.fields.length>0&&input.fields.length<=64,'BASE_SELECT')
    const visible=choices(d,next)
    requested=[...new Set(input.fields)].map(f=>{
     check(typeof f==='string'&&Object.hasOwn(visible,f),'BASE_SELECT')
     return visible[f]
    })
    guard()
   }
   if(d.kind==='command')check(typeof input.intentRef==='string'&&input.intentRef.trim(),'BASE_RECEIPT')
   const out=await n.unit.run({input,use,guard,signal:controller.signal,defer})
   if(d.kind==='view')await defer(out?.dispose)
   guard()
   const value=copy(d.kind==='view'?out.value:out,d.returns,'BASE_OUTPUT')
   if(d.kind==='command')check(value.receipt!=null,'BASE_RECEIPT')
   approvals?.push(permitted)
   return value
  }
  const ready=(async()=>{
   try{
    const value=await invoke(node,input)
    check(alive(),'BASE_STALE')
    if(node.unit.spec.kind!=='view')await close()
    if(approvals)check(approvals.every(permitted=>permitted()),'BASE_STALE')
    return value
   }catch(error){
    counters.rejected++
    const stale=!alive()
    await close()
    if(stale)fail('BASE_STALE')
    throw error
   }
  })()
  return Object.freeze({ready,close})
 }
 const menu=slot=>state.ordered.filter(n=>n.unit.spec.entry?.slot===slot&&allowed(n)&&n.unit.spec.kind==='view')
  .map(n=>({id:n.unit.spec.id,...n.unit.spec.entry,open:args=>start(n,args)}))
  .sort((a,b)=>a.order-b.order||(a.id<b.id?-1:1))
 // Host inspection only. Do not hand out function handles or hidden fields.
 function describe(consumerId){
  const caller=state.graph.get(consumerId)
  const scoped=consumerId!==undefined
  if(scoped&&(!caller||!allowed(caller)))return freeze([])
  const chain=scoped?[caller.unit.spec]:[]
  const candidates=scoped?[...caller.deps,...caller.optional]:state.ordered
  return freeze(candidates.filter(n=>allowed(n,chain)).map(n=>{
   const d=n.unit.spec
   const principals=[...chain,d]
   const selects=d.selects?{selects:choices(d,principals)}:{}
   if(scoped)return {id:d.id,version:d.version,inputs:d.inputs,returns:d.returns,...selects}
   const optional=Object.fromEntries(n.optional.filter(p=>allowed(p,principals))
    .map(p=>[p.unit.spec.id,p.unit.spec.version]))
   return {...d,optional,...selects}
  }))
 }
 // call() and preview() are for trusted wiring. UI receives only menu items.
 function call(name,input){
  const n=state.graph.get(name)
  check(n&&n.unit.spec.kind!=='view','BASE_UNKNOWN')
  return start(n,input).ready
 }
 function subscribe(listener){
  check(active()&&typeof listener==='function','BASE_STALE')
  listeners.add(listener)
  return ()=>listeners.delete(listener)
 }
 let ending
 function dispose(){
  if(ending)return ending
  const done=Promise.withResolvers()
  ending=done.promise
  ended=true
  signal.removeEventListener('abort',dispose)
  listeners.clear()
  const reverse=state.ordered.slice().reverse()
  const jobs=[]
  for(const n of reverse)for(const l of [...leases])if(n.stamp===l.node.stamp)jobs.push(l.close())
  state={graph:new Map(),ordered:[]}
  Promise.all(jobs).then(done.resolve)
  return ending
 }
 signal.addEventListener('abort',dispose,{once:true})
 const report=()=>({...counters,active:state.ordered.filter(n=>n.active).length,live:leases.size,
  observers:listeners.size,ended})
 return Object.freeze({preview,menu,describe,call,subscribe,dispose,report})
}

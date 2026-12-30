// One trusted graph per host-owned scope and definition version. The graph
// holds a disposable projection, never the persistent workspace or permissions.
const fail=code=>{throw Object.assign(Error(code),{code})}
const check=(ok,code='DELTA_DEFINITION')=>{if(!ok)fail(code)}
const plain=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const name=k=>typeof k==='string'&&k.trim()===k&&!!k&&!Object.hasOwn(Object.prototype,k)
const keys=xs=>Array.isArray(xs)&&xs.length&&[...xs].every(name)&&new Set(xs).size===xs.length
const positive=n=>Number.isSafeInteger(n)&&n>=0
const immutable=x=>{
 if(x&&typeof x==='object'){for(const v of Object.values(x))immutable(v);Object.freeze(x)}
 return x
}
// Canonical JSON values. Order of record properties carries no meaning.
// Callers must encode missing/unknown and units explicitly.
function canonical(x,seen=new Set()){
 if(x===null||typeof x==='boolean'||typeof x==='string'||Number.isFinite(x))return x===0?0:x
 check((plain(x)||Array.isArray(x))&&!seen.has(x),'DELTA_VALUE')
 seen.add(x)
 let result
 if(Array.isArray(x)){
  check(Object.keys(x).length===x.length,'DELTA_VALUE')
  result=Array.from(x,v=>canonical(v,seen))
 }else{
  result=Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k],seen)]))
 }
 seen.delete(x)
 return Object.freeze(result)
}
const equal=(a,b)=>a===b||(a!==null&&typeof a==='object'&&JSON.stringify(a)===JSON.stringify(b))

// Compute a topological level once. Static edges include ALL allowed inputs,
// active reverse edges include only those actually read on the last good run.
function compile(sources,rules,timing){
 check(plain(sources)&&Array.isArray(rules)&&Object.keys(sources).every(name))
 const nodes=new Map(),levels=new Map(),parents=new Map(),children=new Map()
 for(const k of Object.keys(sources))levels.set(k,0)
 for(const r of rules){
  check(r&&name(r.key)&&keys(r.needs)&&typeof r.compute==='function')
  check(!levels.has(r.key)&&!nodes.has(r.key),'DELTA_DUPLICATE')
  if(r.timed!=null)check(typeof r.timed==='boolean'&&(!r.timed||timing&&r.needs.includes(timing.clock)))
  nodes.set(r.key,{key:r.key,needs:new Set(r.needs),compute:r.compute,timed:r.timed===true})
  children.set(r.key,[])
 }
 const ordered=[]
 for(const r of nodes.values()){
  let n=0
  for(const k of r.needs){
   check(levels.has(k)||nodes.has(k),'DELTA_MISSING')
   if(nodes.has(k)){children.get(k).push(r.key);n++}
  }
  parents.set(r.key,n)
  if(!n)ordered.push(r.key)
 }
 for(const k of ordered){
  let level=0
  for(const input of nodes.get(k).needs)level=Math.max(level,levels.get(input))
  levels.set(k,level+1)
  for(const other of children.get(k)){
   parents.set(other,parents.get(other)-1)
   if(!parents.get(other))ordered.push(other)
  }
 }
 check(ordered.length===nodes.size,'DELTA_CYCLE')
 return {nodes,levels,ordered}
}

export function createGraph({sources,rules,timing,signal}){
 const {nodes,levels,ordered}=compile(sources,rules,timing)
 const clock=timing?.clock
 if(timing)check(typeof timing.Timeline==='function'&&Object.hasOwn(sources,clock)&&positive(sources[clock]))
 const queue=timing?new timing.Timeline(0,{capacity:nodes.size}):null
 const sourceKeys=new Set(Object.keys(sources))
 const values=new Map(Object.entries(sources).map(([k,v])=>[k,canonical(v)]))
 const watchers=new Map(),inputs=new Map(),subscribers=new Map(),plans=new WeakMap()
 const metrics={initialized:0,accepted:0,notified:0,deliveryErrors:0,disposed:false}
 let epoch=0,busy=false
 const live=()=>check(!signal?.aborted&&!metrics.disposed,'DELTA_STALE')
 const idle=()=>{live();check(!busy,'DELTA_BUSY')}
 const lookup=(key,pending)=>{
  check(levels.has(key),'DELTA_MISSING')
  return pending.has(key)?pending.get(key):values.get(key)
 }
 function evaluate(key,pending){
  const r=nodes.get(key),seen=new Set()
  const view=new Proxy(Object.create(null),{
   get(_,k){
    check(r.needs.has(k),'DELTA_UNDECLARED')
    seen.add(k)
    return lookup(k,pending)
   },
   set(){fail('DELTA_READ_ONLY')},defineProperty(){fail('DELTA_READ_ONLY')},
   ownKeys(){fail('DELTA_UNDECLARED')},has(){fail('DELTA_UNDECLARED')}
  })
  let output,at=null
  try{
   const result=r.compute(view)
   if(r.timed){
    check(plain(result)&&Object.hasOwn(result,'at')&&Object.hasOwn(result,'value'),'DELTA_DEADLINE')
    output=canonical(result.value)
    at=result.at
    check(at===null||(positive(at)&&at>lookup(clock,pending)),'DELTA_DEADLINE')
    seen.delete(clock)
   }else output=canonical(result)
  }catch(error){
   if(['DELTA_UNDECLARED','DELTA_VALUE','DELTA_DEADLINE','DELTA_READ_ONLY'].includes(error?.code))fail(error.code)
   fail('DELTA_FORMULA')
  }
  return {key,output,seen,at}
 }
 function bind({key,seen,at}){
  for(const k of inputs.get(key)??[])watchers.get(k).delete(key)
  inputs.set(key,seen)
  for(const k of seen){
   if(!watchers.has(k))watchers.set(k,new Set())
   watchers.get(k).add(key)
  }
  if(nodes.get(key).timed){
   if(at===null)queue.cancel(key)
   else queue.schedule({key,at})
  }
 }
 live()
 for(const key of ordered){
  const record=evaluate(key,values)
  values.set(key,record.output)
  bind(record)
  metrics.initialized++
 }
 // Preview a target date without consuming the next wake-ups. Only the due
 // prefix is visited. This is a display query, not an event settlement loop.
 function due(until,mark){
  const removed=[]
  try{
   while(queue.peek()?.at<=until){
    const job=queue.peek()
    queue.cancel(job.key)
    removed.push(job)
    mark(job.key)
   }
  }finally{for(const job of removed)queue.schedule(job)}
  return removed.length
 }
 function plan(patch){
  idle()
  check(plain(patch),'DELTA_PATCH')
  busy=true
  try{
   const pending=new Map(),rebind=[],dirty=new Map()
   function mark(k){
    const level=levels.get(k)
    if(!dirty.has(level))dirty.set(level,new Set())
    dirty.get(level).add(k)
   }
   function change(k,v){
    if(equal(values.get(k),v))return
    pending.set(k,v)
    for(const next of watchers.get(k)??[])mark(next)
   }
   for(const k of Object.keys(patch).sort()){
    check(sourceKeys.has(k),'DELTA_READ_ONLY')
    const v=canonical(patch[k])
    if(k===clock)check(positive(v)&&v>=values.get(clock),'DELTA_TIME')
    change(k,v)
   }
   const wakeups=queue&&pending.has(clock)?due(pending.get(clock),mark):0
   // Process only active levels. A diamond's join runs after both arms.
   while(dirty.size){
    let level=Infinity
    for(const value of dirty.keys())level=Math.min(level,value)
    const group=dirty.get(level)
    dirty.delete(level)
    for(const k of [...group].sort()){
     const record=evaluate(k,pending)
     rebind.push(record)
     change(k,record.output)
    }
   }
   live()
   const revision=epoch
   const candidate=Object.freeze({
    changed:Object.freeze([...pending.keys()]),
    evaluated:Object.freeze(rebind.map(r=>r.key)),wakeups,
    read(k){live();check(revision===epoch,'DELTA_STALE');return structuredClone(lookup(k,pending))}
   })
   plans.set(candidate,{revision,pending,rebind})
   return candidate
  }finally{busy=false}
 }
 function deliver(changed){
  const jobs=new Map()
  for(const k of changed){
   for(const sub of subscribers.get(k)??[]){
    if(!jobs.has(sub))jobs.set(sub,[])
    jobs.get(sub).push(k)
   }
  }
  for(const [sub,matched] of jobs){
   if(!sub.active||metrics.disposed)continue
   try{
    const allowed=matched.filter(k=>sub.allowed(k)===true)
    if(!allowed.length||!sub.active||metrics.disposed)continue
    metrics.notified++
    Promise.resolve(sub.listener(immutable({changed:allowed}))).catch(()=>metrics.deliveryErrors++)
   }catch{metrics.deliveryErrors++}
  }
 }
 // Trusted caller serializes commits per workspace. Call ONLY after a successful
 // persistence receipt. A discarded or rejected plan has no observable effects.
 function accept(candidate){
  idle()
  const entry=plans.get(candidate)
  check(entry?.revision===epoch,'DELTA_STALE')
  plans.delete(candidate)
  if(!entry.pending.size)return
  busy=true
  try{
   for(const [k,v] of entry.pending)values.set(k,v)
   for(const record of entry.rebind)bind(record)
   epoch++
   metrics.accepted++
   deliver(candidate.changed)
  }finally{busy=false}
 }
 function subscribe(fields,listener,allowed=()=>true){
  live()
  check(keys(fields)&&typeof listener==='function'&&typeof allowed==='function')
  const selected=[...fields]
  check(selected.every(k=>levels.has(k)&&allowed(k)===true),'DELTA_DENIED')
  const sub={active:true,listener,allowed}
  for(const k of selected){
   if(!subscribers.has(k))subscribers.set(k,new Set())
   subscribers.get(k).add(sub)
  }
  return ()=>{
   sub.active=false
   for(const k of selected)subscribers.get(k)?.delete(sub)
  }
 }
 function dispose(){
  if(metrics.disposed)return
  metrics.disposed=true
  signal?.removeEventListener('abort',dispose)
  values.clear()
  subscribers.clear()
  watchers.clear()
  inputs.clear()
  while(queue?.size)queue.cancel(queue.peek().key)
 }
 signal?.addEventListener('abort',dispose,{once:true})
 return Object.freeze({
  plan,accept,subscribe,dispose,
  read(k){live();return structuredClone(lookup(k,values))},
  next(){live();return queue?.peek()?.at??null},
  report:()=>({...metrics,scheduled:queue?.size??0})
 })
}

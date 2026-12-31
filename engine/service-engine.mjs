import {serviceIndex,workForms} from './service-registry.mjs'
import {Timeline} from './timeline.mjs'
import {createWorkspaceQueries} from './workspace-queries.mjs'
import {appendIndex,createSerialQueue,createBatchWindow,pickFields as pick} from './service-batch.mjs'
import {createServiceTools,serviceData,createServiceScope} from './service-tools.mjs'
import {immutableValue} from './common.mjs'
import {registerWorkParameters,workContract} from './parameter-registry.mjs'

// A registered task may only calculate proposals. The host owns the
// baseline, occurrence receipt and the single transaction.
const {check,plain,name,list}=workContract


// A temporary heap at local offset zero uses the product's precedence.
// Only the incoming edges of newly completed tasks are visited at runtime.
function readyQueue(table,edges){
 const heap=new Timeline(0,{capacity:table.size})
 const left=new Map(),children=new Map()
 function push(t){
  heap.schedule({at:0,key:t.id,priority:t.priority,speed:t.speed,match:t.match,order:t.order})
 }
 for(const t of table.values()){
  const deps=[...edges(t)]
  if(!deps.length)push(t)
  left.set(t.id,deps.length)
  for(const id of deps){
   check(table.has(id),'WORK_MISSING')
   appendIndex(children,id,t)
  }
 }
 return {
  get size(){return heap.size},
  take(){
   const id=heap.peek().key
   heap.cancel(id)
   return table.get(id)
  },
  release(id){
   for(const t of children.get(id)??[]){
    left.set(t.id,left.get(t.id)-1)
    if(!left.get(t.id))push(t)
   }
  }
 }
}

function compile(tasks,registry){
 check(Array.isArray(tasks)&&tasks.length&&tasks.length<=8192)
 const table=new Map(),settlements=new Set()
 for(const raw of tasks){
  check(plain(raw)&&name(raw.id)&&name(raw.owner)&&!table.has(raw.id))
  check(Object.keys(raw).every(k=>workForms.task.fields.includes(k)))
  const t={needs:[],reads:[],writes:[],settles:[],uses:[],priority:0,when:()=>true,...raw,key:raw.id,initial:raw.initial??[]}
  check(typeof t.run==='function'&&typeof t.when==='function'&&typeof (t.required??false)==='boolean')
  check(Number.isSafeInteger(t.priority)&&['speed','order'].every(k=>Number.isSafeInteger(t[k]??0))&&Number.isFinite(t.match??0))
  for(const k of ['needs','reads','writes','initial','settles','uses']){
   check(list(t[k]))
   t[k]=[...t[k]]
  }
  check(raw.gives===undefined||plain(raw.gives))
  t.gives=new Map(Object.entries(raw.gives??{}).map(([owner,fields])=>{
   check(name(owner)&&list(fields)&&fields.length)
   return [owner,[...fields]]
  }))
  check(t.initial.every(k=>t.reads.includes(k)&&!t.writes.includes(k)))
  for(const k of t.reads)registry.requireAccess(t.owner,k,'read')
  for(const k of t.writes)registry.requireAccess(t.owner,k,'write')
  for(const k of t.settles){
   registry.requireAccess(t.owner,k,'write')
   check(!settlements.has(k),'WORK_DUPLICATE_DRAW')
   settlements.add(k)
  }
  table.set(t.id,t)
 }
 // Random outcomes exist only inside the final atomic transaction. Any
 // consumer must use the confirmed value in a subsequent intent.
 for(const t of table.values())for(const k of [...t.reads,...t.writes])
  check(!settlements.has(k),'WORK_DRAW_DEPENDENCY')
 const all=plan(table)
 function choose(targets){
  if(!targets)return table
  // A request can activate its declared dependencies only. An unrelated
  // writer of the same cell must never execute because a reader asked.
  const chosen=new Map()
  const ids=new Set(targets)
  for(const id of ids){
   const task=table.get(id)
   check(task,'WORK_MISSING')
   chosen.set(id,task)
   for(const k of task.needs)ids.add(k)
  }
  return ids.size===table.size?table:chosen
 }
 function select(targets){
  const chosen=choose(targets)
  return chosen===table?all:plan(chosen)
 }
 function equivalent(a,b){
  if(!a&&!b)return true
  const left=choose(a),right=choose(b)
  return left.size===right.size&&[...left.keys()].every(id=>right.has(id))
 }
 return {select,equivalent,has:id=>table.has(id),uses:new Set([...table.values()].flatMap(t=>t.uses))}
}

// Compile order and write dependencies once for the usual whole program.
// Partial plans keep their own nodes so concurrent callers cannot mutate it.
function plan(tasks){
 const table=new Map(),keys=new Set()
 for(const [k,t] of tasks){
  table.set(k,{...t})
  for(const field of [...t.reads,...t.writes])keys.add(field)
 }
 // One admitted world instant and phase. The existing timeline chooses
 // between eligible declarations. Never infer Timeline from finish time.
 const queue=readyQueue(table,t=>t.needs),order=[],writers=new Map()
 while(queue.size){
  const t=queue.take()
  queue.release(t.id)
  t.wait=new Set(t.needs)
  for(const k of new Set([...t.reads,...t.writes])){
   if(t.initial.includes(k)||!writers.has(k))continue
   t.wait.add(writers.get(k))
  }
  for(const k of t.writes)writers.set(k,t.id)
  order.push(t)
 }
 check(order.length===table.size,'WORK_CYCLE')
 function outputFor(source,target,value){
  const from=table.get(source)
  if(from.owner===target)return value
  const fields=from.gives.get(target)
  if(!fields)return null // explicit order does not grant a cross-owner payload
  check(plain(value)&&fields.every(k=>Object.hasOwn(value,k)),'WORK_OUTPUT')
  return pick(fields,k=>value[k])
 }
 const ready=()=>readyQueue(table,t=>t.wait)
 return {order,keys:Object.freeze([...keys].sort()),writers,ready,outputFor}
}

function retained(rows){
 check(Array.isArray(rows),'WORK_RECORD')
 const kept=[]
 for(const row of rows){
  check(plain(row),'WORK_RECORD')
  if(row.kind==='trace')continue
  check(['history','error','check'].includes(row.kind)&&
   Object.keys(row).every(k=>['kind','code','count','slot'].includes(k))&&
   typeof row.code==='string'&&/^[A-Z][A-Z0-9_]{0,63}$/.test(row.code)&&
   Number.isSafeInteger(row.count)&&row.count>0&&
   (!Object.hasOwn(row,'slot')||Number.isSafeInteger(row.slot)&&row.slot>=0),'WORK_RECORD')
  kept.push(immutableValue(row,'WORK_RECORD'))
 }
 return kept
}


export function canonicalUses(tasks,directory){
 check(Array.isArray(tasks))
 return tasks.map(t=>{
  if(!t?.uses)return t
  check(Array.isArray(t.uses))
  if(t.uses.every(key=>name(key)&&directory.api.describe(key)?.id===key)&&new Set(t.uses).size===t.uses.length)return t
  const uses=t.uses.map(key=>directory.resolve(key))
  check(uses.every(Boolean),'WORK_TOOL')
  return {...t,uses:[...new Set(uses)]}
 })
}

export function createServiceEngine({parameters,tasks,open,limit=4,signal,diagnose=()=>{},tools,permit=()=>true,timeoutMs=10000,enqueue=createSerialQueue().enqueue}){
 check([open,diagnose,permit,enqueue].every(f=>typeof f==='function')&&Number.isSafeInteger(limit)&&limit>0)
 const registry=registerWorkParameters(parameters)
 const providers=createServiceTools(tools)
 const directory=serviceIndex(providers)
 const graph=compile(canonicalUses(tasks,directory),registry)
 for(const key of graph.uses)check(Object.hasOwn(providers,key),'WORK_TOOL')
 const inflight=new Map()
 async function execute(request,authorized){
  const {intentRef,input,targets,merged}=request
  const {order,keys,writers,ready,outputFor}=graph.select(targets)
  const abort=new AbortController()
  const jobSignal=signal?AbortSignal.any([signal,abort.signal]):abort.signal
  const guard=task=>{check(!jobSignal.aborted,'WORK_CANCELLED');authorized(task)}
  const counts={started:0,skipped:0,unknown:0,peak:0,proposals:0,fields:0,records:0,
   waves:0,merged,calls:0,computed:0,shared:0,timeouts:0}
  function report(stage){
   if(service){
    const stats=service.report()
    counts.calls=stats.requests
    counts.computed=stats.started
    counts.shared=stats.joined+stats.reused
    counts.timeouts=stats.timedOut
   }
   try{Promise.resolve(diagnose({stage,...counts,...scope.report()})).catch(()=>{})}catch{/* diagnostics cannot decide persistence */}
  }
  const scope=createServiceScope()
  let stage='open',stop,service
  try{
   guard()
   const cancelled=new Promise((_,reject)=>{
    stop=()=>reject(Object.assign(Error('WORK_CANCELLED'),{code:'WORK_CANCELLED'}))
    jobSignal.addEventListener('abort',stop,{once:true})
   })
   const admitted=Object.freeze(order.map(t=>t.id).sort())
   const batch=await Promise.race([cancelled,open({intentRef,input,keys,signal:jobSignal,admitted})])
   guard()
   request.verifyRelease=batch.verifyRelease
   if(Object.hasOwn(batch,'waiting')){report('skipped');return batch.waiting}
   if(Object.hasOwn(batch,'replay')){report('replay');return batch.replay}
   check(plain(batch.values)&&typeof batch.commit==='function','WORK_SOURCE')
   const base=pick(keys,k=>{
    check(Object.hasOwn(batch.values,k),'WORK_SOURCE')
    return registry.checked(k,batch.values[k])
   })
   const done=new Map(),latest=new Map(),queue=ready()
   function prior(t,k){
    // A predecessor can finish a wave beside an independent writer.
    // Only explicitly pinned inputs are allowed to bypass that write.
    return t.initial.includes(k)||!latest.has(k)?base[k]:latest.get(k)
   }
   function condition(t,values){
    guard(t)
    const result=t.when({input,values})
    check(result===true||result===false||result===null,'WORK_CONDITION')
    return result
   }
   stage='conditions'
   const gates=new Map()
   for(const t of order)if(!t.wait.size)
    gates.set(t.id,condition(t,pick(t.reads,k=>base[k])))
   stage='tasks'
   function review(t,proposal,skipped=false){
    check(plain(proposal)&&Object.keys(proposal).every(k=>['output','changes','records'].includes(k)),'WORK_RESULT')
    const {output=null,changes={},records=[]}=proposal
    check(plain(changes)&&Object.keys(changes).every(k=>t.writes.includes(k)),'WORK_WRITE')
    counts.proposals+=Object.keys(changes).length
    const after=pick(t.writes,k=>Object.hasOwn(changes,k)?registry.checked(k,changes[k]):prior(t,k))
    return {after,skipped,output:immutableValue(output,'WORK_RESULT'),records:retained(records)}
   }
   // No task can observe a half-applied round. All members read immutable
   // versions. Later rounds see the validated writes in declared order.
   while(queue.size){
    guard()
    batch.verifyRelease?.()
    const wave=[]
    while(queue.size)wave.push(queue.take())
    counts.waves++
    const staged=new Map()
    let index=0,active=0,live=true
    async function worker(){
     while(live&&index<wave.length){
      const t=wave[index++]
      guard(t)
      const values=pick(t.reads,k=>prior(t,k))
      const blocked=t.needs.some(id=>done.get(id).skipped)
      const ok=blocked?false:gates.has(t.id)?gates.get(t.id):condition(t,values)
      if(ok!==true){
       counts.skipped++
       if(ok===null)counts.unknown++
       if(!blocked&&t.required)check(false,ok===null?'WORK_EVIDENCE_REQUIRED':'WORK_CONDITION_BLOCKED')
       staged.set(t.id,review(t,{},true))
       continue
      }
      const upstream=pick(t.needs,k=>outputFor(k,t.owner,done.get(k).output))
      let running=true
      function call(key,data){
       key=directory.resolve(key)
       check(live&&running&&t.uses.includes(key),'WORK_TOOL')
       guard(t)
       service??=createWorkspaceQueries({
        select:()=>{throw Error('WORK_TOOL')},current:()=>!jobSignal.aborted,
        permit,tools:providers,limit:Math.min(128,limit),capacity:4096,retainAll:true,timeoutMs,signal:jobSignal
       },null,scope)
       return service.bind(t.owner).call(key,data)
      }
      let checkedTool
      function evaluate(plan,frame){
       check(live&&running&&!jobSignal.aborted,'WORK_CANCELLED')
       // Synchronous plans never leave this task's uninterrupted step.
       // Direct engine users still owe a grant before a shared lookup.
       if(plan.tool&&checkedTool!==plan.tool){
        check(t.uses.includes(plan.tool)&&permit(t.owner,plan.tool,'tool')===true,'WORK_ACCESS')
        checkedTool=plan.tool
        queueMicrotask(()=>{checkedTool=undefined})
       }
       return scope.evaluate(plan,frame)
      }
      const context=Object.freeze({input,values,upstream,signal:jobSignal,call,evaluate})
      counts.started++
      counts.peak=Math.max(counts.peak,++active)
      try{
       const proposal=await t.run(context)
       guard(t)
       staged.set(t.id,review(t,proposal))
      }finally{running=false;active--}
     }
    }
    try{
     await Promise.race([cancelled,Promise.all(Array.from({length:Math.min(limit,wave.length)},worker))])
     guard()
    }finally{
     live=false
     service?.advance()
    }
    batch.verifyRelease?.()
    for(const t of wave){
     const row=staged.get(t.id)
     for(const key of t.writes)latest.set(key,row.after[key])
     done.set(t.id,row)
     queue.release(t.id)
    }
   }
   check(done.size===order.length,'WORK_CYCLE')
   stage='merge'
   const changes={},records=new Map()
   for(const k of writers.keys()){
    const v=latest.get(k)
    if(JSON.stringify(v)!==JSON.stringify(base[k]))changes[k]=v
   }
   for(const t of order)for(const row of done.get(t.id).records){
    if(row.kind!=='check'&&!Object.hasOwn(row,'slot')){
     // No proof of a common occurrence. Equal history or errors can be real
     // independent effects. Keep each in planned order.
     records.set(Symbol(),row)
     continue
    }
    // Same occurrence in this intent. Separate occurrences must use
    // distinct, source-assigned slots. A disagreement cannot be hidden.
    const key=JSON.stringify([row.kind,row.code,row.slot??null])
    check(!records.has(key)||records.get(key).count===row.count,'WORK_RECORD_CONFLICT')
    records.set(key,row)
   }
   const settles=order.flatMap(t=>done.get(t.id).skipped?[]:t.settles)
   counts.fields=Object.keys(changes).length+settles.length
   counts.records=records.size
   guard()
   if(!counts.started){report('skipped');return {status:counts.unknown?'pending':'skipped'}}
   stage='commit'
   const result=await batch.commit({changes:Object.freeze(changes),records:Object.freeze([...records.values()]),settles:Object.freeze(settles)},
    registry.checked,id=>done.get(id)?.records??[])
   report('committed')
   return result
  }catch(error){
   abort.abort()
   report(stage+'-failed')
   throw error
  }finally{
   if(service)service.close()
   else scope.clear()
   if(stop)jobSignal.removeEventListener('abort',stop)
  }
 }

 // Requests in this window belong to one registered authority, story
 // and program. A later turn can join a sealed job, never enlarge it.
 const collect=createBatchWindow(()=>({targets:new Set(),merged:0}))
 return async function run({intentRef,input={},targets},authorized=()=>{}){
  check(typeof intentRef==='string'&&intentRef.trim()&&!Object.hasOwn(Object.prototype,intentRef)&&
   plain(input)&&!signal?.aborted,'WORK_REQUEST')
  authorized()
  if(targets!==undefined)check(Array.isArray(targets)&&targets.length>0&&targets.length<=8192&&
   [...targets].every(id=>graph.has(id)),'WORK_MISSING')
  let args
  try{args=serviceData.snapshot(input)}catch{check(false,'WORK_REQUEST')}
  const key=JSON.stringify(args)
  const batch=collect(intentRef)
  const old=inflight.get(intentRef)
  if(old){
   check(old.key===key,'OPERATION_CONFLICT')
   if(old!==batch){
    // Compare the same dependency closure that the persisted receipt seals.
    check(graph.equivalent(old.targets,targets),'OPERATION_CONFLICT')
    const result=await old.promise
    old.verifyRelease?.()
    authorized()
    return structuredClone(result)
   }
   batch.merged++
  }
  if(!targets)batch.targets=null
  else if(batch.targets)for(const id of targets)batch.targets.add(id)
  if(!old){
   Object.assign(batch,{key,input:args,intentRef})
   batch.promise=enqueue(()=>execute(batch,authorized))
   inflight.set(intentRef,batch)
  }
  try{
   const out=await batch.promise
   batch.verifyRelease?.()
   authorized()
   return structuredClone(out)
  }finally{
   if(inflight.get(intentRef)===batch)inflight.delete(intentRef)
  }
 }
}

import {Timeline} from './timeline.mjs'
import {compileDuration,createDurationIndex} from './state-transitions.mjs'
import {digest,immutableValue} from './common.mjs'
import {registerWorkParameters,workContract} from './parameter-registry.mjs'

// A registered task may only calculate proposals. The host owns the
// baseline, occurrence receipt and the single transaction.
const {check,plain,name,list}=workContract
const pick=(keys,get)=>Object.freeze(Object.fromEntries(keys.map(k=>[k,get(k)])))
const orderFields=['priority','speed','match','order']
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
   if(!children.has(id))children.set(id,[])
   children.get(id).push(t)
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
 const table=new Map(),keys=new Set(),settlements=new Set()
 for(const raw of tasks){
  check(plain(raw)&&name(raw.id)&&name(raw.owner)&&!table.has(raw.id))
  check(Object.keys(raw).every(k=>['id','owner','needs','reads','writes','initial','gives','when','run','settles','required',...orderFields].includes(k)))
  const t={needs:[],reads:[],writes:[],settles:[],priority:0,when:()=>true,...raw,key:raw.id,initial:raw.initial??[]}
  check(typeof t.run==='function'&&typeof t.when==='function'&&typeof (t.required??false)==='boolean')
  check(Number.isSafeInteger(t.priority)&&['speed','order'].every(k=>Number.isSafeInteger(t[k]??0))&&Number.isFinite(t.match??0))
  for(const k of ['needs','reads','writes','initial','settles']){
   check(list(t[k]))
   t[k]=[...t[k]]
  }
  check(raw.gives===undefined||plain(raw.gives))
  t.gives=new Map(Object.entries(raw.gives??{}).map(([owner,fields])=>{
   check(name(owner)&&list(fields)&&fields.length)
   return [owner,[...fields]]
  }))
  check(t.initial.every(k=>t.reads.includes(k)&&!t.writes.includes(k)))
  for(const k of t.reads){registry.requireAccess(t.owner,k,'read');keys.add(k)}
  for(const k of t.writes){registry.requireAccess(t.owner,k,'write');keys.add(k)}
  for(const k of t.settles){
   registry.requireAccess(t.owner,k,'write')
   check(!settlements.has(k),'WORK_DUPLICATE_DRAW')
   settlements.add(k)
  }
  table.set(t.id,t)
 }
 // Random outcomes exist only inside the final atomic transaction. Any
 // consumer must use the confirmed value in a subsequent intent.
 for(const k of settlements)check(!keys.has(k),'WORK_DRAW_DEPENDENCY')
 // One admitted world instant and phase. The existing timeline chooses
 // between eligible declarations. Never infer Timeline from finish time.
 const queue=readyQueue(table,t=>t.needs),order=[],writers=new Map()
 while(queue.size){
  const t=queue.take()
  queue.release(t.id)
  t.wait=new Set(t.needs)
  t.previous=new Map()
  for(const k of new Set([...t.reads,...t.writes])){
   if(t.initial.includes(k)||!writers.has(k))continue
   const previous=writers.get(k)
   t.previous.set(k,previous)
   t.wait.add(previous)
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

export function createWorkspaceProgram({parameters,tasks,open,limit=4,signal,diagnose=()=>{}}){
 check(typeof open==='function'&&typeof diagnose==='function'&&Number.isSafeInteger(limit)&&limit>0)
 const registry=registerWorkParameters(parameters)
 const {order,keys,writers,ready,outputFor}=compile(tasks,registry)
 const inflight=new Map()
 let tail=Promise.resolve()
 async function execute(intentRef,input,authorized){
  const abort=new AbortController()
  const jobSignal=signal?AbortSignal.any([signal,abort.signal]):abort.signal
  const guard=task=>{check(!jobSignal.aborted,'WORK_CANCELLED');authorized(task)}
  const counts={started:0,skipped:0,unknown:0,peak:0,proposals:0,fields:0,records:0}
  function report(stage){
   try{Promise.resolve(diagnose({stage,...counts})).catch(()=>{})}catch{/* diagnostics cannot decide persistence */}
  }
  let stage='open'
  try{
   guard()
   let stop
   const cancelled=new Promise((_,reject)=>{
    stop=()=>reject(Object.assign(Error('WORK_CANCELLED'),{code:'WORK_CANCELLED'}))
    jobSignal.addEventListener('abort',stop,{once:true})
   })
   let batch
   try{batch=await Promise.race([cancelled,open({intentRef,input,keys,signal:jobSignal})])}
   finally{jobSignal.removeEventListener('abort',stop)}
   guard()
   if(Object.hasOwn(batch,'waiting')){report('skipped');return batch.waiting}
   if(Object.hasOwn(batch,'replay')){report('replay');return batch.replay}
   check(plain(batch.values)&&typeof batch.commit==='function','WORK_SOURCE')
   const base=pick(keys,k=>{
    check(Object.hasOwn(batch.values,k),'WORK_SOURCE')
    return registry.checked(k,batch.values[k])
   })
   const done=new Map(),queue=ready(),completed=[]
   let active=0,wake
   function complete(message){
    if(jobSignal.aborted)return
    completed.push(message)
    wake?.()
   }
   function prior(t,k){
    const id=t.previous.get(k)
    return id===undefined?base[k]:done.get(id).after[k]
   }
   function condition(t,values){
    guard(t)
    const result=t.when({input,values})
    check(result===true||result===false||result===null,'WORK_CONDITION')
    return result
   }
   stage='conditions'
   // Preflight stable gates before dispatch. Gates affected by prior
   // writers run once when their actual input has become available.
   const gates=new Map()
   for(const t of order)if(!t.needs.length&&!t.reads.some(k=>t.previous.has(k)))
    gates.set(t.id,condition(t,pick(t.reads,k=>base[k])))
   stage='tasks'
   function finish(t,proposal,skipped=false){
    check(plain(proposal)&&Object.keys(proposal).every(k=>['output','changes','records'].includes(k)),'WORK_RESULT')
    const {output=null,changes={},records=[]}=proposal
    check(plain(changes)&&Object.keys(changes).every(k=>t.writes.includes(k)),'WORK_WRITE')
    counts.proposals+=Object.keys(changes).length
    const after=pick(t.writes,k=>Object.hasOwn(changes,k)?registry.checked(k,changes[k]):prior(t,k))
    queue.release(t.id)
    done.set(t.id,{after,skipped,output:immutableValue(output,'WORK_RESULT'),records:retained(records)})
   }
   function launch(t){
    const values=pick(t.reads,k=>prior(t,k))
    const blocked=t.needs.some(id=>done.get(id).skipped)
    const ok=blocked?false:gates.has(t.id)?gates.get(t.id):condition(t,values)
    if(ok!==true){
     counts.skipped++
     if(ok===null)counts.unknown++
     if(!blocked&&t.required)check(false,ok===null?'WORK_EVIDENCE_REQUIRED':'WORK_CONDITION_BLOCKED')
     // A skipped explicit parent blocks its children. A skipped writer
     // simply passes through the previous value to unrelated consumers.
     finish(t,{},true)
     return
    }
    const upstream=pick(t.needs,k=>outputFor(k,t.owner,done.get(k).output))
    const context=Object.freeze({input,values,upstream,signal:jobSignal})
    counts.started++
    active++
    counts.peak=Math.max(counts.peak,active)
    Promise.resolve().then(()=>{guard(t);return t.run(context)})
     .then(proposal=>complete({t,proposal}),error=>complete({t,error,failed:true}))
   }
   while(queue.size||active){
    guard()
    while(active<limit&&queue.size)launch(queue.take())
    if(!active)break
    if(!completed.length){
     guard()
     try{
      await new Promise(resolve=>{
       wake=resolve
       jobSignal.addEventListener('abort',wake,{once:true})
      })
     }finally{
      jobSignal.removeEventListener('abort',wake)
      wake=undefined
     }
    }
    guard()
    for(const result of completed.splice(0)){
     active--
     if(result.failed)throw result.error
     finish(result.t,result.proposal)
    }
   }
   check(done.size===order.length,'WORK_CYCLE')
   stage='merge'
   const changes={},records=new Map()
   for(const [k,id] of writers){
    const v=done.get(id).after[k]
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
   const result=await batch.commit({changes:Object.freeze(changes),records:Object.freeze([...records.values()]),settles:Object.freeze(settles)},registry.checked)
   report('committed')
   return result
  }catch(error){
   abort.abort()
   report(stage+'-failed')
   throw error
  }
 }
 // This instance is private to a single trusted authorization scope. Only
 // exact in-flight retries join. Durable replay remains the transaction's job.
 return async function run({intentRef,input={}},authorized=()=>{}){
  check(typeof intentRef==='string'&&intentRef.trim()&&!Object.hasOwn(Object.prototype,intentRef)&&
   plain(input)&&!signal?.aborted,'WORK_REQUEST')
  authorized()
  const args=immutableValue(input,'WORK_REQUEST'),key=JSON.stringify(args)
  const old=inflight.get(intentRef)
  if(old){
   check(old.key===key,'OPERATION_CONFLICT')
   const value=await old.promise
   authorized()
   return structuredClone(value)
  }
  // Distinct intents enter this writer serially and confirm their own
  // baselines. Parallelism is inside the intent, never across old proofs.
  const promise=tail.then(()=>execute(intentRef,args,authorized))
  tail=promise.then(()=>{},()=>{})
  inflight.set(intentRef,{key,promise})
  try{const value=await promise;authorized();return structuredClone(value)}
  finally{inflight.delete(intentRef)}
 }
}

// One host-issued history, world and clock. Only a committed snapshot may
// feed the heap. All effects rejoin the ordinary parameter/program path.
export function bindDurationWorkspace({
 world,clock,version,slots,parameters={},bindings={},tasks=[],owner='RULE',
 current,permit,time,signal,limit
},host){
 const {history,origins,select,bindProgram,changeFeed}=host
 const valid=(ok,code='DURATION_BINDING')=>check(ok,code)
 valid(typeof version==='string'&&version.trim()&&name(owner)&&Array.isArray(slots)&&slots.length&&
  [current,permit,time].every(f=>typeof f==='function')&&Array.isArray(tasks))
 let closed=false,mark=null,snapshot=null
 const live=()=>!closed&&!signal?.aborted&&host.current()&&current()===true
 const guard=()=>valid(live(),'DURATION_STALE')
 const entries=new Map(),cells=new Map(),sources=new Set(),rows=new Map(),groups=new Map()
 const rowId=x=>JSON.stringify([x.tableId,x.recordId])
 const address=({tableId,recordId,field})=>JSON.stringify([tableId,recordId,field])
 for(const raw of slots){
  const {id,target,definition,registry,reads=[],facts=()=>({}),subject,source,generation,until=null,exclusive=null}=raw
  valid(name(id)&&!entries.has(id)&&!Object.hasOwn(parameters,id)&&list(reads)&&
   typeof facts==='function'&&raw.executor==='workspace'&&plain(target)&&
   Object.keys(target).every(k=>['tableId','recordId','field'].includes(k))&&
   [target.tableId,target.recordId,target.field].every(k=>typeof k==='string'&&k.trim()&&!Object.hasOwn(Object.prototype,k))&&
   target.tableId!=='X_EFFECT_INSTANCES'&&definition.clock===clock)
  const binding=immutableValue({world,history,clock,subject,source,generation,until},'DURATION_BINDING')
  const occurrence='duration.'+digest([world,clock,subject,source,generation,definition.key])
  const rule=compileDuration(definition,registry)
  const key=address(target)
  valid(!cells.has(key)&&!sources.has(occurrence),'DURATION_CONFLICT')
  const row=rowId(target)
  if(!rows.has(row))rows.set(row,[])
  rows.get(row).push(id)
  cells.set(key,id)
  sources.add(occurrence)
  valid(exclusive===null||name(exclusive))
  const group=exclusive===null?null:JSON.stringify([subject,exclusive])
  if(group){
   if(!groups.has(group))groups.set(group,[])
   groups.get(group).push(id)
  }
  entries.set(id,{id,rule,binding,occurrence,group,reads:[...reads],facts,target:{...target,optional:true}})
 }
 const external=Object.values(bindings)
 valid(external.every(x=>!cells.has(address(x)))&&tasks.every(t=>t.needs?.includes('boundary')))
 const lookup=id=>{valid(entries.has(id));return entries.get(id)}
 function frame(entry,value,now,values){
  const {id,rule,binding}=entry
  const view={binding,value,now,current:live,permit:mode=>permit(owner,id,mode==='plan'?'write':'read'),
   // The host verified both occurrence keys before admitting the event.
   receipt:()=>null,facts:()=>entry.facts(pick(entry.reads,k=>values[k]))}
  if(value){
   try{rule.resolve({...view,now:value.at})}
   catch(error){
    if(error.code!=='DURATION_BINDING')throw error
    // Only origins retained by the host after prefix rollback are eligible.
    for(const origin of origins()){
     try{
      view.value=rule.rebind({...view,binding:{...binding,history:origin},now:value.at},history)
      return view
     }catch(e){if(e.code!=='DURATION_BINDING')throw e}
    }
    throw error
   }
  }
  return view
 }
 const index=createDurationIndex({world,history,clock,current:live,permit:()=>live(),
  confirmed:r=>snapshot?.revision===r,read(id){
   const entry=lookup(id),{tableId,recordId,field}=entry.target
   valid(permit(owner,id,'read')===true,'DURATION_DENIED')
   const state=snapshot.state,row=state.tables[tableId]?.[recordId]
   const spec=state.schema[tableId]?.fields.find(x=>x.key===field)
   valid(['OBJECT','JSON'].includes(spec?.type)&&!spec.read_only&&row&&!row.formulas?.[field],'DURATION_SOURCE')
   const value=row.values[field]??null
   valid(value===null?['unset','cleared',undefined].includes(row.states?.[field]):row.states?.[field]==='known','DURATION_SOURCE')
   return {rule:entry.rule,frame:frame(entry,value,value?.at??0)}
  }
 })
 function confirmed(view,through){
  guard()
  valid(view?.state.runtime?.scope?.world_ref===world,'DURATION_BINDING')
  const at=changeFeed.cursor(view),delta=changeFeed.since(mark,view)
  valid(at?.token,'DURATION_SOURCE')
  snapshot=view
  try{
   if(!delta?.complete)index.restore({revision:at.revision,ids:[...entries.keys()]})
   else if(delta.revision!==delta.baseRevision){
    const ids=delta.fields.map(f=>cells.get(address(f))).filter(Boolean)
    for(const r of delta.records)if(r.kind!=='metadata')ids.push(...(rows.get(rowId(r))??[]))
    index.accept({revision:at.revision,baseRevision:delta.baseRevision,ids})
   }
   mark=at
   const due=index.peek(through)
   if(due)valid(permit(owner,due.id,'read')===true,'DURATION_DENIED')
   return due
  }finally{snapshot=null}
 }
 async function peek(through){
  guard()
  const result=await select(view=>({due:confirmed(view,through)}))
  guard()
  valid(result,'DURATION_SOURCE')
  if(result.due)valid(permit(owner,result.due.id,'read')===true,'DURATION_DENIED')
  return result.due
 }
 async function run(request){
  guard()
  const input=immutableValue(request,'DURATION_INVALID')
  const {id,event,now,to}=input,entry=lookup(id),next=to===undefined?null:lookup(to)
  valid(plain(event)&&Number.isSafeInteger(now)&&now>=0&&Object.keys(input).every(k=>['id','event','now','to'].includes(k)))
  if(next)valid(next!==entry&&event.type==='replace'&&Object.keys(event).every(k=>['type','ref'].includes(k)))
  const selected=next?[entry,next]:[entry],keys=selected.map(x=>x.id)
  const reads=[...new Set(selected.flatMap(x=>x.reads))]
  valid(reads.every(k=>Object.hasOwn(parameters,k)))
  let plan
  // Paused generations retain their place until they explicitly exit.
  // Check only the incoming subject's exclusion set. No global slot scan.
  const incoming=next??(event.type==='start'?entry:null)
  const peers=(groups.get(incoming?.group)??[]).filter(k=>!keys.includes(k))
  const linked=[...keys,...peers]
  const boundary={id:'boundary',owner,reads:[...linked,...reads],writes:keys,when:({values})=>{
   if(peers.some(k=>values[k]&&!values[k].end)){
    plan={status:'blocked'}
    return false
   }
   const [a,b]=selected.map(x=>frame(x,values[x.id],now,values))
   plan=next?entry.rule.replace(a,next.rule,b,event.ref):entry.rule.preview(a,event)
   return plan.status==='unknown'?null:plan.status==='ready'
  },run(){
   const plans=plan.plans??[plan]
   const edges=plans.map((x,i)=>({id:keys[i],edge:x.edge,end:x.value.end}))
   return {changes:Object.fromEntries(plans.map((x,i)=>[keys[i],x.value])),output:{edges},
    records:edges.filter(x=>x.edge).map(x=>({kind:'history',code:'DURATION_'+x.edge.toUpperCase(),count:1}))}
  }}
  const program=bindProgram({
   id:entry.occurrence,version:digest([version,selected.map(x=>[x.rule.identity,x.binding.until,x.group])]),owner,permit,limit,signal,
   current:()=>live()&&time(now)===true,
   parameters:{...parameters,...pick(linked,()=>({owner,check:x=>x===null||plain(x)}))},
   bindings:{...bindings,...pick(linked,k=>entries.get(k).target)},tasks:[boundary,...tasks]
  },{successor:next?.occurrence,inherited:host.inherited,admit(view){
   const due=confirmed(view,now)
   if(due&&(due.id!==id||event.type!=='wake'||due.wake.at!==now||due.wake.token!==event.ref))
    return {status:'due',...due}
   if(!due&&event.type==='wake')return {status:'stale'}
   return null
  }})
  try{
   const result=await program.run({intentRef:event.ref,input})
   return plan&&plan.status!=='ready'?plan:result
  }finally{program.close()}
 }
 // LIFE grants an interval for this clock. Each boundary is a separate
 // occurrence, including its required effects. Never advance another clock,
 // replay an earlier payment, or skip a blocked boundary to reach the end.
 const progress={batches:0,committed:0,replayed:0,blocked:0,limited:0,failures:0}
 let driving=false
 async function runDue(through,{limit=256}={}){
  guard()
  valid(Number.isSafeInteger(through)&&through>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=8192,'DURATION_RANGE')
  valid(!driving,'DURATION_BUSY')
  driving=true
  progress.batches++
  let committed=0,replayed=0
  const finish=status=>Object.freeze({status,committed,replayed})
  try{
   while(true){
    guard()
    valid(time(through)===true,'WORK_STALE')
    const due=await peek(through)
    guard()
    valid(time(through)===true,'WORK_STALE')
    if(!due)return finish('complete')
    if(committed+replayed>=limit){
     progress.limited++
     return finish('limited')
    }
    const {id,wake}=due
    const result=await run({id,now:wake.at,event:{type:'wake',ref:wake.token}})
    if(result.status==='committed'){
     committed++;progress.committed++
    }else if(result.status==='replay'){
     replayed++;progress.replayed++
    }else{
     progress.blocked++
     return finish(result.status)
    }
   }
  }catch(error){progress.failures++;throw error}
  finally{driving=false}
 }
 function close(){closed=true;mark=null;index.dispose()}
 return Object.freeze({peek,run,runDue,close,report:()=>({...index.report(),...progress})})
}

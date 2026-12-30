// Local, data-only arithmetic over named attributes. No host path or expression strings.
import {validKey,validTag,validateCondition,decide} from './condition-engine.mjs'
import {evaluateExpression} from './mechanical_runtime.mjs'
import {fail,immutableValue as fieldValue} from './common.mjs'
import {Timeline} from './timeline.mjs'

const own=Object.hasOwn
const check=(ok,code)=>{if(!ok)fail(code,'属性、影响因子或公式不符合登记规则')}
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER
const plain=o=>o&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype
function shape(o,fields){
 check(plain(o)&&Object.keys(o).every(k=>fields.includes(k)),'FACTOR_SHAPE')
}
const arity={ADD:[2,32],SUBTRACT:[2,2],MULTIPLY:[2,32],DIVIDE:[2,2],MIN:[1,32],MAX:[1,32],ABS:[1,1],FLOOR:[1,1],CEIL:[1,1],ROUND:[2,2]}
export function registerCalculations(source,registry){
 const cfg=structuredClone(source)
 shape(cfg,['attributes','factors','formulas'])
 const {attributes,factors,formulas}=cfg
 const ids=new Set(),compiled=new Map()
 for(const section of [attributes,factors,formulas]){
  check(plain(section)&&Object.keys(section).length<=1024,'FACTOR_SECTION')
  for(const [id,def]of Object.entries(section)){
   check(validKey(id)&&!ids.has(id),'FACTOR_DUPLICATE')
   ids.add(id)
   check(plain(def)&&typeof def.label==='string'&&def.label.trim()&&def.label.length<=80,'FACTOR_LABEL')
   if(section===factors)shape(def,['label','when','value','otherwise'])
   else{
    shape(def,section===attributes?['label','unit','min','max']:['label','unit','min','max','expr','round'])
    check(typeof def.unit==='string'&&def.unit.trim()&&def.unit.length<=32&&finite(def.min)&&finite(def.max)&&def.min<=def.max,'FACTOR_RANGE')
   }
  }
 }
 const stats=Object.keys(attributes)
 function checkGate(c){
  if(c.all||c.any){for(const x of c.all||c.any)checkGate(x)}
  else if(c.not)checkGate(c.not)
  else if(c.tag)check(validTag(c.tag)&&registry?.tags?.has(c.tag),'FACTOR_TAG')
  else check(!!c.stat,'FACTOR_GATE')
 }
 let nodes=0
 function ast(x,refs,depth=0){
  check(++nodes<=32768&&depth<=20,'FACTOR_COMPLEXITY')
  if(finite(x))return {kind:'literal',value:x}
  if(typeof x==='string'){
   check(ids.has(x),'FACTOR_REF');refs.add(x)
   return {kind:'param',key:x}
  }
  check(Array.isArray(x)&&typeof x[0]==='string'&&own(arity,x[0]),'FACTOR_OPERATOR')
  const [op,...rest]=x,[lo,hi]=arity[op]
  check(rest.length>=lo&&rest.length<=hi,'FACTOR_ARITY')
  return {kind:'op',operator:op,args:rest.map(t=>ast(t,refs,depth+1))}
 }
 for(const [k,d]of Object.entries(factors)){
  if(own(d,'when')){check(plain(d.when),'FACTOR_GATE');validateCondition(d.when,{stats});checkGate(d.when)}
  check(finite(d.value)&&finite(d.otherwise??0),'FACTOR_VALUE')
 }
 for(const [k,d]of Object.entries(formulas)){
  const refs=new Set()
  check(['none','up','down','nearest'].includes(d.round),'FACTOR_ROUND')
  compiled.set(k,{node:ast(d.expr,refs),refs:[...refs]})
 }
 const active=new Set(),closed=new Set()
 function visit(k){
  if(!compiled.has(k)||closed.has(k))return
  check(!active.has(k)&&active.size<64,'FACTOR_CYCLE')
  active.add(k)
  for(const id of compiled.get(k).refs)visit(id)
  active.delete(k);closed.add(k)
 }
 for(const k of compiled.keys())visit(k)
 function calculate(key,inputs,tags={}){
  check(compiled.has(key)&&plain(inputs)&&plain(tags),'FACTOR_INPUT')
  for(const [id,n]of Object.entries(inputs)){
   const a=attributes[id]
   check(own(attributes,id)&&finite(n)&&n>=a.min&&n<=a.max,'FACTOR_INPUT')
  }
  for(const [id,n]of Object.entries(tags))check(registry?.tags?.has(id)&&Number.isInteger(n)&&n>=0&&n<=4,'FACTOR_TAG')
  const parameters=Object.create(null),trace=[]
  function read(id){
   if(own(parameters,id))return parameters[id]
   let n,hit
   if(own(attributes,id)){
    check(own(inputs,id),'FACTOR_MISSING')
    n=inputs[id]
   }else if(own(factors,id)){
    const f=factors[id]
    hit=decide(f.when,{stat:inputs,tag:tags}).value
    check(typeof hit==='boolean','FACTOR_UNKNOWN')
    n=hit?f.value:(f.otherwise??0)
   }else{
    const d=formulas[id],{node,refs}=compiled.get(id)
    for(const k of refs)read(k)
    const raw=evaluateExpression(node,{parameters})
    check(finite(raw),'FACTOR_NUMBER')
    const round={nearest:Math.round,up:Math.ceil,down:Math.floor,none:x=>x}[d.round]
    n=Math.min(d.max,Math.max(d.min,round(raw)))
   }
   const def=attributes[id]??factors[id]??formulas[id]
   trace.push({id,label:def.label,value:n,unit:def.unit??'',...(hit===undefined?{}:{hit})})
   return parameters[id]=n
  }
  return {value:read(key),trace}
 }
 return Object.freeze({calculate,has:key=>compiled.has(key),summary:()=>({attributes:stats.length,factors:Object.keys(factors).length,formulas:compiled.size,nodes})})
}

// A rule orders named stages. Data can select an operation by exact version,
// never provide executable code. Only the host supplies new pure reducers.
const builtins=new Map(['add','multiply','min','max'].map(key=>[key,{
 version:1,dimension:key==='multiply'?'scalar':'field',
 apply:(value,amount)=>evaluateExpression({kind:'op',operator:key.toUpperCase(),
  args:[{kind:'literal',value},{kind:'literal',value:amount}]})
}]))
export function compileInfluenceRules(rules,operators=[]){
 const valid=(ok,code='INFLUENCE_RULE')=>check(ok,code)
 const registry=new Map(),compiled=new Map()
 valid(Array.isArray(operators)&&operators.length<=256)
 for(const entry of operators){
  shape(entry,['key','version','dimension','apply'])
  const {key,version,dimension,apply}=entry
  valid(validKey(key)&&!builtins.has(key)&&Number.isSafeInteger(version)&&version>0&&
   !registry.has(key+':'+version)&&['scalar','field'].includes(dimension)&&typeof apply==='function','INFLUENCE_OPERATOR')
  registry.set(key+':'+version,{dimension,apply})
 }
 valid(Array.isArray(rules)&&rules.length<=1024)
 for(const rule of rules){
  shape(rule,['key','steps'])
  valid(validKey(rule.key)&&!compiled.has(rule.key)&&Array.isArray(rule.steps)&&rule.steps.length<=64)
  const stages=new Map()
  for(const step of rule.steps){
   shape(step,['key','op','version'])
   const {key,op,version}=step
   valid(validKey(key)&&!stages.has(key)&&validKey(op)&&Number.isSafeInteger(version)&&version>0)
   const impl=builtins.has(op)&&version===1?builtins.get(op):registry.get(op+':'+version)
   valid(impl,'INFLUENCE_OPERATOR')
   stages.set(key,{...impl,order:stages.size})
  }
  compiled.set(rule.key,stages)
 }
 function stage(source){
  const step=compiled.get(source.rule)?.get(source.step)
  valid(step,'INFLUENCE_STEP')
  valid(finite(source.amount),'INFLUENCE_NUMBER')
  valid(step.dimension!=='scalar'||source.unit==='1','INFLUENCE_UNIT')
  return step
 }
 function resolve(target,sources){
  valid(compiled.has(target.rule))
  valid(finite(target.base),'INFLUENCE_NUMBER')
  const rows=sources.map(source=>{
   const step=stage(source)
   valid(source.rule===target.rule)
   valid(step.dimension==='scalar'||source.unit===target.unit,'INFLUENCE_UNIT')
   return {step,source}
  })
  rows.sort((a,b)=>a.step.order-b.step.order||
   (a.source.id<b.source.id?-1:a.source.id>b.source.id?1:0))
  let value=target.base
  for(const {step,source} of rows){
   try{value=step.apply(value,source.amount)}
   catch{fail('INFLUENCE_OPERATION','影响运算失败')}
   valid(finite(value),'INFLUENCE_NUMBER')
  }
  return value
 }
 return Object.freeze({resolve,has:key=>compiled.has(key),validateSource:source=>{stage(source)},size:compiled.size})
}

// One disposable graph per authorized scope and definition version. Only the
// trusted host supplies compute/select functions. No operation writes Matrix.
const fieldName=k=>typeof k==='string'&&!!k&&k.length<=256&&k===k.trim()&&!own(Object.prototype,k)
const names=keys=>Array.isArray(keys)&&keys.length>0&&new Set(keys).size===keys.length&&[...keys].every(fieldName)
const tick=n=>Number.isSafeInteger(n)&&n>=0
const requireField=(ok,code='DERIVED_DEFINITION')=>check(ok,code)
function fieldRules(sources,rules,clock){
 requireField(plain(sources)&&Object.keys(sources).every(fieldName)&&Array.isArray(rules))
 if(clock!=null)requireField(own(sources,clock)&&tick(sources[clock]),'DERIVED_TIME')
 const nodes=new Map(),level=new Map(),children=new Map(),ordered=[]
 for(const key of Object.keys(sources))level.set(key,0)
 for(const rule of rules){
  requireField(plain(rule))
  const {key,needs,compute,timed=false}=rule
  requireField(fieldName(key)&&names(needs)&&typeof compute==='function'&&typeof timed==='boolean')
  requireField(!level.has(key)&&!nodes.has(key),'DERIVED_DUPLICATE')
  requireField(!timed||needs.includes(clock),'DERIVED_TIME')
  nodes.set(key,{key,needs:new Set(needs),compute,timed,pending:0})
  children.set(key,[])
 }
 // Reject cycles even on branches that are currently inactive.
 for(const node of nodes.values()){
  for(const input of node.needs){
   requireField(level.has(input)||nodes.has(input),'DERIVED_MISSING')
   if(nodes.has(input)){children.get(input).push(node);node.pending++}
  }
  if(!node.pending)ordered.push(node)
 }
 for(const node of ordered){
  let rank=1
  for(const input of node.needs)rank=Math.max(rank,level.get(input)+1)
  level.set(node.key,rank)
  for(const child of children.get(node.key))if(!--child.pending)ordered.push(child)
 }
 requireField(ordered.length===nodes.size,'DERIVED_CYCLE')
 return {nodes,level,ordered}
}

export function createDerivedFields({sources,rules,clock,current=()=>true,permit=()=>true}){
 requireField(typeof current==='function'&&typeof permit==='function')
 const {nodes,level,ordered}=fieldRules(sources,rules,clock)
 const values=new Map(),watchers=new Map(),subscriptions=new Map(),plans=new WeakMap()
 const deadlines=new Timeline(0,{capacity:nodes.size})
 const counts={initialized:0,accepted:0,evaluated:0,changed:0,wakeups:0,notified:0,deliveryErrors:0,disposed:false}
 let epoch=0,busy=false
 function dispose(){
  if(counts.disposed)return
  counts.disposed=true
  values.clear();watchers.clear();subscriptions.clear()
  while(deadlines.size)deadlines.cancel(deadlines.peek().key)
 }
 function live(){
  let valid=false
  try{valid=!counts.disposed&&current()===true}catch{}
  if(!valid)dispose()
  requireField(!counts.disposed,'DERIVED_STALE')
 }
 function allowed(key){
  let granted=false
  try{granted=level.has(key)&&permit(key)===true}catch{}
  live()
  return granted
 }
 function read(key,pending){
  live()
  requireField(allowed(key),'DERIVED_DENIED')
  return structuredClone(pending?.has(key)?pending.get(key):values.get(key))
 }
 // Record just the inputs actually used, including dynamic membership.
 // A retained formula argument must never become a live view of future data.
 function evaluate(node,pending){
  const used=new Set(),get=k=>pending.has(k)?pending.get(k):values.get(k)
  const denied=()=>requireField(false,'DERIVED_UNDECLARED')
  const {proxy,revoke}=Proxy.revocable(Object.create(null),{
   get(_,key){
    requireField(node.needs.has(key),'DERIVED_UNDECLARED')
    used.add(key)
    return get(key)
   },
   set:denied,defineProperty:denied,deleteProperty:denied,setPrototypeOf:denied,ownKeys:denied,has:denied
  })
  let result
  try{result=node.compute(proxy)}
  catch(error){
   if(error?.code==='DERIVED_UNDECLARED')denied()
   fail('DERIVED_FORMULA','派生字段计算失败')
  }finally{revoke()}
  if(!node.timed)return {node,used,value:fieldValue(result)}
  requireField(plain(result)&&own(result,'value')&&own(result,'at')&&
   (result.at===null||tick(result.at)&&result.at>get(clock)),'DERIVED_TIME')
  used.delete(clock)
  return {node,used,value:fieldValue(result.value),at:result.at}
 }
 function bind({node,used,at}){
  for(const key of node.used??[])watchers.get(key).delete(node.key)
  node.used=used
  for(const key of used){
   if(!watchers.has(key))watchers.set(key,new Set())
   watchers.get(key).add(node.key)
  }
  if(node.timed){
   if(at===null)deadlines.cancel(node.key)
   else deadlines.schedule({key:node.key,at})
  }
 }
 live()
 for(const [key,value]of Object.entries(sources))values.set(key,fieldValue(value))
 for(const node of ordered){
  const entry=evaluate(node,values)
  values.set(node.key,entry.value)
  bind(entry)
  counts.initialized++
 }
 live()
 // Stage the final input values together. Topological order schedules each
 // affected formula at most once. A stable value stops propagation, while
 // changed dependencies or a new wake-up still become effective on accept.
 function plan(patch){
  live()
  requireField(!busy,'DERIVED_BUSY')
  requireField(plain(patch),'DERIVED_SOURCE')
  busy=true
  try{
   const pending=new Map(),rebind=[],due=[]
   const work=new Timeline(0,{limit:nodes.size,capacity:nodes.size})
   const mark=key=>work.schedule({key,at:level.get(key)})
   function change(key,value){
    const old=values.get(key)
    if(old===value||old&&typeof old==='object'&&JSON.stringify(old)===JSON.stringify(value))return
    pending.set(key,value)
    for(const next of watchers.get(key)??[])mark(next)
   }
   for(const [key,value]of Object.entries(patch)){
    requireField(level.get(key)===0,'DERIVED_READ_ONLY')
    if(key===clock)requireField(tick(value)&&value>=values.get(clock),'DERIVED_TIME')
    change(key,fieldValue(value))
   }
   // A preview of a target time consumes no deadlines. There are no events
   // here: the existing world clock owns actual intermediate settlements.
   if(clock!=null&&pending.has(clock)){
    while(deadlines.peek()?.at<=pending.get(clock)){
     const job=deadlines.peek()
     due.push(job)
     deadlines.cancel(job.key)
    }
    for(const job of due){deadlines.schedule(job);mark(job.key)}
   }
   work.run(nodes.size,({key})=>{
    const entry=evaluate(nodes.get(key),pending)
    rebind.push(entry)
    change(key,entry.value)
   })
   live()
   const version=epoch
   const candidate=Object.freeze({
    changed:Object.freeze([...pending.keys()]),evaluated:Object.freeze(rebind.map(e=>e.node.key)),wakeups:due.length,
    read(key){requireField(version===epoch,'DERIVED_STALE');return read(key,pending)}
   })
   plans.set(candidate,{version,pending,rebind})
   return candidate
  }finally{busy=false}
 }
 function deliver(changed){
  const jobs=new Map()
  for(const key of changed)for(const sub of subscriptions.get(key)??[]){
   if(!jobs.has(sub))jobs.set(sub,[])
   jobs.get(sub).push(key)
  }
  for(const [sub,keys]of jobs){
   if(!sub.active||counts.disposed)continue
   try{
    const selected=keys.filter(allowed)
    if(!sub.active||!selected.length||counts.disposed)continue
    counts.notified++
    Promise.resolve(sub.listener(Object.freeze({changed:Object.freeze(selected)}))).catch(()=>counts.deliveryErrors++)
   }catch{counts.deliveryErrors++}
  }
 }
 function accept(candidate){
  live()
  requireField(!busy,'DERIVED_BUSY')
  const entry=plans.get(candidate)
  requireField(entry?.version===epoch,'DERIVED_STALE')
  plans.delete(candidate)
  epoch++
  if(!entry.pending.size)return
  busy=true
  try{
   for(const [key,value]of entry.pending)values.set(key,value)
   for(const effect of entry.rebind)bind(effect)
   counts.accepted++
   counts.changed+=entry.pending.size
   counts.evaluated+=entry.rebind.length
   counts.wakeups+=candidate.wakeups
   deliver(candidate.changed)
  }finally{busy=false}
 }
 function subscribe(fields,listener){
  live()
  requireField(names(fields)&&typeof listener==='function')
  const selected=[...fields],sub={listener,active:true}
  requireField(selected.every(allowed),'DERIVED_DENIED')
  for(const key of selected){
   if(!subscriptions.has(key))subscriptions.set(key,new Set())
   subscriptions.get(key).add(sub)
  }
  return ()=>{
   sub.active=false
   for(const key of selected)subscriptions.get(key)?.delete(sub)
  }
 }
 return Object.freeze({plan,accept,subscribe,dispose,read:key=>read(key),
  next(){live();return deadlines.peek()?.at??null},
  report:()=>({...counts,scheduled:deadlines.size})})
}

// Bind to exact Matrix cells once. Snapshot ownership, receipt continuity and
// permission epochs are proved by the host. Unknown deltas re-read bindings,
// never enumerate the rest of the database. Only value copies enter the graph.
export function createMatrixFields({bindings,rules,clock,current,permit}){
 requireField(plain(bindings)&&typeof current==='function'&&typeof permit==='function'&&Array.isArray(rules))
 const byRow=new Map(),cells=[]
 const address=(tableId,recordId)=>JSON.stringify([tableId,recordId])
 for(const [key,binding]of Object.entries(bindings)){
  requireField(fieldName(key)&&plain(binding))
  const {tableId,recordId,field,select}=binding
  requireField([tableId,recordId,field].every(fieldName)&&(select===undefined||typeof select==='function'))
  const row=address(tableId,recordId)
  if(!byRow.has(row))byRow.set(row,new Map())
  const fields=byRow.get(row)
  if(!fields.has(field)){
   const cell={tableId,recordId,field,targets:[]}
   cells.push(cell)
   fields.set(field,cell)
  }
  fields.get(field).targets.push({key,select})
 }
 const definitions=rules.map(rule=>{
  requireField(plain(rule)&&Array.isArray(rule.needs))
  return {...rule,needs:[...rule.needs]}
 })
 const stats={refreshes:0,fullReads:0,sourceReads:0,failed:0}
 let graph,scope,revision,disposed=false,invalid=false,busy=false
 function dispose(){disposed=true;graph?.dispose()}
 function live(){
  let valid=false
  try{valid=!disposed&&current()===true}catch{}
  if(!valid)dispose()
  requireField(!disposed,'DERIVED_STALE')
  return true
 }
 function ready(){
  live()
  requireField(graph&&!invalid,'DERIVED_UNBOUND')
  return graph
 }
 function report(){
  return {...(graph?.report()??{initialized:0,accepted:0,evaluated:0,changed:0,wakeups:0,
   scheduled:0,notified:0,deliveryErrors:0}),...stats,disposed}
 }
 function touched(delta,next){
  if(!graph||invalid||delta?.complete!==true||!Array.isArray(delta.fields)||
    (delta.records!==undefined&&!Array.isArray(delta.records)))return cells
  if(delta.baseRevision!==undefined&&delta.baseRevision!==revision||
    delta.revision!==undefined&&delta.revision!==next||
    (delta.baseRevision===undefined||delta.revision===undefined)&&next!==revision+1)return cells
  const picked=new Set()
  for(const row of [...delta.fields,...(delta.records??[])]){
   if(!row||!fieldName(row.tableId)||!fieldName(row.recordId))return cells
   const index=byRow.get(address(row.tableId,row.recordId))
   if(!index)continue
   if(row.field==null)for(const cell of index.values())picked.add(cell)
   else if(index.has(row.field))picked.add(index.get(row.field))
  }
  return picked
 }
 function refresh(snapshot,delta){
  live()
  requireField(!busy,'DERIVED_BUSY')
  busy=true
  try{
   const {state,contextKey,revision:next}=snapshot??{},world=state?.runtime?.scope
   requireField(state?.tables&&typeof contextKey==='string'&&!!contextKey&&tick(next),'DERIVED_SOURCE')
   const identity=JSON.stringify([contextKey,world?.world_ref,world?.session_ref,world?.branch_ref,world?.owner_ref])
   if(scope!==undefined&&(scope!==identity||next<revision)){
    dispose()
    fail('DERIVED_STALE','派生字段所属范围已变化')
   }
   const selected=touched(delta,next),patch={}
   if(selected===cells)stats.fullReads++
   for(const {tableId,recordId,field,targets} of selected){
    const table=own(state.tables,tableId)?state.tables[tableId]:null
    const row=table&&own(table,recordId)?table[recordId]:null
    const has=own(row?.values??{},field)
    const status=!row?'missing':row.states?.[field]??(has?'known':'unset')
    const cell=fieldValue({state:status,value:has&&(status==='known'||status==='derived')?row.values[field]:null})
    stats.sourceReads++
    for(const {key,select}of targets){
     try{patch[key]=select?select(cell):cell}
     catch{fail('DERIVED_SOURCE','派生字段来源不可用')}
    }
   }
   live()
   if(!graph)graph=createDerivedFields({sources:patch,rules:definitions,clock,current:live,permit})
   else{
    const candidate=graph.plan(patch)
    invalid=false
    graph.accept(candidate)
   }
   live()
   scope=identity
   revision=next
   invalid=false
   stats.refreshes++
   return report()
  }catch(error){
   invalid=true
   stats.failed++
   throw error
  }finally{busy=false}
 }
 return Object.freeze({refresh,report,dispose,read:key=>ready().read(key),
  next:()=>ready().next(),subscribe:(keys,listener)=>ready().subscribe(keys,listener)})
}

// An evolution slot is a declaration over registered workspace parameters.
// The workspace owns the snapshot, ordering, receipts and single commit.
// No entity, clock unit or database is intrinsic to the rule.
import {digest,fail,own} from './common.mjs'
import {workContract} from './parameter-registry.mjs'
import {serviceForm,orderFields,slotOptions,normalizeFields,normalizeOperations,workForms} from './service-registry.mjs'
import {oncePerKey,createPlanCache,appendIndex} from './service-batch.mjs'
import {compileServiceCalculation,compileServiceMatch,compileServiceScore,mapScoreBindings,serviceData} from './service-tools.mjs'

const {name,list}=workContract
const {exact}=serviceData
const integer=Number.isSafeInteger
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER
const check=ok=>workContract.check(ok,'EVOLUTION_DEFINITION')
const number=n=>{
 if(!finite(n))fail('EVOLUTION_VALUE','演化所需数值缺失或计算无效。')
 return n
}
const budget=4096
const isEvent=value=>typeof value==='string'&&!!value&&value.trim()===value&&value.length<=160

// Forms describe only the data owned by evolution. Arithmetic and condition
// trees keep their own shared schemas. A slot also needs one trigger source.
function form(id,label,required,optional=[]){
 return serviceForm('evolution.'+id,label,required,optional)
}
const forms={
 root:form('root','演化规则',['slots']),
 slot:form('slot','演化槽',['id','owner','field'],slotOptions),
 clock:form('clock','演化时钟',['at','cursor'],['every','limit']),
 threshold:form('threshold','演化阈值',['at'],['active','acquired']),
 bound:form('bound','上下限参数引用',['macro'])
}
export const evolutionForms=Object.freeze(Object.values(forms))
function validate(row,{fields,required}){
 exact(row,fields)
 check(required.every(key=>own(row,key)))
}

// The cursor denotes the last settled boundary, not the last observed time.
// A fractional period is left for the next visit. Catch-up is all or nothing.
function interval(raw,parameter){
 validate(raw,forms.clock)
 const {at,cursor,every=1,limit=budget}=raw
 check(parameter(at)&&parameter(cursor)&&at!==cursor&&integer(every)&&every>0&&integer(limit)&&limit>0&&limit<=budget)
 function due(values){
  const now=values[at],last=values[cursor]
  if(!integer(now)||!integer(last)||last<0||now<last)
   fail('EVOLUTION_CLOCK','请核对世界时点与已结算时点，回退时须恢复对应进度。')
  const count=Math.floor((now-last)/every)
  if(count>limit)fail('EVOLUTION_LIMIT','待结算步数超出本次上限，请按较短时段推进。')
  return count
 }
 return {at,cursor,every,due}
}

function compileSlot(spec,roles,plans,parameter){
 validate(spec,forms.slot)
 const {id,owner,field,event,needs=[],steps=[],level,thresholds=[]}=spec
 check(name(id)&&name(owner)&&parameter(field)&&own(spec,'event')!==own(spec,'clock'))
 serviceData.list(needs,8192)
 check(list(needs)&&!needs.includes(id))
 const timing={}
 for(const key of orderFields)if(own(spec,key)){
  check(key==='match'?Number.isFinite(spec[key]):integer(spec[key]))
  timing[key]=spec[key]
 }
 const clock=own(spec,'clock')?interval(spec.clock,parameter):null
 if(!clock)check(isEvent(event))
 const reads=new Set(),writes=new Set(),scores=new Map(),used=new Set()
 if(own(spec,'scores')){
  check(workContract.plain(spec.scores))
  const names=Object.keys(spec.scores)
  check(names.length>0&&names.length<=64&&names.every(name))
  for(const key of names){
   const plan=compileServiceScore(spec.scores[key],plans)
   for(const ref of plan.refs){
    check(parameter(ref)&&!own(spec.scores,ref))
    reads.add(ref)
   }
   scores.set(key,plan)
  }
 }
 function requireInput(key){
  if(scores.has(key))used.add(key)
  else{check(parameter(key));reads.add(key)}
 }
 function output(key,kind){
  check(parameter(key)&&!scores.has(key)&&!writes.has(key))
  // A shared clock is read-only. Each interval has its own checkpoint.
  check(!roles.has(key)||kind!=='cursor'&&roles.get(key)===kind)
  roles.set(key,kind)
  writes.add(key)
  reads.add(key)
 }
 output(field,'value')
 if(clock){
  check(!scores.has(clock.at)&&(!roles.has(clock.at)||roles.get(clock.at)==='clock'))
  roles.set(clock.at,'clock')
  reads.add(clock.at)
  output(clock.cursor,'cursor')
 }
 function bind(compile,definition){
  const plan=compile(definition,plans)
  for(const key of plan.refs)requireInput(key)
  return (values,evaluate)=>evaluate?evaluate(plan,values):plan.evaluate(values)
 }
 const gate=own(spec,'when')?bind(compileServiceMatch,spec.when):null
 const beforeGate=[...used]
 const apply=bind(compileServiceCalculation,{base:field,steps})
 function bound(value){
  if(finite(value))return ()=>value
  if(own(value,'macro')){
   validate(value,forms.bound)
   const key=value.macro
   requireInput(key)
   return frame=>frame[key]
  }
  return bind(compileServiceCalculation,value)
 }
 const minimum=bound(own(spec,'min')?spec.min:-Number.MAX_SAFE_INTEGER)
 const maximum=bound(own(spec,'max')?spec.max:Number.MAX_SAFE_INTEGER)
 check(used.size===scores.size)
 const afterGate=[...used].slice(beforeGate.length)
 function measure(keys,frame,evaluate){
  for(const key of keys){
   const plan=scores.get(key)
   frame[key]=evaluate?evaluate(plan,frame):plan.evaluate(frame)
  }
 }
 if(finite(spec.min)&&finite(spec.max))check(spec.min<=spec.max)
 serviceData.list(thresholds,128)
 if(own(spec,'level')){
  check(thresholds.length)
  output(level,'level')
 }
 const stages=thresholds.map((row,index)=>{
  validate(row,forms.threshold)
  check(finite(row.at)&&(!index||row.at>thresholds[index-1].at))
  check(level||own(row,'active')||own(row,'acquired'))
  for(const kind of ['active','acquired'])if(own(row,kind))output(row[kind],kind)
  return {...row}
 })
 // The scheduler may observe the gate more than once. It never consumes a
 // period. A matching event is receipted even if its inner condition fails.
 const when=({input,values})=>clock?clock.due(values)>0:input.event===event
 function run({values,evaluate}){
  const count=clock?clock.due(values):1,frame={...values}
  const totals={EVOLUTION_STEPS:count,EVOLUTION_APPLIED:0,EVOLUTION_ENTERED:0,EVOLUTION_LEFT:0,EVOLUTION_ACQUIRED:0}
  number(frame[field])
  for(const {active,acquired} of stages)for(const k of [active,acquired]){
   if(k&&typeof frame[k]!=='boolean')fail('EVOLUTION_VALUE','请先确认解锁状态。')
  }
  for(let i=0;i<count;i++){
   if(clock)frame[clock.at]=frame[clock.cursor]+clock.every
   // Re-evaluate against the pre-step snapshot, including the current
   // boundary during catch-up. Local scores are never persistent fields.
   if(beforeGate.length)measure(beforeGate,frame,evaluate)
   const eligible=gate?gate(frame,evaluate):true
   if(typeof eligible!=='boolean')fail('EVOLUTION_VALUE','演化条件尚无可用依据。')
   if(eligible){
    if(afterGate.length)measure(afterGate,frame,evaluate)
    // Every input sees the same pre-step state. Only the local next step
    // can observe the result. Siblings cannot see a half-completed slot.
    const low=number(minimum(frame,evaluate)),high=number(maximum(frame,evaluate))
    if(low>high)fail('EVOLUTION_BOUNDS','演化下限不能超过上限。')
    const next=Math.max(low,Math.min(high,number(apply(frame,evaluate))))
    frame[field]=next
    let rank=0
    for(const {at,active,acquired} of stages){
     const reached=next>=at
     if(reached)rank++
     if(active&&frame[active]!==reached){
      frame[active]=reached
      totals[reached?'EVOLUTION_ENTERED':'EVOLUTION_LEFT']++
     }
     if(acquired&&reached&&!frame[acquired]){
      frame[acquired]=true
      totals.EVOLUTION_ACQUIRED++
     }
    }
    if(level)frame[level]=rank
    totals.EVOLUTION_APPLIED++
   }
   if(clock)frame[clock.cursor]=frame[clock.at]
  }
  const records=Object.entries(totals).filter(([,n])=>n).map(([code,count])=>({kind:'history',code,count}))
  const changes={}
  for(const key of writes)if(values[key]!==frame[key])changes[key]=frame[key]
  return {changes,records,output:{steps:count,applied:totals.EVOLUTION_APPLIED}}
 }
 return Object.freeze({id,owner,...timing,needs:Object.freeze([...needs]),
  ...(scores.size?{uses:Object.freeze(['score'])}:{}),
  reads:Object.freeze([...reads]),writes:Object.freeze([...writes]),when,run})
}

export function normalizeEvolutionSlot(spec){
 const row=normalizeOperations(normalizeFields(forms.slot,spec))
 if(own(row,'clock'))row.clock=normalizeFields(forms.clock,row.clock)
 if(own(row,'scores')){
  check(workContract.plain(row.scores))
  row.scores=Object.fromEntries(Object.entries(row.scores).map(([key,score])=>[key,mapScoreBindings(score,k=>k)]))
 }
 if(Array.isArray(row.thresholds))row.thresholds=row.thresholds.map(item=>normalizeFields(forms.threshold,item))
 for(const key of ['min','max'])if(workContract.plain(row[key])){
  const bound=normalizeFields({fields:['macro',...workForms.formula.fields],required:[]},row[key])
  row[key]=normalizeOperations(bound)
 }
 return row
}

export function evolutionDeclarations(definition){
 try{
  const {slots}=normalizeFields(forms.root,serviceData.snapshot(definition))
  serviceData.list(slots,256)
  check(slots.length)
  return slots.map(normalizeEvolutionSlot)
 }catch{fail('EVOLUTION_DEFINITION','请核对演化声明。')}
}
export function compileEvolution(definition){
 return compileEvolutionSlots(evolutionDeclarations(definition))
}
export function compileEvolutionSlots(slots,parameter=name){
 try{
  serviceData.list(slots,256)
  check(slots.length)
  const tasks=[],roles=new Map(),seen=new Map(),plans=createPlanCache()
  const events=new Map(),clocks=new Map()
  for(const spec of slots){
   const slot=serviceData.snapshot(spec)
   const first=oncePerKey(seen,slot.id,()=>slot)
   if(first!==slot){
    check(JSON.stringify(first)===JSON.stringify(slot))
    continue
   }
   tasks.push(compileSlot(slot,roles,plans,parameter))
   if(slot.clock)appendIndex(clocks,slot.clock.at,slot.id)
   else appendIndex(events,slot.event,slot.id)
  }
  // Select before opening the database. Only the normal work graph may
  // admit dependencies. Its clock gates still check the actual cursor.
  function route(trigger,clockReferences){
   const source=normalizeFields(workForms.trigger,serviceData.snapshot(trigger))
   const names=own(source,'clocks')?source.clocks:[]
   serviceData.list(names,256)
   workContract.check((names.length||own(source,'event'))&&names.every(parameter)&&
    (!own(source,'event')||isEvent(source.event)),'WORK_REQUEST')
   const selected=new Set(events.get(source.event))
   const unique=new Set(names)
   for(const name of clockReferences?clockReferences(unique):unique)for(const id of clocks.get(name)??[])selected.add(id)
   return {event:source.event,targets:[...selected]}
  }
  return Object.freeze({tasks:Object.freeze(tasks),signature:digest([...seen.values()]),route})
 }catch{fail('EVOLUTION_DEFINITION','请核对演化参数、时点、阈值和规则引用。')}
}

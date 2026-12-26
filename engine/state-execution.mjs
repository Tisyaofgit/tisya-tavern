// R05 is a dependency order on S05 proposals, never an additional state
// machine or a place to spend balances. Each edge refers to a real S03 move.
import {digest,fail} from './common.mjs'
import {validKey} from './condition-engine.mjs'

const own=(o,k)=>Object.hasOwn(o,k)
const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&
 Reflect.ownKeys(o).length===keys.length&&keys.every(k=>own(o,k))
const check=ok=>{if(!ok)fail('STATE_EXECUTION_RULE','状态执行步骤或前置转变无效')}
const compare=(a,b)=>a.member<b.member?-1:a.member>b.member?1:0

// All registered members must participate. Resolve order once at registration;
// a missing predecessor, duplicate field owner or cycle cannot become a no-op.
export function compileStateExecution(execution,specs){
 check(exact(execution,['steps'])&&Array.isArray(execution.steps)&&execution.steps.length===specs.length)
 const members=new Map(specs.map(x=>[x.m.key,x])),pending=new Map(),children=new Map()
 check(new Set(specs.map(x=>x.coord)).size===members.size)
 const moves=new Map(specs.map(({m})=>[m.key,new Set(m.rules.map(r=>r.from+'/'+r.to))]))
 const steps=structuredClone(execution.steps)
 let edges=0
 for(const s of steps){
  check(exact(s,['member','after'])&&members.has(s.member)&&!pending.has(s.member)&&
   Array.isArray(s.after)&&s.after.length<members.size)
  const seen=new Set()
  for(const a of s.after){
   check(exact(a,['member','from','to'])&&a.member!==s.member&&!seen.has(a.member)&&
    validKey(a.from)&&validKey(a.to)&&moves.get(a.member)?.has(a.from+'/'+a.to))
   seen.add(a.member)
   if(!children.has(a.member))children.set(a.member,[])
   children.get(a.member).push(s)
  }
  s.after.sort(compare)
  edges+=seen.size
  pending.set(s.member,seen.size)
 }
 const order=[],required=new Map()
 let wave=steps.filter(x=>!x.after.length),layers=0
 while(wave.length){
  const next=[]
  for(const s of wave.sort(compare)){
   order.push(members.get(s.member))
   required.set(s.member,s.after)
   for(const child of children.get(s.member)??[]){
    const left=pending.get(child.member)-1
    pending.set(child.member,left)
    if(!left)next.push(child)
   }
  }
  wave=next
  layers++
 }
 if(order.length!==members.size)fail('STATE_EXECUTION_CYCLE','状态执行存在循环依赖')
 // Include the registered transition terms but never a UI label, delivery
 // order, permission stamp or current node in an occurrence's definition.
 const rules=specs.map(({m})=>[m.key,m.rules.map(({key,from,to,on,priority,when,level,effects})=>
  ({key,from,to,on,priority,when,level,effects:[...effects].sort()})).sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)])
 const version=digest([steps.sort(compare),rules])
 const counts=Object.freeze({steps:steps.length,layers,edges})
 function allows(key,planned){
  return required.get(key).every(a=>{
   const p=planned.get(a.member)
   return p?.from===a.from&&p.to===a.to
  })
 }
 return {order,allows,version,counts}
}

// No actor, keys, conditions, balances, grants, handles or change lists.
export function safeExecutionSummary(entry,stats){
 const stage=entry.stage,code=entry.code.replace('ACTION_ENTRY_','STATE_EXECUTION_')
 const out={stage,code}
 const n=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max
 if(!stats||!n(stats.steps,256)||!stats.steps||!n(stats.layers,stats.steps)||!stats.layers||
    !n(stats.edges,stats.steps*(stats.steps-1)/2))return {stage:'error',code:'STATE_EXECUTION_DIAGNOSTIC'}
 Object.assign(out,{steps:stats.steps,layers:stats.layers,edges:stats.edges})
 if(stage==='available'&&n(stats.claims,stats.steps*32)&&n(stats.lines,stats.claims)&&n(stats.writes,stats.steps))
  Object.assign(out,{claims:stats.claims,lines:stats.lines,merged:stats.claims-stats.lines,writes:stats.writes})
 return out
}

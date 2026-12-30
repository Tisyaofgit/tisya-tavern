// Local, data-only arithmetic over named attributes. No host path or expression strings.
import {validKey,validTag,validateCondition,decide} from './condition-engine.mjs'
import {evaluateExpression} from './mechanical_runtime.mjs'
import {fail} from './common.mjs'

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

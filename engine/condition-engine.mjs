import {builtinSpace,resolveReadings} from './tag-space.mjs'
import {precedence} from './timeline.mjs'

const own=(v,k)=>Object.hasOwn(v,k)
const sources=['stat','slot','tag','pole','clock','attribute','resource','skill','status','equipped','charges']
export const clocks=['minute','hour','day','elapsed','round']
export const poles=builtinSpace.poleLabels
export const validKey=k=>typeof k==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(k)&&!own(Object.prototype,k)
export const validTag=k=>typeof k==='string'&&k.length<=80&&k.split('.').every(validKey)
const bounded=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[null,Object.prototype].includes(Object.getPrototypeOf(v))
function check(ok,field){
 if(!ok)throw Object.assign(Error('世界行动规则不符 · '+field),{code:'FLOW_RULE'})
}
const spaceOf=registry=>registry?.tagSpace??registry?.space??registry
export function conditionTagId(key,registry){
 const local=spaceOf(registry),space=local?.resolveTag?local:builtinSpace
 const id=space.resolveTag(key)
 if(id&&space.isDerived?.(id))return null
 // Independent game markers may have no published vocabulary. Never let
 // that escape hatch repurpose an ambiguous name or disabled definition.
 return id??(!space.claimsTag?.(key)&&validTag(key)?key:null)
}
function poleId(key,registry){
 const local=spaceOf(registry)
 if(local?.resolvePole)return local.resolvePole(key)
 if(local?.poleLabels)return local.poleLabels.includes(key)?key:null
 return builtinSpace.resolvePole(key)
}
const data=(object,key)=>Object.getOwnPropertyDescriptor(object,key)?.value
function axisReader(ctx,type,registry){
 const resolve=type==='tag'?conditionTagId:poleId
 const values=plain(ctx)&&data(ctx,type)
 let aliases
 return id=>{
  if(!id||!plain(values))return null
  // Read a present canonical value (even zero) directly. Only the first
  // lookup by an alternate spelling needs to resolve the rest of this frame.
  const n=own(values,id)?data(values,id):(aliases??=resolveReadings(values,k=>resolve(k,registry))).get(id)
  if(type==='tag')return bounded(n,0,4)?n:null
  return scoreInRange(n)?n:null
 }
}
function vectorKeys(vector,registry){
 let complete=true
 const goals=resolveReadings(vector,key=>{
  const pole=key.startsWith('pole.')
  const id=pole?poleId(key.slice(5),registry):key.startsWith('tag.')&&conditionTagId(key.slice(4),registry)
  if(!id)complete=false
  return id?(pole?'pole.':'tag.')+id:null
 })
 return complete?goals:null
}
export function validateVector(vector,space){
 check(plain(vector)&&Object.keys(vector).length>0&&Object.keys(vector).length<=32,'向量维数')
 for(const [key,n] of Object.entries(vector)){
  const pole=key.startsWith('pole.')
  check((pole?poleId(key.slice(5),space):key.startsWith('tag.')&&conditionTagId(key.slice(4),space))&&bounded(n,1,pole?100:4),'向量维度')
 }
 const goals=vectorKeys(vector,space)
 check(goals&&[...goals.values()].every(Number.isFinite),'向量维度')
}
// Bind only trusted definitions. Inputs supply the current authorized
// readings by canonical id, never a profile, resolver or previous score.
const measured=c=>own(c,'dimension')||own(c,'profile')||own(c,'comparison')
const scoreInRange=n=>Number.isFinite(n)&&n>=0&&n<=100
function catalogOf(registry){
 const d=registry?.dimensions??spaceOf(registry)?.dimensions
 check(typeof d?.resolve==='function'&&typeof d.value==='function','维度登记')
 return d
}
function reading(facts){
 const values=plain(facts)&&data(facts,'dimension')
 return plain(values)?values:null
}
export function compileProfileScore(key,registry,{live=false}={}){
 const d=catalogOf(registry)
 const profile=()=>{
  const profiles=registry.profiles??spaceOf(registry)?.profiles
  if(!(profiles instanceof Map))return null
  if(!spaceOf(registry)?.resolveTag&&profiles.has(key))return profiles.get(key)
  const id=conditionTagId(key,registry)
  return id&&profiles.get(id)
 }
 const p=profile()
 check(typeof key==='string'&&key.trim()&&typeof p?.score==='function'&&
  Array.isArray(p.ids)&&p.ids.length>0&&p.ids.every(id=>typeof id==='string'&&d.resolve(id)===id),'画像登记')
 return facts=>{
  if(live&&((registry.dimensions??spaceOf(registry)?.dimensions)!==d||profile()!==p))return null
  const input=reading(facts)
  if(!input)return null
  const values=Object.create(null)
  for(const id of p.ids){
   const n=d.value(id,data(input,id))
   if(!Number.isFinite(n))return null
   values[id]=n
  }
  const score=p.score(values)
  return scoreInRange(score)?score:null
 }
}
function measurement(c,registry){
 const type=own(c,'dimension')?'dimension':own(c,'profile')?'profile':'comparison'
 check(Object.keys(c).every(k=>[type,'min','max'].includes(k))&&(own(c,'min')||own(c,'max')),'条件来源')
 let read,inside
 if(type==='comparison'){
  const d=catalogOf(registry)
  check(typeof d.compare==='function','维度比较')
  let metric
  try{metric=d.compare(data(c,type))}
  catch{check(false,'维度比较')}
  inside=n=>Number.isFinite(n)&&n>=metric.min&&n<=metric.max
  // A comparison always comes from this authorized frame. Only the
  // registered metric can interpret its inputs, never a supplied score.
  read=facts=>{
   const values=reading(facts)
   if(!values)return null
   return metric.mode==='trend'
    ?metric.score({at:data(facts,'dimensionTime'),values},data(facts,'dimensionHistory'))
    :metric.score(values,data(facts,'dimensionReference'))
  }
 }else if(type==='profile'){
  read=compileProfileScore(c.profile,registry)
  inside=scoreInRange
 }else{
  const d=catalogOf(registry),id=d.resolve(c.dimension)
  check(typeof id==='string','维度登记')
  inside=n=>Number.isFinite(n)&&d.value(id,n)===n
  read=facts=>{
   const values=reading(facts)
   return values&&d.value(id,data(values,id))
  }
 }
 const min=own(c,'min')?c.min:-Infinity,max=own(c,'max')?c.max:Infinity
 check((!own(c,'min')||inside(min))&&(!own(c,'max')||inside(max))&&min<=max,'阈值')
 return facts=>{
  const n=read(facts)
  return Number.isFinite(n)?n>=min&&n<=max:null
 }
}
function measurementValue(c,facts,registry){
 try{return measurement(c,registry)(facts)}catch{return null}
}
export function validateCondition(c,registry={},depth=0,budget={left:256}){
 check(depth<=6&&--budget.left>=0&&plain(c),'条件嵌套')
 const keys=Object.keys(c)
 if(own(c,'all')||own(c,'any')||own(c,'not')){
  check(keys.length===1,'条件组合')
  const parts=own(c,'not')?[c.not]:c[keys[0]]
  check(Array.isArray(parts)&&parts.length>0&&parts.length<=16,'条件组')
  for(const part of parts)validateCondition(part,registry,depth+1,budget)
  return
 }
 if(measured(c)){
  const test=measurement(c,registry)
  budget.measurements?.set(c,test)
  return
 }
 if(own(c,'flag')){
  check(keys.every(k=>['flag','is'].includes(k))&&validKey(c.flag)&&(!own(c,'is')||typeof c.is==='boolean'),'flag')
  return
 }
 if(own(c,'similar')){
  validateVector(c.similar,registry)
  check(keys.every(k=>['similar','min'].includes(k))&&bounded(c.min,1,100),'向量阈值')
  return
 }
 const type=sources.find(k=>own(c,k)),key=c[type]
 check(type&&typeof key==='string'&&keys.every(k=>[type,'min','max'].includes(k)),'条件来源')
 const cap=type==='tag'?4:type==='pole'?100:type==='clock'?Number.MAX_SAFE_INTEGER:100000000
 check(type==='stat'?registry.stats?.includes(key):type==='slot'?own(registry.slots||{},key):type==='tag'?conditionTagId(key,registry):type==='clock'?clocks.includes(key):type==='pole'?poleId(key,registry):own(registry.actors?.[type==='status'?'statuses':['equipped','charges'].includes(type)?'equipment':type+'s']||{},key),'条件 '+type)
 check((own(c,'min')||own(c,'max'))&&(!own(c,'min')||bounded(c.min,0,cap))&&(!own(c,'max')||bounded(c.max,c.min??0,cap)),'阈值')
}
// Shared sparse cosine. Text recall retains its own evidence and visibility gates.
export function cosine(a,b){
 let x=0,y=0,dot=0,shared=0,anchors=0
 for(const [k,v]of a){
  x+=v*v
  if(!b.has(k))continue
  dot+=v*b.get(k);shared++;if(k.startsWith(':'))anchors++
 }
 for(const v of b.values())y+=v*v
 return {similarity:dot?dot/Math.sqrt(x*y):0,shared,anchors}
}
// Only the declared axes may contribute. Missing axes lower coverage; don't
// treat an unknown as zero or let a single weak tag score 100% by itself.
export function affinity(vector,ctx,registry,strict=false){
 if(!vector)return 0
 const expected=new Map(),observed=new Map(),goals=vectorKeys(vector,registry)
 if(!goals)return null
 let strength=0,total=0,readPole,readTag
 for(const key of [...goals.keys()].sort()){
  const pole=key.startsWith('pole.'),max=pole?100:4
  const read=pole?(readPole??=axisReader(ctx,'pole',registry)):(readTag??=axisReader(ctx,'tag',registry))
  const v=read(key.slice(pole?5:4))
  if(!Number.isFinite(goals.get(key)))return null
  const goal=goals.get(key)/max
  expected.set(key,goal);total+=goal
  if(Number.isFinite(v)&&v>=0&&v<=max){
   observed.set(key,v/max);strength+=Math.min(goal,v/max)
  }else if(strict)return null
 }
 if(!observed.size)return null
 return Math.round(100*strength/total*cosine(expected,observed).similarity)
}
// Common strong three-valued logic for registered conditions, workbook
// requirements, time gates and material selection. Negation preserves unknown.
export function combineTruth(op,values){
 if(op==='not')return values[0]==null?null:!values[0]
 const all=op==='all'
 return values.includes(!all)?!all:values.includes(null)?null:all
}
function result(value,reason=''){return {value,reason}}
export function decide(c,ctx,registry){
 if(c==null)return result(true)
 if(c.all||c.any){
  const items=(c.all||c.any).map(x=>decide(x,ctx,registry)),all=!!c.all
  const value=combineTruth(all?'all':'any',items.map(x=>x.value))
  return result(value,value?'':items.filter(r=>!r.value).map(r=>r.reason).join(all?' 且 ':' 或 '))
 }
 if(c.not){
  const r=decide(c.not,ctx,registry)
  return r.value==null?r:result(combineTruth('not',[r.value]),r.value?'排除条件已满足':'')
 }
 if(measured(c)){
  const value=measurementValue(c,ctx,registry)
  return result(value,value===null?'维度证据不足':value?'':'维度条件未满足')
 }
 if(c.flag)return !!ctx.flags?.[c.flag]===(c.is??true)?result(true):result(false,(c.is===false?'需未发生 ':'需完成 ')+(ctx.labels?.[c.flag]||c.flag))
 const type=sources.find(k=>own(c,k)),key=c[type]
 const n=c.similar?affinity(c.similar,ctx,registry,true)
  :type==='tag'?axisReader(ctx,type,registry)(conditionTagId(key,registry))
  :type==='pole'?axisReader(ctx,type,registry)(poleId(key,registry)):ctx[type]?.[key]
 const label=ctx?.actorLabels?.[type]?.[key]??(c.similar?'匹配度':type==='tag'?'标签 '+key:type==='slot'?ctx.slots?.[key]?.title||key:ctx.labels?.[key]||({minute:'当日分钟',hour:'小时',day:'第几天',elapsed:'累计分钟',round:'回合'})[key]||key)
 if(!Number.isFinite(n))return result(null,(label||'条件')+' 未知'+(c.min!=null?'，需至少 '+c.min:'，需至多 '+c.max))
 return n<(c.min??0)||n>(c.max??Infinity)?result(false,label+' '+n+(n<c.min?'，需至少 '+c.min:'，需至多 '+c.max)):result(true)
}
export const evaluate=(c,ctx,registry)=>decide(c,ctx,registry).reason

// Unlike a general game switch, an absent stamp is unknown even under NOT.
// Reject missing vector components, inherited properties and numeric strings.
function truth(c,x,policy){
 const has=(o,k)=>o!=null&&own(o,k)
 if(c.all||c.any)return combineTruth(c.all?'all':'any',(c.all||c.any).map(part=>truth(part,x,policy)))
 if(c.not)return combineTruth('not',[truth(c.not,x,policy)])
 if(measured(c))return policy.measurements?policy.measurements.get(c)(x):measurementValue(c,x,policy.registry)
 if(c.flag){
  if(has(x,'flags')&&has(x.flags,c.flag))return typeof x.flags[c.flag]==='boolean'?decide(c,x).value:null
  // A missing switch can default to off only in an available, well-formed
  // set of facts. A malformed or inherited value never counts as off.
  if(!policy.switches?.has(c.flag)||!plain(x))return null
  if('flags' in x&&(!own(x,'flags')||!plain(x.flags)||c.flag in x.flags))return null
  return decide(c,{flags:{}}).value
 }
 if(c.similar||c.tag||c.pole)return decide(c,x,policy.registry).value
 for(const t of Object.keys(c).filter(t=>t!=='min'&&t!=='max')){
  const k=c[t],n=x[t]?.[k],cap=t==='clock'?Number.MAX_SAFE_INTEGER:1e8
  if(!has(x,t)||!has(x[t],k)||!Number.isFinite(n)||n<0||n>cap)return null
 }
 return decide(c,x).value
}

// Knowledge policies always require evidence, including when the caller
// has other switch definitions. Preserve the public two-argument contract.
export const evidenceValue=(condition,facts,registry)=>truth(condition,facts,{registry})

// Opt-in declarations belong to a trusted registry, never the submitted
// facts. Decisions have no world effects and carry no field names or values.
export function compileConditionGate(when,registry={}){
 const rule=structuredClone(when),measurements=new WeakMap()
 validateCondition(rule,registry,0,{left:256,measurements})
 const modes=registry.flagModes??{},switches=new Set()
 const requireMode=ok=>{
  if(!ok)throw Object.assign(Error('条件标记须登记为证据或开关'),{code:'CONDITION_FLAG_MODE'})
 }
 requireMode(plain(modes))
 function register(node){
  if(node.all||node.any){for(const part of node.all??node.any)register(part)}
  else if(node.not)register(node.not)
  else if(node.flag){
   requireMode(own(modes,node.flag)&&['switch','evidence'].includes(modes[node.flag]))
   if(modes[node.flag]==='switch')switches.add(node.flag)
  }
 }
 register(rule)
 const policy={switches,measurements,registry:spaceOf(registry)}
 const counts={checked:0,passed:0,blocked:0,unknown:0,errors:0}
 let code='CONDITION_EMPTY'
 function test(facts){
  counts.checked++
  let value
  try{value=plain(facts)?truth(rule,facts,policy):null}
  catch{
   counts.errors++
   counts.unknown++
   code='CONDITION_UNAVAILABLE'
   return null
  }
  if(value===true){counts.passed++;code='CONDITION_PASSED'}
  else if(value===false){counts.blocked++;code='CONDITION_BLOCKED'}
  else{counts.unknown++;code='CONDITION_UNKNOWN'}
  return value
 }
 function require(facts){
  const value=test(facts)
  if(value===true)return true
  throw Object.assign(Error(value===false?'条件未满足':'条件证据不足'),{code:value===false?'CONDITION_BLOCKED':'CONDITION_UNKNOWN'})
 }
 return Object.freeze({test,require,report:()=>({...counts,code,
  stage:!counts.checked?'empty':code==='CONDITION_UNAVAILABLE'?'unavailable':'available'})})
}

// Payloads may be lazy. Filter permissions before examining affinities or
// claiming an exclusive channel. Do not deduplicate by display name.
export function selectCandidates(candidates,ctx={},allowed=()=>true,registry){
 const sorted=[]
 let order=0
 for(const item of candidates){
  const index=order++
  if(item.enabled===false||!allowed(item)||decide(item.when,ctx,registry).value!==true)continue
  sorted.push({...item,order:item.order??index,match:affinity(item.prefer,ctx,registry)??0})
 }
 const groups=new Set()
 return sorted.sort(precedence).filter(row=>{
  if(!row.group)return true
  if(groups.has(row.group))return false
  groups.add(row.group)
  return true
 })
}

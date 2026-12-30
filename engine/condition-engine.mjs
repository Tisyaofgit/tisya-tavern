import {precedence} from './timeline.mjs'

const own=(v,k)=>Object.hasOwn(v,k)
const sources=['stat','slot','tag','pole','clock','attribute','resource','skill','status','equipped','charges']
export const clocks=['minute','hour','day','elapsed','round']
export const poles='外放 内敛 直觉 迂回 共生 独占 通透 戒备 靠近 自持 直陈 暗示 合作 对抗 克制 爆发'.split(' ')
export const validKey=k=>typeof k==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(k)&&!own(Object.prototype,k)
export const validTag=k=>typeof k==='string'&&k.length<=80&&k.split('.').every(validKey)
const bounded=(v,a,b)=>Number.isSafeInteger(v)&&v>=a&&v<=b
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&[null,Object.prototype].includes(Object.getPrototypeOf(v))
function check(ok,field){
 if(!ok)throw Object.assign(Error('世界行动规则不符 · '+field),{code:'FLOW_RULE'})
}
export function validateVector(vector){
 check(plain(vector)&&Object.keys(vector).length>0&&Object.keys(vector).length<=32,'向量维数')
 for(const [key,n] of Object.entries(vector)){
  const pole=key.startsWith('pole.')
  check((pole?poles.includes(key.slice(5)):key.startsWith('tag.')&&validTag(key.slice(4)))&&bounded(n,1,pole?100:4),'向量维度')
 }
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
 if(own(c,'flag')){
  check(keys.every(k=>['flag','is'].includes(k))&&validKey(c.flag)&&(!own(c,'is')||typeof c.is==='boolean'),'flag')
  return
 }
 if(own(c,'similar')){
  validateVector(c.similar)
  check(keys.every(k=>['similar','min'].includes(k))&&bounded(c.min,1,100),'向量阈值')
  return
 }
 const type=sources.find(k=>own(c,k)),key=c[type]
 check(type&&typeof key==='string'&&keys.every(k=>[type,'min','max'].includes(k)),'条件来源')
 const cap=type==='tag'?4:type==='pole'?100:type==='clock'?Number.MAX_SAFE_INTEGER:100000000
 check(type==='stat'?registry.stats?.includes(key):type==='slot'?own(registry.slots||{},key):type==='tag'?validTag(key):type==='clock'?clocks.includes(key):type==='pole'?poles.includes(key):own(registry.actors?.[type==='status'?'statuses':['equipped','charges'].includes(type)?'equipment':type+'s']||{},key),'条件 '+type)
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
export function affinity(vector,ctx){
 if(!vector)return 0
 const expected=new Map(),observed=new Map()
 let strength=0,total=0
 for(const key of Object.keys(vector).sort()){
  const pole=key.startsWith('pole.'),max=pole?100:4
  const v=ctx[pole?'pole':'tag']?.[key.slice(pole?5:4)]
  const goal=vector[key]/max
  expected.set(key,goal);total+=goal
  if(Number.isFinite(v)&&v>=0&&v<=max){
   observed.set(key,v/max);strength+=Math.min(goal,v/max)
  }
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
export function decide(c,ctx){
 if(c==null)return result(true)
 if(c.all||c.any){
  const items=(c.all||c.any).map(x=>decide(x,ctx)),all=!!c.all
  const value=combineTruth(all?'all':'any',items.map(x=>x.value))
  return result(value,value?'':items.filter(r=>!r.value).map(r=>r.reason).join(all?' 且 ':' 或 '))
 }
 if(c.not){
  const r=decide(c.not,ctx)
  return r.value==null?r:result(combineTruth('not',[r.value]),r.value?'排除条件已满足':'')
 }
 if(c.flag)return !!ctx.flags?.[c.flag]===(c.is??true)?result(true):result(false,(c.is===false?'需未发生 ':'需完成 ')+(ctx.labels?.[c.flag]||c.flag))
 const type=sources.find(k=>own(c,k)),key=c[type],n=c.similar?affinity(c.similar,ctx):ctx[type]?.[key]
 const label=ctx.actorLabels?.[type]?.[key]??(c.similar?'匹配度':type==='tag'?'标签 '+key:type==='slot'?ctx.slots?.[key]?.title||key:ctx.labels?.[key]||({minute:'当日分钟',hour:'小时',day:'第几天',elapsed:'累计分钟',round:'回合'})[key]||key)
 if(!Number.isFinite(n))return result(null,(label||'条件')+' 未知'+(c.min!=null?'，需至少 '+c.min:'，需至多 '+c.max))
 return n<(c.min??0)||n>(c.max??Infinity)?result(false,label+' '+n+(n<c.min?'，需至少 '+c.min:'，需至多 '+c.max)):result(true)
}
export const evaluate=(c,ctx)=>decide(c,ctx).reason

// Unlike a general game switch, an absent stamp is unknown even under NOT.
// Reject missing vector components, inherited properties and numeric strings.
function truth(c,x,switches){
 const has=(o,k)=>o!=null&&own(o,k)
 if(c.all||c.any)return combineTruth(c.all?'all':'any',(c.all||c.any).map(part=>truth(part,x,switches)))
 if(c.not)return combineTruth('not',[truth(c.not,x,switches)])
 if(c.flag){
  if(has(x,'flags')&&has(x.flags,c.flag))return typeof x.flags[c.flag]==='boolean'?decide(c,x).value:null
  // A missing switch can default to off only in an available, well-formed
  // set of facts. A malformed or inherited value never counts as off.
  if(!switches?.has(c.flag)||!plain(x))return null
  if('flags' in x&&(!own(x,'flags')||!plain(x.flags)||c.flag in x.flags))return null
  return decide(c,{flags:{}}).value
 }
 const axes=c.similar?Object.keys(c.similar).map(k=>[k.slice(0,k.indexOf('.')),k.slice(k.indexOf('.')+1)]):
  Object.keys(c).filter(t=>t!=='min'&&t!=='max').map(t=>[t,c[t]])
 for(const [t,k]of axes){
  const n=x[t]?.[k],cap=t==='tag'?4:t==='pole'?100:t==='clock'?Number.MAX_SAFE_INTEGER:1e8
  if(!has(x,t)||!has(x[t],k)||!Number.isFinite(n)||n<0||n>cap||t==='tag'&&!Number.isInteger(n))return null
 }
 return decide(c,x).value
}

// Knowledge policies always require evidence, including when the caller
// has other switch definitions. Preserve the public two-argument contract.
export const evidenceValue=(condition,facts)=>truth(condition,facts)

// Opt-in declarations belong to a trusted registry, never the submitted
// facts. Decisions have no world effects and carry no field names or values.
export function compileConditionGate(when,registry={}){
 const rule=structuredClone(when)
 validateCondition(rule,registry)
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
 const counts={checked:0,passed:0,blocked:0,unknown:0,errors:0}
 let code='CONDITION_EMPTY'
 function test(facts){
  counts.checked++
  let value
  try{value=plain(facts)?truth(rule,facts,switches):null}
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
export function selectCandidates(candidates,ctx={},allowed=()=>true){
 const sorted=[]
 let order=0
 for(const item of candidates){
  const index=order++
  if(item.enabled===false||!allowed(item)||decide(item.when,ctx).value!==true)continue
  sorted.push({...item,order:item.order??index,match:affinity(item.prefer,ctx)??0})
 }
 const groups=new Set()
 return sorted.sort(precedence).filter(row=>{
  if(!row.group)return true
  if(groups.has(row.group))return false
  groups.add(row.group)
  return true
 })
}

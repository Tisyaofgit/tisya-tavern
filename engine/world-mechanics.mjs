// Shared, data-only action planner. The caller commits the returned draft together
// with its own operation. A preview never consults the random stream.
import {roll} from './random.mjs'

export const groups={life:'生活',business:'经营',personal:'个人'}
export const methods={weighted:'按权重抽一项',bag:'不放回，抽尽重装',independent:'逐项独立判定'}
export const poles='外放 内敛 直觉 迂回 共生 独占 通透 戒备 靠近 自持 直陈 暗示 合作 对抗 克制 爆发'.split(' ')
const own=(o,k)=>Object.hasOwn(o,k)
const entries=Object.entries
const check=(ok,field)=>{if(!ok)throw Object.assign(Error('世界行动规则不符 · '+field),{code:'FLOW_RULE'})}
const bounded=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const id=k=>typeof k==='string'&&/^[a-z][a-z0-9_]{0,39}$/.test(k)&&!own(Object.prototype,k)
const name=(s,max=32)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[<>\u0000-\u001f]/.test(s)
const tag=k=>typeof k==='string'&&k.length<=80&&k.split('.').every(id)
function map(o,limit,where){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&[null,Object.prototype].includes(Object.getPrototypeOf(o))&&Object.keys(o).length<=limit,where)
 return entries(o)
}
function shape(o,keys,where){
 const fields=keys.split(' ')
 for(const [key] of map(o,fields.length,where))check(fields.includes(key),where+' · 未知字段')
}
function list(v,limit,where){check(Array.isArray(v)&&v.length>0&&v.length<=limit,where);return v}

export function validateSystems(cfg,{bindings=[],stats=[],hooks=[]}={}){
 shape(cfg,'time slots actions pools triggers scene agency','systems')
 check(typeof cfg.time==='boolean','time')
 if(own(cfg,'agency'))check(typeof cfg.agency==='boolean','agency')
 if(own(cfg,'scene')){
  shape(cfg.scene,'tone rule anchor setting goal','scene')
  for(const [k,v] of entries(cfg.scene))check(name(v,220),'scene '+k)
 }
 const bound=new Set()
 for(const [k,v] of map(cfg.slots,64,'slots')){
  shape(v,'group title start max bind','slot '+k)
  check(id(k)&&typeof v.group==='string'&&own(groups,v.group)&&name(v.title,16),'slot '+k)
  if(own(v,'bind')){
   check(bindings.includes(v.bind)&&!bound.has(v.bind)&&!own(v,'start')&&!own(v,'max'),'bind '+k)
   bound.add(v.bind)
  }else check(bounded(v.max,1,100000000)&&bounded(v.start,0,v.max),'start/max '+k)
 }
 function amounts(v){
  for(const [k,n] of map(v,64,'资源变动'))check(own(cfg.slots,k)&&bounded(n,1,1000000),'资源 '+k)
 }
 function condition(c,d=0){
  check(d<=4,'条件嵌套')
  const kv=map(c,3,'条件')
  if(own(c,'all')||own(c,'any')){
   check(kv.length===1,'条件组合')
   for(const item of list(kv[0][1],12,'条件组'))condition(item,d+1)
   return
  }
  if(own(c,'flag')){
   shape(c,'flag is','事件标记')
   check(id(c.flag)&&(!own(c,'is')||typeof c.is==='boolean'),'flag')
   return
  }
  const sources=kv.filter(([k])=>['stat','slot','tag','pole'].includes(k))
  check(sources.length===1,'条件来源')
  const [[type,key]]=sources
  shape(c,type+' min max','条件范围')
  const cap=type==='tag'?4:type==='pole'?100:100000000
  check(type==='stat'?stats.includes(key):type==='slot'?own(cfg.slots,key):type==='tag'?tag(key):poles.includes(key),'条件 '+type)
  check((own(c,'min')||own(c,'max'))&&(!own(c,'min')||bounded(c.min,0,cap))&&(!own(c,'max')||bounded(c.max,c.min??0,cap)),'阈值')
 }
 function effects(v){
  if(own(v,'when'))condition(v.when)
  if(own(v,'gain'))amounts(v.gain)
  if(own(v,'flags'))for(const [k,b] of map(v.flags,16,'flags'))check(id(k)&&typeof b==='boolean','flag')
  if(own(v,'tags'))for(const [k,n] of map(v.tags,16,'tags'))check(tag(k)&&bounded(n,1,4),'tag 等级')
  if(own(v,'text'))check(name(v.text,140),'text')
 }
 for(const [k,p] of map(cfg.pools,20,'pools')){
  shape(p,'title method chance entries','pool '+k)
  check(id(k)&&name(p.title)&&typeof p.method==='string'&&own(methods,p.method)&&bounded(p.chance,0,100),'pool '+k)
  for(const e of list(p.entries,50,'entries')){
   shape(e,'text weight chance gain flags tags when','奖项')
   effects(e)
   check(name(e.text,140)&&(p.method==='independent'?
    bounded(e.chance,0,100)&&!own(e,'weight'):bounded(e.weight,1,100000)&&!own(e,'chance')),'奖项概率')
  }
 }
 function common(k,a){
  check(id(k)&&name(a.title)&&(!own(a,'once')||typeof a.once==='boolean'),k)
  if(own(a,'pool'))check(typeof a.pool==='string'&&own(cfg.pools,a.pool),'pool 引用')
  effects(a)
 }
 for(const [k,a] of map(cfg.actions,64,'actions')){
  shape(a,'title text cost drain minutes gain flags tags pool when once','action '+k)
  common(k,a)
  if(own(a,'minutes'))check(bounded(a.minutes,0,43200),'minutes')
  if(own(a,'cost'))amounts(a.cost)
  if(own(a,'drain'))amounts(a.drain)
 }
 for(const [k,a] of map(cfg.triggers,48,'triggers')){
  shape(a,'title text on gain flags tags pool when once','trigger '+k)
  common(k,a)
  for(const key of list(a.on,64,'触发动作'))check(typeof key==='string'&&(own(cfg.actions,key)||hooks.includes(key)),'on')
 }
 return cfg
}
// JSON object member order may change while a Matrix payload is in storage.
// Declaration order matters for cascades, numbering, and the player's ledger.
const sections=['slots','pools','actions','triggers']
export function rowsInOrder(cfg,f,section){
 const keys=f.order?.[section],table=cfg[section]
 if(!Array.isArray(keys)||keys.length!==Object.keys(table).length||new Set(keys).size!==keys.length||
    !keys.every(k=>typeof k==='string'&&own(table,k))){
  throw Object.assign(Error('行动登记顺序不完整，未按未知顺序结算'),{code:'FLOW_DATA'})
 }
 return keys.map(k=>[k,table[k]])
}
export function restoreOrder(cfg,f){
 for(const k of sections)cfg[k]=Object.fromEntries(rowsInOrder(cfg,f,k))
}
export function startFlow(cfg,rng){
 const order=Object.fromEntries(sections.map(k=>[k,Object.keys(cfg[k])]))
 return {order,time:cfg.time,minute:0,slots:Object.fromEntries(entries(cfg.slots).filter(([,v])=>!v.bind).map(([k,v])=>[k,v.start])),
  rng:structuredClone(rng),draws:0,bags:{},flags:{},tags:{},done:{},log:[]}
}
export function evaluate(c,ctx){
 if(!c)return ''
 if(c.all||c.any){
  const results=(c.all||c.any).map(x=>evaluate(x,ctx))
  return c.all?results.filter(Boolean).join(' 且 '):results.every(Boolean)?results.join(' 或 '):''
 }
 if(c.flag)return !!ctx.flags[c.flag]===(c.is??true)?'':(c.is===false?'需未发生 ':'需完成 ')+(ctx.labels[c.flag]||c.flag)
 const type=['stat','slot','tag','pole'].find(k=>own(c,k)),key=c[type],n=ctx[type][key]
 const label=type==='tag'?'标签 '+key:type==='slot'?ctx.slots[key].title:type==='stat'?ctx.labels[key]||key:key
 if(!Number.isFinite(n))return label+' 未知'+(c.min!=null?'，需至少 '+c.min:'，需至多 '+c.max)
 return n<(c.min??0)||n>(c.max??Infinity)?label+' '+n+(n<c.min?'，需至少 '+c.min:'，需至多 '+c.max):''
}
export function inspectAction(key,a,ctx){
 const lack=entries(a.cost||{}).filter(([k,n])=>!(ctx.slot[k]>=n)).map(([k,n])=>ctx.slots[k].title+' 需 '+n)
 return a.once&&ctx.done[key]?'已完成':[evaluate(a.when,ctx),...lack].filter(Boolean).join(' · ')
}
function draw(flow,k,p,ctx){
 flow.draws++
 const test=n=>n===100||n>0&&roll(flow.rng,100)<=n
 if(!test(p.chance))return []
 let eligible=p.entries.map((e,i)=>i).filter(i=>!evaluate(p.entries[i].when,ctx))
 if(!eligible.length)return []
 if(p.method==='independent')return eligible.filter(i=>test(p.entries[i].chance)).map(i=>p.entries[i])
 if(p.method==='bag'){
  let bag=flow.bags[k]??=[]
  if(bag.length===p.entries.length)bag.length=0
  eligible=eligible.filter(i=>!bag.includes(i))
  if(!eligible.length)return []
 }
 let n=roll(flow.rng,eligible.reduce((sum,i)=>sum+p.entries[i].weight,0))
 const i=eligible.find(i=>(n-=p.entries[i].weight)<=0)
 if(p.method==='bag')flow.bags[k].push(i)
 return [p.entries[i]]
}
// World adapters expose only registered balances, observations and labels.
// Never accept a path into the caller's save as a field name.
export function flowContext(cfg,f,facts){
 const slot={},slots={}
 for(const [k,s] of rowsInOrder(cfg,f,'slots')){
  const b=s.bind?facts.bindings[s.bind]:{value:f.slots[k],max:s.max}
  check(b&&bounded(b.value,0,b.max),'存量 '+k)
  slot[k]=b.value
  slots[k]={...s,title:b.title||s.title,max:b.max}
 }
 const tags={...facts.tags}
 for(const [tag,n] of entries(f.tags))tags[tag]=Math.max(n,tags[tag]||0)
 return {slot,slots,stat:facts.stats,labels:facts.labels||{},pole:facts.poles||{},tag:tags,flags:f.flags,done:f.done}
}
export function settleFlow(cfg,previous,key,facts,entryFacts=facts){
 const f=structuredClone(previous),ctx=flowContext(cfg,f,facts),notes=[],before={...ctx.slot}
 const a=own(cfg.actions,key)?cfg.actions[key]:null
 if(a){
  // Gates look at entry state. Effects and pool eligibility see the outcome.
  // The built-in purchase may already have drawn from a shared wallet.
  const entry=entryFacts===facts?ctx:flowContext(cfg,previous,entryFacts)
  const reason=inspectAction(key,a,entry)||(entry!==ctx?inspectAction(key,{cost:a.cost},ctx):'')
  if(reason)throw Object.assign(Error(reason),{code:'FLOW_LOCKED'})
  for(const [k,n] of entries(a.cost||{}))ctx.slot[k]-=n
  for(const [k,n] of entries(a.drain||{}))ctx.slot[k]=Math.max(0,ctx.slot[k]-n)
 }
 const minutes=f.time?(a?.minutes||0):0,total=f.minute+minutes
 f.minute=total%1440
 function apply(e){
  if(e.text)notes.push(e.text)
  for(const [k,n] of entries(e.gain||{}))ctx.slot[k]=Math.min(ctx.slots[k].max,ctx.slot[k]+n)
  Object.assign(ctx.flags,e.flags)
  for(const [k,n] of entries(e.tags||{}))ctx.tag[k]=f.tags[k]=Math.max(ctx.tag[k]||0,n)
 }
 function run(id,e){
  if(e.once)f.done[id]=true
  apply(e)
  if(e.pool){
   const p=cfg.pools[e.pool],hits=draw(f,e.pool,p,ctx)
   if(!hits.length)notes.push(p.title+' · 未抽中')
   for(const hit of hits)apply(hit)
  }
 }
 if(a)run(key,a)
 // Ordered single pass. A trigger may unlock a later row, never re-enter itself.
 for(const [k,t] of rowsInOrder(cfg,f,'triggers'))if(t.on.includes(key)&&!inspectAction('after:'+k,t,ctx)){
  notes.push(t.title);run('after:'+k,t)
 }
 const bindings={},delta={}
 for(const [k,v] of entries(ctx.slot)){
  const {bind}=ctx.slots[k]
  if(bind)bindings[bind]=v
  else f.slots[k]=v
  if(v!==before[k])delta[k]=v-before[k]
 }
 // Keep the receipt bounded even with many independent rewards.
 const record={title:a?.title||facts.labels?.[key]||key,notes:notes.length>24?[...notes.slice(0,23),'另有 '+(notes.length-23)+' 条结果已结算']:notes,delta,minutes}
 if(a||notes.length)f.log=[record,...f.log.slice(0,19)]
 return {flow:f,bindings,days:Math.floor(total/1440),record}
}

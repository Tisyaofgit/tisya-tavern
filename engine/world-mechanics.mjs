// Shared, data-only action planner. The caller commits the returned draft together
// with its own operation. A preview never consults the random stream.
import {validKey as id,validTag as tag,validateCondition,validateVector,evaluate} from './condition-engine.mjs'
import {checkPlan,clockFacts,runTriggers} from './trigger-plan.mjs'
export {evaluate,poles} from './condition-engine.mjs'
import {settleBalances,changes} from './settlement.mjs'
import {validateActors,readActor,changeActor,validateActorChange,beginSkill,finishSkill} from './actor-registry.mjs'
import {roll} from './random.mjs'

export const groups={life:'生活',business:'经营',personal:'个人'}
export const methods={weighted:'按权重抽一项',bag:'不放回，抽尽重装',independent:'逐项独立判定'}
const own=(o,k)=>Object.hasOwn(o,k)
const entries=Object.entries
const check=(ok,field)=>{if(!ok)throw Object.assign(Error('世界行动规则不符 · '+field),{code:'FLOW_RULE'})}
const bounded=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const name=(s,max=32)=>typeof s==='string'&&s.trim()&&s.length<=max&&!/[<>\u0000-\u001f]/.test(s)
function map(o,limit,where){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&[null,Object.prototype].includes(Object.getPrototypeOf(o))&&Object.keys(o).length<=limit,where)
 return entries(o)
}
function shape(o,keys,where){
 const fields=keys.split(' ')
 for(const [key] of map(o,fields.length,where))check(fields.includes(key),where+' · 未知字段')
}
function list(v,limit,where){check(Array.isArray(v)&&v.length>0&&v.length<=limit,where);return v}

export function validateSystems(cfg,{bindings=[],stats=[],hooks=[],actorOptions={}}={}){
 shape(cfg,'time slots actions pools triggers scene agency combat actors','systems')
 check(typeof cfg.time==='boolean','time')
 if(own(cfg,'combat')){
  const c=cfg.combat
  shape(c,'heroSpeed foeSpeed priority exposedTurns','combat')
  for(const key of ['heroSpeed','foeSpeed'])if(own(c,key))check(bounded(c[key],0,10000),key)
  if(own(c,'exposedTurns'))check(bounded(c.exposedTurns,1,50),'exposedTurns')
  if(own(c,'priority')){
   shape(c.priority,'hit guard beat break rest sweep shield wind heavy','优先招式')
   for(const n of Object.values(c.priority))check(bounded(n,-10,10),'招式优先度')
  }
 }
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
 if(own(cfg,'actors'))validateActors(cfg.actors,{...actorOptions,slots:cfg.slots})
 const condition=c=>validateCondition(c,{stats,slots:cfg.slots,actors:cfg.actors})
 function effects(v){
  if(own(v,'actor')){
   validateActorChange(cfg.actors,v.actor)
   check(!own(v.actor,'cost'),'个人消耗请登记在技能')
  }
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
   shape(e,'text weight chance gain flags tags when actor','奖项')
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
  shape(a,'title text cost drain minutes gain flags tags pool when once actor','action '+k)
  common(k,a)
  if(own(a,'minutes'))check(bounded(a.minutes,0,43200),'minutes')
  if(own(a,'cost'))amounts(a.cost)
  if(own(a,'drain'))amounts(a.drain)
 }
 for(const [k,a] of map(cfg.triggers,48,'triggers')){
  shape(a,'title text on gain flags tags pool when once startWhen priority prefer group delay every count cooldown retry retries cost cancelOn actor','trigger '+k)
  common(k,a)
  if(own(a,'startWhen'))condition(a.startWhen)
  if(own(a,'prefer'))validateVector(a.prefer)
  if(own(a,'priority'))check(bounded(a.priority,-10000,10000),'触发优先度')
  if(own(a,'group'))check(id(a.group),'互斥组')
  if(own(a,'cost'))amounts(a.cost)
  for(const key of ['delay','cooldown'])if(own(a,key))check(bounded(a[key],0,5256000),key)
  if(own(a,'every')||own(a,'count'))check(!a.once&&bounded(a.every,1,5256000)&&bounded(a.count,2,512),'周期')
  if(own(a,'retry')||own(a,'retries'))check(bounded(a.retry,1,5256000)&&bounded(a.retries,1,64),'重试')
  const source=key=>typeof key==='string'&&(own(cfg.actions,key)||hooks.includes(key)||key.startsWith('skill:')&&own(cfg.actors?.skills||{},key.slice(6)))
  if(own(a,'cancelOn'))for(const key of list(a.cancelOn,64,'取消动作'))check(source(key),'取消来源')
  for(const key of list(a.on,64,'触发动作'))check(source(key)||typeof key==='string'&&key.startsWith('after:')&&own(cfg.triggers,key.slice(6)),'on')
 }
 // Rules can chain, but cycles must be expressed as a bounded repeat.
 const path=new Set(),checked=new Set()
 function visit(k){
  if(checked.has(k))return
  check(!path.has(k),'触发循环')
  path.add(k)
  for(const src of cfg.triggers[k].on)if(src.startsWith('after:'))visit(src.slice(6))
  path.delete(k);checked.add(k)
 }
 for(const k of Object.keys(cfg.triggers))visit(k)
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
 const clock=clockFacts((facts.stats?.days??0)*1440+f.minute,facts.round)
 const ctx={slot,slots,clock,stat:{...facts.stats},labels:facts.labels||{},pole:facts.poles||{},tag:tags,flags:f.flags,done:f.done}
 if(cfg.actors)refreshActor(ctx,cfg.actors,facts.actor)
 return ctx
}
function refreshActor(ctx,defs,actor){
 if(!actor)throw Object.assign(Error('角色记录缺失'),{code:'ACTOR_DATA'})
 const prev=ctx.bonus,view=readActor(defs,actor,ctx.clock.elapsed)
 for(const k of ['power','hp'])if(Number.isFinite(ctx.stat[k]))ctx.stat[k]+=view.bonus[k]-(prev?.[k]||0)
 Object.assign(ctx,view)
}
export function settleFlow(cfg,previous,key,facts,entryFacts=facts){
 const f=structuredClone(previous),ctx=flowContext(cfg,f,facts),notes=[],before={...ctx.slot}
 const limits=Object.fromEntries(entries(ctx.slots).map(([k,s])=>[k,s.max]))
 function post(e,kinds){
  const ops=changes(e,kinds)
  if(ops.length)ctx.slot=settleBalances(ctx.slot,limits,ops).values
 }
 const used=typeof key==='string'&&key.startsWith('skill:')?key.slice(6):null
 let actor=facts.actor
 if(used!==null){
  check(cfg.actors&&own(cfg.actors.skills,used),'技能')
  actor=beginSkill(cfg.actors,actor,used,ctx.clock.elapsed,ctx,'player')
 }
 const skill=used!==null?cfg.actors.skills[used]:null
 const a=skill?{title:skill.title,minutes:skill.minutes,cost:skill.worldCost,gain:skill.worldGain}:own(cfg.actions,key)?cfg.actions[key]:null
 const refresh=()=>{if(cfg.actors)refreshActor(ctx,cfg.actors,actor)}
 refresh()
 const entry=entryFacts===facts?ctx:flowContext(cfg,previous,entryFacts)
 const outcome=ctx.stat,initial=ctx.bonus,awarded={}
 // Reserve outflows now. Earlier jobs must not borrow the wages, inventory
 // or learned skills that only become available at action completion.
 if(entry!==ctx){
  ctx.stat=entry.stat
  for(const [id,s] of entries(ctx.slots))if(s.bind&&ctx.slot[id]>entry.slot[id]){
   awarded[id]=ctx.slot[id]-entry.slot[id]
   ctx.slot[id]=entry.slot[id]
  }
 }
 if(a){
  const reason=inspectAction(key,a,entry)||(entry!==ctx?inspectAction(key,{cost:a.cost},ctx):'')
  if(reason)throw Object.assign(Error(reason),{code:'FLOW_LOCKED'})
  post(a,['cost','drain'])
 }
 const minutes=f.time?(a?.minutes||0):0,total=f.minute+minutes
 checkPlan(cfg,f.plan,ctx.clock.elapsed)
 f.minute=total%1440
 function apply(e){
  if(e.actor){
   actor=changeActor(cfg.actors,actor,ctx.clock.elapsed,e.actor)
   refresh()
  }
  if(e.text)notes.push(e.text)
  post(e,['gain'])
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
 const timing=runTriggers(rowsInOrder(cfg,f,'triggers'),f,ctx,key,minutes,()=>{
  ctx.stat=outcome
  if(used!==null)actor=finishSkill(cfg.actors,actor,used,ctx.clock.elapsed)
  if(entry!==ctx&&cfg.actors)ctx.bonus=initial
  refresh()
  ctx.stat.days=ctx.clock.day-1
  post({gain:awarded},['gain'])
  if(a)run(key,a)
 },(id,t)=>{
  post(t,['cost'])
  run(id,t)
 },(id,t)=>!inspectAction(id,t,ctx),notes,refresh)
 const bindings={},delta={}
 for(const [k,v] of entries(ctx.slot)){
  const {bind}=ctx.slots[k]
  if(bind)bindings[bind]=v
  else f.slots[k]=v
  if(v!==before[k])delta[k]=v-before[k]
 }
 // Keep the receipt bounded even with many independent rewards.
 const record={timing,title:a?.title||facts.labels?.[key]||key,notes:notes.length>24?[...notes.slice(0,23),'另有 '+(notes.length-23)+' 条结果已结算']:notes,delta,minutes}
 if(a||notes.length)f.log=[record,...f.log.slice(0,19)]
 return {flow:f,bindings,actor,days:Math.floor(total/1440),record}
}

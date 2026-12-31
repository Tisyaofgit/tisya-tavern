// World-owned definitions, actor-owned balances. No access to a host object,
// compiled expressions or other characters through user-supplied paths.
import {validateGear,gearState,checkGear,gearFacts} from './equipment.mjs'
import {selectCandidates,validKey,validTag,poles,validateCondition,validateVector,decide} from './condition-engine.mjs'
import {settleBalances,changes} from './settlement.mjs'
import {timePoint} from './timeline.mjs'

const keys=Object.keys,own=Object.hasOwn,rows=Object.entries
const sections={attribute:'attributes',resource:'resources',skill:'skills',status:'statuses'}
const int=(n,min=0,max=1000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x))
const text=(s,len)=>typeof s==='string'&&s.trim()&&s.length<=len&&!/[<>\u0000-\u001f]/.test(s)
function check(ok,k,code='ACTOR_RULE'){
 if(!ok)throw Object.assign(Error('角色登记不符 · '+k),{code})
}
function map(x,n,key){
 check(plain(x)&&keys(x).length<=n,key)
 return rows(x)
}
function shape(x,fields,k){
 const allowed=fields.split(' ')
 for(const [id] of map(x,allowed.length,k))check(allowed.includes(id),k+' · 未知字段')
}
const known=(o,k)=>typeof k==='string'&&own(o,k)
function amounts(o,defs,min=1,signed=false){
 for(const [id,n] of map(o,64,'槽位变化'))check(known(defs,id)&&int(n,signed?-defs[id].max:min,defs[id].max),'槽位 '+id)
}
export function validateActorChange(a,x){
 check(a,'未注册角色规则')
 shape(x,'cost gain drain train practice add clear','角色变化')
 for(const k of ['cost','gain','drain'])if(own(x,k))amounts(x[k],a.resources)
 if(own(x,'train'))amounts(x.train,a.attributes,0,true)
 if(own(x,'practice'))amounts(x.practice,a.skills)
 if(own(x,'add'))amounts(x.add,a.statuses)
 if(own(x,'clear'))check(Array.isArray(x.clear)&&x.clear.length<=64&&x.clear.every(k=>known(a.statuses,k)&&!own(x.add||{},k)),'移除状态')
 return x
}
export function validateActors(a,{roles,sites,drives,fixtures,slots}={}){
 shape(a,'attributes resources statuses skills profiles interval gearSlots equipment','角色注册表')
 if(own(a,'interval'))check(int(a.interval,30,1440),'空闲活动间隔')
 for(const [type,group] of rows(sections)){
  for(const [id,d] of map(a[group],64,group)){
   check(validKey(id)&&plain(d)&&text(d.title,24)&&(!own(d,'desc')||text(d.desc,160))&&int(d.max,1),group+' '+id)
   if(type==='status'){
    shape(d,'title desc max duration modify',id)
    check(int(d.duration,0,5256000)&&d.max<=100,'状态时间或层数')
    if(own(d,'modify'))amounts(d.modify,a.attributes,0,true)
    continue
   }
   check(int(d.start,0,d.max),'初始值 '+id)
   if(type==='skill'){
    shape(d,'title desc max start when use minutes cooldown practice auto owner worldCost worldGain',id)
    check(!own(d,'owner')||['player','resident','all'].includes(d.owner),'归属')
    for(const kind of ['worldCost','worldGain'])if(own(d,kind)){
     check(d.owner==='player'&&slots,'只有主控能动用世界账本')
     for(const [k,n] of map(d[kind],64,kind))check(known(slots,k)&&int(n,1,slots[k].max??1000000),'世界资源 '+k)
    }
    if(own(d,'when'))validateCondition(d.when,{actors:a,slots:d.owner==='player'?slots:{}})
    if(own(d,'minutes'))check(int(d.minutes,0,43200),'耗时')
    if(own(d,'cooldown'))check(int(d.cooldown,0,5256000),'冷却')
    if(own(d,'practice'))check(int(d.practice,0,d.max),'熟练度')
    validateActorChange(a,d.use)
    if(own(d,'auto')){
     const t=d.auto
     shape(t,'site drive when priority prefer relief text fixture',id)
     check(d.owner!=='player'&&validKey(t.site)&&(!sites||sites.includes(t.site))&&
      (own(t,'drive')?typeof t.drive==='string'&&drives?.includes(t.drive):own(t,'when'))&&text(t.text,120),'自主行动 '+id)
     if(own(t,'when'))validateCondition(t.when,{actors:a})
     if(own(t,'fixture'))check(validKey(t.fixture)&&fixtures?.includes(t.fixture),'设施')
     if(own(t,'prefer'))validateVector(t.prefer)
     if(own(t,'priority'))check(int(t.priority,-100,100),'优先度')
     if(own(t,'relief'))check(int(t.relief,1,100),'满足强度')
    }
   }else{
    shape(d,type==='attribute'?'title desc max start bonus':'title desc max start',id)
    if(own(d,'bonus'))check(['power','hp','speed'].includes(d.bonus)&&d.max<=1000,'战斗加成')
   }
  }
 }
 validateGear(a,validateActorChange)
 if(own(a,'profiles'))for(const [id,v] of map(a.profiles,128,'分配')){
  check(validKey(id)&&(!roles||roles.includes(id)),'角色 '+id)
  shape(v,'attributes resources skills tags poles equipment',id)
  if(own(v,'equipment'))for(const [k,n] of map(v.equipment,128,'装备')){
   check(a.equipment&&own(a.equipment,k)&&int(n,0,999),'装备初始值')
  }
  for(const k of ['attributes','resources','skills'])if(own(v,k))amounts(v[k],a[k],0)
  if(own(v,'tags'))for(const [k,n] of map(v.tags,64,'角色标签'))check(validTag(k)&&int(n,1,4),'角色标签')
  if(own(v,'poles'))for(const [k,n] of map(v.poles,poles.length,'四极'))check(poles.includes(k)&&int(n,0,100),'四极')
 }
 return a
}
export function registerActors(definitions,roles,options={}){
 const a=validateActors(definitions,{...options,roles})
 check(Array.isArray(roles)&&roles.length>0&&roles.length<=128&&roles.every(validKey)&&new Set(roles).size===roles.length,'角色编号')
 return Object.fromEntries(roles.map(id=>{
  const state={statuses:{},until:{},...gearState(a,a.profiles?.[id])}
  for(const group of ['attributes','resources','skills'])state[group]=Object.fromEntries(
   rows(a[group]).map(([k,d])=>[k,a.profiles?.[id]?.[group]?.[k]??d.start]))
  return [id,state]
 }))
}
export function checkActor(a,v){
 const data=(ok,key)=>check(ok,key,'ACTOR_DATA')
 data(plain(v)&&keys(v).length===(a.equipment?6:5),'个人记录')
 checkGear(a,v)
 for(const group of ['attributes','resources','skills']){
  data(plain(v[group])&&keys(v[group]).length===keys(a[group]).length,group)
  for(const [k,d] of rows(a[group]))data(own(v[group],k)&&int(v[group][k],0,d.max),group)
 }
 data(plain(v.statuses)&&plain(v.until),'状态或冷却')
 for(const [id,b] of rows(v.statuses)){
  const d=a.statuses[id]
  data(own(a.statuses,id)&&plain(b)&&keys(b).length===2&&int(b.layers,1,d.max)&&
   (d.duration?int(b.end,1,Number.MAX_SAFE_INTEGER):b.end===null),'状态')
 }
 for(const [k,t] of rows(v.until))data(own(a.skills,k)&&a.skills[k].cooldown&&int(t,1,Number.MAX_SAFE_INTEGER),'冷却')
 return v
}
export function expireActor(v,now){
 timePoint(now)
 for(const [k,d] of rows(v.statuses))if(d.end!==null&&d.end<=now)delete v.statuses[k]
 for(const [k,t] of rows(v.until))if(t<=now)delete v.until[k]
}
// A read never advances simulation time or cleans a save. A known inactive
// status is zero. Missing definitions remain unknown to condition evaluation.
export function readActor(a,v,now){
 timePoint(now)
 const facts={actorLabels:{},attribute:{...v.attributes},resource:{...v.resources},skill:{...v.skills},status:{},cooldown:{},bonus:{power:0,hp:0,speed:0}}
 for(const [kind,group] of rows(sections))facts.actorLabels[kind]=Object.fromEntries(rows(a[group]).map(([k,d])=>[k,d.title]))
 gearFacts(a,v,now,facts)
 for(const [k,d] of rows(a.statuses)){
  const b=v.statuses[k],n=b&&(b.end===null||b.end>now)?b.layers:0
  facts.status[k]=n
  if(n)for(const [id,x] of rows(d.modify||{}))facts.attribute[id]+=n*x
 }
 for(const [k,d] of rows(a.attributes)){
  const n=facts.attribute[k]=Math.max(0,Math.min(d.max,facts.attribute[k]))
  if(d.bonus)facts.bonus[d.bonus]+=n
 }
 for(const [k,t] of rows(v.until))if(t>now)facts.cooldown[k]=t-now
 return facts
}
const limits=defs=>Object.fromEntries(rows(defs).map(([k,d])=>[k,d.max]))
export function changeActor(a,v,now,x){
 validateActorChange(a,x)
 const next=structuredClone(v)
 expireActor(next,now)
 next.resources=settleBalances(v.resources,limits(a.resources),changes(x)).values
 for(const [id,n] of rows(x.train||{})){
  next.attributes=settleBalances(next.attributes,limits(a.attributes),[{kind:n<0?'drain':'gain',key:id,value:Math.abs(n)}]).values
 }
 if(x.practice)next.skills=settleBalances(v.skills,limits(a.skills),changes({gain:x.practice})).values
 for(const id of x.clear||[])delete next.statuses[id]
 for(const [id,n] of rows(x.add||{})){
  const d=a.statuses[id]
  next.statuses[id]={layers:Math.min(d.max,(next.statuses[id]?.layers||0)+n),end:d.duration?timePoint(now+d.duration):null}
 }
 return next
}
export function inspectSkill(a,k,facts,role){
 if(!known(a.skills,k))return '未登记技能'
 const d=a.skills[k]
 if(d.owner&&d.owner!=='all'&&d.owner!==role)return '角色不适用'
 if(!facts.skill[k])return '尚未学会'
 for(const [r,n] of rows(d.worldCost||{}))if(!(facts.slot?.[r]>=n))return (facts.slots?.[r]?.title||r)+' 需要 '+n
 if(facts.cooldown[k])return '冷却还剩 '+facts.cooldown[k]+' 分钟'
 const gate=decide(d.when,facts)
 if(!gate.value)return gate.reason
 for(const [r,n] of rows(d.use.cost||{}))if(facts.resource[r]<n)return a.resources[r].title+' 需要 '+n
 return ''
}
export function beginSkill(a,v,k,now,facts,role){
 const reason=inspectSkill(a,k,{...facts,...readActor(a,v,now)},role)
 if(reason)throw Object.assign(Error(reason),{code:'ACTOR_LOCKED'})
 return changeActor(a,v,now,{cost:a.skills[k].use.cost||{}})
}
export function finishSkill(a,v,k,now){
 const d=a.skills[k],{cost,...effect}=d.use
 const next=changeActor(a,v,now,effect)
 if(d.practice)next.skills=settleBalances(next.skills,limits(a.skills),changes({gain:{[k]:d.practice}})).values
 if(d.cooldown)next.until[k]=timePoint(now+d.cooldown)
 return next
}

// A trusted adapter supplies reachable opportunities and currently pending
// motives. Nothing is reserved or written by a preview.
export function autonomousSkills(a,facts,motives,locate,availableMinutes,atDelay){
 const choices=[]
 for(const k of keys(a.skills).sort()){
  const d=a.skills[k],t=d.auto
  if(!t)continue
  const motive=t.drive?motives.find(m=>m.key==='desires.'+t.drive):null
  if(t.drive&&!motive)continue
  const delay=facts.cooldown[k]||0
  if(availableMinutes!==null&&delay+(d.minutes||0)>availableMinutes)continue
  const start=delay&&availableMinutes!==null&&atDelay?atDelay(delay):facts
  if(inspectSkill(a,k,start,'resident')||!decide(t.when,start).value)continue
  const index=locate(t)
  if(index<0)continue
  choices.push({...motive,index,delay,skill:k,site:t.site,text:t.text,label:motive?.label||'照料自己',
   goal:d.title,priority:(motive?.score||0)+(t.priority||0),prefer:t.prefer,relief:t.relief??55})
 }
 return selectCandidates(choices,facts)
}

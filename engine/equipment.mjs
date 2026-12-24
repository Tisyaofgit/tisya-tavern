import {validKey} from './condition-engine.mjs'
const entries=Object.entries,has=Object.hasOwn
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&[null,Object.prototype].includes(Object.getPrototypeOf(x))
const name=(s,n=24)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[<>\u0000-\u001f]/.test(s)
const count=(v,top=999)=>Number.isSafeInteger(v)&&v>=0&&v<=top
function check(x,msg,code='ACTOR_RULE'){
 if(!x)throw Object.assign(Error(msg),{code})
}
export function validateGear(a,validateUse){
 if(!has(a,'gearSlots')&&!has(a,'equipment'))return
 for(const group of ['gearSlots','equipment']){
  const table=a[group],slot=group==='gearSlots'
  check(record(table)&&Object.keys(table).length<=(slot?24:128),'请同时登记装备槽与物品表')
  for(const [id,d] of entries(table)){
   const fields=slot?['title','desc']:['title','desc','slot','start','modify','daily','use']
   check(validKey(id)&&record(d)&&Object.keys(d).every(k=>fields.includes(k))&&name(d.title)&&(!has(d,'desc')||name(d.desc,160)),'装备编号或字段无效')
   if(slot)continue
   check(typeof d.slot==='string'&&has(a.gearSlots,d.slot)&&count(d.start),'缺少对应装备槽或初始数量')
   if(has(d,'modify')){
    check(record(d.modify),'装备属性无效')
    for(const [k,n] of entries(d.modify))check(has(a.attributes,k)&&count(Math.abs(n),a.attributes[k].max)&&Number.isSafeInteger(n),'装备属性未登记或越界')
   }
   if(has(d,'daily')||has(d,'use')){
    check(count(d.daily)&&d.daily>0&&record(d.use)&&Object.keys(d.use).length>0,'主动装备需登记每日次数和效果')
    validateUse(a,d.use)
   }
  }
 }
}
export function gearState(a,profile={}){
 if(!a.equipment)return {}
 const stock=Object.fromEntries(entries(a.equipment).map(([id,d])=>[id,profile.equipment?.[id]??d.start]))
 return {gear:{stock,wear:{},spent:{}}}
}
export function checkGear(a,v){
 const fail=ok=>check(ok,'装备存量、槽位或次数异常','ACTOR_DATA')
 if(!a.equipment)return fail(!has(v,'gear'))
 const g=v.gear
 fail(record(g)&&Object.keys(g).length===3&&record(g.stock)&&record(g.wear)&&record(g.spent))
 fail(Object.keys(g.stock).length===Object.keys(a.equipment).length)
 for(const k of Object.keys(a.equipment))fail(has(g.stock,k)&&count(g.stock[k]))
 for(const [slot,k] of entries(g.wear))fail(typeof k==='string'&&has(a.equipment,k)&&a.equipment[k].slot===slot&&g.stock[k]>0)
 for(const [k,u] of entries(g.spent))fail(has(a.equipment,k)&&a.equipment[k].daily&&record(u)&&count(u.day,Number.MAX_SAFE_INTEGER)&&count(u.used,a.equipment[k].daily))
}
export function gearFacts(a,v,now,f){
 f.equipped={};f.charges={}
 if(!a.equipment)return
 f.actorLabels.equipped={};f.actorLabels.charges={}
 for(const [id,d] of entries(a.equipment)){
  const g=v.gear,active=g.wear[d.slot]===id,used=g.spent[id]
  f.actorLabels.equipped[id]=d.title
  f.actorLabels.charges[id]=d.title+' 剩余次数'
  f.equipped[id]=Number(active)
  f.charges[id]=!active||!d.daily?0:d.daily-(used?.day===Math.floor(now/1440)?used.used:0)
  if(active)for(const [k,n] of entries(d.modify||{}))f.attribute[k]+=n
 }
}
// One owned unit is reserved by its slot. Changing gear never resets a charge.
export function changeGear(a,v,now,op,id,apply){
 checkGear(a,v)
 const d=typeof id==='string'&&Object.hasOwn(a.equipment||{},id)&&a.equipment[id]
 const need=(x,msg)=>check(x,msg,'ACTOR_LOCKED')
 need(d&&v.gear.stock[id]>0,'没有这件装备')
 const next=structuredClone(v),g=next.gear,active=g.wear[d.slot]===id
 if(op==='wear'){
  need(!active,'已经装备')
  g.wear[d.slot]=id
 }else if(op==='remove'){
  need(active,'尚未装备')
  delete g.wear[d.slot]
 }else{
  need(op==='use'&&active&&d.daily,'需要先装备可使用的物品')
  const day=Math.floor(now/1440),u=g.spent[id],used=u?.day===day?u.used:0
  need(used<d.daily,'今日次数已用尽')
  g.spent[id]={day,used:used+1}
  return apply(a,next,now,d.use)
 }
 return next
}

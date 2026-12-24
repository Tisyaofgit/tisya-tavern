import {minutesAt,roster,actorRules,registry} from './actor-world.mjs'
import {changeGear,gearRows,receiveGear,equippedKeys} from '../equipment.mjs'
import {changeActor} from '../actor-registry.mjs'
import {quantity,settleBalances,changes} from '../settlement.mjs'

export const goods={
 bread:['热面包',6,'饱腹 +35'],tea:['薄荷茶',8,'精力 +30'],ore:['潮铁',12,'锻造短剑的材料']
}
const slotLayer={weapon:8,armor:2,head:7,accessory:6,back:10}
const fail=()=>{throw Object.assign(Error('当前角色或物品无法执行这项装备操作'),{code:'ACTOR_LOCKED'})}
export function loadoutItems(s,seat=0){
 if(!s||!roster[seat])return []
 const a=registry(s.rules)
 return gearRows(a,s.actors[roster[seat]],minutesAt(s)).map(it=>({...it,layer:slotLayer[it.slot]??null}))
}
export const wornIds=(s,seat)=>equippedKeys(s?.actors?.[roster[seat]]).map(k=>'actor:'+k)
export function loadout(s,seat){
 const defs=registry(s.rules)
 const slots=new Map(Object.entries(defs.gearSlots||{}).map(([id,d])=>[id,{id,title:d.title,items:[]}]))
 for(const item of loadoutItems(s,seat)){
  if(!item.n)continue
  const impact=Object.entries(item.modify||{}).map(([k,n])=>defs.attributes[k].title+' '+(n>0?'+':'')+n).join('、')
  slots.get(item.slot).items.push({...item,impact})
 }
 return [...slots.values()]
}
export function defaultAdditions(s){
 const a=s.rules.systems?.actors
 if(!a)return
 const gearSlots={},equipment={}
 for(const [id,v] of Object.entries(actorRules.gearSlots))if(!a.gearSlots?.[id])gearSlots[id]=v
 for(const [id,v] of Object.entries(actorRules.equipment)){
  if(a.equipment?.[id]||Object.keys(v.modify||{}).some(k=>!a.attributes?.[k])||v.use&&!a.resources?.attention)continue
  equipment[id]=v
 }
 return Object.keys(gearSlots).length||Object.keys(equipment).length?{gearSlots,equipment}:null
}
export function changeLoadout(s,who,op,key){
 if(!roster.includes(who)||op==='use'&&who!=='player'||!['wear','remove','use'].includes(op)||typeof key!=='string')fail()
 s.actors[who]=changeGear(registry(s.rules),s.actors[who],minutesAt(s),op,key,changeActor)
}
export const priceOf=(s,n)=>quantity(n,{percent:s.rules.economy.price,min:1})
// Acquisition is atomic with costs. All sources grant through the same owner.
export function obtain(s,method,key){
 const a=registry(s.rules),item=a.equipment?.[key]
 if(!item||!Object.hasOwn(a.equipment,key))fail()
 const next=receiveGear(a,s.actors.player,key)
 if(method==='buy'&&item.price){
  const cost={coins:priceOf(s,item.price)}
  s.coins=settleBalances({coins:s.coins},{coins:Number.MAX_SAFE_INTEGER},changes({cost})).values.coins
 }else if(method==='craft'&&item.recipe){
  const limits=Object.fromEntries(Object.keys(goods).map(k=>[k,99]))
  s.life.inventory=settleBalances(s.life.inventory,limits,changes({cost:item.recipe})).values
 }else fail()
 s.actors.player=next
}

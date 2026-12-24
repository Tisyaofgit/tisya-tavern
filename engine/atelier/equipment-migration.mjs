import {appendActors,basics,createRoster,checkRoster,registry} from './actor-world.mjs'
import {receiveGear,changeGear} from '../equipment.mjs'

const fail=()=>{throw Object.assign(Error('旧装备与现有登记不符，原档未改动'),{code:'GEAR_MIGRATION'})}
export const needsGearReview=game=>!!game?.life&&Object.hasOwn(game.life,'gear')
// Only the explicit conversion dialog calls this module. No render, turn or
// prompt routes through it. All changes stay on a private copy until save.
export function equipmentReview(source){
 if(!needsGearReview(source)||source.equipmentBackup)fail()
 const s=structuredClone(source),{inventory,gear}=s.life
 if(!gear||!inventory||Object.keys(gear).sort().join()!=='armor,weapon')fail()
 const a=s.rules.systems?.actors
 if(a){
  checkRoster(s)
  const gearSlots=Object.fromEntries(Object.entries(basics.gearSlots).filter(([k])=>!a.gearSlots?.[k]))
  if(Object.keys(basics.equipment).some(k=>Object.hasOwn(a.equipment||{},k)))fail()
  const next=appendActors(s,{gearSlots,equipment:basics.equipment})
  s.rules.systems.actors=next.definitions;s.actors=next.actors
 }else{
  if(s.actors)fail()
  Object.assign(s,createRoster(s.rules))
 }
 const defs=registry(s.rules),items=[],backup={gear,stock:{},wear:{...s.actors.player.gear.wear}}
 for(const [old,key] of [['sword','harbor_sword'],['coat','harbor_coat']]){
  const {slot,title}=defs.equipment[key],n=inventory[old],worn=gear[slot]===old
  if(![0,1].includes(n)||gear[slot]!==''&&(!worn||!n))fail()
  const conflict=worn&&s.actors.player.gear.wear[slot]
  if(n)s.actors.player=receiveGear(defs,s.actors.player,key)
  items.push({key,title,n,worn,conflict:conflict?defs.equipment[conflict].title:''})
  backup.stock[old]=n
  delete inventory[old]
 }
 delete s.life.gear
 s.equipmentBackup=backup
 function apply(choices={}){
  const result=structuredClone(s)
  for(const item of items)if(item.worn){
   if(item.conflict){
    if(!['keep','replace'].includes(choices[item.key]))fail()
    if(choices[item.key]==='keep')continue
   }
   result.actors.player=changeGear(defs,result.actors.player,0,'wear',item.key)
  }
  checkRoster(result)
  return result
 }
 return {items,apply}
}

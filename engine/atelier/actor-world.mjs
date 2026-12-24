export const fixtures={light:['夜航灯架',15,'每班增收 6'],song:['留声机',0,'到访者研习 +2'],desk:['工作台',25,'供校准练习'],bell:['旧铜铃',30,'配长凳开借拍课'],bench:['双人凳',20,'配旧铜铃或茶炉'],lamp:['鲸油灯',30,'配工作台开拆簧课'],oven:['茶炉',25,'配长凳开夜宵摊'],books:['旧书柜',20,'独读也有进益']}
import {PERSONA_GROUPS} from '../persona.mjs'
import {readActor,registerActors,checkActor,expireActor} from '../actor-registry.mjs'
import {clockFacts} from '../trigger-plan.mjs'

// Stable resident seats are independent of display names and room positions.
export const residentId=i=>'resident_'+(i+1)
export const roster=['player',...Array.from({length:3},(_,i)=>residentId(i))]
export const actorOptions=sites=>({roles:roster,sites:sites&&Object.keys(sites),fixtures:Object.keys(fixtures),
 drives:PERSONA_GROUPS.desires.flatMap(k=>['light','shadow'].map(side=>k+'.'+side))})
export const actorRules={
 interval:240,
 gearSlots:{head:{title:'头部'},accessory:{title:'饰品'}},
 equipment:{
  lens:{title:'校表镜',desc:'镜架扣在耳后，能看清游丝的细小颤动。',slot:'head',start:1,modify:{finesse:2}},
  cap:{title:'领航帽',desc:'铜扣压低帽檐，稳住出手的架势。',slot:'head',start:1,modify:{poise:1}},
  charm:{title:'听潮坠',desc:'每日一次，恢复两点专注。',slot:'accessory',start:1,daily:1,use:{gain:{attention:2}}}
 },
 attributes:{
  finesse:{title:'巧手',desc:'能把游丝捏到多细。',start:2,max:12},
  poise:{title:'定势',desc:'对练时加到直击力量。',start:0,max:4,bonus:'power'}
 },
 resources:{attention:{title:'专注',desc:'每人自己的心力，歇一歇可以恢复。',start:4,max:6}},
 statuses:{
  steady:{title:'手稳',desc:'校过一轮钟，连呼吸都踩在拍上。',max:2,duration:120,modify:{poise:1}},
  rested:{title:'耳清',desc:'歇过片刻，听得出细小的错拍。',max:1,duration:90,modify:{finesse:1}}
 },
 skills:{
  tune:{title:'听针校表',desc:'跟着擒纵轮数拍，让下一击更稳。',start:1,max:10,practice:1,minutes:20,cooldown:30,
   when:{attribute:'finesse',min:2},use:{cost:{attention:2},add:{steady:1},train:{finesse:1}},
   auto:{site:'shop',fixture:'desk',drive:'求知.light',relief:55,text:'把坏表搁在耳旁，听出它每逢第七拍就要走神。'}},
  breathe:{title:'闭目听潮',desc:'数过三道浪再睁眼，恢复专注。',start:1,max:5,practice:1,minutes:15,cooldown:15,
   use:{gain:{attention:3},add:{rested:1}},
   auto:{site:'hall',when:{resource:'attention',max:1},priority:100,text:'靠着讲习室的窗沿闭了会儿眼，潮声里少了一只船。'}},
  chime:{title:'隔水辨钟',desc:'两座塔一起敲钟，先找出藏在中间的那一响。',start:1,max:10,practice:1,minutes:10,cooldown:60,
   when:{all:[{skill:'tune',min:2},{status:'steady',min:1}]},use:{cost:{attention:1},add:{steady:1}},
   auto:{site:'shop',fixture:'desk',drive:'求胜.light',text:'在两岸对敲的钟声里，准确地挑出了慢半拍的那一座。'}}
 },
 profiles:{resident_1:{attributes:{finesse:4},tags:{'craft.watch':3}},resident_2:{resources:{attention:5}},resident_3:{attributes:{finesse:1}}}
}
export const minutesAt=s=>s.life.days*1440+s.flow.minute
export function createRoster(rules){
 const a=rules.systems?.actors
 return a?{actors:registerActors(a,roster,{...actorOptions(rules.sites),slots:rules.systems.slots})}:{}
}
export function checkRoster(s){
 const a=s.rules.systems?.actors
 if(!a&&!s.actors)return
 if(!a||!s.actors||Object.keys(s.actors).length!==roster.length||
   s.town.people.length!==roster.length-1)throw Object.assign(Error('角色分配缺失'),{code:'ACTOR_DATA'})
 for(const k of roster)checkActor(a,s.actors[k])
}
export function tidyActors(s){
 if(s.actors)for(const v of Object.values(s.actors))expireActor(v,minutesAt(s))
}
export function actorFacts(s,id,now=minutesAt(s),profile={}){
 const a=s.rules.systems.actors,p=a.profiles?.[id]||{}
 return {...readActor(a,s.actors[id],now),clock:clockFacts(now,s.battle?.round),
  tag:{...p.tags,...profile.tags},pole:{...p.poles,...profile.poles}}
}
export function playerBonus(s){
 return s.rules.systems?.actors?readActor(s.rules.systems.actors,s.actors.player,minutesAt(s)).bonus:{power:0,hp:0,speed:0}
}
export function enableRoster(s){
 if(!s.flow||s.actors||s.rules.systems.actors)throw Object.assign(Error('当前世界不适用或已登记'),{code:'ACTOR_RULE'})
 s.rules.systems.actors=structuredClone(actorRules)
 Object.assign(s,createRoster(s.rules))
}

// An in-progress game may append definitions. Existing skill IDs, balances,
// deadlines and per-character overrides cannot be reset by importing a patch.
export function appendActors(s,patch){
 const prev=s.rules.systems?.actors
 const reject=()=>{throw Object.assign(Error('限新增能力和装备定义，不能覆盖原有编号'),{code:'ACTOR_RULE'})}
 if(!prev||!patch||typeof patch!=='object'||Array.isArray(patch))reject()
 const a={...prev}
 let count=0
 for(const [group,items] of Object.entries(patch)){
  if(!['attributes','resources','statuses','skills','gearSlots','equipment'].includes(group)||!items||typeof items!=='object'||Array.isArray(items))reject()
  for(const id of Object.keys(items)){
   if(Object.hasOwn(prev[group]||{},id))reject()
   count++
  }
  a[group]={...prev[group],...structuredClone(items)}
 }
 if(!count)reject()
 const initial=registerActors(a,roster,{...actorOptions(s.rules.sites),slots:s.rules.systems.slots})
 checkRoster(s)
 const actors={}
 for(const k of roster){
  const v=actors[k]={...s.actors[k]}
  if(initial[k].gear){
   const old=v.gear||initial[k].gear
   v.gear={...old,stock:{...initial[k].gear.stock,...old.stock}}
  }
  for(const group of ['attributes','resources','skills'])v[group]={...initial[k][group],...v[group]}
 }
 return {definitions:a,actors}
}

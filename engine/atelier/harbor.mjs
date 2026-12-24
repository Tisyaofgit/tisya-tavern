import {restoreOrder,flowContext,startFlow,settleFlow,validateSystems,inspectAction} from '../world-mechanics.mjs'
import {checkPlan} from '../trigger-plan.mjs'
import {actorOptions,actorRules,checkRoster,createRoster} from './actor-world.mjs'
import {baseAttributes,attributes} from './traveler.mjs'

const labels={benches:'有工作台的修理铺',level:'等级',power:'力量',hp:'生命上限',rep:'声望',xp:'经验',bond:'情谊',rank:'街区等级',shifts:'班次',days:'经过天数',won:'赢过对练',found:'查到线索',beat:'借拍',break:'拆簧',food:'饱腹',mood:'心情'}
const flagNames={working:'修理铺已接班',slip:'拾到半张票',bell:'还原铃声',promise:'收到留座请求'}
export const hooks={round:'对练回合结束',shift:'开班',build:'建造',up:'扩建',put:'添置',learn:'上课',order:'交付',duel:'入场对练',resolve:'结算检定',rest:'休息',craft:'锻造',buy:'购物',use:'使用或穿脱',walk:'移动',paint:'整地',relocate:'搬迁',demolish:'拆除',transfer:'移动家具',unfit:'撤下家具',claim:'领取成就',law:'颁布法令',win:'赢得对练',lose:'对练落败',success:'检定成功',failure:'检定失败'}
const after=['round','win','lose','success','failure']
const capacity={money:Number.MAX_SAFE_INTEGER,energy:100,bread:99,ore:99}
const slot=(group,title,start,max)=>({group,title,start,max})
export const harborRules={
 actors:actorRules,time:true,agency:true,combat:{heroSpeed:10,foeSpeed:9,exposedTurns:2,priority:{guard:3,beat:2}},
 slots:{
  water:slot('life','淡水',5,12),food:slot('life','口粮',3,10),money:{group:'life',title:'货币',bind:'money'},
  snack:slot('life','糖果',1,8),toy:slot('life','木玩具',0,8),
  wood:slot('business','木材',8,50),stone:slot('business','石料',6,50),
  stamina:slot('personal','体力',16,16),energy:{group:'personal',title:'精力',bind:'energy'},sanity:slot('personal','理智',90,100)
 },
 actions:{
  timber:{title:'修理铺 · 委托三批木料',when:{all:[{flag:'working',is:false},{stat:'benches',min:1}]},
   cost:{money:4},minutes:10,flags:{working:true,dry:false},text:'工匠领了订钱。每批要用一份淡水冷却锯片，缺水会等两刻钟。'},
  stopwork:{title:'修理铺 · 叫停本班',when:{flag:'working'},flags:{working:false,dry:false},text:'余下工单撤销，已做好的木料留下。'},
  shore:{title:'退潮拾荒',cost:{water:1,stamina:2},minutes:45,gain:{wood:2,stone:1},pool:'tide'},
  well:{title:'去井边打水',minutes:20,gain:{water:4}},
  picnic:{title:'分一份口粮',cost:{food:1},minutes:30,gain:{stamina:6,energy:10}},
  market:{title:'赶早市',cost:{money:6},minutes:30,gain:{food:2,snack:1}},
  carve:{title:'削一只木鲸',cost:{wood:2,stamina:1},minutes:40,gain:{toy:1},tags:{'craft.carving':1}},
  ask:{title:'向守桥人打听',cost:{snack:1},minutes:15,when:{all:[{flag:'slip'},{flag:'bell',is:false}]},pool:'rumor'},
  listen:{title:'替旧船铃配音',when:{all:[{flag:'slip'},{any:[{tag:'identity.mechanic',min:1},{pole:'直觉',min:65},{tag:'craft.carving',min:2},{stat:'level',min:2}]}]},
   once:true,cost:{toy:1,stone:1},minutes:60,flags:{bell:true},text:'木鲸的尾巴刚好塞进铃舌缺口。摇两下，桥下有人回了第三声。'},
  reserve:{title:'给夜班留一个座',when:{flag:'promise'},cost:{wood:3,stamina:2},minutes:90,once:true,
   text:'你把短凳钉在船尾。最后一个上船的女人站了好久，才敢把工牌翻过来。',gain:{money:24},tags:{'harbor.ferryman':2}},
  shift:{title:'开班',minutes:1440,drain:{energy:10}},rest:{title:'休息',minutes:1440,gain:{energy:50,stamina:16,sanity:10}},
  build:{title:'建造',cost:{wood:2,stone:1},minutes:90},up:{title:'扩建',cost:{wood:3,stone:2},minutes:120},
  craft:{title:'锻造',cost:{stamina:1},minutes:40},duel:{title:'入场对练',cost:{stamina:2},minutes:15},
  learn:{title:'上课',minutes:30},order:{title:'交付',minutes:20}
 },
 pools:{
  tide:{title:'潮线遗物',chance:100,method:'bag',entries:[
   {weight:3,text:'漂来的半张票，背面写着「铃响三声，等我」。',flags:{slip:true}},
   {weight:2,text:'一小包没沾水的糖。',gain:{snack:2}},
   {weight:1,text:'装船的木箱还完好，里头有两份干粮。',gain:{wood:1,food:2}}]},
  rumor:{title:'桥头消息',chance:90,method:'weighted',entries:[
   {weight:3,text:'「最后那声，是收工的人敲的。」守桥人还送你一只木鲸。',gain:{toy:1}},
   {weight:1,text:'他认出了票背上的字，把旧船铃的刻法教给你。',tags:{'craft.carving':2}}]},
  gifts:{title:'回礼',chance:100,method:'independent',entries:[
   {chance:60,text:'有人把一壶水放在凳底。',gain:{water:2}},
   {chance:35,text:'凳背多了一行小字，「明天还坐这里」。',gain:{sanity:8}}]}
 },
 triggers:{
  season:{title:'旧船板晾干',on:['timber'],delay:60,cancelOn:['stopwork'],flags:{dry:true}},
  saw:{title:'交付一批木料',on:['after:season'],delay:15,every:45,count:3,retry:30,retries:1,priority:10,
   when:{all:[{flag:'dry'},{stat:'benches',min:1}]},cost:{water:1},gain:{wood:3},cancelOn:['stopwork']},
  offduty:{title:'修理铺收工',on:['timber'],delay:255,cancelOn:['stopwork'],flags:{working:false,dry:false}},
  hand:{title:'手艺渐熟',on:['carve'],when:{slot:'toy',min:2},once:true,tags:{'craft.carving':2},text:'你能从一块木头的回音里听出裂痕了。'},
  berth:{title:'桥下的第三声',on:['listen'],once:true,when:{flag:'bell'},flags:{promise:true},text:'那边问，最后一班能不能多留一个座？'},
  thanks:{title:'凳底的回礼',on:['reserve'],once:true,pool:'gifts'}
 }
}
export function validateHarbor(cfg,sites){
 validateSystems(cfg,{actorOptions:actorOptions(sites),bindings:Object.keys(capacity),stats:Object.keys(labels),hooks:Object.keys(hooks)})
 if([...after,'wait'].some(k=>Object.hasOwn(cfg.actions,k)))throw Error('结果事件只可注册在 triggers')
 return cfg
}
export function checkFlow(s){
 const c=s.rules.systems,f=s.flow
 checkRoster(s)
 if(s.town&&Object.hasOwn(s.town,'free')&&typeof s.town.free!=='boolean')throw Object.assign(Error('空闲活动开关不符'),{code:'ACTOR_DATA'})
 if(!c&&!f)return
 if(!c||!f||typeof f.time!=='boolean'||!Number.isInteger(f.minute)||f.minute<0||f.minute>=1440||
  !Number.isSafeInteger(f.draws)||f.draws<0||!Array.isArray(f.log)||f.log.length>20||!f.rng||!f.slots||!f.flags||!f.bags||!f.tags||!f.done)
  throw Object.assign(Error('行动进度缺失，未重建余额或抽取顺序'),{code:'FLOW_DATA'})
 restoreOrder(c,f)
 checkPlan(c,f.plan,s.life.days*1440+f.minute)
 contextFor(s)
}
export function register(s,cfg,rng){
 s.rules.systems=structuredClone(validateHarbor(cfg))
 s.flow=startFlow(cfg,rng)
 Object.assign(s,createRoster(s.rules,s.actors))
}
function facts(s,{tags={},poles={},round=s.battle?.round}={}){
 const p=s.life,{rank,power,hp}=(s.rules.systems.actors?baseAttributes:attributes)(s),bindings={}
 for(const [k,max] of Object.entries(capacity))bindings[k]={value:k==='money'?s.coins:k==='energy'?p.energy:p.inventory[k],max,
  title:k==='money'?s.rules.economy.currency:({energy:'精力',bread:'热面包',ore:'潮铁'})[k]}
 const personal=s.rules.systems?.actors?.profiles?.player
 return {tags:{...personal?.tags,...tags},poles:{...personal?.poles,...poles},actor:s.actors?.player,bindings,round,labels:{...labels,...hooks,...flagNames},stats:{benches:s.rooms.filter(t=>t?.type==='shop'&&t.items.includes('desk')).length,level:rank,power,hp,rep:p.rep,xp:p.xp,rank:s.town.rank,days:p.days,shifts:s.shifts,bond:s.bond,won:+s.won,found:+s.found,food:p.food,mood:p.mood,...s.skills}}
}
export const contextFor=(s,profile)=>flowContext(s.rules.systems,s.flow,facts(s,profile))
export function hookFor(action,id){
 if(action==='gear')return 'use'
 if(action==='life'&&String(id).startsWith('purchase:'))return 'buy'
 if(action==='life')return ['craft','rest','buy','use'].includes(String(id).split(':')[0])?id.split(':')[0]:null
 return !after.includes(action)&&Object.hasOwn(hooks,action)?action:null
}
export function gate(s,key,profile){
 const cfg=s.rules.systems
 if(!cfg||!key||!Object.hasOwn(cfg.actions,key))return
 const reason=inspectAction(key,cfg.actions[key],contextFor(s,profile))
 if(reason)throw Object.assign(Error(reason),{code:'FLOW_LOCKED'})
}
export function execute(s,key,profile,manual=false,prior=null){
 let cfg=s.rules.systems
 if(key==='wait'&&!manual){
  const next=s.flow?.plan?.jobs?.[0]
  if(!next||!s.flow.time)throw Object.assign(Error('没有可以推进的排程'),{code:'FLOW_LOCKED'})
  const minutes=next.at-s.life.days*1440-s.flow.minute
  cfg={...cfg,actions:{...cfg.actions,wait:{title:'等到下一项',minutes}}}
 }
 if(manual&&(!cfg||!Object.hasOwn(cfg.actions,key)||Object.hasOwn(hooks,key)))throw Error('未注册的自由行动')
 if(!key||!cfg||!key.startsWith('skill:')&&!Object.hasOwn(cfg.actions,key)&&!Object.values(cfg.triggers).some(t=>t.on.includes(key)))return
 const out=settleFlow(cfg,s.flow,key,facts(s,profile),prior?facts(prior,profile):undefined)
 if(prior){
  // Include the host operation (e.g. building price) in the same receipt.
  const before=contextFor(prior).slot
  for(const [k,v] of Object.entries(cfg.slots))if(v.bind){
   const delta=out.bindings[v.bind]-before[k]
   if(delta)out.record.delta[k]=delta
   else delete out.record.delta[k]
  }
 }
 s.flow=out.flow
 if(s.actors)s.actors.player=out.actor
 s.life.days+=out.days
 for(const [k,n] of Object.entries(out.bindings)){
  if(k==='money')s.coins=n
  else if(k==='energy')s.life.energy=n
  else s.life.inventory[k]=n
 }
 const msg=[manual?out.record.title:'',...out.record.notes].filter(Boolean).join('。')
 if(msg){
  s.last=manual?msg:s.last+' '+msg
  s.notes.push(msg)
 }
 return out.record
}

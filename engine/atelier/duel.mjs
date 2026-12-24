import {playerBonus} from './actor-world.mjs'
import {phase,precedence} from '../timeline.mjs'
import {runRound} from '../turn-order.mjs'
import {changes,settleBalances} from '../settlement.mjs'
import {attributes} from './traveler.mjs'

const cycle=['sweep','shield','wind','heavy']
const intent=['抬肩 · 将横扫','收臂 · 将架盾','背簧发紧 · 正蓄力','红灯 · 重击将至']
const names=['横扫','架盾','蓄力','重击']
const cost={hit:1,guard:0,beat:2,break:1,rest:0,leave:0}
const priority={guard:3,beat:2}
function order(s,move,i){
 const cfg=s.rules.systems?.combat
 const rank=k=>cfg?.priority?.[k]??priority[k]??0
 return [{key:'hero',order:0,speed:(cfg?.heroSpeed??10)+playerBonus(s).speed,priority:rank(move)},
  {key:'foe',order:1,speed:cfg?.foeSpeed??9,priority:rank(cycle[i])}]
}
export function forecast(s){
 const i=(s.battle.round-1)%4
 const first=precedence(...order(s,'hit',i))>0
 return intent[i]+(first?' · 对手快于直击':'')
}
export function duelTurn(s,id,need,log){
 const b=s.battle,i=(b.round-1)%4,atk=[4,0,0,9][i]
 need(Object.hasOwn(cost,id),'没有该技能');need(b.stam>=cost[id],'体力不足')
 if(id==='guard')need(!b.guard,'不能连续格挡')
 if(id==='beat'||id==='break')need(s.skills[id]>0,'还没学会')
 if(id==='leave'){b.status='left';log(s,'退出了对练。没有领取奖励。');return}
 const limits={hp:b.hp,enemy:b.enemy,stam:5}
 let values={hp:b.hp,enemy:b.enemy,stam:b.stam}
 const post=e=>{values=settleBalances(values,limits,changes(e)).values}
 let strike=0,hurt=0,guarded=false,broken=false
 const moves=order(s,id,i)
 const {played}=runRound(b.round,[...moves,{key:'expiry',phase:phase.finish}],{
  ready:m=>m.key==='expiry'||(values.hp>0&&values.enemy>0),
  resolve(m,actions){
   if(m.key==='hero'){
    post({cost:{stam:cost[id]}})
    if(id==='rest'||id==='guard')post({gain:{stam:id==='rest'?3:1}})
    guarded=id==='guard'||id==='beat'
    strike=id==='hit'?attributes(s).power:id==='beat'&&atk?atk+s.skills.beat:id==='break'?1+s.skills.break:0
    if(strike&&b.soft)strike+=2
    if(i===1&&id!=='break'&&!b.soft)strike=Math.max(0,strike-4)
    post({drain:{enemy:strike}})
    broken=id==='break'
    if(!values.enemy)actions.interrupt('foe')
   }else if(m.key==='foe'){
    hurt=guarded?0:atk
    post({drain:{hp:hurt}})
    if(!values.hp)actions.interrupt('hero')
   }else{
    b.soft=broken?(s.rules.systems?.combat?.exposedTurns??2):Math.max(0,b.soft-1)
    b.guard=guarded&&id==='guard'
   }
  }
 })
 Object.assign(b,values)
 b.last=(played[0]==='foe'?'对手先动 · ':'')+names[i]+' · 木偶 −'+strike+'，你 −'+hurt+'。'+(id==='beat'&&!atk?'这一拍等空了。':'')
 if(!b.enemy){b.status='won';s.won=true;s.coins+=36;log(s,'守门偶认输了，得到 36 '+s.rules.economy.currency+'。它朝空座位行了第二次礼。')}
 else if(!b.hp){b.status='lost';log(s,'木偶扶住你。下次红灯亮时，先别急着出手。')}
 else b.round++
}

import test from 'node:test'
import a from 'node:assert/strict'
import {Timeline,phase,precedence} from '../engine/timeline.mjs'
import {selectCandidates,validateCondition,decide,affinity} from '../engine/condition-engine.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {initializeState} from '../engine/materials.mjs'
import catalog from '../engine/catalog.json' with {type:'json'}

test('queue order is stable after replacement, cancellation, insertions and a live interrupt',()=>{
 const q=new Timeline(0),model=new Map()
 for(let i=0;i<2000;i++){
  const x={key:'id'+(i*119%353),at:i*31%19,priority:i%7,phase:i%4,speed:i%9}
  q.schedule(x);model.set(x.key,x)
  if(i%5===0){const key='id'+(17*i%353);q.cancel(key);model.delete(key)}
 }
 const actual=[]
 q.run(100,item=>actual.push(item))
 a.deepEqual(actual,[...model.values()].sort(precedence))
 q.schedule({at:100,key:'late',phase:phase.act})
 q.schedule({at:100,key:'early',phase:phase.expire})
 q.run(100,x=>{a.equal(x.key,'early');q.cancel('late')})
 a.throws(()=>q.schedule({at:50,key:'past'}),{code:'TIME_EVENT'})
 const loop=new Timeline(0,{limit:8})
 loop.schedule({at:0,key:'loop'})
 a.throws(()=>loop.run(0,x=>loop.schedule(x)),{code:'TIME_LIMIT'})
})
test('public affinities have magnitude, unknown negation stays unknown, permission and hard gates precede ranking',()=>{
 const ctx={tag:{'town.study':1},pole:{共生:90},slot:{food:0}}
 a.equal(affinity({'tag.town.study':4},ctx),25)
 a.equal(decide({not:{stat:'hidden',min:1}},ctx).value,null)
 a.equal(decide({similar:{'pole.共生':100},min:90},ctx).value,true)
 a.throws(()=>validateCondition({similar:{'pole.private':80},min:30}),{code:'FLOW_RULE'})
 const chosen=selectCandidates([
  {key:'hidden',priority:999},{key:'broke',priority:50,when:{slot:'food',min:1}},
  {key:'tag',prefer:{'tag.town.study':4}},{key:'pole',prefer:{'pole.共生':100}}
 ].map(x=>({...x,group:'a'})),ctx,i=>i.key!=='hidden')
 a.deepEqual(chosen.map(x=>x.key),['pole'])
})
function world(){
 const e=new Runtime(initializeState(catalog,{branch_ref:'branch'}))
 e.data.runtime.calendar={mode:'SEASON_FIXED',day_hours:10,hour_minutes:6}
 const add=(t,id,v)=>e.newRecord(t,v,id)
 const schedule=(id,next_at,interval_minutes,priority=0)=>add('X_SCHEDULES',id,{name:id,action_ref:'TEST',arguments:{id},next_at,...(interval_minutes?{interval_minutes}:{}),priority,enabled:true})
 const trace=[]
 add('X_RESOURCE_CYCLES','wood',{quantity:0,regeneration:1,capacity:40,enabled:true,next_at:3,interval_minutes:3})
 e.operators.TEST=({id})=>{trace.push([id,e.clock().ordinal(),e.get('X_RESOURCE_CYCLES#wood.quantity')]);return id}
 return {e,trace,add,schedule}
}
test('interleaved periodic jobs observe the real calendar and same-minute income, replay has no second spend',()=>{
 const run=minutes=>{
  const {e,trace,schedule}=world()
  schedule('a',3,6);schedule('b',5,5);schedule('z',15,null,2)
  for(const [i,d] of minutes.entries()){
   const step=()=>e.transaction('advance'+i,{d},()=>e.tick(d))
   a.equal(step().status,'COMMITTED')
   a.equal(step().status,'REPLAY')
  }
  return trace
 }
 const actual=run([18])
 a.deepEqual(actual,[['a',3,1],['b',5,1],['a',9,3],['b',10,3],['z',15,5],['a',15,5],['b',15,5]])
 a.deepEqual(run([2,5,3,8]),actual)
})
test('scheduled handlers can add, suppress and extend time without recursively advancing the clock',()=>{
 const {e,trace,schedule}=world()
 schedule('a',2);schedule('b',3)
 const base=e.operators.TEST
 e.operators.TEST=ctx=>{
  if(ctx.id==='a'){
   e.set('X_SCHEDULES#b.enabled',false);schedule('c',6);e.tick(4)
  }
  return base(ctx)
 }
 a.equal(e.tick(3).elapsed_minutes,7)
 a.deepEqual(trace,[['a',2,0],['c',6,2]])
})
test('bad periodic data rolls back the entire clock window',()=>{
 const {e,schedule}=world()
 schedule('bad',5,-1)
 const out=e.transaction('bad',{},()=>e.tick(10))
 a.equal(out.error.code,'SCHEDULE_INTERVAL')
 a.equal(e.clock().ordinal(),0)
 a.equal(e.get('X_RESOURCE_CYCLES#wood.quantity'),0)
})

import {catalogRules,validate} from '../engine/atelier/rules.mjs'
import {advance,open,defaults} from '../engine/atelier/game.mjs'
import {checkFlow} from '../engine/atelier/harbor.mjs'
const build=change=>{
 const rules=structuredClone(catalogRules)
 change?.(rules.systems)
 return open(defaults,{name:'小舟'},1,null,{flow:{}},rules)
}
const act=(s,id,profile)=>advance(s,'event',id,s.rev,profile)
test('the mill reserves an order, runs beside the player, retries once, stops or closes and survives reload',()=>{
 const s=act(build(),'timber')
 a.equal(s.coins,106)
 a.throws(()=>act(s,'timber'),{code:'FLOW_LOCKED'})
 const paused=act(advance(s,'clock',false),'well')
 a.equal(paused.flow.minute,10)
 a.throws(()=>advance(paused,'wait'),{code:'FLOW_LOCKED'})
 const first=advance(s,'wait')
 a.equal(first.flow.minute,70);a.equal(first.flow.flags.dry,true)
 const reload=JSON.parse(JSON.stringify(first))
 checkFlow(reload)
 const second=advance(reload,'wait')
 a.equal(second.flow.slots.wood,11);a.equal(second.flow.slots.water,4)
 const cancelled=act(second,'stopwork')
 a.equal(cancelled.flow.plan,undefined)
 a.equal(cancelled.flow.log[0].timing.cancelled,2)
 const poor=structuredClone(first);poor.flow.slots.water=0
 const retry=advance(poor,'wait')
 a.equal(retry.flow.log[0].timing.retried,1)
 a.equal(retry.flow.plan.jobs[0].at,115)
 a.equal(advance(act(retry,'well'),'wait').flow.slots.wood,11)
 const fast=advance(s,'life','rest')
 a.equal(fast.flow.slots.wood,17);a.equal(fast.flow.slots.water,2)
 a.equal(fast.flow.flags.working,false)
 a.equal(fast.flow.plan,undefined)
 const corrupt=structuredClone(s)
 corrupt.flow.plan.jobs[0].at=-1
 a.throws(()=>checkFlow(corrupt),{code:'FLOW_DATA'})
})
test('resource contention, deadlines and mutually exclusive tag choices use live gates and deterministic ranks',()=>{
 const start=build(c=>{
  c.actions.dispatch={title:'分派'}
  c.triggers.free={title:'低优先',on:['dispatch'],delay:10,cost:{water:4},gain:{stone:3}}
  c.triggers.must={title:'先做',on:['dispatch'],priority:5,delay:10,cost:{water:4},flags:{ready:true}}
  c.triggers.a={title:'甲',group:'h',on:['after:must'],prefer:{'tag.craft.carving':4},gain:{toy:1}}
  c.triggers.b={title:'乙',group:'h',on:['after:must'],prefer:{'pole.共生':100},when:{clock:'minute',min:10},gain:{wood:1}}
  c.triggers.reward={title:'按日',cooldown:1440,on:['dispatch'],gain:{snack:1}}
 })
 const a1=act(start,'dispatch'),s=advance(a1,'wait',null,a1.rev,{poles:{共生:90}})
 a.equal(s.flow.slots.water,1);a.equal(s.flow.slots.stone,6)
 a.equal(s.flow.slots.wood,9);a.equal(s.flow.slots.toy,0)
 a.equal(act(s,'dispatch').flow.slots.snack,2)
 const repeat=act(advance(s,'life','rest'),'dispatch')
 a.equal(repeat.flow.slots.snack,3)
 a.throws(()=>build(c=>c.triggers.loop={title:'循环',on:['after:loop']}),{code:'FLOW_RULE'})
 a.throws(()=>build(c=>c.triggers.hand.count=12),{code:'FLOW_RULE'})
 a.throws(()=>build(c=>c.triggers.hand.delay=-1),{code:'FLOW_RULE'})
})

import {runRound} from '../engine/turn-order.mjs'
import {settleBalances,transferBalances} from '../engine/settlement.mjs'
import {materialSlots} from '../engine/material-slots.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

test('moves use priority then speed, a reaction interrupts the next move and end effects still run',()=>{
 const skipped=[],moves=[{key:'cast',speed:18},{key:'block',priority:1,speed:3},{key:'end',phase:phase.finish}]
 const trace=runRound(4,moves,{resolve:(m,q)=>{
  if(m.key==='block')q.react({key:'counter'})
  if(m.key==='counter')q.interrupt('cast')
  skipped.push(m.key)
 }})
 a.deepEqual(trace.played,['block','counter','end'])
 a.deepEqual(trace.skipped,['cast'])
 a.deepEqual(skipped,trace.played)
})
test('an earlier knockout cancels the attack and stamina cost; guard wins by priority and expiry follows the last round',()=>{
 const base=build(c=>{
  c.combat.foeSpeed=50
  c.triggers.first={on:['round'],title:'首回合',when:{clock:'round',max:1},gain:{snack:1}}
 })
 base.skills.break=1
 const s=advance(base,'duel')
 s.battle.hp=1;s.battle.enemy=1
 const lose=advance(s,'move','hit')
 a.equal(lose.battle.status,'lost');a.equal(lose.battle.enemy,1);a.equal(lose.battle.stam,4)
 const guard=advance(s,'move','guard')
 a.equal(guard.battle.hp,1);a.equal(guard.flow.slots.snack,2)
 const win=advance(guard,'move','hit')
 a.equal(win.flow.slots.snack,2)
 a.equal(win.battle.round,3)
 a.equal(advance(win,'move','hit').battle.status,'won')
 const start=advance(base,'duel')
 const broken=advance(start,'move','break')
 a.equal(broken.battle.soft,2)
 const next=advance(broken,'move','guard')
 a.equal(next.battle.soft,1)
 a.equal(advance(next,'move','rest').battle.soft,0)
})
test('integer settlement is atomic across accounts with bounded loss and no transfer to a full inventory',()=>{
 const a1={values:{wood:5},limits:{wood:9}},b={values:{wood:1},limits:{wood:3}},parties={a:a1,b}
 const leg={from:'a',to:'b',key:'wood',value:2}
 a.deepEqual(transferBalances(parties,[leg]),{a:{wood:3},b:{wood:3}})
 a.throws(()=>transferBalances(parties,[leg,leg]),{code:'BALANCE_CAPACITY'})
 a.throws(()=>transferBalances(parties,[{...leg,value:7}]),{code:'BALANCE_SHORT'})
 a.deepEqual(a1.values,{wood:5})
 const out=settleBalances(a1.values,a1.limits,[{key:'wood',kind:'drain',value:7},{key:'wood',kind:'gain',value:11}])
 a.deepEqual(out.shortfall,{wood:2});a.deepEqual(out.overflow,{wood:2});a.equal(out.delta.wood,4)
 a.throws(()=>settleBalances(a1.values,a1.limits,[{key:'wood',kind:'gain',value:Infinity}]),{code:'BALANCE_VALUE'})
})
test('all material sources are scoped before ranking, lazy reading and identity deduplication',()=>{
 const skip=()=>{throw Error('disallowed read')}
 const rows=[
  {slot:'scene',group:'area',read:skip,priority:999,key:'denied'},
  {slot:'scene',group:'area',when:{not:{stat:'private',min:1}},read:skip},
  {slot:'scene',group:'area',prefer:{'tag.town.study':3},read:()=>['first','first']},
  {slot:'scene',group:'area',read:skip},
  {slot:'scene',read:()=>['second']},
  {slot:'scene',read:skip},
  {slot:'phone',read:()=>['first']}
 ]
 const result=materialSlots(rows,{authorize:r=>r.key!=='denied',facts:{tag:{'town.study':3}},limits:{scene:2}})
 a.deepEqual(result.get('scene'),['first','second'])
 a.deepEqual(result.get('phone'),['first'])
 a.throws(()=>materialSlots(rows,{}),{code:'SLOT_AUTHORITY'})
})
test('scheduler diagnostic output contains counts and fixed codes only',()=>{
 const flow={stage:'available',code:'TIME_LIMIT',jobs:4,fired:1,retried:'SECRET',cooldowns:0,payload:'SECRET'}
 const report=safeRuntimeInspection({workshop:{stage:'available',flow}})
 a.deepEqual(report.timeline,{stage:'available',code:'TIME_LIMIT',pending:4,fired:1,retried:0,cooldowns:0})
 a.ok(!JSON.stringify(report).includes('SECRET'))
})

test('a timed effect ticks before the action, expires once and can cancel a later command',()=>{
 const {e,schedule,add}=world()
 add('X_EFFECT_TYPES','dress',{name:'补给',duration_minutes:9,interval_minutes:3,priority:1,
  on_tick:[{op:'ADD',target:'X_RESOURCE_CYCLES#wood.quantity',value:1}],
  on_expire:[{op:'SET',target:'X_SCHEDULES#later.enabled',value:false}]})
 add('X_EFFECT_INSTANCES','first',{effect_ref:'dress',status:'active',started_at:0,expires_at:9,next_tick_at:3,stacks:1})
 schedule('during',3);schedule('later',9)
 const out=e.transaction('window',{},()=>e.tick(10))
 a.equal(out.status,'COMMITTED',JSON.stringify(out.error))
 a.deepEqual(out.result.scheduled_actions,['during'])
 a.deepEqual(out.result.expired_effect_instances,['first'])
 a.equal(e.get('X_RESOURCE_CYCLES#wood.quantity'),5)
 a.equal(e.rows('X_EFFECT_INSTANCES').first.values.status,'expired')
 a.deepEqual(e.tick(1).expired_effect_instances,[])
})
test('another branch cannot advance a schedule or claim its recurring resources',()=>{
 const {e,trace,schedule}=world()
 schedule('a',1,5)
 e.data.runtime.scope.branch_ref='elsewhere'
 e.tick(12)
 a.deepEqual(trace,[])
 a.equal(e.rows('X_RESOURCE_CYCLES').wood.values.quantity,0)
})
test('finite activation limits, priority and same-round followers survive repeated clock advances',()=>{
 const start=build(c=>{
  c.triggers.close={on:['well'],once:true,delay:90,priority:9,title:'关闸',flags:{blocked:true}}
  c.triggers.open={on:['well'],once:true,delay:90,priority:2,title:'装船',when:{not:{flag:'blocked'}},gain:{wood:1}}
 })
 const twice=act(act(start,'well'),'well')
 a.equal(twice.flow.plan.jobs.length,2)
 const s=advance(twice,'wait')
 a.equal(s.flow.slots.wood,8);a.equal(s.flow.flags.blocked,true)
 a.equal(s.flow.log[0].timing.skipped,1)
 a.equal(s.flow.plan,undefined)
})

test('direct failed dispatch restores the clock, balances and scheduled row',()=>{
 const {e,schedule}=world()
 schedule('bad',4)
 e.operators.TEST=()=>{throw Object.assign(Error('test'),{code:'JOB_REJECTED'})}
 a.throws(()=>e.tick(7),{code:'JOB_REJECTED'})
 a.equal(e.clock().ordinal(),0)
 a.equal(e.get('X_RESOURCE_CYCLES#wood.quantity'),0)
 a.equal(e.rows('X_SCHEDULES').bad.values.enabled,true)
})
test('pending work cannot borrow shift earnings or finished shift stats',()=>{
 const s=act(build(c=>{
  c.actions.probe={title:'排程'}
  c.triggers.early={title:'提前领',on:['probe'],delay:15,when:{any:[{slot:'money',min:111},{stat:'shifts',min:1}]},gain:{toy:1}}
  c.triggers.done={title:'按时领',on:['shift'],when:{all:[{slot:'money',min:111},{stat:'shifts',min:1}]},gain:{toy:1}}
 }), 'probe')
 const end=advance(s,'shift')
 a.ok(end.coins>110)
 a.equal(end.flow.slots.toy,1)
 a.ok(end.flow.log[0].notes.includes('按时领'))
})
test('a higher priority tag change re-ranks competing jobs already pending',()=>{
 const s=act(build(c=>{
  c.actions.probe={title:'排程'}
  c.triggers.learned={title:'学会',on:['probe'],priority:2,tags:{'craft.carving':4}}
  c.triggers.old={title:'旧手艺',on:['probe'],group:'craft',gain:{toy:1}}
  c.triggers.better={title:'新手艺',on:['probe'],group:'craft',prefer:{'tag.craft.carving':4},gain:{toy:2}}
 }), 'probe')
 a.equal(s.flow.slots.toy,2)
})

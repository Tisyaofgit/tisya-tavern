import test from 'node:test'
import a from 'node:assert/strict'
import {parse} from 'yaml'
import {registerActors,changeActor,checkActor,readActor,beginSkill,finishSkill} from '../engine/actor-registry.mjs'
import {actorRules,actorOptions,actorFacts,appendActors} from '../engine/atelier/actor-world.mjs'
import {patchExample,actorPanel} from '../engine/atelier/actor-panel.js'
import {validate,catalogRules} from '../engine/atelier/rules.mjs'
import {advance,open,defaults} from '../engine/atelier/game.mjs'
import {attributes} from '../engine/atelier/traveler.mjs'
import {checkFlow,contextFor} from '../engine/atelier/harbor.mjs'
import {resumeWorkshop,planWorkshop} from '../engine/workshop-store.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
import {publicLife} from '../engine/workshop-material.mjs'
const cp=structuredClone
function game(edit){
 const r=cp(catalogRules)
 edit?.(r.systems)
 return open(defaults,{name:'新来的人'},1,null,{flow:{}},r)
}
const use=(s,k='tune')=>advance(s,'ability',k)
const go=(s,k='well')=>advance(s,'event',k)
const desire=(s,i=5)=>advance(s,'drive',[[0,i,0,99]])
const shift=s=>advance(s,'shift')
test('a portable custom registry has isolated accounts, caps, negative modifiers, permanent and temporary stacks',()=>{
 const defs={attributes:{speed:{title:'速度',start:4,max:5}},resources:{food:{title:'口粮',start:2,max:3}},
  statuses:{wet:{title:'湿透',max:2,duration:2,modify:{speed:-2}},warm:{title:'暖炉',max:1,duration:0,modify:{speed:1}}},
  skills:{dry:{title:'生火',start:0,max:5,use:{clear:['wet'],add:{warm:1},cost:{food:1}}}}}
 const accounts=registerActors(defs,['wolf','crow'])
 a.notEqual(accounts.wolf,accounts.crow)
 const original=cp(accounts)
 const wet=changeActor(defs,accounts.wolf,0,{add:{wet:2},practice:{dry:1}})
 a.equal(readActor(defs,wet,1).attribute.speed,0)
 a.equal(readActor(defs,wet,2).attribute.speed,4)
 a.throws(()=>beginSkill(defs,accounts.crow,'dry',1,{},'resident'),{code:'ACTOR_LOCKED'})
 const start=beginSkill(defs,wet,'dry',1,{},'resident')
 const dry=finishSkill(defs,start,'dry',1)
 a.equal(readActor(defs,dry,200).attribute.speed,5)
 a.equal(dry.resources.food,1);a.equal(dry.statuses.wet,undefined)
 a.deepEqual(accounts,original)
 const snapshot=cp(dry)
 a.throws(()=>changeActor(defs,dry,5,{cost:{food:2},train:{speed:1}}),{code:'BALANCE_SHORT'})
 a.deepEqual(dry,snapshot)
 a.throws(()=>checkActor(defs,{...dry,resources:{}}),{code:'ACTOR_DATA'})
})
test('world registration rejects undefined resources, invalid sites, invalid types and aliased keys',()=>{
 for(const f of [
  d=>d.statuses.steady.modify.x=1,d=>d.statuses.steady.duration=-1,
  d=>d.skills.tune.use.cost.attention=10,d=>d.skills.tune.use.cost.ghost=1,
  d=>d.skills.tune.auto.site='castle',d=>d.skills.tune.auto.drive='missing',
  d=>d.skills.tune.when={resource:'unknown',min:1},d=>d.skills.tune.when={status:'ghost',min:1},
  d=>d.skills.tune.auto.fixture='bad',d=>d.skills.tune.use.code='s.coins++',
  d=>d.attributes.finesse.max=0,d=>d.skills.tune.start=1.1,d=>d.profiles.player={resources:{attention:80}},
  d=>d.profiles.outsider={},d=>d.skills.constructor=d.skills.tune,d=>d.statuses.steady.title='<h1>'
 ]){
  const rules=cp(catalogRules);f(rules.systems.actors)
  a.throws(()=>validate(rules))
 }
 a.throws(()=>registerActors(actorRules,['player','player'],actorOptions()),{code:'ACTOR_RULE'})
})
test('a first skill unlocks a followup by status and proficiency, buffs expire at the exact clock boundary',()=>{
 const s=game()
 a.throws(()=>use(s,'chime'),{code:'ACTOR_LOCKED'})
 let u=use(s)
 a.equal(u.flow.minute,20);a.equal(attributes(u).power,5)
 a.equal(u.actors.player.resources.attention,2)
 a.throws(()=>use(u),{code:'ACTOR_LOCKED'})
 a.throws(()=>advance(u,'ability','chime',s.rev))
 u=use(u,'chime')
 a.equal(u.actors.player.statuses.steady.layers,2)
 a.equal(u.actors.player.statuses.steady.end,150)
 a.equal(attributes(u).power,6)
 const fight=advance(u,'duel')
 a.equal(advance(fight,'move','hit').battle.enemy,12)
 a.equal(contextFor(u).stat.power,6)
 for(let i=0;i<6;i++)u=go(u)
 a.equal(u.flow.minute,150)
 a.equal(contextFor(u).stat.power,4);a.equal(attributes(u).power,4)
 a.deepEqual(u.actors.player.statuses,{})
 a.equal(u.actors.player.attributes.finesse,3)
 a.deepEqual(s.actors.player.resources,{attention:4})
})
test('live queue sees reserved cost, deferred reward, earlier training, exact expiry and chained user rules',()=>{
 let s=game(c=>{
  c.actions.signal={title:'开钟'}
  c.triggers.cost={title:'专注已付',on:['signal'],delay:5,when:{resource:'attention',max:2},flags:{paid:true}}
  c.triggers.early={title:'太早',on:['signal'],delay:5,when:{skill:'tune',min:2},flags:{early:true}}
  c.triggers.study={title:'教一招',on:['signal'],delay:10,actor:{train:{finesse:1}}}
  c.triggers.good={title:'校准完成',on:['skill:tune'],when:{all:[{status:'steady',min:1},{attribute:'finesse',min:4},{stat:'power',min:5}]},gain:{toy:1}}
  c.triggers.expires={title:'到期',on:['signal'],delay:140,when:{all:[{status:'steady',max:0},{stat:'power',max:4}]},flags:{expired:true}}
  c.actions.unlock={title:'出师',when:{skill:'tune',min:2},actor:{gain:{attention:2}}}
 })
 a.throws(()=>go(s,'unlock'),{code:'FLOW_LOCKED'})
 s=use(go(s,'signal'))
 a.equal(s.flow.flags.paid,true);a.ok(!s.flow.flags.early)
 a.equal(s.flow.slots.toy,1)
 s=go(s,'unlock');a.equal(s.actors.player.resources.attention,4)
 s=advance(s,'wait')
 a.equal(s.flow.flags.expired,true)
})
test('paused time freezes deadlines, temporary effects and NPC cooldowns',()=>{
 const s=advance(use(game()),'clock',false)
 const rest=advance(s,'life','rest')
 a.equal(rest.flow.minute,20)
 a.equal(actorFacts(rest,'player').cooldown.tune,30)
 a.equal(attributes(rest).power,5)
})
test('existing games enroll explicitly and incremental registration never replaces trained skills',()=>{
 const s=game(c=>delete c.actors)
 a.ok(!s.rules.systems.actors)
 a.deepEqual(s.actors.player.skills,{})
 a.deepEqual(s.actors.player.gear.stock,{harbor_sword:0,harbor_coat:0})
 const u=advance(s,'roster')
 a.throws(()=>advance(u,'roster'),{code:'ACTOR_RULE'})
 const learned=use(u),copy=cp(learned),patch=parse(patchExample)
 const preview=appendActors(learned,patch)
 a.deepEqual(learned,copy)
 const v=advance(learned,'appendActors',patch)
 a.deepEqual(v.actors,preview.actors)
 a.equal(v.actors.player.skills.tune,2)
 a.equal(v.actors.player.resources.attention,2)
 a.equal(v.actors.player.statuses.steady.end,140)
 a.equal(use(v,'seal').actors.player.resources.wax,1)
 a.throws(()=>advance(v,'appendActors',patch),{code:'ACTOR_RULE'})
 a.throws(()=>advance(v,'appendActors',{profiles:{}}),{code:'ACTOR_RULE'})
 a.deepEqual(learned,copy)
 const bad=cp(learned);delete bad.actors.player.resources.attention
 a.throws(()=>checkFlow(bad),{code:'ACTOR_DATA'})
})
test('resident spends only their own attention, waits for cooldown within a shift and leaves a diary',()=>{
 let s=shift(desire(game()))
 const resident=()=>s.town.people[0]
 a.equal(resident().diary[0].skill,'tune')
 a.equal(resident().mind.plans.length,0)
 a.equal(s.actors.player.resources.attention,4)
 a.equal(s.actors.resident_1.resources.attention,2)
 s=shift(desire(s))
 a.equal(resident().diary[0].skill,'tune')
 a.equal(s.actors.resident_1.resources.attention,0)
 a.equal(s.actors.resident_1.skills.tune,3)
 a.equal(s.actors.resident_2.skills.tune,1)
 s=shift(desire(s))
 a.equal(resident().at,-1)
 a.equal(resident().diary[0].skill,null)
 s=shift(s)
 a.equal(resident().diary[0].skill,'breathe')
 a.equal(s.actors.resident_1.resources.attention,3)
 a.ok(resident().mind.plans.some(p=>p.source==='desires.求知.light'))
})
test('no free workstation, inaccessible building, short shift or disabled agency leaves the plan untouched',()=>{
 for(const k of ['missing','blocked','off','short']){
  const s=desire(game(c=>{if(k==='short')c.actions.shift.minutes=5}))
  if(k==='missing')s.rooms[1].items=['bench','']
  if(k==='blocked')s.rooms[1].access=false
  const end=shift(k==='off'?advance(s,'agency',false):s)
  a.equal(end.actors.resident_1.resources.attention,4)
  a.ok(end.town.people[0].mind.plans.some(p=>p.source==='desires.求知.light'))
 }
})
test('resident tags choose between competing learned skills, never borrowing player coordinates',()=>{
 const s=game(c=>{
  const defs=c.actors
  defs.skills.alt=cp(defs.skills.tune)
  defs.skills.alt.auto.prefer={'pole.共生':100}
  defs.skills.tune.auto.prefer={'tag.craft.watch':3}
  defs.profiles.player={poles:{共生:100}}
 })
 a.equal(shift(desire(s)).town.people[0].diary[0].skill,'tune')
 const second=cp(s)
 second.rules.systems.actors.profiles.resident_1.poles={共生:100}
 second.rules.systems.actors.profiles.resident_1.tags={}
 a.equal(shift(desire(second)).town.people[0].diary[0].skill,'alt')
})
test('Matrix receipt roundtrip preserves personal records and pending plans with no extra use on read',()=>{
 const s=use(desire(game())),bundle={revision:1,contextKey:'isolated',state:{tables:{T_PREF_WORLD_WORKSHOP:{}}}}
 const p={game:s,atlas:{path:['w'],maps:{w:{}},team:[{},{},{},{}]}}
 const plan=planWorkshop(bundle,null,p)
 for(const row of plan.patch.changes)bundle.state.tables[row.tableId][row.recordId]={values:row.values}
 const {progress,version}=resumeWorkshop(bundle)
 const saved=cp(progress)
 checkFlow(progress.game);contextFor(progress.game)
 actorPanel(progress.game,0,{},()=>'',String,()=>'')
 a.deepEqual(progress,saved)
 a.equal(planWorkshop(bundle,version,progress),null)
 a.throws(()=>planWorkshop(bundle,null,progress),{code:'WORKSHOP_CONFLICT'})
 a.deepEqual(shift(progress.game).actors,shift(s).actors)
})
test('diagnostics only show approved codes and counts, private residents never enter public life',()=>{
 const hidden='PRIVATE-CANARY'
 const s=game();s.town.people[0].name=hidden
 for(const mode of ['words','numbers','off'])a.ok(!publicLife(s,mode).join('').includes(hidden))
 for(const stage of ['available','empty','collecting','error','timeout','unavailable']){
  const flow={stage,registered:true,actorSkills:3,actorActive:-2,actorCount:hidden,code:hidden,prose:hidden}
  const before=cp(flow),report=safeRuntimeInspection({workshop:{stage,flow}})
  a.equal(report.actorRegistry.stage,stage)
  a.equal(report.actorRegistry.skills,3)
  a.equal(report.actorRegistry.active,0)
  a.ok(!JSON.stringify(report.actorRegistry).includes(hidden));a.deepEqual(flow,before)
 }
})

test('player skills can spend a registered world resource, resident routes cannot touch that account',()=>{
 const s=game(c=>{
  c.actors.skills.cook={title:'煮粥',owner:'player',start:1,max:3,worldCost:{water:2},worldGain:{food:1},when:{slot:'water',min:2},use:{gain:{attention:1}}}
 })
 const next=use(s,'cook')
 a.equal(next.flow.slots.water,3);a.equal(next.flow.slots.food,4)
 a.equal(next.actors.player.resources.attention,5)
 a.equal(next.flow.log[0].delta.water,-2)
 a.throws(()=>use(use(next,'cook'),'cook'),{code:'ACTOR_LOCKED'})
 a.throws(()=>game(c=>c.actors.skills.tune.worldCost={water:1}),{code:'ACTOR_RULE'})
})
test('free time fires at an absolute checkpoint, once, with no fee, shift, login or player control',()=>{
 const start=desire(game(c=>{c.actors.interval=60;c.actions.waiting={title:'停留',minutes:60}}))
 const part=go(go(start))
 a.equal(part.town.people[0].diary.length,0)
 const result=go(part),fast=go(start,'waiting')
 for(const s of [result,fast]){
  a.equal(s.town.people[0].diary[0].atMinute,60)
  a.equal(s.town.people[0].diary[0].skill,'tune')
  a.equal(s.town.people[0].mind.plans.length,0)
  a.equal(s.actors.resident_1.resources.attention,2)
  a.equal(s.actors.resident_1.statuses.steady.end,180)
  a.equal(s.town.visits,0);a.equal(s.shifts,0);a.equal(s.coins,110)
  a.deepEqual(s.actors.player,start.actors.player)
 }
 a.deepEqual(fast.actors,result.actors)
 for(const k of ['free','agency','clock']){
  const stopped=go(advance(start,k,false),'waiting')
  a.equal(stopped.town.people[0].diary.length,0)
  a.ok(stopped.town.people[0].mind.plans.length)
 }
 const noWork=cp(start)
 noWork.rooms[1].access=false
 a.equal(go(noWork,'waiting').town.people[0].diary.length,0)
})
test('two seats cap simultaneous free activities and an absent resident never takes a place',()=>{
 const s=game(c=>{c.actors.interval=60;c.actions.waiting={title:'停留',minutes:60};c.actors.profiles.resident_3.attributes.finesse=2})
 const pending=advance(s,'drive',[[0,5,0,89],[1,5,0,90],[2,5,0,99]])
 const next=go(pending,'waiting')
 a.equal(next.town.people.filter(p=>p.at===1).length,2)
 a.ok(next.town.people[0].mind.plans.length)
 a.equal(next.town.people[2].diary[0].skill,'tune')
 pending.town.passage={choice:'sail'}
 const absent=go(pending,'waiting')
 a.equal(absent.town.people[2].diary.length,0)
 a.ok(absent.town.people[2].mind.plans.length)
})

import {workshopTags} from '../engine/workshop-tags.mjs'
test('project only the resident’s own visible coordinates for gate and recheck; no projection is persisted',()=>{
 const s=desire(game(c=>{
  c.actors.skills.tune.when={pole:'直觉',min:70}
  c.actors.interval=60
  c.actions.waiting={title:'停留',minutes:60}
 }))
 const key='persona_coordinates_json'
 const person={values:{[key]:JSON.stringify({直觉:91})},visible:[]}
 const run=(k='shift',id)=>advance(s,k,id,s.rev,{poles:{直觉:100},resident:i=>i?{}:workshopTags(person)})
 a.equal(run().actors.resident_1.skills.tune,1)
 person.visible=[key]
 const next=run()
 a.equal(next.actors.resident_1.skills.tune,2)
 a.equal(run('event','waiting').actors.resident_1.skills.tune,2)
 a.ok(!JSON.stringify(next).includes('"直觉":91'))
 a.deepEqual(cp(next),next)
})
test('a mid-action status expiry cannot be used by a later check; pre-existing progress is restored on failure',()=>{
 const s=use(game(c=>{
  c.actions.check={title:'计时',minutes:160}
  c.triggers.early={title:'有效',on:['skill:tune'],delay:100,when:{stat:'power',min:5},gain:{toy:1}}
  c.triggers.late={title:'失效',on:['skill:tune'],delay:120,when:{stat:'power',min:5},gain:{toy:2}}
 }))
 const end=go(s,'check')
 a.equal(end.flow.slots.toy,1)
 a.equal(contextFor(end).stat.power,4)
 const snap=cp(s)
 a.throws(()=>use(s,'tune'),{code:'ACTOR_LOCKED'})
 a.deepEqual(s,snap)
})

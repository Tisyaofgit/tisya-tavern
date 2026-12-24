import test from 'node:test'
import a from 'node:assert/strict'
import {validate,catalogRules} from '../engine/atelier/rules.mjs'
import {open,advance,defaults,playProfile} from '../engine/atelier/game.mjs'
import {profiles,bind} from '../engine/atelier/story.mjs'
import {createMap} from '../engine/atelier/grid.mjs'
import {scenePacket,referenceBook} from '../engine/atelier/stage.mjs'
import {workshopTags} from '../engine/workshop-tags.mjs'
import {contextFor,validateHarbor,harborRules} from '../engine/atelier/harbor.mjs'
import {evaluate,inspectAction,poles} from '../engine/world-mechanics.mjs'
import {createTagRegistry} from '../engine/tag-system.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
import {resumeWorkshop,planWorkshop} from '../engine/workshop-store.mjs'
const cp=structuredClone,core={name:'青禾',wish:'等末班船'},rules=()=>cp(catalogRules)
const create=(r=rules(),p=defaults)=>profiles(createMap(open(p,core,1,null,{flow:{}},r)))
const go=(s,...keys)=>keys.reduce((v,k)=>advance(v,'event',k),s)
const hidden='HIDE_THIS_TEXT'
test('the same account pays in the market and backpack, including caps and transfers',()=>{
 let s=create()
 s=go(s,'market','well','well','picnic')
 a.equal(s.coins,104);a.equal(s.flow.slots.water,12);a.equal(s.life.energy,100)
 a.equal(s.flow.slots.energy,undefined);a.equal(s.flow.slots.money,undefined)
 s=advance(s,'life','buy:ore')
 a.equal(contextFor(s).slot.money,s.coins);a.equal(s.coins,92)
 a.equal(advance(s,'life','craft').flow.slots.stamina,15)
 s=advance(s,'build',[2,'tea',[7,6],2])
 a.equal(s.flow.slots.wood,6);a.equal(s.flow.slots.stone,5);a.equal(s.coins,57)
 const r=rules();r.systems.slots.iron={bind:'ore',title:'铁',group:'business'}
 r.systems.actions.melt={title:'熔化',cost:{iron:1},gain:{money:12}}
 const v=go(create(r),'melt');a.equal(v.coins,122);a.equal(v.life.inventory.ore,0)
})
test('depletion, stale actions and failed compound charges never consume a draw or state',()=>{
 const r=rules()
 r.systems.actions.build.cost.money=99
 let s=create(r),snapshot=cp(s)
 a.throws(()=>advance(s,'build',[2,'tea',[7,6],2]))
 a.deepEqual(s,snapshot)
 a.throws(()=>advance(s,'event','shore',1))
 a.throws(()=>go(s,'build'));a.throws(()=>go(s,'toString'))
 a.throws(()=>go(s,'reserve'),{code:'FLOW_LOCKED'})
 s=go(s,...Array(5).fill('shore'))
 snapshot=cp(s)
 a.throws(()=>go(s,'shore'),/淡水/);a.deepEqual(s,snapshot)
 a.equal(go(s,'well','shore').flow.draws,6)
})
test('time is registered by action, pauses completely, and crosses calendar boundaries',()=>{
 const r=rules()
 r.systems.actions.well.minutes=1438
 const s=go(create(r),'well','picnic')
 a.equal(s.life.days,1);a.equal(s.flow.minute,28)
 let u=advance(s,'clock',false);u=advance(u,'shift');u=advance(u,'life','rest')
 a.equal(u.life.days,1);a.equal(u.flow.minute,28);a.equal(u.shifts,1)
 u=advance(advance(u,'clock',true),'shift');a.equal(u.life.days,2)
 a.equal(advance(u,'life','rest').life.days,3)
})
test('existing games activate explicitly and retain balances, inventory, calendar and map',()=>{
 const r=rules();delete r.systems
 const first=advance(create(r),'shift')
 a.ok(!first.flow);a.equal(first.life.days,1)
 const next=advance(first,'activate')
 for(const k of ['coins','map','town','life','pool'])a.deepEqual(next[k],first[k])
 a.throws(()=>advance(next,'activate'));a.equal(go(next,'shore').flow.draws,1)
})
test('each bag cycle is unique, only the game flow advances and consequences unlock a one-off ending',()=>{
 const start=create(),s=go(start,'shore','shore','shore')
 a.equal(s.flow.flags.slip,true)
 a.equal(new Set(s.flow.bags.tide).size,3)
 a.equal(go(s,'shore').flow.bags.tide.length,1)
 a.deepEqual(s.pool,start.pool);a.deepEqual(s.visitors,start.visitors);a.deepEqual(s.eventRng,start.eventRng)
 const v=go(s,'carve','listen','reserve')
 a.equal(v.flow.flags.promise,true);a.equal(v.flow.tags['harbor.ferryman'],2);a.equal(v.flow.draws,4)
 a.throws(()=>go(v,'reserve'),/已完成/)
 a.deepEqual(go(s,'carve','listen','reserve'),v)
})
test('conditional mixed weighted and independent rewards, zero chance, no reentry',()=>{
 const r=rules(),c=r.systems
 c.pools.mix={method:'independent',chance:100,title:'组合',entries:[
  {chance:100,text:'甲',flags:{a:true}},{chance:100,text:'乙',gain:{toy:1}},{chance:0,text:'丙'}]}
 c.actions.tryit={title:'试试',pool:'mix'}
 c.triggers.first={on:['tryit'],title:'先触发',when:{flag:'a'},flags:{b:true}}
 c.triggers.second={on:['tryit'],title:'后触发',when:{flag:'b'},flags:{a:false}}
 const s=go(create(r),'tryit')
 a.deepEqual(s.flow.log[0].notes,['甲','乙','先触发','后触发'])
 a.equal(s.flow.flags.a,false);a.equal(s.flow.slots.toy,1)
 c.pools.mix.chance=0
 a.deepEqual(go(create(r),'tryit').flow.log[0].notes,['组合 · 未抽中'])
 c.pools.mix={method:'weighted',chance:100,title:'有条件',entries:[{weight:99,text:'丙',when:{flag:'zzz'}},{weight:1,text:'丁'}]}
 a.deepEqual(go(create(r),'tryit').flow.log[0].notes,['丁'])
})
test('action guards see pre-state, post-event conditions see resolved skill, result and flags',()=>{
 const r=rules(),c=r.systems
 c.triggers.judge={on:['success','failure'],title:'已知判定',flags:{known:true}}
 c.triggers.earned={on:['shift'],when:{stat:'shifts',min:1},title:'第一班',gain:{toy:1},once:true}
 let s=advance(advance(create(r),'shift'),'shift')
 a.equal(s.flow.slots.toy,1)
 s=advance(s,'propose',['training',1,0]);a.ok(!s.flow.flags.known)
 a.throws(()=>go(s,'well'));a.equal(advance(s,'resolve').flow.flags.known,true)
 const v=advance(create(),'duel');a.equal(v.flow.slots.stamina,14)
 a.equal(advance(v,'move','leave').flow.slots.stamina,14)
})
test('coordinate registry, closed dossier fields, four game tag levels and unknown gates',()=>{
 a.deepEqual([...createTagRegistry().poles.values()].map(x=>x.label),poles)
 const p={values:{persona_coordinates_json:'{"内敛":80,"迂回":70,"直觉":61}',coordinate_growth_json:'{"直觉":5}',character_tag_ids:'["persona.calm"]'},visible:[]}
 a.deepEqual(workshopTags(p),{tags:{},poles:{}})
 p.visible=Object.keys(p.values)
 const projection=workshopTags(p)
 a.equal(projection.poles.直觉,66);a.equal(projection.tags['persona.calm'],1)
 const s=go(create(rules(),{...defaults,job:'diplomat'}),'shore','shore','shore','carve')
 a.throws(()=>go(s,'listen'),/直觉/)
 a.equal(advance(s,'event','listen',s.rev,projection).flow.flags.bell,true)
 const ctx=contextFor(s,playProfile(s,projection))
 a.equal(evaluate({pole:'直觉',min:60,max:70},ctx),'')
 a.match(evaluate({pole:'共生',max:100},ctx),/未知/)
 a.ok(inspectAction('listen',s.rules.systems.actions.listen,ctx)==='')
 const u=go(s,'carve','listen');a.equal(u.flow.tags['craft.carving'],2)
 const r=rules();r.systems.actions.shore.tags={'craft.carving':4}
 a.equal(go(create(r),'shore','carve').flow.tags['craft.carving'],4)
})
test('YAML rejects invalid references, prototype paths, out-of-bounds chance and unrecognized operators',()=>{
 for(const fn of [c=>c.time=1,c=>c.slots.wood.max=2,c=>c.slots.fuel={...c.slots.money},c=>c.slots.money.bind='__proto__',
  c=>c.pools.tide.chance=101,c=>c.pools.tide.entries[0].weight=-1,c=>c.pools.tide.entries[0].chance=20,
  c=>c.actions.carve.tags.a=5,c=>c.actions.well.cost={not_known:1},c=>c.actions.well.pool='nope',c=>c.actions.failure=c.actions.well,
  c=>c.triggers.hand.on=['bad'],c=>c.actions.well.when={eval:'bad'},c=>c.actions.well.when={pole:'共生',min:110},
  c=>c.actions.abc={title:'非法',gain:JSON.parse('{"__proto__":99}')},c=>c.actions.well.when={slot:'toy',min:1,stat:'level'}]){
  const c=cp(harborRules);fn(c);a.throws(()=>validateHarbor(c))
 }
 a.throws(()=>validate({systems:harborRules}))
})
test('workshop stored in one Matrix transaction resumes before the next draw, with no reroll on view',()=>{
 const s=go(create(),'shore'),bundle={revision:1,contextKey:'local',state:{tables:{T_PREF_WORLD_WORKSHOP:{}}}}
 const p={game:s,atlas:{path:['w'],maps:{w:{}},team:[{},{},{},{}]}}
 const plan=planWorkshop(bundle,null,p)
 for(const row of plan.patch.changes)bundle.state.tables[row.tableId][row.recordId]={values:row.values}
 const {progress,version}=resumeWorkshop(bundle)
 a.deepEqual(go(progress.game,'shore'),go(s,'shore'))
 const fees=contextFor(s),snapshot=cp(s)
 inspectAction('shore',s.rules.systems.actions.shore,fees)
 scenePacket(s);a.deepEqual(s,snapshot)
 a.equal(planWorkshop(bundle,version,progress),null)
 a.throws(()=>planWorkshop(bundle,null,progress),{code:'WORKSHOP_CONFLICT'})
 a.equal(planWorkshop(bundle,version,{...progress,game:go(s,'shore')}).patch.changes.length,2)
})
test('diagnostics keep bounded counters and fixed status across empty, stale and error states',()=>{
 for(const stage of ['available','empty','collecting','error','timeout','unavailable']){
  const flow={stage,code:hidden,slots:-1,actions:3,pools:2,draws:hidden,timed:hidden,flags:{hidden}}
  const before=cp(flow),report=safeRuntimeInspection({workshop:{stage,flow}})
  a.deepEqual(report.worldActions,{stage,code:'OK',slots:0,pools:2,actions:3,draws:0,triggers:0,timed:false})
  a.deepEqual(flow,before);a.ok(!JSON.stringify(report).includes(hidden))
 }
})

test('the proposal presents one world, one scene, unique entities and only authorized material',()=>{
 const cfg=rules()
 cfg.systems.scene={tone:'夜港',rule:'交班要对秤',setting:'灯灭了一排',anchor:'台风天',goal:'赶在封港前'}
 cfg.systems.pools.tide.entries[0].text=hidden
 const u=create(cfg)
 const p={values:{name:'青禾',hair_color:hidden,eye_color:'湖蓝',true_name:hidden,current_thought:hidden,age_raw:'20',diction:'习惯省去主语'},visible:['true_name','current_thought','age_raw','eye_color','diction','hair_color']}
 bind(u,['person',0],'hair','#000000',hidden,false)
 bind(u,['person',0],'trait','calm',hidden,false)
 a.ok(!playProfile(u).tags['persona.calm'])
 const off=scenePacket(u,[p])
 a.doesNotMatch(off,/体力|等级 |力量 |经验 |个贝币|HIDE_THIS_TEXT|reserve|替旧船铃配音|rng_state/)
 a.match(off,/灯灭了一排/);a.match(off,/湖蓝/);a.match(off,/习惯省去主语/)
 a.ok(off.indexOf('【W01】')<off.indexOf('【Sc01】')&&off.indexOf('【Sc01】')<off.indexOf('【Ch01】')&&off.indexOf('【Ch01】')<off.indexOf('【本轮】'))
 a.equal(off.split('偷偷刻身高').length,2)
 a.equal(off.split('玻璃灯').length,2)
 const v=advance(u,'life','view-words')
 const text=scenePacket(v,[p])
 a.match(text,/体力充足/);a.doesNotMatch(text,/体力 16|等级 |HIDE_THIS_TEXT/)
 const s=advance(v,'life','view-numbers')
 s.actors.player.gear.stock.harbor_sword=1;s.actors.player.gear.wear.weapon='harbor_sword';s.skills.beat=1
 const packet=scenePacket(s,[p],'all')
 a.match(packet,/体力 16\/16/);a.match(packet,/熟练度 1\/5/);a.match(packet,/武器 @It/)
 a.equal(packet.split('潮铁短剑').length,2)
 for(const [,id] of packet.matchAll(/@([A-Za-z]+\d+)/g))a.equal(packet.split('【'+id+'】').length,2,id)
 a.doesNotMatch(packet,/HIDE_THIS_TEXT/)
})
test('same display names stay distinct, repeated identities merge and unlocked next steps change',()=>{
 const b=referenceBook()
 const first=b.define('Ch','a','同名',['共同经历'])
 a.notEqual(first,b.define('Ch','b','同名'))
 a.equal(first,b.define('Ch','a','同名',['共同经历','补充']))
 a.equal(b.render().split('共同经历').length,2)
 const s=go(create(),'shore','shore','shore','carve','listen')
 a.match(scenePacket(s),/现在可以尝试.*给夜班留一个座/)
 a.doesNotMatch(scenePacket(go(s,'reserve')),/现在可以尝试.*给夜班留一个座/)
})
test('cost blocks, drain floors at zero, and custom templates can turn off the clock at creation',()=>{
 const r=rules();r.systems.time=false;r.systems.actions.shift.drain.energy=100
 const s=advance(create(r),'shift')
 a.equal(s.life.energy,0);a.equal(s.flow.log[0].delta.energy,-90)
 a.equal(s.flow.log[0].delta.money,s.coins-110)
 a.equal(s.life.days,0)
 const rested=advance(s,'life','rest');a.equal(rested.life.energy,50)
 a.equal(rested.flow.log[0].delta.energy,50)
})
test('first shift checks its entry threshold before updating the counter, triggers use the result',()=>{
 const r=rules()
 r.systems.actions.shift.when={stat:'shifts',max:0}
 r.systems.triggers.greeting={on:['shift'],title:'初见',when:{stat:'shifts',min:1},flags:{first:true}}
 const s=advance(create(r),'shift')
 a.equal(s.shifts,1);a.equal(s.flow.flags.first,true)
 a.throws(()=>advance(s,'shift'),{code:'FLOW_LOCKED'})
})
test('unordered storage cannot reorder trigger effects, equipment, skills or scene references',()=>{
 const r=rules()
 r.systems.triggers.zephyr={on:['well'],title:'起风',flags:{wind:true}}
 r.systems.triggers.arrive={on:['well'],title:'帆船抵达',when:{flag:'wind'},flags:{arrival:true}}
 const s=advance(create(r),'life','view-numbers')
 s.skills.beat=2;s.skills.break=3
 const reverse=o=>o&&typeof o==='object'?(Array.isArray(o)?o.map(reverse):
  Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,reverse(v)]))):o
 const reloaded=reverse(s)
 a.equal(scenePacket(s),scenePacket(reloaded))
 a.equal(go(reloaded,'well').flow.flags.arrival,true)
 a.deepEqual(go(s,'well').flow.log,go(reloaded,'well').flow.log)
 reloaded.flow.order.triggers[0]='missing'
 a.throws(()=>go(reloaded,'well'),{code:'FLOW_DATA'})
})

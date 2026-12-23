import {test} from 'node:test'
import a from 'node:assert/strict'
import * as g from '../engine/atelier/game.mjs'
import {catalogRules,validate} from '../engine/atelier/rules.mjs'
const core={name:'测试员',pronoun:'她',wish:'听见下工铃'}
const cp=structuredClone
const cfg=()=>cp(catalogRules),start=(r=cfg())=>g.open(g.defaults,core,2,null,{},r)
const run=(s,...acts)=>acts.reduce((u,t)=>g.advance(u,...(typeof t==='string'?[t]:t)),s)
test('648 sets of world / job / history / plot / persona all resolve',()=>{
 let n=0
 function walk(p,i=0){
  if(i===5){a.ok(g.valid(p));a.equal(g.tagset(p,1).length,6);a.ok(Object.values(g.dossier(p)).every(v=>v&&!v.includes('undefined')));n++;return}
  const k=g.fields[i];for(let v of g.options(k,p))walk({...p,[k]:v},i+1)
 }
 walk({});a.equal(n,648)
})
test('lock jobs, ensure single-world job cannot be moved',()=>{
 for(let i=0;i<30;i++)a.equal(g.draw(g.defaults,{job:true}).world,2)
 a.throws(()=>g.draw({...g.defaults,job:'diplomat'},{job:true},'world'))
})
test('rule validation: bounded closed shape with no executable operations',()=>{
 for(const fn of [r=>r.sites.hall.effect='EXEC',r=>r.theme='toString',r=>r.sites.hall.roof='red',r=>r.visit.chance=101,r=>r.residents[2].name=r.residents[0].name,r=>r.version=4,r=>r.custom=true,r=>r.residents.push({}),r=>r.sites.hall.cost=-1]){
  let r=cfg();fn(r);a.throws(()=>validate(r))
 }
})
test('frozen at creation, room effects and level',()=>{
 let r=cfg();r.sites.shop.effect='income';r.sites.shop.amount=7
 let s=start(r);r.sites.shop.amount=1;a.equal(run(s,'shift').coins,132);a.equal(run(start(),'shift').coins,125)
 let u=run(s,['up',1]);a.equal(u.rooms[1].level,2);a.equal(s.rooms[1].level,1);a.throws(()=>run(u,['up',1]))
 a.throws(()=>g.advance(u,'shift',null,0))
})
test('sociality alone can reverse attendance',()=>{
 const r=cfg(),d=run(start(r),'shift');r.residents[1].social=10
 const c=run(start(r),'shift')
 a.equal(d.town.people[1].at,1);a.equal(c.town.people[1].at,0)
})
test('hunger, breaks and a meal',()=>{
 let s=run(start(),['build',[2,'tea']],['put',[2,0,'oven']],['put',[2,1,'bench']],'shift','shift','shift')
 a.equal(s.town.people[0].at,2);a.equal(s.town.people[2].at,-1)
 a.equal(run(s,'duel').battle.hp,14)
})
test('chance, guarantees, once-only events, no dice lost',()=>{
 let r=cfg();r.visit={chance:0,pity:3,threshold:3}
 const s=start(r),u=run(s,'shift','shift','shift','shift')
 a.equal(u.track.ship,true);a.equal(u.track.audit.length,3);a.equal(u.track.audit[2].n,null);a.deepEqual(s.pool,u.pool)
 r.visit.pity=0;a.equal(run(start(r),'shift','shift','shift').track.ship,false)
 r.visit.chance=100;a.equal(run(start(r),'shift').track.ship,true)
})
test('locked, newly unlocked, and claimed rewards',()=>{
 let s=start()
 a.throws(()=>run(s,['put',[0,1,'song']]));a.throws(()=>run(s,['put',[0,1,'light']]));a.throws(()=>run(s,['claim','street']))
 let u=run(s,'shift',['claim','street'],['put',[0,1,'light']])
 a.equal(u.coins,126);a.throws(()=>run(u,['claim','street']))
})
test('one policy only, alternative changes income or resident costs',()=>{
 const s=run(start(),'shift'),u=run(s,['law','study'],'shift'),v=run(s,['law','ship'],'shift')
 a.equal(v.coins-u.coins,4);a.equal(u.town.people[0].coins-v.town.people[0].coins,2)
 a.throws(()=>run(u,['law','ship']))
})
function course(s){return run(s,['put',[0,1,'bell']],'shift','learn')}
test('learn by meeting, stance duel, unique reward and lock',()=>{
 let u=course(start());a.equal(u.skills.beat,1);a.throws(()=>run(u,'duel','shift'))
 let v=run(u,'duel',...['guard','rest','hit','beat','hit'].map(k=>['move',k]))
 a.equal(v.won,true);a.equal(v.coins-u.coins,36);a.throws(()=>run(v,'duel'))
})
test('two travel policies isolate economy, skills and history',()=>{
 let s=course(start()),p=g.draw(s.p,{persona:true},'',s.p.world)
 for(let m of [1,2]){
  let t=g.open(p,core,m,s);a.equal(t.skills.beat,m===2?1:0);a.equal(t.coins,110);a.deepEqual(t.track.earned,{});a.equal(t.history.length,1)
  a.ok(!JSON.stringify(g.context(t)).includes(g.dossier(s.p).world))
 }
})
test('hundred, shared ones, half and fifth',()=>{
 a.equal(g.check([100,0,4],60,2,1).n,100)
 a.deepEqual(g.check([100,0,4],60,2,2).scores,[100,100,40]);a.equal(g.check([25,7,1],70,1,-2).n,75)
 a.equal(g.check([14,0,0],69,5,0).ok,false)
})
test('pending does not spend, undo/replay, 11 checks, one clue',()=>{
 let s=start(),p=run(s,['propose',['clue',1,1]])
 a.equal(run(p,'cancel').pool.count,0)
 let u=run(p,'resolve')
 a.deepEqual(u,run(p,'resolve'));a.throws(()=>run(u,['propose',['clue',1,1]]))
 for(let i=0;i<10;i++)u=run(u,['propose',['training',2,2]],'resolve')
 a.equal(u.pool.next,1);a.equal(u.pool.count,11);a.equal(u.checks[10].no,11)
 a.doesNotMatch(JSON.stringify(g.context(u)),/tickets|rng_state|eventRng|pending/)
})
test('career, contacts, self-directed departure and subsequent attendance',()=>{
 const original=start();original.rules.visit.chance=100
 for(const social of [55,100]){
  let s=cp(original);s.rules.residents[2].social=s.town.people[2].social=social
  s=run(s,['put',[1,1,'lamp']],['up',1])
  for(let i=0;i<14;i++){
   s=run(s,'shift');if(s.quest)s=run(s,'learn')
   if(s.town.trade<4&&s.town.mastery>=[3,7,12,18][s.town.trade])s=run(s,'order')
  }
  a.equal(s.town.trade,4);a.equal(s.town.passage.at,5)
  a.equal(s.town.passage.choice,social===55?'sail':'wait');a.equal(s.town.visits,social===55?20:24)
  s=run(s,['build',[2,'tea']],['put',[2,0,'oven']],'shift')
  a.equal(s.town.rank,3)
 }
})
test('register a shop and achievement without editing any JS handlers',()=>{
 const r=cfg();r.sites.x_candle={...r.sites.x_post,title:'灯塔工坊',metric:'lessons',goal:1,activity:'看守一夜海灯',badge:'晚课',effect:'fund',amount:4}
 r.residents[2].want='x_candle';r.residents[2].social=0
 const s=start(r)
 a.throws(()=>run(s,['build',[2,'x_candle']]))
 let v=run(course(s),['claim','x_candle'],['build',[2,'x_candle']],['put',[2,0,'books']],'shift')
 a.equal(v.town.people[2].at,2);a.equal(v.town.people[2].now,'看守一夜海灯');a.equal(v.town.budget,10)
 v=run(v,'pass','clear');a.equal(v.rooms[2],null);a.equal(v.town.people[2].at,-1)
 a.throws(()=>run(v,['claim','x_candle']))
})
test('custom palette validated, impossible order conditions blocked',()=>{
 const r=cfg();r.theme='custom';a.equal(validate(r).theme,'custom')
 r.sites.x_post.metric='orders';r.sites.x_post.goal=5;a.throws(()=>validate(r))
})

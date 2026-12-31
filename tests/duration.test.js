import test from 'node:test'
import assert from 'node:assert/strict'
import {Timeline,phase} from '../engine/timeline.mjs'
import {bindStateTransitions,compileDuration} from '../engine/state-transitions.mjs'
import {createDerivedFields} from '../engine/factor-registry.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {initializeState} from '../engine/materials.mjs'
import {readFileSync} from 'node:fs'

const base={key:'interval',clock:'world',version:'v1'}
const runRule=patch=>compileDuration({...base,...patch},{stats:['level']})
const start={type:'start',ref:'begin'}
const wake=w=>({type:'wake',ref:w.token})
const signal=(name,ref='fact')=>({type:'event',name,ref})
const gate={while:{stat:'level',min:5},onLoss:'pause'}

// Only the fixture substitutes storage. The planner cannot adopt its own proposal.
function fixture(patch={},until=null){
  const rule=runRule(patch), log=new Map()
  const frame={binding:{world:'one',history:'main',clock:'world',source:'input',subject:'x',
    generation:'one',until},value:null,now:0,facts:()=>({stat:{level:6}}),
    current:()=>true,permit:()=>true,receipt:id=>log.get(id)??null}
  function step(at,event){
    frame.now=at
    const plan=rule.preview(frame,typeof event==='string'?{type:event,ref:event+'-'+at}:event)
    if(plan.status==='ready'){
      frame.value=plan.value
      log.set(plan.operation,plan.fingerprint)
    }
    return plan
  }
  const read=at=>rule.resolve({...frame,now:at})
  return {rule,frame,log,step,read}
}

test('templates reject unknown keys, invalid clocks, bad intervals and unregistered predicates',()=>{
  for(const patch of [{budget:0},{every:-1},{every:0.1},{every:2**53},{clock:''},
    {unknown:'x'},{onLoss:'end'},{while:{stat:'missing',min:1},onLoss:'pause'}])
    assert.throws(()=>runRule(patch),{code:'DURATION_INVALID'})
})
test('an indefinite state is still an active fact. Reading it cannot create another event',()=>{
  const f=fixture()
  assert.equal(f.read(0).status,'absent')
  assert.equal(f.step(0,start).edge,'enter')
  const original=f.frame.value
  for(let i=0;i<5;i++)assert.deepEqual(f.read(100000),{status:'active',elapsed:100000,wake:null})
  assert.equal(f.frame.value,original)
  assert.equal(f.log.size,1)
  assert.equal(f.step(100000,'cancel').value.end,'cancel')
  assert.equal(f.step(100001,'start').status,'blocked')
})
test('deadline continues when paused, but elapsed time is frozen',()=>{
  const f=fixture({budget:10},8)
  f.step(0,start)
  const p=f.step(3,'pause')
  assert.equal(p.wake.at,8)
  assert.equal(f.read(7).elapsed,3)
  assert.equal(f.read(8).status,'due')
  assert.equal(f.step(8,'resume').status,'due')
  const end=f.step(8,wake(p.wake))
  assert.equal(end.value.end,'deadline')
  assert.deepEqual(f.read(99),{status:'ended',elapsed:3,wake:null})
})
test('resuming retains earned duration and rejects the displaced activation',()=>{
  const f=fixture({budget:10})
  const old=f.step(0,start).wake
  assert.equal(f.step(3,'pause').wake,null)
  const next=f.step(7,'resume').wake
  assert.equal(next.at,14)
  assert.equal(f.step(10,wake(old)).status,'stale')
  assert.equal(f.read(11).elapsed,7)
  assert.equal(f.step(14,wake(next)).value.end,'budget')
})
test('a real event can end an open state during suspension. Another event cannot',()=>{
  const f=fixture({untilEvent:'signal'},20)
  f.step(0,start)
  f.step(1,'pause')
  assert.equal(f.step(4,signal('other')).status,'unmatched')
  const end=f.step(6,signal('signal'))
  assert.equal(end.value.end,'event')
  assert.equal(end.value.elapsed,1)
  assert.equal(end.wake,null)
  assert.equal(f.step(7,signal('signal')).status,'replay')
})
test('gate recovery does not lift manual pause and a manual resume cannot remove the gate',()=>{
  const f=fixture(gate)
  f.step(0,start)
  f.frame.facts=()=>({stat:{level:4}})
  assert.equal(f.step(3,'check').edge,'pause')
  assert.equal(f.step(4,'pause').edge,null)
  f.frame.facts=()=>({stat:{level:5}})
  assert.equal(f.step(6,'check').edge,null)
  assert.equal(f.read(7).status,'paused')
  assert.equal(f.step(8,'resume').edge,'resume')
  assert.equal(f.read(10).elapsed,5)
  f.step(11,'pause')
  f.frame.facts=()=>({stat:{level:1}})
  assert.equal(f.step(12,'resume').edge,null)
  assert.equal(f.read(15).status,'paused')
})
test('unknown is never permission under negation. The owner must stop and resolve at this boundary',()=>{
  const f=fixture({while:{not:{flag:'blocked'}},onLoss:'end'})
  f.frame.facts=()=>({})
  assert.equal(f.step(0,start).status,'unknown')
  assert.equal(f.log.size,0)
  f.frame.facts=()=>({flags:{blocked:false}})
  f.step(0,start)
  f.frame.facts=()=>({})
  assert.equal(f.step(2,'check').status,'unknown')
  assert.equal(f.log.size,1)
  f.frame.facts=()=>({flags:{blocked:true}})
  assert.equal(f.step(2,'check').value.end,'condition')
})
test('expiry wins over a pulse, a manual change and a signal. Nothing runs past an unhandled boundary',()=>{
  const f=fixture({budget:6,every:3,untilEvent:'signal'},6)
  const first=f.step(0,start).wake
  assert.equal(first.phase,phase.refresh)
  const due=f.rule.preview({...f.frame,now:100},signal('signal'))
  assert.deepEqual(due,{status:'due',wake:first})
  const last=f.step(3,wake(first))
  assert.equal(last.edge,'pulse')
  assert.equal(last.wake.phase,phase.expire)
  assert.equal(f.step(6,'pause').status,'due')
  assert.equal(f.step(6,signal('signal')).status,'due')
  assert.equal(f.step(6,wake(last.wake)).value.end,'deadline')
  assert.equal(f.step(6,signal('signal')).status,'blocked')
})
test('restoring an owner snapshot reconstructs the next wake. Distinct identities never inherit by title',()=>{
  const f=fixture({every:10,budget:35})
  f.step(3,start)
  f.step(7,'pause')
  const p=f.step(20,'resume')
  const cold=runRule({every:10,budget:35})
  const restored={...f.frame,value:JSON.parse(JSON.stringify(p.value))}
  assert.deepEqual(cold.resolve(restored).wake,p.wake)
  for(const field of ['history','subject','source','world','clock','generation','until'])
    assert.throws(()=>cold.resolve({...restored,binding:{...restored.binding,[field]:field==='until'?200:'other'}}),
      {code:'DURATION_BINDING'})
  assert.throws(()=>runRule({version:'v2'}).resolve(restored),{code:'DURATION_BINDING'})
  assert.throws(()=>f.read(19),{code:'DURATION_ORDER'})
})
test('same receipt is read back, conflicting content and unavailable receipt access fail closed',()=>{
  const f=fixture()
  const plan=f.rule.preview(f.frame,start)
  assert.equal(f.frame.value,null)
  assert.deepEqual(f.step(0,start),plan)
  assert.equal(f.step(5,start).status,'replay')
  assert.throws(()=>f.step(5,{type:'cancel',ref:'begin'}),{code:'DURATION_CONFLICT'})
  f.frame.receipt=()=>undefined
  assert.throws(()=>f.step(5,'pause'),{code:'DURATION_SOURCE'})
  assert.equal(f.log.size,1)
})
test('access is checked before evidence and again before returning a proposal',()=>{
  const f=fixture(gate)
  let asked=0, live=true
  f.frame.current=()=>live
  f.frame.facts=()=>{asked++;live=false;return {stat:{level:7}}}
  f.frame.permit=mode=>mode==='read'
  assert.throws(()=>f.step(0,start),{code:'DURATION_DENIED'})
  assert.equal(asked,0)
  f.frame.permit=()=>true
  assert.throws(()=>f.step(0,start),{code:'DURATION_DENIED'})
  assert.equal(asked,1)
  assert.equal(f.frame.value,null)
})
test('LIFE chooses the next tick. One jump, many jumps and a cold resume produce the same edges',()=>{
  function run(stops,cold){
    const f=fixture({every:2,budget:8}), edges=[]
    let t=new Timeline(0)
    function apply(e){
      const p=f.step(t.now,e)
      assert.equal(p.status,'ready')
      edges.push([t.now,p.edge,p.value.elapsed])
      if(p.wake)t.schedule(p.wake)
      else t.cancel(f.ruleKey)
    }
    f.ruleKey=f.rule.preview(f.frame,start).wake.key
    apply(start)
    t.schedule({key:'a',at:3,phase:phase.act,command:'pause'})
    t.schedule({key:'b',at:7,phase:phase.act,command:'resume'})
    for(const at of stops){
      t.run(at,item=>apply(item.command??wake(item)))
      if(cold){
        const fixed=t.pending().filter(x=>x.command)
        t=new Timeline(at)
        for(const item of fixed)t.schedule(item)
        const job=f.read(at).wake
        if(job)t.schedule(job)
      }
    }
    return edges
  }
  const expected=[[0,'enter',0],[2,'pulse',2],[3,'pause',3],[7,'resume',3],
    [8,'pulse',4],[10,'pulse',6],[12,'leave',8]]
  assert.deepEqual(run([20],false),expected)
  assert.deepEqual(run(Array.from({length:20},(_,i)=>i+1),true),expected)
})
test('a changed formula opens a gate. Removing its modifier preserves changes to the base',()=>{
  const g=createDerivedFields({sources:{amount:10,input:2,active:false},rules:[
    {key:'level',needs:['input'],compute:x=>2*x.input},
    {key:'effective',needs:['amount','active'],compute:x=>x.active?2*x.amount:x.amount}
  ]})
  const f=fixture(gate)
  f.frame.facts=()=>({stat:{level:g.read('level')}})
  assert.equal(f.step(0,start).status,'blocked')
  g.accept(g.plan({input:3}))
  f.step(1,{type:'start',ref:'new'})
  const patch=g.plan({active:f.read(1).status==='active'})
  assert.deepEqual(patch.evaluated,['effective'])
  g.accept(patch)
  assert.equal(g.read('effective'),20)
  g.accept(g.plan({amount:13}))
  assert.equal(g.read('effective'),26)
  g.accept(g.plan({input:1}))
  f.step(3,'check')
  g.accept(g.plan({active:f.read(3).status==='active'}))
  assert.equal(g.read('effective'),13)
  assert.equal(g.read('amount'),13)
})

test('one definition works for different subjects and sources, on the same clock without cross-talk',()=>{
  const template=runRule({every:4})
  const frames=['person','place','relation','item'].map((subject,i)=>{
    const {frame}=fixture()
    frame.binding={...frame.binding,subject,source:'source-'+i}
    return frame
  })
  const wakes=frames.map(frame=>{
    const p=template.preview(frame,start)
    frame.value=p.value
    return p.wake
  })
  assert.equal(new Set(wakes.map(x=>x.key)).size,4)
  frames[1].now=4
  assert.equal(template.preview(frames[1],wake(wakes[0])).status,'stale')
  assert.equal(template.preview(frames[1],wake(wakes[1])).edge,'pulse')
  assert.equal(template.resolve(frames[0]).elapsed,0)
})

test('completion is a candidate for the native state graph, not implicit authorization to transition',()=>{
  const f=fixture({budget:4})
  const finish=f.step(0,start).wake
  const edge=f.step(4,wake(finish))
  const scope={world_ref:'one',session_ref:'s',branch_ref:'main',archive:'owner',scenario:'local',instance:'x'}
  const frame={...scope,actor:'author',purpose:'preview',node:'pending',epoch:'one',revision:1,now:4}
  const domain={key:'stage',values:['open','closed']}
  const graph={domain:'stage',start:'pending',nodes:[
    {id:'pending',value:'open',next:['done']},{id:'done',value:'closed',next:[],end:true}]}
  const r={key:'finish',from:'pending',to:'done',on:'leave',level:1,
    when:{flag:'admitted'},priority:1,effects:['notify']}
  const facts={flags:{admitted:false}}
  const config={scope,domain,graph,events:['leave'],effects:['notify'],rules:[r],
    access:q=>({...q,allowed:true,revoked:false,clearance:1,facts,
      projection:{get:()=>({key:'stage',value:'open',adopted:true})}}),
    frame:()=>frame,receipt:()=>null}
  const offer={...scope,id:edge.operation,requests:[{kind:edge.edge,sender:'owner',
    source:edge.operation,version:'v1',from:4,until:5}]}
  const native=bindStateTransitions(config)
  assert.equal(native.preview(offer).status,'blocked')
  facts.flags.admitted=true
  assert.equal(native.preview(offer).plan.to,'done')
  const ambiguous=bindStateTransitions({...config,rules:[r,{...r,key:'other'}]})
  assert.equal(ambiguous.preview(offer).status,'ambiguous')
  assert.equal(frame.node,'pending')
})

test('errors and counters do not export source or evidence',()=>{
 const {rule,frame,step}=fixture(gate)
 frame.binding.subject='CANARY'
 step(0,start)
 const before=structuredClone(frame.value)
 assert.deepEqual(rule.report(),{checks:1,errors:0})
 frame.facts=()=>{throw Error('CANARY')}
 assert.throws(()=>step(2,'check'),{code:'DURATION_INVALID',message:'DURATION_INVALID'})
 assert.deepEqual(rule.report(),{checks:2,errors:1})
 assert.deepEqual(frame.value,before)
})

test('native fixed effects own their own cadence. Duration agrees without running effects twice',async()=>{
  const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)))
  const e=new Runtime(initializeState(catalog,{branch_ref:'one'}))
  e.data.runtime.calendar={mode:'SEASON_FIXED',day_hours:10,hour_minutes:6}
  e.newRecord('X_RESOURCE_CYCLES',{quantity:0,enabled:false},'units')
  e.newRecord('X_EFFECT_TYPES',{name:'Test',duration_minutes:9,interval_minutes:3,
    on_tick:[{op:'ADD',target:'X_RESOURCE_CYCLES#units.quantity',value:1}]},'source')
  e.newRecord('X_EFFECT_INSTANCES',{effect_ref:'source',status:'active',started_at:0,expires_at:9,
    next_tick_at:3,stacks:1},'entry')
  e.newRecord('T_DYN_TIMERS',{name:'Other clock',status:'等待',time_basis:'有效用户回合数',due_turn:1},'turn')
  const f=fixture({budget:9,every:3})
  let plan=f.step(0,start), earned=0
  while(plan.wake){
    const {at}=plan.wake
    plan=f.step(at,wake(plan.wake))
    if(plan.edge==='pulse')earned++
    const advance=()=>e.transaction('time'+at,{at},()=>e.tick(3))
    assert.equal(advance().status,'COMMITTED')
    assert.equal(advance().status,'REPLAY')
    assert.equal(e.get('X_RESOURCE_CYCLES#units.quantity'),earned)
  }
  assert.equal(earned,2)
  assert.equal(e.rows('X_EFFECT_INSTANCES').entry.values.status,'expired')
  assert.equal(e.rows('T_DYN_TIMERS').turn.values.status,'等待')
})

test('while gates distinguish an absent switch from missing evidence and own their definitions',()=>{
 const f=fixture()
 const declaration={...base,while:{not:{flag:'closed'}},onLoss:'pause'}
 const modes={closed:'switch',other:'switch'}
 const rule=compileDuration(declaration,{flagModes:modes})
 f.frame.facts=()=>({})
 assert.equal(compileDuration(declaration).preview(f.frame,start).status,'unknown')
 assert.throws(()=>compileDuration(declaration,{flagModes:{}}),{code:'DURATION_INVALID'})
 const other=compileDuration(declaration,{flagModes:{closed:'switch',other:'evidence'}})
 const changed=compileDuration(declaration,{flagModes:{closed:'evidence'}})
 modes.closed='evidence'
 declaration.while.not.is=false
 const plan=rule.preview(f.frame,start)
 assert.equal(plan.status,'ready')
 assert.throws(()=>{plan.value.elapsed=9},TypeError)
 assert.equal(other.resolve({...f.frame,value:plan.value}).status,'active')
 assert.throws(()=>changed.resolve({...f.frame,value:plan.value}),{code:'DURATION_BINDING'})
})

test('periodic eligibility must be established. Expiry has no such dependency',()=>{
 for(const onLoss of ['pause','end']){
  const f=fixture({...gate,onLoss,every:3},6)
  const first=f.step(0,start), current=f.frame.value
  f.frame.facts=()=>({})
  assert.deepEqual(f.step(3,wake(first.wake)),{status:'unknown'})
  assert.equal(f.frame.value,current)
  assert.equal(f.log.size,1)
  f.frame.facts=()=>({stat:{level:3}})
  const lost=f.step(3,wake(first.wake))
  assert.equal(lost.edge,onLoss==='pause'?'pause':'leave')
  assert.equal(lost.value.end,onLoss==='pause'?null:'condition')
  if(onLoss==='pause'){
   f.frame.facts=()=>{throw Error('no evidence available')}
   const end=f.step(6,wake(lost.wake))
   assert.equal(end.value.end,'deadline')
   assert.equal(end.value.elapsed,3)
  }else assert.equal(lost.wake,null)
 }
})

test('receipt replay wins before chronology or evidence. A revoked receipt cannot open the gate',()=>{
 const f=fixture({...gate,budget:5})
 const first=f.step(0,start)
 f.step(5,wake(first.wake))
 let reads=0
 f.frame.facts=()=>{reads++;throw Error('CANARY')}
 assert.deepEqual(f.step(0,start),{status:'replay'})
 assert.throws(()=>f.step(1,'pause'),{code:'DURATION_ORDER'})
 const next=fixture(gate)
 let authorized=true
 next.frame.current=()=>authorized
 next.frame.receipt=()=>{authorized=false;return null}
 next.frame.facts=f.frame.facts
 assert.throws(()=>next.step(0,start),{code:'DURATION_DENIED'})
 assert.equal(reads,0)
})

test('impossible saved values and nonrepresentable boundaries fail before publication',()=>{
 const f=fixture({budget:4},8)
 const first=f.step(0,start)
 for(const patch of [{end:'condition'},{end:'event'},{end:'deadline'},{end:'budget'},
   {elapsed:4,at:4},{at:8},{held:true},{since:1},{manual:0},{unexpected:0}]){
  assert.throws(()=>f.rule.resolve({...f.frame,value:{...first.value,...patch},now:9}),{code:'DURATION_BINDING'})
 }
 const far=Number.MAX_SAFE_INTEGER
 assert.throws(()=>fixture({budget:5}).step(far-4,start),{code:'DURATION_RANGE'})
 assert.equal(fixture({budget:5,every:2}).step(far-4,start).wake.at,far-2)
 assert.equal(fixture({budget:5,every:4},far).step(far-4,start).wake.reason,'deadline')
 assert.equal(fixture({budget:5},far).step(far,start).status,'blocked')
})

function pair(){
 const old=fixture({every:5}), fresh=fixture({...gate,budget:9})
 old.step(0,start)
 fresh.frame.binding.generation='two'
 old.frame.now=fresh.frame.now=3
 const replace=()=>old.rule.replace(old.frame,fresh.rule,fresh.frame,'switch')
 return {old,fresh,replace}
}
function save(f,p){
 f.log.set(p.operation,p.fingerprint)
 f.frame.value=p.value
}
test('replacement proposes two scoped changes. Both receipts are required on replay',()=>{
 const {old,fresh,replace}=pair()
 const original=old.frame.value
 fresh.frame.facts=()=>({})
 assert.deepEqual(replace(),{status:'unknown'})
 fresh.frame.facts=()=>({stat:{level:3}})
 assert.deepEqual(replace(),{status:'blocked'})
 assert.equal(old.frame.value,original)
 assert.equal(fresh.frame.value,null)
 fresh.frame.facts=()=>({stat:{level:7}})
 const p=replace()
 assert.equal(p.status,'ready')
 assert.deepEqual(replace(),p)
 assert.deepEqual(p.plans.map(x=>x.edge),['leave','enter'])
 assert.deepEqual(p.plans.map(x=>x.value.elapsed),[3,0])
 assert.equal(p.plans[0].wake,null)
 assert.equal(p.plans[1].wake.at,12)
 assert.equal(old.frame.value,original)
 assert.equal(fresh.frame.value,null)
 save(old,p.plans[0])
 assert.throws(replace,{code:'DURATION_CONFLICT'})
 save(fresh,p.plans[1])
 fresh.frame.facts=()=>{throw Error('evidence not needed on replay')}
 assert.deepEqual(replace(),{status:'replay'})
 assert.throws(()=>old.step(3,{type:'cancel',ref:'switch'}),{code:'DURATION_CONFLICT'})
 assert.throws(()=>fresh.step(3,{type:'start',ref:'switch'}),{code:'DURATION_CONFLICT'})
})
test('replacement cannot switch scope, consume a due edge, or survive a revoked owner',()=>{
 for(const field of ['world','history','clock','subject','generation']){
  const {old,fresh,replace}=pair()
  fresh.frame.binding[field]=field==='generation'?old.frame.binding.generation:'other'
  assert.throws(replace,{code:'DURATION_BINDING'})
 }
 const {old,fresh,replace}=pair()
 fresh.frame.now++
 assert.throws(replace,{code:'DURATION_BINDING'})
 old.frame.now=fresh.frame.now=5
 assert.deepEqual(replace(),old.read(5))
 old.frame.now=fresh.frame.now=3
 let live=true
 old.frame.current=()=>live
 fresh.frame.facts=()=>{live=false;return {stat:{level:8}}}
 assert.throws(replace,{code:'DURATION_DENIED'})
 assert.equal(old.log.size,1)
 assert.equal(fresh.log.size,0)
})

test('additive interval proposals match ordered wakes and never pay at the expiry endpoint',()=>{
 for(const budget of [1,5,6,17,35])for(const every of [1,2,3,5,11]){
  const precise=fixture({budget,every}),batch=fixture({budget,every})
  let value=null
  for(const [now,paused] of [[0,false],[2,true],[7,false],[9,true],[11,false],[12,false],[100,false]]){
   let pulses=0
   if(!precise.frame.value)precise.step(now,start)
   else{
    let read=precise.read(now)
    while(read.status==='due'){
     const result=precise.step(read.wake.at,wake(read.wake))
     if(result.edge==='pulse')pulses++
     read=precise.read(now)
    }
    if(!precise.frame.value.end)precise.step(now,paused?'pause':'resume')
   }
   const result=batch.rule.accrue({...batch.frame,now,value},{paused})
   assert.equal(result.pulses,pulses)
   assert.equal(result.value.elapsed,precise.read(now).elapsed)
   assert.equal(result.expired,precise.frame.value.end==='budget')
   if(result.expired)break
   value=result.value
  }
 }
})

test('additive proposals preserve partial progress across an unknown interval and are read-only',()=>{
 const {rule,frame}=fixture({every:3,budget:10})
 const project=(value,now,opts)=>rule.accrue({...frame,value,now},opts)
 const started=project(null,3)
 const first=project(started.value,8)
 assert.equal(first.pulses,1)
 const held=project(first.value,100,{skip:true})
 assert.equal(held.value.elapsed,5)
 assert.equal(held.pulses,0)
 assert.equal(project(held.value,101).pulses,1)
 assert.equal(project(held.value,101,{stop:true}).pulses,0)
 assert.equal(project(held.value,101,{stop:true}).value.end,'cancel')
 assert.equal(first.value.at,8)
 assert.equal(frame.value,null)
 assert.throws(()=>project(held.value,99),{code:'DURATION_ORDER'})
 const gated=fixture({...gate,every:1})
 assert.throws(()=>gated.rule.accrue(gated.frame),{code:'DURATION_INVALID'})
 assert.throws(()=>rule.accrue({...frame,permit:()=>false}),{code:'DURATION_DENIED'})
})

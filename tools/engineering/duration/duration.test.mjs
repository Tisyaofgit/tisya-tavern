import test from 'node:test'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'
import {createGraph} from '../delta/graph.mjs'
import {compileDuration} from './duration.mjs'

const {Timeline,phase}=await product('engine/timeline.mjs')
const {bindStateTransitions}=await product('engine/state-transitions.mjs')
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
  const g=createGraph({sources:{amount:10,input:2,active:false},rules:[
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

test('reads and previews share only fixed counts with the inspection export. No private evidence survives',async()=>{
  const {collectInspectionReport,safeDataInspection}=await product('inspection-report.js')
  const {rule,frame,step}=fixture(gate)
  let current=true, obtain=()=>null
  async function inspect(probe=rule,timeout=500){
    const readData=diagnosticReader({safeDataInspection,obtain,current:()=>current,options:{},api:{},duration:probe})
    const data=(await collectInspectionReport({readData,timeout})).data
    assert.doesNotMatch(JSON.stringify(data),/CANARY/)
    assert.doesNotMatch(JSON.stringify(data.report?.duration??null),/"(generation|subject|fingerprint|elapsed|binding|value|wake)":/)
    return data
  }
  assert.equal((await inspect()).report.duration.status,'empty')
  frame.binding.subject='CANARY'
  step(0,start)
  const before=structuredClone(frame.value)
  assert.deepEqual((await inspect()).report.duration.report,{code:'DURATION_CHECKED',checks:1,errors:0})
  frame.facts=()=>{throw Error('CANARY')}
  assert.throws(()=>step(2,'check'),{code:'DURATION_INVALID'})
  assert.deepEqual((await inspect()).report.duration,{status:'error',report:{code:'DURATION_ERROR',checks:2,errors:1}})
  assert.equal((await inspect({report:()=>null})).report.duration.status,'unavailable')
  await inspect({report:()=>({checks:2,errors:0,secret:'CANARY'})})
  const wait=Promise.withResolvers()
  obtain=()=>wait.promise
  assert.equal((await inspect(rule,5)).status,'timeout')
  wait.resolve(null)
  obtain=()=>{current=false;return null}
  assert.equal((await inspect()).report.duration,undefined)
  assert.deepEqual(rule.report(),{checks:2,errors:1})
  assert.deepEqual(frame.value,before)
})
test('one dispatcher call plans an edge and its dependent outcome. A failed commit leaves neither',async()=>{
  const {createWork}=await import('../dispatch/work.mjs')
  const f=fixture({budget:5})
  const w=f.step(1,start).wake
  f.frame.now=w.at
  const before=f.frame.value
  let refuse=true, commits=0, count=0, proposal, evaluations=0
  const owner='RULE'
  const run=createWork({Timeline,
    parameters:{interval:{owner,check:x=>!!x.binding},count:{owner,check:Number.isSafeInteger}},
    tasks:[
      {id:'change',owner,priority:1,needs:[],reads:['interval'],writes:['interval'],when:()=>true,
        run:({values})=>{
          const p=f.rule.preview({...f.frame,value:values.interval},wake(w))
          proposal=p
          evaluations++
          assert.equal(p.status,'ready')
          return {changes:{interval:p.value},output:{edge:p.edge,operation:p.operation,fingerprint:p.fingerprint}}
        }},
      {id:'outcome',owner,priority:9,needs:['change'],reads:['interval','count'],writes:['count'],
        when:({values})=>values.interval.end==='budget',
        run:({values,upstream})=>{
          assert.equal(upstream.change.edge,'leave')
          return {changes:{count:values.count+1}}
        }}
    ],
    open:()=>{
      // The fixture serves a single stable intent. The owner checks its
      // committed occurrence before admitting another unit of work.
      if(proposal&&f.log.get(proposal.operation)===proposal.fingerprint)return {replay:'already'}
      return {values:{interval:f.frame.value,count},commit:({changes})=>{
        if(refuse)throw Error('refused')
        assert.deepEqual(Object.keys(changes).sort(),['count','interval'])
        f.frame.value=changes.interval
        count=changes.count
        f.log.set(proposal.operation,proposal.fingerprint)
        commits++
        return 'saved'
      }}
    }})
  const request={intentRef:'same-boundary'}
  await assert.rejects(run(request),/refused/)
  assert.equal(f.frame.value,before)
  assert.equal(count,0)
  refuse=false
  assert.deepEqual(await Promise.all([run(request),run(request)]),['saved','saved'])
  assert.equal(await run(request),'already')
  assert.equal(commits,1)
  assert.equal(evaluations,2) // one failure, one retry, no replay work
  assert.equal(count,1)
})
test('native fixed effects own their own cadence. Duration agrees without running effects twice',async()=>{
  const {Runtime}=await product('engine/runtime.mjs')
  const {initializeState}=await product('engine/materials.mjs')
  const {readFileSync}=await import('node:fs')
  const {resolve}=await import('node:path')
  const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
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

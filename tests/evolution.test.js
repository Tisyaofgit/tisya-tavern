import test from 'node:test'
import assert from 'node:assert/strict'
import {compileEvolution,evolutionForms} from '../engine/evolution.mjs'
import {createWorkspaceProgram} from '../engine/workspace-program.mjs'

const clock={at:'tick',cursor:'last',every:2}
const gain={id:'grow',owner:'WORLD',field:'xp',clock,
 steps:[{op:'add',macro:'rate'}],min:0,max:{macro:'cap'},level:'rank',
 thresholds:[{at:10,active:'available',acquired:'learned'}]}
const source={tick:6,last:0,xp:4,rate:3,cap:20,rank:0,available:false,learned:false}

test('published evolution forms match their compiler and reject unknown fields at each level',()=>{
 const select={
  'evolution.root':d=>d,
  'evolution.slot':d=>d.slots[0],
  'evolution.clock':d=>d.slots[0].clock,
  'evolution.threshold':d=>d.slots[0].thresholds[0],
  'evolution.bound':d=>d.slots[0].max
 }
 const example={slots:[{...gain,needs:[],priority:0,speed:2,order:1,match:5,
  clock:{...clock,limit:8},when:{macro:'xp',compare:'lt',valueMacro:'cap'}}]}
 assert.ok(Object.isFrozen(evolutionForms))
 assert.deepEqual(evolutionForms.map(row=>row.id),Object.keys(select))
 assert.equal(compileEvolution(example).tasks.length,1)
 for(const form of evolutionForms){
  const {id,label,fields,required}=form
  assert.ok(label&&[form,fields,required].every(Object.isFrozen))
  assert.equal(new Set(fields).size,fields.length)
  assert.ok(Object.keys(select[id](example)).every(key=>fields.includes(key)))
  for(const key of required){
   const missing=structuredClone(example)
   assert.ok(fields.includes(key)&&Object.hasOwn(select[id](missing),key))
   delete select[id](missing)[key]
   assert.throws(()=>compileEvolution(missing),{code:'EVOLUTION_DEFINITION'})
  }
  const extra=structuredClone(example)
  select[id](extra).unknown=0
  assert.throws(()=>compileEvolution(extra),{code:'EVOLUTION_DEFINITION'})
 }
})

function fixture(slots,raw=source,{parameters={},tasks=[],diagnose}={}){
 const state=structuredClone(raw),commits=[],requests=[]
 const plan=compileEvolution({slots})
 const run=createWorkspaceProgram({
  parameters:{...Object.fromEntries(Object.keys(raw).map(k=>[k,{owner:'WORLD',check:()=>true}])),...parameters},
  tasks:[...plan.tasks,...tasks],diagnose,
  open({keys}){
   requests.push([...keys])
   return {values:{...state},commit(result){
    commits.push(result)
    Object.assign(state,result.changes)
    return result
   }}
  }
 })
 return {run,state,commits,requests,plan}
}

test('one clock, per-step gates and an event pass a level to an authorized dependent, once per occurrence',async()=>{
 const rule={...gain,when:{macro:'tick',compare:'gte',value:'4'}}
 const next={id:'reserve',owner:'STORE',needs:['grow'],event:'camp',field:'charge',steps:[{op:'add',macro:'rank'}]}
 const state={...source,charge:0}
 assert.throws(()=>fixture([rule,next],state),{code:'WORK_ACCESS'})
 const f=fixture([next,rule,structuredClone(rule)],state,{parameters:{
  rank:{owner:'WORLD',readers:['STORE'],check:Number.isSafeInteger},charge:{owner:'STORE',check:Number.isFinite}
 }})
 assert.equal(f.plan.tasks.length,2)
 const event={intentRef:'camp:1',input:{event:'camp'}}
 const [a,b]=await Promise.all([f.run(event),f.run(event)])
 assert.deepEqual(a,b)
 assert.equal(f.commits.length,1)
 assert.deepEqual(f.requests,[Object.keys(state).sort()])
 assert.deepEqual(a.changes,{xp:10,last:6,rank:1,available:true,learned:true,charge:1})
 assert.equal(a.records.find(r=>r.code==='EVOLUTION_ACQUIRED').count,1)
 await f.run({...event,intentRef:'camp:2'})
 assert.equal(f.commits.length,1)
})

test('a local feedback loop can leave and revisit the same level without re-awarding it',async()=>{
 const f=fixture([{...gain,steps:[
  {op:'add',macro:'rate',when:{macro:'available',compare:'eq',value:'false'}},
  {op:'subtract',macro:'rate',when:{macro:'available',compare:'eq',value:'true'}}
 ]}],{...source,xp:9,tick:9})
 const {records}=await f.run({intentRef:'t9'})
 assert.deepEqual(f.state,{...source,xp:9,tick:9,last:8,learned:true})
 const counts=Object.fromEntries(records.map(r=>[r.code,r.count]))
 assert.deepEqual(counts,{EVOLUTION_STEPS:4,EVOLUTION_APPLIED:4,EVOLUTION_ENTERED:2,EVOLUTION_ACQUIRED:1,EVOLUTION_LEFT:2})
 f.state.tick=10
 const again=await f.run({intentRef:'t10'})
 assert.deepEqual(again.changes,{last:10,xp:12,rank:1,available:true})
 assert.ok(!again.records.some(r=>r.code==='EVOLUTION_ACQUIRED'))
})

test('a dormant step consumes its own interval and different clocks keep independent cursors',async()=>{
 const f=fixture([{...gain,when:{all:[{macro:'tick',compare:'gt',value:'4'},{macro:'awake',compare:'eq',value:'true'}]}},
  {id:'tide',owner:'WORLD',field:'depth',clock:{...clock,cursor:'seen',every:3},steps:[{op:'subtract',value:'0.25'}]}],
 {...source,tick:5,awake:false,depth:5,seen:0})
 await f.run({intentRef:'late'})
 assert.deepEqual(f.state,{...source,tick:5,awake:false,last:4,depth:4.75,seen:3})
 f.state.awake=true
 await f.run({intentRef:'same'})
 assert.equal(f.commits.length,1)
 f.state.tick=7
 await f.run({intentRef:'more'})
 assert.deepEqual(f.state,{...source,tick:7,awake:true,last:6,xp:7,depth:4.5,seen:6})
})

test('targeted calls collect one clock prerequisite, then pass its result to two subscribers',async()=>{
 const reports=[]
 const subscriber=key=>({id:key,owner:'WORLD',event:'observe',field:key,needs:['grow'],steps:[{op:'add',macro:'rank'}]})
 const f=fixture([gain,subscriber('left'),subscriber('right'),subscriber('unrequested')],
  {...source,left:0,right:0,unrequested:0},{diagnose:r=>reports.push(r)})
 const request=(...targets)=>f.run({intentRef:'observe1',targets,input:{event:'observe'}})
 await Promise.all([request('left','left'),request('right','grow')])
 assert.deepEqual([f.state.xp,f.state.last,f.state.left,f.state.right,f.state.unrequested],[13,6,1,1,0])
 assert.equal(f.requests.length,1)
 assert.ok(!f.requests[0].includes('unrequested'))
 assert.equal(f.commits.length,1)
 assert.equal(reports.length,1)
 assert.deepEqual([reports[0].started,reports[0].waves],[3,2])
})

test('ordered event writers share a bounded value, keep distinct effects and expose only counts to diagnostics',async()=>{
 const step={owner:'WORLD',field:'lake.stock',event:'rain',steps:[{op:'add',macro:'rain'}],
  min:{macro:'floor'},max:{base:'tank',steps:[{op:'subtract',macro:'loss'}]}}
 const reports=[]
 const f=fixture([{...step,id:'gain'},{...step,id:'gain2'},
  {...step,id:'loss',priority:10,steps:[{op:'subtract',value:'30'}]}],
 {'lake.stock':12,tank:40,loss:4,floor:3,rain:20},{diagnose:r=>reports.push(r)})
 await f.run({intentRef:'dry',input:{event:'other'}})
 assert.equal(f.commits.length,0)
 const a=await f.run({intentRef:'private-id',input:{event:'rain'}})
 assert.deepEqual(a.changes,{'lake.stock':36})
 assert.equal(a.records.filter(r=>r.code==='EVOLUTION_APPLIED').length,3)
 f.state.rain=2
 const b=await f.run({intentRef:'next',input:{event:'rain'}})
 assert.deepEqual(b.changes,{'lake.stock':10})
 assert.ok(!/private-id|lake.stock|rain|tank/.test(JSON.stringify([reports,a.records])))
})

test('a bad boundary or unresolved calculation fails the complete occurrence, including earlier proposals',async()=>{
 const faults=[
  [{last:7},gain,'EVOLUTION_CLOCK'],
  [{tick:1.5},gain,'EVOLUTION_CLOCK'],
  [{tick:10},{...gain,clock:{...clock,limit:4}},'EVOLUTION_LIMIT'],
  [{tick:10000},gain,'EVOLUTION_LIMIT'],
  [{cap:-1},gain,'EVOLUTION_BOUNDS'],
  [{cap:null},gain,'EVOLUTION_VALUE'],
  [{available:'true'},gain,'EVOLUTION_VALUE'],
  [{rate:null},gain,'EVOLUTION_VALUE'],
  [{rate:null},{...gain,when:{macro:'rate',compare:'gte',value:'0'}},'EVOLUTION_VALUE'],
  [{rate:0},{...gain,steps:[{op:'divide',macro:'rate'}]},'EVOLUTION_VALUE']
 ]
 for(const [patch,slot,code] of faults){
  const initial={...source,...patch,cost:7}
  const f=fixture([{id:'debit',owner:'WORLD',event:'go',field:'cost',steps:[{op:'subtract',value:'1'}]},
   {...slot,needs:['debit']}],initial)
  await assert.rejects(f.run({intentRef:'invalid',input:{event:'go'}}),{code})
  assert.equal(f.commits.length,0)
  assert.deepEqual(f.state,initial)
 }
})

test('definitions are immutable and identity includes formula semantics, not property order',async()=>{
 const slot=structuredClone(gain)
 const f=fixture([slot])
 assert.ok(Object.isFrozen(f.plan.tasks[0].reads))
 const signature=(...slots)=>compileEvolution({slots}).signature
 assert.equal(f.plan.signature,signature(Object.fromEntries(Object.entries(gain).reverse()),gain))
 slot.steps[0].op='subtract'
 slot.thresholds[0].at=90
 slot.clock.every=200
 assert.notEqual(f.plan.signature,signature(slot))
 await f.run({intentRef:'detach'})
 assert.equal(f.state.xp,13)
 assert.equal(f.state.learned,true)
})

test('conflicting slots, unsafe output aliases, inaccessible sources and malformed rules fail closed',()=>{
 let invoked=0
 const get=()=>{invoked++;return 1}
 const bad=(...slots)=>assert.throws(()=>compileEvolution({slots}),{code:'EVOLUTION_DEFINITION'})
 bad()
 for(const patch of [
  {event:'both'},{clock:null},{clock:{...clock,every:0}},{clock:{...clock,limit:4097}},
  {clock:{...clock,cursor:'tick'}},{clock:{...clock,at:'xp'}},{field:'constructor'},
  {id:'bad id'},{needs:['grow']},{market:0},{min:5,max:4},{min:{macro:'cap',other:1}},
  {thresholds:[{at:2,active:'same',acquired:'same'}]},{thresholds:[{at:1},{at:1}]},
  {thresholds:[{at:0,active:'xp'}]},{thresholds:[{at:0,acquired:'last'}]},
  {when:{conditionRef:'unauthorized'}},{when:{macro:'xp',compare:'unknown',value:'1'}},
  {steps:[{op:'add',get value(){return get()}}]},{steps:[{op:'run',value:'1'}]},
  {steps:[{op:'add',value:'123',macro:'rate'}]}
 ])bad({...gain,...patch})
 bad({...gain,get min(){return get()}})
 bad({...gain,max:{get macro(){return get()}}})
 bad({...gain,steps:[{op:'subtract',value:{toJSON:get}}]})
 bad({...gain,thresholds:new Array(3)})
 bad(gain,{...gain,priority:1})
 bad(gain,{...gain,id:'sameCursor'})
 bad(gain,{id:'fake',owner:'WORLD',field:'tick',event:'later'})
 assert.equal(invoked,0)
})

test('256 independent clocks retain every cursor and effect while sharing 16 distinct operand frames',async()=>{
 const state={now:16},reports=[]
 const slots=Array.from({length:256},(_,i)=>{
  const field='meter'+i,cursor='last'+i
  state[field]=state[cursor]=0
  return {id:'slot'+i,owner:'WORLD',field,clock:{at:'now',cursor},steps:[{op:'add',value:'1'}]}
 })
 const f=fixture(slots,state,{diagnose:row=>reports.push(row)})
 const result=await f.run({intentRef:'catch-up'})
 const [r]=reports
 assert.deepEqual([r.graphs,r.evaluated,r.evaluationHits,r.started,r.fields,f.commits.length],[1,16,4080,256,512,1])
 for(const {field,clock} of slots){
  assert.equal(result.changes[field],16)
  assert.equal(result.changes[clock.cursor],16)
 }
 f.state.now++
 f.state.meter0=99
 await f.run({intentRef:'next'})
 assert.equal(f.state.meter0,100)
 assert.equal(f.state.meter1,17)
 assert.deepEqual([reports[1].evaluated,reports[1].evaluationHits],[2,254])
})

const axis=[{id:'level',label:'读数',min:0,max:100}]
test('bound score gates see each pre-step value, share by input and never become stored facts',async()=>{
 const state={tick:16},reports=[],slots=Array.from({length:256},(_,i)=>{
  const field='load'+i,cursor='last'+i
  state[field]=state[cursor]=0
  return {id:field,field,owner:'WORLD',clock:{at:'tick',cursor},
   scores:{fit:{dimensions:axis,profile:{读数:{max:9}},current:{level:field}}},
   when:{macro:'fit',compare:'gt',value:'0'},steps:[{op:'add',value:'1'}]}
 })
 const f=fixture(slots,state,{diagnose:r=>reports.push(r)})
 await f.run({intentRef:'first'})
 const [r]=reports
 assert.deepEqual([r.scores,r.scoreHits,r.fields,f.commits.length],[11,4085,512,1])
 assert.deepEqual(f.requests[0],Object.keys(state).sort())
 assert.ok(!Object.hasOwn(f.state,'fit'))
 for(const {field,clock} of slots)assert.deepEqual([f.state[field],f.state[clock.cursor]],[10,16])
 f.state.tick=17
 f.state.load0=2
 await f.run({intentRef:'changed'})
 assert.deepEqual([reports[1].scores,reports[1].scoreHits,f.state.load0,f.state.load1],[2,254,3,10])
})

test('a projected difference can serve as a signed operand, a bound, and a gate in another wave',async()=>{
 const ref={dimensions:axis,current:{level:'now'},reference:{读数:'then'},comparison:{mode:'offset',weights:{读数:1}}}
 const scale={id:'scale',owner:'WORLD',field:'balance',event:'next',scores:{delta:ref},
  steps:[{op:'add',macro:'delta'}],min:{base:'delta',steps:[{op:'subtract',value:'1'}]}}
 const ship={id:'ship',needs:['scale'],owner:'WORLD',field:'other',event:'next',scores:{delta:ref},
  when:{macro:'balance',compare:'gte',valueMacro:'delta'},max:{macro:'delta'}}
 const reports=[]
 const f=fixture([scale,ship],{balance:0,other:9,now:10,then:12},{diagnose:r=>reports.push(r)})
 const request=intentRef=>f.run({intentRef,input:{event:'next'}})
 await request('reverse')
 assert.deepEqual([f.state.balance,f.state.other,reports[0].scores,reports[0].scoreHits],[-2,-2,1,1])
 f.state.then=10
 await request('flat')
 assert.equal(f.state.balance,-1)
 for(const value of [null,101,'missing']){
  f.state.then=value
  const before={...f.state}
  await assert.rejects(request('unknown-'+value),{code:'EVOLUTION_VALUE'})
  assert.deepEqual(f.state,before)
 }
 assert.equal(f.commits.length,2)
})

test('local scores reject cycles, unused definitions, incomplete bindings and output shadowing',()=>{
 const metric={dimensions:axis,current:{level:'data'},profile:{level:{min:0}}}
 const slot={id:'x',owner:'WORLD',field:'stock',event:'event',steps:[{op:'add',macro:'fit'}],scores:{fit:metric}}
 const build=patch=>compileEvolution({slots:[{...slot,...patch}]})
 assert.deepEqual([...build({}).tasks[0].reads].sort(),['data','stock'])
 for(const patch of [{field:'fit'}, {scores:{}},{scores:null},{scores:{fit:metric,extra:metric}},
  {thresholds:[{at:2,active:'fit'}]}, {scores:{fit:{...metric,current:{level:'fit'}}}},
  {scores:{fit:{...metric,current:{}}}},{scores:{fit:{...metric,reference:{level:'data'}}}},
  {scores:{fit:{...metric,current:{读数:'data',level:'data'}}}}])
  assert.throws(()=>build(patch),{code:'EVOLUTION_DEFINITION'})
})

test('a rejected step never evaluates an unneeded score or borrows an undeclared permission',async()=>{
 const plan=compileEvolution({slots:[{id:'x',owner:'WORLD',field:'stock',event:'pull',
  scores:{result:{dimensions:axis,current:{level:'stock'},profile:{读数:{min:1}}}},
  when:{macro:'stock',compare:'gt',value:'0'},steps:[{op:'add',macro:'result'}]}]})
 const reports=[]
 let stock=0,writes=0
 const run=createWorkspaceProgram({tasks:plan.tasks,permit:()=>false,diagnose:r=>reports.push(r),
  parameters:{stock:{owner:'WORLD',check:Number.isFinite}},
  open(){return {values:{stock},commit(){writes++;return {}}}}
 })
 const draw=intentRef=>run({intentRef,input:{event:'pull'}})
 await draw('idle')
 assert.equal(reports[0].scores,0)
 stock=1
 await assert.rejects(draw('blocked'),{code:'WORK_ACCESS'})
 assert.deepEqual([reports[1].scores,writes],[0,1])
})

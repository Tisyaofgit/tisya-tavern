import test from 'node:test'
import assert from 'node:assert/strict'
import {createGraph} from './graph.mjs'

const calc=(key,needs,compute)=>({key,needs,compute})
const doubled=calc('y',['x'],s=>2*s.x)
const basic=extras=>createGraph({sources:{x:1},rules:[doubled],...extras})
function apply(g,patch){const p=g.plan(patch);g.accept(p);return p}

test('rejects duplicate owners, unresolved fields, unsupported cycles and undeclared reads',()=>{
 assert.throws(()=>basic({rules:[doubled,doubled]}),{code:'DELTA_DUPLICATE'})
 assert.throws(()=>basic({rules:[{...doubled,key:'x'}]}),{code:'DELTA_DUPLICATE'})
 assert.throws(()=>basic({rules:[{...doubled,needs:['z']}]}),{code:'DELTA_MISSING'})
 assert.throws(()=>basic({rules:[calc('a',['b'],()=>0),calc('b',['a'],()=>1)]}),{code:'DELTA_CYCLE'})
 assert.throws(()=>basic({rules:[calc('z',['x'],s=>s.wrong)]}),{code:'DELTA_UNDECLARED'})
 assert.throws(()=>basic().plan({y:20}),{code:'DELTA_READ_ONLY'})
})
test('several seeds and paths converge once, independent of declaration order',()=>{
 const calls=[]
 const g=createGraph({sources:{x:1,z:2},rules:[
  calc('end',['x','mid','other'],s=>{calls.push(s.mid);return s.x+s.mid+s.other}),
  calc('other',['z','x'],s=>s.z*s.x),calc('mid',['y'],s=>s.y+1),doubled]})
 const p=g.plan({z:4,x:3})
 assert.deepEqual(p.evaluated,['other','y','mid','end'])
 assert.deepEqual(calls,[3,7])
 assert.equal(p.read('end'),22)
 assert.equal(g.read('end'),6)
 g.accept(p)
 assert.equal(g.read('end'),22)
})
test('no-op, false, zero, null, state and unit changes use value semantics',()=>{
 const start={value:0,unit:'月',state:'known'}
 const g=createGraph({sources:{a:start,b:false,c:null},rules:[calc('n',['a'],s=>s.a.value)]})
 start.value=42
 assert.deepEqual(apply(g,{a:{state:'known',unit:'月',value:0},b:false,c:null}).changed,[])
 assert.deepEqual(apply(g,{a:{value:0,unit:'年',state:'derived'}}).changed,['a'])
 assert.deepEqual(apply(g,{b:0,c:false}).changed,['b','c'])
 assert.equal(g.read('n'),0)
})
test('changing the reference, even with the same value, rebinds actual dependencies',()=>{
 const g=createGraph({sources:{who:'A',A:3,B:3},rules:[
  calc('selected',['A','B','who'],s=>s[s.who]),calc('label',['selected'],s=>'v'+s.selected)]})
 const preview=g.plan({who:'B'})
 assert.deepEqual(preview.changed,['who'])
 assert.deepEqual(g.plan({A:4}).evaluated,['selected','label'])
 g.accept(preview)
 assert.deepEqual(apply(g,{A:5}).evaluated,[])
 assert.deepEqual(apply(g,{B:6}).evaluated,['selected','label'])
 assert.equal(g.read('label'),'v6')
})
test('a fixed output stops propagation even when its inputs changed',()=>{
 const g=createGraph({sources:{a:1,b:2},rules:[calc('sum',['a','b'],s=>s.a+s.b),calc('label',['sum'],s=>String(s.sum))]})
 const p=apply(g,{a:0,b:3})
 assert.deepEqual(p.evaluated,['sum'])
 assert.deepEqual(p.changed,['a','b'])
})
test('a failed calculation cannot leak private text or leave a partial state',()=>{
 const g=basic({rules:[doubled,calc('z',['y'],s=>{if(s.y>3)throw Error('PRIVATE_CANARY');return s.y})]})
 assert.throws(()=>g.plan({x:2}),e=>e.code==='DELTA_FORMULA'&&!e.message.includes('PRIVATE_CANARY'))
 assert.deepEqual([g.read('x'),g.read('y'),g.read('z')],[1,2,2])
 assert.equal(g.report().accepted,0)
 assert.deepEqual(apply(g,{x:0}).changed,['x','y','z'])
})
test('plans belong to one graph and one committed baseline',()=>{
 const g=basic(),other=basic(),a=g.plan({x:3}),b=g.plan({x:4})
 assert.throws(()=>other.accept(a),{code:'DELTA_STALE'})
 g.accept(a)
 assert.throws(()=>g.accept(a),{code:'DELTA_STALE'})
 assert.throws(()=>g.accept(b),{code:'DELTA_STALE'})
 assert.throws(()=>b.read('y'),{code:'DELTA_STALE'})
 assert.equal(other.read('y'),2)
})
test('a single observer sees only changed, still permitted fields once after commit',()=>{
 const g=basic()
 let allow=true
 const events=[]
 const off=g.subscribe(['x','y'],event=>events.push({...event,current:g.read('y')}),k=>allow||k!=='x')
 assert.throws(()=>g.subscribe(['x'],()=>{},()=>false),{code:'DELTA_DENIED'})
 const p=g.plan({x:8})
 assert.equal(events.length,0)
 allow=false
 g.accept(p)
 assert.deepEqual(events,[{changed:['y'],current:16}])
 off();off()
 apply(g,{x:4})
 assert.equal(events.length,1)
 assert.ok(!JSON.stringify(g.report()).includes('"x"'))
})
test('refresh exceptions never roll back accepted facts, reentrant mutation is refused',async()=>{
 const g=basic(),calls=[]
 g.subscribe(['x'],()=>{throw Error('bad window')})
 g.subscribe(['y'],async()=>{throw Error('late failure')})
 g.subscribe(['x'],()=>{try{g.plan({x:9})}catch(error){calls.push(error.code)}})
 apply(g,{x:3})
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(g.read('y'),6)
 assert.equal(g.report().deliveryErrors,2)
 assert.deepEqual(calls,['DELTA_BUSY'])
})
test('returned values cannot mutate sources, invalid and cyclic values fail closed',()=>{
 const g=createGraph({sources:{a:{n:2}},rules:[calc('b',['a'],s=>s.a)]})
 g.read('a').n=9
 const p=g.plan({a:{n:3}})
 p.read('a').n=10
 g.accept(p)
 assert.deepEqual(g.read('b'),{n:3})
 const cycle={};cycle.back=cycle
 for(const a of [NaN,Infinity,undefined,new Date(),cycle,[undefined],Array(4)])
  assert.throws(()=>g.plan({a}),{code:'DELTA_VALUE'})
})
test('disposing the display drops subscriptions and invalidates pending edits',()=>{
 const ctl=new AbortController(),g=basic({signal:ctl.signal}),p=g.plan({x:9})
 g.subscribe(['x'],()=>{throw Error()})
 ctl.abort()
 assert.throws(()=>g.accept(p),{code:'DELTA_STALE'})
 assert.throws(()=>g.read('x'),{code:'DELTA_STALE'})
 assert.equal(g.report().disposed,true)
 assert.equal(g.report().notified,0)
})
test('1,000 deterministic patches match an independent full evaluation with dynamic membership',()=>{
 let seed=71
 const rng=n=>{seed=(1664525*seed+1013904223)>>>0;return seed%n}
 const sources={a:5,b:3,c:7,which:'a',enabled:true}
 const rules=[calc('selected',['a','b','c','which'],s=>s[s.which]),
  calc('sum',['selected','a'],s=>s.selected+s.a),calc('cap',['sum'],s=>Math.min(7,s.sum)),
  calc('condition',['enabled','cap','b'],s=>s.enabled&&s.cap>=s.b)]
 const g=createGraph({sources,rules})
 for(let i=0;i<1000;i++){
  const patch={}
  for(let j=0;j<3;j++){
   const key=['a','b','c','which','enabled'][rng(5)]
   patch[key]=key==='which'?'abc'[rng(3)]:key==='enabled'?rng(4)>1:rng(12)
  }
  const plan=g.plan(patch)
  assert.equal(plan.evaluated.length,new Set(plan.evaluated).size)
  if(i%7===0)continue
  g.accept(plan)
  Object.assign(sources,patch)
  const selected=sources[sources.which],sum=selected+sources.a,cap=Math.min(7,sum)
  assert.deepEqual(rules.map(r=>g.read(r.key)),[selected,sum,cap,sources.enabled&&cap>=sources.b])
 }
})

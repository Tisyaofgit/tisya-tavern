import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from '../rebirth/product.mjs'
import {createGraph} from '../delta/graph.mjs'
import {compileDuration} from '../duration/duration.mjs'

// Characterization of product f3469974 and isolated handbook tools at 0496ccd2.
// These observations are not the acceptance criteria for a future implementation.
const {Runtime}=await product('engine/runtime.mjs')
const {initializeState}=await product('engine/materials.mjs')
const {decide}=await product('engine/condition-engine.mjs')
const {knowledgeConditionValue}=await product('engine/knowledge-retrieval.mjs')
const {worldlineFormSchemas,missingWorldlineSchemas}=await product('engine/worldline-schema.mjs')

test('product | absent, off and on in two condition readers',()=>{
  const c={not:{flag:'declined'}}
  const pairs=[{},{declined:false},{declined:true}].map(flags=>[
    decide(c,{flags}).value,knowledgeConditionValue(c,{flags})
  ])
  assert.deepEqual(pairs,[[true,null],[true,true],[false,false]])
})

test('product | an explicit formula recalculation draws again outside a transaction',()=>{
  const e=new Runtime()
  e.registerTable('T',[{key:'x',type:'NUMBER'}])
  e.newRecord('T',{x:1},'r')
  e.record('T','r').formulas={x:'DICE(100)'}
  const first=e.get('T#r.x'),cached=e.get('T#r.x')
  const prior=structuredClone(e.data.runtime.rng_state)
  e.recalculate()
  assert.notDeepEqual(e.data.runtime.rng_state,prior)
  assert.deepEqual([first,cached,e.get('T#r.x')],[50,50,98])
  assert.equal(e.data.runtime.revision,0)
  assert.equal(Object.keys(e.data.runtime.receipts).length,0)
})

test('product | replay of a committed operation preserves the original draw',()=>{
  const e=new Runtime()
  const first=e.transaction('once',{},()=>e.roll(100))
  assert.equal(first.status,'COMMITTED')
  const rng=structuredClone(e.data.runtime.rng_state)
  const replay=e.transaction('once',{},()=>assert.fail('called twice'))
  assert.equal(replay.status,'REPLAY')
  assert.deepEqual(replay.receipt,first)
  assert.deepEqual(e.data.runtime.rng_state,rng)
})

test('product | two calls for one type and subject produce a count, with no per-source keys',()=>{
  const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json'),'utf8'))
  const e=new Runtime(initializeState(catalog,{branch_ref:'one'}))
  e.data.runtime.calendar={mode:'SEASON_FIXED',day_hours:10,hour_minutes:6}
  e.newRecord('X_EFFECT_TYPES',{name:'Test',duration_minutes:9,stacking:'stack'},'same')
  // A and B are callers. The existing handler has no source argument in its contract.
  const calls=['A','B'].map(()=>e.operators.APPLY_EFFECT({effect:'same',subject:'target'}))
  assert.equal(calls[0].instance,calls[1].instance)
  const rows=Object.values(e.rows('X_EFFECT_INSTANCES'))
  assert.equal(rows.length,1)
  assert.equal(rows[0].values.stacks,2)
  assert.equal(rows[0].values.source_ref,undefined)
})

test('handbook | duration identity already separates sources',()=>{
  const rule=compileDuration({key:'common',version:'v1',clock:'world'})
  const start=source=>rule.preview({
    binding:{world:'one',history:'main',clock:'world',source,subject:'x',generation:'one',until:null},
    now:0,value:null,facts:()=>({}),current:()=>true,permit:()=>true,receipt:()=>null
  },{type:'start',ref:'event'})
  const a=start('A'),b=start('B')
  assert.equal(a.status,'ready')
  assert.equal(b.status,'ready')
  assert.notEqual(a.operation,b.operation)
  assert.equal(start('A').operation,a.operation)
})

test('handbook | a dependency can switch with no visible value change, inside a declared set',()=>{
  const g=createGraph({sources:{which:'a',a:3,b:3},rules:[
    {key:'result',needs:['which','a','b'],compute:s=>s[s.which]}
  ]})
  const p=g.plan({which:'b'})
  assert.deepEqual(p.evaluated,['result'])
  assert.deepEqual(p.changed,['which'])
  g.accept(p)
  assert.deepEqual(g.plan({a:4}).evaluated,[])
  assert.equal(g.plan({b:5}).read('result'),5)
  assert.throws(()=>g.plan({c:3}),{code:'DELTA_READ_ONLY'})
})

test('product | detecting missing fields alone does not notice optional becoming required',()=>{
  const pack=(required,version)=>({id:'world.test',version,forms:[
    {id:'form',label:'X',fields:[{id:'amount',label:'Y',type:'integer',required}]}
  ]})
  const [table]=worldlineFormSchemas(pack(false,'1.0.0'))
  const next=pack(true,'1.1.0')
  const required=t=>t.fields.find(f=>f.key==='amount').required
  assert.equal(required(table),false)
  assert.equal(required(worldlineFormSchemas(next)[0]),true)
  assert.deepEqual(missingWorldlineSchemas({schema:{[table.id]:table}},next),[])
})

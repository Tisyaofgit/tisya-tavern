import test from 'node:test'
import assert from 'node:assert/strict'
import {compileConditionGate,decide} from '../engine/condition-engine.mjs'
import {knowledgeConditionValue} from '../engine/knowledge-retrieval.mjs'
import {bindStateTransitions,stateTransitionsDataReader} from '../engine/state-transitions.mjs'
import {Runtime} from '../engine/runtime.mjs'

const negative={not:{flag:'declined'}}
const mode=kind=>({flagModes:{declined:kind}})
test('the absence of evidence survives negation and an explicitly off-by-default switch is independent',()=>{
 const proof=compileConditionGate(negative,mode('evidence')),toggle=compileConditionGate(negative,mode('switch'))
 for(const [flags,expected] of [[{},[true,null,null,true]],[{declined:false},[true,true,true,true]],[{declined:true},[false,false,false,false]]]){
  const f={flags}
  assert.deepEqual([decide(negative,f).value,knowledgeConditionValue(negative,f),proof.test(f),toggle.test(f)],expected)
 }
 assert.equal(toggle.test({}),true)
 assert.equal(proof.test({}),null)
 assert.equal(compileConditionGate({flag:'declined',is:false},mode('evidence')).test({}),null)
 assert.equal(compileConditionGate({flag:'declined',is:false},mode('switch')).test({}),true)
 for(const x of [null,undefined,{flags:null},{flags:Object.create({declined:false})},
  ...['false',0,1,null,undefined].map(declined=>({flags:{declined}}))]){
  assert.equal(toggle.test(x),null)
  assert.equal(proof.test(x),null)
 }
})

test('condition facts cannot choose or replace the field declaration; only necessary evidence blocks',()=>{
 for(const registry of [{},mode('missing'),{flagModes:Object.create({declined:'switch'})}]){
  assert.throws(()=>compileConditionGate(negative,registry),{code:'CONDITION_FLAG_MODE'})
 }
 const registry={flagModes:{declined:'evidence',closed:'switch'}}
 const input={all:[negative,{flag:'closed'}]}
 const both=compileConditionGate(input,registry),either=compileConditionGate({any:input.all},registry)
 registry.flagModes.declined='switch'
 input.all=[]
 assert.equal(both.test({}),false)
 assert.equal(both.test({flags:{closed:true},flagModes:registry.flagModes}),null)
 assert.equal(either.test({flags:{closed:true}}),true)
 assert.equal(either.test({}),null)
 const vector=compileConditionGate({not:{similar:{'pole.内敛':64,'tag.station':3},min:90}})
 assert.equal(vector.test({tag:{station:2}}),null)
 assert.equal(vector.test({tag:{station:2},pole:{内敛:10}}),true)
 const level=compileConditionGate({not:{stat:'power',min:2}},{stats:['power']})
 assert.equal(level.test({stat:{power:'0'}}),null)
 assert.equal(level.test({stat:{power:0}}),true)
})

test('an owner checks evidence after replay lookup and before mutation, time or random draws',()=>{
 const g=compileConditionGate(negative,mode('evidence')),e=new Runtime()
 e.registerTable('A',[{key:'n',type:'INTEGER'}])
 e.newRecord('A',{n:2},'a')
 const run=facts=>e.transaction('once',{action:'use'},()=>{
  g.require(facts)
  e.delta('A#a.n',-1)
  return e.roll(100)
 })
 const before=structuredClone(e.data.runtime.rng_state)
 assert.equal(run({}).error.code,'CONDITION_UNKNOWN')
 assert.equal(run({flags:{declined:true}}).error.code,'CONDITION_BLOCKED')
 assert.equal(e.data.runtime.revision,0)
 assert.deepEqual(e.data.runtime.rng_state,before)
 assert.equal(e.get('A#a.n'),2)
 assert.equal(run({flags:{declined:false}}).status,'COMMITTED')
 const after=structuredClone(e.data.runtime.rng_state)
 assert.equal(run({}).status,'REPLAY')
 assert.equal(e.get('A#a.n'),1)
 assert.deepEqual(e.data.runtime.rng_state,after)
 assert.deepEqual(g.report(),{checked:3,passed:1,blocked:1,unknown:1,errors:0,stage:'available',code:'CONDITION_PASSED'})
})

test('inspection exposes only fixed codes and counts when evidence is unavailable',()=>{
 const g=compileConditionGate(negative,mode('evidence'))
 assert.equal(g.report().stage,'empty')
 assert.throws(()=>g.require({get flags(){throw Error('PRIVATE')}}),{code:'CONDITION_UNKNOWN'})
 assert.equal(g.report().stage,'unavailable')
 assert.equal(g.report().errors,1)
 assert.doesNotMatch(JSON.stringify(g.report()),/PRIVATE|declined/)
})

function competition(priority,explicit=true){
 const scope={world_ref:'w',session_ref:'s',branch_ref:'b',archive:'a',scenario:'x',instance:'i'}
 const rule={from:'a',to:'b',on:'move',level:1,effects:['once']}
 const frame={...scope,actor:'reader',purpose:'preview',node:'a',epoch:'1',now:1,revision:1}
 const facts={flags:{}}
 const engine=bindStateTransitions({scope,domain:{key:'step',values:['open','shut']},
  graph:{domain:'step',start:'a',nodes:[{id:'a',value:'open',next:['b']},{id:'b',value:'shut',next:[],end:true}]},
  events:['move'],effects:['once'],rules:[
   {...rule,key:'requires',priority,when:negative},
   {...rule,key:'fallback',priority:3,when:{flag:'lamp',is:false}}
  ],registry:explicit?{flagModes:{declined:'evidence',lamp:'switch'}}:{},
  frame:()=>frame,receipt:()=>null,access:q=>({...q,allowed:true,revoked:false,clearance:2,facts,
   projection:{get:()=>({key:'step',adopted:true,value:'open'})}})})
 const event={...scope,id:'once',requests:[{kind:'move',source:'PRIVATE',sender:'S',version:'v1',from:1,until:3}]}
 return {facts,run:()=>engine.preview(event)}
}
test('only missing evidence capable of changing the selected transition blocks advancement',async()=>{
 for(const priority of [3,4]){
  const {run,facts}=competition(priority)
  assert.deepEqual(run(),{status:'blocked',count:0,missingEvidence:true})
  const record=await stateTransitionsDataReader(run)()
  assert.deepEqual(record.stateTransitions,{stage:'empty',eligible:0,code:'STATE_TRANSITION_MISSING_EVIDENCE'})
  assert.doesNotMatch(JSON.stringify(record),/PRIVATE|declined|lamp/)
  facts.flags.declined=true
  assert.equal(run().plan.rule,'fallback')
  facts.flags.declined=false
  assert.equal(run().status,priority===3?'ambiguous':'ready')
 }
 assert.equal(competition(2).run().plan.rule,'fallback')
 const old=competition(4,false)
 assert.deepEqual(old.run(),{status:'blocked',count:0})
 old.facts.flags.lamp=false
 assert.equal(old.run().plan.rule,'fallback')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {createTagRegistry} from '../engine/tag-system.mjs'
import {createDimensions} from '../engine/dimensions.mjs'
import {compileConditionGate,compileProfileScore,validateCondition,decide,evaluate,evidenceValue,selectCandidates}
 from '../engine/condition-engine.mjs'

function registry(){
 const dimensions=createDimensions([
  {id:'weather.temp',label:'温度',aliases:['气温'],min:-50,max:80,unit:'度'},
  {id:'humidity',label:'湿度',min:0,max:100},
 ])
 const fog=dimensions.compile({气温:{target:0,radius:10,min:-10,max:10},湿度:{min:50}})
 return {dimensions,profiles:new Map([['memory.fog',fog]]),flagModes:{ready:'evidence'}}
}
const cold={dimension:'气温',min:-3.5,max:0}
const fog={profile:'memory.fog',min:62.5}
const facts=(t,h)=>({dimension:{'weather.temp':t,humidity:h}})
function check(rule,reg,rows){
 const gate=compileConditionGate(rule,reg)
 for(const [input,expected] of rows){
  assert.equal(gate.test(input),expected)
  assert.equal(decide(rule,input,reg).value,expected)
  assert.equal(evidenceValue(rule,input,reg),expected)
  assert.equal(evaluate(rule,input,reg)==='',expected===true)
 }
}

test('dimension aliases bind to a canonical numeric reading with inclusive signed bounds',()=>{
 const reg=registry()
 check(cold,reg,[[facts(-3.5),true],[facts(-3.6),false],[facts(0),true],[facts(0.1),false],
  [facts(-51),null],[{dimension:{气温:0}},null]])
 check({dimension:'weather.temp',max:-1},reg,[[facts(-50),true],[facts(-1),true],[facts(0),false]])
 check({dimension:'温度',min:0},reg,[[facts(0),true],[facts(80),true],[facts(81),null]])
})

test('profile thresholds recompute from all required facts, including zero and exact fractional ties',()=>{
 const reg=registry(),score=compileProfileScore(fog.profile,reg)
 const input=facts(7.5,50),before=structuredClone(input)
 assert.equal(score(input),62.5)
 check(fog,reg,[[input,true],[facts(8,90),false],[facts(0,100),true],[facts(0,0),false],
  [facts(20),null],[facts(0,101),null]])
 assert.deepEqual(input,before)
 check({profile:fog.profile,max:0},reg,[[facts(0,0),true],[facts(0,75),false],[facts(0),null]])
 assert.equal(score(facts(0)),null)
 assert.equal(score(facts(0,75)),100)
})

test('negation preserves missing evidence and ignores injected scores, inherited readings and accessors',()=>{
 const reg=registry()
 let touched=0
 const unreadable={humidity:80,get 'weather.temp'(){touched++;throw Error('PRIVATE_INPUT')}}
 const hidden={get dimension(){touched++;throw Error('PRIVATE_INPUT')}}
 const unknown=[null,{},hidden,{dimension:unreadable},Object.create(facts(0,90)),
  {dimension:Object.create({'weather.temp':0,humidity:90})},
  ...[undefined,null,'0',false,NaN,Infinity,81].map(n=>facts(n,90)),
  {profile:{'memory.fog':100},score:100,dimensions:reg.dimensions,profiles:reg.profiles}]
 for(const rule of [cold,fog]){
  check({not:rule},reg,unknown.map(x=>[x,null]))
  const injected={...facts(0,90),registry:reg,profile:{'memory.fog':0}}
  assert.equal(decide({not:rule},injected).value,null)
  assert.equal(evidenceValue({not:rule},injected),null)
  assert.throws(()=>compileConditionGate(rule),{code:'FLOW_RULE'})
 }
 const input={...facts(0,90),get profile(){touched++;throw Error('PRIVATE_INPUT')}}
 check(fog,reg,[[input,true],[{...facts(30,80),profile:{'memory.fog':100}},false]])
 assert.equal(touched,0)
})

test('compiled measurements bind a definition once, respect unknown in nested logic and never authorize a candidate',()=>{
 const reg=registry()
 const rule={all:[{flag:'ready'},{any:[cold,{not:fog}]}]}
 const gate=compileConditionGate(rule,reg)
 assert.deepEqual(selectCandidates([{when:fog}],facts(0,90),()=>false,reg),[])
 assert.deepEqual(selectCandidates([{when:fog}],facts(0,90)),[])
 assert.equal(selectCandidates([{when:fog}],facts(0,90),()=>true,reg).length,1)
 rule.all.length=0
 reg.profiles.clear()
 reg.dimensions=null
 const f=(t,h,ready=true)=>({...facts(t,h),flags:{ready}})
 assert.equal(gate.test(f(0)),true)
 assert.equal(gate.test(f(2)),null)
 assert.equal(gate.test(f(2,undefined,false)),false)
 assert.equal(gate.test(f(2,80)),false)
 assert.equal(gate.test(f(30,80)),true)
 assert.throws(()=>gate.require(f('PRIVATE_INPUT',80)),{code:'CONDITION_UNKNOWN'})
 assert.deepEqual(gate.report(),{checked:6,passed:2,blocked:2,unknown:2,errors:0,code:'CONDITION_UNKNOWN',stage:'available'})
 assert.doesNotMatch(JSON.stringify(gate.report()),/PRIVATE_INPUT|memory|temp|humidity/)
})

test('invalid bindings, mixed sources and out-of-domain thresholds fail at registration',()=>{
 const reg=registry()
 for(const rule of [{dimension:'unknown',min:0},{dimension:'温度'},{...cold,min:-51},{...cold,max:81},
  {...cold,min:'-3'},{...cold,max:NaN},{...cold,min:1},{...cold,stat:'temp'},{...fog,score:50},
  {...fog,dimension:'温度'},{...fog,profile:'other'},{...fog,min:-1},{...fog,max:101},{...fog,max:30}]){
  assert.throws(()=>validateCondition(rule,reg),{code:'FLOW_RULE'})
  assert.throws(()=>compileConditionGate(rule,reg),{code:'FLOW_RULE'})
 }
 for(const invalid of [{profiles:reg.profiles},{...reg,profiles:{}},{...reg,dimensions:createDimensions([])}]){
  assert.throws(()=>compileProfileScore(fog.profile,invalid),{code:'FLOW_RULE'})
  assert.equal(evidenceValue(fog,facts(0,70),invalid),null)
 }
})

test('extension pole, vector, dimension and profile share the same namespace at each public entry point',()=>{
 const registry=createTagRegistry([{manifest:{name:'air',version:'1',package:'wind',namespace:'air',schema_version:'1'},
  enabled:true,poles:[{id:'air',label:'气'}],axes:[],chains:[],corpora:[],techniques:[],
  tags:[{id:'fair',label:'天晴',profile:{气:{min:30}}}]}])
 for(const reg of [registry,registry.space,{tagSpace:registry.space}]){
  for(const rule of [{dimension:'气',min:30},{pole:'气',min:30},{profile:'fair',min:50},{similar:{'pole.气':3},min:50}]){
   const gate=compileConditionGate(rule,reg)
   assert.equal(gate.test({dimension:{air:40},pole:{气:40}}),true)
  }
 }
})

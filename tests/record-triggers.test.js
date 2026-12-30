import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateTrigger,validateTrigger} from '../engine/record-triggers.mjs'

const config={
 macros:['进度','加值','天气'].map((name,index)=>({name,mode:'value',subject:['record','player','interaction'][index]})),
 commands:[{name:'推进'},{name:'扣除'}]
}
const turn={name:'巡查',enabled:true,mode:'turn',dice:'d20'}
const condition={name:'开门',enabled:true,mode:'condition',macro:'进度',compare:'gte',value:'3',onPass:'推进'}
const check={...condition,dice:'2d6-2',bonus:'加值',target:'9',test:'gte',onFail:'扣除'}
const idle=matched=>({matched,fired:false,command:null,roll:null})
const evaluate=(trigger,value,previous=null)=>evaluateTrigger(trigger,{read:()=>value,previous})

test('validate only data, known scalar bindings, and unique declared commands',()=>{
 for(const trigger of [condition,turn,check,{...condition,macro:'天气',compare:'eq',value:'雨'}]){
  const copy=validateTrigger(trigger,config)
  assert.deepEqual(copy,trigger)
  assert.ok(Object.isFrozen(copy))
 }
 for(const change of [{macro:'缺失'},{bonus:'缺失'},{onPass:'缺失'},{onFail:'缺失'}])
  assert.throws(()=>validateTrigger({...check,...change},config),{code:'TRIGGER_REFERENCE'})
 for(const patch of [{mode:'form'},{mode:'expression'},{subject:'focus'},{subject:'unknown'}]){
  const other=structuredClone(config)
  Object.assign(other.macros[1],patch)
  assert.throws(()=>validateTrigger(check,other),{code:'TRIGGER_REFERENCE'})
 }
 for(const key of ['macros','commands']){
  const other=structuredClone(config)
  other[key].push(other[key][0])
  assert.throws(()=>validateTrigger(check,other),{code:'TRIGGER_REFERENCE'})
 }
})

test('invalid combinations never read a field or draw a face',()=>{
 const malformed=[{...turn,name:'missing name'},{...turn,enabled:1},{...turn,mode:'auto'},{...turn,macro:'天气'},
  {...turn,test:'lte'},{...turn,target:'3'},{...turn,onFail:'扣除'},{...turn,handler:'run'},
  {...condition,bonus:'加值'},{...condition,compare:'toString'},{...condition,value:'1/2'},
  {...condition,value:'0x10'},{...condition,compare:'eq',value:false},{...condition,onPass:undefined},
  {name:'无动作',mode:'turn',enabled:true}]
 let calls=0
 for(const t of malformed){
  assert.throws(()=>evaluateTrigger(t,{read:()=>calls++,random:()=>calls++}),{code:'TRIGGER_DEFINITION'})
 }
 const getter={...condition}
 Object.defineProperty(getter,'value',{get(){calls++;return '3'}})
 assert.throws(()=>validateTrigger(getter,config),{code:'TRIGGER_DEFINITION'})
 assert.equal(calls,0)
})

test('typed comparisons preserve zero, false, negative fractions, exact text and unknown under negation',()=>{
 const expected={eq:[false,true,false],ne:[true,false,true],lt:[true,false,false],
  lte:[true,true,false],gt:[false,false,true],gte:[false,true,true]}
 for(const [compare,truth]of Object.entries(expected)){
  const trigger={...condition,compare,value:'-0.5'}
  assert.deepEqual([-1,-0.5,0].map(n=>evaluate(trigger,n).matched),truth)
  for(const unknown of [null,undefined,NaN,Infinity,[],{}])assert.deepEqual(evaluate(trigger,unknown),idle(null))
 }
 for(const [actual,literal,matched]of [[false,'否',true],[true,'false',false],[true,'0',null],[0,'0',true],
  ['01','1',false],['雨','雨',true],['雨',' 雨',false],[3,'3 kg',null]]){
  assert.equal(evaluate({...condition,compare:'eq',value:literal},actual).matched,matched)
 }
 assert.deepEqual(evaluate(condition,'3'),idle(null))
 assert.deepEqual(evaluate(condition,4),{matched:true,fired:true,command:'推进',roll:null})
})

test('enter and leave only use confirmed changes, including after unknowns and a cold restart',()=>{
 const observations=[4,5,null,2,1,null,3]
 for(const [mode,expected]of [
  ['condition',[true,true,false,false,false,false,true]],
  ['enter',[true,false,false,false,false,false,true]],
  ['leave',[false,false,false,true,false,false,false]]
 ]){
  let previous=null
  const actual=observations.map(n=>{
   const result=evaluate({...condition,mode},n,previous)
   previous=JSON.parse(JSON.stringify(result.matched??previous))
   return result.fired
  })
  assert.deepEqual(actual,expected)
 }
 assert.deepEqual(evaluate({...condition,mode:'leave'},1),idle(false))
 let calls=0
 assert.deepEqual(evaluateTrigger({...check,enabled:false},{read:()=>calls++,random:()=>calls++}),idle(null))
 assert.equal(calls,0)
})

test('missing or invalid bonuses preserve the last confirmed edge, even on failing observations',()=>{
 let draws=0
 const enter={...check,mode:'enter'}
 for(const progress of [1,4])for(const bonus of [null,'2',false,Infinity,1.5,1000001,-1000001]){
  const result=evaluateTrigger(enter,{previous:progress===1,read:k=>k==='进度'?progress:bonus,random:()=>draws++})
  assert.deepEqual(result,idle(null))
 }
 assert.equal(draws,0)
 let reads=0
 const result=evaluateTrigger({...enter,bonus:'进度'},{read:()=>{reads++;return 3},random:()=>draws++})
 assert.equal(reads,1)
 assert.equal(draws,2)
 assert.deepEqual(result,{matched:true,fired:true,command:'扣除',roll:{faces:[1,2],modifier:1,total:4,passed:false}})
})

test('reject the uint32 tail before modulo, preserve face order and compare inclusive targets',()=>{
 const limit=2**32-4
 for(const [test,target,passed]of [['gte','9',true],['lte','9',true],['gte','10',false],['lte','8',false]]){
  const samples=[limit,2**32-1,limit-1,0]
  const result=evaluateTrigger({...check,test,target},{
   read:()=>4,random:()=>samples.shift()
  })
  assert.deepEqual(samples,[])
  assert.deepEqual(result,{matched:true,fired:true,command:passed?'推进':'扣除',
   roll:{faces:[6,1],modifier:2,total:9,passed}})
  assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.roll)&&Object.isFrozen(result.roll.faces))
 }
 assert.deepEqual(evaluateTrigger({...turn,onPass:'推进'},{random:()=>19}),
  {matched:true,fired:true,command:'推进',roll:{faces:[20],modifier:0,total:20,passed:null}})
 assert.equal(evaluateTrigger({...turn,target:'0',test:'lte',onPass:'推进'},{random:()=>0}).command,null)
})

test('dice limits include maximal pools, one die shorthand, signed offsets and the native random path',()=>{
 for(const dice of ['','0d6','101d2','1d1','d0','2d1000001','2.5d6','d6+1000001','d8-1000001','d6+3.5','1d6+1d4','d20\n'])
  assert.throws(()=>validateTrigger({...turn,dice},config),{code:'TRIGGER_DICE'})
 for(const target of ['1.2','1e3','',5,'9007199254740992'])
  assert.throws(()=>validateTrigger({...check,target},config),{code:'TRIGGER_DICE'})
 const high=evaluateTrigger({...turn,dice:'100D1000000+1000000'},{random:()=>999999})
 assert.equal(high.roll.faces.length,100)
 assert.equal(high.roll.total,101000000)
 const low=evaluateTrigger({...turn,dice:'d2-1000000'},{random:()=>2**32-1})
 assert.equal(low.roll.total,-999998)
 const native=evaluateTrigger({...turn,dice:'100d20'})
 assert.equal(native.roll.faces.length,100)
 assert.ok(native.roll.faces.every(n=>Number.isInteger(n)&&n>=1&&n<=20))
})

test('a failed provider, invalid random word or stuck source yields only a fixed error',()=>{
 const secret='PRIVATE_CANARY'
 const broken=()=>{throw Error(secret)}
 const safe=code=>error=>error.code===code&&!String(error).includes(secret)&&!JSON.stringify(error).includes(secret)
 for(const random of [broken,()=>null,()=>1.5,()=>-1,()=>2**32,()=>2**32-1]){
  assert.throws(()=>evaluateTrigger(turn,{random}),safe('TRIGGER_RANDOM'))
 }
 assert.throws(()=>evaluateTrigger(condition,{read:broken}),safe('TRIGGER_READ'))
})

test('canonical condition groups cannot mix with macro comparisons; unavailable is never a departure',()=>{
 const gate={...turn,mode:'leave',conditionRef:'existing-rules'}
 assert.doesNotThrow(()=>validateTrigger(gate,config))
 for(const patch of [{mode:'turn'},{macro:'进度'},{compare:'eq'},{value:'0'},{conditionRef:''},{conditionRef:'constructor'}]){
  assert.throws(()=>validateTrigger({...gate,...patch},config),{code:'TRIGGER_DEFINITION'})
 }
 const settings={previous:true,read:()=>assert.fail(),random:()=>2}
 assert.deepEqual(evaluateTrigger(gate,settings),idle(null))
 assert.deepEqual(evaluateTrigger(gate,{...settings,condition:true}),idle(true))
 assert.equal(evaluateTrigger(gate,{...settings,condition:false}).roll.total,3)
})

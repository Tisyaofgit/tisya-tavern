import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluateTrigger,triggerLeaves,triggerSources,validateTrigger} from '../engine/record-triggers.mjs'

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

test('a top-level group excludes a top-level comparison; unavailable is never a departure',()=>{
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

const combined=(when,options={})=>({name:'演出',mode:'condition',enabled:true,when,onPass:'推进',...options})
const stage={macro:'能搭景',compare:'eq',value:'是'}
const weather={macro:'天气',compare:'ne',value:'暴雨'}
const stock={macro:'材料',compare:'gte',value:'20'}
const available={conditionRef:'crew-free'},permit={conditionRef:'permit'}
const performance={...config,macros:[...config.macros,
 {name:'能搭景',mode:'membership',subject:'scene'},{name:'材料',mode:'value',subject:'record'}]}
const group=(key,matched)=>[key,{matched,revision:'v1'}]

test('a permit can override the whole show or just the stock requirement, according to grouping',()=>{
 const whole=combined({any:[{all:[stage,weather,stock,available]},permit]})
 const local=combined({all:[stage,weather,{any:[stock,permit]},available]})
 for(const t of [whole,local])assert.deepEqual(validateTrigger(t,performance),t)
 for(const [site,sky,materials,crew,license,expected] of [
  [true,'晴',20,true,false,[true,true]],
  [true,'晴',19,true,false,[false,false]],
  [true,'晴',null,true,true,[true,true]],
  [true,'暴雨',0,true,true,[true,false]],
  [false,'晴',20,true,true,[true,false]],
  [true,'晴',0,false,true,[true,false]],
  [true,null,20,true,true,[true,null]],
  [true,'晴',20,true,null,[true,true]]
 ]){
  const read=k=>({能搭景:site,天气:sky,材料:materials})[k]
  const groups=new Map([group('crew-free',crew),group('permit',license)])
  const actual=[whole,local].map(t=>evaluateTrigger(t,{read,groups}))
  assert.deepEqual(actual.map(r=>r.matched),expected)
  assert.deepEqual(actual.map(r=>r.command),expected.map(truth=>truth?'推进':null))
 }
})

test('all and any preserve unknowns unless a known operand decides the group in either order',()=>{
 const states=[true,false,null]
 const truth={all:[[true,false,null],[false,false,false],[null,false,null]],
  any:[[true,true,true],[true,false,null],[true,null,null]]}
 for(const [op,table]of Object.entries(truth))for(const terms of [[stage,permit],[permit,stage]]){
  for(const [i,a]of states.entries())for(const [j,b]of states.entries()){
   const t=combined({[op]:terms},{mode:'leave'})
   const settings={read:()=>a,groups:new Map([group('permit',b)]),previous:true}
   const result=evaluateTrigger(t,settings)
   assert.equal(result.matched,table[i][j])
   assert.equal(result.fired,table[i][j]===false)
   if(b===null)assert.deepEqual(evaluateTrigger(t,{...settings,groups:new Map()}),result)
  }
 }
})

test('repeated leaves and a shared dice bonus observe one value, with only one edge and one roll',()=>{
 const t=combined({all:[stock,{any:[{...stock,compare:'lt',value:'21'},weather]}]},
  {mode:'enter',dice:'d6-1',bonus:'材料',target:'21',test:'gte',onFail:'扣除'})
 let reads=0,draws=0
 const io={read:k=>k==='材料'?20+reads++:'暴雨',random:()=>{draws++;return 1}}
 assert.deepEqual(evaluateTrigger(t,io),{matched:true,fired:true,command:'推进',
  roll:{faces:[2],modifier:19,total:21,passed:true}})
 assert.deepEqual([reads,draws],[1,1])
 assert.deepEqual(evaluateTrigger({...t,enabled:false},io),idle(null))
 assert.deepEqual([reads,draws],[1,1])
 assert.deepEqual(evaluateTrigger(t,{...io,read:()=>null}),idle(null))
 assert.deepEqual(evaluateTrigger(t,{...io,read:k=>k==='材料'?20:'晴',previous:true}),idle(true))
 assert.equal(draws,1)
})

test('validate the entire tree and its exclusive source before accessing records, getters or randomness',()=>{
 const wrap=depth=>depth?{any:[wrap(depth-1)]}:weather
 const wide=n=>({all:Array.from({length:n},()=>({...weather}))})
 for(const when of [wrap(4),wide(31)])assert.doesNotThrow(()=>validateTrigger(combined(when),config))
 let calls=0
 const get=()=>{calls++;return weather}
 const cyclic={any:[]};cyclic.any.push(cyclic)
 const leaf=Object.defineProperty({...weather},'value',{get})
 const terms=Object.defineProperty([weather],0,{get})
 const bad=[null,weather,{},[],{not:weather},{all:[]},{any:[]},{any:{}},{all:[null]},
  {all:[weather],any:[weather]},{all:[weather],enabled:true},{any:[{...weather,conditionRef:'gate'}]},
  {any:[weather,{all:[{...stock,value:'1d6'}]}]},{all:[{conditionRef:'constructor'}]},
  {all:[{conditionRef:''}]},{all:[{...weather,onPass:'推进'}]},{any:[leaf]},{all:terms},
  {all:Array(1)},cyclic,wrap(5),wide(32)]
 const mixed=[{mode:'turn'},{macro:'天气'},{compare:'eq'},{value:'0'},permit]
 for(const entry of [...bad.map(node=>combined(node)),...mixed.map(extra=>combined({any:[weather]},extra))]){
  assert.throws(()=>validateTrigger(entry,performance),{code:'TRIGGER_DEFINITION'})
  assert.throws(()=>evaluateTrigger({...entry,dice:'d6'},{read:get,random:get}),{code:'TRIGGER_DEFINITION'})
 }
 assert.equal(calls,0)
})

test('nested references still require declared scalar macros and typed membership comparisons',()=>{
 const gate=leaf=>combined({any:[permit,{all:[leaf]}]})
 assert.doesNotThrow(()=>validateTrigger(gate({...stage,value:'否'}),performance))
 for(const patch of [{compare:'ne'},{value:'1'}])
  assert.throws(()=>validateTrigger(gate({...stage,...patch}),performance),{code:'TRIGGER_DEFINITION'})
 for(const patch of [{mode:'expression'},{mode:'form'},{subject:'focus'},{subject:'matching'}]){
  const other=structuredClone(performance)
  Object.assign(other.macros.at(-1),patch)
  assert.throws(()=>validateTrigger(gate(stock),other),{code:'TRIGGER_REFERENCE'})
 }
 assert.throws(()=>validateTrigger(gate({...stock,macro:'缺失'}),performance),{code:'TRIGGER_REFERENCE'})
 assert.throws(()=>validateTrigger({...gate(stage),bonus:'能搭景',dice:'d6'},performance),{code:'TRIGGER_REFERENCE'})
})

test('the editor revises live leaves, while dispatch keeps only the validated enabled dependencies',()=>{
 const draft=combined({any:[{all:[{...weather},permit,permit]},stock]},{dice:'d6',bonus:'加值'})
 const saved=validateTrigger(draft,performance)
 triggerLeaves(draft)[0].macro='进度'
 assert.equal(draft.when.any[0].all[0].macro,'进度')
 assert.equal(saved.when.any[0].all[0].macro,'天气')
 assert.ok(Object.isFrozen(saved.when.any[0].all[0]))
 const off=combined({all:[stage,available]},{enabled:false})
 const deps=triggerSources([saved,off,{...turn,bonus:'材料'}])
 assert.deepEqual(deps.macros,new Set(['天气','材料','加值']))
 assert.deepEqual(deps.refs,new Set(['permit']))
})

test('shared-rule leaves retain three-valued logic and cannot mix selection types or contain actions',()=>{
 const nested={ruleRef:'child'}
 const rules=[{id:'child',name:'子项',when:{all:[stage]}}]
 const t=combined({any:[nested,stock]},{mode:'leave'})
 const input={...performance,rules}
 assert.doesNotThrow(()=>validateTrigger(t,input))
 const run=(value,amount)=>evaluateTrigger(t,{read:()=>amount,previous:true,decisions:new Map([['child',value]])})
 assert.equal(run(false,19).fired,true)
 assert.deepEqual(run(null,19),idle(null))
 assert.deepEqual(run(null,20),idle(true))
 assert.deepEqual(run(true,null),idle(true))
 for(const other of [stage,permit,{all:[weather]},{onPass:'推进'},{value:'0'}]){
  assert.throws(()=>validateTrigger(combined({all:[{...nested,...other}]}),input),{code:'TRIGGER_DEFINITION'})
 }
 assert.throws(()=>validateTrigger(t,performance),{code:'MACRO_RULE'})
 assert.throws(()=>run('yes',0),{code:'TRIGGER_DEFINITION'})
})

test('a persistent field, independent start and stop decisions cover all 27 observations without a draw',()=>{
 const t={name:'巡演',mode:'state',enabled:true,ruleRef:'start',untilRef:'stop',
  activate:'上台',deactivate:'下台',onEnter:'扣除',onLeave:'推进'}
 const options=[true,false,null]
 for(const active of options)for(const start of options)for(const stop of options){
  const decisions=new Map([['start',start],['stop',stop]])
  const actual=evaluateTrigger(t,{active,previous:!active,decisions,read:()=>assert.fail(),random:()=>assert.fail()})
  if(active===null||stop===null)assert.deepEqual(actual,idle(null))
  else if(active&&stop)assert.deepEqual(actual,{matched:false,fired:true,command:'下台',effect:'推进',roll:null})
  else if(!active&&start&&!stop)assert.deepEqual(actual,{matched:true,fired:true,command:'上台',effect:'扣除',roll:null})
  else if(!active&&!stop&&start===null)assert.deepEqual(actual,idle(null))
  else assert.deepEqual(actual,idle(active))
 }
 assert.deepEqual(evaluateTrigger({...t,enabled:false},{active:true,decisions:new Map([['stop',true]])}),idle(null))
 assert.throws(()=>evaluateTrigger(t,{active:true,decisions:new Map([['stop','yes']])}),{code:'TRIGGER_DEFINITION'})
})

test('sibling timers share a duration definition but check each binding, permission and observation',()=>{
 const t={name:'巡演',mode:'state',enabled:true,ruleRef:'start',pauseRef:'pause',
  activate:'上台',deactivate:'下台',clock:'world',budget:'8',every:'2',onPulse:'推进'}
 const durationPlans=new Map(),stats={}
 function run(subject,now,{prior,paused=false,current=()=>true,patch={},plans=durationPlans}={}){
  const trigger={...t,...patch}
  const binding={world:'w',history:'h',clock:trigger.clock,subject,source:'show',generation:'1'}
  const clock={binding,now,current,prior,axis:'one',durationPlans:plans}
  return evaluateTrigger(trigger,{clock,active:!!prior,stats,decisions:new Map([['start',true],['pause',paused]])})
 }
 const a=run('PRIVATE_A',100),b=run('PRIVATE_B',120)
 assert.notEqual(a.timer.value.binding,b.timer.value.binding)
 assert.deepEqual([durationPlans.size,stats.durationPlanBuilds,stats.durationPlanHits],[1,1,1])
 assert.doesNotMatch(JSON.stringify([[...durationPlans.keys()],stats]),/PRIVATE/)
 const pause=run('PRIVATE_A',104,{prior:a.timer,paused:true})
 const end=run('PRIVATE_B',128,{prior:b.timer})
 assert.deepEqual([pause.paused,pause.pulses,pause.timer.value.elapsed],[true,2,4])
 assert.deepEqual([end.expired,end.pulses,end.command],[true,3,'下台'])
 const resume=run('PRIVATE_A',110,{prior:pause.timer})
 assert.deepEqual([resume.resumed,resume.pulses,resume.timer.value.elapsed],[true,0,4])
 assert.throws(()=>run('PRIVATE_B',125,{prior:a.timer}),{code:'DURATION_BINDING'})
 assert.throws(()=>run('PRIVATE_A',112,{prior:resume.timer,current:()=>false}),{code:'DURATION_DENIED'})
 for(const patch of [{budget:'7'},{every:'3'},{clock:'macro',clockMacro:'时刻'}])run('C',100,{patch})
 assert.equal(durationPlans.size,4)
 assert.deepEqual(run('PRIVATE_A',100,{plans:new Map()}),a)
 assert.deepEqual([stats.durationPlanBuilds,stats.durationPlanHits],[5,6])
})

const paired=(compare='gte',valueMacro='加值')=>({
 name:'检查',mode:'condition',enabled:true,macro:'进度',compare,valueMacro,onPass:'推进'
})

test('two raw macros compare as scalars without parsing either side as a literal',()=>{
 const matrix={eq:[false,true,false],ne:[true,false,true],lt:[true,false,false],
  lte:[true,true,false],gt:[false,false,true],gte:[false,true,true]}
 const testPair=(op,left,right)=>evaluateTrigger(paired(op),{read:key=>key==='进度'?left:right})
 for(const [op,truth]of Object.entries(matrix)){
  assert.deepEqual([-0.75,-0.5,0].map(n=>testPair(op,n,-0.5).matched),truth)
  for(const [a,b]of [[0,false],[1,'1'],[true,'是'],[null,null],['', ''],[' ',' '],[NaN,0],
   [false,undefined],[{},{}],[[],[]],[1,Infinity],[0,'0'],[1,'1.0']]){
   assert.deepEqual(testPair(op,a,b),idle(null))
   assert.deepEqual(testPair(op,b,a),idle(null))
  }
 }
 for(const [left,right,equal]of [[0,0,true],[true,false,false],[false,false,true],['01','1',false],
  ['雨',' 雨',false],['夜','夜',true],['{{门槛}}','{{门槛}}',true]]){
  assert.equal(testPair('eq',left,right).matched,equal)
  assert.equal(testPair('ne',left,right).matched,!equal)
 }
 for(const [a,b]of [['2','10'],[false,true],['昼','夜']])assert.deepEqual(testPair('lt',a,b),idle(null))
})

test('right-hand macros are exclusive data references and may only pick comparable single values',()=>{
 const p=paired()
 const pass=validateTrigger(p,config)
 assert.deepEqual(pass,p)
 assert.ok(Object.isFrozen(pass))
 for(const bad of [{value:'1'},{valueMacro:''},{valueMacro:3},{valueMacro:'{{上限}}'},
  {valueMacro:'constructor'},{valueMacro:'3+4'},{mode:'turn'},{conditionRef:'a'},{ruleRef:'a'},
  {mode:'change'},{when:{all:[stock]}}]){
  assert.throws(()=>evaluateTrigger({...p,...bad},{read:assert.fail,random:assert.fail}),{code:'TRIGGER_DEFINITION'})
 }
 const getter=Object.defineProperty({...p},'valueMacro',{get(){assert.fail('untrusted accessor')}})
 assert.throws(()=>validateTrigger(getter,config),{code:'TRIGGER_DEFINITION'})
 assert.throws(()=>validateTrigger(paired('eq','缺失'),config),{code:'TRIGGER_REFERENCE'})
 for(const replacement of [{mode:'form'},{mode:'expression'},{subject:'focus'},{subject:'matching'}]){
  const other=structuredClone(config)
  Object.assign(other.macros[1],replacement)
  assert.throws(()=>validateTrigger(p,other),{code:'TRIGGER_REFERENCE'})
 }
 const other={...performance,macros:[...performance.macros,
  {name:'日段',mode:'calendar',output:'label'},{name:'费用',mode:'effective'}]}
 for(const [macro,valueMacro,compare]of [['费用','日段','eq'],['能搭景','费用','ne'],
  ['进度','能搭景','gt'],['日段','天气','lte'],['能搭景','日段','eq']]){
  assert.throws(()=>validateTrigger({...p,macro,valueMacro,compare},other),{code:'MACRO_COMPARE'})
 }
 assert.doesNotThrow(()=>validateTrigger(paired('eq','日段'),other))
 assert.doesNotThrow(()=>validateTrigger(paired('ne','能搭景'),other))
})

test('both sides of a nested predicate are collected once, even with aliases, self references and a shared die bonus',()=>{
 const clause={macro:'进度',compare:'gte',valueMacro:'加值'}
 const same={...clause,compare:'eq',valueMacro:'进度'}
 const t=combined({all:[clause,{any:[same,clause]}]},{dice:'d6',bonus:'加值'})
 assert.deepEqual([...triggerSources([t]).macros],['进度','加值'])
 const reads=[],stats={}
 const result=evaluateTrigger(t,{read:key=>{reads.push(key);return 0},random:()=>0,stats})
 assert.deepEqual(reads,['进度','加值'])
 assert.equal(result.roll.total,1)
 assert.equal(stats.macroComparisons,3)
 const unknown=evaluateTrigger(t,{read:()=>null,random:assert.fail,stats})
 assert.deepEqual(unknown,idle(null))
 assert.equal(stats.comparisonUnknown,3)
 assert.equal(stats.macroComparisons,6)
 const leaves=[clause,{macro:'进度',compare:'eq',value:'1'}]
 for(const [op,known,expected]of [['any',1,true],['all',0,false],['any',0,null],['all',1,null]]){
  const view=evaluateTrigger(combined({[op]:leaves}),{read:key=>key==='进度'?known:null})
  assert.equal(view.matched,expected)
 }
})

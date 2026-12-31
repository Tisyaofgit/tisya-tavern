import test from 'node:test';
import assert from 'node:assert/strict';
import {defineParameter,parameterSlots} from '../engine/record-parameters.mjs';
import {evaluateTrigger,triggerSources,validateTrigger} from '../engine/record-triggers.mjs';

const raw={mode:'value',subject:'record',name:'门槛'};
const formula={mode:'effective',name:'折算'};
const clock={mode:'calendar',output:'total',name:'刻度'};
const flag={mode:'membership',subject:'record',name:'选中'};
const config={macros:[raw,formula,clock,flag],commands:[{name:'通过'},{name:'落空'}]};
const roll={name:'判定',mode:'turn',enabled:true,dice:'d2',test:'gte',targetMacro:'门槛',onPass:'通过',onFail:'落空'};

test('parameter declarations constrain allowed sources without allocating a database or retaining a frame',()=>{
 const sources=['value','effective'];
 const slot=defineParameter({ref:'costFrom',literal:'cost',type:'number',sources});
 sources.push('calendar');
 assert.ok(Object.isFrozen(slot));
 assert.ok(slot.accepts(raw));
 assert.ok(slot.accepts(raw,'INTEGER'));
 assert.ok(slot.accepts(formula));
 assert.equal(slot.accepts(raw,'TEXT'),false);
 assert.equal(slot.accepts(raw,undefined),false);
 assert.equal(slot.accepts({...raw,subject:'focus'}),false);
 assert.equal(slot.accepts(clock),false);
 assert.equal(slot.accepts(flag),false);
 const row={costFrom:'折算'};
 assert.equal(slot.reference(row),'折算');
 for(const value of [0,-2.5,null,12,'12',Infinity,NaN,undefined]){
  assert.equal(slot.read(row,key=>{assert.equal(key,'折算');return value;}),Number.isFinite(value)?value:null);
 }
 assert.equal(slot.read({cost:'-2.5'},()=>assert.fail()),-2.5);
 assert.equal(slot.read({cost:'0',...row},()=>assert.fail()),null);
 assert.equal(slot.read({cost:'1e2'}),null);
});

test('literal-only and reference-only consumers keep false, empty text policy and typed identity',()=>{
 const switchSlot=defineParameter({type:'boolean',sources:[]});
 assert.equal(switchSlot.read({value:'false'}),false);
 assert.equal(switchSlot.valid({valueMacro:'选中'}),false);
 assert.equal(switchSlot.accepts(flag),false);
 const named=defineParameter({type:'string',literal:null,sources:['calendar']});
 assert.equal(named.accepts({...clock,output:'label'}),true);
 assert.equal(named.accepts(clock),false);
 assert.equal(named.valid({value:'夜'}),false);
 assert.equal(named.read({valueMacro:'时段'},()=> '夜'),'夜');
 assert.equal(named.read({valueMacro:'时段'},()=> ' '),null);
 assert.equal(parameterSlots.comparison.read({valueMacro:'选中'},()=>false),false);
 assert.equal(parameterSlots.command.read({value:''}),'');
 assert.equal(parameterSlots.command.read({value:'否'}),'否');
 assert.equal(parameterSlots.command.read({valueMacro:'选中'},()=>false),null);
});

test('invalid declarations and ambiguous or executable operands cannot provide a value',()=>{
 for(const spec of [{type:'json'},{sources:['expression']},{literal:'valueMacro'},{literal:null,sources:[]},{ref:'constructor'}])
  assert.throws(()=>defineParameter(spec),{code:'PARAMETER_REGISTRY_INVALID'});
 const slot=parameterSlots.target;
 for(const row of [{},{target:0},{target:'1.2'},{target:'9007199254740992'},{target:'0',targetMacro:'刻度'},
   {targetMacro:'constructor'},{targetMacro:''},{get targetMacro(){assert.fail();}},{get target(){assert.fail();}}]){
  assert.equal(slot.valid(row),false);
  assert.equal(slot.read(row,()=>assert.fail()),null);
 }
});

test('a die target must be a single numeric source and is excluded from inactive reads',()=>{
 for(const targetMacro of ['门槛','折算','刻度'])assert.doesNotThrow(()=>validateTrigger({...roll,targetMacro},config));
 for(const patch of [{target:'0'},{targetMacro:'选中'},{targetMacro:'未登记'},{targetMacro:' '},{test:'lt'},{dice:undefined}])
  assert.throws(()=>validateTrigger({...roll,...patch},config));
 const {test:method,dice,...noRoll}=roll;
 assert.throws(()=>validateTrigger(noRoll,config));
 const trigger={...roll,mode:'enter',macro:'门槛',compare:'gte',value:'0',targetMacro:'折算'};
 const sources=triggerSources([trigger,{...roll,enabled:false,targetMacro:'刻度'}]);
 assert.deepEqual([...sources.macros],['门槛','折算']);
 assert.deepEqual([...sources.byTrigger.get(trigger).eventMacros],['门槛']);
});

test('one scalar reused as condition, bonus and difficulty is read once, including zero and signed targets',()=>{
 for(const test of ['lte','gte'])for(const value of [0,-2,2]){
  let reads=0;
  const trigger={...roll,mode:'condition',macro:'门槛',compare:'eq',valueMacro:'门槛',bonus:'门槛',test};
  const stats={};
  const run=evaluateTrigger(trigger,{read:key=>{reads++;assert.equal(key,'门槛');return value;},random:()=>0,stats});
  assert.equal(reads,1);
  assert.equal(run.roll.passed,test==='gte');
  assert.equal(run.command,test==='gte'?'通过':'落空');
  assert.deepEqual(stats,{targetReads:1,macroComparisons:1});
  assert.deepEqual(Object.keys(run.roll).sort(),['faces','modifier','passed','total']);
 }
});

test('an unavailable integer target consumes no draws or branch, even for a negative check',()=>{
 for(const test of ['lte','gte'])for(const value of [false,1.5,'2',null,undefined,Infinity,NaN,2**53]){
  const stats={};
  const result=evaluateTrigger({...roll,test},{read:()=>value,random:()=>assert.fail(),stats});
  assert.deepEqual(result,{matched:null,fired:false,command:null,roll:null});
  assert.deepEqual(stats,{targetReads:1,targetUnknown:1});
 }
 for(const n of [-1,0,1,2,Number.MAX_SAFE_INTEGER]){
  const {targetMacro,...fixed}=roll;
  for(const test of ['gte','lte']){
   const options={read:()=>n,random:()=>0};
   assert.deepEqual(evaluateTrigger({...roll,test},options),evaluateTrigger({...fixed,target:String(n),test},options));
  }
 }
});

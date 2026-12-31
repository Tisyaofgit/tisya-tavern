import test from 'node:test';
import assert from 'node:assert/strict';
import {createDimensions} from '../engine/dimensions.mjs';

const temp={id:'climate.temp',label:'温度',min:-20,max:50,unit:'度',aliases:['气温']};
const humidity={id:'humidity',label:'湿度',min:0,max:100};
const dims=createDimensions([temp,humidity]);
const reading=(t,h)=>({'climate.temp':t,humidity:h});
const fails=code=>err=>err.code===code&&err.message===code&&!JSON.stringify(err).includes('PRIVATE_INPUT');
const badDefinition=fails('DIMENSION_DEFINITION'),badProfile=fails('DIMENSION_PROFILE');

test('a sparse dimension space resolves registered aliases and keeps units independent of readings',()=>{
 assert.equal(createDimensions().resolve('温度'),null);
 for(const key of ['climate.temp','温度','气温']){
  assert.equal(dims.resolve(key),'climate.temp');
  for(const n of [-20,-3.5,0,50])assert.equal(dims.value(key,n),n);
  for(const n of ['0',null,true,NaN,Infinity,50.1,-21,undefined])assert.equal(dims.value(key,n),null);
 }
 assert.equal(dims.value('其他',0),null);
 assert.equal(dims.resolve('度'),null);
 assert.equal(dims.resolve('constructor'),null);
});

test('range endpoints are inclusive and missing data wins over any missed gate',()=>{
 const plan=dims.compile({气温:{min:-5,max:35},humidity:{min:20}});
 assert.deepEqual(plan.ids,['climate.temp','humidity']);
 assert.equal(plan.score(reading(-5,20)),100);
 assert.equal(plan.score(reading(35,100)),100);
 assert.equal(plan.score(reading(-6,90)),0);
 assert.equal(plan.test(reading(0,0)),false);
 assert.equal(plan.score({'climate.temp':40}),null);
 assert.equal(plan.score({humidity:0}),null);
 assert.equal(plan.score({温度:0,humidity:80}),null);
 assert.equal(plan.test(reading(40,101)),null);
 assert.equal(plan.test(undefined),null);
 assert.equal(plan.test(reading(null,20),0),null);
 assert.equal(dims.compile({湿度:{min:0,max:0}}).score({humidity:0}),100);
});

test('linear falloff is weighted across dimensions but a hard bound vetoes the entire result',()=>{
 const plan=dims.compile({温度:{min:-10,max:15,target:0,radius:20,weight:3},湿度:{target:50,radius:10}});
 assert.equal(plan.score(reading(0,50)),100);
 assert.equal(plan.score(reading(10,50)),62.5);
 assert.equal(plan.test(reading(10,50),62.5),true);
 assert.equal(plan.test(reading(10,50),63),false);
 assert.equal(plan.score(reading(0,65)),75);
 assert.equal(plan.score(reading(16,50)),0);
 assert.equal(plan.score(reading(16,undefined)),null);
 const extreme=dims.compile({温度:{target:0,radius:1,weight:1e308},湿度:{target:10,radius:1,weight:1e308}});
 assert.equal(extreme.score(reading(0,100)),50);
});

test('catalog and compiled profiles do not retain mutable definitions or a previous subject',()=>{
 const def=structuredClone(temp);
 const local=createDimensions([def]);
 const rules={气温:{target:0,radius:10}};
 const plan=local.compile(rules);
 assert.ok(Object.isFrozen(local)&&Object.isFrozen(plan)&&Object.isFrozen(plan.ids));
 def.aliases.push('后来');def.max=0;rules.气温.target=5;
 assert.equal(local.resolve('后来'),null);
 assert.equal(plan.score({'climate.temp':5}),50);
 assert.equal(plan.score({}),null);
 assert.equal(plan.score({'climate.temp':0}),100);
 assert.equal(plan.score(Object.create({'climate.temp':0})),null);
 const values=Object.create(null);
 values['climate.temp']=1;
 assert.equal(plan.score(values),90);
});

test('catalog collisions and malformed definitions fail with a fixed error code',()=>{
 for(const def of [
  {...humidity,id:'climate.temp'},{...humidity,label:'气温'},{...humidity,aliases:['温度']},
  {...humidity,aliases:['私人','私人']},{...humidity,aliases:Array(17).fill('x')},
  {...humidity,unit:42},{...humidity,id:''},{...humidity,label:' '},
  {...humidity,max:Infinity},{...humidity,min:NaN},{...humidity,min:101},
  {...humidity,extra:'PRIVATE_INPUT'},null,{},[]
 ])assert.throws(()=>createDimensions([temp,def]),badDefinition);
 assert.throws(()=>createDimensions(null),badDefinition);
 const definitions=Array.from({length:1025},(_,n)=>({id:'k.'+n,label:'维'+n,min:0,max:1}));
 assert.throws(()=>createDimensions(definitions),badDefinition);
});

test('profiles enforce canonical uniqueness, finite rules, positive radius and weight, and a 64-key budget',()=>{
 const local=createDimensions(Array.from({length:65},(_,n)=>({id:'k.'+n,label:'维'+n,min:0,max:10})));
 const rules=Object.fromEntries(Array.from({length:64},(_,n)=>['维'+n,{max:10}]));
 const plan=local.compile(rules);
 assert.equal(plan.score(Object.fromEntries(plan.ids.map(id=>[id,0]))),100);
 assert.throws(()=>local.compile({...rules,维64:{max:10}}),badProfile);
 for(const profile of [{},null,[],{PRIVATE_INPUT:{min:0}},{温度:{min:0},气温:{min:0}}])
  assert.throws(()=>dims.compile(profile),badProfile);
 for(const rule of [{},{weight:1},{min:2,max:1},{min:'0'},{min:null},{min:-21},{max:51},{target:0},
  {target:0,radius:0},{target:0,radius:Infinity},{min:0,radius:1},{target:-21,radius:1},
  {min:0,weight:0},{min:0,weight:-3},{min:0,weight:NaN},{min:0,extra:true},null,[]])
  assert.throws(()=>dims.compile({温度:rule}),badProfile);
 for(const threshold of [-1,101,'50',NaN])assert.throws(()=>plan.test({},threshold),badProfile);
});

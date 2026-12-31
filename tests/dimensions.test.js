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

const compare=(mode,weights={气温:1})=>dims.compare({mode,weights});
const point=(at,n)=>({at,values:reading(n)});
const forbidden=()=>assert.fail('PRIVATE_INPUT');

test('similarity and difference use domain widths, sparse weights and canonical current readings',()=>{
 const weights={气温:3,humidity:1};
 const alike=compare('similarity',weights),apart=compare('difference',weights);
 assert.ok(Object.isFrozen(alike)&&Object.isFrozen(alike.ids));
 assert.deepEqual(alike.ids,['climate.temp','humidity']);
 assert.deepEqual([alike.min,alike.max],[0,100]);
 weights.气温=0;
 const a=reading(-20,35),b=reading(15,35);
 assert.equal(alike.score(a,b),62.5);
 assert.equal(apart.score(a,b),37.5);
 assert.equal(alike.score(a,b)+apart.score(b,a),100);
 assert.equal(alike.score(a,a),100);
 assert.equal(apart.score(reading(-20,100),reading(50,0)),100);
 assert.equal(compare('difference',{温度:1e308,湿度:1e308}).score(a,b),25);
 for(const bad of [null,reading(45),reading(51,10),reading(false,25),{气温:15,humidity:35},
  Object.create(b),Object.defineProperty(reading(15),'humidity',{get:forbidden})]){
  assert.equal(alike.score(a,bad),null);
  assert.equal(apart.score(bad,b),null);
 }
});

test('offset preserves sign and units, and out-of-domain or unrepresentable values stay unknown',()=>{
 const offset=compare('offset');
 assert.deepEqual([offset.min,offset.max],[-70,70]);
 assert.equal(offset.score(reading(-2.5),reading(0)),-2.5);
 assert.equal(offset.score(reading(50),reading(-20)),70);
 assert.equal(offset.score(reading(50),reading(50)),0);
 assert.equal(offset.score(reading(50),reading(-21)),null);
 const M=Number.MAX_VALUE;
 const huge=createDimensions([{id:'x',label:'x',min:-M,max:M}]);
 const plan=mode=>huge.compare({mode,weights:{x:1}});
 assert.equal(plan('difference').score({x:M},{x:-M}),100);
 assert.equal(plan('similarity').score({x:M},{x:0}),50);
 assert.equal(plan('offset').score({x:M},{x:-M}),null);
 const sample=n=>({at:n,values:{x:n}});
 assert.equal(plan('trend').score(sample(M),[sample(-M),sample(0)]),1);
});

test('trend uses all observations with their real intervals and stable units',()=>{
 const trend=compare('trend');
 const history=[point(0,0),point(1,0)];
 // Least squares through (0,0), (1,0), (4,10) gives 70/26, unlike either endpoint slope.
 assert.ok(Math.abs(trend.score(point(4,10),history)-70/26)<1e-12);
 assert.equal(trend.score(point(4,0),history),0);
 assert.equal(trend.score(point(4,-8),[point(-2,4),point(-1,2)]),-2);
 assert.equal(trend.score(point(1e15+4,8),[point(1e15,0),point(1e15+1,2)]),2);
 assert.equal(trend.score(point(2e-200,2),[point(0,0),point(1e-200,1)]),1e200);
 assert.equal(trend.score(point(2e200,2),[point(0,0),point(1e200,1)]),1e-200);
 const full=Array.from({length:1024},(_,i)=>point(i,4));
 assert.equal(trend.score(point(1024,4),full),0);
 full.push(point(1024,4));
 assert.equal(trend.score(point(1025,4),full),null);
});

test('trend never sorts, imputes, reads getters, inherits a point or skips over a missing observation',()=>{
 const trend=compare('trend'),a=point(0,0),b=point(1,2),c=point(2,4);
 for(const bad of [null,{},[],[a],[b,a],[a,a],[a,c],[a,point(1,51)],[a,point('1',2)],
  [a,point(1,undefined)],[a,Object.create(b)],[a,,b],Object.defineProperty([a,b],1,{get:forbidden}),
  [a,Object.defineProperty(point(1,2),'values',{get:forbidden})]]){
  assert.equal(trend.score(c,bad),null);
 }
 for(const bad of [null,b,point(Infinity,3),point(2,NaN),point(2,-21),
  Object.defineProperty(point(2,4),'at',{get:forbidden}),Object.create(c)]){
  assert.equal(trend.score(bad,[a,b]),null);
 }
 assert.equal(trend.score(c,[a,b]),2);
});

test('comparison rejects unknown modes, duplicate aliases, hidden weights and excessive dimensions',()=>{
 const bad=fails('DIMENSION_COMPARISON'),weights={湿度:1,温度:2};
 for(const mode of ['offset','trend','PRIVATE_INPUT',null])assert.throws(()=>compare(mode,weights),bad);
 for(const weights of [{},null,[],{气温:1,温度:1},{PRIVATE_INPUT:1},
  ...[0,-1,Infinity,NaN,'1',false].map(n=>({温度:n})),
  Object.defineProperty({},'湿度',{value:1}),Object.defineProperty({},'温度',{get:forbidden})]){
  assert.throws(()=>compare('similarity',weights),bad);
 }
 assert.throws(()=>dims.compare({mode:'offset',weights:{温度:1},extra:123}),bad);
 const local=createDimensions(Array.from({length:65},(_,n)=>({id:'k'+n,label:'维'+n,min:0,max:1})));
 const wide=Object.fromEntries(Array.from({length:64},(_,i)=>['k'+i,1]));
 assert.equal(local.compare({mode:'similarity',weights:wide}).score(wide,wide),100);
 assert.throws(()=>local.compare({mode:'difference',weights:{...wide,k64:1}}),bad);
});

test('profile and comparison searches share permission-first reads, stable ties and bounded output',()=>{
 const calls=[];
 const keys=Object.freeze(['hidden','unknown','b','a','b','c','indeterminate']);
 const options={
  allow:key=>{calls.push('a:'+key);return key==='indeterminate'?1:key!=='hidden';},
  read:(key,ids)=>{
   calls.push('r:'+key);
   assert.deepEqual(ids,['climate.temp']);
   assert.ok(Object.isFrozen(ids));
   const n={b:3,a:3,c:-2}[key];
   return {current:reading(n),reference:reading(0),get unrelated(){return forbidden();}};
  }
 };
 const offset=compare('offset');
 assert.deepEqual(offset.search(keys,{...options,min:-2,max:3,topK:2}),[{key:'b',score:3},{key:'a',score:3}]);
 assert.deepEqual(calls,['a:hidden','a:unknown','r:unknown','a:b','r:b','a:a','r:a','a:c','r:c','a:indeterminate']);
 assert.deepEqual(offset.search(keys,{...options,order:'asc',topK:1}),[{key:'c',score:-2}]);
 assert.deepEqual(offset.search(keys,{...options,max:-2}),[{key:'c',score:-2}]);
 assert.deepEqual(offset.search(keys,{...options,allow:()=>false,read:forbidden}),[]);
 const profile=dims.compile({温度:{target:3,radius:10}});
 assert.deepEqual(profile.search(keys,{...options,min:100,topK:1}),[{key:'b',score:100}]);
 assert.deepEqual(profile.search(['a'],{allow:()=>true,read:()=>({current:reading(3)})}),[{key:'a',score:100}]);
 assert.deepEqual(compare('trend').search(['a'],{allow:()=>true,read:()=>({
  current:point(3,9),reference:[point(0,0),point(1,3)]
 })}),[{key:'a',score:3}]);
});

test('malformed search controls are rejected before any candidate lookup',()=>{
 const plan=compare('offset'),bad=fails('DIMENSION_SEARCH'),options={allow:forbidden,read:forbidden};
 for(const fields of [{order:'bad'},{topK:0},{topK:4097},{topK:1.5},{min:1,max:0},{max:NaN},{read:null},
  {min:Infinity},{allow:true},{secret:'PRIVATE_INPUT'}])assert.throws(()=>plan.search(['a'],{...options,...fields}),bad);
 for(const keys of [['a',null],new Array(4097),['a',''],Object.defineProperty(['a'],0,{get:forbidden})])
  assert.throws(()=>plan.search(keys,options),bad);
});

test('a disqualified profile never becomes a recommendation unless zero was explicitly requested',()=>{
 const hard=dims.compile({气温:{max:2}});
 const options={allow:()=>true,read:()=>({current:reading(3)})};
 assert.deepEqual(hard.search(['first','second'],options),[]);
 assert.deepEqual(hard.search(['first'],{...options,min:0,max:0}),[{key:'first',score:0}]);
});

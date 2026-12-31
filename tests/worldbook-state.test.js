import assert from 'node:assert/strict';
import test from 'node:test';
import {compileBookState} from '../engine/worldbook-state.mjs';
import {parseProgramEntry} from '../engine/worldbook-program.mjs';
import {triggerSources} from '../engine/record-triggers.mjs';

const macros=['水位','阈值'].map(name=>({name,subject:'record',mode:'value',table:'T_DYN_ENTITY_GAUGES',recordId:name,field:'value'}));
const high={macro:'水位',compare:'gte',value:'80'};
const low={macro:'水位',compare:'lt',value:'60'};
const warning={conditionRef:'风警'};
const transition=(from,to,when=high,priority=0)=>({from,to,when,priority});
const start=transition('通航','封航');
const define=(transitions,initial='通航')=>({id:'航道',data:{initial,transitions}});
const machine=transitions=>compileBookState(define(transitions),macros);
function frame(level,storm){
 return {facts:new Map([['水位',level]]),groups:new Map([['风警',{matched:storm}]])};
}
function reject(definition){
 assert.throws(()=>compileBookState(definition,macros),error=>{
  assert.equal(error.code,'BOOK_STATE');
  assert.doesNotMatch(JSON.stringify(error),/PRIVATE/);
  return true;
 });
}

test('state headers normalize leaves and move at most one edge through a cycle or to its terminal',()=>{
 const {declarations}=parseProgramEntry({content:'@tisya/1\n@define 天象\n@state 航道 '+JSON.stringify({
  initial:'通航',transitions:[start,transition('封航','通航',low),transition('封航','撤离',warning,4)]
 })});
 const [declaration]=declarations;
 const m=compileBookState(declaration,macros);
 assert.equal(m.name,'航道');
 assert.equal(m.initial,'通航');
 assert.deepEqual(m.whens,[high,low,warning].map(when=>({all:[when]})));
 assert.deepEqual(m.labels,['通航','封航','撤离']);
 const before=frame(80,true);
 assert.equal(m.step('通航',before),'封航');
 assert.equal(m.step('通航',before),'封航');
 assert.deepEqual(before,frame(80,true));
 assert.equal(m.step('封航',frame(70,false)),'封航');
 assert.equal(m.step('封航',frame(59,false)),'通航');
 assert.equal(m.step('封航',frame(59,true)),'撤离');
 assert.equal(m.step('撤离'),'撤离');
 assert.throws(()=>m.step('PRIVATE',frame(80,true)),{code:'BOOK_STATE'});
});

test('ongoing components, self loops, parallel transitions and multiple exits reuse topology checks',()=>{
 const cyclic=machine([start,transition('封航','通航',low),transition('封航','封航',warning,9)]);
 assert.equal(cyclic.step('封航',frame(15,true)),'封航');
 assert.equal(cyclic.step('封航',frame(15,false)),'通航');
 const permanent=machine([transition('通航','通航')]);
 assert.equal(permanent.step('通航',frame(80)),'通航');
 const nested=machine([transition('通航','等待'),transition('等待','通航',low),transition('等待','封航',high),
  transition('封航','封航',high),transition('通航','待命',warning,2),transition('待命','停靠',high),
  transition('停靠','待命',low)]);
 assert.equal(nested.step('通航',frame(90,true)),'待命');
 assert.equal(nested.step('等待',frame(90)),'封航');
 assert.equal(nested.step('停靠',frame(20)),'待命');
 const parallel=machine([start,transition('通航','封航',warning)]);
 assert.equal(parallel.step('通航',frame(81,false)),'封航');
 assert.equal(parallel.step('通航',frame(81,true)),null);
});

test('unknown evidence or a tie can suppress a transition, but never displace a unique higher winner',()=>{
 const viaStorm=p=>transition('通航','避风',warning,p);
 const viaWater=p=>transition('通航','封航',high,p);
 for(const reverse of [false,true]){
  const plan=(a,b)=>machine(reverse?[viaStorm(b),viaWater(a)]:[viaWater(a),viaStorm(b)]);
  assert.equal(plan(3,3).step('通航',frame(80,true)),null);
  assert.equal(plan(3,3).step('通航',frame(80)),null);
  assert.equal(plan(3,4).step('通航',frame(80)),null);
  assert.equal(plan(3,2).step('通航',frame(80)),'封航');
  assert.equal(plan(3,4).step('通航',frame(undefined,true)),'避风');
  assert.equal(plan(3,4).step('通航',frame(80,false)),'封航');
  assert.equal(plan(3,0).step('通航',frame(79)),null);
  assert.equal(plan(3,0).step('通航',frame(79,false)),'通航');
  assert.equal(plan(3,0).step('通航',{}),null);
 }
});

test('all state predicates are available for one frame and only current edges are tested',()=>{
 const tree={any:[{ruleRef:'停船'},{all:[warning,{macro:'水位',compare:'gt',valueMacro:'阈值'}]}]};
 const m=machine([transition('通航','封航',tree),transition('封航','通航',low)]);
 const refs=triggerSources(m.whens.map(when=>({enabled:true,when})),[{id:'停船',when:{all:[high]}}]);
 assert.deepEqual([...refs.refs],['风警']);
 assert.deepEqual([...refs.shared.keys()],['停船']);
 assert.deepEqual(new Set(refs.macros),new Set(['水位','阈值']));
 const view=frame(52,true),stats={};
 view.decisions=new Map([['停船',false]]);
 assert.equal(m.step('封航',view,stats),'通航');
 assert.equal(stats.macroComparisons,undefined);
 assert.equal(m.step('通航',view,stats),null);
 assert.equal(stats.comparisonUnknown,1);
 view.facts.set('阈值',40);
 assert.equal(m.step('通航',view,stats),'封航');
 assert.equal(stats.macroComparisons,2);
 view.facts.clear();
 view.decisions.set('停船',true);
 assert.equal(m.step('通航',view),'封航');
});

test('the compiled machine owns immutable data and cannot act on later edits',()=>{
 const edge=structuredClone(start);
 delete edge.priority;
 const m=machine([edge]);
 edge.to='PRIVATE';
 edge.when.value='900';
 assert.equal(m.step('通航',frame(81)),'封航');
 assert.throws(()=>{m.initial='PRIVATE';},TypeError);
 assert.throws(()=>m.labels.push('PRIVATE'),TypeError);
 assert.throws(()=>{m.whens[0].all[0].value='900';},TypeError);
 assert.equal(m.step('通航',frame(81)),'封航');
});

test('malformed definitions, unreachable islands and executable fields fail before evaluation',()=>{
 const good=define([start]);
 for(const definition of [null,{},[good],{...good,id:'bad.key'},{...good,kind:'entry'},{...good,action:'PRIVATE'},
  {...good,data:{...good.data,operation:'PRIVATE'}},define([]),define([start],'未登记'),
  define([start,transition('遗留','孤岛')]),define([start,transition('孤岛','孤岛')]),
  define([start,transition('孤岛','通航')]),define(Array(129).fill(start))])reject(definition);
 for(const patch of [{from:''},{to:' '},{to:'constructor'},{to:'prototype'},{to:'a'.repeat(65)},{to:3},
  {from:['通航']},{action:'PRIVATE'},{commands:[]},{when:{}},{when:{all:[]}},
  {when:null},{when:{...high,macro:'PRIVATE'}},{when:{...low,extra:'PRIVATE'}},
  {when:{ruleRef:'PRIVATE()'}},{when:{conditionRef:''}},{when:{...high,value:'PRIVATE'}},
  {when:{...high,valueMacro:'阈值'}},{when:{...high,compare:'expr'}}])
  reject(define([{...start,...patch}]));
 for(const priority of [-1,65536,null,1.2,'2',true,NaN,Infinity])reject(define([{...start,priority}]));
 const loop={};loop.all=[loop];
 reject(define([{...start,when:loop}]));
 assert.equal(machine([{...start,priority:65535}]).step('通航',frame(80)),'封航');
});

test('a dependent state reads a declared provider output as text, not an implicit boolean or number',()=>{
 const dependencies=[{name:'潮汐',mode:'bookState'}];
 const test={macro:'潮汐',compare:'eq',value:'退潮'};
 const m=compileBookState(define([transition('通航','搁浅',test)]),dependencies);
 assert.equal(m.step('通航',{facts:new Map([['潮汐','退潮']])}),'搁浅');
 assert.equal(m.step('通航',{facts:new Map([['潮汐','涨潮']])}),'通航');
 assert.equal(m.step('通航',{}),null);
 assert.throws(()=>compileBookState(define([transition('通航','搁浅',{...test,compare:'lt',value:'5'})]),dependencies),
  {code:'BOOK_STATE'});
});

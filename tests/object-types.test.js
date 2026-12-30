import test from 'node:test';
import assert from 'node:assert/strict';
import {compileObjectTypes,validateRequirements} from '../engine/object-types.mjs';

const coordinate=(table,recordId)=>({table,recordId});
const assignment=(table,recordId,...types)=>({...coordinate(table,recordId),types});
const type=(id,parents=[],capabilities=[],label=id)=>({id,label,parents,capabilities});
const registry=()=>({
 types:[
  type('船',['移动地图','建筑'],['航行']),
  type('移动地图',['舞台','交通工具'],['移动']),
  type('建筑',['舞台'],['容纳']),
  type('交通工具',[],['移动']),
  type('舞台',[],['布景','容纳']),
  type('旅店',[],['住宿'])
 ],
 assignments:[
  assignment('T_STATIC_PLACES','船:01','船','旅店'),
  assignment('T_STATIC_PLACES','码头','建筑'),
  assignment('T_STATIC_ITEMS_SKILLS','船:01','交通工具')
 ]
});
const place='T_STATIC_PLACES',ship='船:01';
const mobile={types:['交通工具','建筑'],capabilities:['容纳','航行','住宿']};
const error=(fn,code)=>assert.throws(fn,{code});

test('a single ship serves multiple roles, with transitive and diamond memberships counted once',()=>{
 const api=compileObjectTypes(registry());
 assert.deepEqual(api.stats,{types:6,assignments:3,capabilities:5});
 assert.deepEqual(api.describe(place,ship),{
  types:['船','旅店','移动地图','舞台','交通工具','建筑'],
  capabilities:['航行','移动','布景','容纳','住宿']
 });
 assert.equal(api.matches(place,ship,mobile),true);
 assert.deepEqual(api.list(mobile),[coordinate(place,ship)]);
 assert.deepEqual(api.list({types:['舞台']}),[coordinate(place,ship),coordinate(place,'码头')]);
 assert.deepEqual(api.list({capabilities:['移动']}),[
  coordinate(place,ship),coordinate('T_STATIC_ITEMS_SKILLS',ship)
 ]);
 assert.equal(api.matches(place,'码头',{types:['船']}),false);
 assert.equal(api.matches(place,ship,{types:['建筑','未注册']}),false);
 assert.equal(api.matches(place,ship,{capabilities:['移动','未实现']}),false);
 assert.equal(api.matches(place,ship,{types:['移动']}),false);
 assert.equal(api.describe(place,'不存在'),null);
 assert.equal(api.matches(place,'不存在',mobile),false);
});

test('projecting one authorized binding requires no access to other object bindings',()=>{
 const full=compileObjectTypes(registry());
 const api=compileObjectTypes({types:registry().types,assignments:[]});
 assert.deepEqual(api.list(mobile),[]);
 assert.deepEqual(api.describeTypes(['船','旅店']),full.describe(place,ship));
 assert.deepEqual(api.describeType('建筑'),{types:['建筑','舞台'],capabilities:['容纳','布景']});
 assert.equal(api.describeType('未登记'),null);
 assert.equal(api.supports(['船','旅店'],mobile),true);
 assert.equal(api.supports(['船'],mobile),false);
 for(const ids of [null,[],['船','船'],['失效','船'],['船','__proto__'],'船',new Array(3),{length:1}]){
  assert.equal(api.describeTypes(ids),null);
  assert.equal(api.supports(ids,{types:['船']}),false);
 }
 error(()=>api.supports(['船'],{}),'TYPE_REQUIREMENTS');
});

test('a coordinate uses both stable components, never a label or an ambiguous concatenation',()=>{
 const record=compileObjectTypes({types:[type('a',[],[],'港口'),type('b',[],[],'港口')],
  assignments:[assignment('x:y','z','a'),assignment('x','y:z','b')]});
 assert.deepEqual(record.list({types:['a']}),[coordinate('x:y','z')]);
 assert.equal(record.matches('x','y:z',{types:['a']}),false);
 assert.equal(record.matches('x','y:z',{types:['港口']}),false);
 const empty=compileObjectTypes({types:[],assignments:[]});
 assert.equal(empty.describe('x','y:z'),null);
 assert.deepEqual(empty.list({capabilities:['不存在']}),[]);
});

test('input edits cannot change a compiled edition, and read results cannot mutate future queries',()=>{
 const input=registry(),api=compileObjectTypes(input),before=structuredClone(input);
 const query={types:['旅店']},frozen=validateRequirements(query);
 query.types.length=0;
 input.types.pop();input.assignments[0].types.length=0;
 assert.deepEqual(api.config,before);
 assert.deepEqual(frozen,{types:['旅店']});
 assert.deepEqual(api.list(frozen),[coordinate(place,ship)]);
 function frozenTree(result){
  if(result===null||typeof result!=='object')return;
  assert.equal(Object.isFrozen(result),true);
  for(const value of Object.values(result))frozenTree(value);
 }
 for(const value of [api,frozen,api.list(mobile),api.describeType('船'),api.describe(place,ship)])frozenTree(value);
 assert.throws(()=>api.describe(place,ship).types.pop(),TypeError);
 assert.throws(()=>{api.list(mobile)[0].recordId='other';},TypeError);
 assert.deepEqual(compileObjectTypes(JSON.parse(JSON.stringify(api.config))).list(mobile),api.list(mobile));
 const next=structuredClone(api.config);
 next.types.find(t=>t.id==='旅店').capabilities=[];
 assert.equal(compileObjectTypes(next).matches(place,ship,mobile),false);
 assert.equal(api.matches(place,ship,mobile),true);
});

test('cycles, dangling parents, stale bindings, and duplicates cannot enter the registry',()=>{
 const validate=(types,assignments=[])=>compileObjectTypes({types,assignments});
 error(()=>validate([type('a',['a'])]),'TYPE_CYCLE');
 error(()=>validate([type('a',['b']),type('b',['c']),type('c',['a'])]),'TYPE_CYCLE');
 error(()=>validate([type('a',['missing'])]),'TYPE_REFERENCE');
 error(()=>validate([type('a')],[assignment(place,ship,'a','missing')]),'TYPE_REFERENCE');
 error(()=>validate([type('a'),type('a')]),'TYPE_DUPLICATE');
 error(()=>validate([type('a'),type('b',['a','a'])]),'TYPE_DUPLICATE');
 error(()=>validate([type('a',[],['移','移'])]),'TYPE_DUPLICATE');
 error(()=>validate([type('a')],[assignment(place,ship,'a','a')]),'TYPE_DUPLICATE');
 error(()=>validate([type('a'),type('b')],[assignment(place,ship,'a'),assignment(place,ship,'b')]),'TYPE_DUPLICATE');
 error(()=>validate([type('a')],[assignment(place,ship)]),'TYPE_SCHEMA');
});

test('bounded graphs enforce height in every declaration order and limit total distinct capabilities',()=>{
 const make=n=>Array.from({length:n},(_,i)=>type('节点'+i,i?['节点'+(i-1)]:[]));
 for(const reverse of [false,true]){
  const compile=n=>compileObjectTypes({types:reverse?make(n).reverse():make(n),assignments:[]});
  assert.equal(compile(32).describeType('节点31').types.length,32);
  error(()=>compile(33),'TYPE_DEPTH');
 }
 error(()=>compileObjectTypes({types:make(257),assignments:[]}),'TYPE_LIMIT');
 const capabilities=Array.from({length:512},(_,i)=>'能力'+i);
 const types=[type('甲',[],capabilities),type('乙',[],['新能力'])];
 error(()=>compileObjectTypes({types,assignments:[]}),'TYPE_LIMIT');
 const many=Array.from({length:8193},(_,i)=>assignment(place,'obj-'+i,'甲'));
 error(()=>compileObjectTypes({types:[type('甲')],assignments:many}),'TYPE_LIMIT');
});

test('allow Unicode stable keys but reject empty filters, invalid lists, extra fields and prototype names',()=>{
 const key='中文类型_A-15';
 assert.deepEqual(validateRequirements({types:[key],capabilities:[]}),{types:[key],capabilities:[]});
 assert.doesNotThrow(()=>validateRequirements({types:['甲'.repeat(64)]}));
 for(const id of ['',' ','x.y','x y','x/1','x\n','甲'.repeat(65),'__proto__','prototype','constructor','toString','valueOf',6,false,null]){
  error(()=>validateRequirements({types:[id]}),'TYPE_KEY');
  error(()=>validateRequirements({capabilities:[id]}),'TYPE_KEY');
  error(()=>compileObjectTypes({types:[type(id)],assignments:[]}),'TYPE_KEY');
 }
 for(const input of [null,[],{permit:true},{types:'a'},{types:['a'],any:true},{types:new Array(3)},Object.create(null)])
  error(()=>validateRequirements(input),'TYPE_SCHEMA');
 for(const input of [{},{types:[]},{capabilities:[]},{types:[],capabilities:[]}])
  error(()=>validateRequirements(input),'TYPE_REQUIREMENTS');
 error(()=>validateRequirements({types:['a','a']}),'TYPE_DUPLICATE');
 for(const entry of [type('甲',[],[],' '),type('乙',[],[],'a\nb'),{id:'甲'},{...type('甲'),handler:'run'}])
  error(()=>compileObjectTypes({types:[entry],assignments:[]}),'TYPE_SCHEMA');
 for(const row of [assignment('constructor','id','a'),assignment('A','__proto__','a'),assignment('','id','a'),assignment('A',' x ','a')])
  error(()=>compileObjectTypes({types:[type('a')],assignments:[row]}),'TYPE_SCHEMA');
});

test('no evaluation of getters and no private values in errors, diagnostics or query coordinates',()=>{
 const secret='PrivateTestCanary';
 let calls=0;
 const descriptor={enumerable:true,get(){calls++;return secret;}};
 const item=Object.defineProperty(type('a'),'label',descriptor);
 const ids=Object.defineProperty(['a'],'0',descriptor);
 const hidden=Object.defineProperty(type('b'),'hidden',{value:true});
 const symbols={...type('c'),[Symbol('tag')]:secret};
 for(const entry of [item,hidden,symbols])error(()=>compileObjectTypes({types:[entry],assignments:[]}),'TYPE_SCHEMA');
 error(()=>validateRequirements({types:ids}),'TYPE_SCHEMA');
 const config={types:[type('a',[],[secret],secret)],assignments:[assignment(place,ship,'a')]};
 const api=compileObjectTypes(config);
 assert.equal(api.supports(ids,{types:['a']}),false);
 assert.equal(calls,0);
 assert.doesNotMatch(JSON.stringify([api.stats,api.list({types:['a']})]),/PrivateTestCanary/);
 assert.throws(()=>compileObjectTypes({...config,assignments:[assignment(place,ship,secret)]}),
  e=>e.code==='TYPE_REFERENCE'&&!String(e).includes(secret)&&!JSON.stringify(e).includes(secret));
});

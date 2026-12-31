import test from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../engine/common.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {compileWorldbooks,deliverWorldbooks,preflightWorldbooks} from '../engine/worldbook-runtime.mjs';
import {registerBookReceipt} from '../engine/worldbook-registry.mjs';
import {checkProgram} from '../engine/record-macros.mjs';
import {Runtime} from '../engine/runtime.mjs';

function book(name,...lines){
 return {name,entries:lines.map((content,uid)=>({uid,content:'@tisya/1\n'+content}))};
}
const pack=(id,deps=[],version='1.0.0')=>'@define 一\n@package '+id+' '+JSON.stringify({version,
 dependencies:deps.map(d=>typeof d==='string'?{id:d,range:'*'}:d)});
const ext=(id,...deps)=>book(id,pack(id,deps));
const read=content=>'@entry 读\n---\n'+content;
const val='@macro 水位 {"table":"T_DYN_ENTITY_GAUGES","subject":"record","recordId":"water","field":"value","mode":"value"}';
const machine='@state 港况 {"initial":"开","transitions":[{"from":"开","to":"关","when":{"macro":"水位","compare":"gte","value":"5"}}]}';
const source=book('核心',pack('port')+'\n'+val+'\n'+machine);
function story(){
 const engine=new Runtime();
 const table='T_DYN_ENTITY_GAUGES';
 engine.registerTable(table,[{key:'name',type:'TEXT'},{key:'value',type:'NUMBER'}]);
 engine.newRecord(table,{name:'海面',value:6},'water');
 const snapshot={state:engine.data,contextKey:'synthetic',revision:1};
 let commits=0;
 const reads=[];
 const queries=(opts,source,project)=>createWorkspaceQueries({...opts,select:async f=>f(source)},spec=>{
  reads.push(spec.field);return project(spec);
 });
 function commit(id,draw){
  commits++;
  const r=engine.transaction(id,{id},()=>({source:{kind:'worldbook-program'},bookTurn:registerBookReceipt(engine.data.runtime,id,draw())}));
  assert.equal(r.status,'COMMITTED');
  return r;
 }
 function send(books,n=0,options={}){
  const program=compileWorldbooks(books);
  preflightWorldbooks(program,snapshot);
  return deliverWorldbooks(program,{snapshot,queries,current:()=>true,commit,lineage:'a',type:'normal',
   messages:n?[{role:'assistant',text:'回合'+n,uid:n}]:[],...options});
 }
 return {send,reads,snapshot,commits:()=>commits,runtime:engine.data.runtime,
  set(value){engine.data.tables[table].water.values.value=value;}};
}

test('package graph rejects missing, incompatible, duplicate and cyclic providers before consuming data',()=>{
 const ok=ext('core');
 for(const [books,code] of [
  [[ext('addon','core')],'WORKSHOP_DEPENDENCY_MISSING'],
  [[ext('addon',{id:'core',range:'>=1.1.0'}),ok],'WORKSHOP_DEPENDENCY_VERSION'],
  [[ok,ok],'WORKSHOP_PACKAGE_DUPLICATE'],
  [[ext('a','b'),ext('b','a')],'WORKSHOP_DEPENDENCY_CYCLE'],
  [[ext('a','a')],'WORKSHOP_DEPENDENCY_CYCLE'],
  [[ext('a','core','core'),ok],'BOOK_CONFLICT'],
  [[ext('a',{id:'core',range:'>='}),ok],'WORKSHOP_VERSION_RANGE'],
  [[book('b',pack('bad',[],'01.2.3'))],'BOOK_DECLARATION'],
  [[book('b','@define 一个\n@package foo {"version":"1.0.0","dependencies":null}')],'BOOK_DECLARATION'],
  [[book('b','@define 一个\n@package foo {"version":"1.0.0","commands":[]}')],'BOOK_DECLARATION']
 ])assert.throws(()=>compileWorldbooks(books),{code});
});

test('diamond dependencies share a single cursor, one field and one commit, but preserve authored prose order',async()=>{
 const f=story();
 const root=book('基',source.entries[0].content.split('\n').slice(1).join('\n'),read('原文 {{港况}}'));
 const left=book('左',pack('left',['port'])+'\n@formula 两倍 {"base":"水位","steps":[{"op":"multiply","value":"2"}]}');
 const right=book('右',pack('right',['port'])+'\n@rule 闭港 {"macro":"港况","compare":"eq","value":"关"}');
 const end=book('末',pack('end',['left','right'])+
  '\n@state 灯 {"initial":"白","transitions":[{"from":"白","to":"红","when":{"ruleRef":"闭港"}}]}',
  read('{{灯}} {{两倍}} {{港况}}'));
 const books=[end,right,left,root];
 const a=await f.send(books);
 assert.equal(a.text,'红 12 关\n\n原文 关');
 assert.equal(a.stats.packages,4);assert.equal(a.stats.dependencies,4);
 assert.equal(a.stats.states,2);assert.equal(a.stats.transitions,2);assert.equal(a.stats.steps,2);
 assert.equal(f.commits(),1);assert.deepEqual(f.reads,['value']);
 f.set(2);
 const replay=await f.send(books);
 assert.equal(replay.text,'红 4 关\n\n原文 关');assert.equal(replay.stats.steps,0);
 assert.equal(f.commits(),1);
});

test('an import does not register private pool outlets, interpose a device command, or overwrite caller declarations',()=>{
 for(const [books,code] of [
  [[source,book('外',pack('other'),read('{{港况}}'))],'BOOK_REFERENCE'],
  [[book('池',pack('p'),'@item 天气 雨\n---\n雨'),book('用',pack('u',['p']),read('<%= pick("天气") %>'))],'BOOK_POOL'],
  [[source,book('外',pack('other',['port'])+'\n'+val)],'BOOK_CONFLICT'],
  [[book('错',pack('err')+'\n@formula 总值 {"mode":"value","base":"水位","steps":[]}')],'BOOK_DECLARATION'],
  [[book('错',pack('err')+'\n@form 某表 {"table":"a","columns":[],"onSave":"x"}')],'BOOK_DECLARATION'],
  [[book('错',pack('err')+'\n@macro 假冒 {"mode":"bookState"}')],'MACRO_DEFINITION'],
  [[book('错',pack('err')+'\n@macro 简 {"mode":"form","format":"无","table":"a","subject":"record","recordId":"x"}')],'BOOK_REFERENCE'],
  [[book('错',pack('err')+'\n@calendar 潮 {"source":"field","step":"2","ref":"潮"}')],'MACRO_CALENDAR'],
  [[book('错','@item 无 候选\n@when {"ruleRef":"悬空"}\n---\n字')],'MACRO_RULE'],
  [[book('错','@entry 停\n@chance 0\n@when {"ruleRef":"悬空"}\n---\n字')],'MACRO_RULE']
 ])assert.throws(()=>compileWorldbooks(books),{code});
 assert.throws(()=>checkProgram({commands:[],templates:[],macros:[{name:'假冒',mode:'bookState'}]}),{code:'MACRO_DEFINITION'});
});

test('reopening, version identity, upgrade, downgrade and incompatible occupied nodes are separate decisions',async()=>{
 const f=story();
 const make=(version,body='{{港况}}',state=machine)=>book('重命名'+version,pack('port',[],version)+'\n'+val+'\n'+state,read(body));
 const initial=make('1.2.0');
 const preview=await f.send([initial],0,{commit:undefined});
 assert.equal(preview.text,'开');assert.equal(f.commits(),0);
 assert.equal((await f.send([initial])).text,'关');
 f.set(1);
 assert.equal((await f.send([])).text,'');
 assert.equal((await f.send([make('1.2.0','重写 {{港况}}')])).text,'重写 关');
 assert.equal(f.commits(),1);
 const next=machine.replace('"5"','"8"');
 assert.throws(()=>f.send([make('1.2.0','a',next)]),{code:'BOOK_VERSION_CONTENT'});
 assert.throws(()=>f.send([make('1.3.0','a',next.replace('"关"','"闭"'))]),{code:'BOOK_EDITION'});
 const upgraded=await f.send([make('1.10.0','新 {{港况}}',next)]);
 assert.equal(upgraded.text,'新 关');assert.equal(upgraded.stats.upgrades,1);assert.equal(upgraded.stats.steps,0);
 assert.throws(()=>f.send([initial]),{code:'BOOK_DOWNGRADE'});
 assert.equal(f.commits(),2);
 const heads=f.runtime.bookHeads,slot=Object.keys(heads)[0];
 assert.doesNotMatch(JSON.stringify(f.runtime),/重命名|港况|重写|1\.2\.0.*水位/);
 const nodes=f.runtime.receipts[heads[slot]].result.bookTurn.editions[slot].nodes;
 delete nodes[digest('港况')];
 assert.throws(()=>f.send([make('1.10.0','a',next)]),{code:'BOOK_EDITION'});
});

test('hidden nodes never feed sibling machines and resume when the missing fact becomes available',async()=>{
 const f=story();
 const pkg=book('航标',pack('signal')+
  '\n@state 信号 {"initial":"白","transitions":[{"from":"白","to":"红","when":{"conditionRef":"tide"}}]}'+
  '\n@state 观察 {"initial":"未看","transitions":[{"from":"未看","to":"看见","when":{"all":[{"macro":"信号","compare":"eq","value":"白"},{"conditionRef":"look"}]}}]}',
  read('{{信号}}'),'@entry 观察者\n---\n{{观察}}');
 const seen=look=>({projectConditions:()=>new Map([['look',{matched:look}]])});
 assert.equal((await f.send([pkg],0,seen(false))).text,'未看');
 const hidden=await f.send([pkg],1,seen(true));
 assert.equal(hidden.text,'');assert.equal(hidden.stats.blocked,2);
 const known=await f.send([pkg],2,{projectConditions:()=>new Map([['tide',{matched:true}],['look',{matched:true}]])});
 assert.equal(known.text,'红');
 assert.equal((await f.send([pkg],3,seen(true))).text,'红\n\n未看');
});

test('post-transition predicates and formulas observe the same settled result and do not duplicate reads',async()=>{
 const f=story();
 const pkg=book('公式',pack('gate')+'\n'+val+'\n'+machine+
  '\n@formula 修正 {"base":"水位","steps":[{"op":"add","value":"3","when":{"macro":"港况","compare":"eq","value":"关"}}]}'+
  '\n@rule 变更 {"macro":"修正","compare":"gte","value":"9"}',
  '@entry 观察\n@when {"ruleRef":"变更"}\n---\n{{修正}}');
 assert.equal((await f.send([pkg])).text,'9');
 assert.deepEqual(f.reads,['value']);
});

const atom='@field 时长 {"key":"hours","type":"INTEGER","minimum":0,"required":true,"expression":"{x}小时"}';
const fleet='@table DLC_FLEET {"label":"船灯","fields":["基础名称","时长"]}';
const keeper='@table DLC_KEEPER {"label":"值夜","fields":["时长"]}';
test('one base and one external atom build several tables, scopes, and read-only descriptions without duplicating values',async()=>{
 const f=story(),engine=new Runtime(f.snapshot.state,{},true);
 const root=book('部件',pack('atoms',['tisya.base'])+'\n'+atom);
 const tables=book('灯塔',pack('lamps',['atoms'])+'\n'+fleet+'\n'+keeper);
 const consumer=book('事件',pack('events',['lamps'])+
  '\n@macro 牌 {"table":"DLC_FLEET","subject":"record","recordId":"light","mode":"form","format":"原子"}'+
  '\n@macro 小时 {"table":"DLC_KEEPER","subject":"record","recordId":"night","mode":"value","field":"hours"}',
  read('{{牌}} / {{小时}}'));
 const books=[consumer,tables,root];
 const plan=compileWorldbooks(books);
 assert.equal(plan.counts.builtins,1);
 assert.equal(plan.tables.size,2);
 assert.equal(plan.tables.get('DLC_FLEET').fields[0].key,'name');
 for(const [id,t] of plan.tables){
  engine.registerTable(id,t.fields);
  Object.assign(engine.data.schema[id],{book_owner:t.book_owner,prompt_omit:true});
 }
 engine.newRecord('DLC_FLEET',{name:'朝露',hours:4},'light');
 engine.newRecord('DLC_KEEPER',{hours:0},'night');
 const result=await f.send(books);
 assert.equal(result.text,'朝露，4小时 / 0');
 assert.equal(engine.data.schema.DLC_FLEET.prompt_omit,true);
 assert.equal((await f.send([],1)).text,'');
 assert.equal((await f.send(books,2)).text,result.text);
 assert.throws(()=>compileWorldbooks([...books,book('窥看',pack('other')+
  '\n@macro 偷读 {"table":"DLC_KEEPER","subject":"record","recordId":"night","mode":"value","field":"hours"}')]),{code:'BOOK_REFERENCE'});
});

test('DLC declarations cannot claim a built-in table, overwrite another provider or weaken validation',()=>{
 const make=(name,extra)=>book(name,pack(name,['tisya.base'])+'\n'+atom+'\n'+fleet+(extra?'\n'+extra:''));
 const core=make('owner');
 assert.throws(()=>compileWorldbooks([core,make('other')]),{code:'BOOK_CONFLICT'});
 assert.throws(()=>compileWorldbooks([ext('tisya.base')]),{code:'BOOK_CONFLICT'});
 assert.throws(()=>compileWorldbooks([book('key',pack('key',[{id:'tisya.base',range:'>=2.0.0'}]))]),{code:'WORKSHOP_DEPENDENCY_VERSION'});
 assert.throws(()=>compileWorldbooks([book('shadow',pack('shadow',['owner'])+'\n@field 新增 {"table":"DLC_FLEET","key":"a","type":"TEXT"}'),core]),{code:'BOOK_SCHEMA'});
 for(const invalid of [
  '@table T_CHAR_DOSSIER {"label":"人物","fields":["时长"]}',
  '@table DLC_NEW {"label":"空表"}','@field 伪造 {"key":"row_uuid","type":"TEXT"}',
  '@field 程序 {"type":"EXPR","key":"rule"}','@field 钩子 {"type":"TEXT","key":"name","onSave":"unsafe"}',
  '@field 数量 {"type":"INTEGER","key":"total","minimum":2,"maximum":1}',
  '@field 项目 {"type":"ENUM","key":"kind","enum":["海","海"]}',
  '@field 绝密 {"type":"TEXT","key":"secret"}','@table DLC_REF {"label":"错","fields":["未声明"]}'
 ])assert.throws(()=>compileWorldbooks([make('bad',invalid)]),{code:'BOOK_SCHEMA'});
 assert.throws(()=>compileWorldbooks([book('anon','@define 表\n'+atom)]),{code:'BOOK_SCHEMA'});
});

test('foundation dependencies are opt-in, recursive, reserved and independent of book names',()=>{
 const empty=compileWorldbooks([ext('other')]);
 assert.equal(empty.counts.builtins,0);
 assert.equal(empty.views.size,0);
 const graph=compileWorldbooks([ext('town','tisya.world','tisya.places'),ext('district','tisya.resources')]);
 assert.equal(graph.counts.builtins,5);
 assert.equal(graph.counts.nativeForms,3);
 assert.equal(graph.tables.size,0);
 assert.equal(graph.books.reduce((n,b)=>n+b.entries.length,0),0);
 assert.throws(()=>compileWorldbooks([ext('town',{id:'tisya.places',range:'>=2.0.0'})]),{code:'WORKSHOP_DEPENDENCY_VERSION'});
 for(const id of ['tisya.world','tisya.places','tisya.resources','tisya.rumors','tisya.base'])
  assert.throws(()=>compileWorldbooks([ext(id)]),{code:'BOOK_CONFLICT'});
 const trio=['tisya.organizations','tisya.facilities','tisya.assets'];
 for(const id of ['tisya.workshop',...trio])assert.throws(()=>compileWorldbooks([ext(id)]),{code:'BOOK_CONFLICT'});
 const combined=compileWorldbooks([ext('all','tisya.world','tisya.workshop'),ext('overlap',...trio)]);
 assert.equal(combined.counts.builtins,9);
 assert.equal(combined.counts.nativeForms,6);
 assert.equal(combined.counts.entries,0);
 assert.equal(combined.tables.size,0);
 const expected=['T_STATIC_ORGANIZATIONS','T_STATIC_FACILITIES','T_STATIC_ITEMS_SKILLS'];
 for(const [i,id] of trio.entries()){
  const single=compileWorldbooks([ext('one',id)]);
  assert.deepEqual([...single.views.keys()],[expected[i]]);
  assert.deepEqual(single.views.get(expected[i]),combined.views.get(expected[i]));
  assert.equal(graph.views.has(expected[i]),false);
 }
 const printed='@form 地点速写 {"table":"T_STATIC_PLACES","columns":[{"key":"name","expression":"{x}"}]}';
 const spoof=book('tisya.places',pack('user.places')+'\n'+printed);
 spoof.builtin=true;
 assert.equal(compileWorldbooks([spoof]).views.size,0);
 const macro='@macro 码头 {"table":"T_STATIC_PLACES","subject":"record","recordId":"pier","mode":"form","format":"地点速写"}';
 assert.throws(()=>compileWorldbooks([ext('town','tisya.places'),book('other',pack('other')+'\n'+macro)]),{code:'BOOK_REFERENCE'});
 assert.throws(()=>compileWorldbooks([book('other',pack('other',['tisya.places'])+'\n'+printed)]),{code:'BOOK_CONFLICT'});
 assert.throws(()=>preflightWorldbooks(graph,story().snapshot),{code:'BOOK_SCHEMA_CHANGE'});
});

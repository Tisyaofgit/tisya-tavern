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
function story(values={}){
 const engine=new Runtime();
 const table='T_DYN_ENTITY_GAUGES';
 engine.registerTable(table,[{key:'name',type:'TEXT'},{key:'value',type:'NUMBER'},
  ...Object.keys(values).map(key=>({key,type:typeof values[key]==='number'?'NUMBER':'TEXT'}))]);
 engine.newRecord(table,{name:'海面',value:6,...values},'water');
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
 const a=await f.send([pkg]);
 assert.equal(a.text,'9');
 assert.deepEqual(f.reads,['value']);
 assert.deepEqual([a.stats.effectiveReads,a.stats.ruleEvaluations,a.stats.ruleHits],[2,2,0]);
 const b=await f.send([pkg]);
 assert.equal(b.text,'9');
 assert.deepEqual([b.stats.effectiveReads,b.stats.ruleEvaluations,b.stats.ruleHits,b.stats.replayed],[1,1,1,1]);
 f.set(3);
 const c=await f.send([pkg],1);
 assert.equal(c.text,'');
 assert.deepEqual([c.stats.effectiveReads,c.stats.ruleEvaluations,c.stats.ruleHits],[1,1,1]);
 assert.deepEqual(f.reads,['value','value','value']);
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

const tagsDef=[
 '@dimension tide {"label":"潮高","min":-10,"max":20,"unit":"米","aliases":["潮位"]}',
 '@tag coast.ferry {"label":"宜渡","aliases":["可行船"],"profile":{"潮位":{"min":0,"max":10,"target":5,"radius":5}}}',
 '@locate 合宜 {"profile":"可行船","values":{"tide":"水位"}}',
 '@locate 标尺 {"dimension":"潮高","from":"水位"}'
].join('\n');
test('dimensions route authorized inputs to conditions, states, formulas and prose through one frame',async()=>{
 const f=story();
 const root=book('源',pack('port.tides')+'\n'+val+'\n'+tagsDef);
 const view=book('渡口',pack('port.ferry',['port.tides'])+
  '\n@formula 半分 {"base":"合宜","steps":[{"op":"divide","value":"2"}]}'+
  '\n@state 摆渡 {"initial":"泊岸","transitions":[{"from":"泊岸","to":"出航","when":{"macro":"合宜","compare":"gte","value":"70"}}]}',
  '@entry 船\n@when {"macro":"标尺","compare":"gte","value":"0"}\n---\n{{摆渡}} {{合宜}} {{半分}} {{标尺}}');
 const a=await f.send([view,root]);
 assert.equal(a.text,'出航 80 40 6');
 assert.deepEqual(f.reads,['value']);
 assert.deepEqual([a.stats.dimensions,a.stats.tags,a.stats.locates,a.stats.measured,a.stats.unresolved],[1,1,2,2,0]);
 assert.equal(f.commits(),1);
 f.set(0);
 assert.equal((await f.send([view,root])).text,'出航 0 0 0');
 assert.equal(f.commits(),1);
 f.set(25);
 assert.equal((await f.send([view,root])).text,'');
 assert.deepEqual(f.reads,['value','value','value']);
 assert.throws(()=>compileWorldbooks([book('孤立',pack('alone')+'\n'+val+
  '\n@locate 未知 {"dimension":"潮位","from":"水位"}'),root]),{code:'BOOK_DECLARATION'});
});

test('custom axes, membership and scalar values stay local and are never inferred from each other',async()=>{
 const f=story(),row=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water;
 const axis={label:'航向',x:{negative:{id:'west',label:'西'},positive:{id:'east',label:'东'}},
  y:{negative:{id:'south',label:'南'},positive:{id:'north',label:'北'}},quadrants:{'东×北':'东北'}};
 const def=['@define 定位',val.replace('水位','读数').replace('"field":"value"','"field":"name"'),
  '@axis axis.wind '+JSON.stringify(axis),
  '@locate 航向 {"axis":"航向","from":"读数","output":"quadrant"}',
  '@locate 东西 {"axis":"axis.wind","from":"读数","output":"x"}',
  '@locate 北向 {"pole":"north","from":"读数"}',
  '@locate 都市 {"tag":"现代都市","from":"读数"}'].join('\n');
 const source=book('第一',def,
  '@entry 航向\n@when {"macro":"北向","compare":"gte","value":"0"}\n---\n{{航向}} {{东西}} {{北向}}',
  '@entry 城市\n@when {"macro":"都市","compare":"gte","value":"0"}\n---\n都市{{都市}}');
 row.values.name='{"西":10,"east":60,"北":80,"南":75}';
 assert.equal((await f.send([source])).text,'东北 50 80');
 assert.deepEqual(f.reads,['name']);
 row.values.name='["都市"]';
 assert.equal((await f.send([source])).text,'都市1');
 row.values.name='[]';
 assert.equal((await f.send([source])).text,'都市0');
 for(const raw of ['{}INVALID','["UNKNOWN_TAG"]']){
  row.values.name=raw;assert.equal((await f.send([source])).text,'');
 }
 row.states.name='unknown';
 assert.equal((await f.send([source])).text,'');
 assert.equal(f.commits(),0);
});
test('wrong types, accidental cycles, duplicate bindings and typed macro injection are closed at assembly',()=>{
 for(const extra of [
  '@dimension dup {"label":"潮位","min":0,"max":1}',
  '@tag water.test {"label":"晴潮","profile":{"unknown":{"max":1}}}',
  '@locate 一 {"profile":"宜渡","values":{"潮位":"水位","tide":"水位"}}',
  '@locate 一 {"dimension":"tide","from":"合宜"}',
  '@locate 一 {"axis":"行动四极","values":{"内敛":"水位"},"output":"unknown"}',
  '@locate 一 {"tag":"宜渡","from":"水位","write":true}',
  '@locate 一 {"axis":"行动四极","values":{"共生":"水位"},"output":"x"}',
  '@locate 一 {"pole":"直觉","values":{"内敛":"水位"}}',
  '@macro 一 {"mode":"bookReading","type":"number"}'
 ])assert.throws(()=>compileWorldbooks([book('坏',pack('cases')+'\n'+val+'\n'+tagsDef+'\n'+extra)]),
  e=>['BOOK_DECLARATION','MACRO_DEFINITION','BOOK_CONFLICT'].includes(e.code));
 assert.throws(()=>checkProgram({macros:[{name:'投影',mode:'bookReading',type:'number'}],commands:[],templates:[]}),{code:'MACRO_DEFINITION'});
});

const describeTag=[
 '@dimension tide {"label":"潮高","min":0,"max":10}',
 '@tag crossing {"label":"宜渡","aliases":["可渡"],"summary":"船靠得了岸。","tendency":"看一眼船尾。","profile":{"潮高":{"min":4}}}',
 '@locate 条件 {"profile":"可渡","values":{"潮高":"水位"}}',
 '@locate 释义 {"describe":"宜渡","part":"summary"}',
 '@locate 笔意 {"describe":"crossing","part":"tendency"}'
].join('\n');
function guided(id,channel,text,via='条件',extra=''){
 return '@entry '+id+'\n@guide '+JSON.stringify({via,channel,min:70})+'\n'+extra+'---\n'+text;
}
test('one authorized score drives three independent local channels and preserves the other gates',async()=>{
 const f=story(),base=pack('river')+'\n'+val+'\n'+describeTag;
 const water=book('水尺',base,guided('靠岸','setting','{{释义}}'));
 const pages=book('笔记',pack('notes',['river']),guided('波纹','narrative','水边'),
  guided('选景','aesthetic','{{笔意}}'),guided('旧信','narrative','未授权','条件','@when {"conditionRef":"locked"}\n'));
 const books=[water,pages];
 const program=compileWorldbooks(books);
 assert.deepEqual([...program.books[0].directions.get('crossing').setting],['靠岸']);
 assert.deepEqual([...program.books[0].directions.get('crossing').narrative],[]);
 assert.deepEqual([...program.books[1].directions.get('crossing').narrative],['波纹','旧信']);
 const result=await f.send(books);
 assert.equal(result.text,'船靠得了岸。\n\n水边\n\n看一眼船尾。');
 assert.deepEqual([result.stats.guides,result.stats.guided,result.stats.descriptions],[4,3,2]);
 assert.deepEqual([result.stats.measured,result.stats.sharedReadings],[3,1]);
 assert.deepEqual(f.reads,['value']);
 f.set(3);assert.equal((await f.send(books)).text,'');
 f.set(6);
 const narrowed=book('水尺',base.replace('"profile":"可渡"','"profile":"可渡","channels":["aesthetic"]'),
  guided('靠岸','setting','{{释义}}'));
 assert.equal((await story().send([pages,narrowed])).text,'看一眼船尾。');
 const off=book('关闭',base.replace('"profile":"可渡"','"profile":"可渡","channels":[]'),guided('岸','setting','{{释义}}'));
 const idle=story();
 assert.equal((await idle.send([off])).text,'');assert.deepEqual(idle.reads,[]);
 assert.throws(()=>compileWorldbooks([water,book('隔壁',guided('越界','setting','不可用'))]),{code:'BOOK_REFERENCE'});
});
test('overlapping tag readings select one copy, including protected candidates inside an authored pool',async()=>{
 const f=story();
 const src=book('共用',pack('harbor')+'\n'+val+'\n'+describeTag+
  '\n@locate 再读 {"profile":"crossing","values":{"tide":"水位"}}',
  guided('同一条','narrative','同一刻',['条件','再读']),
  read('<%= pick("岸边") %>'),
  '@item 岸边 渡船\n@guide {"via":"条件","channel":"setting"}\n---\n有船');
 assert.equal((await f.send([src])).text,'同一刻\n\n有船');
 assert.equal(f.commits(),1); // Initial package edition only.
 assert.deepEqual(f.reads,['value']);
 f.set(0);assert.equal((await f.send([src])).text,'');
 assert.equal(f.commits(),1);
});
test('a registered direction can be described without inventing a membership, even beside custom tags',async()=>{
 const src=book('方向',pack('local')+'\n'+val+'\n'+describeTag+
  '\n@locate 风格 {"describe":"现代都市","part":"aesthetic"}',read('{{风格}}'));
 const f=story();
 const result=await f.send([src]);
 assert.ok(result.text.trim());
 assert.doesNotMatch(result.text,/船靠得了岸|船尾|genre\.modern_urban/);
 assert.deepEqual(f.reads,[]);
});
test('ranked vectors share the field cache, omit unreadable candidates and honor signed bounds and stable ties',async()=>{
 const f=story(),schema=pack('range')+'\n'+val+'\n'+val.replace('水位','别处').replace('water','elsewhere')+'\n'+describeTag;
 const source=book('检索',schema+
  '\n@locate 选择 {"profile":"宜渡","candidates":{"未见":{"tide":"别处"},"东岸":{"tide":"水位"},"西岸":{"tide":"水位"}},"topK":3}'+
  '\n@locate 差值 {"comparison":{"mode":"offset","weights":{"潮高":1}},"reference":{"tide":"水位"},"values":{"tide":"水位"}}'+
  '\n@locate 相似 {"comparison":{"mode":"similarity","weights":{"tide":1}},"reference":{"tide":"水位"},"candidates":{"西":{"tide":"水位"},"东":{"tide":"水位"}},"topK":1}',
  read('{{选择}}·{{差值}}·{{相似}}'));
 assert.equal((await f.send([source])).text,'东岸、西岸·0·东');
 assert.deepEqual(f.reads,['value']);
 f.set(3);assert.equal((await f.send([source])).text,'');
});
test('unresolved or malformed directions and comparisons fail before admission, never downgrade to an ordinary entry',()=>{
 const root=pack('x')+'\n'+val+'\n'+describeTag;
 for(const spec of [
  {describe:'可渡',part:'profile'},{describe:'missing',part:'summary'},
  {profile:'宜渡',values:{tide:'水位'},channels:['other']},
  {profile:'宜渡',values:{tide:'水位'},channels:null},
  {profile:'宜渡',candidates:{a:{tide:'水位'}},topK:0},
  {profile:'宜渡',candidates:{a:{tide:'水位'}},min:101},
  {comparison:{mode:'trend',weights:{tide:1}},values:{tide:'水位'},at:'水位',history:[]},
  {comparison:{mode:'offset',weights:{tide:1}},values:{tide:'水位'},reference:{tide:'释义'}},
  {comparison:{mode:'similarity',weights:{tide:0}},values:{tide:'水位'},reference:{tide:'水位'}}
 ])assert.throws(()=>compileWorldbooks([book('x',root+'\n@locate 错 '+JSON.stringify(spec))]),{code:'BOOK_DECLARATION'});
 for(const via of ['水位','释义','失效',['条件','笔意']])
  assert.throws(()=>compileWorldbooks([book('x',root,guided('错误','setting','不得注入',via))]),{code:'BOOK_REFERENCE'});
 for(const link of [{via:[]},{via:['条件','条件']},{via:'条件',min:0},{via:'条件',channel:'脚本'},{via:'条件',run:'x'}]){
  const entry='@entry 错\n@guide '+JSON.stringify({channel:'narrative',...link})+'\n---\n禁止';
  assert.throws(()=>compileWorldbooks([book('x',root,entry)]),{code:'BOOK_DATA'});
 }
});

test('two independent books can use the same measurement name without sharing its score',async()=>{
 const def=pack('a')+'\n'+val+'\n'+describeTag;
 const n=book('一',def,guided('甲','narrative','第一册'));
 const m=book('二',def.replace('@package a ','@package b ').replace('"min":4','"min":9'),guided('乙','narrative','第二册'));
 assert.throws(()=>compileWorldbooks([n,m]),{code:'BOOK_CONFLICT'});
 const second=book('二',m.entries[0].content.replace('@tisya/1\n','').replaceAll('crossing','passage')
  .replaceAll('可渡','可航').replaceAll('宜渡','宜航'),guided('乙','narrative','第二册'));
 const f=story(),result=await f.send([n,second]);
 assert.equal(result.text,'第一册');
 assert.deepEqual([result.stats.measured,result.stats.sharedReadings],[2,0]);
 assert.deepEqual(f.reads,['value']);
 f.set(10);
 assert.equal((await f.send([n,second])).text,'第一册\n\n第二册');
});

test('entry routes also accept explicit tag membership with independent strength and private scope',async()=>{
 const f=story(),row=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water;
 const def=['@define 语料',val.replace('水位','读数').replace('"field":"value"','"field":"name"'),
  '@locate 城市 {"tag":"都市","from":"读数","channels":["narrative"]}',
  '@locate 线索 {"describe":"都市","part":"narrative"}'].join('\n');
 const entry='@entry 雨\n@guide {"via":"城市","channel":"narrative","min":2}\n---\n{{线索}}';
 const src=book('城',def,entry,'@entry 路\n@guide {"via":"城市","channel":"setting"}\n---\n未开设定');
 row.values.name='{"现代都市":2}';
 const result=await f.send([src]);
 assert.match(result.text,/共享的雨伞/);
 assert.doesNotMatch(result.text,/未开设定/);
 for(const raw of ['["现代都市"]','{}','{"都市":0}','{"都市":4,"未注册":1}']){
  row.values.name=raw;assert.equal((await f.send([src])).text,'');
 }
 row.values.name='{"都市":4}';row.states.name='unknown';
 assert.equal((await f.send([src])).text,'');
 assert.throws(()=>compileWorldbooks([book('坏',def,entry.replace('"min":2','"min":5'))]),{code:'BOOK_REFERENCE'});
});

test('one term per assembled vocabulary across unrelated books, private IDs, DLC packs and historical spellings',()=>{
 const def=(pkg,id,label,aliases=[])=>book(pkg,pack(pkg)+'\n@tag '+id+' '+JSON.stringify({label,aliases}));
 for(const a of ['克制','极致克制','ＵＳＥＲ　 Mood','幼驯染','style.restrained','反客为主']){
  const local=def('b','custom.b','候潮',[a]);
  assert.throws(()=>compileWorldbooks([def('a','custom.a','User mood'),local]),{code:'BOOK_CONFLICT'});
 }
 const program=compileWorldbooks([def('one','custom.port','海港灯市')]);
 const f=story(),packRow={manifest:{package:'festival',name:'灯会',version:'1',schema_version:1,namespace:'festival'},
  axes:[],poles:[],tags:[{id:'dlc.market',label:'海港灯市'}],corpora:[],techniques:[],chains:[],enabled:true};
 assert.throws(()=>preflightWorldbooks(program,{...f.snapshot,tagPacks:[packRow]}),{code:'BOOK_CONFLICT'});
 preflightWorldbooks(program,{...f.snapshot,tagPacks:[{...packRow,enabled:false}]});
 const row={values:{tag_pack_status:'enabled',tag_pack_json:JSON.stringify(packRow)}};
 f.snapshot.state.tables.T_STATIC_WORLDS={x:row};
 assert.throws(()=>preflightWorldbooks(program,f.snapshot),{code:'BOOK_CONFLICT'});
 row.values.tag_pack_status='disabled';
 preflightWorldbooks(program,f.snapshot);
});

test('journey binds one resolved subject even when the same values exist on two subjects',async()=>{
 const f=story(),rows=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES;
 rows.water.values.name='{"纵意":80}';
 f.set(0);
 rows.other=structuredClone(rows.water);
 const start=val.replace('水位','初值').replace('"field":"value"','"field":"name"');
 const measure=(name,part)=>'@locate '+name+' '+JSON.stringify({journey:'放纵',base:'初值',growth:'水位',part});
 const arm=record=>book('成长',[pack('journey.'+record),val.replace('"water"','"'+record+'"'),start,
  measure('变化','delta'),measure('条件','current'),measure('迹象','narrative')].join('\n'),
  guided('动作','narrative','{{迹象}}'),read('变化{{变化}}'),read('分数{{条件}}').replace('@entry 读','@entry 分数'));
 const result=await f.send([arm('water')]);
 assert.match(result.text,/寻常事/);assert.match(result.text,/变化0/);assert.match(result.text,/分数80/);
 assert.deepEqual(f.reads.slice().sort(),['name','value']);
 const bad=await f.send([arm('other')]);
 assert.equal(bad.text,'');assert.equal(bad.stats.unresolved,2); // The missed guide never asks for its prose.
 rows.water.states.name='unknown';
 assert.equal((await f.send([arm('water')])).text,'');
});

test('a custom trajectory binds its own gate, owner-specific description and authenticated operands',async()=>{
 const f=story(),rows=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES;
 const base=val.replace('水位','初值').replace('"field":"value"','"field":"name"');
 const header=[pack('test.lane'),val,base,
  '@dimension alpha {"label":"进度","min":0,"max":100}',
  '@tag test.ferry {"label":"将至","profile":{"alpha":{"target":100,"radius":100}},"trajectory":{"min":90,"directions":[{"channel":"setting","text":"可以靠岸。","delta":[10,100]}]}}',
  '@locate 条件 {"journey":"将至","base":"初值","growth":"水位"}',
  '@locate 场景 {"journey":"将至","base":"初值","growth":"水位","part":"setting"}',
  '@locate 笔法 {"describe":"克制","owner":"user","part":"summary"}'].join('\n');
 const src=book('场景',header,guided('过渡','setting','上岸'),read('{{条件}}'),read('{{场景}}').replace('@entry 读','@entry 景'),read('{{笔法}}').replace('@entry 读','@entry 写'));
 rows.water.values.name='{"进度":70}'; f.set(10);
 const first=await f.send([src]);
 assert.match(first.text,/80/);assert.doesNotMatch(first.text,/上岸|靠岸|冲动/);assert.match(first.text,/指尖/);
 f.set(24);
 const second=await f.send([src]);assert.match(second.text,/可以靠岸/);assert.match(second.text,/上岸/);
 for(const extra of ['@locate 坏 {"journey":"将至","base":"初值","growth":"条件"}',
  '@locate 坏 {"journey":"都市","base":"初值","growth":"水位"}',
  '@locate 坏 {"journey":"将至","part":"current","base":"初值","growth":"水位","mode":"write"}',
  '@tag frost {"label":"升温","trajectory":{"min":2}}'])
  assert.throws(()=>compileWorldbooks([book('坏',header+'\n'+extra)]),{code:'BOOK_DECLARATION'});
});

const graphFields={initial:'{"want":20,"avoid":70}',growth:'{"want":60,"avoid":0}',
 offset:'{"want":-10}',labels:'["雨夜"]'};
const graphSources=['初值','成长','阅读','名单'].map((name,n)=>val.replace('水位',name)
 .replace('"field":"value"','"field":"'+Object.keys(graphFields)[n]+'"'));
const graphHeader=[
 pack('door'),...graphSources,
 '@dimension want {"label":"接近量","min":0,"max":100}',
 '@dimension avoid {"label":"避开量","min":0,"max":100}',
 '@tag near {"label":"靠拢","profile":{"want":{"target":100,"radius":100}}}',
 '@tag far {"label":"退开","profile":{"avoid":{"target":100,"radius":100}}}',
 '@tag tie {"label":"进退两难"}',
 '@tag rain {"label":"雨夜"}',
 '@graph bond {"label":"双向","aliases":["门边"],"owners":["relation"],"vertices":["near","far"],"layout":{"near":[1,0],"far":[-1,0]},"lines":[{"from":"near","to":"far"}],"opposites":[["near","far"]],"edges":[{"from":"far","to":"near","weight":-10}],"faces":[{"of":["near","far"],"min":60,"derive":"tie","channel":"narrative","text":"手还扶着门。"}]}'
].join('\n');
const locateGraph=(name,extra={})=>'@locate '+name+' '+JSON.stringify({graph:'bond',base:'初值',growth:'成长',...extra});

test('graph projections and guides share a single authorized measurement across a provider and consumer',async()=>{
 const f=story(graphFields);
 const provider=book('门边',[graphHeader,locateGraph('图'),locateGraph('来时',{vertex:'near',part:'base'}),
  locateGraph('现在',{graph:'门边',vertex:'靠拢'}),locateGraph('变化',{vertex:'near',part:'delta'}),
  locateGraph('联动',{vertex:'near',part:'mix'}),locateGraph('合计',{vertex:'near',part:'effective'}),
  locateGraph('犹疑',{graph:'双向',vertex:'进退两难',part:'current'}),locateGraph('写法',{part:'narrative'})].join('\n'),
  read('{{图}}'));
 const consumer=book('门内',pack('scene.door',['door']),
  guided('现在','setting','接近','现在'),guided('结果','aesthetic','门缝','合计'),
  guided('抉择','narrative','动作{{写法}}','犹疑'),read('{{来时}}/{{现在}}/{{变化}}/{{联动}}/{{合计}}/{{犹疑}}'));
 const {text,stats}=await f.send([provider,consumer],0,{type:'swipe'});
 assert.match(text,/靠拢20→80/);assert.match(text,/20\/80\/60\/-7\/73\/70/);
 assert.match(text,/动作手还扶着门。/);
 assert.deepEqual([stats.graphs,stats.graphChecks,stats.graphUnknown,stats.journeyChecks,stats.guided],[1,1,0,0,3]);
 assert.equal(stats.sharedReadings,7);assert.deepEqual(f.reads.sort(),['growth','initial']);assert.equal(f.commits(),0);
 f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water.values.growth='{"want":0,"avoid":0}';
 const next=await f.send([provider,consumer],0,{type:'swipe'});
 assert.match(next.text,/20\/20\/0\/-7\/13\/0/);assert.doesNotMatch(next.text,/动作|接近|门缝|手还扶着门/);
});

test('graph inputs use explicit JSON fields on one record, preserve unknowns and do not accept invented history',async()=>{
 const f=story(graphFields),rows=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES;
 const locate=(name,vertex,part)=>locateGraph(name,{graph:'moment',offset:'阅读',tags:'名单',vertex,part});
 const arm=heading=>book('雨夜',[heading.replace(pack('door'),'@define 一'),
  '@graph moment {"label":"门外","vertices":["near","rain"]}',
  locate('实际','near','current'),locate('读到','near','effective'),locate('夜里','rain','current'),
  locate('起初','rain','base')].join('\n'),read('{{实际}}/{{读到}}/{{夜里}}'),
  '@entry 旧事\n---\n虚构{{起初}}');
 const valid=arm(graphHeader);
 assert.equal((await f.send([valid])).text,'80/70/25');
 rows.water.values.labels='{"rain":3}';
 assert.equal((await f.send([valid])).text,'80/70/75');
 rows.other=structuredClone(rows.water);
 const mixed=arm(graphHeader.replace('"water","field":"offset"','"other","field":"offset"'));
 const bad=await f.send([mixed]);
 assert.equal(bad.text,'');assert.deepEqual([bad.stats.graphChecks,bad.stats.graphUnknown],[1,1]);
 for(const [field,raw] of [['initial','[]'],['growth','3'],['offset','invalid'],['labels','null']]){
  rows.water.values[field]=raw;
  const response=await f.send([valid]);
  assert.equal(response.text,'');assert.equal(response.stats.graphUnknown,1);
  rows.water.values[field]=graphFields[field];
 }
 rows.water.states.growth='unknown';
 assert.equal((await f.send([valid])).text,'');
});

test('graph vocabulary, package boundaries and rated vertex rules are checked before reading data',()=>{
 const provider=book('定义',graphHeader);
 assert.throws(()=>compileWorldbooks([provider,book('旁观',pack('outsider')+'\n'+locateGraph('外部'))]),{code:'BOOK_DECLARATION'});
 for(const extra of ['@tag copynum {"label":"门边"}','@tag bond {"label":"再来"}'])
  assert.throws(()=>compileWorldbooks([provider,book('同名',pack('another')+'\n'+extra)]),{code:'BOOK_CONFLICT'});
 for(const extra of [
  '@graph broken {"label":"闭合","vertices":["near","靠拢"]}',
  '@graph broken {"label":"闭合","vertices":["near","far"],"write":true}',
  locateGraph('坏',{growth:undefined}),locateGraph('坏',{vertex:'rain'}),locateGraph('坏',{graph:'missing'}),
  locateGraph('坏',{part:'current'}),locateGraph('坏',{vertex:'near',part:'narrative'}),
  locateGraph('坏',{channels:['narrative']}),locateGraph('坏',{vertex:'near',part:'delta',channels:[]}),
  locateGraph('坏',{offset:'未导入'}),locateGraph('坏',{tags:'未导入'})
 ])assert.throws(()=>compileWorldbooks([book('无效',graphHeader+'\n'+extra)]),{code:'BOOK_DECLARATION'});
 for(const extra of [{},{part:'narrative'},{vertex:'near',part:'base'},{vertex:'far',part:'mix'}])
  assert.throws(()=>compileWorldbooks([book('门槛',graphHeader+'\n'+locateGraph('只读',extra),
   guided('描写','narrative','这里','只读'))]),{code:'BOOK_REFERENCE'});
});

test('a complete graph never substitutes a missing direction with its opposite, even in an extended catalog',async()=>{
 const f=story({initial:'{"自持":80,"纵意":70}',growth:'{"自持":0,"纵意":0}'});
 const header=['@define 取舍',...graphSources.slice(0,2),
  '@graph custom.choice {"label":"门前","vertices":["克制","放纵"],"complete":true}',
  locateGraph('内置',{graph:'self.directions',vertex:'放纵'}),
  locateGraph('自定',{graph:'门前',vertex:'克制'})].join('\n');
 const books=[book('取舍',header,read('甲{{内置}}'), '@entry 另读\n---\n乙{{自定}}')];
 assert.equal((await f.send(books)).text,'甲70\n\n乙80');
 f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water.values.growth='{"自持":0}';
 const next=await f.send(books);
 assert.equal(next.text,'');assert.deepEqual([next.stats.graphChecks,next.stats.graphUnknown],[2,2]);
});

test('one graph history drives latest guides, movement and narrative without summing cumulative samples twice',async()=>{
 const history=[0,30,10,60].map((want,i)=>({at:i+1,growth:{want,avoid:0}}));
 const f=story({...graphFields,history:JSON.stringify(history)}),rows=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES;
 const macro=val.replace('水位','时序').replace('"field":"value"','"field":"history"');
 const locate=(name,extra={})=>locateGraph(name,{growth:undefined,history:'时序',...extra});
 const vertex=(name,part)=>locate(name,{graph:'门边',vertex:'靠拢',part});
 const header=[graphHeader.replace(pack('door'),'@define 起点'),macro,locate('轨迹'),locate('选择',{part:'narrative'}),
  vertex('路程','travel'),vertex('最近','step'),vertex('折返','turns'),vertex('此刻','current'),vertex('合计','effective')].join('\n');
 const source=h=>book('足迹',h,guided('动作','narrative','动作{{选择}}','合计'),
  read('{{路程}}/{{最近}}/{{折返}}/{{此刻}}/{{合计}}'),'@entry 看图\n---\n全图{{轨迹}}');
 const {text,stats}=await f.send([source(header)]);
 assert.match(text,/100\/50\/2\/80\/73/);assert.match(text,/动作手还扶着门。/);assert.match(text,/全图.*靠拢折返2次/);
 assert.deepEqual([stats.graphChecks,stats.graphUnknown,stats.sharedReadings],[1,0,6]);
 assert.deepEqual(f.reads.sort(),['history','initial']);
 rows.other=structuredClone(rows.water);
 const other=header.replace('"water","field":"history"','"other","field":"history"');
 assert.equal((await f.send([source(other)])).text,'');
 for(const raw of ['{}','[]',JSON.stringify([history[0],history[0]]),JSON.stringify([history[0],{at:2,growth:null}])]){
  rows.water.values.history=raw;
  const response=await f.send([source(header)]);
  assert.equal(response.text,'');assert.equal(response.stats.graphUnknown,1);
 }
 for(const extra of [locate('坏',{growth:'成长'}),locate('坏',{tags:'名单'}),locate('坏',{offset:'阅读'}),
  locate('坏',{part:'step'}),locateGraph('坏',{vertex:'near',part:'travel'})])
  assert.throws(()=>compileWorldbooks([source(header+'\n'+extra)]),{code:'BOOK_DECLARATION'});
 assert.throws(()=>compileWorldbooks([book('门槛',header,guided('回忆','setting','无','路程'))]),{code:'BOOK_REFERENCE'});
});

test('ordinary object fields can supply graph coordinates directly without a second JSON store',async()=>{
 const row={start:20,apart:70,added:60,stayed:0},f=story(row);
 const inputs=Object.keys(row).map(field=>val.replace('水位',field).replace('"field":"value"','"field":"'+field+'"'));
 const data={graph:'bond',base:{want:'start',avoid:'apart'},growth:{want:'added',avoid:'stayed'},vertex:'tie'};
 const source=book('记录',[graphHeader,...inputs,'@locate 分数 '+JSON.stringify(data)].join('\n'),read('强度{{分数}}'));
 const result=await f.send([source]);
 assert.equal(result.text,'强度70');
 assert.deepEqual(f.reads.sort(),Object.keys(row).sort());
 f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water.states.added='unknown';
 assert.equal((await f.send([source])).text,'');
});

test('only selected prose extends the settled formula graph, without crossing book, grant or turn boundaries',async()=>{
 const f=story(),water=f.snapshot.state.tables.T_DYN_ENTITY_GAUGES.water;
 const pkg=(id,increment)=>book(id,pack(id)+'\n'+val+'\n'+machine+
  '\n@formula 基准 {"base":"水位","steps":[{"op":"add","value":"'+increment+'"}]}'+
  '\n@formula 实测 {"base":"基准","steps":[{"op":"add","value":"5","when":{"macro":"港况","compare":"eq","value":"关"}}]}'+
  '\n@formula 下限 {"base":"基准","steps":[{"op":"subtract","value":"1"}]}'+
  '\n@formula 未选 {"base":"基准","steps":[{"op":"add","value":"90"}]}'+
  '\n@rule 可渡 {"macro":"实测","compare":"gte","value":"10"}',
  '@entry 船\n@when {"ruleRef":"可渡"}\n---\n{{实测}} {{下限}} {{基准}}',
  '@entry 风\n@when {"macro":"水位","compare":"lt","value":"0"}\n---\n{{未选}}');
 const books=[pkg('east',2),pkg('west',4)];
 const a=await f.send(books);
 assert.equal(a.text,'13 7 8\n\n15 9 10');
 assert.deepEqual([a.stats.effectiveReads,a.stats.ruleEvaluations,f.reads.length],[8,4,1]);
 water.states.value='unknown';
 const retry=await f.send(books);
 assert.equal(retry.text,'');
 assert.deepEqual([retry.stats.replayed,retry.stats.effectiveReads,retry.stats.effectiveUnknown],[1,4,4]);
 water.states.value='known';f.set(5);
 const b=await f.send(books,1);
 assert.equal(b.text,'12 6 7\n\n14 8 9');
 assert.deepEqual([b.stats.effectiveReads,b.stats.ruleHits,f.reads.length],[6,2,3]);
});

test('package upgrades preserve every saved machine, including a renamed or missing last machine',async()=>{
 const f=story();
 const version=(v,body='')=>book('港口',pack('port',[],v)+'\n'+val+'\n'+body,read('核对'));
 await f.send([version('1.0.0',machine)]);
 f.set(1);
 const before=structuredClone(f.runtime);
 const other=machine.replace('港况','新港况');
 for(const change of ['',other]){
  const update=version('1.1.0',change);
  assert.throws(()=>f.send([update],1),{code:'BOOK_EDITION'});
  assert.throws(()=>f.send([update],1,{commit:undefined}),{code:'BOOK_EDITION'});
  assert.deepEqual(f.runtime,before);
 }
 assert.equal(f.commits(),1);
 await f.send([],1);
 const recovered=book('新标题',pack('port',[],'1.1.0')+'\n'+val+'\n'+machine+'\n'+other,read('{{港况}} / {{新港况}}'));
 assert.equal((await f.send([recovered],2)).text,'关 / 开');
 assert.equal(f.commits(),2);
});

test('a unit belongs to the source atom across package boundaries, short forms and numeric macros',async()=>{
 const f=story(),engine=new Runtime(f.snapshot.state,{},true);
 const make=(version,unit,expression,type='INTEGER')=>book('部件',pack('atoms',['tisya.base'],version)+
  '\n@field 时长 '+JSON.stringify({key:'hours',type,unit,expression}));
 const lamps=book('灯塔',pack('lamps',['atoms'])+'\n'+fleet);
 const macro='{"table":"DLC_FLEET","recordId":"lamp","subject":"record",';
 const use=book('使用',pack('readers',['lamps'])+
  '\n@form 说明 {"table":"DLC_FLEET","columns":[{"key":"hours","expression":"余{x}{单位}"}]}'+
  '\n@macro 标牌 '+macro+'"mode":"form","format":"原子"}'+
  '\n@macro 说明牌 '+macro+'"mode":"expression","field":"hours","format":"说明"}'+
  '\n@macro 读数 '+macro+'"mode":"value","field":"hours"}',read('{{标牌}} / {{说明牌}} / {{读数}}'));
 const run=root=>[use,lamps,root];
 for(const unit of [null,0,'',' ','{x}','<secret>',' x'])assert.throws(()=>compileWorldbooks(run(make('1.0.0',unit))),{code:'BOOK_SCHEMA'});
 assert.throws(()=>compileWorldbooks(run(make('1.0.0','小时',undefined,'TEXT'))),{code:'BOOK_SCHEMA'});
 const first=run(make('1.0.0','潮时'));
 const altered=structuredClone(first);
 altered[0].entries[0].content=altered[0].entries[0].content.replace('余{x}{单位}','{x}刻');
 assert.throws(()=>compileWorldbooks(altered),{code:'BOOK_SCHEMA'});
 assert.equal(compileWorldbooks(run(make('1.0.0','米','{x}米','NUMBER'))).tables.get('DLC_FLEET').fields[1].unit,'米');
 const table=compileWorldbooks(first).tables.get('DLC_FLEET');
 engine.registerTable(table.id,table.fields);
 Object.assign(engine.data.schema[table.id],{book_owner:table.book_owner,prompt_omit:true});
 engine.newRecord(table.id,{name:'朝露',hours:4},'lamp');
 assert.equal((await f.send(first)).text,'朝露，4潮时 / 余4潮时 / 4');
 const before=structuredClone(f.snapshot.state);
 for(const unit of ['刻',undefined])assert.throws(()=>f.send(run(make('1.1.0',unit)),1),{code:'BOOK_SCHEMA_CHANGE'});
 assert.throws(()=>f.send(run(make('1.1.0','潮时','{x}刻')),1),{code:'BOOK_SCHEMA'});
 assert.deepEqual(f.snapshot.state,before);
 assert.equal((await f.send(run(make('1.1.0','潮时','余下{x}{单位}')),1)).text,'朝露，余下4潮时 / 余4潮时 / 4');
});

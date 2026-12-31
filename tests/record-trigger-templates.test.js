import test from 'node:test';
import assert from 'node:assert/strict';
import {TYPE_TABLE,assignmentId} from '../engine/object-registry.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {checkProgram,compileRecordRoutes,renderRecordRoutes,readDefinitions,readTriggerInputs,readConditionFrame,evaluateRecordRules,
 routeChange,ROUTES} from '../engine/record-macros.mjs';

const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))});
const table='Extra',recordId='only';
const macro=(name,field)=>({name,field,table,recordId,subject:'record',mode:'value'});
const template=(name,template,enabled=true)=>({name,template,enabled});
const command={name:'累加',table,recordId,op:'add',field:'n',value:'1'};
const base={macros:[macro('原值','n')],templates:[template('读数','记录 {{原值}}')],commands:[command]};
const dice={name:'侦查',mode:'turn',enabled:true,dice:'2d6-2',target:'8',test:'gte'};
const conditional={name:'静默',mode:'enter',enabled:true,macro:'原值',compare:'gt',value:'0',onPass:'累加'};
const rolls=new Map([['侦查',{faces:[4,6],modifier:-2,total:8,passed:true}]]);
function workspace(){
 const schema={[table]:{id:table,fields:[
  {key:'n',type:'INTEGER'},{key:'enabled',type:'BOOLEAN'},{key:'label',type:'TEXT'},
  {key:'draft',type:'TEXT'},{key:'unseen',type:'NUMBER'},{key:'denied',type:'NUMBER'},
  {key:'internal',type:'TEXT',prompt_omit:true}
 ]}};
 const item=row({n:0,enabled:false,label:'{{侦查.点数}} <%= macro("原值") %>',unseen:9,denied:5,draft:'x',internal:'secret'});
 item.states.unseen='unknown';
 for(const key of ['denied','draft','internal'])
  Object.defineProperty(item.values,key,{enumerable:true,get(){assert.fail('unexpected read: '+key);}});
 const tables={[table]:{[recordId]:item},M_ACCESS_RULES:{limit:row({owner_table:table,owner_row_uuid:recordId,
  owner_field:'denied',audience_kind:'public',decision:'deny',permission:'read',value_state:'known'})}};
 const snapshot={state:{schema,tables},revision:4,contextKey:'world'};
 const calls={selected:0,fields:[],closed:0};
 function queries(options,source,read){
  assert.equal(source,snapshot);
  const pipeline=createWorkspaceQueries({...options,select:async project=>{
   calls.selected++;
   await Promise.resolve();
   return project(snapshot);
  }},coordinate=>{
   calls.fields.push(coordinate.field);
   return read(coordinate);
  });
  return {...pipeline,close(){calls.closed++;pipeline.close();}};
 }
 return {snapshot,current:()=>true,queries,calls};
}
function delivery(config){
 const change=routeChange('profile','story',config);
 const global={state:{tables:{[ROUTES]:{[change.recordId]:change}}}};
 return readDefinitions(global,'profile','story',{delivery:true});
}

test('both spellings resolve only the declared result fields, with no second pass over projected text',async()=>{
 const config={...base,macros:[...base.macros,macro('标题','label')],triggers:[dice],templates:[
  template('常规','线索 {{侦查.点数}}，修正 {{侦查.修正}}，合计 {{侦查.合计}}，{{侦查.结果}}。'),
  template('插值',"<%= dice('侦查').faces %> / <%= dice(\"侦查\").modifier %> / <%=dice('侦查').total%> / <%=dice('侦查').result%>"),
  template('普通','<%= macro("原值") %> · {{原值}} · <%= macro("标题") %>')
 ]};
 const route=compileRecordRoutes(config,new Map()),scope=workspace();
 const result=await renderRecordRoutes(route,{...scope,rolls});
 const raw='0 · 0 · {{侦查.点数}} <%= macro("原值") %>';
 assert.equal(result.text,'线索 4、6，修正 -2，合计 8，成功。\n\n4、6 / -2 / 8 / 成功\n\n'+raw);
 assert.equal(result.batches,1);
 assert.equal(result.fields,2);
 assert.deepEqual(scope.calls,{selected:1,fields:['n','label'],closed:1});
 const failure=new Map([['侦查',{faces:[1,1],modifier:-2,total:0,passed:false}]]);
 const second=await renderRecordRoutes(route,{...scope,rolls:failure});
 assert.equal(second.text,'线索 1、1，修正 -2，合计 0，失败。\n\n1、1 / -2 / 0 / 失败\n\n'+raw);
 assert.equal((await renderRecordRoutes(route,scope)).text,raw);
});

test('a missing result drops a complete fragment; preview never rolls or presents an earlier result',async()=>{
 const config={macros:[],commands:[],triggers:[dice],templates:[
  template('一','判定 {{侦查.结果}}'),template('二','合计 <%= dice("侦查").total %>') ]};
 const scope=workspace();
 const route=compileRecordRoutes(config,new Map());
 assert.equal((await renderRecordRoutes(route,scope)).text,'');
 const partial=new Map([['侦查',{passed:null,total:0}]]);
 assert.equal((await renderRecordRoutes(route,{...scope,rolls:partial})).text,'合计 0');
 const preview=compileRecordRoutes(config,new Map(),{preview:true});
 assert.equal((await renderRecordRoutes(preview,{...scope,rolls})).text,'判定 「未投骰」\n\n合计 「未投骰」');
 assert.deepEqual(scope.calls,{selected:0,fields:[],closed:0});
});

test('old programs keep their shape, and command-only or dice-only turns need no template',async()=>{
 assert.deepEqual(checkProgram(base),base);
 assert.equal(Object.hasOwn(delivery(base).config,'triggers'),false);
 assert.equal(delivery({...base,templates:[]}),null);
 const scope=workspace();
 const commandsOnly={...base,templates:[],triggers:[conditional]};
 const selected=delivery(commandsOnly);
 assert.deepEqual(selected.config.commands,[]);
 assert.equal(selected.config.triggers[0].onPass,undefined);
 assert.doesNotMatch(JSON.stringify(selected),/累加/);
 assert.ok(Object.isFrozen(selected.config.triggers[0]));
 assert.equal((await renderRecordRoutes(compileRecordRoutes(selected.config,selected.formats),scope)).text,'');
 assert.deepEqual(await readTriggerInputs(selected.config,scope),new Map([['原值',0]]));
 assert.throws(()=>checkProgram(selected.config),{code:'TRIGGER_DEFINITION'});
 const only=delivery({templates:[],macros:[],commands:[],triggers:[dice]});
 assert.deepEqual(only.config.triggers,[dice]);
 assert.equal(compileRecordRoutes(only.config,only.formats).templates,0);
 assert.equal(delivery({...base,templates:[],triggers:[{...dice,enabled:false}]}),null);
});

test('delivery keeps enabled dependencies and omits whole segments bound to disabled triggers',async()=>{
 const off={...dice,name:'旧骰',enabled:false,bonus:'草稿'};
 const active={...dice,bonus:'原值',onPass:'累加'};
 const config={...base,triggers:[active,off],macros:[...base.macros,macro('草稿','draft')],
  templates:[template('未启用','{{旧骰.点数}} {{草稿}}'),template('发送','{{侦查.合计}}'),template('预备','{{草稿}}',false)]};
 const selected=delivery(config);
 assert.deepEqual(selected.config.macros,base.macros);
 assert.deepEqual(selected.config.templates,[config.templates[1]]);
 assert.deepEqual(selected.config.commands,[]);
 assert.deepEqual(selected.config.triggers,[{...dice,bonus:'原值'}]);
 const scope=workspace(),both=new Map([...rolls,['旧骰',rolls.get('侦查')]]);
 for(const input of [selected.config,config]){
  const route=compileRecordRoutes(input,selected.formats);
  assert.equal((await renderRecordRoutes(route,{...scope,rolls:both})).text,'8');
 }
 assert.equal(scope.calls.selected,0);
 assert.deepEqual(await readTriggerInputs(selected.config,scope),new Map([['原值',0]]));
 assert.deepEqual(scope.calls.fields,['n']);
});

test('input lookup batches aliases, preserves zero and false, and omits denied or unknown evidence',async()=>{
 const scope=workspace();
 const bindings=[['原值','n'],['别名','n'],['开关','enabled'],['文字','label'],['未知','unseen'],
  ['拒读','denied'],['内部','internal'],['草稿','draft']];
 const config={...base,macros:bindings.map(([name,key])=>macro(name,key)),triggers:bindings.map(([macro],i)=>
  ({...conditional,macro,name:'条件'+i,enabled:macro!=='草稿',compare:'eq'}))};
 const data=await readTriggerInputs(checkProgram(config),scope);
 assert.deepEqual(data,new Map([['原值',0],['别名',0],['开关',false],['文字','{{侦查.点数}} <%= macro("原值") %>']]));
 assert.equal(scope.calls.selected,1);
 assert.equal(scope.calls.closed,1);
 assert.equal(scope.calls.fields.filter(k=>k==='n').length,1);
 assert.ok(!scope.calls.fields.includes('draft'));
 const stale=workspace();
 let live=true;
 const request=readTriggerInputs(config,{...stale,current:()=>live});
 live=false;
 await assert.rejects(request,{code:'DISPATCH_STALE'});
 assert.equal(stale.calls.closed,1);
 assert.throws(()=>checkProgram({...base,triggers:[conditional],
  macros:[{...base.macros[0],table:'T_CHAR_DOSSIER',subject:'focus',recordId:''}]}),{code:'TRIGGER_REFERENCE'});
});

test('trigger names and references are unique, closed and limited to actual dice outcomes',()=>{
 assert.doesNotThrow(()=>checkProgram({...base,triggers:[{...dice,name:'读数'}]}));
 for(const name of ['constructor','侦查.合计','原值','累加'])
  assert.throws(()=>checkProgram({...base,triggers:[{...dice,name}]}),{code:'MACRO_NAME'});
 assert.throws(()=>checkProgram({...base,triggers:[dice,dice]}),{code:'MACRO_NAME'});
 assert.throws(()=>checkProgram({...base,triggers:[{...dice,bonus:'不存在'}]}),{code:'TRIGGER_REFERENCE'});
 assert.throws(()=>checkProgram({...base,triggers:[{...conditional,onPass:'不存在'}]}),{code:'TRIGGER_REFERENCE'});
 const noTarget={name:'无目标',enabled:true,mode:'turn',dice:'d12'};
 for(const text of ['{{侦查}}','{{原值.合计}}','{{无目标.结果}}','<%= dice("无目标").result %>','{{静默.修正}}',
  '{{侦查.total}}','{{侦查.未定义}}','<%= macro("侦查") %>','<%= macro("累加") %>','<%= dice("原值").total %>'])
  assert.throws(()=>checkProgram({...base,triggers:[dice,conditional,noTarget],templates:[template('正文',text)]}),{code:'MACRO_REFERENCE'});
});

test('script blocks, partial matches, malformed calls and split expressions cannot enter a saved template',async()=>{
 const bad=['<% return 1 %>','<%- macro("原值") %>','<%= macro("原值"); alert() %>',
  '<%= dice("侦查").total || 0 %>','<%= dice("侦查")["total"] %>','<%= dice("侦查").total.toString() %>',
  '<%= macro("原值").total %>','<%= macro(name) %>','<%= macro("原"+"值") %>','<%= macro("原值",0) %>',
  '<%= dice("侦查") %>','<%# note %>','<%= macro("原值") %><% code %>','<%= macro("原值")',' %>',
  '<%= macro("原值") <%= macro("原值") %>','{{原值.}}','{{侦查.合计.}}','{f0}'];
 for(const text of bad)assert.throws(()=>checkProgram({...base,triggers:[dice],
  templates:[template('正文','{{原值}}'+text,false)]}),{code:'MACRO_REFERENCE'});
 assert.throws(()=>checkProgram({...base,templates:[template('甲','{{原值}}<%= macro('),template('乙','"原值") %>{{原值}}')]}),
  {code:'MACRO_REFERENCE'});
 const text='a < b · 90% · \\{旧\\} · C:\\tmp · <%= macro("原值") %>';
 const route=compileRecordRoutes({...base,templates:[template('普通',text)]},new Map());
 assert.equal((await renderRecordRoutes(route,workspace())).text,'a < b · 90% · {旧} · C:\\tmp · 0');
});

test('one scoped membership lookup supplies multiple boolean macros without listing objects or fetching fields',async()=>{
 const scope=workspace(),definitions=[
  {id:'交通',label:'交通工具',parents:[],capabilities:['载客']},
  {id:'船',label:'渡船',parents:['交通'],capabilities:['航行']},
  {id:'舞台',label:'舞台',parents:[],capabilities:['搭景']}
 ];
 let loads=0;
 const registry={definitions:row({entry:definitions})};
 Object.defineProperty(registry,assignmentId(table,recordId),{enumerable:true,get(){
  loads++;return row({entry:{table,recordId,types:['船']}});
 }});
 scope.snapshot.state.tables[TYPE_TABLE]=new Proxy(registry,{ownKeys:()=>assert.fail('walked unrelated assignments')});
 const gate={name:'客运',table,recordId,mode:'membership',subject:'record',requires:{types:['交通'],capabilities:['航行']}};
 const absent={...gate,name:'演出',requires:{capabilities:['搭景']}};
 const missing={...gate,name:'过期',requires:{types:['撤销']}};
 const input={macros:[gate,absent,missing],commands:[],triggers:[gate,absent,missing].map((g,i)=>({
  name:'动作'+i,enabled:true,mode:'condition',macro:g.name,compare:'eq',value:'否',dice:'d6'
 })),templates:[template('消息','{{客运}} / {{演出}} / {{客运}}'),template('旧项','不能显示 {{过期}}')]};
 const selected=delivery(input);
 const values=await readTriggerInputs(selected.config,scope);
 assert.deepEqual(values,new Map([['客运',true],['演出',false]]));
 assert.equal(loads,1);
 const result=await renderRecordRoutes(compileRecordRoutes(selected.config,selected.formats),scope);
 assert.equal(result.text,'是 / 否 / 是');
 assert.equal(result.membershipChecks,3);assert.equal(result.membershipUnknown,1);
 assert.equal(loads,2);assert.equal(result.reused,1);
 assert.deepEqual(scope.calls,{selected:0,fields:[],closed:0});
});

test('membership cannot impersonate a field, a list, a numerical bonus or an arbitrary comparison',()=>{
 const item={name:'能航行',table,recordId,subject:'record',mode:'membership',requires:{types:['船']}};
 const trigger={...conditional,macro:item.name,compare:'eq',value:'否'};
 const config={...base,macros:[item],templates:[],triggers:[trigger]};
 assert.doesNotThrow(()=>checkProgram(config));
 for(const extra of [{field:'n'},{format:'甲'},{subject:'matching'},{subject:'focus',table:'T_CHAR_DOSSIER'},
  {requires:null},{requires:{types:[]}}]){
  assert.throws(()=>checkProgram({...config,macros:[{...item,...extra}]}));
 }
 const {requires,...noTest}=item;
 assert.throws(()=>checkProgram({...config,macros:[noTest]}),{code:'MACRO_DEFINITION'});
 for(const bad of [{...trigger,value:'1'},{...trigger,compare:'gt',value:'0'},{...trigger,compare:'ne'}])
  assert.throws(()=>checkProgram({...config,triggers:[bad]}),{code:'TRIGGER_DEFINITION'});
 assert.throws(()=>checkProgram({...config,triggers:[{...dice,bonus:item.name}]}),{code:'TRIGGER_REFERENCE'});
});

test('nested trigger dependencies retain active operands and bonuses, with one read per physical field',async()=>{
 const part={macro:'开关',compare:'eq',value:'否'};
 const when={all:[{conditionRef:'crew'},{any:[part,{all:[part,{macro:'进度别名',compare:'gte',value:'0'}]}]}]};
 const active={...dice,mode:'enter',when,bonus:'原值',onPass:command.name};
 const paused={...dice,name:'暂停',enabled:false,mode:'leave',when:{any:[{...part,macro:'草稿'}]}};
 const config={...base,macros:[...base.macros,macro('进度别名','n'),macro('开关','enabled'),macro('草稿','draft')],
  templates:[template('检定','{{侦查.合计}}'),template('关闭','{{暂停.合计}} {{草稿}}')],
  triggers:[active,paused]};
 const selected=delivery(config);
 assert.deepEqual(selected.config.macros,config.macros.slice(0,3));
 assert.deepEqual(selected.config.triggers,[{...dice,mode:'enter',when,bonus:'原值'}]);
 assert.deepEqual(selected.config.templates,[config.templates[0]]);
 assert.deepEqual(selected.config.commands,[]);
 assert.ok(Object.isFrozen(selected.config.triggers[0].when.all[1].any));
 for(const program of [checkProgram(config),selected.config]){
  const scope=workspace();
  const data=await readTriggerInputs(program,scope);
  assert.deepEqual(data,new Map([['原值',0],['进度别名',0],['开关',false]]));
  assert.equal(scope.calls.selected,1);
  assert.equal(scope.calls.closed,1);
  assert.deepEqual(scope.calls.fields.sort(),['enabled','n']);
 }
 const source=workspace();
 const result=await renderRecordRoutes(compileRecordRoutes(selected.config,selected.formats),{...source,rolls});
 assert.equal(result.text,'8');
 assert.equal(source.calls.selected,0);
 const changed=structuredClone(config);
 changed.triggers[0].when.all[1].any[1].all[1].macro='缺失';
 assert.throws(()=>checkProgram(changed),{code:'TRIGGER_REFERENCE'});
});

const shared={id:'gate',name:'准入',when:{all:[{macro:'原值',compare:'eq',value:'0'}]}};
const gated={...base,rules:[shared],triggers:[{name:'开场',enabled:true,ruleRef:'gate',mode:'enter',dice:'d6'}],
 templates:[{...base.templates[0],ruleRef:'gate'}]};

test('one saved predicate has stable, local references with no embedded actions, cycles or implicit defaults',()=>{
 assert.deepEqual(checkProgram(base),base);
 const input=structuredClone(gated),saved=checkProgram(input);
 input.rules[0].when.all[0].value='99';
 assert.deepEqual(saved,gated);
 assert.ok(Object.isFrozen(saved.rules[0].when.all[0]));
 for(const rules of [null,{},[],[{...shared,id:''}],[{...shared,id:'constructor'}],[{...shared,id:'?' }],
  [shared,{...shared,name:'另名'}],[shared,{...shared,id:'other'}],[{...shared,onPass:'累加'}],
  [{...shared,when:{any:[{ruleRef:'gate'}]}}],[{...shared,when:{all:[{macro:'缺项',compare:'eq',value:'0'}]}}]]){
  assert.throws(()=>checkProgram({...gated,rules}));
 }
 for(const edit of [{ruleRef:null},{ruleRef:'missing',enabled:false},{mode:'turn'},{conditionRef:'g'},
  {when:shared.when},{macro:'原值',compare:'eq',value:'0'}]){
  assert.throws(()=>checkProgram({...gated,triggers:[{...gated.triggers[0],...edit}]}));
 }
 for(const ruleRef of ['missing',false,''])assert.throws(()=>checkProgram({...gated,
  templates:[{...gated.templates[0],enabled:false,ruleRef}]}),{code:'MACRO_RULE'});
 assert.equal(delivery({...gated,triggers:[],templates:[]}),null);
});

test('segment rules select before collecting private subjects and reuse the exact scalar cell already read',async()=>{
 const hidden=macro('机密','draft'),copy=macro('别名','n');
 const rules=[shared,{id:'never',name:'不足',when:{any:[{macro:'原值',compare:'gt',value:'0'}]}},
  {id:'lost',name:'未明',when:{all:[{macro:'未知',compare:'eq',value:'9'}]}},
  {id:'off',name:'未用',when:{all:[{macro:'机密',compare:'eq',value:'0'}]}}];
 const route=delivery({...gated,triggers:[],macros:[...base.macros,copy,hidden,macro('未知','unseen')],rules,
  templates:[...gated.templates,{...template('同场','重复 {{别名}}'),ruleRef:'gate'},
   ...['never','lost','off'].map(id=>({...template(id,'受限 {{机密}}',id!=='off'),ruleRef:id}))]});
 assert.deepEqual(route.config.rules.map(r=>r.id),['gate','never','lost']);
 assert.doesNotMatch(JSON.stringify(route.config.rules),/准入|不足|未明|未用/);
 const compiled=compileRecordRoutes(route.config,route.formats),scope=workspace();
 const result=await renderRecordRoutes(compiled,scope);
 assert.equal(result.text,'记录 0\n\n重复 0');
 assert.deepEqual(scope.calls,{selected:1,fields:['n','unseen'],closed:1});
 assert.deepEqual([result.ruleChecks,result.filtered,result.fields],[3,2,2]);
 const next=workspace();
 next.snapshot.state.tables[table][recordId].values.n=-1;
 assert.equal((await renderRecordRoutes(compiled,next)).text,'');
 assert.deepEqual(next.calls.fields,['n','unseen']);
});

test('an inaccessible standard group never reveals a gated section, even when an unrelated section is open',async()=>{
 const input={...base,rules:[{...shared,when:{all:[{conditionRef:'gate'}]}}],
  templates:[...base.templates,{...template('门后','未公开 {{原值}}'),ruleRef:'gate'}]};
 const route=compileRecordRoutes(input,new Map()),scope=workspace();
 for(const matched of [true,null,false]){
  let calls=0;
  const result=await renderRecordRoutes(route,{...scope,projectConditions:(snapshot,ids)=>{
   calls++;assert.equal(snapshot,scope.snapshot);assert.deepEqual(ids,['gate']);return new Map([['gate',{matched}]]);
  }});
  assert.equal(calls,1);
  assert.equal(result.text,matched?'记录 0\n\n未公开 0':'记录 0');
 }
 assert.equal((await renderRecordRoutes(route,scope)).text,'记录 0');
});

const link=ruleRef=>({ruleRef});
const assembly=(id,all)=>({id,name:id,when:{all}});
const bulkRule=(id,leaf,n=31)=>assembly(id,Array.from({length:n},()=>leaf));
const chain=(count,wide=false)=>Array.from({length:count},(_,i)=>{
 const leaf=i?link('r'+(i-1)):shared.when.all[0];
 return bulkRule('r'+i,leaf,wide?31:1);
});

test('the longest named path is bounded even after visiting its tail through a shorter path',()=>{
 const rules=chain(16),root=assembly('root',[link('r0'),link('r15')]);
 for(const input of [rules,rules.toReversed()]){
  assert.doesNotThrow(()=>checkProgram({...base,rules:input}));
  for(const order of [[...input,root],[root,...input]])
   assert.throws(()=>checkProgram({...base,rules:order}),{code:'MACRO_RULE_LIMIT'});
 }
 // The same short path is legal from an inline consumer. It adds no named layer.
 const trigger={...gated.triggers[0],ruleRef:undefined,when:root.when};
 delete trigger.ruleRef;
 assert.doesNotThrow(()=>checkProgram({...base,rules,triggers:[trigger]}));
 const self=assembly('root',[link('root')]);
 assert.throws(()=>checkProgram({...base,rules:[self]}),{code:'MACRO_RULE_CYCLE'});
});

test('a 16-layer repeated fanout costs 512 stored nodes, 16 decisions, and one field read',async()=>{
 const rules=chain(16,true),input={...base,rules:rules.toReversed(),
  templates:[{...base.templates[0],ruleRef:'r15'}]};
 const selected=delivery(input),scope=workspace();
 assert.deepEqual(selected.config.rules.map(r=>r.id),rules.map(r=>r.id));
 const outputs=await renderRecordRoutes(compileRecordRoutes(selected.config,selected.formats),scope);
 assert.equal(outputs.text,'记录 0');
 assert.deepEqual([outputs.ruleDepth,outputs.ruleNodes,outputs.ruleChecks],[16,512,16]);
 assert.deepEqual(scope.calls,{selected:1,fields:['n'],closed:1});
 // A local wrapper adds two real nodes, even when disabled.
 const inline={enabled:false,mode:'condition',dice:'d6',name:'超额',when:{all:[link('r15')]}};
 assert.throws(()=>checkProgram({...input,triggers:[inline]}),{code:'MACRO_RULE_LIMIT'});
});

test('only distinct reachable definitions count against the per-root budget, including shallow wide graphs',async()=>{
 const children=Array.from({length:16},(_,i)=>bulkRule('c'+i,shared.when.all[0],i===15?14:31));
 const parent=assembly('root',children.map(r=>link(r.id)));
 // 17 + 15 * 32 + 15 = 512. An independent second root can use its own budget.
 const other=bulkRule('other',shared.when.all[0]);
 const config=checkProgram({...base,rules:[...children,parent,other]});
 const scope=workspace(),stats={};
 const result=await evaluateRecordRules(config,['root','other'],{...scope,stats});
 assert.deepEqual(result,new Map([['root',true],['other',true]]));
 assert.deepEqual([stats.ruleDepth,stats.ruleNodes,stats.ruleChecks],[2,512,18]);
 assert.equal(scope.calls.fields.length,1);
 children.at(-1).when.all.push(shared.when.all[0]);
 assert.throws(()=>checkProgram({...base,rules:[...children,parent]}),{code:'MACRO_RULE_LIMIT'});
});

test('a template alone brings its transitive dependencies, never dormant fields or rule labels',async()=>{
 const parent={id:'scene',name:'未公开的规则名',when:{any:[link('gate'),{conditionRef:'restricted'}]}};
 const input={...base,macros:[...base.macros,macro('闲置字段','draft')],
  rules:[parent,assembly('other',[{macro:'闲置字段',compare:'eq',value:'y'}]),shared],
  templates:[{...base.templates[0],ruleRef:'scene'}]};
 const {config,formats}=delivery(input);
 assert.deepEqual(config.rules.map(r=>r.id),['gate','scene']);
 assert.doesNotMatch(JSON.stringify(config),/未公开的规则名|准入|闲置字段|other/);
 const compiled=compileRecordRoutes(config,formats),scope=workspace();
 assert.equal((await renderRecordRoutes(compiled,scope)).text,'记录 0');
 scope.snapshot.state.tables[table][recordId].values.n=5;
 assert.equal((await renderRecordRoutes(compiled,scope)).text,'');
 assert.deepEqual(scope.calls.fields,['n','n']);
});

const stageTrigger={name:'演出',mode:'state',enabled:true,ruleRef:'entry',untilRef:'exit',
 activate:'打开',deactivate:'关闭',onEnter:command.name};
function stageProgram(){
 const set={...command,op:'set',field:'enabled'};
 return {...base,commands:[command,{...set,name:'打开',value:'是'},{...set,name:'关闭',value:'否'}],
  macros:[...base.macros,macro('信号','label')],
  rules:[{id:'entry',name:'入场',when:{all:[{macro:'原值',compare:'eq',value:'0'}]}},
   {id:'exit',name:'收工',when:{all:[{ruleRef:'finish'}]}},
   {id:'finish',name:'结束',when:{any:[{macro:'信号',compare:'eq',value:'结束'}]}}],
  triggers:[stageTrigger]};
}

test('state gates retain both dependency chains and strip all four actions from the delivery projection',async()=>{
 const input=stageProgram();
 input.triggers=[{...stageTrigger,onLeave:command.name}];
 const {config}=delivery(input);
 assert.deepEqual(config.commands,[]);
 assert.deepEqual(config.triggers,[{name:'演出',mode:'state',enabled:true,ruleRef:'entry',untilRef:'exit'}]);
 assert.deepEqual(config.rules.map(r=>r.id),['entry','finish','exit']);
 const scope=workspace();
 assert.deepEqual([...await readTriggerInputs(config,scope)].map(([key])=>key),['原值','信号']);
 assert.equal(scope.calls.selected,1);
 assert.deepEqual(scope.calls.fields,['n','label']);
 const reduced=delivery({...input,triggers:[{...stageTrigger,enabled:false}]}).config;
 assert.equal(reduced.rules,undefined);
 assert.deepEqual(reduced.macros.map(m=>m.name),['原值']);
});

test('state definitions require same-cell setters, unambiguous references and one automatic writer',()=>{
 const input=stageProgram(),t=stageTrigger;
 const testTrigger=patch=>checkProgram({...input,triggers:[{...t,...patch}]});
 for(const patch of [{untilRef:t.ruleRef},{untilRef:''},{activate:t.deactivate},{deactivate:'未声明'},
  {onEnter:'缺指令'},{onPass:'打开'},{dice:'d20'},{when:input.rules[0].when},{onLeave:''}])
  assert.throws(()=>testTrigger(patch),{code:'MACRO_STATE'});
 assert.throws(()=>testTrigger({untilRef:'missing',enabled:false}),{code:'MACRO_RULE'});
 assert.throws(()=>testTrigger({mode:'enter'}),{code:'TRIGGER_DEFINITION'});
 for(const patch of [{op:'add'},{table:'Other'},{recordId:'other'},{field:'label'},{value:'是'}]){
  const commands=input.commands.map(c=>c.name==='关闭'?{...c,...patch}:c);
  assert.throws(()=>checkProgram({...input,commands}),{code:'MACRO_STATE'});
 }
 for(const extra of [{...t,name:'另一场'},{...dice,onPass:'打开'},{...dice,onFail:'关闭'}]){
  assert.throws(()=>checkProgram({...input,triggers:[extra,t]}),{code:'MACRO_STATE_CONFLICT'});
 }
 assert.throws(()=>testTrigger({onLeave:'打开'}),{code:'MACRO_STATE_CONFLICT'});
 assert.doesNotThrow(()=>checkProgram({...input,triggers:[t,{...t,name:'备用',enabled:false}]}));
 assert.throws(()=>checkProgram({...input,templates:[template('通知','{{演出.点数}}')]}),{code:'MACRO_REFERENCE'});
});

test('time controls require an independent scalar source, unique add instruction and a termination path',()=>{
 const input=stageProgram(),clock=macro('时刻','time'),pay={...command,name:'支付',field:'pay'};
 const cfg={...input,macros:[...input.macros,clock],commands:[...input.commands,pay]};
 const timed={...stageTrigger,clock:'macro',clockMacro:'时刻',every:'3',onPulse:'支付'};
 const check=(patch={},extra={})=>checkProgram({...cfg,triggers:[{...timed,...patch}],...extra});
 const error=code=>({code});
 for(const patch of [{every:2},{every:'0'},{every:'1.2'},{budget:'00'},{budget:'9007199254740992'},
  {clock:'world'},{clock:'real'},{clockMacro:'未知'},{clockMacro:''},{onPulse:'打开'},
  {pauseRef:'entry'},{pauseRef:'exit'}])assert.throws(()=>check(patch),error('MACRO_TIME'));
 const {untilRef,...onlyBudget}=timed;
 assert.throws(()=>check({}, {triggers:[onlyBudget]}),error('MACRO_STATE'));
 assert.doesNotThrow(()=>check({}, {triggers:[{...onlyBudget,budget:'10'}]}));
 assert.throws(()=>check({pauseRef:'unavailable'}),error('MACRO_RULE'));
 assert.throws(()=>check({clockMacro:'原值'}),error('MACRO_TIME_CONFLICT'));
 assert.throws(()=>check({onLeave:'支付'}),error('MACRO_TIME_CONFLICT'));
 assert.throws(()=>check({}, {macros:[...input.macros,{...clock,subject:'player',table:'T_CHAR_DOSSIER',recordId:''}]}),error('MACRO_TIME'));
 assert.throws(()=>check({}, {triggers:[timed,{...dice,onPass:'支付'}]}),error('MACRO_TIME_CONFLICT'));
 const projected=delivery({...cfg,triggers:[{...timed,pauseRef:'finish'}]}).config;
 assert.deepEqual(projected.commands,[]);
 assert.ok(projected.macros.some(m=>m.name==='时刻'));
 assert.ok(!JSON.stringify(projected).includes('支付'));
});

test('calendar bindings project only enabled dependency paths, with one read across gates and parallel views',async()=>{
 const field=(name,field,output)=>({name,field,output,mode:'calendar'});
 const config={...base,calendarFields:[
  {name:'父',id:'root',source:'macro',ref:'原值',step:'2'},
  {name:'分段',id:'part',source:'field',ref:'root',parts:[{label:'小',size:'5'},{label:'大',size:'3'}]},
  {name:'保密',id:'private',source:'macro',ref:'隐藏',step:'1'}
 ],macros:[...base.macros,macro('隐藏','denied'),field('第几','part','cycle'),field('哪段','part','label'),
  field('量','root','total'),field('未选','private','total')],
 rules:[{id:'first',name:'读数',when:{all:[{macro:'哪段',compare:'eq',value:'小'}]}}],
 templates:[{...template('共用','{{量}} {{哪段}} {{第几}} {{原值}}'),ruleRef:'first'},template('停用','{{未选}}',false)]};
 const {config:selected,formats}=delivery(config);
 assert.deepEqual(selected.calendarFields.map(r=>r.id),['root','part']);
 assert.ok(selected.macros.every(m=>!['隐藏','未选'].includes(m.name)));
 const scope=workspace(),plan=compileRecordRoutes(selected,formats);
 const before=await renderRecordRoutes(plan,scope);
 assert.equal(before.text,'0 小 1 0');
 assert.equal(before.calendarReads,3);
 assert.deepEqual(scope.calls,{selected:1,fields:['n'],closed:1});
 scope.snapshot.state.tables[table][recordId].values.n=10;
 assert.equal((await renderRecordRoutes(plan,scope)).text,'');
 assert.deepEqual(scope.calls,{selected:2,fields:['n','n'],closed:2});
 const unguarded=compileRecordRoutes({...config,templates:[template('同源','{{哪段}}·{{原值}}·{{量}}')]},formats);
 const after=await renderRecordRoutes(unguarded,scope);
 assert.equal(after.text,'大·10·5');
 assert.equal(after.fields,1);
 assert.equal(after.batches,1);
 const fail=patch=>assert.throws(()=>checkProgram({...config,...patch}),{code:'MACRO_CALENDAR'});
 fail({calendarFields:[]});
 fail({macros:[...config.macros,field('无段名','root','label')]});
 fail({macros:[...config.macros,field('无此属性','part','raw')]});
 fail({macros:[...config.macros,{...field('冒充','part','total'),table}]});
 fail({calendarFields:[{...config.calendarFields[0],ref:'量'},...config.calendarFields.slice(1)]});
});

test('a frame rechecks direct inputs, stopping at stable child truth and keeping each boundary independent',async()=>{
 const scope=workspace(),stats={},groups=new Map([['crew',{matched:true}]]);
 const rules=[assembly('a',[{macro:'原值',compare:'lte',valueMacro:'限额'}]),
  assembly('b',[link('a'),{conditionRef:'crew'}]),assembly('c',[link('a'),link('b')])];
 const input=checkProgram({...gated,macros:[...base.macros,macro('限额','n')],rules,
  templates:[],triggers:[{...gated.triggers[0],ruleRef:'c'}]});
 const frame=await readConditionFrame(input,{...scope,stats,projectConditions:()=>groups});
 const {facts,decisions}=frame;
 const sample=(v,result,count)=>{
  if(v==null)facts.delete('限额');else facts.set('限额',v);
  assert.equal(frame.decide(frame.shared,facts).get('c'),result);
  assert.equal(stats.ruleEvaluations,count);
 };
 sample(0,true,3);
 sample(1,true,4);
 sample(-1,false,7);
 sample(null,null,10);
 sample(null,null,10);
 groups.set('crew',{matched:false});
 sample(null,false,12);
 groups.clear();
 sample(0,null,15);
 assert.equal(decisions.get('c'),true);
 assert.equal(stats.ruleHits,9);
 assert.deepEqual(scope.calls,{selected:1,fields:['n'],closed:1});
 const fresh=await readConditionFrame(input,{...workspace(),stats:{},projectConditions:()=>new Map()});
 assert.equal(fresh.decisions.get('c'),null);
});

test('many equal boundaries keep separate verdicts with no repeated comparison through a sixteen-level diamond',async()=>{
 const stats={},rules=chain(16,true);
 const input=checkProgram({...gated,rules,templates:[],triggers:[{...gated.triggers[0],ruleRef:'r15'}]});
 const scope=workspace(),frame=await readConditionFrame(input,{...scope,stats});
 const facts=new Map(frame.facts);
 for(let i=1;i<=256;i++){
  facts.set('unused',i);
  if(i===129)facts.set('原值',1);
  const verdicts=frame.decide(frame.shared,facts);
  assert.equal(verdicts.get('r15'),i<=128);
  assert.notEqual(verdicts,frame.decisions);
 }
 assert.equal(frame.decisions.get('r15'),true);
 assert.deepEqual([stats.ruleChecks,stats.ruleEvaluations,stats.ruleHits],[16,32,255*16]);
 assert.deepEqual(scope.calls,{selected:1,fields:['n'],closed:1});
});

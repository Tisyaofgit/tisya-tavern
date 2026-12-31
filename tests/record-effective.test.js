import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {checkProgram,compileRecordRoutes,readDefinitions,readRecordSelection,readConditionFrame,
 renderRecordRoutes,ROUTES,routeChange} from '../engine/record-macros.mjs';
import {effectiveIndex,effectiveOps,renameEffective} from '../engine/record-effective.mjs';

const field=name=>({name,mode:'value',subject:'record'});
const result=(name,base,steps)=>({name,mode:'effective',base,steps});
function project(plan,request,input){
 const values=new Map(Object.entries(input)),stats={};
 plan.apply(request,values,stats);
 return {values,stats};
}

test('effective values use a shared derived graph and apply each active source in declared order',()=>{
 const rows=[
  result('合计','当前值',[{op:'add',macro:'上限'}]),
  result('上限','当前值',[{op:'min',value:'5'}]),
  result('当前值','基础',[
   {op:'multiply',value:'1.5'},
   {op:'add',macro:'修正',when:{macro:'已激活',compare:'eq',value:'是'}},
   {op:'divide',value:'-2',when:{macro:'阶段',compare:'eq',value:'休整'}},
   {op:'max',value:'-10'}
  ]),
  result('无关','不可读',[]),field('基础'),field('修正'),field('不可读'),
  {name:'已激活',mode:'membership',subject:'linked'},
  {name:'阶段',mode:'calendar',output:'label'}
 ];
 const plan=effectiveIndex(rows);
 assert.deepEqual(plan.refs('合计'),new Set(['当前值','上限']));
 assert.deepEqual(plan.expand(['合计']),new Set(['基础','修正','已激活','阶段','当前值','上限','合计']));
 const input={基础:8,修正:-0.5,已激活:true,阶段:'行进'};
 const first=project(plan,['合计','当前值','合计'],input);
 assert.deepEqual(Object.fromEntries(first.values),{...input,当前值:11.5,合计:16.5});
 assert.deepEqual(first.stats,{effectiveReads:3,effectiveSteps:5,effectiveUnknown:0});
 assert.doesNotMatch(JSON.stringify(first.stats),/当前值|合计|修正|行进|11\.5/);
 assert.equal(project(plan,['合计'],{...input,阶段:'休整'}).values.get('合计'),-11.5);
 assert.equal(project(plan,['合计'],{基础:8,已激活:false,阶段:'行进'}).values.get('合计'),17);
 assert.deepEqual(Object.fromEntries(project(plan,['基础'],input).values),input);
});

test('unknown conditions, inaccessible inputs, unsafe numbers and zero divisors never reuse a previous value',()=>{
 const plan=effectiveIndex([field('甲'),field('乙'),field('条件'),
  result('余量','甲',[{op:'subtract',macro:'乙',when:{macro:'条件',compare:'gte',value:'-1.5'}}]),
  result('比率','余量',[{op:'divide',macro:'乙'}]),result('独立','甲',[])]);
 const request=['比率','独立','余量'];
 const {values}=project(plan,request,{甲:2,乙:2,条件:-1.5});
 assert.equal(values.get('余量'),0);assert.equal(values.get('比率'),0);
 values.delete('条件');
 const stats={};
 plan.apply(request,values,stats);
 assert.equal(values.has('余量'),false);assert.equal(values.has('比率'),false);
 assert.equal(values.get('独立'),2);assert.equal(stats.effectiveUnknown,2);
 const zero=project(plan,request,{甲:1,乙:0,条件:0});
 assert.equal(zero.values.has('比率'),false);assert.equal(zero.values.get('余量'),1);
 for(const bad of [null,true,'0',NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
  const got=project(plan,request,{甲:bad,乙:1,条件:0});
  assert.equal(got.values.has('独立'),false);
  assert.equal(got.values.has('余量'),false);
 }
 assert.equal(project(plan,request,{甲:1,乙:0.25,条件:-3}).values.get('比率'),4);
 assert.equal(project(plan,request,{甲:1,条件:-3}).values.get('余量'),1);
 assert.equal(project(plan,request,{甲:1,条件:-1}).values.has('余量'),false);
 assert.equal(project(plan,request,{甲:Number.MAX_SAFE_INTEGER,乙:-1,条件:0}).values.has('余量'),false);
});

test('effective definitions reject cycles, mixed operands, unavailable references and executable shapes',()=>{
 const base=[field('A'),{name:'B',mode:'membership',subject:'scene'},
  {name:'C',mode:'value',subject:'focus'},{name:'D',mode:'calendar',output:'label'}];
 const invalid=(...items)=>assert.throws(()=>effectiveIndex([...base,...items]),{code:'MACRO_EFFECTIVE'});
 for(const ref of ['B','C','D','X','E'])invalid(result('E',ref,[]));
 invalid(result('E','F',[]),result('F','A',[{op:'add',macro:'E'}]));
 invalid(result('E','A',[{op:'add',value:'1',when:{macro:'F',compare:'eq',value:'0'}}]),result('F','E',[]));
 for(const step of [{op:'eval',value:'1'},{op:'add',value:'4',macro:'A'},{op:'multiply'},
  {op:'add',macro:'B'},{op:'add',macro:'C'},{op:'add',macro:'D'},{op:'add',macro:'X'},
  {op:'add',value:'1',code:'run'},{op:'add',value:'1',when:{macro:'B',compare:'ne',value:'是'}},
  {op:'add',value:'1',when:{macro:'D',compare:'gt',value:'1'}},
  {op:'add',value:'1',when:{ruleRef:'rule'}},{op:'min',value:'3',when:{macro:'A',compare:'eq'}}])
  invalid(result('E','A',[step]));
 for(const value of ['',1,'1e3','+','0x10','NaN','Infinity','9007199254740992','-1.','1*2','+1 '])
  invalid(result('E','A',[{op:'add',value}]));
 invalid(result('E','A',Array(65).fill({op:'add',value:'1'})));
 invalid({...result('E','A',[]),table:'source'});
});

test('renaming an operand updates its references without replacing literal text or editing another binding',()=>{
 assert.deepEqual(new Set(effectiveOps),new Set(['add','subtract','multiply','divide','min','max']));
 const row=result('合计','条件',[{op:'add',macro:'条件',when:{macro:'条件',compare:'ne',value:'条件'}}]);
 const original=effectiveIndex([field('条件'),row]);
 renameEffective(row,'条件','替换');
 assert.deepEqual(row,result('合计','替换',[{op:'add',macro:'替换',when:{macro:'替换',compare:'ne',value:'条件'}}]));
 assert.equal(project(original,['合计'],{条件:3}).values.has('合计'),false);
 assert.deepEqual(original.refs('合计'),new Set(['条件']));
 const names=original.refs('合计');names.clear();
 assert.deepEqual(original.expand(['合计']),new Set(['合计','条件']));
});

test('timing, modifiers and a shared rule read the same authorized snapshot as the delivered template',async()=>{
 const raw=(name,k)=>({...field(name),table:'Inputs',recordId:'one',field:k});
 const row={values:{raw:7,gain:3,origin:5},states:{raw:'known',gain:'known',origin:'known'}};
 const schema={Inputs:{id:'Inputs',fields:['raw','gain','origin'].map(key=>({key,type:'INTEGER'}))}};
 const snapshot={state:{schema,tables:{Inputs:{one:row}}},revision:1,contextKey:'read-effective'};
 const calls=[];
 function queries(options,source,read){
  assert.equal(source,snapshot);
  return createWorkspaceQueries({...options,select:async project=>project(snapshot)},c=>{
   calls.push(c.field);
   return read(c);
  });
 }
 const scope={snapshot,queries,current:()=>true};
 const program=checkProgram({commands:[],
  calendarFields:[{name:'周期',id:'clock',source:'macro',ref:'刻度',step:'2'}],
  macros:[
   result('有效','增益',[{op:'subtract',value:'1.5',when:{macro:'时段',compare:'gte',value:'2'}}]),
   result('增益','基础',[{op:'multiply',value:'2'},{op:'add',macro:'加值'}]),
   raw('基础','raw'),raw('加值','gain'),raw('刻度','origin'),
   {name:'时段',mode:'calendar',field:'clock',output:'total'},
   result('无关','未公开',[]),raw('未公开','denied')
  ],
  rules:[{name:'检验',id:'eligible',when:{all:[{macro:'有效',compare:'gte',value:'15.5'}]}}],
  templates:[{enabled:true,ruleRef:'eligible',name:'通过',template:'{{基础}} / {{有效}} / <%= macro("有效") %>'}]
 });
 const change=routeChange('owner','story',program);
 const {config,formats}=readDefinitions({state:{tables:{[ROUTES]:{[change.recordId]:change}}}},'owner','story',{delivery:true});
 assert.doesNotMatch(JSON.stringify(config),/无关|未公开|denied/);
 const compiled=compileRecordRoutes(config,formats);
 const selection={ids:new Set(['eligible']),names:new Set(['有效']),boundaries:new Map()};
 const {values,verdicts}=await readRecordSelection(program,selection,scope);
 assert.deepEqual([...values],[['有效',15.5]]);
 assert.deepEqual([...verdicts],[['eligible',true]]);
 assert.deepEqual(calls.splice(0).sort(),['gain','origin','raw']);
 const rendered=await renderRecordRoutes(compiled,scope);
 assert.equal(rendered.text,'7 / 15.5 / 15.5');
 assert.deepEqual(calls.splice(0).sort(),['gain','origin','raw']);
 row.values.origin=1;snapshot.revision++;
 assert.equal((await renderRecordRoutes(compiled,scope)).text,'7 / 17 / 17');
 row.states.gain='unknown';snapshot.revision++;
 assert.equal((await renderRecordRoutes(compiled,scope)).text,'');
 const missing=await readRecordSelection(program,selection,scope);
 assert.deepEqual([...missing.values],[['有效',null]]);
 assert.deepEqual([...missing.verdicts],[['eligible',null]]);
});

test('a run projects only changed inputs and rebinds a previously skipped operand without sharing grants',()=>{
 const rows=[field('基础'),field('时刻'),field('修正'),
  result('费用','基础',[{op:'add',macro:'修正',when:{macro:'时刻',compare:'gt',value:'2'}}]),
  result('双倍','费用',[{op:'multiply',value:'2'}]),
  result('固定','基础',[{op:'subtract',value:'1'}])];
 const plan=effectiveIndex(rows),stats={};
 const run=plan.projector(['双倍','固定'],stats);
 assert.deepEqual(stats,{});
 function check(tick,boost,double,reads){
  const values=new Map([['基础',4],['时刻',tick],['双倍',999]]);
  if(boost!==null)values.set('修正',boost);
  run(values);
  assert.equal(values.get('固定'),3);
  assert.equal(values.get('双倍'),double);
  assert.equal(values.has('费用'),false);
  assert.equal(stats.effectiveReads,reads);
 }
 check(1,4,8,3);
 check(1,3,8,3); // Not accessed while its condition is false.
 check(2,3,8,4); // The value stays equal. Downstream work stops here.
 check(3,3,14,6);
 check(3,null,undefined,8);
 check(3,2,12,10);
 check(4,2,12,11);
 const other=new Map([['时刻',4],['修正',2]]);
 plan.projector(['双倍'],{})(other);
 assert.equal(other.has('双倍'),false);
});

test('command and condition consumers share one typed query per coordinate without changing the observed predicate',async()=>{
 const raw=name=>({...field(name),table:'Inputs',recordId:'one',field:'amount'});
 const calls=[],stats={};
 const trigger={name:'入口',enabled:true,mode:'enter',macro:'是否满足',compare:'gt',value:'0',onPass:'支付'};
 const program=checkProgram({
  commands:[{name:'支付',op:'add',table:'Balances',recordId:'two',field:'total',valueMacro:'合计'}],
  macros:[raw('是否满足'),raw('基数'),result('合计','基数',[{op:'add',macro:'基数'}]),
   {...raw('未使用'),field:'ignored'}],
  triggers:[trigger],templates:[]
 });
 const snapshot={contextKey:'one',revision:1,state:{
  schema:{Inputs:{id:'Inputs',fields:[{key:'amount',type:'NUMBER'},{key:'ignored',type:'NUMBER'}]}},
  tables:{Inputs:{one:{values:{amount:7,ignored:100},states:{amount:'known',ignored:'known'}}}}
 }};
 const frame=await readConditionFrame(program,{valueSources:new Set(['合计']),snapshot,stats,counts:stats,
  current:()=>true,queries:(options,db,reader)=>createWorkspaceQueries({...options,select:async project=>project(db)},
   c=>{calls.push(c.field);return reader(c);})});
 assert.deepEqual(calls,['amount']);
 assert.equal(frame.facts.get('合计'),14);
 assert.equal(frame.facts.has('未使用'),false);
 assert.deepEqual([...frame.byTrigger.get(program.triggers[0]).macros],['是否满足']);
 assert.deepEqual([stats.effectiveReads,stats.batches,stats.fields],[1,1,1]);
 const values=new Map(frame.facts);
 for(const [v,expected,reads] of [[7,14,1],[8,16,2],[null,undefined,3],[null,undefined,3],[0,0,4],[7,14,5]]){
  if(v===null)values.delete('基数');else values.set('基数',v);
  frame.reproject(values);
  assert.deepEqual([values.get('合计'),stats.effectiveReads],[expected,reads]);
 }
 assert.deepEqual(calls,['amount']);
 assert.equal(frame.facts.get('合计'),14);
});

test('the right side of a conditional modifier is a live dependency, including renames, unknowns and cycles',()=>{
 const gate={macro:'当前',compare:'gte',valueMacro:'容量'};
 const rows=[field('当前'),field('最大'),field('原值'),
  result('实得','原值',[{op:'multiply',value:'2',when:gate}]),
  result('容量','最大',[{op:'add',value:'1'}])];
 const stats={},index=effectiveIndex(rows),apply=index.projector(['实得'],stats);
 assert.deepEqual(index.expand(['实得']),new Set(['当前','容量','最大','原值','实得']));
 for(const [right,answer] of [[3,4],[3,4],[2,8],[null,undefined],[0,8]]){
  const values=new Map([['当前',3],['最大',right],['原值',4],['实得',-1]]);
  apply(values);
  assert.equal(values.get('实得'),answer);
 }
 assert.deepEqual([stats.macroComparisons,stats.comparisonUnknown],[4,1]);
 renameEffective(rows[3],'容量','新容量');
 assert.equal(gate.valueMacro,'新容量');
 assert.throws(()=>effectiveIndex(rows),{code:'MACRO_EFFECTIVE'});
 rows[4].name='新容量';
 assert.doesNotThrow(()=>effectiveIndex(rows));
 rows[4].base='实得';
 assert.throws(()=>effectiveIndex(rows),{code:'MACRO_EFFECTIVE'});
 gate.valueMacro='实得';
 assert.throws(()=>effectiveIndex(rows),{code:'MACRO_EFFECTIVE'});
 gate.valueMacro='当前';
 gate.value='0';
 assert.throws(()=>effectiveIndex(rows),{code:'MACRO_EFFECTIVE'});
 delete gate.value;
 assert.doesNotThrow(()=>effectiveIndex(rows));
});

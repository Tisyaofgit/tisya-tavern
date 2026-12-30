import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileRecordComposition,escapeCompositionText} from '../engine/record-composition.mjs';
import {createWorkspaceDispatcher} from '../engine/lifecycle.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';

const fields={
 名字:{key:'name'},年龄:{key:'age',kind:'number',expression:'{x}岁'},
 种族:{key:'species',kind:'reference'},旅客:{key:'aboard',kind:'boolean'},
 身高:{key:'height',kind:'number',expression:'{x}{单位}'}
};
const forms={名册:{parts:['{名字}','{年龄}','{种族}'],separator:'，'}};
const macros={名册:{form:'名册',subject:'主控'},旅客:{template:'本次乘船人 · {{名册}}'}};
const en=(value,extra={})=>({value,state:'known',...extra});
const ago={name:en('小满'),age:en(5,{state:'derived'}),species:en('db:7',{display:'羽族'}),aboard:en(false)};
const context=(row=ago)=>({subject:'p',resolve:()=> 'p',permit:()=>true,current:()=>true,read:()=>row});
const template=source=>compileRecordComposition({fields,forms,macros,template:source});

test('a birthday changes only a fresh read, leaving the source, numeric operand and historical text intact',async()=>{
 const plan=template('{{旅客}} / {年龄:value} / {旅客} / {旅客:value}');
 const ctx=context(),before=structuredClone(ago),requests=[];
 let age=5;
 ctx.read=(id,keys)=>{
  requests.push([id,keys]);
  return {...ago,age:en(age,{state:'derived'})};
 };
 const previous=await plan.render(ctx);
 assert.deepEqual(previous,{text:'本次乘船人 · 小满，5岁，羽族 / 5 / 否 / false'});
 age=6;
 assert.equal((await plan.render(ctx)).text,'本次乘船人 · 小满，6岁，羽族 / 6 / 否 / false');
 assert.match(previous.text,/5岁/);
 assert.deepEqual(requests,[['p',['name','age','species','aboard']],['p',['name','age','species','aboard']]]);
 assert.deepEqual(ago,before);
 assert.equal(plan.report().fields,8);
 assert.equal(plan.report().reused,4);
});

test('one short form reads only permitted fields through the workspace query service',async()=>{
 const workspace=createWorkspaceDispatcher({capture:()=>()=>true});
 const values={name:'小满',age:0};
 Object.defineProperty(values,'species',{get(){throw Error('blocked');}});
 const select=workspace.reader(fn=>fn({revision:1,state:{tables:{T:{p:{values}}}}}));
 const bindings=Object.fromEntries(['name','age','species'].map(field=>[field,{tableId:'T',recordId:'p',field}]));
 const queries=createWorkspaceQueries({bindings,select,current:()=>true,permit:(_,key)=>key!=='species'});
 const view=queries.bind('ARCHIVE');
 const result=await template('{{旅客}}').render({...context(),permit:(_,key)=>key!=='species',
  read(id,keys){assert.equal(id,'p');return view.read(keys);}
 });
 assert.equal(result.text,'本次乘船人 · 小满，0岁');
 assert.equal(queries.report().fields,2);
 assert.equal(workspace.report().reads,1);
 queries.close();
});

test('role aliases retain their positions without unioning grants or merging namesakes',async()=>{
 const plan=compileRecordComposition({fields,forms,macros:{...macros,关注:{subject:'关注',form:'名册',separator:'；'}},
  template:{parts:['主控 · {{名册}}','关注 · {{关注}}'],separator:'\n'}});
 const reads=[];
 const who=alias=>alias==='主控'?'p':['hidden','p','q'];
 const result=await plan.render({...context(),resolve:who,
  permit:(id,key,mode,alias)=>id!=='hidden'&&(alias==='主控'||key==='name'||id==='q'&&key==='age'),
  read:(id,keys)=>{reads.push([id,keys]);return id==='p'?ago:{name:en('小满'),age:en(7)};}
 });
 assert.equal(result.text,'主控 · 小满，5岁，羽族\n关注 · 小满；小满，7岁');
 assert.deepEqual(reads,[['p',['name','age','species']],['q',['name','age']]]);
 assert.equal(plan.report().reused,1);
});

test('missing values suppress their complete phrases and an unmet requirement suppresses the group',async()=>{
 const plan=template({prefix:'乘客 · ',parts:[{text:'{名字}',required:true},'身高{身高}','满{年龄}','种族{种族}'],separator:'，',suffix:'。'});
 for(const state of ['missing','unknown','unset','none','not_applicable','cleared','error']){
  const result=await plan.render(context({name:en('小满'),age:{state,value:8},species:en('secret-id'),height:en(130)}));
  assert.equal(result.text,'乘客 · 小满。');
 }
 for(const value of ['',null,'   ']){
  assert.equal((await plan.render(context({...ago,name:en(value)}))).text,'');
 }
 assert.equal((await template('{{旅客}}').render({...context(),permit:()=>false,read:()=>assert.fail()})).text,'');
 assert.equal((await template('{{旅客}}').render({...context(),resolve:()=>null,read:()=>assert.fail()})).text,'');
});

test('only authored templates are parsed and escaped literals and hand-entered macro text stay inert',async()=>{
 const opaque='{{user}} / {{名册}} / {年龄} / $& / \\';
 const literal='{{注释}} \\ {标签}';
 const plan=template(escapeCompositionText(literal)+' · {名字}');
 const result=await plan.render({...context(),resolve:()=>assert.fail(),read:(id,keys)=>{
  assert.deepEqual(keys,['name']);
  return {name:en(opaque)};
 }});
 assert.equal(result.text,literal+' · '+opaque);
 const hidden=compileRecordComposition({fields:{私语:{key:'whisper',expression:''}},template:'标题 · {私语}'});
 assert.equal((await hidden.render({...context(),read:()=>assert.fail()})).text,'');
 assert.equal((await template('').render(context())).text,'');
});

test('an original quotation keeps its own unit; incompatible or repeated units are rejected',async()=>{
 const plan=compileRecordComposition({fields:{...fields,原句:{key:'quote',kind:'quote'}},template:'{原句} / {身高}'});
 const raw='50余岁（雪宴时期）';
 assert.equal((await plan.render(context({quote:en(raw),height:en(108,{unit:'厘米'})}))).text,raw+' / 108厘米');
 await assert.rejects(template('{年龄}岁').render(context()),{code:'COMPOSITION_UNIT'});
 await assert.rejects(template('{年龄}').render(context({age:en(5,{unit:'潮年'})})),{code:'COMPOSITION_UNIT'});
 await assert.rejects(template('{身高}厘米').render(context({height:en(108,{unit:'厘米'})})),{code:'COMPOSITION_UNIT'});
 assert.equal((await template('{年龄:value}岁').render(context())).text,'5岁');
});

test('missing definitions, bad syntax, cross-form cycles and expansion limits fail closed',async()=>{
 assert.throws(()=>template('{姓名}'),{code:'COMPOSITION_REFERENCE'});
 assert.throws(()=>template('{{未知}}'),{code:'COMPOSITION_REFERENCE'});
 assert.throws(()=>template('{年龄'),{code:'COMPOSITION_SYNTAX'});
 assert.throws(()=>template('{年龄:code}'),{code:'COMPOSITION_SYNTAX'});
 assert.throws(()=>compileRecordComposition({template:'{{a}}',forms:{f:'{{b}}'},macros:{a:{form:'f'},b:{template:'{{a}}'}}}),{code:'COMPOSITION_CYCLE'});
 const macros={f0:{template:'{名字}'}};
 for(let i=1;i<=15;i++)macros['f'+i]={template:('{{f'+(i-1)+'}}').repeat(2)};
 const huge=compileRecordComposition({fields,macros,template:'{{f15}}'});
 await assert.rejects(huge.render({...context(),read:()=>assert.fail()}),{code:'COMPOSITION_BUDGET'});
 await assert.rejects(compileRecordComposition({fields,template:'{名字}',budget:1}).render(context()),{code:'COMPOSITION_BUDGET'});
});

test('late fetches cannot cross a visit, permission change or role rebinding and reports never include content',async()=>{
 const plan=template('{{旅客}}');
 for(const change of ['visit','grant','role']){
  let live=true,allow=true,id='p';
  const gate=Promise.withResolvers();
  const pending=plan.render({...context(),current:()=>live,resolve:()=>id,permit:()=>allow,read:()=>gate.promise});
  if(change==='visit')live=false;
  else if(change==='grant')allow=false;
  else id='another';
  gate.resolve(ago);
  await assert.rejects(pending,{code:'COMPOSITION_STALE'});
 }
 await assert.rejects(plan.render({...context(),read(){throw Error('private-canary');}}),{code:'COMPOSITION_READ',message:'COMPOSITION_READ'});
 const stats=plan.report();
 assert.equal(stats.failed,4);
 assert.ok(Object.values(stats).every(Number.isSafeInteger));
 assert.doesNotMatch(JSON.stringify(stats),/private|小满|年龄|人物/);
});

test('a picker may use a null-prototype alias map without exposing unselected material',async()=>{
 const aliases=Object.assign(Object.create(null),{f0:{key:'name',expression:'{x}'},f1:{key:'level',expression:'等级 {x}'}});
 const plan=compileRecordComposition({fields:aliases,forms:{row:{parts:['{f0}','{f1}'],separator:' / '}},
  macros:{摘要:{form:'row'}},template:'{{摘要}}'});
 const grants=new Set(['name','level']);
 const result=await plan.render({subject:'p',current:()=>true,permit:(id,key)=>id==='p'&&grants.has(key),
  read:(id,keys)=>{assert.deepEqual(keys,['name','level']);return {name:en('{{literal}}'),level:en('3'),secret:en('not shown')};}});
 assert.equal(result.text,'{{literal}} / 等级 3');
});

test('permission for an expression cannot enable the raw form through a nested alias',async()=>{
 const plan=compileRecordComposition({fields,macros:{裸值:{field:'年龄',mode:'value'}},
  template:{parts:['{年龄}','{{裸值}}','{年龄:value}'],separator:' / '}});
 const result=await plan.render({...context(),permit:(id,key,mode)=>mode==='expression'});
 assert.equal(result.text,'5岁');
});

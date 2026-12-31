import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountRecordMacros} from '../engine/record-macro-ui.mjs';

const person='T_CHAR_DOSSIER';
const catalog=[
 {id:person,label:'人物',fields:[{key:'name',label:'姓名'},{key:'age',label:'年龄'}],
  records:[{id:'hero',label:'小满'},{id:'friend',label:'同伴'}],
  formats:[{name:'岁数',columns:[{key:'age',expression:'{x}岁'}]}]},
 {id:'ITEMS',label:'物件',fields:[{key:'title',label:'名称'}],records:[{id:'bag',label:'包裹'}],formats:[]}
];
const command={name:'前进',table:person,recordId:'hero',field:'points',op:'add',value:'3'};
function fixture(t,config={macros:[],templates:[],commands:[]},tables=catalog,conditions,objectTypes){
 const win=new Window(),doc=win.document,main=doc.createElement('main');
 doc.body.append(main);
 const seen={version:1,config,conditions,objectTypes,confirm:[],preview:[],save:[],execute:[],read:0,disposed:0,live:true,approve:true};
 win.confirm=text=>{seen.confirm.push(text);return seen.approve;};
 const snapshot=()=>({version:seen.version,config:seen.config,tables,...(seen.conditions?{conditions:seen.conditions}:{}),
  ...(seen.objectTypes?{objectTypes:seen.objectTypes}:{})});
 const session={
  current:()=>seen.live,
  async read(){seen.read++;return snapshot();},
  async save(input,version){
   seen.save.push({input,version});
   if(seen.saveError)throw seen.saveError;
   seen.config=input;seen.version++;return snapshot();
  },
  async preview(input){seen.preview.push(input);return seen.previewResult??'<img src=bad> 小满';},
  async execute(...args){seen.execute.push(args);return seen.executeResult;},
  commandOptions(table,id){
   return !seen.denied&&table===person&&id==='hero'?
    [{key:'points',label:'进度',type:'NUMBER',ops:['set','add']},
     {key:'visible',label:'标记',type:'BOOLEAN',ops:['toggle']}]:[];
  },
  dispose(){seen.disposed++;}
 };
 const panel=mountRecordMacros(main,{service:{open:()=>session}});
 t.after(async()=>{panel.dispose();await win.happyDOM.close();});
 const query=s=>main.querySelector(s);
 const key=name=>query('[data-macro-key="'+name+'"]');
 const button=name=>query('[data-macro-action="'+name+'"]');
 const click=name=>button(name).click();
 const tab=name=>query('[data-macro-tab="'+name+'"]').click();
 function edit(name,value){
  const node=key(name);
  if(node.type==='checkbox')node.checked=value;
  else node.value=value;
  node.dispatchEvent(new win.Event(node.tagName==='SELECT'||node.type==='checkbox'?'change':'input',{bubbles:true}));
 }
 return {seen,win,panel,main,key,button,tab,click,edit,query,session};
}

test('资料宏按对象和简表取字段，原草稿不变，关闭发送时可安全预览和改名',async t=>{
 const {panel,win,seen,key,click,tab,edit,query}=fixture(t);
 await panel.ready;
 assert.equal(panel.kind,'record-macros');
 click('add');
 const input=key('name');
 input.focus();edit('name','年纪');
 assert.equal(key('name'),input);
 assert.equal(win.document.activeElement,input);
 edit('subject','focus');edit('separator',' / ');edit('mode','expression');
 assert.deepEqual([...key('field').options].map(o=>o.value),['age']);
 assert.equal(key('format').value,'岁数');
 tab('templates');click('add');
 assert.equal(key('enabled').checked,false);
 edit('name','人物介绍');edit('template','年龄。');
 key('template').setSelectionRange(2,2);click('insert');
 assert.equal(key('template').value,'年龄{{年纪}}。');
 click('preview');await panel.settled();
 const expect={macros:[{name:'年纪',table:person,subject:'focus',mode:'expression',field:'age',format:'岁数',separator:' / '}],
  templates:[{name:'人物介绍',template:'年龄{{年纪}}。',enabled:false}],commands:[]};
 assert.deepEqual(seen.preview,[expect]);
 const out=query('[aria-label="叙事预览"]');
 assert.equal(out.textContent,'<img src=bad> 小满');assert.equal(query('img'),null);
 assert.equal(seen.config.macros.length+seen.save.length+seen.execute.length,0);
 tab('macros');edit('name','岁数_1');
 assert.equal(out.hidden,true);assert.equal(out.textContent,'');
 tab('templates');assert.equal(key('template').value,'年龄{{岁数_1}}。');
 edit('enabled',true);
 click('save');await panel.settled();
 assert.equal(seen.save[0].version,1);
 assert.equal(seen.config.templates[0].enabled,true);
 assert.equal(panel.requestLeave().allowed,true);
 assert.deepEqual(seen.preview,[expect]);
});

test('切换资料表和读取方式会丢弃不相干绑定，动态人物仅用于人物表',async t=>{
 const {panel,seen,key,click,edit}=fixture(t);
 await panel.ready;
 click('add');edit('name','花名册');edit('subject','interaction');edit('mode','form');
 assert.equal(key('field'),null);assert.equal(key('recordId'),null);
 click('add');edit('name','物件名');edit('subject','record');edit('recordId','friend');
 edit('mode','expression');edit('table','ITEMS');
 assert.equal(key('subject').options.length,1);assert.equal(key('subject').value,'record');
 assert.equal(key('recordId').value,'bag');
 click('save');await panel.settled();assert.equal(seen.save.length,0);
 edit('mode','value');assert.equal(key('format'),null);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.macros,[
  {name:'花名册',table:person,mode:'form',format:'岁数',subject:'interaction',separator:'、'},
  {name:'物件名',table:'ITEMS',subject:'record',recordId:'bag',mode:'value',field:'title',separator:'、'}
 ]);
 edit('picker','0');click('remove');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros.map(m=>m.name),['物件名']);
 assert.equal(seen.save[1].version,2);
});

test('写入须保存并确认，等待时拒绝双击，成功后重新读取且复核可写选项',async t=>{
 const {panel,seen,key,button,click,tab,edit}=fixture(t);
 await panel.ready;
 tab('commands');click('add');edit('name',command.name);
 edit('recordId','friend');assert.equal(key('field').disabled,true);
 edit('recordId','hero');edit('op','add');edit('value','3');
 assert.equal(button('execute').disabled,true);
 click('execute');click('preview');await panel.settled();
 assert.equal(seen.execute.length+seen.confirm.length+seen.save.length,0);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.commands,[command]);
 seen.approve=false;click('execute');
 assert.equal(seen.execute.length,0);assert.match(seen.confirm[0],/前进.*小满.*进度.*加上 3/s);
 const deferred=Promise.withResolvers();
 seen.executeResult=deferred.promise;seen.approve=true;click('execute');click('execute');
 assert.equal(panel.requestLeave().allowed,false);
 assert.equal(seen.execute.length,1);
 const [name,version,intent]=seen.execute[0];
 assert.equal(name,'前进');assert.equal(version,2);assert.match(intent,/^[0-9a-f-]{36}$/);
 deferred.resolve();await panel.settled();
 assert.equal(seen.read,2);assert.equal(panel.requestLeave().allowed,true);
 edit('field','visible');assert.equal(key('value'),null);
 assert.equal(key('op').value,'toggle');click('save');await panel.settled();
 assert.deepEqual(seen.config.commands,[{name:'前进',table:person,recordId:'hero',field:'visible',op:'toggle'}]);
 seen.denied=true;click('execute');
 assert.equal(seen.execute.length,1);assert.equal(button('execute').disabled,true);
});

test('权限冲突和不确定的执行结果均要求重新读取，不重试也不展示异常原文',async t=>{
 const {panel,seen,button,click,tab,edit,main}=fixture(t,{macros:[],templates:[],commands:[command]});
 await panel.ready;tab('commands');edit('value','4');
 seen.saveError=Object.assign(Error('保密数据'),{code:'MACRO_STALE'});
 click('save');await panel.settled();click('save');
 assert.equal(seen.save.length,1);assert.equal(button('save').disabled,true);
 assert.doesNotMatch(main.textContent,/保密数据/);
 click('reload');await panel.settled();
 seen.executeResult=Promise.reject(Error('保密数据'));
 click('execute');await panel.settled();click('execute');
 assert.equal(seen.execute.length,1);assert.equal(button('execute').disabled,true);
 assert.equal(seen.read,2);assert.doesNotMatch(main.textContent,/保密数据/);
});

test('故事切换即丢弃旧预览和配置，释放后的异步结果无法重挂',async t=>{
 const {panel,seen,click,main,key}=fixture(t);
 await panel.ready;click('add');
 const job=Promise.withResolvers();
 seen.previewResult=job.promise;click('preview');
 seen.live=false;job.resolve('旧故事原文');await panel.settled();
 assert.doesNotMatch(main.textContent,/旧故事原文/);assert.equal(key('name'),null);
 seen.live=true;click('reload');await panel.settled();
 const next=Promise.withResolvers();
 seen.previewResult=next.promise;click('preview');
 panel.dispose();panel.dispose();next.resolve('旧故事原文');await panel.settled();
 assert.equal(main.children.length,0);assert.equal(seen.disposed,1);
});

test('无表空白态、名称校验与离开草稿确认',async t=>{
 const blank=fixture(t,undefined,[]);await blank.panel.ready;
 assert.equal(blank.button('add').disabled,true);
 const {panel,edit,click,seen,key}=fixture(t);await panel.ready;
 click('add');edit('name','包含 空格');click('save');
 edit('name','重名');click('add');edit('name','重名');click('save');
 assert.equal(seen.save.length,0);assert.equal(panel.requestLeave().allowed,false);
 seen.approve=false;assert.equal(panel.confirmLeave(),false);assert.equal(key('name').value,'重名');
 seen.approve=true;assert.equal(panel.confirmLeave(),true);assert.equal(key('name'),null);
 assert.equal(panel.requestLeave().allowed,true);
});

test('换页前暂时重名不会挪用另一条宏的引用，模板次序可调整',async t=>{
 const macro={table:person,subject:'player',mode:'value',field:'name',separator:'、'};
 const {panel,tab,edit,key,click,button,seen}=fixture(t,{
  macros:[{...macro,name:'甲'},{...macro,name:'乙'}],
  templates:[{name:'开篇',enabled:false,template:'{{甲}}与{{乙}}'},{name:'后记',enabled:true,template:'{{甲}}'}],
  commands:[]
 });
 await panel.ready;
 edit('name','乙');tab('templates');tab('macros');edit('name','丙');
 tab('templates');assert.equal(key('template').value,'{{丙}}与{{乙}}');
 assert.equal(button('up').disabled,true);
 click('down');assert.equal(button('down').disabled,true);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.templates.map(x=>x.template),['{{丙}}','{{丙}}与{{乙}}']);
});

const source={name:'阅历',table:person,mode:'value',subject:'player',field:'age',separator:'、'};
const toggle={name:'标记',table:person,recordId:'hero',field:'visible',op:'toggle'};
const check={name:'侦查',enabled:true,mode:'enter',macro:'阅历',compare:'gte',value:'2',
 dice:'2d6+3',bonus:'阅历',target:'8',test:'lte',onPass:'前进',onFail:'标记'};
const withRule=()=>({macros:[source],commands:[command,toggle],templates:[],triggers:[check]});

test('旧配置浏览第四页不改结构，空白故事可预填、关闭保存、读取和删除骰子',async t=>{
 const {panel,tab,click,button,key,seen}=fixture(t,undefined,[]);
 await panel.ready;tab('triggers');assert.equal(button('save').disabled,true);
 click('preview');await panel.settled();assert.equal(Object.hasOwn(seen.preview[0],'triggers'),false);
 click('add');assert.equal(key('enabled').checked,false);assert.equal(key('dice').value,'d20');
 click('remove');click('save');await panel.settled();assert.equal(Object.hasOwn(seen.config,'triggers'),false);
 click('add');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'触发器1',enabled:false,mode:'turn',dice:'d20'}]);
 assert.equal(seen.confirm.length,1);
 click('reload');await panel.settled();assert.equal(key('enabled').checked,false);
 click('remove');click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[]);
});

test('条件和数值修正只选单对象原值宏，确认后一次保存，预览、取消都不写',async t=>{
 const other=[{...source,name:'众人',subject:'focus'},{...source,name:'岁',mode:'expression',format:'岁数'}];
 const config={macros:[...other,source],templates:[],commands:[command,toggle]};
 const {panel,tab,click,key,seen,edit}=fixture(t,config);
 await panel.ready;tab('triggers');click('add');
 edit('name',check.name);edit('mode','condition');edit('compare','gte');edit('value','2');
 for(const keyName of ['macro','bonus'])assert.deepEqual([...key(keyName).options].map(o=>o.value).filter(Boolean),['阅历']);
 edit('mode','leave');edit('mode','enter');
 assert.equal(key('onFail').parentNode.hidden,true);
 const dice=key('dice');edit('dice','2d6+3');assert.equal(key('dice'),dice);
 edit('bonus','阅历');
 const target=key('target');edit('target','8');assert.equal(key('target'),target);
 assert.equal(key('test').value,'gte');assert.equal(key('onFail').parentNode.hidden,false);
 edit('test','lte');edit('onPass','前进');edit('onFail','标记');edit('enabled',true);
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[check]);assert.equal(seen.confirm.length+seen.save.length+seen.execute.length,0);
 seen.approve=false;click('save');await panel.settled();assert.equal(seen.save.length,0);
 assert.match(seen.confirm[0],/正式普通回合发送前.*自动修改存档.*预览不掷骰.*重试不重掷.*侦查.*前进.*标记/s);
 seen.approve=true;click('save');await panel.settled();
 assert.equal(seen.confirm.length,2);assert.deepEqual(seen.config.triggers,[check]);assert.equal(seen.execute.length,0);
 tab('templates');click('add');edit('name',check.name);click('insert');click('save');await panel.settled();
 assert.equal(seen.config.templates[0].name,check.name);assert.equal(seen.confirm.length,2);
 tab('commands');edit('value','9');click('save');await panel.settled();
 assert.equal(seen.confirm.length,3);
 tab('triggers');edit('enabled',false);click('save');await panel.settled();assert.equal(seen.confirm.length,3);
});

test('触发器、资料宏、成功与失败指令联动改名，保留字面量，模板按目标提供结果引用',async t=>{
 const blank={name:'落点',enabled:false,mode:'turn',dice:'d6'};
 const config=withRule();config.triggers.push(blank);
 const {panel,tab,key,click,main,seen,edit}=fixture(t,config);await panel.ready;
 tab('templates');click('add');
 const inserts=()=>[...main.querySelectorAll('[data-macro-action=insert]')];
 edit('triggerRef','落点');assert(!inserts().some(n=>n.textContent.includes('.结果')));
 edit('triggerRef','侦查');
 edit('template','<%= macro("阅历") %> <%= dice("侦查").result %> \\{\\{侦查.合计\\}\\} ');
 const text=key('template');text.setSelectionRange(text.value.length,text.value.length);
 for(const button of inserts())button.click();
 tab('triggers');edit('name','侦察');
 tab('macros');edit('name','年龄');tab('commands');edit('name','继续');edit('picker','1');edit('name','警觉');
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{...check,name:'侦察',macro:'年龄',bonus:'年龄',onPass:'继续',onFail:'警觉'},blank]);
 const body=seen.config.templates[0].template;
 for(const part of ['<%= macro("年龄") %>','<%= dice("侦察").result %>','\\{\\{侦查.合计\\}\\}',
  '{{年龄}}','{{侦察.合计}}','{{侦察.点数}}','{{侦察.修正}}','{{侦察.结果}}','<%= dice("侦察").total %>'])assert.ok(body.includes(part),part);
});

test('无骰子可直接关联成功指令，清除目标和条件会同步移除不再使用的键',async t=>{
 const {panel,tab,key,click,seen,edit}=fixture(t,withRule());await panel.ready;tab('triggers');
 edit('target','');assert.equal(key('test').parentNode.hidden,true);
 click('preview');await panel.settled();
 for(const k of ['test','target','onFail'])assert.equal(Object.hasOwn(seen.preview[0].triggers[0],k),false);
 edit('target','0');edit('onFail','标记');edit('mode','turn');edit('dice','');
 assert.equal(key('bonus').parentNode.hidden,true);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'侦查',mode:'turn',enabled:true,onPass:'前进'}]);
 edit('onPass','');click('save');await panel.settled();assert.equal(seen.save.length,1);
 assert.equal(seen.execute.length,0);
});

test('表单先拒绝无效骰子、目标和失效关联，临界值可以送交服务校验',async t=>{
 const {panel,tab,click,seen,edit}=fixture(t,withRule());await panel.ready;tab('triggers');
 for(const bad of ['101d6','d1','d1000001','d20+1000001','0d6','d6-1000001','d6+1.5','Math.random()']){
  edit('dice',bad);click('preview');await panel.settled();
 }
 edit('dice','100d1000000-1000000');
 for(const bad of ['0.1','9007199254740992','abc']){edit('target',bad);click('save');await panel.settled();}
 assert.equal(seen.preview.length+seen.save.length+seen.confirm.length,0);
 edit('target','-8');click('preview');await panel.settled();assert.equal(seen.preview.length,1);
 tab('commands');click('remove');click('save');await panel.settled();assert.equal(seen.save.length,0);
 tab('triggers');edit('onPass','');click('save');await panel.settled();assert.equal(seen.save.length,1);
 tab('macros');edit('subject','focus');click('save');await panel.settled();assert.equal(seen.save.length,1);
});

test('调整已启用的触发器次序也要确认，取消保留原先的顺序',async t=>{
 const rules=withRule();
 rules.triggers.push({name:'封存',mode:'turn',enabled:true,onPass:'标记'});
 const {panel,tab,click,button,seen}=fixture(t,rules);
 await panel.ready;tab('triggers');
 assert.equal(button('up').disabled,true);
 click('down');seen.approve=false;click('save');await panel.settled();
 assert.equal(seen.save.length,0);
 assert.match(seen.confirm[0],/断网后仍会保留.*封存.*侦查/s);
 seen.approve=true;click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers.map(t=>t.name),['封存','侦查']);
});

const conditions=[{id:'phase:rain',label:'雨季'},{id:'phase:night',label:'入夜'}];
test('标准条件组按登记 ID 绑定，与单值比较互斥，条件时机切换保留组而普通回合清空',async t=>{
 const {panel,tab,edit,key,click,seen,main}=fixture(t,withRule(),catalog,conditions);
 await panel.ready;tab('triggers');
 assert.equal(key('conditionSource').value,'macro');
 edit('conditionSource','group');
 assert.match(main.textContent,/只读取激活与过期条件.*抽签和冷却/);
 for(const k of ['macro','compare','value'])assert.equal(key(k),null);
 assert.equal(key('conditionRef').value,'');
 click('save');await panel.settled();assert.equal(seen.save.length,0);
 edit('conditionRef','phase:night');edit('mode','condition');edit('mode','leave');
 assert.equal(key('conditionRef').value,'phase:night');
 click('preview');await panel.settled();assert.equal(seen.confirm.length+seen.execute.length,0);
 const {macro,compare,value,...rest}=check;
 const expected={...rest,mode:'leave',conditionRef:'phase:night'};
 assert.deepEqual(seen.preview[0].triggers,[expected]);
 click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[expected]);
 assert.match(seen.confirm[0],/入夜/);assert.doesNotMatch(seen.confirm[0],/phase:night/);
 edit('conditionSource','macro');assert.equal(key('conditionRef'),null);
 edit('compare',compare);edit('value',value);edit('mode','enter');
 click('preview');await panel.settled();assert.deepEqual(seen.preview[1].triggers,[check]);
 edit('conditionSource','group');edit('conditionRef','phase:rain');edit('mode','turn');
 assert.equal(key('conditionSource'),null);
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[2].triggers,[{...rest,mode:'turn'}]);
});

test('不可读的旧条件组不显示原 ID、不默认替换，仍允许停用或显式改选',async t=>{
 const rule={name:'潮汐',enabled:true,mode:'enter',conditionRef:'hidden-condition',dice:'d6'};
 const config={triggers:[rule],macros:[],commands:[],templates:[]};
 const {panel,main,seen,tab,edit,click,key}=fixture(t,config,[],conditions);
 await panel.ready;tab('triggers');
 assert.equal(key('conditionSource').value,'group');assert.equal(key('conditionRef').value,'');
 assert.doesNotMatch(main.innerHTML,/hidden-condition/);
 assert.match(main.textContent,/原条件组已不可用/);
 edit('mode','leave');click('save');await panel.settled();
 assert.equal(seen.save.length+seen.confirm.length,0);
 edit('enabled',false);click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{...rule,enabled:false,mode:'leave'}]);assert.equal(seen.confirm.length,0);
 seen.conditions=[];click('reload');await panel.settled();assert.equal(key('conditionRef').disabled,true);
 seen.conditions=undefined;click('reload');await panel.settled();assert.equal(key('conditionRef').disabled,true);
 seen.conditions=conditions;click('reload');await panel.settled();assert.equal(key('conditionRef').value,'');
 edit('conditionRef','phase:rain');edit('enabled',true);click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{...rule,conditionRef:'phase:rain',mode:'leave'}]);
 assert.match(seen.confirm[0],/雨季/);assert.equal(seen.execute.length,0);
});

const scene='T_DYN_SCENE_SPACE';
function linkedTables(){
 const tables=structuredClone(catalog);
 const links=[{table:scene,field:'place_ref',label:'当前场景与时钟 · 当前地点'},
  {table:person,field:'home_ref',label:'人物 · 家乡'},
  {table:'ITEMS',field:'shop_ref',label:'物件 · 购入地点'}];
 tables.push({id:scene,label:'当前场景与时钟',fields:[{key:'hour',label:'时刻'}],
  records:[{id:'first',label:'序章'},{id:'second',label:'次章'}],formats:[]},
  {id:'PLACES',label:'地点',fields:[{key:'name',label:'名称'},{key:'height',label:'海拔'}],
   records:[{id:'dock',label:'码头'}],formats:[],links});
 // Even if the source table has its own links, a path stops after one hop.
 tables[0].links=[{table:'ITEMS',field:'owner_ref',label:'物件 · 持有人'}];
 return tables;
}
test('当前场景和它指向的地点都能取原值、做条件或修正，保存只保留来源坐标',async t=>{
 const {panel,tab,edit,key,click,seen}=fixture(t,undefined,linkedTables());
 await panel.ready;click('add');edit('name','时刻');edit('table',scene);
 assert.equal(key('subject').value,'scene');assert.equal(key('recordId'),null);
 edit('subject','record');edit('recordId','second');edit('subject','scene');
 click('add');edit('name','海拔');edit('table','PLACES');edit('field','height');edit('subject','linked');
 assert.equal(key('recordId'),null);assert.equal(key('viaSubject').value,'scene');
 assert.equal(key('viaLink').selectedOptions[0].textContent,'当前场景与时钟 · 当前地点');
 edit('viaSubject','record');edit('viaRecordId','second');edit('viaSubject','scene');
 assert.equal(key('viaRecordId'),null);
 tab('triggers');click('add');edit('mode','condition');
 edit('macro','海拔');edit('compare','gte');edit('value','0');edit('bonus','时刻');
 click('save');await panel.settled();
 assert.deepEqual(seen.config.macros,[
  {name:'时刻',table:scene,subject:'scene',field:'hour',mode:'value',separator:'、'},
  {name:'海拔',table:'PLACES',subject:'linked',via:{table:scene,field:'place_ref',subject:'scene'},
   field:'height',mode:'value',separator:'、'}
 ]);
 assert.equal(seen.config.triggers[0].macro,'海拔');assert.equal(seen.config.triggers[0].bonus,'时刻');
});

test('通过人物与物件单跳关联，不提供关注人物或再次关联，换取材对象与换表会清理来源',async t=>{
 const {panel,edit,key,click,seen}=fixture(t,undefined,linkedTables());
 await panel.ready;click('add');edit('table','PLACES');edit('subject','linked');edit('viaLink','1');
 assert.deepEqual([...key('viaSubject').options].map(o=>o.value),['player','interaction','record']);
 const current=async()=>{click('preview');await panel.settled();return seen.preview.at(-1).macros[0];};
 edit('viaSubject','record');edit('viaRecordId','friend');
 assert.deepEqual((await current()).via,{table:person,field:'home_ref',subject:'record',recordId:'friend'});
 edit('viaSubject','interaction');
 assert.deepEqual((await current()).via,{table:person,field:'home_ref',subject:'interaction'});
 edit('viaLink','2');
 assert.deepEqual((await current()).via,{table:'ITEMS',field:'shop_ref',subject:'record',recordId:'bag'});
 edit('subject','record');const direct=await current();
 assert.equal(direct.recordId,'dock');assert.equal(Object.hasOwn(direct,'via'),false);
 edit('subject','linked');edit('table',scene);
 const changed=await current();assert.equal(changed.subject,'scene');assert.equal(changed.field,'hour');
 for(const k of ['recordId','via'])assert.equal(Object.hasOwn(changed,k),false);
});

test('关联选择按表和字段恢复，排序变化不影响，失效时不默认替换或显示旧来源',async t=>{
 const tables=linkedTables(),links=tables.at(-1).links;
 const {panel,edit,key,click,seen,main}=fixture(t,undefined,tables);
 await panel.ready;click('add');edit('table','PLACES');edit('subject','linked');
 click('save');await panel.settled();links.reverse();click('reload');await panel.settled();
 assert.equal(key('viaLink').value,'2');
 links.pop();click('reload');await panel.settled();
 assert.match(main.textContent,/原关联已不可用/);
 assert.equal(key('viaLink').value,'');assert.equal(key('viaSubject'),null);
 assert.doesNotMatch(main.innerHTML,/place_ref|当前场景与时钟 · 当前地点/);
 click('preview');await panel.settled();assert.equal(seen.preview.length,0);
 edit('viaLink','1');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[0].via,{table:person,field:'home_ref',subject:'player'});
});

test('地点底档可以直接按当前场景取材，无需复制地点作为场景记录',async t=>{
 const tables=linkedTables();
 tables.at(-1).id='T_STATIC_PLACES';
 const {panel,edit,key,click,seen}=fixture(t,undefined,tables);
 await panel.ready;click('add');edit('table','T_STATIC_PLACES');edit('subject','scene');
 assert.equal(key('viaLink'),null);assert.equal(key('recordId'),null);
 click('save');await panel.settled();
 assert.equal(seen.config.macros[0].subject,'scene');
 assert.equal(seen.config.macros[0].table,'T_STATIC_PLACES');
});

const objectTypes={types:[{id:'ship',label:'船只'},{id:'stage',label:'演出场所'}],capabilities:['移动','演出']};
test('按类型和能力批量筛选，所有已选条件保留，空选拒绝，不可作单值条件或修正',async t=>{
 const {panel,main,click,edit,tab,seen,key,query}=fixture(t,undefined,catalog,undefined,objectTypes);
 await panel.ready;click('add');edit('name','戏船');edit('table','ITEMS');
 assert.equal(key('subject').value,'record');
 edit('subject','matching');
 assert.equal(query('details.rm-filters').open,true);assert.equal(key('recordId'),null);
 edit('separator',' / ');click('preview');click('save');await panel.settled();
 assert.equal(seen.preview.length+seen.save.length,0);assert.match(main.textContent,/至少选择一项类型或能力/);
 edit('requiredType','ship');edit('requiredType','stage');assert.equal(key('requiredType').disabled,true);
 edit('requiredCapability','移动');edit('requiredCapability','演出');
 assert.equal(key('requiredCapability').disabled,true);
 click('preview');await panel.settled();
 const expected={name:'戏船',table:'ITEMS',subject:'matching',mode:'value',field:'title',separator:' / ',
  requires:{types:['ship','stage'],capabilities:['移动','演出']}};
 assert.deepEqual(seen.preview[0].macros,[expected]);
 tab('triggers');click('add');edit('mode','condition');
 assert.equal(key('macro').disabled,true);
 assert.deepEqual([...key('bonus').options].map(o=>o.value),['']);
 click('remove');tab('macros');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros,[expected]);
 click('reload');await panel.settled();
 assert.equal(key('subject').value,'matching');assert.equal(key('separator').value,' / ');
 assert.equal(main.querySelectorAll('[data-macro-action=removeRequirement]').length,4);
 click('removeRequirement');assert.equal(key('requiredType').disabled,false);
 assert.ok([...key('requiredType').options].some(o=>o.value==='ship'));
 edit('table',person);assert.equal(key('subject').value,'player');
 click('save');await panel.settled();
 assert.equal(Object.hasOwn(seen.config.macros[0],'requires'),false);
});

test('取材要求作用于关联目标，主控、场景与指定记录可共用，最后一项移除后不留空字段',async t=>{
 const {panel,main,click,edit,tab,seen,key,query}=fixture(t,undefined,linkedTables(),undefined,objectTypes);
 await panel.ready;click('add');edit('name','场地');edit('table','PLACES');edit('subject','linked');
 assert.match(main.textContent,/关联指向的记录/);
 assert.ok(![...key('viaSubject').options].some(o=>o.value==='matching'));
 query('details.rm-filters').open=true;edit('requiredType','stage');edit('requiredCapability','演出');
 click('add');edit('name','主控');edit('requiredCapability','移动');
 click('add');edit('name','舞台');edit('table',scene);edit('requiredType','stage');
 click('add');edit('name','船只');edit('table','ITEMS');edit('requiredType','ship');click('removeRequirement');
 tab('triggers');click('add');edit('mode','condition');
 assert.deepEqual([...key('macro').options].map(o=>o.value),['场地','主控','舞台','船只']);
 click('remove');click('save');await panel.settled();
 const [linked,player,stage,item]=seen.config.macros;
 assert.deepEqual(linked.requires,{types:['stage'],capabilities:['演出']});
 assert.deepEqual(linked.via,{table:scene,subject:'scene',field:'place_ref'});
 assert.deepEqual(player.requires,{types:[],capabilities:['移动']});
 assert.deepEqual(stage.requires,{types:['stage'],capabilities:[]});
 assert.equal(Object.hasOwn(item,'requires'),false);
});

test('筛选项失效不泄露原 ID 或静默放宽范围，只在显式移除后保存剩余要求',async t=>{
 const requires={types:['stage','private_type'],capabilities:['private_skill']};
 const config={macros:[{...source,subject:'matching',requires}],templates:[],commands:[]};
 const {panel,main,edit,click,seen,key}=fixture(t,config,catalog,undefined,objectTypes);
 await panel.ready;
 assert.doesNotMatch(main.innerHTML,/private_type|private_skill/);
 assert.match(main.textContent,/筛选条件已不可用/);
 edit('name','舞台');click('preview');click('save');await panel.settled();
 assert.equal(seen.preview.length+seen.save.length,0);
 click('removeUnavailable');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[0].requires,{types:['stage'],capabilities:[]});
 seen.objectTypes=undefined;click('reload');await panel.settled();
 assert.doesNotMatch(main.innerHTML,/stage|演出场所/);
 assert.match(main.textContent,/设置 → 对象类型与能力/);
 click('removeUnavailable');click('save');await panel.settled();
 assert.equal(seen.save.length,1);
 edit('subject','player');click('save');await panel.settled();
 assert.equal(Object.hasOwn(seen.config.macros[0],'requires'),false);
 assert.deepEqual([...key('subject').options].map(o=>o.value),['player','focus','interaction','record']);
 assert.equal(key('requiredType'),null);
});

test('修改已启用判定引用的资料宏筛选要求仍会请求确认，取消操作保留原绑定',async t=>{
 const {panel,seen,edit,click}=fixture(t,withRule(),catalog,undefined,objectTypes);
 await panel.ready;edit('requiredType','stage');seen.approve=false;
 click('save');await panel.settled();
 assert.equal(seen.save.length,0);assert.equal(seen.confirm.length,1);
 assert.equal(Object.hasOwn(seen.config.macros[0],'requires'),false);
 seen.approve=true;click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[0].requires,{types:['stage'],capabilities:[]});
 assert.equal(seen.execute.length,0);
});

const predicate={name:'能演出',table:'T_STATIC_PLACES',subject:'scene',mode:'membership',separator:'、',
 requires:{types:['stage'],capabilities:['演出']}};
const placeTables=()=>{
 const tables=linkedTables();tables.at(-1).id=predicate.table;return tables;
};
const valuesOf=node=>[...node.options].map(o=>o.value);

test('单对象判断不需要字段或简表，跟随场景与关联，结果可以插入模板',async t=>{
 const {panel,edit,click,key,seen,query,tab,main}=fixture(t,undefined,placeTables(),undefined,objectTypes);
 await panel.ready;click('add');edit('name',predicate.name);edit('subject','focus');
 assert.equal(valuesOf(key('mode')).includes('membership'),false);
 edit('subject','matching');assert.equal(valuesOf(key('mode')).includes('membership'),false);
 edit('subject','player');edit('mode','expression');edit('mode','membership');
 assert.equal(key('field'),null);assert.equal(key('format'),null);
 assert.deepEqual(valuesOf(key('subject')),['player','interaction','record','linked']);
 assert.equal(query('details.rm-filters').open,true);
 click('preview');click('save');await panel.settled();
 assert.match(main.textContent,/至少选择一项类型或能力/);assert.equal(seen.save.length+seen.preview.length,0);
 edit('requiredType','ship');edit('table',predicate.table);edit('subject','scene');
 assert.equal(valuesOf(key('requiredType')).includes('ship'),true);
 assert.equal(key('field'),null);assert.equal(key('format'),null);
 assert.match(main.textContent,/无法确认时不输出，也不触发/);
 edit('requiredType','stage');edit('requiredCapability','演出');
 tab('templates');click('add');click('insert');assert.equal(key('template').value,'{{能演出}}');
 click('preview');await panel.settled();assert.deepEqual(seen.preview[0].macros,[predicate]);
 click('save');await panel.settled();click('reload');await panel.settled();tab('macros');
 assert.equal(key('mode').value,'membership');assert.equal(key('subject').value,'scene');
 edit('subject','linked');assert.equal(key('viaSubject').value,'scene');
 click('save');await panel.settled();
 assert.deepEqual(seen.config.macros,[{...predicate,subject:'linked',via:{table:scene,field:'place_ref',subject:'scene'}}]);
 edit('mode','value');assert.equal(key('field').value,'name');
 edit('mode','membership');edit('subject','record');
 click('save');await panel.settled();assert.deepEqual(seen.config.macros,[{...predicate,subject:'record',recordId:'dock'}]);
});

test('判断宏能作自动条件，选择「否」并重新启用需要确认，骰子修正只列原值宏',async t=>{
 const config={macros:[predicate,source],templates:[],commands:[command]};
 const {panel,edit,key,click,tab,seen}=fixture(t,config,placeTables(),conditions,objectTypes);
 await panel.ready;tab('triggers');click('add');edit('name','撤场');edit('mode','leave');
 assert.deepEqual(valuesOf(key('macro')),['能演出','阅历']);assert.deepEqual(valuesOf(key('bonus')),['','阅历']);
 assert.equal(key('compare'),null);assert.equal(key('value').tagName,'SELECT');
 assert.deepEqual(valuesOf(key('value')),['是','否']);assert.equal(key('value').value,'是');
 edit('value','否');edit('mode','enter');assert.equal(key('value').value,'否');
 edit('bonus','阅历');edit('onPass','前进');edit('enabled',true);
 const expected={name:'撤场',enabled:true,mode:'enter',dice:'d20',macro:'能演出',compare:'eq',value:'否',bonus:'阅历',onPass:'前进'};
 click('preview');await panel.settled();assert.deepEqual(seen.preview[0].triggers,[expected]);assert.equal(seen.confirm.length,0);
 seen.approve=false;click('save');assert.equal(seen.save.length,0);assert.match(seen.confirm[0],/「能演出」为「否」/);
 seen.approve=true;click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[expected]);
 click('reload');await panel.settled();assert.equal(key('value').value,'否');
 edit('enabled',false);click('save');await panel.settled();assert.equal(seen.confirm.length,2);
 edit('enabled',true);click('save');await panel.settled();assert.equal(seen.confirm.length,3);
 assert.deepEqual(seen.config.triggers,[expected]);assert.equal(seen.execute.length,0);
 edit('macro','阅历');assert.equal(key('value').tagName,'INPUT');assert.equal(key('value').value,'');
 edit('compare','lte');edit('value','9');edit('macro','能演出');
 assert.equal(key('value').value,'是');assert.equal(key('compare'),null);
 edit('conditionSource','group');assert.equal(key('value'),null);edit('conditionRef','phase:night');
 edit('conditionSource','macro');assert.equal(key('conditionRef'),null);assert.equal(key('value').value,'是');
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview.at(-1).triggers,[{...expected,value:'是'}]);
});

test('已启用的原值宏改为判断后，重新选择比较值并解除旧数值修正才能保存',async t=>{
 const {panel,edit,click,tab,main,seen,key}=fixture(t,withRule(),catalog,undefined,objectTypes);
 await panel.ready;edit('mode','membership');edit('requiredType','stage');
 click('save');assert.equal(seen.save.length,0);assert.match(main.textContent,/选择判断结果/);
 tab('triggers');assert.equal(key('value').value,'');edit('value','是');
 click('save');assert.equal(seen.save.length,0);assert.match(main.textContent,/数值修正只能选/);
 edit('bonus','');click('save');await panel.settled();assert.equal(seen.confirm.length,1);
 const {bonus,...rest}=check;
 assert.deepEqual(seen.config.triggers,[{...rest,compare:'eq',value:'是'}]);
 tab('macros');edit('mode','value');tab('triggers');
 assert.equal(key('value').value,'');assert.equal(key('compare').value,'eq');
 click('save');assert.equal(seen.save.length,1);
});

test('判断条件失效时不回显隐藏键，不把未知降为否，必须恢复或显式改选',async t=>{
 const hidden={...predicate,requires:{types:['private_type'],capabilities:['private_skill']}};
 const config={macros:[hidden],templates:[],commands:[]};
 const {panel,main,edit,key,click,seen}=fixture(t,config,placeTables(),undefined,objectTypes);
 await panel.ready;assert.doesNotMatch(main.innerHTML,/private_type|private_skill/);
 edit('name','新判断');click('save');assert.equal(seen.save.length,0);
 click('removeUnavailable');click('save');assert.equal(seen.save.length,0);
 assert.match(main.textContent,/至少选择一项类型或能力/);
 edit('requiredCapability','演出');click('save');await panel.settled();
 assert.equal(key('mode').value,'membership');
 assert.deepEqual(seen.config.macros,[{...predicate,name:'新判断',requires:{types:[],capabilities:['演出']}}]);
});

function branchControls({query,win}){
 const node=(path,selector)=>query('[data-condition-path="'+path+'"] '+selector);
 const field=(path,key)=>node(path,'[data-macro-key="'+key+'"]');
 const action=(path,key)=>node(path,'[data-macro-action="'+key+'"]');
 const pick=(path,key,value)=>{
  const control=field(path,key);
  control.value=value;
  control.dispatchEvent(new win.Event(control.tagName==='SELECT'?'change':'input',{bubbles:true}));
 };
 return {field,action,pick};
}

test('组合条件按括号区分整组例外与单项例外，混合标准组、判断与数值，预览和取消都不提交',async t=>{
 const ui=fixture(t,{macros:[predicate,source],templates:[],commands:[command]},placeTables(),conditions,objectTypes);
 const {panel,tab,click,edit,key,seen,query}=ui,{pick,field,action}=branchControls(ui);
 await panel.ready;tab('triggers');click('add');edit('mode','enter');edit('conditionSource','combined');
 assert.equal(field('0','combine').value,'all');assert.equal(field('0.0','macro').value,predicate.name);
 assert.equal(action('0.0','removeClause').disabled,true);
 action('0','addConditionGroup').click();assert.equal(field('0.1','combine').value,'any');
 pick('0.1.0','macro',source.name);pick('0.1.0','compare','gte');
 const value=field('0.1.0','value');value.focus();pick('0.1.0','value','20');
 assert.equal(field('0.1.0','value'),value);assert.equal(value.ownerDocument.activeElement,value);
 action('0.1','addClause').click();pick('0.1.1','clauseSource','group');click('preview');
 assert.equal(seen.preview.length,0);
 pick('0.1.1','conditionRef','phase:night');edit('mode','condition');edit('enabled',true);
 const original='（「能演出」为「是」 且 （「阅历」大于等于「20」 或 入夜））';
 assert.equal(query('.rm-rule').textContent,original);
 const a={macro:predicate.name,compare:'eq',value:'是'},b={macro:source.name,compare:'gte',value:'20'},c={conditionRef:'phase:night'};
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[{name:'触发器1',mode:'condition',enabled:true,dice:'d20',when:{all:[a,{any:[b,c]}]}}]);
 assert.equal(seen.confirm.length+seen.save.length+seen.execute.length,0);
 seen.approve=false;click('save');assert.equal(seen.save.length,0);
 assert.ok(seen.confirm[0].includes(original));assert.doesNotMatch(seen.confirm[0],/phase:night/);
 pick('0','combine','any');pick('0.1','combine','all');pick('0.0','value','否');
 assert.equal(query('.rm-rule').textContent,'（「能演出」为「否」 或 （「阅历」大于等于「20」 且 入夜））');
 seen.approve=true;click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0].when,{any:[{...a,value:'否'},{all:[b,c]}]});
 click('reload');await panel.settled();
 assert.equal(key('conditionSource').value,'combined');assert.equal(field('0.1.1','conditionRef').value,'phase:night');
 action('0.1','removeClause').click();assert.equal(field('0.1','combine'),null);
 assert.equal(action('0.0','removeClause').disabled,true);
 edit('conditionSource','group');edit('conditionRef','phase:rain');click('preview');await panel.settled();
 assert.equal('when' in seen.preview.at(-1).triggers[0],false);
 edit('conditionSource','combined');assert.equal(field('0.0','conditionRef').value,'phase:rain');
 edit('mode','turn');click('preview');await panel.settled();
 assert.deepEqual(seen.preview.at(-1).triggers,[{name:'触发器1',mode:'turn',enabled:true,dice:'d20'}]);
});

test('不可读的组合子项不泄露标识，不默换其他组，仍可停用或显式重选',async t=>{
 const rule={name:'夜航',mode:'enter',enabled:true,dice:'d20',
  when:{any:[{conditionRef:'phase:rain'},{all:[{conditionRef:'hidden-secret'}]}]}};
 const ui=fixture(t,{macros:[],commands:[],templates:[],triggers:[rule]},[],conditions);
 const {seen,tab,panel,main,edit,click}=ui,{field,pick}=branchControls(ui);
 await panel.ready;tab('triggers');
 assert.doesNotMatch(main.innerHTML,/hidden-secret/);
 assert.equal(field('0.1.0','conditionRef').value,'');
 edit('mode','leave');click('save');await panel.settled();
 assert.equal(seen.save.length+seen.confirm.length,0);
 edit('enabled',false);click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0],{...rule,enabled:false,mode:'leave'});
 assert.equal(seen.confirm.length,0);
 edit('enabled',true);pick('0.1.0','conditionRef','phase:night');click('save');await panel.settled();
 assert.match(seen.confirm[0],/雨季.*或.*入夜/);assert.doesNotMatch(seen.confirm[0],/hidden-secret|phase:/);
});

test('嵌套引用随资料宏改名，修改筛选或切换判断宏会再次核验已启用的完整条件',async t=>{
 const leaf={macro:source.name,compare:'gte',value:'3'};
 const rule={name:'演出',mode:'condition',enabled:true,dice:'d20',when:{all:[{any:[leaf,{...leaf,value:'4'}]}]}};
 const ui=fixture(t,{macros:[source],templates:[],commands:[],triggers:[rule]},catalog,conditions,objectTypes);
 const {seen,panel,tab,edit,click,main}=ui,{pick,field}=branchControls(ui);
 await panel.ready;edit('requiredType','stage');seen.approve=false;click('save');
 assert.equal(seen.save.length,0);assert.equal(seen.confirm.length,1);
 edit('name','年龄');tab('triggers');
 for(const p of ['0.0.0','0.0.1'])assert.equal(field(p,'macro').value,'年龄');
 tab('macros');edit('mode','membership');click('save');
 assert.match(main.textContent,/选择判断结果/);assert.equal(seen.save.length,0);
 tab('triggers');
 for(const p of ['0.0.0','0.0.1'])assert.equal(field(p,'value').value,'');
 pick('0.0.0','value','否');click('save');assert.equal(seen.confirm.length,1);
 pick('0.0.1','value','是');seen.approve=true;click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0].when.all[0].any,['否','是'].map(value=>({macro:'年龄',compare:'eq',value})));
 assert.equal(seen.confirm.length,2);assert.equal(seen.execute.length,0);
});

test('组合树限制整组节点总数和子组深度，移除条件后恢复可用空间',async t=>{
 const leaf=()=>({macro:source.name,compare:'gte',value:'0'});
 const when={all:[{any:[{all:[{any:[leaf()]}]}]},...Array.from({length:26},leaf)]};
 const ui=fixture(t,{macros:[source],templates:[],commands:[],triggers:[{name:'验收',mode:'condition',enabled:false,dice:'d20',when}]});
 const {panel,tab,click,seen}=ui,{action}=branchControls(ui);
 await panel.ready;tab('triggers');
 assert.equal(action('0.0.0.0','addConditionGroup').disabled,true);
 assert.equal(action('0','addConditionGroup').disabled,true);
 action('0.0','addClause').click();
 assert.equal(action('0','addClause').disabled,true);
 assert.equal(action('0.0.0.0','addClause').disabled,true);
 action('0.1','removeClause').click();action('0.0.1','removeClause').click();
 assert.equal(action('0.0.0.0','addConditionGroup').disabled,true);
 assert.equal(action('0','addConditionGroup').disabled,false);
 action('0','addConditionGroup').click();click('save');assert.equal(seen.save.length,0);
 action('0.26','removeClause').click();click('save');await panel.settled();
 assert.equal(seen.save.length,1);
 assert.equal(seen.config.triggers[0].when.all.length,26);
});

test('试判只读当前条件与资料宏草稿，动作未配完时仍可用，不触发任何写入',async t=>{
 const ui=fixture(t,{macros:[source],templates:[],commands:[]});
 const {tab,panel,edit,click,query,button,session,seen,main}=ui,{pick}=branchControls(ui);
 const result=()=>query('.rm-condition-result')?.textContent;
 await panel.ready;edit('name','当前阅历');tab('triggers');click('add');edit('mode','leave');
 edit('dice','');edit('conditionSource','combined');
 assert.ok(!button('testCondition'));
 const calls=[];
 let answer=true;
 session.testCondition=async(row,macros)=>{
  calls.push({row,macros});
  if(answer instanceof Error)throw answer;
  return answer;
 };
 tab('triggers');pick('0.0','value','32');click('testCondition');await panel.settled();
 assert.equal(result(),'满足');
 assert.deepEqual(calls[0].row.when,{all:[{macro:'当前阅历',compare:'eq',value:'32'}]});
 assert.deepEqual(calls[0].macros,[{...source,name:'当前阅历'}]);
 assert.equal(calls[0].row.enabled,false);
 pick('0.0','value','31');assert.equal(result(),'');
 assert.equal(calls[0].row.when.all[0].value,'32');
 answer=false;click('testCondition');await panel.settled();assert.equal(result(),'不满足');
 tab('templates');tab('triggers');assert.equal(result(),'');
 answer=null;click('testCondition');await panel.settled();assert.equal(result(),'暂时无法确认');
 answer=new Error('hidden-secret');click('testCondition');await panel.settled();
 assert.doesNotMatch(main.innerHTML,/hidden-secret/);assert.equal(result(),'暂时无法确认');
 edit('mode','turn');assert.ok(!button('testCondition'));assert.equal(result(),undefined);
 assert.equal(seen.save.length+seen.execute.length+seen.preview.length+seen.confirm.length,0);
});

test('试判期间切换故事或关闭工作区，不展示迟到的结果',async t=>{
 for(const dispose of [false,true]){
  const rule={name:'试验',mode:'condition',enabled:false,dice:'d6',when:{all:[{conditionRef:'phase:rain'}]}};
  const {tab,panel,click,session,seen,query}=fixture(t,{macros:[],templates:[],commands:[],triggers:[rule]},[],conditions);
  let resolve;
  session.testCondition=()=>new Promise(done=>{resolve=done;});
  await panel.ready;tab('triggers');click('testCondition');
  const previous=query('.rm-condition-result');
  if(dispose)panel.dispose();else seen.live=false;
  resolve(true);await panel.settled();
  assert.ok(!query('.rm-condition-result'));assert.equal(previous.textContent,'');
  assert.equal(seen.save.length+seen.execute.length,0);
 }
});

test('一键转为共享条件，按标识供两条触发器和一个模板共用，改名不改绑定',async t=>{
 const when={all:[{macro:'阅历',compare:'gte',value:'20'},{conditionRef:'phase:night'}]};
 const original={name:'开幕',enabled:true,mode:'enter',dice:'d6',when};
 const ui=fixture(t,{macros:[source],templates:[],commands:[],triggers:[original]},catalog,conditions);
 const {panel,tab,edit,key,button,click,query,seen,main}=ui,{pick}=branchControls(ui);
 await panel.ready;tab('triggers');click('shareCondition');
 assert.equal(query('[data-macro-tab=rules]').getAttribute('aria-pressed'),'true');
 assert.equal(button('remove').disabled,true);
 assert.equal(key('mode'),null);assert.equal(key('enabled'),null);assert.equal(key('dice'),null);
 assert.match(query('.rm-rule').textContent,/阅历.*20.*且.*入夜/);
 edit('name','允许演出');click('viewUse');
 assert.equal(key('conditionSource').value,'shared');
 const id=key('ruleRef').value;
 assert.match(id,/^[a-f0-9-]{36}$/);
 click('add');edit('name','撤景');edit('mode','leave');edit('conditionSource','shared');
 assert.equal(key('ruleRef').value,'');click('save');
 assert.match(main.textContent,/撤景.*选择可用的共享条件/);assert.equal(seen.save.length,0);
 edit('ruleRef',id);edit('enabled',true);
 tab('templates');click('add');edit('name','节目单');edit('template','开演 {{阅历}}');edit('ruleRef',id);
 edit('enabled',true);click('editRule');
 assert.match(main.textContent,/已被 3 项引用/);assert.equal(button('remove').disabled,true);
 assert.equal(main.querySelectorAll('[data-macro-action=viewUse]').length,3);
 click('preview');await panel.settled();
 const expected={macros:[source],commands:[],templates:[{name:'节目单',template:'开演 {{阅历}}',ruleRef:id,enabled:true}],
  triggers:[{name:'开幕',enabled:true,mode:'enter',dice:'d6',ruleRef:id},
   {name:'撤景',enabled:true,mode:'leave',dice:'d20',ruleRef:id}],rules:[{id,name:'允许演出',when}]};
 assert.deepEqual(seen.preview,[expected]);assert.deepEqual(seen.config.triggers,[original]);
 click('save');await panel.settled();assert.deepEqual(seen.config,expected);
 assert.equal(seen.confirm.length,1);assert.equal(seen.confirm[0].includes(id),false);
 assert.match(seen.confirm[0],/开幕.*允许演出.*阅历.*入夜.*撤景.*允许演出.*阅历.*入夜/s);
 edit('name','可以登台');click('save');await panel.settled();
 assert.equal(seen.confirm.length,1);assert.deepEqual(seen.config.rules,[{id,name:'可以登台',when}]);
 for(const kind of ['triggers','templates']){
  tab(kind);assert.equal(key('ruleRef').value,id);assert.equal(key('ruleRef').selectedOptions[0].textContent,'可以登台');
 }
 click('editRule');pick('0.0','value','25');seen.approve=false;click('save');
 assert.equal(seen.save.length,2);assert.match(seen.confirm.at(-1),/开幕.*可以登台.*25.*撤景.*可以登台.*25/s);
 assert.equal(seen.config.rules[0].when.all[0].value,'20');
 seen.approve=true;click('save');await panel.settled();
 assert.equal(seen.config.rules[0].when.all[0].value,'25');
 assert.deepEqual(seen.config.triggers,expected.triggers);
 assert.deepEqual(seen.config.templates,expected.templates);
 click('reload');await panel.settled();tab('triggers');
 for(const i of ['0','1']){edit('picker',i);assert.match(query('.rm-rule').textContent,/25/);}
});

test('共享条件新建与解除引用均为显式操作，停用项目仍保护其引用，空列表恢复原配置',async t=>{
 const empty={macros:[source],templates:[],commands:[]};
 const ui=fixture(t,empty),{tab,edit,seen,panel,click,key,button,query}=ui,{pick}=branchControls(ui);
 await panel.ready;tab('rules');click('add');pick('0.0','value','1');edit('name','入场');
 click('add');pick('0.0','value','2');edit('name','入场');click('save');
 assert.match(query('[role=status]').textContent,/共享条件名称重复/);
 edit('name','出场');tab('triggers');click('add');edit('mode','condition');edit('conditionSource','shared');
 const second=key('ruleRef').options[2].value;
 edit('ruleRef',second);
 tab('templates');click('add');edit('template','场次 {{阅历}}');edit('ruleRef',second);click('editRule');
 assert.equal(key('name').value,'出场');assert.equal(button('remove').disabled,true);
 assert.match(query('details').textContent,/已被 2 项引用/);
 tab('triggers');edit('mode','turn');assert.equal(key('ruleRef'),null);
 tab('rules');assert.equal(button('remove').disabled,true);assert.match(query('details').textContent,/已被 1 项引用/);
 tab('templates');edit('ruleRef','');assert.equal(button('editRule'),null);
 tab('rules');assert.equal(button('remove').disabled,false);click('remove');
 assert.equal(key('name').value,'入场');click('remove');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].templates,[{name:'模板1',enabled:false,template:'场次 {{阅历}}'}]);
 assert.deepEqual(seen.preview[0].triggers,[{name:'触发器1',enabled:false,mode:'turn',dice:'d20'}]);
 assert.ok(!Object.hasOwn(seen.preview[0],'rules'));
 tab('templates');click('remove');tab('triggers');click('remove');click('save');await panel.settled();
 assert.deepEqual(seen.config,empty);
});

test('引用的共享条件在宏改名时联动，修改绑定或转为判断宏会重新确认',async t=>{
 const rules=[{id:'live',name:'入场规则',when:{all:[{any:[{macro:'阅历',compare:'gte',value:'1'}]}]}}];
 const triggers=[{name:'进场',enabled:true,ruleRef:'live',mode:'enter',dice:'d6'}];
 const ui=fixture(t,{macros:[source],templates:[],commands:[],rules,triggers},catalog,conditions,objectTypes);
 const {panel,tab,edit,seen,click,query}=ui,{pick,field}=branchControls(ui);
 await panel.ready;edit('requiredType','stage');click('save');await panel.settled();
 assert.equal(seen.confirm.length,1);assert.match(seen.confirm[0],/入场规则.*阅历/);
 edit('name','演员');edit('mode','membership');click('save');
 assert.match(query('[role=status]').textContent,/选择判断结果/);
 tab('rules');assert.equal(field('0.0.0','macro').value,'演员');assert.equal(field('0.0.0','value').value,'');
 pick('0.0.0','value','否');click('save');await panel.settled();
 assert.equal(seen.confirm.length,2);assert.match(seen.confirm[1],/入场规则.*演员.*否/);
 assert.deepEqual(seen.config.rules[0].when,{all:[{any:[{macro:'演员',compare:'eq',value:'否'}]}]});
});

test('共享条件引用的标准组撤权时不回显，不自动替换，关闭全部引用后可以保存并重选',async t=>{
 const rules=[{id:'dusk',name:'夜间',when:{all:[{conditionRef:'revoked-group'}]}}];
 const templates=[{name:'预告',template:'入场 {{阅历}}',enabled:true,ruleRef:'dusk'}];
 const triggers=[{name:'鸣钟',enabled:true,mode:'condition',ruleRef:'dusk',dice:'d6'}];
 const ui=fixture(t,{macros:[source],templates,commands:[],rules,triggers},catalog,conditions);
 const {tab,panel,main,seen,edit,click,query}=ui,{pick,field}=branchControls(ui);
 await panel.ready;tab('triggers');edit('enabled',false);
 assert.doesNotMatch(main.innerHTML,/revoked-group/);click('save');
 assert.match(query('[role=status]').textContent,/夜间.*停用全部引用/);
 tab('templates');assert.doesNotMatch(main.innerHTML,/revoked-group/);edit('enabled',false);click('save');await panel.settled();
 assert.equal(seen.save.length,1);assert.deepEqual(seen.config.rules,rules);
 click('editRule');assert.equal(field('0.0','conditionRef').value,'');assert.doesNotMatch(main.innerHTML,/revoked-group/);
 pick('0.0','conditionRef','phase:night');tab('triggers');edit('enabled',true);click('save');await panel.settled();
 assert.equal(seen.save.length,2);assert.match(seen.confirm[0],/夜间.*入夜/);
 assert.doesNotMatch(seen.confirm[0],/phase:|revoked-group/);
});

test('共享条件在定义和引用处均试判同一份最新草稿，异步切档后清除',async t=>{
 const rules=[{id:'check',name:'允许演出',when:{all:[{macro:'阅历',compare:'gte',value:'1'}]}}];
 const templates=[{name:'预告',template:'入场 {{阅历}}',enabled:true,ruleRef:'check'}];
 const triggers=[{name:'开幕',enabled:true,mode:'enter',ruleRef:'check',dice:'d6'}];
 const ui=fixture(t,{macros:[source],templates,commands:[],rules,triggers});
 const {tab,panel,seen,session,click,query}=ui,{pick}=branchControls(ui);
 const calls=[];
 session.testCondition=async({when},macros)=>{calls.push([when,macros]);return false;};
 await panel.ready;tab('rules');pick('0.0','value','2');
 for(const kind of ['rules','templates','triggers']){
  tab(kind);click('testCondition');await panel.settled();
  assert.equal(query('.rm-condition-result').textContent,'不满足');
 }
 const expected=[{all:[{macro:'阅历',compare:'gte',value:'2'}]},[source]];
 assert.deepEqual(calls,[expected,expected,expected]);
 const pending=Promise.withResolvers();session.testCondition=()=>pending.promise;
 click('testCondition');seen.live=false;pending.resolve(true);await panel.settled();
 assert.equal(query('.rm-rule'),null);assert.equal(query('.rm-condition-result'),null);
 assert.equal(seen.execute.length+seen.save.length+seen.preview.length+seen.confirm.length,0);
});

test('旧配置浏览共享页不补写，缺失引用不回显标识或自动绑定同名规则',async t=>{
 const original={macros:[source],templates:[],commands:[]};
 const {panel,tab,seen,click,key,edit,main,button}=fixture(t,original);
 await panel.ready;tab('rules');assert.equal(button('save').disabled,true);
 click('preview');await panel.settled();assert.deepEqual(seen.preview,[original]);
 seen.config={...original,rules:[{id:'active',name:'开场',when:{all:[{macro:'阅历',compare:'gte',value:'1'}]}}],
  templates:[{name:'预告',template:'入场 {{阅历}}',enabled:false,ruleRef:'removed-secret'}],
  triggers:[{name:'开场',mode:'enter',enabled:true,dice:'d6',ruleRef:'removed-secret'}]};
 click('reload');await panel.settled();
 for(const kind of ['templates','triggers']){
  tab(kind);assert.doesNotMatch(main.innerHTML,/removed-secret/);
  assert.equal(key('ruleRef').selectedOptions[0].disabled,true);
  assert.match(main.textContent,/原共享条件已不可用/);
  edit('ruleRef','active');
 }
 click('save');await panel.settled();
 assert.equal(seen.save.length,1);assert.match(seen.confirm.at(-1),/开场.*共享条件.*开场.*阅历/);
 assert.doesNotMatch(JSON.stringify(seen.save),/removed-secret/);
});

const criterion=(id,name,...items)=>({id,name,when:{all:items}});
const uses=ruleRef=>({ruleRef});
const threshold={macro:'阅历',compare:'gte',value:'20'};
const requireGate=(name,ruleRef,enabled=true)=>({name,mode:'enter',dice:'d6',enabled,ruleRef});

test('共享子项保留稳定标识，选择器排除自己与全部上游，引用详情允许双向跳转',async t=>{
 const rules=[criterion('s','场地',threshold),criterion('a','演员',threshold),
  criterion('p','允许开演',uses('s')),criterion('q','夜场',uses('p'))];
 const triggers=[requireGate('开幕','q'),requireGate('停用项','q',false)];
 const templates=[{name:'节目单',enabled:true,ruleRef:'q',template:'{{阅历}}'}];
 const ui=fixture(t,{macros:[source],templates,commands:[],rules,triggers});
 const {panel,tab,edit,key,button,click,query,seen,main}=ui,{field,action,pick}=branchControls(ui);
 await panel.ready;tab('rules');
 assert.equal(button('remove').disabled,true);
 const refs=[...main.querySelectorAll('[data-macro-action=viewUse]')];
 assert.equal(refs.length,5);
 assert.ok(refs.some(r=>r.textContent.includes('停用项（间接）（已停用）')));
 refs.find(r=>r.textContent.includes('夜场')).click();
 assert.equal(key('name').value,'夜场');
 action('0.0','editRule').click();action('0.0','editRule').click();
 assert.equal(key('name').value,'场地');
 action('0','addConditionGroup').click();pick('0.1.0','clauseSource','shared');
 const ids=()=>[...field('0.1.0','ruleRef').options].map(o=>o.value);
 assert.deepEqual(ids(),['','a']);
 click('save');assert.equal(seen.confirm.length+seen.save.length,0);
 assert.match(query('[role=status]').textContent,/共享条件/);
 pick('0.1.0','ruleRef','a');click('save');await panel.settled();
 assert.deepEqual(seen.config.rules[0].when.all[1],{any:[uses('a')]});
 assert.match(seen.confirm[0],/开幕/);assert.doesNotMatch(seen.confirm[0],/停用项/);
 tab('triggers');edit('conditionSource','combined');
 assert.equal(field('0.0','clauseSource').value,'shared');
 assert.equal(field('0.0','ruleRef').value,'q');
 assert.match(query('.rm-rule').textContent,/夜场/);
 assert.match(query('.rm-dependencies').textContent,/演员.*场地.*允许开演.*夜场/);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0].when,{all:[uses('q')]});
 assert.equal('ruleRef' in seen.config.triggers[0],false);
});

test('菱形共享条件在摘要和启用确认中各展开一次，深层改名不改绑定，门槛变化列出所有受影响触发器',async t=>{
 const rules=[criterion('base','原料',threshold),criterion('a','搭台',uses('base')),
  criterion('b','化妆',uses('base')),criterion('show','节目就绪',uses('a'),uses('b'))];
 const triggers=[requireGate('开演','show'),{name:'报幕',enabled:true,mode:'enter',dice:'d20',
  when:{all:[uses('a'),{any:[uses('b'),uses('base')]}]}}];
 const ui=fixture(t,{macros:[source],rules,commands:[],templates:[],triggers});
 const {panel,tab,edit,key,click,query,seen,main,session}=ui,{pick}=branchControls(ui);
 const trials=[];
 session.testCondition=async(...args)=>{trials.push(args);return true;};
 await panel.ready;tab('rules');assert.equal(main.querySelectorAll('[data-macro-action=viewUse]').length,5);
 edit('name','材料');click('save');await panel.settled();assert.equal(seen.confirm.length,0);
 pick('0.0','value','21');tab('triggers');
 assert.match(query('.rm-rule').textContent,/搭台.*且.*化妆/);
 const details=query('.rm-dependencies');
 assert.equal(details.querySelectorAll('.rm-definition').length,3);
 assert.match(details.textContent,/3 \/ 16 层.*9 \/ 512 个节点/);
 assert.equal(details.textContent.split('21').length-1,1);
 click('testCondition');await panel.settled();
 assert.deepEqual(trials[0][0],{id:'show',when:rules[3].when});
 assert.equal(trials[0][2][0].when.all[0].value,'21');
 assert.equal(seen.config.rules[0].when.all[0].value,'20');
 seen.approve=false;click('save');
 assert.equal(seen.save.length,1);assert.match(seen.confirm[0],/开演.*报幕.*材料.*21/s);
 assert.equal(seen.confirm[0].split('21').length-1,1);
 seen.approve=true;click('save');await panel.settled();
 tab('macros');edit('subject','record');edit('recordId','friend');click('save');await panel.settled();
 assert.match(seen.confirm.at(-1),/开演.*报幕.*材料.*21/s);
 assert.equal(seen.confirm.length,3);assert.equal(key('recordId').value,'friend');
});

test('间接引用标准条件撤权后需停用所有消费者，停用的间接引用仍受保护',async t=>{
 const rules=[criterion('d','天色',{conditionRef:'hidden-canary'}),criterion('a','开场',uses('d'))];
 const templates=[{name:'预告',enabled:true,ruleRef:'a',template:'{{阅历}}'}];
 const trigger={name:'鸣钟',enabled:true,mode:'enter',dice:'d6',when:{any:[uses('a')]}};
 const ui=fixture(t,{macros:[source],rules,templates,commands:[],triggers:[trigger]},catalog,conditions);
 const {panel,tab,edit,click,button,main,seen,query}=ui;
 await panel.ready;tab('triggers');assert.doesNotMatch(main.innerHTML,/hidden-canary/);
 edit('enabled',false);click('save');assert.equal(seen.save.length,0);
 assert.match(query('[role=status]').textContent,/天色.*停用全部引用/);
 tab('templates');assert.doesNotMatch(main.innerHTML,/hidden-canary/);
 edit('enabled',false);click('save');await panel.settled();
 assert.deepEqual(seen.config.rules,rules);assert.equal(seen.confirm.length,0);
 tab('rules');assert.equal(button('remove').disabled,true);
 assert.equal(main.querySelectorAll('[data-macro-action=viewUse]').length,3);
});

test('损坏的子项引用不暴露标识，不自动恢复同名绑定，编辑器拒绝间接循环和超深依赖',async t=>{
 const leaf=criterion('a','场地',threshold);
 const ui=fixture(t,{macros:[source],templates:[],commands:[],triggers:[requireGate('开幕','a')],
  rules:[criterion('a','场地',uses('lost-canary')),criterion('b','演员',threshold)]});
 const {panel,tab,click,edit,seen,query,main}=ui,{pick,field}=branchControls(ui);
 await panel.ready;tab('rules');assert.doesNotMatch(main.innerHTML,/lost-canary/);
 assert.equal(field('0.0','ruleRef').value,'');
 pick('0.0','ruleRef','b');click('save');await panel.settled();assert.equal(seen.save.length,1);
 assert.doesNotMatch(seen.confirm[0],/lost-canary/);
 for(const [rules,error] of [
  [[criterion('a','场地',uses('b')),criterion('b','演员',uses('a'))],/循环/],
  [[leaf,...Array.from({length:16},(_,i)=>criterion('r'+i,'人物'+i,uses(i?'r'+(i-1):'a')))],/16.*512/]
 ]){
  seen.config={...seen.config,rules};click('reload');await panel.settled();
  edit('name','改名');click('preview');
  assert.match(query('[role=status]').textContent,error);
  assert.equal(seen.preview.length,0);
 }
});

const stateRule={name:'演出',enabled:true,mode:'state',ruleRef:'ready',untilRef:'ended',
 activate:'开灯',deactivate:'熄灯',onEnter:'扣料',onLeave:'撤景'};
function stateFixture(t,triggers=[],{tables=catalog,extraMacros=[],extras=[]}={}){
 const rules=[criterion('ready','允许开演',threshold),criterion('ended','散场',uses('late')),
  criterion('late','已过午夜',{...threshold,compare:'lt',value:'1'})];
 const commands=[{...command,op:'set',name:'开灯',value:'1'},{...command,op:'set',name:'熄灯',value:'0'},
  {...command,field:'stock',name:'扣料',value:'-1'},{...toggle,name:'撤景'},command,
  {...command,name:'补货',op:'set',field:'stock',value:'3'}];
 const ui=fixture(t,{rules,commands:[...commands,...extras],triggers,macros:[source,...extraMacros],templates:[]},tables);
 const original=ui.session.commandOptions;
 ui.session.commandOptions=(...args)=>[...original(...args),{key:'stock',label:'材料',type:'INTEGER',ops:['set','add']}];
 return ui;
}

test('持续状态只配同一字段的两个设值，分别试判开始和结束，确认前不写入',async t=>{
 const {panel,tab,key,edit,click,main,seen,session}=stateFixture(t);
 const calls=[];
 session.testCondition=async({id})=>{calls.push(id);return id==='ready';};
 const options=k=>[...key(k).options].map(o=>o.value).filter(Boolean);
 await panel.ready;tab('triggers');click('add');edit('mode','state');edit('name','演出');
 assert.equal(key('enabled').checked,false);assert.equal(key('dice'),null);
 assert.match(main.textContent,/结束优先.*保持原状态/);
 edit('ruleRef','ready');
 assert.deepEqual(options('untilRef'),['ended','late']);
 edit('untilRef','ended');
 assert.deepEqual(options('activate'),['开灯','熄灯','补货']);
 assert.equal(key('deactivate').disabled,true);
 const results=()=>[...main.querySelectorAll('.rm-condition-result')].map(e=>e.textContent);
 const trials=[...main.querySelectorAll('[data-macro-action=testCondition]')];
 assert.equal(trials.length,2);
 for(const button of trials){button.click();await panel.settled();}
 assert.deepEqual(calls,['ready','ended']);assert.deepEqual(results(),['满足','不满足']);
 session.testCondition=async()=>{throw Error('private-canary');};
 trials[0].click();await panel.settled();
 assert.deepEqual(results(),['暂时无法确认','不满足']);assert.doesNotMatch(main.innerHTML,/private-canary/);
 edit('activate','开灯');assert.deepEqual(results(),['','']);
 assert.deepEqual(options('deactivate'),['熄灯']);assert.deepEqual(options('onEnter'),['扣料','撤景','补货']);
 edit('deactivate','熄灯');edit('onEnter','扣料');edit('onLeave','撤景');edit('enabled',true);
 click('preview');await panel.settled();assert.deepEqual(seen.preview[0].triggers,[stateRule]);
 seen.approve=false;click('save');
 assert.equal(seen.save.length+seen.execute.length,0);
 assert.match(seen.confirm[0],/持续状态.*开始条件.*允许开演.*开灯.*进度.*设为 1.*扣料.*材料.*-1.*结束条件.*散场.*熄灯.*设为 0.*撤景.*已过午夜/s);
 seen.approve=true;click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[stateRule]);assert.equal(seen.execute.length,0);
 click('reload');await panel.settled();
 for(const k of ['ruleRef','untilRef','activate','deactivate','onEnter','onLeave'])assert.equal(key(k).value,stateRule[k]);
});

test('结束条件、嵌套依据、附加指令均保护删除并参与变更确认，改名不丢引用',async t=>{
 const ui=stateFixture(t,[stateRule]);
 const {panel,tab,edit,click,button,key,main,seen}=ui,{pick}=branchControls(ui);
 await panel.ready;tab('rules');edit('picker','1');
 assert.equal(button('remove').disabled,true);click('viewUse');assert.equal(key('name').value,'演出');
 main.querySelectorAll('[data-macro-action=editRule]')[1].click();
 assert.equal(key('name').value,'散场');edit('picker','2');
 assert.match(main.textContent,/演出（间接）/);pick('0.0','value','12');click('save');await panel.settled();
 assert.match(seen.confirm[0],/散场.*已过午夜.*12/s);
 tab('commands');
 const next={...stateRule};
 for(const [i,k] of ['activate','deactivate','onEnter','onLeave'].entries()){
  edit('picker',String(i));assert.equal(button('remove').disabled,true);
  next[k]=stateRule[k]+'改';edit('name',next[k]);
 }
 click('viewUse');assert.equal(key('name').value,'演出');
 click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[next]);
 tab('commands');edit('picker','2');edit('value','-2');click('save');await panel.settled();
 assert.equal(seen.confirm.length,3);assert.match(seen.confirm[2],/扣料改.*-2/);
 tab('triggers');edit('enabled',false);tab('commands');
 assert.equal(button('remove').disabled,true);assert.match(main.textContent,/演出（已停用）/);
 tab('triggers');edit('onEnter','');tab('commands');assert.equal(button('remove').disabled,false);
});

test('持续状态与普通触发器切换时清理动作，禁止同字段争写，冲突后可继续改',async t=>{
 const {panel,tab,edit,key,click,query,seen}=stateFixture(t,[check]);
 await panel.ready;tab('triggers');edit('mode','state');
 for(const k of ['onPass','onFail','dice','macro','bonus','target','test'])assert.equal(key(k),null);
 edit('ruleRef','ready');edit('untilRef','ended');edit('activate','开灯');edit('deactivate','熄灯');
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview.at(-1).triggers,[{name:check.name,enabled:true,mode:'state',
  ruleRef:'ready',untilRef:'ended',activate:'开灯',deactivate:'熄灯'}]);
 edit('ruleRef','ended');assert.equal(key('untilRef').value,'');click('save');
 assert.match(query('[role=status]').textContent,/结束条件/);
 edit('ruleRef','ready');edit('untilRef','ended');edit('activate','补货');
 assert.equal(key('deactivate').disabled,true);click('save');assert.match(query('[role=status]').textContent,/同一字段/);
 edit('activate','开灯');edit('deactivate','熄灯');
 click('add');edit('onPass','前进');edit('enabled',true);click('save');
 assert.match(query('[role=status]').textContent,/状态字段/);
 assert.equal(seen.save.length+seen.confirm.length,0);
 edit('enabled',false);
 seen.saveError={code:'MACRO_STATE_CONFLICT'};click('save');await panel.settled();
 assert.match(query('[role=status]').textContent,/状态字段/);
 seen.saveError=null;edit('picker','0');edit('mode','turn');edit('onPass','前进');
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0],{name:check.name,enabled:true,mode:'turn',onPass:'前进'});
});

test('失效结束条件不回显原标识，标准组撤权时停用持续状态保留绑定',async t=>{
 const {panel,tab,edit,click,query,main,seen,button}=stateFixture(t,[{...stateRule,untilRef:'lost-canary'}]);
 seen.config.rules[2]=criterion('late','已过午夜',{conditionRef:'hidden-canary'});
 await panel.ready;tab('triggers');assert.doesNotMatch(main.innerHTML,/lost-canary|hidden-canary/);
 edit('name','现场');click('save');assert.match(query('[role=status]').textContent,/结束条件/);
 edit('untilRef','ended');click('save');assert.match(query('[role=status]').textContent,/已过午夜.*停用全部引用/);
 assert.equal(seen.confirm.length+seen.save.length,0);
 edit('enabled',false);click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{...stateRule,name:'现场',enabled:false}]);
 tab('rules');edit('picker','1');assert.equal(button('remove').disabled,true);
});

test('持续状态显示可写指令的目标和设值，缺值提示待填，权限撤回后隐藏记录和写入值',async t=>{
 const {panel,tab,key,seen,session,edit,click,main}=stateFixture(t,[stateRule]);
 const label=k=>key(k).selectedOptions[0].textContent;
 await panel.ready;tab('triggers');
 assert.match(label('activate'),/开灯.*小满.*进度.*设为 1/);
 assert.match(label('deactivate'),/熄灯.*进度.*设为 0/);
 assert.match(label('onLeave'),/撤景.*标记.*切换开关/);
 tab('commands');edit('value','');tab('triggers');
 assert.match(label('activate'),/待填/);assert.doesNotMatch(main.textContent,/undefined|null/);
 session.commandOptions=()=>[];
 seen.config.commands[0].value='private-canary';
 click('reload');await panel.settled();
 assert.match(label('activate'),/开灯.*已不可用/);
 assert.doesNotMatch(main.innerHTML,/private-canary|小满|hero|points/);
 edit('enabled',false);click('save');assert.equal(seen.save.length+seen.execute.length,0);
});

const timedState={...stateRule,clock:'macro',clockMacro:'刻度',budget:'60',every:'20',onPulse:'结算',pauseRef:'late'};
function timedFixture(t,triggers=[timedState]){
 const tables=structuredClone(catalog);
 tables[0].fields[0].type='TEXT';
 tables[0].fields[1].type='INTEGER';
 const clock={...source,subject:'record',recordId:'hero',name:'刻度'};
 return stateFixture(t,triggers,{tables,extraMacros:[clock,{...clock,name:'姓名',field:'name'}],
  extras:[{...command,name:'结算',field:'stock',value:'2'}]});
}

test('时间锚线只选指定记录的数值宏，暂停可试判，确认展示计时来源、周期和结束动作',async t=>{
 const {panel,tab,edit,click,key,seen,main,session}=timedFixture(t,[stateRule]);
 const ids=k=>[...key(k).options].map(x=>x.value).filter(Boolean);
 const calls=[];
 session.testCondition=async({id})=>{calls.push(id);return id==='late';};
 await panel.ready;tab('triggers');
 assert.equal(key('clock').value,'');assert.equal(key('budget'),null);
 edit('clock','macro');
 assert.deepEqual(ids('clockMacro'),['刻度']);assert.deepEqual(ids('pauseRef'),['late']);
 assert.deepEqual(ids('onPulse'),['结算']);
 edit('clockMacro','刻度');edit('budget','60');edit('every','20');edit('onPulse','结算');edit('pauseRef','late');
 assert.ok(!ids('onEnter').includes('结算'));
 const trial=main.querySelector('[aria-label="试判暂停条件"]');
 trial.click();await panel.settled();
 assert.deepEqual(calls,['late']);assert.deepEqual([...main.querySelectorAll('.rm-condition-result')].map(x=>x.textContent),['','','满足']);
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[timedState]);assert.equal(seen.execute.length,0);
 click('save');await panel.settled();
 assert.match(seen.confirm[0],/数值宏.*刻度.*人物.*小满.*年龄.*有效时长 60 刻度.*每 20 刻度.*结算.*材料.*加上 2.*暂停条件.*已过午夜.*散场.*熄灯/s);
 click('reload');await panel.settled();assert.deepEqual(seen.config.triggers,[timedState]);
 for(const k of ['clock','clockMacro','budget','every','onPulse','pauseRef'])assert.equal(key(k).value,timedState[k]);
});

test('世界时钟可只按时长自然到期，关闭计时及切换模式均移除孤立字段',async t=>{
 const {panel,tab,key,edit,click,seen,query}=timedFixture(t);
 await panel.ready;tab('triggers');
 edit('clock','world');assert.equal(key('clockMacro'),null);
 edit('untilRef','');edit('every','');edit('onPulse','');edit('pauseRef','');
 click('save');await panel.settled();
 const expected={...stateRule,clock:'world',budget:'60'};delete expected.untilRef;
 assert.deepEqual(seen.config.triggers,[expected]);assert.match(seen.confirm.at(-1),/世界时钟.*有效时长 60 分钟.*到期结束/);
 assert.doesNotMatch(seen.confirm.at(-1),/计时宏|暂停条件|散场|待选/);
 edit('clock','');assert.equal(key('pauseRef'),null);assert.equal(key('onPulse'),null);
 click('save');assert.match(query('[role=status]').textContent,/结束条件/);
 edit('untilRef','ended');click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[stateRule]);
 edit('clock','macro');edit('clockMacro','刻度');edit('every','2');edit('onPulse','结算');edit('pauseRef','late');
 edit('mode','turn');edit('onPass','结算');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'演出',enabled:true,mode:'turn',onPass:'结算'}]);
});

test('计时来源、暂停条件和周期指令可查引用、拦截删除和改名，变更须再确认',async t=>{
 const {panel,tab,key,edit,click,seen,button}=timedFixture(t);
 await panel.ready;edit('picker','1');
 assert.equal(button('remove').disabled,true);edit('name','总刻度');click('viewUse');
 assert.equal(key('clockMacro').value,'总刻度');
 tab('commands');edit('picker','6');assert.equal(button('remove').disabled,true);edit('name','给付');click('viewUse');
 assert.equal(key('onPulse').value,'给付');
 tab('rules');edit('picker','2');assert.equal(button('remove').disabled,true);edit('name','中场休息');
 click('save');await panel.settled();
 assert.match(seen.confirm[0],/总刻度.*给付.*暂停条件.*中场休息/s);
 assert.deepEqual(seen.config.triggers,[{...timedState,clockMacro:'总刻度',onPulse:'给付'}]);
 tab('macros');edit('recordId','friend');click('save');await panel.settled();assert.match(seen.confirm[1],/总刻度.*同伴/);
 tab('triggers');edit('enabled',false);tab('commands');assert.equal(button('remove').disabled,true);
 tab('triggers');edit('clock','');tab('commands');assert.equal(button('remove').disabled,false);
 tab('macros');assert.equal(button('remove').disabled,false);
});

test('拒绝缺失或非法周期和复用周期动作，修正后可继续保存',async t=>{
 const {panel,tab,edit,click,query,seen}=timedFixture(t);
 const message=()=>query('[role=status]').textContent;
 await panel.ready;tab('triggers');
 for(const interval of ['','0','02','-4','0.5','9007199254740992']){
  edit('every',interval);click('preview');assert.match(message(),/间隔/);
 }
 edit('every','20');edit('onPulse','');click('save');assert.match(message(),/间隔/);
 edit('onPulse','结算');click('add');edit('onPass','结算');edit('enabled',true);click('save');
 assert.match(message(),/专用/);assert.equal(seen.preview.length+seen.confirm.length+seen.save.length,0);
 edit('enabled',false);seen.saveError={code:'MACRO_TIME_CONFLICT'};click('save');await panel.settled();
 assert.match(message(),/专用/);
 seen.saveError=null;click('save');await panel.settled();
 assert.equal(seen.version,2);
});

test('失效时间字段、指令或暂停引用不泄露标识，撤销错误绑定后恢复',async t=>{
 const invalid={...timedState,clockMacro:'private-clock',onPulse:'private-pulse',pauseRef:'private-pause'};
 const {panel,tab,edit,click,query,main,seen}=timedFixture(t,[invalid]);
 await panel.ready;tab('triggers');assert.doesNotMatch(main.innerHTML,/private-/);
 click('save');edit('name','新演出');click('save');assert.match(query('[role=status]').textContent,/暂停条件/);
 edit('pauseRef','');click('save');assert.match(query('[role=status]').textContent,/数值字段原值宏/);
 edit('clockMacro','刻度');click('save');assert.match(query('[role=status]').textContent,/间隔/);
 assert.equal(seen.confirm.length+seen.save.length,0);
 edit('onPulse','结算');click('save');await panel.settled();
 assert.equal(seen.version,2);assert.doesNotMatch(seen.confirm[0],/private-/);
});

const layers=[
 {id:'beat',name:'拍',source:'macro',ref:'刻度',offset:'100',step:'2'},
 {id:'wave',name:'潮汐',source:'field',ref:'beat',offset:'0',parts:[{label:'涨潮',size:'3'},{label:'落潮',size:'5'}]}
];
const reading=(name,output,field='wave')=>({name,mode:'calendar',field,output});
function calendarFixture(t,triggers=[]){
 const ui=timedFixture(t,triggers);
 const {config}=ui.seen;
 config.calendarFields=structuredClone(layers);
 config.macros.push(reading('潮名','label'),reading('换潮次数','total'),reading('拍余','remaining','beat'));
 return ui;
}

const earned={name:'实得',mode:'effective',base:'刻度',steps:[{op:'multiply',macro:'换潮次数'}]};
const payout={name:'前进',table:person,recordId:'hero',field:'points',op:'add',valueMacro:'实得'};

test('写入指令可改用单值数值宏，试读和预览不写入，手动确认只提交名称、版本和意图',async t=>{
 const {panel,session,tab,click,edit,key,button,query,seen}=calendarFixture(t);
 seen.config.macros.push(earned,{...source,name:'关注',subject:'focus'},{...source,name:'年龄表达',mode:'expression',format:'岁数'});
 const trials=[];
 session.testValue=async(...args)=>{trials.push(args);return {value:0};};
 await panel.ready;tab('commands');edit('picker','4');
 assert.equal(key('valueSource').value,'literal');assert.equal(key('value').value,'3');
 edit('valueSource','macro');assert.equal(key('value'),null);assert.equal(key('valueMacro').value,'');
 assert.deepEqual(valuesOf(key('valueMacro')).filter(Boolean),['阅历','刻度','换潮次数','拍余','实得']);
 click('save');assert.equal(seen.save.length,0);assert.match(query('[role=status]').textContent,/数值宏/);
 edit('valueMacro','实得');click('testValue');await panel.settled();
 assert.equal(query('[data-macro-result=value]').textContent,'0');
 assert.deepEqual(trials,[['实得',seen.config.macros,layers]]);
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].commands[4],payout);
 assert.equal(seen.execute.length+seen.save.length+seen.confirm.length,0);assert.equal(button('execute').disabled,true);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.commands[4],payout);assert.equal(key('valueMacro').value,'实得');
 seen.approve=false;click('execute');assert.equal(seen.execute.length,0);
 assert.match(seen.confirm[0],/小满.*进度.*加上 数值宏「实得」.*执行时取值/s);
 seen.approve=true;click('execute');await panel.settled();
 assert.equal(seen.execute.length,1);assert.equal(seen.execute[0].length,3);
 assert.deepEqual(seen.execute[0].slice(0,2),['前进',2]);assert.match(seen.execute[0][2],/^[0-9a-f-]{36}$/);
 tab('macros');edit('picker','6');assert.equal(button('remove').disabled,true);
 edit('name','净收入');click('viewUse');assert.equal(key('valueMacro').value,'净收入');
 edit('valueSource','literal');assert.equal(key('valueMacro'),null);assert.equal(key('value').value,'');
 edit('value','3');click('save');await panel.settled();assert.deepEqual(seen.config.commands[4],command);
 edit('valueSource','macro');edit('valueMacro','阅历');edit('field','visible');
 assert.equal(key('valueSource'),null);assert.equal(key('valueMacro'),null);
 click('save');await panel.settled();assert.deepEqual(seen.config.commands[4],{...toggle,name:'前进'});
});

test('仅供指令使用的宏也随自动触发确认，修改间接公式、历法或原始记录须重新确认',async t=>{
 const {panel,tab,click,edit,seen}=calendarFixture(t,[{name:'发放',enabled:true,mode:'turn',onPass:'前进'}]);
 seen.config.macros.push(earned);
 await panel.ready;tab('commands');edit('picker','4');edit('valueSource','macro');edit('valueMacro','实得');
 click('save');await panel.settled();
 assert.match(seen.confirm[0],/发放.*前进.*加上 数值宏「实得」.*小满.*实得.*乘以「换潮次数」.*涨潮/s);
 tab('macros');edit('name','无关字段');click('save');await panel.settled();
 assert.equal(seen.confirm.length,1);assert.equal(seen.save.length,2);
 seen.approve=false;
 edit('picker','6');edit('op','add');click('save');
 assert.match(seen.confirm[1],/实得.*加上「换潮次数」/);
 edit('op','multiply');tab('calendarFields');edit('step','6');click('save');
 assert.match(seen.confirm[2],/每 6 为一组/);
 edit('step','2');tab('macros');edit('picker','1');edit('recordId','friend');click('save');
 assert.match(seen.confirm[3],/发放.*同伴/s);
 assert.equal(seen.config.macros[1].recordId,'hero');assert.equal(seen.save.length,2);assert.equal(seen.execute.length,0);
});

test('动态设值可用于附加动作，不能充当状态标记。失效来源不回显标识或回退到固定值',async t=>{
 const {panel,tab,click,edit,key,button,main,seen}=calendarFixture(t,[stateRule]);
 seen.config.commands.push({...payout,name:'调整',field:'stock',op:'set',valueMacro:'刻度'});
 await panel.ready;tab('triggers');
 assert.equal(valuesOf(key('activate')).includes('调整'),false);
 assert.ok(valuesOf(key('onEnter')).includes('调整'));
 edit('onEnter','调整');click('save');await panel.settled();
 assert.match(seen.confirm[0],/调整.*材料.*设为 数值宏「刻度」/);
 seen.config.commands[7].valueMacro='lost-canary';click('reload');await panel.settled();
 tab('commands');edit('picker','7');
 assert.equal(button('execute').disabled,true);assert.equal(key('value'),null);
 assert.doesNotMatch(main.innerHTML,/lost-canary/);
 click('preview');assert.equal(seen.preview.length+seen.execute.length,0);
 edit('valueMacro','换潮次数');click('save');await panel.settled();
 assert.equal(seen.config.commands[7].valueMacro,'换潮次数');
 seen.executeResult=Promise.reject(Object.assign(Error('source-canary'),{code:'COMMAND_SOURCE'}));
 click('execute');await panel.settled();click('execute');
 assert.equal(seen.execute.length,1);assert.equal(button('execute').disabled,true);
 assert.match(main.textContent,/重新读取后试读数值宏/);assert.doesNotMatch(main.textContent,/source-canary/);
});

test('没有表时也能注册世界计量来源、重新排列分段、插入读数并保护引用',async t=>{
 const {panel,tab,key,button,click,edit,query,seen}=fixture(t,undefined,[]);
 await panel.ready;tab('calendarFields');assert.equal(button('save').disabled,true);
 click('add');edit('name','灯色');edit('conversion','parts');
 assert.equal(key('source').value,'world');assert.equal(key('ref'),null);assert.equal(key('step'),null);
 edit('label','白昼');edit('size','8');assert.equal(button('upPart').disabled,true);
 click('downPart');edit('label','长夜');edit('size','12');
 assert.match(query('.rm-rule').textContent,/2 段.*20 分钟/);
 click('addPart');assert.ok(query('[data-calendar-part="2"]'));
 query('[data-calendar-part="2"] [data-macro-action=removePart]').click();
 tab('macros');assert.equal(button('add').disabled,false);click('add');edit('name','天光');
 assert.equal(key('mode').value,'calendar');assert.equal(key('table'),null);
 assert.deepEqual(valuesOf(key('output')),['total','elapsed','remaining','label','index','cycle']);
 edit('output','label');tab('templates');click('add');click('insert');
 assert.equal(key('template').value,'{{天光}}');
 tab('calendarFields');assert.equal(button('remove').disabled,true);
 edit('name','日照');click('viewUse');assert.equal(key('name').value,'天光');
 assert.equal(button('remove').disabled,true);
 edit('name','照明');click('save');await panel.settled();
 const {calendarFields:[field],macros,templates}=seen.config;
 assert.deepEqual(field,{id:field.id,name:'日照',source:'world',offset:'0',parts:[{label:'长夜',size:'12'},{label:'白昼',size:'8'}]});
 assert.ok(field.id);assert.deepEqual(macros,[reading('照明','label',field.id)]);
 assert.equal(templates[0].template,'{{照明}}');assert.equal(seen.confirm.length,0);
 click('editCalendar');assert.equal(key('name').value,'日照');
});

test('来源可共用且排除递归，计量字段与普通字段之间切换不残留旧配置',async t=>{
 const {panel,tab,key,button,click,edit,seen}=calendarFixture(t);
 await panel.ready;tab('calendarFields');
 assert.deepEqual(valuesOf(key('ref')),['刻度']);
 edit('source','field');assert.equal(key('ref').disabled,true);
 edit('source','macro');edit('ref','刻度');
 click('add');edit('name','轮班');edit('source','field');
 assert.deepEqual(valuesOf(key('ref')).filter(Boolean),['beat','wave']);
 edit('ref','beat');edit('step','9');tab('macros');click('add');edit('mode','calendar');edit('name','班数');
 assert.deepEqual(valuesOf(key('output')),['total','elapsed','remaining']);
 const id=valuesOf(key('field')).at(-1);edit('field',id);edit('output','elapsed');
 edit('picker','1');assert.equal(button('remove').disabled,true);
 edit('name','记拍器');click('viewUse');assert.equal(key('ref').value,'记拍器');click('save');await panel.settled();
 const {calendarFields,macros}=seen.config;
 assert.equal(calendarFields[0].ref,'记拍器');
 assert.deepEqual(calendarFields[2],{id,name:'轮班',source:'field',ref:'beat',offset:'0',step:'9'});
 assert.deepEqual(macros.at(-1),reading('班数','elapsed',id));
 tab('macros');edit('picker','6');edit('mode','value');edit('subject','record');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].macros.at(-1),{name:'班数',mode:'value',table:person,recordId:'hero',subject:'record',field:'name',separator:'、'});
});

test('段名条件只比较相等或不等，试判读取未保存的完整依赖，旧段名须重选',async t=>{
 const ui=calendarFixture(t);
 const {panel,tab,session,edit,key,click,seen,query}=ui,{field,pick}=branchControls(ui);
 const calls=[];
 session.testCondition=async(...args)=>{calls.push(args);return true;};
 await panel.ready;tab('rules');click('add');edit('name','靠岸');
 pick('0.0','macro','潮名');
 assert.deepEqual(valuesOf(field('0.0','compare')),['eq','ne']);
 assert.deepEqual(valuesOf(field('0.0','value')).filter(Boolean),['涨潮','落潮']);
 pick('0.0','compare','ne');pick('0.0','value','涨潮');
 tab('calendarFields');edit('step','4');tab('rules');click('testCondition');await panel.settled();
 assert.equal(calls[0][3][0].step,'4');assert.equal(seen.config.calendarFields[0].step,'2');
 assert.deepEqual(calls[0][0].when.all[0],{macro:'潮名',compare:'ne',value:'涨潮'});
 assert.equal(query('.rm-condition-result').textContent,'满足');
 tab('calendarFields');edit('picker','1');edit('label','平潮');click('save');
 assert.equal(seen.save.length,0);assert.match(query('[role=status]').textContent,/段名/);
 tab('rules');pick('0.0','value','平潮');click('save');await panel.settled();
 assert.equal(seen.config.rules.at(-1).when.all[0].value,'平潮');
 tab('calendarFields');edit('conversion','step');assert.equal(key('size'),null);
 click('save');assert.match(query('[role=status]').textContent,/历法字段/);
 assert.equal(seen.save.length,1);
});

test('累计量能作为状态锚线，事件能观察各项读数，修改上游重新确认且共用定义只展开一次',async t=>{
 const ui=calendarFixture(t,[timedState]);
 const {panel,tab,edit,key,click,seen,button}=ui;
 await panel.ready;tab('triggers');
 assert.deepEqual(valuesOf(key('clockMacro')),['刻度','换潮次数']);
 edit('clockMacro','换潮次数');assert.match(key('every').getAttribute('aria-label'),/段/);
 click('add');edit('name','观潮');edit('mode','change');
 for(const k of ['compare','value','conditionSource','ruleRef'])assert.equal(key(k),null);
 edit('macro','潮名');edit('bonus','拍余');edit('enabled',true);
 assert.ok(valuesOf(key('macro')).includes('潮名'));assert.ok(!valuesOf(key('bonus')).includes('潮名'));
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[1],{name:'观潮',mode:'change',enabled:true,macro:'潮名',bonus:'拍余',dice:'d20'});
 assert.match(seen.confirm[0],/每 20 段.*观测值变化时.*潮名.*小满.*起点 100.*涨潮.*落潮/s);
 assert.equal(seen.confirm[0].split('起点 100').length,2);
 tab('calendarFields');edit('name','鼓拍');click('save');await panel.settled();assert.equal(seen.confirm.length,1);
 edit('step','6');seen.approve=false;click('save');assert.equal(seen.confirm.length,2);
 assert.match(seen.confirm.at(-1),/演出.*观潮.*鼓拍.*每 6 为一组/s);
 assert.equal(seen.config.calendarFields[0].step,'2');
 seen.approve=true;tab('macros');edit('picker','1');edit('recordId','friend');click('save');await panel.settled();
 assert.match(seen.confirm.at(-1),/演出.*观潮.*同伴.*每 6 为一组/s);
 edit('picker','3');assert.equal(button('remove').disabled,true);edit('name','当前潮汐');click('viewUse');
 assert.equal(key('macro').value,'当前潮汐');edit('mode','turn');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers[1],{name:'观潮',mode:'turn',enabled:true,bonus:'拍余',dice:'d20'});
});

test('观测事件可切换判断宏、普通宏和持续状态，不能写回间接依赖的计时来源',async t=>{
 const ui=calendarFixture(t,[timedState]);
 const {panel,tab,click,edit,key,seen,session,query}=ui;
 const old=session.commandOptions;
 session.commandOptions=(...args)=>[...old(...args),{key:'age',label:'年龄',type:'INTEGER',ops:['add']}];
 seen.config.commands.push({...command,field:'age',name:'改时钟'});
 await panel.ready;tab('triggers');edit('mode','change');edit('macro','潮名');edit('onPass','改时钟');click('save');
 assert.equal(seen.save.length+seen.confirm.length,0);assert.match(query('[role=status]').textContent,/观测来源/);
 edit('onPass','前进');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0],{mode:'change',name:'演出',macro:'潮名',enabled:true,onPass:'前进'});
 edit('mode','condition');assert.ok(key('compare'));edit('mode','change');edit('macro','刻度');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers[0],{mode:'change',name:'演出',macro:'刻度',enabled:true,onPass:'前进'});
 const other=fixture(t,{macros:[predicate],templates:[],commands:[]},placeTables(),conditions,objectTypes);
 await other.panel.ready;other.tab('triggers');other.click('add');other.edit('mode','change');
 assert.equal(other.key('macro').value,predicate.name);assert.equal(other.key('value'),null);
 other.click('preview');await other.panel.settled();assert.equal(other.seen.preview.length,1);
});

test('历法输入校验拒绝越界、失效引用和循环，保留未知引用但不暴露其标识',async t=>{
 const ui=calendarFixture(t);
 const {panel,tab,edit,click,seen,main,query,key}=ui;
 await panel.ready;tab('calendarFields');
 for(const [k,v] of [['step','00'],['step','0'],['step','1.5'],['step','9007199254740992'],['offset','-1']]){
  edit(k,v);click('preview');assert.match(query('[role=status]').textContent,/历法字段/);
  edit(k,k==='step'?'2':'100');
 }
 edit('picker','1');edit('size','0');click('preview');edit('size','1');edit('label','<script>');click('save');
 assert.equal(seen.preview.length+seen.save.length,0);
 edit('label','落潮');click('preview');await panel.settled();assert.equal(seen.preview.length,1);
 seen.config.calendarFields[1].ref='private-canary';click('reload');await panel.settled();
 assert.doesNotMatch(main.innerHTML,/private-canary/);edit('name','潮');click('save');
 assert.match(query('[role=status]').textContent,/上游历法字段/);
 seen.config.calendarFields[1].ref='beat';Object.assign(seen.config.calendarFields[0],{source:'field',ref:'wave'});
 click('reload');await panel.settled();assert.equal(key('ref').disabled,true);
 click('preview');assert.match(query('[role=status]').textContent,/历法字段/);
 assert.equal(seen.save.length,0);
});

test('单值宏按需试读，保留零、真假和未知，显示文本不解析为 HTML',async t=>{
 const {session,panel,edit,tab,query,click,seen,button,main}=fixture(t,
  {macros:[source,predicate],commands:[],templates:[]},catalog,undefined,objectTypes);
 const result=()=>query('[data-macro-result=value]')?.textContent;
 const calls=[];
 let answer=0;
 session.testValue=async(...args)=>{calls.push(args);return {value:answer};};
 await panel.ready;
 assert.equal(button('testValue').textContent,'试读当前值');
 assert.equal(calls.length,0);
 click('testValue');await panel.settled();
 assert.deepEqual(calls,[['阅历']]);assert.equal(result(),'0');
 edit('picker','1');assert.equal(result(),'');
 assert.equal(calls.length,1);
 for(const [value,expected] of [[true,'是'],[false,'否'],[null,'暂时无法确认']]){
  answer=value;click('testValue');await panel.settled();
  assert.equal(result(),expected);
  assert.deepEqual(calls.at(-1),['能演出']);
 }
 edit('picker','0');answer='<img src=x> {{阅历}}';click('testValue');await panel.settled();
 assert.equal(result(),answer);assert.ok(!main.querySelector('img'));
 tab('templates');tab('macros');assert.equal(result(),'');
 assert.equal(panel.requestLeave().allowed,true);
 assert.equal(seen.save.length+seen.execute.length+seen.preview.length+seen.confirm.length,0);
});

test('列表、简表与表达不提供单值试读，改选和录入立即清除原值',async t=>{
 const {panel,session,button,edit,click,query}=fixture(t,
  {macros:[source],commands:[],templates:[]},catalog,undefined,objectTypes);
 await panel.ready;assert.equal(button('testValue'),null);
 session.testValue=async()=>({value:12});
 edit('subject','focus');assert.equal(button('testValue'),null);
 edit('subject','matching');assert.equal(button('testValue'),null);
 edit('subject','record');click('testValue');await panel.settled();
 assert.equal(query('[data-macro-result=value]').textContent,'12');
 edit('name','更新名称');assert.equal(query('[data-macro-result=value]').textContent,'');
 edit('mode','expression');assert.equal(button('testValue'),null);
 edit('mode','form');assert.equal(button('testValue'),null);
 edit('mode','value');assert.ok(button('testValue'));
});

test('历法试读按当前草稿取依赖并显示原始计量边界，未读到的值不带出边界',async t=>{
 const {panel,session,tab,edit,click,query,seen,key}=calendarFixture(t);
 const result=()=>query('[data-macro-result=value]').textContent;
 const calls=[];
 let answer={value:2,boundary:120,unit:'tick'};
 session.testValue=async(...args)=>{calls.push(args);return answer;};
 await panel.ready;edit('picker','4');
 assert.equal(key('name').value,'换潮次数');
 click('testValue');await panel.settled();
 assert.deepEqual(calls,[['换潮次数']]);assert.equal(result(),'2 · 下一边界 · 原始刻度 120');
 tab('calendarFields');edit('source','world');edit('step','4');
 tab('macros');edit('name','次数');
 answer={value:0,boundary:112,unit:'minute'};click('testValue');await panel.settled();
 assert.equal(result(),'0 · 下一边界 · 世界累计 112 分钟');
 const [name,macros,fields]=calls[1];
 assert.equal(name,'次数');assert.equal(macros[4].name,name);assert.equal(fields[0].source,'world');
 assert.equal(fields[0].step,'4');assert.equal(seen.config.calendarFields[0].source,'macro');
 answer={value:2,boundary:null};click('testValue');await panel.settled();
 assert.equal(result(),'2 · 下一边界暂时无法确认');
 answer={value:null,boundary:12345};click('testValue');await panel.settled();
 assert.equal(result(),'暂时无法确认');
 edit('output','label');answer={value:'落潮',boundary:12345};click('testValue');await panel.settled();
 assert.equal(result(),'落潮');assert.equal(macros[4].output,'total');
 assert.equal(seen.save.length+seen.execute.length+seen.preview.length,0);
});

test('试读期间拦截重复点击，权限失效、切档或关闭均不保留值和异常详情',async t=>{
 for(const finish of ['stale','switch','close']){
  const {session,panel,click,query,seen,main}=fixture(t,{macros:[source],commands:[],templates:[]});
  const deferred=Promise.withResolvers();
  let calls=0;
  session.testValue=async()=>++calls===1?{value:'旧数据'}:deferred.promise;
  await panel.ready;click('testValue');await panel.settled();
  const output=query('[data-macro-result=value]');
  assert.equal(output.textContent,'旧数据');
  click('testValue');click('testValue');
  assert.equal(calls,2);assert.equal(output.textContent,'');
  assert.equal(panel.requestLeave().allowed,false);
  if(finish==='stale')deferred.reject(Object.assign(Error('private-canary'),{code:'MACRO_STALE'}));
  else{
   if(finish==='close')panel.dispose();else seen.live=false;
   deferred.resolve({value:'private-canary'});
  }
  await panel.settled();
  if(finish==='stale'){
   assert.equal(output.textContent,'暂时无法确认');assert.match(main.textContent,/重新读取/);
  }else assert.equal(output.textContent,'');
  assert.doesNotMatch(main.textContent,/旧数据|private-canary/);
  assert.equal(seen.save.length+seen.execute.length+seen.preview.length,0);
 }
});

test('有效值修正按顺序编辑，原值改名同步更新，拒绝循环和引用中删除',async t=>{
 const {panel,seen,edit,click,key,button,main}=fixture(t,{macros:[source],commands:[],templates:[]});
 await panel.ready;
 click('add');edit('name','实得');edit('mode','effective');
 assert.equal(key('base').value,'阅历');
 click('addStep');edit('op','multiply');edit('value','2');
 click('addStep');click('downStep');
 edit('stepSource','macro');edit('macro','阅历');edit('gate','阅历');
 edit('compare','gte');edit('value','1');
 edit('picker','0');assert.equal(button('remove').disabled,true);
 edit('name','基础阅历');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[1],{name:'实得',mode:'effective',base:'基础阅历',steps:[
  {op:'add',macro:'基础阅历',when:{macro:'基础阅历',compare:'gte',value:'1'}},{op:'multiply',value:'2'}]});
 edit('mode','effective');edit('base','实得');click('save');await panel.settled();
 assert.equal(seen.save.length,1);assert.match(main.querySelector('[role=status]').textContent,/引用自身/);
});

test('每期条件可复用同一条共享规则，周期骰子指定分支，清空后无残留',async t=>{
 const globalClock={...timedState,clock:'world'};delete globalClock.clockMacro;
 const {panel,tab,edit,click,seen,key,main}=stateFixture(t,[globalClock],{
  extraMacros:[{...source,name:'刻度'}],
  extras:[{...command,name:'结算',field:'stock',value:'2'},{...command,name:'补偿',field:'stock',value:'1'}]});
 await panel.ready;tab('triggers');
 edit('pulseRef','ready');assert.equal(key('pauseRef').value,'late');
 edit('pulseDice','d6');edit('pulseTest','lte');edit('pulseTarget','3');edit('pulseBonus','刻度');
 edit('onMiss','补偿');click('save');await panel.settled();
 assert.equal(seen.save.length,1,main.querySelector('[role=status]').textContent);
 assert.deepEqual(seen.config.triggers,[{...globalClock,pulseRef:'ready',pulseDice:'d6',pulseTarget:'3',pulseTest:'lte',
  pulseBonus:'刻度',onMiss:'补偿'}]);
 assert.match(seen.confirm.at(-1),/每期条件.*允许开演.*d6.*刻度.*3.*补偿/s);
 edit('pulseDice','');edit('pulseRef','');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[globalClock]);
});

test('载入上个版本只替换草稿，放弃或保存都走同一编辑会话',async t=>{
 const {panel,session,seen,click,edit,key}=fixture(t,{macros:[source],templates:[],commands:[]});
 await panel.ready;
 const read=session.read;
 session.read=async()=>({...await read(),editions:[{revision:2,count:1,active:false},{revision:5,count:6,active:true}]});
 session.restoreDraft=async(id,version)=>{
  assert.deepEqual([id,version],[2,1]);
  return {macros:[{...source,name:'早期名称'}],templates:[],commands:[]};
 };
 click('reload');await panel.settled();
 assert.equal(key('edition').value,'2');
 edit('name','草稿');seen.approve=false;click('restoreDraft');await panel.settled();
 assert.equal(key('name').value,'草稿');
 seen.approve=true;click('restoreDraft');await panel.settled();
 assert.equal(key('name').value,'早期名称');assert.equal(seen.save.length,0);
 assert.equal(seen.config.macros[0].name,'阅历');assert.equal(panel.requestLeave().dirty,true);
 assert.equal(panel.confirmLeave(),true);assert.equal(key('name').value,'阅历');
 click('restoreDraft');await panel.settled();click('save');await panel.settled();
 assert.equal(seen.save.length,1);assert.equal(seen.config.macros[0].name,'早期名称');assert.equal(seen.execute.length,0);
});

test('比较值可用另一项宏，单项试判与转为组合或共享时保留同一对来源',async t=>{
 const ui=calendarFixture(t),{seen,session,panel,tab,click,edit,key,query,button}=ui,{field,pick}=branchControls(ui);
 seen.config.macros.push(earned,{...source,name:'列表',subject:'focus'},{...source,name:'年龄表达',mode:'expression',format:'岁数'});
 const calls=[];
 session.testCondition=async(...args)=>{calls.push(args);return true;};
 await panel.ready;tab('triggers');click('add');edit('mode','enter');edit('enabled',true);
 edit('compare','gte');edit('value','10');edit('valueSource','macro');
 assert.equal(key('value'),null);assert.equal(key('valueMacro').value,'');
 assert.deepEqual(valuesOf(key('valueMacro')).filter(Boolean),['阅历','刻度','换潮次数','拍余','实得']);
 click('save');assert.equal(seen.save.length,0);assert.match(query('[role=status]').textContent,/同类型的单值资料宏/);
 edit('valueMacro','实得');click('testCondition');await panel.settled();
 const leaf={macro:'阅历',compare:'gte',valueMacro:'实得'};
 assert.deepEqual(calls[0][0],{when:{all:[leaf]}});assert.equal(query('.rm-condition-result').textContent,'满足');
 edit('valueMacro','刻度');assert.equal(query('.rm-condition-result').textContent,'');
 assert.deepEqual(calls[0][0].when.all[0],leaf);
 edit('valueMacro','实得');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[{name:'触发器1',mode:'enter',dice:'d20',enabled:true,...leaf}]);
 edit('conditionSource','combined');
 assert.equal(field('0.0','valueMacro').value,'实得');assert.equal(field('0.0','value'),null);
 assert.match(query('.rm-rule').textContent,/「阅历」大于等于资料宏「实得」/);
 pick('0.0','macro','潮名');assert.match(query('.rm-rule').textContent,/「潮名」等于待选资料宏/);
 click('save');assert.equal(seen.save.length,0);
 pick('0.0','macro','阅历');pick('0.0','compare','gte');assert.equal(field('0.0','valueMacro').value,'实得');
 click('shareCondition');edit('name','可晋级');click('save');await panel.settled();
 assert.deepEqual(seen.config.rules.at(-1).when,{all:[leaf]});
 assert.match(seen.confirm[0],/可晋级.*「阅历」大于等于资料宏「实得」.*比较取值来源.*实得.*乘以「换潮次数」/s);
 assert.equal(seen.execute.length,0);
 tab('macros');edit('picker','6');assert.equal(button('remove').disabled,true);
 edit('name','门槛');click('viewUse');assert.equal(field('0.0','valueMacro').value,'门槛');
 click('save');await panel.settled();
 tab('macros');edit('op','add');seen.approve=false;click('save');await panel.settled();
 assert.match(seen.confirm.at(-1),/门槛.*加上「换潮次数」/s);
 assert.equal(seen.config.macros[6].steps[0].op,'multiply');
});

test('布尔与段名按同类型比较，切回固定值或改为变化观测时去掉旧引用',async t=>{
 const tables=structuredClone(catalog);
 tables[0].fields.push({key:'switch',label:'开关',type:'BOOL'});
 tables[0].fields[0].type='TEXT';tables[0].fields[1].type='INTEGER';
 const flag={...predicate,subject:'player',table:person},config={commands:[],templates:[],
  macros:[flag,{...source,field:'switch',name:'开关'},source,{...source,name:'姓名',field:'name'},reading('场次','label')],
  calendarFields:[{...layers[1],source:'world'}]};
 delete config.calendarFields[0].ref;
 const {panel,tab,edit,key,click,seen}=fixture(t,config,tables,conditions,objectTypes);
 await panel.ready;tab('triggers');click('add');edit('mode','condition');edit('valueSource','macro');
 const ids=k=>valuesOf(key(k)).filter(Boolean);
 assert.deepEqual(ids('compare'),['eq','ne']);assert.deepEqual(ids('valueMacro'),['能演出','开关']);
 edit('compare','ne');edit('valueMacro','开关');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers[0],{mode:'condition',macro:'能演出',compare:'ne',valueMacro:'开关',
  enabled:false,dice:'d20',name:'触发器1'});
 edit('valueSource','literal');assert.equal(key('compare'),null);assert.equal(key('value').value,'是');
 edit('macro','场次');edit('valueSource','macro');assert.deepEqual(ids('compare'),['eq','ne']);
 assert.deepEqual(ids('valueMacro'),['姓名','场次']);edit('valueMacro','姓名');edit('enabled',true);
 click('save');await panel.settled();assert.match(seen.confirm[0],/「场次」等于资料宏「姓名」/);
 edit('valueSource','literal');assert.equal(key('valueMacro'),null);
 assert.deepEqual(ids('value'),['涨潮','落潮']);edit('value','涨潮');click('preview');await panel.settled();
 assert.equal(Object.hasOwn(seen.preview.at(-1).triggers[0],'valueMacro'),false);
 edit('valueSource','macro');edit('valueMacro','姓名');edit('mode','change');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'触发器1',mode:'change',macro:'场次',dice:'d20',enabled:true}]);
});

test('右侧字段改名不改同名字面量，重新绑定需确认，失效后不回显原标识也不放行',async t=>{
 const right={...source,name:'门槛',subject:'record',recordId:'hero'};
 const leaf={macro:'阅历',compare:'lt',valueMacro:'门槛'};
 const config={macros:[source,right],templates:[],commands:[],rules:[criterion('base','原始门槛',{any:[leaf,{macro:'阅历',compare:'ne',value:'门槛'}]})],
  triggers:[{name:'登记',mode:'enter',enabled:true,ruleRef:'base',dice:'d6'}]};
 const ui=fixture(t,config),{panel,main,edit,seen,click,tab,button}=ui,{field,pick}=branchControls(ui);
 await panel.ready;edit('picker','1');assert.equal(button('remove').disabled,true);
 edit('name','上限');click('save');await panel.settled();
 assert.deepEqual(seen.config.rules[0].when.all[0].any,[{...leaf,valueMacro:'上限'},{macro:'阅历',compare:'ne',value:'门槛'}]);
 edit('recordId','friend');click('save');await panel.settled();
 assert.equal(seen.confirm.length,2);assert.match(seen.confirm[1],/「上限」取人物 · 同伴/);
 seen.config.rules[0].when.all[0].any[0].valueMacro='hidden-canary';
 click('reload');await panel.settled();tab('rules');
 assert.doesNotMatch(main.innerHTML,/hidden-canary/);assert.equal(field('0.0.0','value'),null);
 edit('name','已调整');click('save');assert.equal(seen.save.length,2);
 pick('0.0.0','valueMacro','上限');click('save');await panel.settled();
 assert.equal(seen.save.length,3);assert.doesNotMatch(seen.confirm.at(-1),/hidden-canary/);
});

test('修正条件可按宏比较，右侧来源参与改名、删除检查和自动触发确认',async t=>{
 const target={...source,name:'阈值',subject:'record',recordId:'hero'};
 const macro={name:'实得',mode:'effective',base:'阅历',steps:[{op:'add',value:'1'}]};
 const triggers=[{name:'开场',mode:'condition',macro:'实得',compare:'gt',value:'0',enabled:true,dice:'d6'}];
 const {panel,tab,seen,edit,click,key,button}=fixture(t,{macros:[source,target,macro],triggers,commands:[],templates:[]});
 await panel.ready;edit('picker','2');edit('gate','阅历');edit('compare','gte');edit('valueSource','macro');
 assert.deepEqual(valuesOf(key('valueMacro')).filter(Boolean),['阅历','阈值']);
 edit('valueMacro','阈值');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[2].steps[0].when,{macro:'阅历',compare:'gte',valueMacro:'阈值'});
 assert.match(seen.confirm[0],/开场.*若「阅历」大于等于资料宏「阈值」/s);
 edit('picker','1');assert.equal(button('remove').disabled,true);edit('name','最低要求');click('viewUse');
 assert.equal(key('valueMacro').value,'最低要求');edit('valueSource','literal');assert.equal(key('valueMacro'),null);
 edit('gate','');click('save');await panel.settled();
 assert.deepEqual(seen.config.macros[2],macro);
 tab('macros');edit('picker','1');assert.equal(button('remove').disabled,false);
});

test('普通检定从参数槽选择数值目标，试读和模板插入不会掷骰，改公式须重新确认',async t=>{
 const {panel,tab,click,edit,key,button,query,main,seen,session}=calendarFixture(t);
 seen.config.macros.push(earned,{...source,name:'众人',subject:'focus'},{...source,name:'岁',mode:'expression',format:'岁数'});
 const calls=[];
 session.testValue=async(...args)=>{calls.push(args);return {value:0};};
 await panel.ready;tab('triggers');click('add');edit('name','检定');edit('enabled',true);
 edit('target','9');edit('targetSource','macro');
 assert.equal(key('target'),null);assert.equal(key('targetMacro').value,'');
 assert.deepEqual(valuesOf(key('targetMacro')).filter(Boolean),['阅历','刻度','换潮次数','拍余','实得']);
 click('save');assert.equal(seen.save.length,0);assert.match(query('[role=status]').textContent,/数值宏/);
 edit('targetMacro','实得');assert.equal(key('test').value,'gte');
 edit('onPass','前进');edit('onFail','撤景');assert.equal(key('onFail').parentNode.hidden,false);
 assert.equal(calls.length,0);click('testValue');await panel.settled();
 assert.deepEqual(calls,[['实得',seen.config.macros,layers]]);
 assert.equal(query('[data-macro-result=value]').textContent,'0');
 edit('test','lte');assert.equal(query('[data-macro-result=value]').textContent,'');
 tab('templates');click('add');
 [...main.querySelectorAll('[data-macro-action=insert]')].find(b=>b.textContent==='{{检定.结果}}').click();
 click('preview');await panel.settled();
 assert.equal(seen.preview[0].templates[0].template,'{{检定.结果}}');
 assert.equal(seen.confirm.length+seen.save.length+seen.execute.length,0);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'检定',enabled:true,mode:'turn',dice:'d20',targetMacro:'实得',test:'lte',onPass:'前进',onFail:'撤景'}]);
 assert.match(seen.confirm[0],/合计 ≤ 目标 数值宏「实得」.*成功时执行「前进」.*判定目标取值来源.*实得.*乘以「换潮次数」/s);
 tab('macros');edit('picker','6');assert.equal(button('remove').disabled,true);
 edit('name','难度');click('viewUse');assert.equal(key('targetMacro').value,'难度');
 click('save');await panel.settled();assert.equal(seen.config.triggers[0].targetMacro,'难度');
 tab('macros');edit('op','add');seen.approve=false;click('save');
 assert.match(seen.confirm[2],/难度.*加上「换潮次数」/s);
 assert.equal(seen.config.macros[6].steps[0].op,'multiply');
});

test('目标来源失效时不回显名称，也不回退到无判定模式，清空骰子保留输入焦点',async t=>{
 const trigger={name:'通过',mode:'turn',enabled:true,dice:'d20',targetMacro:'lost-canary',test:'lte',onPass:'前进',onFail:'撤景'};
 const {panel,tab,click,edit,key,main,seen,session,win,query}=calendarFixture(t,[trigger]);
 session.testValue=async()=>({value:1.25});
 await panel.ready;tab('triggers');
 assert.doesNotMatch(main.innerHTML,/lost-canary/);assert.equal(key('target'),null);
 click('preview');assert.equal(seen.preview.length,0);assert.match(query('[role=status]').textContent,/整数/);
 edit('targetMacro','刻度');click('testValue');await panel.settled();
 assert.match(query('[data-macro-result=value]').textContent,/整数/);
 edit('targetSource','literal');assert.equal(key('target').value,'');assert.equal(key('targetMacro'),null);
 click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[{name:'通过',mode:'turn',enabled:true,dice:'d20',onPass:'前进'}]);
 edit('targetSource','macro');edit('targetMacro','换潮次数');edit('onFail','撤景');
 const dice=key('dice');dice.focus();edit('dice','');
 assert.equal(win.document.activeElement,dice);assert.equal(key('targetMacro'),null);
 assert.equal(key('targetSource').parentNode.hidden,true);assert.equal(query('[data-macro-result=value]'),null);
 edit('dice','d6');assert.equal(key('targetSource').value,'literal');assert.equal(key('onFail').parentNode.hidden,true);
 edit('target','0');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'通过',mode:'turn',enabled:true,dice:'d6',target:'0',test:'gte',onPass:'前进'}]);
});

test('逐期目标复用数值来源和试读，改名、改回固定值、清空骰子与取消计时均无残留',async t=>{
 const {panel,tab,click,edit,key,button,seen,session}=calendarFixture(t,[timedState]);
 seen.config.commands.push({...command,name:'补偿',field:'stock',value:'1'});
 const calls=[];
 session.testValue=async name=>{calls.push(name);return {value:7};};
 await panel.ready;tab('triggers');edit('pulseDice','d6');edit('pulseTarget','-1');edit('pulseTargetSource','macro');
 assert.equal(key('pulseTarget'),null);assert.equal(key('pulseTest').value,'gte');
 assert.deepEqual(valuesOf(key('pulseTargetMacro')).filter(Boolean),['阅历','刻度','换潮次数','拍余']);
 click('save');assert.equal(seen.save.length,0);
 edit('pulseTargetMacro','拍余');edit('onMiss','补偿');click('testValue');await panel.settled();
 assert.deepEqual(calls,['拍余']);assert.equal(seen.execute.length,0);
 click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{...timedState,pulseDice:'d6',pulseTargetMacro:'拍余',pulseTest:'gte',onMiss:'补偿'}]);
 assert.match(seen.confirm[0],/d6.*目标 数值宏「拍余」.*补偿.*「拍余」取「拍」/s);
 tab('macros');edit('picker','5');assert.equal(button('remove').disabled,true);
 edit('name','倒数');click('viewUse');assert.equal(key('pulseTargetMacro').value,'倒数');
 edit('pulseTargetSource','literal');edit('pulseTarget','1.5');click('preview');assert.equal(seen.preview.length,0);
 edit('pulseTarget','-1');click('preview');await panel.settled();
 assert.deepEqual(seen.preview[0].triggers,[{...timedState,pulseDice:'d6',pulseTarget:'-1',pulseTest:'gte',onMiss:'补偿'}]);
 edit('pulseTargetSource','macro');edit('pulseTargetMacro','倒数');edit('pulseDice','');
 click('preview');await panel.settled();assert.deepEqual(seen.preview[1].triggers,[timedState]);
 edit('pulseDice','d6');edit('pulseTargetSource','macro');edit('pulseTargetMacro','倒数');edit('clock','');
 click('save');await panel.settled();assert.deepEqual(seen.config.triggers,[stateRule]);
 tab('macros');assert.equal(button('remove').disabled,false);
});

test('普通骰子和逐期骰子互相切换时解除原目标，改成文本来源须重选',async t=>{
 const rule={name:'测量',enabled:true,mode:'turn',dice:'d6',targetMacro:'刻度',test:'gte'};
 const {panel,tab,edit,click,key,query,seen}=calendarFixture(t,[rule]);
 await panel.ready;edit('picker','1');edit('field','name');tab('triggers');
 assert.ok(!valuesOf(key('targetMacro')).includes('刻度'));assert.equal(key('target'),null);
 click('save');assert.equal(seen.save.length,0);
 tab('macros');edit('field','age');tab('triggers');assert.equal(key('targetMacro').value,'刻度');
 edit('mode','state');edit('ruleRef','ready');edit('untilRef','ended');edit('activate','开灯');edit('deactivate','熄灯');
 edit('clock','world');edit('every','5');edit('onPulse','结算');edit('pulseDice','d6');
 edit('pulseTargetSource','macro');edit('pulseTargetMacro','拍余');click('preview');await panel.settled();
 assert.equal(seen.preview.length,1,query('[role=status]').textContent);
 assert.equal(seen.preview[0].triggers[0].pulseTargetMacro,'拍余');
 for(const k of ['dice','test','target','targetMacro'])assert.equal(Object.hasOwn(seen.preview[0].triggers[0],k),false);
 edit('mode','turn');edit('dice','d20');click('save');await panel.settled();
 assert.deepEqual(seen.config.triggers,[{name:'测量',mode:'turn',enabled:true,dice:'d20'}]);
});

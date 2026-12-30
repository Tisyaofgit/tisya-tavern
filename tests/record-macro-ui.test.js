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
function fixture(t,config={macros:[],templates:[],commands:[]},tables=catalog){
 const win=new Window(),doc=win.document,main=doc.createElement('main');
 doc.body.append(main);
 const seen={version:1,config,confirm:[],preview:[],save:[],execute:[],read:0,disposed:0,live:true,approve:true};
 win.confirm=text=>{seen.confirm.push(text);return seen.approve;};
 const snapshot=()=>({version:seen.version,config:seen.config,tables});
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
 return {seen,win,panel,main,key,button,tab,click,edit,query};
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

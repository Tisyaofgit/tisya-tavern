import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountObjectTypes} from '../engine/object-types-ui.mjs';
import {compileObjectTypes} from '../engine/object-types.mjs';

const type=(id,capabilities=[],parents=[],label=id)=>({id,label,parents,capabilities});
const assignment=(recordId,types=['船'],table='places')=>({table,recordId,types});
const empty=()=>({types:[],assignments:[]});
const seeded=()=>({types:[type('建筑',['遮雨']),type('交通工具',['载客']),type('船',['靠泊'],['交通工具'])],
 assignments:[assignment('a'),assignment('b',['建筑']),assignment('a',['交通工具'],'items')]});
const catalog=[
 {id:'places',label:'地点',records:[{id:'a',label:'月亮'},{id:'b',label:'月亮'}]},
 {id:'items',label:'物件',records:[{id:'a',label:'木舟'}]}
];
async function fixture(t,config=empty(),tables=catalog,initial){
 const win=new Window(),doc=win.document,main=doc.createElement('main');
 doc.body.append(main);
 const seen={saved:config,version:10,reads:0,writes:[],disposed:0,approve:true,current:true};
 win.confirm=()=>seen.approve;
 const value=()=>({config:seen.saved,tables,version:seen.version});
 const service={open:()=>({
  current:()=>seen.current,dispose:()=>{seen.disposed++;},
  async read(){seen.reads++;if(initial)await initial.promise;return value();},
  async save(input,version){
   seen.writes.push({input,version});
   if(seen.wait)await seen.wait.promise;
   if(seen.error)throw seen.error;
   seen.saved=compileObjectTypes(input).config;seen.version++;
   return value();
  }
 })};
 const panel=mountObjectTypes(main,{service});
 t.after(async()=>{panel.dispose();await win.happyDOM.close();});
 const q=s=>main.querySelector(s),all=s=>[...main.querySelectorAll(s)];
 const action=k=>q('[data-type-action='+k+']'),key=k=>q('[data-type-key='+k+']');
 const status=()=>q('[role=status]').textContent;
 const click=k=>action(k).click();
 const tab=k=>q('[data-type-tab='+k+']').click();
 const edit=(k,v)=>{
  const n=key(k);n.value=v;n.dispatchEvent(new win.Event(n.tagName==='SELECT'?'change':'input',{bubbles:true}));
 };
 const box=(k,v)=>q('[data-type-key='+k+'][value="'+v+'"]');
 const toggle=(k,v)=>box(k,v).click();
 if(!initial)await panel.ready;
 return {win,panel,seen,main,q,all,action,key,status,click,tab,edit,box,toggle};
}
test('从空白创建多个类型，父类与能力可复用，同一对象只绑定一次，保存不复制资料',async t=>{
 const {panel,seen,key,action,click,edit,tab,toggle,q}=await fixture(t);
 assert.equal(panel.kind,'object-types');assert.equal(action('save').disabled,true);
 const add=(id,caps)=>{
  edit('id',id);edit('capabilities',caps);
  assert.equal(panel.requestLeave().dirty,true);
  click('create');assert.equal(key('id').readOnly,true);
 };
 add('建筑','遮雨，过夜');click('add');add('交通工具','载客');
 click('add');edit('id','vessel');edit('label','渡船');edit('capabilities','靠泊');
 edit('capability','过夜');edit('capability','过夜');
 toggle('parent','建筑');toggle('parent','交通工具');
 click('create');
 assert.match(q('.ot-detail').textContent,/建筑、交通工具/);
 assert.match(q('.ot-detail').textContent,/靠泊、过夜、遮雨、载客/);
 click('add');add('舞台','演出');
 tab('objects');toggle('assign','vessel');toggle('assign','舞台');
 assert.match(q('.ot-detail').textContent,/载客/);assert.match(q('.ot-detail').textContent,/演出/);
 assert.deepEqual(seen.saved,empty());
 click('save');await panel.settled();
 assert.deepEqual(seen.writes,[{version:10,input:{types:[type('建筑',['遮雨','过夜']),type('交通工具',['载客']),
  type('vessel',['靠泊','过夜'],['建筑','交通工具'],'渡船'),type('舞台',['演出'])],
  assignments:[assignment('a',['vessel','舞台'])]}}]);
 assert.equal(panel.requestLeave().dirty,false);assert.equal(action('save').disabled,true);
 assert.doesNotMatch(JSON.stringify(seen.saved),/月亮|地点|木舟/);
});

test('直接与间接循环即时回退，拒绝重名键、无效能力和删除仍在使用的类型',async t=>{
 const {win,panel,seen,key,edit,click,box,toggle,status}=await fixture(t,seeded());
 edit('type','交通工具');assert.equal(box('parent','交通工具'),null);
 toggle('parent','船');assert.equal(box('parent','船').checked,false);
 assert.match(status(),/循环继承/);
 click('remove');assert.match(status(),/引用/);
 click('add');edit('id','船');click('create');assert.match(status(),/重复/);
 edit('id','constructor');click('create');assert.match(status(),/保留字/);
 edit('id','船型');edit('capabilities','载客、载客');click('create');assert.match(status(),/重复/);
 edit('capabilities','不能 含空格');click('create');assert.match(status(),/能力名/);
 click('discard');
 edit('id','改写旧键');
 const label=key('label');label.focus();edit('label','客运工具');
 assert.equal(key('label'),label);assert.equal(win.document.activeElement,label);
 assert.equal(key('type').selectedOptions[0].textContent,'客运工具（交通工具）');
 edit('capabilities','x, x');click('save');await panel.settled();assert.equal(seen.writes.length,0);
 edit('capabilities','乘坐\n运行');click('save');await panel.settled();
 assert.deepEqual(seen.saved.types[1],type('交通工具',['乘坐','运行'],[],'客运工具'));
 assert.deepEqual(seen.saved.types[2].parents,['交通工具']);
});

test('利用继承查找，按类型和能力交集筛选，区分跨表同 ID、同表同名并能解除绑定',async t=>{
 const {panel,seen,key,edit,click,tab,toggle,all,box}=await fixture(t,seeded());
 tab('find');
 const results=()=>all('[data-type-action=result]').map(n=>n.textContent);
 assert.deepEqual(results(),['地点 · 月亮 · 同名 1','地点 · 月亮 · 同名 2','物件 · 木舟']);
 edit('filterType','交通工具');assert.equal(results().length,2);
 edit('filterCapability','靠泊');assert.deepEqual(results(),['地点 · 月亮 · 同名 1']);
 click('result');assert.equal(key('table').value,'places');assert.equal(key('recordId').value,'a');
 assert.equal(box('assign','船').checked,true);assert.equal(box('assign','交通工具').checked,false);
 toggle('assign','船');edit('table','items');assert.equal(box('assign','交通工具').checked,true);
 tab('find');assert.equal(results().length,0);
 tab('types');edit('type','船');click('remove');
 click('save');await panel.settled();
 assert.deepEqual(seen.saved,{types:seeded().types.slice(0,2),assignments:seeded().assignments.slice(1)});
});

test('空故事可先建类型，待创建输入与已编辑草稿可取消，刷新和离开都保护未保存修改',async t=>{
 const {panel,seen,edit,click,action,main,tab,key}=await fixture(t,empty(),[]);
 tab('objects');assert.match(main.textContent,/先在当前故事/);tab('find');assert.match(main.textContent,/还没有/);
 tab('types');edit('id','书房');assert.equal(action('save').disabled,true);tab('objects');assert.ok(key('id'));
 seen.approve=false;click('reload');click('cancel');assert.equal(seen.reads,1);assert.equal(panel.confirmLeave(),false);
 assert.equal(key('id').value,'书房');seen.approve=true;
 click('cancel');assert.equal(key('id').value,'');assert.equal(panel.requestLeave().allowed,true);
 edit('id','书房');click('create');click('save');await panel.settled();
 edit('label','屋子');assert.equal(panel.confirmLeave(),true);assert.equal(key('label').value,'书房');
 edit('label','屋子');click('reload');await panel.settled();
 assert.equal(key('label').value,'书房');assert.equal(seen.reads,2);
});

test('版本冲突要求重新读取，不输出异常详情；关闭、切换与迟到的保存均不会重挂旧数据',async t=>{
 const {panel,seen,edit,click,action,win,main,key,status}=await fixture(t,seeded());
 seen.error=Object.assign(new Error('PRIVATE_CANARY'),{code:'SAVE_CONFLICT'});
 edit('label','更名');click('save');await panel.settled();
 assert.equal(key('label'),null);assert.match(status(),/版本已变化/);assert.doesNotMatch(main.textContent,/PRIVATE_CANARY|更名/);
 assert.equal(action('save').disabled,true);seen.error=null;
 click('reload');await panel.settled();assert.equal(key('label').value,'建筑');
 seen.wait=Promise.withResolvers();edit('label','新楼');click('save');click('save');
 assert.equal(panel.confirmLeave(),false);assert.equal(seen.writes.length,2);
 seen.current=false;win.dispatchEvent(new win.Event('focus'));
 assert.equal(key('label'),null);seen.wait.resolve();await panel.settled();
 assert.equal(key('label'),null);assert.doesNotMatch(main.textContent,/新楼/);
 panel.dispose();panel.dispose();assert.equal(seen.disposed,2);assert.equal(main.textContent,'');
});

test('页面卸载时首次读取失效，过滤列表分页，标签按纯文字承载',async t=>{
 const pending=Promise.withResolvers();
 const f=await fixture(t,seeded(),catalog,pending);
 f.panel.dispose();pending.resolve();await f.panel.ready;assert.equal(f.main.textContent,'');
 const data=seeded();data.types[0].label='<img src=bad>';
 data.assignments=Array.from({length:21},(_,i)=>assignment(String(i)));
 const {main,all,tab,click,action}=await fixture(t,data,[{id:'places',label:'池',records:data.assignments.map(a=>({id:a.recordId,label:'<b>'+a.recordId+'</b>'}))}]);
 assert.equal(main.querySelector('img'),null);assert.match(main.textContent,/<img src=bad>/);
 tab('find');assert.equal(all('[data-type-action=result]').length,20);assert.equal(main.querySelector('b'),null);
 assert.equal(action('prev').disabled,true);click('next');assert.equal(all('[data-type-action=result]').length,1);
 assert.match(action('result').textContent,/<b>20<\/b>/);
});

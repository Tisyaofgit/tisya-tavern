import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {mountBookTables} from '../engine/book-tables-ui.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';
import {createConfiguration} from '../engine/config.mjs';

const table={id:'DLC_LIGHTHOUSE',label:'灯塔',packageId:'harbor.light',version:'1.0.0',fields:[
 {key:'hours',label:'燃时',type:'INTEGER',minimum:0,maximum:12,required:true},
 {key:'keeper',label:'守灯人',type:'TEXT'},
 {key:'balance',label:'余量',type:'NUMBER'},
 {key:'kind',label:'类型',type:'ENUM',enum:['煤油灯','油烛']},
 {key:'lit',label:'亮着',type:'BOOL'},
 {key:'memo',label:'备忘',type:'LONG_TEXT'}
]};
const row={recordId:'east',values:{keeper:'<img src=x>',hours:2,lit:false,balance:0}};
const db={contextKey:'story',revision:5,stamp:'edition',tables:[table]};
function fixture(t,rows=[],changes={}){
 const w=new Window(),root=w.document.createElement('div');
 root.id='tisya-book-tables';w.document.body.append(root);
 const seen={reads:[],writes:[],live:true};
 const service={
  open:async({limit})=>service.read(table.id,{offset:0,limit,query:''}),
  async read(id,page){
   seen.reads.push({id,page});const {query,offset,limit}=page;
   const matching=rows.filter(r=>r.recordId.includes(query));
   return {...db,tableId:id,rows:matching.slice(offset,offset+limit),total:matching.length};
  },
  async commit(input){seen.writes.push(input);if(seen.error)throw seen.error;return db;},
  ...changes
 };
 const ui=mountBookTables(root,{service,current:()=>seen.live});
 t.after(async()=>{ui.dispose();await w.happyDOM.close();});
 const button=text=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
 const click=async text=>{button(text).click();await ui.settled();};
 const field=key=>root.querySelector('[data-book-field="'+key+'"]');
 const set=(node,value)=>{node.value=value;node.dispatchEvent(new w.Event('input',{bubbles:true}));};
 return {w,root,ui,button,click,field,set,seen};
}

test('schema-driven edit preserves zero and false, validates bounds and submits only changed cells',async t=>{
 const {root,ui,seen,field,set,click}=fixture(t,[row]);await ui.ready;
 assert.equal(root.querySelector('img'),null);
 root.querySelector('.tisya-shelf-row').click();await ui.settled();
 assert.equal(field('lit').value,'false');assert.equal(field('balance').value,'0');
 assert.equal(field('keeper').value,'<img src=x>');
 assert.equal(field('kind').options.length,3);assert.equal(field('memo').tagName,'TEXTAREA');
 assert.equal(root.querySelector('[data-book-record]').readOnly,true);
 for(const value of ['','-1','2.5','13']){
  set(field('hours'),value);await click('保存记录');
  assert.match(root.querySelector('[role=status]').textContent,/燃时/);
 }
 assert.equal(seen.writes.length,0);
 set(field('hours'),'0');set(field('keeper'),'');set(field('kind'),'油烛');set(field('memo'),'天亮\n归航');
 await click('保存记录');
 const [{operationId,...submission}]=seen.writes;
 assert.ok(operationId);assert.deepEqual(submission,{contextKey:db.contextKey,expectedRevision:5,stamp:db.stamp,
  changes:[{tableId:table.id,recordId:'east',values:{hours:0,keeper:null,kind:'油烛',memo:'天亮\n归航'}}]});
 assert.match(root.textContent,/已保存记录/);assert.equal(ui.requestLeave().allowed,true);
});

test('create uses stable IDs and one operation on retry, conflict preserves draft and never echoes host error data',async t=>{
 const {root,ui,seen,field,set,click,w}=fixture(t);await ui.ready;
 await click('新建记录');set(field('hours'),'6');set(field('lit'),'false');set(field('balance'),'0.25');
 seen.error=Object.assign(Error('PRIVATE_REQUEST'),{code:'SAVE_CONFLICT'});await click('保存记录');
 assert.doesNotMatch(root.textContent,/PRIVATE_REQUEST/);assert.match(root.textContent,/重新读取/);
 assert.equal(ui.requestLeave().allowed,false);
 w.confirm=()=>false;await click('返回列表');assert.equal(ui.confirmLeave(),false);assert.equal(field('hours').value,'6');
 const first=seen.writes[0],change=first.changes[0];
 assert.ok(change.create);assert.ok(change.recordId);
 assert.deepEqual(change.values,{hours:6,lit:false,balance:0.25});
 seen.error=null;await click('保存记录');assert.deepEqual(first,seen.writes[1]);
});

test('only one page requested, query starts at first page, stale story and late completion clear the view',async t=>{
 const rows=Array.from({length:21},(_,i)=>({recordId:'tower'+i,values:{hours:1}}));
 const {root,ui,seen,set,click,w}=fixture(t,rows);await ui.ready;
 assert.equal(seen.reads.length,1);assert.equal(root.querySelectorAll('.tisya-shelf-row').length,20);
 await click('下一页');assert.equal(seen.reads.at(-1).page.offset,20);
 set(root.querySelector('input[type=search]'),'tower9');await click('查找');
 assert.deepEqual(seen.reads.at(-1),{id:table.id,page:{offset:0,limit:20,query:'tower9'}});
 assert.match(root.textContent,/tower9/);
 seen.live=false;w.dispatchEvent(new w.Event('focus'));
 assert.doesNotMatch(root.textContent,/tower9|harbor.light/);
 const late=Promise.withResolvers(),second=fixture(t,[],{read:()=>late.promise});
 await Promise.resolve();second.ui.dispose();late.resolve({...db,rows:[row],total:1});await second.ui.ready;
 assert.equal(second.root.textContent,'');
});

test('empty directory never invents tables, and a closed book cannot be edited through the static form picker',async t=>{
 const {root,ui,seen,w}=fixture(t,[],{open:async()=>({...db,tables:[]})});await ui.ready;
 assert.match(root.textContent,/资料书/);assert.equal(seen.reads.length,0);ui.dispose();
 const builtIn={id:'base',label:'已有',fields:[]},book={...table,book_owner:'stable'};
 const service={config:createConfiguration({getContext:()=>({extensionSettings:{}}),persist:async()=>true}),
  catalog:async()=>({tables:[book,builtIn]}),latest:()=>null,
  export:async()=>({state:{schema:{[book.id]:book,base:builtIn},tables:{[book.id]:{secret:row},base:{}}}})};
 let opened=false;
 const config=mountMatrixConfiguration(w.document,root,{service,initialTab:'tables',initialTable:book.id,
  initialRecord:'secret',onBookTables:()=>{opened=true;}});
 await config.ready;
 const list=root.querySelector('[aria-label="表单"]');
 assert.equal(list.value,'base');assert.equal(list.options.length,1);assert.doesNotMatch(root.textContent,/DLC_LIGHTHOUSE|secret/);
 const route=[...root.querySelectorAll('button')].find(x=>x.textContent==='玩法表单');
 await route.onclick();assert.equal(opened,true);config.dispose();
});

test('pending commit cannot run twice and a failed post-save refresh leaves no writable stale controls',async t=>{
 let writes=0;
 const release=Promise.withResolvers();
 const {root,ui,click,set,field,button}=fixture(t,[],{
  open:async()=>({...db,tableId:table.id,rows:[],total:0}),
  async commit(){writes++;return release.promise;},
  async read(){throw Error('PRIVATE_DATA');}
 });
 await ui.ready;await click('新建记录');set(field('hours'),'4');
 const save=button('保存记录');save.click();save.click();
 assert.equal(ui.requestLeave().allowed,false);assert.equal(ui.confirmLeave(),false);
 assert.equal(writes,1);release.resolve(db);await ui.settled();
 assert.match(root.textContent,/记录已保存/);assert.doesNotMatch(root.textContent,/PRIVATE_DATA/);
 assert.equal(field('hours'),null);assert.equal(ui.requestLeave().allowed,true);
 save.click();assert.equal(writes,1);
});

test('read-only values are visible without letting a changed control overwrite them',async t=>{
 const {root,ui,field,set,click,seen}=fixture(t,[{...row,readOnly:['hours','memo']}]);
 await ui.ready;root.querySelector('.tisya-shelf-row').click();await ui.settled();
 assert.equal(field('hours').value,'2');
 assert.equal(field('hours').disabled,true);
 assert.equal(field('memo').disabled,true);
 assert.equal(field('keeper').disabled,false);
 set(field('hours'),'9');set(field('keeper'),'晚班');
 await click('保存记录');
 assert.deepEqual(seen.writes[0].changes,[{tableId:table.id,recordId:'east',values:{keeper:'晚班'}}]);
});

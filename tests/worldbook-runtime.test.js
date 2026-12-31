import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {formatProgramEntry} from '../engine/worldbook-program.mjs';
import {compileWorldbooks,deliverWorldbooks} from '../engine/worldbook-runtime.mjs';

const gauge='T_DYN_ENTITY_GAUGES',skills='T_CHAR_SKILLS';
const value=(name,table,recordId,field)=>({name,table,subject:'record',recordId,field,mode:'value'});
const age=value('年龄',gauge,'age','value'),skill=value('武艺',skills,'skill','proficiency');
const define={kind:'define',id:'档案',macros:[age,skill],rules:[
 {id:'幼年',when:{macro:'年龄',compare:'lt',value:'12'}}
]};
const entry=(id,body,when)=>({kind:'entry',id,body,when});
const pick='<%= pick("港口") %>';
const items=[
 {kind:'item',pool:'港口',id:'潮汐',weight:3,body:'潮起'},
 {kind:'item',pool:'港口',id:'钟声',weight:1,body:'钟响'}
];
const native=(rows,name='群岛')=>({name,entries:rows.map(({disable,...row},uid)=>({
 uid,disable,content:formatProgramEntry(row)
}))});
const compile=(rows,definitions)=>compileWorldbooks([native(rows)],definitions);
const messages=[{role:'assistant',uid:1,text:'上回。'}];
// Supply the uint32s consumed by the real dice and weighted selection paths.
function random(t,...sequence){
 const source=t.mock.method(globalThis.crypto,'getRandomValues',array=>{
  for(let i=0;i<array.length;i++){
   assert.ok(sequence.length,'unexpected random draw');
   array[i]=sequence.shift();
  }
  return array;
 });
 return ()=>source.mock.callCount();
}
function workspace(){
 const runtime=new Runtime(),scope={owner_ref:'sample',world_ref:'isles',branch_ref:'a',session_ref:'story'};
 runtime.data.runtime.scope={...scope};
 for(const [table,field,id,n] of [[gauge,'value','age',5],[skills,'proficiency','skill',80]]){
  runtime.registerTable(table,[{key:'name',type:'TEXT'},{key:field,type:'NUMBER'}]);
  runtime.newRecord(table,{name:id,[field]:n},id);
 }
 const snapshot={state:runtime.data,journal:{scope},revision:1,contextKey:'sample'};
 const reads=[],receipts=runtime.data.runtime.receipts;
 function queries(options,source,cell){
  assert.equal(source,snapshot);
  return createWorkspaceQueries({...options,select:async project=>project(source)},spec=>{
   reads.push(spec.field);
   return cell(spec);
  });
 }
 // Only the host persistence boundary is simulated. A retry must read its
 // own previous receipt and cannot ask the transaction to draw a second time.
 async function commit(operation_id,take){
  assert.ok(!Object.hasOwn(receipts,operation_id));
  const result={source:{kind:'worldbook-program'},bookTurn:take()};
  return receipts[operation_id]={operation_id,status:'COMMITTED',result};
 }
 function send(program,options={}){
  reads.length=0;
  return deliverWorldbooks(program,{snapshot,lineage:'branch-a',messages:[],type:'normal',
   queries,commit,current:()=>true,...options});
 }
 return {send,reads,receipts,tables:runtime.data.tables};
}

test('a reusable program switches portraits and skill gates from fresh values, sharing one projection per field',async()=>{
 const {send,reads,tables,receipts}=workspace();
 const program=compile([
  entry('小','孩子 {{年龄}} 岁',{ruleRef:'幼年'}),
  entry('大','少年 <%= macro("年龄") %> 岁',{macro:'年龄',compare:'gte',value:'12'}),
  entry('武','格挡 {{武艺}}',{macro:'武艺',compare:'gte',value:'60'}),define
 ]);
 assert.equal((await send(program)).text,'孩子 5 岁\n\n格挡 80');
 assert.deepEqual(reads,['value','proficiency']);
 tables[gauge].age.values.value=15;
 assert.equal((await send(program)).text,'少年 15 岁\n\n格挡 80');
 tables[skills].skill.values.proficiency=50;
 assert.equal((await send(program)).text,'少年 15 岁');
 assert.deepEqual(reads,['value','proficiency']);
 assert.equal(Object.keys(receipts).length,0);
});

test('weighted pool uses one winner across entries, replays fresh fields and never replaces a disabled winner on retry',async t=>{
 const {send,receipts,tables}=workspace(),draws=random(t,3);
 const rows=[define,entry('主',pick+'、'+pick),entry('旁','远处也有'+pick),
  items[0],{...items[1],body:'钟响 {{年龄}} 次'}];
 const program=compile(rows),first=await send(program);
 assert.equal(first.text,'钟响 5 次、钟响 5 次\n\n远处也有钟响 5 次');
 assert.equal(first.stats.draws,1);
 assert.equal(first.stats.committed,1);
 const saved=JSON.stringify(receipts);
 assert.doesNotMatch(saved,/钟响|年龄|港口|群岛/);
 tables[gauge].age.values.value=15;
 const retry=await send(program,{type:'swipe',messages});
 assert.equal(retry.stats.replayed,1);
 assert.equal(retry.text,'钟响 15 次、钟响 15 次\n\n远处也有钟响 15 次');
 const reduced=compile(rows.map(row=>row.id==='钟声'?{...row,disable:true}:row));
 assert.equal((await send(reduced)).text,'');
 assert.equal((await send(reduced,{messages})).text,'潮起、潮起\n\n远处也有潮起');
 assert.equal(JSON.stringify(receipts),saved);
 assert.equal(draws(),1);
});

test('a chance miss is settled before the pool, persists on retry and the next round can hit the exact threshold',async t=>{
 const {send,receipts}=workspace(),draws=random(t,35_000_000,34_999_999,2);
 const program=compile([{...entry('零','跳过'),chance:0},{...entry('机缘',pick),chance:35},...items]);
 const miss=await send(program);
 assert.equal(miss.text,'');
 assert.equal(miss.stats.draws,1);
 assert.deepEqual(Object.values(receipts)[0].result.bookTurn.picks,[]);
 const retry=await send(program);
 assert.equal(retry.text,'');
 assert.equal(retry.stats.replayed,1);
 assert.equal(draws(),1);
 const hit=await send(program,{messages});
 assert.equal(hit.text,'潮起');
 assert.equal(hit.stats.draws,2);
 assert.equal(draws(),3);
 assert.equal(Object.keys(receipts).length,2);
});

test('preview and swipe cannot originate a draw, while deterministic content stays available',async t=>{
 const {send,receipts}=workspace(),draws=random(t);
 const program=compile([entry('常驻','码头'),entry('风景',pick),...items,{...entry('机缘','船队'),chance:50}]);
 for(const options of [{type:'preview'},{type:'swipe'},{commit:undefined}]){
  const result=await send(program,options);
  assert.equal(result.text,'码头');
  assert.equal(result.stats.committed,0);
 }
 assert.equal(draws(),0);
 assert.equal(Object.keys(receipts).length,0);
});

test('a denied field is unknown even to a negative comparison, cannot render or add pool weight',async t=>{
 const {tables,send,reads}=workspace(),draws=random(t);
 const when={macro:'年龄',compare:'ne',value:'12'};
 const program=compile([define,entry('检查','可见 {{年龄}}'),entry('判断','可知',when),
  entry('事件',pick),items[0],{...items[1],when}]);
 tables.M_ACCESS_RULES={limit:{values:{owner_table:gauge,owner_row_uuid:'age',owner_field:'value',
  permission:'read',audience_kind:'public',decision:'deny',value_state:'known'}}};
 Object.defineProperty(tables[gauge].age.values,'value',{get(){assert.fail('private field read');}});
 const result=await send(program);
 assert.equal(result.text,'潮起');
 assert.equal(result.stats.unknown,2);
 assert.equal(draws(),0);
 assert.deepEqual(reads,['value']);
});

test('a world condition and story dice must both be available, without a second roll or template pass',async t=>{
 const {send,tables}=workspace(),draws=random(t);
 const trigger={name:'侦查',mode:'turn',enabled:true,dice:'2d6-2',target:'8',test:'gte'};
 const config={macros:[value('称呼',skills,'skill','name')],commands:[],templates:[],triggers:[trigger]};
 const program=compile([entry('线索','{{称呼}} 掷出 <%= dice("侦查").total %>',{conditionRef:'harbor'})],{config});
 tables[skills].skill.values.name='{{称呼}} <%= pick("港口") %>';
 const rolls=new Map([['侦查',{faces:[4,6],total:8,modifier:-2,passed:true}]]);
 const projectConditions=(_snapshot,refs)=>{
  assert.deepEqual(refs,['harbor']);
  return new Map([['harbor',{matched:true}]]);
 };
 assert.equal((await send(program,{rolls})).text,'');
 assert.equal((await send(program,{projectConditions})).text,'');
 assert.equal((await send(program,{rolls,projectConditions})).text,'{{称呼}} <%= pick("港口") %> 掷出 8');
 assert.equal(draws(),0);
});

test('sibling books cannot lend private declarations or share a same-named pool, but settle in one transaction',async t=>{
 const {send,receipts}=workspace(),draws=random(t,0,3);
 assert.throws(()=>compileWorldbooks([native([define]),native([entry('用','{{年龄}}')],'别册')]),{code:'BOOK_REFERENCE'});
 const rows=[entry('景',pick),...items];
 const result=await send(compileWorldbooks([native(rows),native(rows,'别册')]));
 assert.equal(result.text,'潮起\n\n钟响');
 assert.equal(result.stats.draws,2);
 assert.equal(draws(),2);
 assert.equal(Object.keys(receipts).length,1);
});

test('a stale workspace or foreign receipt never grants a second draw',async t=>{
 const {send,receipts}=workspace(),draws=random(t,0);
 const program=compile([entry('景',pick),...items]);
 await assert.rejects(send(program,{current:()=>false}),{code:'BOOK_STALE'});
 assert.equal(draws(),0);
 await send(program);
 Object.values(receipts)[0].result.source.kind='workspace';
 await assert.rejects(send(program),{code:'BOOK_STALE'});
 assert.equal(draws(),1);
});

test('a single book can deliver more than the default 16,384 character composition budget after settlement',async t=>{
 const {send}=workspace(),draws=random(t,0);
 const rows=['甲','乙','丙','丁'].map(id=>entry(id,id.repeat(8192)));
 rows[0].chance=50;
 const result=await send(compile(rows));
 assert.equal(result.text.length,32774);
 assert.equal(result.text,rows.map(row=>row.body).join('\n\n'));
 assert.equal(draws(),1);
});

test('oversized joined books and repeated long pool outlets fail before spending a random opportunity',async t=>{
 const {send,receipts}=workspace(),draws=random(t);
 const rows=['甲','乙','丙','丁'].map(id=>entry(id,id.repeat(8192)));
 rows[0].chance=50;
 const together=compileWorldbooks([native(rows),native(rows,'别册')]);
 const expanded=compile([entry('景',pick.repeat(9)),items[0],{...items[1],body:'帆'.repeat(8192)}]);
 for(const program of [together,expanded])await assert.rejects(send(program),{code:'BOOK_LIMIT'});
 assert.equal(draws(),0);
 assert.equal(Object.keys(receipts).length,0);
});

test('different book-local names share one physical read and one projection of the condition service',async()=>{
 const {reads,send}=workspace();
 let calls=0;
 const books=['主册','附册'].map(name=>native([
  {kind:'define',id:'定义',macros:[{...age,name}]},
  entry('人','{{'+name+'}}',{all:[{macro:name,compare:'eq',value:'5'},{conditionRef:'port'}]})
 ],name));
 const result=await send(compileWorldbooks(books),{projectConditions:(_,refs)=>{
  calls++;assert.deepEqual(refs,['port']);return new Map([['port',{matched:true}]]);
 }});
 assert.equal(result.text,'5\n\n5');
 assert.equal(calls,1);assert.deepEqual(reads,['value']);
});

test('unreferenced lists and zero-chance entries do not project their conditions',async()=>{
 const {send,reads}=workspace();
 const hidden={macro:'年龄',compare:'gte',value:'2'};
 const result=await send(compile([define,{...entry('甲','关',hidden),chance:0},{...items[0],when:hidden},entry('乙','开')]));
 assert.equal(result.text,'开');assert.deepEqual(reads,[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {compileWorldbooks,preflightWorldbooks,deliverWorldbooks} from '../engine/worldbook-runtime.mjs';

const table='T_DYN_ENTITY_GAUGES';
const line=(kind,name,body)=>'@'+kind+' '+name+' '+JSON.stringify(body);
const terms=[
 line('dimension','water',{label:'水位',min:0,max:100}),
 line('dimension','load',{label:'负载',min:0,max:100}),
 line('tag','wet',{label:'涨水',aliases:['水涨'],profile:{water:{target:100,radius:100}}}),
 line('tag','busy',{label:'满载',profile:{load:{target:100,radius:100}}}),
 line('tag','warning',{label:'警戒'}),
 line('graph','pier',{label:'栈桥',vertices:['wet','busy'],
  edges:[{from:'busy',to:'wet',weight:-20}],faces:[{of:['wet','busy'],derive:'warning',min:30}]})
];
const point={graph:'栈桥',base:'初读',growth:'增量',offset:'阅读'};
const vector={水涨:{target:80,radius:30,weight:2},满载:{min:10,weight:2}};
const address=(field,recordId='north')=>({table,recordId,subject:'record',field,mode:'value'});
const fields=[line('macro','初读',address('initial')),line('macro','增量',address('change')),line('macro','阅读',address('shift'))];
const entry=(body,when)=>['@entry 港口',...(when?['@when '+JSON.stringify(when)]:[]),'---',body].join('\n');
const program=(defs,...items)=>compileWorldbooks([{name:'临港',entries:[['@define 定义',...terms,...defs].join('\n'),...items]
 .map((content,uid)=>({uid,content:'@tisya/1\n'+content}))}]);
const bind=(name='北岸',recordId='north')=>line('object',name,{model:'港况',table,subject:'record',recordId,
 map:{初读:'initial',增量:'change',阅读:'shift'}});
const gate=macro=>({macro,compare:'gte',value:'75'});
function fixture(){
 const e=new Runtime(),reads=[];
 const row={initial:'{"water":80,"load":75}',change:'{"water":-15,"load":5}',shift:'{"water":-9}',before:80,after:65,
  path:JSON.stringify([0,-30,-15].map((water,i)=>({at:i,growth:{water,load:5}})))};
 e.registerTable(table,Object.entries(row).map(([key,v])=>({key,type:typeof v==='string'?'TEXT':'NUMBER'})));
 e.newRecord(table,row,'north');
 e.newRecord(table,{...row,change:'{"water":0,"load":-70}'},'south');
 const snapshot={state:e.data,contextKey:'synthetic',revision:1};
 const queries=(opts,source,project)=>createWorkspaceQueries({...opts,select:async f=>f(source)},spec=>{
  reads.push(spec.recordId+'/'+spec.field);
  return project(spec);
 });
 function send(plan){
  reads.length=0;
  preflightWorldbooks(plan,snapshot);
  return deliverWorldbooks(plan,{snapshot,queries,current:()=>true,lineage:'a',type:'swipe',messages:[]});
 }
 return {send,reads,tables:e.data.tables,north:e.data.tables[table].north};
}

test('a vector uses only observed vertices and shares its graph across conditions, formulas and EJS',async()=>{
 const f=fixture();
 const locate=(name,more)=>line('locate',name,{...point,...more});
 const plan=program([...fields,locate('适合度',{vector}),locate('现场',{vertex:'wet'}),
  locate('另一个视角',{vertex:'wet',part:'effective'}),locate('精确',{vector:{wet:{target:65,radius:1}}}),
  locate('改权重',{vector:{...vector,满载:{min:10,weight:6}}}),
  line('formula','复验',{base:'适合度',steps:[{op:'add',value:'5'}]})],
  entry('<%= macro("适合度") %> / {{现场}} / {{另一个视角}} / {{精确}} / {{复验}} / {{改权重}}',gate('适合度')));
 const old=structuredClone(f.tables),{text,stats}=await f.send(plan);
 const check=(text,view)=>{
  const cells=text.split(' / ');
  // Match the shared metric without imposing a display precision on it.
  assert.ok(Math.abs(Number(cells.pop())-87.5)<1e-10);
  assert.deepEqual(cells,['75','65',view,'100','80']);
 };
 check(text,'40');
 assert.deepEqual([stats.graphs,stats.graphChecks,stats.graphUnknown,stats.sharedReadings,stats.vectors],[1,1,0,4,3]);
 assert.deepEqual(f.reads.sort(),['north/change','north/initial','north/shift']);
 assert.deepEqual(f.tables,old);
 assert.doesNotMatch(JSON.stringify(stats),/north|water|水涨|适合度|港口|初读|栈桥/);
 f.north.values.shift='{"water":20}';
 check((await f.send(plan)).text,'69');
});

test('a model mounts the same vector on distinct records and can separately compare two columns of each row',async()=>{
 const f=fixture();
 const plan=program([line('model','港况',{parts:[
  {key:'程度',locate:{...point,vector}},
  {key:'现场',locate:{...point,vertex:'涨水'}},
  {key:'差',locate:{comparison:{mode:'offset',weights:{water:1}},values:{水位:'after'},reference:{水位:'before'}}}
 ]}),bind(),bind('南岸','south')],
 entry('{{北岸}} / <%= macro("南岸_程度") %> / {{南岸_现场}}',gate('北岸_程度')));
 const {text,stats}=await f.send(plan);
 assert.equal(text,'75｜65｜-15 / 0 / 80');
 assert.deepEqual([stats.graphChecks,stats.sharedReadings,stats.objects,stats.vectors,stats.comparisons],[2,2,2,1,1]);
 assert.equal(f.reads.length,8);
 assert.ok(!f.reads.includes('south/after'));
 f.tables.M_ACCESS_RULES={block:{values:{owner_table:table,owner_row_uuid:'north',owner_field:'change',
  audience_kind:'public',decision:'deny',value_state:'known',permission:'read'}}};
 const hidden=await f.send(plan);
 assert.equal(hidden.text,'');
 assert.deepEqual([hidden.stats.unknown,hidden.stats.graphUnknown],[1,1]);
 assert.ok(!f.reads.some(k=>k.startsWith('south/')));
});

test('unknown beats zero, foreign or unreadable growth cannot yield an inferred score',async()=>{
 const f=fixture(),read=line('locate','程度',{...point,vector}),body=entry('{{程度}}');
 const plan=program([...fields,read],body);
 assert.equal((await f.send(plan)).text,'75');
 f.north.values.change='{"load":-75}';
 const missing=await f.send(plan);
 assert.equal(missing.text,'');
 assert.deepEqual([missing.stats.unresolved,missing.stats.graphChecks],[1,1]);
 f.north.values.change='{"load":-75,"water":0}';
 assert.equal((await f.send(plan)).text,'0');
 f.north.states.initial='unknown';
 assert.equal((await f.send(plan)).text,'');
 f.north.states.initial='known';
 const mixed=program([fields[0],line('macro','增量',address('change','south')),fields[2],read],body);
 assert.equal((await f.send(mixed)).text,'');
});

test('a time series uses its last actual frame, never its maximum or an earlier value for a missing vertex',async()=>{
 const f=fixture(),history={graph:'pier',base:'初读',history:'时点'};
 const plan=program([fields[0],line('macro','时点',address('path')),
  line('locate','程度',{...history,vector}),line('locate','末次',{...history,vertex:'wet'})],
 entry('{{程度}} / {{末次}}'));
 const result=await f.send(plan);
 assert.equal(result.text,'75 / 65');
 assert.deepEqual([result.stats.graphChecks,result.stats.sharedReadings],[1,1]);
 const path=JSON.parse(f.north.values.path);
 delete path.at(-1).growth.water;
 f.north.values.path=JSON.stringify(path);
 assert.equal((await f.send(plan)).text,'');
});

test('invalid vector names, profiles, mixed selectors and cross-record searches fail before a request',()=>{
 const bad=[...[
  null,[],{}, {warning:{min:1}},{警戒:{min:0}},{未登记:{min:1}},{克制:{min:10}},
  {wet:{min:10},水涨:{min:15}},{wet:{target:80}},{wet:{min:-1}},{wet:{max:101}},
  {wet:{min:1,weight:0}},{wet:{min:1,run:'x'}}
 ].map(vector=>({vector})),{vector,part:'model'},{vector,vertex:'wet'},{vector,channels:[]}];
 for(const spec of bad){
  const locate={...point,...spec};
  assert.throws(()=>program([...fields,line('locate','无效',locate)]),{code:'BOOK_DECLARATION'});
  assert.throws(()=>program([line('model','港况',{parts:[{key:'无效',locate}]}),bind()]),{code:'BOOK_DECLARATION'});
 }
 const locate={comparison:{mode:'similarity',weights:{water:1}},reference:{water:'before'},candidates:{甲:{water:'after'}}};
 assert.throws(()=>program([line('model','港况',{parts:[{key:'排序',locate}]})]),{code:'BOOK_DECLARATION'});
});

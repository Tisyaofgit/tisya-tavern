import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {compileWorldbooks,deliverWorldbooks,preflightWorldbooks,readObjectValues} from '../engine/worldbook-runtime.mjs';
import {registerBookReceipt} from '../engine/worldbook-registry.mjs';
import {parseProgramEntry,formatProgramEntry} from '../engine/worldbook-program.mjs';

const line=(kind,id,spec)=>'@'+kind+' '+id+' '+JSON.stringify(spec);
const model=(name,parts,extra)=>line('model',name,{parts,...extra});
const field=(key,name,extra)=>({key,field:name,...extra});
const mount=(id,model,table,recordId,extra)=>line('object',id,{model,table,subject:'record',recordId,...extra});
const pack=(name,...deps)=>line('package',name,{version:'1.0.0',dependencies:deps.map(id=>({id,range:'*'}))});
const entry=(text,when)=>['@entry 输出',...(when?['@when '+JSON.stringify(when)]:[]),'---',text].join('\n');
const book=(name,defs,...items)=>({name,entries:[['@define 定义',...defs].join('\n'),...items]
 .map((content,uid)=>({uid,content:'@tisya/1\n'+content}))});
const identity=model('标识',[field('称呼','name',{required:true})]);
const graph=(key,vertex)=>({key,locate:{graph:'取舍',base:'origin',growth:'growth',...(vertex?{vertex}:{})}});
const gate='T_DYN_ENTITY_GAUGES',actor='T_CHAR_DOSSIER',place='T_STATIC_PLACES';
function fixture(engine=new Runtime()){
 const reads=[];
 const snapshot={state:engine.data,contextKey:'synthetic',revision:1};
 function add(table,rows,fields={}){
  const examples=new Map(Object.values(rows).flatMap(Object.entries));
  engine.registerTable(table,[...examples].map(([key,v])=>({key,type:typeof v==='string'?'TEXT':typeof v==='boolean'?'BOOL':'NUMBER',...fields[key]})));
  for(const [id,values] of Object.entries(rows))engine.newRecord(table,values,id);
 }
 const queries=(opts,source,project)=>createWorkspaceQueries({...opts,select:async f=>f(source)},spec=>{
  reads.push([spec.tableId,spec.recordId,spec.field]);return project(spec);
 });
 function commit(id,draw){
  const r=engine.transaction(id,{id},()=>({source:{kind:'worldbook-program'},bookTurn:registerBookReceipt(engine.data.runtime,id,draw())}));
  assert.equal(r.status,'COMMITTED');return r;
 }
 async function send(input,options={}){
  reads.length=0;
  const program=Array.isArray(input)?compileWorldbooks(input):input;
  preflightWorldbooks(program,snapshot);
  return deliverWorldbooks(program,{snapshot,queries,current:()=>true,commit,lineage:'a',type:'normal',messages:[],...options});
 }
 const read=(program,requests)=>readObjectValues(program,requests,{snapshot,current:()=>true,queries});
 return {engine,reads,send,add,read};
}

test('one reusable definition selects separate fields, types and names on a person and a place',async()=>{
 const f=fixture();
 f.add(actor,{owner:{name:'小满',value_priorities:'留路',mask_presentation:'不声张'}});
 f.add(place,{bank:{name:'南滩',fixed_layout:'栈桥',macro_region:'河湾'}});
 const source=book('共用',[pack('common'),identity,model('外观',[field('呈现','shown')],{include:['标识']})]);
 const left=book('甲',[pack('left','common'),model('甲型',[],{include:['外观']})]);
 const right=book('乙',[pack('right','common'),model('乙型',[field('补充','more')],{include:['外观']})]);
 const both=book('合用',[pack('both','left','right'),model('合并',[],{include:['甲型','乙型'],separator:' / '}),
  mount('守门','合并',actor,'owner',{map:{shown:'mask_presentation',more:'value_priorities'}}),
  mount('渡口','合并',place,'bank',{map:{shown:'fixed_layout',more:'macro_region'},take:['呈现','称呼']})
 ],entry('{{守门}}、{{渡口}}'));
 const {text,stats}=await f.send([both,left,right,source]);
 assert.equal(text,'小满 / 不声张 / 留路、南滩 / 栈桥');
 assert.deepEqual([stats.models,stats.objects,stats.objectParts],[5,2,5]);
 assert.equal(f.reads.length,5);
 assert.ok(!f.reads.some(r=>r[2]==='macro_region'));
});

test('alternating two subjects never evicts the first measurement or shares a private operand as a macro',async()=>{
 const f=fixture(),data=(a,b)=>({origin:JSON.stringify({自持:a,纵意:b}),growth:'{"自持":0,"纵意":0}'});
 f.add(gate,{one:data(10,85),two:data(70,15)});
 const defs=[model('一图',[graph('左','克制'),graph('右','放纵')]),mount('甲','一图',gate,'one'),mount('乙','一图',gate,'two')];
 const {text,stats}=await f.send([book('双图',defs,entry('{{甲_左}} {{乙_左}} {{甲_右}} {{乙_右}}'))]);
 assert.equal(text,'10 70 85 15');
 assert.deepEqual([f.reads.length,stats.graphChecks,stats.sharedReadings],[4,2,2]);
 for(const name of ['origin','甲_origin','growth'])assert.throws(()=>compileWorldbooks([book('图',defs,entry('{{'+name+'}}'))]),{code:'BOOK_REFERENCE'});
});

test('authorized form, field expression, graph gate, state and numeric projection reuse a single physical read',async()=>{
 const f=fixture();
 f.add(gate,{one:{name:'甲',value:3,extra:'{{旁人}}',origin:'{"自持":70,"纵意":10}',growth:'{"自持":10,"纵意":0}'}});
 const src=book('嵌套',[
  line('form','一览',{table:gate,separator:'，',columns:[{key:'name',expression:'{x}'},{key:'value',expression:'{x}格'}]}),
  model('组合',[{key:'简表',form:'一览'},field('余量','value',{format:'一览'}),field('原值','value'),graph('分','克制'),field('备注','extra')]),
  mount('目标','组合',gate,'one'),
  line('formula','剩余',{base:'目标_分',steps:[{op:'subtract',macro:'目标_原值'}]}),
  line('state','阶段',{initial:'等待',transitions:[{from:'等待',to:'已开',when:{macro:'剩余',compare:'gte',value:'77'}}]})
 ],entry('{{目标}} / {{阶段}} / {{剩余}}',{macro:'目标_分',compare:'gte',value:'80'}));
 const program=compileWorldbooks([src]);
 const {text,stats}=await f.send(program);
 assert.equal(text,'甲，3格｜3格｜3｜80｜{{旁人}} / 已开 / 77');
 assert.equal(stats.graphChecks,1);
 assert.deepEqual(f.reads.map(r=>r[2]).sort(),['extra','growth','name','origin','value']);
 const row=f.engine.data.tables[gate].one;
 row.states.growth='unknown';
 assert.equal((await f.send(program)).text,'');
 assert.ok(!f.reads.some(r=>r[2]==='extra'));
});

test('a part follows only a readable, typed REF from the selected root and respects its type requirement',async()=>{
 const f=fixture();
 f.add(place,{other:{name:'南岸'},home:{name:'北堤'}});
 f.add(gate,{one:{name:'水位',home_ref:'home'},two:{name:'潮差',home_ref:'other'}},{home_ref:{type:'REF',ref:place}});
 const defs=[line('type','站点',{label:'站点',parents:[],capabilities:['水文']}),
  line('assignment','站号',{table:gate,recordId:'one',types:['站点']}),
  model('测站',[field('称呼','name'),field('位置','name',{via:{table:place,field:'home_ref'}})])];
 const one=mount('甲','测站',gate,'one',{requires:{capabilities:['水文']}});
 const two=mount('乙','测站',gate,'two',{requires:{capabilities:['水文']}});
 const program=compileWorldbooks([book('水文',[...defs,one,two],entry('{{甲}}'),'@entry 另一处\n---\n{{乙}}')]);
 assert.equal((await f.send(program)).text,'水位｜北堤');
 assert.ok(f.reads.every(r=>!['two','other'].includes(r[1])));
 f.engine.data.tables[gate].one.states.home_ref='unknown';
 assert.equal((await f.send(program)).text,'水位');
 assert.ok(!f.reads.some(r=>r[0]===place));
});

test('only requested parts reach the dispatcher, with no writes on a pure preview or stale work',async()=>{
 const f=fixture(),fields=Array.from({length:12},(_,i)=>field('槽'+i,'p'+i));
 f.add(gate,{one:Object.fromEntries(fields.map(({field},i)=>[field,i]))});
 const modelRow=model('组合',fields);
 const source=text=>book('底座',[modelRow,mount('甲','组合',gate,'one')],entry(text));
 const initial=structuredClone(f.engine.data);
 assert.equal((await f.send([source('{{甲_槽0}} {{甲_槽0}}')])).text,'0 0');
 assert.equal(f.reads.length,1);
 const result=await f.send([source('{{甲}}')],{type:'preview'});
 assert.equal(result.text,fields.map((_,i)=>i).join('｜'));
 assert.equal(f.reads.length,12);
 assert.deepEqual(f.engine.data,initial);
 await assert.rejects(f.send([source('{{甲}}')],{current:()=>false}),{code:'BOOK_STALE'});
 assert.equal(f.reads.length,0);
 assert.deepEqual(f.engine.data,initial);
});

test('bad, ambiguous and undeclared models fail at assembly including dormant declarations',()=>{
 const m=mount('本人','标识',gate,'one');
 const rejects=(defs,code='BOOK_MODEL')=>assert.throws(()=>compileWorldbooks([book('错',defs)]),{code});
 for(const defs of [
  [m],[identity,mount('本人','标识',gate,'one',{take:[]})],
  [identity,mount('本人','标识',gate,'one',{take:['称呼','称呼']})],
  [identity,mount('本人','标识',gate,'one',{take:['不存在']})],
  [identity,mount('本人','标识',gate,'one',{map:{other:'secret'}})],
  [identity,mount('本人','标识',gate,'one',{subject:'matching'})],
  [model('甲',[],{include:['乙']}),model('乙',[],{include:['甲']})],
  [model('甲',[]),m],[model('甲',[field('名','name'),field('名','name')])],
  [identity,model('甲',[field('称呼','another')],{include:['标识']})],
  [model('甲',[field('名','name',{label:'{{其他}}'})])],
  [model('甲',[field('名','name',{recordId:'someone'})])],
  [model('甲',[field('名','name',{via:{table:'x',field:'a',recordId:'other'}})])],
  [model('甲',[field('名','name',{required:'true'})])],
  [model('甲',[{key:'名',field:'name',form:'简表'}])],
  [model('甲',[{key:'名',field:'name',extra:'secret'}])],
  [model('甲',[field('名','name')],{separator:'<%= macro("旁人") %>'})]
 ])rejects(defs);
 rejects([identity,m,line('macro','本人_称呼',{mode:'value',table:gate,subject:'record',recordId:'one',field:'name'})],'BOOK_CONFLICT');
 rejects([identity,m,line('macro','本人',{mode:'value',table:gate,subject:'record',recordId:'one',field:'value'})],'BOOK_CONFLICT');
 rejects([identity,mount('本人','标识','DLC_PRIVATE','one')],'BOOK_REFERENCE');
 assert.throws(()=>compileWorldbooks([book('私有',[pack('private'),identity]),book('读',[pack('read'),m])]),{code:'BOOK_MODEL'});
 const outside=book('补漏',[pack('outsider','private'),identity]);
 assert.throws(()=>compileWorldbooks([outside,book('私有',[pack('private'),m])]),{code:'BOOK_MODEL'});
});

test('bound objects and their parts share the callable namespace, including dormant commands',()=>{
 const config={macros:[],commands:[{name:'甲',table:gate,recordId:'one',field:'value',op:'add',value:'1'}],templates:[]};
 const input=book('表',[identity,mount('甲','标识',gate,'one')]);
 assert.throws(()=>compileWorldbooks([input],{config}),{code:'BOOK_CONFLICT'});
});

test('the importable fog book reuses atoms, an ordered model and one graph on two differently shaped tables',async()=>{
 const data=JSON.parse(readFileSync(new URL('../examples/fog.worldbook.json',import.meta.url),'utf8'));
 const source={name:'雾中声光',entries:Object.values(data.entries)};
 for(const item of source.entries){
  const row=parseProgramEntry(item);
  assert.deepEqual(parseProgramEntry({content:formatProgramEntry(row)}),row);
 }
 const f=fixture(),program=compileWorldbooks([source]);
 for(const [table,spec] of program.tables){
  f.engine.registerTable(table,spec.fields);
  Object.assign(f.engine.data.schema[table],{book_owner:spec.book_owner,prompt_omit:true});
 }
 assert.equal((await f.send(program)).text,'');
 f.engine.newRecord('DLC_FOG_WALK',{name:'小满',berth:'西堤',sound:10,light:0,sound_delta:50,light_delta:0},'guest');
 f.engine.newRecord('DLC_FOG_LIGHT',{plate:'三号灯',berth:'东堤',sound:0,light:95,sound_delta:0,light_delta:-60,remaining_power:0},'east');
 const result=await f.send(program);
 assert.equal(result.text,'小满｜在西堤｜0–100｜声响10→60、亮光0\n\n三号灯｜在东堤｜0–100｜声响0、亮光95→35｜余量0');
 assert.deepEqual([result.stats.models,result.stats.objects,result.stats.objectParts,result.stats.graphChecks],[2,2,7,2]);
 assert.equal(f.reads.length,13);
 assert.ok(!f.reads.some(([table,,key])=>table==='DLC_FOG_WALK'&&key==='remaining_power'));
 assert.ok(!JSON.stringify(result.stats).includes('小满'));
 assert.equal((await f.send([])).text,'');
 assert.equal((await f.send(program)).text,result.text);
});

test('a public presentation survives a switch of viewer while another subject’s anchors and private beliefs vanish',async()=>{
 const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
 const e=new Runtime(initializeState(catalog,{branch_ref:'main'})),f=fixture(e);
 e.newRecord(actor,{name:'阿岑',mask_presentation:'沉默',value_priorities:'只顾来路',
  persona_coordinates_json:'{"自持":82,"纵意":37}',coordinate_growth_json:'{"自持":-10,"纵意":8}'},'c');
 e.newRecord(actor,{name:'熟人'},'b');
 e.newRecord('T_DYN_COGNITION',{name:'私人',subject_ref:'c',epistemic_level:'K1',subjective_belief:'别让他听见'},'opinion');
 const source=book('投影',[identity,
  model('轮廓',[field('表现','mask_presentation'),field('原则','value_priorities'),graph('内在')],{include:['标识']}),
  mount('同行','轮廓',actor,'c',{map:{origin:'persona_coordinates_json',growth:'coordinate_growth_json'}}),
  model('看法',[field('信念','subjective_belief')]),mount('误读','看法','T_DYN_COGNITION','opinion')
 ],entry('{{同行}}'),'@entry 私人\n---\n{{误读}}');
 const program=compileWorldbooks([source]);
 async function read(audience){
  e.data.runtime.scope={...e.data.runtime.scope,audience,subject_ref:'b'};
  return (await f.send(program)).text;
 }
 const first=await read('reader');
 assert.equal(first,'阿岑｜沉默｜只顾来路｜0–100｜克制82→72、放纵37→45');
 assert.equal(await read('character'),'阿岑｜沉默');
 assert.equal(await read('reader'),first);
});

test('a registered tag on an object can guide an entry without revealing the tag list or treating unknown as absence',async()=>{
 const f=fixture();
 f.add(gate,{one:{marks:'["都市"]',name:'西站'}});
 const data=[model('类别',[field('名称','name'),{key:'强度',locate:{tag:'现代都市',from:'marks',channels:['setting']}}]),
  mount('去处','类别',gate,'one')];
 const input=book('标签',data,
  '@entry 甲\n@guide {"via":"去处_强度","channel":"setting"}\n---\n{{去处_名称}}',
  '@entry 乙\n@guide {"via":"去处_强度","channel":"aesthetic"}\n---\n不可见',
  '@entry 丙\n@when {"macro":"去处_强度","compare":"eq","value":"0"}\n---\n空清单');
 const compiled=compileWorldbooks([input]);
 assert.equal((await f.send(compiled)).text,'西站');
 assert.deepEqual(f.reads.map(r=>r[2]),['marks','name']);
 f.engine.data.tables[gate].one.values.marks='[]';
 assert.equal((await f.send(compiled)).text,'空清单');
 f.engine.data.tables[gate].one.states.marks='unknown';
 assert.equal((await f.send(compiled)).text,'');
 assert.deepEqual(f.reads.map(r=>r[2]),['marks']);
});

test('tool selection and EJS use the same observed vector while a named shift stays separate',async()=>{
 const f=fixture();
 f.add(gate,{one:{origin:'{"自持":50,"纵意":10}',growth:'{"自持":20,"纵意":0}',bias:'{"自持":-15,"纵意":0}',
  name:'甲｜{{不执行}}',flag:false,empty:0}});
 const point={graph:'取舍',base:'origin',growth:'growth',offset:'bias'};
 const defs=[model('模板',[field('名','name'),field('开','flag'),field('量','empty'),
  {key:'匹配',locate:{...point,vector:{克制:{target:80,radius:40}}}},
  {key:'偏移',locate:{...point,vertex:'克制',part:'shift'}}]),mount('灯','模板',gate,'one'),
  line('macro','未导出',{table:gate,recordId:'one',subject:'record',field:'name',mode:'value'})];
 const program=compileWorldbooks([book('灯群',defs,entry('<%= macro("灯_匹配") %> / {{灯_偏移}}',{macro:'灯_匹配',compare:'gte',value:'70'}))]);
 const requests=['灯_开','灯_名','灯_量','灯_匹配','灯_偏移','灯_匹配','未导出','灯_bias'].map(name=>({book:'灯群',name}));
 assert.deepEqual(await f.read(program,requests),[false,'甲｜{{不执行}}',0,75,-15,75,null,null]);
 assert.equal(f.reads.length,6);
 assert.equal((await f.send(program)).text,'75 / -15');
 f.engine.data.tables[gate].one.values.growth='{"自持":0,"纵意":0}';
 assert.deepEqual(await f.read(program,requests.slice(3,5)),[25,-15]);
 assert.equal((await f.send(program)).text,'');
});

test('independent long tool results keep separate budgets while a single large model remains bounded',async()=>{
 const f=fixture(),left='甲'.repeat(34000),right='乙'.repeat(34000);
 f.add(gate,{one:{left,right}},{left:{type:'LONG_TEXT'},right:{type:'LONG_TEXT'}});
 const p=compileWorldbooks([book('大册',[model('两篇',[field('上','left'),field('下','right')]),mount('原稿','两篇',gate,'one')])]);
 const read=(...names)=>f.read(p,names.map(name=>({book:'大册',name})));
 assert.deepEqual((await read('原稿_上','原稿_下')).map(s=>s.length),[34000,34000]);
 await assert.rejects(read('原稿'),{code:'COMPOSITION_BUDGET'});
});

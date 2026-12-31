import test from 'node:test';
import assert from 'node:assert/strict';
import {formatProgramEntry,isProgramEntry,parseProgramEntry,parseWorldbookProgram} from '../engine/worldbook-program.mjs';
import {checkProgram,parseRecordTemplate} from '../engine/record-macros.mjs';

const program=(header,body)=>'@tisya/1\n'+header+(body===undefined?'':'\n---\n'+body);
const row=(header,body)=>parseProgramEntry({content:program(header,body)});
const book=(...contents)=>({name:'PRIVATE_BOOK',entries:contents.map((c,uid)=>({uid,...(typeof c==='string'?{content:c}:c)}))});
const read=(...contents)=>parseWorldbookProgram(book(...contents));
const rejects=(fn,code,line)=>assert.throws(fn,error=>{
 assert.equal(error.code,'BOOK_'+code);
 assert.deepEqual(error.details,{line});
 assert.doesNotMatch(JSON.stringify(error),/PRIVATE/);
 return true;
});

test('first line reserves programs independent of native enablement, without treating quoted examples as programs',()=>{
 for(const content of [null,undefined,'','剧情\n@tisya/1','\n@tisya/1','这里的 @tisya/1 是示例']){
  assert.equal(isProgramEntry({content}),false);
  assert.equal(parseProgramEntry({content}),null);
 }
 for(const content of ['@tisya','@tisya/2','\uFEFF  @tisya/1 trailing',' @TISYA/1','@tisyaX/1']){
  assert.equal(isProgramEntry({content}),true);
  rejects(()=>read(content),'VERSION',1);
  assert.equal(read({content,disable:true}).entries.length,0);
 }
});

test('one book projects only enabled entries, registers dormant items and supports forward references',()=>{
 const choice={all:[{macro:'年龄',compare:'lt',value:'12'}]};
 const input=book(
  '原生条目',
  program('@entry 场景\n@chance 35.5','清单 · <%= pick("港口") %>！'),
  program('@entry 孩子\n@when {"ruleRef":"幼年"}\n@order -2','还在换牙。'),
  program('@entry 同序','傍晚。'),
  program('@item 港口 潮汐\n@weight 7\n@when '+JSON.stringify(choice),'海水涨了。'),
  program('@item 港口 船钟','响了 {{年龄}} 声。'),
  program('@define 年龄档\n@macro 年龄 {"table":"T_DYN_ENTITY_GAUGES","recordId":"age","field":"value","subject":"record","mode":"value"}\n@rule 幼年 '+JSON.stringify(choice)),
  {content:program('@entry 跳过','PRIVATE_TEXT'),disable:true}
 );
 const saved=structuredClone(input),out=parseWorldbookProgram(input);
 assert.deepEqual(input,saved);
 assert.equal(out.name,input.name);
 assert.equal(out.definitions,1);
 assert.deepEqual(out.entries.map(({id})=>id),['孩子','场景','同序']);
 assert.deepEqual(out.entries[0],{id:'孩子',uid:2,order:-2,chance:100,when:{ruleRef:'幼年'},parts:[{text:'还在换牙。'}]});
 assert.deepEqual(out.entries[1],{id:'场景',uid:1,order:0,chance:35.5,parts:[{text:'清单 · '},{pool:'港口'},{text:'！'}]});
 assert.deepEqual(out.pools,new Map([['港口',[
  {id:'潮汐',uid:4,weight:7,when:choice,parts:[{text:'海水涨了。'}]},
  {id:'船钟',uid:5,weight:1,parts:[{text:'响了 {{年龄}} 声。'}]}
 ]]]));
 assert.deepEqual(out.rules,[{id:'幼年',name:'幼年',when:choice}]);
 assert.deepEqual(out.macros,[{name:'年龄',table:'T_DYN_ENTITY_GAUGES',recordId:'age',field:'value',subject:'record',mode:'value'}]);
 assert.doesNotThrow(()=>checkProgram({macros:out.macros,rules:out.rules,commands:[],templates:[]}));
});

test('single-line declarations leave CRLF prose, literal JSON, escaped braces, repeated draws and dice references intact',()=>{
 const first='  一\r\n  {{名}} { 而且 }\r\n{"x":{"y":1}} \\{例\\}\r\n<%= dice("检定").total %>',
  last='  <%= macro("名") %> \r\n---\r\n@order 8\r\n',
  body=first+'<%= pick("池") %><%=pick( \'池\' )%>'+last;
 const entry='\uFEFF  @tisya/1 \r\n@entry 样式\r\n@chance 0\r\n --- \t\r\n'+body;
 assert.equal(parseProgramEntry({content:entry}).body,body);
 const [compiled]=read(entry,program('@item 池 a','甲')).entries;
 assert.equal(compiled.chance,0);
 assert.deepEqual(compiled.parts,[{text:first},{pool:'池'},{pool:'池'},{text:last}]);
 const tokens=parseRecordTemplate(first,{allowLiteral:true});
 assert.deepEqual([...tokens.names],['名']);
 assert.equal(tokens.rolls.get('检定.合计').name,'检定');
});

test('form editing round-trips every kind and does not interpolate the authored template',()=>{
 for(const source of [
  program('@define 规则\n@macro 名 {"mode":"value","field":"name","subject":"scene","table":"T_STATIC_PLACES"}\n@rule 在港 {"macro":"名","value":"港","compare":"eq"}'),
  program('@entry 事件\n@when {"ruleRef":"在港"}\n@chance 50.125\n@order -5',' 前文 \n<%= pick("地点") %> '),
  program('@item 地点 一\n@weight 25','\r\n{{名}}\n'),
  program('@entry 候选','<%= dice("检定").faces %>')
 ]){
  const data=parseProgramEntry({content:source}),original=structuredClone(data);
  const text=formatProgramEntry(data);
  assert.deepEqual(data,original);
  assert.deepEqual(parseProgramEntry({content:text}),data);
  assert.equal(formatProgramEntry(parseProgramEntry({content:text})),text);
 }
 assert.deepEqual(parseProgramEntry({content:formatProgramEntry({kind:'entry',id:'甲',body:'乙'})}),
  {kind:'entry',id:'甲',body:'乙',order:0,chance:100,macros:[],rules:[]});
});

test('unknown, misplaced or duplicate headers never alter a valid body or expose a submitted identifier',()=>{
 for(const head of ['@entry','@item x','@unknown PRIVATE','@entry 莫 余','@define a b','@entry constructor'])
  rejects(()=>row(head,'内容'),'HEADER',2);
 for(const head of ['@entry a\n@weight 3','@item p a\n@chance 20','@define a\n@when {}','@item p a\n@order -1','@entry a\n@command 授权'])
  rejects(()=>row(head,'内容'),'HEADER',3);
 for(const field of ['@order 2','@chance 50','@when {"ruleRef":"r"}','@macro a {"mode":"value"}','@rule x {"ruleRef":"y"}'])
  rejects(()=>row('@entry a\n'+field+'\n'+field,'原文'),'DUPLICATE',4);
 rejects(()=>row('@entry a'),'BODY',3);
 rejects(()=>row('@item p a','   \n '),'BODY',4);
 rejects(()=>row('@define a'),'HEADER',2);
 rejects(()=>row('@define a\n@rule b {"ruleRef":"c"}','PRIVATE'),'BODY',5);
});

test('invalid JSON and poisoned input produce only fixed diagnostics',()=>{
 for(const json of ['{"PRIVATE":','[]','false','{}','{"key":1e999}','{"key":{"__proto__":"PRIVATE"}}','{"constructor":null}'])
  rejects(()=>row('@entry a\n@when '+json,'好'),'DATA',3);
 rejects(()=>row('@define a\n@macro 名 {"name":"PRIVATE","mode":"value"}'),'DATA',3);
 rejects(()=>formatProgramEntry({kind:'entry',id:'PRIVATE\n@chance 10',body:'字'}),'HEADER',2);
 rejects(()=>formatProgramEntry({kind:'entry',id:'甲',body:'字',extra:true}),'HEADER',2);
 rejects(()=>formatProgramEntry({kind:'entry',id:'甲',body:'字',chance:'1\n@order 2'}),'NUMBER',3);
 const cyclic={};cyclic.any=[cyclic];
 rejects(()=>formatProgramEntry({kind:'entry',id:'甲',when:cyclic,body:'字'}),'DATA',3);
});

test('only closed, read-only macro and dice references are valid',()=>{
 for(const expr of [
  '<% PRIVATE() %>', '<%- x %>', '<%= macro("x").value %>', '<%= macro(dynamic) %>',
  '<%= dice("PRIVATE") %>','<%=pick("池").name%>','<%= pick("池"); %>','<%=', '%>',
  '{{}}','{{PRIVATE(', '{{ 量 }}','{{名.unknown}}'
 ])rejects(()=>row('@entry a','第一行\r\n第二行\n'+expr),'TEMPLATE',6);
 rejects(()=>row('@item p a','<%=pick("p")%>'),'TEMPLATE',4);
});

test('forward references to absent or disabled pools, conflicting native gates and book-level duplicates fail as a unit',()=>{
 const outlet=program('@entry a','第一句\n<%= pick("PRIVATE池") %>'),item=program('@item PRIVATE池 b','台词');
 assert.ok(parseProgramEntry({content:outlet}));
 rejects(()=>read(outlet),'POOL',5);
 rejects(()=>read(outlet,{disable:true,content:item}),'POOL',5);
 const dual={content:item,extensions:{tisyaWorldbook:{condition:{mode:'external'}}}};
 rejects(()=>read(dual),'EXTERNAL',1);
 assert.equal(parseProgramEntry(dual).id,'b');
 rejects(()=>read(outlet,item,program('@entry b','重复')),'DUPLICATE',2);
 rejects(()=>read(item,{uid:0,content:outlet}),'DUPLICATE',1);
 for(const def of ['@macro a {"mode":"value"}','@rule a {"ruleRef":"r"}'])
  rejects(()=>read(program('@define one\n'+def),program('@define two\n'+def)),'DUPLICATE',3);
});

test('probability, ordering, item weight and source limits reject out-of-contract data early',()=>{
 for(const n of ['-1','-0.1','100.1','-Infinity','1/2','0x64','20%','10 20','0.0000001','100.0000001'])
  rejects(()=>row('@entry a\n@chance '+n,'文'),'NUMBER',3);
 for(const chance of [0,0.000001,0.000011,35.123456,99.999999,100]){
  const content=formatProgramEntry({kind:'entry',id:'港',body:'文',chance});
  assert.ok(content.includes('@chance '+chance+'\n'));
  assert.equal(parseProgramEntry({content}).chance,chance);
 }
 rejects(()=>formatProgramEntry({kind:'entry',id:'港',body:'文',chance:1e-7}),'NUMBER',3);
 for(const n of ['0','1.1','-1','1000001','NaN'])
  rejects(()=>row('@item pool a\n@weight '+n,'文'),'NUMBER',3);
 for(const n of ['0.2','-1000001','1e3'])
  rejects(()=>row('@entry a\n@order '+n,'文'),'NUMBER',3);
 assert.equal(row('@item pool a\n@weight 1000000','文').weight,1000000);
 rejects(()=>row('@entry a','字'.repeat(8193)),'LIMIT',4);
 rejects(()=>row('@entry a','字'.repeat(32769)),'LIMIT',1);
 rejects(()=>row('@entry a','<%= pick("池") %>'.repeat(33)),'LIMIT',4);
 rejects(()=>read(...Array.from({length:129},(_,i)=>program('@entry a'+i,'字'))),'LIMIT',1);
 rejects(()=>read(...Array.from({length:32},(_,i)=>program('@entry a'+i,'字'.repeat(8192)))),'LIMIT',1);
});

test('整段 chance 编译为同一个概率判断，保留条件、正文换行和清单插值',()=>{
 const inner='\r\n港口传来一阵骚动。<%= pick("港口见闻") %>\r\n',
  head='@entry 港口偶遇\n@when {"conditionRef":"港口"}',item=program('@item 港口见闻 空船','空船入港。'),
  wrapped='  \n<% if ( chance( 35.000 ) ) { %>'+inner+'<% } %>\r\n ';
 const value=row(head,wrapped);
 assert.equal(value.chance,35);
 assert.equal(value.body,inner);
 assert.deepEqual(read(program(head,wrapped),item),read(program(head+'\n@chance 35',inner),item));
 const formatted=formatProgramEntry(value);
 assert.doesNotMatch(formatted,/@chance/);
 assert(formatted.endsWith(wrapped));
 assert.deepEqual(parseProgramEntry({content:formatted}),value);
 assert(formatProgramEntry({...value,chance:100}).endsWith(wrapped.replace('35.000','100')));
 assert(formatProgramEntry({...value,chance:0,body:'新文'}).endsWith(wrapped.replace('35.000','0').replace(inner,'新文')));
 rejects(()=>read(program(head,wrapped)),'POOL',7);
});

test('表单默认 100 允许粘贴概率正文，显式概率冲突或非法分支在编译前拒绝',()=>{
 const cond=n=>'<%if(chance('+n+')){%>见闻<%}%>';
 for(const chance of [0,0.000001,35.123456,100]){
  const template={kind:'entry',id:'事件',chance:100,body:cond(chance)};
  const content=formatProgramEntry(template);
  assert.doesNotMatch(content,/@chance/);assert.equal(parseProgramEntry({content}).chance,chance);
 }
 for(const value of ['-1','0.0000001','100.000001','101','1e2','1/2','PRIVATE'])
  rejects(()=>row('@entry 见闻',cond(value)),'NUMBER',4);
 for(const n of ['35','100'])
  rejects(()=>row('@entry 见闻\n@chance '+n,cond(35)),'DUPLICATE',5);
 rejects(()=>formatProgramEntry({kind:'entry',id:'事件',chance:35,body:cond(35)}),'DUPLICATE',5);
 rejects(()=>row('@item 港 见闻',cond(30)),'TEMPLATE',4);
 rejects(()=>row('@entry 见闻',cond(30).replace('见闻','  ')),'BODY',4);
 for(const expr of [
  cond(1)+cond(2),cond(3).replace('见闻',cond(2)),cond(3).replace('见闻','<% } else { %>'),
  '前文'+cond(2),cond(2)+'尾声',cond(3).replace('<%}%>',''),cond('PRIVATE()'),
  cond('2)||PRIVATE('),cond(3).replace('见闻','<% PRIVATE() %>'),cond(3).replace('if','while')
 ])rejects(()=>row('@entry 见闻',expr),'TEMPLATE',4);
 const original=row('@entry 见闻',cond(1));
 for(const tags of [['<% if (chance(1)) { %>\nPRIVATE','<% } %>'],['<% if (chance(1)) { %>','<% } %>PRIVATE'],new Array(2)]){
  rejects(()=>formatProgramEntry({...original,chanceTags:tags}),'TEMPLATE',5);
 }
});

test('define records and the form share named extension declarations without materializing a story entry',()=>{
 const declarations=[
  {kind:'package',id:'harbor.docks-v2_en',data:{version:'1.0.0',dependencies:[{id:'harbor',range:'>=1.0.0 <2.0.0'}]}},
  {kind:'calendar',id:'潮钟',data:{name:'潮钟',source:'world',step:'60'}},
  {kind:'formula',id:'水深',data:{base:'水位',steps:[{op:'add',value:'3'}]}},
  {kind:'form',id:'水深',data:{table:'T_DYN_ENTITY_GAUGES',columns:[{key:'value',expression:'{x}米'}]}},
  {kind:'type',id:'泊位',data:{label:'泊位',parents:[],capabilities:['系船']}},
  {kind:'assignment',id:'码头_01',data:{table:'T_STATIC_PLACES',recordId:'pier-1',types:['泊位']}},
  {kind:'state',id:'潮汐',data:{initial:'低',transitions:[{from:'低',to:'高',when:{macro:'水深',compare:'gt',value:'5'}}]}}
 ];
 const first={kind:'define',id:'基础',declarations:declarations.slice(0,3),
  macros:[{name:'水位',table:'T_DYN_ENTITY_GAUGES',recordId:'depth',subject:'record',field:'value',mode:'value'}]};
 const copy=structuredClone(first),a=formatProgramEntry(first),b=formatProgramEntry({kind:'define',id:'附加',declarations:declarations.slice(3)});
 assert.deepEqual(copy,first);
 assert.equal(parseProgramEntry({content:a}).declarations[0].data.dependencies[0].range,'>=1.0.0 <2.0.0');
 assert.equal(formatProgramEntry(parseProgramEntry({content:b})),b);
 const loaded=read(a.replaceAll('\n','\r\n'),b,{content:a,disable:true});
 assert.deepEqual(loaded.declarations,declarations);
 assert.deepEqual(loaded.macros,first.macros);
 assert.equal(loaded.definitions,2);
 assert.equal(loaded.entries.length,0);
 assert.equal(loaded.pools.size,0);
 assert.deepEqual(read({content:a,disable:true}).declarations,[]);
 assert.deepEqual(read(program('@entry 常规','@package example {"version":"1.0.0"}')).declarations,[]);
});

test('the same declaration or a second manifest cannot shadow an earlier active definition',()=>{
 const publish='@package port {"version":"1.0.0"}';
 const one=program('@define 甲\n'+publish);
 for(const field of ['@package boat {"version":"2.0.0"}',publish]){
  rejects(()=>row('@define 甲\n'+publish+'\n\n'+field),'DUPLICATE',5);
  rejects(()=>read(one,program('@define 乙\n\n'+field)),'DUPLICATE',4);
 }
 for(const kind of ['calendar','formula','form','type','assignment','state']){
  const field='@'+kind+' 同名 {"field":"PRIVATE"}';
  rejects(()=>row('@define 甲\n'+field+'\n'+field),'DUPLICATE',4);
  rejects(()=>read(program('@define 甲\n'+field),program('@define 乙\n'+field)),'DUPLICATE',3);
  for(const header of ['@entry 甲','@item 池 甲'])rejects(()=>row(header+'\n'+field,'原文'),'HEADER',3);
 }
});

test('declarations reject injected fields, poisoned objects and malformed identities with fixed diagnostics',()=>{
 const format=declarations=>formatProgramEntry({kind:'define',id:'配置',declarations});
 const spec={kind:'calendar',id:'潮钟',data:{step:'1'}};
 for(const bad of ['Upper','PRIVATE','中文','abc..v2','a_-b','_a','a-','constructor','prototype','x'.repeat(161)])
  rejects(()=>row('@define 甲\n@package '+bad+' {"version":"1.0.0"}'),'HEADER',3);
 for(const bad of ['x.y','prototype','constructor','__proto__','x'.repeat(65)])
  rejects(()=>row('@define 甲\n@calendar '+bad+' {"step":"1"}'),'HEADER',3);
 for(const kind of ['formula','form','state'])rejects(()=>row('@define 甲\n@'+kind+' '+'x'.repeat(37)+' {"key":3}'),'HEADER',3);
 for(const data of ['{"PRIVATE":','{}','[]','null','1e999','{"a":{"prototype":1}}','{"constructor":"PRIVATE"}'])
  rejects(()=>row('@define 甲\n@type 乙 '+data),'DATA',3);
 for(const bad of [{...spec,id:'a\n@type b'},{...spec,kind:'command'},{...spec,extra:'PRIVATE'},null])
  rejects(()=>format([bad]),'HEADER',3);
 rejects(()=>format([spec,spec]),'DUPLICATE',4);
 rejects(()=>format('PRIVATE'),'DATA',1);
 rejects(()=>format([{...spec,data:{}}]),'DATA',3);
 rejects(()=>formatProgramEntry({kind:'entry',id:'甲',body:'字',declarations:[spec]}),'HEADER',3);
});

test('extension limits are counted across enabled records only',()=>{
 const make=(n,start=0)=>Array.from({length:n},(_,i)=>'@type 甲'+(start+i)+' {"label":"a"}').join('\n');
 const full=program('@define 甲\n'+make(128)),one=program('@define 乙\n'+make(1,128));
 assert.equal(read(full,{content:one,disable:true}).declarations.length,128);
 rejects(()=>read(full,one),'LIMIT',3);
 rejects(()=>row('@define 甲\n'+make(129)),'LIMIT',131);
 rejects(()=>formatProgramEntry({kind:'define',id:'甲',declarations:new Array(129)}),'LIMIT',1);
});

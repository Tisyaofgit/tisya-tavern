import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Window} from 'happy-dom';
import {formatProgramEntry,parseProgramEntry,parseWorldbookProgram} from '../engine/worldbook-program.mjs';
import {compileWorldbooks} from '../engine/worldbook-runtime.mjs';

test('actual built console selects registered gate and explicitly acknowledges its revision',async()=>{
 const w=new Window();try{
  const html=readFileSync(new URL('../worldbook/console.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  w.document.write(html.replace(/<script>[\s\S]*?<\/script>/g,''));
  w.eval(script+`\nwindow.conditionTest={show(){hostCapabilities={conditions:true,conditionRules:[{id:'a',name:'安全',revision:2,valid:true},{id:'bad',name:'失效',revision:1,valid:false}]};draft={...Object.fromEntries(catalog.fields.map(f=>[f.key,f.default])),mode:'condition',ruleRef:'a',ruleVersion:1};document.body.innerHTML=editorActivation();render=()=>{};},get:()=>draft,fire(node,event){return function(){eval(node.getAttribute(event));}.call(node);}};`);
  w.conditionTest.show();const select=w.document.querySelector('[aria-label="条件集合引用"]');assert(select);assert.equal(select.options.length,2);assert.match(select.textContent,/安全 · v2/);assert.equal(w.conditionTest.get().ruleVersion,1);const confirm=[...w.document.querySelectorAll('button')].find(x=>x.textContent==='确认使用当前规则版本');w.conditionTest.fire(confirm,'onclick');assert.equal(w.conditionTest.get().ruleVersion,2);select.value='';w.conditionTest.fire(select,'onchange');assert.equal(w.conditionTest.get().ruleVersion,null);
 }finally{await w.happyDOM.abort();w.close();}
});

test('failed host load offers native management and does not display an endless loading state',async()=>{const w=new Window();try{const html=readFileSync(new URL('../worldbook/console.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];w.document.write(html.replace(/<script>[\s\S]*?<\/script>/g,''));w.eval(script+`\nwindow.recoveryTest=()=>{hostPort={postMessage(){}};hostReady=false;hostBusy=false;hostError='已删原点';render();};`);w.recoveryTest();assert.match(w.document.body.textContent,/打开原生世界书管理/);assert.match(w.document.body.textContent,/世界书读取失败/);assert(!w.document.body.textContent.includes('正在读取宿主世界书…'));}finally{await w.happyDOM.abort();w.close();}});

test('built operation console commits selected entries and keeps other drafts',async()=>{
 const w=new Window();try{
  w.structuredClone=structuredClone;
  const html=readFileSync(new URL('../worldbook/console.html',import.meta.url),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  w.document.write(html.replace(/<script>[\s\S]*?<\/script>/g,''));
  w.eval(script+`\nwindow.entryTest={
   setup(commit){
    const book={id:'book0',name:'测试世界书',sources:[],enabled:false};
    const entry=uid=>({uid,book:book.id,nativeUid:uid,sourceRef:uid,comment:uid,content:'原文',key:[],keysecondary:[],mode:'keyword'});
    setHostData({version:1,books:[book],entries:[entry('a'),entry('b')],tags:{prefix:[],suffix:[]},globalSettings,bindings,auto:false,capabilities:{entryCommit:true}});
    hostCall=commit;consoleOpen=true;entries[0].content='提交';entries[1].content='继续暂存';selected.add('a');render();
   },
   open:()=>openEntryCommit(),submit:()=>submitEntries(),
   snapshot:()=>({entries,baseline:JSON.parse(hostStateBaseline).entries,dirty:hasUnsaved()})
  };`);
  const calls=[];
  w.entryTest.setup(async(method,payload)=>{calls.push({method,payload});return {committed:payload.changes,changed:1};});
  assert.match(w.document.querySelector('#tisya-console-root').textContent,/按条目提交/);
  w.entryTest.open();
  assert(w.document.querySelector('[data-tisya-entry-submit]'));
  await w.entryTest.submit();
  assert.equal(calls.length,1);assert.equal(calls[0].method,'saveEntries');
  assert.equal(JSON.stringify(calls[0].payload.changes.map(change=>change.id)),'["a"]');
  const result=w.entryTest.snapshot();
  assert.equal(result.baseline[0].content,'提交');assert.equal(result.baseline[1].content,'原文');
  assert.equal(result.entries[1].content,'继续暂存');assert.equal(result.dirty,true);
 }finally{await w.happyDOM.abort();w.close();}
});

function programUi(t,content=''){
 const w=new Window();
 t.after(async()=>{await w.happyDOM.abort();w.close();});
 w.structuredClone=structuredClone;
 w.scrollTo=()=>{};
 const html=readFileSync(new URL('../worldbook/console.html',import.meta.url),'utf8');
 w.document.write(html.replace(/<script>[\s\S]*?<\/script>/g,''));
 w.eval(html.match(/<script>([\s\S]*?)<\/script>/)[1]+`\nwindow.programUI={
  setup(content,convert){
   const target={id:'book0',name:'测试世界书',sources:[],enabled:false};
   const entry={...Object.fromEntries(catalog.fields.map(f=>[f.key,f.type==='array'?[]:f.type==='boolean'?false:f.type.endsWith('?')?null:f.type==='number'?0:''])),
    uid:'a',book:target.id,nativeUid:1,sourceRef:'a',comment:'港口',content,key:[],keysecondary:[],mode:'keyword',disable:false,order:99,probability:80};
   setHostData({version:1,books:[target],entries:[entry],tags:{prefix:[],suffix:[]},globalSettings,bindings,auto:false,capabilities:{entryCommit:true}});
   hostCall=convert;edit('a');
  },
  open:openProgramEntry,apply:applyProgramEntry,register:registerProgramMacro,save:saveEntry,undo,close:closeSheet,
  inspect:()=>({draft,dirty:hasUnsaved(),sheet,entry:entries[0]})
 };`);
 const ui=w.programUI,find=selector=>w.document.querySelector(selector);
 ui.setup(content,async(method,request)=>{
  assert.equal(method,'entryProgram');
  const payload=JSON.parse(JSON.stringify(request));
  return payload.operation==='parse'?parseProgramEntry(payload):formatProgramEntry(payload.row);
 });
 const set=(key,value)=>{
  const field=find('#program-'+key);
  field.value=value;
  field.dispatchEvent(new w.Event(field.tagName==='SELECT'?'change':'input',{bubbles:true}));
 };
 const sample=key=>find('[data-program-example="'+key+'"]').click();
 return {ui,find,set,sample};
}

test('扩展表单将地点条件和权重池项写回原有草稿，沿用暂存和撤销',async t=>{
 const {ui,sample,find}=programUi(t);
 assert(find('[data-program-open]'));
 await ui.open();sample('port');
 assert.equal(ui.inspect().dirty,true);
 await ui.apply();
 const port=ui.inspect().draft.content;
 assert.equal(ui.inspect().entry.content,'');
 assert.equal(find('#tisya-entry-content').value,port);
 assert.equal(parseProgramEntry({content:port}).chance,35);
 ui.save();assert.equal(ui.inspect().entry.content,port);
 ui.undo();assert.equal(ui.inspect().entry.content,'');
 const pool=programUi(t);
 await pool.ui.open();pool.sample('item');pool.set('weight','4');await pool.ui.apply();
 const source={name:'港口',entries:[{uid:1,content:port},{uid:2,content:pool.ui.inspect().draft.content}]};
 const book=parseWorldbookProgram(source);
 assert.equal(compileWorldbooks([source]).counts.items,1);
 assert.equal(book.entries.length,1);
 assert.equal(book.entries[0].when.macro,book.macros[0].name);
 assert.equal(book.pools.get('港口见闻')[0].weight,4);
});

test('年龄示例可编辑，定义表单生成技能宏，复杂条件和模板原样回填',async t=>{
 const ageEntries=[];
 for(const [age,key] of [['5','child'],['15','teen']]){
  const {ui,sample}=programUi(t);
  await ui.open();sample(key);await ui.apply();
  const row=parseProgramEntry(ui.inspect().draft);
  assert.deepEqual(row.when,{macro:'年龄',compare:'eq',value:age});
  assert.deepEqual(row.macros,[]);
  ageEntries.push({uid:ageEntries.length,content:ui.inspect().draft.content});
 }
 const ageMacro=programUi(t);
 await ageMacro.ui.open();ageMacro.set('kind','define');ageMacro.set('id','画像参数');
 ageMacro.set('binding','age');ageMacro.set('alias','年龄');ageMacro.ui.register();await ageMacro.ui.apply();
 assert.deepEqual(parseProgramEntry(ageMacro.ui.inspect().draft).macros,[{name:'年龄',mode:'value',table:'T_CHAR_DOSSIER',subject:'player',field:'age_raw'}]);
 const ageBook=compileWorldbooks([{name:'童年',entries:[...ageEntries,{uid:2,content:ageMacro.ui.inspect().draft.content}]}]);
 assert.equal(ageBook.counts.macros,1);assert.equal(ageBook.counts.entries,2);
 const {ui,set,find}=programUi(t);
 await ui.open();set('kind','define');set('id','技能');
 assert(find('[data-program-definitions]').open);
 set('alias','航海');set('binding','skill');set('record','row-id');ui.register();await ui.apply();
 assert.equal(compileWorldbooks([{name:'技能',entries:[{uid:1,content:ui.inspect().draft.content}]}]).counts.macros,1);
 assert.deepEqual(parseProgramEntry(ui.inspect().draft).macros,[{name:'航海',mode:'value',table:'T_CHAR_SKILLS',field:'proficiency',subject:'record',recordId:'row-id'}]);
 const row={kind:'entry',id:'组合',when:{any:[{conditionRef:'出航'}]},body:'Token 计数待接宿主</textarea><img id="unsafe"> <%= macro("航海") %>'};
 const complex=programUi(t,formatProgramEntry(row));
 await complex.ui.open();assert.equal(complex.find('#program-whenKind option[selected]').value,'custom');assert.equal(complex.find('#unsafe'),null);
 complex.set('order','-10');await complex.ui.apply();
 const edited=parseProgramEntry(complex.ui.inspect().draft);
 assert.deepEqual(edited.when,row.when);assert.equal(edited.body,row.body);assert.equal(edited.order,-10);
});

test('扩展表单校验失败和取消不改变原文，不绕过已有的外部条件',async t=>{
 const {ui,set,find}=programUi(t,'原文');
 await ui.open();set('id','港口');set('body','<%= bad() %>');await ui.apply();
 assert(find('[data-program-error]').textContent);
 ui.close();assert(ui.inspect().sheet.confirm);ui.close(true);
 assert.equal(ui.inspect().draft.content,'原文');assert.equal(ui.inspect().dirty,false);
 ui.inspect().draft.mode='condition';await ui.open();assert.equal(ui.inspect().sheet,null);
});

test('早先的扩展转换结果不能覆盖较新的正文',async t=>{
 const {ui,set}=programUi(t,'原文');
 await ui.open();set('id','见闻');set('body','草稿');
 const pending=ui.apply();
 ui.inspect().draft.content='新正文';
 await pending;
 assert.equal(ui.inspect().draft.content,'新正文');
 assert(ui.inspect().sheet.dirty);
});

test('整段概率模板可直接粘贴，重开表单修改概率时保留原有标签且只判定一次',async t=>{
 const {ui,set,find}=programUi(t);
 const wrapped='<% if (chance(35)) { %>港口传来一阵骚动。<%= pick("港口见闻") %><% } %>';
 await ui.open();set('id','港口偶遇');set('body',wrapped);await ui.apply();
 assert(ui.inspect().draft.content.endsWith(wrapped));
 await ui.open();assert.equal(find('#program-chance').value,'35');
 assert.equal(find('#program-body').value,'港口传来一阵骚动。<%= pick("港口见闻") %>');
 set('chance','100');await ui.apply();
 const content=ui.inspect().draft.content;
 assert.doesNotMatch(content,/@chance/);
 assert(content.endsWith(wrapped.replace('35','100')));
 assert.equal(parseProgramEntry({content}).chance,100);
});

test('定义表单在同一条目添加七种扩展声明，保留宏与版本依赖，沿用暂存和撤销',async t=>{
 const {ui,set,find}=programUi(t);
 const action=name=>find('[data-declaration-command="'+name+'"]').click();
 await ui.open();set('kind','define');set('id','泊位登记');
 set('binding','gauge');set('alias','水位');set('record','tide');ui.register();
 const kinds=['package','calendar','formula','type','assignment','form','state'];
 for(const kind of kinds){
  set('declaration-type',kind);action('add');
  assert.equal(find('#program-declaration-id').value,'');
  action('sample');
  assert.ok(find('#program-declaration-id').value);
  assert.equal(find('[data-declaration-command="sample"]').hidden,true);
 }
 set('declaration-index','0');
 assert.equal(find('#program-declaration-id').value,'harbor.core');
 set('declaration-type','package');action('add');
 assert.match(find('[data-program-error]').textContent,/已有扩展包/);
 const data={version:'1.1.0',dependencies:[{id:'base.world',range:'>=1.0.0'}]};
 set('declaration-data',JSON.stringify(data));
 set('declaration-index','3');set('declaration-id','码头');
 await ui.apply();
 const text=ui.inspect().draft.content;
 const row=parseProgramEntry({content:text});
 assert.deepEqual(row.declarations.map(d=>d.kind),kinds);
 assert.deepEqual(row.declarations[0].data,data);
 assert.equal(row.macros[0].name,'水位');
 assert.equal(ui.inspect().entry.content,'');
 await ui.open();set('declaration-index','6');
 assert.equal(find('#program-declaration-id').value,'港况');
 action('ask');action('cancel');
 assert.equal(find('#program-declaration-index').options.length,7);
 action('ask');action('remove');
 assert.equal(find('#program-declaration-index').options.length,6);
 await ui.apply();ui.save();
 const entry=ui.inspect().entry.content;
 assert.deepEqual(parseProgramEntry({content:entry}).declarations,row.declarations.slice(0,6));
 ui.undo();assert.equal(ui.inspect().entry.content,'');
});

test('切换声明不丢失未完成的 JSON，变更条目用途、写入错误、关闭都保护原稿',async t=>{
 const original='@tisya/1\r\n@define 声明\r\n@package harbor.core   {"version":"1.0.0"}\r\n@type 码头 {"label":"</textarea><img id=unsafe>","parents":[],"capabilities":[]}';
 const {ui,set,find}=programUi(t,original);
 await ui.open();set('declaration-index','1');assert.equal(find('#unsafe'),null);
 await ui.apply();assert.equal(ui.inspect().draft.content,original);
 await ui.open();set('declaration-data','{"version":');
 set('declaration-index','1');set('declaration-index','0');
 assert.equal(find('#program-declaration-data').value,'{"version":');
 await ui.apply();assert.match(find('[data-program-error]').textContent,/第 1 项.*JSON/);
 assert.equal(ui.inspect().draft.content,original);
 set('kind','entry');set('body','可能漏掉定义');
 await ui.apply();assert.match(find('[data-program-error]').textContent,/移除全部声明/);
 ui.close();assert.equal(ui.inspect().sheet.confirm,true);ui.close(true);
 assert.equal(ui.inspect().draft.content,original);
 assert.equal(ui.inspect().dirty,false);
});

test('维度、四极、标签、标签图与定位可在同一张声明表单编辑，关联词条从草稿往返不丢门槛',async t=>{
 const {ui,set,find}=programUi(t);
 await ui.open();set('kind','define');set('id','潮汐表');
 set('binding','gauge');set('alias','水位');set('record','tide');ui.register();
 const kinds=['dimension','axis','tag','graph','locate'];
 for(const kind of kinds){
  set('declaration-type',kind);find('[data-declaration-command="add"]').click();
  find('[data-declaration-command="sample"]').click();
 }
 await ui.apply();
 const entry=ui.inspect().draft;
 assert.deepEqual(parseProgramEntry(entry).declarations.map(d=>d.kind),kinds);
 await ui.open();set('declaration-index','2');
 assert.match(find('#program-declaration-data').value,/倾向|tendency/);
 set('declaration-index','3');
 const graph=JSON.parse(find('#program-declaration-data').value);
 assert.deepEqual(graph.opposites,[['克制','放纵']]);
 assert.deepEqual(graph.layout,{克制:[1,0],放纵:[-1,0]});
 assert.deepEqual(graph.lines,[{from:'克制',to:'放纵'}]);
 await ui.apply();
 const page=programUi(t);
 await page.ui.open();page.set('id','临岸');page.set('guideVia','合宜');
 page.set('guideChannel','aesthetic');page.set('guideMin','67.5');page.set('body','先写风动。');
 await page.ui.apply();await page.ui.open();
 assert.equal(page.find('#program-guideMin').value,'67.5');
 assert.equal(page.find('#program-guideChannel option[selected]').value,'aesthetic');
 await page.ui.apply();
 const content=page.ui.inspect().draft.content;
 assert.deepEqual(parseProgramEntry({content}).guide,{via:'合宜',channel:'aesthetic',min:67.5});
 const {counts}=compileWorldbooks([{name:'渡口',entries:[{uid:1,content:entry.content},{uid:2,content}]}]);
 assert.deepEqual([counts.guides,counts.tags,counts.locates,counts.axes,counts.dimensions,counts.graphs],[1,1,1,1,1,1]);
 await page.ui.open();page.set('guideVia','合宜，别处');await page.ui.apply();
 assert.deepEqual(parseProgramEntry(page.ui.inspect().draft).guide.via,['合宜','别处']);
});

test('对象模板和绑定示例可编辑、重开和编译，按需取用同一行的部件',async t=>{
 const source=['@tisya/1','@define 灯台图鉴',
  '@package sample.beacon {"version":"1.0.0","dependencies":[{"id":"tisya.base","range":"*"}]}',
  '@table DLC_BEACON {"label":"灯台","fields":["基础名称","基础说明"]}'].join('\n');
 const {ui,set,find}=programUi(t,source);
 const action=name=>find('[data-declaration-command="'+name+'"]').click();
 await ui.open();
 for(const kind of ['model','object']){
  set('declaration-type',kind);action('add');action('sample');
 }
 assert.match(find('[data-declaration-controls]').textContent,/\{\{灯台_名称\}\}/);
 await ui.apply();
 const compile=()=>compileWorldbooks([{name:'灯台图鉴',entries:[{uid:1,content:ui.inspect().draft.content},
  {uid:2,content:'@tisya/1\n@entry 望海\n---\n{{灯台}} / {{灯台_名称}}'}]}]).counts;
 const counts=compile();
 assert.deepEqual([counts.models,counts.objects,counts.objectParts],[1,1,2]);
 await ui.open();set('declaration-index','2');
 const model=JSON.parse(find('#program-declaration-data').value);
 assert.deepEqual(model.parts[0],{key:'名称',field:'name',required:true});
 assert.equal(model.parts[1].field,'description');
 assert.equal(model.separator,'｜');
 set('declaration-index','3');
 const binding=JSON.parse(find('#program-declaration-data').value);
 assert.deepEqual(binding,{model:'摘要',table:'DLC_BEACON',subject:'record',recordId:'first',take:['名称','说明']});
 binding.recordId='second';binding.take=['名称'];
 set('declaration-data',JSON.stringify(binding));await ui.apply();
 const declarations=parseProgramEntry(ui.inspect().draft).declarations;
 assert.deepEqual(declarations.slice(2),[{kind:'model',id:'摘要',data:model},{kind:'object',id:'灯台',data:binding}]);
 assert.equal(compile().objectParts,1);
 ui.save();ui.undo();assert.equal(ui.inspect().entry.content,source);
});

test('重开编辑对象模型保留组合来源、简表和标签图的字段绑定',async t=>{
 const model={include:['摘要'],parts:[{key:'简表',form:'速览'},{key:'读数',locate:{graph:'取舍',base:'start',growth:'change'}}]};
 const {ui,set,find}=programUi(t,'@tisya/1\n@define 组合\n@model 全貌 '+JSON.stringify(model));
 await ui.open();set('declaration-index','0');
 const edited=JSON.parse(find('#program-declaration-data').value);
 assert.deepEqual(edited,model);
 set('declaration-data',JSON.stringify({...edited,separator:'／'}));await ui.apply();
 await ui.open();set('declaration-index','0');
 assert.deepEqual(JSON.parse(find('#program-declaration-data').value),{...model,separator:'／'});
});

test('a trajectory stays on the same tag when edited, without a new selectable combination',async t=>{
 const trajectory={min:60,influences:[{tag:'及时行乐',weight:12}],directions:[
  {channel:'narrative',delta:[15,100],text:'筷子伸到了桌子那一头。'}]};
 const draft={label:'动筷',aliases:['开饭'],profile:{自持:{target:0,radius:100}},trajectory};
 const {ui,set,find}=programUi(t,'@tisya/1\n@define 动作\n@tag sample.meal '+JSON.stringify(draft));
 await ui.open();set('declaration-index','0');
 const area=find('#program-declaration-data');
 assert.deepEqual(JSON.parse(area.value).trajectory,trajectory);
 draft.summary='挑了最大的一块。';set('declaration-data',JSON.stringify(draft));
 await ui.apply();
 const content=ui.inspect().draft.content,{declarations}=parseProgramEntry({content});
 assert.equal(declarations.length,1);assert.deepEqual(declarations[0].data,draft);
 assert.equal(compileWorldbooks([{name:'餐桌',entries:[{uid:1,content}]}]).counts.tags,1);
});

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

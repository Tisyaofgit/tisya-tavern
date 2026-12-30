import test from 'node:test';
import assert from 'node:assert/strict';
import {click,setup,waitForShell,unexpectedErrors,nativeMatrixPayload} from './shell-fixture.js';

test('设置登记多重类型，列表和单对象判定分别取材，自动掷骰只发送一次',async()=>{
 const f=await setup({nativePresets:true}),host=f.w.Tisya.matrix;
 try{
  const {contextKey,revision}=await host.readDatabase();
  const tableId='T_STATIC_PLACES',recordId='ship';
  await host.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),changes:[
   {tableId,recordId,values:{name:'月见号'}},{tableId,recordId:'pier',values:{name:'河岸'}}]});
  await click(f,'menu');await click(f,'object-types');
  const element=selector=>f.w.document.querySelector(selector);
  const key=name=>element('[data-type-key="'+name+'"]');
  const button=name=>element('[data-type-action="'+name+'"]');
  function edit(node,value){
   node.value=value;node.dispatchEvent(new f.w.Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
  await waitForShell(()=>key('id'),'类型登记入口');
  edit(key('id'),'交通');edit(key('capabilities'),'载客');button('create').click();
  button('add').click();edit(key('id'),'舞台');edit(key('capabilities'),'开演特征验收');button('create').click();
  element('[data-type-tab=objects]').click();edit(key('table'),tableId);edit(key('recordId'),recordId);
  for(const type of ['交通','舞台'])element('[data-type-key=assign][value="'+type+'"]').click();
  button('save').click();
  await waitForShell(()=>element('.tisya-object-types [role=status]').textContent.includes('已保存'),'类型与能力已写入');
  assert.deepEqual(await host.objectTypes.find({types:['交通'],capabilities:['开演特征验收']}),[{table:tableId,recordId}]);
  await click(f,'chat');await click(f,'menu');await click(f,'record-macros');
  const field=name=>element('[data-macro-key="'+name+'"]');
  const action=name=>element('[data-macro-action="'+name+'"]');
  await waitForShell(()=>action('add'),'宏面板');
  action('add').click();edit(field('name'),'场地');edit(field('table'),tableId);edit(field('subject'),'matching');
  edit(field('requiredType'),'交通');edit(field('requiredCapability'),'开演特征验收');edit(field('field'),'name');
  action('add').click();edit(field('name'),'能演出');edit(field('table'),tableId);edit(field('recordId'),'ship');
  edit(field('mode'),'membership');edit(field('requiredCapability'),'开演特征验收');
  assert.equal(field('field'),null);
  action('add').click();edit(field('name'),'船名');edit(field('table'),tableId);edit(field('recordId'),'ship');
  edit(field('field'),'name');
  element('[data-macro-tab=triggers]').click();action('add').click();
  edit(field('name'),'开幕');edit(field('mode'),'enter');
  assert.equal(field('macro').value,'能演出');
  assert.equal(field('value').value,'是');
  edit(field('conditionSource'),'combined');action('addConditionGroup').click();
  const clause=(path,key)=>element('[data-condition-path="'+path+'"] [data-macro-key="'+key+'"]');
  edit(clause('0.1.0','macro'),'船名');edit(clause('0.1.0','value'),'不存在');
  const trial=async expected=>{
   action('testCondition').click();
   await waitForShell(()=>element('.rm-condition-result')?.textContent===expected,'组合条件试判'+expected);
  };
  await trial('不满足');
  element('[data-condition-path="0.1"] [data-macro-action=addClause]').click();
  await trial('满足');
  action('shareCondition').click();edit(field('name'),'在船上登台');
  element('[data-macro-tab=triggers]').click();
  assert.equal(field('conditionSource').value,'shared');
  const ref=field('ruleRef').value;
  assert.ok(ref);
  field('enabled').click();
  element('[data-macro-tab=templates]').click();action('add').click();
  edit(field('ruleRef'),ref);
  edit(field('template'),'水上演出 · {{场地}} · {{能演出}} · {{开幕.合计}}');field('enabled').click();
  const prompts=[];
  f.w.confirm=message=>{prompts.push(message);return true;};action('save').click();
  await waitForShell(()=>element('#tisya-record-macros [role=status]').textContent.includes('已保存'),'宏条件已保存');
  assert.equal(prompts.length,1);assert.match(prompts[0],/「能演出」为「是」.*且.*船名.*或.*能演出/);
  assert.match(prompts[0],/共享条件「在船上登台」/);
  assert.equal((await host.recordMacros.evaluateRules([ref])).get(ref),true);
  await click(f,'chat');await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'登船。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'登船。'}]);
  await f.emit('payload',payload);
  const selected=payload.messages.filter(m=>m.content?.includes('水上演出'));
  assert.equal(selected.length,1);assert.match(selected[0].content,/水上演出 · 月见号 · 是 · (?:[1-9]|1[0-9]|20)\n/);
  assert.doesNotMatch(selected[0].content,/河岸/);
  assert.equal(/开演特征验收|X_OBJECT_ROLES|在船上登台/.test(JSON.stringify(payload.messages)),false);
  assert.equal(JSON.stringify(payload.messages).includes(ref),false);
  await f.emit('generation-stop');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

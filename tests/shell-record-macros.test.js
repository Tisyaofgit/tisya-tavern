import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,click,waitForShell,nativeMatrixPayload,unexpectedErrors} from './shell-fixture.js';

const tableId='T_DYN_TASKS',recordId='night-watch';
async function saveTask(matrix,values){
 const {contextKey,revision}=await matrix.readDatabase();
 await matrix.commitDatabase({contextKey,expectedRevision:revision,operationId:crypto.randomUUID(),
  changes:[{tableId,recordId,values}]});
}

test('设置页的资料宏读取最新任务，原生组装后仅送达一次，实际请求与上下文预览相同',async()=>{
 const f=await setup({nativePresets:true}),matrix=f.w.Tisya.matrix;
 try{
  f.ctx.registerMacro('shellLiteral',()=>'变量被二次求值');
  assert.equal(f.expand('{{shellLiteral}}'),'变量被二次求值');
  await saveTask(matrix,{name:'旧航标',progress_current:0});
  await click(f,'menu');await click(f,'record-macros');
  const root=f.w.document.querySelector('#tisya-record-macros');
  const key=name=>root.querySelector('[data-macro-key="'+name+'"]');
  const action=name=>root.querySelector('[data-macro-action="'+name+'"]');
  const edit=(name,value)=>{
   const node=key(name);
   if(node.type==='checkbox')node.checked=value;
   else node.value=value;
   node.dispatchEvent(new f.w.Event(node.tagName==='SELECT'||node.type==='checkbox'?'change':'input',{bubbles:true}));
  };
  await waitForShell(()=>action('add'),'资料宏面板');
  for(const [name,field]of [['巡查任务','name'],['巡查进度','progress_current']]){
   action('add').click();edit('name',name);edit('table',tableId);
   assert.equal(key('subject').value,'record');
   edit('recordId',recordId);edit('field',field);
  }
  root.querySelector('[data-macro-tab="templates"]').click();
  action('add').click();edit('name','值守通知');edit('template','交班凭条 · {{巡查任务}} · {{巡查进度}}次');
  edit('enabled',true);
  action('add').click();edit('name','留存草稿');edit('template','仅面板草稿 · {{巡查进度}}');
  assert.equal(key('enabled').checked,false);
  action('preview').click();
  const preview=root.querySelector('[aria-label="叙事预览"]');
  await waitForShell(()=>!preview.hidden,'资料宏预览');
  assert.equal(preview.textContent,'交班凭条 · 旧航标 · 0次\n\n仅面板草稿 · 0');
  action('save').click();
  await waitForShell(()=>root.querySelector('[role=status]').textContent.includes('已保存'),'保存宏与叙事模板');
  await click(f,'chat');
  await saveTask(matrix,{name:'新航标 {{shellLiteral}}',progress_current:7});
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'交班。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'交班。'}]);
  const matching=()=>payload.messages.filter(m=>m.content?.includes('交班凭条'));
  assert.equal(matching().length,0);
  await f.emit('payload',payload);
  const expected=[{role:'user',content:'<WorldContext>\n交班凭条 · 新航标 {{shellLiteral}} · 7次\n</WorldContext>'}];
  assert.deepEqual(matching(),expected);
  // Raw messages include objects from the native shell's VM realm.
  const sent=JSON.stringify(payload.messages);
  assert.ok(JSON.stringify(matrix.contextPreview().messages)===sent);
  assert.equal(matrix.contextSnapshots().length,1);
  assert.equal(/旧航标|仅面板草稿|X_RECORD_ROUTES|\{\{巡查任务\}\}|\{\{巡查进度\}\}/.test(sent),false);
  await f.emit('payload',payload);
  assert.deepEqual(matching(),expected);
  assert.ok(JSON.stringify(payload.messages)===sent);
  assert.ok(JSON.stringify(matrix.contextPreview().messages)===sent);
  await f.emit('generation-stop');
  const story=f.ctx.chatMetadata.tisya_engine;
  const id=story.chat_uid;
  story.chat_uid=crypto.randomUUID();
  assert.ok(matrix.contextPreview()===null);
  assert.equal(matrix.contextSnapshots().length,0);
  story.chat_uid=id;
  const session=matrix.recordMacros.open();
  assert.equal((await session.read()).config.templates[0].name,'值守通知');
  assert.ok(matrix.contextPreview());
  f.ctx.extensionSettings.tisya_engine.owner_ref='contractor:other';
  assert.equal(session.current(),false);
  await assert.rejects(session.read(),{code:'MACRO_STALE'});
  await assert.rejects(matrix.recordMacros.open().read(),{code:'MACRO_STALE'});
  assert.ok(matrix.contextPreview()===null);
  assert.equal(matrix.contextSnapshots().length,0);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

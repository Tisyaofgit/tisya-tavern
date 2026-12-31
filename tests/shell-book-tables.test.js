import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,waitForShell,nativeMatrixPayload,unexpectedErrors} from './shell-fixture.js';

test('图鉴玩法表单写入当前存档，下一次请求读取修改后的数值，停用不清除记录',async()=>{
 const f=await setup({nativePresets:true}),{worldDrawer,matrix}=f.w.Tisya;
 try{
  const name='长夜灯塔',tableId='DLC_LIGHTHOUSE';
  const source=[
   '@tisya/1\n@define 灯塔',
   '@package harbor.light {"version":"1.0.0"}',
   '@table DLC_LIGHTHOUSE {"label":"灯塔"}',
   '@field 时长 {"table":"DLC_LIGHTHOUSE","key":"hours","type":"INTEGER","label":"可燃时长","minimum":0,"required":true,"expression":"{x}小时"}',
   '@field 看守 {"table":"DLC_LIGHTHOUSE","key":"keeper","type":"TEXT","label":"守灯人"}',
   '@macro 灯时 {"table":"DLC_LIGHTHOUSE","recordId":"east","subject":"record","field":"hours","mode":"value"}'
  ].join('\n');
  f.nativeBooks.set(name,{entries:{0:{uid:0,content:source},1:{uid:1,content:'@tisya/1\n@entry 换油\n---\n灯塔燃时 {{灯时}}'}}});
  async function choose(names){
   const config=matrix.config.read();config.story.referenceBooks=names;await matrix.config.save(config);
  }
  await choose([name]);
  const doc=f.w.document;
  await worldDrawer.open('atlas');
  doc.querySelector('.tw-atlas').shadowRoot.querySelector('[data-book-tables]').click();
  const root=()=>doc.querySelector('#tisya-book-tables');
  const button=name=>[...root()?.querySelectorAll('button')??[]].find(b=>b.textContent===name);
  const edit=(selector,value)=>{
   const node=root().querySelector(selector);
   node.value=value;node.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  };
  await waitForShell(()=>button('新建记录'),'world book table in current atlas');
  button('新建记录').click();await Promise.resolve();
  edit('[data-book-record]','east');edit('[data-book-field=keeper]','未引用的守灯人');
  edit('[data-book-field=hours]','8');button('保存记录').click();
  await waitForShell(()=>root().querySelector('.tisya-shelf-row'),'first record');
  root().querySelector('.tisya-shelf-row').click();await Promise.resolve();
  assert.equal(root().querySelector('[data-book-field=hours]').value,'8');
  edit('[data-book-field=hours]','0');button('保存记录').click();
  await waitForShell(()=>root().querySelector('.tisya-shelf-row'),'updated record');
  button('回到图鉴').click();
  await waitForShell(()=>doc.querySelector('.tw-atlas')?.shadowRoot?.querySelector('[data-book-tables]'),'return to atlas');
  assert.equal(root(),null);await worldDrawer.close();
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'点灯。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'点灯。'}]);
  await f.emit('payload',payload);
  assert.equal(payload.messages.filter(m=>m.content?.includes('灯塔燃时 0')).length,1);
  assert.doesNotMatch(JSON.stringify(payload.messages),/未引用的守灯人|DLC_LIGHTHOUSE|@table |@field /);
  await f.emit('generation-stop');
  await choose([]);
  assert.equal((await matrix.bookTables.open()).tables.some(t=>t.id===tableId),false);
  assert.equal((await matrix.readDatabase()).state.tables[tableId].east.values.hours,0);
  await choose([name]);
  assert.deepEqual((await matrix.bookTables.read(tableId)).rows,[{recordId:'east',values:{keeper:'未引用的守灯人',hours:0}}]);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('内置基础书编辑已有图鉴记录，保留原 ID 和未选列，停用不再出现简表',async()=>{
 const f=await setup({nativePresets:true}),{worldDrawer,matrix}=f.w.Tisya;
 try{
  const name='在地风物',tableId='T_STATIC_PLACES',recordId='place:north';
  const source='@tisya/1\n@define 风物\n@package town.north {"version":"1.0.0","dependencies":[{"id":"tisya.places","range":"*"}]}';
  f.nativeBooks.set(name,{entries:{0:{uid:0,content:source}}});
  const initial=await matrix.readDatabase();
  await matrix.commitDatabase({contextKey:initial.contextKey,expectedRevision:initial.revision,operationId:'north',
   changes:[{tableId,recordId,values:{name:'北门渡口',openness:'室外',smell:'湿木头'}}]});
  const select=async names=>{
   const settings=matrix.config.read();settings.story.referenceBooks=names;await matrix.config.save(settings);
  };
  await select([name]);
  const doc=f.w.document;
  await worldDrawer.open('atlas');
  doc.querySelector('.tw-atlas').shadowRoot.querySelector('[data-book-tables]').click();
  const root=()=>doc.querySelector('#tisya-book-tables');
  await waitForShell(()=>root()?.querySelector('.tisya-shelf-row'),'native place in book tables');
  assert.equal(root().querySelector('[data-book-table]').value,tableId);
  root().querySelector('.tisya-shelf-row').click();await Promise.resolve();
  assert.equal(root().querySelector('[data-book-record]').value,recordId);
  assert.equal(root().querySelector('[data-book-record]').hasAttribute('maxlength'),false);
  assert.equal(root().querySelector('[data-book-field=openness]').value,'室外');
  assert.equal(root().querySelector('[data-book-field=parent_place_ref]'),null);
  const smell=root().querySelector('[data-book-field=smell]');
  smell.value='橘子皮味';smell.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  [...root().querySelectorAll('button')].find(b=>b.textContent==='保存记录').click();
  await waitForShell(()=>root()?.querySelector('.tisya-shelf-row'),'update original place');
  await worldDrawer.close();
  await select([]);
  assert.equal((await matrix.bookTables.open()).tables.length,0);
  const after=await matrix.readDatabase(),row=after.state.tables[tableId][recordId];
  assert.equal(row.values.place_id,recordId);
  assert.equal(row.values.smell,'橘子皮味');
  assert.equal(row.values.name,'北门渡口');
  assert.deepEqual(after.state.schema[tableId],initial.state.schema[tableId]);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

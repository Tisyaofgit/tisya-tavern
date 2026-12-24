import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,unexpectedErrors} from './shell-fixture.js';

test('production shell opens and saves both audience editors on a new chat without choosing a world',async()=>{
 const f=await setup({nativePresets:true});
 const {worldDrawer}=f.w.Tisya;
 const find=selector=>f.w.document.querySelector('.tisya-world-panel '+selector);
 try{
  const owner=f.ctx.chatMetadata.tisya_engine;
  assert.equal(owner.archive_book.chat_uid,owner.chat_uid);
  await worldDrawer.open('chapters');
  for(const kind of ['body','forum','danmaku','theater','letter','phone'])
   assert.ok(find('[data-collection="'+kind+'"]'),find('main').textContent);
  await worldDrawer.close();
  await worldDrawer.open('extras');
  assert.ok(find('[data-template-save]'),find('main').textContent);
  for(const view of ['forum','danmaku']){
   await find('[data-entry="'+view+'"]').onclick();
   await worldDrawer.settled();
   assert.equal(find('[data-entry-view]')?.dataset.entryView,view);
   assert.ok(find('[data-source-read="'+view+'"]'));
   assert.equal(f.w.document.querySelectorAll('.tw-detail [data-source-save]').length,1);
   const preset=find('[data-preset="0"]');
   assert.ok(preset,find('[role=status]')?.textContent);
   assert.match(find('.ts-source-tip').textContent,/条数会叠加/);
   find('[data-preset="1"]').click();
   const name=find('[data-source-field=name]').value;
   assert.ok(find('[data-source-solo]'));
   find('[data-source-solo]').click();
   find('[data-source-save]').click();
   await worldDrawer.settled();
   assert.match(find('.tisya-sources-panel [role=status]').textContent,/已保存/);
   assert.equal(await worldDrawer.close(),true);
   await worldDrawer.open('extras',view);
   assert.equal(find('[data-source-field=name]').value,name);
   assert.equal(find('[data-source-field=enabled-'+view+']').checked,true);
   const rows=Object.values((await f.w.Tisya.matrix.readDatabase()).state.tables.T_PREF_EXTENSION_PRESENTATION);
   const plan=rows.find(x=>x.values.view_id===view).values.source_plan;
   assert.equal(plan.sources.length,2);
   assert.deepEqual(plan.sources.filter(s=>s.enabled).map(s=>s.name),[name]);
   await worldDrawer.open('extras');
  }
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

test('one world extension draft covers sources, mailbox, placement and phone, with one commit and an intact draft after invalid input',async()=>{
 const f=await setup({nativePresets:true});
 const w=f.w,d=w.document,{worldDrawer,matrix}=w.Tisya;
 const get=s=>d.querySelector('.tisya-world-panel '+s);
 const click=async s=>{assert.ok(get(s),s);get(s).click();await worldDrawer.settled();};
 const set=(key,value)=>{
  const n=get('[data-source-field="'+key+'"],[data-setting="'+key+'"]');assert.ok(n,key);
  n.value=value;n.dispatchEvent(new w.Event(n.tagName==='SELECT'?'change':'input',{bubbles:true}));
 };
 try{
  await worldDrawer.open('extras');
  const before=await matrix.readDatabase();
  for(const k of ['forum','danmaku','theater','phone','letter']){
   assert.equal(get('[data-source-field=enabled-'+k+']').checked,true,k);
   assert.equal(get('[data-source-field=position-'+k+']').value,'ball',k);
  }
  for(const k of ['forum','danmaku','theater','phone']){
   await click('[data-source-field=enabled-'+k+']');
   assert.equal(get('[data-source-field=enabled-'+k+']').checked,false,k);
   await click('[data-source-field=enabled-'+k+']');
  }
  await click('[data-entry=other]');
  for(const k of ['news','notice','settlement','rumor','messages']){
   assert.equal(get('[data-source-field=route-'+k+']').value,'main',k);
   assert.notEqual(get('[data-source-field='+k+'-extension]').value,'',k);
  }
  set('route-news','main');
  set('position-forum','floor');set('position-phone','floor');
  await click('[data-entry=letter]');set('letterChance','125');set('mail-speed','fast');
  await click('[data-template-save]');
  assert.equal((await matrix.readDatabase()).revision,before.revision);
  assert.match(get('.ts-unified [role=status]').textContent,/MAIL_INPUT/);
  assert.equal(get('[data-source-field=enabled-forum]').checked,true);
  set('letterChance','63');await click('[data-source-field=enabled-letter]');
  await click('[data-entry=schedule]');set('every','2');await click('[data-template-save]');
  assert.match(get('.ts-unified [role=status]').textContent,/PHONE_API_UNSET/);
  assert.equal((await matrix.readDatabase()).revision,before.revision);
  set('every','0');await click('[data-template-save]');
  assert.match(get('.ts-unified [role=status]').textContent,/已保存/,get('.ts-unified [role=status]').textContent);
  const saved=await matrix.readDatabase();assert.equal(saved.revision,before.revision+1);
  assert.equal(await worldDrawer.close(),true);
  await worldDrawer.open('extras','mail');
  for(const k of ['forum','danmaku','theater','phone'])assert.equal(get('[data-source-field=enabled-'+k+']').checked,true,k);
  assert.equal(get('[data-source-field=enabled-letter]').checked,false);
  assert.equal(get('[data-setting=letterChance]').value,'63');
  assert.equal(get('[data-source-field=mail-speed]').value,'fast');
  for(const k of ['forum','phone'])assert.equal(get('[data-source-field=position-'+k+']').value,'floor');
  await click('[data-entry=other]');
  assert.equal(get('[data-source-field=route-news]').value,'main');
  assert.notEqual(get('[data-source-field=news-extension]').value,'');
  assert.equal(d.querySelector('#tisya-device'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await w.happyDOM.abort()}
});

test('atlas imports a pasted traveler into this chat once, with local children, an origin, no player switch and no request',async()=>{
 const f=await setup({nativePresets:true});
 const {worldDrawer,matrix}=f.w.Tisya;
 const root=()=>f.w.document.querySelector('.tw-atlas')?.shadowRoot;
 const wait=async predicate=>{
  for(let i=0;i<700;i++){if(predicate())return;await new Promise(r=>setTimeout(r,50))}
  assert.fail(root()?.querySelector('[role=status]')?.textContent||'screen did not appear');
 };
 const find=key=>root()?.querySelector('[data-transfer="'+key+'"]');
 try{
  await worldDrawer.open('atlas');
  const before=await matrix.readDatabase(),binding=matrix.config.read().story.userBinding;
  root().querySelector('[data-import-person]').click();
  root().querySelector('textarea').value=JSON.stringify({format:'tisya.atlas-dossier/1',类型:'person',档案:[
   {字段:'name',内容:'白榆'},{字段:'age_raw',内容:'二十七岁'},{字段:'birth_time',内容:'三月初五'},
   {字段:'core_personality_tags',内容:['敏锐','顽皮']},{字段:'public_identity',内容:'磅房女工'},
   {字段:'current_location_ref',内容:'旧档地点'},{字段:'phone_number',内容:'CANARY'}]});
  find('parse').click();await wait(()=>find('save'));
  assert.equal((await matrix.readDatabase()).revision,before.revision);
  find('save').click();find('save').click();await wait(()=>find('view'));
  const db=await matrix.readDatabase(),tables=db.state.tables;
  assert.equal(db.revision,before.revision+1);
  const items=Object.entries(tables.T_CHAR_DOSSIER).filter(([,r])=>r.values.name==='白榆');
  assert.equal(items.length,1);
  const [id,{values}]=items[0];
  assert.ok(tables.T_SYS_ENTITIES[id].values.origin_record_ref);
  assert.equal(values.current_location_ref,undefined);
  assert.equal(tables.M_QUANTITIES[values.age_raw].values.narrative,'二十七岁');
  assert.equal(tables.M_WORLD_TIME[values.birth_time].values.original_text,'三月初五');
  assert.deepEqual(values.core_personality_tags.map(k=>tables.M_LIST_VALUES[k].values.text_value),['敏锐','顽皮']);
  assert.deepEqual(matrix.config.read().story.userBinding,binding);
  find('view').click();await wait(()=>root()?.querySelector('[data-transfer="copy"]'));
  assert.match(root().querySelector('main').textContent,/白榆/);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

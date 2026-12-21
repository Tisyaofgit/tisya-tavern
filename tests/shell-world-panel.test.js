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
  await worldDrawer.open('extras');
  assert.equal(find('.tisya-sources-panel'),null);
  for(const view of ['forum','danmaku']){
   await find('[data-entry="'+view+'"]').onclick();
   await worldDrawer.settled();
   assert.equal(find('[data-entry-view]')?.dataset.entryView,view);
   assert.ok(find('[data-source-read="'+view+'"]'));
   assert.equal(f.w.document.querySelectorAll('.tw-detail [data-source-save]').length,1);
   const preset=find('[data-preset="0"]');
   assert.ok(preset,find('[role=status]')?.textContent);
   preset.click();
   const name=find('[data-source-field=name]').value;
   find('[data-source-save]').click();
   await worldDrawer.settled();
   assert.match(find('.tisya-sources-panel [role=status]').textContent,/已保存/);
   assert.equal(await worldDrawer.close(),true);
   await worldDrawer.open('extras',view);
   assert.equal(find('[data-source-field=name]').value,name);
   assert.equal(find('[data-source-field=planEnabled]').checked,true);
   await find('.tw-back-btn').onclick();
  }
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort()}
});

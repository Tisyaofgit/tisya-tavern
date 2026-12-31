import test from 'node:test';
import assert from 'node:assert/strict';
import {setup,selectFixtureChat,nativeMatrixPayload,unexpectedErrors} from './shell-fixture.js';

test('active book colours reach the shell, never become settings or prompt text, and leave with the chat',async()=>{
 const f=await setup({nativePresets:true}),matrix=f.w.Tisya.matrix,root=f.w.document.documentElement;
 try{
  const accent=()=>root.style.getPropertyValue('--tisya-accent'),initial=accent();
  assert.ok(initial&&initial!=='#123abc');
  const name='海岸线',entry='@tisya/1\n@define 薄雾\n@package fog.skin {"version":"1.0.0"}\n@skin 晨昏 {"day":{"accent":"#123abc"},"night":{"accent":"#654cba"}}';
  f.nativeBooks.set(name,{entries:{0:{uid:0,key:[],disable:false,content:entry}}});
  async function choose(names){
   const cfg=matrix.config.read();cfg.story.referenceBooks=names;await matrix.config.save(cfg);
  }
  await choose([name]);
  assert.equal(accent(),'#123abc');
  await choose([]);
  assert.equal(accent(),initial);
  await choose([name]);
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'登岸。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'登岸。'}]);
  await f.emit('payload',payload);
  assert.equal(accent(),'#123abc');
  assert.doesNotMatch(JSON.stringify(payload.messages),/@skin|#123abc|fog\.skin/);
  assert.doesNotMatch(JSON.stringify(f.ctx.extensionSettings['缇斯亚界面']??{}),/#123abc|#654cba/);
  await f.emit('generation-stop');
  selectFixtureChat(f,1,'second');await f.emit('chat');
  assert.equal(accent(),initial);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

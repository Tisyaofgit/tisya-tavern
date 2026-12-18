import {mountDanmakuReplay as mReplay} from '../danmaku-replay.js';
import {mountForumInteractions as mForum} from '../forum-interactions.js';
import {createForumInteractions as cForum} from '../engine/forum-interactions.mjs';
test('matched opening and two prepared turns',async()=>{
 const size=+process.env.SIZE,words=+process.env.WORDS,at=()=>performance.now(),measure=[];
 let replay=0,forum=0;
 const cpu=()=>{const value=process.cpuUsage();return (value.user+value.system)/1000};
 const start=at(),c=cpu();
 globalThis.laps=[];globalThis.lap=()=>globalThis.laps.push([+(at()-start).toFixed(2),+(cpu()-c).toFixed(2)]);
 const f=await setup({nativePresets:true,realMessages:true,configureContext(c,{window}){
  Object.assign(window.fixture,{mountDanmakuReplay(...a){replay++;return mReplay(...a)},mountForumInteractions(...a){forum++;return mForum(...a)},createForumInteractions:cForum});
  c.chat=Array.from({length:size},(_,i)=>({mes:'渡口'+i+'。'+'潮水绕过旧码头。'.repeat(words),is_user:i%2===1,name:i%2?'旅人':'灯塔'}));
 }});
 globalThis.lap();const open=at()-start;
 try{
  assert.equal(f.ctx.chat.length,size);
  for(let round=0;round<2;round++){
   const before=at(),cb=cpu();
   await f.emit('before','normal',{},false);
   const prompt=await nativeMatrixPayload(f);
   await f.emit('payload',prompt);
   const took=at()-before;
   assert.ok(prompt.messages.length>0);
   const bytes=Buffer.byteLength(JSON.stringify(prompt.messages));
   measure.push([+took.toFixed(2),+(cpu()-cb).toFixed(2),prompt.messages.length,bytes]);
   await f.emit('generation-end');
  }
  assert.deepEqual(unexpectedErrors(f.errors),[]);
  assert.equal(forum+replay,0);
  console.log('PROBE '+JSON.stringify({steps:globalThis.laps,size,open:+open.toFixed(2),measure,replay,forum}));
 }finally{await f.w.happyDOM.abort()}
});

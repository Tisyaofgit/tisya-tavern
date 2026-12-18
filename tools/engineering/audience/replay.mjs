// Run from outside the product checkout. This benchmark does not measure GPU or layout time.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
const root=resolve(process.argv[2]),load=name=>import(pathToFileURL(resolve(root,name)));
const {Window}=await import(pathToFileURL(createRequire(resolve(root,'package.json')).resolve('happy-dom')));
const {mountDanmakuReplay}=await load('danmaku-replay.js');
const {mountForumInteractions}=await load('forum-interactions.js');
const {createForumInteractions}=await load('engine/forum-interactions.mjs');
const {capture,validate}=await load('model.js');
const {createConfiguration,CONFIG_KEY}=await load('engine/config.mjs');
const {storyAvatar}=await load('engine/identity.mjs');
const w=new Window(),d=w.document,r=d.createElement('div');d.body.append(r);
const at=()=>performance.now(),stats=s=>{s.sort((a,b)=>a-b);return {median:s[Math.ceil(.5*s.length)-1],p95:s[Math.ceil(.95*s.length)-1],max:s.at(-1)}};
const size=500;
const ctx={characterId:0,chatId:'c'+(size-1),getCurrentChatId:()=>ctx.chatId,chatMetadata:{},extensionSettings:{},chat:Array.from({length:1000},(_,i)=>({mes:'渡口'+i}))};
const config=createConfiguration({getContext:()=>ctx});
const cfg=ctx.extensionSettings[CONFIG_KEY]={format:1,stories:Object.fromEntries(Array.from({length:size},(_,i)=>[JSON.stringify(['character','0','c'+i]),{userMode:'bound',userBinding:{entityId:'a'+i},wish:'潮水'.repeat(1400)+i,phoneWorld:{worldId:'w'+i},play:{choices:{x:'z'}}}]))};
function scope(){
 if(config.extensionScope)return config.extensionScope();
 const story=config.read().story??{};
 return {ownerId:storyAvatar({story}).binding?.entityId??null,worldId:story.phoneWorld?.worldId??null,outputConfigId:story.outputConfigId??null};
}
const token=capture(ctx,999),signature=JSON.stringify(scope());
let guards=0;
function assertCurrent(){guards++;assert.equal(JSON.stringify(scope()),signature);validate(ctx,token)}
const card=(id,kind,items)=>({kind,contextKey:'demo',allowed:true,reference:{tableId:'T_DYN_EXTENSION_BLOCKS',recordId:id,snapshotId:'s'},value:{title:'讨论区',text:'主帖',sourceName:'组'+id,sourceGroup:id,sourceLimit:24,items}});
const packet={contextKey:'demo',projections:Array.from({length:4},(_,g)=>card('d'+g,'danmaku',Array.from({length:10000},(_,i)=>({id:String(i),atSeconds:i/4,paragraph:1+Math.floor(i/10),text:'渡口开市了'+i,author:'观众'+g}))))};
const subscribers=new Set(),subscribe=fn=>{subscribers.add(fn);return ()=>subscribers.delete(fn)};
const press=label=>[...r.querySelectorAll('button')].find(n=>n.textContent===label).click();
const frames=new Map();let frame=0;
w.requestAnimationFrame=fn=>{frames.set(++frame,fn);return frame};
w.cancelAnimationFrame=n=>frames.delete(n);
async function play(mode){
 let reads=0;
 const t=at();
 const ui=await mountDanmakuReplay(r,{read:async()=>{reads++;return packet},assertCurrent,subscribe});
 const openMs=at()-t;
 if(mode==='room')press('直播间');
 const input=r.querySelector('input');
 input.value='1000';input.dispatchEvent(new w.Event('input'));
 assert.equal(frames.size,0);
 guards=0;
 press('播放');
 const start=w.performance.now(),times=[];
 let maxFlying=0,maxLogs=0;
 for(let i=1;i<=600;i++){
  assert.equal(frames.size,1);
  const [[id,fn]]=[...frames];frames.delete(id);
  const before=at();fn(start+i*1000/60);times.push(at()-before);
  maxFlying=Math.max(maxFlying,r.querySelectorAll('.tisya-danmaku-flight').length);
  maxLogs=Math.max(maxLogs,r.querySelectorAll('.tisya-danmaku-log button').length);
 }
 const during=guards;
 press('暂停');assert.equal(frames.size,0);press('播放');assert.equal(frames.size,1);
 ui.dispose();
 assert.equal(frames.size+subscribers.size+r.childElementCount,0);
 assert.equal(reads,1);assert.ok(maxFlying>0);assert.equal(maxLogs,mode==='room'?96:0);
 console.log(JSON.stringify({mode,openMs,frames:times.length,stepMs:stats(times),maxLogs,maxFlying,guards:during,reads,remaining:frames.size+subscribers.size}));
}
if(process.argv[3]!=='forum'){
 await play('screen');await play('room');
 const small={contextKey:'demo',projections:[card('x','danmaku',[{text:'甲',atSeconds:0},{text:'乙',atSeconds:100}])]};
 for(let i=0;i<100;i++){
  const ui=await mountDanmakuReplay(r,{read:async()=>small,subscribe,assertCurrent});
  press('播放');
  if(i%2)d.dispatchEvent(new w.Event('visibilitychange'));else [...subscribers][0]();
  assert.equal(frames.size,0);
  ui.dispose();assert.equal(frames.size+subscribers.size+r.childElementCount,0);
 }
 console.log('dispose cycles 100 OK');
}
const db={contextKey:'demo',revision:1,state:{tables:{},runtime:{scope:{world_ref:'w',branch_ref:'a'}}}};
const discussion={contextKey:'demo',projections:Array.from({length:12},(_,g)=>card('f'+g,'forum',Array.from({length:24},(_,i)=>({id:'i'+i,text:'渡口开市了'+i,floor:i+1,author:'观众'}))))};
const forumTimes=[],nodes=[];
for(let i=0;i<11;i++){
 let reads=0;
 const service=createForumInteractions({database:{read:async()=>{reads++;return db}},readPresentation:async()=>discussion,getIdentity:()=>({stamp:'a',config:{story:{}},nativeName:'甲'}),assertCurrent:()=>validate(ctx,token)});
 const t=at();
 const panel=await mountForumInteractions(r,{service,subscribe,assertCurrent:()=>validate(ctx,token)});
 const ms=at()-t;
 assert.equal(reads,1);assert.ok(r.textContent.includes('讨论区'));
 if(i>0)forumTimes.push(ms);
 nodes.push(r.querySelectorAll('*').length);panel?.dispose?.();r.replaceChildren();
 assert.equal(subscribers.size,0);
}
console.log(JSON.stringify({forumMs:stats(forumTimes),forumNodes:Math.max(...nodes)}));
await w.happyDOM.close();

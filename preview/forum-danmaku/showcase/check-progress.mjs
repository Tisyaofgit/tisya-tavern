import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
const {replayFeeds,visibleDanmaku}=await import(pathToFileURL(resolve(process.argv[2],'danmaku-replay.js')));
const groups=4,size=10000,limit=24,checks=1000;
const packet={contextKey:'demo',projections:Array.from({length:groups},(_,group)=>{
 const id='g'+group;
 const items=Array.from({length:size},(_,n)=>({id:id+'-'+n,paragraph:1+Math.floor(n/20),atSeconds:n/4,text:id+' '+n}));
 return {kind:'danmaku',allowed:true,contextKey:'demo',reference:{tableId:'T_DYN_EXTENSION_BLOCKS',recordId:id,snapshotId:'demo'},
  value:{items,sourceGroup:id,sourceName:id,sourceLimit:limit}};
})};
const start=performance.now();
const {feeds,unplaced}=replayFeeds(packet);
const indexMs=performance.now()-start;
assert.equal(feeds.length,groups);
assert.equal(unplaced,0);
const samples=[];
for(let i=0;i<checks;i++){
 // Jump back and forth across the whole recording. Keep at least 24 messages per group.
 const last=limit-1+(i*3083)%(size-limit+1),at=last/4;
 const t=performance.now();
 const rows=visibleDanmaku(feeds,'time',at);
 samples.push(performance.now()-t);
 assert.equal(rows.length,groups*limit);
 for(let j=0;j<rows.length;j++){
  const n=last-limit+1+Math.floor(j/groups);
  assert.equal(rows[j].time,n/4);
  assert.equal(rows[j].text,'g'+j%groups+' '+n);
 }
}
samples.sort((a,b)=>a-b);
console.log({groups,size,limit,checks,indexMs,seekP95Ms:samples[Math.ceil(.95*checks)-1]});

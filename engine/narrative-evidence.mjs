// Read only the approved revision. A settlement, a verified body and a
// formal archive receipt are separate facts. Callers choose the evidence
// they need without acquiring any new audience permissions.
import {sha256} from './common.mjs';

export function settledSource(runtime,key,branch,world){
 const src=runtime.sources?.[key];
 if(!src?.settlement||src.branch!==branch)return;
 if(world&&(src.world_ref??runtime.scope?.world_ref)!==world)return;
 return src;
}

export function verifiedBody(src){
 return typeof src?.body_raw==='string'&&sha256(src.body_raw)===src.body_sha256;
}

// Scan from the most recent receipt once. Short excerpts and the full pool
// must agree even when a turn was replaced, revoked or forked.
export function* formalReceipts(runtime,branch,world){
 const batches=runtime.archive??[];
 for(let i=batches.length-1;i>=0;i--){
  const b=batches[i];
  if(b.status!=='formal'||runtime.turn_order?.[b.sequence-1]!==b.source_key)continue;
  if(settledSource(runtime,b.source_key,branch,world))yield b;
 }
}

export function archiveEvidence(runtime,branch,world,limit=8){
 const formal=new Map(),recent=[];
 for(const b of formalReceipts(runtime,branch,world)){
  if(!formal.has(b.source_key))formal.set(b.source_key,b.sequence);
  if(recent.length<limit&&typeof b.raw==='string'&&b.raw.trim())
   recent.push({轮:b.sequence,确认归档:b.raw.slice(0,1200)});
 }
 return {formal,recent:recent.reverse()};
}

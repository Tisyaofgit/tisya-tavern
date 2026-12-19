import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256} from '../engine/common.mjs';
import {archiveEvidence,settledSource,verifiedBody} from '../engine/narrative-evidence.mjs';
import {designContext} from '../engine/arc-design.mjs';
import {scene} from '../engine/companion-policy.mjs';
import {storyIndexInspection} from '../engine/story-index.mjs';

function history(n=12){
 const runtime={turn_order:[],archive:[],sources:{},scope:{branch_ref:'b',world_ref:'w'}};
 for(let i=1;i<=n;i++){
  const id='m'+i;
  runtime.turn_order.push(id);
  runtime.archive.push({status:'formal',source_key:id,sequence:i,raw:'record '+i});
  runtime.sources[id]={entry_id:id,settlement:{},branch:'b',body_raw:id,body_sha256:sha256(id)};
 }
 return {state:{runtime,schema:{},tables:{}}};
}
test('settled sources and verified text have separate boundaries for scenes and outlines',()=>{
 const db=history(5),r=db.state.runtime;
 r.sources.m1.settlement=null;r.sources.m2.world_ref='elsewhere';
 r.sources.m3.branch='other';r.sources.m4.body_raw='changed';
 assert.equal(settledSource(r,'m1','b','w'),undefined);
 assert.equal(verifiedBody(settledSource(r,'m4','b','w')),false);
 assert.equal(verifiedBody(undefined),false);
 assert.deepEqual(scene(db,'w'),['m5']);
 const d=designContext(db,{chat:[]},null,()=>null,'w');
 assert.deepEqual(d.近期.map(x=>x.正文),['m5']);
 assert.deepEqual(d.归档.map(x=>x.轮),[4,5]);
});
test('one pass keeps the full receipt index and exactly the last eight eligible archive excerpts',()=>{
 const db=history(16),rt=db.state.runtime;
 rt.archive[15].status='pending';rt.archive[14].sequence=1;
 rt.sources.m14.branch='other';rt.sources.m13.world_ref='other';
 rt.sources.m12.settlement=null;rt.archive[10].raw=' ';
 const {formal,recent}=archiveEvidence(rt,'b','w');
 assert.deepEqual(recent.map(x=>x.轮),[3,4,5,6,7,8,9,10]);
 assert.equal(formal.size,11);assert.equal(formal.get('m11'),11);
 let reads=0;
 for(const row of rt.archive){
  const status=row.status;
  Object.defineProperty(row,'status',{get(){reads++;return status}});
 }
 const input=designContext(db,{chat:[]},null,()=>null,'w');
 assert.deepEqual(input.归档,recent);assert.equal(reads,16);
 assert.equal(JSON.stringify(input).includes('record 12'),false);
});
test('diagnostic scans only receipt headers and never exempts replaced sources',()=>{
 const db=history(1),rt=db.state.runtime;
 Object.defineProperty(rt.archive[0],'raw',{get(){throw Error('private text')}});
 assert.equal(storyIndexInspection(db).status,'empty');
 rt.turn_order[0]='replacement';
 assert.equal(archiveEvidence(rt,'b','w').formal.size,0);
});

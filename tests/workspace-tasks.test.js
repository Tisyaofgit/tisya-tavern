import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {createWorkspaceTasks} from '../workspace-tasks.js';
import {Runtime} from '../engine/runtime.mjs';
import {digest} from '../engine/common.mjs';
import {enableTurnReview} from '../engine/turn-review.mjs';
import {reconcilePhoneBundle} from '../engine/phone-bootstrap.mjs';
import {materials} from '../engine/materials.mjs';
import {collectReviewHistoryArchives,prepareReviewHistory,prepareReviewHistoryAsync} from '../engine/review-history.mjs';
import {tagProjectionInput} from '../engine/tag-system.mjs';
import {preferenceWishSlot} from '../engine/preferences.mjs';
import {reviewPreviewInput,reviewPreview} from '../engine/review-preview.mjs';
import {projectArchiveRecordBook} from '../engine/archive-record-projector.mjs';
import {safeDataInspection} from '../inspection-report.js';

test('built worker returns identical digests, review state, warm materials and archives in a different thread',async t=>{
 const url=new URL('../workspace-worker.js',import.meta.url),version=readFileSync(url,'utf8').match(/var version="([0-9a-f]{64})"/)?.[1];
 assert(version);
 let worker;
 const tasks=createWorkspaceTasks({version,spawn(){
  worker=new Worker(`const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;
   self.postMessage=data=>parentPort.postMessage(data);
   import('${url.href}').then(()=>parentPort.on('message',data=>self.onmessage({data})))`,{eval:true});
  const bridge={postMessage:data=>worker.postMessage(data),terminate:()=>worker.terminate()};
  worker.on('message',data=>bridge.onmessage({data}));worker.on('error',err=>bridge.onerror(err));return bridge;
 }});
 t.after(()=>worker?.terminate());
 const run=(kind,input)=>tasks.run(kind,input,()=>assert.fail('unexpected fallback'));
 const snapshot={c:[' a ','中文',null],b:1,a:{y:2,x:1}};
 assert.equal(await run('digest',JSON.stringify(snapshot)),digest(snapshot));
 const runtime=new Runtime();runtime.registerTable('ACTOR',[{key:'name',type:'TEXT'}]);runtime.newRecord('ACTOR',{name:'甲'},'u');
 const scope=runtime.data.runtime.scope??{},bundle={state:runtime.data},messages=[{role:'user',uid:'u1',text:'继续。'}];
 const input={bundle,scope,proof:{contextKey:'local'},manualReview:true,history:[],messages,playerBinding:null};
 const expected=reconcilePhoneBundle(enableTurnReview(bundle),messages,scope,{...input.proof,playerBinding:null});
 const projection=await run('project',input);
 assert.deepEqual(projection.bundle,expected.bundle);assert.deepEqual(projection.result,expected.result);
 const warm=await run('warm',{...input,bundle:projection.bundle});
 assert.deepEqual(warm.materials,materials(new Runtime(expected.bundle.state),{...scope,playerBinding:null,narrativeReading:true,visible_history:[],reviewHistory:true}));
 assert.deepEqual(warm.materials,projection.materials);
 assert.deepEqual(warm.archives,collectReviewHistoryArchives(expected.bundle));
 const staged={...input,bundle:projection.bundle};
 assert.deepEqual(await run('review-settle',staged),reconcilePhoneBundle(staged.bundle,messages,scope,input.proof));
 const preview=reviewPreviewInput(staged.bundle,{uid:'u1',cells:'',archive:''},'local');
 assert.deepEqual(await run('review-fields',preview),reviewPreview(preview));
 const owner={id:'test',key:'local'};
 assert.deepEqual(await run('archive-records',{bundle:staged.bundle,owner}),projectArchiveRecordBook(staged.bundle,owner));
 assert.equal(tasks.report().workerCompleted,6);
 await assert.rejects(run('project',{...input,bundle:{state:{}}}),{code:'CHAT_BUNDLE'});
 assert.equal(tasks.report().workerCode,'WORKER_TASK_ERROR');
});

test('late, unavailable, blocked, stale and timed out worker replies cannot replace local results or leak snapshots',async()=>{
 for(const mode of ['WORKER_TIMEOUT','WORKER_UNAVAILABLE','WORKER_ERROR','WORKER_VERSION','WORKER_MESSAGE']){
  let handler,stopped=0;
  const tasks=createWorkspaceTasks({version:'1',timeout:20,spawn:mode==='WORKER_UNAVAILABLE'?null:()=>{
   if(mode==='WORKER_ERROR')throw Error('PRIVATE_SPAWN');
   return handler={terminate(){stopped++;},postMessage({id}){
    if(mode==='WORKER_VERSION')this.onmessage({data:{version:'other',id,value:'PRIVATE_VALUE'}});
    if(mode==='WORKER_MESSAGE')this.onmessageerror();
   }};
  }});
  assert.equal(await tasks.run('warm','PRIVATE_PLOT',()=>42),42);
  handler?.onmessage({data:{version:'1',id:1,value:'late'}});
  assert.equal(tasks.report().workerCode,mode);
  assert.equal(tasks.report().workerCompleted,0);
  assert.equal(stopped,handler?1:0);
  const safe=safeDataInspection({workspace:{...tasks.report(),input:'PRIVATE_PLOT'}});
  assert.equal(safe.workspace.report.workerCode,mode);assert.doesNotMatch(JSON.stringify(safe),/PRIVATE_/);
 }
});

test('one rejected worker task never triggers a second computation and superseded idle workers are released',async()=>{
 let released=0;
 const tasks=createWorkspaceTasks({version:'v',idle:5,spawn:()=>({terminate(){released++;},postMessage({id,version}){
  queueMicrotask(()=>this.onmessage({data:{id,version,error:{code:'SCHEMA_INVALID',message:'missing'}}}));
 }})});
 await assert.rejects(tasks.run('project',{},()=>assert.fail()),{code:'SCHEMA_INVALID'});
 await new Promise(resolve=>setTimeout(resolve,30));assert.equal(released,1);
});

test('asynchronous history matches synchronous history and a changed capture is rejected between batches',async()=>{
 const messages=Array.from({length:12},(_,i)=>({uid:String(i),role:i%2?'assistant':'user',text:i%2?'<reply><body>1 窗外响起雨声 & 风声。</body></reply>':'听雨。'}));
 messages.push({uid:'command',role:'user',text:'继续。'});
 const archives=messages.map(({uid})=>({id:'event-'+uid,text:'正文'+uid,metadata:{archive_source:{entry_id:uid,source_key:uid}}}));
 const bundle={state:{runtime:{sources:Object.fromEntries(messages.map(m=>[m.uid,{host_message_sha256:'test',reply_raw:m.text}]))}}};
 const options={archives,recall:false};
 const expected=prepareReviewHistory(bundle,messages,'scope',2,options);
 const result=await prepareReviewHistoryAsync(bundle,messages,'scope',2,options);
 assert.deepEqual(result,expected);
 let guards=0;
 await assert.rejects(prepareReviewHistoryAsync(bundle,messages,'scope',2,{...options,assertCurrent(){if(++guards===2)throw Error('stale');}}),/stale/);
 assert.equal(guards,2);
});

test('tag input keeps the same preference slot without serializing unrelated tables, schema or story sources',()=>{
 const row=values=>({values,metadata:{raw:'PRIVATE_META'}}),state={schema:{raw:'PRIVATE_SCHEMA'},runtime:{scope:{world_ref:'W'},sources:{raw:'PRIVATE_SOURCE'}},tables:{
  T_PREF_SCOPES:{t:row({owner_type:'projection_setting',projection_tier:'coordinate_only'})},
  T_STATIC_WORLDS:{W:row({world_tag_ids:[]})},T_CHAR_DOSSIER:{A:row({name:'A',persona_coordinates_json:'{"warm":90}'})},
  T_DYN_RELATION_AXES:{B:row({relation_coordinates_json:'{}'})},T_DYN_EVENTS:{E:row({name:'PRIVATE_EVENT'})}
 }};
 const compact=tagProjectionInput(state),wish=s=>preferenceWishSlot({story:{}},{tisya_tag_state:JSON.stringify(s)});
 assert.equal(wish(compact),wish(state));assert.match(wish(compact),/coordinate_only/);
 assert.doesNotMatch(JSON.stringify(compact),/PRIVATE_/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createFinalProjectionCache,compactRuntimeWorkspace,authoritativeWorkspace} from '../engine/final-projection-cache.mjs';

test('short runtime workspaces omit journal backups and reattach the sole authority before replay',async()=>{
 const authoritative={local_revision:4,state:{schema:{},tables:{current:1}},journal:{scope:{branch:'main'},entries:[{uid:'turn',inverse:'large-backup'}]},manual_edits:[{uid:'manual'}]},short=compactRuntimeWorkspace({bundle:authoritative,materials:{slot:'当前资料'}});
 assert.notEqual(short.bundle,authoritative);assert.deepEqual(short.bundle.journal.entries,[]);assert.equal(short.bundle.state,authoritative.state);assert.deepEqual(short.bundle.manual_edits,authoritative.manual_edits);assert.deepEqual(authoritative.journal.entries,[{uid:'turn',inverse:'large-backup'}]);
 let reads=0;const storage={get:async()=>{reads++;return structuredClone(authoritative);}};assert.deepEqual(await authoritativeWorkspace(storage,'chat',short.bundle),authoritative);assert.equal(reads,1);
 await assert.rejects(authoritativeWorkspace(storage,'chat',{...short.bundle,local_revision:5}),/修订不一致/);
});

test('final projections survive a cold cache instance only for identical authoritative input',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};let calls=0;
 const input={bundle:{revision:4,rows:[{id:'a'}]},messages:[{uid:'m',text:'正文'}],scope:{branch:'main'}};
 const first=createFinalProjectionCache({storage});const value=await first.project('chat',input,()=>{calls++;return {materials:{name:'阿青'},bundle:{revision:4}};});value.materials.name='改动';await first.flush();
 const cold=createFinalProjectionCache({storage});const restored=await cold.project('chat',structuredClone(input),()=>{calls++;return {materials:{name:'错误'}};});assert.equal(restored.materials.name,'阿青');assert.equal(calls,1);restored.materials.name='再次改动';assert.equal((await cold.project('chat',input,()=>{})).materials.name,'阿青');
 await cold.project('chat',{...input,messages:[{uid:'m',text:'新正文'}]},()=>{calls++;return {materials:{name:'新值'}};});assert.equal(calls,2);
 await cold.clear('chat');await createFinalProjectionCache({storage}).project('chat',input,()=>{calls++;return {materials:{name:'重算'}};});assert.equal(calls,3);
});

test('adopt freezes committed evidence and flush covers hashing plus persistence',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))},cache=createFinalProjectionCache({storage});
 const input={bundle:{revision:5},messages:[{uid:'m',text:'正文'}]},original=structuredClone(input),value={bundle:input.bundle,materials:{name:'阿青'}},pending=cache.adopt('chat',input,value);
 input.bundle.revision=99;value.materials.name='调用方改动';
 assert.equal((await cache.project('chat',original,()=>{throw Error('hot adopted input must not recompute');})).materials.name,'阿青');await pending;await cache.flush();
 const cold=createFinalProjectionCache({storage});assert.equal((await cold.project('chat',original,()=>{throw Error('cold adopted input must not recompute');})).materials.name,'阿青');assert.equal(cold.report().diskHits,1);assert.equal(cold.report().misses,0);
});

test('queued adopts retain only the latest full snapshot and flush persists it last',async()=>{
 const disk=new Map(),writes=[];
 const storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>{writes.push(value.value.materials.name);disk.set(key,structuredClone(value));}},cache=createFinalProjectionCache({storage});
 await cache.adopt('chat',{bundle:{revision:1}},{materials:{name:'第一份'}});await cache.adopt('chat',{bundle:{revision:2}},{materials:{name:'被取代'}});await cache.adopt('chat',{bundle:{revision:3}},{materials:{name:'最新'}});
 assert.deepEqual(writes,[],'commits only dirty-mark; no snapshot write before the boundary flush');await cache.flush();
 assert.deepEqual(writes,['最新']);const cold=createFinalProjectionCache({storage});assert.equal((await cold.project('chat',{bundle:{revision:3}},()=>{throw Error('latest adopted input must not recompute');})).materials.name,'最新');
});

test('dirty projections persist through the trailing timer without an explicit flush',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))},cache=createFinalProjectionCache({storage,persistDelay:5});
 await cache.adopt('chat',{bundle:{revision:1}},{materials:{name:'阿青'}});assert.equal(disk.has('derived:final-projection:chat'),false);assert.equal(cache.report().unsaved,1);
 await new Promise(resolve=>setTimeout(resolve,60));assert.equal(disk.get('derived:final-projection:chat').value.materials.name,'阿青');assert.equal(cache.report().unsaved,0);
});

test('a reload inside the dirty window falls back to authoritative recomputation',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};let computes=0;
 const first=createFinalProjectionCache({storage});await first.adopt('chat',{bundle:{revision:1}},{materials:{name:'阿青'}});
 const cold=createFinalProjectionCache({storage});assert.deepEqual(await cold.project('chat',{bundle:{revision:1}},()=>{computes++;return {materials:{name:'重算'}};}),{materials:{name:'重算'}});assert.equal(computes,1);await cold.flush();
 assert.equal((await createFinalProjectionCache({storage}).project('chat',{bundle:{revision:1}},()=>{throw Error('flushed input must not recompute');})).materials.name,'重算');
});

test('persistent entries can contain derived materials only while cold restore reattaches the authoritative projection',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};let computes=0,restores=0;
 const options={storage,persist:value=>({materials:value.materials}),restore:(derived,input)=>{restores++;return {bundle:input.bundle,materials:derived.materials};}};
 const first=createFinalProjectionCache(options),input={bundle:{revision:4,rows:[{id:'a'}]},messages:[{uid:'m',text:'正文'}]};
 assert.deepEqual(await first.project('chat',input,()=>{computes++;return {bundle:input.bundle,materials:{name:'阿青'},unpersisted:true};}),{bundle:input.bundle,materials:{name:'阿青'},unpersisted:true});await first.flush();
 const persisted=disk.get('derived:final-projection:chat');assert.deepEqual(persisted.value,{materials:{name:'阿青'}});
 const cold=createFinalProjectionCache(options);assert.deepEqual(await cold.project('chat',input,()=>{computes++;return {materials:{name:'错误'}};}),{bundle:input.bundle,materials:{name:'阿青'}});assert.equal(computes,1);assert.equal(restores,1);
 // Reordered object keys take the canonical path but still reuse the same value.
 assert.equal((await cold.project('chat',{messages:input.messages,bundle:input.bundle},()=>{computes++;})).materials.name,'阿青');assert.equal(computes,1);
});

test('identical in-flight projections share native hashing, storage and computation but return independent values',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};let release,calls=0;
 const gate=new Promise(resolve=>release=resolve),cache=createFinalProjectionCache({storage}),input={bundle:{revision:8},messages:[{uid:'m',text:'正文'}]};
 const compute=()=>{calls++;return gate;},first=cache.project('chat',input,compute),second=cache.project('chat',structuredClone(input),compute),third=cache.project('chat',input,compute);
 assert.equal(cache.report().inflight,1);assert.equal(cache.report().coalesced,2);release({materials:{name:'阿青'}});const [a,b,c]=await Promise.all([first,second,third]);
 assert.equal(calls,1);assert.deepEqual(a,b);a.materials.name='调用方改动';assert.equal(b.materials.name,'阿青');assert.equal(c.materials.name,'阿青');assert.equal(cache.report().inflight,0);assert.equal(cache.report().misses,1);
});

test('a rejected shared projection does not poison the next authoritative attempt',async()=>{
 const storage={get:async()=>null,set:async()=>{}},cache=createFinalProjectionCache({storage});let calls=0;
 const input={revision:1},fail=()=>{calls++;throw Error('transient');};await Promise.all([assert.rejects(cache.project('chat',input,fail),/transient/),assert.rejects(cache.project('chat',input,fail),/transient/)]);
 assert.equal(calls,1);assert.equal(cache.report().inflight,0);assert.deepEqual(await cache.project('chat',input,()=>({value:'recovered'})),{value:'recovered'});
});

test('cache read and write failures degrade to authoritative recomputation without changing the result',async()=>{
 const errors=[],storage={get:async()=>{throw Error('read unavailable');},set:async()=>{throw Error('write unavailable');}};const cache=createFinalProjectionCache({storage,onError:error=>errors.push(error.message)});
 assert.deepEqual(await cache.project('chat',{revision:1},()=>({value:7})),{value:7});await cache.flush();assert.equal(errors.length,1);assert.match(errors[0],/实时计算/);
});

test('cold restore failures also recompute from the authoritative input',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))},errors=[];let computes=0;
 const first=createFinalProjectionCache({storage,persist:value=>value});await first.project('chat',{revision:1},()=>({value:'派生'}));await first.flush();
 const cold=createFinalProjectionCache({storage,restore:()=>{throw Error('restore unavailable');},onError:error=>errors.push(error.message)});assert.deepEqual(await cold.project('chat',{revision:1},()=>{computes++;return {value:'权威'};}),{value:'权威'});assert.equal(computes,1);assert.match(errors[0],/实时计算/);
});

test('message, branch, phone proof, player binding and review mode each invalidate cold projections',async()=>{
 const disk=new Map(),storage={get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};let computes=0;
 const input={bundle:{revision:1},messages:[{uid:'m',text:'原文'}],scope:{branch:'main'},proof:{nativeMessages:[{mes:'原文'}],allowedOriginContextKeys:[]},playerBinding:{id:'主角'},manualReview:false};
 const variants=[input,{...input,messages:[{uid:'m',text:'改文'}]},{...input,scope:{branch:'other'}},{...input,proof:{...input.proof,nativeMessages:[{mes:'手机新快照'}]}},{...input,playerBinding:{id:'另一主角'}},{...input,manualReview:true}];
 for(const [index,value] of variants.entries()){const cache=createFinalProjectionCache({storage});assert.deepEqual(await cache.project('chat',value,()=>{computes++;return {index};}),{index});await cache.flush();}assert.equal(computes,variants.length);
});


test('a transactional head restores the whole workspace by revision and dirty evidence without the large bundle',async()=>{
 const disk=new Map(),heads=new Map([['chat',{format:'tisya.workspace-head/1',owner:'chat',revision:7,token:'head-a'}]]),storage={stat:async key=>structuredClone(heads.get(key)),get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};
 const messages=[{uid:'m',text:'正文'}],proof={contextKey:'chat',nativeMessages:[{mes:'正文'}]},input={bundle:{local_revision:7,state:{schema:{},tables:{}}},messages,proof,playerBinding:{id:'主角'},manualReview:true},cache=createFinalProjectionCache({storage});
 await cache.adopt('chat',input,{bundle:input.bundle,materials:{name:'阿青'}});await cache.flush();assert.equal(disk.get('derived:final-projection:chat').format,'tisya.final-projection/4');
 const cold=createFinalProjectionCache({storage}),restored=await cold.restore('chat',{messages,proof,playerBinding:{id:'主角'},manualReview:true});assert.equal(restored.materials.name,'阿青');assert.equal(restored.bundle.local_revision,7);assert.equal(cold.report().workspaceHits,1);assert.equal(cold.report().misses,0);
 assert.equal(await cold.restore('chat',{messages:[{uid:'m',text:'脏正文'}],proof,playerBinding:{id:'主角'},manualReview:true}),null);assert.equal(cold.report().dirty,1);
 heads.set('chat',{format:'tisya.workspace-head/1',owner:'chat',revision:7,token:'head-newer-write'});assert.equal(await cold.restore('chat',{messages,proof,playerBinding:{id:'主角'},manualReview:true}),null,'same revision with a new authoritative token must not reuse stale content');
});

test('a stale same-revision adopt cannot borrow the newer workspace token',async()=>{
 const disk=new Map(),head={format:'tisya.workspace-head/1',owner:'chat',revision:7,token:'new-token'},input={bundle:{local_revision:7},messages:[{uid:'m',text:'正文'}],proof:{contextKey:'chat'}};
 const storage={stat:async()=>structuredClone(head),get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value)),workspaceToken:()=> 'old-token'},cache=createFinalProjectionCache({storage});
 await cache.adopt('chat',input,{bundle:input.bundle,materials:{name:'过期响应'}});await cache.flush();assert.equal(disk.has('derived:final-projection:chat'),false);
 assert.equal(await cache.restore('chat',{messages:input.messages,proof:input.proof}),null,'the old hot response must not borrow the new token either');
});

test('one cold projection read can serve concurrent callers but each proves its own evidence',async()=>{
 const disk=new Map(),head={format:'tisya.workspace-head/1',owner:'chat',revision:7,token:'head-token'},messages=[{uid:'m',text:'原正文'}],proof={contextKey:'chat'};
 const input={bundle:{local_revision:7},messages,proof};
 const storage={stat:async()=>head,get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>disk.set(key,structuredClone(value))};
 const writer=createFinalProjectionCache({storage});await writer.adopt('chat',input,{bundle:input.bundle,materials:{slot:'资料'}});await writer.flush();
 let reads=0,release;
 const gate=new Promise(resolve=>{release=resolve;}),reader=createFinalProjectionCache({storage:{...storage,get:async key=>{reads++;await gate;return storage.get(key);}}});
 const original=reader.restore('chat',{messages,proof}),changed=reader.restore('chat',{messages:[{uid:'m',text:'改文'}],proof});
 try{await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,1);assert.equal(reader.report().sharedProjectionReads,1);}finally{release();}
 assert.equal((await original).materials.slot,'资料');assert.equal(await changed,null);
});

test('hot workspace restore does not wait for full hashing and a stale adopt cannot persist over a newer head',async()=>{
 const disk=new Map(),heads=new Map([['chat',{format:'tisya.workspace-head/1',owner:'chat',revision:2,token:'head-b'}]]);let release;const gate=new Promise(resolve=>release=resolve);let sets=0;
 const storage={stat:async key=>structuredClone(heads.get(key)),get:async key=>structuredClone(disk.get(key)),set:async(key,value)=>{sets++;if(sets===1)await gate;disk.set(key,structuredClone(value));}},cache=createFinalProjectionCache({storage});
 const input={bundle:{local_revision:2},messages:[{uid:'m',text:'正文'}],proof:{contextKey:'chat'}},pending=cache.adopt('chat',input,{bundle:input.bundle,materials:{name:'即时工作区'}});
 assert.equal((await cache.restore('chat',{messages:input.messages,proof:input.proof})).materials.name,'即时工作区');release();await pending;await cache.flush();
 heads.set('chat',{format:'tisya.workspace-head/1',owner:'chat',revision:3,token:'head-c'});await cache.adopt('chat',{...input,bundle:{local_revision:2}},{bundle:{local_revision:2},materials:{name:'过期'}});await cache.flush();assert.equal(disk.get('derived:final-projection:chat').value.materials.name,'即时工作区');
});

test('private computation ownership still isolates readers, and large overlapping copies yield',async()=>{
 let release,yields=0,computes=0;
 const gate=new Promise(resolve=>release=resolve);
 const storage={get:async()=>null,set:async()=>{}};
 const cache=createFinalProjectionCache({storage,ownComputed:true,yieldShared:async()=>{yields++;await gate;}});
 const input={messages:[{text:'a'.repeat(70000)}]},compute=async()=>{computes++;return {state:{n:1}};};
 const first=cache.project('a',input,compute),other=cache.project('a',input,compute);
 const row=await first;row.state.n=123;
 release();const second=await other;assert.equal(second.state.n,1);second.state.n=456;
 assert.equal((await cache.project('a',input,compute)).state.n,1);
 assert.equal(yields,1);assert.equal(computes,1);
});
test('verified workspace reuse requires the full current token, native evidence and binding',async()=>{
 const head={format:'tisya.workspace-head/1',owner:'a',revision:9,token:'t'};
 const storage={get:async()=>null,set:async()=>{},workspaceToken:()=>head.token};
 const cache=createFinalProjectionCache({storage});
 const input={bundle:{local_revision:9},messages:[{uid:'u',text:'same'}],proof:{contextKey:'a'},playerBinding:{entityId:'p'},manualReview:true};
 await cache.adopt('a',input,{bundle:input.bundle});
 assert.equal(cache.matchesWorkspace('a',input,head),true);
 for(const bad of [null,{...head,token:'new'},{...head,owner:'b'},{...head,revision:10}])assert.equal(cache.matchesWorkspace('a',input,bad),false);
 for(const delta of [{proof:{}},{playerBinding:null},{messages:[]},{manualReview:false}])assert.equal(cache.matchesWorkspace('a',{...input,...delta},head),false);
});

test('verified overlapping reads avoid serializing the bundle twice and isolate every consumer',async()=>{
 const cache=createFinalProjectionCache({storage:{get:async()=>null,set:async()=>{}}});
 const head={format:'tisya.workspace-head/1',owner:'A',revision:3,token:'T'};
 let serialized=0,computed=0;
 const input=()=>({bundle:{local_revision:3,get rows(){serialized++;return ['large'];}},messages:['a'],proof:{contextKey:'A',swipe:1},playerBinding:{owner:'x'},scope:{branch:1},manualReview:true});
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const compute=async()=>{computed++;await gate;return {values:[1]};};
 const a=cache.project('A',input(),compute,head),b=cache.project('A',input(),compute,head);
 assert.equal(serialized,1);assert.equal(cache.report().sharedInputKeys,1);
 for(const diff of [{messages:['b']},{proof:{contextKey:'A',swipe:2}},{playerBinding:null},{scope:{branch:2}},{manualReview:false}]){
  const other=cache.project('A',{...input(),...diff},async()=>({fresh:true}),head);
  assert.equal((await other).fresh,true);
 }
 const oldCount=serialized;
 for(const proof of [null,{...head,token:'other'},{...head,revision:4},{...head,owner:'B'}]){
  const copy=cache.project('A',input(),compute,proof);copy.catch(()=>{});
 }
 assert.equal(serialized,oldCount+4);
 release();const [first,second]=await Promise.all([a,b]);first.values[0]=7;assert.equal(second.values[0],1);
 assert.equal(computed,1);assert.equal(cache.report().inflight,0);
 await cache.flush();
});

test('a failed verified projection releases the in-flight proof for a retry',async()=>{
 const cache=createFinalProjectionCache({storage:{get:async()=>null,set:async()=>{}}});
 const head={format:'tisya.workspace-head/1',owner:'A',revision:1,token:'head'},request=compute=>cache.project('A',{bundle:{local_revision:1}},compute,head);
 const bad=()=>{throw Error('synthetic failure');};
 await Promise.all([assert.rejects(request(bad),/synthetic/),assert.rejects(request(bad),/synthetic/)]);
 assert.equal((await request(()=>({ok:true}))).ok,true);assert.equal(cache.report().serializedInputs,2);await cache.flush();
});

test('current-only hot restores copy forms without the journal and leave the full snapshot isolated',async()=>{
 const head={format:'tisya.workspace-head/1',owner:'owner',token:'one',revision:2};
 const storage={get:async()=>null,stat:async()=>head,workspaceToken:()=>head.token,set:async()=>{}};
 const cache=createFinalProjectionCache({storage});
 const bundle={state:{tables:{row:{name:'original'}}},local_revision:2,journal:{entries:[{text:'private history'}]},manual_edits:[{uid:'before'}]};
 const input={messages:[],proof:{contextKey:'chat'}};
 await cache.adopt('owner',{...input,bundle},{bundle,phone_bootstrap_hydration:[{ok:true}]});
 const read=()=>cache.restore('owner',input,null,true);
 const a=await read(),b=await read();assert.deepEqual(a.bundle.journal.entries,[]);
 a.bundle.state.tables.row.name='mutated';a.bundle.manual_edits.length=0;
 assert.equal(b.bundle.state.tables.row.name,'original');assert.equal(b.bundle.manual_edits.length,1);
 assert.deepEqual((await cache.restore('owner',input)).bundle,bundle);
 await cache.flush();
});

test('an exact new pair computes once without a blocking digest and persists the complete verified result',async()=>{
 const head={format:'tisya.workspace-head/1',owner:'A',revision:4,token:'commit-A'};
 let reads=0,digests=0;const writes=[];
 const storage={get:async()=>{reads++;return null;},stat:async()=>head,workspaceToken:()=>head.token,set:async(k,v)=>writes.push(v)};
 const tasks={run:async(k,v,fallback)=>{digests++;return fallback();}};
 const cache=createFinalProjectionCache({storage,tasks});
 const input=(messages,extra={})=>({bundle:{local_revision:4,pad:'x'.repeat(70000)},messages,manualReview:true,
  proof:{contextKey:'A',nativeMessages:messages.map(m=>({mes:m.text,is_user:m.role==='user'}))},...extra});
 const rows=[{role:'user',uid:'1',text:'One'}];
 const prior=input(rows);
 const next=input([...rows,{role:'user',uid:'2',text:'Two'},{role:'assistant',uid:'3',text:'Three'}]);
 await cache.adopt('A',prior,{old:true});assert.equal(await cache.restore('A',next),null);assert.equal(reads,0);
 let calls=0;
 const run=()=>cache.project('A',next,async()=>({n:++calls}),head);
 const [a,b]=await Promise.all([run(),run()]);assert.equal(calls,1);a.n=8;assert.equal(b.n,1);
 assert.equal(cache.report().appendProjections,1);assert.equal(reads,0);assert.equal(digests,0);
 await cache.flush();assert.equal(digests,1);assert.equal(writes[0].value.n,1);assert.ok(writes[0].signature);
 for(const [patch,key] of [[v=>v.messages[0].text='edit',head],[v=>v.proof.nativeMessages[0].mes='changed',head],
  [v=>v.messages[2].uid='1',head],[v=>v.proof.nativeMessages[2].swipe_id=1,head],[v=>v.manualReview=false,head],
  [()=>{},{...head,token:'changed'}],[()=>{},null]]){
  await cache.adopt('A',prior,{old:true});const candidate=structuredClone(next);patch(candidate);
  const count=digests;
  await cache.project('A',candidate,async()=>({n:1}),key);
  assert.equal(digests,count+1);assert.equal(cache.report().appendProjections,1);
 }
 await cache.flush();
});

test('timer defers old projection hashes during a reply, then persists only the latest snapshot',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const digests=[],writes=[];
 let active=true;
 const cache=createFinalProjectionCache({persistDelay:10,deferPersist:()=>active,
  storage:{set:async(key,value)=>writes.push(value.value.turn)},
  tasks:{run:async(kind,bytes)=>{digests.push([kind,JSON.parse(bytes).input.bundle.local_revision]);return 'signature';}}
 });
 const save=turn=>cache.adopt('local',{bundle:{local_revision:turn,material:'a'.repeat(70000)}},{turn});
 await save(1);
 t.mock.timers.tick(10);
 assert.equal(cache.report().persistDeferrals,1);assert.equal(cache.report().unsaved,1);
 assert.deepEqual(digests,[]);assert.deepEqual(writes,[]);
 await save(2);active=false;
 t.mock.timers.tick(10);
 assert.deepEqual(digests,[['digest',2]]);
 await cache.flush();
 assert.deepEqual(writes,[2]);assert.equal(cache.report().unsaved,0);
});

test('manual boundaries bypass timer deferral and a continuously busy tab still gets a cache',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const writes=[];
 const cache=createFinalProjectionCache({persistDelay:10,deferPersist:()=>true,
  storage:{set:async(key,value)=>writes.push(value.value.turn)}});
 await cache.adopt('chat',{bundle:{local_revision:1}},{turn:1});
 t.mock.timers.tick(10);
 assert.equal(cache.report().persistDeferrals,1);
 await cache.flush();assert.deepEqual(writes,[1]);
 await cache.adopt('chat',{bundle:{local_revision:2}},{turn:2});
 for(let n=0;n<2;n++)t.mock.timers.tick(10);
 assert.equal(cache.report().persistDeferrals,3);assert.equal(cache.report().unsaved,1);
 t.mock.timers.tick(10);
 assert.equal(cache.report().unsaved,0);
 await cache.flush();assert.deepEqual(writes,[1,2]);
});

test('identical chats recompile cached materials on a form protocol upgrade and reuse the current result',async()=>{
 const disk=new Map(),storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v))};
 const previous=createFinalProjectionCache({storage,version:'tisya-matrix-final-v4-quote-1'});
 const input={bundle:{revision:1},messages:[{uid:'m',text:'未变'}]};
 await previous.adopt('chat',input,{materials:{guide:'过时规则'}});await previous.flush();
 const next=createFinalProjectionCache({storage});
 const view=await next.project('chat',input,()=>({materials:{guide:'本轮规则'}}));await next.flush();
 assert.equal(view.materials.guide,'本轮规则');assert.equal(next.report().diskHits,0);
 const cold=createFinalProjectionCache({storage});
 const current=await cold.project('chat',input,()=>assert.fail('same version must be reusable'));
 assert.equal(current.materials.guide,'本轮规则');assert.equal(cold.report().diskHits,1);
});

test('large projections evict prior owners without stranding a dirty flush timer',async()=>{
 const saved=new Map(),cache=createFinalProjectionCache({storage:{get:async k=>saved.get(k),set:async(k,v)=>saved.set(k,v)}});
 await cache.project('A',{value:1},()=>({a:1}));
 await cache.project('B',{value:'x'.repeat(2*1024*1024)},()=>({b:2}));
 await cache.flush();
 assert.equal(cache.report().unsaved,0);assert.equal(saved.size,2);assert.equal(cache.report().pending,1);
});

test('compact admission needs a committed token, cannot hit by input digest, and skips stale writes',async()=>{
 const owner='chat',db=new Map(),tokens=new WeakMap(),input={bundle:{state:{name:'first'},local_revision:2,journal:{entries:[{undo:'private'}]}},
  messages:[{uid:'a',text:'hello'}],proof:{nativeMessages:[{swipes:['one','two'],swipe_id:0}]}};
 let token='head-1';
 const storage={stat:async()=>({owner,format:'tisya.workspace-head/1',revision:2,token}),workspaceToken:b=>tokens.get(b),
  get:async k=>structuredClone(db.get(k)),set:async(k,v)=>db.set(k,structuredClone(v))};
 const make=()=>createFinalProjectionCache({storage,lowMemory:true,ownComputed:true});
 const cache=make(),value={bundle:input.bundle};
 await cache.adopt(owner,input,value);assert.equal(cache.report().pending,0);
 tokens.set(input.bundle,token);await cache.adopt(owner,input,value);
 input.bundle.state.name='changed';
 assert.equal((await cache.restore(owner,input)).bundle.state.name,'first');
 await cache.flush();const row=db.get('derived:final-projection:chat');
 assert.equal(row.signature,null);assert.equal(row.workspace.token,token);assert.deepEqual(row.value.bundle.journal.entries,[]);
 assert.equal(input.bundle.journal.entries.length,1);
 const cold=make(),restored=await cold.restore(owner,input);assert.equal(restored.bundle.state.name,'first');
 restored.bundle.state.name='user edit';assert.equal((await cold.restore(owner,input)).bundle.state.name,'first');
 input.proof.nativeMessages[0].swipe_id=1;assert.equal(await cold.restore(owner,input),null);
 assert.equal(await make().restore(owner,input),null);
 const direct=await cold.project(owner,input,async()=>({bundle:input.bundle}));
 assert.equal(direct.bundle.journal.entries.length,1);assert.equal(cold.report().serializedInputs,0);
 await cache.adopt(owner,input,value);token='head-2';await cache.flush();
 assert.equal(db.get('derived:final-projection:chat').workspace.token,'head-1');
 assert.equal(await cache.restore(owner,input),null);
});

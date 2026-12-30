import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs';
import {createWorkspaceDispatcher} from '../engine/lifecycle.mjs';

const stale={code:'DISPATCH_STALE'};
const secret='private-canary';
const binding=(recordId,field)=>({tableId:'people',recordId,field});
const format=(compute=value=>({value}))=>({
 pure:true,compute,validate:result=>Object.hasOwn(result,'value')&&Object.keys(result).length===1
});
function setup(spec={}){
 const state={tables:{people:{a:{values:{name:{text:'A'},age:88},states:{age:'unknown'}},b:{values:{age:0}}}}};
 const workspace=createWorkspaceDispatcher({capture:()=>()=>true});
 const select=workspace.reader(fn=>fn({state,revision:1,contextKey:'test'}));
 const q=createWorkspaceQueries({select,current:()=>true,permit:()=>true,
  bindings:{name:binding('a','name'),alias:binding('a','name'),age:binding('b','age'),pending:binding('a','age')},
  tools:{format:format()},...spec});
 return {q,workspace,state,select,left:q.bind('left'),right:q.bind('right')};
}

test('three panels share one authorized read and two physical fields, with detached per-key results',async()=>{
 const {q,state,workspace,select,left,right}=setup();
 let reads=0;
 const source=state.tables.people.a.values.name;
 Object.defineProperty(state.tables.people.a.values,'name',{get(){reads++;return source;}});
 Object.defineProperty(state.tables.people.b.values,'name',{get(){throw Error(secret);}});
 const [one,both,two,revision]=await Promise.all([
  left.read(['name']),right.read(['alias','age','name']),left.read(['age']),select(s=>s.revision)
 ]);
 assert.equal(workspace.report().reads,1);
 assert.equal(revision,1);
 assert.deepEqual(one,{name:{state:'known',value:{text:'A'}}});
 assert.deepEqual(two,{age:{state:'known',value:0}});
 assert.equal(q.report().reads,3);
 assert.equal(q.report().batches,1);
 assert.equal(q.report().fields,2);
 assert.equal(reads,1);
 both.name.value.text='edited';
 assert.equal(both.alias.value.text,'A');
 assert.equal(one.name.value.text,'A');
 assert.equal(source.text,'A');
 source.text='updated at same revision';
 assert.equal((await left.read(['name'])).name.value.text,source.text);
 assert.equal(reads,2);
 assert.deepEqual(await right.read(['pending']),{pending:{state:'unknown',value:null}});
 assert.equal(q.report().retained,0);
});

test('one invalid alias does not affect other callers and its private validation error never escapes',async()=>{
 const {q,left,right}=setup({bindings:{
  good:{...binding('a','name'),validate:value=>value.text==='A'},
  bad:{...binding('a','name'),validate:()=>{throw Error(secret);}}
 }});
 const [bad,good]=await Promise.allSettled([left.read(['bad']),right.read(['good'])]);
 assert.equal(good.value.good.value.text,'A');
 assert.equal(bad.reason.message,'DISPATCH_FAILED');
 assert.equal(q.report().fields,1);
 assert.equal(q.report().failed,1);
 assert.ok(!JSON.stringify([q.report(),bad.reason]).includes(secret));
});

test('authorization precedes selection and is rechecked on delivery for each waiter',async()=>{
 const selected=Promise.withResolvers(),release=Promise.withResolvers();
 let allowed=true;
 const {q,left,right}=setup({
  permit:(owner,key,mode)=>mode==='read'&&(owner==='right'||allowed&&key==='age'),
  select:async fn=>{
   await Promise.resolve();
   const result=fn({state:{tables:{people:{b:{values:{age:false}}}}}});
   selected.resolve();await release.promise;
   return result;
  }
 });
 await assert.rejects(left.read(['name']),{code:'DISPATCH_DENIED'});
 assert.equal(q.report().batches,0);
 const a=left.read(['age']),b=right.read(['age']);
 await selected.promise;
 allowed=false;
 release.resolve();
 await assert.rejects(a,stale);
 assert.equal((await b).age.value,false);
 assert.equal(q.report().fields,1);
 assert.deepEqual(Object.keys(left),['read','call']);
});

test('closing or resetting cancels pending reads even if the host never resolves',async()=>{
 const {q,left}=setup({select:()=>new Promise(()=>{})});
 const pending=left.read(['name']);
 q.reset();
 await assert.rejects(pending,stale);
 const next=left.read(['name']);
 q.close();
 await assert.rejects(next,stale);
 await assert.rejects(left.read(['name']),stale);
 assert.equal(q.report().active,0);
});

test('actual inputs, including units, determine sharing and each consumer gets an independent result',async()=>{
 const {q,left,right}=setup();
 const data={a:[0,'x'],b:false};
 const values=await Promise.all(Array.from({length:64},(_,i)=>i%2?left.call('format',data):right.call('format',{b:false,a:[0,'x']})));
 data.a[0]=2;
 values[0].value.a[0]=9;
 assert.equal(values[1].value.a[0],0);
 assert.deepEqual(await left.call('format',{b:false,a:[0,'x']}),values[1]);
 assert.equal(q.report().started,1);
 assert.equal(q.report().joined,63);
 assert.equal(q.report().reused,1);
 for(const value of [0,false,'',null,'0',{value:1,unit:'day'},{value:1,unit:'year'},[1,2],[2,1]]){
  assert.deepEqual(await left.call('format',value),{value});
 }
 assert.equal(q.report().started,10);
 const circular={};circular.x=circular;
 for(const bad of [undefined,Infinity,NaN,new Date(),Array(2),BigInt(1),circular,'x'.repeat(262145)]){
  await assert.rejects(left.call('format',bad),{code:'DISPATCH_INPUT'});
 }
 assert.equal(q.report().started,10);
});

test('only registered pure providers can share, and a failing or extra output never enters the cache',async()=>{
 for(const patch of [{pure:false},{reads:['stock']},{writes:['stock']},{dependsOn:{}},{kind:'command'},{validate:undefined}]){
  assert.throws(()=>setup({tools:{bad:{...format(),...patch}}}),{code:'DISPATCH_DEFINITION'});
 }
 let attempt=0;
 const {q,left,right}=setup({tools:{format:format(input=>{
  if(!input)return {value:false};
  if(++attempt===1)throw Error(secret);
  return attempt===2?{value:0,secret}:{value:1};
 })}});
 const [a,b,ok]=await Promise.allSettled([left.call('format',secret),right.call('format',secret),left.call('format',false)]);
 assert.equal(a.reason.message,'DISPATCH_FAILED');
 assert.equal(b.reason.message,'DISPATCH_FAILED');
 assert.equal(ok.value.value,false);
 await assert.rejects(left.call('format',secret),{code:'DISPATCH_FAILED'});
 assert.deepEqual(await right.call('format',secret),{value:1});
 assert.equal(q.report().failed,2);
 assert.ok(Object.values(q.report()).every(Number.isSafeInteger));
 assert.ok(!JSON.stringify(q.report()).includes(secret));
});

test('revocation or cancellation affects one consumer, the last departure aborts the shared operation',async()=>{
 let allowed=true;
 const running=Promise.withResolvers(),resume=Promise.withResolvers();
 const {q,left,right}=setup({tools:{format:format(async(value,signal)=>{
  running.resolve(signal);await resume.promise;return {value};
 })},permit:owner=>owner!=='left'||allowed});
 const abort=new AbortController();
 const denied=left.call('format',1),cancel=right.call('format',1,{signal:abort.signal}),ok=right.call('format',1);
 const shared=await running.promise;
 allowed=false;abort.abort();resume.resolve();
 await assert.rejects(cancel,stale);
 await assert.rejects(denied,stale);
 assert.equal(shared.aborted,false);
 assert.deepEqual(await ok,{value:1});
 await assert.rejects(left.call('format',1),{code:'DISPATCH_DENIED'});
 assert.equal(q.report().started,1);
 const entered=Promise.withResolvers(),last=new AbortController();
 const hanging=setup({tools:{format:format((value,signal)=>{entered.resolve(signal);return new Promise(()=>{});})}});
 const wait=hanging.left.call('format',1,{signal:last.signal});
 const only=await entered.promise;
 last.abort();
 await assert.rejects(wait,stale);
 assert.equal(only.aborted,true);
 assert.equal(hanging.q.report().active,0);
});

test('timeout frees a concurrency slot and a late completion cannot replace the retry',async()=>{
 const gate=Promise.withResolvers();
 let runs=0;
 const {q,left,right}=setup({timeoutMs:30,limit:1,tools:{format:format(()=>++runs===1?gate.promise:{value:'retry'})}});
 const jobs=[left.call('format',1),right.call('format',1)];
 const result=await Promise.allSettled(jobs);
 assert.ok(result.every(x=>x.reason.code==='DISPATCH_TIMEOUT'));
 assert.equal(q.report().timedOut,1);
 assert.equal((await left.call('format',1)).value,'retry');
 gate.resolve({value:'late'});
 assert.equal((await right.call('format',1)).value,'retry');
 assert.equal(q.report().active,0);
});

test('bounded per-scope reuse ends on reset, signal, or a different provider instance',async()=>{
 const abort=new AbortController();
 const {left,q}=setup({capacity:2,signal:abort.signal});
 for(const v of [1,2,1,3,2])await left.call('format',v);
 assert.equal(q.report().started,4);
 assert.equal(q.report().retained,2);
 const other=setup({tools:{format:format(()=>({value:'other'}))}});
 assert.equal((await other.left.call('format',1)).value,'other');
 const old=left.call('format',2);
 q.reset();
 await assert.rejects(old,stale);
 assert.equal(q.report().retained,0);
 await left.call('format',2);
 assert.equal(q.report().started,5);
 abort.abort();
 await assert.rejects(left.call('format',2),stale);
 assert.equal(q.report().retained,0);
});

test('bounded execution rechecks permissions for queued tools before invoking them',async()=>{
 const running=Promise.withResolvers(),release=Promise.withResolvers(),seen=[];
 let valid=true;
 const {q,left,right}=setup({limit:1,permit:owner=>owner==='right'||valid,
  tools:{format:format(async value=>{
   seen.push(value);
   if(value===1){running.resolve();await release.promise;}
   return {value};
  })}});
 const first=right.call('format',1),denied=left.call('format',2),next=right.call('format',3);
 await running.promise;
 assert.deepEqual(seen,[1]);
 valid=false;release.resolve();
 await assert.rejects(denied,stale);
 assert.equal((await first).value,1);
 assert.equal((await next).value,3);
 assert.deepEqual(seen,[1,3]);
 assert.equal(q.report().active,0);
});

test('reset discards a running calculation before its replacement and ignores a late result',async()=>{
 const entered=Promise.withResolvers(),old=Promise.withResolvers();
 let called=0;
 const {q,left}=setup({tools:{format:format((value,signal)=>{
  if(++called===1){entered.resolve(signal);return old.promise;}
  return {value:'fresh'};
 })}});
 const first=left.call('format',false);
 const signal=await entered.promise;
 q.reset();
 await assert.rejects(first,stale);
 assert.equal(signal.aborted,true);
 assert.equal((await left.call('format',false)).value,'fresh');
 old.resolve({value:'superseded'});
 await Promise.resolve();
 assert.equal((await left.call('format',false)).value,'fresh');
 assert.equal(called,2);
});

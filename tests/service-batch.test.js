import test from 'node:test'
import assert from 'node:assert/strict'
import {createBatchWindow,createBatchReader,oncePerKey} from '../engine/service-batch.mjs'
import {createWorkspaceDispatcher} from '../engine/lifecycle.mjs'
import {createWorkspaceQueries} from '../engine/workspace-queries.mjs'
import {createBookWorkspace} from '../engine/worldbook-workspace.mjs'

test('a scoped key stores falsy outcomes once and a failed calculation cannot mask a retry',()=>{
 const cache=new Map()
 for(const value of [0,false,null,undefined,'']){
  assert.equal(oncePerKey(cache,value,()=>value),value)
  assert.equal(oncePerKey(cache,value,()=>assert.fail()),value)
 }
 assert.throws(()=>oncePerKey(cache,'x',()=>{throw Error('retry')}))
 assert.equal(oncePerKey(cache,'x',()=>1),1)
})

test('the same synchronous window separates intents and detaches all keys before dispatch',async()=>{
 let epoch=1
 const get=createBatchWindow(key=>({key,epoch}),group=>group.epoch===epoch)
 const first=get('event1')
 assert.equal(get('event1'),first)
 assert.notEqual(get('event2'),first)
 epoch++
 const second=get('event1')
 assert.notEqual(second,first)
 const late=Promise.resolve().then(()=>get('event2'))
 const other=get('event2')
 assert.notEqual(await late,other)
 assert.notEqual(get('event1'),second)
})

test('overflow rejects just the affected request and snapshots cannot join late or revoked batches',async()=>{
 let visit=1
 const calls=[],held=Promise.withResolvers(),entered=Promise.withResolvers()
 const read=createBatchReader({
  prepare:items=>items.slice(),identify:key=>key,limit:2,
  capture(){const stamp=visit;return ()=>stamp===visit},
  overflow(){throw Error('full')},stale(){throw Error('stale')},
  load(items){
   calls.push(items)
   if(calls.length===1){entered.resolve();return held.promise}
   return items.map(key=>({key,visit}))
  }
 })
 const first=read(['a','a']),bad=read(['b','c']),second=read(['a','d'])
 await assert.rejects(bad,/full/)
 await entered.promise
 assert.deepEqual(calls,[['a','d']])
 visit++
 const next=await read(['a','a'])
 assert.deepEqual(calls,[['a','d'],['a']])
 assert.deepEqual(next,[{key:'a',visit:2},{key:'a',visit:2}])
 assert.notEqual(next[0],next[1])
 held.resolve([0,false])
 await Promise.all([assert.rejects(first,/stale/),assert.rejects(second,/stale/)])
})

test('a workspace read leaves a synchronous selector immediately and reopens after cancellation',async()=>{
 let selections=0
 const query=createWorkspaceQueries({
  select:fn=>fn({state:{tables:{r:{one:{values:{x:++selections}}}}}}),
  current:()=>true,permit:()=>true,bindings:{x:{tableId:'r',recordId:'one',field:'x'}}
 })
 const {read}=query.bind('reader')
 const both=await Promise.all([read(['x']),read(['x'])])
 assert.deepEqual(both.map(x=>x.x.value),[1,2])
 const abort=new AbortController()
 const stale=read(['x'],{signal:abort.signal})
 abort.abort()
 const fresh=read(['x'])
 await assert.rejects(stale,{code:'DISPATCH_STALE'})
 assert.equal((await fresh).x.value,4)
 assert.equal(query.report().active,0)
})

test('worldbook names coalesce only inside the current visit and one malformed request cannot poison the group',async()=>{
 const seen=[],book='scope-canary'
 const workspace=createBookWorkspace({
  capture:()=>({key:book,settings:{story:{referenceBooks:[book]}},valid:()=>true}),
  settled:async()=>{},definitions:()=>null,
  select:fn=>fn({contextKey:'test',revision:0,state:{runtime:{}}}),
  load:()=>[{name:book,entries:[{uid:0,content:'@tisya/1\n@entry 句\n---\n示例'}]}],
  projectObjects:(_,requests)=>{
   seen.push(requests.map(r=>r.name))
   return requests.map(r=>({zero:0,no:false})[r.name]??null)
  }
 })
 const read=workspace.api.readObjects
 const ask=(...keys)=>keys.map(name=>({book,name}))
 const old=read(ask('before'))
 workspace.reset()
 const req=ask('zero','no','zero')
 const a=read(req)
 req[0].name='mutated'
 const b=read(ask('no','missing')),bad=read([{...ask('before')[0],field:'hidden'}])
 await Promise.all([assert.rejects(old,{code:'BOOK_STALE'}),assert.rejects(bad,{code:'BOOK_MODEL'})])
 assert.deepEqual(await a,[0,false,0])
 assert.deepEqual(await b,[false,null])
 assert.deepEqual(seen,[['zero','no','missing']])
 assert.equal(workspace.report().reads,1)
 assert.doesNotMatch(JSON.stringify(workspace.report()),/canary|mutated|hidden/)
})

test('round retention admits hits, joins and retries without ever evicting a completed result',async()=>{
 const held=Promise.withResolvers()
 const provider={pure:true,validate:Number.isFinite,compute:value=>value===1?held.promise:value}
 const options={current:()=>true,permit:()=>true,select:()=>{},tools:{f:provider},retainAll:true,capacity:2}
 for(const invalid of [{retainAll:'yes'},{capacity:0}]){
  assert.throws(()=>createWorkspaceQueries({...options,...invalid}),{code:'DISPATCH_DEFINITION'})
 }
 const query=createWorkspaceQueries(options),owner=query.bind('owner')
 const one=owner.call('f',1),other=owner.call('f',2),joined=owner.call('f',1)
 await assert.rejects(owner.call('f',3),{code:'DISPATCH_BUSY'})
 assert.equal(await other,2)
 assert.equal(await owner.call('f',2),2)
 await assert.rejects(owner.call('f',3),{code:'DISPATCH_BUSY'})
 held.resolve(1)
 assert.deepEqual(await Promise.all([one,joined]),[1,1])
 assert.equal(await owner.call('f',1),1)
 assert.equal(query.report().started,2)
 assert.equal(query.report().retained,2)
 query.reset()
 assert.equal(await owner.call('f',3),3)
 query.close()
})

test('arguments and provider results never execute accessors or join under a stripped key',async()=>{
 let calls=0,getters=0
 const get=()=>{getters++;return 'private-canary'}
 const input=Object.defineProperty({},'secret',{get,enumerable:true})
 const hidden=Object.defineProperty({},'secret',{value:'private-canary'})
 const list=Object.defineProperty([],'0',{get,enumerable:true})
 const query=createWorkspaceQueries({
  current:()=>true,permit:()=>true,select:()=>{},
  tools:{s:{pure:true,compute:x=>{calls++;return x===1?input:0},validate:()=>true}}
 })
 const owner=query.bind('owner')
 await owner.call('s',{})
 await assert.rejects(owner.read(list),{code:'DISPATCH_INPUT'})
 for(const value of [input,hidden,[input],list]){
  await assert.rejects(owner.call('s',value),{code:'DISPATCH_INPUT'})
 }
 await assert.rejects(owner.call('s',1),{code:'DISPATCH_FAILED'})
 assert.equal(getters,0)
 assert.equal(calls,2)
 assert.equal(query.report().retained,1)
 assert.doesNotMatch(JSON.stringify(query.report()),/private-canary/)
 query.close()
})

test('delivery joins by identity only while pending, source retention never extends to payloads',async()=>{
 let live=true,runs=0
 const dispatcher=createWorkspaceDispatcher({capture:()=>()=>live})
 const ctx=dispatcher.openContext(()=>true),payload={source:'private-canary'}
 const send=()=>++runs
 const a=ctx.dispatch(payload,send),b=ctx.dispatch(payload,send)
 assert.equal(a,b)
 const distinct=ctx.dispatch({...payload},send)
 assert.deepEqual(await Promise.all([a,distinct]),[1,2])
 assert.equal(await ctx.dispatch(payload,send),3)
 await assert.rejects(ctx.dispatch(payload,()=>{throw Error('retry')}),/retry/)
 assert.equal(await ctx.dispatch(payload,send),4)
 assert.equal(await ctx.once(payload,send),5)
 assert.equal(await ctx.once(payload,send),5)
 assert.equal(dispatcher.report().contextChecks,5)
 assert.equal(dispatcher.report().contextJoined,1)
 assert.equal(dispatcher.report().contextReads,1)
 assert.equal(dispatcher.report().contextShared,1)
 assert.doesNotMatch(JSON.stringify(dispatcher.report()),/private-canary/)
 const old=ctx.dispatch(payload,send)
 live=false
 await assert.rejects(old,{code:'PREPARATION_STALE'})
 assert.equal(runs,5)
 assert.throws(()=>ctx.dispatch(payload,send),{code:'PREPARATION_STALE'})
})

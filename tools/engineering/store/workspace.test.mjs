import assert from 'node:assert/strict'
import test from 'node:test'
import {createWorkspace} from './workspace.mjs'
import {compose,provide} from '../base/base.mjs'

const lost={code:'STORE_STALE'},denied={code:'STORE_UNAVAILABLE'}
const fixture={name:'sample',age:{value:0,unit:'year'},active:false}
const keysAllowed=k=>Object.hasOwn(fixture,k)
const proof=(keys,revision=1,token='one')=>({revision,token,
 values:Object.fromEntries(keys.map(k=>[k,fixture[k]]))})
function make(options={}){
 const ctl=new AbortController(),loads=[]
 const store=createWorkspace({signal:ctl.signal,load:keys=>{loads.push(keys);return proof(keys)},
  allowed:keysAllowed,...options})
 return {store,ctl,loads}
}
test('a single opening with 64 overlapping subscribers, no whole-record result',async()=>{
 const {store,loads}=make()
 const r=await Promise.all(Array.from({length:64},(_,i)=>store.read(i%2?['age','name','age']:['name'])))
 assert.deepEqual(loads,[['name','age']])
 assert.deepEqual(r[0],{revision:1,values:{name:'sample'}})
 r[1].values.age.value=2
 assert.equal(r[3].values.age.value,0)
 assert.equal((await store.read(['age'])).values.age.value,0)
 assert.equal(loads.length,1)
 assert.equal(store.report().reused,95)
})
test('another request for an in-flight field joins the same proof',async()=>{
 const gate=Promise.withResolvers(),began=Promise.withResolvers()
 const {store}=make({load:async keys=>{began.resolve();await gate.promise;return proof(keys)}})
 const p=store.read(['age'])
 await began.promise
 const q=store.read(['age'])
 gate.resolve()
 assert.deepEqual(await p,await q)
 assert.equal(store.report().loads,1)
})
test('late missing field only reads the gap and still checks the stamp',async()=>{
 const {store,loads}=make()
 await store.read(['name'])
 const r=await store.read(['active','name'])
 assert.deepEqual(loads,[['name'],['active']])
 assert.deepEqual(r.values,{active:false,name:'sample'})
})
test('late supplemental field cannot disagree with a pinned revision or token',async()=>{
 for(const [revision,token] of [[1,'two'],[2,'one'],[2,'two']]){
  let changed=false
  const {store}=make({load:keys=>changed?proof(keys,revision,token):proof(keys)})
  const old=store.signal
  await store.read(['name'])
  changed=true
  await Promise.all([store.read(['age','name']),store.read(['name'])].map(p=>assert.rejects(p,lost)))
  assert.equal(old.aborted,true)
  assert.equal(store.report().retained,0)
  assert.equal((await store.read(['age'])).revision,revision)
 }
})
test('missing cell does not poison other requests or turn into a negative cache',async()=>{
 const seen=[]
 const {store}=make({load(keys){seen.push(keys);return proof(seen.length===1?['name']:keys)}})
 const [a,b]=await Promise.allSettled([store.read(['name']),store.read(['age','name'])])
 assert.deepEqual(a.value.values,{name:'sample'})
 assert.equal(b.reason.code,'STORE_UNAVAILABLE')
 const fixed=await store.read(['age','name'])
 assert.deepEqual(fixed.values,{name:'sample',age:{value:0,unit:'year'}})
 assert.deepEqual(seen,[['name','age'],['age']])
})
test('fail closed on missing proof, surprise fields, corrupt values and adapter failure',async()=>{
 for(const bad of [null,{...proof(['name']),revision:-1},{...proof(['name']),token:''},
     proof(['name','age']),{...proof(['name']),values:{name:()=>1}},new Error('PRIVATE_CANARY')]){
  const {store}=make({load(){if(bad instanceof Error)throw bad;return bad}})
  const batch=store.signal
  await assert.rejects(store.read(['name']),denied)
  assert.equal(batch.aborted,true)
  assert.equal(store.report().retained,0)
  assert.ok(!JSON.stringify(store.report()).includes('PRIVATE_CANARY'))
 }
})
test('no unknown keys, queries, inherited names or default wildcard',async()=>{
 const {store,loads}=make({allowed:key=>{if(key==='boom')throw Error('secret');return key==='name'}})
 for(const keys of [undefined,[],{},'name',['name',1],['constructor'],['age'],['*'],['boom'],['name.x'],Array(257).fill('name')])
  await assert.rejects(store.read(keys),denied)
 assert.equal(loads.length,0)
})
test('a rejected request never expands a concurrent authorized request',async()=>{
 const {store,loads}=make({allowed:k=>k==='name'})
 const r=await Promise.allSettled([store.read(['name','age']),store.read(['name'])])
 assert.deepEqual(loads,[['name']])
 assert.equal(r[0].reason.code,'STORE_UNAVAILABLE')
 assert.deepEqual(r[1].value.values,{name:'sample'})
})
test('abort before first flush does no I/O, late results never repopulate a new batch',async()=>{
 const {store,loads,ctl}=make()
 const old=store.read(['name'])
 ctl.abort()
 await assert.rejects(old,lost)
 await assert.rejects(store.read(['name']),lost)
 assert.equal(loads.length,0)
 assert.equal(store.signal.aborted,true)
 const gate=Promise.withResolvers(),sent=Promise.withResolvers()
 let first=true
 const {store:w}=make({async load(keys,signal){
  if(first){first=false;sent.resolve(signal);await gate.promise;return proof(keys)}
  return proof(keys,2,'two')
 }})
 const pending=w.read(['name']),remote=await sent.promise
 w.invalidate()
 assert.equal(remote.aborted,true)
 await assert.rejects(pending,lost)
 assert.equal((await w.read(['age'])).revision,2)
 gate.resolve()
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(w.report().retained,1)
 assert.equal((await w.read(['age'])).revision,2)
})
test('revoke during loading and while reusing a key',async()=>{
 let granted=true
 const {store}=make({allowed:k=>granted,load:keys=>{granted=false;return proof(keys)}})
 await assert.rejects(store.read(['age']),lost)
 assert.equal(store.report().retained,0)
 granted=true
 const {store:second}=make({allowed:()=>granted})
 await second.read(['name'])
 granted=false
 await assert.rejects(second.read(['name']),denied)
 second.dispose()
 assert.equal(second.report().retained,0)
})
test('notification, explicit refresh, disposal and failed unsubscribe',async()=>{
 let notify,unsub=0
 const {store,loads,ctl}=make({subscribe(fn){notify=fn;return ()=>{unsub++;throw Error('PRIVATE_CANARY')}}})
 const old=store.signal
 await store.read(['age'])
 notify()
 assert.equal(old.aborted,true)
 await store.read(['age'])
 store.invalidate()
 await store.read(['age'])
 assert.equal(loads.length,3)
 ctl.abort()
 store.dispose()
 notify()
 assert.equal(unsub,1)
 assert.equal(store.report().cleanupErrors,1)
 assert.equal(store.report().retained,0)
})
test('author and reader, history and branch are distinct bindings even for the same key',async()=>{
 const values=['author','reader','past','parallel']
 const contexts=values.map(name=>make({load:()=>({revision:1,token:'one',values:{name}})}))
 const r=await Promise.all(contexts.map(({store})=>store.read(['name'])))
 assert.deepEqual(r.map(x=>x.values.name),values)
 contexts[0].ctl.abort()
 assert.equal(contexts[1].store.report().retained,1)
})
test('BASE consumers reject a result invalidated during post-read processing',async()=>{
 const {store}=make()
 const c=compose({signal:store.signal,owners:['READ'],slots:[],allow:()=>true})
 const started=Promise.withResolvers(),finish=Promise.withResolvers()
 const title=provide({id:'read.title.read',kind:'query',owner:'READ',version:1,scope:'story',
  inputs:[],returns:['name'],permissions:['read-title'],reads:['name'],writes:[],receipt:'none',
  onDisable:'release',checks:['formatting-stale']},async()=>{
   const result=await store.read(['name'])
   started.resolve()
   await finish.promise
   return result.values
  })
 await c.preview([title]).apply()
 const pending=c.call(title.spec.id)
 await started.promise
 store.invalidate()
 finish.resolve()
 await assert.rejects(pending,{code:'BASE_STALE'})
 assert.equal(c.report().live,0)
})

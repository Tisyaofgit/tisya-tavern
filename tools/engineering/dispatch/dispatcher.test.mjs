import assert from 'node:assert/strict'
import test from 'node:test'
import {provide} from '../base/base.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from './dispatcher.mjs'
import {bindDisplay} from './refresh.mjs'

const spec={id:'form.value.render',owner:'FORM',kind:'query',scope:'story',version:1,inputs:['value'],
 returns:['shown'],permissions:['render'],reads:[],writes:[],checks:['display'],receipt:'none',onDisable:'release'}
const echo=({value})=>({shown:value})
const deferred=()=>Promise.withResolvers()
const data={name:'synthetic-private',age:0,adult:false}
const proof=(keys,source=data,r=1)=>({revision:r,token:'v'+r,
 values:Object.fromEntries(keys.filter(k=>Object.hasOwn(source,k)).map(k=>[k,source[k]]))})
function setup({load=keys=>proof(keys),...options}={}){
 const ctl=new AbortController()
 const workspace=createWorkspace({signal:ctl.signal,allowed:k=>Object.hasOwn(data,k),load})
 const settings={workspace,owners:['READ','FORM','WORLD'],slots:['drawer'],allow:()=>true,...options}
 return {ctl,workspace,settings,open:()=>createDispatcher(settings)}
}
async function install(d,compute=echo){
 await d.preview([d.pure(spec,compute)]).apply()
 return value=>d.call(spec.id,{value})
}

test('64 simultaneous callers share one run, receive copies and reuse it on redraw',async()=>{
 const d=setup().open(),call=await install(d)
 const input={a:[0,'x'],b:false}
 const replies=await Promise.all(Array.from({length:64},(_,i)=>call(i%2?input:{b:false,a:[0,'x']})))
 input.a[0]=2
 replies[0].shown.a[0]=5
 assert.equal(replies[1].shown.a[0],0)
 assert.deepEqual(await call({b:false,a:[0,'x']}),replies[1])
 assert.deepEqual(d.report(),{requests:65,started:1,joined:63,reused:1,evicted:0,failed:0,
  timedOut:0,cancelled:0,active:0,retained:1,closed:false})
 await d.dispose()
 assert.equal(d.report().retained,0)
 assert.equal(d.baseReport().live,0)
})
test('units, order, false, zero, null and empty text stay distinct, malformed values do not join',async()=>{
 const d=setup().open(),call=await install(d)
 const inputs=[0,false,'',null,'0',{n:1,u:'day'},{n:1,u:'year'},[1,2],[2,1]]
 assert.deepEqual(await Promise.all(inputs.map(call)),inputs.map(shown=>({shown})))
 const cyclic={}
 cyclic.self=cyclic
 for(const x of [undefined,NaN,Infinity,new Date(),BigInt(1),Array(2),cyclic])
  await assert.rejects(call(x),{code:'DISPATCH_INPUT'})
 assert.equal(d.report().started,inputs.length)
})
test('no sharing across workspaces or provider replacements, even for the same operation name',async()=>{
 const d=setup().open(),other=setup().open()
 const unit=d.pure(spec,echo)
 await d.preview([unit]).apply()
 assert.throws(()=>other.preview([unit]),{code:'DISPATCH_SCOPE'})
 const call=await install(other,()=>({shown:2}))
 assert.deepEqual(await d.call(spec.id,{value:1}),{shown:1})
 assert.deepEqual(await call(1),{shown:2})
 const replaced=await install(d,()=>({shown:3}))
 assert.deepEqual(await replaced(1),{shown:3})
 assert.equal(d.report().started,2)
})
test('no commands, dependencies or implicit reads may be registered as shared tools',()=>{
 const d=setup().open()
 for(const patch of [
  {kind:'command',inputs:['intentRef'],writes:['stock'],returns:['receipt'],receipt:'saved'},
  {reads:['stock']},{dependsOn:{'cast.person.read':1}},{optional:{'cast.person.read':1}},
  {inputs:['fields'],selects:{secret:'private'}}
 ])assert.throws(()=>d.pure({...spec,...patch},echo),{code:'DISPATCH_DEFINITION'})
})
test('partial requests never become a table-by-field product and only valid keys leave STORE',async()=>{
 const batches=[]
 const names=['a.name','b.age','b.name']
 const workspace=createWorkspace({signal:new AbortController().signal,allowed:k=>names.includes(k),
  load:keys=>{batches.push(keys);return proof(keys,{'a.name':'A','b.age':0})}})
 const d=createDispatcher({workspace,owners:[]})
 const [a,b,m]=await Promise.allSettled([d.read(['a.name']),d.read(['b.age']),d.read(['b.name'])])
 assert.deepEqual(batches,[names])
 assert.deepEqual(a.value,{revision:1,values:{'a.name':'A'}})
 assert.deepEqual(b.value,{revision:1,values:{'b.age':0}})
 assert.equal(m.reason.code,'STORE_UNAVAILABLE')
 assert.equal(workspace.report().retained,2)
})
test('losing one caller during a shared operation cannot reveal its result or cancel another',async()=>{
 const started=deferred(),done=deferred()
 let canRead=true
 const d=setup({allow:o=>o!=='READ'||canRead}).open()
 const tool=d.pure(spec,async(input,signal)=>{started.resolve(signal);await done.promise;return echo(input)})
 const panel=owner=>provide({...spec,owner,id:owner.toLowerCase()+'.panel.show',dependsOn:{[spec.id]:1}},
  ({use,input})=>use[spec.id](input))
 await d.preview([tool,panel('READ'),panel('WORLD')]).apply()
 const one=d.call('read.panel.show',{value:1})
 const two=d.call('world.panel.show',{value:1})
 const signal=await started.promise
 canRead=false
 done.resolve()
 await assert.rejects(one,{code:'BASE_STALE'})
 assert.deepEqual(await two,{shown:1})
 assert.equal(signal.aborted,false)
 assert.throws(()=>d.call('read.panel.show',{value:1}),{code:'BASE_DENIED'})
 assert.equal(d.report().started,1)
})
test('closing a view detaches only its own waiter; the last departure cancels unfinished work',async()=>{
 const d=setup().open(),started=[deferred(),deferred()],done=deferred()
 const tool=d.pure(spec,async({value},signal)=>{
  started[value].resolve(signal)
  if(value===0){await done.promise;return {shown:value}}
  return new Promise(()=>{})
 })
 const view=provide({...spec,owner:'READ',id:'read.view.open',kind:'view',scope:'window',
  dependsOn:{[spec.id]:1},entry:{slot:'drawer',order:1,title:'Age'}},
  async({input,use})=>({value:await use[spec.id](input),dispose(){}}))
 await d.preview([view,tool]).apply()
 const {open}=d.menu('drawer')[0]
 const a=open({value:0}),b=open({value:0})
 const signal=await started[0].promise
 await a.close()
 await assert.rejects(a.ready,{code:'BASE_STALE'})
 assert.equal(signal.aborted,false)
 done.resolve()
 assert.deepEqual(await b.ready,{shown:0})
 await b.close()
 const c=open({value:1})
 const cancelled=await started[1].promise
 await c.close()
 await assert.rejects(c.ready,{code:'BASE_STALE'})
 assert.equal(cancelled.aborted,true)
 assert.equal(d.report().active,0)
 assert.equal(d.baseReport().live,0)
})
test('a late result and old cleanup leave the replacement generation intact',async()=>{
 const {workspace,open}=setup()
 const gate=deferred(),started=deferred(),old=open()
 const run=await install(old,()=>{started.resolve();return gate.promise})
 const pending=run(1)
 await started.promise
 workspace.invalidate()
 await assert.rejects(pending,{code:'BASE_STALE'})
 await assert.rejects(old.read(['age']),{code:'DISPATCH_STALE'})
 const current=open(),call=await install(current)
 assert.deepEqual(await call(1),{shown:1})
 gate.resolve({shown:8})
 await old.dispose()
 assert.equal(old.report().retained,0)
 assert.deepEqual(await call(1),{shown:1})
 assert.equal(current.report().started,1)
})
test('failure and malformed replies do not stick, leak diagnostics or affect unrelated jobs',async()=>{
 let retries=0
 const d=setup().open(),call=await install(d,({value})=>{
  if(!value)return {shown:false}
  if(++retries===1)throw Error('synthetic-private')
  if(retries===2)return {shown:true,secret:value}
  return {shown:true}
 })
 const [one,two,ok]=await Promise.allSettled([call(data.name),call(data.name),call(false)])
 for(const x of [one,two])assert.equal(x.reason.message,'DISPATCH_FAILED')
 assert.deepEqual(ok.value,{shown:false})
 await assert.rejects(call(data.name),{code:'DISPATCH_FAILED'})
 assert.deepEqual(await call(data.name),{shown:true})
 assert.equal(d.report().failed,2)
 assert.ok(!JSON.stringify([d.report(),d.baseReport(),one.reason]).includes(data.name))
})
test('timeout releases all waiters; an overdue completion cannot replace the retry',async()=>{
 const gate=deferred()
 let runs=0
 const d=setup({timeoutMs:25}).open(),call=await install(d,()=>++runs===1?gate.promise:{shown:'retry'})
 const results=await Promise.allSettled([call(1),call(1)])
 assert.ok(results.every(x=>x.reason.code==='DISPATCH_TIMEOUT'))
 assert.equal(d.report().timedOut,1)
 assert.deepEqual(await call(1),{shown:'retry'})
 gate.resolve({shown:'late'})
 assert.deepEqual(await call(1),{shown:'retry'})
 assert.equal(d.report().active,0)
})
test('bounded reuse evicts the least recently used entry, capacity zero keeps only in-flight joins',async()=>{
 const d=setup({capacity:2}).open(),call=await install(d)
 for(const v of [1,2,1,3,2])await call(v)
 assert.equal(d.report().started,4)
 assert.equal(d.report().evicted,2)
 assert.equal(d.report().retained,2)
 const no=setup({capacity:0}).open(),run=await install(no)
 await Promise.all([run(1),run(1)])
 await run(1)
 assert.equal(no.report().started,2)
 assert.equal(no.report().retained,0)
})
function display(settings,shown){
 return bindDisplay({...settings,assemble:d=>({units:[],panels:['name','age','adult'].map(field=>({
  unit:provide({...spec,id:'read.'+field+'.show',owner:'READ',inputs:[],reads:[field]},
   async()=>({shown:(await d.read([field])).values[field]})),
  present:result=>shown.push([field,result?.shown??null])
 }))})})
}
test('one confirmed change opens one proof, and only the subscribed fields repaint',async()=>{
 const batches=[],shown=[]
 let current=data
 const {settings,workspace}=setup({load:keys=>{batches.push(keys);return proof(keys,current,batches.length)}})
 const view=display(settings,shown)
 await view.refresh()
 assert.deepEqual(shown,[['name',data.name],['age',0],['adult',false]])
 current={...data,age:18,adult:true}
 await view.refresh(['age','adult','age'])
 current={...data,age:19,adult:true}
 await view.refresh(['age'])
 await view.refresh([])
 assert.deepEqual(batches,[['name','age','adult'],['age','adult'],['age']])
 assert.deepEqual(shown.slice(3),[['age',18],['adult',true],['age',19]])
 assert.equal(workspace.report().invalidations,2)
 assert.deepEqual(view.report(),{rounds:3,displayed:6,unavailable:0,waiting:0})
})
test('when a new commit overtakes an ongoing refresh, still deliver all affected fields once',async()=>{
 const gate=deferred(),started=deferred(),shown=[],batches=[]
 const {settings}=setup({load:keys=>{
  batches.push(keys)
  if(batches.length===1){started.resolve();return gate.promise}
  return proof(keys,{age:19,adult:true},3)
 }})
 const view=display(settings,shown)
 const old=view.refresh(['adult','age'])
 await started.promise
 await view.refresh(['age'])
 gate.resolve(proof(['age','adult'],{age:18,adult:true},2))
 await old
 assert.deepEqual(batches,[['age','adult'],['age','adult']])
 assert.deepEqual(shown,[['age',19],['adult',true]])
 assert.equal(view.report().waiting,0)
})
test('a missing field clears only its own panel, no partial record or raw error',async()=>{
 const shown=[]
 const {settings}=setup({load:keys=>proof(keys,{age:0,adult:false})})
 const view=display(settings,shown)
 await view.refresh()
 assert.deepEqual(Object.fromEntries(shown),{age:0,adult:false,name:null})
 assert.equal(view.report().unavailable,1)
})
test('a host cannot register a command as a display subscriber',async()=>{
 const {settings}=setup()
 let writes=0
 const unit=provide({...spec,id:'form.data.save',kind:'command',inputs:['intentRef'],returns:['receipt'],
  receipt:'saved',writes:['record'],reads:['age']},()=>{writes++;return {receipt:1}})
 const view=bindDisplay({...settings,assemble:()=>({units:[],panels:[{unit,present(){}}]})})
 await assert.rejects(view.refresh(),/DISPATCH_PANEL/)
 assert.equal(writes,0)
})
test('invalid owner proof clears even unaffected panels, recovery requests every masked value',async()=>{
 let valid=true
 const calls=[],shown=[]
 const {settings}=setup({load:keys=>{calls.push(keys);return valid?proof(keys):null}})
 const view=display(settings,shown)
 await view.refresh()
 valid=false
 await view.refresh(['age'])
 assert.equal(view.report().waiting,3)
 assert.equal(view.report().unavailable,3)
 assert.deepEqual(Object.fromEntries(shown),{name:null,adult:null,age:null})
 valid=true
 await view.refresh(['adult'])
 assert.equal(view.report().waiting,0)
 assert.deepEqual(Object.fromEntries(shown),data)
 assert.deepEqual(calls,[['name','age','adult'],['age'],['name','age','adult']])
})
test('a generation lost during asynchronous cleanup cannot return an old read',async()=>{
 const {open,workspace}=setup(),d=open(),started=deferred(),gate=deferred()
 const unit=provide({...spec,inputs:[],reads:['age'],returns:['revision','values']},async({defer})=>{
  await defer(async()=>{started.resolve();await gate.promise})
  return d.read(['age'])
 })
 await d.preview([unit]).apply()
 const call=d.call(unit.spec.id)
 await started.promise
 workspace.invalidate()
 gate.resolve()
 await assert.rejects(call,{code:'BASE_STALE'})
})
test('losing one selected permission during cleanup also invalidates the outer query',async()=>{
 let permitted=true
 const d=setup({allow:(owner,id,p)=>permitted||owner!=='READ'||p!=='see-age'}).open()
 const gate=deferred(),started=deferred()
 const child=provide({...spec,inputs:['fields'],selects:{age:'see-age',name:'see-name'}},()=>({shown:19}))
 const parent=provide({...spec,id:'read.panel.show',owner:'READ',inputs:[],dependsOn:{[spec.id]:1}},
  async({defer,use})=>{
   await defer(async()=>{started.resolve();await gate.promise})
   return use[spec.id]({fields:['age']})
  })
 await d.preview([child,parent]).apply()
 const call=d.call(parent.spec.id)
 await started.promise
 permitted=false
 gate.resolve()
 await assert.rejects(call,{code:'BASE_STALE'})
})
test('closing a workspace releases its bindings without calling a detached presenter',async()=>{
 const gate=deferred(),started=deferred(),shown=[]
 const {settings,ctl}=setup({load:()=>{started.resolve();return gate.promise}})
 const view=display(settings,shown)
 const initial=view.refresh()
 await started.promise
 ctl.abort()
 gate.resolve(proof(['age','name','adult']))
 await initial
 assert.deepEqual(shown,[])
 assert.equal(view.report().waiting,0)
})

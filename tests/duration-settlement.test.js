import {safeDataInspection} from '../inspection-report.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './workspace-fixture.mjs'
const target=field=>({tableId:'T',recordId:'a',field})
const slot=(id,patch={},extra={})=>({id,target:target(id),definition:{key:'period',clock:'world',version:'1',every:5,budget:12,...patch},
 subject:'x',source:id,generation:'1',executor:'workspace',...extra})
const charge={id:'charge',owner:'RULE',reads:['fuel'],writes:['fuel'],needs:['boundary'],run:({upstream,values})=>{
 const pulses=upstream.boundary.edges.filter(x=>x.edge==='pulse').length
 return {changes:{fuel:values.fuel-pulses}}
}}
const options=(extra={})=>({world:'w',clock:'world',version:'1',time:()=>true,current:()=>true,permit:()=>true,
 slots:[slot('timer'),slot('second')],parameters:{fuel:{owner:'RULE',check:x=>Number.isSafeInteger(x)&&x>=0}},
 bindings:{fuel:target('left')},tasks:[charge],...extra})
const event=(type,now,ref=type,id='timer')=>({id,event:{type,ref},now})
const start=event('start',0)
const wake=due=>event('wake',due.wake.at,due.wake.token,due.id)
const read=async host=>(await host.readDatabase()).state.tables.T.a.values
test('concurrent starts and wakes run their effects once across handles and within one handle',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner),seen=[]
 const config=options({tasks:[{...charge,async run(args){
  seen.push(args.input.now)
  await new Promise(resolve=>setImmediate(resolve))
  return charge.run(args)
 }}]})
 const first=host.openDurations(config),second=host.openDurations(config)
 async function together(request,other){
  const [a,b]=await Promise.all([first.run(request),other.run(request)])
  assert.deepEqual([a.status,b.status],['committed','replay'])
  assert.equal(a.revision,b.revision)
 }
 await together(start,second)
 await together(wake(await second.peek(20)),first)
 assert.deepEqual(seen,[0,5])
 assert.equal((await read(host)).left,9)
 assert.equal((await second.peek(20)).wake.at,10)
 assert.equal((await storage.stat(owner)).revision,before.revision+2)
 first.close();second.close()
})
test('a queued event retains its request but checks time and replay access again after a failure',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 let valid=true
 const broken=host.openDurations(options({tasks:[{...charge,run(){
  valid=false
  return {changes:{fuel:-1}}
 }}]}))
 const stale=host.openDurations(options({time:()=>valid}))
 const denied=host.openDurations(options({permit:()=>valid}))
 const live=host.openDurations(options()),request=event('start',0)
 const calls=Promise.all([
  assert.rejects(broken.run(start),{code:'WORK_VALUE'}),
  assert.rejects(stale.run(start),{code:'WORK_STALE'}),
  live.run(request),
  assert.rejects(denied.run(start),{code:'WORK_ACCESS'})
 ])
 request.now=100
 request.event.ref='changed'
 assert.equal((await calls)[2].status,'committed')
 assert.equal((await live.run(start)).status,'replay')
 assert.equal((await live.peek(10)).wake.at,5)
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 for(const group of [broken,stale,denied,live])group.close()
})
test('evolution and duration effects read each other’s commits and retain independent clock cursors',async()=>{
 const {host,edit}=await fixture(engine=>{
  engine.registerTable('CLOCK',[{key:'last',type:'NUMBER'}])
  engine.newRecord('CLOCK',{last:0},'a')
 })
 const seen=[]
 const timers=host.openDurations(options({tasks:[{...charge,run(args){
  seen.push(args.values.fuel)
  return charge.run(args)
 }}]}))
 const {parameters,bindings,current,permit}=options()
 const grow=host.openServices({id:'grow',version:'1',current,permit,
  parameters:{...parameters,tick:parameters.fuel,last:parameters.fuel},
  bindings:{...bindings,tick:target('right'),last:{...target('last'),tableId:'CLOCK'}},
  evolution:{slots:[{id:'gain',owner:'RULE',field:'fuel',clock:{at:'tick',cursor:'last',every:4},
   steps:[{op:'add',value:'3'}]}]}})
 const advance=intentRef=>grow.run({intentRef,trigger:{clocks:['tick']}})
 await timers.run(start)
 const first=wake(await timers.peek(10))
 await Promise.all([advance('a'),timers.run(first)])
 assert.equal((await read(host)).left,15)
 await edit({right:13})
 const second=wake(await timers.peek(10))
 await Promise.all([timers.run(second),advance('b')])
 assert.deepEqual(seen,[10,16,15])
 const {tables}=(await host.readDatabase()).state
 assert.equal(tables.T.a.values.left,17)
 assert.equal(tables.CLOCK.a.values.last,12)
 assert.equal((await timers.peek(20)).wake.at,12)
 timers.close();grow.close()
})
test('only durable state and a verified clock can wake, one boundary at a time and once per occurrence after reload',async()=>{
 const {host,storage,owner,create,edit}=await fixture()
 const work=host.openDurations(options())
 assert.equal(await work.peek(30),null)
 const first=await work.run(start)
 assert.equal(first.status,'committed')
 const due=await work.peek(30)
 assert.equal(due.wake.at,5)
 assert.equal((await work.run(event('pause',9))).status,'due')
 assert.equal((await work.run(wake(due))).status,'committed')
 const before=await storage.stat(owner)
 const cold=create().openDurations(options())
 assert.equal((await cold.run(wake(due))).status,'replay')
 assert.equal((await cold.run(start)).status,'replay')
 assert.deepEqual(await storage.stat(owner),before)
 assert.equal((await read(host)).left,9)
 const n=work.report().sourceReads
 await work.peek(30)
 assert.equal(work.report().sourceReads,n+1)
 await edit({right:22})
 await work.peek(30)
 assert.equal(work.report().sourceReads,n+1)
 for(const at of [10,12]){
  const next=await work.peek(30)
  assert.equal(next.wake.at,at)
  await work.run(wake(next))
 }
 assert.equal(await cold.peek(30),null)
 const data=await read(host)
 assert.equal(data.timer.end,'budget')
 assert.equal(data.timer.at,12)
 assert.equal(data.left,8)
 work.close()
 await assert.rejects(work.peek(20),{code:'DURATION_STALE'})
})
test('a missing fact, a failed payment, and a stale wake token each preserve the same due entry',async()=>{
 const {host,storage,owner,edit}=await fixture()
 let evidence=true
 const config=options({slots:[slot('timer',{while:{not:{flag:'absent'}},onLoss:'pause'},{
  registry:{flagModes:{absent:'evidence'}},facts:()=>({flags:evidence?{absent:false}:{}})})]})
 const work=host.openDurations(config)
 await work.run(start)
 const due=await work.peek(5)
 evidence=false
 const prior=await storage.stat(owner)
 assert.equal((await work.run(wake(due))).status,'unknown')
 assert.deepEqual(await storage.stat(owner),prior)
 assert.equal((await work.run(event('wake',4,'bad'))).status,'stale')
 evidence=true
 await edit({left:0})
 await assert.rejects(work.run(wake(due)),{code:'WORK_VALUE'})
 assert.deepEqual(await work.peek(5),due)
 await edit({left:2})
 await work.run(wake(due))
 assert.equal((await read(host)).left,1)
 assert.equal(await work.peek(5),null)
})
test('a two-source replacement persists one paired receipt, blocks its halves, and preserves progress through a pause',async()=>{
 const {host,create}=await fixture(),work=host.openDurations(options())
 await work.run(start)
 await work.run(event('pause',2))
 assert.equal(await work.peek(100),null)
 await work.run(event('resume',10))
 assert.equal((await work.peek(100)).wake.at,13)
 const pair={...event('replace',11,'both'),to:'second'}
 const result=await work.run(pair)
 assert.equal(result.changed,2)
 const cold=create().openDurations(options())
 assert.equal((await cold.run(pair)).status,'replay')
 await assert.rejects(cold.run(event('start',11,'both','second')),{code:'OPERATION_CONFLICT'})
 await assert.rejects(cold.run(event('cancel',11,'both')),{code:'OPERATION_CONFLICT'})
 const data=await read(host)
 assert.equal(data.timer.end,'cancel')
 assert.equal(data.timer.elapsed,3)
 assert.equal(data.second.since,11)
 assert.equal((await cold.peek(100)).wake.at,16)
})
test('a fork inherits only verified time, reissues its wake, and leaves the source balance and receipt untouched',async()=>{
 const {host,ctx,owner,storage}=await fixture()
 const group=host.openDurations(options())
 await group.run(start)
 const pending=await group.peek(10)
 const parent=await storage.get(owner)
 ctx.chatId='another'
 await host.event('CHAT_CHANGED')
 await host.ensureBound()
 assert.notEqual(ctx.chatMetadata.tisya_engine.chat_uid,owner)
 const fork=host.openDurations(options()),child=await fork.peek(10)
 assert.equal(child.wake.at,pending.wake.at)
 assert.notEqual(child.wake.token,pending.wake.token)
 assert.equal((await fork.run(start)).status,'replay')
 assert.equal((await fork.run(wake(pending))).status,'due')
 assert.equal((await fork.run(wake(child))).status,'committed')
 assert.equal((await read(host)).left,9)
 assert.deepEqual(await storage.get(owner),parent)
 await assert.rejects(group.peek(10),{code:'DURATION_STALE'})
})
test('a wrong clock or world, native executor, and unverified time cannot consume or mint a boundary',async()=>{
 const {host}=await fixture()
 assert.throws(()=>host.openDurations(options({clock:'turn'})),{code:'DURATION_BINDING'})
 assert.throws(()=>host.openDurations(options({slots:[slot('timer',{},{executor:'native'})]})),{code:'DURATION_BINDING'})
 await assert.rejects(host.openDurations(options({world:'elsewhere'})).run(start),{code:'DURATION_BINDING'})
 await assert.rejects(host.openDurations(options({time:()=>false})).run(start),{code:'WORK_STALE'})
 assert.equal(await host.openDurations(options()).peek(100),null)
})

test('a missing mandatory effect withholds progress and can retry the exact payment after evidence arrives',async()=>{
 const {host}=await fixture()
 let known=null
 const group=host.openDurations(options({tasks:[{...charge,required:true,when:({values})=>values.fuel>0?known:false}]}))
 await assert.rejects(group.run(start),{code:'WORK_EVIDENCE_REQUIRED'})
 assert.equal(await group.peek(10),null)
 known=true
 await group.run(start)
 const due=await group.peek(10)
 known=false
 await assert.rejects(group.run(wake(due)),{code:'WORK_CONDITION_BLOCKED'})
 assert.deepEqual(await group.peek(10),due)
 known=true
 await group.run(wake(due))
 assert.equal((await read(host)).left,9)
})
test('renewal, pause and cancellation use the same exclusion registration and one receipt per event',async()=>{
 const {host}=await fixture()
 const group=host.openDurations(options({slots:[
  slot('timer',{},{exclusive:'pair'}),slot('second',{},{exclusive:'pair',source:'timer',generation:'2'})
 ]}))
 await group.run(start)
 await group.run(event('pause',2))
 const blocked=event('start',3,'enter','second')
 assert.equal((await group.run(blocked)).status,'blocked')
 const renew={...event('replace',4,'renew'),to:'second'}
 assert.equal((await group.run(renew)).changed,2)
 assert.equal((await group.peek(10)).wake.at,9)
 await group.run(event('cancel',6,'stop','second'))
 assert.equal(await group.peek(30),null)
 const data=await read(host)
 assert.equal(data.timer.elapsed,2)
 assert.equal(data.second.elapsed,2)
 assert.equal(data.second.end,'cancel')
 assert.equal(data.left,10)
})


test('authorized timed events converge after a long jump, fragmented intervals, an interruption, and cold continuation',async()=>{
 async function drive(stops,reload){
  const {host,create}=await fixture()
  const events=[]
  const config=options({tasks:[{...charge,run(args){
   events.push([args.input.now,args.upstream.boundary.edges[0].edge])
   return charge.run(args)
  }}]})
  let driver=host.openDurations(config)
  await driver.run(start)
  for(const [through,limit,status]of stops){
   assert.equal((await driver.runDue(through,{limit})).status,status)
   if(reload){
    driver.close()
    driver=create().openDurations(config)
   }
  }
  assert.deepEqual(await driver.runDue(20),{status:'complete',committed:0,replayed:0})
  const {left,timer}=await read(host)
  return {events,left,elapsed:timer.elapsed,end:timer.end}
 }
 const expected={events:[[0,'enter'],[5,'pulse'],[10,'pulse'],[12,'leave']],left:8,elapsed:12,end:'budget'}
 assert.deepEqual(await drive([[20,3,'complete']],false),expected)
 assert.deepEqual(await drive([[3,1,'complete'],[7,1,'complete'],[20,1,'limited'],[20,1,'complete']],true),expected)
})
test('missing evidence stops only at the affected boundary. Reopening with evidence resumes exactly there',async()=>{
 const {host,create}=await fixture()
 let present=true
 const config=options({slots:[slot('timer',{while:{flag:'may'},onLoss:'end'},{
  registry:{flagModes:{may:'evidence'}},facts:()=>present?{flags:{may:true}}:{flags:{}}
 })]})
 const group=host.openDurations(config)
 await group.run(start)
 await group.runDue(5)
 present=false
 assert.deepEqual(await group.runDue(20),{status:'unknown',committed:0,replayed:0})
 assert.equal((await group.peek(20)).wake.at,10)
 assert.equal((await read(host)).left,9)
 present=true
 const restored=create().openDurations(config)
 assert.deepEqual(await restored.runDue(20),{status:'complete',committed:2,replayed:0})
 assert.equal((await read(host)).left,8)
})
test('one active clock driver, a bounded chain and a fresh time grant at every occurrence',async()=>{
 const {host,owner,storage}=await fixture()
 let valid=true
 const group=host.openDurations(options({time:t=>valid||t===0}))
 await group.run(start)
 const before=await storage.stat(owner)
 await assert.rejects(group.runDue(15,{limit:0}),{code:'DURATION_RANGE'})
 const pending=group.runDue(15)
 await assert.rejects(group.runDue(15),{code:'DURATION_BUSY'})
 valid=false
 await assert.rejects(pending,{code:'WORK_STALE'})
 assert.deepEqual(await storage.stat(owner),before)
 valid=true
 assert.deepEqual(await group.runDue(20,{limit:1}),{status:'limited',committed:1,replayed:0})
 assert.equal((await group.peek(20)).wake.at,10)
 assert.equal(group.report().limited,1)
 const summary=safeDataInspection({dispatch:host.dispatchReport()}).duration
 assert.deepEqual([summary.committed,summary.limited,summary.failures],[1,1,1])
 assert.doesNotMatch(JSON.stringify(summary),/timer|pulse|token|RULE/)
})

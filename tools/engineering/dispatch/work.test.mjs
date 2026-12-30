// Run from the product checkout (or set TISYA_PRODUCT).
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createWork} from './work.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from './dispatcher.mjs'
const {Timeline}=await import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.','engine/timeline.mjs')))
const parameters={oil:{owner:'RULE',check:x=>Number.isSafeInteger(x)&&x>=0}}
const task=(id,extra={})=>({id,owner:'RULE',priority:1,needs:[],reads:['oil'],writes:['oil'],
 when:({values})=>values.oil>0,run:({values})=>({changes:{oil:values.oil-1}}),...extra})
const req={intentRef:'1:shift',input:{}}
const config={Timeline,parameters,tasks:[task('a')]}
function demo(tasks,options={},start=3){
 const stats={opened:0,saved:0,oil:start,reports:[]}
 const run=createWork({...config,tasks,open:({keys})=>{
  stats.opened++
  assert.deepEqual(keys,['oil'])
  return {values:{oil:stats.oil,private:'NEVER_SEND'},commit:({changes,records})=>{
   stats.saved++
   stats.oil=changes.oil??stats.oil
   return {changes,records}
  }}
 },diagnose:r=>stats.reports.push(r),...options})
 return {stats,run}
}
test('the registry rejects missing prerequisites, cycles, invalid parameters and undelegated writers',()=>{
 for(const [tasks,code] of [
  [[task('a',{needs:['x']})],'WORK_MISSING'],
  [[task('a',{needs:['b']}),task('b',{needs:['a']})],'WORK_CYCLE'],
  [[task('a'),task('a')],'WORK_DEFINITION'],
  [[task('a',{owner:'WORLD'})],'WORK_ACCESS'],
  [[task('a',{writes:['extra']})],'WORK_ACCESS'],
  [[task('a',{initial:['oil']})],'WORK_DEFINITION']
 ])assert.throws(()=>demo(tasks),{code})
})
test('two different debits both survive, last unit is spent once, skipped writes pass the balance on',async()=>{
 const seen=[]
 const debit=id=>task(id,{when:({values})=>{seen.push([id,values.oil]);return values.oil>0}})
 const {run,stats}=demo([debit('c'),debit('a'),task('b',{when:()=>null}),debit('d')],{},2)
 assert.deepEqual(await run(req),{changes:{oil:0},records:[]})
 assert.deepEqual(seen,[['a',2],['c',1],['d',0]])
 assert.equal(stats.reports[0].unknown,1)
 assert.equal(stats.reports[0].skipped,2)
 assert.equal(stats.saved,1)
})
test('one writer can enable a previously impossible action, overriding the higher priority via needs',async()=>{
 const order=[]
 const {run}=demo([
  task('lamp',{needs:['fill'],priority:99,run:({values})=>{order.push(values.oil);return {changes:{oil:values.oil-1}}}}),
  task('fill',{priority:0,when:()=>true,run:({values})=>{order.push(values.oil);return {changes:{oil:3}}}})
 ],{},0)
 assert.deepEqual((await run(req)).changes,{oil:2})
 assert.deepEqual(order,[0,3])
})
test('a pinned observer sees the original value while latest observers see completed writes',async()=>{
 const seen={}
 const observe=(id,initial)=>task(id,{writes:[],priority:0,initial,run:({values})=>{
  assert.deepEqual(Object.keys(values),['oil'])
  seen[id]=values.oil
  return {}
 }})
 const {run}=demo([observe('latest',[]),observe('opening',['oil']),task('take')])
 await run(req)
 assert.deepEqual(seen,{latest:2,opening:3})
})
test('a missing or unknown gate suppresses explicit children; no admitted tasks means no commit',async()=>{
 const {stats,run}=demo([task('a',{when:()=>null}),task('b',{needs:['a']})])
 assert.deepEqual(await run(req),{status:'skipped'})
 assert.equal(stats.saved,0)
})
test('an explicit edge shares only declared output fields across owners; dependency alone grants no data',async()=>{
 for(const gives of [{},{WORLD:['allowed']}]){
  const {run}=demo([task('source',{gives,run:()=>({output:{secret:'NEVER_SEND',allowed:0}})}),
   task('sink',{needs:['source'],owner:'WORLD',reads:[],writes:[],when:()=>true,run:({upstream,values})=>{
    assert.deepEqual(values,{})
    assert.deepEqual(upstream.source,gives.WORLD?{allowed:0}:null)
    return {}
   }})])
  await run(req)
 }
})
test('explicit occurrence slots merge proven duplicates, retain independent events and strip scratch',async()=>{
 const row={kind:'history',code:'OIL_USED',count:1}
 const {run,stats}=demo([task('x',{run:()=>({output:'NEVER_SEND',
  records:[row,row,{...row,slot:0},{...row,slot:0},{kind:'trace',message:'NEVER_SEND'}]})})])
 const result=await run(req)
 assert.deepEqual(result.records,[row,row,{...row,slot:0}])
 assert.ok(!JSON.stringify([stats,result]).includes('NEVER_SEND'))
})
test('unknown writes, bad values, malformed logs and inconsistent occurrence records abort before commit',async()=>{
 const row={kind:'check',code:'STOCK_OK',count:1}
 for(const [proposal,code] of [
  [{changes:{other:9}},'WORK_WRITE'],[{changes:{oil:-1}},'WORK_VALUE'],
  [{records:[{...row,detail:'NEVER_SEND'}]},'WORK_RECORD'],
  [{records:[row,{...row,count:2}]},'WORK_RECORD_CONFLICT']
 ]){
  const {run,stats}=demo([task('x',{run:()=>proposal})])
  await assert.rejects(run(req),{code})
  assert.equal(stats.saved,0)
  assert.equal(stats.reports.at(-1).stage,code==='WORK_RECORD_CONFLICT'?'merge-failed':'tasks-failed')
 }
})
test('duplicate in-flight intents share a result; distinct intents open serially against the new balance',async()=>{
 const {run,stats}=demo([task('x')])
 const a=run(req),b=run(req),c=run({...req,intentRef:'2:shift'})
 await assert.rejects(run({...req,input:{other:true}}),{code:'OPERATION_CONFLICT'})
 const [first,same,later]=await Promise.all([a,b,c])
 first.changes.oil=88
 assert.equal(same.changes.oil,2)
 assert.equal(later.changes.oil,1)
 assert.equal(stats.opened,2)
 assert.equal(stats.saved,2)
})
test('both a hanging opening and a hanging module can be cancelled before writing',{timeout:2000},async()=>{
 for(const phase of ['open','work']){
  const ctl=new AbortController(),began=Promise.withResolvers()
  const hang=()=>{began.resolve();return new Promise(()=>{})}
  const {run,stats}=demo([task('x',{run:hang})],{signal:ctl.signal,...phase==='open'?{open:hang}:{}})
  const pending=run(req)
  await began.promise
  ctl.abort()
  await assert.rejects(pending,{code:'WORK_CANCELLED'})
  assert.equal(stats.saved,0)
 }
})
test('a failed task cancels siblings, discards all proposals, never sends raw errors to diagnostics',async()=>{
 const started=Promise.withResolvers()
 const {run,stats}=demo([
  task('x',{writes:[],async run(){await started.promise;throw Error('NEVER_SEND')}}),
  task('y',{writes:[],run:({signal})=>{started.resolve(signal);return new Promise(()=>{})}})
 ])
 await assert.rejects(run(req),/NEVER_SEND/)
 assert.ok((await started.promise).aborted)
 assert.equal(stats.saved,0)
 assert.ok(!JSON.stringify(stats).includes('NEVER_SEND'))
})
test('commands reject broader fields and recheck authority after a task, before writing',async()=>{
 const workspace=createWorkspace({signal:new AbortController().signal,allowed:()=>false,load:()=>assert.fail()})
 let authorized=true,writes=0
 const d=createDispatcher({workspace,owners:['RULE'],allow:()=>authorized})
 const unit={id:'rule.lamp.start',owner:'RULE',scope:'story',kind:'command',version:1,inputs:['intentRef'],
  returns:['receipt'],permissions:['shift'],reads:['oil'],writes:['oil'],receipt:'night',onDisable:'release',checks:['access']}
 const options={...config,open:()=>({values:{oil:1},commit:()=>{writes++}}),
  tasks:[task('act',{run(){authorized=false;return {changes:{oil:0}}}})]}
 assert.throws(()=>d.action({...unit,writes:['unrelated']},options),{code:'DISPATCH_SCOPE'})
 await d.preview([d.action(unit,options)]).apply()
 await assert.rejects(d.call(unit.id,{intentRef:'night'}),{code:'BASE_STALE'})
 assert.equal(writes,0)
 await d.dispose()
 workspace.dispose()
})
test('1,000 concurrent-ready jobs respect the limit, without a global completion barrier',async()=>{
 const tasks=Array.from({length:1000},(_,i)=>task('r'+i,{writes:[],run:()=>({})}))
 const {stats,run}=demo(tasks,{limit:7})
 await run(req)
 const report=stats.reports[0]
 assert.equal(report.started,1000)
 assert.equal(report.peak,7)
 assert.equal(stats.saved,1)
})

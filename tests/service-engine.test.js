import test from 'node:test'
import assert from 'node:assert/strict'
import {createServiceEngine} from '../engine/service-engine.mjs'
import {compileTerms} from '../engine/parameter-registry.mjs'
import {safeDataInspection} from '../inspection-report.js'
import {fixture} from './workspace-fixture.mjs'

const permit=()=>true,current=()=>true
const work={id:'harbour',version:'1',permit,current}
const req={intentRef:'harbour:day:1'}
const qty={owner:'WORLD',check:Number.isSafeInteger}
const testTask=(id,extra)=>({id,owner:'WORLD',run:()=>({}),...extra})
const cell=(field,tableId='T',recordId='a')=>({tableId,recordId,field})
const wait=()=>new Promise(resolve=>setImmediate(resolve))

test('one occurrence merges requested dependencies, respects barriers and shares pure calls across modules',async()=>{
 const release=Promise.withResolvers(),started=Promise.withResolvers(),order=[]
 let calls=0,report,opens=0,commits=0
 const calculate={pure:true,compute:({a,b})=>{calls++;return a+b},validate:Number.isSafeInteger}
 const parameters={stock:{...qty,readers:['B']},unused:qty}
 const run=createServiceEngine({
  parameters,tools:{sum:calculate},diagnose:r=>report=r,
  tasks:[
   testTask('onlyOnRequest',{writes:['unused'],run:()=>assert.fail()}),
   testTask('slow',{priority:2,run:async()=>{order.push('slow');await release.promise;return {}}}),
   testTask('write',{writes:['stock'],reads:['stock'],uses:['sum'],run:async({values,call})=>{
    order.push('write')
    const result=await call('sum',{a:values.stock,b:2})
    started.resolve()
    return {changes:{stock:result}}
   }}),
   testTask('also',{owner:'B',priority:3,uses:['sum'],run:async({call})=>{
    order.push('also')
    assert.equal(await call('sum',{b:2,a:1}),3)
    return {}
   }}),
   testTask('after',{owner:'B',needs:['write'],reads:['stock'],uses:['sum'],run:async({values,call})=>{
    order.push('after')
    assert.equal(values.stock,3)
    assert.equal(await call('sum',{a:1,b:2}),3)
    return {}
   }})
  ],open({keys}){
   opens++;assert.deepEqual(keys,['stock'])
   return {values:{stock:1},commit:({changes})=>{commits++;return {changes}}}
  }
 })
 const first=run({...req,targets:['after','slow','after']})
 const second=run({...req,targets:['also','write']})
 await started.promise
 await wait()
 assert.deepEqual(order,['also','slow','write'])
 assert.equal(calls,1)
 await assert.rejects(run({...req,targets:['onlyOnRequest']}),{code:'OPERATION_CONFLICT'})
 release.resolve()
 const [a,b]=await Promise.all([first,second])
 assert.deepEqual(a,{changes:{stock:3}})
 a.changes.stock=7
 assert.deepEqual(b,{changes:{stock:3}})
 assert.deepEqual(order,['also','slow','write','after'])
 assert.deepEqual([opens,commits,calls,report.waves,report.started,report.shared,report.merged],[1,1,2,2,4,1,1])
})

test('read-only targets have no implicit spending, a late failure rolls back every earlier wave',async()=>{
 let spent=0,commits=0
 const run=createServiceEngine({parameters:{amount:qty},tasks:[
  testTask('debit',{writes:['amount'],priority:9,run:()=>{spent++;return {changes:{amount:2}}}}),
  testTask('read',{reads:['amount'],run:({values})=>{assert.equal(values.amount,3);return {}}}),
  testTask('fail',{needs:['debit'],reads:['amount'],run:({values,call})=>{
   assert.equal(values.amount,2);call('calculate',{});return {}
  }})
 ],open:()=>({values:{amount:3},commit:()=>++commits})})
 await run({...req,targets:['read']})
 assert.equal(spent,0)
 await assert.rejects(run({...req,targets:['fail']}),{code:'WORK_TOOL'})
 await assert.rejects(run({...req,targets:['notRegistered']}),{code:'WORK_MISSING'})
 assert.deepEqual([spent,commits],[1,1])
})

const base={tick:0,last:0,energy:4,rate:3,cap:20,level:0,available:false,learned:false,reserve:0}
const fields=Object.entries(base).map(([key,value])=>({key,type:typeof value==='boolean'?'BOOLEAN':'NUMBER'}))
function plant(engine){
 engine.registerTable('POWER',fields)
 engine.newRecord('POWER',base,'grid')
}
const level={level:'level',thresholds:[{at:10,active:'available',acquired:'learned'}]}
const charge={id:'charge',owner:'WORLD',field:'energy',clock:{at:'tick',cursor:'last',every:2},
 when:{macro:'tick',compare:'gte',value:'4'},steps:[{op:'add',macro:'rate'}],min:0,max:{macro:'cap'},...level}
const use={id:'use',owner:'WORLD',field:'energy',event:'use',steps:[{op:'subtract',value:'2'}],min:0,...level}
const reserve={id:'reserve',owner:'MAP',field:'reserve',event:'storm',needs:['charge'],steps:[{op:'add',macro:'level'}]}
function machinery(extra={}){
 return {...work,
  parameters:Object.fromEntries(fields.map(({key,type})=>[key,{
   owner:key==='reserve'?'MAP':'WORLD',readers:key==='level'?['MAP']:[],
   check:type==='BOOLEAN'?x=>typeof x==='boolean':Number.isSafeInteger
  }])),
  bindings:Object.fromEntries(fields.map(({key})=>[key,cell(key,'POWER','grid')])),
  tasks:[testTask('advance',{priority:30,reads:['tick'],writes:['tick'],run:({values})=>({changes:{tick:values.tick+7}})})],
  evolution:{slots:[charge,use,reserve]},...extra}
}
const inspect=host=>safeDataInspection({dispatch:host.dispatchReport()}).services
const read=async host=>(await host.readDatabase()).state.tables.POWER.grid.values

test('a world clock, evolution and another module share one Matrix commit, receipt, and cold replay',async()=>{
 const {host,owner,storage,create}=await fixture(plant)
 const start=await storage.stat(owner),config=machinery(),program=host.openServices(config)
 const event={...req,input:{event:'storm'}}
 const [one,two]=await Promise.all([program.run({...event,targets:['advance']}),program.run({...event,targets:['reserve']})])
 assert.deepEqual(one,two)
 assert.equal(one.status,'committed')
 assert.equal((await storage.stat(owner)).revision,start.revision+1)
 const result=await read(host)
 assert.deepEqual(result,{...base,row_uuid:'grid',tick:7,last:6,energy:10,level:1,available:true,learned:true,reserve:1})
 const {steps,applied,acquired,waves,merged}=inspect(host)
 assert.deepEqual([steps,applied,acquired,waves,merged],[4,3,1,3,1])
 program.close()
 const next=create()
 const cold=next.openServices(machinery())
 assert.equal((await cold.run({...event,targets:['charge','advance','reserve']})).status,'replay')
 assert.equal(inspect(next).steps,0)
 await assert.rejects(cold.run({...event,targets:['advance']}),{code:'OPERATION_CONFLICT'})
 const altered=next.openServices(machinery({evolution:{slots:[{...charge,min:1},use,reserve]}}))
 await assert.rejects(altered.run({...event,targets:['advance','reserve']}),{code:'OPERATION_CONFLICT'})
 assert.equal((await cold.run({intentRef:'rest',targets:['charge']})).status,'skipped')
 for(const n of [1,2])assert.equal((await cold.run({intentRef:'use:'+n,input:{event:'use'},targets:['use']})).status,'committed')
 assert.deepEqual(await read(next),{...result,energy:6,level:0,available:false,learned:true})
 assert.equal((await storage.stat(owner)).revision,start.revision+3)
 assert.equal(inspect(next).left,1)
})

test('tools compile through one queue, permissions and changed rows invalidate prior answers',async()=>{
 const {host,edit}=await fixture()
 const queries=host.openQueries({services:true,permit,current,bindings:{n:cell('left')}})
 const a=queries.bind('STORY'),b=queries.bind('MAP')
 async function get(api){
  const n=(await api.read(['n'])).n.value
  return api.call('calculate',{base:n,steps:[{op:'add',value:'5'}]})
 }
 assert.deepEqual(await Promise.all([get(a),get(b)]),[15,15])
 assert.equal(queries.report().started,1)
 await edit({left:31})
 assert.equal(await get(a),36)
 assert.equal(queries.report().started,2)
 const program=host.openServices({...work,parameters:{n:qty},bindings:{n:cell('left')},tasks:[
  testTask('add',{reads:['n'],writes:['n'],uses:['calculate'],async run({call,values}){
   return {changes:{n:await call('calculate',{base:values.n,steps:[{op:'add',value:'5'}]})}}
  }}),
  testTask('blocked',{uses:['search'],run:()=>assert.fail()})
 ],permit:(_,key)=>key!=='search'})
 await program.run({...req,targets:['add']})
 assert.equal((await a.read(['n'])).n.value,36)
 await assert.rejects(program.run({intentRef:'denied',targets:['blocked']}),{code:'WORK_ACCESS'})
 assert.equal(inspect(host).computed,1)
 queries.close();program.close()
})

test('a timer cannot reuse its own cursor through alternate spellings',async()=>{
 const {host}=await fixture()
 const terms=compileTerms({current,permit,entries:[{id:'time',label:'时间',aliases:['tick','last']},{id:'n',label:'数量',aliases:['energy']}]})
 const clock={at:'tick',cursor:'last'}
 assert.throws(()=>host.openServices({...work,parameters:{n:qty,time:qty},terms,bindings:{n:cell('left'),time:cell('right')},
  evolution:{slots:[{id:'gain',owner:'WORLD',field:'energy',clock,steps:[{op:'add',value:'1'}]}]}
 }),{code:'WORK_DUPLICATE_BINDING'})
})

test('diagnostics expose only counters, including timeout and revocation with no save',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 const secret='PRIVATE_NAME'
 let valid=true
 const start=Promise.withResolvers()
 const config={...work,timeoutMs:30,parameters:{n:qty},bindings:{n:cell('left')},
  tools:{probe:{pure:true,validate:()=>true,compute:()=>{start.resolve();return new Promise(()=>{})}}},
  tasks:[testTask(secret,{uses:['probe'],writes:['n'],run:async({call})=>({changes:{n:await call('probe',{secret})}})})]}
 assert.equal(inspect(host).stage,'empty')
 const pending=host.openServices(config).run(req)
 await start.promise
 assert.equal(inspect(host).stage,'collecting')
 await assert.rejects(pending,{code:'DISPATCH_TIMEOUT'})
 assert.equal(inspect(host).stage,'timeout')
 assert.equal(inspect(host).timeouts,1)
 const program=host.openServices({...config,permit:()=>valid,tasks:[testTask(secret,{writes:['n'],run(){
  valid=false;return {changes:{n:20}}
 }})]})
 await assert.rejects(program.run(req),{code:'WORK_ACCESS'})
 assert.equal(inspect(host).stage,'error')
 assert.deepEqual(await storage.stat(owner),before)
 const synthetic={...host.dispatchReport().work,stage:secret,steps:secret,calls:-1,comment:secret}
 const filtered=safeDataInspection({dispatch:{work:synthetic}})
 assert.equal(filtered.services.stage,'unavailable')
 assert.equal(filtered.services.steps,0)
 assert.equal(filtered.services.calls,0)
 assert.ok(!JSON.stringify(filtered).includes(secret))
})

test('failure stops later batches and a retained call capability expires with its task',async()=>{
 let escaped
 const run=createServiceEngine({parameters:{},tasks:[
  testTask('parent',{uses:['calculate'],run:({call})=>{escaped=call;return {}}}),
  testTask('bad',{run:async()=>{await wait();throw Error('STOP')}}),
  testTask('child',{needs:['parent'],run:()=>assert.fail()})
 ],open:()=>({values:{},commit:()=>assert.fail()})})
 await assert.rejects(run(req),/STOP/)
 assert.throws(()=>escaped('calculate',{base:0}),{code:'WORK_TOOL'})
})

test('late retries compare actual dependencies just like cold receipts',async()=>{
 const {host,create}=await fixture()
 const hold=Promise.withResolvers(),started=Promise.withResolvers()
 let count=0
 const config={...work,parameters:{n:qty},bindings:{n:cell('left')},tasks:[
  testTask('a',{reads:['n'],writes:['n'],run:async({values})=>{
   count++;started.resolve();await hold.promise;return {changes:{n:values.n-1}}
  }}),testTask('b',{needs:['a']})
 ]}
 const group=host.openServices(config)
 const first=group.run({...req,targets:['b']})
 await started.promise
 const duplicate=group.run({...req,targets:['a','b']})
 const all=group.run(req)
 await assert.rejects(group.run({...req,targets:['a']}),{code:'OPERATION_CONFLICT'})
 hold.resolve()
 const [a,b,c]=await Promise.all([first,duplicate,all])
 assert.deepEqual(a,b);assert.deepEqual(a,c)
 const cold=create().openServices(config)
 assert.equal((await cold.run(req)).status,'replay')
 await assert.rejects(cold.run({...req,targets:['a']}),{code:'OPERATION_CONFLICT'})
 assert.equal(count,1)
})

test('deferred consumers see the whole preceding wave even if an independent writer ranks lower',async()=>{
 const seen=[]
 const run=createServiceEngine({parameters:{n:qty,m:qty},tasks:[
  testTask('prep',{priority:30}),
  testTask('derive',{priority:20,needs:['prep'],reads:['n'],writes:['m'],
   when:({values})=>values.n===42,run:({values})=>({changes:{m:values.n*2}})}),
  testTask('pinned',{priority:19,needs:['prep'],reads:['n'],initial:['n'],run:({values})=>{seen.push(values.n);return {}}}),
  testTask('supply',{priority:10,writes:['n'],run:()=>({changes:{n:42}})})
 ],open:()=>({values:{n:10,m:0},commit:({changes})=>changes})})
 assert.deepEqual(await run(req),{n:42,m:84})
 assert.deepEqual(seen,[10])
})

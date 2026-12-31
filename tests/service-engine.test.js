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
 assert.deepEqual([opens,commits,calls,report.waves,report.started,report.shared,report.merged],[1,1,1,2,4,2,1])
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

test('clock labels, authorized synonyms and the formal key share one subscription and one receipt',async()=>{
 const {host,storage,owner}=await fixture(plant)
 const before=await storage.stat(owner)
 let allowed=true,advances=0
 const terms=compileTerms({current,mode:'object',permit:id=>id!=='tick'||allowed,entries:[
  {id:'tick',label:'世界时点',aliases:['时刻','worldTick','同名时钟']},
  {id:'last',label:'上次'}, {id:'level',label:'另一游标'},
  {id:'energy',label:'能量'}, {id:'reserve',label:'储备'},
  {id:'unused',label:'无订阅',aliases:['同名时钟']}
 ]})
 const keys=['tick','last','level','energy','reserve']
 const group=host.openServices({...work,terms,
  parameters:Object.fromEntries(keys.map(k=>[k,qty])),
  bindings:Object.fromEntries(keys.map(k=>[k,cell(k,'POWER','grid')])),
  tasks:[testTask('advance',{reads:['世界时点'],writes:['世界时点'],run:({values})=>{
   advances++
   return {changes:{世界时点:values.世界时点+2}}
  }})],
  evolution:{slots:[
   {id:'east',owner:'WORLD',field:'能量',clock:{at:'世界时点',cursor:'上次'},needs:['advance'],steps:[{op:'add',value:'1'}]},
   {id:'west',owner:'WORLD',field:'储备',clock:{at:'时刻',cursor:'另一游标'},needs:['advance'],steps:[{op:'add',value:'1'}]}
  ]}})
 const byClock=(...clocks)=>group.run({...req,trigger:{clocks}})
 assert.equal((await byClock('无订阅','unknown')).status,'skipped')
 await assert.rejects(byClock('时刻','同名时钟'),{code:'TERM_AMBIGUOUS'})
 assert.equal(advances,0)
 assert.equal((await byClock('ＷＯＲＬＤＴＩＣＫ')).status,'committed')
 for(const key of ['tick','世界时点','时刻'])assert.equal((await byClock(key)).status,'replay')
 assert.equal((await byClock('tick','时刻','worldTick','时刻')).status,'replay')
 assert.equal((await group.run({...req,targets:['east','west']})).status,'replay')
 assert.equal(advances,1)
 const {tick,last,level,energy,reserve}=await read(host)
 assert.deepEqual([tick,last,level,energy,reserve],[2,2,2,6,2])
 allowed=false
 await assert.rejects(byClock('tick'),{code:'TERM_UNAVAILABLE'})
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 group.close()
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
 const synthetic={...host.dispatchReport().work,stage:secret,steps:secret,calls:-1,graphs:secret,evaluationHits:-2,comment:secret}
 const filtered=safeDataInspection({dispatch:{work:synthetic}})
 assert.equal(filtered.services.stage,'unavailable')
 assert.equal(filtered.services.steps,0)
 assert.equal(filtered.services.calls,0)
 assert.equal(filtered.services.graphs,0)
 assert.equal(filtered.services.evaluationHits,0)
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

test('separate handles replay one occurrence after admission and reject a different version',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 let calls=0
 const config={...work,parameters:{n:qty},bindings:{n:cell('left')},tasks:[
  testTask('charge',{reads:['n'],writes:['n'],run:async({values})=>{
   calls++;await wait();return {changes:{n:values.n+1}}
  }})
 ]}
 const first=host.openServices(config),again=host.openServices({...config})
 const changed=host.openServices({...config,version:'2'})
 const [a,b]=await Promise.all([first.run(req),again.run(req),
  assert.rejects(changed.run(req),{code:'OPERATION_CONFLICT'})])
 assert.deepEqual([a.status,b.status],['committed','replay'])
 assert.equal(a.revision,b.revision)
 first.close()
 assert.equal((await again.run(req)).status,'replay')
 assert.equal(calls,1)
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 assert.equal((await host.readDatabase()).state.tables.T.a.values.left,11)
 again.close();changed.close()
})

test('independent service groups write different fields of one save without losing either update',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 const open=(id,field,step)=>host.openServices({...work,id,parameters:{n:qty},bindings:{n:cell(field)},tasks:[
  testTask('increase',{reads:['n'],writes:['n'],run:async({values})=>{
   await wait();return {changes:{n:values.n+step}}
  }})
 ]})
 const west=open('west','left',2),east=open('east','right',3)
 const results=await Promise.all([west.run(req),east.run(req)])
 assert.deepEqual(results.map(r=>r.status),['committed','committed'])
 assert.equal((await storage.stat(owner)).revision,before.revision+2)
 const {left,right}=(await host.readDatabase()).state.tables.T.a.values
 assert.deepEqual([left,right],[12,13])
 west.close();east.close()
})

test('revocation discards the first proposal without poisoning a queued caller or granting it replay access',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 let allowed=true
 const config={...work,parameters:{n:qty},bindings:{n:cell('left')}}
 const denied=host.openServices({...config,permit:()=>allowed,tasks:[
  testTask('set',{writes:['n'],run:()=>{allowed=false;return {changes:{n:99}}}})
 ]})
 const next=host.openServices({...config,tasks:[testTask('set',{writes:['n'],run:()=>({changes:{n:11}})})]})
 const [,ok]=await Promise.all([assert.rejects(denied.run(req),{code:'WORK_ACCESS'}),next.run(req)])
 assert.equal(ok.status,'committed')
 await assert.rejects(denied.run(req),{code:'WORK_ACCESS'})
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 assert.equal((await host.readDatabase()).state.tables.T.a.values.left,11)
 denied.close();next.close()
})

test('two host query queues sharing a registry coalesce only overlapping pure calls',async()=>{
 const {host}=await fixture()
 let calls=0
 const registry=host.registerServices({tools:{double:{pure:true,aliases:['翻倍'],fields:['base'],required:['base'],
  async compute({base}){calls++;await wait();return {value:base*2}},validate:v=>Number.isFinite(v.value)}}})
 const open=()=>host.openQueries({current,permit,registry})
 const a=open(),b=open()
 const [x,y]=await Promise.all([a.bind('MAP').call('翻倍',{基值:4}),b.bind('VIEW').call('double',{base:4})])
 assert.deepEqual([calls,a.report().started+b.report().started,a.report().joined+b.report().joined],[1,1,1])
 x.value=0
 assert.equal(y.value,8)
 const later=open()
 assert.deepEqual(await later.bind('VIEW').call('double',{base:4}),{value:8})
 assert.equal(calls,2)
 a.close();b.close();later.close()
})

test('32 dependent tasks bind the same term once and recheck live grants without rescanning all aliases per wave',async()=>{
 const {host}=await fixture()
 let selects=0,checks=0,visited=0,active=true
 const index=compileTerms({current:()=>active,permit,entries:[{id:'n',label:'储备'}]})
 const terms={
  select(...args){selects++;return index.select(...args)},
  requireId(...args){checks++;return index.requireId(...args)}
 }
 const tasks=Array.from({length:32},(_,i)=>testTask('read'+i,{
  needs:i?['read'+(i-1)]:[],reads:['储备'],
  run:({values})=>{assert.deepEqual(values,{储备:10});visited++;return {}}
 }))
 const program=host.openServices({...work,terms,parameters:{n:qty},bindings:{n:cell('left')},tasks})
 await program.run(req)
 assert.deepEqual([visited,selects],[32,1])
 assert.ok(checks>=tasks.length&&checks<=4*tasks.length+16,'unexpected term validation count: '+checks)
 active=false
 await assert.rejects(program.run(req),{code:'TERM_UNAVAILABLE'})
 assert.equal(visited,32)
 program.close()
})

test('a trigger selects only its indexed sources, admits dependencies and rejoins the normal receipt',async()=>{
 const {host,owner,storage}=await fixture(plant)
 const before=await storage.stat(owner)
 const config=machinery()
 const unused={id:'unloaded',owner:'WORLD',field:'absent',event:'trade',steps:[]}
 const group=host.openServices({...config,
  permit:(owner,key)=>key!=='absent',
  parameters:{...config.parameters,absent:qty},
  bindings:{...config.bindings,absent:cell('not-a-field')},
  evolution:{slots:[{...charge,needs:['advance']},use,reserve,unused]}})
 const storm={...req,trigger:{event:'storm',clocks:['tick','tick']}}
 const [a,b]=await Promise.all([group.run(storm),group.run({...req,input:{event:'storm'},targets:['reserve']})])
 assert.deepEqual(a,b)
 assert.equal(a.status,'committed')
 const after=await read(host)
 assert.deepEqual([after.energy,after.level,after.reserve,after.tick,after.last],[10,1,1,7,6])
 assert.equal((await group.run({...req,input:{event:'storm'},targets:['reserve']})).status,'replay')
 assert.equal((await group.run({intentRef:'missing',trigger:{event:'not in this book'}})).status,'skipped')
 await assert.rejects(group.run({intentRef:'trade',trigger:{event:'trade'}}),{code:'WORK_ACCESS'})
 for(const patch of [{trigger:{}},{trigger:{event:' '}},{input:{event:'trade'}},{targets:['use']}]){
  await assert.rejects(group.run({...storm,...patch}),{code:'WORK_REQUEST'})
 }
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 const tick=await group.run({事件标识:'later',触发来源:{推进时钟:['tick']}})
 assert.equal(tick.status,'committed')
 const more=await read(host)
 assert.deepEqual([more.tick,more.last,more.energy,more.reserve],[14,14,20,1])
 group.close()
})

test('identical step shapes share one projector and effective operands, never cursor, address, or receipt',async()=>{
 const {host,owner,storage}=await fixture()
 const before=await storage.stat(owner)
 const registry=host.registerServices({parameters:[{id:'stock',type:'integer',label:'库存'}]})
 const stock={owner:'MAP',ref:'stock'}
 const group=host.openServices({...work,registry,parameters:{eastQty:stock,westQty:stock},
  bindings:{eastQty:cell('left'),westQty:cell('right')},modules:[{
   id:'MAP',params:{qty:{east:'eastQty',west:'westQty'}},
   slots:[{id:'grow',each:['east','west','east'],event:'delivery',field:'qty',
    when:{macro:'qty',compare:'gte',value:'0'},steps:[{op:'add',value:'2'}]}]
  }]})
 const event={intentRef:'ship',trigger:{event:'delivery'}}
 const result=await group.run(event)
 assert.equal(result.status,'committed')
 const {graphs,evaluated,evaluationHits,steps,applied}=inspect(host)
 assert.deepEqual([graphs,evaluated,evaluationHits,steps,applied],[2,2,2,2,2])
 assert.equal((await group.run({...req,intentRef:'ship',targets:['MAP.grow'],input:{event:'delivery'}})).status,'replay')
 await group.run({intentRef:'ship2',input:{event:'delivery'},targets:['MAP.grow.west']})
 const {left,right}=(await host.readDatabase()).state.tables.T.a.values
 assert.deepEqual([left,right],[12,14])
 assert.deepEqual([inspect(host).evaluated,(await storage.stat(owner)).revision-before.revision],[4,2])
 group.close()
})

test('ordinary work and module work read the last committed revision and share no write result',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner),seen=[]
 const config={...work,parameters:{n:qty},bindings:{n:cell('left')},tasks:[
  testTask('move',{reads:['n'],writes:['n'],run:async({values})=>{
   seen.push(values.n)
   await wait()
   return {changes:{n:values.n+1}}
  }})
 ]}
 const first=host.openWork(config),second=host.openServices({...config,id:'later'})
 await Promise.all([first.run(req),second.run(req)])
 assert.deepEqual(seen,[10,11])
 assert.equal((await storage.stat(owner)).revision,before.revision+2)
 assert.equal((await host.readDatabase()).state.tables.T.a.values.left,12)
 first.close();second.close()
})

test('built-in readers share an in-flight calculation, followed by a separate access check',async()=>{
 const {host}=await fixture()
 const make=()=>host.openQueries({current,permit,services:true})
 const a=make(),b=make()
 const values=await Promise.all([a.bind('A').call('计算',{基值:0}),b.bind('B').call('calculate',{base:0})])
 assert.deepEqual(values,[0,0])
 assert.equal(a.report().started+b.report().started,1)
 assert.equal(a.report().joined+b.report().joined,1)
 const inspection=safeDataInspection({dispatch:host.dispatchReport()})
 assert.equal(inspection.queries.graphs,1)
 assert.equal(inspection.queries.evaluated,1)
 a.close();b.close()
})

test('per-item score bindings use one directory, one authorized evaluation and a versioned Matrix receipt',async()=>{
 const {host,owner,storage,create}=await fixture()
 const initial=await storage.stat(owner)
 let allow=true
 const config=(limit=10)=>({...work,permit:(_,k,mode)=>mode!=='tool'||k==='score'&&allow,
  parameters:{east:qty,west:qty},bindings:{east:cell('left'),west:cell('right')},
  modules:[{id:'WORLD',params:{amount:{a:'east',b:'west'}},slots:[{
   标识:'apply',循环目标:['a','b','a'],事件:'advance',绑定字段:'amount',
   向量读数:{privateFit:{
    维度:[{id:'field',label:'私有量',min:0,max:20}],匹配目标:{field:{max:limit}},当前向量:{私有量:'amount'}
   }},
   条件:{参数引用:'privateFit',比较符:'gt',字面量:'0'},运算步骤:[{运算符:'add',字面量:'1'}]
  }]}]})
 const event={intentRef:'observation',trigger:{event:'advance'}}
 const group=host.openServices(config())
 allow=false
 await assert.rejects(group.run(event),{code:'WORK_ACCESS'})
 assert.equal((await storage.stat(owner)).revision,initial.revision)
 allow=true
 const first=await group.run(event)
 assert.equal(first.changed,2)
 const {scores,scoreHits}=inspect(host)
 assert.deepEqual([scores,scoreHits],[1,1])
 assert.doesNotMatch(JSON.stringify(inspect(host)),/privateFit|私有量|observation/)
 allow=false
 await assert.rejects(group.run(event),{code:'WORK_ACCESS'})
 group.close()
 allow=true
 const next=create(),cold=next.openServices(config()),changed=next.openServices(config(11))
 assert.equal((await cold.run(event)).status,'replay')
 await assert.rejects(changed.run(event),{code:'OPERATION_CONFLICT'})
 assert.equal(inspect(next).scores,0)
 assert.equal((await storage.stat(owner)).revision,initial.revision+1)
 cold.close();changed.close()
})

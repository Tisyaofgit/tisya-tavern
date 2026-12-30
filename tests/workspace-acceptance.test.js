import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './workspace-fixture.mjs'
import {compileTerms} from '../engine/parameter-registry.mjs'
import {createDefinitionSlot} from '../engine/lifecycle.mjs'
import {safeDataInspection} from '../inspection-report.js'

const cell=field=>({tableId:'T',recordId:'a',field})
const duration=(id,field,subject,source)=>({id,subject,source,executor:'workspace',generation:'1',
 target:cell(field),definition:{key:'work',version:'1',clock:'world',every:4,budget:9}})
const start=id=>({id,event:{type:'start',ref:'first'},now:0})
const wake=({id,wake})=>({id,event:{type:'wake',ref:wake.token},now:wake.at})
const base={world:'w',clock:'world',version:'1',current:()=>true,permit:()=>true,time:()=>true}
const qty={owner:'RULE',check:n=>Number.isSafeInteger(n)&&n>=0}
const bindings={stock:cell('left')}

test('the same confirmed change reaches two vocabulary views, a pure tool and one derived subscription',async()=>{
 const {host,storage,owner,create}=await fixture()
 const terms=compileTerms({...base,entries:[{id:'stock',label:'库存',aliases:['余量']}]})
 const queries=host.openQueries({...base,bindings,terms,tools:{weight:{
  pure:true,compute:({qty,unit})=>({total:qty*unit}),validate:value=>Number.isSafeInteger(value.total)
 }}})
 const story=queries.bind('STORY'),map=queries.bind('MAP')
 const derived=await host.openFields({current:base.current,permit:base.permit,bindings:{stock:{...bindings.stock,select:cell=>cell.value}},
  rules:[{key:'total',needs:['stock'],compute:({stock})=>stock*2}]})
 const changed=[]
 derived.subscribe(['total'],x=>changed.push(x))
 async function audit(qty){
  const [a,b,total]=await Promise.all([story.readTerms(['余量']),map.readTerms(['库存']),derived.read('total')])
  const [one,two]=await Promise.all([story.call('weight',{unit:2,qty:a.余量.value}),map.call('weight',{qty:b.库存.value,unit:2})])
  assert.deepEqual([total,one.total,two.total],[qty*2,qty*2,qty*2])
 }
 const task={id:'consume',owner:'RULE',needs:['boundary'],reads:['stock'],writes:['stock'],
  run:({values,upstream})=>({changes:{stock:values.stock-Number(upstream.boundary.edges[0].edge==='pulse')}})}
 const config={...base,bindings,parameters:{stock:qty},tasks:[task],
  slots:[duration('lamp','timer','person','torch'),duration('gate','second','location','hall')]}
 const timers=host.openDurations(config)
 await timers.run(start('lamp'))
 await timers.run(start('gate'))
 await audit(10)
 assert.deepEqual(changed,[])
 const before=await storage.stat(owner)
 const request=wake(await timers.peek(99))
 const once=await timers.run(request)
 assert.equal(once.changed,2)
 await audit(9)
 const peer=create().openDurations(config)
 assert.equal((await peer.run(request)).status,'replay')
 await audit(9)
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 assert.equal(queries.report().started,2)
 assert.deepEqual(changed,[{changed:['total']}])
 const second=await timers.peek(99)
 assert.notEqual(second.id,request.id)
 assert.equal(second.wake.at,4)
 await timers.run(wake(second))
 await audit(8)
 assert.equal(changed.length,2)
 const report=safeDataInspection({dispatch:host.dispatchReport()})
 assert.equal(report.duration.scheduled,2)
 assert.equal(report.settlement.committed,4)
 assert.doesNotMatch(JSON.stringify(report),/torch|lamp|库存|余量|stock|person|location|first/)
 host.leaveChat()
 assert.equal(host.dispatchReport().duration.services,0)
 assert.equal(host.dispatchReport().work.programs,0)
})

test('failed preparation retains the old generation, a successful switch retires its waiting task before saving',async()=>{
 const {host,storage,owner}=await fixture()
 const versions=createDefinitionSlot(()=>true)
 await versions.replace(0,()=>({units:1}))
 const old=versions.capture()
 const ready=Promise.withResolvers(),gate=Promise.withResolvers()
 const run=version=>host.openWork({
  id:'parcel',version:String(version.generation),parameters:{stock:qty},bindings,
  current:()=>{try{version.check();return true}catch{return false}},permit:()=>true,
  tasks:[{id:'transfer',owner:'RULE',reads:['stock'],writes:['stock'],run:async({values})=>{
   ready.resolve();await gate.promise
   return {changes:{stock:values.stock-version.active.units}}
  }}]
 }).run({intentRef:'order'})
 await assert.rejects(versions.replace(old.generation,async()=>null),{code:'DEFINITION_EMPTY'})
 const request=run(old)
 await Promise.race([ready.promise,request])
 const start=await storage.stat(owner)
 await versions.replace(old.generation,()=>({units:2}))
 gate.resolve()
 await assert.rejects(request,{code:'WORK_STALE'})
 assert.deepEqual(await storage.stat(owner),start)
 await run(versions.capture())
 assert.equal((await host.readDatabase()).state.tables.T.a.values.left,8)
 versions.close()
 host.leaveChat()
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './workspace-fixture.mjs'
const qty={owner:'RULE',check:x=>Number.isSafeInteger(x)&&x>=0}
const address=field=>({tableId:'T',recordId:'a',field})
const req={intentRef:'shift:1',input:{units:3}}
const task=(id,run,extra={})=>({id,owner:'RULE',priority:1,reads:['oil'],writes:['oil'],needs:[],when:()=>true,run,...extra})
const spend=({values,input})=>({changes:{oil:values.oil-input.units}})
const configure=(tasks=[task('a',spend)],extra={})=>({
 id:'station',version:'1',parameters:{oil:qty},bindings:{oil:address('left')},
 current:()=>true,permit:()=>true,tasks,...extra
})
const read=async host=>(await host.readDatabase()).state.tables.T.a.values
test('one Matrix edit and narrow receipt survive simultaneous duplicate requests, shutdown and reconstruction',async()=>{
 const {host,create,owner,storage}=await fixture()
 const start=await storage.stat(owner),seen=[]
 const step=id=>task(id,args=>{
  assert.deepEqual(Object.keys(args.values),['oil'])
  seen.push(args.values.oil)
  return {...spend(args),records:[{kind:'history',code:'USE',count:1},{kind:'trace',message:'private'}]}
 })
 const def=configure([step('b'),step('a')]),work=host.openWork(def)
 const [a,b]=await Promise.all([work.run(req),work.run(req)])
 assert.deepEqual(a,b)
 assert.deepEqual(seen,[10,7])
 assert.deepEqual(Object.keys(a).sort(),['changed','records','revision','status'])
 assert.equal(a.changed,1)
 assert.equal(a.records.length,2)
 assert.equal(a.status,'committed')
 assert.equal((await storage.stat(owner)).revision,start.revision+1)
 assert.equal((await read(host)).left,4)
 work.close()
 assert.equal(host.dispatchReport().work.programs,0)
 const peer=create().openWork(def)
 assert.deepEqual(await peer.run(req),{...a,status:'replay'})
 await assert.rejects(peer.run({...req,input:{units:2}}),{code:'OPERATION_CONFLICT'})
 await assert.rejects(create().openWork({...def,version:'2'}).run(req),{code:'OPERATION_CONFLICT'})
 assert.deepEqual(seen,[10,7])
 assert.equal((await storage.stat(owner)).revision,start.revision+1)
 assert.equal(host.dispatchReport().work.programs,0)
})
test('an overdraw, missing evidence, or forged workspace source leaves no changes or occupied intent',async()=>{
 const {host,input,owner,storage}=await fixture()
 const start=await storage.stat(owner)
 await assert.rejects(host.openWork(configure([task('a',spend),task('b',spend)])).run({...req,input:{units:6}}),{code:'WORK_VALUE'})
 const pending=host.openWork(configure([task('a',spend,{when:()=>null})]))
 assert.deepEqual(await pending.run(req),{status:'pending'})
 await assert.rejects(host.commitDatabase({...await input({left:0}),source:{kind:'workspace'}}),{code:'WORK_ACCESS'})
 assert.deepEqual(await storage.stat(owner),start)
 const work=host.openWork(configure())
 await Promise.all([work.run(req),work.run({...req,intentRef:'shift:2'})])
 assert.equal((await read(host)).left,4)
})
for(const [cause,code]of Object.entries({other:'SAVE_CONFLICT',restore:'SAVE_CONFLICT',access:'WORK_ACCESS',definition:'WORK_STALE',close:'WORK_CANCELLED'})){
 test('in-flight work cannot cross '+cause,async()=>{
  const {host,storage,owner,create,edit}=await fixture()
  const gate=Promise.withResolvers(),started=Promise.withResolvers()
  let granted=true,current=true
  const work=host.openWork(configure([task('a',async args=>{
   started.resolve()
   await gate.promise
   return spend(args)
  })],{permit:()=>granted,current:()=>current}))
  const job=work.run(req),checked=assert.rejects(job,{code})
  await Promise.race([started.promise,job])
  if(cause==='other')await edit({left:32},create())
  if(cause==='restore'){
   const old=await storage.get(owner)
   old.state.tables.T.a.values.left=31
   await storage.set(owner,old)
  }
  if(cause==='access')granted=false
  if(cause==='definition')current=false
  if(cause==='close')work.close()
  gate.resolve()
  await checked
  const stored=await storage.get(owner)
  assert.equal(stored.state.tables.T.a.values.left,cause==='other'?32:cause==='restore'?31:10)
  assert.ok(!Object.keys(stored.database_operations).some(k=>k.startsWith('work:')))
 })
}

test('settled dice and a debit share one receipt. Replays, stale permissions and failed validation cannot consume draws',async()=>{
 const {host,storage,owner,create}=await fixture(e=>{e.record('T','a').formulas.right='DICE(100)'})
 const build=(extra={})=>configure([task('a',spend,{settles:['die']})],{
  parameters:{oil:qty,die:qty},bindings:{oil:address('left'),die:address('right')},...extra
 })
 const before=await storage.stat(owner)
 assert.throws(()=>host.openWork(build({tasks:[task('a',spend,{settles:['oil']})]})),{code:'WORK_DRAW_DEPENDENCY'})
 await assert.rejects(host.openWork(build({parameters:{oil:qty,die:{...qty,check:()=>false}}})).run(req),{code:'WORK_VALUE'})
 await assert.rejects(host.openWork(build({permit:(_owner,key)=>key!=='die'})).run(req),{code:'WORK_ACCESS'})
 assert.deepEqual(await storage.stat(owner),before)
 const out=await host.openWork(build()).run(req)
 assert.equal(out.changed,2)
 assert.equal((await read(host)).right,50)
 assert.equal((await read(host)).left,7)
 assert.equal(host.dispatchReport().formulaDraws.drawn,1)
 const copy=create(),work=copy.openWork(build())
 assert.equal((await work.run(req)).status,'replay')
 assert.equal((await read(copy)).right,50)
 await work.run({...req,intentRef:'shift:2'})
 assert.equal((await read(copy)).right,98)
 assert.equal((await read(copy)).left,4)
 assert.equal(copy.dispatchReport().formulaDraws.drawn,1)
})
test('work authorization is checked inside the storage transaction after waiting for another writer',async()=>{
 const {host,storage,owner}=await fixture()
 let permitted=true
 const work=host.openWork(configure(undefined,{permit:()=>permitted}))
 const save=storage.commit
 storage.commit=(...args)=>{permitted=false;return save(...args)}
 const start=await storage.stat(owner)
 await assert.rejects(work.run(req),{code:'WORK_ACCESS'})
 assert.deepEqual(await storage.stat(owner),start)
})

test('revocation between two dependent tasks withholds the next projection',async()=>{
 const {host}=await fixture()
 let granted=true,delivered=false
 const work=host.openWork(configure([
  task('a',args=>{granted=false;return spend(args)}),
  task('b',()=>{delivered=true;return {}},{needs:['a']})
 ],{permit:()=>granted}))
 await assert.rejects(work.run(req),{code:'WORK_ACCESS'})
 assert.equal(delivered,false)
 assert.equal((await read(host)).left,10)
})

for(const existing of [false,true])test('preferences concurrently replaced '+(existing?'at the same revision':'from blank')+' invalidate an otherwise current story write',async()=>{
 const {host,owner,storage}=await fixture()
 const key='tisya-matrix-global-preferences'
 const original=await storage.get(owner)
 if(existing)await storage.set(key,structuredClone(original))
 const apply=storage.commit
 storage.commit=async (...args)=>{
  await storage.set(key,structuredClone(original))
  return apply(...args)
 }
 const work=host.openWork(configure())
 await assert.rejects(work.run(req),{code:'SAVE_CONFLICT'})
 assert.deepEqual(await storage.get(owner),original)
 storage.commit=apply
 assert.equal((await work.run(req)).status,'committed')
 assert.equal((await read(host)).left,7)
})

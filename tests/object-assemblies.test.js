import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileAssemblies,assemblyDataReader,assemblyDiagnostics} from '../engine/object-assemblies.mjs'
import {compileWorldOperations} from '../engine/world-operations.mjs'

const base={owner:'alice',holder:'alice'}
const defs={
 id:'works',
 models:[{id:'drill',name:'tool',slots:[{id:'pin',accepts:'metal',min:1,max:1},{id:'cover',accepts:'cloth',min:0,max:2}]}],
 parts:['steel','iron','tin','wool'].map(id=>({id,name:id,...base,spec:id==='wool'?'cloth':'metal'})),
 assemblies:['east','west'].map((id,i)=>({id,model:'drill',name:'private-'+id,...base,aliases:['alias'],fitted:[{slot:'pin',part:i?'iron':'steel'}]})),
 lots:['roll','copy'].map(id=>({id,spec:'film',quantity:10,name:'sheet',...base}))
}
const init=()=>{
 const e=new Runtime()
 e.data.runtime.scope={world_ref:'town',session_ref:'demo',branch_ref:'b'}
 e.data.runtime.calendar={hour:5,minute:59}
 return e
}
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
function start(c=defs,e=init()){
 const lib=compileAssemblies(c),api=lib.bind(e)
 const send=(action,ref,args={})=>api.execute('act'+e.data.runtime.revision,e.data.runtime.revision,
  action==='register'?{action,approve:lib.preview.signature}:{action,ref,proof:'proof-secret',actor:'alice',...args})
 const act=(...a)=>ok(send(...a))
 act('register')
 const ids=Object.fromEntries([...c.parts,...c.assemblies,...c.lots].map(x=>[x.id,api.initialRef(x.id)]))
 return {...api,...ids,act,send,e}
}
test('preview is inert, schemas, ids and initial placements are checked',()=>{
 const e=init(),prev=JSON.stringify(e.data),p=compileAssemblies(defs)
 assert.equal(p.preview.assemblies,2);assert.equal(prev,JSON.stringify(e.data))
 assert.equal(p.bind(e).execute('x',0,{action:'register',approve:'no'}).error.code,'OBJECT_APPROVAL')
 assert.ok(!e.data.schema.X_OBJECT_BOOKS)
 for(const bad of [v=>v.parts.push(v.parts[0]),v=>v.script='x',v=>v.models[0].slots[0].min=2,v=>v.assemblies[0].fitted[0].part='iron',v=>v.assemblies[0].fitted[0].part='wool',v=>v.lots[0].quantity=-1]){
  const c=structuredClone(defs);bad(c);assert.throws(()=>compileAssemblies(c))
 }
})
test('canonical identity survives rename, reload and repeated installation',()=>{
 const a=start();assert.equal(a.lookup('ＡＬＩＡＳ').status,'ambiguous');assert.equal(a.lookup('tool').candidates.length,2)
 a.act('rename',a.east,{name:'new'})
 const b=start(defs,new Runtime(a.e.data))
 for(const n of ['private-east','new'])assert.equal(b.lookup(n).candidates[0].ref,a.east)
 assert.equal(b.read(b.east).sequence,1);assert.equal(b.east,a.east)
 const diff=compileAssemblies({...defs,lots:[]})
 assert.equal(diff.bind(b.e).execute('new',b.e.data.runtime.revision,{action:'register',approve:diff.preview.signature}).error.code,'OBJECT_VERSION')
})
test('scope, duplicate op and version checks apply before writes',()=>{
 const a=start(),cmd={action:'unmount',actor:'alice',proof:'p',ref:a.east,slot:'pin',part:a.steel}
 ok(a.execute('once',1,cmd));assert.equal(a.execute('once',1,cmd).status,'REPLAY')
 assert.equal(a.execute('late',1,cmd).error.code,'OBJECT_STALE')
 assert.throws(()=>a.execute('once',1,{...cmd,proof:'q'}),{code:'OPERATION_CONFLICT'})
 for(const k of ['branch_ref','world_ref','session_ref']){
  const s=a.e.data.runtime.scope,old=s[k];s[k]='other'
  assert.throws(()=>a.read(a.east),{code:'OBJECT_SCOPE'})
  const b=start(defs,a.e);assert.throws(()=>b.read(a.east),{code:'OBJECT_LINK'});s[k]=old
 }
})
test('minimum, fit, maximum and exclusive custody checked on every move',()=>{
 const a=start(),pin={slot:'pin',part:a.steel}
 a.act('unmount',a.east,pin)
 assert.equal(a.read(a.east).complete,false);assert.equal(a.read(a.west).complete,true)
 assert.equal(a.send('mount',a.east,{...pin,part:a.iron}).error.code,'OBJECT_PLACEMENT')
 assert.equal(a.send('mount',a.east,{...pin,part:a.wool}).error.code,'OBJECT_FIT')
 a.act('mount',a.east,pin)
 assert.equal(a.send('mount',a.east,{...pin,part:a.tin}).error.code,'OBJECT_FULL')
 assert.equal(a.read(a.east).complete,true);assert.equal(a.read(a.steel).parent.ref,a.east)
})
test('a swap has one commit and cannot lose the old part on rejection',()=>{
 const a=start(),prev=JSON.stringify(a.e.data.tables),args={slot:'pin',part:a.steel}
 assert.equal(a.send('swap',a.east,{...args,replacement:a.iron}).error.code,'OBJECT_PLACEMENT')
 assert.equal(prev,JSON.stringify(a.e.data.tables))
 a.act('swap',a.east,{...args,replacement:a.tin})
 assert.equal(a.read(a.steel).parent,null)
 assert.equal(a.read(a.tin).parent.ref,a.east)
 assert.equal(a.trace(a.east,1).before.slots[0].parts[0],a.steel)
})
test('loan, return and title transfer include installed parts exactly once',()=>{
 const a=start()
 assert.equal(a.send('transfer',a.steel,{to:'bob'}).error.code,'OBJECT_ATTACHED')
 a.act('lend',a.east,{to:'bob'})
 assert.equal(a.read(a.steel).owner,'alice');assert.equal(a.read(a.steel).holder,'bob')
 assert.equal(a.send('transfer',a.east,{actor:'bob',to:'c'}).error.code,'OBJECT_OWNERSHIP')
 a.act('return',a.east,{actor:'bob'});a.act('transfer',a.east,{to:'bob'})
 for(const id of [a.steel,a.east])assert.equal(a.read(id).owner,'bob')
 assert.equal(a.send('rename',a.east,{name:'x'}).error.code,'OBJECT_CUSTODY')
})
test('replacement needs explicit retained parts and leaves names on the original',()=>{
 const a=start()
 assert.equal(a.send('replace',a.east,{name:'new',keep:[a.iron]}).error.code,'OBJECT_PLACEMENT')
 const {created}=a.act('replace',a.east,{name:'new',keep:[a.steel]})
 assert.notEqual(created,a.east);assert.equal(a.read(a.steel).parent.ref,created)
 assert.equal(a.read(created).prior,a.east);assert.equal(a.read(created).complete,true)
 assert.equal(a.read(a.east).successor,created);assert.ok(!a.read(a.east).active)
 assert.equal(a.lookup('private-east').status,'unknown');assert.equal(a.lookup('private-east',{closed:true}).candidates[0].ref,a.east)
 assert.equal(a.send('rename',a.east,{name:'x'}).error.code,'OBJECT_CLOSED')
 a.act('retire',created);assert.equal(a.read(a.steel).parent,null)
})
test('a lot balances under splitting, transfers, recombination and individual marks',()=>{
 const a=start(),{created:b}=a.act('split',a.roll,{quantity:4})
 assert.equal(a.read(a.roll).quantity,6);assert.equal(a.read(b).quantity,4)
 a.act('lend',b,{to:'bob'});assert.equal(a.send('merge',a.roll,{other:b}).error.code,'OBJECT_MERGE')
 a.act('return',b,{actor:'bob'})
 for(const other of [a.copy,a.roll])assert.equal(a.send('merge',a.roll,{other}).error.code,'OBJECT_MERGE')
 a.act('merge',a.roll,{other:b});assert.equal(a.read(a.roll).quantity,10)
 assert.equal(a.send('merge',a.roll,{other:b}).error.code,'OBJECT_CLOSED')
 const {created:s}=a.act('single',a.roll,{name:'signed'})
 assert.equal(a.read(s).lot,a.roll);assert.equal(a.read(a.roll).quantity,9)
 assert.equal(a.send('merge',a.roll,{other:s}).error.code,'OBJECT_MERGE')
 for(const quantity of [0,9,10,1.5])assert.equal(a.send('split',a.roll,{quantity}).status,'FAILED')
})
function linked(){
 const e=init(),c=structuredClone(defs);c.pack='example';c.assemblies[0].unit='left'
 const w=compileWorldOperations({id:c.pack,version:'1.0.0',worldline:{id:'town',operations:{format:1,hour:6,
  regions:[{id:'home',name:'home',count:1,capacity:2,stock:5,limit:5,rest:2,mature:2}],
  shop:{power:5,raw:0,local:true,minutes:10,storage:10,outputLimit:20,repair:1,upgrade:2,units:[
   {id:'left',name:'tool',region:'home',mark:'a',need:3,yield:4},{id:'right',name:'tool',region:'home',mark:'b',need:3,yield:4}]}
 }}})
 const ops=w.bind(e)
 ok(ops.execute('world',0,{action:'register',approve:w.preview.signature}))
 const tick=minutes=>ok(ops.execute('advance'+e.data.runtime.revision,e.data.runtime.revision,{action:'tick',minutes}))
 return {...start(c,e),ops,tick}
}
test('a missing required part prevents both charges and releases power to the next shop',()=>{
 const a=linked()
 a.act('unmount',a.east,{slot:'pin',part:a.steel});a.tick(11)
 const s=a.ops.read()
 assert.equal(s.regions[0].stock,4);assert.equal(s.shop.power,2);assert.deepEqual(s.shop.units.map(m=>m.goods),[0,4])
})
test('output pins the equipment at completion, even after refitting, replacement and reload',()=>{
 const a=linked();a.tick(1)
 assert.equal(a.send('unmount',a.east,{slot:'pin',part:a.steel}).error.code,'OBJECT_BUSY')
 a.tick(10);a.act('swap',a.east,{slot:'pin',part:a.steel,replacement:a.tin})
 const {created}=a.act('replace',a.east,{name:'next',keep:[a.tin]})
 a.tick(1440)
 assert.equal(a.trace(a.east,1).then.slots[0].parts[0],a.steel)
 assert.equal(a.trace(created,2).then.slots[0].parts[0],a.tin)
 const m=a.ops.read().shop.units[0]
 assert.equal(m.objectRef,created);assert.equal(m.goods,8);assert.equal(m.produced,4)
 assert.equal(a.read(a.east).closedMachine.produced,4)
 assert.equal(a.ops.execute('retire',a.e.data.runtime.revision,{action:'retire',id:'left'}).error.code,'WORLD_OBJECT_BOUND')
 const c=structuredClone(defs);c.pack='example';c.assemblies[0].unit='left'
 const b=start(c,new Runtime(a.e.data))
 assert.deepEqual(b.trace(a.east,1),a.trace(a.east,1))
})
test('diagnostics are read-only, count-only and empty/error aware',async()=>{
 const a=start()
 a.act('rename',a.east,{name:'canary'})
 const prev=JSON.stringify(a.e.data)
 const report=await assemblyDataReader(a.e)()
 assert.equal(report.assemblies.evidence,1);assert.equal(report.assemblies.attached,2)
 assert.equal(assemblyDiagnostics(init().data).stage,'empty');assert.equal(assemblyDiagnostics({}).stage,'error')
 assert.doesNotMatch(JSON.stringify(report),/canary|alice|proof-secret|private-|[0-9a-f]{16}/i)
 assert.equal(JSON.stringify(a.e.data),prev)
 assert.throws(()=>a.e.micro('X_OBJECT_INSTANCES#'+a.east+'.item: ={}',{}),{code:'DERIVED_WRITE'})
})
test('quarantined portions cannot rejoin the source, even after return',()=>{
 const a=start(),{created}=a.act('split',a.roll,{quantity:6})
 a.act('lend',created,{to:'bob'})
 a.act('quarantine',created,{actor:'bob'})
 a.act('return',created,{actor:'bob'})
 assert.equal(a.send('merge',a.roll,{other:created}).error.code,'OBJECT_MERGE')
 assert.equal(a.send('split',created,{quantity:1}).error.code,'OBJECT_QUARANTINE')
 assert.equal(a.read(created).quantity+a.read(a.roll).quantity,10)
})
test('assembly acceptance is explicit after a change and separate from slot completeness',()=>{
 const c=structuredClone(defs);c.models[0].inspection=true
 const a=start(c)
 a.act('unmount',a.east,{slot:'pin',part:a.steel})
 assert.equal(a.send('inspect',a.east).error.code,'OBJECT_INSPECTION')
 assert.equal(a.send('transfer',a.east,{to:'bob'}).error.code,'OBJECT_INCOMPLETE')
 a.act('mount',a.east,{slot:'pin',part:a.steel})
 assert.equal(a.read(a.east).complete,true);assert.equal(a.read(a.east).eligible,false)
 a.act('inspect',a.east);assert.equal(a.read(a.east).eligible,true)
})
test('standalone objects can be tracked by revision without a world clock',()=>{
 const e=init();delete e.data.runtime.calendar
 const a=start(defs,e),{created}=a.act('single',a.roll,{name:'one'})
 assert.equal(a.trace(created,1).at,null)
 assert.equal(a.trace(created,1).revision,e.data.runtime.revision)
})
test('an optional object-only book scales to many same-type instances without components',()=>{
 const e=init(),c={id:'index',models:[{id:'unit',name:'unit',slots:[]}],
  assemblies:Array.from({length:200},(_,i)=>({id:'u'+i,model:'unit',name:'instance '+i,...base,fitted:[]}))}
 const lib=compileAssemblies(c),a=lib.bind(e)
 ok(a.execute('install',0,{action:'register',approve:lib.preview.signature}))
 assert.equal(a.lookup('unit').candidates.length,200)
 ok(a.execute('change',1,{action:'rename',ref:a.initialRef('u199'),name:'latest',actor:'alice',proof:'confirmed'}))
 assert.equal(a.lookup('latest').candidates[0].ref,a.initialRef('u199'))
 assert.equal(a.read(a.initialRef('u0')).sequence,0)
 assert.equal(assemblyDiagnostics(e.data).evidence,1)
})
test('a late write error rolls the new unit, the binding and its evidence back together',()=>{
 const a=linked(),before=JSON.stringify(a.e.data.tables),save=a.e.newRecord.bind(a.e)
 a.e.newRecord=(table,...args)=>{
  if(table==='X_OBJECT_EVIDENCE')throw Error('interrupted')
  return save(table,...args)
 }
 const r=a.send('replace',a.east,{name:'next',keep:[a.steel]})
 assert.equal(r.status,'FAILED');assert.equal(JSON.stringify(a.e.data.tables),before)
 assert.equal(a.ops.read().shop.units[0].objectRef,a.east)
})

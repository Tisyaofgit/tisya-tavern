import test from 'node:test'
import assert from 'node:assert/strict'
import {compose,provide} from './base.mjs'
import {bindFields,personQuery} from './fields.mjs'

const def={id:'mem.atlas.read',owner:'MEM',version:1,kind:'query',scope:'story',inputs:[],
 returns:['count'],permissions:['atlas-read'],reads:['atlas'],writes:[],receipt:'none',
 onDisable:'release',checks:['reads-only']}
const query=(extra={},run=()=>({count:1}))=>provide({...def,...extra},run)
const dep={'mem.atlas.read':1}
const view=run=>query({id:'world.atlas.open',owner:'WORLD',scope:'window',kind:'view',
 entry:{slot:'drawer',title:'图鉴摘要',order:1},dependsOn:dep,permissions:['panel-open']},run)
const command={kind:'command',id:'mem.atlas.prepare',inputs:['intentRef'],returns:['receipt'],
 writes:['atlas'],receipt:'atlas-prepared'}
const setup=(allow=()=>true)=>{
 const ctl=new AbortController()
 const c=compose({owners:['MEM','WORLD','CAST'],slots:['drawer'],allow,signal:ctl.signal})
 return {c,ctl}
}
const install=(c,...units)=>c.preview(units).apply()
const throws=(fn,code)=>assert.throws(fn,{code})
test('checks on declarations, owners, slots and single decision maker',()=>{
 const {c}=setup()
 throws(()=>query({id:'wrong'}),'BASE_DEFINITION')
 throws(()=>query({untrusted:true}),'BASE_DEFINITION')
 throws(()=>query({writes:['atlas']}),'BASE_QUERY_WRITE')
 throws(()=>query({...command,receipt:'none'}),'BASE_RECEIPT')
 throws(()=>query({selects:{age:'age-read'}}),'BASE_SELECT')
 throws(()=>c.preview([{spec:def}]),'BASE_DEFINITION')
 throws(()=>c.preview([query({owner:'EXTRA'})]),'BASE_OWNER')
 throws(()=>c.preview([query(),query()]),'BASE_DUPLICATE')
 throws(()=>c.preview([],{off:['missing']}),'BASE_UNKNOWN')
 throws(()=>c.preview([query({scope:'window',kind:'view',entry:{slot:'bad',title:'!',order:1}})]),'BASE_SLOT')
 throws(()=>c.preview([query(command),query({...command,owner:'WORLD',id:'world.atlas.prepare'})]),'BASE_WRITER_CONFLICT')
 assert.deepEqual(c.describe(),[])
})
test('invalid plans leave the previous graph untouched',async()=>{
 const {c}=setup(),a=query(),b=view(()=>{})
 await install(c,a)
 throws(()=>c.preview([b]),'BASE_MISSING')
 throws(()=>c.preview([query({version:2}),b]),'BASE_VERSION')
 throws(()=>c.preview([query({scope:'task'}),b]),'BASE_SCOPE')
 throws(()=>c.preview([query({dependsOn:dep})]),'BASE_CYCLE')
 throws(()=>c.preview([query(command),query({dependsOn:{'mem.atlas.prepare':1}})]),'BASE_EDGE')
 assert.deepEqual(await c.call(def.id),{count:1})
 assert.equal(c.report().published,1)
})
test('preview never publishes early, no-op, stale preview, old menu and observer failure',async()=>{
 const {c}=setup(),a=query(),b=view(()=>{})
 c.subscribe(()=>{throw Error()})
 const p=c.preview([b,a]), old=c.preview([])
 assert.deepEqual(p.impact.start,[a.spec.id,b.spec.id])
 assert.equal(c.menu('drawer').length,0)
 await p.apply()
 await assert.rejects(old.apply(),{code:'BASE_STALE'})
 await assert.rejects(p.apply(),{code:'BASE_STALE'})
 const [menu]=c.menu('drawer')
 await install(c,a,b)
 assert.equal(c.report().refreshErrors,1)
 await c.preview([a,b],{off:[def.id]}).apply()
 throws(()=>menu.open(),'BASE_STALE')
 assert.equal(c.menu('drawer').length,0)
 assert.equal(c.report().published,2)
})
test('optional query absent, installed, incompatible and disabled',async()=>{
 const {c}=setup(),a=query()
 const b=query({id:'world.size.read',owner:'WORLD',optional:dep},({use})=>use[def.id]?.()??{count:0})
 for(const [all,off,count] of [[[b],[],0],[[a,b],[],1],[[query({version:2}),b],[],0],[[a,b],[def.id],0]]){
  await c.preview(all,{off}).apply()
  assert.equal((await c.call(b.spec.id)).count,count)
  assert.equal(Object.keys(c.describe().find(d=>d.id===b.spec.id).optional).length,count)
 }
})
test('no inherited provider privilege, including optional and transitive calls',async()=>{
 const {c}=setup((owner,id,p)=>owner!=='WORLD'||p!=='atlas-read')
 const b=query({id:'mem.count.read',dependsOn:dep,permissions:['count-read']})
 const d=query({id:'world.count.read',owner:'WORLD',permissions:['count-read'],dependsOn:{'mem.count.read':1}})
 const e=query({id:'world.opt.read',owner:'WORLD',permissions:['count-read'],optional:dep},({use})=>({count:Object.keys(use).length}))
 await install(c,query(),view(()=>{}),b,d,e)
 assert.deepEqual(c.menu('drawer'),[])
 throws(()=>c.call(d.spec.id),'BASE_DENIED')
 assert.deepEqual(await c.call(e.spec.id),{count:0})
 const locked=compose({owners:['MEM'],slots:[],signal:new AbortController().signal})
 await install(locked,query())
 assert.deepEqual(locked.describe(),[])
})
test('inputs, outputs, command receipts and copied values',async()=>{
 const {c}=setup(),out={count:{n:1}}
 await install(c,query({},()=>out))
 await assert.rejects(c.call(def.id,{actor:'author'}),{code:'BASE_INPUT'})
 const result=await c.call(def.id)
 result.count.n=2
 assert.equal(out.count.n,1)
 await install(c,query({},()=>({count:0,secret:true})))
 await assert.rejects(c.call(def.id),{code:'BASE_OUTPUT'})
 await install(c,query(command,()=>({receipt:null})))
 for(const intentRef of ['','x'])await assert.rejects(c.call(command.id,{intentRef}),{code:'BASE_RECEIPT'})
 await install(c,query(command,()=>({receipt:'ok'})))
 assert.deepEqual(await c.call(command.id,{intentRef:'x'}),{receipt:'ok'})
})
test('reverse cleanup continues after a failure, including a failed mount',async()=>{
 const {c}=setup(),released=[]
 await install(c,query(),view(({defer})=>{
  defer(()=>released.push(1))
  defer(()=>{released.push(2);throw Error()})
  throw Error('mount')
 }))
 const v=c.menu('drawer')[0].open()
 await assert.rejects(v.ready,/mount/)
 await v.close()
 assert.deepEqual(released,[2,1])
 assert.equal(c.report().cleanupErrors,1)
 assert.equal(c.report().live,0)
})
test('late view is disposed once after context abort, old callbacks fail',async()=>{
 const {c,ctl}=setup(),late=Promise.withResolvers()
 let released=0,read
 await install(c,query(),view(({use})=>{read=use[def.id];return late.promise}))
 const v=c.menu('drawer')[0].open()
 ctl.abort()
 await c.dispose()
 late.resolve({value:{count:1},dispose:()=>released++})
 await assert.rejects(v.ready,{code:'BASE_STALE'})
 await assert.rejects(read(),{code:'BASE_STALE'})
 await v.close()
 assert.equal(released,1)
 assert.equal(c.report().live,0)
})
test('replacement invalidates consumers but unrelated changes preserve window',async()=>{
 const {c}=setup(),a=query(),b=view(async({use})=>({value:await use[def.id](),dispose:()=>{}}))
 await install(c,a,b)
 const v=c.menu('drawer')[0].open()
 await v.ready
 await install(c,a,b,query(command))
 assert.equal(c.report().live,1)
 await install(c,query(),b)
 assert.equal(c.report().live,0)
})

const sample=overrides=>personQuery({
 resolve:x=>({main:'p',focus:'p'})[x],grant:()=>true,
 load:()=>({revision:2,rows:[{id:'p',values:{name:'青禾'}}]}),...overrides
})
const request={people:['main','focus'],fields:['name','name']}
const person='cast.person.read'
test('catalog has no functions, denied fields, or writable references',async()=>{
 const {c}=setup((owner,id,p)=>p!=='person-age')
 await install(c,sample())
 const [spec]=c.describe()
 assert.deepEqual(spec.selects,{name:'person-name'})
 assert.ok(!('run' in spec))
 assert.throws(()=>{spec.inputs.push('x')},TypeError)
 assert.deepEqual(await c.call(person,request),{revision:2,items:[{name:'青禾'}],positions:[0,0]})
})
test('unexpected fields, arbitrary paths, wildcards and forged authority never reach the adapter',async()=>{
 const {c}=setup((owner,id,p)=>p!=='person-age')
 let loads=0
 await install(c,sample({load:()=>loads++}))
 for(const fields of [[],Array(65).fill('name'),['age'],['name','age'],['name.value'],['*'],['__proto__'],['constructor'],[{}],null]){
  await assert.rejects(c.call(person,{...request,fields}),{code:'BASE_SELECT'})
 }
 await assert.rejects(c.call(person,{...request,purpose:'admin'}),{code:'BASE_INPUT'})
 for(const people of [[],['other'],['main',null],['main','other'],Array(65).fill('main')]){
  await assert.rejects(c.call(person,{...request,people}),{code:'FIELD_UNAVAILABLE'})
 }
 assert.equal(loads,0)
})
test('reader cannot borrow an age grant held by CAST',async()=>{
 const {c}=setup((owner,id,p)=>owner!=='WORLD'||p!=='person-age')
 let loads=0
 const b=query({id:'world.age.read',owner:'WORLD',dependsOn:{[person]:1}},
  ({use})=>use[person]({...request,fields:['age']}))
 await install(c,sample({load:()=>loads++}),b)
 await assert.rejects(c.call(b.spec.id),{code:'BASE_SELECT'})
 assert.equal(loads,0)
})
test('field grants, entity mapping and record access are checked after I/O',async()=>{
 for(const change of ['permission','alias','access','abort']){
  let done=false
  const {c,ctl}=setup((o,i,p)=>!(done&&change==='permission'&&p==='person-name'))
  const late=Promise.withResolvers()
  await install(c,sample({resolve:()=>done&&change==='alias'?'q':'p',
   grant:()=>!(done&&change==='access'),load:()=>late.promise}))
  const pending=c.call(person,request)
  done=true
  if(change==='abort')ctl.abort()
  late.resolve({revision:2,rows:[{id:'p',values:{name:'青禾'}}]})
  await assert.rejects(pending,{code:['permission','abort'].includes(change)?'BASE_STALE':'FIELD_UNAVAILABLE'})
 }
})
test('deny a disallowed alias even for an already authorized person',async()=>{
 const {c}=setup()
 let loads=0
 await install(c,sample({grant:ref=>ref==='main',load:()=>loads++}))
 await assert.rejects(c.call(person,request),{code:'FIELD_UNAVAILABLE'})
 assert.equal(loads,0)
})
test('identity, revision, shape and nested age checks fail closed',async()=>{
 const {c}=setup()
 const age={value:0,unit:'潮年'}
 for(const [id,revision,values] of [['q',1,{age}],['p',-1,{age}],['p',1,{}],['p',1,{age,name:'extra'}],
   ['p',1,{age:{...age,private:1}}],['p',1,{age:{...age,value:NaN}}],['p',1,{age:null}]]){
  await install(c,sample({load:()=>({revision,rows:[{id,values}]})}))
  await assert.rejects(c.call(person,{...request,fields:['age']}),{code:'FIELD_UNAVAILABLE'})
 }
})
test('same STORE helper for holdings, two distinct objects, one request, zero and false preserved',async()=>{
 let calls=0
 const read=bindFields({
  schema:{charges:Number.isSafeInteger,active:v=>typeof v==='boolean'},
  resolve:ref=>ref==='slotA'?'first':'second',grant:()=>true,
  load(ids,keys){
   calls++
   assert.deepEqual(ids,['first','second'])
   assert.deepEqual(keys,['charges','active'])
   return {revision:9,rows:[{id:'first',values:{charges:0,active:false}},{id:'second',values:{charges:1,active:true}}]}
  }
 })
 const data=await read({refs:['slotA','slotB','slotA'],fields:['charges','active','charges']},()=>{})
 assert.equal(calls,1)
 assert.deepEqual(data,{revision:9,items:[{charges:0,active:false},{charges:1,active:true}],positions:[0,1,0]})
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileWorldOperations,operationsDataReader,operationsDiagnostics} from '../engine/world-operations.mjs'
const base={format:1,hour:6,layer:{place:'canary',rate:365},
 regions:['a','b'].map(id=>({id,name:id,count:2,capacity:5,stock:3,limit:6,rest:2,mature:1})),
 shop:{power:5,raw:60,storage:100,outputLimit:300,repair:1,upgrade:1,units:[
  {id:'first',region:'a',name:'mill',mark:'i',need:4,yield:6},{id:'second',region:'b',name:'mill',mark:'ii',need:2,yield:4}]},
 weather:[{id:'rain',weight:2,growth:2},{id:'sun',weight:1,growth:1}],
 display:{capacity:200,threshold:60,sites:'abcdefg'.split('').map(id=>({id}))},
 seats:{minutes:45,stop:'stop',resume:'resume',actors:[{id:'one',ttl:65},{id:'two',ttl:30}]}}
const pack=(operations=base)=>({id:'place',version:'1.0.0',worldline:{id:'world',operations}})
const engine=()=>{
 const e=new Runtime()
 e.data.runtime.scope={world_ref:'world',session_ref:'demo',branch_ref:'b'}
 e.data.runtime.calendar={hour:5,minute:59}
 return e
}
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r}
function setup(c=base,e=engine()){
 const lib=compileWorldOperations(pack(c)),api=lib.bind(e),approve=lib.preview.signature
 const send=(action,args={})=>api.execute('op'+e.data.runtime.revision,e.data.runtime.revision,{action,...args})
 const act=(...v)=>ok(send(...v))
 act('register',{approve})
 return {...api,e,send,act,approve,tick:minutes=>act('tick',{minutes})}
}
test('inert preview, exact keys, links and explicit consent',()=>{
 const e=engine(),before=JSON.stringify(e.data),api=compileWorldOperations(pack()).bind(e)
 assert.equal(before,JSON.stringify(e.data))
 assert.equal(api.execute('op',0,{action:'register',approve:'x'}).error.code,'WORLD_APPROVAL')
 assert.ok(!e.data.schema.X_WORLD_OPERATIONS)
 for(const c of [{...base,script:'1'}, {...base,hour:-1},{...base,regions:[base.regions[1]]},{...base,regions:[...base.regions,base.regions[0]]},{...base,weather:[{id:'a',weight:0,growth:1}]}])assert.throws(()=>compileWorldOperations(pack(c)))
})
test('register twice, reload, switch scopes, stale revision, replay, reject changes',()=>{
 const {e,read,act,approve,execute}=setup()
 const cmd={action:'tick',minutes:1};ok(execute('day',1,cmd))
 assert.equal(execute('day',1,cmd).status,'REPLAY')
 assert.equal(execute('late',1,cmd).error.code,'WORLD_STALE')
 act('register',{approve});const old=read()
 const other=compileWorldOperations({...pack(),version:'2.0.0'})
 assert.equal(other.bind(e).execute('edit',3,{action:'register',approve:other.preview.signature}).error.code,'WORLD_VERSION')
 const reload=setup(base,new Runtime(e.data));assert.deepEqual(reload.read(),old)
 reload.tick(1440);assert.equal(reload.read().days,2)
 for(const k of ['world_ref','session_ref','branch_ref']){
  const prev=e.data.runtime.scope[k];e.data.runtime.scope[k]='else';assert.throws(read,{code:'WORLD_SCOPE'});e.data.runtime.scope[k]=prev
 }
 assert.deepEqual(read(),old)
})
test('journal rolls back clock, dice and state on failed arrival',()=>{
 const {e,read,send}=setup(),prev=read(),time=e.clock().ordinal()
 const r=send('enter',{minutes:1,cargo:['a','a'],permit:true})
 assert.equal(r.status,'FAILED');assert.equal(e.clock().ordinal(),time);assert.deepEqual(read(),prev)
})
test('civil midnight, local dawn, season long jump versus 30 ticks and plain tick',()=>{
 const a=setup()
 const b=new Runtime(a.e.data),api=compileWorldOperations(pack()).bind(b)
 for(let n=0;n<30;n++)a.tick(1440)
 b.tick(30*1440)
 assert.deepEqual(a.read(),api.read())
 assert.equal(a.read().shop.goods,240);assert.equal(a.read().shop.finished,0)
 const x=setup();x.tick(1080);assert.equal(x.read().days,1)
 x.tick(1);assert.equal(x.read().days,1);x.tick(359);assert.equal(x.read().days,1);x.tick(1);assert.equal(x.read().days,2)
})
test('standby never backfills; paused queues expire on resume',()=>{
 const {act,tick,read,e}=setup()
 act('reserve',{id:'one',proof:true});act('pause');e.tick(2880);act('resume')
 assert.equal(read().days,0);assert.equal(read().seats.winner,null)
 tick(1);assert.equal(read().days,1)
})
test('visiting the inner layer does not clone cargo, closing still allows exit',()=>{
 for(const rate of [365,10000]){
  const {tick,read,act,send}=setup({format:1,hour:0,layer:{place:'gate',rate}})
  act('enter',{minutes:1,permit:true,cargo:['bag']});act('gate',{open:false});tick(480);act('exit')
  assert.deepEqual(read().layer,{open:false,inside:false,until:0,inner:480*rate,carried:['bag'],returned:true})
  assert.equal(send('exit').status,'FAILED');assert.equal(send('enter',{minutes:1,permit:true,cargo:[]}).status,'FAILED')
 }
})
test('transfer both legs, last place contention, dormancy and growth',()=>{
 const {tick,read,act,send}=setup()
 act('occupy',{id:'b',n:2});act('migrate',{id:'a',to:'b',n:1})
 assert.equal(send('migrate',{id:'a',to:'b',n:1}).error.code,'WORLD_MIGRATE')
 const [a,b]=read().regions;assert.equal(a.count+b.count,4);assert.equal(a.left,b.arrived)
 act('harvest',{id:'a',n:3});assert.equal(send('harvest',{id:'a',n:1}).status,'FAILED')
 tick(1);assert.equal(read().regions[0].stock,0);tick(2880);assert.equal(read().regions[0].stock,1)
})
test('break, repair, upgrade, final hand work, retirement and overflow',()=>{
 const {act,tick,send,read}=setup()
 act('break',{id:'first'});tick(1);assert.equal(read().shop.goods,4)
 act('repair',{id:'first'});tick(1440);act('upgrade',{id:'first'});tick(1440);tick(1440)
 assert.equal(read().shop.units[0].produced,6)
 assert.equal(send('finish',{present:false,n:1}).error.code,'WORLD_HAND')
 act('finish',{present:true,n:1});act('retire',{id:'first'});tick(1440)
 assert.equal(read().shop.finished,1);assert.equal(read().shop.units[0].produced,6)
 for(const patch of [{outputLimit:1},{power:0},{raw:0}]){
  const x=setup({...base,shop:{...base.shop,...patch}});const a=x.read().shop.raw;x.tick(1);assert.equal(x.read().shop.raw,a)
 }
})
test('shared cap and irreversible record of past threshold',()=>{
 const {act,send,read,publicView}=setup()
 for(const id of 'abc')act('invest',{id,n:60})
 act('invest',{id:'d',n:20});assert.equal(send('invest',{id:'d',n:1}).error.code,'WORLD_CAP')
 act('withdraw',{id:'a',n:60});act('invest',{id:'d',n:40})
 assert.equal(publicView().open,3);assert.equal(read().display.filter(x=>x.ever).length,4)
})
test('the first arrival keeps priority, interruption never extends deadlines',()=>{
 const {act,tick,read,publicView}=setup()
 for(const id of ['two','one'])act('reserve',{id,proof:true})
 assert.equal(read().seats.winner,'two');act('crisis')
 assert.equal(publicView().notice,'stop');assert.equal(read().seats.winner,null)
 tick(45);assert.equal(read().seats.winner,'one');assert.equal(publicView().notice,'resume')
 tick(20);assert.equal(read().seats.winner,null)
})
test('diagnostics report only counts and codes',async()=>{
 const {e,act,publicView}=setup();act('reserve',{id:'two',proof:true})
 const reader=operationsDataReader(e),before=JSON.stringify(e.data)
 assert.equal((await reader()).worldOperations.units,2)
 assert.doesNotMatch(JSON.stringify([await reader(),publicView()]),/canary|mill|two|scope|deadline/)
 assert.equal(JSON.stringify(e.data),before);assert.equal(operationsDiagnostics({}).stage,'error')
})
test('an exact threshold can revive a dormant stock without creating a new site',()=>{
 const c=structuredClone(base)
 c.regions[0].source={level:10,above:10,chances:[{min:0,percent:0},{min:10,percent:100}]}
 c.regions[0].stock=0
 const {act,send,tick,read}=setup(c)
 assert.equal(send('spawn',{id:'a'}).error.code,'WORLD_SPAWN')
 act('adjust',{id:'a',level:9});tick(2880);assert.equal(read().regions[0].stock,0)
 act('adjust',{id:'a',level:10});tick(2880);assert.ok(read().regions[0].stock>0)
 act('adjust',{id:'a',level:11});act('spawn',{id:'a'})
 assert.equal(read().regions[0].newSites,1)
 assert.equal(send('release',{id:'a',n:1}).status,'FAILED')
})
test('local batches are charged once and manual release backs a reversible display',()=>{
 const c=structuredClone(base)
 c.shop.local=true;c.shop.raw=0;c.shop.minutes=10
 c.display={capacity:3,threshold:2,backed:true,sites:[{id:'first'},{id:'second'}]}
 c.regions[0].independent=true
 const {act,tick,read,send,e}=setup(c)
 tick(1);assert.equal(read().shop.units[0].batch,6)
 act('break',{id:'second'});tick(10);assert.equal(read().shop.units[1].waste,2)
 assert.equal(send('harvest',{id:'a',unit:'second',n:1}).error.code,'WORLD_ORIGIN')
 assert.equal(send('invest',{id:'first',n:1}).error.code,'WORLD_STOCK')
 act('finish',{id:'first',n:4,present:true});act('invest',{id:'first',n:3})
 assert.equal(send('invest',{id:'first',n:1}).error.code,'WORLD_CAP')
 act('withdraw',{id:'first',n:2})
 assert.equal(read().shop.units[0].finished,3)
 act('staff',{present:false});tick(1440)
 assert.equal(read().shop.units[0].produced,6)
 const ref=Object.keys(e.rows('X_WORLD_OPERATIONS'))[0]
 assert.throws(()=>e.micro('X_WORLD_OPERATIONS#'+ref+'.state: ={}',{}),{code:'DERIVED_WRITE'})
})
test('clock checks gate on arrival and closes delayed visits on time',()=>{
 const {tick,act,send,read}=setup({format:1,hour:6,layer:{place:'x',rate:2,window:[360,361,3]}})
 act('enter',{permit:true,minutes:1,cargo:[]});tick(60)
 assert.equal(read().layer.inner,6);assert.equal(read().layer.inside,false)
 const old=read()
 assert.equal(send('enter',{permit:true,minutes:1,cargo:[]}).error.code,'WORLD_WINDOW')
 assert.deepEqual(read(),old)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {product} from '../rebirth/product.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'
import {sample,split,theft,handover} from './fixture.mjs'
import {cargo} from './settle.mjs'
import {H,R,E} from './inventory.mjs'
const {Runtime}=await product('engine/runtime.mjs')
const {assertObjectUniqueness}=await product('engine/object-identity.mjs')

function run(ctx,key,action){
  const job=cargo(ctx).prepare(key,[action])
  assert.equal(job.valid(),true)
  const e=new Runtime(ctx.state)
  for(const {tableId:t,recordId:id,values} of job.request.changes){
    if(!e.rows(t)[id])e.newRecord(t,{},id)
    for(const [k,v] of Object.entries(values))e.set([t,id,k,[]],v)
  }
  assertObjectUniqueness(ctx.state,e.data,job.request.changes)
  ctx.state=e.data
  ctx.revision++
  ctx.tick++
  return job
}
const inside=(id,container)=>({type:'move',reason:'寄存',id,to:{container}})
const merge=(id,take)=>({type:'merge',id,take})
const gift=(id,owner)=>({type:'gift',id,owner})
const one=(ctx,id)=>cargo(ctx).inspect([id]).rows.find(x=>x.id===id)

test('mixed units, nested tare, overlapping references and recollection do not change inventory',()=>{
  const c=sample(), before=structuredClone(c.state), view=cargo(c)
  const v=view.inspect(['bag','root','crate','crate','sword'],'kg')
  assert.equal(v.rows.length,4)
  assert.equal(v.bulk,1.2)
  assert.equal(one(c,'crate').load,1600)
  assert.equal(one(c,'bag').load,1200)
  assert.equal(view.inspect(['reserve','bag','crate','reserve']).bulk,1300)
  assert.deepEqual(c.state,before)
})
test('three portions can recombine in either unit with one lineage and no phantom quantity',()=>{
  const c=sample(), {created:[a,b]}=run(c,'divide',split)
  assert.deepEqual(['root',a,b].map(id=>one(c,id).quantity),[0.6,250,0.35])
  assert.equal(cargo(c).inspect(['root',a,b]).bulk,1200)
  assert.equal(one(c,'crate').load,1600)
  run(c,'join',merge(b,a))
  assert.equal(one(c,b).quantity,0.6)
  assert.throws(()=>one(c,a))
  run(c,'finish',merge(b,'root'))
  assert.equal(one(c,b).quantity,1.2)
  assert.equal(one(c,b).lot,'root')
  assert.equal(Object.keys(c.state.tables[R]).length,4)
  assert.throws(()=>one(c,'root'))
})
test('taking a box moves effective custody once. Gifting the box or removing a sword does not gift the inside',()=>{
  const c=sample(), prior=structuredClone(c.state.tables[H]['hold-root'])
  const job=run(c,'grab',theft)
  assert.equal(job.request.changes.filter(r=>r.tableId===R).length,1)
  assert.equal(one(c,'root').holder,'porter')
  assert.equal(one(c,'sword').owner,'receiver')
  assert.equal(one(c,'crate').owner,'merchant')
  run(c,'store',handover)
  run(c,'change-title',gift('crate','receiver'))
  assert.equal(one(c,'root').owner,'merchant')
  assert.equal(one(c,'crate').owner,'receiver')
  assert.deepEqual(c.state.tables[H]['hold-root'],prior)
  run(c,'take-out',{...theft,id:'sword',reason:'借用'})
  assert.equal(one(c,'sword').holder,'porter')
  assert.equal(one(c,'bag').holder,'receiver')
  assert.equal(one(c,'crate').load,1250)
})
test('a closed box can move without exposing its contents. Direct and overlapping content reads are checked',()=>{
  const c=sample()
  c.authorize=(kind,detail)=>kind!=='inspect'||!detail.includes('root')
  assert.throws(()=>one(c,'crate'),{code:'CARGO_DENIED'})
  assert.throws(()=>one(c,'root'),{code:'CARGO_DENIED'})
  const job=run(c,'carry',theft)
  assert.ok(!JSON.stringify(job.request).includes('hold-root'))
  c.authorize=()=>true
  assert.equal(one(c,'root').location,'market')
})
test('split receipts cannot be confused with independent requests and invalidated plans cannot commit',()=>{
  const c=sample(), view=cargo(c)
  const one=view.prepare('single',[split])
  const many=view.prepare('single',[split,structuredClone(split),split])
  assert.deepEqual(one.request,many.request)
  assert.throws(()=>view.prepare('single',[split,theft]),{code:'CARGO_DISAGREEMENT'})
  one.request.changes[0].values.kind='CANARY'
  assert.equal(one.valid(),false)
  assert.equal(many.valid(),true)
  c.authorize=k=>k!=='settle'
  assert.equal(many.valid(),false)
  assert.throws(()=>view.prepare('single',[split]),{code:'CARGO_DENIED'})
  c.owner='elsewhere'
  assert.throws(()=>view.inspect(['crate']),{code:'CARGO_DENIED'})
})
test('no alias-based fusion. Check lineage, actual container and entitlement separately',()=>{
  const c=sample(), {created:[a,b]}=run(c,'divide',split)
  run(c,'store',inside('reserve','bag'))
  assert.throws(()=>run(c,'mix',merge(a,'reserve')),{code:'CARGO_INCOMPATIBLE'})
  run(c,'other-pocket',inside(b,'crate'))
  assert.throws(()=>run(c,'far',merge(a,b)),{code:'CARGO_INCOMPATIBLE'})
  run(c,'same-pocket',inside(b,'bag'))
  run(c,'title',gift(a,'receiver'))
  assert.throws(()=>run(c,'not-ours',merge(a,b)),{code:'CARGO_INCOMPATIBLE'})
  assert.equal(cargo(c).inspect(['crate']).bulk,1300)
})
test('same item in another world or stale permission never authorizes a pending action',()=>{
  const c=sample(), v=cargo(c), plan=v.prepare('hold',[theft])
  c.current=()=>false
  assert.equal(plan.valid(),false)
  assert.throws(()=>v.inspect(['root']),{code:'CARGO_DENIED'})
  assert.throws(()=>v.prepare('hold',[theft]),{code:'CARGO_DENIED'})
})
for(const [name,action] of [
  ['cycle',inside('crate','bag')],['self nesting',inside('bag','bag')],
  ['putting things inside a sword',inside('bag','sword')],
  ['overfilled box',inside('sword','small')],
  ['unknown location',{...theft,to:{holder:'merchant',location:'lost'}}],
  ['unknown holder',{...theft,to:{holder:'sword',location:'quay'}}],
  ['stealing title',{...theft,owner:'porter'}],['unknown transfer',{...theft,reason:'改名'}],
  ['no-op',inside('root','bag')],['merged with itself',merge('root','root')],
  ['fraction below one gram',{...split,cuts:[{quantity:0.1,unit:'g'}]}],
  ['overspent stock',{...split,cuts:[{quantity:1.21,unit:'kg'}]}],
  ['empty remainder',{...split,cuts:[{quantity:1200,unit:'g'}]}],
  ['splitting a unique object',{...split,id:'sword'}]
]) test('preflight rejects '+name+' without touching the snapshot',()=>{
  const c=sample(), h=structuredClone(c.state.tables[H])
  assert.throws(()=>cargo(c).prepare('reject',[action]))
  assert.deepEqual(c.state.tables[H],h)
  assert.deepEqual(c.state.tables[R],{})
})
test('an exact fit is legal. One extra gram is not',()=>{
  const c=sample()
  run(c,'just-fits',inside('small','crate'))
  assert.equal(one(c,'crate').load,1800)
  assert.equal(one(c,'small').load,0)
  const [packet]=run(c,'take-one',{type:'split',id:'reserve',cuts:[{quantity:1,unit:'g'}]}).created
  assert.throws(()=>run(c,'overweight',inside(packet,'small')),{code:'CARGO_CAPACITY'})
  assert.equal(one(c,packet).location,'quay')
})
test('a capacity check walks all ancestors and includes the empty inner box',()=>{
  const c=sample()
  c.state.tables[E].crate.values.capacity=1650
  assert.throws(()=>run(c,'move',inside('reserve','bag')),{code:'CARGO_CAPACITY'})
  assert.equal(one(c,'bag').load,1200)
})
test('expired or unsupported metadata, broken references and previous ownership cannot be erased',()=>{
  for(const change of [
    s=>s[H]['hold-root'].values.charges=1,
    s=>s[H]['hold-root'].states.quantity='unknown',
    s=>s[H]['hold-root'].values.container_ref='merchant',
    s=>s[H]['hold-root'].values.item_instance_ref='sword',
    s=>s.M_LIST_VALUES['hold-root-owner_ref'].values.owner_row_uuid='hold-sword',
    s=>s[E].root.values.parent_container_ref='crate',
    s=>s.T_STATIC_ITEMS_SKILLS.blade.states.weight='unknown'
  ]){
    const c=sample()
    change(c.state.tables)
    assert.throws(()=>cargo(c).prepare('move',[theft]))
  }
})
test('a later or corrupt historical link cannot be read as a present holding',()=>{
  const c=sample()
  run(c,'step',split)
  c.tick=48
  assert.throws(()=>one(c,'root'),{code:'CARGO_TIME'})
  c.tick=60
  const r=Object.values(c.state.tables[R])[0]
  r.values.source_batch_ref=r.values.instance_ref
  assert.throws(()=>one(c,'root'),{code:'CARGO_LINEAGE'})
})
test('unified diagnostics expose only fixed codes and counts across timeout, invalidation and failures',async()=>{
  const {collectInspectionReport,safeDataInspection}=await product('inspection-report.js')
  const view=cargo(sample())
  let live=true, obtain=()=>null
  const inspect=async(probe=view,timeout=500)=>{
    const readData=diagnosticReader({safeDataInspection,obtain,current:()=>live,options:{},api:{},cargo:probe})
    const out=(await collectInspectionReport({readData,timeout})).data
    assert.doesNotMatch(JSON.stringify(out),/CANARY|草药|merchant|hold-root|porter/)
    return out
  }
  assert.equal((await inspect()).report.cargo.status,'empty')
  view.inspect(['crate'])
  assert.deepEqual((await inspect()).report.cargo.report,{code:'CARGO_CHECKED',checks:1,errors:0})
  assert.throws(()=>view.inspect(['CANARY']))
  assert.equal((await inspect()).report.cargo.status,'error')
  assert.equal((await inspect({report:()=>null})).report.cargo.status,'unavailable')
  await inspect({report:()=>({checks:0,errors:0,secret:'CANARY'})})
  const wait=Promise.withResolvers()
  obtain=()=>wait.promise
  assert.equal((await inspect(view,5)).status,'timeout')
  wait.resolve(null)
  obtain=()=>{live=false;return null}
  assert.equal((await inspect()).report.cargo,undefined)
  assert.deepEqual(view.report(),{checks:2,errors:1})
})

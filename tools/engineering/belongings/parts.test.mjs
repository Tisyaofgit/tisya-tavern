import assert from 'node:assert/strict'
import test from 'node:test'
import {worlds} from './sample.mjs'
import {product} from '../rebirth/product.mjs'
import {createGraph} from '../delta/graph.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'
import {partPlanner} from './plan.mjs'
import {D,L,Q,T} from './parts.mjs'

const {Runtime} = await product('engine/runtime.mjs')
const commit = (f,plan) => {
  assert.ok(plan.valid())
  const e = new Runtime(f.target.state)
  for (const c of plan.changes) {
    const {tableId:t,recordId:id} = c
    if (!e.rows(t)[id]) e.newRecord(t,{},id)
    for (const [key,v] of Object.entries(c.values)) e.set([t,id,key,[]],v)
    Object.assign(e.record(t,id).metadata,structuredClone(c.metadata??{}))
  }
  const card = Object.values(e.rows(D))[0]
  e.set(['T_SYS_ENTITIES',card.metadata.personAdoption.entityId,'name',[]],card.values.name,'derived')
  f.target.state=e.data
  f.local=e.data.tables
  return card
}
const plan = f => partPlanner().plan(f.ctx)
const bump = f => f.source.bundle.local_revision++

test('explicit typed links, units and dates survive once. Local age rolls over only on the birthday',()=>{
  const f=worlds(), p=plan(f)
  assert.doesNotMatch(JSON.stringify(p),/CANARY|north-unit|north-cal|north-port|life_stage/)
  const card=commit(f,p)
  const birth=f.local[T][card.values.birth_time].values
  const {year,month,day}=birth
  assert.deepEqual([year,month,day],[108,4,3])
  const g=createGraph({sources:{birth:{year,month,day},now:{year:126,month:4,day:2},adultAt:18},rules:[
    {key:'age',needs:['birth','now'],compute:({birth:b,now:n})=>
      n.year-b.year-Number(n.month<b.month || n.month===b.month&&n.day<b.day)},
    {key:'adult',needs:['age','adultAt'],compute:s=>s.age>=s.adultAt}
  ]})
  assert.deepEqual([g.read('age'),g.read('adult')],[17,false])
  g.accept(g.plan({now:{year:126,month:4,day:3}}))
  assert.deepEqual([g.read('age'),g.read('adult')],[18,true])
  assert.deepEqual(plan(f).changes,[])
})
test('a complete reorder moves the same children even when two names are equal',()=>{
  const f=worlds()
  f.old[L].a.values.text_value=f.old[L].b.values.text_value
  const first=commit(f,plan(f))
  const ids=first.values.languages
  f.old[D].person.values.languages=['b','a']
  f.old[L].a.values.sequence=2
  f.old[L].b.values.sequence=1
  bump(f)
  const next=commit(f,plan(f))
  assert.deepEqual(next.values.languages,[ids[1],ids[0]])
  assert.equal(Object.keys(f.local[L]).length,2)
})
test('omitted fields do not request the unavailable mapping, delete values, or advance their baseline',()=>{
  const f=worlds()
  const first=commit(f,plan(f))
  f.ctx.fields=['languages','languages']
  f.bindings.clear()
  f.old[L].a.values.text_value='北岸方言'
  bump(f)
  const changed=commit(f,plan(f))
  assert.deepEqual(changed.metadata.adoptedParts.height,first.metadata.adoptedParts.height)
  assert.equal(changed.values.height,first.values.height)
})
test('preserve a local edit, pause on competing changes, never patch a sibling field alone',()=>{
  const f=worlds()
  const card=commit(f,plan(f))
  const h=f.local[Q][card.values.height].values
  h.value=1750
  assert.equal(plan(f).result.height,'local')
  f.old[L].a.values.text_value='改名'
  f.old[Q].size.values.value=180
  bump(f)
  assert.throws(()=>plan(f),{code:'PART_CONFLICT'})
  assert.equal(h.value,1750)
  assert.equal(f.local[L][card.values.languages[0]].values.text_value,'北岸话')
})
test('a detached member cannot silently revive an old target row',()=>{
  const f=worlds()
  commit(f,plan(f))
  f.old[D].person.values.languages=['a']
  bump(f)
  commit(f,plan(f))
  f.old[D].person.values.languages=['a','b']
  bump(f)
  assert.throws(()=>plan(f),{code:'PART_REVIEW'})
})
test('a damaged local baseline cannot claim a new source value',()=>{
  const f=worlds()
  const card=commit(f,plan(f))
  delete card.metadata.adoptedParts.languages.stamp
  assert.throws(()=>plan(f),{code:'PART_REVIEW'})
})
test('same version substituted or coming back from an older source cannot silently alter a child',()=>{
  const f=worlds()
  bump(f)
  commit(f,plan(f))
  f.old[L].a.values.text_value='new'
  assert.throws(()=>plan(f),{code:'PART_STALE'})
  f.source.bundle.local_revision--
  assert.throws(()=>plan(f),{code:'PART_STALE'})
})
for (const [name,change] of [
  ['unselected key',f=>f.ctx.fields.push('organization_ref')],
  ['same source owner',f=>f.target.owner=f.source.owner],
  ['missing unit map',f=>f.bindings.delete('M_UNITS:north-unit')],
  ['wrong dimension',f=>f.local.M_UNITS['south-unit'].values.dimension='mass'],
  ['unsafe conversion',f=>f.bindings.get('M_UNITS:north-unit').factor=Number.MAX_SAFE_INTEGER],
  ['unsupported calendar',f=>f.old.M_CALENDAR_RULES['north-cal'].values.mode='MONTH_TABLE'],
  ['calendar exception outside the nominal fixed year',f=>{
    f.local.M_CALENDAR_EXCEPTIONS.leap={values:{calendar_ref:'south-cal',extra_days:1}}
  }],
  ['target requires a different field type',f=>{
    f.target.state.schema[D].fields.find(x=>x.key==='height').ref='M_WORLD_TIME'
  }],
  ['calendar mismatch',f=>f.local.M_CALENDAR_RULES['south-cal'].values.days_per_month=28],
  ['bad date',f=>f.old[T].birth.values.day=31],
  ['birthplace lacks mapping',f=>f.bindings.delete('T_STATIC_PLACES:north-port')],
  ['wrong parent',f=>f.old[L].a.values.owner_row_uuid='another'],
  ['wrong child field',f=>f.old[L].a.values.owner_field='interests'],
  ['unmapped reference',f=>f.old[L].a.values.item_type='reference'],
  ['rogue payload',f=>f.old[Q].size.values.formula_ref='secret'],
  ['formula',f=>f.old[Q].size.formulas={value:'hidden'}],
  ['unknown quantity',f=>f.old[Q].size.states.value='unknown'],
  ['duplicate child link',f=>f.old[D].person.values.languages=['a','a']],
  ['locked name inside language',f=>f.old[L].a.values.text_value='CA NARY'],
  ['wrong sequence',f=>f.old[L].b.values.sequence=1],
  ['withheld leg',f=>f.ctx.grant=(side,t,id)=>id!=='b'],
  ['unapproved write',f=>f.ctx.grant=(side,t)=>side!=='write'||t!==T]
]) test('rejects '+name+' without a partial change',()=>{
  const f=worlds()
  change(f)
  assert.throws(()=>plan(f),/^Error: PART_/)
  assert.equal(Object.keys(f.local[D]).length,0)
})
test('target or source changes invalidate prepared work, including revocation and ratio change',()=>{
  for(const change of [f=>f.target.token='later',f=>f.ctx.grant=(_s,_t,id)=>id!=='b',
      f=>f.bindings.get('M_UNITS:north-unit').factor=1, bump]){
    const f=worlds(), p=plan(f)
    assert.equal(p.valid(),true)
    change(f)
    assert.equal(p.valid(),false)
  }
})
test('report contains terminal states and counts only, never selected fields, links or values',async()=>{
  const {collectInspectionReport,safeDataInspection}=await product('inspection-report.js')
  const parts=partPlanner(), f=worlds()
  let live=true, obtain=()=>null
  const inspect=async(raw,timeout=500)=>{
    const readData=diagnosticReader({safeDataInspection,obtain,current:()=>live,options:{},api:f.ctx.api,
      parts,custody:{report:()=>raw}})
    const out=(await collectInspectionReport({readData,timeout})).data
    assert.doesNotMatch(JSON.stringify(out),/CANARY|north-port|青洲|南岸|藏剑/)
    return out
  }
  assert.equal((await inspect(null)).report.parts.status,'empty')
  parts.plan(f.ctx)
  const ok=await inspect({checks:1,errors:0,private:'CANARY'})
  assert.equal(ok.report.parts.report.code,'PERSON_PARTS_CHECKED')
  assert.equal(ok.report.custody.report.code,'CUSTODY_CHECKED')
  f.ctx.fields=['secret']
  assert.throws(()=>parts.plan(f.ctx))
  assert.equal((await inspect(null)).report.custody.status,'unavailable')
  const failure=await inspect({checks:1,errors:1})
  assert.equal(failure.report.parts.status,'error')
  assert.equal(failure.report.custody.status,'error')
  const wait=Promise.withResolvers()
  obtain=()=>wait.promise
  assert.equal((await inspect(null,5)).status,'timeout')
  wait.resolve(null)
  obtain=()=>{live=false;return null}
  assert.equal((await inspect(null)).report.parts,undefined)
})

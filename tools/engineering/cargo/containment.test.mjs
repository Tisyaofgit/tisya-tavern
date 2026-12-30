import test from 'node:test'
import assert from 'node:assert/strict'
import {containment} from './containment.mjs'

const outer = id => ({id,container:null,holder:'porter',location:'quay',owner:'trader',box:true})
const inside = (id,container,box=false) => ({id,container,holder:null,location:null,owner:'herbalist',box})
const cargo = () => [
  inside('powder','bag'), outer('cart'), inside('bag','cart',true),
  inside('bark','cart'), outer('case'), inside('root','case')
]
const invalid = {code:'CONTAINMENT_INVALID'}
const cycle = {code:'CONTAINMENT_CYCLE'}

test('moving a cart changes custody and location of its contents but preserves each owner',()=>{
  const rows = cargo(), old = containment(rows)
  Object.assign(rows[1],{location:'market',holder:'thief'})
  const now = containment(rows)
  assert.deepEqual(old.locate('powder'),{
    id:'powder',root:'cart',location:'quay',holder:'porter',owner:'herbalist'
  })
  assert.deepEqual(now.locate('powder'),{
    id:'powder',root:'cart',location:'market',holder:'thief',owner:'herbalist'
  })
  assert.equal(now.locate('cart').owner,'trader')
  assert.equal(now.locate('root').holder,'porter')
  assert.equal(rows[0].location,null)
  now.locate('powder').holder = 'other'
  assert.equal(now.locate('powder').holder,'thief')
})

test('overlapping manifests count each instance once in stable preorder',()=>{
  const rows = cargo(), ids = ['bag','cart','powder','bag','case','root']
  const expected = ['cart','bag','powder','bark','case','root']
  const view = containment(rows)
  assert.deepEqual(view.expand(ids),expected)
  assert.deepEqual(containment(rows.toReversed()).expand(ids.toReversed()),expected)
  assert.deepEqual(view.expand(['root','bag']),['bag','powder','root'])
  assert.deepEqual(view.expand([]),[])
  assert.deepEqual(containment([]).expand([]),[])
})

test('a move can change parents or unpack but cannot use a leaf, itself, or any descendant',()=>{
  const rows = cargo(), view = containment(rows)
  assert.equal(view.checkMove('bag','case'),true)
  assert.equal(view.checkMove('bag',null),true)
  assert.equal(view.checkMove('bag','cart'),true)
  assert.throws(()=>view.checkMove('bag','bag'),cycle)
  assert.throws(()=>view.checkMove('cart','bag'),cycle)
  assert.throws(()=>view.checkMove('case','bark'),invalid)
  assert.equal(view.locate('powder').root,'cart')
  rows[2].container='case'
  const after=containment(rows)
  assert.equal(after.locate('powder').root,'case')
  assert.deepEqual(after.expand(['cart']),['cart','bark'])
})

test('reject duplicate physical rows, missing or non-box parents and simultaneous custodians',()=>{
  for (const patch of [{id:'cart'},{container:'missing'},{container:'bark'},{owner:''},
    {box:'yes'},{location:'quay'},{holder:'porter'},{holder:undefined},{container:null}]) {
    const rows=cargo()
    Object.assign(rows[0],patch)
    assert.throws(()=>containment(rows),invalid)
  }
  for (const v of [undefined,null,{},[null],[{...outer('cart'),holder:null}],[outer(' ')]])
    assert.throws(()=>containment(v),invalid)
})

test('even a disconnected cycle with an apparently valid second root fails the snapshot',()=>{
  for (const parent of ['cart','bag'])
    assert.throws(()=>containment([...cargo().filter(x=>x.id!=='cart'),inside('cart',parent,true)]),cycle)
})

test('no partial result on unknown references and no private identifiers in failures',()=>{
  const view=containment(cargo())
  for (const fn of [()=>view.locate('CANARY'),()=>view.expand(['root','CANARY']),()=>view.expand('root'),
    ()=>view.checkMove('CANARY',null),()=>view.checkMove('cart','CANARY')])
    assert.throws(fn,{...invalid,message:invalid.code})
})

test('a 20000-level chain supports overlapping queries and cycle checks without recursive calls',()=>{
  const count=20000, rows=[outer('0')]
  for(let i=1;i<count;i++)rows.push(inside(String(i),String(i-1),true))
  const view=containment(rows.toReversed())
  const last=String(count-1)
  assert.equal(view.locate(last).root,'0')
  assert.throws(()=>view.checkMove('0',last),cycle)
  assert.deepEqual(view.expand(rows.map(x=>x.id).reverse()),rows.map(x=>x.id))
  rows[0]=inside('0',last,true)
  assert.throws(()=>containment(rows),cycle)
})

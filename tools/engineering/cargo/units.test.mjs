import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {product} from '../rebirth/product.mjs'
import {measure} from './units.mjs'

const {Runtime}=await product('engine/runtime.mjs')
const {initializeState}=await product('engine/materials.mjs')
const catalog=JSON.parse(readFileSync(resolve(process.env.TISYA_PRODUCT,'engine/catalog.json')))
const world='river', scope={world_ref:world,session_ref:'now',branch_ref:'main'}
const e=new Runtime(initializeState(catalog,scope))
e.newRecord('T_STATIC_WORLDS',{name:'渡口'},world)
for(const id of ['kg','g','mg','third','other'])
  e.newRecord('M_UNITS',{scope_world_id:world,label:id==='kg'?'千克':'克',dimension:'mass'},id)
function ratio(id,from_unit,to_unit,numerator,denominator){
  const mode=denominator===undefined?{conversion_mode:'LINEAR_FACTOR'}:{conversion_mode:'FRACTION',denominator}
  e.newRecord('M_UNIT_RATIOS',{scope_world_id:world,from_unit,to_unit,numerator,...mode,value_state:'known'},id)
}
ratio('kg-g','kg','g',1000)
ratio('g-mg','g','mg',1000)
ratio('mg-kg','mg','kg',1,1000000)
ratio('bad','kg','mg',900000)
ratio('third-g','third','g',1,3)
const state=e.data
const open=(opts={})=>measure({world,state,units:['kg','g','mg','third','other'],
  ratios:['kg-g','g-mg','mg-kg','third-g'],...opts})
const denied={code:'CARGO_UNIT_INVALID',message:'CARGO_UNIT_INVALID'}

test('native rows supply exact direct, reciprocal, multi-hop and scientific-decimal conversion',()=>{
  const {convert,sum}=open()
  assert.equal(convert(1.2,'kg','g'),1200)
  assert.equal(convert(250,'g','kg'),0.25)
  assert.equal(convert(0.0000001,'kg','mg'),0.1)
  assert.equal(convert(450000,'mg','kg'),0.45)
  assert.equal(sum([{quantity:0.1,unit:'kg'},{quantity:200,unit:'g'}],'kg'),0.3)
  assert.equal(convert(0,'g','kg'),0)
  assert.equal(sum([],'kg'),0)
})
test('rejects rounded output but does not round each term of an exact sum',()=>{
  const {convert,sum}=open()
  assert.throws(()=>convert(1,'third','g'),denied)
  assert.equal(sum(Array(3).fill({quantity:1,unit:'third'}),'g'),1)
  assert.throws(()=>sum([{quantity:1,unit:'g'},{quantity:1e-18,unit:'g'}],'g'),denied)
})
test('overflows, unavailable values and missing units cannot silently become zero',()=>{
  const {convert,sum}=open()
  for(const v of [-1,null,'5',NaN,Infinity,Number.MAX_SAFE_INTEGER])
    assert.throws(()=>convert(v,'kg','g'),denied)
  assert.throws(()=>sum([{}],'g'),denied)
  assert.throws(()=>sum([],'other-world'),denied)
  assert.throws(()=>convert(1,'g','other'),denied)
})
test('multiple valid routes agree. A conflicting one invalidates the whole set',()=>{
  assert.equal(open({ratios:['kg-g','g-mg']}).convert(1,'kg','mg'),1000000)
  assert.throws(()=>open({ratios:['kg-g','g-mg','bad']}),denied)
  assert.throws(()=>open({units:['kg']}),denied)
  assert.throws(()=>open({ratios:[]}).convert(1,'kg','g'),denied)
})
test('wrong world, dimension, inactive row or out-of-scope formula is rejected',()=>{
  assert.throws(()=>open({world:'outside'}),denied)
  for(const change of [x=>x.values.dimension='count', x=>x.values.scope_world_id='other',
    x=>x.values.deleted=true,x=>x.formulas.dimension='private']){
    const copy=structuredClone(state)
    change(copy.tables.M_UNITS.g)
    assert.throws(()=>open({state:copy}),denied)
  }
})
test('only live positive mass ratios without offsets are accepted',()=>{
  for(const change of [x=>x.values.value_state='unknown',x=>x.states.numerator='unset',
    x=>x.values.numerator=0,x=>x.values.denominator=-1,x=>x.values.conversion_mode='AFFINE',
    x=>x.values.scope_world_id='other', x=>x.values.offset=1,x=>x.values.calendar_ref='c',
    x=>x.states.denominator='unknown']){
    const copy=structuredClone(state)
    change(copy.tables.M_UNIT_RATIOS['mg-kg'])
    assert.throws(()=>open({state:copy}),denied)
  }
})

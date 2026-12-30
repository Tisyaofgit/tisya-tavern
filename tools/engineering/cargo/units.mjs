// Host supplies a pinned Matrix snapshot and an explicit allowlist for this
// world. Compile once for the batch. Never infer a ratio from a unit label.
import {product} from '../rebirth/product.mjs'
const {compileUnitRatios}=await product('engine/mechanical_runtime.mjs')
const {matrixRecordIndex,matrixRecordVisible}=await product('engine/prompt-boundary.mjs')

function invalid(){throw Object.assign(Error('CARGO_UNIT_INVALID'),{code:'CARGO_UNIT_INVALID'})}
function check(ok){if(!ok)invalid()}
const word=x=>typeof x==='string' && x.trim().length>0
const same=([a,b],[c,d])=>a*d===b*c
function reduced(n,d){
  let a=n,b=d
  while(b)[a,b]=[b,a%b]
  return [n/a,d/a]
}
const times=([a,b],[c,d])=>reduced(a*c,b*d)
const add=([a,b],[c,d])=>reduced(a*d+c*b,b*d)
const inverse=([n,d])=>[d,n]

// Matrix serializes numbers as decimal JSON. Keep those exact values, even
// when an intermediate conversion is a non-terminating fraction.
function decimal(value){
  check(Number.isFinite(value) && value>=0 && value<=Number.MAX_SAFE_INTEGER)
  const [mantissa,exp='0']=String(value).split('e')
  const [whole,fraction='']=mantissa.split('.')
  const n=BigInt(whole+fraction), places=fraction.length-Number(exp)
  return places>0?reduced(n,10n**BigInt(places)):[n*10n**BigInt(-places),1n]
}
function number([n,d]){
  let divisor=d,twos=0,fives=0
  while(divisor%2n===0n){divisor/=2n;twos++}
  while(divisor%5n===0n){divisor/=5n;fives++}
  check(divisor===1n)
  const places=Math.max(twos,fives)
  const value=Number(String(n*(10n**BigInt(places)/d))+'e-'+places)
  check(same(decimal(value),[n,d]))
  return value
}

export function measure({state,world,units,ratios}={}){
  const scope={...state?.runtime?.scope,audience:'author'}
  check(word(world) && scope.world_ref===world && Array.isArray(units) && units.length && Array.isArray(ratios))
  const index=matrixRecordIndex(state)
  check(index.size===Object.keys(state.tables.X_RECORD_META??{}).length)
  function row(table,id,keys){
    check(word(id) && Object.hasOwn(state.tables[table]??{},id) &&
      matrixRecordVisible(state,table,id,scope,index))
    const r=state.tables[table][id],v=r.values
    check(v.row_uuid===id && v.scope_world_id===world && !v.calendar_ref)
    for(const key of ['row_uuid','scope_world_id',...keys])
      check(r.states[key]==='known' && !r.formulas?.[key])
    return v
  }
  const source=[...new Set(units)].map(id=>{
    const u=row('M_UNITS',id,['dimension'])
    check(u.dimension==='mass' && word(u.label))
    return u
  })
  const rules=[...new Set(ratios)].map(id=>{
    const r=row('M_UNIT_RATIOS',id,['value_state','from_unit','to_unit','conversion_mode','numerator'])
    check(r.value_state==='known' && (!r.dimension || r.dimension==='mass') &&
      ['LINEAR_FACTOR','FRACTION'].includes(r.conversion_mode))
    for(const key of ['denominator','offset']){
      const entry=state.tables.M_UNIT_RATIOS[id]
      if(Object.hasOwn(entry.values,key)||Object.hasOwn(entry.states,key))
        check(entry.states[key]==='known' && !entry.formulas?.[key])
    }
    return r
  })
  let rows
  try {rows=compileUnitRatios({M_UNITS:source,M_UNIT_RATIOS:rules})} catch {invalid()}
  const edges=new Map(source.map(u=>[u.row_uuid,[]]))
  for(const r of rows){
    const k=times(decimal(r.numerator),inverse(decimal(r.denominator)))
    edges.get(r.from_unit).push([r.to_unit,k])
    edges.get(r.to_unit).push([r.from_unit,inverse(k)])
  }
  // All paths inside a component must agree, including reciprocal edges.
  const scales=new Map()
  for(const root of edges.keys()){
    if(scales.has(root))continue
    const queue=[root]
    scales.set(root,{root,factor:[1n,1n]})
    for(const here of queue) for(const [there,k] of edges.get(here)){
      const factor=times(scales.get(here).factor,k)
      if(scales.has(there))check(same(scales.get(there).factor,factor))
      else {scales.set(there,{root,factor});queue.push(there)}
    }
  }
  function as(value,from,to){
    const a=scales.get(from), b=scales.get(to)
    check(a && b && a.root===b.root)
    return times(decimal(value),times(b.factor,inverse(a.factor)))
  }
  return Object.freeze({
    convert:(value,from,to)=>number(as(value,from,to)),
    sum(entries,to){
      check(Array.isArray(entries) && scales.has(to))
      let total=[0n,1n]
      for(const x of entries)total=add(total,as(x?.quantity,x?.unit,to))
      return number(total)
    }
  })
}

// Bind once per visibility-equivalent audience, purpose, world and time.
// All functions come from trusted composition. A client supplies neither a
// database path nor its own credential, decoder, object identity or predicate.
import {provide} from './base.mjs'

const unavailable=()=>{throw Object.assign(Error('FIELD_UNAVAILABLE'),{code:'FIELD_UNAVAILABLE'})}
const text=s=>typeof s==='string'&&s.trim().length>0
const record=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const exact=(row,keys)=>record(row)&&Object.keys(row).length===keys.length&&keys.every(k=>Object.hasOwn(row,k))
const list=xs=>Array.isArray(xs)&&xs.length>0&&xs.length<=64&&[...xs].every(text)

// STORE helper, privately bound for one domain. One load per batch. The adapter
// must read one snapshot and return every requested identity in the same order.
export function bindFields({schema,resolve,grant,load}){
 const validators=new Map(Object.entries(schema))
 if(!validators.size||[resolve,grant,load,...validators.values()].some(fn=>typeof fn!=='function'))
  throw new TypeError('FIELD_BINDING')
 return async function read({refs,fields},guard){
  guard()
  if(!list(refs)||!list(fields))unavailable()
  const keys=[...new Set(fields)]
  if(keys.some(f=>!validators.has(f)))unavailable()
  const unique=new Map(),matches=new Map()
  function authorize(ref,id){
   if(!text(id)||keys.some(f=>grant(ref,id,f)!==true))unavailable()
  }
  const positions=refs.map(ref=>{
   if(!matches.has(ref))matches.set(ref,resolve(ref))
   const id=matches.get(ref)
   authorize(ref,id)
   if(!unique.has(id))unique.set(id,unique.size)
   return unique.get(id)
  })
  const ids=[...unique.keys()]
  guard()
  const result=await load([...ids],[...keys])
  guard()
  for(const [ref,id] of matches){
   if(resolve(ref)!==id)unavailable()
   authorize(ref,id)
  }
  if(!Number.isSafeInteger(result?.revision)||result.revision<0||!Array.isArray(result.rows)||
     result.rows.length!==ids.length)unavailable()
  const items=ids.map((id,i)=>{
   const row=result.rows[i]
   if(row?.id!==id||!exact(row.values,keys))unavailable()
   return Object.fromEntries(keys.map(k=>{
    const v=row.values[k]
    if(validators.get(k)(v)!==true)unavailable()
    return [k,structuredClone(v)]
   }))
  })
  guard()
  return {revision:result.revision,items,positions}
 }
}

// CAST owns the public vocabulary, output types and field-level grants.
// No unscoped store.fields.read is published to pages or packs.
const personFields={
 name:{permission:'person-name',check:text},
 age:{permission:'person-age',check:v=>exact(v,['value','unit'])&&Number.isFinite(v.value)&&v.value>=0&&text(v.unit)}
}
const fieldMap=property=>Object.fromEntries(Object.entries(personFields).map(([k,v])=>[k,v[property]]))
export function personQuery({resolve,grant,load}){
 const read=bindFields({schema:fieldMap('check'),resolve,grant,load})
 return provide({
  id:'cast.person.read',owner:'CAST',version:1,scope:'story',kind:'query',
  inputs:['people','fields'],selects:fieldMap('permission'),
  returns:['revision','items','positions'],permissions:['read-visible-person-fields'],
  reads:['person-binding','dossier-fields'],writes:[],receipt:'none',onDisable:'release',
  checks:['same-person-two-positions','allowed-fields-only','no-bundle-get']
 },async({input,guard})=>{
  try{return await read({refs:input.people,fields:input.fields},guard)}
  catch(error){
   if(error?.code==='BASE_STALE')throw error
   // The public boundary must not distinguish hidden, absent or stale rows.
   unavailable()
  }
 })
}

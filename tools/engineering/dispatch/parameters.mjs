// Trusted binding of existing world fields. This registry stores contracts
// only. No new value store, decoder supplied by a caller, or dynamic script.
import {canonical} from '../base/value.mjs'

export const check=(ok,code='WORK_DEFINITION')=>{
 if(!ok)throw Object.assign(Error(code),{code})
}
export const plain=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
export const name=x=>typeof x==='string'&&/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(x)&&!Object.hasOwn(Object.prototype,x)
export const list=xs=>Array.isArray(xs)&&[...xs].every(name)&&new Set(xs).size===xs.length

export function registerParameters(definitions){
 check(plain(definitions))
 const specs=new Map()
 for(const [key,spec] of Object.entries(definitions)){
  check(name(key)&&plain(spec)&&name(spec.owner)&&typeof spec.check==='function')
  check(Object.keys(spec).every(k=>['owner','check','readers','writers'].includes(k)))
  const {owner,check:validate,readers=[],writers=[]}=spec
  check(list(readers)&&list(writers))
  specs.set(key,{validate,read:new Set([owner,...readers]),write:new Set([owner,...writers])})
 }
 function requireAccess(owner,key,mode){
  const spec=specs.get(key)
  check((mode==='read'||mode==='write')&&spec?.[mode].has(owner),'WORK_ACCESS')
 }
 function checked(key,value){
  const copy=canonical(value,'WORK_VALUE')
  check(specs.get(key)?.validate(copy)===true,'WORK_VALUE')
  return copy
 }
 return Object.freeze({requireAccess,checked})
}

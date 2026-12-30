// Node rehearsal for an already authorized, immutable source snapshot.
// The product identifies a position inside a reviewed edition only. Reusing a
// person across editions requires a separate, host-verified stable mapping.
import {isDeepStrictEqual as equal} from 'node:util'
import {containsLockedName} from '../atlas/origins.mjs'

const D='T_CHAR_DOSSIER'
const address=['contextKey','book','version','uid','record']
const text=value=>typeof value==='string'&&value.trim().length>0
const positive=value=>Number.isSafeInteger(value)&&value>0
const check=ok=>{if(!ok)throw Error()}

export function genesisProfile({snapshot,selection,api,current,grant,resolve}){
 try{
  check(current()===true&&Object.getPrototypeOf(selection)===Object.prototype&&
   Object.keys(selection).length===address.length&&address.every(k=>Object.hasOwn(selection,k)))
  const target=structuredClone(selection)
  check(address.slice(0,-1).every(k=>text(target[k]))&&positive(target.record)&&
   target.contextKey===snapshot.contextKey&&grant('name')===true)
  const proof=()=>structuredClone(resolve(structuredClone(target)))
  const origin=proof()
  check(address.every(k=>origin[k]===target[k])&&text(origin.workId)&&text(origin.personId)&&
   positive(origin.revision)&&text(origin.editionDigest))
  const people=api.worldCast(snapshot,target)
  check(people.length===1)
  const person=people[0]
  check(person.record===target.record&&person.uid===target.uid&&text(person.name)&&
   person.name===person.values.name&&origin.editionDigest===api.digest(person))
  const fields={},specs=new Map(snapshot.state.schema[D].fields.map(f=>[f.key,f]))
  // castFields keeps the product's portability, review and decoder rules.
  // The cross-world directory is stricter than a local atlas import.
  for(const {key,value} of api.castFields(snapshot,person)){
   const spec=specs.get(key)
   if(key==='life_stage'||!spec||spec.ref||!api.portableCharacterField(spec)||grant(key)!==true)continue
   check(text(value)&&Object.hasOwn(person.values,key)&&person.values[key]===value&&
    !Object.hasOwn(Object.prototype,key)&&!Object.hasOwn(fields,key))
   if(!containsLockedName(person,value))fields[key]=value
  }
  check(fields.name===person.name&&equal(origin,proof())&&equal(target,selection)&&
   Object.keys(fields).every(key=>grant(key)===true)&&current()===true)
  return {namespace:'genesis',sourceId:api.digest([origin.workId,origin.personId]),
   version:origin.revision,fields}
 }catch{
  throw Object.assign(Error('GENESIS_SOURCE_UNAVAILABLE'),{code:'GENESIS_SOURCE_UNAVAILABLE'})
 }
}

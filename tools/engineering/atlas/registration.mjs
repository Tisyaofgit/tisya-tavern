// Trusted author rehearsal. The UI edits a selected, typed object, never a
// table or an arbitrary field. Preview on a disposable Runtime, then send
// one fixed proposal through the host's pin/submit and receipt boundary.
import {isDeepStrictEqual as equal} from 'node:util'
import {readScope} from './sources.mjs'
import {worldNames} from './world-names.mjs'
import {evidence,known,absent} from './evidence.mjs'
import {provide} from '../base/base.mjs'

const L='M_LIST_VALUES'
const check=(ok,code='WORLD_NAME_INVALID')=>{
 if(!ok)throw Object.assign(Error(code),{code})
}
const text=x=>typeof x==='string'&&!!x.trim()
const exact=(obj,fields)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).every(k=>fields.includes(k))
const own=(obj,k)=>Object.hasOwn(obj,k)

// requests and coverage come only from the host. Omission from an approved
// read projection is not proof that a spelling is free to write.
export function planNames({state,api,scope,requests,current,coverage,grant},edits){
 check(scope.audience==='author'&&current()===true&&coverage()===true,'WORLD_NAME_DENIED')
 check(Array.isArray(edits)&&edits.length>0&&edits.length<=64)
 const meta=api.matrixRecordIndex(state),normalize=api.normalizeIdentityName
 const {record,read,owned}=evidence({state,api,scope:readScope(state,scope),meta})
 const options={api,scope,requests,current}
 const before=worldNames({...options,state,metadata:meta})
 const changes=[],touched=new Set(),review=[]
 for(const edit of edits){
  check(exact(edit,['target','rename','add','replace']))
  const {target,add=[],replace=[]}=edit
  check(Array.isArray(add)&&Array.isArray(replace)&&add.every(text))
  const ref=before.bind(target)?.reference()
  check(ref&&grant(ref)===true,'WORLD_NAME_DENIED')
  const {tableId:table,recordId:id}=ref
  const coord=JSON.stringify([table,id])
  check(!touched.has(coord),'WORLD_NAME_DUPLICATE_EDIT')
  touched.add(coord)
  const instance=target.kind==='instance',title=instance?'instance_name':'name'
  const field=instance?'instance_aliases':'aliases'
  const row=record(table,id),patch={},label=read(table,id,title)
  check(row&&text(label))
  if(own(edit,'rename')){
   check(text(edit.rename)&&!instance&&row.states[title]==='known')
   if(edit.rename!==label)patch[title]=edit.rename
  }
  const proposed=patch[title]??label
  const seen=new Set([normalize(proposed)])
  if(target.kind==='organization'){
   const full=read(table,id,'full_name')
   if(text(full))seen.add(normalize(full))
  }
  const aliases=[],added=[],changed=[]
  if(add.length||replace.length){
   check(state.schema[table].fields.some(f=>f.key===field&&f.ref===L))
   const refs=absent(row,field)?[]:read(table,id,field)
   check(Array.isArray(refs)&&new Set(refs).size===refs.length)
   const original=new Map()
   let sequence=0
   for(const key of refs){
    const child=record(L,key),value=read(L,key,'text_value')
    check(child&&owned(child,table,id,field)&&known(child,'item_type')==='text'&&
     known(child,'value_state')==='known'&&text(value)&&!original.has(normalize(value)),'WORLD_NAME_LIST')
    original.set(normalize(value),{key,value})
    const n=known(child,'sequence')
    if(n!==undefined){check(Number.isSafeInteger(n));sequence=Math.max(sequence,n)}
   }
   for(const change of replace){
    check(exact(change,['from','to'])&&text(change.from)&&text(change.to))
    const prior=original.get(normalize(change.from))
    check(prior&&prior.value===change.from&&!own(prior,'next'))
    prior.next=change.to
   }
   for(const {key,value,next=value} of original.values()){
    check(!seen.has(normalize(next)),'WORLD_NAME_DUPLICATE')
    seen.add(normalize(next))
    aliases.push(key)
    if(next!==value){
     changed.push({from:value,to:next})
     changes.push({tableId:L,recordId:key,values:{text_value:next}})
    }
   }
   for(const value of add){
    const word=normalize(value)
    if(seen.has(word))continue
    seen.add(word)
    // A changed translation may release its old spelling. Its original
    // alias row still exists, so do not derive row identity from the word.
    check(Number.isSafeInteger(sequence+1),'WORLD_NAME_LIST')
    const key='alias-'+api.digest([table,id,field,aliases.length,sequence+1])
    check(!own(state.tables[L]??{},key),'WORLD_NAME_LIST')
    aliases.push(key)
    added.push(value)
    changes.push({tableId:L,recordId:key,values:{owner_table:table,owner_row_uuid:id,owner_field:field,
     item_type:'text',value_state:'known',sequence:++sequence,text_value:value}})
   }
   if(added.length)patch[field]=aliases
  }
  if(Object.keys(patch).length)changes.push({...ref,values:patch})
  review.push({kind:target.kind,from:label,to:proposed,added,changed})
 }
 check(changes.length<=2000)
 if(!changes.length)return {review:{items:review,effects:[],rows:0},changes}
 const copy=new api.Runtime(state)
 api.applyMatrixChanges(copy,changes)
 api.assertObjectUniqueness(state,copy.data,changes)
 const after=worldNames({...options,state:copy.data})
 const effects=[]
 for(const {kind,from,to,added,changed} of review){
  const terms=new Set([from,to,...added,...changed.flatMap(x=>[x.from,x.to])])
  for(const name of terms){
   const old=before.resolve({kind,name}),next=after.resolve({kind,name})
   if(!equal(old,next)||next.status==='ambiguous')effects.push({kind,name,before:old.status,after:next.status,
    redirected:old.status==='matched'&&next.status==='matched'&&old.id!==next.id})
  }
 }
 check(current()===true&&coverage()===true&&before.report()?.errors===0&&after.report()?.errors===0,'WORLD_NAME_DENIED')
 return {review:{items:review,effects,rows:changes.length},changes}
}

export async function previewNames({pin,api,scope,principal,access,current},input){
 const edits=structuredClone(input)
 const plan=stage=>planNames({...access(stage.snapshot),state:stage.snapshot.state,api,
  scope:{...scope,audience:'author'},current},edits)
 // Retain only the proof and typed changes while the user reviews the plan.
 const prepare=async()=>{
  const stage=await pin()
  return {...plan(stage),token:stage.token,revision:stage.snapshot.revision}
 }
 const {review,changes,token,revision}=await prepare()
 if(!changes.length)return {review}
 const source={kind:'world-names',proof:api.digest([principal,token,revision,changes])}
 const intentRef='world-names:'+source.proof
 const unit=provide({owner:'WORLD',id:'world.names.apply',kind:'command',scope:'story',version:1,
  inputs:['intentRef'],returns:['receipt'],reads:['object-names'],writes:['object-names'],
  receipt:'names-applied',permissions:['edit-world-names'],checks:['checked-preview'],onDisable:'release'},
 async({guard,input})=>{
  guard()
  check(input.intentRef===intentRef,'WORLD_NAME_DENIED')
  const latest=await pin()
  guard()
  const prior=latest.snapshot.state.runtime.receipts?.[intentRef]
  if(prior){
   check(equal(prior.result?.source,source),'OPERATION_CONFLICT')
  }else{
   check(!latest.detached(intentRef),'OPERATION_DETACHED')
   check(latest.token===token&&latest.snapshot.revision===revision,'ATLAS_PREVIEW_STALE')
   check(equal(plan(latest),{review,changes}),'ATLAS_PREVIEW_STALE')
  }
  guard()
  return {receipt:await latest.submit(intentRef,structuredClone(changes),source)}
 })
 return {review:structuredClone(review),unit,intentRef}
}

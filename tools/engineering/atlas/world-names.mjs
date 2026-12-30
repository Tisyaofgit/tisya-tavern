// One host-owned, authorized world snapshot. Resolve exact registered terms
// inside typed namespaces. No guessed names, global alias redirects or writes.
import {compileTerms} from '../base/terms.mjs'
import {provide} from '../base/base.mjs'
import {matrixSources,readScope,tableForKind} from './sources.mjs'
import {locations} from './locations.mjs'
import {knownNames} from './known-names.mjs'

const text=v=>typeof v==='string'&&!!v.trim()
const shape=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>keys.includes(k))
const miss=()=>({status:'unavailable'})
const key=(kind,id)=>JSON.stringify([kind,id])
const words=row=>[row.label,...row.aliases]

// Trusted adapter. The caller invalidates the workspace on changes to
// the snapshot, approved requests, observer, task, scene, or access policy.
export function worldNames({state,scope,api,requests,current,observations=[],tick,holdings=[],metadata}){
 let closed=false,checks=0,errors=0
 const live=()=>{
  if(!closed)try{closed=current()!==true}catch{closed=true}
  return !closed
 }
 const rows=new Map(),groups=new Map(),indexes=new Map()
 const normalize=api.normalizeIdentityName
 function include(group,row){
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(row)
 }
 try{
  if(!live())throw Error()
  const meta=metadata??api.matrixRecordIndex(state)
  const characterScope=scope.audience==='character'?api.indexedKnowledgeScope(state,readScope(state,scope)??scope):null
  const sources=matrixSources({state,scope,api,requests,current:live,meta,characterScope,onError:()=>{throw Error()}})
  const selected=characterScope?knownNames({state,scope:characterScope,api,meta,sources,observations,tick}):sources
  locations({state,api,scope:readScope(state,scope),meta,rows:selected,tick,holdings})
  for(const row of selected){
   const id=key(row.kind,row.id)
   if(rows.has(id))throw Error()
   rows.set(id,row)
   include(row.kind,row)
   if(row.kind==='instance'&&row.template)include(key(row.template.kind,row.template.id),row)
  }
  for(const [group,entries] of groups){
   indexes.set(group,compileTerms({entries,normalize,current:live,mode:'object'}))
  }
 }catch{checks++;errors++;indexes.clear();rows.clear()}
 groups.clear()

 function match(group,name,within=null){
  if(!live()||!text(name))return miss()
  return indexes.get(group)?.resolve(name,within)??miss()
 }
 function locate(q,options=false){
  if(!shape(q,['kind','name','within','template','headquarters','storedAt'])||
     !text(q.name)||!tableForKind(q.kind))return miss()
  const qualifiers={}
  for(const [field,kinds] of [['within',['place','instance']],['headquarters',['organization']],['storedAt',['instance']]]){
   if(!Object.hasOwn(q,field))continue
   const path=q[field]
   if(!kinds.includes(q.kind)||!Array.isArray(path)||path.length<1||path.length>32)return miss()
   let parent=null
   for(const name of path){
    const hit=match('place',name,parent)
    if(hit.status!=='matched')return hit
    parent=hit.id
   }
   qualifiers[field]=parent
  }
  let group=q.kind
  if(Object.hasOwn(q,'template')){
   const t=q.template
   if(q.kind!=='instance'||!shape(t,['kind','name'])||!['asset','facility'].includes(t.kind))return miss()
   const hit=match(t.kind,t.name)
   if(hit.status!=='matched')return hit
   group=key(t.kind,hit.id)
  }
  if(!options&&!qualifiers.headquarters&&!qualifiers.storedAt)return match(group,q.name,qualifiers.within)
  const ids=indexes.get(group)?.candidates(q.name,qualifiers.within)??[]
  const filtered=ids.filter(id=>{
   const row=rows.get(key(q.kind,id))
   return (!qualifiers.headquarters||row.headquarters===qualifiers.headquarters)&&
    (!qualifiers.storedAt||row.storedAt===qualifiers.storedAt)
  })
  if(options)return filtered
  if(filtered.length===1)return {status:'matched',id:filtered[0]}
  return filtered.length?{status:'ambiguous'}:miss()
 }
 function resolve(request){
  checks++
  try{
   const hit=locate(request)
   if(live())return hit
  }catch{errors++}
  return miss()
 }

 // De-duplicate only after applying every qualifier. Returned positions
 // preserve the caller's order. No candidate IDs or hidden counts leave here.
 function read(queries){
  if(!live()||!Array.isArray(queries)||!queries.length||queries.length>64)return miss()
  const items=[],positions=[],seen=new Map()
  for(const q of queries){
   const hit=resolve(q)
   if(hit.status!=='matched')return hit
   const ref=key(q.kind,hit.id),row=rows.get(ref)
   if(!row)return miss()
   if(!seen.has(ref)){
    seen.set(ref,items.length)
    items.push({kind:q.kind,label:row.label})
   }
   positions.push(seen.get(ref))
  }
  return live()?{status:'matched',items,positions}:miss()
 }

 // Bound choices and conditions belong to the trusted consumer. It gets
 // the stable reference once and cannot substitute a different display text.
 function bind(request){
  const hit=resolve(request)
  if(hit.status!=='matched')return null
  return binding(request.kind,hit.id)
 }
 function binding(kind,id){
  const ref=key(kind,id),row=rows.get(ref)
  return Object.freeze({
   reference:()=>live()?{tableId:tableForKind(kind),recordId:id}:null,
   compare(other,conditionMatches){
    if(!live()||!rows.has(key(other?.kind,other?.id)))return 'unknown'
    const value=key(other.kind,other.id)
    const matched=conditionMatches({op:'eq',field:'object',value:ref},{row:{values:{object:value}}})
    return live()?(matched?'matched':'unmatched'):'unknown'
   },
   // A possible recall cue is not a resolved reference or a write grant.
   cue(prose,phraseMatch){
    return live()&&text(prose)&&words(row).some(word=>match(kind,word).id===id&&phraseMatch(prose,word))&&live()
   }
  })
 }
 // A trusted selector gets a one-shot choice with visible qualifiers.
 // Matching labels alone cannot choose between indistinguishable rows.
 function selector(q){
  checks++
  try{
   const candidates=locate(q,true)
   if(!live()||!Array.isArray(candidates)||!candidates.length)return null
   const kind=q.kind
   const items=candidates.map(id=>{
    const row=rows.get(key(kind,id))
    const item={label:row.label}
    for(const field of ['within','storedAt','headquarters'])if(row[field])item[field]=rows.get(key('place',row[field])).label
    if(row.template)item.template=rows.get(key(row.template.kind,row.template.id)).label
    return Object.freeze(item)
   })
   const labels=items.map(item=>normalize(JSON.stringify(item)))
   let used=false
   Object.freeze(items)
   return Object.freeze({get items(){return live()&&!used?items:[]},choose(index){
    if(used||!live()||!Number.isInteger(index)||index<0||index>=items.length||
       labels.indexOf(labels[index])!==labels.lastIndexOf(labels[index]))return null
    used=true
    return binding(kind,candidates[index])
   }})
  }catch{errors++;return null}
 }
 const unit=provide({id:'world.names.read',owner:'WORLD',scope:'story',version:1,kind:'query',
  permissions:['world-names'],inputs:['queries'],returns:['result'],reads:['object-names'],writes:[],
  checks:['qualified-name'],onDisable:'release',receipt:'none'},
  ({input,guard})=>{guard();return {result:read(input.queries)}})
 return Object.freeze({unit,resolve,read,bind,selector,report:()=>live()?{checks,errors}:null})
}

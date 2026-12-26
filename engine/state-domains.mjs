// S01 reads the current owners of facts. No shadow state, transition or
// settlement lives here. Each binding concerns one object in one occurrence.
import {validateCondition,validKey} from './condition-engine.mjs'
import {knowledgeConditionValue} from './knowledge-retrieval.mjs'
import {archiveFieldReader,objectArchiveIdentity,OBJECT_ARCHIVE_TABLES} from './object-archive.mjs'
import {matrixRecordVisible} from './prompt-boundary.mjs'

const world=['world_ref','session_ref','branch_ref']
const scopeKeys=[...world,'scenario','instance','archive']
const sourceKeys=[...scopeKeys,'now','revision','epoch']
const viewerKeys=[...sourceKeys,'actor','purpose']
const own=(o,k)=>o!=null&&Object.hasOwn(o,k)
const same=(a,b,keys)=>keys.every(k=>own(a,k)&&own(b,k)&&a[k]===b[k])
const text=s=>typeof s==='string'&&s.length>0&&s.length<=256&&s.trim()===s
const integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const shape=(obj,keys)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&Object.keys(obj).every(k=>keys.includes(k))
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid state domain'),{code:'STATE_DOMAIN_RULE'})}
const matches=(gate,ctx)=>knowledgeConditionValue(gate,ctx)===true
const pick=(o,keys)=>Object.freeze(Object.fromEntries(keys.map(k=>[k,o[k]])))

// Disjoint bands are declared on the original unit, including decimals and
// zero. Gaps stay unknown. No default node and no implicit age conversion.
export function compileArchiveSelector(row){
 const b=row.binding
 check(row.owner==='archive'&&shape(b,['table','record','field','axis','unit','cases'])&&validKey(b.field))
 check(own(b,'table')===own(b,'record')&&(!own(b,'table')||text(b.table)&&text(b.record)))
 check(!own(b,'axis')||text(b.axis))
 check(!own(b,'unit')||text(b.unit))
 check(Array.isArray(b.cases)&&b.cases.length===row.values.length)
 const remaining=new Set(row.values),life=b.field==='life_stage'
 const labels=new Map(),bands=[]
 for(const c of b.cases){
  check(shape(c,life?['value','is']:['value','min','above','below','max'])&&remaining.delete(c.value))
  if(life){
   check(text(c.is)&&!labels.has(c.is)&&!['?','!','—','∅'].includes(c.is))
   labels.set(c.is,c.value)
  }else{
   check(!(own(c,'min')&&own(c,'above'))&&!(own(c,'max')&&own(c,'below')))
   for(const k of Object.keys(c))if(k!=='value')check(Number.isFinite(c[k]))
   const lo=c.min??c.above??-Infinity,hi=c.max??c.below??Infinity
   check(lo<hi||lo===hi&&own(c,'min')&&own(c,'max'))
   bands.push({lo,hi,start:own(c,'min'),end:own(c,'max'),value:c.value})
  }
 }
 bands.sort((a,b)=>a.lo-b.lo||a.hi-b.hi)
 for(let i=1;i<bands.length;i++){
  const a=bands[i-1],b=bands[i]
  check(a.hi<b.lo||a.hi===b.lo&&!(a.end&&b.start))
 }
 return n=>life?labels.get(n):bands.find(c=>(n>c.lo||c.start&&n===c.lo)&&(n<c.hi||c.end&&n===c.hi))?.value
}
function compileBinding(row){
 const select=compileArchiveSelector(row),b=row.binding
 const pin=JSON.stringify([b.table,b.record,b.field,b.axis,b.unit])
 return (read,revision)=>{
  const n=read(b)
  if(n==null)return null
  const value=select(n)
  return value?{values:new Set([value]),version:pin+'@'+revision}:null
 }
}
function profiles(row,registry){
 const map=new Map()
 if(!own(row,'profiles'))return map
 check(Array.isArray(row.profiles)&&row.profiles.length<=row.values.length)
 for(const p of row.profiles){
  check(shape(p,['value','marker','detail','close','offer'])&&row.values.includes(p.value)&&!map.has(p.value))
  for(const k of ['marker','detail','offer'])if(own(p,k))check(typeof p[k]==='string'&&p[k].trim().length>0&&p[k].length<=8000)
  check(own(p,'marker')&&own(p,'detail')===own(p,'close')&&(!own(p,'offer')||own(row,'adopt')))
  if(p.close)validateCondition(p.close,registry)
  else check(!own(p,'close'))
  map.set(p.value,p)
 }
 return map
}

// S06 projects only the currently readable fragments of a domain. A group
// receipt is read from the owning transaction, never from a model flag.
// Windows use story time, inclusive at the opening and exclusive at the end.
function compileContents(row,registry){
 if(!own(row,'contents'))return null
 check(Array.isArray(row.contents)&&row.contents.length<=4096)
 const keys=new Set(),entries=[]
 for(const part of row.contents){
  check(shape(part,['key','kind','values','from','until','level','when','text']))
  check(validKey(part.key)&&!keys.has(part.key)&&['text','action','receipt'].includes(part.kind))
  check(integer(part.level,99)&&typeof part.text==='string'&&part.text.trim()&&part.text.length<=8000)
  check(!own(part,'from')||integer(part.from))
  check(!own(part,'until')||integer(part.until)&&part.until>(part.from??0))
  check(part.kind!=='action'||own(row,'adopt'))
  if(own(part,'values'))check(Array.isArray(part.values)&&part.values.length>0&&
   new Set(part.values).size===part.values.length&&part.values.every(x=>row.values.includes(x)))
  validateCondition(part.when,registry)
  entries.push({...part,values:part.values&&new Set(part.values)})
  keys.add(part.key)
 }
 return (grant,value,adopted,now,outcome)=>{
  const out=[]
  for(const part of entries){
   if(part.values&&!part.values.has(value)||grant.clearance<part.level||
      now<(part.from??0)||now>=part.until)continue
   if(part.kind==='action'&&(!adopted||outcome!=='open')||
      part.kind==='receipt'&&outcome!=='replay')continue
   if(matches(part.when,grant))out.push({key:part.key,kind:part.kind,text:part.text})
  }
  return out
 }
}

function compile(domains,exclusions,registry){
 check(Array.isArray(domains)&&domains.length<=4096&&Array.isArray(exclusions)&&exclusions.length<=16384)
 const byKey=new Map()
 for(const row of structuredClone(domains)){
  check(shape(row,['key','owner','values','level','visible','adopt','binding','profiles','contents'])&&validKey(row.key)&&!byKey.has(row.key))
  check(validKey(row.owner)&&integer(row.level,99)&&Array.isArray(row.values)&&row.values.length>1&&row.values.length<=256)
  check(row.values.every(validKey)&&new Set(row.values).size===row.values.length)
  validateCondition(row.visible,registry)
  if(own(row,'adopt'))validateCondition(row.adopt,registry)
  const resolve=own(row,'binding')?compileBinding(row):null
  byKey.set(row.key,{...row,resolve,profiles:profiles(row,registry),contents:compileContents(row,registry),values:new Set(row.values),edges:[]})
 }
 // Sparse forbidden pairs, never the Cartesian product of all states.
 for(const pair of structuredClone(exclusions)){
  check(Array.isArray(pair)&&pair.length===2&&pair.every(x=>Array.isArray(x)&&x.length===2&&byKey.get(x[0])?.values.has(x[1])))
  const [[a,x],[b,y]]=pair
  check(a!==b)
  byKey.get(a).edges.push({value:x,other:b,blocked:y})
  byKey.get(b).edges.push({value:y,other:a,blocked:x})
 }
 return byKey
}

export function liveArchiveFrame(f,scope,object){
 if(!same(f,scope,scopeKeys)||!same(f,f.state?.runtime?.scope,world)||!integer(f.now)||!integer(f.revision)||
    f.revision!==f.state.runtime.revision||!text(f.actor)||!text(f.purpose)||!text(f.epoch))return false
 const {state}=f,{table,record}=object
 const row=state.tables?.[table]?.[record]
 return !!row&&!['L2','L3'].includes(row.values?.lock_level)&&objectArchiveIdentity(state,table,record).archive_id===f.archive&&
  matrixRecordVisible(state,table,record,{...scope,subject_ref:f.actor,audience:'character'},f.recordIndex)
}

// null means the owner could not attest to the snapshot. An empty, valid
// snapshot means no current claim. Neither is an explicit negative value.
function active(row,snapshot,source){
 if(!same(snapshot,source,sourceKeys)||snapshot.key!==row.key||snapshot.owner!==row.owner||
    !text(snapshot.version)||!Array.isArray(snapshot.claims)||snapshot.claims.length>4096)return null
 const values=new Set()
 for(const c of snapshot.claims){
  if(!shape(c,['proof','value','from','until','revoked'])||!text(c.proof)||!row.values.has(c.value)||
     !integer(c.from)||typeof c.revoked!=='boolean'||own(c,'until')&&(!integer(c.until)||c.until<=c.from))return null
  if(!c.revoked&&c.from<=source.now&&(!own(c,'until')||source.now<c.until))values.add(c.value)
 }
 return {values,version:snapshot.version}
}

// Trusted adapters supply Matrix state, owner-bound snapshots and grants.
// epoch changes when an external owner or grant changes outside Matrix.
// No caller input may assert the current actor, instance, frame or authority.
export function bindStateDomains({scope,object,domains,exclusions=[],registry={},frame,readOwner,access,readOutcome}){
 check(shape(scope,scopeKeys)&&scopeKeys.every(k=>text(scope[k])))
 check(shape(object,['table','record'])&&OBJECT_ARCHIVE_TABLES.includes(object.table)&&text(object.record))
 check([frame,access].every(f=>typeof f==='function'))
 const area={...scope},target={...object},rules=compile(domains,exclusions,registry)
 check(typeof readOwner==='function'||[...rules.values()].every(row=>row.resolve))
 function evaluate(key){
  if(key!==undefined&&!rules.has(key))return []
  try{
   const start=frame()
   if(!liveArchiveFrame(start,area,target))return []
   const viewer=pick(start,viewerKeys),source=pick(viewer,sourceKeys),state=start.state
   const cache=new Map(),out=[]
   let read
   function current(k){
    if(!cache.has(k)){
     const r=rules.get(k)
     try{
      if(r.resolve)read??=archiveFieldReader(state,target,{...area,subject_ref:viewer.actor,audience:'character'},start.recordIndex)
      cache.set(k,r.resolve?r.resolve(read,source.revision):active(r,readOwner(r.owner,k,source),source))
     }catch{cache.set(k,null)}
    }
    return cache.get(k)
   }
   for(const r of key===undefined?rules.values():[rules.get(key)]){
    const item=current(r.key)
    if(item?.values.size!==1)continue
    const [value]=item.values
    // Resolve contradictions on the complete source, never on the subset
    // disclosed to this reader. Do not infer a winner by filtering claims.
    if(r.edges.some(edge=>{
     if(edge.value!==value)return false
     const peer=current(edge.other)
     return !peer||peer.values.has(edge.blocked)
    }))continue
    try{
     const g=access(r.key,value,item.version,viewer)
     if(!same(g,viewer,viewerKeys)||g.key!==r.key||g.version!==item.version||g.value!==value||
       g.revoked!==false||g.allowed!==true||!integer(g.clearance,99)||g.clearance<r.level||!matches(r.visible,g))continue
     const adopted=!!r.adopt&&g.adopt===true&&matches(r.adopt,g)
     const result={key:r.key,value,adopted},p=r.profiles.get(value)
     if(p){
      result.profile={marker:p.marker}
      if(p.close&&matches(p.close,g))result.profile.detail=p.detail
      if(adopted&&p.offer)result.profile.offer=p.offer
     }
     if(r.contents)result.contents=r.contents(g,value,adopted,viewer.now,readOutcome?.(r.key,viewer))
     out.push(result)
    }catch{ /* No grant for this reader. */ }
   }
   const end=frame()
   return end.state===state&&same(viewer,end,viewerKeys)&&liveArchiveFrame(end,area,target)?out:[]
  }catch{return []}
 }
 return Object.freeze({list:()=>evaluate(),get:key=>validKey(key)?evaluate(key)[0]??null:null})
}

export const stateDomainsDataReader=(view,reader)=>async()=>{
 const base=await reader?.()
 try{
  const rows=view.list(),profiles=rows.filter(x=>x.profile).length,fragments=rows.reduce((n,x)=>n+(x.contents?.length??0),0)
  return {...base,stateDomains:{stage:rows.length?'available':'empty',code:'STATE_DOMAINS_SUMMARY',
   visible:rows.length,...(profiles?{profiles}:{}),...(fragments?{fragments}:{}),adopted:rows.filter(x=>x.adopted).length}}
 }catch{return {...base,stateDomains:{stage:'error',code:'STATE_DOMAINS_DIAGNOSTIC'}}}
}

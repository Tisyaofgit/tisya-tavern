// World evidence is separate from a character's beliefs. Only a trusted
// capture adapter supplies documents. No command promotes an inference.
import {clone,digest,fail,stableId} from './common.mjs'
const entries='X_KNOWLEDGE_ENTRIES',changes='X_KNOWLEDGE_CHANGES',sources='X_KNOWLEDGE_SOURCES'
const check=(v,code='KNOWLEDGE_FIELDS')=>{if(!v)fail(code,'来源、引用或判断条件不成立')}
const text=(s,n=200)=>typeof s==='string'&&s.length>0&&s.length<=n&&s.trim()===s
const shape=(v,fields)=>check(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).every(k=>fields.includes(k)))
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const read=(e,t,k)=>Object.hasOwn(e.rows(t),k)?e.record(t,k).values.entry:null
const add=(e,t,k,entry)=>e.newRecord(t,{entry},k)
const material=k=>['original','publish','copy','correction'].includes(k)
const ready=x=>x.state==='current'
const mutation=['index','challenge','settle','register','infer','extract','withdraw','original','publish','copy','correction']
const unique=xs=>Array.isArray(xs)&&xs.length>0&&xs.every(x=>text(x))&&new Set(xs).size===xs.length

export function bindKnowledge(e,{id,authorize,capture}){
 const s=scope(e)
 check(!e.inTransaction&&text(id)&&s.every(x=>text(x))&&typeof authorize==='function'&&typeof capture==='function','KNOWLEDGE_BIND')
 const book=stableId([entries,id,s]),now=()=>e.clock().ordinal()
 const current=()=>check(scope(e).every((v,i)=>s[i]===v),'KNOWLEDGE_SCOPE')
 const ref=key=>{current();check(text(key));return stableId([entries,book,key])}
 const permit=(actor,action,r,proof,details)=>{
  check(text(actor)&&authorize({actor,action,ref:r,proof,book,details})===true,'KNOWLEDGE_DENIED')
 }
 const get=(actor,r)=>{
  current();check(text(r),'KNOWLEDGE_REF');permit(actor,'read',r)
  const x=read(e,entries,r)
  check(x?.book===book&&x.ref===r&&digest(x.body)===x.seal,'KNOWLEDGE_REF')
  return x
 }
 const change=r=>read(e,changes,r)
 const aliasId=name=>{
  check(text(name,120),'KNOWLEDGE_ALIAS')
  return stableId([book,'alias',name.normalize('NFKC').trim().toLowerCase()])
 }
 // A disputed statement never falls back to its previous interpretation.
 // A subsequent challenge supersedes any earlier disposition.
 function suspended(x){
  if(x.kind!=='correction')return false
  const m=change(x.target)
  return !!m?.withdrawal||!m?.corrections?.includes(x.ref)||
   !!m.journal?.length&&m.journal.at(-1).choice!==x.ref
 }
 function mark(r,delta){
  const row=change(r)
  if(row)e.set([changes,r,'entry',[]],{...row,...delta})
  else add(e,changes,r,delta)
 }
 // Load only requested entries and the upstream closure. Corrections can
 // cite independent originals only, so the rebuttal edge cannot form a cycle.
 function resolve(actor,refs){
  current();check(Array.isArray(refs))
  const memo=new Map(),pending=new Set(),stack=refs.map(r=>[r,false])
  while(stack.length){
   const [r,finish]=stack.pop()
   if(memo.has(r))continue
   const x=get(actor,r),m=change(r),deps=[...x.from,...(m?.corrections??[])]
   if(x.kind==='correction')permit(actor,'read',x.target)
   if(!finish){
    check(!pending.has(r),'KNOWLEDGE_CYCLE');pending.add(r)
    stack.push([r,true])
    for(const d of deps)if(!memo.has(d))stack.push([d,false])
    continue
   }
   pending.delete(r)
   const inputs=x.from.map(d=>memo.get(d))
   const roots=['original','publish'].includes(x.kind)?new Set([x.origin]):new Set(inputs.flatMap(v=>[...v.roots]))
   const basis=new Set(inputs.flatMap(v=>[...v.basis]))
   if(x.origin)basis.add(x.origin)
   const fixes=(m?.corrections??[]).map(d=>memo.get(d))
   let state='current'
   if(m?.withdrawal)state='withdrawn'
   else if(x.until!==null&&now()>=x.until)state='expired'
   else if(fixes.length||m?.journal?.length)state=fixes.some(ready)?'corrected':'review'
   else if(suspended(x))state='review'
   else if(inputs.some(v=>!ready(v)))state='review'
   memo.set(r,{row:x,roots,basis,state,m})
  }
  return memo
 }
 function inspect(actor,refs){
  const rows=resolve(actor,refs)
  return refs.map(r=>{
   const {row:x,state,roots,m}=rows.get(r)
   return clone({ref:r,title:x.title,kind:x.kind,body:x.body,at:x.at,until:x.until,from:x.from,
    target:x.target??null,span:x.span??null,qualifier:x.qualifier??null,alternative:x.alternative??null,
    state,independentSources:roots.size,corrections:m?.corrections??[],withdrawal:m?.withdrawal??null})
  })
 }
 function project(actor,refs){
  check(Array.isArray(refs))
  const out={documents:[],excerpts:[],hypotheses:[],omitted:0}
  for(const x of inspect(actor,[...new Set(refs)])){
   if(!ready(x)){out.omitted++;continue}
   if(x.kind==='infer')out.hypotheses.push(x)
   else if(x.kind==='extract')out.excerpts.push(x)
   else out.documents.push(x)
  }
  return out
 }
 // A topic points to the adjudicated statement. A version-specific
 // alias never follows a replacement. Index records carry no material.
 function lookup(actor,name){
  try{
   current()
   const slot=aliasId(name)
   permit(actor,'lookup',slot)
   const idx=read(e,sources,slot)
   if(idx?.book!==book||idx.type!=='alias')return null
   const rows=resolve(actor,[idx.ref]),root=rows.get(idx.ref)
   const picks=idx.topic&&root.state==='corrected'?
    root.m.corrections.map(r=>rows.get(r)).filter(ready):[root].filter(ready)
   if(picks.length!==1)return null
   const row=picks[0].row
   permit(actor,'project',row.ref)
   return {ref:row.ref,kind:row.kind,body:row.body,at:row.at}
  }catch{return null}
 }
 function journal(actor,r){
  current();permit(actor,'audit',r);get(actor,r)
  const items=change(r)?.journal??[]
  for(const item of items)if(item.choice)get(actor,item.choice)
  return clone(items)
 }
 function write(actor,v){
  const k=v.action,r=ref(v.key)
  check(mutation.includes(k)&&text(v.proof,2000),'KNOWLEDGE_ACTION')
  permit(actor,k,r,v.proof,['settle','index','challenge'].includes(k)?clone(v):undefined)
  if(k==='register'){
   shape(v,['key','action','proof'])
   for(const t of [entries,changes,sources]){
    if(!e.data.schema[t])e.registerTable(t,[{key:'entry',type:'JSON',read_only:true}])
    check(e.spec(t,'entry').type==='JSON'&&e.spec(t,'entry').read_only===true,'KNOWLEDGE_TABLE')
   }
   check(!read(e,sources,book),'KNOWLEDGE_EXISTS')
   add(e,sources,book,{book,at:now(),by:actor})
   return {registered:true}
  }
  check(read(e,sources,book)?.book===book,'KNOWLEDGE_BIND')
  if(k==='index'){
   shape(v,['key','action','proof','aliases','topic'])
   const x=resolve(actor,[r]).get(r)
   check(ready(x)&&typeof v.topic==='boolean'&&(!v.topic||x.row.kind==='infer'),'KNOWLEDGE_INDEX')
   check(unique(v.aliases)&&v.aliases.length<=64,'KNOWLEDGE_ALIAS')
   for(const name of v.aliases){
    const slot=aliasId(name)
    check(!read(e,sources,slot),'KNOWLEDGE_ALIAS')
    add(e,sources,slot,{book,type:'alias',ref:r,topic:v.topic})
   }
   return {indexed:v.aliases.length}
  }
  if(k==='challenge'||k==='settle'){
   const settling=k==='settle'
   shape(v,['key','action','proof','reason',...(settling?['choice']:[])])
   const target=get(actor,r),m=change(r),items=m?.journal??[]
   check(target.kind==='infer'&&!m?.withdrawal&&text(v.reason,2000),'KNOWLEDGE_REVIEW')
   const choice=settling?v.choice:null
   if(settling){
    check(items.length&&items.at(-1).choice===null&&text(choice)&&m.corrections?.includes(choice),'KNOWLEDGE_CHOICE')
    const candidate=get(actor,choice)
    check(candidate.kind==='correction'&&candidate.target===r&&!change(choice)?.withdrawal&&
     (candidate.until===null||candidate.until>now()),'KNOWLEDGE_CHOICE')
    const source=resolve(actor,candidate.from).get(candidate.from[0])
    check(candidate.from.length===1&&source.row.kind==='original'&&ready(source),'KNOWLEDGE_STALE_BASIS')
   }else check(!items.length||items.at(-1).choice!==null,'KNOWLEDGE_PENDING')
   mark(r,{journal:[...items,{action:k,actor,at:now(),proof:v.proof,reason:v.reason,choice}]})
   return {sequence:items.length+1}
  }
  if(k==='withdraw'){
   shape(v,['key','action','proof','reason']);get(actor,r)
   check(text(v.reason,2000)&&!change(r)?.withdrawal,'KNOWLEDGE_WITHDRAWN')
   mark(r,{withdrawal:{actor,at:now(),reason:v.reason,proof:v.proof}})
   return {withdrawn:r}
  }
  check(!read(e,entries,r),'KNOWLEDGE_EXISTS')
  const basic=['action','key','proof']
  const x={book,ref:r,kind:k,from:[],at:now(),until:null,actor,proof:v.proof}
  if(material(k)){
   shape(v,[...basic,...(['copy','publish'].includes(k)?['parent']:k==='correction'?['parent','target']:[])])
   const doc=capture({actor,action:k,key:v.key,proof:v.proof,parent:v.parent,target:v.target,book})
   shape(doc,['origin','body','title','until'])
   check(text(doc.body,64000)&&text(doc.title)&&text(doc.origin),'KNOWLEDGE_CAPTURE')
   if(doc.until!==undefined)check(Number.isSafeInteger(doc.until)&&doc.until>now(),'KNOWLEDGE_TIME')
   Object.assign(x,doc)
   // Stable external identity prevents a second import being counted as a new witness.
   const originKey=stableId([sources,book,doc.origin])
   check(!read(e,sources,originKey),'KNOWLEDGE_DUPLICATE')
   if(k!=='original'){
    const source=resolve(actor,[v.parent]).get(v.parent)
    check(ready(source)&&(k==='publish'?source.row.kind==='infer':['original','publish','copy'].includes(source.row.kind)),'KNOWLEDGE_SOURCE')
    x.from=[v.parent]
    if(k==='correction'){
     const old=resolve(actor,[v.target]).get(v.target)
     check(old.row.kind==='infer'&&!old.m?.withdrawal&&source.row.kind==='original'&&
      !old.basis.has(source.row.origin),'KNOWLEDGE_INDEPENDENT')
     x.target=v.target
     const prior=old.m?.corrections??[],items=old.m?.journal??[]
     // A second active proposal is not a tie-break. Both versions are
     // quarantined until an authorized decision selects a live source.
     check(!prior.some(id=>get(actor,id).from.includes(v.parent)),'KNOWLEDGE_INDEPENDENT')
     const dispute=items.length?items.at(-1).choice!==null:prior.length>0&&old.state==='corrected'
     const next={corrections:[...prior,r]}
     if(dispute)next.journal=[...items,{action:'conflict',actor,at:now(),proof:v.proof,reason:null,choice:null}]
     mark(v.target,next)
    }
   }
   add(e,sources,originKey,{book,ref:r})
  }else if(k==='extract'){
   shape(v,[...basic,'parent','start','end','expected','title'])
   const p=resolve(actor,[v.parent]).get(v.parent)
   check(material(p.row.kind)&&ready(p),'KNOWLEDGE_SOURCE')
   const chars=Array.from(p.row.body)
   check(Number.isSafeInteger(v.start)&&Number.isSafeInteger(v.end)&&v.start>=0&&v.end>v.start&&v.end<=chars.length&&
    chars.slice(v.start,v.end).join('')===v.expected&&text(v.expected,64000)&&text(v.title),'KNOWLEDGE_QUOTE')
   Object.assign(x,{body:v.expected,title:v.title,span:[v.start,v.end],from:[v.parent]})
  }else{
   shape(v,[...basic,'from','title','body','qualifier','alternative'])
   check(unique(v.from)&&text(v.title)&&[v.body,v.qualifier,v.alternative].every(t=>text(t,16000)),'KNOWLEDGE_GUESS')
   const a=resolve(actor,v.from)
   check(v.from.every(d=>ready(a.get(d))),'KNOWLEDGE_STALE_BASIS')
   Object.assign(x,{from:v.from,body:v.body,title:v.title,qualifier:v.qualifier,alternative:v.alternative})
  }
  x.seal=digest(x.body)
  add(e,entries,r,x)
  return {ref:r,kind:k}
 }
 function execute(operation,revision,actor,command){
  current()
  check(!e.inTransaction&&text(operation)&&text(actor),'KNOWLEDGE_CONTEXT')
  const v=clone(command)
  return e.transaction(operation,{book,revision,actor,v},()=>{
   check(revision===e.data.runtime.revision,'KNOWLEDGE_STALE')
   return write(actor,v)
  })
 }
 return Object.freeze({ref,execute,inspect,project,lookup,journal})
}
export function knowledgeDiagnostics(data){
 try{
  const all=Object.values(data.tables[entries]??{}),marks=Object.values(data.tables[changes]??{})
  return {stage:all.length?'available':'empty',code:'KNOWLEDGE_SUMMARY',entries:all.length,
   inferences:all.filter(r=>r.values.entry.kind==='infer').length,copies:all.filter(r=>r.values.entry.kind==='copy').length,
   indexed:Object.values(data.tables[sources]??{}).filter(r=>r.values.entry.type==='alias').length,
   openChallenges:marks.filter(r=>r.values.entry.journal?.at(-1)?.choice===null&&!r.values.entry.withdrawal).length,
   decisions:marks.reduce((n,r)=>n+(r.values.entry.journal??[]).filter(j=>j.action==='settle').length,0),
   corrections:all.filter(r=>r.values.entry.kind==='correction').length,withdrawals:marks.filter(r=>r.values.entry.withdrawal).length}
 }catch{return {stage:'error',code:'KNOWLEDGE_DIAGNOSTIC'}}
}
export const knowledgeDataReader=(e,reader)=>async()=>({...await reader?.(),knowledge:knowledgeDiagnostics(e.data)})

// Compile one authorized vocabulary for one scope, subject, purpose and
// version. The owner supplies definitions, never a second writable value.
// Return stable references to trusted callers only. Never rewrite source text.
const check=(ok,code='TERM_DEFINITION')=>{
 if(!ok)throw Object.assign(Error(code),{code})
}
const text=v=>typeof v==='string'&&!!v.trim()
export function compileTerms({entries,normalize,current,mode='definition'}){
 check(['definition','object'].includes(mode)&&typeof normalize==='function'&&typeof current==='function')
 const index=new Map(),labels=new Map()
 let duplicates=0,ambiguous=0,queries=0,misses=0
 const live=()=>{try{return current()===true}catch{return false}}
 check(live(),'TERM_STALE')
 for(const {id,label,aliases=[],within=null} of entries){
  check(text(id)&&text(label)&&Array.isArray(aliases)&&!labels.has(id))
  check(within===null||mode==='object'&&text(within))
  labels.set(id,{label,within})
  const seen=new Set()
  for(const name of [label,...aliases]){
   check(text(name))
   const key=normalize(name)
   check(text(key))
   if(seen.has(key)){duplicates++;continue}
   seen.add(key)
   if(!index.has(key))index.set(key,[])
   const hits=index.get(key)
   check(!hits.length||mode==='object','TERM_COLLISION')
   if(hits.length===1)ambiguous++
   hits.push(id)
  }
 }
 check(live(),'TERM_STALE')
 // Trusted object selectors can request just the already approved
 // candidates. Never expose the backing arrays or a first-hit default.
 function matches(name,within){
  if(!live()||!text(name))return []
  const hits=index.get(normalize(name))??[]
  return live()?(within===null?hits:hits.filter(id=>labels.get(id).within===within)):[]
 }
 function resolve(name,within=null){
  queries++
  const ids=matches(name,within)
  if(live()&&ids.length===1)return {status:'matched',id:ids[0]}
  if(live()&&ids.length>1)return {status:'ambiguous'}
  misses++
  return {status:'unavailable'}
 }
 function candidates(name,within=null){
  return mode==='object'?[...matches(name,within)]:[]
 }
 function label(id){return live()?labels.get(id)?.label:undefined}
 // For registering tools, form fields and conditions. An ambiguous resolution
 // is never a fallback to the first, most recent or highest-priority writer.
 function requireId(name){
  const hit=resolve(name)
  check(hit.status==='matched',hit.status==='ambiguous'?'TERM_AMBIGUOUS':'TERM_UNAVAILABLE')
  return hit.id
 }
 const report=()=>live()?{entries:labels.size,terms:index.size,duplicates,ambiguous,queries,misses}:null
 return Object.freeze({resolve,label,requireId,report,candidates})
}

// Keep actual field values and type semantics at the original provider.
// Definitions with identical labels on different kinds are independent.
export function stateTerms({registry,kind,validateStateRegistry,normalize,current}){
 validateStateRegistry(registry)
 const revision=registry.revision
 return compileTerms({normalize,current:()=>registry.revision===revision&&current(),
  entries:registry.definitions.filter(d=>d.kind===kind).map(d=>({id:d.id,label:d.name,aliases:d.aliases}))})
}

export function gaugeTerms({fields,display={},normalize,current}){
 return compileTerms({normalize,current,entries:Object.entries(fields).map(([id,aliases])=>
  ({id,label:Object.hasOwn(display,id)?display[id]:aliases[0],aliases}))})
}
// A knowledge book owns versioned aliases, provenance, challenges and
// withdrawals. Ask it for a live reference, never cache the body here.
export function bookTerms({book,actor,current}){
 function resolve(name){
  try{
   if(text(name)&&current()===true){
    const record=book.lookup(actor,name.trim())
    if(text(record?.ref)&&current()===true)return {status:'matched',id:record.ref}
   }
  }catch{/* no information about existence */}
  return {status:'unavailable'}
 }
 return Object.freeze({resolve})
}

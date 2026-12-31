// A compiled, disposable tag index. Definitions, use counters, time, dice
// and receipts belong to Matrix. A draw never executes a payload by itself.
import {clone,digest,fail,stableId} from './common.mjs'
import {decide,validKey,conditionTagId,validateCondition,validateVector,affinity} from './condition-engine.mjs'
import {resolveReadings} from './tag-space.mjs'

const held='X_EVENT_POOL_PENDING'
const libs='X_EVENT_POOL_LIBRARIES',usage='X_EVENT_POOL_USAGE'
const own=Object.hasOwn
const guard=(ok,code='POOL_CONFIG')=>{if(!ok)fail(code,'清单池的登记或调用条件不成立')}
const plain=x=>x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const int=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const name=x=>typeof x==='string'&&x.trim().length>0&&x.length<=160
const shape=(obj,keys)=>guard(plain(obj)&&Object.keys(obj).every(k=>keys.split(' ').includes(k)),'POOL_FIELD')
const identity=scope=>['world_ref','session_ref','branch_ref'].map(k=>scope[k]??null)
const modeSet=['list','best','weighted']
const compare=(a,b)=>b.score-a.score||a.end-b.end||a.order-b.order
const ref=(a,b)=>a+'.'+b
function validateGateTags(node,check){
 if(node?.tag)check(node.tag)
 if(node?.similar)for(const k of Object.keys(node.similar))if(k.startsWith('tag.'))check(k.slice(4))
 for(const x of node?.all||node?.any||[])validateGateTags(x,check)
 if(node?.not)validateGateTags(node.not,check)
}
// One-based integer bands, in the same order used by an ordinary pool draw.
export function weightedIndex(group,roll){
 if(group.length===1)return {index:0,die:null}
 const sum=group.reduce((n,x)=>n+x.weight,0)
 guard(int(sum,1),'POOL_WEIGHT')
 const die=roll(sum)
 guard(int(die,1,sum),'POOL_DIE')
 let rest=die,index=0
 while(rest>group[index].weight)rest-=group[index++].weight
 return {index,die}
}
function register(e,t,defs){
 if(!e.data.schema[t])e.registerTable(t,Object.entries(defs).map(([key,type])=>({key,type,read_only:true})))
}
// Time is supplied by the caller's calendar adapter, in story minutes.
// For a window spanning midnight, the previous evening owns its daily cap.
function windowFor(item,ctx){
 const [lo,hi]=item.window??[0,ctx.dayLength]
 guard(hi<=ctx.dayLength&&lo<ctx.dayLength,'POOL_CLOCK')
 const overnight=lo>hi,dayStart=ctx.now-ctx.minute-(overnight&&ctx.minute<hi?ctx.dayLength:0)
 const opens=Math.max(dayStart+lo,item.from??0)
 const end=Math.min(dayStart+hi+(overnight?ctx.dayLength:0),item.until??Infinity,ctx.freeUntil??Infinity)
 return {opens,end,dayStart}
}
export function compilePools(source,{registry,actors={},slots={},stats=[],calculations}={}){
 const definition=clone(source),index=new Map(),pools=new Map(),requiredTags=new Set()
 shape(definition,'id pools')
 guard(validKey(definition.id)&&Array.isArray(definition.pools)&&definition.pools.length>0)
 let size=0
 const space=registry?.tagSpace??registry?.space??registry,poolTags=new Map()
 const tag=k=>{
  const id=conditionTagId(k,space)
  guard(id&&(registry?.tags?registry.tags.has(id):space?.resolveTag?.(id)===id),'POOL_TAG')
  requiredTags.add(id)
  return id
 }
 const gates={actors,slots,stats,tagSpace:space,dimensions:space?.dimensions,profiles:space?.profiles}
 const checkGate=when=>{validateCondition(when,gates);validateGateTags(when,tag)}
 for(const p of definition.pools){
  shape(p,'id title mode tags match when items')
  guard(validKey(p.id)&&name(p.title)&&!pools.has(p.id)&&modeSet.includes(p.mode)&&['any','all'].includes(p.match??'any'),'POOL_ID')
  guard(Array.isArray(p.tags)&&p.tags.length,'POOL_TAG')
  // Index the canonical names once. Preserve the original spelling in
  // the definition digest and the user's stored library.
  const idsForPool=[...new Set(p.tags.map(tag))]
  poolTags.set(p,idsForPool)
  for(const t of idsForPool){if(!index.has(t))index.set(t,[]);index.get(t).push(p)}
  if(own(p,'when'))checkGate(p.when)
  guard(Array.isArray(p.items),'POOL_ITEMS')
  pools.set(p.id,p)
  const ids=new Set()
  for(const item of p.items){
   shape(item,'id title when window from until minutes cooldown dailyCap priority weight weightFormula scoreFormula prefer slot costs')
   guard(validKey(item.id)&&name(item.title)&&!ids.has(item.id),'POOL_ENTRY')
   ids.add(item.id);size++
   if(own(item,'when'))checkGate(item.when)
   if(own(item,'prefer')){validateVector(item.prefer,space);validateGateTags({similar:item.prefer},tag)}
   if(own(item,'slot'))guard(own(slots,item.slot),'POOL_SLOT')
   for(const k of ['weightFormula','scoreFormula'])if(own(item,k))guard(calculations?.has(item[k]),'POOL_FORMULA')
   if(own(item,'window'))guard(Array.isArray(item.window)&&item.window.length===2&&item.window.every(x=>int(x))&&item.window[0]!==item.window[1],'POOL_WINDOW')
   for(const k of ['minutes','cooldown','from','until'])if(own(item,k))guard(int(item[k]),'POOL_TIME')
   guard((item.until??Infinity)>(item.from??0)&&int(item.dailyCap??1,1)&&int(item.weight??1,1,1000000)&&int(item.priority??0,-1000,1000),'POOL_VALUE')
   if(own(item,'costs')){
    guard(plain(item.costs),'POOL_COST')
    for(const [k,v] of Object.entries(item.costs))guard(validKey(k)&&own(actors.resources??{},k)&&int(v),'POOL_COST')
   }
  }
 }
 const version=digest(definition),summary=()=>({pools:pools.size,entries:size,tags:requiredTags.size})
 function evaluate(raw,options={}){
  const {read=()=>null,allowed=()=>true,onFormula}=options
  const supplied=raw&&Object.getOwnPropertyDescriptor(raw,'tag')?.value
  guard(plain(supplied),'POOL_CLOCK')
  // Avoid materializing arbitrary getters while collecting the authorized frame.
  const ctx=Object.fromEntries(Object.keys(raw).map(k=>[k,Object.getOwnPropertyDescriptor(raw,k).value]))
  if(!own(ctx,'dayLength'))ctx.dayLength=1440
  if(own(options,'only'))ctx.only=options.only
  guard(int(ctx.now)&&int(ctx.dayLength,1)&&int(ctx.minute,0,ctx.dayLength-1)&&
   (ctx.freeUntil===undefined||int(ctx.freeUntil)),'POOL_CLOCK')
  const resolved=resolveReadings(supplied,k=>{
   const id=conditionTagId(k,space)
   const field=Object.getOwnPropertyDescriptor(supplied,k)
   if(!own(field,'value'))return null
   guard(id&&int(field.value,0,4),'POOL_TAG')
   return id
  })
  // Conflicting alias-only measurements are unknown, not an explicit zero.
  ctx.tag=Object.fromEntries([...resolved].filter(([,v])=>v!=null))
  const matched=new Set(),eligible=[],blocked=[]
  if(ctx.only!==undefined)guard(pools.has(ctx.only),'POOL_ID')
  for(const [k,v]of Object.entries(ctx.tag)){
   if(v>0)for(const p of index.get(k)??[])if(!ctx.only||ctx.only===p.id)matched.add(p)
  }
  let order=0
  for(const p of matched){
   if(p.match==='all'&&!poolTags.get(p).every(k=>ctx.tag[k]>0))continue
   if(decide(p.when,ctx,gates).value!==true)continue
   for(const item of p.items){
    const id=ref(p.id,item.id)
    if(allowed(p.id,item.id)!==true)continue
    const {dayStart,opens,end}=windowFor(item,ctx),minutes=item.minutes??0
    const prev=read(id),slot=item.slot?ctx.slot?.[item.slot]:null
    const stop=code=>blocked.push({id,code})
    const condition=decide(item.when,ctx,gates).value
    if(condition!==true){stop(condition===false?'POOL_CONDITION':'POOL_UNKNOWN');continue}
    if(item.slot&&!Number.isFinite(slot)){stop('POOL_UNKNOWN');continue}
    if(ctx.now<opens||ctx.now>=end||ctx.now+minutes>end){stop('POOL_TIME');continue}
    if(prev){
     guard(int(prev.last)&&int(prev.count,1)&&Number.isSafeInteger(prev.dayStart)&&prev.last<=ctx.now,'POOL_HISTORY')
     if(ctx.now-prev.last<(item.cooldown??0)){stop('POOL_COOLDOWN');continue}
     if(item.dailyCap&&prev.dayStart===dayStart&&prev.count>=item.dailyCap){stop('POOL_LIMIT');continue}
    }
    if(Object.entries(item.costs??{}).some(([k,n])=>n>0&&(!int(ctx.resource?.[k])||ctx.resource[k]<n))){stop('POOL_RESOURCE');continue}
    const calc=k=>{
     const result=calculations.calculate(k,ctx.inputs??{},ctx.tag)
     onFormula?.(k,clone(result))
     return result.value
    }
    const weight=item.weightFormula?calc(item.weightFormula):item.weight??1
    guard(int(weight,0,1000000),'POOL_WEIGHT')
    if(!weight){stop('POOL_WEIGHT');continue}
    const score=item.scoreFormula?calc(item.scoreFormula):(item.priority??0)*100+(slot??0)+(affinity(item.prefer,ctx,gates)??0)
    guard(Number.isFinite(score),'POOL_SCORE')
    eligible.push({id,pool:p.id,key:item.id,title:item.title,minutes,end,dayStart,score,weight,costs:{...item.costs},order:order++})
   }
  }
  eligible.sort(compare)
  return {eligible,blocked,matched:matched.size}
 }
 const library=scope=>stableId('pools|'+JSON.stringify([scope,definition.id]))
 const bindingKey=(key,owner)=>stableId(JSON.stringify([key,owner]))
 const record=(ownerKey,id)=>stableId(ownerKey+'|'+id)
 function ensureLibrary(e,key,deferred){
  if(!own(e.rows(libs),key)){
   register(e,libs,{version:'TEXT',definition:'JSON',deferred:'BOOLEAN'})
   register(e,held,{candidate:'JSON'})
   register(e,usage,{entry:'TEXT',state:'JSON'})
   e.newRecord(libs,{version,definition:clone(definition),deferred},key)
  }
  const row=e.record(libs,key).values
  guard(row.version===version&&row.deferred===deferred&&digest(row.definition)===version,'POOL_VERSION')
 }
 function account(e,ownerKey,pick,now){
  const rid=record(ownerKey,pick.id),old=e.rows(usage)[rid]?.values.state
  const state={last:now,dayStart:pick.dayStart,count:old?.dayStart===pick.dayStart?old.count+1:1}
  if(old)e.set([usage,rid,'state',[]],state)
  else e.newRecord(usage,{entry:pick.id,state},rid)
 }
 // For an existing Matrix transaction. Preview neither installs a library
 // nor samples the RNG. The parent commits the pick with its original receipt.
 function prepareWeighted(state,owner,only,facts,allowed,onFormula){
  const scope=identity(state.runtime.scope)
  guard(scope.every(name)&&name(owner)&&pools.get(only)?.mode==='weighted','POOL_BIND')
  const key=library(scope),ownerKey=bindingKey(key,owner)
  const row=state.tables[libs]?.[key]?.values
  if(row)guard(row.version===version&&row.deferred===false,'POOL_VERSION')
  const read=id=>state.tables[usage]?.[record(ownerKey,id)]?.values.state
  const scan=evaluate(facts,{only,allowed,read,onFormula})
  if(!scan.eligible.length)return null
  let total=0
  const bands=scan.eligible.map(({key,weight})=>{
   const from=total+1
   total+=weight
   return {key,from,to:total}
  })
  guard(int(total,1),'POOL_WEIGHT')
  const revision=state.runtime.revision,now=facts.now
  const counts=scan.eligible.map(p=>digest(read(p.id)??null))
  return {bands,settle(e){
   guard(e.inTransaction&&e.data.runtime.revision===revision&&library(identity(e.data.runtime.scope))===key,'POOL_STALE')
   ensureLibrary(e,key,false)
   guard(scan.eligible.every((p,i)=>digest(e.rows(usage)[record(ownerKey,p.id)]?.values.state??null)===counts[i]),'POOL_STALE')
   const {index,die}=weightedIndex(scan.eligible,n=>e.roll(n))
   const pick=scan.eligible[index]
   account(e,ownerKey,pick,now)
   return {die,pick:pick.key}
  }}
 }
 function install(e,{observe,allowed=()=>true,onPick=()=>{},onResolve}){
  const deferred=typeof onResolve==='function'
  guard(!e.inTransaction&&typeof observe==='function'&&typeof allowed==='function'&&typeof onPick==='function','POOL_BIND')
  const scope=identity(e.data.runtime.scope)
  guard(scope.every(name),'POOL_SCOPE')
  const key=library(scope)
  if(!own(e.rows(libs),key)){
   const r=e.transaction('pools.init.'+key,{version},()=>{
    ensureLibrary(e,key,deferred)
    return summary()
   })
   guard(r.status==='COMMITTED',r.error?.code??'POOL_INSTALL')
  }else ensureLibrary(e,key,deferred)
  const binding=owner=>{
   guard(name(owner)&&JSON.stringify(identity(e.data.runtime.scope))===JSON.stringify(scope),'POOL_SCOPE')
   return bindingKey(key,owner)
  }
  function preview(owner,only){
   const ownerKey=binding(owner)
   const now=e.clock().ordinal(),facts=observe(owner)
   guard(plain(facts)&&facts.now===now,'POOL_CLOCK')
   const scan=evaluate(facts,{only,allowed:(p,k)=>allowed(owner,p,k),read:id=>e.rows(usage)[record(ownerKey,id)]?.values.state})
   return {...scan,stamp:digest({ownerKey,version,only:only??null,now,revision:e.data.runtime.revision,items:scan.eligible})}
  }
  const reservation=owner=>e.rows(held)[binding(owner)]?.values.candidate
  const pending=owner=>clone(reservation(owner)?.pick??null)
  function resolve({owner,operation,reservation,status}){
   const ownerKey=binding(owner)
   guard(deferred&&!e.inTransaction&&name(operation)&&name(reservation)&&['declined','interrupted','finished','expired'].includes(status),'POOL_RESOLVE')
   return e.transaction('pools.resolve.'+ownerKey+'.'+operation,{owner,reservation,status,version},()=>{
    const ticket=e.rows(held)[ownerKey]?.values.candidate
    guard(ticket?.operation===reservation&&ticket?.pick,'POOL_RESERVATION')
    const {pick}=ticket,now=e.clock().ordinal()
    if(status==='finished'||status==='expired'){
     const valid=preview(owner,pick.pool).eligible.some(x=>x.id===pick.id)
     const fits=valid&&now<pick.end&&now+pick.minutes<=pick.end
     guard(status==='finished'?fits:!fits,'POOL_CHANGED')
    }
    const result=onResolve(owner,clone(pick),status,e)
    guard(result!==false&&!result?.then&&result?.status!=='FAILED','POOL_APPLY')
    const end=e.clock().ordinal()
    guard(end>=now&&(status!=='finished'||end<=pick.end),'POOL_TIME')
    if(status==='finished'||status==='interrupted')account(e,ownerKey,pick,end)
    e.set([held,ownerKey,'candidate',[]],{})
    return {status}
   })
  }
  function draw({owner,only,mode,limit=1,stamp,operation}){
   const ownerKey=binding(owner)
   guard(name(operation)&&!e.inTransaction&&int(limit,1,256),'POOL_REQUEST')
   const method=mode??pools.get(only)?.mode
   guard(modeSet.includes(method),'POOL_MODE')
   return e.transaction('pools.draw.'+ownerKey+'.'+operation,{owner,only:only??null,method,limit,stamp:stamp??null,version},()=>{
    guard(!deferred||(limit===1&&!pending(owner)),'POOL_PENDING')
    const scan=preview(owner,only)
    if(stamp!==undefined)guard(scan.stamp===stamp,'POOL_STALE')
    const now=e.clock().ordinal(),items=scan.eligible.slice(),picks=[],rolls=[]
    while(items.length&&picks.length<limit){
     let i=0
     if(method!=='list'){
      const group=method==='best'?items.filter(x=>x.score===items[0].score&&x.end===items[0].end):items
      i=weightedIndex(group,sum=>{
       const die=e.roll(sum);rolls.push({sum,die});return die
      }).index
     }
     const [pick]=items.splice(i,1)
     if(deferred){
      const candidate={operation,pick}
      if(e.rows(held)[ownerKey])e.set([held,ownerKey,'candidate',[]],candidate)
      else e.newRecord(held,{candidate},ownerKey)
     }else account(e,ownerKey,pick,now)
     picks.push(pick)
    }
    if(picks.length){
     const outcome=onPick(owner,clone(picks),e)
     guard(outcome!==false&&!outcome?.then&&outcome?.status!=='FAILED','POOL_APPLY')
    }
    return {picks,rolls}
   })
  }
  return {preview,draw,pending,resolve,reservation:owner=>reservation(owner)?.operation,readData:poolDataReader(e)}
 }
 return Object.freeze({summary,evaluate,install,prepareWeighted})
}

export function poolDiagnostics(data){
 try{
  const rows=Object.values(data?.tables?.[libs]??{})
  if(!rows.length)return {stage:'empty',code:'POOL_EMPTY'}
  const pools=rows.flatMap(r=>r.values.definition.pools)
  return {stage:'available',code:'POOL_READY',libraries:rows.length,pools:pools.length,
   entries:pools.reduce((n,x)=>n+x.items.length,0),pending:Object.values(data.tables[held]??{}).filter(r=>!!r.values.candidate.pick).length,counters:Object.keys(data.tables[usage]??{}).length}
 }catch{return {stage:'error',code:'POOL_DIAGNOSTIC'}}
}
export function poolDataReader(e,readData){
 return async()=>({...await readData?.(),pools:poolDiagnostics(e.data)})
}

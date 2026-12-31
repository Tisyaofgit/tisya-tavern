// Adapt registered Matrix actors and calendars to generic event pools.
// The host controls access to an actor and supplies the subject's own facts.
import {compilePools} from './event-pools.mjs'
import {projectOffstageSlots} from './offstage-life.mjs'
import {readActor} from './actor-registry.mjs'
import {PERSONA_PATHS} from './persona.mjs'
import {clone,fail,digest,stableId} from './common.mjs'
import {validKey} from './condition-engine.mjs'
import {inKnowledgeScope} from './character-knowledge.mjs'

const check=(ok,code)=>{if(!ok)fail(code,'活动池归属或触发条件不成立')}
const positive=n=>Number.isSafeInteger(n)&&n>0
const same=(d,s)=>d?.month===s.month&&d.day===s.day
const table='X_ACTIVITY_POOL_RULES'
export function compileActivities(source,options){
 const {id,pools,triggers}=clone(source),slots={},tags=new Set(),identifiers=new Set()
 check(Array.isArray(triggers)&&triggers.length,'ACTIVITY_TRIGGER')
 for(const t of triggers){
  check(['persona','gauge','festival','anniversary'].includes(t.kind)&&options.registry.tags.has(t.tag)&&!tags.has(t.tag),'ACTIVITY_TRIGGER')
  check(validKey(t.id)&&!identifiers.has(t.id),'ACTIVITY_ID')
  identifiers.add(t.id);tags.add(t.tag)
  if(t.kind==='persona'||t.kind==='gauge'){
   check(validKey(t.id)&&!Object.hasOwn(slots,t.id),'ACTIVITY_SLOT')
   if(t.kind==='persona')check(PERSONA_PATHS.includes(t.path)&&/^(instincts|desires)\./.test(t.path),'ACTIVITY_PATH')
   else check(typeof t.path==='string'&&t.path.trim()&&Number.isFinite(t.threshold),'ACTIVITY_GAUGE')
   slots[t.id]={title:t.title||t.id}
  }else{
   check(positive(t.month)&&positive(t.day)&&validKey(t.id),'ACTIVITY_DATE')
   if(t.kind==='anniversary')check(typeof t.owner==='string'&&t.owner.trim(),'ACTIVITY_OWNER')
  }
 }
 const personaPaths=new Set(triggers.filter(t=>t.kind==='persona').map(t=>t.path))
 const gaugePaths=new Set(triggers.filter(t=>t.kind==='gauge').map(t=>t.path))
 const core=compilePools({id,pools},{...options,slots})
 const version=digest(triggers)
 function install(e,{observe,authorize,onPick,onResolve,allowed=()=>true}){
  check(typeof authorize==='function'&&typeof observe==='function'&&typeof onPick==='function'&&typeof onResolve==='function'&&!e.inTransaction,'ACTIVITY_BIND')
  const scope=e.data.runtime.scope
  const rid=stableId(JSON.stringify(['activities',id,scope.world_ref,scope.session_ref,scope.branch_ref]))
  const previous=e.rows(table)[rid]
  if(previous)check(digest(previous.values.rules)===version,'ACTIVITY_VERSION')
  function facts(owner){
   check(authorize(owner)===true&&inKnowledgeScope(e.data,'T_SYS_ENTITIES',owner,e.data.runtime.scope),'ACTIVITY_ACCESS')
   const now=e.clock().ordinal()
   const {dossier,persona,gauges:rows}=projectOffstageSlots(e.data,{owner,paths:gaugePaths,personaPaths})
   check(!dossier||inKnowledgeScope(e.data,'T_CHAR_DOSSIER',dossier,e.data.runtime.scope),'ACTIVITY_ACCESS')
   const gauges=new Map()
   for(const gauge of rows){
    if(gauge.validity!=='有效'||gauge.id&&!inKnowledgeScope(e.data,'T_DYN_ENTITY_GAUGES',gauge.id,e.data.runtime.scope))continue
    check(!gauges.has(gauge.slot),'ACTIVITY_DUPLICATE')
    gauges.set(gauge.slot,gauge)
   }
   const {actor,calendar,occasions={},...rest}=observe(owner)
   const tag={...rest.tag},slot={},tickets={}
   const resourceFacts=readActor(options.actors,actor,now)
   for(const t of triggers){
    // A caller cannot promote a stale or manually supplied trigger tag.
    tag[t.tag]=0
    if(t.kind==='festival'||t.kind==='anniversary'){
     if(same(calendar,t)&&Object.hasOwn(occasions,t.id)&&occasions[t.id]===true&&(t.kind==='festival'||owner===t.owner))tag[t.tag]=1
     continue
    }
    if(t.kind==='persona'){
     const reading=persona.get(t.path)
     if(!reading)continue
     const {value,open,threshold}=reading
     slot[t.id]=value
     check(open.length<=1,'ACTIVITY_DUPLICATE')
     if(value>=threshold&&open[0]){
      tickets[t.id]={kind:'persona',id:open[0],dossier,path:t.path}
      tag[t.tag]=1
     }
    }else{
     const gauge=gauges.get(t.path),value=gauge?.value
     if(!Number.isFinite(value))continue
     slot[t.id]=value
     if(value>=t.threshold){
      tag[t.tag]=1
      tickets[t.id]=gauge.ruleId?{kind:'gauge',ruleId:gauge.ruleId,dossier,path:t.path}:{kind:'gauge',id:gauge.id,path:t.path}
     }
    }
   }
   return {...rest,...resourceFacts,tag,slot,tickets,now}
  }
  const api=core.install(e,{observe:facts,allowed,onResolve,onPick:(owner,picks,engine)=>{
   check(picks.length===1,'ACTIVITY_ONE')
   return onPick(owner,picks[0],facts(owner).tickets,engine)
  }})
  if(!previous){
   const result=e.transaction('activities.init.'+rid,{version},()=>{
    if(!e.data.schema[table])e.registerTable(table,[{key:'rules',type:'JSON',read_only:true}])
    e.newRecord(table,{rules:clone(triggers)},rid)
    return {triggers:triggers.length}
   })
   check(result.status==='COMMITTED','ACTIVITY_INSTALL')
  }
  return Object.freeze({
   preview:api.preview,readData:api.readData,
   // Call after the host commits a tag, calendar or resource change.
   // An eligible pending item is never replaced simply due to re-ranking.
   refresh({owner,operation,mode='best',only}){
    const scan=api.preview(owner),current=api.pending(owner)
    if(current){
     if(scan.eligible.some(x=>x.id===current.id)&&facts(owner).now+current.minutes<=current.end)return {status:'PENDING'}
     const expired=api.resolve({owner,reservation:api.reservation(owner),operation,status:'expired'})
     if(expired.status==='FAILED')return expired
    }
    if(!scan.eligible.some(x=>!only||x.pool===only))return {status:'EMPTY'}
    return api.draw({owner,operation,only,mode,limit:1})
   },
   reservation:owner=>{facts(owner);return api.reservation(owner)},
   pending:owner=>{facts(owner);return api.pending(owner)},
   resolve:request=>{facts(request.owner);return api.resolve(request)},
   propose:request=>{facts(request.owner);return api.draw({...request,mode:request.mode??'best',limit:1})},
   // Recheck a pending offer at acceptance. Its own reservation should not
   // veto it, but expiry, revoked authority or a shortfall must still do so.
   current(owner,key){
    const ctx=facts(owner)
    return core.evaluate(ctx,{allowed:(p,k)=>allowed(owner,p,k)}).eligible.find(x=>x.id===key)??null
   }
  })
 }
 return Object.freeze({install,summary:core.summary})
}

// S03 plans one atomic change for the owner. No cursor, receipts, actions,
// notifications or balance changes are stored or executed by the planner.
import {digest} from './common.mjs'
import {validKey,validateCondition} from './condition-engine.mjs'
import {knowledgeConditionValue} from './knowledge-retrieval.mjs'
import {inspectStateTopology} from './state-topology.mjs'
import {precedence} from './timeline.mjs'

const area=['world_ref','session_ref','branch_ref','archive','scenario','instance']
const anchor=[...area,'actor','purpose','node','epoch','revision','now']
const fields=['kind','sender','source','version','from','until']
const same=(a,b,ks)=>ks.every(k=>a&&b&&Object.hasOwn(a,k)&&Object.hasOwn(b,k)&&a[k]===b[k])
const shape=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>keys.includes(k))
const text=x=>typeof x==='string'&&!!x&&x.length<=256&&x.trim()===x
const num=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max
const list=(a,n)=>Array.isArray(a)&&a.length>0&&a.length<=n
const names=(a,n)=>list(a,n)&&a.every(validKey)&&new Set(a).size===a.length
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid state transition'),{code:'STATE_TRANSITION_RULE'})}
const result=(status,count=0)=>({status,count})
const pick=(x,ks)=>Object.freeze(Object.fromEntries(ks.map(k=>[k,x[k]])))

function compile({domain,graph,events,effects,rules,registry}){
 const topology=inspectStateTopology(domain,graph)
 check(topology.inspect().ok&&names(events,4096)&&names(effects,4096)&&list(rules,65536))
 const known=new Set(events),outputs=new Set(effects),ids=new Set(),index=new Map()
 for(const r of structuredClone(rules)){
  check(shape(r,['key','from','to','on','when','level','priority','effects']))
  check(validKey(r.key)&&!ids.has(r.key)&&topology.direct(r.from,r.to)&&known.has(r.on))
  check(num(r.priority,65535)&&num(r.level,99)&&names(r.effects,32)&&r.effects.every(k=>outputs.has(k)))
  try{validateCondition(r.when,registry)}catch{check(false)}
  ids.add(r.key)
  const slot=r.from+'/'+r.on
  if(!index.has(slot))index.set(slot,[])
  index.get(slot).push(r)
 }
 return {topology,known,index}
}

// A batch is one occurrence. Its immutable source references and versions
// come from the owner, never the prose or a display title. Reordering offers
// cannot change either the identity of a batch or which offer wins.
export function bindStateTransitions({scope,domain,graph,events,effects,rules,registry={},frame,access,receipt}){
 check(shape(scope,area)&&area.every(k=>text(scope[k]))&&[frame,access,receipt].every(f=>typeof f==='function'))
 const bound=pick(scope,area),key=domain?.key,{topology,known,index}=compile({domain,graph,events,effects,rules,registry})
 function preview(event){
  try{
   if(!shape(event,[...area,'id','requests'])||!same(event,bound,area)||!text(event.id)||!list(event.requests,64))return result('invalid')
   const start=pick(frame(),anchor)
   if(!same(start,bound,area)||!validKey(start.node)||!text(start.actor)||!text(start.epoch)||!text(start.purpose)||
      !num(start.revision)||!num(start.now))return result('stale')
   const requests=[],sources=new Set()
   for(const x of event.requests){
    if(!shape(x,fields)||!known.has(x.kind)||!text(x.sender)||!text(x.source)||!text(x.version)||sources.has(x.source)||
       !num(x.from)||!num(x.until)||x.until<=x.from)return result('invalid')
    sources.add(x.source);requests.push(pick(x,fields))
   }
   requests.sort((a,b)=>a.source<b.source?-1:a.source>b.source?1:0)
   const operation=digest([bound,key,event.id]),fingerprint=digest(requests)
   const guard=out=>same(start,frame(),anchor)?out:result('stale')
   // null is a verified absence. Loss of access to the ledger is not absence.
   const old=receipt(operation,start)
   if(old!==null){
    if(old?.operation!==operation||!text(old.fingerprint))return result('unavailable')
    return guard(result(old.fingerprint===fingerprint?'replay':'conflict'))
   }
   const candidates=[]
   for(const x of requests){
    if(start.now<x.from||start.now>=x.until)continue
    for(const r of index.get(start.node+'/'+x.kind)??[]){
     const query=Object.freeze({...start,...x,operation,fingerprint,domain:key,rule:r.key})
     const grant=access(query)
     if(!same(grant,query,Object.keys(query))||grant.allowed!==true||grant.revoked!==false||
        !num(grant.clearance,99)||grant.clearance<r.level||!topology.accepts(grant.projection,r.from))continue
     if(!grant.facts||knowledgeConditionValue(r.when,grant.facts)!==true)continue
     candidates.push({priority:r.priority,rule:r,request:x})
    }
   }
   if(!candidates.length)return guard(result('blocked'))
   candidates.sort(precedence)
   const [{rule:r,request}]=candidates
   if(candidates[1]?.priority===r.priority)return guard(result('ambiguous',candidates.length))
   // No implicit winner on ties, no fallback effects from lower priorities.
   return guard({...result('ready',candidates.length),plan:{operation,fingerprint,expected:start,domain:key,rule:r.key,
    request,from:r.from,to:r.to,effects:[...r.effects]}})
  }catch{return result('unavailable')}
 }
 return Object.freeze({preview})
}

const codes={ready:'READY',invalid:'INVALID',stale:'STALE',unavailable:'UNAVAILABLE',replay:'REPLAY',
 conflict:'CONFLICT',blocked:'BLOCKED',ambiguous:'AMBIGUOUS'}
export const stateTransitionsDataReader=(read,reader)=>async()=>{
 const base=await reader?.()
 try{
  const x=await read()
  if(x===null)return {...base,stateTransitions:{stage:'empty',code:'STATE_TRANSITION_EMPTY'}}
  check(typeof x.status==='string'&&Object.hasOwn(codes,x.status)&&num(x.count))
  return {...base,stateTransitions:{stage:x.status==='unavailable'?'unavailable':x.status==='ready'?'available':'empty',
   code:'STATE_TRANSITION_'+codes[x.status],eligible:x.count}}
 }catch{return {...base,stateTransitions:{stage:'error',code:'STATE_TRANSITION_DIAGNOSTIC'}}}
}

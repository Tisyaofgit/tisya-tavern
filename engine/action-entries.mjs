// R02 routes many surfaces to a single existing S03/S05 occurrence. Nothing
// here executes text, chooses a recipient, assigns an ID or owns a balance.
import {stable} from './common.mjs'
import {validateCondition,validKey} from './condition-engine.mjs'
import {knowledgeConditionValue} from './knowledge-retrieval.mjs'
import {bindStateLinkage} from './state-linkage.mjs'

const scope=['world_ref','session_ref','branch_ref']
const who=[...scope,'actor','purpose','epoch','now']
const exact=(a,keys)=>a&&Object.getPrototypeOf(a)===Object.prototype&&Reflect.ownKeys(a).length===keys.length&&keys.every(k=>Object.hasOwn(a,k))
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=256
const same=(a,b,keys)=>keys.every(k=>Object.hasOwn(a??{},k)&&a[k]===b[k])
const status=s=>Object.freeze({status:s})
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid action entry'),{code:'ACTION_ENTRY_RULE'})}
const stages={undone:'available',ready:'available',proposed:'available',committed:'available',replay:'available',empty:'empty',
 blocked:'empty',invalid:'error',stale:'empty',failed:'error',conflict:'error',ambiguous:'error',
 collecting:'collecting',timeout:'timeout',unavailable:'unavailable',error:'error'}
export function safeActionSummary(record){
 const s=typeof record?.status==='string'&&Object.hasOwn(stages,record.status)?record.status:'error'
 const n=record?.entries
 return {stage:stages[s],code:'ACTION_ENTRY_'+s.toUpperCase(),entries:Number.isSafeInteger(n)&&n>=0&&n<=256?n:0}
}

// Occurrences and witnesses come only from the trusted owner. Delivery order
// and identical duplicates have the same meaning as in the settlement owner.
function snapshot(event){
 const e=structuredClone(event())
 check(scope.every(k=>text(e?.[k]))&&text(e.source)&&text(e.version)&&Array.isArray(e.witnesses)&&e.witnesses.length<=1024)
 const keys=new Set(e.witnesses.map(w=>stable(w)))
 return {event:e,stamp:stable({...e,witnesses:[...keys].sort()})}
}

export function createActionEntries(database,context){
 let last=null
 function open({linkage,subject,action,entries,frame,event,access,registry={},fields={}}){
  check(validKey(subject)&&validKey(action)&&[event,frame,access].every(fn=>typeof fn==='function'))
  const member=linkage?.members?.find(m=>m.key===subject)
  check(member?.events?.includes(action)&&Array.isArray(entries)&&entries.length>0&&entries.length<=256)
  const target=member.domain.binding.record??member.object.record
  const owner=context(),initial=snapshot(event),source=initial.event
  check(text(target)&&same(source,member.scope,scope)&&source.witnesses.some(w=>w.key===subject&&w.kind===action))
  const routes=new Map()
  for(const e of structuredClone(entries)){
   const grants=['propose','confirm','inspect']
   if(Object.hasOwn(e,'review')){check(linkage.rule);grants.push('review')}
   if(Object.hasOwn(e,'undo')){
    check(linkage.execution&&typeof database.undoExecution==='function')
    grants.push('undo')
   }
   const pending=Object.hasOwn(e,'pending')
   check(exact(e,['key',...grants,...(pending?['pending']:[])])&&validKey(e.key)&&!routes.has(e.key))
   if(pending){
    const p=e.pending
    check(linkage.execution&&exact(p,['members','when'])&&Array.isArray(p.members)&&p.members.length>0&&
     p.members.length<=linkage.members.length&&new Set(p.members).size===p.members.length&&
     p.members.every(k=>linkage.members.some(m=>m.key===k)))
    validateCondition(p.when,registry)
   }
   for(const k of grants)validateCondition(e[k],registry)
   routes.set(e.key,e)
  }
  // The owner selects the permitted scalar terms (e.g. mode or duration).
  // A surface can only echo them, never supply effects or a write address.
  const terms=structuredClone(fields),names=Object.keys(terms)
  check(exact(terms,names)&&names.length<=64&&names.every(k=>validKey(k)&&
   (text(terms[k])||Number.isFinite(terms[k])||typeof terms[k]==='boolean')))
  const commandTerms=names.length?Object.freeze(terms):undefined
  function valid(arg){
   return exact(arg,commandTerms?['target','times','fields']:['target','times'])&&arg.target===target&&arg.times===1&&
    (!commandTerms||exact(arg.fields,names)&&same(arg.fields,commandTerms,names))
  }
  const link=bindStateLinkage({...linkage,database,commandTerms})
  const group=Symbol()
  let closed=false
  const active=()=>!closed&&!!owner&&owner===context()
  function viewer(){
   if(!active())return null
   const f=frame()
   if(!same(f,source,scope)||!text(f.actor)||!text(f.purpose)||!text(f.epoch)||
      !Number.isSafeInteger(f.now)||f.now<0||snapshot(event).stamp!==initial.stamp)return null
   return Object.freeze(Object.fromEntries(who.map(k=>[k,f[k]])))
  }
  // Only the trusted UI adapter chooses the entry, never the submitted data.
  // Each open page owns a short-lived, non-serializable confirmation handle.
  function at(key){
   const route=routes.get(key)
   check(route)
   let turn=0,quote=null,local=null,disposed=false
   const invalidate=()=>{turn++;quote=null}
   function allowed(phase,v){
    if(!Object.hasOwn(route,phase))return false
    const q=Object.freeze({...v,key,subject,action,target,source:source.source,version:source.version})
    const g=access(q)
    return same(g,q,Object.keys(q))&&g.allowed===true&&g.revoked===false&&
     knowledgeConditionValue(phase==='pending'?route.pending.when:route[phase],g)===true&&
     (phase!=='pending'||knowledgeConditionValue(route.propose,g)===true)&&
     (phase!=='undo'||knowledgeConditionValue(route.inspect,g)===true)&&
     (phase!=='review'||knowledgeConditionValue(route.inspect,g)===true)&&
     (phase!=='confirm'||knowledgeConditionValue(route.propose,g)===true)
   }
   async function pending(handle){
    const review=quote
    if(!review||review.undo||handle!==review.handle||disposed||!active())return status('stale')
    const live=()=>quote===review&&!disposed&&active()&&same(viewer(),review.viewer,who)
    const grant=()=>live()&&allowed('pending',review.viewer)
    try{
     if(!live())return status('stale')
     if(!grant())return status('blocked')
     const out=await link.pending(source,review.token,route.pending.members,grant)
     if(!live())return status('stale')
     if(!grant())return status('blocked')
     return out.status==='ready'?out:status(out.status)
    }catch{return status('unavailable')}
   }
   async function run(phase,arg){
    if(disposed||!active())return status('stale')
    const undo=phase==='undo'||phase==='previewUndo',submit=phase==='confirm'||phase==='undo'
    if(submit&&(!quote||arg!==quote.handle||quote.undo!==undo))return status('stale')
    if(!submit)invalidate()
    const generation=turn,review=quote
    if(submit)quote=null
    const item={group,owner,entries:routes.size,status:'collecting',ruling:!!link.review}
    if(undo)item.recovery=true
    if(link.execution)item.execution={...link.execution}
    last=local=item
    function finish(s){
     item.status=Object.hasOwn(stages,s)?s:'error'
     return status(item.status)
    }
    try{
     if(phase==='propose'&&!valid(arg))return finish('invalid')
     const v=viewer()
     if(!v||review&&!same(v,review.viewer,who))return finish('stale')
     const live=()=>!disposed&&turn===generation&&same(viewer(),v,who)
     const has=()=>allowed(undo?'undo':phase,v)
     if(undo){
      if(!has())return finish('blocked')
      const out=await link.undo(source,review?.token,()=>live()&&has())
      if(!live())return finish('stale')
      if(!has())return finish('blocked')
      if(submit||out.status!=='ready')return finish(out.status)
      const handle=finish('ready')
      quote={handle,viewer:v,token:out.token,undo:true}
      return handle
     }
     if(phase!=='inspect'&&phase!=='review'&&(v.now<source.from||v.now>=source.until))return finish('blocked')
     if(!has())return finish('blocked')
     if(!live())return finish('stale')
     const out=phase==='review'?await link.review(source):phase==='inspect'?await link.receipt(source):
      phase==='confirm'?await link.commit(source,review.token,()=>live()&&has()):
      await link.preview(source)
     if(!live())return finish('stale')
     if(!has())return finish('blocked')
     if(item.execution&&['ready','committed'].includes(out.status))
      Object.assign(item.execution,{claims:out.claims,lines:out.lines,writes:out.writes})
     // Even database replay and lost-ack recovery require present permission.
     if(['replay','conflict'].includes(out.status)&&!allowed('inspect',v))return finish('blocked')
     if(phase==='review'&&out.ruling){
      if(!live())return finish('stale')
      return Object.freeze({...finish(out.status),ruling:out.ruling})
     }
     if(phase!=='propose'||out.status!=='ready')return finish(out.status)
     if(!allowed('confirm',v))return finish('proposed')
     if(!live())return finish('stale')
     const handle=finish('ready')
     quote={handle,viewer:v,token:out.token,undo:false}
     return handle
    }catch{return finish('unavailable')}
   }
   return Object.freeze({preview:args=>run('propose',args),confirm:handle=>run('confirm',handle),
    ...(Object.hasOwn(route,'undo')?{previewUndo:()=>run('previewUndo'),confirmUndo:handle=>run('undo',handle)}:{}),
    ...(route.pending?{pending}:{}),receipt:()=>run('inspect'),...(link.review?{review:()=>run('review')}:{}),close(){disposed=true;invalidate();if(last===local)last=null}})
  }
  return Object.freeze({at,close(){closed=true;if(last?.group===group)last=null}})
 }
 function report(){
  if(!last||last.owner!==context())return {status:'empty',entries:0}
  return {status:last.status,entries:last.entries,...(last.recovery?{recovery:true}:{}),...(last.ruling?{ruling:true}:{}),...(last.execution?{execution:{...last.execution}}:{})}
 }
 return Object.freeze({open,report})
}

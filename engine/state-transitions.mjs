// S03 plans one atomic change for the owner. No cursor, receipts, actions,
// notifications or balance changes are stored or executed by the planner.
import {digest,immutableValue} from './common.mjs'
import {validKey,validateCondition,compileConditionGate,evidenceValue} from './condition-engine.mjs'
import {inspectStateTopology} from './state-topology.mjs'
import {phase,precedence,Timeline} from './timeline.mjs'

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

// Rank already qualified transitions from one occurrence. Unknown evidence
// can create a tie or displace the winner only at equal or higher priority.
export function selectTransition(candidates,unresolved=-1){
 const [winner,second]=[...candidates].sort(precedence)
 if(unresolved>=0&&(!winner||unresolved>=winner.priority))
  return {...result('blocked'),missingEvidence:true}
 if(!winner)return result('blocked')
 if(second?.priority===winner.priority)return result('ambiguous',candidates.length)
 return {...result('ready',candidates.length),winner}
}

function compile({domain,graph,events,effects,rules,registry}){
 const topology=inspectStateTopology(domain,graph)
 check(topology.inspect().ok&&names(events,4096)&&names(effects,4096)&&list(rules,65536))
 const known=new Set(events),outputs=new Set(effects),ids=new Set(),index=new Map()
 for(const r of structuredClone(rules)){
  check(shape(r,['key','from','to','on','when','level','priority','effects']))
  check(validKey(r.key)&&!ids.has(r.key)&&topology.direct(r.from,r.to)&&known.has(r.on))
  check(num(r.priority,65535)&&num(r.level,99)&&names(r.effects,32)&&r.effects.every(k=>outputs.has(k)))
  try{
   if(Object.hasOwn(registry,'flagModes'))r.gate=compileConditionGate(r.when,registry)
   else validateCondition(r.when,registry)
  }catch{check(false)}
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
   let unresolved=-1
   for(const x of requests){
    if(start.now<x.from||start.now>=x.until)continue
    for(const r of index.get(start.node+'/'+x.kind)??[]){
     const query=Object.freeze({...start,...x,operation,fingerprint,domain:key,rule:r.key})
     const grant=access(query)
     if(!same(grant,query,Object.keys(query))||grant.allowed!==true||grant.revoked!==false||
        !num(grant.clearance,99)||grant.clearance<r.level||!topology.accepts(grant.projection,r.from))continue
     if(r.gate){
      const qualified=r.gate.test(grant.facts)
      if(qualified===null)unresolved=Math.max(unresolved,r.priority)
      if(qualified!==true)continue
     }else if(!grant.facts||evidenceValue(r.when,grant.facts)!==true)continue
     candidates.push({priority:r.priority,rule:r,request:x})
    }
   }
   const selection=selectTransition(candidates,unresolved)
   if(selection.status!=='ready')return guard(selection)
   const {rule:r,request}=selection.winner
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
  if(x.status==='blocked'&&x.missingEvidence===true)
   return {...base,stateTransitions:{stage:'empty',code:'STATE_TRANSITION_MISSING_EVIDENCE',eligible:0}}
  return {...base,stateTransitions:{stage:x.status==='unavailable'?'unavailable':x.status==='ready'?'available':'empty',
   code:'STATE_TRANSITION_'+codes[x.status],eligible:x.count}}
 }catch{return {...base,stateTransitions:{stage:'error',code:'STATE_TRANSITION_DIAGNOSTIC'}}}
}

// Duration is a pure boundary proposal. LIFE owns time and scheduling. The
// caller owns facts, committed values, receipts and every effect of an edge.
const durationCodes=new Set(['DURATION_INVALID','DURATION_RANGE','DURATION_DENIED',
 'DURATION_SOURCE','DURATION_ORDER','DURATION_CONFLICT','DURATION_BINDING','DURATION_BUSY','DURATION_STALE'])
const ensure=(ok,code='DURATION_INVALID')=>{if(!ok)throw Object.assign(Error(code),{code})}
const active=s=>!s.end&&!s.manual&&!s.held
const elapsed=(s,now)=>active(s)?s.elapsed+(now-s.at):s.elapsed
// Only compiled planners can be paired. No subject, frame or receipt is cached.
const planners=new WeakMap()

export function compileDuration(definition,registry={}){
 const d=immutableValue(definition,'DURATION_INVALID')
 ensure(shape(d,['key','version','clock','budget','every','untilEvent','while','onLoss'])&&
   validKey(d.key)&&text(d.version)&&text(d.clock))
 for(const k of ['budget','every'])if(k in d)ensure(num(d[k])&&d[k]>0)
 if('untilEvent' in d)ensure(validKey(d.untilEvent))
 let condition
 const switches=[]
 if('while' in d){
  ensure(['pause','end'].includes(d.onLoss))
  try{
   if(Object.hasOwn(registry,'flagModes')){
    condition=compileConditionGate(d.while,registry).test
    // Only modes that affect this definition belong to its identity.
    const visit=c=>{
     if(c.flag&&registry.flagModes[c.flag]==='switch')switches.push(c.flag)
     else if(c.not)visit(c.not)
     else for(const child of c.all??c.any??[])visit(child)
    }
    visit(d.while)
   }else{
    validateCondition(d.while,registry)
    condition=facts=>facts==null?null:evidenceValue(d.while,facts)
   }
  }catch{ensure(false)}
 }else ensure(!('onLoss' in d))
 const rule=digest(switches.length?[d,switches]:d)
 let checks=0,errors=0
 function identify({world,history,clock,subject,source,generation,until}){
  const slot=digest([world,history,clock,subject,source,generation,d.key])
  return {slot,binding:digest([slot,rule,until])}
 }

 function guarded(frame,mode,work){
  checks++
  try{
   const verify=()=>ensure(frame.current()===true&&frame.permit(mode)===true,'DURATION_DENIED')
   verify()
   const {world,history,clock,subject,source,generation,until=null}=frame.binding
   const now=frame.now
   ensure([world,history,subject,source,generation].every(text)&&clock===d.clock&&
     (until===null||num(until))&&num(now),'DURATION_BINDING')
   const {slot,binding}=identify({world,history,clock,subject,source,generation,until})
   const s=immutableValue(frame.value,'DURATION_BINDING')
   if(s!==null){
    ensure(shape(s,['binding','since','at','elapsed','manual','held','end'])&&s.binding===binding&&
      num(s.since)&&num(s.at)&&s.since<=s.at&&num(s.elapsed)&&s.elapsed<=s.at-s.since&&
      typeof s.manual==='boolean'&&typeof s.held==='boolean'&&(!s.held||d.onLoss==='pause')&&
      [null,'deadline','budget','event','condition','cancel'].includes(s.end)&&
      (s.end!=='event'||d.untilEvent!==undefined)&&(s.end!=='condition'||d.onLoss==='end')&&
      (s.end==='deadline'?s.at===until&&s.since<until:until===null||s.at<until)&&
      (s.end==='budget'?s.elapsed===d.budget&&!s.manual&&!s.held:
       d.budget===undefined||s.elapsed<d.budget||s.elapsed===d.budget&&s.end==='deadline'),
      'DURATION_BINDING')
   }
   const out=work({s,now,slot,binding,until,verify,frame,world,history,clock,subject,source,generation})
   verify()
   return immutableValue(out,'DURATION_INVALID')
  }catch(e){
   errors++
   const code=durationCodes.has(e?.code)?e.code:'DURATION_INVALID'
   throw Object.assign(Error(code),{code})
  }
 }

 // Compare deltas before adding. A distant budget cannot overflow a nearer
 // period. Ties keep deadline before budget, and expiry before refresh.
 function next({s,until,slot}){
  if(!s||s.end)return null
  let remaining=until===null?Infinity:until-s.at,reason='deadline'
  const earlier=(delta,kind)=>{if(delta<remaining){remaining=delta;reason=kind}}
  if(active(s)){
   if(d.budget!=null)earlier(d.budget-s.elapsed,'budget')
   if(d.every!=null)earlier(d.every-s.elapsed%d.every,'pulse')
  }
  if(remaining===Infinity)return null
  const at=s.at+remaining
  ensure(num(at),'DURATION_RANGE')
  return {key:slot,at,phase:reason==='pulse'?phase.refresh:phase.expire,reason,token:digest([s.binding,at,reason])}
 }

 function resolve(frame){
  return guarded(frame,'read',ctx=>{
   const {s,now}=ctx
   if(!s)return {status:'absent'}
   ensure(now>=s.at,'DURATION_ORDER')
   const wake=next(ctx)
   if(wake&&now>=wake.at)return {status:'due',wake}
   return {status:s.end?'ended':active(s)?'active':'paused',elapsed:elapsed(s,now),wake}
  })
 }

 function step(ctx,event,pair){
  const {s,now,slot,binding,until,frame,verify}=ctx
  const e=immutableValue(event,'DURATION_INVALID'),type=e?.type
  ensure(['start','pause','resume','check','cancel','event','wake'].includes(type)&&
    shape(e,type==='event'?['type','ref','name']:['type','ref'])&&text(e.ref))
  if(type==='event')ensure(validKey(e.name))
  const operation=digest([slot,e.ref]),fingerprint=digest(pair?[binding,e,pair]:[binding,e])
  const prior=frame.receipt(operation)
  verify()
  if(prior!==null){
   ensure(text(prior),'DURATION_SOURCE')
   ensure(prior===fingerprint,'DURATION_CONFLICT')
   return {status:'replay'}
  }
  if(s)ensure(now>=s.at,'DURATION_ORDER')
  const wake=next(ctx)
  if(wake&&(now>wake.at||now===wake.at&&type!=='wake'))return {status:'due',wake}
  if(type==='wake'&&(!wake||wake.token!==e.ref||wake.at!==now))return {status:'stale'}
  if(s?.end||(!s)!==(type==='start'))return {status:'blocked'}
  if(!s&&until!==null&&now>=until)return {status:'blocked'}
  if(type==='event'&&e.name!==d.untilEvent)return {status:'unmatched'}
  const value=s?{...s,at:now,elapsed:elapsed(s,now)}:
    {binding,since:now,at:now,elapsed:0,manual:false,held:false,end:null}
  const pulse=type==='wake'&&wake.reason==='pulse'
  if(type==='wake'&&!pulse)value.end=wake.reason
  else if(type==='cancel')value.end='cancel'
  else if(type==='event')value.end='event'
  else{
   if(type==='pause')value.manual=true
   if(type==='resume')value.manual=false
   if(condition&&type!=='pause'){
    const gate=condition(frame.facts())
    if(gate===null)return {status:'unknown'}
    if(!gate&&!s)return {status:'blocked'}
    if(!gate&&d.onLoss==='end')value.end='condition'
    else value.held=!gate
   }
  }
  const edge=!s?'enter':value.end?'leave':active(s)!==active(value)?(active(value)?'resume':'pause'):pulse?'pulse':null
  if(!edge&&s.manual===value.manual&&s.held===value.held)return {status:'unchanged'}
  return {status:'ready',operation,fingerprint,value,edge,wake:next({...ctx,s:value})}
 }
 const preview=(frame,event)=>guarded(frame,'plan',ctx=>step(ctx,event))

 // A replacement is indivisible. Neither half can be replayed as a standalone
 // start/cancel, redirected to a different successor, or adopted on its own.
 function replace(frame,successor,successorFrame,ref){
  const other=planners.get(successor)
  ensure(other&&text(ref))
  return guarded(frame,'plan',a=>other.guarded(successorFrame,'plan',b=>{
   ensure(same(a,b,['world','history','clock','subject','now'])&&
     (a.source!==b.source||a.generation!==b.generation),'DURATION_BINDING')
   const pair=digest([a.binding,b.binding])
   const leave=step(a,{type:'cancel',ref},pair)
   if(!['ready','replay'].includes(leave.status))return leave
   b.verify()
   const enter=other.step(b,{type:'start',ref},pair)
   if(leave.status==='replay'||enter.status==='replay'){
    ensure(leave.status===enter.status,'DURATION_CONFLICT')
    return {status:'replay'}
   }
   return enter.status==='ready'?{status:'ready',plans:[leave,enter]}:enter
  }))
 }
 // The owner supplies a verified prefix. Re-identify its stored fact only:
 // a branch neither earns time nor claims the parent history's wakes.
 function rebind(frame,history){
  return guarded(frame,'read',ctx=>{
   ensure(text(history)&&history!==ctx.history,'DURATION_BINDING')
   if(!ctx.s)return null
   ensure(ctx.now>=ctx.s.at,'DURATION_ORDER')
   return {...ctx.s,binding:identify({...ctx,history}).binding}
  })
 }
 // A constant additive effect has no intermediate decisions. Its owner
 // can settle an entire observed interval in one atomic occurrence. Gates
 // with per-wake work still use preview() and the ordered boundary queue.
 function accrue(frame,{paused=false,stop=false,skip=false}={}){
  return guarded(frame,'plan',({s,binding,now,until})=>{
   ensure(!condition&&!d.untilEvent&&until===null&&!s?.end&&[paused,stop,skip].every(v=>typeof v==='boolean'))
   ensure(!s||now>=s.at,'DURATION_ORDER')
   const before=s?.elapsed??0
   const delta=s&&active(s)&&!skip?now-s.at:0
   const expired=d.budget!=null&&delta>=d.budget-before
   const earned=expired?d.budget:before+delta
   const end=expired?'budget':stop?'cancel':null
   const at=expired?s.at+(d.budget-before):now
   // An exit owns the right endpoint. Never subtract a pulse that was
   // already earned and settled at the previous observation.
   const last=earned-(end?1:0)
   const pulses=d.every&&last>before?Math.floor(last/d.every)-Math.floor(before/d.every):0
   const value={binding,since:s?.since??now,at,elapsed:earned,manual:!end&&paused,held:false,end}
   return {value,pulses,expired}
  })
 }
 const api=Object.freeze({identity:rule,resolve,preview,replace,rebind,accrue,report:()=>({checks,errors})})
 planners.set(api,{guarded,step})
 return api
}

// Derived, disposable heap for one history on one clock. The owner verifies a
// committed revision and projects only its changed entries. No proposed wake,
// facts, global timer or effect cursor is retained here.
export function createDurationIndex({world,history,clock,current,permit,confirmed,read}){
 ensure([world,history,clock].every(text)&&[current,permit,confirmed,read].every(f=>typeof f==='function'))
 const scope={world,history,clock}
 const empty=()=>({queue:new Timeline(0,{capacity:Number.MAX_SAFE_INTEGER}),byId:new Map(),bySlot:new Map()})
 const counts={checks:0,errors:0,restores:0,accepted:0,sourceReads:0,scheduledChanges:0,cancelled:0,peeks:0}
 let data=empty(),revision,busy=false,disposed=false
 const dispose=()=>{disposed=true;data=null}
 const report=()=>({...counts,scheduled:data?.queue.size??0,disposed})
 function live(){
  if(!disposed&&current()!==true)dispose()
  ensure(!disposed,'DURATION_STALE')
 }
 function access(){
  live()
  ensure(permit('read')===true,'DURATION_DENIED')
  live()
 }
 function verify(at){
  access()
  ensure(num(at)&&confirmed(at)===true,'DURATION_STALE')
  live()
 }
 function inspect(work){
  counts.checks++
  if(busy){counts.errors++;ensure(false,'DURATION_BUSY')}
  busy=true
  try{return work()}
  catch(e){
   counts.errors++
   const code=durationCodes.has(e?.code)?e.code:'DURATION_SOURCE'
   throw Object.assign(Error(code),{code})
  }finally{busy=false}
 }

 function lookup(id,at){
  counts.sourceReads++
  const row=read(id,at)
  if(row===null)return null
  const {rule,frame}=row??{}
  ensure(planners.has(rule)&&frame,'DURATION_SOURCE')
  const binding={...frame.binding}
  ensure(same(scope,binding,['world','history','clock']),'DURATION_BINDING')
  const state=rule.resolve({binding,value:frame.value,now:frame.now,
   current:()=>frame.current(),permit:mode=>frame.permit(mode)})
  return state.wake??null
 }
 function update(batch,restore){
  return inspect(()=>{
   const {revision:at,baseRevision,ids}=batch??{}
   verify(at)
   ensure(Array.isArray(ids),'DURATION_SOURCE')
   if(!restore){
    ensure(num(revision)&&num(baseRevision)&&baseRevision<=at,'DURATION_STALE')
    if(at===revision)return report()
    ensure(baseRevision===revision&&at>revision,'DURATION_STALE')
   }
   const target=restore?empty():data
   const selected=new Set(ids),pending=new Map(),slots=new Set()
   for(const id of selected){
    ensure(text(id),'DURATION_SOURCE')
    access()
    const wake=lookup(id,at),old=target.byId.get(id)
    if(wake){
     const owner=target.bySlot.get(wake.key)
     ensure(!slots.has(wake.key)&&(owner===undefined||selected.has(owner)),'DURATION_CONFLICT')
     slots.add(wake.key)
    }
    if(wake?.token!==old?.token)pending.set(id,wake)
   }
   // Validate the whole replacement before editing the live heap. All items
   // now come from compiled rules, and no caller callbacks run during mutation.
   verify(at)
   for(const id of pending.keys()){
    const old=target.byId.get(id)
    if(!old)continue
    target.queue.cancel(old.key)
    target.bySlot.delete(old.key)
    target.byId.delete(id)
    counts.cancelled++
   }
   for(const [id,wake] of pending)if(wake){
    target.queue.schedule(wake)
    target.bySlot.set(wake.key,id)
    target.byId.set(id,wake)
    counts.scheduledChanges++
   }
   data=target
   revision=at
   if(restore)counts.restores++
   else counts.accepted++
   return report()
  })
 }

 // Peeking never advances the clock, consumes the root or refreshes facts.
 // The root can change before submission, including when the old wake is
 // still scheduled but a different slot gained an earlier boundary.
 function peek(through){
  return inspect(()=>{
   verify(revision)
   ensure(num(through),'DURATION_RANGE')
   counts.peeks++
   const wake=data.queue.peek()
   return wake&&wake.at<=through?Object.freeze({id:data.bySlot.get(wake.key),wake}):null
  })
 }
 function matches(id,token,expectedRevision=revision){
  return inspect(()=>{
   verify(revision)
   const wake=data.queue.peek()
   return expectedRevision===revision&&!!wake&&data.bySlot.get(wake.key)===id&&wake.token===token
  })
 }
 return Object.freeze({restore:batch=>update(batch,true),accept:batch=>update(batch,false),
  peek,matches,report,dispose})
}

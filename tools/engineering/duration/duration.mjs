// One pure step at a boundary supplied by LIFE. No domain actions, clock,
// persisted queue, receipt cache, or storage implementation live here.
import {canonical} from '../base/value.mjs'
import {product} from '../rebirth/product.mjs'
const {digest}=await product('engine/common.mjs')
const {phase}=await product('engine/timeline.mjs')
const {validKey,validateCondition}=await product('engine/condition-engine.mjs')
const {knowledgeConditionValue:truth}=await product('engine/knowledge-retrieval.mjs')

const tick=n=>Number.isSafeInteger(n)&&n>=0
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype
const only=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k))
const check=(ok,code='DURATION_INVALID')=>{
  if(!ok)throw Object.assign(Error(code),{code})
}
const add=(a,b)=>{check(tick(a+b),'DURATION_RANGE');return a+b}
const codes=new Set(['DURATION_INVALID','DURATION_RANGE','DURATION_DENIED',
  'DURATION_SOURCE','DURATION_ORDER','DURATION_CONFLICT','DURATION_BINDING'])

// An occurrence generation is assigned by the owner. A second source or
// generation never implicitly replaces an existing one.
export function compileDuration(input,registry={}){
  const d=canonical(input,'DURATION_INVALID')
  check(only(d,['key','version','clock','budget','every','untilEvent','while','onLoss'])&&
    validKey(d.key)&&text(d.version)&&text(d.clock))
  for(const k of ['budget','every'])if(k in d)check(tick(d[k])&&d[k]>0)
  if('untilEvent' in d)check(validKey(d.untilEvent))
  if('while' in d){
    check(['pause','end'].includes(d.onLoss))
    try{validateCondition(d.while,registry)}catch{check(false)}
  }else check(!('onLoss' in d))
  const rule=digest(d)
  let checks=0,errors=0
  function guarded(frame,mode,work){
    checks++
    try{
      const live=()=>frame.current()===true&&frame.permit(mode)===true
      check(live(),'DURATION_DENIED')
      const {world,history,clock,subject,source,generation,until=null}=frame.binding
      check([world,history,subject,source,generation].every(text)&&clock===d.clock&&
        (until===null||tick(until))&&tick(frame.now),'DURATION_BINDING')
      const slot=digest([world,history,clock,subject,source,generation,d.key])
      const binding=digest([slot,rule,until])
      const s=frame.value, now=frame.now
      if(s!==null){
        check(only(s,['binding','since','at','elapsed','manual','held','end'])&&s.binding===binding&&
          tick(s.since)&&tick(s.at)&&s.since<=s.at&&tick(s.elapsed)&&s.elapsed<=s.at-s.since&&
          typeof s.manual==='boolean'&&typeof s.held==='boolean'&&
          [null,'deadline','budget','event','condition','cancel'].includes(s.end)&&
          (d.budget===undefined||s.elapsed<=d.budget)&&
          (until===null||s.at<=until),'DURATION_BINDING')
        check(now>=s.at,'DURATION_ORDER')
      }
      const out=work({s,now,slot,binding,until})
      check(live(),'DURATION_DENIED')
      return canonical(out,'DURATION_INVALID')
    }catch(e){
      errors++
      const code=codes.has(e?.code)?e.code:'DURATION_INVALID'
      throw Object.assign(Error(code),{code})
    }
  }
  const active=s=>!s.end&&!s.manual&&!s.held
  const elapsed=(s,now)=>active(s)?add(s.elapsed,now-s.at):s.elapsed
  // Offer one nearest boundary to the existing timeline. A deadline
  // continues during pauses. Periods count only effective time.
  function next({s,until,slot}){
    if(!s||s.end)return null
    let at=until, reason='deadline'
    function earlier(delta,why){
      if(at===null||delta<at-s.at){at=add(s.at,delta);reason=why}
    }
    if(active(s)){
      if(d.budget!=null)earlier(d.budget-s.elapsed,'budget')
      if(d.every!=null)earlier(d.every-s.elapsed%d.every,'pulse')
    }
    return at===null?null:{key:slot,at,phase:reason==='pulse'?phase.refresh:phase.expire,
      reason,token:digest([s.binding,at,reason])}
  }

  function resolve(frame){
    return guarded(frame,'read',ctx=>{
      const {s,now}=ctx, wake=next(ctx)
      if(!s)return {status:'absent'}
      if(wake&&now>=wake.at)return {status:'due',wake}
      return {status:s.end?'ended':active(s)?'active':'paused',elapsed:elapsed(s,now),wake}
    })
  }

  function preview(frame,event){
    return guarded(frame,'plan',ctx=>{
      const {s,now,slot,binding,until}=ctx
      const e=canonical(event,'DURATION_INVALID')
      const type=e?.type
      check(['start','pause','resume','check','cancel','event','wake'].includes(type)&&
        only(e,type==='event'?['type','ref','name']:['type','ref'])&&text(e.ref))
      if(type==='event')check(validKey(e.name))
      const operation=digest([slot,e.ref])
      const fingerprint=digest([binding,e])
      const prior=frame.receipt(operation)
      if(prior!==null){
        check(text(prior),'DURATION_SOURCE')
        check(prior===fingerprint,'DURATION_CONFLICT')
        return {status:'replay'}
      }
      const wake=next(ctx)
      if(wake&&(now>wake.at||(now===wake.at&&type!=='wake')))return {status:'due',wake}
      if(type==='wake'&&(!wake||wake.token!==e.ref||wake.at!==now))return {status:'stale'}
      if(s?.end||(!s)!==(type==='start'))return {status:'blocked'}
      if(!s&&until!==null&&now>=until)return {status:'blocked'}
      if(type==='event'&&e.name!==d.untilEvent)return {status:'unmatched'}
      const value=s?{...s,at:now,elapsed:elapsed(s,now)}:
        {binding,since:now,at:now,elapsed:0,manual:false,held:false,end:null}
      let pulse=false
      if(type==='wake'){
        if(wake.reason==='pulse')pulse=true
        else value.end=wake.reason
      }else if(type==='cancel')value.end='cancel'
      else if(type==='event')value.end='event'
      else{
        if(type==='pause')value.manual=true
        if(type==='resume')value.manual=false
        if(d.while&&type!=='pause'){
          const gate=truth(d.while,frame.facts())
          if(gate===null)return {status:'unknown'}
          if(!gate&&!s)return {status:'blocked'}
          if(!gate&&d.onLoss==='end')value.end='condition'
          else value.held=!gate
        }
      }
      const edge=!s?'enter':value.end?'leave':pulse?'pulse':
        active(s)===active(value)?null:active(value)?'resume':'pause'
      if(!edge&&s.manual===value.manual&&s.held===value.held)return {status:'unchanged'}
      return {status:'ready',operation,fingerprint,value,edge,wake:next({...ctx,s:value})}
    })
  }
  return Object.freeze({resolve,preview,report:()=>({checks,errors})})
}

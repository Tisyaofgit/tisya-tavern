// A confirmed, scoped task. Hosts authenticate actors, attest evidence and
// resolve reward accounts. Event proposals never supply effects or balance paths.
import {clone,digest,fail,stableId} from './common.mjs'
import {applyEventQuest} from './actions.mjs'
const tasks='X_QUEST_RULES',events='X_EVENT_QUESTS',attempts='X_EVENT_ATTEMPTS'
const check=(v,code='EVENT_CONFIG')=>{if(!v)fail(code,'事件条件或凭据不成立')}
const text=x=>typeof x==='string'&&x.length>0&&x.length<=200&&x===x.trim()
const nat=x=>Number.isSafeInteger(x)&&x>=0
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const shape=(o,keys)=>check(o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>keys.split(' ').includes(k)),'EVENT_FIELDS')
const open=s=>s==='offered'||s==='active'
const get=(e,t,r)=>e.rows(t)[r]?.values.state
const put=(e,t,r,state)=>e.set([t,r,'state',[]],state)
const attemptId=(id,n)=>stableId(JSON.stringify([id,n]))
const hooks=new WeakMap()

export function compileQuestEvent(input){
 shape(input,'id owner issuer reviewer place until reviewMinutes paths witnesses onExpiry')
 const c=clone(input),version=digest(c)
 check([c.id,c.owner,c.issuer,c.reviewer,c.place].every(text)&&nat(c.until)&&nat(c.reviewMinutes))
 check(c.onExpiry===undefined||text(c.onExpiry))
 check(Array.isArray(c.paths)&&c.paths.length>0&&new Set(c.paths.map(p=>p?.id)).size===c.paths.length)
 const paths=new Map()
 for(const p of c.paths){
  shape(p,'id minutes item units reputation points next')
  check(text(p.id)&&nat(p.minutes)&&p.minutes>0&&nat(p.reputation)&&nat(p.points))
  check(p.item===undefined?p.units===undefined:text(p.item)&&nat(p.units)&&p.units>0)
  check(p.next===undefined||text(p.next))
  paths.set(p.id,p)
 }
 check(Array.isArray(c.witnesses)&&new Set(c.witnesses.map(w=>w?.actor)).size===c.witnesses.length)
 for(const w of c.witnesses){
  shape(w,'actor required')
  check(text(w.actor)&&typeof w.required==='boolean'&&w.actor!==c.owner)
 }
 function bind(e,{authorize,physical,credit}){
  const s=scope(e)
  check(!e.inTransaction&&s.every(text)&&typeof authorize==='function'&&typeof credit==='function','EVENT_BIND')
  const current=()=>check(s.every((v,i)=>scope(e)[i]===v),'EVENT_SCOPE')
  const id=stableId(JSON.stringify(['quest-event',s,c.id,c.owner]))
  const now=()=>e.clock().ordinal()
  function read(){
   current()
   const x=get(e,events,id)
   if(!x)return null
   check(x.version===version,'EVENT_VERSION')
   check(e.rows(tasks)[id]?.values.status===x.status,'EVENT_STATE')
   return clone(x)
  }
  const trace=n=>{
   const x=read()
   check(x&&nat(n)&&n>0&&n<=x.count,'EVENT_ATTEMPT')
   const a=get(e,attempts,attemptId(id,n))
   check(a?.event===id&&a.number===n,'EVENT_ATTEMPT')
   return clone(a)
  }
  const update=x=>put(e,events,id,x)
  function end(x,status,reason,at){
   x.status=status;x.reason=reason;x.closed=at
   if(status==='expired')x.next=c.onExpiry??null
   e.set([tasks,id,'status',[]],status)
   update(x)
  }
  read()
  if(!hooks.has(e))hooks.set(e,new Map())
  const listeners=hooks.get(e)
  if(!listeners.has(id)){
   // The handler reads the live row, including after a transaction rollback.
   const close=(_from,to)=>{
    if(_from>=c.until||to<c.until||!s.every((v,i)=>scope(e)[i]===v))return []
    const x=read()
    if(x&&open(x.status)){
     const last=x.count?trace(x.count):null
     end(x,'expired',x.status==='offered'?'unanswered':!last?'untried':last.failed?'missed':'unsubmitted',c.until)
    }
    return []
   }
   listeners.set(id,version);e.clockListeners.push(close)
  }
  check(listeners.get(id)===version,'EVENT_VERSION')
  function attest(actor,cmd,extra={}){
   check(text(cmd.proof)&&authorize({actor,command:clone(cmd),owner:c.owner,issuer:c.issuer,place:c.place,now:now(),...clone(extra)})===true,'EVENT_DENIED')
  }
  // Called by a trusted pool's onPick, which is already in a transaction.
  function offer(owner,proof){
   current()
   check(e.inTransaction&&e.activeOperation&&owner===c.owner&&!read()&&!e.rows(tasks)[id],'EVENT_OFFER')
   check(now()<c.until,'EVENT_CLOSED')
   attest(owner,{action:'offer',proof})
   for(const t of [events,attempts])if(!e.data.schema[t])e.registerTable(t,[{key:'state',type:'JSON',read_only:true}])
   e.newRecord(tasks,{status:'offered',actor_ref:owner,repeatable:false,requirements:{},rewards:[],times_completed:0},id)
   e.newRecord(events,{state:{version,status:'offered',owner,issuer:c.issuer,place:c.place,offered:now(),until:c.until,source:proof,
    count:0,claimed:false,next:null,followed:false}},id)
   return {offered:id}
  }
  function pay(kind,amount,x){
   if(amount)check(credit({kind,amount,owner:c.owner,issuer:c.issuer,event:id,attempt:x.count,path:x.path})===true,'EVENT_CREDIT')
  }
  function run(actor,v){
   const x=read(),k=v.action
   check(x&&text(actor),'EVENT_UNKNOWN')
   const owner=()=>check(actor===c.owner,'EVENT_OWNER')
   const simple=()=>shape(v,'action proof')
   if(k==='claim'||k==='follow'){
    owner();simple()
    if(k==='claim'){
     check(x.status==='completed'&&!x.claimed&&x.points>0,'EVENT_CLAIM')
     attest(actor,v,{path:x.path});pay('points',x.points,x);x.claimed=true;x.claimedAt=now()
    }else{
     check(x.next&&!x.followed&&!open(x.status),'EVENT_FOLLOW')
     attest(actor,v,{next:x.next});x.followed=true;x.followedAt=now()
    }
   }else{
    check(open(x.status)&&now()<c.until,'EVENT_CLOSED')
    if(k==='decline'){
     owner();simple();attest(actor,v);end(x,'declined',x.status==='active'?'withdrawn':'refused',now())
     return x
    }
    if(k==='accept'){
     owner();simple();check(x.status==='offered','EVENT_STATE');attest(actor,v)
     applyEventQuest(e,id,actor,'QUEST_ACCEPT');x.status='active';x.accepted=now();x.acceptance=v.proof
    }else{
     check(x.status==='active','EVENT_STATE')
     if(k==='attempt'){
      owner();shape(v,'action path proof replace')
      const p=paths.get(v.path),start=now()
      check(p&&start+p.minutes+c.reviewMinutes<c.until,'EVENT_WINDOW')
      check((v.replace??0)===x.count,'EVENT_REPLACE')
      attest(actor,v,{finish:start+p.minutes,previous:x.count})
      const a={event:id,number:x.count+1,path:p.id,start,place:c.place,proof:v.proof,failed:false,observations:[],operation:e.activeOperation}
      if(p.item){
       check(physical?.useForEvent,'EVENT_ITEM')
       const before=physical.read(p.item)
       physical.useForEvent(e,p.item,actor,v.proof)
       const after=physical.read(p.item)
       check(after.sequence===before.sequence+1&&before.remaining-after.remaining===p.units,'EVENT_COST')
       a.use={ref:p.item,before:before.remaining,after:after.remaining,sequence:after.sequence,loan:before.loan??null}
      }else e.tick(p.minutes)
      check(now()===start+p.minutes,'EVENT_COST')
      a.finish=now();x.count=a.number
      e.newRecord(attempts,{state:a},attemptId(id,x.count))
     }else{
      check(v.attempt===x.count&&x.count>0,'EVENT_ATTEMPT')
      const a=trace(x.count),p=paths.get(a.path)
      check(!a.failed,'EVENT_FAILED')
      if(k==='witness'||k==='retract'){
       const w=c.witnesses.find(r=>r.actor===actor),old=a.observations.find(o=>o.actor===actor)
       check(w,'EVENT_WITNESS')
       if(k==='retract'){
        shape(v,'action attempt proof');check(old&&!old.retracted,'EVENT_WITNESS')
        attest(actor,v,{attempt:a});old.retracted=true;old.withdrawal=v.proof;old.withdrawnAt=now()
        if(w.required)a.failed=true
       }else{
        shape(v,'action attempt proof seen met')
        check(!old&&typeof v.seen==='boolean'&&typeof v.met==='boolean','EVENT_WITNESS')
        attest(actor,v,{attempt:a});a.observations.push({actor,seen:v.seen,met:v.met,proof:v.proof,at:now()})
        if(w.required&&!(v.seen&&v.met))a.failed=true
       }
       put(e,attempts,attemptId(id,x.count),a)
      }else{
       check(k==='submit'&&actor===c.reviewer,'EVENT_REVIEWER')
       shape(v,'action attempt proof')
       check(c.witnesses.every(w=>!w.required||a.observations.some(o=>o.actor===w.actor&&o.seen&&o.met&&!o.retracted)),'EVENT_EVIDENCE')
       check(now()+c.reviewMinutes<c.until,'EVENT_WINDOW')
       attest(actor,v,{attempt:a,finish:now()+c.reviewMinutes})
       if(c.reviewMinutes)e.tick(c.reviewMinutes)
       check(now()<c.until,'EVENT_WINDOW')
       attest(actor,v,{attempt:a,finish:now(),final:true})
       applyEventQuest(e,id,c.owner,'QUEST_SUBMIT')
       Object.assign(x,{path:p.id,reviewer:actor,receipt:v.proof,closed:now(),status:'completed',points:p.points,reputation:p.reputation,next:p.next??null})
       pay('reputation',p.reputation,x)
      }
     }
    }
   }
   update(x)
   return clone(x)
  }
  function execute(op,revision,actor,command){
   current()
   check(!e.inTransaction&&text(op),'EVENT_CONTEXT')
   const v=clone(command)
   return e.transaction(op,{id,version,revision,actor,v},()=>{
    check(revision===e.data.runtime.revision,'EVENT_STALE')
    return run(actor,v)
   })
  }
  return Object.freeze({id,offer,execute,read,trace,readData:questEventDataReader(e)})
 }
 return Object.freeze({bind,version})
}
export function questEventDiagnostics(data){
 try{
  const rows=Object.values(data.tables[events]??{}).map(r=>r.values.state)
  return {stage:rows.length?'available':'empty',code:'EVENT_SUMMARY',tasks:rows.length,
   active:rows.filter(x=>open(x.status)).length,completed:rows.filter(x=>x.status==='completed').length,
   claimed:rows.filter(x=>x.claimed).length,attempts:Object.keys(data.tables[attempts]??{}).length}
 }catch{return {stage:'error',code:'EVENT_DIAGNOSTIC'}}
}
export const questEventDataReader=(e,reader)=>async()=>({...await reader?.(),questEvents:questEventDiagnostics(e.data)})

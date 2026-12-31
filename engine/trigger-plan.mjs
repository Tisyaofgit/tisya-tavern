import {appendIndex} from './service-batch.mjs'
import {Timeline,phase,timePoint} from './timeline.mjs'
import {affinity,decide} from './condition-engine.mjs'

// The queue carries references to declared rules, never executable effects or
// stale snapshots of a character. Saved cooldowns use absolute world minutes.
const valid=n=>Number.isSafeInteger(n)&&n>=0
const fault=()=>{throw Object.assign(Error('未完成排程不完整，暂停结算'),{code:'FLOW_DATA'})}
export function checkPlan(cfg,plan,now){
 if(plan===undefined)return
 if(!plan||!valid(plan.serial)||!Array.isArray(plan.jobs)||plan.jobs.length>512||!plan.until||typeof plan.until!=='object'||Array.isArray(plan.until))fault()
 const seen=new Set(),single=new Set()
 for(const [key,at] of Object.entries(plan.until))if(!Object.hasOwn(cfg.triggers,key)||!valid(at))fault()
 for(const j of plan.jobs){
  if(!j||!Object.hasOwn(cfg.triggers,j.rule)||!valid(j.at)||j.at<now||!valid(j.id)||!j.id||j.id>plan.serial||seen.has(j.id))fault()
  const t=cfg.triggers[j.rule]
  if(!valid(j.left)||!j.left||j.left>(t.count??1)||!valid(j.tries)||j.tries>(t.retries??0))fault()
  if(t.once){
   if(single.has(j.rule))fault()
   single.add(j.rule)
  }
  if(!t.delay&&!t.every&&!t.retry)fault()
  seen.add(j.id)
 }
}
export function clockFacts(elapsed,round){
 const minute=elapsed%1440
 return {elapsed,minute,hour:Math.floor(minute/60),day:Math.floor(elapsed/1440)+1,...(round!=null?{round}:{})}
}
export function runTriggers(rows,flow,ctx,source,minutes,finish,run,canRun,notes,refresh=()=>{}){
 const from=ctx.clock.elapsed,end=timePoint(from+minutes)
 const q=new Timeline(from,{capacity:513,limit:2048})
 const plan=flow.plan??{serial:0,jobs:[],until:{}}
 const catalogue=new Map(),index=new Map(),waiting=new Map(),exclusive=new Set()
 let fired=0,skipped=0,retried=0,cancelled=0
 for(const [order,[rule,t]] of rows.entries()){
  catalogue.set(rule,{t,order})
  for(const k of new Set(t.on))appendIndex(index,k,rule)
 }
 function push(job){
  const {t,order}=catalogue.get(job.rule)
  q.schedule({at:job.at,phase:phase.react,priority:t.priority??0,match:affinity(t.prefer,ctx)??0,order,
   key:String(job.id).padStart(16,'0'),job})
  if(t.once)waiting.set(job.rule,job.id)
 }
 const ranked=rows.some(([,t])=>t.prefer)
 function rescore(){
  if(!ranked)return
  for(const row of q.pending())if(row.job&&catalogue.get(row.job.rule).t.prefer)push(row.job)
 }
 function enqueue(key){
  for(const rule of index.get(key)||[]){
   const {t}=catalogue.get(rule)
   if(t.once&&(flow.done['after:'+rule]||waiting.has(rule))||plan.until[rule]>q.now||!decide(t.startWhen,ctx).value)continue
   push({id:timePoint(++plan.serial),at:timePoint(q.now+(t.delay??0)),rule,left:t.count??1,tries:0})
  }
 }
 for(const job of plan.jobs){
  if(catalogue.get(job.rule).t.cancelOn?.includes(source)){cancelled++;continue}
  push(job)
 }
 // Complete the primary action before its own triggers. Jobs already due
 // strictly earlier see neither its rewards nor its random outcomes.
 q.schedule({at:end,phase:phase.act,key:'source'})
 q.run(end,({job})=>{
  if(!job){finish();rescore();enqueue(source);return}
  const {rule}=job,{t}=catalogue.get(rule),id='after:'+rule
  const key=t.group?q.now+'#'+t.group:null
  if(t.once)waiting.delete(rule)
  if(key&&exclusive.has(key)||plan.until[rule]>q.now||t.once&&flow.done[id]){skipped++;return}
  if(!canRun(id,t)){
   if(job.tries<(t.retries??0)){
    retried++
    push({...job,tries:job.tries+1,at:q.now+t.retry})
    return
   }
   skipped++
  }else{
   if(key)exclusive.add(key)
   if(t.cooldown)plan.until[rule]=timePoint(q.now+t.cooldown)
   notes.push(t.title);run(id,t);fired++
   if(t.tags||t.pool)rescore()
   enqueue(id)
  }
  if(job.left>1)push({...job,at:q.now+t.every,left:job.left-1,tries:0})
 },(_,to)=>{
  ctx.clock=clockFacts(to,ctx.clock.round)
  ctx.stat.days=ctx.clock.day-1
  refresh()
 })
 plan.jobs=q.pending().map(x=>x.job)
 for(const [k,at] of Object.entries(plan.until))if(at<=end)delete plan.until[k]
 if(plan.jobs.length>512)fault()
 if(plan.jobs.length||Object.keys(plan.until).length)flow.plan=plan
 else delete flow.plan
 return {fired,skipped,retried,cancelled,pending:plan.jobs.length}
}

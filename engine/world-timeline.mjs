import {Timeline,phase,timePoint} from './timeline.mjs'
import {advanceAttitudes} from './relation-attitudes.mjs'
import {itineraryQueue} from './itineraries.mjs'
import {advanceOffstage} from './offstage-life.mjs'
import {matrixRecordIndex} from './prompt-boundary.mjs'
import {fail} from './common.mjs'

const jobs='X_SCHEDULES',effects='X_EFFECT_INSTANCES',cycles='X_RESOURCE_CYCLES'
const calendarFields=['year','season','month','day','hour','minute']
const scopeKeys=[['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']]
function aggregate(total,next){
 if(!total)return next
 for(const [k,v] of Object.entries(next)){
  if(typeof v==='number'){
   total[k]=['actors','skipped_player','skipped_present'].includes(k)?Math.max(total[k]||0,v):(total[k]||0)+v
  }else if(v&&typeof v==='object')total[k]=aggregate(total[k],v)
 }
 return total
}
function period(n,code){
 if(!Number.isSafeInteger(n)||n<=0)fail(code,'周期必须为正整数分钟')
 return n
}
// Matrix records own deadlines. Index each active job once, then reschedule
// only rows touched by the current command, including jobs spawned by effects.
function tick(e,clock,minutes){
 const start=clock.ordinal(),q=new Timeline(start),scope=e.data.runtime.scope,meta=matrixRecordIndex(e.data)
 const travel=itineraryQueue(e,meta)
 const selected=e.data.runtime.calendar_record_id,dirty=new Map(),balances=new Set(),expired=[],completed=[],executed=[],attitudes=[]
 let summary,extend
 const visible=(t,id,v)=>{
  const m=meta.get(t+'#'+id)||{}
  return m.record_status!=='废弃'&&!v.deleted&&!scopeKeys.some(([k,f])=>scope[k]&&[m[f],v[f]].some(x=>x&&x!=='GLOBAL'&&x!==scope[k]))
 }
 const set=(t,id,k,n)=>e.set([t,id,k,[]],n)
 function refresh(t,id,field){
  const v=e.rows(t)[id]?.values,key=JSON.stringify([t,id,field])
  q.cancel(key)
  if(!v||!visible(t,id,v)){if(t===jobs)travel.release(id);return}
  const schedule=(at,p,priority=0)=>q.schedule({key,t,id,field,at:Math.max(q.now,timePoint(at)),phase:p,priority})
  if(field){
   const r=e.rows(t)[id]
   if(r.states[field]!=='known'||!Array.isArray(v[field]))return
   let first=Infinity,changed=false
   const tags=v[field].map(tag=>{
    if(tag.expires_at==null&&tag.duration!=null){
     tag={...tag,expires_at:q.now+clock.duration(String(tag.duration)+(tag.unit??'m'))}
     changed=true
    }
    if(tag.expires_at!=null)first=Math.min(first,timePoint(tag.expires_at))
    return tag
   })
   if(changed)set(t,id,field,tags)
   if(first!==Infinity)schedule(first,phase.expire)
  }else if(t===cycles){
   if(v.enabled&&v.next_at!=null)balances.add(id)
   else balances.delete(id)
  }else if(t===jobs){
   const when=travel.index(id,v)
   if(when!==false&&v.enabled===true&&v.next_at!=null)schedule(v.next_at,when??phase.act,v.priority??0)
  }
  else if(t===effects&&v.status==='active'){
   const cfg=e.record('X_EFFECT_TYPES',v.effect_ref).values
   if(cfg.interval_minutes!=null)period(cfg.interval_minutes,'EFFECT_INTERVAL')
   if(cfg.interval_minutes!=null&&v.next_tick_at!=null&&v.next_tick_at<v.expires_at)schedule(v.next_tick_at,phase.refresh,cfg.priority??0)
   else if(v.expires_at!=null)schedule(v.expires_at,phase.expire,cfg.priority??0)
  }
 }
 function flush(){
  for(const args of dirty.values())refresh(...args)
  dirty.clear()
 }
 function replenish(at){
  // Between two observable boundaries a whole run of passive regen is one write.
  for(const id of balances){
   const v=e.rows(cycles)[id].values
   if(v.next_at>at||!v.enabled)continue
   const step=period(v.interval_minutes,'RESOURCE_INTERVAL')
   if(![v.quantity,v.regeneration,v.capacity].every(Number.isFinite))fail('RESOURCE_PARAMETERS','资源周期参数缺失')
   const n=Math.floor((at-timePoint(v.next_at))/step)+1
   set(cycles,id,'quantity',Math.min(v.capacity,v.quantity+n*v.regeneration))
   set(cycles,id,'next_at',timePoint(v.next_at+n*step))
  }
 }
 function advance(from,to){
  clock.setOrdinal(to)
  if(selected){
   for(const k of calendarFields)if(k in clock.c&&clock.c[k]!==e.rows('X_WORLD_CLOCKS')[selected].values[k])set('X_WORLD_CLOCKS',selected,k,clock.c[k])
   delete e.data.runtime.calendar
  }else e.data.runtime.calendar={...clock.c}
  replenish(to)
  attitudes.push(...advanceAttitudes(e,from,to))
  summary=aggregate(summary,advanceOffstage(e,from,to))
  for(const listen of e.clockListeners)completed.push(...listen(from,to))
  flush()
 }
 function dispatch({t,id,field,phase:p},extra){
  extend=extra
  const v=e.rows(t)[id].values
  if(field){
   const after=v[field].filter(tag=>{
    if(tag.expires_at==null||tag.expires_at>q.now)return true
    expired.push(tag.name);return false
   })
   set(t,id,field,after)
  }else if(t===jobs&&p!==phase.act){
   travel.dispatch(id,q.now)
  }else if(t===jobs){
   const at=v.next_at,args=v.arguments??{}
   if(v.interval_minutes==null)set(t,id,'enabled',false)
   else set(t,id,'next_at',timePoint(at+period(v.interval_minutes,'SCHEDULE_INTERVAL')))
   if(!v.condition||e.expression(v.condition,args)){
    const result=e.action(v.action_ref,args,'schedule:'+id+':'+at)
    if(!e.inTransaction&&result?.status==='FAILED')fail(result.error?.code??'SCHEDULE_ACTION',result.error?.message??'日程执行失败')
    executed.push(result)
   }
  }else{
   const cfg=e.record('X_EFFECT_TYPES',v.effect_ref).values,ending=p===phase.expire
   if(ending){set(t,id,'status','expired');completed.push(id)}
   else set(t,id,'next_tick_at',timePoint(v.next_tick_at+cfg.interval_minutes))
   for(let i=0;i<(v.stacks||1);i++)e.effects((ending?cfg.on_expire:cfg.on_tick)??[],{actor:v.subject})
  }
  flush()
  extend=null
 }
 e.timeline={
  busy:travel.busy,
  touch(t,id,k,type){
   if(type!=='TAGS'&&t!==jobs&&t!==effects&&t!==cycles)return
   const args=[t,id,type==='TAGS'?k:null]
   dirty.set(JSON.stringify(args),args)
  },
  spend(n){
   if(!extend)fail('TIME_REENTRY','时间观察中不能再次推进')
   extend(n)
   return {elapsed_minutes:n,time:clock.text(),deferred:true}
  }
 }
 try{
  for(const t of [jobs,cycles,effects])for(const id of Object.keys(e.rows(t)))refresh(t,id,null)
  for(const [t,s] of Object.entries(e.data.schema))for(const f of s.fields)if(f.type==='TAGS'){
   for(const id of Object.keys(e.rows(t)))refresh(t,id,f.key)
  }
  replenish(start);flush()
  const end=q.run(start+minutes,dispatch,advance)
  e.cache.clear()
  return {elapsed_minutes:end-start,time:clock.text(),expired,scheduled_actions:executed,expired_effect_instances:completed,attitude_changes:attitudes,
   offstage:summary??advanceOffstage(e,start,end),timing:{boundaries:q.processed,pending:q.size,...(Object.values(travel.stats).some(Boolean)?{itineraries:travel.stats}:{})}}
 }finally{delete e.timeline}
}
export function advanceWorld(e,delta){
 const clock=e.clock(),n=clock.duration(delta)
 if(n<0)fail('OFFSTAGE_TIME_REVERSE','场外时间回退须恢复对应楼层存档')
 if(e.timeline)return e.timeline.spend(n)
 if(e.inTransaction)return tick(e,clock,n)
 const snapshot=JSON.stringify(e.data)
 try{return tick(e,clock,n)}
 catch(error){e.data=JSON.parse(snapshot);e.cache.clear();throw error}
}

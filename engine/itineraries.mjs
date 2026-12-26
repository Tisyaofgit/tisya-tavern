// R04. Activity rows own progress, entities own location and X_SCHEDULES
// owns the next boundary. Only the trusted world adapter supplies live grants.
import {digest,stableId,fail} from './common.mjs'
import {phase,timePoint} from './timeline.mjs'
import {validateCondition} from './condition-engine.mjs'
import {knowledgeConditionValue as truth} from './knowledge-retrieval.mjs'
import {matrixRecordIndex,matrixRecordVisible} from './prompt-boundary.mjs'
import {characterOrigin} from './character-identity.mjs'
import {settleBalances} from './settlement.mjs'
import {offstageEligible,routineTime} from './offstage-life.mjs'

const tasks='X_SCHEDULES',life='T_DYN_ACTIVITIES_LIFELINES',entities='T_SYS_ENTITIES'
const places='T_STATIC_PLACES',links='T_STATIC_PLACE_LINKS',cycles='X_RESOURCE_CYCLES'
const dossier='T_CHAR_DOSSIER',inventory='T_DYN_HOLDINGS_INVENTORY'
const bindings=new WeakMap(),trigger='offstage-itinerary'
const dims=['world_ref','session_ref','branch_ref']
const scope=e=>dims.map(k=>e.data.runtime.scope[k])
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=256&&!Object.hasOwn(Object.prototype,x)
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype
const shape=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k))
const check=(ok,code='ITINERARY_RULE')=>{if(!ok)fail(code,'离场排期、原据或现场授权不完整')}
const get=(e,t,id,k)=>{const row=e.rows(t)[id];return row?.states?.[k]==='known'?row.values[k]:undefined}
const set=(e,t,id,k,v)=>e.set([t,id,k,[]],v)
const occupies=step=>['arrive','begin','finish'].includes(step)
const order={finish:phase.act+1,arrive:phase.act+2,depart:phase.act+3,begin:phase.act+4}
const slot=(plan,kind)=>kind==='actor'?plan.actor:plan.station
const idFor=(s,a)=>stableId(['itinerary',s,a])

function duration(e,p){
 const unit=get(e,links,p.link,'duration_unit'),n=get(e,links,p.link,'duration')
 const suffix={day:'d',hour:'h',minute:'m',tick:'t'}[get(e,'M_UNITS',unit,'time_component')]
 check(get(e,'M_UNITS',unit,'dimension')==='time'&&typeof suffix==='string'&&Number.isFinite(n)&&n>0,'ITINERARY_ROUTE')
 const minutes=e.clock().duration(String(n)+suffix)
 check(minutes>0,'ITINERARY_ROUTE')
 return minutes
}
function home(e,p){
 const actor=characterOrigin(e.data,p.actor,(t,id,k)=>get(e,t,id,k))
 check(actor?.originId&&get(e,'M_FIELD_REFERENCES',actor.originId,'resolution_status')==='resolved','ITINERARY_SOURCE')
 return actor.dossierId
}
function valid(e,p,meta){
 const view={...e.data.runtime.scope,audience:'author'}
 const visible=(t,id)=>text(id)&&matrixRecordVisible(e.data,t,id,view,meta)
 if(!visible(life,p.activity)||!visible(entities,p.actor)||!visible(links,p.link)||
  !visible(places,p.origin)||!visible(places,p.destination)||!visible('M_UNITS',get(e,links,p.link,'duration_unit')))return false
 if(get(e,life,p.activity,'subject_ref')!==p.actor||get(e,links,p.link,'from_place_ref')!==p.origin||
    get(e,links,p.link,'to_place_ref')!==p.destination)return false
 if(!visible(dossier,home(e,p)))return false
 if(p.cargo&&(!visible(inventory,p.cargo)||e.rows(inventory)[p.cargo].values.holding_end))return false
 if(p.cost){
  const row=e.rows(cycles)[p.cost.cycle],m=meta.get(cycles+'#'+p.cost.cycle)
  if(!row||m?.record_status==='废弃'||row.values.deleted||get(e,cycles,p.cost.cycle,'location_ref')!==p.destination||
    ['scope_world_id','scope_session_id','scope_branch_id'].some((k,i)=>m?.[k]&&!['GLOBAL',view[dims[i]]].includes(m[k])))return false
 }
 return true
}
function checked(raw,registry){
 const p=structuredClone(raw)
 const names=['actor','activity','origin','destination','link','station']
 check(shape(p,[...names,'depart','opens','closes','minutes','priority','cost','when','cargo'])&&names.every(k=>text(p[k]))&&p.origin!==p.destination)
 for(const k of ['depart','opens','closes','minutes'])timePoint(p[k])
 check(p.opens<p.closes&&p.depart<p.closes&&p.minutes>0&&Number.isSafeInteger(p.priority??0))
 if(Object.hasOwn(p,'cargo'))check(text(p.cargo)&&p.cargo!==p.actor)
 if(Object.hasOwn(p,'cost'))check(shape(p.cost,['cycle','units'])&&text(p.cost.cycle)&&Number.isSafeInteger(p.cost.units)&&p.cost.units>0)
 if(Object.hasOwn(p,'when'))validateCondition(p.when,registry)
 return p
}

// A stable activity is one occurrence, even across different surfaces.
// Rebind the same approved plan and the current observer after loading a save.
export function bindItineraries(e,{plans,observe,registry={}}){
 const s=scope(e),rows=new Map()
 check(s.every(text)&&Array.isArray(plans)&&plans.length>0&&typeof observe==='function')
 for(const raw of plans){
  const plan=checked(raw,registry),key=idFor(s,plan.activity)
  check(!rows.has(key))
  rows.set(key,{plan,signature:digest([s,plan,home(e,plan)]),observe})
 }
 const current=()=>s.every((x,i)=>x===scope(e)[i])&&bindings.get(e)===rows
 bindings.set(e,rows)
 function register(){
  check(current()&&e.inTransaction&&!e.timeline,'ITINERARY_BIND')
  const meta=matrixRecordIndex(e.data)
  let created=0
  for(const [key,{plan:p,signature}] of rows){
   const old=e.rows(tasks)[key]
   if(old){check(old.values.trigger===trigger&&old.values.arguments?.signature===signature,'ITINERARY_CONFLICT');continue}
   check(valid(e,p,meta)&&get(e,life,p.activity,'status')==='计划'&&get(e,dossier,home(e,p),'current_location_ref')===p.origin,'ITINERARY_SOURCE')
   check(p.depart>=e.clock().ordinal(),'ITINERARY_LATE')
   duration(e,p)
   e.newRecord(tasks,{name:'离场排期',trigger,enabled:true,next_at:p.depart,priority:p.priority??0,
    arguments:{signature,step:'depart',at:p.depart,scope:s}},key)
   created++
  }
  return {created}
 }
 return Object.freeze({register,close(){if(current())bindings.delete(e)}})
}

export function itineraryQueue(e,meta){
 // This index lasts for one advance only, including all intermediate minutes.
 const active=new Map(),by={actor:new Map(),station:new Map()}
 const stats={departed:0,arrived:0,started:0,completed:0,stopped:0}
 const release=id=>{
  const p=active.get(id);if(!p)return
  for(const kind of ['actor','station'])if(by[kind].get(slot(p,kind))===id)by[kind].delete(slot(p,kind))
  active.delete(id)
 }
 function index(id,v){
  release(id)
  if(v?.trigger!==trigger||!v.enabled)return
  const a=v.arguments
  check(Array.isArray(a?.scope)&&a.scope.length===3,'ITINERARY_SCOPE')
  if(!a.scope.every((x,i)=>x===scope(e)[i]))return false
  const row=bindings.get(e)?.get(id)
  check(row&&row.signature===a.signature,'ITINERARY_BIND')
  const p=row.plan
  check(Object.hasOwn(order,a.step)&&a.at===v.next_at&&v.priority===(p.priority??0)&&v.interval_minutes==null&&v.next_at!=null)
  if(occupies(a.step)){
   active.set(id,p)
   for(const kind of a.step==='finish'?['actor','station']:['actor']){
    const key=slot(p,kind)
    check(!by[kind].has(key),'ITINERARY_CONFLICT')
    by[kind].set(key,id)
   }
  }
  return order[a.step]
 }
 function dispatch(id,now){
  const a=e.record(tasks,id).values.arguments,row=bindings.get(e)?.get(id)
  check(row&&row.signature===a.signature,'ITINERARY_BIND')
  const {plan:p,observe}=row,{step}=a
  const write=(k,v)=>set(e,life,p.activity,k,v)
  const mark=(field,t)=>routineTime(e,p.activity,field,timePoint(t))
  function end(done){
   set(e,tasks,id,'enabled',false)
   set(e,tasks,id,'arguments',{...a,step:done?'done':'stopped'})
   if(done){
    write('status','完成');write('progress',100);stats.completed++
   }else{
    if(get(e,life,p.activity,'status')!=='取消')write('status','等待')
    stats.stopped++
   }
   mark('advanced_to',now)
  }
  function next(nextStep,at){
   set(e,tasks,id,'arguments',{...a,step:nextStep,at})
   set(e,tasks,id,'next_at',timePoint(at))
  }
  check(valid(e,p,meta)&&digest([scope(e),p,home(e,p)])===row.signature,'ITINERARY_SOURCE')
  check(get(e,tasks,id,'next_at')===now,'ITINERARY_LATE')
  const state=get(e,life,p.activity,'status')
  if(state==='取消')return end(false)
  check(state===(step==='depart'?'计划':'进行'),'ITINERARY_CONFLICT')
  const place=['depart','arrive'].includes(step)?p.origin:p.destination
  if(!offstageEligible(e,p.actor)||get(e,dossier,home(e,p),'current_location_ref')!==place)return end(false)
  if(p.cargo&&(get(e,inventory,p.cargo,'container_ref')!==p.actor||get(e,inventory,p.cargo,'location_ref')!==place))return end(false)
  if(step==='arrive'){
   set(e,dossier,home(e,p),'current_location_ref',p.destination)
   e.set([entities,p.actor,'place_ref',[]],p.destination,'derived')
   if(p.cargo)set(e,inventory,p.cargo,'location_ref',p.destination)
   write('location_ref',p.destination);mark('advanced_to',now);stats.arrived++
   next('begin',Math.max(now,p.opens));return
  }
  if(step==='depart'&&(by.actor.has(p.actor)||now!==p.depart))return end(false)
  if(step==='begin'&&(timePoint(now+p.minutes)>p.closes||by.station.has(p.station)))return end(false)
  const facts=observe(Object.freeze({activity:p.activity,actor:p.actor,link:p.link,station:p.station,step,now}))
  if(!plain(facts)||facts.allowed!==true||facts.revoked!==false||p.when&&truth(p.when,facts)!==true)return end(false)
  if(step==='depart'){
   if(!Number.isSafeInteger(facts.delay)||facts.delay<0)return end(false)
   const arrival=timePoint(now+duration(e,p)+facts.delay)
   write('status','进行');write('location_ref',p.origin)
   mark('start_time',now);mark('expected_end',Math.max(arrival,p.opens)+p.minutes)
   next('arrive',arrival);stats.departed++;return
  }
  if(step==='begin'){
   next('finish',now+p.minutes);stats.started++;mark('advanced_to',now);return
  }
  check(step==='finish'&&now<=p.closes)
  if(p.cost){
   const {cycle,units}=p.cost,stock=get(e,cycles,cycle,'quantity'),limit=get(e,cycles,cycle,'capacity')
   if(!Number.isSafeInteger(stock)||stock<units||!Number.isSafeInteger(limit)||stock>limit)return end(false)
   const result=settleBalances({stock},{stock:limit},[{key:'stock',kind:'cost',value:units}])
   set(e,cycles,cycle,'quantity',result.values.stock)
  }
  if(p.cargo)e.set([inventory,p.cargo,'container_ref',[]],null,'cleared')
  end(true)
 }
 return {index,release,dispatch,stats,busy:actor=>by.actor.has(actor)}
}

// The host owns serialization and CAS. No caller-supplied operations, amounts,
// callbacks or clock readings are taken from a surface's submitted intent.
export function openItinerarySession({frame,plans,observe,registry},context,commit){
 const fixed=structuredClone(plans),owner=context(),identity=frame()
 check(owner&&typeof observe==='function'&&Array.isArray(fixed))
 const keys=[...dims,'actor','purpose','epoch']
 const base=Object.fromEntries(keys.map(k=>[k,identity[k]]))
 check(keys.every(k=>text(base[k])))
 let closed=false
 const assertCurrent=()=>{
  const f=frame()
  check(!closed&&owner===context()&&keys.every(k=>f?.[k]===base[k])&&
   f.allowed===true&&f.revoked===false,'ITINERARY_STALE')
 }
 async function advance(input){
  try{
   assertCurrent()
   check(shape(input,['source','from','to','revision','contextKey']))
   const {source,from,to,revision,contextKey}=input
   check(text(source)&&timePoint(to)>timePoint(from)&&Number.isSafeInteger(revision)&&revision>=0&&text(contextKey))
   const operationId='itinerary:'+digest([...dims.map(k=>base[k]),source])
   const patch={operationId,contextKey,expectedRevision:revision,
    source:{kind:'itinerary',terms:digest([fixed,from,to])}}
   const saved=await commit(patch,assertCurrent,e=>{
    check(scope(e).every((x,i)=>x===base[dims[i]])&&e.clock().ordinal()===from,'ITINERARY_STALE')
    const binding=bindItineraries(e,{plans:fixed,observe,registry})
    binding.register()
    const result=e.tick(to-from)
    return {elapsed:result.elapsed_minutes,...result.timing.itineraries}
   })
   assertCurrent()
   return {status:saved.receipt.replayed?'replay':'committed',timing:saved.receipt.result.timing}
  }catch(error){
   if(['SAVE_CONFLICT','CHAT_CHANGED','ITINERARY_STALE'].includes(error.code))return {status:'stale'}
   if(['OPERATION_CONFLICT','OPERATION_DETACHED','ITINERARY_CONFLICT'].includes(error.code))return {status:'conflict'}
   if(error.databaseCommitReceipt)return {status:'unavailable'}
   return {status:'blocked'}
  }
 }
 return Object.freeze({advance,close(){closed=true}})
}

export function itinerarySummary(state){
 const result={stage:'empty',code:'ITINERARY_EMPTY',scheduled:0,occupied:0,completed:0,stopped:0}
 try{
  for(const row of Object.values(state?.tables?.[tasks]??{})){
   if(row?.values?.trigger!==trigger)continue
   const a=row.values.arguments
   check(Array.isArray(a?.scope)&&a.scope.length===3&&a.scope.every(text))
   if(!a.scope.every((x,i)=>x===state.runtime?.scope?.[dims[i]]))continue
   if(row.values.enabled===true){
    check(Object.hasOwn(order,a.step))
    result.scheduled++
    if(occupies(a.step))result.occupied++
   }else if(a.step==='done')result.completed++
   else if(a.step==='stopped')result.stopped++
   else check(false)
   result.stage='available';result.code='ITINERARY_AVAILABLE'
  }
  return result
 }catch{return {stage:'error',code:'ITINERARY_INVALID'}}
}

import {compileDuration,createDurationIndex} from './state-transitions.mjs'
import {digest,immutableValue} from './common.mjs'
import {pickFields as pick} from './service-batch.mjs'
import {workContract} from './parameter-registry.mjs'
export {createServiceEngine as createWorkspaceProgram} from './service-engine.mjs'

const {check,plain,name,list}=workContract


// One host-issued history, world and clock. Only a committed snapshot may
// feed the heap. All effects rejoin the ordinary parameter/program path.
export function bindDurationWorkspace({
 world,clock,version,slots,parameters={},bindings={},tasks=[],owner='RULE',
 current,permit,time,signal,limit
},host){
 const {history,origins,select,bindProgram,changeFeed}=host
 const valid=(ok,code='DURATION_BINDING')=>check(ok,code)
 valid(typeof version==='string'&&version.trim()&&name(owner)&&Array.isArray(slots)&&slots.length&&
  [current,permit,time].every(f=>typeof f==='function')&&Array.isArray(tasks))
 let closed=false,mark=null,snapshot=null
 const live=()=>!closed&&!signal?.aborted&&host.current()&&current()===true
 const guard=()=>valid(live(),'DURATION_STALE')
 const entries=new Map(),cells=new Map(),sources=new Set(),rows=new Map(),groups=new Map()
 const rowId=x=>JSON.stringify([x.tableId,x.recordId])
 const address=({tableId,recordId,field})=>JSON.stringify([tableId,recordId,field])
 for(const raw of slots){
  const {id,target,definition,registry,reads=[],facts=()=>({}),subject,source,generation,until=null,exclusive=null}=raw
  valid(name(id)&&!entries.has(id)&&!Object.hasOwn(parameters,id)&&list(reads)&&
   typeof facts==='function'&&raw.executor==='workspace'&&plain(target)&&
   Object.keys(target).every(k=>['tableId','recordId','field'].includes(k))&&
   [target.tableId,target.recordId,target.field].every(k=>typeof k==='string'&&k.trim()&&!Object.hasOwn(Object.prototype,k))&&
   target.tableId!=='X_EFFECT_INSTANCES'&&definition.clock===clock)
  const binding=immutableValue({world,history,clock,subject,source,generation,until},'DURATION_BINDING')
  const occurrence='duration.'+digest([world,clock,subject,source,generation,definition.key])
  const rule=compileDuration(definition,registry)
  const key=address(target)
  valid(!cells.has(key)&&!sources.has(occurrence),'DURATION_CONFLICT')
  const row=rowId(target)
  if(!rows.has(row))rows.set(row,[])
  rows.get(row).push(id)
  cells.set(key,id)
  sources.add(occurrence)
  valid(exclusive===null||name(exclusive))
  const group=exclusive===null?null:JSON.stringify([subject,exclusive])
  if(group){
   if(!groups.has(group))groups.set(group,[])
   groups.get(group).push(id)
  }
  entries.set(id,{id,rule,binding,occurrence,group,reads:[...reads],facts,target:{...target,optional:true}})
 }
 const external=Object.values(bindings)
 valid(external.every(x=>!cells.has(address(x)))&&tasks.every(t=>t.needs?.includes('boundary')))
 const lookup=id=>{valid(entries.has(id));return entries.get(id)}
 function frame(entry,value,now,values){
  const {id,rule,binding}=entry
  const view={binding,value,now,current:live,permit:mode=>permit(owner,id,mode==='plan'?'write':'read'),
   // The host verified both occurrence keys before admitting the event.
   receipt:()=>null,facts:()=>entry.facts(pick(entry.reads,k=>values[k]))}
  if(value){
   try{rule.resolve({...view,now:value.at})}
   catch(error){
    if(error.code!=='DURATION_BINDING')throw error
    // Only origins retained by the host after prefix rollback are eligible.
    for(const origin of origins()){
     try{
      view.value=rule.rebind({...view,binding:{...binding,history:origin},now:value.at},history)
      return view
     }catch(e){if(e.code!=='DURATION_BINDING')throw e}
    }
    throw error
   }
  }
  return view
 }
 const index=createDurationIndex({world,history,clock,current:live,permit:()=>live(),
  confirmed:r=>snapshot?.revision===r,read(id){
   const entry=lookup(id),{tableId,recordId,field}=entry.target
   valid(permit(owner,id,'read')===true,'DURATION_DENIED')
   const state=snapshot.state,row=state.tables[tableId]?.[recordId]
   const spec=state.schema[tableId]?.fields.find(x=>x.key===field)
   valid(['OBJECT','JSON'].includes(spec?.type)&&!spec.read_only&&row&&!row.formulas?.[field],'DURATION_SOURCE')
   const value=row.values[field]??null
   valid(value===null?['unset','cleared',undefined].includes(row.states?.[field]):row.states?.[field]==='known','DURATION_SOURCE')
   return {rule:entry.rule,frame:frame(entry,value,value?.at??0)}
  }
 })
 function confirmed(view,through){
  guard()
  valid(view?.state.runtime?.scope?.world_ref===world,'DURATION_BINDING')
  const at=changeFeed.cursor(view),delta=changeFeed.since(mark,view)
  valid(at?.token,'DURATION_SOURCE')
  snapshot=view
  try{
   if(!delta?.complete)index.restore({revision:at.revision,ids:[...entries.keys()]})
   else if(delta.revision!==delta.baseRevision){
    const ids=delta.fields.map(f=>cells.get(address(f))).filter(Boolean)
    for(const r of delta.records)if(r.kind!=='metadata')ids.push(...(rows.get(rowId(r))??[]))
    index.accept({revision:at.revision,baseRevision:delta.baseRevision,ids})
   }
   mark=at
   const due=index.peek(through)
   if(due)valid(permit(owner,due.id,'read')===true,'DURATION_DENIED')
   return due
  }finally{snapshot=null}
 }
 async function peek(through){
  guard()
  const result=await select(view=>({due:confirmed(view,through)}))
  guard()
  valid(result,'DURATION_SOURCE')
  if(result.due)valid(permit(owner,result.due.id,'read')===true,'DURATION_DENIED')
  return result.due
 }
 async function run(request){
  guard()
  const input=immutableValue(request,'DURATION_INVALID')
  const {id,event,now,to}=input,entry=lookup(id),next=to===undefined?null:lookup(to)
  valid(plain(event)&&Number.isSafeInteger(now)&&now>=0&&Object.keys(input).every(k=>['id','event','now','to'].includes(k)))
  if(next)valid(next!==entry&&event.type==='replace'&&Object.keys(event).every(k=>['type','ref'].includes(k)))
  const selected=next?[entry,next]:[entry],keys=selected.map(x=>x.id)
  const reads=[...new Set(selected.flatMap(x=>x.reads))]
  valid(reads.every(k=>Object.hasOwn(parameters,k)))
  let plan
  // Paused generations retain their place until they explicitly exit.
  // Check only the incoming subject's exclusion set. No global slot scan.
  const incoming=next??(event.type==='start'?entry:null)
  const peers=(groups.get(incoming?.group)??[]).filter(k=>!keys.includes(k))
  const linked=[...keys,...peers]
  const boundary={id:'boundary',owner,reads:[...linked,...reads],writes:keys,when:({values})=>{
   if(peers.some(k=>values[k]&&!values[k].end)){
    plan={status:'blocked'}
    return false
   }
   const [a,b]=selected.map(x=>frame(x,values[x.id],now,values))
   plan=next?entry.rule.replace(a,next.rule,b,event.ref):entry.rule.preview(a,event)
   return plan.status==='unknown'?null:plan.status==='ready'
  },run(){
   const plans=plan.plans??[plan]
   const edges=plans.map((x,i)=>({id:keys[i],edge:x.edge,end:x.value.end}))
   return {changes:Object.fromEntries(plans.map((x,i)=>[keys[i],x.value])),output:{edges},
    records:edges.filter(x=>x.edge).map(x=>({kind:'history',code:'DURATION_'+x.edge.toUpperCase(),count:1}))}
  }}
  const program=bindProgram({
   id:entry.occurrence,version:digest([version,selected.map(x=>[x.rule.identity,x.binding.until,x.group])]),owner,permit,limit,signal,
   current:()=>live()&&time(now)===true,
   parameters:{...parameters,...pick(linked,()=>({owner,check:x=>x===null||plain(x)}))},
   bindings:{...bindings,...pick(linked,k=>entries.get(k).target)},tasks:[boundary,...tasks]
  },{successor:next?.occurrence,inherited:host.inherited,admit(view){
   const due=confirmed(view,now)
   if(due&&(due.id!==id||event.type!=='wake'||due.wake.at!==now||due.wake.token!==event.ref))
    return {status:'due',...due}
   if(!due&&event.type==='wake')return {status:'stale'}
   return null
  }})
  try{
   const result=await program.run({intentRef:event.ref,input})
   return plan&&plan.status!=='ready'?plan:result
  }finally{program.close()}
 }
 // LIFE grants an interval for this clock. Each boundary is a separate
 // occurrence, including its required effects. Never advance another clock,
 // replay an earlier payment, or skip a blocked boundary to reach the end.
 const progress={batches:0,committed:0,replayed:0,blocked:0,limited:0,failures:0}
 let driving=false
 async function runDue(through,{limit=256}={}){
  guard()
  valid(Number.isSafeInteger(through)&&through>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=8192,'DURATION_RANGE')
  valid(!driving,'DURATION_BUSY')
  driving=true
  progress.batches++
  let committed=0,replayed=0
  const finish=status=>Object.freeze({status,committed,replayed})
  try{
   while(true){
    guard()
    valid(time(through)===true,'WORK_STALE')
    const due=await peek(through)
    guard()
    valid(time(through)===true,'WORK_STALE')
    if(!due)return finish('complete')
    if(committed+replayed>=limit){
     progress.limited++
     return finish('limited')
    }
    const {id,wake}=due
    const result=await run({id,now:wake.at,event:{type:'wake',ref:wake.token}})
    if(result.status==='committed'){
     committed++;progress.committed++
    }else if(result.status==='replay'){
     replayed++;progress.replayed++
    }else{
     progress.blocked++
     return finish(result.status)
    }
   }
  }catch(error){progress.failures++;throw error}
  finally{driving=false}
 }
 function close(){closed=true;mark=null;index.dispose()}
 return Object.freeze({peek,run,runDue,close,report:()=>({...index.report(),...progress})})
}

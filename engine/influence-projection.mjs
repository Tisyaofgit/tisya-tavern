// Read-only projection over authorized Matrix facts. The owner supplies scalar
// field bindings and current relationship memberships, never a second ledger.
import {fail,stable} from './common.mjs'
import {validKey} from './condition-engine.mjs'
import {compileInfluenceRules} from './factor-registry.mjs'
import {createDefinitionSlot} from './lifecycle.mjs'

const ref=x=>typeof x==='string'&&x.length>0&&x.length<=256&&x.trim()===x
const integer=x=>Number.isSafeInteger(x)&&x>=0
const check=(ok,code='INFLUENCE_BINDING')=>{if(!ok)fail(code,'影响规则绑定无效')}
const fields=(row,keys)=>row&&Object.getPrototypeOf(row)===Object.prototype&&Object.keys(row).every(k=>keys.includes(k))
const codes=new Set(['DEFINITION_STALE','DEFINITION_EMPTY','FACTOR_SHAPE','INFLUENCE_RULE','INFLUENCE_OPERATOR',
 'INFLUENCE_NUMBER','INFLUENCE_STEP','INFLUENCE_UNIT','INFLUENCE_OPERATION','INFLUENCE_BINDING','INFLUENCE_CONFLICT',
 'INFLUENCE_REVISION','INFLUENCE_SCOPE','INFLUENCE_UNBOUND','INFLUENCE_ERROR'])
export function safeInfluenceSummary(raw){
 const stage=['collecting','available','empty','unavailable','timeout','error'].includes(raw?.stage)?raw.stage:'unavailable'
 const result={stage}
 if(stage==='error')result.code=codes.has(raw?.code)?raw.code:'INFLUENCE_ERROR'
 if(stage==='available'||stage==='empty'){
  for(const field of ['generation','rules','targets','sources','evaluated','changed'])
   result[field]=integer(raw?.[field])?raw[field]:0
 }
 return result
}

// An address represents one field, not an entire object. Scope tokens include
// the rule and the kind of relationship so IDs from different spaces never mix.
function binding(row,source){
 const keys=source?['id','rule','unit','amount','step','targets','groups']:['id','rule','unit','base','groups']
 check(fields(row,keys)&&ref(row.id)&&validKey(row.rule)&&ref(row.unit))
 const edges=new Set()
 function link(kind,refs){
  check(Array.isArray(refs)&&refs.length<=4096)
  for(const id of refs){
   check(ref(id))
   edges.add(JSON.stringify([row.rule,kind,id]))
  }
 }
 if(source){
  check(validKey(row.step))
  if(Object.hasOwn(row,'targets'))link('field',row.targets)
 }else link('field',[row.id])
 if(Object.hasOwn(row,'groups'))link('group',row.groups)
 check(edges.size>0)
 const out={id:row.id,rule:row.rule,unit:row.unit,edges:[...edges].sort()}
 return source?{...out,step:row.step,amount:row.amount}:{...out,base:row.base}
}

function patch(rows,removed,source,program){
 check(Array.isArray(rows)&&Array.isArray(removed))
 const changes=new Map()
 for(const id of removed){check(ref(id));changes.set(id,null)}
 for(const row of rows){
  const item=binding(row,source)
  if(source)program.validateSource(item)
  else check(Number.isFinite(item.base),'INFLUENCE_NUMBER')
  if(changes.has(item.id))check(stable(changes.get(item.id))===stable(item),'INFLUENCE_CONFLICT')
  changes.set(item.id,item)
 }
 return changes
}
function index(){return {rows:new Map(),links:new Map()}}
function connect(links,item){
 for(const token of item.edges){
  if(!links.has(token))links.set(token,new Set())
  links.get(token).add(item.id)
 }
}
function apply(index,changes){
 for(const [id,next] of changes){
  for(const token of index.rows.get(id)?.edges??[]){
   const group=index.links.get(token)
   group.delete(id)
   if(!group.size)index.links.delete(token)
  }
  if(next){index.rows.set(id,next);connect(index.links,next)}
  else index.rows.delete(id)
 }
}
function members(links,edges,ids){
 for(const token of edges)for(const id of links.get(token)??[])ids.add(id)
}

// Validate and calculate against an overlay. Publish by touching only changed
// edges after all calculations and ownership checks have succeeded.
function prepare(program,previous,batch,revision,full=false){
 check(fields(batch,['fromRevision','targets','sources','removedTargets','removedSources']))
 const delta=Object.hasOwn(batch,'fromRevision')
 if(delta)check(!full&&previous&&previous.revision===batch.fromRevision&&revision>=batch.fromRevision,'INFLUENCE_REVISION')
 else check(!Object.hasOwn(batch,'removedTargets')&&!Object.hasOwn(batch,'removedSources'))
 const view=delta?previous:{targets:index(),sources:index(),values:new Map()}
 const targets=patch(batch.targets,batch.removedTargets??[],false,program)
 const sources=patch(batch.sources,batch.removedSources??[],true,program)
 if(delta&&revision===batch.fromRevision)check(!targets.size&&!sources.size,'INFLUENCE_REVISION')
 const dirty=new Set(targets.keys()),incoming=new Map(),values=new Map()
 for(const [id,source] of sources){
  members(view.targets.links,view.sources.rows.get(id)?.edges??[],dirty)
  if(source){
   members(view.targets.links,source.edges,dirty)
   connect(incoming,source)
  }
 }
 let changed=0
 for(const id of dirty){
  const target=targets.has(id)?targets.get(id):view.targets.rows.get(id)
  if(!target){
   if(view.values.has(id))changed++
   continue
  }
  const prior=new Set(),matches=new Set()
  members(view.sources.links,target.edges,prior)
  for(const key of prior)if(!sources.has(key))matches.add(key)
  members(incoming,target.edges,matches)
  const rows=Array.from(matches,key=>sources.get(key)??view.sources.rows.get(key))
  const value=program.resolve(target,rows)
  values.set(id,{value,unit:target.unit})
  const old=previous?.values.get(id)
  if(value!==old?.value||target.unit!==old?.unit)changed++
 }
 if(!delta&&previous)for(const id of previous.values.keys())if(!values.has(id))changed++
 return ()=>{
  apply(view.targets,targets)
  apply(view.sources,sources)
  for(const id of dirty){
   if(values.has(id))view.values.set(id,values.get(id))
   else view.values.delete(id)
  }
  return {...view,revision,evaluated:values.size,changed}
 }
}

const world=['world_ref','session_ref','branch_ref']
function stamp(frame){
 const keys=[...world,'actor','purpose','epoch']
 check(keys.every(key=>ref(frame?.[key])),'INFLUENCE_SCOPE')
 return Object.freeze(Object.fromEntries(keys.map(key=>[key,frame[key]])))
}

// Trusted selectors borrow the same verified Matrix view as the other panels.
// They must filter inputs before projecting. An epoch covers the viewer,
// permissions and history selection, including switches at the same revision.
export function createInfluenceReader(readPanelFacts,context,ready=null,changes=null){
 let epoch=0,latest=null,adopted=null
 // Only the assembler can supply a checked program. Its lifetime is the
 // visit, while listeners and value indexes belong to individual grants.
 function adopt(rules,program){
  const signature=stable(rules),owner=context()
  if(adopted?.signature===signature&&adopted.owner===owner)return false
  adopted={signature,program,owner}
  latest=null
  return true
 }
 function open({frame,project,permit}){
  check([frame,project,permit].every(f=>typeof f==='function'))
  const owner=context(),session=epoch,scope=stamp(frame())
  check(!!owner,'INFLUENCE_SCOPE')
  let closed=false,binding=null
  const current=()=>{
   if(closed||session!==epoch||owner!==context())return false
   const now=frame()
   return Object.keys(scope).every(key=>now?.[key]===scope[key])
  }
  const slot=createDefinitionSlot(current)
  let last=null
  async function inspect(work){
   const ticket={owner,stage:'collecting'}
   latest=last=ticket
   try{
    const result=await work()
    result.guard()
    const {program,view}=result.active
    Object.assign(ticket,{stage:view.values.size?'available':'empty',generation:result.generation,
     rules:program.size,targets:view.targets.rows.size,sources:view.sources.rows.size,
     evaluated:view.evaluated,changed:view.changed})
    return result.output
   }catch(error){
    const code=codes.has(error?.code)?error.code:'INFLUENCE_ERROR'
    Object.assign(ticket,{stage:'error',code})
    fail(code,'无法读取当前影响规则')
   }
  }
  async function load(program,previous,guard,full=false){
   const plan=await readPanelFacts(snapshot=>{
    guard()
    const {state,revision}=snapshot
    check(world.every(k=>state?.runtime?.scope?.[k]===scope[k]),'INFLUENCE_SCOPE')
    check(integer(revision)&&(!previous||revision>=previous.revision),'INFLUENCE_REVISION')
    const delta=changes&&!full&&previous?changes.since(previous.cursor,snapshot):null
    const rebuild=full||!!changes&&!delta
    const batch=project(snapshot,rebuild?null:previous.revision,program.has,delta)
    const apply=prepare(program,previous,batch,revision,rebuild)
    const cursor=changes?.cursor(snapshot)
    return ()=>({...apply(),cursor})
   })
   guard()
   check(typeof plan==='function','INFLUENCE_UNBOUND')
   return plan
  }
  // Only trusted host code may supply the optional third argument. Data-only
  // updates reuse installed capabilities. An explicit [] retires extensions.
  function reload(config,expectedGeneration,operations){
   return inspect(async()=>{
    check(fields(config,['rules']),'INFLUENCE_RULE')
    const generation=await slot.replace(expectedGeneration,async old=>{
     const next=operations===undefined?(old?.operators??[]):operations
     const program=compileInfluenceRules(config.rules,next)
     const operators=next.map(entry=>({...entry}))
     const ticket=slot.capture()
     const plan=await load(program,old?.view,ticket.check,true)
     const view=plan()
     check(!old||view.revision>=old.view.revision,'INFLUENCE_REVISION')
     return {program,operators,view}
    })
    const ticket=slot.capture()
    check(ticket.generation===generation,'DEFINITION_STALE')
    return {guard:ticket.check,active:ticket.active,generation,output:{generation,revision:ticket.active.view.revision}}
   })
  }
  // Coalesce only within one captured definition, owner and permission epoch.
  // Each caller receives its own permitted selection after the shared read.
  async function refresh(active,guard){
   const plan=await load(active.program,active.view,guard,!active.view)
   guard()
   return active.view=plan()
  }
  // A view with an explicit reload has private definitions. Otherwise the
  // checked program is shared, but the authorized projection never is.
  async function bindAdopted(){
   const old=slot.capture()
   if(old.active&&!old.active.source)return
   check(await ready(),'DEFINITION_STALE')
   old.check()
   const source=adopted
   check(source&&source.owner===owner,'INFLUENCE_UNBOUND')
   if(old.active?.source===source)return
   if(binding?.source===source)return binding.job
   const next=binding={source}
   next.job=slot.replace(old.generation,()=>{
    check(source===adopted,'DEFINITION_STALE')
    return {program:source.program,view:null,operators:[],source}
   }).finally(()=>{if(binding===next)binding=null})
   await next.job
  }
  function read(ids){
   return inspect(async()=>{
    check(Array.isArray(ids)&&ids.length<=4096&&ids.every(ref))
    const keys=[...new Set(ids)]
    if(ready)await bindAdopted()
    const ticket=slot.capture(),{active,generation}=ticket
    const guard=()=>{
     ticket.check()
     if(active?.source)check(active.source===adopted,'DEFINITION_STALE')
    }
    guard()
    check(active,'INFLUENCE_UNBOUND')
    active.reading??=refresh(active,guard).finally(()=>{active.reading=null})
    const view=await active.reading
    guard()
    const rows=[]
    for(const id of keys){
     if(permit(id,scope)===true&&view.values.has(id))rows.push({id,...view.values.get(id)})
    }
    return {guard,active,generation,output:{generation,revision:view.revision,rows}}
   })
  }
  function close(){closed=true;slot.close();if(latest===last)latest=null}
  return Object.freeze({read,reload,close})
 }
 function report(){
  return safeInfluenceSummary(latest&&latest.owner===context()?latest:{stage:'empty'})
 }
 function clear(){epoch++;latest=adopted=null}
 return Object.freeze({open,report,clear,adopt})
}

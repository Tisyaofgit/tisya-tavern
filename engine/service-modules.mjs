// A module only expands declarations. The existing work engine owns
// admission, permissions, ordering, shared computations and persistence.
import {digest,own} from './common.mjs'
import {pickFields as select} from './service-batch.mjs'
import {workContract} from './parameter-registry.mjs'
import {normalizeFields,workForms} from './service-registry.mjs'
import {mapScoreBindings,serviceData} from './service-tools.mjs'
import {normalizeEvolutionSlot} from './evolution.mjs'

const {check,name,list,plain}=workContract
const segment=id=>name(id)&&!id.includes('.')
// Host term resolution can still translate a localized binding. The work
// engine checks formal parameter IDs and grants after that translation.
const parameter=workContract.reference
const limit=8192

// Dependencies within a module may use short names. A keyed consumer
// joins the matching upstream item. A scalar consumer joins every item.
function dependencies(owner,item,needs,{groups,ids,external}){
 const inputs=new Map()
 function add(alias,id,member=false){
  check(ids.has(id)||!member&&external.has(id),'WORK_MISSING')
  check(!inputs.has(alias)||inputs.get(alias)===id)
  inputs.set(alias,id)
 }
 for(const ref of needs){
  const local=owner&&!ref.includes('.')&&groups.has(owner+'.'+ref)
  check(!local||!external.has(ref),'WORK_DUPLICATE_BINDING')
  const path=local?owner+'.'+ref:ref
  const group=groups.get(path)
  if(!group||group[0]===path)add(ref,path)
  else if(item!==null)add(ref,path+'.'+item,true)
  else for(const id of group)add(ref+id.slice(path.length),id)
 }
 return inputs
}

function parameterFor(params,item,alias){
 check(name(alias)&&own(params,alias),'WORK_MISSING')
 const ref=params[alias]
 const key=typeof ref==='string'?ref:item!==null&&ref[item]
 check(parameter(key),'WORK_MISSING')
 return key
}

// Only reference fields in the normalized evolution forms are bindings.
// Literal operands, event names and numeric thresholds remain untouched.
const outputs=new Set(['field','cursor','level','active','acquired'])
const inputs=new Set(['macro','valueMacro','base','at'])
function mapEvolutionBindings(slot,ref){
 const {scores,...fields}=slot
 function map(value){
  if(Array.isArray(value))return Object.freeze(value.map(map))
  if(!plain(value))return value
  const pairs=Object.entries(value).map(([key,v])=>{
   const reference=outputs.has(key)||inputs.has(key)&&typeof v==='string'
   const local=reference&&scores&&own(scores,v)&&['macro','valueMacro','base'].includes(key)
   return [key,reference&&!local?ref(v,key):map(v)]
  })
  return Object.freeze(Object.fromEntries(pairs))
 }
 const bound=map(fields)
 if(!scores)return bound
 const readings=Object.entries(scores).map(([key,score])=>[key,mapScoreBindings(score,k=>ref(k,'macro'))])
 return serviceData.snapshot({...bound,scores:Object.fromEntries(readings)})
}

function bindSlot(slot,{params,targets},item,cursors){
 for(const key of Object.keys(slot.scores??{}))check(!own(params,key),'WORK_DUPLICATE_BINDING')
 return mapEvolutionBindings(slot,(alias,role)=>{
  const field=parameterFor(params,item,alias)
  check(!slot.scores||!own(slot.scores,field),'WORK_DUPLICATE_BINDING')
  if(outputs.has(role)){
   check(!targets.has(field),'WORK_DUPLICATE_BINDING')
   targets.add(field)
  }
  if(role==='cursor'){
   check(!cursors.has(field),'WORK_DUPLICATE_BINDING')
   cursors.add(field)
  }
  return field
 })
}

function expand(row,item,id,scope){
 const {owner,params,providers,run,when,spec}=row
 const {each,needs=[],...task}=spec
 const refs=dependencies(owner,item,needs,scope)
 task.owner=owner
 task.id=id
 task.needs=Object.freeze([...new Set(refs.values())])
 if(row.targets)return bindSlot(task,row,item,scope.cursors)
 task.uses=Object.freeze([...new Set(providers.values())])
 function bind(kind){
  const bindings=new Map()
  for(const alias of spec[kind]??[]){
   bindings.set(alias,parameterFor(params,item,alias))
  }
  const unique=new Set(bindings.values())
  if(kind==='writes'||kind==='settles')check(unique.size===bindings.size,'WORK_DUPLICATE_BINDING')
  task[kind]=Object.freeze([...unique])
  return bindings
 }
 const reads=bind('reads'),writes=bind('writes')
 bind('settles')
 for(const alias of bind('initial').keys())check(reads.has(alias)&&!writes.has(alias))
 const local=({input,values})=>({input,item,values:select(reads,key=>values[key])})
 if(when)task.when=args=>when(Object.freeze(local(args)))
 task.run=async args=>{
  // Never pass the raw call function, bindings or all upstream data.
  const result=await run(Object.freeze({...local(args),signal:args.signal,
   tools:select(providers,key=>data=>args.call(key,data)),
   upstream:select(refs,key=>args.upstream[key])}))
  serviceData.exact(result,['changes','records','output'])
  if(!own(result,'changes'))return result
  const changes=result.changes
  check(plain(changes),'WORK_WRITE')
  const entries=Reflect.ownKeys(changes).map(alias=>{
   const d=Object.getOwnPropertyDescriptor(changes,alias)
   check(writes.has(alias)&&d.enumerable&&own(d,'value'),'WORK_WRITE')
   return [writes.get(alias),d.value]
  })
  return {...result,changes:Object.fromEntries(entries)}
 }
 return Object.freeze(task)
}

export function compileServiceModules(modules,directory,externalIds=[]){
 serviceData.list(modules,limit)
 serviceData.list(externalIds,limit)
 check(externalIds.every(name))
 const owners=new Set(),groups=new Map(),ids=new Set(),rows=[],signatures=[]
 const external=new Set(externalIds),scope={groups,ids,external,cursors:new Set()}
 let slotCount=0
 for(const raw of modules){
  const {tasks=[],slots=[],...declaration}=normalizeFields(workForms.module,raw)
  const {id:owner,params={},tools:imports={}}=serviceData.snapshot(declaration)
  check(segment(owner)&&!owners.has(owner)&&plain(params)&&plain(imports))
  owners.add(owner)
  for(const [alias,target] of Object.entries(params)){
   check(name(alias))
   if(typeof target==='string')check(parameter(target))
   else check(plain(target)&&Object.keys(target).length&&Object.entries(target).every(([k,v])=>segment(k)&&parameter(v)))
  }
  const tools=Object.fromEntries(Object.entries(imports).map(([alias,ref])=>{
   const key=directory.resolve(ref)
   check(name(alias)&&name(key),'WORK_TOOL')
   return [alias,key]
  }))
  serviceData.list(tasks,limit)
  serviceData.list(slots,256)
  check(tasks.length||slots.length)
  const definitions={owner,params,tools,tasks:[]}
  signatures.push(definitions)
  function register(spec,each,config){
   check(segment(spec.id))
   const path=owner+'.'+spec.id
   check(!groups.has(path)&&!external.has(path))
   if(own(spec,'needs'))check(list(spec.needs))
   let items=[null]
   if(each!==undefined){
    serviceData.list(each,limit)
    check(each.length&&each.every(segment))
    items=[...new Set(each)]
   }
   check(ids.size+external.size+items.length<=limit)
   if(config.targets){slotCount+=items.length;check(slotCount<=256)}
   const names=items.map(item=>item===null?path:path+'.'+item)
   for(const id of names){check(!external.has(id));ids.add(id)}
   groups.set(path,Object.freeze(names))
   rows.push({owner,params,spec,items,names,...config})
   return items
  }
  for(const task of tasks){
   const {run,when,...fields}=normalizeFields(workForms.iteration,task)
   const spec=serviceData.snapshot(fields)
   check(typeof run==='function'&&(when===undefined||typeof when==='function'))
   for(const key of ['reads','writes','initial','settles','uses'])if(own(spec,key))check(list(spec[key]))
   const providers=new Map((spec.uses??Object.keys(tools)).map(alias=>{
    check(own(tools,alias),'WORK_TOOL')
    return [alias,tools[alias]]
   }))
   const items=register(spec,spec.each,{providers,run,when})
   // Handlers belong to the versioned program, never to a saved form.
   definitions.tasks.push({...spec,each:items,when:!!when})
  }
  if(slots.length)definitions.slots=slots.map(raw=>{
   const {each,...draft}=normalizeFields(workForms.slot,serviceData.snapshot(raw))
   const spec=normalizeEvolutionSlot({owner,...draft})
   const items=register(spec,each,{targets:new Set()})
   return {...spec,each:items}
  })
 }
 const tasks=[],slots=[]
 for(const row of rows){
  const output=row.targets?slots:tasks
  row.items.forEach((item,i)=>output.push(expand(row,item,row.names[i],scope)))
 }
 function resolveNeeds(names=[]){
  serviceData.list(names,limit)
  check(list(names))
  return Object.freeze([...new Set(dependencies(null,null,names,scope).values())])
 }
 return Object.freeze({tasks:Object.freeze(tasks),slots:Object.freeze(slots),groups:new Map(groups),
  resolveNeeds,signature:digest(signatures)})
}

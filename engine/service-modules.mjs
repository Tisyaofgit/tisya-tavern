// A module only expands declarations. The existing work engine owns
// admission, permissions, ordering, shared computations and persistence.
import {digest,own} from './common.mjs'
import {pickFields as select} from './service-batch.mjs'
import {workContract} from './parameter-registry.mjs'
import {normalizeFields,workForms} from './service-registry.mjs'
import {serviceData} from './service-tools.mjs'

const {check,name,list,plain}=workContract
const segment=id=>name(id)&&!id.includes('.')
// Host term resolution can still translate a localized binding. The work
// engine checks formal parameter IDs and grants after that translation.
const parameter=key=>typeof key==='string'&&key.trim()&&!own(Object.prototype,key)
const limit=8192

// Dependencies within a module may use short names. A keyed consumer
// joins the matching upstream item. A scalar consumer joins every item.
function dependencies(owner,item,needs,groups,ids){
 const inputs=new Map()
 function add(alias,id){
  check(ids.has(id),'WORK_MISSING')
  check(!inputs.has(alias)||inputs.get(alias)===id)
  inputs.set(alias,id)
 }
 for(const ref of needs){
  const path=ref.includes('.')?ref:owner+'.'+ref
  const group=groups.get(path)
  if(!group||group[0]===path)add(ref,path)
  else if(item!==null)add(ref,path+'.'+item)
  else for(const id of group)add(ref+id.slice(path.length),id)
 }
 return inputs
}

function expand(row,item,id,groups,ids){
 const {owner,params,providers,run,when,spec}=row
 const {each,needs=[],...task}=spec
 const refs=dependencies(owner,item,needs,groups,ids)
 task.owner=owner
 task.id=id
 task.needs=Object.freeze([...new Set(refs.values())])
 task.uses=Object.freeze([...new Set(providers.values())])
 function bind(kind){
  const bindings=new Map()
  for(const alias of spec[kind]??[]){
   const ref=params[alias]
   const key=typeof ref==='string'?ref:item!==null&&ref?.[item]
   check(parameter(key),'WORK_MISSING')
   bindings.set(alias,key)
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

export function compileServiceModules(modules,directory){
 serviceData.list(modules,limit)
 const owners=new Set(),groups=new Map(),ids=new Set(),rows=[],signatures=[]
 for(const raw of modules){
  const {tasks,...declaration}=normalizeFields(workForms.module,raw)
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
  check(tasks.length)
  const definitions=[]
  signatures.push({owner,params,tools,tasks:definitions})
  for(const task of tasks){
   const {run,when,...fields}=normalizeFields(workForms.iteration,task)
   const spec=serviceData.snapshot(fields)
   check(segment(spec.id)&&typeof run==='function'&&(when===undefined||typeof when==='function'))
   const path=owner+'.'+spec.id
   check(!groups.has(path))
   for(const key of ['reads','writes','initial','settles','needs','uses'])if(own(spec,key))check(list(spec[key]))
   const providers=new Map((spec.uses??Object.keys(tools)).map(alias=>{
    check(own(tools,alias),'WORK_TOOL')
    return [alias,tools[alias]]
   }))
   let items=[null]
   if(own(spec,'each')){
    serviceData.list(spec.each,limit)
    check(spec.each.length&&spec.each.every(segment))
    items=[...new Set(spec.each)]
   }
   check(ids.size+items.length<=limit)
   const names=items.map(item=>item===null?path:path+'.'+item)
   for(const id of names)ids.add(id)
   groups.set(path,Object.freeze(names))
   rows.push({owner,params,providers,run,when,spec,items,names})
   // Handlers belong to the versioned program, never to a saved form.
   definitions.push({...spec,each:items,when:!!when})
  }
 }
 const tasks=rows.flatMap(row=>row.items.map((item,i)=>expand(row,item,row.names[i],groups,ids)))
 return Object.freeze({tasks:Object.freeze(tasks),groups,signature:digest(signatures)})
}

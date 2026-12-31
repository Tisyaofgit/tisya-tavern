// Service plans bind names only. The caller supplies an authorized snapshot
// on every evaluation. No Matrix path, reader or last result lives here.
import {oncePerKey,createPlanCache} from './service-batch.mjs'
import {own,stable,normalizeIdentityName,immutableValue} from './common.mjs'
import {workContract,compileTerms,prepareCatalogParameters,createParameterRegistry} from './parameter-registry.mjs'
import {effectiveIndex} from './record-effective.mjs'
import {matchCondition,validateRule,conditionLimits} from './record-triggers.mjs'
import {bindDimensionFields,createDimensions,searchDimensions} from './dimensions.mjs'
import {occurrences} from './text-search.mjs'
import {serviceIndex,workForms,serviceForm,registerServices} from './service-registry.mjs'

const {plain}=workContract
const valid=ok=>workContract.check(ok,'SERVICE_INPUT')
function exact(row,keys){
 valid(plain(row)&&Reflect.ownKeys(row).every(k=>{
  const field=Object.getOwnPropertyDescriptor(row,k)
  return keys.includes(k)&&field.enumerable&&own(field,'value')
 }))
}
function list(rows,max){
 valid(Array.isArray(rows)&&Object.getPrototypeOf(rows)===Array.prototype&&rows.length<=max&&Reflect.ownKeys(rows).length===rows.length+1)
 for(let i=0;i<rows.length;i++){
  const field=Object.getOwnPropertyDescriptor(rows,i)
  valid(field?.enumerable&&own(field,'value'))
 }
}

// Validate descriptors before canonicalizing the graph. Imported data must
// never execute a getter or drop hidden metadata while building a cache key.
function snapshot(value){
 let left=262144
 function check(node,depth){
  valid(--left>=0)
  if(node===null||typeof node==='string'||typeof node==='boolean'||Number.isFinite(node))return
  valid(depth<128&&(Array.isArray(node)||plain(node)))
  if(Array.isArray(node)){
   list(node,left)
   for(let i=0;i<node.length;i++)check(node[i],depth+1)
  }else{
   for(const key of Reflect.ownKeys(node)){
    const field=Object.getOwnPropertyDescriptor(node,key)
    valid(typeof key==='string'&&field.enumerable&&own(field,'value'))
    check(field.value,depth+1)
   }
  }
 }
 check(value,0)
 return immutableValue(value,'SERVICE_INPUT')
}

export const serviceData=Object.freeze({exact,list,snapshot})

// Kernels hold only a validated rule and numbered input slots. Neither
// a definition nor its executable retains a world, a grant or a reading.
const kernels=new WeakMap()
function bindPlan(refs,kernel){
 const plan=Object.freeze({refs:Object.freeze([...refs]),...(kernel.score?{tool:'score'}:{}),
  evaluate:values=>kernel.start()(kernel.read(values))})
 kernels.set(plan,kernel)
 return plan
}
function prepare(cache,shape,build){
 return cache?cache.get(JSON.stringify(shape),build):build()
}

// A single intent or read queue owns its projections. A resetting queue
// drops all graphs and results together, including explicitly absent values.
export function createServiceScope(capacity=4096){
 const plans=createPlanCache(),results=createPlanCache(Math.max(1,capacity))
 // A compiled slot and a tool request can come from separate registries.
 // Only the normalized metric definition and its numeric inputs may join.
 const metrics=createPlanCache()
 let graphs=new WeakMap(),built=0,uncached=0,scores=0,scoreHits=0
 function evaluate(plan,values){
  const kernel=kernels.get(plan)
  valid(!!kernel)
  const {read,score}=kernel
  const start=score&&capacity?metrics.get(score,()=>kernel.start):kernel.start
  let graph=graphs.get(start)
  if(!graph){
   graph={id:++built,apply:start()}
   if(capacity)graphs.set(start,graph)
  }
  const frame=read(values)
  const key=capacity&&JSON.stringify([...frame.values()])
  if(!capacity||key.length>4096){
   uncached++
   if(score)scores++
   return graph.apply(frame)
  }
  let hit=true
  const result=results.get(graph.id+'|'+key,()=>{
   hit=false
   return graph.apply(frame)
  })
  if(score){if(hit)scoreHits++;else scores++}
  return result
 }
 function clear(){plans.clear();results.clear();metrics.clear();graphs=new WeakMap()}
 function report(){
  const {built:computed,hits}=results.report()
  const compiled=plans.report()
  return {plans:compiled.built,planHits:compiled.hits,graphs:built,evaluated:computed+uncached,evaluationHits:hits,scores,scoreHits}
 }
 return Object.freeze({plans,evaluate,clear,report})
}

// Work parameter names can contain dots and exceed the macro name limit.
// Allocate local names rather than interpreting any caller key as a path.
function operands(){
 const refs=new Map()
 function ref(key){
  valid(typeof key==='string'&&key.trim()===key&&key.length>0&&!own(Object.prototype,key)&&key!=='prototype')
  return oncePerKey(refs,key,()=>'f'+refs.size)
 }
 function leaf(row){
  exact(row,workForms.condition.fields)
  const next={...row,macro:ref(row.macro)}
  if(own(row,'valueMacro'))next.valueMacro=ref(row.valueMacro)
  return next
 }
 const macros=()=>Array.from(refs.values(),name=>({name,mode:'value',subject:'record'}))
 function bind(start,base){
  function read(values){
   valid(plain(values))
   const frame=new Map()
   for(const [key,id] of refs){
    const value=Object.getOwnPropertyDescriptor(values,key)?.value
    const known=Number.isFinite(value)||typeof value==='boolean'||typeof value==='string'&&value.trim()
    frame.set(id,known?value:undefined)
   }
   if(Number.isFinite(base))frame.set('literal',base)
   return frame
  }
  return bindPlan(refs.keys(),{start,read})
 }
 return {ref,leaf,macros,bind}
}

export function compileServiceCalculation(spec,cache){
 exact(spec,workForms.formula.fields)
 const {base,steps=[]}=spec,{ref,leaf,macros,bind}=operands()
 list(steps,64)
 const fixed=Number.isFinite(base)
 const root=fixed?'literal':ref(base)
 const modifiers=steps.map(row=>{
  exact(row,workForms.step.fields)
  const step={...row}
  if(own(row,'macro'))step.macro=ref(row.macro)
  if(own(row,'when'))step.when=leaf(row.when)
  return step
 })
 const start=prepare(cache,['calculate',root,modifiers],()=>{
  const rows=macros()
  if(fixed)rows.push({name:root,mode:'value',subject:'record'})
  const formula=effectiveIndex([...rows,{name:'out',mode:'effective',base:root,steps:modifiers}])
  return ()=>{
   const apply=formula.projector(['out'])
   return frame=>{apply(frame);return frame.get('out')??null}
  }
 })
 return bind(start,base)
}

export function compileServiceMatch(when,cache){
 const {leaf,macros,bind}=operands()
 let remaining=conditionLimits.nodes
 function tree(row){
  valid(plain(row)&&--remaining>=0)
  for(const op of workForms.logic.fields)if(own(row,op)){
   exact(row,[op])
   list(row[op],conditionLimits.nodes)
   return {[op]:row[op].map(tree)}
  }
  return leaf(row)
 }
 const node=tree(when)
 const root=own(node,'macro')?{all:[node]}:node
 return bind(prepare(cache,['match',root],()=>{
  validateRule({when:root},macros())
  return ()=>frame=>matchCondition(root,frame)
 }))
}

function calculate(input,signal,scope){
 const {values={},...spec}=input
 const plan=compileServiceCalculation(spec,scope?.plans)
 return scope?scope.evaluate(plan,values):plan.evaluate(values)
}
function match(input,signal,scope){
 const plan=compileServiceMatch(input.when,scope?.plans)
 return scope?scope.evaluate(plan,input.values):plan.evaluate(input.values)
}

// Only supplied projections are eligible. Search uses the same numeric
// engine and precedence as a single score, including unknown versus zero.
function metric(input,cache){
 const vector=own(input,'profile')
 valid(vector!==own(input,'comparison'))
 const signature=JSON.stringify(['metric',input.dimensions,vector,vector?input.profile:input.comparison])
 function build(){
  const space=createDimensions(input.dimensions)
  const plan=vector?space.compile(input.profile):space.compare(input.comparison)
  const kernel={score:signature,start:()=>pair=>plan.score(...pair),
   read:({current,reference})=>[current,reference]}
  kernels.set(plan,kernel)
  return {plan,resolve:space.resolve,kernel}
 }
 return cache?cache.get(signature,build):build()
}
// A service declaration uses the existing score form, with parameter names
// in place of numeric values. Never treat axis names or profile data as
// parameter references, even when an axis happens to be called "field".
export function mapScoreBindings(input,ref){
 const spec=serviceIndex(standard).input('score',input)
 function vector(fields){
  valid(plain(fields))
  return Object.fromEntries(Object.entries(fields).map(([id,key])=>[id,ref(key)]))
 }
 function point(row){
  exact(row,['at','values'])
  return {at:ref(row.at),values:vector(row.values)}
 }
 if(spec.comparison?.mode==='trend'){
  list(spec.reference,1024)
  valid(spec.reference.length>=2)
  spec.current=point(spec.current)
  spec.reference=spec.reference.map(point)
 }else{
  spec.current=vector(spec.current)
  if(own(spec,'reference'))spec.reference=vector(spec.reference)
 }
 return spec
}

export function compileServiceScore(input,cache){
 const spec=serviceIndex(standard).input('score',snapshot(input))
 const {plan,resolve,kernel}=metric(spec,cache)
 valid(!!plan.mode===own(spec,'reference'))
 const refs=new Set()
 function ref(key){
  valid(workContract.reference(key)&&key.trim()===key)
  refs.add(key)
  return key
 }
 function read(values,key){
  const value=Object.getOwnPropertyDescriptor(values,key)?.value
  return Number.isFinite(value)?value:undefined
 }
 function vector(fields){
  const bindings=bindDimensionFields(plan.ids,fields,resolve,ref,valid)
  const keys=[...bindings.keys()].sort()
  return values=>Object.fromEntries(keys.map(id=>[id,read(values,bindings.get(id))]))
 }
 function point(row){
  exact(row,['at','values'])
  const time=ref(row.at),project=vector(row.values)
  return values=>({at:read(values,time),values:project(values)})
 }
 const trend=plan.mode==='trend'
 const current=trend?point(spec.current):vector(spec.current)
 let reference
 if(trend){
  list(spec.reference,1024)
  valid(spec.reference.length>=2)
  const history=spec.reference.map(point)
  reference=values=>history.map(read=>read(values))
 }else if(plan.mode)reference=vector(spec.reference)
 return bindPlan(refs,{...kernel,read(values){
  valid(plain(values))
  return [current(values),reference?.(values)]
 }})
}

function score(input,signal,scope){
 const {plan}=metric(input,scope?.plans)
 valid(!!plan.mode||!own(input,'reference'))
 return scope?scope.evaluate(plan,input):plan.score(input.current,input.reference)
}
function indexRow(index,key,row){
 const first=oncePerKey(index,key,()=>row)
 valid(first===row||stable(first)===stable(row))
}
function search(input,signal,scope){
 const {plan}=metric(input,scope?.plans),byKey=new Map()
 const {candidates}=input
 list(candidates,4096)
 for(const row of candidates){
  exact(row,plan.mode?workForms.candidate.fields:workForms.candidate.required)
  indexRow(byKey,row.key,row)
 }
 const options={allow:key=>byKey.has(key),read:key=>byKey.get(key)}
 for(const k of ['min','max','order','topK'])if(own(input,k))options[k]=input[k]
 const evaluate=scope?(current,reference)=>scope.evaluate(plan,{current,reference}):plan.score
 return searchDimensions(plan,[...byKey.keys()],options,evaluate)
}
function locate(input){
 valid(typeof input.text==='string'&&typeof input.needle==='string')
 return occurrences(input.text,input.needle)
}

function terms(input){
 const {names,within,...definition}=input
 list(names,4096)
 list(definition.entries,4096)
 const index=compileTerms({...definition,current:()=>true})
 const matches=new Map()
 try{return names.map(name=>{
  valid(typeof name==='string')
  return oncePerKey(matches,normalizeIdentityName(name),()=>index.resolve(name,within))
 })}
 finally{index.dispose()}
}

// This is a schema check and projection only. The caller may publish a
// registration via the existing Matrix definition transaction. No table
// data, writable handles or definition snapshots are returned by the tool.
function parameters(input){
 const {catalog,registrations=[],keys}=input
 exact(catalog,['tables','parameter_definitions','parameter_bindings'])
 list(catalog.tables,4096)
 for(const table of catalog.tables)exact(table,['id','fields'])
 list(registrations,4096)
 list(keys,4096)
 const declarations=new Map()
 for(const row of registrations){
  exact(row,['atom','ref','table_id','field','require_same'])
  if(own(row,'atom'))indexRow(declarations,JSON.stringify(['atom',row.atom]),row)
  else if(own(row,'ref'))indexRow(declarations,JSON.stringify(['ref',row.table_id,row.ref]),row)
  else{
   valid(plain(row.field)&&typeof row.table_id==='string'&&typeof row.field.key==='string')
   indexRow(declarations,JSON.stringify(['field',row.table_id,row.field.key]),row)
  }
 }
 const plan=declarations.size?prepareCatalogParameters(catalog,[...declarations.values()]).registry:createParameterRegistry(catalog)
 const projections=new Map()
 return keys.map(key=>{
  valid(typeof key==='string'&&key.trim()===key&&key.length>0)
  return oncePerKey(projections,key,()=>{
   const item=plan.get(key)
   return item?{
    key,...(item.atom_id===key?{}:{atomId:item.atom_id}),tableId:item.binding.table_id,field:item.key,type:item.value_type,
    readOnly:item.read_only,required:item.required
   }:null
  })
 })
}

const numeric=value=>value===null||Number.isFinite(value)
const provider=(compute,validate)=>Object.freeze({pure:true,compute,validate})
const rows=check=>result=>Array.isArray(result)&&result.every(check)

// Only this table binds a wire name to an implementation and a form.
// Targets identify the existing algorithms for the maintainer index.
const metricOptions=['profile','comparison']
const definitions=[
 ['calculate','计算',['算式'],['base'],['steps','values'],'number?',calculate,numeric,'record-effective.mjs#effectiveIndex'],
 ['match','条件匹配',['匹配'],['when','values'],[],'boolean?',match,value=>value===null||typeof value==='boolean','record-triggers.mjs#matchCondition'],
 ['score','向量评分',['评分'],['dimensions','current'],[...metricOptions,'reference'],'number?',score,numeric,'dimensions.mjs#createDimensions'],
 ['search','向量检索',['搜索'],['dimensions','candidates'],[...metricOptions,'min','max','order','topK'],'match[]',search,
  rows(row=>plain(row)&&typeof row.key==='string'&&Number.isFinite(row.score)),'dimensions.mjs#createDimensions'],
 ['locate','文本定位',['查找文本'],['text','needle'],[],'integer[]',locate,rows(n=>Number.isSafeInteger(n)&&n>=0),'text-search.mjs#occurrences'],
 ['terms','术语归一',['别名查询'],['entries','names'],['mode','domain','history','at','within'],'resolution[]',terms,
  rows(row=>plain(row)&&(row.status==='matched'?typeof row.id==='string':['ambiguous','unavailable'].includes(row.status))),'parameter-registry.mjs#compileTerms'],
 ['parameters','参数登记预检',['参数查询'],['catalog','keys'],['registrations'],'parameter[]',parameters,
  rows(row=>row===null||plain(row)&&['key','tableId','field','type'].every(k=>typeof row[k]==='string')&&
   typeof row.readOnly==='boolean'&&typeof row.required==='boolean'),'parameter-registry.mjs#prepareCatalogParameters']
].map(([id,label,aliases,required,optional,result,compute,validate,source])=>({
 id,label,aliases,form:serviceForm(id,label,required,optional),result,entry:id,source,provider:provider(compute,validate)
}))
// Never expose the scope, caches or other callers' grants to extensions.
const prepared=new Set([calculate,match,score,search])
export function computeServiceTool(compute,data,signal,scope){
 return prepared.has(compute)?compute(data,signal,scope):compute(data,signal)
}
const standard=registerServices(definitions)
export function createServiceTools(extra,shared=[]){
 return extra===undefined&&Array.isArray(shared)&&!shared.length?standard:registerServices(definitions,extra,shared)
}

// Public names belong to definitions. Aliases never allocate a second
// provider, field or permission. Registry metadata contains no live values.
import {compileTerms,workContract} from './parameter-registry.mjs'
import {defineParameter} from './record-parameters.mjs'
import {immutableValue,own} from './common.mjs'
const {name,plain,list}=workContract
const check=ok=>workContract.check(ok,'SERVICE_DEFINITION')

export const serviceFields=immutableValue([
 ['ref','定义引用','key'],['readers','可读模块','key[]'],['writers','可写模块','key[]'],
 ['label','显示名','text'],['type','数据类型','text'],['aliases','别名','text[]'],
 ['params','模块参数','record'],['tools','模块工具','record'],['tasks','任务清单','task[]'],['each','循环目标','key[]'],
 ['id','标识','key'],['owner','所属模块','key'],['field','绑定字段','key'],['key','参数键','key'],
 ['base','基值','number | key',['基础值']],['steps','运算步骤','step[]'],['values','输入值','record'],
 ['op','运算符','enum'],['value','字面量','scalar'],['macro','参数引用','key'],['valueMacro','比较值引用','key'],
 ['compare','比较符','enum'],['when','条件','condition'],['all','全部成立','condition[]'],['any','任一成立','condition[]'],
 ['dimensions','维度','dimension[]'],['scores','向量读数','record'],['profile','匹配目标','profile'],['comparison','比较规则','comparison'],
 ['current','当前向量','record'],['reference','参照向量','record'],['candidates','候选','candidate[]'],
 ['min','下限','number | bound',['最小值']],['max','上限','number | bound',['最大值']],['order','排序','order'],
 ['topK','返回条数','integer'],['text','原文','text'],['needle','检索词','text'],['entries','词条','term[]'],
 ['names','查询名','text[]'],['mode','模式','enum'],['domain','作用域','key'],['history','历史范围','key'],
 ['at','定位点','number | key'],['within','限定范围','key'],['catalog','表结构','catalog'],
 ['registrations','登记项','registration[]'],['keys','查询键','key[]'],['slots','槽位','slot[]'],
 ['trigger','触发来源','trigger'],['clocks','推进时钟','key[]'],
 ['event','事件','text'],['clock','时钟','clock'],['cursor','结算游标','key'],['every','步长','integer'],
 ['limit','单次上限','integer'],['level','等级字段','key'],['thresholds','门槛','threshold[]'],
 ['active','当前激活','key'],['acquired','已经获得','key'],['priority','优先级','integer',['优先度']],
 ['speed','速度','integer'],['match','匹配权重','number'],['needs','前置任务','key[]'],
 ['reads','读取字段','key[]'],['writes','写入字段','key[]'],['initial','初始快照','key[]'],
 ['uses','调用工具','key[]'],['gives','授权输出','record'],['settles','结算字段','key[]'],
 ['required','必须执行','boolean'],['run','执行入口','function'],['targets','请求任务','key[]'],
 ['intentRef','事件标识','text'],['input','事件输入','record']
].map(([id,label,type,aliases=[]])=>({id,label,type,aliases})))

export function serviceForm(id,label,required,optional=[]){
 const fields=[...required,...optional]
 check(name(id)&&list(fields))
 return immutableValue({id,label,fields,required})
}
export const orderFields=Object.freeze(['priority','speed','match','order'])
export const slotOptions=Object.freeze(['event','clock','needs','steps','scores','when','min','max','level','thresholds',...orderFields])
const taskOptions=['needs','reads','writes','initial','gives','when','settles','required','uses',...orderFields]
export const workForms=Object.freeze({
 parameter:serviceForm('work.parameter','公共参数',['id','label','type'],['aliases']),
 binding:serviceForm('work.binding','参数引用与归属',['ref','owner'],['readers','writers']),
 module:serviceForm('work.module','模块',['id'],['params','tools','tasks','slots']),
 slot:serviceForm('work.slot','模块演化槽',['id','field'],['each',...slotOptions]),
 iteration:serviceForm('work.iteration','模块任务',['id','run'],['each',...taskOptions]),
 task:serviceForm('work.task','服务任务',['id','owner','run'],
  taskOptions),
 request:serviceForm('work.request','执行申请',['intentRef'],['input','targets','trigger']),
 trigger:serviceForm('work.trigger','演化触发',[],['event','clocks']),
 formula:serviceForm('work.formula','公式',['base'],['steps']),
 step:serviceForm('work.step','算式步骤',['op'],['value','macro','when']),
 logic:serviceForm('work.logic','组合判断',[],['all','any']),
 condition:serviceForm('work.condition','单项判断',['macro','compare'],['value','valueMacro']),
 candidate:serviceForm('work.candidate','向量候选',['key','current'],['reference'])
})

// The original definition-mode vocabulary already handles normalization
// and collisions. Reserve the machine ID even if the display label differs.
function vocabulary(rows){
 const index=compileTerms({current:()=>true,entries:rows.map(({id,label,aliases})=>{
  check(name(id)&&Array.isArray(aliases)&&aliases.every(a=>typeof a==='string'))
  return {id,label,aliases:[id,...aliases]}
 })})
 const ids=new Set(rows.map(row=>row.id))
 return key=>ids.has(key)?key:index.resolve(key).id??null
}
const builtinField=vocabulary(serviceFields)
export function normalizeFields(form,source,resolve=builtinField){
 check(plain(source))
 const result={}
 for(const k of Reflect.ownKeys(source)){
  const d=Object.getOwnPropertyDescriptor(source,k)
  const field=typeof k==='string'&&(form.fields.includes(k)?k:resolve(k))
  check(d.enumerable&&own(d,'value')&&field&&form.fields.includes(field)&&!own(result,field))
  result[field]=d.value
 }
 check(form.required.every(k=>own(result,k)))
 return result
}

// Validate extension providers and existing query-only providers identically.
export function serviceProvider(key,spec){
 const ok=name(key)&&plain(spec)&&spec.pure===true&&typeof spec.compute==='function'&&
  typeof spec.validate==='function'&&Object.keys(spec).every(k=>['pure','compute','validate'].includes(k))
 workContract.check(ok,'DISPATCH_DEFINITION')
 return Object.freeze({...spec})
}

// Recurse only into declared structures. Input values, prose, table
// columns and dimensions belong to their own registries.
export function normalizeLogic(row){
 const node=normalizeFields({fields:[...workForms.logic.fields,...workForms.condition.fields],required:[]},row)
 for(const k of workForms.logic.fields)if(Array.isArray(node[k]))node[k]=node[k].map(normalizeLogic)
 return node
}
export function normalizeOperations(row){
 if(Array.isArray(row.steps))row.steps=row.steps.map(item=>{
  const step=normalizeFields(workForms.step,item)
  if(own(step,'when'))step.when=normalizeLogic(step.when)
  return step
 })
 if(own(row,'when'))row.when=normalizeLogic(row.when)
 return row
}
const indexes=new WeakMap()
export const serviceIndex=tools=>indexes.get(tools)
export function registerServices(builtins,extra={},shared=[]){
 check(Array.isArray(shared)&&plain(extra))
 if(indexes.has(extra)){check(!shared.length);return extra}
 const tools={},rows=[],owners=new Set(),atoms=[...serviceFields]
 function declare(item){
  const field=normalizeFields(workForms.parameter,item)
  check(typeof field.type==='string'&&!!field.type.trim())
  atoms.push({aliases:[],...field})
  return field.id
 }
 for(const item of shared)declare(item)
 function add(row,provider){
  const {id}=row
  // The same function already has an entry. Add an alias to that entry.
  check(name(id)&&!own(tools,id)&&!owners.has(provider.compute))
  owners.add(provider.compute)
  tools[id]=serviceProvider(id,provider)
  rows.push(row)
 }
 for(const {provider,...row} of builtins)add(row,provider)
 for(const [id,spec] of Object.entries(extra)){
  check(plain(spec))
  const {aliases=[],label=id,parameters=[],fields,required=[],...provider}=spec
  check(Array.isArray(parameters)&&Array.isArray(required))
  const declared=parameters.map(declare)
  check(fields===undefined||list(fields))
  check(declared.every(key=>fields?.includes(key)))
  const form=fields===undefined?null:serviceForm(id,label,required,fields.filter(k=>!required.includes(k)))
  check(form?list(fields)&&required.every(k=>fields.includes(k)):!parameters.length&&!required.length)
  add({id,label,aliases,form,entry:id,source:'extension',result:'custom'},provider)
 }
 const parameters=immutableValue(atoms),definitions=immutableValue(rows)
 const resolveField=parameters.length===serviceFields.length?builtinField:vocabulary(parameters)
 const resolve=vocabulary(definitions)
 const byId=new Map(definitions.map(r=>[r.id,r]))
 const byField=new Map(parameters.map(p=>[p.id,p]))
 for(const {form} of definitions)if(form)check(form.fields.every(k=>byField.has(k)))
 const describe=name=>byId.get(resolve(name))??null
 const api=Object.freeze({tools:definitions,parameters,describe,
  parameter:key=>byField.get(resolveField(key))??null})
 // Field roles belong to the program. Compile each referenced scalar
 // contract once, independently of addresses, values and access rights.
 const checks=new Map()
 function bindParameters(specs){
  check(plain(specs))
  const refs=[]
  const bound=Object.fromEntries(Object.entries(specs).map(([key,spec])=>{
   check(plain(spec))
   if(own(spec,'check'))return [key,spec]
   const {ref,...roles}=normalizeFields(workForms.binding,spec),field=api.parameter(ref)
   check(field)
   if(!checks.has(field.id))checks.set(field.id,defineParameter({type:field.type==='text'?'string':field.type}).check)
   refs.push([key,field.id,field.type])
   return [key,{...roles,check:checks.get(field.id)}]
  }))
  return {bound,refs}
 }
 indexes.set(tools,Object.freeze({api,resolve,bindParameters,input(id,source){
  const form=byId.get(id)?.form
  if(!form)return source
  const row=normalizeFields(form,source,resolveField)
  if(id==='calculate'||id==='match')return normalizeOperations(row)
  if(id==='search'&&Array.isArray(row.candidates))row.candidates=row.candidates.map(item=>normalizeFields(workForms.candidate,item))
  return row
 }}))
 return Object.freeze(tools)
}

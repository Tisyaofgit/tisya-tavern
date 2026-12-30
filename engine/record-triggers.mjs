// A trigger projects a decision. Only its caller may settle the chosen
// command and advance the last confirmed observation in the same receipt.
import {decode,fail,immutableValue,own} from './common.mjs'
import {singleSubject} from './record-subjects.mjs'
import {combineTruth,evidenceValue} from './condition-engine.mjs'
import {inspectStateTopology} from './state-topology.mjs'

const keys=['name','enabled','mode','when','ruleRef','conditionRef','macro','compare','value','dice','bonus','target','test','onPass','onFail']
const name=x=>typeof x==='string'&&/^[\p{L}\p{N}_-]{1,36}$/u.test(x)&&!own(Object.prototype,x)
export const validRuleId=id=>typeof id==='string'&&/^[\p{L}\p{N}_-]{1,64}$/u.test(id)&&!own(Object.prototype,id)
const rule=ok=>{if(!ok)fail('TRIGGER_DEFINITION','请检查触发方式、比较条件与指令分支')}
const reference=ok=>{if(!ok)fail('TRIGGER_REFERENCE','请重新选择单值资料宏或已登记指令')}
const dice=ok=>{if(!ok)fail('TRIGGER_DICE','请检查骰子数量、面数、修正值与目标值')}
const modifier=n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000

// The condition engine uses nonnegative axes. Encode the relation, not the
// scalar, so negative and fractional inputs need no rounding or offset.
const equal={stat:'order',min:1,max:1}
const conditions={eq:equal,ne:{not:equal},lt:{stat:'order',max:0},lte:{stat:'order',max:1},
 gt:{stat:'order',min:2},gte:{stat:'order',min:1}}
function compare(actual,op,literal){
 let expected,order
 if(typeof actual==='number'&&Number.isFinite(actual)&&/^[+-]?\d+(?:\.\d+)?$/.test(literal)){
  const n=Number(literal)
  if(Number.isFinite(n))expected=n
 }else if(op==='eq'||op==='ne'){
  if(typeof actual==='string')expected=literal
  if(typeof actual==='boolean'){
   try{[expected]=decode(literal,{type:'BOOLEAN'})}catch{/* no boolean evidence */}
  }
 }
 if(expected!=null)order=actual===expected?1:actual<expected?0:2
 return evidenceValue(conditions[op],{stat:{order}})
}

// Only confirmed changes have an edge. Starting outside permits the first
// true observation to enter, but never invents a first departure.
const edges=inspectStateTopology({key:'match',values:['outside','inside']},{
 domain:'match',start:'outside',nodes:[
  {id:'outside',value:'outside',next:['inside'],ongoing:true},
  {id:'inside',value:'inside',next:['outside'],ongoing:true}
 ]})
export const conditionLimits=Object.freeze({depth:4,nodes:32})
const comparisons=['macro','compare','value']
const fields=[...comparisons,'conditionRef']
const nodeKeys=['all','any',...fields]
const branch=node=>own(node,'all')?'all':own(node,'any')?'any':null

// The editor uses the original leaves, including incomplete draft comparisons.
// Runtime callers first validate the entire tree, including unused branches.
export function triggerLeaves(trigger){
 if(!trigger.when)return trigger.mode==='turn'||trigger.ruleRef?[]:[trigger]
 const leaves=[]
 function visit(node){
  const op=branch(node)
  if(op)node[op].forEach(visit)
  else leaves.push(node)
 }
 visit(trigger.when)
 return leaves
}

export function triggerSources(triggers,rules=[]){
 const macros=new Set(),refs=new Set(),shared=new Map()
 function include(t){
  for(const leaf of triggerLeaves(t)){
   if(leaf.macro)macros.add(leaf.macro)
   if(leaf.conditionRef)refs.add(leaf.conditionRef)
  }
 }
 for(const t of triggers??[])if(t.enabled){
  if(t.ruleRef){
   if(!shared.has(t.ruleRef)){
    const item=rules.find(r=>r.id===t.ruleRef)
    reference(item)
    shared.set(t.ruleRef,item)
    include(item)
   }
  }else include(t)
  if(t.bonus)macros.add(t.bonus)
 }
 return {macros,refs,shared}
}

function dataKeys(item,allowed){
 rule(item&&typeof item==='object'&&Object.getPrototypeOf(item)===Object.prototype)
 const props=Reflect.ownKeys(item)
 for(const k of props){
  const prop=Object.getOwnPropertyDescriptor(item,k)
  rule(allowed.includes(k)&&prop.enumerable&&own(prop,'value'))
 }
 return props
}
function checkLeaf(node){
 if(own(node,'conditionRef')){
  const id=node.conditionRef
  rule(!comparisons.some(k=>own(node,k))&&typeof id==='string'&&!!id&&id.trim()===id&&id.length<=200&&!own(Object.prototype,id))
  return
 }
 rule(comparisons.every(k=>own(node,k))&&name(node.macro)&&typeof node.compare==='string'&&own(conditions,node.compare)&&
  typeof node.value==='string'&&!!node.value.trim())
 if(!['eq','ne'].includes(node.compare))rule(/^[+-]?\d+(?:\.\d+)?$/.test(node.value)&&Number.isFinite(Number(node.value)))
}
function checkTree(root){
 let remaining=conditionLimits.nodes
 function visit(node,depth){
  rule(--remaining>=0)
  const props=dataKeys(node,nodeKeys),op=branch(node)
  if(!op){rule(depth>0);checkLeaf(node);return}
  const children=node[op]
  rule(depth<conditionLimits.depth&&props.length===1&&Array.isArray(children)&&
   Object.getPrototypeOf(children)===Array.prototype&&children.length>0&&children.length<=remaining&&
   Reflect.ownKeys(children).length===children.length+1)
  for(let i=0;i<children.length;i++){
   const prop=Object.getOwnPropertyDescriptor(children,i)
   rule(prop?.enumerable&&own(prop,'value'))
   visit(prop.value,depth+1)
  }
 }
 visit(root,0)
}
function plan(t){
 dataKeys(t,keys)
 rule(name(t.name)&&typeof t.enabled==='boolean'&&['turn','condition','enter','leave'].includes(t.mode))
 if(own(t,'ruleRef')){
  rule(t.mode!=='turn'&&validRuleId(t.ruleRef)&&!own(t,'when')&&!fields.some(key=>own(t,key)))
 }else if(t.mode==='turn'||own(t,'when')){
  rule(!fields.some(key=>own(t,key)))
  if(own(t,'when')){rule(t.mode!=='turn');checkTree(t.when)}
 }else checkLeaf(t)
 for(const key of ['bonus','onPass','onFail'])if(own(t,key))rule(name(t[key]))
 if(!own(t,'dice')){
  rule(own(t,'onPass')&&!['bonus','target','test','onFail'].some(key=>own(t,key)))
  return null
 }
 const parsed=typeof t.dice==='string'&&/^([1-9]\d{0,2})?d([1-9]\d{0,6})([+-]\d{1,7})?$/i.exec(t.dice)
 dice(parsed)
 const count=Number(parsed[1]??1),sides=Number(parsed[2]),fixed=Number(parsed[3]??0)
 dice(count<=100&&sides>=2&&sides<=1000000&&modifier(fixed))
 if(own(t,'target')){
  dice(typeof t.target==='string'&&/^[+-]?\d+$/.test(t.target)&&Number.isSafeInteger(Number(t.target)))
  rule(['gte','lte'].includes(t.test))
 }else rule(!own(t,'test')&&!own(t,'onFail'))
 return {count,sides,fixed}
}
function validateOperands(t,config){
 function checkMacro(id,leaf){
  const entries=config?.macros
  reference(Array.isArray(entries))
  const found=entries.filter(m=>m?.name===id)
  reference(found.length===1&&singleSubject(found[0].subject))
  if(found[0].mode==='membership'){
   reference(!!leaf)
   rule(leaf.compare==='eq'&&['是','否'].includes(leaf.value))
  }else reference(found[0].mode==='value')
 }
 for(const leaf of triggerLeaves(t))if(leaf.macro)checkMacro(leaf.macro,leaf)
 if(t.bonus)checkMacro(t.bonus)
}

// The editor can try a predicate before a trigger even has an action.
// Keep randomness, edge history and command bindings out of this path.
export function validateRule(item,macros){
 checkTree(item.when)
 validateOperands(item,{macros})
}
export function compileTriggerCondition(when,macros){
 validateRule({when},macros)
 const trigger=immutableValue({enabled:true,when},'TRIGGER_DEFINITION')
 return {trigger,evaluate:(facts,groups)=>matchCondition(trigger.when,facts,groups)}
}

export function validateTrigger(t,config){
 plan(t)
 if(t.ruleRef)reference(config?.rules?.filter(item=>item.id===t.ruleRef).length===1)
 validateOperands(t,config)
 for(const key of ['onPass','onFail'])if(own(t,key)){
  const entries=config?.commands
  reference(Array.isArray(entries)&&entries.filter(c=>c?.name===t[key]).length===1)
 }
 return immutableValue(t,'TRIGGER_DEFINITION')
}

function roll({count,sides},random){
 const width=2**32,limit=width-width%sides,faces=[]
 try{
  let pool,index=0
  // Discard the partial interval at the top of uint32. A broken source
  // must fail closed rather than run forever or fall back to biased draws.
  for(let draws=0;faces.length<count&&draws<count+64;draws++){
   let n
   if(random===undefined){
    if(!pool||index===pool.length){
     pool=globalThis.crypto.getRandomValues(new Uint32Array(count-faces.length))
     index=0
    }
    n=pool[index++]
   }else n=random()
   if(!Number.isInteger(n)||n<0||n>=width)break
   if(n<limit)faces.push(n%sides+1)
  }
  if(faces.length===count)return Object.freeze(faces)
 }catch{/* never forward provider errors */}
 fail('TRIGGER_RANDOM','未取得有效的掷骰结果')
}
// Standard groups are already projected on the same authorized snapshot.
// Collapse each explicit set of parentheses using the engine's three-valued
// logic. A private input is unknown, never an implicit negative.
function combined(node,lookup,groups){
 const op=branch(node)
 if(op)return combineTruth(op,node[op].map(child=>combined(child,lookup,groups)))
 if(node.conditionRef){
  const result=groups?.get(node.conditionRef)?.matched??null
  rule(result===null||typeof result==='boolean')
  return result
 }
 return compare(lookup(node.macro),node.compare,node.value)
}

// Only checked definitions reach this read-only path. Trigger actions
// and segment filtering can consume the same decision independently.
export function matchCondition(when,facts,groups){
 return combined(when,name=>facts.get(name)??null,groups)
}

const idle=matched=>Object.freeze({matched,fired:false,command:null,roll:null})
export function evaluateTrigger(trigger,{read,previous=null,condition=null,groups,random}={}){
 const pool=plan(trigger),t=trigger.when?immutableValue(trigger,'TRIGGER_DEFINITION'):{...trigger}
 rule(previous===null||typeof previous==='boolean')
 if(!t.enabled)return idle(null)
 const inputs=new Map()
 function lookup(key){
  if(!inputs.has(key)){
   try{inputs.set(key,read(key))}catch{fail('TRIGGER_READ','无法读取触发依据')}
  }
  return inputs.get(key)
 }
 if(t.conditionRef||t.ruleRef)rule(condition===null||typeof condition==='boolean')
 if(t.when)rule(groups==null||groups instanceof Map)
 const matched=t.mode==='turn'?true:(t.conditionRef||t.ruleRef)?condition:combined(t.when??t,lookup,groups)
 if(matched===null)return idle(null)
 const bonus=t.bonus?lookup(t.bonus):0
 if(!modifier(bonus))return idle(null)
 if(t.mode==='enter'||t.mode==='leave'){
  const to=matched?'inside':'outside'
  if(matched!==(t.mode==='enter')||!edges.direct(previous?'inside':'outside',to))return idle(matched)
 }else if(!matched)return idle(false)
 let result=null
 if(pool){
  const faces=roll(pool,random),modifier=pool.fixed+bonus
  const total=faces.reduce((sum,n)=>sum+n,modifier)
  const passed=t.test?compare(total,t.test,t.target):null
  result=Object.freeze({faces,modifier,total,passed})
 }
 return Object.freeze({matched,fired:true,command:(result?.passed===false?t.onFail:t.onPass)??null,roll:result})
}

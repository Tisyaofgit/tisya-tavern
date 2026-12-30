// A trigger projects a decision. Only its caller may settle the chosen
// command and advance the last confirmed observation in the same receipt.
import {decode,fail,own} from './common.mjs'
import {singleSubject} from './record-subjects.mjs'
import {evidenceValue} from './condition-engine.mjs'
import {inspectStateTopology} from './state-topology.mjs'

const keys=['name','enabled','mode','conditionRef','macro','compare','value','dice','bonus','target','test','onPass','onFail']
const name=x=>typeof x==='string'&&/^[\p{L}\p{N}_-]{1,36}$/u.test(x)&&!own(Object.prototype,x)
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
function plan(t){
 rule(t&&typeof t==='object'&&Object.getPrototypeOf(t)===Object.prototype&&
  Reflect.ownKeys(t).every(k=>{
   const field=Object.getOwnPropertyDescriptor(t,k)
   return keys.includes(k)&&field.enumerable&&own(field,'value')
  }))
 rule(name(t.name)&&typeof t.enabled==='boolean'&&['turn','condition','enter','leave'].includes(t.mode))
 if(t.mode==='turn'||own(t,'conditionRef')){
  rule(!['macro','compare','value'].some(key=>own(t,key)))
  if(own(t,'conditionRef')){
   const id=t.conditionRef
   rule(t.mode!=='turn'&&typeof id==='string'&&!!id&&id.trim()===id&&id.length<=200&&!own(Object.prototype,id))
  }
 }else{
  rule(name(t.macro)&&typeof t.compare==='string'&&own(conditions,t.compare)&&typeof t.value==='string'&&!!t.value.trim())
  if(!['eq','ne'].includes(t.compare))rule(/^[+-]?\d+(?:\.\d+)?$/.test(t.value)&&Number.isFinite(Number(t.value)))
 }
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
export function validateTrigger(t,config){
 plan(t)
 for(const key of ['macro','bonus'])if(own(t,key)){
  const entries=config?.macros
  reference(Array.isArray(entries))
  const found=entries.filter(m=>m?.name===t[key])
  reference(found.length===1&&singleSubject(found[0].subject))
  if(found[0].mode==='membership'){
   reference(key==='macro')
   rule(t.compare==='eq'&&['是','否'].includes(t.value))
  }else reference(found[0].mode==='value')
 }
 for(const key of ['onPass','onFail'])if(own(t,key)){
  const entries=config?.commands
  reference(Array.isArray(entries)&&entries.filter(c=>c?.name===t[key]).length===1)
 }
 return Object.freeze({...t})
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
const idle=matched=>Object.freeze({matched,fired:false,command:null,roll:null})
export function evaluateTrigger(trigger,{read,previous=null,condition=null,random}={}){
 const pool=plan(trigger),t={...trigger}
 rule(previous===null||typeof previous==='boolean')
 if(!t.enabled)return idle(null)
 function lookup(key){
  try{return read(key)}catch{fail('TRIGGER_READ','无法读取触发依据')}
 }
 const observed=t.macro?lookup(t.macro):null
 if(t.conditionRef)rule(condition===null||typeof condition==='boolean')
 const matched=t.mode==='turn'?true:t.conditionRef?condition:compare(observed,t.compare,t.value)
 if(matched===null)return idle(null)
 const bonus=!t.bonus?0:t.bonus===t.macro?observed:lookup(t.bonus)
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

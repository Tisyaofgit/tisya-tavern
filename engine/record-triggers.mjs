// A trigger projects a decision. Only its caller may settle the chosen
// command and advance the last confirmed observation in the same receipt.
import {decode,fail,immutableValue,own} from './common.mjs'
import {singleSubject} from './record-subjects.mjs'
import {parameterSlots,comparisonType} from './record-parameters.mjs'
export {comparisonType}
import {combineTruth,evidenceValue} from './condition-engine.mjs'
import {compileCalendarFields} from './world-clock.mjs'
import {compileDuration} from './state-transitions.mjs'
import {oncePerKey} from './service-batch.mjs'
import {inspectStateTopology} from './state-topology.mjs'

export const stateActions=Object.freeze(['activate','deactivate','onEnter','onLeave','onPulse','onMiss'])
const branchActions=Object.freeze(['onPass','onFail'])
export const commandKeys=t=>t.mode==='state'?stateActions:branchActions
export const timeKeys=Object.freeze(['clock','clockMacro','budget','every','pauseRef','onPulse','pulseRef','pulseDice','pulseBonus','pulseTarget','pulseTargetMacro','pulseTest','onMiss'])
const stateKeys=['name','enabled','mode','ruleRef','untilRef',...stateActions,...timeKeys]
const keys=['name','enabled','mode','when','ruleRef','conditionRef','macro','compare','value','valueMacro','dice','bonus','target','targetMacro','test','onPass','onFail']
const allKeys=[...new Set([...keys,...stateKeys])]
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
export function compatibleComparison(op,left,right){
 if(!own(conditions,op))return false
 if(op==='eq'||op==='ne')return left==null||right==null||left===right
 return (left==null||left==='number')&&(right==null||right==='number')
}
export function checkComparison(op,left,right){
 if(!compatibleComparison(op,left,right))fail('MACRO_COMPARE','请选择同类型的单值资料宏。只有数字可以比较大小。')
}
function typedComparison(left,op,right,stats){
 let order
 if(typeof left===typeof right&&compatibleComparison(op,typeof left,typeof right)){
  if(Number.isFinite(left)&&Number.isFinite(right))order=left===right?1:left<right?0:2
  else if(typeof left==='boolean'||typeof left==='string'&&left.trim()&&right.trim())order=left===right?1:0
 }
 if(stats){
  stats.macroComparisons=(stats.macroComparisons??0)+1
  if(order===undefined)stats.comparisonUnknown=(stats.comparisonUnknown??0)+1
 }
 return evidenceValue(conditions[op],{stat:{order}})
}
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
export const conditionLimits=Object.freeze({depth:4,nodes:32,ruleDepth:16,ruleNodes:512})
const comparisons=['macro','compare','value','valueMacro']
const fields=[...comparisons,'conditionRef']
const nodeKeys=['all','any','ruleRef',...fields]
const branch=node=>own(node,'all')?'all':own(node,'any')?'any':null

// Leaves belong to their own editor. Shared children are references, not
// editable copies of another rule's tree.
function localTree(t){
 if(!t.when)return {leaves:t.mode==='turn'||own(t,'ruleRef')?[]:[t],nodes:0}
 const leaves=[]
 let nodes=0
 function visit(node,depth){
  rule(++nodes<=conditionLimits.nodes)
  const op=branch(node)
  if(op){
   rule(depth<conditionLimits.depth&&Array.isArray(node[op]))
   for(const child of node[op])visit(child,depth+1)
  }else leaves.push(node)
 }
 visit(t.when,0)
 return {leaves,nodes}
}
export const triggerLeaves=t=>localTree(t).leaves

const defined=ok=>{if(!ok)fail('MACRO_RULE','请重新选择有效的共享条件。')}
const within=ok=>{if(!ok)fail('MACRO_RULE_LIMIT','共享条件的引用层数或节点总数超出限制。')}
function inputs(){
 return {macros:new Set(),refs:new Set(),shared:new Map(),depth:0,nodes:0}
}
function merge(target,source){
 for(const key of source.macros)target.macros.add(key)
 for(const key of source.refs)target.refs.add(key)
 for(const [id,item] of source.shared)target.shared.set(id,item)
 target.depth=Math.max(target.depth,source.depth)
}

function directInputs(t){
 const source=inputs(),{leaves,nodes}=localTree(t)
 source.localNodes=nodes
 const children=new Set()
 if(own(t,'ruleRef'))children.add(t.ruleRef)
 if(t.mode==='state'){
  if(t.untilRef)children.add(t.untilRef)
  if(t.pauseRef)children.add(t.pauseRef)
  if(t.pulseRef)children.add(t.pulseRef)
  if(t.pulseBonus)source.macros.add(t.pulseBonus)
  if(t.clockMacro)source.macros.add(t.clockMacro)
 }
 for(const leaf of leaves){
  if(own(leaf,'ruleRef'))children.add(leaf.ruleRef)
  else if(leaf.macro){
   source.macros.add(leaf.macro)
   const right=parameterSlots.comparison.reference(leaf)
   if(right)source.macros.add(right)
  }
  else if(leaf.conditionRef)source.refs.add(leaf.conditionRef)
 }
 return {source,children,nodes}
}

// Reuse only a pure verdict within one authorized read. Keep the most
// recent scalar inputs, never the mutable facts map or an action. Child
// verdicts are inputs in their own right, so a stable child stops fan-out.
export function ruleProjector(groups,stats={}){
 const plans=new Map()
 function plan(item){
  const {source,children}=directInputs(item)
  const keys=[...source.macros],refs=[...source.refs],ids=[...children]
  let last,value
  return (facts,decisions)=>{
   const inputs=[]
   for(const key of keys)inputs.push(facts.get(key)??null)
   for(const ref of refs)inputs.push(groups.get(ref)?.matched??null)
   for(const id of ids)inputs.push(decisions.get(id)??null)
   if(last&&inputs.every((v,i)=>Object.is(v,last[i]))){
    stats.ruleHits=(stats.ruleHits??0)+1
   }else{
    value=matchCondition(item.when,facts,groups,decisions,stats)
    last=inputs
    stats.ruleEvaluations=(stats.ruleEvaluations??0)+1
   }
   return value
  }
 }
 return (shared,facts,decisions=new Map())=>{
  // The graph supplies children before parents. Sibling consumers may
  // borrow a map only for the same boundary, including unknown results.
  for(const [id,item] of shared)if(!decisions.has(id)){
   const evaluate=oncePerKey(plans,item,()=>plan(item))
   decisions.set(id,evaluate(facts,decisions))
  }
  return decisions
 }
}

// One index per program/read. Resolve definitions in child-first order,
// without flattening repeated paths. Heights are memoized too: visiting a
// node first on a short path must not hide a longer path through it later.
export function ruleGraph(rules=[],inspect){
 const index=new Map(),visiting=new Set(),done=new Map()
 for(const item of rules){
  defined(validRuleId(item?.id)&&!index.has(item.id))
  index.set(item.id,item)
 }
 function visit(id){
  if(done.has(id))return done.get(id)
  if(visiting.has(id))fail('MACRO_RULE_CYCLE','共享条件不能直接或间接引用自己。')
  const item=index.get(id)
  defined(item)
  visiting.add(id)
  try{
   inspect?.(item)
   const result=describe(item)
   result.depth++
   within(result.depth<=conditionLimits.ruleDepth)
   result.shared.set(id,item)
   done.set(id,result)
   return result
  }finally{visiting.delete(id)}
 }
 function describe(t){
  const {source,children,nodes}=directInputs(t)
  if(t.bonus)source.macros.add(t.bonus)
  const target=(t.mode==='state'?parameterSlots.pulseTarget:parameterSlots.target).reference(t)
  for(const id of children)merge(source,visit(id))
  if(target){
   // The threshold is needed for the roll, but never defines an entry.
   if(t.mode!=='state')source.eventMacros=new Set(source.macros)
   source.macros.add(target)
  }
  source.nodes=nodes
  for(const id of source.shared.keys())source.nodes+=done.get(id).localNodes
  within(source.nodes<=conditionLimits.ruleNodes)
  return source
 }
 return {visit,describe}
}

export function triggerSources(triggers,rules=[],inspect){
 const graph=ruleGraph(rules,inspect),total=inputs(),byTrigger=new Map()
 for(const t of triggers??[])if(t.enabled){
  const source=graph.describe(t)
  byTrigger.set(t,source)
  merge(total,source)
  total.nodes=Math.max(total.nodes,source.nodes)
 }
 return {...total,byTrigger}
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
 if(own(node,'ruleRef')){
  rule(!fields.some(k=>own(node,k)))
  defined(validRuleId(node.ruleRef))
  return
 }
 if(own(node,'conditionRef')){
  const id=node.conditionRef
  rule(!comparisons.some(k=>own(node,k))&&typeof id==='string'&&!!id&&id.trim()===id&&id.length<=200&&!own(Object.prototype,id))
  return
 }
 rule(own(node,'macro')&&name(node.macro)&&own(node,'compare')&&typeof node.compare==='string'&&own(conditions,node.compare)&&
  parameterSlots.comparison.valid(node))
 if(own(node,'valueMacro'))return
 rule(typeof node.value==='string'&&!!node.value.trim())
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
const stateDefinition=ok=>{if(!ok)fail('MACRO_STATE','请选择不同的开始与结束条件，并用两条设值指令写入同一字段的两个不同值。')}
const timing=ok=>{if(!ok)fail('MACRO_TIME','请检查时钟、有效时长、暂停条件和周期指令。')}
const interval=value=>typeof value==='string'&&/^[1-9]\d*$/.test(value)&&Number.isSafeInteger(Number(value))
// The period owns the occurrence. Reuse the existing predicate, modifier,
// comparison and unbiased roll semantics without emitting a second trigger.
export function pulseAction(t){
 return {name:t.name,enabled:t.enabled,onPass:t.onPulse,
  ...(t.pulseRef?{mode:'condition',ruleRef:t.pulseRef}:{mode:'turn'}),
  ...(t.pulseDice?{dice:t.pulseDice,test:t.pulseTest,
   ...(t.pulseTargetMacro?{targetMacro:t.pulseTargetMacro}:{target:t.pulseTarget})}:{}),
  ...(t.pulseBonus?{bonus:t.pulseBonus}:{}),...(t.onMiss?{onFail:t.onMiss}:{})}
}
function statePlan(t){
 if(timeKeys.some(k=>own(t,k))){
  timing(t.clock==='world'?!own(t,'clockMacro'):t.clock==='macro'&&name(t.clockMacro))
  timing(own(t,'budget')||own(t,'every'))
  if(own(t,'budget'))timing(interval(t.budget))
  if(own(t,'every')||own(t,'onPulse'))timing(interval(t.every)&&name(t.onPulse))
  if(own(t,'pulseRef'))timing(validRuleId(t.pulseRef)&&t.every)
  if(own(t,'pulseDice')){
   timing(t.every&&typeof t.pulseDice==='string'&&parameterSlots.pulseTarget.valid(t)&&
    (!own(t,'pulseBonus')||name(t.pulseBonus))&&(!own(t,'onMiss')||name(t.onMiss)&&t.onMiss!==t.onPulse))
   plan(pulseAction(t))
  }else timing(!['pulseBonus','pulseTarget','pulseTargetMacro','pulseTest','onMiss'].some(k=>own(t,k)))
  if(own(t,'pauseRef'))timing(validRuleId(t.pauseRef)&&![t.ruleRef,t.untilRef].includes(t.pauseRef))
 }
 stateDefinition(validRuleId(t.ruleRef)&&(own(t,'untilRef')?validRuleId(t.untilRef):!!t.budget)&&t.ruleRef!==t.untilRef&&
  name(t.activate)&&name(t.deactivate)&&t.activate!==t.deactivate)
 for(const key of ['onEnter','onLeave'])if(own(t,key))stateDefinition(name(t[key]))
}
export function triggerCommands(t){
 return commandKeys(t).map(k=>t[k]).filter(Boolean)
}

// A state has one authoritative cell. Its two setters may share it, but
// no concurrent automatic action may replace its value in that same turn.
export function validateStateTriggers(triggers=[],commands=[],macros=[],calendar){
 if(!triggers.some(t=>t.mode==='state'))return
 const byName=new Map(commands.map(c=>[c.name,c]))
 const address=c=>JSON.stringify([c.table,c.recordId,c.field])
 const reserved=new Set(),pulses=new Set(),clocks=new Set()
 const conflict=()=>fail('MACRO_STATE_CONFLICT','同一状态字段只能由一条启用的持续状态管理。请检查其他触发器和附加指令。')
 for(const t of triggers)if(t.mode==='state'){
  statePlan(t)
  if(t.clockMacro){
   const clock=macros.find(m=>m.name===t.clockMacro)
   const measured=clock?.mode==='calendar'&&clock.output==='total'
   timing(measured||clock?.mode==='value'&&clock.subject==='record')
   const source=measured?calendar?.root(clock.field):clock
   if(t.enabled&&source)clocks.add(address(source))
  }
  for(const id of [t.onPulse,t.onMiss])if(id)timing(byName.get(id)?.op==='add')
  const start=byName.get(t.activate),stop=byName.get(t.deactivate)
  stateDefinition(start?.op==='set'&&stop?.op==='set'&&address(start)===address(stop)&&
   !start.valueMacro&&!stop.valueMacro&&start.value!==stop.value&&triggerCommands(t).every(k=>byName.has(k)))
  if(!t.enabled)continue
  for(const id of [t.onPulse,t.onMiss])if(id){
   if(pulses.has(id))fail('MACRO_TIME_CONFLICT','周期指令不能被其他自动动作重复调用。')
   pulses.add(id)
  }
  const cell=address(start)
  if(reserved.has(cell))conflict()
  reserved.add(cell)
 }
 for(const t of triggers)if(t.enabled){
  const effects=t.mode==='state'?[t.onEnter,t.onLeave]:[t.onPass,t.onFail]
  if(effects.some(k=>pulses.has(k)))fail('MACRO_TIME_CONFLICT','周期指令不能被其他自动动作重复调用。')
  for(const k of commandKeys(t)){
   const command=byName.get(t[k])
   if(!command)continue
   const cell=address(command)
   if(clocks.has(cell))fail('MACRO_TIME_CONFLICT','不能由同一批自动指令推进计时来源。')
   if(k!=='activate'&&k!=='deactivate'&&reserved.has(cell))conflict()
  }
 }
}
function plan(t){
 const props=dataKeys(t,allKeys)
 rule(name(t.name)&&typeof t.enabled==='boolean')
 if(t.mode==='state'){
  stateDefinition(props.every(k=>stateKeys.includes(k)))
  statePlan(t)
  return null
 }
 rule(['turn','condition','enter','leave','change'].includes(t.mode)&&props.every(k=>keys.includes(k)))
 if(t.mode==='change'){
  rule(name(t.macro)&&!['conditionRef','ruleRef','when','compare','value','valueMacro'].some(k=>own(t,k)))
 }else if(own(t,'ruleRef')){
  rule(t.mode!=='turn'&&validRuleId(t.ruleRef)&&!own(t,'when')&&!fields.some(key=>own(t,key)))
 }else if(t.mode==='turn'||own(t,'when')){
  rule(!fields.some(key=>own(t,key)))
  if(own(t,'when')){rule(t.mode!=='turn');checkTree(t.when)}
 }else checkLeaf(t)
 for(const key of ['bonus','onPass','onFail'])if(own(t,key))rule(name(t[key]))
 if(!own(t,'dice')){
  rule(own(t,'onPass')&&!['bonus','target','targetMacro','test','onFail'].some(key=>own(t,key)))
  return null
 }
 const parsed=typeof t.dice==='string'&&/^([1-9]\d{0,2})?d([1-9]\d{0,6})([+-]\d{1,7})?$/i.exec(t.dice)
 dice(parsed)
 const count=Number(parsed[1]??1),sides=Number(parsed[2]),fixed=Number(parsed[3]??0)
 dice(count<=100&&sides>=2&&sides<=1000000&&modifier(fixed))
 if(own(t,'target')||own(t,'targetMacro')){
  dice(parameterSlots.target.valid(t))
  rule(['gte','lte'].includes(t.test))
 }else rule(!own(t,'test')&&!own(t,'onFail'))
 return {count,sides,fixed}
}
function validateOperands(t,config){
 function checkMacro(id,leaf){
  const entries=config?.macros
  reference(Array.isArray(entries))
  const found=entries.filter(m=>m?.name===id)
  reference(found.length===1)
  const [m]=found
  if(m.mode==='effective')return m
  if(m.mode==='bookReading'){
   rule(!!leaf&&(m.type==='number'||['eq','ne'].includes(leaf.compare)))
   return m
  }
  if(m.mode==='bookState'){
   rule(!!leaf&&['eq','ne'].includes(leaf.compare))
   return m
  }
  if(m.mode==='calendar'){
   if(m.output==='label'){
    reference(!!leaf)
    rule(t.mode==='change'||leaf.valueMacro||['eq','ne'].includes(leaf.compare))
   }
   return m
  }
  reference(singleSubject(m.subject))
  if(m.mode==='membership'){
   reference(!!leaf)
   rule(t.mode==='change'||leaf.valueMacro||leaf.compare==='eq'&&['是','否'].includes(leaf.value))
  }else reference(m.mode==='value')
  return m
 }
 for(const leaf of triggerLeaves(t))if(leaf.macro){
  const left=checkMacro(leaf.macro,leaf)
  if(leaf.valueMacro)checkComparison(leaf.compare,comparisonType(left),comparisonType(checkMacro(leaf.valueMacro,leaf)))
 }
 if(t.bonus)checkMacro(t.bonus)
 if(t.pulseBonus)checkMacro(t.pulseBonus)
 const slot=t.mode==='state'?parameterSlots.pulseTarget:parameterSlots.target
 const target=slot.reference(t)
 if(target)reference(slot.accepts(checkMacro(target)))
}

// The editor can try a predicate before a trigger even has an action.
// Keep randomness, edge history and command bindings out of this path.
export function validateRule(item,macros){
 checkTree(item.when)
 validateOperands(item,{macros})
}
export function compileTriggerCondition(when,macros,rules=[],id){
 validateRule({when},macros)
 const root=immutableValue(when,'TRIGGER_DEFINITION')
 defined(Array.isArray(rules)&&rules.length<=128)
 const drafts=immutableValue(rules,'MACRO_RULE')
 const ids=new Set()
 for(const draft of drafts){
  defined(validRuleId(draft?.id)&&!ids.has(draft.id))
  ids.add(draft.id)
 }
 // Only inspect reachable drafts. A partially edited unrelated predicate
 // must not affect the trial. A named root participates in cycle checks.
 const named=id!==undefined
 if(named)defined(validRuleId(id))
 const definitions=named?[{id,when:root},...drafts.filter(r=>r.id!==id)]:drafts
 const trigger=Object.freeze(named?{enabled:true,ruleRef:id}:{enabled:true,when:root})
 const sources=triggerSources([trigger],definitions,item=>{
  dataKeys(item,['id','name','when'])
  validateRule(item,macros)
 })
 return {trigger,sources,evaluate:(facts,groups,decisions,stats)=>named?decisions.get(id):matchCondition(root,facts,groups,decisions,stats)}
}

// The configured source may be a role. Check it again once the role has
// resolved to a concrete record, before consuming any randomness.
export function guardEventTarget(t,m,commands,recordId=m?.recordId){
 if(!recordId||m?.mode!=='value')return
 for(const command of commands)if((command.name===t.onPass||command.name===t.onFail)&&
  command.table===m.table&&command.recordId===recordId&&command.field===m.field)
  fail('MACRO_EVENT_CONFLICT','变化触发器不能写回自身观察的字段。')
}
export function validateTrigger(t,config,graph,calendar){
 plan(t)
 if(t.mode==='state'&&!graph)validateStateTriggers([t],config?.commands,config?.macros,
  compileCalendarFields(config?.calendarFields,config?.macros))
 if(t.ruleRef||t.when)(graph??ruleGraph(config?.rules,item=>validateRule(item,config?.macros))).describe(t)
 validateOperands(t,config)
 for(const key of ['onPass','onFail'])if(own(t,key)){
  const entries=config?.commands
  reference(Array.isArray(entries)&&entries.filter(c=>c?.name===t[key]).length===1)
 }
 if(t.mode==='change'){
  const m=config.macros.find(m=>m.name===t.macro)
  const root=m.mode==='calendar'?(calendar??compileCalendarFields(config.calendarFields,config.macros)).root(m.field):m
  guardEventTarget(t,root,config.commands??[])
 }
 return immutableValue(t,'TRIGGER_DEFINITION')
}

// The same unbiased integer draw is used for a committed book opportunity.
export function rollTriggerDie(sides){
 if(!Number.isSafeInteger(sides)||sides<1||sides>2**32)fail('TRIGGER_RANDOM','抽取范围无效');
 return roll({count:1,sides})[0];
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
function combined(node,lookup,groups,decisions,stats){
 const op=branch(node)
 if(op)return combineTruth(op,node[op].map(child=>combined(child,lookup,groups,decisions,stats)))
 if(node.ruleRef){
  const result=decisions?.get(node.ruleRef)??null
  rule(result===null||typeof result==='boolean')
  return result
 }
 if(node.conditionRef){
  const result=groups?.get(node.conditionRef)?.matched??null
  rule(result===null||typeof result==='boolean')
  return result
 }
 const left=lookup(node.macro),right=parameterSlots.comparison.read(node,lookup)
 return node.valueMacro?typedComparison(left,node.compare,right,stats):compare(left,node.compare,right)
}

// Only checked definitions reach this read-only path. Trigger actions
// and segment filtering can consume the same decision independently.
export function matchCondition(when,facts,groups,decisions,stats){
 return combined(when,name=>facts.get(name)??null,groups,decisions,stats)
}

const idle=matched=>Object.freeze({matched,fired:false,command:null,roll:null})
// The persisted field supplies the current node, never the preceding
// observation of the entry condition. Closing wins even on a tie.
function transition(t,active,decisions,expired=false){
 const start=decisions?.get(t.ruleRef)??null,stop=t.untilRef?(decisions?.get(t.untilRef)??null):false
 rule([active,start,stop].every(v=>v===null||typeof v==='boolean'))
 if(active===null||stop===null)return idle(null)
 const next=expired||stop?false:active||start
 if(next===null||!edges.direct(active?'inside':'outside',next?'inside':'outside'))return idle(next)
 return Object.freeze({matched:next,fired:true,command:next?t.activate:t.deactivate,
  effect:(next?t.onEnter:t.onLeave)??null,roll:null})
}
// A timed state has a private checkpoint in the same turn receipt as its
// effects. Its public on/off field remains the only state authority.
function timedTransition(t,active,decisions,clock,stats){
 const {prior,now,axis,binding,current,durationPlans}=clock
 const start=decisions.get(t.ruleRef)??null
 const stop=t.untilRef?(decisions.get(t.untilRef)??null):false
 const paused=t.pauseRef?(decisions.get(t.pauseRef)??null):false
 rule([active,start,stop,paused].every(v=>v===null||typeof v==='boolean'))
 const unknown=()=>({...idle(null),timer:{...prior,gap:true},timeUnknown:true})
 if(!Number.isSafeInteger(now)||now<0||active===null||stop===null||paused===null&&!stop)return unknown()
 const old=prior?.axis===axis?prior:null
 if(old&&now<old.at)return {...idle(null),timer:old,timeReversed:true}
 const timer={axis,at:now}
 if(!active){
  // A standing request cannot keep opening a fresh duration on expiry.
  if(old?.expired&&start!==false)timer.expired=true
  if(stop||paused||timer.expired)return {...idle(false),timer}
  if(start===null)return unknown()
  if(!start)return {...idle(false),timer}
 }
 const value=active?old?.value??null:null
 // Only the duration definition is common to sibling timers. Each accrual
 // still validates its own binding, permission and previous observation.
 const compile=()=>compileDuration({key:'record',clock:binding.clock,version:'1',
  ...(t.budget?{budget:Number(t.budget)}:{}),...(t.every?{every:Number(t.every)}:{})})
 const before=durationPlans?.size
 const planner=durationPlans&&typeof binding.clock==='string'
  ?oncePerKey(durationPlans,JSON.stringify([binding.clock,t.budget,t.every]),compile):compile()
 if(durationPlans&&stats){
  const built=durationPlans.size-before
  stats.durationPlanBuilds=(stats.durationPlanBuilds??0)+built
  stats.durationPlanHits=(stats.durationPlanHits??0)+1-built
 }
 // Unknown time is never credited retroactively. Only a fresh readable
 // observation establishes the next interval's left endpoint.
 const progress=planner.accrue({binding,current,permit:current,value,now},{
  paused:paused===true,stop,skip:old?.gap===true
 })
 const {expired,pulses}=progress
 const edge=transition(t,active,decisions,expired)
 if(!progress.value.end)timer.value=progress.value
 else if(expired&&start!==false)timer.expired=true
 return {...edge,timer,pulses,expired,
  paused:!value?.manual&&progress.value.manual,
  resumed:!!value?.manual&&!progress.value.manual&&!progress.value.end}
}
export function evaluateTrigger(trigger,{read,previous=null,condition=null,groups,decisions,active=null,clock,random,stats}={}){
 const pool=plan(trigger),t=trigger.when?immutableValue(trigger,'TRIGGER_DEFINITION'):{...trigger}
 rule(previous===null||typeof previous==='boolean')
 if(!t.enabled)return idle(null)
 if(t.clock){
  timing(clock&&decisions instanceof Map)
  return timedTransition(t,active,decisions,clock,stats)
 }
 if(t.mode==='state')return transition(t,active,decisions)
 const inputs=new Map()
 function lookup(key){
  if(!inputs.has(key)){
   try{inputs.set(key,read(key))}catch{fail('TRIGGER_READ','无法读取触发依据')}
  }
  return inputs.get(key)
 }
 if(t.conditionRef||t.ruleRef)rule(condition===null||typeof condition==='boolean')
 if(t.when)rule(groups==null||groups instanceof Map)
 if(t.mode==='change')rule(condition===null||typeof condition==='boolean')
 const matched=t.mode==='turn'?true:(t.mode==='change'||t.conditionRef||t.ruleRef)?condition:combined(t.when??t,lookup,groups,decisions,stats)
 if(matched===null)return idle(null)
 const bonus=t.bonus?parameterSlots.bonus.read(t,lookup):0
 if(!modifier(bonus))return idle(null)
 // Resolve the threshold before consuming an edge or any random draw.
 // A missing target is not the same as a failed check.
 const target=t.test?parameterSlots.target.read(t,lookup):null
 if(t.targetMacro&&stats){
  stats.targetReads=(stats.targetReads??0)+1
  if(target===null)stats.targetUnknown=(stats.targetUnknown??0)+1
 }
 if(t.test&&target===null)return idle(null)
 if(t.mode==='enter'||t.mode==='leave'){
  const to=matched?'inside':'outside'
  if(matched!==(t.mode==='enter')||!edges.direct(previous?'inside':'outside',to))return idle(matched)
 }else if(!matched)return idle(false)
 let result=null
 if(pool){
  const faces=roll(pool,random),modifier=pool.fixed+bonus
  const total=faces.reduce((sum,n)=>sum+n,modifier)
  const passed=t.test?compare(total,t.test,target):null
  result=Object.freeze({faces,modifier,total,passed})
 }
 return Object.freeze({matched,fired:true,command:(result?.passed===false?t.onFail:t.onPass)??null,roll:result})
}

// Single-value formulas and ordered modifiers are read projections. Only
// the calling dispatcher resolves and authorizes the underlying facts.
import {fail,immutableValue,own} from './common.mjs';
import {createDerivedFields,compileInfluenceRules} from './factor-registry.mjs';
import {evaluateExpression} from './mechanical_runtime.mjs';
import {parameterSlots} from './record-parameters.mjs';
import {validateRule,matchCondition} from './record-triggers.mjs';

export const effectiveOps=Object.freeze(['add','subtract','multiply','divide','min','max']);
const check=ok=>{if(!ok)fail('MACRO_EFFECTIVE','请检查有效值的基础来源、修正顺序、条件和循环引用。');};
const shape=(row,keys)=>row&&Object.getPrototypeOf(row)===Object.prototype&&Object.keys(row).every(k=>keys.includes(k));
const finite=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER;
const amountSlot=parameterSlots.amount;
export const numeric=m=>m?.mode==='bookReading'?m.type==='number':amountSlot.accepts(m);

// The influence engine already supplies add/multiply and bounds. Extend
// the host reducer set locally, through the same typed arithmetic runtime.
const operators=['subtract','divide'].map(key=>({
 key,version:1,dimension:key==='divide'?'scalar':'field',
 apply:(a,b)=>evaluateExpression({kind:'op',operator:key.toUpperCase(),args:[
  {kind:'literal',value:a},{kind:'literal',value:b}
 ]})
}));

export function renameEffective(m,from,to){
 if(m.mode==='effective'){
  if(m.base===from)m.base=to;
  for(const step of m.steps??[]){
   if(step.macro===from)step.macro=to;
   if(step.when?.macro===from)step.when.macro=to;
   if(step.when?.valueMacro===from)step.when.valueMacro=to;
  }
 }
 return m;
}

const skip=()=>{};
const empty=Object.freeze({expand:names=>new Set(names),refs:()=>new Set(),apply:skip,projector:()=>skip});
function compile(macros){
 if(!macros.some(m=>m.mode==='effective'))return empty;
 const byName=new Map(macros.map(m=>[m.name,m])),nodes=new Map(),rules=[];
 for(const macro of macros){
  if(macro.mode!=='effective')continue;
  const m=immutableValue(macro,'MACRO_EFFECTIVE');
  check(shape(m,['name','mode','base','steps'])&&numeric(byName.get(m.base))&&
   Array.isArray(m.steps)&&m.steps.length<=64);
  const refs=new Set([m.base]),rule='r'+nodes.size;
  const steps=m.steps.map((s,i)=>{
   check(shape(s,['op','macro','value','when'])&&effectiveOps.includes(s.op)&&amountSlot.valid(s));
   const source=amountSlot.reference(s);
   if(source){
    check(numeric(byName.get(source)));
    refs.add(source);
   }else check(finite(amountSlot.read(s)));
   if(own(s,'when')){
    check(shape(s.when,['macro','compare','value','valueMacro']));
    const names=new Set([s.when.macro]);
    if(own(s.when,'valueMacro'))names.add(s.when.valueMacro);
    try{validateRule({when:{all:[s.when]}},Array.from(names,k=>byName.get(k)));}catch{check(false);}
    // Either input may change whether this modifier applies, including
    // a forward reference to another formula. Both participate in cycles.
    for(const name of names)refs.add(name);
   }
   return {key:'s'+i,op:s.op,version:1};
  });
  rules.push({key:rule,steps});
  nodes.set(m.name,{m,rule,refs});
 }
 // Reject cycles at registration even if an edge is currently inactive.
 const checked=new Set(),checking=new Set();
 function visit(name){
  if(!nodes.has(name)||checked.has(name))return;
  check(!checking.has(name));
  checking.add(name);
  for(const ref of nodes.get(name).refs)visit(ref);
  checking.delete(name);checked.add(name);
 }
 for(const key of nodes.keys())visit(key);
 const reducer=compileInfluenceRules(rules,operators);
 function expand(names,settled){
  const out=new Set(names);
  for(const name of out){
   if(settled?.has(name))continue;
   for(const ref of nodes.get(name)?.refs??[])out.add(ref);
  }
  return out;
 }
 function compute({m,rule},input,stats){
  const base=input[m.base];
  if(!finite(base))return null;
  const active=[];
  for(const [i,s] of m.steps.entries()){
   if(s.when){
    const enabled=matchCondition(s.when,{get:key=>input[key]},null,null,stats);
    if(enabled===null)return null;
    if(!enabled)continue;
   }
   const amount=amountSlot.read(s,key=>input[key]);
   if(!finite(amount))return null;
   active.push({rule,step:'s'+i,id:String(i),amount,unit:'1'});
  }
  try{
   const value=reducer.resolve({rule,base,unit:'1'},active);
   stats.effectiveSteps+=active.length;
   return value;
  }catch(e){
   if(e?.code==='INFLUENCE_NUMBER'||e?.code==='INFLUENCE_OPERATION')return null;
   throw e;
  }
 }
 // A projection belongs to exactly one caller and authorized frame.
 // Build lazily on the first boundary. Each later boundary supplies all
 // inputs again, including explicit absence for fields no longer visible.
 function projector(names,stats={},settled){
  const requested=new Set([...names].filter(name=>nodes.has(name)&&!settled?.has(name)));
  if(!requested.size)return skip;
  const sources=[],definitions=[];
  let graph;
  for(const key of expand(requested,settled)){
   // Precomputed parents from this very render are input leaves. This
   // also keeps an unavailable parent unknown for its visible children.
   const node=settled?.has(key)?null:nodes.get(key);
   if(!node){sources.push(key);continue;}
   definitions.push({key,needs:[...node.refs],compute:input=>{
    const value=compute(node,input,stats);
    stats.effectiveReads++;
    if(value===null)stats.effectiveUnknown++;
    return value;
   }});
  }
  return values=>{
   const frame={};
   for(const key of sources){
    const v=settled?.has(key)?settled.get(key):values.get(key);
    frame[key]=Number.isFinite(v)||typeof v==='boolean'||typeof v==='string'?v:null;
   }
   if(graph)graph.accept(graph.plan(frame));
   else{
    stats.effectiveReads??=0;stats.effectiveSteps??=0;stats.effectiveUnknown??=0;
    graph=createDerivedFields({sources:frame,rules:definitions});
   }
   for(const key of requested){
    const value=graph.read(key);
    if(value===null)values.delete(key);
    else values.set(key,value);
   }
  };
 }
 function apply(names,values,stats){projector(names,stats)(values);}
 return Object.freeze({expand,apply,projector,refs:name=>new Set(nodes.get(name)?.refs)});
}

// The owning program freezes its declarations. Draft arrays stay uncached.
const indexes=new WeakMap();
export function effectiveIndex(macros){
 if(indexes.has(macros))return indexes.get(macros);
 const plan=compile(macros);
 if(Object.isFrozen(macros))indexes.set(macros,plan);
 return plan;
}

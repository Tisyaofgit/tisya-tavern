// A turn may span many boundaries. Plan them on the original counter, then
// return a single write set to the workspace. Never mutate the borrowed view.
import {digest,fail} from './common.mjs';
import {Timeline,phase} from './timeline.mjs';
import {evaluateTrigger,matchCondition,pulseAction,ruleGraph} from './record-triggers.mjs';
import {parameterSlots} from './record-parameters.mjs';

const coordinate=(item,id=item.recordId)=>JSON.stringify([item.table,id,item.field]);
const limit=8192;
const tooMany=()=>fail('MACRO_TIME_LIMIT','逐次判定的边界过多，请分段推进。');
const none=new Map();

export function createPulsePlan(config,{calendar,facts,groups,targets,reproject,index,bindings,apply,current,stats}){
 const graph=ruleGraph(config.rules);
 const macros=new Map(config.macros.map(m=>[m.name,m])),commands=new Map(config.commands.map(c=>[c.name,c]));
 const operand=name=>parameterSlots.command.reference(commands.get(name));
 const aliases=new Map(Object.entries(bindings).map(([k,b])=>[coordinate({...b,table:b.tableId}),k]));
 const cell=m=>coordinate(m,m.recordId??targets.get(m.name));
 const axis=m=>m?cell(m):'world';
 const source=m=>m?.mode==='calendar'?calendar.root(m.field):m;
 const positions=new Map(),readouts=[];
 for(const m of config.macros){
  if(m.mode==='value'&&facts.has(m.name))positions.set(m.name,cell(m));
  if(m.mode==='calendar'&&(facts.has(m.name)||facts.has(source(m)?.name)))readouts.push([m,axis(source(m))]);
 }
 // Only a prior authorized, unchanged observation can stand in for a
 // non-clock input between turns. Persist its fingerprint, never its text.
 const sample=(m,changes)=>{
  const {name}=m;
  if(m.mode==='calendar'){
   const binding=aliases.get(axis(source(m)));
   if(binding&&Object.hasOwn(changes,binding)){
    const point=calendar.project(root=>calendar.counter(root,changes[binding]))(m.field);
    const value=point?.[m.output];
    return [value==null?null:digest([point.axis,value]),value];
   }
  }
  const k=positions.get(name),alias=aliases.get(k);
  const v=alias&&Object.hasOwn(changes,alias)?changes[alias]:facts.get(name);
  return [k??targets.get(name),v];
 };
 // Compare semantic sources, not their display names. Nested formulas and
 // rule graphs are fingerprinted once per referenced node in this turn.
 const versions=new Map(),ruleVersions=new Map();
 function inputVersion(name){
  if(!versions.has(name)){
   const {name:label,separator,...m}=macros.get(name);
   if(m.mode==='effective'){
    m.base=inputVersion(m.base);
    m.steps=m.steps.map(step=>({...step,...referenceVersion(parameterSlots.amount,step),
     ...(step.when?{when:predicate(step.when)}:{})}));
   }else if(m.mode==='calendar'){
    const root=source(m);
    m.field=[root?inputVersion(root.name):null,calendar.chain(m.field).map(({step,offset,parts})=>[step,offset,parts])];
   }
   versions.set(name,digest(m));
  }
  return versions.get(name);
 }
 // Preserve the original literal fingerprint. A macro binds to its
 // definition, never its display name or this turn's sampled value.
 function referenceVersion(slot,row,key=slot.ref){
  const ref=slot.reference(row);
  return ref?{[key]:inputVersion(ref)}:null;
 }
 const parameterVersion=(slot,row)=>referenceVersion(slot,row,'source')??row[slot.literal];
 function predicate(node){
  if(node.all)return {all:node.all.map(predicate)};
  if(node.any)return {any:node.any.map(predicate)};
  if(node.macro)return {...node,macro:inputVersion(node.macro),...referenceVersion(parameterSlots.comparison,node)};
  if(!node.ruleRef)return node;
  const id=node.ruleRef;
  if(!ruleVersions.has(id))ruleVersions.set(id,digest(predicate(graph.visit(id).shared.get(id).when)));
  return {ruleRef:ruleVersions.get(id)};
 }
 function evidence(key,names,refs){
  const reads=[...index.expand(names)].map(name=>macros.get(name));
  const observed=reads.filter(x=>x.mode!=='effective'&&
   (x.mode==='membership'||axis(source(x))!==key));
  const proof=changes=>digest([observed.map(x=>sample(x,changes)),refs]);
  return {observed,proof};
 }
 function bind(t,clock){
  const m=macros.get(t.clockMacro),root=source(m),key=axis(root);
  const boundary=at=>m?.mode==='calendar'?calendar.boundary(m.field,at):at;
  const now=m?.mode==='calendar'?calendar.readRoot(m.field):clock.now;
  const payment=operand(t.onPulse);
  const action=t.pulseRef||t.pulseDice||payment?pulseAction(t):null;
  const inputs=action?graph.describe(action):null;
  if(inputs)for(const ref of [payment,operand(t.onMiss)])if(ref)inputs.macros.add(ref);
  const refs=[...inputs?.refs??[]].map(id=>[groups.get(id)?.revision,groups.get(id)?.matched]);
  const {observed,proof}=evidence(key,inputs?.macros??[],refs);
  // Display titles and command labels do not grant a new payment. Changing
  // operands, a nested rule or the formula does not reprice elapsed time.
  const effects=[t.onPulse,t.onMiss].map(name=>{
   if(!name)return null;
   const c=commands.get(name);
   return [coordinate(c),parameterVersion(parameterSlots.command,c)];
  });
  const edition=t.onPulse?digest([effects,t.pulseRef&&predicate({ruleRef:t.pulseRef}),t.pulseDice,
   t.pulseBonus&&inputVersion(t.pulseBonus),parameterVersion(parameterSlots.pulseTarget,t),t.pulseTest]):null;
  const prior=clock.prior;
  if(prior?.value&&Number.isSafeInteger(clock.now)){
   if(prior.axis!==clock.axis)stats.timeRebased++;
   else if(prior.edition!==edition&&(prior.edition||action)&&prior.at<=clock.now){
    clock.prior={...prior,gap:true};
    stats.timeRebased++;
   }
  }
  // The expiry effect has its own evidence. An external change to that
  // amount must not invalidate a separate stream of earlier payments.
  let exit;
  const amount=t.budget&&operand(t.onLeave);
  if(amount){
   const c=commands.get(t.onLeave);
   exit=evidence(key,[amount],[coordinate(c),c.op,inputVersion(amount)]);
   exit.stable=prior?.exitProof===exit.proof({});
  }
  return {key,boundary,now,action,inputs,edition,proof,observed,exit,stable:!action||prior?.proof===proof({})};
 }

 // All consumers on the same physical axis see one pre-effect frame per
 // instant. Project elapsed counters and sibling fields from that instant,
 // including a partial interval whose endpoint was reached long ago.
 function projectValues(key,at,changes){
  const values=new Map(facts);
  for(const [name,k] of positions){
   const alias=aliases.get(k);
   if(k===key)values.set(name,at);
   else if(alias&&Object.hasOwn(changes,alias))values.set(name,changes[alias]);
  }
  const project=calendar.project(root=>({total:axis(root)===key?at:changes[aliases.get(axis(root))]}));
  for(const [m,owner] of readouts)if(owner===key||Object.hasOwn(changes,aliases.get(owner))){
   const value=project(m.field)?.[m.output];
   if(value==null)values.delete(m.name);
   else values.set(m.name,value);
  }
  reproject?.(values);
  return values;
 }
 function decisionsFor(values){
  const decisions=new Map();
  return (plan,t)=>{
   for(const [id,item] of plan.inputs.shared)if(!decisions.has(id))
    decisions.set(id,matchCondition(item.when,values,groups,decisions,stats));
   return evaluateTrigger(plan.action,{stats,read:name=>values.get(name)??null,
    condition:t.pulseRef?decisions.get(t.pulseRef)??null:null});
  };
 }

 function settle(jobs,selected,values){
  const changes={},used=new Set(),queues=new Map();
  stats.exitUnknown=0;
  const applyOne=(name,count=1,inputs)=>{
   apply([name],values,count>1?new Map([[name,count]]):none,changes,inputs);
   used.add(name);
  };
  let total=0,checkExits=false;
  for(const job of jobs){
   const {clock,t,result,plan}=job;
   if(result.timeReversed||result.timeUnknown)continue;
   const timer=result.timer;
   if(plan.edition)timer.edition=plan.edition;
   const count=result.pulses??0;
   const exit=result.expired&&result.fired;
   if(!count&&!exit)continue;
   const every=Number(t.every),old=clock.prior.value;
   // accrue() has already handled gaps, pauses, and the exclusive endpoint.
   // Use the remaining fraction at the previous checkpoint, not now % every.
   const at=i=>plan.boundary(old.at+((i-1)*every+(every-old.elapsed%every)));
   const ends=exit?plan.boundary(old.at+(Number(t.budget)-old.elapsed)):null;
   if(exit&&plan.exit)checkExits=true;
   if(plan.action&&(total+=count)>limit)tooMany();
   if(!queues.has(plan.key))queues.set(plan.key,[]);
   queues.get(plan.key).push({...job,count,at,ends,done:0});
  }
  if(total||checkExits){
   // Different counters have no implicit conversion. Never let insertion
   // order invent which side of another clock's write a predicate observes.
   const writers=new Map();
   for(const [key,rows] of queues)for(const {t,count,ends} of rows){
    const names=[...(count?[t.onPulse,t.onMiss]:[]),...(ends!==null?[t.deactivate,t.onLeave]:[])];
    for(const name of names)if(name){
     const id=coordinate(commands.get(name));
     if(!writers.has(id))writers.set(id,new Set());
     writers.get(id).add(key);
    }
   }
   for(const [key,rows] of queues)for(const {plan,count,ends} of rows){
    const reads=count?plan.observed:[];
    const exits=ends!==null&&plan.exit?plan.exit.observed:[];
    for(const m of [...reads,...exits]){
     if(m.mode==='calendar'&&writers.has(axis(source(m))))
      fail('MACRO_TIME_CONFLICT','周期判定引用的另一条历法不能在同一批次改写计时来源。');
     const other=writers.get(positions.get(m.name));
     if(other&&(other.size>1||!other.has(key)))
      fail('MACRO_TIME_CONFLICT','逐期判定依赖另一条独立时间线的写入，请先统一计时来源。');
    }
   }
  }
  for(const [axis,rows] of queues){
   const queue=new Timeline(0,{limit:limit+rows.length}),fixed=[],exitTimes=new Set();
   const schedule=(row,order)=>queue.schedule({at:row.at(row.done+1),key:'p'+order,order,phase:phase.refresh});
   for(const [order,row] of rows.entries()){
    if(row.ends!==null)queue.schedule({key:'e'+order,order,phase:phase.expire,at:row.ends});
    if(row.ends!==null&&row.plan.exit)exitTimes.add(row.ends);
    if(!row.count)continue;
    if(row.plan.action)schedule(row,order);
    else fixed.push(row);
   }
   // An uninterrupted additive run costs one write, even for millions of
   // periods. Split it only where another rule can observe its balance.
   const catchUp=before=>{
    for(const row of fixed){
     let low=row.done,high=row.count;
     if(high===low)continue;
     if(before===Infinity||row.at(high)<before)low=high;
     else while(low<high){
      const mid=low+Math.ceil((high-low)/2);
      if(row.at(mid)<before)low=mid;
      else high=mid-1;
     }
     if(low>row.done)applyOne(row.t.onPulse,low-row.done);
     row.done=low;
    }
   };
   let instant,decide,inputs,leaving;
   queue.run(Number.MAX_SAFE_INTEGER,({at,order,phase:kind})=>{
    if(!current())fail('MACRO_STALE','时间依据已变化。');
    const row=rows[order],{t,plan}=row;
    if(instant!==at){
     catchUp(at);
     instant=at;
     decide=null;
     leaving=exitTimes.has(at)?projectValues(axis,at,changes):null;
    }
    if(kind===phase.expire){
     if(selected.delete(t.deactivate))applyOne(t.deactivate);
     if(t.onLeave&&!used.has(t.onLeave)){
      if(plan.exit&&!plan.exit.stable&&at!==plan.now)stats.exitUnknown++;
      else{
       applyOne(t.onLeave,1,leaving);
       selected.delete(t.onLeave);
      }
     }
     return;
    }
    if(!decide){
     stats.pulseBatches++;
     inputs=projectValues(axis,at,changes);
     decide=decisionsFor(inputs);
    }
    stats.pulseChecks++;
    const choice=!plan.stable&&at!==plan.now?null:decide(plan,t);
    if(choice?.matched==null)stats.pulseUnknown++;
    if(choice?.roll)stats.pulseRolls++;
    if(choice?.command){
     applyOne(choice.command,1,inputs);
     stats.pulseApplied++;
    }else stats.pulseSkipped++;
    if(++row.done<row.count)schedule(row,order);
   });
   catchUp(Infinity);
  }
  // Unscheduled actions run together at observation time, including
  // early exits and entries. They can consume all earlier boundary effects.
  const final=Object.keys(changes).length&&[...selected].some(operand)?projectValues(null,null,changes):facts;
  apply(selected,values,none,changes,final);
  for(const name of selected)used.add(name);
  for(const {plan,result} of jobs)if(!result.timeReversed&&!result.timeUnknown){
   if(plan.action)result.timer.proof=plan.proof(changes);
   if(plan.exit)result.timer.exitProof=plan.exit.proof(changes);
  }
  stats.commands=used.size;
  return changes;
 }
 return {bind,settle};
}

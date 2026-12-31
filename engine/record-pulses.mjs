// A turn may span many boundaries. Plan them on the original counter, then
// return a single write set to the workspace. Never mutate the borrowed view.
import {digest,fail} from './common.mjs';
import {Timeline,phase} from './timeline.mjs';
import {effectiveIndex} from './record-effective.mjs';
import {evaluateTrigger,matchCondition,pulseAction,ruleGraph} from './record-triggers.mjs';

const coordinate=(item,id=item.recordId)=>JSON.stringify([item.table,id,item.field]);
const limit=8192;
const tooMany=()=>fail('MACRO_TIME_LIMIT','逐次判定的边界过多，请分段推进。');
const none=new Map();

export function createPulsePlan(config,{calendar,facts,groups,targets,reproject,bindings,apply,current,stats}){
 const graph=ruleGraph(config.rules),index=effectiveIndex(config.macros);
 const macros=new Map(config.macros.map(m=>[m.name,m])),commands=new Map(config.commands.map(c=>[c.name,c]));
 const aliases=new Map(Object.entries(bindings).map(([k,b])=>[coordinate({...b,table:b.tableId}),k]));
 const cell=m=>coordinate(m,m.recordId??targets.get(m.name));
 const axis=m=>m?cell(m):'world';
 const source=m=>m?.mode==='calendar'?calendar.root(m.field):m;
 const positions=new Map(),readouts=[];
 for(const m of config.macros)if(facts.has(m.name)){
  if(m.mode==='value')positions.set(m.name,cell(m));
  if(m.mode==='calendar')readouts.push([m,axis(source(m))]);
 }
 // Only a prior authorized, unchanged observation can stand in for a
 // non-clock input between turns. Persist its fingerprint, never its text.
 const sample=(name,changes)=>{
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
    m.steps=m.steps.map(step=>({...step,
     ...(step.macro?{macro:inputVersion(step.macro)}:{}),
     ...(step.when?{when:predicate(step.when)}:{})}));
   }else if(m.mode==='calendar'){
    const root=source(m);
    m.field=[root?inputVersion(root.name):null,calendar.chain(m.field).map(({step,offset,parts})=>[step,offset,parts])];
   }
   versions.set(name,digest(m));
  }
  return versions.get(name);
 }
 function predicate(node){
  if(node.all)return {all:node.all.map(predicate)};
  if(node.any)return {any:node.any.map(predicate)};
  if(node.macro)return {...node,macro:inputVersion(node.macro)};
  if(!node.ruleRef)return node;
  const id=node.ruleRef;
  if(!ruleVersions.has(id))ruleVersions.set(id,digest(predicate(graph.visit(id).shared.get(id).when)));
  return {ruleRef:ruleVersions.get(id)};
 }
 function bind(t,clock){
  const m=macros.get(t.clockMacro),root=source(m),key=axis(root);
  const boundary=at=>m?.mode==='calendar'?calendar.boundary(m.field,at):at;
  const now=m?.mode==='calendar'?calendar.readRoot(m.field):clock.now;
  const action=t.pulseRef||t.pulseDice?pulseAction(t):null;
  const inputs=action?graph.describe(action):null;
  const reads=inputs?[...index.expand(inputs.macros)].map(name=>macros.get(name)):[];
  const observed=reads.filter(x=>x.mode!=='effective'&&
   (x.mode==='membership'||axis(source(x))!==key));
  const refs=[...inputs?.refs??[]].map(id=>[groups.get(id)?.revision,groups.get(id)?.matched]);
  const proof=changes=>digest([observed.map(x=>sample(x.name,changes)),refs]);
  // Display titles and command labels do not grant a new payment. Changing
  // operands, a nested rule or the formula does not reprice elapsed time.
  const effects=[t.onPulse,t.onMiss].map(name=>{
   if(!name)return null;
   const c=commands.get(name);
   return [coordinate(c),c.value];
  });
  const edition=t.onPulse?digest([effects,t.pulseRef&&predicate({ruleRef:t.pulseRef}),t.pulseDice,
   t.pulseBonus&&inputVersion(t.pulseBonus),t.pulseTarget,t.pulseTest]):null;
  const prior=clock.prior;
  if(prior?.value&&Number.isSafeInteger(clock.now)){
   if(prior.axis!==clock.axis)stats.timeRebased++;
   else if(prior.edition!==edition&&(prior.edition||action)&&prior.at<=clock.now){
    clock.prior={...prior,gap:true};
    stats.timeRebased++;
   }
  }
  return {key,boundary,now,action,inputs,edition,proof,observed,stable:!action||prior?.proof===proof({})};
 }

 // All consumers on the same physical axis see one pre-effect frame per
 // instant. Project elapsed counters and sibling fields from that instant,
 // including a partial interval whose endpoint was reached long ago.
 function frame(key,at,changes){
  const values=new Map(facts);
  for(const [name,k] of positions){
   const alias=aliases.get(k);
   if(k===key)values.set(name,at);
   else if(alias&&Object.hasOwn(changes,alias))values.set(name,changes[alias]);
  }
  const project=calendar.project(()=>({total:at}));
  for(const [m,owner] of readouts)if(owner===key){
   const value=project(m.field)?.[m.output];
   if(value==null)values.delete(m.name);
   else values.set(m.name,value);
  }
  reproject?.(values);
  const decisions=new Map();
  return (plan,t)=>{
   for(const [id,item] of plan.inputs.shared)if(!decisions.has(id))
    decisions.set(id,matchCondition(item.when,values,groups,decisions));
   return evaluateTrigger(plan.action,{read:name=>values.get(name)??null,
    condition:t.pulseRef?decisions.get(t.pulseRef)??null:null});
  };
 }

 function settle(jobs,selected,values){
  const changes={},used=new Set(selected),queues=new Map();
  const applyOne=(name,count=1)=>{
   apply([name],values,count>1?new Map([[name,count]]):none,changes);
   used.add(name);
  };
  let total=0;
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
   if(plan.action&&(total+=count)>limit)tooMany();
   if(!queues.has(plan.key))queues.set(plan.key,[]);
   queues.get(plan.key).push({...job,count,at,ends,done:0});
  }
  if(total){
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
   for(const [key,rows] of queues)for(const {plan,count} of rows)if(plan.action&&count){
    for(const m of plan.observed){
     if(m.mode==='calendar'&&writers.has(axis(source(m))))
      fail('MACRO_TIME_CONFLICT','周期判定引用的另一条历法不能在同一批次改写计时来源。');
     const other=writers.get(positions.get(m.name));
     if(other&&(other.size>1||!other.has(key)))
      fail('MACRO_TIME_CONFLICT','逐期判定依赖另一条独立时间线的写入，请先统一计时来源。');
    }
   }
  }
  for(const [axis,rows] of queues){
   const queue=new Timeline(0,{limit:limit+rows.length}),fixed=[];
   const schedule=(row,order)=>queue.schedule({at:row.at(row.done+1),key:'p'+order,order,phase:phase.refresh});
   for(const [order,row] of rows.entries()){
    if(row.ends!==null)queue.schedule({key:'e'+order,order,phase:phase.expire,at:row.ends});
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
   let instant,decide;
   queue.run(Number.MAX_SAFE_INTEGER,({at,order,phase:kind})=>{
    if(!current())fail('MACRO_STALE','时间依据已变化。');
    const row=rows[order],{t,plan}=row;
    if(instant!==at){
     catchUp(at);
     instant=at;
     decide=null;
    }
    if(kind===phase.expire){
     for(const name of [t.deactivate,t.onLeave])if(name&&selected.delete(name))applyOne(name);
     return;
    }
    if(!decide){
     stats.pulseBatches++;
     decide=frame(axis,at,changes);
    }
    stats.pulseChecks++;
    const choice=!plan.stable&&at!==plan.now?null:decide(plan,t);
    if(choice?.matched==null)stats.pulseUnknown++;
    if(choice?.roll)stats.pulseRolls++;
    if(choice?.command){
     applyOne(choice.command);
     stats.pulseApplied++;
    }else stats.pulseSkipped++;
    if(++row.done<row.count)schedule(row,order);
   });
   catchUp(Infinity);
  }
  apply(selected,values,none,changes);
  for(const {plan,result} of jobs)if(plan.action&&!result.timeReversed&&!result.timeUnknown)
   result.timer.proof=plan.proof(changes);
  stats.commands=used.size;
  return changes;
 }
 return {bind,settle};
}

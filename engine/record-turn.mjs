import {digest,fail} from './common.mjs';
import {bindTurnCommands} from './record-commands.mjs';
import {parameterSlots} from './record-parameters.mjs';
import {evaluateTrigger,guardEventTarget,triggerLeaves,triggerCommands} from './record-triggers.mjs';
import {readConditionFrame} from './record-macros.mjs';
import {createPulsePlan} from './record-pulses.mjs';

const jobId='record.turn';
const operation=ref=>'work:'+digest([jobId,ref]);
const stale=()=>fail('MACRO_STALE','自动判定依据已变化，请重新发送。');

// GENERATION_AFTER_COMMANDS can precede the new user message. The preceding
// accepted reply identifies the round on both sides of that append. Pending
// and replacement candidates are not a second player action.
function* rounds(story,messages,type){
 let end=messages.length;
 if(type!=='normal'&&messages.at(-1)?.role==='assistant')end--;
 for(let i=end-1;i>=0;i--){
  const m=messages[i];
  if(m.role==='assistant')yield digest([story,m.uid,m.text]);
 }
 yield digest([story,null]);
}
export function turnReference(lineage,messages,type){
 return rounds(lineage,messages,type).next().value;
}
function savedTurn(snapshot,ref){
 const receipt=snapshot.state.runtime?.receipts?.[operation(ref)];
 if(!receipt)return null;
 const note=receipt.result?.recordTurn;
 if(receipt.status!=='COMMITTED'||receipt.operation_id!==operation(ref)||receipt.result?.source?.kind!=='workspace'||
    note?.ref!==ref||!Array.isArray(note.results))stale();
 return note;
}
// A one-child all/any is transparent for all three truth values. Keep
// the editor's grouping, but do not issue another entry for parentheses.
function receiptSource(t){
 let node=t.when;
 while(node?.all||node?.any){
  const children=node.all??node.any;
  if(children.length!==1)return t;
  node=children[0];
 }
 if(!node?.ruleRef)return t;
 const {when,...rest}=t;
 return {...rest,ruleRef:node.ruleRef};
}
function signature(t,reads,commands){
 const names=triggerCommands(t);
 const writes=commands.filter(c=>names.includes(c.name));
 // Keep the full signature for replay, including the fixed targets of
 // existing receipts. A different threshold cannot create a new event.
 const key=digest([t,reads,writes]);
 if(!t.test||!['enter','leave','change'].includes(t.mode))return {key};
 const {target,targetMacro,...event}=t;
 return {key,observation:digest([event,reads,writes])};
}

// A retry must still have the same readable inputs, type answers and
// versions of referenced rule groups. An optional branch which was
// already unknown did not contribute private evidence to the first roll.
// Do not compare live quantities to the old threshold here: the settled
// command may itself have spent that quantity.
function combinedRevision(reads,refs,facts,groups){
 return digest([
  reads.map(m=>m.mode==='membership'?(facts.get(m.name)??null):facts.has(m.name)),
  [...refs].map(id=>{
   const group=groups.get(id);
   return [group?.revision??null,group?.matched!=null];
  })
 ]);
}

// Resolve each selected axis once per snapshot. Renaming a trigger, macro
// or command must not grant a new budget. A different time source or unit
// starts a new measurement without replaying entry or retroactive effects.
function turnClocks(config,snapshot,story,profile,facts,current,calendar){
 const durationPlans=new Map();
 const cache=new Map(),commands=new Map(config.commands.map(c=>[c.name,c]));
 const macros=new Map(config.macros.map(m=>[m.name,m]));
 const scope=snapshot.state.runtime.scope;
 const world=digest([scope.world_ref??null,profile]),history=digest([story,scope.branch_ref??null]);
 const coordinate=m=>[m.table,m.recordId,m.field];
 return t=>{
  const label=t.clockMacro??null;
  if(!cache.has(label)){
   if(t.clock==='world')cache.set(label,calendar.world());
   else{
    const macro=macros.get(label);
    const axis=macro.mode==='calendar'?calendar.point(macro.field)?.axis:digest(coordinate(macro));
    cache.set(label,{now:facts.get(label),axis});
   }
  }
  const point=cache.get(label);
  const slot=digest(['state',coordinate(commands.get(t.activate))]);
  const axis=digest([world,history,point?.axis??null,t.budget??null,t.every??null]);
  const binding={world,history,subject:slot,source:slot,generation:axis,clock:t.clock};
  return {now:point?.now,axis,binding,current,slot,durationPlans};
 };
}

// Results travel in the private Matrix receipt, separately from public
// counts, chat history and the sender's template. A replay must still have
// permission to read every input even though it must never roll again.
export async function runRecordTurn({config,snapshot,story,lineage=story,profile,messages,type,queries,playerBinding,
 current,openWork,projectConditions}){
 const triggers=config.triggers.filter(t=>t.enabled);
 const stats={triggers:triggers.length,fired:0,rolls:0,unknown:0,changed:0,commands:0,replayed:0};
 stats.stateRules=triggers.filter(t=>t.mode==='state').length;
 stats.stateEntries=stats.stateExits=stats.stateUnknown=0;
 stats.changeRules=triggers.filter(t=>t.mode==='change').length;
 stats.changeBaselines=stats.changesObserved=0;
 stats.timedRules=triggers.filter(t=>t.clock).length;
 stats.pulses=stats.expirations=stats.pauses=stats.resumes=stats.timeUnknown=stats.timeReversed=stats.timeRebased=0;
 stats.pulseBatches=stats.pulseChecks=stats.pulseRolls=stats.pulseApplied=stats.pulseSkipped=stats.pulseUnknown=0;
 const rolls=new Map();
 const answer=(committed=false)=>({value:{committed,rolls,stats},stats:{...stats,empty:!stats.fired&&!stats.pulses&&!stats.pauses&&!stats.resumes}});
 const check=()=>{if(!current()||!story||!profile||snapshot.state.runtime?.scope?.owner_ref!==profile)stale();};
 check();
 // The receipt namespace follows the verified common history. Storage
 // and write authority stay bound to this particular story.
 const history=rounds(lineage,messages,type),ref=history.next().value;
 const saved=savedTurn(snapshot,ref);
 if(!saved&&type!=='normal')return answer();
 // A settled state has no dice to replay. Only live template gates
 // need a fresh projection of it. Ordinary rolls still recheck evidence.
 const consumers=saved?triggers.filter(t=>t.mode!=='state'):triggers;
 const used=new Set(consumers.flatMap(triggerCommands));
 const commands=config.commands.filter(c=>used.has(c.name));
 const operands=new Map();
 for(const c of commands){
  const ref=parameterSlots.command.reference(c);
  if(ref)operands.set(c.name,ref);
 }
 const valueSources=new Set(operands.values()),targets=new Map();
 stats.valueCommands=operands.size;
 stats.valueApplications=0;
 const {facts,groups,decisions,shared,byTrigger,calendar,reproject,decide,index}=await readConditionFrame({...config,triggers:consumers},{
  snapshot,queries,current,playerBinding,stats,targets,projectConditions,valueSources});
 check();
 stats.sharedRules=shared.size;
 stats.combinations=shared.size;
 stats.clauses=[...shared.values()].reduce((n,r)=>n+triggerLeaves(r).length,0);
 const fingerprints=new Map(),fieldVersions=new Map();
 // A display rename is not a new event. Fingerprint each actual field
 // definition once, including upstream changes, even on a shared path.
 function dependency(m){
  if(m.mode!=='calendar')return m;
  if(!fieldVersions.has(m.field)){
   for(const {id,name,...definition} of calendar.chain(m.field)){
    if(fieldVersions.has(id))continue;
    const parent=definition.source==='field'?fieldVersions.get(definition.ref):calendar.root(id);
    fieldVersions.set(id,digest([definition,parent]));
   }
  }
  return {...m,definition:fieldVersions.get(m.field)};
 }
 // A formula edit invalidates stale dice evidence, but cannot create
 // a new condition edge. A spent balance need not equal its old amount.
 const valueProofs=new Map();
 function valueProof(t){
  if(!operands.size&&!t.targetMacro)return;
  const names=triggerCommands(t).map(k=>operands.get(k)).filter(Boolean);
  if(t.targetMacro)names.push(t.targetMacro);
  if(!names.length)return;
  const proof=names.map(name=>{
   if(!valueProofs.has(name)){
    const refs=index.expand([name]);
    const reads=config.macros.filter(m=>refs.has(m.name)).map(dependency);
    valueProofs.set(name,digest([reads,combinedRevision(reads,[],facts,groups),reads.map(m=>targets.get(m.name)??null)]));
   }
   return valueProofs.get(name);
  });
  // Quantities may be spent by a command. A target, in contrast, must
  // still authorize this exact roll on replay. Persist only a fingerprint.
  if(t.targetMacro)proof.push([t.targetMacro,facts.get(t.targetMacro)??null]);
  return digest(proof);
 }
 const rules=consumers.map(t=>{
  const sources=byTrigger.get(t);
  const event=sources.eventMacros??sources.macros;
  const reads=config.macros.filter(m=>event.has(m.name)).map(dependency);
  // The field holds the state. A receipt only prevents a second settlement,
  // so there is no prior observation or random result to reconstruct here.
  if(t.mode==='state')return {t,...signature(t,reads,config.commands)};
  if(t.mode==='change'){
   const m=reads.find(m=>m.name===t.macro);
   let target=targets.get(m.name)??m.recordId??null;
   if(m.mode==='effective'){
    // Only the observed value owns the edge. A second linked object used
    // solely for the die modifier cannot cause a change of subject.
    const identities=[];
    for(const name of index.expand([m.name])){
     const item=config.macros.find(o=>o.name===name);
     if(item.mode==='calendar')guardEventTarget(t,calendar.root(item.field),config.commands);
     else{
      guardEventTarget(t,item,config.commands,targets.get(name));
      if(item.subject&&item.subject!=='record')identities.push(targets.get(name)??null);
     }
    }
    if(identities.length)target=digest(identities);
   }else guardEventTarget(t,m,config.commands,target);
   // A fingerprint is private to this receipt. A rule edit, an unreadable
   // interval or an unobserved turn cannot invent a transition.
   const sample=facts.has(m.name)?digest([target,facts.get(m.name)]):null;
   const revision=digest([sample,combinedRevision(reads,sources.refs,facts,groups)]);
   return {t,...signature(t,reads,config.commands),revision,sample};
  }
  const group=groups.get(t.conditionRef);
  const source=receiptSource(t);
  const root=source.ruleRef;
  if(t.when){stats.combinations++;stats.clauses+=triggerLeaves(t).length;}
  let basis=t.when||root||t.valueMacro?combinedRevision(reads,sources.refs,facts,groups):group?.revision;
  // Moving between two equally eligible targets does not create an edge.
  // A receipt from the first still cannot expose its dice on the second.
  const dynamic=reads.filter(m=>m.subject!=='record');
  if(dynamic.length)basis=digest([basis??null,dynamic.map(m=>targets.get(m.name)??null)]);

  // The key tracks the trigger's own operands. Changes in a child must
  // invalidate replay evidence without losing the parent's last edge.
  function proof(subject){
   const id=subject.ruleRef,nested=[];
   for(const [childId,child] of sources.shared){
    if(childId===id||childId===root)continue;
    if(!fingerprints.has(childId))fingerprints.set(childId,digest([childId,child.when]));
    nested.push(fingerprints.get(childId));
   }
   let revision=nested.length?digest([nested,reads,basis]):basis;
   if(id){
    revision=digest([shared.get(id).when,reads,revision]);
    return {...signature(subject,[],config.commands),revision};
   }
   let directReads=reads;
   if(nested.length){
    const direct=new Set([subject.bonus,...triggerLeaves(subject).flatMap(l=>[l.macro,l.valueMacro])]);
    directReads=reads.filter(m=>direct.has(m.name));
   }
   return {...signature(subject,directReads,config.commands),revision};
  }
  const identity=proof(source);
  let inline;
  if(root){
   // Accept the same predicate before promotion to a named rule.
   const {ruleRef,...rest}=source;
   inline=proof(receiptSource({...rest,when:shared.get(root).when}));
  }
  return {t,...identity,group,inline};
 });
 if(saved){
  const results=new Map(saved.results.map(r=>[r.key,r]));
  const predicates=new Set(config.macros.filter(m=>m.mode==='membership').map(m=>m.name));
  stats.replayed=1;
  for(const {t,key,group,revision,inline} of rules){
   const proof=inline&&!results.has(key)?inline:{key,revision};
   const r=results.get(proof.key);
   if((t.conditionRef&&group?.matched==null)||proof.revision!==r?.revision)continue;
   if(!r||r.valueProof!==valueProof(t)||[t.macro,t.valueMacro,t.bonus,t.targetMacro].some(k=>k&&facts.get(k)==null))continue;
   // A retry can follow a type edit or a scene change. The old roll
   // belongs to the settled edge and cannot describe its opposite.
   if(!t.valueMacro&&t.mode!=='change'&&predicates.has(t.macro)&&r.matched!==(facts.get(t.macro)===(t.value==='是')))continue;
   if(r.fired)stats.fired++;
   if(r.roll){rolls.set(t.name,r.roll);stats.rolls++;}
  }
  return answer();
 }
 // Only a contiguous observation can carry elapsed time. If the rule
 // was disabled for a round, do not bill the gap even if no other rule
 // produced a receipt. Ordinary edge triggers still use the last evidence.
 const needsEdges=triggers.some(t=>t.mode==='enter'||t.mode==='leave');
 const previous=stats.timedRules||stats.changeRules||needsEdges?history.next():null;
 const adjacent=previous&&!previous.done?savedTurn(snapshot,previous.value):null;
 let prior=adjacent;
 if(needsEdges&&!prior){
  for(const ref of history){
   prior=savedTurn(snapshot,ref);
   if(prior)break;
  }
 }
 const last=new Map(prior?.results.map(r=>[r.observation??r.key,r.matched])??[]);
 const timers=new Map(adjacent?.results.filter(r=>r.timer).map(r=>[r.slot,r.timer])??[]);
 const observations=new Map(adjacent?.results.filter(r=>r.sample!=null).map(r=>[r.observation??r.key,r.sample])??[]);
 // A receipt predating separate observation IDs can still match its exact
 // original rule. A missing receipt must never imply an observed change.
 const priorKey=(map,item)=>item.observation&&map.has(item.observation)?item.observation:item.key;
 const readClock=stats.timedRules?turnClocks(config,snapshot,lineage,profile,facts,current,calendar):null;
 const {bindings,parameters,owner,keys,apply,activeState}=bindTurnCommands(snapshot,commands,{stats,facts});
 const pulses=stats.timedRules?createPulsePlan(config,{
  calendar,facts,groups,targets,reproject,decide,index,bindings,apply,current,stats
 }):null;
 const results=[];
 const run=({values})=>{
  check();
  const selected=new Set(),jobs=[];
  for(const rule of rules){
   const {t,key,group,revision,inline,sample,observation}=rule;
   const previousKey=priorKey(last,rule);
   const previous=last.get(inline&&!last.has(previousKey)?priorKey(last,inline):previousKey)??null;
   let condition=t.ruleRef?decisions.get(t.ruleRef):group?.matched;
   if(t.mode==='change'){
    const priorSample=priorKey(observations,rule);
    condition=sample===null?null:observations.has(priorSample)&&sample!==observations.get(priorSample);
    if(sample!==null&&!observations.has(priorSample))stats.changeBaselines++;
    if(condition)stats.changesObserved++;
   }
   const active=t.mode==='state'?activeState(t,values):null;
   const clock=t.clock?readClock(t):null;
   if(clock)clock.prior=timers.get(clock.slot);
   const plan=clock?pulses.bind(t,clock):null;
   const result=evaluateTrigger(t,{
    read:name=>facts.get(name)??null,previous,groups,decisions,active,clock,stats,condition:condition??null
   });
   const {matched,fired,command,effect,roll}=result;
   if(clock){
    jobs.push({t,plan,clock,result});
    if(result.timeUnknown)stats.timeUnknown++;
    if(result.timeReversed)stats.timeReversed++;
    if(result.expired)stats.expirations++;
    if(result.paused)stats.pauses++;
    if(result.resumed)stats.resumes++;
    if(result.pulses){
     stats.pulses+=result.pulses;
     if(!Number.isSafeInteger(stats.pulses))fail('MACRO_TIME_LIMIT','周期数量超出可安全计算的范围。');
    }
   }
   if(matched==null)stats.unknown++;
   if(fired)stats.fired++;
   if(command)selected.add(command);
   // Scheduled exits own their effect. An unprovable historical exit
   // must not swallow an independent current use of the same command.
   if(effect&&!result.expired)selected.add(effect);
   if(t.mode==='state'){
    if(matched==null)stats.stateUnknown++;
    else if(fired)stats[matched?'stateEntries':'stateExits']++;
    results.push(clock?{key,slot:clock.slot,timer:result.timer}:{key});
    continue;
   }
   if(roll){rolls.set(t.name,roll);stats.rolls++;}
   const proof=valueProof(t);
   results.push({key,matched:matched??previous,fired,roll,...(observation?{observation}:{}),
    ...(proof?{valueProof:proof}:{}),...(sample!=null?{sample}:{}),...(revision!=null?{revision}:{})});
  }
  stats.commands=selected.size;
  return {changes:pulses?pulses.settle(jobs,selected,values):apply(selected,values)};
 };
 const work=openWork({
  id:jobId,version:'1',bindings,parameters,current,
  permit:(actor,key,mode)=>actor===owner&&Object.hasOwn(bindings,key)&&['read','write'].includes(mode),
  tasks:[{id:'trigger',owner,reads:keys,writes:keys,run}]
 },()=>{
  check();
  if(results.length!==rules.length)stale();
  return {ref,results};
 });
 try{
  const receipt=await work.run({intentRef:ref,input:{rules:rules.map(r=>r.key)}});
  check();
  if(receipt.status!=='committed')stale();
  stats.changed=receipt.changed;
  return answer(true);
 }finally{work.close();}
}

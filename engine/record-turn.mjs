import {digest,fail} from './common.mjs';
import {bindTurnCommands} from './record-commands.mjs';
import {evaluateTrigger,triggerLeaves,triggerCommands} from './record-triggers.mjs';
import {readConditionFrame} from './record-macros.mjs';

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
 return digest([t,reads,writes]);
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

// Results travel in the private Matrix receipt, separately from public
// counts, chat history and the sender's template. A replay must still have
// permission to read every input even though it must never roll again.
export async function runRecordTurn({config,snapshot,story,profile,messages,type,queries,playerBinding,
 current,openWork,projectConditions}){
 const triggers=config.triggers.filter(t=>t.enabled);
 const stats={triggers:triggers.length,fired:0,rolls:0,unknown:0,changed:0,commands:0,replayed:0};
 stats.stateRules=triggers.filter(t=>t.mode==='state').length;
 stats.stateEntries=stats.stateExits=stats.stateUnknown=0;
 const rolls=new Map();
 const answer=(committed=false)=>({value:{committed,rolls,stats},stats:{...stats,empty:!stats.fired}});
 const check=()=>{if(!current()||!story||!profile||snapshot.state.runtime?.scope?.owner_ref!==profile)stale();};
 check();
 const history=rounds(story,messages,type),ref=history.next().value;
 const saved=savedTurn(snapshot,ref);
 if(!saved&&type!=='normal')return answer();
 // A settled state has no dice to replay. Only live template gates
 // need a fresh projection of it. Ordinary rolls still recheck evidence.
 const consumers=saved?triggers.filter(t=>t.mode!=='state'):triggers;
 const targets=new Map();
 const {facts,groups,decisions,shared,byTrigger}=await readConditionFrame({...config,triggers:consumers},{
  snapshot,queries,current,playerBinding,stats,targets,projectConditions});
 check();
 stats.sharedRules=shared.size;
 stats.combinations=shared.size;
 stats.clauses=[...shared.values()].reduce((n,r)=>n+triggerLeaves(r).length,0);
 const fingerprints=new Map();
 const rules=consumers.map(t=>{
  const sources=byTrigger.get(t);
  const reads=config.macros.filter(m=>sources.macros.has(m.name));
  // The field holds the state. A receipt only prevents a second settlement,
  // so there is no prior observation or random result to reconstruct here.
  if(t.mode==='state')return {t,key:signature(t,reads,config.commands)};
  const group=groups.get(t.conditionRef);
  const source=receiptSource(t);
  const root=source.ruleRef;
  if(t.when){stats.combinations++;stats.clauses+=triggerLeaves(t).length;}
  let basis=t.when||root?combinedRevision(reads,sources.refs,facts,groups):group?.revision;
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
    return {key:signature(subject,[],config.commands),revision};
   }
   let directReads=reads;
   if(nested.length){
    const direct=new Set([subject.bonus,...triggerLeaves(subject).map(l=>l.macro)]);
    directReads=reads.filter(m=>direct.has(m.name));
   }
   return {key:signature(subject,directReads,config.commands),revision};
  }
  const {key,revision}=proof(source);
  let inline;
  if(root){
   // Accept the same predicate before promotion to a named rule.
   const {ruleRef,...rest}=source;
   inline=proof(receiptSource({...rest,when:shared.get(root).when}));
  }
  return {t,key,group,revision,inline};
 });
 if(saved){
  const results=new Map(saved.results.map(r=>[r.key,r]));
  const predicates=new Set(config.macros.filter(m=>m.mode==='membership').map(m=>m.name));
  stats.replayed=1;
  for(const {t,key,group,revision,inline} of rules){
   const proof=inline&&!results.has(key)?inline:{key,revision};
   const r=results.get(proof.key);
   if((t.conditionRef&&group?.matched==null)||proof.revision!==r?.revision)continue;
   if(!r||[t.macro,t.bonus].some(k=>k&&facts.get(k)==null))continue;
   // A retry can follow a type edit or a scene change. The old roll
   // belongs to the settled edge and cannot describe its opposite.
   if(predicates.has(t.macro)&&r.matched!==(facts.get(t.macro)===(t.value==='是')))continue;
   if(r.fired)stats.fired++;
   if(r.roll){rolls.set(t.name,r.roll);stats.rolls++;}
  }
  return answer();
 }
 let prior=null;
 if(triggers.some(t=>t.mode==='enter'||t.mode==='leave')){
  for(const previous of history){
   prior=savedTurn(snapshot,previous);
   if(prior)break;
  }
 }
 const last=new Map(prior?.results.map(r=>[r.key,r.matched])??[]);
 const used=new Set(triggers.flatMap(triggerCommands));
 const commands=config.commands.filter(c=>used.has(c.name));
 const {bindings,parameters,owner,keys,apply,activeState}=bindTurnCommands(snapshot,commands);
 const results=[];
 const run=({values})=>{
  check();
  const selected=new Set();
  for(const {t,key,group,revision,inline} of rules){
   const previous=last.get(inline&&!last.has(key)?inline.key:key)??null;
   const condition=t.ruleRef?decisions.get(t.ruleRef):group?.matched;
   const active=t.mode==='state'?activeState(t,values):null;
   const {matched,fired,command,effect,roll}=evaluateTrigger(t,{
    read:name=>facts.get(name)??null,previous,groups,decisions,active,condition:condition??null
   });
   if(matched==null)stats.unknown++;
   if(fired)stats.fired++;
   if(command)selected.add(command);
   if(effect)selected.add(effect);
   if(t.mode==='state'){
    if(matched==null)stats.stateUnknown++;
    else if(fired)stats[matched?'stateEntries':'stateExits']++;
    results.push({key});
    continue;
   }
   if(roll){rolls.set(t.name,roll);stats.rolls++;}
   results.push({key,matched:matched??previous,fired,roll,...(revision!=null?{revision}:{})});
  }
  stats.commands=selected.size;
  return {changes:apply(selected,values)};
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

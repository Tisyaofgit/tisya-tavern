// Compile one declarative machine. Its caller supplies the authoritative
// label and condition frame, and owns the decision to persist a transition.
import {fail,immutableValue,own} from './common.mjs';
import {matchCondition,validRuleId,validateRule} from './record-triggers.mjs';
import {validMacroName} from './record-macros.mjs';
import {inspectStateTopology} from './state-topology.mjs';
import {selectTransition} from './state-transitions.mjs';

const invalid=()=>fail('BOOK_STATE','请检查世界书的状态名、初态、转换条件、优先级和可达性。');
const shape=(value,keys)=>value&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).every(k=>keys.includes(k));
const label=id=>validRuleId(id)&&id!=='prototype';

// State topology uses internal ASCII keys. Display labels remain local
// to this book. Parallel conditions may share one structural edge.
function inspect(outgoing,initial){
 const domain={key:'book',values:['active','ended']};
 const keys=new Map([...outgoing.keys()].map((name,i)=>[name,'s'+i]));
 const nodes=new Map();
 for(const [name,edges] of outgoing){
  const id=keys.get(name),end=!edges.length;
  const next=[...new Set(edges.map(e=>keys.get(e.to)))];
  nodes.set(id,{id,value:end?'ended':'active',next,end});
 }
 const graph={domain:domain.key,start:keys.get(initial),nodes:[...nodes.values()]};
 const report=()=>inspectStateTopology(domain,graph).inspect();
 const first=report();
 if(first.unreachable.length)invalid();
 if(first.ok)return;
 // A closed component intentionally continues across turns. An interruptible
 // loop has exits and must keep them, even if one leads to a closed component.
 for(const loop of first.cycles){
  const members=new Set(loop);
  if(loop.every(id=>nodes.get(id).next.every(n=>members.has(n))))
   for(const id of loop)nodes.get(id).ongoing=true;
 }
 if(!report().ok)invalid();
}

function compile(declaration,macros){
 if(!shape(declaration,['kind','id','data'])||own(declaration,'kind')&&declaration.kind!=='state')invalid();
 const {id,data}=declaration;
 if(!validMacroName(id)||!label(id)||!shape(data,['initial','transitions']))invalid();
 const {initial,transitions}=data;
 if(!label(initial)||!Array.isArray(transitions)||!transitions.length||transitions.length>128)invalid();
 const outgoing=new Map([[initial,[]]]),whens=[];
 for(const edge of transitions){
  if(!shape(edge,['from','to','when','priority']))invalid();
  const {from,to,priority=0,when}=edge;
  if(!label(from)||!label(to)||!Number.isSafeInteger(priority)||priority<0||priority>65535)invalid();
  const tree=own(when,'all')||own(when,'any')?when:Object.freeze({all:Object.freeze([when])});
  validateRule({when:tree},macros);
  whens.push(tree);
  if(!outgoing.has(from))outgoing.set(from,[]);
  if(!outgoing.has(to))outgoing.set(to,[]);
  outgoing.get(from).push({to,priority,when:tree});
 }
 inspect(outgoing,initial);
 function step(current,{facts=new Map(),groups,decisions}={},stats){
  if(!outgoing.has(current))invalid();
  const candidates=[];
  let unresolved=-1;
  for(const edge of outgoing.get(current)){
   const result=matchCondition(edge.when,facts,groups,decisions,stats);
   if(result===true)candidates.push(edge);
   else if(result===null)unresolved=Math.max(unresolved,edge.priority);
  }
  const selection=selectTransition(candidates,unresolved);
  if(selection.status==='ready')return selection.winner.to;
  return selection.status==='ambiguous'||selection.missingEvidence?null:current;
 }
 return Object.freeze({name:id,initial,whens:Object.freeze(whens),labels:Object.freeze([...outgoing.keys()]),step});
}

export function compileBookState(declaration,macros=[]){
 try{return compile(immutableValue(declaration),macros);}
 catch{invalid();}
}

// Book declarations never execute writes. The workspace separately admits
// authored changes to selected tables through its Matrix transaction.
import {validateStoredTables} from './worldbook-tables.mjs';
import {digest,fail} from './common.mjs';
import {isProgramEntry,parseWorldbookProgram} from './worldbook-program.mjs';
import {assembleBookDeclarations,openBookEdition,stepBookStates} from './worldbook-registry.mjs';
import {compileRecordRoutes,parseRecordTemplate,readConditionFrame,recordFrameCache,renderRecordRoutes} from './record-macros.mjs';
import {matchCondition,rollTriggerDie,ruleGraph,triggerSources,validateRule} from './record-triggers.mjs';
import {turnReference} from './record-turn.mjs';
import {weightedIndex} from './event-pools.mjs';

const stale=()=>fail('BOOK_STALE','世界书所属故事或判定依据已变化，请重新发送。');
const limit=ok=>{if(!ok)fail('BOOK_LIMIT','世界书扩展的数量或输出超过限制。');};
const tree=node=>node.all||node.any?node:{all:[node]};
const key=(...args)=>digest(args);
const requireRef=ok=>{if(!ok)fail('BOOK_REFERENCE','世界书条目引用的资料宏、条件或检定未登记。');};

// Resolve all references, including unused definitions, before a turn
// command can run. An import never lends its entries or pool candidates.
function compileBook(module){
 const {book,config,states}=module;
 const namespace=module.version?module.key:book.name;
 const macros=new Set(config.macros.map(m=>m.name)),rules=ruleGraph(config.rules);
 const dice=new Set(config.triggers?.filter(t=>t.dice).map(t=>t.name));
 function compileRow(row){
  const when=row.when&&tree(row.when);
  if(when){
   validateRule({when},config.macros);
   rules.describe({when});
  }
  const rolls=new Set(),parts=row.parts.map(part=>{
   if(part.pool)return part;
   const refs=parseRecordTemplate(part.text,{allowLiteral:true});
   for(const name of refs.names)requireRef(macros.has(name));
   for(const {name} of refs.rolls.values()){requireRef(dice.has(name));rolls.add(name);}
   return refs;
  });
  return {...row,parts,rolls,when,key:key(namespace,row.id)};
 }
 const entries=book.entries.map(compileRow);
 const pools=new Map([...book.pools].map(([id,rows])=>[id,{key:key(namespace,'pool',id),items:rows.map(compileRow)}]));
 const active=entries.filter(e=>e.chance>0);
 const outlets=new Set(active.flatMap(e=>e.parts.filter(p=>p.pool).map(p=>p.pool)));
 const tests=[...active,...[...outlets].flatMap(id=>pools.get(id).items)]
  .filter(e=>e.when).map(({when})=>({when,enabled:true}));
 for(const {machine} of states)if(machine)for(const when of machine.whens)tests.push({when,enabled:true});
 const sources=triggerSources(tests,config.rules);
 const {position,key:identity,version,stamp,projection,formats}=module;
 return {entries,pools,config,formats,sources,states,position,key:identity,version,stamp,projection,
  providers:[...module.visible].map(record=>record.key)};
}
// A built-in provider goes through the same parser, dependency order and
// version checks as any DLC. It has no entries and owns no saved facts.
const baseId='tisya.base';
const baseBook={name:baseId,entries:[{uid:0,content:`@tisya/1
@define 通用原子
@package tisya.base {"version":"1.0.0"}
@field 基础名称 {"key":"name","label":"名称","type":"TEXT","required":true}
@field 基础说明 {"key":"description","label":"说明","type":"LONG_TEXT"}
@field 基础数量 {"key":"quantity","label":"数量","type":"INTEGER","minimum":0}
@field 基础数值 {"key":"value","label":"数值","type":"NUMBER"}
@field 基础启用 {"key":"enabled","label":"启用","type":"BOOL"}`}]};
export function compileWorldbooks(sources,definitions){
 const parsed=[],counts={books:0,definitions:0,entries:0,pools:0,items:0,macros:0,rules:0,
  packages:0,dependencies:0,calendars:0,formulas:0,forms:0,types:0,assignments:0,states:0,tables:0,fields:0,skins:0,builtins:0};
 for(const source of sources){
  if(!source.entries.some(row=>isProgramEntry(row)&&row.disable!==true))continue;
  const book=parseWorldbookProgram(source);
  counts.books++;counts.definitions+=book.definitions;counts.entries+=book.entries.length;
  counts.macros+=book.macros.length;counts.rules+=book.rules.length;counts.pools+=book.pools.size;
  for(const items of book.pools.values())counts.items+=items.length;
  limit(counts.books<=32&&counts.entries+counts.items+counts.definitions<=1024);
  parsed.push(book);
 }
 const packages=parsed.flatMap(b=>b.declarations.filter(d=>d.kind==='package'));
 if(packages.some(p=>p.id===baseId))fail('BOOK_CONFLICT','内置基础书的包名不可重复登记。');
 if(packages.some(p=>Array.isArray(p.data.dependencies)&&p.data.dependencies.some(d=>d?.id===baseId))){
  parsed.push(parseWorldbookProgram(baseBook));
  counts.definitions++;counts.builtins=1;
 }
 const {modules,tables,skin}=assembleBookDeclarations(parsed,definitions,counts);
 return {books:modules.map(compileBook),counts,tables,skin};
}

// Validate before automation. Project again from the post-command state.
export function preflightWorldbooks(program,snapshot){
 validateStoredTables(snapshot.state,program.tables);
 for(const book of program.books){
  openBookEdition(book,snapshot.state.runtime);
  book.projection(snapshot);
 }
}

// Project standard conditions and field comparisons in one frame per book.
// Unknown inputs never count as negative evidence. A hidden candidate cannot
// consume weight or replace a previously selected item on retry.
async function project(book,scope,stats,shared,turn){
 const {snapshot,playerBinding}=scope;
 const projected=book.projection(snapshot);
 const source=projected===snapshot?shared.source:recordFrameCache(projected,playerBinding).source;
 const cache={source,cells:shared.cells,tests:new Map(),bookStates:new Map()};
 const edition=openBookEdition(book,snapshot.state.runtime);
 for(const {owner,name,machine} of book.states){
  const saved=machine&&edition.labels.get(name);
  const value=machine?(saved.hidden?null:saved.label):turn.outputs.get(owner)?.get(name);
  cache.bookStates.set(name,value);
 }
 const frame=await readConditionFrame(book.config,{...scope,cache,sources:book.sources});
 const {facts,groups,decisions}=frame;
 if(edition){
  const outputs=new Map();
  stepBookStates(book,edition,frame,turn.advance,outputs,stats);
  turn.outputs.set(book.key,outputs);
  if(edition.changed||turn.advance&&outputs.size){
   turn.editions[book.key]=edition.data;
   if(edition.upgrade)stats.upgrades++;
  }
  if(outputs.size){
   for(const [name,value] of outputs){
    cache.bookStates.set(name,value);
    if(value===null)facts.delete(name);
    else facts.set(name,value);
   }
   // Prose observes the settled node, including named predicates that
   // refer to it. Do not ask for the same data or condition groups again.
   frame.reproject(facts);
   for(const [id,rule] of frame.shared)
    decisions.set(id,matchCondition(rule.when,facts,groups,decisions,stats));
  }
 }
 function eligible(row){
  for(const roll of row.rolls)if(!scope.rolls?.has(roll))return false;
  if(!row.when)return true;
  const result=matchCondition(row.when,facts,groups,decisions,stats);
  if(result==null)stats.unknown++;
  return result===true;
 }
 const pools=new Map();
 function candidates(id){
  if(!pools.has(id)){
   const {key,items}=book.pools.get(id);
   pools.set(id,{key,items:items.filter(eligible)});
  }
  return pools.get(id);
 }
 const entries=book.entries.filter(entry=>entry.chance>0&&eligible(entry)&&
  entry.parts.every(part=>!part.pool||candidates(part.pool).items.length));
 // Reject impossible authoring budgets before reserving a random opportunity.
 // Measure only eligible entries and the longest available item at each outlet.
 const size=row=>row.parts.reduce((n,part)=>n+(part.pool?
  Math.max(...pools.get(part.pool).items.map(size)):part.text.length),0);
 const length=entries.reduce((n,row,i)=>n+size(row)+(i?2:0),0);
 stats.eligible+=entries.length;
 return {book,entries,pools,cache,length};
}

const variable=entry=>entry.chance<100;
const needsDraw=frame=>frame.entries.some(entry=>variable(entry)||
 entry.parts.some(part=>part.pool&&frame.pools.get(part.pool).items.length>1));

// One receipt for all selected books in a story round. Keep only opaque
// identities. The text and field values are always rendered from live data.
function select(frames,ref,draw,stats){
 const gates=[],picks=new Map();
 for(const {entries,pools} of frames)for(const entry of entries){
  if(variable(entry)){
   stats.draws++;
   if(draw(100000000)>Math.round(entry.chance*1000000))continue;
   gates.push(entry.key);
  }
  for(const {pool} of entry.parts)if(pool){
   const {key,items}=pools.get(pool);
   if(picks.has(key))continue;
   const {index}=weightedIndex(items,sides=>{stats.draws++;return draw(sides);});
   picks.set(key,items[index].key);
  }
 }
 return {ref,gates,picks:[...picks]};
}
function fragments(frame,note,stats){
 const gates=new Set(note?.gates),picks=new Map(note?.picks),result=[];
 for(const entry of frame.entries){
  if(variable(entry)&&!gates.has(entry.key))continue;
  const refs={text:'',rolls:new Map()};
  let missing=false;
  function append(part){
   limit(refs.text.length+part.text.length<=65536);
   refs.text+=part.text;
   for(const [k,v] of part.rolls)refs.rolls.set(k,v);
  }
  for(const part of entry.parts){
   if(!part.pool){append(part);continue;}
   const {items,key}=frame.pools.get(part.pool);
   const winner=picks.has(key)?items.find(i=>i.key===picks.get(key)):items.length===1?items[0]:null;
   if(!winner){missing=true;break;}
   for(const child of winner.parts)append(child);
  }
  if(!missing){result.push({enabled:true,refs});stats.selected++;}
 }
 return result;
}
function validateReceipt(receipt,operationId,ref){
 const note=receipt?.result?.bookTurn;
 if(receipt?.status!=='COMMITTED'||receipt.operation_id!==operationId||receipt.result?.source?.kind!=='worldbook-program'||
   note?.ref!==ref||!Array.isArray(note.gates)||!Array.isArray(note.picks))stale();
 return note;
}

// Called after source verification. The caller owns the transaction and
// invokes the draw closure inside it. A preview / swipe has no new chance.
export async function deliverWorldbooks(program,scope){
 const {snapshot,lineage,messages,type,current,commit}=scope;
 const stats={...program.counts,eligible:0,unknown:0,selected:0,draws:0,replayed:0,committed:0,steps:0,transitions:0,blocked:0,upgrades:0};
 const guard=()=>{if(!current()||!lineage)stale();};
 guard();
 const ref=turnReference(lineage,messages,type),operationId='worldbook-program:'+ref;
 const prior=snapshot.state.runtime.receipts?.[operationId];
 const canCommit=type==='normal'&&typeof commit==='function';
 let note;
 if(prior){
  note=validateReceipt(prior,operationId,ref);
  stats.replayed++;
 }
 const turn={advance:canCommit&&!prior,outputs:new Map(),editions:{}};
 const cache=scope.frameCache??recordFrameCache(snapshot,scope.playerBinding),frames=[];
 const refs=new Set(program.books.flatMap(book=>[...book.sources.refs]));
 const groups=refs.size&&scope.projectConditions?scope.projectConditions(snapshot,[...refs]):new Map();
 const view={...scope,projectConditions:()=>groups};
 for(const book of program.books)frames.push(await project(book,view,stats,cache,turn));
 guard();
 // Dependency order evaluates providers first, not a change to the
 // author's chosen reading order or the pool draw order.
 frames.sort((a,b)=>a.book.position-b.book.position);
 limit(frames.reduce((n,{length})=>n+length+(n&&length?2:0),0)<=65536);
 const changed=Object.keys(turn.editions).length>0;
 if(canCommit&&(changed||!prior&&frames.some(needsDraw))){
  // Installing a newer declaration mid-turn records its identity only.
  // The original reservation still decides chance, picks and transitions.
  const id=prior?'worldbook-edition:'+digest([ref,turn.editions]):operationId;
  const receipt=await commit(id,()=>{
   guard();
   const selected=prior?{ref,gates:[],picks:[]}:select(frames,ref,rollTriggerDie,stats);
   return changed?{...selected,editions:turn.editions}:selected;
  });
  guard();
  const settled=validateReceipt(receipt,id,ref);
  if(changed&&digest(settled.editions??null)!==digest(turn.editions))stale();
  if(!prior)note=settled;
  stats.committed++;
 }
 const sections=[];
 for(const frame of frames){
  const selected=fragments(frame,note,stats);
  if(!selected.length)continue;
  const plan=compileRecordRoutes(frame.book.config,frame.book.formats,{fragments:selected});
  const result=await renderRecordRoutes(plan,{...scope,frameCache:frame.cache});
  guard();
  if(result.text)sections.push(result.text);
 }
 const text=sections.join('\n\n');
 limit(text.length<=65536);
 return {text,stats};
}

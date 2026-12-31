// A selected reference book is a read-only, book-local extension. Nothing
// in it can register a write, a callback or a new storage namespace.
import {digest,fail} from './common.mjs';
import {isProgramEntry,parseWorldbookProgram} from './worldbook-program.mjs';
import {checkProgram,compileRecordRoutes,parseRecordTemplate,readConditionFrame,recordFrameCache,renderRecordRoutes} from './record-macros.mjs';
import {matchCondition,rollTriggerDie,triggerSources,validateRule} from './record-triggers.mjs';
import {turnReference} from './record-turn.mjs';
import {weightedIndex} from './event-pools.mjs';

const stale=()=>fail('BOOK_STALE','世界书所属故事或判定依据已变化，请重新发送。');
const limit=ok=>{if(!ok)fail('BOOK_LIMIT','世界书扩展的数量或输出超过限制。');};
const tree=node=>node.all||node.any?node:{all:[node]};
const key=(...args)=>digest(args);
const blank={macros:[],rules:[],templates:[],commands:[]};
const requireRef=ok=>{if(!ok)fail('BOOK_REFERENCE','世界书条目引用的资料宏、条件或检定未登记。');};

// Bind stable declarations before any command can run. A book sees the
// story's declarations and its own, never a sibling's private aliases.
function compileBook(book,definitions){
 const base=definitions?.config??blank;
 const rules=book.rules.map(row=>({...row,when:tree(row.when)}));
 const config=checkProgram({...base,templates:[],macros:[...base.macros,...book.macros],rules:[...(base.rules??[]),...rules]});
 const macros=new Set(config.macros.map(m=>m.name));
 const dice=new Set(config.triggers?.filter(t=>t.dice).map(t=>t.name));
 function compileRow(row){
  const when=row.when&&tree(row.when);
  if(when){
   validateRule({when},config.macros);
  }
  const rolls=new Set(),parts=row.parts.map(part=>{
   if(part.pool)return part;
   const refs=parseRecordTemplate(part.text,{allowLiteral:true});
   for(const name of refs.names)requireRef(macros.has(name));
   for(const {name} of refs.rolls.values()){requireRef(dice.has(name));rolls.add(name);}
   return refs;
  });
  return {...row,parts,rolls,when,key:key(book.name,row.id)};
 }
 const entries=book.entries.map(compileRow);
 const pools=new Map([...book.pools].map(([id,rows])=>[id,{key:key(book.name,'pool',id),items:rows.map(compileRow)}]));
 const active=entries.filter(e=>e.chance>0);
 const outlets=new Set(active.flatMap(e=>e.parts.filter(p=>p.pool).map(p=>p.pool)));
 const tests=[...active,...[...outlets].flatMap(id=>pools.get(id).items)]
  .filter(e=>e.when).map(({when})=>({when,enabled:true}));
 return {entries,pools,config,formats:definitions?.formats??new Map(),sources:triggerSources(tests,config.rules)};
}
export function compileWorldbooks(sources,definitions){
 const books=[],counts={books:0,definitions:0,entries:0,pools:0,items:0,macros:0,rules:0};
 for(const source of sources){
  if(!source.entries.some(row=>isProgramEntry(row)&&row.disable!==true))continue;
  const book=parseWorldbookProgram(source);
  counts.books++;counts.definitions+=book.definitions;counts.entries+=book.entries.length;
  counts.macros+=book.macros.length;counts.rules+=book.rules.length;counts.pools+=book.pools.size;
  for(const items of book.pools.values())counts.items+=items.length;
  limit(counts.books<=32&&counts.entries+counts.items+counts.definitions<=1024);
  books.push(compileBook(book,definitions));
 }
 return {books,counts};
}

// Project standard conditions and field comparisons in one frame per book.
// Unknown inputs never count as negative evidence. A hidden candidate cannot
// consume weight or replace a previously selected item on retry.
async function project(book,scope,stats,{source,cells}){
 // Only authorized physical cells are common. Membership verdicts use
 // local macro names and must never leak into a different book.
 const cache={source,cells,tests:new Map()};
 const {facts,groups,decisions}=await readConditionFrame(book.config,{...scope,cache,sources:book.sources});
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
 const stats={...program.counts,eligible:0,unknown:0,selected:0,draws:0,replayed:0,committed:0};
 const guard=()=>{if(!current()||!lineage)stale();};
 guard();
 const cache=scope.frameCache??recordFrameCache(snapshot,scope.playerBinding),frames=[];
 // Each in-memory projection extends the preceding set of checked fields.
 // The workspace reads a given address once, even under distinct aliases.
 const refs=new Set(program.books.flatMap(book=>[...book.sources.refs]));
 const groups=refs.size&&scope.projectConditions?scope.projectConditions(snapshot,[...refs]):new Map();
 const view={...scope,projectConditions:()=>groups};
 for(const book of program.books)frames.push(await project(book,view,stats,cache));
 guard();
 limit(frames.reduce((n,{length})=>n+length+(n&&length?2:0),0)<=65536);
 const ref=turnReference(lineage,messages,type),operationId='worldbook-program:'+ref;
 const prior=snapshot.state.runtime.receipts?.[operationId];
 let note;
 if(prior){
  note=validateReceipt(prior,operationId,ref);
  stats.replayed++;
 }else if(type==='normal'&&commit&&frames.some(needsDraw)){
  const receipt=await commit(operationId,()=>{
   guard();
   return select(frames,ref,rollTriggerDie,stats);
  });
  guard();
  note=validateReceipt(receipt,operationId,ref);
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

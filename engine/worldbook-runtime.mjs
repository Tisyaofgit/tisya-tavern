// Book declarations never execute writes. The workspace separately admits
// authored changes to selected tables through its Matrix transaction.
import {appendFoundations} from './worldbook-foundation.mjs';
import {validateStoredTables,resolveBookTables} from './worldbook-tables.mjs';
import {digest,fail} from './common.mjs';
import {isProgramEntry,parseWorldbookProgram} from './worldbook-program.mjs';
import {assembleBookDeclarations,openBookEdition,stepBookStates} from './worldbook-registry.mjs';
import {compileRecordRoutes,parseRecordTemplate,readConditionFrame,recordFrameCache,renderRecordRoutes} from './record-macros.mjs';
import {matchCondition,rollTriggerDie,ruleGraph,triggerSources,validateRule} from './record-triggers.mjs';
import {turnReference} from './record-turn.mjs';
import {tagRegistryFor,tagProjectionInput} from './tag-system.mjs';
import {builtinSpace} from './tag-space.mjs';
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
 const macros=new Set([...config.macros.map(m=>m.name),...module.objects.keys()]),rules=ruleGraph(config.rules);
 // The index contains only this book's bindings. Sharing the score with
 // another book does not export a setting, a scene, or a pool candidate.
 const directions=new Map();
 function bindGuide(row){
  const {via,channel,min=1}=row.guide;
  const names=[],thresholds=new Map();
  for(const name of Array.isArray(via)?via:[via]){
   const binding=module.readings.get(name);
   requireRef(binding?.tag&&min<=binding.max);
   if(!binding.channels.includes(channel))continue;
   names.push(name);
   thresholds.set(name,Math.max(min,binding.minimum??0));
   if(!directions.has(binding.tag))directions.set(binding.tag,{setting:new Set(),narrative:new Set(),aesthetic:new Set()});
   directions.get(binding.tag)[channel].add(row.id);
  }
  return {names,min,channel,thresholds};
 }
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
  return {...row,parts,rolls,when,guide:row.guide?bindGuide(row):null,key:key(namespace,row.id)};
 }
 const entries=book.entries.map(compileRow);
 const pools=new Map([...book.pools].map(([id,rows])=>[id,{key:key(namespace,'pool',id),items:rows.map(compileRow)}]));
 const enabled=e=>!e.guide||e.guide.names.length;
 const active=entries.filter(e=>e.chance>0&&enabled(e));
 const outlets=new Set(active.flatMap(e=>e.parts.filter(p=>p.pool).map(p=>p.pool)));
 const consumers=[...active,...[...outlets].flatMap(id=>pools.get(id).items.filter(enabled))];
 const tests=consumers.filter(e=>e.when).map(({when})=>({when,enabled:true}));
 for(const {machine} of states)if(machine)for(const when of machine.whens)tests.push({when,enabled:true});
 const sources=triggerSources(tests,config.rules);
 for(const row of consumers)if(row.guide)for(const name of row.guide.names)sources.macros.add(name);
 const {position,key:identity,version,stamp,projection,formats}=module;
 return {name:book.name,objectNames:module.objectNames,entries,pools,config,formats,sources,states,directions,objects:module.objects,readings:module.readings,position,key:identity,version,stamp,projection,
  providers:[...module.visible].map(record=>record.key)};
}
export function compileWorldbooks(sources,definitions){
 const parsed=[],counts={books:0,definitions:0,entries:0,pools:0,items:0,macros:0,rules:0,
  packages:0,dependencies:0,calendars:0,formulas:0,forms:0,types:0,assignments:0,states:0,tables:0,fields:0,skins:0,builtins:0,tags:0,axes:0,graphs:0,dimensions:0,locates:0,models:0,objects:0,objectParts:0,vectors:0,comparisons:0,searches:0,descriptions:0,journeys:0,guides:0};
 for(const source of sources){
  if(!source.entries.some(row=>isProgramEntry(row)&&row.disable!==true))continue;
  const book=parseWorldbookProgram(source);
  counts.books++;counts.definitions+=book.definitions;counts.entries+=book.entries.length;
  counts.macros+=book.macros.length;counts.rules+=book.rules.length;counts.pools+=book.pools.size;
  function countReading(spec){
   if(spec?.vector)counts.vectors++;
   if(spec?.comparison)counts.comparisons++;
   if(spec?.candidates)counts.searches++;
   if(spec?.describe)counts.descriptions++;
   if(spec?.journey)counts.journeys++;
  }
  for(const d of book.declarations){
   if(d.kind==='locate')countReading(d.data);
   if(d.kind==='model'&&Array.isArray(d.data.parts))for(const p of d.data.parts)countReading(p?.locate);
  }
  counts.guides+=book.entries.filter(e=>e.guide).length;
  for(const items of book.pools.values()){
   counts.items+=items.length;
   counts.guides+=items.filter(e=>e.guide).length;
  }
  limit(counts.books<=32&&counts.entries+counts.items+counts.definitions<=1024);
  parsed.push(book);
 }
 const installed=appendFoundations(parsed,parseWorldbookProgram,counts);
 const {modules,tables,skin,views,vocabulary}=assembleBookDeclarations(parsed,definitions,counts,installed);
 counts.nativeForms=views.size;
 for(const m of modules)for(const d of m.declarations)if(d.kind==='object')
  counts.objectParts+=m.objects.get(d.id).parts.length;
 return {books:modules.map(compileBook),counts,tables,skin,views,vocabulary};
}

// Validate before automation. Project again from the post-command state.
export function preflightWorldbooks(program,snapshot){
 if(program.vocabulary?.length){
  try{
   const {space}=tagRegistryFor(tagProjectionInput(snapshot.state),snapshot.preferenceRows??{},snapshot.tagPacks??[]);
   if(space!==builtinSpace)space.checkTerms(program.vocabulary);
  }catch{fail('BOOK_CONFLICT','世界书与已启用扩展的术语或画像冲突。');}
 }
 validateStoredTables(snapshot.state,program.tables);
 for(const book of program.books){
  openBookEdition(book,snapshot.state.runtime);
  book.projection(snapshot);
 }
 return resolveBookTables(snapshot.state,program);
}

// Project standard conditions and field comparisons in one frame per book.
// Unknown inputs never count as negative evidence. A hidden candidate cannot
// consume weight or replace a previously selected item on retry.
function createBookFrame(book,{snapshot,playerBinding},stats,shared,turn){
 const projected=book.projection(snapshot);
 const source=projected===snapshot?shared.source:recordFrameCache(projected,playerBinding).source;
 return {source,cells:shared.cells,tests:new Map(),bookStates:new Map(),readings:book.readings,measured:new Map(),sharedReadings:turn.readings,readingStats:stats};
}
function countProjections(stats,counts){
 for(const key of ['ruleEvaluations','ruleHits','effectiveReads','effectiveUnknown','effectiveSteps'])
  stats[key]=(stats[key]??0)+(counts[key]??0);
}
function bookStats(program){
 return {...program.counts,eligible:0,unknown:0,selected:0,draws:0,replayed:0,committed:0,steps:0,transitions:0,blocked:0,upgrades:0,measured:0,unresolved:0,guided:0,sharedReadings:0,graphChecks:0,graphUnknown:0,journeyChecks:0,journeyUnknown:0,journeyActive:0};
}

// Read only explicitly exported object names. Bypass all event branches,
// state transitions, dice, ordinary macros and receipt creation.
export async function readObjectValues(program,requests,scope){
 limit(Array.isArray(requests)&&requests.length<=4096);
 const {snapshot,current,playerBinding}=scope;
 if(!current())stale();
 const grouped=new Map(),available=new Map(),values=Array(requests.length).fill(null);
 for(const b of program.books)available.set(b.name,available.has(b.name)?null:b);
 for(const [i,request] of requests.entries()){
  const book=available.get(request?.book),name=request?.name;
  if(!book?.objectNames.has(name))continue;
  if(!grouped.has(book))grouped.set(book,new Map());
  const group=grouped.get(book);
  if(!group.has(name))group.set(name,[]);
  group.get(name).push(i);
 }
 const shared=recordFrameCache(snapshot,playerBinding),turn={readings:new Map()},stats=bookStats(program);
 for(const [book,group] of grouped){
  const selection=[...group.keys()];
  const fragments=selection.map(name=>({enabled:true,refs:parseRecordTemplate('{{'+name+'}}')}));
  const plan=compileRecordRoutes(book.config,book.formats,{fragments,objects:book.objects});
  const frameCache=createBookFrame(book,scope,stats,shared,turn);
  const result=await renderRecordRoutes(plan,{...scope,frameCache,selection});
  if(!current())stale();
  selection.forEach((name,k)=>{for(const i of group.get(name))values[i]=result.values[k];});
 }
 return values;
}

async function project(book,scope,stats,shared,turn){
 const {snapshot}=scope;
 const cache=createBookFrame(book,scope,stats,shared,turn);
 const edition=openBookEdition(book,snapshot.state.runtime);
 for(const {owner,name,machine} of book.states){
  const saved=machine&&edition.labels.get(name);
  const value=machine?(saved.hidden?null:saved.label):turn.outputs.get(owner)?.get(name);
  cache.bookStates.set(name,value);
 }
 const counts={};
 const frame=await readConditionFrame(book.config,{...scope,cache,sources:book.sources,stats:counts});
 const {facts,groups}=frame;
 let {decisions}=frame;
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
   decisions=frame.decide(frame.shared,facts);
  }
 }
 countProjections(stats,counts);
 // Only this book's selected fragments may use these settled inputs.
 cache.settled=frame.settled();
 function eligible(row){
  for(const roll of row.rolls)if(!scope.rolls?.has(roll))return false;
  if(row.guide){
   const {names,thresholds}=row.guide;
   if(!names.some(name=>Number.isFinite(facts.get(name))&&facts.get(name)>=thresholds.get(name))){
    if(names.some(name=>!facts.has(name)))stats.unknown++;
    return false;
   }
  }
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
  if(!missing){
   result.push({enabled:true,refs});stats.selected++;
   if(entry.guide)stats.guided++;
  }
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
 const stats=bookStats(program);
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
 const turn={advance:canCommit&&!prior,outputs:new Map(),readings:new Map(),editions:{}};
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
  const plan=compileRecordRoutes(frame.book.config,frame.book.formats,{fragments:selected,objects:frame.book.objects});
  const result=await renderRecordRoutes(plan,{...scope,frameCache:frame.cache});
  guard();
  countProjections(stats,result);
  if(result.text)sections.push(result.text);
 }
 const text=sections.join('\n\n');
 limit(text.length<=65536);
 return {text,stats};
}

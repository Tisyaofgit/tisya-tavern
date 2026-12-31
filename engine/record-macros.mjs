import {effectiveIndex} from './record-effective.mjs';
import {parameterSlots} from './record-parameters.mjs';
import {prefixEditions} from './record-versions.mjs';
import {readerAccess} from './archive-reader.mjs';
import {compileCalendarFields,worldMinute} from './world-clock.mjs';
import {digest,fail,stableId,immutableValue} from './common.mjs';
import {compileRecordComposition} from './record-composition.mjs';
import {FORMAT_TABLE} from './record-formats.mjs';
import {invalidSource,validateCommand} from './record-commands.mjs';
import {guardEventTarget,ruleProjector,ruleGraph,triggerSources,validateRule,validRuleId,validateStateTriggers,validateTrigger} from './record-triggers.mjs';
import {validateRequirements} from './object-types.mjs';
import {recordSubjects,singleSubject} from './record-subjects.mjs';
import {createRecordSource} from './record-source.mjs';

// Formats travel between stories. A binding (including any write destination)
// belongs only to its local story and contractor. Never save an expansion.
export const ROUTES='X_RECORD_ROUTES';
export const routeSchema=()=>({
 id:ROUTES,label:'故事宏与叙事模板',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','ID'],['owner','TEXT'],['story','TEXT'],['program','JSON']]
  .map(([key,type])=>({key,label:key,type,program_owned:true,prompt_omit:true}))
});
const routeId=(owner,story)=>stableId([ROUTES,owner,story]);
const address=(a,b)=>JSON.stringify([a,b]);
const validKey=x=>typeof x==='string'&&x.length<=200&&!!x.trim()&&!Object.hasOwn(Object.prototype,x);
const validName=s=>validKey(s)&&/^[\p{L}\p{N}_-]{1,36}$/u.test(s);
export {validName as validMacroName};
// Cardinality belongs to the declaration. A list with one result remains
// a list, and narrative formatting never grants access to a raw value.
export const isRecordValue=m=>m.mode==='calendar'||m.mode==='effective'||
 (m.mode==='value'||m.mode==='membership')&&singleSubject(m.subject);
const shape=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>keys.includes(k));
const check=(ok,code='MACRO_DEFINITION')=>{if(!ok)fail(code,'请检查宏的名称、绑定和模板引用');};
const blank=()=>({macros:[],templates:[],commands:[]});
const maxEntries=128;

const outputs={faces:'点数',total:'合计',modifier:'修正',result:'结果'};
const projected=new WeakSet();
const reference=ok=>check(ok,'MACRO_REFERENCE');

// Parse authored text once, before any field value or die result exists.
// This is a closed set of tokens, not a general expression language.
export function parseRecordTemplate(template,{allowLiteral=false}={}){
 const names=new Set(),rolls=new Map();
 const text=template.replace(/\\[\\{}]?|\{\{([^{}]+)\}\}|<%([\s\S]*?)%>|<%|%>|[{}]/gu,(raw,token,expression)=>{
  if(raw[0]==='\\')return raw.length===1?'\\\\':raw;
  if(expression!==undefined){
   const call=/^=\s*(macro|dice)\s*\(\s*(["'])([\p{L}\p{N}_-]{1,36})\2\s*\)\s*(?:\.(faces|total|modifier|result)\s*)?$/u.exec(expression);
   reference(call&&(call[1]==='dice')===!!call[4]);
   token=call[3]+(call[4]?'.'+outputs[call[4]]:'');
  }
  if(allowLiteral&&!token&&(raw==='{'||raw==='}'))return '\\'+raw;
  reference(token);
  const [name,key,...extra]=token.split('.');
  reference(validName(name)&&!extra.length);
  if(key===undefined)names.add(name);
  else{
   reference(Object.values(outputs).includes(key));
   rolls.set(token,{name,key});
  }
  return '{{'+token+'}}';
 });
 reference(allowLiteral||names.size||rolls.size);
 return {text,names,rolls};
}

function directSubject(m,allowList){
 if(m.subject==='record')return validKey(m.recordId);
 if(m.recordId!=null&&m.recordId!=='')return false;
 return recordSubjects(m.table,{via:!allowList}).includes(m.subject);
}

// Cache only checked, immutable definitions. Projection values never
// survive the snapshot, a change of audience or a transition to delivery.
const calendarIndexes=new WeakMap();
function calendarIndex(config){
 if(calendarIndexes.has(config))return calendarIndexes.get(config);
 const index=compileCalendarFields(config.calendarFields,config.macros);
 if(Object.isFrozen(config))calendarIndexes.set(config,index);
 return index;
}
export const calendarUnit=(config,macro)=>calendarIndex(config).root(macro.field)?'tick':'minute';
function calendarProjection(index,snapshot,stats){
 let minute;
 const values=new Map(),seen=new Set();
 const world=()=>minute===undefined?(minute=worldMinute(readerAccess(snapshot))):minute;
 const counter=(m,total)=>({total,axis:digest([m.table,m.recordId,m.field])});
 const point=index.project(m=>{
  if(!m){
   const w=world();
   return w&&{total:w.now,axis:w.axis};
  }
  return counter(m,values.get(m.name));
 });
 function value(m){
  const v=point(m.field)?.[m.output]??null;
  if(!seen.has(m.name)){
   seen.add(m.name);
   stats.calendarReads=(stats.calendarReads??0)+1;
   if(v==null)stats.calendarUnknown=(stats.calendarUnknown??0)+1;
  }
  return v;
 }
 const readRoot=id=>{
  const m=index.root(id);
  return m?values.get(m.name):world()?.now;
 };
 return {...index,world,point,value,readRoot,counter,feed:(m,v)=>values.set(m.name,v)};
}

export function checkProgram(input){return checkDeclarations(input);}
// A state output exists only in a checked, read-only book projection. It
// cannot be registered by a saved macro, command, or an authored @macro.
export function checkBookProgram(input,names,readings=new Map()){
 const states=new Set(names);
 const outputs=[...readings].map(([name,{type}])=>({name,mode:'bookReading',type}));
 const config=checkDeclarations({...input,macros:[...input.macros,...names.map(name=>({name,mode:'bookState'})),...outputs]},states,readings);
 projected.add(config);
 return config;
}
function checkDeclarations(input,states,readings){
 const data=immutableValue(input,'MACRO_DEFINITION');
 check(shape(data,['macros','templates','commands','triggers','rules','calendarFields'])&&JSON.stringify(data).length<=131072);
 const {macros,templates,commands,triggers=[],rules=[]}=data;
 for(const items of [macros,commands,templates,triggers,rules]){
  check(Array.isArray(items)&&items.length<=maxEntries);
  const names=new Set();
  for(const item of items){
   check(validName(item?.name)&&!names.has(item.name),'MACRO_NAME');
   names.add(item.name);
  }
 }
 const byName=new Map(macros.map(m=>[m.name,m]));
 const calendar=calendarIndex(data),effective=effectiveIndex(macros);
 for(const m of macros){
  if(m.mode==='bookReading'){
   check(readings?.has(m.name)&&readings.get(m.name).type===m.type&&shape(m,['name','mode','type']));
   continue;
  }
  if(m.mode==='bookState'){
   check(states?.has(m.name)&&shape(m,['name','mode']),'MACRO_DEFINITION');
   continue;
  }
  if(m.mode==='calendar'||m.mode==='effective')continue;
  check(shape(m,['name','table','subject','mode','separator','field','recordId','format','via','requires'])&&
   validKey(m.table)&&['value','expression','form','membership'].includes(m.mode)&&
   (m.separator===undefined||typeof m.separator==='string'&&m.separator.length<=32));
  if(Object.hasOwn(m,'requires'))validateRequirements(m.requires);
  if(m.subject==='matching')check(m.requires&&m.recordId===undefined&&m.via===undefined);
  else if(m.subject==='linked'){
   const via=m.via;
   check(m.recordId===undefined&&shape(via,states?['table','subject','recordId','field','requires']:['table','subject','recordId','field'])&&
    validKey(via.table)&&validKey(via.field)&&directSubject(via,false));
   if(Object.hasOwn(via,'requires'))validateRequirements(via.requires);
  }else check(m.via===undefined&&directSubject(m,true));
  if(m.mode==='membership'){
   check(singleSubject(m.subject)&&m.requires&&!Object.hasOwn(m,'field')&&!Object.hasOwn(m,'format'));
   continue;
  }
  check(m.mode==='form'||validKey(m.field));
  check(m.mode==='value'||validName(m.format));
 }
 // Validate every declaration before resolving IDs, including inactive
 // rules. A forward reference is legal, an execution cycle never is.
 const ruleIds=new Set();
 for(const item of rules){
  check(shape(item,['id','name','when'])&&validRuleId(item.id)&&!ruleIds.has(item.id),'MACRO_RULE');
  validateRule(item,macros);
  ruleIds.add(item.id);
 }
 const graph=ruleGraph(rules);
 for(const id of ruleIds)graph.visit(id);
 for(const command of commands){
  check(!byName.has(command.name),'MACRO_NAME');
  validateCommand(command);
  if(command.valueMacro&&!parameterSlots.command.accepts(byName.get(command.valueMacro)))invalidSource();
 }
 validateStateTriggers(triggers,commands,macros,calendar);
 // Template titles are local labels. Only callable names share a namespace.
 const reserved=new Set([...byName.keys(),...commands.map(c=>c.name)]);
 const dice=new Map();
 for(const trigger of triggers){
  check(!reserved.has(trigger.name),'MACRO_NAME');
  validateTrigger(trigger,data,graph,calendar);
  if(trigger.mode==='change'){
   for(const name of effective.refs(trigger.macro).size?effective.expand([trigger.macro]):[]){
    const m=byName.get(name);
    guardEventTarget(trigger,m.mode==='calendar'?calendar.root(m.field):m,commands);
   }
  }
  if(trigger.dice)dice.set(trigger.name,trigger);
 }
 for(const t of templates){
  check(shape(t,['name','enabled','template','ruleRef'])&&typeof t.enabled==='boolean'&&typeof t.template==='string'&&t.template.length<=8192);
  if(Object.hasOwn(t,'ruleRef'))check(ruleIds.has(t.ruleRef),'MACRO_RULE');
  const refs=parseRecordTemplate(t.template);
  for(const name of refs.names)reference(byName.has(name));
  for(const {name,key} of refs.rolls.values())reference(dice.has(name)&&(key!=='结果'||parameterSlots.target.valid(dice.get(name))));
 }
 return data;
}

export function routeChange(owner,story,program){
 return {tableId:ROUTES,recordId:routeId(owner,story),values:{owner,story,program:checkProgram(program)}};
}
export function checkRouteChange(change,owner,story,previous){
 const v=change.values;
 check(validKey(owner)&&validKey(story)&&!change.remove&&!change.states&&shape(v,['owner','story','program'])&&
  v.owner===owner&&v.story===story&&change.recordId===routeId(owner,story)&&
  (!previous||previous.values.owner===owner&&previous.values.story===story),'MACRO_SCOPE');
 checkProgram(v.program);
}
export function programFor(global,owner,story){
 const table=global.state.tables?.[ROUTES];
 if(!table||!owner||!story)return null;
 const route=table[routeId(owner,story)]?.values;
 return route?.story===story&&route.owner===owner?route.program:null;
}
export function routeAtPrefix(global,owner,story,messages){
 const current=global&&programFor(global,owner,story);
 if(!current)return null;
 const cut=prefixEditions(global.routeHistory?.[routeId(owner,story)],current,messages);
 if(cut)checkProgram(cut.program);
 return cut;
}
export function routeHistoryFor(global,owner,story){
 return owner&&story?global?.routeHistory?.[routeId(owner,story)]:undefined;
}
export function readDefinitions(global,owner,story,{delivery=false}={}){
 const saved=programFor(global,owner,story)??blank(),formats=new Map();
 let config=saved;
 if(delivery){
  if(!saved.triggers?.some(t=>t.enabled)&&!saved.templates?.some(t=>t.enabled))return null;
  const program=checkProgram(saved);
  const triggers=program.triggers?.filter(t=>t.enabled).map(({onPass,onFail,activate,deactivate,onEnter,onLeave,onPulse,onMiss,...rule})=>rule);
  const active=new Set(triggers?.map(t=>t.name)),names=new Set();
  const templates=program.templates.filter(t=>{
   if(!t.enabled)return false;
   const refs=parseRecordTemplate(t.template);
   for(const {name} of refs.rolls.values())if(!active.has(name))return false;
   for(const name of refs.names)names.add(name);
   return true;
  });
  if(!templates.length&&!triggers?.length)return null;
  const inputs=triggerSources([...(triggers??[]),...templates.filter(t=>t.ruleRef)],program.rules);
  for(const name of effectiveIndex(program.macros).expand([...names,...inputs.macros]))names.add(name);
  const dependencies=new Set(),calendar=calendarIndex(program);
  for(const m of program.macros)if(m.mode==='calendar'&&names.has(m.name)){
   for(const field of calendar.chain(m.field))dependencies.add(field.id);
   const root=calendar.root(m.field);
   if(root)names.add(root.name);
  }
  const rules=Array.from(inputs.shared.values(),({id,when})=>({id,when}));
  // Verify command references on the complete program, then drop all write
  // capabilities. Only this frozen read projection may skip revalidation.
  config=immutableValue({templates,macros:program.macros.filter(m=>names.has(m.name)),commands:[],
   ...(dependencies.size?{calendarFields:program.calendarFields.filter(f=>dependencies.has(f.id))}:{}),
   ...(triggers?{triggers}:{}),...(rules.length?{rules}:{})},'MACRO_DEFINITION');
  projected.add(config);
 }
 for(const row of Object.values(global.state.tables?.[FORMAT_TABLE]??{})){
  const v=row.values;
  if(!owner||v.owner!==owner)continue;
  if(!delivery||config.macros.some(m=>m.table===v.table_key&&m.format===v.template.name))
   formats.set(address(v.table_key,v.template.name),v.template);
 }
 return {config,formats};
}

// A saved short form supplies columns and their expressions. Its preview
// wrapper is replaced by the authored narrative template exactly once.
export function compileRecordRoutes(input,formats,{preview=false,strict=false,fragments=null,objects=null}={}){
 const config=projected.has(input)?input:checkProgram(input),columns={},calls=Object.create(null),forms={},bindings=new Map();
 let n=0,missing=0;
 function column({key,expression,unit}){
  const alias='f'+n++;
  columns[alias]={key,expression,unit};
  return alias;
 }
 for(const m of config.macros){
  const subject='s'+bindings.size;
  if(m.mode==='calendar'||m.mode==='effective'||m.mode==='bookState'||m.mode==='bookReading'){
   bindings.set(subject,m);
   calls[m.name]={subject:m.mode,field:column({key:subject,expression:'{x}'}),mode:'value'};
   continue;
  }
  if(m.mode==='membership'){
   // A private boolean projection. Never materialize a fictitious column
   // on a business object or grant permission to read a substitute field.
   bindings.set(subject,m);
   calls[m.name]={subject:'membership',field:column({key:subject,expression:'{x}'}),mode:'expression'};
   continue;
  }
  const format=m.mode==='value'?null:formats.get(address(m.table,m.format));
  const spec=m.mode==='value'?{key:m.field,expression:'{x}'}:format?.columns.find(c=>c.key===m.field);
  const bound=m.mode==='form'?!!format:!!spec;
  if(!bound){
   check(!strict,'MACRO_FORMAT');
   missing++;
  }
  bindings.set(subject,bound?m:null);
  const common={subject,separator:m.separator??'、'};
  if(m.mode==='form'||!bound){
   forms[subject]={parts:bound?format.columns.map(c=>'{'+column(c)+'}'):[],separator:format?.separator??''};
   calls[m.name]={...common,form:subject};
  }else calls[m.name]={...common,field:column(spec),mode:m.mode};
 }
 if(objects){
  check(projected.has(input)&&fragments);
  for(const [name,template] of objects)calls[name]={template};
 }
 const active=new Set(config.triggers?.filter(t=>t.enabled).map(t=>t.name));
 const outcomes=new Map(),parts=[],gates=[];
 // A book joins already parsed pieces, never the output of a prior expansion.
 for(const t of fragments??config.templates){
  if(!preview&&!t.enabled)continue;
  const refs=fragments?t.refs:parseRecordTemplate(t.template);
  if(!preview&&[...refs.rolls.values()].some(r=>!active.has(r.name)))continue;
  parts.push(refs.text);gates.push(t.ruleRef);
  for(const [key,ref] of refs.rolls){
   if(outcomes.has(key))continue;
   outcomes.set(key,ref);
   calls[key]={subject:'dice',field:column({key,expression:'{x}'}),mode:'value'};
  }
 }
 const plan=compileRecordComposition({fields:columns,forms,macros:calls,budget:fragments?65536:undefined,template:{parts,separator:'\n\n'}});
 // Retain read dependencies only. A disabled section is never resolved.
 const refs=new Set(gates.filter(Boolean));
 const guarded=refs.size?{gates,macros:config.macros,calendarFields:config.calendarFields,
  sources:triggerSources([...refs].map(ruleRef=>({enabled:true,ruleRef})),config.rules)}:null;
 return {plan,bindings,missing,templates:parts.length,outcomes,preview,guarded,macros:config.macros,calendar:calendarIndex(config)};
}

export function recordFrameCache(snapshot,playerBinding){
 return {source:recordSource(snapshot,playerBinding),cells:new Map(),tests:new Map()};
}
function recordSource(snapshot,playerBinding){
 return createRecordSource({...snapshot,journal:{scope:{...snapshot.journal?.scope,playerBinding}}});
}
function dispatch(queries,current,snapshot,source,specs){
 return queries({current,bindings:specs,permit:(owner,key,mode)=>
  owner==='MATERIAL'&&mode==='read'&&Object.hasOwn(specs,key)},snapshot,
  ({tableId,recordId,field})=>source.cell(tableId,recordId,field));
}

function observe(source,m,stats,targets){
 const capture=targets&&m.subject!=='record'?a=>targets.set(m.name,a):undefined;
 const value=source.membership(m,capture);
 stats.membershipChecks=(stats.membershipChecks??0)+1;
 if(value===null)stats.membershipUnknown=(stats.membershipUnknown??0)+1;
 return value;
}

// Resolve permissions per binding before merging physical coordinates. The
// settlement and narrative paths share the same per-snapshot projection.
function prepareInputs(macros,requested,{source,stats,targets,cache,calendar,register,settled,
 index=effectiveIndex(macros),project=index.projector(requested,stats,settled)}){
 const names=index.expand(requested,settled),values=new Map(),bindings=[],owners=new Map();
 // Expand only the requested projections into authorized single-value
 // inputs. Share each physical field with the ordinary macro dispatch.
 const active=[],local=new Set();
 for(const name of names){
  const reading=cache?.readings?.get(name);
  if(!reading)continue;
  active.push([name,reading]);
  if(!cache.measured.has(name)){
   if(reading.bound)for(const source of reading.bound.values())local.add(source);
   else for(const key of reading.refs)names.add(key);
  }
 }
 const outputs=macros.filter(m=>m.mode==='calendar'&&names.has(m.name));
 for(const m of outputs){
  const root=calendar.root(m.field);
  if(root)names.add(root.name);
 }
 function bind(m,key){
  const ids=source.resolve(m);
  if(ids.length!==1)return;
  const row={tableId:m.table,recordId:ids[0]};
  register(row,m.field);
  bindings.push({m,row,key});
 }
 // Object inputs are keyed by their binding, not by a public macro name.
 // They are never selectable independently or usable as command targets.
 for(const m of local)bind(m,m);
 for(const m of macros){
  if(!names.has(m.name))continue;
  if(m.mode==='bookState'){
   const value=cache?.bookStates?.get(m.name);
   if(value!=null)values.set(m.name,value);
  }else if(m.mode==='membership'){
   const value=cache?.tests.has(m.name)?cache.tests.get(m.name):observe(source,m,stats,targets);
   cache?.tests.set(m.name,value);
   if(value!==null)values.set(m.name,value);
  }else if(m.mode==='value')bind(m,m.name);
 }
 return cellFor=>{
  for(const {m,row,key} of bindings){
   const cell=cellFor(row,m.field),value=cell?.value;
   if((cell?.state==='known'||cell?.state==='derived')&&
    (Number.isFinite(value)||typeof value==='boolean'||typeof value==='string'&&value.trim())){
    values.set(key,value);
    owners.set(key,JSON.stringify([row.tableId,row.recordId]));
    if(targets&&m.name&&m.subject!=='record')targets.set(m.name,row.recordId);
   }
  }
  for(const m of outputs){
   const root=calendar.root(m.field);
   if(root)calendar.feed(root,values.get(root.name));
  }
  for(const m of outputs){
   const value=calendar.value(m);
   if(value!=null){
    values.set(m.name,value);
    if(targets)targets.set(m.name,digest([calendar.point(m.field).axis,value]));
   }
  }
  for(const [name,reading] of active){
   if(!cache.measured.has(name)){
    // The owner definition and every authorized operand must agree.
    // This cache belongs to a single dispatch, never the persisted edition.
    const key=reading.measure??reading;
    const variants=cache.sharedReadings?.get(key)??new Map();
    const refs=reading.bound?[...reading.bound.values()]:[...reading.refs];
    const inputs=refs.map(key=>values.get(key));
    let coherent=true,variant='';
    if(reading.measure){
     const records=refs.map(k=>owners.get(k));
     coherent=!!records[0]&&records.every(r=>r===records[0]);
     // Alternating requests for two objects must not evict each other.
     // Secure the comparison by resolved row AND the actual schema mapping.
     variant=JSON.stringify([records,reading.bound?refs.map(m=>m.field):null]);
    }
    const previous=variants.get(variant);
    const reused=previous&&inputs.length===previous.inputs.length&&inputs.every((n,i)=>Object.is(n,previous.inputs[i]));
    // Different parts (score, change, prose) of one trajectory share a
    // measurement across gates and rendering, but never across turns.
    let measured=reused?previous.value:null;
    if(!reused&&coherent){
     const frame=reading.bound?new Map([...reading.bound].filter(([,m])=>values.has(m)).map(([k,m])=>[k,values.get(m)])):values;
     measured=(reading.measure??reading.read)(frame);
    }
    const value=reading.select?reading.select(measured):measured;
    cache.measured.set(name,value);
    if(reused)cache.readingStats.sharedReadings++;
    else{
     variants.set(variant,{inputs,value:measured});
     cache.sharedReadings?.set(key,variants);
     if(reading.geometry){
      cache.readingStats.graphChecks++;
      if(!measured)cache.readingStats.graphUnknown++;
     }else if(reading.measure){
      cache.readingStats.journeyChecks++;
      if(!measured)cache.readingStats.journeyUnknown++;
      else if(measured.active)cache.readingStats.journeyActive++;
     }
    }
    if(!reused||reading.measure)cache.readingStats[value==null?'unresolved':'measured']++;
   }
   const value=cache.measured.get(name);
   if(value!=null)values.set(name,value);
  }
  for(const m of local)values.delete(m);
  project(values);
  for(const name of names)if(!requested.has(name))values.delete(name);
  return values;
 };
}

const cellKey=(row,field)=>address(address(row.tableId,row.recordId),field);
export function readTriggerInputs(config,scope){
 return collectInputs(config,scope);
}
async function collectInputs(config,{snapshot,playerBinding,current,queries,stats={},targets,
 sources=triggerSources(config.triggers,config.rules),cache,counts,index,calendar=calendarProjection(calendarIndex(config),snapshot,stats)},project){
 if(!sources.macros.size)return new Map();
 check(current()===true,'MACRO_STALE');
 const source=cache?.source??recordSource(snapshot,playerBinding),specs={},aliases=new Map();
 const finish=prepareInputs(config.macros,sources.macros,{source,stats,targets,cache,calendar,index,project,register(row,field){
  const key=cellKey(row,field);
  if(aliases.has(key)||cache?.cells.has(key))return;
  const alias='p'+aliases.size;
  specs[alias]={...row,field};
  aliases.set(key,alias);
 }});
 if(!aliases.size)return finish((row,field)=>cache?.cells.get(cellKey(row,field)));
 const pipeline=dispatch(queries,current,snapshot,source,specs);
 try{
  const cells=await pipeline.bind('MATERIAL').read([...aliases.values()]);
  check(current()===true,'MACRO_STALE');
  if(cache){
   for(const [key,alias] of aliases)cache.cells.set(key,cells[alias]);
   cache.report=pipeline.report();
  }
  if(counts){
   const {fields,batches}=pipeline.report();
   Object.assign(counts,{fields,batches});
  }
  return finish((row,field)=>{
   const key=cellKey(row,field);
   return cache?cache.cells.get(key):cells[aliases.get(key)];
  });
 }finally{pipeline.close();}
}

// Collect all enabled consumers once per reviewed snapshot. A worldbook
// reference is projected, never scanned for chance, cooldown or redemptions.
export async function readConditionFrame(config,scope){
 const {current,projectConditions,snapshot,stats={}}=scope;
 const source=scope.sources??triggerSources(config.triggers,config.rules);
 const index=effectiveIndex(config.macros);
 const sources={...source,macros:index.expand(source.macros),byTrigger:new Map()};
 for(const [trigger,slice] of source.byTrigger??[]){
  sources.byTrigger.set(trigger,{...slice,macros:index.expand(slice.macros),
   ...(slice.eventMacros?{eventMacros:index.expand(slice.eventMacros)}:{})});
 }
 const calendar=scope.calendar??calendarProjection(calendarIndex(config),snapshot,stats);
 // Write-only operands join the same authorized read batch, without
 // becoming trigger predicates or granting a template a read capability.
 if(scope.valueSources?.size){
  for(const name of index.expand(scope.valueSources))sources.macros.add(name);
  for(const m of config.macros)if(m.mode==='calendar'&&sources.macros.has(m.name)){
   const root=calendar.root(m.field);
   if(root)sources.macros.add(root.name);
  }
 }
 const reproject=index.projector(sources.macros,stats);
 const facts=await collectInputs(config,{...scope,sources,stats,calendar,index},reproject);
 check(current()===true,'MACRO_STALE');
 const refs=[...sources.refs],groups=refs.length&&projectConditions?projectConditions(snapshot,refs):new Map();
 const decide=ruleProjector(groups,stats),decisions=decide(sources.shared,facts);
 stats.ruleDepth=sources.depth;
 stats.ruleNodes=sources.nodes;
 stats.conditionGroups=refs.length;
 stats.ruleChecks=decisions.size;
 function settled(){
  const values=new Map();
  for(const key of sources.macros)values.set(key,facts.get(key));
  return {macros:config.macros,values};
 }
 return {facts,groups,decisions,calendar,reproject,decide,index,settled,shared:sources.shared,byTrigger:sources.byTrigger};
}

// All read-only consumers use the same evidence frame. The caller owns the
// validated story program. Internal dependencies never become result keys.
export async function readRecordSelection(config,{ids,names,boundaries},scope){
 const rules=config.rules??[],stats=scope.stats??{};
 const consumers=rules.filter(r=>ids.has(r.id)).map(r=>({enabled:true,ruleRef:r.id}));
 const sources=triggerSources(consumers,rules);
 const readable=new Map(config.macros.filter(isRecordValue).map(m=>[m.name,m]));
 for(const name of names)if(readable.has(name))sources.macros.add(name);
 const cumulative=name=>{
  const m=readable.get(name);
  return m?.mode==='calendar'&&m.output==='total'?m:null;
 };
 for(const {name} of boundaries.values())if(cumulative(name))sources.macros.add(name);
 const {facts,decisions,calendar}=await readConditionFrame(config,{...scope,sources,stats,counts:stats});
 const values=new Map(),verdicts=new Map(),positions=new Map();
 for(const name of names)values.set(name,readable.has(name)?facts.get(name)??null:null);
 for(const id of ids)verdicts.set(id,decisions.get(id)??null);
 // Inverse projection is only available after an authorized observation.
 // Multiple aliases and next/explicit requests can share the same boundary.
 const resolved=new Map();
 for(const [key,{name,total}] of boundaries){
  const m=cumulative(name),now=facts.get(name);
  const n=total??now+1;
  if(!m||!Number.isSafeInteger(now)||!Number.isSafeInteger(n)){
   positions.set(key,null);
   continue;
  }
  const target=address(m.field,n);
  if(!resolved.has(target)){
   try{resolved.set(target,calendar.boundary(m.field,n));}
   catch(e){
    if(e?.code!=='MACRO_CALENDAR')throw e;
    resolved.set(target,null);
   }
  }
  positions.set(key,resolved.get(target));
 }
 const missing=map=>[...map.values()].filter(v=>v===null).length;
 Object.assign(stats,{unknown:missing(verdicts),valueRequests:values.size,valueUnknown:missing(values),
  boundaryRequests:positions.size,boundaryUnknown:missing(positions),boundaries:resolved.size});
 return {verdicts,values,positions};
}

export async function evaluateRecordRules(config,ids,scope){
 return (await readRecordSelection(config,{ids:new Set(ids),names:[],boundaries:new Map()},scope)).verdicts;
}

// Dice are transient typed cells in the same render plan. They never become
// Matrix queries or template text and cannot survive a subsequent render.
function outcomeCell({name,key},rolls,preview){
 if(preview)return {state:'known',value:'「未投骰」'};
 const roll=rolls?.get(name);
 if(!roll)return null;
 let value;
 if(key==='点数'){
  if(!Array.isArray(roll.faces)||!roll.faces.length||!roll.faces.every(n=>Number.isSafeInteger(n)&&n>0))return null;
  value=roll.faces.join('、');
 }else if(key==='结果'){
  if(typeof roll.passed!=='boolean')return null;
  value=roll.passed?'成功':'失败';
 }else{
  value=key==='合计'?roll.total:roll.modifier;
  if(!Number.isSafeInteger(value))return null;
 }
 return {state:'known',value};
}

// All requests in one render use the identical reviewed snapshot, including
// during a swipe. The workspace query dispatcher coalesces physical reads.
// Only the reader-authorized projection can enter the composition service.
export async function renderRecordRoutes(compiled,{snapshot,playerBinding,current,queries,rolls,projectConditions,frameCache,selection}){
 const {plan,bindings,missing,templates,outcomes,preview,guarded}=compiled;
 if(!templates)return {text:'',missing,templates,batches:0,fields:0,reused:0};
 const source=frameCache?.source??recordSource(snapshot,playerBinding);
 const coords=new Map(),specs={},roles=new Map(),rows=new Map(),stats={};
 // Limit reuse to this one audience and snapshot. A closed section must
 // never resolve its private macro subjects, even to prepare a preview.
 const calendar=calendarProjection(compiled.calendar,snapshot,stats);
 const virtual=new Set();
 let pipeline,pending,includePart,cache=frameCache;
 let resolved=cache?.settled?.macros===compiled.macros?new Map(cache.settled.values):new Map();
 if(guarded){
  cache??={source,cells:new Map(),tests:new Map()};
  const {settled,decisions:verdicts}=await readConditionFrame(guarded,
   {snapshot,playerBinding,current,queries,projectConditions,stats,cache,calendar,sources:guarded.sources});
  resolved=settled().values;
  includePart=i=>!guarded.gates[i]||verdicts.get(guarded.gates[i])===true;
  stats.filtered=guarded.gates.filter((_,i)=>!includePart(i)).length;
 }
 function resolve(subject){
  if(subject==='dice'||subject==='membership'||subject==='calendar'||subject==='effective'||subject==='bookState'||subject==='bookReading')return [subject];
  if(!roles.has(subject)){
   const m=bindings.get(subject);
   const ids=m?source.resolve(m).map(id=>{
    const key=address(m.table,id);
    rows.set(key,{tableId:m.table,recordId:id});
    return key;
   }):[];
   roles.set(subject,ids);
  }
  return roles.get(subject);
 }
 function permit(id,field,_mode,alias){
  if(id==='dice')return alias==='dice'&&outcomes.has(field);
  if(id==='membership'||id==='calendar'||id==='effective'||id==='bookState'||id==='bookReading'){
   const m=bindings.get(field);
   if(alias!==id||m?.mode!==id)return false;
   if(!resolved.has(m.name))virtual.add(m.name);
   return true;
  }
  if(!rows.has(id)||!resolve(alias).includes(id))return false;
  register(rows.get(id),field);
  return true;
 }
 function register(row,field){
  const tableId=row.tableId??row.table,recordId=row.recordId;
  const key=address(address(tableId,recordId),field);
  if(!coords.has(key)&&!cache?.cells.has(key)){
   const name='p'+coords.size;
   specs[name]={tableId,recordId,field};
   coords.set(key,name);
  }
 }
 // The composition planner calls permit for all visible fragments before
 // any read. A derived field uses the same batch as a literal source.
 async function cells(){
  const finish=virtual.size?prepareInputs(compiled.macros,virtual,{source,stats,cache,calendar,register,settled:resolved}):null;
  let data={};
  if(coords.size){
   pipeline=dispatch(queries,current,snapshot,source,specs);
   data=await pipeline.bind('MATERIAL').read([...coords.values()]);
   check(current()===true,'MACRO_STALE');
   if(frameCache)for(const [key,alias] of coords)frameCache.cells.set(key,data[alias]);
  }
  if(finish){
   const values=finish((row,field)=>{
    const k=cellKey(row,field);
    return coords.has(k)?data[coords.get(k)]:cache?.cells.get(k);
   });
   for(const name of virtual)resolved.set(name,values.get(name));
  }
  return data;
 }
 async function read(id,keys){
  if(id==='dice')return Object.fromEntries(keys.map(key=>[key,outcomeCell(outcomes.get(key),rolls,preview)]));
  const data=await (pending??=cells());
  if(id==='membership'||id==='calendar'||id==='effective'||id==='bookState'||id==='bookReading'){
   return Object.fromEntries(keys.map(key=>{
    const value=resolved.get(bindings.get(key).name);
    return [key,value==null?null:{state:'derived',value}];
   }));
  }
  return Object.fromEntries(keys.map(key=>{
   const addressKey=address(id,key);
   return [key,coords.has(addressKey)?data[coords.get(addressKey)]:cache?.cells.get(addressKey)];
  }));
 }
 try{
  const {text,segments}=await plan.render({resolve,permit,read,current,includePart,separate:!!selection});
  if(selection){
   check(segments.length===selection.length&&frameCache,'MACRO_REFERENCE');
   const byName=new Map(compiled.macros.map(m=>[m.name,m]));
   const values=segments.map((part,i)=>{
    if(part===null)return null;
    const m=byName.get(selection[i]);
    if(m?.mode==='bookReading')return resolved.get(m.name)??null;
    if(m?.mode!=='value')return part;
    const ids=source.resolve(m);
    if(ids.length!==1)return null;
    const cell=frameCache.cells.get(cellKey({tableId:m.table,recordId:ids[0]},m.field));
    return cell?.value??null;
   });
   return {values};
  }
  const report=pipeline?.report();
  return {text,missing,templates,...stats,fields:(report?.fields??0)+(cache?.report?.fields??0),
   batches:(report?.batches??0)+(cache?.report?.batches??0),reused:plan.report().reused};
 }finally{pipeline?.close();}
}

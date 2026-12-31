import {fail,clone} from './common.mjs';
import {parameterSlots} from './record-parameters.mjs';
import {checkComparison,comparisonType,compileTriggerCondition,triggerLeaves,triggerSources,validRuleId} from './record-triggers.mjs';
import {editionProgram} from './record-versions.mjs';
import {typeOptions} from './object-registry.mjs';
import {readerAccess} from './archive-reader.mjs';
import {createRecordSource} from './record-source.mjs';
import {commandOptions,invalidSource,numericType,validateOperand,validateStateValues,runRecordCommand} from './record-commands.mjs';
import {calendarUnit,checkProgram,compileRecordRoutes,isRecordValue,readRecordSelection,validMacroName,programFor,readConditionFrame,readDefinitions,renderRecordRoutes,routeChange} from './record-macros.mjs';
import {GLOBAL_PREFERENCE_CONTEXT} from './global-preferences.mjs';

const key=(table,id)=>JSON.stringify([table,id]);
const stale=()=>fail('MACRO_STALE','当前故事或配置已变化，请重新读取。');
const fixedCode=code=>['MACRO_TARGET','MACRO_COMPARE','COMMAND_SOURCE','MACRO_HISTORY','MACRO_EFFECTIVE','MACRO_VALUE','MACRO_CALENDAR','MACRO_EVENT_CONFLICT','MACRO_STATE','MACRO_STATE_CONFLICT','MACRO_TIME','MACRO_TIME_CONFLICT','MACRO_TIME_LIMIT'].includes(code)?code:
 /STALE|CONFLICT|CHANGED|DETACHED|MESSAGE_IDENTITY_MISSING/.test(code)?'MACRO_STALE':
 /ACCESS|DENIED/.test(code)?'MACRO_ACCESS':/COMMAND|WORK/.test(code)?'MACRO_COMMAND':
 ['MACRO_RULE_CYCLE','MACRO_RULE_LIMIT','MACRO_RULE'].includes(code)?code:/TYPE_/.test(code)?'MACRO_DEFINITION':/TRIGGER/.test(code)?'MACRO_TRIGGER':/DEFINITION|FORMAT|REFERENCE|COMPOSITION|MACRO_NAME/.test(code)?'MACRO_DEFINITION':'MACRO_FAILED';

// Take copies synchronously, before joining the next workspace batch.
function selection(kind,request){
 const invalid=()=>fail(kind==='rules'?'MACRO_RULE':'MACRO_VALUE',
  kind==='rules'?'请检查共享条件引用。':'请检查资料宏名称和目标累计量。');
 if(!Array.isArray(request)||request.length>512)invalid();
 const keys=[],positions=new Map();
 for(let i=0;i<request.length;i++){
  const item=Object.getOwnPropertyDescriptor(request,String(i))?.value;
  if(kind==='boundaries'){
   if(!item||Object.getPrototypeOf(item)!==Object.prototype||
    !Reflect.ownKeys(item).every(k=>k==='name'||k==='total'))invalid();
   const name=Object.getOwnPropertyDescriptor(item,'name')?.value;
   const total=Object.getOwnPropertyDescriptor(item,'total')?.value;
   if(!validMacroName(name)||Object.hasOwn(item,'total')&&(!Number.isSafeInteger(total)||total<0))invalid();
   const id=key(name,total??null);
   keys.push(id);
   positions.set(id,{name,total});
  }else{
   if(!(kind==='rules'?validRuleId(item):validMacroName(item)))invalid();
   keys.push(item);
  }
 }
 return {keys,positions};
}

function choices(snapshot){
 const access=readerAccess(snapshot),writes=new Map(),tables=createRecordSource(snapshot,{access}).options().map(table=>{
  const types=new Map(access.schema[table.id].fields.map(f=>[f.key,f.type]));
  return {...table,fields:table.fields.map(f=>({...f,type:types.get(f.key)}))};
 });
 for(const table of tables)for(const row of table.records){
  const options=commandOptions(snapshot,table.id,row.id,{access});
  if(options.length)writes.set(key(table.id,row.id),options);
 }
 return {tables,writes,objectTypes:typeOptions(snapshot.state)};
}

// Only one private editor may hold a selection. Neither the Matrix snapshot
// nor an authority callback is returned to the page.
export function createRecordMacroService({account,story,visit,evidence,settled,select,preferences,heads,
 queries,player,openCommand,assertIdle,messages,projectConditions=(_,refs)=>refs?new Map():[],timeout=30000}){
 let epoch=0,sequence=0,visitId=0,queued=null,report={stage:'unavailable'};
 const pending=new Set();
 const update=(stage,values={})=>{report={stage,...values};};
 function invalidate(){epoch++;sequence++;visitId++;queued=null;pending.clear();update('unavailable');}
 function track(job){
  pending.add(job);
  const remove=()=>pending.delete(job);
  job.then(remove,remove);
  return job;
 }
 async function wait(){while(pending.size)await Promise.all([...pending]);}
 async function monitor(current,action){
  const seq=++sequence;
  const publish=(stage,values)=>{if(seq===sequence)update(current()?stage:'unavailable',current()?values:{});};
  publish('collecting');
  let ended=false,timer;
  const valid=()=>!ended&&current();
  try{
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{
    ended=true;reject(Object.assign(Error('操作超时，请重新读取并核实结果'),{code:'MACRO_TIMEOUT'}));
   },timeout);});
   const result=await Promise.race([action(valid),deadline]);
   if(!valid())stale();
   const {empty,...stats}=result.stats;
   publish(empty?'empty':'available',stats);
   return result.value;
  }catch(e){
   publish(e?.code==='MACRO_TIMEOUT'?'timeout':'error',{code:fixedCode(e?.code)});
   throw e;
  }finally{ended=true;clearTimeout(timer);}
 }
 // Requests issued together by different modules share one snapshot and
 // one projection per rule. Only each caller's own selection leaves here.
 async function query(kind,request=[]){
  let selectionCopy;
  try{selectionCopy=selection(kind,request);}
  catch(e){return monitor(()=>true,()=>{throw e;});}
  const {keys,positions}=selectionCopy;
  if(!queued?.current()){
   const owner=account(),id=story(),live=visit(),stamp=visitId;
   const current=()=>stamp===visitId&&live()&&account()===owner&&story()===id;
   const batch=queued={ids:new Set(),names:new Set(),boundaries:new Map(),current};
   batch.job=monitor(current,async valid=>{
    await Promise.resolve();
    if(queued===batch)queued=null;
    if(!owner||!id)fail('MACRO_UNAVAILABLE','请先打开已接入的故事。');
    if(!valid())stale();
    await wait();await settled();
    if(!valid())stale();
    const basis=evidence();
    let token=null;
    const global=await preferences.read({onProjectionHead:h=>{token=h?.token??null;}});
    if(!valid()||pending.size||basis!==evidence())stale();
    const saved=programFor(global,owner,id),config=saved?checkProgram(saved):{macros:[],rules:[]};
    const stats={sharedRules:config.rules?.length??0};
    const result=await select(async(snapshot,mark)=>{
     if(!valid()||!mark?.token||snapshot.state.runtime?.scope?.owner_ref!==owner)stale();
     const reads=batch.ids.size||batch.names.size||batch.boundaries.size?
      await readRecordSelection(config,batch,{snapshot,queries,projectConditions,playerBinding:player(),current:valid,stats}):
      {verdicts:new Map(),values:new Map(),positions:new Map()};
     return {...reads,storyToken:mark.token};
    });
    const end=await heads(id);
    if(!valid()||pending.size||basis!==evidence()||!result||end.token!==result.storyToken||end.global!==token)stale();
    const rules=batch.listRules?(config.rules??[]).map(({id,name})=>({id,name})):[];
    const values=batch.listValues?config.macros.filter(isRecordValue).map(({name,mode})=>({name,mode})):[];
    const empty=!rules.length&&!values.length&&[result.verdicts,result.values,result.positions]
     .every(map=>[...map.values()].every(v=>v===null));
    return {value:{result,rules,values},stats:{...stats,empty}};
   });
  }
  const batch=queued;
  if(kind==='listRules'||kind==='listValues')batch[kind]=true;
  else if(kind==='boundaries')for(const [id,item] of positions)batch.boundaries.set(id,item);
  else for(const id of keys)(kind==='rules'?batch.ids:batch.names).add(id);
  const {result,rules,values}=await batch.job;
  if(!batch.current())stale();
  if(kind==='listRules')return clone(rules);
  if(kind==='listValues')return clone(values);
  if(kind==='boundaries')return keys.map(id=>result.positions.get(id)??null);
  const chosen=kind==='rules'?result.verdicts:result.values;
  return new Map(keys.map(id=>[id,chosen.get(id)??null]));
 }
 function open(){
  const generation=++epoch,live=visit(),owner=account(),id=story();
  let selected=null,busy=false;
  const current=()=>generation===epoch&&live()&&owner===account()&&id===story();
  const guard=valid=>{if(!valid())stale();};
  async function run(fn){
   if(!owner||!id)fail('MACRO_UNAVAILABLE','请先打开已接入的故事。');
   if(busy)fail('MACRO_BUSY','上一项宏操作尚未完成。');
   guard(current);busy=true;
   try{return await monitor(current,fn);}finally{busy=false;}
  }
  const versioned=(version,valid)=>{
   guard(valid);
   if(!selected||selected.version!==version||selected.evidence!==evidence())stale();
   return selected;
  };
  async function read(valid){
   await settled();guard(valid);
   const stamp=evidence();
   let token=null,history,latest,activeRevision;
   const [catalog,global]=await Promise.all([
    select((snapshot,mark)=>{
     if(snapshot.state.runtime?.scope?.owner_ref!==owner||!mark?.token)stale();
     return {...choices(snapshot),conditions:projectConditions(snapshot),storyToken:mark.token};
    }),
    preferences.read({onProjectionHead:h=>{token=h?.token??null;},onRouteHistory:(h,head,rev)=>{history=h;latest=head;activeRevision=rev;}})
   ]);
   const end=await heads(id);
   guard(valid);
   if(!catalog||stamp!==evidence()||end.token!==catalog.storyToken||end.global!==token)stale();
   const {config,formats}=readDefinitions(global,owner,id),version=crypto.randomUUID();
   const tables=catalog.tables.map(t=>({...t,formats:[...formats].filter(([k,f])=>k===key(t.id,f.name)).map(([,f])=>f)}));
   const editions=history?.entries.map(({revision,count})=>({revision,count,active:revision===activeRevision}))??[];
   selected={version,tables,history,latest,config:checkProgram(config),formats,conditions:catalog.conditions,writes:catalog.writes,evidence:stamp,
    token,storyToken:catalog.storyToken,revision:global.revision};
   const canAnchor=!editions.length&&!!programFor(global,owner,id);
   return {value:{version,editions,canAnchor,config:clone(config),tables:clone(tables),conditions:clone(catalog.conditions),objectTypes:catalog.objectTypes},
    stats:{editions:editions.length,empty:!config.macros.length&&!config.commands.length&&!config.rules?.length&&!config.calendarFields?.length,calendarFields:config.calendarFields?.length??0,sharedRules:config.rules?.length??0,macros:config.macros.length,
     templates:config.templates.length,commands:config.commands.length,valueCommands:config.commands.filter(c=>c.valueMacro).length,stateRules:config.triggers?.filter(t=>t.mode==='state'&&t.enabled).length??0}};
  }
  async function onSelection(origin,valid,project){
   const result=await select((snapshot,mark)=>{
    if(mark?.token!==origin.storyToken||snapshot.state.runtime?.scope?.owner_ref!==owner)stale();
    return project(snapshot);
   });
   const end=await heads(id);
   versioned(origin.version,valid);
   if(!result||end.global!==origin.token||end.token!==origin.storyToken)stale();
   return result;
  }
  async function render(input,origin,valid,preview){
   const compiled=compileRecordRoutes(input,origin.formats,{preview,strict:true});
   const available=new Set(origin.conditions.map(c=>c.id));
   const consumers=[...(input.triggers??[]),...input.templates.filter(t=>t.ruleRef)];
   for(const ref of triggerSources(consumers,input.rules).refs)if(!available.has(ref))
    fail('TRIGGER_REFERENCE','请重新选择本故事的可读条件组。');
   const sources=new Set((input.calendarFields??[]).filter(f=>f.source==='macro').map(f=>f.ref));
   const byName=new Map(input.macros.map(m=>[m.name,m]));
   const fieldType=m=>origin.tables.find(t=>t.id===m.table)?.fields.find(f=>f.key===m.field)?.type;
   const numericField=m=>numericType(fieldType(m));
   for(const t of input.triggers??[]){
    if(t.clockMacro)sources.add(t.clockMacro);
    const slot=t.mode==='state'?parameterSlots.pulseTarget:parameterSlots.target;
    const ref=slot.reference(t);
    if(ref){
     const macro=byName.get(ref);
     if(!slot.accepts(macro,fieldType(macro)))fail('MACRO_TARGET','判定目标需要单个数值宏，判定时取整数。');
    }
   }
   // In the save editor the authorized field catalog can reject more
   // mismatches than a portable definition can. No record values required.
   const types=new Map();
   const type=name=>{
    if(!types.has(name)){
     const m=byName.get(name);
     types.set(name,comparisonType(m,m.mode==='value'?fieldType(m):null));
    }
    return types.get(name);
   };
   const checkPair=leaf=>{
    if(leaf?.valueMacro)checkComparison(leaf.compare,type(leaf.macro),type(leaf.valueMacro));
   };
   for(const t of [...input.triggers??[],...input.rules??[]])for(const leaf of triggerLeaves(t))checkPair(leaf);
   for(const m of input.macros)if(m.mode==='effective')for(const step of m.steps)checkPair(step.when);
   for(const name of sources){
    const macro=byName.get(name);
    if(macro.mode==='calendar')continue;
    if(!numericField(macro))
     fail('MACRO_TIME','计时来源需要指定记录上的数值字段。');
   }
   const values=new Map();
   for(const c of input.commands){
    const source=byName.get(c.valueMacro);
    if(source&&!parameterSlots.command.accepts(source,fieldType(source)))invalidSource();
    const option=origin.writes.get(key(c.table,c.recordId))?.find(x=>x.key===c.field);
    values.set(c.name,validateOperand(c,option));
   }
   for(const t of input.triggers??[])if(t.mode==='state')validateStateValues(values.get(t.activate),values.get(t.deactivate));
   return onSelection(origin,valid,snapshot=>
    renderRecordRoutes(compiled,{snapshot,queries,projectConditions,current:valid,playerBinding:player()}));
  }
  function preview(input){
   return run(async valid=>{
    const origin=versioned(selected?.version,valid);
    const {text,...counts}=await render(checkProgram(input),origin,valid,true);
    return {value:text,stats:{...counts,empty:!text}};
   });
  }
  // Editor trials share the same projector but are pinned to the open
  // selection. Draft values never enter another module's saved read batch.
  function testValue(name,inputMacros,draftFields){
   return run(async valid=>{
    const origin=versioned(selected?.version,valid);
    if(!validMacroName(name))fail('MACRO_VALUE','请检查资料宏名称。');
    const config=inputMacros===undefined?origin.config:checkProgram({
     macros:inputMacros,calendarFields:draftFields??[],commands:[],templates:[]});
    const macro=config.macros.find(m=>m.name===name);
    if(!macro||!isRecordValue(macro))fail('MACRO_VALUE','请选择可单独读取的资料宏。');
    const timed=macro.mode==='calendar'&&macro.output==='total';
    const requested={ids:new Set(),names:new Set([name]),boundaries:timed?new Map([[name,{name}]]):new Map()};
    return onSelection(origin,valid,async snapshot=>{
     const stats={};
     const {values,positions}=await readRecordSelection(config,requested,
      {snapshot,queries,projectConditions,playerBinding:player(),current:valid,stats});
     const value={value:values.get(name)};
     if(timed){
      value.boundary=positions.get(name);
      value.unit=calendarUnit(config,macro);
     }
     return {value,stats:{...stats,empty:value.value===null}};
    });
   });
  }
  function testCondition(row,inputMacros,draftRules,draftFields){
   return run(async valid=>{
    const origin=versioned(selected?.version,valid);
    const {macros,calendarFields}=checkProgram({macros:inputMacros,calendarFields:draftFields??origin.config.calendarFields??[],commands:[],templates:[]});
    const {sources,evaluate}=compileTriggerCondition(row?.when,macros,draftRules??origin.config.rules,row?.id);
    return onSelection(origin,valid,async snapshot=>{
     const items=[...sources.shared.values()];
     if(row.id===undefined)items.push(row);
     const stats={combinations:items.length,sharedRules:sources.shared.size,
      clauses:items.reduce((n,t)=>n+triggerLeaves(t).length,0)};
     const {facts,groups,decisions}=await readConditionFrame({macros,calendarFields},{
      snapshot,queries,projectConditions,current:valid,playerBinding:player(),stats,sources});
     guard(valid);
     const value=evaluate(facts,groups,decisions,stats);
     return {value,stats:{...stats,unknown:Number(value===null),empty:value===null}};
    });
   });
  }
  function restoreDraft(revision,version){
   return run(async valid=>{
    const origin=versioned(version,valid);
    const program=editionProgram(origin.history,origin.latest,revision);
    return onSelection(origin,valid,()=>({value:clone(checkProgram(program)),stats:{
     editions:origin.history.entries.length,restoredDrafts:1}}));
   });
  }
  function save(input,version){
   return track(run(async valid=>{
    assertIdle();
    const origin=versioned(version,valid),config=checkProgram(input);
    await render(config,origin,valid,false);
    const proof={token:origin.token,storyToken:origin.storyToken,messages:messages?.(),current:()=>valid()&&origin.evidence===evidence()};
    assertIdle();guard(proof.current);
    await preferences.commit({contextKey:GLOBAL_PREFERENCE_CONTEXT,expectedRevision:origin.revision,
     changes:[routeChange(owner,id,config)],operationId:'macro:'+crypto.randomUUID()},proof);
    guard(valid);
    return read(valid);
   }));
  }
  function execute(name,version,intentRef){
   return track(run(async valid=>{
    assertIdle();
    const origin=versioned(version,valid);
    const command=origin.config.commands.find(c=>c.name===name);
    if(!command)fail('COMMAND_DEFINITION','只能执行已保存的指令。');
    const stats={commands:1,valueCommands:Number(!!command.valueMacro)};
    const result=await select(async snapshot=>{
     if(snapshot.state.runtime?.scope?.owner_ref!==owner)stale();
     let inputs;
     if(command.valueMacro){
      const request={ids:new Set(),names:new Set([command.valueMacro]),boundaries:new Map()};
      ({values:inputs}=await readRecordSelection(origin.config,request,
       {snapshot,queries,projectConditions,playerBinding:player(),current:valid,stats}));
      versioned(version,valid);
      assertIdle();
     }
     return runRecordCommand({command,snapshot,intentRef,current:valid,inputs,
      openWork:config=>openCommand(config,{...origin,unchanged:()=>origin.evidence===evidence()})});
    });
    if(!result)stale();
    return {value:result,stats:{...stats,valueApplications:result.replayed?0:stats.valueCommands,
     changed:result.changed,replayed:Number(result.replayed)}};
   }));
  }
  return Object.freeze({current,read:()=>run(read),save,restoreDraft,execute,preview,testCondition,testValue,
   commandOptions:(table,recordId)=>current()?selected?.writes.get(key(table,recordId))??[]:[],
   dispose(){selected=null;if(epoch===generation){epoch++;if(report.stage==='collecting')update('unavailable');}}});
 }
 async function deliver(definitions,snapshot,playerBinding,current,decision,frameCache){
  const {config,formats}=definitions;
  return monitor(current,async valid=>{
   if(snapshot.state.runtime?.scope?.owner_ref!==account())stale();
   const compiled=definitions.compiled??compileRecordRoutes(config,formats);
   const {text,...counts}=await renderRecordRoutes(compiled,{snapshot,queries,projectConditions,current:valid,playerBinding,rolls:decision?.rolls,frameCache});
   const stats={...counts,calendarFields:config.calendarFields?.length??0,macros:config.macros.length,commands:config.commands.length,...decision?.stats,empty:!text&&!decision?.stats.fired&&!decision?.stats.pulses&&!decision?.stats.pauses&&!decision?.stats.resumes};
   // Pre-settlement conditions and post-settlement prose use distinct snapshots.
   for(const key of ['macroComparisons','comparisonUnknown','effectiveReads','effectiveSteps','effectiveUnknown','calendarReads','calendarUnknown','membershipChecks','membershipUnknown','ruleChecks','ruleEvaluations','ruleHits','conditionGroups'])stats[key]=(counts[key]??0)+(decision?.stats?.[key]??0);
   for(const key of ['ruleDepth','ruleNodes'])stats[key]=Math.max(counts[key]??0,decision?.stats?.[key]??0);
   return {value:text,stats};
  });
 }
 return {open,invalidate,listRules:()=>query('listRules'),evaluateRules:ids=>query('rules',ids??null),
  listValues:()=>query('listValues'),readValues:names=>query('values',names??null),
  readBoundaries:items=>query('boundaries',items??null),
  decide:monitor,deliver,wait,pending:()=>pending.size,report:()=>({...report})};
}

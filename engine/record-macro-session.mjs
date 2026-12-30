import {fail,clone} from './common.mjs';
import {compileTriggerCondition,triggerLeaves,triggerSources} from './record-triggers.mjs';
import {typeOptions} from './object-registry.mjs';
import {readerAccess} from './archive-reader.mjs';
import {createRecordSource} from './record-source.mjs';
import {commandOptions,validateOperand,runRecordCommand} from './record-commands.mjs';
import {checkProgram,compileRecordRoutes,readDefinitions,readTriggerInputs,renderRecordRoutes,routeChange} from './record-macros.mjs';
import {GLOBAL_PREFERENCE_CONTEXT} from './global-preferences.mjs';

const key=(table,id)=>JSON.stringify([table,id]);
const stale=()=>fail('MACRO_STALE','当前故事或配置已变化，请重新读取。');
const fixedCode=code=>/STALE|CONFLICT|CHANGED|DETACHED/.test(code)?'MACRO_STALE':
 /ACCESS|DENIED/.test(code)?'MACRO_ACCESS':/COMMAND|WORK/.test(code)?'MACRO_COMMAND':
 /TYPE_/.test(code)?'MACRO_DEFINITION':/TRIGGER/.test(code)?'MACRO_TRIGGER':/DEFINITION|FORMAT|REFERENCE|COMPOSITION|MACRO_NAME/.test(code)?'MACRO_DEFINITION':'MACRO_FAILED';

function choices(snapshot){
 const access=readerAccess(snapshot),writes=new Map(),tables=createRecordSource(snapshot,{access}).options();
 for(const table of tables)for(const row of table.records){
  const options=commandOptions(snapshot,table.id,row.id,{access});
  if(options.length)writes.set(key(table.id,row.id),options);
 }
 return {tables,writes,objectTypes:typeOptions(snapshot.state)};
}

// Only one private editor may hold a selection. Neither the Matrix snapshot
// nor an authority callback is returned to the page.
export function createRecordMacroService({account,story,visit,evidence,settled,select,preferences,heads,
 queries,player,openCommand,assertIdle,projectConditions=()=>[],timeout=30000}){
 let epoch=0,sequence=0,report={stage:'unavailable'};
 const pending=new Set();
 const update=(stage,values={})=>{report={stage,...values};};
 function invalidate(){epoch++;sequence++;pending.clear();update('unavailable');}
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
   let token=null;
   const [catalog,global]=await Promise.all([
    select((snapshot,mark)=>{
     if(snapshot.state.runtime?.scope?.owner_ref!==owner||!mark?.token)stale();
     return {...choices(snapshot),conditions:projectConditions(snapshot),storyToken:mark.token};
    }),
    preferences.read({onProjectionHead:h=>{token=h?.token??null;}})
   ]);
   const end=await heads(id);
   guard(valid);
   if(!catalog||stamp!==evidence()||end.token!==catalog.storyToken||end.global!==token)stale();
   const {config,formats}=readDefinitions(global,owner,id),version=crypto.randomUUID();
   const tables=catalog.tables.map(t=>({...t,formats:[...formats].filter(([k,f])=>k===key(t.id,f.name)).map(([,f])=>f)}));
   selected={version,config:checkProgram(config),formats,conditions:catalog.conditions,writes:catalog.writes,evidence:stamp,
    token,storyToken:catalog.storyToken,revision:global.revision};
   return {value:{version,config:clone(config),tables:clone(tables),conditions:clone(catalog.conditions),objectTypes:catalog.objectTypes},
    stats:{empty:!config.macros.length&&!config.commands.length,macros:config.macros.length,
     templates:config.templates.length,commands:config.commands.length}};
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
   for(const ref of triggerSources(input.triggers).refs)if(!available.has(ref))
    fail('TRIGGER_REFERENCE','请重新选择本故事的可读条件组。');
   for(const c of input.commands)validateOperand(c,origin.writes.get(key(c.table,c.recordId))?.find(x=>x.key===c.field));
   return onSelection(origin,valid,snapshot=>
    renderRecordRoutes(compiled,{snapshot,queries,current:valid,playerBinding:player()}));
  }
  function preview(input){
   return run(async valid=>{
    const origin=versioned(selected?.version,valid);
    const {text,...counts}=await render(checkProgram(input),origin,valid,true);
    return {value:text,stats:{...counts,empty:!text}};
   });
  }
  function testCondition(row,inputMacros){
   return run(async valid=>{
    const origin=versioned(selected?.version,valid);
    const {macros}=checkProgram({macros:inputMacros,commands:[],templates:[]});
    const {trigger,evaluate}=compileTriggerCondition(row?.when,macros);
    const triggers=[trigger],refs=[...triggerSources(triggers).refs];
    return onSelection(origin,valid,async snapshot=>{
     const stats={combinations:1,clauses:triggerLeaves(trigger).length,conditionGroups:refs.length};
     const facts=await readTriggerInputs({macros,triggers},{snapshot,queries,current:valid,playerBinding:player(),stats});
     guard(valid);
     const groups=refs.length?projectConditions(snapshot,refs):new Map();
     const value=evaluate(facts,groups);
     return {value,stats:{...stats,unknown:Number(value===null),empty:value===null}};
    });
   });
  }
  function save(input,version){
   return track(run(async valid=>{
    assertIdle();
    const origin=versioned(version,valid),config=checkProgram(input);
    await render(config,origin,valid,false);
    const proof={token:origin.token,storyToken:origin.storyToken,current:()=>valid()&&origin.evidence===evidence()};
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
    const result=await select(snapshot=>{
     if(snapshot.state.runtime?.scope?.owner_ref!==owner)stale();
     return runRecordCommand({command,snapshot,intentRef,current:valid,
      openWork:config=>openCommand(config,{...origin,unchanged:()=>origin.evidence===evidence()})});
    });
    if(!result)stale();
    return {value:result,stats:{commands:1,changed:result.changed,replayed:Number(result.replayed)}};
   }));
  }
  return Object.freeze({current,read:()=>run(read),save,execute,preview,testCondition,
   commandOptions:(table,recordId)=>current()?selected?.writes.get(key(table,recordId))??[]:[],
   dispose(){selected=null;if(epoch===generation){epoch++;if(report.stage==='collecting')update('unavailable');}}});
 }
 async function deliver(definitions,snapshot,playerBinding,current,decision){
  const {config,formats}=definitions;
  return monitor(current,async valid=>{
   if(snapshot.state.runtime?.scope?.owner_ref!==account())stale();
   const compiled=compileRecordRoutes(config,formats);
   const {text,...counts}=await renderRecordRoutes(compiled,{snapshot,queries,current:valid,playerBinding,rolls:decision?.rolls});
   const stats={...counts,macros:config.macros.length,commands:config.commands.length,...decision?.stats,empty:!text&&!decision?.stats.fired};
   // Pre-settlement conditions and post-settlement prose use distinct snapshots.
   for(const key of ['membershipChecks','membershipUnknown'])stats[key]=(counts[key]??0)+(decision?.stats?.[key]??0);
   return {value:text,stats};
  });
 }
 return {open,invalidate,decide:monitor,deliver,wait,pending:()=>pending.size,report:()=>({...report})};
}

import {addEdition,prefixEditions} from './record-versions.mjs';
import {ROUTES,routeSchema,checkRouteChange,routeChange,routeHistoryFor} from './record-macros.mjs';
import {FORMAT_TABLE,formatSchema,checkFormatChange} from './record-formats.mjs';
import {HEART_DEFAULT,heartSchema,checkHeartDefault} from './heart-store.mjs';
import {Runtime} from './runtime.mjs';
import {initializeState} from './materials.mjs';
import {clone,fail,digest} from './common.mjs';

export const GLOBAL_PREFERENCE_CONTEXT='tisya-matrix-global-preferences';
const STORAGE_ID='tisya-matrix-global-preferences';

// Stage a verified fork. The caller commits both heads in the same IDB
// transaction. There is no independent global write or intermediate route.
export function stageRouteFork(global,owner,targetStory,{program,history}){
 const change=routeChange(owner,targetStory,program),id=change.recordId;
 if(!global?.state?.schema?.[ROUTES]||global.state.tables?.[ROUTES]?.[id]||global.routeHistory?.[id])
  fail('SAVE_CONFLICT','分支已有独立配置，无法覆盖。');
 checkRouteChange(change,owner,targetStory);
 const engine=new Runtime(clone(global.state));
 const op='route.fork:'+id;
 const receipt=engine.transaction(op,{operationId:op,source:{kind:'global-preference-editor'},changes:[change]},()=>{
  engine.newRecord(ROUTES,{},id);
  for(const [field,value] of Object.entries(change.values))engine.set([ROUTES,id,field,[]],value,'known');
  return {changed:1,source:{kind:'global-preference-editor'}};
 });
 if(receipt.status!=='COMMITTED')fail('MACRO_HISTORY','无法保存分支配置。');
 return {...global,state:engine.data,local_revision:global.local_revision+1,
  routeHistory:{...global.routeHistory,[id]:clone(history)}};
}

export function createGlobalPreferenceStore({storage,loadCatalog,formatOwner=()=>null,routeStory=()=>null,routeMessages}){
 function project(bundle,onRouteHistory){
  const state=clone(bundle?.state??{tables:{}}),owner=formatOwner();
  if(state.tables[FORMAT_TABLE])for(const [id,row] of Object.entries(state.tables[FORMAT_TABLE]))
   if(!owner||row.values?.owner!==owner)delete state.tables[FORMAT_TABLE][id];
  const story=routeStory();
  for(const [id,row]of Object.entries(state.tables[ROUTES]??{})){
   if(!owner||!story||row.values?.owner!==owner||row.values?.story!==story){
    delete state.tables[ROUTES][id];
    continue;
   }
   // A rewind selects a definition, without rewriting the durable head.
   // Superseded entries remain available only through the scoped editor.
   const history=routeHistoryFor(bundle,owner,story);
   if(history&&routeMessages){
    const current=row.values.program;
    const view=prefixEditions(history,current,routeMessages(),{viewOnly:true});
    onRouteHistory?.(history,current,view?.revision);
    if(!view)delete state.tables[ROUTES][id];
    else if(view.program!==current)row.values.program=clone(view.program);
   }
  }
  return {state,revision:bundle?.local_revision??0,contextKey:GLOBAL_PREFERENCE_CONTEXT};
 }
 async function read({onProjectionHead,onRouteHistory}={}){
  const bundle=await storage.get(STORAGE_ID,{onProjectionHead});
  return project(bundle,onRouteHistory);
 }
 async function commit({operationId,expectedRevision,contextKey,changes=[]}={},route=null){
  if(contextKey!==GLOBAL_PREFERENCE_CONTEXT)fail('CHAT_CHANGED','全局偏好工作区归属已变化');
  if(typeof operationId!=='string'||!operationId.trim())fail('OPERATION_ID','全局偏好提交需要稳定操作ID');
  if(!Array.isArray(changes))fail('DATABASE_BATCH','全局偏好批次必须为列表');
  let expectedHead;
  const bundle=await storage.get(STORAGE_ID,{onProjectionHead:head=>{expectedHead=head;}}),revision=bundle?.local_revision??0;
  const routes=changes.some(c=>(c.tableId??c.table)===ROUTES);
  if(routes&&(!route||!route.current()||changes.length!==1||route.token!==(expectedHead?.token??null)))
   fail('SAVE_CONFLICT','宏配置或存档已更新，请重新读取');
  const hash=digest({operationId,contextKey,changes}),prior=bundle?.database_operations?.[operationId];
  if(prior){if(prior.hash!==hash)fail('OPERATION_CONFLICT','同一操作ID不能替换内容');return read();}
  if(expectedRevision!==revision)fail('SAVE_CONFLICT','全局偏好已被另一页面更新，请刷新后重试');
  const state=bundle?.state??initializeState(await loadCatalog(),{session_ref:'global',branch_ref:'main'}),registered=await loadCatalog(),e=new Runtime(state);
  for(const table of registered.tables??[]){if(!['T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS'].includes(table.id))continue;if(!e.data.schema[table.id]){e.data.schema[table.id]=clone(table);e.data.tables[table.id]={};}else for(const field of table.fields??[]){const old=e.data.schema[table.id].fields.find(row=>row.key===field.key);if(!old)e.declareField(table.id,field);else if(old.type!==field.type)fail('SCHEMA_TYPE_CHANGE','已有字段类型不可隐式迁移',{table:table.id,field:field.key});}}
  if(changes.some(c=>(c.tableId??c.table)===HEART_DEFAULT)&&!e.data.schema[HEART_DEFAULT]){
   e.data.schema[HEART_DEFAULT]=heartSchema(HEART_DEFAULT);e.data.tables[HEART_DEFAULT]={};
  }
  const formats=changes.some(c=>(c.tableId??c.table)===FORMAT_TABLE);
  const account=formats||routes?formatOwner():null,story=routes?routeStory():null;
  if(routes&&!e.data.schema[ROUTES]){
   e.data.schema[ROUTES]=routeSchema();e.data.tables[ROUTES]={};
  }
  if(formats&&!e.data.schema[FORMAT_TABLE]){
   e.data.schema[FORMAT_TABLE]=formatSchema();e.data.tables[FORMAT_TABLE]={};
  }
  let history;
 if(routes&&route.messages){
  const {recordId:id,values}=changes[0];
  history=addEdition(bundle?.routeHistory?.[id],e.rows(ROUTES)[id]?.values.program,
   values.program,revision+1,route.messages);
 }
 const transaction=e.transaction(operationId,{operationId,contextKey,changes,source:{kind:'global-preference-editor'}},()=>{
   for(const change of changes){
    const tid=change.tableId??change.table,rid=change.recordId??change.id;
    if(tid===ROUTES)checkRouteChange(change,account,story,e.rows(tid)[rid]);
    else if(tid===FORMAT_TABLE)checkFormatChange(change,account,e.rows(tid)[rid]);
    else if(tid===HEART_DEFAULT)checkHeartDefault(change);
    else if(!['T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS'].includes(tid)||typeof rid!=='string'||!rid)fail('DATABASE_TARGET','全局工作区只接受偏好与扩展包登记记录');
    if(change.remove){e.removeRecord(tid,rid);continue;}
    if(!e.rows(tid)[rid])e.newRecord(tid,{},rid);
    for(const [field,value]of Object.entries(change.values??{}))e.set([tid,rid,field,[]],value,change.states?.[field]??'known');
   }
   return {changed:changes.length,source:{kind:'global-preference-editor'}};
  });
  if(transaction.status==='FAILED')fail(transaction.error.code,transaction.error.message,transaction.error.details);
  const next={...bundle,state:e.data,local_revision:revision+1,database_operations:{...(bundle?.database_operations??{}),[operationId]:{hash,contextKey}}};
  if(history)next.routeHistory={...bundle?.routeHistory,[changes[0].recordId]:history};
 function guard(){
   if((formats||routes)&&formatOwner()!==account||routes&&(!route.current()||story!==routeStory()))
    fail('SAVE_CONFLICT','档案所属账号或故事已变更');
  }
  guard();
  if(!await storage.commit(STORAGE_ID,revision,next,{before:bundle,absent:!bundle,expectedHead,guard,
   dependency:routes?{owner:story,token:route.storyToken}:undefined}))fail('SAVE_CONFLICT','全局偏好已被另一页面更新，请刷新后重试');
  return {...project(next),receipt:clone(transaction)};
 }
 return {read,commit};
}

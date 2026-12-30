import {HEART_DEFAULT,heartSchema,checkHeartDefault} from './heart-store.mjs';
import {Runtime} from './runtime.mjs';
import {initializeState} from './materials.mjs';
import {clone,fail,digest} from './common.mjs';

export const GLOBAL_PREFERENCE_CONTEXT='tisya-matrix-global-preferences';
const STORAGE_ID='tisya-matrix-global-preferences';

// Cross-story defaults are Matrix records in the same storage and Runtime
// transaction service. This is a scope workspace, not a settings sidecar.
export function createGlobalPreferenceStore({storage,loadCatalog}){
 async function read({onProjectionHead}={}){
  const bundle=await storage.get(STORAGE_ID,{onProjectionHead});
  return {state:clone(bundle?.state??{tables:{}}),revision:bundle?.local_revision??0,contextKey:GLOBAL_PREFERENCE_CONTEXT};
 }
 async function commit({operationId,expectedRevision,contextKey,changes=[]}={}){
  if(contextKey!==GLOBAL_PREFERENCE_CONTEXT)fail('CHAT_CHANGED','全局偏好工作区归属已变化');
  if(typeof operationId!=='string'||!operationId.trim())fail('OPERATION_ID','全局偏好提交需要稳定操作ID');
  if(!Array.isArray(changes))fail('DATABASE_BATCH','全局偏好批次必须为列表');
  let expectedHead;
  const bundle=await storage.get(STORAGE_ID,{onProjectionHead:head=>{expectedHead=head;}}),revision=bundle?.local_revision??0;
  const hash=digest({operationId,contextKey,changes}),prior=bundle?.database_operations?.[operationId];
  if(prior){if(prior.hash!==hash)fail('OPERATION_CONFLICT','同一操作ID不能替换内容');return read();}
  if(expectedRevision!==revision)fail('SAVE_CONFLICT','全局偏好已被另一页面更新，请刷新后重试');
  const state=bundle?.state??initializeState(await loadCatalog(),{session_ref:'global',branch_ref:'main'}),registered=await loadCatalog(),e=new Runtime(state);
  for(const table of registered.tables??[]){if(!['T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS'].includes(table.id))continue;if(!e.data.schema[table.id]){e.data.schema[table.id]=clone(table);e.data.tables[table.id]={};}else for(const field of table.fields??[]){const old=e.data.schema[table.id].fields.find(row=>row.key===field.key);if(!old)e.declareField(table.id,field);else if(old.type!==field.type)fail('SCHEMA_TYPE_CHANGE','已有字段类型不可隐式迁移',{table:table.id,field:field.key});}}
  if(changes.some(c=>(c.tableId??c.table)===HEART_DEFAULT)&&!e.data.schema[HEART_DEFAULT]){
   e.data.schema[HEART_DEFAULT]=heartSchema(HEART_DEFAULT);e.data.tables[HEART_DEFAULT]={};
  }
  const transaction=e.transaction(operationId,{operationId,contextKey,changes,source:{kind:'global-preference-editor'}},()=>{
   for(const change of changes){
    const tid=change.tableId??change.table,rid=change.recordId??change.id;
    if(tid===HEART_DEFAULT)checkHeartDefault(change);
    else if(!['T_PREF_SCOPES','T_PREF_SELECTION_OPTIONS'].includes(tid)||typeof rid!=='string'||!rid)fail('DATABASE_TARGET','全局工作区只接受偏好与扩展包登记记录');
    if(change.remove){e.removeRecord(tid,rid);continue;}
    if(!e.rows(tid)[rid])e.newRecord(tid,{},rid);
    for(const [field,value]of Object.entries(change.values??{}))e.set([tid,rid,field,[]],value,change.states?.[field]??'known');
   }
   return {changed:changes.length,source:{kind:'global-preference-editor'}};
  });
  if(transaction.status==='FAILED')fail(transaction.error.code,transaction.error.message,transaction.error.details);
  const next={...bundle,state:e.data,local_revision:revision+1,database_operations:{...(bundle?.database_operations??{}),[operationId]:{hash,contextKey}}};
  if(!await storage.commit(STORAGE_ID,revision,next,{before:bundle,absent:!bundle,expectedHead}))fail('SAVE_CONFLICT','全局偏好已被另一页面更新，请刷新后重试');
  return {state:clone(next.state),revision:next.local_revision,contextKey,receipt:clone(transaction)};
 }
 return {read,commit};
}

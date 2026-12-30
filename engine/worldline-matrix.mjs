import {fail} from './common.mjs';
import {characterDossierId} from './character-identity.mjs';
import {matrixFieldVisible} from './prompt-boundary.mjs';
import {readWorldlineConfig,WORLDLINE_TABLE,WORLDLINE_RECORD} from './worldline-config.mjs';
import {worldlineFormTableId} from './worldline-schema.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const rows=(state,id)=>state?.tables?.[id]??{};
// Proof stays outside the field object and outside the renderer. Copied,
// synthetic and third-party results have no proof and must refresh normally.
const panelReads=new WeakMap();
export async function worldlinePanelRead(target,reader){
 const request={};
 panelReads.set(target,request);
 try{
  const values=await reader(target);
  return {values,guard:request.values===values?request.guard:null};
 }finally{panelReads.delete(target);}
}
const bindingKey=binding=>binding?.database?binding.entityId:binding?false:null;
function panelGuard({fields,entity,dossierId,origins,table,record,implicit,binding,liveBinding}){
 const requested=new Set(fields);
 if(requested.has('true_name'))requested.add('true_name_lock');
 function touches(row,whole){
  if(!row||typeof row.tableId!=='string'||!row.tableId||typeof row.recordId!=='string'||!row.recordId)return true;
  const {tableId,recordId,field}=row;
  whole=whole||!field;
  if(tableId===WORLDLINE_TABLE)return recordId===WORLDLINE_RECORD;
  if(tableId==='T_PREF_SCOPES'||tableId==='M_ACCESS_RULES')return true;
  if(entity){
   if(tableId==='T_SYS_ENTITIES')return recordId===entity&&(whole||field==='origin_record_ref');
   // A new origin or an added alternative can change even an empty selection.
   if(tableId==='M_FIELD_REFERENCES')return !origins||origins.has(recordId);
   if(tableId==='T_CHAR_DOSSIER')return recordId===(dossierId||entity)&&(whole||requested.has(field));
  }
  if(tableId!==table)return false;
  // Auto-selection depends on membership, including not-yet-selected rows.
  if(implicit&&(whole||field==='owner_ref'))return true;
  return recordId===record&&(whole||requested.has(field));
 }
 return delta=>{
  if(delta?.complete!==true||!Array.isArray(delta.fields)||!Array.isArray(delta.records))return true;
  if(liveBinding&&bindingKey(liveBinding())!==binding)return true;
  return delta.records.some(row=>touches(row,true))||delta.fields.some(row=>touches(row,false));
 };
}
function visibleValues(state,tableId,recordId,fields){
 const row=rows(state,tableId)[recordId];if(!row)return {};const schema=state.schema?.[tableId];if(!schema)return {};const out={},context={...(state.runtime?.scope??{}),audience:'tisya-world-panel',world_panel:true};
 for(const key of fields){const spec=schema.fields.find(field=>field.key===key);if(!spec||spec.read_only&&key!=='name')continue;const stateName=row.states?.[key]??(Object.hasOwn(row.values??{},key)?'known':'unset');if(!['known','derived'].includes(stateName)||!Object.hasOwn(row.values??{},key))continue;if(!matrixFieldVisible(spec,row,context,tableId,state,recordId))continue;out[key]=structuredClone(row.values[key]);}
 return out;
}
export function resolveWorldlineRole(state,role,workspace,config=readWorldlineConfig({state}),packageId){
 if(!role)return '';const definition=workspace.roleDefinition(role,packageId),override=(definition?config.role_bindings?.[definition.id]:undefined)??config.role_bindings?.[role];let entity=override||'';
 if(!entity&&definition?.binding==='user')entity=config.user_ref;
 if(!entity&&definition?.binding==='interaction')entity=config.interaction_target_ref;
 if(!entity&&definition?.binding==='entity')entity=definition.entity_ref;
 if(!entity&&rows(state,'T_SYS_ENTITIES')[role])entity=role;
 check(entity&&rows(state,'T_SYS_ENTITIES')[entity],'WORLDLINE_ROLE_UNBOUND','世界包角色尚未绑定已有主控或人物档案');return entity;
}
export function createWorldlineMatrixReader({workspace,read,getStoryBinding=()=>null}){
 check(workspace&&typeof read==='function','WORLDLINE_MATRIX_READER','世界面板缺少 Matrix 读取器');
 function identityFor(state,role,config,packageId){
  const definition=workspace.roleDefinition(role,packageId),override=(definition?config.role_bindings?.[definition.id]:undefined)??config.role_bindings?.[role],binding=definition?.binding==='user'&&!override?getStoryBinding?.():null;
  if(binding?.database){check(rows(state,'T_SYS_ENTITIES')[binding.entityId],'WORLDLINE_ROLE_UNBOUND','身份页主控实体已不存在');return {entity:binding.entityId,binding,prose:false,watch:true};}
  if(binding)return {entity:'',binding,prose:true};
  return {entity:role?resolveWorldlineRole(state,role,workspace,config,packageId):'',binding:null,prose:false,watch:definition?.binding==='user'&&!override};
 }
 async function readFields(target,snapshot=null){
  const bundle=snapshot??await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');const state=bundle.state,config=readWorldlineConfig(bundle),fields=[...new Set(target.fields??[])],identity=target.role?identityFor(state,target.role,config,target.package_id):{entity:'',prose:false},entity=identity.entity;let values={};
  if(identity.prose){const name=String(identity.binding?.name??identity.binding?.userName??'');if(fields.includes('name')&&name)values.name=name;}
  const dossierId=entity?characterDossierId(state,entity):null;
  if(dossierId)values={...values,...visibleValues(state,'T_CHAR_DOSSIER',dossierId,fields)};
  let table,record;
  if(target.form&&(!identity.prose||target.record)){const definition=workspace.formDefinition(target.package_id,target.form),tableId=worldlineFormTableId(definition.package_id,definition.local_id),records=target.record?null:Object.entries(rows(state,tableId));let recordId=target.record??'';
   if(!recordId&&entity){const matches=records.filter(([,row])=>row.values?.owner_ref===entity);check(matches.length<=1,'WORLDLINE_FORM_AMBIGUOUS','角色对应多条世界扩展记录');recordId=matches[0]?.[0]??'';}
   if(!recordId&&!entity&&!identity.prose){check(records.length<=1,'WORLDLINE_FORM_AMBIGUOUS','世界扩展面板需要明确记录');recordId=records[0]?.[0]??'';}
   table=tableId;record=recordId;
   values={...values,...visibleValues(state,tableId,recordId,fields)};
  }
  // A character's knowledge can depend on additional scope and access rows.
  // Only a plain reader projection has the complete dependency set below.
  const request=panelReads.get(target);
  if(request&&!identity.prose&&!state.runtime?.scope?.subject_ref&&typeof entity==='string'&&(!table||typeof record==='string')){
   const selected=rows(state,'T_SYS_ENTITIES')[entity]?.values?.origin_record_ref;
   const ids=typeof selected==='string'?[selected]:Array.isArray(selected)?selected:[];
   request.values=values;
   request.guard=panelGuard({fields,entity,dossierId,origins:ids.length?new Set(ids):null,table,record,implicit:!target.record,
    binding:bindingKey(identity.binding),liveBinding:identity.watch?getStoryBinding:null});
  }
  return values;
 }
 async function describeRole(role,snapshot=null){
  const bundle=snapshot??await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');const state=bundle.state,definition=workspace.roleDefinition(role),specs=new Map([['name',{key:'name',label:'名称',type:'TEXT'}]]);for(const spec of state.schema?.T_CHAR_DOSSIER?.fields??[])specs.set(spec.key,spec);
  let form=null;if(definition?.form){form=workspace.formDefinition(definition.package_id,definition.form);const tableId=worldlineFormTableId(form.package_id,form.local_id);for(const spec of state.schema?.[tableId]?.fields??[])specs.set(spec.key,spec);}
  const values=await readFields({role,...(form?{form:form.local_id,package_id:form.package_id}:{}),fields:[...specs.keys()]},bundle);return Object.entries(values).map(([key,value])=>({key,label:specs.get(key)?.label??key,type:specs.get(key)?.type??'TEXT',value}));
 }
 return {readFields,describeRole,resolveRole:async role=>{const bundle=await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');return identityFor(bundle.state,role,readWorldlineConfig(bundle)).entity;}};
}

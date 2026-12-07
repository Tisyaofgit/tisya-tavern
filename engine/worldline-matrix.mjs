import {fail} from './common.mjs';
import {characterDossierId} from './character-identity.mjs';
import {matrixFieldVisible} from './prompt-boundary.mjs';
import {readWorldlineConfig} from './worldline-config.mjs';
import {worldlineFormTableId} from './worldline-schema.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const rows=(state,id)=>state?.tables?.[id]??{};
function visibleValues(state,tableId,recordId,fields){
 const row=rows(state,tableId)[recordId];if(!row)return {};const schema=state.schema?.[tableId];if(!schema)return {};const out={},context={...(state.runtime?.scope??{}),audience:'world-panel',world_panel:true};
 for(const key of fields){const spec=schema.fields.find(field=>field.key===key);if(!spec||spec.read_only&&key!=='name')continue;const stateName=row.states?.[key]??(Object.hasOwn(row.values??{},key)?'known':'unset');if(!['known','derived'].includes(stateName)||!Object.hasOwn(row.values??{},key))continue;if(!matrixFieldVisible(spec,row,context,tableId,state,recordId))continue;out[key]=structuredClone(row.values[key]);}
 return out;
}
export function resolveWorldlineRole(state,role,workspace,config=readWorldlineConfig({state})){
 if(!role)return '';const definition=workspace.roleDefinition(role),override=config.role_bindings?.[role]??(definition?config.role_bindings?.[definition.id]:'');let entity=override||'';
 if(!entity&&definition?.binding==='user')entity=config.user_ref;
 if(!entity&&definition?.binding==='interaction')entity=config.interaction_target_ref;
 if(!entity&&definition?.binding==='entity')entity=definition.entity_ref;
 if(!entity&&rows(state,'T_SYS_ENTITIES')[role])entity=role;
 check(entity&&rows(state,'T_SYS_ENTITIES')[entity],'WORLDLINE_ROLE_UNBOUND','世界包角色尚未绑定已有主控或人物档案');return entity;
}
export function createWorldlineMatrixReader({workspace,read}){
 check(workspace&&typeof read==='function','WORLDLINE_MATRIX_READER','世界面板缺少 Matrix 读取器');
 async function readFields(target){
  const bundle=await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');const state=bundle.state,config=readWorldlineConfig(bundle),fields=[...new Set(target.fields??[])],entity=target.role?resolveWorldlineRole(state,target.role,workspace,config):'';let values={};
  if(entity){const dossierId=characterDossierId(state,entity);if(dossierId)values=visibleValues(state,'T_CHAR_DOSSIER',dossierId,fields);}
  if(target.form){const definition=workspace.formDefinition(target.package_id,target.form),tableId=worldlineFormTableId(definition.package_id,definition.local_id),records=Object.entries(rows(state,tableId));let recordId=target.record??'';
   if(!recordId&&entity){const matches=records.filter(([,row])=>row.values?.owner_ref===entity);check(matches.length<=1,'WORLDLINE_FORM_AMBIGUOUS','角色对应多条世界扩展记录');recordId=matches[0]?.[0]??'';}
   if(!recordId&&!entity){check(records.length<=1,'WORLDLINE_FORM_AMBIGUOUS','世界扩展面板需要明确记录');recordId=records[0]?.[0]??'';}
   values={...values,...visibleValues(state,tableId,recordId,fields)};
  }
  return values;
 }
 async function describeRole(role){
  const bundle=await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');const state=bundle.state,definition=workspace.roleDefinition(role),entity=resolveWorldlineRole(state,role,workspace,readWorldlineConfig(bundle)),dossierId=characterDossierId(state,entity),specs=new Map();for(const spec of state.schema?.T_CHAR_DOSSIER?.fields??[])specs.set(spec.key,spec);
  let form=null,tableId=null;if(definition?.form){form=workspace.formDefinition(definition.package_id,definition.form);tableId=worldlineFormTableId(form.package_id,form.local_id);for(const spec of state.schema?.[tableId]?.fields??[])specs.set(spec.key,spec);}
  const values=await readFields({role,...(form?{form:form.local_id,package_id:form.package_id}:{}),fields:[...specs.keys()]});return Object.entries(values).map(([key,value])=>({key,label:specs.get(key)?.label??key,type:specs.get(key)?.type??'TEXT',value}));
 }
 return {readFields,describeRole,resolveRole:async role=>{const bundle=await read();check(bundle?.state,'WORLDLINE_NOT_BOUND','请先接入当前聊天');return resolveWorldlineRole(bundle.state,role,workspace,readWorldlineConfig(bundle));}};
}

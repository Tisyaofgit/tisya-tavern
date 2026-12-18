import {matrixFieldVisible,matrixRecordVisible} from './prompt-boundary.mjs';
import {WORLDLINE_RECORD,WORLDLINE_TABLE} from './worldline-config.mjs';

export const SHARED_CHARACTER_PREFIX='shared-character:';
const dossierTable='T_CHAR_DOSSIER',entityTable='T_SYS_ENTITIES';
const portableTypes=new Set(['TEXT','LONG_TEXT','ENUM']);
const worldSpecific=new Set(['true_name','true_name_lock','legal_status','nationality','public_identity','social_identity_duty','livelihood','short_term_plans','relational_diff','narrative_role','narrative_perspective','irreplaceable_choice','legacy_f0366','legacy_f0367','summary','divine_residence']);

export function portableCharacterField(field){
 return portableTypes.has(field.type)&&!field.read_only&&!field.formula&&!field.alias_of&&!field.key.startsWith('current_')&&!worldSpecific.has(field.key);
}

const profileScope=bundle=>bundle.journal?.scope??bundle.state?.runtime?.scope??{};
const controlledTables=new Set([entityTable,'M_FIELD_REFERENCES','M_ACCESS_RULES','X_RECORD_META','T_STATIC_WORLDS',WORLDLINE_TABLE]);
export function changedSharedDossiers(before,after,commonPrefix){
 if(!before?.journal||!after.journal)return null;
 const first=profileScope(before),second=profileScope(after);
 if(['world_ref','session_ref','branch_ref'].some(key=>first[key]!==second[key]))return null;
 const previous=before.journal.entries??[],next=after.journal.entries??[];
 let common=commonPrefix??0;
 if(commonPrefix===undefined)while(common<Math.min(previous.length,next.length)&&previous[common].uid===next[common].uid&&previous[common].signature===next[common].signature)common++;
 const changed=new Set();
 for(const entry of [...previous.slice(common),...next.slice(common)]){
  for(const {path}of entry.pre_turn_snapshot?.inverse_patch??[]){
   if(!path.length||path.length===1&&['schema','tables'].includes(path[0]))return null;
   const [root,table,id,group,field]=path;
   if(root==='schema'&&table===dossierTable)return null;
   if(root!=='tables')continue;
   if(table===dossierTable){if(!id)return null;changed.add(id);continue;}
   if(!controlledTables.has(table))continue;
   if(table===WORLDLINE_TABLE&&field&&field!=='worldline_ref')continue;
   if(table===entityTable&&group==='values'&&field&&!['origin_record_ref','lock_level','scope_world_id','scope_session_id','scope_branch_id','deleted'].includes(field))continue;
   if(['M_FIELD_REFERENCES','M_ACCESS_RULES','X_RECORD_META'].includes(table)&&id){
    const relevant=values=>values&&[values.owner_table,values.owner_form,values.table_id,values.target_table].some(table=>table===dossierTable||table===entityTable);
    if(!relevant(before.state.tables[table]?.[id]?.values)&&!relevant(after.state.tables[table]?.[id]?.values))continue;
   }
   return null;
  }
 }
 return changed;
}

export function projectSharedCharacters(owner,bundle,selected=null){
 const state=bundle?.state,fields=state?.schema?.[dossierTable]?.fields?.filter(portableCharacterField);
 if(!fields?.length)return [];
 const scope={...profileScope(bundle),audience:'reader'};
 const world=Object.values(state.tables.T_STATIC_WORLDS??{}).find(row=>row.values?.name)?.values.name;
 const worldline=state.tables[WORLDLINE_TABLE]?.[WORLDLINE_RECORD]?.values?.worldline_ref;
 let chat=bundle.owner?.key??bundle.owner_chat_key??'';
 try{chat=JSON.parse(chat)?.[2]??'';}catch{chat='';}
 const label=[world||worldline,chat||('来源 '+owner.slice(0,8))].filter(Boolean).join(' · ');
 const meta=new Map(Object.values(state.tables.X_RECORD_META??{}).map(row=>[row.values.table_id+'#'+row.values.record_id,row.values]));
 const dossiers=state.tables[dossierTable]??{},entities=state.tables[entityTable]??{};
 const missing=selected&&[...selected.values()].some(entry=>!entry);
 const links=new Map();
 if(!selected||missing)for(const [originId,row]of Object.entries(state.tables.M_FIELD_REFERENCES??{})){
  const {owner_table,owner_row_uuid,owner_field,target_table,target_row_uuid}=row.values;
  const selectedOrigin=entities[owner_row_uuid]?.values.origin_record_ref;
  if(owner_table!==entityTable||owner_field!=='origin_record_ref'||target_table!==dossierTable||!entities[owner_row_uuid]||selectedOrigin&&selectedOrigin!==originId)continue;
  if(!matrixRecordVisible(state,'M_FIELD_REFERENCES',originId,scope,meta))continue;
  if(!links.has(target_row_uuid))links.set(target_row_uuid,[]);
  links.get(target_row_uuid).push(owner_row_uuid);
 }
 const entries=[];
 for(const id of selected?.keys()??Object.keys(dossiers)){
  const row=dossiers[id];
  if(!row||id.startsWith(SHARED_CHARACTER_PREFIX)||!matrixRecordVisible(state,dossierTable,id,scope,meta))continue;
  const indexed=selected?.get(id);
  const candidates=(indexed?[indexed.entityId]:links.get(id)??(entities[id]&&!entities[id].values.origin_record_ref?[id]:[]))
   .filter(entityId=>matrixRecordVisible(state,entityTable,entityId,scope,meta));
  if(candidates.length!==1)continue;
  const values={};
  for(const field of fields)if(typeof row.values[field.key]==='string'&&['known','derived'].includes(row.states?.[field.key]??'known')&&matrixFieldVisible(field,row,scope,dossierTable,state,id))values[field.key]=row.values[field.key];
  if(!values.name?.trim())continue;
  entries.push({dossierId:id,entityId:candidates[0],world:label,values});
 }
 return entries;
}

export function refreshSharedCharacters(owner,bundle,previous,changed){
 if(changed===null)return projectSharedCharacters(owner,bundle);
 const rows=new Map(previous.map(entry=>[entry.dossierId,entry]));
 const selected=new Map([...changed].map(id=>[id,rows.get(id)]));
 for(const id of changed)rows.delete(id);
 for(const entry of projectSharedCharacters(owner,bundle,selected))rows.set(entry.dossierId,entry);
 return [...rows.values()];
}

import {clone,fail} from '../engine/common.mjs';
import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible} from '../engine/prompt-boundary.mjs';
import {createMatrixAtlas,projectMatrixAtlasRecord} from './matrix-atlas.js';
import {ATLAS_INDEX_TABLES,ensureAtlasIndexSchema} from './atlas-index-catalog.mjs';
const INTERNAL=new Set(ATLAS_INDEX_TABLES),parse=(v,f={})=>{try{return JSON.parse(v||'')??f;}catch{return f;}};
const keyOf=(t,r)=>t+'#'+r,isInternal=(state,t)=>INTERNAL.has(t)||['X_RECORD_META','T_SYS_CHANGE_LOG','M_TYPED_VALUES','M_FIELD_HISTORY'].includes(t)||state.schema?.[t]?.program_owned===true||state.schema?.[t]?.record_kind==='runtime_internal',isInternalRecord=(state,t,row)=>isInternal(state,t)||isInternal(state,row?.values?.owner_table);
// Derive only from the final, explicitly registered source. A legacy entity
// with an unresolved link must not block a different record's transaction.
export function atlasEntityOrigins(state,finalRows,previous){
 const entity='T_SYS_ENTITIES',reference='M_FIELD_REFERENCES',dossier='T_CHAR_DOSSIER';
 const scope={...state.runtime?.scope,audience:'author'},names=[];
 const changed=(table,id)=>finalRows.has(JSON.stringify([table,id]));
 const requireOrigin=ok=>{if(!ok)fail('ATLAS_ORIGIN_INVALID','请核对人物原点、来源权限与目标档案');};
 let meta;
 function visible(table,id,field){
  const row=state.tables[table]?.[id],spec=state.schema[table]?.fields.find(f=>f.key===field);
  if(!row||!spec||!['known','derived'].includes(row.states?.[field]))return false;
  meta??=matrixRecordIndex(state);
  return matrixRecordVisible(state,table,id,scope,meta)&&matrixFieldVisible(spec,row,scope,table,state,id);
 }
 // Deleting an entity must also settle its existing reverse link. Do
 // not attempt to repair or validate unrelated legacy rows on this path.
 for(const {tableId,recordId}of finalRows.values()){
  if(tableId!==entity)continue;
  const old=previous?.tables?.[entity]?.[recordId]?.values,ref=old?.origin_record_ref;
  if(old?.kind!=='character'||typeof ref!=='string'||state.tables[entity]?.[recordId]?.values.origin_record_ref===ref)continue;
  const link=state.tables[reference]?.[ref]?.values;
  requireOrigin(!(link?.owner_table===entity&&link.owner_row_uuid===recordId&&link.owner_field==='origin_record_ref'));
 }
 const assigned=new Set(),rebound=new Set();
 for(const [recordId,row]of Object.entries(state.tables[entity]??{})){
  const ref=row.values.origin_record_ref;
  if(!ref||typeof ref!=='string')continue;
  const edge=state.tables[reference]?.[ref],link=edge?.values;
  const table=link?.target_table,id=link?.target_row_uuid;
  const character=row.values.kind==='character'||table===dossier;
  const prior=previous?.tables?.[entity]?.[recordId];
  const newBinding=changed(entity,recordId)&&(prior?.values.origin_record_ref!==ref||
   prior?.states.name==='derived'&&row.states.name!=='derived');
  const linkChanged=changed(reference,ref);
  if(character&&table===dossier&&id){
   if(linkChanged&&!changed(entity,recordId))rebound.add(id);
   if(assigned.has(id))requireOrigin(!rebound.has(id));
   assigned.add(id);
  }
  if(!newBinding&&!linkChanged&&!changed(table,id))continue;
  const source=state.tables[table]?.[id],field=link?.target_field||'name';
  if(character){
   requireOrigin(table===dossier&&field==='name'&&id&&source&&
    link.owner_table===entity&&link.owner_row_uuid===recordId&&link.owner_field==='origin_record_ref'&&
    (!link.reference_kind||link.reference_kind==='record')&&(!link.resolution_status||link.resolution_status==='resolved')&&
    visible(entity,recordId,'origin_record_ref')&&visible(reference,ref,'target_table')&&
    visible(reference,ref,'target_row_uuid')&&visible(table,id,field));
  }
  const name=source?.values[field];
  if(typeof name!=='string'||row.values.name===name&&row.states.name==='derived')continue;
  if(!character&&!visible(table,id,field))continue;
  names.push({recordId,name});
 }
 return {names,meta};
}

export function updateMatrixAtlasIndex(engine,{changes=[],operationId,revision,meta}){
 ensureAtlasIndexSchema(engine);
 const state=engine.data,scope={...state.runtime?.scope,audience:'author'},scopeKey=JSON.stringify(scope);
 const metaRow=state.tables.X_ATLAS_META.current,baseline=!metaRow||metaRow.values.scope_key!==scopeKey;
 const touched=baseline?Object.entries(state.tables).filter(([t])=>!isInternal(state,t))
  .flatMap(([t,rows])=>Object.entries(rows).filter(([,row])=>!isInternalRecord(state,t,row)).map(([r])=>({tableId:t,recordId:r}))):changes;
 const seen=new Set();
 for(const change of touched){
  const tableId=change.tableId??change.table,recordId=change.recordId??change.id,key=keyOf(tableId,recordId);
  if(isInternal(state,tableId)||seen.has(key))continue;
  seen.add(key);
  // Operation order belongs to the receipt. Each index entry reflects the
  // one final row, even when the first operation deleted its predecessor.
  const remove=!Object.hasOwn(state.tables[tableId]??{},recordId);
  meta??=matrixRecordIndex(state);
  const queueId=operationId+'|'+key;if(!state.tables.X_ATLAS_WRITE_QUEUE[queueId])engine.newRecord('X_ATLAS_WRITE_QUEUE',{},queueId);engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'source_table',[]],tableId);engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'source_record_id',[]],recordId);engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'operation_id',[]],operationId);engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'change_kind',[]],remove?'remove':'upsert');engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'status',[]],'preparing');
  const projected=remove?null:projectMatrixAtlasRecord({state,revision},scope,meta,tableId,recordId);if(!projected&&state.tables.X_ATLAS_INDEX[key])engine.removeRecord('X_ATLAS_INDEX',key);if(projected){if(!state.tables.X_ATLAS_INDEX[key])engine.newRecord('X_ATLAS_INDEX',{},key);const [,row]=projected;engine.set(['X_ATLAS_INDEX',key,'source_table',[]],tableId);engine.set(['X_ATLAS_INDEX',key,'source_record_id',[]],recordId);engine.set(['X_ATLAS_INDEX',key,'source_revision',[]],revision);engine.set(['X_ATLAS_INDEX',key,'payload',[]],JSON.stringify(row));engine.set(['X_ATLAS_INDEX',key,'status',[]],'archived');}
  engine.set(['X_ATLAS_WRITE_QUEUE',queueId,'status',[]],'archived');
 }
 if(!baseline&&!seen.size)return;
 if(!metaRow)engine.newRecord('X_ATLAS_META',{},'current');engine.set(['X_ATLAS_META','current','index_version',[]],Number(metaRow?.values?.index_version??0)+1);engine.set(['X_ATLAS_META','current','source_revision',[]],revision);engine.set(['X_ATLAS_META','current','scope_key',[]],scopeKey);engine.set(['X_ATLAS_META','current','operation_id',[]],operationId);engine.set(['X_ATLAS_META','current','status',[]],'archived');
}
export function indexedAtlas(snapshot){const records=Object.values(snapshot.state.tables.X_ATLAS_INDEX??{}).map(r=>{const row=parse(r.values.payload,null);return row?[row.id,clone(row)]:null;}).filter(Boolean);return createMatrixAtlas(snapshot,{scope:{...snapshot.state.runtime?.scope,audience:'author'},indexedRecords:records});}
export async function readPersistentMatrixAtlas(database){
 let snapshot=await database.read();if(!snapshot)fail('ENGINE_NOT_BOUND','请先接入当前会话表单');
 if(!snapshot.state.tables.X_ATLAS_META?.current){snapshot=await database.commit({operationId:'tisya-atlas-index-bootstrap-'+snapshot.revision,expectedRevision:snapshot.revision,contextKey:snapshot.contextKey,changes:[],source:{kind:'tisya-matrix-atlas-index',lifecycle:'bootstrap'}});}
 const atlas=indexedAtlas(snapshot),scope=snapshot.state.runtime?.scope??{};let stamp=null;return {data:{live:true,matrix:true,world:scope.world_ref??'当前世界',branch:scope.branch_ref??'当前线路',revision:snapshot.revision,matrixAtlas:atlas,layers:[['session','当前存档']],navigation:['atlas','timeline'],trace:[]},async verify(){const current=await database.read();stamp??=JSON.stringify(snapshot.state);if(!current||current.contextKey!==snapshot.contextKey||current.revision!==snapshot.revision||JSON.stringify(current.state)!==stamp)fail('ATLAS_STALE','当前会话或档案已变化，请刷新图鉴');}};
}

import {clone} from './common.mjs';
import {mediaTargets} from '../media-atlas.js';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {matrixRecordVisible} from './prompt-boundary.mjs';
import {offstageDiagnostics} from './offstage-life.mjs';

const refs=value=>Array.isArray(value)?value.flatMap(item=>refs(item)):typeof value==='string'&&value?[value]:[];
const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined;
const text=value=>value==null?'':typeof value==='string'?value:JSON.stringify(value);
function visibleRecord(state,table,id,scope){const row=state.tables?.[table]?.[id];return row&&matrixRecordVisible(state,table,id,scope)?row:null;}
function recordName(state,table,id,fallback=id){const row=visibleRecord(state,table,id,{...(state.runtime?.scope??{}),audience:'author'});return String(row?.values?.name??row?.values?.title??row?.values?.instance_name??fallback);}
function relationEntity(row,key){return String(known(row,key)??'');}
export function projectJourneyCharacters(bundle,{protagonist=null}={}){
 const state=bundle.state,atlas=createMatrixAtlas(bundle),targets=mediaTargets(bundle).filter(row=>row.table==='T_CHAR_DOSSIER'),characters=[];
 for(const target of targets){try{const detail=atlas.detail(target.table+'#'+target.origin_record_id);characters.push({entity:target.entity,dossierId:target.origin_record_id,name:detail.record.values['名称']??target.label,summary:detail.record.values['描述']??'',fields:clone(detail.record.keys),sections:clone(detail.sections),references:clone(detail.references),history:clone(detail.history),protagonist:protagonist?.database&&target.entity===protagonist.entityId});}catch{/* Hidden records remain unavailable. */}}
 return characters;
}
export function projectJourneyRelations(bundle){
 const state=bundle.state,characters=new Map(projectJourneyCharacters(bundle).map(row=>[row.entity,row.name])),out=[];
 for(const [id,row]of Object.entries(state.tables?.T_DYN_RELATIONS_PACTS??{})){const subject=relationEntity(row,'subject_ref'),target=relationEntity(row,'target_ref');if(!characters.has(subject)&&!characters.has(target))continue;const entity=characters.has(target)?target:subject,subjectName=characters.get(subject)??recordName(state,'T_SYS_ENTITIES',subject,subject),targetName=characters.get(target)??recordName(state,'T_SYS_ENTITIES',target,target),axes=Object.entries(state.tables?.T_DYN_RELATION_AXES??{}).filter(([,axis])=>axis.values.relation_ref===id).map(([axisId,axis])=>({id:axisId,family:String(axis.values.axis_family??axis.values.name??'关系'),value:axis.values.value,minimum:axis.values.minimum??0,maximum:axis.values.maximum??100}));
  out.push({id,entity,avatarName:characters.get(entity),subject,target,subjectName,targetName,name:subjectName+' → '+targetName,stage:String(row.values.relation_stage??row.values.attitude_tag??''),axes,explanation:String(row.values.relation_explanation??row.values.evidence??'')});
 }
 return out;
}
export function projectJourneyInventory(bundle,entityId){
 if(!entityId)return {items:[],currencies:[]};const state=bundle.state,items=[];
 for(const [id,row]of Object.entries(state.tables?.T_DYN_HOLDINGS_INVENTORY??{})){if(!refs(row.values.owner_ref).includes(entityId))continue;const itemRef=String(row.values.item_ref??'');items.push({id,name:String(row.values.instance_name??recordName(state,'T_STATIC_ITEMS_SKILLS',itemRef,itemRef)),quantity:row.values.quantity,unit:recordName(state,'M_UNITS',String(row.values.unit??''),''),storage:String(row.values.storage_tier??''),location:recordName(state,'T_STATIC_PLACES',String(row.values.location_ref??''),''),container:recordName(state,'T_SYS_ENTITIES',String(row.values.container_ref??''),''),condition:String(row.values.physical_condition??'')});}
 const currencies=Object.entries(state.tables?.T_DYN_CURRENCY_BALANCES??{}).filter(([,row])=>refs(row.values.owner_ref).includes(entityId)).map(([id,row])=>({id,name:recordName(state,'T_STATIC_ITEMS_SKILLS',String(row.values.currency_ref??''),String(row.values.currency_ref??'')),balance:row.values.balance,frozen_deposit:row.values.frozen_deposit,receivable:row.values.receivable,debt:row.values.debt}));
 return {items,currencies};
}
export function projectJourneyTimeline(bundle,{subject=null}={}){return createMatrixAtlas(bundle).timeline({subject});}
export function projectJourneyOffstage(bundle){
 const state=bundle.state,gauges=Object.entries(state.tables?.T_DYN_ENTITY_GAUGES??{}).map(([id,row])=>({id,entity:recordName(state,'T_SYS_ENTITIES',String(row.values.entity_id??''),String(row.values.entity_id??'')),name:String(row.values.name??row.values.field_key),slot:String(row.values.field_key),value:row.values.value,minimum:row.values.minimum,maximum:row.values.maximum,validity:String(row.values.validity??''),reason:String(row.values.change_reason??'')}));
 return {gauges,diagnostics:offstageDiagnostics(state)};
}
export function journeyFieldVisible(bundle,key,recordId){
 const spec=bundle.state.schema?.T_CHAR_DOSSIER?.fields?.find(field=>field.key===key);if(spec?.lock_level)return false;const rules=Object.values(bundle.state.tables?.M_ACCESS_RULES??{}).map(row=>row.values).filter(row=>row.owner_table==='T_CHAR_DOSSIER'&&row.owner_row_uuid===recordId&&(!row.owner_field||row.owner_field===key));return !rules.length||rules.some(row=>row.audience_kind==='public'&&row.decision==='allow'&&row.value_state==='known')&&!rules.some(row=>row.audience_kind==='public'&&(row.decision==='deny'||row.value_state!=='known'));
}
export function journeyFieldLabel(key){return {name:'名称',true_name:'真名',aliases:'别名',gender:'性别',life_stage:'生命阶段',age:'年龄',height:'身高',identity:'身份',public_identity:'公开身份',occupation:'职业',summary:'摘要',appearance:'外貌',personality:'性格',core_personality_tags:'性格标签',abilities:'能力',body_build:'体型',current_status:'当前状态'}[key]??key;}
export function displayJourneyReference(references,row){if(!row)return row.value;const name=ref=>ref?.target?.name??null;if(Array.isArray(row.value))return row.value.map((value,index)=>name(references.find(item=>item.path?.[0]===row.name&&item.path?.[1]===index))??value).join('、');return name(references.find(item=>item.path?.[0]===row.name&&item.path.length===1))??text(row.value);
}

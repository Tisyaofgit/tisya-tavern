import {clone} from './common.mjs';
import {mediaTargets} from '../media-atlas.js';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {matrixRecordVisible} from './prompt-boundary.mjs';
import {offstageDiagnostics} from './offstage-life.mjs';
import {physiologySlotEnabled,worldPhysiologyGates} from './physiology-features.mjs';
import {agendaForCharacter,indexCharacterAgenda} from './character-agenda.mjs';

const refs=value=>Array.isArray(value)?value.flatMap(item=>refs(item)):typeof value==='string'&&value?[value]:[];
const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined;
const text=value=>value==null?'':typeof value==='string'?value:Array.isArray(value)?value.map(text).filter(Boolean).join('、'):typeof value==='object'?Object.values(value).map(text).filter(Boolean).join('、'):String(value);
const present=value=>value!==undefined&&value!==null&&value!=='';
function visibleRecord(state,table,id,scope){const row=state.tables?.[table]?.[id];return row&&matrixRecordVisible(state,table,id,scope)?row:null;}
function recordName(state,table,id,fallback=id){
 if(!present(id))return fallback;
 const row=visibleRecord(state,table,id,{...(state.runtime?.scope??{}),audience:'author'}),values=row?.values??{};
 return String(values.name??values.title??values.instance_name??values.label??values.original_text??values.narrative??values.unit_key??fallback);
}
function childValues(state,table,ref){return refs(ref).map(id=>state.tables?.[table]?.[id]?.values).filter(Boolean);}
function timeText(state,ref){return childValues(state,'M_WORLD_TIME',ref).map(values=>values.original_text).filter(present).join('、');}
function unitText(state,ref){return recordName(state,'M_UNITS',Array.isArray(ref)?ref[0]:ref,'');}
function quantityText(state,ref){
 return childValues(state,'M_QUANTITIES',ref).map(values=>{
  const range=present(values.value)?String(values.value):present(values.minimum)||present(values.maximum)?`${values.minimum??'—'}–${values.maximum??'—'}`:'';
  return [range,unitText(state,values.unit_ref),values.narrative].filter(present).join(' ');
 }).filter(Boolean).join('、');
}
function conditionText(state,ref){
 return childValues(state,'M_CONDITIONS',ref).sort((a,b)=>(a.sequence??0)-(b.sequence??0)).map(values=>{
  if(present(values.narrative))return String(values.narrative);
  if(values.predicate_kind==='observed_boolean'&&present(values.observed_result))return values.observed_result===true?'已观察确认':'已观察排除';
  return '';
 }).filter(Boolean).join('；');
}
function relationEntity(row,key){return String(known(row,key)??'');}
export function projectJourneyCharacters(bundle,{protagonist=null,includeAgenda=true}={}){
 const state=bundle.state,atlas=createMatrixAtlas(bundle),targets=mediaTargets(bundle).filter(row=>row.table==='T_CHAR_DOSSIER'),characters=[],agenda=includeAgenda?indexCharacterAgenda(state):null;
 for(const target of targets){try{const detail=atlas.detail(target.table+'#'+target.origin_record_id,{readQuotes:false});characters.push({entity:target.entity,dossierId:target.origin_record_id,name:detail.record.values['名称']??target.label,summary:detail.record.values['描述']??'',fields:clone(detail.record.keys),sections:clone(detail.sections),references:clone(detail.references),history:clone(detail.history),agenda:agenda&&agendaForCharacter(agenda,target.entity,target.origin_record_id),protagonist:protagonist?.database&&target.entity===protagonist.entityId});}catch{/* Hidden records remain unavailable. */}}
 return characters;
}
export function projectJourneyRelations(bundle){
 const state=bundle.state,characters=new Map(projectJourneyCharacters(bundle,{includeAgenda:false}).map(row=>[row.entity,row.name])),out=[];
 for(const [id,row]of Object.entries(state.tables?.T_DYN_RELATIONS_PACTS??{})){const subject=relationEntity(row,'subject_ref'),target=relationEntity(row,'target_ref');if(!characters.has(subject)&&!characters.has(target))continue;const entity=characters.has(target)?target:subject,subjectName=characters.get(subject)??recordName(state,'T_SYS_ENTITIES',subject,'未登记主体'),targetName=characters.get(target)??recordName(state,'T_SYS_ENTITIES',target,'未登记客体'),axes=Object.entries(state.tables?.T_DYN_RELATION_AXES??{}).filter(([,axis])=>axis.values.relation_ref===id).map(([axisId,axis])=>({id:axisId,family:String(axis.values.axis_family??axis.values.name??'关系'),value:axis.values.value,minimum:axis.values.minimum??0,maximum:axis.values.maximum??100}));
  out.push({id,entity,avatarName:characters.get(entity),subject,target,subjectName,targetName,name:subjectName+' → '+targetName,stage:String(row.values.relation_stage??row.values.attitude_tag??''),axes,explanation:String(row.values.relation_explanation??row.values.evidence??'')});
 }
 return out;
}
export function projectJourneyConditions(bundle,entityId){
 if(!entityId)return [];
 const state=bundle.state,scope={...(state.runtime?.scope??{}),audience:'author'},out=[];
 for(const [id,row]of Object.entries(state.tables?.T_DYN_CONDITIONS??{})){
  if(!visibleRecord(state,'T_DYN_CONDITIONS',id,scope)||!refs(row.values.entity_ref).includes(entityId)||row.values.validity==='失效')continue;
  const name=String(row.values.name??'持续状态'),remainingUnit=unitText(state,row.values.remaining_unit);
  out.push({
   id,name,displayName:name.endsWith('中')?name:name+'中',validity:String(row.values.validity??''),
   detail:String(row.values.observable_effect??''),actionPenalty:quantityText(state,row.values.action_penalty),
   timeBasis:String(row.values.time_basis??''),start:timeText(state,row.values.start_time),due:timeText(state,row.values.due_time),
   remaining:present(row.values.remaining_value)?String(row.values.remaining_value)+(remainingUnit?' '+remainingUnit:''):'',
   relief:conditionText(state,row.values.relief_condition),worsening:conditionText(state,row.values.worsening_condition)
  });
 }
 return out;
}
function itemOriginDetails(state,atlas,itemRef){
 if(!itemRef)return [];
 try{
  const detail=atlas.detail('T_STATIC_ITEMS_SKILLS#'+itemRef),fields=state.schema?.T_STATIC_ITEMS_SKILLS?.fields??[];
  return fields.filter(field=>field.key!=='name'&&Object.hasOwn(detail.record.keys??{},field.key)).map(field=>{
   const name=field.label??field.key,value=detail.record.keys[field.key];
   return [name,displayJourneyReference(detail.references??[],{name,value})];
  }).filter(([,value])=>present(value));
 }catch{return [];}
}
export function journeyHoldingOwnedBy(state,id,entityId,scope){
 const table='T_DYN_HOLDINGS_INVENTORY',row=visibleRecord(state,table,id,scope);
 if(!row)return false;
 return refs(row.values.owner_ref).some(ref=>{
  const link=state.tables?.M_LIST_VALUES?.[ref];
  if(!link)return ref===entityId;
  const value=link.values;
  return value.owner_table===table&&value.owner_row_uuid===id&&value.owner_field==='owner_ref'&&
   value.item_type==='reference'&&value.target_table==='T_SYS_ENTITIES'&&value.target_row_uuid===entityId&&
   !!visibleRecord(state,'M_LIST_VALUES',ref,scope);
 });
}
export function projectJourneyInventory(bundle,entityId){
 if(!entityId)return {items:[],currencies:[]};
 const state=bundle.state,atlas=createMatrixAtlas(bundle),items=[],storageLabels={TIER_1_EQUIPPED:'已装备',TIER_2_CARRIED:'随身携带',TIER_3_STORED:'存放'};
 for(const [id,row]of Object.entries(state.tables?.T_DYN_HOLDINGS_INVENTORY??{})){
  if(!journeyHoldingOwnedBy(state,id,entityId,{...state.runtime?.scope,audience:'author'}))continue;
  const itemRef=String(refs(row.values.item_ref)[0]??''),unit=unitText(state,row.values.unit),expiryUnit=unitText(state,row.values.expiry_unit),quantity=row.values.quantity,storage=storageLabels[row.values.storage_tier]??String(row.values.storage_tier??''),location=recordName(state,'T_STATIC_PLACES',row.values.location_ref,''),container=recordName(state,'T_SYS_ENTITIES',row.values.container_ref,''),condition=conditionText(state,row.values.physical_condition),durability=row.values.durability,charges=row.values.charges,expiryRemaining=present(row.values.expiry_remaining)?String(row.values.expiry_remaining)+(expiryUnit?' '+expiryUnit:''):'';
  const details=[['数量',present(quantity)?String(quantity)+(unit?' '+unit:''):''],['存放',storage],['位置',location],['容器',container],['物理状态',condition],['当前耐久',durability],['剩余次数',charges],['剩余保质期',expiryRemaining],...itemOriginDetails(state,atlas,itemRef)];
  items.push({
   id,name:String(row.values.instance_name??recordName(state,'T_STATIC_ITEMS_SKILLS',itemRef,'未命名物品')),
   quantity,unit,storage,location,container,condition,durability,charges,expiryRemaining,
   details:details.filter(([,value],index)=>present(value)&&details.findIndex(row=>row[0]===details[index][0])===index)
  });
 }
 const currencies=Object.entries(state.tables?.T_DYN_CURRENCY_BALANCES??{}).filter(([,row])=>refs(row.values.owner_ref).includes(entityId)).map(([id,row])=>({id,name:recordName(state,'T_STATIC_ITEMS_SKILLS',String(row.values.currency_ref??''),'未命名资产'),balance:row.values.balance,frozen_deposit:row.values.frozen_deposit,receivable:row.values.receivable,debt:row.values.debt}));
 return {items,currencies};
}
export function projectJourneyTimeline(bundle,{subject=null}={}){return createMatrixAtlas(bundle).timeline({subject});}
export function projectJourneyOffstage(bundle){
 const state=bundle.state,gates=worldPhysiologyGates(state),gauges=Object.entries(state.tables?.T_DYN_ENTITY_GAUGES??{}).filter(([,row])=>physiologySlotEnabled(gates,row.values.field_key)).map(([id,row])=>({id,entity:recordName(state,'T_SYS_ENTITIES',String(row.values.entity_id??''),'未登记对象'),name:String(row.values.name??row.values.field_key),slot:String(row.values.field_key),value:row.values.value,minimum:row.values.minimum,maximum:row.values.maximum,validity:String(row.values.validity??''),reason:String(row.values.change_reason??'')}));
 return {gauges,diagnostics:offstageDiagnostics(state)};
}
export function journeyFieldVisible(bundle,key,recordId){
 const spec=bundle.state.schema?.T_CHAR_DOSSIER?.fields?.find(field=>field.key===key);if(spec?.lock_level)return false;const rules=Object.values(bundle.state.tables?.M_ACCESS_RULES??{}).map(row=>row.values).filter(row=>row.owner_table==='T_CHAR_DOSSIER'&&row.owner_row_uuid===recordId&&(!row.owner_field||row.owner_field===key));return !rules.length||rules.some(row=>row.audience_kind==='public'&&row.decision==='allow'&&row.value_state==='known')&&!rules.some(row=>row.audience_kind==='public'&&(row.decision==='deny'||row.value_state!=='known'));
}
export function journeyFieldLabel(key){const label={name:'名称',true_name:'真名',aliases:'别名',gender:'性别',life_stage:'生命阶段',age:'年龄',height:'身高',identity:'身份',public_identity:'公开身份',occupation:'职业',summary:'摘要',appearance:'外貌',personality:'性格',core_personality_tags:'性格标签',abilities:'能力',body_build:'体型',current_status:'当前状态'}[key];return label??(/^[a-z][a-z0-9_.]*$/iu.test(key)?'档案信息':key);}
export function displayJourneyReference(references,row){if(!row)return row.value;const name=ref=>ref?.target?.name??null;if(Array.isArray(row.value))return row.value.map((value,index)=>name(references.find(item=>item.path?.[0]===row.name&&item.path?.[1]===index))??value).join('、');return name(references.find(item=>item.path?.[0]===row.name&&item.path.length===1))??text(row.value);}

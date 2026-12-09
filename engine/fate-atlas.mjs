import {createMatrixAtlas} from '../tables/matrix-atlas.js';

export const FATE_VALUE_MAPPING=Object.freeze({
 姓名:'T_CHAR_DOSSIER.name',昵称:'T_CHAR_DOSSIER.aliases',性别:'T_CHAR_DOSSIER.gender',世界类型行:'T_STATIC_WORLDS.name',简介:'T_CHAR_DOSSIER.summary',台词:'T_CHAR_DOSSIER.signature_quote',形态体貌:'T_CHAR_DOSSIER.form_variants',种族:'T_CHAR_DOSSIER.ethnicity',感官:'T_CHAR_DOSSIER.habitual_bearing|habitual_attire|languages',居所神眷:'T_CHAR_DOSSIER.divine_residence',生辰:'T_CHAR_DOSSIER.birth_time',生辰注记:'T_CHAR_DOSSIER.birthday_note',档案链接:'T_CHAR_DOSSIER.archive_links',分卷档案:'T_CHAR_DOSSIER.mask_presentation|mask_gap|desire_double_helix|core_contradiction|fears|fracture_points|likes_with_reasons|dislikes_with_reasons|refusal_boundaries|short_term_plans|diction|mask_fissures',形态:'T_CHAR_DOSSIER.current_form',位置:'T_CHAR_DOSSIER.current_location_ref',子位置:'T_CHAR_DOSSIER.current_sub_location',心声:'T_CHAR_DOSSIER.current_thought',待办:'T_DYN_TASKS',状态:'T_DYN_CONDITIONS',生效誓约:'T_DYN_RELATIONS_PACTS',誓约标题:'T_DYN_RELATIONS_PACTS.name',誓约副标:'T_DYN_RELATIONS_PACTS.relation_explanation',世界标尺:'T_DYN_GLOBAL_GAUGES'
});
const first=value=>Array.isArray(value)?value[0]:value;
const text=value=>value==null?'':typeof value==='string'?value:Array.isArray(value)?value.map(text).filter(Boolean).join('、'):String(value);
const pairs=value=>Array.isArray(value)?value.map(item=>Array.isArray(item)?item.join('：'):String(item)):[];
export function mapFateDossier(values={}){
 const formVariants=values.形态体貌&&typeof values.形态体貌==='object'?Object.entries(values.形态体貌).map(([id,row])=>({id,...row})):[];
 const persona=values.分卷档案?.persona??{},helix=persona.helix??[];
 return {
  name:values.姓名,aliases:values.昵称?[values.昵称]:undefined,gender:values.性别,summary:values.简介,signature_quote:values.台词,form_variants:formVariants.length?formVariants:undefined,
  ethnicity:text(values.种族),habitual_bearing:text(values.感官?.仪态),habitual_attire:text(values.感官?.外着),languages:text(values.感官?.声语),divine_residence:text(values.居所神眷),birth_time:text(values.生辰),birthday_note:values.生辰注记,birthday_preference:values.生辰注记?undefined:undefined,
  archive_links:values.档案链接,current_form:values.形态,current_location_ref:values.位置,current_sub_location:values.子位置,current_thought:values.心声,
  mask_presentation:persona.outer_mask?.desc,mask_gap:persona.inner_core?.desc,desire_double_helix:text(helix[0]),core_contradiction:text(helix[1]),fears:text(helix[2]),fracture_points:text(helix[3]),likes_with_reasons:text(persona.likes),dislikes_with_reasons:text(persona.dislikes),refusal_boundaries:persona.taboos,short_term_plans:persona.agenda,diction:persona.speech_style,mask_fissures:(persona.stimuli??[]).map(item=>[item.trigger,item.badge,item.response].filter(Boolean).join('：')).join('\n')
 };
}
const DIMENSIONS={意志:'will',智力:'int',魅力:'cha',敏捷:'agi',力量:'str',体质:'con'};
const RESOURCES={体力:'stamina',魔力:'mana',精力:'energy',行动点:'action'};
export function mapFateGauges(values={}){
 const out=[];
 for(const [label,key] of Object.entries(DIMENSIONS))if(values['属性.'+label]!=null)out.push({tableId:'T_DYN_ENTITY_GAUGES',values:{name:label,field_key:'attribute.'+key,value:values['属性.'+label],minimum:0,maximum:100,validity:'有效'}});
 for(const [label,key] of Object.entries(RESOURCES))out.push({tableId:'T_DYN_ENTITY_GAUGES',values:{name:label,field_key:'resource.'+key,value:values['资源值.'+label+'.当前'],maximum:values['资源值.'+label+'.上限'],minimum:0,validity:'有效'}});
 return out;
}
export function mapFateSubarchive(record={}){
 const specs=(record.specs??[]).map(([label,value])=>({label:String(label),value:text(value)}));
 const refs=(record.refs??[]).map(ref=>({label:ref.label??''}));
 return {code:record.code??'',title:record.title??'未命名子档案',badge:record.badge??'',quote:record.quote??'',specs,lore:record.lore??'',refs};
}
export function fateDossierCoverage(values={}){
 return Object.keys(values).map(key=>{
  const special=key.startsWith('属性.')?'T_DYN_ENTITY_GAUGES.attributes':key.startsWith('标尺.')?'T_DYN_GLOBAL_GAUGES.scale':key.startsWith('资源值.')?'T_DYN_ENTITY_GAUGES.resources':key.startsWith('资源.')?'T_DYN_ENTITY_GAUGES.resources':null;
  return {key,tableId:special??FATE_VALUE_MAPPING[key]??null,mapped:!!(special??FATE_VALUE_MAPPING[key])};
 });
}
export const FATE_REFERENCE_LABELS=Object.freeze({RACE_BEAST_SNAKE:'蛇兽人',QUALITY_EPIC:'史诗品质',LOC_BEAST_BARN:'荒废兽栏',GOD_NATURE:'自然之母',EV_RANCH_00:'雪洞相依',RACE_HUMAN:'人类',QUALITY_LEGEND:'传说品质',QUALITY_MYTH:'神话品质'});
export function projectFateCharacter(bundle,entityId){
 const snapshot={state:bundle},atlas=createMatrixAtlas(snapshot),state=snapshot.state,dossier=atlas.detail('T_CHAR_DOSSIER#'+entityId),values=dossier.record.keys,links={};
 for(const [group,refs] of Object.entries(values.archive_links??{}))links[group]=refs.map(ref=>FATE_REFERENCE_LABELS[ref]??'关联档案');
 return {name:values.name??values['名称'],summary:values.summary??values['描述']??'',quote:values.signature_quote??'',formVariants:values.form_variants??[],thought:values.current_thought??'',location:values.current_location_ref??'',subLocation:values.current_sub_location??'',archiveLinks:links,dossier};
}
export function fateDetailFields(detail){
 return (detail.sections??[]).filter(row=>row.value!==undefined&&row.value!==null&&row.value!=='').map(row=>({label:row.name,value:row.value}));
}
function list(value){return String(value??'').split(/[、，；;]/u).map(item=>item.trim()).filter(Boolean);}
export function fateSeedFromProjection(bundle,entityId){
 const state=bundle.state??bundle,character=projectFateCharacter(bundle,entityId),values=character.dossier.record.keys,conditions=state.tables.T_DYN_CONDITIONS??{},relations=Object.values(state.tables.T_DYN_RELATIONS_PACTS??{}),gauges=Object.values(state.tables.T_DYN_ENTITY_GAUGES??{}),tasks=Object.values(state.tables.T_DYN_TASKS??{}),formVariants=Object.fromEntries((values.form_variants??[]).map(row=>[row.id,row]));
 const valuesOut={
  姓名:values.name,昵称:(values.aliases??[])[0]??'',性别:values.gender??'',世界类型行:values.summary??values.narrative_role??'',简介:values.summary??'',台词:values.signature_quote??'',形态体貌:formVariants,种族:list(values.ethnicity),感官:{仪态:list(values.habitual_bearing),外着:list(values.habitual_attire),声语:list(values.languages)},居所神眷:list(values.divine_residence),生辰:list(values.birth_time),生辰注记:values.birthday_note??'',档案链接:values.archive_links??{},分卷档案:{persona:{outer_mask:{desc:values.mask_presentation??''},inner_core:{desc:values.mask_gap??''},helix:[values.desire_double_helix,values.core_contradiction,values.fears,values.fracture_points],likes:list(values.likes_with_reasons),dislikes:list(values.dislikes_with_reasons),taboos:values.refusal_boundaries??'',agenda:values.short_term_plans??'',speech_style:values.diction??'',stimuli:values.mask_fissures??[]}},形态:values.current_form??'',位置:values.current_location_ref??'',子位置:values.current_sub_location??'',心声:values.current_thought??'',待办:tasks.map(row=>row.values.name).filter(Boolean).join('、'),状态:Object.values(conditions).map(row=>row.values.name).filter(Boolean).join('、'),生效誓约:relations[0]?.values.name??'',誓约标题:relations[0]?.values.name??'',誓约副标:relations[0]?.values.relation_explanation??'',世界标尺:values.world_scale??values.summary??''
 };
 for(const gauge of gauges){const key=String(gauge.values.field_key??'');if(key.startsWith('attribute.'))valuesOut['属性.'+key.slice(10)]=gauge.values.value;if(key.startsWith('resource.')){const name=gauge.values.name;valuesOut['资源.'+name]=gauge.values.value;valuesOut['资源值.'+name+'.当前']=gauge.values.value;valuesOut['资源值.'+name+'.上限']=gauge.values.maximum;}}
 return {format:'tisya.codex-preview.v1',actors:{[entityId]:{actor:entityId,characters:[{id:entityId,name:values.name??'当前人物',avatar:''}],values:valuesOut}}};
}

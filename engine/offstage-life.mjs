import {clone,ratePath,fail,stableId} from './common.mjs';
import {readerAccess} from './archive-reader.mjs';
import {matrixFieldVisible,matrixRecordIndex,matrixRecordVisible} from './prompt-boundary.mjs';
import {indexCharacterIdentities} from './character-identity.mjs';
import {PERSONA_GROUPS,PERSONA_PATHS,PERSONA_TASK_LABELS,applyPersonaEvent,initialPersona} from './persona.mjs';
import {COGNITION_PHASE,cognitionPhase} from './character-knowledge.mjs';
import {physiologySlotEnabled,worldPhysiologyGates} from './physiology-features.mjs';
import {advancePhysiologyClocks,PHYSIOLOGY_CLOCK_FIELDS} from './physiology-clocks.mjs';

export const OFFSTAGE_RULES='T_SYS_OFFSTAGE_RULES';
// Append only. The archive compiler numbers fields by their physical position.
// Plot names are descriptive, never storage branch identities or clock writes.
const CLUE_FIELDS=[{key:'motif_kind',label:'照应类型',type:'TEXT'}];
const EVENT_LIFECYCLE_FIELDS=[
 {key:'lifecycle_status',label:'事件生命周期',type:'ENUM',enum:['进行中','已结束'],description:'事件仍在发生时填写进行中；事件实际落定后填写已结束。结束时由统一运行时结算参与人的认知阶段。'},
 {key:'plot_lines',label:'所属剧情线',type:'TEXT'},
 {key:'arc_nodes',label:'关联纲要节点',type:'TEXT'}
];
const COGNITION_LIFECYCLE_FIELDS=[
 {key:'lifecycle_phase',label:'认知生命周期',type:'ENUM',enum:Object.values(COGNITION_PHASE),read_only:true,description:'事件中认知在事件结束或本人离场后转为离场确信；后续明确修正只淘汰被修正记录，不改写客观事实。'},
 {key:'closure_event_ref',label:'阶段结算事件',type:'REF',ref:'T_DYN_EVENTS',read_only:true,description:'导致本次认知阶段结算的事件；角色离场时引用实际离场事件。'},
 {key:'closure_reason',label:'阶段结算原因',type:'ENUM',enum:['事件结束','角色离场','后续修正'],read_only:true},
 {key:'supersedes_ref',label:'修正的认知',type:'REF',ref:'T_DYN_COGNITION',description:'本记录明确修正的同一人物旧认知；只建立主体内的修正链，不按相同名称或客观真相同并。'},
 {key:'subject_sequence',label:'人物认知序号',type:'INTEGER',read_only:true,classification:'automatic_identity',description:'统一生命周期服务按人物分配且不复用的展示序号；不是记录身份键。'},
 {key:'recall_label',label:'认知召回编号',type:'TEXT',read_only:true,classification:'derived_projection',description:'由人物认知序号派生为角色认知n；不保存第二份标签或信念正文。'}
];
const RULE_FIELDS=[
 {key:'rule_id',label:'规则ID',type:'ID',read_only:true,alias_of:'common.row_uuid'},
 {key:'name',label:'规则名称',type:'TEXT',required:true,description:'该对象或世界默认槽位规则的显示名称。'},
 {key:'world_ref',label:'适用世界',type:'TEXT',required:true,description:'填写当前世界稳定ID；GLOBAL 表示由明确登记的全局规则适用。'},
 {key:'subject_ref',label:'专属对象',type:'REF',ref:'T_SYS_ENTITIES',description:'人物或势力专属规则填写规范实体；世界默认规则留空。'},
 {key:'subject_kind',label:'默认对象类型',type:'ENUM',enum:['all','character','organization'],description:'仅世界默认规则使用；专属对象规则不据此扩散。'},
 {key:'dimension_group',label:'维度组',type:'ENUM',enum:['instincts','emotions','axes','desires','custom'],description:'五能、七情、心性轴、六欲或世界自定义维度。'},
 {key:'dimension_key',label:'维度键',type:'TEXT',description:'五能七情六欲使用已注册维度名；自定义维度填写稳定键。'},
 {key:'side',label:'欲望端',type:'ENUM',enum:['light','shadow','none'],description:'六欲选择光端或影端，其他维度使用 none。'},
 {key:'slot_key',label:'槽位键',type:'TEXT',description:'自定义槽的完整稳定键；五能七情六欲由维度组和端别生成。'},
 {key:'enabled',label:'启用推进',type:'BOOLEAN'},
 {key:'minimum',label:'槽位下限',type:'NUMBER'},
 {key:'maximum',label:'槽位容量',type:'NUMBER'},
 {key:'initial_value',label:'初始值',type:'NUMBER',description:'未知时留空，不以零代替；世界默认填写则明确适用于全部匹配对象。'},
 {key:'rate_per_hour',label:'每叙事小时变化',type:'NUMBER'},
 {key:'push_mode',label:'推送规则',type:'ENUM',enum:['threshold','maximum'],description:'达到自定义阈值或仅在实际满槽时推送。'},
 {key:'threshold',label:'推送阈值',type:'NUMBER'},
 {key:'release',label:'重新武装阈值',type:'NUMBER',description:'回落到该值后才允许下一轮推送，避免高位重复待办。'},
 {key:'transaction_name',label:'场外事务名称',type:'TEXT'},
 {key:'task_name',label:'前台待办名称',type:'TEXT'},
 {key:'task_category',label:'待办类别',type:'ENUM',enum:['主线','支线','日常','个人','阵营','订单','紧急']},
 {key:'goal',label:'自主目标',type:'LONG_TEXT'},
 {key:'candidate_action',label:'候选行动',type:'LONG_TEXT',description:'只描述有待前台确认的候选，不写成已经发生的事实。'},
 {key:'next_step',label:'下一步',type:'LONG_TEXT'},
 {key:'routine',label:'日常结算',type:'OBJECT',description:'可选的已授权后台日常：minutes、priority、effects（槽键到完成增量）。'}
];
const own=(object,key)=>Object.hasOwn(object??{},key);
const finite=(value,label)=>{if(typeof value!=='number'||!Number.isFinite(value))fail('OFFSTAGE_RULE_NUMBER',label+'必须是有限数值');return value;};
const known=(row,key)=>['known','derived'].includes(row?.states?.[key]);
const read=(row,key)=>known(row,key)?row.values[key]:undefined;
const openTask=row=>['发布','接受','进行'].includes(row?.values?.status);
const gaugeTaskSource='对象级场外槽位达到推送阈值；仅为待办，不代表事务已完成';
const personaTaskSource='五能七情六欲槽位高涨；待办不是已发生事实';
const windowCandidates='仅累计已登记槽位；满槽后推送待前台结算的候选事务';
const slotTask=row=>row?.metadata?.offstage_slot_task===true||[gaugeTaskSource,personaTaskSource].includes(row?.values?.source);
const slotGauge=row=>typeof row?.values?.native_ref==='string'&&row.values.native_ref.startsWith('offstage:');
const taskMaterialFields=new Set(['name','responsible_ref','status']);

export function offstageMaterialFields(state,table,row){
 if(table==='T_DYN_ENTITY_GAUGES'&&slotGauge(row))return null;
 if(table==='T_SYS_OFFSTAGE_ADVANCES'&&row.values.continuation_candidates===windowCandidates)return null;
 if(table==='T_DYN_ACTIVITIES_LIFELINES'&&(row.metadata?.offstage_slot_task===true||slotTask(state.tables.T_DYN_TASKS?.[row.values.task_ref])))return null;
 if(table==='T_DYN_TASKS'&&slotTask(row)){
  const slot=row.metadata?.offstage_slot_key;
  return known(row,'status')&&openTask(row)&&(!slot||physiologySlotEnabled(worldPhysiologyGates(state),slot))?taskMaterialFields:null;
 }
}

export function extendOffstageSchema(state){
 if(!state?.schema)return state;state.tables??={};
 if(!state.schema[OFFSTAGE_RULES])state.schema[OFFSTAGE_RULES]={id:OFFSTAGE_RULES,label:'对象级场外推进规则',sheet:'运行与归档',partition:'REG',record_kind:'registration_definition',fields:[{key:'row_uuid',label:'稳定记录ID',type:'ID',required:true}]};
 const schema=state.schema[OFFSTAGE_RULES];for(const field of RULE_FIELDS)if(!schema.fields.some(item=>item.key===field.key))schema.fields.push(clone(field));state.tables[OFFSTAGE_RULES]??={};
 for(const [tableId,fields]of [['T_DYN_EVENTS',EVENT_LIFECYCLE_FIELDS],['T_DYN_CLUES',CLUE_FIELDS],['T_DYN_COGNITION',COGNITION_LIFECYCLE_FIELDS]]){const table=state.schema[tableId];if(table)for(const field of fields)if(!table.fields.some(item=>item.key===field.key))table.fields.push(clone(field));}
 for(const [tableId,fields]of Object.entries(PHYSIOLOGY_CLOCK_FIELDS)){
  const table=state.schema[tableId];if(table)for(const field of fields)if(!table.fields.some(item=>item.key===field.key))table.fields.push(clone(field));
 }
 const dossier=state.schema.T_CHAR_DOSSIER;if(dossier&&!dossier.fields.some(field=>field.key==='persona_dynamics'))dossier.fields.push({key:'persona_dynamics',label:'五能七情六欲动态',type:'OBJECT',description:'由统一场外推进与心性事件服务写入的对象级数值、速率、阈值、状态和待办；未知槽保持 null。'});
 return state;
}
export function extendOffstageCatalog(catalog){
 if(!catalog?.tables)return catalog;
 const schema=Object.fromEntries(catalog.tables.map(table=>[table.id,table])),complete=(tableId,fields)=>!schema[tableId]||fields.every(field=>schema[tableId].fields.some(item=>item.key===field.key));
 if(schema[OFFSTAGE_RULES]&&complete(OFFSTAGE_RULES,RULE_FIELDS)&&complete('T_DYN_EVENTS',EVENT_LIFECYCLE_FIELDS)&&complete('T_DYN_CLUES',CLUE_FIELDS)&&complete('T_DYN_COGNITION',COGNITION_LIFECYCLE_FIELDS)&&Object.entries(PHYSIOLOGY_CLOCK_FIELDS).every(([id,fields])=>!schema[id]||complete(id,fields))&&(!schema.T_CHAR_DOSSIER||schema.T_CHAR_DOSSIER.fields.some(field=>field.key==='persona_dynamics')))return catalog;
 const copy=clone(catalog),state={schema:Object.fromEntries(copy.tables.map(table=>[table.id,table])),tables:{}};extendOffstageSchema(state);copy.tables=Object.values(state.schema);return copy;
}
export function personaRuleTemplates(){
 return Object.entries(PERSONA_GROUPS).flatMap(([group,keys])=>keys.flatMap(key=>group==='desires'?['light','shadow'].map(side=>({dimension_group:group,dimension_key:key,side,name:PERSONA_TASK_LABELS[key]+(side==='shadow'?' · 影向':'')})):[{dimension_group:group,dimension_key:key,side:'none',name:PERSONA_TASK_LABELS[key]??key}]));
}
function dimension(input){
 const group=input.dimension_group??'custom',key=input.dimension_key??'',side=input.side??'none';
 if(group==='custom'){if(typeof input.slot_key!=='string'||!input.slot_key.trim())fail('OFFSTAGE_RULE_SLOT','自定义槽位必须登记稳定槽键');return {dimension_group:group,dimension_key:key,side:'none',slot_key:input.slot_key.trim()};}
 if(!PERSONA_GROUPS[group]?.includes(key))fail('OFFSTAGE_RULE_DIMENSION','心性维度未登记');
 if(group==='desires'&&!['light','shadow'].includes(side))fail('OFFSTAGE_RULE_SIDE','六欲必须选择光端或影端');
 return {dimension_group:group,dimension_key:key,side:group==='desires'?side:'none',slot_key:group+'.'+key+(group==='desires'?'.'+side:'')};
}
function normalizeRoutine(value,slotKey){
 if(value==null)return null;
 if(typeof value!=='object'||!Number.isSafeInteger(value.minutes)||value.minutes<1||!Number.isSafeInteger(value.priority??0)||
    !value.effects||typeof value.effects!=='object'||Array.isArray(value.effects))fail('OFFSTAGE_ROUTINE_RULE','日常规则需要正整数分钟、整数优先级和结果增量');
 const effects=Object.entries(value.effects);
 if(!effects.length||effects.some(([key,delta])=>!key.trim()||!Number.isFinite(delta))||!(value.effects[slotKey]<0))fail('OFFSTAGE_ROUTINE_EFFECT','日常完成须降低触发它的槽位，所有增量均须为有限数值');
 return {minutes:value.minutes,priority:value.priority??0,effects:Object.fromEntries(effects)};
}
function normalizedRule(engine,input){
 if(!input||typeof input!=='object')fail('OFFSTAGE_RULE_INPUT','场外规则需要配置对象');
 const name=String(input.name??'').trim(),world=String(input.world_ref??engine.data.runtime.scope.world_ref??'').trim(),subject=input.subject_ref??null;
 if(!name||!world)fail('OFFSTAGE_RULE_INPUT','规则名称和适用世界不能为空');if(subject&&!engine.rows('T_SYS_ENTITIES')[subject])fail('OFFSTAGE_RULE_SUBJECT','专属对象不存在');
 const values={};for(const field of RULE_FIELDS)if(field.key!=='rule_id'&&own(input,field.key))values[field.key]=clone(input[field.key]);Object.assign(values,dimension(input),{name,world_ref:world,subject_ref:subject,subject_kind:input.subject_kind??'all',enabled:input.enabled!==false,minimum:input.minimum??0,maximum:input.maximum??100,push_mode:input.push_mode??'threshold',transaction_name:String(input.transaction_name??name),task_name:String(input.task_name??input.transaction_name??name),task_category:input.task_category??(subject?'个人':'支线'),goal:String(input.goal??name),candidate_action:String(input.candidate_action??'等待前台确认下一步'),next_step:String(input.next_step??'核对依据并决定是否结算候选事务')});
 finite(values.minimum,'槽位下限');finite(values.maximum,'槽位容量');if(values.minimum>=values.maximum)fail('OFFSTAGE_RULE_RANGE','槽位下限必须低于容量');
 values.threshold=values.push_mode==='maximum'?values.maximum:input.threshold??values.maximum;finite(values.threshold,'推送阈值');values.release=input.release??values.minimum;finite(values.release,'重新武装阈值');finite(input.rate_per_hour,'每叙事小时变化');
 if(values.threshold>values.maximum||values.threshold<=values.minimum||values.release>=values.threshold||values.release<values.minimum)fail('OFFSTAGE_RULE_THRESHOLD','阈值须位于槽位范围内，复位线须低于推送阈值');
 if(values.initial_value!=null){finite(values.initial_value,'初始值');if(values.initial_value<values.minimum||values.initial_value>values.maximum)fail('OFFSTAGE_RULE_INITIAL','初始值超出槽位范围');}
 if(!['all','character','organization'].includes(values.subject_kind)||!['threshold','maximum'].includes(values.push_mode))fail('OFFSTAGE_RULE_ENUM','规则对象类型或推送模式无效');
 values.routine=normalizeRoutine(values.routine,values.slot_key);
 return values;
}
export function registerOffstageRule(engine,input){
 const values=normalizedRule(engine,input),identity=[values.world_ref,values.subject_ref??'',values.subject_kind,values.slot_key].join('|'),id=input.rule_id??input.id??stableId('offstage-rule|'+identity),prior=engine.rows(OFFSTAGE_RULES)[id];
 if(prior){for(const key of ['world_ref','subject_ref','subject_kind','slot_key'])if((prior.values[key]??null)!==(values[key]??null))fail('OFFSTAGE_RULE_IDENTITY','规则稳定ID不能改挂世界、对象或槽位');for(const key of RULE_FIELDS.map(field=>field.key).filter(key=>key!=='rule_id'))engine.set([OFFSTAGE_RULES,id,key,[]],values[key]??null);}
 else engine.newRecord(OFFSTAGE_RULES,values,id);return {rule_id:id,slot_key:values.slot_key};
}
function ruleRows(state,gates,meta=matrixRecordIndex(state)){
 const scope={...state.runtime?.scope,audience:'author'},world=scope.world_ref;
 return Object.entries(state.tables?.[OFFSTAGE_RULES]??{}).filter(([id,row])=>row.values.enabled===true&&physiologySlotEnabled(gates,row.values.slot_key)&&matrixRecordVisible(state,OFFSTAGE_RULES,id,scope,meta)).filter(([id,row])=>{const owner=row.values.world_ref??meta.get(OFFSTAGE_RULES+'#'+id)?.scope_world_id;return owner&&(owner==='GLOBAL'||!world||owner===world);});
}
function actorKind(kind){if(/^(?:organization|organisation|faction|组织|势力|阵营)$/iu.test(kind??''))return 'organization';if(/^(?:character|person|npc|player|角色|人物|主控)$/iu.test(kind??''))return 'character';return null;}
function rulesFor(actor,rows){
 const selected=new Map();for(const [id,row]of rows){const v=row.values;if(v.subject_ref&&v.subject_ref!==actor.entityId)continue;if(!v.subject_ref&&v.subject_kind!=='all'&&v.subject_kind!==actor.kind)continue;if(v.subject_ref&&!actor.entityId)continue;const prior=selected.get(v.slot_key);if(prior?.values.subject_ref&&!v.subject_ref)continue;if(prior&&prior.values.subject_ref===v.subject_ref)fail('OFFSTAGE_RULE_DUPLICATE','同一对象与槽位存在重复启用规则');selected.set(v.slot_key,{id,...row});}
 return [...selected.values()];
}
const needs=new Set(PERSONA_PATHS.filter(path=>/^(instincts|desires)\./.test(path)));
const {threshold:defaultThreshold,release:defaultRelease}=initialPersona();
const dossierOwns=(dynamics,path)=>needs.has(path)&&(own(dynamics?.values,path)||own(dynamics?.rates,path));
// Index once per clock window. Old saves can have a second owner even after
// their rule was disabled or replaced. Never resolve that by picking a value.
const clockSource=Symbol('offstage clock source');
function needGauges(state){
 const index=new Map(),scope={...state.runtime?.scope,audience:'author'};
 let meta;
 for(const [id,row] of Object.entries(state.tables?.T_DYN_ENTITY_GAUGES??{})){
  const {entity_id:owner,field_key:path,validity}=row.values??{};
  if(!owner||!needs.has(path)||validity!=='有效'&&!slotGauge(row)||
     !matrixRecordVisible(state,'T_DYN_ENTITY_GAUGES',id,scope,meta??=matrixRecordIndex(state)))continue;
  if(!index.has(owner))index.set(owner,new Set());
  index.get(owner).add(path);
 }
 return index;
}
function personaRules(dynamics,rules){
 const aliases=new Map(),independent=[];
 for(const rule of rules){
  const v=rule.values,path=v.slot_key;
  if(!dossierOwns(dynamics,path)){independent.push(rule);continue;}
  if(v.routine||v.minimum!==0||v.maximum!==100||v.threshold!==(dynamics.threshold??defaultThreshold)||
     v.release!==(dynamics.release??defaultRelease)||v.rate_per_hour!==(dynamics.rates?.[path]??0))
   fail('OFFSTAGE_PERSONA_RULE_CONFLICT','档案与场外规则的增长、范围、阈值或日程不一致，请核对槽位定义');
  aliases.set(path,v);
 }
 for(const rule of independent)if(Object.keys(rule.values.routine?.effects??{}).some(path=>aliases.has(path)))
  fail('OFFSTAGE_PERSONA_RULE_CONFLICT','后台日常不可同时结算档案与量表的同一槽位');
 return {aliases,independent};
}
function actors(engine){
 const scope={...engine.data.runtime.scope,audience:'author'},result=[],identities=indexCharacterIdentities(engine.data),meta=matrixRecordIndex(engine.data);
 for(const [id,row]of Object.entries(engine.rows('T_SYS_ENTITIES'))){
  if(!matrixRecordVisible(engine.data,'T_SYS_ENTITIES',id,scope,meta))continue;
  const dossierId=identities.dossierFor(id),kind=actorKind(row.values.kind)??(dossierId?'character':null);
  if(kind)result.push({key:'entity:'+id,entityId:id,dossierId,kind});
 }
 for(const [id,row]of Object.entries(engine.rows('T_CHAR_DOSSIER')))if(row.values.persona_dynamics&&!identities.entityFor(id)&&
  matrixRecordVisible(engine.data,'T_CHAR_DOSSIER',id,scope,meta))result.push({key:'dossier:'+id,entityId:null,dossierId:id,kind:'character'});
 return result;
}
function currentPresence(engine){
 const scope=engine.data.runtime.scope??{},scenes=Object.keys(engine.rows('T_DYN_SCENE_SPACE')),scene=scope.scene_ref??scenes.at(-1);
 return {scene,rows:Object.entries(engine.rows('T_DYN_SCENE_PARTICIPANTS')).filter(([,row])=>!known(row,'scene_ref')||row.values.scene_ref===scene)};
}
function exclusions(engine){
 const scope=engine.data.runtime.scope??{},configured=engine.offstageContext?.playerBinding??scope.playerBinding??scope.player_binding,binding=configured?.database?configured:null,players=new Set([binding?.entityId,binding?.dossierId].filter(Boolean)),present=new Set();
 for(const [,row]of currentPresence(engine).rows)if(known(row,'focus_level')&&row.values.focus_level!=='离场索引'&&known(row,'entity_ref'))present.add(row.values.entity_ref);
 return {players,present};
}
export function offstageEligible(engine,entityId){
 const {players,present}=exclusions(engine),dossier=indexCharacterIdentities(engine.data).dossierFor(entityId)
 return !players.has(entityId)&&!players.has(dossier)&&!present.has(entityId)&&
  actorKind(engine.rows('T_SYS_ENTITIES')[entityId]?.values.kind)==='character'
}
const writeCognition=(engine,id,field,value)=>{const row=engine.rows('T_DYN_COGNITION')[id];if(!known(row,field)||row.values[field]!==value)engine.set(['T_DYN_COGNITION',id,field,[]],value);};
function sequenceCognitions(engine){
 const groups=new Map();for(const [id,row]of Object.entries(engine.rows('T_DYN_COGNITION'))){if(!known(row,'subject_ref'))continue;const subject=row.values.subject_ref;if(!groups.has(subject))groups.set(subject,[]);groups.get(subject).push([id,row]);}
 let sequenced=0;for(const [subject,records]of groups){
  const used=new Set();let maximum=0;for(const [id,row]of records){if(known(row,'subject_sequence')){const sequence=row.values.subject_sequence;if(!Number.isSafeInteger(sequence)||sequence<1||used.has(sequence))fail('COGNITION_SEQUENCE','人物认知序号冲突或无效',{subject_ref:subject,record:id});used.add(sequence);maximum=Math.max(maximum,sequence);}else if(Object.hasOwn(row.states,'subject_sequence'))fail('COGNITION_SEQUENCE','未知认知序号不能被自动覆盖',{subject_ref:subject,record:id});}
  const order=([id,row])=>{const ref=read(row,'acquisition_time'),time=ref?engine.rows('M_WORLD_TIME')[ref]:null,tick=read(time,'tick')??Number.POSITIVE_INFINITY;return [tick,id];};
  records.filter(([,row])=>!known(row,'subject_sequence')).sort((a,b)=>{const x=order(a),y=order(b);return x[0]-y[0]||x[1].localeCompare(y[1]);}).forEach(([id])=>{writeCognition(engine,id,'subject_sequence',++maximum);sequenced++;});
 }
 return sequenced;
}
export function synchronizeCognitionLifecycle(engine){
 const records=Object.entries(engine.rows('T_DYN_COGNITION')),byId=new Map(records),summary={retained_event:0,retained_departure:0,superseded:0,sequenced:0};
 const close=(id,reason,eventRef)=>{
  writeCognition(engine,id,'lifecycle_phase',reason==='后续修正'?COGNITION_PHASE.SUPERSEDED:COGNITION_PHASE.RETAINED);writeCognition(engine,id,'closure_reason',reason);
  if(eventRef){engine.record('T_DYN_EVENTS',eventRef);writeCognition(engine,id,'closure_event_ref',eventRef);}
 };
 for(const [id,row]of records){
  const targetId=read(row,'supersedes_ref');if(!targetId)continue;
  if(!known(row,'subject_ref')||!known(row,'epistemic_level')||row.values.epistemic_level==='K0')fail('COGNITION_SUPERSESSION','未知或未获知记录不能修正其他认知',{record:id});
  const targetRow=engine.rows('T_DYN_COGNITION')[targetId];
  if(!targetRow)fail('COGNITION_SUPERSESSION','修正目标不存在',{record:id,target:targetId});
  if(targetId===id)fail('COGNITION_SUPERSESSION','认知不能修正自身',{record:id,target:targetId});
  if(!known(targetRow,'subject_ref')||targetRow.values.subject_ref!==row.values.subject_ref)fail('COGNITION_SUPERSESSION','修正链必须指向同一人物的既有认知',{record:id,target:targetId,expected_subject:row.values.subject_ref,actual_subject:targetRow.values.subject_ref,target_state:targetRow.states.subject_ref});
  const seen=new Set([id]);let cursor=targetRow,cursorId=targetId;
  while(cursor){
   if(seen.has(cursorId))fail('COGNITION_SUPERSESSION','认知修正链不能成环',{record:id,target:cursorId});seen.add(cursorId);
   const next=read(cursor,'supersedes_ref');if(!next)break;cursor=byId.get(next)?.[1];cursorId=next;
   if(!cursor)fail('COGNITION_SUPERSESSION','认知修正链包含不存在的记录',{record:id,target:next});
  }
  if(cognitionPhase(targetRow)!==COGNITION_PHASE.SUPERSEDED){close(targetId,'后续修正',read(row,'event_ref'));summary.superseded++;}
 }
 for(const [id,row]of records){
  if(cognitionPhase(row)!==COGNITION_PHASE.EVENT||!known(row,'subject_ref')||!known(row,'epistemic_level')||row.values.epistemic_level==='K0')continue;
  const eventRef=read(row,'event_ref');if(!eventRef)continue;const event=engine.record('T_DYN_EVENTS',eventRef);
  if(known(event,'lifecycle_status')&&event.values.lifecycle_status==='已结束'){close(id,'事件结束',eventRef);summary.retained_event++;}
 }
 const present=new Set(),departed=new Map();
 for(const [id,row]of currentPresence(engine).rows){if(!known(row,'entity_ref')||!known(row,'focus_level'))continue;if(row.values.focus_level==='离场索引')departed.set(row.values.entity_ref,{id,row});else present.add(row.values.entity_ref);}
 for(const [id,row]of records){
  if(cognitionPhase(row)!==COGNITION_PHASE.EVENT||!known(row,'subject_ref')||!known(row,'epistemic_level')||row.values.epistemic_level==='K0')continue;
  const departure=departed.get(row.values.subject_ref);if(!departure||present.has(row.values.subject_ref))continue;close(id,'角色离场',read(departure.row,'departure_event_ref'));summary.retained_departure++;
 }
 summary.sequenced=sequenceCognitions(engine);return summary;
}
export function closeEventCognitions(engine,input){
 const id=engine.find('T_DYN_EVENTS',String(input.event_ref??input.event??''));engine.set(['T_DYN_EVENTS',id,'lifecycle_status',[]],'已结束');return {event_ref:id,...synchronizeCognitionLifecycle(engine)};
}
export function departCharacter(engine,input){
 let id=input.presence_ref;if(!id){const scene=input.scene_ref??currentPresence(engine).scene,subject=input.subject_ref??input.entity_ref??input.actor;const matches=currentPresence(engine).rows.filter(([,row])=>known(row,'entity_ref')&&row.values.entity_ref===subject&&(!scene||!known(row,'scene_ref')||row.values.scene_ref===scene));if(matches.length!==1)fail('COGNITION_DEPARTURE','离场站位必须唯一匹配当前人物与场景',{subject_ref:subject,matches:matches.length});id=matches[0][0];}
 const row=engine.record('T_DYN_SCENE_PARTICIPANTS',id),eventRef=input.departure_event_ref??input.event_ref??null;if(eventRef)engine.record('T_DYN_EVENTS',eventRef);engine.set(['T_DYN_SCENE_PARTICIPANTS',id,'focus_level',[]],'离场索引');if(eventRef)engine.set(['T_DYN_SCENE_PARTICIPANTS',id,'departure_event_ref',[]],eventRef);return {presence_ref:id,subject_ref:known(row,'entity_ref')?row.values.entity_ref:null,...synchronizeCognitionLifecycle(engine)};
}
function windowRecord(engine,actor,start,end){
 const id=stableId('offstage-window|'+actor.key+'|'+start+'|'+end),values={subject_ref:actor.entityId??null,actual_progress:'等待',change_operation_ref:engine.activeOperation??'direct',confirmed_results:'',continuation_candidates:windowCandidates,reserved_player_choices:'主控和当前场内人物不在后台时窗内推进',blocked_dependencies:'',visible_timing:'前台待办出现后',contact_channel:'任务与委托'};engine.newRecord('T_SYS_OFFSTAGE_ADVANCES',values,id);
 for(const [field,at,text]of [['legal_window_start',start,'故事刻度 '+start],['legal_window_end',end,engine.clock().text()]]){const timeId=stableId(id+'|'+field);engine.newRecord('M_WORLD_TIME',{owner_table:'T_SYS_OFFSTAGE_ADVANCES',owner_row_uuid:id,owner_field:field,precision:'tick',tick:at,original_text:text,value_state:'known'},timeId);engine.set(['T_SYS_OFFSTAGE_ADVANCES',id,field,[]],timeId);}
 return {id,endTime:stableId(id+'|legal_window_end'),end};
}
function candidateIds(actor,key){
 return {taskId:stableId('offstage-task|'+actor.key+'|'+key),activityId:stableId('offstage-activity|'+actor.key+'|'+key)};
}
function personaCandidate(engine,actor,itemId){
 const key='persona|'+itemId;
 // A dossier can acquire a live entity after its first plan was published.
 if(actor.entityId){
  const fallback={...actor,key:'dossier:'+actor.dossierId,entityId:null};
  if(engine.data.tables[taskTable]?.[candidateIds(fallback,key).taskId]){
   if(engine.data.tables[taskTable][candidateIds(actor,key).taskId])fail('OFFSTAGE_PERSONA_PLAN_CONFLICT','同一计划在档案与实体下各有待办');
   return {actor:fallback,key};
  }
 }
 return {actor,key};
}
function pushPersonaPlans(engine,actor,advance,aliases,onlySlot){
 const current=engine.rows('T_CHAR_DOSSIER')[actor.dossierId].values.persona_dynamics;
 let created=0;
 for(const item of [...current.daily,...current.plans]){
  if(item.status!=='pending'||onlySlot&&item.source!==onlySlot)continue;
  const rule=aliases.get(item.source),candidate=personaCandidate(engine,actor,item.id);
  const elapsed=advance.crossings?.get(item.id);
  const moment=elapsed==null?advance:{...advance,tick:advance.end-elapsed};
  if(pushCandidate(engine,candidate.actor,moment,{
   key:candidate.key,slotKey:item.source,source:personaTaskSource,name:rule?.task_name??item.title,
   transactionName:rule?.transaction_name,category:rule?.task_category??(current.daily.includes(item)?'日常':'个人'),
   goal:rule?.goal??item.title,action:rule?.candidate_action??'等待前台确认是否处理该项日常或计划',
   next_step:rule?.next_step??'结合正文依据结算；完成不自动推断欲望已满足',
   value:item.triggerValue,target:current.threshold
  }))created++;
 }
 return created;
}
function preparePersonaEvent(engine,dossierId,event,dynamics){
 const gauges=event[clockSource]?.gauges??needGauges(engine.data);
 const entityId=event[clockSource]?event[clockSource].entityId:indexCharacterIdentities(engine.data).entityFor(dossierId);
 for(const path of gauges.get(entityId)??[])if(dossierOwns(dynamics,path))
  fail('OFFSTAGE_PERSONA_SOURCE_CONFLICT','同一槽位已有档案与量表两份记录，请先核对来源和关联计划');
 if(event.kind!=='resolve')return;
 const actor={key:entityId?'entity:'+entityId:'dossier:'+dossierId,entityId,dossierId};
 const link=personaCandidate(engine,actor,event.itemId),{taskId,activityId}=candidateIds(link.actor,link.key);
 const task=engine.data.tables[taskTable]?.[taskId],activity=engine.data.tables[activityTable]?.[activityId];
 if(!task&&!activity)return;
 const completed=event.status==='completed',status=completed?'完成':'取消';
 if(task?.values.source!==personaTaskSource||activity?.values.task_ref!==taskId||
    (task.values.responsible_ref??null)!==link.actor.entityId||(activity.values.subject_ref??null)!==link.actor.entityId||
    (task.metadata?.offstage_dossier_ref??null)!==(link.actor.entityId?null:dossierId)||
    !openTask(task)&&task.values.status!==status||!['等待','进行',status].includes(activity.values.status))
  fail('OFFSTAGE_PERSONA_PLAN_CONFLICT','计划与已发布的待办或活动不一致');
 return ()=>{
  if(openTask(task))engine.set([taskTable,taskId,'status',[]],status);
  if(activity.values.status!==status){
   if(completed){
    engine.set([activityTable,activityId,'progress',[]],100);
    routineTime(engine,activityId,'advanced_to',engine.clock().ordinal());
   }
   engine.set([activityTable,activityId,'status',[]],status);
  }
 };
}
function pushCandidate(engine,actor,advance,{key,name,transactionName=name,category='个人',goal,action,next_step,value,target,source,routine=false,slotKey=null}){
 const {taskId,activityId}=candidateIds(actor,key);let created=false;
 if(source===personaTaskSource&&engine.rows(taskTable)[taskId]&&engine.rows(activityTable)[activityId])return false;
 if(!engine.rows('T_DYN_TASKS')[taskId]){
  engine.newRecord('T_DYN_TASKS',{name,source,publisher_ref:actor.entityId??null,responsible_ref:actor.entityId??null,category,goal,next_step,progress_current:value,progress_target:target,status:'发布'},taskId);
  engine.record('T_DYN_TASKS',taskId).metadata.offstage_slot_task=true;
  if(slotKey)engine.record('T_DYN_TASKS',taskId).metadata.offstage_slot_key=slotKey;
  if(routine)engine.record('T_DYN_TASKS',taskId).metadata.offstage_routine=true;
  if(!actor.entityId&&actor.dossierId)engine.record('T_DYN_TASKS',taskId).metadata.offstage_dossier_ref=actor.dossierId;
  created=true;
 }
 if(!engine.rows('T_DYN_ACTIVITIES_LIFELINES')[activityId]){
  engine.newRecord('T_DYN_ACTIVITIES_LIFELINES',{name:transactionName,subject_ref:actor.entityId??null,goal,action,next_step,progress:0,status:'等待',task_ref:taskId,advance_evidence:'槽位达到已登记推送规则；这是待确认候选，不是已发生事件'},activityId);
  engine.record('T_DYN_ACTIVITIES_LIFELINES',activityId).metadata.offstage_slot_task=true;
 }
 if(advance.tick!=null&&advance.tick!==advance.end)routineTime(engine,activityId,'advanced_to',advance.tick);
 else if(advance.endTime)engine.set(['T_DYN_ACTIVITIES_LIFELINES',activityId,'advanced_to',[]],advance.endTime);
 if(advance.id)engine.set(['T_SYS_OFFSTAGE_ADVANCES',advance.id,'activity_ref',[]],activityId);
 return created;
}
function gaugeFor(engine,actor,rule){
 const v=rule.values,gaugeId=stableId('offstage-gauge|'+rule.id+'|'+actor.key);let row=engine.rows('T_DYN_ENTITY_GAUGES')[gaugeId];
 if(!row){
  if(v.initial_value==null)return null;
  engine.newRecord('T_DYN_ENTITY_GAUGES',{name:v.name,entity_id:actor.entityId,field_key:v.slot_key,value:v.initial_value,minimum:v.minimum,maximum:v.maximum,validity:'有效',change_reason:'对象级场外规则登记的初始值',native_ref:'offstage:'+rule.id},gaugeId);
  row=engine.record('T_DYN_ENTITY_GAUGES',gaugeId);
  row.metadata.offstage={rule_id:rule.id,armed:true,cycle:0};
 }
 if(row.values.entity_id!==actor.entityId||row.metadata?.offstage?.rule_id&&row.metadata.offstage.rule_id!==rule.id)fail('OFFSTAGE_GAUGE_IDENTITY','数值槽稳定坐标与对象规则不一致');
 return known(row,'value')&&Number.isFinite(row.values.value)?{id:gaugeId,row}:null;
}
function gaugePath(row,v,rate,period){
 return ratePath({value:row.values.value,carry:row.metadata?.offstage?.amount,rate,period,minimum:v.minimum,maximum:v.maximum});
}
function changeGauge(engine,actor,rule,gauge,{delta,reason,advance,window}){
 const v=rule.values,before=gauge.row.values.value,minutes=window?.minutes??1;
 const rate=window?v.rate_per_hour:delta,path=gaugePath(gauge.row,v,rate,window?.hourMinutes??1);
 const amount=path.at(minutes),after=amount.value;
 const meta=gauge.row.metadata.offstage??={rule_id:rule.id,armed:path.start.compare(v.threshold)<0n,cycle:0};
 if(after!==before){
  engine.set(['T_DYN_ENTITY_GAUGES',gauge.id,'value',[]],after);
  engine.set(['T_DYN_ENTITY_GAUGES',gauge.id,'change_reason',[]],typeof reason==='function'?reason():reason);
 }
 const carry=amount.carry();
 if(carry)meta.amount=carry;else delete meta.amount;
 if(path.start.compare(v.release)<=0n||amount.compare(v.release)<=0n)meta.armed=true;
 const cycle=meta.cycle??0;
 const currentTask=cycle&&engine.rows('T_DYN_TASKS')[candidateIds(actor,rule.id+'|'+cycle).taskId];
 const pending=openTask(currentTask);
 let pushed=false;
 if(rate>0&&amount.compare(v.threshold)>=0n&&meta.armed!==false&&!pending){
  const elapsed=window?path.firstAtOrAbove(v.threshold):1;
  if(window)advance={...advance,tick:window.start+elapsed};
  meta.cycle=cycle+1;
  pushed=pushCandidate(engine,actor,advance,{key:rule.id+'|'+meta.cycle,name:v.task_name,transactionName:v.transaction_name,category:v.routine?'日常':v.task_category,goal:v.goal,action:v.candidate_action,next_step:v.next_step,value:path.at(elapsed).value,target:v.threshold,source:gaugeTaskSource,routine:!!v.routine,slotKey:v.slot_key});
  meta.armed=false;
 }
 return {before,after,pushed};
}
function advanceGauge(engine,actor,rule,hourMinutes,advance,start,end){
 const gauge=gaugeFor(engine,actor,rule);if(!gauge)return 'unknown';
 const result=changeGauge(engine,actor,rule,gauge,{window:{start,minutes:end-start,hourMinutes},reason:()=> '合法场外时窗 '+start+'→'+end+'；'+engine.clock().text(),advance});
 return result.pushed?'pushed':result.after===result.before?'unchanged':'changed';
}
const taskTable='T_DYN_TASKS',activityTable='T_DYN_ACTIVITIES_LIFELINES';
function routineCandidates(engine,actor,gauges){
 return gauges.flatMap(({rule,gauge})=>{
  const cycle=gauge?.row.metadata?.offstage?.cycle;
  if(!cycle||!rule.values.routine)return [];
  const ids=candidateIds(actor,rule.id+'|'+cycle),task=engine.rows(taskTable)[ids.taskId],activity=engine.rows(activityTable)[ids.activityId];
  if(!activity||!openTask(task))return [];
  if(!activity.metadata?.offstage_run&&gaugePath(gauge.row,rule.values,0).start.compare(rule.values.release)<=0n){
   engine.set([taskTable,ids.taskId,'status',[]],'取消');
   engine.set([activityTable,ids.activityId,'status',[]],'取消');
   return [];
  }
  return [{...ids,rule,activity,task}];
 });
}
export function routineTime(engine,id,field,tick){
 const time=stableId(id+'|'+field+'|'+tick);
 if(!engine.rows('M_WORLD_TIME')[time])engine.newRecord('M_WORLD_TIME',{owner_table:activityTable,owner_row_uuid:id,owner_field:field,precision:'tick',tick,original_text:'故事刻度 '+tick,value_state:'known'},time);
 engine.set([activityTable,id,field,[]],time);
 return time;
}
function timeToRoutine(actor,gauges,engine,hourMinutes){
 let next=Infinity;
 for(const {gauge,rule}of gauges){
  if(!gauge||!rule.values.routine||rule.values.rate_per_hour<=0)continue;
  const meta=gauge.row.metadata.offstage;
  if(meta?.armed===false&&gaugePath(gauge.row,rule.values,0).start.compare(rule.values.release)>0n)continue;
  const cycle=meta?.cycle??0,ids=candidateIds(actor,rule.id+'|'+cycle);
  if(cycle&&openTask(engine.rows(taskTable)[ids.taskId]))continue;
  const path=gaugePath(gauge.row,rule.values,rule.values.rate_per_hour,hourMinutes);
  next=Math.min(next,path.firstAtOrAbove(rule.values.threshold));
 }
 return next;
}
function runActorRoutines(engine,actor,rules,advance,start,end,summary,gates){
 const gauges=rules.map(rule=>({rule,gauge:gaugeFor(engine,actor,rule)}));
 summary.unknown_slots+=gauges.filter(entry=>!entry.gauge).length;
 const bySlot=new Map(gauges.map(entry=>[entry.rule.values.slot_key,entry]));
 const hourMinutes=engine.clock().c.hour_minutes;
 const apply=({rule,gauge},change)=>{
  const result=changeGauge(engine,actor,rule,gauge,change);
  if(result.before!==result.after)summary.gauge_changes++;
  if(result.pushed)summary.tasks_created++;
 };
 for(let at=start;at<end;){
  const candidates=routineCandidates(engine,actor,gauges);
  let current=candidates.find(entry=>read(entry.activity,'status')==='进行');
  if(!current)current=candidates.sort((a,b)=>b.rule.values.routine.priority-a.rule.values.routine.priority||a.taskId.localeCompare(b.taskId))[0];
  let run=current?.activity.metadata.offstage_run;
  if(current&&!run){
   const routine=current.rule.values.routine;
   run=current.activity.metadata.offstage_run={...clone(routine),worked:0,last_tick:at};
   engine.set([taskTable,current.taskId,'status',[]],'进行');
   engine.set([activityTable,current.activityId,'status',[]],'进行');
   routineTime(engine,current.activityId,'start_time',at);
   routineTime(engine,current.activityId,'expected_end',at+run.minutes);
   summary.routines_started++;
  }else if(run&&run.last_tick!==at)routineTime(engine,current.activityId,'expected_end',at+run.minutes-run.worked);
  if(run&&!read(current.task,'accept_evidence')){
   const started=engine.rows('M_WORLD_TIME')[read(current.activity,'start_time')];
   const timing=known(started,'tick')?'，起于故事刻度 '+started.values.tick:'';
   engine.set([taskTable,current.taskId,'accept_evidence',[]],'已登记的场外日常「'+current.rule.values.name+'」开始执行，工时 '+run.minutes+' 分钟'+timing+'。');
  }
  const minutes=Math.min(end-at,timeToRoutine(actor,gauges,engine,hourMinutes),run?run.minutes-run.worked:Infinity);
  if(!Number.isFinite(minutes)||minutes<=0)fail('OFFSTAGE_ROUTINE_PROGRESS','日常结算未推进故事时间');
  for(const entry of gauges)if(entry.gauge&&entry.rule.values.rate_per_hour)apply(entry,{window:{start:at,minutes,hourMinutes},reason:'合法场外时窗',advance});
  at+=minutes;
  if(!run)continue;
  run.worked+=minutes;run.last_tick=at;
  if(run.worked<run.minutes)continue;
  const completionTime=routineTime(engine,current.activityId,'advanced_to',at),prior=engine.historyContext;
  engine.historyContext={...prior,kind:'offstage-routine',reason:'日常已完成',storyTime:completionTime};
  try{
   engine.set([taskTable,current.taskId,'status',[]],'完成');
   engine.set([activityTable,current.activityId,'progress',[]],100);
   engine.set([activityTable,current.activityId,'status',[]],'完成');
   for(const [slot,delta]of Object.entries(run.effects)){
    if(!physiologySlotEnabled(gates,slot))continue;
    const target=bySlot.get(slot);
    if(target?.gauge)apply(target,{delta,reason:'已完成日常的数值结果',advance:{endTime:completionTime}});
    else summary.routine_unknown_effects++;
   }
   summary.routines_completed++;
  }finally{engine.historyContext=prior;}
 }
}
export function applyOffstageDelta(engine,input){
 if(!engine.rows('T_SYS_ENTITIES')[input.subject_ref])fail('OFFSTAGE_DELTA_SUBJECT','场外槽位主体不存在');
 const actor={key:'entity:'+input.subject_ref,entityId:input.subject_ref};
 if(typeof input.evidence!=='string'||!input.evidence.trim())fail('OFFSTAGE_DELTA_EVIDENCE','槽位变化需要独立正文或事件依据');finite(input.delta,'槽位变化量');
 const gates=worldPhysiologyGates(engine.data),selectedSlot=input.rule_id?engine.rows(OFFSTAGE_RULES)[input.rule_id]?.values.slot_key:null;
 if(!physiologySlotEnabled(gates,input.slot_key??selectedSlot))fail('OFFSTAGE_FEATURE_DISABLED','当前世界未启用该生理模块');
 const rules=ruleRows(engine.data,gates).filter(([id,row])=>row.values.subject_ref===input.subject_ref&&(!input.rule_id||id===input.rule_id)&&(!input.slot_key||row.values.slot_key===input.slot_key));if(rules.length!==1)fail('OFFSTAGE_DELTA_RULE','需要唯一匹配的对象专属槽位规则');
 const [id,row]=rules[0],rule={id,...row},slot=row.values.slot_key,gaugeId=stableId('offstage-gauge|'+id+'|'+actor.key),priorGauge=engine.rows('T_DYN_ENTITY_GAUGES')[gaugeId];
 actor.dossierId=indexCharacterIdentities(engine.data).dossierFor(actor.entityId);
 const dynamics=engine.data.tables.T_CHAR_DOSSIER?.[actor.dossierId]?.values.persona_dynamics;
 const {aliases}=personaRules(dynamics,[rule]),persona=aliases.has(slot),before=dynamics?.values?.[slot];
 if(persona?!Number.isFinite(before):priorGauge?!known(priorGauge,'value')||!Number.isFinite(priorGauge.values.value):rule.values.initial_value==null)
  fail('OFFSTAGE_DELTA_UNKNOWN','未知槽位不能以零代替');
 let event=null;if(input.event_ref)event=engine.record('T_DYN_EVENTS',input.event_ref);const scopeTime=engine.data.runtime.scope.story_time;let storyTime=event?.values.story_time??(scopeTime&&engine.rows('M_WORLD_TIME')[scopeTime]?scopeTime:null),createdTime=null;
 if(!storyTime){
  createdTime=stableId('offstage-delta-time|'+engine.activeOperation+'|'+gaugeId);storyTime=createdTime;
  const owner=persona?{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:actor.dossierId,owner_field:'persona_dynamics'}:
   {owner_table:'T_DYN_ENTITY_GAUGES',owner_row_uuid:gaugeId,owner_field:'effective_from'};
  engine.newRecord('M_WORLD_TIME',{...owner,precision:'tick',tick:engine.clock().ordinal(),original_text:engine.clock().text(),value_state:'known'},createdTime);
 }
 const prior=engine.historyContext;engine.historyContext={...prior,kind:'offstage-delta',reason:input.evidence,eventRef:input.event_ref,storyTime};
 try{
  if(persona){
   const eventId=stableId('offstage-persona|'+engine.activeOperation+'|'+gaugeId+'|'+(dynamics.events?.length??0));
   applyPersonaEvent(engine,actor.dossierId,{id:eventId,kind:'delta',deltas:{[slot]:input.delta},[clockSource]:{entityId:actor.entityId}});
   const pushed=pushPersonaPlans(engine,actor,{endTime:storyTime},aliases,slot)>0;
   return {before,after:engine.rows('T_CHAR_DOSSIER')[actor.dossierId].values.persona_dynamics.values[slot],pushed};
  }
  const gauge=gaugeFor(engine,actor,rule);
  const result=changeGauge(engine,actor,rule,gauge,{delta:input.delta,reason:input.evidence,advance:{endTime:storyTime}});
  if(createdTime)engine.set(['T_DYN_ENTITY_GAUGES',gaugeId,'effective_from',[]],createdTime);
  if(input.event_ref)engine.set(['T_DYN_ENTITY_GAUGES',gaugeId,'anchor_event_ref',[]],input.event_ref);
  return result;
 }finally{engine.historyContext=prior;}
}
export function advanceOffstage(engine,start,end){
 if(end<start)fail('OFFSTAGE_TIME_REVERSE','场外时间回退须恢复对应楼层存档');const summary={actors:0,skipped_player:0,skipped_present:0,windows:0,persona_ticks:0,gauge_changes:0,tasks_created:0,unknown_slots:0,routines_started:0,routines_completed:0,routine_unknown_effects:0,cognition:null};if(end===start)return summary;
 const cognition=synchronizeCognitionLifecycle(engine);summary.cognition=cognition;
 const excluded=exclusions(engine),hourMinutes=engine.clock().c.hour_minutes,hours=(end-start)/hourMinutes,gates=worldPhysiologyGates(engine.data),rules=ruleRows(engine.data,gates),gauges=needGauges(engine.data);
 summary.physiology=advancePhysiologyClocks(engine,end-start,gates);
 for(const actor of actors(engine)){summary.actors++;if(excluded.players.has(actor.entityId)||excluded.players.has(actor.dossierId)){summary.skipped_player++;continue;}if(actor.entityId&&excluded.present.has(actor.entityId)){summary.skipped_present++;continue;}
  const dossier=actor.dossierId?engine.rows('T_CHAR_DOSSIER')[actor.dossierId]:null,dynamics=dossier?.values.persona_dynamics;
  const {aliases,independent:applicable}=personaRules(dynamics,rulesFor(actor,rules));
  if(!applicable.length&&!dynamics)continue;
  const advance=windowRecord(engine,actor,start,end),prior=engine.historyContext;engine.historyContext={...prior,kind:'offstage',reason:'合法时窗内后台自推进',storyTime:advance.endTime};summary.windows++;
  try{
   if(dynamics){
    advance.crossings=new Map();
    applyPersonaEvent(engine,actor.dossierId,{id:`tisya-world-clock:${start}:${end}`,kind:'tick',hours,[clockSource]:{gauges,entityId:actor.entityId}},
     {minutes:end-start,hourMinutes,crossings:advance.crossings});
    summary.persona_ticks++;
    for(const path of aliases.keys())if(!Number.isFinite(dynamics.values?.[path]))summary.unknown_slots++;
    summary.tasks_created+=pushPersonaPlans(engine,actor,advance,aliases);
   }
   if(actor.entityId&&!engine.timeline?.busy?.(actor.entityId)&&applicable.some(rule=>rule.values.routine))runActorRoutines(engine,actor,applicable,advance,start,end,summary,gates);
   else for(const rule of applicable){const result=advanceGauge(engine,actor,rule,hourMinutes,advance,start,end);if(result==='unknown')summary.unknown_slots++;else if(result==='changed')summary.gauge_changes++;else if(result==='pushed'){summary.gauge_changes++;summary.tasks_created++;}}
  }finally{engine.historyContext=prior;}
 }
 return summary;
}
export function installOffstage(engine){
 engine.offstageContext??={};
 engine.offstageContext.preparePersonaEvent=(...args)=>preparePersonaEvent(engine,...args);
 extendOffstageSchema(engine.data);engine.operators.OFFSTAGE_RULE_REGISTER=context=>registerOffstageRule(engine,{...context,subject_ref:context.subject_ref??context.actor});engine.operators.OFFSTAGE_DELTA=context=>applyOffstageDelta(engine,{...context,subject_ref:context.subject_ref??context.actor});
 engine.operators.COGNITION_SETTLE=()=>synchronizeCognitionLifecycle(engine);engine.operators.EVENT_CLOSE=context=>closeEventCognitions(engine,context);engine.operators.CHARACTER_DEPART=context=>departCharacter(engine,context);
}
export function offstageDiagnostics(state){
 const rows=state.tables??{},count=(table,predicate)=>Object.values(rows[table]??{}).filter(predicate).length;
 const personaTasks=count(taskTable,row=>row.values?.source===personaTaskSource);
 const personaClosed=count(taskTable,row=>row.values?.source===personaTaskSource&&['完成','取消'].includes(row.values.status));
 let conflicts=0;
 const gauges=needGauges(state);
 if(gauges.size)try{
  const identities=indexCharacterIdentities(state);
  for(const [entity,slots] of gauges){
   const dossier=rows.T_CHAR_DOSSIER?.[identities.dossierFor(entity)];
   for(const path of slots)if(dossierOwns(dossier?.values.persona_dynamics,path))conflicts++;
  }
 }catch(error){
  if(error.code!=='CHARACTER_IDENTITY_AMBIGUOUS')throw error;
  conflicts++;
 }
 return {
  ...(personaTasks||conflicts?{persona_tasks:personaTasks,persona_closed:personaClosed,persona_conflicts:conflicts}:{}),
  rules:count(OFFSTAGE_RULES,row=>row.values?.enabled===true),
  gauges:count('T_DYN_ENTITY_GAUGES',slotGauge),
  pending_tasks:count('T_DYN_TASKS',row=>openTask(row)&&slotTask(row)),
  candidate_activities:count('T_DYN_ACTIVITIES_LIFELINES',row=>row.values?.status==='等待'&&slotTask(rows.T_DYN_TASKS?.[row.values.task_ref])),
  routines_running:count('T_DYN_TASKS',row=>row.metadata?.offstage_routine===true&&read(row,'status')==='进行'),
  routines_completed:count('T_DYN_TASKS',row=>row.metadata?.offstage_routine===true&&read(row,'status')==='完成'),
  windows:Object.keys(rows.T_SYS_OFFSTAGE_ADVANCES??{}).length
 };
}

// The reader sees a registered gauge and the activity filter can use its
// threshold even if the only value lives in a dossier. No mirror row, new
// clock or plan is created. A caller can restrict the scan to one actor.
export function projectOffstageSlots(state,{owner,paths,personaPaths}={}){
 const {scope,filter,meta}=readerAccess({state}),gates=worldPhysiologyGates(state);
 const tables=state.tables??{},results={gauges:[],persona:new Map()},stored=new Map();
 const selected=path=>(!paths||paths.has(path))&&physiologySlotEnabled(gates,path);
 const visible=(table,id)=>{
  const row=tables[table]?.[id];
  return row&&matrixRecordVisible(state,table,id,scope,meta)&&filter(table,id,row);
 };
 const table='T_DYN_ENTITY_GAUGES';
 for(const [id,raw] of Object.entries(tables[table]??{})){
  const entityId=read(raw,'entity_id'),slot=read(raw,'field_key');
  if(owner!=null&&entityId!==owner||!selected(slot))continue;
  if(needs.has(slot)&&(slotGauge(raw)||read(raw,'validity')==='有效')&&matrixRecordVisible(state,table,id,scope,meta)){
   if(!stored.has(entityId))stored.set(entityId,new Set());
   stored.get(entityId).add(slot);
  }
  const row=visible(table,id);
  if(!row||!row.values.field_key||!own(row.values,'value')||entityId&&!row.values.entity_id)continue;
  const {name,minimum,maximum,change_reason:reason}=row.values;
  results.gauges.push({id,entityId,name:name??slot,slot,value:read(row,'value'),minimum,maximum,validity:read(row,'validity'),reason});
 }
 const rules=ruleRows(state,gates,meta).filter(([,r])=>needs.has(r.values.slot_key)&&selected(r.values.slot_key));
 if(!rules.length&&!(owner&&personaPaths?.size))return results;
 const field=state.schema?.T_CHAR_DOSSIER?.fields?.find(f=>f.key==='persona_dynamics');
 if(!field)return results;
 const identities=indexCharacterIdentities(state);
 for(const entityId of owner==null?Object.keys(tables.T_SYS_ENTITIES??{}):[owner]){
  const entity=visible('T_SYS_ENTITIES',entityId);
  if(!entity)continue;
  const dossierId=identities.dossierFor(entityId);
  if(!dossierId)continue;
  if(owner)results.dossier=dossierId;
  const dossier=visible('T_CHAR_DOSSIER',dossierId);
  if(!dossier||!matrixFieldVisible(field,dossier,scope,'T_CHAR_DOSSIER',state,dossierId))continue;
  const dynamic=read(dossier,'persona_dynamics');
  if(!dynamic)continue;
  if(owner)for(const path of personaPaths??[]){
   if(!needs.has(path)||!physiologySlotEnabled(gates,path))continue;
   const value=dynamic.values?.[path];
   if(!Number.isFinite(value))continue;
   const items=path.startsWith('instincts.')?dynamic.daily:dynamic.plans;
   const open=items?.filter(x=>x.source===path&&x.status==='pending').map(x=>x.id)??[];
   results.persona.set(path,{value,open,threshold:dynamic.threshold??defaultThreshold});
  }
  const actor={entityId,kind:actorKind(entity.values.kind)??'character'};
  for(const rule of rulesFor(actor,rules)){
   const slot=rule.values.slot_key;
   if(!dossierOwns(dynamic,slot)||stored.get(entityId)?.has(slot))continue;
   const row=visible(OFFSTAGE_RULES,rule.id);
   if(!row||row.values.slot_key!==slot||!row.values.name||!row.values.enabled)continue;
   const value=dynamic.values?.[slot];
   if(!Number.isFinite(value))continue;
   const {aliases}=personaRules(dynamic,[rule]);
   if(!aliases.has(slot))continue;
   const {name,minimum,maximum}=row.values;
   results.gauges.push({ruleId:rule.id,entityId,dossierId,name,slot,value,minimum,maximum,validity:'有效'});
  }
 }
 return results;
}

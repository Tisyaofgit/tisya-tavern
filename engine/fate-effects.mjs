import {advanceOffstage,applyOffstageDelta,installOffstage,offstageDiagnostics} from './offstage-life.mjs';

export const FATE_FIELD_ALIASES=Object.freeze({
 'needs.food':['饥饿','进食欲','营养需求'],
 'needs.sleep':['困倦','睡眠欲','休息需求'],
 'needs.toilet':['排泄欲','便意','尿意'],
 'desire.lust':['重欲','贪色','情欲'],
 'desire.possess':['占有欲','独占欲','依恋占有'],
 'social.user':['亲近 user','寻找 user','依恋'],
 'social.target':['靠近互动对象','接触欲','互动欲'],
 'cognition.rationality':['理性','理智','理性值'],
 'conflict.hatred':['仇恨','敌意','仇恨度']
});
const EFFECTS=Object.freeze({
 'nsfw.erotic_push_pull':[['desire.lust',1]],
 'genre.food':[['needs.food',1]],
 'dynamic.mutual_approach':[['social.target',1]],
 'dynamic.love_hate':[['conflict.hatred',1]],
 'dynamic.protective_bias':[['social.user',1]],
 'dynamic.possessive':[['desire.possess',1]],
 'dynamic.suppressed_possessiveness':[['desire.possess',1]],
 'dynamic.jealousy':[['desire.possess',1]],
 'dynamic.cold_control':[['cognition.rationality',1]],
 'dynamic.gentle_coaxing':[['social.user',1]],
 'dynamic.earnest_younger_pursuit':[['social.target',1]],
 'dynamic.touch_starved_thaw':[['desire.lust',1]],
 'dynamic.direct':[['desire.lust',1]],
 'dynamic.polite_surface_indulgence':[['desire.lust',1]],
 'dynamic.tsundere_actions':[['conflict.hatred',1]],
 'dynamic.restrained_vulnerability':[['cognition.rationality',1]],
 'dynamic.dotingly':[['social.user',1]],
 'dynamic.power_play':[['conflict.hatred',1]],
 'dynamic.cat_mouse':[['conflict.hatred',1]],
 'dynamic.control_reversal':[['conflict.hatred',1]],
 'dynamic.tacit_teamwork':[['cognition.rationality',1]],
 'dynamic.cold_war':[['conflict.hatred',1]],
 'dynamic.reconciliation':[['conflict.hatred',-1]]
});
export const FATE_TASK_PRESETS=Object.freeze({
 'needs.food':{name:'按点吃饭',transaction_name:'补充营养与进食',goal:'根据饥饿槽安排进食，不以槽值代替已发生的进食',candidate_action:'到饭点先吃饭，核对当前场景是否允许及食物来源',next_step:'进食后按实际结果回填饥饿槽',threshold:6,rate_per_hour:1},
 'needs.sleep':{name:'安排睡眠与休息',transaction_name:'睡眠与恢复',goal:'根据困倦槽安排休息，不以槽值代替已发生的睡眠',candidate_action:'寻找安全地点休息，核对当前事件是否允许',next_step:'休息后按实际恢复量回填困倦槽',threshold:8,rate_per_hour:1},
 'needs.toilet':{name:'处理排泄与清洁',transaction_name:'排泄与清洁',goal:'根据排泄欲槽安排如厕与清洁，不以槽值代替已发生的排泄',candidate_action:'寻找合适地点处理排泄与清洁，注意隐私与场合',next_step:'完成后按实际缓解量回填排泄欲槽',threshold:6,rate_per_hour:1},
 'desire.lust':{name:'处理欲望与亲密需求',transaction_name:'亲密与欲望管理',goal:'根据欲望槽决定是否安排私密互动，不强迫任何角色',candidate_action:'评估双方意愿、场合与边界后选择私密互动或降温',next_step:'按实际互动与降温结果回填欲望槽',threshold:10,rate_per_hour:1},
 'desire.possess':{name:'确认占有欲与关系边界',transaction_name:'占有与边界确认',goal:'根据占有欲槽处理依恋与边界，不将占有等同于同意',candidate_action:'与对方确认关系和接触边界，必要时选择克制与降温',next_step:'按实际沟通结果回填占有欲槽',threshold:8,rate_per_hour:1},
 'social.user':{name:'主动寻找 user',transaction_name:'寻找 user 互动',goal:'根据亲近 user 槽寻找 user 或回应其最近动态',candidate_action:'查看 user 当前位置与最近互动，主动发起自然接触',next_step:'按实际接触结果回填亲近槽',threshold:6,rate_per_hour:1},
 'social.target':{name:'寻找最近互动对象',transaction_name:'寻找当前互动对象',goal:'根据接触欲槽寻找最近互动对象，避免凭空生成新人物',candidate_action:'优先核对当前互动对象与最近联系人，再决定是否主动接触',next_step:'按实际互动结果回填接触欲槽',threshold:6,rate_per_hour:1},
 'cognition.rationality':{name:'复核事实与冷静决策',transaction_name:'理性复核与判断',goal:'根据理性槽安排事实核对与冷静判断',candidate_action:'先检查证据、风险和当前目标，再决定是否继续行动',next_step:'按复核结果回填理性槽',threshold:8,rate_per_hour:1},
 'conflict.hatred':{name:'处理敌意与冲突',transaction_name:'敌意与冲突处理',goal:'根据仇恨度槽处理冲突、和解或升级，不默认强制战斗',candidate_action:'核对敌意来源与双方边界，选择降温、交涉或正当防卫',next_step:'按实际冲突结果回填仇恨度槽',threshold:8,rate_per_hour:1}
});
export function fateFieldLabel(field,labels={}){return labels[field]??FATE_FIELD_ALIASES[field]?.[0]??field;}
export function fateEffectLibrary(builtin={}){
 const tags=Array.isArray(builtin.tags)?builtin.tags:[];
 return {format:'tisya.fate-effects/1',tags:tags.map(tag=>({id:tag.id,label:tag.label,enabled:tag.status!=='disabled',effects:(EFFECTS[tag.id]??[]).map(([field,delta])=>({field,delta}))}))};
}
export function fateEffectChanges(library,selectedIds=null){
 const enabled=new Set(selectedIds),out=new Map();
 for(const tag of library.tags??[]){
  if(tag.enabled===false||enabled.size&&!enabled.has(tag.id))continue;
  for(const effect of tag.effects??[]){
   if(!FATE_FIELD_ALIASES[effect.field]||!Number.isFinite(effect.delta)||effect.delta===0)continue;
   const current=out.get(effect.field)??{field:effect.field,delta:0,sources:[]};current.delta+=effect.delta;current.sources.push({tag:tag.id,label:tag.label,delta:effect.delta});out.set(effect.field,current);
  }
 }
 return [...out.values()].sort((a,b)=>a.field.localeCompare(b.field));
}
export function installFateEffects(engine,{worldRef='GLOBAL',subjectRef=null,labels={}}={}){
 installOffstage(engine);engine.fateLabels={...(engine.fateLabels??{}),...labels};
 for(const [field,preset] of Object.entries(FATE_TASK_PRESETS)){
  const {threshold,rate_per_hour,...values}=preset;
  engine.action('OFFSTAGE_RULE_REGISTER',{world_ref:worldRef,subject_ref:subjectRef,subject_kind:subjectRef?'character':'all',dimension_group:'custom',slot_key:field,initial_value:0,minimum:0,maximum:Math.max(100,threshold*4),threshold,release:0,rate_per_hour,enabled:true,...values});
 }
 return {rules:Object.keys(FATE_TASK_PRESETS).length,diagnostics:offstageDiagnostics(engine.data)};
}
export function applyFateTagEffects(engine,library,selectedIds=null,{evidence='启用标签的数值联动',subjectRef=null}={}){
 const results=[];
 for(const change of fateEffectChanges(library,selectedIds))results.push({...change,result:engine.action('OFFSTAGE_DELTA',{subject_ref:subjectRef,slot_key:change.field,delta:change.delta,evidence:change.evidence??evidence})});
 return results;
}
export function fateEffectPrompt({library,state,labels={},selectedIds=null}){
 const changes=fateEffectChanges(library,selectedIds),lines=changes.map(change=>{
  const label=fateFieldLabel(change.field,labels),preset=FATE_TASK_PRESETS[change.field];
  return `${label}：每回合 ${change.delta>0?'+':''}${change.delta}；达到 ${preset.threshold} 推送「${preset.name}」；${preset.candidate_action}`;
 });
 if(!lines.length)return '';
 return '[FATE.EFFECTS]\n'+lines.join('\n')+'\n槽位只提供待办增量，不代表事件已发生；按实际结果结算与回填。标签、字段别名不重复注入。\n[/FATE.EFFECTS]';
}

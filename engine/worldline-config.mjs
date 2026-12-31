import {nightScope,hasStoryMacro,storyMacros,columnSeed} from './extension-topics.mjs';
import {clone,fail} from './common.mjs';
import {normalizeJourneyStatusProfile,DEFAULT_JOURNEY_PROFILE} from './journey-status.mjs';
import {DEFAULT_THEATER,normalizeTheater,theaterPrompt} from './theater.mjs';
import {isPhysiologyGate} from './physiology-features.mjs';

export const isExtraKey=key=>typeof key==='string'&&/^[\p{L}\p{N}_][\p{L}\p{N}_.:/-]{0,199}$/u.test(key)&&!['__proto__','constructor','prototype'].includes(key);
export function extraLocation(positions,tag){
 const value=positions&&Object.hasOwn(positions,tag)?positions[tag]:Object.hasOwn(DEFAULT_EXTRA_PLACEMENT,tag)?DEFAULT_EXTRA_PLACEMENT[tag]:'ball';
 return value==='ball'||value==='floor'?value:null;
}
// A source is a preset, not a separate presentation. Each kind owns one location.
export const EXTRA_PANELS=Object.freeze({
 forum:{name:'论坛',entry:'forum',location:'ball',hint:'讨论区与发帖规则'},
 danmaku:{name:'弹幕',entry:'danmaku',location:'ball',hint:'观众与发言方式'},
 theater:{name:'小剧场',entry:'theater',location:'ball',hint:'出场人物与剧本'},
 letter:{name:'旅途信箱',entry:'mail',location:'ball',hint:'收信与投递'},
 phone:{name:'手机',location:'ball'}
});
export const DEFAULT_EXTRA_PLACEMENT=Object.freeze(Object.fromEntries(Object.entries(EXTRA_PANELS).map(([tag,row])=>[tag,row.location])));
export const WORLDLINE_TABLE='T_PREF_WORLDLINE';
export const WORLDLINE_RECORD='worldline:current';
export const WORLDLINE_SCHEMA=Object.freeze({id:WORLDLINE_TABLE,label:'世界线与角色配置',fields:Object.freeze([
 {key:'row_uuid',label:'稳定记录ID',type:'ID',required:true,read_only:true},
 {key:'worldline_ref',label:'世界线引用',type:'TEXT',required:false},
 {key:'archive_ref',label:'历史存档书',type:'TEXT',required:false},
 {key:'opening_ref',label:'开局历史锚',type:'TEXT',required:false},
 {key:'user_ref',label:'用户实体',type:'REF',ref:'T_SYS_ENTITIES',required:false},
 {key:'interaction_target_ref',label:'当前互动对象',type:'REF',ref:'T_SYS_ENTITIES',required:false},
 {key:'focus_character_refs',label:'关注重要角色',type:'JSON',required:false},
 {key:'extra_placement',label:'扩展显示位置',type:'JSON',required:false},
 {key:'theater',label:'扩展区块小剧场',type:'JSON',required:false},
 {key:'feature_gates',label:'世界功能开关',type:'JSON',required:true},
 {key:'role_rules',label:'通用角色规则',type:'JSON',required:true},
 {key:'role_bindings',label:'世界包角色绑定',type:'JSON',required:true},
 {key:'binding_rules',label:'手动字段媒体绑定',type:'JSON',required:true},
 {key:'status_profile',label:'旅程状态栏方案',type:'JSON',required:true},
 {key:'revision',label:'配置修订',type:'INTEGER',required:true},
 {key:'updated_at',label:'更新时间',type:'TEXT',required:true}
])});
const check=(value,code,message)=>{if(!value)fail(code,message);};
const text=(value,label,allowEmpty=false)=>{check(typeof value==='string'&&(allowEmpty||value.trim()),'WORLDLINE_CONFIG',label+'须为文本');return value.trim();};
const ref=(value,label)=>{if(value===undefined||value===null||value==='')return '';return text(value,label);};
const safeId=value=>{const result=text(value,'稳定 ID');check(/^[a-zA-Z0-9_.:\/-]+$/u.test(result),'WORLDLINE_CONFIG','稳定 ID 含未允许字符');return result;};
const presenceValues=new Set(['present','absent','conditional','variant']);

export function defaultWorldlineConfig(){return {format:'tisya.worldline-config/1',worldline_ref:'',archive_ref:'',opening_ref:'',user_ref:'',interaction_target_ref:'',focus_character_refs:[],theater:{...DEFAULT_THEATER},extra_placement:{...DEFAULT_EXTRA_PLACEMENT},feature_gates:{},role_rules:[],role_bindings:{},binding_rules:[],status_profile:clone(DEFAULT_JOURNEY_PROFILE),revision:1};}

export function normalizeWorldlineConfig(input){
 const base=defaultWorldlineConfig(),value=input??base;
 check(value&&typeof value==='object'&&!Array.isArray(value),'WORLDLINE_CONFIG','世界配置须为对象');
 check(Object.keys(value).every(key=>['format','worldline_ref','archive_ref','opening_ref','user_ref','interaction_target_ref','focus_character_refs','theater','extra_placement','feature_gates','role_rules','role_bindings','binding_rules','status_profile','revision'].includes(key)),'WORLDLINE_CONFIG','世界配置包含未登记字段');
 check(value.format===undefined||value.format==='tisya.worldline-config/1','WORLDLINE_CONFIG','世界配置版本不受支持');
 const worldline_ref=ref(value.worldline_ref??base.worldline_ref,'世界线引用');if(worldline_ref)safeId(worldline_ref);const archive_ref=ref(value.archive_ref,'历史存档书'),opening_ref=ref(value.opening_ref,'开局历史锚'),user_ref=ref(value.user_ref,'用户实体'),interaction_target_ref=ref(value.interaction_target_ref,'互动对象');
 const focusRefs=value.focus_character_refs??[];
 check(Array.isArray(focusRefs)&&focusRefs.length<=64,'WORLDLINE_CONFIG','关注角色须为不超过 64 项的数组');
 const focus_character_refs=[...new Set(focusRefs.map(item=>text(item,'关注角色实体')))];
 const theater=normalizeTheater(value.theater);
 const locations=value.extra_placement??{};
 check(typeof locations==='object'&&!Array.isArray(locations)&&Object.keys(locations).filter(key=>!Object.hasOwn(DEFAULT_EXTRA_PLACEMENT,key)).length<=128,'WORLDLINE_EXTRA_PLACEMENT','扩展位置须为字段映射');
 for(const [key,where] of Object.entries(locations))check(isExtraKey(key)&&['floor','ball','off-floor','off-ball'].includes(where),'WORLDLINE_EXTRA_PLACEMENT','扩展字段或位置无效');
 const extra_placement={...DEFAULT_EXTRA_PLACEMENT,...locations};
 const feature_gates=value.feature_gates??{};check(feature_gates&&typeof feature_gates==='object'&&!Array.isArray(feature_gates),'WORLDLINE_CONFIG','功能开关须为对象');
 check(Object.keys(feature_gates).length<=256,'WORLDLINE_CONFIG','功能开关超出 256 项');
 const features={};for(const [key,setting]of Object.entries(feature_gates)){safeId(key);check(typeof setting==='boolean'||!isPhysiologyGate(key)&&typeof setting==='string'&&setting.length<=80,'WORLDLINE_CONFIG','生理开关须为布尔值，其余功能设置支持短枚举');features[key]=setting;}
 const rules=value.role_rules??[];check(Array.isArray(rules)&&rules.length<=256,'WORLDLINE_CONFIG','角色规则须为不超过 256 项的数组');const seen=new Set();
 const role_rules=rules.map(rule=>{
  check(rule&&typeof rule==='object'&&!Array.isArray(rule),'WORLDLINE_CONFIG','角色规则无效');
  check(Object.keys(rule).every(key=>['entity_ref','label','presence','condition_ref','variant_ref','priority'].includes(key)),'WORLDLINE_CONFIG','角色规则包含未登记字段');
  const entity_ref=ref(rule.entity_ref,'角色实体');check(entity_ref,'WORLDLINE_CONFIG','角色规则缺少稳定实体');check(!seen.has(entity_ref),'WORLDLINE_CONFIG','同一角色存在重复规则');seen.add(entity_ref);
  const presence=rule.presence??'present';check(presenceValues.has(presence),'WORLDLINE_CONFIG','角色存在策略未登记');
  const condition_ref=ref(rule.condition_ref,'条件引用'),variant_ref=ref(rule.variant_ref,'变体引用');
  if(presence==='conditional')check(condition_ref,'WORLDLINE_CONFIG','条件角色必须引用规范条件');
  if(presence!=='conditional')check(!condition_ref,'WORLDLINE_CONFIG','非条件角色不能携带条件引用');
  if(presence==='variant')check(variant_ref,'WORLDLINE_CONFIG','变体角色必须指定时间线／造型基态');
  if(presence!=='variant')check(!variant_ref,'WORLDLINE_CONFIG','非变体角色不能携带变体引用');
  check(rule.priority===undefined||Number.isSafeInteger(rule.priority),'WORLDLINE_CONFIG','角色优先级须为整数');
  return {entity_ref,label:ref(rule.label,'角色显示名'),presence,condition_ref,variant_ref,priority:rule.priority??0};
 });
 const role_bindings=value.role_bindings??{};check(role_bindings&&typeof role_bindings==='object'&&!Array.isArray(role_bindings)&&Object.keys(role_bindings).length<=128,'WORLDLINE_CONFIG','世界包角色绑定须为受限对象');const roleBindings={};for(const [role,entity]of Object.entries(role_bindings)){safeId(role);roleBindings[role]=ref(entity,'角色实体绑定');check(roleBindings[role],'WORLDLINE_CONFIG','角色绑定不能是空实体');}
 const bindingRules=value.binding_rules??[];check(Array.isArray(bindingRules)&&bindingRules.length<=512,'WORLDLINE_CONFIG','手动媒体绑定须为不超过 512 项的数组');const bindingIds=new Set(),binding_rules=bindingRules.map(rule=>{
  check(rule&&typeof rule==='object'&&!Array.isArray(rule),'WORLDLINE_CONFIG','手动媒体绑定无效');check(Object.keys(rule).every(key=>['id','role','use','field','operator','value','resource','priority','enabled'].includes(key)),'WORLDLINE_CONFIG','手动媒体绑定包含未登记字段');const ruleId=safeId(rule.id);check(!bindingIds.has(ruleId),'WORLDLINE_CONFIG','手动媒体绑定 ID 重复');bindingIds.add(ruleId);const operator=rule.operator??'equals';check(['equals','min','max'].includes(operator),'WORLDLINE_CONFIG','手动媒体绑定比较方式未登记');check(['string','number','boolean'].includes(typeof rule.value),'WORLDLINE_CONFIG','手动媒体绑定比较值无效');return {id:ruleId,role:safeId(rule.role),use:safeId(rule.use),field:text(rule.field,'已有字段'),operator,value:rule.value,resource:safeId(rule.resource),priority:Number.isSafeInteger(rule.priority)?rule.priority:1000,enabled:rule.enabled!==false};
 });
 const status_profile=normalizeJourneyStatusProfile(value.status_profile??base.status_profile);
 check(Number.isSafeInteger(value.revision??1)&&(value.revision??1)>=1,'WORLDLINE_CONFIG','配置修订须为正整数');
 return {format:'tisya.worldline-config/1',worldline_ref,archive_ref,opening_ref,user_ref,interaction_target_ref,focus_character_refs,theater,extra_placement,feature_gates:features,role_rules,role_bindings:roleBindings,binding_rules,status_profile,revision:value.revision??1};
}

export function worldlineValues(config){const value=normalizeWorldlineConfig(config);return {worldline_ref:value.worldline_ref,archive_ref:value.archive_ref,opening_ref:value.opening_ref,user_ref:value.user_ref,interaction_target_ref:value.interaction_target_ref,focus_character_refs:JSON.stringify(value.focus_character_refs),theater:JSON.stringify(value.theater),extra_placement:JSON.stringify(value.extra_placement),feature_gates:JSON.stringify(value.feature_gates),role_rules:JSON.stringify(value.role_rules),role_bindings:JSON.stringify(value.role_bindings),binding_rules:JSON.stringify(value.binding_rules),status_profile:JSON.stringify(value.status_profile),revision:value.revision,updated_at:new Date().toISOString()};}
export function worldlineFromValues(values){
 if(!values)return defaultWorldlineConfig();
 const parse=(key,fallback)=>{const raw=values[key];if(raw===undefined||raw===null||raw==='')return fallback;if(typeof raw==='string'){try{return JSON.parse(raw);}catch{fail('WORLDLINE_CONFIG','世界配置 JSON 字段无法读取');}}return raw;};
 return normalizeWorldlineConfig({worldline_ref:values.worldline_ref,archive_ref:values.archive_ref,opening_ref:values.opening_ref,user_ref:values.user_ref,interaction_target_ref:values.interaction_target_ref,focus_character_refs:parse('focus_character_refs',[]),theater:parse('theater',DEFAULT_THEATER),extra_placement:parse('extra_placement',{}),feature_gates:parse('feature_gates',{}),role_rules:parse('role_rules',[]),role_bindings:parse('role_bindings',{}),binding_rules:parse('binding_rules',[]),status_profile:parse('status_profile',DEFAULT_JOURNEY_PROFILE),revision:values.revision??1});
}
export function readWorldlineConfig(bundle){return worldlineFromValues(bundle?.state?.tables?.[WORLDLINE_TABLE]?.[WORLDLINE_RECORD]?.values);}
export function worldlineRoleConditions(config){
 const refs=new Set();
 for(const rule of config.role_rules)if(rule.presence==='conditional'&&rule.condition_ref)refs.add(rule.condition_ref);
 return refs;
}

export function projectWorldlineConfig(bundle,{conditionStates={}}={}){
 const state=bundle?.state??bundle,config=readWorldlineConfig({state}),entities=state?.tables?.T_SYS_ENTITIES??{},active=[],excluded=[],conditional=[];
 const entity=ref=>ref?entities[ref]??null:null;
 const user=entity(config.user_ref),interaction=entity(config.interaction_target_ref);
 if(config.user_ref&&!user)fail('WORLDLINE_USER_MISSING','当前用户实体不存在');
 if(config.interaction_target_ref&&!interaction)fail('WORLDLINE_TARGET_MISSING','当前互动对象不存在');
 for(const entityRef of Object.values(config.role_bindings))if(!entities[entityRef])fail('WORLDLINE_ROLE_BINDING_MISSING','世界包角色绑定的实体不存在');
 for(const rule of config.role_rules){
  const row=entity(rule.entity_ref);if(!row&&rule.presence!=='absent')fail('WORLDLINE_ROLE_MISSING','需要登场的角色实体不存在');
  let allowed=rule.presence==='present'||rule.presence==='variant';
  if(rule.presence==='conditional'){const state=conditionStates[rule.condition_ref];allowed=state==='matched';if(state===undefined||state==='unknown')conditional.push(rule);}
  const projected={...clone(rule),name:String(row?.values?.instance_name||row?.values?.name||rule.label||rule.entity_ref)};
  if(allowed)active.push(projected);else excluded.push(projected);
 }
 active.sort((a,b)=>b.priority-a.priority||a.entity_ref.localeCompare(b.entity_ref));excluded.sort((a,b)=>a.entity_ref.localeCompare(b.entity_ref));
 return {config,user:user?{ref:config.user_ref,name:String(user.values?.instance_name||user.values?.name||config.user_ref)}:null,interactionTarget:interaction?{ref:config.interaction_target_ref,name:String(interaction.values?.instance_name||interaction.values?.name||config.interaction_target_ref)}:null,activeRoles:active,excludedRoles:excluded,unknownConditionalRoles:conditional};
}

export function worldlinePromptMaterial(bundle,options={}){
 const projected=projectWorldlineConfig(bundle,options),c=projected.config,lines=['[WORLDLINE.CONFIG]','世界线：'+(c.worldline_ref||'尚未确认')];if(c.archive_ref)lines.push('历史存档：'+c.archive_ref);if(c.opening_ref)lines.push('开局历史锚：'+c.opening_ref);
 const userName=options.storyUserName||projected.user?.name;
 if(userName)lines.push('用户身份：'+userName+'（身份与互动对象分离）');
 if(projected.interactionTarget)lines.push('当前互动对象：'+projected.interactionTarget.name+'；可为 NPC，不改变用户身份。');
 if(projected.activeRoles.length)lines.push('当前可用角色：'+projected.activeRoles.map(row=>row.name+(row.variant_ref?'［指定基态］':'')).join('、'));
 if(projected.excludedRoles.length)lines.push('本世界线不引入：'+projected.excludedRoles.map(row=>row.name).join('、')+'；不得自行恢复或另造同名角色。');
 if(projected.unknownConditionalRoles.length)lines.push('条件未明角色默认不引入，等待规范条件结果。');
 const gates=Object.entries(c.feature_gates).filter(([key])=>!isPhysiologyGate(key));if(gates.length)lines.push('功能配置：'+gates.map(([key,value])=>key+'='+String(value)).join('；'));
 const theater=c.theater.enabled&&!options.omitTheater&&extraLocation(c.extra_placement,'theater')&&theaterPrompt(c.theater,options.roster,c,new Set(projected.excludedRoles.map(row=>row.entity_ref)),options.extraTag,options.deliverTheater,{
  nightKey:c.theater.flavors?.night?nightScope(bundle.state??bundle,options.macroScope,options.storyBinding):'',
  names:hasStoryMacro(c.theater)||c.theater.sourceName?storyMacros(bundle.state??bundle,options.macroScope,options.storyBinding):{},seed:columnSeed(bundle.state??bundle,options.macroScope)
 });
 if(theater)lines.push(theater);
 lines.push('角色是否存在由世界配置决定；状态栏由程序按世界方案渲染，不在正文复抄字段。','[/WORLDLINE.CONFIG]');
 return lines.join('\n');
}

export function worldlineChanges(config){return [{tableId:WORLDLINE_TABLE,recordId:WORLDLINE_RECORD,values:worldlineValues(config)}];}

export function createWorldlineConfigService({read,readSettings=read,commit}){
 check(typeof read==='function'&&typeof commit==='function','WORLDLINE_SERVICE','世界配置缺少 Matrix 读写服务');
 return {
  async read(){return readWorldlineConfig(await readSettings());},
  async readSnapshot(){const bundle=await readSettings();return {config:readWorldlineConfig(bundle),contextKey:bundle?.contextKey};},
  async save(input,{contextKey}={}){
   const bundle=await read();if(!bundle?.state)fail('WORLDLINE_NOT_BOUND','请先接入当前聊天');
   if(contextKey!==undefined&&bundle.contextKey!==contextKey)fail('WORLDLINE_STALE','世界配置所属会话已切换，请重新读取');
   const before=readWorldlineConfig(bundle),next=normalizeWorldlineConfig(input);
   if(next.revision!==before.revision)fail('WORLDLINE_STALE','世界配置已变化，请重新读取');
   next.revision+=1;projectWorldlineConfig({state:bundle.state}, {conditionStates:{}});
   const result=await commit({operationId:'worldline:'+crypto.randomUUID(),expectedRevision:bundle.revision,contextKey:bundle.contextKey,changes:worldlineChanges(next),schema:[WORLDLINE_SCHEMA],source:{kind:'worldline-config'}});
   return readWorldlineConfig(result);
  },
  changes:worldlineChanges
 };
}

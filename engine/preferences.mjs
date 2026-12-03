import {PREFERENCE_GROUPS,USER_PREFERENCE_GROUP,preferenceGroup,preferenceTextKey} from './preference-identity.mjs';
export {PREFERENCE_GROUPS,USER_PREFERENCE_GROUP,preferenceGroup,preferenceTextKey} from './preference-identity.mjs';
import {clone,fail} from './common.mjs';
import {storyAvatar,avatarReference} from './identity.mjs';
import {compileTagProjection,preferenceProjectionTier} from './tag-system.mjs';

export function defaultPreferenceSelection(group){
 const ids=group.options.filter(option=>option.default===true).map(option=>option.id);
 return group.multiple?ids:ids[0]??null;
}
export const resolvedPreferenceSelection=(group,selection)=>selection==null?defaultPreferenceSelection(group):selection;
export const effectivePreferences=config=>({
 choices:{...(config.playDefaults?.choices??{}),...(config.story?.play?.choices??{})},
 parameters:{...(config.playDefaults?.parameters??{}),...(config.story?.play?.parameters??{})},
});
function validatePreferenceChoices(value,rows){
 const custom=new Set(Object.values(rows).filter(row=>row?.kind==='custom').map(row=>row.group+':'+row.id));
 for(const [id,selection] of Object.entries(value.choices??{})){
  const group=PREFERENCE_GROUPS.find(g=>g.id===id);
  if(!group)fail('PREFERENCE_GROUP','配置分组不存在：'+id);
  if(selection===null)continue;
  if(group.multiple?!Array.isArray(selection):typeof selection!=='string')fail('PREFERENCE_SELECTION','配置选择类型不符：'+id);
  for(const key of group.multiple?selection:[selection])if(!group.options.some(o=>o.id===key)&&!/^custom:[a-zA-Z0-9_-]+$/.test(key)&&!custom.has(id+':'+String(key).slice(7)))fail('PREFERENCE_OPTION','配置选项不存在：'+key);
 }
}
export function validatePreferences(value={}){
 const rows=value.textOverrides??{};validatePreferenceTexts(rows);validatePreferenceChoices(value,rows);
 const p=value.parameters??{};
 if(p.history_messages!=null&&(!Number.isSafeInteger(p.history_messages)||p.history_messages<0))fail('HISTORY_COUNT','历史聊天条数须为非负整数');
 if(p.min_length!=null||p.max_length!=null){const min=p.min_length,max=p.max_length;if([min,max].some(v=>v!=null&&(!Number.isSafeInteger(v)||v<0))||min!=null&&max!=null&&max<min)fail('PREFERENCE_LENGTH','篇幅范围无效');}
 if(p.actions_min!=null||p.actions_max!=null){const min=p.actions_min,max=p.actions_max;if([min,max].some(v=>v!=null&&(!Number.isSafeInteger(v)||v<0))||min!=null&&max!=null&&max<min)fail('PREFERENCE_ACTIONS','行动数量范围无效');}
 return value;
}
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const keyOf=effect=>/^\s*@?([^\s:={]+)\s*(?::=|::|=)/u.exec(effect)?.[1];
const LEGACY_KEYS={
 GRAMMAR:'GRAMMAR.DENSITY',LENGTH:'CLIMAX.INK_BASE',PERSON:'POV.PERSON',LENS:'POV.LENS',ACT:'AUTH.ACT',MIND:'AUTH.MIND',STOP:'STOP.GATE',MODE:'TASK.MODE',EPISTEMIC:'EPISTEMIC.FOG',SIDEPLOT:'SIDEPLOT.CUT',INPUT:'INPUT.TRACK',LANG:'LANG.GATE',PACE:'PLOT.PACE',TONE:'PLOT.TONE',INTENSITY:'PLOT.INTENSITY',RATING:'PLOT.RATING',INK:'PLOT.INK',
 DIALOGUE:'BODY.DIALOGUE',THOUGHT:'BODY.THOUGHT',ENSEMBLE:'ENSEMBLE_AND_HABIT',
 'FOCUS.CLIMAX':'INK.FOCUS_CLIMAX','FOCUS.INTIMACY':'INK.FOCUS_EROTIC','FOCUS.SPARRING':'INK.FOCUS_SPARRING','FOCUS.BREAKDOWN':'INK.FOCUS_BREAKDOWN','FOCUS.ACTION':'INK.FOCUS_COMBAT','FOCUS.DAILY':'INK.FOCUS_DAILY',
 'SCULPT.骨相':'SCULPT.BONE','SCULPT.丰润':'SCULPT.PLUMP','SCULPT.力量':'SCULPT.MUSCLE','SCULPT.战损':'SCULPT.DAMAGE','SCULPT.病弱':'SCULPT.FRAIL','SCULPT.禁欲':'SCULPT.ALOOF','SCULPT.浓颜':'SCULPT.VIVID','SCULPT.阴郁':'SCULPT.BROOD','SCULPT.天真':'SCULPT.NAIVE','SCULPT.纤巧':'SCULPT.PETITE','SCULPT.可爱':'SCULPT.CUTE','SCULPT.疏离':'SCULPT.DISTANT','SCULPT.堕落':'SCULPT.DECADENT','SCULPT.优雅':'SCULPT.ELEGANT','SCULPT.野性':'SCULPT.FERAL','SCULPT.智性':'SCULPT.INTELLECT','SCULPT.神性':'SCULPT.DIVINE','SCULPT.温厚':'SCULPT.WARM','SCULPT.痞气':'SCULPT.ROGUE'
};
const legacyKeyOf=effect=>{const key=keyOf(effect);return LEGACY_KEYS[key]??key;};
export function replaceDirective(text,key,effect,closing){
 if(!key)return text;
 const re=new RegExp('^\\s*@?'+escape(key)+'\\s*(?::=|::|=)[\\s\\S]*?(?=^\\s*@?[^\\s:={]+\\s*(?::=|::|=)|^</|^\\[/|(?![\\s\\S]))','mu');
 if(re.test(text))return text.replace(re,()=>effect?effect+'\n':'');
 if(!effect)return text;
 const at=closing?text.indexOf(closing):-1;
 if(at>=0)return text.slice(0,at)+effect+'\n'+text.slice(at);
 const end=/^<\/[^>]+>|^\[\/[^\]]+\]/m.exec(text);
 return end?text.slice(0,end.index)+effect+'\n'+text.slice(end.index):text+'\n'+effect;
}
export function expandPreferenceText(text,config,parameters){return text
  .replaceAll('{{main_language}}',parameters.main_language||'中文')
  .replaceAll('{{active_avatar_dossier_id}}',avatarReference(storyAvatar(config).binding)||parameters.active_avatar_dossier_id||config.story?.userName||'user')
  .replaceAll('{{user_custom_wish_raw_text}}',config.story?.wish??'')
  .replaceAll('personaDescription','tisya_user_identity');}
function effectRows(group,selection,config,parameters,textRows={}){
 const ids=selection==null?[]:group.multiple?selection:[selection];
 return ids.map(id=>{const builtin=group.options.find(o=>o.id===id);if(builtin)return {...builtin,effect:expandPreferenceText(builtin.effect,config,parameters)};const key=preferenceTextKey(group.id,group.multiple?[id]:id),custom=textRows[key]??config.playDefaults?.textOverrides?.[key];if(custom?.kind!=='custom'||custom.enabled===false)fail('PREFERENCE_CUSTOM_MISSING','自定义选项不存在或已停用：'+id);return {id,slot:group.slot,effect:'@TISYA.CUSTOM.'+custom.id+' :=\n'+expandPreferenceText(custom.text,config,parameters)};});
}
function effects(group,selection,config,parameters,textRows={}){return effectRows(group,selection,config,parameters,textRows).map(row=>row.effect);}
function preferenceRow(entries,slot){return entries.find(p=>p.identifier===slot)??entries.find(p=>p.content?.includes('{{'+slot+'}}'));}
function injectIntoContainer(row,slot,values){
 const marker='{{'+slot+'}}';if(!row.content.includes(marker))return false;
 row.content=row.content.replace(marker,()=>values.join('\n')+'\n'+marker);return true;
}
export function wishPreferences(config){
 const value=validatePreferences(effectivePreferences(config)),group=PREFERENCE_GROUPS.find(g=>g.id==='W'),selection=resolvedPreferenceSelection(group,value.choices.W);
 const base=PREFERENCE_GROUPS.find(g=>g.id==='W').base_effect;
 const result=effects(group,selection,config,value.parameters);
 if(!selection.includes('W07')&&config.story?.wish)result.push(config.story.wish);
 return result.length?[base,...result].join('\n'):'';
}
export function applyPreferences(entries,config,textRows={},options={}){
 validatePreferenceTexts(textRows);
 const value=validatePreferences(effectivePreferences(config));
 const authoredSlots=options.authoredSlots??new Set(),finishedSlots=new Set();
 const avatar=storyAvatar(config);
 if(avatar.choice==='N01-B'&&!avatar.binding)fail('USER_BINDING_REQUIRED','请在“用户身份”选择基点书的【角色】档案');
 if(avatar.managed)value.choices.N01=avatar.choice;
 for(const group of PREFERENCE_GROUPS){
  if(group.id==='W')continue;
  const explicit=Object.hasOwn(value.choices,group.id),neutral=!explicit||value.choices[group.id]===null,selection=resolvedPreferenceSelection(group,value.choices[group.id]);
  const selected=selection==null?[]:effectRows(group,selection,config,value.parameters,textRows),slots=new Map();
  for(const option of selected){const slot=option.slot??group.slot;slots.set(slot,[...(slots.get(slot)??[]),option.effect]);if(option.side_slot)slots.set(option.side_slot,[...(slots.get(option.side_slot)??[]),option.side_effect]);}
  if(selected.length&&group.base_effect)slots.set(group.slot,[group.base_effect,...(slots.get(group.slot)??[])]);
  for(const [slot,values]of slots){
   const row=preferenceRow(entries,slot);if(!row){if(neutral)continue;fail('PREFERENCE_SLOT','配置所属提示词槽不存在：'+slot);}
   if(neutral&&Object.hasOwn(config.prompts??{},row.identifier))continue;
   if(neutral&&authoredSlots.has(row.identifier))continue;
   if(injectIntoContainer(row,slot,values)){finishedSlots.add(slot);continue;}
   const keys=new Set(group.options.flatMap(o=>[keyOf(o.effect),legacyKeyOf(o.effect)]));if(group.base_effect)keys.add(keyOf(group.base_effect));
   if(group.id==='S04-Sculpt')keys.add('ART.SCULPT');
   for(const key of keys)row.content=replaceDirective(row.content,key,'');
   const closing=group.id==='TECH'?'</TechniqueCorpus>':group.id==='CORP'?'</ScenarioPersonaCorpus>':['LIT','MOTIF'].includes(group.id)?'</LiteraryPlayCorpus>':undefined;
   for(const effect of values)row.content=replaceDirective(row.content,keyOf(effect),effect,closing);
  }
  if(!selected.length&&!neutral){
   const row=preferenceRow(entries,group.slot);if(!row)continue;
   if(injectIntoContainer(row,group.slot,[])){finishedSlots.add(group.slot);continue;}
   for(const option of group.options){row.content=replaceDirective(row.content,keyOf(option.effect),'');row.content=replaceDirective(row.content,legacyKeyOf(option.effect),'');}
   if(group.base_effect)row.content=replaceDirective(row.content,keyOf(group.base_effect),'');
  }
 }
 for(const group of PREFERENCE_GROUPS){
  if(['W','N01'].includes(group.id))continue;
  const key=preferenceTextKey(group.id,value.choices[group.id]),override=textRows[key]??config.playDefaults?.textOverrides?.[key];
  if(!override||override.enabled===false||override.kind==='custom')continue;
  const row=preferenceRow(entries,group.slot);if(!row)fail('PREFERENCE_SLOT','配置所属提示词槽不存在：'+group.slot);
  const selection=value.choices[group.id];
  for(const id of Array.isArray(selection)?selection:[selection])if(typeof id==='string'&&id.startsWith('custom:'))row.content=replaceDirective(row.content,'TISYA.CUSTOM.'+id.slice(7),'');
  for(const key of new Set(group.options.flatMap(o=>[keyOf(o.effect),legacyKeyOf(o.effect)])))row.content=replaceDirective(row.content,key,'');
  if(group.id==='S04-Sculpt')row.content=replaceDirective(row.content,'ART.SCULPT','');
  const closing=group.id==='TECH'?'</TechniqueCorpus>':group.id==='CORP'?'</ScenarioPersonaCorpus>':['LIT','MOTIF'].includes(group.id)?'</LiteraryPlayCorpus>':undefined;
  row.content=replaceDirective(row.content,'TISYA.PREFERENCE.'+group.id,'@TISYA.PREFERENCE.'+group.id+' :=\n'+expandPreferenceText(override.text,config,value.parameters),closing);
 }
 for(const slot of finishedSlots)for(const row of entries)row.content=row.content?.replaceAll('{{'+slot+'}}','');
 return clone(value.parameters);
}

// Editable prose has one owner per scope. Story records live in the formal
// selection table; cross-story defaults remain in the existing config owner.
export function validatePreferenceTexts(rows={}){
 if(!rows||typeof rows!=='object'||Array.isArray(rows))fail('PREFERENCE_TEXT','编辑原文须为记录集合');
 const identities=new Set();
 for(const [key,row]of Object.entries(rows)){
  const group=!['W','N01'].includes(row?.group)?preferenceGroup(row?.group):null;
  if(!group||typeof row.id!=='string'||!row.id||typeof row.text!=='string'||typeof row.selection!=='string'||typeof row.enabled!=='boolean'||key!==preferenceTextKey(row.group,row.selection,true))fail('PREFERENCE_TEXT','编辑原文记录无效');
  const identity=(group.id==='USER'?'user:':'selection:')+row.id;
  if(identities.has(identity))fail('PREFERENCE_IDENTITY_CONFLICT','偏好条目身份冲突；请保留本地或另存新项');
  identities.add(identity);
  let selection;try{selection=JSON.parse(row.selection);}catch{fail('PREFERENCE_TEXT','原文对应选择无效');}
  if(group.id==='USER'){if(row.kind!=='user'||selection!==row.id||typeof row.name!=='string'||typeof row.evidence_quote!=='string')fail('USER_PREFERENCE','用户偏好字段无效');}
  else validatePreferenceChoices({choices:{[group.id]:selection}},rows);
  if(row.kind!=null&&!['custom','override','user'].includes(row.kind))fail('PREFERENCE_TEXT_KIND','偏好条目种类无效');
  if(row.kind==='custom'&&(typeof row.name!=='string'||!row.name.trim()||JSON.stringify(selection)!==JSON.stringify(group.multiple?['custom:'+row.id]:'custom:'+row.id)))fail('PREFERENCE_CUSTOM','自定义选项名称或身份无效');
  if(row.kind==='user'&&row.enabled&&!row.name.trim())fail('USER_PREFERENCE_NAME','用户偏好名称不能为空');
  if(row.enabled&&!row.text.trim()&&!(group.id==='USER'&&(row.tag_id||['extension_pack','projection_setting'].includes(row.owner_type))))fail('PREFERENCE_TEXT_EMPTY','编辑原文不能为空；停用请使用分组选项');
 }
 return rows;
}
export function groupOriginalText(source,config,group){
 const raw=config.prompts?.[group.slot]??source?.prompts?.find(p=>p.identifier===group.slot)?.content;
 if(typeof raw!=='string')fail('PREFERENCE_SOURCE','当前预设原文尚未读取');
 if(raw.includes('{{'+group.slot+'}}'))return raw;
 const keys=new Set(group.options.flatMap(o=>[keyOf(o.effect),legacyKeyOf(o.effect)]));if(group.id==='S04-Sculpt')keys.add('ART.SCULPT');
 const blocks=[...raw.matchAll(/^@([^\s:={]+)\s*(?::=|::|=)[\s\S]*?(?=^@[^\s:={]+\s*(?::=|::|=)|^<\/|^\[\/|(?![\s\S]))/gmu)];
 return blocks.filter(m=>keys.has(m[1])).map(m=>m[0].trimEnd()).join('\n');
}
export function selectedPreferenceText(source,config,group,textRows={}){
 const value=effectivePreferences(config),raw=value.choices[group.id],selected=raw==null?defaultPreferenceSelection(group):raw;
 if(raw==null){const original=groupOriginalText(source,config,group);if(Object.hasOwn(config.prompts??{},group.slot))return original;}
 const rows=effectRows(group,selected,config,value.parameters,textRows).map(row=>row.effect);
 if(rows.length&&group.base_effect)rows.unshift(group.base_effect);
 return rows.join('\n');
}

export function preferenceOptions(group,config,rows={}){
 const custom=Object.values({...config.playDefaults?.textOverrides,...rows}).filter(r=>r.group===group.id&&r.kind==='custom'&&r.enabled!==false).map(r=>({id:'custom:'+r.id,label:r.name,effect:r.text,custom:true}));
 return [...group.options,...custom];
}

export function userPreferenceMaterial(config,rows={}){
 return Object.values({...config.playDefaults?.textOverrides,...rows}).filter(r=>r.group==='USER'&&r.enabled&&r.legacy!==true&&r.text?.trim()).map(r=>'用户偏好：'+r.name+'\n'+expandPreferenceText(r.text,config,effectivePreferences(config).parameters)).join('\n\n');
}

export function preferenceWishSlot(config,slots={}){
 const rows=slots.tisya_preference_texts?JSON.parse(slots.tisya_preference_texts):{},text=userPreferenceMaterial(config,rows);
 const tagState=slots.tisya_tag_state?JSON.parse(slots.tisya_tag_state):null,tags=tagState?compileTagProjection({state:tagState,globalRows:{...config.playDefaults?.textOverrides,...rows},packs:slots.tisya_workshop_tag_packs?JSON.parse(slots.tisya_workshop_tag_packs):[],tier:preferenceProjectionTier(tagState,{...config.playDefaults?.textOverrides,...rows},config.story?.tagProjectionTier??config.playDefaults?.tagProjectionTier??'full'),worldId:tagState.runtime?.scope?.world_ref??null,conditionResults:slots.tisya_tag_condition_results?JSON.parse(slots.tisya_tag_condition_results):{}}).text:'';
 return [slots.tisya_contractor_wish,text?'[USER.PREFERENCES]\n'+text+'\n[/USER.PREFERENCES]':'',tags].filter(Boolean).join('\n');
}

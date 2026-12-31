import {clone,fail,stable} from './common.mjs';
import {PREFERENCE_GROUPS,preferenceGroup,preferenceTextKey,validatePreferenceTexts} from './preferences.mjs';
import {compilePrompts} from './config.mjs';
import {createTagRegistry,preferenceStrength} from './tag-system.mjs';
import {tagForOwner} from './tag-space.mjs';

export const PREFERENCE_TEXT_VERSION='tisya.preference-text/1';
export const PREFERENCE_TEXT_TABLE='T_PREF_SELECTION_OPTIONS';
export const preferenceTextFields=[
 {key:'preference_group',label:'偏好分组',type:'TEXT'},
 {key:'selection_key',label:'对应选择',type:'TEXT'},
 {key:'editor_kind',label:'编辑条目种类',type:'TEXT'},
 {key:'editor_enabled',label:'采用编辑原文',type:'BOOLEAN'},
];
export function extendPreferenceCatalog(catalog){
 const current=catalog.tables.find(t=>t.id===PREFERENCE_TEXT_TABLE);
 if(!current||preferenceTextFields.every(field=>current.fields.some(item=>item.key===field.key)))return catalog;
 const next=clone(catalog),table=next.tables.find(t=>t.id===PREFERENCE_TEXT_TABLE);
 if(table)for(const field of preferenceTextFields)if(!table.fields.some(f=>f.key===field.key))table.fields.push(clone(field));
 return next;
}
export function preferenceTextRows(state){
 const out={};
 for(const [id,row]of Object.entries(state?.tables?.[PREFERENCE_TEXT_TABLE]??{})){
  const v=row.values;if(v.option_version!==PREFERENCE_TEXT_VERSION)continue;
  const key=preferenceTextKey(v.preference_group,v.selection_key,true);
  if(Object.hasOwn(out,key))fail('PREFERENCE_TEXT_DUPLICATE','同一选择存在多条编辑原文，请在表单中核对');
  out[key]={id,group:v.preference_group,selection:v.selection_key,text:v.effect_directive,enabled:v.editor_enabled!==false,...(v.editor_kind?{kind:v.editor_kind}:{}),...(v.editor_kind==='custom'?{name:v.display_name}:{})};
 }
 for(const [id,row]of Object.entries(state?.tables?.T_PREF_SCOPES??{})){const v=row.values;if(['workshop_pack','native_plugin'].includes(v.owner_type))continue;out[preferenceTextKey('USER',id)]={id,group:'USER',selection:JSON.stringify(id),kind:'user',name:v.name??'',text:v.compiled_directive??'',evidence_quote:v.evidence_quote??'',enabled:v.enabled!==false&&!['pending','用户确认候选'].includes(v.confirmation_state)&&(!!v.compiled_directive?.trim()||!!v.tag_id||['extension_pack','projection_setting'].includes(v.owner_type)),legacy:v.contrib_id!=='tisya.preference-editor/1',tag_id:v.tag_id??'',owner_type:v.owner_type??'user',scope_type:v.scope_type??(state.runtime?.scope?.session_ref==='global'?'global':'story'),subject_ref:v.subject_ref??'',projection_tier:v.projection_tier??'',strength:v.strength??(v.tag_id?2:undefined),desired_frequency_weight:v.desired_frequency_weight??1,applicable_context:typeof v.applicable_context==='object'?v.applicable_context?.narrative??'':v.applicable_context??'',exceptions:typeof v.exceptions==='object'?v.exceptions?.narrative??'':v.exceptions??'',tag_config_json:v.tag_config_json??'',confirmation_state:['pending','用户确认候选'].includes(v.confirmation_state)?'pending':'confirmed'};}
 validatePreferenceTexts(out);return out;
}
// This projection is for an independent planning connection. It deliberately
// reads raw confirmation states: the editor's friendly defaults aren't consent.
export function planningPreferenceDirections(config,state,globalState,binding){
 const effective=new Map(),allowed=new Set(['用户明确','confirmed']);
 function accept(id,v,layer,restricted=false){
  // A disabled or unconfirmed local override still shadows its global version.
  effective.delete(id);
  if(!v||restricted||v.enabled!==true||!allowed.has(v.confirmation_state)||v.tag_id)return;
  const owner=v.owner_type??'user',scope=v.scope_type??layer,subject=v.subject_ref;
  if(scope==='character'){
   const who=binding?.character?.entityId;
   if(!who||subject!==who||!['character','user'].includes(owner))return;
  }else if(scope!==layer||owner!=='user'||subject)return;
  // Free-form conditions, exceptions and unresolved targets can't be proved
  // for the current scene. Do not forward these directives unconditionally.
  if(v.applicable_context||v.exceptions||v.expiry_handling||v.activation_mode||v.must_ban_boundary)return;
  const text=typeof v.compiled_directive==='string'?v.compiled_directive.trim():'';
  if(text&&!text.includes('{{'))effective.set(id,text);
 }
 for(const row of Object.values(config.playDefaults?.textOverrides??{})){
  if(row?.group==='USER'&&row.kind==='user'&&row.id&&!row.legacy)
   accept(row.id,{...row,compiled_directive:row.text},'global');
 }
 for(const [source,layer] of [[globalState,'global'],[state,'story']]){
  const tables=source?.tables;
  const targets=new Set(Object.values(tables?.T_PREF_SCOPE_TARGETS??{}).map(r=>r.values?.pref_ref).filter(Boolean));
  for(const [id,row] of Object.entries(tables?.T_PREF_SCOPES??{})){
   const v=row.values;
   accept(id,v,layer,v?.contrib_id!=='tisya.preference-editor/1'||targets.has(id)||targets.has(v?.pref_id));
  }
 }
 return [...new Set(effective.values())];
}

export function preferenceFormValues(...states){
 const out={};
 for(const state of states){
  const preferences=state?.tables?.T_PREF_SCOPES??{};
  const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>value[key]!==undefined).map(key=>[key,clone(value[key])]));
  const mainKeys=['scope_type','subject_ref','strength','action_role','user_selected_score','ai_estimated_score','confidence','expected_density','desired_frequency_weight','length_attention','freshness_need','applicable_context','exceptions','must_ban_boundary','is_frozen','priority','expiry_handling','confirmation_state'],scopeKeys=['scope_level','inheritance_status','world_condition','scene_condition','identity_card_combination','relation_stage','overridden_fields','effective_explanation'],scaleKeys=['axis_name','axis_left','axis_right','target_min','target_max','current_est','est_basis','target_basis'];
  for(const [id,row]of Object.entries(preferences))out[id]={values:pick(row.values,mainKeys),scopes:[],scales:[]};
  for(const [id,row]of Object.entries(preferences)){
   const prefId=row.values.pref_id??id;
   for(const [table,key]of [['T_PREF_SCOPE_TARGETS','scopes'],['T_PREF_CONTENT_SCALES','scales']])for(const child of Object.values(state?.tables?.[table]??{}))if([id,prefId].includes(child.values.pref_ref))out[id][key].push(pick(child.values,key==='scopes'?scopeKeys:scaleKeys));
  }
 }
 return out;
}

export function preferenceTextChanges(before,after){
 validatePreferenceTexts(after);const changes=[];
 for(const [key,row]of Object.entries(after)){
  if(stable(row)===stable(before[key]))continue;
  const group=preferenceGroup(row.group);
  if(group.id==='USER'){if(before[key]&&row.evidence_quote!==before[key].evidence_quote)fail('PREFERENCE_EVIDENCE','原始反馈不可被改写；请另建反馈条目');const tagValues=row.tag_id||before[key]?.tag_id||['extension_pack','projection_setting'].includes(row.owner_type)?{tag_id:row.tag_id??'',owner_type:row.owner_type??'user',scope_type:row.scope_type??'story',subject_ref:row.subject_ref??'',projection_tier:row.projection_tier??'',strength:row.strength??'喜爱',desired_frequency_weight:row.desired_frequency_weight??1,applicable_context:row.applicable_context?{narrative:row.applicable_context}:'',exceptions:row.exceptions?{narrative:row.exceptions}:'',tag_config_json:row.tag_config_json??'',confirmation_state:row.confirmation_state==='pending'?'用户确认候选':'用户明确'}:
   // A new, explicitly enabled text preference needs the same confirmation
   // evidence as a tag. Unrelated edits must not confirm older rows.
   row.enabled===true&&row.confirmation_state==='confirmed'&&!before[key]?.enabled?{confirmation_state:'用户明确'}:{};
   if(!row.tag_id&&!before[key]?.tag_id){
    for(const field of ['scope_type','owner_type','subject_ref','strength']){
     if(row[field]!==undefined&&row[field]!==before[key]?.[field])tagValues[field]=row[field];
    }
   }
   changes.push({tableId:'T_PREF_SCOPES',recordId:row.id,values:{name:row.name,compiled_directive:row.text,enabled:row.enabled,...tagValues,...(!before[key]?{evidence_quote:row.evidence_quote,contrib_id:'tisya.preference-editor/1'}:{})}});continue;}
  changes.push({tableId:PREFERENCE_TEXT_TABLE,recordId:row.id,values:{option_version:PREFERENCE_TEXT_VERSION,display_name:row.name??group.label+' · 编辑原文',effect_directive:row.text,injection_position:group.slot,preference_group:row.group,selection_key:row.selection,editor_enabled:row.enabled!==false,editor_kind:row.kind??'override'}});
 }
 for(const [key,row]of Object.entries(before))if(!Object.hasOwn(after,key))changes.push({tableId:row.group==='USER'?'T_PREF_SCOPES':PREFERENCE_TEXT_TABLE,recordId:row.id,remove:true});
 return changes;
}
export function previewPreferenceText(source,config,slots,rows,group){
 const compiled=compilePrompts(source,config,{...slots,tisya_preference_texts:JSON.stringify(rows)});
 const prompt=compiled.prompts.find(p=>p.identifier===group.slot);
 const order=compiled.prompt_order?.find(o=>o.character_id===100001)?.order??compiled.order;
 const enabled=prompt?.enabled!==false&&(!order||order.some(p=>p.identifier===group.slot&&p.enabled!==false));
 return {text:prompt?.content??'',enabled,slot:group.slot};
}

// Named copies live in the existing global selection table. They have their
// own version and never participate in text compilation or tag projection.
export const STYLE_PROFILE_VERSION='tisya.style-profile/1';
const styleGroups=new Set(['S01','S05','S06','S07','S08-Dial','S08-Look','S08-Mind','S08-MindVoice','S08-Disc','S09-Blocks','P01','P07','LIT']);
export function styleTag(registry,key){
 if(registry.space.isDerived?.(key))return null;
 const tag=tagForOwner(registry.tags.get(registry.space.resolveTag(key)),'user');
 return tag?.category==='style'?tag:null;
}
// Validate each source row before folding former spellings. Even a duplicate
// must not smuggle evidence, a subject, or a condition into a named profile.
function styleSource(play,rows,registry,{custom=false,state}={}){
 const choices={},items=[];
 for(const [key,value] of Object.entries(play?.choices??{})){
  const group=preferenceGroup(key);
  if(!styleGroups.has(key)||value==null||group.multiple!==Array.isArray(value))continue;
  const values=[value].flat();
  if(values.every(id=>group.options.some(o=>o.id===id)))choices[key]=clone(value);
 }
 const restricted=new Set(['T_PREF_SCOPE_TARGETS','T_PREF_CONTENT_SCALES'].flatMap(k=>Object.values(state?.tables?.[k]??{}).map(r=>r.values.pref_ref)));
 for(const row of Object.values(rows)){
  if(row.kind!=='user'||row.legacy||!row.enabled||row.confirmation_state!=='confirmed'||(row.scope_type??'story')!=='story'||
     (row.owner_type??'user')!=='user'||row.subject_ref||row.applicable_context||row.exceptions||row.tag_config_json||restricted.has(row.id))continue;
  const record=state?.tables?.T_PREF_SCOPES?.[row.id]?.values;
  if(record&&(restricted.has(record.pref_id)||record.expiry_handling||record.activation_mode||record.must_ban_boundary))continue;
  if(row.tag_id){
   const tag=styleTag(registry,row.tag_id);
   if(tag)items.push({tag_id:row.tag_id,name:tag.label,strength:row.strength??'喜爱',desired_frequency_weight:row.desired_frequency_weight??1});
  }else if((custom||row.name==='本篇禁用词句')&&row.text?.trim()&&!row.text.includes('{{'))items.push({name:row.name,text:row.text});
 }
 return {choices,items};
}
function canonicalItems(items,registry){
 const out=[],seen=new Map();
 for(const item of items){
  if(!item.tag_id){out.push(item);continue;}
  const tag=styleTag(registry,item.tag_id);
  if(!tag)continue;
  const old=seen.get(tag.id),strength=preferenceStrength(item.strength);
  if(old&&(old.strength>strength||old.strength===strength&&item.tag_id!==tag.id))continue;
  const index=old?.index??out.length;
  out[index]={...item,tag_id:tag.id,name:tag.label};
  seen.set(tag.id,{index,strength});
 }
 return out;
}
export function collectStyleProfile(play,rows,registry,options){
 const {choices,items}=styleSource(play,rows,registry,options);
 return {choices,items:canonicalItems(items,registry)};
}
export function copyStyleItems(rows,items,registry=createTagRegistry()){
 const changes=[];
 for(const item of canonicalItems(items,registry)){
  if(Object.values(rows).some(r=>r.kind==='user'&&(r.scope_type??'story')==='story'&&(item.tag_id?
   (r.owner_type??'user')==='user'&&!r.subject_ref&&registry.space.resolveTag(r.tag_id)===item.tag_id:r.text===item.text)))continue;
  const id=crypto.randomUUID(),row={...item,id,group:'USER',selection:JSON.stringify(id),kind:'user',text:item.text??'',evidence_quote:'',enabled:true,confirmation_state:'confirmed',owner_type:'user',scope_type:'story'};
  rows[preferenceTextKey('USER',id)]=row;changes.push(row);
 }
 return changes;
}
export function styleProfileList(state,registry){
 const profiles=[];
 for(const [id,{values:v}]of Object.entries(state?.tables?.[PREFERENCE_TEXT_TABLE]??{})){
  if(v.option_version!==STYLE_PROFILE_VERSION)continue;
  try{
   const {choices,items}=JSON.parse(v.effect_directive);
   if(!Array.isArray(items)||!v.display_name)throw Error();
   const rows=items.map(item=>({...item,kind:'user',enabled:true,confirmation_state:'confirmed'}));
   const safe=styleSource({choices},rows,registry,{custom:true});
   if(stable(safe)!==stable({choices,items}))throw Error();
   profiles.push({id,name:v.display_name,choices:safe.choices,items:canonicalItems(safe.items,registry)});
  }catch{profiles.push({id,name:v.display_name,invalid:true});}
 }
 return profiles;
}
export function styleProfileChange(name,profile){
 name=name.trim();
 if(!name)fail('STYLE_NAME','给方案取个名字，例如古风或西幻。');
 if(!Object.keys(profile.choices).length&&!profile.items.length)fail('STYLE_EMPTY','请先选择文风或启用一条可继承的偏好。');
 return {tableId:PREFERENCE_TEXT_TABLE,recordId:crypto.randomUUID(),values:{option_version:STYLE_PROFILE_VERSION,display_name:name,effect_directive:JSON.stringify({choices:profile.choices,items:profile.items})}};
}

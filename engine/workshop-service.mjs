import {clone,fail,stable,digest} from './common.mjs';
import {legacyTagPack} from './tag-system.mjs';
export {legacyTagPack};
import {preferenceTextChanges,preferenceTextRows} from './preference-editor.mjs';
import {preferenceTextKey} from './preferences.mjs';
import {preflightNativePlugin} from './native-plugin.mjs';
import {validatePreferencePackage} from './preference-packages.mjs';
import {missingWorldlineSchemas} from './worldline-schema.mjs';

import {createWorldlineWorkspace} from './worldline-workspace.mjs';
import {createPanelRendererRegistry} from './worldline-registries.mjs';
import {registerBuiltinWorldlinePanelRenderers} from './worldline-renderers.mjs';
import {syncWorldlineEffects} from './worldline-story.mjs';

function previewWorlds(result){
 const workspace=createWorldlineWorkspace();
 workspace.replacePackages(result.draft.worldlinePacks,{preview:true,renderers:registerBuiltinWorldlinePanelRenderers(createPanelRendererRegistry()),checkReady:()=>syncWorldlineEffects(workspace,null,new Set(),{preview:true})});
}
const rulePack=pack=>Array.isArray(pack?.contributions)&&pack.contributions.some(c=>c?.point==='rule.influence');
const worldPack=pack=>Array.isArray(pack?.contributions)&&pack.contributions.some(c=>c?.point==='worldline.pack');
// Keep only source material. Never copy a history chain, runtime data or grants.
const edition=row=>({pack:row.pack,sourceDigest:row.sourceDigest});
export const WORKSHOP_OWNER='workshop_pack';
export const NATIVE_OWNER='native_plugin';
export const WORKSHOP_CONTRIBUTOR='tisya.workshop/1';
const PREFIX='workshop:';
const INTERNAL_OWNERS=new Set([WORKSHOP_OWNER,NATIVE_OWNER]);
function hasNativeGrant(row){
 const grant=row.authorization;
 return grant?.accepted===true&&!!row.sourceDigest&&!!row.permissionDigest&&grant.sourceDigest===row.sourceDigest&&grant.permissionDigest===row.permissionDigest;
}
function packageId(id){return PREFIX+id;}
function rowFor(record){
 const content=record.kind==='content',pack=record.pack;
 return {name:pack.manifest.name,compiled_directive:'',enabled:record.enabled===true,owner_type:content?WORKSHOP_OWNER:NATIVE_OWNER,scope_type:record.scope??'global',confirmation_state:'用户明确',contrib_id:content&&rulePack(pack)?'tisya.workshop-influences/1':WORKSHOP_CONTRIBUTOR,tag_config_json:JSON.stringify(content?{format:pack.format,pack,sourceDigest:record.sourceDigest,...(record.previous&&worldPack(pack)&&worldPack(record.previous.pack)?{previous:edition(record.previous)}:{})}:{format:pack.format,pack,sourceDigest:record.sourceDigest,permissionDigest:record.permissionDigest,authorization:record.authorization??null,data:record.data??{}})};
}
export function workshopPackageRows(state,scope='global'){
 const out=[];
 for(const [id,row]of Object.entries(state?.tables?.T_PREF_SCOPES??{})){
  const v=row.values??{};if(!INTERNAL_OWNERS.has(v.owner_type))continue;
  // A story can only supply content, even when its source includes global records.
  if(v.owner_type===NATIVE_OWNER&&(scope!=='global'||v.scope_type!=='global'))continue;
  let stored;try{stored=JSON.parse(v.tag_config_json);}catch{fail('WORKSHOP_STORE','包登记不是有效 JSON：'+id);}
  if(!id.startsWith(PREFIX)||stored?.pack?.manifest?.id!==id.slice(PREFIX.length))fail('WORKSHOP_STORE','包记录身份与清单不一致：'+id);
  out.push({recordId:id,scope,kind:v.owner_type===WORKSHOP_OWNER?'content':'native',pack:stored.pack,
   ...(v.owner_type===WORKSHOP_OWNER&&worldPack(stored.pack)&&stored.previous?.pack?.manifest?.id===stored.pack.manifest.id&&worldPack(stored.previous.pack)?{previous:edition(stored.previous)}:{}),enabled:v.enabled===true,sourceDigest:stored.sourceDigest,permissionDigest:stored.permissionDigest,authorization:stored.authorization??null,data:stored.data??{}});
 }
 return out;
}
function packageChanges(before,after,scope){
 const old=new Map(before.filter(row=>row.scope===scope).map(row=>[row.recordId,row])),next=new Map(after.filter(row=>row.scope===scope).map(row=>[row.recordId,row])),changes=[];
 for(const [id,row]of next){const previous=old.get(id),values=rowFor(row);if(previous&&stable(rowFor(previous))===stable(values))continue;changes.push({tableId:'T_PREF_SCOPES',recordId:id,values});}
 for(const id of old.keys())if(!next.has(id))changes.push({tableId:'T_PREF_SCOPES',recordId:id,remove:true});
 return changes;
}
function contributedPreferenceRows(records){
 const rows={};for(const record of records)if(record.kind==='content')for(const contribution of record.pack.contributions??[])if(['preference.option','preference.text','preference.user'].includes(contribution.point)){
  const id=record.pack.manifest.id+':'+contribution.id,selection=contribution.point==='preference.option'?JSON.stringify('custom:'+id):contribution.point==='preference.text'?JSON.stringify(contribution.data.selection):JSON.stringify(id),key=preferenceTextKey(contribution.target,selection,true);rows[key]={id,group:contribution.target,selection,kind:contribution.point==='preference.user'?'user':contribution.point==='preference.text'?contribution.data.kind:'custom',name:'',text:'',enabled:record.enabled};
 }return rows;
}
export function workshopProjectionChanges(before,after,projection,scope='global',storedState=null){
 const old=contributedPreferenceRows(before.filter(row=>row.scope===scope)),stored=preferenceTextRows(storedState);for(const key of Object.keys(old)){if(stored[key])old[key]=stored[key];else delete old[key];}const owned=contributedPreferenceRows(after.filter(row=>row.scope===scope)),next={};
 for(const key of Object.keys(owned))if(projection.draft.preferenceTexts[key]){const row={...(stored[key]??{}),...projection.draft.preferenceTexts[key]};if(stored[key]&&row.group!=='USER'&&row.kind!=='custom')delete row.name;next[key]=row;}
 return [...packageChanges(before,after,scope),...preferenceTextChanges(old,next)];
}
export function workshopImpact(records,id){
 const target=records.find(row=>row.recordId===id);if(!target)fail('WORKSHOP_MISSING','扩展包不存在');
 const removed=new Set([target.recordId]);let changed=true;
 while(changed){changed=false;for(const row of records)if(!removed.has(row.recordId)&&row.pack.manifest.dependencies?.some(dependency=>removed.has(packageId(typeof dependency==='string'?dependency:dependency.id)))){removed.add(row.recordId);changed=true;}}
 const dependents=records.filter(row=>removed.has(row.recordId)&&row.recordId!==id).map(row=>row.pack.manifest.id);
 return {package:target.pack.manifest,dependents,contributions:target.kind==='content'?target.pack.contributions.map(row=>({point:row.point,id:row.id,target:row.target,difference:row.point+' → '+row.target+' → 撤销 '+row.id})):[],warning:'只撤销扩展派生投影，不删除故事、聊天或用户业务记录。'};
}
export function legacyPreferencePack(value,{id='legacy.preferences',name='迁移的游玩偏好',scope=null}={}){
 const source=validatePreferencePackage(value),entries={},contributions=[],mapping={};let index=0;
 for(const item of source.entries){
  if(scope&&item.scope!==scope)continue;const row=item.record,cid='tisya-entry-'+(++index),full=id+(scope?'.'+scope:'')+':'+cid;entries[cid]=row.text;entries[cid+'-record']={...clone(row),scope_type:scope??item.scope};
  if(row.group==='USER')contributions.push({id:cid,point:'preference.user',target:'USER',data:{record_ref:'entry:'+cid+'-record'}});
  else if(row.kind==='custom'){
   contributions.push({id:cid,point:'preference.option',target:row.group,data:{name:row.name??row.group,text_ref:'entry:'+cid,enabled:row.enabled!==false}});
   const previous=JSON.parse(row.selection),old=Array.isArray(previous)?previous:[previous];for(const selection of old)if(typeof selection==='string'&&selection.startsWith('custom:'))mapping[selection]='custom:'+full;
  }else contributions.push({id:cid,point:'preference.text',target:row.group,data:{name:row.name??row.group,text_ref:'entry:'+cid,selection:JSON.parse(row.selection),kind:row.kind??'override',enabled:row.enabled!==false}});
 }
 if(!contributions.length)fail('WORKSHOP_LEGACY','旧偏好包在此作用域没有条目');
 return {pack:{format:'tisya.workshop-pack/1',manifest:{id:id+(scope?'.'+scope:''),version:'1.0.0',name:name+(scope==='story'?'（当前故事）':scope==='global'?'（全局）':''),host_range:'*',capabilities:[...new Set(contributions.map(row=>row.point))],dependencies:[],publisher:'legacy-migration'},contributions,entries},mapping};
}
export function migratePreferenceChoices(config,mapping){
 const next=clone(config);for(const scope of [next.playDefaults??{},next.story?.play??{}])for(const [group,selection]of Object.entries(scope.choices??{})){
  const map=value=>mapping[value]??value;scope.choices[group]=Array.isArray(selection)?selection.map(map):map(selection);
 }return next;
}
export function migrateLegacyPreferenceConfiguration(config,value){
 const source=validatePreferencePackage(value),scopes=[...new Set(source.entries.map(row=>row.scope))];let next=clone(config);
 for(const scope of scopes){
  const entries=source.entries.filter(row=>row.scope===scope),migrated=legacyPreferencePack(source,{scope});next=migratePreferenceChoices(next,migrated.mapping);
  const target=scope==='global'?(next.playDefaults??={}):(next.story??={}).play??={};
  target.parameters={...(target.parameters??{}),...Object.assign({},...entries.map(row=>clone(row.parameters)))};
  entries.forEach((entry,index)=>{
   const row=entry.record;if(row.group==='USER')return;const full='legacy.preferences.'+scope+':tisya-entry-'+(index+1),selection=row.kind==='custom'?'custom:'+full:JSON.parse(row.selection);target.choices??={};
   if(row.enabled)target.choices[row.group]=selection;
   else if(row.kind==='custom'){const current=target.choices[row.group],remove=value=>value!==selection;if(Array.isArray(current))target.choices[row.group]=current.filter(remove);else if(current===selection)delete target.choices[row.group];}
  });
 }
 return next;
}

export function createWorkshopPackageService({assembler,store,storyStore=null,nativeHost,hostVersion='0.0.0',onProjection=()=>{},onRules=null,checkWorlds=previewWorlds,onConfigMigration=null}={}){
 if(!assembler||!store)fail('WORKSHOP_SERVICE','扩展服务缺少统一装配器或 Matrix 工作区');
 let base=null,storyBase=null,records=[],draft=null,projection=null,refreshId=0;

 const release={checks:0,blocked:0,restores:0,code:'OK'};
 // The live projection follows the current workspace. A restored save can
 // reuse a revision. Keep the editor's stamps and original package strings
 // without a second database snapshot or another round of JSON parsing.
 function packageInputs(source){
  const rows=new Map();
  for(const [id,{values}]of Object.entries(source?.state?.tables?.T_PREF_SCOPES??{})){
   if(!INTERNAL_OWNERS.has(values?.owner_type))continue;
   const {owner_type,scope_type,enabled,tag_config_json}=values;
   rows.set(id,{owner_type,scope_type,enabled,tag_config_json});
  }
  return rows;
 }
 const stamp=source=>source&&({contextKey:source.contextKey,revision:source.revision,inputs:packageInputs(source)});
 function matches(a,b){
  if(a===b)return true;
  if(a?.contextKey!==b?.contextKey||a?.revision!==b?.revision)return false;
  const prior=a?.inputs??packageInputs(a),next=b?.inputs??packageInputs(b);
  if(prior.size!==next.size)return false;
  for(const [id,row]of prior){
   const current=next.get(id);
   if(!current||row.enabled!==current.enabled||row.owner_type!==current.owner_type||
     row.scope_type!==current.scope_type||row.tag_config_json!==current.tag_config_json)return false;
  }
  return true;
 }
 function conflict(message){
  release.blocked++;release.code='SAVE_CONFLICT';
  fail('SAVE_CONFLICT',message);
 }
 function checkOrigin(globalReceipt=null,storyReceipt=null){
  if(!draft)return;
  release.checks++;
  const {global,story}=draft.origin;
  if(global?.contextKey!==base?.contextKey||story?.contextKey!==storyBase?.contextKey)
   conflict('故事已切换，请返回原故事继续编辑，或放弃草稿后重新打开。');
  if((!globalReceipt&&!matches(global,base))||(!storyReceipt&&!matches(story,storyBase)))
   conflict('扩展包已被另一页面更新，请刷新后重试');
  release.code='OK';
 }
 function edit(fields){
  checkOrigin();
  const origin=draft?.origin??{global:stamp(base),story:stamp(storyBase)};
  draft={...draft,...fields,origin};
  delete draft.pendingProjection;
 }
 function checkRelease(next,prior,story,storyEdited=false){
  const worlds=next.draft.worldlinePacks??[];
  const changed=stable(worlds)!==stable(prior?.draft?.worldlinePacks??[]);
  // Identical packages can open on stories with different installed columns.
  const verifySchema=!!story&&worlds.some(row=>(row.pack??row).forms?.length);
  if(!changed&&!storyEdited&&!verifySchema)return [];
  try{
   release.checks++;
   if(changed)checkWorlds(next);
   const schema=story?missingWorldlineSchemas(story.state,worlds):[];
   release.code='OK';
   return schema;
  }catch(error){release.blocked++;release.code=error.code??'WORKSHOP_RELEASE_INVALID';throw error;}
 }
 async function project(rows,replacing=[],priorWorlds=[]){
  return assembler.project(rows.filter(row=>row.kind==='content'),{replacing,priorWorlds});
 }
 // Only checked, persisted contributions reach the workspace. Assembly does
 // not receive the viewer, any record bindings or a write capability.
 async function publishRules(result,global,story,current){
  if(!onRules||!current())return;
  const {rules,program}=assembler.influences(result);
  await onRules(rules,{program,current,storyContextKey:story?.contextKey??null,
   storyRevision:story?.revision??null,globalRevision:global.revision});
 }
 async function publish(rows,result,current){
  const next=result??await project(rows);
  if(!current())return;
  const appearanceChanged=stable(projection?.draft?.appearance??{})!==stable(next.draft.appearance??{});
  const worldlineChanged=stable(projection?.draft?.worldlinePacks??[])!==stable(next.draft.worldlinePacks??[]);
  const themeChanged=stable(projection?.draft?.themes??[])!==stable(next.draft.themes??[])||
   stable(projection?.draft?.fonts??[])!==stable(next.draft.fonts??[])||stable(projection?.draft?.effects??[])!==stable(next.draft.effects??[]);
  const before=projection;
  projection=next;
  try{
   if(appearanceChanged||worldlineChanged||themeChanged)onProjection(next,{worldlineChanged});
   await nativeHost?.reconcile(rows.filter(row=>row.kind==='native'));
   await publishRules(next,base,storyBase,current);
  }catch(error){
   if(projection===next)projection=before;
   if(current())throw error;
  }
 }
 async function refresh({current:stillCurrent=()=>true,summary=true}={}){
  const request=++refreshId,initial=base;
  const live=()=>request===refreshId&&stillCurrent();
  const next=await Promise.all([store.read(),storyStore?.packages?.()??storyStore?.read()??Promise.resolve(null)]);
  if(!live())return summary?list():undefined;
  const loaded=[...workshopPackageRows(next[0].state),...workshopPackageRows(next[1]?.state,'story')];
  const checked=await project(loaded);
  if(!live())return summary?list():undefined;
  // A native write may have landed while this story was being assembled.
  if(base!==initial&&base?.contextKey===next[0].contextKey&&base.revision>next[0].revision)
   return refresh({current:stillCurrent,summary});
  checkRelease(checked,projection,next[1]);
  const prior=[base,storyBase,records];
  [base,storyBase]=next;records=loaded;
  try{await publish(records,checked,live);}
  catch(error){if(records===loaded)[base,storyBase,records]=prior;throw error;}
  return summary?list():undefined;
 }
 function current(){return clone(draft?.records??records);}
 function list(){const rows=current();return rows.map(row=>({...row,impact:workshopImpact(rows,row.recordId)}));}
 async function stage(value,scope='global'){
  if(value?.format==='tisya.preferences/1'){
   const validated=validatePreferencePackage(value),scopes=[...new Set(validated.entries.map(row=>row.scope))];let mapping={},differences=[],result=null;
   for(const itemScope of scopes){if(itemScope==='story'&&!storyStore)fail('WORKSHOP_STORY_SCOPE','请先接入当前聊天，再迁移故事级偏好');const migrated=legacyPreferencePack(validated,{scope:itemScope});result=await stage(migrated.pack,itemScope);Object.assign(mapping,migrated.mapping);differences.push(...result.differences);}
   return {...result,mapping,differences};
  }
  let mapping=null;
  if(value?.format!=='tisya.workshop-pack/1'&&value?.format!=='tisya.native-plugin/1'&&value?.manifest)value=legacyTagPack(value);
  const kind=value?.format==='tisya.native-plugin/1'?'native':'content';if(scope==='story'&&!storyStore)fail('WORKSHOP_STORY_SCOPE','请先接入当前聊天，再登记故事级内容包');if(scope==='story'&&kind==='native')fail('NATIVE_PLUGIN_SCOPE','程序包只能登记在全局工作区');
  const priorDraft=draft,priorBase=base,priorStory=storyBase;
  if(scope!=='global'&&scope!=='story')fail('WORKSHOP_PACKAGE_SCOPE','内容包归属须为全局或当前故事');
  const preflight=kind==='native'?await preflightNativePlugin(value,{hostVersion}):await assembler.preflight(value),id=packageId(preflight.pack.manifest.id),old=records.find(row=>row.recordId===id);
  const staged=priorDraft?.records?.find(row=>row.recordId===id);
  if(old&&old.kind!==kind||staged&&staged.kind!==kind)fail('WORKSHOP_KIND_CONFLICT','同一 ID 的内容包与程序包不能互相覆盖');
  const next={recordId:id,scope,kind,pack:preflight.pack,enabled:kind==='content',sourceDigest:preflight.sourceDigest,permissionDigest:preflight.permissionDigest??null,authorization:null};
  const prior=priorDraft?staged:old;
  if(kind==='content'&&rulePack(next.pack))next.enabled=prior?.enabled??old?.enabled??true;
  if(kind==='content'&&worldPack(next.pack)){
   next.enabled=prior?.enabled??old?.enabled??true;
   if(old?.scope===scope&&worldPack(old.pack)){
    const previous=old.sourceDigest===next.sourceDigest?old.previous:edition(old);
    if(previous)next.previous=previous;
   }
  }else if(old)next.previous=clone(old);
  if(kind==='native'&&prior&&prior.sourceDigest===next.sourceDigest&&prior.permissionDigest===next.permissionDigest&&stable(prior.pack.manifest)===stable(next.pack.manifest)){
   next.data=clone(prior.data??{});
   if(hasNativeGrant(prior)){next.enabled=prior.enabled;next.authorization=clone(prior.authorization);}
  }
  const replacing=kind==='content'?[old,staged].filter(Boolean):[];
  const rows=current().filter(row=>row.recordId!==id);rows.push(next);const result=await project(rows,replacing,projection?.draft?.worldlinePacks);
  if(priorDraft!==draft||!matches(base,priorBase)||!matches(storyBase,priorStory))conflict('核对期间包清单已改变，请重新导入。');
  checkRelease(result,projection);
  edit({records:rows,preflights:{...(draft?.preflights??{}),[id]:preflight},projection:result,operationId:'workshop:'+digest({base:base?.revision??0,rows:rows.map(row=>({id:row.recordId,enabled:row.enabled,sourceDigest:row.sourceDigest,authorization:row.authorization}))})});
  const differences=[...preflight.differences];
  if(next.previous&&worldPack(next.pack)&&old.sourceDigest!==next.sourceDigest)
   differences.push('世界包 '+old.pack.manifest.version+' → '+next.pack.manifest.version+'。保存后保留替换前的一版，故事进度和已填数据不回退。');
  if(kind==='native'&&prior&&stable(prior.pack.manifest)!==stable(next.pack.manifest))
   differences.push('清单已变化。请重新核对版本、发布者、宿主范围和依赖，授权后再启用。');
  if(kind==='content'&&(preflight.pack.manifest.dependencies?.length||preflight.pack.manifest.capabilities.includes('worldline.pack')||rulePack(next.pack))){
   const {manifest}=preflight.pack;
   differences.push((scope==='story'?'本故事':'全局')+' · '+manifest.id+' '+manifest.version+' · 宿主 '+manifest.host_range+' · 声明能力 '+manifest.capabilities.join('、'));
   const providers=new Map(result.receipts.map(r=>[r.packageId,r.version]));
   for(const dep of manifest.dependencies??[])differences.push(manifest.id+' 需要 '+dep.id+'（'+dep.range+'），本次核对 '+providers.get(dep.id));
  }
  return {...clone(next),differences,mapping,previous:old?clone(old):null,impact:workshopImpact(rows,id)};
 }
 async function restorePrevious(id,expectedDigest){
  const row=records.find(item=>item.recordId===id);
  if(draft||!row?.previous||!expectedDigest||row.sourceDigest!==expectedDigest)
   fail('WORKSHOP_RESTORE_STALE','清单或草稿已改变，请核对当前版本后再恢复。');
  const checked=await assembler.preflight(row.previous.pack);
  if(checked.sourceDigest!==row.previous.sourceDigest||checked.pack.manifest.id!==row.pack.manifest.id||!worldPack(checked.pack))
   fail('WORKSHOP_RESTORE_SOURCE','上一版与保留的登记摘要不符，已保留当前版本。');
  if(draft||!records.includes(row))fail('WORKSHOP_RESTORE_STALE','清单已改变，请重新核对。');
  const result=await stage(checked.pack,row.scope);
  release.restores++;
  return result;
 }
 function setEnabled(id,enabled){const rows=current(),row=rows.find(row=>row.recordId===id);if(!row)fail('WORKSHOP_MISSING','扩展包不存在');if(row.kind==='native'&&enabled){if(!hasNativeGrant(row))fail('NATIVE_PLUGIN_AUTHORIZATION','请先核对代码摘要与权限并明确授权');nativeHost?.check?.(row.pack);}row.enabled=!!enabled;edit({records:rows,operationId:'workshop:'+digest({base:base?.revision??0,rows:rows.map(row=>({id:row.recordId,enabled:row.enabled,sourceDigest:row.sourceDigest,authorization:row.authorization}))})});}
 function authorize(id,accepted){const rows=current(),row=rows.find(row=>row.recordId===id);if(!row||row.kind!=='native')fail('NATIVE_PLUGIN_MISSING','程序包不存在');row.authorization=accepted===true?{accepted:true,sourceDigest:row.sourceDigest,permissionDigest:row.permissionDigest}:null;if(accepted!==true)row.enabled=false;edit({records:rows});}
 function remove(id){const rows=current();workshopImpact(rows,id);const removed=new Set([id]);let changed=true;while(changed){changed=false;for(const row of rows)if(!removed.has(row.recordId)&&row.pack.manifest.dependencies?.some(dependency=>removed.has(packageId(typeof dependency==='string'?dependency:dependency.id)))){removed.add(row.recordId);changed=true;}}edit({records:rows.filter(row=>!removed.has(row.recordId))});}
 function discard(){draft=null;}
 function legacyList(){return [['global',base],['story',storyBase]].flatMap(([scope,source])=>Object.entries(source?.state?.tables?.T_PREF_SCOPES??{}).filter(([,row])=>row.values?.owner_type==='extension_pack').map(([id,row])=>({id,scope,name:row.values.name??id,enabled:row.values.enabled!==false})));}
 async function migrateLegacy(recordId,scope='global'){const source=scope==='story'?storyBase:base,row=source?.state?.tables?.T_PREF_SCOPES?.[recordId]?.values;if(row?.owner_type!=='extension_pack')fail('WORKSHOP_LEGACY','旧扩展记录不存在');let pack;try{pack=JSON.parse(row.tag_config_json);}catch{fail('WORKSHOP_LEGACY','旧扩展记录不是有效 JSON');}const result=await stage(pack,scope);edit({records:current(),removeLegacy:[...(draft?.removeLegacy??[]),{recordId,scope}]});return result;}
 async function prepareSave(config){
  if(!draft)return null;
  checkOrigin();
  const editing=draft,original=base,originalStory=storyBase;
  const [latest,latestStory]=await Promise.all([store.read(),storyStore?.read()??Promise.resolve(null)]);
  const checkCurrent=()=>{
   if(editing!==draft||!matches(original,base)||!matches(originalStory,storyBase)||latest.contextKey!==base.contextKey||latestStory?.contextKey!==storyBase?.contextKey)
    conflict('故事或草稿已改变，请核对原故事和草稿后重试。');
   if(!matches(latest,base)||!matches(latestStory,storyBase))
    conflict('扩展包已被另一页面更新，请刷新后重试');
  };
  checkCurrent();
  const previousProjection=await project(records),projection=await project(editing.records,[],previousProjection.draft.worldlinePacks);
  checkCurrent();
  const localFingerprint=(row,scope)=>row.group==='USER'?{text:row.text,name:row.name,enabled:row.enabled,evidence_quote:row.evidence_quote??'',tag_id:row.tag_id??'',owner_type:row.owner_type??'user',scope_type:row.scope_type??scope,subject_ref:row.subject_ref??'',projection_tier:row.projection_tier??'',strength:row.strength??2,desired_frequency_weight:row.desired_frequency_weight??1,applicable_context:row.applicable_context??'',exceptions:row.exceptions??'',tag_config_json:row.tag_config_json??'',confirmation_state:row.confirmation_state??'confirmed'}:{text:row.text,enabled:row.enabled,...(row.kind==='custom'?{name:row.name}:{})};
  for(const [scope,source]of [['global',latest],['story',latestStory]]){if(!source)continue;const owned=contributedPreferenceRows(records.filter(row=>row.scope===scope)),stored=preferenceTextRows(source.state);for(const key of Object.keys(owned)){const expected=previousProjection.draft.preferenceTexts[key];if(expected&&(!stored[key]||stable(localFingerprint(expected,scope))!==stable(localFingerprint(stored[key],scope))))fail('WORKSHOP_LOCAL_CONFLICT','包派生偏好已在其他编辑器修改或删除，请先处理冲突：'+key);}}
  const changes=[...workshopProjectionChanges(records,draft.records,projection,'global',latest.state),...(draft.removeLegacy??[]).filter(row=>row.scope==='global').map(row=>({tableId:'T_PREF_SCOPES',recordId:row.recordId,remove:true}))],storyChanges=storyBase?[...workshopProjectionChanges(records,draft.records,projection,'story',latestStory?.state),...(draft.removeLegacy??[]).filter(row=>row.scope==='story').map(row=>({tableId:'T_PREF_SCOPES',recordId:row.recordId,remove:true}))]:[];
  if(!changes.length&&!storyChanges.length){draft=null;return null;}
  const schema=checkRelease(projection,previousProjection,latestStory,storyChanges.length>0);
  const operationId='workshop:'+digest({revision:base.revision,changes}),story=storyChanges.length?{expectedRevision:storyBase.revision,contextKey:storyBase.contextKey,operationId:'tisya-workshop-story:'+digest({revision:storyBase.revision,changes:storyChanges}),changes:storyChanges,schema}:null;
  draft.pendingProjection=projection;
  return {expectedRevision:base.revision,contextKey:base.contextKey,operationId,changes,story,projection,migratedConfig:onConfigMigration?onConfigMigration(config,draft):config};
 }
 async function committed(result,storyResult,{finalize=true}={}){
  // A replay may return the current database, not the edition we proposed.
  // Never publish a stale projection into another visit or over a newer package.
  checkOrigin(result,storyResult);
  if(!draft?.pendingProjection)conflict('保存中的草稿已改变，请重读当前故事。');
  const accept=(value,prior)=>{
   if(!value)return prior;
   if(value.contextKey!==prior?.contextKey||value.revision<prior.revision)
    conflict('保存回执与当前工作区不符，请重读当前故事。');
   return {state:clone(value.state),revision:value.revision,contextKey:value.contextKey};
  };
  const currentBase=accept(result,base),currentStory=accept(storyResult,storyBase);
  const saved=[...workshopPackageRows(currentBase.state),...workshopPackageRows(currentStory?.state,'story')];
  for(const scope of ['global','story']){
   if(!finalize&&!(scope==='story'?storyResult:result))continue;
   if(packageChanges(saved,draft.records,scope).length)
    conflict('回执里的包与待保存版本不同，未切换版本。请重新核对。');
  }
  const pendingProjection=draft.pendingProjection;
  base=currentBase;storyBase=currentStory;records=saved;
  if(finalize){
   draft=null;
   const request=++refreshId;
   // Plugin activation may write its own data. Only a new publication can
   // supersede the content projection and its associated rules.
   await publish(records,pendingProjection,()=>request===refreshId);
  }else{
   if(result)draft.origin.global=stamp(base);
   if(storyResult)draft.origin.story=stamp(storyBase);
  }
 }
 async function projectState(state,storyState=null){return project([...workshopPackageRows(state),...workshopPackageRows(storyState,'story')]);}
 async function nativeStorage(id,operation,values={},checkLive=()=>{}){
  const latest=await store.read(),recordId=packageId(id),rows=workshopPackageRows(latest.state),row=rows.find(item=>item.recordId===recordId&&item.kind==='native');checkLive();if(!row||row.enabled!==true||!hasNativeGrant(row)||!row.pack.permissions.includes('storage'))fail('NATIVE_PLUGIN_AUTHORIZATION','程序包存储授权已失效');
  if(operation==='read')return clone(row.data??{});if(operation!=='write'||!values||typeof values!=='object'||Array.isArray(values))fail('NATIVE_PLUGIN_STORAGE','程序包存储必须是普通对象');
  const next={...row,data:clone(values)},changes=[{tableId:'T_PREF_SCOPES',recordId,values:rowFor(next)}],result=await store.commit({operationId:'tisya-native-storage:'+id+':'+digest({revision:latest.revision,values}),expectedRevision:latest.revision,contextKey:latest.contextKey,changes});
  // Replays can return a newer database. Only rebase the single unchanged
  // native row on a direct successor, never a removal, revocation or upgrade.
  const saved=workshopPackageRows(result.state),written=saved.find(item=>item.recordId===recordId);
  release.checks++;
  if(result.contextKey!==latest.contextKey||result.revision!==latest.revision+1||
    !written||stable(rowFor(written))!==stable(changes[0].values))
   conflict('程序包存储回执已过期，请重新读取。');
  if(matches(base,latest)){
   base={revision:result.revision,contextKey:result.contextKey,state:clone(result.state)};
   records=[...saved,...records.filter(item=>item.scope==='story')];
  }
  if(draft&&matches(base,result)&&matches(draft.origin.global,latest)){
   const staged=draft.records.find(item=>item.recordId===recordId&&item.scope==='global');
   if(staged&&stable(rowFor(staged))===stable(rowFor(row))&&
     !packageChanges(rows,saved,'global').some(change=>change.recordId!==recordId)){
    draft={...draft,origin:{...draft.origin,global:stamp(result)},
     records:draft.records.map(item=>item===staged?{...item,data:clone(written.data)}:item)};
   }
  }
  release.code='OK';
  return clone(written.data);
 }
 return {refresh,list,restorePrevious,releaseReport:()=>({...release}),legacyList,migrateLegacy,stage,setEnabled,authorize,remove,discard,prepareSave,committed,projectState,nativeStorage,registrations:id=>nativeHost?.registrations(id)??[],invoke:(key,input,signal)=>nativeHost.invoke(key,input,signal),hasChanges:()=>!!draft,appearance:()=>clone(projection?.draft?.appearance??{}),themes:()=>clone(projection?.draft?.themes??[]),fonts:()=>clone(projection?.draft?.fonts??[]),effects:()=>clone(projection?.draft?.effects??[]),tagPacks:()=>[...(projection?.draft?.tagPacks??[]),...(projection?.tagPack?[projection.tagPack]:[])].map(clone),impact:id=>workshopImpact(current(),id)};
}

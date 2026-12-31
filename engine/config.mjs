import {sceneLength} from './scene-preferences.mjs';
import {applyGeneration,assertGeneration,validateGeneration} from './generation.mjs';
import {storyAvatar,projectDatabaseIdentity,readProseIdentity} from './identity.mjs';
import {validateStoryLibraries} from './template-book.mjs';
import {applyPreferences,validatePreferences,effectivePreferences,wishPreferences,preferenceWishSlot} from './preferences.mjs';
import {configureRenderingResources,renderingResources} from '../rendering-resources.js';
import {applyOutputConfiguration} from './output-config.mjs';
import {NARRATIVE_SOURCE_ROUTING,resolveNarrativeIntakeText} from './narrative-source-policy.mjs';
import {compilePromptLayerPlan,resolvePromptLayerText,promptLayerOf} from './prompt-layers.mjs';
import {mergeConfigurationIntoGuide} from './request-layers.mjs';
import {normalizeRuleReferences,assertRuleReferencesNormalized} from './rule-references.mjs';
import {createPromptSourceMap} from './request-layers.mjs';
import {resolveProseStyleText} from './prose-style-policy.mjs';
import original from '../presets/Tisya-Matrix.json' with {type:'json'};
import configuration from './configuration.json' with {type:'json'};
import {clone,fail,digest,asError} from './common.mjs';
import {DEFAULT_TAGS,validateTags,rewriteTagReferences,configureTags} from './tags.mjs';
import {migrateLegacyPreferenceConfig} from './legacy-migration.mjs';
import {normalizeSinglePreferenceChoiceArrays} from './preference-identity.mjs';
export {configuration};
export const CONFIG_KEY='tisya_matrix_configuration';
const BODY_BLOCK_ROUTES={
 DIALOGUE:'  <body>中的直接对白 => @BODY.BLOCK.DIALOGUE;',
 THOUGHT:'  <body>中已获准展开的内心独白 => @BODY.BLOCK.THOUGHT;',
 TRANSLATION:'  世界观与人物语言能力支持且对白确有需要（外语或古语）\n    => 先写原语，紧接下一段使用 @BODY.BLOCK.TRANSLATION;'
};
const BODY_BLOCK_ROUTE_MARKER=/^[ \t]*@BODY\.BLOCK\.ROUTE\.(DIALOGUE|THOUGHT|TRANSLATION):=on;?[ \t]*\r?\n?/gm;
const routeBlock=routes=>routes.size?'@BODY.BLOCK.ROUTE := {\n'+Object.entries(BODY_BLOCK_ROUTES).filter(([id])=>routes.has(id)).map(([,line])=>line).join('\n')+'\n};\n\n':'';
export const REPLY_ENVELOPE_RULE=`@ENVELOPE :: Whole response boundary
可见回复从 <reply> 开始，到 </reply> 结束。根块前后不得有任何内容，包括空白、说明、触发符、变量更新、代码围栏或第二根块。
body 保留原卡内联显示标记；extra 按原顺序容纳完整独立面板及唯一 cells、vars 子块。沿用显示标签原名、字段顺序、同组关系与内容；“正文结束前”“消息末尾”或旧 context 中的独立面板均归 extra。每组件只输出一次。
显示标签直接输出供正则渲染，不包裹代码围栏，不复制 HTML、CSS 或 JavaScript 替换模板；字面代码示例除外。extra 显示不编段号，cells／archive 的 P 引用只指向 body 段落。
@BODY.BLOCK := {
  COMMON := {
    NUMBER := 普通正文和区块共用从 1 起的连续段号;
    HEADER := N 【区块名称/角色名#情绪/备注@特效1@特效2】，紧接区块内容;
    FIELDS := 角色填内容归属；情绪填当下状态；备注填简短场景线索；特效按播放顺序引用已登记的名称;
    OPTIONAL := 缺省字段省略；只有备注时写 N 【区块名称//备注】;
  };

  DIALOGUE := {
    NAME := 对白;
    CONTENT := 用人物自己的措辞和节奏写完整发言。旁白另起段。
  };

  THOUGHT := {
    NAME := 心声;
    CONTENT := 用第一人称写眼前触发的念头和感受，遵守主控心理权限与人物知情范围。
  };

  TRANSLATION := {
    NAME := 翻译;
    CONTENT := 只填默认叙事语言的译文，保留原句的语气、称谓和信息量。
    SCENE := 原文与译文算同一次发言，人物知情按原文和在场条件判定。
  };
};
cells／vars 只放机器数据，完整 UpdateVariable 仅入 vars；显示标记不入机器块。
开局／创角触发符仅在本轮明确请求时按内联／独立面板归属输出，普通续写沿当前场景继续。
@END_ENVELOPE`;
function withReplyEnvelope(text,routes){return String(text)
 .replace(/^\[FINAL_BODY_FORMAT\]\n[\s\S]*?^\[\/FINAL_BODY_FORMAT\]\n?/gm,'')
 .replace(/^@ENVELOPE :: Whole response boundary\n[\s\S]*?^@END_ENVELOPE\n?/gm,'')
 .replace('[REGISTRY]','[REGISTRY]\n'+REPLY_ENVELOPE_RULE.replace('@BODY.BLOCK :=',routeBlock(routes)+'@BODY.BLOCK :='));}
export const MATRIX_REVISION=digest({original,identity_slots:2,engine:'tisya-matrix-js-v4-unified-avatar-wish-history',reply_envelope:REPLY_ENVELOPE_RULE,body_block_routes:BODY_BLOCK_ROUTES,narrative_source_routing:NARRATIVE_SOURCE_ROUTING,tool_call_recurse_limit:configuration['生成参数与输出设置'].tool_call_recurse_limit});
export function matrixPreset(){
 const p=clone(original);p.name='Tisya';p.tool_call_recurse_limit=configuration['生成参数与输出设置'].tool_call_recurse_limit;p.extensions={tisya_builtin:{revision:MATRIX_REVISION,automatic_effort:1},tisya_matrix:{version:1}};
 for(const row of p.prompts){
  if(typeof row.content==='string')row.content=resolvePromptLayerText(row.identifier,resolveNarrativeIntakeText(row.identifier,row.content));
  if(row.identifier==='main')row.content=row.content.replace('@U:={id:user,','@U:={id:contractor,');
  if(row.identifier==='personaDescription'){row.enabled=false;}
  else if(typeof row.content==='string')row.content=row.content.replaceAll('`personaDescription`','`tisya_user_identity`');
 }
 const registry=p.prompts.find(row=>row.identifier==='tisya_registry');
 registry.content=registry.content.replace(/<切入维度：[^>]+>/g,'<自由命名的切入点，可留空>')
  .replace(/<挑个心情[^>]*>|<换个新鲜心情>/g,'@rendering{表情ID}');
 registry.content=withReplyEnvelope(registry.content,new Set(['TRANSLATION']));
 const personaAt=p.prompts.findIndex(row=>row.identifier==='personaDescription');p.prompts.splice(personaAt+1,0,{...clone(original.prompts[personaAt]),identifier:'tisya_user_identity',name:'user · 故事身份（世界书绑定）',system_prompt:false,marker:false,enabled:true,role:'system',content:'{{tisya_user_identity}}'});
 for(const entry of p.prompt_order)entry.order=entry.order.flatMap(row=>row.identifier==='personaDescription'?[{...row,enabled:false},{...row,identifier:'tisya_user_identity',enabled:true}]:[row]);
 return p;
}
export const isMatrixPreset=source=>source?.prompts?.some(p=>p.identifier==='tisya_user_identity')===true;
export const baseline=matrixPreset();
export const materialNames=[...new Set(baseline.prompts.flatMap(p=>[...(p.content??'').matchAll(/\{\{(tisya_[\w]+)\}\}/g)].map(m=>m[1])))];
export function createConfiguration({getContext,persist,assertIdle=()=>{}}){
 let saving=null;
 function key(){const c=getContext();return JSON.stringify([c.groupId?'group':'character',String(c.groupId??c.characterId??''),String(c.chatId)]);}
 function story(all){
  const keys=[key(),...(getContext().chatMetadata?.tisya_engine?.origin_chat_keys??[])];
  const normalize=k=>{try{return JSON.stringify(JSON.parse(k).map(String));}catch{return k;}};
  const names=Object.keys(all.stories??{});
  for(const candidate of keys){
   const wanted=normalize(candidate);
   const found=names.find(k=>normalize(k)===wanted);
   if(found)return all.stories[found];
  }
  return {userBinding:null,userName:'',wish:''};
 }
 // Replay revalidates while it plays. Read live scope without copying every
 // story or retaining a cached authorization after a binding change.
 function selectedStory(){
  const all=getContext().extensionSettings[CONFIG_KEY]??{format:1};
  if(all.format!==1)fail('CONFIG_VERSION','新版配置格式不受支持');
  return story(all)??{};
 }
 function playerBinding(){return clone(selectedStory().userBinding);}
 function activeBinding(){return clone(storyAvatar({story:selectedStory()}).binding);}
 function extensionScope(){
  const all=getContext().extensionSettings[CONFIG_KEY]??{format:1};
  if(all.format!==1)fail('CONFIG_VERSION','新版配置格式不受支持');
  const current=story(all)??{};
  return {ownerId:storyAvatar({story:current}).binding?.entityId??null,
   worldId:current.phoneWorld?.worldId??null,outputConfigId:current.outputConfigId??null};
 }
 function dialogueDisplay(){
  const ctx=getContext(),all=ctx.extensionSettings[CONFIG_KEY]??{},current=story(all);
  const blocks=effectivePreferences({playDefaults:all.playDefaults,story:current}).choices['S09-Blocks'];
  return {namedDialogue:isMatrixPreset(ctx.chatCompletionSettings)&&!!blocks?.includes('S09-Dialogue'),playerDialogueNames:[ctx.name1,current.userName].filter(Boolean)};
 }
 function read(){const all=getContext().extensionSettings[CONFIG_KEY]??{format:1,tags:{...DEFAULT_TAGS},aliases:[],prompts:{},generation:{},stories:{},revision:0};if(all.format!==1)fail('CONFIG_VERSION','新版配置格式不受支持');return {...clone(all),story:clone(story(all)),contextKey:key()};}
 function validate(next){validatePreferences(next.playDefaults);validatePreferences(next.story?.play);validatePreferences(effectivePreferences(next));validateGeneration(next.generation??{},getContext());renderingResources(next.resources??[]);validateStoryLibraries(next);validateTags(next.tags);return clone(next);}
 async function save(next){
  if(saving)fail('CONFIG_BUSY','上一项配置保存尚未结束');assertIdle();const c=getContext(),scope=key(),previous=c.extensionSettings[CONFIG_KEY],hadPrevious=Object.hasOwn(c.extensionSettings,CONFIG_KEY),before=read();
  if(next.contextKey!==undefined&&next.contextKey!==scope)fail('CONFIG_SCOPE','配置草稿属于另一聊天，请重新打开配置');
  if(next.revision!==before.revision)fail('CONFIG_CONFLICT','配置已被其他页面更新，请重新打开');
  validate(next);
  for(const [id,row]of Object.entries(before.playDefaults?.textOverrides??{})){const updated=next.playDefaults?.textOverrides?.[id];if(row.group==='USER'&&updated&&updated.evidence_quote!==row.evidence_quote)fail('PREFERENCE_EVIDENCE','原始反馈不可被改写；请另建反馈条目');}
  const value=clone(next);value.tags=validateTags(value.tags);value.aliases=[...before.aliases];if(JSON.stringify(value.tags)!==JSON.stringify(before.tags))value.aliases.push(before.tags);value.aliases=[...new Map(value.aliases.map(a=>[JSON.stringify(a),a])).values()];value.stories??={};value.stories[scope]=value.story;delete value.story;delete value.contextKey;value.revision++;
  const undoGeneration=applyGeneration(c,value.generation);let release;saving=new Promise(resolve=>{release=resolve;});c.extensionSettings[CONFIG_KEY]=value;let confirmed=false;
  try{if(await persist()!==true)fail('CONFIG_SAVE','宿主尚未确认配置保存');confirmed=true;if(key()!==scope||getContext().extensionSettings!==c.extensionSettings)fail('CONFIG_SCOPE','保存期间聊天已切换；已停止当前配置操作，请重新核对');if(c.extensionSettings[CONFIG_KEY]!==value)fail('CONFIG_CONFLICT','保存期间配置已被其他位置替换');assertGeneration(c,value.generation);}
  catch(error){
   if(c.extensionSettings[CONFIG_KEY]!==value)fail('CONFIG_ROLLBACK_FAILED','保存期间配置被其他位置替换，未覆盖新内容；请重新读取持久配置核对。',{original:asError(error)});
   if(hadPrevious)c.extensionSettings[CONFIG_KEY]=previous;else delete c.extensionSettings[CONFIG_KEY];undoGeneration();
   if(confirmed)try{if(await persist()!==true)throw Error('宿主尚未确认恢复原配置');}catch(rollback){fail('CONFIG_ROLLBACK_FAILED','配置保存后发生冲突，恢复原配置也未获确认；请重开配置核对实际状态。',{original:asError(error),rollback:asError(rollback)});}
   throw error;
  }finally{saving=null;release();}
  configureTags(value.tags,value.aliases);configureRenderingResources(value.resources??[]);return read();
 }
 async function migrateLegacy(){
  const c=getContext(),legacy=c.extensionSettings['缇斯亚配置']?.游玩偏好,before=read(),next=legacy===undefined?clone(before):migrateLegacyPreferenceConfig(legacy,before);let normalized=0;
  for(const scope of ['playDefaults','story']){
   const owner=scope==='story'?next.story?.play:next.playDefaults,result=normalizeSinglePreferenceChoiceArrays(owner);if(!result.changed)continue;
   if(scope==='story')next.story.play=result.value;else next.playDefaults=result.value;normalized+=result.changed;
  }
  const saved=JSON.stringify(next)!==JSON.stringify(before);if(saved)await save(next);
  if(legacy===undefined)return normalized?{migrated:false,changed:true,normalizedSingleChoices:normalized}:{migrated:false};
  // Only a fully validated current configuration may retire the old owner.
  const live=getContext();if(live.extensionSettings!==c.extensionSettings)fail('CONFIG_SCOPE','迁移期间设置来源已变化，旧数据仍保留');
  c.extensionSettings['缇斯亚配置'].schema=2;
  delete c.extensionSettings['缇斯亚配置'].游玩偏好;
  if(Object.keys(c.extensionSettings['缇斯亚配置']).length===0)delete c.extensionSettings['缇斯亚配置'];
  if(await persist()!==true)fail('CONFIG_SAVE','新版偏好已保存，但旧配置删除未获宿主确认；下次将幂等重试');
  return {migrated:true,changed:saved,...(normalized?{normalizedSingleChoices:normalized}:{})};
 }
 configureTags(read().tags,read().aliases);configureRenderingResources(read().resources??[]);return {read,save,pending:()=>saving,validate,playerBinding,activeBinding,dialogueDisplay,extensionScope,migrateLegacy};
}
export function compilePromptText(text,config,slots={}){
 // Expand injected material before resolving the protagonist macro inside it.
 text=text.replace(/\{\{(tisya_[\w]+)\}\}/g,(_,name)=>Object.hasOwn(slots,name)?slots[name]:'');
 const tags=validateTags(config.tags);
 const protagonist=slots.tisya_user_name||config.story.userName||'{{user}}';
 return text.split(/(\[MULTIMEDIA\][\s\S]*?\[\/MULTIMEDIA\])/g).map(part=>part.startsWith('[MULTIMEDIA]')?part:rewriteTagReferences(part.replaceAll('{{user}}',protagonist),DEFAULT_TAGS,tags)).join('');
}
// The workspace may prepare the authored rows before a generation exists.
// Bind identities, conditions and other dynamic materials only at dispatch.
// Each binding owns its mutable final directory, even for the same plan.
export function preparePromptPlan(source,config,slots={}){
 const out=clone(source);
 const stockRows=new Map(baseline.prompts.map(row=>[row.identifier,row.content])),authoredSlots=new Set();
 for(const p of out.prompts){
  if(Object.hasOwn(config.prompts,p.identifier)){const raw=config.prompts[p.identifier];p.content=resolveProseStyleText(p.identifier,raw);if(p.content===raw&&raw!==stockRows.get(p.identifier))authoredSlots.add(p.identifier);}
  else if(typeof p.content==='string'){
   const raw=p.content,resolved=resolveProseStyleText(p.identifier,raw);
   if(resolved===raw&&raw!==stockRows.get(p.identifier))authoredSlots.add(p.identifier);
   p.content=resolved;
  }
 }
 const routes=new Set(),order=out.order??out.prompt_order?.find(row=>row.character_id===100001)?.order;
 const scene={disabled:!!order?.some(entry=>!entry.enabled&&/^tisya_(pref_|registry$|creative_guide$)/.test(entry.identifier))};
 const parameters=applyPreferences(out.prompts,config,slots.tisya_preference_texts?JSON.parse(slots.tisya_preference_texts):{},{authoredSlots,fallbackEntries:baseline.prompts,scene});
 out.sceneDiagnostic=source.layerPlan&&source.sceneDiagnostic&&scene.diagnostic?.code==='SCENE_AUTHORED'?clone(source.sceneDiagnostic):scene.diagnostic;
 const previous=id=>source.layerPlan?.entries?.find(entry=>entry.identifier===id&&entry.enabled)?.content;
 const enabled=order?new Set(order.filter(row=>row.enabled).map(row=>row.identifier)):null;
 for(const row of out.prompts){
  if(row.marker||typeof row.content!=='string')continue;
  // A compiled narrative slot has already handed its marker to the registry.
  // Keep that route only on recompilation of the same enabled language rule.
  if(row.identifier==='tisya_pref_narrative'&&source.layerPlan&&row.enabled!==false&&(!enabled||enabled.has(row.identifier))
     &&!Object.hasOwn(config.prompts,row.identifier)&&effectivePreferences(config).choices.N11==null
     &&row.content===previous(row.identifier)&&previous('tisya_registry')?.includes(BODY_BLOCK_ROUTES.TRANSLATION)
     &&out.prompts.find(p=>p.identifier==='tisya_registry')?.content===previous('tisya_registry')){
   routes.add('TRANSLATION');
  }
  row.content=row.content.replace(BODY_BLOCK_ROUTE_MARKER,(_,id)=>{
   if(row.enabled!==false&&(!enabled||enabled.has(row.identifier)))routes.add(id);
   return '';
  });
 }
 if(slots.tisya_output_configuration)applyOutputConfiguration(out.prompts,JSON.parse(slots.tisya_output_configuration),{personLocked:effectivePreferences(config).choices.N02!=null});
 if(['min_length','max_length','actions_min','actions_max'].some(key=>parameters[key]!=null))applyOutputConfiguration(out.prompts,parameters);
 const bounds=out.prompts.find(p=>p.identifier==='tisya_registry')?.content?.match(/^<body min="(\d+)" max="(\d+)"/m);
 for(const p of out.prompts){if(p.marker)continue;
  // Effective Pref_* entries own body configuration; the registry references
  // them without appending a second compiled copy.
  if(scene.diagnostic?.code==='SCENE_J'&&p.identifier==='tisya_pref_plot')p.content=sceneLength(p.content,bounds);
  p.content=p.identifier==='tisya_registry'?withReplyEnvelope(p.content??'',routes):resolvePromptLayerText(p.identifier,resolveNarrativeIntakeText(p.identifier,p.content??''));
 }
 return (values,wish=preferenceWishSlot(config,values))=>{
  const result={...out,prompts:out.prompts.map(row=>({...row}))};
  const materials={...values,tisya_contractor_wish:wish};
  for(const p of result.prompts){
   if(p.marker)continue;
   p.content=compilePromptText(p.content,config,materials);
   if(promptLayerOf(p)==='dream')continue;
   p.content=normalizeRuleReferences(p.content??'');
   assertRuleReferencesNormalized(p.content??'');
  }
  result.layerPlan=compilePromptLayerPlan(result);
  return result;
 };
}
export function compilePrompts(source,config,slots){
 return preparePromptPlan(source,config,slots)(slots);
}
export async function identitySlots(ctx,config,persona,databaseSnapshot=null){
 const story=config.story,slots={},avatar=storyAvatar(config);if(avatar.mode==='bound'&&!avatar.binding)fail('USER_BINDING_REQUIRED','请在“用户身份”选择基点书的【角色】档案');let bound='',name=story.userName||'user';
 if(avatar.binding?.database){const snapshot=databaseSnapshot??await ctx.tisyaReadDatabase?.();if(!snapshot)fail('USER_DATABASE_MISSING','当前表单尚未读取，角色资料没有使用旧书替代');const projection=projectDatabaseIdentity(snapshot,avatar.binding);name=projection.name;bound=projection.text;}
 else if(avatar.binding?.sourceMode==='prose'){const projection=await readProseIdentity(ctx,avatar.binding);name=projection.name;bound=projection.text;}
 else if(avatar.binding)fail('USER_BINDING','请在用户身份页重新预览并采用基点人物原文，或选择当前表单人物');
 slots.tisya_user_identity=avatar.binding?('[USER.IDENTITY]\n故事主角：'+name+'\n'+bound+'\n[/USER.IDENTITY]'):'';
 slots.tisya_user_name=avatar.binding?name:'';
 const wish=wishPreferences({...config,story:{...story,wish:persona}});
 slots.tisya_contractor_wish=wish?['[CONTRACTOR.WISH]','@U 为屏幕外的契约者与读者。',wish,'[/CONTRACTOR.WISH]'].join('\n'):'';return slots;
}
// Native messages may have merged system entries. Replace each enabled preset
// fragment exactly once after native macros, while preserving every history row.
export function applyCompiledMessages(messages,source,compiled,expand=s=>s){
 const out=clone(messages),order=source.order??source.prompt_order?.find(o=>o.character_id===100001)?.order??[],enabled=new Set(order.filter(x=>x.enabled).map(x=>x.identifier)),next=new Map(compiled.prompts.map(p=>[p.identifier,p])),sourceMap=createPromptSourceMap(out,source,{expand}),edits=[];
 for(const p of source.prompts){if(p.marker||p.enabled===false||!enabled.has(p.identifier))continue;const a=expand(p.content??'').trim(),b=expand(next.get(p.identifier)?.content??'').trim();if(a===b||!a)continue;
  const matches=sourceMap.find(a,{role:p.role??'system'}).found;
  if(matches.length!==1)fail('PROMPT_MATCH','预设条目在最终请求中缺失或重复，未猜测替换',{identifier:p.identifier,matches:matches.length});
  const edit={...matches[0],text:b};if(edits.some(other=>edit.globalStart<other.globalEnd&&other.globalStart<edit.globalEnd))fail('PROMPT_OVERLAP','待编译预设片段重叠，未猜测拆分',{identifier:p.identifier});edits.push(edit);
 }
 for(const part of sourceMap.parts){
  let value=part.text;for(const edit of edits.filter(row=>row.part===part).sort((a,b)=>b.start-a.start))value=value.slice(0,edit.start)+edit.text+value.slice(edit.end);
  if(part.partIndex===null)part.message.content=value;else part.message.content[part.partIndex].text=value;
 }
 return out;
}

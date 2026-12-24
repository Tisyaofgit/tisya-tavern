import {matrixPreset} from './engine/config.mjs';
const bundled=matrixPreset();
import {keepPresetConnection} from './preset-connection.js';
import {presetLoadMismatch} from './preset-load-check.js';
import {resolveProseStyleText} from './engine/prose-style-policy.mjs';
import {BLANK_HOST_PROMPT_FIELDS,LEGACY_HOST_NEW_CHAT_PROMPT,REASONING_SETTING_FIELDS} from './preset-fields.js';

export const BUILTIN_PRESET_NAME='Tisya';
export const BUILTIN_PRESET_REVISION=bundled.extensions.tisya_builtin.revision;
const clone=value=>structuredClone(value);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const updateError=(message,saved=false)=>Object.assign(Error(message+'。请点“更新 Tisya 预设”重试。'),{tisyaPresetUpdate:true,tisyaPresetSaved:saved});
const fail=message=>{throw updateError('Tisya 内置预设同步失败：'+message);};
const inFlight=new WeakMap();
const shippedPrompts=new Map(bundled.prompts.map(row=>[row.identifier,row]));
function installedMatrix(value){
 return object(value)&&value.extensions?.tisya_matrix?.version===1&&typeof value.extensions?.tisya_builtin?.revision==='string'&&Array.isArray(value.prompts)&&value.prompts.every(row=>object(row)&&typeof row.identifier==='string')&&new Set(value.prompts.map(row=>row.identifier)).size===value.prompts.length&&Array.isArray(value.prompt_order)&&value.prompt_order.every(group=>object(group)&&Array.isArray(group.order));
}
// Automatic effort is a real selection. Migrate legacy low once, using
// the saved preset's marker so the next release keeps a manual low.
function applyReasoningSettings(next,live,saved){
 const effort=live?.reasoning_effort??saved?.reasoning_effort??bundled.reasoning_effort;
 const oldLow=effort==='low'&&saved&&saved.extensions?.tisya_builtin?.automatic_effort!==1;
 next.reasoning_effort=oldLow?bundled.reasoning_effort:effort;
 next.show_thoughts=bundled.show_thoughts;
}
function pendingOfficialUpgrade(value){return installedMatrix(value)&&(value.extensions.tisya_builtin.automatic_effort!==1||value.prompts.some(row=>resolveProseStyleText(row.identifier,row.content)!==row.content)||BLANK_HOST_PROMPT_FIELDS.some(key=>value[key]!==bundled[key])||value.new_chat_prompt===LEGACY_HOST_NEW_CHAT_PROMPT||value.show_thoughts===true);}
function updatedExtensions(saved={},live={}){
 const next={...clone(saved??{}),...clone(live??{})};
 for(const [key,value]of Object.entries(bundled.extensions))next[key]={...(object(next[key])?next[key]:{}),...clone(value)};
 return next;
}
function upgradeInstalled(previous,live){
 const next=clone(previous),source=installedMatrix(live)?live:previous;
 next.prompts=clone(source.prompts).map(row=>{
  const resolved=resolveProseStyleText(row.identifier,row.content);
  return resolved!==row.content?{...row,content:shippedPrompts.get(row.identifier)?.content??resolved}:row;
 });
 next.prompt_order=clone(source.prompt_order);
 // Migrate the two former stock limits. An active custom budget wins.
 const budget=source.openai_max_tokens??next.openai_max_tokens;
 next.openai_max_tokens=budget==null||[16384,32000].includes(Number(budget))?bundled.openai_max_tokens:budget;
 for(const key of BLANK_HOST_PROMPT_FIELDS)next[key]=bundled[key]??'';
 // candidate.29 and this release have the same identities. A missing row is
 // a deletion, not an invitation to restore it. Future new slots need an
 // explicit identity/version migration, never a blanket bundle merge.
 return next;
}

// Save through PresetManager. Its updateList always selects the saved preset;
// register the acknowledged record before an explicitly requested activation.
// Verified against TauriTavern a1855be4: preset-manager.js savePreset/getPresetList.
export function installBuiltInPreset(context,document,{isBusy=()=>false,timeout=5000,force=false,activate=false}={}){
 const manager=context.getPresetManager?.('openai');
 if(!manager)return Promise.reject(updateError('宿主的聊天补全预设接口尚未就绪'));
 if(inFlight.has(manager)){const pending=inFlight.get(manager);return activate?pending.then(receipt=>receipt.active?receipt:installBuiltInPreset(context,document,{isBusy,timeout,activate:true})):pending;}
 const operation=install().catch(error=>{error.tisyaPresetUpdate=true;throw error;}).finally(()=>inFlight.delete(manager));inFlight.set(manager,operation);return operation;
 async function install(){
  for(const key of ['getAllPresets','getCompletionPresetByName','getSelectedPresetName','getPresetList','savePreset','findPreset','selectPreset'])if(typeof manager[key]!=='function')fail('宿主缺少 '+key);
  const exists=manager.getAllPresets().includes(BUILTIN_PRESET_NAME);
  const previous=exists?manager.getCompletionPresetByName(BUILTIN_PRESET_NAME):null;
  if(exists&&!object(previous))fail('已有同名预设无法读取');
  const active=manager.getSelectedPresetName()===BUILTIN_PRESET_NAME;
  const savedCurrent=previous?.extensions?.tisya_builtin?.revision===BUILTIN_PRESET_REVISION,upgradePending=pendingOfficialUpgrade(previous)||active&&pendingOfficialUpgrade(context.chatCompletionSettings);
  if(!force&&savedCurrent&&!upgradePending&&(!activate||active)&&(!active||context.chatCompletionSettings?.extensions?.tisya_builtin?.revision===BUILTIN_PRESET_REVISION))return {name:BUILTIN_PRESET_NAME,revision:BUILTIN_PRESET_REVISION,status:'current',active};
  if(isBusy())fail('当前仍在生成，尚未覆盖预设');
  const select=typeof manager.select==='string'?document.querySelector(manager.select):(manager.select?.[0]??manager.select);
  if(select?.tagName!=='SELECT')fail('宿主预设选择器尚未就绪');
  const list=manager.getPresetList(),names=list?.preset_names;
  if(!Array.isArray(list?.presets)||!object(names))fail('聊天补全预设列表格式不受支持');
  if(exists&&(!Object.hasOwn(names,BUILTIN_PRESET_NAME)||list.presets[names[BUILTIN_PRESET_NAME]]!==previous))fail('已有预设列表与读取结果不一致');
  const before=context.eventTypes?.OAI_PRESET_CHANGED_BEFORE,after=context.eventTypes?.OAI_PRESET_CHANGED_AFTER;
  if(!before||!after||!context.eventSource?.on||!context.eventSource?.removeListener)fail('宿主缺少预设刷新事件');
  const extensions=active?context.chatCompletionSettings?.extensions:previous?.extensions;
  if(extensions!=null&&!object(extensions))fail('已有预设扩展字段格式无效');
  const write=force||!savedCurrent||upgradePending;
  const preserve=write&&!force&&installedMatrix(previous);
  const next=write?(preserve?upgradeInstalled(previous,active?context.chatCompletionSettings:null):{...clone(previous??{}),...clone(bundled)}):clone(previous);
  if(write){next.extensions=updatedExtensions(previous?.extensions,extensions);applyReasoningSettings(next,active?context.chatCompletionSettings:null,previous);}
  if(write)await manager.savePreset(BUILTIN_PRESET_NAME,next,{skipUpdate:true});
  // No speculative local mutation precedes the native save acknowledgement.
  const current=manager.getPresetList();
  if(current.presets!==list.presets||current.preset_names!==names)fail('预设列表在更新期间变化，当前载入尚未确认');
  const index=Object.hasOwn(names,BUILTIN_PRESET_NAME)?names[BUILTIN_PRESET_NAME]:list.presets.length;
  list.presets[index]=next;names[BUILTIN_PRESET_NAME]=index;
  if(![...select.options].some(option=>option.text===BUILTIN_PRESET_NAME)){
   const selected=select.value,option=document.createElement('option');option.value=String(index);option.textContent=BUILTIN_PRESET_NAME;select.appendChild(option);if(selected)select.value=selected;
  }
  if(manager.getCompletionPresetByName(BUILTIN_PRESET_NAME)?.extensions?.tisya_builtin?.revision!==BUILTIN_PRESET_REVISION)fail('原生列表读取未确认新版本');
  if(activate||manager.getSelectedPresetName()===BUILTIN_PRESET_NAME){
   if(isBusy())fail('新预设已保存，但生成正在进行；结束后再更新载入');
   await refresh();
  }
  return {name:BUILTIN_PRESET_NAME,revision:BUILTIN_PRESET_REVISION,status:write?(exists?'updated':'installed'):'refreshed',active:manager.getSelectedPresetName()===BUILTIN_PRESET_NAME};
  function refresh(){
   return new Promise((resolve,reject)=>{
    const binding=context.chatCompletionSettings.bind_preset_to_connection;
    let timer,protectedChange=false;
    const cleanup=()=>{clearTimeout(timer);context.eventSource.removeListener(before,protect);context.eventSource.removeListener(after,done);if(protectedChange){context.chatCompletionSettings.bind_preset_to_connection=binding;const input=document.getElementById('bind_preset_to_connection');if(input)input.checked=!!binding;context.saveSettingsDebounced?.();}};
    const protect=change=>{
     if(change.presetName!==BUILTIN_PRESET_NAME)return;
     protectedChange=true;keepPresetConnection({...change,settings:change.settings??context.chatCompletionSettings});
     // The selected preset owns its output budget; retain the live connection and sampling settings.
     for(const key of Object.keys(change.preset))if(!['name','prompts','prompt_order','extensions'].includes(key))delete change.preset[key];
     change.preset.openai_max_tokens=next.openai_max_tokens??bundled.openai_max_tokens;
     if(change.settingsToUpdate)change.settingsToUpdate.openai_max_tokens??=['#openai_max_tokens','openai_max_tokens',false,false];
     for(const key of BLANK_HOST_PROMPT_FIELDS){change.preset[key]=next[key]??'';if(change.settingsToUpdate)change.settingsToUpdate[key]=[bundled[key]??'',key,false,false];}
     // Keep the native selector and checkbox type so the controls reflect
     // the value actually used for generation.
     for(const key of REASONING_SETTING_FIELDS){
      change.preset[key]=next[key];
      if(change.settingsToUpdate)change.settingsToUpdate[key]??=['#openai_'+key,key,key==='show_thoughts',false];
     }
     change.preset.extensions=updatedExtensions(next.extensions,context.chatCompletionSettings.extensions);
    };
    const done=()=>{if(!protectedChange)return;cleanup();if(manager.getSelectedPresetName()!==BUILTIN_PRESET_NAME)return reject(updateError('Tisya 已保存，但当前选择在刷新时变化；请重新选中 Tisya',true));const mismatch=presetLoadMismatch(context.chatCompletionSettings,next)??REASONING_SETTING_FIELDS.map(key=>context.chatCompletionSettings[key]===next[key]?null:'推理参数未载入：'+key).find(Boolean);if(mismatch)return reject(updateError('Tisya 已保存，当前载入校验未通过：'+mismatch,true));resolve();};
    context.eventSource.on(before,protect);context.eventSource.on(after,done);
    timer=setTimeout(()=>{cleanup();reject(updateError('Tisya 已保存，但宿主预设刷新超时',true));},timeout);
    try{manager.selectPreset(manager.findPreset(BUILTIN_PRESET_NAME));}catch(e){cleanup();reject(e);}
   });
  }
 }
}

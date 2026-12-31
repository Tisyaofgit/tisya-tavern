import {createPanelSurface} from './panel-surface.js';
import {createWorldbookManagement} from './worldbook-management.js';
import {getTokenCountAsync} from '/scripts/tokenizers.js';
import * as native from '/scripts/world-info.js';
import {power_user} from '/scripts/power-user.js';
import {getCharaFilename} from '/scripts/utils.js';
import {createWorldbookStore} from './worldbook-store.js';
import {parseProgramEntry,formatProgramEntry} from './engine/worldbook-program.mjs';

// This bridge only translates one draft. The existing store owns all writes.
function entryProgram(payload){
 try{
  if(payload?.operation==='parse'&&typeof payload.content==='string')return parseProgramEntry({content:payload.content});
  if(payload?.operation==='format'&&payload.row)return formatProgramEntry(payload.row);
 }catch(error){
  if(/^BOOK_[A-Z_]+$/.test(error?.code)){
   const line=error.details?.line;
   throw Error((Number.isInteger(line)&&line>0?'第 '+line+' 行 · ':'')+error.message);
  }
 }
 throw Error('扩展条目格式无效，请检查字段。');
}

// Kept alive while hidden: switching host pages never destroys an unsaved draft.
export function createWorldbookConsole({document,getContext,persistSettings,onError,openNative,onSettings,characterLinks,conditionEngine=null,onSaved}){
 let frame=null,surface=null,port=null,dirty=false,bindingDirty=false,busy=false,disposed=false,mode='hidden';
 let desiredCharacter=null;let managementBusy=false;const manager=createWorldbookManagement({getContext,persistSettings});
 const headers=()=>getContext().getRequestHeaders();
 async function post(path,body){const response=await fetch(path,{method:'POST',headers:headers(),body:JSON.stringify(body),cache:'no-store'});if(!response.ok)throw Error(`世界书请求失败 (${response.status})：${path}`);return response.json();}
 const bindings=()=>{const c=getContext(),primary=c.characters?.[c.characterId]?.data?.extensions?.world??'',filename=c.characterId===undefined||c.characterId===null?'':getCharaFilename(c.characterId);return {primary,extra:clone(native.world_info.charLore?.find(x=>x.name===filename)?.extraBooks??[]),chat:c.chatMetadata?.world_info??'',persona:power_user.persona_description_lorebook??''};};
 const clone=x=>structuredClone(x);
 const store=createWorldbookStore({conditionEngine,native,getContext,persistSettings,getBindings:bindings,orderAvailable:()=>!!getContext().eventTypes?.WORLDINFO_ENTRIES_LOADED&&!!getContext().eventTypes?.WORLDINFO_SCAN_DONE,readFresh:name=>post('/api/worldinfo/get',{name}),listNames:async()=>{await native.updateWorldInfoList();return [...native.world_names]},sanitizeName:async name=>(await post('/api/worldinfo/sanitize-name',{name,importFilename:false})).name});
 function display(next){if(disposed)return;mode=next;surface?.show(next);}
 async function receive(ev){const {id,method,payload}=ev.data??{};if(method==='state'){dirty=!!payload?.dirty;bindingDirty=!!payload?.bindingDirty;busy=!!payload?.busy;return}if(!Number.isInteger(id))return;try{let result;if(method==='entryProgram')result=entryProgram(payload);else if(method==='load')result=await store.load();else if(method==='save')result=await store.save(payload);else if(method==='saveEntries'){if(managementBusy)throw Error('世界书管理任务尚未完成');result=await store.saveEntries(payload);}else if(method==='export')result=await manager.exportFile(store.exportBook(payload?.id));else if(['characters','bindingRead','bindingSave','importFile','deleteImpact','deleteBook','batchDeleteImpact','batchDeleteBooks','renameBook'].includes(method)){if(dirty||(bindingDirty&&method!=='bindingSave')||store.isBusy()||managementBusy)throw Error('请先保存或放弃世界书草稿，并等待当前操作完成');managementBusy=true;try{if(method==='characters')result=characterLinks.list();else if(method==='bindingRead')result=await characterLinks.read(payload.id);else if(method==='bindingSave')result=await characterLinks.save(payload);else if(method==='importFile')result=await manager.importFile(payload);else if(method==='batchDeleteImpact')result=await manager.batchImpact(payload.names);else if(method==='batchDeleteBooks')result=await manager.removeBatch(payload);else if(method==='deleteImpact')result=await manager.impact(store.exportBook(payload.id).name);else if(method==='renameBook')result=await manager.rename(payload);else result=await manager.remove(payload);}finally{managementBusy=false;}}else if(method==='tokens'){if(typeof payload?.text!=='string'||payload.text.length>4000000)throw Error('计数文本过长或无效');result=await getTokenCountAsync(payload.text);}else if(method==='display'){if(busy)throw Error('正在保存，请稍候');if(!['hidden','float','full'].includes(payload))throw Error('未知面板状态');display(payload);result=true;}else if(method==='settings'){if(busy||managementBusy||store.isBusy())throw Error('正在处理，请稍候');if(await onSettings?.()===false)throw Error('请先处理设置页草稿');display('hidden');result=true;}else if(method==='native'){if(dirty||busy)throw Error('请先保存草稿再打开原生管理');const name=payload?.id?store.exportBook(payload.id).name:null;display('hidden');openNative();if(name)await native.showWorldEditor(name);const control={rename:'world_popup_name_button',delete:'world_popup_delete'}[payload?.action];if(control){const node=document.getElementById(control);if(!node)throw Error('宿主缺少原生操作：'+payload.action);node.click();}result={opened:true};}else throw Error('未知世界书操作');if(!disposed)port?.postMessage({id,result});
 if(!disposed&&onSaved&&['save','saveEntries','importFile','deleteBook','batchDeleteBooks','renameBook'].includes(method))
  void Promise.resolve().then(onSaved).catch(e=>onError?.(e));}catch(e){if(!disposed)port?.postMessage({id,error:String(e.message??e),savedBooks:e.savedBooks??[]});}}
 function open(characterId){if(characterId)desiredCharacter=characterId;if(disposed)throw Error('世界书页面已卸载');if(!frame){frame=document.createElement('iframe');frame.id='tisya-worldbook-console';frame.title='缇斯亚世界书';surface=createPanelSurface(document,frame,{onMode:next=>{mode=next;port?.postMessage({method:'show',payload:next});}});frame.src=new URL('./worldbook/console.html',import.meta.url).href;frame.addEventListener('load',()=>{if(disposed)return;const channel=new MessageChannel();port?.close();port=channel.port1;port.onmessage=receive;port.start();frame.contentWindow.postMessage({type:'tisya-worldbook-connect',characterId:desiredCharacter},new URL(frame.src).origin,[channel.port2]);port.postMessage({method:'show',payload:mode});
    // Share only fully loaded font objects, never promises tied to this iframe.
    for(const face of document.fonts??[])if(face.family==='TisyaReading'&&face.status==='loaded')frame.contentDocument?.fonts.add(face);
   });document.body.append(frame);}else if(!dirty&&!bindingDirty&&!busy&&!managementBusy)port?.postMessage({method:'refresh'});display('full');if(characterId)port?.postMessage({method:'selectCharacter',payload:characterId});}
 const contextEvent=getContext().eventTypes?.CHAT_CHANGED;const contextChanged=()=>port?.postMessage({method:'contextChanged'});if(contextEvent)getContext().eventSource.on(contextEvent,contextChanged);
 const guard=ev=>{if(dirty||bindingDirty||busy||managementBusy){ev.preventDefault();ev.returnValue='';}};document.defaultView.addEventListener('beforeunload',guard);
 return {open,entryCommitReport:store.entryCommitReport,refreshContext:contextChanged,hide:()=>display('hidden'),isBusy:()=>busy||managementBusy||store.isBusy(),hasDraft:()=>dirty||bindingDirty,hasUnconfirmedSettings:()=>store.hasUnconfirmedSettings(),dispose(){if(busy||dirty||bindingDirty)throw Error('世界书还有未保存的修改，请先保存或放弃');disposed=true;if(contextEvent)getContext().eventSource.removeListener(contextEvent,contextChanged);port?.close();surface?.dispose();frame?.remove();frame=null;document.defaultView.removeEventListener('beforeunload',guard);},characterLinkInterface:{version:1,status:'connected',read:characterLinks?.read,save:characterLinks?.save},conditionInterface:{version:1,status:conditionEngine?'connected':'unavailable',provider:conditionEngine?.provider}};
}

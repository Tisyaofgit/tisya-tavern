import {readCreationTemplates,creationTemplateText} from '../engine/template-book.mjs';
import {enabledPresetPrompts} from '../engine/prompt-selection.mjs';
import {selectedHeartDirections} from '../heart-contract.js';
import {isOnePassPreset} from '../onepass/preset.mjs';
import {resolveOnePassSource,applyOnePassSource,applyOnePassSelectedMaterials,assertOnePassInjection} from '../onepass/injection.mjs';
import {compileNarrative} from '../narrative-bridge.js';
import {keepPresetConnection} from '../preset-connection.js';
import {TEXT_TASKS,textTaskPreset,textTaskMessages,validateTaskPreset} from '../task-envelope.js';
import {userRevisionMessages,userRevisionMaterial} from '../user-revision.js';
import {communicationMessages,appendContractorMessages,appendDeliveryMaterial} from '../communication.js';
import {revisionMessages} from '../revision.js';

import {continuityWorld,isTableContinuity} from '../tables/continuity.js';
import {archivalText} from '../engine/reply.mjs';
import {readTaskResponse,safeDiagnostic} from './stream-response.js';
import {pairedPreset,taskMessages} from '../tables/paired-preset.js';
import {slotText,SLOT_TARGETS} from '../tables/slots.js';
import {prepareNativeMvu} from './native-mvu.js';
import {outputEnabled} from '../preset.js';
import {selectedHistory,historySignature,limitNativeHistory} from './history-context.js';
import {KEY,clone,fail,plain,worldKey,registry,resolveRoute,compileSelected,resources,resourceText,contextOwner} from './core.js';
// Host APIs remain at this boundary. No credential value enters a prompt or backup.
const list=value=>Array.isArray(value)?value:Array.isArray(value?.items)?value.items:Array.isArray(value?.connections)?value.connections:Array.isArray(value?.profiles)?value.profiles:[];
// Only auxiliary calls consume these slots. A waiter owns no transport ticket,
// write lock or receipt. A cancelled call keeps its slot until the driver exits.
const serviceError=(code,message,name='Error')=>Object.assign(Error(message),{code,name});
const staleService=()=>serviceError('AUX_STALE','会话或连接已变化，旧请求已失效','AbortError');
function auxiliaryQueue(ctx){
 const limit=2,capacity=8,active=new Set(),waiting=new Set();
 let visit=0,closed=false;
 const stats={peak:0,started:0,completed:0,cancelled:0,stale:0,timeouts:0,full:0,failed:0,late:0,code:'OK'};
 function owner(){
  const c=ctx(),key=worldKey(c),{chat,chatMetadata:meta}=c,integrity=meta?.integrity,epoch=visit;
  const revision=JSON.stringify(c.extensionSettings?.[KEY]);
  return (config=true)=>{
   const now=ctx();
   if(closed||epoch!==visit||chat!==now.chat||meta!==now.chatMetadata||integrity!==now.chatMetadata?.integrity||
      !now.chatId||key!==worldKey(now)||config&&revision!==JSON.stringify(now.extensionSettings?.[KEY]))throw staleService();
  };
 }
 function pump(){
  while(!closed&&waiting.size&&active.size<limit){
   const job=waiting.values().next().value;
   waiting.delete(job);active.add(job);stats.peak=Math.max(stats.peak,active.size);
   void job.start();
  }
 }
 function run(signal,fn,check=owner(),timeout=600000){
  return new Promise((resolve,reject)=>{
   if(closed)throw staleService();
   if(signal?.aborted){stats.cancelled++;stats.code='AUX_CANCELLED';throw signal.reason;}
   if(waiting.size>=capacity){
    stats.full++;stats.code='AUX_FULL';throw serviceError('AUX_FULL','辅助请求正在排队，队列已满，本次未发送');
   }
   const controller=new AbortController(),deadline=Date.now()+timeout;
   const job={start,cancel,done:false};
   const abort=()=>cancel('cancelled','AUX_CANCELLED',signal.reason);
   const expire=()=>cancel('timeouts','AUX_TIMEOUT',serviceError('AUX_TIMEOUT','辅助请求等待超时，请核对发送记录','TimeoutError'));
   const timer=setTimeout(expire,timeout);
   signal?.addEventListener('abort',abort,{once:true});
   function finish(){
    job.done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);waiting.delete(job);
   }
   function cancel(field,code,error){
    if(job.done)return;
    finish();stats[field]++;stats.code=code;controller.abort(error);reject(error);
   }
   function guard(config=true){
    if(!job.done&&Date.now()>=deadline)expire();
    if(job.done)throw controller.signal.reason??staleService();
    check(config);
   }
   async function start(){
    try{
     guard();stats.started++;
     const result=await fn(controller.signal,guard);
     guard();finish();stats.completed++;stats.code='OK';resolve(result);
    }catch(error){
     if(job.done)stats.late++;
     else if(error?.code==='AUX_STALE')cancel('stale','AUX_STALE',error);
     else{finish();stats.failed++;stats.code='AUX_ERROR';reject(error);}
    }finally{active.delete(job);pump();}
   }
   waiting.add(job);pump();
  });
 }
 function invalidate(dispose=false){
  visit++;closed||=dispose;
  for(const job of [...waiting,...active])job.cancel('stale','AUX_STALE',staleService());
 }
 function report(){
  return {...stats,active:active.size,waiting:waiting.size,draining:[...active].filter(job=>job.done).length,limit,capacity};
 }
 return {run,invalidate,report,owner};
}

export function createHost({getContext,getAPI=()=>globalThis.__TAURITAVERN__?.api,getSource,prepareMessage=async m=>String(m.mes??''),parseRequestBody=JSON.parse,getBaseSource=async()=>getSource(),store,createParameters,projectToolTurns,isAgentEnabled=async()=>false,getProxies=()=>[],getMoods=()=>[],onError=()=>{},onSnapshot=()=>{},transport=null,getContractorMessages=()=>[]}){
 let last=null,generation=null,pendingRevision=null,pendingUserRevision=null;const snapshots=[];
 function userDirectives(){
  const pending=pendingUserRevision;if(!pending)return [];
  if(ctx().chat!==pending.chat||ctx().chat[pending.material.messageId]!==pending.user||pending.user.mes!==pending.material.current)fail('改写依据已变化，本次重投未发送');
  return userRevisionMessages(pending.material);
 }
 function transportGuard(current){const c=ctx(),settings=c.chatCompletionSettings??{},stamp=JSON.stringify([settings.chat_completion_source,c.getChatCompletionModel?.(settings),settings.secret_id,settings.custom_api_format,settings.custom_url,settings.reverse_proxy]);return ()=>{if(worldKey(ctx())!==current.key||store.read().revision!==current.revision)fail('抗截断期间聊天或配置已变化，结果未被接纳');const now=ctx().chatCompletionSettings??{};if(JSON.stringify([now.chat_completion_source,ctx().getChatCompletionModel?.(now),now.secret_id,now.custom_api_format,now.custom_url,now.reverse_proxy])!==stamp)fail('抗截断期间连接已变化，结果未被接纳');};}
 async function prepareTransport(payload,mode,current){if(!transport){if(mode&&mode!=='off')fail('抗截断通道尚未就绪，请重启应用');return null;}const guard=transportGuard(current),result=transport.prepare(payload,mode??'off');guard();if(result.plan){const budget=['verify','verify-tools'].includes(result.plan.mode)?result.payload.messages:[...result.payload.messages,{role:'system',content:JSON.stringify({tools:result.audit.nativeTools,toolConfig:result.audit.toolConfig})}];await checkBudget(budget,current.world.context.maxInputTokens,ctx());guard();}return {...result,guard};}
 function attachTransport(payload,result,snap,kind){if(!result)return;let reported=false;const state=transport.authorize(payload,result,{kind,guard:result.guard,notify:status=>{snap.transport=status;if(kind==='main'&&status.state==='error'&&!reported){reported=true;onError(Object.assign(new Error(status.label+'（'+status.errorCode+'）'),{code:status.errorCode}));}}});snap.transport=state;if(kind==='main'&&generation)generation.transport=state;}
 function observeInjection(payload,snap){if(!snap.injection)return;const source=clone(generation.source),state=generation.onePassContext;
  const stateTexts=messages=>(messages??[]).filter(m=>m.role==='system').flatMap(m=>typeof m.content==='string'?[m.content]:Array.isArray(m.content)?m.content.filter(p=>p?.type==='text').map(p=>p.text):[]).flatMap(t=>[...t.matchAll(/<ONEPASS_STATE>\s*([\s\S]*?)\s*<\/ONEPASS_STATE>/g)].map(m=>m[1].trim()));
  const binding=stateTexts(payload.messages);transport?.observeRequest?.(payload,{kind:'main',match:body=>{const actual=stateTexts(body.messages);return binding.length===1&&actual.length===1&&actual[0]===binding[0];},notify:({messages,tools,...dispatch})=>{assertOnePassInjection(messages,source,state);snap.messages=messages;snap.tools=tools;snap.dispatch=dispatch;onSnapshot(snap);}});
 }

 const api=()=>getAPI(),ctx=()=>getContext(),services=auxiliaryQueue(ctx);
 function presets(){return [...[...registry.tasks.values()].filter(t=>t.preset).map(t=>t.preset),...(ctx().getPresetManager?.('openai')?.getAllPresets?.()??[])];}
 function connections(){const m=ctx().extensionSettings.connectionManager;return [...(m?.profiles??[]).map(p=>({id:'profile:'+p.id,name:p.name,model:p.model,kind:'profile'})),...(m?.modelTargets??[]).map(p=>({id:'target:'+p.id,name:p.name,model:p.model,kind:'target'}))];}
 async function books(){return ctx().getWorldInfoNames?.()??[];}
 async function entries(book){if(typeof ctx().loadWorldInfo!=='function')fail('当前宿主缺少世界书读取接口');const value=await ctx().loadWorldInfo(book);if(!plain(value?.entries))fail('世界书读取失败：'+book);return Object.values(value.entries).map(e=>({id:'book:'+JSON.stringify([book,e.uid]),book,uid:Number(e.uid),name:e.comment||e.key?.join('、')||'条目 '+e.uid,content:String(e.content??''),keys:[...(e.key??[]),...(e.keysecondary??[])],disabled:!!e.disable,entry:e}));}
 async function searchBooks(selected,query=''){const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean),out=[];for(const book of selected)for(const e of await entries(book))if(words.every(w=>(e.name+' '+e.keys.join(' ')+' '+e.content).toLowerCase().includes(w)))out.push(e);return out;}
 async function archives(w){const c=ctx(),out=[];for(const card of c.characters??[])if(card.avatar)out.push({id:'card:'+card.avatar,name:card.name,type:'角色卡',description:card.description??card.data?.description??'',source:'角色卡',identity:card.description??card.data?.description??''});
  for(const [id,p]of Object.entries(c.powerUserSettings?.persona_descriptions??{}))out.push({id:'persona:'+id,name:c.powerUserSettings?.personas?.[id]??id,type:'用户档案',description:p.description??'',identity:p.description??'',source:'用户档案'});
  for(const book of w.context.books)for(const e of await entries(book)){// Explicitly selected book scope; all recognizable archive kinds are accepted.
   const meta=e.entry.extensions?.tisyaArchive??e.entry.tisyaArchive;let data=meta;
   if(!data){try{const p=JSON.parse(e.content);if(plain(p)&&(p.name||p.名称)&&(p.type||p.类型))data=p;}catch{}}
   if(data)out.push({id:e.id,name:data.name??data.名称??e.name,type:data.type??data.类型??'档案',description:data.description??data.介绍??'',identity:data.identity??data.description??data.身份??data.介绍??'',source:book});
  }
  for(const provider of registry.archives.values()){const rows=await provider.scan({context:c,world:clone(w)});if(!Array.isArray(rows))fail('档案扫描器返回格式无效：'+provider.id);for(const r of rows){if(!r.id||!r.name||typeof r.identity!=='string')fail('档案缺少稳定编号或身份描述');out.push({...r,id:provider.id+':'+r.id});}}
  const ids=new Set();return out.filter(r=>{if(ids.has(r.id))fail('档案编号冲突：'+r.id);ids.add(r.id);return true;});
 }
 function objectMaterials(w,all){const lines=[];if(w.controller){const row=all.find(r=>r.id===w.controller);if(!row)fail('主控档案已失效，请重新选择');lines.push('本世界 user／主控：'+row.name+'。\n'+row.identity);}for(const id of w.focus){const row=all.find(r=>r.id===id);if(!row)fail('关注档案已失效：'+id);lines.push('关注对象：'+row.name+'（'+row.type+'）。');}return lines;}
 async function resolveMaterials(d,w,task='main',options={}){w=continuityWorld(w);const key=worldKey(ctx()),selected=compileSelected(d,w,task,options),all=await archives(w);if(worldKey(ctx())!==key)fail('世界已切换');const lines=objectMaterials(w,all);
  const seen=new Set(resources(d).filter(r=>selected.ids.includes(r.id)).map(r=>resourceText(r,w))); for(const ref of w.context.entries){const rows=await entries(ref.book),r=rows.find(x=>x.uid===ref.uid);if(!r)fail('所选世界书条目已失效：'+ref.book+'/'+ref.uid);if(!seen.has(r.content)&&r.content.trim()){lines.push(r.content);seen.add(r.content);}}
  for(const r of resources(d).filter(r=>selected.ids.includes(r.id)&&r.source)){const current=(await entries(r.source.book)).find(e=>e.uid===r.source.uid);if(!current)fail('已选资源来源失效：'+r.name);if(current.content!==r.content)fail('世界书资源已更新，请在配置中预览并重新保存：'+r.name);}
  if(selected.text)lines.push(selected.text);return {text:lines.join('\n\n'),ids:selected.ids,controller:w.controller};
 }
 function nativePreset(name){const manager=ctx().getPresetManager('openai');if(name==='native')return null;if(name===null)return {prompts:[],prompt_order:[]};if(!manager.getAllPresets().includes(name))fail('所选预设已不存在：'+name);return clone(manager.getCompletionPresetByName(name));}
 function connectionSettings(route){const c=ctx(),settings=clone(c.chatCompletionSettings),ref=route.connection;if(ref==='native')return settings;const [kind,id]=[ref.slice(0,ref.indexOf(':')),ref.slice(ref.indexOf(':')+1)],bank=c.extensionSettings.connectionManager,source=kind==='profile'?bank?.profiles:kind==='target'?bank?.modelTargets:null,p=source?.find(x=>x.id===id);if(!p)fail('所选 API 连接已不存在，请重新选择');const map=c.CONNECT_API_MAP[p.api];if(!map||map.selected!=='openai'||!map.source)fail('该连接不是宿主支持的聊天 API');
  settings.chat_completion_source=map.source;settings.custom_url=p['api-url']??'';settings.custom_api_format=p['custom-api-format']??'openai_compat';settings.secret_id=p.secretRef?.id??p['secret-id']??'';settings.reverse_proxy='';settings.proxy_password='';
  if(p.proxy){const proxy=getProxies().find(x=>x.name===p.proxy);if(!proxy)fail('该连接使用代理预设，请先在原生 API 中选定代理或使用独立连接');settings.reverse_proxy=proxy.url;settings.proxy_password=proxy.password;}
  for(const k of ['vertexai_region','zai_endpoint','siliconflow_endpoint','minimax_endpoint','moonshot_endpoint','pollinations_endpoint','opencode_endpoint'])settings[k]=p['api-url']??'';
  if(p['prompt-post-processing']!==undefined)settings.custom_prompt_post_processing=p['prompt-post-processing'];settings.__tisyaModel=route.model||p.model;return settings;
 }
 async function before(type,options={},dryRun=false){
  if(pendingUserRevision?.automatic)pendingUserRevision=null;
  if(['swipe','regenerate'].includes(type)){
   const chat=ctx().chat,id=chat.at(-1)?.is_user?chat.length-1:chat.length-2,material=userRevisionMaterial(chat[id]);
   if(material&&ctx().mainApi&&ctx().mainApi!=='openai')fail('当前生成后端尚未接入用户改写对照，请使用聊天补全后端后重投');
   if(material)pendingUserRevision={material:{...material,messageId:id},chat,user:chat[id],automatic:true};
  }
  if(!['quiet','impersonate'].includes(type))transport?.invalidate('main');if(type==='quiet'||type==='impersonate'){generation={passthrough:true};return;}const current=store.read(),{data:d}=current,w=continuityWorld(current.world);current.world=w;generation=null;
  if(contextOwner(w)==='native'){
   const source=clone(getSource()),selected=isOnePassPreset(source)?compileSelected(d,w,'main',{includeBoundary:false,labels:true}):{text:'',ids:[]};
   const selectedRows=resources(d).filter(r=>selected.ids.includes(r.id)),objectParts=isOnePassPreset(source)&&(w.controller||w.focus.length)?objectMaterials(w,await archives(w)):[];
   for(const row of selectedRows.filter(r=>r.source)){const now=(await entries(row.source.book)).find(e=>e.uid===row.source.uid);if(!now||now.content!==row.content)fail('已选资源来源失效或已更新，请预览并重新保存：'+row.name);}
   if(worldKey(ctx())!==current.key||store.read().revision!==current.revision)fail('装配期间聊天或配置已变化，请重新生成');
   generation={...current,passthrough:true,nativeContext:true,type,source,materials:{...selected,parts:[...objectParts,...(selected.parts??[])]}};return;
  }
  const route=resolveRoute(d,w,'main');
   const capturedSettings=connectionSettings(route),manager=ctx().getPresetManager('openai');
  if(route.preset!==null&&route.preset!=='native'&&manager.getSelectedPresetName()!==route.preset){nativePreset(route.preset);await new Promise((resolve,reject)=>{const c=ctx(),event=c.eventTypes.OAI_PRESET_CHANGED_AFTER,beforeEvent=c.eventTypes.OAI_PRESET_CHANGED_BEFORE;let timer;const protect=change=>{if(change.presetName!==route.preset)return;keepPresetConnection({...change,settings:change.settings??c.chatCompletionSettings});};const cleanup=()=>{clearTimeout(timer);c.eventSource.removeListener(event,done);if(beforeEvent)c.eventSource.removeListener(beforeEvent,protect);};const done=()=>{cleanup();manager.getSelectedPresetName()===route.preset?resolve():reject(Error('原生预设切换目标不一致'));};if(beforeEvent)c.eventSource.on(beforeEvent,protect);c.eventSource.on(event,done);timer=setTimeout(()=>{cleanup();reject(Error('原生预设切换超时'));},5000);try{manager.selectPreset(manager.findPreset(route.preset));}catch(e){cleanup();reject(e);}});}
  const source=route.preset===null&&!isOnePassPreset(getSource())?clone(await getBaseSource()):clone(getSource()),modular=route.preset===null||isOnePassPreset(source)||source.prompts.some(p=>p.content?.includes('{{tisya_config_selected}}'));
  if(isTableContinuity(w)&&!modular)fail('仅表单接续需要缇斯亚配套预设，当前预设无法保证资料单一来源');
  if(!modular){if(compileSelected(d,w).ids.length||w.controller||w.context.entries.length)fail('当前预设尚未适配选中项装配，请选用 alpha.13 配套预设');generation={...current,route,type,options:{quiet_prompt:String(options.quiet_prompt??'')},dryRun,materials:{text:'',ids:[]},settings:{...clone(ctx().chatCompletionSettings),...pickConnection(capturedSettings),__tisyaModel:route.model||capturedSettings.__tisyaModel||ctx().getChatCompletionModel(capturedSettings)},source,modular:false};return;}
  if(options.agentMode||await isAgentEnabled())fail('本版选中项编译使用普通生成；Agent 执行适配接口已预留，请先关闭原生 Agent 模式');
  const materials=await resolveMaterials(d,w,'main',{includeBoundary:!isOnePassPreset(source),labels:isOnePassPreset(source)}),nativeMvu=await prepareNativeMvu(ctx(),w,type,undefined,outputEnabled(source));if(nativeMvu)materials.text=[materials.text,nativeMvu.text].filter(Boolean).join('\n\n');if(store.read().revision!==current.revision||worldKey(ctx())!==current.key)fail('装配期间配置已变化，请重新生成');generation={...current,route,type,options:{quiet_prompt:String(options.quiet_prompt??'')},dryRun,materials,settings:{...clone(ctx().chatCompletionSettings),...pickConnection(capturedSettings),__tisyaModel:route.model||capturedSettings.__tisyaModel||ctx().getChatCompletionModel(capturedSettings)},source,modular:true,nativeMvu};
 }
 function historyInput(chat,type='normal'){
  if(type==='quiet'||type==='impersonate')return null;
  const current=store.read();
  if(contextOwner(current.world)!=='native')return null;
  if(chat===ctx().chat)fail('历史范围必须作用于宿主发送副本，原始聊天未改动。');
  if(generation&&(generation.key!==current.key||generation.revision!==current.revision))fail('生成期间聊天或配置已变化，请重试');
  const report=limitNativeHistory(chat,current.world.context.history,type,projectToolTurns);
  if(generation)generation.historyWindow=report;
  return report;
 }
 function selectedText(){return generation?.materials?.text??'';}
 async function payloadReady(payload){if(!generation)return;if(generation.passthrough){
  if(generation.nativeContext){
   if(worldKey(ctx())!==generation.key||store.read().revision!==generation.revision)fail('生成期间聊天或配置已变化，请重试');
   let injection=null;const source=generation.source;
   if(isOnePassPreset(source)){
    if(JSON.stringify(getSource())!==JSON.stringify(source))fail('生成期间预设已变化，未发送混合版本');
    const resolved=resolveOnePassSource(source,compileNarrative(ctx(),source,outputEnabled(source)&&selectedHeartDirections(generation.world.modes[generation.world.mode]).length?getMoods():[]).rest.entries);
    const applied=applyOnePassSource(payload.messages??[],source,resolved);payload.messages=applyOnePassSelectedMaterials(applied.messages,source,generation.materials?.parts);
    if(outputEnabled(source)){injection={...assertOnePassInjection(payload.messages,source,generation.onePassContext),adaptedEntries:applied.expanded};validateBodyOverrides(payload,parseRequestBody);}
   }
   const directions=await getContractorMessages();appendContractorMessages(payload.messages,directions);const directives=[...revisionMessages(pendingRevision),...userDirectives()];appendDeliveryMaterial(payload.messages,directives);if(directions.length||directives.length){await checkBudget(payload.messages,generation.world.context.maxInputTokens,ctx());}
   const prepared=await prepareTransport(payload,resolveRoute(generation.data,generation.world,'main').transport,generation);if(prepared?.plan){for(const k of Object.keys(payload))delete payload[k];Object.assign(payload,prepared.payload);sealPayload(payload);}
   const snap={at:new Date().toISOString(),world:generation.key,task:'main',contextOwner:'native',observedOnly:true,...(injection?{injection}:{}),selected:generation.materials?.ids??[],historyWindow:generation.historyWindow??null,route:{connection:'native',preset:'native',model:payload.model??''},messages:clone(payload.messages??[]),tools:clone(payload.tools??[])};attachTransport(payload,prepared,snap,'main');if(injection)observeInjection(payload,snap);last=snap;snapshots.push(snap);if(snapshots.length>10)snapshots.shift();onSnapshot(snap);
  }
  return;
 }const g=generation;if(worldKey(ctx())!==g.key||store.read().revision!==g.revision)fail('生成配置已变化，请重试');
  // Rebuild the controlled preset's material channels. Native worldbook activation
  // is not forwarded wholesale: selected refs and this turn's table activation only.
  const c=ctx(),w=g.world,source=isOnePassPreset(g.source)?resolveOnePassSource(g.source,compileNarrative(c,g.source,outputEnabled(g.source)&&selectedHeartDirections(w.modes[w.mode]).length?getMoods():[]).rest.entries):g.source,preparedHistory=new Map(),historyStamp=historySignature(c);
  if(isTableContinuity(w)&&!g.tableSlots?.state)fail('本轮表单组装尚未就绪，未发送缺失长期记忆的请求');
  if(g.nativeMvu){const now=await prepareNativeMvu(c,w,g.type,undefined,outputEnabled(source));if(!now||now.signature!==g.nativeMvu.signature||now.messageIndex!==g.nativeMvu.messageIndex||now.stateDigest!==g.nativeMvu.stateDigest||now.text!==g.nativeMvu.text)fail('原卡 MVU 来源或变量已变化，请重新生成');}
  if(g.modular)for(const m of selectedHistory(c,w,g.type))preparedHistory.set(m,await prepareMessage(clone(m)));
  if(g.modular&&historySignature(c)!==historyStamp)fail('聊天记录已变化，请重新生成');
  const messages=g.modular?buildMessages({source,context:c,world:w,materials:[g.materials.text,isTableContinuity(w)?'':g.tableActivation].filter(Boolean).join('\n\n'),slots:g.tableSlots,substitute:s=>substituteContext(s,c,w),nativeMessages:payload.messages,type:g.type,options:g.options,preparedHistory}):clone(payload.messages);
  appendContractorMessages(messages,await getContractorMessages());appendDeliveryMaterial(messages,[...revisionMessages(pendingRevision),...userDirectives()]);
  const injection=isOnePassPreset(g.source)&&outputEnabled(g.source)?assertOnePassInjection(messages,g.source,g.onePassContext):null;
  const settings={...g.settings,...g.route.parameters};const model=g.route.model||settings.__tisyaModel||c.getChatCompletionModel(settings);delete settings.__tisyaModel;
  await checkBudget(messages,g.world.context.maxInputTokens,c);
  const {generate_data:next}=await createParameters(settings,model,g.type,messages,{allowToolCalls:!g.modular,toolData:g.modular?{}:undefined});if(worldKey(ctx())!==g.key||store.read().revision!==g.revision)fail('生成配置已变化，请重试');if(g.modular&&historySignature(ctx())!==historyStamp)fail('聊天记录已变化，请重新生成');next.stream=payload.stream;if(g.modular)validateBodyOverrides(next,parseRequestBody);const prepared=await prepareTransport(next,g.route.transport,g);for(const k of Object.keys(payload))delete payload[k];Object.assign(payload,prepared?.payload??next);
  const snap={at:new Date().toISOString(),world:g.key,revision:g.data.revision,task:'main',...(injection?{injection}:{}),route:{connection:g.route.connection,preset:g.route.preset,model,sources:g.route.sources},selected:g.materials.ids,messages:clone(payload.messages),tools:clone(payload.tools??[])};attachTransport(payload,prepared,snap,'main');last=snap;snapshots.push(snap);if(snapshots.length>10)snapshots.shift();sealPayload(payload);observeInjection(payload,snap);onSnapshot(snap);
 }
 function taskPreset(task,{archiveProposal=false,formContract}={}){
  const {data,world}=store.read(),definition=registry.tasks.get(task);if(!definition?.preset)fail('此任务没有配套文本预设');
  if(!TEXT_TASKS[task]&&getSource()?.prompts?.some(p=>p.identifier==='tisya_user_identity'))formContract??='tisya.simple-form/1';
  if(!TEXT_TASKS[task])return pairedPreset({task,configuration:{data,world},archiveProposal,source:getSource(),formContract});
  const instructions=task==='communication'?communicationMessages({format:'tisya.communication-input/1',text:''})[0].content:(definition.instructions??'');
  return textTaskPreset({task,settings:world.modes[world.mode].narrative,instructions:instructions+(world.tables?.taskInstructions?.[task]?'\n本模式补充要求：\n'+world.tables.taskInstructions[task]:'')});
 }
 async function request(task,input,{signal,onProgress}={}){
  task=registry.tasks.get(task)?.aliasOf??task;
  if(task==='main')fail('主聊天请使用原生发送按钮');
  const initial=store.read(),route=resolveRoute(initial.data,initial.world,task);
  const definition=registry.tasks.get(task),driver=registry.executors.get(task);
  const value=typeof input==='string'?input:clone(input),owner=services.owner();
  const connection=()=>!driver&&definition.capability==='chat'?JSON.stringify(connectionSettings(route)):null;
  const target=connection();
  const current=config=>{
   owner(config);
   if(config!==false&&(driver!==registry.executors.get(task)||target!==connection()))throw staleService();
  };
  return services.run(signal,(signal,guard)=>execute(task,value,initial,route,definition,driver,signal,guard,
   typeof onProgress==='function'?p=>{guard(false);onProgress(p);}:undefined),current);
 }
 async function execute(task,input,{data:d,world:w,key,revision},route,definition,driver,signal,guard,onProgress){
  if(driver){
   if(typeof driver.run!=='function')fail('执行器缺少 run 接口');
   const selected=definition.isolated?compileSelected(d,w,task):await resolveMaterials(d,w,task);
   guard();
   return driver.run({input,route,signal,task,world:key,selected:clone(selected)});
  }
  if(definition.capability!=='chat')fail(definition.name+'执行接口尚未接入');
  const materials=definition.isolated?compileSelected(d,w,task):await resolveMaterials(d,w,task),paired=typeof route.preset==='string'&&route.preset.startsWith('tisya:');
  if(paired&&route.preset!==definition.preset)fail('此任务必须选用对应的模式预设');
  const preset=paired?null:nativePreset(route.preset),settings={...connectionSettings(route),...(preset?pickParameters(preset):{}),...route.parameters};let messages=[];
  const requestInfo={connection:route.connection,model:route.model||null,source:settings.chat_completion_source??null,transport:route.transport??'off'};try{
  let parsedInput;try{parsedInput=typeof input==='string'?JSON.parse(input):clone(input);}catch{}
  if(parsedInput?.formContract==='tisya.simple-form/1'&&['tableGenesis','templateInit','historyImport','tableArchive','objectArchive','tableAssistant','ruleReview','nativeFill','preferenceAnalysis','assetAdapt'].includes(task)){
   const templates=await readCreationTemplates(getContext,{task,kind:parsedInput.kind,goal:parsedInput.goal??parsedInput.question??'',sourceText:typeof parsedInput.sourceHistory==='string'?parsedInput.sourceHistory:''});
   if(worldKey(ctx())!==key||store.read().revision!==revision)fail('读取模板期间世界或配置已变化，任务未发送');
   parsedInput={...parsedInput,template:creationTemplateText(templates)};input=JSON.stringify(parsedInput);
  }
  if(!TEXT_TASKS[task]&&definition.preset?.startsWith('tisya:')&&getSource()?.prompts?.some(p=>p.identifier==='tisya_user_identity')&&parsedInput?.formContract!=='tisya.simple-form/1')fail('此数据任务须经统一极简表单服务准备；旧JSON填录入口已停用');
  onProgress?.({stage:'preparing'});
  let built;
  if(paired)built=taskPreset(task,{formContract:parsedInput?.formContract});
  else built=validateTaskPreset(preset??getSource(),task);
  if(TEXT_TASKS[task]){
   if(task==='communication')communicationMessages(input);
   const value=task==='communication'?(typeof input==='string'?JSON.parse(input):input):input;
   messages=textTaskMessages({preset:built,input:value,selected:materials.text,substitute:s=>ctx().substituteParams(s)});
  }else{
   let value;try{value=typeof input==='string'?JSON.parse(input):input;}catch{fail('模式输入须为来源快照');}
   messages=taskMessages({preset:built,task,input:value,selected:materials.text,substitute:s=>ctx().substituteParams(s)});
  }
  onProgress?.({stage:'prepared'});
  const model=route.model||settings.__tisyaModel||ctx().getChatCompletionModel(settings);requestInfo.model=model;delete settings.__tisyaModel;
  await checkBudget(messages,w.context.maxInputTokens,ctx());const {generate_data:payload}=await createParameters(settings,model,'quiet',messages,{allowToolCalls:false,toolData:{}});payload.stream=typeof onProgress==='function';validateBodyOverrides(payload,parseRequestBody);const prepared=await prepareTransport({...payload},route.transport,{key,revision,world:w});if(prepared?.plan){for(const k of Object.keys(payload))delete payload[k];Object.assign(payload,prepared.payload);}
  if(worldKey(ctx())!==key||store.read().revision!==revision)fail('世界或配置已变化，任务未发送');const snap={at:new Date().toISOString(),world:key,task,route:{connection:route.connection,preset:route.preset,model},selected:materials.ids,messages:clone(payload.messages),tools:clone(payload.tools??[])};guard(false);last=snap;snapshots.push(snap);if(snapshots.length>10)snapshots.shift();onSnapshot(snap);
  onProgress?.({stage:'waiting',promptMessages:clone(payload.messages),templateInfo:parsedInput?.template??null,responseDiagnostic:{request:requestInfo}});
  guard(false);
  const init={method:'POST',headers:ctx().getRequestHeaders(),body:JSON.stringify(payload),signal};
  guard();attachTransport(payload,prepared,snap,'auxiliary');
  const response=await fetch('/api/backends/chat-completions/generate',init);
  guard();return await readTaskResponse(response,{signal,onProgress});
  }catch(error){const failed=error instanceof Error?error:Error(String(error));failed.responseDiagnostic={...(failed.responseDiagnostic??{}),request:Object.fromEntries(Object.entries(requestInfo).map(([key,value])=>[key,typeof value==='string'?safeDiagnostic(value):value]))};throw failed;}
 }
 // Phone calls have their own approved message list. Do not merge native
 // lore, task presets, current chat history, tools, or the main send hook.
 async function phoneRequest({route,messages,signal,guard}){
  if(!/^(?:profile|target):.+/.test(route?.connection)||!connections().some(p=>p.id===route.connection))fail('请重新选择手机的独立连接');
  guard();
  const settings=connectionSettings(route),model=route.model||settings.__tisyaModel;
  if(!model)fail('请选择手机模型');
  delete settings.__tisyaModel;
  const exact=clone(messages),target=clone(route),expected=JSON.stringify(settings);
  return services.run(signal,async(signal,check)=>{
   const validate=()=>{
    guard();check();
    const live=connectionSettings(target);
    if((target.model||live.__tisyaModel)!==model)throw staleService();
    delete live.__tisyaModel;
    if(JSON.stringify(live)!==expected)throw staleService();
   };
   validate();
   const text=await sendIsolated({settings,model,messages:exact,signal,guard:validate});
   validate();return text;
  });
 }
 // A preview is tied to this model, connection, settings revision and chat.
 // Keep the transport payload private. Nothing here selects books or history.
 function prepareGenesis(messages){
  const task='tableGenesis',initial=store.read(),{world,key,revision}=initial;
  const route=resolveRoute(initial.data,world,task);
  const resolve=()=>{
   const settings={...connectionSettings(route),...route.parameters};
   const model=route.model||settings.__tisyaModel||ctx().getChatCompletionModel(settings);
   delete settings.__tisyaModel;
   return {settings,model};
  };
  let plan;
  try{plan=resolve();}catch{return {ready:false,target:'请检查创世连接'};}
  const label=connections().find(x=>x.id===route.connection)?.name||(route.connection==='native'?'当前聊天补全':'创世连接');
  const target=label+' · '+(plan.model||'未选模型');
  if(!plan.model||route.preset!==registry.tasks.get(task)?.preset||route.transport!=='off')return {ready:false,target:target+' · 请使用创世配套预设与直接连接'};
  const expected=JSON.stringify(plan);
  const exact=clone(messages),owner=services.owner();
  let used=false;
  const limit=world.context.maxInputTokens||0;
  const validate=(live,signal)=>{
   live();owner();
   if(signal?.aborted||worldKey(ctx())!==key||store.read().revision!==revision||JSON.stringify(resolve())!==expected)fail('请重新核对创世连接');
  };
  return {ready:true,target,limit,tracked:true,async measure(live,signal){
   if(used)fail('请重新预览');
   validate(live,signal);
   const count=await countInput(exact,ctx());
   validate(live,signal);
   if(used)fail('请重新预览');
   return {count,limit};
  },async send(live,signal,issued){
   if(used)fail('请重新预览');used=true;
   return services.run(signal,async(signal,check)=>{
    const guard=()=>{validate(live,signal);check(false);};
    guard();
    await checkBudget(exact,limit,ctx());
    guard();
    const text=await sendIsolated({...plan,messages:exact,signal,guard,genesis:true,issued});
    guard();return text;
   },owner,300000);
  }};
 }
 async function sendIsolated({settings,model,messages,signal,guard,genesis=false,issued}){
  const {generate_data:payload}=await createParameters(settings,model,'quiet',clone(messages),{allowToolCalls:false,toolData:{}});
  validateBodyOverrides(payload,parseRequestBody,genesis);
  if(genesis&&payload.model!==model)fail('模型与创世预览不一致，请重新核对');
  if(!Array.isArray(payload.messages)||payload.messages.length!==messages.length||
     payload.messages.some((m,i)=>m.role!==messages[i].role||m.content!==messages[i].content))fail('消息已被外部改写，未发送');
  payload.messages=messages;payload.stream=false;
  for(const k of ['tools','tool_choice','functions','function_call','response_format','json_schema'])delete payload[k];
  guard();
  const init={method:'POST',signal,headers:ctx().getRequestHeaders(),body:JSON.stringify(payload)};
  // No submission is recorded for stale, cancelled or over-budget previews.
  if(genesis){guard();issued?.();signal.throwIfAborted();}
  const response=await fetch('/api/backends/chat-completions/generate',init);
  guard();return readTaskResponse(response,{signal});
 }
 return {phoneRequest,prepareGenesis,setUserRevision(value){if(value&&ctx().mainApi&&ctx().mainApi!=='openai')fail('当前生成后端尚未接入用户改写对照，请使用聊天补全后端后重投');pendingUserRevision=value?{material:clone(value),chat:ctx().chat,user:ctx().chat[value.messageId]}:null;},setRevision(value){pendingRevision=value?clone(value):null;},attachTableActivation(result){if(generation?.key===result.world&&generation.modular)generation.tableActivation=result.text;},attachTableContext(result){if(!result)return;if(!generation||generation.key!==result.world)fail('表单上下文没有对应的当前生成');if(result.onepass)generation.onePassContext=result.text;if(generation.modular){generation.tableSlots={...generation.tableSlots,...result.slots};generation.materials.text=[generation.materials.text,result.slots?result.instructions:result.text].filter(Boolean).join('\n\n');}},taskPreset,presets,connections,books,entries,searchBooks,archives,historyInput(chat,type){try{return historyInput(chat,type);}catch(e){generation={error:e};ctx().stopGeneration?.();onError(e);throw e;}},before:async(...args)=>{try{await before(...args);}catch(e){pendingUserRevision=null;generation={error:e};ctx().stopGeneration?.();onError(e);throw e;}},payloadReady:async p=>{try{if(generation?.error)throw generation.error;if(!generation&&contextOwner(store.read().world)==='native')return;if(!generation&&getSource().prompts.some(x=>x.content?.includes('{{tisya_config_selected}}')))throw Error('配置装配尚未就绪，请重新生成');await payloadReady(p);}catch(e){pendingUserRevision=null;blockPayload(p,e);ctx().stopGeneration?.();onError(e);throw e;}},activeSource:()=>generation?.source??null,selectedText,request,resolveMaterials,connectionSettings,preview:()=>clone(last),snapshots:()=>clone(snapshots),transportStatus:()=>transport?.status()??null,generationAccepted:()=>!generation?.transport||['off','bypassed','complete'].includes(generation.transport.state),clear(){transport?.invalidate('main');generation=null;pendingUserRevision=null;},serviceReport:services.report,
  cancelTransport(){services.invalidate();transport?.invalidate(null);},
  disposeServices(){services.invalidate(true);},api};
}
export function buildMessages({source,context:c,world:w,materials,slots={},substitute,nativeMessages=[],type='normal',options={},preparedHistory=new Map()}){w=continuityWorld(w);const suppliedSubstitute=substitute;substitute=s=>suppliedSubstitute(withoutRawMacros(s,w));const out=[],card=c.characters?.[c.characterId],body=card?.data??card??{},markers={charDescription:w.context.card?body.description:'',charPersonality:w.context.card?body.personality:'',scenario:w.context.card?body.scenario:'',personaDescription:w.context.persona&&!w.controller?c.powerUserSettings?.persona_description:'',worldInfoBefore:'',worldInfoAfter:'',dialogueExamples:w.context.card?body.mes_example:''};
 let historyInserted=false;const usedSlots=new Set();
 for(const p of enabledPresetPrompts(source)){if(p.injection_position===1)fail('配套选中项预设暂不接入原生深度注入；请将所选区块放在提示词顺序中');
  if(p.identifier==='chatHistory'){
   if(historyInserted)fail('聊天历史槽重复，请在预设中只保留一个已启用的 chatHistory');historyInserted=true;
   const chat=selectedHistory(c,w,type);for(const [i,m]of chat.entries()){
    const raw=preparedHistory.get(m)??String(m.mes??''),text=isTableContinuity(w)&&!m.is_user?archivalText(raw):raw,role=m.is_user?'user':'assistant',hasMedia=!!m.extra?.media?.length;
    let media=nativeMessages.filter(n=>n.role===role&&Array.isArray(n.content)&&n.content.some(p=>p.type==='text'&&m.mes&&p.text.includes(m.mes)));if(!m.mes&&hasMedia&&i===chat.length-1)media=nativeMessages.filter(n=>n.role===role&&Array.isArray(n.content)).slice(-1);if(media.length>1)fail('多媒体消息无法唯一对应，请缩小历史范围');if(hasMedia&&!media.length)fail('宿主未提供该消息的多媒体内容，请检查模型能力或历史范围');if(text||media.length)out.push({role,content:media.length?[...(text?[{type:'text',text}]:[]),...clone(media[0].content.filter(p=>p.type!=='text'))]:text});
   }if(type==='continue')out.push({role:'system',content:'继续上一条 assistant 回复中尚未完成的部分，不重复已经输出的文本。'});if(options.quiet_prompt)out.push({role:'system',content:substitute(options.quiet_prompt)});continue;
  }
  let content;const slot=Object.keys(SLOT_TARGETS).find(k=>SLOT_TARGETS[k]===p.identifier);if(p.identifier==='tisya_material_boundary_close')for(const [key,value]of Object.entries(slots))if(!usedSlots.has(key)&&slotText(key,value))out.push({role:'system',content:slotText(key,value)});if(slot&&slots[slot]!==undefined){usedSlots.add(slot);content=[substitute(p.content??''),slotText(slot,slots[slot])].filter(Boolean).join('\n\n');}else if(p.marker)content=markers[p.identifier]??'';else content=isOnePassPreset(source)&&p.identifier==='tisya_selected_resources'?materials:p.content?.includes('{{tisya_config_selected}}')?p.content.replaceAll('{{tisya_config_selected}}',materials):substitute(p.content??'');
  if(typeof content==='string'&&content.trim())out.push({role:p.role??'system',content});
 }return out;}

function withoutRawMacros(text,world){return isTableContinuity(world)?String(text).replace(/\{\{\s*(?:description|charDescription|personality|charPersonality|scenario|persona|personaDescription|mesExamples|exampleDialogue|wiBefore|wiAfter|history|lastMessage|lastCharMessage|lastUserMessage)\s*\}\}/gi,''):text;}
function substituteContext(text,context,world){return context.substituteParams(withoutRawMacros(text,world));}

export function blockPayload(payload,error){Object.defineProperty(payload,'toJSON',{configurable:true,value(){throw error;}});}
export function sealPayload(payload){const expected=JSON.stringify(Object.fromEntries(Object.entries(payload)));Object.defineProperty(payload,'toJSON',{configurable:true,value(){const data=Object.fromEntries(Object.entries(this));if(JSON.stringify(data)!==expected)throw Error('其他扩展改变了已核验的请求，请先将其内容登记为所选资源');return data;}});}

const CONNECTION_KEYS=['chat_completion_source','custom_url','custom_api_format','secret_id','reverse_proxy','proxy_password','vertexai_auth_mode','vertexai_region','vertexai_express_project_id','zai_endpoint','siliconflow_endpoint','minimax_endpoint','moonshot_endpoint','pollinations_endpoint','opencode_endpoint','opencode_api_format','azure_base_url','azure_deployment_name','azure_api_version','custom_claude_prompt_caching','custom_openai_responses_websocket'];
function pickConnection(s){return Object.fromEntries(CONNECTION_KEYS.filter(k=>Object.hasOwn(s,k)).map(k=>[k,s[k]]));}
function pickParameters(s){return Object.fromEntries(Object.entries(s).filter(([k])=>!CONNECTION_KEYS.includes(k)&&!['prompts','prompt_order','extensions'].includes(k)));}

async function countInput(messages,context){
 if(typeof context.getTokenCountAsync!=='function')fail('宿主分词接口不可用，不能核验已设置的预算');
 const count=await context.getTokenCountAsync(messages.map(m=>typeof m.content==='string'?m.content:JSON.stringify(m.content)).join('\n'));
 if(!Number.isSafeInteger(count)||count<0)fail('宿主分词返回值无效');
 return count;
}
async function checkBudget(messages,limit,context){
 if(!limit)return;
 const count=await countInput(messages,context);
 if(count>limit)fail('所选上下文超出输入预算（文本 '+count+' / '+limit+'）；请缩小历史或资源范围');
}

export function validateBodyOverrides(payload,parse=JSON.parse,lockModel=false){const forbidden=/^(?:messages?|contents?|system|prompt|input|instructions|tools?|tool_choice|functions?|function_call|generation_config|custom_include_body|custom_exclude_body)$/i;for(const key of ['custom_include_body','custom_exclude_body']){const raw=payload[key];if(!raw||typeof raw==='string'&&!raw.trim())continue;let value;try{value=typeof raw==='string'?parse(raw):raw;}catch{fail('API 附加请求体格式无法核验，请在原生 API 设置中检查');}const keys=Array.isArray(value)?value:plain(value)?Object.keys(value):typeof value==='string'?value.split(/[\s,]+/):null;if(!keys)fail('API 附加请求体格式无效');if(lockModel&&keys.some(k=>typeof k==='string'&&/^\/?(?:model|chat_completion_source|custom_url|reverse_proxy|secret_id)(?:$|[.\/\[])/i.test(k.trim())))fail('创世附加请求体不能覆盖模型或连接');if(keys.some(k=>typeof k!=='string'||forbidden.test(k.replace(/^\//,'').split(/[.\/\[]/)[0])))fail('API 附加请求体不能覆盖消息、工具或提示词；请将内容登记为所选资源');}}

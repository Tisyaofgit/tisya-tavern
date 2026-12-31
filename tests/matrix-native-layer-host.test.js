import test from 'node:test';
import assert from 'node:assert/strict';
import {baseline} from '../engine/config.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {WORLDLINE_SCHEMA,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {IDBFactory} from 'fake-indexeddb';
import {createMatrixHost,yieldReplyFrame} from '../engine/host.mjs';
import {createNativeSourceLayers} from '../engine/native-source-layers.mjs';
import {loadNativeHost} from './fixtures/native-layers/load-host-fragments.mjs';

// Host integration fixture. Native provenance and token accounting have their
// separate fixed-host-source tests; this fixture never claims a live model run.
const cardText='角色：港口守夜人。\n叙事人称：第三人称\n事实：旧伞放在门边。';
const clone=structuredClone;
async function fixture({getHistoryLimit,lowMemory,persona,readNativeCheckpoint,onMediaCommit,onHistoryNotice,readyError=null,legacy=false,cardContent=cardText,realNative=false,customPrompt=null,getDisplayRules=()=>[],manualReview=false,preassembly=false,getContractorMessages=async()=>[],state=null}={}){
 const disk=new Map(),macros=new Map(),calls=[];
 const eventNames=['GENERATION_AFTER_COMMANDS','WORLDINFO_ENTRIES_LOADED','WORLD_INFO_ACTIVATED','GENERATE_AFTER_COMBINE_PROMPTS','CHAT_COMPLETION_SETTINGS_READY','GENERATION_ENDED','GENERATION_STOPPED'];
 const context={chatId:'layer-host',characterId:0,characters:[{avatar:'guard.png',data:{description:cardContent}}],extensionSettings:{},chatMetadata:{},chat:[{is_user:false,mes:'他将旧伞放在门边。'},{is_user:true,mes:'继续谈话。'}],registerMacro:(key,fn)=>macros.set(key,fn),saveChat:async()=>true};
 if(realNative)Object.assign(context,{eventTypes:Object.fromEntries(eventNames.map(name=>[name,name])),extensionPrompts:{}});
 const source={prompts:clone(baseline.prompts),order:clone(baseline.prompt_order[1].order)};
 if(legacy){
  source.prompts=source.prompts.filter(p=>p.identifier!=='tisya_layer_authority');
  source.order=source.order.filter(p=>p.identifier!=='tisya_layer_authority');
  const at=source.order.findIndex(p=>p.identifier==='tisya_material_boundary_open');
  const [open]=source.order.splice(at,1);source.order.splice(source.order.findIndex(p=>p.identifier==='tisya_pref_narrative'),0,open);
 }
 if(customPrompt){source.prompts.push(clone(customPrompt));source.order.splice(2,0,{identifier:customPrompt.identifier,enabled:true});}
 const stored=clone(source);
 const expand=text=>text.replace(/\{\{([^{}]+)\}\}/g,(raw,key)=>macros.get(key)?.()??(key==='char'?'守夜人':key==='user'?'阿青':raw));
 const native=realNative?loadNativeHost({substitute:value=>expand(String(value??''))}):null;
 let host;
 const nativeSources=realNative?createNativeSourceLayers({relocateSources:true,PromptManager:native.PromptManager,Message:native.Message,ChatCompletion:native.ChatCompletion,getContext:()=>context,getScope:()=>'chat:fixed:window12',getAuthorsNotePolicy:()=>({enabled:true}),preparePreset:(...args)=>host.prepareNativePreset(...args),finalizeMessages:(...args)=>host.finalizeNativeMessages(...args)}):{begin:()=>calls.push('begin'),end:()=>calls.push('end'),entriesLoaded:()=>calls.push('entriesLoaded'),activated:()=>calls.push('activated'),afterCombine:()=>calls.push('afterCombine'),assertReady(){calls.push('assertReady');if(readyError)throw readyError;},audit:()=>({status:'fixture-only',sources:['card:description'],liveHost:false})};
 const storage=preassembly?indexedStorage(new IDBFactory()):{get:async key=>clone(disk.get(key)),set:async(key,value)=>disk.set(key,clone(value)),commit:async(key,revision,value)=>{if((disk.get(key)?.local_revision??0)!==revision)return false;disk.set(key,clone(value));return true;}};
 host=createMatrixHost({getHistoryLimit,lowMemory,persona,readNativeCheckpoint,onMediaCommit,onHistoryNotice,getContext:()=>context,getSource:()=>source,loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true,nativeSources,expand,getDisplayRules,manualReview,getContractorMessages});
 host.register();
 if(!state){const runtime=new Runtime();runtime.registerTable('ACTOR',[{key:'name',type:'TEXT'}]);runtime.newRecord('ACTOR',{name:'阿青'},'u');state=runtime.data;}
 await host.import({state});
 const settings=host.config.read();settings.story.play={choices:{N02:'N02-C'}};await host.config.save(settings);
 function payload(chat=context.chat){
  const byId=new Map(source.prompts.map(row=>[row.identifier,row])),messages=[];
  for(const item of source.order){const row=byId.get(item.identifier);if(!item.enabled||row.enabled===false)continue;
   if(row.identifier==='charDescription'){messages.push({role:'system',content:'<DreamMaterial source="角色卡·描述">\n'+cardContent+'\n</DreamMaterial>'});continue;}
   if(row.identifier==='chatHistory'){messages.push(...chat.map(m=>({role:m.is_user?'user':'assistant',content:m.mes})));continue;}
   if(row.marker)continue;const content=expand(row.content??'');if(content)messages.push({role:row.role,content});
  }
  return {messages};
 }
 async function nativePayload(){
  const owner=new native.PromptManager();owner.serviceSettings={prompts:clone(source.prompts),prompt_order:clone(source.order)};
  const prompts=owner.getPromptCollection('normal'),messages=new native.MessageCollection('all'),completion=new native.ChatCompletion();completion.setTokenBudget(1000000,0);
  const card=owner.preparePrompt({identifier:'charDescription',role:'system',content:cardContent});
  for(const item of owner.serviceSettings.prompt_order){if(!item.enabled)continue;const prompt=prompts.get(item.identifier);if(!prompt)continue;
   if(item.identifier==='charDescription'){messages.add(await native.Message.fromPromptAsync(card,owner.tokenHandler));continue;}
   if(item.identifier==='chatHistory'){for(const [index,row]of context.chat.entries())messages.add(await native.Message.createAsync(row.is_user?'user':'assistant',row.mes,'chatHistory-'+index,owner.tokenHandler));continue;}
   if(prompt.content)messages.add(await native.Message.fromPromptAsync(prompt,owner.tokenHandler));
  }
  completion.add(messages,0);return completion.getChat();
 }
 return {context,source,stored,calls,storage,host,payload,nativePayload,dispose:()=>nativeSources.dispose?.()};
}

test('normal send consumes a prepared workspace and a newer head forces a fresh preparation',async()=>{
 const f=await fixture({manualReview:true,preassembly:true}),id=f.context.chatMetadata.tisya_engine.chat_uid;
 const ready=async expected=>{
  for(let n=0;n<80&&f.host.historyPerformanceReport().preassemblyReady<expected;n++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(f.host.historyPerformanceReport().preassemblyReady,expected);
 };
 await f.host.event('CHAT_CHANGED');
 await ready(1);
 let reads=0;const get=f.storage.get;
 f.storage.get=async key=>{if(key===id)reads++;return get(key);};
 const answer=async()=>{
  await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  await f.host.payloadReady(f.payload());
  assert.equal(f.host.accepted(),true);
 };
 await answer();assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);assert.equal(reads,0);
 await f.host.event('GENERATION_STOPPED');
 await f.host.event('CHAT_CHANGED');await ready(2);
 const old=await get(id);await f.storage.commit(id,old.local_revision,{...old,local_revision:old.local_revision+1});reads=0;
 await answer();assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);assert.equal(f.host.historyPerformanceReport().preassemblyMisses,1);assert(reads>0);
 await f.host.event('GENERATION_STOPPED');f.dispose();
});

test('the final request includes only an actual pending task from an offstage slot',async()=>{
 const engine=new Runtime(initializeState(catalog,{world_ref:'offstage-fixture',branch_ref:'main'}));
 engine.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1};
 engine.newRecord('T_SYS_ENTITIES',{kind:'character',name:'合成厨师'},'chef');
 engine.newRecord('T_SYS_ENTITIES',{kind:'character',name:'厂房工友'},'worker');
 engine.newRecord('T_DYN_SCENE_SPACE',{name:'厨房'},'kitchen');
 engine.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'kitchen',entity_ref:'worker',focus_level:'在场次要'},'workmate');
 engine.newRecord('T_DYN_TASKS',{name:'场内角色须收货',responsible_ref:'worker',status:'发布'},'workmate-task');
 engine.newRecord('T_DYN_TASKS',{name:'普通待办照常可见',status:'发布'},'normal-task');
 engine.action('OFFSTAGE_RULE_REGISTER',{subject_ref:'chef',name:'不可注入的数值槽',slot_key:'offstage.food',initial_value:30,rate_per_hour:10,minimum:0,maximum:100,threshold:50,task_name:'等一壶热汤',transaction_name:'不可注入的候选事务',next_step:'不可注入的机械回填',candidate_action:'不可注入的后台流程'});
 assert.equal(engine.transaction('initial-hour',{},()=>engine.tick(60)).status,'COMMITTED');
 const f=await fixture({state:engine.data});
 const request=async()=>{
  await f.host.before('normal');
  await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const payload=f.payload();await f.host.payloadReady(payload);
  assert.equal(f.host.accepted(),true);
  await f.host.event('GENERATION_STOPPED');
  const text=payload.messages.map(row=>row.content).join('\n');
  assert.doesNotMatch(text,/FATE\.EFFECTS|不可注入的|仅累计已登记槽位/);
  assert.match(text,/普通待办照常可见/);
  assert.match(text,/厂房工友\s+【Ta\d+】任务与委托：场内角色须收货/);
  return text;
 };
 assert.doesNotMatch(await request(),/等一壶热汤/);
 await f.host.mutate(e=>e.tick(60));
 assert.doesNotMatch(await request(),/等一壶热汤/);
 await f.host.mutate(e=>{
  e.registerTable(WORLDLINE_TABLE,WORLDLINE_SCHEMA.fields,WORLDLINE_SCHEMA.label);
  e.newRecord(WORLDLINE_TABLE,{interaction_target_ref:'chef'},WORLDLINE_RECORD);
 });
 const active=await request();
 assert.match(active,/<PendingTasks>[\s\S]*等一壶热汤[\s\S]*<\/PendingTasks>/);
 assert.match(active,/<PendingTasks>[\s\S]*合成厨师\s+【Ta\d+】任务与委托：等一壶热汤/);
 assert.equal(active.split('等一壶热汤').length-1,1);
 await f.host.mutate(e=>{
  const [id,task]=Object.entries(e.rows('T_DYN_TASKS')).find(([,row])=>row.values.name==='等一壶热汤');
  delete task.metadata.offstage_slot_task; // Older saves identify these tasks by their recorded source.
  e.set(['T_DYN_TASKS',id,'status',[]],'完成');
 });
 assert.doesNotMatch(await request(),/等一壶热汤/);
 f.dispose();
});

for(const legacy of [false,true])test('tisya-native-layer host preserves card data in dream material and the configured position of the selected person: '+(legacy?'installed preset':'new preset'),async()=>{
 const f=await fixture({legacy}),card=clone(f.context.characters[0]),history=clone(f.context.chat);
 await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);f.host.afterCombine({dryRun:false});
 const request=f.payload();await f.host.payloadReady(request);
 const system=request.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n'),dream=request.messages.filter(m=>m.role==='assistant'&&m.content.includes('<NativeDreamSources>')).map(m=>m.content).join('\n');
 assert.equal(f.host.accepted(),true);assert(!system.includes(cardText));assert(dream.includes(cardText));assert.match(system,/@NARRATIVE := \{[\s\S]*PERSON:=第二人称互动叙事/);
 const materialOpening=system.indexOf('[Dream Rules]\n@BOUNDARY ');assert(materialOpening>=0);
 const position=id=>f.stored.order.findIndex(row=>row.identifier===id);
 const person=system.indexOf('PERSON:=第二人称互动叙事');
 assert(person>=0);
 const guide=system.indexOf('[CREATIVE.GUIDE]'),registry=system.indexOf('\n[REGISTRY]\n');assert(guide>=0&&person>guide&&person<registry);assert(!/<DreamMaterial[^>]*>\s*\[CREATIVE.GUIDE\]/.test(system));
 assert(system.includes('@NARRATIVE := {'));assert(system.includes('[REGISTRY]'));assert(!/<\/?Pref_\w+>/.test(system));assert(!system.includes('<rule>')&&!system.includes('</rule>')&&!system.includes('<tisya>')&&!system.includes('</tisya>'));
 assert.equal(system.split('[RULE.AUTHORITY]\n@ORDER').length-1,1);
 assert.equal(f.host.latest().promptAudit.narrativeSourceProjection.removed.length,0);
 assert.equal(f.host.latest().promptAudit.nativeSources.liveHost,false);
 assert.deepEqual(f.context.characters[0],card);assert.deepEqual(f.context.chat.map(m=>m.mes),history.map(m=>m.mes));assert.deepEqual(f.source,f.stored);
 assert(request.messages.some(m=>m.role==='assistant'&&m.content==='他将旧伞放在门边。'));
 const context=f.host.contextPreview();assert.equal(context.dispatch.stage,'assembled');assert.equal(context.session,'["character","0","layer-host"]');assert.deepEqual(context.messages,request.messages);assert.equal(f.host.contextSnapshots().at(-1).at,context.at);
 assert.deepEqual(f.calls.slice(-4),['entriesLoaded','activated','afterCombine','assertReady']);
});

for(const type of ['normal','swipe','regenerate','continue'])test('dynamic presentation and revisions stay before the final three rules for '+type,async()=>{
 const f=await fixture({getContractorMessages:async()=>[{role:'system',content:'[RECORD.PRESENTATION]\n呈现规则\n[/RECORD.PRESENTATION]'}]});if(type==='swipe')f.host.setRevision({mode:'whole',selected:[],direction:'保持当前人称',source:'旧候选',paragraphs:[]});
 await f.host.before(type);await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});const request=f.payload();await f.host.payloadReady(request);const messages=request.messages;
 assert.deepEqual(messages.slice(-3,-1).map(row=>row.content.match(/^\[([A-Z._]+)\]/)?.[1]),['COMMIT.READY','PREPARE_STEP']);assert.equal(messages.at(-1).role,'user');assert.match(messages.at(-1).content,/^开始响应吧。\n[\s\S]*完整的<reply>闭合块以结束。$/);const all=messages.map(row=>row.content).join('\n');assert(all.indexOf('[RECORD.PRESENTATION]')<all.indexOf('[COMMIT.READY]'));assert(!all.includes('POV.PERSON :='));
});

test('complete native/template/finalization chain emits no internal markers and preserves real history roles',async()=>{
 const displayRule={scriptName:'状态组件',findRegex:'<StatusPlaceHolderImpl/>',replaceString:'<span>状态</span>',markdownOnly:true,placement:[2]};
 const f=await fixture({realNative:true,customPrompt:{identifier:'custom-external-system',role:'system',content:'自定义系统原文 {{outletPromptsInjected:demo}}',enabled:true},getDisplayRules:()=>[displayRule]});
 f.context.chat[0].mes+='\n&lt;StatusPlaceHolderImpl/&gt; &lt;Unknown/&gt; &amp;amp;';
 try{
  await f.host.before('normal');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);f.host.afterCombine({dryRun:false});
  const request={model:'fixture-model',stream:false,tools:[{type:'function',function:{name:'fixture_tool',parameters:{type:'object'}}}],messages:await f.nativePayload()};
  f.host.captureTemplatePayload(request);
  assert.match(JSON.stringify(request.messages),/⟦TISYA_TEMPLATE_START_[0-9a-f-]+⟧/,'the fixture must exercise the marked intermediate state');
  const external=request.messages.find(m=>m.content.includes('{{outletPromptsInjected:demo}}'));assert(external);
  external.content='模板生成的前缀\n'+external.content.replace('{{outletPromptsInjected:demo}}','模板出口资料');
  const user=request.messages.find(m=>m.role==='user');user.content+='\n模板生成的尾部';
  await f.host.payloadReady(request);
  const serialized=JSON.stringify(request.messages);
  assert.equal(serialized.split('N 【区块名称/角色名#情绪/备注@特效1@特效2】').length-1,1);
  assert.doesNotMatch(serialized,/⟦TISYA_(?:TEMPLATE|SOURCE)_(?:START|END)_[0-9a-f-]+⟧|<!--TISYA_NATIVE_SOURCE_(?:START|END):/);
  assert.equal(serialized.split('公共@格式（仅用于阅读模板；实际回答不输出@、字段名或机读键）').length-1,1);
  assert.match(serialized,/@OBS：写“是”或“否”，段号选填，如“是，P3”“否，P3\.\.P5”或“是，P3、P7”/);assert(serialized.includes('@EFFECT／@RULE：分别写“描述：效果原文”／“描述：规则原文”'));
  assert(request.messages.some(m=>m.role==='assistant'&&m.content==='他将旧伞放在门边。\n<StatusPlaceHolderImpl/> &lt;Unknown/&gt; &amp;amp;'));
  assert.equal(f.host.latest().promptAudit.finalPresetReused,false);
  assert(request.messages.some(m=>m.role==='user'&&m.content==='继续谈话。'));
  const system=request.messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');
  assert(!system.includes('自定义系统原文'));assert(!system.includes('模板生成的前缀'));
  assert.match(system,/@ORDER := tisya > rule > dream/);assert.match(system,/@ADOPT.DREAM := DreamMaterial中的人称/);assert.doesNotMatch(system,/资料层格式防火墙/);
  assert.doesNotMatch(system,/@AUTHORITY := FIRST_PRIORITY|@SESSION\.LOGIN|BEFORE_DELIVERY => ASSERT/);
  const dream=request.messages.filter(m=>m.role==='assistant'&&m.content.includes('<NativeDreamSources>')).map(m=>m.content).join('\n');
  for(const text of ['自定义系统原文','模板出口资料','模板生成的前缀','模板生成的尾部',cardText])assert(dream.includes(text),text);
  assert.equal(f.host.accepted(),true);assert.deepEqual(f.host.contextPreview().messages,request.messages);assert.deepEqual(f.host.contextPreview().tools,request.tools);assert.equal(f.host.contextPreview().parameters.model,'fixture-model');
 }finally{f.dispose();}
});

test('the first full native request after confirmTurn accepts an unchanged adjacent-floor MVU snapshot',async()=>{
 const previous=globalThis.Mvu,f=await fixture({realNative:true,manualReview:true}),state={count:0,enabled:false,text:''},reads=[];
 const card=f.context.characters[0];card.name='守夜人';card.data.extensions={tavern_helper:{scripts:[{type:'script',enabled:true,id:'mvu',content:"import 'https://example.test/MagVarUpdate@master/bundle.js'"}]}};card.data.character_book={entries:[{enabled:true,comment:'格式',content:'<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>'}]};
 globalThis.Mvu={getMvuData:options=>{reads.push(options.message_id);return {stat_data:state};},parseMessage(){assert.fail('request preparation must not write native variables');}};
 try{
  f.context.chat.splice(0,f.context.chat.length,{is_user:false,mes:'<reply><body>1 旧伞仍在门边。</body><cells/><archive/></reply>'});await f.host.sync();
  const view=await f.host.listTurnReviews(),draft=view.reviews.find(row=>row.status==='pending');await f.host.confirmTurn({...draft,contextKey:view.contextKey,expectedRevision:view.revision});
  f.context.chat.push({is_user:true,mes:'继续谈话。'});
  await f.host.before('normal');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  await f.host.historyInput(f.context.chat.map((message,index)=>({...clone(message),index})),'normal');
  const request={messages:await f.nativePayload()};f.host.captureTemplatePayload(request);await f.host.payloadReady(request);
  assert.equal(f.host.latest().promptAudit.finalPresetReused,true);
  assert.equal(f.host.accepted(),true);assert(reads.length>=2,'before and payloadReady must both verify the native snapshot');const serialized=JSON.stringify(request.messages);assert.match(serialized,/旧伞仍在门边/);assert.match(serialized,/继续谈话。/);assert.deepEqual(state,{count:0,enabled:false,text:''});
 }finally{f.dispose();if(previous===undefined)delete globalThis.Mvu;else globalThis.Mvu=previous;}
});

test('missing native coverage blocks before any outgoing request mutation',async()=>{
 const error=Object.assign(new Error('native after-combine was not observed'),{code:'NATIVE_LAYER_NOT_READY'}),f=await fixture({readyError:error});await f.host.before('normal');
 const request=f.payload(),before=clone(request);await assert.rejects(f.host.payloadReady(request),e=>e===error);
 assert.deepEqual(request,before);assert.equal(f.host.accepted(),false);
});

for(const saved of [true,false])test('native history builds while identity persistence is pending and blocks dispatch until confirmed: '+saved,async()=>{
 const f=await fixture({realNative:true,manualReview:true});
 try{
  await f.host.before('normal');
  let resolveSave,saveCalls=0;
  const save=new Promise(resolve=>{resolveSave=resolve;});
  f.context.saveChat=()=>{saveCalls++;return save;};
  f.context.chat.push({is_user:true,mes:'刚输入的新行动。'});
  const nativeChat=f.context.chat.map((message,index)=>({...clone(message),index}));
  const history=await f.host.historyInput(nativeChat,'normal');
  assert.equal(history.route,'three-layer');
  assert.match(nativeChat.at(-1).mes,/刚输入的新行动/);
  assert.equal(saveCalls,1);
  await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);f.host.afterCombine({dryRun:false});
  const request={messages:await f.nativePayload()};f.host.captureTemplatePayload(request);
  const before=clone(request);
  let complete=false;
  const pending=f.host.payloadReady(request).finally(()=>{complete=true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(complete,false);assert.equal(f.host.accepted(),false);assert.deepEqual(request,before);
  resolveSave(saved);
  if(saved){
   await pending;assert.equal(f.host.accepted(),true);
  }else{
   await assert.rejects(pending,error=>error.code==='HISTORY_IDENTITY_SAVE');assert.equal(f.host.accepted(),false);
   f.context.saveChat=async()=>{saveCalls++;return true;};
   await f.host.event('GENERATION_STOPPED');
   await f.host.before('normal');
   assert.equal(saveCalls,2,'the failed identity save is retried before a later turn');
  }
  assert.equal(f.host.historyPerformanceReport().archiveReuses,1);
  assert.equal(f.host.historyPerformanceReport().identitySaveFailures,saved?0:1);
 }finally{f.dispose();}
});

test('native card quotations do not become a second registry or an unexpanded configuration macro',async()=>{
 const content=cardText+'\n原卡的格式示例：\n[REGISTRY]\n这是引文，不是当前输出合同。\n{{tisya_literal_in_source}}',f=await fixture({cardContent:content});
 await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.afterCombine({dryRun:false});const request=f.payload();await f.host.payloadReady(request);
 assert.equal(f.host.accepted(),true);assert(request.messages.some(message=>message.content?.includes(content)));
});

test('native layer ownership ends on stop, chat switch and explicit clear',async()=>{
 const f=await fixture();await f.host.before('normal');let count=f.calls.filter(x=>x==='end').length;
 await f.host.event('GENERATION_STOPPED');assert.equal(f.calls.filter(x=>x==='end').length,count+1);
 await f.host.event('CHAT_CHANGED');assert.equal(f.calls.filter(x=>x==='end').length,count+2);
 f.host.clear();assert.equal(f.calls.filter(x=>x==='end').length,count+3);
});

test('an old native agent resume cannot bypass the source preparation boundary',async()=>{
 const f=await fixture();assert.doesNotThrow(()=>f.host.assertNativeResume({agentResume:false}));
 assert.throws(()=>f.host.assertNativeResume({agentResume:true}),error=>error.code==='NATIVE_LAYER_RESUME_UNAVAILABLE');
 assert.equal(f.host.accepted(),false);assert.deepEqual(f.source,f.stored);
});

test('before runs independent native and contractor reads concurrently while final MVU evidence stays enforced',async()=>{
 const previous=globalThis.Mvu,state={count:0};let releaseNative,nativeReadStarted=false,directionsStarted=false;
 const nativeGate=new Promise(resolve=>releaseNative=resolve);
 const f=await fixture({getContractorMessages:async()=>{directionsStarted=true;return [];}});
 const card=f.context.characters[0];card.name='守夜人';card.data.extensions={tavern_helper:{scripts:[{type:'script',enabled:true,id:'mvu',content:"import 'https://example.test/MagVarUpdate@master/bundle.js'"}],},world:'MVU书'};
 card.data.character_book={entries:[{enabled:true,comment:'格式',content:'<UpdateVariable><JSONPatch>[]</JSONPatch></UpdateVariable>'}]};
 f.context.loadWorldInfo=async()=>{nativeReadStarted=true;await nativeGate;return {entries:Object.fromEntries(f.context.characters[0].data.character_book.entries.map((entry,uid)=>[uid,{...entry,uid}]))};};
 globalThis.Mvu={getMvuData:()=>({stat_data:state}),parseMessage(){}};
 let job;
 try{
  job=f.host.before('normal');await new Promise(resolve=>setTimeout(resolve,20));assert.equal(nativeReadStarted,true);assert.equal(directionsStarted,true);
 }finally{releaseNative();}
 try{
  await job;state.count++;await assert.rejects(f.host.payloadReady(f.payload()),error=>error.code==='NATIVE_MVU_STALE');
 }finally{f.dispose();if(previous===undefined)delete globalThis.Mvu;else globalThis.Mvu=previous;}
});

test('selected native reply restores only public prose once through final Matrix assembly',async()=>{
 const f=await fixture({realNative:true,manualReview:true});
 try{
  const head='<reply><task>PRIVATE_INTENT</task><anchor phase="before">情节|PRIVATE_ANCHOR</anchor><title>借书|~|~|~</title><body>1 窗外下起雨来。\n';
  const mes='2 灯灭了。</body><anchor phase="after">余波|PRIVATE_AFTER</anchor><extra><cells>PRIVATE_CELL</cells><vars/></extra><archive/><proposals/></reply>';
  const first=f.context.chat[0];first.mes=mes;
  first.extra.native={gemini:{content:{parts:[{thought:true,text:head},{text:mes}]}}};
  await f.host.before('normal');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const copy=f.context.chat.map((message,index)=>({...clone(message),index}));
  await f.host.historyInput(copy,'normal');
  const payload={model:'fixture-model',stream:true,messages:await f.nativePayload()};
  f.host.captureTemplatePayload(payload);await f.host.payloadReady(payload);
  const text=payload.messages.map(m=>m.content).join('\n');
  assert.equal(text.match(/窗外下起雨来。/g)?.length,1);
  assert.ok(text.includes('<recent_situation>\n[PREVIOUS_REPLY_BODY]\n窗外下起雨来。\n灯灭了。\n\n[CURRENT_USER_INPUT]\n继续谈话。\n</recent_situation>'));
  assert.doesNotMatch(text,/PRIVATE_(INTENT|ANCHOR|AFTER|CELL)/);
  assert.equal(first.mes,mes);
 }finally{f.dispose();}
});

test('an appended user message reuses only the same prepared workspace and an unchanged native prefix',async()=>{
 const f=await fixture({manualReview:true,preassembly:true});
 try{
  await f.host.event('CHAT_CHANGED');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
  await f.host.before('normal');
  const prior=await f.host.peekDatabase('extension-turn'),head=f.context.chatMetadata.tisya_engine.chat_uid;
  f.context.chat.push({is_user:true,mes:'拿起雨伞。'});
  assert.deepEqual(await f.host.peekMediaHead(),{revision:prior.revision,contextKey:prior.contextKey});
  assert.deepEqual(await f.host.peekDatabase('extension-turn'),prior);
  assert.equal(f.host.historyPerformanceReport().appendedTurnReads,2);
  const original=f.context.chat[0].mes;
  f.context.chat[0].mes='换了候选。';
  assert.equal(await f.host.peekMediaHead(),null);
  f.context.chat[0].mes=original;
  const old=await f.storage.get(head);
  assert.equal(await f.storage.commit(head,old.local_revision,{...old,local_revision:old.local_revision+1}),true);
  assert.equal(await f.host.peekMediaHead(),null);
  assert.equal((await f.host.peekDatabase('extension-turn')).revision,old.local_revision+1);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

test('a changed command during the paint opportunity blocks the native history copy',async()=>{
 const f=await fixture({manualReview:true});
 const document=Object.getOwnPropertyDescriptor(globalThis,'document'),scheduler=Object.getOwnPropertyDescriptor(globalThis,'scheduler');
 try{
  await f.host.before('normal');
  const message={is_user:true,mes:'出门。'};f.context.chat.push(message);
  const chat=f.context.chat.map((row,index)=>({...clone(row),index})),before=clone(chat);
  Object.defineProperty(globalThis,'document',{value:{},configurable:true});
  Object.defineProperty(globalThis,'scheduler',{configurable:true,value:{async yield(){message.mes='回家。';}}});
  await assert.rejects(f.host.historyInput(chat,'normal'),{code:'HISTORY_STALE'});
  assert.deepEqual(chat,before);assert.equal(f.host.accepted(),false);
 }finally{
  for(const [key,descriptor] of Object.entries({document,scheduler})){
   if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
  await f.host.event('GENERATION_STOPPED');f.dispose();
 }
});

test('native user-floor notification yields only for the current ordinary send',async()=>{
 const f=await fixture({manualReview:true});
 try{
  assert.equal(f.host.userMessageSent(),undefined);
  await f.host.before('normal');
  const done=f.host.userMessageSent();
  assert.equal(typeof done.then,'function');await done;
  assert.equal(f.host.historyPerformanceReport().uiYields,1);
  const id=f.context.chatId;f.context.chatId='other';
  assert.equal(f.host.userMessageSent(),undefined);
  f.context.chatId=id;await f.host.event('GENERATION_STOPPED');
  assert.equal(f.host.userMessageSent(),undefined);
  assert.equal(f.host.historyPerformanceReport().uiYields,1);
 }finally{f.dispose();}
});

test('ordinary reply lets the native host paint the user and two assistant stages without delaying stream tokens',async()=>{
 const f=await fixture();
 try{
  assert.equal(f.host.messageRendered(true),undefined);
  await f.host.before('normal');
  assert.equal(f.host.messageRendered(true),undefined);
  await f.host.messageRendered(false);
  assert.equal(f.host.messageRendered(false),undefined);
  await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  await f.host.payloadReady(f.payload());
  f.context.streamingProcessor={isFinished:false,isStopped:false};
  assert.equal(f.host.messageRendered(true),undefined);
  f.context.streamingProcessor.isFinished=true;
  await f.host.messageRendered(true);await f.host.messageRendered(true);
  assert.equal(f.host.messageRendered(true),undefined);
  assert.equal(f.host.historyPerformanceReport().uiYields,3);
  await f.host.event('GENERATION_STOPPED');
  assert.equal(f.host.messageRendered(true),undefined);
 }finally{f.dispose();}
});

test('unchanged media render needs only the head, never reuses edited text or another committed revision',async()=>{
 const f=await fixture({manualReview:true,preassembly:true});
 try{
  const prior=await f.host.peekDatabase(),id=f.context.chatMetadata.tisya_engine.chat_uid;
  assert.deepEqual(await f.host.peekMediaHead(),{contextKey:prior.contextKey,revision:prior.revision});
  const original=f.context.chat[0].mes;f.context.chat[0].mes='新的候选';
  assert.equal(await f.host.peekMediaHead(),null);
  f.context.chat[0].mes=original;
  const old=await f.storage.get(id);
  assert.equal(await f.storage.commit(id,old.local_revision,{...old,local_revision:old.local_revision+1}),true);
  assert.equal(await f.host.peekMediaHead(),null);assert.equal((await f.host.peekDatabase()).revision,prior.revision+1);
  assert.equal(f.host.historyPerformanceReport().mediaHeadHits,1);
 }finally{f.dispose();}
});

test('a real direction edit after preparation still rejects the outgoing payload',async()=>{
 let note='first';
 const f=await fixture({getContractorMessages:async()=>[{role:'system',content:note}]});
 try{
  await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  note='changed';
  await assert.rejects(f.host.payloadReady(f.payload()),{code:'TURN_DIRECTION_STALE'});
  assert.equal(f.host.accepted(),false);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose()}
});

test('final extension validation shares the dispatch head once, never across an edit or future read',async()=>{
 let f,checks=0;
 const getContractorMessages=async options=>{
  if(options?.readExtensions){
   const view=await options.readExtensions();
   assert.equal(view.contextKey,prior.contextKey);assert.equal(view.revision,prior.revision);checks++;
  }
  return [];
 };
 f=await fixture({manualReview:true,preassembly:true,getContractorMessages});
 let prior;
 try{
  await f.host.event('CHAT_CHANGED');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
  await f.host.before('normal');prior=await f.host.peekDatabase('extension-turn');
  f.context.chat.push({is_user:true,mes:'推开窗。'});
  await f.host.historyInput(f.context.chat.map((message,index)=>({...clone(message),index})),'normal');
  await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const id=f.context.chatMetadata.tisya_engine.chat_uid,stat=f.storage.stat;let reads=0;
  f.storage.stat=async key=>{if(key===id)reads++;return stat(key);};
  await f.host.payloadReady(f.payload());
  assert.equal(checks,1);assert.equal(reads,1);assert.equal(f.host.historyPerformanceReport().sharedHeadReads,1);
  assert.equal(f.host.accepted(),true);
  await f.host.peekMediaHead();assert.equal(f.host.historyPerformanceReport().sharedHeadReads,1);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

test('an edit committed while the user identity save is pending invalidates the shared dispatch read',async()=>{
 const f=await fixture({manualReview:true,preassembly:true});
 let resolveSave;
 try{
  await f.host.event('CHAT_CHANGED');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
  await f.host.before('normal');assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);
  f.context.saveChat=()=>new Promise(resolve=>{resolveSave=resolve;});
  f.context.chat.push({is_user:true,mes:'再等一等。'});
  await f.host.historyInput(f.context.chat.map((m,index)=>({...clone(m),index})),'normal');
  await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const request=f.payload(),check=assert.rejects(f.host.payloadReady(request),{code:'PREASSEMBLY_STALE'});
  const id=f.context.chatMetadata.tisya_engine.chat_uid,old=await f.storage.get(id);
  assert.equal(await f.storage.commit(id,old.local_revision,{...old,local_revision:old.local_revision+1}),true);
  resolveSave(true);await check;
  assert.equal(f.host.accepted(),false);assert.equal(f.host.historyPerformanceReport().sharedHeadReads,0);
 }finally{resolveSave?.(true);await f.host.event('GENERATION_STOPPED');f.dispose();}
});

async function readyUser(check,committed,early=false){
 const f=await fixture({manualReview:true,preassembly:true,readNativeCheckpoint:check,onMediaCommit:committed});
 f.context.chatMetadata.integrity="fixture";
 await f.host.event('CHAT_CHANGED');
 for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
 await f.host.before('normal');
 f.prior=await f.host.peekDatabase('extension-turn');
 f.context.chat.push({is_user:true,mes:'推开门。'});
 if(early){
  await f.host.userMessageSent(f.context.chat.length-2);
  assert.equal(f.context.chat.at(-1).extra?.tisya_engine?.uid,undefined);
  await f.host.userMessageSent(f.context.chat.length-1);
  f.stamped=f.context.chat.at(-1).extra?.tisya_engine?.uid;
  assert.ok(f.stamped);
 }
 await f.host.historyInput(f.context.chat.map((message,index)=>({...clone(message),index})),'normal');
 await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
 return f;
}
async function pendingReply(check,committed){
 const f=await readyUser(check?(c=>c.chat.at(-1).is_user?[{chat_metadata:clone(c.chatMetadata)},...clone(c.chat)]:check(c)):null,committed);
 await f.host.payloadReady(f.payload());
 f.context.chat.push({is_user:false,mes:'<reply><body>1 门开了。</body></reply>',swipe_id:0,swipe_info:[{extra:{}}]});
 return f;
}

test('only a verified appended reply may hold the prior media until publish',async()=>{
 let updates=0;const f=await pendingReply(null,()=>updates++);
 try{
  const {host,context:c}=f;
  const head={contextKey:f.prior.contextKey,revision:f.prior.revision};
  assert.deepEqual(await host.peekMediaHead(),head);
  const text=c.chat[0].mes;c.chat[0].mes+='修改';assert.equal(await host.peekMediaHead(),null);c.chat[0].mes=text;
  c.chat.at(-2).mes+='改写';assert.equal(await host.peekMediaHead(),null);c.chat.at(-2).mes='推开门。';
  c.chat.at(-1).swipe_id=1;assert.equal(await host.peekMediaHead(),null);c.chat.at(-1).swipe_id=0;
  const id=c.chatMetadata.tisya_engine.chat_uid;
  const stat=f.storage.stat;f.storage.stat=async()=>({...await stat(id),token:'new'});
  assert.equal(await host.peekMediaHead(),null);f.storage.stat=stat;
  assert.deepEqual(await host.peekMediaHead(),head);
  await host.event('GENERATION_ENDED');
  assert.equal(updates,1);assert.equal(host.projectionCacheReport().replyMediaHits,2);
  assert.notDeepEqual(await host.peekMediaHead(),head);
 }finally{f.dispose();}
});

test('native reply identity needs matching local proof, or a separate successful save',async()=>{
 for(const mode of ['exact','wrong-swipe','unreadable','wrong-source','failed-write']){
  const f=await pendingReply(async c=>{
   if(mode==='unreadable')throw Error('unavailable');
   const copy=clone(c.chat);
   if(mode==='wrong-swipe')copy.at(-1).swipe_info[0].extra={};
   if(mode==='wrong-source')copy.at(-1).mes='edited';
   if(mode==='failed-write')return null;
   return [{chat_metadata:clone(c.chatMetadata)},...copy];
  });
  try{
   const {host,context:c}=f;let saves=0;c.saveChat=async()=>{saves++;return mode!=='failed-write';};
   await host.messageRendered(true,c.chat.length-1);
   assert.ok(c.chat.at(-1).extra?.tisya_engine?.uid);
   if(mode==='failed-write')await assert.rejects(host.event('GENERATION_ENDED'),{code:'HISTORY_IDENTITY_SAVE'});
   else await host.event('GENERATION_ENDED');
   assert.equal(saves,mode==='exact'?0:1);
   const r=host.projectionCacheReport();assert.equal(r.checkpointHits,mode==='exact'?2:1);assert.equal(r.checkpointFallbacks,mode==='exact'?0:1);
  }finally{f.dispose();}
 }
});

test('dispatch verifies the native user checkpoint once and requires a saved identity even on failure',async()=>{
 for(const mode of ['exact','late-hook','wrong-owner','changed-source','failed-write','late-switch']){
  let reads=0,saves=0;
  const f=await readyUser(async c=>{
   reads++;
   const metadata=clone(c.chatMetadata),chat=clone(c.chat);
   if(mode==='wrong-owner')metadata.tisya_engine.chat_uid='someone else';
   if(mode==='changed-source')chat.at(-1).mes='edited';
   if(mode==='failed-write')return null;
   if(mode==='late-switch')f.context.chatMetadata=clone(c.chatMetadata);
   return [{chat_metadata:metadata},...chat];
  },null,mode!=='late-hook');
  try{
   if(f.stamped)assert.equal(f.context.chat.at(-1).extra.tisya_engine.uid,f.stamped);
   f.context.saveChat=async()=>{saves++;return mode!=='failed-write';};
   if(['failed-write','late-switch'].includes(mode))await assert.rejects(f.host.payloadReady(f.payload()),{code:'HISTORY_IDENTITY_SAVE'});
   else await f.host.payloadReady(f.payload());
   assert.equal(reads,1,mode);assert.equal(saves,['exact','late-hook','late-switch'].includes(mode)?0:1,mode);
   assert.equal(f.host.projectionCacheReport().checkpointHits,['exact','late-hook'].includes(mode)?1:0);
  }finally{f.dispose();}
 }
});

test('a stalled animation frame, background tab and late timer never strand a reply or resume it twice',async()=>{
 for(const mode of ['normal','stalled','hidden','no-frame']){
  let resume,deadline,tasks=0,cancels=0,clears=0;
  const win={
   document:{hidden:mode==='hidden'},
   requestAnimationFrame:mode==='no-frame'?undefined:fn=>{resume=fn;return 12;},
   cancelAnimationFrame:id=>{assert.equal(id,12);cancels++;},
   setTimeout:(fn,delay)=>{assert.ok(delay>0&&delay<100);deadline=fn;return 13;},
   clearTimeout:id=>{assert.equal(id,13);clears++;}
  };
  const done=yieldReplyFrame(win,async()=>{tasks++;});
  if(['normal','stalled'].includes(mode)){
   assert.equal(tasks,0);
   if(mode==='normal')resume();else deadline();
   resume();deadline();
   assert.equal(cancels,1);assert.equal(clears,1);
  }else assert.equal(deadline,undefined);
  await done;assert.equal(tasks,1);
 }
});

test('reply paint opportunities belong only to the live non-streaming append and never write its contents',async()=>{
 const f=await pendingReply(null);
 try{
  const {host,context:c}=f;
  const id=c.chat.length-1,row=c.chat[id],source=clone(c.chat);
  const before=host.historyPerformanceReport().uiYields;
  assert.equal(host.replyBreak('other',id),undefined);
  assert.equal(host.replyBreak('variables',id-1),undefined);
  assert.equal(host.replyBreak('variables',id,1),undefined);
  const metadata=c.chatMetadata;c.chatMetadata=clone(metadata);
  assert.equal(host.replyBreak('variables',id,0),undefined);c.chatMetadata=metadata;
  c.streamingProcessor={isFinished:false,isStopped:false};
  assert.equal(host.replyBreak('mounted',id),undefined);
  c.streamingProcessor=null;
  row.swipe_id=1;assert.equal(host.replyBreak('mounted',id),undefined);row.swipe_id=0;
  const first=host.replyBreak('variables',id,0);assert.equal(typeof first.then,'function');
  assert.equal(host.replyBreak('variables',id,0),undefined);await first;
  c.chat[id]=clone(row);assert.equal(host.replyBreak('mounted',id),undefined);c.chat[id]=row;
  await host.replyBreak('mounted',id);
  assert.equal(host.replyBreak('mounted',id),undefined);
  assert.equal(host.historyPerformanceReport().replyBreaks,2);
  assert.equal(host.historyPerformanceReport().uiYields-before,2);
  assert.deepEqual(c.chat,source);
  await host.event('GENERATION_STOPPED');
  assert.equal(host.replyBreak('mounted',id),undefined);
 }finally{f.dispose();}
});

test('a missing variable plugin needs no notification and a late variable event cannot stall an inserted message',async()=>{
 const f=await pendingReply(null);
 try{
  const {host,context:c}=f,id=c.chat.length-1;
  await host.replyBreak('mounted',id);
  assert.equal(host.replyBreak('variables',id,0),undefined);
  assert.equal(host.historyPerformanceReport().replyBreaks,1);
 }finally{f.dispose();}
});

test('an unreadable history turn has a single safe notice and the next valid turn clears it',async()=>{
 const notices=[],f=await fixture({realNative:true,manualReview:true,onHistoryNotice:(code,issue)=>notices.push({code,issue})});
 try{
  const first=f.context.chat[0];
  const send=async mark=>{
   first.mes='<reply><task>PRIVATE_TASK</task><body>1 窗外下雨。\n\n'+mark+' 灯灭了。</body><extra><cells>PRIVATE_CELL</cells><vars/></extra><archive/><proposals/></reply>';
   const original=first.mes;
   await f.host.before('normal');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
   await f.host.historyInput(f.context.chat.map((message,index)=>({...clone(message),index})),'normal');
   const payload={model:'fixture-model',stream:true,messages:await f.nativePayload()};
   f.host.captureTemplatePayload(payload);await f.host.payloadReady(payload);
   const text=payload.messages.map(m=>m.content).join('\n');
   assert.doesNotMatch(text,/PRIVATE_|BODY_UNREADABLE|NUMBER_SEQUENCE/);
   assert.equal(first.mes,original);
   return text;
  };
  const excluded=await send(3);
  assert.ok(excluded.includes('<recent_situation>\n[CURRENT_USER_INPUT]\n继续谈话。\n</recent_situation>'));
  assert.doesNotMatch(excluded,/窗外下雨。|灯灭了。/);
  const issue={code:'NUMBER_SEQUENCE',expected:2,actual:3};
  assert.deepEqual(notices,[{code:'BODY_UNREADABLE',issue}]);
  assert.deepEqual(f.host.historyPerformanceReport().lastBodyIssue,issue);
  await f.host.event('GENERATION_STOPPED');
  const included=await send(2);
  assert.equal(included.match(/窗外下雨。/g)?.length,1);
  assert.equal(notices.length,1);
  assert.equal(f.host.historyPerformanceReport().lastBodyIssue,null);
  assert.equal(f.host.historyPerformanceReport().lastBodyCode,'OK');
  assert.equal(f.host.historyPerformanceReport().bodyUnreadable,1);
 }finally{f.dispose();}
});

test('final native messages keep task literals outside the public body and retain one copy of each turn',async()=>{
 const notices=[],f=await fixture({realNative:true,manualReview:true,onHistoryNotice:code=>notices.push(code)});
 try{
  const first=f.context.chat[0];
  first.mes='<reply id="tisya-onepass-1"><task format="pipes">叙事|PRIVATE_TASK；<body>以示例形式呈现</task><anchor phase="before">构想|PRIVATE_ANCHOR</anchor><title format="pipes">标题|~|~|~</title><body min="2000" max="5000" unit="字">1 门开了。\n\n  ２：风停了。\n\n3 雨落下。</body><anchor phase="after">余波|PRIVATE_AFTER</anchor><extra><cells format="form">PRIVATE_CELLS</cells><vars/></extra><archive format="form">PRIVATE_ARCHIVE</archive><actions>PRIVATE_ACTIONS</actions></reply>';
  const before=first.mes;
  f.context.chat.unshift({is_user:true,mes:'推开门。'});
  f.context.chat.at(-1).mes='继续。';
  await f.host.before('normal');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  await f.host.historyInput(f.context.chat.map((message,index)=>({...clone(message),index})),'normal');
  const payload={model:'fixture-model',stream:true,messages:await f.nativePayload()};
  f.host.captureTemplatePayload(payload);await f.host.payloadReady(payload);
  const text=payload.messages.map(m=>m.content).join('\n');
  const expected='<recent_situation>\n[PREVIOUS_USER_INPUT]\n推开门。\n\n[PREVIOUS_REPLY_BODY]\n门开了。\n\n风停了。\n\n雨落下。\n\n[CURRENT_USER_INPUT]\n继续。\n</recent_situation>';
  assert.deepEqual(text.match(/<recent_situation>[\s\S]*?<\/recent_situation>/g),[expected]);
  for(const phrase of ['推开门。','门开了。','风停了。','雨落下。'])assert.equal(text.split(phrase).length,2,phrase);
  assert.doesNotMatch(text,/PRIVATE_|以示例形式呈现/);
  assert.equal(first.mes,before);
  assert.deepEqual(notices,[]);
  assert.equal(f.host.historyPerformanceReport().lastBodyCode,'OK');
 }finally{f.dispose();}
});

test('a desk commit prepares its own head, with isolated data and the same send guards',async()=>{
 const f=await fixture({manualReview:true,preassembly:true});
 try{
  await f.host.event('CHAT_CHANGED');
  const db=await f.host.readDatabase();
  const put=(id,expectedRevision=db.revision)=>f.host.commitDatabase({operationId:id,contextKey:db.contextKey,expectedRevision,
   source:{kind:'phone-desk'},changes:[{tableId:'ACTOR',recordId:'u',values:{name:'小青'}}]});
  const row=await put('desk-one');
  row.state.tables.ACTOR.u.values.name='CANARY';
  await assert.rejects(put('desk-stale'),e=>e.code==='SAVE_CONFLICT');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().deskPrepared;n++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(f.host.historyPerformanceReport().deskPrepared,1);
  assert.equal((await f.host.readDatabase()).state.tables.ACTOR.u.values.name,'小青');
  await put('desk-two',row.revision);
  assert.ok(f.host.historyPerformanceReport().deskWriteReuses>=1);
  for(let n=0;n<180&&f.host.historyPerformanceReport().deskPrepared<2;n++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(f.host.historyPerformanceReport().deskPrepared,2);
  await f.host.before('normal');assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);
  await f.host.event('GENERATION_STOPPED');
  assert.doesNotMatch(JSON.stringify(f.host.historyPerformanceReport()),/desk-one|小青|CANARY/);
 }finally{f.dispose()}
});

test('zero selections deliver one current-body instruction to the final host messages on the first send',async()=>{
 const {Window}=await import('happy-dom');
 const {createExtensionPresentationService}=await import('../extension-host.mjs');
 const {createSource,setAudience}=await import('../engine/extension-sources.mjs');
 const {EXTENSION_PREFERENCE_SCHEMA:pref}=await import('../extension-preferences.mjs');
 const {EXTENSION_BLOCK_SCHEMA:block,EXTENSION_ITEM_SCHEMA:item}=await import('../extension-presentation.mjs');
 const rt=new Runtime();rt.data.runtime.scope={session_ref:'s',world_ref:'w',branch_ref:'main'};
 rt.registerTable('T_STATIC_WORLDS',[{key:'name',type:'TEXT'}]);rt.newRecord('T_STATIC_WORLDS',{name:'渡口'},'w');
 for(const schema of [pref,block,item])rt.registerTable(schema.id,schema.fields,schema.label);
 for(const view of ['forum','danmaku']){
  const s=createSource(view,0);
  if(view==='forum'){s.mode='all';setAudience(s,'高维',['读者'],'追更')}
  rt.newRecord(pref.id,{world_ref:'w',view_id:view,source_plan:{enabled:true,sources:[s]}},view);
 }
 const w=new Window();let service;
 const f=await fixture({state:rt.data,manualReview:true,getContractorMessages:async options=>{
  const snapshot=await options?.readExtensions?.();
  return [{role:'system',content:(await service.compilePreferences({snapshot})).prompt}];
 }});
 service=createExtensionPresentationService({document:w.document,getContext:()=>f.context,database:{peek:f.host.peekDatabase}});
 try{
  await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const request=f.payload();await f.host.payloadReady(request);
  const text=request.messages.map(m=>m.content).join('\n');
  assert.equal(text.split('[EXTENSION.CONFIG]').length,2);
  assert.equal(text.split('刚写完的完整 body').length,2);
  const c=JSON.parse(text.split('[EXTENSION.CONFIG]')[1].split('[/EXTENSION.CONFIG]')[0]);
  assert.deepEqual(c.views.map(v=>v.sources[0].access.mode),['all','public']);
  assert.deepEqual(c.evidence,{});
 }finally{await w.happyDOM.abort()}
});

import {makeRevision} from '../revision.js';
test('fragment delivery keeps one creative skeleton and active configuration, skips unrelated generation and restores normal delivery',async()=>{
 const f=await fixture({getContractorMessages:async()=>[{role:'system',content:'UNRELATED_EXTENSION_RUN'}]});
 const req=makeRevision({text:'<reply><body>1 她微微一怔。\n\n2 船开了。</body><extra><theater>猫在等船。</theater></extra><cells/><vars/><archive/><actions/></reply>',id:2,chatId:'layer-host'},{mode:'segments',selected:[1],direction:'留白'});
 for(const focus of [true,false]){
  f.host.setRevision(focus?req:null);await f.host.before(focus?'swipe':'normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});const request=f.payload();await f.host.payloadReady(request);
  const all=request.messages.map(m=>m.content).join('\n');
  for(const section of ['[RR]@ROUTE','[CREATIVE.GUIDE]\n','[ACTIVE.CONFIG]\n','[REGISTRY]\n','[FLOW]\n','[COMMIT.READY]\n','[PREPARE_STEP]\n'])assert.equal(all.split(section).length-1,1,section);
  for(const tag of ['@REVISION.READ :=','@REVISION.EDIT :=','@REVISION.READBACK :=','@REVISION.PREF :=','@REVISION.PARTS ::','"kind":"revision-fragments"'])assert.equal(all.split(tag).length-1,Number(focus),tag);
  assert.equal(all.includes('UNRELATED_EXTENSION_RUN'),!focus);
  if(focus){
   const m=request.messages.find(row=>row.content.includes('"kind":"revision-fragments"'));
   assert.equal(m.role,'user');assert.deepEqual(JSON.parse(m.content),{kind:'revision-fragments',body:'1 她微微一怔。\n\n2 船开了。',targets:[{n:1,name:'第 1 段',text:'她微微一怔。'}],direction:'留白',details:'',style:[],ban:[]});
   assert(!all.includes('@ENVELOPE ::'));assert(all.includes('PERSON:=第二人称互动叙事'));
  }
  f.host.clear();
 }
 f.dispose();
});

test('native marked template resolves the approved revision skeleton before model dispatch',async()=>{
 const f=await fixture({realNative:true});
 try{
  const source='<reply><body>1 伸手。</body><extra><theater>还在等。</theater></extra><cells/></reply>';
  f.host.setRevision(makeRevision({text:source,id:2,chatId:'layer-host'},{mode:'segments',selected:[1],direction:'留白'}));
  await f.host.before('swipe');await f.host.entriesLoaded({globalLore:[],characterLore:[],chatLore:[],personaLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  const request={messages:await f.nativePayload()};f.host.captureTemplatePayload(request);await f.host.payloadReady(request);
  const raw=JSON.stringify(request.messages);
  assert.equal(raw.split('@REVISION.PARTS ::').length-1,1);assert.equal(raw.split('@REVISION.EDIT :=').length-1,1);
  assert.doesNotMatch(raw,/⟦TISYA_TEMPLATE|@ENVELOPE ::|还在等。/);
 }finally{f.dispose();}
});

test('a warm send rejects a same-revision replacement during the last async extension read',async()=>{
 let f,changed=0;
 const getContractorMessages=async options=>{
  if(options?.readExtensions){
   await options.readExtensions();
   const {contextKey}=await f.host.readGlobalPreferences();
   const defaults=await f.storage.get(contextKey);
   await f.storage.set(contextKey,{...defaults,state:{...defaults.state,tables:{T_PREF_SCOPES:{}}}});
   changed++;
  }
  return [];
 };
 f=await fixture({manualReview:true,preassembly:true,getContractorMessages});
 try{
  const {contextKey}=await f.host.readGlobalPreferences();
  await f.storage.set(contextKey,{state:new Runtime().data,local_revision:3});
  await f.host.event('CHAT_CHANGED');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
  await f.host.before('normal');
  assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);
  await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
  await assert.rejects(f.host.payloadReady(f.payload()),{code:'PREASSEMBLY_STALE'});
  assert.equal(changed,1);
  assert.equal(f.host.accepted(),false);
  assert.equal(f.host.contextPreview(),null);
  assert.equal(f.host.dispatchReport().staleInputs,1);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

async function preparedNativeRequest(f,{realNative=true,capture=true,scan={globalLore:[],characterLore:[],chatLore:[],personaLore:[]}}={}){
 await f.host.before('normal');
 await f.host.entriesLoaded(scan);
 f.host.activated([]);await f.host.afterCombine({dryRun:false});
 await f.host.historyInput(f.context.chat.map((m,index)=>({...clone(m),index})),'normal');
 if(!realNative)return f.payload();
 const request={messages:await f.nativePayload()};
 if(capture)f.host.captureTemplatePayload(request);
 return request;
}

test('reference scanning and extensions share each book read, then recheck it on every EJS delivery',async()=>{
 const name='PRIVATE_REFERENCE_BOOK',book={entries:{
  8:{uid:8,comment:'渡口',content:'渡口有灯。',key:['渡口']},
  9:{uid:9,content:'@tisya/1\n@entry 渡口\n---\n<% if (chance(100)) { %><%= pick("船") %><% } %>'},
  10:{uid:10,content:'@tisya/1\n@item 船 渡轮\n---\nBOOK_ITEM_SELECTED'},
  11:{uid:11,content:'@tisya/1\n@item 备忘 渡轮二\n---\nBOOK_ITEM_UNUSED'}
 }};
 const phases=[],views=[],loads=[];
 const getContractorMessages=async options=>{
  const source=await options.readBook(name);
  const view=await options.readPreparedExtensions();
  phases.push(options.prepare?'prepare':'verify');
  views.push([source.entries[8].content,view.contextKey,view.revision]);
  return [];
 };
 const f=await fixture({realNative:true,manualReview:true,preassembly:true,getContractorMessages});
 try{
  let editDuringRead=false;
  f.context.extensionSettings.EjsTemplate={enabled:true,generate_enabled:true};
  f.context.loadWorldInfo=async key=>{
   loads.push(key);
   await Promise.resolve();
   if(editDuringRead)book.entries[8].content='渡口的灯灭了。';
   return book;
  };
  const settings=f.host.config.read();settings.story.referenceBooks=[name];await f.host.config.save(settings);
  const scan={globalLore:[],characterLore:[],chatLore:[],personaLore:[]};
  const request=await preparedNativeRequest(f,{scan});
  assert.deepEqual(loads,[name]);
  assert.deepEqual(phases,['prepare']);
  assert.deepEqual(scan.chatLore.map(row=>[row.world,row.content]),[[name,'渡口有灯。']]);
  assert.match(JSON.stringify(request.messages),/⟦TISYA_TEMPLATE/);
  request.messages.find(row=>row.role==='user').content+='\nEJS_BOOK_ADDITION';
  await f.host.payloadReady(request);
  assert.deepEqual(loads,[name,name]);
  assert.deepEqual(phases,['prepare','verify']);
  assert.deepEqual(views[1],views[0]);
  assert.equal(f.host.dispatchReport().context.bookReads,2);
  assert.equal(f.host.dispatchReport().context.extensionBorrows,2);
  const delivered=clone(request.messages);
  assert.doesNotMatch(JSON.stringify(delivered),/⟦TISYA_TEMPLATE/);
  assert.equal(JSON.stringify(delivered).split('EJS_BOOK_ADDITION').length-1,1);
  assert.equal(JSON.stringify(delivered).split('BOOK_ITEM_SELECTED').length-1,1);
  assert.doesNotMatch(JSON.stringify(delivered),/@tisya|BOOK_ITEM_UNUSED|<%=/);
  await f.host.payloadReady(request);
  assert.deepEqual(loads,[name,name,name]);
  assert.deepEqual(phases,['prepare','verify','verify']);
  assert.equal(f.host.dispatchReport().context.templateMerges,1);
  assert.deepEqual(request.messages,delivered);
  editDuringRead=true;
  await assert.rejects(f.host.payloadReady(request),{code:'REFERENCE_BOOK_STALE'});
  assert.equal(loads.length,4);
  assert.deepEqual(request.messages,delivered);
  assert.equal(f.host.contextSnapshots().length,1);
  assert.doesNotMatch(JSON.stringify(f.host.dispatchReport()),/PRIVATE_REFERENCE_BOOK|渡口有灯/);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

test('EJS requires a captured template source before a request can be accepted',async()=>{
 const f=await fixture({realNative:true,manualReview:true});
 try{
  f.context.extensionSettings.EjsTemplate={enabled:true,generate_enabled:true};
  const request=await preparedNativeRequest(f,{capture:false}),original=clone(request);
  await assert.rejects(f.host.payloadReady(request),{code:'TEMPLATE_SOURCE_MISSING'});
  assert.deepEqual(request,original);assert.equal(f.host.contextPreview(),null);
  f.host.captureTemplatePayload(request);
  await f.host.payloadReady(request);
  assert.equal(f.host.accepted(),true);
  assert.doesNotMatch(JSON.stringify(request.messages),/⟦TISYA_TEMPLATE/);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

for(const enabled of [false,true]){
 test('changing the EJS generation switch after preparation rejects the request, initial '+enabled,async()=>{
  const f=await fixture({realNative:true,manualReview:true});
  try{
   f.context.extensionSettings.EjsTemplate={enabled:true,generate_enabled:enabled};
   const request=await preparedNativeRequest(f,{capture:enabled}),original=clone(request);
   f.context.extensionSettings.EjsTemplate.generate_enabled=!enabled;
   await assert.rejects(f.host.payloadReady(request),{code:'PREPARATION_STALE'});
   assert.deepEqual(request,original);
   assert.equal(f.host.accepted(),false);assert.equal(f.host.contextPreview(),null);
  }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
 });
}

for(const realNative of [false,true]){
 test('same-payload callbacks join in flight and recheck without a second snapshot, native '+realNative,async()=>{
  const f=await fixture({realNative,manualReview:true,preassembly:true});
  try{
   const request=await preparedNativeRequest(f,{realNative});
   const [first,second]=await Promise.all([f.host.payloadReady(request),f.host.payloadReady(request)]);
   assert.equal(first,request);assert.equal(second,request);
   assert.equal(f.host.dispatchReport().contextJoined,1);
   assert.equal(f.host.dispatchReport().contextChecks,1);
   assert.equal(f.host.contextSnapshots().length,1);
   const sent=clone(request.messages);
   assert.doesNotMatch(JSON.stringify(sent),/⟦TISYA_TEMPLATE/);
   assert.equal(await f.host.payloadReady(request),request);
   assert.deepEqual(request.messages,sent);
   assert.equal(f.host.dispatchReport().contextJoined,1);
   assert.equal(f.host.dispatchReport().contextChecks,2);
   assert.equal(f.host.historyPerformanceReport().deliveryReuses,1);
   assert.equal(f.host.contextSnapshots().length,1);
   assert.deepEqual(f.host.contextPreview().messages,sent);
  }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
 });
}

test('a host edit during the final asynchronous check survives rejection without staged text or template markers',async()=>{
 const f=await fixture({realNative:true,manualReview:true,preassembly:true});
 const stat=f.storage.stat;
 try{
  const request=await preparedNativeRequest(f);
  assert.match(JSON.stringify(request.messages),/⟦TISYA_TEMPLATE/);
  const id=f.context.chatMetadata.tisya_engine.chat_uid;
  const replacement=[{role:'user',content:'HOST_UPDATED_MESSAGE'}];
  f.storage.stat=async key=>{
   const head=await stat(key);
   if(key===id)request.messages.splice(0,request.messages.length,...clone(replacement));
   return head;
  };
  await assert.rejects(f.host.payloadReady(request),{code:'PREPARATION_STALE'});
  assert.deepEqual(request.messages,replacement);
  assert.equal(f.host.accepted(),false);
  assert.equal(f.host.contextSnapshots().length,0);
  assert.equal(f.host.contextPreview(),null);
 }finally{f.storage.stat=stat;await f.host.event('GENERATION_STOPPED');f.dispose();}
});

for(const change of ['content','order','identity','persona']){
 test('a changed prompt input invalidates an already assembled native request: '+change,async()=>{
  let wish='PRIVATE_INITIAL_PERSONA';
  const f=await fixture({realNative:true,manualReview:true,persona:()=>wish});
  f.source.identity=['first','first',0,null];
  try{
   const request=await preparedNativeRequest(f),original=clone(request);
   if(change==='content')f.source.prompts.find(row=>row.identifier==='tisya_layer_authority').content+=' PRIVATE_NEW_INPUT';
   if(change==='order')[f.source.order[0],f.source.order[1]]=[f.source.order[1],f.source.order[0]];
   if(change==='identity')f.source.identity[0]='PRIVATE_NEW_PRESET';
   if(change==='persona')wish='PRIVATE_NEW_PERSONA';
   await assert.rejects(f.host.payloadReady(request),{code:'PREPARATION_STALE'});
   assert.deepEqual(request,original);
   assert.equal(f.host.accepted(),false);
   assert.equal(f.host.contextPreview(),null);
   assert.doesNotMatch(JSON.stringify(f.host.dispatchReport()),/PRIVATE_/);
  }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
 });
}

test('history validity retains precedence when both the native count and prompt change',async()=>{
 let limit=1;
 const f=await fixture({realNative:true,manualReview:true,getHistoryLimit:()=>limit});
 try{
  const request=await preparedNativeRequest(f);
  limit=0;
  f.source.prompts.find(row=>row.identifier==='tisya_layer_authority').content+=' PRIVATE_NEW_RULE';
  await assert.rejects(f.host.payloadReady(request),{code:'HISTORY_STALE'});
  assert.equal(f.host.accepted(),false);assert.equal(f.host.contextPreview(),null);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

test('the prompt source is pinned before concurrent preparation, not when it finishes',async()=>{
 let f,changed=false;
 const getContractorMessages=async options=>{
  if(options?.prepare&&!changed){
   await Promise.resolve();
   f.source.prompts.find(row=>row.identifier==='tisya_layer_authority').content+=' PRIVATE_NEW_RULE';
   changed=true;
  }
  return [];
 };
 f=await fixture({manualReview:true,getContractorMessages});
 try{
  await assert.rejects(f.host.before('normal'),{code:'PREPARATION_STALE'});
  assert.equal(changed,true);assert.equal(f.host.contextPreview(),null);
  assert.equal(f.host.accepted(),false);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

test('a warm request rechecks persona after the final asynchronous head read, then retries with the latest wish',async()=>{
 let wish='PRIVATE_FIRST_WISH';
 const f=await fixture({realNative:true,manualReview:true,preassembly:true,persona:()=>wish});
 try{
  await f.host.event('CHAT_CHANGED');
  for(let n=0;n<180&&!f.host.historyPerformanceReport().preassemblyReady;n++)await new Promise(resolve=>setTimeout(resolve,20));
  const request=await preparedNativeRequest(f);
  assert.equal(f.host.historyPerformanceReport().preassemblyHits,1);
  const id=f.context.chatMetadata.tisya_engine.chat_uid,stat=f.storage.stat;
  f.storage.stat=async key=>{
   const head=await stat(key);
   if(key===id)wish='PRIVATE_SECOND_WISH';
   return head;
  };
  await assert.rejects(f.host.payloadReady(request),{code:'PREPARATION_STALE'});
  assert.equal(wish,'PRIVATE_SECOND_WISH');
  assert.equal(f.host.accepted(),false);assert.equal(f.host.contextPreview(),null);
  f.storage.stat=stat;
  await f.host.event('GENERATION_STOPPED');
  const next=await preparedNativeRequest(f);
  // Freshly allocated but equivalent source objects are commonplace in the host.
  Object.assign(f.source,clone(f.source));
  await f.host.payloadReady(next);
  const text=JSON.stringify(next.messages);
  assert.match(text,/PRIVATE_SECOND_WISH/);assert.doesNotMatch(text,/PRIVATE_FIRST_WISH/);
  assert.deepEqual(f.host.contextPreview().messages,next.messages);
 }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
});

for(const lowMemory of [false,true]){
 test('visible history replaces only overlapping archive material across 0 → 1 → 0, low memory '+lowMemory,async()=>{
  const scope={world_ref:'port',session_ref:'session',branch_ref:'main',audience:'author'};
  const engine=new Runtime(initializeState({tables:catalog.tables.filter(t=>t.id==='T_DYN_EVENTS')},scope));
  const raw='<reply><title>渡口记录</title><body>1 渡口登记了来客的姓名。\n\n2 账目归零，灯尚未点亮。</body><cells></cells></reply>';
  const source_key='main/entry-fixture@1';
  engine.data.runtime.sources[source_key]={reply_raw:raw};
  engine.newRecord('T_DYN_EVENTS',{title:'历史事件',spine_digest:'CANARY_EVENT_ARCHIVE',fact_adoption_status:'来源明示',short_code:'event-id'},'event-id');
  engine.rows('T_DYN_EVENTS')['event-id'].metadata.spine_digest={source_pointer:{source_key,paragraph_reference:'P1'}};
  let limit=0;
  const f=await fixture({state:engine.data,getHistoryLimit:()=>limit,preassembly:true,lowMemory});
  f.context.chat[0].mes=raw;
  f.context.chat.unshift({is_user:false,mes:'更早的一条消息。'});
  const ignore=Symbol.for('ignore');
  try{
   const seen=[];
   // Hidden floors change the selected evidence even at the same count and length.
   for(const [count,hidden] of [[0,false],[1,false],[0,false],[1,true],[1,false]]){
    limit=count;
    f.context.chat[1].extra[ignore]=hidden;
    await f.host.before('normal');await f.host.entriesLoaded({characterLore:[]});f.host.activated([]);await f.host.afterCombine({dryRun:false});
    const chat=f.context.chat.map((m,index)=>({...clone(m),index})).filter(({index})=>!f.context.chat[index].extra?.[ignore]);
    await f.host.historyInput(chat,'normal');
    const payload=f.payload(chat);
    await f.host.payloadReady(payload);
    const text=payload.messages.map(row=>row.content).join('\n');
    seen.push([text.includes(raw),text.includes('CANARY_EVENT_ARCHIVE')]);
    await f.host.event('GENERATION_STOPPED');
   }
   assert.deepEqual(seen,[[false,true],[true,false],[false,true],[false,true],[true,false]]);
   if(!lowMemory){
    assert.ok(f.host.projectionCacheReport().hits>0);
    assert.ok(f.host.historyPerformanceReport().materialReprojects>0);
   }
  }finally{await f.host.event('GENERATION_STOPPED');f.dispose();}
 });
}

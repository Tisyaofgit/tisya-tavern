import {companionRecord} from '../engine/companion-policy.mjs';
import {envelope} from '../engine/reply.mjs';
import {createPhoneWorkspace} from '../engine/phone-workspace.mjs';
import {mountPhoneDesk} from '../phone-desk.js';
import {phonePersona} from '../engine/phone-prompt.mjs';
import {createJourneyMailSource} from '../journey-mail-source.js';
import {createJourneyMailService} from '../engine/journey-mail-store.mjs';
import {createJourneyMailTurn,acceptedJourneyMail} from '../journey-mail-turn.js';
import {readJourneyEnvelope} from '../engine/journey-mail-receipt.mjs';
import {mountJourneyMailbox} from '../journey-mail/view.mjs';
import {readingLibrary} from '../reader-library.js';
import {dialogueBlocks} from '../prose-dialogue.js';
import {createNativeChatArchiveBooks} from '../engine/chat-archive-book.mjs';
import {mountTurnReview} from '../engine/turn-review-ui.mjs';
import {createGenerationVisuals} from '../generation-visuals.js';
import {createMessagePreparation} from '../message-preparation.js';
import {createMessageEventScheduler} from '../message-event-scheduler.js';
import {createMessageCacheScheduler} from '../message-cache-scheduler.js';
import {inspectNativeRender} from '../native-render-diagnostic.js';
import {collectNativeRuntimeDiagnostic,nativeRuntimeDiagnosticSummary} from '../native-runtime-diagnostic.js';
import {collectNativeRegexDiagnostic} from '../native-regex-diagnostic.js';
import {collectArchiveLinkDiagnostic,archiveLinkDiagnosticSummary} from '../archive-link-diagnostic.js';
import {createDefaultActivation} from '../default-activation.js';
import {describeChatMetadataFailure} from '../chat-persistence-error.js';
import {installBuiltInPreset} from '../builtin-preset.js';
import {createPhoneService,phoneSnapshot} from '../phone-core.mjs';
import {streamingMessageSource} from '../streaming-message.js';
import {createPhoneDatabaseStorage,readPhoneDatabaseProfile,decodePhoneDatabase,PHONE_DATABASE_SCHEMAS} from '../engine/phone-database.mjs';
import {createNativeBuiltinBooks} from '../engine/builtin-book-host.mjs';
import {createMatrixCreator} from '../engine/creation.mjs';
import {createExtensionPresentationService} from '../extension-host.mjs';
import {mountExtensionPreferences} from '../extension-preferences-ui.mjs';
import {EXTENSION_PREFERENCE_TABLE} from '../extension-preferences.mjs';
import {createPhonePresentationMedia} from '../phone-life/presentation-media.mjs';
import {finishMatrixGeneration} from '../engine/lifecycle.mjs';
import {indexedStorage} from '../engine/controller.mjs';
import {createPhoneTurnHost} from '../phone-turn-host.js';
import {chatKey} from '../engine/controller.mjs';
import {baseline as matrixBaseline} from '../engine/config.mjs';
import {createMatrixHost} from '../engine/host.mjs';
import {mountControlTapFeedback} from '../control-tap-feedback.js';
import {createWorldlineConfigService,readWorldlineConfig,DEFAULT_EXTRA_PLACEMENT} from '../engine/worldline-config.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlinePanelRuntime} from '../engine/worldline-panel-runtime.mjs';
import {createPanelRendererRegistry} from '../engine/worldline-registries.mjs';
import {createWorldlineMatrixReader,resolveWorldlineRole} from '../engine/worldline-matrix.mjs';
import {ensureWorldlineSchemas} from '../engine/worldline-schema.mjs';
import {registerBuiltinWorldlinePanelRenderers} from '../engine/worldline-renderers.mjs';
import {mountWorldlineBindingEditor} from '../engine/worldline-binding-editor.mjs';
import {stageWorldlineWorldbooks} from '../engine/worldline-worldbook.mjs';
import {createWorldlineStoryRuntime,syncWorldlineEffects} from '../engine/worldline-story.mjs';
import {stageWorldlineGit} from '../engine/worldline-git.mjs';
import {listWorldlineOpenings} from '../engine/worldline-openings.mjs';
import {planChatArchiveCleanup,deleteChatArchiveBooks} from '../engine/archive-lifecycle.mjs';
import {copyArchiveRecordToGlobal} from '../engine/archive-record-projector.mjs';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {projectJourneyStatus} from '../engine/journey-status.mjs';
import {applyWorldTheme,worldThemeVariant} from '../engine/global-theme.mjs';
import {createInitializationService} from '../engine/initialization-service.mjs';
import {createNativeSourceLayers} from '../engine/native-source-layers.mjs';
import {paragraphQuoteReport} from '../engine/paragraph-quotes.mjs';
import {thoughtEvidenceNote} from '../engine/thought-evidence.mjs';
import {historyNoticeText} from '../engine/history-notice.mjs';
import {anchorDisplayDiagnostic} from '../engine/anchor-display.mjs';
import {readingMessage,readingProjection,savedThoughtEvidence} from '../engine/reply-recovery.mjs';
import {loadNativeHost} from './fixtures/native-layers/load-host-fragments.mjs';
import {mountGenerationIdleGuard} from '../generation-idle-guard.js';
import {mountMatrixConfiguration,matrixConfigurationService} from '../engine/ui.mjs';
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs';
import {createWorkshopPackageService} from '../engine/workshop-service.mjs';
import {createNativePluginHost} from '../engine/native-plugin.mjs';
import {createWorldSeedService,mountWorldSeed} from '../world-seed.js';
import {createNativePersonaSlotHost} from '../persona-slots.js';
import {mountAssistantApp} from '../assistant-app.js';
import {mountTableApp} from '../tables/app.js';
import {createPresetUpdateController,mountPresetUpdateControl,showPresetUpdateError} from '../builtin-preset-controls.js';
import {isOnePassPreset} from '../onepass/preset.mjs';
import {outputEnabled} from '../preset.js';
import {nativePanelContentProcessor} from '../native-panel-source.js';
import {installNativePanelFormatting} from '../native-panel-formatting.js';
import {resetNativePanelSources} from '../native-panels.js';
import {selectChatReady,notifySelectedChatContent,chatSelectionDiagnostic,chatSelectionSummary} from '../chat-selection.js';
import * as uiOperation from '../ui-operation.js';
import * as generationOperation from '../generation-operation.js';
import {initializePresetConnection} from '../preset-connection.js';
import {createGlobalFonts} from '../global-fonts.js';
import {mountThemeWorkbench} from '../theme-workbench.js';
import {messageCardCover} from '../message-cover.js';
import {createChatMediaAtlas,createMediaAssetStore} from '../media-atlas.js';
import {configureRenderingMedia} from '../rendering-resources.js';
import {createIdentityService} from '../user-identity-service.js';
import {mountIdentityPage} from './legacy-fixtures/user-identity-page.js';
import {createStoryIdentity,storyAvatar} from '../engine/identity.mjs';
import {mountMatrixIdentity,mountMatrixCreation,mountStoryResources} from '../engine/identity-ui.mjs';
import {excludeTemplateBookEntries,scanStoryReferenceBooks,readStoryReferenceBooks} from '../engine/template-book.mjs';
import {createPersonaGateway} from '../tables/persona.js';
import {createWorldbookConditionGate} from '../worldbook-conditions.js';
import {usesPromptTemplate} from '../engine/template-dream-sources.mjs';
import * as panelSurfaces from '../panel-surface.js';
import {mountSettingsHome} from '../settings-home.js';
import * as settingsNavigation from '../settings-navigation.js';
import * as inspectionReport from '../inspection-report.js';
import * as userRevision from '../user-revision.js';
import * as homeDirectory from '../home-directory.js';
import {mountHome} from '../home.js';
import * as chatLoading from '../chat-loading.js';
import * as messageCache from '../message-cache.js';
import {mountMessageAppearance as realMessageAppearance} from '../message-ui.js';
import * as paragraphActions from '../paragraph-actions.js';
import * as fullscreen from '../fullscreen.js';
import * as communication from '../communication.js';
import * as revision from '../revision.js';
import * as revisionUI from '../revision-ui.js';
import {createTextTransport} from '../config/text-transport.js';
import {createBookGateway,readMatrixDefinition} from '../tables/books.js';
import {defaultRegistry} from '../tables/schema.js';
import {interfaceSnapshot,validateInterfaceSettings} from '../tables/interface-config.js';
import {createNativeConfiguration,createRegexGate} from '../tables/native-config.js';
import {createTableService} from '../tables/service.js';
import {createConditionService} from '../tables/condition-service.js';
import {createNativeVectors} from '../tables/vectors.js';
import {mountInputShortcuts} from '../input-shortcuts.js';
import {createEditToolbarPlacement} from '../edit-toolbar.js';
import {createNativeDisplayPipeline} from '../native-display.js';
import * as replyFormats from '../reply-formats.js';import * as configCore from '../config/core.js';import * as configHost from '../config/host.js';import * as configPanel from './legacy-fixtures/config-panel.js';import * as configContracts from '../config/contracts.js';import * as nativeBeauty from '../native-beauty.js';
import * as liveSettings from '../narrative-bridge.js';import * as appearanceSettings from '../appearance-settings.js';import {mountSettingsApp} from '../settings-app.js';
import * as displaySettings from '../display-settings.js';
import {HEART_DIRECTIONS,HEART_ROWS} from '../preset-hearts.js';import * as actions from '../actions.js';import {registerPresetProtocol} from '../preset.js';import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {Window} from 'happy-dom';import {IDBFactory} from 'fake-indexeddb';import * as model from '../model.js';import * as layout from '../layout.js';import * as icons from '../icons.js';import * as navigation from '../navigation.js';import * as reader from '../reader.js';import * as notebook from '../notebook.js';import {fixture as replyFixture} from './fixtures/journey-r4.cjs';
const matrixCatalog=JSON.parse(await readFile(new URL('../engine/catalog.json',import.meta.url),'utf8'));
const phoneSeed=JSON.parse(await readFile(new URL('../phone-seed.json',import.meta.url),'utf8'));
const fixtureWindows=new Set();
test.afterEach(async()=>{
 for(const window of fixtureWindows){
  window.dispatchEvent(new window.Event('pagehide'));
  window.assistantPanel?.dispose();
  window.archivePanel?.dispose();
  await window.happyDOM.close();
 }
 fixtureWindows.clear();
});
async function setup({generateWait,optionsWait,idleWait=async()=>{},welcome=false,bookHelper,nativeIdentity,persistSettings,realMessages=false,mediaStorage=false,nativePresets=false,chatLoaded=true,emitInitialChat=true,settle=true,configureContext=null,presetInstaller=async()=>({name:'Tisya',status:'current',active:true})}={}){const w=new Window({url:'http://localhost',pretendToBeVisual:true});fixtureWindows.add(w);w.document.body.innerHTML='<div id="top-settings-holder">'+Array.from({length:9},(_,i)=>`<div id="${['ai-config-button','sys-settings-button','advanced-formatting-button','WI-SP-button','user-settings-button','backgrounds-button','extensions-settings-button','persona-management-button','rightNavHolder'][i]}" class="drawer"><div class="drawer-toggle"><i class="drawer-icon" title="${i}"></i></div><div class="drawer-content closedDrawer"></div></div>`).join('')+'</div><div id="sheld"><div id="chat"><div class="mes" mesid="0"><div class="mes_block"><div class="mes_text">正文</div><div class="mes_buttons"><button class="mes_edit">edit</button><button class="mes_create_branch">branch</button><div class="extraMesButtonsHint"></div></div></div></div></div></div><div id="nonQRFormItems"><div id="leftSendForm"></div><textarea id="send_textarea"></textarea><div id="rightSendForm"></div></div><button id="option_regenerate"></button><button id="options_button"></button>';
if(mediaStorage||nativePresets||welcome)Object.defineProperty(w,'indexedDB',{value:new IDBFactory(),configurable:true,writable:true});if(realMessages)w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.structuredClone=structuredClone;const nativeBooks=new Map(),matrixStorage=indexedStorage(new IDBFactory()),worldInfoNative={world_names:[],async flushWorldInfoSaves(){},async updateWorldInfoList(){this.world_names=[...nativeBooks.keys()];},async saveWorldInfo(name,data){nativeBooks.set(name,structuredClone(data));await this.updateWorldInfoList();return true;}};w.fetch=async(url,options)=>String(url).endsWith('/engine/catalog.json')?{ok:true,json:async()=>structuredClone(matrixCatalog)}:String(url)==='/api/worldinfo/get'?{ok:true,json:async()=>structuredClone(nativeBooks.get(JSON.parse(options.body).name))}:String(url).endsWith('/phone-seed.json')?{ok:true,json:async()=>structuredClone(phoneSeed)}:{ok:true,json:async()=>[{file_name:JSON.parse(options.body).avatar_url+'.jsonl',mes:'已保存正文'}]};const macros=new Map(),expand=s=>String(s).replace(/\{\{([^{}]+)\}\}/g,(raw,name)=>macros.has(name)?macros.get(name)():raw);const errors=[],handlers={},formatCalls=[],listeners=new Map();const on=(e,f)=>{if(!listeners.has(e))listeners.set(e,[]);listeners.get(e).push(f);handlers[e]=(...args)=>Promise.all([...(listeners.get(e)??[])].map(fn=>fn(...args)));};const ctx={registerMacro:(name,handler)=>macros.set(name,handler),unregisterMacro:name=>macros.delete(name),saveChat:async()=>true,chatId:'a',characterId:0,chatMetadata:{},chatCompletionSettings:{prompts:[]},chat:[{mes:'正文',is_user:false}],characters:[{avatar:'a.png',name:'同名',chat:'a',tags:['悬疑']},{avatar:'b.png',name:'同名',chat:'b',tags:['日常']}],extensionSettings:{},getRequestHeaders:()=>({}),getChatCompletionModel:()=> 'test-model',substituteParams:expand,getCurrentChatId:()=>ctx.chatId,getWorldInfoNames:()=>[...nativeBooks.keys()],loadWorldInfo:async name=>structuredClone(nativeBooks.get(name)),getPresetManager:()=>({getAllPresets:()=>[],getSelectedPresetName:()=>'',getCompletionPresetByName:()=>({})}),eventTypes:{WORLDINFO_ENTRIES_LOADED:'entries-loaded',WORLDINFO_SCAN_DONE:'scan-done',OAI_PRESET_CHANGED_AFTER:'preset-after',GENERATION_AFTER_COMMANDS:'before',CHAT_COMPLETION_SETTINGS_READY:'payload',APP_READY:'ready',CHAT_CHANGED:'chat',GENERATION_STARTED:'generation-start',GENERATION_ENDED:'generation-end',GENERATION_STOPPED:'generation-stop',MESSAGE_RECEIVED:'received',MESSAGE_UPDATED:'updated',MESSAGE_EDITED:'edited',MESSAGE_DELETED:'deleted',MESSAGE_SWIPED:'swiped'},eventSource:{on,removeListener:(e,f)=>{const list=listeners.get(e);if(list)listeners.set(e,list.filter(fn=>fn!==f));}},saveSettingsDebounced:()=>{},mainApi:'openai'};let generating=false,generated=[];w.fixture={dialogueBlocks,createGenerationVisuals,createMessageEventScheduler,createMessageCacheScheduler,createChatMediaAtlas,createMediaAssetStore,configureRenderingMedia,createNativeChatArchiveBooks:options=>createNativeChatArchiveBooks({...options,fetchImpl:(...args)=>w.fetch(...args)}),mountTurnReview,createMessagePreparation,inspectNativeRender,collectNativeRuntimeDiagnostic,nativeRuntimeDiagnosticSummary,collectNativeRegexDiagnostic,collectArchiveLinkDiagnostic,archiveLinkDiagnosticSummary,createDefaultActivation,describeChatMetadataFailure,streamingMessageSource,phoneSnapshot,createPhoneDatabaseStorage,readPhoneDatabaseProfile,decodePhoneDatabase,createNativeBuiltinBooks:options=>createNativeBuiltinBooks({...options,fetchImpl:(...args)=>w.fetch(...args)}),worldInfoNative,createMatrixCreator,mountMatrixCreation:(...args)=>{const panel=mountMatrixCreation(...args);w.creationPanel=panel;return panel;},createBookGateway:()=>createBookGateway(bookHelper?()=>bookHelper:undefined,()=>ctx),createExtensionPresentationService,mountExtensionPreferences:(...args)=>{const panel=mountExtensionPreferences(...args);w.preferencePanel=panel;return panel;},createPhonePresentationMedia,finishMatrixGeneration,createStoryIdentity:options=>createStoryIdentity({...options,...(bookHelper?{getHelper:()=>bookHelper}:{})}),storyAvatar,mountMatrixIdentity:(...args)=>{const panel=mountMatrixIdentity(...args);w.identityPanel=panel;return panel;},mountStoryResources,excludeTemplateBookEntries,scanStoryReferenceBooks,readStoryReferenceBooks,createPhoneService,createPhoneTurnHost,chatKey,createMatrixHost:options=>createMatrixHost({...options,storage:matrixStorage}),mountGenerationIdleGuard,matrixConfigurationService,createWorkshopAssembler,createWorkshopPackageService,createNativePluginHost,mountMatrixConfiguration:(...args)=>{const panel=mountMatrixConfiguration(...args);w.configurationPanel=panel;return panel;},createWorldSeedService,mountWorldSeed,createNativePersonaSlotHost,mountAssistantApp:(...args)=>{const panel=mountAssistantApp(...args);w.assistantPanel=panel;return panel;},mountTableApp:(...args)=>{const panel=mountTableApp(...args);w.archivePanel=panel;return panel;},personaNative:{},hostNative:{},isOnePassPreset,outputEnabled,nativePanelContentProcessor,installNativePanelFormatting,resetNativePanelSources,chatSelectionDiagnostic,chatSelectionSummary,selectChatReady:options=>selectChatReady({...options,schedule:fn=>setTimeout(fn,16),cancel:clearTimeout}),notifySelectedChatContent,...uiOperation,...generationOperation,waitForGenerationIdle:idleWait,initializePresetConnection,createPresetUpdateController:options=>createPresetUpdateController({...options,install:nativePresets?installBuiltInPreset:presetInstaller}),mountPresetUpdateControl,showPresetUpdateError,createGlobalFonts,mountThemeWorkbench,messageCardCover,createIdentityService,mountIdentityPage,convertCharacterToPersona:async()=>true,saveMetadata:async()=>true,createPersonaGateway,createWorldbookConditionGate,usesPromptTemplate,projectToolTurns:undefined,user_avatar:'',initUserAvatar:()=>{},setPersonaDescription:()=>{},setUserName:()=>{},...panelSurfaces,mountSettingsHome,createCharacterGroupHost:()=>({open(target){w.characterGroupTarget=target;},identity:{connect(){}},bindings:{list:()=>[]},isBusy:()=>false,hasDraft:()=>false,dispose(){}}),installWorldbookOrder:()=>({clear(){},assertReady(){},available:true}),createWorldbookConsole:({openNative})=>({open(){w.worldbookOpened=(w.worldbookOpened??0)+1;},isBusy:()=>false,hasDraft:()=>false,dispose(){},openNative}),select_group_chats:(id)=>{w.groupEditorId=id;},...homeDirectory,deleteCharacter:async()=>false,deleteCharacterChatByName:async()=>{},closeCurrentChat:async()=>true,timestampToMoment:()=>({isValid:()=>false}),mountHome:(d,c,o)=>mountHome(d,c,{...o,mountArt:()=>({ready:Promise.resolve(),setPlaying(){},dispose(){}})}),getCharaFilename:()=>String(ctx.characters[ctx.characterId]?.avatar??'').replace(/\.png$/i,''),getThumbnailUrl:(type,file)=>`/thumbnail?type=${type}&file=${encodeURIComponent(file)}`,...chatLoading,power_user:{chat_truncation:100},isBoundedChatSurfaceView:()=>false,...messageCache,...paragraphActions,...fullscreen,...communication,...revision,...userRevision,...settingsNavigation,...inspectionReport,...revisionUI,swipe:async(_,direction,{forceMesId:id,forceSwipeId:index})=>{ctx.chat[id].swipe_id=index;ctx.chat[id].mes=ctx.chat[id].swipes[index];},deleteSwipe:async(index,id)=>{const m=ctx.chat[id];m.swipes.splice(index,1);m.swipe_id=Math.min(m.swipe_id,m.swipes.length-1);m.mes=m.swipes[m.swipe_id];return m.swipe_id;},messageEdit:async id=>{const n=w.document.querySelector(`#chat .mes[mesid="${id}"] .mes_text`);n.innerHTML='<textarea class="edit_textarea"></textarea>';n.firstChild.value=ctx.chat[id].mes;},hydrateChatMessageSwipes:async()=>{},isMessageSwipeable:()=>true,getOverswipeBehavior:()=>'regenerate',branchChat:async()=>{},createTextTransport,createEditToolbarPlacement,interfaceSnapshot,validateInterfaceSettings,createNativeConfiguration,createRegexGate,isScopedScriptsAllowed:()=>true,allowScopedScripts:()=>{},isPresetScriptsAllowed:()=>true,allowPresetScripts:()=>{},createConditionService,createTableService:options=>(w.tableService=createTableService({...options,...(bookHelper?{books:createBookGateway(()=>bookHelper,()=>ctx)}:{})})),createNativeVectors,setExtensionPrompt:()=>{},mountInputShortcuts,createNativeDisplayPipeline:options=>(w.displayPipeline=createNativeDisplayPipeline(options)),RegexProvider:{instance:{get:()=>null}},substituteParams:expand,substituteParamsExtended:expand,...replyFormats,appendFileContent:async(m,s)=>s,yaml:{parse:JSON.parse},...configCore,...configHost,...configPanel,...configContracts,...nativeBeauty,loadAgentSystemSettings:async()=>({agentModeEnabled:false}),getRegexScripts:()=>[],getRegexedString:s=>s,proxies:[],createGenerationParameters:async(settings,model,type,messages)=>({generate_data:{messages,model,type}}),...displaySettings,...liveSettings,...appearanceSettings,mountSettingsApp,enqueueChatSave:task=>task(),persistedChatMetadata:()=>({...ctx.chatMetadata}),saveCharacterChatMetadata:async()=>{},saveGroupChatMetadata:async()=>{},emotionCatalog:()=>({ready:Promise.resolve(),names:()=>[]}),mountEmotionAtlas:()=>({dispose(){}}),saveSettings:async()=>persistSettings?persistSettings(ctx):true,HEART_DIRECTIONS,HEART_ROWS,...actions,sendTextareaMessage:async()=>{generated.push(['tisya-native-send',w.document.querySelector('#send_textarea').value]);w.document.querySelector('#send_textarea').value='';},registerPresetProtocol,promptManager:{getPromptOrderForCharacter:()=>ctx.chatCompletionSettings.prompt_order?.find(row=>row.character_id===100001)?.order??ctx.chatCompletionSettings.prompt_order?.[0]?.order??[]},mountMessageAppearance:realMessages?realMessageAppearance:()=>({sync(){},shouldRender:()=>true,revealHistory(){},dispose(){},restore(){},refresh(){}}),mountChatEffects:()=>({dispose(){},refresh(){}}),mountPet:(_,options)=>{w.phoneOptions=options;return {dispose(){},refresh(){},isVisible:()=>true,setVisible(){}}},getContext:()=>ctx,isGenerating:()=>generating,Generate:async(...args)=>{generated.push([...args,w.document.querySelector('#send_textarea').value]);await generateWait?.(...args);},getAgentGenerationOptions:async()=>await optionsWait?.()??({}),hasActiveAgentRun:()=>false,loadReadingFont:async()=>{},messageFormatting:(...args)=>{formatCalls.push(args);return args[0].replaceAll('&','&amp;').replaceAll('<','&lt;');},...model,...layout,...icons,...navigation,...reader,...notebook};w.toastr={error:t=>errors.push(t)};
// Give each shell its own fixed-host classes so adapter prototype hooks cannot leak across tests.
Object.assign(ctx.eventTypes,{WORLD_INFO_ACTIVATED:'tisya-world-info-activated',GENERATE_AFTER_COMBINE_PROMPTS:'after-combine'});ctx.extensionPrompts={};
Object.assign(w.fixture,{companionRecord,envelope,mountPhoneDesk,phonePersona,createPhoneWorkspace,createNativeSourceLayers,...loadNativeHost({substitute:expand}),hostNative:{reloadCurrentChat:async()=>{}}});
 Object.assign(w.fixture,{paragraphQuoteReport,anchorDisplayDiagnostic,thoughtEvidenceNote,historyNoticeText,readingMessage,readingProjection,savedThoughtEvidence,readingLibrary,createJourneyMailSource,createJourneyMailService,createJourneyMailTurn,acceptedJourneyMail,readJourneyEnvelope,mountJourneyMailbox,mountControlTapFeedback,DEFAULT_EXTRA_PLACEMENT,createWorldlineConfigService,readWorldlineConfig,projectJourneyStatus,applyWorldTheme,worldThemeVariant,createInitializationService,createWorldlineWorkspace,createWorldlinePanelRuntime,createPanelRendererRegistry,createWorldlineMatrixReader,resolveWorldlineRole,ensureWorldlineSchemas,registerBuiltinWorldlinePanelRenderers,mountWorldlineBindingEditor,stageWorldlineWorldbooks,createWorldlineStoryRuntime,syncWorldlineEffects,stageWorldlineGit,listWorldlineOpenings,planChatArchiveCleanup,deleteChatArchiveBooks,copyArchiveRecordToGlobal,mountWorldDrawer,createMatrixAtlas,
  createMediaCache:()=>({ready:Promise.resolve(),cached:()=>'',load:async()=>null,readBytes:async()=>null,download:async()=>({}),clear:async()=>({removed:0}),report:async()=>({files:0,bytes:0,pending:0}),dispose(){}}),
  createAudioController:()=>({settings:()=>({bgmVolume:.5,ambVolume:.3,sfxVolume:.4}),state:()=>({playing:false,status:'idle'}),report:()=>({}),position:()=>({current:0,duration:0}),subscribe:()=>()=>{},play:async()=>{},pause:()=>{},resume:async()=>{},stop:()=>{},unlock:async()=>{},sfx:async()=>{},setVolume:()=>{},setEnabled:()=>{},setLoopMode:()=>{},seek:()=>{},dispose(){}}),
  createEffectRuntime:()=>({play:()=>({status:'started'}),cancel:()=>{},report:()=>({active:0}),dispose(){}})
 });
if(nativeIdentity){w.indexedDB=new IDBFactory();const {active,...state}=structuredClone(nativeIdentity);Object.assign(ctx,state);ctx.powerUserSettings={chat_truncation:100,...ctx.powerUserSettings};Object.assign(w.fixture,{user_avatar:active??'',power_user:ctx.powerUserSettings,initUserAvatar:id=>{w.fixture.user_avatar=id;},setUserName:name=>{ctx.name1=name;},setPersonaDescription:()=>{ctx.powerUserSettings.persona_description=ctx.powerUserSettings.persona_descriptions?.[w.fixture.user_avatar]?.description??'';}});}
if(welcome){ctx.chatId=undefined;ctx.characterId=undefined;if(welcome!=='existing')ctx.characters=[];ctx.chat=[{mes:'欢迎',is_system:true}];}
let presetHost=null;
if(nativePresets){
 const select=w.document.createElement('select');select.id='tisya-test-native-presets';w.document.body.append(select);
 const other={name:'Other',prompts:[{identifier:'other',content:'User-owned Other prompt'}],prompt_order:[],extensions:{other:true}},disk=new Map([['Other',structuredClone(other)]]),list={presets:[structuredClone(other)],preset_names:{Other:0}};
 const option=w.document.createElement('option');option.value='0';option.textContent='Other';select.append(option);select.value='0';
 Object.assign(ctx.chatCompletionSettings,{preset_settings_openai:'Other',custom_model:'preserved-model',temp_openai:0.73,bind_preset_to_connection:true});
 ctx.eventTypes.OAI_PRESET_CHANGED_BEFORE='preset-before';let saves=0,selections=0;
 const emitNative=async(name,value)=>{for(const callback of [...(listeners.get(name)??[])])await callback(value);};
 const manager={select:{0:select,length:1},getAllPresets:()=>Object.keys(list.preset_names),getSelectedPresetName:()=>select.options[select.selectedIndex]?.text??'',getCompletionPresetByName:name=>list.presets[list.preset_names[name]],getPresetList:()=>list,findPreset:name=>String(list.preset_names[name]),
  async savePreset(name,value,{skipUpdate}={}){assert.equal(skipUpdate,true);saves++;disk.set(name,structuredClone(value));},
  selectPreset(index){selections++;select.value=String(index);void(async()=>{const name=manager.getSelectedPresetName(),preset=structuredClone(manager.getCompletionPresetByName(name)),mapping={prompts:['','prompts',false,false],prompt_order:['','prompt_order',false,false],temperature:['','temp_openai',false,false],custom_model:['','custom_model',false,true],extensions:['','extensions',false,false]};await emitNative('preset-before',{preset,presetName:name,settings:ctx.chatCompletionSettings,settingsToUpdate:mapping});for(const [source,[,target,,connection]]of Object.entries(mapping)){if(connection&&!ctx.chatCompletionSettings.bind_preset_to_connection)continue;if(preset[source]!==undefined)ctx.chatCompletionSettings[target]=preset[source];}ctx.chatCompletionSettings.preset_settings_openai=name;await emitNative('preset-after');})();}
 };
 ctx.getPresetManager=()=>manager;presetHost={manager,disk,list,saves:()=>saves,selections:()=>selections};
}
w.fixture.createHost=options=>{const host=configHost.createHost(options);w.configurationHost=host;return host;};
// Real native chat loading supplies integrity before CHAT_CHANGED. Tests may
// explicitly leave the loading placeholder intact with chatLoaded:false.
if(chatLoaded&&ctx.chatId&&!ctx.chatMetadata.integrity)ctx.chatMetadata.integrity='synthetic-loaded-'+ctx.chatId;
await configureContext?.(ctx,{window:w,nativeBooks,matrixStorage,emit:async(e,...args)=>{for(const fn of [...(listeners.get(e)??[])])await fn(...args);}});
let code=await readFile(new URL('../index.js',import.meta.url),'utf8');code=code.replaceAll('import.meta.url',JSON.stringify('http://localhost/scripts/extensions/third-party/tisya-tavern/index.js')).replace(/^import \{([^}]+)\} from '[^']+';/gm,(_,names)=>{const ids=names.split(',').map(name=>name.trim());if(nativeIdentity&&ids.includes('user_avatar'))return `let user_avatar=window.fixture.user_avatar;const initUserAvatar=id=>{window.fixture.initUserAvatar(id);user_avatar=window.fixture.user_avatar;};const {${ids.filter(name=>!['user_avatar','initUserAvatar'].includes(name)).join(',')}}=window.fixture;`;return `const {${names.replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)\b/g,'$1:$2')}}=window.fixture;`;}).replace(/^import \* as ([A-Za-z_$][\w$]*) from '[^']+';/gm,(_,name)=>`const ${name}=window.fixture.${name};`).replace('export function registerChatSurface','function registerChatSurface').replace('void Promise.allSettled([activation,builtinBooks.update({cached:true})])','window.__testStartupTasks=[activation,builtinBooks.update({cached:true})];void Promise.allSettled(window.__testStartupTasks)').replace('void afterPaint().then(async()=>{','window.__testLastChatTask=afterPaint().then(async()=>{');w.eval(code);await handlers.ready();if(emitInitialChat&&chatLoaded&&ctx.chatId)await handlers.chat();if(settle){await waitForShell(()=>w.__testStartupTasks,'background startup task handles');await Promise.allSettled(w.__testStartupTasks);if(w.__testLastChatTask)await w.__testLastChatTask;await w.happyDOM.whenAsyncComplete();if(ctx.chatId&&ctx.chatMetadata.integrity)await waitForShell(()=>ctx.chatMetadata.tisya_engine?.enabled===true||errors.some(error=>!error.includes('当前宿主不支持逐条显示缓存')),'initial post-paint chat activation');}return {w,ctx,errors,generated,handlers,presetHost,nativeBooks,matrixStorage,expand,macros,emit:async(e,...args)=>{for(const fn of [...(listeners.get(e)??[])])await fn(...args);},formatCalls,setGenerating:v=>generating=v};}
function selectFixtureChat(f,id,chatFile){
 const c=f.ctx,changed=c.characterId!==id||c.chatId!==chatFile;c.characterId=id;c.chatId=chatFile;c.characters[id].chat=chatFile;
 if(changed){c.chatMetadata={integrity:'synthetic-loaded-'+chatFile};c.chat=structuredClone(c.chat);for(const message of c.chat)delete message.extra?.tisya_engine;}
}
async function waitForShell(predicate,label){const deadline=Date.now()+5000;while(!predicate()){if(Date.now()>=deadline)assert.fail('Timed out: '+label);await new Promise(resolve=>setTimeout(resolve,5));}}
async function waitForFormatQuiet(f){const deadline=Date.now()+5000;let previous=-1,quiet=0;while(Date.now()<deadline){const count=f.formatCalls.length;quiet=count===previous?quiet+40:0;previous=count;if(quiet>=160)return;await new Promise(resolve=>setTimeout(resolve,40));}assert.fail('Timed out: initial formatting did not become quiet');}
// happy-dom has no tisya-host-side per-message cache. Its asynchronous capability
// notice must not hide any other product error in zero-error assertions.
const unexpectedErrors=errors=>errors.filter(error=>!error.includes('当前宿主不支持逐条显示缓存'));
async function nativeMatrixPayload(f,messages=[]){
 const source=f.ctx.chatCompletionSettings,order=source.prompt_order?.find(row=>row.character_id===100001)?.order??source.prompt_order?.[0]?.order??[];
 await f.emit('entries-loaded',{characterLore:[],globalLore:[],chatLore:[],personaLore:[]});
 await f.emit('tisya-world-info-activated',[]);await f.emit('after-combine',{dryRun:false});
 const native=f.w.fixture,manager=new native.PromptManager();manager.serviceSettings={...source,prompt_order:order};
 const collection=new native.MessageCollection('shell-fixture');
 for(const item of order){
  const row=source.prompts.find(prompt=>prompt.identifier===item.identifier);if(!row||!item.enabled||row.enabled===false)continue;
  if(row.marker){if(row.identifier==='chatHistory')for(const [index,message]of messages.entries())collection.collection.push(await native.Message.createAsync(message.role,message.content,'chatHistory-'+index,manager.tokenHandler));continue;}
  const prompt=manager.preparePrompt(row);if(prompt.content?.trim())collection.collection.push(await native.Message.createAsync(row.role,prompt.content,row.identifier,manager.tokenHandler));
 }
 const completion=new native.ChatCompletion();completion.setTokenBudget(1000000,0);completion.add(collection);
 return {messages:completion.getChat(),model:'test-model'};
}
async function click(f,a){let target=a==='menu'?f.w.document.querySelector('#tisya-menu-trigger'):f.w.document.querySelector(`[data-tisya-action="${a}"]`);if(!target&&['contacts','home'].includes(a)){await click(f,'menu');if(a==='contacts')await click(f,'home');target=f.w.document.querySelector(`[data-tisya-action="${a}"]`);}target.click();await f.w.happyDOM.whenAsyncComplete();await f.w.configurationPanel?.ready;}
test('APP_READY selects Tisya through the native preset lifecycle and attaches an enabled empty engine',async()=>{
 const f=await setup({nativePresets:true});try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.equal(f.presetHost.saves(),1);assert.equal(f.presetHost.selections(),1);
  assert.deepEqual(f.presetHost.disk.get('Other'),{name:'Other',prompts:[{identifier:'other',content:'User-owned Other prompt'}],prompt_order:[],extensions:{other:true}});
  assert.equal(f.ctx.chatCompletionSettings.custom_model,'preserved-model');assert.equal(f.ctx.chatCompletionSettings.temp_openai,.73);assert.equal(f.ctx.chatCompletionSettings.bind_preset_to_connection,false);
  const metadata=f.ctx.chatMetadata.tisya_engine,bundle=await f.matrixStorage.get(metadata.chat_uid);
  assert.equal(metadata.enabled,true);assert.equal(metadata.owner_chat_key,chatKey(f.ctx));assert.equal(metadata.binding_pending,undefined);
  assert.equal(Object.keys(bundle.state.tables.T_CHAR_DOSSIER??{}).length,0);assert(Object.keys(bundle.state.schema).length>100);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('slow activation and builtin-book updates cannot block native takeover or generation guard registration',async()=>{
 let releaseActivation,releaseBooks,activationStarted=false,booksStarted=false;const activationGate=new Promise(resolve=>releaseActivation=resolve),booksGate=new Promise(resolve=>releaseBooks=resolve);
 const f=await setup({settle:false,presetInstaller:async()=>{activationStarted=true;await activationGate;return {name:'Tisya',status:'current',active:true};},configureContext:async(_c,{window})=>{
  const create=window.fixture.createNativeBuiltinBooks;window.fixture.createNativeBuiltinBooks=options=>{const books=create(options),update=books.update;return {...books,async update(...args){booksStarted=true;await booksGate;return update(...args);}};};
 }});
 try{
  assert(f.w.document.querySelector('#tisya-shell'),'shell did not mount before startup tasks settled');assert(f.w.document.body.classList.contains('tisya-active'));assert(f.w.Tisya,'generation guards and public service were not registered');
  await waitForShell(()=>activationStarted&&booksStarted,'background startup tasks');assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
  releaseActivation();releaseBooks();await Promise.allSettled(f.w.__testStartupTasks);await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'released post-paint activation');assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{releaseActivation();releaseBooks();await f.w.happyDOM.abort();}
});

test('loaded startup restores once if APP_READY follows native autoload; CHAT_CHANGED reuses that binding',async()=>{
 let activations=0;
 const f=await setup({settle:false,emitInitialChat:false,presetInstaller:async()=>{activations++;return {name:'Tisya',status:'current',active:true};}});
 try{
  await waitForShell(()=>f.w.__testStartupTasks,'deferred startup tasks');await f.w.happyDOM.whenAsyncComplete();
  await Promise.all(f.w.__testStartupTasks);
  assert.equal(activations,1);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);
  const owner=f.ctx.chatMetadata.tisya_engine.chat_uid;assert(owner);assert(f.w.document.querySelector('#tisya-shell'));
  await f.emit('chat');await f.w.__testLastChatTask;
  assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,owner);
  assert.equal(activations,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('first and second generations join initial activation before compiling the saved person',async()=>{
 let releaseActivation,activationStarted=false,firstSettled=false;const activationGate=new Promise(resolve=>releaseActivation=resolve);
 const f=await setup({nativePresets:true,settle:false,emitInitialChat:false,configureContext:async(_c,{window})=>{
  const create=window.fixture.createPresetUpdateController;window.fixture.createPresetUpdateController=options=>{const controller=create(options),update=controller.update;let first=true;return {...controller,update(opts){if(!first)return update(opts);first=false;activationStarted=true;return activationGate.then(()=>update(opts));}};};
 }});
 let first;
 try{
  const settings=f.w.Tisya.configuration.read();settings.story.play={choices:{N02:'N02-C'}};await f.w.Tisya.configuration.save(settings);
  first=f.emit('before','normal',{},false).finally(()=>{firstSettled=true;});await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(activationStarted,true,'the first request must join pending activation instead of passing through the old preset');assert.equal(firstSettled,false);
  releaseActivation();await first;
  for(let round=1;round<=2;round++){
   const payload=await nativeMatrixPayload(f);await f.emit('payload',payload);const text=payload.messages.filter(row=>row.role==='system').map(row=>row.content).join('\n');
   assert.match(text,/PERSON:=第二人称互动叙事/,`round ${round}`);assert.doesNotMatch(text,/POV\.PERSON|第三人称全知旁白/,`round ${round}`);await f.emit('generation-end');
   if(round===1)await f.emit('before','normal',{},false);
  }
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{releaseActivation();await first?.catch(()=>{});await f.w.happyDOM.abort();}
});

test('actual startup waits for native chat metadata before writing, then binds on CHAT_CHANGED',async()=>{
 let writes=0;
 const f=await setup({mediaStorage:true,chatLoaded:false,configureContext:async(c,{window})=>{window.fixture.saveCharacterChatMetadata=async()=>{writes++;if(!c.chatMetadata.integrity)throw Object.assign(Error('integrity'),{code:'integrity'});};}});
 try{
  assert.equal(writes,0);assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
  f.ctx.chatMetadata={integrity:'actual-load-completed'};f.ctx.chat=[{is_user:false,mes:'已载入的完整聊天'}];
  await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  await f.w.__testLastChatTask;
  assert.equal(writes,2);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);
  assert.equal(f.ctx.chatMetadata.tisya_engine.archive_book,undefined);
  await f.w.Tisya.matrix.syncArchive();
  assert.equal(writes,3);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);assert(f.nativeBooks.has(f.ctx.chatMetadata.tisya_engine.archive_book.name));
  assert.equal(f.ctx.chatMetadata.integrity,'actual-load-completed');assert.equal(f.ctx.chat[0].mes,'已载入的完整聊天');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('initial CHAT_CHANGED during slow builtin-book startup is observed before APP_READY finishes',async()=>{
 let emitted=false;
 const f=await setup({chatLoaded:false,configureContext:async(c,{window,emit})=>{
  const create=window.fixture.createNativeBuiltinBooks;
  window.fixture.createNativeBuiltinBooks=options=>{const books=create(options),update=books.update;return {...books,async update(...args){
   if(!emitted){emitted=true;c.chatMetadata={integrity:'loaded-during-books'};c.chat=[{is_user:false,mes:'载入在内置书更新期间完成'}];await emit('chat');}
   return update(...args);
  }};};
 }});
 try{assert.equal(emitted,true);assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,true);assert.equal(f.ctx.chatMetadata.integrity,'loaded-during-books');assert.deepEqual(unexpectedErrors(f.errors),[]);}
 finally{await f.w.happyDOM.abort();}
});

test('native metadata integrity refusal stays blocked with actionable feedback and no successful engine state',async()=>{
 const native=Object.assign(Error('integrity'),{code:'integrity'});let writes=0;
 const f=await setup({configureContext:async(c,{window})=>{window.fixture.saveCharacterChatMetadata=async()=>{writes++;throw native;};}});
 try{
  assert.equal(writes,1);assert(f.errors.some(message=>/聊天保存冲突.*integrity/.test(message)));assert(!f.errors.includes('integrity'));
  assert.equal(f.ctx.chatMetadata.tisya_engine?.enabled,false);assert(f.ctx.chatMetadata.tisya_engine.binding_pending);
  assert.equal(await f.matrixStorage.get(f.ctx.chatMetadata.tisya_engine.chat_uid),undefined);
  assert.equal(f.ctx.chatMetadata.integrity,'synthetic-loaded-a');assert.equal(f.ctx.chat[0].mes,'正文');
 }finally{await f.w.happyDOM.abort();}
});

test('CHAT_CHANGED attaches each real chat once and reopening enables the original saved state without replacement',async()=>{
 const f=await setup({nativePresets:true});try{
  const a={chat:f.ctx.chat,metadata:f.ctx.chatMetadata},first=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:first.contextKey,expectedRevision:first.revision,operationId:'retain-default-binding',changes:[{tableId:'T_CHAR_DOSSIER',recordId:'retained-person',values:{name:'保留人物',manifest:'原来的设定'}}]});
  const id=a.metadata.tisya_engine.chat_uid,original=structuredClone((await f.matrixStorage.get(id)).state.tables);
  await f.emit('chat');assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);
  f.ctx.chatId='second';f.ctx.characterId=1;f.ctx.characters[1].chat='second';f.ctx.chatMetadata={integrity:'synthetic-loaded-second'};f.ctx.chat=[{is_user:true,mes:'另一个故事'}];
  await f.emit('chat');assert.equal(f.ctx.chatMetadata.tisya_engine,undefined,'native CHAT_CHANGED must return before engine activation');await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'second post-paint chat activation');const second=f.ctx.chatMetadata.tisya_engine;
  assert.equal(second.enabled,true,JSON.stringify(f.errors));assert.notEqual(second.chat_uid,id);assert.equal(second.owner_chat_key,chatKey(f.ctx));
  assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.T_CHAR_DOSSIER?.['retained-person'],undefined);
  a.metadata.tisya_engine.enabled=false;f.ctx.chatId='a';f.ctx.characterId=0;f.ctx.chatMetadata=a.metadata;f.ctx.chat=a.chat;
  await f.emit('chat');await waitForShell(()=>f.ctx.chatMetadata.tisya_engine?.enabled===true,'reopened post-paint chat activation');assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);
  assert.deepEqual((await f.matrixStorage.get(id)).state.tables,original);assert.equal(f.presetHost.selections(),1);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('APP_READY reports an existing missing engine state and preserves its owner instead of resetting the chat',async()=>{
 const original={chat_uid:'missing-saved-engine',owner_chat_key:JSON.stringify(['character','0','a']),origin_chat_keys:[],enabled:true};
 const f=await setup({nativePresets:true,configureContext:ctx=>{ctx.chatMetadata.tisya_engine=structuredClone(original);}});try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.deepEqual(f.ctx.chatMetadata.tisya_engine,original);
  assert.equal(await f.matrixStorage.get(original.chat_uid),undefined);assert(f.errors.some(message=>/保存的状态无法读取/.test(message)));
  assert(f.w.document.querySelector('#tisya-shell'));assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  await assert.rejects(f.emit('before','normal',{},false),/保存的状态无法读取/);
  assert.deepEqual(f.ctx.chatMetadata.tisya_engine,original);assert.equal(f.generated.length,0);
 }finally{await f.w.happyDOM.abort();}
});

test('W71 actual welcome sidebar opens idea-only creation without a card and retains the draft across navigation',async()=>{
 const f=await setup({welcome:true}),d=f.w.document,baselineErrors=[...f.errors];await click(f,'menu');await click(f,'new-world');assert(d.querySelector('[aria-label="我的世界点子"]'));d.querySelector('[aria-label="我的世界点子"]').value='天空群岛与失落的朋友';
 await click(f,'menu');await click(f,'assistant');assert.equal(d.querySelector('[aria-label="我的世界点子"]').value,'天空群岛与失落的朋友');assert.equal(f.ctx.chatId,undefined);assert.equal(f.ctx.characters.length,0);assert.deepEqual(f.errors,baselineErrors);await f.w.happyDOM.abort();
});
test('mounted preset recovery is available on both settings and native preset page and clears startup failure',async()=>{
 let fail=true,calls=0;
 const f=await setup({presetInstaller:async(_c,_d,options)=>{calls++;if(fail)throw Object.assign(Error('preset load mismatch'),{tisyaPresetUpdate:true});assert.equal(options.force,true);return {name:'Tisya',status:'updated',active:true};}});
 const chat=structuredClone(f.ctx.chat);assert.match(f.w.Tisya.builtinPreset().error,/preset load mismatch/);
 assert.equal(f.w.document.querySelectorAll('#ai-config-button .tisya-preset-update button').length,2);
 await click(f,'menu');await click(f,'preset-update');assert.match(f.w.document.querySelector('#tisya-preset-update-page').textContent,/preset load mismatch/);
 fail=false;f.w.document.querySelector('#tisya-preset-update-page button').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls,2);assert.equal(f.w.Tisya.builtinPreset().error,null);assert.equal(f.w.Tisya.builtinPreset().receipt.status,'updated');assert.deepEqual(f.ctx.chat,chat);assert.match(f.w.document.querySelector('#ai-config-button .tisya-preset-update').textContent,/已就绪/);await f.w.happyDOM.close();
});
test('new configuration replaces legacy panels and preserves unsaved tag edits',async()=>{
 const f=await setup(),d=f.w.document;try{await click(f,'menu');await click(f,'settings-app');await waitForShell(()=>f.w.configurationPanel||f.errors.length,'configuration mount');assert(f.w.configurationPanel,f.errors.join('\n'));await f.w.configurationPanel.ready;const root=d.querySelector('#tisya-settings-app');assert(root.textContent.includes('游玩偏好'),root.textContent);assert.equal(d.querySelector('.tisya-config'),null);await pressRouteButton(f,root,'回复格式');const input=[...root.querySelectorAll('label')].find(n=>n.textContent==='正文').querySelector('input');input.value='replyboby';input.dispatchEvent(new f.w.Event('input'));await click(f,'home');assert(input.isConnected);assert.equal(d.querySelectorAll('[role=dialog][aria-label="保存未完成的修改"]').length,1);[...d.querySelectorAll('.tisya-unsaved-prompt button')].find(b=>b.textContent==='保存并切换').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.isConnected,false);assert.equal(f.w.Tisya.configuration.read().tags.body,'replyboby');assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);}finally{await f.w.happyDOM.abort();}
});
test('archive link API opens the production atlas directly at the requested record',async()=>{
 const f=await setup();try{
  await f.w.Tisya.matrix.ensureDatabase();const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'tisya-archive-route-fixture',changes:[
   {tableId:'T_CHAR_DOSSIER',recordId:'tisya-archive-person',values:{name:'阿青',public_identity:'河口旅人'}},
   {tableId:'T_SYS_ENTITIES',recordId:'tisya-archive-person',values:{kind:'character',origin_record_ref:'tisya-archive-origin'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'tisya-archive-origin',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'tisya-archive-person',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'tisya-archive-person',reference_kind:'record',resolution_status:'resolved'}}
  ]});
  assert.equal(await f.w.Tisya.archive.open({tableId:'T_SYS_ENTITIES',recordId:'tisya-archive-person'}),true,f.errors.join('\n'));
  const mounted=f.w.document.querySelector('.tisya-world-drawer .tisya-world-panel'),detail=mounted?.querySelector('.tisya-world-dossier-detail');
  assert.equal(mounted?.hidden,false,'unified world drawer must stay open after its ready barrier');assert(detail,'unified world drawer must render the requested detail: '+(mounted?.textContent??'missing world drawer').slice(0,800));assert.match(detail.textContent,/阿青/);
 }finally{f.w.archivePanel?.dispose();await f.w.happyDOM.abort();}
});

test('phone and sidebar open the same read-only notes and public memory pages',async()=>{
 const f=await setup(),d=f.w.document;f.ctx.chat[0].mes=replyFixture();const source=f.ctx.chat[0].mes;
 assert.equal(f.w.phoneOptions.onOpenApp('手记'),true);await f.w.happyDOM.whenAsyncComplete();assert.match(d.querySelector('.tisya-page h2').textContent,/会话手记/);assert.equal(d.querySelectorAll('.tisya-notebook-card').length,1);
 d.querySelector('.tisya-notebook-card button').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-reader-tab="body"]').getAttribute('aria-pressed'),'true');assert.equal(d.querySelector('#tisya-overlay').open,true);
 await click(f,'close');await click(f,'memory');assert.match(d.querySelector('.tisya-page h2').textContent,/公开记忆/);assert.equal(f.ctx.chat[0].mes,source);assert.equal(f.generated.length,0);
 assert.equal(f.w.phoneOptions.onOpenApp('图鉴'),true);assert.equal(f.w.phoneOptions.onOpenApp('不存在'),false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('native image and voice entries open existing settings without generating or rewriting controls',async()=>{
 const f=await setup(),d=f.w.document;
 for(const [name,selector]of [['生图','.sd_settings'],['语音','#tts_settings']]){
  const section=d.createElement('div');if(selector[0]==='.')section.className=selector.slice(1);else section.id=selector.slice(1);
  section.innerHTML='<div class="inline-drawer-toggle"><i class="inline-drawer-icon down"></i></div><input value="kept">';d.querySelector('#extensions-settings-button .drawer-content').append(section);let opened=0;section.querySelector('.inline-drawer-toggle').addEventListener('click',()=>opened++);
  assert.equal(f.w.phoneOptions.onOpenApp(name),true);await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,1);assert.equal(section.querySelector('input').value,'kept');assert.equal(d.querySelector(selector),section);
 }
 assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('unavailable native phone actions report failure, never substitute another configuration',async()=>{
 const f=await setup();f.w.phoneOptions.onOpenApp('生图');await f.w.happyDOM.whenAsyncComplete();assert.match(f.errors.at(-1),/扩展尚未就绪/);assert.equal(f.generated.length,0);f.w.happyDOM.abort();
});
test('phone settings opens the new configuration; theme and protocol keep native surfaces',async()=>{
 const f=await setup(),d=f.w.document;try{f.w.phoneOptions.onOpenApp('设置');await f.w.happyDOM.whenAsyncComplete();await click(f,'settings-app');await waitForShell(()=>f.w.configurationPanel||f.errors.length,'configuration mount');assert(f.w.configurationPanel,f.errors.join('\n'));await f.w.configurationPanel.ready;assert(d.querySelector('#tisya-settings-app').textContent.includes('游玩偏好'),d.querySelector('#tisya-settings-app').textContent);f.w.phoneOptions.onOpenApp('主题');await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('.tisya-theme-workbench'));let n=0;d.querySelector('#advanced-formatting-button .drawer-toggle').onclick=()=>n++;f.w.phoneOptions.onOpenApp('协议');await f.w.happyDOM.whenAsyncComplete();assert.equal(n,1);assert.equal(f.generated.length,0);}finally{await f.w.happyDOM.abort();}
});
test('theme workshop saves live effects without the removed configuration categories',async()=>{
 const f=await setup(),d=f.w.document;try{f.w.phoneOptions.onOpenApp('主题');await f.w.happyDOM.whenAsyncComplete();const root=d.querySelector('.tisya-theme-workbench').shadowRoot;root.querySelector('[data-page=effects]').click();await f.w.happyDOM.whenAsyncComplete();for(const [label,on]of [['落雪',true],['水纹',false]]){const i=root.querySelector('[aria-label="'+label+'"]');i.checked=on;i.onchange();}assert.equal(f.ctx.extensionSettings.缇斯亚界面,undefined);[...root.querySelectorAll('button')].find(b=>b.textContent==='保存').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.extensionSettings.缇斯亚界面.显示区块.extensions.落雪,true);assert.equal(f.ctx.extensionSettings.缇斯亚界面.显示区块.extensions.水纹,false);assert.match(root.querySelector('.status').textContent,/已保存/);}finally{await f.w.happyDOM.abort();}
});
test('editing or swiping invalidates an open reader and notebook without touching messages',async()=>{
 const f=await setup(),d=f.w.document;f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();d.querySelector('.tisya-notebook-card button').click();
 f.ctx.chat[0].mes='已更新';f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('.tisya-reader'),null);assert.match(d.querySelector('#tisya-overlay').textContent,/已变化/);assert.equal(d.querySelectorAll('.tisya-notebook-card').length,0);assert.match(d.querySelector('#tisya-notebook').textContent,/已变化/);assert.equal(f.ctx.chat[0].mes,'已更新');
 await click(f,'close');d.querySelector('.tisya-notebook-pager').lastElementChild.click();await f.w.happyDOM.whenAsyncComplete();assert.match(d.querySelector('.tisya-notebook-card').textContent,/已更新/);
 f.ctx.chatId='b';f.handlers.chat();assert.equal(d.querySelector('#tisya-notebook'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('notebook lookup works during a pending generation and tears down on return to native UI',async()=>{
 const stream=deferred(),f=await setup({generateWait:()=>stream.promise}),d=f.w.document;await click(f,'next');assert.equal(f.generated.length,1);
 f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelectorAll('.tisya-notebook-card').length,1);d.querySelector('.tisya-notebook-actions').children[1].click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#tisya-notebook'),null);assert.equal(f.generated.length,1);
 stream.resolve();await new Promise(resolve=>setTimeout(resolve,0));f.w.phoneOptions.onOpenApp('手记');await f.w.happyDOM.whenAsyncComplete();const old=d.querySelector('.tisya-notebook-card button');await click(f,'menu');await click(f,'disable');old.click();assert.equal(d.querySelector('#tisya-overlay'),null);assert.equal(f.w.phoneOptions.onOpenApp('手记'),false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('contacts, labels, grouping and teardown keep native nodes',async()=>{const f=await setup();const native=f.w.document.querySelector('.mes_text');await click(f,'contacts');assert.equal(f.w.document.querySelectorAll('.tisya-contact').length,2);f.w.document.querySelector('.tisya-contact [data-tisya-action^="directory-menu:"]').click();await click(f,'directory-group');f.w.document.querySelector('#tisya-directory-group-name').value='世界卡';await click(f,'directory-group-save');assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.ctx.extensionSettings.缇斯亚界面.联系人分组['a.png'],'世界卡');await click(f,'menu');assert.match(f.w.document.querySelector('[data-tisya-action="drawer:backgrounds-button"]').textContent,/背景/);await click(f,'disable');assert.equal(f.w.document.querySelector('#tisya-shell'),null);assert.equal(f.w.document.querySelectorAll('.tisya-actions').length,0);assert.equal(f.w.document.querySelector('.mes_text'),native);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});
test('continue requests next normal response, never submits composer draft',async()=>{const f=await setup();f.w.document.querySelector('#send_textarea').value='未发送草稿';await click(f,'next');assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/草稿/);f.w.document.querySelector('#send_textarea').value='';await click(f,'next');assert.equal(f.generated.length,1);assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);f.w.happyDOM.abort();});
test('message menu refuses edited source and generation blocks editing',async()=>{const f=await setup();let edits=0;f.w.document.querySelector('.mes_edit').addEventListener('click',()=>edits++);await click(f,'more');f.ctx.chat[0].mes='变化';await click(f,'msg-edit');assert.equal(edits,0);assert.match(f.errors.at(-1),/变化/);f.ctx.chat[0].mes='正文';await click(f,'close');await click(f,'more');f.setGenerating(true);await click(f,'msg-edit');assert.equal(edits,0);assert.match(f.errors.at(-1),/生成/);f.w.happyDOM.abort();});

test('home lists every persisted chat and keeps same-name contacts separate',async()=>{const f=await setup();assert.equal(f.w.document.querySelectorAll('[data-home-chat]').length,2);assert.match(f.w.document.querySelector('[data-home-card="0"]').textContent,/a.png/);assert.match(f.w.document.querySelector('[data-home-card="1"]').textContent,/b.png/);f.w.fetch=async()=>{throw new Error('连接失败')};await click(f,'home');assert.equal(f.w.document.querySelectorAll('[role="alert"]').length,2);assert.equal(f.w.document.querySelectorAll('[data-home-chat]').length,0);f.w.happyDOM.abort();});

test('production home checks avatar identity and selects the exact persisted chat before closing',async()=>{
 const f=await setup(),d=f.w.document,calls=[];f.ctx.selectCharacterById=async(id,options)=>{calls.push({id,options});f.ctx.characterId=id;f.ctx.chatId=options.chatFile;};
 f.ctx.characters[0].avatar='replaced.png';d.querySelector('[data-home-card="0"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls.length,0);assert.match(f.errors.at(-1),/角色列表已变化/);
 d.querySelector('[data-home-card="1"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(calls.length,1);assert.equal(calls[0].id,1);assert.equal(calls[0].options.switchMenu,false);assert.equal(calls[0].options.chatFile,'b.png');assert.equal(d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);assert(!d.querySelector('.tisya-home'),'home remains open');await f.w.happyDOM.abort();
});
test('homepage USER opens the unified identity page and retains a real tisya-native-controls exit',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;let opened=0;d.querySelector('#persona-management-button .drawer-toggle').onclick=()=>opened++;
 await click(f,'drawer:persona-management-button');await settleIdentityRoute(f);assert.equal(opened,0);const identity=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(identity,'unified world drawer must contain the real identity workflow: '+(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config')?.outerHTML??d.querySelector('.tisya-world-drawer')?.textContent??'missing').slice(0,1200));await pressRouteButton(f,identity,'原生身份管理');assert.equal(d.querySelector('.tisya-world-panel').hidden,true,'the world panel must not cover persona management');assert.equal(opened,1,JSON.stringify({errors:f.errors,identity:f.w.identityPanel?.state?.(),status:d.querySelector('.tisya-identity-status')?.textContent}));await click(f,'home');
 d.querySelector('#WI-SP-button .drawer-toggle').onclick=()=>opened++;await click(f,'drawer:WI-SP-button');assert.equal(opened,1);assert.equal(f.w.worldbookOpened,1);await click(f,'home');
 d.querySelector('.tisya-home-role-open').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('.tisya-page h2').textContent,'同名');assert(d.querySelector('[data-tisya-action="select:0"]'));assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

test('worldbook entry stays accessible during streaming and chat editing stays locked',async()=>{const f=await setup();try{f.setGenerating(true);await click(f,'drawer:WI-SP-button');assert.equal(f.w.worldbookOpened,1);assert.deepEqual(unexpectedErrors(f.errors),[]);await click(f,'more');await click(f,'msg-edit');assert.match(f.errors.at(-1),/生成/);}finally{await f.w.happyDOM.abort();}});

test('streaming disables actions and generation end re-enables both on same mounted message',async()=>{
 const f=await setup(),regen=f.w.document.querySelector('[data-tisya-action="regen"]'),next=f.w.document.querySelector('[data-tisya-action="next"]');
 f.setGenerating(true);f.handlers['generation-start']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(regen.disabled,true);assert.equal(next.disabled,true);assert.match(next.title,/生成/);
 f.setGenerating(false);f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(regen.disabled,false);assert.equal(next.disabled,false);
 await click(f,'more');await click(f,'msg-revision');assert.equal(f.generated.length,0);assert.ok(f.w.document.querySelector('#tisya-revision-panel'));await click(f,'close');
 await click(f,'next');assert.equal(f.generated.length,1);assert.equal(f.generated[0][0],'normal');
 await click(f,'menu');await click(f,'disable');f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('.tisya-actions'),null);f.w.happyDOM.abort();
});

function addHistory(f){
 f.ctx.chat=[{mes:'第一条',is_user:false},{mes:'用户第二条',is_user:true},{mes:'最后条',is_user:false}];
 f.w.document.querySelector('.mes_text').textContent='第一条';
 const log=[];f.ctx.deleteMessage=async id=>{log.push('delete:'+id);f.ctx.chat.splice(id,1);};f.ctx.saveChat=async()=>{log.push('save');};
 return log;
}
test('old AI advanced reroll opens review without deleting history',async()=>{
 const f=await setup(),log=addHistory(f);await click(f,'more');await click(f,'msg-revision');
 assert.deepEqual(log,[]);assert.equal(f.ctx.chat.length,3);assert.equal(f.generated.length,0);assert.ok(f.w.document.querySelector('#tisya-revision-panel'));assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
test('old user continue returns to that turn and requests next reply',async()=>{
 const f=await setup(),log=addHistory(f);f.ctx.chat[0].is_user=true;await click(f,'next');
 assert.deepEqual(log,['delete:2','delete:1','save']);assert.equal(f.ctx.chat[0].mes,'第一条');assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);f.w.happyDOM.abort();
});
test('rollback save failure prevents generation and reports partial deletion',async()=>{
 const f=await setup();addHistory(f);f.ctx.saveChat=async()=>{throw Error('保存失败');};await click(f,'next');
 assert.equal(f.generated.length,0);assert.deepEqual(f.ctx.chat.map(m=>m.mes),['第一条','用户第二条','最后条']);assert.match(f.errors.at(-1),/放回内存.*恢复保存或重载失败.*保存失败/);f.w.happyDOM.abort();
});
test('failed generation restores and saves the exact previous history',async()=>{
 const f=await setup({generateWait:async()=>{throw Error('TEMPLATE_SOURCE_MISSING');}}),log=addHistory(f),original=f.ctx.chat.slice();
 await click(f,'next');
 assert.deepEqual(f.ctx.chat,original);assert.equal(f.ctx.chat[1],original[1]);
 assert.deepEqual(log,['delete:2','delete:1','save','save']);
 assert.match(f.errors.at(-1),/后续 2 条消息已恢复并保存.*TEMPLATE_SOURCE_MISSING/);
 f.w.happyDOM.abort();
});
test('generation with a partial new message does not overwrite it with old history',async()=>{
 const f=await setup({generateWait:async()=>{f.ctx.chat.push({mes:'生成片段'});throw Error('流中断');}});addHistory(f);
 await click(f,'next');
 assert.deepEqual(f.ctx.chat.map(m=>m.mes),['第一条','生成片段']);
 assert.match(f.errors.at(-1),/会话已变化，未自动覆盖现有消息/);
 f.w.happyDOM.abort();
});
test('draft and disconnected model prevent any history deletion',async()=>{
 for(const offline of [false,true]){const f=await setup(),log=addHistory(f);if(offline)f.ctx.onlineStatus='no_connection';else f.w.document.querySelector('#send_textarea').value='草稿';await click(f,'next');assert.deepEqual(log,[]);assert.equal(f.ctx.chat.length,3);assert.equal(f.generated.length,0);f.w.happyDOM.abort();}
});
test('custom continue text persists and reaches native normal generation as user input',async()=>{
 const f=await setup();await click(f,'menu');await click(f,'continue-settings');f.w.document.querySelector('#tisya-continue-text').value='请从这里继续。';await click(f,'save-continue');
 assert.equal(f.ctx.extensionSettings.缇斯亚界面.继续用户消息,'请从这里继续。');
 await click(f,'next');assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,false);assert.equal(f.generated[0][2],'请从这里继续。');f.w.happyDOM.abort();
});

test('typing a draft during rollback preserves it and stops generation',async()=>{
 const f=await setup();addHistory(f);const remove=f.ctx.deleteMessage;
 f.ctx.deleteMessage=async id=>{await remove(id);f.w.document.querySelector('#send_textarea').value='刚写的草稿';};
 f.ctx.extensionSettings.缇斯亚界面={联系人分组:{},继续用户消息:'继续'};
 await click(f,'next');assert.equal(f.generated.length,0);assert.equal(f.w.document.querySelector('#send_textarea').value,'刚写的草稿');assert.match(f.errors.at(-1),/新增了草稿/);f.w.happyDOM.abort();
});
test('unloaded sparse history is rejected without deletion',async()=>{
 const f=await setup(),log=addHistory(f);delete f.ctx.chat[1];await click(f,'next');assert.deepEqual(log,[]);assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/完整加载/);f.w.happyDOM.abort();
});

test('workflow navigation retains the original expansion control without duplicate shortcuts',async()=>{
 const f=await setup(),d=f.w.document,container=d.createElement('div');container.id='mcp_manager_container';container.innerHTML='<div class="inline-drawer-toggle"><i class="inline-drawer-icon down"></i></div><input value="preserved">';d.querySelector('#extensions-settings-button .drawer-content').append(container);
 let clicks=0;container.querySelector('.inline-drawer-toggle').addEventListener('click',()=>clicks++);
 await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action="section:mcp"]'),null);await click(f,'drawer:extensions-settings-button');container.querySelector('.inline-drawer-toggle').click();assert.equal(clicks,1);assert.equal(container.querySelector('input').value,'preserved');assert.equal(d.querySelector('#mcp_manager_container'),container);assert.equal(d.querySelector('#tisya-overlay').open,false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});

test('chat menu keeps the native anchor and removes the duplicated settings entry',async()=>{
 const f=await setup(),d=f.w.document,anchor=d.querySelector('#options_button');anchor.setAttribute('tabindex','0');let focused=false;
 anchor.addEventListener('click',()=>{focused=d.activeElement===anchor;});
 await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action="chat-all"]'),null);await click(f,'chat');anchor.focus();anchor.click();assert.equal(d.querySelector('#tisya-input-more'),null);assert.equal(focused,true);f.w.happyDOM.abort();
});

test('sidebar shortcut entry closes the page and opens seven position selectors',async()=>{
 const f=await setup();await click(f,'menu');await click(f,'input-tools');const d=f.w.document;
 assert.equal(d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);
 assert.equal(d.querySelector('#tisya-overlay').open,false);assert.equal(d.querySelectorAll('#tisya-shortcuts select').length,7);
 assert.equal(d.querySelector('#tisya-input-more'),null);assert.equal(d.body.classList.contains('tisya-tools-collapsed'),false);f.w.happyDOM.abort();
});

test('supported system fullscreen routes to native action while app header stays removed',async()=>{
 const f=await setup(),d=f.w.document,control=d.createElement('button');control.id='option_toggle_fullscreen';d.body.append(control);let count=0;control.addEventListener('click',()=>count++);
 await click(f,'menu');await click(f,'fullscreen');assert.equal(count,1);assert.equal(d.body.style.getPropertyValue('--topBarBlockSize'),'0px');assert.equal(d.querySelector('#tisya-top'),null);assert.equal(d.querySelector('#tisya-overlay').open,false);f.w.happyDOM.abort();
});

test('message and bottom menu icons retain accessible names and native source nodes',async()=>{
 const f=await setup(),d=f.w.document;
 for(const [selector,label]of [['[data-tisya-action="regen"]','重骰'],['[data-tisya-action="next"]','继续'],['[data-tisya-action="more"]','更多'],['#tisya-menu-trigger','设置与功能']]){const b=d.querySelector(selector);if(selector!=='#tisya-menu-trigger')assert.equal(b.querySelector('.tisya-orb-caption')?.textContent.length,2);assert.equal(b.getAttribute('aria-label'),label);assert.equal(b.querySelector('svg').getAttribute('aria-hidden'),'true');}
 assert.equal(d.querySelectorAll('#tisya-previous-message').length,1);assert.equal(d.querySelectorAll('#tisya-next-message').length,1);
 await click(f,'menu');await click(f,'disable');assert.equal(d.querySelector('#tisya-previous-message'),null);assert.ok(d.querySelector('#option_regenerate'));f.w.happyDOM.abort();
});
async function openActions(f){f.ctx.chat[0].mes=replyFixture();await click(f,'more');await click(f,'msg-read');f.w.document.querySelector('[data-reader-tab="actions"]').click();return f.w.document.querySelector('.tisya-reader-actions button');}
test('reading formats body without rerunning regex; selecting action fills composer and never generates or rewinds',async()=>{
 const f=await setup(),originalNode=f.w.document.querySelector('.mes_text'),button=await openActions(f),source=f.ctx.chat[0].mes;
 assert.ok(f.formatCalls.length);assert.equal(f.formatCalls[0][7].regexPrepared,true);assert.ok(f.formatCalls[0][5].FORBID_TAGS.includes('custom-style'));
 let inputEvents=0;f.w.document.querySelector('#send_textarea').addEventListener('input',()=>inputEvents++);
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('#send_textarea').value,'察看门锁');assert.equal(inputEvents,1);assert.equal(f.generated.length,0);assert.equal(f.ctx.chat[0].mes,source);assert.equal(f.w.document.querySelector('.mes_text'),originalNode);assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();
});
for(const mode of ['append','replace'])test('inline action mode '+mode+' changes draft without a confirmation modal',async()=>{
 const f=await setup(),button=await openActions(f),d=f.w.document,input=d.querySelector('#send_textarea');input.value='已有草稿';
 d.querySelector('.tisya-action-mode-toggle').click();d.querySelector('[data-mode="'+mode+'"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.value,'已有草稿');assert.equal(f.generated.length,0);
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(input.value,mode==='append'?'已有草稿\n察看门锁':'察看门锁');assert.equal(d.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
for(const change of ['message','chat'])test('action refuses changed '+change+' after opening inline mode menu',async()=>{
 const f=await setup(),button=await openActions(f),d=f.w.document;d.querySelector('#send_textarea').value='原草稿';d.querySelector('.tisya-action-mode-toggle').click();
 if(change==='message')f.ctx.chat[0].mes='发生变化';else f.ctx.getCurrentChatId=()=> 'another-chat';
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#send_textarea').value,'原草稿');assert.equal(f.generated.length,0);assert.match(d.querySelector('.tisya-action-feedback').textContent,/变化|会话/);await f.w.happyDOM.abort();
});
test('direct send is an explicit mode and native submission occurs only after an action click',async()=>{
 const f=await setup(),button=await openActions(f),d=f.w.document;d.querySelector('.tisya-action-mode-toggle').click();d.querySelector('[data-mode="send"]').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,0);assert.equal(d.querySelector('#send_textarea').value,'');
 button.click();await f.w.happyDOM.whenAsyncComplete();assert.deepEqual(f.generated,[['tisya-native-send','察看门锁']]);assert.equal(d.querySelector('#send_textarea').value,'');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('direct send preserves a nonempty draft with inline feedback',async()=>{
 const f=await setup(),button=await openActions(f),d=f.w.document;d.querySelector('#send_textarea').value='我的草稿';d.querySelector('.tisya-action-mode-toggle').click();d.querySelector('[data-mode="send"]').click();await f.w.happyDOM.whenAsyncComplete();button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('#send_textarea').value,'我的草稿');assert.equal(f.generated.length,0);assert.match(d.querySelector('.tisya-action-feedback').textContent,/已有草稿/);await f.w.happyDOM.abort();
});
test('chat change closes reader and stale actions cannot write into the next conversation',async()=>{
 const f=await setup(),button=await openActions(f);f.ctx.chatId='b';f.handlers.chat();button.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('#send_textarea').value,'');assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);f.w.happyDOM.abort();
});


test('holding a shadow UI button never opens the native long-press message menu',async()=>{
 const f=await setup(),d=f.w.document;await click(f,'menu');await click(f,'chat');const host=d.createElement('div'),shadow=host.attachShadow({mode:'open'}),button=d.createElement('button');button.textContent='挂坠';shadow.append(button);d.querySelector('.mes_text').append(host);button.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,clientX:20,clientY:20}));await new Promise(resolve=>setTimeout(resolve,700));assert.equal(d.querySelector('#tisya-overlay').open,false);d.dispatchEvent(new f.w.PointerEvent('pointerup',{bubbles:true}));await f.w.happyDOM.abort();
});

function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
test('stopping a hung native generation releases history after host idle and a late result cannot unlock a new run',async()=>{
 const first=deferred(),second=deferred(),idle=deferred();let calls=0;const f=await setup({generateWait:()=>++calls===1?first.promise:second.promise,idleWait:()=>idle.promise}),d=f.w.document;
 try{
  await click(f,'next');assert.equal(calls,1);f.setGenerating(true);await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-tisya-action="next"]').disabled,true);
  f.setGenerating(false);idle.resolve();await f.w.happyDOM.whenAsyncComplete();const next=d.querySelector('[data-tisya-action="next"]');assert.equal(next.disabled,false);assert.match(f.errors.at(-1),/生成已停止/);
  await click(f,'next');assert.equal(calls,2);first.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,true);next.disabled=false;await click(f,'next');assert.equal(calls,2);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,false);await click(f,'more');await click(f,'msg-edit');assert(d.querySelector('.edit_textarea'),'history editing works after confirmed stop');
 }finally{idle.resolve();first.resolve();second.resolve();await f.w.happyDOM.abort();}
});

test('stopping generation options cancels the pending action without a late send',async()=>{
 const options=deferred(),f=await setup({optionsWait:()=>options.promise});
 try{await click(f,'next');assert.equal(f.generated.length,0);await f.emit('generation-stop');await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.document.querySelector('[data-tisya-action="next"]').disabled,false);options.resolve({});await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,0);}finally{options.resolve({});await f.w.happyDOM.abort();}
});
test('stop during rollback persists the completed deletion before unlocking and reports the actual count',async()=>{
 const deletion=deferred(),f=await setup();let saves=0;f.ctx.chat.push({mes:'后文'});f.ctx.deleteMessage=async id=>{await deletion.promise;f.ctx.chat.splice(id,1);};f.ctx.saveChat=async()=>{saves++;};
 try{await click(f,'next');await f.emit('generation-stop');assert.equal(f.generated.length,0);deletion.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.chat.length,2);assert.equal(saves,2);assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/后续 1 条消息已恢复并保存/);assert.equal(f.w.document.querySelector('[data-tisya-action="next"]').disabled,false);}finally{deletion.resolve();await f.w.happyDOM.abort();}
});

test('a pending stream allows all dialog dismissals, reading, settings and native navigation without interrupting generation',async()=>{
 const stream=deferred(),f=await setup({generateWait:()=>stream.promise}),d=f.w.document;
 try {
  await click(f,'next');assert.equal(f.generated.length,1);assert.equal(d.querySelector('[data-tisya-action="next"]').disabled,true);
  for(const dismiss of ['close','backdrop','escape','cancel']){
   await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));await click(f,'continue-settings');const dialog=d.querySelector('#tisya-overlay');assert.equal(dialog.open,true);
   if(dismiss==='close')await click(f,'close');
   else if(dismiss==='backdrop')dialog.querySelector('.tisya-backdrop').click();
   else if(dismiss==='escape')d.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   else dialog.dispatchEvent(new f.w.Event('cancel',{cancelable:true}));
   await f.w.happyDOM.whenAsyncComplete();assert.equal(dialog.open,false,dismiss);
  }
  await click(f,'more');await click(f,'msg-read');assert.equal(d.querySelector('#tisya-overlay').getAttribute('aria-label'),'阅读与回合记录');await click(f,'close');
  await click(f,'menu');await click(f,'continue-settings');d.querySelector('#tisya-continue-text').value='以后继续用这条';await click(f,'save-continue');assert.equal(f.ctx.extensionSettings.缇斯亚界面.继续用户消息,'以后继续用这条');
  await click(f,'menu');await click(f,'motion-toggle');assert.equal(f.ctx.extensionSettings.缇斯亚界面.动态效果,false);
  let opened=0;d.querySelector('#backgrounds-button .drawer-toggle').addEventListener('click',()=>opened++);await click(f,'drawer:backgrounds-button');assert.equal(opened,1);assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.generated.length,1);
  const next=d.querySelector('[data-tisya-action="next"]');next.disabled=false;await click(f,'next');assert.equal(f.generated.length,1);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  stream.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(next.disabled,false);
 } finally {stream.resolve();await f.w.happyDOM.abort();}
});

test('UI completions cannot release the history lock while generation options are pending',async()=>{
 const options=deferred();let calls=0;const f=await setup({optionsWait:()=>{calls++;return options.promise;}});
 try {
  await click(f,'next');assert.equal(calls,1);assert.equal(f.generated.length,0);
  await click(f,'more');await click(f,'close');await click(f,'menu');await click(f,'input-tools');assert.deepEqual(unexpectedErrors(f.errors),[]);
  await click(f,'next');assert.equal(calls,1);assert.match(f.errors.at(-1),/当前操作尚未结束：继续（已等待 \d+ 秒）/);
  options.resolve({});await f.w.happyDOM.whenAsyncComplete();assert.equal(f.generated.length,1);
 } finally {options.resolve({});await f.w.happyDOM.abort();}
});

test('late clipboard completion leaves a newly opened menu intact',async()=>{
 const copy=deferred(),f=await setup(),d=f.w.document;let copied;
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;await copy.promise;}});
 try {
  await click(f,'more');await click(f,'msg-copy');assert.equal(copied,'正文');
  await click(f,'close');await click(f,'menu');copy.resolve();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-overlay').open,false);assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');assert.deepEqual(unexpectedErrors(f.errors),[]);
 } finally {copy.resolve();await f.w.happyDOM.abort();}
});

test('pending history save allows menu dismissal and does not close a later panel',async()=>{
 const save=deferred(),f=await setup(),d=f.w.document;addHistory(f);f.ctx.saveChat=()=>save.promise;
 try {
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);
  await click(f,'close');await click(f,'menu');save.resolve();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-overlay').open,false);assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');assert.deepEqual(f.errors.filter(e=>!e.includes('当前宿主不支持逐条显示缓存')),[]);
 } finally {save.resolve();await f.w.happyDOM.abort();}
});

test('a stuck archive projection cannot retain the deletion lock after host deletion and save finish',async()=>{
 const sync=deferred();let hold=false;const f=await setup({nativePresets:true,configureContext:async(c,{window})=>{
  const create=window.fixture.createMatrixHost;window.fixture.createMatrixHost=options=>{const host=create(options);return {...host,async sync(...args){if(hold)await sync.promise;return host.sync(...args);}};};
 }});addHistory(f);hold=true;
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{sync.resolve();await f.w.happyDOM.abort();}
});

test('archive synchronization failure is not misreported as an incomplete deletion and leaves history usable',async()=>{
 let failSync=false;const f=await setup({nativePresets:true,configureContext:async(c,{window})=>{
  const create=window.fixture.createMatrixHost;window.fixture.createMatrixHost=options=>{const host=create(options);return {...host,async sync(...args){if(failSync)throw Error('档案服务离线');return host.sync(...args);}};};
 }});addHistory(f);failSync=true;
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.match(f.errors.at(-1),/消息删除流程已结束，但档案同步未完成：档案服务离线/);assert.doesNotMatch(f.errors.at(-1),/删除未完整完成/);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));
 }finally{await f.w.happyDOM.abort();}
});

test('chat save failure reports the exact partial deletion and releases only after rejection',async()=>{
 const f=await setup();addHistory(f);f.ctx.saveChat=async()=>{throw Error('磁盘写入失败');};
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,2);assert.match(f.errors.at(-1),/已调用删除 1 条，但聊天保存失败：磁盘写入失败/);assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'more');await click(f,'msg-edit');assert(f.w.document.querySelector('.edit_textarea'));
 }finally{await f.w.happyDOM.abort();}
});

test('a pending host deletion keeps history protected and a late completion releases it',async()=>{
 const deletion=deferred(),f=await setup();addHistory(f);const remove=f.ctx.deleteMessage;f.ctx.deleteMessage=async id=>{await deletion.promise;return remove(id);};
 try{
  await click(f,'more');await click(f,'msg-delete');await click(f,'delete-confirm');assert.equal(f.ctx.chat.length,3);assert.equal(f.w.Tisya.operationState().label,'确认删除');
  await click(f,'next');assert.equal(f.ctx.chat.length,3);assert.match(f.errors.at(-1),/当前操作尚未结束：确认删除/);
  deletion.resolve();await f.w.happyDOM.whenAsyncComplete();assert.equal(f.ctx.chat.length,2);assert.equal(f.w.Tisya.operationState(),null);
 }finally{deletion.resolve();await f.w.happyDOM.abort();}
});

 test('message toolbar supports only more, custom order, full expansion, and persists independently',async()=>{const f=await setup(),d=f.w.document;await click(f,'more');await click(f,'message-tools');await click(f,'message-tools-collapse');await click(f,'message-tools-save');assert.deepEqual([...d.querySelectorAll('.tisya-actions button')].map(x=>x.dataset.tisyaAction),['more']);await click(f,'more');assert.ok(d.querySelector('[data-tisya-action="msg-regen"]'));await click(f,'message-tools');await click(f,'message-tools-expand');const selects=[...d.querySelectorAll('#tisya-message-slots select')];selects[0].value='more';selects[9].value='regen';await click(f,'message-tools-save');assert.equal(d.querySelectorAll('.tisya-actions button').length,10);assert.equal(d.querySelector('.tisya-actions button').dataset.tisyaAction,'more');assert.equal(f.ctx.extensionSettings.缇斯亚界面.消息快捷栏[0],'more');assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});

test('an explicitly disabled engine rejects generation without reopening it or starting old tables',async()=>{
 const f=await setup({nativePresets:true});try{
  const id=f.ctx.chatMetadata.tisya_engine.chat_uid;assert.equal(f.w.Tisya.matrix.active(),true);f.ctx.chatMetadata.tisya_engine.enabled=false;
  await assert.rejects(f.handlers.before('normal'),/已停用/);
  const payload={messages:[{role:'user',content:'继续'}]};await assert.rejects(f.handlers.payload(payload),/已停用/);assert.throws(()=>JSON.stringify(payload));
  assert.equal(f.ctx.chatMetadata.tisya_engine.chat_uid,id);assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,false);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
 }finally{await f.w.happyDOM.abort();}
});
test('native edit focus places confirmation controls below the editor and exit restores them',async()=>{
 const f=await setup(),d=f.w.document,node=d.querySelector('#chat .mes'),block=node.querySelector('.mes_block'),header=d.createElement('div');header.className='ch_name';header.innerHTML='<div class="nested"><div class="mes_edit_buttons"><button class="mes_edit_done">保存</button><button class="mes_edit_cancel">取消</button></div></div>';block.prepend(header);
 const toolbar=header.querySelector('.mes_edit_buttons'),origin=toolbar.parentElement,text=node.querySelector('.mes_text');let saves=0;toolbar.querySelector('.mes_edit_done').onclick=()=>saves++;
 text.innerHTML='<textarea class="edit_textarea">原生草稿</textarea>';text.querySelector('textarea').focus();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(block.lastElementChild,toolbar);toolbar.querySelector('.mes_edit_done').click();assert.equal(saves,1);assert.equal(text.querySelector('textarea').value,'原生草稿');
 text.textContent='已保存';f.handlers.edited();await f.w.happyDOM.whenAsyncComplete();assert.equal(toolbar.parentElement,origin);
 text.innerHTML='<textarea class="edit_textarea">另一次草稿</textarea>';text.querySelector('textarea').focus();await f.w.happyDOM.whenAsyncComplete();assert.equal(block.lastElementChild,toolbar);
 await click(f,'menu');await click(f,'disable');assert.equal(toolbar.parentElement,origin);assert.equal(text.querySelector('textarea').value,'另一次草稿');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});


test('welcome startup mounts the pet and functional sidebar without a world or persistence',async()=>{
 for(const welcome of [true,'existing']){const f=await setup({welcome}),d=f.w.document;
 try{
  assert.deepEqual(unexpectedErrors(f.errors),[]);
  assert.ok(f.w.phoneOptions,'pet was mounted after the display pipeline');
  assert.equal(f.w.displayPipeline.state().enabled,false);
  await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(d.querySelector('.tisya-sub-title').textContent,'设置');
  await click(f,'settings-app');assert.match(d.querySelector('.tisya-page').textContent,/先打开一段会话/);await click(f,'home');await click(f,'contacts');assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  assert.equal(f.w.Tisya.configuration.read().format,1);assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}}
});

test('welcome to chat to welcome keeps sidebar alive and reads only the selected world display settings',async()=>{
 const f=await setup({welcome:true}),d=f.w.document;
 try{
  assert.deepEqual(unexpectedErrors(f.errors),[]);const pet=f.w.phoneOptions,shell=d.querySelector('#tisya-shell');
  f.ctx.characters=[{avatar:'a.png',name:'甲',chat:'a'},{avatar:'b.png',name:'乙',chat:'b'}];
  f.ctx.chatId='a';f.ctx.characterId=0;await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,true);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined,'read-only defaults are not saved');
  const config=configCore.emptyConfig(),world=configCore.defaultWorld();world.theme.nativeRegex=false;
  f.ctx.chatId='b';f.ctx.characterId=1;config.worlds[configCore.worldKey(f.ctx)]=world;f.ctx.extensionSettings.缇斯亚配置=config;
  const before=JSON.stringify(config);await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,false);
  f.ctx.chatId='a';f.ctx.characterId=0;await f.emit('chat');assert.equal(f.w.displayPipeline.state().enabled,true);
  f.ctx.chatId=undefined;f.ctx.characterId=undefined;await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.w.displayPipeline.state().enabled,false);assert.deepEqual(f.w.displayPipeline.state().scripts,[]);
  await click(f,'menu');assert(d.querySelector('#tisya-settings-home'));assert.equal(d.querySelector('#tisya-overlay').open,false);
  assert.equal(f.w.phoneOptions,pet);assert.equal(d.querySelector('#tisya-shell'),shell);
  assert.equal(d.querySelectorAll('#tisya-menu-trigger').length,1);
  assert.equal(JSON.stringify(f.ctx.extensionSettings.缇斯亚配置),before);
  assert.equal(f.w.Tisya.configuration.read().format,1);assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  assert.deepEqual(unexpectedErrors(f.errors),[]);assert.equal(f.generated.length,0);
 }finally{await f.w.happyDOM.abort();}
});
for(const initializedPhone of [true,false])test('native composer persists requirements separately and clears the draft before awaiting the reply: '+(initializedPhone?'explicitly initialized phone':'uninitialized phone stays absent'),async()=>{
 const f=await setup({mediaStorage:true,nativePresets:true});if(initializedPhone){await bindMatrixPhoneFixture(f);await f.w.Tisya.phone.initializeLife();}else assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);const d=f.w.document,input=d.querySelector('#tisya-contractor-input');input.value='请让角色主动回应';input.dispatchEvent(new f.w.Event('input'));d.querySelector('#send_textarea').value='递出礼物';
 await f.emit('before','normal',{},false);f.ctx.chat.push({is_user:true,mes:'递出礼物'});const payload=await nativeMatrixPayload(f,[{role:'user',content:'递出礼物'}]);await f.emit('payload',payload);
 assert(payload.messages.some(row=>row.role==='user'&&row.content.includes('[CURRENT_USER_INPUT]\n递出礼物')));assert.equal(payload.messages.filter(row=>row.content?.includes('<recent_situation>\n')).length,1);const requirements=payload.messages.filter(m=>m.role==='user'&&m.content.startsWith('{\"format\":\"tisya.turn-direction/1\"')),phones=payload.messages.filter(m=>m.role==='user'&&m.content.startsWith('{\"format\":\"tisya.phone-turn-input/1\"'));assert.equal(requirements.length,1);assert.equal(JSON.parse(requirements[0].content).text,'请让角色主动回应');assert.equal(phones.length,initializedPhone?1:0);if(initializedPhone)assert.equal(JSON.parse(phones[0].content).requestId,f.w.Tisya.phone.state().requestId);else{assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);}assert.equal(input.value,'');
 f.ctx.chat.push({is_user:false,mes:'角色接过礼物并回应'});await f.emit('generation-end');assert.equal(input.value,'');assert.equal(f.ctx.chat.at(-2).mes,'递出礼物');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});


test('Android immersive entry remains discoverable and invokes the persistent native toggle',async()=>{const f=await setup(),d=f.w.document;let enabled=false,calls=0;f.w.TauriTavernAndroidSystemUiBridge={setImmersiveFullscreenEnabled:v=>{enabled=v;},isImmersiveFullscreenEnabled:()=>enabled};const control=d.createElement('button');control.id='option_toggle_fullscreen';control.onclick=()=>{calls++;enabled=!enabled;};d.body.append(control);await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action=fullscreen]').getAttribute('aria-label'),'沉浸全屏');await click(f,'fullscreen');assert.equal(calls,1);assert.equal(enabled,true);await click(f,'menu');assert.equal(d.querySelector('[data-tisya-action=fullscreen]').getAttribute('aria-label'),'退出沉浸全屏');await click(f,'fullscreen');assert.equal(enabled,false);await f.w.happyDOM.abort();});

test('legacy native shortcut is hidden without overwriting settings; advanced revision remains in More',async()=>{const f=await setup(),d=f.w.document;f.ctx.extensionSettings.缇斯亚界面={联系人分组:{},消息快捷栏:['regen','msg-native','more']};f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[data-tisya-action=msg-native]'),null);assert.deepEqual(f.ctx.extensionSettings.缇斯亚界面.消息快捷栏,['regen','msg-native','more']);await click(f,'more');assert(d.querySelector('[data-tisya-action=msg-revision]'));assert(!d.querySelector('[data-tisya-action=msg-native]'));await f.w.happyDOM.abort();});

test('candidate navigation has its own final row after message tools',async()=>{const f=await setup(),d=f.w.document;f.ctx.chat[0].swipes=['旧版','正文','新版'];f.ctx.chat[0].swipe_id=1;f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();const actions=d.querySelector('.tisya-actions'),tools=actions.querySelector('.tisya-message-tools'),versions=actions.querySelector('.tisya-candidate-row');assert(versions);assert.equal(actions.lastElementChild,versions);assert.equal(tools.querySelector('[data-tisya-action=candidate-prev]'),null);assert(tools.querySelector('[data-tisya-action=more]'));assert.equal(versions.querySelectorAll('button').length,3);assert.equal(versions.querySelector('[aria-label="当前候选"]').textContent,'2/3');assert.equal(versions.querySelector('[data-tisya-action=candidate-prev]').disabled,false);assert.equal(versions.querySelector('[data-tisya-action=candidate-next]').disabled,false);await f.w.happyDOM.abort();});

test('candidate round trips refresh only the selected message and keep historical visual instances mounted',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true,configureContext:async(ctx,{window})=>{
  ctx.chat=Array.from({length:6},(_,i)=>({mes:'历史正文 '+i,name:'甲',send_date:'history-'+i,is_user:i%2===0,is_system:false}));
  Object.assign(ctx.chat.at(-1),{mes:'新版',is_user:false,swipes:['旧版','新版'],swipe_id:1});
  window.document.querySelector('#chat').innerHTML=ctx.chat.map((m,i)=>`<div class="mes" mesid="${i}"><div class="mes_block"><div class="mes_text">${m.mes}</div><div class="mes_buttons"></div></div></div>`).join('');
 }});try{
  await waitForShell(()=>f.w.document.querySelectorAll('#chat .tisya-message-visual').length===6,'initial historical visuals');
  await waitForShell(()=>Array.from({length:5},(_,i)=>f.formatCalls.some(call=>call[0]==='历史正文 '+i)).every(Boolean)&&f.formatCalls.some(call=>call[0]==='新版'),'initial historical body formatting');
  const nodes=[...f.w.document.querySelectorAll('#chat .mes')],historyHosts=nodes.slice(0,-1).map(n=>n.querySelector('.tisya-message-visual'));
  await waitForFormatQuiet(f);
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};f.formatCalls.length=0;
  await click(f,'candidate-prev');await click(f,'candidate-next');await click(f,'candidate-prev');await new Promise(resolve=>setTimeout(resolve,90));
  assert.equal(f.ctx.chat.at(-1).mes,'旧版');assert.equal(refreshes,0,'candidate selection must not re-read global display rules');
  assert.deepEqual(nodes.slice(0,-1).map(n=>n.querySelector('.tisya-message-visual')),historyHosts,'other history stays mounted');
  assert(f.formatCalls.every(call=>!String(call[0]).includes('历史正文')),'no historical body is reformatted during candidate round trips: '+JSON.stringify(f.formatCalls.map(call=>call[0])));
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('page navigation keeps historical visuals mounted and a no-op chat exit does not refresh display rules',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true,configureContext:async(ctx,{window})=>{
  ctx.chat=Array.from({length:6},(_,i)=>({mes:'导航历史 '+i,name:'甲',send_date:'navigation-'+i,is_user:i%2===0,is_system:false}));
  window.document.querySelector('#chat').innerHTML=ctx.chat.map((m,i)=>`<div class="mes" mesid="${i}"><div class="mes_block"><div class="mes_text">${m.mes}</div><div class="mes_buttons"></div></div></div>`).join('');
 }});try{
  await waitForShell(()=>f.w.document.querySelectorAll('#chat .tisya-message-visual').length===6,'navigation historical visuals');
  await waitForShell(()=>Array.from({length:6},(_,i)=>f.formatCalls.some(call=>call[0]==='导航历史 '+i)).every(Boolean),'navigation historical body formatting');
  const nodes=[...f.w.document.querySelectorAll('#chat .mes')],hosts=nodes.map(n=>n.querySelector('.tisya-message-visual'));
  await waitForFormatQuiet(f);
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};f.formatCalls.length=0;
  await click(f,'menu');assert(f.w.document.querySelector('#tisya-settings-home'));
  await click(f,'chat');assert.equal(f.w.document.querySelector('#tisya-shell').classList.contains('tisya-page-open'),false);
  await click(f,'chat');
  assert.equal(refreshes,0,'navigation and a repeated chat exit must not re-read display rules');
  assert.deepEqual(nodes.map(n=>n.querySelector('.tisya-message-visual')),hosts,'navigation retains every mounted historical view');
  assert.equal(f.formatCalls.length,0,'navigation must not reformat message bodies');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('closing a reader during its first paint prevents a stale mount without refreshing display rules',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true});try{
  await waitForShell(()=>f.w.document.querySelector('#chat .tisya-message-visual'),'reader source visual');
  let refreshes=0;const refresh=f.w.displayPipeline.refresh.bind(f.w.displayPipeline);f.w.displayPipeline.refresh=()=>{refreshes++;return refresh();};
  await click(f,'more');const read=f.w.document.querySelector('[data-tisya-action="msg-read"]');read.click();
  const close=f.w.document.querySelector('#tisya-overlay [data-tisya-action="close"]');assert(close,'lightweight reader sheet appears first');close.click();
  await f.w.happyDOM.whenAsyncComplete();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(f.w.document.querySelector('.tisya-reader'),null,'closed reader cannot mount after its paint wait');
  assert.equal(refreshes,0,'reader opening does not re-read all display rules');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('direct candidate jump edits the selected native text and deletes only selected version',async()=>{const f=await setup(),d=f.w.document;const m=f.ctx.chat[0];m.swipes=Array.from({length:11},(_,i)=>'版本'+(i+1));m.swipe_id=0;m.mes=m.swipes[0];f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();await click(f,'candidate-picker');d.querySelector('#tisya-candidate-select').value='10';await click(f,'candidate-select');assert.equal(m.swipe_id,10);assert.equal(m.mes,'版本11');await click(f,'more');await click(f,'msg-edit');assert.equal(d.querySelector('.edit_textarea').value,'版本11');d.querySelector('.edit_textarea').remove();f.handlers.updated();await f.w.happyDOM.whenAsyncComplete();await click(f,'candidate-picker');assert.equal(d.querySelector('#tisya-candidate-select').value,'10');await click(f,'candidate-delete');await click(f,'candidate-delete-confirm');assert.equal(m.swipes.length,10);assert.equal(m.mes,'版本10');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();});

test('production initializer wires asynchronous message cache without disabling the shell',async()=>{
 const f=await setup({realMessages:true,mediaStorage:true});try{f.ctx.chat[0].mes=replyFixture();await f.emit('updated',0);await waitForShell(()=>f.w.document.querySelector('#chat .tisya-message-visual')?.shadowRoot.querySelector('.story')?.textContent.includes('门开了'),'asynchronous message visual content');const visual=f.w.document.querySelector('#chat .tisya-message-visual');assert(visual);assert.match(visual.shadowRoot.querySelector('.story').textContent,/门开了/);assert.equal(visual.shadowRoot.querySelector('#cover').getAttribute('src'),messageCardCover(f.ctx,f.ctx.chat[0],avatar=>f.w.fixture.getThumbnailUrl('avatar',avatar)));await click(f,'menu');assert(f.w.document.querySelector('#tisya-settings-home'));assert.equal(f.w.document.querySelector('#tisya-overlay').open,false);assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);}finally{await f.w.happyDOM.abort();}
});
test('production long-press More saves manual order and keeps copy reachable',async()=>{
 const f=await setup(),d=f.w.document,node=d.querySelector('#chat .mes_text');node.textContent='正文';
 const press=async()=>{node.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,pointerId:1,isPrimary:true,clientX:80,clientY:120}));await new Promise(r=>setTimeout(r,600));};
 const menuButton=label=>[...d.querySelectorAll('#tisya-paragraph-menu button')].find(b=>b.textContent===label);
 await press();menuButton('更多').click();await f.w.happyDOM.whenAsyncComplete();menuButton('配置长按菜单').click();await f.w.happyDOM.whenAsyncComplete();
 const selects=[...d.querySelectorAll('#tisya-longpress-slots select')];assert.equal(selects.length,paragraphActions.LONG_PRESS_TOOLS.length);selects.forEach(s=>s.value='');selects[0].value='edit';selects[1].value='copy-source';selects[2].value='more';await click(f,'longpress-save');
 assert.deepEqual([...f.ctx.extensionSettings.缇斯亚界面.长按菜单],['edit','copy-source','more']);await press();assert.deepEqual([...d.querySelectorAll('#tisya-paragraph-menu button')].map(b=>b.textContent),['手工编辑','复制原消息','更多','关闭']);assert.deepEqual(f.errors.filter(e=>!e.includes('当前宿主不支持逐条显示缓存')),[]);await f.w.happyDOM.abort();
});
test('production display route saves the real host loading field without replacing history',async()=>{
 const f=await setup(),before=JSON.stringify(f.ctx.chat);try{await click(f,'menu');await click(f,'display-cache');const root=f.w.document.querySelector('#tisya-chat-loading'),press=text=>[...root.querySelectorAll('button')].find(n=>n.textContent===text).click();press('设为 10 条');press('保存');await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.fixture.power_user.chat_truncation,10);assert.equal(JSON.stringify(f.ctx.chat),before);assert.match(root.textContent,/已保存，下次进入会话生效/);assert.deepEqual(unexpectedErrors(f.errors),[]);}finally{await f.w.happyDOM.abort();}
});

test('settings has one destination per entry and discovers later native drawers',async()=>{
 const f=await setup(),d=f.w.document,extra=d.createElement('div');extra.className='drawer';extra.innerHTML='<button class="drawer-toggle"><i class="drawer-icon" title="新增扩展"></i></button><div class="drawer-content"><input value="kept"></div>';d.querySelector('#top-settings-holder').append(extra);
 await click(f,'menu');const menu=d.querySelector('#tisya-settings-home'),actions=[...menu.querySelectorAll('.tisya-settings-links [data-tisya-action]')].map(n=>n.dataset.tisyaAction);assert.equal(new Set(actions).size,actions.length);
 for(const obsolete of ['contacts','drawer:rightNavHolder','drawer:persona-management-button','cache-clear','memory','chat-all','section:mcp'])assert.equal(menu.querySelector(`[data-tisya-action="${obsolete}"]`),null);
 const entry=[...menu.querySelectorAll('button')].find(n=>n.getAttribute('aria-label')==='新增扩展');assert(entry);let opened=0;extra.querySelector('.drawer-toggle').onclick=()=>opened++;entry.click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,1);assert.equal(extra.querySelector('input').value,'kept');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('groups use stable native IDs; inline management does not load a chat',async()=>{
 const f=await setup(),d=f.w.document;f.ctx.groups=[{id:'g:1',name:'同名群',members:['a.png'],chats:['chat-1'],chat_id:'chat-1'},{id:'g2',name:'同名群',members:['b.png'],chats:['chat-2'],chat_id:'chat-2'}];let reads=0;f.ctx.openGroupChat=async(id,file)=>{reads++;f.ctx.groupId=id;f.ctx.chatId=file;};
 await click(f,'groups');assert.equal(d.querySelectorAll('.tisya-group-row').length,2);await click(f,'group-menu:g%3A1');assert.equal(d.querySelectorAll('.tisya-directory-inline').length,1);assert.equal(d.querySelector('#tisya-overlay').open,false);await click(f,'group-edit:g%3A1');assert.equal(f.w.characterGroupTarget.id,'g:1');assert.equal(reads,0);assert.equal(f.ctx.chatId,'a');assert(d.querySelector('.tisya-group-row'));
 await click(f,'group-open:g2');assert.equal(reads,1);assert.equal(f.ctx.groupId,'g2');assert.equal(f.ctx.chatId,'chat-2');assert.equal(d.querySelector('.tisya-group-row'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('cache drafts block page and phone navigation until saved or discarded',async()=>{
 const f=await setup(),d=f.w.document;await click(f,'menu');await click(f,'display-cache');const input=d.querySelector('[aria-label="首批消息条数"]');input.value='17';await click(f,'home');assert.equal(d.querySelector('[aria-label="首批消息条数"]'),input);f.w.phoneOptions.onOpenApp('通信');await f.w.happyDOM.whenAsyncComplete();assert.equal(d.querySelector('[aria-label="首批消息条数"]'),input);assert.equal(f.w.fixture.power_user.chat_truncation,100);
 assert.equal(d.querySelectorAll('[role=dialog][aria-label="保存未完成的修改"]').length,1);[...d.querySelectorAll('.tisya-unsaved-prompt button')].find(n=>n.textContent==='保存并切换').click();await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('.tisya-home'));assert.equal(f.w.fixture.power_user.chat_truncation,17);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('native API editor opens from clean configuration and preserves unsaved tags',async()=>{
 const f=await setup(),d=f.w.document;try{await click(f,'menu');await click(f,'settings-tab:api');let root=d.querySelector('#tisya-settings-app');let opens=0;d.querySelector('#ai-config-button .drawer-toggle').onclick=()=>opens++;const manage=[...root.querySelectorAll('button')].find(n=>n.textContent==='连接与模型');manage.click();await f.w.happyDOM.whenAsyncComplete();assert(root.isConnected);const openCount=opens;await pressRouteButton(f,root,'回复格式');const input=[...root.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');input.value='storyReply';input.dispatchEvent(new f.w.Event('input'));[...root.querySelectorAll('button')].find(n=>n.textContent==='连接与模型').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opens,openCount);assert.equal(root.querySelectorAll('[role=dialog]').length,1);assert.equal(input.value,'storyReply');[...root.querySelectorAll('.tisya-unsaved-prompt button')].find(n=>n.textContent==='继续编辑').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opens,openCount);assert.equal(input.isConnected,true);}finally{await f.w.happyDOM.abort();}
});
test('home settings invokes the menu; menu rename and pin persist with native names unchanged',async()=>{
 const f=await setup(),d=f.w.document;d.querySelector('.tisya-home-rail-bottom [data-tisya-action="menu"]').click();await f.w.happyDOM.whenAsyncComplete();assert(d.querySelector('#tisya-settings-home').textContent.includes('游玩偏好'));assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(d.querySelector('#tisya-overlay').open,false);await click(f,'home');
 d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-rename');d.querySelector('#tisya-directory-name').value='我喜欢的故事';await click(f,'directory-save');assert.match(d.querySelector('[data-home-chat]').textContent,/我喜欢的故事/);assert.equal(f.ctx.characters[0].name,'同名');assert.equal(f.ctx.chat[0].mes,'正文');
 d.querySelectorAll('.tisya-home-role>summary .tisya-home-menu')[1].click();await click(f,'directory-pin');assert.match(d.querySelector('.tisya-home-role-open').dataset.tisyaAction,/card:1/);assert.equal(d.querySelector('.tisya-home-form-note'),null);assert.equal(d.querySelector('.tisya-home-profile small').textContent,'用户入口 ↗');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('late host autoload leaves home visible, while choosing a row still opens exact chat',async()=>{
 const f=await setup(),d=f.w.document;const home=d.querySelector('.tisya-home');selectFixtureChat(f,0,'loaded-later');await f.emit('chat');assert(d.querySelector('.tisya-home')===home,'late host autoload replaced or closed the home');let selections=0;f.ctx.selectCharacterById=async(id,o)=>{selections++;selectFixtureChat(f,id,o.chatFile);await f.emit('chat');};
 d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>!d.querySelector('.tisya-home'),'selected chat leaves home');assert.equal(selections,1);assert(!d.querySelector('.tisya-home'),'home remains open');assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});
test('deletion requires confirmation and checks the native result instead of assuming success',async()=>{
 const f=await setup(),d=f.w.document;d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-delete');assert.equal(d.querySelector('#tisya-overlay').open,false);assert.match(d.querySelector('.tisya-directory-inline').textContent,/永久删除/);assert(d.querySelector('[data-tisya-action="directory-delete-confirm"]'));await click(f,'directory-delete-confirm');assert.match(f.errors.at(-1),/会话仍在/);assert(d.querySelector('[data-home-chat]'));await f.w.happyDOM.abort();
});

test('directory menus toggle in their own row, remain nonmodal, edit in place and dismiss with Escape',async()=>{
 const f=await setup(),d=f.w.document;try{
 const role=d.querySelector('.tisya-home-role'),arrow=role.querySelector('.tisya-home-menu');role.open=false;
 arrow.click();assert.equal(d.querySelector('#tisya-overlay').open,false);assert(role.querySelector('summary>.tisya-directory-inline'));assert.equal(arrow.getAttribute('aria-expanded'),'true');
 await click(f,'directory-rename');assert(role.querySelector('#tisya-directory-name'));await click(f,'directory-back');await click(f,'directory-group');assert(role.querySelector('#tisya-directory-group-name'));await click(f,'directory-back');await click(f,'directory-delete');assert(role.querySelector('.tisya-directory-warning'));await click(f,'directory-back');
 arrow.click();assert.equal(d.querySelector('.tisya-directory-inline'),null);assert.equal(arrow.getAttribute('aria-expanded'),'false');
 arrow.click();const other=d.querySelectorAll('.tisya-home-role .tisya-home-menu')[1];other.click();assert.equal(d.querySelectorAll('.tisya-directory-inline').length,1);assert.equal(arrow.getAttribute('aria-expanded'),'false');
 d.dispatchEvent(new f.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert.equal(d.querySelector('.tisya-directory-inline'),null);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});
test('detached inline edit is rejected instead of saving against a stale row',async()=>{
 const f=await setup(),d=f.w.document;try{
 d.querySelector('.tisya-home-chat-row .tisya-home-menu').click();await click(f,'directory-rename');d.querySelector('#tisya-directory-name').value='迟到保存';
 const stale=d.querySelector('[data-tisya-action="directory-save"]');d.querySelector('.tisya-directory-inline').remove();d.querySelector('.tisya-page').append(stale);stale.click();await f.w.happyDOM.whenAsyncComplete();assert.match(f.errors.at(-1),/目录页面已变化/);assert.equal(d.querySelector('#tisya-overlay').open,false);
 }finally{await f.w.happyDOM.abort();}
});


test('user message exposes reroll-next, preserves draft guard and sends edited comparison only once',async()=>{
 let f,payload;f=await setup({nativePresets:true,configureContext:ctx=>{ctx.chat[0].is_user=true;},generateWait:async()=>{await f.emit('before','normal',{},false);payload=await nativeMatrixPayload(f,[{role:'user',content:f.ctx.chat[0].mes}]);await f.emit('payload',payload);await f.emit('generation-end');}});
 await f.emit('chat');await f.w.happyDOM.whenAsyncComplete();
 await click(f,'more');await click(f,'msg-edit');f.ctx.chat[0].mes='改成停下来等他';await f.emit('edited',0);f.w.document.querySelector('.edit_textarea').remove();await f.emit('updated',0);await f.w.happyDOM.whenAsyncComplete();
 const regen=f.w.document.querySelector('[data-tisya-action=regen]');assert.equal(regen.disabled,false);assert.equal(regen.getAttribute('aria-label'),'重投下一条');
 f.w.document.querySelector('#send_textarea').value='没发送';await click(f,'regen');assert.equal(f.generated.length,0);assert.match(f.errors.at(-1),/草稿/);f.w.document.querySelector('#send_textarea').value='';
 await click(f,'regen');await waitForShell(()=>f.generated.length===1,'Matrix reroll starts: '+JSON.stringify(f.errors));await waitForShell(()=>payload&&f.w.Tisya.operationState()===null,'Matrix reroll payload completes: '+JSON.stringify(f.errors));assert.equal(f.generated.length,1,JSON.stringify(f.errors));assert.equal(f.generated[0][0],'normal');assert.equal(f.generated[0][1].automatic_trigger,true);assert.ok(payload,'generation must reach payload; errors: '+JSON.stringify(f.errors));assert.deepEqual(JSON.parse(payload.messages.find(row=>typeof row.content==='string'&&row.content.startsWith('{')&&row.content.includes('user-rewrite-material')).content),{kind:'user-rewrite-material',previous:'正文',current:'改成停下来等他'});assert.deepEqual(payload.messages.slice(-3,-1).map(row=>row.content.match(/^\[([A-Z._]+)\]/)?.[1]),['COMMIT.READY','PREPARE_STEP']);assert.equal(payload.messages.at(-1).role,'user');assert.match(payload.messages.at(-1).content,/^开始响应吧。\n[\s\S]*完整的<reply>闭合块以结束。$/);
 await click(f,'next');await waitForShell(()=>f.generated.length===2&&f.w.Tisya.operationState()===null,'next Matrix request completes: '+JSON.stringify(f.errors));assert.equal(f.generated.length,2);assert.doesNotMatch(JSON.stringify(payload),/user-rewrite-material/);assert.equal(f.ctx.chat.length,1);await f.w.happyDOM.abort();
});

test('all settings entry points reuse one page, preserve search and discover a drawer installed while open',async()=>{
 const f=await setup(),d=f.w.document;try{
 await click(f,'menu');const page=d.querySelector('#tisya-settings-home'),input=page.querySelector('input');input.value='世界书';input.oninput();
 f.w.phoneOptions.onOpenApp('设置');await f.w.happyDOM.whenAsyncComplete();await click(f,'menu');assert.equal(d.querySelector('#tisya-settings-home'),page);assert.equal(page.querySelector('input'),input);assert.equal(input.value,'世界书');assert.equal(d.querySelectorAll('#tisya-settings-home').length,1);assert.equal(d.querySelector('#tisya-overlay').open,false);
 const extra=d.createElement('div');extra.id='late-plugin';extra.className='drawer';extra.innerHTML='<button class="drawer-toggle"><i class="drawer-icon" title="后装扩展"></i></button><div class="drawer-content"></div>';d.querySelector('#top-settings-holder').append(extra);await click(f,'menu');assert.equal(d.querySelector('#tisya-settings-home'),page);assert.equal(page.querySelector('input').value,'世界书');const search=page.querySelector('input');search.value='';search.oninput();assert(page.querySelector('[data-tisya-action="drawer:late-plugin"]'));
 for(const action of ['role-library','group-library','drawer:WI-SP-button','drawer:ai-config-button'])assert.equal(page.querySelectorAll(`[data-tisya-action="${action}"]`).length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('settings and identity headers return directly to current chat without changing its contents',async()=>{const f=await setup(),d=f.w.document,history=JSON.stringify(f.ctx.chat),chatId=f.ctx.chatId;await click(f,'menu');for(const route of ['settings-app','user-identity']){await click(f,route);await settleIdentityRoute(f);const back=route==='user-identity'?d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button'):d.querySelector('.tisya-sub-header [data-tisya-action="chat"]');assert(back);assert.equal(back.textContent,route==='user-identity'?'收起':'聊天 ›');back.click();await f.w.happyDOM.whenAsyncComplete();await f.w.identityPanel?.settled();assert(route==='user-identity'?d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden:!d.querySelector('#tisya-shell').classList.contains('tisya-page-open'),JSON.stringify({errors:f.errors,identity:f.w.identityPanel?.state?.(),status:d.querySelector('.tisya-identity-status')?.textContent}));assert.equal(f.ctx.chatId,chatId);assert.equal(JSON.stringify(f.ctx.chat),history);await click(f,'menu');}assert.deepEqual(unexpectedErrors(f.errors),[]);f.w.happyDOM.abort();});


test('pending native clipboard on the actual message toolbar never blocks a new chat action',async()=>{
 const copy=deferred(),f=await setup();
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async()=>{await copy.promise;}});
 try{
  await click(f,'more');await click(f,'msg-copy');
  assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);
  assert.equal(f.w.Tisya.operationState(),null);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{copy.resolve();await f.w.happyDOM.abort();}
});


test('rendered target chat releases actual home navigation lock while native selection promise stays pending',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;let selections=0;
 f.ctx.selectCharacterById=async(id,o)=>{selections++;selectFixtureChat(f,id,o.chatFile);await f.emit('chat');await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();await waitForShell(()=>!d.querySelector('.tisya-home'),'chat event releases home while native promise waits');
  assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'home');assert(d.querySelector('.tisya-home'));
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(selections,1);assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('managed committed tail releases home lock even when host never emits CHAT_CHANGED',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;let participant,processor;
 f.w.__TAURITAVERN__={api:{chatSurface:{protocolVersion:1,isManagedOwnershipRequired:()=>true,registerContentProcessor:p=>{processor=p;},registerParticipant:p=>{participant=p;return {};}}}};
 f.w.eval('registerChatSurface()');
 assert.equal(processor.id,'tisya-ui/native-panel-source');
 assert.equal(await processor.prepare({message:f.ctx.chat[0],mesid:0},async()=>'base'),'base');
 f.ctx.selectCharacterById=async(id,o)=>{f.ctx.characterId=id;f.ctx.chatId=o.chatFile;await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();assert(f.w.Tisya.operationState());
  const element=d.querySelector('#chat .mes'),content=element.querySelector('.mes_text');
  participant.didCommitContent({element,content,mesid:0,signal:new f.w.AbortController().signal});
  await f.w.happyDOM.whenAsyncComplete();assert.equal(f.w.Tisya.operationState(),null);assert(!d.querySelector('.tisya-home'),'home remains open');
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('pending selection diagnostics remain reachable and show actual target mismatch without clearing the lock',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;
 f.ctx.selectCharacterById=async()=>{await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await f.w.happyDOM.whenAsyncComplete();assert(f.w.Tisya.operationState());
  await click(f,'menu');await click(f,'selection-diagnostic');
  const data=JSON.parse(d.querySelector('#tisya-selection-diagnostic').textContent);
  assert.equal(data.selection.status,'宿主调用未返回');assert.equal(data.selection.matchesChat,false);
  assert.equal(data.selection.chatEvents,0);assert.equal(data.selection.contentCommits,0);
  assert(f.w.Tisya.operationState());assert.equal(f.ctx.chat[0].mes,'正文');assert.equal(f.generated.length,0);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});


test('complete inspection copies and exports one terminal safe display data runtime report',async()=>{
 const f=await setup({configureContext:async(_c,{window})=>{
  const create=window.fixture.createTableService;window.fixture.createTableService=options=>{
   const service=create(options);return Object.freeze({...service,state:()=>({busy:false,progress:{stage:'error',characters:19,text:'PRIVATE_FAILED_REPLY',responseDiagnostic:{httpStatus:200,done:true,finishReason:'length'}},jobs:[{task:'PRIVATE_TASK',status:'失败',detail:'PRIVATE_DETAIL',code:'CELL_FAILED',response:{text:'PRIVATE_JOB_REPLY'}}]})});
  };
 }}),d=f.w.document;let copied,file,filename;
 f.ctx.chat[0].mes='PRIVATE_CHAT_TEXT';
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;},configurable:true});
 const original=f.w.URL.createObjectURL,oldClick=f.w.HTMLAnchorElement.prototype.click;
 try{
  f.w.URL.createObjectURL=blob=>{file=blob;return 'blob:test'};f.w.HTMLAnchorElement.prototype.click=function(){filename=this.download;};
  await click(f,'menu');await click(f,'complete-inspection');
  await waitForShell(()=>!d.querySelector('[data-tisya-action="complete-inspection-copy"]')?.disabled,'complete inspection terminal state');
  const report=JSON.parse(d.querySelector('#tisya-complete-inspection').textContent);
  assert.equal(report.schema,'tisya.inspection-report/1');assert.equal(report.display.status,'available');assert.equal(report.data.status,'available');assert.equal(report.runtime.status,'available');
  assert.equal(report.display.report.messageIndex,0);assert.equal(report.display.report.archiveLinkInspection.schema,'tisya.archive-link-diagnostic/1');
  assert.equal(report.data.report.identity.nativeAvailable,true);
  assert.equal(report.data.report.database.statePresent,true);assert.equal(report.runtime.report.tasks.report.response.textPresent,true);assert.deepEqual(report.runtime.report.tasks.report.jobs.errorCodes,['CELL_FAILED']);
  assert.equal(report.boundaries.responseTextIncluded,false);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
  await click(f,'complete-inspection-copy');assert.deepEqual(JSON.parse(copied),report);
  await click(f,'complete-inspection-export');assert.deepEqual(JSON.parse(await file.text()),report);assert.equal(filename,'缇斯亚-完整检查.json');
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{f.w.URL.createObjectURL=original;f.w.HTMLAnchorElement.prototype.click=oldClick;await f.w.happyDOM.abort();}
});

test('complete inspection invalidates a late report after candidate changes',async()=>{
 let finish;const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;}}),d=f.w.document;
 try{
  await click(f,'menu');await click(f,'complete-inspection');await Promise.resolve();
  assert.equal(d.querySelector('[data-tisya-action="complete-inspection-copy"]').disabled,true);
  f.ctx.chat[0].mes='另一个候选';finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('#tisya-complete-inspection-status')?.textContent.includes('已失效'),'complete inspection candidate invalidation');
  assert.equal(d.querySelector('[data-tisya-action="complete-inspection-copy"]').disabled,true);assert.equal(d.querySelector('[data-tisya-action="complete-inspection-export"]').disabled,true);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('a late complete inspection cannot overwrite a newer page',async()=>{
 let finish;const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;}}),d=f.w.document;
 try{
  await click(f,'menu');await click(f,'complete-inspection');await Promise.resolve();await click(f,'chat');
  finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-complete-inspection'),null);assert.equal(d.querySelector('.tisya-page-open'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('target data loaded without completion events closes the directory and releases chat operations',async()=>{
 const host=deferred(),f=await setup(),d=f.w.document;
 f.ctx.selectCharacterById=async(id,o)=>{f.ctx.characterId=id;f.ctx.chatId=o.chatFile;f.ctx.chatMetadata={integrity:'new-loaded-chat'};f.ctx.getCurrentChatId=()=>f.ctx.chatId;f.ctx.chat=[{...f.ctx.chat[0],mes:'已切换的聊天'}];await host.promise;};
 try{
  d.querySelector('[data-home-chat]').click();await new Promise(r=>setTimeout(r,50));await f.w.happyDOM.whenAsyncComplete();
  assert(!d.querySelector('.tisya-home'),'home remains open');assert.equal(f.w.Tisya.operationState(),null);
  await click(f,'next');assert.equal(f.generated.length,1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{host.resolve();await f.w.happyDOM.abort();}
});

test('a manually selected foreign preset passes native input through without either retired generation writer',async()=>{
 const f=await setup({nativePresets:true});try{
  f.presetHost.manager.selectPreset('0');await f.w.happyDOM.whenAsyncComplete();
  const before=await f.w.Tisya.matrix.readDatabase();f.ctx.chatMetadata.tisya_engine.enabled=false;let oldWrites=0;
  for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
  f.w.configurationHost.before=()=>{throw Error('retired configuration writer called');};f.w.configurationHost.payloadReady=()=>{throw Error('retired configuration payload called');};
  const payload={messages:[{role:'system',content:'Other preset unchanged'},{role:'user',content:'保留原生请求'}],model:'tisya-native-model'},original=structuredClone(payload);
  await f.emit('before','normal',{},false);await f.emit('payload',payload);await f.emit('generation-end');
  assert.deepEqual(payload,original);assert.equal(oldWrites,0);assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('native token-count dry runs do not invoke retired storage work or settle Matrix',async()=>{
 const f=await setup();let ends=0;const event=f.w.Tisya.matrix.event;f.w.Tisya.matrix.event=async(name,...args)=>{if(name==='GENERATION_ENDED')ends++;return event(name,...args);};
 for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
 await f.emit('before','normal',{},true);assert.equal(await f.w.tisyaHistoryInput([],100,()=>{},'normal'),null);await f.emit('generation-end');assert.equal(ends,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

test('token count between a real start and its end completes the Matrix lifecycle once without legacy settlement',async()=>{
 const f=await setup({nativePresets:true});let ends=0,oldWrites=0,checks=0;const event=f.w.Tisya.matrix.event,payloadReady=f.w.Tisya.matrix.payloadReady;
 f.w.Tisya.matrix.event=async(name,...args)=>{if(name==='GENERATION_ENDED')ends++;return event(name,...args);};
 f.w.Tisya.matrix.payloadReady=async payload=>{checks++;return payloadReady(payload);};
 for(const name of ['clear','prepare','archiveFromMessages','acceptOnePass','discardOnePass'])assert.equal(typeof f.w.Tisya.tables[name],'undefined');
 await f.emit('before','normal',{},false);
 await f.emit('before','normal',{},true);
 await f.emit('after-combine',{dryRun:true});
 await f.emit('payload',await nativeMatrixPayload(f));
 assert.equal(checks,1);assert.equal(f.w.Tisya.matrix.accepted(),true);
 await f.emit('generation-end');assert.equal(ends,1);await f.emit('generation-end');assert.equal(ends,1);assert.equal(oldWrites,0);assert.deepEqual(unexpectedErrors(f.errors),[]);await f.w.happyDOM.abort();
});

// These route regressions execute index.js with the actual Matrix identity UI,
// identity service and story-identity service. Only native host persistence and
// worldbook storage are in-memory fixtures; they never touch a user's data.
async function setupIdentityRoute({empty=false,persistSettings,cold=false,matrix=true,welcome=false,nativePresets=false,configureContext=null}={}){
 const books=cold?{}:{基点书:[{uid:0,name:'【角色】原角色',content:'原角色的完整设定',enabled:false}]};
 let bookWrites=0;
 const bookHelper={
  getWorldbookNames:async()=>Object.keys(books),
  getWorldbook:async name=>structuredClone(books[name]),
  createWorldbook:async(name,entries)=>{bookWrites++;books[name]=entries.map((entry,uid)=>({...entry,uid}));return true;},
  updateWorldbookWith:async(name,update)=>{bookWrites++;books[name]=update(structuredClone(books[name])).map((entry,uid)=>({...entry,uid:entry.uid??uid}));},
  getCharWorldbookNames:async()=>({primary:'',additional:[]})
 };
 const f=await setup({bookHelper,persistSettings,welcome,nativePresets,configureContext,nativeIdentity:{
  active:empty?'':'tisya-native-a',name1:empty?'用户':'原身份',
  chatCompletionSettings:{prompts:matrix?structuredClone(matrixBaseline.prompts):[],preset_settings_openai:matrix?'Tisya':'Other'},
  powerUserSettings:{
   personas:empty?{}:{'tisya-native-a':'原身份','tisya-native-b':'另一身份'},
   persona_descriptions:empty?{}:{'tisya-native-a':{description:'原心愿',connections:[]},'tisya-native-b':{description:'另一身份的心愿',connections:[]}},
   persona_description:'原心愿'
  }
 }});
 f.ctx.loadWorldInfo=async name=>Object.hasOwn(books,name)
  ?{entries:Object.fromEntries(books[name].map(entry=>[entry.uid,{...entry,comment:entry.name}]))}
  :structuredClone(f.nativeBooks.get(name)??{entries:{}});
 if(!cold){
  const config=f.w.Tisya.configuration.read();
  config.story={...config.story,userMode:'generic',userBinding:null,userName:'',play:{choices:{W:[]}}};
  await f.w.Tisya.configuration.save(config);
  await f.w.Tisya.matrix.ensureDatabase();const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'identity-route-fixture',changes:[
   {tableId:'T_CHAR_DOSSIER',recordId:'route-character',values:{name:'原角色',manifest:'原角色的完整设定'}},
   {tableId:'T_SYS_ENTITIES',recordId:'route-character',values:{kind:'character',origin_record_ref:'route-origin'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'route-origin',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'route-character',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'route-character',reference_kind:'record',resolution_status:'resolved'}}
  ]});
 }
 return {...f,books,bookWrites:()=>bookWrites};
}
function routeButton(root,label){const page={游玩体验:'play',资源管理器:'resources',输出与生成:'output',外观工坊:'appearance',数据与系统:'data'}[label];const button=[...root.querySelectorAll('button')].find(node=>node.textContent===label)||(page?root.querySelector(`[data-ui-page="${page}"]`):null);assert(button,`missing visible button: ${label}`);return button;}
async function settleIdentityRoute(f){
 await f.w.configurationPanel?.ready;await f.w.identityPanel?.ready;await f.w.preferencePanel?.ready;await f.w.Tisya?.worldDrawer?.ready?.();
 await f.w.creationPanel?.ready;await f.w.assistantPanel?.settled?.();
 await f.w.identityPanel?.settled?.();await f.w.preferencePanel?.settled?.();await f.w.creationPanel?.settled?.();await f.w.Tisya?.worldDrawer?.settled?.();await f.w.happyDOM.whenAsyncComplete();
}
async function pressRouteButton(f,root,label){
 const parent={回复格式:'输出与生成',用户身份:'游玩体验'}[label];
 if(parent&&![...root.querySelectorAll('button')].some(node=>node.textContent===label)){
  routeButton(root,parent).click();await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);
 }
 routeButton(root,label).click();await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);
}
function editIdentityField(f,selector,value,event='input'){
 const node=f.w.document.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity '+selector);assert(node,`missing identity field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event(event,{bubbles:true}));return node;
}
function assistantCreationRoot(f){
 const shadow=f.w.document.querySelector('#tisya-assistant-slot .tisya-assistant-app')?.shadowRoot;
 const page=shadow?.querySelector('.tisya-matrix-identity');
 assert(page?.querySelector('[data-database-creation]'),'the production assistant must mount the actual Matrix creation page');
 assert.equal(shadow.querySelector('.tisya-tables'),null,'creation must not mount the retired table setup');return page;
}
function editCreationField(f,page,selector,value,event='input'){
 const node=page.querySelector(selector);assert(node,`missing creation field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event(event,{bubbles:true}));return node;
}
async function openIdentityFromSettings(f){
 await click(f,'menu');await click(f,'settings-app');
 await pressRouteButton(f,f.w.document.querySelector('#tisya-settings-app'),'用户身份');
 const page=f.w.document.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
 assert(page?.classList.contains('tisya-matrix-identity'),'the production route must mount the actual Matrix identity page');return page;
}
function unsavedDialog(f){const dialogs=f.w.document.querySelectorAll('[role="dialog"][aria-label="保存未完成的修改"]');assert.equal(dialogs.length,1,'one attempted navigation must have one decision');return dialogs[0];}

test('cold-start without a chat opens unified identity and routes creation to the independent world start without writing',async()=>{
 const f=await setupIdentityRoute({cold:true,matrix:false,empty:true,welcome:true,nativePresets:true}),d=f.w.document;
 try{
  const native=structuredClone(f.ctx.powerUserSettings);
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');
  assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);
  assert.equal(f.ctx.extensionSettings.tisya_matrix_configuration,undefined);
  await click(f,'menu');await click(f,'user-identity');await settleIdentityRoute(f);
  let page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));
  assert(page.querySelector('[data-database-identity]'));assert(page.querySelector('[data-source-books]'));
  assert.equal(page.querySelector('[data-role-create]'),null);assert.equal(page.querySelector('[data-database-creation]'),null);
  assert(page.querySelector('.tisya-identity-content'));assert.equal(page.querySelectorAll('.tisya-settings-actions').length,1);
  assert.equal(page.querySelector('.tisya-user'),null);assert.equal(page.querySelector('[data-identity-preset-notice]'),null);
  assert.deepEqual(f.books,{});assert.equal(f.bookWrites(),0);assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);
  let requests=0;f.w.configurationHost.request=async()=>{requests++;throw Error('无聊天不得调用模型');};
  await pressRouteButton(f,page,'前往缇斯亚助手创建人物');
  const seed=d.querySelector('#tisya-world-seed-slot .tisya-world-seed');assert(seed);
  assert(seed.querySelector('textarea[aria-label="我的世界点子"]'));
  assert.equal(d.querySelector('#tisya-assistant-slot'),null);assert.equal(requests,0);
  assert.equal(f.ctx.chatMetadata.tisya_engine,undefined);assert.deepEqual(f.ctx.powerUserSettings,native);assert.equal(f.bookWrites(),0);
  await pressRouteButton(f,seed,'返回');
  await click(f,'user-identity');await settleIdentityRoute(f);page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('cold-start source selection opens the production assistant and archives reviewed fields before binding the saved character',async()=>{
 const f=await setupIdentityRoute({cold:true,matrix:false,nativePresets:true}),d=f.w.document;
 try{
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Tisya');assert.equal(f.ctx.chatMetadata.tisya_engine.enabled,true);
  const history=structuredClone(f.ctx.chat),native=structuredClone(f.ctx.powerUserSettings);
  const original='初次角色是河口旅人。\n原文与 {{user}} 保留。';
  f.books.首次基点=[{uid:7,name:'【角色】初次角色',content:original,enabled:false}];
  const originalBook=structuredClone(f.books.首次基点),requests=[];
  f.w.configurationHost.request=async(task,text)=>{requests.push({task,input:JSON.parse(text)});return '<reply><task/><anchor phase="before"/><title>初次角色</title><body>1 初次角色是河口旅人。</body><anchor phase="after"/><extra/><cells>【人物原点档案／1】\n1 显示名称：初次角色\n20 公开身份：河口旅人</cells><vars/><archive/><actions/></reply>';};
  const before=await f.w.Tisya.matrix.readDatabase();let page=await openIdentityFromSettings(f);
  editIdentityField(f,'[data-role-book]','首次基点','change');await settleIdentityRoute(f);
  editIdentityField(f,'[data-source-entry]','7','change');await settleIdentityRoute(f);
  assert.match(page.querySelector('[data-simple-core-field=content]').value,/原文与 \{\{user\}\} 保留/);
  await pressRouteButton(f,page,'交给缇斯亚助手提炼');page=assistantCreationRoot(f);
  assert.equal(page.querySelector('[data-creation-kind]').value,'character');
  assert.equal(page.querySelector('[data-creation-persona]').checked,false);
  assert.equal(page.querySelector('[data-creation-book]').value,'首次基点');
  await pressRouteButton(f,page,'生成表单草稿');assert(page.querySelector('[data-creation-draft]'),page.textContent);
  assert.equal(requests.length,1);assert.equal(requests[0].task,'tableGenesis');
  assert.equal(requests[0].input.source.book,'首次基点');assert.equal(requests[0].input.source.uid,7);assert.equal(requests[0].input.source.content,original);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before,'generating and reviewing never commit');assert.deepEqual(f.books.首次基点,originalBook);assert.equal(f.bookWrites(),0);
  editCreationField(f,page,'[data-creation-key=public_identity]','核对后的河口旅人');
  editCreationField(f,page,'[data-creation-confirm]',true,'change');await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('.tisya-settings-actions [role="alert"]'),null,page.textContent);
  const after=await f.w.Tisya.matrix.readDatabase(),dossiers=Object.entries(after.state.tables.T_CHAR_DOSSIER),[dossierId,dossier]=dossiers[0];
  assert.equal(dossiers.length,1);assert.equal(dossier.values.name,'初次角色');assert.equal(dossier.values.public_identity,'核对后的河口旅人');assert.equal(Object.hasOwn(dossier.values,'manifest'),false);assert.equal(dossier.states.manifest??'unset','unset');
  assert.equal(f.books.首次基点.length,1);assert.equal(f.books.首次基点[0].uid,7);assert.equal(f.books.首次基点[0].enabled,false);assert.equal(f.bookWrites(),1);
  const definition=readMatrixDefinition(f.books.首次基点[0]);assert.equal(definition.kind,'character');assert.equal(definition.source.entry.content,original);
  assert.equal(definition.matrix.binding.dossierId,dossierId);assert.equal(definition.matrix.changes.find(row=>row.tableId==='T_CHAR_DOSSIER').values.public_identity,'核对后的河口旅人');
  assert.equal(f.w.Tisya.configuration.read().story.userBinding,null,'saving a definition does not choose the player character');
  assert.equal(routeButton(page,'保存').disabled,true);await f.w.creationPanel.saveDraft();assert.equal(f.bookWrites(),1);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),after);
  assert.deepEqual(f.ctx.chat,history);assert.deepEqual(f.ctx.powerUserSettings,native);
  page=await openIdentityFromSettings(f);editIdentityField(f,'[data-avatar-mode]','bound','change');
  editIdentityField(f,'[data-role-entry]',dossierId,'change');await settleIdentityRoute(f);await pressRouteButton(f,page,'保存');
  const saved=f.w.Tisya.configuration.read(),binding=saved.story.userBinding;
  assert.equal(saved.story.userMode,'bound');assert.equal(binding.database,true);assert.equal(binding.dossierId,dossierId);
  await pressRouteButton(f,page,'返回');const reopen=d.querySelector('[data-tisya-action="user-identity"]');assert(reopen,'identity entry must remain available after closing the world drawer');reopen.click();await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert.equal(page.querySelector('[data-role-entry]').value,binding.dossierId);
  assert.equal(Object.keys((await f.w.Tisya.matrix.readDatabase()).state.tables.T_CHAR_DOSSIER).length,1);
  assert.deepEqual(f.w.Tisya.configuration.read().story.userBinding,binding);assert.deepEqual(f.ctx.powerUserSettings,native);assert.equal(requests.length,1);assert.equal(f.bookWrites(),1);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('manual preset navigation protects identity edits and does not reactivate Tisya until plugin enable',async()=>{
 const f=await setupIdentityRoute({cold:true,nativePresets:true}),d=f.w.document;
 try{
  f.presetHost.manager.selectPreset('0');await f.w.happyDOM.whenAsyncComplete();
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');
  let opened=0;d.querySelector('#ai-config-button .drawer-toggle').onclick=()=>opened++;
  const page=await openIdentityFromSettings(f);editIdentityField(f,'[data-identity-wish]','尚未保存的心愿');
  routeButton(page,'打开预设设置').click();await f.w.happyDOM.whenAsyncComplete();assert.equal(opened,0);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert.equal(opened,0);
  assert.equal(page.querySelector('[data-identity-wish]').value,'尚未保存的心愿');
  routeButton(page,'打开预设设置').click();await f.w.happyDOM.whenAsyncComplete();await pressRouteButton(f,unsavedDialog(f),'放弃修改');
  assert.equal(opened,1);assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');
  assert.equal(f.presetHost.manager.getSelectedPresetName(),'Other');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('cold-start identity omits retired origin recovery and preserves existing native and form data',async()=>{
 const f=await setupIdentityRoute({cold:true,nativePresets:true}),d=f.w.document;
 try{
  const original=structuredClone(f.ctx.powerUserSettings),page=await openIdentityFromSettings(f),before=await f.w.Tisya.matrix.readDatabase();
  assert.equal(page.querySelector('[data-legacy-origins]'),null);
  assert.equal(page.querySelector('[data-origin-reviewed]'),null);
  assert.equal([...page.querySelectorAll('button')].some(b=>/核对未完成的原点绑定/.test(b.textContent)),false);
  assert(page.querySelector('[data-identity-wish]'));assert(page.classList.contains('tisya-matrix-identity'));
  assert.deepEqual(f.ctx.powerUserSettings,original);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('explicit retired origin target cannot invoke the removed recovery adapter or write either data owner',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  const ref={book:'旧原点书',originId:'origin-a',id:'person-a',rev:3},before=await f.w.Tisya.matrix.readDatabase(),native=structuredClone(f.ctx.powerUserSettings);
  assert.equal(f.w.tableService.previewIdentityOrigin,undefined);
  f.w.requestedOrigin=ref;await f.w.eval('openIdentity(window.requestedOrigin)');await settleIdentityRoute(f);
  const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(page.classList.contains('tisya-matrix-identity'));assert.equal(page.querySelector('.tisya-user'),null);
  assert.equal(f.w.tableService.previewIdentityOrigin,undefined);assert.equal(page.querySelector('[data-legacy-origins]'),null);assert.equal(page.querySelector('[data-origin-reviewed]'),null);
  assert.deepEqual(f.ctx.powerUserSettings,native);assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);assert.equal(f.bookWrites(),0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{
  const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');if(page)await pressRouteButton(f,page,'取消修改');
  f.w.eval('clearNotebook()');await f.w.happyDOM.abort();
 }
});

test('identity keeps native editing available when the existing database cannot be read and never creates old tables',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const id=f.ctx.chatMetadata.tisya_engine.chat_uid;await f.matrixStorage.set(id,undefined);
  await click(f,'menu');await click(f,'user-identity');await settleIdentityRoute(f);const page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');
  assert(page.classList.contains('tisya-matrix-identity'));assert(page.querySelector('[data-identity-wish]'));
  assert.match(page.querySelector('[data-database-identity]').textContent,/暂不可读/);
  assert(routeButton(page,'原生身份管理'));assert.equal(page.getAttribute('aria-busy'),'false');
  assert.equal(f.ctx.extensionSettings.缇斯亚配置,undefined);assert.equal(await f.matrixStorage.get(id),undefined);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route saves mixed profile, wish and story binding through its only save and reads them back',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document,history=structuredClone(f.ctx.chat),chatId=f.ctx.chatId;
 try{
  await click(f,'menu');await click(f,'settings-app');let settings=d.querySelector('#tisya-settings-app');
  await pressRouteButton(f,settings,'回复格式');
  const body=[...settings.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');
  body.value='identity_route_body';body.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  await pressRouteButton(f,settings,'游玩体验');
  assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity'),null);assert(body.isConnected);
  await pressRouteButton(f,unsavedDialog(f),'保存并切换');
  await pressRouteButton(f,settings,'用户身份');
  let page=d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity');assert(page?.classList.contains('tisya-matrix-identity'));
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);
  assert.equal(f.w.Tisya.configuration.read().tags.body,'identity_route_body');
  assert.deepEqual([...page.querySelectorAll('button')].filter(node=>node.textContent.includes('保存')).map(node=>node.textContent),['保存']);
  const beforeNative=structuredClone(f.ctx.powerUserSettings),beforeConfig=f.w.Tisya.configuration.read();
  editIdentityField(f,'[data-identity-name]','改后的身份');
  editIdentityField(f,'[data-identity-wish]','混改后的完整心愿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','bound','change');
  editIdentityField(f,'[data-role-entry]','route-character','change');await settleIdentityRoute(f);
  assert.deepEqual(f.ctx.powerUserSettings,beforeNative);assert.deepEqual(f.w.Tisya.configuration.read(),beforeConfig);
  await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('[role=alert]'),null,page.querySelector('[role=alert]')?.textContent);
  const saved=f.w.Tisya.configuration.read();
  assert.equal(f.ctx.powerUserSettings.personas['tisya-native-a'],'改后的身份');
  assert.equal(f.ctx.powerUserSettings.persona_descriptions['tisya-native-a'].description,'混改后的完整心愿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'混改后的完整心愿');
  assert.deepEqual(saved.story.play.choices.W,['W00','W07']);
  assert.equal(saved.story.userMode,'bound');assert.deepEqual(saved.story.userBinding,{database:true,entityId:'route-character',dossierId:'route-character'});
  assert.equal(saved.story.userName,'原角色');assert.equal(f.bookWrites(),0);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);
  page=await openIdentityFromSettings(f);
  assert.equal(page.querySelector('[data-identity-name]').value,'改后的身份');
  assert.equal(page.querySelector('[data-identity-wish]').value,'混改后的完整心愿');
  assert.equal(page.querySelector('[data-wish-option="W00"]').checked,true);
  assert.equal(page.querySelector('[data-avatar-mode]').value,'bound');assert.equal(page.querySelector('[data-role-entry]').value,'route-character');
  assert.equal(f.ctx.chatId,chatId);assert.deepEqual(f.ctx.chat,history);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route cancels a staged persona switch and all mixed changes without writing them',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  let page=await openIdentityFromSettings(f);
  const beforeNative=structuredClone(f.ctx.powerUserSettings),beforeConfig=f.w.Tisya.configuration.read(),beforeMetadata=structuredClone(f.ctx.chatMetadata),beforeDatabase=await f.w.Tisya.matrix.readDatabase();
  editIdentityField(f,'[data-identity-picker]','tisya-native-b','change');await f.w.happyDOM.whenAsyncComplete();await settleIdentityRoute(f);
  assert.equal(f.w.fixture.user_avatar,'tisya-native-a');assert.deepEqual(f.ctx.chatMetadata,beforeMetadata);
  editIdentityField(f,'[data-identity-name]','不应保存的名称');
  editIdentityField(f,'[data-identity-wish]','不应保存的心愿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','ensemble','change');
  editIdentityField(f,'[data-role-entry]','route-character','change');await settleIdentityRoute(f);
  editIdentityField(f,'[data-role-field="public_identity"]','不应保存的公开身份');
  routeButton(page,'前往缇斯亚助手创建人物').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-assistant-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert(page.isConnected);
  assert.equal(page.querySelector('[data-role-field="public_identity"]').value,'不应保存的公开身份');
  await pressRouteButton(f,page,'取消修改');
  assert.deepEqual(f.ctx.powerUserSettings,beforeNative);assert.deepEqual(f.w.Tisya.configuration.read(),beforeConfig);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),beforeDatabase);
  assert.deepEqual(f.ctx.chatMetadata,beforeMetadata);assert.equal(f.w.fixture.user_avatar,'tisya-native-a');assert.equal(f.bookWrites(),0);
  assert.equal(page.querySelector('[data-identity-picker]').value,'tisya-native-a');assert.equal(page.querySelector('[data-identity-name]').value,'原身份');
  assert.equal(page.querySelector('[data-identity-wish]').value,'原心愿');assert.equal(page.querySelector('[data-wish-option="W00"]').checked,false);
  assert.equal(page.querySelector('[data-avatar-mode]').value,'generic');assert.equal(page.querySelector('[data-role-entry]').value,'');assert.equal(page.querySelector('[data-role-edit]'),null);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);
  page=await openIdentityFromSettings(f);assert.equal(page.querySelector('[data-identity-picker]').value,'tisya-native-a');
  assert.equal(page.querySelector('[data-identity-wish]').value,'原心愿');assert.equal(page.querySelector('[data-avatar-mode]').value,'generic');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('Matrix identity production route preserves an empty-registry wish on stay and failed leave-save, then saves and leaves on retry',async()=>{
 let failSave=false;
 const f=await setupIdentityRoute({empty:true,persistSettings:async()=>{if(failSave)throw Error('模拟宿主保存失败');return true;}}),d=f.w.document;
 try{
  let page=await openIdentityFromSettings(f);
  editIdentityField(f,'[data-identity-wish]','无身份注册表的心愿草稿');
  editIdentityField(f,'[data-wish-option="W00"]',true,'change');
  editIdentityField(f,'[data-avatar-mode]','ensemble','change');
  const chat=()=>d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button').click();
  chat();await f.w.happyDOM.whenAsyncComplete();
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert(page.isConnected);
  assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');
  chat();await f.w.happyDOM.whenAsyncComplete();failSave=true;
  await pressRouteButton(f,unsavedDialog(f),'保存并切换');
  const failed=unsavedDialog(f);assert.match(failed.querySelector('[role="alert"]').textContent,/模拟宿主保存失败/);
  assert(page.isConnected);assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(f.ctx.powerUserSettings.persona_description,'原心愿');assert.deepEqual(f.ctx.powerUserSettings.personas,{});
  failSave=false;await pressRouteButton(f,failed,'保存并切换');
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);
  assert.equal(f.ctx.powerUserSettings.persona_description,'无身份注册表的心愿草稿');
  assert.deepEqual(f.w.Tisya.configuration.read().story.play.choices.W,['W00','W07']);
  assert.equal(f.w.Tisya.configuration.read().story.userMode,'ensemble');
  page=await openIdentityFromSettings(f);assert.equal(page.querySelector('[data-identity-wish]').value,'无身份注册表的心愿草稿');
  assert.equal(page.querySelector('[data-avatar-mode]').value,'ensemble');assert.equal(f.bookWrites(),0);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});


async function bindMatrixPhoneFixture(f){
  await f.w.Tisya.matrix.ensureDatabase();const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'pet-life-fixture',schema:PHONE_DATABASE_SCHEMAS,changes:[
   {tableId:'T_STATIC_WORLDS',recordId:'tisya-world-ui',values:{name:'UI世界'}},
   {tableId:'T_CHAR_DOSSIER',recordId:'ui-person',values:{name:'界面角色',manifest:'角色介绍。'}},
   {tableId:'T_SYS_ENTITIES',recordId:'ui-person',values:{kind:'character',origin_record_ref:'origin-ui-person'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'origin-ui-person',values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'ui-person',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'ui-person',reference_kind:'record',resolution_status:'resolved'}},
   {tableId:'T_STATIC_ITEMS_SKILLS',recordId:'ui-currency',values:{name:'星币',category:'currency'}},
   {tableId:'T_DYN_CURRENCY_BALANCES',recordId:'cash',values:{owner_ref:'ui-person',currency_ref:'ui-currency',balance:123.45}},
   {tableId:'X_PHONE_WORLD_CONFIG',recordId:'ui-world-phone',values:{world_ref:'tisya-world-ui',apps:['wallet','album'],currency_ref:'ui-currency'}}
  ]});
  const config=f.w.Tisya.configuration.read();config.story.userMode='bound';config.story.userBinding={database:true,entityId:'ui-person',dossierId:'ui-person'};config.story.phoneWorld={database:true,worldId:'tisya-world-ui'};await f.w.Tisya.configuration.save(config);
}

test('pet life entry initializes the selected Matrix profile in the original phone frame',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);
  assert.equal(f.w.phoneOptions.getLifeDesktop().apps[0].id,'home');
  assert.equal(f.w.phoneOptions.onOpenApp('life:wallet'),true);await f.w.happyDOM.whenAsyncComplete();
  // The production Matrix bridge uses IndexedDB tasks outside Happy DOM's scheduler.
  for(let i=0;i<300&&!d.querySelector('#tisya-phone-host-slot iframe')&&!f.errors.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
  const frame=d.querySelector('#tisya-phone-host-slot iframe');assert.ok(frame,JSON.stringify(f.errors));assert.equal(new URL(frame.src).searchParams.get('app'),'wallet');assert.equal(new URL(frame.src).searchParams.get('chat'),chatKey(f.ctx));
  const service=await f.w.Tisya.phone.service(),life=service.readLife();assert.equal(life.state.wallet.accounts[0].balance,12345);assert.equal(life.binding.carrier.id,'a.png');assert.equal(life.binding.character.entityId,'ui-person');assert.equal(f.w.phoneOptions.getLifeDesktop().apps.length,2);const after=await f.w.Tisya.matrix.readDatabase();assert.equal(after.state.tables.T_DYN_CURRENCY_BALANCES.cash.values.balance,123.45);assert.equal(Object.keys(after.state.tables.T_DYN_CURRENCY_BALANCES).length,1);assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});


test('canonical phone history events refresh the cached phone without legacy metadata',async()=>{
 const f=await setup({mediaStorage:true});
 try{
  await bindMatrixPhoneFixture(f);const service=await f.w.Tisya.phone.service();await f.w.Tisya.phone.initializeLife();
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);
  assert.equal(service.readLife().state.wallet.accounts[0].balance,12345);
  f.ctx.chat.push({is_user:true,mes:'下一时点'});
  const db=await f.w.Tisya.matrix.readDatabase();
  await f.w.Tisya.matrix.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,operationId:'tisya-phone-later-balance',changes:[{tableId:'T_DYN_CURRENCY_BALANCES',recordId:'cash',values:{balance:100}}]});
  await service.refresh();assert.equal(service.readLife().state.wallet.accounts[0].balance,10000);
  f.ctx.chat.pop();await f.emit('deleted');
  for(let i=0;i<100&&service.readLife().state.wallet.accounts[0].balance!==12345&&!f.errors.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(service.readLife().state.wallet.accounts[0].balance,12345);
  assert.equal((await f.w.Tisya.matrix.readDatabase()).state.tables.T_DYN_CURRENCY_BALANCES.cash.values.balance,123.45);
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('automatic phone history drops only superseded reads and reconciles the latest candidate once',async()=>{
 const release=deferred(),started=deferred(),seen=[];let armed=false;
 const f=await setup({configureContext:async(_ctx,{window})=>{
  const create=window.fixture.createPhoneTurnHost;
  window.fixture.createPhoneTurnHost=options=>{
   const phone=create(options);
   return {...phone,async reconcile(){
    if(!armed)return phone.reconcile();
    seen.push(options.getContext().chat.at(-1).mes);
    if(seen.length===1){started.resolve();await release.promise;throw Object.assign(Error('过期读取'),{code:'CHAT_CHANGED'});}
    if(seen.length===3)throw Object.assign(Error('读取失败仍报告'),{code:'CHAT_CHANGED'});
   }};
  };
 }});
 try{
  armed=true;
  const select=async text=>{f.ctx.chat.at(-1).mes=text;await f.emit('swiped',0);};
  await select('第一版');await waitForShell(()=>seen.length===1,'first automatic phone read');await started.promise;
  await select('第二版');await select('第三版');release.resolve();
  await waitForShell(()=>seen.length===2,'latest automatic phone read');
  assert.deepEqual(seen,['第一版','第三版']);assert.deepEqual(unexpectedErrors(f.errors),[]);
  await select('第四版');await waitForShell(()=>f.errors.includes('读取失败仍报告'),'current history error');
  assert.deepEqual(unexpectedErrors(f.errors),['读取失败仍报告']);
 }finally{release.resolve();await f.w.happyDOM.abort();}
});

test('history events preserve the automatically bound engine without initializing absent phone rows',async()=>{
 const f=await setup();
 try{
  for(const event of ['edited','deleted','swiped','chat'])await f.emit(event);
  await new Promise(resolve=>setTimeout(resolve,30));
  const database=await f.w.Tisya.matrix.peekDatabase();assert(database);
  assert.equal(database.state.tables.X_PHONE_BINDINGS?.['tisya-phone-current'],undefined);
  assert.equal(f.ctx.chatMetadata['缇斯亚虚拟手机'],undefined);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

async function dirtySettingsForPhoneNavigation(f){
 await click(f,'menu');await click(f,'settings-app');
 const page=f.w.document.querySelector('#tisya-settings-app');
 await pressRouteButton(f,page,'回复格式');
 const body=[...page.querySelectorAll('label')].find(node=>node.textContent==='正文').querySelector('input');
 body.value='phone_navigation_draft';body.dispatchEvent(new f.w.Event('input',{bubbles:true}));
 return {page,body,before:f.w.Tisya.configuration.read()};
}

test('direct phone opening waits for the settings leave decision and cancellation keeps the draft',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,body,before}=await dirtySettingsForPhoneNavigation(f);
  const opening=f.w.Tisya.phone.open();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected,'phone must not replace settings before confirmation');
  assert.equal(d.querySelector('#tisya-phone-host-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert.equal(await opening,false);assert(page.isConnected);assert.equal(body.value,'phone_navigation_draft');
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('direct phone close waits for the settings leave decision and only hides after confirmed discard',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,before}=await dirtySettingsForPhoneNavigation(f);
  const closing=f.w.Tisya.phone.close();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected,'a Promise is not leave permission');
  await pressRouteButton(f,unsavedDialog(f),'放弃修改');
  assert.equal(await closing,true);assert.equal(d.querySelector('#tisya-settings-app'),null);
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('life setup entry retains the boolean dispatch contract while awaiting the settings leave decision',async()=>{
 const f=await setup(),d=f.w.document;
 try{
  const {page,body,before}=await dirtySettingsForPhoneNavigation(f);
  assert.equal(f.w.phoneOptions.onOpenApp('life:setup'),true);
  await f.w.happyDOM.whenAsyncComplete();assert(page.isConnected);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-embedded-config.tisya-matrix-identity'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');
  assert(page.isConnected);assert.equal(body.value,'phone_navigation_draft');
  assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

function editExtensionField(f,selector,value){
 const node=f.w.document.querySelector('#tisya-story-resources '+selector);assert(node,`missing presentation field: ${selector}`);
 if(node.type==='checkbox')node.checked=value;else node.value=value;
 node.dispatchEvent(new f.w.Event('input',{bubbles:true}));return node;
}

test('identity production route owns presentation fields in its scroll region and saves both through one footer',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);let page=await openIdentityFromSettings(f);
  const content=page.querySelector('.tisya-identity-content'),presentation=d.querySelector('#tisya-story-resources');
  assert(content.contains(presentation),'all same-page fields must scroll above the common footer');
  assert.equal(page.querySelectorAll('.tisya-settings-actions').length,1);
  assert.deepEqual([...page.querySelectorAll('button')].filter(node=>node.textContent==='保存').map(node=>node.textContent),['保存']);
  editIdentityField(f,'[data-identity-wish]','同时保存论坛偏好的心愿');
  editExtensionField(f,'[data-extension-count]','3');editExtensionField(f,'[data-extension-enabled]',true);
  const before=await f.w.Tisya.matrix.readDatabase();assert.equal(Object.keys(before.state.tables[EXTENSION_PREFERENCE_TABLE]??{}).length,0);
  await pressRouteButton(f,page,'保存');
  assert.equal(page.querySelector('[role=alert]'),null,page.querySelector('[role=alert]')?.textContent);
  assert.equal(f.ctx.powerUserSettings.persona_descriptions['tisya-native-a'].description,'同时保存论坛偏好的心愿');
  const rows=Object.values((await f.w.Tisya.matrix.readDatabase()).state.tables[EXTENSION_PREFERENCE_TABLE]);
  assert.equal(rows.length,1);assert.equal(rows[0].values.generate_count,3);assert.equal(rows[0].values.enabled,true);
  assert.equal(rows[0].values.owner_ref,'ui-person');assert.equal(rows[0].values.world_ref,'tisya-world-ui');
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);page=await openIdentityFromSettings(f);
  assert.equal(page.querySelector('[data-extension-count]').value,'3');assert.equal(page.querySelector('[data-extension-enabled]').checked,true);
  assert.equal(page.querySelector('[data-identity-wish]').value,'同时保存论坛偏好的心愿');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('presentation-only edits participate in the identity route leave prompt and common cancel without writing',async()=>{
 const f=await setupIdentityRoute(),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);const page=await openIdentityFromSettings(f),before=await f.w.Tisya.matrix.readDatabase();
  editExtensionField(f,'[data-extension-count]','9');
  const opening=f.w.Tisya.phone.open();await f.w.happyDOM.whenAsyncComplete();
  assert(page.isConnected);assert.equal(d.querySelector('#tisya-phone-host-slot'),null);
  await pressRouteButton(f,unsavedDialog(f),'继续编辑');assert.equal(await opening,false);
  assert.equal(page.querySelector('[data-extension-count]').value,'9');
  await pressRouteButton(f,page,'取消修改');
  assert.equal(page.querySelector('[data-extension-count]').value,'');
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),before);
  d.querySelector('.tisya-world-drawer .tisya-world-panel>header>button').click();await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelectorAll('.tisya-unsaved-prompt').length,0);assert.equal(d.querySelector('.tisya-world-drawer .tisya-world-panel').hidden,true);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});


test('message display check stays read-only while generation runs and copies only diagnostic facts',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  const source=d.querySelector('#chat .mes_text');
  source.innerHTML='<div class="TH-render"><pre><code>PRIVATE_CARD_SOURCE</code></pre><div class="TH-collapse-code-block-button">显示前端代码块</div></div>';
  f.ctx.chat[0].mes='PRIVATE_CHAT_TEXT';
  const sourceBefore=source.outerHTML,chatBefore=structuredClone(f.ctx.chat),databaseBefore=await f.w.Tisya.matrix.readDatabase();
  let copied;Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text;}});
  f.setGenerating(true);await click(f,'more');await click(f,'msg-display-check');
  await waitForShell(()=>JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent).archiveLinkInspection.schema==='tisya.archive-link-diagnostic/1','archive link diagnostic completion');
  const report=JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent);
  assert.equal(report.runtime.state,'code-only');assert.equal(report.counts.codeToggles,1);
  assert.equal(report.version,layout.VERSION);assert.equal(report.runtime.activeIframeCount,0);
  assert.equal(report.archiveLinkInspection.schema,'tisya.archive-link-diagnostic/1',JSON.stringify(f.errors));assert.equal(report.archiveLinkInspection.available,true);assert.equal(report.archiveLinkInspection.message.uidPresent,true);assert.equal(report.archiveLinkInspection.identity.sourceReady,true);
  await click(f,'msg-display-check-copy');assert.deepEqual(JSON.parse(copied),report);
  assert.doesNotMatch(copied,/PRIVATE_CARD_SOURCE|PRIVATE_CHAT_TEXT/);
  assert.equal(source.outerHTML,sourceBefore);assert.deepEqual(f.ctx.chat,chatBefore);
  assert.deepEqual(await f.w.Tisya.matrix.readDatabase(),databaseBefore);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('a late runtime inspection cannot overwrite a newer sheet or copy an old message report',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRuntimeDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');
  d.querySelector('[data-tisya-action="msg-display-check"]').click();
  await Promise.resolve();
  assert.equal(started,true);
  assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();
  await click(f,'more');
  finish({status:'unavailable'});
  await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);
  assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});

test('changing the selected candidate during runtime inspection invalidates the copied report',async()=>{
 let finish;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRuntimeDiagnostic=async()=>waiting;
 }}),d=f.w.document;
 try{
  await click(f,'more');
  d.querySelector('[data-tisya-action="msg-display-check"]').click();
  await Promise.resolve();
  f.ctx.chat[0].mes='另一个候选';
  finish({status:'unavailable'});
  await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('.tisya-sheet').textContent.includes('消息或聊天已变化'),'stale runtime diagnostic invalidation');
  assert.match(d.querySelector('.tisya-sheet').textContent,/消息或聊天已变化/);
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);
  assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});


test('display checks separate host regex permission counts without exposing or running rules',async()=>{
 const calls=[];
 const rule={disabled:false,markdownOnly:true,placement:[2],scriptName:'PRIVATE_RULE_NAME',findRegex:'PRIVATE_PATTERN',replaceString:'PRIVATE_REPLACEMENT'};
 const f=await setup({configureContext:async(ctx,{window})=>{
  ctx.extensionSettings.disabledExtensions=[];
  window.fixture.getRegexScripts=options=>{calls.push(options.allowedOnly);return options.allowedOnly?[]:[rule];};
 }}),d=f.w.document;
 try{
  const before=d.querySelector('#chat .mes_text').outerHTML,chat=structuredClone(f.ctx.chat);
  calls.length=0;await click(f,'more');await click(f,'msg-display-check');
  await waitForShell(()=>JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent).archiveLinkInspection.schema==='tisya.archive-link-diagnostic/1','archive and regex diagnostic completion');
  const report=JSON.parse(d.querySelector('#tisya-render-diagnostic').textContent),regex=report.regexInspection;
  assert.equal(regex.schema,'tisya.native-regex-diagnostic/1');
  assert.equal(regex.context.regexExtensionDisabled.value,false);
  assert.equal(regex.hostRules.allowedOnly.all.total,0);
  assert.equal(regex.hostRules.all.all.total,1);
  assert.equal(regex.hostRules.all.all.metadataEligible.true,1);
  assert.equal(regex.boundaries.regexExecuted,false);assert.equal(regex.boundaries.pipelineRefreshed,false);
  assert.ok(calls.includes(true));assert.ok(calls.includes(false));
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_RULE_NAME|PRIVATE_PATTERN|PRIVATE_REPLACEMENT/);
  assert.equal(d.querySelector('#chat .mes_text').outerHTML,before);assert.deepEqual(f.ctx.chat,chat);
  assert.equal(f.generated.length,0);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('a late regex inspection cannot reopen a closed diagnostic or enable a stale copy',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectNativeRegexDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  assert.equal(started,true);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();await click(f,'more');
  finish({status:'unavailable'});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({status:'unavailable'});await f.w.happyDOM.abort();}
});


test('a late archive link inspection cannot reopen a closed diagnostic or enable a stale copy',async()=>{
 let finish,started=false;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectArchiveLinkDiagnostic=async()=>{started=true;return waiting;};
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  assert.equal(started,true);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]').disabled,true);
  d.querySelector('[data-tisya-action="close"]').click();await click(f,'more');
  finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('.tisya-sheet h2').textContent,'消息操作');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('changing the selected candidate during archive link inspection invalidates the copied report',async()=>{
 let finish;
 const waiting=new Promise(resolve=>{finish=resolve;});
 const f=await setup({configureContext:async(_,{window})=>{
  window.fixture.collectArchiveLinkDiagnostic=async()=>waiting;
 }}),d=f.w.document;
 try{
  await click(f,'more');d.querySelector('[data-tisya-action="msg-display-check"]').click();await Promise.resolve();
  f.ctx.chat[0].mes='另一个候选';finish({available:false});await f.w.happyDOM.whenAsyncComplete();
  await waitForShell(()=>d.querySelector('.tisya-sheet').textContent.includes('消息或聊天已变化'),'stale archive diagnostic invalidation');
  assert.match(d.querySelector('.tisya-sheet').textContent,/消息或聊天已变化/);
  assert.equal(d.querySelector('#tisya-render-diagnostic'),null);assert.equal(d.querySelector('[data-tisya-action="msg-display-check-copy"]'),null);
  assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{finish({available:false});await f.w.happyDOM.abort();}
});

test('production workshop API preflights a declarative option without writing configuration',async()=>{
 const f=await setup();try{
  const before=f.w.Tisya.configuration.read(),check=await f.w.Tisya.workshop.preflight({format:'tisya.workshop-pack/1',manifest:{id:'studio.shell',version:'1.0.0',name:'合成扩展',host_range:'>=0.2.0 <1.0.0',capabilities:['preference.option']},entries:{text:'合成选项正文'},contributions:[{id:'option',point:'preference.option',target:'N02',data:{name:'合成选项',text_ref:'entry:text'}}]});
  assert.equal(check.contributions[0].record.kind,'custom');assert.equal(check.enabled,false);assert.deepEqual(f.w.Tisya.configuration.read(),before);assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('saved day surface is applied after the other startup appearance refreshes',async()=>{
 const f=await setup({configureContext:ctx=>{ctx.extensionSettings.缇斯亚界面={联系人分组:{},界面夜间模式:false,正文背景:{color:'#03170f',opacity:.84}};}}),root=f.w.document.documentElement;
 assert.equal(root.dataset.tisyaTheme,'day');assert.equal(root.style.getPropertyValue('--tisya-surface-fill'),'rgba(213,211,202,0.84)');assert.equal(root.style.getPropertyValue('--tisya-reading-fill'),'rgba(213,211,202,0.84)');assert.equal(root.style.getPropertyValue('--tisya-ink'),'#23372f');assert.deepEqual(unexpectedErrors(f.errors),[]);
});

test('worldline settings save drives journey NPC status without replacing user identity',async()=>{
 const f=await setup({mediaStorage:true,realMessages:true,configureContext:async(ctx,{window})=>{ctx.chat[0].mes=replyFixture();window.document.querySelector('#chat .mes_text').textContent=ctx.chat[0].mes;}}),d=f.w.document;try{
  const db=await f.w.Tisya.matrix.readDatabase();await f.w.Tisya.matrix.commitDatabase({operationId:'worldline-e2e-cast',expectedRevision:db.revision,contextKey:db.contextKey,changes:['user','npc'].flatMap(id=>[
   {tableId:'T_CHAR_DOSSIER',recordId:'dossier-'+id,values:{name:id==='user'?'合成用户':'关注角色',age_raw:'age-'+id,life_stage:'青年'}},
   {tableId:'M_FIELD_REFERENCES',recordId:'origin-'+id,values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier-'+id,reference_kind:'record',resolution_status:'resolved'}},
   {tableId:'M_QUANTITIES',recordId:'age-'+id,values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'dossier-'+id,owner_field:'age_raw',value:id==='npc'?19:22,quantity_mode:'exact',value_state:'known'}},
   {tableId:'T_SYS_ENTITIES',recordId:id,values:{kind:'character',origin_record_ref:'origin-'+id}}
  ]),source:{kind:'synthetic-worldline'}});await f.w.Tisya.mediaAtlas.refresh(true);
  await click(f,'menu');await click(f,'settings-app');await f.w.configurationPanel.ready;const root=d.querySelector('#tisya-settings-app');await pressRouteButton(f,root,'世界与角色配置');
  await waitForShell(()=>root.querySelector('select[aria-label="当前互动对象（可为 NPC）"]')?.options.length>=3,'worldline cast options');
  const user=root.querySelector('select[aria-label="当前用户实体（身份）"]'),target=root.querySelector('select[aria-label="当前互动对象（可为 NPC）"]');user.value='user';user.dispatchEvent(new f.w.Event('change'));target.value='npc';target.dispatchEvent(new f.w.Event('change'));
  const profile=root.querySelector('.worldline-json-field');profile.value=JSON.stringify([{id:'age',label:'关注对象年龄',source:'interaction',field:'age',type:'number'}]);profile.dispatchEvent(new f.w.Event('input'));
  [...root.querySelectorAll('.tisya-matrix-footer-actions button')].find(x=>x.textContent==='保存更改').click();await f.w.happyDOM.whenAsyncComplete();let saved;
  for(let i=0;i<100;i++){saved=await f.w.Tisya.worldline.read();if(saved.interaction_target_ref==='npc')break;await new Promise(resolve=>setTimeout(resolve,20));}
  assert.equal(saved.user_ref,'user');assert.equal(saved.interaction_target_ref,'npc');assert.equal(saved.status_profile.sections[0].fields[0].source,'interaction');
  await click(f,'chat');await waitForShell(()=>d.querySelector('.tisya-message-visual'),'message visual after settings');const visual=d.querySelector('.tisya-message-visual'),shadow=visual.shadowRoot;shadow.querySelector('[data-orb="world"]').click();
  await waitForShell(()=>[...shadow.querySelectorAll('.js-value')].some(n=>n.textContent==='19'),'journey NPC age from saved worldline');
  const plan=f.w.Tisya.initialization.plan({config:saved,bundle:await f.w.Tisya.matrix.readDatabase(),userMode:'existing',originRef:{entityId:'user'}});assert.equal(plan.interaction_target_ref,'npc');assert.equal(saved.user_ref,'user');assert.deepEqual(unexpectedErrors(f.errors),[]);
 }finally{await f.w.happyDOM.abort();}
});

test('production bookmark from chat long press persists and jumps from reader to the selected paragraph',async()=>{
 const f=await setup({configureContext(ctx){ctx.chat[0].mes='第一段\n\n第二段';}}),d=f.w.document;
 try{
  const node=d.querySelector('#chat .mes_text');
  node.innerHTML='<p>第一段</p><p>第二段</p>';
  node.lastElementChild.dispatchEvent(new f.w.PointerEvent('pointerdown',{bubbles:true,composed:true,button:0,pointerId:1,isPrimary:true,clientX:80,clientY:120}));
  await waitForShell(()=>d.querySelector('[aria-label="选段收藏"]'),'bookmark action');
  d.querySelector('[aria-label="选段收藏"]').click();
  await waitForShell(()=>d.querySelector('[aria-label="收藏所选段落"]'),'selection');
  d.querySelector('[aria-label="收藏所选段落"]').click();
  await waitForShell(()=>d.querySelector('.tisya-reader-excerpt')||unexpectedErrors(f.errors).length,'bookmark saved');
  assert.deepEqual(unexpectedErrors(f.errors),[]);
  assert.equal(d.querySelector('.tisya-reader-excerpt').textContent,'第二段');
  d.querySelector('.tisya-reader-link').click();
  await waitForShell(()=>d.querySelector('.tisya-reader-body'),'return to original');
  assert.equal(d.querySelector('.tisya-reader-located > div')?.textContent.trim(),'第二段');
  assert.equal(f.ctx.chat[0].mes,'第一段\n\n第二段');
 }finally{await f.w.happyDOM.abort();}
});

test('ordinary start locks mounted tools without rewriting the completed reply',async()=>{
 const f=await setup(),doc=f.w.document,row=doc.querySelector('#chat .mes'),controls=row.querySelector('.tisya-actions');
 const button=controls.querySelector('[data-tisya-action="regen"]'),native=row.querySelector('.mes_text');
 const original=native.innerHTML;
 f.setGenerating(true);f.handlers['generation-start']('normal',{},false);await f.w.happyDOM.whenAsyncComplete();
 assert.equal(button.disabled,true);assert.equal(controls.isConnected,true);
 assert.equal(row.querySelector('.mes_text'),native);assert.equal(native.innerHTML,original);
 const changes=[];const observer=new f.w.MutationObserver(events=>changes.push(...events));
 observer.observe(controls,{attributes:true,subtree:true});
 f.handlers['generation-start']('normal',{},false);await f.w.happyDOM.whenAsyncComplete();observer.disconnect();
 assert.equal(changes.length,0);
 f.setGenerating(false);f.handlers['generation-end']();await f.w.happyDOM.whenAsyncComplete();
 assert.equal(button.disabled,false);f.w.happyDOM.abort();
});

test('phone desk enters from pet and archives actual selected identities without changing the chat or narrative forms',async()=>{
 const f=await setup({mediaStorage:true}),d=f.w.document;
 try{
  await bindMatrixPhoneFixture(f);const before=structuredClone(f.ctx.chat.map(m=>m.mes));
  assert.equal(f.w.phoneOptions.onOpenApp('life:desk'),true);
  await waitForShell(()=>d.querySelector('#tisya-phone-desk')?.shadowRoot,'phone desktop');
  const desk=d.querySelector('#tisya-phone-desk').shadowRoot;
  const click=async name=>{
   const item=[...desk.querySelectorAll('button')].find(n=>n.textContent===name);
   assert.ok(item,'missing '+name+' '+desk.querySelector('main').textContent.slice(-200));item.click();
   await waitForShell(()=>!desk.querySelector('main').hasAttribute('aria-busy'),name);
  };
  await click('通讯录');assert.match(desk.querySelector('main').textContent,/UI世界/);
  await click('初始化填表');assert.match(desk.querySelector('main').textContent,/本人/);
  await click('确认入档');assert.match(desk.querySelector('output').textContent,/已更新/);
  const db=await f.w.Tisya.matrix.readDatabase();
  assert.ok(Object.values(db.state.tables.X_PHONE_DIRECTORY).some(r=>r.values.name==='界面角色'));
  assert.equal(db.state.tables.T_CHAR_DOSSIER['ui-person'].values.manifest,'角色介绍。');
  assert.deepEqual(f.ctx.chat.map(m=>m.mes),before);
  await f.emit('chat');assert.equal(d.querySelector('#tisya-phone-desk'),null);
 }finally{await f.w.happyDOM.abort()}
});

test('phone deferred SMS reaches the actual final payload once, without changing the final instruction',async()=>{
 const f=await setup({nativePresets:true,configureContext:c=>{c.characters[c.characterId].avatar='port.png';c.characters[c.characterId].name='阿青'}});
 try{
  const desk=f.w.eval('deskService()');
  const id=desk.catalog.contacts[0].key;
  await desk.defer('builtin/sms',id,'渡口见_CANARY','main');
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'去渡口。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'去渡口。'}]);
  await f.emit('payload',payload);
  assert.equal(payload.messages.filter(x=>x.content.includes('渡口见_CANARY')).length,1);
  assert.equal(payload.messages.filter(x=>x.content.includes('[手机随正文]')).length,1);
  assert.doesNotMatch(payload.messages.at(-1).content,/渡口见_CANARY|handset/);
  f.ctx.chat.push({is_user:false,mes:'<reply><body>1 潮水退去。</body><extra><handset><sms>明天见。</sms></handset><cells/></extra><archive/><actions/></reply>'});
  await f.emit('generation-end');
  const host=f.w.Tisya.matrix;
  const list=await host.listTurnReviews();
  const pending=list.reviews.findLast(r=>r.status==='pending');
  assert.ok(pending);
  assert.equal((await desk.messages('builtin/sms',id)).rows.length,1);
  const result=await host.confirmTurn({...pending,contextKey:list.contextKey,expectedRevision:list.revision});
  assert.equal(result.status,'confirmed');
  await f.w.happyDOM.whenAsyncComplete();
  let rows;
  for(let i=0;i<8;i++){
   rows=(await desk.messages('builtin/sms',id)).rows;
   if(rows.length>1)break;
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(rows.at(-1).text,'明天见。');
 }finally{await f.w.happyDOM.abort()}
});

test('phone automation fires one selected batch and one planner after review and never during native preparation',async()=>{
 const f=await setup({nativePresets:true,configureContext:c=>{c.characters[c.characterId].avatar='port.png';c.characters[c.characterId].name='阿青'}});
 try{
  const calls=[],config=f.w.configurationHost;
  config.connections=()=>[{id:'profile:port'},{id:'profile:plan'}];
  config.phoneRequest=async({route,messages})=>{
   calls.push(route.connection);
   assert.equal(messages.length,23);
   if(route.connection==='profile:port')return '<reply><handset><sms>潮退了，来吧。</sms></handset></reply>';
   assert.doesNotMatch(JSON.stringify(messages),/SEALED_CANARY/);
   return '<reply><plan>{"主线":"航线","章节":[{"章名":"初航","目标":"取票","分拍":["候船","出发"],"高潮":"风暴","转向":"返航"}],"伏笔":[],"人物":[],"局势":"PLAN_PRIVATE","引导":"门前有一把伞。"}</plan></reply>';
  };
  const desk=f.w.eval('deskService()'),id=desk.catalog.contacts[0].key;
  await desk.saveRoute('profile:port','');
  const {options,token}=await desk.companion.preferences();
  await desk.companion.configure({...options,every:1,planEvery:1,guide:true,intent:'寻找航线',planner:{connection:'profile:plan',model:''}},token);
  await desk.defer('builtin/sms',id,'SEALED_CANARY','aux');
  await f.emit('before','normal',{},false);f.ctx.chat.push({is_user:true,mes:'我在等船。'});
  const payload=await nativeMatrixPayload(f,[{role:'user',content:'我在等船。'}]);await f.emit('payload',payload);
  assert.doesNotMatch(JSON.stringify(payload.messages),/SEALED_CANARY/);
  f.ctx.chat.push({is_user:false,mes:'<reply><body>1 潮退了。</body><extra><cells/></extra><archive/><actions/></reply>'});
  await f.emit('generation-end');
  const host=f.w.Tisya.matrix,list=await host.listTurnReviews(),pending=list.reviews.findLast(r=>r.status==='pending');
  assert.deepEqual(calls,[]);assert.ok(pending);
  await host.confirmTurn({...pending,contextKey:list.contextKey,expectedRevision:list.revision});
  await waitForShell(()=>calls.length===2,'both requests');
  await f.w.happyDOM.whenAsyncComplete();
  let status;
  for(let i=0;i<10;i++){
   status=await desk.companion.preferences();if(status.plan)break;
   await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(status.plan?.主线,'航线');
  assert.equal(status.queue,0);
  assert.deepEqual(calls,['profile:port','profile:plan']);
  await f.emit('before','normal',{},false);
  f.ctx.chat.push({is_user:true,mes:'等雨停。'});
  const next=await nativeMatrixPayload(f,[{role:'user',content:'等雨停。'}]);await f.emit('payload',next);
  const all=JSON.stringify(next.messages);
  assert.match(all,/门前有一把伞/);assert.doesNotMatch(all,/PLAN_PRIVATE|SEALED_CANARY/);
  await f.emit('generation-end');assert.equal(calls.length,2);
 }finally{await f.w.happyDOM.abort()}
});

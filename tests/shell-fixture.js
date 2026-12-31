// Run the whole simulated host with node --test --test-concurrency=2 tests/shell*.test.js.
// Keep the suites in separate files so Node releases each group's windows and Matrix data on exit.
import {createEffectRuntime} from '../engine/effect-runtime.mjs';
import {stableId} from '../engine/common.mjs';
import {companionKey,companionRecord} from '../engine/companion-policy.mjs';
import {envelope} from '../engine/reply.mjs';
import {createHealth,healthText,createRefreshActions} from '../runtime-health.js';
import {phoneIndicator,createPhoneWorkspace,templateDelivery} from '../engine/phone-workspace.mjs';
import {mountPhoneDesk,phoneSurface} from '../phone-desk.js';
import {phonePersona} from '../engine/phone-prompt.mjs';
import {createJourneyMailSource} from '../journey-mail-source.js';
import {createJourneyMailService,mailExtensionSettings} from '../engine/journey-mail-store.mjs';
import {createJourneyMailTurn,acceptedJourneyMail} from '../journey-mail-turn.js';
import {readJourneyEnvelope} from '../engine/journey-mail-receipt.mjs';
import {mountHeartHost} from '../engine/heart-host.mjs';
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
import {createWorldlineConfigService,readWorldlineConfig,worldlineRoleConditions,DEFAULT_EXTRA_PLACEMENT} from '../engine/worldline-config.mjs';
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
import {mountObjectTypes} from '../engine/object-types-ui.mjs';
import {mountRecordMacros} from '../engine/record-macro-ui.mjs';
import {mountBookTables} from '../engine/book-tables-ui.mjs';
import {mountArchiveShelf} from '../engine/archive-shelf-ui.mjs';
import {planChatArchiveCleanup,deleteChatArchiveBooks} from '../engine/archive-lifecycle.mjs';
import {copyArchiveRecordToGlobal} from '../engine/archive-record-projector.mjs';
import {characterWorld,extensionWorld} from '../engine/extension-world.mjs';
import {audienceScope,createExtensionSources} from '../engine/extension-sources.mjs';
import {sourceEvidence} from '../engine/extension-generation.mjs';
import {sourceBookPicker} from '../engine/extension-source-book.mjs';
import {mountExtensionSources} from '../extension-source-settings.js';
import {mountWorldDrawer} from '../engine/world-drawer.mjs';
import {createMatrixAtlas} from '../tables/matrix-atlas.js';
import {journeyWorldName,projectJourneyStatus} from '../engine/journey-status.mjs';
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
Object.assign(w.fixture,{createHealth,healthText,createRefreshActions,templateDelivery,stableId,phoneIndicator,companionKey,companionRecord,envelope,mountPhoneDesk,phoneSurface,phonePersona,createPhoneWorkspace,createNativeSourceLayers,...loadNativeHost({substitute:expand}),hostNative:{reloadCurrentChat:async()=>{}}});
 Object.assign(w.fixture,{mountObjectTypes,mountRecordMacros,mountArchiveShelf,mountBookTables,mountHeartHost,paragraphQuoteReport,anchorDisplayDiagnostic,thoughtEvidenceNote,historyNoticeText,readingMessage,readingProjection,savedThoughtEvidence,readingLibrary,createJourneyMailSource,createJourneyMailService,mailExtensionSettings,createJourneyMailTurn,acceptedJourneyMail,readJourneyEnvelope,mountJourneyMailbox,mountControlTapFeedback,DEFAULT_EXTRA_PLACEMENT,createWorldlineConfigService,readWorldlineConfig,worldlineRoleConditions,journeyWorldName,projectJourneyStatus,applyWorldTheme,worldThemeVariant,createInitializationService,createWorldlineWorkspace,createWorldlinePanelRuntime,createPanelRendererRegistry,createWorldlineMatrixReader,resolveWorldlineRole,ensureWorldlineSchemas,registerBuiltinWorldlinePanelRenderers,mountWorldlineBindingEditor,stageWorldlineWorldbooks,createWorldlineStoryRuntime,syncWorldlineEffects,stageWorldlineGit,listWorldlineOpenings,planChatArchiveCleanup,deleteChatArchiveBooks,copyArchiveRecordToGlobal,characterWorld,extensionWorld,audienceScope,createExtensionSources,sourceEvidence,sourceBookPicker,mountExtensionSources,mountWorldDrawer,createMatrixAtlas,
  createMediaCache:()=>({ready:Promise.resolve(),cached:()=>'',load:async()=>null,readBytes:async()=>null,download:async()=>({}),clear:async()=>({removed:0}),report:async()=>({files:0,bytes:0,pending:0}),dispose(){}}),
  createAudioController:()=>({settings:()=>({bgmVolume:.5,ambVolume:.3,sfxVolume:.4}),state:()=>({playing:false,status:'idle'}),report:()=>({}),position:()=>({current:0,duration:0}),subscribe:()=>()=>{},play:async()=>{},pause:()=>{},resume:async()=>{},stop:()=>{},unlock:async()=>{},sfx:async()=>{},setVolume:()=>{},setEnabled:()=>{},setLoopMode:()=>{},seek:()=>{},dispose(){}}),
  createEffectRuntime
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
let code=await readFile(new URL('../index.js',import.meta.url),'utf8');code=code.replaceAll('import.meta.url',JSON.stringify('http://localhost/scripts/extensions/third-party/tisya-tavern/index.js')).replace(/^import \{([^}]+)\} from '[^']+';/gm,(_,names)=>{const ids=names.split(',').map(name=>name.trim());if(nativeIdentity&&ids.includes('user_avatar'))return `let user_avatar=window.fixture.user_avatar;const initUserAvatar=id=>{window.fixture.initUserAvatar(id);user_avatar=window.fixture.user_avatar;};const {${ids.filter(name=>!['user_avatar','initUserAvatar'].includes(name)).join(',')}}=window.fixture;`;return `const {${names.replace(/\b([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)\b/g,'$1:$2')}}=window.fixture;`;}).replace(/^import \* as ([A-Za-z_$][\w$]*) from '[^']+';/gm,(_,name)=>`const ${name}=window.fixture.${name};`).replace('export function registerChatSurface','function registerChatSurface').replace('return Promise.allSettled([activation,builtinBooks.update({cached:true})])','window.__testStartupTasks=[activation,builtinBooks.update({cached:true})];return Promise.allSettled(window.__testStartupTasks)');
const openingHook='void opening.ready.catch(cause=>{';
if(!code.includes(openingHook))throw Error('Missing CHAT_CHANGED reconciliation promise in shell fixture');
code=code.replace(openingHook,'window.__testLastChatTask=opening.ready.catch(cause=>{');
w.eval(code);await handlers.ready();if(emitInitialChat&&chatLoaded&&ctx.chatId)await handlers.chat();if(settle){await waitForShell(()=>w.__testStartupTasks,'background startup task handles');await Promise.allSettled(w.__testStartupTasks);if(w.__testLastChatTask)await w.__testLastChatTask;await w.happyDOM.whenAsyncComplete();if(ctx.chatId&&ctx.chatMetadata.integrity)await waitForShell(()=>ctx.chatMetadata.tisya_engine?.enabled===true||errors.some(error=>!error.includes('当前宿主不支持逐条显示缓存')),'initial post-paint chat activation');}return {w,ctx,errors,generated,handlers,presetHost,nativeBooks,matrixStorage,expand,macros,emit:async(e,...args)=>{for(const fn of [...(listeners.get(e)??[])])await fn(...args);},formatCalls,setGenerating:v=>generating=v};}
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

function addHistory(f){
 f.ctx.chat=[{mes:'第一条',is_user:false},{mes:'用户第二条',is_user:true},{mes:'最后条',is_user:false}];
 f.w.document.querySelector('.mes_text').textContent='第一条';
 const log=[];f.ctx.deleteMessage=async id=>{log.push('delete:'+id);f.ctx.chat.splice(id,1);};f.ctx.saveChat=async()=>{log.push('save');};
 return log;
}
async function openActions(f){
 f.ctx.chat[0].mes=replyFixture();f.handlers.updated();
 const find=()=>f.w.document.querySelector('#chat .tisya-message-visual')?.shadowRoot?.querySelector('button.action');
 await waitForShell(find,'live actions');
 return find();
}
function deferred(){let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};}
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
function unsavedDialog(f){const dialogs=f.w.document.querySelectorAll('[role="dialog"][aria-label="保存未完成的修改"]');assert.equal(dialogs.length,1,'one attempted navigation must have one decision');return dialogs[0];}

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

export {setup, selectFixtureChat, waitForShell, waitForFormatQuiet, unexpectedErrors, nativeMatrixPayload, click, addHistory, openActions, deferred, routeButton, settleIdentityRoute, pressRouteButton, unsavedDialog, bindMatrixPhoneFixture};

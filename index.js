import {paragraphQuoteReport} from './engine/paragraph-quotes.mjs';
import {mountControlTapFeedback} from './control-tap-feedback.js';
import {dialogueBlocks} from './prose-dialogue.js';
import {createNativeChatArchiveBooks} from './engine/chat-archive-book.mjs';
import {mountTurnReview} from './engine/turn-review-ui.mjs';
import {revealPhoneOrigin} from './phone-origin-navigation.mjs';
import {streamingMessageSource} from './streaming-message.js';
import {createPhoneService,phoneSnapshot} from './phone-core.mjs';
import {createPhoneDatabaseStorage,readPhoneDatabaseProfile,decodePhoneDatabase} from './engine/phone-database.mjs';
import {createNativeBuiltinBooks} from './engine/builtin-book-host.mjs';
import {createMatrixCreator} from './engine/creation.mjs';
import {characterWorld,extensionWorld} from './engine/extension-world.mjs';
import {audienceScope} from './engine/extension-sources.mjs';
import {createBookGateway} from './tables/books.js';
import {createConditionService} from './tables/condition-service.js';
import {createExtensionPresentationService} from './extension-host.mjs';
import {createForumInteractions} from './engine/forum-interactions.mjs';
import {createExtensionSources} from './engine/extension-sources.mjs';
import {sourceEvidence} from './engine/extension-generation.mjs';
import {sourceBookPicker} from './engine/extension-source-book.mjs';
import {mountExtensionSources} from './extension-source-settings.js';
import {mountDanmakuReplay} from './danmaku-replay.js';
import {mountForumInteractions} from './forum-interactions.js';
import {mountExtensionPreferences} from './extension-preferences-ui.mjs';
import {createPhonePresentationMedia} from './phone-life/presentation-media.mjs';
import * as worldInfoNative from '/scripts/world-info.js';
import {createPhoneTurnHost} from './phone-turn-host.js';
import {chatKey as phoneChatKey} from './engine/controller.mjs';
import {finishMatrixGeneration} from './engine/lifecycle.mjs';
import {mountGenerationIdleGuard} from './generation-idle-guard.js';
import {createMatrixHost} from './engine/host.mjs';
import {createNativeSourceLayers} from './engine/native-source-layers.mjs';
import {PromptManager} from '/scripts/PromptManager.js';
import {shouldWIAddPrompt} from '/scripts/authors-note.js';
import {createDefaultActivation} from './default-activation.js';
import {describeChatMetadataFailure} from './chat-persistence-error.js';
import {matrixConfigurationService,mountMatrixConfiguration} from './engine/ui.mjs';
import {createWorkshopAssembler} from './engine/workshop-pack.mjs';
import {createWorkshopPackageService} from './engine/workshop-service.mjs';
import {createNativePluginHost} from './engine/native-plugin.mjs';
import {createWorldSeedService,mountWorldSeed} from './world-seed.js';
import * as personaNative from '/scripts/personas.js';
import * as hostNative from '/script.js';
import {createNativePersonaSlotHost} from './persona-slots.js';
import {nativePanelContentProcessor} from './native-panel-source.js';
import {installNativePanelFormatting} from './native-panel-formatting.js';
import {selectChatReady,notifySelectedChatContent,chatSelectionDiagnostic,chatSelectionSummary} from './chat-selection.js';
import {createUiOperations,messageActionExclusive} from './ui-operation.js';
import {createGenerationOperations} from './generation-operation.js';
import {initializePresetConnection} from './preset-connection.js';
import {createPresetUpdateController,mountPresetUpdateControl,showPresetUpdateError} from './builtin-preset-controls.js';
import {createGlobalFonts} from './global-fonts.js';
import {mountThemeWorkbench} from './theme-workbench.js';
import {messageCardCover} from './message-cover.js';
import {createChatMediaAtlas,createMediaAssetStore} from './media-atlas.js';
import {configureRenderingMedia} from './rendering-resources.js';
import {createMediaCache} from './engine/media-cache.mjs';
import {createAudioController} from './engine/audio-controller.mjs';
import {createEffectRuntime} from './engine/effect-runtime.mjs';
import {createWorldlineConfigService,readWorldlineConfig,worldlineRoleConditions,DEFAULT_EXTRA_PLACEMENT} from './engine/worldline-config.mjs';
import {createWorldlineWorkspace} from './engine/worldline-workspace.mjs';
import {createWorldlinePanelRuntime} from './engine/worldline-panel-runtime.mjs';
import {createPanelRendererRegistry} from './engine/worldline-registries.mjs';
import {createWorldlineMatrixReader,resolveWorldlineRole} from './engine/worldline-matrix.mjs';
import {ensureWorldlineSchemas} from './engine/worldline-schema.mjs';
import {registerBuiltinWorldlinePanelRenderers} from './engine/worldline-renderers.mjs';
import {mountWorldlineBindingEditor} from './engine/worldline-binding-editor.mjs';
import {stageWorldlineWorldbooks} from './engine/worldline-worldbook.mjs';
import {applyWorldTheme,worldThemeVariant} from './engine/global-theme.mjs';
import {createWorldlineStoryRuntime,syncWorldlineEffects} from './engine/worldline-story.mjs';
import {stageWorldlineGit} from './engine/worldline-git.mjs';
import {mountObjectTypes} from './engine/object-types-ui.mjs';
import {mountRecordMacros} from './engine/record-macro-ui.mjs';
import {mountBookTables} from './engine/book-tables-ui.mjs';
import {mountArchiveShelf} from './engine/archive-shelf-ui.mjs';
import {planChatArchiveCleanup,deleteChatArchiveBooks} from './engine/archive-lifecycle.mjs';
import {copyArchiveRecordToGlobal} from './engine/archive-record-projector.mjs';
import {listWorldlineOpenings} from './engine/worldline-openings.mjs';
import {mountWorldDrawer} from './engine/world-drawer.mjs';
import {readWorldExtra} from './world-extra.js';
import {createJourneyMailSource} from './journey-mail-source.js';
import {createJourneyMailService,mailExtensionSettings} from './engine/journey-mail-store.mjs';
import {createJourneyMailTurn,acceptedJourneyMail} from './journey-mail-turn.js';
import {readJourneyEnvelope} from './engine/journey-mail-receipt.mjs';
import {mountHeartHost} from './engine/heart-host.mjs';
import {mountJourneyMailbox} from './journey-mail/view.mjs';
import {journeyWorldName,projectJourneyStatus} from './engine/journey-status.mjs';
import {createInitializationService} from './engine/initialization-service.mjs';
import {mountAssistantApp} from './assistant-app.js';
import {createIdentityService} from './user-identity-service.js';
import {mountMatrixIdentity,mountMatrixCreation,mountStoryResources} from './engine/identity-ui.mjs';
import {createStoryIdentity,storyAvatar,readProseIdentity} from './engine/identity.mjs';
import {excludeTemplateBookEntries} from './engine/template-book.mjs';
import {createWorldbookConditionGate} from './worldbook-conditions.js';
import {usesPromptTemplate} from './engine/template-dream-sources.mjs';
import {createPersonaGateway} from './tables/persona.js';
import {projectToolTurns} from '/scripts/tauritavern/tool-turn-projection.js';
import {user_avatar,initUserAvatar,setPersonaDescription,convertCharacterToPersona} from '/scripts/personas.js';
import {createCharacterGroupHost} from './character-group-host.js';
import {createWorldbookConsole} from './worldbook-console.js';
import {settingsDestinations} from './settings-navigation.js';
import {mountSettingsHome} from './settings-home.js';
import {hideFullPanels,hideAllPanels,refreshPanelFonts} from './panel-surface.js';
import {createUserEditHistory,installUserEditHistory,userRevisionMaterial,userRerollTarget} from './user-revision.js';
import {directoryState,directoryEntry,directoryToken,changeDirectory,mountDirectoryHold} from './home-directory.js';
import {deleteCharacterChatByName,closeCurrentChat} from '/script.js';
import {createChatLoadingController,mountChatLoadingSettings} from './chat-loading.js';
import {select_group_chats} from '/scripts/group-chats.js';
import {power_user,persona_description_positions} from '/scripts/power-user.js';
import {isBoundedChatSurfaceView,getThumbnailUrl} from '/script.js';
import {mountHome} from './home.js';
import {timestampToMoment,getCharaFilename} from '/scripts/utils.js';
import {resetNativePanelSources} from './native-panels.js';
import {immersiveState,immersiveSupported} from './fullscreen.js';
import {createCommunication,mountCommunication,readTurnDirection,syncTurnDirectionEditor} from './communication.js';
import {createRevisionController,candidatePosition,savedRevisionBans,makeRevision} from './revision.js';
import {startReaderCache,clearReaderCache,reconcileReaderCache} from './reader.js';
import {createGenerationVisuals} from './generation-visuals.js';
import {createMessagePreparation} from './message-preparation.js';
import {createMessageEventScheduler} from './message-event-scheduler.js';
import {createMessageCacheScheduler} from './message-cache-scheduler.js';
import {readingLibrary} from './reader-library.js';
import {mountParagraphActions,LONG_PRESS_TOOLS,longPressSlots} from './paragraph-actions.js';
import {mountRevisionEditor} from './revision-ui.js';
import {branchChat} from '/scripts/bookmarks.js';
import {createTextTransport} from './config/text-transport.js';
import {mountContextInspector} from './config/context-inspector.js';
import {interfaceSnapshot,validateInterfaceSettings} from './tables/interface-config.js';
import {createNativeConfiguration,createRegexGate} from './tables/native-config.js';
import {createTableService} from './tables/service.js';
import {mountTableApp} from './tables/app.js';
import {createNativeVectors} from './tables/vectors.js';
import {appendFileContent} from '/scripts/chats.js';
import {yaml} from '/lib.js';
import {configureReplyFormats} from './reply-formats.js';
import {GENERATION_CONTRACTS,MODE_CONTRACT,ARCHIVE_CONTRACT,validateGeneratedTask} from './config/contracts.js';
import {loadAgentSystemSettings} from '/scripts/tauritavern/agent/agent-system-settings.js';
import {createStore,register,registry,worldKey} from './config/core.js';
import {createHost,blockPayload} from './config/host.js';
import {preferNativeBeauty,createNativeBodyFormatter} from './native-beauty.js';
import {createNativeDisplayPipeline} from './native-display.js';
import {formHeadingCounts,responseNotice} from './config/main-response.js';
import {thoughtEvidenceNote} from './engine/thought-evidence.mjs';
import {readingMessage,readingProjection,savedThoughtEvidence} from './engine/reply-recovery.mjs';
import {anchorDisplayDiagnostic} from './engine/anchor-display.mjs';
import {inspectNativeRender} from './native-render-diagnostic.js';
import {collectArchiveLinkDiagnostic,archiveLinkDiagnosticSummary} from './archive-link-diagnostic.js';
import {collectNativeRuntimeDiagnostic,nativeRuntimeDiagnosticSummary} from './native-runtime-diagnostic.js';
import {collectNativeRegexDiagnostic} from './native-regex-diagnostic.js';
import {historyNoticeText} from './engine/history-notice.mjs';
import {createHealth,healthText,createRefreshActions} from './runtime-health.js';
import {pendingInspectionReport,collectInspectionReport,safeDataInspection,safeRuntimeInspection,inspectionReportSummary} from './inspection-report.js';
import {getRegexScripts,getRegexedString,RegexProvider,isScopedScriptsAllowed,allowScopedScripts,isPresetScriptsAllowed,allowPresetScripts} from '/scripts/extensions/regex/engine.js';
import {readNarrative} from './narrative-bridge.js';
import {mountSettingsApp} from './settings-app.js';
import {appearanceValues,appearanceOverrides,withAppearanceOverrides} from './appearance-settings.js';
import {loadCharacterChatPayload,loadGroupChatPayload,saveCharacterChatMetadata,saveGroupChatMetadata} from '/scripts/chat-payload-transport.js';
import {emotionCatalog,mountEmotionAtlas} from './emotion-catalog.js';
import {ACTION_MODES,executeAction} from './actions.js';
import {mountMessageAppearance,mountChatEffects} from './message-ui.js';
import {mountPet} from './pet.js';
import {mountPhoneDesk,phoneSurface} from './phone-desk.js';
import {stableId} from './engine/common.mjs';
import {companionKey,companionRecord} from './engine/companion-policy.mjs';
import {envelope as companionEnvelope} from './engine/reply.mjs';
import {createPhoneWorkspace,phoneIndicator,templateDelivery} from './engine/phone-workspace.mjs';
import {phonePersona,phonePlanningContext} from './engine/phone-prompt.mjs';
import { iconMarkup } from './icons.js';
import { mountMessageNavigation } from './navigation.js';
import {mountInputShortcuts} from './input-shortcuts.js';
import {createEditToolbarPlacement} from './edit-toolbar.js';
let inputShortcuts=null,communicationUI=null,revisionEditor=null,paragraphActions=null;
const revisionDrafts=new Map();
let editToolbarPlacement=null;
import { mountMessageReader,inspectMessage } from './reader.js';
import { mountNotebook } from './notebook.js';
import { getContext } from '/scripts/st-context.js';
import { promptManager,Message,ChatCompletion,createGenerationParameters,proxies } from '/scripts/openai.js';
import { setUserName, setExtensionPrompt, isGenerating, Generate, swipe, deleteSwipe, messageEdit, hydrateChatMessageSwipes, isMessageSwipeable, getOverswipeBehavior, messageFormatting, substituteParams, substituteParamsExtended, sendTextareaMessage, saveSettings, enqueueChatSave, persistedChatMetadata, waitForGenerationIdle } from '/script.js';
import { getAgentGenerationOptions } from '/scripts/tauritavern/agent/agent-generation-router.js';
import { hasActiveAgentRun } from '/scripts/tauritavern/agent/agent-run-controller.js';
import { capture, validate, groupContacts } from './model.js';
import { loadReadingFont } from './font.js';
import { VERSION, SECTIONS, drawerEntries, drawerPart, drawerIsOpen, chatPreview, chatTitle, mountLayout, installComposer } from './layout.js';

const KEY = '缇斯亚界面';
configureReplyFormats({yaml});
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const query = selector => document.querySelector(selector);
const iconButton = (text, action, icon, extraClass="") => `<button type="button" class="tisya-icon-button ${esc(extraClass)}" data-tisya-action="${esc(action)}" aria-label="${esc(text)}" title="${esc(text)}">${iconMarkup(icon)}${extraClass.includes('tisya-orb-button')?`<small class="tisya-orb-caption" aria-hidden="true">${esc(text==='重投下一条'?'重投下一条':({regen:'重骰','msg-regen':'重骰',next:'继续','msg-next':'继续','msg-revision':'高级','msg-edit':'改写','msg-rollback':'回溯','msg-delete':'删除','msg-branch':'分支','msg-copy':'复制',more:'更多','message-tools':'设置','candidate-prev':'上版','candidate-next':'下版'})[action]??text.slice(0,2))}</small>`:''}</button>`;
const button = (text, action) => `<button type="button" data-tisya-action="${esc(action)}">${esc(text)}</button>`;
let layout, top, controls, messageNavigation, releaseReader, readerToken, notebook, appearance, chatEffects, pet;
const assistantViews=new Map();
let motionEnabled=true,utility=null,nativeDisplay=null,homeView=null;
const getAppearance=(owner,usage)=>{
 const derived=workshopPackages.appearance()[owner],variant=worldThemeVariant({night:settings().界面夜间模式===true,family:settings().界面主题族??'tisya'},workshopPackages.themes()).variant,contributed=variant?.appearance?.[owner],visual=derived||contributed?withAppearanceOverrides(settings(),owner,{...appearanceOverrides(settings(),owner),...derived,...contributed}):settings();const value=appearanceValues(visual,owner);if(owner!=='body')return value;
 const cards=activeNativeCards();
 const nativeCharacters=cards.map(card=>({id:card.avatar,name:card.name,avatar:card.avatar?getThumbnailUrl('avatar',card.avatar):''}));
 // During generation the uncommitted message can change on every chunk.
 // A media refresh then misses its history proof and reads the whole save.
 // Use only the current chat's published view. Final render still refreshes.
 const media=chatMedia.view(),speech=window.Tisya?.matrix?.config.dialogueDisplay();
 if(usage?.streaming){
  if(!media.contextKey||media.contextKey!==phoneChatKey(context()))return {...value,...speech};
 }else chatMedia.request().catch(visualError);
 const characters=media.characters.map(character=>{const matches=nativeCharacters.filter(card=>card.name===character.name);return {...character,avatar:character.avatar||(matches.length===1?matches[0].avatar:'')};});
 for(const card of nativeCharacters)if(!characters.some(character=>character.id===card.id||character.name===card.name))characters.push(card);
 const registry=dialogueBlocks.characterRegistry(()=>({characters,media:media.media,scope:media.scope}),media.resolve),nativeRegistry=dialogueBlocks.characterRegistry(()=>({characters:nativeCharacters,media:media.media,scope:media.scope}),media.resolve);
 const dialogueCharacters={resolve:registry.resolve,avatar(label,mood=''){const bound=chatMedia.avatar(label,mood);if(bound.url||bound.reason==='ambiguous')return bound;const fallback=nativeRegistry.avatar(label,mood);return bound.entity?{...fallback,entity:bound.entity}:fallback;}};
 return {...value,...speech,dialogueCharacterRevision:JSON.stringify([media.revision,characters]),dialogueCharacters};
};
const getDisplay=()=>getAppearance('extensions');
const getPlayerName=()=>context().name1??null;
let displaySaving=false;
async function saveDisplayPreference(field,value,expected){if(displaySaving)throw Error('阅读设置正在保存');if(getDisplay()[field]!==expected)throw Error('阅读设置已在其他位置修改，请重新点击');displaySaving=true;try{await saveInterfaceSettings(withAppearanceOverrides(settings(),'extensions',{...appearanceOverrides(settings(),'extensions'),[field]:value}));}finally{displaySaving=false;}}
const visualError=err=>console.warn('[Tisya visual]',err);
let nativeDisplayRefreshTimer=null,nativeDisplayRefreshGeneration=0;
function cancelNativeDisplayRefresh(){nativeDisplayRefreshGeneration++;if(nativeDisplayRefreshTimer!==null)clearTimeout(nativeDisplayRefreshTimer);nativeDisplayRefreshTimer=null;}
function scheduleNativeDisplayRefresh(){
 const ticket=++nativeDisplayRefreshGeneration;if(nativeDisplayRefreshTimer!==null)clearTimeout(nativeDisplayRefreshTimer);
 nativeDisplayRefreshTimer=setTimeout(()=>{nativeDisplayRefreshTimer=null;if(ticket!==nativeDisplayRefreshGeneration)return;
  try{if(nativeDisplay?.refresh()){const job=appearance?.refreshDeferred?.();if(job)job.catch(visualError);else appearance?.refresh();}}catch(error){visualError(error);}
 },48);
}
function refreshMotionOnly(){document.body.classList.toggle('tisya-motion-paused',!motionEnabled||document.hidden||!!assemblyVisuals.owner());appearance?.refreshMotion?.();chatEffects?.refresh();pet?.refresh();homeView?.refreshMotion(motionEnabled&&getAppearance('extensions').动画效果,getDisplay());}
let bookSkin=null;
function projectTheme(tokensOnly=false,skin=bookSkin){
 const pref=settings();
 applyWorldTheme(document,{night:pref.界面夜间模式===true,family:pref.界面主题族??'tisya',background:pref.正文背景??{}},workshopPackages.themes(),skin,tokensOnly);
}
function onBookSkin(next){
 if(!enabled||next===bookSkin)return;
 if(layout)projectTheme(true,next);
 bookSkin=next;
}
function refreshVisuals(){nativeDisplay?.refresh();appearance?.refresh();refreshMotionOnly();cancelNativeDisplayRefresh();projectTheme();}
const uiOperations=createUiOperations();
let nativeGenerationEpoch=0,nativeIdleGuard=null;
let root, overlay, observer, enabled = true, generationBusy = false, generationOwner = null, cleanups = [], renderEpoch = 0, sheetEpoch = 0;
let managed = false, participant, fontController, releaseFont, fontState='使用默认字体';
let globalFonts=null;
function activeNativeCards(){const c=context(),group=c.groupId?c.groups?.find(g=>String(g.id)===String(c.groupId)):null;return group?(c.characters??[]).filter(card=>group.members?.includes(card.avatar)):[c.characters?.[c.characterId]].filter(Boolean);}
function fontsService(){return globalFonts??=createGlobalFonts(document,{getSettings:settings,saveSettings:saveInterfaceSettings,headers:()=>context().getRequestHeaders(),onError:error});}
const FONT_URLS=Array.from({length:4},(_,i)=>new URL(`./font/reading.part${i+1}.bin`,import.meta.url).href);
async function startFont(){
 if(fontController)return;const controller=new AbortController();fontController=controller;
 const timer=setTimeout(()=>controller.abort(),120000);
 try{releaseFont=await loadReadingFont({urls:FONT_URLS,headers:()=>context().getRequestHeaders(),signal:controller.signal,onState:text=>{fontState=text;const el=query('#tisya-font-state');if(el)el.textContent=text;}});await fontsService().refresh();refreshPanelFonts(document);appearance?.refresh();}
 catch(err){if(enabled){fontState='使用默认字体 · '+String(err.message??err);error(err);const el=query('#tisya-font-state');if(el)el.textContent=fontState;}}
 finally{clearTimeout(timer);if(fontController===controller)fontController=null;}
}
const context = () => getContext();
const configStore=createStore({getContext:context,persist:saveSettings,assertIdle,legacy:()=>readNarrative(context()).settings});

let requiredPreset=null;
async function mandatoryPresetSource(){if(!requiredPreset){const response=await fetch(new URL('./presets/Tisya-TauriTavern-0.2.0-alpha.13.json',import.meta.url));if(!response.ok)throw Error('必需协议加载失败，请更新并重启扩展');requiredPreset=await response.json();}return {prompts:requiredPreset.prompts,order:requiredPreset.prompt_order[0].order};}
const textTransport=createTextTransport({target:window});
const phoneServices=new Map();let phoneSeedPromise=null;
const phoneChanged=()=>{window.dispatchEvent(new CustomEvent('tisya:tisya-phone-change'));queueMicrotask(()=>{appearance?.refresh();pet?.refresh();});};
async function getPhoneService(c=context(),{refresh=true,requireExisting=false}={}){
 const key=phoneChatKey(c),metadata=c.chatMetadata,chat=c.chat;if(!key)throw Error('请先打开聊天，再使用手机。');
 const assertCurrent=()=>{const live=context();if(phoneChatKey(live)!==key||live.chatMetadata!==metadata||live.chat!==chat){const error=Error('聊天已切换，请在当前聊天重新打开手机。');error.code='PHONE_CONTEXT_CHANGED';throw error;}};
 const ready=async(service,creating=false)=>{
  // History reconciliation has its own authoritative storage.load(). Other
  // callers retain the eager refresh; only that queued path skips this duplicate.
  const read=()=>creating?service.init():refresh?service.refresh():Promise.resolve();
  try{await read();}catch(error){
   const targets=error.code==='PHONE_DATABASE_DETACHED'?error.details?.hydrateSwipes:null;if(!Array.isArray(targets)||!targets.length)throw error;
   for(const target of targets){
    assertCurrent();const message=chat[target.index];if(!message||message.extra?.tisya_engine?.uid!==target.uid)throw error;
    const hydrated=await hydrateChatMessageSwipes(target.index);assertCurrent();
    if(!hydrated||chat[target.index]!==message||message.extra?.tisya_engine?.uid!==target.uid){const changed=Error('手机来源消息在读取候选时已变化，请重试。');changed.code='PHONE_CONTEXT_CHANGED';throw changed;}
   }
   await read();
  }
  assertCurrent();return service;
 };
 assertCurrent();const found=phoneServices.get(key);
 // Queued history reconciliation verifies the authoritative database again in
 // storage.load(). An already owned service does not need another full peek
 // merely to reach that single canonical read boundary.
 if(requireExisting&&found?.meta===metadata&&!nativeGenerationOpen&&!isGenerating()&&!revisionController.active()){const service=await found.promise;assertCurrent();return ready(service);}
 // An idle open only tests existence. init/refresh reads the authoritative
 // phone including its provenance. A concurrent generation needs a full guard.
 const busy=()=>nativeGenerationOpen||isGenerating()||revisionController.active();
 const presence=!requireExisting&&!busy();
 let stored=await matrixDatabase.peek(presence?'phone-presence':'phone-turn');assertCurrent();
 if(presence&&busy()){stored=await matrixDatabase.peek('phone-turn');assertCurrent();}
 if(requireExisting&&!stored?.state?.tables?.X_PHONE_BINDINGS?.['tisya-phone-current'])return null;
 if(nativeGenerationOpen||isGenerating()||revisionController.active()){if(!stored||!decodePhoneDatabase(stored.state,{contextKey:stored.contextKey,revision:stored.revision}))return null;}
 if(found?.meta===metadata){const service=await found.promise;assertCurrent();return ready(service);}
 const row={meta:metadata,promise:null};phoneServices.set(key,row);
 row.promise=(async()=>{
  phoneSeedPromise??=fetch(new URL('./phone-seed.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('手机初始配置加载失败：'+r.status);return r.json();});
  const seed=await phoneSeedPromise;
  assertCurrent();if(!stored){await ensureMatrixDatabase();assertCurrent();}
  const storage=createPhoneDatabaseStorage({database:matrixHost.createPhoneDatabaseBridge(),contextKey:key});
  const service=createPhoneService({seed,storage,contextKey:key,onChange:phoneChanged});await ready(service,true);row.service=service;return service;
 })();
 try{const service=await row.promise;assertCurrent();return service;}catch(error){if(phoneServices.get(key)===row&&!error.phoneStorageUncertain)phoneServices.delete(key);throw error;}
}
const phoneTurn=createPhoneTurnHost({getContext:context,persistMetadata:persistConversationMetadata,phoneService:getPhoneService,isGenerating:()=>isGenerating()||!!revisionController.active(),onChange:phoneChanged,onError:error});
// Native swipe events and revision controls describe the same selected history.
// Keep one automatic read in flight and one trailing refresh of the latest selection.
// Explicit phone opens, generation and rollback still use their own strict checks.
const phoneHistoryReads={reads:0,coalesced:0,stale:0,failed:0};
let phoneHistoryPending=false,phoneHistoryRunning=false;
function schedulePhoneHistory(){
 if(phoneHistoryPending)phoneHistoryReads.coalesced++;
 phoneHistoryPending=true;
 if(phoneHistoryRunning)return;
 phoneHistoryRunning=true;
 void drainPhoneHistory().catch(error);
}
async function drainPhoneHistory(){
 try{
  while(phoneHistoryPending){
   await afterPaint();
   phoneHistoryPending=false;
   const key=phoneChatKey(context()),state=phoneTurn.state();
   if(!key||state.alive===false||state.active||isGenerating()||revisionController.active()||revisionController.navigating())continue;
   phoneHistoryReads.reads++;
   try{await reconcilePhoneHistory();}
   catch(cause){
    const superseded=phoneHistoryPending||phoneChatKey(context())!==key;
    if(superseded&&['CHAT_CHANGED','PHONE_CONTEXT_CHANGED','PHONE_HISTORY_CHANGED'].includes(cause.code)){
     phoneHistoryReads.stale++;continue;
    }
    phoneHistoryReads.failed++;error(cause);
   }
  }
 }finally{phoneHistoryRunning=false;}
}
async function reconcilePhoneHistory(){
 // The service queue loads its own authoritative snapshot. A preliminary
 // database read here would race it and double the cost for every swipe.
 return phoneTurn.reconcile();
}
let sentDesk=null,backgroundDesk=null;
const reviewedDesk=new WeakMap();
function hasDeskUpdates(db){
 return db?.state?.tables?.X_PHONE_DESK&&companionRecord(db,deskScope())?.options;
}
function stopDeskUpdate(){
 backgroundDesk?.dispose();backgroundDesk=null;sentDesk=null;
}
const turnDirections=async options=>{
 const db=await (options?.readExtensions?.()??options?.readPreparedExtensions?.()??matrixDatabase.peek('extension-turn'));
 let projection;
 if(hasDeskUpdates(db)){
  const service=deskService();
  try{projection=service.companion.before(db,nativeGenerationOpen&&deskCountable)}finally{service.dispose()}
  if(projection.blocked&&!options?.prepare)window.toastr?.warning('手机待回资料已变化，本轮只保留可用的正文配置。','缇斯亚');
  if(!options?.prepare&&nativeGenerationOpen)sentDesk={epoch:nativeGenerationEpoch,signature:projection.signature,edition:projection.edition,
   chat:context().chat,normal:deskCountable};
 }
 const extensions=await extensionPresentation.compilePreferences({snapshot:projection?.snapshot??db,readBook:options?.readBook});
 return [...await communication.directions(options),...await phoneTurn.directions(options),
  {role:'system',content:extensions.prompt||extensionPresentation.contract},...projection?.directions??[]];
};
let deskCountable=false;
function reviewedDeskTurn(db,uid,deferPreparation){
 if(!hasDeskUpdates(db))return;
 const c=context(),last=c.chat.at(-1),bound=reviewedDesk.get(last);
 if(!bound||bound.chat!==c.chat||last.mes!==bound.text||last.swipe_id!==bound.swipe||last.extra?.tisya_engine?.uid!==uid)return;
 reviewedDesk.delete(last);
 const service=deskService(),epoch=nativeGenerationEpoch;
 backgroundDesk?.dispose();backgroundDesk=service;
 const guard=()=>{
  service.current();
  if(backgroundDesk!==service||epoch!==nativeGenerationEpoch||context().chat.at(-1)!==last||last.mes!==bound.text||last.swipe_id!==bound.swipe)throw Error('手机任务已过期');
 };
 const onFailure=lane=>window.toastr?.warning(lane==='progress'?'正文已保存，纲要进度待补。请在场外规划核对本轮进度表。':lane==='main'?'本轮手机内容未采纳，待回消息已保留。':
  (lane==='aux'?'合批更新':'场外规划')+'已暂停，正文已保存。请在小手机中检查后手动重试。','缇斯亚');
 const resume=deferPreparation();
 setTimeout(async()=>{
  try{
   guard();
   let extra='';
   if(bound.signature||bound.edition)try{extra=companionEnvelope(last.mes).blocks.extra}catch{}
   await service.companion.settle(db,{uid,extra,edition:bound.edition,signature:bound.signature,automatic:bound.normal,guard,onFailure});
  }catch{if(backgroundDesk===service)window.toastr?.warning('正文已保存，本次手机更新未完成。','缇斯亚')}
  finally{try{service.dispose();if(backgroundDesk===service)backgroundDesk=null}finally{resume()}}
 },0);
}

const configHost=createHost({projectToolTurns,getContractorMessages:turnDirections,transport:textTransport,getContext:context,getSource:presetSource,getBaseSource:mandatoryPresetSource,prepareMessage:m=>appendFileContent(m,String(m.mes??'')),parseRequestBody:s=>typeof yaml.parse==='function'?yaml.parse(s):yaml.load(s),store:configStore,createParameters:createGenerationParameters,getProxies:()=>proxies,getMoods:()=>emotionCatalog(document).names(),isAgentEnabled:async()=>(await loadAgentSystemSettings()).agentModeEnabled,onError:error});
const nativeConfiguration=createNativeConfiguration({getContext:context,regexGate:createRegexGate({getContext:context,isScopedScriptsAllowed,allowScopedScripts,isPresetScriptsAllowed,allowPresetScripts,saveSettings})});
const personaGateway=createPersonaGateway({getContext:context,getAvatar:()=>user_avatar,applyActive:(id,name)=>{initUserAvatar(id);setUserName(name,{toastPersonaNameChange:false});setPersonaDescription();},persist:saveSettings});
function currentNativeDisplayRules(){const c=context();return !c.chatId||!configStore.read().world.theme.nativeRegex||c.extensionSettings.disabledExtensions?.includes('regex')?[]:getRegexScripts({allowedOnly:true});}
const nativeSourceLayers=createNativeSourceLayers({relocateSources:true,getCardPrompts:hostNative.getCharacterCardFieldsSource,PromptManager,Message,ChatCompletion,getContext:context,getScope:()=>JSON.stringify([phoneChatKey(context()),matrixHost.config.read().revision,nativeGenerationEpoch]),preparePreset:(prompt,manager)=>matrixHost.prepareNativePreset(prompt,manager),finalizeMessages:(messages,info)=>matrixHost.finalizeNativeMessages(messages,info),getAuthorsNotePolicy:()=>({enabled:shouldWIAddPrompt,personaBefore:power_user.persona_description_position===persona_description_positions.TOP_AN?power_user.persona_description??'':'',personaAfter:power_user.persona_description_position===persona_description_positions.BOTTOM_AN?power_user.persona_description??'':''})});
const workshop=createWorkshopAssembler({hostVersion:VERSION});
const chatArchiveBooks=createNativeChatArchiveBooks({native:worldInfoNative,getContext:context});
function historyNotice(code,issue){
 const text=historyNoticeText(code,issue);
 if(text)window.toastr?.warning(text,'缇斯亚 · 接续');
}
async function readNativeCheckpoint(c){
 // This host adapter opens the existing local JSONL, never the provider.
 const id=c.chatId;
 if(!id||!c.chatMetadata?.integrity)return null;
 if(c.groupId)return loadGroupChatPayload({id});
 const card=c.characters?.[c.characterId];
 if(!card||card.chat!==id)return null;
 return loadCharacterChatPayload({characterName:card.name,avatarUrl:card.avatar,fileName:id});
}
const matrixHost=createMatrixHost({onBookSkin,assertTurnReady:()=>{
 if(!nativeGenerationOpen||!nativeGenerationMatrix||nativeGenerationPrepared||query('#chat .mes.editing, #chat .edit_textarea'))
  throw Object.assign(Error('当前无法执行回合判定。'),{code:'MACRO_STALE'});
},hasCompanion:hasDeskUpdates,onReviewed:reviewedDeskTurn,replyInProgress:()=>nativeGenerationOpen&&nativeGenerationMatrix,
 canOpenBlank:()=>!nativeGenerationPrepared&&!preparationError&&settlingGeneration==null&&!revisionController.active()&&
  !hasActiveAgentRun()&&!generationIsBusy()&&!communication.busy()&&!query('#chat .mes.editing, #chat .edit_textarea'),
 readNativeCheckpoint:c=>enqueueChatSave(()=>readNativeCheckpoint(c)),onMediaCommit:()=>chatMedia.afterCommit(),onHistoryNotice:historyNotice,workshop,journeyMailTurn:input=>journeyMailTurn(input),acceptedJourneyMail,afterJourneyMail:(database,assertCurrent)=>createJourneyMailService({database,assertCurrent,readSource:journeyMailSource.read}).reconcileNpcGifts(),conditionService:()=>conditionService,retryBinding:()=>defaultActivation.retry(),archiveBooks:chatArchiveBooks,manualReview:true,request:(...args)=>configHost.request(...args),getContext:context,getSource:presetSource,loadCatalog:async()=>{const r=await fetch(new URL('./engine/catalog.json',import.meta.url));if(!r.ok)throw Error('新版表单定义加载失败：'+r.status);return r.json();},catalogSignature:globalThis.__TISYA_CATALOG_SIGNATURE__,persistSettings:saveSettings,persistMetadata:persistConversationMetadata,persona:()=>power_user.persona_description??'',projectToolTurns,getHistoryLimit:()=>configStore.read().world.context.history,getContractorMessages:turnDirections,getDisplayRules:currentNativeDisplayRules,nativeSources:nativeSourceLayers,expand:text=>substituteParams(text),assertIdle,onError:error,requestTransport:textTransport,chatExists:async ownerKey=>{
 // Renamed chats keep their engine identity; anything unverifiable forks.
 try{
  const parsed=JSON.parse(ownerKey);
  if(!Array.isArray(parsed)||parsed[0]!=='character')return true;
  const id=Number(parsed[1]),file=String(parsed[2]??'');
  if(!Number.isSafeInteger(id)||!file||!context().characters?.[id])return true;
  const chats=await listChats(id);
  return chats.some(c=>typeof c.file_name==='string'&&c.file_name.replace(/\.jsonl$/,'')===file);
 }catch{return true;}
}});
const nativePluginHost=createNativePluginHost({hostVersion:VERSION,capabilities:{
 network:()=>Object.freeze({fetch:(...args)=>fetch(...args)}),
 storage:(pack,checkLive)=>Object.freeze({read:()=>workshopPackages.nativeStorage(pack.manifest.id,'read',{},checkLive),write:values=>workshopPackages.nativeStorage(pack.manifest.id,'write',values,checkLive)}),
 'chat.read':()=>Object.freeze({messages:()=>structuredClone(context().chat??[])}),
 'matrix.read':()=>Object.freeze({read:()=>matrixHost.readDatabase()}),
 'matrix.write':(_pack,checkLive)=>Object.freeze({mutate:callback=>matrixHost.mutate((...args)=>{checkLive();return callback(...args);})}),
 'host.ui':pack=>Object.freeze({notify:text=>window.toastr?.info(String(text),'缇斯亚程序包'),registerTool:descriptor=>nativePluginHost.register(pack.manifest.id,'tool',descriptor),registerPanel:descriptor=>nativePluginHost.register(pack.manifest.id,'panel',descriptor)})
}});
const worldlineWorkspace=createWorldlineWorkspace();
const worldlinePanelRenderers=registerBuiltinWorldlinePanelRenderers(createPanelRendererRegistry());
let worldlineSchemaQueue=Promise.resolve(),worldlineEffectIds=new Set(),journeyDataVersion=0,worldlineReceiptReads=0;
function syncWorldlineWorkspace(projection,preview=false){
 const next=worldlineWorkspace.replacePackages(projection?.draft?.worldlinePacks??[],{
  preview,renderers:worldlinePanelRenderers,
  checkReady:()=>syncWorldlineEffects(worldlineWorkspace,effectRuntime,worldlineEffectIds,{preview})
 });
 if(preview)return;
 worldlineEffectIds=next;
 void queueWorldlineSchemaSync().catch(cause=>{if(cause.code!=='CHAT_CHANGED')error(cause);});
}
const workshopPackages=createWorkshopPackageService({assembler:workshop,onRules:matrixHost.adoptInfluences,hostVersion:VERSION,store:{read:()=>matrixHost.readGlobalPreferences(),commit:input=>matrixHost.commitGlobalPreferences(input)},storyStore:{read:()=>matrixHost.readDatabase(),packages:()=>matrixHost.readStoryPackages(),commit:input=>matrixHost.commitDatabase({...input,source:{kind:'workshop'}})},nativeHost:nativePluginHost,checkWorlds:next=>syncWorldlineWorkspace(next,true),onProjection:(projection,{worldlineChanged})=>{if(worldlineChanged)syncWorldlineWorkspace(projection);refreshVisuals();}});
matrixHost.registerWorkshop(workshopPackages);
const workspacePackages={...workshopPackages,ready:()=>matrixHost.restoreWorkspace(),
 refresh:()=>matrixHost.restoreWorkspace({force:true})};
const turnReviewUI=mountTurnReview(document,{service:matrixHost,openDesk:deskService,onError:error,onForms:()=>openSettings('tables'),onPreferences:()=>openSettings('play'),assetBase:new URL('./assets/world-panel/',import.meta.url).href,owner:()=>context().chatMetadata,redraw:input=>tableService.redrawMainProposal(input),active:false});
const matrixDatabase={read:()=>matrixHost.readDatabase(),peek:purpose=>matrixHost.peekDatabase(purpose),commit:patch=>matrixHost.commitDatabase(patch),snapshot:input=>matrixHost.readDatabaseSnapshot(input),listSharedCharacters:()=>matrixHost.listSharedCharacters(),subscribe:fn=>matrixHost.subscribe(fn)};
const placementsByChat=new WeakMap();
function applyWorldlineConfiguration(bundle,metadata){
 const config=readWorldlineConfig(bundle);
 const hadSound=worldlineWorkspace.report().soundBindings;
 worldlineWorkspace.syncConfiguration(config);
 if(!hadSound&&worldlineWorkspace.report().soundBindings)void worldlineStory.restoreMusic().catch(cause=>{if(cause.code!=='CHAT_CHANGED')visualError(cause);});
 if(metadata&&JSON.stringify(placementsByChat.get(metadata))!==JSON.stringify(config.extra_placement)){
  placementsByChat.set(metadata,config.extra_placement);
  appearance?.refreshDeferred?.()?.catch(visualError);
 }
}
async function refreshWorldlineConfiguration(){
 const record=captureOpening(context()),metadata=record.metadata,bundle=await matrixHost.readWorldlineSettings();
 if(!matchesOpening(record))return null;
 if(bundle)applyWorldlineConfiguration(bundle,metadata);
 else worldlineWorkspace.syncConfiguration(null);
 return bundle;}
function queueWorldlineSchemaSync(){
 const record=captureOpening(context());
 worldlineSchemaQueue=worldlineSchemaQueue.catch(()=>{}).then(async()=>{
  if(!matchesOpening(record))return;
  const bundle=await refreshWorldlineConfiguration();
  if(bundle&&matchesOpening(record)&&worldlineWorkspace.listPackages().length)await ensureWorldlineSchemas(matrixDatabase,worldlineWorkspace.packDefinitions());
 });
 return worldlineSchemaQueue;
}
const mediaCache=createMediaCache({indexedDB:window.indexedDB,fetch:(...args)=>fetch(...args),URL:window.URL,crypto:window.crypto,onError:visualError});
const localMediaStore=createMediaAssetStore({indexedDB:window.indexedDB,URL:window.URL,crypto:window.crypto});
const cachedMediaStore={...localMediaStore,cached:locator=>/^https:\/\//iu.test(String(locator??''))?mediaCache.cached({cache_key:String(locator)}):localMediaStore.cached(locator),load:async locator=>{if(!/^https:\/\//iu.test(String(locator??'')))return localMediaStore.load(locator);const asset={id:String(locator),cache_key:String(locator),url:String(locator)};return await mediaCache.load(asset)??await mediaCache.download(asset).then(()=>mediaCache.load(asset));}};
const chatMedia=createChatMediaAtlas({peek:matrixDatabase.peek,peekHead:matrixHost.peekMediaHead,mutate:callback=>matrixHost.mutate(callback),store:cachedMediaStore,cardContext:()=>activeNativeCards().map(card=>({id:card.avatar,name:card.name})),evaluateConditions:input=>conditionService.evaluateMediaConditions(input),compileCondition:(state,input)=>conditionService.compileMediaCondition(state,input),listConditions:()=>conditionService.listConditionRules(),onChange:()=>appearance?.refresh(),onError:visualError});
configureRenderingMedia(chatMedia);
async function ensureMatrixDatabase(){return matrixHost.ensureDatabase();}
const sourceBooks=createBookGateway(undefined,context);
const sourceBookReader=Object.freeze({names:sourceBooks.names,listSources:sourceBooks.listSources,readSource:sourceBooks.readSource,materials:sourceBooks.materials,cardBooks:sourceBooks.cardBooks,available:sourceBooks.available});
const conditionService=createConditionService({database:matrixHost.createConditionDatabaseBridge(),getContext:context});
const worldlineConfig=createWorldlineConfigService({read:()=>matrixDatabase.read(),readSettings:matrixHost.readWorldlineSettings,commit:input=>matrixDatabase.commit(input)});
const audioController=createAudioController({cache:mediaCache,resolveLocal:url=>chatMedia.resolveLocal(url),win:window,settings:settings().音频??{},persist:async value=>saveInterfaceSettings({...settings(),音频:value}),onError:visualError});
const effectRuntime=createEffectRuntime({document,win:window});
const readConditionStates=(conditionRefs,bundle)=>conditionService.projectConditionReferences({conditionRefs},bundle).results;
function currentJourneyStatus(bundle){
 const config=readWorldlineConfig(bundle),refs=worldlineRoleConditions(config);
 for(const section of config.status_profile.sections){for(const owner of [section,...section.fields])if(typeof owner.visible_if==='string')refs.add(owner.visible_if);else if(typeof owner.visible_if?.condition_ref==='string')refs.add(owner.visible_if.condition_ref);}
 const conditionStates=refs.size?readConditionStates([...refs],bundle):{};
 return {...projectJourneyStatus(bundle,config,config.status_profile,{conditionStates}),worldName:journeyWorldName(bundle)};
}
const currentStoryBinding=()=>matrixHost.config.activeBinding();
const worldlineMatrixReader=createWorldlineMatrixReader({workspace:worldlineWorkspace,read:()=>matrixDatabase.read(),getStoryBinding:currentStoryBinding});
const worldlinePanelRoot=document.createElement('div');worldlinePanelRoot.className='worldline-panel-root';
async function resolveWorldlineAsset(reference){
 if(typeof reference==='string'){const resource=worldlineWorkspace.registries.resources.get(reference);return resource?.locator?cachedMediaStore.load(resource.locator):'';}
 await refreshWorldlineConfiguration();const selected=worldlineWorkspace.selectResource(reference);if(selected.resource?.locator)return cachedMediaStore.load(selected.resource.locator);
 if(reference?.role){const bundle=await matrixDatabase.read(),entity=resolveWorldlineRole(bundle.state,reference.role,worldlineWorkspace,readWorldlineConfig(bundle)),target=chatMedia.view().targets.find(row=>row.entity===entity&&row.table==='T_CHAR_DOSSIER');if(target)return chatMedia.avatar(target.label).url??'';}return '';
}
const worldlineStory=createWorldlineStoryRuntime({getScope:()=>context().chatMetadata,workspace:worldlineWorkspace,reader:worldlineMatrixReader,read:()=>worldlineWorkspace.listPackages().length?matrixDatabase.read():matrixHost.readWorldlineSettings(),mediaAtlas:chatMedia,resolveResource:async resource=>resource?.locator?cachedMediaStore.load(resource.locator):'',evaluateConditions:conditionService.projectConditionReferences,audio:audioController,getStoryBinding:currentStoryBinding});
const createPanelView=root=>createWorldlinePanelRuntime({root,workspace:worldlineWorkspace,readFields:target=>worldlineMatrixReader.readFields(target),renderers:worldlinePanelRenderers,resolveAsset:resolveWorldlineAsset,frontendLoader:async panel=>({mount:context=>nativePluginHost.mount(panel.frontend,context)}),onAction:async()=>({ok:false,code:'WORLDLINE_ACTION_DISABLED'})});
const worldlinePanelRuntime=createPanelView(worldlinePanelRoot);
const openPanels=new Set([worldlinePanelRuntime]);
// Bind the borrow to this render only. Even identical requests from distinct
// panel instances share a single verified read without sharing their DOM.
function schedulePanels(receipt=null,owner=null,delta=null){
 const record=captureOpening(context());
 matrixHost.scheduleRender('world.panels',async(valid,merged)=>{
  const current=()=>valid()&&matchesOpening(record)&&(!owner||owner===record.metadata?.tisya_engine?.chat_uid);
  if(!current())return;
  const settings=matrixHost.affectsSettings(merged);
  const mounted=[...openPanels].filter(view=>{
   const {mounted:ready,opening}=view.report();
   if(!ready&&!opening)return false;
   if(settings||view.affected(merged))return true;
   matrixHost.panelSkipped();return false;
  });
  if(!settings&&!mounted.length)return;
  let bundle=owner&&receipt?.bundle?.state?receipt.bundle:null;
  if(bundle)worldlineReceiptReads++;
  else bundle=mounted.length?await matrixDatabase.read():await matrixHost.readWorldlineSettings();
  if(!current())return;
  if(settings){
   if(bundle)applyWorldlineConfiguration(bundle,record.metadata);
   else worldlineWorkspace.syncConfiguration(null);
  }
  if(!bundle||!mounted.length)return;
  const readFields=target=>worldlineMatrixReader.readFields(target,bundle);
  await Promise.all(mounted.map(view=>view.update({readFields,current,ifChanged:true})));
 },delta);
}
const packagePanels={
 list:()=>worldlineWorkspace.registries.panels.list(),
 current:message=>message===context().chat.findLast(row=>row&&!row.is_user&&!row.is_system),
 mount(slot,id){
  const view=createPanelView(slot);openPanels.add(view);
  void view.open(id).catch(error=>{if(openPanels.has(view))visualError(error);});
  return ()=>{openPanels.delete(view);void view.dispose();};
 }
};
const worldlineBindingEditor=mountWorldlineBindingEditor(document,{workspace:worldlineWorkspace,worldline:worldlineConfig,reader:worldlineMatrixReader,mediaAtlas:chatMedia,audio:audioController,listTargets:()=>chatMedia.view().targets??[],onChange:()=>schedulePanels(),onError:visualError});
function currentWorldExtraSource(){const chat=context().chat??[],assistant=[...chat].reverse().find(message=>message&&!message.is_user&&typeof message.mes==='string');return (chat.filter(message=>message&&!message.is_user&&typeof message.mes==='string'&&message.mes.includes('<extra')).at(-1)??assistant)?.mes??'';}
const journeyMailSource=createJourneyMailSource({document,getContext:context,readEnvelope:readJourneyEnvelope,getBinding:currentStoryBinding,getWorld:()=>extensionSourceScope().worldId,getConditions:readConditionStates});
const journeyMailTurn=createJourneyMailTurn({getContext:context,getBinding:currentStoryBinding,getWorld:()=>extensionSourceScope().worldId,readSource:bundle=>journeyMailSource.read(bundle)});
const makeJourneyMail=()=>createJourneyMailService({database:matrixDatabase,readSource:journeyMailSource.read});
const mailboxes=new Set();
function openJourneyMail(view='list'){
 if(view==='settings')return worldDrawer.open('extras','mail');
 return appearance?.openMail?.(view)??false;
}
function mountMail(container,initialView='list'){
  const mapped=mountJourneyMailbox(document,container,{mediaAtlas:chatMedia,service:makeJourneyMail(),fonts:fontsService(),initialView,assetBase:new URL('./journey-mail/',import.meta.url),openWorkshop:async()=>{if(await worldDrawer.close())await openSettings('theme');},onError:visualError});
  const dispose=()=>{if(mailboxes.delete(dispose))mapped.dispose();};
  mailboxes.add(dispose);
  return {...mapped,dispose};
}
function mountWorldEmbedded(tab,container,{onIdentitySummary}={}){
 if(tab==='status'){
  const url=new URL('./status/view.js',import.meta.url);
  return mountHeartHost(container,{
   load:()=>import(url.href),prepare:messages=>configHost.prepareGenesis(messages),getScope:extensionSourceScope,chatKey:()=>context().chatMetadata,
   conditions:readConditionStates,
   world:{read:async()=>await matrixDatabase.read()??matrixHost.ensureDatabase(),commit:(input,guard)=>matrixHost.commitDatabase(input,guard)},
   global:{read:()=>matrixHost.readGlobalPreferences(),commit:input=>matrixHost.commitGlobalPreferences(input)},
   avatar:p=>{const a=chatMedia.avatar(p.name);return a.entity===p.entity?a.url:''},assertIdle
  });
 }
 if(tab==='presentation')return mountExtensionPreferences(document,container,{database:matrixDatabase,books:builtinBooks,
  getScope:extensionSourceScope,assertIdle,otherOnly:true});
 if(tab==='mail-settings')return mountMail(container,'settings');
 if(tab==='identity'){const roles=storyRoles(),identityPanel=mountMatrixIdentity(document,container,{onIdentitySummary,identity:identityService,config:matrixHost.config,roles,onCreate:options=>openAssistant(options.kind==='world'?'genesis':'idea',options.goal??'',options),isPresetActive:()=>matrixHost.active(),onPresets:()=>nativeDrawerOriginal('ai-config-button'),onNative:async()=>{nativeDrawerOriginal('persona-management-button');await worldDrawer.close();},onClose:async()=>{if(await worldDrawer.close())nav();}}),extensionRoot=Object.assign(document.createElement('section'),{id:'tisya-story-resources'}),preferencePanel=mountExtensionPreferences(document,extensionRoot,{database:matrixDatabase,books:builtinBooks,externalActions:true,openTemplates:id=>worldDrawer.open('extras',id),onStateChange:()=>identityPanel.refreshState(),getScope:()=>{const story=matrixHost.config.read().story;return {ownerId:storyAvatar({story}).binding?.entityId??null,worldId:story.phoneWorld?.worldId??null,outputConfigId:story.outputConfigId??null};},assertIdle});identityPanel.setCompanion(preferencePanel);return {...identityPanel,ready:Promise.all([identityPanel.ready,preferencePanel.ready]),settled:()=>Promise.all([identityPanel.settled?.(),preferencePanel.settled?.()]),dispose(){identityPanel.dispose();preferencePanel.dispose();}};}
 return mountMatrixConfiguration(document,container,{service:matrixConfigurationService(matrixHost,tableService,{openReviewPreferences,mediaAtlas:chatMedia,mediaCache,audio:audioController,worldlineConfig,workshopDraft:workspacePackages,ensureBound:()=>defaultActivation.retry(),getThemeMode:()=>settings().界面夜间模式===true,saveThemeMode:value=>saveInterfaceSettings({...settings(),界面夜间模式:!!value})}),onError:error,onClose:async()=>{if(await worldDrawer.close())nav();},onIdentity:()=>worldDrawer.open('identity'),onCreateUser:worldline=>openAssistant('idea','按当前世界线 '+worldline.worldline_ref+' 创建新的用户角色；填写完整人物档案，并保留当前 NPC 关注对象不变。',{kind:'character',worldline}),onAppearance:()=>openSettings('theme'),onNative:()=>nativeDrawer('sys-settings-button'),onConnections:()=>nativeDrawerOriginal('ai-config-button'),onFormatting:()=>nativeDrawerOriginal('advanced-formatting-button'),onWorldbook:()=>openWorldbook(),onExtensions:()=>nativeDrawerOriginal('extensions-settings-button'),onAtlas:target=>worldDrawer.openRecord(target),onContext:()=>openContextInspector(),onCache:()=>openChatLoading(),onStyleRules:()=>openAssistant('style'),initialTab:tab,embedded:true,fontService:fontsService()});
}
function extensionSettings(hub){
 return createExtensionSources({delivery:templateDelivery(deskScope,()=>configHost.connections()),
   center:hub&&{panels:hub.panels,mail:db=>mailExtensionSettings(db,journeyMailSource.read),books:builtinBooks},database:{read:matrixDatabase.read,peek:matrixDatabase.peek,commit:(patch,guard)=>matrixHost.commitDatabase(patch,guard)},assertIdle,lookupWorld,
   getScope:()=>({...extensionSourceScope(),persona:user_avatar,chat:context().chatId,books:linkedCharacterBooks()}),listMaterials:sourceEvidence});
}
let starterRun=null;
async function installStarterSources(activation){
 const owner=context().chatMetadata;
 if(!activation?.key||!matrixHost.active()||!owner?.integrity||activation.key!==matrixHost.config.read().contextKey)return;
 if(starterRun?.owner===owner)return starterRun.job;
 const job=(async()=>{
  try{
   assertIdle();
   await extensionSettings({}).read({initialize:true,onlyNew:true});
  }catch(e){
   if(owner===context().chatMetadata&&!isGenerating())console.warn('[Tisya] 本次未应用初始扩展',e.code??'暂不可用');
  }
 })();
 starterRun={owner,job};
 try{await job}finally{if(starterRun?.job===job)starterRun=null}
}
function extensionSourceScope(){
 return {...matrixHost.config.extensionScope(),storyBinding:currentStoryBinding()??null};
}
function linkedCharacterBooks(){
 const c=context(),names=new Set();
 for(const card of activeNativeCards()){
  const id=c.characters.indexOf(card);
  if(id<0)continue;
  const primary=(card.data??card).extensions?.world;
  if(primary)names.add(primary);
  const extra=worldInfoNative.world_info?.charLore?.find(row=>row.name===getCharaFilename(id))?.extraBooks;
  if(Array.isArray(extra))for(const name of extra)if(name)names.add(name);
 }
 return [...names].sort();
}
const lookupWorld=()=>characterWorld(linkedCharacterBooks(),name=>chatArchiveBooks.readBook(name));
// CHAT_CHANGED reconciles native floors after activation has bound the chat.
// Reading the first source draft before that commit gives it a stale revision.
let openingChat=null,startupSources=null,openedChat=null,worldVisit=0;
const lifecycle={boots:0,repeatBoots:0,opens:0,repeats:0,stale:0,failures:0};
function captureOpening(c){
 return {key:phoneChatKey(c),metadata:c.chatMetadata,chat:c.chat,integrity:c.chatMetadata?.integrity,visit:worldVisit};
}
function matchesOpening(record,c=context()){
 return record&&record.visit===worldVisit&&record.key===phoneChatKey(c)&&record.metadata===c.chatMetadata&&record.chat===c.chat&&record.integrity===c.chatMetadata?.integrity;
}
function openingSummary(){
 const stats=matrixHost.openingReport();
 return {...lifecycle,joined:stats.joined,unchanged:stats.unchanged,stale:lifecycle.stale+stats.stale,
  pending:!!openingChat||stats.pending,code:lifecycle.failures?'WORLD_OPEN_FAILED':lifecycle.stale+stats.stale?'WORLD_OPEN_STALE':'OK'};
}
async function readyWorldChat(){
 const c=context(),record=captureOpening(c),metadata=c.chatMetadata;
 // A native autoload can precede CHAT_CHANGED. Both paths publish the
 // same starter preferences, so neither may finish between the two reads.
 const initial=startupSources;
 if(matchesOpening(initial,c))await initial.ready;
 const pending=openingChat;
 if(matchesOpening(pending))await pending.ready;
 if(starterRun?.owner===metadata)await starterRun.job;
 if(!matchesOpening(record))
  throw Object.assign(Error('当前聊天已切换，请重新打开扩展页。'),{code:'CHAT_CHANGED'});
 return defaultActivation.ready({syncArchive:false});
}
function worldCover(world){
 const meta=context().chatMetadata?.tisya_engine;
 return world?{...world,linked:!!meta?.chat_uid&&meta.archive_book?.chat_uid===meta.chat_uid}:null;
}
const atelierURL=new URL('./workshop.js',import.meta.url);
atelierURL.searchParams.set('v',globalThis.__TISYA_WORKSHOP_BUILD__||'dev');
import {createGenesisAI} from './engine/genesis-ai.mjs';
import {createCreationBooks} from './engine/creation-book.mjs';
import {genesisForms,readGenesisSheet,addGenesisBookForms} from './engine/genesis-forms.mjs';
import {workshopTags} from './engine/workshop-tags.mjs';
const workshopService={
 creationBooks:()=>createCreationBooks({assertIdle,addForms:addGenesisBookForms,config:matrixHost.config,tables:matrixHost.bookTables,
  native:{listBooks:chatArchiveBooks.listBooks,readBook:chatArchiveBooks.readBook,
   async writeBook(name,data,ensure){
    await worldInfoNative.flushWorldInfoSaves('tisya_genesis_create');
    await worldInfoNative.updateWorldInfoList();
    ensure();
    if(worldInfoNative.world_names.some(n=>n.normalize('NFC').toLowerCase()===name.toLowerCase()))
     throw Error('同名世界书已存在，请核对版本。');
    await worldInfoNative.saveWorldInfo(name,structuredClone(data),true);
   }}}),
 genesisAI:current=>createGenesisAI({read:workshopService.genesis,host:configHost,current,preferences:()=>matrixHost.config.read()}),
 player:()=>matrixHost.config.read().story?.userBinding,
 tagFacts:workshopTags,
 readGenesisSheet,
 genesis:async()=>{
  const [bundle,global]=await Promise.all([workshopService.read(),matrixHost.readGlobalPreferences()]);
  const {tables}=await matrixHost.bookTables.open();
  return genesisForms(bundle.state,worldlineWorkspace.packDefinitions(),global?.state,tables);
 },
 media:{put:(file,kind)=>localMediaStore.put(file,{kind}),load:locator=>localMediaStore.load(locator)},
 roles:()=>storyRoles(),
 load:()=>import(atelierURL.href),
 scope:()=>phoneChatKey(context()),
 name:()=>currentStoryBinding()?.name||matrixHost.config.read().story?.userName||'',
 read:async()=>{const db=await matrixHost.readDatabase();if(db)return db;await readyWorldChat();return matrixHost.ensureDatabase();},
 commit:(patch,assertCurrent)=>{assertIdle();return matrixHost.commitDatabase(patch,{assertCurrent});}
};
const worldDrawer=mountWorldDrawer(document,{getInitialization:()=>initializationService,readingService:{index:()=>matrixHost.contextIndex(),snapshot:id=>matrixHost.contextSnapshot(id),snapshots:()=>matrixHost.contextSnapshots(),read:()=>matrixHost.readDatabase(),player:()=>matrixHost.config.read().story?.userBinding},openHandset:entry=>openPhoneDesk({unread:entry!=='schedule',schedule:entry==='schedule'}).catch(e=>{error(e);return false}),workshopService,workspace:worldlineWorkspace,chatOwner:()=>context().chatMetadata,chatKey:()=>phoneChatKey(context()),
 assetBase:new URL('./assets/world-panel/',import.meta.url).href,
 readyChat:readyWorldChat,getLatest:()=>readerLibrary.latest(),
 mountChapters:root=>readerLibrary.mountWorld(root,new URL('./assets/world-panel/',import.meta.url).href),
 readOverview:async()=>{
  const owner=context().chatMetadata;
  const summary=await matrixHost.readWorldOverview();
  const {config=readWorldlineConfig(null),contextKey,revision,lines=[],world}=summary??{};
  const archiveName=matrixHost.archiveStatus()?.name??owner?.tisya_engine?.archive_book?.name??'';
  const openings=listWorldlineOpenings({bundle:{revision},workspace:worldlineWorkspace,archiveName});
  for(const line of lines)openings.push({...line,archive_ref:archiveName});
  if(owner!==context().chatMetadata)throw Object.assign(Error('聊天已切换'),{code:'CHAT_CHANGED'});
  return {config,contextKey,openings,world:worldCover(world)};
 },
 resolveCover:async()=>{
  const owner=context().chatMetadata,card=await lookupWorld();
  return owner===context().chatMetadata&&card?worldCover({...card,kind:'character'}):null;
 },
 readCover:async()=>{
  const db=await matrixDatabase.peek();
  if(!db?.state)return null;
  const world=await extensionWorld(db,audienceScope(db.state,extensionSourceScope()),lookupWorld);
  return worldCover(world);
 },
 unifiedExtras:true,
 mountSources:(root,entry,showCover,openEntry,hub)=>mountExtensionSources(document,root,{entry,openEntry,
  center:hub&&{...hub,fonts:()=>fontsService().list().rows,maintenance},activePreset:matrixHost.active,onReadLatest:async kind=>{
   const message=context().chat.findLast(m=>m&&!m.is_user&&!m.is_system&&m.mes);
   if(!message)throw Error('当前聊天还没有可查看的回复。');
   return openAudience(message,kind);
  },onWorld:world=>showCover(worldCover(world)),
  readBulletins:async page=>{
   const desk=deskService();
   try{return await desk.companion.bulletins(page)}finally{desk.dispose()}
  },
  service:extensionSettings(hub),
  listBooks:()=>sourceBookPicker({getContext:context,nativeBooks:builtinBooks}).listBooks(),
  scanBooks:names=>sourceBookPicker({getContext:context,nativeBooks:builtinBooks}).scanBooks(names),activePacks:()=>worldlineWorkspace.packDefinitions()
 }),worldline:worldlineConfig,mediaAtlas:chatMedia,audio:audioController,worldlineStory,effects:effectRuntime,bindingEditor:worldlineBindingEditor,onMountEmbedded:mountWorldEmbedded,getExtraTags:()=>{
 const mounted=appearance?.extraTags?.()??[],source=currentWorldExtraSource();
 if(!source)return mounted;
 try{return mounted.concat(readWorldExtra(source).map(row=>row.tag).filter(Boolean));}catch{return mounted;}
},
 onImportWorldbook:async()=>{const result=await stageWorldlineWorldbooks(workshopPackages,{getContext:context,scope:'story'});if(!result.count)throw Error('当前世界书没有可导入的 YAML 世界整合包条目');await openSettings('packages');},onImportGit:async url=>{await stageWorldlineGit(workshopPackages,url,{scope:'story',fetch:(...args)=>fetch(...args)});await openSettings('packages');},onSelectProtagonist:()=>openIdentity(),onOpenSettings:tab=>tab==='preferences'?openSettings('play'):['identity','resources','packages','worldline'].includes(tab)?worldDrawer.open(tab):openSettings(tab),atlasTransfer:()=>{
 const current=matrixHost.archiveStatus()?.name,owner=context().chatMetadata?.tisya_engine?.chat_uid;
 return {owner,archiveName:current,player:workshopService.player,openShelf:async()=>{
   if(await worldDrawer.close()!==false)openArchiveShelf();
  },
  openBookTables:async()=>{
   if(await mayLeaveUtility()&&await worldDrawer.close()!==false&&owner===context().chatMetadata?.tisya_engine?.chat_uid)openBookTables();
  },
  sync:async ensure=>{
   assertIdle();ensure();
   if(!owner||owner!==context().chatMetadata?.tisya_engine?.chat_uid)throw Error('STALE');
   const result=await matrixHost.verifyArchive();ensure();
   if(owner!==context().chatMetadata?.tisya_engine?.chat_uid||result?.status!=='saved')throw Error('ARCHIVE');
   return result;
  },read:workshopService.read,commit:workshopService.commit,genesis:workshopService.genesis,genesisAI:workshopService.genesisAI,
  list:async()=>(await chatArchiveBooks.listBooks()).filter(s=>s!==current),book:name=>chatArchiveBooks.readBook(name)};
},readAtlasSnapshot:()=>matrixDatabase.peek(),getProtagonist:async()=>{const binding=currentStoryBinding();return binding?{name:binding.name??matrixHost.config.read().story.userName??'',ref:binding.database?binding.entityId:'',source:binding.database?'已有档案':'基点书'}:null;},listOpenings:async()=>{const bundle=await matrixDatabase.read();return listWorldlineOpenings({bundle,workspace:worldlineWorkspace,archiveName:matrixHost.archiveStatus()?.name??context().chatMetadata?.tisya_engine?.archive_book?.name??''});},listGlobalBooks:async()=>{const current=matrixHost.archiveStatus()?.name,out=[];for(const name of await chatArchiveBooks.listBooks()){if(name===current)continue;const data=await chatArchiveBooks.readBook(name);if(!Object.values(data?.entries??{}).some(row=>row.extensions?.tisyaChatArchive||row.extensions?.tisyaObjectArchive||row.extensions?.tisyaArchiveRecord))out.push(name);}return out;},onCopyToGlobal:async({archiveId,targetBook,visibleValues=null})=>{const meta=context().chatMetadata?.tisya_engine,archiveBook=meta?.archive_book?.name;if(!meta?.chat_uid||!archiveBook)throw Error('当前聊天尚未绑定三合一存档书');return copyArchiveRecordToGlobal({books:chatArchiveBooks,archiveBook,archiveId,targetBook,visibleValues,owner:{id:meta.chat_uid,key:meta.owner_chat_key,meta}});},onError:visualError,onRequestLeave:current=>confirmComponentLeave(current),getMotion:()=>motionEnabled,setMotion:value=>{motionEnabled=!!value;void saveInterfaceSettings({...settings(),动态效果:motionEnabled});},getThemes:()=>workshopPackages.themes(),getTheme:()=>({night:settings().界面夜间模式===true,family:settings().界面主题族??'tisya',background:settings().正文背景??{}}),setTheme:async value=>{await saveInterfaceSettings({...settings(),界面夜间模式:!!value.night,界面主题族:value.family??'tisya',正文背景:value.background});}});
const unsubscribeWorldlinePanels=matrixDatabase.subscribe((receipt,owner,delta)=>{
 if(owner&&owner!==context().chatMetadata?.tisya_engine?.chat_uid)return;
 journeyDataVersion++;
 schedulePanels(receipt,owner,delta);
});
const tableService=createTableService({conditionService,matrixDatabase,matrixHost,mediaAtlas:chatMedia,books:sourceBooks,creator:{draft:(...args)=>matrixCreator.draft(...args),save:(...args)=>matrixCreator.save(...args)},projectToolTurns,persona:personaGateway,store:configStore,getContext:context,request:(...args)=>configHost.request(...args),nativeConfig:nativeConfiguration,getConfigurationChoices:()=>({connections:configHost.connections(),presets:configHost.presets()}),interfaceConfig:{read:()=>interfaceSnapshot(settings()),save:saveAssistantConfiguration},openReviewWorkflow:()=>turnReviewUI.openWorkbench('backfill'),vector:createNativeVectors({getContext:context}),setPrompt:(text,filter)=>{setExtensionPrompt('tisya_style_rules','',1,1,false,0);setExtensionPrompt('tisya_table_context',text,1,1,false,0,filter);}});
const worldbookConditions=createWorldbookConditionGate({getContext:context,engine:conditionService,onError:error});
const builtinBooks=createNativeBuiltinBooks({native:worldInfoNative,getContext:context,persistSettings:saveSettings,assertIdle});
const matrixCreator=createMatrixCreator({sourceBooks,database:matrixDatabase,getContext:context,request:(...args)=>configHost.request(...args),ensureDatabase:ensureMatrixDatabase,assertIdle,readCharacterBindings:avatar=>{const c=context(),id=c.characters.findIndex(card=>card.avatar===avatar),card=c.characters[id];if(!card)throw Error('角色卡来源已变化，请重新生成草稿。');const filename=getCharaFilename(id);return {primary:(card.data??card).extensions?.world??'',additional:worldInfoNative.world_info?.charLore?.find(row=>row.name===filename)?.extraBooks??[]};}});
function storyRoles(){return createStoryIdentity({sourceBooks,config:matrixHost.config,getContext:context,assertIdle,database:matrixDatabase,builtins:builtinBooks,creator:matrixCreator});}
const presentationMedia=createPhonePresentationMedia({indexedDB:window.indexedDB,URL:window.URL,getContextKey:()=>phoneChatKey(context())});
const extensionPresentation=createExtensionPresentationService({document,getContext:context,database:matrixDatabase,books:builtinBooks,phone:{source:message=>phoneTurn.source(message),frame:phoneSnapshot,snapshot:async sourceId=>{const db=await matrixDatabase.peek();if(!db)return null;const archive=decodePhoneDatabase(db.state,{contextKey:db.contextKey,revision:db.revision});return archive?phoneSnapshot(archive,sourceId):null;}},readMedia:presentationMedia.readMedia,releaseMedia:presentationMedia.releaseMedia,getScope:extensionSourceScope,onError:error});
function storyBookSettings(){return {...matrixHost.config.read(),builtinBooks:context().extensionSettings?.tisya_builtin_books?.books};}
let nativeGenerationOpen=false,nativeGenerationPrepared=false,nativeGenerationMatrix=false,preparationError=null;
const isNativePreview=(options,dryRun)=>dryRun===true||options?.dryRun===true;
const replyHealth=createHealth({win:window,chat:()=>context().chat,stats:()=>matrixHost.projectionCacheReport()});
const nativeGenerationDiagnostics={controlRefreshes:0,previewsDeferred:0,finalChecks:0,finalFailures:0};
let nativeAssemblyStarted=null,settlingGeneration=null;
const assemblyVisuals=createGenerationVisuals({apply(held){
 try{chatEffects?.hold(held);}finally{pet?.holdIdle(held);}
 document.body.classList.toggle('tisya-motion-paused',held||!motionEnabled||document.hidden);
 appearance?.refreshMotion?.();
}});
const elapsed=since=>Math.round(performance.now()-since);
// The forms engine owns the main conversation. Other selected presets use the
// native host directly; they must never initialize the retired table ledger.
globalThis.tisyaHistoryInput=async(chat,contextSize,abort,type)=>{
 try{if(!nativeGenerationMatrix||type==='quiet'||type==='impersonate')return null;if(preparationError)throw preparationError;if(!nativeGenerationOpen)return null;return await matrixHost.historyInput(chat,type);}
 catch(e){abort(true);error(e);throw e;}
};
async function finishMainGeneration(){
 assemblyVisuals.release();worldbookConditions.end();
 if(!nativeGenerationOpen)return;
 nativeGenerationOpen=false;nativeGenerationPrepared=false;
 if(!nativeGenerationMatrix){revisionController.ended(false);return;}
 const accepted=matrixHost.accepted(),delegated=!!revisionController.active();
 const epoch=nativeGenerationEpoch;settlingGeneration=epoch;
 if(accepted)replyHealth.mark('reply');
 const settlementVisuals=accepted&&enabled?assemblyVisuals.begin():null;
 const timings=nativeGenerationDiagnostics.timings,started=performance.now();
 if(accepted)try{
  const last=context().chat.at(-1),view=readingProjection(last);
  if(sentDesk?.epoch===epoch&&sentDesk.chat===context().chat&&last&&!last.is_user&&!last.is_system)
   reviewedDesk.set(last,{...sentDesk,text:last.mes,swipe:last.swipe_id});
  const raw=last&&!last.is_user&&!last.is_system?last.mes:null;
  const inspection=view.code&&typeof raw==='string'?inspectMessage(view.source):null;
  const summary=typeof raw==='string'?{
   forms:formHeadingCounts(raw),chars:raw.length,startsReply:/^\s*<reply(?:\s|>)/.test(raw),endsReply:/<\/reply>\s*$/.test(raw),
   recovery:view.code,readableBody:inspection?!!inspection.body?.value?.trim():null,fragment:inspection?.fragment,
  }:null;
  const notice=responseNotice(matrixHost.responseDiagnostic(summary),view.code);
  if(notice)window.toastr?.warning(notice,'缇斯亚 · 回复检查');
 }catch{/* Diagnostics must not interrupt turn settlement. */}
 let outcome=accepted?'commit':'stop';
 try{
  try{return await finishMatrixGeneration({host:matrixHost,revision:revisionController,communication,onError:error});}
  finally{if(!delegated)await phoneTurn.finished({accepted});}
 }catch(e){outcome='failed';throw e;}
 finally{
  assemblyVisuals.release(settlementVisuals);
  if(settlingGeneration===epoch)settlingGeneration=null;
  if(timings)timings.settlementMs=elapsed(started);
  if(nativeGenerationEpoch===epoch)replyHealth.mark(outcome);
 }
}
function error(err) { console.error('[Tisya UI]', err); if(err.tisyaPresetUpdate){showPresetUpdateError(document,window.toastr,err,async()=>{await builtinPreset.update({force:true,activate:true});return defaultActivation.retry();});return;}window.toastr?.error(String(err.message ?? err), '缇斯亚界面'); }
function settings() {
    const s = context().extensionSettings[KEY];
    if (s === undefined) return { 联系人分组: {} };
    if (!s || typeof s !== 'object' || !s.联系人分组 || typeof s.联系人分组 !== 'object' || Array.isArray(s.联系人分组)) throw new Error('缇斯亚界面配置损坏；已停止读取');
    if(s.继续用户消息!==undefined&&typeof s.继续用户消息!=='string')throw new Error('继续设置损坏');
    return s;
}
function getActionMode(){const value=settings().行动建议?.写入方式??'续接输入框';const row=ACTION_MODES.find(row=>row.label===value);if(!row)throw Error('行动写入方式配置损坏');return row.id;}
function setActionMode(mode){const row=ACTION_MODES.find(row=>row.id===mode);if(!row)throw Error('行动写入方式无效');const next=structuredClone(settings());next.行动建议={...(next.行动建议??{}),写入方式:row.label};context().extensionSettings[KEY]=next;context().saveSettingsDebounced();appearance?.refresh();}
const generationOperations=createGenerationOperations({waitForIdle:()=>waitForGenerationIdle()});
const communication=createCommunication({getContext:context,persist:persistConversationMetadata,request:(...args)=>configHost.request(...args),assertIdle,assertEditIdle:assertGenerationIdle,onChange:()=>communicationUI?.refresh()});
const userEditHistory=createUserEditHistory();
const revisionController=createRevisionController({getContext:context,assertIdle,runGeneration:fn=>generationOperations.run(fn),hydrate:hydrateChatMessageSwipes,swipe,deleteSwipe,branch:branchChat,
 stageFork:()=>Promise.resolve(),activateFork:()=>matrixHost.active()?matrixHost.sync():Promise.resolve(),cancelFork:()=>{},
 prepare:async()=>{if(matrixHost.active()){await defaultActivation.ready({syncArchive:false});return matrixHost.sync();}},canSwipe:isMessageSwipeable,overswipe:getOverswipeBehavior,
 setRevision:value=>matrixHost.active()?matrixHost.setRevision(value):undefined,setUserRevision:value=>matrixHost.active()?matrixHost.setUserRevision(value):undefined,
 onRejected:async()=>{try{if(matrixHost.active())await matrixHost.sync();}finally{await phoneTurn.finished({accepted:false});await phoneTurn.reconcile();}},
 archive:async()=>{if(!matrixHost.active())return;try{const result=await matrixHost.acceptCandidate();await phoneTurn.finished({accepted:true});return result;}catch(e){await phoneTurn.finished({accepted:false});throw e;}},
 refresh:(id,message)=>hostNative.updateMessageBlock(id,message,{rerenderMessage:true,transient:false}),
 rememberStyle:(request,message)=>matrixHost.rememberRevisionStyle(request,message),
 feedback:value=>communication.recordFeedback(value),onState:()=>{syncActionStates();schedulePhoneHistory();}});

function beginGenerationBusy(){const c=context();const owner={chat:c.chat,metadata:c.chatMetadata,chatId:c.getCurrentChatId?.()??c.chatId};generationOwner=owner;generationBusy=true;return owner;}
function endGenerationBusy(owner){if(generationOwner===owner){generationOwner=null;generationBusy=false;}}
function generationIsBusy(){if(!generationBusy)return false;if(!generationOwner)return true;const c=context();return generationOwner.chat===c.chat&&generationOwner.metadata===c.chatMetadata&&generationOwner.chatId===(c.getCurrentChatId?.()??c.chatId);}
function assertGenerationIdle() {
    if (isGenerating() || hasActiveAgentRun() || generationIsBusy() || revisionController.active() || communication.busy()) throw new Error('请先等待或停止正在进行的生成');
    nativeIdleGuard?.assertIdle();
}
function assertIdle() {
    assertGenerationIdle();
    if (query('#chat .mes.editing') || query('#chat .edit_textarea')) throw new Error('请先保存或取消消息编辑');
}
function clearReader() {releaseReader?.();releaseReader=null;readerToken=null;}
function checkReadingSource(){
    notebook?.checkCurrent();
    if(readerToken)try{validate(context(),readerToken);}catch{sheet('阅读已失效','<p role="status">原消息或候选已变化，请重新打开阅读。</p>');}
}
function clearNotebook(){closeDirectoryMenu();homeView?.dispose();homeView=null;notebook?.dispose();notebook=null;if(['assistant','tisya-world-seed'].includes(utility?.kind))utility.root.remove();else utility?.dispose();utility=null;}
function close(expectedEpoch = sheetEpoch) { if(expectedEpoch!==sheetEpoch)return;sheetEpoch++;clearReader();revisionEditor?.dispose();revisionEditor=null;if(overlay.open)overlay.close();overlay.replaceChildren();delete overlay._messageToken; }
const refreshShortcut=createRefreshActions({
 owner:()=>context().chatMetadata,mark:replyHealth.mark,confirm:message=>window.confirm(message),reload:()=>window.location.reload(),
 idle(){
  assertIdle();
  if(nativeGenerationOpen||settlingGeneration!==null||tableService.state().busy||identityService.isBusy()||worldSeedService.isBusy())throw Error('请等生成、结算和保存完成');
  for(const panel of [utility,worldDrawer]){
   const gate=panel?.requestLeave?.();if(gate?.allowed===false)throw Error(gate.reason||'请先保存面板修改');
  }
  if(workshopPackages.hasChanges()||characterGroup?.hasDraft()||worldbookConsole?.hasDraft()||identityService.hasPending())throw Error('请先处理尚未保存的修改');
 },
 async clear(){
  extensionPresentation.invalidate();
  nativeDisplay?.clear();
  await Promise.all([clearReaderCache(),matrixHost.clearProjectionCache({refresh:true})]);
 },
 packages:current=>current()?matrixHost.restoreWorkspace({force:true}):false,world:refreshWorldlineConfiguration,
 async paint(){
  refreshVisuals();inputShortcuts?.refresh();
  if(worldDrawer.report().open)await worldDrawer.refresh();
 }
});
async function maintenance(key){
 if(key==='templates'){await worldDrawer.open('extras','templates');return;}
 if(key!=='health')return refreshShortcut(key);
 sheet('性能检测','<p>仅在本机记录生成阶段、耗时、计数和可用的内存读数。点击复制后可粘贴给我排查。</p>'+
  '<textarea readonly rows="13" style="width:100%" aria-label="性能记录"></textarea><button type="button" data-health-copy>复制报告</button>');
 const area=overlay.querySelector('textarea'),copy=overlay.querySelector('[data-health-copy]');
 area.value='缇斯亚 '+VERSION+'\n'+healthText(replyHealth.report());
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(area.value);copy.textContent='已复制';}
  catch{area.focus();area.select();copy.textContent='已选中，请手动复制';}
 };
}
function sheet(title, body) {
    closeDirectoryMenu();sheetEpoch++;
    clearReader();
    overlay.setAttribute('aria-label',title);
    overlay.innerHTML = `<div class="tisya-backdrop"><section class="tisya-sheet"><header><h2>${esc(title)}</h2>${button('关闭','close')}</header>${body}</section></div>`;
    if(!overlay.open)overlay.showModal();
    overlay.querySelector('.tisya-backdrop').addEventListener('click', e => { if (e.target.classList.contains('tisya-backdrop')) close(); });
    return sheetEpoch;
}
function closeNativeDrawers(except=null) {
    for(const entry of drawerEntries(document)) {
        if(entry.element!==except&&drawerIsOpen(entry.element))drawerPart(entry.element, 'toggle')?.click();
    }
}
function hidePage() {hideFullPanels(document);const wasOpen=root.classList.contains('tisya-page-open');renderEpoch++;clearNotebook();root.querySelector('.tisya-page').replaceChildren();root.classList.remove('tisya-page-open');if(wasOpen)refreshMotionOnly();}
let worldbookConsole=null,characterGroup=null;
const personaSlotHost=createNativePersonaSlotHost({native:personaNative,getContext:context,defaultAvatar:()=>hostNative.default_user_avatar});
const identityService=createIdentityService({slotHost:personaSlotHost,matrixDatabase,getContext:context,getAvatar:()=>user_avatar,applyActive:(id,name)=>{initUserAvatar(id);setUserName(name,{toastPersonaNameChange:false});setPersonaDescription();},persistSettings:saveSettings,persistChat:()=>{const c=context();return persistConversationMetadata(c,{id:c.chatId,character:c.characterId,group:c.groupId,meta:c.chatMetadata});},afterSelect:()=>Promise.resolve(),assertIdle:()=>{assertIdle();if(tableService.state().busy)throw Error('缇斯亚任务正在进行，请先完成或停止，再切换用户身份');},validateSelection:()=>Promise.resolve(),convertCharacter:async id=>{const i=context().characters.findIndex(c=>c.avatar===id);if(i<0)throw Error('角色已不存在');return convertCharacterToPersona(i);},openNative:()=>nativeDrawerOriginal('persona-management-button'),openPage:()=>openIdentity(),onChanged:()=>{tableService.clear({scope:'generation',reason:'用户身份已改变'});const active=identityService.read(),reference=active.personas.find(row=>row.id===active.active)?.descriptor?.tisyaMatrixOrigin;if(reference?.entityId)void worldlineConfig.read().then(current=>{if(current.user_ref===reference.entityId)return null;current.user_ref=reference.entityId;return worldlineConfig.save(current);}).catch(visualError);worldbookConsole?.refreshContext();const c=context(),event=c.eventTypes?.PERSONA_CHANGED;if(event)Promise.resolve(c.eventSource.emit(event,user_avatar)).catch(error);}});
const initializationService=createInitializationService({identity:identityService,worldline:worldlineConfig,
 database:{read:matrixHost.readDatabase,commit:matrixHost.commitDatabase},workspace:worldlineWorkspace,getBinding:currentStoryBinding,
 archiveName:()=>matrixHost.archiveStatus()?.name??context().chatMetadata?.tisya_engine?.archive_book?.name??'',
 capture:()=>{const visit=captureOpening(context());return ()=>!hostDisposed&&matchesOpening(visit);}
});
let worldSeedView=null;
const worldSeedService=createWorldSeedService({getContext:context,persist:saveSettings,assertIdle:()=>{assertIdle();if(tableService.state().busy||identityService.isBusy())throw Error('请先完成正在进行的创作任务');},createCarrier:plan=>ensureCharacterGroup().dispatch('create',{type:'character',name:plan.name,seed:plan.id}),findCarrier:seed=>ensureCharacterGroup().dispatch('findWorldSeed',{seed}),openCarrier:async id=>{await ensureCharacterGroup().dispatch('openChat',{type:'character',id});if(!context().chatId)await ensureCharacterGroup().dispatch('newChat',{type:'character',id,deleteCurrent:false});}});
function deskScope(){
  const c=context(),binding=phoneBindingSelection(),last=c.chat?.at(-1);
  return {key:phoneChatKey(c),metadata:c.chatMetadata,chat:c.chat,user:c.name1,binding,extensions:extensionSourceScope(),
   selection:JSON.stringify([binding,activeNativeCards().map(card=>card.avatar).sort()]),
   anchor:JSON.stringify([c.chat?.length,last?.extra?.tisya_engine?.uid,last?.swipe_id]),tail:last?.mes};
}
function deskService(){
 return createPhoneWorkspace({
  database:{read:matrixDatabase.read,record:matrixHost.readPhoneDeskRecord,commit:(patch,guard)=>matrixHost.commitDatabase(patch,{assertCurrent:guard})},
  ensure:async guard=>{await matrixHost.ensureBound({assertCurrent:guard});guard();return matrixHost.readDatabase()},
  getScope:deskScope,verifyStory:binding=>readProseIdentity(context(),binding),getCards:activeNativeCards,connections:()=>configHost.connections(),assertIdle,
  request:input=>configHost.phoneRequest(input),
  getPlanningContext:async (state,binding)=>phonePlanningContext(matrixHost.config.read(),state,(await matrixHost.readGlobalPreferences())?.state,binding),
  getPersona:async state=>phonePersona(matrixHost.config.read(),state,(await matrixHost.readGlobalPreferences())?.state)
 });
}
function deviceScope(){
 const s=deskScope();
 return {key:companionKey(s),binding:s.binding,uid:s.metadata?.tisya_engine?.chat_uid};
}
const phonePin={
 latest:node=>{
  const list=context().chat;
  return !!list&&Number(node.getAttribute('mesid'))===list.findLastIndex(m=>m&&!m.is_user&&!m.is_system);
 },
 scope:deviceScope,
 read:({key,binding,uid},receipt,owner)=>uid&&uid===owner&&receipt?.bundle?.state
   ?phoneIndicator(receipt.bundle.state,key,binding):matrixHost.readPhoneIndicator(key,binding),
 subscribe:matrixDatabase.subscribe,open:()=>openPhoneDesk({unread:true})
};
async function currentDeskLife(){
 const selection=phoneBindingSelection();
 if(!selection.world||!selection.character)return null;
 const service=await getPhoneService(context(),{requireExisting:true,refresh:false}),life=service?.readLife?.();
 if(!life)return null;
 if(selection.world.database&&selection.character.database)
  return life.world.id===selection.world.worldId&&life.state.identity.personId===selection.character.entityId?life:null;
 return JSON.stringify(life.binding)===JSON.stringify(selection)?life:null;
}
function deskAvatar(r){
 if(r.self)return user_avatar?'/User Avatars/'+encodeURIComponent(user_avatar):'';
 const card=activeNativeCards().find(c=>c.avatar&&stableId(['card',c.avatar])===r.key);
 return card?getThumbnailUrl('avatar',card.avatar):chatMedia.avatar(r.fields.name)?.url||'';
}
function mountDevice(id){
 close();closeNativeDrawers();hidePage();
 const device=phoneSurface(document,id,async()=>{
  const current=utility;
  if(current?.device===device&&await confirmComponentLeave(current)&&current===utility)hidePage();
 },{motion:motionEnabled});
 return device;
}
async function openPhoneDesk({unread=false,schedule=false}={}){
 const service=deskService();
 if(!await mayLeaveUtility()){service.dispose();return false;}
 service.current();
 const device=mountDevice('tisya-phone-desk');
 try{
 const desk=mountPhoneDesk(device.screen,{unread,schedule,onFrame:device.frame,avatar:deskAvatar,getLife:currentDeskLife,
  openExtensions:async()=>{if(await mayLeaveUtility()){hidePage();await worldDrawer.open('extras','templates')}},
  hostContext:context,
  service,openChat:()=>{hidePage();query('#send_textarea')?.focus()},
  openNetwork:()=>openVirtualPhone(),openIdentity:async()=>{if(await confirmComponentLeave(utility)){hidePage();await openIdentity()}},
  openLife:(appId='home')=>{const s=phoneBindingSelection();return s.world&&s.character?openVirtualPhone({appId}):(hidePage(),openIdentity())}
 });
 utility={...desk,device,dispose(){try{desk.dispose()}finally{device.dispose()}}};
 }catch(e){device.dispose();service.dispose();throw e}
 return true;
}
function phoneBindingSelection(){
 const c=context(),story=matrixHost.config.read().story??{},ref=value=>value?.database?{database:true,...(value.worldId?{worldId:value.worldId}:{}),...(value.entityId?{entityId:value.entityId}:{}),...(value.dossierId?{dossierId:value.dossierId}:{})}:value?{book:value.book,uid:String(value.uid)}:null;
 return {world:ref(story.phoneWorld),character:ref(storyAvatar({story}).binding),carrier:c.groupId?{kind:'group',id:String(c.groupId)}:{kind:'character',id:c.characters?.[c.characterId]?.avatar??String(c.characterId??'')},persona:String(user_avatar??'')};
}
function phoneSelectionKey(){return JSON.stringify(phoneBindingSelection());}
async function initializeLifeForCurrentSelection(service){
 const c=context(),key=phoneChatKey(c),metadata=c.chatMetadata,chat=c.chat,captured=phoneSelectionKey();
 const assertCurrent=()=>{const live=context();if(phoneChatKey(live)!==key||live.chatMetadata!==metadata||live.chat!==chat){const error=Error('聊天已切换，请在当前聊天重新打开手机。');error.code='PHONE_CONTEXT_CHANGED';throw error;}if(phoneSelectionKey()!==captured){const error=Error('角色或世界选择已变化，请重新打开手机。');error.code='PHONE_SELECTION_CHANGED';throw error;}};
 const roles=storyRoles(),profile=await roles.phoneProfile();assertCurrent();
 if(!profile){if(service.readLife())throw Error('请选择这份手机进度原本绑定的角色档案和世界定义；原进度已保留。');return null;}
 const selection=phoneBindingSelection();
 if(profile.database){await service.refresh();assertCurrent();const snapshot=await matrixDatabase.read();assertCurrent();const normalized=readPhoneDatabaseProfile(snapshot.state,{worldId:profile.worldId,entityId:profile.entityId,dossierId:profile.dossierId});if(!normalized)throw Error('请先在表单中填写所选角色与世界的手机初态；已有数据不会被默认值覆盖。');if(normalized.life)return normalized.life;return service.initLife({...normalized,binding:selection},{assertCurrent});}
 throw Error('手机需要当前表单中的人物和世界设置。');
}
function phoneDesktop(){
 const service=phoneServices.get(phoneChatKey(context()))?.service,life=service?.readLife?.(),selection=phoneBindingSelection();
 const matches=life&&(selection.world?.database&&selection.character?.database?life.world.id===selection.world.worldId&&life.state.identity.personId===selection.character.entityId:JSON.stringify(life.binding)===JSON.stringify(selection));
 if(!matches)return {title:'生活手机',subtitle:'按世界设定启用应用',apps:selection.world&&selection.character?[{id:'home',name:'打开手机'}]:[{id:'setup',name:'设置手机'}],emptyLabel:'选择角色与手机世界'};
 const names={weibo:'微博',wallet:'钱包',shop:'商城',food:'外卖',album:'相册',music:'音乐',map:'地图',calendar:'日历'};
 return {title:life.world.name,subtitle:'当前角色的生活应用',theme:life.world.theme,apps:life.world.apps.map(id=>({id,name:life.world.appNames?.[id]??names[id]??id})),emptyLabel:'当前世界未启用应用'};
}
async function openVirtualPhone({docId,appId}={}){
 const c=context(),key=phoneChatKey(c),metadata=c.chatMetadata,chat=c.chat,ownsCurrent=()=>{const live=context();return phoneChatKey(live)===key&&live.chatMetadata===metadata&&live.chat===chat;};
 if(!await mayLeaveUtility()||!ownsCurrent())return false;let service;try{service=await getPhoneService(c);if(!ownsCurrent())return false;if(!service)throw Error('当前正在生成，请稍后重试打开手机。');if(appId){
   const life=await initializeLifeForCurrentSelection(service);
   if(appId!=='home'&&life?.world?.apps&&!life.world.apps.includes(appId)){
    if(!ownsCurrent())return false;
    window.toastr?.info('当前世界未启用这个应用，请在生活应用中查看已开启项目。','缇斯亚');
    appId='home';
   }
  }}catch(cause){
  if(!ownsCurrent())return false;
  const origin=cause.details?.initializationSources?.find(row=>row.index>=0),detached=cause.code==='PHONE_DATABASE_DETACHED';
  const help=detached?(origin?'手机初始化所依据的历史与当前分支不一致。可回到第 '+(origin.index+1)+' 楼核对回复与候选；原进度已保留。':'手机初始化所在的历史目前不可定位；原进度已保留。请核对聊天来源。'):'原手机进度已保留。请核对当前人物、世界和聊天来源后重试。';
  close();closeNativeDrawers();hideAllPanels(document);renderEpoch++;page('手机待核对','<section class="tisya-sub-card" role="alert"><h3>手机暂时未打开</h3><p>'+esc(cause.message)+'</p><p>'+esc(help)+(origin?.problem?' '+esc(origin.problem):'')+'</p><div class="tisya-actions"><button type="button" data-phone-retry>重试</button>'+(origin?'<button type="button" data-phone-origin>查看初始化楼层</button>':'')+'<button type="button" data-phone-identity>核对身份与世界</button><button type="button" data-phone-dismiss>返回</button></div></section>');
  if(origin)query('[data-phone-origin]').onclick=()=>revealPhoneOrigin({document,context,ownsCurrent,messageUid:origin.messageUid,native:hostNative,beforeReveal:hidePage}).catch(cause=>{if(ownsCurrent())error(cause);});
  query('[data-phone-retry]').onclick=()=>openVirtualPhone({docId,appId}).catch(error);query('[data-phone-identity]').onclick=()=>openIdentity().catch(error);query('[data-phone-dismiss]').onclick=()=>hidePage();return false;
 }
 if(!ownsCurrent())return false;
 close();closeNativeDrawers();hideAllPanels(document);renderEpoch++;
 const device=mountDevice('tisya-phone-host-slot');
 const media=deskService();media.media().then(({profile})=>device.frame(profile.frame)).catch(()=>{}).finally(()=>media.dispose());
 const frame=document.createElement('iframe'),url=new URL('./phone.html',import.meta.url);url.searchParams.set('chat',key);if(typeof docId==='string'&&docId)url.searchParams.set('doc',docId);if(appId)url.searchParams.set('app',appId);
 frame.src=url.href;frame.title='缇斯亚虚拟手机';frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');frame.style.cssText='display:block;width:100%;height:100%;min-height:0;border:0;border-radius:0;background:#f4f5f1';
 device.screen.append(frame);utility={kind:'phone',device,root:frame,requestLeave(){return frame.contentWindow?.tisyaPhoneApp?.requestLeave?.()??{allowed:true};},dispose(){try{frame.contentWindow?.tisyaPhoneApp?.dispose?.()}finally{frame.remove();device.dispose()}}};return true;
}
async function openWorldSeed(){
 if(!await mayLeaveUtility())return false;assertIdle();close();closeNativeDrawers();renderEpoch++;page('从点子开世界','<div id="tisya-world-seed-slot"></div>');
 if(!worldSeedView)worldSeedView=mountWorldSeed(document,query('#tisya-world-seed-slot'),{service:worldSeedService,onReady:result=>openAssistant('genesis',result.goal),onClose:()=>nav()});else query('#tisya-world-seed-slot').append(worldSeedView.root);utility=worldSeedView;return true;
}
async function openIdentity(options=null){
 if(options?.creationKind)return openAssistant(options.creationKind==='world'?'genesis':'idea',options.goal??'',{kind:options.creationKind,...options});
 if(!await mayLeaveUtility())return false;close();closeNativeDrawers();hideAllPanels(document);return worldDrawer.open('identity');
}

async function openAssistant(task=null,initialGoal='',creationOptions=null){
 if(!await mayLeaveUtility())return false;
 if(!context().chatId)return openWorldSeed();
 const key=configStore.read().key;renderEpoch++;page('与缇斯亚一起创作','<div id="tisya-assistant-slot"></div>');
 let view=assistantViews.get(key);if(!view){view=mountAssistantApp(document,query('#tisya-assistant-slot'),{service:tableService,identity:identityService,store:configStore,initialGoal,mountCreation:(_document,node,options)=>mountMatrixCreation(document,node,{identity:identityService,config:matrixHost.config,roles:storyRoles(),initialCreation:options,onClose:()=>hidePage()}),onClose:()=>hidePage(),onNative:()=>nativeDrawerOriginal('persona-management-button'),onWorldbook:()=>openWorldbook(),onAtlas:()=>openArchiveAtlas(),onMediaManage:()=>openSettings('resources'),onStyle:()=>openSettings('tables','output'),onIdentity:ref=>openIdentity(ref),onSaved:()=>{appearance?.refresh();decorate();}});assistantViews.set(key,view);utility=view;view.navigate(task??'idea',initialGoal,creationOptions).catch(error);}else{query('#tisya-assistant-slot').append(view.root);utility=view;view.resume();if(task)view.navigate(task,initialGoal,creationOptions).catch(error);}return true;
}

async function returnToSettings(){if(!await mayLeaveUtility())return false;nav();return true;}
function ensureCharacterGroup(){characterGroup??=createCharacterGroupHost({document,withChatName:task=>defaultActivation.withChatName(task),pins:{read:(type,id)=>directoryEntry(settings(),{avatar:type==='group'?'group:'+id:id}).置顶,write:async(type,id,enabled)=>saveInterfaceSettings(changeDirectory(settings(),directoryToken({avatar:type==='group'?'group:'+id:id}),{置顶:enabled?Date.now():null}))},getContext:context,assertIdle,persistSettings:saveSettings,onError:error,onSettings:returnToSettings,worldbookBlocked:()=>!!worldbookConsole?.hasDraft()||!!worldbookConsole?.isBusy(),openWorldbook:async id=>openWorldbook(id)});characterGroup.identity.connect(identityService);return characterGroup;}
function openCharacterGroup(type='character',id,panel){close();closeNativeDrawers();ensureCharacterGroup().open({type,id,panel});}

function openWorldbook(characterId){close();closeNativeDrawers();worldbookConsole??=createWorldbookConsole({onSaved:()=>matrixHost.bookTables.refresh(),conditionEngine:worldbookConditions,document,getContext:context,persistSettings:saveSettings,onError:error,onSettings:returnToSettings,openNative:()=>nativeDrawerOriginal('WI-SP-button'),characterLinks:ensureCharacterGroup().bindings});worldbookConsole.open(characterId);}
function nativeDrawer(key){if(key==='persona-management-button')return openIdentity();if(key==='WI-SP-button')return openWorldbook();return nativeDrawerOriginal(key)}
function nativeDrawerOriginal(key) {
    const entry=drawerEntries(document).find(entry=>entry.key===key);
    const target=drawerPart(entry?.element, 'toggle');
    if(!target)throw new Error('此版本缺少对应的原生入口');
    close();hideAllPanels(document); closeNativeDrawers(entry.element);
    if(!entry.element.querySelector(':scope > .openDrawer'))target.click();
}
function showPresetUpdate(){
 page('Tisya 预设更新','<div id="tisya-preset-update-page"></div>');
 presetPageControl?.dispose();presetPageControl=mountPresetUpdateControl(root.querySelector('#tisya-preset-update-page'),builtinPreset,{onError:error,onOpenPresets:()=>nativeDrawerOriginal('ai-config-button'),onOpenExtensions:()=>nativeDrawerOriginal('extensions-settings-button')});
}
function nativeControl(selector) {
    const target = query(selector);
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') throw new Error('原生操作当前不可用');
    close(); closeNativeDrawers(); hidePage();
    target.focus({preventScroll:true});
    target.click();
}
function sectionNode(selector){return selector.startsWith('.')?query(selector):document.getElementById(selector);}
function extensionSection(key) {
    const entry=SECTIONS.find(([id])=>id===key);
    const section=entry&&sectionNode(entry[1]);
    const toggle=section?.querySelector('.inline-drawer-toggle');
    if(!toggle)throw new Error('该扩展尚未就绪，可从“全部扩展与自动化”查看');
    nativeDrawer('extensions-settings-button');
    if(toggle.querySelector('.inline-drawer-icon.down'))toggle.click();
    requestAnimationFrame(()=>{if(enabled&&section.isConnected)section.scrollIntoView({block:'start',behavior:'auto'});});
}
function showSelectionDiagnostic(){
 const data={version:VERSION,managedSurface:managed,operation:uiOperations.state(),selection:chatSelectionDiagnostic()};
 page('会话进入诊断',`<p>${esc(chatSelectionSummary())}</p><p>只读取当前操作状态，不读取正文、不调用模型、不修改存档。</p><pre style="white-space:pre-wrap;user-select:text" id="tisya-selection-diagnostic">${esc(JSON.stringify(data,null,2))}</pre><div>${button('刷新诊断','selection-diagnostic')}${button('复制诊断','selection-diagnostic-copy')}</div>`);
}
function nav(refresh=false) {
    const fullscreen=query('#option_toggle_fullscreen'),immersive=immersiveSupported(window);
    const rows=settingsDestinations({fullscreen:immersive||!!(fullscreen&&!fullscreen.classList.contains('displayNone')),fullscreenLabel:immersive?(immersiveState(window)?'退出沉浸全屏':'沉浸全屏'):'切换系统全屏',pet:pet?.isVisible(),motion:motionEnabled,extra:drawerEntries(document)});
    const options={identityName:identityService.read().personas.find(p=>p.id===identityService.read().active)?.name??'尚未选择身份',rows,version:VERSION,fontState,styleVersion:getComputedStyle(document.body).getPropertyValue('--tisya-style-version').replace(/["']/g,'').trim()};
    const existing=root.querySelector('#tisya-settings-home');if(existing){close();closeNativeDrawers();hideFullPanels(document);mountSettingsHome(existing,options);return;}
    renderEpoch++;page('设置','<div id="tisya-settings-home"></div>');
    mountSettingsHome(root.querySelector('#tisya-settings-home'),options);
}

function nativePanelAction(selector){
    const target=query(selector);
    if(!target||target.disabled||target.getAttribute('aria-disabled')==='true')throw Error('原生管理入口尚未就绪');
    nativeDrawer('rightNavHolder');target.click();
}
function groupPage(){
    renderEpoch++;
    const c=context(),groups=Array.isArray(c.groups)?c.groups:[];
    page('群聊',`<p class="tisya-page-intro">让不同的声音，在此相逢。</p><label class="tisya-sub-search">${iconMarkup('search')}<input class="tisya-search" placeholder="搜索群聊或成员" aria-label="搜索群聊"></label><section class="tisya-sub-card">${[...groups].sort((a,b)=>Number(!!b.fav)-Number(!!a.fav)).map(g=>{
        const members=(g.members??[]).map(avatar=>c.characters.find(x=>x.avatar===avatar||x.name===avatar)).filter(Boolean);
        const id=encodeURIComponent(String(g.id)),name=String(g.name||'未命名群聊');
        return `<div class="tisya-group-row" data-group="${esc(id)}" data-search="${esc([name,...members.map(m=>m.name)].join(' ').toLowerCase())}"><button class="tisya-group-open" type="button" data-tisya-action="group-open:${id}"><span class="tisya-group-avatars">${members.slice(0,3).map(m=>`<img src="${esc(getThumbnailUrl('avatar',m.avatar))}" alt="" loading="lazy">`).join('')||iconMarkup('group')}</span><span><strong>${esc(name)}</strong><small>${g.fav?'收藏 · ':''}${members.length} 位角色 · ${(g.chats??[]).length} 段会话</small></span></button><button type="button" class="tisya-directory-menu" data-tisya-action="group-menu:${id}" aria-expanded="false" aria-label="${esc(name)}操作菜单">&gt;</button></div>`;
    }).join('')||'<p class="tisya-empty">尚无群聊。</p>'}</section><footer>${button('创建群聊','group-create')}</footer>`);
}
function groupTarget(id){const group=context().groups?.find(g=>String(g.id)===decodeURIComponent(id));if(!group)throw Error('群聊已变化，请刷新');return group;}
function groupMenu(id){
    groupTarget(id);const row=[...root.querySelectorAll('[data-group]')].find(n=>n.dataset.group===id);if(!row)throw Error('群聊页面已变化');
    const open=row.querySelector('.tisya-directory-inline');
    root.querySelectorAll('.tisya-group-row .tisya-directory-inline').forEach(n=>n.remove());
    root.querySelectorAll('[data-tisya-action^="group-menu:"]').forEach(n=>n.setAttribute('aria-expanded','false'));
    if(open)return;
    const panel=document.createElement('div');panel.className='tisya-directory-inline';panel.setAttribute('role','group');panel.setAttribute('aria-label','群聊管理');
    panel.innerHTML=`<div class="tisya-directory-buttons">${button('资料与成员管理',`group-edit:${id}`)}${button('收起',`group-menu:${id}`)}</div>`;row.append(panel);row.querySelector('[aria-expanded]').setAttribute('aria-expanded','true');
}
async function openGroup(id){
    assertIdle();const group=groupTarget(id),epoch=renderEpoch;
    if(typeof context().openGroupChat!=='function')throw Error('此版本缺少群聊读取入口');
    await context().openGroupChat(group.id,group.chat_id);
    if(String(context().groupId)!==String(group.id))throw Error('宿主未切换到目标群聊');
    if(enabled&&epoch===renderEpoch){closeNativeDrawers();hidePage();}
}
function page(title, html) {
    presetPageControl?.dispose();presetPageControl=null;
    const wasOpen=root.classList.contains('tisya-page-open');
    hideFullPanels(document);clearNotebook();close();closeNativeDrawers();root.classList.add('tisya-page-open');if(!wasOpen)refreshMotionOnly();
    root.querySelector('.tisya-page').innerHTML = `<header class="tisya-sub-header">${button('‹ 会话','home')}<span>TISYA</span>${button('聊天 ›','chat')}</header><h2 class="tisya-sub-title">${esc(title)}</h2>${html}`;
    root.querySelector('.tisya-page').scrollTop=0;
    return renderEpoch;
}
function afterPaint(){return new Promise(resolve=>{if(typeof window.requestAnimationFrame==='function')window.requestAnimationFrame(()=>window.setTimeout(resolve,0));else window.setTimeout(resolve,0);});}
function openNotebook(mode){
    renderEpoch++;
    page(mode==='memory'?'公开记忆':'会话手记',`<nav class="tisya-sub-tabs" aria-label="记录分类">${button('会话手记','notes')}${button('公开记忆','memory')}</nav><div id="tisya-notebook"></div>`);
    notebook=mountNotebook(document,query('#tisya-notebook'),{getContext:context,getDisplay,mode,onRead:openReader,onError:error,onLocate:token=>{
        const node=nodeFor(token);close();closeNativeDrawers();hidePage();node.scrollIntoView({block:'start',behavior:'auto'});
    }});
}
function presetSource(){const c=context();return {identity:[c.chatCompletionSettings?.preset_settings_openai,query('#settings_preset_openai')?.value,c.characterId,c.groupId],prompts:c.chatCompletionSettings?.prompts??[],order:promptManager?.getPromptOrderForCharacter(promptManager.activeCharacter)??[]};}
async function persistConversationMetadata(c,t){return enqueueChatSave(async()=>{
 const live=context();if(live.chatId!==t.id||live.characterId!==t.character||live.groupId!==t.group||live.chatMetadata!==t.meta)throw Error('聊天已切换，旧页面未写入新聊天。');
 const metadata=persistedChatMetadata();
 if(typeof metadata.integrity!=='string'||!metadata.integrity.length)throw Object.assign(Error('聊天数据尚未载入完成，本次未写入；请等聊天打开后重试。'),{code:'HOST_CHAT_LOADING'});
 try{if(t.group){await saveGroupChatMetadata({id:t.id,chatMetadata:metadata});}else{const card=c.characters[t.character];if(!card||card.chat!==t.id)throw Error('聊天目标已变化。');await saveCharacterChatMetadata({characterName:card.name,avatarUrl:card.avatar,fileName:t.id,chatMetadata:metadata});}}
 catch(cause){throw describeChatMetadataFailure(cause,{group:!!t.group,hasIntegrity:typeof metadata.integrity==='string'&&metadata.integrity.length>0});}return true;
 });}

async function saveAssistantConfiguration({data,revision,key,value,expected}){
 assertIdle();if(JSON.stringify(settings())!==expected)throw Error('界面配置已变化，请重新让助手核对');validateInterfaceSettings(value);
 const c=context(),previous=c.extensionSettings[KEY],beforeConfig=c.extensionSettings.缇斯亚配置;c.extensionSettings[KEY]=value;
 try{await configStore.save(data,revision,key);}catch(e){if(c.extensionSettings[KEY]===value&&c.extensionSettings.缇斯亚配置===beforeConfig){if(previous===undefined)delete c.extensionSettings[KEY];else c.extensionSettings[KEY]=previous;}throw e;}
 motionEnabled=settings().动态效果!==false;if(pet&&pet.isVisible()!==(settings().显示桌宠!==false))pet.setVisible(settings().显示桌宠!==false);refreshVisuals();inputShortcuts?.refresh();messageNavigation?.update();decorate();
}
async function saveInterfaceSettings(next){assertIdle();validateInterfaceSettings(next);const previous=settings();context().extensionSettings[KEY]=next;refreshVisuals();try{if(await saveSettings()!==true)throw Error('宿主尚未确认保存');}catch(e){if(context().extensionSettings[KEY]===next)context().extensionSettings[KEY]=previous;refreshVisuals();throw Error('保存未完成，草稿保留：'+e.message);}}
const chatLoading=createChatLoadingController({powerUser:power_user,persist:saveSettings,assertIdle,isBounded:isBoundedChatSurfaceView,clearCache:async()=>{await Promise.all([clearReaderCache(),matrixHost.clearProjectionCache()]);nativeDisplay?.clear();},onApplied:count=>{for(const id of ['chat_truncation','chat_truncation_counter']){const input=document.getElementById(id);if(input)input.value=String(count);}}});
let styleNotice=null;
const offeredStyles=new WeakSet();
function offerStoryStyle(activation){
 const c=context();
 if(activation?.status!=='created'||activation.key!==matrixHost.config.read().contextKey||c.chat?.some(m=>m.is_user)||offeredStyles.has(c.chatMetadata))return;
 offeredStyles.add(c.chatMetadata);
 styleNotice?.remove();
 const note=document.createElement('aside');styleNotice=note;
 note.setAttribute('aria-label','新故事文风');note.style.cssText='position:fixed;z-index:2000;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + 54px);box-sizing:border-box;width:min(92vw,400px);padding:12px 16px;border-radius:12px;background:#092c26;color:#fff7da;box-shadow:0 4px 18px #0004;line-height:1.7';
 note.append('新故事要沿用其他卡的文风吗？',document.createElement('br'));
 for(const [label,choose]of [['选方案或继承',true],['跳过',false]]){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='padding:6px 12px;border-radius:8px;margin:6px 8px 0 0;background:'+(choose?'#f6d688;color:#10271c':'transparent;color:inherit');
  b.onclick=()=>{note.remove();if(choose&&context().chatMetadata===c.chatMetadata)void openSettings('play','profiles').catch(error);};note.append(b);
 }
 document.body.append(note);
}
async function openSettings(tab='play',initialView=''){
 if(!await mayLeaveUtility())return false;
 if(tab==='resources')return worldDrawer.open('resources');
 if(tab==='packages')return worldDrawer.open('packages');
 if(tab==='tables'&&['assistant','genesis','foundation','core','style'].includes(initialView))return openAssistant(initialView==='core'?'core-assets':initialView);
 if(tab==='theme'){renderEpoch++;page('外观工坊','<div id="tisya-theme-workbench"></div>');utility=mountThemeWorkbench(document,query('#tisya-theme-workbench'),{getSettings:settings,saveAppearance:async(owner,value)=>saveInterfaceSettings(withAppearanceOverrides(settings(),owner,value)),saveAppearanceProfiles:async bank=>saveInterfaceSettings({...settings(),外观方案:bank}),fontService:fontsService(),onThemeFamily:async family=>saveInterfaceSettings({...settings(),界面主题族:family}),themeService:{themes:()=>workshopPackages.themes(),fonts:()=>workshopPackages.fonts(),effects:()=>workshopPackages.effects()},onError:error});return;}
 if(!context().chatId){renderEpoch++;page('缇斯亚功能','<section class="tisya-sub-card"><h3>先打开一段会话</h3><p>这些设置跟随当前故事保存。选择角色或群聊的会话后，再回来继续。</p><div class="tisya-directory-buttons">'+button('角色会话','contacts')+button('群聊会话','groups')+'</div></section>');return;}
 renderEpoch++;const epoch=page('缇斯亚 · 设置中心','<div id="tisya-settings-app"><p class="tisya-note">正在展开设置…</p></div>');
 await afterPaint();if(epoch!==renderEpoch)return false;
 utility=mountMatrixConfiguration(document,query('#tisya-settings-app'),{service:matrixConfigurationService(matrixHost,tableService,{openStyleProfiles:initialView==='profiles',openReviewPreferences,mediaAtlas:chatMedia,mediaCache,audio:audioController,worldlineConfig,workshopDraft:workspacePackages,ensureBound:()=>defaultActivation.retry(),getThemeMode:()=>settings().界面夜间模式===true,saveThemeMode:value=>saveInterfaceSettings({...settings(),界面夜间模式:!!value})}),onError:error,onClose:()=>hidePage(),onIdentity:()=>openIdentity(),onCreateUser:worldline=>openAssistant('idea','按当前世界线 '+worldline.worldline_ref+' 创建新的用户角色；填写完整人物档案，并保留当前 NPC 关注对象不变。',{kind:'character',worldline}),onAppearance:()=>openSettings('theme'),onNative:()=>nativeDrawer('sys-settings-button'),onConnections:()=>nativeDrawerOriginal('ai-config-button'),onFormatting:()=>nativeDrawerOriginal('advanced-formatting-button'),onWorldbook:()=>openWorldbook(),onExtensions:()=>nativeDrawerOriginal('extensions-settings-button'),onAtlas:()=>openArchiveAtlas(),onBookTables:openBookTables,onContext:()=>openContextInspector(),onCache:()=>openChatLoading(),onStyleRules:()=>openAssistant('style'),initialTab:tab,initialTable:initialView==='output'?'T_PREF_OUTPUT_CONFIG':undefined});utility.ready.catch(error);

}
function openDisplaySettings(){return openSettings('theme');}
async function openContextInspector(){
 if(!await mayLeaveUtility())return false;
 renderEpoch++;page('请求检查','<div id="tisya-context-inspector"></div>');
 utility=mountContextInspector(document,query('#tisya-context-inspector'),{host:{index:()=>matrixHost.contextIndex(),snapshot:id=>matrixHost.contextSnapshot(id),preview:()=>matrixHost.contextPreview(),snapshots:()=>matrixHost.contextSnapshots(),privateInfo:n=>matrixHost.privateResponseInfo(n),privateResponse:n=>matrixHost.privateResponse(n)},version:VERSION,onClose:()=>nav(),onError:error});
 await utility.ready;return true;
}
function openChatLoading(){renderEpoch++;page('聊天显示与缓存','<div id="tisya-chat-loading"></div>');utility=mountChatLoadingSettings(document,query('#tisya-chat-loading'),{controller:chatLoading});utility.ready?.catch(error);}
async function openArchiveAtlas(target=null){
 if(!await mayLeaveUtility())return false;close();closeNativeDrawers();hideAllPanels(document);return worldDrawer.openRecord(target);
}
function openObjectTypes(){
 renderEpoch++;page('对象类型与能力','<div id="tisya-object-types"></div>');
 utility=mountObjectTypes(query('#tisya-object-types'),{service:matrixHost.objectTypes});
}
function openRecordMacros(){
 renderEpoch++;page('宏与叙事模板','<div id="tisya-record-macros"></div>');
 utility=mountRecordMacros(query('#tisya-record-macros'),{service:matrixHost.recordMacros});
}
function openBookTables(){
 const opening=captureOpening(context());
 renderEpoch++;page('图鉴 · 玩法表单','<div id="tisya-book-tables"></div>');
 utility=mountBookTables(query('#tisya-book-tables'),{service:matrixHost.bookTables,current:()=>matchesOpening(opening),
  onAtlas:()=>{hidePage();return worldDrawer.open('atlas');}});
}
function openArchiveShelf(){
 renderEpoch++;page('存档库','<div id="tisya-archive-shelf"></div>');
 utility=mountArchiveShelf(query('#tisya-archive-shelf'),{
  service:matrixHost.archiveShelf,subscribe:fn=>matrixHost.subscribe(fn),
  canImport:!!context().chatId&&!!context().chatMetadata?.tisya_engine?.enabled,
  onImport:async ticket=>{
   assertIdle();
   if(await worldDrawer.openShelfPerson(ticket))hidePage();
  }
 });
}
function openEmotionAtlas(){renderEpoch++;page('图鉴 · 内置表情','<div id="tisya-emotion-atlas"></div>');utility=mountEmotionAtlas(document,query('#tisya-emotion-atlas'));}
async function confirmComponentLeave(current){
 const state=current?.requestLeave?.();
 if(state?.allowed!==false)return true;
 if(current?.confirmLeave){
  try{return await current.confirmLeave()===true&&current.requestLeave?.().allowed!==false;}
  catch(cause){error(cause);return false;}
 }
 error(new Error(state.reason||'请先保存或放弃修改'));return false;
}
async function openReviewPreferences(){
 if(!await mayLeaveUtility())return;
 if(worldDrawer.report().open&&!await worldDrawer.close())return;
 close();closeNativeDrawers();hideAllPanels(document);await turnReviewUI.openPreferences();
}
async function mayLeaveUtility(){if(worldDrawer.report().open&&!await confirmComponentLeave(worldDrawer))return false;return confirmComponentLeave(utility);}
function phoneApp(name){
    if(!enabled)return false;
    if(name==='life:desk'){openPhoneDesk().catch(error);return true;}
    if(typeof name==='string'&&name.startsWith('life:')){const appId=name.slice(5);(appId==='setup'?openIdentity():openVirtualPhone({appId})).catch(error);return true;}
    const routes={手记:()=>openNotebook('notes'),记忆:()=>openNotebook('memory'),通信:()=>{renderEpoch++;contacts();},生图:()=>extensionSection('image'),语音:()=>extensionSection('voice'),主题:openDisplaySettings,世界:()=>worldDrawer.open(),图鉴:()=>worldDrawer.open('atlas'),协议:()=>nativeDrawer('advanced-formatting-button'),应用:()=>nativeDrawer('extensions-settings-button'),设置:()=>nav()};
    if(!Object.hasOwn(routes,name))return false;
    void (async()=>{if(await mayLeaveUtility())await run(routes[name],{exclusive:false});})().catch(error);return true;
}
function contacts() {
    const groups=groupContacts(context().characters,settings().联系人分组),prefs=settings();directoryState(prefs);
    page('角色', `<p class="tisya-page-intro">每一次相遇，都有新的故事。</p><div class="tisya-directory-buttons">${button('存档库 · 查人和历史','archive-shelf')}</div><label class="tisya-sub-search">${iconMarkup('search')}<input class="tisya-search" placeholder="搜索角色、分组或标签" aria-label="搜索角色"></label><section class="tisya-sub-card tisya-role-library">${[...groups].map(([group,cards])=>`<details open><summary>${esc(group)}<small>${cards.length} 位</small></summary>${cards.sort((a,b)=>(directoryEntry(prefs,b).置顶||0)-(directoryEntry(prefs,a).置顶||0)).map(card=>{
        const entry=directoryEntry(prefs,card),name=entry.名称||card.name;
        return `<div class="tisya-contact" data-directory="${esc(directoryToken(card))}" data-search="${esc([name,card.name,group,...card.tags].join(' ').toLowerCase())}"><button type="button" class="tisya-role-open" data-tisya-action="card:${card.id}"><img src="${esc(getThumbnailUrl('avatar',card.avatar))}" loading="lazy" alt=""><span><strong>${esc(name)}</strong><small>${entry.置顶?'置顶 · ':''}${esc(card.tags.join(' · ')||'查看会话')}</small></span></button><button type="button" class="tisya-directory-menu" data-tisya-action="directory-menu:${encodeURIComponent(directoryToken(card))}" aria-label="${esc(name)}操作菜单">&gt;</button></div>`;
    }).join('')}</details>`).join('')||'<p class="tisya-empty">还没有角色，导入一张角色卡开始。</p>'}</section><footer>${button('创建、导入与整理角色','role-library')}</footer>`);
}
let directoryTarget=null,directoryPanel=null,directoryRow=null,directoryRevision=0;
function closeDirectoryMenu(){
    directoryRevision++;directoryPanel?.remove();directoryPanel=null;
    directoryRow?.classList.remove('tisya-directory-expanded');
    directoryRow?.querySelector('[data-tisya-action^="directory-menu:"]')?.setAttribute('aria-expanded','false');
    directoryRow=null;directoryTarget=null;
}
function resolveDirectory(token){
    const target=JSON.parse(token),id=context().characters.findIndex(c=>c.avatar===target.avatar);
    if(id<0||typeof target.avatar!=='string'||(target.file!==undefined&&typeof target.file!=='string'))throw Error('目录目标已变化，请刷新');
    return {target,card:{...context().characters[id],id},chat:target.file===undefined?null:{file_name:target.file+'.jsonl'}};
}
function directoryBody(html){
    if(!directoryPanel?.isConnected)throw Error('目录页面已变化，请重新打开菜单');
    directoryRevision++;directoryPanel.innerHTML=html;
}
function directoryMenu(token){
    directoryState(settings());
    if(directoryTarget?.token===token&&directoryPanel?.isConnected){closeDirectoryMenu();return;}
    const {card,chat}=resolveDirectory(token),entry=directoryEntry(settings(),card,chat);
    const row=[...root.querySelectorAll('[data-directory]')].find(n=>n.dataset.directory===token);
    if(!row)throw Error('目录行已变化，请重新打开');
    closeDirectoryMenu();
    const origin=homeView?'home':root.querySelector('.tisya-search')?'contacts':'card';
    directoryTarget={token,origin,stamp:JSON.stringify(settings()),epoch:renderEpoch};
    directoryRow=row;row.classList.add('tisya-directory-expanded');
    row.querySelector('[data-tisya-action^="directory-menu:"]')?.setAttribute('aria-expanded','true');
    directoryPanel=document.createElement('div');directoryPanel.className='tisya-directory-inline';
    directoryPanel.setAttribute('role','group');directoryPanel.setAttribute('aria-label',(entry.名称||(chat?chatTitle(chat.file_name,card.name):card.name))+'操作');
    // A role summary owns its submenu even when its conversations are folded.
    // Prevent the summary default without cancelling editing/input focus.
    directoryPanel.addEventListener('click',event=>{if(!event.target.closest('button,input,label'))event.preventDefault();});
    row.append(directoryPanel);directoryButtons();
}
function directoryButtons(){
    const d=checkedDirectory(),entry=directoryEntry(settings(),d.card,d.chat);
    directoryBody(`<div class="tisya-directory-buttons">${button('改名','directory-rename')}${button(entry.置顶?'取消置顶':'置顶','directory-pin')}${!d.chat?button('分组','directory-group'):''}${button('删除','directory-delete')}${button('收起','directory-close')}</div>`);
}
function checkedDirectory(){
    if(!directoryTarget||directoryTarget.epoch!==renderEpoch||!directoryPanel?.isConnected)throw Error('目录页面已变化，请重新打开菜单');
    if(directoryTarget.stamp!==JSON.stringify(settings()))throw Error('目录设置已变化，请重新打开菜单');
    return {...resolveDirectory(directoryTarget.token),...directoryTarget,sheet:sheetEpoch,revision:directoryRevision};
}
function directoryRename(){
    const d=checkedDirectory(),entry=directoryEntry(settings(),d.card,d.chat);
    directoryBody(`<label for="tisya-directory-name">显示名称</label><input id="tisya-directory-name" maxlength="120" value="${esc(entry.名称||(d.chat?chatTitle(d.chat.file_name,d.card.name):d.card.name))}"><p>仅改列表显示名，留空恢复原名。</p><div class="tisya-directory-buttons">${button('保存','directory-save')}${button('返回','directory-back')}</div>`);
}
function directoryGroup(){const d=checkedDirectory();if(d.chat)throw Error('请从角色行设置分组');directoryBody(`<label for="tisya-directory-group-name">角色分组</label><input id="tisya-directory-group-name" maxlength="120" value="${esc(settings().联系人分组[d.card.avatar]??'未分组')}"><div class="tisya-directory-buttons">${button('保存','directory-group-save')}${button('返回','directory-back')}</div>`);}
async function directoryGroupSave(){const d=checkedDirectory(),name=query('#tisya-directory-group-name').value.trim();if(!name)throw Error('请输入分组名称');if(name.length>120)throw Error('分组最多120字');await saveInterfaceSettings({...settings(),联系人分组:{...settings().联系人分组,[d.card.avatar]:name}});await refreshDirectory(d);}
async function refreshDirectory(d){if(d.epoch!==renderEpoch||d.sheet!==sheetEpoch||d.revision!==directoryRevision)return;closeDirectoryMenu();if(d.origin==='home')await home();else if(d.origin==='contacts'){renderEpoch++;contacts();}else {const id=context().characters.findIndex(c=>c.avatar===d.target.avatar);if(id>=0)await showCard(id);else{renderEpoch++;contacts();}}}
async function directorySave(){const d=checkedDirectory(),name=query('#tisya-directory-name').value.trim();if(name.length>120)throw Error('名称最多120字');await saveInterfaceSettings(changeDirectory(settings(),d.token,{名称:name||null}));await refreshDirectory(d);}
async function directoryPin(){const d=checkedDirectory(),entry=directoryEntry(settings(),d.card,d.chat);await saveInterfaceSettings(changeDirectory(settings(),d.token,{置顶:entry.置顶?null:Date.now()}));await refreshDirectory(d);}
function directoryDeleteAsk(){const d=checkedDirectory();directoryBody(`<p class="tisya-directory-warning">${d.chat?'永久删除这段聊天记录？本地存档库会保留已保存的档案和历史。':'永久删除这张角色卡？关联聊天文件保留。'}此操作无法撤销。</p><div class="tisya-directory-buttons">${button('取消','directory-back')}${button('确认删除','directory-delete-confirm')}</div>`);}
async function directoryDelete(){
    assertIdle();const d=checkedDirectory();
    if(d.chat){
        let archivePlan=null,archivePlanError=null;try{archivePlan=await planChatArchiveCleanup({books:chatArchiveBooks,ownerKey:phoneChatKey({characterId:d.card.id,chatId:d.target.file})});}catch(cause){archivePlanError=cause;}
        const before=await listChats(d.card.id);if(d.epoch!==renderEpoch||d.sheet!==sheetEpoch||d.revision!==directoryRevision||!directoryPanel?.isConnected)throw Error('页面已变化，未删除会话');assertIdle();if(!before.some(c=>c.file_name.replace(/\.jsonl$/i,'')===d.target.file))throw Error('会话已不存在，请刷新');
        // Closing the active chat prevents a later autosave from recreating it.
        if(String(context().characterId)===String(d.card.id)&&context().chatId===d.target.file){if(!await closeCurrentChat())throw Error('当前聊天未能关闭，未删除');}
        const live=resolveDirectory(d.token);await deleteCharacterChatByName(live.card.id,d.target.file);
        if((await listChats(live.card.id)).some(c=>c.file_name.replace(/\.jsonl$/i,'')===d.target.file))throw Error('宿主未确认删除，会话仍在');
        if(archivePlanError)error(new Error('聊天已删除，存档清理预检未完成；原存档保留：'+archivePlanError.message));
        else if(archivePlan?.names.length&&window.confirm('聊天已删除。是否同时删除这段聊天的 '+archivePlan.names.length+' 本缇斯亚世界书备份？本地存档库和普通世界书会保留。'))try{await deleteChatArchiveBooks(chatArchiveBooks,archivePlan);}catch(cause){error(new Error('聊天已删除，但存档书清理未完成；剩余存档保留：'+cause.message));}
    }else{const manager=ensureCharacterGroup(),card=await manager.dispatch('read',{id:d.target.avatar});await manager.dispatch('delete',{type:'character',id:d.target.avatar,revision:card.revision,confirm:d.target.avatar,deleteChats:false});if(context().characters.some(c=>c.avatar===d.target.avatar))throw Error('宿主未确认角色已删除');}
    // The host has committed deletion; a failed preference save must not pretend rollback.
    const current=settings(),next=changeDirectory(current,d.token,{名称:null,置顶:null});
    try{await saveInterfaceSettings(next);}catch(e){error(new Error('内容已删除，但目录偏好清理未完成：'+e.message));}
    await refreshDirectory({...d,epoch:renderEpoch});
}
async function listChats(id, signal) {
    const card = context().characters[id];
    if (!card) throw new Error('角色卡已不存在');
    const response = await fetch('/api/characters/chats',{method:'POST',signal,headers:context().getRequestHeaders(),body:JSON.stringify({avatar_url:card.avatar,ch_name:card.name})});
    if (!response.ok) throw new Error(`读取会话失败 (${response.status})`);
    const data = await response.json();
    if (!data || typeof data !== 'object' || data.error) throw new Error('读取会话返回了无效数据');
    return Object.values(data).filter(x=>x && typeof x.file_name === 'string');
}
async function showCard(id) {
    const card = context().characters[id];
    if (!card) throw new Error('角色卡已不存在');
    const epoch = ++renderEpoch;
    page(card.name,'<p>正在读取会话…</p>');
    const chats = await listChats(id);
    if (epoch !== renderEpoch || !enabled) return;
    if(context().characters[id]?.avatar!==card.avatar)throw Error('角色列表已变化，请重新打开');
    const prefs=settings();directoryState(prefs);const label=directoryEntry(prefs,card).名称||card.name;
    chats.sort((a,b)=>(directoryEntry(prefs,card,b).置顶||0)-(directoryEntry(prefs,card,a).置顶||0));
    page(label,`<div class="tisya-role-hero"><img src="${esc(getThumbnailUrl('avatar',card.avatar))}" alt=""><p>${esc(chatPreview(card.description||card.data?.description||'故事，仍在继续。'))}</p></div><section class="tisya-sub-card"><h3>会话 <small>${chats.length} 段</small></h3><div class="tisya-list tisya-chat-timeline">${chats.map((chat,i)=>{const entry=directoryEntry(prefs,card,chat);return `<div class="tisya-directory-row" data-directory="${esc(directoryToken(card,chat))}"><button type="button" class="tisya-chat-row" data-chat-index="${i}"><strong>${entry.置顶?'置顶 · ':''}${esc(entry.名称||chatTitle(chat.file_name,card.name))}</strong><small>${esc(chatPreview(chat.mes))}</small></button><button type="button" class="tisya-directory-menu" data-tisya-action="directory-menu:${encodeURIComponent(directoryToken(card,chat))}" aria-label="会话操作菜单">&gt;</button></div>`;}).join('') || '<p>还没有会话</p>'}</div></section><footer>${button('＋ 新会话',`new-chat:${id}`)}${button('角色资料与会话管理',`select:${id}`)}</footer>`);
    root.querySelectorAll('[data-chat-index]').forEach(el=>el.addEventListener('click',()=>run(async()=>{assertIdle();if(context().characters[id]?.avatar!==card.avatar)throw Error('角色列表已变化，请重新打开');const file=chats[Number(el.dataset.chatIndex)].file_name.replace(/\.jsonl$/,'');await selectChatReady({getContext:context,id,file,onLateError:error,schedule:fn=>requestAnimationFrame(fn),cancel:id=>cancelAnimationFrame(id)});if(String(context().characterId)!==String(id)||context().chatId!==file)throw new Error('宿主未切换到目标会话');if(epoch===renderEpoch)hidePage();},{label:'打开所选会话'})));
}
async function home() {
    const epoch=++renderEpoch;
    const cards=context().characters.map((card,id)=>({id,avatar:card.avatar,name:card.name}));
    page('会话','');
    const owner=context();
    homeView=mountHome(document,root.querySelector('.tisya-page'),{
        cards,preferences:settings(),profile:{name:owner.name1,description:owner.powerUserSettings?.persona_description},
        current:()=>enabled&&epoch===renderEpoch,playing:motionEnabled&&getAppearance('extensions').动画效果,effects:getDisplay(),
        thumbnail:avatar=>getThumbnailUrl('avatar',avatar),onError:error,
        chatDate:value=>{if(value===undefined||value===null||value==='')return null;const date=timestampToMoment(value);return date.isValid()?{timestamp:date.valueOf(),day:date.format('MM/DD'),time:date.format('HH:mm')}:null;},
        listChats:async(card,signal)=>{
            if(context().characters[card.id]?.avatar!==card.avatar)throw Error('角色列表已变化，请刷新');
            const chats=await listChats(card.id,signal);
            if(context().characters[card.id]?.avatar!==card.avatar)throw Error('角色列表已变化，请刷新');
            return chats;
        },
        onSelect:(card,chat)=>run(async()=>{
            assertIdle();
            if(!enabled||epoch!==renderEpoch)throw Error('会话主页已关闭，请重新打开');
            if(context().characters[card.id]?.avatar!==card.avatar)throw Error('角色列表已变化，请刷新');
            const file=chat.file_name.replace(/\.jsonl$/,'');
            await selectChatReady({getContext:context,id:card.id,file,onLateError:error,schedule:fn=>requestAnimationFrame(fn),cancel:id=>cancelAnimationFrame(id)});
            if(String(context().characterId)!==String(card.id)||context().chatId!==file)throw Error('宿主未切换到目标会话');
            if(enabled&&epoch===renderEpoch)hidePage();
        },{label:'打开所选会话'})
    });
    await homeView.ready;
}

const MESSAGE_TOOLS=[
 ['regen','重骰','reroll','角色回复重新生成并保留旧候选；用户消息则重投下一条。较早楼层在新分支处理。'],
 ['next','继续','continue','从这条消息继续生成；选择较早楼层时会删除其后的消息，请先核对位置。'],
 ['msg-edit','改写','edit','打开本条消息的原生编辑器，手动修改内容。'],
 ['msg-rollback','回溯 · 删除这条及以下全部','rollback','删除本条及其后所有消息，执行前会要求确认。'],
 ['msg-delete','删除本条','trash','仅删除这一条消息，执行前会要求确认。'],
 ['msg-branch','创建分支','branch','在本条消息处创建分支，保留原会话。'],
 ['msg-copy','复制消息正文','copy','复制这条原始消息文本到剪贴板。'],
 ['msg-revision','高级重骰','sliders','选段修改、补充发展方向或全篇润色，保留旧候选。'],
 ['more','更多','more','查看收起的消息操作，并进入按钮位置配置。']
];
function messageSlots(){const slots=settings().消息快捷栏??['regen','next','more'];if(!Array.isArray(slots)||!slots.includes('more')||new Set(slots).size!==slots.length||slots.some(id=>id!=='msg-read'&&id!=='msg-native'&&!MESSAGE_TOOLS.some(t=>t[0]===id)))throw Error('消息快捷栏配置损坏；未覆盖设置');return slots.filter(id=>id!=='msg-native'&&id!=='msg-read');}
function messageToolButton(id,action=id,user=false){const [,label,icon]=MESSAGE_TOOLS.find(t=>t[0]===id);return iconButton(user&&id==='regen'?'重投下一条':label,action,icon,'tisya-orb-button');}
function messageToolsEditor(token){
 const original=messageSlots();
 sheet('消息快捷栏',`<p>选择顺序与可见按钮；留空的操作收入更多。“更多”可放在任意位置。</p><div id="tisya-message-slots">${MESSAGE_TOOLS.map((_,i)=>`<label><span>位置 ${i+1}</span><select aria-label="消息位置 ${i+1}" aria-describedby="tisya-message-slot-help-${i}"><option value="">收起</option>${MESSAGE_TOOLS.map(([id,label])=>`<option value="${id}" ${original[i]===id?'selected':''}>${label}</option>`).join('')}</select><small id="tisya-message-slot-help-${i}"></small></label>`).join('')}</div><div id="tisya-message-tool-guide" aria-label="消息按钮说明">${MESSAGE_TOOLS.map(([id,label,icon,description])=>`<div data-tool-guide="${id}"><span class="tisya-message-icon-preview" aria-hidden="true">${iconMarkup(icon)}</span><div><strong>${esc(label)}</strong><p>${esc(description)}</p></div></div>`).join('')}</div>${button('全部收起','message-tools-collapse')}${button('全部展开','message-tools-expand')}${button('保存位置','message-tools-save')}`);
 overlay._messageToken=token;overlay._messageSlots=original;
 const selects=[...overlay.querySelectorAll('#tisya-message-slots select')];
 const describe=()=>selects.forEach(select=>{overlay.querySelector('#'+select.getAttribute('aria-describedby')).textContent=MESSAGE_TOOLS.find(t=>t[0]===select.value)?.[3]??'这个位置不显示按钮；对应操作仍可在“更多”中找到。';});
 overlay._describeMessageSlots=describe;
 selects.forEach(select=>select.onchange=()=>{if(select.value)for(const other of selects)if(other!==select&&other.value===select.value)other.value='';describe();});describe();
}
function longPressEditor(token){
 const original=longPressSlots(settings());
 sheet('长按菜单',`<p>配置长按后直接显示的操作及顺序；收起的操作仍在更多里。复制不会改动消息。</p><div id="tisya-longpress-slots">${LONG_PRESS_TOOLS.map((_,i)=>`<label>位置 ${i+1}<select aria-label="长按位置 ${i+1}"><option value="">收起</option>${LONG_PRESS_TOOLS.map(([id,label])=>`<option value="${id}" ${original[i]===id?'selected':''}>${label}</option>`).join('')}</select></label>`).join('')}</div>${button('保存位置','longpress-save')}`);
 overlay._messageToken=token;overlay._longPressSlots=original;
 const selects=[...overlay.querySelectorAll('#tisya-longpress-slots select')];
 selects.forEach(select=>select.onchange=()=>{if(select.value)for(const other of selects)if(other!==select&&other.value===select.value)other.value='';});
}
function messageToken(id) { return capture(context(),id); }
function messageMenu(node) {
    const id = Number(node.getAttribute('mesid'));
    const token = messageToken(id);
    const visible=messageSlots();sheet('消息操作',`<div class="tisya-message-actions" aria-label="更多消息操作">${MESSAGE_TOOLS.filter(([id])=>id!=='more'&&!visible.includes(id)).map(([id])=>messageToolButton(id,id==='regen'?'msg-regen':id==='next'?'msg-next':id,token.message.is_user)).join('')}${iconButton('配置消息快捷栏','message-tools','sliders','tisya-orb-button')}</div><div class="tisya-audience-actions"></div>${button('显示检查','msg-display-check')}`);
    overlay._messageToken = token;
    if(!token.message.is_user){
     const epoch=sheetEpoch,actions=overlay.querySelector('.tisya-audience-actions');
     void extensionPresentation.forMessage(token.message).then(async packet=>{
      try{
       if(!packet?.audienceEntries?.length||epoch!==sheetEpoch||!overlay.open||!actions.isConnected)return;
       validate(context(),token);
       actions.innerHTML=packet.audienceEntries.map(kind=>kind==='forum'?button('论坛互动','msg-forum'):button('弹幕回看','msg-danmaku')).join('');
      }finally{await packet?.dispose?.();}
     }).catch(cause=>{if(epoch===sheetEpoch&&overlay.open)visualError(cause)});
    }
}
async function openAudience(message,kind){
 const token=messageToken(context().chat.indexOf(message));
 if(kind==='forum')return openMessageForum(token);
 if(kind==='danmaku')return openMessageDanmaku(token);
}
async function openMessageDanmaku(token,floor,shelf){
 const epoch=sheet(floor?'第 '+floor+' 层 · 直播间':'弹幕回看','<div id="tisya-message-danmaku"></div>'),root=overlay.querySelector('#tisya-message-danmaku');
 overlay._messageToken=token;
 const identity=JSON.stringify(extensionSourceScope());
 const assertCurrent=()=>{
  if(sheetEpoch!==epoch||!overlay.open||!root.isConnected||identity!==JSON.stringify(extensionSourceScope()))throw Error('弹幕已关闭');
  validate(context(),token);
 };
 let chapterPage,notes;
 if(floor){
  assertCurrent();
  notes=await shelf.roomNotes(token);
  if(sheetEpoch!==epoch)return;
  assertCurrent();
  const body=inspectMessage(readingMessage(token.message).mes).body;
  chapterPage=body?.error?[]:(body?.paragraphs?.value?.map(p=>p.raw)??[body?.value])
   .filter(line=>line&&!line.includes('@record{'));
 }
 const ui=await mountChapterAudience(root,token,'danmaku',assertCurrent,{chapterPage,notes});
 if(sheetEpoch!==epoch)return ui.dispose();
 releaseReader=ui.dispose;readerToken=token;
}
async function openMessageForum(token,initialTopic){
 const epoch=sheet('论坛互动','<div id="tisya-message-forum"></div>'),root=overlay.querySelector('#tisya-message-forum');
 overlay._messageToken=token;
 const assertCurrent=()=>{
  if(sheetEpoch!==epoch||!overlay.open||!root.isConnected)throw Error('论坛已关闭');
  validate(context(),token);
 };
 const ui=await mountChapterAudience(root,token,'forum',assertCurrent,initialTopic?{initialTopic,onBack:()=>close(epoch)}:{});
 if(sheetEpoch!==epoch)return ui.dispose();
 releaseReader=ui.dispose;readerToken=token;
}
function mountChapterAudience(root,token,kind,assertCurrent,options={}){
 if(kind==='danmaku')return mountDanmakuReplay(root,{...options,read:()=>extensionPresentation.forMessage(token.message),assertCurrent,subscribe:matrixDatabase.subscribe});
 const getIdentity=()=>{
  const config=matrixHost.config.read(),nativeName=context().name1;
  return {config,nativeName,stamp:JSON.stringify([storyAvatar(config),config.story?.phoneWorld?.worldId,user_avatar,nativeName])};
 };
 const service=createForumInteractions({database:{read:matrixDatabase.read,commit:(patch,guard)=>matrixHost.commitDatabase(patch,guard)},
  readPresentation:()=>extensionPresentation.forMessage(token.message),getIdentity,assertCurrent});
 return mountForumInteractions(root,{...options,service,assertCurrent,subscribe:matrixDatabase.subscribe});
}
function messageDisplayInspection(token,node){
 const inspect=()=>{
  const projection=readingProjection(token.message),inspection=inspectMessage(projection.source);
  return {...inspectNativeRender(document,node,{version:VERSION,structured:inspection.structured,
   projection:!!node.querySelector('.tisya-message-visual'),panelStatus:appearance?.nativeStatus?.(node),managed,sourcePreparation:nativePanelFormatting.state()}),
   anchorDisplay:anchorDisplayDiagnostic(inspection),bodyRecovery:projection.code,fragment:inspection.fragment??null,savedThought:savedThoughtEvidence(token.message)};
 };
 const collect=async()=>{
  const [runtimeInspection,regexInspection,archiveLinkInspection]=await Promise.all([
   collectNativeRuntimeDiagnostic(document,node,{getContext:context}),
   collectNativeRegexDiagnostic({isUser:!!token.message.is_user,context:()=>context(),theme:()=>configStore.read().world.theme,
    nativeDisplay:nativeDisplay?{state:()=>nativeDisplay.state(),report:()=>nativeDisplay.report()}:undefined,
    hostRules:{allowedOnly:{all:()=>getRegexScripts({allowedOnly:true})},all:{all:()=>getRegexScripts({allowedOnly:false})}}}),
   collectArchiveLinkDiagnostic(document,node,{message:token.message,contextKey:phoneChatKey(context()),getPresentation:message=>extensionPresentation.forMessage(message),database:matrixDatabase,getScope:()=>{const story=matrixHost.config.read().story??{};return {ownerId:storyAvatar({story}).binding?.entityId??null,worldId:story.phoneWorld?.worldId??null,outputConfigId:story.outputConfigId??null};}})
  ]);
  return {runtimeInspection,regexInspection,archiveLinkInspection};
 };
 return {inspect,collect};
}
async function showMessageDisplayDiagnostic(token){
 const node=nodeFor(token),view=messageDisplayInspection(token,node),report=view.inspect();
 const describe=report=>{
  const hidden=report.frames?.filter(frame=>frame.hiddenByStyles===true).length??0;
  const order=report.toolbar?.last===true?'位于内容之后':report.toolbar?.last===false?'后面仍有消息内容':'当前布局尚不能判断',counts=report.counts??{};
  const summary=token.message.is_user||token.message.is_system?'':'<p>'+esc(thoughtEvidenceNote(report.savedThought))+'</p>';
  return summary+`<p>${esc(report.runtime?.note??'当前消息未在显示区。')}</p><p>扩展版本：${esc(report.version??'未知')}<br>页面节点：${report.runtime?.activeIframeCount??0}，其中隐藏：${hidden}<br>宿主占位：${counts.hostPlaceholders??0}；源码开关：${counts.codeToggles??0}<br>消息按钮：${esc(order)}</p>`;
 };
 sheet('显示检查',`<div id="tisya-render-diagnostic-overview">${describe(report)}</div><p id="tisya-runtime-diagnostic-summary" role="status">正在读取显示规则、助手渲染资格、Tooltips 生产链路和本条页面的运行状态……</p><details><summary>详细检查记录</summary><pre id="tisya-render-diagnostic" style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify({...report,runtimeInspection:{status:'collecting'},regexInspection:{status:'collecting'},archiveLinkInspection:{status:'collecting'}},null,2))}</pre></details>${button('刷新检查','msg-display-check')}${button('复制检查','msg-display-check-copy')}`);
 overlay._messageToken=token;
 const epoch=sheetEpoch,copy=overlay.querySelector('[data-tisya-action="msg-display-check-copy"]');copy.disabled=true;
 const inspections=await view.collect();
 if(epoch!==sheetEpoch||overlay._messageToken!==token)return;
 let current;try{current=nodeFor(token);}catch{sheet('显示检查','<p role="status">消息或聊天已变化，请在当前消息重新打开检查。</p>');return;}
 if(current!==node){sheet('显示检查','<p role="status">消息显示已更新，请在当前消息重新打开检查。</p>');return;}
 const completed=view.inspect();
 overlay.querySelector('#tisya-render-diagnostic-overview').innerHTML=describe(completed);
 overlay.querySelector('#tisya-render-diagnostic').textContent=JSON.stringify({...completed,...inspections},null,2);
 overlay.querySelector('#tisya-runtime-diagnostic-summary').textContent=nativeRuntimeDiagnosticSummary(inspections.runtimeInspection).join(' ')+' '+archiveLinkDiagnosticSummary(inspections.archiveLinkInspection)+' 显示规则的读取结果已写入详细检查记录。';
 copy.disabled=false;
}
function latestCompleteInspectionTarget(){
 const nodes=[...document.querySelectorAll('#chat .mes[mesid]')].reverse();
 for(const assistantOnly of [true,false])for(const node of nodes){
  const id=Number(node.getAttribute('mesid')),message=context().chat[id];
  if(!message||assistantOnly&&(message.is_user!==false||message.is_system===true))continue;
  return {token:messageToken(id),node};
 }
 return null;
}
async function showCompleteInspection(){
 renderEpoch++;const epoch=renderEpoch,target=latestCompleteInspectionTarget(),c=context(),chat=c.chat,metadata=c.chatMetadata,chatId=c.getCurrentChatId?.()??c.chatId;
 const pending=pendingInspectionReport({version:VERSION,managed});
 page('完整检查',`<p>把显示、数据与运行时状态整理成同一份只读安全报告。可直接复制或导出后用于排错。</p><p class="tisya-note">默认不含正文、姓名、记录 ID、URL、变量值或凭据；完整上下文和失败回复原文仍使用各自明确标注的私人导出。</p><p id="tisya-complete-inspection-status" role="status">正在并行检查显示、数据与运行时状态……</p><details open><summary>统一安全报告</summary><pre id="tisya-complete-inspection" style="white-space:pre-wrap;overflow-wrap:anywhere;user-select:text">${esc(JSON.stringify(pending,null,2))}</pre></details><div>${button('重新检查','complete-inspection')}${button('复制安全报告','complete-inspection-copy')}${button('导出安全报告','complete-inspection-export')}</div><textarea id="tisya-complete-inspection-manual" aria-label="手动复制统一安全报告" readonly hidden></textarea>`);
 for(const action of ['complete-inspection-copy','complete-inspection-export'])query(`[data-tisya-action="${action}"]`).disabled=true;
 const report=await collectInspectionReport({version:VERSION,managed,
  readDisplay:async()=>{
   if(!target)return null;const view=messageDisplayInspection(target.token,target.node),inspections=await view.collect();
   return {messageIndex:target.token.id,messageAssistant:target.token.message.is_user===false&&target.token.message.is_system!==true,...view.inspect(),...inspections};
  },
  readData:async()=>safeDataInspection({mediaConditions:chatMedia.conditionReport(phoneChatKey(context())),conditionReferences:conditionService.referenceReport(),objectTypes:matrixHost.objectTypes.report(),recordMacros:matrixHost.recordMacros.report(),archiveShelf:matrixHost.archiveShelf.report(),dispatch:matrixHost.dispatchReport(),influences:matrixHost.influenceReport(),storyBinding:currentStoryBinding(),actionEntries:matrixHost.actionEntryReport(),archiveVariables:matrixHost.archiveVariableReport(),worldAtlas:worldDrawer.report().atlas,statusControls:worldDrawer.report().statusControls,chapterHistory:readerLibrary.report(),phoneHistory:phoneHistoryReads,automaticLinks:extensionPresentation.automaticLinkDiagnostic(),identity:{
   ...identityService.creationDiagnostic(),
   ...worldDrawer.report().identity,
   personaCount:Object.keys(context().powerUserSettings?.personas??{}).length,
   creationPending:identityService.hasCreationPending(),selectionPending:identityService.hasPending(),
   nativeAvailable:!!drawerPart(drawerEntries(document).find(entry=>entry.key==='persona-management-button')?.element,'toggle')
  },binding:context().chatMetadata?.tisya_engine,currentKey:phoneChatKey(context()),mail:{...journeyMailSource.diagnostic(),settings:worldDrawer.report().mailSettings},selection:chatSelectionDiagnostic(),database:await matrixDatabase.peek(),workspace:{...matrixHost.projectionCacheReport(),...worldlineStory.report(),...globalFonts?.report()},paragraphQuotes:paragraphQuoteReport(),archive:matrixHost.archiveStatus(),worldbookEntryCommit:worldbookConsole?.entryCommitReport?.(),sharedDirectory:matrixHost.sharedDirectoryReport()}),
  readRuntime:async()=>safeRuntimeInspection({scene:matrixHost.latest()?.promptAudit?.scene,replyHealth:replyHealth.report(),contextReading:worldDrawer.report().reading,workshop:worldDrawer.report().workshop,placements:placementsByChat.get(context().chatMetadata),reading:chatEffects?.report?.(),operation:uiOperations.state(),tasks:tableService.state(),services:configHost.serviceReport(),initialization:initializationService.openingReport(),nativeGeneration:{...nativeGenerationDiagnostics,decorations:assemblyVisuals.report(),response:matrixHost.responseDiagnostic(),delivery:matrixHost.deliveryDiagnostic(),capture:matrixHost.captureStatus(),effort:context().chatCompletionSettings?.reasoning_effort,history:matrixHost.historyPerformanceReport(),displayRules:nativeDisplay?.report()},worldline:{watchlist:worldDrawer.report().watchlist,manifest:workshop.report(),release:workshopPackages.releaseReport(),lifecycle:openingSummary(),programs:nativePluginHost.report(),workspace:{...worldlineWorkspace.report(),...worldlineStory.soundReport(),receiptReads:worldlineReceiptReads},panel:worldlinePanelRuntime.report(),audio:audioController.report(),effects:effectRuntime.report()}})
 });
 if(epoch!==renderEpoch)return;
 const status=query('#tisya-complete-inspection-status'),output=query('#tisya-complete-inspection');if(!status||!output)return;
 let stale=context().chat!==chat||context().chatMetadata!==metadata||(context().getCurrentChatId?.()??context().chatId)!==chatId;
 if(target)try{if(nodeFor(target.token)!==target.node)stale=true;}catch{stale=true;}
 if(stale){status.textContent='会话、候选或消息显示已变化，本报告已失效；请重新检查。';output.textContent=JSON.stringify(pending,null,2);return;}
 output.textContent=JSON.stringify(report,null,2);status.textContent=inspectionReportSummary(report);
 for(const action of ['complete-inspection-copy','complete-inspection-export'])query(`[data-tisya-action="${action}"]`).disabled=false;
}
function completeInspectionText(){
 const output=query('#tisya-complete-inspection'),copy=query('[data-tisya-action="complete-inspection-copy"]');
 if(!output||!copy||copy.disabled)throw Error('检查尚未完成或已经失效，请重新检查');
 const report=JSON.parse(output.textContent);if(report.schema!=='tisya.inspection-report/1'||['display','data','runtime'].some(key=>report[key]?.status==='collecting'))throw Error('检查尚未完成');
 return JSON.stringify(report,null,2);
}
async function copyCompleteInspection(){
 const text=completeInspectionText(),epoch=renderEpoch;
 try{if(!navigator.clipboard?.writeText)throw Error('当前环境不能自动复制');await navigator.clipboard.writeText(text);if(epoch===renderEpoch){const button=query('[data-tisya-action="complete-inspection-copy"]');if(button)button.textContent='已复制安全报告';}}
 catch(cause){if(epoch!==renderEpoch)return;const manual=query('#tisya-complete-inspection-manual');if(!manual)throw cause;manual.value=text;manual.hidden=false;manual.select();query('[data-tisya-action="complete-inspection-copy"]').textContent='请长按下方报告复制';}
}
function exportCompleteInspection(){
 const text=completeInspectionText(),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='缇斯亚-完整检查.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function openCandidates(token){
 validate(context(),token,{tail:true});const pos=candidatePosition(token.message);
 sheet('回复版本',`<label>选择版本<select id="tisya-candidate-select" aria-label="选择版本">${Array.from({length:pos.total},(_,i)=>`<option value="${i}" ${i===pos.index?'selected':''}>第 ${i+1} 版${i===pos.index?' · 当前':''}</option>`).join('')}</select></label><div class="tisya-list">${button('切换','candidate-select')}${button('重写','candidate-rewrite')}${button('删除','candidate-delete')}</div>`);overlay._messageToken=token;query('#tisya-candidate-select').value=String(pos.index);
}
async function candidateAction(action){
 const token=overlay._messageToken;assertIdle();validate(context(),token,{tail:true});const node=nodeFor(token),index=action==='candidate-delete-confirm'?overlay._candidateIndex:Number(query('#tisya-candidate-select')?.value);
 if(action==='candidate-delete'){
  if(candidatePosition(token.message).total<=1)throw Error('至少保留一个版本');
  sheet('删除版本',`<p>删除第 ${index+1} 版？其他版本保留。</p>${button('取消','close')}${button('删除','candidate-delete-confirm')}`);overlay._messageToken=token;overlay._candidateIndex=index;return;
 }
 close();if(action==='candidate-delete-confirm')await revisionController.remove(token,index);else{await revisionController.select(token,index);if(action==='candidate-rewrite')await generateAt(messageToken(token.id),true);}
 tableService.clear({scope:'generation'});if(node.isConnected)decorate(node,false);
}
function nodeFor(token) {
    validate(context(),token);
    const node = query(`#chat .mes[mesid="${token.id}"]`);
    if (!node) throw new Error('消息已经离开当前视图，请重新定位');
    return node;
}
async function messageAction(action) {
    if(revisionController.navigating())throw Error('版本切换尚未完成，请稍候');
    const token = overlay._messageToken;
    const node = nodeFor(token);
    if(action==='msg-danmaku')return openMessageDanmaku(token);
    if(action==='msg-forum')return openMessageForum(token);
    if(action==='msg-display-check')return showMessageDisplayDiagnostic(token);
    if(action==='msg-display-check-copy'){
        const content=query('#tisya-render-diagnostic');if(!content)throw Error('检查记录已关闭，请重新打开');
        const epoch=sheetEpoch;await navigator.clipboard.writeText(content.textContent);
        if(epoch===sheetEpoch){const copy=overlay.querySelector('[data-tisya-action="msg-display-check-copy"]');if(copy)copy.textContent='已复制检查';}return;
    }
    if(action==='msg-regen'||action==='msg-next'){close();return generateAt(token,action==='msg-regen');}
    if(action==='msg-copy') { const epoch=sheetEpoch;await navigator.clipboard.writeText(validate(context(),token).mes);close(epoch);return; }
    if(action==='msg-revision') {await openRevision(token);return;}
    assertIdle();
    if(action==='msg-branch'&&configStore.read().world.tables?.enabled){sheet('创建平行分支',`<p>保留此条消息及以前进度。后续事件可以作为条件蓝本保留，也可以全部清空。</p>${button('保留后续可能性','branch-keep')}${button('清空后续蓝本','branch-clear')}${button('取消','close')}`);overlay._messageToken=token;return;}
    if(action==='msg-edit'||action==='msg-branch') {
        if(action==='msg-edit'){userEditHistory.begin(token.message);close();await messageEdit(token.id);syncTurnDirectionEditor(document,node,token.message,{controller:communication,onError:error});return;}
        const target = node.querySelector('.mes_create_branch');
        if(!target) throw new Error('原生消息操作未挂载');
        close();target.click();return;
    }
    if(action==='msg-delete'||action==='msg-rollback') {
        const count = action==='msg-delete'?1:context().chat.length-token.id;
        sheet(action==='msg-delete'?'删除本条':'回溯确认',`<p>将删除 ${count} 条消息${action==='msg-rollback'?'，包括选中消息及其后的全部消息':''}。操作使用宿主删除接口。</p>${action==='msg-rollback'&&configStore.read().world.tables?.enabled?'<label>后续时间锚<select id="tisya-future-choice"><option value="keep">保留事件可能性</option><option value="clear">清空后续蓝本</option></select></label>':''}${button('取消','close')}${button('确认删除',action==='msg-delete'?'delete-confirm':'rollback-confirm')}`);
        overlay._messageToken = token;
    }
}
const chapterDisplay=(source,token)=>nativeDisplay?.project(source,token.message,{getAttribute:()=>String(token.id)});
const readerLibrary=readingLibrary({context,host:matrixHost,validate,capture:messageToken,openReader,chapters:{
 document,project:readingMessage,inspect:inspectMessage,display:chapterDisplay,getPanels:packagePanels.list,
 peek:matrixDatabase.peek,subscribe:matrixDatabase.subscribe,getVersion:()=>journeyDataVersion,
 bulletins:db=>{const desk=deskService();try{return desk.companion.chapterBulletins(db)}finally{desk.dispose()}},
 getPresentation:message=>extensionPresentation.forMessage(message),mountAudience:mountChapterAudience,
 openTopic:(token,item)=>openMessageForum(token,item.topic),openRoom:openMessageDanmaku,
 readPhone:async message=>{
  const db=await matrixDatabase.peek();
  if(!db||!message.extra?.tisya_engine?.uid)return [];
  const archive=decodePhoneDatabase(db.state,{contextKey:db.contextKey,revision:db.revision});
  return extensionPresentation.phoneChapter(archive,phoneTurn.source(message).sourceId);
 }
}});
async function openReader(token,initialTab='body',highlight=[],page=null) {
    const message=validate(context(),token);
    const epoch=sheet(page?.item?page.shelf.names.get(page.item.type)||'扩展阅读':'章节阅读','<div id="tisya-reader"><p class="tisya-note">正在展开阅读…</p></div>');readerToken=token;
    await afterPaint();if(epoch!==sheetEpoch)return false;
    validate(context(),token);
    const reading=readingMessage(message);
    releaseReader=mountMessageReader(document,query('#tisya-reader'),{
        getExtraPlacement:()=>placementsByChat.get(context().chatMetadata)??DEFAULT_EXTRA_PLACEMENT,
        source:reading.mes,phoneMessage:message,getNativeDisplay:()=>chapterDisplay(reading.mes,token),
        library:readerLibrary.forMessage(token,page),highlight,getMotion:()=>motionEnabled&&getAppearance('extensions').动画效果,onError:error,initialTab,getAppearance,getDisplay,getPlayerName,
        formatBody:body=>messageFormatting(body,message.name,!!message.is_system,!!message.is_user,token.id,
            {FORBID_TAGS:['script','style','custom-style','iframe','object','embed','form','input','button','select','textarea'],FORBID_ATTR:['style','id']},
            false,{regexPrepared:true,regexSourceText:body}),
    }).dispose;
    readerToken=token;
}
async function chooseReaderAction(token,text,mode) {
    if(uiOperations.busy())throw new Error('当前聊天操作尚未完成，请稍后再选行动');
    assertIdle();nodeFor(token);
    try{return await uiOperations.run(async()=>{
        const result=await executeAction({document,text,mode,validate:()=>{assertIdle();nodeFor(token);},send:async()=>{close();closeNativeDrawers();hidePage();try{await sendTextareaMessage();}catch(e){error(e);throw e;}}});
        close();closeNativeDrawers();hidePage();query('#send_textarea')?.focus({preventScroll:true});return result;
    },{label:'执行所选行动'});}finally{decorate();}
}
async function removeMessages(rollback) {
    const token=overlay._messageToken,epoch=sheetEpoch;assertIdle();validate(context(),token,{tail:true});
    const original=context().chat.slice(token.id);
    const snapshots=original.map(message=>message && ({text:message.mes,swipe:message.swipe_id}));
    if(rollback && original.some(message=>!message)) throw new Error('后续历史尚未完整加载，未执行回溯');
    let deleted=0;
    try {
        const end=rollback?token.length-1:token.id;
        for(let id=end;id>=token.id;id--) {
            const message=context().chat[id], snapshot=snapshots[id-token.id];
            if(context().getCurrentChatId()!==token.chatId||message!==original[id-token.id]||!snapshot||message?.mes!==snapshot.text||message?.swipe_id!==snapshot.swipe) throw new Error('删除期间消息发生变化');
            await context().deleteMessage(id,undefined,false);deleted++;
        }
    } catch(err) { throw new Error(`删除未完整完成（已调用删除 ${deleted} 条）：${err.message}`); }
    try{await context().saveChat();}
    catch(err){throw new Error(`已调用删除 ${deleted} 条，但聊天保存失败：${err.message}`);}
    close(epoch);
    // Chat deletion and its host save own the history lock. Reconciling the
    // read-only archive projection is a separate, ordered database operation:
    // a slow or stuck projection must not imprison an already deleted chat.
    if(matrixHost.active())void matrixHost.sync().catch(err=>error(new Error(`消息删除流程已结束，但档案同步未完成：${err.message}`)));
}
async function openRevision(token,selection){
 if(revisionController.navigating())throw Error('版本切换尚未完成，请稍候');
 assertIdle();const message=validate(context(),token,{tail:true});if(message.is_user||message.is_system)throw Error('请选择角色回复进行重骰');
 const enabled=matrixHost.active(),snapshot=enabled?await matrixHost.readDatabase():null;
 validate(context(),token,{tail:true});assertIdle();
 const key=JSON.stringify([configStore.read().key,token.id,token.swipe??0,token.text]);sheet('高级重骰','<div id="tisya-revision-panel"></div>');overlay._messageToken=token;
 revisionEditor=mountRevisionEditor(document,query('#tisya-revision-panel'),{token,enabled,saved:savedRevisionBans(snapshot?.state),draft:{...revisionDrafts.get(key),...(selection?{mode:enabled?'segments':'partial',selected:selection}: {})},onDraft:value=>revisionDrafts.set(key,value),onError:error,onSubmit:async options=>{
  assertIdle();validate(context(),token,{tail:true});if(String(query('#send_textarea')?.value??'').trim())throw Error('剧情输入框有草稿；请先发送或暂存后再重骰，场外草稿可以保留。');
  makeRevision(token,options);
  close();closeNativeDrawers();hidePage();try{await revisionController.generate(token,options);revisionDrafts.delete(key);}finally{tableService.clear({scope:'generation'});decorate();}
 }});
}
async function rerollAfterUser(token,operation){
    const target=userRerollTarget(context(),token);
    if(target)return revisionController.generate(target,null);
    if(context().onlineStatus==='no_connection')throw Error('模型尚未连接，未改动消息');
    userRevisionMaterial(token.message);
    const options=await operation.wait(()=>getAgentGenerationOptions({generationType:'normal',mainApi:context().mainApi,selectedGroup:context().groupId}));
    if(matrixHost.active()){await defaultActivation.ready({syncArchive:false});await matrixHost.sync();}operation.check();assertIdle();validate(context(),token,{tail:true});
    if(String(query('#send_textarea')?.value??'').trim())throw Error('输入框新增了草稿，未发送重投');
    const material=userRevisionMaterial(token.message),busyOwner=beginGenerationBusy();
    try{if(matrixHost.active())matrixHost.setUserRevision(material?{...material,messageId:token.id}:null);decorate();await operation.host(()=>Generate('normal',{...options,automatic_trigger:true}));}
    finally{if(generationOwner===busyOwner&&generationIsBusy()&&matrixHost.active())matrixHost.setUserRevision(null);endGenerationBusy(busyOwner);decorate();}
}
function generateAt(token,reroll=false){return generationOperations.run(operation=>generateAtOperation(token,reroll,operation));}
async function generateAtOperation(token, reroll, operation) {
    if(reroll){assertIdle();validate(context(),token,{tail:true});if(String(query('#send_textarea')?.value??'').trim())throw Error('剧情输入框有草稿，请先发送或暂存后再重骰');closeNativeDrawers();hidePage();try{if(token.message.is_user)await rerollAfterUser(token,operation);else await revisionController.generate(token,null);}finally{tableService.clear({scope:'generation'});decorate();}return;}
    assertIdle();const selected=validate(context(),token,{tail:true});
    if(String(query('#send_textarea')?.value??'').trim()) throw new Error('输入框有草稿，请先发送或清空后操作');
    if(context().onlineStatus==='no_connection')throw new Error('模型尚未连接，未回溯消息');
    const continueText=reroll?'':String(settings().继续用户消息??'').trim();
    const type=reroll&&!selected.is_user&&!selected.is_system?'regenerate':'normal';
    const ctx=context();
    const options=await operation.wait(()=>getAgentGenerationOptions({generationType:type,mainApi:ctx.mainApi,selectedGroup:ctx.groupId}));
    assertIdle();validate(context(),token,{tail:true});
    if(String(query('#send_textarea')?.value??'').trim())throw new Error('输入框新增了草稿，未回溯消息');
    const following=context().chat.slice(token.id+1);
    if(Array.from(following).some(m=>!m||typeof m.mes!=='string'))throw new Error('后续历史尚未完整加载，未回溯消息');
    const snapshots=following.map(m=>JSON.stringify(m));
    const selectedSnapshot=JSON.stringify(selected),chatId=ctx.getCurrentChatId();
    const busyOwner=beginGenerationBusy();decorate();let deleted=0;
    try {
        for(let id=token.length-1;id>token.id;id--) {
            operation.check();validate(context(),token);
            if(context().chat.length!==token.length-deleted||context().chat[id]!==following[id-token.id-1]||JSON.stringify(context().chat[id])!==snapshots[id-token.id-1])throw new Error('回溯期间历史已变化');
            await context().deleteMessage(id,undefined,false);
            if(context().chat.length!==token.length-deleted-1)throw new Error('宿主未完成消息删除');
            deleted++;
            if(operation.signal.aborted){await context().saveChat();operation.check();}
        }
        validate(context(),token);
        if(deleted)await context().saveChat();operation.check();
        validate(context(),token);
        if(context().chat.length!==token.id+1)throw new Error('回溯后消息数量不符');
        if(String(query('#send_textarea')?.value??'').trim())throw new Error('输入框新增了草稿，未发送继续信息');
        if(continueText){const input=query('#send_textarea');if(!input)throw new Error('宿主输入框不存在');input.value=continueText;input.dispatchEvent(new Event('input',{bubbles:true}));}
        await operation.host(()=>Generate(type,{...options,automatic_trigger:!continueText}));
    } catch(err) {
        let recovery='';
        if(deleted||context().chat.length!==token.length){
            const live=context(),tail=live.chat.slice(token.id+1),sameSource=live.getCurrentChatId()===chatId&&live.chat[token.id]===selected&&JSON.stringify(selected)===selectedSnapshot;
            const unchangedTail=tail.length<=following.length&&tail.every((message,i)=>message===following[i]&&JSON.stringify(message)===snapshots[i]);
            if(sameSource&&unchangedTail){
                const missing=following.slice(tail.length);
                live.chat.push(...missing);
                try{
                    await live.saveChat();
                    await hostNative.reloadCurrentChat();
                    recovery=`后续 ${missing.length} 条消息已恢复并保存；`;
                }catch(restoreError){recovery=`后续消息已放回内存，但恢复保存或重载失败（${restoreError.message}），请勿切换会话并先核对备份；`;}
            }else recovery='会话已变化，未自动覆盖现有消息；请核对历史或备份；';
        }
        throw new Error(`${recovery}生成未完成：${err.message}`);
    } finally { endGenerationBusy(busyOwner);decorate(); }
}
function messageActionsBusy(){
 return isGenerating()||hasActiveAgentRun()||generationIsBusy()||revisionController.active()||revisionController.navigating()||communication.busy();
}
function updateActionStates(node,msg,pos,busy=messageActionsBusy(),count=context().chat.length){
 const id=Number(node.getAttribute('mesid'));
 node.querySelectorAll('.tisya-actions button').forEach(b=>{if(b.dataset.tisyaAction!=='more'){const reason=!msg?'消息尚未加载':['regen','msg-regen','msg-revision'].includes(b.dataset.tisyaAction)&&(msg.is_system||msg.role==='tool'||msg.is_user&&b.dataset.tisyaAction==='msg-revision')?'请选择角色回复进行重骰':messageActionExclusive(b.dataset.tisyaAction)&&busy?'正在生成，请先停止或等待结束':b.dataset.tisyaAction==='candidate-prev'&&pos.index===0?'已经是第一个版本':b.dataset.tisyaAction==='candidate-next'&&pos.index>=pos.total-1?'已经是最后一个版本':'';const title=reason||(b.dataset.tisyaAction==='regen'?(msg.is_user?'重投下一条角色回复；保留旧候选，较早楼层先建立分支':'重骰保留旧候选；较早楼层先建立分支'):b.dataset.tisyaAction==='next'&&id<count-1?'将删除后文再继续':(b.getAttribute('aria-label')??b.textContent));
  const disabled=!!reason;
  if(b.disabled!==disabled)b.disabled=disabled;
  if(b.title!==title)b.title=title;
  if(b.getAttribute('aria-disabled')!==String(disabled))b.setAttribute('aria-disabled',String(disabled));
 }});
 node.querySelectorAll('.mes_button, .mes_edit_buttons > div').forEach(el=>{const title=el.getAttribute('title')??el.getAttribute('data-tooltip')?.split('\n')[0];if(title&&el.dataset.tisyaLabel!==title)el.dataset.tisyaLabel=title;});
}
function syncActionStates(){
 if(!enabled)return;
 const {chat}=context(),busy=messageActionsBusy();
 for(const node of document.querySelectorAll('#chat .mes')){
  if(!node.querySelector('.tisya-actions'))continue;
  const msg=chat[Number(node.getAttribute('mesid'))];
  updateActionStates(node,msg,candidatePosition(msg),busy,chat.length);
 }
}
function decorate(element = null,deferDisplay = true) {
    if(!enabled)return;
    // A one-row edit/swipe projects through the existing rule cache. Only a full
    // decoration may re-read native display rules and refresh every mounted row.
    if(element===null){if(deferDisplay)scheduleNativeDisplayRefresh();else{cancelNativeDisplayRefresh();nativeDisplay?.refresh();}}paragraphActions?.check();
    const {chat}=context(),busy=messageActionsBusy(),tools=messageSlots();
    (Array.isArray(element)?element:element?[element]:[...document.querySelectorAll('#chat .mes')]).forEach(node=>{
        if(appearance&&!appearance.shouldRender(node))return;
        if(!node.querySelector('.tisya-actions')) {
            const row=document.createElement('div');row.className='tisya-actions';

            (node.querySelector('.mes_block')??node).append(row);
            row.addEventListener('click',e=>{const b=e.target.closest('[data-tisya-action]');if(!b)return;e.stopPropagation();run(async()=>{
                const token=messageToken(Number(node.getAttribute('mesid')));
                if(b.dataset.tisyaAction==='candidate-picker'){openCandidates(token);return;}
                if(b.dataset.tisyaAction==='candidate-prev'||b.dataset.tisyaAction==='candidate-next'){const pos=candidatePosition(validate(context(),token));await revisionController.select(token,pos.index+(b.dataset.tisyaAction==='candidate-prev'?-1:1));tableService.clear({scope:'generation'});decorate(node,false);return;}
                if(b.dataset.tisyaAction==='more')return messageMenu(node);
                if(b.dataset.tisyaAction.startsWith('msg-')){overlay._messageToken=token;return messageAction(b.dataset.tisyaAction);}
                if(b.dataset.tisyaAction==='next')return generateAt(token);
                return generateAt(token,true);
            },{exclusive:messageActionExclusive(b.dataset.tisyaAction),decorate:!['candidate-prev','candidate-next'].includes(b.dataset.tisyaAction),label:b.getAttribute('aria-label')||b.textContent.trim()||b.dataset.tisyaAction});});
        }
        const id=Number(node.getAttribute('mesid')),msg=chat[id],pos=candidatePosition(msg),candidates=msg&&!msg.is_user&&!msg.is_system&&pos.total>1;
        syncTurnDirectionEditor(document,node,msg,{controller:communication,onError:error});
        let note='';try{note=msg?.is_user?readTurnDirection(msg):'';}catch(e){note='无法读取本轮要求：'+e.message;}let noteView=node.querySelector('.tisya-turn-direction');
        if(note){if(!noteView){noteView=document.createElement('details');noteView.className='tisya-turn-direction';const heading=document.createElement('summary');heading.textContent='本轮场外要求';noteView.append(heading,document.createElement('p'));(node.querySelector('.mes_block')??node).append(noteView);}if(noteView.lastElementChild.textContent!==note)noteView.lastElementChild.textContent=note;}else noteView?.remove();
        const row=node.querySelector('.tisya-actions'),key=JSON.stringify([tools,pos.label,!!msg?.is_user]);if(row.dataset.slots!==key){row.innerHTML=`<div class="tisya-message-tools">${tools.map(id=>messageToolButton(id)).join('')}</div>`+(candidates?`<div class="tisya-candidate-row" role="group" aria-label="回复版本">${iconButton('上一候选','candidate-prev','left','tisya-orb-button')}<button type="button" class="tisya-candidate-count" data-tisya-action="candidate-picker" aria-label="当前候选" title="选择版本">${esc(pos.label)}</button>${iconButton('下一候选','candidate-next','right','tisya-orb-button')}</div>`:'');row.dataset.slots=key;}
        if(msg?.is_user){for(const b of row.querySelectorAll('[data-tisya-action=regen],[data-tisya-action=msg-regen]')){if(b.getAttribute('aria-label')!=='重投下一条')b.setAttribute('aria-label','重投下一条');const caption=b.querySelector('small');if(caption&&caption.textContent!=='重投下一条')caption.textContent='重投下一条';}}
        appearance?.sync(node,{pending:id===chat.length-1&&(isGenerating()||hasActiveAgentRun()||generationIsBusy())});
        const actionBlock=node.querySelector('.mes_block')??node;if(row.parentElement!==actionBlock||actionBlock.lastElementChild!==row)actionBlock.append(row);
        editToolbarPlacement?.sync(node);
        updateActionStates(node,msg,pos,busy,chat.length);
    });
}
async function run(fn,options={}) {
    try{return await uiOperations.run(fn,options);}catch(err){if(err.code==='TISYA_UI_BUSY'&&uiOperations.state()?.label==='打开所选会话')err.message+=' '+chatSelectionSummary();error(err);}finally{if(options.exclusive!==false&&options.decorate!==false)decorate();}
}
function stopUI() {
    if(characterGroup?.isBusy()||characterGroup?.hasDraft())throw Error('角色页面还有未保存的修改');characterGroup?.dispose();characterGroup=null;
    if(worldbookConsole?.isBusy()||worldbookConsole?.hasDraft())throw Error('世界书还有未保存的修改，请先保存或放弃');worldbookConsole?.dispose();worldbookConsole=null;
    if(uiOperations.busy()||generationIsBusy())throw new Error('请等当前聊天操作完成再返回原生界面');
    onBookSkin(null);
    replyHealth.cancel();assemblyVisuals.release();clearNotebook();clearReader();enabled=false;fontController?.abort();releaseFont?.();releaseFont=null;globalFonts?.dispose();globalFonts=null;observer?.disconnect();cleanups.forEach(fn=>fn());cleanups=[];layout.dispose();document.body.classList.remove('tisya-active','tisya-show-native-menu','tisya-motion-paused');
    document.querySelectorAll('.tisya-actions,.tisya-turn-direction').forEach(el=>el.remove());
    document.querySelectorAll('.tisya-native-tools').forEach(el=>el.classList.remove('tisya-native-tools'));
}
function ensureNativeDisplay(){
 if(!nativeDisplay)nativeDisplay=createNativeDisplayPipeline({nativeStamp:true,enabled:()=>!!context().chatId&&configStore.read().world.theme.nativeRegex,scripts:currentNativeDisplayRules,regexProvider:RegexProvider.instance,substitute:substituteParams,substituteExtended:substituteParamsExtended,contextKey:()=>JSON.stringify([context().chatId,context().characterId,context().groupId,context().chatMetadata?.variables,context().extensionSettings.variables,context().name1,context().name2]),depth:(msg,node)=>Math.max(0,context().chat.length-Number(node.getAttribute('mesid'))-1)});
 return nativeDisplay;
}
function init() {
    if(query('#tisya-shell'))return;
    if(!query('#chat')||!query('#sheld')||!query('#top-settings-holder'))throw new Error('当前宿主布局不匹配，未启用界面');
    settings();getDisplay();
    layout=mountLayout(document);
    ({root,top,controls,overlay}=layout);
    cleanups.push(installComposer(document));
    cleanups.push(mountDirectoryHold(root,{onMenu:directoryMenu,onError:error}));
    editToolbarPlacement=createEditToolbarPlacement(document);
    // Managed surfaces do not necessarily emit a commit for transient edit UI.
    // Native messageEdit focuses the new textarea after inserting its controls.
    const placeEditor=e=>{if(e.target.matches?.('#chat .edit_textarea'))editToolbarPlacement.sync(e.target.closest('.mes'));};
    document.addEventListener('focusin',placeEditor);
    cleanups.push(()=>{document.removeEventListener('focusin',placeEditor);editToolbarPlacement.dispose();editToolbarPlacement=null;});
    motionEnabled=settings().动态效果!==false;
    // A click reaches the native command parser before GENERATION_STARTED.
    // Give it the first frame. A cancelled click or slash command expires.
    const primeSend=event=>{
     if(event.target?.closest?.('#send_but')&&matrixHost.active())assemblyVisuals.prime(event);
    };
    document.addEventListener('click',primeSend,true);
    cleanups.push(()=>document.removeEventListener('click',primeSend,true));
    cleanups.push(mountControlTapFeedback(document,()=>motionEnabled && getDisplay().点触涟漪!==false && getAppearance('extensions').动画效果!==false));
    ensureNativeDisplay();
    appearance=mountMessageAppearance(document,{phonePin,
        openAudience,getChatId:()=>context().getCurrentChatId(),
        getMessage:node=>{
            const c=context(),i=Number(node.getAttribute('mesid')),message=c.chat[i];
            return i===c.chat.length-1&&(isGenerating()||hasActiveAgentRun()||generationIsBusy())?message:readingMessage(message);
        },getPhoneContext:()=>phoneChatKey(context()),
        getPending:node=>Number(node.getAttribute('mesid'))===context().chat.length-1&&(isGenerating()||hasActiveAgentRun()||generationIsBusy()),
        getStreamingSource:(node,msg)=>streamingMessageSource(context(),node,msg),
        onStreamProgress(node,msg,chars,body,closed){
         if(!nativeGenerationOpen||!nativeGenerationMatrix)return;
         const c=context(),p=c.streamingProcessor,id=Number(node.getAttribute('mesid'));
         if(id!==c.chat.length-1||c.chat[id]!==msg||msg.is_user||msg.is_system)return;
         if(p&&(p.messageId!==id||p.isFinished||p.isStopped||p.messageDom&&(p.messageDom[0]??p.messageDom)!==node))return;
         replyHealth.progress(chars,body,closed);
        },
        getCover:msg=>messageCardCover(context(),msg,avatar=>getThumbnailUrl('avatar',avatar),chatMedia),
        getMessageCount:()=>context().chat.length,getInitialRenderCount:()=>power_user.chat_truncation,getMountMargin:()=>getDisplay().楼层挂载范围,getScope:()=>context().getCurrentChatId(),onHistoryReady:node=>decorate(node),
        ...createMessagePreparation({getScope:()=>context().chatId?worldKey(context()):null,getDisplay,getPlayerName}),
        formatPreparedBody:(body,msg,node)=>messageFormatting(body,msg.name,!!msg.is_system,!!msg.is_user,Number(node.getAttribute('mesid')),{},false,{regexPrepared:true,regexSourceText:body}),
        getNativeDisplay:(...args)=>nativeDisplay.project(...args),getRenderKey:(...args)=>nativeDisplay.key(...args),
        preferNative:(message,native,data)=>preferNativeBeauty({message,native,structured:data.structured,...nativeDisplay.state()}),
        formatNativeBody:createNativeBodyFormatter({contextKey:()=>context().chat.length,onError:visualError,enabled:()=>nativeDisplay.state().enabled,scripts:()=>nativeDisplay.state().scripts,regex:(body,msg,node)=>getRegexedString(body,msg.is_user?1:2,{isMarkdown:true,characterOverride:msg.name,depth:Math.max(0,context().chat.length-Number(node.getAttribute('mesid'))-1)}),format:(prepared,source,msg,node)=>messageFormatting(prepared,msg.name,!!msg.is_system,!!msg.is_user,Number(node.getAttribute('mesid')),{},false,{regexPrepared:true,regexSourceText:source})}),
        getDisplay,getAppearance,getPlayerName,saveDisplayPreference,getExtraPlacement:()=>placementsByChat.get(context().chatMetadata)??DEFAULT_EXTRA_PLACEMENT,getJourneyStatus:async(_source,signal)=>{const status=await matrixHost.readJourneyStatus(currentJourneyStatus,signal);return status&&{...status,avatar:label=>chatMedia.avatar(label)};},openHeart:()=>worldDrawer.open('status'),mountMail,packagePanels,getJourneyContext:async()=>({mountFate:async(node,bundle,signal)=>{if(!bundle?.state?.tables?.X_JOURNEY_HEART_SHEETS)return;const url=new URL('./status/folio-reader.js',import.meta.url);const m=await import(url.href);if(!signal.aborted)return m.mountFate(node,bundle,extensionSourceScope());},bundle:await matrixHost.readDatabase(),protagonist:currentStoryBinding(),mediaAtlas:chatMedia,onOpen:target=>worldDrawer.openRecord(target)}),getJourneyVersion:()=>journeyDataVersion,effectRuntime,getMotion:()=>motionEnabled&&!assemblyVisuals.owner()&&!root.classList.contains('tisya-page-open'),onError:visualError,
        formatBody:(body,msg,node)=>messageFormatting(body,msg.name,!!msg.is_system,!!msg.is_user,Number(node.getAttribute('mesid')),
            {FORBID_TAGS:['script','style','custom-style','iframe','object','embed','form','input','button','select','textarea'],FORBID_ATTR:['style','id']},false,{regexPrepared:true,regexSourceText:body}),
        getActionMode,setActionMode,onChooseAction:async(node,source,text,mode)=>{const token=messageToken(Number(node.getAttribute('mesid')));if(readingMessage(validate(context(),token)).mes!==source)throw new Error('消息已变化，请重新选择行动');return chooseReaderAction(token,text,mode);},
    });
    cleanups.push(()=>appearance.dispose());
    chatEffects=mountChatEffects(document,{getDisplay,getAppearance,getMotion:()=>motionEnabled&&getAppearance('extensions').动画效果,onError:visualError});cleanups.push(()=>chatEffects.dispose());
    pet=mountPet(document,{getLifeDesktop:phoneDesktop,getMotion:()=>motionEnabled,onError:visualError,onOpenApp:phoneApp,onVisibility:value=>{const next=structuredClone(settings());next.显示桌宠=value;context().extensionSettings[KEY]=next;context().saveSettingsDebounced();}});cleanups.push(()=>pet.dispose());
    if(settings().显示桌宠===false)pet.setVisible(false);
    turnReviewUI.attachPet(pet);turnReviewUI.setActive(true);cleanups.push(()=>{turnReviewUI.setActive(false);turnReviewUI.attachPet(null);});
    messageNavigation=mountMessageNavigation(document,{getLanding:()=>getDisplay().上条落点,onNavigate:()=>{appearance?.revealHistory();closeNativeDrawers();hidePage();}});cleanups.push(()=>messageNavigation.dispose());
    communicationUI=mountCommunication(document,{controller:communication,onError:error});cleanups.push(()=>{communicationUI?.dispose();communicationUI=null;});
    nativeIdleGuard=mountGenerationIdleGuard(document,{events:context().eventSource,eventTypes:context().eventTypes,waitForIdle:waitForGenerationIdle,isGenerating,onError:error});cleanups.push(()=>{nativeIdleGuard?.dispose();nativeIdleGuard=null;});
    inputShortcuts=mountInputShortcuts(document,{maintenance,getSettings:settings,save:async value=>saveInterfaceSettings({...settings(),输入快捷栏:value}),requirementsControl:communicationUI.trigger,onPhone:()=>openPhoneDesk(),onError:visualError});cleanups.unshift(()=>inputShortcuts.dispose());
    const cancelDialog=e=>{e.preventDefault();close();};overlay.addEventListener('cancel',cancelDialog);
    const listener=async e=>{if(directoryPanel&&!directoryRow?.contains(e.target))closeDirectoryMenu();const b=e.target.closest('[data-tisya-action]');if(!b||(!root.contains(b)&&!overlay.contains(b)&&!top.contains(b)&&!controls.contains(b)))return;const [action,id]=b.dataset.tisyaAction.split(':');
        if(['assistant','user-identity','home','contacts','groups','notes','memory','chat','menu','settings-app','settings-tab','display-settings','display-cache','complete-inspection','context-overview','object-types','record-macros','archive-shelf','tisya-archive-atlas','emotion-atlas','role-library','group-library','group-create','group-edit','select','drawer','section','input-tools','disable','fullscreen'].includes(action)&&!await mayLeaveUtility())return;
        if(action==='home'){home().catch(error);return;}
        if(action==='contacts'){renderEpoch++;contacts();return;}
        if(action==='object-types'){openObjectTypes();return;}
        if(action==='record-macros'){openRecordMacros();return;}
        if(action==='archive-shelf'){openArchiveShelf();return;}
        if(action==='groups'){groupPage();return;}
        if(action==='notes'||action==='memory'){run(()=>openNotebook(action),{exclusive:false});return;}
        if(action==='chat'){close();closeNativeDrawers();hidePage();return;}
        if(action==='menu'){nav();return;}
        if(action==='new-world'||action==='assistant'&&!context().chatId){run(()=>openWorldSeed(),{exclusive:false});return;}
        if(action==='preset-update'){if(await mayLeaveUtility())showPresetUpdate();return;}
        if(action==='selection-diagnostic'){showSelectionDiagnostic();return;}
        if(action==='selection-diagnostic-copy'){navigator.clipboard.writeText(query('#tisya-selection-diagnostic').textContent).catch(error);return;}
        if(action==='directory-menu'){try{directoryMenu(decodeURIComponent(id));}catch(e){error(e);}return;}
        run(async()=>{
        if(action==='complete-inspection')await showCompleteInspection();else if(action==='complete-inspection-copy')await copyCompleteInspection();else if(action==='complete-inspection-export')exportCompleteInspection();else if(action==='assistant')await openAssistant();else if(action==='user-identity')await openIdentity();else if(action==='directory-close')closeDirectoryMenu();else if(action==='directory-back')directoryButtons();else if(action==='directory-group')directoryGroup();else if(action==='directory-group-save')await directoryGroupSave();else if(action==='directory-rename')directoryRename();else if(action==='directory-save')await directorySave();else if(action==='directory-pin')await directoryPin();else if(action==='directory-delete')directoryDeleteAsk();else if(action==='directory-delete-confirm')await directoryDelete();else if(action==='longpress-save'){const slots=[...overlay.querySelectorAll('#tisya-longpress-slots select')].map(s=>s.value).filter(Boolean);longPressSlots({长按菜单:slots});if(JSON.stringify(longPressSlots(settings()))!==JSON.stringify(overlay._longPressSlots))throw Error('配置已变化，请重新打开');await saveInterfaceSettings({...settings(),长按菜单:slots});close();}else if(['candidate-select','candidate-rewrite','candidate-delete','candidate-delete-confirm'].includes(action))await candidateAction(action);else if(action==='message-tools')messageToolsEditor(overlay._messageToken);else if(action==='message-tools-collapse'||action==='message-tools-expand'){const selects=[...overlay.querySelectorAll('#tisya-message-slots select')];selects.forEach((s,i)=>s.value=action==='message-tools-collapse'?(i===0?'more':''):MESSAGE_TOOLS[i][0]);overlay._describeMessageSlots?.();}else if(action==='message-tools-save'){const slots=[...overlay.querySelectorAll('#tisya-message-slots select')].map(s=>s.value).filter(Boolean);if(!slots.includes('more'))throw Error('请保留一个“更多”，以便找回收起的操作');if(new Set(slots).size!==slots.length)throw Error('按钮位置重复');if(JSON.stringify(messageSlots())!==JSON.stringify(overlay._messageSlots))throw Error('配置已变化，请重新打开');await saveInterfaceSettings({...settings(),消息快捷栏:slots});decorate();close();}else if(action==='settings-app')await openSettings();else if(action==='settings-tab')await openSettings(id);else if(action==='display-cache')openChatLoading();else if(action==='context-overview')await openContextInspector();else if(action==='role-library')openCharacterGroup();else if(action==='group-library')openCharacterGroup('group');else if(action==='group-create'){openCharacterGroup('group');}else if(action==='group-menu')groupMenu(id);else if(action==='group-edit'){const g=groupTarget(id);openCharacterGroup('group',String(g.id));}else if(action==='group-open')await openGroup(id);else if(action==='display-settings')await openDisplaySettings();else if(action==='tisya-archive-atlas')await openArchiveAtlas();else if(action==='emotion-atlas')openEmotionAtlas();else if(action==='pet-toggle'){pet.setVisible(!pet.isVisible());close();hidePage();}else if(action==='motion-toggle'){motionEnabled=!motionEnabled;const next=structuredClone(settings());next.动态效果=motionEnabled;context().extensionSettings[KEY]=next;context().saveSettingsDebounced();refreshVisuals();nav(true);}else if(action==='continue-settings'){sheet('继续设置',`<p>点消息下的“继续”，保留该条并生成下一条。旧消息之后的内容会自动删除。</p><label for="tisya-continue-text">自动发送的用户消息</label><p class="tisya-note">需要 user 消息的渠道可在此填写；留空则直接请求下一条。</p><textarea id="tisya-continue-text" aria-label="继续时自动发送的用户消息">${esc(settings().继续用户消息??'')}</textarea>${button('保存','save-continue')}`);}else if(action==='save-continue'){const next=structuredClone(settings());next.继续用户消息=query('#tisya-continue-text').value;context().extensionSettings[KEY]=next;context().saveSettingsDebounced();close();}else if(action==='cache-clear'){await chatLoading.clear();sheet('显示缓存','<p>显示缓存已清理，原聊天、回复候选、记忆与偏好保留。</p>');}else if(action==='font-retry'){startFont();}else if(action==='close')close();else if(action==='drawer')nativeDrawer(id);else if(action==='section')extensionSection(id);else if(action==='fullscreen'){close();hidePage();nativeControl('#option_toggle_fullscreen');}else if(action==='input-tools'){close();closeNativeDrawers();hidePage();inputShortcuts?.open('slots');}else if(action==='card')await showCard(Number(id));else if(action==='new-chat'){const card=context().characters[Number(id)];if(!card)throw Error('角色已不存在，请刷新');openCharacterGroup('character',card.avatar,'new-chat');}else if(action==='select'){openCharacterGroup('character',context().characters[Number(id)]?.avatar);}else if(action==='disable')stopUI();
        else if(action==='group') {
            const card=context().characters[Number(id)];if(!card)throw new Error('角色不存在');
            sheet('角色分组',`<input id="tisya-group-name" aria-label="分组名称" value="${esc(settings().联系人分组[card.avatar]??'未分组')}">${button('保存',`save-group:${encodeURIComponent(card.avatar)}`)}`);
        } else if(action==='save-group') {
            const name=query('#tisya-group-name').value.trim();if(!name)throw new Error('请输入分组名称');
            const avatar=decodeURIComponent(id);if(!context().characters.some(x=>x.avatar===avatar))throw new Error('角色已变化');
            const next=structuredClone(settings());next.联系人分组[avatar]=name;context().extensionSettings[KEY]=next;context().saveSettingsDebounced();contacts();
        } else if(action==='branch-keep'||action==='branch-clear'){const token=overlay._messageToken;validate(context(),token,{tail:true});if(matrixHost.active())await matrixHost.sync();const target=nodeFor(token).querySelector('.mes_create_branch');if(!target)throw Error('原生分支操作未挂载');close();target.click();} else if(action.startsWith('msg-'))await messageAction(action);else if(action==='delete-confirm'||action==='rollback-confirm')await removeMessages(action==='rollback-confirm');
        else if(action==='chat-all') {close();hidePage();document.body.classList.add('tisya-show-native-menu');nativeControl('#options_button');}
    },{exclusive:['directory-group-save','directory-save','directory-pin','directory-delete-confirm','select','msg-edit','msg-branch','msg-delete','msg-rollback','delete-confirm','rollback-confirm'].includes(action),label:b.getAttribute('aria-label')||b.textContent.trim()||action});};
    document.addEventListener('click',listener);cleanups.push(()=>document.removeEventListener('click',listener));
    const escape=e=>{if(e.key==='Escape'){closeDirectoryMenu();close();}};document.addEventListener('keydown',escape);cleanups.push(()=>document.removeEventListener('keydown',escape));
    const input=e=>{if(!e.target.classList.contains('tisya-search'))return;const q=e.target.value.toLowerCase();root.querySelectorAll('[data-search]').forEach(el=>el.hidden=!el.dataset.search.includes(q));};root.addEventListener('input',input);
    paragraphActions=mountParagraphActions(document,{
        capture:node=>messageToken(Number(node.getAttribute('mesid'))),validate:token=>validate(context(),token,{tail:true}),assertIdle,
        format:(text,token)=>messageFormatting(text,token.message.name,!!token.message.is_system,!!token.message.is_user,token.id,{},false,{regexPrepared:true,regexSourceText:text}),
        getSettings:settings,onConfigure:longPressEditor,
        onAction:(token,id)=>{overlay._messageToken=token;return id==='versions'?openCandidates(token):messageAction(({regen:'msg-regen',next:'msg-next',branch:'msg-branch',delete:'msg-delete',rollback:'msg-rollback'})[id]);},
        onMessage:token=>{validate(context(),token,{tail:true});const node=document.querySelector(`#chat .mes[mesid="${token.id}"]`);if(!node)throw Error('消息已离开显示区');messageMenu(node);},
        onBookmark:readerLibrary.save,
        onRevise:(token,selected)=>openRevision(token,selected).catch(error),
        onEdit:token=>{overlay._messageToken=token;return messageAction('msg-edit');},
        onError:error,
    });
    cleanups.push(()=>{paragraphActions?.dispose();paragraphActions=null;});
    const visibility=()=>document.hidden?refreshMotionOnly():refreshVisuals();document.addEventListener('visibilitychange',visibility);cleanups.push(()=>document.removeEventListener('visibilitychange',visibility));refreshVisuals();
    if(!managed) {
        observer=new MutationObserver(records=>{const changed=new Set();for(const r of records){if(r.target.closest?.('.tisya-actions,.tisya-message-visual'))continue;if(r.target.closest?.('.mes_text'))changed.add(r.target.closest('.mes'));for(const n of r.addedNodes)if(n.nodeType===1){if(n.matches?.('.mes'))changed.add(n);else if(!n.matches?.('.tisya-actions,.tisya-message-visual'))for(const mes of n.querySelectorAll?.('.mes')??[])changed.add(mes);}}for(const node of changed)if(node?.isConnected)actionRefresh.notify('MESSAGE_UPDATED',[node.getAttribute('mesid')]);});
        observer.observe(query('#chat'),{childList:true,subtree:true});
    }
    // At generation start the transcript is unchanged. Only busy controls
    // and the pending tail need updating. Real edits retain their own events.
    const actionRefresh=createMessageEventScheduler({onGenerationStart(type){
        if(!enabled)return;
        syncActionStates();
        // Before an ordinary send the last assistant row is still the
        // completed previous reply. The host mounts the new row separately.
        if(type!=='normal'){
         const tail=document.querySelector('#chat .mes[mesid="'+(context().chat.length-1)+'"]');
         if(tail)appearance?.sync(tail);
        }
        nativeGenerationDiagnostics.controlRefreshes++;
    },onGenerationEnd(){
        if(!enabled)return null;
        syncActionStates();scheduleNativeDisplayRefresh();
        nativeGenerationDiagnostics.controlRefreshes++;
        const tail=context().chat.length-1;
        return tail>=0&&document.querySelector('#chat .mes[mesid="'+tail+'"]')?tail:null;
    },decorateBatch:nodes=>decorate(nodes,false),decorate:node=>decorate(node,node===null),
        schedule:fn=>matrixHost.scheduleRender('chat.messages',fn),cancel:stop=>stop(),findById:id=>document.querySelector('#chat .mes[mesid="'+id+'"]'),onBefore:()=>{if(enabled)checkReadingSource();}});
    for(const name of ['GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','MESSAGE_RECEIVED','MESSAGE_UPDATED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED']) {
        const event=context().eventTypes[name];if(!event)continue;
        const refresh=(...args)=>{if(enabled&&!(name==='GENERATION_STARTED'&&isNativePreview(args[1],args[2])))actionRefresh.notify(name,args);};
        context().eventSource.on(event,refresh);cleanups.push(()=>context().eventSource.removeListener(event,refresh));
    }
    let streamTimer=null;
    const refreshStream=()=>{checkReadingSource();if(streamTimer!==null)return;streamTimer=setTimeout(()=>{streamTimer=null;if(!enabled)return;const p=context().streamingProcessor;if(!p)return;const node=document.querySelector('#chat .mes[mesid="'+p.messageId+'"]');if(node)appearance?.sync(node,{pending:!p.isFinished&&!p.isStopped});},32);};
    for(const name of ['STREAM_TOKEN_RECEIVED','SMOOTH_STREAM_TOKEN_RECEIVED','CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED']){
        const event=context().eventTypes[name];if(!event)continue;
        context().eventSource.on(event,refreshStream);cleanups.push(()=>context().eventSource.removeListener(event,refreshStream));
    }
    cleanups.push(()=>clearTimeout(streamTimer));
    cleanups.push(()=>{actionRefresh.dispose();cancelNativeDisplayRefresh();});
    let visibleOpening=captureOpening(context());
    let visibleWorld=context().chatId?configStore.read().key:null;const onChange=()=>{
     if(!matchesOpening(visibleOpening)){
      visibleOpening=captureOpening(context());actionRefresh.cancelPending();
      clearTimeout(streamTimer);streamTimer=null;cancelNativeDisplayRefresh();
     }
     const current=context().chatId?configStore.read().key:null;if(current===visibleWorld)return;visibleWorld=current;if(notebook||utility){close();hidePage();}else if(readerToken||revisionEditor||!root.classList.contains('tisya-page-open'))close();messageNavigation.reset();decorate(null,false);};context().eventSource.on(context().eventTypes.CHAT_CHANGED,onChange);cleanups.push(()=>context().eventSource.removeListener(context().eventTypes.CHAT_CHANGED,onChange));
    home().catch(error);decorate();startFont();void fontsService().refresh().catch(error);
}
export function registerChatSurface() {
    const api=window.__TAURITAVERN__?.api?.chatSurface;
    managed=api?.isManagedOwnershipRequired?.()===true;
    if(managed&&typeof api.registerContentProcessor==='function')api.registerContentProcessor(nativePanelContentProcessor({document,current:(message,id)=>context().chat[id]===message,project:(source,message,id)=>{const pipeline=ensureNativeDisplay();pipeline.refresh();return pipeline.project(source,message,{getAttribute:()=>String(id)});},onError:visualError}));
    if(managed) participant=api.registerParticipant({id:'tisya-ui/message-actions',protocolVersion:api.protocolVersion,didCommitContent({element,content,mesid,signal}){notifySelectedChatContent({element,content,mesid,signal});resetNativePanelSources(content);decorate(element,false);},didMount({element}){decorate(element);return ()=>{editToolbarPlacement?.restore(element);appearance?.restore(element);element.querySelector('.tisya-actions')?.remove();element.querySelector('.tisya-turn-direction')?.remove();};}});
}
// Register independently of ChatSurface ownership: eager hosts deliberately do
// not invoke manifest chatSurface hooks, and their first autoload may precede us.
const nativePanelFormatting=installNativePanelFormatting({
    formatter:context().messageFormatter,document,getMessage:id=>context().chat[id],
    scope:()=>JSON.stringify([context().chatId,context().characterId,context().groupId]),
    enabled:()=>enabled&&!!context().chatId&&configStore.read().world.theme.nativeRegex,
    project:(source,message,id)=>{const pipeline=ensureNativeDisplay();pipeline.refresh();return pipeline.project(source,message,{getAttribute:()=>String(id)});},
    isEager:()=>window.__TAURITAVERN__?.api?.chatSurface?.isManagedOwnershipRequired?.()===false,
    busy:()=>isGenerating()||hasActiveAgentRun()||generationIsBusy()||nativeGenerationOpen||revisionController.active(),
    updateMessageBlock:(...args)=>hostNative.updateMessageBlock(...args),
    requestRender:id=>context().eventSource.emit('TH_REQUEST_RENDER_MESSAGE',id),onError:visualError,
});
const repairNativePanelSources=()=>nativePanelFormatting.repairMissing().catch(visualError);
const hostBindings=[matrixHost.watchWorkspace(window)];
let bootTask=null,hostDisposed=false;
function listenHost(event,handler){
 const bus=context().eventSource;
 bus.on(event,handler);hostBindings.push(()=>bus.removeListener(event,handler));
}
function releaseHost(event){
 if(event.persisted||hostDisposed)return;
 hostDisposed=true;worldVisit++;openedChat=openingChat=startupSources=null;
 configHost.disposeServices();matrixCreator.contextChanged();
 matrixHost.leaveChat();
 for(const off of hostBindings.splice(0))try{off();}catch{lifecycle.failures++;}
}
window.addEventListener('pagehide',releaseHost);
for(const name of ['APP_READY','CHAT_CHANGED','CHAT_LOADED']){const event=context().eventTypes[name];if(event)listenHost(event,repairNativePanelSources);}
void repairNativePanelSources();
const builtinPreset=createPresetUpdateController({getContext:context,document,isBusy:isGenerating});
const defaultActivation=createDefaultActivation({getContext:context,activatePreset:()=>builtinPreset.update({activate:true}),ensureBound:async options=>{
 // New and forked chats only acquire their real owner during activation.
 // Generation joins this same promise, including asynchronous assembly.
 const bound=await matrixHost.ensureBound({...options,syncArchive:false});
 options.assertCurrent?.();
 await matrixHost.restoreWorkspace();
 options.assertCurrent?.();
 return bound;
},isChatReady:c=>typeof c.chatMetadata?.integrity==='string'&&c.chatMetadata.integrity.length>0});
let presetPageControl=null;
listenHost(context().eventTypes.APP_READY,()=>{
    if(hostDisposed)return;
    if(bootTask){lifecycle.repeatBoots++;return bootTask;}
    lifecycle.boots++;
    bootTask=Promise.resolve().then(bootHost);
    return bootTask;
});
async function bootHost(){
    if(hostDisposed)return;
    const bind=(name,fn)=>{const ev=context().eventTypes[name];if(!ev)throw Error('宿主缺少事件 '+name);listenHost(ev,fn);};
    // Install this before any awaited preset/book work: the initial native
    // load can finish while APP_READY listeners are still running.
    // APP_READY and the first CHAT_CHANGED can describe one native visit.
    // Keep its package work only when all opening evidence still agrees.
    let startupWorkspace=captureOpening(context());
    startupWorkspace.owner=startupWorkspace.metadata?.tisya_engine?.chat_uid;
    bind('CHAT_CHANGED',()=>{
     if(hostDisposed)return;
     const now=context();
     if(matchesOpening(openingChat,now)||matchesOpening(openedChat,now)&&openedChat.owner===now.chatMetadata?.tisya_engine?.chat_uid&&
         (nativeGenerationOpen||settlingGeneration!=null||matrixHost.currentHistory())){
      lifecycle.repeats++;return;
     }
     const sameStartup=matchesOpening(startupWorkspace,now)&&(!startupWorkspace.owner||startupWorkspace.owner===now.chatMetadata?.tisya_engine?.chat_uid);
     startupWorkspace=null;
     worldVisit++;lifecycle.opens++;openedChat=null;
     defaultActivation.observeChange();
     matrixHost.leaveChat({sameStartup});
     for(const panel of openPanels)Promise.resolve(panel.close()).catch(visualError);
     styleNotice?.remove();styleNotice=null;
     if(utility?.device||['archive-shelf','record-macros','object-types','book-tables'].includes(utility?.kind))hidePage();
     effectRuntime.clearScene();
     worldlineStory.chatChanged();
     worldlineWorkspace.syncConfiguration(null);
     worldDrawer.chatChanged();
     if(mailboxes.size){for(const dispose of mailboxes)dispose();worldDrawer.invalidate();}
      worldbookConditions.end();
      assemblyVisuals.release();
      // A chat switch is a durability boundary: persist the previous chat's
      // dirty derived snapshot before the new chat's work displaces it.
      void matrixHost.flushProjectionCache();
      const opening=captureOpening(now);
      replyHealth.cancel();stopDeskUpdate();nativeGenerationEpoch++;nativeGenerationOpen=false;nativeGenerationPrepared=false;generationOperations.stop();revisionController.contextChanged();phoneTurn.contextChanged();communication.contextChanged();nativeIdleGuard?.contextChanged();configHost.cancelTransport();matrixCreator.contextChanged();
      tableService.contextChanged();
      // Native navigation owns the first paint. The canonical activation and
      // reconcile still run afterwards; generation awaits the same activation
      // promise and every delayed failure remains visible.
      openingChat=opening;
      opening.ready=afterPaint().then(async()=>{
       const changed=()=>!matchesOpening(opening)||openingChat!==opening;
       if(changed())return;
       const activation=await defaultActivation.chatChanged({syncArchive:false});
       if(activation?.status==='chat-loading'||changed())return;
       await matrixHost.restoreWorkspace();
       if(changed())return;
       await matrixHost.event('CHAT_CHANGED');
       if(changed())return;
       offerStoryStyle(activation);await installStarterSources(activation);
       if(!changed())openedChat={...captureOpening(context()),owner:context().chatMetadata?.tisya_engine?.chat_uid};
      }).finally(()=>{if(openingChat===opening)openingChat=null;else lifecycle.stale++;});
      void opening.ready.catch(cause=>{
       if(!matchesOpening(opening))return;
       lifecycle.failures++;error(cause);
      });
    });
    if(!context().chatId)try{await matrixHost.restoreWorkspace();}catch(e){error(e);}
    if(hostDisposed)return;
    initializePresetConnection(context(),document);
    const presetDrawer=drawerPart(document.querySelector('#ai-config-button'), 'content');
    if(presetDrawer)mountPresetUpdateControl(presetDrawer,builtinPreset,{onError:error,onOpenExtensions:()=>nativeDrawerOriginal('extensions-settings-button')});
    installUserEditHistory(document,context,userEditHistory);
    const readerCache=startReaderCache(window,error);
    try{init();}catch(err){error(err);}

    // Register once independently of the visible surface; expanding a macro is read-only.
    try{const syncMessageCache=createMessageCacheScheduler({window,getScope:()=>context().chatId?worldKey(context()):null,getMessages:()=>context().chat,reconcile:reconcileReaderCache,onError:error});
     for(const name of ['CHAT_CHANGED','MESSAGE_RECEIVED','MESSAGE_UPDATED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','GENERATION_ENDED','GENERATION_STOPPED']){const event=context().eventTypes[name];if(event)listenHost(event,()=>{if(!isGenerating()||['MESSAGE_DELETED','MESSAGE_SWIPE_DELETED','CHAT_CHANGED'].includes(name))syncMessageCache();});}
     syncMessageCache();document.addEventListener('visibilitychange',()=>{if(document.hidden){readerCache.flush();void matrixHost.flushProjectionCache();}});textTransport.install();window.addEventListener('pagehide',event=>{void matrixHost.flushProjectionCache();if(!event.persisted)textTransport.dispose();});context().registerMacro('tisya_config_selected',()=>configHost.selectedText(),'缇斯亚：只装入选中资源');
     // Return control after the host appends a user floor, before the
     // next batch of rendering and world-book work. No dependency on the
     // event for hosts which do not expose it.
     if(context().eventTypes.MESSAGE_SENT)bind('MESSAGE_SENT',id=>{
      if(nativeGenerationOpen&&nativeGenerationPrepared&&nativeGenerationMatrix)return matrixHost.userMessageSent(id);
     });
     // MVU's public update notification precedes its call into Tavern Helper.
     // Register without requiring MVU to have loaded at application startup.
     const replyBreakEnabled=()=>nativeGenerationOpen&&nativeGenerationPrepared&&nativeGenerationMatrix&&!document.hidden;
     listenHost('mag_before_message_update',event=>{
      if(replyBreakEnabled())return matrixHost.replyBreak('variables',event?.message_id,event?.swipe_id);
     });
     const {eventSource:renderEvents,eventTypes:renderTypes}=context();
     if(renderTypes.CHARACTER_MESSAGE_RENDERED&&typeof renderEvents.makeFirst==='function'){
      renderEvents.makeFirst(renderTypes.CHARACTER_MESSAGE_RENDERED,id=>{
       if(replyBreakEnabled()&&Number.isSafeInteger(id)&&document.querySelector('#chat > .mes[mesid="'+id+'"] .mes_text'))
        return matrixHost.replyBreak('mounted',id);
      });
     }
     for(const name of ['USER_MESSAGE_RENDERED','CHARACTER_MESSAGE_RENDERED']){
      if(context().eventTypes[name])bind(name,id=>{
       if(nativeGenerationOpen&&nativeGenerationPrepared&&nativeGenerationMatrix)return matrixHost.messageRendered(name==='CHARACTER_MESSAGE_RENDERED',id);
      });
     }
     for(const name of ['STREAM_TOKEN_RECEIVED','SMOOTH_STREAM_TOKEN_RECEIVED']){
      if(context().eventTypes[name])bind(name,()=>{
       if(!nativeGenerationOpen||!nativeGenerationMatrix)return;
       const c=context(),p=c.streamingProcessor;
       if(!p||p.isFinished||p.isStopped||p.messageId!==c.chat.length-1||typeof p.result!=='string')return;
       const last=c.chat.at(-1);
       if(last&&!last.is_user&&!last.is_system)replyHealth.token(p.result.length);
      });
     }
     bind('MESSAGE_RECEIVED',(id,type)=>revisionController.received(id,type));
     // The host prompt manager renders token previews with Generate(..., true).
     // Reuse the live token counts while a real prompt owns the shared stage.
     if(typeof promptManager?.tryGenerate==='function'){
      const originalPreview=promptManager.tryGenerate;
      promptManager.tryGenerate=async function(...args){
       // Native token previews can also arrive while the finished reply is
       // committing. The same caller must not start a second full assembly then.
       if(!nativeGenerationMatrix||!nativeGenerationOpen&&settlingGeneration!==nativeGenerationEpoch)return originalPreview.apply(this,args);
       nativeGenerationDiagnostics.previewsDeferred++;
      };
     }
     bind('GENERATION_STARTED',(_type,options,dryRun)=>{
      if(isNativePreview(options,dryRun))return;
      try{
       matrixHost.assertNativeResume(options);
       if(enabled&&matrixHost.active()&&!['quiet','impersonate'].includes(_type))assemblyVisuals.begin();
      }
      catch(e){context().stopGeneration?.();error(e);throw e;}
     });
     const excludeProgramLore=p=>excludeTemplateBookEntries(p,storyBookSettings());
     const loadGenerationLore=async p=>{
      excludeTemplateBookEntries(p,storyBookSettings());
      if(!matrixHost.active())return;
      if(!nativeGenerationPrepared)return worldbookConditions.entriesLoaded(p,{preview:true});
      await matrixHost.entriesLoaded(p);
      return worldbookConditions.entriesLoaded(p);
     };
     const beforePromptTemplate=p=>{
      if(!nativeGenerationOpen||!nativeGenerationMatrix||preparationError||!usesPromptTemplate(context())||p?.type==='quiet')return;
      try{matrixHost.captureTemplatePayload(p);}
      catch(e){preparationError=e;blockPayload(p,e);context().stopGeneration?.();error(e);throw e;}
     };
     const finishMainPayload=async p=>{
      if(!nativeGenerationMatrix||p?.type==='quiet'||(!nativeGenerationOpen&&!preparationError))return;
      const visuals=assemblyVisuals.owner();
      nativeGenerationDiagnostics.finalChecks++;
      const timings=nativeGenerationDiagnostics.timings,started=performance.now();
      if(timings&&nativeAssemblyStarted!==null)timings.hostAssemblyMs=elapsed(nativeAssemblyStarted);
      try{if(preparationError)throw preparationError;const result=await matrixHost.payloadReady(p,worldbookConditions.assertReady);replyHealth.mark('sent');if(timings)timings.finalPresetReused=matrixHost.latest()?.promptAudit?.finalPresetReused===true;return result;}
      catch(e){nativeGenerationDiagnostics.finalFailures++;blockPayload(p,e);context().stopGeneration?.();error(e);throw e;}
      finally{if(timings)timings.finalValidationMs=elapsed(started);assemblyVisuals.release(visuals);}
     };
     bind('GENERATION_AFTER_COMMANDS',async(...args)=>{
      if(isNativePreview(args[1],args[2]))return;
      stopDeskUpdate();deskCountable=!['swipe','regenerate','continue','quiet','impersonate'].includes(args[0]);
      nativeGenerationOpen=true;nativeGenerationPrepared=false;nativeGenerationEpoch++;nativeGenerationMatrix=matrixHost.active();preparationError=null;
      const started=performance.now(),timings={};nativeGenerationDiagnostics.timings=timings;nativeAssemblyStarted=null;replyHealth.mark('start');
      setExtensionPrompt('tisya_style_rules','',1,1,false,0);setExtensionPrompt('tisya_table_context','',1,1,false,0);
      try{
       // The first request may arrive before initial preset/chat activation.
       // Join that single boundary before deciding to pass through as native;
       // a settled manually selected foreign preset still remains untouched.
       const activation=defaultActivation.state(),epoch=nativeGenerationEpoch;
       if(nativeGenerationMatrix||!activation.started||activation.pending)await readyWorldChat();
       if(epoch!==nativeGenerationEpoch||!nativeGenerationOpen)throw Object.assign(Error('准备期间会话或生成已变更'),{code:'PREPARATION_STALE'});
       nativeGenerationMatrix=matrixHost.active();if(!nativeGenerationMatrix){assemblyVisuals.release();return;}builtinPreset.assertReady();
       timings.activationMs=elapsed(started);
       if(worldSeedService.isBusy()||identityService.hasPending()||identityService.isBusy()||characterGroup?.isBusy()||worldbookConsole?.isBusy()||worldbookConsole?.hasUnconfirmedSettings())throw Error('资料保存尚未完成，请先等待或重试保存');
       const sideStarted=performance.now();await phoneTurn.begin(...args);await communication.beginNative(String(query('#send_textarea')?.value??''),...args);timings.sidePreparationMs=elapsed(sideStarted);
       const matrixStarted=performance.now();await matrixHost.before(...args);timings.matrixPreparationMs=elapsed(matrixStarted);
       if(!['quiet','impersonate'].includes(args[0])){
        worldbookConditions.begin(args[0]??'normal',args[1]??{},matrixHost.contextJobs());
        const {eventSource,eventTypes}=context();
        if(usesPromptTemplate(context())){
         if(typeof eventSource.makeFirst!=='function'||typeof eventSource.makeLast!=='function')throw Error('宿主无法在提示词模板前后锁定梦境资料');
         // Hide declarative definitions before the host's EJS listeners.
         eventSource.makeFirst(eventTypes.WORLDINFO_ENTRIES_LOADED,excludeProgramLore);
         eventSource.makeLast(eventTypes.WORLDINFO_ENTRIES_LOADED,loadGenerationLore);
         eventSource.makeFirst(eventTypes.CHAT_COMPLETION_SETTINGS_READY,beforePromptTemplate);
         eventSource.makeLast(eventTypes.CHAT_COMPLETION_SETTINGS_READY,finishMainPayload);
        }
        nativeGenerationPrepared=true;
        nativeAssemblyStarted=performance.now();
       }
      }catch(e){assemblyVisuals.release();await phoneTurn.stopped().catch(error);await communication.stopped().catch(error);preparationError=e;context().stopGeneration?.();error(e);throw e;}
     });
     bind('WORLDINFO_ENTRIES_LOADED',loadGenerationLore);
     bind('WORLDINFO_SCAN_DONE',p=>nativeGenerationPrepared&&!p?.isDryRun?worldbookConditions.scanDone(p):undefined);
     bind('WORLD_INFO_ACTIVATED',entries=>nativeGenerationPrepared?matrixHost.activated(entries):undefined);
     bind('GENERATE_AFTER_COMBINE_PROMPTS',async p=>{
      if(p?.dryRun||!nativeGenerationOpen||!nativeGenerationMatrix)return;
      try{if(preparationError)throw preparationError;return await matrixHost.afterCombine(p);}
      catch(e){preparationError=e;context().stopGeneration?.();error(e);throw e;}
     });
     bind('CHAT_COMPLETION_SETTINGS_READY',finishMainPayload);
     bind('GENERATION_ENDED',finishMainGeneration);
     bind('GENERATION_STOPPED',async()=>{
      replyHealth.mark('stop');assemblyVisuals.release();worldbookConditions.end();nativeGenerationEpoch++;generationOperations.stop();revisionController.stopped();nativeGenerationOpen=false;nativeGenerationPrepared=false;
      await phoneTurn.stopped().catch(error);await Promise.all([matrixHost.event('GENERATION_STOPPED'),communication.stopped().catch(error)]);
     });
     matrixHost.register();for(const name of ['MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED']){const ev=context().eventTypes[name];if(ev)listenHost(ev,(...args)=>{if(!revisionController.active())matrixHost.event(name,...args).catch(error);});}
     window.Tisya=Object.freeze({version:VERSION,workshop:Object.freeze({preflight:pack=>workshop.preflight(pack),project:records=>workshop.project(records)}),phone:Object.freeze({selectionKey:phoneSelectionKey,desk:openPhoneDesk,openIdentity:()=>openIdentity(),initializeLife:async()=>initializeLifeForCurrentSelection(await getPhoneService()),contextKey:()=>phoneChatKey(context()),recoverPending:options=>phoneTurn.recoverPending(options),service:async()=>{const c=context(),key=phoneChatKey(c),metadata=c.chatMetadata,chat=c.chat,assertCurrent=()=>{const live=context();if(phoneChatKey(live)!==key||live.chatMetadata!==metadata||live.chat!==chat){const error=Error('聊天已切换，请在当前聊天重新打开手机。');error.code='PHONE_CONTEXT_CHANGED';throw error;}};const service=await phoneTurn.service(undefined,{refresh:false});assertCurrent();if(!isGenerating()&&!revisionController.active()&&!phoneTurn.state().active)await phoneTurn.reconcile();assertCurrent();return service;},snapshot:sourceId=>phoneTurn.snapshot(sourceId),source:message=>phoneTurn.source(message),open:options=>openVirtualPhone(options),close:async()=>{if(!await mayLeaveUtility())return false;hidePage();return true;},state:()=>phoneTurn.state()}),mail:Object.freeze({open:openJourneyMail,read:()=>makeJourneyMail().read()}),matrix:matrixHost,mediaAtlas:chatMedia,worldline:worldlineConfig,worldlineWorkspace,worldDrawer,worldlinePanelRenderers,worldlinePanelRuntime,worldlineMatrixReader,worldlineStory,mediaCache,audio:audioController,effects:effectRuntime,initialization:initializationService,builtinBooks,creator:matrixCreator,presentation:extensionPresentation,archive:Object.freeze({open:target=>openArchiveAtlas(target).catch(cause=>{error(cause);return false;})}),builtinPreset:()=>{const s=builtinPreset.state();return {receipt:s.receipt,error:s.error?.message??null,busy:s.busy};},operationState:()=>uiOperations.state(),register,registry,communication:{read:()=>communication.view()},tables:Object.freeze({read:()=>matrixDatabase.read(),commit:input=>matrixDatabase.commit(input),sources:sourceBookReader,creation:matrixCreator,foundation:tableService.matrixFoundation,conditions:conditionService}),contracts:{generation:GENERATION_CONTRACTS,mode:MODE_CONTRACT,archive:ARCHIVE_CONTRACT,validateGeneratedTask},configuration:{read:()=>matrixHost.config.read(),save:(...args)=>matrixHost.config.save(...args)},request:(...args)=>configHost.request(...args),context:()=>configHost.preview()});
     for(const name of ['MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED','CHAT_CHANGED']){const ev=context().eventTypes[name];if(ev)listenHost(ev,schedulePhoneHistory);}
     window.addEventListener('pagehide',event=>{if(!event.persisted){nativeSourceLayers.dispose();defaultActivation.dispose();presentationMedia.dispose();audioController.dispose();effectRuntime.dispose();void nativePluginHost.dispose().catch(error);worldDrawer.dispose();unsubscribeWorldlinePanels?.();void worldlinePanelRuntime.dispose();mediaCache.dispose();phoneTurn.dispose();for(const row of phoneServices.values())row.service?.dispose();}});

    }catch(err){error(err);}
    emotionCatalog(document).ready.catch(()=>error(new Error('表情图鉴加载失败，请更新扩展后重启。')));
    // Take over the native surface and install every generation guard first.
    // APP_READY may be replayed after native auto-load already emitted
    // CHAT_CHANGED. Join the same chat binding and let integrity gate a
    // placeholder whose native load is still in progress.
    const startup=captureOpening(context());
    startupSources=startup;
    startup.ready=new Promise(resolve=>setTimeout(resolve,0)).then(()=>{
      if(hostDisposed)return [];
      const activation=defaultActivation.chatChanged({syncArchive:false});
      return Promise.allSettled([activation,builtinBooks.update({cached:true})]);
    }).then(async([activation,books])=>{
      if(hostDisposed)return;
      if(activation.status==='rejected')error(activation.reason);
      else if(matchesOpening(startup)&&!openingChat&&!matchesOpening(openedChat)){
       offerStoryStyle(activation.value);
       if(books.status==='fulfilled'&&!openingChat)await installStarterSources(activation.value);
      }
      if(books.status==='rejected')error(books.reason);
      else if(books.value.status!=='ready')error(Error('内置书部分更新待处理：'+JSON.stringify({conflicts:books.value.conflicts,errors:books.value.errors})));
    }).catch(error).finally(()=>{if(startupSources===startup)startupSources=null;});
}

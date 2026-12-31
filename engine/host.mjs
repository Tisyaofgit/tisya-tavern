import {createObjectTypeService} from './object-type-service.mjs';
import {TYPE_TABLE,typeSchema,assignmentId} from './object-registry.mjs';
import {createRecordMacroService} from './record-macro-session.mjs';
import {compileRecordRoutes,readDefinitions,programFor,recordFrameCache,routeAtPrefix} from './record-macros.mjs';
import {runRecordTurn} from './record-turn.mjs';
import {createArchiveShelf} from './archive-shelf.mjs';
import {readablePreferences} from './archive-reader.mjs';
import {fateMessages} from './fate-turn.mjs';
import {createActionEntries} from './action-entries.mjs';
import {workContract} from './parameter-registry.mjs';
import {createWorkspaceQueries} from './workspace-queries.mjs';
import {bindDurationWorkspace} from './workspace-program.mjs';
import {createServiceEngine,canonicalUses} from './service-engine.mjs';
import {compileEvolutionSlots,evolutionDeclarations,evolutionForms} from './evolution.mjs';
import {serviceIndex,workForms,normalizeFields} from './service-registry.mjs';
import {createServiceTools,serviceData} from './service-tools.mjs';
import {compileServiceModules} from './service-modules.mjs';
import {oncePerKey,createToolFlights,createSerialQueue} from './service-batch.mjs';
import {createWorkspaceDispatcher,createWorkspaceChanges,watchWorkspaceChanges} from './lifecycle.mjs';
import {createMatrixFields} from './factor-registry.mjs';
import {createInfluenceReader} from './influence-projection.mjs';
import {createArchiveVariableReader} from './archive-variables.mjs';
import {audienceScope} from './extension-sources.mjs';
import {extensionWorld} from './extension-world.mjs';
import {listWorldlineOpenings} from './worldline-openings.mjs';
import {combineDossiers} from './dossier-routing.mjs';
import {EXTENSION_PREFERENCE_TABLE} from '../extension-preferences.mjs';
import {previewFormMigration,previewNumberCount} from './form-format-migration.mjs';
import {assertObjectUniqueness} from './object-identity.mjs';
import {reviewPreviewInput,reviewPreview} from './review-preview.mjs';
import {createChatArchiveStorage} from './chat-archive-book.mjs';
import {applyReviewAction} from './review-host-actions.mjs';
import {reviewRows,reviewCatalog,projectReviewSchema,validateReviewSettings,reviewRequirements,backfillForm} from './review-workflow.mjs';
import {collectReviewHistoryArchives,prepareReviewHistoryAsync,historyHeadCurrent,applyReviewHistory,ensureReviewHistoryPayload} from './review-history.mjs';
import {enableTurnReview,reviewProjection,reviewBlocks,addTurnDecision} from './turn-review.mjs';
import {phoneIndicator} from './phone-workspace.mjs';
import {phoneOriginStatus} from './phone-origin-status.mjs';
import {readProseIdentity} from './identity.mjs';
import {preferenceTextRows,preferenceFormValues,collectStyleProfile} from './preference-editor.mjs';
import {workshopPackageRows} from './workshop-service.mjs';
import {createGlobalPreferenceStore,GLOBAL_PREFERENCE_CONTEXT,stageRouteFork} from './global-preferences.mjs';
import {atlasEntityOrigins,updateMatrixAtlasIndex} from '../tables/matrix-atlas-index.mjs';
import {displayFormatMaterial,restoreDisplayFormatEntities} from './display-format.mjs';
import {narrativeSourceFragments} from './narrative-source-policy.mjs';
import {applyRequestLayers,createPromptSourceMap} from './request-layers.mjs';
import {projectSystemAuthority} from './system-authority.mjs';
import {createMatrixContextRecorder} from './context-recorder.mjs';
import {createBookWorkspace} from './worldbook-workspace.mjs';
import {assertNativeWrites,bookTableId,tableProjection} from './worldbook-tables.mjs';
import {deliverWorldbooks,preflightWorldbooks,readObjectValues} from './worldbook-runtime.mjs';
import {openBookEdition,registerBookReceipt} from './worldbook-registry.mjs';
import {usesPromptTemplate} from './template-dream-sources.mjs';
import {createNativePresetLayers} from './native-preset-layers.mjs';
import {phoneFormReferenceCandidates} from './phone-form-contract.mjs';
import {effectivePreferences,preferenceWishSlot} from './preferences.mjs';
import {evaluateTagConditions,tagProjectionInput,createTagRegistry} from './tag-system.mjs';
import {historyWindow,limitNativeHistory} from '../config/history-context.js';
import {contractorMessages} from './contractor.mjs';
import {resourcePromptSlots,configureRenderingResources} from '../rendering-resources.js';
import {revisionMessages,specializeRevision,revisionPreferenceChanges} from '../revision.js';
import {userRevisionMaterial,userRevisionMessages} from '../user-revision.js';
import {appendContractorMessages,appendDeliveryMaterial,assertDeliveryTail,lockDeliveryTail} from '../communication.js';
import {applyGeneration,generationValues,assertGeneration} from './generation.mjs';
import {Controller,indexedStorage,chatKey,captureMessages,ensureMessages,signature as messageListSignature,NS,PROMPT_KEY} from './controller.mjs';
import {Runtime} from './runtime.mjs';
import {openItinerarySession} from './itineraries.mjs';
import {decodePhoneDatabase} from './phone-database.mjs';
import {importPhone} from '../phone-core.mjs';
import {databaseSnapshotAtMessage,databaseSnapshotBeforeMessage,archiveMoment} from './database-snapshot.mjs';
import {inversePatch,forkHistory,matrixChanges} from './journal.mjs';
import {reconcilePhoneBundle} from './phone-bootstrap.mjs';
import {snapshotProjection,constrainedWorkspace} from './projection-cache.mjs';
import {createFinalProjectionCache,compactRuntimeWorkspace,authoritativeWorkspace} from './final-projection-cache.mjs';
import {mainProposalReviewChanges,MAIN_PROPOSAL_TABLE_IDS,MAIN_PROPOSAL_INTERNAL_FIELDS} from './main-proposals.mjs';
import {storyPacket,initializeState,extendMatrixCatalog} from './materials.mjs';
import {appendXmlSection,xmlSection} from './prompt-sections.mjs';
import {narrativeSection} from './narrative-material.mjs';
import {createConfiguration,materialNames,identitySlots,preparePromptPlan,compilePromptText,isMatrixPreset,applyCompiledMessages} from './config.mjs';
import {narrativeRoster} from './narrative-material.mjs';
import {planMailDelivery} from './companion-prompt.mjs';
import {formDeliveryCheck} from './reply-form-ownership.mjs';
import {worldlinePromptMaterial,readWorldlineConfig,worldlineRoleConditions,WORLDLINE_TABLE,WORLDLINE_RECORD} from './worldline-config.mjs';
import {configureTags,tagConfiguration} from './tags.mjs';
import {createWorkspaceTasks} from '../workspace-tasks.js';
import {journeyWorldId} from './journey-mail-store.mjs';
import {earlyParcelHolding,reviewedMailCandidate,journeyCandidateKey} from './journey-mail-reviewed.mjs';
import {messageSignature} from './message-identity.mjs';
import {clone,fail,asError,digest,stable,sha256Async} from './common.mjs';
import {prepareNativeMvu} from '../config/native-mvu.js';
import {excludeTemplateBookEntries,readStoryReferenceBooks,applyStoryReferenceBooks} from './template-book.mjs';
const nativeWorld={context:{owner:'native',card:true},mode:'matrix',modes:{matrix:{nativeMvu:'on'}},tables:{nativeBridge:false}};
const MAIN_PROPOSAL_REVIEW_CAPABILITY=Symbol('tisya.main-proposal-review');
function turnValidationIssues(failures){
 return failures.flatMap(warning=>{
  const error=warning.error??{},issues=error.details?.issues;
  if(Array.isArray(issues)&&issues.length)return clone(issues);
  return [{code:error.code??warning.code??'REVIEW_INVALID',message:error.message??warning.message??'填写校验失败',...clone(error.details?.formLocation??{})}];
 });
}
function archiveFailure(journal,entry){
 if(!entry)return null;
 const sourceKey=(journal.scope?.branch_ref??'main')+'/'+entry.uid+'@'+entry.revision;
 return entry.warnings.find(w=>w.source_key===sourceKey&&/^ARCHIVE_/.test(w.code??'')&&w.code!=='ARCHIVE_DECLARED_PENDING');
}
function turnArchiveIssue(journal,entry){
 const warning=archiveFailure(journal,entry);
 return warning?warning.error?.message??warning.message??null:null;
}
function archiveReviewFields(journal,entry){
 const warning=archiveFailure(journal,entry);
 if(!warning)return {};
 return {archiveIssues:turnValidationIssues([warning]).map(issue=>({...issue,channel:'archive'}))};
}
// A microtask inside requestAnimationFrame can resume formatting before
// paint. Post one task from that frame, and never depend on a visible tab.
export function yieldReplyFrame(win,yieldTask){
 if(!win.document||win.document.hidden||!win.requestAnimationFrame)return yieldTask();
 return new Promise(resolve=>{
  let done=false,frame;
  const finish=()=>{
   if(done)return;
   done=true;win.clearTimeout(timer);win.cancelAnimationFrame?.(frame);
   resolve(yieldTask());
  };
  const timer=win.setTimeout(finish,64);
  frame=win.requestAnimationFrame(finish);
 });
}

const serviceRegistry=Object.freeze({...serviceIndex(createServiceTools()).api,
 forms:Object.freeze([...Object.values(workForms),...evolutionForms])});
export function createMatrixHost({onBookSkin,lowMemory=constrainedWorkspace(),hasCompanion=()=>false,onReviewed,replyInProgress=()=>false,canOpenBlank=()=>false,readNativeCheckpoint,onMediaCommit,getContext,getSource,loadCatalog,catalogSignature=null,storage=null,persistSettings,persistMetadata,persona=()=>'',getHistoryLimit=()=>50,projectToolTurns,getContractorMessages=async()=>[],getDisplayRules=()=>[],nativeSources=null,expand=s=>s,assertIdle=()=>{},assertTurnReady=()=>{},onError=()=>{},onHistoryNotice=()=>{},manualReview=false,request=null,archiveBooks=null,retryBinding=null,requestTransport=null,chatExists=null,workshop=null,conditionService=null,journeyMailTurn=null,acceptedJourneyMail=null,afterJourneyMail=null}){
 let storageOwner;storage??={listSaves:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).listSaves(...a),readSave:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).readSave(...a),get:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).get(...a),set:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).set(...a),commit:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).commit(...a),stat:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).stat(...a),workspaceToken:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).workspaceToken(...a),listStyleSources:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).listStyleSources(...a),listSharedCharacters:(...a)=>(storageOwner??=indexedStorage(globalThis.indexedDB)).listSharedCharacters(...a)};
 let pendingRevision=null,pendingUserRevision=null;let catalogPromise,prepared=null,latest=null,slots={},busy=false,referenceSnapshot=null,narrativeLoreSnapshot=null,warmProjection=null,preparedTurn=null,peekBatch=null,materialHistory={key:null,messages:[]};const listeners=new Set(),databaseReads=new Map(),historyIdentityWrites=new WeakMap();
 let npcMailPending=null,reviewSettlement=null;
 let reviewEpoch=0;
 const reviewStats={activeDirectives:0,scopedDirectives:0,strengthDirectives:0,toCells:0,toArchive:0,duplicateCopies:0,optionalCitations:0,archiveCitationErrors:0,snapshotReuses:0,deferred:0,catalogs:0,indexBuilds:0,fieldJobs:0,sceneClockRows:0,captionMatches:0,captionConflicts:0,proposalFailures:0,proposalEnumErrors:0,proposalRepeats:0,settlementJobs:0,checkReuses:0,staleDrops:0,failures:0};
 const displayReads={checkpointHits:0,checkpointFallbacks:0,replyMediaHits:0,archiveHeads:0,journeyReads:0,journeyShared:0,journeyStale:0,journeyErrors:0,worldReads:0,worldHits:0,worldStale:0,worldErrors:0};
 let journeyRead=null,journeyEpoch=0,worldRead=null;
 const historyDiagnostics={sharedHeadReads:0,mediaHeadHits:0,identitySaves:0,identitySaveFailures:0,archiveReuses:0,preassemblyReady:0,preassemblyHits:0,preassemblyMisses:0,preassemblyErrors:0,deskBatches:0,deskPrepared:0,deskWriteReuses:0,phonePresence:0,phoneWriteReuses:0,mailNoReply:0,bodyUnreadable:0,lastBodyCode:null,lastBodyIssue:null,emptyTurnReads:0,appendedTurnReads:0,recallCandidates:0,recallPicked:0,recallAxes:0,recallPreferences:0,asyncHistory:0,exactHistoryChecks:0,replyBreaks:0,uiYields:0};let sharedBundleReads=0,shortWorkspaceReads=0,sharedDatabaseViews=0;
 const catalogCacheWarning=error=>{try{onError(Error('表单目录缓存不可用，已使用正式目录：'+error.message));}catch{}};
 const catalog=()=>{if(!catalogPromise){const request=Promise.resolve().then(async()=>{
  const cacheKey='derived:tisya-matrix-catalog',signed=typeof catalogSignature==='string'&&/^[a-f0-9]{64}$/.test(catalogSignature);
  if(signed)try{const row=await projectionStorage.get(cacheKey);if(row?.format==='tisya.matrix-catalog/3'&&row.signature===catalogSignature&&typeof row.bytes==='string'&&typeof row.projectionSignature==='string'&&await sha256Async(catalogSignature+'\n'+row.bytes)===row.projectionSignature)return JSON.parse(row.bytes);}catch(error){catalogCacheWarning(error);}
  const value=await loadCatalog();
  if(signed){const sourceBytes=stable(value);if(await sha256Async(sourceBytes)!==catalogSignature)fail('CATALOG_SIGNATURE_MISMATCH','新版表单定义内容校验失败，请更新扩展后重试');}
  const result=extendMatrixCatalog(value);
  if(signed)try{const bytes=stable(result),projectionSignature=await sha256Async(catalogSignature+'\n'+bytes);await projectionStorage.set(cacheKey,{format:'tisya.matrix-catalog/3',signature:catalogSignature,projectionSignature,bytes});}catch(error){catalogCacheWarning(error);}
  return result;
 }).catch(error=>{if(catalogPromise===request)catalogPromise=null;throw error;});catalogPromise=request;}return catalogPromise;};
 // The database remains authoritative; this is a complete derived snapshot.
 // Exact input evidence is checked before reuse, so an unchanged reopen does
 // not reconcile the same bundle again and changed evidence cannot go stale.
 const tasks=createWorkspaceTasks(lowMemory?{idle:3500}:{});
 const projectionStorage=storage,finalProjection=createFinalProjectionCache({tasks,lowMemory,deferPersist:()=>!!reviewSettlement||replyInProgress(),ownComputed:true,yieldShared:yieldToHost,storage:projectionStorage,onError,persist:compactRuntimeWorkspace,restore:async(derived,input,owner)=>derived?.bundle?.workspace_short&&input?.bundle?{...derived,bundle:await authoritativeWorkspace(storage,owner,input.bundle)}:derived});
 let sharedDirectoryReport={status:'unavailable',count:0,error:null};
 const account=()=>getContext().extensionSettings?.[NS]?.owner_ref??null;
 async function storyStyles(){
  const profile=account(),visit=controller.captureVisit();
  const key=chatKey(ctx()),owner=ctx().chatMetadata?.[NS]?.chat_uid;
  const guard=()=>{if(!visit()||profile!==account()||!key||!owner||key!==chatKey(ctx())||ctx().chatMetadata?.[NS]?.chat_uid!==owner)fail('CHAT_CHANGED','当前故事已变，请重新选择。');};
  guard();
  const list=await projectionStorage.listStyleSources?.(owner,profile)??[],stories=config.read().stories??{};
  guard();
  const options=Object.entries(stories).flatMap(([id,s])=>{
   if(id===key||!s.play?.choices)return [];
   try{return [{id,name:JSON.parse(id)[2],play:s.play}];}catch{return [];}
  });
  const rows=list.map(({name,owner:id,token})=>{
   const matches=options.filter(item=>item.name===name);
   return {name,async read(){
    guard();let bundle;
    try{bundle=projectionStorage.readSave?await projectionStorage.readSave(profile,id,token):await projectionStorage.get(id);}
    catch(error){guard();if(['SAVE_CONFLICT','SAVE_UNAVAILABLE'].includes(error.code))fail('STYLE_SOURCE_CHANGED','来源故事已更新，请重新读取。');throw error;}
    const check=await projectionStorage.stat(id);guard();
    if(!bundle||check?.token!==token)fail('STYLE_SOURCE_CHANGED','来源故事已更新，请重新读取。');
    const state=bundle.state;
    return collectStyleProfile(matches.length===1?matches[0].play:null,preferenceTextRows(state),createTagRegistry(),{custom:true,state});
   }};
  });
  for(const option of options)if(list.filter(x=>x.name===option.name).length!==1||options.filter(x=>x.name===option.name).length!==1)
   rows.push({name:option.name+' · 文风设置',read:async()=>{guard();return collectStyleProfile(option.play,{},createTagRegistry());}});
  return rows;
 }
 async function listSharedCharacters(){
  if(!projectionStorage.listSharedCharacters)return [];
  const key=chatKey(ctx()),profile=account(),owner=ctx().chatMetadata?.[NS]?.chat_uid,visit=controller.captureVisit();sharedDirectoryReport={status:'collecting',count:0,error:null};
  try{
   const entries=await projectionStorage.listSharedCharacters(owner,profile);
   if(!visit()||profile!==account()||owner!==ctx().chatMetadata?.[NS]?.chat_uid)fail('CHAT_CHANGED','聊天已切换，请重新打开角色目录');
   sharedDirectoryReport={status:entries.length?'available':'empty',count:entries.length,error:null};
   return entries;
  }catch(error){
   if(visit()&&key===chatKey(ctx())&&profile===account())sharedDirectoryReport={status:'error',count:0,error:error.code??'SHARED_CHARACTER_DIRECTORY'};
   throw error;
  }
 }
 const macroStory=()=>getContext().chatMetadata?.[NS]?.chat_uid;
 const globalPreferences=createGlobalPreferenceStore({storage:projectionStorage,loadCatalog:catalog,formatOwner:account,routeStory:macroStory,
  routeMessages:()=>{
   const c=getContext(),end=c.chat?.findIndex(m=>!m.extra?.[NS]?.uid)??-1;
   return captureMessages(c,{excludeFrom:end<0?null:end});
  }});
 const baseConfig=createConfiguration({getContext,persist:persistSettings,assertIdle});
 const config={...baseConfig,async save(next){
  const old=baseConfig.read().story.referenceBooks;
  const saved=await baseConfig.save(next);
  if(JSON.stringify(old)!==JSON.stringify(saved.story.referenceBooks)){
   booksWorkspace.reset();
   if(onBookSkin)await refreshBookPresentation();
  }
  return saved;
 }};
 const ctx=()=>{const c=getContext();return {...c,saveMetadata:()=>persistMetadata(c,{id:c.chatId,character:c.characterId,group:c.groupId,meta:c.chatMetadata})};};
 const contextRecorder=createMatrixContextRecorder({getKey:()=>chatKey(ctx()),getScope:()=>JSON.stringify([account(),macroStory()]),transport:requestTransport});
 function nativeParent(c,key){
  const name=c.chatMetadata?.main_chat;
  if(!key||typeof name!=='string'||!name||!c.chatMetadata.integrity)return null;
  const [kind,subject]=JSON.parse(key);
  return JSON.stringify([kind,subject,name]);
 }
 function phoneOrigins(c,key,meta=c.chatMetadata?.[NS]){
  const parent=nativeParent(c,key);
  if(!parent||!meta?.origin_chat_keys?.includes(parent))return [];
  const scope=JSON.parse(key);
  return meta.origin_chat_keys.filter(origin=>{
   try{const value=JSON.parse(origin);return value[0]===scope[0]&&value[1]===scope[1];}catch{return false;}
  });
 }
 const bundleProjection=snapshotProjection((bundle,...args)=>reconcilePhoneBundle(manualReview?enableTurnReview(bundle):bundle,...args),{retain:!lowMemory}),materialProjection=snapshotProjection((state,scope,history)=>storyPacket(new Runtime(state),{...scope,visible_history:history,...(manualReview?{reviewHistory:true}:{})}),{retain:!lowMemory});
 const archive=archiveBooks?createChatArchiveStorage({storage,books:archiveBooks,getContext:ctx,manual:true,tasks,precompute:!lowMemory}):null;if(archive)storage=archive.storage;
 const phoneProof=c=>{const key=chatKey(c),nativeMessages=(c.chat??[]).map(m=>({mes:m.mes,is_user:m.is_user,is_system:m.is_system,extra:{tisya_engine:m.extra?.tisya_engine},swipe_id:m.swipe_id,swipes:m.swipes,swipe_info:m.swipe_info?.map(info=>({extra:{tisya_engine:info?.extra?.tisya_engine}})),tt_swipe_cold:m.tt_swipe_cold}));return {contextKey:key,nativeMessages,allowedOriginContextKeys:phoneOrigins(c,key)};};
 const reconcile=(bundle,messages,scope,proof=phoneProof(ctx()))=>bundleProjection(bundle,messages,scope,proof);
 const projectMaterials=(bundle,scope,playerBinding,history=materialHistory.key===chatKey(ctx())?materialHistory.messages:[])=>{try{return materialProjection(bundle.state,{...scope,playerBinding},history);}catch(e){return {materials:{},materials_error:asError(e)};}};
 function committedResponse(result,next){
  const frame=materialFrame(phoneProof(ctx()));
  return {...result,bundle:next,preview:false,unchanged:false,materialWindow:frame.stamp,
   ...projectMaterials(next,next.journal?.scope??next.state.runtime?.scope,config.playerBinding(),frame.history)};
 }
 const notify=(r,id,stamp,delta=null)=>{
  latest=r;peekBatch=null;journeyRead=null;worldRead=null;journeyEpoch++;
  if(id&&r?.bundle&&typeof stamp==='string'){
   // Reconcile can turn its result into a committed bundle in place. The
   // write receipt then supersedes the head of the earlier projection input.
   const token=storage.workspaceToken?.(r.bundle);
   if(token)projectionHeads.delete(r.bundle);
   warmProjection={id,revision:r.bundle.local_revision??0,stamp,bundle:r.bundle,token:token??projectionHeads.get(r.bundle)?.token};preparedTurn=null;
   if(r.preview!==true)scheduleNextTurn();
   // A restored workspace needs no registration. A full legacy/uncached pass
   // adopts even an unchanged result once so its new transactional head and
   // native evidence become a durable /3 workspace; later reopens skip this.
   if(r.preview!==true&&r.workspaceRestored!==true&&(r.unchanged!==true||typeof storage.stat==='function')){
    const c=ctx(),messages=captureMessages(c),scope=r.bundle.journal?.scope??r.bundle.state.runtime?.scope;
    void finalProjection.adopt(id,{bundle:r.bundle,messages,scope,proof:phoneProof(c),playerBinding:config.playerBinding(),manualReview},r);
   }
  }
  if(r?.bundle&&!r.preview&&!r.unchanged){
   if(!delta)changeFeed.reset();
   if(!id||ctx().chatMetadata?.[NS]?.chat_uid===id)wakeFields();
   peers?.signal();
  }
  dispatchViews(r,id,delta);
  if(prepared?.mediaDeferred&&prepared.warmed?.id===id&&r.bundle?.state&&!r.preview){
   prepared.mediaDeferred=false;
   const key=prepared.key;
   Promise.resolve().then(()=>{if(chatKey(ctx())===key)onMediaCommit?.();}).catch(onError);
  }
 };
 const warmReviewBase=(original,id,messages,stamp=messageListSignature(messages))=>warmProjection?.id===id&&
  (!projectionHeads.has(original)||projectionHeads.get(original).token===warmProjection.token)&&warmProjection.revision===(original?.local_revision??0)&&warmProjection.stamp===stamp?warmProjection.bundle:null;
 // Generation and read-only database clients share the same persistent final
 // projection. A cold archive opening must not reconcile the whole chat again.
 // Proof is attached only to unmodified inputs from our private read path.
 // Neither a mutable caller's copy nor an earlier stat() establishes identity.
 const projectionHeads=new WeakMap();
 async function readForProjection(id,extra){
  let head;
  const bundle=await storage.get(id,{...extra,onProjectionHead:value=>{head=value;}});
  if(bundle&&head)projectionHeads.set(bundle,head);
  return bundle;
 }
 // Native evidence already pins the complete text. Store just its selected
 // positions with the materials, never a second transcript or a new state key.
 function materialFrame(proof){
  const {key,messages,positions}=materialHistory;
  if(key!==proof.contextKey||!positions||!positions.every((at,i)=>proof.nativeMessages[at]&&String(proof.nativeMessages[at].mes??'')===messages[i]))
   return {history:[],stamp:''};
  return {history:messages,stamp:positions.join(',')};
 }
 function scopedMaterials(value,scope,playerBinding,frame){
  if(value.materialWindow===frame.stamp)return value;
  historyDiagnostics.materialReprojects=(historyDiagnostics.materialReprojects??0)+1;
  const {materials_error,dossierLinks,...rest}=value;
  return {...rest,...projectMaterials(value.bundle,scope,playerBinding,frame.history),materialWindow:frame.stamp};
 }
 const computeProjection=async(id,bundle,messages,scope,proof,playerBinding,frame=materialFrame(proof))=>{
  const authoritative=await authoritativeWorkspace(storage,id,bundle);
  const {history}=frame;
  const input={bundle:authoritative,messages,scope,proof,playerBinding,manualReview,history,...tagConfiguration()};
  const projected=await tasks.run('project',input,()=>{
   const result=reconcile(authoritative,messages,scope,{...proof,playerBinding});
   return {...result,...projectMaterials(result.bundle,scope,playerBinding,history)};
  });
  return {...projected,materialWindow:frame.stamp};
 };
 const projectFinal=async(id,bundle,messages,scope,proof,playerBinding,forPresentation=false)=>{
  const frame=materialFrame(proof);
  const value=await finalProjection.project(id,{bundle,messages,scope,proof,playerBinding,manualReview},
   ()=>computeProjection(id,bundle,messages,scope,proof,playerBinding,frame),projectionHeads.get(bundle));
  return forPresentation?scopedMaterials(value,scope,playerBinding,frame):value;
 };
 async function restoreFinal(id,c,messages,headRead=null,currentOnly=false,forPresentation=false){
  headRead??=storage.stat?.(id);
  const proof=phoneProof(c),playerBinding=config.playerBinding(),frame=forPresentation?materialFrame(proof):null;
  const value=await finalProjection.restore(id,{messages,proof,playerBinding,manualReview},headRead,currentOnly);
  if(!value?.bundle?.state?.schema||!value.bundle.state.tables)return null;
  projectionHeads.set(value.bundle,await headRead);
  const result=frame?scopedMaterials(value,value.bundle.journal?.scope??value.bundle.state.runtime?.scope,playerBinding,frame):value;
  return {...result,preview:false,unchanged:true,workspaceRestored:true};
 }
 function adoptCommittedProjection(id,c,messages,bundle,scope,playerBinding,result){
  const proof=phoneProof(c),frame=materialFrame(proof);
  return finalProjection.adopt(id,{bundle,messages,scope,proof,playerBinding,manualReview},
   {...result,bundle,...projectMaterials(bundle,scope,playerBinding,frame.history),materialWindow:frame.stamp});
 }
 const branches={prepared:0,removed:0,blocked:0,rewinds:0,unchanged:0,inheritedPrograms:0};
 async function verifyFork(bundle,messages,meta){
  const owner=account();
  if(!owner||bundle.state.runtime?.scope?.owner_ref!==owner)fail('SAVE_UNAVAILABLE','分支所属契约者已变化');
  if(!meta.binding_pending.route_stamp)return;
  if(nativeParent(ctx(),meta.owner_chat_key)!==meta.origin_chat_keys?.[0])
   fail('FORK_HISTORY_CHANGED','原生父分支已变化，请核对分支');
  const global=await projectionStorage.get(GLOBAL_PREFERENCE_CONTEXT);
  const cut=routeAtPrefix(global,owner,meta.chat_uid,messages);
  if(account()!==owner||digest(cut)!==meta.binding_pending.route_stamp)
   fail('FORK_TARGET_CHANGED','中断后目标分支配置已变化，请核对分支');
 }
 async function prepareFork(bundle,messages,meta,sourceState){
   const {removed,shared}=forkHistory(bundle,messages);
   // Reuse the phone's own provenance check and reversible history merge.
   // A snapshot can remain readable without restoring its former balance.
   if(removed&&sourceState.tables.X_PHONE_BINDINGS?.['tisya-phone-current']){
    const c=ctx(),contextKey=chatKey(c),allowedOriginContextKeys=phoneOrigins(c,contextKey,meta);
    if(allowedOriginContextKeys.length){
     const prefix=messages.slice(0,shared);
     const proof={contextKey,allowedOriginContextKeys,nativeMessages:phoneProof(c).nativeMessages.slice(0,shared)};
     const restored=reconcilePhoneBundle(bundle,prefix,undefined,proof,sourceState);
     Object.assign(bundle,restored.bundle);
    }
   }
   // The surviving receipts belong to a shared prefix. Their turn keys
   // must still resolve after the child gets an independent storage ID.
   const source=meta.binding_pending.source_chat_uid,owner=account();
   const committed=()=>{branches.removed+=removed;branches.prepared++;};
   // Plain copies may carry a snapshot, never the authority to run its
   // commands. The immediate native parent must match the actor or group.
   const parent=nativeParent(ctx(),meta.owner_chat_key);
   if(!parent||meta.origin_chat_keys?.[0]!==parent){
    delete bundle.recordLineage;
    return {committed};
   }
   bundle.recordLineage??=source;
   const key=GLOBAL_PREFERENCE_CONTEXT;
   let head;
   const global=await projectionStorage.get(key,{onProjectionHead:h=>{head=h;}});
   if(!owner||owner!==account()||bundle.state.runtime.scope.owner_ref!==owner)
    fail('SAVE_UNAVAILABLE','分支所属契约者已变化');
   const cut=routeAtPrefix(global,owner,source,messages.slice(0,shared));
   const proof=head?.token?{owner:key,token:head.token}:global?{owner:key,legacy:digest(global)}:{owner:key,missing:true};
   if(cut&&!proof.token)fail('SAVE_CONFLICT','无法核实分支配置的保存版本');
   const linked={proof,value:cut?stageRouteFork(global,owner,meta.chat_uid,cut):null};
   return {linked,version:digest(cut),committed(){
    committed();
    if(cut){branches.inheritedPrograms++;cancelNextTurn();peers?.signal();}
   }};
 }
 const controller=new Controller({getContext:ctx,storage,enqueueReply:run=>workspace.enqueue(run),persistSettings:projectionStorage.listSaves?persistSettings:null,prepareFork,verifyFork,onForkFailure:()=>{branches.blocked++;},readForProjection,headOf:bundle=>projectionHeads.get(bundle),onUpdate:notify,chatExists,restore:async({id,messages})=>restoreFinal(id,ctx(),messages,null,false,true),request:async(_path,{bundle,messages,scope},fresh)=>{
  const id=ctx().chatMetadata?.[NS]?.chat_uid,proof=phoneProof(ctx());
  // A just-created workspace has no prior projection to restore or hash.
  // The normal worker and commit still own all settlement and publication.
  if(fresh){sharedBundleReads++;return computeProjection(id,bundle,messages,scope,proof,config.playerBinding());}
  const result=await projectFinal(id,bundle,messages,scope,proof,config.playerBinding(),true);
  const head=projectionHeads.get(bundle);
  if(head&&result?.bundle)projectionHeads.set(result.bundle,head);
  return result;
 }});
 controller.inject=async()=>{ctx().setExtensionPrompt?.(PROMPT_KEY,'',0,0,false,0);};
 const active=()=>isMatrixPreset(getSource());
 // Compare with the native source, never the temporary order used during
 // template expansion. The host can edit prompts and the persona in place.
 function sameSource(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a)&&a.length!==b.length)return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameSource(a[key],b[key]));
 }
 function verifyPreset(input){
  if(input.template!==usesPromptTemplate(ctx())||input.owner!==persona()||!sameSource(input.source,getSource())){
   freshness.sourceRejected++;
   fail('PREPARATION_STALE','原生预设、角色或身份在准备期间变化，请重新发送');
  }
 }
 // The extension compiler and story scanner can select different rows in
 // the same book. Share one source per phase, never across the final check.
 function bookReader(turn,verify=false){
  const checks=new Map();
  return name=>{
   const read=async()=>{
    freshness.bookReads++;
    const c=ctx();
    if(typeof c.loadWorldInfo!=='function')fail('REFERENCE_BOOK_MISSING','宿主缺少资料书读取接口');
    const data=await c.loadWorldInfo(name);
    return {entries:clone(data?.entries)};
   };
   if(!verify)return turn.once('source:'+name,read);
   if(!checks.has(name))checks.set(name,turn.join('verify:'+name,read));
   return checks.get(name);
  };
 }
 const referenceSources=(settings,read)=>readStoryReferenceBooks(read?()=>({loadWorldInfo:read}):getContext,settings);
 async function entriesLoaded(data){
  const settings={...config.read(),builtinBooks:ctx().extensionSettings.tisya_builtin_books?.books},key=chatKey(ctx()),binding=settings.story.userBinding,libraryBooks=new Set([settings.coreBook??'基点书',binding?.book,ctx().chatMetadata?.[NS]?.archive_book?.name].filter(Boolean)),native=prepared?.native;
  excludeTemplateBookEntries(data,settings);
  for(const name of ['globalLore','characterLore','chatLore','personaLore'])if(Array.isArray(data[name]))data[name].splice(0,data[name].length,...data[name].filter(e=>e.extensions?.tisyaChatArchive!=='tisya.chat-archive/1'&&!libraryBooks.has(e.world)&&!(native?.book&&e.world===native.book&&e.uid!=null&&native.materialEntries?.some(source=>source.uid!=null&&String(source.uid)===String(e.uid)&&source.content===String(e.content)))));
  const turn=prepared?.inputs;
  const sources=turn?await turn.context.once('reference-books',()=>referenceSources(settings,turn.readBook)):await referenceSources(settings);
  if(key!==chatKey(ctx())||settings.revision!==config.read().revision)fail('REFERENCE_BOOK_SCOPE','读取资料书期间聊天或配置已变化');
  applyStoryReferenceBooks(data,sources,settings);
  referenceSnapshot={key,revision:settings.revision,source:JSON.stringify(sources)};
  narrativeLoreSnapshot={key,revision:settings.revision,sources:narrativeSourceFragments({},data)};
  nativeSources?.entriesLoaded(data);
 }
 async function assertReferences(settings,key,readBook){
  if(!(settings.story.referenceBooks??[]).length)return;
  if(!referenceSnapshot||referenceSnapshot.key!==key||referenceSnapshot.revision!==settings.revision)fail('REFERENCE_BOOK_NOT_SCANNED','所选资料书尚未完成当前回合扫描，请重新生成');
  const captured=referenceSnapshot,sources=await referenceSources(settings,readBook);
  if(referenceSnapshot!==captured||captured.source!==JSON.stringify(sources)||key!==chatKey(ctx())||settings.revision!==config.read().revision)fail('REFERENCE_BOOK_STALE','资料书在扫描后已变化，请重新生成');
 }
 function promptEnabled(source,id){
  const order=source.order??source.prompt_order?.find(value=>value.character_id===100001)?.order??[];
  return order.some(entry=>entry.identifier===id&&entry.enabled)&&source.prompts.some(p=>p.identifier===id&&p.enabled!==false);
 }
 function restoreHistoryDisplayComponents(messages,compiled,rules){
  const sourceMap=createPromptSourceMap(messages,compiled,{expand}),history=sourceMap.history;
  if(!history)return {messages,restored:0};
  const out=clone(messages);let restored=0;
  for(const part of sourceMap.parts){
   if(part.base<history.start||part.base+part.text.length>history.end)continue;
   const text=restoreDisplayFormatEntities(part.text,rules);if(text===part.text)continue;
   const message=out[part.messageIndex];
   if(typeof message.content==='string')message.content=text;
   else message.content[part.partIndex]={...message.content[part.partIndex],text};
   restored++;
  }
  return {messages:out,restored};
 }
 function assertFinalRequestHygiene(messages){
  const serialized=JSON.stringify(messages);
  if(/⟦TISYA_(?:TEMPLATE|SOURCE)_(?:START|END)_[0-9a-f-]+⟧|<!--TISYA_NATIVE_SOURCE_(?:START|END):/i.test(serialized))
   fail('FINAL_REQUEST_MARKERS','最终发送消息仍包含缇斯亚内部追踪标记');
 }
 function appendNativeMaterial(source,id,text,kind,slots){
  if(!text)return;
  const target=promptEnabled(source,id)?id:'tisya_material_rule_material';
  const frame=value=>nativeSources?.frameMaterial?.(value,kind)??value;
  const body=slots[target]||'',prefix=body.startsWith('<ReadingContract>')?body.indexOf('</SystemGuide>'):-1;
  const guide=prefix<0?'':body.slice(0,prefix+'</SystemGuide>'.length);
  const existing=guide?body.slice(guide.length).trimStart():body;
  const value=existing?appendXmlSection(existing,null,frame(text),{escaped:true})
   :target===id?frame(narrativeSection(target,text)):narrativeSection(target,frame(text));
  slots[target]=[guide,value].filter(Boolean).join('\n\n');
 }
 function register(){const c=getContext();if(!c.macros?.register&&!c.registerMacro)fail('HOST_MACROS','宿主缺少动态资料宏接口');for(const name of materialNames){const handler=()=>{
  const turn=prepared?.slots?prepared:null;
  if(turn?!turn.inputs.context.current()||!turn.matrix:!active())return '';
  const live=turn?.slots??slots;
  return name==='tisya_contractor_wish'?(turn?.wish??preferenceWishSlot(config.read(),live)):live[name]??'';
 };if(c.macros?.register)c.macros.register(name,{handler,description:'缇斯亚新版动态资料'});else c.registerMacro(name,handler,'缇斯亚新版动态资料');}}
 function historyLimit(){const count=effectivePreferences(config.read()).parameters.history_messages??getHistoryLimit();if(!Number.isSafeInteger(count)||count<0)fail('HISTORY_COUNT','历史聊天条数须为非负整数');return count;}
 function historyInput(chat,type='normal'){if(['quiet','impersonate'].includes(type))return null;if(chat===ctx().chat)fail('HISTORY_COPY','宿主应传入历史发送副本');if(manualReview&&prepared?.reviewHistory){const captured=prepared;return refreshReviewHistory(captured,{overlapSave:true}).then(()=>{if(captured!==prepared)fail('HISTORY_STALE','本轮准备已变化');const report=applyReviewHistory(chat,captured.reviewHistory);captured.historySentText=captured.reviewHistory.text;captured.historyWindow=report;return report;});}const count=prepared?.historyLimit??historyLimit(),report=limitNativeHistory(chat,count,type,projectToolTurns);if(prepared?.visibleHistory&&JSON.stringify(report.texts)!==JSON.stringify(prepared.visibleHistory))fail('HISTORY_STALE','实际发送历史与资料去重证据不一致，请重新生成');if(prepared)prepared.historyWindow=report;latest={...latest,historyWindow:report};return report;}

 function startHistoryIdentityWrite(c){
  const metadata=c.chatMetadata,job={key:chatKey(c),done:null};
  historyDiagnostics.identitySaves++;
  historyIdentityWrites.set(metadata,job);
  job.done=(async()=>{
   try{
    if(await c.saveChat()!==false){
     if(historyIdentityWrites.get(metadata)===job)historyIdentityWrites.delete(metadata);
     return true;
    }
   }catch(error){job.error=error;}
   historyDiagnostics.identitySaveFailures++;
   return false;
  })();
  return job;
 }
 async function requireHistoryIdentityWrite(job){
  if(job&&!await job.done)throw Object.assign(Error('本轮历史身份尚未保存，请重试发送',{cause:job.error}),{code:'HISTORY_IDENTITY_SAVE'});
 }
 async function recoverHistoryIdentityWrite(c){
  const job=historyIdentityWrites.get(c.chatMetadata);
  if(!job||job.key!==chatKey(c))return;
  const saved=job.done&&await job.done;
  const live=ctx();
  if(job.key!==chatKey(live)||live.chatMetadata!==c.chatMetadata||live.chat!==c.chat)fail('HISTORY_STALE','保存本轮消息身份期间会话变化');
  if(saved)return;
  const current=historyIdentityWrites.get(c.chatMetadata);
  await requireHistoryIdentityWrite(current===job?startHistoryIdentityWrite(c):current);
 }
 // Do not rely on animation frames: a background tab can pause them.
 async function yieldToHost(){
  historyDiagnostics.uiYields++;
  if(typeof globalThis.scheduler?.yield==='function')await globalThis.scheduler.yield();
  else if(typeof globalThis.MessageChannel==='function'){
   // Yield a task without adding another nested-timer delay in WebViews.
   await new Promise(resolve=>{
    const {port1,port2}=new MessageChannel();
    port1.onmessage=()=>{port1.close();port2.close();resolve();};
    port2.postMessage(null);
   });
  }else await new Promise(resolve=>setTimeout(resolve,0));
 }
 function stageUserCheckpoint(turn,c){
  const last=c.chat.at(-1);
  const saved={key:turn.key,last,metadata:c.chatMetadata,chat:c.chat,uid:last.extra[NS].uid,done:null};
  turn.userCheckpoint=saved;
  historyIdentityWrites.set(saved.metadata,saved);
 }
 function userMessageSent(id){
  const turn=prepared;
  if(turn?.type!=='normal'||turn.accepted||!controller.generating.has(turn.key))return;
  const c=ctx();
  if(turn.key!==chatKey(c))return;
  // The host has already appended this row. Stamp it before asynchronous
  // variable handlers save it, then verify the local file at dispatch.
  const warm=turn.warmed,last=c.chat.at(-1);
  if(readNativeCheckpoint&&warm&&!turn.userCheckpoint&&warm.metadata===c.chatMetadata&&
     warm.id===c.chatMetadata?.[NS]?.chat_uid&&id===c.chat.length-1&&id===turn.reviewHistory?.messages.length&&
     last?.is_user===true&&!last.is_system&&!last.extra?.[NS]?.uid&&!last.swipe_info?.length&&
     turnEvidence({...c,chat:c.chat.slice(0,-1)})===warm.evidence&&ensureMessages({chat:[last]})){
   stageUserCheckpoint(turn,c);
  }
  return yieldToHost();
 }
 // A helper can emit the rendered event for a row the host has not
 // inserted yet. Only let the real row claim the mounted paint opportunity.
 // These boundaries never read variable contents or change event ordering.
 function replyBreak(stage,id,swipeId){
  const turn=prepared,target=turn?.replyTarget;
  if(!target||!turn.accepted||!controller.generating.has(turn.key)||id!==target.index||
     (stage!=='variables'&&stage!=='mounted')||target[stage])return;
  const c=ctx(),last=c.chat.at(-1),stream=c.streamingProcessor;
  if(chatKey(c)!==turn.key||target.chat!==c.chat||target.metadata!==c.chatMetadata||
     c.chat.length!==id+1||c.chat[id-1]!==target.user||!target.user.is_user||
     !last?.mes||last.is_user||last.is_system||last.mes==='...'||last.extra?.[NS]?.pending_sha256||
     Number(last.swipe_id??0)!==0||last.swipes?.length>1||swipeId!=null&&Number(swipeId)!==0||
     stream&&!stream.isFinished&&!stream.isStopped||target.reply&&target.reply!==last||
     stage==='variables'&&target.mounted)return;
  target[stage]=true;target.reply=last;
  historyDiagnostics.replyBreaks++;
  return yieldReplyFrame(globalThis,yieldToHost);
 }
 // Native hosts may render a placeholder and the completed assistant
 // message in one task. Permit painting both, never throttle the token loop.
 function messageRendered(assistant,id){
  const turn=prepared;
  if(!turn||turn.passthrough||!controller.generating.has(turn.key)||chatKey(ctx())!==turn.key)return;
  if(!assistant){
   if(turn.type!=='normal'||turn.accepted||turn.userPaint)return;
   turn.userPaint=true;
  }else{
   const stream=ctx().streamingProcessor;
   if(!turn.accepted||stream&&!stream.isFinished&&!stream.isStopped||turn.replyPaints>=2)return;
   turn.replyPaints=(turn.replyPaints??0)+1;
   if(readNativeCheckpoint&&turn.mediaPrefix&&!turn.checkpoint&&turn.type==='normal'){
    const c=ctx(),last=c.chat.at(-1);
    // Only a new single candidate. Existing rows, edits and abort markers
    // retain their explicit save path. The native host writes after render.
    if(id===c.chat.length-1&&last&&!last.is_user&&!last.is_system&&last.mes&&
       !last.extra?.[NS]?.uid&&!last.extra?.[NS]?.pending_sha256&&!last.swipe_info?.some(row=>row?.extra?.[NS]?.uid)&&
       Number(last.swipe_id??0)===0&&(last.swipes?.length??0)<=1&&
       turnEvidence({...c,chat:c.chat.slice(0,-1)})===turn.mediaPrefix){
     if(ensureMessages({chat:[last]}))turn.checkpoint={last,chat:c.chat,metadata:c.chatMetadata,uid:last.extra[NS].uid};
    }
   }
  }
  return yieldToHost();
 }
 // A render notification alone is not an acknowledgement. Verify the
 // actual local checkpoint before dropping the extension's identity write.
 async function confirmCheckpoint(turn,saved,user){
  const c=ctx(),owner=c.chatMetadata?.[NS]?.chat_uid;
  const current=()=>{const live=ctx();return prepared===turn&&chatKey(live)===turn.key&&live.chat===saved.chat&&
   live.chatMetadata===saved.metadata&&live.chatMetadata?.[NS]?.chat_uid===owner&&turn.warmed?.id===owner&&
   live.chat.at(-1)===saved.last&&saved.last.extra?.[NS]?.uid===saved.uid;};
  if(!current())fail('CHAT_CHANGED','核对之前会话已变化');
  let payload;
  try{payload=await readNativeCheckpoint(c);}catch{/* The ordinary save remains available. */}
  if(!current())fail('CHAT_CHANGED','核对本轮保存时会话已变化');
  const last=c.chat.at(-1),row=payload?.at?.(-1),info=payload?.[0]?.chat_metadata;
  if(owner&&c.chatMetadata.integrity&&Array.isArray(payload)&&payload.length===c.chat.length+1&&
     info?.[NS]?.chat_uid===owner&&info.integrity===c.chatMetadata.integrity&&
     row?.extra?.[NS]?.uid===saved.uid&&!!row.is_user===user&&!!last.is_user===user&&!row.is_system&&!last.is_system&&row.mes===last.mes&&
     row.swipe_id===last.swipe_id&&JSON.stringify(row.swipes)===JSON.stringify(last.swipes)&&
     (row.swipe_info?.length??0)===(last.swipe_info?.length??0)&&
     (row.swipe_info??[]).every(item=>!item||item.extra?.[NS]?.uid===saved.uid)){
   displayReads.checkpointHits++;
   if(historyIdentityWrites.get(saved.metadata)===saved)historyIdentityWrites.delete(saved.metadata);
   return;
  }
  displayReads.checkpointFallbacks++;
  ensureMessages(c);
  await requireHistoryIdentityWrite(startHistoryIdentityWrite(c));
  if(!current())fail('CHAT_CHANGED','保存本轮身份时会话已变化');
 }
 async function verifyUserCheckpoint(turn){
  const saved=turn.userCheckpoint;
  saved.done??=confirmCheckpoint(turn,saved,true).then(()=>true,error=>{saved.error=error;return false;});
  await requireHistoryIdentityWrite(saved);
 }
 async function prepareHistory(bundle,messages,key,count,options){
  let globalState;
  if(options.recall!==false&&bundle.state.runtime.archive_queue?.some(batch=>batch.status==='formal')){
   if(options.globalState)freshness.historyShared++;
   globalState=options.globalState??(await globalPreferences.read()).state;
  }
  options.assertCurrent?.();
  const result=await prepareReviewHistoryAsync(bundle,messages,key,count,{...options,globalState});
  historyDiagnostics.asyncHistory++;
  return result;
 }
 // The host captures flat message records, not mutable host objects. Require
 // every field (including visibility and pending-candidate evidence) to match.
 function sameHistory(rows,snapshot){
  historyDiagnostics.exactHistoryChecks++;
  return rows.length===snapshot.length&&rows.every((row,i)=>{
   const previous=snapshot[i],keys=Object.keys(row);
   return keys.length===Object.keys(previous).length&&keys.every(key=>Object.hasOwn(previous,key)&&
    (row[key]===previous[key]||typeof row[key]==='object'&&stable(row[key])===stable(previous[key])));
  });
 }
 async function refreshReviewHistory(captured,{overlapSave=false}={}){
  if(captured!==prepared||captured.key!==chatKey(ctx()))fail('HISTORY_STALE','历史所属会话已变化');
  const c=ctx(),old=captured.reviewHistory.messages;
  const appended=captured.type==='normal'&&c.chat.length===old.length+1&&c.chat.at(-1).is_user===true;
  // Native assembly may project this in-memory identity while the save runs.
  // The final payload guard must join the exact write before allowing dispatch.
  if(captured.userCheckpoint&&(captured.userCheckpoint.last!==c.chat.at(-1)||
     captured.userCheckpoint.uid!==c.chat.at(-1)?.extra?.[NS]?.uid))fail('HISTORY_STALE','发送期间本轮输入身份已变化');
  const freshUser=appended&&!c.chat.at(-1).extra?.[NS]?.uid;
  if(appended&&ensureMessages(c)){
   // A native variable update can already be saving this same user floor.
   // Verify it at the final send barrier. If the host never dispatches,
   // retain a failed/unfinished identity ticket for recovery on the next send.
   if(freshUser&&overlapSave&&readNativeCheckpoint&&captured.warmed&&
      turnEvidence({...c,chat:c.chat.slice(0,-1)})===captured.warmed.evidence){
    stageUserCheckpoint(captured,c);
   }else captured.historyIdentityWrite=startHistoryIdentityWrite(c);
  }
  // Let input, paint and the native save progress before checking the long
  // history. Re-read every owner and source guard after the task boundary.
  if(appended&&overlapSave&&typeof document!=='undefined'){
   const floor=c.chat.at(-1),command=floor.mes;
   await yieldToHost();
   if(c.chat.at(-1)!==floor||floor.mes!==command)fail('HISTORY_STALE','准备期间本轮输入已变化，请重新生成');
  }
  if(!overlapSave&&captured.historyIdentityWrite)await requireHistoryIdentityWrite(captured.historyIdentityWrite);
  const live=ctx();
  if(captured!==prepared||captured.key!==chatKey(live)||live.chatMetadata!==c.chatMetadata||live.chat!==c.chat)fail('HISTORY_STALE','保存本轮消息身份期间会话变化');
  const sources=captureMessages(live,{omitLastAssistant:['swipe','regenerate'].includes(captured.type)}).map((m,i)=>({...m,hidden:!!live.chat[i]?.extra?.[Symbol.for('ignore')]}));
  if(!historyHeadCurrent(captured.reviewHistory,live.chat))fail('HISTORY_STALE','上轮正文或候选在准备后变化，请重新生成');
  // Compare the previous floors directly with the original private snapshot.
  // The appended command has no counterpart in that signature.
  if(!sameHistory(appended?sources.slice(0,-1):sources,old)||
     appended&&sources.at(-1).role!=='user')fail('HISTORY_STALE','历史在准备后发生变化');
  if(!appended)return;
  historyDiagnostics.archiveReuses++;
  const assertCurrent=()=>{
   const now=ctx();
   if(captured!==prepared||captured.key!==chatKey(now)||now.chatMetadata!==c.chatMetadata||now.chat!==live.chat||
      captured.revision!==config.read().revision||captured.historyLimit!==historyLimit())fail('HISTORY_STALE','准备期间会话或设置已变化');
  };
  const history=await prepareHistory(captured.reviewBundle,sources,captured.key,captured.historyLimit,{recall:captured.recall,archives:captured.reviewArchives,chat:live.chat,assertCurrent,globalState:captured.inputs.recallState});
  assertCurrent();
  const current=captureMessages(live).map((m,i)=>({...m,hidden:!!live.chat[i]?.extra?.[Symbol.for('ignore')]}));
  if(!sameHistory(current,history.messages)||!historyHeadCurrent(history,live.chat))fail('HISTORY_STALE','准备期间正文或候选发生变化');
  captured.reviewHistory=history;
 }
 async function ensureBound(options={}){
  // A first native send can own the generation lock before the post-paint
  // opener runs. Only that opener may create a loaded, ownerless empty chat.
  const c=ctx(),onlyNew=!!options.assertCurrent&&replyInProgress()&&canOpenBlank()&&
   !!c.chatMetadata?.integrity&&c.chatMetadata[NS]===undefined&&Array.isArray(c.chat)&&!c.chat.length;
  let verifyOnly=false;
  if(!onlyNew)try{assertIdle();}catch(error){
   if(error.code!=='GENERATION_FINALIZING'||!replyInProgress()||!options.assertCurrent)throw error;
   verifyOnly=true;
  }
  const assertCurrent=onlyNew?()=>{
   options.assertCurrent();
   if(c.chat.length||!replyInProgress()||!canOpenBlank())fail('CHAT_CHANGED','空白聊天初始接入已失效');
  }:options.assertCurrent;
  const result=await controller.ensureBound(async scope=>initializeState(await catalog(),scope),{...options,assertCurrent,verifyOnly,onlyNew,initialArchiveLink:archive?.initialLink});
  if(result.key){
   options.assertCurrent?.();
   if(result.status==='created'&&!c.chat.length)freshness.initialized++;
   if(chatKey(ctx())!==result.key||ctx().chatMetadata?.[NS]?.chat_uid!==result.id)fail('CHAT_CHANGED','自动接入后聊天已切换');
  }
  return result;
 }
 async function initialize(){assertIdle();const current=await controller.current();if(current)fail('ENGINE_EXISTS','本会话已有引擎状态，请导出备份或继续使用');const c=ctx();await controller.attach({state:initializeState(await catalog(),{session_ref:String(c.chatId),branch_ref:'main'})});await sync();}
 function presentationPreferences(state){
  if(!state)return state;
  // Decide visibility while the Matrix metadata and access rules still
  // exist. Neither the policies nor the rest of the save enter the slots.
  const {T_PREF_SCOPE_TARGETS,T_PREF_CONTENT_SCALES,T_PREF_SELECTION_OPTIONS}=state.tables;
  return {runtime:{scope:state.runtime?.scope},tables:{T_PREF_SCOPES:readablePreferences(state,{presentation:true}),
   T_PREF_SCOPE_TARGETS,T_PREF_CONTENT_SCALES,T_PREF_SELECTION_OPTIONS}};
 }
 // Pin only the global inputs needed to rebuild after a local command.
 // No copy of the full definitions database is kept in the warm projection.
 async function presentationDefinitions(delivery,settings){
  let globalHead;
  const global=await globalPreferences.read({onProjectionHead:head=>{globalHead=head;}});
  const prefs=presentationPreferences(global.state),{T_PREF_SCOPES,T_PREF_SCOPE_TARGETS}=prefs.tables;
  const profile=account(),story=macroStory();
  const routes=delivery?readDefinitions(global,profile,story,{delivery:true}):null;
  if(routes){
   routes.compiled=compileRecordRoutes(routes.config,routes.formats);
   freshness.macroPlans++;
  }
  const bookDefinitions=delivery&&settings.story.referenceBooks?.length?readDefinitions(global,profile,story):null;
  return {profile,story,routes,bookDefinitions,automation:routes?.config.triggers?.length?programFor(global,profile,story):null,
   globalHead,globalRevision:global.revision,recallState:{tables:{T_PREF_SCOPES,T_PREF_SCOPE_TARGETS}},
   rows:preferenceTextRows(prefs),values:preferenceFormValues(prefs),
   packages:workshop?workshopPackageRows(prefs).filter(row=>row.kind==='content'):[]};
 }
 async function preparePresentation(r,settings=config.read(),c=ctx(),owner=persona(),turn=null,warming=false){
  if(r?.materials_error)fail('MATERIALS_ERROR','表单已保存，材料读取失败',{error:r.materials_error});
  const definitions=turn?.definitions??await presentationDefinitions(!!turn||warming,settings),state=r?.bundle?.state;
  const prefs=presentationPreferences(state);
  const preferenceRows={...definitions.rows,...preferenceTextRows(prefs)};
  const directives=Object.values(preferenceRows).filter(v=>v.group==='USER'&&v.enabled&&!v.legacy&&v.text?.trim());
  reviewStats.activeDirectives=directives.length;
  reviewStats.scopedDirectives=directives.filter(v=>v.subject_ref?.trim()).length;
  reviewStats.strengthDirectives=directives.filter(v=>v.strength!=null).length;
  const next={...(r?.materials??{}),tisya_preference_texts:JSON.stringify(preferenceRows),tisya_preference_form_values:JSON.stringify({...definitions.values,...preferenceFormValues(prefs)}),tisya_tag_state:JSON.stringify(tagProjectionInput(state))};
  if(workshop){
   const projected=await workshop.project([...definitions.packages,...workshopPackageRows(prefs,'story')].filter(row=>row.kind==='content'));
   next.tisya_workshop_tag_packs=JSON.stringify([...(projected.draft.tagPacks??[]),...(projected.tagPack?[projected.tagPack]:[])].map(pack=>({...pack,enabled:true})));
  }
  if(settings.story.outputConfigId){
   const row=state?.tables?.T_PREF_OUTPUT_CONFIG?.[settings.story.outputConfigId];
   if(!row)fail('OUTPUT_CONFIGURATION_MISSING','当前输出配置记录已不存在');
   next.tisya_output_configuration=JSON.stringify(row.values);
  }
  const identities=await identitySlots(c,settings,owner,{state,revision:r?.bundle?.local_revision??0,contextKey:chatKey(c)});
  next.tisya_contractor_wish=identities.tisya_contractor_wish?identities.tisya_contractor_wish.replace('[/CONTRACTOR.WISH]',()=>[next.tisya_contractor_wish,'[/CONTRACTOR.WISH]'].filter(Boolean).join('\n')):next.tisya_contractor_wish?'[CONTRACTOR.WISH]\n'+next.tisya_contractor_wish+'\n[/CONTRACTOR.WISH]':'';
  next.tisya_user_identity=identities.tisya_user_identity;
  next.tisya_user_name=identities.tisya_user_name;
  for(const [name,text]of Object.entries(resourcePromptSlots(settings.resources??[])))next[name]=[next[name],text].filter(Boolean).join('\n');
  return {next,preferenceRows:{...settings.playDefaults?.textOverrides,...preferenceRows},definitions};
 }
 // Keep names and free-form preferences in world context. Only the fixed format travels to delivery.
 const theaterBySlots=new WeakMap();
 async function present(r,base=null,turn=null){
  const visit=controller.captureVisit();
  const inputs=base??await preparePresentation(r,turn?.settings,ctx(),turn?.owner,turn);
  if(!visit())return r;
  if(base?.definitions.routes?.compiled)freshness.macroPlanHits++;
  if(turn){
   // Draw opportunities only after a possible command commit and re-projection.
   const {definitions}=inputs;
   Object.assign(turn,{presentation:inputs,definitions,routes:definitions.routes,automation:definitions.automation,
    profile:definitions.profile,story:projectionHeads.get(r.bundle),revision:r.bundle.local_revision??0,
    global:definitions.globalHead,globalRevision:definitions.globalRevision,recallState:definitions.recallState});
  }else await renderPresentation(r,inputs,visit);
  return r;
 }
 async function renderPresentation(r,inputs,visit,turn=null){
  const {preferenceRows}=inputs,next={...inputs.next},source=turn?.source??getSource();
  if(config.playerBinding()?.database&&next.tisya_material_player_archive&&promptEnabled(source,'tisya_material_player_archive'))next.tisya_user_identity='[USER.IDENTITY]\n故事主角：'+next.tisya_user_name+'\n详档见 PlayerArchive。\n[/USER.IDENTITY]';
  combineDossiers(next,id=>promptEnabled(source,id),r?.dossierLinks);
  const conditions=typeof conditionService==='function'?conditionService():conditionService;
  if(conditions){
   const tagPacks=next.tisya_workshop_tag_packs?JSON.parse(next.tisya_workshop_tag_packs):[];
   next.tisya_tag_condition_results=JSON.stringify(await evaluateTagConditions({state:r?.bundle?.state,globalRows:preferenceRows,packs:tagPacks,service:conditions,onError,dryRun:!turn}));
   if(!visit())return r;
  }
  if(r?.bundle?.state?.tables?.[WORLDLINE_TABLE]?.[WORLDLINE_RECORD]){
   const worldline=readWorldlineConfig(r.bundle),refs=worldlineRoleConditions(worldline);
   let states={results:{}};
   if(refs.size&&conditions){
    const snapshot={state:r.bundle.state,journal:{scope:r.bundle.journal?.scope},contextKey:chatKey(ctx()),revision:r.bundle.local_revision??0};
    states=conditions.projectConditionReferences({conditionRefs:[...refs]},snapshot);
   }
   const settings=config.read(),scope={...(r.bundle.journal?.scope??r.bundle.state.runtime?.scope),playerBinding:settings.story.userBinding};
   const route=hasCompanion(r.bundle)?.views?.theater;
   const omitTheater=route==='aux'||route==='off';
   const roster=worldline.theater.enabled&&!omitTheater?narrativeRoster(r.bundle.state,scope):null;
   next.tisya_worldline_configuration=worldlinePromptMaterial(r.bundle,{macroScope:config.extensionScope(),storyBinding:config.activeBinding()??null,conditionStates:states.results,roster,omitTheater,extraTag:settings.tags.extra,deliverTheater:content=>theaterBySlots.set(next,{role:'system',content}),storyUserName:settings.story.userBinding?.database?next.tisya_user_name:''});
  }else next.tisya_worldline_configuration='';
  if(!turn)slots=next;
  return next;
 }
 const turnEvidence=c=>JSON.stringify([phoneProof(c),(c.chat??[]).map(message=>!!message.extra?.[Symbol.for('ignore')])]);
 async function turnHeads(id){
  const [head,global]=await Promise.all([storage.stat(id),projectionStorage.stat(GLOBAL_PREFERENCE_CONTEXT)]);
  return {head,token:head?.token,revision:head?.revision,global:global?.token??null};
 }
 const sameTurnHeads=(a,b)=>!!a.token&&a.token===b.token&&a.revision===b.revision&&a.global===b.global;
 function cancelNextTurn(){workspace.cancelPreparation();}
 // The review and the optional phone jobs can each advance the same head.
 // Hold only speculative work. Commits, switching and sending never wait for it.
 let deferredDesk=null;
 function deferDeskPreparation(){
  const ticket=deferredDesk={};
  historyDiagnostics.deskBatches++;
  cancelNextTurn();
  return ()=>{
   if(deferredDesk!==ticket)return;
   deferredDesk=null;
   scheduleNextTurn(true);
  };
 }
 function scheduleNextTurn(desk=false){
  cancelNextTurn();
  // A cold send performs the same verified reads. Do not assemble a second
  // copy of the next prompt while a constrained WebView paints the reply.
  if(lowMemory||deferredDesk)return;
  if(typeof storage.stat!=='function'||typeof projectionStorage.stat!=='function')return;
  workspace.preassemble(typeof document==='undefined'||desk?80:1500,
   current=>prepareNextTurn(current,desk),()=>{historyDiagnostics.preassemblyErrors++;});
 }
 async function prepareNextTurn(current,desk){
  const c=ctx(),key=chatKey(c),id=c.chatMetadata?.[NS]?.chat_uid,snapshot=warmProjection;
  if(!id||c.chatMetadata[NS].owner_chat_key!==key||!active()||!controller.enabled(c)||controller.generating.has(key)||snapshot?.id!==id)return;
  const settings=config.read();
  if(settings.story.userBinding?.sourceMode==='prose')return;
  const messages=captureMessages(c),stamp=messageListSignature(messages);
  if(stamp!==snapshot.stamp)return;
  const evidence=turnEvidence(c),owner=persona(),limit=historyLimit(),source=clone(getSource()),recall=promptEnabled(source,'tisya_material_memory_excerpt');
  const heads=await turnHeads(id);
  if(!heads.token||heads.revision!==snapshot.revision||snapshot.token&&snapshot.token!==heads.token||!current()||controller.generating.has(key))return;
  // A preflight never edits or replays the journal. State, scope, sources
  // and review evidence survive compaction. Commit paths still reattach it.
  const bundle=snapshot.bundle;
  const history=historyWindow(c,{context:{history:limit}},'normal').recent.map(({message})=>String(message.mes??''));
  const scope=bundle.journal?.scope??bundle.state.runtime?.scope,playerBinding=settings.story.userBinding;
  const {archives:reviewArchives,...projection}=await tasks.run('warm',{bundle:{state:bundle.state},scope,playerBinding,history,manualReview,...tagConfiguration()},()=>({
   ...projectMaterials(bundle,scope,playerBinding,history),
   archives:manualReview?collectReviewHistoryArchives(bundle):null
  }));
  if(!current()||controller.generating.has(key))return;
  const reviewed={bundle,...projection};
  const base=await preparePresentation(reviewed,settings,c,owner,null,true);
  if(!current()||controller.generating.has(key))return;
  const reviewHistory=manualReview?await prepareHistory(bundle,messages.map((message,i)=>({...message,hidden:!!c.chat[i]?.extra?.[Symbol.for('ignore')]})),key,limit,{recall,archives:reviewArchives,chat:c.chat,globalState:base.definitions.recallState}):null;
  const live=ctx();
  if(!current()||controller.generating.has(key)||chatKey(live)!==key||live.chatMetadata!==c.chatMetadata||config.read().revision!==settings.revision||turnEvidence(live)!==evidence||!sameTurnHeads(heads,await turnHeads(id)))return;
  if(!current()||controller.generating.has(key))return;
  const promptPlan=preparePromptPlan(source,settings,base.next);
  historyDiagnostics.preassemblyReady++;
  if(desk)historyDiagnostics.deskPrepared++;
  return {key,id,metadata:c.chatMetadata,revision:settings.revision,owner,limit,recall,evidence,heads,reviewed,base,reviewArchives,reviewHistory,source,promptPlan};
 }
 async function takeNextTurn(type,key,settings,inputs){
  const candidate=workspace.takePreparation(),c=ctx();
  if(type!=='normal')return null;
  if(!candidate||candidate.key!==key||candidate.metadata!==c.chatMetadata||candidate.revision!==settings.revision||candidate.owner!==inputs.owner||candidate.base.definitions.profile!==account()||
   candidate.base.definitions.story!==inputs.id||!sameSource(candidate.source,inputs.source)||candidate.limit!==historyLimit()||candidate.recall!==promptEnabled(inputs.source,'tisya_material_memory_excerpt')||candidate.evidence!==turnEvidence(c)||!sameTurnHeads(candidate.heads,await turnHeads(candidate.id))){
   historyDiagnostics.preassemblyMisses++;return null;
  }
  historyDiagnostics.preassemblyHits++;
  return candidate;
 }
 async function sync(options={},turn=null){
  const visit=controller.captureVisit();
  busy=true;
  try{
   const result=await controller.run(options);
   // Settlement may finish for a departed owner. Never bind its snapshot to the next chat.
   return visit()?await present(result,null,turn):result;
  }finally{busy=false;}
 }
 // A successful CAS commit is already the authoritative result. Reuse its
 // journal/state and compute materials once instead of reading and reconciling
 // the identical turn a second time for the button's visual refresh.
 async function syncCommitted(id,response,stamp){busy=true;try{controller.publish(id,response,stamp);return await present(response);}finally{busy=false;}}
 // Wait for saves requested before the read, including the persistence of
 // configuration that is temporarily visible while the host confirms it.
 const preferenceWrites=new Set();
 const archiveShelf=createArchiveShelf({storage:projectionStorage,account,
  active:()=>ctx().chatMetadata?.[NS]?.chat_uid,visit:()=>controller.captureVisit(),settled:committedInputs,
  preferences:{read:globalPreferences.read,commit:commitGlobalPreferences}});
 let bookReport={stage:'empty'};
 const freshness={checked:0,staleInputs:0,initialized:0,historyShared:0,sourceRejected:0,gateCommits:0,gateConflicts:0,extensionBorrows:0,macroPlans:0,macroPlanHits:0,promptPlanHits:0,promptCompiles:0,bookReads:0,templateMerges:0};
 function commitGlobalPreferences(input){return writePreferences(input);}
 function writePreferences(input,proof){
  const job=globalPreferences.commit(input,proof);
  preferenceWrites.add(job);
  job.then(result=>{preferenceWrites.delete(job);if(result.receipt){cancelNextTurn();peers?.signal();}},()=>preferenceWrites.delete(job));
  return job;
 }
 async function committedInputs(){
  const current=controller.captureVisit();
  do{
   const writes=workspace.barrier();
   await Promise.allSettled([writes,config.pending(),...preferenceWrites]);
   if(!current())fail('PREPARATION_STALE','等待工作区保存时已切换会话');
   if(writes===workspace.barrier()&&!config.pending()&&!preferenceWrites.size)return;
  }while(true);
 }
 // Production reads get the exact head from the same IDB transaction as
 // their source. Legacy stores without a head fall back to the saved revision.
 async function matchesInput(store,id,head,revision,optional=false){
  const live=await store.stat?.(id);
  if(head)return !!live&&live.owner===id&&live.token===head.token&&live.revision===revision;
  if(live)return live.owner===id&&live.revision===revision;
  if(live===null)return optional&&revision===0;
  const saved=await store.get(id);
  return saved?(saved.local_revision??0)===revision:optional&&revision===0;
 }
 async function sameInputs({id,story,revision,global,globalRevision}){
  const [local,defaults]=await Promise.all([
   id==null||matchesInput(storage,id,story,revision),
   matchesInput(projectionStorage,GLOBAL_PREFERENCE_CONTEXT,global,globalRevision,true)
  ]);
  return local&&defaults;
 }
 function requireInputs(valid,code){
  freshness.checked++;
  if(valid)return;
  freshness.staleInputs++;
  fail(code,'工作区或偏好在准备期间已更新，请重新打开预览或重新发送');
 }
 async function verifyTurnInputs(turn){
  const {id,metadata}=turn.inputs;
  const writes=workspace.barrier();
  if(workspace.writing())await writes;
  const current=()=>prepared===turn&&turn.key===chatKey(ctx())&&ctx().chatMetadata===metadata&&
   metadata?.[NS]?.chat_uid===id&&account()===turn.inputs.profile&&config.read().revision===turn.revision&&
   !config.pending()&&!preferenceWrites.size&&!recordMacros.pending()&&!objectTypes.pending();
  const valid=turn.warmed&&!turn.inputs.gateWrites?sameTurnHeads(turn.warmed.heads,await turnHeads(id)):
   await sameInputs(turn.inputs);
  verifyPreset(turn.inputs);
  requireInputs(valid&&writes===workspace.barrier()&&!workspace.writing()&&!turn.inputs.gateRejected&&current()&&turn.inputs.context.current(),turn.warmed?'PREASSEMBLY_STALE':'PREPARATION_STALE');
 }
 async function preferenceEditorSource(){
  await committedInputs();
  const current=controller.captureVisit(),c=ctx(),key=chatKey(c),settings=config.read();
  const inputs={id:c.chatMetadata?.[NS]?.chat_uid};
  const [database,globalDatabase]=await Promise.all([
   readCurrentView(async(bundle,messages,proof,projection,takeState,headRead)=>{
    inputs.story=await headRead??projectionHeads.get(bundle);
    return databaseView(bundle,messages,proof,projection,takeState);
   },{verifiedRead:true}),
   globalPreferences.read({onProjectionHead:head=>{inputs.global=head;}})
  ]);
  const source=clone(getSource()),previewSlots=await identitySlots(c,settings,persona(),database);
  const selected=settings.story.outputConfigId;
  if(selected){
   const row=database?.state?.tables?.T_PREF_OUTPUT_CONFIG?.[selected];
   if(!row)fail('OUTPUT_CONFIGURATION_MISSING','当前输出配置记录已不存在');
   previewSlots.tisya_output_configuration=JSON.stringify(row.values);
  }
  inputs.revision=database?.revision;
  inputs.globalRevision=globalDatabase.revision;
  requireInputs(await sameInputs(inputs)&&current()&&inputs.id===ctx().chatMetadata?.[NS]?.chat_uid&&
   !config.pending()&&!preferenceWrites.size&&settings.revision===config.read().revision,'PREPARATION_STALE');
  return {source,slots:previewSlots,database,globalDatabase};
 }
 async function before(type,options={},dryRun=false){
  contextRecorder.releasePending();rerollMail=new WeakMap();nativeSources?.end();
  if(dryRun||['quiet','impersonate'].includes(type)){prepared={passthrough:true,accepted:true};return;}
  prepared=null;referenceSnapshot=null;narrativeLoreSnapshot=null;bookReport={stage:'empty'};
  const visit=controller.captureVisit(),profile=account(),opening=ctx(),binding=opening.chatMetadata?.[NS];
  // The host can send before its chat-open event. Join that exact owner
  // reservation before pinning the story, never pin the copied parent.
  if(binding&&(binding.owner_chat_key!==chatKey(opening)||binding.binding_pending?.kind==='fork')){
   const owner=await controller.identity({readOnly:true});
   if(!owner||!visit()||profile&&profile!==account()||owner.id!==macroStory())
    fail('PREPARATION_STALE','分支接入期间已切换会话或账号');
  }
  const story=macroStory();
  const inStory=()=>visit()&&(!profile||account()===profile)&&(!story||macroStory()===story);
  const verifyVisit=()=>{if(!inStory())fail('PREPARATION_STALE','准备期间已切换会话或账号');};
  do{
   if(recordMacros.pending()||objectTypes.pending())await Promise.all([recordMacros.wait(),objectTypes.wait()]);
   await committedInputs();verifyVisit();
  }while(recordMacros.pending()||objectTypes.pending()||workspace.writing());
  await controller.inject();verifyVisit();
  if(!controller.enabled())fail('ENGINE_NOT_BOUND','请在新版配置的“表单与存档”中接入本会话，或导入已有新版状态');
  if(historyIdentityWrites.has(ctx().chatMetadata)){await recoverHistoryIdentityWrite(ctx());verifyVisit();}
  const generation=await controller.beginGeneration(),key=chatKey(ctx()),settings=config.read();
  const source=clone(getSource()),owner=persona();
  const inputs={id:ctx().chatMetadata[NS].chat_uid,metadata:ctx().chatMetadata,source,owner,settings,template:usesPromptTemplate(ctx())};
  const owns=()=>inStory()&&controller.generating.get(key)===generation&&key===chatKey(ctx());
  const ownGeneration=()=>owns()&&config.read().revision===settings.revision;
  inputs.context=workspace.openContext(owns);
  inputs.jobs=Object.freeze({join:inputs.context.join});
  inputs.readBook=bookReader(inputs.context);
  configureTags(settings.tags,settings.aliases);applyGeneration(ctx(),settings.generation);try{
  const {recent}=historyWindow(ctx(),{context:{history:historyLimit()}},type);
  const visibleHistory=recent.map(({message})=>String(message.mes??''));
  materialHistory={key,messages:visibleHistory,positions:recent.map(({index})=>index)};
  const omitLastAssistant=['swipe','regenerate','continue'].includes(type);
  let warmed=null;
  const loading=takeNextTurn(type,key,settings,inputs).then(candidate=>{
   warmed=candidate;
   return candidate?present(candidate.reviewed,candidate.base,inputs):sync({preview:true,omitLastAssistant},inputs);
  });
  const prepareDirections=collection=>getContractorMessages({prepare:true,readBook:inputs.readBook,
   readPreparedExtensions:async()=>borrowExtensions(inputs,(await collection).bundle,key)});
  const libraries=settings.story.referenceBooks?.length
   ?inputs.context.once('reference-books',()=>referenceSources({...settings,builtinBooks:ctx().extensionSettings.tisya_builtin_books?.books},inputs.readBook)):[];
  let [reviewed,native,directions,books]=await Promise.all([loading,
   prepareNativeMvu(ctx(),nativeWorld,type,undefined,{groupMachineInExtra:true}),prepareDirections(loading),libraries]);
  if(!ownGeneration())fail('PREPARATION_STALE','会话或配置在准备期间变化');
  verifyPreset(inputs);
  if(warmed)inputs.story=warmed.heads.head;
  if(books.length&&!pendingRevision?.targets&&['normal','swipe','regenerate','continue'].includes(type)){
   // Validate the whole pack before any automatic command or opportunity.
   try{
    const {program}=booksWorkspace.compile(books,inputs.definitions.bookDefinitions);
    if(program.books.length){
     preflightWorldbooks(program,{state:reviewed.bundle.state,journal:{scope:reviewed.bundle.journal?.scope},
      preferenceRows:inputs.presentation?.preferenceRows,tagPacks:JSON.parse(inputs.presentation?.next?.tisya_workshop_tag_packs||'[]'),
      revision:inputs.revision,contextKey:key});
     inputs.program=program;
     inputs.messages=generation.messages;
     bookReport={stage:'available',...program.counts};
    }
    booksWorkspace.accept(program);
   }catch(error){if(ownGeneration()){bookReport={stage:'error'};booksWorkspace.accept(null);}throw error;}
  }
  let decision;
  if(inputs.automation&&!pendingRevision?.targets&&['normal','swipe','regenerate','continue'].includes(type)){
   const expected=inputs.global?.token,head=warmed?.heads.head??inputs.story;
   const stamp=messageListSignature(generation.messages);
   const current=()=>ownGeneration()&&account()===inputs.profile&&macroStory()===inputs.id&&
    !pendingRevision?.targets&&!recordMacros.pending()&&!objectTypes.pending()&&!config.pending()&&!preferenceWrites.size;
   const verify=()=>{
    assertTurnReady();
    if(!current()||stamp!==messageListSignature(captureMessages(ctx())))fail('MACRO_STALE','判定期间来源已变化，请重试。');
   };
   verify();
   const snapshot=tableProjection({state:reviewed.bundle.state,journal:{scope:reviewed.bundle.journal?.scope},contextKey:key,revision:inputs.revision},inputs.program?.tables);
   let writtenToken;
   const act=valid=>runRecordTurn({config:inputs.automation,snapshot,story:inputs.id,lineage:reviewed.bundle.recordLineage,profile:inputs.profile,type,
    messages:generation.messages,projectConditions,queries:recordQueries,playerBinding:config.activeBinding(),current:valid,
    openWork:(definition,seal)=>bindProgram(definition,null,null,(live,proof)=>
     !proof.replay&&live.revision===snapshot.revision&&!!head?.token&&head.token===proof.storyToken&&
     expected===proof.token&&live.state.runtime?.scope?.owner_ref===inputs.profile,{verify,seal,bookProgram:inputs.program,committed:token=>{writtenToken=token;}})
   });
   decision=await recordMacros.decide(current,act);
   verify();
   if(decision.committed){
    // A private work transaction changed the story head. Rebuild *all*
    // dependent material, never just the dice text on an old preview.
    warmed=null;
    reviewed=await sync({preview:true},inputs);
    verify();
    if(!writtenToken||inputs.story?.token!==writtenToken||inputs.global?.token!==expected||inputs.revision!==snapshot.revision+1)
     fail('MACRO_STALE','判定后存档或模板又已变化，请重新发送。');
    directions=await prepareDirections(reviewed);
   }
  }
  if(inputs.program)inputs.rolls=decision?.rolls;
  delete inputs.automation;
  delete inputs.definitions;
  verifyPreset(inputs);
  generation.contextInputs=inputs;
  const slots=await renderPresentation(reviewed,inputs.presentation,ownGeneration,inputs);
  delete inputs.presentation;
  if(!slots||!ownGeneration())fail('PREPARATION_STALE','本轮装配已失效');
  const historySources=captureMessages(ctx(),{omitLastAssistant:['swipe','regenerate'].includes(type)}).map((m,i)=>({...m,hidden:!!ctx().chat[i]?.extra?.[Symbol.for('ignore')]}));const recall=promptEnabled(source,'tisya_material_memory_excerpt');const reviewArchives=warmed?.reviewArchives??(manualReview?collectReviewHistoryArchives(reviewed.bundle):null);const reviewHistory=warmed?.reviewHistory??(manualReview?await prepareHistory(reviewed.bundle,historySources,key,historyLimit(),{recall,archives:reviewArchives,chat:ctx().chat,globalState:inputs.recallState}):null);
  if(!ownGeneration())fail('PREPARATION_STALE','本轮已停止或会话发生变化');
  // Render only a selected story program, against the same reviewed state as
  // the other materials. Keep the result out of native macro substitution.
  if(inputs.routes&&!pendingRevision?.targets&&['normal','swipe','regenerate','continue'].includes(type)){
   const valid=()=>inStory()&&controller.generating.get(key)===generation&&inputs.id===macroStory()&&inputs.profile===account();
   const snapshot=tableProjection({state:reviewed.bundle.state,journal:{scope:reviewed.bundle.journal?.scope},contextKey:key,revision:inputs.revision},inputs.program?.tables);
   const binding=config.activeBinding();
   if(inputs.program)inputs.frameCache=recordFrameCache(snapshot,binding);
   inputs.recordText=await recordMacros.deliver(inputs.routes,snapshot,binding,valid,decision,inputs.frameCache);
   if(!valid())fail('PREPARATION_STALE','宏装配期间会话已变化');
  }
  delete inputs.routes;
  nativeSources?.begin({type,dryRun});appendNativeMaterial(source,'tisya_material_cardflow',native?.text,'原卡变量规约',slots);const displayFormats=displayFormatMaterial(getDisplayRules());appendNativeMaterial(source,'tisya_material_display_material',displayFormats,'原卡显示格式',slots);if(slots.tisya_worldline_configuration)appendNativeMaterial(source,'tisya_material_rule_material',slots.tisya_worldline_configuration,'世界线与角色配置',slots);if(!inStory()||chatKey(ctx())!==key)fail('CHAT_CHANGED','准备期间已切换会话');const user=ctx().chat?.[ctx().chat.length-(ctx().chat.at(-1)?.is_user?1:2)],rewrite=['swipe','regenerate'].includes(type)?userRevisionMaterial(user):null,focusRevision=!!pendingRevision?.targets,directives=focusRevision?revisionMessages(pendingRevision):[...(theaterBySlots.has(slots)?[theaterBySlots.get(slots)]:[]),...revisionMessages(pendingRevision),...userRevisionMessages(pendingUserRevision??rewrite)];if(chatKey(ctx())!==key||config.read().revision!==settings.revision)fail('PREPARATION_STALE','会话或配置在准备期间变化');if(displayFormatMaterial(getDisplayRules())!==displayFormats)fail('DISPLAY_FORMAT_STALE','显示正则的格式或许可已变化，请重新生成');verifyPreset(inputs);prepared={matrix:isMatrixPreset(source),native,warmed,inputs,reviewHistory,reviewArchives,recall,reviewBundle:reviewed.bundle,displayFormats,type,historyLimit:historyLimit(),visibleHistory,focusRevision,advancedRevision:!!pendingRevision,directives,directions,user,userText:user?.mes,key,revision:settings.revision,source,settings,slots:clone(slots),narrativeSources:narrativeSourceFragments(ctx()),accepted:false};
  const turn=prepared;
  turn.wish=preferenceWishSlot(settings,turn.slots);
  turn.compile=preset=>{
   const selected=preset===source||sameSource(source.prompts,preset.prompts)&&sameSource(source.order,preset.order);
   if(selected&&turn.compiled)return turn.compiled;
   const plan=selected&&turn.warmed?.promptPlan;
   if(plan)freshness.promptPlanHits++;
   freshness.promptCompiles++;
   const value=(plan||preparePromptPlan(preset,settings,turn.slots))(turn.slots,turn.wish);
   if(selected)turn.compiled=value;
   return value;
  };
  if(nativeSources)turn.nativePresetLayers=createNativePresetLayers({settings,slots:turn.slots,type,compile:turn.compile});
 }catch(e){if(controller.generating.get(key)===generation){prepared=null;nativeSources?.end();controller.generating.delete(key);}throw e;}}
 // MVU copies identical variables to a newly sent user message asynchronously.
 // Compare script, contract and value bytes; a copied floor alone is not stale.
 async function payloadReady(payload,checkBooks){if(prepared?.passthrough)return payload;if(!prepared)fail('PREPARATION_MISSING','新版引擎未完成本轮资料准备');if(prepared.key!==chatKey(ctx())||prepared.revision!==config.read().revision)fail('PREPARATION_STALE','会话或配置在准备期间变化');if(!Array.isArray(payload.messages))fail('PAYLOAD_MESSAGES','宿主最终请求缺少消息列表');const captured=prepared;
  return captured.inputs.context.dispatch(payload,()=>deliverPayload(captured,payload,checkBooks));
 }
 async function deliverPayload(captured,request,checkBooks){
  if(prepared!==captured)fail('PREPARATION_STALE','请求准备已失效');
  const c=ctx(),binding=captured.settings.story.userBinding;
  // The template adapter authenticates each original message by identity.
  // Keep those references for unframing, and a separate immutable input for validation.
  const original=clone(request.messages),payload={...request,messages:request.messages.slice()};
  const readBook=bookReader(captured.inputs.context,true);
  const [native]=await Promise.all([
   prepareNativeMvu(c,nativeWorld,captured.type,undefined,{groupMachineInExtra:true}),
   checkBooks?.(),
   assertReferences(captured.settings,captured.key,readBook),
   captured.userCheckpoint?verifyUserCheckpoint(captured):requireHistoryIdentityWrite(captured.historyIdentityWrite),
   binding?.sourceMode==='prose'?readProseIdentity(c,binding):null
  ]);
  // Stage the matching extension view. Validate both heads once, after
  // every asynchronous contributor and before accepting or recording it.
  const verified=captured.warmed?.heads;
  captured.sharedExtension=false;
  if(captured.historyLimit!==historyLimit())fail('HISTORY_STALE','历史可见条数已变化，请重新生成');if(prepared!==captured||captured.key!==chatKey(ctx())||captured.revision!==config.read().revision)fail('PREPARATION_STALE','会话或配置在准备期间变化');if(!!native!==!!captured.native||native&&['signature','stateDigest','text'].some(k=>native[k]!==captured.native[k]))fail('NATIVE_MVU_STALE','原卡 MVU 来源或变量已变化，请重新生成');if(displayFormatMaterial(getDisplayRules())!==captured.displayFormats)fail('DISPLAY_FORMAT_STALE','显示正则的格式或许可已变化，请重新生成');if(digest(narrativeSourceFragments(ctx()))!==digest(captured.narrativeSources??[]))fail('NARRATIVE_SOURCE_STALE','角色卡叙事来源在准备后已变化，请重新生成');assertGeneration(ctx(),captured.settings.generation);let compiled;
  function compile(){
   if(compiled)return compiled;
   const plan=captured.compile(captured.source);
   // Merging the creative guide edits its ownership directory. A retry must
   // start with the original compiled entries, not the prior request's edits.
   return compiled={...plan,layerPlan:{...plan.layerPlan,entries:plan.layerPlan.entries.map(entry=>({...entry}))}};
  }
  if(nativeSources)await nativeSources.assertReady();
  const releaseTemplate=captured.nativePresetLayers?.mergeTemplatePayload(payload,request);
  const nativeLayerAudit=captured.nativePresetLayers?.lastFinalization();
  // Repeated delivery of this exact object must still pass every freshness
  // and authority check. Start from the pre-projection input on that retry.
  const prior=captured.deliveryPayloads?.get(request);
  const repeat=!releaseTemplate&&prior?.matches(payload.messages);
  if(captured.inputs.template&&captured.nativePresetLayers&&!releaseTemplate&&!repeat)
   fail('TEMPLATE_SOURCE_MISSING','缺少本轮世界书提示词模板来源');
  const incoming=repeat?prior.input:releaseTemplate?clone(payload.messages):original;
  const compiledMessages=nativeLayerAudit?clone(incoming):applyCompiledMessages(incoming,captured.source,compile(),expand);const layerProjection=nativeSources?(nativeLayerAudit?{messages:compiledMessages,audit:nativeLayerAudit}:applyRequestLayers(compiledMessages,compile(),{expand})):null;const narrativeProjection=layerProjection?{messages:layerProjection.messages,audit:{status:'source-envelopes',removed:[],reason:'whole-native-source-preserved'}}:{messages:compiledMessages,audit:{status:'source-text-preserved',removed:[],reason:'role-consolidation-without-card-cleanup'}};const consolidated=contractorMessages(narrativeProjection.messages,ctx(),captured.inputs.owner,expand),authorityProjection=projectSystemAuthority(consolidated,captured.nativePresetLayers?.compiled()??compile(),{expand});
  const messages=authorityProjection.messages;
  const displayProjection=captured.displayFormats&&messages.some(m=>typeof m.content==='string'?m.content.includes('&lt;'):Array.isArray(m.content)&&m.content.some(part=>part?.type==='text'&&typeof part.text==='string'&&part.text.includes('&lt;')))
   ?restoreHistoryDisplayComponents(messages,compile(),getDisplayRules()):{messages,restored:0};payload.messages=displayProjection.messages;assertFinalRequestHygiene(payload.messages);narrativeProjection.audit={...narrativeProjection.audit,systemAuthority:authorityProjection.audit,historyDisplayComponents:displayProjection.restored};const system=payload.messages.filter(m=>m.role==='system').flatMap(m=>typeof m.content==='string'?[m.content]:(m.content??[]).filter(p=>p.type==='text').map(p=>p.text)).join('\n');const sourceMap=nativeSources?(nativeLayerAudit?captured.nativePresetLayers.sourceMap(payload.messages):createPromptSourceMap(payload.messages,compile(),{expand})):null;const hasUnexpanded=sourceMap?sourceMap.parts.some(part=>part.role==='system'&&[...part.text.matchAll(/\{\{tisya_[^{}]+\}\}/g)].some(match=>!sourceMap.protection(part,match.index,match.index+match[0].length))):/\{\{tisya_[^{}]+\}\}/.test(system);if(hasUnexpanded)fail('UNEXPANDED_MACRO','最终请求有未展开的缇斯亚资料宏');const identity=expand(compilePromptText(prepared.slots.tisya_user_identity??'',prepared.settings,prepared.slots));const identityCount=identity?(sourceMap?sourceMap.find(identity,{role:'system'}).found.length:system.split(identity).length-1):0;if(identity&&identityCount!==1)fail('USER_IDENTITY_COUNT','最终请求缺少或重复了绑定的user身份资料',{matches:identityCount});const registryCount=sourceMap?sourceMap.parts.filter(part=>part.role==='system').reduce((n,part)=>n+[...part.text.matchAll(/(?:^|\n)\[REGISTRY\]\s*\n/g)].filter(match=>!sourceMap.protection(part,match.index,match.index+match[0].length)).length,0):[...system.matchAll(/(?:^|\n)\[REGISTRY\]\s*\n/g)].length;if(registryCount!==1)fail('REGISTRY_COUNT','最终请求需要唯一新版输出合同');if(prepared.user&&prepared.user.mes!==prepared.userText)fail('USER_REVISION_STALE','用户改写依据在准备后变化');
  const extensions=()=>{
   const view=borrowExtensions(captured.inputs,captured.reviewBundle,captured.key);
   if(verified)captured.sharedExtension=true;
   return view;
  };
  const directions=await getContractorMessages({readBook,readPreparedExtensions:extensions,...(verified?{readExtensions:extensions}:{})});
  if(captured.settings.story.userBinding?.sourceMode==='prose')await readProseIdentity(ctx(),captured.settings.story.userBinding);if(prepared!==captured||captured.key!==chatKey(ctx())||captured.revision!==config.read().revision)fail('PREPARATION_STALE','会话或配置在准备期间变化');if(displayFormatMaterial(getDisplayRules())!==captured.displayFormats)fail('DISPLAY_FORMAT_STALE','显示正则的格式或许可已变化，请重新生成');if(JSON.stringify(directions)!==JSON.stringify(captured.directions))fail('TURN_DIRECTION_STALE','本轮场外要求在准备后变化，请重新生成');if(captured.reviewHistory){await refreshReviewHistory(captured);ensureReviewHistoryPayload(payload,captured.reviewHistory,captured.historySentText);}if(captured.advancedRevision)specializeRevision(payload.messages,captured.focusRevision);
  if(!captured.focusRevision)appendContractorMessages(payload.messages,captured.directions);
  appendDeliveryMaterial(payload.messages,captured.directives);
  if(!captured.focusRevision&&system.includes('[FORM.ALL_TABLES]')&&system.includes('[CELL_PROMPTS]'))appendDeliveryMaterial(payload.messages,[{role:'system',content:formDeliveryCheck(captured.settings.tags)}]);
  if(!captured.focusRevision&&['normal','swipe','regenerate'].includes(captured.type)&&system.includes('[FORM.ALL_TABLES]')&&system.includes('[CELL_PROMPTS]')){
   captured.fate??=fateMessages(captured.reviewBundle?.state,captured.settings.tags.cells,{storyBinding:config.activeBinding()});
   if(captured.fate.length)appendDeliveryMaterial(payload.messages,captured.fate.filter(m=>!payload.messages.some(p=>p.role===m.role&&p.content===m.content)));
  }
  if(journeyMailTurn&&!captured.focusRevision){
   // Native tools may reuse the payload. Keep the draw tied to the user's
   // already-persisted floor, after history assembly and before the private snapshot.
   captured.journeyMail??=Promise.resolve().then(()=>journeyMailTurn({bundle:captured.reviewBundle,contextKey:captured.key,type:captured.type,extraTag:captured.settings.tags.extra}));
   const mail=await captured.journeyMail;
   captured.journeyEnvelope=mail?.envelope;
   if(prepared!==captured||captured.key!==chatKey(ctx())||captured.revision!==config.read().revision)fail('PREPARATION_STALE','来信准备期间会话或配置已变化');
   if(mail?.text)appendDeliveryMaterial(payload.messages,[{role:'system',content:planMailDelivery(directions,mail.text)}]);
   captured.mailAudit={triggered:Boolean(mail?.text),gift:Boolean(mail?.gift),historyCount:mail?.historyCount??0};
  }
  await verifyTurnInputs(captured);
  // This is user-selected data, inserted once after native expansion and
  // before the locked tail. Never treat a value as a second template.
  const input=captured.inputs;
  let extra='';
  if(input.program){
   if(!sameSource(original,request.messages))fail('PREPARATION_STALE','宿主消息在校验期间改变');
   extra=await input.context.once('book-output',()=>bookOutput(captured));
   await verifyTurnInputs(captured);
  }
  const world=[input.recordText,extra].filter(Boolean).join('\n\n');
  if(world)appendDeliveryMaterial(payload.messages,[{role:'user',content:xmlSection('WorldContext',world)}]);
  if(captured.sharedExtension)historyDiagnostics.sharedHeadReads++;
  const reused=prior&&incoming===prior.input;
  let matches;
  lockDeliveryTail(payload.messages);assertDeliveryTail(payload.messages,captured.nativePresetLayers?.compiled?.()??compiled);assertFinalRequestHygiene(payload.messages);
  if(!sameSource(original,request.messages))fail('PREPARATION_STALE','宿主消息在校验期间改变');
  request.messages=payload.messages;
  if(releaseTemplate){releaseTemplate();freshness.templateMerges++;}
  contextRecorder.capture(request,captured.key,{
   reuse:!!reused,
   bindMessages:check=>{matches=check;},
   sections:captured.settings.story.sectionDelivery===true,
   compatible:['normal','swipe','regenerate'].includes(captured.type)&&Object.entries(captured.settings.tags).every(([key,value])=>key===value),
  });
  // Only the current normal append can keep showing the already-committed
  // media. Capture the user floor AFTER its identity and history are final.
  if(captured.type==='normal'&&c.chat?.at(-1)?.is_user===true){
   captured.replyTarget={chat:c.chat,metadata:c.chatMetadata,user:c.chat.at(-1),index:c.chat.length};
   if(captured.warmed)captured.mediaPrefix=turnEvidence(c);
  }
  captured.deliveryPayloads??=new WeakMap();
  captured.deliveryPayloads.set(request,{input:incoming,matches});
  if(reused)historyDiagnostics.deliveryReuses=(historyDiagnostics.deliveryReuses??0)+1;
  slots=captured.slots;captured.inputs.closed=true;captured.accepted=true;
  const trace=captured.reviewHistory?.recallTrace;
  historyDiagnostics.recallCandidates=trace?.candidates??0;
  historyDiagnostics.recallPicked=trace?.picked.length??0;
  historyDiagnostics.recallAxes=trace?.picked.filter(r=>r.shape>0).length??0;
  historyDiagnostics.recallPreferences=trace?.picked.filter(r=>r.preference>0).length??0;
  historyDiagnostics.lastBodyCode=captured.reviewHistory?.headCode??(captured.reviewHistory?.headSignature?'OK':null);
  historyDiagnostics.lastBodyIssue=captured.reviewHistory?.headIssue??null;
  if(historyDiagnostics.lastBodyCode==='BODY_UNREADABLE')historyDiagnostics.bodyUnreadable++;
  if(captured.reviewHistory?.headCode)onHistoryNotice(captured.reviewHistory.headCode,historyDiagnostics.lastBodyIssue);
  latest={...latest,promptAudit:{status:'validated',scene:(captured.nativePresetLayers?.compiled?.()??compiled)?.sceneDiagnostic,...(captured.mailAudit?{journeyMail:captured.mailAudit}:{}),messages:payload.messages.length,configurationRevision:captured.revision,finalPresetReused:!!nativeLayerAudit&&!compiled,tags:clone(captured.settings.tags),narrativeSourceProjection:narrativeProjection.audit,...(layerProjection?{layers:layerProjection.audit,nativeSources:nativeSources.audit()}:{} )}};return request;}
 async function reconcileNpcMail(guard){
    const bridge={read:readDatabase,commit(input){
     const allowed=new Set(['T_DYN_HOLDINGS_INVENTORY','M_LIST_VALUES','X_JOURNEY_MAIL_RECEIPTS']);
     if(input.source?.kind!=='journey-mail'||!input.operationId?.startsWith('journey-mail:npc:')||
       !input.changes?.length||input.changes.some(row=>!allowed.has(row.tableId)||row.remove))fail('DATABASE_CAPABILITY','自动收件仅可写入已登记物品的持有关系与回执。');
     const job=enqueueDatabase(()=>commitDatabaseNow(input,true,guard));return job;
    }};
    const result=await afterJourneyMail(bridge,guard);
    guard();npcMailPending=Boolean(result?.pending);
 }
 // A native reroll isn't accepted until the revision controller validates
 // the completed replacement. Retain only its scoped invitation, never the
 // assembled prompt or the review database.
 let rerollMail=new WeakMap();
 async function defer(){
  nativeSources?.end();
  const saved=controller.candidatePending(true),c=ctx(),message=c.chat.at(-1),sent=prepared;
  if(sent?.accepted&&sent.key===chatKey(c)&&message&&!message.is_user&&!message.is_system){
   // Native persistence of a pending swipe can still be running when its
   // acceptance arrives, even when this turn has no mail invitation.
   rerollMail.set(message,{key:sent.key,journeyEnvelope:sent.journeyEnvelope,swipe:message.swipe_id,hash:digest(message.mes),saved});
   if(sent.journeyEnvelope)historyDiagnostics.mailDeferred=(historyDiagnostics.mailDeferred??0)+1;
  }
  controller.generating.delete(chatKey(c));prepared=null;await saved;
 }
 function finishReply(owner,run){
  return workspace.settle('reply',owner,()=>manualReview?trackReview(run()):run());
 }
 function acceptCandidate(){
  const message=ctx().chat.at(-1),swipe=message?.swipe_id,text=message?.mes;
  const candidate=rerollMail.get(message);
  const owner=candidate&&candidate.swipe===swipe&&candidate.hash===digest(text)
   ?candidate:digest([account(),macroStory(),ctx().chat.length,swipe??null,text??null]);
  return finishReply(owner,()=>acceptValidatedCandidate(message,swipe,text));
 }
 async function acceptValidatedCandidate(message,swipe,text){
  const visit=controller.captureVisit(),registry=rerollMail,sent=registry.get(message);
  const current=()=>visit()&&registry===rerollMail&&ctx().chat.at(-1)===message&&
   swipe===message?.swipe_id&&text===message?.mes;
  const guard=()=>{if(!current())fail('MAIL_CONTEXT_CHANGED','重骰期间候选或会话已变化');};
  const result=await enqueueDatabase(async()=>{
   if(sent)await sent.saved;
   guard();await controller.candidatePending(false);guard();
   return sync();
  });
  if(sent?.journeyEnvelope&&current()&&sent.key===chatKey(ctx())&&sent.swipe===swipe&&sent.hash===digest(text)){
   await settleLetter(sent,current);
   historyDiagnostics.mailResumed=(historyDiagnostics.mailResumed??0)+1;
  }
  if(registry.get(message)===sent)registry.delete(message);
  return result;
 }
 async function settleLetter(sent,current){
  if(sent.journeyEnvelope&&acceptedJourneyMail&&chatKey(ctx())===sent.key){
   const key=sent.key,guard=()=>{if(!current()||chatKey(ctx())!==key)fail('MAIL_CONTEXT_CHANGED','来信提交期间聊天变化');};
   const commit=async()=>{
    guard();const bundle=await controller.current();guard();
    if(manualReview){
     const candidate=acceptedJourneyMail(bundle,ctx(),key,sent.journeyEnvelope,{pendingReview:true});
     if(!candidate)return false;
     const {id}=await controller.identity();guard();
     const previous=bundle,candidates=previous.journey_mail_candidates??{},byHash=candidates[candidate.uid]??{};
     const candidateKey=journeyCandidateKey(candidate.hash,candidate.swipeId);
     if(byHash[candidateKey])return false;
     const next={...previous,journey_mail_candidates:{...candidates,[candidate.uid]:{...byHash,[candidateKey]:candidate}},local_revision:(previous.local_revision??0)+1};
     if(!await storage.commit(id,previous.local_revision??0,next,{before:previous,guard}))fail('SAVE_CONFLICT','另一页面已更新本次投递，请重新生成');
     guard();await sync({preview:true});return false;
    }
    const input=acceptedJourneyMail(bundle,ctx(),key,sent.journeyEnvelope);
    if(!input)return false;
    await commitDatabaseNow(input,true,guard);return true;
   };
   const job=enqueueDatabase(commit);
   if(await job&&sent.journeyEnvelope.gift&&sent.journeyEnvelope.recipientId!==sent.journeyEnvelope.ownerId)npcMailPending=true;
  }
 }
 function event(name,...args){
  if(name!=='GENERATION_ENDED')return handleEvent(name,...args);
  const owner=prepared??controller.generating.get(chatKey(ctx()));
  if(!owner)return handleEvent(name,...args);
  return finishReply(owner,()=>handleEvent(name,...args));
 }
 function trackReview(task){
  const job=task.finally(()=>{if(reviewSettlement===job)reviewSettlement=null;});
  reviewSettlement=job;return job;
 }
 async function handleEvent(name,...args){if(['CHAT_CHANGED','GENERATION_ENDED','GENERATION_STOPPED'].includes(name)){contextRecorder.releasePending();nativeSources?.end();}if(name==='CHAT_CHANGED'){booksWorkspace.reset();bookReport={stage:'empty'};slots={};rerollMail=new WeakMap();deferredDesk=null;reviewEpoch++;sharedDirectoryReport={status:'unavailable',count:0,error:null};cancelNextTurn();contextRecorder.invalidate();bundleProjection.clear();materialProjection.clear();prepared=null;warmProjection=null;preparedTurn=null;referenceSnapshot=null;narrativeLoreSnapshot=null;const settings=config.read();configureTags(settings.tags,settings.aliases);configureRenderingResources(settings.resources??[]);}const sent=prepared;try{
  if(!active())return;
  if(['CHAT_CHANGED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_SWIPED','MESSAGE_DELETED'].includes(name))npcMailPending=null;
  if(name==='GENERATION_ENDED'&&sent?.accepted&&sent.checkpoint){
   try{await confirmCheckpoint(sent,sent.checkpoint,false);}
   catch(error){if(prepared===sent){controller.generating.delete(sent.key);prepared=null;}throw error;}
  }
  // Some hosts emit ENDED just before STOPPED on cancellation. Capture
  // whether this generation has a reply before yielding to reconciliation.
  const mailEnd=name==='GENERATION_ENDED'&&sent?.accepted&&chatKey(ctx())===sent.key;
  const tail=mailEnd?ctx().chat?.at(-1):null;
  const hasReply=tail&&!tail.is_user&&!tail.is_system;
  if(mailEnd&&sent.journeyEnvelope&&!hasReply)historyDiagnostics.mailNoReply++;
  await controller.event(name,...args);
  if(hasReply)await settleLetter(sent,()=>prepared===sent);
  if(hasReply&&afterJourneyMail&&chatKey(ctx())===sent.key){
   const stored=sent.reviewBundle?.state.tables?.X_JOURNEY_MAIL_DELIVERIES??{};
   const needsCheck=npcMailPending??Object.values(stored).some(row=>row.values.envelope?.gift&&row.values.envelope.recipientId!==row.values.envelope.ownerId);
   if(needsCheck){
    const guard=()=>{if(sent!==prepared||chatKey(ctx())!==sent.key)fail('MAIL_CONTEXT_CHANGED','收件期间聊天变化');};
    await reconcileNpcMail(guard);
   }
  }
 }catch(e){notify({status:e.message,error:asError(e)});onError(e);throw e;}
 finally{
  // Failed settlement must release the captured prompt and review bundle,
  // without clearing a newer send that took ownership across an await.
  if(prepared===sent&&['CHAT_CHANGED','GENERATION_ENDED','GENERATION_STOPPED'].includes(name))prepared=null;
 }
 }
 async function mutate(callback){
  assertIdle();
  const {ctx:c,id,key}=await controller.identity();
  if(ensureMessages(c))await c.saveChat();
  const bundle=await storage.get(id);
  if(!bundle)fail('ENGINE_NOT_BOUND','请先接入本会话');
  if(chatKey(ctx())!==key)fail('CHAT_CHANGED','保存期间已切换会话');
  const messages=captureMessages(c),current=reconcile(bundle,messages).bundle;
  const e=new Runtime(current.state),result=e.transaction('manual:'+crypto.randomUUID(),{source:'configuration'},()=>{const value=callback(e);assertObjectUniqueness(current.state,e.data);return value;});
  if(result.status==='FAILED')fail(result.error.code,result.error.message,result.error.details);
  const business=state=>({schema:state.schema,tables:state.tables,runtime:Object.fromEntries(['form_numbers','calendar','calendar_record_id'].filter(key=>Object.hasOwn(state.runtime,key)).map(key=>[key,state.runtime[key]]))});
  const patch=inversePatch(business(e.data),business(current.state));
  if(patch.some(({path})=>['schema','tables'].includes(path[0])&&bookTableId(path[1])))
   fail('BOOK_ACCESS','请通过图鉴或已登记的工作区任务编辑玩法表。');
  if(e.data.tables.X_PHONE_BINDINGS?.['tisya-phone-current']){const archive=decodePhoneDatabase(e.data);if(archive)importPhone(archive);}
  const ids=messages.map(m=>m.uid),edit={uid:'manual:'+crypto.randomUUID(),after_uid:ids.at(-1),previous_uids:ids.slice(0,-1),patch};
  const staged={...current,manual_edits:[...(current.manual_edits??[]),edit]};
  const next={...reconcile(staged,messages).bundle,local_revision:(bundle.local_revision??0)+1};
  if(!await storage.commit(id,bundle.local_revision??0,next,{before:bundle}))fail('SAVE_CONFLICT','另一页面已经更新此会话，请重开配置');
  if(chatKey(ctx())===key)await sync();
  return result;
 }

 // The forms database is available regardless of the prompt preset. Reads do
 // not create business rows; all clients share this single bundle CAS boundary.
 async function readDatabaseBundle(id,headRead){
  const head=await headRead?.catch(()=>null);
  if(head?.format!=='tisya.workspace-head/1'||head.owner!==id||typeof head.token!=='string'||!head.token)return storage.get(id);
  const pending=databaseReads.get(id);
  if(pending?.token===head.token){sharedBundleReads++;return pending.result;}
  // A fresh head read is required even when another client is loading the
  // bundle. A later commit therefore cannot join an older in-flight read.
  const entry={token:head.token,result:Promise.resolve().then(()=>readForProjection(id)).finally(()=>{if(databaseReads.get(id)===entry)databaseReads.delete(id);})};
  databaseReads.set(id,entry);return entry.result;
 }
 function verifiedReviewSnapshot(id,c,messages,stamp,head,review=true){
  const w=warmProjection;
  if(!w||w.id!==id||w.stamp!==stamp||!w.token||w.token!==head?.token||w.revision!==head.revision||w.bundle.workspace_short)return null;
  if(!finalProjection.matchesWorkspace(id,{messages,proof:phoneProof(c),playerBinding:config.playerBinding(),manualReview},head))return null;
  if(review)reviewStats.snapshotReuses++;
  return w.bundle;
 }
 async function readOwnedDatabase(project,{needsJournal=true,reviewRead=false,protectPhone=false,verifiedRead=false}={}){
  // Candidate switches can change text while retaining the same owner. Retry a
  // read-only projection once from fresh evidence; never retry into another chat.
  for(let attempt=0;attempt<2;attempt++){
   const c=ctx(),key=chatKey(c),meta=c.chatMetadata?.[NS],id=meta?.chat_uid;if(!id||meta.owner_chat_key!==key)return null;
   // Native loading may replace containers without changing the conversation.
   // Compare stable message identity and content instead of object references.
   const messages=(c.chat??[]).slice(),logical=(c.chat??[]).every(m=>m.extra?.[NS]?.uid)?captureMessages(c):null;
   const rawSignature=list=>JSON.stringify((list??[]).map(m=>({uid:m.extra?.[NS]?.uid??null,role:m.is_user?'user':m.is_system?'system':'assistant',text:String(m.mes??''),swipeId:m.swipe_id??null,swipes:m.swipes??[]})));
   const historySignature=logical?messageListSignature(logical):rawSignature(messages),metadataSignature=digest(meta);
   // A native reload can refill the same array with identical text and UIDs.
   // A live phone read cannot move to the replacement session or an empty chat.
   let replaced=false;
   try{
    const headRead=storage.stat?Promise.resolve().then(()=>storage.stat(id)):null;
    const head=(reviewRead||verifiedRead)&&headRead?await headRead.catch(()=>null):null;
    const verified=logical&&head?verifiedReviewSnapshot(id,c,logical,historySignature,head,reviewRead):null;
    const restored=verified?{bundle:verified}:logical?await restoreFinal(id,c,logical,headRead,!needsJournal):null;
    const restoredHead=head??projectionHeads.get(restored?.bundle);
    const warm=restored&&restoredHead?.token&&warmProjection?.token===restoredHead.token&&warmProjection?.id===id&&warmProjection.revision===(restored.bundle.local_revision??0)&&warmProjection.stamp===historySignature&&!warmProjection.bundle?.workspace_short?warmProjection.bundle:null;
    const get=()=>readDatabaseBundle(id,headRead);
    // Current forms and phone metadata survive compaction. Historical views
    // still reattach the authoritative journal before evaluating snapshots.
    const short=restored&&!needsJournal&&restored.bundle.workspace_short==='tisya.runtime-workspace/1';
    const bundle=restored?(short?restored.bundle:warm??await authoritativeWorkspace({get},id,restored.bundle)):await get(),assertCurrent=()=>{const live=ctx();let currentHistory;
     if(protectPhone&&messages.length&&bundle?.state?.tables?.X_PHONE_BINDINGS?.['tisya-phone-current']&&
        (!live.chat?.length||live.chat.length===messages.length&&live.chat[0]!==messages[0]&&messages.every((m,i)=>live.chat[i]!==m))){
      replaced=true;fail('CHAT_CHANGED','读取手机时聊天已清空或重载，请重新打开。');
     }
     try{currentHistory=logical?messageListSignature(captureMessages(live)):rawSignature(live.chat);}catch{fail('CHAT_CHANGED','读取期间会话或历史已变化，请重试');}
     if(chatKey(live)!==key||digest(live.chatMetadata?.[NS])!==metadataSignature||live.chatMetadata?.[NS]?.chat_uid!==id||live.chatMetadata?.[NS]?.owner_chat_key!==key||currentHistory!==historySignature)fail('CHAT_CHANGED','读取期间会话或历史已变化，请重试');
    };
    assertCurrent();if(!bundle)return null;if(short)shortWorkspaceReads++;else if(restored)warmProjection={id,revision:bundle.local_revision??0,stamp:historySignature,bundle,token:restoredHead?.token??storage.workspaceToken?.(bundle)};const result=await project(bundle,c,key,meta,restored,headRead,head);assertCurrent();return result;
   }catch(error){const live=ctx(),liveMeta=live.chatMetadata?.[NS];if(replaced||error.code!=='CHAT_CHANGED'||attempt>0||chatKey(live)!==key||liveMeta?.chat_uid!==id||liveMeta?.owner_chat_key!==key)throw error;}
  }
 }

 function trustedReviewBase(bundle,id,messages,head,stamp){
  if(head&&warmProjection?.token&&warmProjection.token!==head.token)return null;
  return warmReviewBase(bundle,id,messages,stamp);
 }
 async function listTurnReviews({deferCatalog=false}={}){
  // Wait for message IDs and any mail candidate to commit before
  // exposing the revision used by check and confirm.
  if(reviewSettlement)return reviewSettlement.then(()=>listTurnReviews({deferCatalog}));
  return await readOwnedDatabase((original,c,key,meta,_restored,_headRead,head)=>{
   if(!(c.chat??[]).every(message=>typeof message.extra?.[NS]?.uid==='string'&&message.extra[NS].uid))return null;
   const messages=captureMessages(c),bundle=trustedReviewBase(original,meta.chat_uid,messages,head)??reconcile(manualReview?enableTurnReview(original):original,messages).bundle,projection=reviewProjection(bundle,messages),entries=new Map(bundle.journal.entries.map(entry=>[entry.uid,entry]));
   const state=bundle.state,rows=reviewRows(state,reviewStats);
   const build=()=>{reviewStats.catalogs++;return reviewCatalog(state,rows);};
   const result={contextKey:key,revision:original.local_revision??0,enabled:!!bundle.turn_review,settings:clone(bundle.turn_review?.settings??{policy:{},custom:[],labels:{}}),requirements:reviewRequirements(state,bundle.turn_review?.settings??{},state,{},rows),backfill:clone(bundle.turn_review?.backfill??null),drafts:clone(bundle.turn_review?.drafts??{}),reviews:projection.reviews.map(review=>{
    const raw=review.decision?.reply??messages[review.index].text;
    const archiveIssue=review.archivePending?turnArchiveIssue(bundle.journal,entries.get(review.uid)):null;
    const item={...review,decision:clone(review.decision)};
    try{return {...item,...reviewBlocks(raw),archiveIssue};}catch(error){return {...item,error:error.message,cells:'',archive:''};}
   })};
   if(deferCatalog){
    reviewStats.deferred++;
    Object.defineProperty(result,'catalog',{enumerable:true,configurable:true,get(){
     const value=build();
     Object.defineProperty(result,'catalog',{enumerable:true,configurable:true,writable:true,value});
     return value;
    }});
   }else result.catalog=build();
   return result;
  },{reviewRead:true});
 }
 // A worker can only project. The host owns all freshness checks and writes.
 function dropReview(){
  reviewStats.staleDrops++;
  fail('REVIEW_STALE','核对期间聊天、正文或存档已变化，请重新打开本轮');
 }
 async function runReview(kind,job,fallback,id,revision,token){
  const epoch=reviewEpoch;
  if(kind==='review-fields')reviewStats.fieldJobs++;else reviewStats.settlementJobs++;
  let value;
  try{value=await tasks.run(kind,job,fallback);}catch(error){reviewStats.failures++;throw error;}
  const head=await storage.stat?.(id);
  if(epoch!==reviewEpoch||token&&head?.token!==token||head?.revision!=null&&head.revision!==revision||JSON.stringify(tagConfiguration())!==JSON.stringify({tags:job.tags,aliases:job.aliases}))dropReview();
  return value;
 }
 async function describeTurnReview(input){
  return await readOwnedDatabase(async(original,c,key,meta,_restored,_headRead,head)=>{
   if(input.contextKey!==key||input.expectedRevision!==(original.local_revision??0))fail('REVIEW_STALE','表单预览对应的聊天或存档已变化，请重新打开本轮');
   const messages=captureMessages(c),bundle=trustedReviewBase(original,meta.chat_uid,messages,head)??reconcile(enableTurnReview(original),messages).bundle,review=reviewProjection(bundle,messages).reviews.find(r=>r.uid===input.uid);
   if(!review||review.sourceHash!==input.sourceHash)fail('REVIEW_STALE','本轮正文已变化，请重载表单');
   if(input.migrationPreview){
    const plan=previewFormMigration(bundle.state,databaseSnapshotBeforeMessage(bundle,{uid:input.uid},key).state,input);
    reviewStats.captionMatches+=plan.headings.matched;
    reviewStats.captionConflicts+=plan.headings.unresolved;
    return plan;
   }
   const job={...reviewPreviewInput(bundle,input,key),...tagConfiguration()};
   const view=await runReview('review-fields',job,()=>reviewPreview(job),meta.chat_uid,input.expectedRevision,head?.token);
   reviewStats.toCells+=view.routing?.toCells??0;
   reviewStats.toArchive+=view.routing?.toArchive??0;
   reviewStats.duplicateCopies+=view.routing?.duplicates??0;
   for(const group of view.archive?.groups??[])if(group.tableId&&!group.rows.some(row=>row.evidence))reviewStats.optionalCitations++;
   for(const group of view.cells.groups)for(const row of group.rows)if(row.sceneClock)reviewStats.sceneClockRows++;
   return view;
  },{reviewRead:true});
 }
 function reviewJob(kind,input,run){
  const visit=controller.captureVisit(),owner=account(),id=macroStory(),value=JSON.stringify(input);
  const current=()=>visit()&&owner===account()&&id===macroStory()&&value===JSON.stringify(input);
  return workspace.settle('review',JSON.stringify([kind,owner,id])+value,async()=>{
   if(reviewSettlement)await reviewSettlement;
   if(!current())fail('REVIEW_STALE','确认期间会话或输入已变化，请重新读取本轮');
   return run(current);
  });
 }
 function confirmTurn(input){
  return reviewJob('confirm',input,async current=>{
   const result=await enqueueDatabase(()=>saveTurnReview(input,false,false,current));
   if(!result.reviewedNpcMail||!afterJourneyMail)return result;
   const guard=()=>{if(!current()||chatKey(ctx())!==input.contextKey)fail('MAIL_CONTEXT_CHANGED','收件期间聊天变化');};
   npcMailPending=true;guard();await reconcileNpcMail(guard);
   return {...result,revision:(await controller.current()).local_revision};
  });
 }
 function checkTurnReview(input){return reviewJob('check',input,current=>enqueueDatabase(()=>saveTurnReview(input,false,true,current)));}
 function rewindTurnReviews(input){return reviewJob('rewind',input,current=>enqueueDatabase(()=>saveTurnReview(input,true,false,current)));}
 async function saveTurnReview(input,rewind,checkOnly,sameVisit){
  const guard=()=>{if(!sameVisit())fail('REVIEW_STALE','已离开确认时的会话，请重新读取本轮');};
  guard();assertIdle();const {ctx:c,id,key}=await controller.identity();guard();
  if(input.contextKey!==key)fail('CHAT_CHANGED','确认窗所属会话已变化');
  const head=await storage.stat?.(id);
  const messages=captureMessages(c),stamp=messageListSignature(messages);
  const original=(checkOnly&&head?verifiedReviewSnapshot(id,c,messages,stamp,head):null)??await storage.get(id);
  guard();if(input.expectedRevision!==(original.local_revision??0))fail('SAVE_CONFLICT','存档已更新，请重新打开确认窗');
  const proof=phoneProof(c),tags=tagConfiguration(),evidence=JSON.stringify([proof,tags,head?.token]);
  const inputStamp=JSON.stringify(input),reusable=!rewind&&preparedTurn?.evidence===evidence&&preparedTurn.id===id&&preparedTurn.key===key&&preparedTurn.revision===(original.local_revision??0)&&preparedTurn.stamp===stamp&&preparedTurn.inputStamp===inputStamp?preparedTurn:null;
  if(reusable)reviewStats.checkReuses++;
  if(reusable&&checkOnly)return {status:'valid',issues:[],archiveIssue:reusable.archiveIssue,...reusable.archiveFields};
  if(reusable)preparedTurn=null;
  const warm=trustedReviewBase(original,id,messages,head,stamp);
  const bundle=reusable?.bundle??warm??(manualReview?enableTurnReview(original):original);
  if(!bundle.turn_review)fail('REVIEW_DISABLED','本会话未启用每轮确认');
  let staged;
  if(reusable)staged=reusable.staged;
  else if(rewind){
   const at=messages.findIndex(m=>m.uid===input.uid);if(at<0)fail('REVIEW_STALE','目标楼层已不存在');
   const removed=new Set(messages.slice(at).map(m=>m.uid));
   const affected=d=>removed.has(d.uid);
   if(!bundle.turn_review.decisions.some(d=>d.active!==false&&affected(d))&&
      !bundle.turn_review.legacy.some(affected)&&!(bundle.manual_edits??[]).some(e=>e.kind==='reviewBackfill'&&removed.has(e.source_uid))&&
      !bundle.turn_review.backfill&&!(bundle.turn_review.backfillReceipts??[]).some(r=>r.active!==false&&removed.has(r.messageId))){
    branches.unchanged++;
    return {status:'rewound',unchanged:true,uid:input.uid,revision:original.local_revision,archiveIssue:null};
   }
   staged=clone(bundle);
   for(const decision of staged.turn_review.decisions)if(removed.has(decision.uid))decision.active=false;
   staged.turn_review.legacy=staged.turn_review.legacy.filter(d=>!removed.has(d.uid));staged.manual_edits=(staged.manual_edits??[]).filter(e=>e.kind!=='reviewBackfill'||!removed.has(e.source_uid));for(const r of staged.turn_review.backfillReceipts??[])if(removed.has(r.messageId))r.active=false;staged.turn_review.backfill=null;
  }else {
   const {bundle:updated,decision}=addTurnDecision(bundle,messages,input);staged=updated;
   if(bundle.journey_mail_candidates?.[input.uid]){
    const world=readWorldlineConfig(bundle),worldId=journeyWorldId(bundle,config.extensionScope().worldId,world);
    const ownerId=world.user_ref||config.playerBinding()?.entityId;
    const native=c.chat.find(m=>m.extra?.[NS]?.uid===input.uid);
    const candidate=reviewedMailCandidate(bundle,messages,decision,key,worldId,ownerId,native?.swipe_id);
    if(candidate)decision.journeyMail=candidate;
   }
   if(input.settings)staged.turn_review.settings=validateReviewSettings(staged.state,input.settings);
  }
  const result=reusable?.result??await runReview('review-settle',{bundle:staged,messages,proof,...tags},
   ()=>reconcilePhoneBundle(staged,messages,undefined,proof),id,input.expectedRevision,head?.token);
  guard();const current=ctx();
  if(chatKey(current)!==key||current.chatMetadata?.[NS]?.chat_uid!==id||messageListSignature(captureMessages(current))!==stamp||JSON.stringify(input)!==inputStamp||JSON.stringify([phoneProof(current),tagConfiguration(),head?.token])!==evidence)dropReview();
  const target=result.bundle.journal.entries.find(e=>e.uid===input.uid);
  let archiveIssue=reusable?.archiveIssue??null;
  if(!rewind&&!reusable){
   const policy=staged.turn_review.settings??{};
   // Projecting review settings only changes schema and the policy slot.
   const state=bundle.state,base=policy.custom?.length||Object.keys(policy.labels??{}).length
    ?projectReviewSchema({...state,schema:clone(state.schema),runtime:{...state.runtime}},policy):state;
   const missing=reviewRequirements(base,policy,result.bundle.state,input.responses??{}).filter(r=>!r.done);
   const failures=(target?.warnings??[]).filter(w=>/^CELL.*FAILED/.test(w.code??'')),issues=[...turnValidationIssues(failures),...missing.map(item=>({code:'REVIEW_REQUIRED',message:'请核对必填字段：'+item.recordName+'／'+item.label,channel:item.channel,tableId:item.table,recordId:item.recordId==='*'?null:item.recordId,field:item.key,label:item.label}))];
   if(!issues.length&&earlyParcelHolding(bundle.state.tables,result.bundle.state.tables,staged.turn_review.decisions.at(-1)?.journeyMail))
    issues.push({code:'REVIEW_GIFT_PENDING',message:'信件礼物在领取时自动入包。请保留物品资料，移除本轮为该礼物新增的背包及相关转移。'});
   if(target?.settlement_status==='FAILED'&&!issues.length)issues.push({code:'REVIEW_INVALID',message:'填写校验失败'});
   if(issues.length){preparedTurn=null;if(checkOnly)return {status:'invalid',issues:clone(issues),archiveIssue:turnArchiveIssue(result.bundle.journal,target),...archiveReviewFields(result.bundle.journal,target)};fail('REVIEW_INVALID','本轮表单尚不能保存，共 '+issues.length+' 处需要修正：\n'+issues.map((issue,index)=>(index+1)+'. '+issue.message).join('\n'),{warnings:failures,issues:clone(issues)});}
   archiveIssue=turnArchiveIssue(result.bundle.journal,target);
   if(archiveFailure(result.bundle.journal,target)?.error?.code==='ARCHIVE_EVIDENCE')reviewStats.archiveCitationErrors++;
   if(checkOnly){
    const archiveFields=archiveReviewFields(result.bundle.journal,target);
    preparedTurn={id,key,revision:original.local_revision??0,stamp,inputStamp,evidence,bundle,staged,result,archiveIssue,archiveFields};
    return {status:'valid',issues:[],archiveIssue,...archiveFields};
   }
  }
  if(!rewind){
   const decision=result.bundle.turn_review.decisions.at(-1);decision.confirmedAt=new Date().toISOString();
   decision.archive_pending=archiveIssue!==null;
   if(result.bundle.turn_review.drafts)delete result.bundle.turn_review.drafts[input.uid];
  }
  const confirmEvidence=()=>{
   guard();
   if(messageListSignature(captureMessages(ctx()))!==stamp)dropReview();
  };
  confirmEvidence();
  const next={...result.bundle,local_revision:(original.local_revision??0)+1};
  if(!await storage.commit(id,original.local_revision??0,next,{before:original,expectedHead:head,guard:confirmEvidence}))fail('SAVE_CONFLICT','另一页面已更新存档，请重新核对');
  guard();if(rewind)branches.rewinds++;
  if(!rewind&&target){
   const key=(result.bundle.journal.scope?.branch_ref??'main')+'/'+target.uid+'@'+target.revision;
   const warnings=next.state.runtime.sources?.[key]?.settlement?.proposals?.warnings??[];
   reviewStats.proposalFailures+=warnings.length;
   reviewStats.proposalRepeats+=next.state.runtime.sources?.[key]?.settlement?.proposals?.repeatedEvidence??0;
   for(const w of warnings)reviewStats.proposalEnumErrors+=w.error?.details?.issues?.filter(i=>i.code==='ENUM_VALUE').length??0;
  }
  if(chatKey(ctx())===key&&messageListSignature(captureMessages(ctx()))===stamp)await syncCommitted(id,committedResponse(result,next),stamp);
  else if(chatKey(ctx())===key)await sync({preview:true});
  // Only a persisted review can unlock additional work. Never hold this write
  // queue while waiting for the next request, or run it on check/rewind.
  if(!rewind&&archiveIssue===null&&next.state.tables.X_PHONE_DESK&&onReviewed&&
     sameVisit()&&chatKey(ctx())===key&&ctx().chat===c.chat&&ctx().chatMetadata===c.chatMetadata){
   try{onReviewed({contextKey:key,state:next.state,revision:next.local_revision},input.uid,deferDeskPreparation)}
   catch{notify({status:'本轮已保存，手机更新没有启动。'})}
  }
  const envelope=!rewind&&next.turn_review.decisions.at(-1)?.journeyMail?.envelope;
  return {status:rewind?'rewound':archiveIssue!==null?'tisya-archive-pending':'confirmed',uid:input.uid,revision:next.local_revision,archiveIssue,
   ...(envelope?.gift&&envelope.recipientId!==envelope.ownerId?{reviewedNpcMail:true}:{})};
 }

 function readBookmarks(){
  return readOwnedDatabase((bundle,c,key)=>({contextKey:key,revision:bundle.local_revision??0,entries:clone(bundle.readingBookmarks??[])}));
 }
 function reviewAction(input){return reviewJob('action',input,currentVisit=>enqueueDatabase(async()=>{
  const guard=()=>{if(!currentVisit())fail('REVIEW_STALE','归档操作期间会话或输入已变化');};
  guard();
  assertIdle();const {ctx:c,id,key}=await controller.identity();if(input.contextKey!==key)fail('CHAT_CHANGED','归档窗口所属会话已变化');
  const original=await storage.get(id);if(!original||input.expectedRevision!==(original.local_revision??0))fail('SAVE_CONFLICT','存档已更新，请刷新');
  const messages=captureMessages(c),stamp=messageListSignature(messages),current=warmReviewBase(original,id,messages,stamp)??reconcile(enableTurnReview(original),messages).bundle;
  const staged=applyReviewAction(current,messages,key,input),result=reconcile(staged,messages),next={...result.bundle,local_revision:(original.local_revision??0)+1};
  const confirmEvidence=()=>{guard();if(messageListSignature(captureMessages(ctx()))!==stamp)dropReview();};
  confirmEvidence();
  if(!await storage.commit(id,original.local_revision??0,next,{before:original,guard:confirmEvidence}))fail('SAVE_CONFLICT','另一页面已保存，请刷新');
  guard();
  if(chatKey(ctx())===key&&messageListSignature(captureMessages(ctx()))===stamp)await syncCommitted(id,committedResponse(result,next),stamp);else await sync({preview:true});return {status:'saved',revision:next.local_revision};
 }));}
 async function generateBackfill(input){
  if(!request)fail('REVIEW_MODEL','尚未配置历史提炼接口，可手动填写');
  const snapshot=await listTurnReviews(),database=await readDatabase();
  if(snapshot.contextKey!==input.contextKey||snapshot.revision!==input.expectedRevision||snapshot.backfill?.id!==input.batchId)fail('REVIEW_STALE','补录批次已变化');
  const floor=snapshot.backfill.floors.find(f=>f.id===input.uid);if(floor?.status!=='pending')fail('REVIEW_STALE','本层不再等待提炼');
  const form=backfillForm(database.state,floor),raw=await request('historyImport',JSON.stringify({formContract:'tisya.simple-form/1',task:'historyImport',goal:'仅提炼下列历史正文中所选字段的事实。不执行消耗、转账、奖励或时钟推进。缺乏依据留空。返回含 body、cells、archive 的 reply；保留原段落依据。',forms:form.form,sourceHistory:floor.body}),{signal:input.signal});
  if(typeof raw!=='string'||!raw.trim())fail('REVIEW_MODEL_EMPTY','提炼接口未返回文本；原候选保留');
  return reviewAction({...input,action:'modelBackfill',raw});
 }
 // Re-evaluate the latest visible user turn against the current archive.
 // Keep all text, identities and coordinates out of inspection diagnostics.
 async function previewRecall(){
  return readOwnedDatabase(async(original,c,key,meta)=>{
   const messages=captureMessages(c).map((m,i)=>({...m,hidden:!!c.chat[i]?.extra?.[Symbol.for('ignore')]}));
   const last=messages.findLastIndex(m=>m.role==='user'&&!m.hidden);
   if(last<0)return null;
   const bundle=warmReviewBase(original,meta.chat_uid,messages)??reconcile(enableTurnReview(original),messages).bundle;
   const review=await prepareHistory(bundle,messages.slice(0,last+1),key,historyLimit(),{chat:c.chat,recall:promptEnabled(getSource(),'tisya_material_memory_excerpt')});
   return {...review.recallTrace,contextKey:key,revision:original.local_revision??0};
  });
 }
 async function previewReviewHistory(){return readOwnedDatabase((original,c,key,meta)=>{const messages=captureMessages(c).map((m,i)=>({...m,hidden:!!c.chat[i]?.extra?.[Symbol.for('ignore')]})),bundle=warmReviewBase(original,meta.chat_uid,messages)??reconcile(enableTurnReview(original),messages).bundle;return prepareHistory(bundle,messages,key,historyLimit(),{chat:c.chat});});}
 function clonePeek(view,purpose){
  if(!view)return view;
  if(purpose==='archive-version'||purpose==='phone-presence'){
   if(purpose==='archive-version')displayReads.archiveHeads++;else historyDiagnostics.phonePresence++;
   return {revision:view.revision,contextKey:view.contextKey};
  }
  // An empty preference table cannot request records. A phone without a
  // binding cannot decode an archive. Keep the cached view private, and
  // preserve full isolated snapshots for every configured reader.
  const tables=view.state?.tables;
  if(tables&&(purpose==='extension-turn'&&!Object.keys(tables[EXTENSION_PREFERENCE_TABLE]??{}).length&&!(tables.X_PHONE_DESK&&hasCompanion(view))||
              purpose==='phone-turn'&&!tables.X_PHONE_BINDINGS?.['tisya-phone-current'])){
   historyDiagnostics.emptyTurnReads++;
   return {revision:view.revision,contextKey:view.contextKey,state:{tables:{}}};
  }
  const copy=clone(view);if(view.projectionKey)Object.defineProperty(copy,'projectionKey',{enumerable:false,value:view.projectionKey});return copy;
 }
 const peekEvidence=c=>JSON.stringify([c.chatMetadata?.[NS]??null,phoneProof(c),config.playerBinding()??null,manualReview]);
 // The extension compiler borrows an isolated view of this generation's
 // material. A gate receipt changes the journal, never the selected fields.
 function borrowExtensions(inputs,bundle,key){
  if(!inputs.context.current()||inputs.profile!==account()||key!==chatKey(ctx()))
   fail('PREPARATION_STALE','扩展资料所属会话已变化');
  freshness.extensionBorrows++;
  return clonePeek({state:bundle.state,revision:bundle.local_revision??0,contextKey:key},'extension-turn');
 }
 // Outside the assembly, only a new user floor may follow the verified snapshot.
 async function appendedTurnView(){
  const turn=prepared,warm=turn?.warmed,entry=peekBatch;
  if(!warm||turn.type!=='normal'||turn.accepted||!entry||!controller.generating.has(turn.key))return null;
  const matches=()=>{
   const c=ctx(),chat=c.chat;
   if(!chat||chat.length!==entry.length+1||chat.at(-1)?.is_user!==true)return false;
   const prefix={...c,chat:chat.slice(0,-1)};
   return prepared===turn&&!turn.accepted&&entry===peekBatch&&chat===entry.chat&&entry.key===turn.key&&
    c.chatMetadata===entry.metadata&&c.chatMetadata===warm.metadata&&chatKey(c)===turn.key&&
    c.chatMetadata?.[NS]?.chat_uid===warm.id&&config.read().revision===turn.revision&&
    turnEvidence(prefix)===warm.evidence&&peekEvidence(prefix)===entry.evidence;
  };
  if(!matches())return null;
  const view=await entry.promise;
  if(!view||view.revision!==warm.heads.revision||entry.token!==warm.heads.token)return null;
  const head=await storage.stat(warm.id);
  if(head?.format!=='tisya.workspace-head/1'||head.owner!==warm.id||head.token!==entry.token||head.revision!==view.revision||!matches())return null;
  historyDiagnostics.appendedTurnReads++;
  return view;
 }
 // The pending reply has no committed media of its own. Keep the previous
 // atlas only while both native prefixes and the authoritative head match.
 // This returns no state and is never used by extension/phone or write paths.
 async function pendingMediaHead(){
  const turn=prepared,entry=peekBatch,warm=turn?.warmed;
  if(!turn?.accepted||!warm||!turn.mediaPrefix||!entry?.token||entry.token!==warm.heads.token||!storage.stat)return null;
  const matches=()=>{
   const c=ctx(),chat=c.chat;
   if(prepared!==turn||entry!==peekBatch||!chat||chat!==entry.chat||entry.key!==turn.key||
      chatKey(c)!==turn.key||c.chatMetadata!==entry.metadata||c.chatMetadata!==warm.metadata||
      c.chatMetadata?.[NS]?.chat_uid!==warm.id||config.read().revision!==turn.revision)return false;
   const added=chat.length-entry.length,reply=chat.at(-1);
   if((added!==1&&added!==2)||chat[entry.length]?.is_user!==true)return false;
   if(added===2&&(!reply||reply.is_system||reply.is_user||Number(reply.swipe_id??0)!==0||reply.swipes?.length>1))return false;
   const prior={...c,chat:chat.slice(0,entry.length)};
   return turnEvidence({...c,chat:chat.slice(0,entry.length+1)})===turn.mediaPrefix&&
    turnEvidence(prior)===warm.evidence&&peekEvidence(prior)===entry.evidence;
  };
  if(!matches())return null;
  const head=await Promise.resolve().then(()=>storage.stat(warm.id)).catch(()=>null);
  if(head?.format!=='tisya.workspace-head/1'||head.owner!==warm.id||head.token!==entry.token||
     head.revision!==warm.heads.revision||!matches())return null;
  displayReads.replyMediaHits++;turn.mediaDeferred=true;
  return {revision:head.revision,contextKey:turn.key};
 }
 async function peekMediaHead(){
  const pending=await pendingMediaHead();if(pending)return pending;
  const view=await appendedTurnView();
  if(view)return {revision:view.revision,contextKey:view.contextKey};
  // Refreshing the same visible media does not need another full database
  // clone. This is the exact same evidence used by peekDatabase below.
  const entry=peekBatch,c=ctx();
  if(!entry||entry.length!==c.chat?.length||entry.chat!==c.chat||entry.metadata!==c.chatMetadata||
     entry.key!==chatKey(c)||entry.evidence!==peekEvidence(c))return null;
  const snapshot=await entry.promise;
  if(entry.token&&storage.stat){
   const owner=entry.metadata?.[NS]?.chat_uid,head=await storage.stat(owner);
   if(!head||head.owner!==owner||head.revision!==snapshot?.revision||head.token!==entry.token){
    if(entry===peekBatch)peekBatch=null;
    return null;
   }
  }
  if(!snapshot||entry!==peekBatch||entry.metadata!==ctx().chatMetadata||entry.chat!==ctx().chat||
     entry.key!==chatKey(ctx())||entry.evidence!==peekEvidence(ctx()))return null;
  historyDiagnostics.mediaHeadHits++;
  return {revision:snapshot.revision,contextKey:snapshot.contextKey};
 }
 // Mount and restore may overlap across several message views. Only share
 // the rendered status while its input is live, never a writable database.
 async function readJourneyStatus(project,signal=null,retry=true){
  const c=ctx(),chat=c.chat,metadata=c.chatMetadata,owner=metadata?.[NS]?.chat_uid;
  const key=chatKey(c);
  if(signal&&reviewSettlement){
   try{await reviewSettlement;}catch{return null;}
   const live=ctx();
   if(signal.aborted||live.chat!==chat||live.chatMetadata!==metadata||chatKey(live)!==key)return null;
  }
  const evidence=peekEvidence(c),epoch=journeyEpoch;
  const current=()=>{const live=ctx();return epoch===journeyEpoch&&live.chat===chat&&live.chatMetadata===metadata&&chatKey(live)===key&&peekEvidence(live)===evidence;};
  const readHead=()=>owner&&storage.stat?Promise.resolve().then(()=>storage.stat(owner)).catch(()=>null):null;
  const stale=()=>{
   displayReads.journeyStale++;
   // A commit can finish while the world tab is still mounted. Retry the
   // current version once, never after teardown or into another conversation.
   const live=ctx();
   if(signal&&!signal.aborted&&retry&&chatKey(live)===key&&live.chatMetadata?.[NS]?.chat_uid===owner){
    return readJourneyStatus(project,signal,false);
   }
   return null;
  };
  if(signal?.aborted)return null;
  const head=await readHead();
  if(signal?.aborted)return null;
  if(!current())return stale();
  const token=head?.format==='tisya.workspace-head/1'&&head.owner===owner&&head.token;
  let entry=journeyRead;
  if(token&&entry?.token===token&&entry.revision===head.revision&&entry.chat===chat&&entry.metadata===metadata&&entry.evidence===evidence&&entry.project===project){
   displayReads.journeyShared++;
  }else{
   displayReads.journeyReads++;
   entry={token,revision:head?.revision,chat,metadata,evidence,project};
   entry.task=Promise.resolve().then(()=>readDatabase()).then(project).catch(error=>{displayReads.journeyErrors++;throw error;}).finally(()=>{
    if(journeyRead===entry)journeyRead=null;
   });
   journeyRead=entry;
  }
  const value=await entry.task;
  if(signal?.aborted)return null;
  const latestHead=token?await readHead():null;
  if(signal?.aborted)return null;
  if(!current()||token&&(latestHead?.token!==token||latestHead?.revision!==head.revision))return stale();
  return value;
 }
 async function peekDatabase(purpose){
  if((purpose==='archive-version'||purpose==='phone-presence')&&storage.stat){
   // Automatic links need only the authoritative revision. History still
   // reads and verifies its own source, inverse patches and message identity.
   const c=ctx(),key=chatKey(c),meta=c.chatMetadata?.[NS],owner=meta?.chat_uid;
   if(!owner||meta.owner_chat_key!==key)return null;
   const evidence=peekEvidence(c),head=await Promise.resolve().then(()=>storage.stat(owner)).catch(()=>null);
   if(chatKey(ctx())!==key||peekEvidence(ctx())!==evidence)fail('CHAT_CHANGED','读取存档版本期间会话或历史已变化');
   if(head?.format==='tisya.workspace-head/1'&&head.owner===owner&&head.token&&Number.isSafeInteger(head.revision)&&head.revision>=0){
    return clonePeek({revision:head.revision,contextKey:key},purpose);
   }
  }
  if(purpose==='extension-turn'){
   const view=await appendedTurnView();
   if(view)return clonePeek(view,purpose);
  }
  const c=ctx(),metadata=c.chatMetadata,chat=c.chat,key=chatKey(c),evidence=peekEvidence(c);
  if(peekBatch&&peekBatch.key===key&&peekBatch.metadata===metadata&&peekBatch.chat===chat&&peekBatch.evidence===evidence)return clonePeek(await peekBatch.promise,purpose);
  const entry={key,metadata,chat,evidence,length:chat?.length};
  entry.promise=Promise.resolve().then(()=>readOwnedDatabase(async(bundle,_c,key,meta,_restored,headRead)=>{
   const head=await headRead?.catch(()=>null),revision=bundle.local_revision??0;
   if(head?.format==='tisya.workspace-head/1'&&head.owner===meta.chat_uid&&head.revision===revision)entry.token=head.token;
   // A compact restore belongs exclusively to this read. This entry stays
   // private, and clonePeek still isolates every caller requesting state.
   const owned=_restored?.bundle===bundle&&bundle.workspace_short==='tisya.runtime-workspace/1';
   return {state:owned?bundle.state:clone(bundle.state),revision,contextKey:key};
  },{needsJournal:false}));peekBatch=entry;
  try{return clonePeek(await entry.promise,purpose);}catch(error){if(peekBatch===entry)peekBatch=null;throw error;}
 }
 // Reconciliation can remove a detached binding from bundle.state. Its saved
 // initialization patch remains evidence that this is not a fresh phone.
 function phoneInitializationEdits(bundle,key,origins){
  return (bundle.manual_edits??[]).filter(edit=>(edit.patch??[]).some(patch=>{
   if(patch.op!=='set'||patch.path?.[0]!=='tables'||patch.path[1]!=='X_PHONE_BINDINGS')return false;
   const row=patch.path.length===2?patch.value?.['tisya-phone-current']:patch.path.length===3&&patch.path[2]==='tisya-phone-current'?patch.value:null;
   const owner=row?.values?.context_key;return typeof owner==='string'&&(owner===key||origins.includes(owner));
  }));
 }
 function databaseView(bundle,messages,proof,projection=null,takeState=false){
  const current=projection?.bundle??bundle,key=proof.contextKey,allowedOriginContextKeys=proof.allowedOriginContextKeys;
  const seenOrigins=new Set(),hasPhone=!!current.state.tables?.X_PHONE_BINDINGS?.['tisya-phone-current'];
  const phoneInitializationSources=phoneInitializationEdits(bundle,key,allowedOriginContextKeys).flatMap(edit=>{const messageUid=edit.after_uid??edit.anchor_chain?.at(-1)?.uid;if(!messageUid||seenOrigins.has(messageUid))return [];seenOrigins.add(messageUid);return [{messageUid,index:(messages??[]).findIndex(m=>m.uid===messageUid),...(!hasPhone?phoneOriginStatus(edit,messages):{})}];});
  const view={state:takeState?current.state:clone(current.state),revision:bundle.local_revision??0,contextKey:key,allowedOriginContextKeys,phoneDetached:!current.state.tables?.X_PHONE_BINDINGS?.['tisya-phone-current']&&(!!bundle.state.tables?.X_PHONE_BINDINGS?.['tisya-phone-current']||phoneInitializationEdits(bundle,key,allowedOriginContextKeys).length>0),phoneBootstrapHydration:clone(projection?.phone_bootstrap_hydration??[]),phoneInitializationSources,phoneActionReservations:clone(bundle.phone_action_reservations??{})};
  let saves=0,detached=0;
  for(const edit of bundle.manual_edits??[])if(edit.uid?.startsWith('database:extension-sources:')){
   saves++;
   if(!current.state.runtime?.receipts?.[edit.uid.slice('database:'.length)])detached++;
  }
  view.sourceSaves={saves,detached};
  // The phone adapter may reuse its decoded archive only for this exact
  // projection. A deleted/edited message can change the derived state before
  // the authoritative revision advances, so revision alone is not sufficient.
  if(projection&&messages)Object.defineProperty(view,'projectionKey',{enumerable:false,value:JSON.stringify([view.revision,messages,proof])});
  return view;
 }
 // Parallel widgets receive the same in-flight storage snapshot. Share
 // the private projection only while that exact bundle and native evidence
 // are being processed. An unshared projection is already a private copy.
 // Shared and restored views must stay isolated from every client.
 const viewReads=new WeakMap();
 function projectDatabase(id,bundle,messages,proof){
  const binding=config.playerBinding(),scope=bundle.journal?.scope??bundle.state.runtime?.scope;
  const key=JSON.stringify([id,bundle.local_revision,messages,proof,binding,scope]);
  const pending=viewReads.get(bundle);
  if(pending?.key===key){sharedDatabaseViews++;pending.shared=true;return pending;}
  const entry={key,shared:false,task:projectFinal(id,bundle,messages,scope,proof,binding).finally(()=>{
   if(viewReads.get(bundle)===entry)viewReads.delete(bundle);
  })};
  viewReads.set(bundle,entry);return entry;
 }
 async function readCurrentView(render,{verifiedRead=false}={}){return readOwnedDatabase(async(bundle,c,key,meta,restored,headRead)=>{
  const messages=(c.chat??[]).every(m=>m.extra?.[NS]?.uid)?captureMessages(c):null,proof=phoneProof(c);if(!messages)return render(bundle,null,proof,null,false,headRead);
  // Short views are never put in warmProjection. Their fresh state is
  // already isolated and can be handed to this one database client.
  if(restored)return render(bundle,messages,proof,restored,restored.bundle===bundle&&bundle.workspace_short==='tisya.runtime-workspace/1',headRead);
  const entry=projectDatabase(meta.chat_uid,bundle,messages,proof),projected=await entry.task;
  return render(bundle,messages,proof,projected,!entry.shared,headRead);
 },{needsJournal:false,protectPhone:true,verifiedRead});}

 async function readDatabase(){return readCurrentView(databaseView);}
 // Select only the data needed for a read-only surface. Never return a
 // borrowed row or an unverified warm workspace to the caller.
 const recordScopes=new WeakMap();
 function readPanelFacts(select){
  return readCurrentView(async(bundle,messages,proof,projection,takeState,headRead)=>{
   const state=(projection?.bundle??bundle).state;
   const snapshot={state,contextKey:proof.contextKey,revision:bundle.local_revision??0};
   recordScopes.set(snapshot,projection?.bundle?.journal?.scope??bundle.journal?.scope);
   const head=projectionHeads.get(bundle)??await headRead;
   changeFeed.mark(snapshot,head,messages&&messageListSignature(messages));
   return select(snapshot);
  },{verifiedRead:true});
 }
 const archiveContext=()=>{
  const c=ctx(),id=c.chatMetadata?.[NS]?.chat_uid,key=chatKey(c);
  return id&&key?JSON.stringify([id,key]):null;
 };
 // Only the synchronous variable selector borrows the two states. No
 // author snapshot, bookmark text or write capability leaves the host.
 function readHistoricalFacts(locator,select){
  return readOwnedDatabase(async(bundle,c,key,meta,_restored,_headRead,head)=>{
   const messages=captureMessages(c);
   const past=archiveMoment(bundle,messages,locator,key);
   if(!past)return null;
   const index=messages.findIndex(m=>m.uid===past.point.uid);
   if(index<0||c.chat[index].mes!==messages[index].text)return null;
   const rows=select({state:bundle.state,past});
   if(head&&storage.stat){
    const end=await storage.stat(meta.chat_uid);
    if(!end||head.token!==end.token||head.revision!==end.revision)return null;
   }
   if(ctx().chat?.[index]?.mes!==messages[index].text)return null;
   return rows;
  },{verifiedRead:true});
 }
 const workspace=createWorkspaceDispatcher({onError,capture:()=>{
  const c=ctx(),key=chatKey(c),chat=c.chat,meta=c.chatMetadata,integrity=meta?.integrity;
  return ()=>{const now=ctx();return chatKey(now)===key&&now.chat===chat&&now.chatMetadata===meta&&meta?.integrity===integrity;};
 }});
 // The browser binds the existing assembler once. Library users without an
 // assembler can still use explicit read-only definition views.
 const changeFeed=createWorkspaceChanges(),fields=new Set();
 let bound=false,peers=null,observed=null;
 const delivery={externalChecks:0,externalChanges:0,externalErrors:0,panelSkips:0,projectionErrors:0};
 function registerWorkshop(service){
  workspace.register('workshop',async current=>{
   const c=ctx(),id=c.chatMetadata?.[NS]?.chat_uid;
   if(onBookSkin&&current())await refreshBookPresentation();
   if(!current())return;
   let start=peers?await workspaceHeads(id):null;
   for(let pass=0;current();pass++){
    await service.refresh({current,summary:false});
    if(!current()||!start)return;
    // A peer may have signalled before the initial baseline existed.
    const end=await workspaceHeads(id);
    if(!current()||!end)return;
    if(start.story===end.story&&start.global===end.global){observed=end;return;}
    if(pass>=2)fail('WORKSPACE_STALE','工作区装配期间存档持续改变，请稍后重试');
    start=end;
   }
  });
  bound=true;
 }
 async function workspaceHeads(id){
  if(!projectionStorage.stat)return null;
  const [story,global]=await Promise.all([id&&storage.stat?.(id),projectionStorage.stat(GLOBAL_PREFERENCE_CONTEXT)]);
  return {id,story:story?.token??null,global:global?.token??null};
 }
 // Focus covers suspended tabs, missed signals and direct backup replacement.
 // A remote notification never carries editable data or forces a write.
 async function refreshExternal(){
  const c=ctx(),id=c.chatMetadata?.[NS]?.chat_uid,current=controller.captureVisit();
  if(!bound||!observed||id!==observed.id)return false;
  const prior=observed;
  delivery.externalChecks++;
  try{
   const next=await workspaceHeads(id);
   if(!current()||!next||observed!==prior||next.story===prior.story&&next.global===prior.global)return false;
   if(id&&!next.story)fail('ENGINE_STATE_MISSING','存档暂时无法读取，请检查本地数据');
   cancelNextTurn();changeFeed.reset();
   if(!await restoreWorkspace({force:true})||!current())return false;
   peekBatch=null;warmProjection=null;preparedTurn=null;journeyRead=null;worldRead=null;journeyEpoch++;
   delivery.externalChanges++;
   wakeFields();
   dispatchViews({external:true},id,null);
   return true;
  }catch(error){delivery.externalErrors++;throw error;}
 }
 function watchWorkspace(win){
  peers?.dispose();
  const active=peers=watchWorkspaceChanges(win,refreshExternal,onError);
  return ()=>{active.dispose();if(active===peers)peers=null;};
 }
 // A renderer cannot turn a committed operation into an apparent failure.
 function dispatchViews(receipt,id,delta){
  const rejected=()=>{delivery.projectionErrors++;};
  for(const listener of listeners){
   try{const job=listener(receipt,id,delta);if(job?.then)Promise.resolve(job).catch(rejected);}
   catch{rejected();}
  }
 }
 function wakeFields(){
  for(const pipeline of queries)try{pipeline.reset();}catch{delivery.projectionErrors++;}
  for(const view of fields)try{view.wake();}catch{delivery.projectionErrors++;view.close();}
 }
 function clearFields(){
  for(const view of fields)view.close();
  for(const close of programs)close();
  serviceLanes=createSerialQueue();
  defaultFlights=createToolFlights();
  observed=null;changeFeed.reset();
 }
 // Bindings, selectors and access checks are trusted host functions. The
 // consumer receives selected scalar values, never the borrowed state.
 async function openFields({current:allowed,permit,...spec}){
  const live=controller.captureVisit(),owner=archiveContext();
  if(!owner||typeof allowed!=='function'||typeof permit!=='function')fail('DERIVED_UNBOUND','请先绑定有效的字段访问范围');
  let closed=false,pending=null,mark=null,subscriptions=0,cancel=null;
  function current(){
   try{return !closed&&live()&&owner===archiveContext()&&allowed()===true;}catch{return false;}
  }
  const graph=createMatrixFields({...spec,current,permit});
  const selectFields=bindingSelector(spec.bindings);
  function guard(){if(!current()){close();fail('DERIVED_STALE','字段访问范围已变化');}}
  function close(){
   if(closed)return;
   closed=true;cancel?.();fields.delete(view);graph.dispose();mark=null;
  }
  async function refresh(){
   guard();
   if(!pending)pending=selectFields(snapshot=>{
    guard();
    const delta=changeFeed.since(mark,snapshot);
    const result=graph.refresh(snapshot,delta);
    guard();mark=changeFeed.cursor(snapshot);
    return result;
   }).finally(()=>{pending=null;});
   const result=await pending;guard();
   if(!result)fail('DERIVED_UNBOUND','字段来源不可用');
   return result;
  }
  function wake(){
   if(!current()){close();return;}
   if(!subscriptions)return;
   cancel=workspace.render(view,async valid=>{
    if(!valid()||!current())return;
    if(pending)await pending;
    if(valid()&&current())await refresh();
   });
  }
  const view={wake,close,report:()=>graph.report()};fields.add(view);
  try{await refresh();}catch(error){close();throw error;}
  return Object.freeze({
   refresh,close,report:()=>graph.report(),
   async read(key){await refresh();guard();return graph.read(key);},
   async next(){await refresh();guard();return graph.next();},
   subscribe(keys,listener){
    guard();const off=graph.subscribe(keys,listener);subscriptions++;
    let active=true;
    return ()=>{if(!active)return;active=false;subscriptions--;off();};
   }
  });
 }
 function totals(services){
  const sum={services:services.size};
  for(const service of services)for(const [key,n]of Object.entries(service.report()))
   if(Number.isSafeInteger(n))sum[key]=(sum[key]??0)+n;
  return sum;
 }
 function dispatchReport(){
  const report={...workspace.report(),...freshness,...delivery,...changeFeed.report(),views:fields.size,formulaDraws:{...drawStats},duration:totals(durations),queries:totals(queries),terms:{...termCounts},work:{...workStats,programs:programs.size}};
  report.work.stage=servicePending?'collecting':serviceStage;
  report.worldbookProgram={...bookReport};
  report.bookTables=booksWorkspace.report();
  report.context={...contextRecorder.reuseReport(),contexts:report.contexts,checks:report.contextChecks,joined:report.contextJoined,
   reads:report.contextReads,shared:report.contextShared,writes:report.writes,writing:report.writing,
   ...Object.fromEntries(['replyRuns','replyJoined','reviewRuns','reviewJoined','replyFailed','reviewFailed','sourceRejected','gateCommits','gateConflicts','extensionBorrows','macroPlans','macroPlanHits','promptPlanHits','promptCompiles','bookReads','templateMerges'].map(k=>[k,report[k]]))};
  for(const key of ['initialized','evaluated','changed','scheduled','notified','deliveryErrors','fullReads','sourceReads','failed']){
   report['derived_'+key]=0;
   for(const view of fields)report['derived_'+key]+=view.report()[key]??0;
  }
  return report;
 }
 function affectsSettings(delta){
  const hit=row=>row.tableId===WORLDLINE_TABLE&&row.recordId===WORLDLINE_RECORD;
  return !delta?.complete||delta.fields.some(hit)||delta.records.some(hit);
 }
 let installedOwner;
 function restoreWorkspace(options={}){
  if(!bound)return Promise.resolve(true);
  return workspace.restore('workshop',{force:options.force||installedOwner!==archiveContext()});
 }
 const selectWorkspace=workspace.reader(readPanelFacts);
 const booksWorkspace=createBookWorkspace({
  skin:onBookSkin,onError,settled:committedInputs,
  capture(){
   const visit=controller.captureVisit(),settings=config.read(),owner=archiveContext(),profile=account();
   return {settings,scope:[owner,profile],key:JSON.stringify([owner,profile,settings.revision]),valid:()=>visit()&&owner===archiveContext()&&
    profile===account()&&settings.revision===config.read().revision&&!config.pending()};
  },
  async select(fn,views){
   if(archiveContext())return selectWorkspace(snapshot=>fn({...snapshot,journal:{scope:recordScopes.get(snapshot)}},changeFeed.cursor(snapshot)));
   // A new, unbound chat can preview the selected book before any save
   // exists. Borrow only its registered columns, never another chat's rows.
   const schema={};
   if(views.size)for(const t of (await catalog()).tables)if(views.has(t.id))schema[t.id]=t;
   return fn({state:{runtime:{},tables:{},schema},contextKey:null,revision:0});
  },
  load(settings,preview){
   const local={...settings,builtinBooks:ctx().extensionSettings.tisya_builtin_books?.books};
   if(!preview)return referenceSources(local);
   const refs=new Set(settings.story.referenceBooks??[]);refs.add(preview.name);
   local.story={...settings.story,referenceBooks:[...refs]};
   return referenceSources(local,name=>name===preview.name?preview.book:ctx().loadWorldInfo(name));
  },
  definitions:async onProjectionHead=>account()&&macroStory()?
   readDefinitions(await globalPreferences.read({onProjectionHead}),account(),macroStory()):null,
  async projectObjects({program,snapshot,guard,mark,globalToken},requests){
   const id=macroStory(),owner=account(),basis=editorContext.evidence();
   const stale=()=>fail('BOOK_STALE','对象来源或当前故事已变化，请重试。');
   if(!id||!owner||!mark?.token||snapshot.state.runtime?.scope?.owner_ref!==owner)stale();
   const current=()=>{guard();return id===macroStory()&&owner===account();};
   // This capability only projects values. It cannot draw, settle a
   // state or write an edition. Verify both heads before releasing data.
   const values=await readObjectValues(program,requests,{snapshot,current,queries:recordQueries,playerBinding:config.activeBinding()});
   const end=await turnHeads(id);
   if(!current()||end.token!==mark.token||end.global!==globalToken||basis!==editorContext.evidence()||preferenceWrites.size)stale();
   return values;
  },
  write:(input,program,guard)=>enqueueDatabase(()=>commitDatabaseNow(input,false,guard,null,null,null,null,null,program))
 });
 async function refreshBookPresentation(){
  try{await booksWorkspace.api.refresh();}
  catch(error){if(!['BOOK_STALE','CHAT_CHANGED','PREPARATION_STALE'].includes(error.code))onError(error);}
 }
 async function macroSelection(fn){
  if(!config.read().story.referenceBooks?.length)return editorContext.select(fn);
  const program=await booksWorkspace.live();
  return editorContext.select((snapshot,mark)=>{
   if(program)preflightWorldbooks(program,snapshot);
   return fn(tableProjection(snapshot,program?.tables),mark);
  });
 }
 function projectConditions(snapshot,refs){
  const service=typeof conditionService==='function'?conditionService():conditionService;
  return service?.projectConditions?.(snapshot,refs)??(refs?new Map():[]);
 }
 const editorContext={
  account,story:macroStory,visit:()=>controller.captureVisit(),settled:committedInputs,
  evidence:()=>JSON.stringify([archiveContext(),config.read().revision,messageListSignature(captureMessages(ctx()))]),
  heads:turnHeads,assertIdle,
  select:fn=>selectWorkspace(snapshot=>fn({...snapshot,journal:{scope:recordScopes.get(snapshot)}},changeFeed.cursor(snapshot)))
 };
 const objectTypes=createObjectTypeService({...editorContext,
  async saveChanges({changes,guard,token,owner,signature}){
   // Only this private owner may create or remove type rows. The graph
   // checks the exact read head again before admitting the atomic patch.
   const job=bindProgram({
    id:'objects.types',version:'1',parameters:{},bindings:{},current:guard,permit:()=>false,
    tasks:[{id:'classify',owner:'OBJECT_TYPES',run:()=>({records:[{kind:'check',code:'TYPE_ROWS',count:changes.length}]})}]
   },null,null,(snapshot,proof)=>!proof.replay&&token===proof.storyToken&&
    snapshot.state.runtime?.scope?.owner_ref===owner,null,changes);
   try{await job.run({intentRef:crypto.randomUUID(),input:{signature}});}
   finally{job.close();}
  }
 });
 const recordMacros=createRecordMacroService({
  ...editorContext,select:macroSelection,projectConditions,messages:()=>captureMessages(ctx()),
  settled:async()=>{await objectTypes.wait();await committedInputs();},
  player:()=>config.activeBinding(),queries:recordQueries,
  preferences:{read:globalPreferences.read,commit:writePreferences},
  openCommand:({verifySource,...definition},origin)=>bindProgram(definition,null,null,(snapshot,proof)=>
   origin.unchanged()&&origin.token===proof.token&&(proof.replay||origin.storyToken===proof.storyToken)&&verifySource(snapshot,proof))
 });
 const influences=createInfluenceReader(selectWorkspace,archiveContext,restoreWorkspace,changeFeed);
 function adoptInfluences(rules,{program,current,storyContextKey}){
  if(!current()||storyContextKey!=null&&storyContextKey!==chatKey(ctx()))return false;
  for(const pipeline of queries)pipeline.reset();
  installedOwner=archiveContext();
  return influences.adopt(rules,program);
 }
 // Trusted tasks receive just their parameter slice. The replay identity
 // belongs to the occurrence, never to the current balance or last writer.
 const programs=new Set(),durations=new Set(),queries=new Set(),termCounts={resolved:0,failed:0,merged:0},drawStats={drawn:0,reused:0,pending:0,failed:0};
 const workStats={runs:0,replays:0,rejected:0,committed:0,unknown:0,peak:0,started:0,skipped:0,proposals:0,fields:0,records:0,
  waves:0,merged:0,calls:0,computed:0,shared:0,graphs:0,evaluated:0,evaluationHits:0,scores:0,scoreHits:0,timeouts:0,steps:0,applied:0,acquired:0,entered:0,left:0};
 let serviceStage='empty',servicePending=0;
 // A vocabulary is already restricted to its owner's domain, point in
 // history, and purpose. Labels never become database coordinates.
 function namesFor(terms,names,mode,within=null,source=null){
  try{
   workContract.check(Array.isArray(names)&&new Set(names).size===names.length,'TERM_REQUEST');
   for(const name of names)workContract.check(workContract.reference(name),'TERM_REQUEST');
   if(!names.length)return {keys:new Map(),unique:[],verify(){},display:()=>Object.freeze({})};
   let keys;
   if(source)keys=new Map(names.map(name=>[name,source.keys.get(name)]));
   else{
    const {ids,positions}=terms.select(names,{within,action:mode});
    keys=new Map(names.map((name,i)=>[name,ids[positions[i]]]));
    termCounts.resolved+=keys.size;termCounts.merged+=keys.size-ids.length;
   }
   const unique=[...new Set(keys.values())];
   const verify=()=>{
    for(const [name,id]of keys)workContract.check(terms.requireId(name,within,mode)===id,'TERM_STALE');
   };
   const display=values=>Object.freeze(Object.fromEntries([...keys].map(([name,id])=>[name,values[id]])));
   return {keys,unique,verify,display};
  }catch(error){termCounts.failed++;throw error;}
 }
 // Capture the same immutable addresses as the dispatch pipeline. A
 // previously opened reader must lose access as soon as a package leaves.
 function bindingSelector(bindings){
  const dlc=Object.values(bindings??{}).filter(b=>bookTableId(b?.tableId))
   .map(({tableId,field})=>({tableId,field}));
  if(!dlc.length)return selectWorkspace;
  return async select=>{
   const revision=config.read().revision;
   const program=await booksWorkspace.live();
   return selectWorkspace(snapshot=>{
    if(!program||config.pending()||config.read().revision!==revision||
     !dlc.every(a=>program.tables.get(a.tableId)?.fields.some(f=>f.key===a.field)))
     fail('BOOK_ACCESS','此表或字段已从当前工作区卸载。');
    preflightWorldbooks(program,snapshot);
    return select(snapshot);
   });
  };
 }
 // A directory is a visit-scoped handle to definitions only. Every
 // consumer still has its own guards, permission map and query lifetime.
 const directories=new WeakMap();
 let serviceLanes=createSerialQueue(),defaultFlights=createToolFlights();
 function registerDirectory({tools,parameters=[]}={}){
  const providers=createServiceTools(tools,parameters);
  const registry=Object.freeze({...serviceIndex(providers).api,forms:serviceRegistry.forms});
  directories.set(registry,{providers,live:controller.captureVisit(),flights:createToolFlights()});
  return registry;
 }
 function toolsFor({registry,tools}){
  if(registry===undefined)return createServiceTools(tools);
  const entry=directories.get(registry);
  workContract.check(tools===undefined&&entry?.live(),'SERVICE_DEFINITION');
  return entry.providers;
 }
 function openQueries(options){
  const settings=options.services===true||options.registry!==undefined?{...options,tools:toolsFor(options),
   flights:directories.get(options.registry)?.flights??defaultFlights}:options;
  return bindQueries(settings,bindingSelector(options.bindings));
 }
 // Use the normal query queue with a private selector over the already
 // reviewed snapshot. Never reopen a different candidate mid-request.
 function recordQueries(options,snapshot,projectCell){
  return bindQueries(options,async select=>{await Promise.resolve();return select(snapshot);},projectCell);
 }
 function bindQueries({current,terms,...options},select=selectWorkspace,projectCell=null){
  const context=archiveContext(),live=controller.captureVisit();
  if(!context||typeof current!=='function')fail('WORK_SOURCE','请先绑定当前工作区');
  const pipeline=createWorkspaceQueries({...options,select,current:()=>live()&&
   archiveContext()===context&&current()===true},projectCell);
  queries.add(pipeline);
  function close(){programs.delete(close);queries.delete(pipeline);pipeline.close();}
  function bind(owner){
   const view=pipeline.bind(owner);
   if(!terms)return view;
   async function readTerms(names,{within=null,signal}={}){
    const mapped=namesFor(terms,names,'read',within);
    const result=await view.read(mapped.unique,{signal});
    mapped.verify();
    return structuredClone(mapped.display(result));
   }
   return Object.freeze({...view,readTerms});
  }
  programs.add(close);
  return Object.freeze({bind,reset:pipeline.reset,report:pipeline.report,close});
 }
 // The same registered host owns every write. Service groups may select
 // a subset of the graph, internal command and duration plans stay sealed.
 function openServices({evolution,tasks=[],modules=[],...config}){
  workContract.check(Array.isArray(tasks)&&Array.isArray(modules));
  const tools=toolsFor(config),directory=serviceIndex(tools);
  const {bound,refs}=directory.bindParameters(config.parameters);
  const standalone=tasks.map(t=>normalizeFields(workForms.task,t));
  const slots=evolution===undefined?[]:evolutionDeclarations(evolution);
  const expanded=modules.length?compileServiceModules(modules,directory,[...standalone,...slots].map(t=>t.id)):null;
  const groups=expanded?.groups;
  if(expanded){
   for(const t of [...standalone,...slots])if(Object.hasOwn(t,'needs'))t.needs=expanded.resolveNeeds(t.needs);
   slots.push(...expanded.slots);
  }
  const plan=slots.length?compileEvolutionSlots(slots,config.terms?workContract.reference:workContract.name):null;
  standalone.push(...(plan?.tasks??[]));
  const signature=expanded||refs.length?digest([plan?.signature??null,expanded?.signature??null,refs]):plan?.signature??null;
  return bindNamedWork({...config,tools,parameters:bound,tasks:[...standalone,...(expanded?.tasks??[])]},
   {tasks:plan?.tasks??[],groups,signature,route:plan?.route,clocks:new Set(slots.filter(s=>s.clock).map(s=>s.clock.at))});
 }
 function openWork(config){return bindNamedWork(config);}
 function bindNamedWork(config,services){
  const {terms,within=null}=config;
  if(!terms)return bindProgram(config,null,null,null,null,null,services);
  // Resolve the union once per action. A task sees only its declared
  // slice. Every authorization boundary still checks the live vocabulary.
  const modes={reads:'read',initial:'read',writes:'write',settles:'write'};
  const sources={read:new Set(),write:new Set()};
  for(const task of config.tasks)for(const [role,mode] of Object.entries(modes))if(task[role]){
   workContract.check(Array.isArray(task[role]),'TERM_REQUEST');
   for(const name of task[role])sources[mode].add(name);
  }
  for(const mode of Object.keys(sources))sources[mode]=namesFor(terms,[...sources[mode]],mode,within);
  const slotSet=new Set(services?.tasks),slotNames=new Map(),clockRefs=new Map();
  const tasks=config.tasks.map(t=>{
   const fields={};
   for(const [key,mode] of Object.entries(modes)){
    if(!t[key])continue;
    const mapped=fields[key]=namesFor(terms,t[key],mode,within,sources[mode]);
    if(key==='writes'||key==='settles')workContract.check(mapped.unique.length===t[key].length,'WORK_DUPLICATE_BINDING');
    if(slotSet.has(t))for(const [alias,key] of mapped.keys){
     // A read-only clock may have several spellings. A cursor or an
     // output must still own a separate coordinate, even through aliases.
     if(services.clocks.has(alias)){
      workContract.check(!slotNames.has(key),'WORK_DUPLICATE_BINDING');
      oncePerKey(clockRefs,key,()=>new Set()).add(alias);
      continue;
     }
     workContract.check(!clockRefs.has(key)&&(!slotNames.has(key)||slotNames.get(key)===alias),'WORK_DUPLICATE_BINDING');
     slotNames.set(key,alias);
    }
   }
   function input(args){
    for(const map of Object.values(fields))map.verify();
    return Object.freeze({...args,values:fields.reads?.display(args.values)??args.values});
   }
   const when=t.when,run=t.run;
   workContract.check(typeof run==='function'&&(when===undefined||typeof when==='function'));
   return {...t,...Object.fromEntries(Object.entries(fields).map(([k,m])=>[k,m.unique])),
    when:args=>when===undefined?true:when(input(args)),
    async run(args){
     const result=await run(input(args));
     if(!result?.changes)return result;
     workContract.check(workContract.plain(result.changes),'WORK_WRITE');
     const changes=Object.fromEntries(Object.entries(result.changes).map(([name,value])=>{
      workContract.check(fields.writes?.keys.has(name),'WORK_WRITE');
      return [fields.writes.keys.get(name),value];
     }));
     return {...result,changes};
    }};
  });
  if(clockRefs.size){
   // Route before opening the database. Only clocks bound and verified
   // above can be selected, never an arbitrary field in the vocabulary.
   const route=services.route;
   function references(names){
    const ids=new Set();
    for(const name of names){
     let id=sources.read.keys.get(name);
     if(!id){
      try{id=terms.requireId(name,within,'read');}
      catch(error){if(error?.code!=='TERM_UNAVAILABLE')throw error;}
     }
     if(clockRefs.has(name)){
      workContract.check(!id||id===name,'TERM_AMBIGUOUS');
      id=name;
     }
     if(clockRefs.has(id))ids.add(id);
    }
    const refs=new Set();
    for(const id of ids)for(const ref of clockRefs.get(id))refs.add(ref);
    return refs;
   }
   services={...services,route:trigger=>route(trigger,references)};
  }
  // Revalidate all names at the authorization barriers, never per pair of
  // tasks. Inside the graph, priority and dependencies use canonical keys.
  return bindProgram({...config,tasks},null,()=>{sources.read.verify();sources.write.verify();},null,null,null,services);
 }
 function bindProgram({id,version,parameters,bindings,tasks,current,permit,limit=4,signal,tools,timeoutMs},boundary,verifyTerms,verifyCommand,automatic,typeChanges,services){
  const owner=archiveContext(),live=controller.captureVisit(),abort=new AbortController();
  const check=(ok,code='WORK_DEFINITION')=>{if(!ok)fail(code,'工作区任务的登记、权限或依据已变化');};
  const {name,plain}=workContract;
  check(owner&&name(id)&&typeof version==='string'&&version.trim()&&typeof current==='function'&&typeof permit==='function');
  check(plain(parameters)&&plain(bindings)&&Array.isArray(tasks));
  tools=createServiceTools(tools);
  const directory=serviceIndex(tools);
  tasks=canonicalUses(tasks,directory);
  const addresses=new Map(),used=new Set(),grants=new Map();
  for(const key of Object.keys(parameters)){
   const binding=bindings[key];
   check(Object.hasOwn(bindings,key)&&plain(binding));
   const {tableId,recordId,field,optional=false}=binding;
   check(tableId!==TYPE_TABLE,'WORK_ACCESS');
   check([tableId,recordId,field].every(k=>typeof k==='string'&&k.trim()&&!Object.hasOwn(Object.prototype,k)));
   check(typeof optional==='boolean'&&Object.keys(binding).every(k=>['tableId','recordId','field','optional'].includes(k)));
   const coordinate=JSON.stringify([tableId,recordId,field]);
   check(!used.has(coordinate),'WORK_DUPLICATE_BINDING');
   used.add(coordinate);
   addresses.set(key,{tableId,recordId,field,optional});
  }
  check(Object.keys(bindings).length===addresses.size);
  const declarations=tasks.map(t=>{
   check(plain(t));
   const claims=[];
   for(const mode of ['read','write'])for(const key of t[mode+'s']??[])claims.push([t.owner,key,mode]);
   for(const key of t.settles??[])claims.push([t.owner,key,'write']);
   for(const key of t.uses??[])claims.push([t.owner,key,'tool']);
   grants.set(t.id,claims);
   const {run,when,...declaration}=t;
   return declaration;
  });
  const program=digest([id,version,Object.fromEntries(addresses),declarations,...(services?['services',services.signature]:[])]);
  const cancelled=signal?AbortSignal.any([signal,abort.signal]):abort.signal;
  function guard(){
   check(!cancelled.aborted,'WORK_CANCELLED');
   check(live()&&archiveContext()===owner&&current()===true,'WORK_STALE');
  }
  function checkTask(task){
   guard();
   if(task){
    for(const grant of grants.get(task.id))check(permit(...grant)===true,'WORK_ACCESS');
    guard();
   }
  }

  function diagnose(row){
   workStats.runs++;
   if(row.stage.endsWith('-failed'))workStats.rejected++;
   if(row.stage==='replay')workStats.replays++;
   if(row.stage==='committed')workStats.committed++;
   workStats.peak=Math.max(workStats.peak,row.peak);
   for(const key of ['started','skipped','unknown','proposals','fields','records','waves','merged','calls','computed','shared','graphs','evaluated','evaluationHits','scores','scoreHits','timeouts'])workStats[key]+=row[key];
  }
  async function open({intentRef,input,keys,admitted}){
   const claims=[...new Map(admitted.flatMap(k=>grants.get(k)).map(g=>[JSON.stringify(g),g])).values()];
   function authorize(){
    guard();verifyTerms?.();
    for(const grant of claims)check(permit(...grant)===true,'WORK_ACCESS');
    guard();
   }
   // Only the host-created active turn reaches this private path.
   // Public work and panel calls still require an idle host.
   const phase=automatic?.verify??assertIdle;
   authorize();phase();
   await committedInputs();
   if(bound){
    await restoreWorkspace();
    if(peers)await refreshExternal();
   }
   authorize();phase();
   const c=ctx(),metadata=c.chatMetadata[NS],uid=metadata.chat_uid,key=chatKey(c);
   check(metadata.enabled===true&&metadata.owner_chat_key===key,'WORK_STALE');
   const stamp=messageListSignature(captureMessages(c));
   const settings=config.read().revision;
   function verify(){
    authorize();automatic?.verify();
    check(ctx().chatMetadata?.[NS]===metadata&&metadata.enabled===true&&config.read().revision===settings&&
      !config.pending()&&!preferenceWrites.size&&
      stamp===messageListSignature(captureMessages(ctx())),'WORK_STALE');
   }
   let dependency;
   const bundle=await readForProjection(uid,{dependencyKey:GLOBAL_PREFERENCE_CONTEXT,onDependency:value=>{dependency=value;}});
   verify();
   const head=projectionHeads.get(bundle);
   check(bundle&&head?.token&&dependency,'WORK_SOURCE');
   if(bound&&observed?.id===uid)check(observed.story===head.token&&observed.global===(dependency.token??null),'WORK_STALE');
   const occurrence=key=>'work:'+digest([key,intentRef]);
   const operationId=occurrence(id),fingerprint=digest(services?[program,input,admitted]:[program,input]);
   const pair=boundary?.successor?occurrence(boundary.successor):null;
   const base=reconcile(bundle,captureMessages(c)),state=base.bundle.state;
   const prior=bundle.database_operations?.[operationId],receipt=state.runtime?.receipts?.[operationId];
   const dlc=[...new Set(claims.filter(g=>g[2]!=='tool').map(g=>g[1]))]
    .map(k=>addresses.get(k)).filter(a=>bookTableId(a.tableId));
   const bookProgram=dlc.length?(automatic?automatic.bookProgram:await booksWorkspace.live()):null;
   if(dlc.length){
    verify();
    check(bookProgram&&dlc.every(a=>bookProgram.tables.get(a.tableId)?.fields.some(f=>f.key===a.field)),'BOOK_ACCESS');
    preflightWorldbooks(bookProgram,{state});
   }
   if(verifyCommand)check(verifyCommand(tableProjection({state,journal:{scope:base.bundle.journal?.scope},contextKey:key,revision:bundle.local_revision??0},bookProgram?.tables),{
    replay:!!(prior||receipt),storyToken:head.token,token:dependency.token??null
   })===true,'COMMAND_STALE');
   const response=(entry,replayed)=>({status:replayed?'replay':'committed',revision:entry.revision,
    records:entry.result.source.records,changed:entry.result.source.fields});
   if(prior||receipt){
    check(!prior?.pairedWith,'OPERATION_CONFLICT');
    check(prior&&receipt&&!prior.withdrawn&&receipt.request_sha256===prior.hash&&
     (prior.contextKey===key||boundary?.inherited(prior.contextKey)),'OPERATION_DETACHED');
    check(receipt.result?.source?.kind==='workspace'&&receipt.result.source.fingerprint===fingerprint,'OPERATION_CONFLICT');
    if(pair)check(bundle.database_operations[pair]?.pairedWith===operationId,'OPERATION_DETACHED');
    return {replay:response(receipt,true),verifyRelease:authorize};
   }
   if(pair)check(!bundle.database_operations?.[pair]&&!state.runtime?.receipts?.[pair],'OPERATION_CONFLICT');
   if(boundary){
    const snapshot={state,contextKey:key,revision:bundle.local_revision??0};
    changeFeed.mark(snapshot,projectionHeads.get(bundle),stamp);
    const waiting=boundary.admit(snapshot);
    if(waiting)return {waiting,verifyRelease:authorize};
   }
   const values=Object.fromEntries(keys.map(k=>{
    const {tableId,recordId,field,optional}=addresses.get(k);
    const table=state.tables[tableId],row=table&&Object.hasOwn(table,recordId)?table[recordId]:null;
    const spec=state.schema[tableId]?.fields.find(f=>f.key===field);
    check(spec&&row,'WORK_SOURCE');
    const known=['known','derived'].includes(row.states?.[field]);
    check(known||optional,'WORK_MISSING_VALUE');
    return [k,known?row.values[field]:null];
   }));
   function commit({changes,records,settles},validate,recordsFor){
    const rows=new Map();
    for(const [k,v]of Object.entries(changes)){
     const {tableId,recordId,field}=addresses.get(k),address=JSON.stringify([tableId,recordId]);
     oncePerKey(rows,address,()=>({tableId,recordId,values:{}})).values[field]=v;
    }
    const request={contextKey:key,expectedRevision:bundle.local_revision,operationId,changes:typeChanges??[...rows.values()],
     ...(typeChanges&&!state.schema[TYPE_TABLE]?{schema:[typeSchema()]}:{}),
     source:{kind:'workspace',fingerprint,fields:typeChanges?.length??(Object.keys(changes).length+settles.length),records}};
    function settle(e){
     for(const key of settles){
      const {tableId,recordId,field}=addresses.get(key);
      validate(key,e.settleFormula([tableId,recordId,field,[]]));
     }
    }
    const job=enqueueDatabase(async()=>{
     verify();
     const result=await commitDatabaseNow(request,!!automatic,verify,null,null,null,{bundle,base,settle,pair,dependency,
      recordTurn:automatic?.seal(),committed:automatic?.committed,typeChanges,bookProgram});
     if(services?.tasks.length&&!result.receipt.replayed){
      const counters={EVOLUTION_STEPS:'steps',EVOLUTION_APPLIED:'applied',EVOLUTION_ACQUIRED:'acquired',
       EVOLUTION_ENTERED:'entered',EVOLUTION_LEFT:'left'};
      for(const task of services.tasks)for(const {kind,code,count} of recordsFor(task.id))
       if(kind==='history'&&Object.hasOwn(counters,code))workStats[counters[code]]+=count;
     }
     return response(result.receipt,!!result.receipt.replayed);
    });

    return job;
   }
   return {values,commit,verifyRelease:authorize};
  }
  // Public proposals against the same save must start after the last
  // receipt. Internal commands keep their original admission boundary.
  const lanes=serviceLanes;
  const enqueue=boundary||verifyCommand||automatic||typeChanges?undefined:job=>lanes.enqueue(job,owner);
  const execute=createServiceEngine({parameters,tasks,limit,signal:cancelled,open,diagnose,tools,timeoutMs,permit,enqueue});
  function close(){programs.delete(close);abort.abort();}
  programs.add(close);
  async function run(request){
   servicePending++;
   try{
    guard();verifyTerms?.();
    check(services||request.targets===undefined,'WORK_REQUEST');
    const args=services?normalizeFields(workForms.request,request):request;
    if(services&&Object.hasOwn(args,'trigger')){
     check(services.route&&!Object.hasOwn(args,'targets')&&
      typeof args.intentRef==='string'&&args.intentRef.trim()&&!Object.hasOwn(Object.prototype,args.intentRef),'WORK_REQUEST');
     const input=args.input===undefined?{}:serviceData.snapshot(args.input);
     check(plain(input)&&!Object.hasOwn(input,'event'),'WORK_REQUEST');
     const {targets,event}=services.route(args.trigger);
     if(!targets.length){serviceStage='available';return {status:'skipped'};}
     args.targets=targets;
     if(event!==undefined)args.input={...input,event};
    }else if(services?.groups&&args.targets!==undefined){
     check(Array.isArray(args.targets)&&args.targets.length<=8192,'WORK_REQUEST');
     const selected=new Set();
     for(const ref of new Set(args.targets))for(const id of services.groups.get(ref)??[ref])selected.add(id);
     args.targets=[...selected];
    }
    const out=await execute(args,checkTask);
    guard();verifyTerms?.();
    serviceStage='available';
    return out;
   }catch(error){
    serviceStage=error?.code==='DISPATCH_TIMEOUT'?'timeout':'error';
    throw error;
   }finally{servicePending--;}
  }
  return Object.freeze({run,close,...(services?{registry:directory.api}:{})});
 }
 function openDurations(options){
  const owner=archiveContext(),live=controller.captureVisit(),key=chatKey(ctx());
  if(!owner)fail('DURATION_BINDING','持续规则需要已绑定的存档');
  const origins=()=>ctx().chatMetadata?.[NS]?.origin_chat_keys??[];
  const group=bindDurationWorkspace(options,{
   current:()=>live()&&owner===archiveContext(),
   history:digest(key),origins:()=>origins().map(k=>digest(k)),
   inherited:k=>origins().includes(k),select:selectWorkspace,changeFeed,bindProgram
  });
  durations.add(group);
  function close(){durations.delete(group);programs.delete(close);group.close();}
  programs.add(close);
  return Object.freeze({...group,close});
 }
 const archiveVariables=createArchiveVariableReader(readPanelFacts,archiveContext,readHistoricalFacts);
 const actionEntries=createActionEntries({read:readDatabase,commit:commitDatabase,
  undoExecution(input){
   const job=enqueueDatabase(()=>undoExecutionNow(input));
   return job;
  },
  commitExecution(input,{assertCurrent,verify,settle}){
   const job=enqueueDatabase(()=>commitDatabaseNow(input,false,assertCurrent,settle,null,verify));
   return job;
  },
  commitRule(input,{assertCurrent,settle}){
   const job=enqueueDatabase(()=>commitDatabaseNow(input,false,assertCurrent,settle));
   return job;
  }},archiveContext);
 function openItineraries(options){
  return openItinerarySession(options,archiveContext,(input,assertCurrent,advance)=>{
   const job=enqueueDatabase(()=>commitDatabaseNow(input,false,assertCurrent,null,advance));
   return job;
  });
 }
 function readStoryPackages(){
  return selectWorkspace(({state,revision,contextKey})=>{
   const schema={},worldlineOccupied={};
   const select=(row,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(row,k)).map(k=>[k,clone(row[k])]));
   for(const id of Object.keys(state.schema??{})){
    if(!id.startsWith('T_WORLDLINE_'))continue;
    const table=state.schema[id];
    schema[id]={...select(table,['id','worldline_pack','worldline_form']),
     fields:table.fields.map(field=>select(field,['key','type','read_only','required','enum','options','ref']))};
    if(!state.tables[id]||Object.getPrototypeOf(state.tables[id])!==Object.prototype)continue;
    worldlineOccupied[id]=false;
    for(const key in state.tables[id])if(Object.hasOwn(state.tables[id],key)){worldlineOccupied[id]=true;break;}
   }
   return {revision,contextKey,state:{schema,worldlineOccupied,tables:{T_PREF_SCOPES:clone(state.tables.T_PREF_SCOPES??{})}}};
  });
 }
 function readWorldOverview(){
  return readPanelFacts(async db=>{
   const world=await extensionWorld(db,audienceScope(db.state,config.extensionScope()))
    .catch(e=>e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null);
   return clone({config:readWorldlineConfig(db),contextKey:db.contextKey,
    lines:listWorldlineOpenings({bundle:db}),revision:db.revision,world});
  });
 }
 // Only the projected settings record may be reused, never a writer's
 // snapshot. A swipe or local edit can change it without advancing revision.
 async function readWorldlineSettings(retry=true){
  const c=ctx(),metadata=c.chatMetadata,chat=c.chat,key=chatKey(c),owner=metadata?.[NS]?.chat_uid;
  if(!owner||metadata[NS].owner_chat_key!==key){worldRead=null;return null;}
  const evidence=peekEvidence(c),epoch=journeyEpoch;
  const live=()=>{
   const current=ctx();
   if(current.chat!==chat||current.chatMetadata!==metadata||chatKey(current)!==key||current.chatMetadata?.[NS]?.chat_uid!==owner){
    displayReads.worldStale++;
    fail('CHAT_CHANGED','读取世界配置时会话已变化');
   }
   return epoch===journeyEpoch&&evidence===peekEvidence(current);
  };
  const valid=h=>h?.format==='tisya.workspace-head/1'&&h.owner===owner&&h.token&&Number.isSafeInteger(h.revision);
  const entry=worldRead;
  if(storage.stat&&entry?.metadata===metadata&&entry.chat===chat&&entry.key===key&&entry.evidence===evidence){
   const head=await Promise.resolve().then(()=>storage.stat(owner)).catch(()=>null);
   if(live()&&entry===worldRead&&valid(head)&&entry.token===head.token&&entry.revision===head.revision){
    displayReads.worldHits++;return clone(entry.value);
   }
  }
  displayReads.worldReads++;
  try{
   // Reuse the projection's own head read on a miss. A token from a
   // subsequent stat could incorrectly bless an older same-revision view.
   let token;
   const value=await readCurrentView(async(bundle,_messages,proof,projection,_owned,headRead)=>{
    const head=await headRead?.catch(()=>null),revision=bundle.local_revision??0;
    token=valid(head)&&head.revision===revision?head.token:null;
    const row=(projection?.bundle??bundle).state.tables?.[WORLDLINE_TABLE]?.[WORLDLINE_RECORD];
    return {contextKey:proof.contextKey,revision,state:{tables:{[WORLDLINE_TABLE]:row?{[WORLDLINE_RECORD]:clone(row)}:{}}}};
   },{verifiedRead:true});
   if(!live()){
    displayReads.worldStale++;
    if(retry)return readWorldlineSettings(false);
    fail('CHAT_CHANGED','读取世界配置期间记录已变化，请重新打开。');
   }
   if(value&&token)worldRead={token,revision:value.revision,metadata,chat,key,evidence,value:clone(value)};
   return value;
  }catch(e){if(e.code!=='CHAT_CHANGED')displayReads.worldErrors++;throw e;}
 }
 // The launcher and connection selector each need a single record. Use the
 // same authoritative projection without cloning every form, page and message.
 async function readPhoneIndicator(scopeKey,binding){
  return readCurrentView((bundle,_messages,_proof,projection)=>phoneIndicator((projection?.bundle??bundle).state,scopeKey,binding),{verifiedRead:true});
 }
 async function readPhoneDeskRecord(recordId){
  return readCurrentView((bundle,_messages,proof,projection)=>{
   const state=(projection?.bundle??bundle).state,row=state.tables?.X_PHONE_DESK?.[recordId];
   return {contextKey:proof.contextKey,revision:bundle.local_revision??0,
    state:{tables:{X_PHONE_DESK:row?{[recordId]:clone(row)}:{}}}};
  },{verifiedRead:true});
 }
 async function readDatabaseSnapshot(input){return readOwnedDatabase((bundle,_c,key)=>databaseSnapshotAtMessage(bundle,input,key),{verifiedRead:true});}
 async function ensureDatabase(){await ensureBound();return readDatabase();}
 const lifecycleKinds=new Set(['turn-prepare','turn-accept','turn-fail','turn-reconcile','turn-reject']);
 function createPhoneDatabaseBridge(){return {read:readDatabase,commit:commitDatabase,commitLifecycle(input){if(input?.source?.kind!=='phone'||!lifecycleKinds.has(input.source.lifecycle))fail('DATABASE_CAPABILITY','仅手机内部回合生命周期可以在生成期间保存');const job=enqueueDatabase(()=>commitDatabaseNow(input,true));return job;}};}
 const enqueueDatabase=workspace.enqueue;
 // Both native conditions and book pools use the same narrow receipt
 // capability. Neither can write an authored record during dispatch.
 async function bookOutput(captured){
  const {inputs,key,type,reviewBundle:bundle}=captured;
  const snapshot={state:bundle.state,journal:{scope:bundle.journal?.scope},contextKey:key,revision:inputs.revision};
  const valid=()=>prepared===captured&&inputs.context.current()&&account()===inputs.profile&&macroStory()===inputs.id&&
   config.read().revision===captured.revision&&!config.pending()&&!recordMacros.pending()&&!objectTypes.pending()&&!preferenceWrites.size;
  async function commit(operationId,draw){
   if(!valid()||!await sameInputs(inputs))fail('PREPARATION_STALE','世界书判定时来源已变化');
   const result=await settleOpportunity({contextKey:key,operationId,expectedRevision:inputs.revision,
    source:{kind:'worldbook-program'},changes:[]},{turn:inputs,valid},null,draw);
   return result.receipt;
  }
  bookReport={stage:'collecting',...inputs.program.counts};
  try{
   const {text,stats}=await deliverWorldbooks(inputs.program,{current:valid,commit,snapshot,queries:recordQueries,frameCache:inputs.frameCache,
    playerBinding:config.activeBinding(),projectConditions,messages:inputs.messages,
    lineage:bundle.recordLineage??inputs.id,type,rolls:inputs.rolls});
   if(valid())bookReport={stage:'available',...stats};
   return text;
  }catch(error){
   if(prepared===captured)bookReport={stage:error?.code==='DISPATCH_TIMEOUT'?'timeout':'error',...inputs.program.counts};
   throw error;
  }
 }

 function createConditionDatabaseBridge(){
  const permits=new WeakMap();
  function captureGate(){
   const visit=controller.captureVisit(),key=chatKey(ctx()),generation=controller.generating.get(key);
   const turn=generation?.contextInputs;
   const permit={};
   permits.set(permit,{turn,valid:()=>visit()&&controller.generating.get(key)===generation&&
    (!turn||generation.contextInputs===turn&&turn.context.current()&&account()===turn.profile&&macroStory()===turn.id)});
   return permit;
  }
  function commitGate(input,permit,checkScan){
   if(input?.source?.kind!=='worldbook-condition'||!Array.isArray(input.changes)||input.changes.length||input.schema?.length)
    fail('DATABASE_CAPABILITY','世界书扫描只可保存已核对的条件机会，不可改写业务数据');
   const holder=permits.get(permit);
   permits.delete(permit);
   return settleOpportunity(input,holder,checkScan);
  }
  return {read:readDatabase,commit:commitDatabase,captureGate,commitGate};
 }
 function settleOpportunity(input,holder,checkScan,draw){
   const turn=holder?.turn;
   function conflict(){
    freshness.gateConflicts++;
    fail('PREPARATION_STALE','条件机会所属的工作区版本已变化');
   }
   function guard(){
    checkScan?.();
    if(holder&&!holder.valid())conflict();
    if(turn&&(input.expectedRevision!==turn.revision||turn.closed||turn.settings.revision!==config.read().revision||config.pending()||preferenceWrites.size))conflict();
   }
   const gate=turn&&{
    draw,
    before(head){
     guard();verifyPreset(turn);
     if((turn.story||head)&&(!head?.token||head.owner!==turn.id||head.revision!==turn.revision||head.token!==turn.story?.token))conflict();
    },
    committed(next){
     const token=storage.workspaceToken?.(next);
     if(next.local_revision!==turn.revision+1||turn.story?.token&&!token)conflict();
     turn.story=token?{owner:turn.id,token,revision:next.local_revision}:null;
     turn.revision=next.local_revision;
     turn.gateWrites=true;
     freshness.gateCommits++;
    }
   };
   return enqueueDatabase(async()=>{
    try{return await commitDatabaseNow(input,true,guard,null,null,null,null,gate);}
    catch(error){if(turn)turn.gateRejected=true;throw error;}
   });
 }
 function reviewMainProposal(input){
  return reviewJob('proposal',input,current=>{
   const guard=()=>{if(!current())fail('REVIEW_STALE','提案审核期间会话或输入已变化');};
   if(input?.contextKey!==chatKey(ctx()))fail('SAVE_CONFLICT','提案已随存档更新，请刷新后重新审核');
   const {contextKey,expectedRevision,action,tableId,recordId}=input;
   return commitDatabase({operationId:`main-proposal:${action}:${tableId}:${recordId}`,expectedRevision,contextKey,
    source:{kind:'main-proposal-review',action,tableId,recordId,[MAIN_PROPOSAL_REVIEW_CAPABILITY]:input}},{assertCurrent:guard});
  });
 }
 // Only the last complete execution may be withdrawn. Keep the original
 // operation reservation, but detach its edit and let the normal journal
 // rewind restore every field, pool, history index, RNG and receipt together.
 async function undoExecutionNow({operationId,fingerprint,token,current,checkReceipt}){
  assertIdle();
  const {ctx:c,id,key}=await controller.identity();
  const original=await storage.get(id);
  const live=()=>current()&&chatKey(ctx())===key&&ctx().chatMetadata?.[NS]?.chat_uid===id;
  if(!original||!live())return {status:'stale'};
  const messages=captureMessages(c),stamp=messageListSignature(messages);
  const revision=original.local_revision??0,uid='database:'+operationId;
  const op=original.database_operations?.[operationId];
  if(token!==undefined&&(token.revision!==revision||token.proof!==op?.undoProof))return {status:'stale'};
  if(!op||op.withdrawn)return {status:'empty'};
  if(op.contextKey!==key||!op.undoProof)return {status:'blocked'};
  const bundle=reconcile(original,messages).bundle,receipt=bundle.state.runtime.receipts?.[operationId];
  const entry=bundle.journal.entries.at(-1),edit=bundle.manual_edits?.at(-1);
  if(!checkReceipt({state:bundle.state,contextKey:key,revision})||
     entry?.uid!==uid||original.journal.entries.at(-1)?.uid!==uid||entry.role!=='manual'||
     edit?.uid!==uid||!edit.strict||receipt?.request_sha256!==op.hash||
     receipt.result?.source?.fingerprint!==fingerprint||!receipt.result.source.execution)return {status:'blocked'};
  if(op.undoProof!==digest([edit.patch,entry.pre_turn_snapshot,receipt]))return {status:'unavailable'};
  if(token===undefined)return {status:'ready',token:{revision,proof:op.undoProof}};
  const staged={...bundle,manual_edits:bundle.manual_edits.slice(0,-1),
   database_operations:{...bundle.database_operations,[operationId]:{...op,withdrawn:fingerprint}}};
  const result=reconcile(staged,messages),next={...result.bundle,local_revision:revision+1};
  if(next.state.runtime.receipts?.[operationId]||next.journal.entries.length!==bundle.journal.entries.length-1||
     digest(inversePatch(bundle.state,next.state))!==digest(edit.patch))return {status:'unavailable'};
  assertIdle();
  if(!live()||messageListSignature(captureMessages(ctx()))!==stamp)return {status:'stale'};
  try{
   if(!await storage.commit(id,revision,next,{before:original}))return {status:'stale'};
  }catch{
   // A failed acknowledgement is not a reason to apply a second inverse.
   const saved=await storage.get(id),marker=saved?.database_operations?.[operationId];
   if(!live())return {status:'stale'};
   if(saved?.local_revision===revision&&marker?.undoProof===op.undoProof&&!marker.withdrawn)return {status:'failed'};
   if(saved?.local_revision!==revision+1||marker?.undoProof!==op.undoProof||marker.withdrawn!==fingerprint||
      saved.state.runtime.receipts?.[operationId])return {status:'unavailable'};
  }
  if(!live()||messageListSignature(captureMessages(ctx()))!==stamp)return {status:'stale'};
  const scope=next.journal.scope,playerBinding=config.playerBinding();
  warmProjection=null;preparedTurn=null;
  void adoptCommittedProjection(id,c,messages,next,scope,playerBinding,result);
  notify({status:'已撤销整笔联动',bundle:clone(next),database:true});
  return {status:'undone'};
 }
 function commitDatabase(input,{assertCurrent}={}){return enqueueDatabase(()=>commitDatabaseNow(input,false,assertCurrent));}
 // New style rows belong to the story before this candidate. Append only
 // new records so that no turn-specific data is moved across the swipe.
 const revisionStyleCapability=Symbol('revisionStyle');
 async function rememberRevisionStyle(request,message){
  const raw=message.mes,swipe=message.swipe_id,owner=ctx().chatMetadata;
  const assertCurrent=()=>{
   const c=ctx();
   if(c.chatMetadata!==owner||c.chat.at(-1)!==message||message.mes!==raw||message.swipe_id!==swipe)fail('REVISION_STALE','候选已变化，未保存偏好。');
  };
  assertCurrent();const db=await readDatabase();assertCurrent();
  const changes=revisionPreferenceChanges(db.state,request);
  if(!changes.length)return;
  return commitDatabase({operationId:'revision-style:'+crypto.randomUUID(),contextKey:db.contextKey,expectedRevision:db.revision,
   changes,source:{kind:'revision-style',[revisionStyleCapability]:true}},{assertCurrent});
 }
 async function commitDatabaseNow({operationId,expectedRevision,contextKey,changes=[],schema=[],source=null}={},lifecycle=false,assertCurrent,settleRule,advanceClock,verifyExecution,work,gate,bookWrite){
  if((source?.kind==='worldbook-data')!==!!bookWrite)fail('BOOK_ACCESS','玩法表须通过工作区提交。');
  if((source?.kind==='worldbook-program')!==!!gate?.draw)fail('BOOK_ACCESS','抽取只能由本轮世界书结算');
  if((source?.kind==='workspace')!==!!work)fail('WORK_ACCESS','工作区操作必须由已登记的任务提交');
  assertCurrent?.();
  if(!lifecycle)assertIdle();if(typeof operationId!=='string'||!operationId.trim())fail('OPERATION_ID','表单提交需要稳定操作ID');
  if((source?.kind==='state-link'&&Object.hasOwn(source,'execution'))!==!!verifyExecution)
   fail('STATE_EXECUTION_REQUIRED','状态执行必须通过已核准的原单入口');
  if(!Array.isArray(changes)||!Array.isArray(schema))fail('DATABASE_BATCH','表单批次必须为列表');
  if(!bookWrite&&(schema.some(t=>bookTableId(t?.id)||t?.book_owner)||changes.some(c=>{
   const table=c?.tableId??c?.table;
   return bookTableId(table)&&!work?.bookProgram?.tables.has(table);
  })))fail('BOOK_ACCESS','玩法表须通过已启用的世界书登记。');
  if((schema.some(t=>t?.id===TYPE_TABLE)||changes.some(c=>(c?.tableId??c?.table)===TYPE_TABLE))&&
     work?.typeChanges!==changes)fail('TYPE_SCOPE','请通过对象类型面板修改登记。');
  const {ctx:c,id,key}=await controller.identity();assertCurrent?.();if(contextKey!==key)fail('CHAT_CHANGED','表单提交归属已变化');
  if(ensureMessages(c))await c.saveChat();assertCurrent?.();
  const desk=source?.kind==='phone-desk',phone=source?.kind==='phone'&&!lifecycle;
  const proposal=source?.[MAIN_PROPOSAL_REVIEW_CAPABILITY];
  const evidence=desk||phone||proposal?turnEvidence(c):null;
  // Reuse only a private copy of a full, committed projection. A tokenless,
  // compacted or different branch falls back to the journal and reconciliation.
  let projected=null,restoredHead=null;
  if(!lowMemory&&(desk||phone)&&storage.stat){
   const head=await Promise.resolve().then(()=>storage.stat(id)).catch(()=>null);assertCurrent?.();
   const messages=captureMessages(c);
   const input={messages,proof:phoneProof(c),playerBinding:config.playerBinding(),manualReview};
   if(head?.revision===expectedRevision&&finalProjection.matchesWorkspace(id,input,head)){
    const restored=await finalProjection.restore(id,input,Promise.resolve(head));
    if(restored?.bundle?.journal?.entries&&!restored.bundle.workspace_short&&restored.bundle.local_revision===expectedRevision){
     projected=restored.bundle;restoredHead=head;
     if(desk)historyDiagnostics.deskWriteReuses++;else historyDiagnostics.phoneWriteReuses++;
    }
   }
  }
  const bundle=work?.bundle??projected??await readForProjection(id);assertCurrent?.();if(!bundle)fail('ENGINE_NOT_BOUND','请先接入本会话');
  if((desk||projected)&&turnEvidence(ctx())!==evidence)fail('PHONE_CONTEXT_CHANGED','手机保存前聊天已变化，请重试。');
  const messages=captureMessages(c);
  let anchors=messages;
  if(source?.[revisionStyleCapability]){
   const pending=reviewProjection(bundle,messages).reviews.find(r=>r.status==='pending');
   anchors=messages.slice(0,pending?.index??Math.max(0,messages.length-1));
   if(changes.some(ch=>ch.tableId!=='T_PREF_SCOPES'||ch.remove||bundle.state.tables.T_PREF_SCOPES?.[ch.recordId]))fail('REVISION_PREFERENCE_SCOPE','仅允许新增本篇偏好。');
  }
  gate?.before(projectionHeads.get(bundle));
  const baseline=work?.base??(projected?null:reconcile(bundle,anchors));
  const current=projected??baseline.bundle;
  // Resolve the selected proposal from this transaction's own baseline.
  // Never read a second database projection or persist the review draft.
  if(proposal){
   if(expectedRevision!==(bundle.local_revision??0))fail('SAVE_CONFLICT','提案已随存档更新，请刷新后重新审核');
   if(turnEvidence(ctx())!==evidence)fail('REVIEW_STALE','提案审核期间正文已变化');
   const row=current.state.tables?.[proposal.tableId]?.[proposal.recordId]?.values;
   if(!row)fail('PROPOSAL_MISSING','提案不存在或已离开当前分支');
   changes=mainProposalReviewChanges(current.state,proposal);
   const serial=['accept','reject'].includes(proposal.action)?'final':String(row.revision_count??0);
   operationId+=`:${serial}:${expectedRevision}`;
   source={...source,[MAIN_PROPOSAL_REVIEW_CAPABILITY]:true};
  }
  const request={operationId,contextKey,changes,schema,source},hash=digest(request),prior=bundle.database_operations?.[operationId];
  if(prior?.withdrawn){
   if(!verifyExecution||source?.fingerprint!==prior.withdrawn||prior.contextKey!==key||
      current.state.runtime.receipts?.[operationId]||current.manual_edits?.some(edit=>edit.uid==='database:'+operationId))
    fail('OPERATION_CONFLICT','撤销后只能重新核准同一原单');
  }else if(prior){if(prior.hash!==hash)fail('OPERATION_CONFLICT','同一操作ID不能替换内容');const receipt=current.state.runtime?.receipts?.[operationId];if(!receipt)fail('OPERATION_DETACHED','这项操作属于已离开的历史，不能搬到当前分支');return {state:clone(current.state),revision:bundle.local_revision??0,contextKey:key,receipt:{...clone(receipt),replayed:true}};}
  if(!Number.isSafeInteger(expectedRevision)||expectedRevision!==(bundle.local_revision??0))fail('SAVE_CONFLICT','表单已被另一页面更新，请刷新后重试');
  for(const action of source?.newPhoneActions??[]){const priorAction=bundle.phone_action_reservations?.[action.id];if(priorAction)fail('PHONE_LIFE_ACTION_BRANCH','这个操作ID已在旧历史中使用，不能搬到当前分支',{actionId:action.id});}
  const editions={};
  if(bookWrite){
   const snapshot={state:current.state,journal:{scope:current.journal?.scope}};
   const tables=preflightWorldbooks(bookWrite,snapshot);
   assertNativeWrites(snapshot,tables,changes);
   const owners=new Set(changes.map(c=>tables.get(c.tableId).book_owner));
   const needed=new Set(bookWrite.books.filter(b=>owners.has(b.key)).flatMap(b=>b.providers));
   for(const book of bookWrite.books)if(needed.has(book.key)){
    const edition=openBookEdition(book,current.state.runtime);
    if(edition?.changed&&book.version)editions[book.key]=edition.data;
   }
   for(const ch of changes)if(ch.create&&Object.hasOwn(current.state.tables[ch.tableId]??{},ch.recordId))
    fail('DUPLICATE_ID','玩法表中已存在这个记录标识。');
  }
  const e=new Runtime(current.state),registered=await catalog();assertCurrent?.();
  verifyExecution?.({state:current.state,revision:bundle.local_revision??0,contextKey:key});
  for(const table of [...registered.tables,...schema]){
   if(!e.data.schema[table.id]){e.data.schema[table.id]=clone(table);e.data.tables[table.id]={};}
   else for(const field of table.fields??[]){const old=e.data.schema[table.id].fields.find(x=>x.key===field.key);if(!old)e.declareField(table.id,field);else if(old.type!==field.type)fail('SCHEMA_TYPE_CHANGE','已有字段类型不可隐式迁移',{table:table.id,field:field.key});}
  }
  if((source?.kind==='itinerary')!==!!advanceClock)fail('ITINERARY_BIND','日程只接受已核准的推进');
  if(source?.kind==='state-link'&&!!source.rule!==!!settleRule)fail('ACTION_RULE_REQUIRED','判定必须随原单提交');
  const transaction=e.transaction(operationId,request,()=>{
   const ruling=settleRule?.(e);
   let timing,touched=changes;
   if(advanceClock){
    const modified=new Map();
    e.trackClockWrite=(tableId,recordId)=>modified.set(JSON.stringify([tableId,recordId]),{tableId,recordId});
    e.offstageContext.playerBinding=config.playerBinding();
    try{timing=advanceClock(e);}finally{delete e.trackClockWrite;}
    touched=[...modified.values()].map(t=>({...t,remove:!e.rows(t.tableId)[t.recordId]}));
   }
   for(const change of changes){const tid=change.tableId??change.table,rid=change.recordId??change.id;if(typeof tid!=='string'||typeof rid!=='string'||!tid||!rid)fail('DATABASE_TARGET','表单修改缺少表或稳定记录ID',{table:tid??null,record:rid??null,operationId});if(!e.data.schema[tid])fail('TABLE_MISSING','目标表尚未注册',{table:tid});
    if(e.rows(tid)[rid]?.metadata?.phone_projection&&source?.kind!=='phone')fail('DERIVED_WRITE','这个网络页面是生活微博的只读投影，请编辑X_SOCIAL_POSTS原记录');
    if(change.remove){e.removeRecord(tid,rid);continue;}
    if(!e.rows(tid)[rid])e.newRecord(tid,{},rid);
    for(const [field,value]of Object.entries(change.values??{})){const spec=e.spec(tid,field),proposalReviewWrite=source?.[MAIN_PROPOSAL_REVIEW_CAPABILITY]===true&&source.kind==='main-proposal-review'&&source.tableId===tid&&source.recordId===rid&&MAIN_PROPOSAL_TABLE_IDS.includes(tid)&&MAIN_PROPOSAL_INTERNAL_FIELDS.includes(field);if(spec.read_only&&!proposalReviewWrite&&!['row_uuid','common.row_uuid'].includes(spec.alias_of)&&field!=='row_uuid'&&JSON.stringify(e.record(tid,rid).values[field])!==JSON.stringify(value))fail('DERIVED_WRITE','派生字段不能直接修改，请修改原点字段',{table:tid,field});e.set([tid,rid,field,[]],value,change.states?.[field]??'known');}
    if(change.metadata)e.record(tid,rid).metadata={...(e.record(tid,rid).metadata??{}),...clone(change.metadata)};
   }
   // A deleted record cannot lend its old capabilities to a subsequent
   // object created at the same coordinate. Undo restores both together.
   if(e.data.tables[TYPE_TABLE]){
    const detached=[];
    for(const change of changes)if(change.remove){
     const table=change.tableId??change.table;
     if(table===TYPE_TABLE)continue;
     const ref=assignmentId(table,change.recordId??change.id);
     if(Object.hasOwn(e.rows(TYPE_TABLE),ref)){
      e.removeRecord(TYPE_TABLE,ref);detached.push({tableId:TYPE_TABLE,recordId:ref,remove:true});
     }
    }
    if(detached.length)touched=[...touched,...detached];
   }
   work?.settle(e);
   // Entity summaries are derived from their one registered origin record.
   // Preserve every ordered write above. Only validation and indexing can
   // share the final coordinate of multiple operations on a single row.
   const finalRows=new Map();
   for(const change of touched){
    const tableId=change.tableId??change.table,recordId=change.recordId??change.id;
    finalRows.set(JSON.stringify([tableId,recordId]),{tableId,recordId});
   }
   const {names,meta}=atlasEntityOrigins(e.data,finalRows,current.state),indexChanges=[...finalRows.values()];
   for(const {recordId,name}of names){
    e.set(['T_SYS_ENTITIES',recordId,'name',[]],name,'derived');
    indexChanges.push({tableId:'T_SYS_ENTITIES',recordId});
   }
   for(const {tableId:tid,recordId:rid}of finalRows.values()){
    if(!Object.hasOwn(e.rows(tid),rid))continue;
    const row=e.record(tid,rid);
    // Match the shared form validator: derived source projections are not
    // user inputs. Their absence cannot require a caller to forge provenance.
    for(const spec of e.data.schema[tid].fields){const v=row.values[spec.key],state=row.states[spec.key];if(spec.required&&!spec.read_only&&(v==null||!['known','derived'].includes(state)))fail('REQUIRED_FIELD','表单必填字段尚未完整填写',{table:tid,record:rid,field:spec.key});
     if(v==null||!['REF','CHILD_REF'].includes(spec.type)||!spec.ref)continue;const target=spec.ref.startsWith('@')?row.values[spec.ref.slice(1)]:spec.ref;if(!target||!e.data.schema[target])continue;const refs=Array.isArray(v)?v:[v];for(const ref of refs)if(typeof ref==='string'){
      const business=phoneFormReferenceCandidates(e.data,{tableId:tid,recordId:rid,field:spec.key,target,value:ref});
      if(business?.length>1)fail('REFERENCE_AMBIGUOUS','表单业务引用对应多条记录，请明确目标',{table:tid,record:rid,field:spec.key,target,reference:ref});
      if(business?business.length!==1:!e.rows(target)[ref])fail('REFERENCE_MISSING','表单引用的目标记录不存在',{table:tid,record:rid,field:spec.key,target,reference:ref});
     }
    }
   }
   updateMatrixAtlasIndex(e,{changes:indexChanges,meta,operationId,revision:(bundle.local_revision??0)+1});
   assertObjectUniqueness(current.state,e.data,touched);
   return {changed:touched.length,source:clone(source),...(gate?.draw?{bookTurn:registerBookReceipt(e.data.runtime,operationId,gate.draw())}:{}),...(Object.keys(editions).length?{bookTurn:registerBookReceipt(e.data.runtime,operationId,{editions})}:{}),...(work?.recordTurn?{recordTurn:work.recordTurn}:{}),...(ruling?{ruling}:{}),...(timing?{timing}:{})};
  });
  const draws=e.randomReport();
  if(transaction.status==='FAILED'){
   drawStats.failed+=draws.failed;
   fail(transaction.error.code,transaction.error.message,transaction.error.details);
  }
  if(e.data.tables.X_PHONE_BINDINGS?.['tisya-phone-current']){const archive=decodePhoneDatabase(e.data);if(archive)importPhone(archive);}
  const settledSignatures=new Map(current.journal.entries.map(entry=>[entry.uid,entry.signature]));
  const ids=anchors.map(m=>m.uid),edit={uid:'database:'+operationId,after_uid:ids.at(-1),previous_uids:ids.slice(0,-1),strict:true,anchor_chain:anchors.map(m=>({uid:m.uid,signature:settledSignatures.get(m.uid)??messageSignature(m)})),patch:inversePatch(e.data,current.state)};
  // A paired transition has one receipt. Reserve its second occurrence
  // in the existing operation index, with the same history anchor.
  const paired=work?.pair?{[work.pair]:{contextKey:key,pairedWith:operationId,anchor_uid:ids.at(-1)??null}}:{};
  const staged={...current,manual_edits:[...(current.manual_edits??[]),edit],database_operations:{...(bundle.database_operations??{}),...paired,[operationId]:{hash,contextKey:key,anchor_uid:ids.at(-1)??null}},phone_action_reservations:{...(bundle.phone_action_reservations??{}),...Object.fromEntries((source?.newPhoneActions??[]).map(a=>[a.id,{fingerprint:digest(a),operationId,contextKey:key}]))}};
  const reconciled=reconcile(staged,messages),next={...reconciled.bundle,local_revision:(bundle.local_revision??0)+1};
  if(!next.journal.entries.some(entry=>entry.uid===edit.uid))fail('OPERATION_DETACHED','本次表单修改已经脱离当前已采纳的历史，未提交');
  if(verifyExecution){
   const entry=next.journal.entries.find(e=>e.uid===edit.uid);
   next.database_operations[operationId].undoProof=digest([edit.patch,entry.pre_turn_snapshot,transaction]);
  }
  assertCurrent?.();if(chatKey(ctx())!==key)fail('CHAT_CHANGED','保存期间已切换会话');if(!await storage.commit(id,bundle.local_revision??0,next,{before:bundle,expectedHead:restoredHead??projectionHeads.get(bundle),dependency:work?.dependency,guard:work||gate||proposal||bookWrite?assertCurrent:undefined}))fail('SAVE_CONFLICT','另一页面已经更新此会话，请刷新后重试');
  work?.committed?.(storage.workspaceToken?.(next));
  for(const k of Object.keys(drawStats))drawStats[k]+=draws[k];
  try{assertCurrent?.();}catch(error){error.databaseCommitReceipt={operationId,revision:next.local_revision,contextKey:key};throw error;}
  gate?.committed(next);
  const scope=next.journal?.scope??next.state.runtime?.scope,playerBinding=config.playerBinding();
  void adoptCommittedProjection(id,c,messages,next,scope,playerBinding,reconciled);
  if((desk||proposal)&&active()&&chatKey(ctx())===key&&ctx().chatMetadata===c.chatMetadata&&ctx().chat===c.chat&&
     c.chatMetadata?.[NS]?.chat_uid===id&&c.chatMetadata[NS].owner_chat_key===key&&
     turnEvidence(c)===evidence){
   warmProjection={id,revision:next.local_revision,stamp:messageListSignature(messages),bundle:next,token:storage.workspaceToken?.(next)};
   preparedTurn=null;
   scheduleNextTurn(desk);
  }
  // No publication until the existing commit and owner checks succeeded.
  // A rewind or additional settled turn lies outside this manual patch.
  let delta=null;
  try{
   const head=restoredHead??projectionHeads.get(bundle);
   const continuous=(!baseline||baseline.result?.rewound===0&&baseline.result.processed===0)&&
    reconciled.result?.rewound===0&&reconciled.result.processed===1&&head?.revision===expectedRevision&&
    next.journal.entries.at(-1)?.uid===edit.uid&&next.journal.entries.length===current.journal.entries.length+1;
   const raw=continuous?matrixChanges(edit.patch,current.state,next.state):null;
   const token=storage.workspaceToken?.(next);
   delta=changeFeed.append(raw,head,token,messageListSignature(messages));
   if(observed?.id===id&&head?.token&&observed.story===head.token&&token)observed.story=token;
  }catch{delivery.projectionErrors++;changeFeed.reset();}
  notify({status:'表单事务已保存',bundle:clone(next),database:true},id,null,delta);
  return {state:clone(next.state),revision:next.local_revision,contextKey:key,receipt:clone(transaction)};
 }
 function currentHistory(){
  const c=ctx(),id=c.chatMetadata?.[NS]?.chat_uid;
  if(!active()||!controller.enabled(c)||controller.generating.has(chatKey(c)))return true;
  if(!warmProjection||warmProjection.id!==id)return false;
  try{return warmProjection.stamp===messageListSignature(captureMessages(c));}
  catch{return false;}
 }
 return {bookTables:booksWorkspace.api,archiveShelf,objectTypes:Object.freeze({open:objectTypes.open,find:objectTypes.find,describe:objectTypes.describe,test:objectTypes.test,report:objectTypes.report}),recordMacros:Object.freeze({open:recordMacros.open,listRules:recordMacros.listRules,evaluateRules:recordMacros.evaluateRules,
  listValues:recordMacros.listValues,readValues:recordMacros.readValues,readBoundaries:recordMacros.readBoundaries,
  report:recordMacros.report}),currentHistory,registerWorkshop,restoreWorkspace,adoptInfluences,scheduleRender:workspace.render,dispatchReport,watchWorkspace,refreshExternal,openFields,openQueries,openWork,openServices,serviceRegistry,registerServices:registerDirectory,openDurations,affectsSettings,panelSkipped:()=>{delivery.panelSkips++;},openInfluences:influences.open,influenceReport:influences.report,leaveChat:({sameStartup=false}={})=>{if(!sameStartup){booksWorkspace.reset();archiveShelf.invalidate();recordMacros.invalidate();objectTypes.invalidate();workspace.clear();reviewSettlement=null;influences.clear();clearFields();}bookReport={stage:'empty'};slots={};prepared=null;controller.leaveChat();},openingReport:()=>controller.openingReport(),clearProjectionCache:async({refresh=false}={})=>{
  cancelNextTurn();
  if(refresh){
   const settings=config.read();
   configureTags(settings.tags,settings.aliases);configureRenderingResources(settings.resources??[]);
   peekBatch=null;worldRead=null;journeyRead=null;journeyEpoch++;warmProjection=null;preparedTurn=null;
  }
  const id=ctx().chatMetadata?.[NS]?.chat_uid;if(id)await finalProjection.clear(id);bundleProjection.clear();materialProjection.clear();},projectionCacheReport:()=>({...finalProjection.report(),...tasks.report(),...displayReads,sharedBundleReads,shortWorkspaceReads,sharedDatabaseViews}),historyPerformanceReport:()=>({...historyDiagnostics,branches:{...branches},review:{...reviewStats}}),flushProjectionCache:()=>finalProjection.flush(),captureTemplatePayload(payload){if(prepared?.passthrough)return;if(!prepared?.nativePresetLayers)fail('PREPARATION_MISSING','提示词模板处理前缺少本轮准备');prepared.nativePresetLayers.captureTemplatePayload(payload);},archiveStatus:()=>archive?.status()??null,verifyArchive:()=>archive?.sync(),syncArchive:async()=>{if(retryBinding)await retryBinding();else await ensureBound({syncArchive:false});return await archive?.sync()??null;},assertNativeResume:options=>{if(nativeSources&&active()&&options?.agentResume===true)fail('NATIVE_LAYER_RESUME_UNAVAILABLE','旧代理轮次没有可恢复的原生资料边界，请重新生成本轮。');},prepareNativePreset:(prompt,manager)=>{if(!prepared||prepared.passthrough)fail('NATIVE_PRESET_SCOPE','本轮配置尚未准备');return prepared.nativePresetLayers.preparePreset(prompt,manager);},finalizeNativeMessages:(messages,info)=>{if(!prepared||prepared.passthrough)fail('NATIVE_PRESET_SCOPE','本轮配置尚未准备');return prepared.nativePresetLayers.finalizeMessages(messages,info);},active,register,config,catalog,preferenceEditorSource,commitGlobalPreferences,readGlobalPreferences:()=>globalPreferences.read(),listTurnReviews,describeTurnReview,previewNumberMigration:()=>readOwnedDatabase((bundle,c,key)=>({contextKey:key,expectedRevision:bundle.local_revision??0,count:previewNumberCount(bundle.state)})),checkTurnReview,confirmTurn,rewindTurnReviews,readBookmarks,reviewAction,generateBackfill,previewRecall,previewReviewHistory,readDatabase,openItineraries,openActionEntries:actionEntries.open,actionEntryReport:actionEntries.report,openArchiveVariables:archiveVariables.open,archiveVariableReport:archiveVariables.report,readStoryPackages,readWorldOverview,readWorldlineSettings,readPhoneIndicator,readPhoneDeskRecord,readJourneyStatus,reviewMainProposal,peekDatabase,peekMediaHead,readDatabaseSnapshot,rememberRevisionStyle,storyStyles,listSharedCharacters,sharedDirectoryReport:()=>({...sharedDirectoryReport}),commitDatabase,ensureDatabase,ensureBound,createPhoneDatabaseBridge,createConditionDatabaseBridge,setRevision:value=>{pendingRevision=value?clone(value):null;},setUserRevision:value=>{pendingUserRevision=value?clone(value):null;},defer,acceptCandidate,generationValues:()=>generationValues(ctx()),controller,initialize,historyLimit,historyInput,userMessageSent,replyBreak,messageRendered,sync,before,payloadReady,contextJobs:()=>prepared?.inputs?.jobs,event,mutate,latest:()=>latest,responseDiagnostic:contextRecorder.response,deliveryDiagnostic:contextRecorder.deliveryStatus,privateResponseInfo:n=>contextRecorder.privateInfo(n),privateResponse:n=>contextRecorder.privateResponse(n),captureStatus:()=>contextRecorder.captureStatus(),contextPreview:()=>contextRecorder.preview(),contextSnapshots:()=>contextRecorder.snapshots(),contextIndex:()=>contextRecorder.index(),contextSnapshot:id=>contextRecorder.snapshot(id),isBusy:()=>busy,accepted:()=>prepared?.accepted===true,clear:()=>{contextRecorder.invalidate();nativeSources?.end();prepared=null;},entriesLoaded,activated:entries=>{if(prepared&&!prepared.passthrough)nativeSources?.activated(entries);},afterCombine:data=>{if(prepared&&!prepared.passthrough)return nativeSources?.afterCombine(data);},subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},async import(value){assertIdle();await controller.attach(value.state?value:{state:value});await sync();},export:()=>controller.current()};
}

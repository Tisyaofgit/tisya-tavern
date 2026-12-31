import {safeProgramSummary} from './engine/native-plugin.mjs';
import {cognitionEvidenceSummary} from './engine/character-knowledge.mjs';
import {itinerarySummary} from './engine/itineraries.mjs';
import {safeExecutionSummary} from './engine/state-execution.mjs';
import {safeActionSummary} from './engine/action-entries.mjs';
import {safeInfluenceSummary} from './engine/influence-projection.mjs';
import {safeLinkageSummary} from './engine/state-linkage.mjs';
import {manifestCodes} from './engine/workshop-pack.mjs';
import {workshopCodes} from './engine/workshop-store.mjs';
import {codes as synthesisCodes} from './engine/synthesis-net.mjs';
import {revisionInspection} from './revision.js';
import {safeHistoryIssue} from './engine/history-notice.mjs';
import {storyIndexInspection} from './engine/story-index.mjs';
import {phoneDeskInspection} from './engine/phone-workspace.mjs';
import {extensionSourceInspection} from './engine/extension-sources.mjs';
import {safeSectionDelivery} from './engine/section-delivery.mjs';
import {safeMainResponse} from './config/main-response.js';
import {pendingRedrawRows} from './engine/main-proposals.mjs';
import {missingFormNumbers} from './engine/form-record-codes.mjs';
import {heartStatus,heartPrivacyStatus,fateStatus} from './engine/heart-store.mjs';
import {fatePromptStatus} from './engine/fate-turn.mjs';
import {readJourneyMailPrefs} from './engine/journey-mail-store.mjs';
import {readWorldlineConfig} from './engine/worldline-config.mjs';
import {offstageDiagnostics} from './engine/offstage-life.mjs';
import {PHYSIOLOGY_GATES,physiologyGateEnabled,worldPhysiologyGates} from './engine/physiology-features.mjs';

// Shared safety envelope for display, data and runtime inspections. This module
// deliberately projects raw host/task state into counts, booleans and fixed codes.
export const INSPECTION_SCHEMA='tisya.inspection-report/1';
const code=value=>typeof value==='string'&&/^[A-Z][A-Z0-9_]{0,90}$/.test(value)?value:'OTHER_ERROR';
const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
const bool=value=>typeof value==='boolean'?value:null;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const table=value=>typeof value==='string'&&/^T_[A-Z0-9_]+$/.test(value)?value:'OTHER';
const boundaries=()=>Object.freeze({readOnly:true,modelCalled:false,businessStateModified:false,messageTextIncluded:false,namesIncluded:false,recordIdsIncluded:false,urlsIncluded:false,variableValuesIncluded:false,credentialsIncluded:false,requestContextIncluded:false,responseTextIncluded:false,pixelVerified:false,atomicSnapshot:false});
const pendingBlock=status=>({status,error:null,elapsedMs:null,report:null});

export function pendingInspectionReport({version,managed=false,now=()=>new Date()}={}){
 return {schema:INSPECTION_SCHEMA,version:String(version??'unknown'),createdAt:now().toISOString(),managedSurface:!!managed,display:pendingBlock('collecting'),data:pendingBlock('collecting'),runtime:pendingBlock('collecting'),boundaries:boundaries()};
}

const selectionStates=new Map([
 ['未发起会话选择','NOT_STARTED'],['准备调用','PREPARING'],['宿主调用未返回','HOST_PENDING'],
 ['宿主调用已返回','HOST_RETURNED'],['宿主调用失败','HOST_FAILED'],['已在目标会话，未调用宿主','ALREADY_SELECTED'],
 ['目标已交接，宿主收尾未返回','HANDED_OFF_HOST_PENDING']
]);
function safeSelection(value){
 if(!object(value))return {status:'unavailable',report:null};
 return {status:'available',report:{
  state:selectionStates.get(value.status)??'OTHER',targetPresent:object(value.target),
  chatEvents:count(value.chatEvents),contentCommits:count(value.contentCommits),
  lastContent:Number.isSafeInteger(value.lastContent)&&value.lastContent>=0?value.lastContent:null,
  matchesCharacter:bool(value.matchesCharacter),matchesChat:bool(value.matchesChat),
  current:object(value.current)?{messageCount:count(value.current.messageCount),hasIntegrity:bool(value.current.hasIntegrity)}:null
 }};
}

function inspectFormReferences(tables){
 let checked=0,missing=0;
 for(const [source,field,target] of [
  ['T_DYN_SCENE_PARTICIPANTS','scene_ref','T_DYN_SCENE_SPACE'],
  ['T_DYN_SCENE_PARTICIPANTS','departure_event_ref','T_DYN_EVENTS'],
  ['T_DYN_COGNITION','supersedes_ref','T_DYN_COGNITION'],
 ]){
  for(const row of Object.values(tables[source]??{})){
   const id=row?.values?.[field];
   if(id==null)continue;
   checked++;
   if(typeof id!=='string'||!Object.hasOwn(tables[target]??{},id))missing++;
  }
 }
 return {status:missing?'error':checked?'available':'empty',checked,missing,error:missing?'FORM_REFERENCE':null};
}

function safeDatabase(value){
 if(!object(value))return {status:'empty',revision:null,contextKeyPresent:false,statePresent:false,tableCount:0,recordCount:0,byTable:{}};
 const tables=object(value.state?.tables)?value.state.tables:{},byTable={};let recordCount=0;
 for(const [id,rows] of Object.entries(tables)){
  if(!object(rows))continue;const amount=Object.keys(rows).length,key=table(id);
  byTable[key]=(byTable[key]??0)+amount;recordCount+=amount;
 }
 const groups=Object.values(value.state?.runtime?.form_numbers??{}).filter(object);
 const missing=missingFormNumbers(value.state);
 const formNumbers={missing,error:missing?'FORM_NUMBERS_MISSING':null,types:groups.length,assigned:groups.reduce((total,g)=>total+Object.keys(g.rows??{}).length,0),
  blockedArchives:(value.state?.runtime?.archive_queue??[]).filter(batch=>batch?.error?.code==='ARCHIVE_VERSION').length};
 return {status:'available',formNumbers,formReferences:inspectFormReferences(tables),revision:Number.isSafeInteger(value.revision)&&value.revision>=0?value.revision:null,
  contextKeyPresent:typeof value.contextKey==='string'&&!!value.contextKey,statePresent:object(value.state),
  tableCount:Object.keys(byTable).length,recordCount,byTable:Object.fromEntries(Object.entries(byTable).sort(([a],[b])=>a.localeCompare(b)))};
}

function safeWorkspace(value){
 if(!object(value))return {status:'unavailable',report:null};
 return {status:'available',report:{...(typeof value.lowMemory==='boolean'?{
  lowMemory:value.lowMemory,compactAdoptions:count(value.compactAdoptions),directProjects:count(value.directProjects)
 }:{}),
  ...(count(value.storyAmbiguous)?{storyAmbiguous:count(value.storyAmbiguous),storyRoleCode:'STORY_ROLE_AMBIGUOUS'}:{}),
  ...(count(value.storyAssetMissing)?{storyAssetMissing:count(value.storyAssetMissing),storyAssetCode:'STORY_ASSET_UNAVAILABLE'}:{}),
  ...(count(value.fontFallbacks)?{fontFallbacks:count(value.fontFallbacks),fontCode:'FONT_LOCAL_UNAVAILABLE'}:{}),
  storySkipped:count(value.storySkipped),storyReads:count(value.storyReads),storyShared:count(value.storyShared),storyStale:count(value.storyStale),workerCompleted:count(value.workerCompleted),workerFallbacks:count(value.workerFallbacks),workerTimeouts:count(value.workerTimeouts),
  workerCode:['OK','WORKER_TIMEOUT','WORKER_UNAVAILABLE','WORKER_ERROR','WORKER_MESSAGE','WORKER_VERSION','WORKER_TASK_ERROR'].includes(value.workerCode)?value.workerCode:'IDLE',hits:count(value.hits),diskHits:count(value.diskHits),misses:count(value.misses),coalesced:count(value.coalesced),workspaceHits:count(value.workspaceHits),archiveHeads:count(value.archiveHeads),checkpointHits:count(value.checkpointHits),checkpointFallbacks:count(value.checkpointFallbacks),replyMediaHits:count(value.replyMediaHits),appendProjections:count(value.appendProjections),persistDeferrals:count(value.persistDeferrals),worldReads:count(value.worldReads),worldHits:count(value.worldHits),worldStale:count(value.worldStale),worldErrors:count(value.worldErrors),worldCode:count(value.worldErrors)?'WORLD_SETTINGS_ERROR':count(value.worldStale)?'WORLD_SETTINGS_STALE':'OK',journeyReads:count(value.journeyReads),journeyShared:count(value.journeyShared),journeyStale:count(value.journeyStale),journeyErrors:count(value.journeyErrors),journeyCode:count(value.journeyErrors)?'JOURNEY_READ_ERROR':count(value.journeyStale)?'JOURNEY_READ_STALE':'OK',serializedInputs:count(value.serializedInputs),sharedInputKeys:count(value.sharedInputKeys),sharedBundleReads:count(value.sharedBundleReads),sharedDatabaseViews:count(value.sharedDatabaseViews),sharedProjectionReads:count(value.sharedProjectionReads),shortWorkspaceReads:count(value.shortWorkspaceReads),dirty:count(value.dirty),pending:count(value.pending),inflight:count(value.inflight),unsaved:count(value.unsaved)}};
}

function inspectCharacterOrigins(tables){
 const owners=new Set(),targets=new Set();
 let links=0,duplicates=0,missing=0;
 for(const row of Object.values(tables.M_FIELD_REFERENCES??{})){
  const v=row?.values;
  if(v?.owner_table!=='T_SYS_ENTITIES'||v.owner_field!=='origin_record_ref'||v.target_table!=='T_CHAR_DOSSIER')continue;
  const owner=tables.T_SYS_ENTITIES?.[v.owner_row_uuid]?.values;
  if(!owner||!Object.hasOwn(tables.T_CHAR_DOSSIER??{},v.target_row_uuid)){missing++;continue;}
  links++;
  if(owners.has(v.owner_row_uuid)||targets.has(v.target_row_uuid))duplicates++;
  owners.add(v.owner_row_uuid);targets.add(v.target_row_uuid);
 }
 return {status:links||missing?'available':'empty',links,duplicates,missing,error:duplicates?'CHARACTER_IDENTITY_AMBIGUOUS':missing?'CHARACTER_ORIGIN_MISSING':null};
}
function safeUserIdentity(value){
 if(!object(value))return {status:'unavailable',error:null};
 const layout=object(value.layout)?{clippedPx:count(value.layout.clippedPx),overflowPx:count(value.layout.overflowPx),openSections:count(value.layout.openSections)}:null;
 const error=value.authorSavePending===true?'IDENTITY_SOURCE_UNCONFIRMED'
  :value.creationPending===true?'IDENTITY_CREATION_PENDING'
  :value.selectionPending===true?'IDENTITY_SELECTION_PENDING'
  :value.nativeAvailable===false?'IDENTITY_NATIVE_UNAVAILABLE'
  :layout?.clippedPx>1?'IDENTITY_FORM_CLIPPED'
  :layout?.overflowPx>1?'IDENTITY_FORM_TOO_WIDE':null;
 return {status:error?'error':value.personaCount||value.sourceCount?'available':'empty',error,
  layout,personaCount:count(value.personaCount),sourceCount:count(value.sourceCount),creationReplays:count(value.creationReplays),
  nativeAvailable:bool(value.nativeAvailable),creationPending:bool(value.creationPending),selectionPending:bool(value.selectionPending),
  sourceSelected:bool(value.sourceSelected),sourceBindingPending:bool(value.sourceBindingPending),authorSavePending:bool(value.authorSavePending)};
}
export function safeForumInspection(database){
 const tables=database?.state?.tables;
 if(!tables)return {status:'unavailable'};
 const rows=Object.values(tables.X_FORUM_INTERACTIONS??{});
 const result={status:rows.length?'available':'empty',replies:0,forwards:0,votes:0,anonymous:0,deleted:0,error:null};
 for(const {values:v} of rows){
  if(v?.kind==='follow'){if(v.following)result.followed=(result.followed??0)+1;continue}
  if(v?.kind==='vote'){if(v.vote)result.votes++;continue;}
  if(v?.deleted){result.deleted++;continue;}
  if(v?.kind==='reply')result.replies++;
  else if(v?.kind==='forward'){
   result.forwards++;
   if(v.destination)result.routed=(result.routed??0)+1;
  }
  else{result.error='FORUM_RECORD_INVALID';continue;}
  if(v.anonymous===true)result.anonymous++;
  if(typeof v.anonymous!=='boolean'||v.anonymous===Boolean(v.signature))result.error='FORUM_SIGNATURE_INVALID';
 }
 if(result.error)result.status='error';
 return result;
}
export function safeDanmakuInspection(database){
 const tables=database?.state?.tables;
 if(!tables)return {status:'unavailable'};
 const result={status:'empty',blocks:0,timed:0,paragraphs:0,unplaced:0,deleted:0,error:null};
 const blocks=tables.T_DYN_EXTENSION_BLOCKS??{};
 for(const block of Object.values(blocks))if(block?.values?.kind==='danmaku')result.blocks++;
 if(!result.blocks)return result;
 for(const row of Object.values(tables.T_DYN_EXTENSION_ITEMS??{})){
  const v=row?.values,block=blocks[v?.block_ref];
  if(block?.values?.kind!=='danmaku')continue;
  if(v.deleted===true){result.deleted++;continue}
  const pointer=row.metadata?.text?.source_pointer;
  const timed=Number.isFinite(v.at_seconds)&&v.at_seconds>=0;
  const paragraph=typeof pointer?.paragraph_reference==='string'&&!!pointer.source_key&&pointer.source_key===block.metadata?.source_key?.source_pointer?.source_key&&
   /^P[1-9]\d*$/u.test(pointer.paragraph_reference)&&Number.isSafeInteger(Number(pointer.paragraph_reference.slice(1)));
  if(timed)result.timed++;
  if(paragraph)result.paragraphs++;
  if(!paragraph&&!timed)result.unplaced++;
  if(v.at_seconds!=null&&!timed)result.error='DANMAKU_TIME_INVALID';
 }
 result.status=result.error?'error':'available';
 return result;
}
export function safeDataInspection({conditionReferences,mediaConditions,objectTypes,recordMacros,archiveShelf,dispatch,influences,storyBinding,actionEntries,archiveVariables,stateLinkage,stateDomains,worldAtlas,statusControls,chapterHistory,phoneHistory,automaticLinks,paragraphQuotes,binding,currentKey,selection,database,workspace,archive,worldbookEntryCommit,sharedDirectory,mail,identity}={}){
 const report={revisionStyle:revisionInspection(database),storyIndex:storyIndexInspection(database),phoneDesk:phoneDeskInspection(database),extensionSources:extensionSourceInspection(database),forum:safeForumInspection(database),danmaku:safeDanmakuInspection(database),identity:safeUserIdentity(identity),selection:safeSelection(selection),database:safeDatabase(database),workspace:safeWorkspace(workspace)};
 if(object(conditionReferences)){
  const {batches,references,rejected,code}=conditionReferences;
  report.conditionReferences={batches:count(batches),references:count(references),rejected:count(rejected),
   ...(conditionReferences.tagCandidates!==undefined?{tagCandidates:count(conditionReferences.tagCandidates),tagSkipped:count(conditionReferences.tagSkipped)}:{}),
   code:['CONDITION_PROJECTION_OK','CONDITION_SOURCE_STALE','CONDITION_REFERENCE_INVALID','CONDITION_PROJECTION_FAILED'].includes(code)?code:null};
 }
 if(object(mediaConditions)){
  report.mediaConditions=Object.fromEntries(['ready','unmatched','unknown','private','invalid_condition','out_of_scope','missing_condition','unavailable'].map(key=>[key,count(mediaConditions[key])]));
 }
 if(object(phoneHistory)){
  const reads=count(phoneHistory.reads),failed=count(phoneHistory.failed);
  report.phoneHistory={status:failed?'error':reads?'available':'empty',reads,failed,
   stale:count(phoneHistory.stale),coalesced:count(phoneHistory.coalesced),error:failed?'PHONE_HISTORY_REFRESH_FAILED':null};
 }
 if(database?.state)report.itineraries=itinerarySummary(database.state);
 if(object(actionEntries)){
  const entry=report.actionEntries=safeActionSummary(actionEntries);
  if(actionEntries.recovery===true)report.stateRecovery={stage:entry.stage,code:entry.code.replace('ACTION_ENTRY_','STATE_RECOVERY_'),entries:entry.entries};
  if(actionEntries.execution)report.stateExecution=safeExecutionSummary(entry,actionEntries.execution);
  if(actionEntries.ruling===true)report.actionRule={stage:entry.stage,code:entry.code.replace('ACTION_ENTRY_','ACTION_RULE_'),entries:entry.entries};
 }
 if(object(objectTypes)){
  const stage=['collecting','available','empty','timeout','error','unavailable'].includes(objectTypes.stage)?objectTypes.stage:'unavailable';
  const code=stage==='error'&&['TYPE_STALE','TYPE_SCOPE','TYPE_DEFINITION','TYPE_STORAGE','TYPE_FAILED'].includes(objectTypes.code)?objectTypes.code:'TYPE_'+stage.toUpperCase();
  const block=report.objectTypes={stage,code};
  for(const key of ['types','assignments','capabilities','matched','changed'])block[key]=count(objectTypes[key]);
 }
 if(object(recordMacros)){
  const stage=['collecting','available','empty','timeout','error','unavailable'].includes(recordMacros.stage)?recordMacros.stage:'unavailable';
  const code=stage==='error'&&['MACRO_STALE','MACRO_FAILED','MACRO_HISTORY','MACRO_EFFECTIVE','MACRO_VALUE','MACRO_TARGET','MACRO_COMPARE','COMMAND_SOURCE','MACRO_COMMAND','MACRO_ACCESS','MACRO_DEFINITION','MACRO_TRIGGER','MACRO_RULE','MACRO_RULE_CYCLE','MACRO_RULE_LIMIT','MACRO_CALENDAR','MACRO_EVENT_CONFLICT','MACRO_STATE','MACRO_STATE_CONFLICT','MACRO_TIME','MACRO_TIME_CONFLICT','MACRO_TIME_LIMIT'].includes(recordMacros.code)?recordMacros.code:'MACRO_'+stage.toUpperCase();
  const block=report.recordMacros={stage,code};
  for(const key of ['macros','templates','commands','fields','batches','reused','missing','changed','replayed','triggers','fired','rolls','unknown','membershipChecks','membershipUnknown','editions','restoredDrafts','effectiveReads','effectiveUnknown','effectiveSteps','valueCommands','valueApplications','targetReads','targetUnknown','macroComparisons','comparisonUnknown','exitUnknown','timeRebased','pulseChecks','pulseRolls','pulseSkipped','pulseUnknown','pulseApplied','pulseBatches','valueRequests','valueUnknown','boundaryRequests','boundaryUnknown','boundaries','combinations','clauses','conditionGroups','sharedRules','ruleChecks','ruleEvaluations','ruleHits','durationPlanBuilds','durationPlanHits','ruleDepth','ruleNodes','filtered','stateRules','stateEntries','stateExits','stateUnknown','calendarFields','calendarReads','calendarUnknown','changeRules','changeBaselines','changesObserved','timedRules','pulses','expirations','pauses','resumes','timeUnknown','timeReversed'])block[key]=count(recordMacros[key]);
 }
 if(object(archiveShelf)){
  const stage=['collecting','available','empty','timeout','error','unavailable'].includes(archiveShelf.stage)?archiveShelf.stage:'unavailable';
  const code=['SHELF_STALE','SHELF_READ','SHELF_FORMAT'].includes(archiveShelf.code)&&stage==='error'?archiveShelf.code:'SHELF_'+stage.toUpperCase();
  report.archiveShelf={stage,code,saves:count(archiveShelf.saves),objects:count(archiveShelf.objects),forms:count(archiveShelf.forms),
   history:count(archiveShelf.history),previews:count(archiveShelf.previews)};
 }
 if(object(archiveVariables)){
  const stage=['available','collecting','empty','timeout','error','unavailable'].includes(archiveVariables.stage)?archiveVariables.stage:'unavailable';
  report.archiveVariables={stage,code:'ARCHIVE_VARIABLES_'+stage.toUpperCase(),visible:count(archiveVariables.visible),
   known:count(archiveVariables.known),writable:archiveVariables.historical===true?0:count(archiveVariables.writable)};
  if(archiveVariables.historical===true)report.archiveHistory={stage,code:'ARCHIVE_HISTORY_'+stage.toUpperCase(),
   visible:report.archiveVariables.visible,known:report.archiveVariables.known,writable:0};
 }
 if(object(dispatch)){
  report.dispatch={stage:dispatch.pending?'collecting':dispatch.blocked?'error':dispatch.restored||dispatch.draws||dispatch.checked||dispatch.initialized?'available':'empty'};
  report.dispatch.code=dispatch.blocked?'WORKSPACE_RESTORE_FAILED':dispatch.staleInputs?'WORKSPACE_STALE_REJECTED':'WORKSPACE_DISPATCH_OK';
  for(const [key,prefix,fields] of [
   ['duration','DURATION_INDEX',['services','checks','errors','restores','accepted','sourceReads','scheduledChanges','cancelled','peeks','scheduled','batches','committed','replayed','blocked','limited','failures']],
   ['terms','TERM_LOOKUP',['resolved','failed','merged']],
   ['queries','WORKSPACE_QUERY',['services','reads','batches','fields','requests','started','joined','reused','failed','timedOut','cancelled','active','retained','plans','planHits','graphs','evaluated','evaluationHits','scores','scoreHits']]
  ]){
   const row=dispatch[key];
   if(!object(row))continue;
   const failed=count(row.errors)+count(row.failed)+count(row.failures)>0;
   const stage=failed?'error':fields.some(k=>count(row[k])>0)?'available':'empty';
   report[key]={stage,code:prefix+'_'+stage.toUpperCase()};
   for(const k of fields)report[key][k]=count(row[k]);
  }
  if(object(dispatch.context)){
   const c=dispatch.context;
   const stage=c.writing?'collecting':c.contexts||c.captures?'available':'empty';
   report.contextAssembly={stage,code:'CONTEXT_ASSEMBLY_'+stage.toUpperCase()};
   for(const key of ['contexts','checks','joined','reads','shared','writes','writing','captures','reused','scopeRejected',
    'replyRuns','replyJoined','reviewRuns','reviewJoined','replyFailed','reviewFailed',
    'sourceRejected','gateCommits','gateConflicts','extensionBorrows','macroPlans','macroPlanHits','promptPlanHits','promptCompiles','bookReads','templateMerges'])
    report.contextAssembly[key]=count(c[key]);
  }
  if(object(dispatch.bookTables)){
   const b=dispatch.bookTables;
   const stage=['empty','collecting','available','error','timeout','unavailable'].includes(b.stage)?b.stage:'unavailable';
   const code=['BOOK_STALE','BOOK_ACCESS','BOOK_CONFLICT','BOOK_MODEL','BOOK_SCHEMA','BOOK_SCHEMA_CHANGE','BOOK_SKIN','BOOK_VERSION_CONTENT','BOOK_EDITION','BOOK_DOWNGRADE','SAVE_CONFLICT','DUPLICATE_ID','REQUIRED_FIELD','OPERATION_CONFLICT','BOOK_DATA_WRITE'].includes(b.code)?b.code:'BOOK_DATA_'+stage.toUpperCase();
   report.bookTables={stage,code};
   for(const key of ['reads','shared','reused','compiled','writes','rejected','nativeForms'])report.bookTables[key]=count(b[key]);
  }
  if(object(dispatch.worldbookProgram)){
   const book=dispatch.worldbookProgram;
   const stage=['empty','collecting','available','error','timeout','unavailable'].includes(book.stage)?book.stage:'unavailable';
   report.worldbookProgram={stage,code:'BOOK_PROGRAM_'+stage.toUpperCase()};
   for(const key of ['books','definitions','entries','macros','rules','items','pools','eligible','unknown','selected','draws','replayed','committed',
    'models','objects','objectParts','vectors',
    'packages','dependencies','calendars','formulas','forms','types','assignments','states','steps','transitions','blocked','upgrades','tables','fields','skins','builtins','nativeForms','tags','axes','dimensions','locates','comparisons','searches','descriptions','graphs','graphChecks','graphUnknown','journeys','journeyChecks','journeyUnknown','journeyActive','guides','guided','sharedReadings','measured','unresolved','ruleEvaluations','ruleHits','effectiveReads','effectiveUnknown','effectiveSteps'])
    report.worldbookProgram[key]=count(book[key]);
  }
  if(object(dispatch.formulaDraws)){
   const draws=dispatch.formulaDraws;
   report.formulaDraws={stage:draws.failed?'error':draws.drawn||draws.reused||draws.pending?'available':'empty',
    code:draws.failed?'FORMULA_DRAW_FAILED':draws.pending?'FORMULA_DRAW_PENDING':'FORMULA_DRAW_OK'};
   for(const key of ['drawn','reused','pending','failed'])report.formulaDraws[key]=count(draws[key]);
  }
  if(object(dispatch.work)){
   const work=dispatch.work;
   if(work.stage!==undefined){
    const states={collecting:'SERVICE_PENDING',available:'SERVICE_READY',empty:'SERVICE_EMPTY',
     error:'SERVICE_REJECTED',timeout:'SERVICE_TIMEOUT',unavailable:'SERVICE_UNAVAILABLE'};
    const stage=typeof work.stage==='string'&&Object.hasOwn(states,work.stage)?work.stage:'unavailable';
    report.services={stage,code:states[stage]};
    for(const k of ['waves','merged','calls','computed','shared','graphs','evaluated','evaluationHits','scores','scoreHits','timeouts','steps','applied','acquired','entered','left'])
     report.services[k]=count(work[k]);
   }
   report.settlement={stage:work.runs?'available':'empty',code:work.rejected?'WORK_REJECTED':work.unknown?'WORK_EVIDENCE_MISSING':'WORK_OK'};
   for(const key of ['runs','replays','rejected','committed','unknown','peak','started','skipped','proposals','fields','records','programs'])
    report.settlement[key]=count(work[key]);
  }
  const failures=count(dispatch.projectionErrors)+count(dispatch.externalErrors)+count(dispatch.derived_failed)+count(dispatch.derived_deliveryErrors);
  report.changes={stage:failures?'error':dispatch.commits||dispatch.views||dispatch.externalChecks?'available':'empty',
   code:failures?'WORKSPACE_CHANGE_ERROR':'WORKSPACE_CHANGE_OK'};
  for(const key of ['commits','partial','fields','relations','records','retained','pruned','incremental','rebuilt','panelSkips','views',
    'externalChecks','externalChanges','externalErrors','projectionErrors','derived_initialized','derived_evaluated','derived_changed',
    'derived_scheduled','derived_notified','derived_deliveryErrors','derived_fullReads','derived_sourceReads','derived_failed'])
   report.changes[key]=count(dispatch[key]);
  for(const key of ['pending','queued','visits','restored','joined','reused','failed','stale','reads','shared','blocked','frames','draws','merged','checked','staleInputs','initialized'])report.dispatch[key]=count(dispatch[key]);
 }
 if(object(influences))report.influences=safeInfluenceSummary(influences);
 if(object(stateLinkage))report.stateLinkage=safeLinkageSummary(stateLinkage);
 if(object(stateDomains)){
  const stage=['available','collecting','empty','timeout','error','unavailable'].includes(stateDomains.stage)?stateDomains.stage:'unavailable';
  report.stateDomains={stage,code:['error','timeout'].includes(stage)?'STATE_DOMAINS_DIAGNOSTIC':'STATE_DOMAINS_SUMMARY',
   visible:count(stateDomains.visible),adopted:count(stateDomains.adopted),profiles:count(stateDomains.profiles),fragments:count(stateDomains.fragments)};
 }
 if(object(worldAtlas)){
  const status=['available','collecting','empty','timeout','error','unavailable'].includes(worldAtlas.status)?worldAtlas.status:'unavailable';
  const error=status==='timeout'?'ATLAS_TIMEOUT':status==='error'?(['ATLAS_COPY','ENGINE_STATE_MISSING'].includes(worldAtlas.error)?worldAtlas.error:'ATLAS_READ'):null;
  report.worldAtlas={status,entries:count(worldAtlas.entries),linked:count(worldAtlas.linked),illustrated:count(worldAtlas.illustrated),error};
  if(Number.isSafeInteger(worldAtlas.stageFields))report.worldAtlas.stageFields=count(worldAtlas.stageFields);
  const navigation=worldAtlas.navigation;
  if(object(navigation)){
   const status=['available','empty'].includes(navigation.status)?navigation.status:'unavailable';
   report.worldAtlas.navigation={status,depth:count(navigation.depth),error:['ATLAS_RETURN_SCOPE','ATLAS_RETURN_MISSING'].includes(navigation.error)?navigation.error:null};
  }
  const transfer=worldAtlas.transfer;
  if(object(transfer)){
   const status=['available','collecting','empty','timeout','error'].includes(transfer.status)?transfer.status:'unavailable';
   report.worldAtlas.transfer={status,fields:count(transfer.fields),error:['error','timeout'].includes(status)&&['ATLAS_EXPORT','ATLAS_IMPORT','ATLAS_ADAPT','ATLAS_EDIT','ATLAS_SYNC'].includes(transfer.error)?transfer.error:null};
  }
 }
 if(object(chapterHistory)){
  const failed=count(chapterHistory.failed),chapters=count(chapterHistory.chapters);
  report.chapterHistory={status:failed?'error':chapters?'available':'empty',chapters,extensions:count(chapterHistory.extensions),failed,
   error:failed?'CHAPTER_PARTIAL':null};
 }
 if(object(automaticLinks)){
  const stale=count(automaticLinks.stale),failed=count(automaticLinks.failed);
  report.automaticLinks={status:failed?'error':stale?'available':'empty',stale,failed,error:failed?'AUTOMATIC_ARCHIVE_READ_FAILED':null};
 }
 if(currentKey!==undefined){
  const pending=binding?.binding_pending?.kind,moved=!!(currentKey&&binding&&binding.owner_chat_key!==currentKey);
  report.chatBinding={status:!currentKey?'unavailable':!binding?'empty':pending?'collecting':moved?'error':'available',
   enabled:binding?.enabled===true,ownerChanged:moved,initial:pending==='initial',fork:pending==='fork',
   error:moved?(pending==='initial'?'INITIAL_OWNER_CHANGED':'BINDING_OWNER_CHANGED'):null};
 }
 if(object(database?.state?.tables)){
  const redraw=pendingRedrawRows(database.state),missing=redraw.filter(row=>!row.code).length;
  report.proposalRedraw={status:missing?'error':redraw.length?'available':'empty',waiting:redraw.length,
   numbered:redraw.length-missing,missing,error:missing?'PROPOSAL_REDRAW_UNNUMBERED':null};
  const warnings=database.state.runtime?.warnings;
  report.nativeAudio={status:Array.isArray(warnings)?'available':'empty',attachments:Array.isArray(warnings)?warnings.filter(w=>w?.code==='REPLY_NATIVE_AUDIO_TAIL').length:0};
  report.characterOrigins=inspectCharacterOrigins(database.state.tables);
  report.cognitionEvidence=cognitionEvidenceSummary(database.state);
  report.offstage=offstageDiagnostics(database.state);
  try{
   const worldline=readWorldlineConfig(database);
   const positions=Object.values(worldline.extra_placement);
   report.extraPlacement={status:'available',floor:positions.filter(v=>v==='floor').length,ball:positions.filter(v=>v==='ball').length};
   const worldId=worldline.worldline_ref||database.state.runtime?.scope?.world_ref,ownerId=worldline.user_ref;
   const active=worldId&&ownerId&&database.contextKey?readJourneyMailPrefs(database,{worldId,ownerId}).enabled:null;
   report.extensionPanels={status:'available',total:positions.length,hidden:positions.filter(v=>v.startsWith('off-')).length,
    mailboxEnabled:typeof active==='boolean'?active:null,forumVisible:!worldline.extra_placement.forum.startsWith('off-'),danmakuVisible:!worldline.extra_placement.danmaku.startsWith('off-')};
   report.worldlineCharacters={status:'available',followed:worldline.focus_character_refs.length,theaterEnabled:worldline.theater.enabled};
  }catch(error){report.extensionPanels={status:'error',error:'WORLDLINE_EXTRA_PLACEMENT'};report.extraPlacement={status:'error',error:code(error.code)};report.worldlineCharacters={status:'error',error:code(error.code)};}

  const gates=worldPhysiologyGates(database.state);
  report.physiology=Object.fromEntries(Object.entries(PHYSIOLOGY_GATES).map(([key,gate])=>[key,physiologyGateEnabled(gates,gate)]));
 }
 report.journeyHeart=heartStatus(database);
 report.journeyHeartPrivacy=heartPrivacyStatus(database);
 if(object(statusControls)){
  // A synchronous view of the editor lock, never the draft or exception.
  const status=['available','empty','error'].includes(statusControls.status)?statusControls.status:'unavailable';
  const stage=['reload','save'].includes(statusControls.stage)?statusControls.stage:'idle';
  const error=status==='error'&&['HEART_RELOAD','HEART_SAVE','SAVE_CONFLICT','CHAT_CHANGED'].includes(statusControls.error)?statusControls.error:null;
  report.journeyStatusControls={status,stage,busy:statusControls.busy===true,error};
 }
 report.journeyFate=fateStatus(database);
 report.journeyFatePrompt=fatePromptStatus(database,storyBinding);
 if(mail)report.journeyMail={status:['unavailable','error','available','empty'].includes(mail.status)?mail.status:'unavailable',letters:count(mail.letters),plays:count(mail.plays),rejected:count(mail.rejected),error:mail.error?code(mail.error):null};
 if(mail){
  const fields=database?.state?.schema?.T_STATIC_ITEMS_SKILLS?.fields;
  const loaded=Array.isArray(fields);
  const matched=loaded?[['name','名称'],['category','分类'],['unidentified_sensory_desc','未鉴定感官描述']].filter(([key,label])=>fields.some(f=>f?.key===key&&f.label===label)).length:0;
  report.journeyMail.giftForm={status:!loaded?'unavailable':matched===3?'available':'error',matched,error:loaded&&matched!==3?'MAIL_GIFT_FORM_FIELDS':null};
 }
 if(mail?.settings){
  const {pending,queued,saved,failed,error}=mail.settings;
  report.journeyMail.settings={pending:count(pending),queued:count(queued),saved:count(saved),failed:count(failed),error:error?'MAIL_SETTINGS_SAVE_FAILED':null};
 }
 if(paragraphQuotes)report.paragraphQuotes={
  opened:count(paragraphQuotes.opened),unavailable:count(paragraphQuotes.unavailable),
  lastError:paragraphQuotes.lastError==='QUOTE_SOURCE'?'QUOTE_SOURCE':null
 };
 if(sharedDirectory)report.sharedCharacterDirectory={
  status:['collecting','available','empty','unavailable','error'].includes(sharedDirectory.status)?sharedDirectory.status:'unavailable',
  count:count(sharedDirectory.count),error:sharedDirectory.error?code(sharedDirectory.error):null
 };
 if(archive){
  const metrics=archive.metrics??{};
  report.archive={state:['pending','prepared','saving','saved','error'].includes(archive.status)?archive.status:'pending',
   error:archive.status==='error'?code(archive.code):null,
   checkedBlocks:count(metrics.checkedBlocks),reusedBlocks:count(metrics.reusedBlocks),
   parsedRecords:count(metrics.parsedRecords),reusedRecords:count(metrics.reusedRecords),
   localHashedBlocks:count(metrics.localHashedBlocks),localReusedBlocks:count(metrics.localReusedBlocks),
   localBundleReads:count(metrics.localBundleReads),commitBundleReuses:count(metrics.commitBundleReuses),exactReadbacks:count(metrics.exactReadbacks),
   sharedBlockHashes:count(metrics.sharedBlockHashes),writes:count(metrics.writes),preparedBlocks:count(metrics.preparedBlocks),preparedRecords:count(metrics.preparedRecords),backgroundPreparationMs:count(metrics.backgroundPreparationMs),
   listMs:count(metrics.listMs),localReadMs:count(metrics.localReadMs),localDigestMs:count(metrics.localDigestMs),
   bookReadMs:count(metrics.bookReadMs),bookVerificationMs:count(metrics.bookVerificationMs)};
 }
 if(worldbookEntryCommit)report.worldbookEntryCommit={
  state:['saving','saved','error'].includes(worldbookEntryCommit.state)?worldbookEntryCommit.state:null,
  requested:count(worldbookEntryCommit.requested),changed:count(worldbookEntryCommit.changed),committed:count(worldbookEntryCommit.committed),
  error:worldbookEntryCommit.state==='error'?code(worldbookEntryCommit.error):null};
 return report;
}

const stages=new Set(['preparing','prepared','waiting','connected','thinking','receiving','buffered','received','validating','complete','error','stopped']);
const finishes=new Set(['stop','length','tool_calls','content_filter']);
function safeTasks(value){
 if(!object(value))return {status:'unavailable',report:null};
 const progress=object(value.progress)?value.progress:null,jobs=Array.isArray(value.jobs)?value.jobs:[];
 const response=progress?.responseDiagnostic;
 return {status:'available',report:{
  busy:!!value.busy,stage:stages.has(progress?.stage)?progress.stage:null,
  characters:count(progress?.characters),response:{
   present:!!progress,textPresent:typeof progress?.text==='string'&&progress.text.length>0,
   diagnosticPresent:object(response),httpStatus:Number.isSafeInteger(response?.httpStatus)&&response.httpStatus>=100&&response.httpStatus<=599?response.httpStatus:null,
   done:bool(response?.done),reasoningDetected:bool(response?.reasoningDetected),finishReason:finishes.has(response?.finishReason)?response.finishReason:null,
   accepted:false
  },
  jobs:{total:jobs.length,failed:jobs.filter(job=>['失败','未通过','error','failed'].includes(job?.status)).length,
   withErrorCode:jobs.filter(job=>typeof job?.code==='string').length,withResponse:jobs.filter(job=>job?.response!==undefined&&job?.response!==null).length,
   errorCodes:[...new Set(jobs.map(job=>job?.code).filter(value=>typeof value==='string'&&/^[A-Z][A-Z0-9_]{0,90}$/.test(value)))].sort()}
 }};
}

import {safeHealth} from './runtime-health.js';
export function safeRuntimeInspection({scene:sceneGuide,replyHealth,contextReading,workshop,synthesis,placements,reading,operation,tasks,services,initialization,worldline=null,nativeGeneration}={}){
 function safeManifest(input){
  const count=key=>Number.isSafeInteger(input?.[key])&&input[key]>=0?input[key]:0;
  const stage=['collecting','available','empty','error','unavailable','timeout'].includes(input?.stage)?input.stage:'unavailable';
  return {stage,code:manifestCodes.includes(input?.code)?input.code:'WORKSHOP_INVALID',packages:count('packages'),enabled:count('enabled'),dependencies:count('dependencies'),checked:count('checked')};
 }
 const safeLifecycle=input=>{
  const out={pending:input.pending===true,code:['OK','WORLD_OPEN_FAILED','WORLD_OPEN_STALE'].includes(input.code)?input.code:'WORLD_OPEN_UNKNOWN'};
  for(const key of ['boots','repeatBoots','opens','repeats','joined','unchanged','stale','failures'])out[key]=Number.isSafeInteger(input[key])&&input[key]>=0?input[key]:0;
  return out;
 };
 const releaseCodes=new Set(['OK','WORLDLINE_SCHEMA_CONFLICT','WORLDLINE_BLOCK_PARENT','WORLDLINE_EFFECT_PARENT','WORLDLINE_PANEL_RENDERER','REGISTRY_DUPLICATE','SAVE_CONFLICT']);
 const safeWorldline=value=>{if(!value)return null;const count=(key,source=value.workspace)=>Number.isSafeInteger(source?.[key])&&source[key]>=0?source[key]:0;return {...(value.watchlist?{watchlist:{dirty:value.watchlist.dirty===true,restores:count('restores',value.watchlist),failures:count('failures',value.watchlist),code:['WATCHLIST_DIRTY','WATCHLIST_SAVED','WATCHLIST_DISCARDED','WATCHLIST_SAVE_FAILED','WORLDLINE_STALE','SAVE_CONFLICT'].includes(value.watchlist.code)?value.watchlist.code:null}}:{}),...(value.release?{release:{checks:count('checks',value.release),blocked:count('blocked',value.release),restores:count('restores',value.release),code:releaseCodes.has(value.release.code)?value.release.code:'WORKSHOP_RELEASE_INVALID'}}:{}),...(value.manifest?{manifest:safeManifest(value.manifest)}:{}),...(value.lifecycle?{lifecycle:safeLifecycle(value.lifecycle)}:{}),...(value.programs?{programs:safeProgramSummary(value.programs)}:{}),workspace:{worldbook:Object.fromEntries(['exported','pages','assembled','blocked','reused'].map(key=>[key,count(key,value.workspace?.worldbook??{})])),packages:count('packages'),characters:count('characters'),forms:count('forms'),resources:count('resources'),panels:count('panels'),blocks:count('blocks'),effects:count('effects'),manualBindings:count('manualBindings'),soundBindings:count('soundBindings'),inactiveSounds:count('inactiveSounds'),soundIssue:count('inactiveSounds')?'AUDIO_BINDING_UNAVAILABLE':null,receiptReads:count('receiptReads')},panel:{mounted:typeof value.panel?.mounted==='string',generation:Number.isSafeInteger(value.panel?.generation)?value.panel.generation:0,subscriptions:Number.isSafeInteger(value.panel?.subscriptions)?value.panel.subscriptions:0,destroyed:!!value.panel?.destroyed},audio:{
  ...(Number.isSafeInteger(value.audio?.discardedShort)&&value.audio.discardedShort>0?{discardedShort:value.audio.discardedShort,shortCode:'AUDIO_SHORT_DISCARDED'}:{}),
  ...(Number.isSafeInteger(value.audio?.sharedAmbience)&&value.audio.sharedAmbience>0?{sharedAmbience:value.audio.sharedAmbience}:{}),
  autoMusic:!!value.audio?.autoMusic,manualQueue:!!value.audio?.manualQueue,preview:!!value.audio?.preview,progressive:!!value.audio?.progressive,topPlayer:!!value.audio?.topPlayer,showLyrics:!!value.audio?.showLyrics,lyricTracks:Number.isSafeInteger(value.audio?.lyricTracks)?value.audio.lyricTracks:0,failed:['AUDIO_SOURCE','AUDIO_STREAM'].includes(value.audio?.lastError),playing:!!value.audio?.playing,loading:!!value.audio?.loading,decodedVoices:Number.isSafeInteger(value.audio?.decodedVoices)?value.audio.decodedVoices:0,nativeVoices:Number.isSafeInteger(value.audio?.nativeVoices)?value.audio.nativeVoices:0},effects:{active:count('active',value.effects??{}),interrupted:count('interrupted',value.effects??{}),failed:count('failed',value.effects??{}),reduced:!!value.effects?.reduced,fullscreen:!!value.effects?.fullscreen}};};
 const report={operation:{active:!!operation},tasks:safeTasks(tasks),worldline:safeWorldline(worldline)};
 if(initialization){
  const block=report.initialization={code:['OK','ALREADY_STARTED','BLOCKED'].includes(initialization.code)?initialization.code:'UNKNOWN'};
  for(const key of ['previews','committed','replayed','blocked'])block[key]=count(initialization[key]);
 }
 if(services){
  const code=['OK','AUX_STALE','AUX_CANCELLED','AUX_FULL','AUX_TIMEOUT','AUX_ERROR'].includes(services.code)?services.code:'AUX_UNKNOWN';
  const block=report.services={code};
  for(const key of ['active','waiting','draining','limit','capacity','peak','started','completed','cancelled','stale','timeouts','failed','full','late'])block[key]=count(services[key]);
 }
 if(replyHealth)report.replyHealth=safeHealth(replyHealth);
 const synthesisState=entry=>({
  stage:['empty','collecting','available','error','unavailable','timeout'].includes(entry?.stage)?entry.stage:'unavailable',
  code:Object.hasOwn(synthesisCodes,entry?.code)?entry.code:'OK',requests:count(entry?.requests)
 });
 report.scenePreferences={
  stage:!sceneGuide?'empty':sceneGuide.code==='SCENE_J'?'available':'unavailable',
  code:['SCENE_J','SCENE_AUTHORED','SCENE_INCOMPLETE','SCENE_OUTSIDE'].includes(sceneGuide?.code)?sceneGuide.code:sceneGuide?'SCENE_INVALID':'SCENE_EMPTY',
  absorbed:count(sceneGuide?.absorbed),suspended:count(sceneGuide?.suspended)
 };
 report.contextReading={stage:contextReading?synthesisState(contextReading).stage:'empty',
  code:['CONTEXT_READ','CONTEXT_PREVIEW','CONTEXT_TIMEOUT','WORKSHOP_DATA'].includes(contextReading?.code)?contextReading.code:'OK',
  observed:contextReading?.observed===true,messages:count(contextReading?.messages),sections:count(contextReading?.sections),objects:count(contextReading?.objects),
  definitions:count(contextReading?.definitions),scales:count(contextReading?.scales),targets:count(contextReading?.targets),
  gameLines:count(contextReading?.gameLines),mapLines:count(contextReading?.mapLines)};
 report.workshop={stage:workshop?synthesisState(workshop).stage:'empty',code:workshopCodes.includes(workshop?.code)?workshop.code:'OK',saves:count(workshop?.saves),changed:count(workshop?.changed)};
 const flow=workshop?.flow;
 report.worldActions={stage:flow?synthesisState(flow).stage:report.workshop.stage==='available'?'empty':report.workshop.stage,
  code:['FLOW_RULE','FLOW_LOCKED','FLOW_DATA'].includes(flow?.code)?flow.code:'OK',
  slots:count(flow?.slots),pools:count(flow?.pools),draws:count(flow?.draws),actions:count(flow?.actions),triggers:count(flow?.triggers),timed:flow?.timed===true};
 report.timeline={stage:report.worldActions.stage,code:['TIME_LIMIT','TIME_POINT','TIME_EVENT','BALANCE_SHORT','BALANCE_VALUE','BALANCE_CAPACITY'].includes(flow?.code)?flow.code:report.worldActions.code,
  pending:count(flow?.jobs),cooldowns:count(flow?.cooldowns),fired:count(flow?.fired),retried:count(flow?.retried)};
 report.equipment={stage:flow?report.worldActions.stage:report.workshop.stage,code:report.workshop.code,slots:count(flow?.gearSlots),items:count(flow?.gearItems),equipped:count(flow?.equipped)};
 const manuscript=flow?.genesis;
 report.genesis={stage:manuscript?synthesisState(manuscript).stage:report.workshop.stage==='available'?'empty':report.workshop.stage,
  code:['GENESIS_SCHEMA','WORKSHOP_TIMEOUT'].includes(manuscript?.code)?manuscript.code:'OK',forms:count(manuscript?.forms),files:count(manuscript?.files),passed:count(manuscript?.passed),returned:count(manuscript?.returned)};
 const books=manuscript?.books;
 if(object(books)){
  const stage=['empty','collecting','available','error','timeout','unavailable'].includes(books.stage)?books.stage:'unavailable';
  report.genesisBooks={stage,code:['OK','GENESIS_BOOK_FORMAT','GENESIS_BOOK_WRITE','GENESIS_BOOK_STALE','WORKSHOP_TIMEOUT'].includes(books.code)?books.code:'GENESIS_BOOK_FORMAT'};
  for(const k of ['tables','entries','imports','exports','writes','installs'])report.genesisBooks[k]=count(books[k]);
 }
 const discussion=manuscript?.discussion;
 report.genesisDiscussion={stage:discussion?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:count(discussion?.stale)?'GENESIS_BASIS_STALE':'OK',opinions:count(discussion?.opinions),cited:count(discussion?.cited),stale:count(discussion?.stale)};
 const dispatch=manuscript?.commission;
 report.genesisCommission={stage:dispatch?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:dispatch?.localOnly===true?'GENESIS_LOCAL_ONLY':dispatch?.blocked===true?'GENESIS_PREVENTED':dispatch?.confirmed===true&&dispatch?.received!==true&&
   (dispatch?.issued===true||dispatch?.tracked!==true)?'GENESIS_UNCONFIRMED':dispatch?.review===true?'GENESIS_REVIEW':'OK',
  localOnly:dispatch?.localOnly===true,ready:dispatch?.ready===true,tracked:dispatch?.tracked===true,confirmed:dispatch?.confirmed===true,issued:dispatch?.issued===true,
  received:dispatch?.received===true,local:dispatch?.local===true,review:dispatch?.review===true,blocked:dispatch?.blocked===true,
  writable:count(dispatch?.writable),frozen:count(dispatch?.frozen),references:count(dispatch?.references)};
 if(manuscript?.names){
  const hits=count(manuscript.names.hits);
  report.genesisNames={stage:report.genesis.stage,code:hits?'GENESIS_NAMES_REVIEW':'OK',hits,partial:manuscript.names.partial===true};
 }
 const revision=manuscript?.revision;
 report.genesisRevision={stage:revision?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:count(revision?.waiting)?'GENESIS_REVISION_PENDING':revision?.same===true?'GENESIS_REVISION_SAME':
   count(revision?.phrases)||count(revision?.numbers)||count(revision?.repeats)||count(revision?.paths)?'GENESIS_REVISION_DETAIL':'OK',
  waiting:count(revision?.waiting),candidates:count(revision?.candidates),compared:revision?.compared===true,
  same:revision?.same===true,phrases:count(revision?.phrases),numbers:count(revision?.numbers)};
 if(revision?.compared===true&&Object.hasOwn(revision,'repeats')){
  report.genesisRevision.repeats=count(revision.repeats);
  report.genesisRevision.paths=count(revision.paths);
 }
 const scene=manuscript?.scene;
 report.genesisScene={stage:scene?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:count(scene?.bleeds)?'GENESIS_SCENE_BLEED':count(scene?.blocked)?'GENESIS_SCENE_BLOCKED':'OK',
  signals:count(scene?.signals),samples:count(scene?.samples),moves:count(scene?.moves),blocked:count(scene?.blocked),bleeds:count(scene?.bleeds)};
 const portrayal=manuscript?.portrayal;
 report.genesisPortrayal={stage:portrayal?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:count(portrayal?.echoes)?'GENESIS_PORTRAYAL_ECHO':'OK',subjects:count(portrayal?.subjects),
  filled:count(portrayal?.filled),paired:count(portrayal?.paired),echoes:count(portrayal?.echoes)};
 const materials=manuscript?.materials;
 report.genesisMaterials={stage:materials?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:materials?.over===true?'GENESIS_INPUT_LIMIT':materials?.failed===true?'GENESIS_COUNT_UNAVAILABLE':'OK',
  selected:count(materials?.selected),characters:count(materials?.characters),waiting:count(materials?.waiting),
  units:count(materials?.units),checked:materials?.checked===true,tokens:count(materials?.tokens),limit:count(materials?.limit)};
 const motifs=manuscript?.motifs;
 report.genesisMotifs={stage:motifs?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:count(motifs?.echoes)?'GENESIS_MOTIF_ECHO':'OK',themes:count(motifs?.themes),fields:count(motifs?.fields),
  unfilled:count(motifs?.unfilled),echoes:count(motifs?.echoes)};
 const identity=manuscript?.identity;
 if(identity){
  const stage=synthesisState(identity).stage;
  report.genesisIdentity={stage,code:stage==='timeout'?'WORKSHOP_TIMEOUT':stage==='error'?'GENESIS_IDENTITY_READ':
   identity.stale===true?'GENESIS_IDENTITY_STALE':count(identity.same)?'GENESIS_IDENTITY_SHARED_NAME':'OK',
   matches:count(identity.matches),same:count(identity.same),detail:identity.detail===true,more:identity.more===true};
 }
 const composition=manuscript?.composition;
 report.genesisComposition={stage:composition?report.genesis.stage:report.genesis.stage==='available'?'empty':report.genesis.stage,
  code:composition?.conflict===true?'GENESIS_COMPOSITION':count(composition?.missing)?'GENESIS_FORM_MISSING':'OK',
  forms:count(composition?.forms),groups:count(composition?.groups),missing:count(composition?.missing),
  ...(composition?.objectParts!=null?{objectParts:count(composition.objectParts)}:{})};
 const opening=flow?.opening;
 report.actorOpening={stage:opening?synthesisState(opening).stage:report.workshop.stage==='available'?'empty':report.workshop.stage,
  code:['ACTOR_DATA','WORKSHOP_TIMEOUT'].includes(opening?.code)?opening.code:'OK',changes:count(opening?.changes),skipped:count(opening?.skipped),unknown:count(opening?.unknown)};
 report.floorEditor={stage:flow?.floors?report.worldActions.stage:report.workshop.stage,code:report.workshop.code,level:count(flow?.floors?.level),levels:count(flow?.floors?.levels),custom:flow?.floors?.custom===true,actors:count(flow?.floors?.actors)};
 report.mediaWorkshop={stage:flow?.media?report.worldActions.stage:report.workshop.stage==='available'?'empty':report.workshop.stage,code:report.workshop.code,references:count(flow?.media?.references),configured:flow?.media?.configured===true,facades:count(flow?.media?.facades),parts:count(flow?.media?.parts),bindings:count(flow?.media?.bindings),drawnActors:count(flow?.media?.drawnActors),drawnTiles:count(flow?.media?.drawnTiles),drawnProps:count(flow?.media?.drawnProps)};
 report.actorRegistry={stage:report.worldActions.stage==='available'&&flow?.registered!==true?'empty':report.worldActions.stage,
  code:['ACTOR_RULE','ACTOR_DATA','ACTOR_LOCKED'].includes(flow?.code)?flow.code:'OK',
  actors:count(flow?.actorCount),skills:count(flow?.actorSkills),statuses:count(flow?.actorStatuses),
  attributes:count(flow?.actorAttributes),resources:count(flow?.actorResources),active:count(flow?.actorActive),used:count(flow?.actorUsed)}
 report.residentActions={stage:report.worldActions.stage,active:flow?.agency===true,residents:count(flow?.residents),pending:count(flow?.pending)};
 if(synthesis)report.synthesis={
  ...synthesisState(synthesis),active:synthesis.active===true,played:count(synthesis.played),stopped:count(synthesis.stopped),
  offline:{...synthesisState(synthesis.offline),loaded:synthesis.offline?.loaded===true,hits:count(synthesis.offline?.hits),cached:count(synthesis.offline?.cached),imports:count(synthesis.offline?.imports)},
  image:{...synthesisState(synthesis.image),retrieved:count(synthesis.image?.retrieved),previews:count(synthesis.image?.previews)}
 };
 if(placements){
  const values=Object.values(placements);
  const floor=values.filter(v=>v==='floor').length,journey=values.filter(v=>v==='ball').length;
  const disabled=values.filter(v=>v==='off-ball'||v==='off-floor').length;
  report.extensions={floor,journey,disabled,code:floor+journey+disabled===values.length?'OK':'WORLDLINE_EXTRA_PLACEMENT'};
 }
 if(reading)report.reading={sky:!!reading.sky,taps:count(reading.tapBursts),trails:count(reading.trails),
  errors:count(reading.touchErrors),code:reading.failed?'READING_SKY_FAILED':reading.touchErrors?'READING_TOUCH_FAILED':'OK'};
 if(reading&&typeof reading.waterReduced==='boolean'){
  report.reading.waterReduced=reading.waterReduced;
  report.reading.waterChanges=count(reading.waterChanges);
 }
 if(nativeGeneration){
  const timings=nativeGeneration.timings;
  report.nativeGeneration={controlRefreshes:count(nativeGeneration.controlRefreshes),previewsDeferred:count(nativeGeneration.previewsDeferred),finalChecks:count(nativeGeneration.finalChecks),finalFailures:count(nativeGeneration.finalFailures)};
  const duration=value=>Number.isSafeInteger(value)&&value>=0?value:null;
  if(object(nativeGeneration.decorations)){
   const d=nativeGeneration.decorations;
   report.nativeGeneration.decorations={holds:count(d.holds),held:bool(d.held),timeouts:count(d.timeouts),errors:count(d.errors),code:count(d.errors)?'DECORATION_ERROR':count(d.timeouts)?'DECORATION_TIMEOUT':'OK'};
  }
  if(object(timings))report.nativeGeneration.timings={
   activationMs:duration(timings.activationMs),sidePreparationMs:duration(timings.sidePreparationMs),matrixPreparationMs:duration(timings.matrixPreparationMs),
   hostAssemblyMs:duration(timings.hostAssemblyMs),finalValidationMs:duration(timings.finalValidationMs),settlementMs:duration(timings.settlementMs),finalPresetReused:bool(timings.finalPresetReused)
  };
  if(Object.hasOwn(nativeGeneration,'effort')){
   const effort=nativeGeneration.effort;
   report.nativeGeneration.reasoning={automatic:effort==='auto',low:effort==='low',code:typeof effort==='string'&&effort?'OK':'PRESET_EFFORT_UNAVAILABLE'};
  }
  if(nativeGeneration.delivery)report.nativeGeneration.delivery=safeSectionDelivery(nativeGeneration.delivery);
  if(nativeGeneration.response)report.nativeGeneration.response=safeMainResponse(nativeGeneration.response);
  const capture=nativeGeneration.capture;
  if(object(capture)){
   const status=['pending','receiving','complete','network_error','cancelled','read_error','unavailable'].includes(capture.status)?capture.status:'unavailable';
   report.nativeGeneration.capture={status,bytes:count(capture.bytes),http:duration(capture.http),
    code:status==='network_error'?'NETWORK_ERROR':status==='read_error'?'READ_ERROR':status==='cancelled'?'CANCELLED':status==='unavailable'?'UNREADABLE':duration(capture.http)>=400?'HTTP_ERROR':status==='complete'?'OK':null};
  }
  const display=nativeGeneration.displayRules;
  if(object(display))report.nativeGeneration.displayRules={refreshes:count(display.refreshes),staticChecks:count(display.staticChecks),revision:count(display.revision)};
  const history=nativeGeneration.history;
  if(object(history?.branches)){
   const b=history.branches,blocked=count(b.blocked);
   report.nativeGeneration.branches={prepared:count(b.prepared),removed:count(b.removed),blocked,
    ...(typeof b.inheritedPrograms==='number'?{inheritedPrograms:count(b.inheritedPrograms)}:{}),
    rewinds:count(b.rewinds),unchanged:count(b.unchanged),code:blocked?'FORK_BLOCKED':'OK'};
  }
  if(object(history?.review)){
   const r=history.review;
   const sceneClockRows=count(r.sceneClockRows),captionMatches=count(r.captionMatches),captionConflicts=count(r.captionConflicts);
   const proposalFailures=count(r.proposalFailures),proposalEnumErrors=count(r.proposalEnumErrors);
   const proposalRepeats=count(r.proposalRepeats);
   const toCells=count(r.toCells),toArchive=count(r.toArchive),duplicateCopies=count(r.duplicateCopies);
   const optionalCitations=count(r.optionalCitations),archiveCitationErrors=count(r.archiveCitationErrors);
   report.nativeGeneration.review={proposalRepeats,repeatCode:proposalRepeats?'PROPOSAL_REPEAT_EVIDENCE':null,proposalFailures,proposalEnumErrors,proposalCode:proposalEnumErrors?'ENUM_VALUE':proposalFailures?'PROPOSAL_VALIDATION':null,
    activeDirectives:count(r.activeDirectives),scopedDirectives:count(r.scopedDirectives),strengthDirectives:count(r.strengthDirectives),
    preferenceCode:count(r.activeDirectives)?'TEXT_PREFERENCES_ACTIVE':null,
    toCells,toArchive,duplicateCopies,routeCode:toCells+toArchive?'REVIEW_FORM_ROUTED':null,
    optionalCitations,archiveCitationErrors,citationCode:archiveCitationErrors?'ARCHIVE_EVIDENCE':optionalCitations?'REVIEW_CITATION_OPTIONAL':null,
    sceneClockRows,sceneClockCode:sceneClockRows?'REVIEW_SCENE_TIME_READONLY':null,
    captionMatches,captionConflicts,captionCode:captionConflicts?'FORM_CAPTION_UNRESOLVED':captionMatches?'FORM_CAPTION_MATCH':null,
    snapshotReuses:count(r.snapshotReuses),deferred:count(r.deferred),catalogs:count(r.catalogs),indexBuilds:count(r.indexBuilds),
    fieldJobs:count(r.fieldJobs),settlementJobs:count(r.settlementJobs),checkReuses:count(r.checkReuses),staleDrops:count(r.staleDrops),failures:count(r.failures),
    code:count(r.failures)?'REVIEW_TASK_ERROR':count(r.staleDrops)?'REVIEW_STALE':'OK'};
  }
  if(object(history))report.nativeGeneration.history={
   identitySaves:count(history.identitySaves),identitySaveFailures:count(history.identitySaveFailures),archiveReuses:count(history.archiveReuses),preassemblyReady:count(history.preassemblyReady),preassemblyHits:count(history.preassemblyHits),preassemblyMisses:count(history.preassemblyMisses),preassemblyErrors:count(history.preassemblyErrors),
   deskBatches:count(history.deskBatches),deskPrepared:count(history.deskPrepared),deskWriteReuses:count(history.deskWriteReuses),phonePresence:count(history.phonePresence),phoneWriteReuses:count(history.phoneWriteReuses),mailNoReply:count(history.mailNoReply),
   sharedHeadReads:count(history.sharedHeadReads),...(count(history.materialReprojects)?{materialReprojects:count(history.materialReprojects)}:{}),...(count(history.deliveryReuses)?{deliveryReuses:count(history.deliveryReuses)}:{}),mediaHeadHits:count(history.mediaHeadHits),replyBreaks:count(history.replyBreaks),uiYields:count(history.uiYields),recallCandidates:count(history.recallCandidates),recallPicked:count(history.recallPicked),recallAxes:count(history.recallAxes),recallPreferences:count(history.recallPreferences),asyncHistory:count(history.asyncHistory),exactHistoryChecks:count(history.exactHistoryChecks),appendedTurnReads:count(history.appendedTurnReads),emptyTurnReads:count(history.emptyTurnReads),bodyUnreadable:count(history.bodyUnreadable),lastBodyCode:['OK','BODY_UNREADABLE','BODY_JOINED','BODY_UNTRIMMED','BODY_CLOSED','HEAD_UNVERIFIED','TAIL_UNVERIFIED','EMPTY'].includes(history.lastBodyCode)?history.lastBodyCode:null,
   ...(history.lastBodyCode==='BODY_UNREADABLE'&&history.lastBodyIssue?{lastBodyIssue:safeHistoryIssue(history.lastBodyIssue)}:{})
  };
 }
 return report;
}

async function readBlock(read,timeout,onLateValue){
 if(typeof read!=='function')return pendingBlock('unavailable');
 const started=Date.now();let timer;
 const work=Promise.resolve().then(read),expiry=new Promise(resolve=>{timer=setTimeout(()=>resolve({status:'timeout',error:'DIAGNOSTIC_TIMEOUT',value:null}),timeout);});
 const result=await Promise.race([
  work.then(value=>({status:value===null||value===undefined?'empty':'available',error:null,value:value??null}),error=>({status:'error',error:code(error?.code),value:null})),expiry
 ]);
 clearTimeout(timer);
 if(result.status==='timeout')work.then(value=>onLateValue?.(value)).catch(()=>{});
 return {status:result.status,error:result.error,elapsedMs:Math.max(0,Date.now()-started),report:result.value};
}

export async function collectInspectionReport({version,managed=false,readDisplay,readData,readRuntime,timeout=2000,now=()=>new Date(),onLateDisplay}={}){
 const limit=Number.isFinite(timeout)?Math.max(1,Math.min(5000,timeout)):2000;
 const [display,data,runtime]=await Promise.all([
  readBlock(readDisplay,limit,onLateDisplay),
  readBlock(readData,limit),
  readBlock(readRuntime,limit)
 ]);
 return {schema:INSPECTION_SCHEMA,version:String(version??'unknown'),createdAt:now().toISOString(),managedSurface:!!managed,display,data,runtime,boundaries:boundaries()};
}

export function inspectionReportSummary(report){
 const labels={collecting:'收集中',available:'已完成',empty:'空',unavailable:'不可用',error:'错误',timeout:'超时'};
 const blocks=[['显示',report?.display],['数据',report?.data],['运行时',report?.runtime]].map(([name,block])=>`${name}：${labels[block?.status]??'不可用'}${block?.error?'（'+code(block.error)+'）':''}`);
 const archive=report?.display?.report?.archiveLinkInspection;
 if(archive?.assessment)blocks.push('Tooltips：'+String(archive.assessment));
 return blocks.join('；');
}

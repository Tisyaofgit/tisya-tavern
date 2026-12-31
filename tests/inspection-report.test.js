import test from 'node:test';
import assert from 'node:assert/strict';
import {INSPECTION_SCHEMA,pendingInspectionReport,collectInspectionReport,safeDataInspection,safeRuntimeInspection,inspectionReportSummary} from '../inspection-report.js';

test('safety projections retain useful counts and fixed states without host ids, prose or variable values',()=>{
 const data=safeDataInspection({selection:{status:'宿主调用未返回',target:{characterId:'PRIVATE_CHARACTER',chatId:'PRIVATE_CHAT'},chatEvents:2,contentCommits:1,lastContent:4,matchesCharacter:false,matchesChat:false,current:{characterId:'PRIVATE_CHARACTER',chatId:'PRIVATE_CHAT',messageCount:8,hasIntegrity:true}},database:{revision:7,contextKey:'PRIVATE_CONTEXT',state:{tables:{T_SYS_ENTITIES:{PRIVATE_RECORD:{values:{name:'PRIVATE_NAME',description:'PRIVATE_PROSE'}}},other:{x:{values:{secret:'PRIVATE_VALUE'}}}}}},workspace:{hits:4,diskHits:2,misses:1,coalesced:3,workspaceHits:2,dirty:0,pending:1,inflight:0,unsaved:1,privateValue:'PRIVATE_WORKSPACE'}});
 assert.equal(data.selection.report.state,'HOST_PENDING');assert.equal(data.selection.report.lastContent,4);assert.equal(data.selection.report.current.messageCount,8);
 assert.equal(data.database.revision,7);assert.equal(data.database.recordCount,2);assert.equal(data.database.byTable.T_SYS_ENTITIES,1);assert.equal(data.database.byTable.OTHER,1);
 assert.equal(data.workspace.status,'available');assert.deepEqual(data.workspace.report,{storySkipped:0,storyReads:0,storyShared:0,storyStale:0,workerCompleted:0,workerFallbacks:0,workerTimeouts:0,workerCode:'IDLE',hits:4,diskHits:2,misses:1,coalesced:3,workspaceHits:2,archiveHeads:0,checkpointHits:0,checkpointFallbacks:0,replyMediaHits:0,appendProjections:0,persistDeferrals:0,worldReads:0,worldHits:0,worldStale:0,worldErrors:0,worldCode:'OK',journeyReads:0,journeyShared:0,journeyStale:0,journeyErrors:0,journeyCode:'OK',serializedInputs:0,sharedInputKeys:0,sharedBundleReads:0,sharedDatabaseViews:0,sharedProjectionReads:0,shortWorkspaceReads:0,dirty:0,pending:1,inflight:0,unsaved:1});
 const runtime=safeRuntimeInspection({operation:{label:'PRIVATE_OPERATION'},tasks:{busy:true,progress:{stage:'error',characters:123,text:'PRIVATE_FAILED_REPLY',responseDiagnostic:{httpStatus:200,done:true,reasoningDetected:false,finishReason:'length',contentType:'PRIVATE_CONTENT_TYPE'}},jobs:[{task:'PRIVATE_TASK',status:'失败',detail:'PRIVATE_DETAIL',code:'CELL_FAILED',response:{text:'PRIVATE_JOB_REPLY'},stack:'PRIVATE_STACK'}]},worldline:{workspace:{packages:2,resources:4,panels:1},panel:{mounted:'PRIVATE_PANEL',subscriptions:1},audio:{playing:true,track:'PRIVATE_TRACK'},effects:{active:1}}});
 assert.equal(runtime.operation.active,true);assert.equal(runtime.tasks.report.stage,'error');assert.equal(runtime.tasks.report.characters,123);assert.equal(runtime.tasks.report.response.finishReason,'length');assert.deepEqual(runtime.tasks.report.jobs.errorCodes,['CELL_FAILED']);assert.equal(runtime.worldline.workspace.packages,2);assert.equal(runtime.worldline.panel.mounted,true);assert.equal(runtime.worldline.audio.playing,true);
 const json=JSON.stringify({data,runtime});assert.doesNotMatch(json,/PRIVATE_|PRIVATE-/);assert(!json.includes('contentType'));
});

test('unified collection reaches terminal states independently and reports empty, unavailable and timeout',async()=>{
 let disposed=0,finish;const waiting=new Promise(resolve=>{finish=resolve;});
 const report=await collectInspectionReport({version:'test',managed:true,timeout:5,readDisplay:()=>waiting,onLateDisplay:value=>value?.dispose?.(),readData:async()=>null});
 assert.equal(report.schema,INSPECTION_SCHEMA);assert.equal(report.display.status,'timeout');assert.equal(report.display.error,'DIAGNOSTIC_TIMEOUT');assert.equal(report.data.status,'empty');assert.equal(report.runtime.status,'unavailable');
 finish({dispose:()=>{disposed++;}});await new Promise(resolve=>setTimeout(resolve,0));assert.equal(disposed,1);
 const summary=inspectionReportSummary(report);assert.match(summary,/显示：超时/);assert.match(summary,/数据：空/);assert.match(summary,/运行时：不可用/);
});

test('archive diagnostics expose read reuse and byte verification as counts only',()=>{
 const {archive}=safeDataInspection({archive:{status:'saved',name:'PRIVATE_BOOK',metrics:{commitBundleReuses:1,exactReadbacks:1,writes:1,sharedBlockHashes:452,localReadMs:373,bookVerificationMs:108,bundle:'PRIVATE_BUNDLE'}}});
 assert.equal(archive.commitBundleReuses,1);assert.equal(archive.exactReadbacks,1);assert.equal(archive.writes,1);
 assert.equal(archive.sharedBlockHashes,452);assert.equal(archive.localReadMs,373);assert.equal(archive.bookVerificationMs,108);
 assert.doesNotMatch(JSON.stringify(archive),/PRIVATE_/);
});

test('offstage diagnostics count business state without exposing task or gauge values',()=>{
 const state={tables:{
  T_SYS_OFFSTAGE_RULES:{PRIVATE_RULE:{values:{enabled:true,name:'PRIVATE_SLOT'}}},
  T_DYN_ENTITY_GAUGES:{PRIVATE_GAUGE:{values:{native_ref:'offstage:PRIVATE_RULE',value:729}}},
  T_DYN_TASKS:{PRIVATE_TASK:{values:{source:'PRIVATE_TEXT',status:'接受'},metadata:{offstage_slot_task:true}}},
  T_DYN_ACTIVITIES_LIFELINES:{PRIVATE_ACTIVITY:{values:{status:'等待',task_ref:'PRIVATE_TASK'}}}
 }};
 state.tables.T_PREF_WORLDLINE={'worldline:current':{values:{feature_gates:{'physiology.excretion':true,'physiology.refractory':true,PRIVATE_GATE:'PRIVATE_VALUE'}},states:{feature_gates:'known'}}};
 const before=structuredClone(state);
 const {offstage,physiology}=safeDataInspection({database:{state}});
 assert.deepEqual(offstage,{rules:1,gauges:1,pending_tasks:1,candidate_activities:1,routines_running:0,routines_completed:0,windows:0});
 assert.doesNotMatch(JSON.stringify(offstage),/PRIVATE_|729/);
 assert.deepEqual(physiology,{excretion:true,intimacy:false,refractory:false,cycle:false,breeding:false});
 assert.deepEqual(state,before);
});

test('native generation timings contain only fixed phase measurements',()=>{
 const report=safeRuntimeInspection({nativeGeneration:{controlRefreshes:2,finalChecks:1,timings:{activationMs:33,hostAssemblyMs:254,finalPresetReused:true,request:'PRIVATE_PAYLOAD'},history:{identitySaves:3,identitySaveFailures:1,archiveReuses:2,identity:'PRIVATE_UID',recallCandidates:8,recallPicked:3,recallAxes:1,recallPreferences:2,recallTrace:{name:'PRIVATE_RECALL'},bodyUnreadable:1,lastBodyCode:'PRIVATE_CODE'}}});
 assert.equal(report.nativeGeneration.controlRefreshes,2);assert.equal(report.nativeGeneration.finalChecks,1);assert.equal(report.nativeGeneration.timings.activationMs,33);
 assert.equal(report.nativeGeneration.timings.hostAssemblyMs,254);assert.equal(report.nativeGeneration.timings.finalPresetReused,true);
 assert.deepEqual(report.nativeGeneration.history,{identitySaves:3,identitySaveFailures:1,archiveReuses:2,preassemblyReady:0,preassemblyHits:0,preassemblyMisses:0,preassemblyErrors:0,deskBatches:0,deskPrepared:0,deskWriteReuses:0,phonePresence:0,phoneWriteReuses:0,mailNoReply:0,sharedHeadReads:0,mediaHeadHits:0,replyBreaks:0,uiYields:0,recallCandidates:8,recallPicked:3,recallAxes:1,recallPreferences:2,asyncHistory:0,exactHistoryChecks:0,appendedTurnReads:0,emptyTurnReads:0,bodyUnreadable:1,lastBodyCode:null});
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
});

test('one fixed-code block failure does not erase successful display and runtime blocks',async()=>{
 const pending=pendingInspectionReport({version:'test'});assert.equal(pending.display.status,'collecting');assert.equal(pending.boundaries.responseTextIncluded,false);
 const report=await collectInspectionReport({version:'test',readDisplay:async()=>({archiveLinkInspection:{assessment:'snapshot-error'}}),readData:async()=>{throw Object.assign(Error('PRIVATE_ERROR'),{code:'DATABASE_READ_FAILED'});},readRuntime:()=>({operation:null,tasks:{busy:false,jobs:[]}})});
 assert.equal(report.display.status,'available');assert.equal(report.data.status,'error');assert.equal(report.data.error,'DATABASE_READ_FAILED');assert.equal(report.runtime.status,'available');
 assert.match(inspectionReportSummary(report),/Tooltips：snapshot-error/);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_ERROR/);
});

test('reading inspection records only counts, booleans and fixed failure codes',()=>{
 const report=safeRuntimeInspection({reading:{sky:true,tapBursts:12,trails:5,touchErrors:1,text:'PRIVATE',url:'PRIVATE'}});
 assert.deepEqual(report.reading,{sky:true,taps:12,trails:5,errors:1,code:'READING_TOUCH_FAILED'});
 assert(!JSON.stringify(report).includes('PRIVATE'));
});

test('扩展位置诊断仅统计开关和去向',()=>{
 const value=safeRuntimeInspection({placements:{PRIVATE_NAME:'floor',letter:'ball',hidden:'off-floor',x:'off-ball'}});
 assert.deepEqual(value.extensions,{floor:1,journey:1,disabled:2,code:'OK'});
 assert.doesNotMatch(JSON.stringify(value),/PRIVATE_NAME|letter|off-floor/);
 assert.equal(safeRuntimeInspection({placements:{x:'PRIVATE_LOCATION'}}).extensions.code,'WORLDLINE_EXTRA_PLACEMENT');
});

test('mail setting save inspection emits only counts and a fixed failure code',()=>{
 const mail={status:'available',settings:{pending:1,queued:2,saved:3,failed:1,error:'PRIVATE_ERROR',prefs:'PRIVATE_PREF',author:'PRIVATE_PERSON'}};
 const before=structuredClone(mail),data=safeDataInspection({mail});
 assert.deepEqual(data.journeyMail.settings,{pending:1,queued:2,saved:3,failed:1,error:'MAIL_SETTINGS_SAVE_FAILED'});
 assert.doesNotMatch(JSON.stringify(data),/PRIVATE_/);assert.deepEqual(mail,before);
});

test('form numbering diagnostic reports only counts, without touching an old workspace',()=>{
 const state={tables:{T_CHAR_DOSSIER:{privateKey:{values:{name:'PRIVATE_NAME'}},other:{values:{}},shadow:{metadata:{phone_projection:true}}},T_DYN_EVENTS:{evt:{values:{}}},T_SYS_CHANGE_LOG:{log:{}}},schema:{},runtime:{form_numbers:{$T_CHAR_DOSSIER:{prefix:'Ch',last:1,rows:{$other:1}}}}};
 const before=structuredClone(state);
 const report=safeDataInspection({database:{state}});
 assert.deepEqual(report.database.formNumbers,{types:1,assigned:1,blockedArchives:0,missing:2,error:'FORM_NUMBERS_MISSING'});
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_NAME|privateKey/);assert.deepEqual(state,before);
 assert.deepEqual(safeDataInspection({database:{state:{tables:{},schema:{},runtime:{}}}}).database.formNumbers,{types:0,assigned:0,blockedArchives:0,missing:0,error:null});
 assert.equal(safeDataInspection({database:{}}).database.formNumbers.missing,null);
});

test('character origin inspection isolates duplicate and dangling links without disclosing identities',()=>{
 const link=(owner,id)=>({values:{owner_table:'T_SYS_ENTITIES',owner_field:'origin_record_ref',owner_row_uuid:owner,target_table:'T_CHAR_DOSSIER',target_row_uuid:id}});
 const tables={T_SYS_ENTITIES:{PRIVATE_A:{values:{}},PRIVATE_B:{values:{}}},T_CHAR_DOSSIER:{PRIVATE_D:{values:{name:'PRIVATE_NAME'}}},M_FIELD_REFERENCES:{}};
 const check=()=>safeDataInspection({database:{state:{tables,runtime:{},schema:{}}}}).characterOrigins;
 assert.equal(check().status,'empty');
 tables.M_FIELD_REFERENCES.first=link('PRIVATE_A','PRIVATE_D');
 assert.deepEqual(check(),{status:'available',links:1,duplicates:0,missing:0,error:null});
 tables.M_FIELD_REFERENCES.missing=link('PRIVATE_B','PRIVATE_UNRESOLVED');
 assert.equal(check().error,'CHARACTER_ORIGIN_MISSING');
 tables.M_FIELD_REFERENCES.duplicate=link('PRIVATE_B','PRIVATE_D');
 const before=structuredClone(tables);
 assert.deepEqual(check(),{status:'available',links:2,duplicates:1,missing:1,error:'CHARACTER_IDENTITY_AMBIGUOUS'});
 assert.doesNotMatch(JSON.stringify(check()),/PRIVATE_/);assert.deepEqual(before,tables);
});

test('initial binding diagnostic separates a moved reservation from a fork and exports no file or owner',()=>{
 const binding={chat_uid:'PRIVATE_ID',owner_chat_key:'PRIVATE_TEMP',enabled:false,binding_pending:{kind:'initial',source:'PRIVATE_BODY'}};
 const before=structuredClone(binding),read=(value,key='PRIVATE_FINAL')=>safeDataInspection({binding:value,currentKey:key}).chatBinding;
 assert.deepEqual(read(binding),{status:'collecting',enabled:false,ownerChanged:true,initial:true,fork:false,error:'INITIAL_OWNER_CHANGED'});
 assert.equal(read(undefined).status,'empty');assert.equal(read(binding,null).status,'unavailable');
 assert.equal(read({...binding,binding_pending:{kind:'fork'}}).fork,true);
 assert.equal(read({...binding,binding_pending:null}).status,'error');
 assert.equal(read({...binding,binding_pending:null,enabled:true},'PRIVATE_TEMP').status,'available');
 assert.doesNotMatch(JSON.stringify(read(binding)),/PRIVATE/);assert.deepEqual(binding,before);
});

test('mail gift diagnostics tolerate reordered fields and exclude all form and message content',()=>{
 const fields=[{key:'other',label:'PRIVATE_FIELD'},{key:'category',label:'分类'},{key:'unidentified_sensory_desc',label:'未鉴定感官描述'},{key:'name',label:'名称'}];
 const mail={status:'available',body:'PRIVATE_CONTENT'},read=()=>safeDataInspection({mail,database:{state:{schema:{T_STATIC_ITEMS_SKILLS:{fields}}}}}).journeyMail.giftForm;
 const before=structuredClone(fields);
 assert.deepEqual(read(),{status:'available',matched:3,error:null});
 assert.deepEqual(fields,before);
 fields.pop();
 assert.deepEqual(read(),{status:'error',matched:2,error:'MAIL_GIFT_FORM_FIELDS'});
 assert.equal(safeDataInspection({mail}).journeyMail.giftForm.status,'unavailable');
});

test('native music attachment inspection counts fixed codes without exposing audio IDs',()=>{
 const database={state:{tables:{},runtime:{warnings:[{code:'REPLY_NATIVE_AUDIO_TAIL',message:'PRIVATE_TRACK',source_key:'PRIVATE_ID'},{code:'OTHER'},null]}}};
 const before=structuredClone(database),report=safeDataInspection({database});
 assert.deepEqual(report.nativeAudio,{status:'available',attachments:1});
 assert.equal(safeDataInspection({database:{state:{tables:{}}}}).nativeAudio.attachments,0);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);assert.deepEqual(database,before);
});

test('identity inspection contains only counts, fixed codes and booleans',()=>{
 const raw={personaCount:3,sourceCount:7,sourceSelected:true,nativeAvailable:true,profile:'PRIVATE_ROLE',id:'PRIVATE_ID',authorText:'PRIVATE_CONTENT',error:'PRIVATE_REASON'};
 const before=structuredClone(raw),read=identity=>safeDataInspection({identity}).identity;
 assert.equal(read().status,'unavailable');assert.equal(read({personaCount:0}).status,'empty');
 assert.equal(read(raw).layout,null);
 const clipped=read({...raw,layout:{clippedPx:826,openSections:2,content:'PRIVATE_WISH'}});
 assert.deepEqual(clipped.layout,{clippedPx:826,overflowPx:0,openSections:2});
 assert.equal(read({...raw,layout:{overflowPx:25}}).error,'IDENTITY_FORM_TOO_WIDE');
 assert.equal(clipped.error,'IDENTITY_FORM_CLIPPED');assert.doesNotMatch(JSON.stringify(clipped),/PRIVATE/);
 assert.equal(read({...raw,layout:{clippedPx:0}}).error,null);
 assert.equal(read(raw).personaCount,3);assert.equal(read(raw).sourceCount,7);assert.equal(read(raw).sourceSelected,true);
 for(const [key,value,code]of [['authorSavePending',true,'IDENTITY_SOURCE_UNCONFIRMED'],['nativeAvailable',false,'IDENTITY_NATIVE_UNAVAILABLE'],['selectionPending',true,'IDENTITY_SELECTION_PENDING'],['creationPending',true,'IDENTITY_CREATION_PENDING']]){
  const report=read({...raw,[key]:value});assert.equal(report.error,code);assert.equal(report.status,'error');assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 }
 assert.deepEqual(raw,before);
});

test('preset inspection identifies automatic and low effort without exporting a raw parameter',()=>{
 const read=effort=>safeRuntimeInspection({nativeGeneration:{effort}}).nativeGeneration.reasoning;
 assert.deepEqual(read('auto'),{automatic:true,low:false,code:'OK'});
 assert.deepEqual(read('low'),{automatic:false,low:true,code:'OK'});
 assert.equal(read(undefined).code,'PRESET_EFFORT_UNAVAILABLE');
 assert.doesNotMatch(JSON.stringify(read('PRIVATE_VALUE')),/PRIVATE_VALUE/);
});

test('scene, departure and cognition checks expose broken link counts only',()=>{
 const tables={T_DYN_SCENE_PARTICIPANTS:{x:{values:{scene_ref:'PRIVATE_SCENE',departure_event_ref:null}}},
  T_DYN_SCENE_SPACE:{PRIVATE_SCENE:{}},T_DYN_COGNITION:{PRIVATE_FIRST:{},new:{values:{supersedes_ref:'PRIVATE_FIRST'}}}};
 const inspect=()=>safeDataInspection({database:{state:{tables}}}).database.formReferences;
 const before=structuredClone(tables);
 assert.deepEqual(inspect(),{status:'available',checked:2,missing:0,error:null});
 assert.deepEqual(tables,before);
 tables.T_DYN_SCENE_PARTICIPANTS.x.values.departure_event_ref='PRIVATE_MISSING';
 assert.deepEqual(inspect(),{status:'error',checked:3,missing:1,error:'FORM_REFERENCE'});
 assert.doesNotMatch(JSON.stringify(inspect()),/PRIVATE/);
});

test('history diagnostics preserve known closed-body recovery states without exposing raw tail data',()=>{
 for(const code of ['HEAD_UNVERIFIED','TAIL_UNVERIFIED','BODY_CLOSED','BODY_UNTRIMMED','BODY_JOINED','BODY_UNREADABLE']){
  const report=safeRuntimeInspection({nativeGeneration:{history:{uiYields:2,replyBreaks:1,lastBodyCode:code,detail:'PRIVATE_TAIL'}}});
  assert.equal(report.nativeGeneration.history.lastBodyCode,code);
  assert.equal(report.nativeGeneration.history.uiYields,2);assert.equal(report.nativeGeneration.history.replyBreaks,1);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_TAIL/);
 }
});

test('water pressure diagnostics report only a flag and a bounded counter',()=>{
 const source={waterReduced:true,waterChanges:2,details:'PRIVATE_CANVAS',url:'PRIVATE_URL'};
 const report=safeRuntimeInspection({reading:source});
 assert.equal(report.reading.waterReduced,true);assert.equal(report.reading.waterChanges,2);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 assert.equal(safeRuntimeInspection({reading:{waterReduced:false,waterChanges:-2}}).reading.waterChanges,0);
});

test('display read diagnostics expose counts and fixed states only',()=>{
 const workspace={checkpointHits:2,checkpointFallbacks:1,archiveHeads:2,replyMediaHits:3,appendProjections:1,persistDeferrals:2,worldHits:5,worldStale:1,worldCode:'PRIVATE',journeyStale:1,journeyShared:3,journeyCode:'PRIVATE',serializedInputs:5,sharedInputKeys:2,raw:'PRIVATE'};
 const read=()=>safeDataInspection({workspace}).workspace.report;
 assert.equal(read().checkpointHits,2);assert.equal(read().checkpointFallbacks,1);
 assert.equal(read().journeyCode,'JOURNEY_READ_STALE');assert.equal(read().archiveHeads,2);assert.equal(read().replyMediaHits,3);assert.equal(read().appendProjections,1);assert.equal(read().persistDeferrals,2);assert.equal(read().sharedInputKeys,2);
 assert.equal(read().worldHits,5);assert.equal(read().worldCode,'WORLD_SETTINGS_STALE');workspace.worldErrors=1;assert.equal(read().worldCode,'WORLD_SETTINGS_ERROR');
 workspace.journeyErrors=1;assert.equal(read().journeyCode,'JOURNEY_READ_ERROR');assert.doesNotMatch(JSON.stringify(read()),/PRIVATE/);
});

test('history reasons use only allowlisted codes and bounded numeric positions in the runtime report',()=>{
 const project=(issue,lastBodyCode='BODY_UNREADABLE')=>safeRuntimeInspection({nativeGeneration:{history:{lastBodyCode,lastBodyIssue:issue}}}).nativeGeneration.history;
 const issue={code:'UNNUMBERED_PARAGRAPH',number:1,line:3,detail:'PRIVATE_LINE',actual:42};
 assert.deepEqual(project(issue).lastBodyIssue,{code:'UNNUMBERED_PARAGRAPH',number:1,line:3});
 assert.deepEqual(project({...issue,number:1e22,line:'PRIVATE'}).lastBodyIssue,{code:'UNNUMBERED_PARAGRAPH'});
 assert.deepEqual(project({...issue,code:'PRIVATE_CODE'}).lastBodyIssue,{code:'OTHER'});
 assert.equal(project(issue,'OK').lastBodyIssue,undefined);
});

test('recovery, redraw and automatic archive diagnostics only expose fixed codes and counts',()=>{
 const database={state:{tables:{T_PROP_PREFERENCES:{
  PRIVATE_FIRST:{values:{proposal_status:'redraw_pending',review_instruction:'PRIVATE_NOTE'}},
  PRIVATE_SECOND:{values:{proposal_status:'redraw_pending',name:'PRIVATE_NAME'}},
  PRIVATE_OTHER:{values:{proposal_status:'pending'}}
 }},schema:{},runtime:{form_numbers:{$T_PROP_PREFERENCES:{prefix:'Pre',rows:{$PRIVATE_FIRST:2}}}}}};
 const input={database,identity:{creationReplays:2,receipt:'PRIVATE_SLOT'},phoneHistory:{reads:5,failed:0,coalesced:2,stale:1,message:'PRIVATE_PHONE'},automaticLinks:{stale:3,failed:1,reason:'PRIVATE_PROSE'}};
 const before=structuredClone(input),report=safeDataInspection(input);
 assert.deepEqual(report.proposalRedraw,{status:'error',waiting:2,numbered:1,missing:1,error:'PROPOSAL_REDRAW_UNNUMBERED'});
 assert.deepEqual(report.automaticLinks,{status:'error',stale:3,failed:1,error:'AUTOMATIC_ARCHIVE_READ_FAILED'});
 assert.deepEqual(report.phoneHistory,{status:'available',reads:5,failed:0,stale:1,coalesced:2,error:null});
 assert.equal(safeDataInspection({phoneHistory:{failed:1}}).phoneHistory.error,'PHONE_HISTORY_REFRESH_FAILED');
 assert.equal(report.identity.creationReplays,2);
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_|Pre02/);assert.deepEqual(input,before);
 assert.deepEqual(safeDataInspection({automaticLinks:{stale:1}}).automaticLinks,{status:'available',stale:1,failed:0,error:null});
});

test('rejected proposal diagnostics only expose counters and fixed codes',()=>{
 for(const n of [0,2]){
  const review={proposalFailures:n,proposalRepeats:n,repeatCode:'PRIVATE_QUOTE',proposalEnumErrors:n,proposalCode:'PRIVATE_BAD_CODE',rawValue:'PRIVATE_REJECTED'};
  const report=safeRuntimeInspection({nativeGeneration:{history:{review}}});
  assert.equal(report.nativeGeneration.review.proposalCode,n?'ENUM_VALUE':null);
  assert.equal(report.nativeGeneration.review.proposalEnumErrors,n);
  assert.equal(report.nativeGeneration.review.repeatCode,n?'PROPOSAL_REPEAT_EVIDENCE':null);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 }
});

test('revision and style inspection only exports counts and fixed states',()=>{
 const read=database=>safeDataInspection({database}).revisionStyle;
 assert.equal(read(null).status,'unavailable');
 const db={state:{tables:{T_PREF_SCOPES:{}},runtime:{},schema:{}}};
 assert.equal(read(db).status,'empty');
 db.state.tables.T_PREF_SCOPES.PRIVATE_KEY={values:{contrib_id:'tisya.preference-editor/1',compiled_directive:'本篇写作避开以下词句，改用符合当前场景的具体表达。["PRIVATE_PHRASE"]',enabled:true,confirmation_state:'用户明确',name:'PRIVATE_STORY',evidence_quote:'PRIVATE_EVIDENCE'}};
 const before=structuredClone(db);assert.deepEqual(read(db),{status:'available',banned:1,tags:0,remembered:0,error:null});
 assert(!JSON.stringify(safeDataInspection({database:db})).includes('PRIVATE_'));assert.deepEqual(db,before);
 db.state.tables.T_PREF_SCOPES.PRIVATE_KEY.values.name='';
 assert.deepEqual(read(db),{status:'error',error:'REVISION_PREFERENCE_INVALID'});
});

test('reply health survives a restart with bounded, sanitized samples and no fabricated heap size',async()=>{
 const {createHealth,healthText}=await import('../runtime-health.js');
 let raw='[{"step":"reply","private":"NEVER_SAVE","messages":"NEVER_SAVE"},{"step":"NEVER_SAVE"}]',timer;
 const win={localStorage:{getItem:()=>raw,setItem:(_,v)=>{raw=v;}},performance:{now:()=>10},setTimeout:f=>{timer=f;return 1},clearTimeout:()=>{timer=null}};
 const start=()=>createHealth({win,chat:()=>[{mes:'NEVER_SAVE'}],stats:()=>({lowMemory:true,private:'NEVER_SAVE'})});
 const h=start();assert.equal(h.report().previous.length,1);assert.equal(h.report().now.heapMiB,null);
 assert(!healthText(h.report()).includes('NEVER_SAVE'));
 for(let i=0;i<22;i++)h.mark('reply');
 assert.equal(JSON.parse(raw).length,15);assert(!raw.includes('NEVER_SAVE'));
 win.performance.memory={usedJSHeapSize:12*1048576};h.mark('commit');timer();
 const next=start();assert.equal(next.report().previous.at(-1).heapMiB,12);
 assert.equal(next.report().previous.at(-1).step,'idle');
 const report=safeRuntimeInspection({replyHealth:{...next.report(),private:'NEVER_SAVE'}});
 assert(!JSON.stringify(report).includes('NEVER_SAVE'));
 assert.equal(report.replyHealth.previous.length,15);
 next.mark('reload');assert.deepEqual(start().report().previous.slice(-2).map(r=>r.step),['idle','reload']);
 win.localStorage.setItem=()=>{throw Error('blocked')};next.mark('start');assert.equal(next.report().local,false);
});

test('refresh re-reads on the same owner only, respects busy state and confirms a reload',async()=>{
 const {createRefreshActions}=await import('../runtime-health.js');
 const seen=[];let owner={},switchNow=false,busy=false,agree=false;
 const run=createRefreshActions({idle:()=>{if(busy)throw Error('editing');},owner:()=>owner,
  mark:s=>seen.push(s),confirm:()=>agree,reload:()=>seen.push('whole'),
  clear:()=>{seen.push('clear');if(switchNow)owner={};},packages:()=>seen.push('packs'),world:()=>seen.push('world'),paint:()=>seen.push('paint')});
 busy=true;await assert.rejects(run('refresh'),/editing/);busy=false;
 await run('reload');assert.deepEqual(seen,[]);
 agree=true;await run('reload');assert.deepEqual(seen,['reload','whole']);seen.length=0;
 await run('refresh');assert.deepEqual(seen,['clear','packs','world','paint','refresh']);
 switchNow=true;seen.length=0;await assert.rejects(run('refresh'),/聊天已切换/);assert.deepEqual(seen,['clear']);
});

test('resource diagnostics expose only counters and known failure codes',()=>{
 const report=safeDataInspection({workspace:{storyAmbiguous:1,storyAssetMissing:2,fontFallbacks:3,storyRoleCode:'PRIVATE',fontCode:'PRIVATE',reason:'PRIVATE',path:'PRIVATE'}}).workspace.report;
 assert.deepEqual([report.storyAmbiguous,report.storyAssetMissing,report.fontFallbacks],[1,2,3]);
 assert.deepEqual([report.storyRoleCode,report.storyAssetCode,report.fontCode],['STORY_ROLE_AMBIGUOUS','STORY_ASSET_UNAVAILABLE','FONT_LOCAL_UNAVAILABLE']);
 assert(!JSON.stringify(report).includes('PRIVATE'));
});

test('project manifest checks expose counts and allowlisted failures only',()=>{
 const safe=input=>safeRuntimeInspection({worldline:{manifest:input}}).worldline.manifest;
 const good={stage:'error',code:'WORKSHOP_DEPENDENCY_VERSION',packages:2,enabled:1,dependencies:1,checked:1};
 assert.deepEqual(safe({...good,sourceDigest:'PRIVATE_DIGEST',ids:['PRIVATE_ID'],message:'PRIVATE_TEXT'}),good);
 const bad=safe({...good,stage:'PRIVATE_STAGE',code:'PRIVATE_CODE',dependencies:-1,packages:'PRIVATE_COUNT'});
 assert.equal(bad.dependencies,0);assert.equal(bad.packages,0);assert.doesNotMatch(JSON.stringify(bad),/PRIVATE/);
});

test('program diagnostics only carry fixed stages, failure codes and nonnegative counts',()=>{
 const project=programs=>safeRuntimeInspection({worldline:{programs}}).worldline.programs;
 const r={stage:'blocked',code:'NATIVE_PLUGIN_AUTHORIZATION',active:1,blocked:2,registrations:3,mounts:0};
 assert.deepEqual(project({...r,source:'PRIVATE',publisher:'PRIVATE',key:'PRIVATE'}),r);
 assert.deepEqual(project({stage:'PRIVATE',code:'NATIVE_PLUGIN_PRIVATE',active:-1,mounts:'PRIVATE'}),
  {stage:'idle',code:'NATIVE_PLUGIN_INVALID',active:0,blocked:0,registrations:0,mounts:0});
});
test('lifecycle status contains counts and fixed reasons only',()=>{
 const input={boots:1,repeatBoots:2,opens:4,joined:6,repeats:0,unchanged:3,stale:1,failures:0,pending:false,code:'WORLD_OPEN_STALE'};
 const project=lifecycle=>safeRuntimeInspection({worldline:{lifecycle}}).worldline.lifecycle;
 assert.deepEqual(project({...input,story:'PRIVATE',owner:'PRIVATE',receipt:'PRIVATE'}),input);
 const scrubbed=project({...input,code:'PRIVATE',opens:-2,joined:'PRIVATE',pending:'PRIVATE'});
 assert.equal(scrubbed.code,'WORLD_OPEN_UNKNOWN');assert.equal(scrubbed.opens,0);assert.equal(scrubbed.joined,0);
 assert.doesNotMatch(JSON.stringify(scrubbed),/PRIVATE/);
});

test('L05 diagnostics allow counters and codes only',()=>{
 const initialization={code:'secret',actor:'secret',scene:'secret',items:['secret'],committed:1,replayed:2,blocked:3,previews:5};
 const block=safeRuntimeInspection({initialization}).initialization;
 assert.deepEqual(block,{code:'UNKNOWN',committed:1,replayed:2,blocked:3,previews:5});
});

test('L06 history diagnostics omit private branch data and retain bounded counters',()=>{
 const branches={prepared:2,removed:3,rewinds:1,unchanged:1,blocked:1,code:'PRIVATE',source:'PRIVATE',owner:'PRIVATE'};
 const report=safeRuntimeInspection({nativeGeneration:{history:{branches}}});
 assert.deepEqual(report.nativeGeneration.branches,{prepared:2,removed:3,rewinds:1,unchanged:1,blocked:1,code:'FORK_BLOCKED'});
});

test('L07 worldbook counters never expose titles, text, file names or arbitrary error values',()=>{
 const page={pages:18,exported:1,assembled:3,blocked:-1,reused:'PRIVATE_NAME',pack:'PRIVATE_ID',error:'PRIVATE_ERR'};
 const r=safeRuntimeInspection({worldline:{workspace:{worldbook:page}}});
 assert.deepEqual(r.worldline.workspace.worldbook,{exported:1,pages:18,assembled:3,blocked:0,reused:0});
 assert(!JSON.stringify(r).includes('PRIVATE_'));
});

test('L08 release report keeps only counts and recognized error codes',()=>{
 const r=safeRuntimeInspection({worldline:{release:{checks:3,blocked:1,restores:-1,code:'PRIVATE_MESSAGE',previous:'PRIVATE_PACKAGE'}}});
 assert.deepEqual(r.worldline.release,{checks:3,blocked:1,restores:0,code:'WORKSHOP_RELEASE_INVALID'});
 assert(!JSON.stringify(r).includes('PRIVATE_'));
});

test('a restart mid-stream preserves bounded numeric progress without publishing or retaining the temporary reply',async()=>{
 const {createHealth,healthText}=await import('../runtime-health.js');
 let now=0,raw=null,writes=0;
 const win={performance:{now:()=>now},localStorage:{getItem:()=>raw,setItem:(_,v)=>{raw=v;writes++;}},clearTimeout(){},setTimeout:()=>1};
 const rows=[{is_user:true,mes:'PRIVATE_INPUT'},{mes:''}];
 const init=()=>createHealth({win,stats:()=>({lowMemory:true}),chat:()=>rows});
 const h=init();h.mark('start');h.mark('sent');h.token(19);h.token(28);h.progress(40,8,false);
 for(let n=1;n<=1200;n++){now+=10;h.progress(40+n,8+n,false);}
 assert.equal(writes,8);
 const next=init().report();
 assert.deepEqual(next.previous.map(row=>row.step),['start','sent','token','body','progress']);
 assert.deepEqual(next.current,[]);
 const last=next.previous.at(-1);
 assert.deepEqual([last.lastChars,last.streamChars,last.bodyChars,last.updates],[0,1240,1208,1201]);
 assert.equal(rows.at(-1).mes,'');
 h.progress(1250,1208,true);const closed=raw;
 now+=5000;h.progress(5000,1208,true);assert.equal(raw,closed);
 h.mark('reply');h.mark('commit');
 assert.equal(h.report().current.at(-1).issue,'EMPTY');
 assert.match(healthText(h.report()),/末条回复为空/);
 assert.doesNotMatch(raw,/PRIVATE/);
 const report=safeRuntimeInspection({replyHealth:{current:[{step:'token',issue:'PRIVATE',streamChars:'PRIVATE',bodyChars:-1,updates:Infinity,source:'PRIVATE'}]}});
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE/);
 assert.equal(report.replyHealth.current[0].bodyChars,0);
});
test('terminal events, navigation, storage failures and subsequent sends isolate stream samples',async()=>{
 const {createHealth}=await import('../runtime-health.js');
 let raw=null,clock=0;
 const win={performance:{now:()=>clock},localStorage:{getItem:()=>raw,setItem:(_,v)=>{raw=v;}},clearTimeout(){}};
 const rows=[{mes:'...'}],h=createHealth({win,chat:()=>rows,stats:()=>({})});
 for(const end of ['stop','failed','reply','cancel']){
  h.mark('start');h.mark('sent');h.progress(240,90,false);clock+=3300;
  if(end==='cancel')h.cancel();else h.mark(end);
  if(end==='reply')assert.equal(h.report().current.at(-1).issue,'PLACEHOLDER');
  const saved=raw;h.token(100);h.progress(4000,2900,true);assert.equal(raw,saved);
 }
 rows[0]={is_user:true,mes:'PRIVATE'};h.mark('start');h.mark('sent');h.mark('reply');
 assert.equal(h.report().current.at(-1).issue,'NO_ASSISTANT');
 assert.equal(h.report().current.at(-1).bodyChars,0);
 win.localStorage.setItem=()=>{throw Error('PRIVATE_QUOTA');};
 h.mark('start');h.mark('sent');h.progress(120,8,false);
 assert.equal(h.report().current.at(-1).step,'body');assert.equal(h.report().local,false);
 assert.equal(h.report().current.length,15);assert.doesNotMatch(JSON.stringify(h.report()),/PRIVATE/);
});

test('command value inspection exposes counts and fixed failures without operand data',()=>{
 const recordMacros={stage:'available',valueCommands:2,valueApplications:5,exitUnknown:1,
  valueMacro:'PRIVATE_MACRO',source:975311,valueProof:'PRIVATE_PROOF',inputs:{PRIVATE_KEY:21}};
 const safe=stage=>safeDataInspection({recordMacros:{...recordMacros,stage}}).recordMacros;
 const view=safe('available');
 assert.deepEqual([view.valueCommands,view.valueApplications,view.exitUnknown],[2,5,1]);
 recordMacros.code='COMMAND_SOURCE';
 assert.equal(safe('error').code,'COMMAND_SOURCE');
 recordMacros.code='PRIVATE_CODE';
 for(const stage of ['available','error','empty','collecting','timeout','unavailable'])
  assert.doesNotMatch(JSON.stringify(safe(stage)),/PRIVATE_|975311/);
});

test('paired comparisons expose only execution and unknown counts and their fixed type error',()=>{
 const report=code=>safeDataInspection({recordMacros:{stage:'error',code,macroComparisons:9,comparisonUnknown:4,
  ruleEvaluations:11,ruleHits:7,durationPlanBuilds:1,durationPlanHits:3,plans:'PRIVATE_TIMERS',
  valueMacro:'PRIVATE_RHS',macro:'PRIVATE_LHS',readings:['PRIVATE_FACT'],reason:'PRIVATE_REASON'}}).recordMacros;
 const known=report('MACRO_COMPARE');
 assert.deepEqual([known.code,known.macroComparisons,known.comparisonUnknown],['MACRO_COMPARE',9,4]);
 assert.deepEqual([known.ruleEvaluations,known.ruleHits,known.durationPlanBuilds,known.durationPlanHits],[11,7,1,3]);
 assert.doesNotMatch(JSON.stringify([known,report('PRIVATE_CODE')]),/PRIVATE_/);
});

test('dice target diagnostics expose only aggregate counts and the fixed type error',()=>{
 for(const stage of ['available','error','empty','collecting','timeout','unavailable']){
  const recordMacros={stage,code:'MACRO_TARGET',targetReads:4,targetUnknown:2,targetMacro:'PRIVATE_SOURCE',
   pulseTargetMacro:'PRIVATE_PERIOD',target:654321,details:'PRIVATE_TARGET',raw:['PRIVATE']};
  const report=safeDataInspection({recordMacros}).recordMacros;
  assert.deepEqual([report.targetReads,report.targetUnknown],[4,2]);
  if(stage==='error')assert.equal(report.code,'MACRO_TARGET');
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE|654321/);
 }
});

test('condition projections, watchlist edits and repeated delivery report only fixed codes and counts',()=>{
 const bad='PRIVATE_DRAFT';
 const data=safeDataInspection({conditionReferences:{batches:3,references:2,rejected:1,code:'CONDITION_SOURCE_STALE',refs:[bad]},
  mediaConditions:{unavailable:1,out_of_scope:2,ready:3,matched:bad,unknown:-2}});
 assert.deepEqual(data.conditionReferences,{batches:3,references:2,rejected:1,code:'CONDITION_SOURCE_STALE'});
 assert.deepEqual(data.mediaConditions,{unavailable:1,out_of_scope:2,ready:3,unknown:0,unmatched:0,private:0,invalid_condition:0,missing_condition:0});
 const status=safeRuntimeInspection({worldline:{watchlist:{dirty:true,restores:1,failures:1,code:'WORLDLINE_STALE',selected:[bad]}},
  nativeGeneration:{history:{deliveryReuses:2,deliveryPayloads:bad}}});
 assert.deepEqual(status.worldline.watchlist,{dirty:true,restores:1,failures:1,code:'WORLDLINE_STALE'});
 assert.equal(status.nativeGeneration.history.deliveryReuses,2);
 const tags=safeDataInspection({conditionReferences:{tagCandidates:2,tagSkipped:3,tags:[bad]}}).conditionReferences;
 assert.deepEqual(tags,{batches:0,references:0,rejected:0,code:null,tagCandidates:2,tagSkipped:3});
 const invalid=[safeDataInspection({conditionReferences:{code:bad,references:bad}}),safeRuntimeInspection({worldline:{watchlist:{code:bad,dirty:bad}}})];
 assert.doesNotMatch(JSON.stringify([status,data,invalid]),/PRIVATE_DRAFT/);
});

test('worldbook and response diagnostics retain counters only, including error and unavailable states',()=>{
 for(const stage of ['empty','available','collecting','error','timeout','unavailable','PRIVATE_RAW']){
  const dispatch={worldbookProgram:{stage,ruleEvaluations:3,ruleHits:2,effectiveReads:4,effectiveUnknown:1,effectiveSteps:6,settled:'PRIVATE_RAW',entries:3,pools:2,replayed:1,packages:3,dependencies:2,upgrades:1,states:4,steps:4,transitions:2,tags:3,axes:2,dimensions:4,locates:5,comparisons:2,searches:6,descriptions:1,graphs:3,graphChecks:4,graphUnknown:2,graph:'PRIVATE_RAW',vertices:'PRIVATE_RAW',journeys:6,journeyChecks:2,journeyUnknown:1,journeyActive:1,journeyText:"PRIVATE_RAW",guides:5,guided:2,sharedReadings:3,guide:'PRIVATE_RAW',measured:3,unresolved:1,quadrant:'PRIVATE_RAW',nodes:'PRIVATE_RAW',code:'PRIVATE_RAW',content:'PRIVATE_RAW',picks:['PRIVATE_RAW'],draws:'PRIVATE_RAW'},
   context:{replyRuns:1,replyJoined:4,reviewRuns:1,reviewJoined:2,reviewFailed:1,source:'PRIVATE_RAW'}};
  const original=structuredClone(dispatch);
  const {worldbookProgram:book,contextAssembly:reply}=safeDataInspection({dispatch});
  assert.equal(book.stage,stage==='PRIVATE_RAW'?'unavailable':stage);
  assert.equal(book.code,'BOOK_PROGRAM_'+book.stage.toUpperCase());
  assert.equal(book.entries,3);assert.equal(book.pools,2);assert.equal(book.replayed,1);
  assert.equal(book.packages,3);assert.equal(book.dependencies,2);assert.equal(book.upgrades,1);
  assert.deepEqual([book.tags,book.axes,book.dimensions,book.locates,book.measured,book.unresolved],[3,2,4,5,3,1]);
  assert.deepEqual([book.graphs,book.graphChecks,book.graphUnknown],[3,4,2]);
  assert.deepEqual([book.journeys,book.journeyChecks,book.journeyUnknown,book.journeyActive],[6,2,1,1]);
  assert.deepEqual([book.comparisons,book.searches,book.descriptions,book.guides,book.guided,book.sharedReadings],[2,6,1,5,2,3]);
  assert.deepEqual([book.ruleEvaluations,book.ruleHits,book.effectiveReads,book.effectiveUnknown,book.effectiveSteps],[3,2,4,1,6]);
  assert.equal(book.states,4);assert.equal(book.steps,4);assert.equal(book.transitions,2);
  assert.equal(reply.replyJoined,4);assert.equal(reply.reviewJoined,2);assert.equal(reply.reviewFailed,1);
  assert.doesNotMatch(JSON.stringify({book,reply}),/PRIVATE_RAW/);
  assert.deepEqual(dispatch,original);
 }
});

test('object composition exposes only counts and a fixed schema error, never a model, subject or rendered part',()=>{
 for(const stage of ['available','empty','collecting','unavailable','error','timeout']){
  const request={stage,models:2,objects:4,objectParts:7,vectors:3,model:'PRIVATE_MODEL',recordId:'PRIVATE_ID',
   parts:{key:'PRIVATE_FIELD'},take:['PRIVATE_ALIAS'],rendered:'PRIVATE_OUTPUT',code:'PRIVATE_CODE'};
  const original=structuredClone(request);
  const {worldbookProgram:book}=safeDataInspection({dispatch:{worldbookProgram:request}});
  assert.equal(book.stage,stage);
  assert.deepEqual([book.models,book.objects,book.objectParts,book.vectors],[2,4,7,3]);
  assert.doesNotMatch(JSON.stringify(book),/PRIVATE_/);
  assert.deepEqual(request,original);
 }
 const {bookTables,worldbookProgram:book}=safeDataInspection({dispatch:{
  bookTables:{stage:'error',code:'BOOK_MODEL',message:'PRIVATE_DETAILS'},
  worldbookProgram:{stage:'error',models:['PRIVATE_MODEL'],objects:'PRIVATE_RAW',objectParts:-1}
 }});
 assert.equal(bookTables.code,'BOOK_MODEL');
 assert.deepEqual([book.models,book.objects,book.objectParts],[0,0,0]);
 assert.doesNotMatch(JSON.stringify({bookTables,book}),/PRIVATE_/);
});

test('book form and creation diagnostics expose only bounded counts and fixed sources',()=>{
 for(const stage of ['available','collecting','empty','unavailable','timeout','error','PRIVATE_STAGE']){
  const input={stage,code:'PRIVATE_ERROR',tables:2,fields:6,skins:1,builtins:1,nativeForms:3,shared:4,entries:3,installs:2,
   writes:2,program:'PRIVATE_SOURCE',rows:['PRIVATE_STORY'],label:'PRIVATE_NAME',packageId:'PRIVATE_ID'};
  const original=structuredClone(input);
  const {bookTables,worldbookProgram}=safeDataInspection({dispatch:{bookTables:input,worldbookProgram:input}});
  const {genesisBooks}=safeRuntimeInspection({workshop:{flow:{genesis:{books:input}}}});
  assert.equal(bookTables.shared,4);assert.equal(bookTables.nativeForms,3);assert.equal(worldbookProgram.fields,6);
  assert.equal(worldbookProgram.builtins,1);assert.equal(worldbookProgram.nativeForms,3);assert.equal(genesisBooks.installs,2);
  assert.equal(genesisBooks.stage,stage==='PRIVATE_STAGE'?'unavailable':stage);
  assert.doesNotMatch(JSON.stringify({bookTables,worldbookProgram,genesisBooks}),/PRIVATE_/);
  assert.deepEqual(input,original);
 }
});

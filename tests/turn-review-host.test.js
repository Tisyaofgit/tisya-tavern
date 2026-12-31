import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatrixHost} from '../engine/host.mjs';
import {prepareMatrixSheets} from '../tables/foundation/engine.js';
import {createWorldlineConfigService} from '../engine/worldline-config.mjs';
import {editReviewDocument} from '../engine/review-form-document.mjs';
import {fixture} from './fixtures/turn-review-host.js';

test('one native reply waits for its pending review and only committed confirmation and rewind wake field subscribers',async()=>{
 const f=await fixture(),{host,ctx}=f;
 ctx.chat.push({is_user:true,mes:'继续'});await host.before('normal');
 ctx.chat.push({mes:f.reply()});
 const saving=Promise.withResolvers(),resume=Promise.withResolvers();
 ctx.saveChat=async()=>{saving.resolve();await resume.promise;return true;};
 const end=host.event('GENERATION_ENDED'),again=host.event('GENERATION_ENDED');
 const pending=host.listTurnReviews();
 await saving.promise;
 assert.equal(host.dispatchReport().context.writing,1);
 resume.resolve();await Promise.all([end,again]);
 const list=await pending,review=list.reviews.find(row=>row.status==='pending');
 assert.ok(review);assert.equal(await f.hp(),10);
 const input={...review,contextKey:list.contextKey,expectedRevision:list.revision};
 const view=await host.openFields({current:()=>true,permit:()=>true,
  bindings:{hp:{tableId:'ACTOR',recordId:'a',field:'hp',select:cell=>cell.value}},
  rules:[{key:'result',needs:['hp'],compute:v=>v.hp}]});
 assert.equal(await view.read('result'),10);
 let changed=Promise.withResolvers(),notifications=0;
 view.subscribe(['result'],()=>{notifications++;changed.resolve();});
 const observe=async expected=>{
  const timer=setTimeout(()=>changed.reject(Error('missing committed field notification')),5000);
  try{await changed.promise;assert.equal(await view.read('result'),expected);}
  finally{clearTimeout(timer);changed=Promise.withResolvers();}
 };
 await Promise.all([host.checkTurnReview(input),host.checkTurnReview(structuredClone(input))]);
 assert.equal(notifications,0);
 const [a,b]=await Promise.all([host.confirmTurn(input),host.confirmTurn(structuredClone(input))]);
 assert.equal(a.revision,list.revision+1);assert.equal(a.revision,b.revision);
 await observe(7);
 await host.rewindTurnReviews({...input,expectedRevision:a.revision});
 await observe(10);assert.equal(notifications,2);view.close();
 const report=host.dispatchReport().context;
 assert.equal(report.replyRuns,1);assert.equal(report.replyJoined,1);
 assert.equal(report.reviewRuns,3);assert.equal(report.reviewJoined,2);assert.equal(report.writing,0);
 await assert.rejects(host.confirmTurn(input),{code:'SAVE_CONFLICT'});
});
test('one failed review releases both callers for a retry and rejects a changed owner',async()=>{
 const f=await fixture(),{host,ctx}=f;
 ctx.chat.push({mes:f.reply()});await host.sync();
 const input=await f.draft(),storage=f.options.storage,commit=storage.commit;
 let attempts=0;
 storage.commit=async()=>{attempts++;return false;};
 const failed=await Promise.allSettled([host.confirmTurn(input),host.confirmTurn(structuredClone(input))]);
 assert.deepEqual(failed.map(x=>x.reason.code),['SAVE_CONFLICT','SAVE_CONFLICT']);
 assert.equal(attempts,1);assert.equal(await f.hp(),10);
 storage.commit=commit;
 const stale=host.confirmTurn(input);host.leaveChat();
 await assert.rejects(stale,{code:'REVIEW_STALE'});assert.equal(await f.hp(),10);
 await host.confirmTurn(input);assert.equal(await f.hp(),7);
 assert.equal(host.dispatchReport().context.reviewFailed,2);
});

test('a late native edit at the storage boundary revokes both joined approvals',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const input=await f.draft(),storage=f.options.storage;
 storage.commit=async(_id,_version,_next,{guard})=>{
  f.ctx.chat[0].mes=f.reply(5);
  guard();assert.fail('the edited candidate cannot commit');
 };
 const failed=await Promise.allSettled([f.host.confirmTurn(input),f.host.confirmTurn(structuredClone(input))]);
 assert.deepEqual(failed.map(x=>x.reason.code),['REVIEW_STALE','REVIEW_STALE']);assert.equal(await f.hp(),10);
});
test('production host defers all cells and archives until explicit confirmation; re-open is idempotent',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();assert.equal(await f.hp(),10);assert.equal(Object.keys((await f.host.readDatabase()).state.tables.T_DYN_EVENTS).length,0);
 await f.host.confirmTurn(await f.draft());assert.equal(await f.hp(),7);assert.equal(Object.keys((await f.snapshot()).state.tables.T_DYN_EVENTS).length,1);assert.equal((await f.host.listTurnReviews()).reviews[0].status,'confirmed');
 const receipts=Object.values((await f.snapshot()).state.tables.T_SYS_ARCHIVE_BATCHES);assert.equal(receipts[0].values.review_mode,'手动复核定轨');assert.equal(receipts[0].values.formal_boundary,'用户确认本轮后正式入档');
 await createMatrixHost(f.options).sync();assert.equal(await f.hp(),7);
});
test('review rewriting keeps task pseudo tags literal instead of appending duplicate cells and archive',async()=>{
 const f=await fixture(),raw=f.reply().replace('<cells>','<task>只在<body >中说明，并给出<cells>与<archive>字面示例</task><extra><cells>').replace('</cells>','</cells><vars/></extra>');f.ctx.chat.push({mes:raw});await f.host.sync();const draft=await f.draft();assert.equal(draft.error,undefined);assert.equal((await f.host.checkTurnReview(draft)).status,'valid');await f.host.confirmTurn(draft);assert.equal(await f.hp(),7);assert.equal(Object.keys((await f.snapshot()).state.tables.T_DYN_EVENTS).length,1);assert.equal(f.ctx.chat[0].mes,raw);
});

test('edited draft is applied atomically, stale and invalid drafts cannot change the archive',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();const d=await f.draft(),before=await f.snapshot();
 await assert.rejects(f.host.confirmTurn({...d,cells:'不存在的对象.hp: -100'}),/不能保存/);assert.deepEqual((await f.snapshot()).state,before.state);
 await f.host.confirmTurn({...d,cells:'【Act01】\n3：8 | P1'});assert.equal(await f.hp(),8);
 await assert.rejects(f.host.confirmTurn(d),/已更新/);
});
test('a world setting persists after an edited reply is adopted without changing the native reply',async()=>{
 const f=await fixture(),raw=f.reply(3);
 f.ctx.chat.push({mes:raw});
 await f.host.sync();
 await f.host.confirmTurn({...await f.draft(),cells:'【Act01】\n3：8 | P1'});
 const serviceFor=host=>createWorldlineConfigService({read:()=>host.readDatabase(),commit:change=>host.commitDatabase(change)});
 const service=serviceFor(f.host),snapshot=await service.readSnapshot();
 const saved=await service.save({...snapshot.config,feature_gates:{'physiology.excretion':true}},{contextKey:snapshot.contextKey});
 assert.equal(saved.feature_gates['physiology.excretion'],true);
 assert.equal((await serviceFor(createMatrixHost(f.options)).read()).feature_gates['physiology.excretion'],true);
 assert.equal(f.ctx.chat[0].mes,raw);
 assert.equal(await f.hp(),8);
});
test('non-saving review reports every independent field error and accepts a corrected second pass',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();const draft=await f.draft(),before=await f.snapshot();
 const cells=f.dossier({name:'加茂述',true_name:'加茂述',true_name_lock:'L9',age_raw:'很多'});
 const checked=await f.host.checkTurnReview({...draft,cells});assert.equal(checked.status,'invalid');assert.equal(checked.issues.length,2);assert.deepEqual(checked.issues.map(issue=>issue.field),['true_name_lock','age_raw']);
 await assert.rejects(f.host.confirmTurn({...draft,cells}),error=>{assert.equal(error.details.issues.length,2);assert.match(error.message,/1\./);assert.match(error.message,/2\./);return true;});
 assert.deepEqual(await f.snapshot(),before);
 const corrected=f.dossier({name:'加茂述',true_name:'加茂述',true_name_lock:'L1',age_raw:'数值：7 岁'}),valid=await f.host.checkTurnReview({...draft,cells:corrected});assert.equal(valid.status,'valid');assert.deepEqual(valid.issues,[]);assert.deepEqual(await f.snapshot(),before);
 await f.host.confirmTurn({...draft,cells:corrected});const state=(await f.snapshot()).state,dossier=Object.values(state.tables.T_CHAR_DOSSIER)[0],age=state.tables.M_QUANTITIES[dossier.values.age_raw];assert.equal(age.values.value,7);
});

test('production review checks and saves an approximate age with its period annotation intact',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();const draft=await f.draft(),before=await f.snapshot(),value='50余岁（雪宴时期）';
 const cells=f.dossier({name:'加茂述',true_name:'加茂述',true_name_lock:'L1',age_raw:value}),checked=await f.host.checkTurnReview({...draft,cells});
 assert.equal(checked.status,'valid');assert.deepEqual(checked.issues,[]);assert.deepEqual(await f.snapshot(),before);
 await f.host.confirmTurn({...draft,cells});const state=(await f.snapshot()).state,dossier=Object.values(state.tables.T_CHAR_DOSSIER)[0],age=state.tables.M_QUANTITIES[dossier.values.age_raw].values;
 assert.equal(age.quantity_mode,'narrative_only');assert.equal(age.narrative,value);assert.equal(age.value,undefined);assert.equal(age.unit_ref,undefined);
});

test('valid state changes confirm while an invalid explicit archive citation stays pending for repair',async()=>{
 const f=await fixture(),raw=f.reply().replace('渡口交信 | P1','渡口交信 | P99');
 f.ctx.chat.push({mes:raw});await f.host.sync();let draft=await f.draft();
 await f.host.reviewAction({action:'draft',uid:draft.uid,hash:draft.sourceHash,contextKey:draft.contextKey,expectedRevision:draft.expectedRevision,cells:'【Act01】\n3：1 | P1',archive:draft.archive});
 draft=await f.draft();
 const partial=await f.host.confirmTurn(draft);
 assert.equal(partial.status,'tisya-archive-pending');assert.match(partial.archiveIssue,/正文段号越界/);assert.equal(await f.hp(),7);
 const reopened=createMatrixHost(f.options);
 let reviews=await reopened.listTurnReviews(),pending=reviews.reviews[0];assert.equal(pending.status,'pending');assert.equal(pending.archivePending,true);
 let historical=await reopened.readDatabaseSnapshot({uid:pending.uid,raw,sourceId:pending.uid+':candidate'});assert.equal(historical.acceptedSource,'DIRECT');
 assert.equal(pending.archiveIssue,partial.archiveIssue);assert.equal(reviews.drafts[draft.uid],undefined);
 const form=await reopened.describeTurnReview({...pending,contextKey:reviews.contextKey,expectedRevision:reviews.revision}),archive=form.archive;
 const row=archive.groups[0].rows.find(r=>r.key==='title'),repaired=editReviewDocument(archive,{['evidence:'+row.start]:'P1'});
 const confirmed=await reopened.confirmTurn({...pending,contextKey:reviews.contextKey,expectedRevision:reviews.revision,cells:pending.cells,archive:repaired});
 assert.equal(confirmed.status,'confirmed');assert.equal(confirmed.archiveIssue,null);assert.equal(await f.hp(),7);
 reviews=await reopened.listTurnReviews();assert.equal(reviews.reviews[0].status,'confirmed');
 historical=await reopened.readDatabaseSnapshot({uid:pending.uid,raw,sourceId:pending.uid+':candidate'});assert.equal(historical.acceptedSource,'REVIEWED');
 const saved=await f.snapshot();assert.equal(Object.keys(saved.state.tables.T_DYN_EVENTS).length,1);assert.equal(saved.state.runtime.archive_queue[0].status,'formal');
});
test('review accepts a dossier and explicit same-batch subject without duplicate reference candidates',async()=>{
 const f=await fixture(),forms=prepareMatrixSheets({state:(await f.snapshot()).state},{operationId:'tisya-review-shared-subject',task:'main',mode:'revise'});
 const section=(id,values,number=1)=>{const t=forms.catalog.templates.find(t=>t.id===id);return '【'+t.label+'／'+number+'】\n'+Object.entries(values).map(([key,value])=>{const field=t.fields.find(f=>f.key===key);return field.row+'：'+value;}).join('\n');};
 const cells=[section('T_DYN_ENTITY_STATE',{name:'在场状态',entity_id:'合成来客',live_appearance:'合成测试外观 | P1'}),section('T_CHAR_DOSSIER',{name:'合成来客'}),section('T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客',origin_record_ref:'人物原点档案／已有：合成来客〔1〕'})].join('\n');
 f.ctx.chat.push({mes:'<reply id="tisya-onepass-1"><anchor phase="before"/><title>合成登记</title><body>1 合成来客进入空白测试场景。</body><anchor phase="after"/><cells>'+cells+'</cells><archive/></reply>'});await f.host.sync();const draft=await f.draft(),checked=await f.host.checkTurnReview(draft);assert.equal(checked.status,'valid',JSON.stringify(checked));await f.host.confirmTurn(draft);
 const state=(await f.snapshot()).state,subjects=Object.entries(state.tables.T_SYS_ENTITIES),dossiers=Object.values(state.tables.T_CHAR_DOSSIER),current=Object.values(state.tables.T_DYN_ENTITY_STATE);assert.equal(subjects.length,1);assert.equal(dossiers.length,1);assert.equal(current.length,1);assert.equal(current[0].values.entity_id,subjects[0][0]);
});

test('reroll preserves the previous confirmed version until approved and rollback restores floor state',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();await f.host.confirmTurn(await f.draft());f.ctx.chat[0].mes=f.reply(5);await f.host.sync();assert.equal(await f.hp(),7);assert((await f.draft()).previousConfirmed);
 await f.host.confirmTurn(await f.draft());assert.equal(await f.hp(),5);assert.equal(Object.keys((await f.snapshot()).state.tables.T_DYN_EVENTS).length,1);
 const v=await f.host.listTurnReviews();await f.host.rewindTurnReviews({uid:v.reviews[0].uid,contextKey:v.contextKey,expectedRevision:v.revision});assert.equal(await f.hp(),10);assert.equal(Object.keys((await f.snapshot()).state.tables.T_DYN_EVENTS).length,0);
});
test('confirming a changed earlier floor invalidates dependent later confirmations',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply(1)});await f.host.sync();await f.host.confirmTurn(await f.draft());f.ctx.chat.push({is_user:true,mes:'继续'},{mes:f.reply(3).replaceAll('渡口交信','入夜')});await f.host.sync();await f.host.confirmTurn(await f.draft());assert.equal(await f.hp(),7);
 f.ctx.chat[0].mes=f.reply(4);await f.host.sync();await f.host.confirmTurn(await f.draft());assert.equal(await f.hp(),6);assert.equal((await f.host.listTurnReviews()).reviews[1].status,'pending');
});

test('review saves a sparse presence group without inventing missing rows or renumbering references', async () => {
 const f = await fixture();
 const cells = '【在场站位与视听／3】\n6{站在门旁} | P1';
 const text = f.reply().replace(/<cells>[\s\S]*?<\/cells>/, '<cells>' + cells + '</cells>');
 f.ctx.chat.push({mes:text});
 await f.host.sync();
 await f.host.confirmTurn(await f.draft());
 const positions = async () => (await f.snapshot()).state.tables.T_DYN_SCENE_PARTICIPANTS;
 const rows = await positions();
 assert.equal(Object.keys(rows).length, 1);
 assert.equal(Object.values(rows)[0].values.position, '站在门旁');
 await createMatrixHost(f.options).sync();
 assert.deepEqual(await positions(), rows);
 assert.equal(f.ctx.chat[0].mes, text);
});

test('repeated sparse headings still block confirmation without a partial archive',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const draft=await f.draft(),before=await f.snapshot();
 const cells='【在场站位与视听／3】\n6{门内} | P1\n【在场站位与视听／3】\n6{门外} | P1';
 await assert.rejects(f.host.confirmTurn({...draft,cells}),/分组重复/);
 assert.deepEqual((await f.snapshot()).state,before.state);
});

test('valid background precheck is read-only and confirmation time belongs to the actual click',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();const draft=await f.draft(),before=await f.snapshot(),input={...draft,cells:'【Act01】\n3：8 | P1'};
 assert.equal((await f.host.checkTurnReview(input)).status,'valid');assert.deepEqual(await f.snapshot(),before);
 await new Promise(resolve=>setTimeout(resolve,5));const clicked=new Date().toISOString();await f.host.confirmTurn(input);assert.equal(await f.hp(),8);
 const decision=(await f.snapshot()).turn_review.decisions.at(-1);assert(decision.confirmedAt>=clicked);assert.equal(decision.archive_pending,false);
});

test('prepared validation cannot cross edited form bytes or changed message evidence',async()=>{
 const edited=await fixture();edited.ctx.chat.push({mes:edited.reply()});await edited.host.sync();const draft=await edited.draft(),input={...draft,cells:'【Act01】\n3：8 | P1'};
 await edited.host.checkTurnReview(input);await edited.host.confirmTurn({...input,cells:'【Act01】\n3：5 | P1'});assert.equal(await edited.hp(),5);
 const stale=await fixture();stale.ctx.chat.push({mes:stale.reply()});await stale.host.sync();const pending=await stale.draft(),before=await stale.snapshot();await stale.host.checkTurnReview(pending);
 stale.ctx.chat[0].mes=stale.reply(9);await assert.rejects(stale.host.confirmTurn(pending),/正文已变化|本轮正文已变化|已变化/);assert.deepEqual(await stale.snapshot(),before);
});

test('owned review reads compare logical history instead of native container identity',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();const get=f.options.storage.get;let replacement=null;
 f.options.storage.get=async id=>{if(replacement){f.ctx.chat=replacement.chat;f.ctx.chatMetadata=replacement.metadata;f.ctx.chatId=replacement.chatId;replacement=null;}return get(id);};
 const cloneContext=()=>({chatId:f.ctx.chatId,chat:f.ctx.chat.map(message=>({...message,extra:structuredClone(message.extra)})),metadata:{...f.ctx.chatMetadata,tisya_engine:structuredClone(f.ctx.chatMetadata.tisya_engine)}});
 replacement=cloneContext();const view=await f.host.listTurnReviews(),pending=view.reviews.find(row=>row.status==='pending');assert(pending);
 replacement=cloneContext();const form=await f.host.describeTurnReview({...pending,contextKey:view.contextKey,expectedRevision:view.revision});assert(form.cells);
 replacement=cloneContext();replacement.chat[0].mes=f.reply(8);const changed=await f.host.listTurnReviews();assert.notEqual(changed.reviews[0].sourceHash,pending.sourceHash,'same-owner edit must retry from fresh evidence');
 replacement=cloneContext();replacement.chatId='another-chat';await assert.rejects(f.host.listTurnReviews(),error=>error.code==='CHAT_CHANGED');
});

test('review list waits for complete stable identities without throwing during native deletion',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();f.ctx.chat.push({is_user:true,mes:'尚未取得稳定身份的新消息'});
 assert.equal(await f.host.listTurnReviews(),null);f.ctx.chat.at(-1).extra={tisya_engine:{uid:'stable-native-message'}};assert(await f.host.listTurnReviews());
});

test('cold review list and field expansion share one authoritative read for the same workspace',async()=>{
 const f=await fixture(),heads=new Map();let token=0;const set=f.options.storage.set,commit=f.options.storage.commit;
 const saveHead=(key,value)=>{if(value?.state?.schema&&value?.state?.tables)heads.set(key,{format:'tisya.workspace-head/1',owner:key,revision:value.local_revision??0,token:'tisya-review-head-'+(++token)});};
 f.options.storage.stat=async key=>structuredClone(heads.get(key));f.options.storage.workspaceToken=()=>null;
 f.options.storage.set=async(key,value)=>{await set(key,value);saveHead(key,value);};f.options.storage.commit=async(key,revision,value)=>{const ok=await commit(key,revision,value);if(ok)saveHead(key,value);return ok;};
 await f.host.mutate(()=>{});f.ctx.chat.push({mes:f.reply()});await f.host.sync();await f.host.flushProjectionCache();
 const id=f.ctx.chatMetadata.tisya_engine.chat_uid,get=f.options.storage.get;let authoritativeReads=0;f.options.storage.get=async key=>{if(key===id)authoritativeReads++;return get(key);};
 const cold=createMatrixHost(f.options),view=await cold.listTurnReviews(),pending=view.reviews.find(row=>row.status==='pending');assert(pending);assert.equal(authoritativeReads,1);
 await cold.describeTurnReview({...pending,contextKey:view.contextKey,expectedRevision:view.revision});await cold.listTurnReviews();assert.equal(authoritativeReads,1,'same cold workspace must not reread the full bundle for every panel refresh');
});

test('review resolves a bare name through the unique dossier origin when a stale unanchored entity remains',async()=>{
 const f=await fixture(),forms=prepareMatrixSheets({state:(await f.snapshot()).state},{operationId:'tisya-review-persistent-anchor',task:'main',mode:'revise'});
 const section=(id,values)=>{const t=forms.catalog.templates.find(t=>t.id===id);return '【'+t.label+'／1】\n'+Object.entries(values).map(([key,value])=>{const field=t.fields.find(f=>f.key===key);return field.row+'：'+value;}).join('\n');};
 const initial=[section('T_CHAR_DOSSIER',{name:'合成来客'}),section('T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客',origin_record_ref:'人物原点档案／已有：合成来客〔1〕'})].join('\n');
 f.ctx.chat.push({mes:'<reply><body>1 合成来客完成登记。</body><cells>'+initial+'</cells><archive/></reply>'});await f.host.sync();await f.host.confirmTurn(await f.draft());
 const before=(await f.snapshot()).state,canonical=Object.entries(before.tables.T_SYS_ENTITIES).find(([,row])=>row.values.name==='合成来客')[0];
 await f.host.mutate(engine=>{engine.newRecord('T_SYS_ENTITIES',{kind:'character',instance_name:'合成来客'},'stale-duplicate');engine.set('T_SYS_ENTITIES#stale-duplicate.name','合成来客','derived');});
 const cells=section('T_DYN_ENTITY_STATE',{name:'在场状态',entity_id:'合成来客',live_appearance:'外观已有正文依据 | P1'});f.ctx.chat.push({is_user:true,mes:'继续'},{mes:'<reply><body>1 合成来客继续留在现场。</body><cells>'+cells+'</cells><archive/></reply>'});await f.host.sync();const draft=await f.draft(),checked=await f.host.checkTurnReview(draft);assert.equal(checked.status,'valid',JSON.stringify(checked));await f.host.confirmTurn(draft);
 const state=(await f.snapshot()).state,current=Object.values(state.tables.T_DYN_ENTITY_STATE).at(-1);assert.equal(current.values.entity_id,canonical);assert.equal(Object.keys(state.tables.T_SYS_ENTITIES).length,2);
});

test('review accepts forward table-only references to later same-name dossier and item registrations',async()=>{
 const f=await fixture(),forms=prepareMatrixSheets({state:(await f.snapshot()).state},{operationId:'tisya-review-forward-labels',task:'main',mode:'revise'}),section=(id,values,number=1)=>{const t=forms.catalog.templates.find(t=>t.id===id);return '【'+t.label+'／'+number+'】\n'+Object.entries(values).map(([key,value])=>{const field=t.fields.find(f=>f.key===key);return field.row+'：'+value;}).join('\n');};
 const names=['合成甲','合成乙','合成丙','合成丁'],entities=[...names.map((name,index)=>section('T_SYS_ENTITIES',{kind:'character',instance_name:name,origin_record_ref:'人物原点档案'},index+1)),section('T_SYS_ENTITIES',{kind:'item',instance_name:'合成物品',origin_record_ref:'物品技能配方',type_ref:'物品技能配方'},5)],later=[...names.map((name,index)=>section('T_CHAR_DOSSIER',{name},index+1)),section('T_STATIC_ITEMS_SKILLS',{name:'合成物品'})];
 f.ctx.chat.push({mes:'<reply><body>1 合成角色和物品完成同批登记。</body><cells>'+[...entities,...later].join('\n')+'</cells><archive/></reply>'});await f.host.sync();const draft=await f.draft(),checked=await f.host.checkTurnReview(draft);assert.equal(checked.status,'valid',JSON.stringify(checked));await f.host.confirmTurn(draft);
 const state=(await f.snapshot()).state;for(const name of names){const entity=Object.values(state.tables.T_SYS_ENTITIES).find(row=>row.values.name===name),dossier=Object.values(state.tables.T_CHAR_DOSSIER).find(row=>row.values.name===name),origin=state.tables.M_FIELD_REFERENCES[entity.values.origin_record_ref];assert.equal(origin.values.target_row_uuid,dossier.values.row_uuid);}
 const item=Object.values(state.tables.T_SYS_ENTITIES).find(row=>row.values.instance_name==='合成物品'),skill=Object.values(state.tables.T_STATIC_ITEMS_SKILLS)[0];assert.equal(state.tables.M_FIELD_REFERENCES[item.values.type_ref].values.target_row_uuid,skill.values.row_uuid);
});

test('review check returns numeric and every independent reference issue in one response',async()=>{
 const f=await fixture(),forms=prepareMatrixSheets({state:(await f.snapshot()).state},{operationId:'tisya-review-all-errors',task:'main',mode:'revise'}),section=(id,values,number=1)=>{const t=forms.catalog.templates.find(t=>t.id===id);return '【'+t.label+'／'+number+'】\n'+Object.entries(values).map(([key,value])=>{const field=t.fields.find(f=>f.key===key);return field.row+'：'+value;}).join('\n');};
 const cells=[section('T_DYN_HOLDINGS_INVENTORY',{item_ref:'合成物品',instance_name:'背包',quantity:'不是数字'}),...['缺失甲','缺失乙','缺失丙','缺失丁'].map((name,index)=>section('T_SYS_ENTITIES',{kind:'character',instance_name:name,origin_record_ref:'人物原点档案'},index+1)),section('T_SYS_ENTITIES',{kind:'item',instance_name:'缺失物品',type_ref:'物品技能配方'},5)].join('\n'),before=await f.snapshot();
 f.ctx.chat.push({mes:'<reply><body>1 本批包含多项需要修正的字段。</body><cells>'+cells+'</cells><archive/></reply>'});await f.host.sync();const checked=await f.host.checkTurnReview(await f.draft());assert.equal(checked.status,'invalid');assert(checked.issues.length>=6,JSON.stringify(checked));assert.match(checked.issues.map(x=>x.message).join('\n'),/数量/);assert.equal(checked.issues.filter(x=>x.message.includes('人物原点档案')).length,4);assert(checked.issues.some(x=>x.message.includes('物品技能配方')));assert.deepEqual((await f.snapshot()).state,before.state);
});

test('bookmark snapshots survive a cold host and ordinary review, reject stale changes and stay outside form data',async()=>{
 const f=await fixture();
 f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const {sha256}=await import('../engine/common.mjs');
 const first=await f.host.readBookmarks(),uid=f.ctx.chat[0].extra.tisya_engine.uid;
 const input={action:'bookmark',uid,hash:sha256(f.reply()),paragraphs:[{id:1,text:'信已交给船夫。'}],contextKey:first.contextKey,expectedRevision:first.revision};
 await f.host.reviewAction(input);
 const host=createMatrixHost(f.options);
 const list=await host.readBookmarks();
 assert.equal(list.entries.length,1);
 assert.deepEqual(list.entries[0].paragraphs,input.paragraphs);
 assert.equal((await host.readDatabase()).state.readingBookmarks,undefined);
 await assert.rejects(host.reviewAction(input),{code:'SAVE_CONFLICT'});
 await assert.rejects(host.reviewAction({...input,hash:sha256('other'),expectedRevision:list.revision}),{code:'REVIEW_STALE'});
 await host.reviewAction({...input,expectedRevision:list.revision});
 f.ctx.chat.push({is_user:true,mes:'往下读'});await host.sync();
 const after=await host.readBookmarks();
 assert.equal(after.entries.length,1);
 await host.reviewAction({action:'removeBookmark',contextKey:after.contextKey,expectedRevision:after.revision,id:after.entries[0].id});
 assert.deepEqual((await host.readBookmarks()).entries,[]);
});

test('migration from pending review persists numbers and a corrected draft separately from confirmation',async()=>{
 const f=await fixture(),raw=f.reply().replace('【Act01】','【当前人物／阿青】');
 for(const saved of f.disk.values())delete saved.state.runtime.form_numbers;
 const host=createMatrixHost(f.options);
 f.ctx.chat.push({mes:raw});await host.sync();
 const list=await host.listTurnReviews(),input={...list.reviews.at(-1),contextKey:list.contextKey,expectedRevision:list.revision};
 const result=await host.describeTurnReview({...input,migrationPreview:true});
 assert.ok(result.newNumbers>0);assert.equal(result.issues.length,0);
 await host.reviewAction({...input,signature:result.signature,action:'migrateForms',migrationMode:'matched'});
 const reopened=createMatrixHost(f.options),after=await reopened.listTurnReviews(),draft=after.drafts[input.uid];
 assert.ok(draft.cells.includes('【Act01】'));assert.equal(after.reviews.at(-1).status,'pending');
 assert.equal((await reopened.previewNumberMigration()).count,0);
 assert.equal(f.ctx.chat.at(-1).mes,raw);assert.equal(await f.hp(),10);
 const converted={...after.reviews.at(-1),...draft,contextKey:after.contextKey,expectedRevision:after.revision};
 assert.equal((await reopened.checkTurnReview(converted)).status,'valid');
 await reopened.confirmTurn(converted);assert.equal(await f.hp(),7);
});
test('review opened during generation settlement checks the committed revision even without mail',async()=>{
 const f=await fixture();f.ctx.chat.push({is_user:true,mes:'继续'});await f.host.before('normal');f.ctx.chat.push({mes:f.reply()});
 const end=f.host.event('GENERATION_ENDED'),view=f.host.listTurnReviews();
 await end;const early=await view,late=await f.host.listTurnReviews();
 assert.equal(early.revision,late.revision);
 const input={...early.reviews.find(r=>r.status==='pending'),contextKey:early.contextKey,expectedRevision:early.revision};
 assert.equal((await f.host.checkTurnReview(input)).status,'valid');
});

test('closed workbench builds no catalog, eager reads stay independent and one open builds one index',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const report=()=>f.host.historyPerformanceReport().review;
 const before=report(),brief=await f.host.listTurnReviews({deferCatalog:true});
 assert.equal(brief.reviews.at(-1).status,'pending');
 assert.equal(report().catalogs,before.catalogs);assert.equal(report().indexBuilds,before.indexBuilds);
 assert.equal(report().deferred,before.deferred+1);
 const a=brief.catalog;assert.strictEqual(brief.catalog,a);
 assert.equal(report().catalogs,before.catalogs+1);assert.equal(report().indexBuilds,before.indexBuilds+1);
 const full=await f.host.listTurnReviews();assert.deepEqual(full.catalog,a);
 a.find(t=>t.id==='ACTOR').records[0].values.name='private edit';
 assert.equal(full.catalog.find(t=>t.id==='ACTOR').records[0].values.name,'阿青');
 assert.equal(await f.hp(),10);
});

test('a new token at the same revision invalidates late prechecks, and repeated checks reuse one verified result',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const draft=await f.draft(),id=f.ctx.chatMetadata.tisya_engine.chat_uid;
 let n=0;f.options.storage.stat=async()=>({owner:id,format:'tisya.workspace-head/1',revision:draft.expectedRevision,token:++n===1?'old':'current'});
 await assert.rejects(f.host.checkTurnReview(draft),{code:'REVIEW_STALE'});
 assert.equal(f.host.historyPerformanceReport().review.staleDrops,1);
 assert.equal((await f.host.checkTurnReview(draft)).status,'valid');
 const before=f.host.historyPerformanceReport().review;
 assert.equal((await f.host.checkTurnReview(draft)).status,'valid');
 assert.equal(f.host.historyPerformanceReport().review.checkReuses,before.checkReuses+1);
 assert.equal(f.host.historyPerformanceReport().review.settlementJobs,before.settlementJobs);
 assert.equal(await f.hp(),10);
});

import {savedRevisionBans} from '../revision.js';
import {preferenceTextRows,preferenceFormValues} from '../engine/preference-editor.mjs';
import {preferenceWishSlot} from '../engine/preferences.mjs';
import {tagProjectionInput} from '../engine/tag-system.mjs';
test('explicit revision bans and selected style survive acceptance, swipe replacement and cold re-open without replaying the story twice',async()=>{
 const f=await fixture();f.ctx.chat.push({is_user:true,mes:'递信。'},{mes:f.reply()});await f.host.sync();
 await f.host.confirmTurn(await f.draft());assert.equal(await f.hp(),7);
 const m=f.ctx.chat.at(-1);m.mes=m.mes.replace('信已交给船夫。','船夫收下了信。');await f.host.sync();
 const request={remember:true,targets:[{}],style:['克制'],ban:['微微一怔'],direction:'CANARY_DIRECTION'};
 await f.host.rememberRevisionStyle(request,m);await f.host.confirmTurn(await f.draft());
 const h=createMatrixHost(f.options);await h.sync();assert.equal(await f.hp(),7);
 const {state}=await h.readDatabase();assert.deepEqual(savedRevisionBans(state),['微微一怔']);
 const slot=preferenceWishSlot(h.config.read(),{tisya_preference_texts:JSON.stringify(preferenceTextRows(state)),tisya_preference_form_values:JSON.stringify(preferenceFormValues(state)),tisya_tag_state:JSON.stringify(tagProjectionInput(state))});
 assert.equal(slot.split('微微一怔').length-1,1);assert.match(slot,/\[TAG.SYSTEM\]/);assert.doesNotMatch(slot,/CANARY_DIRECTION/);
 await h.rememberRevisionStyle(request,m);assert.equal(Object.keys(preferenceTextRows((await h.readDatabase()).state)).length,2);
});

test('a formal archive unlocks only the original phone thread memo and checking or rewinding cannot promote it',async()=>{
 const {createPhoneWorkspace,phoneDeskInspection}=await import('../engine/phone-workspace.mjs');
 const {phonePersona}=await import('../engine/phone-prompt.mjs');
 const f=await fixture(),{host,ctx}=f,db=await host.readDatabase(),scope={key:db.contextKey,selection:'A',user:'主控'};
 const calls=[],open=()=>createPhoneWorkspace({getScope:()=>scope,
  database:{read:host.readDatabase,commit:host.commitDatabase},getCards:()=>[{name:'青',avatar:'a'},{name:'白',avatar:'b'}],
  connections:()=>[{id:'profile:aux'}],getPersona:async()=>phonePersona({story:{},prompts:{}},{},{}),
  request:async({messages})=>{
   calls.push(messages);
   return calls.length===1?'<reply><extra><sms>CANARY_PRIVATE</sms></extra><archive>【手机纪要／1】\n2 约定：CANARY_AGREEMENT</archive></reply>':'<reply><extra><sms>好。</sms></extra><archive/></reply>';
  }});
 const desk=open(),thread=['builtin/sms',desk.catalog.contacts[0].key];
 await desk.saveRoute('profile:aux','',null);await desk.reply(...thread,'明天呢？');
 const read=async()=>(await open().archiveMessages(scope.key,thread)).rows[1];
 assert.equal((await read()).ready,false);
 ctx.chat.push({mes:f.reply()});await host.sync();const draft=await f.draft();
 await host.checkTurnReview(draft);assert.equal((await read()).ready,false);
 await host.confirmTurn(draft);
 const saved=await host.readDatabase(),summary=phoneDeskInspection(saved);
 assert.equal((await read()).ready,true);assert.equal(calls.length,1);
 assert.equal(summary.smsArchive.messages,2);assert.equal(summary.smsArchive.automatic,1);assert.doesNotMatch(JSON.stringify(summary),/CANARY/);
 assert.doesNotMatch(JSON.stringify([ctx.chat,saved.state.runtime.archive,saved.state.tables.T_DYN_EVENTS]),/CANARY/);
 await open().reply('builtin/sms',desk.catalog.contacts[1].key,'打扰了');assert.doesNotMatch(JSON.stringify(calls[1]),/CANARY/);
 await open().reply(...thread,'还记得吗？');assert.match(JSON.stringify(calls[2]),/CANARY_AGREEMENT/);
 const view=await host.listTurnReviews();
 await host.rewindTurnReviews({contextKey:view.contextKey,expectedRevision:view.revision,uid:draft.uid});
 assert.equal((await read()).ready,false);
});

test('misplaced background and initial dossier have optional paragraph links across preview, save and reopen',async()=>{
 const f=await fixture(),person='【ch】\n3：合成来客',event='【e】\n20：小时候常乘 P90 线轮渡';
 const raw='<reply><body>1 初始化档案。</body><cells>'+event+'</cells><archive>'+person+'</archive></reply>';
 f.ctx.chat.push({mes:raw});await f.host.sync();
 const d=await f.draft(),view=await f.host.describeTurnReview(d);
 assert.equal(view.cells.text,person);assert.equal(view.archive.text,event);
 assert.equal(view.archive.groups[0].rows[0].evidence,'');
 const result=await f.host.checkTurnReview(d);assert.equal(result.status,'valid');assert.equal(result.archiveIssue,null);
 assert.equal((await f.host.confirmTurn(d)).status,'confirmed');
 const cold=createMatrixHost(f.options);await cold.sync();
 const {state}=await cold.export(),events=Object.values(state.tables.T_DYN_EVENTS);
 assert.equal(events.length,1);assert.equal(Object.keys(state.tables.T_CHAR_DOSSIER).length,1);
 assert.deepEqual(events[0].metadata.archive_source.paragraphs,[]);
 assert.deepEqual(events[0].metadata.archive_source.fragment_ids,[]);
 assert.equal(events[0].values.source_paragraphs??'','');
 assert.equal(Object.keys(state.tables.T_SYS_CELL_REQUESTS??{}).length,0);
 assert.equal((await cold.listTurnReviews()).reviews[0].status,'confirmed');
 assert.equal(f.ctx.chat[0].mes,raw);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatrixHost} from '../engine/host.mjs';
import {fixture} from './fixtures/turn-review-host.js';

const copy=structuredClone;
async function draft(host){
 const {reviews,contextKey,revision}=await host.listTurnReviews();
 return {...reviews.find(r=>r.status==='pending'),contextKey,expectedRevision:revision};
}
async function back(host,at=0){
 const {reviews,contextKey,revision}=await host.listTurnReviews();
 return host.rewindTurnReviews({uid:reviews[at].uid,contextKey,expectedRevision:revision});
}
function assertSingle(bundle,n){
 assert.equal(bundle.state.tables.ACTOR.a.values.hp,n);
 assert.equal(Object.keys(bundle.state.tables.T_DYN_EVENTS??{}).length,n===10?0:1);
 assert.equal(Object.keys(bundle.state.tables.T_SYS_ARCHIVE_BATCHES??{}).length,n===10?0:1);
}
async function fork(f,len){
 const parent=f.ctx,child={...parent,chatId:'other',chat:copy(parent.chat.slice(0,len)),chatMetadata:{...copy(parent.chatMetadata),main_chat:parent.chatId}};
 const options={...f.options,getContext:()=>child},host=createMatrixHost(options);
 const result=await host.ensureBound();assert.equal(result.status,'forked');
 return {child,host,options,id:result.id};
}
test('L06 truncated branch is safe on its first durable read and cannot auto-adopt a future parent decision',async()=>{
 const f=await fixture();f.ctx.chat.push({is_user:true,mes:'start'},{mes:f.reply(3)});
 await f.host.sync();await f.host.confirmTurn(await f.draft());
 const source=f.ctx.chatMetadata.tisya_engine.chat_uid,original=copy(f.disk.get(source));
 const {child,host,id,options}=await fork(f,1);
 assert.notEqual(id,source);assertSingle(f.disk.get(id),10);
 assert.equal(f.disk.get(id).turn_review.decisions.length,0);
 child.chat.push(copy(f.ctx.chat[1]));await host.sync();assertSingle(await host.export(),10);
 const first=await draft(host);assert(first.uid);await host.confirmTurn(first);assertSingle(await host.export(),7);
 child.chat[1].mes=f.reply(5);await host.sync();assertSingle(await host.export(),7);
 const next=await draft(host);assert(next.previousConfirmed);
 const before=host.dispatchReport().context;
 const [a,b]=await Promise.all([host.confirmTurn(next),host.confirmTurn(copy(next))]);
 const after=host.dispatchReport().context;
 assert.equal(a.revision,next.expectedRevision+1);assert.equal(b.revision,a.revision);
 assert.equal(after.reviewRuns,before.reviewRuns+1);
 assert.equal(after.reviewJoined,before.reviewJoined+1);
 assertSingle(await host.export(),5);
 const cold=createMatrixHost(options);await cold.sync();assertSingle(await cold.export(),5);
 await back(cold);assertSingle(await cold.export(),10);
 await assert.rejects(cold.confirmTurn(next),{code:'SAVE_CONFLICT'});
 child.chat[1].mes=f.reply(3);await cold.sync();assertSingle(await cold.export(),10);
 await cold.confirmTurn(await draft(cold));assertSingle(await cold.export(),7);
 assert.deepEqual(f.disk.get(source),original);
});
test('L06 repeated rewind is a read-only no-op, including after a cold reopen',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 await f.host.confirmTurn(await f.draft());await back(f.host);
 const before=await f.snapshot(),cold=createMatrixHost(f.options);
 assertSingle(before,10);
 const again=await back(cold);assert.equal(again.revision,before.local_revision);
 assert.deepEqual(await cold.export(),before);
});

test('L06 an already queued confirmation is stale after leaving and reopening the very same chat',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 const input=await f.draft(),before=await f.snapshot();
 const pending=f.host.confirmTurn(input);f.host.leaveChat();
 await assert.rejects(pending,{code:'REVIEW_STALE'});
 assert.deepEqual(await f.snapshot(),before);
 await f.host.confirmTurn(await f.draft());
 const rev=await f.host.listTurnReviews(),saved=await f.snapshot();
 const removal=f.host.rewindTurnReviews({uid:input.uid,expectedRevision:rev.revision,contextKey:rev.contextKey});
 f.host.leaveChat();await assert.rejects(removal,{code:'REVIEW_STALE'});
 assert.deepEqual(await f.snapshot(),saved);
});

test('L06 a fork keeps common debits, excludes later edits and bookmarks and refuses a missing inverse',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();
 await f.host.confirmTurn(await f.draft());
 const shared=await f.snapshot();
 f.ctx.chat.push({is_user:true,mes:'later'});await f.host.sync();
 const db=await f.host.readDatabase();
 await f.host.commitDatabase({operationId:'later',contextKey:db.contextKey,expectedRevision:db.revision,changes:[{tableId:'ACTOR',recordId:'a',values:{hp:1}}]});
 const id=f.ctx.chatMetadata.tisya_engine.chat_uid,source=f.disk.get(id),last=f.ctx.chat.at(-1).extra.tisya_engine.uid;
 source.readingBookmarks=[{uid:last,hash:'future',paragraphs:[{text:'future'}]}];
 source.turn_review.drafts={[last]:{cells:'future'}};
 source.turn_review.backfillReceipts=[{messageId:last,active:true}];
 const before=copy(source),child=await fork(f,1),saved=f.disk.get(child.id);
 assert.equal(saved.state.tables.ACTOR.a.values.hp,shared.state.tables.ACTOR.a.values.hp);
 assert.equal(saved.state.runtime.receipts.later,undefined);assert.equal(saved.database_operations.later,undefined);
 assert.deepEqual(saved.readingBookmarks,[]);assert.deepEqual(saved.turn_review.backfillReceipts,[]);assert.equal(saved.turn_review.drafts,undefined);
 await child.host.sync();assertSingle(await child.host.export(),7);
 assert.deepEqual(f.disk.get(id),before);
 delete source.journal.entries.at(-1).pre_turn_snapshot;
 const size=f.disk.size;
 await assert.rejects(fork(f,1),{code:'FORK_SNAPSHOT'});assert.equal(f.disk.size,size);
});

test('L06 a detached backup restores its final snapshot, without running historical edits at the new baseline',async()=>{
 const f=await fixture();f.ctx.chat.push({mes:f.reply()});await f.host.sync();await f.host.confirmTurn(await f.draft());
 const saved=await f.snapshot();
 saved.manual_edits=[{uid:'old',after_uid:'absent',patch:[{op:'set',path:['tables','ACTOR','a','values','hp'],value:1}]}];
 const child={...f.ctx,chatId:'restore',chatMetadata:{},chat:[{mes:'unrelated message'}]};
 const restored=createMatrixHost({...f.options,getContext:()=>child});
 await restored.import(saved);await restored.sync();assertSingle(await restored.export(),7);
 assert.equal((await restored.export()).detached_journals.length,1);
 assert.equal((await restored.listTurnReviews()).reviews.length,0);
 assert.equal(saved.manual_edits.length,1);
});

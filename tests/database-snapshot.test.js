import test from 'node:test';
import assert from 'node:assert/strict';
import {databaseSnapshotAtMessage,archiveMoment} from '../engine/database-snapshot.mjs';
import {inversePatch} from '../engine/journal.mjs';
import {digest,sha256} from '../engine/common.mjs';
import {messageSignature} from '../engine/message-identity.mjs';
function bundle(){
 const before={schema:{},tables:{money:{account:{values:{balance:0}}}},runtime:{}},at=structuredClone(before);at.tables.money.account.values.balance=10;const later=structuredClone(at);later.tables.money.account.values.balance=30;
 return {state:later,journal:{entries:[{uid:'reply-a',role:'assistant',signature:digest({uid:'reply-a',role:'assistant',text:'first'}),revision:1,settlement_status:'COMMITTED',pre_turn_snapshot:{inverse_patch:inversePatch(before,at)}},{uid:'later',role:'manual',signature:'later',revision:1,pre_turn_snapshot:{inverse_patch:inversePatch(at,later)}}]}};
}
test('old message uses accepted historical fields, including zero values, without writing current state',()=>{
 const b=bundle(),raw=structuredClone(b),s=databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'first',sourceId:'reply-a:candidate'},'chat-a');assert.equal(s.state.tables.money.account.values.balance,10);assert.equal(b.state.tables.money.account.values.balance,30);assert.deepEqual(b,raw);assert.match(s.snapshotId,/^matrix:reply-a:1:/);
});
test('edited or imported baseline messages have no invented historical fallback',()=>{
 const b=bundle();assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'changed'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');b.journal.entries[0].baseline=true;assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'first'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='BASELINE');
});
test('a reviewed reply accepts only its proven original host message',()=>{
 const b=bundle(),raw='first',reply='first with reviewed cells';
 b.journal.entries[0].signature=messageSignature({uid:'reply-a',role:'assistant',text:reply});
 b.turn_review={decisions:[{uid:'reply-a',sourceHash:sha256(raw),reply}],legacy:[]};
 const snapshot=databaseSnapshotAtMessage(b,{uid:'reply-a',raw,sourceId:'reply-a:candidate'},'chat-a');
 assert.equal(snapshot.acceptedSource,'REVIEWED');assert.equal(snapshot.state.tables.money.account.values.balance,10);
 assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'arbitrary rewrite',sourceId:'reply-a:candidate'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');
 b.turn_review.decisions[0].active=false;
 assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw,sourceId:'reply-a:candidate'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');
});
test('canonical accepted source verifies the original host text without duplicated review metadata',()=>{
 const b=bundle(),raw='original host reply',reply='accepted reply with cells';
 b.journal.entries[0].signature=messageSignature({uid:'reply-a',role:'assistant',text:reply});
 b.state.runtime.sources={'main/reply-a@1':{entry_id:'reply-a',revision:1,reply_raw:reply,reply_sha256:sha256(reply),host_message_sha256:sha256(raw)}};
 const snapshot=databaseSnapshotAtMessage(b,{uid:'reply-a',raw,sourceId:'reply-a:candidate'},'chat-a');
 assert.equal(snapshot.acceptedSource,'SOURCE');assert.equal(snapshot.state.tables.money.account.values.balance,10);
 assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'unreviewed replacement',sourceId:'reply-a:candidate'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');
 delete b.state.runtime.sources['main/reply-a@1'].host_message_sha256;
 assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw,sourceId:'reply-a:candidate'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');
});
test('tisya-archive-pending repair verifies against the latest active reviewed reply, not the superseded first save',()=>{
 const b=bundle(),raw='original host reply',first='first reviewed cells',repaired='repaired reviewed cells and archive';
 b.journal.entries[0].signature=messageSignature({uid:'reply-a',role:'assistant',text:repaired});
 b.turn_review={decisions:[{uid:'reply-a',sourceHash:sha256(raw),reply:first,archive_pending:true},{uid:'reply-a',sourceHash:sha256(raw),reply:repaired}],legacy:[]};
 const snapshot=databaseSnapshotAtMessage(b,{uid:'reply-a',raw,sourceId:'reply-a:candidate'},'chat-a');
 assert.equal(snapshot.acceptedSource,'REVIEWED');assert.equal(snapshot.state.tables.money.account.values.balance,10);
 assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'unreviewed replacement',sourceId:'reply-a:candidate'},'chat-a'),error=>error.code==='SNAPSHOT_UNVERIFIED'&&error.details.reason==='SIGNATURE_MISMATCH');
});
test('malformed later history and source mismatch preserve evidence and fail closed',()=>{
 const b=bundle();assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'first',sourceId:'other:x'},'chat-a'),/身份/);delete b.journal.entries[1].pre_turn_snapshot;assert.throws(()=>databaseSnapshotAtMessage(b,{uid:'reply-a',raw:'first'},'chat-a'),/恢复链/);
});

const m={uid:'reply-a',role:'assistant',text:'first'},ref={uid:m.uid,hash:sha256(m.text)};
test('R08 historical lookup uses only the accepted message and ignores text embedded in a bookmark',()=>{
 const b=bundle();
 const bookmark={...ref,id:'book',floor:1,paragraphs:[{id:1,text:'PRIVATE_WRONG'}]};
 b.readingBookmarks=[bookmark];
 const snapshot=archiveMoment(b,[m],{bookmarkId:'book'},'chat');
 assert.equal(snapshot.state.tables.money.account.values.balance,10);
 assert.equal(snapshot.point.hash,ref.hash);
 assert(!JSON.stringify(snapshot.point).includes('PRIVATE'));
 for(const bad of [{uid:m.uid},{...ref,snapshotId:'mismatch'},{...ref,raw:'first'},{...ref,bookmarkId:'book'},{bookmarkId:'gone'}]){
  assert.equal(archiveMoment(b,[m],bad,'chat'),null);
 }
 b.readingBookmarks.push(bookmark);
 assert.equal(archiveMoment(b,[m],{bookmarkId:'book'},'chat'),null);
});
test('R08 rejected or unverified history never substitutes a live row, a damaged later link, or another prefix',()=>{
 const b=bundle(),root={uid:'prev',role:'user',text:'start'};
 b.journal.entries.unshift({...root,signature:messageSignature(root)});
 assert.equal(archiveMoment(b,[root,m],ref,'chat').state.tables.money.account.values.balance,10);
 assert.equal(archiveMoment(b,[{...root,text:'different'},m],ref,'chat'),null);
 assert.equal(archiveMoment(b,[root,{...m,text:'replacement'}],ref,'chat'),null);
 assert.equal(archiveMoment(b,[root,{...m,role:'user'}],ref,'chat'),null);
 const tail=b.journal.entries.at(-1);
 tail.uid='database:later';tail.pre_turn_snapshot.inverse_patch=[];
 b.state.runtime.receipts={later:{status:'COMMITTED'}};
 assert.equal(archiveMoment(b,[root,m],ref,'chat'),null);
 delete tail.pre_turn_snapshot;
 assert.throws(()=>archiveMoment(b,[root,m],ref,'chat'),{code:'SNAPSHOT_PATCH'});
 b.journal.entries[1].settlement_status='FAILED';
 assert.throws(()=>archiveMoment(b,[root,m],ref,'chat'),{code:'SNAPSHOT_REJECTED'});
});

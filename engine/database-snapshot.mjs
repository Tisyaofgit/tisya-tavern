import {clone,sha256,fail} from './common.mjs';
import {rewind} from './journal.mjs';
import {reviewProjection} from './turn-review.mjs';
import {acceptedMessageSource,messageSignature} from './message-identity.mjs';

// The editor needs the state before this turn, including when the current
// candidate rerolls an already confirmed turn. Never subtract it twice.
export function databaseSnapshotBeforeMessage(bundle,{uid}={},contextKey){
 if(typeof contextKey!=='string'||!contextKey||typeof uid!=='string'||!uid)fail('SNAPSHOT_SCOPE','本轮预览需要当前会话与消息身份');
 const entries=bundle?.journal?.entries,positions=entries?.flatMap((e,i)=>e.uid===uid?[i]:[])??[];
 if(positions.length!==1||entries[positions[0]].baseline)fail('SNAPSHOT_MISSING','本轮缺少可核对的前置快照');
 let state=clone(bundle.state);
 for(const entry of entries.slice(positions[0]).reverse()){
  const patch=entry.pre_turn_snapshot?.inverse_patch;if(!Array.isArray(patch))fail('SNAPSHOT_PATCH','本轮恢复链缺少可验证补丁');
  state=rewind(state,patch);
 }
 return {state,contextKey,uid};
}

// Read exactly the accepted database state at a message. This function owns no
// persistence, does not reconcile new text, and never substitutes current rows.
export function databaseSnapshotAtMessage(bundle,{uid,raw,role='assistant',sourceId}={},contextKey){
 if(typeof contextKey!=='string'||!contextKey||typeof uid!=='string'||!uid||typeof raw!=='string')fail('SNAPSHOT_SCOPE','历史记录需要当前会话、消息ID与原文');
 if(sourceId!==undefined&&(!sourceId.startsWith(uid+':')||sourceId.length===uid.length+1))fail('SNAPSHOT_SOURCE','历史引用与消息身份不符');
 const entries=bundle?.journal?.entries;if(!bundle?.state||!Array.isArray(entries))fail('SNAPSHOT_MISSING','该消息没有可核对的表单历史快照');
 const indexes=entries.flatMap((entry,index)=>entry.uid===uid?[index]:[]);if(indexes.length!==1)fail('SNAPSHOT_MISSING','历史消息未入档或身份重复');
 const at=indexes[0],entry=entries[at];
 if(entry.baseline||entry.settlement_status==='BASELINE')fail('SNAPSHOT_UNVERIFIED','该消息仅有基线快照，未用当前数据替代',{reason:'BASELINE'});
 const acceptedSource=acceptedMessageSource(bundle,entry,raw);
 if(!acceptedSource)fail('SNAPSHOT_UNVERIFIED','该消息原文与已保存快照不同，未用当前数据替代',{reason:'SIGNATURE_MISMATCH'});
 if(entry.settlement_status==='FAILED'||entry.role==='assistant_pending')fail('SNAPSHOT_REJECTED','该消息的表单修改没有通过接纳');
 let state=clone(bundle.state);
 for(const later of entries.slice(at+1).reverse()){
  const patch=later.pre_turn_snapshot?.inverse_patch;if(!Array.isArray(patch))fail('SNAPSHOT_PATCH','历史恢复链缺少可验证补丁');
  state=rewind(state,patch);
 }
 return {state,revision:entry.revision,contextKey,snapshotId:'matrix:'+uid+':'+entry.revision+':'+entry.signature,sourceId:sourceId??null,uid,signature:entry.signature,acceptedSource,hostMessageSha256:sha256(raw)};
}

// A bookmark locates an original. Neither its text nor a caller-supplied
// copy of the database can establish what a character was allowed to see.
export function archiveMoment(bundle,messages,locator,contextKey){
 if(!locator||Object.getPrototypeOf(locator)!==Object.prototype)return null;
 const keys=Reflect.ownKeys(locator),bookmark=Object.hasOwn(locator,'bookmarkId');
 if(keys.some(k=>k!=='snapshotId'&&!(bookmark?k==='bookmarkId':k==='uid'||k==='hash')))return null;
 let source=locator;
 if(bookmark){
  const found=(bundle.readingBookmarks??[]).filter(b=>b.id===locator.bookmarkId);
  if(!locator.bookmarkId||found.length!==1)return null;
  source=found[0];
 }
 const {uid,hash}=source;
 if(typeof uid!=='string'||!uid||typeof hash!=='string'||!hash)return null;
 const at=messages.findIndex(m=>m.uid===uid),raw=messages[at];
 if(raw?.role!=='assistant'||sha256(raw.text)!==hash||bookmark&&source.floor!==at+1)return null;
 // Validate the saved context without settling a pending reply or running
 // the world clock. A different earlier floor can change the same later text.
 const entries=bundle.journal?.entries?.filter(e=>e.role!=='manual');
 if(!entries||entries.length!==messages.length||entries[at]?.role!=='assistant')return null;
 const projected=reviewProjection(bundle,messages);
 if(projected.reviews.some(r=>r.previousConfirmed||r.index<=at&&r.status!=='confirmed'))return null;
 if(entries.some((e,i)=>e.uid!==messages[i].uid||e.signature!==messageSignature(projected.messages[i])))return null;
 const snap=databaseSnapshotAtMessage(bundle,{uid,raw:raw.text},contextKey);
 // A damaged reverse chain must not leave later receipts or source rows
 // available as if they were already present at the requested floor.
 const journal=bundle.journal.entries;
 const later=journal.slice(journal.indexOf(entries[at])+1);
 const sources=new Set(Object.values(snap.state.runtime?.sources??{}).map(s=>s.entry_id));
 for(const e of later){
  if(e.role==='assistant'&&sources.has(e.uid))return null;
  if(e.role==='manual'&&e.uid.startsWith('database:')&&snap.state.runtime?.receipts?.[e.uid.slice(9)])return null;
 }
 if(Object.hasOwn(locator,'snapshotId')&&locator.snapshotId!==snap.snapshotId)return null;
 return {state:snap.state,point:Object.freeze({uid,hash,snapshotId:snap.snapshotId,revision:snap.revision})};
}

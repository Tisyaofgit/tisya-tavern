import {settleReviewedMail} from './journey-mail-reviewed.mjs';
import {projectReviewSchema} from './review-workflow.mjs';
import {reviewProjection} from './turn-review.mjs';
import {clone,cloneJson,fail,sha256,asError,stable} from './common.mjs';
import {messageSignature} from './message-identity.mjs';
import {Runtime} from './runtime.mjs';
import {acceptReply} from './reply.mjs';
import {normalizeEnvelope} from './tags.mjs';
import {assertReplyFormVersion,REPLY_FORM_OWNERSHIP_VERSION} from './reply-form-ownership.mjs';
// JSON values in a bundle are acyclic. Compare them directly instead of
// canonicalizing the whole database at every node of every inverse patch.
function sameJson(a,b,arrayItem=false){
 if(a&&typeof a.toJSON==='function')a=a.toJSON();if(b&&typeof b.toJSON==='function')b=b.toJSON();
 if(a===b)return true;
 if(a===null||b===null||typeof a!=='object'||typeof b!=='object'){const left=JSON.stringify(a),right=JSON.stringify(b);return left===right||(arrayItem&&(left??'null')===(right??'null'));}
 if(Array.isArray(a)||Array.isArray(b)){if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!sameJson(a[i],b[i],true))return false;return true;}
 const serializable=v=>{if(v&&typeof v.toJSON==='function')v=v.toJSON();return v!==undefined&&typeof v!=='function'&&typeof v!=='symbol';},aKeys=Object.keys(a).filter(k=>serializable(a[k])),bKeys=Object.keys(b).filter(k=>serializable(b[k]));if(aKeys.length!==bKeys.length)return false;
 for(const key of aKeys)if(!Object.hasOwn(b,key)||!sameJson(a[key],b[key]))return false;return true;
}
export function inversePatch(before,after,path=[]){
 if(sameJson(before,after))return [];if(before&&after&&typeof before==='object'&&typeof after==='object'&&!Array.isArray(before)&&!Array.isArray(after)){const out=[];for(const k of [...new Set([...Object.keys(before),...Object.keys(after)])].sort()){const p=[...path,k];if(!Object.hasOwn(before,k))out.push({op:'remove',path:p});else if(!Object.hasOwn(after,k))out.push({op:'set',path:p,value:clone(before[k])});else out.push(...inversePatch(before[k],after[k],p));}return out;}
 if(Array.isArray(before)&&Array.isArray(after)){let common=0;while(common<Math.min(before.length,after.length)&&sameJson(before[common],after[common]))common++;if(common===before.length)return [{op:'truncate',path,length:before.length}];if(before.length===after.length)return before.slice(common).flatMap((v,i)=>inversePatch(v,after[common+i],[...path,common+i]));return [{op:'splice',path,index:common,remove:after.length-common,items:clone(before.slice(common))}];}return [{op:'set',path,value:clone(before)}];
}
// Borrow only the paths of an authoritative journal patch. The same paths
// work in either direction; additions/removals follow the actual endpoints.
// Neither operation payloads nor field values may escape in this receipt.
const incomplete=Object.freeze({complete:false,fields:Object.freeze([]),records:Object.freeze([])});
const referenceTypes=new Set(['REF','CHILD_REF','REF_LIST','ROW_REF']);
const rowParts=new Set(['values','states','formulas','metadata']);
const bookkeeping=new Set(['revision','receipts','form_numbers','bookHeads']);
const runtimeLists=new Set(['archive','archive_queue','turn_order','events','preferences','failures']);
function initialContainer(key,previous,next){
 if(previous!==undefined)return false;
 if(key==='sources')return !!next&&!Array.isArray(next)&&typeof next==='object'&&!Object.keys(next).length;
 return runtimeLists.has(key)&&Array.isArray(next)&&!next.length;
}
const validKey=value=>typeof value==='string'&&value.length>0;
const ownValue=(object,key)=>Object.hasOwn(object??{},key)?object[key]:undefined;
export function matrixChanges(patch,before,after){
 if(!Array.isArray(patch)||!before?.tables||!after?.tables)return incomplete;
 const rows=new Map(),schemas=new Map(),fields=[],records=[];
 const rowFor=(tableId,recordId)=>{
  const id=JSON.stringify([tableId,recordId]);
  if(!rows.has(id)){
   const read=state=>ownValue(ownValue(state.tables,tableId),recordId);
   const left=read(before),right=read(after);
   rows.set(id,{tableId,recordId,left,right,kind:!left?'add':!right?'remove':null,cells:new Set()});
  }
  return rows.get(id);
 };
 // Index the declared fields of touched tables once, never the table rows.
 const schemaFor=tableId=>{
  if(!schemas.has(tableId)){
   const specs=ownValue(after.schema,tableId)?.fields??ownValue(before.schema,tableId)?.fields;
   if(!Array.isArray(specs))return null;
   const links=new Map(),declared=new Map();
   for(const spec of specs){
    declared.set(spec.key,spec);
    if(!referenceTypes.has(spec.type)||typeof spec.ref!=='string'||!spec.ref.startsWith('@'))continue;
    const source=spec.ref.slice(1).split('.')[0];
    if(!links.has(source))links.set(source,[]);
    links.get(source).push(spec.key);
   }
   schemas.set(tableId,{declared,links});
  }
  return schemas.get(tableId);
 };
 for(const op of patch){
  if(!Array.isArray(op?.path)||!['set','remove','truncate','splice'].includes(op.op))return incomplete;
  const [root,tableId,recordId,part,field]=op.path;
  if(root==='runtime'){
   if(bookkeeping.has(tableId))continue;
   if(op.path.length===2&&initialContainer(tableId,before.runtime?.[tableId],after.runtime?.[tableId]))continue;
   return incomplete;
  }
  if(root!=='tables'||!validKey(tableId)||!validKey(recordId))return incomplete;
  const row=rowFor(tableId,recordId),{left,right}=row;
  if(!left&&!right)return incomplete;
  // Structural changes invalidate every registered cell of that row without
  // generating a large list for e.g. all the newly appended history rows.
  if(!left||!right)continue;
  if(!rowParts.has(part))return incomplete;
  if(op.path.length===4){
   if(!sameJson(left[part],right[part])){
    if(part==='metadata')row.kind='metadata';
    else return incomplete;
   }
   continue;
  }
  if(!validKey(field))return incomplete;
  if(row.cells.has(field)||sameJson(ownValue(left[part],field),ownValue(right[part],field)))continue;
  const schema=schemaFor(tableId);
  if(part==='metadata'&&!schema?.declared.has(field))row.kind='metadata';
  else if(!schema?.declared.has(field))return incomplete;
  else row.cells.add(field);
 }
 // Follow only the stored owner chain in both snapshots. Membership changes
 // invalidate both parents even when the displayed value stayed identical.
 // A Map visits new parents as they are appended and terminates on cycles.
 for(const [key,row] of rows)if(!row.kind&&!row.cells.size)rows.delete(key);
 for(const row of rows.values()){
  for(const [state,record] of [[before,row.left],[after,row.right]]){
   if(!record)continue;
   const v=record.values,meta=row.tableId==='X_RECORD_META';
   const table=meta?v?.table_id:v?.owner_table??v?.owner_form,id=meta?v?.record_id:v?.owner_row_uuid;
   if(!validKey(table)||!validKey(id)||!ownValue(ownValue(state.tables,table),id))continue;
   const parent=rowFor(table,id);
   if(meta)parent.kind??='metadata';
   else if(validKey(v.owner_field)&&schemaFor(table)?.declared.has(v.owner_field)){
    parent.cells.add(v.owner_field);
    (parent.childFields??=new Set()).add(v.owner_field);
   }
  }
 }
 for(const {tableId,recordId,kind,cells,childFields} of rows.values()){
  if(kind)records.push(Object.freeze({tableId,recordId,kind}));
  if(!cells.size||kind==='add'||kind==='remove')continue;
  const {declared,links}=schemaFor(tableId);
  for(const field of cells){
   for(const linked of links.get(field)??[])cells.add(linked);
   const relation=referenceTypes.has(declared.get(field)?.type)||links.has(field)||childFields?.has(field)||
    field==='owner_field'||tableId==='X_OBJECT_BINDINGS'||tableId==='M_FIELD_REFERENCES';
   fields.push(Object.freeze({tableId,recordId,field,relation}));
  }
 }
 return Object.freeze({complete:true,fields:Object.freeze(fields),records:Object.freeze(records)});
}
export function rewind(state,ops){for(const op of [...ops].reverse()){const path=op.path;if(!path.length){if(op.op!=='set')fail('SNAPSHOT_PATCH','根快照操作无效');state=clone(op.value);continue;}let parent=state;for(const k of path.slice(0,-1))parent=parent[k];const key=path.at(-1);if(op.op==='remove')delete parent[key];else if(op.op==='set')parent[key]=clone(op.value);else if(op.op==='truncate')parent[key].length=op.length;else if(op.op==='splice')parent[key].splice(op.index,op.remove,...clone(op.items));else fail('SNAPSHOT_PATCH','未知恢复操作');}return state;}
// Source settings saved while a reply is pending precede its settlement.
// Only a committed source transaction on the very same native reply can
// survive pending -> reviewed. Never replay an old revision/index patch on
// top of a newly settled turn, or loosen other database operations' anchors.
function sourceSaveBeforeReview(bundle,edit,original,projected,reviews){
 if(!edit.uid?.startsWith('database:extension-sources:')||!bundle.turn_review)return -1;
 const id=edit.uid.slice('database:'.length),op=bundle.database_operations?.[id];
 if(!op||op.anchor_uid!==edit.after_uid||edit.anchor_chain.at(-1)?.uid!==edit.after_uid)return -1;
 const receipt=edit.patch.find(p=>p.op==='set'&&p.path.length===3&&p.path[0]==='runtime'&&
  p.path[1]==='receipts'&&p.path[2]===id)?.value;
 if(receipt?.status!=='COMMITTED'||receipt.operation_id!==id||receipt.request_sha256!==op.hash||
    receipt.result?.source?.kind!=='extension-sources')return -1;
 let before=-1;
 for(const [i,a] of edit.anchor_chain.entries()){
  const raw=original[i],now=projected[i];
  if(!raw||raw.uid!==a.uid||now?.uid!==a.uid)return -1;
  if(messageSignature(now)===a.signature){
   if(before>=0&&now.role==='assistant')return -1;
   continue;
  }
  const review=reviews.find(r=>r.index===i);
  if(now.role!=='assistant'||!['assistant','assistant_pending'].includes(raw.role)||
     review?.decision?.sourceHash!==review?.sourceHash||review?.decision?.reply!==now.text||
     messageSignature({...raw,role:'assistant_pending'})!==a.signature)return -1;
  if(before<0)before=i;
 }
 return before;
}

// Called only on the private copy of a fork, before its first durable write.
// A branch inherits the proven prefix, never a second execution of that prefix.
// A changed/new tail will take the normal pending-review path on the next sync.
export function forkHistory(bundle,messages){
 const journal=bundle.journal,entries=journal.entries;
 const {messages:projected,reviews}=reviewProjection(bundle,messages);
 const unconfirmed=new Set(reviews.filter(r=>r.previousConfirmed).map(r=>r.uid));
 const retained=new Set(),native=new Map();
 const baseline=new Map((journal.baseline_messages??[]).map(m=>[m.uid,m]));
 let pos=0,end=0;
 for(const entry of entries){
  if(entry.role!=='manual'){
   const m=projected[pos];
   if(!m||m.uid!==entry.uid||unconfirmed.has(m.uid))break;
   // Baseline IDs survive native edits and swipes. A reused ID is not
   // evidence for carrying the writes that followed the old text.
   const original=entry.baseline?baseline.get(entry.uid):null;
   const signature=entry.signature??(original&&messageSignature(original));
   if(signature!==messageSignature(m))break;
   native.set(m.uid,messages[pos]);pos++;
  }
  retained.add(entry.uid);end++;
 }
 const removed=entries.length-end;
 if(removed){
  for(let i=entries.length-1;i>=end;i--){
   const patch=entries[i].pre_turn_snapshot?.inverse_patch;
   if(!Array.isArray(patch))fail('FORK_SNAPSHOT','分支缺少回退凭据，原存档已保留');
   bundle.state=rewind(bundle.state,patch);
  }
  entries.length=end;
 }
 // Drop dormant future approvals as well. Reusing an old message ID in
 // this child cannot authorize a decision made after the branch point.
 // Imported messages remain non-payable, even when the new tail differs.
 if(journal.baseline_messages)journal.baseline_messages=messages.filter(m=>baseline.has(m.uid)).map(m=>
  native.has(m.uid)?baseline.get(m.uid):{uid:m.uid,role:m.role,text:m.text});
 for(const uid of Object.keys(journal.revision_by_uid??{}))if(!retained.has(uid))delete journal.revision_by_uid[uid];
 if(bundle.turn_review){
  const review=bundle.turn_review;
  review.decisions=review.decisions.filter(d=>native.has(d.uid));
  review.legacy=review.legacy.filter(d=>native.has(d.uid));
  delete review.drafts;delete review.backfill;
  if(review.backfillReceipts)review.backfillReceipts=review.backfillReceipts.filter(r=>native.has(r.messageId));
 }
 if(bundle.readingBookmarks)bundle.readingBookmarks=bundle.readingBookmarks.filter(b=>
  native.has(b.uid)&&b.hash===sha256(native.get(b.uid).text??''));
 delete bundle.journey_mail_candidates;
 if(bundle.manual_edits)bundle.manual_edits=bundle.manual_edits.filter(edit=>retained.has(edit.uid));
 for(const [id,op]of Object.entries(bundle.database_operations??{})){
  if(op.anchor_uid&&!native.has(op.anchor_uid)&&!bundle.state.runtime?.receipts?.[id])delete bundle.database_operations[id];
 }
 for(const [id,op]of Object.entries(bundle.phone_action_reservations??{})){
  if(op.operationId&&!Object.hasOwn(bundle.database_operations??{},op.operationId))delete bundle.phone_action_reservations[id];
 }
 return {removed,shared:pos};
}

export function reconcile(bundle,messages,scope,execution={}){
 if(!bundle?.state?.schema||!bundle.state.tables)fail('CHAT_BUNDLE','请先绑定引擎状态');
 const sourceMessages=messages,projection=reviewProjection(bundle,messages),projectedSources=projection.messages;
 messages=projectedSources.slice();
 for(const edit of bundle.manual_edits??[]){
  const nativeMessages=edit.kind==='reviewBackfill'?sourceMessages:projectedSources;
  let at=-1,beforeReview=false;
  if(edit.strict&&(edit.anchor_chain??[]).some((a,i)=>nativeMessages[i]?.uid!==a.uid||messageSignature(nativeMessages[i])!==a.signature)){
   const before=sourceSaveBeforeReview(bundle,edit,sourceMessages,projectedSources,projection.reviews);
   if(before<0)continue;
   beforeReview=true;
   at=messages.findIndex(m=>m.uid===projectedSources[before].uid)-1;
  }else{
   for(const uid of [edit.after_uid,...(edit.previous_uids??[]).slice().reverse()]){
    const found=messages.findIndex(m=>m.uid===uid);if(found>=0){at=found;break;}
   }
  }
  while(messages[at+1]?.role==='manual')at++;
  messages.splice(at+1,0,{uid:edit.uid,role:'manual',text:JSON.stringify(edit.patch),manualPatch:edit.patch,beforeReview});
 }
 let state=cloneJson(bundle.state);const journal=cloneJson(bundle.journal??{entries:[],revision_by_uid:{}});journal.entries??=[];journal.revision_by_uid??={};const ids=messages.map(m=>m.uid);if(ids.some(x=>typeof x!=='string'||!x)||new Set(ids).size!==ids.length)fail('MESSAGE_IDENTITY','每条消息需要唯一稳定ID');scope=scope??journal.scope??state.runtime?.scope??{};if(journal.scope&&stable(journal.scope)!==stable(scope))fail('CHAT_SCOPE_CHANGED','请通过分支操作改变会话作用域');journal.scope=clone(scope);state.runtime??={};state.runtime.scope=clone(scope);
 const desired=messages.map(m=>({...m,signature:messageSignature(m)})),baseline=new Map((journal.baseline_messages??[]).map(m=>[m.uid,m]));for(const [i,e] of journal.entries.entries())if(e.baseline&&e.signature==null){
  const b=baseline.get(e.uid)??{},m=desired[i];
  e.signature=m&&m.uid===e.uid&&m.role===b.role&&m.text===b.text?m.signature:messageSignature({role:b.role??null,text:b.text,uid:e.uid});
 }
 // Capture accepted provenance before rewind removes the corresponding source.
 // Only an unchanged descendant reuses its saved decoder. Any edited reply is
 // a new revision and uses the current contract, including a new candidate on
 // an old message ID. The reply text cannot opt itself into legacy ownership.
 const replayFormVersions=new Map(),sourcesByEntry=new Map();
 for(const source of Object.values(state.runtime.sources??{})){const key=source.entry_id+'@'+source.revision,group=sourcesByEntry.get(key)??[];group.push(source);sourcesByEntry.set(key,group);}
 for(const entry of journal.entries){
  if(entry.role!=='assistant')continue;
  const originalSources=sourcesByEntry.get(entry.uid+'@'+entry.revision)??[],source=state.runtime.sources?.[`${scope.branch_ref??'main'}/${entry.uid}@${entry.revision}`]??(originalSources.length===1?originalSources[0]:null),entryVersion=entry.reply_form_ownership_version,sourceVersion=source?.reply_form_ownership_version;
  if(entryVersion&&sourceVersion&&entryVersion!==sourceVersion)fail('REPLY_FORM_VERSION','已存回复与日志的表单协议版本不一致',{uid:entry.uid,entryVersion,sourceVersion});
  if(source||entryVersion)replayFormVersions.set(entry.uid,{signature:entry.signature,version:sourceVersion??entryVersion??null,filtered:!!source?.settlement?.proposals?.repeatedEvidence});
 }
 let common=0;while(common<Math.min(journal.entries.length,desired.length)&&journal.entries[common].uid===desired[common].uid&&journal.entries[common].signature===desired[common].signature)common++;
 for(const message of desired.slice(common)){
  const prior=replayFormVersions.get(message.uid);
  if(!baseline.has(message.uid)&&prior?.signature===message.signature)assertReplyFormVersion(prior.version);
 }
 const rewound=journal.entries.length-common;for(const entry of journal.entries.slice(common).reverse())state=rewind(state,entry.pre_turn_snapshot.inverse_patch);journal.entries=journal.entries.slice(0,common);const reports=[];if(bundle.turn_review)projectReviewSchema(state,bundle.turn_review.settings??{});
 // Keep quoted user evidence local. A historical answer has its own review
 // and must not silently lose a candidate during an unrelated rebuild.
 let currentInput,previousInput;
 const remember=m=>{if(m.role==='user'){previousInput=currentInput;currentInput=m.text??'';}};
 for(let i=common-1;i>=0&&previousInput===undefined;i--)if(desired[i].role==='user'){
  if(currentInput===undefined)currentInput=desired[i].text??'';
  else previousInput=desired[i].text??'';
 }
 for(let index=common;index<desired.length;index++){
  const m=desired[index];remember(m);
  const before=JSON.stringify(state);
  // A first pending message originally initialized the runtime before
  // these settings were saved. Reproduce that baseline on an empty chat.
  if(m.role==='manual'&&m.beforeReview&&!state.runtime.receipts)state=new Runtime(state,execution,true).data;
  // A manual diff was computed against the persisted state, including
  // its exact schema array lengths. Replay it before Runtime registers
  // new optional fields, or the same append runs twice on existing chats.
  if(m.role==='manual')state=rewind(state,m.manualPatch);
  const e=new Runtime(state,execution,true,before),revision=(journal.revision_by_uid[m.uid]??0)+1,previousProtocol=replayFormVersions.get(m.uid),formOwnershipVersion=previousProtocol?.signature===m.signature?previousProtocol.version:REPLY_FORM_OWNERSHIP_VERSION; journal.revision_by_uid[m.uid]=revision;let result=null;const warnings=[];
  if(baseline.has(m.uid)){const b=baseline.get(m.uid);if(m.signature!==messageSignature({role:b.role,text:b.text,uid:m.uid}))warnings.push({code:'BASELINE_HISTORY_CHANGED',message:'此楼属于导入前历史，没有当时快照；未重新结算其指令'});}
  else if(m.role==='manual'){result={status:'MANUAL_APPLIED'};}
  else if(m.role==='assistant'&&m.text?.trim()){const raw=m.text,canonical=normalizeEnvelope(raw);let text=raw;if(!/^\s*<reply\b/i.test(canonical)){text='<reply><body>'+raw+'</body></reply>';warnings.push({code:'HOST_BODY_WRAPPED',message:'普通正文保留原文，未从散文推断状态指令'});}
   try{result=acceptReply(e,text,m.uid,revision,scope.branch_ref??'main',{formOwnershipVersion,manualConfirmed:!!m.review_confirmed,feedback:previousInput===undefined||previousProtocol?.signature===m.signature&&!previousProtocol.filtered?null:{current:currentInput,previous:previousInput}});if(result.status==='FAILED')warnings.push(result.error);else{const data=(result.receipt??result).result;warnings.push(...data.warnings);const source=e.data.runtime.sources[data.source_key];source.host_message_sha256=sha256(raw);source.host_message_source_field=text===raw?'reply_raw':'body_raw';if(m.journeyMail)settleReviewedMail(e,source,m.journeyMail);}}catch(x){const error=asError(x);warnings.push(error);e.data.runtime.host_rejected??={};e.data.runtime.host_rejected[m.uid]={text:raw,sha256:sha256(raw),revision,error};result={status:'FAILED',error};}}
  if(e.data.runtime.calendar||Object.keys(e.rows('X_WORLD_CLOCKS')).length)try{e.clock();}catch(x){warnings.push({code:'MATERIALS_CONFIG',message:'正文保留，历法配置需要修复',error:asError(x)});}
  state=e.data;const source=state.runtime.sources?.[`${scope.branch_ref??'main'}/${m.uid}@${revision}`],unchangedContext=['user','system'].includes(m.role)&&JSON.stringify(state)===before,entry={uid:m.uid,signature:m.signature,role:m.role,revision,pre_turn_snapshot:{format:'tisya.inverse-patch.v1',inverse_patch:unchangedContext?[]:inversePatch(JSON.parse(before),state)},warnings,settlement_status:result?.status??'CONTEXT_ONLY',...(source?.reply_form_ownership_version?{reply_form_ownership_version:source.reply_form_ownership_version}:{})};journal.entries.push(entry);reports.push({uid:m.uid,revision,status:entry.settlement_status,warnings});
 }
 const {state:oldState,journal:oldJournal,...metadata}=bundle;
 return {bundle:{...clone(metadata),format:'tisya.chat-bundle.v1',state,journal},result:{common_prefix:common,rewound,processed:reports.length,turns:reports,warnings:[...(journal.notices??[]),...journal.entries.flatMap(e=>e.warnings.map(w=>({...w,message_uid:e.uid,revision:e.revision})))],replayed_descendants:rewound?Math.max(0,reports.length-1):0}};
}

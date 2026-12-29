import {checkClueClosures} from './story-index.mjs';
import {paragraphEvidence} from './paragraph-evidence.mjs';
import {quotePointer,quoteField} from './paragraph-quotes.mjs';
import {clone,digest,stableId,fail,asError} from './common.mjs';
import {formNumberIndex,recordFormCode} from './form-record-codes.mjs';
import {Runtime} from './runtime.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges,sheetSections,matrixInputLine,existingRecordCandidates,matrixNewHeading} from '../tables/foundation/engine.js';
import {REPLY_FORM_OWNERSHIP_VERSION,assertReplyFormOwnership,assertReplyFormVersion} from './reply-form-ownership.mjs';
export {ARCHIVE_ROUTES,ARCHIVE_TABLE_IDS,ARCHIVE_PROTOCOL} from './reply-form-ownership.mjs';

// One archive consumer: semantic rows become the same reviewable workbook used
// by main cells and creation. The enclosing reply journal owns persistence.
const check=(ok,code,message,details)=>{if(!ok)fail(code,message,details);};
const VERSION='tisya.semantic-archive/1';
const own=(o,k)=>Object.hasOwn(o??{},k);
const fieldState=(row,key)=>({present:own(row?.values,key),value:clone(row?.values?.[key]??null),state:row?.states?.[key]??'unset'});
function evidence(text,source,group){
 const refs=[...String(text).replace(/[Ｐｐ０-９]/g,c=>c.normalize('NFKC')).matchAll(/\bP(\d+)(?:[.．]{2}P?(\d+))?\b/gi)],ids=new Set();
 for(const m of refs){const from=Number(m[1]),to=Number(m[2]??m[1]);check(from>=1&&to>=from&&to<=source.fragments.length,'ARCHIVE_EVIDENCE','【'+group+'】归档引用的正文段号越界或倒序',{reference:m[0],paragraphs:source.fragments.length,formLocation:{heading:group}});for(let n=from;n<=to;n++)ids.add('P'+n);}
 return [...ids];
}
function matchesGuards(runtime,guards){return guards.every(guard=>{const row=runtime.rows(guard.tableId)[guard.recordId];return !!row===guard.exists&&Object.entries(guard.fields).every(([key,before])=>digest(fieldState(row,key))===digest(before));});}
function stagingView(runtime,sourceKey){
 const skipped=new Set(),warnings=[];let temp,dependencies,schema;
 // The normal path applies each already staged plan once. A failed batch is
 // isolated by rebuilding the temporary view without it, never by committing it.
 for(;;){temp=new Runtime(runtime.data);dependencies=new Map();schema=[];let failed=false;
  for(const batch of runtime.data.runtime.archive_queue){
   if(batch.source_key===sourceKey)break;
   if(skipped.has(batch.source_key)||batch.format!==VERSION||batch.status!=='staged'||batch.plan?.ownership_version!==REPLY_FORM_OWNERSHIP_VERSION||!matchesGuards(temp,batch.plan.guards))continue;
   const added=[];try{
    for(const change of batch.plan.schema??[])if(!temp.data.schema[change.tableId].fields.some(f=>f.key===change.field.key)){temp.declareField(change.tableId,change.field);added.push(clone(change));}
    if(batch.plan.changes.length)applyMatrixChanges(temp,batch.plan.changes,{mode:'revise'});
    for(const change of batch.plan.changes)dependencies.set(change.tableId+'#'+change.recordId,batch.source_key);
    schema.push(...added);
   }catch(error){warnings.push({code:'ARCHIVE_TEMPORARY_VIEW',source_key:batch.source_key,error:asError(error),message:'临时层关联读取失败，未授予该批关联；原文保留'});skipped.add(batch.source_key);failed=true;break;}
  }
  if(!failed)break;
 }
 return {temp,dependencies,schema,warnings};
}
// A fully qualified participant group may continue a visible sequence. Only
// the engine can assign its number. Verify the dry-run result before staging.
const participantTable='T_DYN_EVENT_PARTICIPANTS';
function participantSequence(context,state,sections){
 const group=formNumberIndex(state)['$'+participantTable],aliases=new Map();
 if(!group?.last)return aliases;
 const code=n=>group.prefix+String(n).padStart(2,'0'),label=context.schemas[participantTable]?.label;
 if(!label||!context.references.some(r=>r.tableId===participantTable&&r.formCode===code(group.last)))return aliases;
 for(const {heading}of sections){
  const number=String(group.last+aliases.size+1),next=code(number);
  if(heading===label+'／'+next||heading===label+'/'+next)aliases.set(heading,{label,number,code:next});
 }
 return aliases;
}
function verifyParticipantSequence(aliases,bindings,state){
 for(const [heading,{code}]of aliases){
  const id=bindings.find(b=>b.heading===heading&&b.tableId===participantTable)?.recordId;
  const rows=Object.values(state.tables[participantTable]??{}),v=state.tables[participantTable]?.[id]?.values;
  check(id&&v?.entity_ref&&v.event_ref&&recordFormCode(formNumberIndex(state),participantTable,id)===code&&
   rows.filter(r=>r.values.event_ref===v.event_ref&&r.values.entity_ref===v.entity_ref).length===1,
   'ARCHIVE_PARTICIPANT','参与记录需有唯一的事件与人物，新增请按表从 1 编号。');
 }
}
function preparePlan(runtime,source,sourceKey,cellBindings){
 check(source.archive_present===true,'ARCHIVE_MISSING','回复缺少 archive 区块；原文已保存，语义记忆待补');
 const raw=source.archive_raw??'',format=source.archive_format??'',ownershipVersion=assertReplyFormVersion(source.reply_form_ownership_version);
 check(format==='form','ARCHIVE_FORMAT','非空归档仅接受当前极简表单；旧格式保留原文待处理',{format});
 if(!raw.trim())return {ownership_version:ownershipVersion,changes:[],guards:[],schema:[],references:[],pending:[],paragraphs:[]};
 const {temp,dependencies,schema,warnings}=stagingView(runtime,sourceKey);
 const snapshot={state:temp.data},context=prepareMatrixSheets(snapshot,{kind:'rows',mode:'revise',task:'main',operationId:'archive:'+sourceKey}),evidenceByHeading={};
 // Only this reply's committed cell groups can supply temporary coordinates.
 // Reuse the visible reference, never expand the archive reader's scope.
 for(const {tableId,recordId,heading} of cellBindings){
  const group=matrixNewHeading(heading);
  if(!group||group.label!==context.schemas[tableId]?.label)continue;
  const ref=context.references.find(r=>r.tableId===tableId&&r.recordId===recordId);
  if(ref)ref.cellGroup=group;
 }
 const sections=sheetSections(raw,{context});
 context.archiveParticipantGroups=participantSequence(context,snapshot.state,sections);
 // A group may come entirely from an established background. A literal
 // product name like P90 is not a paragraph or a grant to read the body.
 for(const section of sections){
  const reference=existingRecordCandidates(context,section.heading)[0],label=matrixNewHeading(section.heading)?.label;
  const t=context.catalog.templates.find(t=>reference?t.id===reference.tableId:t.label===label);
  const citations=[section.ordinalEvidence];
  for(const line of section.lines){
   citations.push(paragraphEvidence(line)?.[1]);
   if(!t||!/[PpＰｐ][0-9０-９]/u.test(line))continue;
   let parsed;
   try{parsed=matrixInputLine(t,line);}catch{continue;} // workbook reports invalid fields
   if(parsed.field.key===quoteField(t.id)||context.schemas[t.id].fields.find(f=>f.key===parsed.field.key)?.ref==='M_CONDITIONS')citations.push(parsed.raw);
  }
  evidenceByHeading[section.heading]=evidence(citations.join('\n'),source,section.heading);
 }
 const input={form:raw,evidenceByHeading,pending:[]};
 const accepted=input.form.trim()?acceptMatrixSheets(context,snapshot,{blocks:{cells:input.form,body:source.body_raw,title:source.title},parsed:source,collectErrors:true}):{proposal:{matrix:{changes:[]}}};
 const changes=accepted.proposal.matrix.changes;
 checkClueClosures(changes);
 assertReplyFormOwnership(temp.data,changes,'archive',{version:ownershipVersion,generatedIdentities:accepted.generatedIdentities});
 for(const change of changes){
  for(const [field,state]of Object.entries(change.states??{}))if(['unknown','unset'].includes(state))input.pending.push({target:context.schemas[change.tableId].label+'／'+(change.values.name??change.values.title??change.recordId)+'／'+(context.schemas[change.tableId].fields.find(f=>f.key===field)?.label??field),missing:'本轮表单明确标为未知，尚无可采用值',condition:'提供该字段的明确依据',tableId:change.tableId,recordId:change.recordId,field});
 }
 // Resolve only declared cells links to the exact event accepted above.
 // Include the linked field in the same guard/rollback set as the event.
 const links=[],linkedParagraphs=new Map();
 for(const cell of cellBindings){
  if(!cell.eventLinks?.length)continue;
  const values={},paragraphs=new Set();
  for(const {field,heading} of cell.eventLinks){
   const spec=temp.data.schema[cell.tableId]?.fields.find(f=>f.key===field);
   const target=accepted.bindings.find(b=>b.tableId==='T_DYN_EVENTS'&&b.heading===heading);
   check(target&&temp.rows(cell.tableId)[cell.recordId]&&spec?.type==='REF'&&!spec.required&&spec.ref==='T_DYN_EVENTS',
    'ARCHIVE_EVENT_LINK','同轮来源事件未通过校验');
   values[field]=target.recordId;
   for(const p of evidenceByHeading[heading]??[])paragraphs.add(p);
  }
  links.push({tableId:cell.tableId,recordId:cell.recordId,values,states:{}});
  linkedParagraphs.set(cell.tableId+'#'+cell.recordId,[...paragraphs]);
 }
 if(links.length){
  assertReplyFormOwnership(temp.data,links,'cells',{version:ownershipVersion});
  changes.push(...links);
 }
 const guards=changes.map(c=>({tableId:c.tableId,recordId:c.recordId,exists:!!temp.rows(c.tableId)[c.recordId],fields:Object.fromEntries(Object.keys(c.values).map(k=>[k,fieldState(temp.rows(c.tableId)[c.recordId],k)]))}));
 const dependencyKeys=new Set();for(const change of changes){const direct=dependencies.get(change.tableId+'#'+change.recordId);if(direct)dependencyKeys.add(direct);for(const value of Object.values(change.values).flat())if(typeof value==='string')for(const [target,key]of dependencies)if(target.endsWith('#'+value))dependencyKeys.add(key);}
 if(changes.length)applyMatrixChanges(temp,changes,{mode:'revise'});
 verifyParticipantSequence(context.archiveParticipantGroups,accepted.bindings??[],temp.data);
 const recordParagraphs=Object.fromEntries([...(accepted.bindings??[]).map(b=>[b.tableId+'#'+b.recordId,clone(input.evidenceByHeading[b.heading]??[])]),...linkedParagraphs]);
 for(const origin of accepted.identityOrigins??[])recordParagraphs[origin.tableId+'#'+origin.recordId]=clone(recordParagraphs[origin.parentTable+'#'+origin.parentRecord]??[]);
 for(let pass=0;pass<3;pass++)for(const change of changes){const key=change.tableId+'#'+change.recordId;if(recordParagraphs[key]?.length)continue;const v=change.values,origin=changes.find(c=>c.tableId==='M_FIELD_REFERENCES'&&c.recordId===v.origin_record_ref)?.values,owner=v.owner_table&&v.owner_row_uuid?v.owner_table+'#'+v.owner_row_uuid:origin?.target_table&&origin.target_row_uuid?origin.target_table+'#'+origin.target_row_uuid:null;if(owner&&recordParagraphs[owner]?.length)recordParagraphs[key]=clone(recordParagraphs[owner]);}
 const references=[];for(const change of changes)for(const spec of temp.data.schema[change.tableId].fields){if(!['REF','ROW_REF','CHILD_REF','REF_LIST'].includes(spec.type))continue;const target=spec.ref?.startsWith('@')?change.values[spec.ref.slice(1)]:spec.ref;if(!target)continue;for(const value of [change.values[spec.key]].flat())if(typeof value==='string'&&temp.rows(target)[value])references.push({tableId:target,recordId:value,field:spec.key});}

 for(const ref of references){const dep=dependencies.get(ref.tableId+'#'+ref.recordId);if(dep)dependencyKeys.add(dep);}
 return {ownership_version:ownershipVersion,changes:clone(changes),guards,schema,dependencies:[...dependencyKeys],references,pending:input.pending,warnings,recordParagraphs,paragraphs:[...new Set(Object.values(evidenceByHeading).flat())]};
}
function batchRow(runtime,batch,source,status,error=null){
 const tid='T_SYS_ARCHIVE_BATCHES';if(!runtime.data.schema[tid])return;
 const id=stableId('tisya-archive-batch:'+batch.source_key);if(!runtime.rows(tid)[id])runtime.newRecord(tid,{},id);
 const values={source_sequence:batch.sequence,chat_ref:runtime.data.runtime.scope.session_ref??'',message_ref:source.entry_id,candidate_ref:batch.source_key,revision_ref:String(source.revision),source_hash:source.body_sha256,formal_boundary:batch.confirmed_by_user?'用户确认本轮后正式入档':'已接纳回复序号 <= 当前序号 - 2',temporary_boundary:batch.confirmed_by_user?'未确认候选不入档':'最近两条已接纳回复',review_mode:batch.confirmed_by_user?'手动复核定轨':'自动隔层接纳',commit_status:status,blocked_dependencies:error?error.message:(batch.plan?.pending??[]).map(p=>p.target+'：'+p.missing+'；'+p.condition).join('\n')};
 for(const [key,value]of Object.entries(values))if(runtime.data.schema[tid].fields.some(f=>f.key===key))runtime.set([tid,id,key,[]],value);
}
export function stageArchive(runtime,sourceKey,cellBindings=[]){
 const source=runtime.data.runtime.sources[sourceKey],batch=runtime.data.runtime.archive_queue.find(b=>b.source_key===sourceKey);
 batch.format=VERSION;batch.rows=clone(source.archive_rows??[]);batch.raw=source.archive_raw??'';batch.mapped=true;
 try{batch.plan=preparePlan(runtime,source,sourceKey,cellBindings);batch.status='staged';batchRow(runtime,batch,source,'未写入');return [...(batch.plan.warnings??[]),...(batch.plan.pending.length?[{code:'ARCHIVE_DECLARED_PENDING',message:'归档包含明确待补项；不会把缺失条件当作已成立事实',source_key:sourceKey,pending:clone(batch.plan.pending)}]:[])];}
 catch(error){batch.status='blocked';batch.error=asError(error);batchRow(runtime,batch,source,'未写入',batch.error);return [{code:error.code?.startsWith('ARCHIVE_')?error.code:'ARCHIVE_VALIDATION',message:'语义记忆未入表；原文已保存，需修正归档后重试',source_key:sourceKey,error:asError(error),raw:batch.raw}];}
}
export function formalizeArchives(runtime,{confirmedSource=null}={}){
 const sequence=runtime.data.runtime.turn_order.length,formal=[],warnings=[];
 for(const key of runtime.data.runtime.archive_queue.filter(b=>(b.sequence<=sequence-2||b.source_key===confirmedSource)&&b.status==='staged').map(b=>b.source_key)){
  let batch=runtime.data.runtime.archive_queue.find(b=>b.source_key===key),source=runtime.data.runtime.sources[key];
  if(batch.format!==VERSION||batch.plan?.ownership_version!==REPLY_FORM_OWNERSHIP_VERSION){batch.status='blocked';batch.error={code:'ARCHIVE_VERSION',message:'旧归档批次不自动执行，原文保留待核对'};warnings.push({code:'ARCHIVE_VERSION',source_key:key,message:batch.error.message});continue;}
  const plan=batch.plan,request={source_key:key,source_sha256:source.reply_sha256,plan_digest:digest(plan)},result=runtime.transaction('archive:'+key,request,()=>{
   for(const dependency of plan.dependencies??[])check(runtime.data.runtime.archive_queue.some(b=>b.source_key===dependency&&b.status==='formal')&&runtime.data.runtime.receipts['archive:'+dependency],'ARCHIVE_DEPENDENCY','临时层引用的来源尚未完成正式归档',{source_key:dependency});
   for(const change of plan.schema??[]){const fields=runtime.data.schema[change.tableId].fields,old=fields.find(f=>f.key===change.field.key);if(!old)runtime.declareField(change.tableId,change.field);else check(old.type===change.field.type,'ARCHIVE_SCHEMA_CONFLICT','归档字段类型已变化');}
   for(const guard of plan.guards){const row=runtime.rows(guard.tableId)[guard.recordId];check(!!row===guard.exists,'ARCHIVE_CONFLICT','归档目标记录在临时层之后已变化',{table:guard.tableId,record:guard.recordId});for(const [key,before]of Object.entries(guard.fields))check(digest(fieldState(row,key))===digest(before),'ARCHIVE_CONFLICT','归档字段已有较新修改，保留当前值并等待复核',{table:guard.tableId,record:guard.recordId,field:key});}
   if(plan.changes.length)applyMatrixChanges(runtime,plan.changes,{mode:'revise'});
   for(const change of plan.changes){const row=runtime.record(change.tableId,change.recordId),paragraphs=plan.recordParagraphs?.[change.tableId+'#'+change.recordId]??[];row.metadata.archive_source={source_key:key,entry_id:source.entry_id,revision:source.revision,body_sha256:source.body_sha256,paragraphs:clone(paragraphs),fragment_ids:paragraphs.map(p=>stableId(key+'#'+p))};for(const field of Object.keys(change.values))row.metadata[field]={...(row.metadata[field]??{}),source_pointer:{...clone(row.metadata.archive_source),...quotePointer(change.tableId,field,change.values[field])}};
    // Source projections are filled by the host from the retained fragments,
    // never accepted as a second model-authored source of identity or hashes.
    if(change.tableId==='T_DYN_EVENTS')for(const [field,value]of Object.entries({source_entry_id:source.entry_id,source_revision:source.revision,source_hash:source.body_sha256,source_paragraphs:paragraphs.join('、')}))if(runtime.data.schema[change.tableId].fields.some(f=>f.key===field))runtime.set([change.tableId,change.recordId,field,[]],value,'derived');
   }
   for(const [i,p]of plan.pending.entries()){const tid='T_SYS_CELL_REQUESTS';if(!runtime.data.schema[tid])continue;const id=stableId('tisya-archive-pending:'+key+':'+i);runtime.newRecord(tid,{instruction:p.target,action:'未知',source_entry_ref:source.entry_id,source_revision:String(source.revision),result_status:'待填写',task_purpose:'归档',missing_reason:p.missing+'；解除条件：'+p.condition,commit_status:'未提交'},id);}
   batch=runtime.data.runtime.archive_queue.find(b=>b.source_key===key);batch.status='formal';batch.confirmed_by_user=key===confirmedSource;batchRow(runtime,batch,source,'完成');runtime.data.runtime.archive.push(clone(batch));source.archive_references=clone(plan.references);return {source_key:key,changes:plan.changes.length,pending:clone(plan.pending),references:clone(plan.references)};
  });
  if(result.status==='FAILED'){batch=runtime.data.runtime.archive_queue.find(b=>b.source_key===key);batch.status='blocked';batch.error=result.error;batchRow(runtime,batch,source,'冲突',result.error);warnings.push({code:result.error.code?.startsWith('ARCHIVE_')?result.error.code:'ARCHIVE_COMMIT',message:'本批语义归档未写入，较新数据与原文保留',source_key:key,error:result.error,raw:batch.raw});}
  else formal.push(key);
 }
 return {formalized_sources:formal,warnings};
}
export function stagedArchiveReferences(runtime){
 const {temp,warnings}=stagingView(runtime,null);if(warnings.length)fail('ARCHIVE_TEMPORARY_VIEW','临时层关联读取失败；原文与正式状态保留',{warnings});const current=new Set(Object.entries(runtime.data.tables).flatMap(([tid,rows])=>Object.keys(rows).map(id=>tid+'#'+id)));
 return Object.entries(temp.data.tables).filter(([tid])=>!tid.startsWith('M_')&&!['T_CHAR_SECRETS','T_SYS_ARCHIVE_BATCHES','T_SYS_CELL_REQUESTS'].includes(tid)).flatMap(([tid,rows])=>Object.entries(rows).filter(([id])=>!current.has(tid+'#'+id)).map(([,row])=>({table:temp.data.schema[tid].label,name:row.values.short_code??row.values.name??row.values.title??row.values.instance_name})).filter(r=>r.name));
}

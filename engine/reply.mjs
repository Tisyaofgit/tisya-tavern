import {paragraphEvidence} from './paragraph-evidence.mjs';
import {clone,fail,sha256,digest,stableId,asError} from './common.mjs';
import {normalizeEnvelope,envelopeTags} from './tags.mjs';
import {xmlTokens} from '../reader-core.js';
import {groupedExtraSlots,collapseEmptyReplySlots} from '../native-mvu-wire.js';
import {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges,matrixInputLine,parseConditionObservation,sheetHeading,sheetSections} from '../tables/foundation/engine.js';
import {stageArchive,formalizeArchives} from './archive.mjs';
import {stageMainProposals} from './main-proposals.mjs';
import {assertReplyFormOwnership,replyFormDecoding,assertReplyFormVersion,REPLY_FORM_OWNERSHIP_VERSION,LEGACY_REPLY_FORM_OWNERSHIP_VERSION} from './reply-form-ownership.mjs';
import {programOwnedTable,creationFieldAllowed} from './prompt-boundary.mjs';
import {isFieldHistoryRecord} from './field-history.mjs';
import {hasStoryBlockHeaders} from './story-blocks.mjs';
import {parseNumberedBody} from '../six/paragraphs.mjs';
const mark=/^[ \t\u3000]*(?:\[(?:P)?(\d+)\]|【(?:P)?(\d+)】|\((\d+)\)|P(\d+)[.、:：]?|(\d+)[.、．:：)]|(\d+)(?=【|\r?\n)|(\d+)(?=[ \t\u3000]))[ \t\u3000]*(?:\r?\n)?/i;
export function paragraphs(body){
 const cuts=new Set([0,body.length]);let valid=false;
 if(hasStoryBlockHeaders(body)){
  try{
   for(const row of parseNumberedBody(body).slice(1))cuts.add(row.blockStart);
   valid=true;
  }catch(error){if(!error.code?.startsWith('TISYA_V3_REPLY_'))throw error;}
 }
 if(!valid){
  const numbered=[...body.matchAll(/^[ \t]*(\d+)(?=[ \t\u3000]|【|\r?\n)/gm)],natural=[...body.matchAll(/\r?\n[ \t\u3000]*\r?\n+/g)];
  valid=numbered.length>0&&!body.slice(0,numbered[0].index).trim()&&numbered.every((m,i)=>Number(m[1])===i+1);
  if(valid)for(const m of natural){const rest=body.slice(m.index+m[0].length);if(rest.trim()&&!mark.test(rest.replace(/^[\r\n]+/,'')))valid=false;}
  if(valid)numbered.slice(1).forEach(m=>cuts.add(m.index));else{for(const m of natural)if(body.slice(m.index+m[0].length).trim())cuts.add(m.index+m[0].length);for(const m of body.matchAll(/^[^\S\r\n]*(?:\[P?\d+\]|【P?\d+】|P\d+[.、:：]?|\d+[.、．:：)]|\d+(?=【|\r?\n)|\d+[ \t\u3000])/gmi))if(body.slice(0,m.index).trim())cuts.add(m.index);}
 }
 const bounds=[...cuts].sort((a,b)=>a-b),fragments=[],mapping=[];let pending='';for(let i=0;i<bounds.length-1;i++){let a=bounds[i],b=bounds[i+1],raw=body.slice(a,b);if(!raw.trim()){if(fragments.length){fragments.at(-1).raw_block+=raw;fragments.at(-1).source_end=b;}else pending+=raw;continue;}if(pending){raw=pending+raw;a-=pending.length;pending='';}const clean=raw.trim(),m=mark.exec(clean),label=m?.slice(1).find(v=>v!==undefined)??null,n=fragments.length+1;fragments.push({paragraph_id:'P'+n,chunk_index:n,raw_block:raw,chunk_text:m?clean.slice(m[0].length):clean,source_start:a,source_end:b,original_label:label});mapping.push({normalized:'P'+n,original_label:label,source_start:a,source_end:b});}
 fragments.forEach(f=>f.sha256=sha256(f.raw_block));return {fragments,normalized:fragments.map((f,i)=>(i+1)+' '+f.chunk_text).join('\n\n'),mapping,warnings:valid?[]:[{code:'PARAGRAPH_NORMALIZED',message:'连续段号已在读取投影中归一，原文及映射保留',mapping}]};
}
function withoutAuxiliary(text){
 let prose=String(text??'').replace(/<(?:task|next|status|memory|vars|extra|actions|archive|cells|anchor|title|think|thinking|analysis|UpdateVariable|JSONPatch)\b[^>]*\/\s*>/gi,'');
 const auxiliary=/<(task|next|status|memory|vars|extra|actions|archive|cells|anchor|title|think|thinking|analysis|UpdateVariable|JSONPatch)(?:\s[^>]*)?>[\s\S]*?<\/\1\s*>/gi;
 let prior;do{prior=prose;prose=prose.replace(auxiliary,'');}while(prior!==prose);
 return prose;
}
export function archivalText(text){
 text=String(text??'');const body=text.match(/<body(?:\s[^>]*)?>([\s\S]*?)<\/body>/i);
 return withoutAuxiliary(body?body[1]:text).replace(/<\/?reply(?:\s[^>]*)?>/gi,'').trim();
}
export function historyEvidence(text){return withoutAuxiliary(text).replace(/<\/?(?:reply|body)(?:\s[^>]*)?>/gi,'').trim();}
export function envelope(raw){
 const normalized=collapseEmptyReplySlots(normalizeEnvelope(raw),xmlTokens),text=groupedExtraSlots(normalized.source,xmlTokens,envelopeTags(raw)??undefined),blocks={},attrs={},stack=[],taskLiterals=[];let slot=null,end=null;
 for(const t of xmlTokens(text,{literalAmpersands:true,rawVarsJSON:true})){
  // Only direct reply children are protocol. Task prose keeps every nested tag
  // literally, including unclosed cells and closing-only pseudo tags.
  if(slot?.key==='task'){
   if(t.kind==='open'){if(!t.selfClose)taskLiterals.push(t.name);continue;}
   if(t.kind==='close'&&taskLiterals.at(-1)===t.name){taskLiterals.pop();continue;}
   if(t.kind==='close'&&t.name!=='task')continue;
  }
  if(t.kind==='open'){
   if(!stack.length){if(t.name!=='reply'||t.selfClose||end!==null)fail('REPLY_ROOT','需要完整回复外壳');}
   else if(stack.length===1&&!slot){const tag=t.name.toLowerCase(),key=tag==='anchor'?t.attrs.phase:tag;if(!['task','before','after','title','body','extra','cells','vars','archive','proposals','actions'].includes(key))fail('REPLY_BLOCK','未知回复区块',{tag});if(Object.hasOwn(blocks,key))fail('REPLY_DUPLICATE_BLOCK','回复区块重复',{block:key});blocks[key]='';attrs[key]=t.attrs;slot=t.selfClose?null:{key,tag:t.name,start:t.end};}
   if(!t.selfClose)stack.push(t.name);
  }else if(t.kind==='close'){
   if(stack.at(-1)!==t.name)fail('REPLY_BLOCK','回复区块未正确闭合',{tag:t.name});if(stack.length===2&&slot&&slot.tag===t.name){blocks[slot.key]=text.slice(slot.start,t.start);slot=null;if(t.name==='task')taskLiterals.length=0;}stack.pop();if(!stack.length){end=t.end;break;}
  }else if(stack.length<2&&t.kind!=='comment'&&t.value.trim())fail('REPLY_BLOCK','区块之间有未识别内容',{offset:t.start});
 }
 if(end===null||stack.length||!/^\s*(?:<StatusPlaceHolderImpl\s*\/>\s*)?$/.test(text.slice(end)))fail('REPLY_ROOT','需要完整回复外壳');
 if(!blocks.body?.trim())fail('BODY_EMPTY','正文为空');return {blocks,attrs,raw,canonical:text,emptyWrappers:normalized.count};
}
export function parseReply(raw,entryId,revision=1,{multipleEvidence=true,legacyDelta=false}={}){
 const e=envelope(raw),p=paragraphs(e.blocks.body),original=(e.blocks.cells??'').split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!/^(#|\/\/)/.test(s)),ops=[],warnings=[...p.warnings];if(e.emptyWrappers)warnings.push({code:'REPLY_EMPTY_WRAPPER_NORMALIZED',count:e.emptyWrappers,message:'仅归一严格为空的同名机器区块包装，原始回复保留'});original.forEach((line,i)=>{const m=paragraphEvidence(line,multipleEvidence);if(m){const ns=[...m[1].matchAll(/P?(\d+)/g)].map(x=>Number(x[1])),clamped=ns.map(n=>Math.min(Math.max(1,n),p.fragments.length));if(ns.some((n,j)=>n!==clamped[j])){const fixed=multipleEvidence?m[1].replace(/(P?)(\d+)/g,(_,prefix,n)=>prefix+Math.min(Math.max(1,Number(n)),p.fragments.length)):clamped.map(n=>'P'+n).join('..');warnings.push({code:'PARAGRAPH_CLAMPED',line_number:i+1,original_reference:m[1],effective_reference:fixed,message:'仅修正引用段号，未增加事实证据'});line=line.slice(0,m.index)+m[0].replace(m[1],fixed);}}ops.push(line);});
 return {entry_id:entryId,revision,reply_raw:raw,reply_sha256:sha256(raw),body_raw:e.blocks.body,body_sha256:sha256(e.blocks.body),body_normalized:p.normalized,normalized_sha256:sha256(p.normalized),paragraph_mapping:p.mapping,fragments:p.fragments,delta_ops:ops,original_delta_ops:original,cells_raw:e.blocks.cells??'',cells_format:e.attrs.cells?.format??(!original.length||original.some(line=>sheetHeading(line))?'form':'delta'),warnings,archive_present:Object.hasOwn(e.blocks,'archive'),archive_raw:e.blocks.archive??'',archive_format:e.attrs.archive?.format??(legacyDelta?'':'form'),archive_rows:(e.blocks.archive??'').split(/\r?\n/).filter(s=>s.trim()).map(raw=>({raw})),proposals_present:Object.hasOwn(e.blocks,'proposals'),proposals_raw:e.blocks.proposals??'',proposals_format:e.attrs.proposals?.format??(legacyDelta?'':'form'),proposal_rows:(e.blocks.proposals??'').split(/\r?\n/).filter(s=>s.trim()).map(raw=>({raw})),title:e.blocks.title??'',actions:e.blocks.actions??'',anchors:{before:e.blocks.before??'',after:e.blocks.after??''},native_vars:e.blocks.vars??''};
}
function changedBusinessRecords(beforeTables,state){
 const changes=[];
 for(const [tableId,rows]of Object.entries(state.tables)){
  const schema=state.schema[tableId];if(!schema||programOwnedTable(tableId,schema))continue;
  const fields=schema.fields.filter(creationFieldAllowed);
  for(const [recordId,row]of Object.entries(rows)){
   if(isFieldHistoryRecord(tableId,row))continue;
   const before=beforeTables[tableId]?.[recordId],values={},states={};
   for(const field of fields){const key=field.key;if(!Object.hasOwn(row.values,key)||row.states?.[key]==='derived'||Object.hasOwn(row.formulas??{},key))continue;
    const current={present:true,value:row.values[key],state:row.states?.[key]??'unset'},previous={present:Object.hasOwn(before?.values??{},key),value:before?.values?.[key]??null,state:before?.states?.[key]??'unset'};
    if(digest(current)!==digest(previous)){values[key]=clone(row.values[key]);states[key]=row.states?.[key]??'unset';}
   }
   if(Object.keys(values).length)changes.push({tableId,recordId,values,states});
  }
 }
 return changes;
}
export function acceptReply(e,raw,entryId,revision=1,branch='main',{formOwnershipVersion=REPLY_FORM_OWNERSHIP_VERSION,manualConfirmed=false}={}){
 assertReplyFormVersion(formOwnershipVersion);
 const parsed=parseReply(raw,entryId,revision,{...replyFormDecoding(formOwnershipVersion),legacyDelta:formOwnershipVersion===LEGACY_REPLY_FORM_OWNERSHIP_VERSION}),sourceKey=`${branch}/${entryId}@${revision}`,operation='reply:'+sourceKey,request={reply_sha256:parsed.reply_sha256,entry_id:entryId,revision,branch},prior=e.data.runtime.receipts[operation];if(prior){if(prior.request_sha256!==digest(request))fail('OPERATION_CONFLICT','同一回复版本内容不同');return {status:'REPLAY',receipt:clone(prior)};}
 parsed.reply_form_ownership_version=formOwnershipVersion;
 if(Object.entries(e.data.runtime.sources).some(([k,v])=>k!==sourceKey&&v.branch===branch&&v.entry_id===entryId))fail('REVISION_REBASE_REQUIRED','请先恢复此轮之前的状态再接纳新候选');
 const registered=e.transaction(operation+':source',request,()=>{const r=e.data.runtime;parsed.branch=branch;r.sources[sourceKey]=clone(parsed);r.turn_order.push(sourceKey);const sequence=r.turn_order.length;r.archive_queue.push({sequence,source_key:sourceKey,rows:parsed.archive_rows,status:'staged'});if(e.data.schema.T_SYS_SOURCE_FRAGMENTS)for(const f of parsed.fragments)e.newRecord('T_SYS_SOURCE_FRAGMENTS',{entry_id:entryId,revision,entry_hash:parsed.body_sha256,paragraph_id:f.paragraph_id,chunk_index:f.chunk_index,chunk_text:f.raw_block,chunk_hash:f.sha256,source_locator:sourceKey+'#'+f.paragraph_id,total_chunks:parsed.fragments.length},stableId(sourceKey+'#'+f.paragraph_id));return {source_key:sourceKey};});if(registered.status==='FAILED')return registered;
 const warnings=clone(parsed.warnings),operations=[];
 const formMode=parsed.cells_format==='form'||parsed.delta_ops.some(line=>sheetHeading(line));
 if(formMode&&parsed.delta_ops.length){let result;try{result=e.transaction(operation+':sheets',{cells:parsed.delta_ops,reply_sha256:parsed.reply_sha256},()=>{
  const snapshot={state:e.data},context=prepareMatrixSheets(snapshot,{...replyFormDecoding(formOwnershipVersion),operationId:operation+':sheets',kind:'rows',mode:'revise',task:'main'}),blocks={...envelope(raw).blocks,cells:parsed.delta_ops.join('\n')};
  const accepted=acceptMatrixSheets(context,snapshot,{blocks,parsed,collectErrors:true}),changes=accepted.proposal.matrix.changes;assertReplyFormOwnership(e.data,changes,'cells',{version:formOwnershipVersion,generatedIdentities:accepted.generatedIdentities});applyMatrixChanges(e,changes,{mode:'revise'});
  const evidence=new Map();
  for(const {heading,lines} of sheetSections(parsed.delta_ops.join('\n'))){
   const binding=accepted.bindings.find(row=>row.heading===heading),template=context.catalog.templates.find(row=>row.id===binding?.tableId);
   if(!template)continue;
   for(const line of lines){
    const input=matrixInputLine(template,line,{multipleEvidence:context.multipleEvidence!==false}),spec=context.schemas[binding.tableId]?.fields.find(row=>row.key===input.field.key);
    const reference=spec?.ref==='M_CONDITIONS'&&context.conditionParagraphs?parseConditionObservation(input.raw).evidence:paragraphEvidence(line,context.multipleEvidence!==false)?.[1];
    if(reference)evidence.set(heading+'|'+input.field.key,reference);
   }
  }
  const sourcePointer={source_key:sourceKey,entry_id:entryId,revision,body_sha256:parsed.body_sha256,operation_id:operation+':sheets'};
  for(const change of changes)for(const field of Object.keys(change.values)){const record=e.record(change.tableId,change.recordId);record.metadata[field]={...(record.metadata[field]??{}),source_pointer:{...sourcePointer,paragraph_reference:null}};}
  for(const binding of accepted.bindings){const row=accepted.workbook.records.find(r=>r.id===binding.workbookId),template=context.catalog.templates.find(t=>t.id===binding.tableId),target=e.record(binding.tableId,binding.recordId);
   for(const field of template.fields){if(!Object.hasOwn(row.values,field.key))continue;target.metadata[field.key].source_pointer.paragraph_reference=evidence.get(binding.heading+'|'+field.key)??null;}
  }
  for(const origin of accepted.identityOrigins??[]){
   const pointer=e.rows(origin.parentTable)[origin.parentRecord]?.metadata?.[origin.field]?.source_pointer;
   if(pointer){const row=e.record(origin.tableId,origin.recordId);for(const field of Object.keys(row.metadata))if(row.metadata[field]?.source_pointer)row.metadata[field].source_pointer=clone(pointer);}
  }
  for(const change of changes){const values=change.values,parent=e.rows(values.owner_table??values.owner_form??'')[values.owner_row_uuid],pointer=parent?.metadata?.[values.owner_field]?.source_pointer;if(pointer)for(const field of Object.keys(values))e.record(change.tableId,change.recordId).metadata[field].source_pointer=clone(pointer);}
  return {format:'tisya.matrix-sheets/1',ownership_version:formOwnershipVersion,changes:clone(changes)};
 });}catch(x){result={status:'FAILED',error:asError(x)};}operations.push({format:'form',original:parsed.cells_raw,effective:parsed.delta_ops.join('\n'),...result});if(result.status==='FAILED')warnings.push({code:'CELL_FORM_FAILED',original:parsed.cells_raw,error:result.error,message:'本次分组简表已整体回滚，正文与原始回复保留'});
 }else parsed.delta_ops.forEach((line,i)=>{let result;try{result=e.transaction(operation+':line:'+(i+1),{line},()=>{
  const beforeTables=formOwnershipVersion===LEGACY_REPLY_FORM_OWNERSHIP_VERSION?null:clone(e.data.tables),value=e.micro(line,{source_key:sourceKey,entry_id:entryId,revision,body_sha256:parsed.body_sha256});
  // A new reply cannot bypass its write set by selecting the old delta syntax.
  // Inspect business writes only; program receipts and derived fields retain
  // their executor-owned behavior. A rejection rolls back this whole line.
  if(beforeTables)assertReplyFormOwnership({schema:e.data.schema,tables:beforeTables},changedBusinessRecords(beforeTables,e.data),'cells',{version:formOwnershipVersion});
  return value;
 });}catch(x){result={status:'FAILED',error:asError(x)};}operations.push({line_number:i+1,original:parsed.original_delta_ops[i],effective:line,...result});const data=(result.receipt??result).result;if(data?.warning)warnings.push({...data.warning,line_number:i+1});if(result.status==='FAILED')warnings.push({code:'CELL_FAILED',line_number:i+1,original:parsed.original_delta_ops[i],error:result.error,message:'本行已回滚，正文和其他成功行保留'});});
 const proposals=e.transaction(operation+':proposals',{raw:parsed.proposals_raw,reply_sha256:parsed.reply_sha256},()=>stageMainProposals(e,sourceKey));const proposalResult=proposals.status==='FAILED'?{changes:0,warnings:[{code:'PROPOSAL_COMMIT',message:'提案事务失败，原文保留',error:proposals.error}]}:(proposals.receipt??proposals).result;warnings.push(...(proposalResult?.warnings??[]));
 warnings.push(...stageArchive(e,sourceKey));const archive=formalizeArchives(e,{confirmedSource:manualConfirmed?sourceKey:null});warnings.push(...archive.warnings);
 return e.transaction(operation,request,()=>{e.data.runtime.warnings??=[];e.data.runtime.warnings.push(...warnings.map(x=>({...x,source_key:x.source_key??sourceKey})));e.data.runtime.sources[sourceKey].settlement={operations:clone(operations),proposals:clone(proposalResult),warnings:clone(warnings)};return {source_key:sourceKey,body_sha256:parsed.body_sha256,normalized_sha256:parsed.normalized_sha256,paragraphs:parsed.fragments.length,operations,warnings,formalized_sources:archive.formalized_sources,staged_rows:parsed.archive_rows.length,proposal_rows:proposalResult?.changes??0};});
}
export function recall(e,query,{paragraphs:chosen,branch}={}){const terms=query.split(/[\s/,，；;]+/).filter(Boolean),out=[];for(const [key,s]of Object.entries(e.data.runtime.sources)){if(branch&&s.branch!==branch)continue;if(sha256(s.body_raw)!==s.body_sha256)fail('SOURCE_INTEGRITY','存储的原文发生变化',{source_key:key});const trigger=s.archive_rows.map(r=>r.raw).join(' '),hits=terms.filter(t=>s.body_raw.includes(t)||trigger.includes(t));if(terms.length&&!hits.length)continue;const fragments=s.fragments.filter(f=>!chosen||chosen.includes(f.paragraph_id));for(const f of fragments)if(sha256(f.raw_block)!==f.sha256)fail('SOURCE_INTEGRITY','存储的段落发生变化',{source_key:key,paragraph:f.paragraph_id});out.push({source_key:key,entry_id:s.entry_id,revision:s.revision,body_sha256:s.body_sha256,matched_terms:hits,fragments:clone(fragments)});}return out;}

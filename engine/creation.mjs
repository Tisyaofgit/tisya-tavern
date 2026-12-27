import {ensureFormSchemas} from './form-semantics.mjs';
import {worldTagChanges} from './tag-system.mjs';
import {createCreationTasks} from './creation-task.mjs';
import {clone,digest,fail} from './common.mjs';
import {parseReply,envelope} from './reply.mjs';
import {prepareMatrixSheets as prepareCreationSheets,acceptMatrixSheets,sheetSections,matrixSheetReferenceGraph,validateMatrixProposal as validateCreationProposal} from '../tables/foundation/engine.js';
import {readCreationTemplates,creationTemplateText} from './template-book.mjs';
import {cardAIMaterials,bookAIMaterials} from '../tables/card-source.js';
import {characterWorldbookScope} from '../tables/character-scope.js';
import {personaSnapshot} from '../tables/persona.js';

export const CREATION_SOURCE_POLICY='来源快照、历史和回执由提交服务记录；模板只提供内容要求，本次完整 reply 与简表规则决定输出。旧叙事来源首次结构化时须完整提炼原文；已有同一人物只复用其身份编号，不能把当前聊天运行值当成作者定义或仅存本轮补丁。';
export const CREATION_CONTRACT='tisya.matrix-creation/1';
export const CREATION_REPLY_CONTRACT='tisya.creation-sheets/1';
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
function check(ok,message){if(!ok)fail('MATRIX_CREATION',message);}
export {prepareMatrixSheets as prepareCreationSheets,validateMatrixProposal as validateCreationProposal} from '../tables/foundation/engine.js';
export function acceptCreationSheets(context,snapshot,raw,options={}){
 const parsed=parseReply(raw,context.operationId),blocks=envelope(raw).blocks;
 check(!blocks.vars?.trim()&&!blocks.archive?.trim(),'创作草稿不能提交原生变量或剧情归档');
 const {cells,...codec}=options;
 return {...acceptMatrixSheets(context,snapshot,{blocks:cells===undefined?blocks:{...blocks,cells},parsed,...codec}),parsed};
}

// These are read-only source snapshots, never another editable ledger.
export function createMatrixCreator({database,getContext,request,sourceBooks,readCharacterBindings,getHelper=()=>globalThis.TavernHelper,ensureDatabase=async()=>{},assertIdle=()=>{},taskStorage} ){
 const tasks=createCreationTasks({getContext,storage:taskStorage});
 function scope(signal){
  const c=getContext(),identity=[c.chatId,c.groupId,c.characterId],meta=c.chatMetadata,chat=c.chat;
  return ()=>{const now=getContext();check(!signal?.aborted,'创作已取消');check(identity.every((v,i)=>v===[now.chatId,now.groupId,now.characterId][i])&&(!meta||now.chatMetadata===meta)&&(!chat||now.chat===chat),'当前角色或会话已切换；保留原始草稿，未提交');};
 }
 async function nativeSources(guard){
  guard();const c=getContext(),card=c.characters?.[c.characterId];
  check(c.characterId===undefined||c.characterId===null||!!card,'源角色卡不存在，无法读取创作来源');
  const result={card:card?clone(card):null,bindings:[],books:[],contractor:personaSnapshot(c)};
  if(!card)return result;
  const helper=getHelper(),primary=(card.data??card).extensions?.world??'';
  let refs;
  if(readCharacterBindings){refs=await readCharacterBindings(card.avatar);guard();}
  else if(typeof helper?.getCharWorldbookNames==='function'){
   const scoped=characterWorldbookScope(card.avatar,getContext,guard);refs=await helper.getCharWorldbookNames(scoped.target);scoped.guard();
  }else refs={primary,additional:[]};
  check(plain(refs)&&Array.isArray(refs.additional)&&[refs.primary??'',...refs.additional].every(n=>typeof n==='string'),'角色卡世界书绑定读取格式无效');
  result.bindings=[...new Set([refs.primary,...refs.additional].filter(Boolean))];
  for(const name of result.bindings){
   let entries;
   if(typeof c.loadWorldInfo==='function'){const book=await c.loadWorldInfo(name);guard();check(plain(book?.entries),'关联世界书不存在或损坏：'+name);entries=Object.values(book.entries);}
   else {check(typeof helper?.getWorldbook==='function','宿主缺少关联世界书读取接口：'+name);entries=await helper.getWorldbook(name);guard();check(Array.isArray(entries),'关联世界书不存在或损坏：'+name);}
   const ids=new Set();for(const entry of entries){const id=entry?.uid??entry?.id;check(plain(entry)&&((typeof id==='number'&&Number.isSafeInteger(id)&&id>=0)||(typeof id==='string'&&id))&&!ids.has(String(id))&&typeof entry.content==='string','关联世界书条目标识或正文无效：'+name);ids.add(String(id));}
   result.books.push({name,entries:clone(entries)});
  }
  guard();return result;
 }
 function aiSources(snapshot){
  return {card:snapshot.card?cardAIMaterials(snapshot.card):null,bindings:clone(snapshot.bindings),books:bookAIMaterials(snapshot.books.flatMap(book=>book.entries.filter(e=>(e.name??e.comment)!=='缇斯亚 · 表单数据').map(e=>({book:book.name,uid:e.uid??e.id,name:e.name??e.comment??'',content:e.content,enabled:e.enabled!==false&&e.disable!==true})))),contractor:clone(snapshot.contractor),policy:'原生角色卡是世界来源；原生用户人设是契约者参考，不自动认作新人物或绑定身份。开场白、示例对话和备选开场不是已发生历史；停用条目是停用来源；可执行模板不执行、不猜补。'};
 }
 async function verifySources(draft,guard){
  check(draft.nativeSourceDigest===digest(draft.nativeSources),'草稿原始来源快照已改变，请重新生成');
  const current=await nativeSources(guard),receipt=draft.archiveReceipt;
  if(receipt?.confirmed&&receipt.operationId===draft.operationId&&receipt.bookBefore&&receipt.bookAfter){const old=draft.nativeSources.books.find(b=>b.name===receipt.bookBefore.name),now=current.books.find(b=>b.name===receipt.bookAfter.name);if(old&&now&&digest(old)===digest(receipt.bookBefore)&&digest(now)===digest(receipt.bookAfter))current.books[current.books.indexOf(now)]=clone(old);}
  check(digest(current)===draft.nativeSourceDigest,'原生角色卡、关联世界书或用户人设已经变化；保留原始草稿，请重新核对来源');
  if(draft.creationTemplates){const templates=await readCreationTemplates(getContext,{task:'tableGenesis',kind:draft.kind,goal:draft.goal});guard();check(digest(templates)===digest(draft.creationTemplates),'模板内容已经变化，请重新核对草稿');}
 }
 const intentKey=operationId=>operationId+':creation-intent';
 function frozenContent(draft){const value=clone(draft);for(const key of ['expectedRevision','archiveReceipt','archivePlan','archiveInputDigest','recovery'])delete value[key];return digest(value);}
 function intentDraft(receipt,contextKey){
  const source=receipt?.result?.source;if(source?.kind!=='creation-intent')return null;
  const saved=source.draft;if(saved?.contextKey!==contextKey)return null;check(saved?.format===CREATION_CONTRACT&&saved.contextKey===contextKey&&saved.recovery?.operationId===intentKey(saved.operationId)&&saved.expectedRevision===saved.recovery.intentRevision&&source.draftDigest===digest(saved),'未完成创作记录损坏或属于另一聊天；保留原存档');return clone(saved);
 }
 async function recoverIntent(draft,snapshot){
  const saved=intentDraft(snapshot.state.runtime?.receipts?.[intentKey(draft.operationId)],snapshot.contextKey);
  if(!saved)return false;
  check(frozenContent(saved)===frozenContent(draft),'已开始保存的创作草稿不能更换内容，请继续同一次提交');
  Object.assign(draft,{expectedRevision:saved.expectedRevision,archivePlan:saved.archivePlan,archiveInputDigest:saved.archiveInputDigest,recovery:saved.recovery});
  if(sourceBooks?.inspectDefinitionArchive){try{draft.archiveReceipt=await sourceBooks.inspectDefinitionArchive(draft.archivePlan);}catch(error){draft.archiveReceipt={confirmed:false,status:'unknown',operationId:draft.operationId,error:error.message};error.archiveReceipt=clone(draft.archiveReceipt);error.draft=clone(draft);throw error;}}
  return true;
 }
 async function pending(){
  const guard=scope(),snapshot=await database.read();guard();if(!snapshot)return null;
  const receipts=snapshot.state.runtime?.receipts??{},unfinished=[];
  for(const receipt of Object.values(receipts)){const saved=intentDraft(receipt,snapshot.contextKey);if(saved&&!receipts[saved.operationId])unfinished.push(saved);}
  const completed=Object.values(receipts).filter(r=>r.result?.source?.kind==='creation'&&Object.hasOwn(r.result.source,'repairContext'));
  const continued=new Set(completed.map(r=>r.result.source.repairOf).filter(Boolean)),tails=completed.filter(r=>!continued.has(r.operation_id));
  const unresolved=tails.filter(r=>r.result.source.repairContext?.acceptance?.pending?.length);
  check(unresolved.length<=1,'当前聊天有多条独立的待修创作，请先核对保存回执');
  if(unresolved.length)tasks.rememberRepair({...clone(unresolved[0].result.source.repairContext),revision:unresolved[0].revision});
  else if(completed.some(r=>r.operation_id===tasks.repair()?.operationId)&&continued.has(tasks.repair()?.operationId))tasks.rememberRepair(null);
  check(unfinished.length<=1,'当前聊天有多份未完成创作，请先核对存档');if(!unfinished.length)return null;
  const saved=unfinished[0];try{await recoverIntent(saved,snapshot);}catch(error){if(!saved.archiveReceipt)throw error;}guard();return saved;
 }
 async function persistIntent(draft,snapshot){
  const receipts=snapshot.state.runtime?.receipts??{};if(receipts[intentKey(draft.operationId)])return;
  for(const receipt of Object.values(receipts)){const saved=intentDraft(receipt,snapshot.contextKey);check(!saved||receipts[saved.operationId]||saved.operationId===draft.operationId,'已有未完成创作，请先继续该草稿');}
  const intentRevision=snapshot.revision+1,saved={...clone(draft),expectedRevision:intentRevision,recovery:{kind:'creation-intent',operationId:intentKey(draft.operationId),baseRevision:snapshot.revision,intentRevision}};
  const result=await database.commit({operationId:intentKey(draft.operationId),expectedRevision:snapshot.revision,contextKey:draft.contextKey,changes:[],source:{kind:'creation-intent',draft:saved,draftDigest:digest(saved)}});
  const confirmed=intentDraft(result?.state?.runtime?.receipts?.[intentKey(draft.operationId)],draft.contextKey);check(result?.contextKey===draft.contextKey&&confirmed,'创作保存意图尚未获回读确认；未开始写入世界书');
  Object.assign(draft,{expectedRevision:confirmed.expectedRevision,recovery:confirmed.recovery});
 }
 async function generateDraft(goal,{kind='world',mode='extend',source=null,destination,signal,messages=[],onProgress=()=>{},repairContext=null}={}){
  assertIdle();check(typeof goal==='string'&&goal.trim(),'请填写创作要求');check(['world','character'].includes(kind)&&['extend','revise'].includes(mode),'创作类型无效');
  const guard=scope(signal),explicitSource=clone(source);
  if(sourceBooks)check(!await pending(),'当前聊天有未完成创作，请先继续保存原草稿');guard();
  if(!repairContext)check(!tasks.repair()?.acceptance?.pending?.length,'当前创作仍有待修条目，请先继续修复；原文已保留');
  await ensureDatabase();guard();await ensureFormSchemas(database,{phone:/手机|全初始化|完整初始化/.test(goal)});guard();const snapshot=await database.read();guard();check(snapshot,'请先打开聊天并建立表单');
  const sources=await nativeSources(guard),templates=await readCreationTemplates(getContext,{task:'tableGenesis',kind,goal});guard();
  const operationId='creation:'+crypto.randomUUID(),identitySeed=repairContext?.identitySeed??operationId,sheets=prepareCreationSheets(snapshot,{kind,mode,operationId:identitySeed,tableIds:templates?.tableIds}),acceptedContext=new Map();
  if(repairContext){
   check(repairContext.contextKey===snapshot.contextKey,'待修创作属于另一聊天');
   for(const ref of repairContext.sourceArchives??[]){const fresh=await sourceBooks?.readSource?.(ref);guard();if(fresh){check(fresh.digest===ref.digest,'已接纳世界书条目已改变，请先核对来源后修复');for(const row of fresh.definition?.matrix?.changes??[])acceptedContext.set(row.tableId+'#'+row.recordId,row.values);}}
   for(const group of repairContext.acceptedGroups??[]){const row=snapshot.state.tables[group.tableId]?.[group.recordId];check(row,'已接纳条目在当前表单中不存在，不能重放为新记录');sheets.references.push({tableId:group.tableId,recordId:group.recordId,name:row.values.name??row.values.label??row.values.title??'',display:group.heading});}
   sheets.referenceText=sheets.references.map(row=>row.display).join('\n');
  }
  const input={formContract:'tisya.simple-form/1',databaseContract:CREATION_CONTRACT,replyContract:CREATION_REPLY_CONTRACT,sourcePolicy:CREATION_SOURCE_POLICY,kind,mode,goal,source:explicitSource,nativeSources:aiSources(sources),forms:sheets.form,references:sheets.referenceText,template:templates?creationTemplateText(templates):''};
  input.conversation=messages;input.conversationPolicy='对话中的既有草稿可供修订，不是已保存事实；本轮继续按完整reply及简表输出新的可预览草稿。';
  if(repairContext){input.repair={pending:clone(repairContext.acceptance.pending),warnings:clone(repairContext.acceptance.warnings??[]),accepted:(repairContext.acceptedRecords??[]).map(ref=>({...ref,values:clone(acceptedContext.get(ref.tableId+'#'+ref.recordId)??snapshot.state.tables[ref.tableId]?.[ref.recordId]?.values??{})})),policy:'本轮只修复 pending 中的条目，保留给定分组标题；已接纳记录只供关联和上下文，禁止重写、重复输出或新增无关条目。缺少真实依赖时可补建由待修条目的注册关联字段直接或间接引用的分组；其标题不得复用已接纳分组。可以只返回已修好的分组，未返回的待修原文会继续保留。未知表名只修正为已登记表名。优化建议不影响保存。'};input.conversationPolicy='仅继续待修条目及其必要依赖；此前已接纳内容不是本轮输出目标。';}
  onProgress({stage:'prepared',contextKey:snapshot.contextKey});
  const raw=await request('tableGenesis',JSON.stringify(input),{signal,onProgress});
  onProgress({stage:'validating',text:raw});
  let accepted;try{
   let cells,recordIds={},newGroups=new Set();
   if(repairContext){
    const pendingRows=clone(repairContext.acceptance.pending),returned=sheetSections(envelope(raw).blocks.cells??'',{tolerant:true,context:sheets}),patches=new Map(),unmatched=[],seen=new Set();
    for(const section of returned){
     if(section.sourceHeading){
      const pending=pendingRows.find(row=>row.sourceHeading?.toLowerCase()===section.sourceHeading.toLowerCase()&&!patches.has(row.heading));
      if(pending)section.heading=pending.heading;
      newGroups.add(section.heading);
     }
     check(!seen.has(section.heading),'修复回复重复输出同一分组：'+section.heading);seen.add(section.heading);if(pendingRows.some(row=>row.heading===section.heading))patches.set(section.heading,section);else{const prior=sheets.references.find(row=>row.display===section.heading);check(!prior||!(repairContext.acceptedRecords??[]).some(row=>row.tableId===prior.tableId&&row.recordId===prior.recordId),'修复回复包含已接纳或未授权的既有条目；原待修保留');unmatched.push(section);}}
    const unknown=pendingRows.filter(row=>!row.tableId&&!patches.has(row.heading)),replacements=Math.min(unknown.length,unmatched.length);
    for(let index=0;index<replacements;index++){const section=unmatched[index],row=unknown[index];row.heading=section.heading;patches.set(section.heading,section);}
    const added=unmatched.slice(replacements),written=new Set();
    for(const row of pendingRows)if(row.sourceHeading)newGroups.add(row.heading);
    cells=[...pendingRows.flatMap(row=>{recordIds[row.heading]=row.recordId;const section=patches.get(row.heading);if(section&&written.has(row.heading))return [];written.add(row.heading);return [section?['【'+section.heading+'】',...section.lines].join('\n'):row.raw];}),...added.map(section=>['【'+section.heading+'】',...section.lines].join('\n'))].join('\n');
    const graph=matrixSheetReferenceGraph(sheets,cells),reachable=new Set(pendingRows.map(row=>row.heading)),queue=[...reachable];
    while(queue.length){const heading=queue.shift();for(const dependency of graph.find(row=>row.heading===heading)?.dependencies??[])if(!reachable.has(dependency)){reachable.add(dependency);queue.push(dependency);}}
    check(added.every(row=>reachable.has(row.heading)),'修复回复包含未授权的无关新条目；原待修保留');
   }
   accepted=acceptCreationSheets(sheets,snapshot,raw,{partial:true,recordIds,newGroups,...(cells!==undefined?{cells}:{})});
   if(repairContext)accepted.acceptance.warnings=[...new Map([...(repairContext.acceptance.warnings??[]),...accepted.acceptance.warnings].map(warning=>[typeof warning==='string'?warning:warning.message,clone(warning)])).values()];
   if(sourceBooks?.reviewDefinitionGroups&&destination?.book&&accepted.proposal.matrix.changes.length){
    const reviewed=await sourceBooks.reviewDefinitionGroups({changes:accepted.proposal.matrix.changes,groups:accepted.acceptance.accepted,destination,schema:snapshot.state.schema});guard();
    accepted.acceptance.accepted=reviewed.acceptedGroups;accepted.acceptance.acceptedCount=reviewed.acceptedGroups.length;
    accepted.acceptance.pending.push(...reviewed.pendingGroups.map(row=>({...row,errors:[{code:row.code,message:row.reason,field:row.field,dependency:row.dependency}]})));
    accepted.proposal.matrix.changes=reviewed.changes;
    const binding=accepted.proposal.matrix.binding,has=(tableId,recordId)=>reviewed.acceptedGroups.some(row=>row.tableId===tableId&&row.recordId===recordId);
    if(binding&&!has('T_CHAR_DOSSIER',binding.dossierId)&&!has('T_STATIC_WORLDS',binding.worldId))delete accepted.proposal.matrix.binding;
    else if(binding?.entityId&&!has('T_CHAR_DOSSIER',binding.dossierId))accepted.proposal.matrix.binding={worldId:binding.worldId};
    else if(binding?.worldId&&!has('T_STATIC_WORLDS',binding.worldId))delete binding.worldId;
   }
  }catch(cause){throw Object.assign(Error('创作回复或简表无法接纳：'+cause.message+'；原始返回已保留',{cause}),{rawResponse:raw,nativeSources:sources,sheetContext:sheets});}
  const proposal=accepted.proposal;proposal.matrix.changes=worldTagChanges(proposal.matrix.changes,snapshot.state);const result={format:CREATION_CONTRACT,replyContract:CREATION_REPLY_CONTRACT,operationId,identitySeed,kind,mode,goal,source:explicitSource,nativeSources:sources,nativeSourceDigest:digest(sources),proposal,acceptance:accepted.acceptance,rawResponse:raw,rawResponses:[...new Map([...(repairContext?.rawResponses??[]),...tasks.responses(identitySeed),{operationId,rawResponse:raw}].map(row=>[row.operationId,row])).values()],workbook:accepted.workbook,contextKey:snapshot.contextKey,expectedRevision:snapshot.revision,...(repairContext?{repairContext:clone(repairContext)}:{}),...(destination?{destination:clone(destination)}:{}),...(templates?{creationTemplates:templates}:{})};
  try{
   guard();if(proposal.matrix.changes.length)validateCreationProposal(proposal,snapshot,{kind:kind==='character'&&proposal.matrix.binding?.entityId?'character':'world',mode});
   result.schema=Object.fromEntries([...new Set(proposal.matrix.changes.map(c=>c.tableId))].map(id=>[id,clone(snapshot.state.schema[id])]));
   await verifySources(result,guard);guard();
   const current=await database.read();guard();check(current?.contextKey===snapshot.contextKey&&current.revision===snapshot.revision,'生成期间聊天或表单已经变化；保留草稿后重新核对');
  }catch(e){e.rawResponse=raw;e.draft=clone(result);throw e;}
  return result;
 }
 async function validate(draft){
  assertIdle();check(draft?.format===CREATION_CONTRACT&&draft.replyContract===CREATION_REPLY_CONTRACT&&typeof draft.rawResponse==='string'&&draft.workbook,'此草稿不是当前可视化表单格式，请重新生成');const guard=scope();
  const snapshot=await database.read();guard();check(snapshot?.contextKey===draft.contextKey,'创作草稿属于另一聊天');
  await verifySources(draft,guard);guard();
  const proposal=validateCreationProposal(draft.proposal,snapshot,{...draft,kind:draft.kind==='character'&&draft.proposal?.matrix?.binding?.entityId?'character':'world',mode:snapshot.revision===draft.expectedRevision?draft.mode:'revise'});
  check(draft.acceptance||!(proposal.unresolved??[]).length,'草稿仍有待补事项，请填写后再保存');
  return {snapshot,proposal,guard};
 }
 function repairState(draft,{archiveReceipt,revision=draft.expectedRevision}={}){
  const previous=draft.repairContext??{},acceptance=clone(draft.acceptance??{accepted:[],acceptedCount:0,pending:[],warnings:[]});
  const merge=(values,key)=>[...new Map(values.map(value=>[key(value),clone(value)])).values()];
  const acceptedRecords=merge([...(previous.acceptedRecords??[]),...draft.proposal.matrix.changes.map(({tableId,recordId})=>({tableId,recordId}))],r=>r.tableId+'#'+r.recordId);
  const acceptedGroups=merge([...(previous.acceptedGroups??[]),...(acceptance.accepted??[])],r=>r.tableId+'#'+r.recordId);
  const archives=archiveReceipt?.sourceArchive?.entries??(archiveReceipt?.sourceArchive?[archiveReceipt.sourceArchive]:[]),sourceArchives=merge([...(previous.sourceArchives??[]),...archives],r=>r.book+'#'+r.uid);
  const destination={...clone(draft.destination),...(archiveReceipt?.confirmed?{newBook:false}:{})};
  return {contextKey:draft.contextKey,operationId:draft.operationId,rootOperationId:previous.rootOperationId??draft.operationId,identitySeed:draft.identitySeed??draft.operationId,revision,kind:draft.kind,source:clone(draft.source),destination,acceptance,acceptedRecords,acceptedGroups,sourceArchives,rawResponse:draft.rawResponse,rawResponses:clone(draft.rawResponses??[{operationId:draft.operationId,rawResponse:draft.rawResponse}])};
 }
 async function save(draft,{destination=draft?.destination}={}){
  if(sourceBooks){const initial=await database.read();check(initial?.contextKey===draft?.contextKey,'创作草稿属于另一聊天');await recoverIntent(draft,initial);}
  const {proposal,snapshot,guard}=await validate(draft);guard();
  const changes=worldTagChanges(proposal.matrix.changes,snapshot.state);
  if(sourceBooks&&snapshot.revision!==draft.expectedRevision)check(!!snapshot.state.runtime?.receipts?.[draft.operationId],'表单已被另一页面更新；来源书尚未写入，请刷新后重试');
  const source={kind:'creation',name:proposal.name,goal:draft.goal,binding:proposal.matrix.binding??null,explicitSource:clone(draft.source),nativeSources:clone(draft.nativeSources),nativeSourceDigest:draft.nativeSourceDigest,templateDigest:draft.creationTemplates?digest(draft.creationTemplates):null,...(draft.repairContext?{repairOf:draft.repairContext.operationId}:{})};
  let archivePlan,archiveReceipt,archiveInputDigest;
  try{
   if(sourceBooks){const archiveCreation=draft.recovery&&draft.archivePlan?.definition?.source?.creation?clone(draft.archivePlan.definition.source.creation):Object.fromEntries(Object.entries(source).filter(([key])=>!['nativeSources','explicitSource'].includes(key))),archiveSource={...(plain(draft.source)?clone(draft.source):{}),creation:archiveCreation},archiveInput={operationId:draft.operationId,kind:draft.kind,mode:draft.mode,name:proposal.name,summary:proposal.summary,changes,binding:proposal.matrix.binding??null,destination,source:archiveSource,schema:snapshot.state.schema,...(draft.acceptance?{groups:clone(draft.acceptance.accepted)}:{})};archiveInputDigest=digest(archiveInput);
    if(draft.archiveInputDigest&&draft.archiveInputDigest!==archiveInputDigest){check(draft.archiveReceipt?.confirmed===false&&draft.archiveReceipt.status==='not-written','已写入或尚未确认写入结果的归档计划不能更换内容，请完成同一次提交');delete draft.archivePlan;delete draft.archiveReceipt;delete draft.archiveInputDigest;}
    archivePlan=draft.archiveInputDigest===archiveInputDigest&&draft.archivePlan?draft.archivePlan:await sourceBooks.prepareDefinitionArchive(archiveInput);guard();draft.archivePlan=clone(archivePlan);draft.archiveInputDigest=archiveInputDigest;
    await persistIntent(draft,snapshot);guard();
    archiveReceipt=await sourceBooks.commitDefinitionArchive(archivePlan,{guard});check(archiveReceipt?.confirmed===true,'来源书归档尚未获回读确认');source.sourceArchive=clone(archiveReceipt.sourceArchive);draft.archiveReceipt=clone(archiveReceipt);guard();}
   const repairContext=repairState({...draft,destination},{archiveReceipt,revision:draft.expectedRevision+1});
   source.repairContext=clone(repairContext);
   const saved=await database.commit({operationId:draft.operationId,expectedRevision:draft.expectedRevision,contextKey:draft.contextKey,changes,source});
   repairContext.revision=saved.revision;const remains=repairContext.acceptance.pending.length||repairContext.acceptance.warnings.length,superseded=Object.values(saved.state?.runtime?.receipts??{}).some(receipt=>receipt.result?.source?.kind==='creation'&&receipt.result.source.repairOf===draft.operationId);
   let currentRepair=repairContext,persistenceError;if(superseded){await pending();currentRepair=tasks.repair()??{...repairContext,acceptance:{...repairContext.acceptance,pending:[],warnings:[]}};}else persistenceError=tasks.rememberRepair(remains?repairContext:null);
   return {...saved,repairContext:currentRepair,...(persistenceError?{persistenceError}:{}),...(archiveReceipt?{archiveReceipt,sourceArchive:clone(archiveReceipt.sourceArchive)}:{})};
  }catch(error){archivePlan??=error.archivePlan;archiveReceipt??=error.archiveReceipt;if(archivePlan){error.archivePlan=clone(archivePlan);draft.archivePlan=clone(archivePlan);}if(!archiveReceipt&&archivePlan)archiveReceipt={confirmed:false,status:'not-written',operationId:draft.operationId};if(archiveReceipt){error.archiveReceipt=clone(archiveReceipt);draft.archiveReceipt=clone(archiveReceipt);if(archiveReceipt.confirmed&&archiveInputDigest)draft.archiveInputDigest=archiveInputDigest;}error.draft=clone(draft);throw error;}
 }
 function form(draft){return draft.proposal.matrix.changes.map(change=>{const schema=draft.schema?.[change.tableId];return {tableId:change.tableId,recordId:change.recordId,label:schema?.label??change.tableId,name:change.values.name??change.values.label??'',fields:Object.entries(change.values).map(([key,value])=>({key,label:schema?.fields?.find(f=>f.key===key)?.label??key,type:schema?.fields?.find(f=>f.key===key)?.type??'TEXT',value:clone(value),state:change.states?.[key]??'known'}))};});}
 const draft=(goal,options={})=>tasks.run(goal,options,current=>generateDraft(goal,current));
 async function repair(input,{goal='只修复待办；保留已接纳条目',...options}={}){
  assertIdle();let context;
  if(input?.draft){check(input.draft?.acceptance,'当前草稿没有分条校验结果');check(input.draft.proposal.matrix.changes.length===0,'请先核对并保存已通过条目，再修复剩余条目');context=repairState(input.draft);context.operationId=input.draft.repairContext?.operationId??input.draft.operationId;}
  else context=clone(input?.repairContext??input??tasks.repair());
  check(context?.contextKey&&context.identitySeed&&context.acceptance?.pending?.length,'当前没有待修条目；优化建议已保留');
  const snapshot=await database.read();check(snapshot?.contextKey===context.contextKey,'待修创作属于另一聊天');
  check(!Object.values(snapshot.state.runtime?.receipts??{}).some(receipt=>receipt.result?.source?.kind==='creation'&&receipt.result.source.repairOf===context.operationId),'这份待修已有后续保存回执，请重新打开当前创作工作台');
  if(!input?.draft){const receipt=snapshot.state.runtime?.receipts?.[context.operationId];check(receipt?.result?.source?.kind==='creation','已接纳条目缺少当前聊天的确认回执');const stored=receipt.result.source.repairContext;check(stored&&digest(stored.acceptance)===digest(context.acceptance)&&stored.identitySeed===context.identitySeed,'待修上下文与已保存回执不一致，请重新打开创作工作台');context={...clone(stored),revision:snapshot.revision};}
  let source=clone(context.source);if(sourceBooks?.readSource&&source?.book&&source.uid!==undefined)source=await sourceBooks.readSource(source);
  return tasks.run(goal,{...options,messages:[],kind:context.kind,mode:'revise',source,destination:clone(context.destination),repairContext:context},current=>generateDraft(goal,current));
 }
 const creationView=()=>tasks.view()??(tasks.repair()?{repair:tasks.repair()}:null);
 return {draft,repair,validate,save,form,pending,creationTask:tasks.snapshot,subscribeCreation:tasks.subscribe,cancelCreation:tasks.cancel,contextChanged:tasks.contextChanged,rememberCreationView:tasks.rememberView,creationView,clearCreationView:tasks.clearView};
}

import {workshopProjection} from './workshop-material.mjs';
import {collectMaterial} from './material-slots.mjs';
import {rankDossiers,projectDossiers} from './dossier-routing.mjs';
import {extendSemanticCatalog} from './form-semantics.mjs';
import {worldFramework} from './world-framework.mjs';
import {requiredMaterial} from './review-workflow.mjs';
import {programOwnedTable,matrixFieldVisible,matrixRecordVisible,hasBuiltinPartition,materialFieldAllowed,modelTableAllowed} from './prompt-boundary.mjs';
import {renderBlocks} from './material-render.mjs';
import {narrativeRoster,routeNarrativeRecord,castIndex,narrativeSection,calculationMaterial} from './narrative-material.mjs';
import {clone} from './common.mjs';
import {activePreferences} from './business.mjs';
import {recall} from './reply.mjs';
import {materialSheetBatch} from '../tables/foundation/engine.js';
import {formNumberIndex,recordFormCode} from './form-record-codes.mjs';
import {formVocabulary,formVocabularyParts} from '../tables/foundation/form-vocabulary.js';
import {stagedArchiveReferences} from './archive.mjs';
import {archiveSupplemented,memoryImports} from './memory-status.mjs';
import {ARCHIVE_TABLE_IDS,CELLS_BOOTSTRAP_TABLE_IDS,REPLY_FORM_PROTOCOL,replyFormOwner,replyFormTableIds} from './reply-form-ownership.mjs';
import {COGNITION_PHASE,characterSubject,indexedKnowledgeScope,characterCognitionProjection,cognitionPhase,cognitionRecallMatch,recallCharacterFragments} from './character-knowledge.mjs';
import {extendPhoneFormCatalog} from './phone-form-contract.mjs';
import {extendAttitudeCatalog} from './relation-attitudes.mjs';
import {extendOffstageCatalog,offstageMaterialFields} from './offstage-life.mjs';
import {extendFieldHistoryCatalog} from './field-history.mjs';
import {extendPreferenceCatalog} from './preference-editor.mjs';
import {extendMediaCatalog} from './media-form-contract.mjs';
import {extendTagCatalog} from './tag-catalog.mjs';
import {extendAtlasIndexCatalog} from '../tables/atlas-index-catalog.mjs';
import {extendMainProposalCatalog,MAIN_PROPOSAL_TABLE_IDS,pendingMainProposalText} from './main-proposals.mjs';
import {PHONE_FORM_TEMPLATES,PHONE_APP_NAMES} from './form-template-routing.mjs';
const routes={'世界与规则':'world_context','类型与物品':'asset_context','地点与交通':'location_context','组织与制度':'faction_context','场景与环境':'current_state','状态与成长':'current_state','持有与交易':'current_state','关系与约定':'current_state','人物原点':'focus_entities','人物细节':'focus_entities','认知与情报':'knowledge_material','历史与记忆':'memory_archive','任务与调度':'pending_tasks','生产与设施':'current_state','冲突与检定':'current_state','创世与跨世界':'cardflow','规则与执行':'cell_prompts','宿主与投影':'display_material','运行与归档':'offstage_state'};
const text=v=>v==null?'~':typeof v==='boolean'?(v?'是':'否'):Array.isArray(v)?v.map(text).join('、')||'[]':typeof v==='object'?Object.entries(v).map(([k,x])=>k+'='+text(x)).join('；')||'{}':String(v).replace(/\r?\n/g,' ⏎ ');
const replyTables=['T_DYN_SCENE_SPACE','T_DYN_SCENE_PARTICIPANTS','T_DYN_CONDITIONS','T_DYN_HOLDINGS_INVENTORY','T_DYN_CURRENCY_BALANCES','T_DYN_RELATIONS_PACTS','T_DYN_RELATION_AXES','T_DYN_PACTS'];
const runtimeOnlyForms=new Set(['X_MEDIA_PLAYBACK','X_FIN_TRANSACTIONS','X_FIN_CREDIT_STATEMENTS','X_SOCIAL_NOTIFICATIONS','X_SOCIAL_OUTBOX','X_SHOP_CART_ITEMS']);
function mainFormTable(id,schema){
 if(!modelTableAllowed(id,schema)||runtimeOnlyForms.has(id))return false;
 if(MAIN_PROPOSAL_TABLE_IDS.includes(id))return true;
 if(schema.phone_internal&&/^X_PHONE_(?:LIFE(?:_|$)|SUITE(?:_|$))/.test(id))return false;
 if(schema.record_kind?.startsWith('registration_')||hasBuiltinPartition(schema)&&(/^(?:T_PREF_)/.test(id)||schema.sheet==='规则与执行'))return false;
 return true;
}
export function materialFormTables(e,blocks,context={}){
 const selected=new Set([...ARCHIVE_TABLE_IDS,...CELLS_BOOTSTRAP_TABLE_IDS,...MAIN_PROPOSAL_TABLE_IDS,...replyTables,...Object.keys(e.data.runtime.review_policy??{})]);
 for(const row of Object.values(blocks).flat())selected.add(row.table_id);
 // An empty custom business table remains a valid creation surface. Built-in
 // schemas carry partition/phone metadata; a prefix alone is not ownership.
 for(const [id,schema]of Object.entries(e.data.schema))if(!hasBuiltinPartition(schema)&&!schema.phone_internal&&!schema.record_kind?.startsWith('registration_'))selected.add(id);
 for(const row of Object.values(e.rows('X_PHONE_WORLD_CONFIG'))){if(context.world_ref&&row.values.world_ref&&!['GLOBAL',context.world_ref].includes(row.values.world_ref))continue;const apps=row.values.apps;if(!Array.isArray(apps))continue;const enabled=new Set(apps.map(app=>PHONE_APP_NAMES[app]??app));for(const template of PHONE_FORM_TEMPLATES)if(template.tasks.some(task=>enabled.has(task)))for(const id of template.tables)selected.add(id);}
 for(const row of Object.values(e.rows('X_ACTIONS'))){if(row.values.enabled===false)continue;for(const key of ['actor_table','definition_table','target_table'])if(typeof row.values[key]==='string')selected.add(row.values[key]);}
 return [...selected].filter(id=>e.data.schema[id]&&mainFormTable(id,e.data.schema[id]));
}
export function extendMatrixCatalog(catalog){
 const base=extendPreferenceCatalog(extendFieldHistoryCatalog(extendSemanticCatalog(extendOffstageCatalog(extendAttitudeCatalog(extendPhoneFormCatalog(catalog))))));
 const complete=extendMainProposalCatalog(extendAtlasIndexCatalog(extendTagCatalog(base)));
 // These three extensions only append unbound fields/tables. Never let one
 // repair a dangling input binding. Let the registry report its original
 // error on the invalid input, before the missing coordinate was supplied.
 if(complete!==base&&Array.isArray(base.parameter_bindings)){
  const added=new Map();
  complete.tables.forEach((table,i)=>{
   const count=base.tables[i]?.fields.length??0;
   if(count<table.fields.length)added.set(table.id,new Set(table.fields.slice(count).map(f=>f.key)));
  });
  if(base.parameter_bindings.some(b=>added.get(b?.table_id)?.has(b.field_key)))extendMediaCatalog(base);
 }
 // Media registration validates both the already complete and newly
 // extended catalogs. Run it last, once, with the final schema.
 return extendMediaCatalog(complete);
}
export function initializeState(catalog,scope={}){
 catalog=extendMatrixCatalog(catalog);
 const schema=Object.fromEntries(catalog.tables.map(t=>[t.id,clone(t)]));
 return {format:'tisya.matrix-state.v1',schema,tables:Object.fromEntries(Object.keys(schema).map(id=>[id,{}])),definition_meta:{derivations:clone(catalog.derivations??[]),relations:clone(catalog.relations??[]),parameter_definitions:clone(catalog.parameter_definitions??[]),parameter_bindings:clone(catalog.parameter_bindings??[])},runtime:{scope:clone(scope)}};
}
const eventNarrativeFields=new Set(['spine_digest','cause','full_process','result','impact','scene_blocking','exact_dialogues','core_imagery','foreshadowing','unfinished_followup','emotional_aftermath','multi_party_psychology','before_state','after_state','action_response_chain','narrative_function']);
export function storyPacket(e,context){
 const dossierLinks=[]
 const materials=projectMaterials(e,{...context,dossierLinks,narrativeReading:true},'')
 return {materials,dossierLinks}
}
export function inspectMaterials(e,context,review){return projectMaterials(e,context,"",false,review)}
export function materials(e,context=e.data.runtime.scope??{},query=''){
 return projectMaterials(e,context,query);
}
// Only the archive rows and their resolved references are consumed here.
// Keep the historical audience separate from the visible narrative window.
export function historyArchives(e){
 const archiveCollector=[];
 projectMaterials(e,{...e.data.runtime.scope,reviewHistory:true,archiveCollector},'',true);
 return archiveCollector;
}
function projectMaterials(e,context,query,archivesOnly=false,inspect=null){
 const visibleHistory=(context.visible_history??[]).map(String),sourceVisible=key=>{const raw=e.data.runtime.sources?.[key]?.reply_raw;return !!raw&&visibleHistory.some(message=>message.includes(raw));};
 e.recalculate();
 if(characterSubject(context))context=indexedKnowledgeScope(e.data,context);
 const characterCognitions=characterSubject(context)?characterCognitionProjection(e.data,context,query):null,narrativeCognitions=!characterCognitions&&context.narrativeReading?new Set(Object.entries(e.rows('T_DYN_COGNITION')).filter(([,row])=>cognitionPhase(row)===COGNITION_PHASE.EVENT||cognitionRecallMatch(row,query)).map(([id])=>id)):null,cognitionSelection=characterCognitions?.selected??narrativeCognitions;
 if(cognitionSelection)context={...context,cognition_selection:cognitionSelection};
 let slots={};const blocks={},meta=new Map(Object.values(e.rows('X_RECORD_META')).map(r=>[r.values.table_id+'#'+r.values.record_id,r.values]));
 const add=(k,v)=>{if(v)(slots[k]??=[]).push(v);};
 for(const [tid,rows]of Object.entries(e.data.tables)){
  const schema=e.data.schema[tid];if(!schema)throw Error('表缺少定义：'+tid);if(!modelTableAllowed(tid,schema))continue;
  if(schema.partition==='M'||schema.record_kind?.startsWith('registration_')||['X_RECORD_META','T_SYS_SOURCE_FRAGMENTS','X_PREFERENCE_POLICIES'].includes(tid)||MAIN_PROPOSAL_TABLE_IDS.includes(tid))continue;
  const entries=Object.entries(rows);
  for(const [rid,r]of entries){
   if(!matrixRecordVisible(e.data,tid,rid,context,meta))continue;
   if(tid==='T_DYN_COGNITION'&&characterCognitions&&!characterCognitions.selected.has(rid))continue;
   if(tid==='T_DYN_COGNITION'&&!characterCognitions&&context.narrativeReading&&cognitionPhase(r)!==COGNITION_PHASE.EVENT&&!cognitionRecallMatch(r,query))continue;
   if(tid==='T_PREF_SCOPES'&&(r.values.enabled===false||['tisya.preference-editor/1','tisya.main-proposals/1'].includes(r.values.contrib_id)||
    (r.values.owner_type==='workshop_pack'&&r.values.contrib_id==='tisya.workshop-influences/1')))continue;
   if(tid==='T_PREF_OUTPUT_CONFIG'||tid==='T_PREF_SELECTION_OPTIONS'&&r.values.option_version==='tisya.preference-text/1')continue; // Compiled once through the selected output contract.
   const offstageFields=offstageMaterialFields(e.data,tid,r);
   if(offstageFields===null)continue;
   const fields=Object.fromEntries(schema.fields.map(f=>[f.key,f])),values={};
   for(const [key,v]of Object.entries(r.values)){
    if(offstageFields&&!offstageFields.has(key)||tid==='T_CHAR_DOSSIER'&&key==='persona_dynamics')continue;
    const f=fields[key]??{},state=r.states[key];if(!fields[key]||!materialFieldAllowed(f,schema)||!matrixFieldVisible(f,r,context,tid,e.data,rid))continue;
    if(!['known','derived','unknown','cleared','none','not_applicable'].includes(state))continue;
    if(f.classification==='derived_projection'&&state==='derived'&&f.key!=='remaining')continue; // Canonical projections only; retain unproven legacy-only facts.
    values[key]=['known','derived'].includes(state)?v:({unknown:'?',cleared:'!',none:'∅',not_applicable:'—'})[state];
    if(r.metadata?.[key]?.gauge_max!=null&&['known','derived'].includes(state))values[key]+='/'+r.metadata[key].gauge_max;
   }
   if(tid==='T_DYN_EVENTS'&&Object.values(r.metadata??{}).some(m=>sourceVisible(m?.source_pointer?.source_key))){
    for(const key of eventNarrativeFields)delete values[key];
    const identity=new Set(['row_uuid','event_id','short_code','title','source_entry_id','source_revision','source_hash','source_paragraphs']);
    if(!Object.keys(values).some(key=>!identity.has(key)))continue;
   }
   if(tid==='T_DYN_COGNITION'&&characterCognitions)values.recall_label=characterCognitions.labels.get(rid);
   if(!Object.keys(values).length)continue;
   (blocks['tisya_material_'+(tid==='T_PREF_CHAR_FILTER'?'focus_entities':tid==='T_DYN_STAGE_SUMMARIES'?'memory_summary':routes[schema.sheet]??'task_material')]??=[]).push({table_id:tid,record_id:rid,values});
  }
 }
 const framework=worldFramework(e.data,context),common=framework.groups.flatMap(g=>g.records),commonKeys=new Set(common.map(r=>r.table_id+'#'+r.record_id));
 for(const [slot,rows]of Object.entries(blocks))blocks[slot]=rows.filter(r=>!commonKeys.has(r.table_id+'#'+r.record_id));
 if(common.length)(blocks.tisya_material_world_context??=[]).unshift(...common);
 if(archivesOnly&&!Object.values(blocks).some(rows=>rows.some(row=>ARCHIVE_TABLE_IDS.includes(row.table_id))))return;
 const prepareSheet=materialSheetBatch(e.data);
 const vocabulary=formVocabulary(),numberIndex=formNumberIndex(e.data),selectedTables=materialFormTables(e,blocks,context),groups=['cells','archive','proposals'].map(block=>({block,sheets:prepareSheet({operationId:'material-preview-'+block,quoteByParagraph:true,kind:'rows',mode:'revise',task:'main',scope:context,tableIds:replyFormTableIds(e.data,block,selectedTables),expandReferences:'children',numberIndex,vocabulary},archivesOnly)}));
 const sheets={references:[...new Map([...framework.references,...groups.flatMap(g=>g.sheets.references)].map(r=>[r.tableId+'#'+r.recordId,r])).values()]};
 const dedicatedAudience=!context.narrativeReading||!!context.audience||!!characterSubject(context);
 const roster=dedicatedAudience?null:narrativeRoster(e.data,context,meta),projected={};
 if(roster){
  roster.code=id=>recordFormCode(numberIndex,'T_CHAR_DOSSIER',id);
  rankDossiers(e.data,context,roster,blocks);
  if(inspect&&[1,2,3,4].includes(context.compare?.previewDepth)){
   const {id,previewDepth}=context.compare;
   for(const person of roster.people.values())if(person.dossier===id)person.depth=previewDepth;
   if(roster.depthByDossier.has(id))roster.depthByDossier.set(id,previewDepth);
  }
 }
 if(context.reviewHistory){for(const [slot,rows]of Object.entries(blocks)){blocks[slot]=rows.filter(row=>{
  if(!ARCHIVE_TABLE_IDS.includes(row.table_id))return true;
  if(context.archiveCollector){
   const key=row.table_id==='T_DYN_EVENTS'?'memory_archive':'archive';
   const rendered=renderBlocks(e,{[key]:[row]},context,sheets.references,{narrative:true})[key];
   if(rendered?.length)context.archiveCollector.push({id:row.table_id+'#'+row.record_id,text:rendered.join('\n'),metadata:e.data.tables[row.table_id][row.record_id].metadata??{}});
  }
  return false;
 });}}
 if(archivesOnly)return;
 if(roster)for(const [slot,rows] of Object.entries(blocks))for(const row of rows){
  const routed=routeNarrativeRecord(row,slot.slice('tisya_material_'.length),e.data,context,roster);
  if(routed&&Object.keys(routed.row.values).length)(projected[routed.slot]??=[]).push(routed.row);
 }
 if(roster)roster.defined=new Set(Object.values(projected).flat().filter(row=>row.table_id==='T_CHAR_DOSSIER').map(b=>b.record_id));
 const game=roster?workshopProjection(e.data,context,roster):null;
 if(inspect&&roster)return inspect({e,projected,context,roster,game,references:sheets.references})
 const guide=roster?projectDossiers(e.data,context,roster,projected,game,sheets.references):'';
 slots=renderBlocks(e,roster?projected:blocks,context,sheets.references,{narrative:!!roster,roster});
 if(game?.map)add('tisya_material_location_context',game.map);
 if(game?.date)add('tisya_material_event_context','工坊历法｜'+game.date);
 for(const line of roster?castIndex(roster,(t,id)=>recordFormCode(numberIndex,t,id)):[])add('tisya_material_cast_registry',line);
 for(const line of characterSubject(context)?[]:calculationMaterial(e.data,context))add('tisya_material_calculation_result',line);
 const sourceLabel=key=>{const index=e.data.runtime.turn_order?.indexOf(key)??-1,source=e.data.runtime.sources?.[key];return (index>=0?'第'+(index+1)+'条已接纳回复':'历史回复')+(source?.revision?'（修订'+source.revision+'）':'');};
 const imports=memoryImports(e.data),pendingArchives=(e.data.runtime.archive_queue??[]).filter(b=>(b.status==='blocked'||b.plan?.pending?.length)&&!archiveSupplemented(e.data,e.data.runtime.sources?.[b.source_key],imports));
 if(!characterSubject(context)&&pendingArchives.length)add('tisya_material_offstage_state','记忆待核（尚未确认）：'+pendingArchives.map(b=>sourceLabel(b.source_key)+((b.plan?.pending??[]).length?'，待补 '+b.plan.pending.map(p=>p.target+'：'+p.missing).join('；'):'')).join('；'));
 for(const p of activePreferences(e,context))add('tisya_contractor_wish',p.directive);
 if(query){const hits=characterSubject(context)?recallCharacterFragments(e,query,context):recall(e,query,{branch:context.branch_ref});for(const h of hits){const fragments=h.fragments.filter(f=>!visibleHistory.some(message=>message.includes(f.raw_block.trim())));if(fragments.length)add('tisya_material_memory_excerpt','原文：'+sourceLabel(h.source_key)+'\n'+fragments.map(f=>f.paragraph_id+'：'+f.raw_block).join('\n'));}}
 if(e.data.runtime.calendar||Object.keys(e.rows('X_WORLD_CLOCKS')).length)add('tisya_material_event_context','世界历法：'+e.clock().text());
 const visible=new Set(Object.values(blocks).flat().map(row=>row.table_id+'#'+row.record_id)),references=sheets.references.filter(r=>{if(visible.has(r.tableId+'#'+r.recordId))return false;const values=e.data.tables[r.tableId]?.[r.recordId]?.values;
  // The character is already addressable by its dossier. Its internal origin
  // link is not an additional actor and must not compete for the same name.
  if(r.tableId==='M_FIELD_REFERENCES'&&values?.owner_table==='T_SYS_ENTITIES'&&values.owner_field==='origin_record_ref'&&values.target_table==='T_CHAR_DOSSIER')return false;
  return e.data.schema[r.tableId]?.partition==='M'&&(r.tableId!=='M_UNITS'&&values?.owner_table&&visible.has(values.owner_table+'#'+values.owner_row_uuid));});
 const formParts=groups[0].sheets.formParts;
 add('tisya_material_cell_prompts',[REPLY_FORM_PROTOCOL,pendingMainProposalText(e.data),requiredMaterial(e.data,{policy:e.data.runtime.review_policy??{}}),formParts.guide].filter(Boolean).join('\n\n'));
 add('tisya_material_cell_prompts',formParts.dictionary);
 if(references.length)add('tisya_material_cell_prompts','可修订或引用的已有记录：\n'+references.map(r=>(r.formCode?'【'+r.formCode+'】 ':'')+e.data.schema[r.tableId].label+' · '+r.name).join('\n'));
 const stagedReferences=characterSubject(context)?[]:stagedArchiveReferences(e);if(stagedReferences.length)add('tisya_material_cell_prompts','近期回复中的关联名称（仅供关联，事实依据仍须见原文）：'+stagedReferences.map(r=>r.table+'／'+r.name).join('；'));
 add('tisya_material_cell_prompts',['[FORM.ENUMS]',formVocabularyParts(vocabulary).enums].filter(Boolean).join('\n\n'));
 add('tisya_material_cell_prompts','[FORM.ALL_TABLES]');
 const details=new Map();for(const {block,sheets:group}of groups){const roots=[];for(const section of group.formSections)if(replyFormOwner(e.data,section.tableId)==='owned')details.set(section.tableId,section.text);else roots.push(section.text);if(roots.length)add('tisya_material_cell_prompts',block+' 可填写的表单：\n'+roots.join('\n\n'));}
 if(details.size)add('tisya_material_cell_prompts','明细随所属记录填写：\n'+[...details.values()].join('\n\n'));
 const result=Object.fromEntries([...collectMaterial(slots)].map(([k,v])=>[k,narrativeSection(k,v.join(context.narrativeReading&&k!=='tisya_material_cell_prompts'?'\n\n':'\n'))]));
 if(guide)result.tisya_material_rule_material=[guide,result.tisya_material_rule_material].filter(Boolean).join('\n\n');
 return result;
}

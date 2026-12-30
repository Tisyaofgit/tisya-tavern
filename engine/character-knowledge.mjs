import {clone,sha256,fail} from './common.mjs';

// Internal originals, version histories and execution proofs can contain
// information about many parties. Only explicit projections can be shared.
export const PRIVATE_EVIDENCE_TABLES=Object.freeze([
 'X_MEMORY_JOURNAL','X_MEMORY_CHOICES','X_MEMORY_DUTIES','X_MEMORY_PROOFS','X_MEMORY_BOOKS',
 'X_KNOWLEDGE_ENTRIES','X_KNOWLEDGE_CHANGES','X_KNOWLEDGE_SOURCES',
 'X_DISCLOSURE_ROUTES','X_DISCLOSURE_BELIEFS','X_DISCLOSURE_BOOKS',
 'X_TYPE_HEADS','X_TYPE_VERSIONS','X_TYPE_INSTANCES','X_TYPE_EDITIONS','X_TYPE_NAMES','X_TYPE_HISTORY','X_TYPE_USES',
 'X_EVENT_QUESTS','X_EVENT_ATTEMPTS','X_EVENT_POOL_PENDING','X_EVENT_POOL_LIBRARIES','X_EVENT_POOL_USAGE',
 'X_MANDATE_BOOKS','X_MANDATE_UNITS','X_MANDATE_MEMBERS','X_MANDATE_NAMES','X_MANDATE_CASES','X_MANDATE_VIEWS','X_MANDATE_EVENTS',
 'X_OBJECT_ROLES','X_OBJECT_BOOKS','X_OBJECT_INSTANCES','X_OBJECT_NAMES','X_OBJECT_EVIDENCE','X_OBJECT_LOCATIONS'
]);
const cognitions='T_DYN_COGNITION',facts='T_STATIC_FACTS';
const internalEvidence=new Set(PRIVATE_EVIDENCE_TABLES);

// An author/reader view is not a character's knowledge. Only an explicitly
// selected subject activates this projection; ordinary authoring stays intact.
export const characterSubject=scope=>scope?.subject_ref&&!['author','reader','player'].includes(scope.audience)?scope.subject_ref:null;
export const COGNITION_PHASE=Object.freeze({EVENT:'事件中',RETAINED:'离场确信',SUPERSEDED:'已被修正'});
const rows=(state,id)=>Object.values(state.tables?.[id]??{});
const knownValue=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values?.[key]:undefined;
export function cognitionPhase(row){if(!Object.hasOwn(row?.states??{},'lifecycle_phase')&&!Object.hasOwn(row?.values??{},'lifecycle_phase'))return COGNITION_PHASE.EVENT;return knownValue(row,'lifecycle_phase')??'未知';}
export function cognitionRecallMatch(row,query=''){
 const terms=String(query).split(/[\s/,，；;]+/).filter(Boolean);if(!terms.length)return false;
 const text=['subjective_belief','psychology','acquisition_channel','evidence_nature','uncertain_points','proposition_granularity'].map(key=>knownValue(row,key)).filter(value=>typeof value==='string').join('\n');return terms.some(term=>text.includes(term));
}
// Only for one synchronous read of a verified snapshot. The visibility
// check must retain every matching row, including malformed duplicates.
// A plain map of the last value per record would lose negative evidence.
const knowledgeRows=Symbol('knowledgeRows');
export function indexedKnowledgeScope(state,scope){
 const index=new Map();
 for(const row of rows(state,'X_RECORD_META')){
  const {table_id:table,record_id:id}=row.values;
  let records=index.get(table);
  if(!records)index.set(table,records=new Map());
  const existing=records.get(id);
  if(existing)existing.push(row);else records.set(id,[row]);
 }
 return {...scope,[knowledgeRows]:{state,index}};
}
export function inKnowledgeScope(state,tableId,recordId,scope){
 const record=state.tables?.[tableId]?.[recordId];if(!record)return false;
 const indexed=scope?.[knowledgeRows];
 const meta=indexed?.state===state?(indexed.index.get(tableId)?.get(recordId)??[]):
  rows(state,'X_RECORD_META').filter(r=>r.values.table_id===tableId&&r.values.record_id===recordId);
 if((tableId===cognitions||tableId===facts)&&meta.some(r=>r.values.record_status==='废弃'))return false;
 if(meta.some(r=>knownValue(r,'table_id')!==tableId||knownValue(r,'record_id')!==recordId))return false;
 return ![['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']].some(([key,field])=>scope[key]&&[...meta,record].some(row=>{
  if(!Object.hasOwn(row.values,field)&&!Object.hasOwn(row.states??{},field))return false;
  if(['none','cleared','not_applicable'].includes(row.states?.[field]))return false;
  if(!['known','derived'].includes(row.states?.[field]))return true;
  const value=knownValue(row,field);return value&&!['GLOBAL',scope[key]].includes(value);
 }));
}
function entityDossier(state,id,row,scope){
 if(!inKnowledgeScope(state,'T_SYS_ENTITIES',id,scope))return null;
 const selected=knownValue(row,'origin_record_ref');
 // Older same-ID dossiers remain readable, but an unset/unknown existing link
 // cannot silently become a different identity or revive its stale target.
 if(!Object.hasOwn(row.values,'origin_record_ref')&&!row.states?.origin_record_ref)return state.tables?.T_CHAR_DOSSIER?.[id]&&inKnowledgeScope(state,'T_CHAR_DOSSIER',id,scope)?id:null;
 if(typeof selected!=='string'||!inKnowledgeScope(state,'T_SYS_ENTITIES',id,scope)||!inKnowledgeScope(state,'M_FIELD_REFERENCES',selected,scope))return null;
 const ref=state.tables?.M_FIELD_REFERENCES?.[selected];
 if(knownValue(ref,'owner_table')!=='T_SYS_ENTITIES'||knownValue(ref,'owner_row_uuid')!==id||knownValue(ref,'owner_field')!=='origin_record_ref'||knownValue(ref,'target_table')!=='T_CHAR_DOSSIER')return null;
 const dossier=knownValue(ref,'target_row_uuid');return dossier&&inKnowledgeScope(state,'T_CHAR_DOSSIER',dossier,scope)?dossier:null;
}
function subjectDossiers(state,scope){
 const subject=characterSubject(scope),entity=state.tables?.T_SYS_ENTITIES?.[subject];
 if(entity){const dossier=entityDossier(state,subject,entity,scope);return new Set(dossier?[dossier]:[]);}
 return new Set(subject&&inKnowledgeScope(state,'T_CHAR_DOSSIER',subject,scope)?[subject]:[]);
}
export function subjectIdentities(state,scope){
 const subject=characterSubject(scope),ids=new Set(subject?[subject]:[]);if(!subject)return ids;
 const dossiers=subjectDossiers(state,scope);for(const id of dossiers)ids.add(id);
 if(!state.tables?.T_SYS_ENTITIES?.[subject]){
  const linked=Object.entries(state.tables?.T_SYS_ENTITIES??{}).filter(([id,row])=>dossiers.has(entityDossier(state,id,row,scope)));
  if(linked.length===1)ids.add(linked[0][0]);
 }
 return ids;
}
// These fields describe the presented person. Their hidden motives, plans,
// history and private identity are not implicitly shared with another actor.
const publicDossierFields=new Set(['name','gender','pronouns','public_identity','social_identity_duty','body_build','height','weight','facial_features','hair_color','hairstyle','skin_tone','skin_texture','eye_color','gaze_features','habitual_bearing','habitual_attire','body_scent','body_temperature','touch_impression','presence_impression','mask_presentation','diction','voice','voice_pitch','vocal_manner','sentence_length','sentence_structure','speech_rate','pause_pattern','humor','manifest']);
// A confirmed belief cannot certify a contested proposition. Verification
// is free text, so only an exact affirmative label counts when supplied.
// A fact never given a status follows the existing K3 + correct contract.
const verifiedLabels=new Set(['已确认','已证实','已核实','已验证','确认属实']);
function validFact(row){
 if(!row)return false;
 if(!Object.hasOwn(row.values,'validation_status')&&!Object.hasOwn(row.states??{},'validation_status'))return true;
 const value=knownValue(row,'validation_status');
 return typeof value==='string'&&verifiedLabels.has(value.trim());
}
const certain=row=>knownValue(row,'epistemic_level')==='K3'&&knownValue(row,'belief_truth_status')==='正确';
const current=row=>[COGNITION_PHASE.EVENT,COGNITION_PHASE.RETAINED].includes(cognitionPhase(row));
function readableEvidence(state,scope,table,id){
 const row=state.tables?.[table]?.[id];
 return !!row&&!row.values.deleted&&!['D','E','Access D','Access E'].includes(row.values.lock_level)&&inKnowledgeScope(state,table,id,scope);
}
function activeCognitions(state,scope,ids){
 const active=new Map(),replaced=new Set();
 const records=state.tables?.[cognitions]??{};
 for(const [id,row]of Object.entries(records)){
  const subject=knownValue(row,'subject_ref'),level=knownValue(row,'epistemic_level');
  if(!subject||(ids&&!ids.has(subject))||!['K1','K2','K3','K_MIS'].includes(level)||!readableEvidence(state,scope,cognitions,id))continue;
  const old=knownValue(row,'supersedes_ref');
  if(old&&knownValue(records[old],'subject_ref')===subject)replaced.add(old);
  if(current(row))active.set(id,row);
 }
 for(const id of replaced)active.delete(id);
 return active;
}
// Reuse only the index of this synchronous read. A newly accepted same-actor
// correction must already close the old grant before the next clock tick.
function cognitionView(state,scope){
 const cache=scope?.[knowledgeRows],key=[characterSubject(scope),scope.world_ref,scope.session_ref,scope.branch_ref];
 if(cache?.state===state&&cache.view&&key.every((v,i)=>cache.view.key[i]===v))return cache.view;
 const active=activeCognitions(state,scope,subjectIdentities(state,scope)),confirmed=new Set();
 for(const row of active.values()){
  const target=knownValue(row,'target_fact_ref');
  if(target&&certain(row)&&validFact(state.tables?.[facts]?.[target])&&readableEvidence(state,scope,facts,target))confirmed.add(target);
 }
 const view={key,active,confirmed};
 if(cache?.state===state)cache.view=view;
 return view;
}
export function cognitionEvidenceSummary(state){
 try{
  const scope=indexedKnowledgeScope(state,state.runtime?.scope??{});
  const active=activeCognitions(state,scope);
  let checked=0,unverified=0,retired=0;
  for(const [id,row]of Object.entries(state.tables?.[cognitions]??{})){
   const target=knownValue(row,'target_fact_ref');
   if(!target||!certain(row)||!inKnowledgeScope(state,cognitions,id,scope))continue;
   checked++;
   if(!active.has(id))retired++;
   else if(!validFact(state.tables?.[facts]?.[target])||!readableEvidence(state,scope,facts,target))unverified++;
  }
  return {stage:checked?'available':'empty',code:checked?'COGNITION_EVIDENCE_CHECKED':'COGNITION_EVIDENCE_EMPTY',checked,unverified,retired};
 }catch{return {stage:'error',code:'COGNITION_EVIDENCE_INVALID'}}
}
export function characterCognitionProjection(state,scope,query=''){
 const eligible=[...cognitionView(state,scope).active];
 const acquisition=([id,row])=>{const ref=knownValue(row,'acquisition_time'),time=state.tables?.M_WORLD_TIME?.[ref];return [knownValue(time,'tick')??Number.POSITIVE_INFINITY,id];};
 const assigned=eligible.filter(([,row])=>knownValue(row,'subject_sequence')!=null).sort((a,b)=>knownValue(a[1],'subject_sequence')-knownValue(b[1],'subject_sequence')||a[0].localeCompare(b[0]));
 const unassigned=eligible.filter(([,row])=>knownValue(row,'subject_sequence')==null).sort((a,b)=>{const x=acquisition(a),y=acquisition(b);return x[0]-y[0]||x[1].localeCompare(y[1]);});
 let next=assigned.reduce((max,[,row])=>Math.max(max,knownValue(row,'subject_sequence')),0);const labels=new Map(),selected=new Set();
 for(const [id,row]of [...assigned,...unassigned]){labels.set(id,'角色认知'+(knownValue(row,'subject_sequence')??++next));if(cognitionPhase(row)===COGNITION_PHASE.EVENT||cognitionRecallMatch(row,query))selected.add(id);}
 return {labels,selected};
}
export function characterRecordVisible(state,tableId,recordId,scope){
 if(internalEvidence.has(tableId))return false;
 if(!characterSubject(scope))return true;
 const row=state.tables?.[tableId]?.[recordId];
 if(!row||!inKnowledgeScope(state,tableId,recordId,scope))return false;
 if(tableId===cognitions)return cognitionView(state,scope).active.has(recordId);
 if(tableId===facts)return cognitionView(state,scope).confirmed.has(recordId);
 const ids=subjectIdentities(state,scope);
 // Whole events and cross-event summaries can contain several people's private
// causes. A character gets their cognition/participation record, not that spine.
 if(['T_DYN_EVENTS','T_DYN_EVENT_LINKS','T_DYN_STAGE_SUMMARIES','T_CHAR_SECRETS'].includes(tableId))return false;
 if(tableId==='T_DYN_EVENT_PARTICIPANTS')return ids.has(knownValue(row,'entity_ref'))&&['participant','witness','hearsay'].includes(knownValue(row,'role'));
 if(['T_CHAR_ANCHORS','T_CHAR_HABITS','T_CHAR_MEASURES'].includes(tableId))return ids.has(knownValue(row,'char_ref'));
 if(tableId==='X_SOCIAL_CONTACTS')return ids.has(knownValue(row,'owner_ref'));
 if(tableId==='X_NETWORK_DOCUMENTS'){if(knownValue(row,'visibility')==='public')return true;const owned=new Set(Object.entries(state.tables.X_SOCIAL_ACCOUNTS??{}).filter(([,r])=>ids.has(knownValue(r,'personId'))).flatMap(([id,r])=>[id,knownValue(r,'id')].filter(Boolean)));return (knownValue(row,'participant_accounts')??knownValue(row,'audience')??[]).some(id=>owned.has(id));}
 if(tableId==='X_NETWORK_ITEMS'){const parent=knownValue(row,'thread_ref')??knownValue(row,'parent_ref');const found=Object.entries(state.tables.X_NETWORK_DOCUMENTS??{}).find(([id,r])=>id===parent||knownValue(r,'id')===parent);return !!found&&characterRecordVisible(state,'X_NETWORK_DOCUMENTS',found[0],scope);}
 if(tableId==='T_CHAR_RELATION_ORIGINS')return ids.has(knownValue(row,'subject_ref'));
 if(tableId==='T_DYN_CLUES'){
  if(knownValue(row,'visibility')==='全体公开')return true;
  return knownValue(row,'visibility')==='特定角色已知'&&cognitionView(state,scope).active.has(knownValue(row,'cognition_change_ref'));
 }
 return true;
}
export function characterFieldVisible(state,tableId,recordId,field,scope){
 if(internalEvidence.has(tableId))return false;
 if(!characterSubject(scope))return true;
 if(tableId==='T_CHAR_DOSSIER')return subjectDossiers(state,scope).has(recordId)||publicDossierFields.has(field);
 if(tableId==='T_DYN_COGNITION'){
  if(['belief_truth_status','secret_ref','asset_ref','disclosure_permission','auth_basis'].includes(field))return false;
  const view=cognitionView(state,scope),row=view.active.get(recordId);
  if(!row)return false;
  if(field==='name'||field==='target_fact_ref'){
   if(!certain(row))return false;
   if(field==='name'&&!Object.hasOwn(row.values,'target_fact_ref')&&!Object.hasOwn(row.states??{},'target_fact_ref'))return true;
   return view.confirmed.has(knownValue(row,'target_fact_ref'));
  }
  if(['event_ref','closure_event_ref','supersedes_ref'].includes(field))return false;
 }
 if(tableId===facts)return !['evidence','validation_status','alternative_fact_ref','world_rule_ref'].includes(field)&&cognitionView(state,scope).confirmed.has(recordId);
 if(tableId==='T_DYN_EVENT_PARTICIPANTS'&&field==='event_ref')return false;
 if(tableId==='T_CHAR_RELATION_ORIGINS'&&field==='understanding_difference')return false;
 if(tableId==='T_DYN_CLUES'&&!['name','shown_content','visibility','object_ref','revealed_content'].includes(field))return false;
 return true;
}

// A provenance pointer proves where a statement came from; it does not grant
// access to the whole reply. Reuse the existing access-rule and fragment tables
// for explicit read grants. Denials win, conditional/absent grants stay closed.
export function recallCharacterFragments(engine,query,scope){
 const state=engine.data,ids=subjectIdentities(state,scope),evidence=new Set(),grants=new Set(),denials=new Set();
 const addSource=row=>{const source=row.metadata?.archive_source;if(source?.source_key)for(const p of source.paragraphs??[])evidence.add(source.source_key+'#'+p);};
 for(const r of cognitionView(state,scope).active.values())addSource(r);
 for(const [id,r]of Object.entries(state.tables?.T_DYN_EVENT_PARTICIPANTS??{}))if(ids.has(knownValue(r,'entity_ref'))&&['participant','witness','hearsay'].includes(knownValue(r,'role'))&&inKnowledgeScope(state,'T_DYN_EVENT_PARTICIPANTS',id,scope))addSource(r);
 for(const [id,r]of Object.entries(state.tables?.M_ACCESS_RULES??{})){
  const v=r.values;if((knownValue(r,'owner_table')??knownValue(r,'owner_form'))!=='T_SYS_SOURCE_FRAGMENTS'||knownValue(r,'owner_field')!=='chunk_text'||knownValue(r,'permission')!=='read'||!knownValue(r,'owner_row_uuid')||!inKnowledgeScope(state,'M_ACCESS_RULES',id,scope))continue;
  const audience=knownValue(r,'audience_kind');if(audience!=='public'&&!(audience==='character'&&ids.has(knownValue(r,'audience_entity_ref'))))continue;
  if(Object.hasOwn(v,'value_state')&&!['known','AUTO'].includes(knownValue(r,'value_state')))continue;
  if(knownValue(r,'decision')==='deny')denials.add(v.owner_row_uuid);else if(knownValue(r,'decision')==='allow'&&!v.condition_ref&&!['unknown','unset'].includes(r.states.condition_ref))grants.add(v.owner_row_uuid);
 }
 const terms=query.split(/[\s/,，；;]+/).filter(Boolean),selected=new Map();
 for(const [id,r]of Object.entries(state.tables?.T_SYS_SOURCE_FRAGMENTS??{})){
  const v=r.values;if(!grants.has(id)||denials.has(id)||!evidence.has(v.source_locator)||!inKnowledgeScope(state,'T_SYS_SOURCE_FRAGMENTS',id,scope))continue;
  const at=v.source_locator.lastIndexOf('#'),sourceKey=v.source_locator.slice(0,at),source=state.runtime.sources?.[sourceKey];
  if(at<0||v.source_locator.slice(at+1)!==v.paragraph_id)fail('SOURCE_INTEGRITY','原文定位与段号不一致',{source_key:sourceKey,paragraph:v.paragraph_id});
  if(!source||scope.branch_ref&&source.branch!==scope.branch_ref)continue;
  const fragment=source.fragments?.find(f=>f.paragraph_id===v.paragraph_id);if(!fragment)fail('SOURCE_INTEGRITY','已授权段落缺少原文',{source_key:sourceKey,paragraph:v.paragraph_id});
  if(source.entry_id!==v.entry_id||source.revision!==v.revision||source.body_sha256!==v.entry_hash||sha256(source.body_raw)!==source.body_sha256||sha256(fragment.raw_block)!==fragment.sha256||fragment.raw_block!==v.chunk_text||fragment.sha256!==v.chunk_hash)fail('SOURCE_INTEGRITY','已授权原文或段落校验不一致',{source_key:sourceKey,paragraph:v.paragraph_id});
  const hits=terms.filter(t=>fragment.raw_block.includes(t));if(terms.length&&!hits.length)continue;
  if(!selected.has(sourceKey))selected.set(sourceKey,{source_key:sourceKey,entry_id:source.entry_id,revision:source.revision,body_sha256:source.body_sha256,matched_terms:[],fragments:[]});
  const match=selected.get(sourceKey);match.matched_terms.push(...hits);match.fragments.push(clone(fragment));
 }
 return [...selected.values()].map(hit=>({...hit,matched_terms:[...new Set(hit.matched_terms)],fragments:hit.fragments.sort((a,b)=>a.chunk_index-b.chunk_index)}));
}

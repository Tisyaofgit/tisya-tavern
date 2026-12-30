import {dossierFields} from './dossier-routing.mjs';
import {xmlSection} from './prompt-sections.mjs';
import {matrixRecordVisible} from './prompt-boundary.mjs';
import {COGNITION_PHASE,cognitionPhase,inKnowledgeScope} from './character-knowledge.mjs';
import {agendaOwner,agendaTaskOpen} from './character-agenda.mjs';
import {WORLDLINE_TABLE,WORLDLINE_RECORD} from './worldline-config.mjs';

export const tagNames={
 rule_material:'RuleMaterial', world_context:'WorldContext', faction_context:'FactionContext',
 asset_context:'AssetContext', location_context:'SceneAndSpace', current_state:'CurrentState',
 offstage_state:'OffstageState', pending_tasks:'PendingTasks', player_archive:'PlayerArchive',
 persona_extensions:'HoldingsAndInventory', card_extensions:'CardExtensions', cardflow:'Cardflow',
 display_material:'OutputMarkupProtocol', cast_registry:'CastRegistry', focus_entities:'FocusCast',
 present_entities:'PresentCast', character_archives:'CharacterDossier', habit_anchors:'HabitAnchors',
 knowledge_material:'KnowledgeLedger', secret_material:'DisclosedMaterial', memory_archive:'TimelineSpine',
 memory_summary:'StageSummary', memory_excerpt:'RecalledOriginal', event_context:'EventContext',
 calculation_result:'CalculationResult', task_material:'TaskMaterial'
};

export function narrativeSection(slot,text){
 const tag=tagNames[slot.replace(/^tisya_material_/,'')];
 return tag&&text?xmlSection(tag,text,{escaped:true}):text;
}

export const materialKnown=(row,key)=>['known','derived'].includes(row?.states?.[key]);
const known=(row,key)=>materialKnown(row,key)?row.values[key]:undefined;
const nameOf=row=>['name','title','label','instance_name'].map(key=>known(row,key)).find(value=>typeof value==='string'&&value.trim());
const D='T_CHAR_DOSSIER', E='T_SYS_ENTITIES', H='T_DYN_HOLDINGS_INVENTORY', S='T_DYN_ENTITY_STATE';

const directSlots={
 T_STATIC_WORLD_RULES:'rule_material', T_STATIC_CONSTANTS:'rule_material',
 T_TYPE_ARCHETYPES:'world_context', T_TYPE_ATTRIBUTES:'world_context', T_TYPE_SHARED_POOLS:'world_context',
 T_DYN_SCENE_SPACE:'location_context', T_DYN_SCENE_PARTICIPANTS:'current_state', T_DYN_COMMUNICATIONS:'current_state',
 T_DYN_ACTIVITIES_LIFELINES:'offstage_state', T_DYN_ACTIVITY_RESOURCES:'offstage_state',
 T_DYN_LIFELINE_NODES:'offstage_state', T_SYS_OFFSTAGE_ADVANCES:'offstage_state',
 T_DYN_PACTS:'pending_tasks', T_DYN_CLUES:'pending_tasks', T_DYN_TIMERS:'pending_tasks', X_QUEST_RULES:'pending_tasks',
 T_DYN_EVENT_LINKS:'event_context', T_DYN_EVENT_PARTICIPANTS:'event_context',
 T_SYS_TIME_ANCHORS:'event_context', T_DYN_STAGE_SUMMARIES:'memory_summary',
 T_CHAR_SECRETS:'secret_material', T_PREF_CHAR_FILTER:'focus_entities',
 T_DYN_MESSAGE_CONTENT:'current_state', T_DYN_EXTENSION_BLOCKS:'current_state',
 T_DYN_EXTENSION_ITEMS:'current_state', T_SYS_HOST_AND_MEDIA:'card_extensions'
};

const visibleClueFields=new Set(['name','shown_content','revealed_content','stage','visibility','advance_cond','appearance_anchor','object_ref']);
const knownSecretFields=new Set(['name','char_ref','fact_proposition','observable_clues']);
const visibleOffstageFields=new Set(['name','subject_ref','status','location_ref','actual_progress','confirmed_results','continuation_candidates','blocked_dependencies','visible_timing','contact_channel','progress_value','next_step','obstacles','goal','action','advanced_to']);

function originDossier(state,id,row,scope){
 const link=known(row,'origin_record_ref');
 if(!link&&!Object.hasOwn(row.states??{},'origin_record_ref'))return matrixRecordVisible(state,D,id,scope)?id:null;
 const ref=state.tables.M_FIELD_REFERENCES?.[link];
 if(known(ref,'owner_table')!==E||known(ref,'owner_row_uuid')!==id||known(ref,'owner_field')!=='origin_record_ref'||known(ref,'target_table')!==D)return null;
 const target=known(ref,'target_row_uuid');
 return matrixRecordVisible(state,'M_FIELD_REFERENCES',link,scope)&&matrixRecordVisible(state,D,target,scope)?target:null;
}

// The cast and the material macros must agree on the same current scene.
export function currentSceneId(state,scope,meta){
 if(scope.scene_ref!=null)return scope.scene_ref;
 const table='T_DYN_SCENE_SPACE',ids=Object.keys(state.tables[table]??{});
 return ids.findLast(id=>matrixRecordVisible(state,table,id,scope,meta));
}

export function narrativeRoster(state,scope,meta){
 const visible=(table,id)=>matrixRecordVisible(state,table,id,scope,meta);
 const list=table=>Object.entries(state.tables[table]??{}).filter(([id])=>visible(table,id));
 const people=new Map(),dossiers=list(D);
 const scene=currentSceneId(state,scope,meta);
 const presence=new Map(),place=known(state.tables.T_DYN_SCENE_SPACE?.[scene],'place_ref');
 const isHere=id=>{const seen=new Set();while(id&&!seen.has(id)&&visible('T_STATIC_PLACES',id)){
  if(id===place)return true;
  seen.add(id);id=known(state.tables.T_STATIC_PLACES[id],'parent_place_ref');
 }return false;};
 if(place)for(const [,row] of list(S)){
  const id=known(row,'entity_id');
  if(id&&isHere(known(row,'location_ref')))presence.set(id,'在场次要');
 }
 for(const [,row] of list('T_DYN_SCENE_PARTICIPANTS')){
  const entity=known(row,'entity_ref'),level=known(row,'focus_level');
  if(entity&&(!known(row,'scene_ref')||known(row,'scene_ref')===scene))presence.set(entity,level??'在场次要');
 }
 const player=scope.playerBinding?.database?scope.playerBinding:null;
 const worldline=visible(WORLDLINE_TABLE,WORLDLINE_RECORD)?state.tables[WORLDLINE_TABLE][WORLDLINE_RECORD]:null;
 let configured=known(worldline,'focus_character_refs')??[];
 if(typeof configured==='string'){try{configured=JSON.parse(configured);}catch{configured=[];}}
 if(!Array.isArray(configured))configured=[];
 const focused=new Set([known(worldline,'interaction_target_ref'),...configured,...(Array.isArray(scope.focus_character_refs)?scope.focus_character_refs:[])].filter(Boolean));
 for(const [id,row] of list(E)){
  const dossier=originDossier(state,id,row,scope),kind=known(row,'kind');
  if(dossier||/^(?:character|person|npc|player|角色|人物|主控)$/iu.test(kind??'')){
   const name=nameOf(state.tables[D]?.[dossier])??nameOf(row);
   if(name)people.set(id,{id,dossier,name,level:(id===player?.entityId||dossier&&dossier===player?.dossierId)?'主控':presence.get(id)??'离场索引'});
  }
 }
 const linked=new Set([...people.values()].map(person=>person.dossier));
 for(const [id,row] of dossiers){
  const name=nameOf(row);
  if(name&&!linked.has(id))people.set(id,{id,dossier:id,name,level:id===player?.dossierId?'主控':presence.get(id)??(!scene&&people.size===0&&dossiers.length===1?'在场焦点':'离场索引')});
 }
 const focusOrder=[...presence].filter(([,v])=>v==='在场焦点').map(([id])=>id);
 return {scene,people,player,focused,watchlist:new Set([...configured,...(Array.isArray(scope.focus_character_refs)?scope.focus_character_refs:[])]),focusOrder,target:known(worldline,'interaction_target_ref')};
}

function configuredFocus(roster,person){
 return person&&[person.id,person.dossier].some(ref=>roster.watchlist?.has(ref));
}

function subset(values,allowed){
 return Object.fromEntries(Object.entries(values).filter(([key])=>allowed.has(key)));
}

export function routeNarrativeRecord(row,defaultSlot,state,scope,roster){
 const {table_id:table,record_id:id,values}=row;
 const {people,player,scene}=roster;
 const result=(slot,fields=values,group=null)=>({slot:'tisya_material_'+slot,row:{...row,values:fields,group}});
 const byDossier=dossier=>roster.byIdentity?roster.byIdentity.get(dossier):[...people.values()].find(person=>person.dossier===dossier);
 const byIdentity=identity=>people.get(identity)??byDossier(identity);
 if(table==='T_DYN_TASKS'){
  const record=state.tables[table]?.[id],owner=agendaOwner(record);
  if(owner){
   const person=byIdentity(owner);
   if(person){
    if(!values.status||record.values.responsible_ref&&!values.responsible_ref||!agendaTaskOpen(record))return null;
    if(person.level==='离场索引'&&!roster.focused?.has(person.id)&&!roster.focused?.has(person.dossier))return null;
    const fields={...values};delete fields.responsible_ref;
    return result('pending_tasks',fields,person.id);
   }
   const kind=state.tables.T_SYS_ENTITIES?.[owner]?.values?.kind;
   if(!/^(?:organization|organisation|faction|组织|势力|阵营)$/iu.test(kind??''))return null;
  }
 }
 if(table===E){
  if(people.has(id)||/^(?:unclassified|unspecified|unknown|未指定|未分类|待明确)$/iu.test(values.kind??'')||!values.kind)return null;
  return result(/^(?:location|place|space|地点|空间)$/iu.test(values.kind)?'location_context':'asset_context');
 }
 if(table===D){
  const person=byDossier(id),actor=person?.level;
  if(!person||!values.name)return null;
  const depth=person.depth??(actor==='主控'||actor==='在场焦点'||configuredFocus(roster,person)?4:actor==='在场次要'?3:1);
  const slot=actor==='主控'?'player_archive':depth===4?'character_archives':depth===3?'present_entities':'cast_registry';
  return result(slot,dossierFields(values,depth),id);
  return null;
 }
 if(table==='T_CHAR_ANCHORS'||table==='T_CHAR_HABITS'||table==='T_PREF_CHAR_FILTER'){
  const dossier=values.char_ref??values.target_char_id,actor=byIdentity(dossier);
  if(actor?.depth<3)return null;
  if(table==='T_CHAR_HABITS'&&actor?.depth>=3)return result('habit_anchors',values,actor.dossier??actor.id);
  if(actor?.level==='主控')return result('player_archive',values,actor.dossier??actor.id);
  if(actor?.depth===4)return result(table==='T_CHAR_ANCHORS'?'character_archives':'focus_entities',values,actor.dossier??actor.id);
  return null;
 }
 if(table.startsWith('T_CHAR_')&&table!=='T_CHAR_SECRETS'){
  const actor=byIdentity(values.char_ref??values.subject_ref);
  if(actor?.depth===4||actor?.depth===3&&['T_CHAR_SKILLS','T_CHAR_MEASURES','T_CHAR_TYPE_BINDINGS'].includes(table))return result(actor.level==='主控'?'player_archive':actor.depth===3?'present_entities':'character_archives',values,actor.dossier??actor.id);
  return null;
 }
 if(table===S){
  const actor=byIdentity(values.entity_id);
  const fields={...values};
  if(!actor||actor.depth<4||!['主控','在场焦点'].includes(actor.level)||!values.thought_authorization||['?','!','∅','—'].includes(values.thought_authorization)||scope.subject_ref&&![actor.id,actor.dossier].includes(scope.subject_ref))delete fields.inner_thought;
  delete fields.thought_authorization;
  return result('current_state',fields);
 }
 if(table==='T_DYN_SCENE_PARTICIPANTS'){
  if(values.focus_level==='离场索引'||values.scene_ref&&values.scene_ref!==scene)return null;
  const stored=state.tables[table]?.[id],fields={...values};
  const details=Object.keys(fields).filter(key=>!['entity_ref','scene_ref','focus_level'].includes(key)&&known(stored,key));
  // Presence and focus already live in the roster. Inject a participant row
  // only when it contributes actual spatial or sensory detail.
  if(!details.length)return null;
  delete fields.scene_ref;delete fields.focus_level;
  return result('current_state',fields);
 }
 if(table===H){
  if(Object.hasOwn(values,'holding_end')&&!['?','!','∅','—'].includes(values.holding_end)&&values.holding_end!==null&&values.holding_end!=='')return null;
  const matchesPlayer=key=>{
   const record=state.tables[table]?.[id],value=known(record,key);
   const ids=Array.isArray(value)?value:[value];
   return !!player&&ids.some(ref=>{
    if(ref===player.entityId||ref===player.dossierId)return true;
    const child=state.tables.M_LIST_VALUES?.[ref];
    return known(child,'owner_row_uuid')===id&&known(child,'owner_field')===key&&
     [player.entityId,player.dossierId].includes(known(child,'target_row_uuid'))&&
     matrixRecordVisible(state,'M_LIST_VALUES',ref,scope);
   });
  };
  return result(matchesPlayer('owner_ref')||matchesPlayer('holder_ref')?'persona_extensions':'current_state');
 }
 if(table==='T_DYN_CURRENCY_BALANCES'&&player&&[player.entityId,player.dossierId].includes(values.owner_ref))return result('persona_extensions');
 if(table==='T_DYN_SCENE_SPACE'&&scene&&id!==scene)return null;
 if(table==='T_DYN_CLUES')return !['已兑现','失效'].includes(values.stage)&&values.visibility==='全体公开'?result('pending_tasks',subset(values,visibleClueFields)):null;
 if(table==='T_CHAR_SECRETS')return values.lock_level==='L1'?result('secret_material',subset(values,knownSecretFields)):null;
 if(directSlots[table]==='offstage_state')return result('offstage_state',subset(values,visibleOffstageFields));
 if(table==='T_SYS_GENESIS_WORKBENCH'||table==='T_CORE_ADAPTATION'||table==='T_CORE_WORLD_MAPPINGS')return null;
 if(table==='T_DYN_COGNITION'){
  const actor=byIdentity(values.subject_ref),phase=cognitionPhase(state.tables[table]?.[id]);
  if(phase===COGNITION_PHASE.RETAINED)return result('offstage_state',values,actor?.dossier??actor?.id??null);
  if(!actor||!['主控','在场焦点'].includes(actor.level))return null;
  return result('knowledge_material',values,actor.dossier??actor.id);
 }
 if(table==='T_DYN_EVENTS'){
  // Plot bookkeeping belongs to the planning request, not to the cast.
  const {plot_lines,arc_nodes,...memory}=values;
  return result('memory_archive',memory);
 }
 return result(directSlots[table]??defaultSlot);
}

export function castIndex(roster,code=()=>null){
 const groups=new Map();
 for(const {name,level,dossier,id} of roster.people.values()){
  // Detailed player/focus/minor slots already name these actors. The registry
  // only supplies identities that would otherwise have no injected presence.
  if(level!=='离场索引'||roster.defined?.has(dossier))continue;
  const names=groups.get(level)??[];const number=(dossier&&code('T_CHAR_DOSSIER',dossier))||code('T_SYS_ENTITIES',id);names.push((number?'【'+number+'】':'')+name);groups.set(level,names);
 }
 return [...groups].map(([level,names])=>level+'：'+names.join('、'));
}

export function calculationMaterial(state,scope){
 const rows=Object.entries(state.tables.T_SYS_SETTLEMENTS??{}).filter(([id,row])=>
  inKnowledgeScope(state,'T_SYS_SETTLEMENTS',id,scope)&&['成功','已应用'].includes(known(row,'status'))&&
  (!scope.turn_ref||known(row,'turn_id')===scope.turn_ref));
 return rows.map(([,row])=>[known(row,'name'),known(row,'status'),known(row,'narrative_mandate')]
  .filter(value=>typeof value==='string'&&value.trim()).join('｜'));
}

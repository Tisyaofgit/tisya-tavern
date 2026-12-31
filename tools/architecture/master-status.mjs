// Offline probes. Only public field names cross the boundary. A status control
// or a JSON property in a person's panel never creates a writable table column.
import {isDeepStrictEqual as equal} from 'node:util';
import catalog from '../../engine/catalog.json' with {type:'json'};
import {HEART_WORLD,heartId,heartSchema,heartScope} from '../../engine/heart-store.mjs';
import {fateGroups} from '../../engine/fate-turn.mjs';
import {normalizeJourneyStatusProfile,projectJourneyStatus} from '../../engine/journey-status.mjs';
import {blankChapter} from '../../status/chapters.js';
import {newPage} from '../../status/folio-state.js';

function heartKeys(){
 const schema=heartSchema(HEART_WORLD);
 if(!schema.program_owned||!schema.prompt_omit)throw Error('MASTER_HEART_SCHEMA');
 const state={
  schema:{T_CHAR_DOSSIER:catalog.tables.find(t=>t.id==='T_CHAR_DOSSIER'),[HEART_WORLD]:schema},
  tables:{T_CHAR_DOSSIER:{a:{values:{name:'A'}},b:{values:{name:'B'}}}}
 };
 const {key,people}=heartScope({state});
 const [o,d]=people.map(p=>p.id),fid='f005',c='';
 if(!o||!d||o===d)throw Error('MASTER_HEART_SCOPE');
 const row={id:[fid,o,d,c].join('.'),fid,o,d,c,on:true,use:'续填',value:'',hist:[],lock:false,alias:'alias',guide:'guide'};
 // Count only accesses by the live consumer, not the synthetic input shape.
 const reads=new Set();
 const item=new Proxy(row,{get(target,k){
  if(Object.hasOwn(target,k))reads.add(k);
  return target[k];
 }});
 const payload={version:1,cast:true,items:[item]};
 state.tables[HEART_WORLD]={[heartId(key,'heart',o)]:{values:{scope_key:key,panel:'heart',payload}}};
 const [open]=fateGroups(state);
 if(open?.kind!=='heart'||open.fill.length!==1||open.fill[0].name!==row.alias||
    !open.fill[0].hint.includes(row.guide))throw Error('MASTER_HEART_OPEN');
 row.value='0';
 row.lock=true;
 const [locked]=fateGroups(state);
 if(!locked||locked.fill.length||!locked.lines.some(s=>s.endsWith('0')))throw Error('MASTER_HEART_LOCK');
 row.use='内页';
 if(fateGroups(state).length)throw Error('MASTER_HEART_PRIVATE');
 return [...reads];
}

function editorKeys(){
 const field={id:'gauge',label:'读数',source:'role',entity_ref:'actor',table:'T_DYN_GLOBAL_GAUGES',
  field:'value',type:'progress',unit:'格',min:0,max:10,visible_if:'show',empty:'未填'};
 const profile=f=>({id:'audit',sections:[{id:'probe',title:'预览',fields:[f]}]});
 let rejected=false;
 try{normalizeJourneyStatusProfile(profile({...field,unregistered:true}));}
 catch(error){rejected=error.code==='JOURNEY_PROFILE';}
 const normalized=normalizeJourneyStatusProfile(profile(field));
 if(!rejected||!equal(normalized.sections[0].fields[0],field))throw Error('MASTER_STATUS_PROFILE');
 const state={tables:{
  T_SYS_ENTITIES:{actor:{values:{origin_record_ref:'ref'}}},
  M_FIELD_REFERENCES:{ref:{values:{target_table:field.table,target_row_uuid:'row'}}},
  [field.table]:{row:{values:{value:0}}}
 }};
 const project=conditionStates=>projectJourneyStatus(state,{role_rules:[]},normalized,{conditionStates});
 // A retained property such as empty is a permitted configuration attribute,
 // not proof that the UI displays placeholder text or that a value was saved.
 if(!project({}).empty||!equal(project({show:'matched'}).sections[0]?.fields,[{...field,value:0}]))
  throw Error('MASTER_STATUS_PROJECTION');
 return Object.keys(normalized.sections[0].fields[0]);
}

export function statusEvidence(){
 try{
  // Chapters keep log[].origin. Evidence on the enclosing page belongs to
  // that page alone. Do not promote it to 命途.章控.evidence.
  const chapter=blankChapter();
  if(Object.hasOwn(chapter,'evidence')||!Array.isArray(chapter.log)||!Object.hasOwn(newPage(0),'evidence'))
   throw Error('MASTER_CHAPTER_SCOPE');
  return [
   ...heartKeys().map(key=>({tag:'心事',table:'实例',key,kind:'instance',source:'engine/fate-turn.mjs',via:'fateGroups'})),
   ...editorKeys().map(key=>({tag:'此刻',table:'自建',key,kind:'editor',source:'engine/journey-status.mjs',via:'normalizeJourneyStatusProfile'}))
  ];
 }catch(error){
  const codes=['MASTER_HEART_SCHEMA','MASTER_HEART_SCOPE','MASTER_HEART_OPEN','MASTER_HEART_LOCK',
   'MASTER_HEART_PRIVATE','MASTER_STATUS_PROFILE','MASTER_STATUS_PROJECTION','MASTER_CHAPTER_SCOPE'];
  throw Error(codes.includes(error?.message)?error.message:'MASTER_STATUS_PROBE');
 }
}

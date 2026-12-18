import {matrixFieldVisible,matrixRecordVisible} from './prompt-boundary.mjs';
import {physiologySlotEnabled,worldPhysiologyGates} from './physiology-features.mjs';

export const agendaValue=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined;
export const agendaOwner=row=>agendaValue(row,'responsible_ref')??row?.metadata?.offstage_dossier_ref;
const openStatus=status=>['发布','接受','进行'].includes(status);
export const agendaTaskOpen=row=>openStatus(agendaValue(row,'status'));

export function indexCharacterAgenda(state,scope={...state.runtime?.scope,audience:'author'}){
 const groups=new Map(),gates=worldPhysiologyGates(state);
 const metadata=new Map(Object.values(state.tables.X_RECORD_META??{}).map(row=>[row.values.table_id+'#'+row.values.record_id,row.values]));
 const rows=table=>Object.entries(state.tables[table]??{}).filter(([id])=>matrixRecordVisible(state,table,id,scope,metadata));
 const field=(table,id,row,key)=>matrixFieldVisible(state.schema[table]?.fields.find(f=>f.key===key),row,scope,table,state,id)?agendaValue(row,key):undefined;
 const group=owner=>{
  if(!groups.has(owner))groups.set(owner,{pending:[],daily:[]});
  return groups.get(owner);
 };
 const activeByTask=new Map();
 for(const [id,row] of rows('T_DYN_ACTIVITIES_LIFELINES')){
  const status=field('T_DYN_ACTIVITIES_LIFELINES',id,row,'status'),clock=field('T_DYN_ACTIVITIES_LIFELINES',id,row,status==='完成'?'advanced_to':'expected_end');
  const timeRecord=state.tables.M_WORLD_TIME?.[clock],timeVisible=timeRecord&&matrixRecordVisible(state,'M_WORLD_TIME',clock,scope,metadata);
  const activity={id,status,time:timeVisible?field('M_WORLD_TIME',clock,timeRecord,'original_text'):null};
  const run=row.metadata?.offstage_run;
  if(status&&timeVisible&&Number.isFinite(run?.minutes)){
   activity.minutes=run.minutes;
   if(status==='进行')activity.remaining=Math.max(0,run.minutes-run.worked);
  }
  const task=field('T_DYN_ACTIVITIES_LIFELINES',id,row,'task_ref');
  if(task&&activity.status)activeByTask.set(task,activity);
 }
 for(const [id,row] of rows('T_DYN_TASKS')){
  if(!physiologySlotEnabled(gates,row.metadata?.offstage_slot_key))continue;
  const owner=field('T_DYN_TASKS',id,row,'responsible_ref')??(!agendaValue(row,'responsible_ref')?row.metadata?.offstage_dossier_ref:undefined);
  const name=field('T_DYN_TASKS',id,row,'name'),status=field('T_DYN_TASKS',id,row,'status');
  if(!owner||!name||!status)continue;
  const category=field('T_DYN_TASKS',id,row,'category'),activity=activeByTask.get(id);
  const daily=category==='日常'||row.metadata?.offstage_routine===true;
  if(daily)group(owner).daily.push({id,name,status,activity});
  else if(agendaTaskOpen(row))group(owner).pending.push({id,name,status});
 }
 return groups;
}

export function agendaForCharacter(groups,entity,dossier){
 const current=groups.get(entity),legacy=entity===dossier?null:groups.get(dossier);
 const daily=[...current?.daily??[],...legacy?.daily??[]];
 const underway=daily.filter(item=>openStatus(item.status));
 const recent=daily.filter(item=>!openStatus(item.status)).slice(-12).reverse();
 return {pending:[...current?.pending??[],...legacy?.pending??[]],daily:[...underway,...recent]};
}

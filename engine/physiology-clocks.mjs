import {matrixRecordVisible} from './prompt-boundary.mjs';
import {PHYSIOLOGY_GATES,physiologyGateEnabled} from './physiology-features.mjs';

export const PHYSIOLOGY_CLOCK_FIELDS=Object.freeze({
 T_TYPE_ARCHETYPES:[{key:'reproductive_clock_profile',label:'种族生理时钟配置',type:'OBJECT',prompt_omit:true}],
 T_CHAR_PHYSIOLOGY:[
  {key:'physiology_clock_overrides',label:'个体生理时钟覆盖',type:'OBJECT',prompt_omit:true},
  {key:'physiology_clocks',label:'个体生理时钟状态',type:'OBJECT',read_only:true,prompt_omit:true}
 ]
});

const known=(row,key)=>['known','derived'].includes(row?.states?.[key])?row.values[key]:undefined;
const minutes=value=>Number.isSafeInteger(value)&&value>=0;

export function advancePhysiologyClockState(clocks,profile,elapsed,gates){
 if(!clocks||!minutes(elapsed)||elapsed===0)return clocks;
 let next=clocks;
 const update=(key,value)=>{if(next[key]!==value)next={...next,[key]:value};};
 if(physiologyGateEnabled(gates,PHYSIOLOGY_GATES.refractory)&&minutes(clocks.refractory_minutes_left)){
  update('refractory_minutes_left',Math.max(0,clocks.refractory_minutes_left-elapsed));
 }
 const pregnancy=clocks.gestation, gestationActive=pregnancy?.status==='gestating'||pregnancy?.status==='due';
 if(physiologyGateEnabled(gates,PHYSIOLOGY_GATES.breeding)&&pregnancy?.status==='gestating'&&minutes(pregnancy.progress_minutes)&&minutes(pregnancy.duration_minutes)&&pregnancy.duration_minutes>0){
  const progress=Math.min(pregnancy.duration_minutes,pregnancy.progress_minutes+elapsed);
  update('gestation',{...pregnancy,progress_minutes:progress,status:progress===pregnancy.duration_minutes?'due':'gestating'});
 }
 const cycle=clocks.cycle,period=profile?.cycle?.period_minutes;
 if(!gestationActive&&physiologyGateEnabled(gates,PHYSIOLOGY_GATES.cycle)&&cycle?.active===true&&minutes(period)&&period>0&&minutes(cycle.position_minutes)&&minutes(cycle.occurrence)){
  const total=cycle.position_minutes+elapsed;
  update('cycle',{...cycle,position_minutes:total%period,occurrence:cycle.occurrence+Math.floor(total/period)});
 }
 return next;
}

export function advancePhysiologyClocks(engine,elapsed,gates){
 const summary={clock_records_changed:0};
 if(![PHYSIOLOGY_GATES.cycle,PHYSIOLOGY_GATES.breeding,PHYSIOLOGY_GATES.refractory].some(key=>physiologyGateEnabled(gates,key)))return summary;
 const scope={...engine.data.runtime.scope,audience:'author'},table='T_CHAR_PHYSIOLOGY',types='T_TYPE_ARCHETYPES';
 const metadata=new Map(Object.values(engine.rows('X_RECORD_META')).map(row=>[row.values.table_id+'#'+row.values.record_id,row.values]));
 for(const [id,row]of Object.entries(engine.rows(table))){
  const current=known(row,'physiology_clocks');
  if(!current||!matrixRecordVisible(engine.data,table,id,scope,metadata))continue;
  const dossier=known(row,'char_ref');
  if(!dossier||!matrixRecordVisible(engine.data,'T_CHAR_DOSSIER',dossier,scope,metadata))continue;
  const base=known(row,'type_baseline_ref')??known(engine.rows('T_CHAR_DOSSIER')[dossier],'species_archetype_ref');
  const template=base&&matrixRecordVisible(engine.data,types,base,scope,metadata)?known(engine.rows(types)[base],'reproductive_clock_profile'):null;
  const overrides=known(row,'physiology_clock_overrides'),profile={...template,...overrides};
  const next=advancePhysiologyClockState(current,profile,elapsed,gates);
  if(current===next)continue;
  engine.set([table,id,'physiology_clocks',[]],next);
  summary.clock_records_changed++;
 }
 return summary;
}

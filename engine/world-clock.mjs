import {clone,digest,fail} from './common.mjs';
import {WorldClock} from './math.mjs';
// M_CALENDAR_* own units/rules. X_WORLD_CLOCKS owns only the selected position.
export function worldClockConfiguration(state,recordId){
 const row=state.tables?.X_WORLD_CLOCKS?.[recordId];if(!row)fail('MISSING_CALENDAR','请先选择世界时钟');const values=clone(row.values),world=values.world_ref,selected=state.tables?.T_STATIC_WORLDS?.[world]?.values?.calendar_id;
 const definitions=Object.entries(state.tables?.M_CALENDAR_RULES??{}).filter(([id,r])=>selected?id===selected:r.values.world_ref===world);
 if(!definitions.length){const {row_uuid,name,world_ref,...legacy}=values;return legacy;}
 if(definitions.length!==1)fail('CALENDAR_BINDING','此世界有多个历法定义，须明确当前历法');
 const [id,rowDef]=definitions[0],d=rowDef.values,mode={FIXED:'MONTH_FIXED',MONTH_TABLE:'MONTH_TABLE',SEASON_FIXED:'SEASON_FIXED'}[d.mode];if(!mode)fail('CALENDAR_MODE','表单历法模式尚未填写');
 for(const key of ['hours_per_day','minutes_per_hour'])if(!Number.isSafeInteger(d[key])||d[key]<=0)fail('CALENDAR_UNIT','表单历法单位尚未完整配置',{field:key});
 const c={mode,year:values.year,day:values.day,hour:values.hour,minute:values.minute,day_hours:d.hours_per_day,hour_minutes:d.minutes_per_hour};
 if(mode==='SEASON_FIXED'){c.season=values.season;c.seasons_per_year=d.seasons_per_year;c.days_per_season=d.days_per_season;if(![c.seasons_per_year,c.days_per_season].every(x=>Number.isSafeInteger(x)&&x>0))fail('CALENDAR_UNIT','季节历法缺少季数或每季天数');}
 else {c.month=values.month;if(mode==='MONTH_FIXED'){c.months_per_year=d.months_per_year;c.days_per_month=d.days_per_month;if(![c.months_per_year,c.days_per_month].every(x=>Number.isSafeInteger(x)&&x>0))fail('CALENDAR_UNIT','固定月历缺少每年月份数或每月天数');}else{
  const months=Object.values(state.tables.M_CALENDAR_MONTHS??{}).map(r=>r.values).filter(r=>r.calendar_ref===id).sort((a,b)=>a.month-b.month);if(!months.length||months.some((m,i)=>m.month!==i+1||!Number.isSafeInteger(m.days)||m.days<=0))fail('CALENDAR_MONTHS','月份长度表不完整');c.month_lengths=months.map(x=>x.days);
  const exceptions=Object.values(state.tables.M_CALENDAR_EXCEPTIONS??{}).map(r=>r.values).filter(r=>r.calendar_ref===id);
  if(!exceptions.length)c.leap_rule='NONE';else if(exceptions.length===2&&exceptions.some(x=>x.cycle_years===4&&(x.remainder??0)===0&&x.except_cycle_years===100&&x.month===2&&x.extra_days===1)&&exceptions.some(x=>x.cycle_years===400&&(x.remainder??0)===0&&!x.except_cycle_years&&x.month===2&&x.extra_days===1))c.leap_rule='GREGORIAN';else fail('CALENDAR_EXCEPTION_UNSUPPORTED','此历法例外规则尚不能无损结算；保留原定义，未当成公历');
 }}
 if(d.ticks_per_minute!=null){if(!Number.isSafeInteger(d.ticks_per_minute)||d.ticks_per_minute<=0)fail('TIME_PRECISION','历法刻度无效');if(d.ticks_per_minute>1)fail('TIME_PRECISION','当前结算精度为世界分钟，不能舍去更细刻度');c.tick_minutes=1;}
 return c;
}

// Project only the selected Matrix clock and its calendar. A masked field
// must not turn into a default date, and a second clock must not be guessed.
export function worldMinute(access){
 const {source:state,filter}=access,rows=state.tables??{};
 const clocks=rows.X_WORLD_CLOCKS??{},ids=Object.keys(clocks);
 const id=state.runtime?.calendar_record_id??(ids.length===1?ids[0]:null);
 if(!id||!Object.hasOwn(clocks,id))return null;
 const tables={};
 // Resolve links through the same projection as the clock itself. A
 // missing permission is not evidence that a calendar has no leap days.
 function project(table,key,fields){
  const row=rows[table][key],visible=filter(table,key,row);
  if(!visible)fail('CALENDAR_BINDING','世界时间暂不可读。');
  const sheet=tables[table]??=Object.create(null);
  const {values}=sheet[key]??={values:{}};
  for(const k of fields){
   const present=Object.hasOwn(row.values,k),status=row.states?.[k];
   if(present&&!Object.hasOwn(visible.values,k))fail('CALENDAR_BINDING','世界时间暂不可读。');
   if(['calendar_id','ticks_per_minute'].includes(k)&&['unset','cleared'].includes(status)&&
    (!present||visible.values[k]==null))continue;
   if(status&&!['known','derived'].includes(status))fail('CALENDAR_BINDING','世界时间暂不可读。');
   if(present)values[k]=visible.values[k];
  }
  return values;
 }
 function related(table,field,owner){
  return Object.keys(rows[table]??{}).filter(key=>project(table,key,[field])[field]===owner);
 }
 try{
  const {world_ref:world}=project('X_WORLD_CLOCKS',id,['world_ref','year','day','hour','minute']);
  if(!world||!Object.hasOwn(rows.T_STATIC_WORLDS??{},world))return null;
  const chosen=project('T_STATIC_WORLDS',world,['calendar_id']).calendar_id;
  const definitions=chosen?[chosen]:related('M_CALENDAR_RULES','world_ref',world);
  if(definitions.length!==1||!Object.hasOwn(rows.M_CALENDAR_RULES??{},definitions[0]))return null;
  const calendar=definitions[0];
  const units=project('M_CALENDAR_RULES',calendar,['world_ref','mode','hours_per_day','minutes_per_hour',
   'ticks_per_minute','value_state']);
  if(units.world_ref!==world||units.value_state!=null&&!['known','derived'].includes(units.value_state))return null;
  project('X_WORLD_CLOCKS',id,[units.mode==='SEASON_FIXED'?'season':'month']);
  if(units.mode==='SEASON_FIXED')project('M_CALENDAR_RULES',calendar,['seasons_per_year','days_per_season']);
  if(units.mode==='FIXED')project('M_CALENDAR_RULES',calendar,['months_per_year','days_per_month']);
  if(units.mode==='MONTH_TABLE'){
   for(const table of ['M_CALENDAR_MONTHS','M_CALENDAR_EXCEPTIONS']){
    const fields=table==='M_CALENDAR_MONTHS'?['month','days']:['month','cycle_years','remainder','except_cycle_years','extra_days'];
    for(const key of related(table,'calendar_ref',calendar))project(table,key,fields);
   }
  }
  const configuration=worldClockConfiguration({tables},id);
  const {year,season,month,day,hour,minute,...scale}=configuration;
  if(![year,season??month,day,hour,minute].every(Number.isSafeInteger))return null;
  const now=new WorldClock(configuration).ordinal();
  return Number.isSafeInteger(now)&&now>=0?{now,axis:digest([id,world,calendar,scale])}:null;
 }catch{return null;}
}

import {clone,digest,fail,immutableValue} from './common.mjs';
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

// A field consumes one counter. Other fields may share that counter or
// consume its completed units. No particular date hierarchy is required.
const valid=ok=>{if(!ok)fail('MACRO_CALENDAR','请检查历法字段的来源、依赖、起点、单位和分段。');};
const keys=(x,list)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>list.includes(k));
const identifier=x=>typeof x==='string'&&/^[\p{L}\p{N}_-]{1,64}$/u.test(x)&&!Object.hasOwn(Object.prototype,x);
const count=(s,zero=false)=>{
 valid(typeof s==='string'&&/^(0|[1-9]\d*)$/.test(s)&&Number.isSafeInteger(+s)&&(zero||+s>0));
 return +s;
};
// The provider maps roots to opaque input handles. Consumers choose how
// those handles are bound; the registry never opens a database or a clock.
export function compileCalendarRegistry(fields,provider){
 valid(Array.isArray(fields)&&fields.length<=128&&typeof provider==='function');
 const entries=new Map(),names=new Set(),paths=new Map(),visiting=new Set(),handles=new Map();
 for(const row of immutableValue(fields,'MACRO_CALENDAR')){
  valid(keys(row,['id','name','source','ref','offset','step','parts'])&&identifier(row.id)&&!entries.has(row.id)&&
   identifier(row.name)&&row.name.length<=36&&!names.has(row.name));
  valid(identifier(row.source)&&(!Object.hasOwn(row,'ref')||identifier(row.ref)));
  valid(Object.hasOwn(row,'step')!==Object.hasOwn(row,'parts'));
  names.add(row.name);
  const offset=count(row.offset===undefined?'0':row.offset,true),ends=[],parts=row.parts;
  if(parts!==undefined){
   valid(Array.isArray(parts)&&parts.length>0&&parts.length<=64);
   for(const part of parts){
    valid(keys(part,['label','size'])&&typeof part.label==='string'&&part.label.trim()===part.label&&
     /^[^\p{Cc}<>{}]{1,36}$/u.test(part.label));
    const end=(ends.at(-1)??0)+count(part.size);
    valid(Number.isSafeInteger(end));
    ends.push(end);
   }
  }else ends.push(count(row.step));
  entries.set(row.id,{row,offset,ends,width:ends.at(-1)});
 }
 function visit(id){
  if(paths.has(id))return paths.get(id);
  valid(entries.has(id)&&!visiting.has(id));
  visiting.add(id);
  const {row}=entries.get(id);
  const path=row.source==='field'?[...visit(row.ref),row]:[row];
  if(row.source!=='field'){
   const handle=provider(row.source,row.ref);
   valid(handle!==undefined);
   handles.set(id,handle);
  }
  visiting.delete(id);
  paths.set(id,Object.freeze(path));
  return paths.get(id);
 }
 for(const id of entries.keys())visit(id);
 const root=id=>handles.get(visit(id)[0].id);
 // Inverse mapping gives the exact source boundary, even through unequal
 // subdivisions. Arithmetic is bounded by the precision of the input clock.
 function boundary(id,total){
  valid(Number.isSafeInteger(total)&&total>=0);
  const path=visit(id);
  for(let i=path.length-1;i>=0;i--){
   const {offset,width,ends}=entries.get(path[i].id);
   const index=total%ends.length;
   total=offset+Math.floor(total/ends.length)*width+(index?ends[index-1]:0);
   valid(Number.isSafeInteger(total));
  }
  return total;
 }
 // A projection belongs to one snapshot. The caller owns authorization and
 // reads; changing a caption must not grant a fresh duration.
 function project(read){
  const points=new Map(),inputs=new Map();
  function point(id){
   if(points.has(id))return points.get(id);
   valid(entries.has(id));
   const {row,offset,width,ends}=entries.get(id);
   let upstream;
   if(row.source==='field')upstream=point(row.ref);
   else{
    const m=root(id);
    if(!inputs.has(m))inputs.set(m,read(m));
    upstream=inputs.get(m);
   }
   const at=upstream?.total;
   let result=null;
   if(Number.isSafeInteger(at)&&at>=offset){
    const t=at-offset,round=Math.floor(t/width),within=t%width;
    const index=ends.findIndex(n=>within<n);
    const elapsed=within-(index?ends[index-1]:0);
    const axis=digest([upstream.axis??null,offset,ends]);
    result=Object.freeze({axis,total:round*ends.length+index,elapsed,remaining:ends[index]-within,
     ...(row.parts?{label:row.parts[index].label,index:index+1,cycle:Number.isSafeInteger(round+1)?round+1:null}:{})});
   }
   points.set(id,result);
   return result;
  }
  return point;
 }
 return Object.freeze({root,chain:visit,project,boundary});
}

// Adapter for story definitions. Authoring a field and choosing which of
// its outputs to expose are separate decisions.
export function compileCalendarFields(fields=[],macros=[]){
 valid(Array.isArray(macros));
 const byName=new Map(macros.map(m=>[m.name,m]));
 const registry=compileCalendarRegistry(fields,(source,ref)=>{
  if(source==='world'&&ref===undefined)return null;
  const m=byName.get(ref);
  if(source==='macro'&&m?.mode==='value'&&m.subject==='record')return m;
 });
 for(const m of macros)if(m.mode==='calendar'){
  const row=registry.chain(m.field).at(-1);
  valid(keys(m,['name','mode','field','output'])&&(['total','elapsed','remaining'].includes(m.output)||
   row.parts&&['label','index','cycle'].includes(m.output)));
 }
 return registry;
}

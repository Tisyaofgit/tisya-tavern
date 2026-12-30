// A01-07 day-precision fixture. Only the example calendar and the mapping from
// completed anniversaries to the example's four stage labels belong here.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const unknown=()=>({state:'unknown'})
const known=value=>({state:'known',value,unit:'岁'})
const stages=['幼年期','成长期','成年期','老年期']
const natural=x=>Number.isSafeInteger(x)&&x>=0
function phaseOf(age,thresholds){
 if(!Array.isArray(thresholds)||thresholds.length!==3||
    ![...thresholds].every((v,i)=>natural(v)&&(!i||thresholds[i-1]<v))||age?.unit!=='岁')return null
 const low=age.state==='known'?age.value:age.state==='range'?age.min:null
 const high=age.state==='known'?age.value:age.max
 if(!natural(low)||!natural(high)||low>high)return null
 const phase=n=>stages[thresholds.filter(t=>n>=t).length]
 return phase(low)===phase(high)?phase(low):null
}

export async function calendarFixture(productRoot){
 const runtime=pathToFileURL(resolve(productRoot,'engine/mechanical_runtime.mjs'))
 const {calendarToTick,calendarAddDays,MechanicalError}=await import(runtime)
 const calendar=Object.freeze({calendar_id:'star',mode:'FIXED',epoch_year:1,
  year_numbering:'historical_no_zero',months_per_year:12,days_per_month:30,
  hours_per_day:1,minutes_per_hour:1,ticks_per_minute:1})
 const day=d=>({...d,precision:d?.precision??d?.time_precision??'day'})
 const tick=date=>calendarToTick(calendar,day(date))
 const ordinal=(c,y)=>c.year_numbering==='historical_no_zero'&&y<0?y+1:y
 const nextYear=(c,y)=>c.year_numbering==='historical_no_zero'&&y===-1?1:y+1
 const jan=(c,year)=>({year,[c.mode==='SEASON_FIXED'?'season':'month']:1,day:1,precision:'day'})
 const onDay=(c,d)=>{
  if(!['day','date'].includes(day(d).precision))throw new MechanicalError('TIME_PRECISION','Expected a day')
  return calendarToTick(c,day(d))
 }
 function resolveAge(c,birth,now){
  const undated={age:unknown(),next:null}
  if(!c||!birth||!now||!Number.isSafeInteger(birth.year))return undated
  try{
   const current=onDay(c,now),year=now.year
   const elapsed=ordinal(c,year)-ordinal(c,birth.year)
   if(!Number.isSafeInteger(elapsed))return undated
   const nextStart=()=>jan(c,nextYear(c,year))
   // Year only: preserve uncertainty. The last day of a year can collapse a
   // range; the first day of the following year can widen it again.
   if(birth.month==null&&birth.season==null&&birth.day==null){
    if((birth.precision??birth.time_precision??'year')!=='year')return undated
    const first=onDay(c,{...birth,...jan(c,birth.year)})
    if(current<first)return {age:{state:'unborn'},next:first}
    const following=nextStart(),last=onDay(c,calendarAddDays(c,following,-1))
    if(current===last)return {age:known(elapsed),next:onDay(c,following)}
    if(!elapsed)return {age:unknown(),next:last}
    return {age:{state:'range',min:elapsed-1,max:elapsed,unit:'岁'},next:last}
   }
   const born=onDay(c,birth)
   if(current<born)return {age:{state:'unborn'},next:born}
   // A missing leap-day anniversary has no implied replacement date.
   const anniversary=y=>{
    try{return onDay(c,{...birth,year:y})}
    catch(e){if(e.code==='INVALID_DATE')return null;throw e}
   }
   const due=anniversary(year)
   if(due===null)return {age:unknown(),next:onDay(c,nextStart())}
   if(current<due)return {age:known(elapsed-1),next:due}
   return {age:known(elapsed),next:anniversary(nextYear(c,year))??onDay(c,nextStart())}
  }catch(error){
   if(error instanceof MechanicalError)return undated
   throw error
  }
 }
 const ageAt=(c,birth,now)=>resolveAge(c,birth,now).age
 const nextChange=(c,birth,now)=>resolveAge(c,birth,now).next
 return Object.freeze({calendar,tick,ageAt,phaseOf,nextChange,resolveAge})
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const {calendar:c,tick,ageAt,phaseOf,nextChange,resolveAge}=await calendarFixture(process.argv[2])
 const d=(year,month,day)=>({year,month,day})
 const alpha=[6,18,65],beta=[12,60,240],birth=d(108,4,2),before=d(126,4,1),after=d(126,4,2)
 assert.equal(tick(after)-tick(before),1)
 assert.deepEqual(resolveAge(c,birth,before),{age:known(17),next:tick(after)})
 assert.deepEqual(resolveAge(c,birth,after),{age:known(18),next:tick(d(127,4,2))})
 assert.deepEqual(ageAt(c,birth,birth),known(0))
 assert.deepEqual(resolveAge(c,birth,d(108,4,1)),{age:{state:'unborn'},next:tick(birth)})
 assert.deepEqual(ageAt(c,d(-1,4,2),d(1,4,2)),known(1))
 assert.deepEqual(ageAt({...c,year_numbering:'astronomical'},d(-1,4,2),d(1,4,2)),known(2))
 assert.deepEqual(ageAt(c,null,before),unknown())
 for(const bad of [d(0,1,1),d(108,4,31),{...birth,calendar_ref:'different'},{year:108,month:4},
                   {...birth,value_state:'unknown'},{...birth,precision:'year'}]){
  assert.deepEqual(ageAt(c,bad,before),unknown())
 }
 assert.deepEqual(ageAt(null,birth,before),unknown())
 assert.deepEqual(ageAt(c,{year:108},before),{state:'range',min:17,max:18,unit:'岁'})
 assert.equal(phaseOf(ageAt(c,{year:108},before),alpha),null)
 assert.equal(phaseOf(ageAt(c,{year:108},before),beta),'成长期')
 assert.equal(phaseOf(ageAt(c,birth,after),beta),'成长期')
 assert.equal(phaseOf(ageAt(c,birth,after),alpha),'成年期')
 assert.equal(phaseOf(ageAt(c,birth,d(173,4,2)),alpha),'老年期')
 assert.equal(phaseOf(ageAt(c,birth,d(173,4,2)),beta),'成年期')
 assert.equal(phaseOf(known(6),alpha),'成长期')
 assert.equal(phaseOf(known(0),alpha),'幼年期')
 for(const invalid of [[6,6,65],[6,18,12],[6,18],[],[1,2,NaN],null])assert.equal(phaseOf(known(8),invalid),null)
 assert.equal(phaseOf({...known(18),unit:'潮年'},alpha),null)
 assert.deepEqual(ageAt(c,{year:108},d(108,1,1)),unknown())
 assert.deepEqual(ageAt(c,{year:108},d(108,12,30)),known(0))
 assert.equal(nextChange(c,{year:108},before),tick(d(126,12,30)))
 assert.equal(nextChange(c,{year:108},d(126,12,30)),tick(d(127,1,1)))
 const leap={...c,leap_rules:[{rule_id:'leap',cycle_years:4,remainder:0,month:2,extra_days:1}]}
 assert.deepEqual(ageAt(leap,d(108,2,31),d(109,3,1)),unknown())
 assert.deepEqual(ageAt(leap,d(108,2,31),d(112,2,31)),known(4))
 const season={calendar_id:'seasons',epoch_year:1,year_numbering:'astronomical',
  mode:'SEASON_FIXED',seasons_per_year:4,days_per_season:90}
 assert.deepEqual(ageAt(season,{year:1,season:2,day:1},{year:4,season:1,day:90}),known(2))
 let comparisons=0
 for(const b of [d(108,1,1),birth,d(108,12,30)]){
  let previous,scheduled
  for(let year=108;year<113;year++)for(let month=1;month<=12;month++)for(let n=1;n<=30;n++){
   const now=d(year,month,n),t=tick(now)
   const {age,next}=resolveAge(c,b,now)
   const complete=Math.floor((t-tick(b))/360)
   assert.deepEqual(age,complete<0?{state:'unborn'}:known(complete))
   if(previous)assert.equal(t===scheduled,previous.state!==age.state||previous.value!==age.value)
   assert.ok(next>t)
   previous=age;scheduled=next;comparisons++
  }
 }
 console.log(JSON.stringify({comparisons,yearRange:true,noYearZero:true,leapUnknown:true,season:true,thresholds:true}))
}

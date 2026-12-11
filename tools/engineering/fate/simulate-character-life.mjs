import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const spec=JSON.parse(readFileSync(new URL('../../../docs/engineering/character-life-slots-draft.json',import.meta.url),'utf8'));
const keys=Object.values(spec.slot_groups).flatMap(group=>Object.keys(group));
assert.equal(new Set(keys).size,keys.length);
const activeKeys=new Set(keys),aliases=new Map();
for(const group of Object.values(spec.slot_groups))for(const [key,slot]of Object.entries(group)){
 for(const alias of slot.aliases??[]){
  assert(!activeKeys.has(alias)&&!aliases.has(alias),alias);
  aliases.set(alias,key);
 }
}
for(const routine of Object.values(spec.routine_presets)){
 assert(Number.isSafeInteger(routine.minutes)&&routine.minutes>0);
 for(const [key,delta]of Object.entries(routine.effects))assert(activeKeys.has(key)&&Number.isFinite(delta),key);
}

const values={'physiology.thirst':80,'physiology.bladder':72,'instincts.食':84,'physiology.digestion':16,'physiology.bowel':5,'instincts.眠':32};
const initial={...values};
const rows=[];
let now=0;
const apply=id=>{
 const {minutes,effects}=spec.routine_presets[id],start=now;
 assert(Number.isSafeInteger(minutes)&&minutes>0);
 now+=minutes;
 for(const [key,delta]of Object.entries(effects))if(Number.isFinite(values[key]))values[key]=Math.max(0,Math.min(100,values[key]+delta));
 rows.push({activity:id,start,end:now});
};
apply('drink');
assert.equal(values['physiology.bladder'],84);
if(values['physiology.bladder']>=80)apply('restroom_urine');
apply('meal');
assert.equal(now,26);
assert.equal(values['physiology.bladder'],19);
assert.equal(values['instincts.眠'],37);

const weight=spec.long_trends.mass;
const trend=ledger=>{
 assert.equal(ledger.length,weight.review_days);
 const change=ledger.reduce((net,{intake,expenditure})=>net+intake-expenditure,0)/weight.energy_units_per_mass_unit;
 return Math.round(100*Math.max(-weight.maximum_change_per_review,Math.min(weight.maximum_change_per_review,change)))/100;
};
const days=delta=>Array.from({length:weight.review_days},()=>({intake:50+delta,expenditure:50}));
const mass={balanced:trend(days(0)),surplus:trend(days(3)),deficit:trend(days(-3)),bounded:trend(days(20))};
assert.deepEqual(mass,{balanced:0,surplus:0.21,deficit:-0.21,bounded:0.4});
console.log(JSON.stringify({registeredSlots:keys.length,initial,timeline:rows,final:values,mass},null,2));

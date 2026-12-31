import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {ratePath} from '../engine/common.mjs';
import {initializeState} from '../engine/materials.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};

const base={name:'守夜',subject_ref:'npc',slot_key:'vigil',minimum:0,maximum:100,initial_value:0,rate_per_hour:1,threshold:1};
// Exercise real transactions and reloads without serializing unrelated forms every tick.
const state=initializeState(catalog,{world_ref:'world',branch_ref:'main'});
const tables=['T_CHAR_DOSSIER','X_SCHEDULES','X_RECORD_META','M_WORLD_TIME','T_SYS_ENTITIES','T_SYS_OFFSTAGE_RULES','T_SYS_OFFSTAGE_ADVANCES','T_DYN_ENTITY_GAUGES','T_DYN_TASKS','T_DYN_ACTIVITIES_LIFELINES'];
const schema=Object.fromEntries(tables.map(id=>[id,state.schema[id]]));
function fixture(rule={},hourMinutes=60){
 const e=new Runtime({format:state.format,schema,tables:{},runtime:state.runtime});
 e.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1,hour_minutes:hourMinutes};
 e.newRecord('T_SYS_ENTITIES',{name:'守夜人',kind:'character'},'npc');
 const registration=e.action('OFFSTAGE_RULE_REGISTER',{...base,...rule},'register');
 assert.equal(registration.status,'COMMITTED',JSON.stringify(registration.error));
 return e;
}
const rows=(e,table)=>Object.values(e.rows(table));
const slot=e=>rows(e,'T_DYN_ENTITY_GAUGES')[0];
const reopen=e=>new Runtime(JSON.parse(JSON.stringify(e.data)));
function run(parts,{rule,hourMinutes,schedule,reload}={}){
 let e=fixture(rule,hourMinutes),count=0,alarms=0;
 const start=e.clock().ordinal();
 if(schedule)e.newRecord('X_SCHEDULES',{name:'钟声',action_ref:'BELL',next_at:start+schedule,interval_minutes:schedule,enabled:true},'bell');
 for(const [i,duration] of parts.entries()){
  e.operators.BELL=()=>++alarms;
  const step=()=>e.transaction('tick:'+i,{duration},()=>e.tick(duration));
  const done=step();
  assert.equal(done.status,'COMMITTED',JSON.stringify(done.error));
  count+=done.result.offstage.tasks_created;
  if(reload)e=reopen(e);
  assert.equal(step().status,'REPLAY');
 }
 if(schedule)assert.equal(alarms,Math.floor((e.clock().ordinal()-start)/schedule));
 const tasks=rows(e,'T_DYN_TASKS');
 assert.equal(tasks.length,count);
 const time=id=>e.record('M_WORLD_TIME',id).values.tick-start;
 const marks=rows(e,'T_DYN_ACTIVITIES_LIFELINES').map(({values})=>[
  time(values.start_time??values.advanced_to),e.record('T_DYN_TASKS',values.task_ref).values.progress_current
 ]);
 return {value:slot(e).values.value,count,marks};
}

test('a one-hour crossing is independent of boundaries, unrelated schedules and JSON restores',()=>{
 const expected={value:1,count:1,marks:[[60,1]]};
 assert.deepEqual(run([60]),expected);
 assert.deepEqual(run(Array(6).fill(10)),expected);
 assert.deepEqual(run([60],{schedule:10}),expected);
 assert.deepEqual(run(Array(6).fill(10),{reload:true}),expected);
});

test('a waiting candidate keeps its first minute and actual crossing amount, including overshoot',()=>{
 const rule={rate_per_hour:60,threshold:20};
 const expected={value:60,count:1,marks:[[20,20]]};
 assert.deepEqual(run([60],{rule}),expected);
 assert.deepEqual(run([20,40],{rule,reload:true}),expected);
 assert.deepEqual(run([60],{rule,schedule:13}),expected);
 assert.deepEqual(run([60],{rule:{rate_per_hour:75,threshold:20.1}}),{value:75,count:1,marks:[[17,21.25]]});
});

test('custom calendar and decimal routines settle on their exact tick across reloads',()=>{
 const rule={rate_per_hour:0.2,threshold:0.2,routine:{minutes:1,effects:{vigil:-0.3}}};
 const expected={value:0,count:2,marks:[[7,0.2],[15,0.2]]};
 assert.deepEqual(run([16],{rule,hourMinutes:7}),expected);
 assert.deepEqual(run([1,2,5,6,2],{rule,hourMinutes:7,reload:true,schedule:3}),expected);
});

test('a real shortfall stays below the line even if the displayed value rounds up',()=>{
 const rule={initial_value:0.9999999999999999,rate_per_hour:5e-15};
 assert.deepEqual(run([1],{rule}),{value:1,count:0,marks:[]});
 assert.deepEqual(run([1,1],{rule,reload:true}),{value:1,count:1,marks:[[2,1]]});
});

test('a projected zero keeps subnormal growth and finite bounds survive very large rates',()=>{
 const small={threshold:Number.MIN_VALUE,rate_per_hour:Number.MIN_VALUE};
 assert.deepEqual(run([10,50],{rule:small,reload:true}),{value:Number.MIN_VALUE,count:1,marks:[[60,Number.MIN_VALUE]]});
 const large={threshold:1e300,maximum:1e300,rate_per_hour:1e300};
 assert.deepEqual(run([17,43],{rule:large,reload:true}),{value:1e300,count:1,marks:[[60,1e300]]});
});

test('rate changes and explicit deltas preserve fractions, saturation discards excess and permits rearming',()=>{
 const rule={...base,threshold:1.1,maximum:1.1};
 let e=fixture(rule);
 const rate=(rate_per_hour,id)=>{
  const changed=e.action('OFFSTAGE_RULE_REGISTER',{...rule,rate_per_hour},id);
  assert.equal(changed.status,'COMMITTED',JSON.stringify(changed.error));
 };
 e.tick(10);
 assert.equal(e.action('OFFSTAGE_DELTA',{subject_ref:'npc',slot_key:'vigil',delta:0.1,evidence:'交接'},'delta').status,'COMMITTED');
 rate(2,'faster');
 e=reopen(e);
 assert.equal(e.tick(24).offstage.tasks_created,0);
 assert.equal(e.tick(1).offstage.tasks_created,1);
 assert.equal(slot(e).values.value,1.1);
 assert.equal(e.tick(10).offstage.tasks_created,0);
 const task=rows(e,'T_DYN_TASKS')[0];
 e.set(['T_DYN_TASKS',task.values.row_uuid,'status',[]],'完成');
 rate(-1.1,'drain');
 for(let i=0;i<6;i++)e.tick(10);
 assert.equal(slot(e).values.value,0);
 rate(1.1,'again');
 assert.equal(e.tick(60).offstage.tasks_created,1);
 assert.equal(rows(e,'T_DYN_TASKS').length,2);
});

test('rollback restores the exact remainder and a replacement field becomes the new origin',()=>{
 const e=fixture();
 e.tick(10);
 const partial=structuredClone(slot(e));
 const failed=e.transaction('rollback',{},()=>{
  e.tick(50);
  throw Error('模拟回滚');
 });
 assert.equal(failed.status,'FAILED');
 assert.deepEqual(slot(e),partial);
 assert.equal(rows(e,'T_DYN_TASKS').length,0);
 e.set(['T_DYN_ENTITY_GAUGES',slot(e).values.row_uuid,'value',[]],0.5);
 assert.equal(e.tick(30).offstage.tasks_created,1);
 assert.equal(slot(e).values.value,1);
});

test('one need crosses at the same minute with the same amount through either entrance and after reload',()=>{
 const path='desires.求知.light';
 function observe(parts,hourMinutes){
  let e=fixture({slot_key:path,initial_value:84,rate_per_hour:2,threshold:85,release:65},hourMinutes);
  e.newRecord('T_CHAR_DOSSIER',{name:'船夫',persona_dynamics:{values:{[path]:84},rates:{[path]:2}}},'npc');
  const start=e.clock().ordinal();
  for(const [i,n] of parts.entries()){
   const advance=()=>e.transaction('time:'+i,{n},()=>e.tick(n));
   const done=advance();
   assert.equal(done.status,'COMMITTED',JSON.stringify(done.error));
   e=reopen(e);
   assert.equal(advance().status,'REPLAY');
  }
  const d=e.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics;
  const tasks=rows(e,'T_DYN_TASKS'),activities=rows(e,'T_DYN_ACTIVITIES_LIFELINES');
  assert.deepEqual([rows(e,'T_DYN_ENTITY_GAUGES').length,d.plans.length,tasks.length,activities.length],[0,1,1,1]);
  return [d.values[path],d.elapsedHours,tasks[0].values.progress_current,e.record('M_WORLD_TIME',activities[0].values.advanced_to).values.tick-start];
 }
 assert.deepEqual(observe([60],60),[86,1,85,30]);
 assert.deepEqual(observe([7,3,19,1,12,18],60),[86,1,85,30]);
 assert.deepEqual(observe([7],7),[86,1,84+8/7,4]);
 assert.deepEqual(observe([1,2,2,1,1],7),[86,1,84+8/7,4]);
});

test('a bounded rate finds the first eligible positive tick and resumes an exact fractional balance',()=>{
 const line=ratePath({value:0,rate:1,period:7,minimum:0,maximum:1});
 const saved=JSON.parse(JSON.stringify(line.at(3).carry()));
 const part=ratePath({value:line.at(3).value,carry:saved,rate:1,period:7,minimum:0,maximum:1});
 assert.equal(part.firstAtOrAbove(1),4);
 assert.equal(part.firstAtOrAbove(2),Infinity);
 assert.equal(part.at(4).carry(),null);
 assert.equal(part.at(4).value,1);
 assert.equal(ratePath({value:1,carry:saved,rate:-1}).firstAtOrAbove(1),Infinity);
 assert.equal(ratePath({value:1,rate:-1,minimum:0}).firstAtOrAbove(0),1);
 assert.throws(()=>ratePath({value:0,rate:1,period:0}),{code:'NUMBER_TYPE'});
 assert.throws(()=>ratePath({value:0,rate:1,minimum:1,maximum:0}),{code:'RANGE'});
});

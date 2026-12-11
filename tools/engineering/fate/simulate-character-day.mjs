import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const spec=JSON.parse(readFileSync(new URL('../../../docs/engineering/character-day-calibration.json',import.meta.url),'utf8'));
const {actions,meters}=spec;
const round=value=>Math.round(value*100)/100;
const clock=minute=>{
  const absolute=390+minute;
  return (absolute>=1440?'次日 ':'')+String(Math.floor(absolute/60)%24).padStart(2,'0')+':'+String(absolute%60).padStart(2,'0');
};
const needs=Object.entries(actions).filter(([,action])=>action.need);
for(const [key,action]of Object.entries(actions)){
  assert(Number.isSafeInteger(action.minutes)&&action.minutes>0,key);
  for(const vector of [action.effects,action.rates,...(action.deferred??[]).map(item=>item.effects)]){
    for(const [meter,value]of Object.entries(vector??{}))assert(Object.hasOwn(meters,meter)&&Number.isFinite(value),key+':'+meter);
  }
  if(action.need)assert(action.need.release<action.need.high&&action.need.high<=action.need.urgent,key);
}
for(const plan of spec.agenda)assert(actions[plan.action]&&plan.at<(plan.end??plan.latest),plan.id);

function simulate(variant={}, stops=[spec.day_minutes]){
  const values=Object.fromEntries(Object.entries(meters).map(([key,meter])=>[key,meter.initial]));
  const stock={...spec.stock,...variant.stock};
  const available=new Set(spec.capabilities.filter(value=>!variant.drop_capabilities?.includes(value)));
  const plans=spec.agenda.map(item=>({...item,worked:0,status:'waiting'}));
  const timer=[],life=[],changes=[],decisions=[],blocked=new Map(),cycles=new Map();
  const snapshots=[];
  const economy={intake:0,expenditure:0};
  const peaks={heat:values['physiology.thermal_load'],thirst:values['physiology.thirst'],hunger:values['instincts.食']};
  let now=0,run=null,pausedSleep=null,offstageMinutes=0,heatMinutes=0,sequence=0,heatPause=false;
  const scenarioEvents=new Map();
  for(const event of [...spec.events,...variant.events??[]]){
    const group=scenarioEvents.get(event.at)??[];
    group.push(event);scenarioEvents.set(event.at,group);
  }
  const metersAt=()=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,round(value)]));
  const adjust=(key,delta)=>{
    const before=values[key];
    if(!Number.isFinite(before))return null;
    values[key]=Math.min(meters[key].maximum??100,Math.max(meters[key].minimum??0,before+delta));
    return {before:round(before),after:round(values[key])};
  };
  const apply=(vector,source)=>{
    const delta={};
    for(const [key,value]of Object.entries(vector??{})){
      const update=adjust(key,value);
      if(update&&update.before!==update.after)delta[key]=update;
    }
    if(Object.keys(delta).length)changes.push({at:now,source,delta});
  };
  const close=(status='completed')=>{
    const {key,plan,partStart,remaining,started,trigger}=run;
    const action=actions[key];
    if(now>partStart)life.push({start:partStart,end:now,key,label:action.label,plan:plan?.id??null,status,trigger,started});
    if(status==='completed'){
      if(action.stock){
        assert(stock[action.stock]>0);
        stock[action.stock]--;
      }
      apply(action.effects,action.label);
      for(const delayed of action.deferred??[])timer.push({due:now+delayed.after,effects:delayed.effects,source:action.label,order:sequence++});
      economy.intake+=action.intake??0;
      if(plan&&(!plan.work_minutes||plan.worked>=plan.work_minutes))plan.status='completed';
    }
    if(status==='interrupted'&&action.sleep)pausedSleep={key,plan,remaining,started,trigger};
    run=null;
  };
  const zone=(time,kind)=>spec.events.find(event=>event.at<=time&&time<event.until&&(event.kind===kind||(kind==='heat'&&event.work_heat_per_hour)));
  const heat=()=>zone(now,'heat');
  const inScene=()=>!!zone(now,'foreground');
  const deny=(key,reason)=>{
    const token=key+'|'+reason;
    if(!blocked.has(token))blocked.set(token,{key,reason,at:now});
    return false;
  };
  const checkAvailability=(key,subject=key)=>{
    const action=actions[key];
    if(action.requires&&!available.has(action.requires))return deny(subject,'condition:'+action.requires);
    if(action.stock&&(stock[action.stock]??0)<=0)return deny(subject,'stock:'+action.stock);
    return true;
  };
  const weight=need=>{
    const value=values[need.slot];
    return need.direction==='low'?100-value:value;
  };
  const candidates=()=>{
    const out=[];
    for(const [key,{need}]of needs){
      const score=weight(need);
      if(score<=need.release)cycles.delete(key);
      if(score<need.high||cycles.has(key)||!checkAvailability(key))continue;
      const urgent=score>=need.urgent;
      out.push({key,rank:need.rank+Math.max(0,score-need.high)+Number(urgent)*100,urgent,trigger:need.slot});
    }
    for(const plan of plans){
      if(plan.status!=='waiting'||now<plan.at||now>=(plan.latest??plan.end))continue;
      if(plan.work_minutes&&workBlocked())continue;
      if(!checkAvailability(plan.action,plan.id))continue;
      const rank=plan.rank+(plan.work_minutes?Math.min(30,Math.max(0,20-(plan.end-now-(plan.work_minutes-plan.worked)))):0);
      out.push({key:plan.action,plan,rank,urgent:false,trigger:plan.id});
    }
    if(pausedSleep)out.push({...pausedSleep,rank:115,urgent:false,resume:true});
    return out.sort((a,b)=>b.rank-a.rank||
      (a.plan?.latest??a.plan?.end??Infinity)-(b.plan?.latest??b.plan?.end??Infinity)||
      a.key.localeCompare(b.key,'en')||(a.plan?.id??'').localeCompare(b.plan?.id??'','en'));
  };
  const workBlocked=()=>{
    const thirst=values['physiology.thirst']>=90&&!stock.water;
    const hunger=values['instincts.食']>=94&&['breakfast','lunch','dinner','snack'].every(item=>!stock[item]);
    const heat=values['physiology.thermal_load'];
    if(heat>=90&&!available.has('shelter'))heatPause=true;
    if(heat<=70||available.has('shelter'))heatPause=false;
    if(thirst)deny('restore_water','work_gate:critical_thirst');
    if(hunger)deny('find_food','work_gate:critical_hunger');
    if(heatPause)deny('find_shelter','work_gate:critical_heat');
    return thirst||hunger||heatPause;
  };
  const start=choice=>{
    const {key,plan,resume}=choice;
    const cap=plan?.work_minutes?Math.min(plan.end-now,plan.work_minutes-plan.worked):Infinity;
    const remaining=choice.remaining??Math.min(cap,actions[key].minutes);
    assert(remaining>0,JSON.stringify({now,choice}));
    run={key,plan,remaining,partStart:now,started:choice.started??now,trigger:choice.trigger};
    if(resume)pausedSleep=null;
    if(!choice.plan&&actions[key].need)cycles.set(key,true);
  };
  const boundary=(last=false)=>{
    if(run?.remaining===0)close();
    timer.sort((a,b)=>a.due-b.due||a.order-b.order);
    while(timer.length&&timer[0].due<=now){
      const item=timer.shift();
      apply(item.effects,item.source+'的延迟结果');
    }
    for(const event of scenarioEvents.get(now)??[]){
      apply(event.effects,event.id);
      for(const [item,units]of Object.entries(event.stock??{}))stock[item]=(stock[item]??0)+units;
      if(event.kind==='needs_narration'&&values[event.condition.slot]>=event.condition.min){
        if(available.has(event.requires))decisions.push({id:event.id,label:event.label,at:now,expires:event.expires});
        else deny(event.id,'target:'+event.requires);
      }
    }
    for(const plan of plans){
      if(plan.status==='waiting'&&now>=(plan.latest??plan.end)&&run?.plan!==plan)plan.status='expired';
    }
    if(last)return;
    if(inScene()){
      if(run){
        assert(run.key==='work'||actions[run.key].sleep,'sample scene overlaps a non-interruptible activity');
        close('interrupted');
      }
      return;
    }
    const next=candidates()[0];
    const interruptible=run&&(run.key==='work'||actions[run.key].sleep);
    if(interruptible&&(next?.urgent||run.key==='work'&&workBlocked()))close('interrupted');
    if(!run&&next)start(next);
  };
  const tick=()=>{
    const action=actions[run?.key],asleep=!!action?.sleep,currentHeat=heat();
    for(const [key,meter]of Object.entries(meters)){
      let rate=(asleep?meter.sleep:meter.awake)??0;
      if(key==='physiology.thermal_load'){
        rate=values[key]===0?0:Math.sign(values[key])*Math.max(rate,-Math.abs(values[key])*60);
        if(run?.key==='work'&&currentHeat)rate+=variant.work_heat_per_hour??currentHeat.work_heat_per_hour;
      }
      if(key==='psychology.focus'){
        if(values['physiology.thirst']>=82)rate-=3;
        if(values['instincts.眠']>=85)rate-=2;
      }
      adjust(key,(rate+(action?.rates?.[key]??0))/60);
    }
    economy.expenditure+=(asleep?spec.energy_per_hour.sleep:spec.energy_per_hour.awake)/60+(action?.extra_expenditure??0);
    if(run){
      run.remaining--;
      if(run.plan?.work_minutes)run.plan.worked++;
    }
    if(inScene())offstageMinutes++;
    if(run?.key==='work'&&currentHeat)heatMinutes++;
    peaks.heat=Math.max(peaks.heat,values['physiology.thermal_load']);
    peaks.thirst=Math.max(peaks.thirst,values['physiology.thirst']);
    peaks.hunger=Math.max(peaks.hunger,values['instincts.食']);
    now++;
  };
  for(const stop of stops){
    assert(stop>=now&&stop<=spec.day_minutes);
    while(now<stop){
      if(now%120===0)snapshots.push({time:clock(now),values:metersAt()});
      boundary();tick();
    }
  }
  assert.equal(now,spec.day_minutes);
  boundary(true);
  snapshots.push({time:clock(now),values:metersAt()});
  for(const [index,item]of life.entries()){
    if(index>0)assert(life[index-1].end<=item.start);
    assert(item.end>item.start);
  }
  return {
    life,changes,snapshots,values:metersAt(),stock,
    plans:plans.map(({id,worked,status})=>({id,worked,status})),
    blocked:[...blocked.values()],decisions,
    deferred:timer.map(item=>({at:item.due,source:item.source,effects:item.effects})),
    pending:decisions.filter(row=>row.expires>now),
    economy:{intake:economy.intake,expenditure:round(economy.expenditure),net:round(economy.intake-economy.expenditure)},
    peaks:Object.fromEntries(Object.entries(peaks).map(([key,value])=>[key,round(value)])),sceneMinutes:offstageMinutes,heatMinutes
  };
}
const baseline=simulate();
const divided=simulate({},[37,131,344,681,961,1103,1440]);
assert.deepEqual(divided,baseline);
assert(baseline.life.some(event=>event.key==='sleep'));
const variants=Object.fromEntries(Object.entries(spec.variants).map(([name,config])=>[name,simulate(config)]));
assert(variants.no_water.blocked.some(item=>item.reason==='stock:water'));
assert(!variants.no_water.life.some(event=>event.key==='drink'));
assert(variants.no_water.plans.some(plan=>plan.id.startsWith('shift_')&&plan.status==='expired'));
assert(variants.water_restored.plans.find(plan=>plan.id==='shift_am').status==='completed');
assert(variants.hot_no_shelter.blocked.some(item=>item.reason==='work_gate:critical_heat'));
assert(variants.empty_pantry.blocked.some(item=>item.reason==='stock:lunch'));
assert(variants.no_player.decisions.length===0);
assert(baseline.decisions.length===1);
const timed=day=>day.life.map(row=>({...row,start:clock(row.start),end:clock(row.end)}));
const digest=day=>({
  actions:day.life.reduce((out,row)=>(out[row.key]=(out[row.key]??0)+1,out),{}),
  coolingStarts:day.life.filter(row=>row.key==='cool').map(row=>clock(row.start)),
  peaks:day.peaks,
  plans:day.plans,blocked:day.blocked,decisions:day.decisions.length,final:day.values,economy:day.economy
});
const weightChange=rows=>{
  assert.equal(rows.length,spec.weight.days_per_close);
  if(rows.some(value=>value===null))return null;
  return round(Math.max(-spec.weight.change_limit,Math.min(spec.weight.change_limit,rows.reduce((sum,value)=>sum+value,0)/spec.weight.units_per_mass)));
};
const weekly={
  balanced:weightChange(Array(7).fill(0)),
  intakeSurplus:weightChange(Array(7).fill(3)),
  intakeDeficit:weightChange(Array(7).fill(-3)),
  maximum:weightChange(Array(7).fill(20)),
  oneBigMeal:weightChange([10,0,0,0,0,0,0]),
  missingLedger:weightChange([3,3,3,null,3,3,3])
};
assert.deepEqual(weekly,{balanced:0,intakeSurplus:0.21,intakeDeficit:-0.21,maximum:0.4,oneBigMeal:0.1,missingLedger:null});
const example=spec.round_example;
function roundCase(ids){
  const families=new Map();
  for(const tag of example.tags)if(ids.includes(tag.id)){
    const prior=families.get(tag.family)??0;
    if(Math.abs(tag.delta)>Math.abs(prior))families.set(tag.family,tag.delta);
  }
  const accumulated=[...families.values()].reduce((sum,value)=>sum+value,0);
  const bonus=Math.max(-example.effect_limit,Math.min(example.effect_limit,accumulated));
  const perTurn=example.base+bonus;
  return {perTurn,turns:Math.ceil((example.threshold-example.initial)/perTurn)};
}
const turns={
  noTag:roundCase([]),
  oneTag:roundCase(['persona.libido']),
  overlapping:roundCase(['persona.libido','persona.libido','example.related_temperament']),
  capped:roundCase(['persona.libido','example.independent_story_effect'])
};
assert.deepEqual(turns,{noTag:{perTurn:2,turns:30},oneTag:{perTurn:6,turns:10},overlapping:{perTurn:6,turns:10},capped:{perTurn:10,turns:6}});
console.log(JSON.stringify({
  calibration:spec.format,deterministicSplit:true,ordinary:{...digest(baseline),timeline:timed(baseline),changes:baseline.changes,checkpoints:baseline.snapshots,decisions:baseline.decisions,sceneMinutes:baseline.sceneMinutes,heatMinutes:baseline.heatMinutes},
  variants:Object.fromEntries(Object.entries(variants).map(([name,day])=>[name,digest(day)])),weekly,turns
},null,2));

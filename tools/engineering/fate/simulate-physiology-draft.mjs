import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const design=JSON.parse(readFileSync(new URL('../../../docs/engineering/physiology-module-draft.json',import.meta.url),'utf8'));
const trial=design.intimacy_trial;
function progress(segments,{recovery=0,enableRecovery=false,discomfort=0,conditions=true}={}){
 let score=0,thresholdAt=null;
 for(const [index,amount]of segments.entries()){
  if(!conditions||discomfort>=trial.discomfort_hold_at||enableRecovery&&recovery>0)continue;
  score=Math.min(trial.threshold,score+Math.min(trial.positive_increment_cap,amount));
  if(score===trial.threshold){thresholdAt=index+1;break;}
 }
 return {score,thresholdAt};
}
const steady=progress(trial.examples.steady_segments);
const ordinary=progress(trial.examples.ordinary_segments);
const uncomfortable=progress(trial.examples.steady_segments,{discomfort:55});
const recovery=progress(trial.examples.steady_segments,{enableRecovery:true,recovery:trial.examples.illustrative_refractory_minutes});
const recoveryDisabled=progress(trial.examples.steady_segments,{enableRecovery:false,recovery:trial.examples.illustrative_refractory_minutes});
assert.deepEqual(steady,{score:94,thresholdAt:7});
assert.deepEqual(ordinary,{score:46,thresholdAt:null});
assert.deepEqual(uncomfortable,{score:0,thresholdAt:null});
assert.deepEqual(recovery,{score:0,thresholdAt:null});
assert.deepEqual(recoveryDisabled,steady);
assert.equal(progress(trial.examples.steady_segments,{conditions:false}).thresholdAt,null);

const river=design.species_trial_profiles.find(row=>row.id==='fiction.river_kin');
const ready=conditions=>river.conditions.every(key=>conditions[key]===true);
const complete=Object.fromEntries(river.conditions.map(key=>[key,true]));
assert(ready(complete));
assert(!ready({...complete,space_available:false}));
assert(!ready({...complete,confirmed_participation:false}));
const dueDay=1+river.gestation_minutes/1440;
assert.equal(dueDay,181);
console.log(JSON.stringify({steady,ordinary,uncomfortable,recovery,recoveryDisabled,riverExample:{dueDay,windowDays:river.window_minutes/1440,cycleDays:river.period_minutes/1440,missingSpace:ready({...complete,space_available:false})}},null,2));

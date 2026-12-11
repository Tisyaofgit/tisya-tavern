import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const draft=readJson(new URL('../../../docs/engineering/fate-rules-draft.json',import.meta.url));
const builtin=readJson(process.argv[2]??'../tisya-prompt-audit/data/tag-system/builtin.json');

const registry=[...builtin.tags,...draft.new_tags];
const tags=new Map(registry.map(({id,label,owners,scopes,trigger})=>[id,{id,label,owners,scopes,trigger,policy:'narrative',effects:[]}]));
assert.equal(tags.size,registry.length);
for(const {tags:ids,...effect} of draft.effect_groups){
  assert(draft.slots[effect.slot],effect.slot);
  for(const id of ids){
    assert(tags.has(id),id);
    const entry=tags.get(id);
    assert(entry.owners.includes({actor:'character',directed_relation:'relation',item:'item'}[effect.source]),id);
    entry.policy='mechanical';
    entry.effects.push(effect);
  }
}
assert.equal(tags.size,builtin.tags.length+8);
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function tagDelta(ids,slot,source,on){
  const families=new Map();
  for(const id of new Set(ids))for(const effect of tags.get(id)?.effects??[]){
    if(effect.slot!==slot||effect.source!==source||effect.on!==on)continue;
    const prior=families.get(effect.family)??0;
    if(Math.abs(effect.delta)>Math.abs(prior))families.set(effect.family,effect.delta);
  }
  const amount=[...families.values()].reduce((sum,delta)=>sum+delta,0);
  return on==='confirmed_turn'?clamp(amount,-draft.stack_limit_per_turn,draft.stack_limit_per_turn):amount;
}
function simulate(slotId,compatibleTags=[],ticks=24,source='actor'){
  const slot=draft.slots[slotId],delta=slot.per_hour??((slot.per_turn??0)+tagDelta(compatibleTags,slotId,source,'confirmed_turn'));
  let reaches=null,value=slot.initial;
  for(let tick=1;tick<=ticks&&value!==null;tick++){
    value=clamp(value+delta,0,draft.capacity);
    if(reaches===null&&slot.threshold!=null&&value>=slot.threshold)reaches=tick;
  }
  return {initial:slot.initial,delta,reaches,final:value};
}
const scenarios={
  hunger:simulate('instincts.食',[],8),
  sleep:simulate('instincts.眠',[],10),
  toilet:simulate('desires.求安.light.toilet',[],5),
  player:simulate('desires.求亲.light.player',[],25),
  recent:simulate('desires.求亲.light.recent',['dynamic.mutual_approach'],13,'directed_relation'),
  ordinary:simulate('instincts.色',[],30),
  oneTag:simulate('instincts.色',['persona.libido'],10),
  overlappingTags:simulate('instincts.色',['persona.libido','nsfw.sexual_tension','persona.libido'],10),
  unknown:simulate('cognition.rationality',['persona.calm'],10)
};
assert.equal(scenarios.ordinary.reaches,30);
assert.equal(scenarios.oneTag.reaches,10);
assert.deepEqual(scenarios.oneTag,scenarios.overlappingTags);
assert.equal(scenarios.unknown.final,null);
assert.equal(tagDelta(['asset.food.meal','asset.food.snack'],'instincts.食','item','confirmed_use'),-50);
assert.equal(tagDelta(['asset.food.meal'],'instincts.食','item','confirmed_turn'),0);
const extreme=clamp(6+4+2,-draft.stack_limit_per_turn,draft.stack_limit_per_turn);
assert.equal(extreme,8);
const output=process.argv.includes('--catalog')
  ?{format:draft.format,status:draft.status,builtinVersion:builtin.manifest.version,axes:builtin.axes,poles:builtin.poles,slots:draft.slots,tags:[...tags.values()]}
  :{counts:{total:tags.size,mechanical:[...tags.values()].filter(t=>t.effects.length).length},scenarios,extremeBonus:extreme};
console.log(JSON.stringify(output,null,2));

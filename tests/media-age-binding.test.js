import test from 'node:test';
import assert from 'node:assert/strict';
import {selectBoundMedia} from '../media-contract.js';
import {mediaTargets} from '../media-atlas.js';

const rows=[
 {id:'default',purpose:'立绘',entity_ref:'npc'},
 {id:'young',purpose:'立绘',entity_ref:'npc',life_stage:'青年',age_min:16,age_max:25},
 {id:'older',purpose:'立绘',entity_ref:'npc',life_stage:'中年',age_min:40,age_max:60}
];
test('age bands and life stages automatically select the matching NPC portrait',()=>{
 assert.equal(selectBoundMedia({rows},{entity:'npc',age:19,lifeStage:'青年'}).id,'young');
 assert.equal(selectBoundMedia({rows},{entity:'npc',age:45,lifeStage:'中年'}).id,'older');
 assert.equal(selectBoundMedia({rows},{entity:'npc',age:12,lifeStage:'童年'}).id,'default');
});
test('invalid age ranges and nonnumeric current age fail closed',()=>{
 assert.throws(()=>selectBoundMedia({rows:[{id:'bad',purpose:'立绘',age_min:30,age_max:20}]},{age:35}),/MEDIA_AGE_RANGE/);
 assert.throws(()=>selectBoundMedia({rows},{age:'unknown'}),/MEDIA_AGE_VALUE/);
});
test('media targets read numeric age from the full dossier without using names as identity',()=>{
 const bundle={state:{tables:{T_SYS_ENTITIES:{npc:{values:{name:'关注对象',origin_record_ref:'origin'}}},M_FIELD_REFERENCES:{origin:{values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'npc',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier'}}},T_CHAR_DOSSIER:{dossier:{values:{name:'关注对象',age_raw:'age-npc',life_stage:'青年'}}},M_QUANTITIES:{'age-npc':{values:{value:21}}}}}};
 const target=mediaTargets(bundle).find(x=>x.entity==='npc');assert.equal(target.age,21);assert.equal(target.life_stage,'青年');
});

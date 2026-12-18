import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultWorldlineConfig,normalizeWorldlineConfig,readWorldlineConfig,worldlineChanges,worldlineFromValues,projectWorldlineConfig,worldlinePromptMaterial,createWorldlineConfigService,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';
import {DEFAULT_JOURNEY_PROFILE,normalizeJourneyStatusProfile,projectJourneyStatus} from '../engine/journey-status.mjs';

function fixture(){
 const entities={user:{values:{name:'当前用户'}},npc:{values:{name:'关注对象'}},absent:{values:{name:'排除角色'}}},dossiers={u:{values:{name:'当前用户',age:22,life_stage:'青年',mood:'平静',progress:35}},n:{values:{name:'关注对象',age_raw:'age-n',life_stage:'青年',mood:'开心',progress:35}}},references={};
 for(const [id,entity]of [['u','user'],['n','npc']]){references[id]={values:{target_table:'T_CHAR_DOSSIER',target_row_uuid:id}};entities[entity].values.origin_record_ref=id;}
 return {revision:4,contextKey:'synthetic',state:{tables:{T_SYS_ENTITIES:entities,T_CHAR_DOSSIER:dossiers,M_FIELD_REFERENCES:references,M_QUANTITIES:{'age-n':{values:{value:19}}}}}};
}
function config(){return normalizeWorldlineConfig({worldline_ref:'world.test',user_ref:'user',interaction_target_ref:'npc',feature_gates:{'feature.exploration':true,'feature.mode':'custom'},role_rules:[{entity_ref:'npc',presence:'present'},{entity_ref:'absent',presence:'absent'}],status_profile:DEFAULT_JOURNEY_PROFILE});}

test('world configuration separates user identity, selected NPC interaction and role presence',()=>{
 const bundle=fixture(),current=config();bundle.state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:{...current,feature_gates:JSON.stringify(current.feature_gates),role_rules:JSON.stringify(current.role_rules),status_profile:JSON.stringify(current.status_profile)}}};const projected=projectWorldlineConfig(bundle);
 assert.equal(projected.user.name,'当前用户');assert.equal(projected.interactionTarget.name,'关注对象');assert.deepEqual(projected.activeRoles.map(x=>x.entity_ref),['npc']);assert.deepEqual(projected.excludedRoles.map(x=>x.entity_ref),['absent']);
 const prompt=worldlinePromptMaterial(bundle);assert.match(prompt,/当前互动对象：关注对象/);assert.match(prompt,/不改变用户身份/);assert.match(prompt,/本世界线不引入：排除角色/);assert.doesNotMatch(prompt,/status_profile|role_rules/);
});

test('conditional roles fail closed until the canonical condition service matches',()=>{
 const bundle=fixture(),value=config();value.role_rules=[{entity_ref:'npc',presence:'conditional',condition_ref:'condition.test'}];bundle.state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:{...value,role_rules:JSON.stringify(value.role_rules),feature_gates:JSON.stringify(value.feature_gates),status_profile:JSON.stringify(value.status_profile)}}};
 assert.equal(readWorldlineConfig(bundle).role_rules[0].presence,'conditional');assert.equal(projectWorldlineConfig(bundle).activeRoles.length,0);assert.equal(projectWorldlineConfig(bundle).unknownConditionalRoles.length,1);assert.equal(projectWorldlineConfig(bundle,{conditionStates:{'condition.test':'matched'}}).activeRoles.length,1);
});

test('world configuration writes one Matrix record and refuses stale revisions',async()=>{
 const bundle=fixture(),calls=[],service=createWorldlineConfigService({read:async()=>bundle,commit:async input=>{calls.push(input);return {...bundle,state:structuredClone(bundle.state),revision:5};}});
 const current=config(),changes=service.changes(current);assert.equal(changes[0].tableId,WORLDLINE_TABLE);const values=worldlineFromValues(changes[0].values);assert.equal(values.interaction_target_ref,'npc');
 const stale=config();stale.revision=2;await assert.rejects(()=>service.save(stale),{code:'WORLDLINE_STALE'});current.revision=1;await service.save(current);assert.equal(calls.length,1);assert.equal(calls[0].expectedRevision,4);assert.equal(calls[0].schema[0].id,WORLDLINE_TABLE);
 const snapshot=await service.readSnapshot();assert.equal(snapshot.contextKey,'synthetic');
 bundle.contextKey='second-chat-same-revision';
 await assert.rejects(()=>service.save({...snapshot.config,feature_gates:{'physiology.excretion':true}},{contextKey:snapshot.contextKey}),{code:'WORLDLINE_STALE'});
 assert.equal(calls.length,1);
});

test('an absent worldline role may reference a package definition without creating the entity',()=>{
 const bundle=fixture(),value=config();value.role_rules=[{entity_ref:'pack:missing-role',label:'世界包排除角色',presence:'absent'}];
 const projected=projectWorldlineConfig({state:bundle.state},{}); // no world record: the default has no custom rules
 value.role_rules[0].priority=0;bundle.state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:{...value,feature_gates:JSON.stringify(value.feature_gates),role_rules:JSON.stringify(value.role_rules),status_profile:JSON.stringify(value.status_profile)}}};
 const result=projectWorldlineConfig(bundle);assert.equal(result.excludedRoles[0].name,'世界包排除角色');assert.equal(result.activeRoles.length,0);assert.match(worldlinePromptMaterial(bundle),/世界包排除角色/);
});
test('invalid role rules and unknown feature values fail closed',()=>{
 assert.throws(()=>normalizeWorldlineConfig({role_rules:[{entity_ref:'npc',presence:'conditional'}]}),{code:'WORLDLINE_CONFIG'});
 assert.throws(()=>normalizeWorldlineConfig({role_rules:[{entity_ref:'npc',presence:'present'},{entity_ref:'npc',presence:'absent'}]}),{code:'WORLDLINE_CONFIG'});
 assert.throws(()=>normalizeWorldlineConfig({feature_gates:{test:{unknown:true}}}),{code:'WORLDLINE_CONFIG'});
 assert.throws(()=>normalizeWorldlineConfig({feature_gates:{'physiology.refractory':'true'}}),{code:'WORLDLINE_CONFIG'});
});

test('journey profile is tisya-world-defined, supports NPC fields, conditions and progress without arbitrary markup',()=>{
 const profile=normalizeJourneyStatusProfile({id:'world.custom.status',title:'自定义状态',compact:true,sections:[
  {id:'npc',title:'关注角色',layout:'hero',fields:[{id:'age',label:'年龄',source:'interaction',field:'age',type:'number'},{id:'progress',label:'进度',source:'interaction',table:'T_CHAR_DOSSIER',field:'progress',type:'progress',min:0,max:100}]},
  {id:'world',title:'世界',layout:'chips',visible_if:{condition_ref:'condition.world'},fields:[{id:'worldline',label:'世界线',source:'world',field:'worldline_ref',type:'text'}]}
 ]});
 const view=projectJourneyStatus(fixture(),config(),profile,{conditionStates:{'condition.world':'matched'}});assert.equal(view.sections.length,2,JSON.stringify(view));assert.equal(view.sections[0].fields[0].value,19);assert.equal(view.sections[0].fields[1].value,35);assert.equal(view.sections[1].fields[0].value,'world.test');
 const hidden=projectJourneyStatus(fixture(),config(),profile);assert.equal(hidden.sections.length,1);
 assert.throws(()=>normalizeJourneyStatusProfile({id:'bad',title:'x',sections:[{id:'x',fields:[{id:'x',label:'x',source:'interaction',field:'age',type:'script'}]}]}),{code:'JOURNEY_PROFILE'});
});

test('journey profiles cannot bypass dossier lock levels or disclosure rules',()=>{
 const bundle=fixture(),configValue=config();bundle.state.schema={T_CHAR_DOSSIER:{fields:[{key:'name',type:'TEXT'},{key:'private_note',type:'TEXT',lock_level:'D'}]}};bundle.state.tables.T_CHAR_DOSSIER.n.values.row_uuid='n';bundle.state.tables.T_CHAR_DOSSIER.n.values.private_note='隐藏内容';
 const profile={id:'privacy.test',title:'权限',sections:[{id:'npc',title:'NPC',fields:[{id:'name',label:'名称',source:'interaction',field:'name',type:'text'},{id:'private',label:'秘密',source:'interaction',field:'private_note',type:'text'}]}]};
 let view=projectJourneyStatus(bundle,configValue,profile);assert.deepEqual(view.sections[0].fields.map(x=>x.id),['name']);
 bundle.state.tables.M_ACCESS_RULES={rule:{values:{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'n',owner_field:'name',audience_kind:'character',decision:'allow',value_state:'known'}}};view=projectJourneyStatus(bundle,configValue,profile);assert.equal(view.empty,true);
});

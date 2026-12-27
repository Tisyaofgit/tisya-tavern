import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitializationService} from '../engine/initialization-service.mjs';
import {defaultWorldlineConfig} from '../engine/worldline-config.mjs';

function identityMock(){
 const calls=[];let revision=1;return {calls,read:()=>({revision}),createFromOrigin:async ref=>{calls.push(['origin',ref]);revision++;return {id:'persona-existing',reference:ref};},createFromMatrix:async creation=>{calls.push(['create',creation]);revision++;return {id:'persona-new',reference:{entityId:'new-user'}};},select:async input=>{calls.push(['select',input]);revision++;return {active:input.id};}};
}
function worldlineMock(config){const calls=[];return {calls,read:async()=>config,save:async next=>{calls.push(next);return {...next,user_ref:next.user_ref};}};}

test('existing origin initialization preserves selected NPC as a separate interaction target',async()=>{
 const identity=identityMock(),config={...defaultWorldlineConfig(),user_ref:'old-user',interaction_target_ref:'npc-focus'},worldline=worldlineMock(config),service=createInitializationService({identity,worldline});
 const plan=service.plan({config,bundle:{state:{tables:{T_SYS_ENTITIES:{npc:{values:{name:'NPC'}},'old-user':{values:{name:'用户'}}}}}},userMode:'existing',originRef:{entityId:'old-user'}});assert.equal(plan.interaction_target_ref,'npc-focus');
 const result=await service.execute({...plan,userMode:'existing',originRef:{entityId:'old-user'}});assert.equal(result.personaId,'persona-existing');assert.equal(result.interaction_target_ref,'npc-focus');assert.equal(worldline.calls.at(-1).user_ref,'old-user');assert.equal(identity.calls.filter(x=>x[0]==='select').length,1);
});

test('new user reuses the full Matrix creation receipt before persona selection and config update',async()=>{
 const identity=identityMock(),config={...defaultWorldlineConfig(),interaction_target_ref:'npc-focus'},worldline=worldlineMock(config),service=createInitializationService({identity,worldline}),creation={draft:{format:'tisya.matrix-creation/1'},receipt:{state:{}}};
 const result=await service.execute({config,bundle:{state:{tables:{}}},userMode:'new',creation});assert.equal(result.reference.entityId,'new-user');assert.equal(worldline.calls.at(-1).user_ref,'new-user');assert.deepEqual(identity.calls.map(x=>x[0]),['create','select']);
});

test('world config failure after confirmed identity save remains an explicit recovery error',async()=>{
 const identity=identityMock(),config=defaultWorldlineConfig(),worldline={read:async()=>config,save:async()=>{throw Error('synthetic save failure');}},service=createInitializationService({identity,worldline});
 await assert.rejects(()=>service.execute({config,bundle:{state:{tables:{}}},userMode:'existing',originRef:{entityId:'user'}}),error=>error.code==='INITIALIZATION_WORLDLINE_PENDING');
});

test('plan rejects missing origin or incomplete full dossier',()=>{
 const service=createInitializationService({identity:identityMock()});
 assert.throws(()=>service.plan({config:defaultWorldlineConfig(),bundle:{state:{tables:{}}},userMode:'existing'}),{code:'INITIALIZATION_ORIGIN_REQUIRED'});
 assert.throws(()=>service.plan({config:defaultWorldlineConfig(),bundle:{state:{tables:{}}},userMode:'new'}),{code:'INITIALIZATION_DRAFT_REQUIRED'});
});

test('L05 executes the selected origin directly from the preview and rejects conflicting overrides',async()=>{
 const identity=identityMock(),config=defaultWorldlineConfig(),service=createInitializationService({identity});
 const prepared=service.plan({config,bundle:{state:{tables:{}}},userMode:'existing',originRef:{entityId:'selected'}});
 await service.execute(prepared);
 assert.deepEqual(identity.calls[0],['origin',{entityId:'selected'}]);
 await assert.rejects(service.execute({...prepared,userMode:'new'}),{code:'INITIALIZATION_PLAN_CHANGED'});
 assert.equal(identity.calls.length,2);
});

test('L05 reuses the same active identity and rejects a stale world before creating a persona',async()=>{
 const identity=identityMock(),config={...defaultWorldlineConfig(),user_ref:'actor'},worldline=worldlineMock(config);
 const originRef={database:true,entityId:'actor',dossierId:'own',contextKey:'here'};
 identity.read=()=>({revision:1,active:'slot',personas:[{id:'slot',descriptor:{tisyaMatrixOrigin:originRef}}]});
 const s=createInitializationService({identity,worldline});
 const plan=s.plan({config,userMode:'existing',originRef});
 assert.equal((await s.execute(plan)).personaId,'slot');assert.equal(worldline.calls.length,0);
 config.revision++;
 await assert.rejects(s.execute(plan),{code:'INITIALIZATION_STALE'});assert.equal(identity.calls.length,0);
});

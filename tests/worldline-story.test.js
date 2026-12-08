import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlineMatrixReader} from '../engine/worldline-matrix.mjs';
import {createWorldlineStoryRuntime,syncWorldlineEffects} from '../engine/worldline-story.mjs';
import {createEffectRuntime} from '../engine/effect-runtime.mjs';
import {defaultWorldlineConfig,worldlineValues,WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs';

function fixture(storyBinding=null){
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.story',version:'1.0.0',characters:[{id:'hero',label:'主角',binding:'user'}],resources:[{id:'portrait',kind:'portrait'},{id:'calm',kind:'expression'},{id:'bgm',kind:'music'},{id:'voice',kind:'voice'}],bindings:[{role:'character.hero',default:true,use:'portrait'},{match:{role:'character.hero',field:'emotion',equals:'平静'},use:'calm'},{match:{role:'character.hero',field:'emotion',equals:'平静'},use:'voice'},{default:true,use:'bgm'}],effects:[{id:'mist',preset:'fade',duration:123}],panels:[],forms:[],blocks:[]});const state={runtime:{scope:{}},schema:{T_CHAR_DOSSIER:{fields:[{key:'name',type:'TEXT'},{key:'life_stage',type:'TEXT'}]}},tables:{T_SYS_ENTITIES:{hero:{values:{name:'角色A',origin_record_ref:'origin'}}},M_FIELD_REFERENCES:{origin:{values:{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'hero',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier'}}},T_CHAR_DOSSIER:{dossier:{values:{name:'角色A',life_stage:'青年'},states:{name:'known',life_stage:'known'}}}}};state.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{values:worldlineValues({...defaultWorldlineConfig(),user_ref:'hero'})}};const bundle={state},reader=createWorldlineMatrixReader({workspace,read:async()=>bundle,getStoryBinding:()=>storyBinding}),calls=[],audio={state:()=>({track:calls.includes('world.story:bgm')?'world.story:bgm':null,ambience:null}),play:async row=>calls.push(row.id),sfx:async row=>{calls.push(row.id);return true;}};const story=createWorldlineStoryRuntime({workspace,reader,read:async()=>bundle,mediaAtlas:{view:()=>({targets:[{entity:'hero',table:'T_CHAR_DOSSIER',label:'角色A'}]})},resolveResource:async resource=>'blob:'+resource.id,audio,getStoryBinding:()=>storyBinding});return {workspace,story,calls,bundle};
}

test('package effects inherit registered presets and are revoked when the package disappears',()=>{
 const f=fixture(),document=new Window().document,runtime=createEffectRuntime({document});let ids=syncWorldlineEffects(f.workspace,runtime);assert(ids.has('world.story:mist'));assert.equal(runtime.definition('world.story:mist').duration,123);f.workspace.removePackage('world.story');ids=syncWorldlineEffects(f.workspace,runtime,ids);assert.equal(runtime.definition('world.story:mist'),null);assert(runtime.definition('fade'));runtime.dispose();
});

test('story runtime resolves a display role to the basepoint dossier, live emotion media and deduplicated BGM',async()=>{
 const f=fixture(),result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:'门口'});assert.equal(result.role,'character.hero');assert(result.images.some(row=>row.use==='portrait'&&row.id==='world.story:portrait'));assert(result.images.some(row=>row.use==='expression'&&row.id==='world.story:calm'));assert.equal(result.audio[0].id,'world.story:bgm');await f.story.playAudio(result.audio[0]);await f.story.playAudio(result.audio[0]);assert.deepEqual(f.calls,['world.story:bgm']);
});

test('story identity binding overrides a stale worldline user reference',async()=>{
 const f=fixture({database:true,entityId:'hero',dossierId:'dossier'});f.bundle.state.tables[WORLDLINE_TABLE][WORLDLINE_RECORD].values.user_ref='stale-user';const result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:''});assert.equal(result.role,'character.hero');assert(result.images.some(row=>row.id==='world.story:portrait'));
});


test('character voice follows role and emotion bindings and uses the SFX channel instead of the BGM playlist',async()=>{
 const f=fixture(),result=await f.story.resolveBlock({blockId:'dialogue',slot:'body',role:'角色A',emotion:'平静',title:'门口'}),voice=result.audio.find(row=>row.use==='voice');assert.equal(voice.id,'world.story:voice');assert.equal(voice.url,'blob:world.story:voice');assert(await f.story.playAudio(voice));assert.deepEqual(f.calls,['world.story:voice']);await f.story.playAudio(result.audio.find(row=>row.use==='music'));assert.deepEqual(f.calls,['world.story:voice','world.story:bgm']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {listWorldlineOpenings,applyWorldlineOpening,selectedWorldlineOpening} from '../engine/worldline-openings.mjs';
import {defaultWorldlineConfig,normalizeWorldlineConfig,worldlineValues,worldlineFromValues} from '../engine/worldline-config.mjs';

test('worldline choices come from archive, package openings and Matrix time instead of a fake default',()=>{
 const workspace=createWorldlineWorkspace();workspace.importPackage({id:'world.era',version:'1.0.0',openings:[{id:'ash-age',label:'灰烬纪',era:'第三纪',time:{year:312},worldline_ref:'world.era.ash'}],resources:[],bindings:[],panels:[],forms:[],blocks:[]});const bundle={revision:9,state:{tables:{X_WORLD_CLOCKS:{clock:{values:{name:'王城历',year:312,era:'第三纪'}}},T_DYN_SCENE_SPACE:{scene:{values:{name:'港口',era:'航海时代',year:120}}}}}},rows=listWorldlineOpenings({bundle,workspace,archiveName:'合成聊天存档'});assert.deepEqual(rows.map(row=>row.source),['archive','package','matrix','matrix']);assert.equal(rows[0].worldline_ref,'archive');assert.equal(rows[1].era,'第三纪');let config=applyWorldlineOpening(defaultWorldlineConfig(),rows[1]);config=normalizeWorldlineConfig(config);assert.equal(config.worldline_ref,'world.era.ash');assert.equal(config.opening_ref,'world.era:ash-age');assert.equal(worldlineFromValues(worldlineValues(config)).opening_ref,'world.era:ash-age');assert.equal(selectedWorldlineOpening(config,rows).id,'world.era:ash-age');assert.equal(defaultWorldlineConfig().worldline_ref,'');
});

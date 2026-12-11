import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import BUILTIN from '../data/tag-system/builtin.json' with {type:'json'};
import {fateEffectLibrary,fateEffectChanges,fateFieldLabel,installFateEffects,applyFateTagEffects,fateEffectPrompt,FATE_TASK_PRESETS} from '../engine/fate-effects.mjs';
import {advanceOffstage} from '../engine/offstage-life.mjs';

function fixture(){
 const engine=new Runtime(initializeState(catalog,{session_ref:'fate-test',branch_ref:'main',world_ref:'GLOBAL'}));engine.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1};
 engine.newRecord('T_SYS_ENTITIES',{kind:'character',name:'合成主控',origin_record_ref:'origin'},'entity-main');
 engine.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:'entity-main',owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier-main',reference_kind:'record',resolution_status:'resolved'},'origin');
 engine.newRecord('T_CHAR_DOSSIER',{name:'合成主控'},'dossier-main');return engine;
}

test('built-in tag effects stay numeric, explicit and free of duplicate aliases',()=>{
 const library=fateEffectLibrary(BUILTIN),changes=fateEffectChanges(library,['nsfw.erotic_push_pull','dynamic.reconciliation']);
 assert.equal(library.tags.length,BUILTIN.tags.length);
 assert(changes.some(row=>row.field==='desire.lust'&&row.delta===1));
 assert(changes.some(row=>row.field==='conflict.hatred'&&row.delta===-1));
 assert.equal(fateFieldLabel('desire.lust'),'重欲');
 const prompt=fateEffectPrompt({library,state:{},selectedIds:['nsfw.erotic_push_pull']});
 assert.match(prompt,/FATE.EFFECTS/);assert.doesNotMatch(prompt,/贪色|情欲|占有欲/);
});

test('tag deltas enter real offstage rules and threshold events stay unique per cycle',()=>{
 const engine=fixture(),library=fateEffectLibrary(BUILTIN);installFateEffects(engine,{worldRef:'GLOBAL',subjectRef:'entity-main'});
 const results=[];
 for(let turn=0;turn<10;turn++)results.push(applyFateTagEffects(engine,library,['nsfw.erotic_push_pull'],{subjectRef:'entity-main'}));
 assert(results.every(([row])=>row.result.status==='COMMITTED'));
 assert.equal(results[0][0].result.result.after,1);
 assert.equal(results[9][0].result.result.pushed,true);
 assert.equal(Object.keys(engine.rows('T_DYN_EVENTS')).length,0);
 assert.equal(Object.keys(engine.rows('T_SYS_OFFSTAGE_ADVANCES')).length,0);
 const advance=advanceOffstage(engine,0,60),tasks=Object.values(engine.rows('T_DYN_TASKS'));
 assert.equal(results.length,10);assert.equal(tasks.length,1);
 assert.equal(tasks[0].values.name,FATE_TASK_PRESETS['desire.lust'].name);
 assert.equal(advance.tasks_created,0);
});

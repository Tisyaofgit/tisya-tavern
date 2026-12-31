import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeState} from '../engine/materials.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {tableMap,tableDetail} from '../tools/architecture/table-map.mjs';
import {tableLinks} from '../tools/architecture/table-links.mjs';

const report=tableMap();
const info=id=>tableDetail(report,id);
const targets=(id,key)=>info(id).outbound.filter(l=>l.field===key).map(l=>l.to).sort();

test('blank Matrix coverage includes extensions, proposal owners and the three internal indexes exactly once',()=>{
 const state=initializeState(catalog);
 assert.deepEqual(report.errors,[]);
 assert.deepEqual(report.tables.map(t=>t.id).sort(),Object.keys(state.schema).sort());
 assert.equal(report.summary.fields,Object.values(state.schema).reduce((sum,t)=>sum+t.fields.length,0));
 assert.equal(report.summary.parameters,state.definition_meta.parameter_bindings.length);
 assert.equal(report.summary.derivations,state.definition_meta.derivations.length);
 assert.equal(report.summary.forms,6);
 assert.equal(report.summary.columns,42);
 for(const row of report.tables){
  assert.ok(report.routes[row.domain].paths.length>0);
  for(const id of row.requires)assert.ok(info(id).table.usedBy.includes(row.id));
  if(row.policy==='program'){
   assert.equal(row.writable,0);
   assert.equal(row.foundation,null);
  }
 }
 assert.equal(info('T_PROP_PREFERENCES').table.reply,'proposals');
 assert.equal(info('T_CHAR_HABITS').table.source,'extension');
 assert.equal(info('X_ATLAS_WRITE_QUEUE').table.policy,'program');
 assert.ok(info('T_STATIC_ORGANIZATIONS').table.archiveRoot);
 assert.equal(info('T_STATIC_ORGANIZATIONS').table.foundation.id,'tisya.organizations');
 assert.ok(!info('T_STATIC_ITEMS_SKILLS').table.foundation.columns.includes('identified_full_desc'));
 assert.equal(info('T_DYN_TASKS').table.foundation,null);
 assert.throws(()=>info('DLC_NOT_INSTALLED'),/UNKNOWN_TABLE/);
 assert.throws(()=>info('X_PHONE_DESK'),/UNKNOWN_TABLE/);
 assert.ok(report.onDemand.some(g=>g.tables.includes('X_PHONE_DESK')));
 assert.ok(report.separate.some(g=>g.tables.includes('X_EVENT_QUESTS')));
});

test('field edges distinguish list storage, alternatives, aliases, selectors and projection inputs',()=>{
 assert.deepEqual(targets('T_DYN_HOLDINGS_INVENTORY','owner_ref'),['M_LIST_VALUES','T_SYS_ENTITIES']);
 assert.deepEqual(targets('T_CHAR_DOSSIER','current_location_ref'),['T_STATIC_PLACES']);
 assert.deepEqual(targets('X_MEDIA_ALBUMS','ownerId'),['T_SYS_ENTITIES','X_SOCIAL_ACCOUNTS']);
 assert.deepEqual(targets('T_DYN_SCENE_SPACE','season_cycle'),['M_WORLD_TIME','T_STATIC_CALENDAR_CYCLES','T_SYS_TIME_ANCHORS']);
 assert.ok(targets('T_CHAR_DOSSIER','short_term_plans').includes('T_SYS_ENTITIES'));
 const org=info('T_STATIC_ORGANIZATIONS').outbound.filter(l=>l.field==='headquarters_ref');
 assert.equal(org.length,1);
 assert.deepEqual(org[0].evidence.map(e=>e.kind).sort(),['ref','reference']);
 assert.ok(report.links.some(l=>l.type==='dynamic'&&l.to==='@target_table'));
 assert.ok(report.links.some(l=>l.type==='registry'&&l.to==='enum_sets'));
 assert.ok(report.common.fields.includes('scope_world_id'));
 assert.ok(!report.tables.some(t=>t.id==='@COMMON'));
 assert.ok(report.unbound.some(r=>r.field==='parent_ref'));
});

test('local and reciprocal data links are not book dependency cycles',()=>{
 assert.deepEqual(targets('T_DYN_TASKS','prerequisite_ref'),['T_DYN_TASKS']);
 assert.deepEqual(targets('T_DYN_CLUES','related_timer_ref'),['T_DYN_TIMERS']);
 assert.deepEqual(targets('T_DYN_TIMERS','clue_ref'),['T_DYN_CLUES']);
 const timer=info('T_DYN_TIMERS');
 const inputs=timer.outbound.find(l=>l.field==='remaining').evidence.filter(e=>e.kind==='source');
 assert.deepEqual(inputs.map(e=>e.key).sort(),['due_time','due_turn','time_basis']);
 assert.equal(timer.table.derived.find(d=>d.field==='remaining').provider,'explicit_execution_context');
});

test('broken declarations fail review without treating registry namespaces as tables',()=>{
 const errors=[];
 tableLinks({common_fields:[],tables:[{id:'a',fields:[
  {key:'b',ref:'unknown'},{key:'b'},{key:'c',ref:'enum_sets'},{key:'d',registry_ref:'mistyped'}
 ]}],relations:[],derivations:[{table_id:'a',field_key:'c',sources:[{table_id:'a',key:'lost'}]}],
 parameter_bindings:[{table_id:'missing',field_key:'bad'}]},errors);
 assert.deepEqual(errors,['MISSING_TABLE a.b -> unknown','DUPLICATE_FIELD a.b','MISSING_TABLE a.d -> mistyped',
  'MISSING_FIELD a.lost','MISSING_FIELD missing.bad']);
});

import {compareMaster,section,keyIndex,unionState,writeRows} from '../tools/architecture/master-forms.mjs';
import {checkViewSources} from '../tools/architecture/master-views.mjs';
import {tableGuide} from '../tools/architecture/table-guide.mjs';

test('the audit never splits escaped IDs or interprets the master as executable source',()=>{
 const data='\n〖字段起〗\n[]\n〖字段止〗';
 assert.equal(section(data,'字段'),'[]');
 assert.throws(()=>section(data+data,'字段'),/MASTER_SECTION/);
 assert.throws(()=>section(data,'表单'),/MASTER_SECTION/);
 const a={tag:'创世',table:'origin.character.history',key:'名称',code:'创世.origin\\.character\\.history.名称'};
 const b={...a,tag:'基础',code:'基础.origin\\.character\\.history.名称'};
 const errors=[];
 const {codes,groups}=keyIndex([b,a],errors);
 assert.deepEqual(errors,[]);
 assert.equal(codes.get(a.code),a);
 assert.deepEqual(groups.get('创世').get('origin.character.history'),[a]);
 keyIndex([a,a],errors);
 assert.equal(errors.length,1);
 const failed=[];
 checkViewSources(()=>'{BAD_PRIVATE_CANARY',[],failed);
 assert.ok(failed.some(e=>e.startsWith('MASTER_VIEW_SECTION')));
 assert.doesNotMatch(JSON.stringify(failed),/PRIVATE_CANARY/);
});

test('the master union is temporary, preserves primary rows and selects emitted rows only',()=>{
 const cold=initializeState(catalog);
 const errors=[],{state,extraTables,extraColumns}=unionState(errors);
 assert.deepEqual(errors,[]);
 assert.equal(Object.keys(state.schema).length,231);
 assert.equal(extraTables.length,6);
 assert.equal(extraTables.reduce((n,t)=>n+t.count,0),42);
 assert.equal(extraColumns.length,32);
 assert.equal(new Set(extraColumns.map(c=>c.id)).size,8);
 for(const [id,t] of Object.entries(cold.schema))
  assert.deepEqual(state.schema[id].fields.slice(0,t.fields.length),t.fields);
 assert.equal(cold.schema.X_PHONE_DIRECTORY,undefined);
 assert.deepEqual(Object.values(state.tables).flatMap(Object.keys),[]);
 const rows=writeRows(state);
 assert.equal(rows.length,127);
 assert.equal(rows.reduce((n,r)=>n+r.fields.length,0),1687);
 const included=(id,n,key)=>rows.find(t=>t.id===id).fields.some(([row,name])=>n===row&&name===key);
 assert.ok(included('T_STATIC_FACILITIES',9,'staff_slots'));
 assert.ok(!included('T_DYN_RUMORS',8,'origin_ref'));
 assert.ok(!rows.some(t=>t.id==='X_PHONE_DIRECTORY'));
 assert.equal(included('T_CHAR_DOSSIER',34,'hairstyle'),true);
 const guide=tableGuide(report);
 assert.ok(guide.includes('物品技能外观（4）'));
 assert.doesNotMatch(guide,/undefined|PRIVATE_CANARY/);
});

test('typed master files reproduce the pinned edition and keep runtime additions separate',()=>{
 const {errors,summary,outside,index}=compareMaster();
 assert.deepEqual(errors,[]);
 assert.deepEqual([summary.views,summary.keys,summary.schemas,summary.columns,summary.sheets,summary.writeRows],
  [472,6255,231,3481,127,1687]);
 assert.equal(summary.direct+summary.masterOnly,summary.keys);
 assert.equal(new Set(outside.map(t=>t.id)).size,outside.length);
 assert.ok(outside.some(t=>t.id==='X_EVENT_POOL_USAGE'));
 assert.ok(!index.some(t=>t.table==='X_EVENT_POOL_USAGE'));
 assert.equal(index.find(t=>t.code==='库.T_STATIC_ITEMS_SKILLS.material').foundation,'tisya.assets');
});

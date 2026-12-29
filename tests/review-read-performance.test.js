import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewRows,reviewCatalog,reviewRequirements} from '../engine/review-workflow.mjs';
import {matrixRecordVisible} from '../engine/prompt-boundary.mjs';
import {reviewPreviewInput,reviewPreview} from '../engine/review-preview.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const row=(values,metadata={})=>({values,states:{},metadata});
const entry=(id,values)=>row({record_id:id,table_id:'A',...values});
const owner=owner_row_uuid=>row({owner_table:'A',owner_row_uuid,owner_field:'name'});
function fixture(){
 const state={runtime:{scope:{world_ref:'W',branch_ref:'B',session_ref:'S'}},tables:{
  A:{a:row({name:'a'}),b:row({name:'b'}),c:row({name:'c'}),d:row({name:'d'}),e:row({name:'e'}),
   h:row({name:'h',deleted:true}),f:row({name:'f'},{phone_projection:true}),g:row({name:'g'})},
  D:{allowed:owner('a'),blocked:owner('b'),self:row({owner_table:'D',owner_row_uuid:'self'})},
  X_RECORD_META:{a:entry('a',{scope_world_id:'W'}),b:entry('b',{scope_world_id:'V'}),c:entry('c',{scope_branch_id:'Q'}),
   d:entry('d',{scope_session_id:'K'}),e:entry('e',{record_status:'废弃'}),g:entry('g',{scope_world_id:'GLOBAL'})}
 }};
 state.schema=Object.fromEntries(Object.keys(state.tables).map(id=>[id,{id,fields:(id==='D'?['owner_table','owner_row_uuid','owner_field']:['name','other']).map(key=>({key,type:'TEXT'}))}]));
 return state;
}
test('one index per review handles owner recursion, scope changes and field requirements without broadening visibility',()=>{
 const state=fixture();
 function compare(expect,detail){
  const before=structuredClone(state),stats={indexBuilds:0},rows=reviewRows(state,stats);
  const requirements=reviewRequirements(state,{policy:{A:{cells:['name','other'],archive:['name']}}},state,{},rows);
  assert.deepEqual(requirements.map(r=>r.recordId),[...expect,...expect,...expect]);
  const actual=reviewCatalog(state,rows);
  assert.deepEqual(actual.map(v=>v.records.map(r=>r.id)),[expect,detail,[]]);
  for(const table of actual){
   const ids=Object.keys(state.tables[table.id]).filter(id=>matrixRecordVisible(state,table.id,id,{...state.runtime.scope,audience:'author'}));
   assert.deepEqual(table.records.map(r=>r.id),ids);
  }
  assert.equal(stats.indexBuilds,1);
  assert.strictEqual(rows('A'),rows('A'));
  actual[0].records[0].values.name='changed';assert.deepEqual(state,before);
 }
 compare(['a','g'],['allowed']);state.runtime.scope.world_ref='V';compare(['b','g'],['blocked']);
 state.tables.X_RECORD_META.b.values.record_status='废弃';compare(['g'],[]);
 state.runtime.scope.branch_ref='Q';state.runtime.scope.session_ref='K';compare(['c','d','g'],[]);
 state.tables.X_RECORD_META.b=entry('b',{scope_world_id:'GLOBAL'});compare(['b','c','d','g'],['blocked']);
});
test('a large per-read catalog enumerates metadata once for indexing plus its own table, no work for an empty policy',()=>{
 const state=fixture();
 for(let i=0;i<1000;i++){state.tables.A[i]=row({name:String(i)});state.tables.X_RECORD_META[i]=entry(String(i),{});}
 let reads=0;
 state.tables.X_RECORD_META=new Proxy(state.tables.X_RECORD_META,{ownKeys(t){reads++;return Reflect.ownKeys(t);}});
 const rows=reviewRows(state);
 assert.deepEqual(reviewRequirements(state,{},state,{},rows),[]);assert.equal(reads,0);
 assert.equal(reviewCatalog(state,rows)[0].records.length,1002);
 assert.ok(reads<=2);assert.equal(rows('A').length,1002);
});
test('preview payload excludes earlier patches and unrelated messages but validates identity and every required patch',()=>{
 const target={uid:'t',pre_turn_snapshot:{inverse_patch:[]}};
 const older={uid:'previous',pre_turn_snapshot:{inverse_patch:[{value:'PRIVATE_OLD'}]}};
 const job=entries=>reviewPreviewInput({state:fixture(),journal:{entries},secrets:'PRIVATE_DATA'},{uid:'t',cells:'',archive:'',extra:'PRIVATE_INPUT'},'scope');
 assert.doesNotMatch(JSON.stringify(job([older,target])),/PRIVATE_/);
 for(const entries of [[older],[target,target],[{...target,baseline:true}]]){
  assert.throws(()=>reviewPreview(job(entries)),{code:'SNAPSHOT_MISSING'});
 }
 assert.throws(()=>reviewPreview(job([older,target,{uid:'later'}])),{code:'SNAPSHOT_PATCH'});
});
test('review and display reporting only exports counts and fixed codes',()=>{
 for(const [b,code] of [[{},'OK'],[{staleDrops:1},'REVIEW_STALE'],[{failures:2},'REVIEW_TASK_ERROR']]){
  const report=safeRuntimeInspection({nativeGeneration:{history:{review:{...b,body:'PRIVATE_BODY',code:'PRIVATE_CODE',captionMatches:b.staleDrops,captionConflicts:b.failures,captionCode:'PRIVATE_CODE',sceneClockRows:b.failures,sceneClockCode:'PRIVATE_LABEL',indexBuilds:1}},displayRules:{refreshes:9,staticChecks:42,raw:'PRIVATE_RULE'}}});
  assert.equal(report.nativeGeneration.review.code,code);
  assert.equal(report.nativeGeneration.review.indexBuilds,1);
  assert.equal(report.nativeGeneration.review.captionMatches,b.staleDrops??0);
  assert.equal(report.nativeGeneration.review.captionConflicts,b.failures??0);
  assert.equal(report.nativeGeneration.review.captionCode,b.failures?'FORM_CAPTION_UNRESOLVED':b.staleDrops?'FORM_CAPTION_MATCH':null);
  assert.equal(report.nativeGeneration.review.sceneClockRows,b.failures??0);
  assert.equal(report.nativeGeneration.review.sceneClockCode,b.failures?'REVIEW_SCENE_TIME_READONLY':null);
  assert.equal(report.nativeGeneration.displayRules.staticChecks,42);
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/);
 }
});

test('mixed form diagnostics expose only counts and fixed codes',()=>{
 const report=review=>safeRuntimeInspection({nativeGeneration:{history:{review}}}).nativeGeneration.review;
 const v=report({activeDirectives:4,scopedDirectives:3,strengthDirectives:2,preferenceCode:'PRIVATE_DIRECTIVE',toCells:2,toArchive:1,duplicateCopies:1,optionalCitations:3,archiveCitationErrors:1,subject:'PRIVATE_TARGET',routeCode:'PRIVATE_LABEL',citationCode:'PRIVATE_EVIDENCE'});
 assert.equal(v.preferenceCode,'TEXT_PREFERENCES_ACTIVE');assert.equal(v.scopedDirectives,3);assert.equal(v.strengthDirectives,2);
 assert.equal(v.toCells,2);assert.equal(v.toArchive,1);assert.equal(v.duplicateCopies,1);
 assert.equal(v.routeCode,'REVIEW_FORM_ROUTED');assert.equal(v.optionalCitations,3);
 assert.equal(v.citationCode,'ARCHIVE_EVIDENCE');assert.doesNotMatch(JSON.stringify(v),/PRIVATE_/);
 assert.equal(report({}).routeCode,null);assert.equal(report({}).citationCode,null);
 assert.equal(report({optionalCitations:1}).citationCode,'REVIEW_CITATION_OPTIONAL');
});

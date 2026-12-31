import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState,materials} from '../engine/materials.mjs';
import {acceptReply} from '../engine/reply.mjs';
import {recallCharacterFragments} from '../engine/character-knowledge.mjs';
const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
const scope={audience:'character',subject_ref:'a',branch_ref:'main'};
function fixture(){
 const e=new Runtime(initializeState(catalog,{branch_ref:'main'}));
 for(const [id,name]of [['a','阿青'],['b','阿白']]){e.newRecord('T_CHAR_DOSSIER',{name},'d-'+id);e.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'d-'+id,reference_kind:'record'},'o-'+id);e.newRecord('T_SYS_ENTITIES',{kind:'character',name,origin_record_ref:'o-'+id},id);}
 e.newRecord('T_STATIC_FACTS',{name:'后台命题标题',proposition:'BACKEND_TRUE_SECRET'},'f');
 e.newRecord('T_DYN_EVENTS',{title:'BACKEND_EVENT_TITLE',spine_digest:'BACKEND_EVENT_FACT',multi_party_psychology:'OTHER_PRIVATE_PSYCHOLOGY'},'event');
 e.newRecord('T_DYN_COGNITION',{name:'BACKEND_COG_TITLE',subject_ref:'a',target_fact_ref:'f',event_ref:'event',epistemic_level:'K1',subjective_belief:'他只听到门后响了一声',belief_truth_status:'部分正确'},'a-cog');
 e.newRecord('T_DYN_COGNITION',{name:'OTHER_COG_TITLE',subject_ref:'b',epistemic_level:'K3',subjective_belief:'OTHER_COG_PRIVATE'},'b-cog');
 e.newRecord('T_DYN_COGNITION',{name:'K0_TITLE_SECRET',subject_ref:'a',target_fact_ref:'f',epistemic_level:'K0',subjective_belief:'K0_BACKEND_VALUE'},'unseen');
 e.newRecord('T_DYN_EVENT_PARTICIPANTS',{event_ref:'event',entity_ref:'a',role:'witness',then_understanding:'他以为有人经过',psychology:'他有些疑惑'},'pa');
 e.newRecord('T_DYN_EVENT_PARTICIPANTS',{event_ref:'event',entity_ref:'b',role:'participant',psychology:'OTHER_PARTICIPANT_SECRET'},'pb');
 return e;
}
const all=slots=>Object.values(slots).join('\n');
test('explicit character sees their actual clue and own interpretation, never other minds or K0/backend facts',()=>{
 const e=fixture(),text=all(materials(e,scope));
 for(const expected of ['他只听到门后响了一声','他以为有人经过','他有些疑惑'])assert(text.includes(expected));
 for(const hidden of ['BACKEND_TRUE_SECRET','BACKEND_EVENT_TITLE','BACKEND_EVENT_FACT','OTHER_PRIVATE_PSYCHOLOGY','OTHER_COG_PRIVATE','OTHER_PARTICIPANT_SECRET','K0_TITLE_SECRET','K0_BACKEND_VALUE','BACKEND_COG_TITLE'])assert(!text.includes(hidden),hidden);
 const author=all(materials(e,{...scope,audience:'author'}));for(const value of ['BACKEND_TRUE_SECRET','OTHER_PRIVATE_PSYCHOLOGY','OTHER_COG_PRIVATE'])assert(author.includes(value),value);
});
test('confirmed K3 permits its exact fact; confidence, mistaken K3 and cross-branch cognition do not',()=>{
 const e=fixture();e.set('T_DYN_COGNITION#a-cog.epistemic_level','K3');e.set('T_DYN_COGNITION#a-cog.belief_truth_status','错误');assert(!all(materials(e,scope)).includes('BACKEND_TRUE_SECRET'));
 e.set('T_DYN_COGNITION#a-cog.belief_truth_status','正确');assert(all(materials(e,scope)).includes('BACKEND_TRUE_SECRET'));
 e.data.runtime.scope.branch_ref='other';e.newRecord('T_STATIC_FACTS',{name:'另一命题',proposition:'SECOND_SECRET'},'f2');e.newRecord('T_DYN_COGNITION',{name:'另一分支确认',subject_ref:'a',target_fact_ref:'f2',epistemic_level:'K3',belief_truth_status:'正确'},'foreign');e.data.runtime.scope.branch_ref='main';assert(!all(materials(e,scope)).includes('SECOND_SECRET'));
});
test('child record reference names obey the same character field boundary',()=>{
 const e=fixture();e.newRecord('M_CONDITIONS',{owner_table:'T_DYN_COGNITION',owner_row_uuid:'a-cog',owner_field:'understanding_scope',narrative:'仅听到声音'},'understanding');e.set('T_DYN_COGNITION#a-cog.understanding_scope','understanding');
 const text=all(materials(e,scope));assert(!text.includes('BACKEND_COG_TITLE'));assert(!text.includes('OTHER_COG_TITLE'));
});
function sourceFixture(){
 const e=fixture(),raw='<reply><title>纸条</title><body>1 阿青捡起纸条，只看清半个名字。\n\n2 门后那人想起另一张纸条，私下决定销毁证据。</body><cells/><archive/></reply>';
 acceptReply(e,raw,'m1');const own=e.rows('T_DYN_COGNITION')['a-cog'];own.metadata.archive_source={source_key:'main/m1@1',paragraphs:['P1']};
 const fragments=Object.entries(e.rows('T_SYS_SOURCE_FRAGMENTS')),allow=(paragraph,decision='allow')=>{const [id]=fragments.find(([,r])=>r.values.paragraph_id===paragraph);e.newRecord('M_ACCESS_RULES',{owner_table:'T_SYS_SOURCE_FRAGMENTS',owner_row_uuid:id,owner_field:'chunk_text',audience_kind:'character',audience_entity_ref:'a',permission:'read',decision},paragraph+'-'+decision);};
 return {e,allow};
}
test('provenance is not a read grant: character recall selects only explicitly readable known paragraphs before matching',()=>{
 const {e,allow}=sourceFixture();assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);allow('P1');allow('P2');
 const hits=recallCharacterFragments(e,'纸条',scope);assert.equal(hits.length,1);assert.deepEqual(hits[0].fragments.map(f=>f.paragraph_id),['P1']);assert.equal(hits[0].fragments[0].raw_block,e.data.runtime.sources['main/m1@1'].fragments[0].raw_block);
 assert.deepEqual(recallCharacterFragments(e,'销毁证据',scope),[]);const projected=all(materials(e,scope,'纸条'));assert(!projected.includes('销毁证据'));
 allow('P1','deny');assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);
});
test('K0 never gains source access from an event link or even a paragraph read grant',()=>{
 const {e,allow}=sourceFixture();allow('P1');e.set('T_DYN_COGNITION#a-cog.epistemic_level','K0');assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);
});
test('readable character fragments preserve integrity errors; author and reader retrieval remain complete',()=>{
 const {e,allow}=sourceFixture();allow('P1');assert(all(materials(e,{audience:'reader',subject_ref:'a',branch_ref:'main'},'纸条')).includes('销毁证据'));
 e.data.runtime.sources['main/m1@1'].fragments[0].raw_block+='corrupt';assert.throws(()=>recallCharacterFragments(e,'纸条',scope),/校验不一致/);
});
test('two form groups use one field catalog and keep empty-database current business creation surfaces',()=>{
 const e=new Runtime(initializeState(catalog)),form=materials(e,{}).tisya_material_cell_prompts;
 assert(form.includes('cells 可填写的表单：'));assert(form.includes('archive 可填写的表单：'));
 for(const table of ['T_SYS_ENTITIES','T_CHAR_DOSSIER','T_DYN_TASKS','T_DYN_ENTITY_STATE','T_DYN_EVENTS','T_DYN_COGNITION'])assert(form.includes('@TABLE('+e.data.schema[table].label+')\n'),table);
 assert.equal((form.match(/^\[FORM.ALL_TABLES\]$/gm)??[]).length,1);
 const labels=[...form.matchAll(/^【([a-z]+)】$/gm)].map(m=>m[1]);assert.equal(labels.length,38);assert.equal(labels.length,new Set(labels).size,'shared child fields are not duplicated');
});

import {characterRecordVisible,characterFieldVisible,characterCognitionProjection,indexedKnowledgeScope,cognitionEvidenceSummary} from '../engine/character-knowledge.mjs';
import {synchronizeCognitionLifecycle} from '../engine/offstage-life.mjs';
import {safeDataInspection} from '../inspection-report.js';

const C='T_DYN_COGNITION',F='T_STATIC_FACTS';
function witness(e=fixture()){
 e.set([C,'a-cog','epistemic_level',[]],'K3');
 e.set([C,'a-cog','belief_truth_status',[]],'正确');
 return e;
}
test('R06 a stale K3 cannot reopen a contested proposition through its title, reference, fields or material',()=>{
 const e=witness();
 for(const label of ['待核','已证伪','未确认','部分证实','已确认？仍须核实','确认中','自定义说明']){
  e.set([F,'f','validation_status',[]],label);
  assert(!characterRecordVisible(e.data,F,'f',scope));
  assert(!characterFieldVisible(e.data,F,'f','proposition',scope));
  for(const field of ['name','target_fact_ref'])assert(!characterFieldVisible(e.data,C,'a-cog',field,scope));
 }
 const s=all(materials(e,scope));
 assert.match(s,/他只听到门后响了一声/);
 assert.doesNotMatch(s,/BACKEND_TRUE_SECRET|后台命题标题|BACKEND_COG_TITLE/);
 assert.match(all(materials(e,{...scope,audience:'author'})),/BACKEND_TRUE_SECRET/);
 for(const label of ['已确认','已核实','已证实','已验证','确认属实']){
  e.set([F,'f','validation_status',[]],label);
  assert(characterRecordVisible(e.data,F,'f',scope));
  assert(!characterRecordVisible(e.data,F,'f',{...scope,subject_ref:'b'}));
 }
 for(const state of ['unknown','cleared','none','unset']){
  e.rows(F).f.states.validation_status=state;
  assert(!characterRecordVisible(e.data,F,'f',scope));
 }
});
test('R06 a same-person correction immediately retires only the old evidence, including explicit paragraph and clue lookups',()=>{
 const {e,allow}=sourceFixture();witness(e);allow('P1');
 e.newRecord('T_DYN_CLUES',{name:'private',visibility:'特定角色已知',cognition_change_ref:'a-cog'},'clue');
 assert.equal(recallCharacterFragments(e,'纸条',scope).length,1);
 assert(characterRecordVisible(e.data,'T_DYN_CLUES','clue',scope));
 e.newRecord(C,{name:'NEW_OPINION',subject_ref:'a',supersedes_ref:'a-cog',epistemic_level:'K1',subjective_belief:'我之前弄错了'},'new');
 for(const settled of [false,true]){
  if(settled)assert.equal(synchronizeCognitionLifecycle(e).superseded,1);
  assert.equal(cognitionEvidenceSummary(e.data).retired,1);
  assert(!characterRecordVisible(e.data,C,'a-cog',scope));
  assert(!characterRecordVisible(e.data,F,'f',scope));
  assert(!characterRecordVisible(e.data,'T_DYN_CLUES','clue',scope));
  assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);
  const slots=all(materials(e,scope,'纸条'));
  assert.doesNotMatch(slots,/BACKEND_TRUE_SECRET|BACKEND_COG_TITLE|他只听到门后响了一声/);
  assert.match(slots,/我之前弄错了/);
 }
 assert.equal(e.rows(C)['a-cog'].values.subjective_belief,'他只听到门后响了一声');
 assert.match(all(materials(e,{...scope,audience:'author'})),/BACKEND_TRUE_SECRET/);
});
test('R06 a person can reread an independently authorized source while the fact is unverified, never through a denial',()=>{
 const {e,allow}=sourceFixture();witness(e);allow('P1');
 e.set([F,'f','validation_status',[]],'待核');
 assert.equal(recallCharacterFragments(e,'纸条',scope).length,1);
 assert(!characterRecordVisible(e.data,F,'f',scope));
 allow('P1','deny');assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);
 e.set([F,'f','validation_status',[]],'已确认');
 assert(characterRecordVisible(e.data,F,'f',scope));
 assert.deepEqual(recallCharacterFragments(e,'纸条',scope),[]);
});
test('R06 corrections from other branches, K0 and other people cannot displace independent evidence',()=>{
 const e=witness();
 for(const [id,subject_ref,epistemic_level] of [['other','b','K3'],['k0','a','K0'],['branch','a','K2']]){
  if(id==='branch')e.data.runtime.scope.branch_ref='other';
  e.newRecord(C,{name:id,subject_ref,epistemic_level,supersedes_ref:'a-cog'},id);
  e.data.runtime.scope.branch_ref='main';
 }
 assert(characterRecordVisible(e.data,F,'f',scope));
 e.newRecord(C,{name:'OTHER_EVIDENCE',subject_ref:'a',target_fact_ref:'f',epistemic_level:'K3',belief_truth_status:'正确'},'extra');
 e.set([C,'a-cog','lifecycle_phase',[]],'已被修正');
 assert(characterRecordVisible(e.data,F,'f',scope));
 assert(!characterFieldVisible(e.data,C,'a-cog','target_fact_ref',scope));
 e.set([C,'extra','lifecycle_phase',[]],'离场确信');
 assert(characterRecordVisible(e.data,F,'f',scope));
 e.set([C,'extra','lifecycle_phase',[]],'离场确信','unknown');
 assert(!characterRecordVisible(e.data,F,'f',scope));
});
test('R06 a read index stays local to its subject and cannot borrow confirmation across scopes or a discarded record',()=>{
 const e=witness(),a=indexedKnowledgeScope(e.data,scope);
 assert(characterRecordVisible(e.data,F,'f',a));
 assert(!characterRecordVisible(e.data,F,'f',{...a,subject_ref:'b'}));
 assert(!characterRecordVisible(e.data,F,'f',{...a,branch_ref:'other'}));
 assert(characterRecordVisible(e.data,F,'f',a));
 assert(characterCognitionProjection(e.data,a).selected.has('a-cog'));
 e.rows(C)['a-cog'].values.deleted=true;
 assert(!characterRecordVisible(e.data,F,'f',scope));
 delete e.rows(C)['a-cog'].values.deleted;
 e.rows(F).f.values.lock_level='E';
 assert(!characterRecordVisible(e.data,F,'f',scope));
 assert(!characterFieldVisible(e.data,C,'a-cog','name',scope));
});
test('R06 unified evidence report is read-only, count-only and distinguishes empty, unverified and retired K3 records',()=>{
 const e=fixture();
 assert.equal(cognitionEvidenceSummary(e.data).stage,'empty');
 witness(e);e.set([F,'f','validation_status',[]],'PRIVATE_UNVERIFIED');
 const before=JSON.stringify(e.data);
 const read=()=>safeDataInspection({database:{state:e.data}}).cognitionEvidence;
 assert.deepEqual(read(),{stage:'available',code:'COGNITION_EVIDENCE_CHECKED',checked:1,unverified:1,retired:0});
 assert(!JSON.stringify(read()).includes('PRIVATE'));
 assert.equal(JSON.stringify(e.data),before);
 e.set([C,'a-cog','lifecycle_phase',[]],'已被修正');
 assert.equal(read().retired,1);assert.equal(read().unverified,0);
 assert.equal(cognitionEvidenceSummary(null).stage,'error');
});

test('one dinner has one source character, a shared observation and two independent interpretations',async()=>{
 const {compileTagProjection}=await import('../engine/tag-system.mjs');
 const e=fixture(),dossier={name:'阿岑',persona_coordinates_json:'{"notice":91,"ask":14}',coordinate_growth_json:'{"notice":0,"ask":0}'};
 e.newRecord('T_CHAR_DOSSIER',dossier,'host');
 const owners=['character'];
 const pack={enabled:true,manifest:{package:'meal',name:'一桌饭',version:'1',schema_version:1,namespace:'meal'},
  poles:[],axes:[],corpora:[],techniques:[],chains:[],
  dimensions:[{id:'notice',label:'偏好记忆',min:0,max:100},{id:'ask',label:'征询倾向',min:0,max:100}],
  tags:[{id:'remember',label:'记住忌口',owners,profile:{notice:{target:100,radius:100}}},
   {id:'consult',label:'事前询问',owners,profile:{ask:{target:100,radius:100}}}],
  graphs:[{id:'meal.guest',label:'待客',owners,vertices:['remember','consult']}]};
 const shape=()=>compileTagProjection({state:e.data,packs:[pack],activeCharacterIds:['host']}).text;
 const before=shape();
 assert.match(before,/记住忌口91、事前询问14/);
 const seen='他没问就点了三碗不加葱的面',friend='他还记得我忌口',stranger='怎么替我做了主';
 e.newRecord('T_DYN_EVENTS',{title:'晚饭',spine_digest:seen},'dinner');
 for(const [id,belief] of [['a',friend],['b',stranger]]){
  e.newRecord('T_DYN_EVENT_PARTICIPANTS',{event_ref:'dinner',entity_ref:id,role:'witness',then_understanding:seen},'seat-'+id);
  e.newRecord('T_DYN_COGNITION',{subject_ref:id,event_ref:'dinner',name:'晚饭所见',epistemic_level:'K1',subjective_belief:belief},'opinion-'+id);
 }
 for(const [id,own,other] of [['a',friend,stranger],['b',stranger,friend]]){
  const view=all(materials(e,{...scope,subject_ref:id}));
  assert.ok(view.includes(seen)&&view.includes(own));
  for(const hidden of [other,dossier.persona_coordinates_json,'notice','记住忌口91','事前询问14'])assert.ok(!view.includes(hidden),hidden);
 }
 assert.equal(shape(),before);
 assert.doesNotMatch(before,/点了|记得我|做了主/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {acceptReply} from '../engine/reply.mjs';
import {initializeState} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {prepareMatrixSheets,acceptMatrixSheets} from '../tables/foundation/engine.js';

const scene='T_DYN_SCENE_SPACE', presence='T_DYN_SCENE_PARTICIPANTS', belief='T_DYN_COGNITION';
function fixture(){
 const runtime=new Runtime(initializeState(catalog,{world_ref:'test',branch_ref:'main',audience:'author'}));
 runtime.newRecord(scene,{name:'码头'},'pier');
 runtime.newRecord('T_SYS_ENTITIES',{instance_name:'小林',kind:'character'},'lin');
 runtime.newRecord(presence,{scene_ref:'pier',entity_ref:'lin'},'here');
 runtime.newRecord(belief,{name:'以为船已离岸',subject_ref:'lin'},'first');
 const snapshot={state:runtime.data};
 const form=()=>prepareMatrixSheets(snapshot,{operationId:'visible-reference-test',kind:'rows',mode:'revise',task:'main'});
 function parse(cells,c=form()){
  return acceptMatrixSheets(c,snapshot,{blocks:{title:'交班',body:'船还在。',cells}}).proposal.matrix.changes;
 }
 return {runtime,parse,form};
}

test('an empty optional departure stays absent on a numbered update, without erasing an event',()=>{
 const {runtime,parse}=fixture();
 const cells='【Sp01】\n6：站在码头\n15：无';
 const changes=parse(cells);
 const patch=changes.find(r=>r.recordId==='here');
 assert.equal(Object.values(patch.values).includes('站在码头'),true);
 assert(!Object.hasOwn(patch.values,'departure_event_ref'));
 assert(!Object.hasOwn(patch.states??{},'departure_event_ref'));
 runtime.newRecord('T_DYN_EVENTS',{title:'登船',short_code:'01'},'board');
 runtime.set([presence,'here','departure_event_ref',[]],'board','known');
 assert.throws(()=>parse(cells),/离场事件/);
 assert.equal(runtime.rows(presence).here.values.departure_event_ref,'board');
 assert.equal(parse(cells.replace('15：无','15：e01')).find(x=>x.recordId==='here').values.departure_event_ref,'board');
});

test('bare visible scene and cognition codes resolve in identity selection and value conversion',()=>{
 const {parse}=fixture();
 const changes=parse('【在场站位与视听／1】\n3：Sc01\n4：小林\n6：转身\n【角色认知与误信／1】\n3：看见靠岸\n4：小林\n24：Co01');
 const placed=changes.find(r=>r.tableId===presence);
 assert.equal(placed.recordId,'here');
 assert.equal(placed.values.scene_ref,'pier');
 assert.equal(changes.find(r=>r.tableId===belief).values.supersedes_ref,'first');
});

test('bare numbers cannot guess a hidden, wrong, missing or ambiguous target',()=>{
 const {parse,form,runtime}=fixture(),cells='【在场站位与视听／1】\n3：Sc01\n4：小林';
 const c=form();
 c.references=c.references.filter(r=>r.recordId!=='pier');
 assert.throws(()=>parse(cells,c),/关联名称/);
 for(const bad of ['Co01','Sc99','Sc1'])assert.throws(()=>parse(cells.replace('Sc01',bad)),/关联名称/);
 runtime.newRecord(scene,{name:'Sc01'},'literal');
 assert.throws(()=>parse(cells),/重名/);
 assert.equal(parse(cells.replace('Sc01','【Sc01】')).find(r=>r.tableId===presence).values.scene_ref,'pier');
});

test('only written fields get new paragraph evidence, never an absent departure',()=>{
 for(const old of [undefined,{operation_id:'prior',paragraph_reference:'P9'}]){
  const {runtime}=fixture();
  if(old)runtime.rows(presence).here.metadata.departure_event_ref={source_pointer:{...old}};
  const raw='<reply><title>交班|~|~|~</title><body>1 站在码头。</body><extra><cells>\n【Sp01】\n6：站在码头 | P1\n15：无 | P1\n</cells><vars/></extra><archive/></reply>';
  const r=acceptReply(runtime,raw,'test-id');
  assert.equal(r.result.operations[0].status,'COMMITTED');
  const {metadata,values}=runtime.rows(presence).here;
  assert.deepEqual(metadata.departure_event_ref?.source_pointer,old);
  const position=Object.keys(values).find(k=>values[k]==='站在码头');
  assert.equal(metadata[position].source_pointer.paragraph_reference,'P1');
 }
});

test('an event literally named 无 still resolves by title and duplicate titles remain ambiguous',()=>{
 const {parse,runtime}=fixture(),cells='【Sp01】\n15：无';
 runtime.newRecord('T_DYN_EVENTS',{title:'无',short_code:'02'},'named');
 assert.equal(parse(cells).find(r=>r.recordId==='here').values.departure_event_ref,'named');
 runtime.newRecord('T_DYN_EVENTS',{title:'无',short_code:'03'},'duplicate');
 assert.throws(()=>parse(cells),/重名/);
});

test('a projected scene sentence selects only the unique visible pre-turn scene of that place',()=>{
 const {runtime,parse,form}=fixture(),place='T_STATIC_PLACES';
 runtime.newRecord(place,{name:'小港'},'port');
 runtime.set([scene,'pier','place_ref',[]],'port');
 const cells='【sp】\n3：当前场景在小港。\n4：小林\n6：回头';
 assert.equal(parse(cells).find(x=>x.tableId===presence).recordId,'here');
 assert.throws(()=>parse(cells.replace('小港','后院')),/关联名称/);
 const hidden=form();hidden.references=hidden.references.filter(r=>r.tableId!==place);
 assert.throws(()=>parse(cells,hidden),/关联名称/);
 runtime.newRecord(scene,{name:'第二幕',place_ref:'port'},'same');
 assert.throws(()=>parse(cells),/重名/);
});

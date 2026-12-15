import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges,validateMatrixProposal} from '../tables/foundation/engine.js';
import {assertObjectUniqueness} from '../engine/object-identity.mjs';

let operation=0;
const fresh=()=>new Runtime(initializeState(catalog,{audience:'author',world_ref:'identity-world'}));
function seed(){
 const e=fresh();
 for(const [id,name] of [['a','阿青'],['b','阿白'],['c','阿丙']]){
  e.newRecord('T_CHAR_DOSSIER',{name},'dossier-'+id);
  e.newRecord('M_FIELD_REFERENCES',{owner_table:'T_SYS_ENTITIES',owner_row_uuid:id,owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER',target_row_uuid:'dossier-'+id,reference_kind:'record',resolution_status:'resolved'},'origin-'+id);
  e.newRecord('T_SYS_ENTITIES',{name,kind:'character',origin_record_ref:'origin-'+id},id);
 }
 return e;
}
function context(e){return prepareMatrixSheets({state:e.data},{operationId:'identity-'+(++operation),task:'main',mode:'revise'});}
function form(e,tableId,values,{number=1,recordId,heading}={}){
 const c=context(e),t=c.catalog.templates.find(t=>t.id===tableId);assert(t,tableId);
 const title=heading??(recordId?c.references.find(r=>r.tableId===tableId&&r.recordId===recordId)?.formCode:t.label+'／'+number);assert(title,recordId??tableId);
 return '【'+title+'】\n'+Object.entries(values).map(([key,value])=>{const field=t.fields.find(f=>f.key===key);assert(field,tableId+'.'+key);return field.row+'：'+value+' | P1';}).join('\n');
}
function compile(e,text){
 const c=context(e),accepted=acceptMatrixSheets(c,{state:e.data},{blocks:{cells:text}});
 validateMatrixProposal(accepted.proposal,{state:e.data},{mode:'revise',kind:'world'});
 const copy=new Runtime(e.data);applyMatrixChanges(copy,accepted.proposal.matrix.changes);
 assertObjectUniqueness(e.data,copy.data,accepted.proposal.matrix.changes);
 return {accepted,copy};
}
const task=(e,name,values={},id=name)=>e.newRecord('T_DYN_TASKS',{name,status:'接受',accept_evidence:'已明确接受',...values},id);
const count=(e,table)=>Object.keys(e.rows(table)).length;

test('screenshot-shaped task progress continues the same record across turns and terminal history is not revived',()=>{
 const e=seed();task(e,'春季讲席',{progress_current:1,progress_target:6,next_step:'开讲'},'task');
 const first=compile(e,form(e,'T_DYN_TASKS',{name:'春季讲席',next_step:'尚余大半个时辰',progress_current:2}));
 assert.equal(first.accepted.proposal.matrix.changes[0].recordId,'task');assert.equal(count(first.copy,'T_DYN_TASKS'),1);
 assert.equal(first.copy.rows('T_DYN_TASKS').task.values.accept_evidence,'已明确接受');assert.equal(first.copy.rows('T_DYN_TASKS').task.values.progress_current,2);
 const second=compile(first.copy,form(first.copy,'T_DYN_TASKS',{name:'春季讲席',status:'进行',progress_current:3,next_step:'答疑'}));
 assert.equal(count(second.copy,'T_DYN_TASKS'),1);assert.equal(second.copy.rows('T_DYN_TASKS').task.values.progress_target,6);
 const done=compile(second.copy,form(second.copy,'T_DYN_TASKS',{name:'春季讲席',status:'完成',progress_current:6}));
 assert.equal(done.copy.rows('T_DYN_TASKS').task.values.status,'完成');
 assert.throws(()=>compile(done.copy,form(done.copy,'T_DYN_TASKS',{name:'春季讲席',next_step:'静默复活'})),/已结束/);
 assert.equal(done.copy.rows('T_DYN_TASKS').task.values.next_step,'答疑');
});

test('event codes continue their chain and changing a task anchor does not create a new task',()=>{
 const e=seed();
 e.newRecord('T_DYN_EVENTS',{short_code:'05',title:'事件05',spine_digest:'讲席开始'},'event-05');
 e.newRecord('T_DYN_EVENTS',{short_code:'06',title:'事件06',spine_digest:'转入答疑'},'event-06');
 task(e,'讲席',{event_ref:'event-05',status:'进行'},'task');
 const continued=compile(e,form(e,'T_DYN_EVENTS',{short_code:'05',spine_digest:'讲席继续，学生开始演算'}));
 assert.equal(continued.accepted.proposal.matrix.changes[0].recordId,'event-05');assert.equal(count(continued.copy,'T_DYN_EVENTS'),2);
 const anchored=compile(continued.copy,form(continued.copy,'T_DYN_TASKS',{name:'讲席',event_ref:'06',next_step:'按新事件答疑'}));
 assert.equal(anchored.accepted.proposal.matrix.changes[0].recordId,'task');assert.equal(count(anchored.copy,'T_DYN_TASKS'),1);
 assert.equal(anchored.copy.rows('T_DYN_TASKS').task.values.event_ref,'event-06');assert.equal(anchored.copy.rows('T_DYN_EVENTS')['event-05'].values.spine_digest,'讲席继续，学生开始演算');
});

test('one live task wins over terminal history, while two live names require an owner or explicit record',()=>{
 const e=seed();task(e,'讲席',{status:'完成'},'old');task(e,'讲席',{status:'进行'},'live');
 const continued=compile(e,form(e,'T_DYN_TASKS',{name:'讲席',next_step:'第二讲'}));
 assert.equal(continued.accepted.proposal.matrix.changes[0].recordId,'live');assert.equal(continued.copy.rows('T_DYN_TASKS').old.values.next_step,undefined);
 const ambiguous=seed();task(ambiguous,'讲席',{responsible_ref:'a'},'tisya-task-a');task(ambiguous,'讲席',{responsible_ref:'b'},'tisya-task-b');
 const before=structuredClone(ambiguous.data);assert.throws(()=>compile(ambiguous,form(ambiguous,'T_DYN_TASKS',{name:'讲席',next_step:'猜测负责人'})),/多条旧记录/);assert.deepEqual(ambiguous.data,before);
 const selected=compile(ambiguous,form(ambiguous,'T_DYN_TASKS',{name:'讲席',responsible_ref:'阿白',next_step:'由阿白继续'}));
 assert.equal(selected.accepted.proposal.matrix.changes[0].recordId,'tisya-task-b');assert.equal(selected.copy.rows('T_DYN_TASKS')['tisya-task-a'].values.next_step,undefined);
 const explicit=compile(ambiguous,form(ambiguous,'T_DYN_TASKS',{next_step:'明确修订阿青'},{recordId:'tisya-task-a'}));
 assert.equal(explicit.accepted.proposal.matrix.changes[0].recordId,'tisya-task-a');
});

test('an ownerless unique task can gain its owner, and complementary same-turn patches merge without a duplicate',()=>{
 const e=seed();task(e,'讲席',{},'task');
 const owned=compile(e,form(e,'T_DYN_TASKS',{name:'讲席',responsible_ref:'阿青',next_step:'备课'}));
 assert.equal(owned.copy.rows('T_DYN_TASKS').task.values.responsible_ref,'a');assert.equal(count(owned.copy,'T_DYN_TASKS'),1);
 const merged=compile(owned.copy,form(owned.copy,'T_DYN_TASKS',{name:'讲席',next_step:'试讲'})+'\n'+form(owned.copy,'T_DYN_TASKS',{name:'讲席',progress_current:2},{number:2}));
 assert.equal(count(merged.copy,'T_DYN_TASKS'),1);assert.equal(merged.copy.rows('T_DYN_TASKS').task.values.next_step,'试讲');assert.equal(merged.copy.rows('T_DYN_TASKS').task.values.progress_current,2);
 assert.throws(()=>compile(owned.copy,form(owned.copy,'T_DYN_TASKS',{name:'讲席',next_step:'甲'})+'\n'+form(owned.copy,'T_DYN_TASKS',{name:'讲席',next_step:'乙'},{number:2})),/冲突/);
});

test('parallel activities, lifeline nodes and timers reuse only their matching live business identity',()=>{
 const e=seed();
 e.newRecord('T_DYN_ACTIVITIES_LIFELINES',{name:'备课',subject_ref:'a',status:'进行',next_step:'写讲义'},'activity-a');
 e.newRecord('T_DYN_LIFELINE_NODES',{name:'开讲',subject_ref:'a',dedupe_id:'lesson-a',status:'等待条件'},'node-a');
 e.newRecord('T_DYN_TIMERS',{name:'暮钟',subject_ref:'a',status:'等待',due_turn:5},'timer-a');
 let text=form(e,'T_DYN_ACTIVITIES_LIFELINES',{name:'备课',next_step:'试讲',progress:40})+'\n'+form(e,'T_DYN_LIFELINE_NODES',{name:'开讲',status:'尝试',action:'开始试讲'})+'\n'+form(e,'T_DYN_TIMERS',{name:'暮钟',status:'暂停',pause_reschedule_basis:'等候雨停'});
 const first=compile(e,text);assert.equal(first.accepted.proposal.matrix.changes.length,3);
 assert.equal(first.copy.rows('T_DYN_ACTIVITIES_LIFELINES')['activity-a'].values.progress,40);assert.equal(first.copy.rows('T_DYN_LIFELINE_NODES')['node-a'].values.status,'尝试');assert.equal(first.copy.rows('T_DYN_TIMERS')['timer-a'].values.status,'暂停');
 first.copy.newRecord('T_DYN_ACTIVITIES_LIFELINES',{name:'备课',subject_ref:'b',status:'进行'},'activity-b');
 const second=compile(first.copy,form(first.copy,'T_DYN_ACTIVITIES_LIFELINES',{name:'备课',subject_ref:'阿白',next_step:'阿白试讲'}));
 assert.equal(second.copy.rows('T_DYN_ACTIVITIES_LIFELINES')['activity-b'].values.next_step,'阿白试讲');assert.equal(second.copy.rows('T_DYN_ACTIVITIES_LIFELINES')['activity-a'].values.next_step,'试讲');
 assert.throws(()=>compile(second.copy,form(second.copy,'T_DYN_ACTIVITIES_LIFELINES',{name:'备课',next_step:'猜测主体'})),/多条旧记录/);
});

test('clues advance by name and object while independent same-name rumors and cognition remain history records',()=>{
 const e=seed();e.newRecord('T_DYN_CLUES',{name:'旧船票',object_ref:'a',stage:'已埋下',shown_content:'票根出现'},'clue');
 const advanced=compile(e,form(e,'T_DYN_CLUES',{name:'旧船票',stage:'部分揭示',revealed_content:'背面有渡口标记'}));
 assert.equal(advanced.accepted.proposal.matrix.changes[0].recordId,'clue');assert.equal(count(advanced.copy,'T_DYN_CLUES'),1);assert.equal(advanced.copy.rows('T_DYN_CLUES').clue.values.shown_content,'票根出现');
 advanced.copy.newRecord('T_DYN_RUMORS',{name:'渡口传闻',content:'第一种说法'},'rumor-a');
 const rumor=compile(advanced.copy,form(advanced.copy,'T_DYN_RUMORS',{name:'渡口传闻',content:'同名但独立的第二种说法'}));
 assert.equal(count(rumor.copy,'T_DYN_RUMORS'),2);
 rumor.copy.newRecord('T_DYN_COGNITION',{name:'渡口判断',subject_ref:'a',subjective_belief:'第一种判断'},'cog-a');
 const cognition=compile(rumor.copy,form(rumor.copy,'T_DYN_COGNITION',{name:'渡口判断',subject_ref:'阿青',subjective_belief:'另一个时点的认知记录'}));
 assert.equal(count(cognition.copy,'T_DYN_COGNITION'),2);
});

test('same-name pacts with different parties stay separate and an omitted party never guesses',()=>{
 const e=seed();e.newRecord('T_DYN_PACTS',{name:'同行',party_a_ref:'a',party_b_ref:'b',status:'生效',content:'甲乙同行'},'pact-b');
 const made=compile(e,form(e,'T_DYN_PACTS',{name:'同行',party_a_ref:'阿青',party_b_ref:'阿丙',status:'生效',content:'甲丙同行'}));
 assert.equal(count(made.copy,'T_DYN_PACTS'),2);
 const other=Object.keys(made.copy.rows('T_DYN_PACTS')).find(id=>id!=='pact-b');
 const updated=compile(made.copy,form(made.copy,'T_DYN_PACTS',{name:'同行',party_a_ref:'阿青',party_b_ref:'阿丙',status:'履行中'}));
 assert.equal(updated.accepted.proposal.matrix.changes[0].recordId,other);assert.equal(updated.copy.rows('T_DYN_PACTS')['pact-b'].values.status,'生效');
 assert.throws(()=>compile(updated.copy,form(updated.copy,'T_DYN_PACTS',{name:'同行',status:'履行中'})),/多条旧记录/);
});

test('storage uniqueness compares business identity as well as generated record IDs',()=>{
 const e=seed();task(e,'讲席',{responsible_ref:'a'},'tisya-task-a');const before=structuredClone(e.data);
 e.newRecord('T_DYN_TASKS',{name:'讲席',responsible_ref:'a',status:'接受'},'duplicate-a');
 assert.throws(()=>assertObjectUniqueness(before,e.data,[{tableId:'T_DYN_TASKS',recordId:'duplicate-a'}]),/对象身份已存在/);
 const separate=seed();task(separate,'讲席',{responsible_ref:'a'},'tisya-task-a');const old=structuredClone(separate.data);
 separate.newRecord('T_DYN_TASKS',{name:'讲席',responsible_ref:'b',status:'接受'},'tisya-task-b');
 assert.doesNotThrow(()=>assertObjectUniqueness(old,separate.data,[{tableId:'T_DYN_TASKS',recordId:'tisya-task-b'}]));
});

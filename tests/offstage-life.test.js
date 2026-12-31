import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Runtime} from '../engine/runtime.mjs';
import {initializeState,materials} from '../engine/materials.mjs';
import {applyPersonaEvent} from '../engine/persona.mjs';
import {characterOriginValues} from '../engine/character-identity.mjs';
import {applyOffstageDelta,offstageDiagnostics,personaRuleTemplates} from '../engine/offstage-life.mjs';
import {readFieldHistory} from '../engine/field-history.mjs';
import {acceptReply} from '../engine/reply.mjs';
import {PHYSIOLOGY_GATES} from '../engine/physiology-features.mjs';
import {WORLDLINE_TABLE,WORLDLINE_RECORD,WORLDLINE_SCHEMA,worldlinePromptMaterial} from '../engine/worldline-config.mjs';

const catalog=JSON.parse(readFileSync(new URL('../engine/catalog.json',import.meta.url)));
function fixture(){
 const e=new Runtime(initializeState(catalog,{world_ref:'tisya-world-a',branch_ref:'main'}));e.data.runtime.calendar={mode:'MONTH_FIXED',year:1,month:1,day:1};
 for(const [id,name,kind]of [['npc','远行药师','character'],['player','主控旅人','character'],['present','场内守卫','character'],['faction','渡口商会','organization']])e.newRecord('T_SYS_ENTITIES',{name,kind},id);
 e.newRecord('T_DYN_SCENE_SPACE',{name:'渡口'},'scene');e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'present',focus_level:'在场焦点'},'presence');e.data.runtime.scope.scene_ref='scene';e.offstageContext.playerBinding={database:true,entityId:'player'};
 return e;
}
const base={world_ref:'tisya-world-a',dimension_group:'custom',slot_key:'custom.vigil',minimum:0,maximum:100,initial_value:0,rate_per_hour:10,threshold:20,release:10,goal:'守住各自关注的事项',candidate_action:'候选行动仍需前台确认',next_step:'核对线索后决定'};
const gauges=e=>Object.values(e.rows('T_DYN_ENTITY_GAUGES'));
const tasks=e=>Object.values(e.rows('T_DYN_TASKS'));

function setGates(e,gates){
 if(!e.data.schema[WORLDLINE_TABLE])e.registerTable(WORLDLINE_TABLE,WORLDLINE_SCHEMA.fields,WORLDLINE_SCHEMA.label);
 if(e.rows(WORLDLINE_TABLE)[WORLDLINE_RECORD])e.set([WORLDLINE_TABLE,WORLDLINE_RECORD,'feature_gates',[]],gates);
 else e.newRecord(WORLDLINE_TABLE,{feature_gates:gates},WORLDLINE_RECORD);
}

test('the excretion switch first creates and later pauses a real slot and its visible task',()=>{
 const e=fixture(),slot='physiology.bladder';
 const rule=e.action('OFFSTAGE_RULE_REGISTER',{...base,subject_ref:'npc',slot_key:slot,name:'尿意测试槽',task_name:'合成如厕事项',rate_per_hour:20}).result;
 const projection=()=>materials(new Runtime(e.data),{...e.data.runtime.scope,narrativeReading:true,focus_character_refs:['npc']}).tisya_material_pending_tasks??'';
 assert.equal(e.transaction('gate:disabled',{},()=>e.tick(60)).status,'COMMITTED');
 assert.equal(gauges(e).length,0);
 const blocked=e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:rule.rule_id,delta:5,evidence:'合成依据'});
 assert.equal(blocked.error.code,'OFFSTAGE_FEATURE_DISABLED');
 setGates(e,{[PHYSIOLOGY_GATES.excretion]:true,'feature.weather':true});
 assert.equal(e.transaction('gate:enabled',{},()=>e.tick(60)).status,'COMMITTED');
 assert.equal(gauges(e)[0].values.value,20);
 assert.match(projection(),/合成如厕事项/);
 const worldPrompt=worldlinePromptMaterial({state:e.data});
 assert.doesNotMatch(worldPrompt,/physiology\.excretion/);
 assert.match(worldPrompt,/feature\.weather=true/);
 setGates(e,{[PHYSIOLOGY_GATES.excretion]:false});
 assert.equal(e.transaction('gate:paused',{},()=>e.tick(120)).status,'COMMITTED');
 assert.equal(gauges(e)[0].values.value,20);
 assert.doesNotMatch(projection(),/合成如厕事项/);
 setGates(e,{[PHYSIOLOGY_GATES.excretion]:true});
 assert.equal(e.transaction('gate:resumed',{},()=>e.tick(60)).status,'COMMITTED');
 assert.equal(gauges(e)[0].values.value,40);
 assert.equal(tasks(e).length,1);
});

test('existing physiology records advance only the chosen clocks and keep a due gestation pending',()=>{
 const e=fixture(),table='T_CHAR_PHYSIOLOGY';
 e.newRecord('T_CHAR_DOSSIER',{name:'合成有生理配置的角色'},'physio-person');
 e.newRecord('T_TYPE_ARCHETYPES',{name:'合成族系',reproductive_clock_profile:{cycle:{period_minutes:240}}},'physio-type');
 e.newRecord(table,{char_ref:'physio-person',type_baseline_ref:'physio-type',physiology_clocks:{cycle:{active:true,position_minutes:210,occurrence:2},refractory_minutes_left:100}},'clocked');
 const tick=(label,minutes)=>e.transaction('physio:'+label,{},()=>e.tick(minutes));
 const clocks=()=>e.record(table,'clocked').values.physiology_clocks;
 setGates(e,{[PHYSIOLOGY_GATES.cycle]:true,[PHYSIOLOGY_GATES.refractory]:true});
 assert.equal(tick('cycle-only',40).result.offstage.physiology.clock_records_changed,1);
 assert.deepEqual(clocks(),{cycle:{active:true,position_minutes:10,occurrence:3},refractory_minutes_left:100});
 setGates(e,{[PHYSIOLOGY_GATES.intimacy]:true,[PHYSIOLOGY_GATES.refractory]:true,[PHYSIOLOGY_GATES.breeding]:true});
 e.set([table,'clocked','physiology_clocks',[]],{...clocks(),gestation:{status:'gestating',progress_minutes:80,duration_minutes:100}});
 const finished=tick('selected',40);
 assert.equal(finished.status,'COMMITTED',JSON.stringify(finished.error));
 assert.equal(clocks().refractory_minutes_left,60);
 assert.deepEqual(clocks().gestation,{status:'due',progress_minutes:100,duration_minutes:100});
 assert.equal(clocks().cycle.position_minutes,10);
 assert.equal(tick('selected',40).status,'REPLAY');
 assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,0);
});

test('world defaults and object rules advance only eligible actors and push idempotent named candidates',()=>{
 const e=fixture();e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'世界戒备',transaction_name:'世界默认巡查',task_name:'世界默认待办'},'rule:world');
 e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'药师戒备',subject_ref:'npc',rate_per_hour:20,transaction_name:'药师整理药箱',task_name:'查看药师的药箱'},'rule:npc');
 e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'商会戒备',subject_ref:'faction',rate_per_hour:30,task_category:'阵营',transaction_name:'商会盘点货源',task_name:'处理商会货源'},'rule:faction');
 const first=e.transaction('offstage:hour-1',{},()=>e.tick(60));assert.equal(first.status,'COMMITTED');assert.equal(first.result.offstage.skipped_player,1);assert.equal(first.result.offstage.skipped_present,1);assert.equal(first.result.offstage.tasks_created,2);
 assert.equal(gauges(e).length,2);assert.equal(gauges(e).find(row=>row.values.entity_id==='npc').values.value,20);assert.equal(gauges(e).find(row=>row.values.entity_id==='faction').values.value,30);
 assert.deepEqual(tasks(e).map(row=>row.values.name).sort(),['处理商会货源','查看药师的药箱']);assert.deepEqual(Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES')).map(row=>row.values.name).sort(),['商会盘点货源','药师整理药箱']);assert(tasks(e).every(row=>row.values.status==='发布'));assert(Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES')).every(row=>row.values.status==='等待'&&row.values.event_ref==null));assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,0);
 e.transaction('offstage:hour-2',{},()=>e.tick(60));assert.equal(tasks(e).length,2);assert.equal(gauges(e).find(row=>row.values.entity_id==='npc').values.value,40);
 const before=JSON.stringify(e.data.runtime.receipts['offstage:hour-2']),replay=e.transaction('offstage:hour-2',{},()=>{throw Error('replay must not execute');});assert.equal(replay.status,'REPLAY');assert.equal(JSON.stringify(e.data.runtime.receipts['offstage:hour-2']),before);assert.equal(tasks(e).length,2);
 const projected=materials(new Runtime(e.data),{...e.data.runtime.scope,narrativeReading:true});assert.doesNotMatch(Object.values(projected).join('\n'),/查看药师的药箱/);
 const focused=materials(new Runtime(e.data),{...e.data.runtime.scope,narrativeReading:true,focus_character_refs:['npc']});assert.match(focused.tisya_material_pending_tasks,/远行药师\s+【Ta01】任务与委托：查看药师的药箱/);
 const report=offstageDiagnostics(e.data);assert.deepEqual(Object.keys(report).sort(),['candidate_activities','gauges','pending_tasks','routines_running','routines_completed','rules','windows'].sort());assert.equal(report.rules,3);assert(!JSON.stringify(report).includes('药师'));
});

test('an evidence-backed delta rearms a full slot and every change retains its legal story window',()=>{
 const e=fixture();const registration=e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'药师戒备',subject_ref:'npc',rate_per_hour:20,transaction_name:'药师整理药箱',task_name:'查看药师的药箱'},'rule:npc');const ruleId=registration.result.rule_id;
 e.transaction('offstage:fill',{},()=>e.tick(60));const gauge=Object.entries(e.rows('T_DYN_ENTITY_GAUGES')).find(([,row])=>row.values.entity_id==='npc'),gaugeId=gauge[0];let result=e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:ruleId,delta:-30,evidence:'正文明写药师已处理完紧急需求'},'delta:npc');assert.equal(result.status,'COMMITTED');assert.equal(result.result.before,20);assert.equal(result.result.after,0);
 e.set(['T_DYN_TASKS',tasks(e)[0].values.row_uuid,'status',[]],'完成');
 e.transaction('offstage:rearm',{},()=>e.tick(60));assert.equal(tasks(e).length,2);const history=readFieldHistory(e.data,{tableId:'T_DYN_ENTITY_GAUGES',recordId:gaugeId,field:'value'});assert(history.length>=4);assert(history.every(item=>item.storyTime));const timeId=history.at(-1).storyTime,time=e.record('M_WORLD_TIME',timeId).values,advance=e.record('T_SYS_OFFSTAGE_ADVANCES',time.owner_row_uuid).values;assert.equal(time.owner_field,'legal_window_end');assert(advance.legal_window_start&&advance.legal_window_end);assert.equal(advance.actual_progress,'等待');
});

test('first direct delta creates a known gauge and queues once across retries and unsettled cycles',()=>{
 const e=fixture(),subject='npc';
 const registered=e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'合成槽',subject_ref:subject,initial_value:14,rate_per_hour:0,threshold:20,release:5},'test:direct-rule');
 assert.equal(registered.status,'COMMITTED');
 const update=(delta,operation)=>e.action('OFFSTAGE_DELTA',{subject_ref:subject,rule_id:registered.result.rule_id,delta,evidence:'合成依据'},operation);
 assert.deepEqual(update(6,'test:direct-fill').result,{before:14,after:20,pushed:true});
 assert.equal(update(6,'test:direct-fill').status,'REPLAY');
 assert.equal(tasks(e).length,1);
 const taskId=tasks(e)[0].values.row_uuid;
 assert.equal(update(-30,'test:direct-drain').result.after,0);
 assert.equal(update(30,'test:direct-pending').result.pushed,false);
 assert.equal(tasks(e).length,1);
 e.set(['T_DYN_TASKS',taskId,'status',[]],'完成');
 assert.equal(update(1,'test:direct-next').result.pushed,true);
 assert.equal(tasks(e).length,2);
 const snapshot=structuredClone(e.data);
 const failed=e.transaction('test:direct-rollback',{},()=>{
  update(-100,'test:inner');
  throw Error('模拟保存失败');
 });
 assert.equal(failed.status,'FAILED');
 assert.deepEqual(e.data.tables,snapshot.tables);
 assert.deepEqual(e.data.runtime.receipts,snapshot.runtime.receipts);
 assert.equal(e.data.runtime.revision,snapshot.runtime.revision);
});

test('one clock jump runs offstage errands in order and settles their secondary needs once',()=>{
 const e=fixture(),start=e.clock().ordinal();
 const rule=(slot,name,options)=>{
  const r=e.action('OFFSTAGE_RULE_REGISTER',{...base,subject_ref:'npc',slot_key:slot,name,task_name:name,rate_per_hour:0,...options},'routine:'+slot);
  assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));
 };
 rule('thirst','喝水',{initial_value:55,threshold:60,release:40,rate_per_hour:60,routine:{minutes:2,priority:30,effects:{thirst:-30,bladder:15}}});
 rule('food','吃饭',{initial_value:75,threshold:80,release:55,rate_per_hour:60,routine:{minutes:10,priority:10,effects:{food:-45,bladder:5,tired:6}}});
 rule('bladder','如厕',{initial_value:44,threshold:55,release:25,routine:{minutes:4,priority:40,effects:{bladder:-45}}});
 rule('tired','困倦',{initial_value:10});
 const partial=e.transaction('routine:partial',{},()=>e.tick(6));
 assert.equal(partial.status,'COMMITTED',JSON.stringify(partial.error));
 assert.equal(partial.result.offstage.routines_started,1);
 assert.equal(partial.result.offstage.routines_completed,0);
 const get=key=>gauges(e).find(row=>row.values.field_key===key).values.value;
 assert.equal(get('bladder'),44);
 const finished=e.transaction('routine:finish',{},()=>e.tick(15));
 assert.equal(finished.status,'COMMITTED',JSON.stringify(finished.error));
 assert.equal(finished.result.offstage.routines_completed,3);
 assert.deepEqual([get('thirst'),get('food'),get('bladder'),get('tired')],[46,51,19,16]);
 const steps=Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES')).map(({values:v})=>[v.name,e.record('M_WORLD_TIME',v.start_time).values.tick-start,e.record('M_WORLD_TIME',v.advanced_to).values.tick-start,v.status]).sort((a,b)=>a[1]-b[1]);
 assert.deepEqual(steps,[['喝水',5,7,'完成'],['如厕',7,11,'完成'],['吃饭',11,21,'完成']]);
 assert.equal(e.transaction('routine:finish',{},()=>{throw Error('Must replay');}).status,'REPLAY');
 assert.equal(tasks(e).filter(row=>row.values.status==='完成').length,3);
 assert.equal(offstageDiagnostics(e.data).routines_completed,3);
 assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,0);
});

test('a running routine pauses on entry and resumes with the unspent duration',()=>{
 const e=fixture(),start=e.clock().ordinal();
 const r=e.action('OFFSTAGE_RULE_REGISTER',{...base,subject_ref:'npc',slot_key:'drink',name:'喝水',initial_value:19,rate_per_hour:60,routine:{minutes:4,effects:{drink:-18}}},'routine:drink');
 assert.equal(r.status,'COMMITTED');
 assert.equal(e.transaction('routine:start',{},()=>e.tick(3)).result.offstage.routines_started,1);
 e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'npc',focus_level:'在场焦点'},'routine-presence');
 assert.equal(e.transaction('routine:pause',{},()=>e.tick(10)).result.offstage.routines_completed,0);
 e.set(['T_DYN_SCENE_PARTICIPANTS','routine-presence','focus_level',[]],'离场索引');
 const finished=e.transaction('routine:resume',{},()=>e.tick(2));
 assert.equal(finished.result.offstage.routines_completed,1);
 const activity=Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES'))[0];
 assert.equal(e.record('M_WORLD_TIME',activity.values.advanced_to).values.tick-start,15);
 assert.equal(activity.metadata.offstage_run.worked,4);
});

test('five faculties seven emotions and six desires use the unified scheduler without double ticking',()=>{
 const e=fixture();e.newRecord('T_CHAR_DOSSIER',{name:'远行药师',persona_dynamics:{values:{'instincts.食':84},rates:{'instincts.食':2},threshold:85,release:65}},'npc');assert.equal(personaRuleTemplates().length,32);
 const result=e.transaction('persona:hour-1',{},()=>e.tick(60));assert.equal(result.status,'COMMITTED');assert.equal(result.result.offstage.persona_ticks,1);let dynamics=e.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics;assert.equal(dynamics.values['instincts.食'],86);assert.equal(dynamics.elapsedHours,1);assert.equal(dynamics.daily.length,1);assert.equal(tasks(e).length,1);assert.match(tasks(e)[0].values.source,/待办不是已发生事实/);
 e.transaction('persona:hour-2',{},()=>e.tick(60));dynamics=e.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics;assert.equal(dynamics.elapsedHours,2);assert.equal(dynamics.daily.length,1);assert.equal(tasks(e).length,1);
 applyPersonaEvent(e,'npc',{id:'meal-evidence',kind:'delta',deltas:{'instincts.食':-30}});assert.equal(e.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics.values['instincts.食'],58);
 assert.equal(tasks(e)[0].values.status,'发布');
 applyPersonaEvent(e,'npc',{id:'meal-done',kind:'resolve',itemId:dynamics.daily[0].id,status:'completed'});
 assert.equal(tasks(e)[0].values.status,'完成');
});

const curiosity='desires.求知.light',shadow='desires.求知.shadow';
const needRule={...base,subject_ref:'npc',name:'求知明',slot_key:curiosity,initial_value:84,rate_per_hour:2,threshold:85,release:65};
const activities=e=>Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES'));
test('A01-23 one dossier owns the need, one plan publishes once and resolution is distinct from satiation',()=>{
 const e=fixture(),dynamics=()=>e.rows('T_CHAR_DOSSIER').origin.values.persona_dynamics;
 e.newRecord('T_CHAR_DOSSIER',{name:'合成原点',persona_dynamics:{values:{[curiosity]:84},rates:{[curiosity]:2}}},'origin');
 e.newRecord('M_FIELD_REFERENCES',characterOriginValues('npc','origin'),'origin-link');
 e.set(['T_SYS_ENTITIES','npc','origin_record_ref',[]],'origin-link');
 const r=e.action('OFFSTAGE_RULE_REGISTER',{...needRule,dimension_group:'desires',dimension_key:'求知',side:'light'},'need');
 assert.equal(r.status,'COMMITTED');
 const tick=()=>e.transaction('advance',{},()=>e.tick(60));
 assert.equal(tick().result.offstage.tasks_created,1);
 assert.equal(tick().status,'REPLAY');
 assert.equal(dynamics().values[curiosity],86);
 assert.equal(dynamics().plans.length,1);
 assert.equal(gauges(e).length,0);
 assert.equal(tasks(e).length,1);
 assert.equal(activities(e).length,1);
 assert.equal(tasks(e)[0].values.goal,needRule.goal);
 assert.equal(activities(e)[0].values.action,needRule.candidate_action);
 const event={id:'resolved',kind:'resolve',status:'completed',itemId:dynamics().plans[0].id};
 assert.equal(e.action('PERSONA_EVENT',{actor:'origin',event},'resolve').status,'COMMITTED');
 applyPersonaEvent(e,'origin',event);
 assert.equal(dynamics().values[curiosity],86);
 assert.equal(tasks(e)[0].values.status,'完成');
 assert.equal(activities(e)[0].values.status,'完成');
 assert.equal(activities(e)[0].values.progress,100);
 const delta=(value,id)=>e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:r.result.rule_id,delta:value,evidence:'合成依据'},id);
 assert.deepEqual(delta(-30,'read').result,{before:86,after:56,pushed:false});
 assert.equal(delta(-30,'read').status,'REPLAY');
 assert.equal(dynamics().values[curiosity],56);
 const history=readFieldHistory(e.data,{tableId:'T_CHAR_DOSSIER',recordId:'origin',field:'persona_dynamics'});
 assert.equal(e.record('M_WORLD_TIME',history.at(-1).storyTime).values.owner_table,'T_CHAR_DOSSIER');
 assert.deepEqual(delta(30,'new-interest').result,{before:56,after:86,pushed:true});
 assert.equal(gauges(e).length,0);
 assert.equal(dynamics().plans.length,2);
 assert.equal(tasks(e).length,2);
 const before=structuredClone(e.data.tables);
 const dismiss={...event,id:'dismiss',itemId:dynamics().plans[1].id,status:'dismissed'};
 const rollback=e.transaction('rollback',{},()=>{applyPersonaEvent(e,'origin',dismiss);throw Error('模拟保存中断');});
 assert.equal(rollback.status,'FAILED');
 assert.deepEqual(e.data.tables,before);
 applyPersonaEvent(e,'origin',dismiss);
 assert.deepEqual(tasks(e).map(x=>x.values.status),['完成','取消']);
 assert.deepEqual(activities(e).map(x=>x.values.status),['完成','取消']);
 const report=offstageDiagnostics(e.data);
 assert.equal(report.persona_tasks,2);
 assert.equal(report.persona_closed,2);
 assert.equal(report.pending_tasks,0);
 assert.doesNotMatch(JSON.stringify(report),/求知|合成|origin|npc/);
});

test('explicit unknown, absent side and independent hourly changes keep their owners after reload',()=>{
 let e=fixture();
 e.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:null,'instincts.食':3},rates:{[curiosity]:2,'instincts.食':4}}},'npc');
 const r=e.action('OFFSTAGE_RULE_REGISTER',needRule,'unknown');
 e.action('OFFSTAGE_RULE_REGISTER',{...needRule,slot_key:shadow,name:'求知影',rate_per_hour:3},'absent');
 assert.equal(e.transaction('one',{},()=>e.tick(60)).result.offstage.unknown_slots,1);
 e=new Runtime(e.data);
 assert.equal(e.transaction('two',{},()=>e.tick(60)).status,'COMMITTED');
 assert.equal(e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:r.result.rule_id,delta:5,evidence:'合成依据'},'delta').error.code,'OFFSTAGE_DELTA_UNKNOWN');
 const values=e.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics.values;
 assert.equal(values[curiosity],null);
 assert.equal(values['instincts.食'],11);
 assert.equal(Object.hasOwn(values,shadow),false);
 assert.deepEqual(gauges(e).map(x=>[x.values.field_key,x.values.value]),[[shadow,90]]);
 assert.equal(tasks(e).length,1);
});

test('prior dual ownership and incompatible rule definitions fail without merging or rewriting history',()=>{
 const e=fixture();
 e.action('OFFSTAGE_RULE_REGISTER',needRule,'old');
 assert.equal(e.transaction('then',{},()=>e.tick(60)).status,'COMMITTED');
 e.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:56},rates:{[curiosity]:2}}},'npc');
 const before=structuredClone(e.data.tables);
 assert.equal(e.transaction('next',{},()=>e.tick(60)).error.code,'OFFSTAGE_PERSONA_SOURCE_CONFLICT');
 assert.equal(e.action('OFFSTAGE_DELTA',{subject_ref:'npc',slot_key:curiosity,delta:1,evidence:'合成依据'},'change').error.code,'OFFSTAGE_PERSONA_SOURCE_CONFLICT');
 assert.throws(()=>applyPersonaEvent(e,'npc',{kind:'delta',id:'change-2',deltas:{[curiosity]:1}}),{code:'OFFSTAGE_PERSONA_SOURCE_CONFLICT'});
 assert.equal(offstageDiagnostics(e.data).persona_conflicts,1);
 assert.deepEqual(e.data.tables,before);
 const other=fixture();
 other.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:84},rates:{[curiosity]:5}}},'npc');
 other.action('OFFSTAGE_RULE_REGISTER',needRule,'conflicting');
 assert.equal(other.transaction('next',{},()=>other.tick(60)).error.code,'OFFSTAGE_PERSONA_RULE_CONFLICT');
 assert.equal(other.rows('T_CHAR_DOSSIER').npc.values.persona_dynamics.values[curiosity],84);
 assert.equal(gauges(other).length,0);
});

test('a sparse runtime link binds the same dossier for ticking, direct changes and completion time',()=>{
 const e=fixture(),d=()=>e.rows('T_CHAR_DOSSIER').sparse.values.persona_dynamics;
 e.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:84},rates:{[curiosity]:2}}},'sparse');
 e.newRecord('T_DYN_ENTITY_STATE',{entity_id:'sparse'},'live');
 e.set(['T_SYS_ENTITIES','npc','runtime_state_ref',[]],'live');
 const r=e.action('OFFSTAGE_RULE_REGISTER',needRule,'sparse-rule');
 assert.equal(e.transaction('first',{},()=>e.tick(60)).result.offstage.persona_ticks,1);
 assert.equal(d().values[curiosity],86);
 assert.equal(tasks(e)[0].values.responsible_ref,'npc');
 e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'npc',focus_level:'在场焦点'},'arrival');
 assert.equal(e.transaction('present',{},()=>e.tick(120)).result.offstage.persona_ticks,0);
 const ended=e.clock().ordinal();
 const delta=e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:r.result.rule_id,delta:-30,evidence:'合成'},'sparse-delta');
 assert.deepEqual(delta.result,{before:86,after:56,pushed:false});
 assert.equal(gauges(e).length,0);
 const event={kind:'resolve',id:'done',itemId:d().plans[0].id,status:'completed'};
 const task=tasks(e)[0].values.row_uuid,activity=activities(e)[0].values.row_uuid;
 for(const [table,id,key] of [['T_DYN_TASKS',task,'responsible_ref'],['T_DYN_ACTIVITIES_LIFELINES',activity,'subject_ref']]){
  e.set([table,id,key,[]],'present');
  assert.throws(()=>applyPersonaEvent(e,'sparse',event),{code:'OFFSTAGE_PERSONA_PLAN_CONFLICT'});
  assert.equal(d().plans[0].status,'pending');
  e.set([table,id,key,[]],'npc');
 }
 applyPersonaEvent(e,'sparse',event);
 assert.equal(e.record('M_WORLD_TIME',activities(e)[0].values.advanced_to).values.tick,ended);
});

test('two live owners cannot publish twice or mutate one shared plan',()=>{
 const e=fixture();
 e.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:84},rates:{[curiosity]:2}}},'ambiguous');
 for(const owner of ['npc','second']){
  if(owner==='second')e.newRecord('T_SYS_ENTITIES',{name:'合成',kind:'character'},owner);
  e.newRecord('M_FIELD_REFERENCES',characterOriginValues(owner,'ambiguous'),'ref-'+owner);
  e.set(['T_SYS_ENTITIES',owner,'origin_record_ref',[]],'ref-'+owner);
 }
 const rule=e.action('OFFSTAGE_RULE_REGISTER',needRule,'ambiguous-rule');
 assert.equal(e.transaction('bad-clock',{},()=>e.tick(60)).error.code,'CHARACTER_IDENTITY_AMBIGUOUS');
 assert.equal(e.action('OFFSTAGE_DELTA',{subject_ref:'npc',rule_id:rule.result.rule_id,delta:1,evidence:'合成'},'ambiguous-delta').error.code,'CHARACTER_IDENTITY_AMBIGUOUS');
 assert.equal(tasks(e).length,0);
 assert.equal(e.rows('T_CHAR_DOSSIER').ambiguous.values.persona_dynamics.values[curiosity],84);
});

test('a dossier-only pending plan keeps its original task after acquiring a live entity',()=>{
 const e=fixture();
 e.newRecord('T_CHAR_DOSSIER',{name:'合成',persona_dynamics:{values:{[curiosity]:84},rates:{[curiosity]:2}}},'unbound');
 assert.equal(e.transaction('before-link',{},()=>e.tick(60)).result.offstage.tasks_created,1);
 e.newRecord('M_FIELD_REFERENCES',characterOriginValues('npc','unbound'),'linked');
 e.set(['T_SYS_ENTITIES','npc','origin_record_ref',[]],'linked');
 assert.equal(e.transaction('after-link',{},()=>e.tick(60)).result.offstage.tasks_created,0);
 assert.equal(tasks(e).length,1);
 const event={kind:'resolve',id:'done',itemId:e.rows('T_CHAR_DOSSIER').unbound.values.persona_dynamics.plans[0].id,status:'completed'};
 const task=tasks(e)[0];
 task.metadata.offstage_dossier_ref='other';
 assert.throws(()=>applyPersonaEvent(e,'unbound',event),{code:'OFFSTAGE_PERSONA_PLAN_CONFLICT'});
 task.metadata.offstage_dossier_ref='unbound';
 applyPersonaEvent(e,'unbound',event);
 assert.equal(task.values.status,'完成');
});

test('unknown custom slots stay unknown instead of becoming zero',()=>{
 const e=fixture(),input={...base,name:'未登记感受',subject_ref:'npc',initial_value:null};e.action('OFFSTAGE_RULE_REGISTER',input,'rule:unknown');const result=e.transaction('offstage:unknown',{},()=>e.tick(60));assert.equal(result.status,'COMMITTED');assert.equal(result.result.offstage.unknown_slots,1);assert.equal(gauges(e).length,0);assert.equal(tasks(e).length,0);
 const snapshot=structuredClone(e.data);
 const delta=e.action('OFFSTAGE_DELTA',{subject_ref:'npc',slot_key:input.slot_key,delta:1,evidence:'合成依据'},'test:unknown-direct');
 assert.equal(delta.status,'FAILED');
 assert.equal(delta.error.code,'OFFSTAGE_DELTA_UNKNOWN');
 assert.deepEqual(e.data.tables,snapshot.tables);
 assert.equal(e.data.runtime.revision,snapshot.runtime.revision);
});

test('a retired time command cannot advance the world, and a clock transaction settles offstage effects only once',()=>{
 const e=fixture(),start=e.clock().ordinal();
 e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'药师戒备',subject_ref:'npc',rate_per_hour:20,transaction_name:'药师整理药箱',task_name:'查看药师的药箱'},'rule:npc');
 const raw='<reply><body>1 时间经过了一小时。</body><cells>@TIME: tick(+60m)</cells><archive/></reply>';
 const accepted=acceptReply(e,raw,'offstage-entry');
 assert.equal(accepted.status,'COMMITTED');
 assert.equal(accepted.result.operations[0].error.code,'FORM_MIGRATION_REQUIRED');
 assert.equal(e.clock().ordinal(),start);assert.equal(tasks(e).length,0);
 assert.equal(acceptReply(e,raw,'offstage-entry').status,'REPLAY');
 const tick=()=>e.transaction('offstage:clock',{minutes:60},()=>e.tick(60));
 assert.equal(tick().status,'COMMITTED');assert.equal(tasks(e).length,1);
 const count=Object.keys(e.rows('T_SYS_OFFSTAGE_ADVANCES')).length;assert.ok(count>0);
 assert.equal(tick().status,'REPLAY');assert.equal(e.clock().ordinal(),start+60);
 assert.equal(tasks(e).length,1);assert.equal(Object.keys(e.rows('T_SYS_OFFSTAGE_ADVANCES')).length,count);
});

test('two authorized clock advances settle a routine without relaxing acceptance for pending tasks',()=>{
 const e=fixture(),start=e.clock().ordinal(),slot='custom.restock';
 e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'日常盘点',subject_ref:'npc',slot_key:slot,initial_value:19,rate_per_hour:2,
  task_name:'检查随身物资',routine:{minutes:4,effects:{[slot]:-20}}});
 const advance=(minutes,id)=>{
  const turn=acceptReply(e,'<reply><body>1 驿站过了一段时间。</body><cells/><archive/></reply>',id);
  assert(['COMMITTED','REPLAY'].includes(turn.status));
  if(turn.status==='COMMITTED')assert.deepEqual(turn.result.warnings,[]);
  const clock=e.transaction('offstage:'+id,{minutes},()=>e.tick(minutes));
  assert.equal(clock.status,turn.status);return clock;
 };
 const task=()=>tasks(e).find(row=>row.metadata.offstage_routine);
 const first=advance(32,'first');
 assert.equal(first.status,'COMMITTED');assert.equal(e.clock().ordinal(),start+32);
 assert.equal(task().values.status,'进行');assert.match(task().values.accept_evidence,/日常盘点/);
 // Imported in-progress routines from older saves already have their start stamp.
 e.set(['T_DYN_TASKS',task().values.row_uuid,'accept_evidence',[]],null);
 const second=advance(2,'second');
 assert.equal(second.status,'COMMITTED');assert.equal(e.clock().ordinal(),start+34);
 assert.equal(task().values.status,'完成');assert.match(task().values.accept_evidence,/4 分钟/);
 const activity=Object.values(e.rows('T_DYN_ACTIVITIES_LIFELINES'))[0];
 assert.equal(activity.metadata.offstage_run.worked,4);
 assert.equal(e.record('M_WORLD_TIME',activity.values.start_time).values.tick,start+30);
 assert.equal(e.record('M_WORLD_TIME',activity.values.advanced_to).values.tick,start+34);
 assert.ok(gauges(e)[0].values.value<1);
 assert.equal(advance(2,'second').status,'REPLAY');assert.equal(tasks(e).length,1);
});

test('event closure retains subjective beliefs with stable labels and query-only recall',()=>{
 const e=fixture();e.newRecord('T_DYN_EVENTS',{title:'渡口误会',lifecycle_status:'进行中'},'event');e.newRecord('T_STATIC_FACTS',{name:'客观命题',proposition:'OBJECTIVE_TRUTH_NOT_FOR_CHARACTER'},'fact');
 e.newRecord('T_DYN_COGNITION',{name:'BACKEND_TITLE_A',subject_ref:'npc',target_fact_ref:'fact',event_ref:'event',epistemic_level:'K_MIS',subjective_belief:'药师本人以为门后有人',belief_truth_status:'错误'},'a1');
 e.newRecord('T_DYN_COGNITION',{name:'BACKEND_TITLE_B',subject_ref:'npc',event_ref:'event',epistemic_level:'K1',subjective_belief:'药师仍惦记自己的药箱'},'a2');
 e.newRecord('T_DYN_COGNITION',{subject_ref:'present',event_ref:'event',epistemic_level:'K3',subjective_belief:'OTHER_CHARACTER_PRIVATE_BELIEF'},'other');e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K0',subjective_belief:'K0_NEVER_KNOWN'},'unseen');
 const closed=e.action('EVENT_CLOSE',{event_ref:'event'},'event-close');assert.equal(closed.status,'COMMITTED');assert.equal(closed.result.retained_event,3);
 for(const id of ['a1','a2','other']){const row=e.rows('T_DYN_COGNITION')[id];assert.equal(row.values.lifecycle_phase,'离场确信');assert.equal(row.values.closure_reason,'事件结束');assert.equal(row.values.closure_event_ref,'event');}assert.notEqual(e.rows('T_DYN_COGNITION').unseen.values.lifecycle_phase,'离场确信');
 const scope={audience:'character',subject_ref:'npc',world_ref:'tisya-world-a',branch_ref:'main'},all=slots=>Object.values(slots).join('\n'),resident=all(materials(e,scope));
 for(const hidden of ['门后有人','药箱','OTHER_CHARACTER_PRIVATE_BELIEF','OBJECTIVE_TRUTH_NOT_FOR_CHARACTER','BACKEND_TITLE_A'])assert(!resident.includes(hidden),hidden);
 const recalled=all(materials(e,scope,'门后'));assert(recalled.includes('角色认知1'));assert(recalled.includes('药师本人以为门后有人'));for(const hidden of ['药箱','OTHER_CHARACTER_PRIVATE_BELIEF','OBJECTIVE_TRUTH_NOT_FOR_CHARACTER','BACKEND_TITLE_A'])assert(!recalled.includes(hidden),hidden);
 const before=JSON.stringify(e.data.tables),again=e.action('COGNITION_SETTLE',{},'event-settle-again');assert.equal(again.status,'COMMITTED');assert.equal(JSON.stringify(e.data.tables),before);
 e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K2',subjective_belief:'后来补入的另一条误信'},'a0');e.action('COGNITION_SETTLE',{},'event-settle-new');assert.equal(e.rows('T_DYN_COGNITION').a1.values.subject_sequence,1);assert.equal(e.rows('T_DYN_COGNITION').a2.values.subject_sequence,2);assert(e.rows('T_DYN_COGNITION').a0.values.subject_sequence>2);assert(all(materials(e,scope,'门后')).includes('角色认知1'));
 const author=all(materials(e,{...scope,audience:'author'}));assert(author.includes('OTHER_CHARACTER_PRIVATE_BELIEF'));assert(author.includes('OBJECTIVE_TRUTH_NOT_FOR_CHARACTER'));
});

test('departure and later world progression share one idempotent cognition transaction',()=>{
 const e=fixture();e.newRecord('T_DYN_EVENTS',{title:'仍在进行的事件',lifecycle_status:'进行中'},'event');e.newRecord('T_DYN_EVENTS',{title:'药师离开渡口'},'departure');
 e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'npc',focus_level:'在场次要'},'npc-presence');e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K_MIS',subjective_belief:'药师离场时仍以为守卫没有看见他'},'npc-cog');e.newRecord('T_DYN_COGNITION',{subject_ref:'present',event_ref:'event',epistemic_level:'K1',subjective_belief:'守卫仍在场观察'},'present-cog');
 const left=e.action('CHARACTER_DEPART',{presence_ref:'npc-presence',departure_event_ref:'departure'},'depart:npc');assert.equal(left.status,'COMMITTED');assert.equal(left.result.retained_departure,1);assert.equal(e.rows('T_DYN_COGNITION')['npc-cog'].values.lifecycle_phase,'离场确信');assert.equal(e.rows('T_DYN_COGNITION')['npc-cog'].values.closure_event_ref,'departure');assert.notEqual(e.rows('T_DYN_COGNITION')['present-cog'].values.lifecycle_phase,'离场确信');
 const tables=JSON.stringify(e.data.tables),replay=e.action('CHARACTER_DEPART',{presence_ref:'npc-presence',departure_event_ref:'departure'},'depart:npc');assert.equal(replay.status,'REPLAY');assert.equal(JSON.stringify(e.data.tables),tables);
 const tick=e.transaction('after-departure',{},()=>e.tick(60));assert.equal(tick.status,'COMMITTED');assert.equal(tick.result.offstage.cognition.retained_departure,0);assert.equal(JSON.stringify(e.data.tables),tables);
 const closed=e.action('EVENT_CLOSE',{event_ref:'event'},'close-after-departure');assert.equal(closed.result.retained_event,1);assert.equal(e.rows('T_DYN_COGNITION')['present-cog'].values.lifecycle_phase,'离场确信');
});

test('only an explicit same-subject acyclic correction retires an old belief',()=>{
 const e=fixture();e.newRecord('T_DYN_EVENTS',{title:'纠正误信',lifecycle_status:'进行中'},'event');e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K_MIS',subjective_belief:'OLD_MISTAKEN_BELIEF'},'old');e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K2',subjective_belief:'CURRENT_OWN_BELIEF',supersedes_ref:'old'},'new');
 const settled=e.action('COGNITION_SETTLE',{},'settle-correction');assert.equal(settled.status,'COMMITTED');assert.equal(settled.result.superseded,1);assert.equal(e.rows('T_DYN_COGNITION').old.values.lifecycle_phase,'已被修正');assert.notEqual(e.rows('T_DYN_COGNITION').new.values.lifecycle_phase,'已被修正');
 const scope={audience:'character',subject_ref:'npc',world_ref:'tisya-world-a',branch_ref:'main'},text=Object.values(materials(e,scope,'BELIEF')).join('\n');assert(!text.includes('OLD_MISTAKEN_BELIEF'));assert(text.includes('CURRENT_OWN_BELIEF'));
 e.newRecord('T_DYN_COGNITION',{subject_ref:'present',event_ref:'event',epistemic_level:'K3',subjective_belief:'FOREIGN_CORRECTION',supersedes_ref:'new'},'foreign');const rejected=e.action('COGNITION_SETTLE',{},'reject-foreign-correction');assert.equal(rejected.status,'FAILED');assert.equal(rejected.error.code,'COGNITION_SUPERSESSION');assert.notEqual(e.rows('T_DYN_COGNITION').new.values.lifecycle_phase,'已被修正');
 e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K2',subjective_belief:'CYCLE_B',supersedes_ref:'new'},'cycle-b');const cycle=e.transaction('reject-cycle',{},()=>{e.set('T_DYN_COGNITION#new.supersedes_ref','cycle-b');e.action('COGNITION_SETTLE',{},'nested-cycle');});assert.equal(cycle.status,'FAILED');assert.equal(cycle.error.code,'COGNITION_SUPERSESSION');assert.equal(e.rows('T_DYN_COGNITION').new.values.supersedes_ref,'old');
});

test('unknown event or presence state cannot manufacture a departure belief',()=>{
 const e=fixture();e.newRecord('T_DYN_EVENTS',{title:'状态待定'},'event');e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'npc',focus_level:'在场次要'},'npc-presence');e.newRecord('T_DYN_COGNITION',{subject_ref:'npc',event_ref:'event',epistemic_level:'K1',subjective_belief:'仍属事件中'},'cog');
 e.set('T_DYN_EVENTS#event.lifecycle_status','已结束','unknown');e.set('T_DYN_SCENE_PARTICIPANTS#npc-presence.focus_level','离场索引','unknown');const result=e.action('COGNITION_SETTLE',{},'unknown-lifecycle');assert.equal(result.status,'COMMITTED');assert.equal(result.result.retained_event,0);assert.equal(result.result.retained_departure,0);assert.notEqual(e.rows('T_DYN_COGNITION').cog.values.lifecycle_phase,'离场确信');
});

test('planner receives genuine offstage candidates once and excludes the player and current cast',async()=>{
 const {activity}=await import('../engine/companion-policy.mjs');
 const e=fixture();
 e.action('OFFSTAGE_RULE_REGISTER',{...base,name:'巡查',transaction_name:'查看药箱',task_name:'清点药材',subject_ref:'npc',rate_per_hour:20},'rule:pharmacy');
 e.transaction('slot-window',{},()=>e.tick(60));
 const before=JSON.stringify(e.data.tables.T_DYN_ACTIVITIES_LIFELINES);
 const items=activity({state:e.data},'tisya-world-a','player');
 assert.equal(items.length,1);assert.equal(items[0].人物,'远行药师');
 assert.ok(items[0].目标);assert.equal(JSON.stringify(e.data.tables.T_DYN_ACTIVITIES_LIFELINES),before);
});

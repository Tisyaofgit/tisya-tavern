import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createMatrixHost} from '../engine/host.mjs';
import {characterOriginChanges} from '../engine/character-identity.mjs';
import {createConditionService} from '../tables/condition-service.js';
import {buildWorldTagPack,evaluateTagConditions,compileTagProjection} from '../engine/tag-system.mjs';
import {openHeartStore} from '../engine/heart-store.mjs';
import {createWorldlineConfigService} from '../engine/worldline-config.mjs';
import {createWorldlineWorkspace} from '../engine/worldline-workspace.mjs';
import {createWorldlineStoryRuntime} from '../engine/worldline-story.mjs';
import {createJourneyMailSource} from '../journey-mail-source.js';
import {createWorldbookConditionGate} from '../worldbook-conditions.js';
import {CONDITION_PROVIDER} from '../tables/condition-runtime.js';

const catalog=JSON.parse(fs.readFileSync(new URL('../engine/catalog.json',import.meta.url),'utf8'));
const clone=structuredClone;
async function fixture({oldSchema=false,policy={}}={}){
 const initial=clone(catalog);if(oldSchema)initial.tables.find(t=>t.id==='T_SYS_SOURCE_ROUTES').fields=initial.tables.find(t=>t.id==='T_SYS_SOURCE_ROUTES').fields.filter(f=>!f.key.startsWith('condition_'));
 const disk=new Map(),ctx={chatId:'condition-db',characterId:1,chat:[],extensionSettings:{},chatMetadata:{},saveChat:async()=>true};let writes=0,busy=false,draws=0,drawValue=.2,failCommit=false;
 const storage={get:async id=>clone(disk.get(id)),set:async(id,value)=>{disk.set(id,clone(value));},commit:async(id,revision,value)=>{if(failCommit)throw Error('condition disk failed');if((disk.get(id)?.local_revision??0)!==revision)return false;writes++;disk.set(id,clone(value));return true;}};
 const options={getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>initial,storage,persistSettings:async()=>true,persistMetadata:async()=>true,assertIdle:()=>{if(busy)throw Error('generation busy');}};
 let host=createMatrixHost(options);await host.ensureDatabase();
 const save=async changes=>{const db=await host.readDatabase();return host.commitDatabase({operationId:'test:'+crypto.randomUUID(),expectedRevision:db.revision,contextKey:db.contextKey,changes});};
 const source={tableId:'T_SYS_SOURCE_ROUTES',recordId:'gate',values:{source_name:'体力门禁',source_type:'worldbook',activation_condition:'gate-condition',...policy}};
 await save([
  {tableId:'T_CHAR_DOSSIER',recordId:'person-profile',values:{name:'阿青'}},
  ...characterOriginChanges({entityId:'person',dossierId:'person-profile',originId:'person-origin'}),
  {tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{name:'体力',entity_id:'person',field_key:'stamina',value:20}},
  source,
  {tableId:'M_FIELD_REFERENCES',recordId:'stamina-ref',values:{owner_table:'M_CONDITIONS',owner_row_uuid:'gate-condition',owner_field:'lhs_ref',target_table:'T_DYN_ENTITY_GAUGES',target_row_uuid:'stamina',target_field:'value',reference_kind:'cell',resolution_status:'resolved'}},
  {tableId:'M_CONDITIONS',recordId:'gate-condition',values:{owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:'gate',owner_field:'activation_condition',group_key:'eligible',sequence:0,combine:'all',predicate_kind:'comparison',lhs_ref:'stamina-ref',comparator:'ge',rhs_kind:'number',rhs_number:10,value_state:'known'}}
 ]);
 if(oldSchema)host=createMatrixHost({...options,loadCatalog:async()=>catalog});
 const make=()=>createConditionService({database:host.createConditionDatabaseBridge(),getContext:()=>ctx,draw:()=>{draws++;return drawValue;}}),service=make();
 const ref=async()=>{const rule=(await service.describeConditionRules()).find(r=>r.id==='gate');assert(rule.valid,rule.diagnostic);return {bookRef:'世界书',uid:7,provider:CONDITION_PROVIDER,ruleRef:rule.id,ruleVersion:rule.revision};};
 const run=async(options={})=>service.evaluateConditionEntries({requestId:'scan',entryRefs:[await ref()],dryRun:false,...options});
 const next=async()=>{ctx.chat.push({is_user:false,mes:'<reply><body>继续第 '+(ctx.chat.length+1)+' 轮。</body></reply>'});await host.sync();};
 return {ctx,host,options,service,make,save,ref,run,next,disk,reads:()=>host.readDatabase(),writes:()=>writes,draws:()=>draws,setDraw:n=>drawValue=n,setBusy:v=>busy=v,setFailure:v=>failCommit=v};
}

test('canonical gate reads standard cells and records one chance through the actual Matrix owner',async()=>{
 const f=await fixture(),before=await f.reads(),start=f.writes(),result=await f.run();assert.equal(result.results[0].state,'matched');assert.equal(f.writes(),start+1);assert.equal(f.draws(),1);await result.assertCurrent();
 const after=await f.reads();assert.deepEqual(after.state.tables,before.state.tables);assert.equal(Object.values(after.state.runtime.receipts).filter(r=>r.result?.source?.kind==='worldbook-condition').length,1);
 assert.equal((await f.run()).results[0].state,'matched');assert.equal(f.draws(),1);assert.equal(f.writes(),start+1);
});
test('current false and unknown values cannot reuse an earlier successful chance',async()=>{
 const f=await fixture();await f.run();const originalRef=await f.ref();
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:2}}]);assert.equal((await f.ref()).ruleVersion,originalRef.ruleVersion);let n=f.writes();assert.equal((await f.run()).results[0].state,'not_matched');assert.equal(f.writes(),n);
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:null},states:{value:'unknown'}}]);n=f.writes();assert.equal((await f.run()).results[0].state,'unknown');assert.equal(f.writes(),n);assert.equal(f.draws(),1);
});
test('all policies retain probability, successful-count limits, cooldown and inclusive turn windows',async()=>{
 const f=await fixture({policy:{condition_chance:50,condition_cooldown_turns:2,condition_limit:2,condition_start_turn:1,condition_end_turn:4}});f.setDraw(.1);
 assert.equal((await f.run()).results[0].reasonCode,'outside-window');assert.equal(f.draws(),0);
 await f.next();assert.equal((await f.run()).results[0].state,'matched');
 await f.next();assert.equal((await f.run()).results[0].reasonCode,'cooldown');
 await f.next();assert.equal((await f.run()).results[0].state,'matched');
 await f.next();assert.equal((await f.run()).results[0].reasonCode,'limit');
 await f.next();assert.equal((await f.run()).results[0].reasonCode,'outside-window');assert.equal(f.draws(),2);
 const miss=await fixture({policy:{condition_chance:0}});assert.equal((await miss.run()).results[0].reasonCode,'miss');await miss.run();assert.equal(miss.draws(),1);
});
test('whole-batch validation precedes any draw or receipt; changed chance cannot reroll an existing opportunity',async()=>{
 const f=await fixture(),ref=await f.ref(),start=f.writes();
 await assert.rejects(f.run({entryRefs:[ref,{...ref,uid:8,ruleRef:'missing'}]}),/尚未登记/);assert.equal(f.draws(),0);assert.equal(f.writes(),start);
 await assert.rejects(f.run({entryRefs:[ref,{...ref,ruleRef:'other'}]}),/重复/);assert.equal(f.draws(),0);
 await assert.rejects(f.run({entryRefs:[{...ref,ruleVersion:1}]}),/版本/);assert.equal(f.draws(),0);
 await f.run({entryRefs:[{...ref,chance:50}]});await assert.rejects(f.run({entryRefs:[{...ref,chance:60}]}),/不能|未重新抽签/);assert.equal(f.draws(),1);
});
test('explicit unknown policy never falls back to a permissive default',async()=>{
 const f=await fixture(),ref=await f.ref();await f.save([{tableId:'T_SYS_SOURCE_ROUTES',recordId:'gate',values:{condition_chance:null},states:{condition_chance:'unknown'}}]);
 const n=f.writes(),listed=await f.service.describeConditionRules();assert.equal(listed[0].valid,false);assert.match(listed[0].diagnostic,/尚未确认/);
 await assert.rejects(f.run({entryRefs:[ref]}),/尚未确认/);assert.equal(f.draws(),0);assert.equal(f.writes(),n);
});
test('restarted and concurrent consumers share one durable opportunity',async()=>{
 const f=await fixture(),ref=await f.ref(),service=f.make(),request={requestId:'second-scan',entryRefs:[ref],dryRun:false};
 const runs=await Promise.allSettled([f.run(),service.evaluateConditionEntries(request)]);assert(runs.some(r=>r.status==='fulfilled'));
 const failures=runs.filter(r=>r.status==='rejected');assert(failures.every(r=>/另一页面|同一操作ID/.test(r.reason.message)));
 const n=f.writes(),before=f.draws();assert.equal((await f.make().evaluateConditionEntries(request)).results[0].state,'matched');assert.equal(f.writes(),n);assert.equal(f.draws(),before);
 assert.equal(Object.values((await f.reads()).state.runtime.receipts).filter(r=>r.result?.source?.kind==='worldbook-condition').length,1);
});
test('source edits invalidate selected rule versions and scanned snapshots',async()=>{
 const f=await fixture(),ref=await f.ref(),result=await f.run();
 await f.save([{tableId:'M_CONDITIONS',recordId:'gate-condition',values:{rhs_number:15}}]);
 assert.notEqual((await f.ref()).ruleVersion,ref.ruleVersion);await assert.rejects(result.assertCurrent(),/已变化/);await assert.rejects(f.run({entryRefs:[ref]}),/版本/);
 await assert.rejects(f.run(),/旧机会不能重抽/);assert.equal(f.draws(),1);
});
test('private input and explicit expiry never reveal a successful gate or consume chance',async()=>{
 const f=await fixture();await f.save([{tableId:'M_ACCESS_RULES',recordId:'secret-access',values:{owner_table:'T_DYN_ENTITY_GAUGES',owner_row_uuid:'stamina',owner_field:'value',audience_kind:'character',audience_entity_ref:'person',permission:'read',decision:'allow',value_state:'known'}}]);
 const n=f.writes();assert.equal((await f.run()).results[0].reasonCode,'private');assert.equal(f.draws(),0);assert.equal(f.writes(),n);
 const g=await fixture();await g.save([{tableId:'T_SYS_SOURCE_ROUTES',recordId:'gate',values:{expiry_condition:'expired'}},{tableId:'M_CONDITIONS',recordId:'expired',values:{owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:'gate',owner_field:'expiry_condition',group_key:'expiry',sequence:0,combine:'all',predicate_kind:'observed_boolean',observed_result:true,value_state:'known'}}]);
 assert.equal((await g.run()).results[0].state,'not_matched');assert.equal(g.draws(),0);
});
test('generation capability only records gate receipts; business writes retain idle guard',async()=>{
 const f=await fixture();f.setBusy(true);assert.equal((await f.run()).results[0].state,'matched');
 await assert.rejects(f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:9}}]),/generation busy/);
 const db=await f.reads();assert.throws(()=>f.host.createConditionDatabaseBridge().commitGate({operationId:'forged',expectedRevision:db.revision,contextKey:db.contextKey,source:{kind:'worldbook-condition'},changes:[{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:9}}]}),/不可改写/);
 assert.equal((await f.reads()).state.tables.T_DYN_ENTITY_GAUGES.stamina.values.value,20);
});
test('old schema defaults stay read-only until an explicit normal form edit installs optional fields',async()=>{
 const f=await fixture({oldSchema:true}),before=await f.reads(),n=f.writes();assert(!before.state.schema.T_SYS_SOURCE_ROUTES.fields.some(f=>f.key==='condition_chance'));
 assert.equal((await f.service.describeConditionRules())[0].valid,true);assert.equal(f.writes(),n);assert.deepEqual((await f.reads()).state,before.state);
 await f.save([{tableId:'T_SYS_SOURCE_ROUTES',recordId:'gate',values:{condition_chance:0}}]);assert.equal((await f.run()).results[0].reasonCode,'miss');assert.equal((await f.reads()).state.tables.T_DYN_ENTITY_GAUGES.stamina.values.value,20);
});
test('failed persistence retains the original error and no successful chance receipt',async()=>{
 const f=await fixture(),n=f.writes();f.setFailure(true);await assert.rejects(f.run(),/condition disk failed/);assert.equal(f.writes(),n);assert.equal(Object.values((await f.reads()).state.runtime.receipts).filter(r=>r.result?.source?.kind==='worldbook-condition').length,0);
 f.setFailure(false);assert.equal((await f.run()).results[0].state,'matched');assert.equal(f.writes(),n+1);
});
test('actual scan gate consumes canonical definitions and preserves host entry fields',async()=>{
 const f=await fixture({policy:{condition_chance:0}}),ref=await f.ref(),gate=createWorldbookConditionGate({getContext:()=>f.ctx,engine:f.service});
 const entry={world:'世界书',uid:7,content:'受控资料',disable:false,useProbability:false,order:42,position:3,extensions:{tisyaWorldbook:{condition:{mode:'external',provider:ref.provider,ruleRef:ref.ruleRef,ruleVersion:ref.ruleVersion}}}};
 const original=clone(entry),data={globalLore:[entry],characterLore:[],chatLore:[],personaLore:[]};gate.begin();await gate.entriesLoaded(data);assert.equal(data.globalLore.length,0);assert.deepEqual(entry,original);await gate.scanDone({activated:{entries:new Map()}});await gate.assertReady();assert.equal(f.draws(),1);
});

test('minimal editor saves into the same canonical rules consumed by worldbook scanning',async()=>{
 const f=await fixture(),data=await f.service.listConditionRules();assert.equal(data.format,'tisya.condition-form/1');assert(!data.cells.some(c=>c.table==='T_SYS_SOURCE_ROUTES'));assert(!data.cells.some(c=>c.field==='owner_row_uuid'));
 const cell=data.cells.find(c=>c.table==='T_DYN_ENTITY_GAUGES'&&c.id==='stamina'&&c.field==='value');assert(cell);
 const input={name:'阶段条件',active:{combine:'all',rows:[{cell:cell.key,comparator:'ge',kind:'number',value:15}]},expiry:{combine:'all',rows:[]},policy:{chance:100,cooldown:0,start:0}};
 const saved=await f.service.saveConditionRule(input,data.revision,data.contextKey);assert.equal(saved.editable,true);assert.equal(saved.name,'阶段条件');
 const ref={bookRef:'测试书',uid:8,provider:CONDITION_PROVIDER,ruleRef:saved.id,ruleVersion:saved.revision};
 const run=()=>f.service.evaluateConditionEntries({requestId:'editor',entryRefs:[ref],dryRun:false});assert.equal((await run()).results[0].state,'matched');
 const db=await f.reads();assert.equal(db.state.tables.T_DYN_ENTITY_GAUGES.stamina.values.value,20);assert.equal(db.state.tables.T_SYS_SOURCE_ROUTES[saved.id].values.source_name,'阶段条件');
 const nodes=Object.values(db.state.tables.M_CONDITIONS).filter(r=>r.values.owner_row_uuid===saved.id);assert.equal(nodes.length,1);assert.equal(nodes[0].values.rhs_number,15);assert(!Object.hasOwn(nodes[0].values,'source'));
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:5}}]);assert.equal((await run()).results[0].state,'not_matched');
 await assert.rejects(f.service.saveConditionRule({...input,name:'过时草稿'},data.revision,data.contextKey),/已变化/);
 const current=await f.service.listConditionRules();await assert.rejects(f.service.saveConditionRule({...input,name:'坏引用',active:{combine:'all',rows:[{...input.active.rows[0],cell:'missing'}]}},current.revision,current.contextKey),/引用/);
 const before=await f.reads(),updated=await f.service.saveConditionRule({...saved,name:'修改阶段条件',active:{combine:'any',rows:[{...input.active.rows[0],value:3}]}},current.revision,current.contextKey);assert.notEqual(updated.revision,saved.revision);
 const after=await f.reads();assert.equal(Object.keys(after.state.tables.M_CONDITIONS).length,Object.keys(before.state.tables.M_CONDITIONS).length);assert.equal(Object.keys(after.state.tables.M_FIELD_REFERENCES).length,Object.keys(before.state.tables.M_FIELD_REFERENCES).length);
});
test('minimal editor preserves extended conditions and blocks stale context and nonnumeric comparisons',async()=>{
 const f=await fixture();let data=await f.service.listConditionRules();const rule=data.rules[0];
 await assert.rejects(f.service.saveConditionRule({...rule,active:{combine:'all',rows:[{...rule.active.rows[0],kind:'text',value:'20'}]}},data.revision,data.contextKey),/类型/);
 await assert.rejects(f.service.saveConditionRule(rule,data.revision,'another-chat'),/会话/);
 await f.save([{tableId:'M_CONDITIONS',recordId:'gate-condition',values:{narrative:'有额外依据，不可丢弃'}}]);data=await f.service.listConditionRules();assert.equal(data.rules[0].editable,false);
 const before=await f.reads();await assert.rejects(f.service.saveConditionRule(data.rules[0],data.revision,data.contextKey),/扩展判定/);assert.deepEqual(await f.reads(),before);
});

test('a condition anchor exports every row in the same any/all group',async()=>{
 const f=await fixture();await f.save([
  {tableId:'M_CONDITIONS',recordId:'gate-condition',values:{combine:'any',rhs_number:30}},
  {tableId:'M_CONDITIONS',recordId:'gate-condition-second',values:{owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:'gate',owner_field:'activation_condition',group_key:'eligible',sequence:1,combine:'any',predicate_kind:'comparison',lhs_ref:'stamina-ref',comparator:'ge',rhs_kind:'number',rhs_number:10,value_state:'known'}}
 ]);
 assert.equal((await f.run()).results[0].state,'matched','The second row must satisfy any even when the anchor row is false');
 const db=await f.reads(),request={conditionRefs:['gate']};
 assert.equal(f.service.projectConditionReferences(request,db).results.gate,'matched');
 db.state.tables.M_FIELD_REFERENCES['stamina-ref'].values.owner_row_uuid='foreign';
 assert.equal(f.service.projectConditionReferences(request,db).results.gate,'not_matched');
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:5}}]);assert.equal((await f.run()).results[0].state,'not_matched');
});

test('a one-use tag spends nothing before assignment and remains available on its first eligible turn',async()=>{
 const f=await fixture({policy:{condition_limit:1}});
 const pack=buildWorldTagPack({id:'tag-world',name:'合成测试世界'}),tag=pack.tags[0];
 pack.enabled=true;tag.trigger.condition_ref='gate';
 const world={world_tag_ids:[]},state={tables:{T_STATIC_WORLDS:{one:{values:world}}}};
 const input={state,packs:[pack],service:f.service},before=f.writes();
 assert.deepEqual(await evaluateTagConditions(input),{});
 assert.equal(f.writes(),before);assert.equal(f.draws(),0);
 await f.next();world.world_tag_ids.push(tag.id);
 const conditionResults=await evaluateTagConditions(input);
 assert.equal(conditionResults[tag.id],'matched');assert.equal(f.draws(),1);
 assert.equal(compileTagProjection({...input,conditionResults}).hits[0].tag.id,tag.id);
 assert.deepEqual(f.service.referenceReport(),{batches:0,references:0,rejected:0,code:null,tagCandidates:1,tagSkipped:1});
});

test('media routes and activation anchors share a read-only projection including expiry, grants and scope',async()=>{
 const f=await fixture({policy:{condition_chance:0,condition_limit:0}});
 await f.host.mutate(engine=>{
  for(const [id,ref]of [['route','gate'],['node','gate-condition']])engine.newRecord('T_SYS_MEDIA_ASSETS',{kind:'图像',purpose:'条件CG',trigger_condition:ref,asset_locator:'tisya-media://'+id},id);
  engine.newRecord('M_CONDITIONS',{owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:'gate',owner_field:'expiry_condition',group_key:'expiry',sequence:0,combine:'all',predicate_kind:'observed_boolean',observed_result:false,value_state:'known'},'expired');
  engine.set(['T_SYS_SOURCE_ROUTES','gate','expiry_condition',[]],'expired','known');
 });
 const db=await f.reads(),tables=db.state.tables,n=f.writes();let reads=0;
 const service=createConditionService({database:{read:async()=>{reads++;return db;},commitGate:()=>assert.fail('media committed')},getContext:()=>f.ctx,draw:()=>assert.fail('media drew chance')});
 async function checkPair(state,reasonCode){
  const recordIds=['node','route'],before=reads,{results}=await service.evaluateMediaConditions({recordIds});
  assert.equal(reads,before+1);assert.deepEqual(results.map(row=>row.recordId),recordIds);
  assert.deepEqual(results.map(row=>[row.state,row.reasonCode]),recordIds.map(()=>[state,reasonCode]));
  const projected=service.projectConditions(db,['gate']).get('gate');
  for(const row of results)assert.equal(row.conditionRevision,projected?.revision);
  return results[0].conditionRevision;
 }
 const active=await checkPair('matched','ready');
 tables.M_CONDITIONS.expired.values.observed_result=true;
 assert.notEqual(await checkPair('not_matched','unmatched'),active);
 tables.M_CONDITIONS.expired.values.value_state='unknown';
 await checkPair('unknown','unknown');
 Object.assign(tables.M_CONDITIONS.expired.values,{value_state:'known',observed_result:false});
 (tables.M_ACCESS_RULES??={}).deny={values:{owner_table:'M_CONDITIONS',owner_row_uuid:'expired',owner_field:'observed_result',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}};
 await checkPair('not_matched','private');delete tables.M_ACCESS_RULES.deny;
 tables.M_ACCESS_RULES.deny={values:{owner_table:'T_SYS_MEDIA_ASSETS',owner_row_uuid:'node',owner_field:'trigger_condition',audience_kind:'public',permission:'read',decision:'deny',value_state:'known'}};
 assert.deepEqual((await service.evaluateMediaConditions({recordIds:['node','route']})).results.map(r=>r.reasonCode),['private','ready']);
 delete tables.M_ACCESS_RULES.deny;
 tables.T_SYS_MEDIA_ASSETS.node.values.trigger_condition='expired';
 assert.equal((await service.evaluateMediaConditions({recordIds:['node']})).results[0].reasonCode,'invalid_condition');
 tables.T_SYS_MEDIA_ASSETS.node.values.trigger_condition='gate-condition';
 const meta=Object.values(tables.X_RECORD_META).find(row=>row.values.table_id==='T_SYS_SOURCE_ROUTES'&&row.values.record_id==='gate');
 meta.values.record_status='归档';await checkPair('not_matched','out_of_scope');
 assert.equal(f.writes(),n);assert.equal(f.draws(),0);
});

test('media CG reads the same canonical condition groups without writes, chance, or permissive fallback',async()=>{
 const f=await fixture();
 await f.save([{tableId:'T_SYS_MEDIA_ASSETS',recordId:'cg',values:{kind:'图像',purpose:'条件CG',display_variant:'月夜',scene_description:'月下大厅',trigger_condition:'gate-condition',asset_locator:'tisya-media://cg'}}]);
 const start=f.writes(),draws=f.draws(),evaluate=()=>f.service.evaluateMediaConditions({recordIds:['cg']});
 let result=await evaluate();assert.equal(result.results[0].state,'matched');assert.equal(f.writes(),start);assert.equal(f.draws(),draws);
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:2}}]);assert.equal((await evaluate()).results[0].state,'not_matched');
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:null},states:{value:'unknown'}}]);assert.equal((await evaluate()).results[0].state,'unknown');
 await f.save([{tableId:'T_SYS_MEDIA_ASSETS',recordId:'open',values:{kind:'图像',purpose:'条件CG',asset_locator:'tisya-media://open'}}]);assert.equal((await f.service.evaluateMediaConditions({recordIds:['open']})).results[0].reasonCode,'missing_condition');
 await f.save([{tableId:'T_SYS_MEDIA_ASSETS',recordId:'other',values:{kind:'图像',purpose:'条件CG',asset_locator:'tisya-media://other'}},{tableId:'M_CONDITIONS',recordId:'alien-condition',values:{owner_table:'T_SYS_MEDIA_ASSETS',owner_row_uuid:'other',owner_field:'trigger_condition',group_key:'other',sequence:0,combine:'all',predicate_kind:'observed_boolean',observed_result:true,value_state:'known'}},{tableId:'T_SYS_MEDIA_ASSETS',recordId:'broken',values:{kind:'图像',purpose:'条件CG',trigger_condition:'alien-condition',asset_locator:'tisya-media://broken'}}]);assert.equal((await f.service.evaluateMediaConditions({recordIds:['broken']})).results[0].reasonCode,'invalid_condition');
 await f.save([{tableId:'M_ACCESS_RULES',recordId:'secret-media-input',values:{owner_table:'T_DYN_ENTITY_GAUGES',owner_row_uuid:'stamina',owner_field:'value',audience_kind:'character',audience_entity_ref:'person',permission:'read',decision:'allow',value_state:'known'}}]);
 assert.equal((await evaluate()).results[0].state,'not_matched');assert.equal((await evaluate()).results[0].reasonCode,'private');assert.equal(f.draws(),draws);
});

test('read-only condition references serve worldline and journey projections without draws or receipts',async()=>{
 const f=await fixture(),before=f.writes(),draws=f.draws();
 const first=await f.service.evaluateConditionReferences({conditionRefs:['gate']});assert.equal(first.results.gate,'matched');assert.equal(f.writes(),before);assert.equal(f.draws(),draws);
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:2}}]);assert.equal((await f.service.evaluateConditionReferences({conditionRefs:['gate']})).results.gate,'not_matched');
 await f.save([{tableId:'T_DYN_ENTITY_GAUGES',recordId:'stamina',values:{value:null},states:{value:'unknown'}}]);assert.equal((await f.service.evaluateConditionReferences({conditionRefs:['gate']})).results.gate,'unknown');
 const missing=await f.service.evaluateConditionReferences({conditionRefs:['missing']});assert.equal(missing.results.missing,'not_matched');assert.equal(f.draws(),draws);
});

test('shared role gates use each consumer’s bound view once with no second read or opportunity',async()=>{
 const f=await fixture({policy:{condition_chance:0}});
 const role_rules=['person','other'].map(entity_ref=>({entity_ref,presence:'conditional',condition_ref:'gate'}));
 await f.save([
  {tableId:'T_CHAR_DOSSIER',recordId:'other-profile',values:{name:'小满'}},
  ...characterOriginChanges({entityId:'other',dossierId:'other-profile',originId:'other-origin'})
 ]);
 await createWorldlineConfigService({read:f.reads,commit:f.host.commitDatabase}).save({role_rules});
 const db=await f.reads(),before=clone(db.state),writes=f.writes(),getContext=()=>f.ctx;
 let reads=0;
 const database={read:async()=>{reads++;return db;},commitGate:()=>assert.fail('no receipt')};
 const service=createConditionService({database,getContext,draw:()=>assert.fail('no draw')});
 const conditions=(conditionRefs,snapshot)=>{
  assert.equal(snapshot,db);assert.deepEqual(conditionRefs,['gate']);
  return service.projectConditionReferences({conditionRefs},snapshot).results;
 };
 const heart=await openHeartStore({world:database,global:{read:async()=>({})},getScope:()=>({}),assertCurrent(){},conditions});
 assert.deepEqual(heart.scope.people.map(p=>p.entity).sort(),['other','person']);assert.equal(reads,1);
 const mail=createJourneyMailSource({getContext,getConditions:conditions});
 const contacts=await mail.read(db,{contactsOnly:true});
 assert.deepEqual(contacts.contacts.map(p=>p.id).sort(),['other','person']);assert.equal(reads,1);
 const workspace=createWorldlineWorkspace();
 workspace.importPackage({id:'world.gate',version:'1.0.0',characters:[],resources:[{id:'sun',kind:'background'}],
  bindings:[{condition_ref:'gate',use:'sun'}],effects:[],panels:[],forms:[],blocks:[]});
 const story=createWorldlineStoryRuntime({workspace,read:database.read,reader:{},evaluateConditions:service.projectConditionReferences,resolveResource:r=>'blob:'+r.id});
 const resolve=story.createBlockResolver({includeAudio:false});
 const blocks=await Promise.all([resolve({}),resolve({})]);
 assert(blocks.every(b=>b.images[0]?.id==='world.gate:sun'));assert.equal(reads,2);
 const host=createMatrixHost({...f.options,conditionService:service});
 const response=await host.sync({preview:true});
 host.controller.run=async()=>{f.ctx.chatId='different-chat';return response;};
 assert.equal(await host.sync(),response);
 assert.equal(reads,2);
 assert.deepEqual(service.referenceReport(),{batches:4,references:4,rejected:0,code:'CONDITION_PROJECTION_OK'});
 assert.equal(f.writes(),writes);assert.deepEqual(db.state,before);
});

test('bound references reject mismatched views and fail closed on private, missing or unknown data',async()=>{
 const f=await fixture(),db=await f.reads(),request={conditionRefs:['gate','PRIVATE-REF-CANARY']};
 const project=(view=db)=>f.service.projectConditionReferences(request,view);
 const changed=clone(db);
 let unrelated=0;
 Object.defineProperty(db.state.tables,'T_CHAR_SECRETS',{enumerable:true,get(){unrelated++;return {};}});
 assert.deepEqual(f.service.referenceReport(),{batches:0,references:0,rejected:0,code:null});
 const first=project();assert.equal(first.revision,db.revision);assert.equal(first.contextKey,db.contextKey);
 assert.deepEqual(first.results,{gate:'matched','PRIVATE-REF-CANARY':'not_matched'});
 assert.equal(unrelated,0);
 changed.state.tables.T_DYN_ENTITY_GAUGES.stamina.states.value='unknown';
 assert.equal(project(changed).results.gate,'unknown');
 changed.state.tables.T_DYN_ENTITY_GAUGES.stamina.states.value='known';
 changed.state.tables.M_ACCESS_RULES={private:{values:{owner_table:'T_DYN_ENTITY_GAUGES',owner_row_uuid:'stamina',owner_field:'value',
  audience_kind:'character',permission:'read',decision:'allow',value_state:'known'}}};
 assert.equal(project(changed).results.gate,'not_matched');
 assert.throws(()=>f.service.projectConditionReferences({conditionRefs:['gate','gate']},db),/引用请求无效/);
 assert.equal(f.service.referenceReport().code,'CONDITION_REFERENCE_INVALID');
 assert.throws(()=>project({...db,revision:undefined}),/来源未准备/);
 f.ctx.chatId='another-chat';
 assert.throws(()=>project(),/聊天已变化/);
 assert.deepEqual(f.service.referenceReport(),{batches:3,references:6,rejected:3,code:'CONDITION_SOURCE_STALE'});
 assert.equal(f.draws(),0);
});

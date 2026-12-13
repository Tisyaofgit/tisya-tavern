import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {historySendFixture} from './fixtures/history-send.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,existingRecordCandidates} from '../tables/foundation/engine.js';
import {applyFormMigration,previewFormMigration} from '../engine/form-format-migration.mjs';
const table='T_STATIC_ITEMS_SKILLS';
const context=state=>prepareMatrixSheets({state},{operationId:'test',mode:'revise',task:'main'});
test('form numbers survive name edits, deletions and reload; collisions and hidden records stay isolated',()=>{
 const e=new Runtime(initializeState(catalog));for(const id of ['first','second'])e.newRecord(table,{name:'同名刀'},id);
 e.newRecord('T_CHAR_DOSSIER',{name:'同名刀'},'actor');
 e.removeRecord(table,'first');e.set([table,'second','name',[]],'改名');e.newRecord(table,{name:'三'},'third');
 const c=context(structuredClone(e.data));assert.equal(existingRecordCandidates(c,'It02')[0].recordId,'second');assert.equal(existingRecordCandidates(c,'It03')[0].recordId,'third');assert.equal(existingRecordCandidates(c,'Ch01')[0].recordId,'actor');assert.equal(existingRecordCandidates(c,'It01').length,0);
 const f=c.catalog.templates.find(t=>t.id===table).fields.find(f=>f.key==='shape');
 const accepted=acceptMatrixSheets(c,{state:e.data},{blocks:{cells:'【It02】\n'+f.row+'：铜扣'}});assert.equal(accepted.bindings[0].recordId,'second');
 const alt='【物品技能配方／It０２】\n'+f.row+'：铜扣';
 assert.equal(acceptMatrixSheets(c,{state:e.data},{blocks:{cells:alt}}).bindings[0].recordId,'second');
 for(const key of ['物品技能配方／It01','人物原点档案／It02','物品技能配方／Ch01','物品技能配方／It99'])assert.equal(existingRecordCandidates(c,key).length,0);
 assert.throws(()=>acceptMatrixSheets(c,{state:e.data},{blocks:{cells:alt+'\n【It02】\n'+f.row+'：金扣'}}),/同一记录重复/);
 e.data.tables[table].second.values.lock_level='D';
 assert.equal(existingRecordCandidates(context(e.data),'物品技能配方/It02').length,0);
 assert.equal(existingRecordCandidates(context(e.data),'It02').length,0);
});
test('explicit conversion uses the pre-turn names, reports ambiguity and checks the reviewed fingerprint',()=>{
 const e=new Runtime(initializeState(catalog));e.newRecord(table,{name:'横刀'},'a');delete e.data.runtime.form_numbers;
 const before=structuredClone(e.data),input={uid:'turn',sourceHash:'fixture',cells:'【物品技能配方／已有：横刀】\r\n3：横刀 | P1',archive:''};
 e.data.tables[table].a.values.name='直刀';
 assert.equal(existingRecordCandidates(context(before),'物品技能配方／已有：横刀').length,0);
 const fresh='【ch】\n3：甲\n【ch】\n3：乙';
 const kept=previewFormMigration(e.data,before,{...input,cells:fresh});
 assert.deepEqual(kept.issues,[]);assert.equal(kept.cells,fresh);
 const result=previewFormMigration(e.data,before,input);
 assert.deepEqual(result.issues,[]);assert.equal(result.newNumbers,1);assert.equal(result.cells,'【It01】\r\n3：横刀 | P1');assert.equal(e.data.runtime.form_numbers,undefined);
 assert.throws(()=>applyFormMigration({state:e.data},before,{...input,signature:'stale'}),/预览/);
 applyFormMigration({state:e.data},before,{...input,signature:result.signature});
 assert.equal(previewFormMigration(e.data,before,{...input,cells:result.cells}).newNumbers,0);
 e.newRecord(table,{name:'横刀'},'b');before.tables[table].b=structuredClone(e.data.tables[table].b);
 assert.match(previewFormMigration(e.data,before,input).issues[0],/2 个候选/);
});
test('saved item returns to the next final payload with the same writable ID and complete enum dictionary',async()=>{
 const fixture=await historySendFixture(), e=new Runtime(initializeState(catalog)),fields=context(e.data).catalog.templates.find(t=>t.id===table).fields;
 const row=key=>fields.find(f=>f.key===key).row;
 async function save(cells){
  fixture.ctx.chat.push({mes:'<reply><body>1 他摸了摸刀鞘。</body><cells>'+cells+'</cells><archive/></reply>'});
  await fixture.host.sync();const snapshot=await fixture.host.listTurnReviews();
  const result=await fixture.host.confirmTurn({...snapshot.reviews.findLast(r=>r.status==='pending'),contextKey:snapshot.contextKey,expectedRevision:snapshot.revision});assert.equal(result.status,'confirmed');
  fixture.ctx.chat.push({is_user:true,mes:'继续。'});
 }
 await save('【物品技能配方／1】\n'+row('name')+'：样本横刀\n'+row('shape')+'：黑鞘');
 const next=await fixture.send();assert(next.accepted);const all=next.payload.messages.map(m=>m.content);
 assert(all.some(t=>t.includes('【It01】样本横刀')&&t.includes('黑鞘')));
 const f=all.find(t=>t.startsWith('[CELL_PROMPTS]\n<cells>')),dict=f.split('\n[FORM.ENUMS]\n')[1].split('[FORM.ALL_TABLES]')[0].split('\n');
 const names=new Set([...f.split('[FORM.ALL_TABLES]')[1].matchAll(/@ENUM\(([^)]+)\)/g)].map(m=>m[1]));
 for(const name of names)assert.equal(dict.filter(line=>line.startsWith(name+'：')).length,1,name);
 await save('【It01】\n'+row('shape')+'：红鞘');assert.deepEqual(Object.values((await fixture.host.export()).state.tables[table]).map(r=>r.values.shape),['红鞘']);
});

test('checkpoint conversion preserves original history and only numbers events in the explicit output',async()=>{
 const {convertArchiveCheckpoint,previewNumberCount}=await import('../engine/form-format-migration.mjs');
 const e=new Runtime(initializeState(catalog));e.newRecord('T_DYN_EVENTS',{title:'过桥'},'x');
 delete e.rows('T_DYN_EVENTS').x.values.short_code;const old={state:e.data,journal:{entries:[{}]}};
 e.data.runtime.archive_queue.push({status:'staged',raw:'旧文',plan:{changes:[]}});
 const original=structuredClone(old);assert.equal(previewNumberCount(e.data),1);
 const result=convertArchiveCheckpoint(old);assert.deepEqual(old,original);assert.equal(result.history,1);assert.equal(result.blocked,1);
 assert.equal(result.bundle.state.tables.T_DYN_EVENTS.x.values.short_code,'01');assert.equal(result.bundle.state.runtime.archive_queue[0].raw,'旧文');
});

test('old numeric deltas convert once against the selected turn, never executing instructions',()=>{
 const e=new Runtime(initializeState(catalog));e.registerTable('ACTOR',[{key:'name',label:'姓名',type:'TEXT'},{key:'hp',label:'体力',type:'NUMBER'}],'当前人物');
 e.newRecord('ACTOR',{name:'阿青',hp:10},'a');const before=structuredClone(e.data);
 e.set(['ACTOR','a','hp',[]],7);
 const input={cells:'阿青.hp: -2 | P1',archive:''},preview=previewFormMigration(e.data,before,input);
 assert.deepEqual(preview.issues,[]);assert.equal(preview.cells,'【Act01】\n3：8 | P1');assert.equal(e.rows('ACTOR').a.values.hp,7);
 const unsupported=previewFormMigration(e.data,before,{...input,cells:'@TIME: tick(+60m)'});
 assert.equal(unsupported.issues.length,1);assert.equal(unsupported.cells,'@TIME: tick(+60m)');
});

test('read-only missing count agrees with explicit migration and clears after it',async()=>{
 const {missingFormNumbers}=await import('../engine/form-record-codes.mjs');
 const {numberUnindexedForms,previewNumberCount}=await import('../engine/form-format-migration.mjs');
 const e=new Runtime(initializeState(catalog));
 e.newRecord(table,{name:'编号样本'},'kept');
 e.newRecord('T_DYN_EVENTS',{title:'未编号事件'},'evt');
 delete e.rows('T_DYN_EVENTS').evt.values.short_code;
 delete e.data.runtime.form_numbers;
 const before=structuredClone(e.data);
 const count=missingFormNumbers(e.data);
 assert.ok(count>=2);
 assert.equal(count,previewNumberCount(e.data));
 assert.deepEqual(e.data,before);
 assert.equal(numberUnindexedForms(e.data),count);
 assert.equal(missingFormNumbers(e.data),0);
});

test('legacy opposed relation arrows resolve by direction, including a 155-number migration',()=>{
 const e=new Runtime(initializeState(catalog)),rel='T_DYN_RELATIONS_PACTS';
 for(const [id,name]of [['a','小舟'],['b','小桥']])e.newRecord('T_SYS_ENTITIES',{name},id);
 e.newRecord(rel,{subject_ref:'a',target_ref:'b'},'ab');
 e.newRecord(rel,{subject_ref:'b',target_ref:'a'},'ba');
 for(let n=0;n<151;n++)e.newRecord(table,{name:'物品'+n},'item'+n);
 delete e.data.runtime.form_numbers;
 const before=structuredClone(e.data),input={uid:'s',sourceHash:'s',cells:'【有向关系与态度／小舟→小桥】\n7：甲\n【有向关系与态度/小桥 -> 小舟】\n7：乙',archive:''};
 const p=previewFormMigration(e.data,before,input);
 assert.equal(p.newNumbers,155);
 assert.deepEqual(p.issues,[]);
 assert.equal(p.cells,'【Re01】\n7：甲\n【Re02】\n7：乙');
 applyFormMigration({state:e.data},before,{...input,signature:p.signature,migrationMode:'matched'});
 assert.equal(previewFormMigration(e.data,before,{...input,cells:p.cells}).newNumbers,0);
});
test('a missing relation can stay verbatim while assigning numbers or converting reviewed matches',()=>{
 const e=new Runtime(initializeState(catalog));e.newRecord(table,{name:'信纸'},'a');delete e.data.runtime.form_numbers;
 const before=structuredClone(e.data),other='【有向关系与态度／小舟→小桥】\n7：甲',input={uid:'u',sourceHash:'s',cells:'【物品技能配方／信纸】\n3：信纸\n'+other,archive:''};
 const p=previewFormMigration(e.data,before,input),save=(mode,patch={})=>applyFormMigration({state:structuredClone(e.data)},before,{...input,signature:p.signature,migrationMode:mode,...patch});
 assert.equal(p.issues.length,1);assert.throws(()=>save(),/歧义/);
 assert.throws(()=>save('matched',{cells:'已修改'}),/预览/);
 assert.equal(save('matched').cells,'【It01】\n3：信纸\n'+other);
 assert.equal(save('numbers').cells,input.cells);
 assert.equal(e.data.runtime.form_numbers,undefined);
});

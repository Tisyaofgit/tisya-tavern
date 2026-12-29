import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState} from '../engine/materials.mjs';
import {Runtime} from '../engine/runtime.mjs';
import {acceptReply} from '../engine/reply.mjs';
import {describeReviewForms} from '../engine/review-form-document.mjs';
import {prepareMatrixSheets,acceptMatrixSheets,matrixSheetReferenceGraph} from '../tables/foundation/engine.js';

const dossier='T_CHAR_DOSSIER',entity='T_SYS_ENTITIES',event='T_DYN_EVENTS',clue='T_DYN_CLUES';
const runtime=()=>new Runtime(initializeState(catalog,{world_ref:'test',branch_ref:'main',audience:'author'}));
const form=(e,options={})=>prepareMatrixSheets({state:e.data},{operationId:'table-id',mode:'revise',task:'main',...options});
const parse=(e,cells,options={})=>acceptMatrixSheets(form(e),{state:e.data},{blocks:{cells},...options});
const reply=(cells,archive='')=>'<reply><body>1 雨落。\n2 天晴。</body><cells>'+cells+'</cells><archive>'+archive+'</archive></reply>';

test('bare table IDs cover all model templates without advancing persisted record codes',()=>{
 const e=runtime(),before=structuredClone(e.data.runtime.form_numbers);
 const ctx=form(e);
 for(const c of [ctx,form(e,{task:'registration'}),form(e,{task:'tableGenesis'})]){
  const ids=c.formSections.map(({tableId})=>c.catalog.templates.find(t=>t.id===tableId).formId);
  assert.equal(ids.length,new Set(ids).size);
  for(const id of ids)assert.match(id??'',/^[a-z]+$/);
  assert.match(c.form,c.task==='main'?/@TABLE\(人物原点档案\)\n【ch】\n/:/【ch】 人物原点档案/);
  if(c.task==='main')for(const {text} of c.formSections)assert.match(text,/^@TABLE\(.+\)\n【[a-z]+】\n/);
  assert.doesNotMatch(c.form,/／序号】|【undefined】/);
 }
 for(const id of [dossier,clue,'T_PROP_PREFERENCES',event]){
  const one=form(e,{tableIds:[id],expandReferences:'direct'});
  assert.equal(one.catalog.templates.find(t=>t.id===id).formId,ctx.catalog.templates.find(t=>t.id===id).formId);
 }
 assert.deepEqual(e.data.runtime.form_numbers,before);
});
test('repeated new characters with identical names keep distinct identities and paragraph evidence, edits use the existing code only',()=>{
 const e=runtime(),cells='【ch】\n3：阿黎 | P1\n【ch】\n3：阿黎 | P2';
 const view=describeReviewForms(e.data,{cells}).cells.groups;
 assert.equal(view.length,2);assert.notEqual(view[0].recordId,view[1].recordId);
 const result=acceptReply(e,reply(cells),'same-name',1,'main',{manualConfirmed:true});
 assert.equal(result.status,'COMMITTED');
 assert.equal(Object.keys(e.rows(entity)).length,2);
 const rows=Object.values(e.rows(dossier));
 assert.deepEqual(rows.map(r=>r.metadata.name.source_pointer.paragraph_reference),['P1','P2']);
 assert.equal(acceptReply(e,reply(cells),'same-name',1,'main',{manualConfirmed:true}).status,'REPLAY');
 const first=form(e).references.find(r=>r.formCode==='Ch01');
 const newer=parse(e,'【ch】\n3：阿黎').proposal.matrix.changes.find(c=>c.tableId===dossier);
 assert.ok(!e.rows(dossier)[newer.recordId]);
 const edit=parse(e,'【Ch01】\n7：女').proposal.matrix.changes.find(c=>c.tableId===dossier);
 assert.equal(edit.recordId,first.recordId);
 assert.throws(()=>parse(e,'【Ch01】\n7：女\n【Ch01】\n7：男'),/重复/);
 assert.throws(()=>parse(e,'【Ch99】\n3：新名'),/标题|编号/);
});
test('one event uses its table ID, multiple events require an explicit scoped reference and keep separate evidence',()=>{
 const e=runtime(),one='【e】\n20：落雨 | P1',two=one+'\n【e】\n20：放晴 | P2';
 const line='\n【cl】\n3：云层 | P2\n8：【e】';
 const a=parse(e,one+line).proposal.matrix.changes;
 assert.equal(a.find(x=>x.tableId===clue).values.event_ref,a.find(x=>x.tableId===event).recordId);
 assert.throws(()=>parse(e,two+line),/唯一/);
 const archive=two+line.replace('【e】','【e／2】');
 assert.deepEqual(matrixSheetReferenceGraph(form(e),archive).at(-1).dependencies,['双层历史事件／2']);
 const result=acceptReply(e,reply('',archive),'rain',1,'main',{manualConfirmed:true});
 assert.equal(result.status,'COMMITTED');
 assert.deepEqual(Object.values(e.rows(event)).map(r=>r.metadata.archive_source.paragraphs),[['P1'],['P2']]);
 assert.equal(Object.values(e.rows(clue))[0].values.event_ref,Object.keys(e.rows(event))[1]);
});
test('compact transfer token is scoped to the matching local table and does not accept a missing group',()=>{
 const e=runtime(),cells='【ho】\n3：旧书\n5：蓝皮本\n21：tra1\n【tra】\n3：蓝皮本\n13：1\n14：本';
 const a=parse(e,cells).proposal.matrix.changes;
 assert.equal(a.find(x=>x.tableId==='T_DYN_HOLDINGS_INVENTORY').values.last_transfer_ref,a.find(x=>x.tableId==='T_DYN_TRANSFERS').recordId);
 assert.throws(()=>parse(e,cells.replace('tra1','tra2')),/关联/);
});
test('a fresh place may echo only the next visible number with a distinct name',()=>{
 const e=runtime();
 e.newRecord('T_STATIC_PLACES',{name:'城东'},'east');
 assert.throws(()=>parse(e,'【Pl02】\n3：城东'),/标题/);
 assert.throws(()=>parse(e,'【Pl03】\n3：城西'),/标题/);
 const row=parse(e,'【Pl02】\n3：城西').proposal.matrix.changes.find(c=>c.tableId==='T_STATIC_PLACES');
 assert.ok(row.recordId!=='east'&&row.recordId!=='Pl02');
 assert.equal(row.values.name,'城西');
 assert.equal(form(e).references.filter(r=>r.tableId==='T_STATIC_PLACES').length,1);
});
test('a typed condition links to a validated same-turn archive event without writing a dangling ID',()=>{
 const cells='【ch】\n3：路人 | P1\n【cona】\n3：路人\n4：湿衣 | P1\n16：【e】';
 const e=runtime(),result=acceptReply(e,reply(cells,'【e】\n20：落雨 | P1'),'condition',1,'main',{manualConfirmed:true});
 assert.equal(result.status,'COMMITTED');
 const condition=Object.values(e.rows('T_DYN_CONDITIONS'))[0],events=Object.keys(e.rows(event));
 assert.equal(events.length,1);
 assert.equal(condition.values.source_event_ref,events[0]);
 const blocked=runtime();
 acceptReply(blocked,reply(cells,'【e】\n20：错误引用 | P99'),'blocked',1,'main',{manualConfirmed:true});
 assert.equal(Object.keys(blocked.rows(event)).length,0);
 const waiting=Object.values(blocked.rows('T_DYN_CONDITIONS'))[0];
 assert.equal(waiting.values.source_event_ref,undefined);
 assert.match(blocked.data.runtime.archive_queue[0].error.message,/双层历史事件／1.*越界/);
});

test('a transfer binds to its own validated archive event, and a bare link cannot guess between two',()=>{
 const transfer='T_DYN_TRANSFERS',cells='【tra】\n13：1\n14：本\n15：归还\n18：【e】';
 const one='【e】\n20：还书 | P1',two=one+'\n【e】\n20：借书 | P2';
 const e=runtime();
 assert.equal(acceptReply(e,reply(cells,one),'return',1,'main',{manualConfirmed:true}).status,'COMMITTED');
 const row=Object.values(e.rows(transfer))[0];
 assert.equal(row.values.event_ref,Object.keys(e.rows(event))[0]);
 assert.deepEqual(row.metadata.archive_source.paragraphs,['P1']);
 const other=runtime();
 assert.throws(()=>parse(other,cells,{blocks:{cells,archive:two}}),/多个新事件/);
 const pointed=cells.replace('【e】','【e／2】');
 assert.equal(acceptReply(other,reply(pointed,two),'borrow',1,'main',{manualConfirmed:true}).status,'COMMITTED');
 assert.equal(Object.values(other.rows(transfer))[0].values.event_ref,Object.keys(other.rows(event))[1]);
});

test('two event fields on one presence row retain separate event identities',()=>{
 const e=runtime(),cells='【ch】\n3：阿黎\n【sc】\n3：门外\n【sp】\n3：门外\n4：阿黎\n14：【e／1】\n15：【e／2】';
 const archive='【e】\n20：进门 | P1\n【e】\n20：离开 | P2';
 const result=acceptReply(e,reply(cells,archive),'presence',1,'main',{manualConfirmed:true});
 assert.equal(result.status,'COMMITTED');
 const row=Object.values(e.rows('T_DYN_SCENE_PARTICIPANTS'))[0];
 assert.deepEqual([row.values.arrival_event_ref,row.values.departure_event_ref],Object.keys(e.rows(event)));
 assert.deepEqual(row.metadata.archive_source.paragraphs,['P1','P2']);
});

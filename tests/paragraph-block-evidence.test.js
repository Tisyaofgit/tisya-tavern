import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../engine/catalog.json' with {type:'json'};
import {Runtime} from '../engine/runtime.mjs';
import {initializeState} from '../engine/materials.mjs';
import {acceptReply,paragraphs} from '../engine/reply.mjs';
import {revisionParagraphs} from '../revision.js';

const body='1【对白/甲#平静/压低声音】“先别动。”\n2【心声/乙#紧张/望向门口@入场震动@液化血字】门外的脚步停了。';
const raw=cells=>'<reply><body>'+body+'</body><cells>'+cells+'</cells><archive>【双层历史事件／1】\n20{甲让乙先别动。} | P2</archive></reply>';

test('numbered story blocks become P1 and P2 through cells, archive and source metadata',()=>{
 const split=paragraphs(body);assert.deepEqual(split.fragments.map(row=>row.paragraph_id),['P1','P2']);assert.deepEqual(split.mapping.map(row=>row.original_label),['1','2']);assert.deepEqual(split.warnings,[]);
 const e=new Runtime(initializeState(catalog)),cells='【当前场景与时钟／1】\n3{区块场景} | P2',result=acceptReply(e,raw(cells),'block-evidence',1,'main',{manualConfirmed:true});assert.equal(result.status,'COMMITTED');assert.equal(result.result.paragraphs,2);assert.equal(result.result.warnings.some(row=>row.code==='ARCHIVE_EVIDENCE'),false);
 const scene=Object.values(e.rows('T_DYN_SCENE_SPACE'))[0],event=Object.values(e.rows('T_DYN_EVENTS'))[0];assert.equal(scene.metadata.name.source_pointer.paragraph_reference,'P2');assert.deepEqual(event.metadata.archive_source.paragraphs,['P2']);assert.equal(event.values.source_paragraphs,'P2');
});

test('out-of-range evidence still fails closed after block segmentation',()=>{
 const e=new Runtime(initializeState(catalog)),result=acceptReply(e,raw('').replace('| P2</archive>','| P99</archive>'),'block-out-of-range');assert.equal(result.status,'COMMITTED');assert(result.result.warnings.some(row=>row.code==='ARCHIVE_EVIDENCE'));assert.equal(Object.keys(e.rows('T_DYN_EVENTS')).length,0);
});

test('a literal section header in a numbered code fence cannot move P references',()=>{
 const withCode=['1【正文】```text','999【心声/甲】这是示例。','```','2【对白/乙】“先别动。”'].join('\n');
 const split=paragraphs(withCode);
 assert.deepEqual(split.fragments.map(row=>row.paragraph_id),['P1','P2']);
 assert.equal(split.fragments[0].chunk_text.includes('999【心声/甲】'),true);
 assert.deepEqual(revisionParagraphs(withCode).map(row=>row.id),[1,2]);
 assert.deepEqual(split.warnings,[]);
});

test('a translation takes its own P address between the original and the next story paragraph',()=>{
 const bilingual='1【对白/甲】“Stay.”\n2【翻译/甲】请留下。\n3【心声/乙】我该再等一会吗？';
 const reply='<reply><body>'+bilingual+'</body><cells/><archive>【双层历史事件／1】\n20{乙决定再等一会。} | P3</archive></reply>';
 const e=new Runtime(initializeState(catalog)),result=acceptReply(e,reply,'translation-evidence',1,'main',{manualConfirmed:true});
 assert.equal(result.status,'COMMITTED');assert.equal(result.result.paragraphs,3);
 assert.deepEqual(Object.values(e.rows('T_DYN_EVENTS'))[0].metadata.archive_source.paragraphs,['P3']);
});

test('standalone numeric lines also become evidence paragraphs with clean chunk text',()=>{
 const multiline='1\n正文\n2\n正文',split=paragraphs(multiline);assert.deepEqual(split.fragments.map(row=>[row.paragraph_id,row.chunk_text]),[['P1','正文'],['P2','正文']]);assert.deepEqual(split.mapping.map(row=>row.original_label),['1','2']);assert.deepEqual(split.warnings,[]);
 const e=new Runtime(initializeState(catalog)),source='<reply><body>'+multiline+'</body><cells/><archive>【双层历史事件／1】\n20{第二段已经落定。} | P2</archive></reply>',result=acceptReply(e,source,'multiline-evidence',1,'main',{manualConfirmed:true}),event=Object.values(e.rows('T_DYN_EVENTS'))[0];assert.equal(result.status,'COMMITTED');assert.deepEqual(event.metadata.archive_source.paragraphs,['P2']);
});

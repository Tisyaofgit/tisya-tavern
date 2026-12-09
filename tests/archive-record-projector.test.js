import test from 'node:test';
import assert from 'node:assert/strict';
import YAML from 'yaml';
import {Runtime} from '../engine/runtime.mjs';
import catalog from '../engine/catalog.json' with {type:'json'};
import {initializeState} from '../engine/materials.mjs';
import {materializeArchiveRecordBook,decodeArchiveRecordBook,copyArchiveRecordToGlobal} from '../engine/archive-record-projector.mjs';

const owner={id:'chat-one',key:'["character",0,"聊天A"]',meta:{}};
function fixture(){
 const runtime=new Runtime(initializeState(catalog));runtime.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'hp',type:'NUMBER'}]);runtime.transaction('tisya-archive-seed',{},()=>{runtime.newRecord('ACTOR',{name:'合成旅人',hp:10},'actor');runtime.set(['ACTOR','actor','hp',[]],7);});const bundle={state:runtime.data,local_revision:1},materialized=materializeArchiveRecordBook({entries:{}},{bundle,owner}),files=new Map([['聊天A',materialized.book],['全局设定',{entries:{}}]]),books={listBooks:async()=>[...files.keys()],readBook:async name=>structuredClone(files.get(name)),writeBook:async(name,data)=>files.set(name,structuredClone(data)),deleteBook:async name=>files.delete(name)};return {bundle,materialized,files,books};
}

test('record YAML contains self-contained form fields and committed tisya-field-history lifeline',()=>{
 const f=fixture(),rows=decodeArchiveRecordBook(f.files.get('聊天A'),owner),row=rows.find(item=>item.archive_id==='ACTOR#actor'),value=YAML.parse(row.content);assert.equal(value.record.values.hp,7);assert(value.fields.some(field=>field.key==='hp'));assert(value.life_line.length>=1);assert.equal(value.life_line.at(-1).after,7);assert.equal(value.life_line.at(-1).after_state,'known');assert(row.row.disable);assert(!rows.some(item=>item.archive_id.startsWith('M_')||item.archive_id.startsWith('T_SYS_CHANGE_LOG#')));
});

test('favorite archive records copy enabled YAML to a global book without moving or overwriting edits',async()=>{
 const f=fixture(),before=structuredClone(f.files.get('聊天A')),result=await copyArchiveRecordToGlobal({books:f.books,archiveBook:'聊天A',archiveId:'ACTOR#actor',targetBook:'全局设定',owner,visibleValues:{name:'公开旅人'}});assert.equal(result.status,'copied');assert.deepEqual(f.files.get('聊天A'),before);const copied=Object.values(f.files.get('全局设定').entries).find(row=>row.extensions?.tisyaGlobalArchiveRecord);assert.equal(copied.disable,false);assert.equal(YAML.parse(copied.content).record.values.name,'公开旅人');assert.equal(YAML.parse(copied.content).record.values.hp,undefined);assert.deepEqual(YAML.parse(copied.content).life_line,[]);assert.equal(YAML.parse(copied.content).global_source.archive_id,'ACTOR#actor');assert.deepEqual(await copyArchiveRecordToGlobal({books:f.books,archiveBook:'聊天A',archiveId:'ACTOR#actor',targetBook:'全局设定',owner,visibleValues:{name:'公开旅人'}}),{status:'reused',uid:copied.uid});copied.content='用户修改';await assert.rejects(()=>copyArchiveRecordToGlobal({books:f.books,archiveBook:'聊天A',archiveId:'ACTOR#actor',targetBook:'全局设定',owner,visibleValues:{name:'公开旅人'}}),{code:'GLOBAL_ARCHIVE_CONFLICT'});
});

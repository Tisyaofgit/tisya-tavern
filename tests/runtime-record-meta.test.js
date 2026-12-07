import test from 'node:test';
import assert from 'node:assert/strict';
import {Runtime} from '../engine/runtime.mjs';

test('recreating a stable record reuses retained X_RECORD_META instead of duplicating it',()=>{
 const metaFields=['row_uuid','table_id','record_id','record_revision','record_status','default_source_status','scope_session_id','scope_branch_id','scope_world_id'].map(key=>({key,type:key==='record_revision'?'NUMBER':'TEXT'})),runtime=new Runtime({schema:{X_RECORD_META:{id:'X_RECORD_META',fields:metaFields}},tables:{X_RECORD_META:{}},runtime:{scope:{session_ref:'synthetic',branch_ref:'main'}}});runtime.registerTable('CUSTOM',[{key:'name',type:'TEXT'}]);runtime.newRecord('CUSTOM',{name:'第一版'},'stable');const metaId=Object.keys(runtime.rows('X_RECORD_META'))[0],before=structuredClone(runtime.rows('X_RECORD_META')[metaId]);runtime.removeRecord('CUSTOM','stable');runtime.newRecord('CUSTOM',{name:'重建版'},'stable');assert.equal(Object.keys(runtime.rows('X_RECORD_META')).length,1);assert.deepEqual(runtime.rows('X_RECORD_META')[metaId],before);assert.equal(runtime.record('CUSTOM','stable').values.name,'重建版');
});

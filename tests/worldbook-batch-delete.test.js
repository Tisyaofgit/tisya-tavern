import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldbookBatchDelete} from '../worldbook-batch-delete.mjs';

function fixture(){const files=new Map([['甲',{revision:1}],['乙',{revision:2}],['基点书',{revision:3}]]),calls=[],service=createWorldbookBatchDelete({impact:async name=>{if(!files.has(name))throw Error('missing');return {name,revision:files.get(name).revision};},remove:async({name})=>{calls.push(name);if(name==='乙'&&files.get(name).fail)throw Error('synthetic stop');files.delete(name);},protectedNames:()=>['基点书']});return {files,calls,service};}

test('batch worldbook deletion preflights all targets and deletes through the single-book service',async()=>{const f=fixture(),plan=await f.service.prepare(['甲','乙']);assert.deepEqual(plan.names,['甲','乙']);const result=await f.service.execute({confirm:true,plan});assert.equal(result.done,2);assert.deepEqual(f.calls,['甲','乙']);assert.deepEqual([...f.files.keys()],['基点书']);await assert.rejects(()=>f.service.prepare(['基点书']),/不能加入批量删除/);
});

test('stale plans and partial failures report completed books without fake rollback',async()=>{const f=fixture(),plan=await f.service.prepare(['甲','乙']);f.files.get('乙').revision=9;await assert.rejects(()=>f.service.execute({confirm:true,plan}),/已变化/);assert.equal(f.calls.length,0);const fresh=await f.service.prepare(['甲','乙']);f.files.get('乙').fail=true;await assert.rejects(()=>f.service.execute({confirm:true,plan:fresh}),error=>error.deleted?.length===1&&/未自动回滚/.test(error.message));assert(f.files.has('乙'));assert(!f.files.has('甲'));
});

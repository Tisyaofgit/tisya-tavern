import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {Runtime} from '../engine/runtime.mjs';
import {mountTablePanel} from '../tables/panel.js';
import {fixture,reply} from './fixtures/matrix-foundation-intake.js';

test('history uses full reply/simple forms, retains raw drafts in the current request table, and commits exactly once',async()=>{
 const f=fixture(),draft=await f.api.generate({kind:'history',sourceKind:'text',label:'渡口旧日志',text:'我推开渡口木门。'});assert.equal(f.calls[0].task,'historyImport');assert.equal(f.calls[0].input.formContract,'tisya.simple-form/1');assert(f.calls[0].input.forms.includes('【e】 双层历史事件'));assert(!f.calls[0].input.forms.includes('【cb】 货币与冻结账目'));assert.equal(draft.phase,'ready');assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,0);assert.equal(Object.keys(f.snapshot.state.tables.T_SYS_CELL_REQUESTS).length,1);
 await assert.rejects(f.api.commit(draft.id),/核对/);const saved=await f.api.commit(draft.id,{reviewed:true});assert.equal(saved.changes,1);assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,1);assert.equal(Object.values(f.snapshot.state.tables.T_DYN_EVENTS)[0].values.story_time,undefined);const writes=f.writes;assert.equal((await f.make().commit(draft.id,{reviewed:true})).repeated,true);assert.equal(f.writes,writes);const already=await f.api.generate({kind:'history',sourceKind:'text',label:'渡口旧日志',text:'我推开渡口木门。'});assert.equal(already.already,true);assert.equal(f.calls.length,1);
});
test('malformed model reply is preserved across service recreation and can be corrected with the same parser',async()=>{
 const f=fixture();f.respond(async()=>'{"pretend":"JSON is not a reply"}');let failed;await assert.rejects(f.api.generate({kind:'history',sourceKind:'text',text:'木门开了。'}),error=>{failed=error.draft;assert.equal(failed.phase,'invalid');return true;});assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,0);const reopened=f.make(),restored=await reopened.read(failed.id);assert.equal(restored.rawResponse,'{"pretend":"JSON is not a reply"}');const fixed=await reopened.preview(failed.id,reply());assert.equal(fixed.responses.length,2);await reopened.commit(fixed.id,{reviewed:true});assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,1);
});
test('initialization cannot overwrite a known field and invalid raw response remains reviewable',async()=>{
 const f=fixture(),e=new Runtime(f.snapshot.state);e.newRecord('T_STATIC_WORLDS',{name:'渡口',core_proposition:'用户已确定的世界'},'tisya-world-a');f.snapshot={...f.snapshot,state:e.data};f.respond(async(_task,input)=>{const heading=input.references.split('\n').find(s=>s.startsWith('世界与历法身份／已有：渡口'));return reply('【'+heading+'】\n1 世界名称：渡口\n2 世界核心命题：模型替换的世界');});let failed;await assert.rejects(f.api.generate({kind:'initialization',sourceKind:'card'}),error=>{failed=error.draft;return /已有字段受保护/.test(error.message);});assert.equal(f.snapshot.state.tables.T_STATIC_WORLDS['tisya-world-a'].values.core_proposition,'用户已确定的世界');assert.equal(failed.phase,'invalid');assert.equal(f.calls[0].task,'templateInit');assert.equal(failed.source.raw.card.data.first_mes,'示例开场');assert.equal(f.calls[0].input.sourceCardRaw.fields.first_mes,'示例开场');assert.equal(f.calls[0].input.sourceCardRaw.data,undefined);
});
test('chat history excludes latest and pending candidates, detects edited sources and never reimports confirmed floors',async()=>{
 const f=fixture(),draft=await f.api.generate({kind:'history',sourceKind:'chat',from:1,to:4});assert.deepEqual(draft.source.messages.map(m=>m.uid),['a1']);await f.api.commit(draft.id,{reviewed:true});assert.equal((await f.api.inspect()).history.find(r=>r.uid==='a1').archived,true);await assert.rejects(f.api.generate({kind:'history',sourceKind:'chat',from:1,to:4}),/没有尚待/);assert.equal(f.calls.length,1);
 f.ctx.chat[1].mes='后来改写的楼层';assert.equal((await f.api.inspect()).history.find(r=>r.uid==='a1').changed,true);await assert.rejects(f.api.prepare({kind:'history',sourceKind:'chat',from:1,to:4}),/原文或候选已改变/);
});
test('a source changed during generation retains the failed raw answer without creating history facts',async()=>{
 const f=fixture();f.respond(async()=>{f.ctx.chat[1].mes='模型返回前改动';return reply();});let failed;await assert.rejects(f.api.generate({kind:'history',sourceKind:'chat',from:1,to:4}),error=>{failed=error.draft;return /历史原文/.test(error.message);});assert.equal(failed.phase,'stale');assert.equal(failed.rawResponse,reply());assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,0);
});
test('history cannot use a creation reply to spend money or move the live clock',async()=>{
 const f=fixture();f.respond(async()=>reply('@TIME: tick(+1h)'));await assert.rejects(f.api.generate({kind:'history',sourceKind:'text',text:'过去过了一小时。'}));assert.equal(Object.keys(f.snapshot.state.tables.T_DYN_EVENTS).length,0);assert.equal(f.snapshot.state.runtime.time,undefined);
});
test('Matrix history panel opens directly and never loads legacy setup/origin/session',async()=>{
 const f=fixture(),w=new Window(),root=w.document.createElement('main');w.document.body.append(root);const old=()=>{throw Error('legacy UI path used');},service={matrixFoundation:f.api,state:()=>({busy:false,jobs:[]}),inspect:old,review:old,initialize:old,clear(){}};const store={read:()=>({revision:0,key:'tisya-matrix-chat-a'})};const panel=mountTablePanel(w.document,root,{service,store,initialPage:'history'});await panel.ready;assert(root.textContent.includes('生成初始化简表草稿'));assert(root.textContent.includes('生成所选历史简表草稿'));assert(!root.textContent.includes('创建／绑定世界书'));panel.dispose();await w.happyDOM.close();
});

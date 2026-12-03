import test from 'node:test';
import assert from 'node:assert/strict';
import {presentMainProposal} from '../engine/proposal-presentation.mjs';

test('proposal presentation leads with reviewable meaning and folds machine metadata',()=>{
 const view=presentMainProposal({tableId:'T_PROP_PREFERENCES',recordId:'p1',operation:'修订',name:'克制控场',preference_kind:'文字偏好',directive:'先停顿，再回应。',owner_type:'user',scope_type:'character',subject_ref:'角色 A',strength:'喜爱',tag_ref:'克制',evidence_quote:'保留停顿。',source_key:'main/m12@1',proposal_status:'pending',source_hash:'private-machine-hash',original_values_json:'{"old":true}',revision_count:2});
 assert.equal(view.kind,'偏好');assert.equal(view.owner,'用户阅读偏好');assert.equal(view.scope,'单角色');assert.equal(view.subject,'角色 A');assert.equal(view.title,'克制控场');assert.equal(view.status,'待确认');assert.equal(view.source,'main/m12@1');assert.equal(view.revision,2);
 assert.match(view.preview,/先停顿/);assert.deepEqual(view.tags,['克制']);
 const advanced=JSON.stringify(view.advanced);assert(advanced.includes('source_hash'));assert(advanced.includes('original_values_json'));
 assert(!JSON.stringify({...view,advanced:undefined}).includes('private-machine-hash'));
});

test('resource candidates show their own type and evidence instead of becoming user preferences',()=>{
 const view=presentMainProposal({tableId:'T_PROP_CORPORA',operation:'新增',name:'雨夜语料',brief:'雨声与停顿。',full:'雨点敲窗。',owner_type:'character',scope_type:'story',proposal_status:'redraw_pending',revision_count:1});
 assert.equal(view.kind,'语料');assert.equal(view.owner,'角色表现');assert.equal(view.status,'等待重绘');assert.match(view.preview,/雨声与停顿/);assert(!JSON.stringify(view).includes('用户阅读偏好'));
});

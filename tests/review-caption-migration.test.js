import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {fixture} from './fixtures/turn-review-host.js';
import {createMatrixHost} from '../engine/host.mjs';
import {mountTurnReview} from '../engine/turn-review-ui.mjs';
import {previewFormMigration,applyFormMigration} from '../engine/form-format-migration.mjs';
import {Runtime} from '../engine/runtime.mjs';

const cells=[
 '【wr】 世界法则\n3：渡口规约\n7：成立条件：是,P1\n12：事实地位：客观世界真相\n14：世界设定.相关对象：小舟；小桥',
 '【it】 物品技能配方\n3：布伞\n15：独有叙事意义：约定的信物',
 '【sc】 当前场景与时钟\n3：渡口\n16：天气天象：小雨\n20：场景阶段：等船',
 '【sp】 在场站位与视听\n3：渡口\n4：小舟\n6：棚下\n8：0米\n9：小桥\n12：棚顶挡雨',
 '【cona】 伤病与持续状态\n3：小舟\n4：疲惫\n5：有效性：有效\n13：消退条件：是,P1\n14：恶化条件：否,P1'
].join('\n\n');
const archive='【Anc03】记忆锚点：旧伞\n锚点主体：小舟\n\n【Co07】角色认知与误信：船期\n证据：听闻';
const fixed=cells.replace(/^(【[a-z]+】) [^\n]+/gm,'$1');

test('a pasted catalog generates five explicit caption matches, not a warning per line, and keeps both uncertain archive groups',async t=>{
 const f=await fixture(),raw='<reply><body>1 船还没有来。</body><extra><cells>\n'+cells+'\n</cells><vars/></extra><archive>\n'+archive+'\n</archive></reply>';
 f.ctx.chat.push({mes:raw});await f.host.sync();
 const draft=await f.draft();
 assert.equal((await f.host.checkTurnReview(draft)).issues[0].code,'FORM_MIGRATION_REQUIRED');
 const w=new Window(),errors=[],ui=mountTurnReview(w.document,{service:f.host,onError:e=>errors.push(e.code)});
 t.after(async()=>{ui.dispose();await w.happyDOM.abort();});
 await ui.ready;ui.root.querySelector('.tisya-review-notice').click();
 const button=text=>[...ui.root.querySelectorAll('button')].find(b=>b.textContent===text);
 await button('检查全部字段').onclick();
 ui.root.querySelector('[role="alert"] button').click();
 const preview=button('预览表单转换');
 assert.ok(preview.closest('details').open);assert.ok(w.document.activeElement===preview);
 await preview.onclick();
 const pane=preview.closest('details').textContent;
 assert.match(pane,/可转换 5 项 · 待核对 2 项/);
 assert.match(pane,/记忆归档 第 2 行 【Anc03】/);assert.match(pane,/记忆归档 第 5 行 【Co07】/);
 assert.doesNotMatch(pane,/需要人工核对的指令/);
 const stats=f.host.historyPerformanceReport().review;
 assert.equal(stats.captionMatches,5);assert.equal(stats.captionConflicts,2);
 assert.equal((await f.draft()).cells,draft.cells);
 await button('确认迁移已匹配项').onclick();
 const list=await f.host.listTurnReviews(),saved=list.drafts[draft.uid];
 assert.equal(saved.cells,'\n'+fixed+'\n');assert.equal(saved.archive,draft.archive);
 assert.equal(f.ctx.chat[0].mes,raw);
 const check=await f.host.checkTurnReview({...await f.draft(),cells:saved.cells,archive:saved.archive});
 assert.equal(check.status,'valid');assert.ok(check.archiveIssue);
 await button('确认并保存').onclick();
 assert.ok((await f.draft()).archivePending);
 const reopened=createMatrixHost(f.options);await reopened.sync();
 const {state}=await reopened.export();
 assert.equal(Object.values(state.tables.T_DYN_SCENE_SPACE)[0].values.weather,'小雨');
 assert.equal(Object.keys(state.tables.T_CHAR_ANCHORS).length,0);
 assert.equal(Object.keys(state.tables.T_DYN_COGNITION).length,0);
 assert.equal(f.ctx.chat[0].mes,raw);
 assert.equal(errors.length,1);
});

test('an exact visible caption is removable only on the right side, with the same draft and a unique pre-turn code',async()=>{
 const f=await fixture(),e=new Runtime((await f.snapshot()).state);
 e.newRecord('T_STATIC_ITEMS_SKILLS',{name:'伞'},'umbrella');
 const state=e.data;
 const source='  ［It01］　物品技能配方\r\n3：伞\r\n【sc】当前场景与时钟\r\n3：渡口 | P1\r\n【pl】\r\n3：石阶';
 const input={uid:'u',sourceHash:'s',cells:source,archive:'【e】 双层历史事件\n3：船期 | P1'};
 const p=previewFormMigration(state,state,input);
 assert.deepEqual(p.headings,{matched:3,unresolved:0});
 assert.equal(p.cells,'  【It01】\r\n3：伞\r\n【sc】\r\n3：渡口 | P1\r\n【pl】\r\n3：石阶');
 assert.equal(p.archive,'【e】\n3：船期 | P1');
 assert.throws(()=>applyFormMigration({state},state,{...input,signature:p.signature,cells:source+'\n4：补充'}),{code:'FORM_MIGRATION_CONFLICT'});
 assert.deepEqual(previewFormMigration(state,state,p).changes,[]);
 for(const bad of ['【it】 世界法则','【it】 物品技能配方：旧伞','【It99】 物品技能配方','【it】 物品技能配方 | P1','【anc】 人物记忆锚点','【zz】 未知组']){
  const cells=bad+'\n3：伞',r=previewFormMigration(state,state,{cells});
  assert.equal(r.cells,cells);assert.equal(r.issues.length,1);assert.equal(r.changes.length,0);
 }
 state.tables.T_STATIC_ITEMS_SKILLS.umbrella.values.lock_level='D';
 assert.equal(previewFormMigration(state,state,input).headings.unresolved,1);
});

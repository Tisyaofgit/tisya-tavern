import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {fixture} from './fixtures/turn-review-host.js';
import {createMatrixHost} from '../engine/host.mjs';
import {describeReviewForms,editReviewDocument} from '../engine/review-form-document.mjs';
import {mountReviewFormEditor} from '../engine/review-form-ui.mjs';
import {mountTurnReview} from '../engine/turn-review-ui.mjs';

const cells='【sc】\n3：雨中避雨\n8：秋夜\n16：夜雨\n19：山中旧楼\n20：初至';
const replyWith=(f,value)=>f.reply().replace(/<cells>[\s\S]*?<\/cells>/,'<cells>'+value+'</cells>');
const omitAll=doc=>Object.fromEntries(doc.groups.flatMap(g=>g.rows.map(r=>['omit:'+r.start,true])));

test('review jumps to scene row 8, preserves other edits through undo, draft and confirmation, and keeps the original message',async t=>{
 const f=await fixture(),source=replyWith(f,cells);
 f.ctx.chat.push({mes:source});await f.host.sync();
 const w=new Window(),d=w.document,failures=[];
 d.body.innerHTML='<div id="chat"></div><form id="send_form"><textarea></textarea></form>';
 const mount=async()=>{
  const ui=mountTurnReview(d,{service:f.host,onError:e=>failures.push(e)});
  await ui.ready;ui.root.querySelector('.tisya-review-notice').click();
  return ui;
 };
 let ui=await mount();
 t.after(async()=>{ui.dispose();await w.happyDOM.abort();});
 const button=label=>[...ui.root.querySelectorAll('footer button')].find(b=>b.textContent===label);
 const raw=()=>ui.root.querySelector('textarea[aria-label="本轮表单"]').value;
 await button('确认并保存').onclick();
 assert.equal(failures.shift()?.code,'REVIEW_INVALID');
 assert.deepEqual(Object.keys((await f.snapshot()).state.tables.T_DYN_SCENE_SPACE??{}),[]);
 const warning=ui.root.querySelector('.tisya-review-clock-row'),action=warning.querySelector('button');
 assert.match(warning.textContent,/时刻时段 · 第 8 行/);assert.match(warning.textContent,/8：秋夜/);
 assert.equal(action.textContent,'仅保留原文');
 assert.equal(ui.root.querySelectorAll('.has-review-issue').length,1);
 const jump=ui.root.querySelector('[role="alert"] button');
 assert.match(jump.textContent,/字段行号未开放：当前场景与时钟\/8/);jump.click();
 assert.equal(d.activeElement===action,true);
 const weather=ui.root.querySelector('.tisya-review-value-field[data-field="weather"]').querySelector('textarea,input');
 weather.value='微雨';weather.dispatchEvent(new w.Event('input'));
 const revised=cells.replace('夜雨','微雨'),fixed=revised.replace('8：秋夜\n','');
 action.click();assert.equal(raw(),fixed);assert.equal(action.textContent,'撤销跳过');
 action.click();assert.equal(raw(),revised);
 action.click();await button('保存草稿').onclick();
 const pending=await f.draft(),list=await f.host.listTurnReviews();
 assert.equal(list.drafts[pending.uid].cells,fixed);
 assert.equal(f.ctx.chat[0].mes,source);
 ui.dispose();ui=await mount();
 await button('检查全部字段').onclick();
 assert.equal(raw(),fixed);assert.match(ui.root.querySelector('[role="status"]').textContent,/可以确认保存/);
 await button('确认并保存').onclick();
 assert.deepEqual(failures.map(e=>e.message),[]);
 assert.ok(f.host.historyPerformanceReport().review.sceneClockRows>0);
 const reopened=createMatrixHost(f.options);await reopened.sync();
 const state=(await reopened.export()).state,scenes=Object.values(state.tables.T_DYN_SCENE_SPACE);
 assert.equal(scenes.length,1);
 const scene=scenes[0].values;
 assert.equal(scene.name,'雨中避雨');assert.equal(scene.weather,'微雨');assert.equal(scene.stage,'初至');
 assert.ok(scene.place_ref);assert.ok(scene.time_of_day==null);
 assert.equal(Object.keys(state.tables.T_DYN_EVENTS).length,1);
 assert.equal((await reopened.listTurnReviews()).reviews[0].status,'confirmed');
 assert.equal(f.ctx.chat[0].mes,source);
});

test('only derived time components in scene cells can be omitted, including full-width coordinates and adjacent groups',async()=>{
 const f=await fixture(),{state}=await f.snapshot();
 const text='【sc】\r\n3：旧楼\r\n5：年\r\n ６：季\r\n7{日} | P1\r\n- ８｛夜｝【pl】\r\n3：山中旧楼';
 const forms=describeReviewForms(state,{cells:text,archive:text});
 assert.deepEqual(forms.cells.groups[0].rows.map(r=>r.sceneClock?.number),[undefined,5,6,7,8]);
 assert.equal(editReviewDocument(forms.cells,{}),text);
 assert.equal(editReviewDocument(forms.cells,omitAll(forms.cells)),'【sc】\r\n3：旧楼\r\n【pl】\r\n3：山中旧楼');
 assert.equal(editReviewDocument(forms.archive,omitAll(forms.archive)),'');
 assert.equal(forms.routing.duplicates,2);
 const mixed='【sc】\n1：不可写\n8：夜\n999：未知行';
 f.ctx.chat.push({mes:replyWith(f,mixed)});await f.host.sync();
 const draft=await f.draft(),model=(await f.host.describeTurnReview(draft)).cells;
 const revised=editReviewDocument(model,omitAll(model));
 assert.equal(revised,'【sc】\n1：不可写\n999：未知行');
 await assert.rejects(f.host.confirmTurn({...draft,cells:revised}),{code:'REVIEW_INVALID'});
 assert.equal((await f.draft()).cells,mixed);
});

test('omitting the only row keeps the following group intact and never renumbers a later scene',async()=>{
 const f=await fixture(),{state}=await f.snapshot();
 const omit=cells=>{const doc=describeReviewForms(state,{cells}).cells;return editReviewDocument(doc,omitAll(doc));};
 assert.equal(omit('【sc】\n8：夜'),'');
 assert.equal(omit('【sc】\n8：夜\n【pl】\n3：山中旧楼'),'【pl】\n3：山中旧楼');
 assert.throws(()=>omit('【sc】\n8：夜\n【sc】\n3：乙'),/改变后续场景编号/);
});

test('raw edits, read-only views and stale controls cannot be overwritten by a previous scene warning',async t=>{
 const f=await fixture(),{state}=await f.snapshot(),w=new Window(),updates=[];
 t.after(()=>w.happyDOM.abort());
 const model=describeReviewForms(state,{cells}),editor=mountReviewFormEditor(w.document,{
  service:{describeTurnReview:async()=>model},onChange:v=>updates.push(v),onError:assert.fail,
 });
 await editor.load({cells});
 const old=editor.root.querySelector('.tisya-review-clock-row button');
 editor.rawChanged();old.click();await assert.rejects(editor.settled(),/原始文本已修改/);
 await editor.load({cells},{readonly:true});
 assert.equal(editor.root.querySelector('.tisya-review-clock-row button'),null);
 await editor.load({cells});old.click();assert.deepEqual(updates,[]);
});

test('the two form editors use the same routing, including reopening, clearing a citation and saving one copy',async t=>{
 const f=await fixture(),person='【ch】\n3：山客',event='【e】\n20：童年在渡口长大 | P1';
 const source='<reply><body>1 人物初始化。</body><cells>'+person+'\n'+event+'</cells><archive>'+event+'</archive></reply>';
 f.ctx.chat.push({mes:source});await f.host.sync();
 const w=new Window(),d=w.document,failures=[];
 d.body.innerHTML='<div id="chat"></div><form id="send_form"><textarea></textarea></form>';
 const ui=mountTurnReview(d,{service:f.host,onError:e=>failures.push(e)});
 t.after(async()=>{ui.dispose();await w.happyDOM.abort();});
 await ui.ready;ui.root.querySelector('.tisya-review-notice').click();
 const button=label=>[...ui.root.querySelectorAll('footer button')].find(b=>b.textContent===label);
 await button('检查全部字段').onclick();
 const raw=label=>ui.root.querySelector('textarea[aria-label="'+label+'"]').value;
 assert.equal(raw('本轮表单'),person);assert.equal(raw('记忆归档'),event);
 const proof=ui.root.querySelector('.tisya-review-evidence input');assert.equal(proof.value,'P1');
 proof.value='';proof.dispatchEvent(new w.Event('input'));
 assert.equal(raw('记忆归档'),event.replace(' | P1',''));
 await button('确认并保存').onclick();
 assert.deepEqual(failures.map(x=>x.message),[]);assert.equal(f.ctx.chat[0].mes,source);
 const cold=createMatrixHost(f.options);await cold.sync();
 const state=(await cold.export()).state,records=Object.values(state.tables.T_DYN_EVENTS);
 assert.equal(records.length,1);assert.deepEqual(records[0].metadata.archive_source.paragraphs,[]);
 assert.equal(Object.keys(state.tables.T_CHAR_DOSSIER).length,1);
 const diagnostic=f.host.historyPerformanceReport().review;assert.ok(diagnostic.toArchive>0);assert.ok(diagnostic.duplicateCopies>0);
});

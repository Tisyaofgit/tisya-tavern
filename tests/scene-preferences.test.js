import test from 'node:test';
import assert from 'node:assert/strict';
import {baseline,compilePrompts} from '../engine/config.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';
import {safeRuntimeInspection} from '../inspection-report.js';

const config=choices=>({tags:structuredClone(DEFAULT_TAGS),prompts:{},story:{userName:'测试人',play:{choices}}});
const compile=(choices,slots={})=>compilePrompts(baseline,config(choices),slots);
const part=(p,id)=>p.prompts.find(r=>r.identifier==='tisya_'+id).content;
const count=(text,token)=>text.split(token).length-1;

test('scene J projects ensemble rules once without injecting suspended player permissions or an actor choice',()=>{
 const choices={N01:'N01-C',N07:'N07-B',N03:'N03-C',N04:'N04-D',N05:'N05-C','N10-Plus':['N10-Plus1'],P06:'P06-C'};
 const c=config(choices),before=structuredClone(c),p=compilePrompts(baseline,c,{}),text=p.prompts.map(r=>r.content).join('\n');
 assert.deepEqual(c,before);
 assert.equal(p.sceneDiagnostic.suspended,5);
 assert.equal(p.sceneDiagnostic.code,'SCENE_J');
 assert.doesNotMatch(text,/(?:^|\n)\s*(?:ACT|MIND|GAZE\.DIR|ART\.POS|VOICE\.USER):=|@NARRATIVE\.ACT|成人与暗黑场面完整展开。/);
 assert.equal(count(text,'<导演切口（10字内）>'),1);
 assert.equal(count(text,'☐ 变奏｜'),1);
 assert.equal(count(text,'☐ 接续｜'),1);
 assert.equal(count(text,'@CHAR.HABIT :='),1);
 assert.equal(count(text,'@CHAR.INTELLECT :='),1);
 assert.equal(count(text,'拿掉最后一个巧合或呼应'),1);
 assert.equal(part(p,'kb_techniques'),part(compile({N07:'N07-C'}),'kb_techniques'));
 assert.deepEqual(compile(choices),p);
});
test('limited interaction respects binding, explicit opt-outs, output bounds and the actual dialogue routes',()=>{
 const c=config({N01:'N01-C',N02:'N02-C',N03:'N03-B',N04:'N04-D',N05:'N05-C','S09-Blocks':['S09-Dialogue'],P08:[],TECH:[]});
 c.story.userBinding={book:'样例',uid:3};
 const p=compilePrompts(baseline,c,{tisya_output_configuration:JSON.stringify({min_length:3200,max_length:5000})});
 const s=part(p,'pref_narrative'),r=part(p,'registry'),g=part(p,'creative_guide');
 assert.match(s,/默认其沉默、未阻止、顺势配合也算代演/);
 assert.match(s,/不添情绪、念头、主观体感/);
 assert.equal(count(g,'对白走已开区块。'),1);
 assert.equal(count(r,'=> @BODY.BLOCK.DIALOGUE;'),1);
 assert.equal(count(r,'=> @BODY.BLOCK.THOUGHT;'),0);
 assert.match(r,/未证实的意思留给读者/);
 assert.match(r,/可供选择的第一人称言行，尚未发生/);
 assert.doesNotMatch(part(p,'pref_plot'),/FOCUS_RULE/);
 assert.match(part(p,'kb_techniques'),/<TechniqueCorpus>\s*<\/TechniqueCorpus>/);
 assert.match(part(p,'pref_plot'),/min="3200" max="5000".+4400字.+4000字/);
 const maxOnly=compile({},{tisya_output_configuration:'{"max_length":8000}'});
 assert.match(part(maxOnly,'pref_plot'),/min="2000" max="8000".+6000字/);
});
test('outside scene, edited source and disabled slots cannot activate partial scene projections',()=>{
 for(const mode of ['N07-C','N07-D','N07-E']){
  const p=compile({N07:mode});
  assert.equal(p.sceneDiagnostic.code,'SCENE_OUTSIDE');
  assert.doesNotMatch(part(p,'creative_guide'),/☐ 变奏｜/);
 }
 const custom=config({});custom.prompts.tisya_creative_guide=part(baseline,'creative_guide')+'\n只留自编原文';
 const p=compilePrompts(baseline,custom,{});
 assert.equal(p.sceneDiagnostic.code,'SCENE_AUTHORED');
 assert.equal(part(p,'creative_guide'),custom.prompts.tisya_creative_guide);
 const source=structuredClone(baseline);
 source.prompt_order.find(r=>r.character_id===100001).order.find(r=>r.identifier==='tisya_registry').enabled=false;
 assert.doesNotMatch(part(compilePrompts(source,config({}),{}),'creative_guide'),/☐ 变奏｜/);
});
test('scene inspection exposes only allowlisted codes and counts without recording text or names',()=>{
 const secret='private-scene-canary',scene={code:secret,absorbed:-2,suspended:3,raw:secret};
 const report=safeRuntimeInspection({scene}).scenePreferences;
 assert.deepEqual(report,{stage:'unavailable',code:'SCENE_INVALID',absorbed:0,suspended:3});
 assert.equal(safeRuntimeInspection().scenePreferences.code,'SCENE_EMPTY');
 assert.equal(safeRuntimeInspection({scene:compile({}).sceneDiagnostic}).scenePreferences.stage,'available');
});

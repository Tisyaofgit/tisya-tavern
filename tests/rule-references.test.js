import test from 'node:test';
import assert from 'node:assert/strict';
import {RULE_REFERENCE_ALIASES,normalizeRuleReferences,assertRuleReferencesNormalized} from '../engine/rule-references.mjs';
import {baseline,compilePrompts} from '../engine/config.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';

test('every registered legacy rule alias normalizes only at reference sites',()=>{
 for(const [legacy,canonical]of Object.entries(RULE_REFERENCE_ALIASES)){
  const source=`读取 @${legacy}，行内规则 \`@${legacy}\` 也要统一。\n<example>@${legacy}</example>\n\`\`\`text\n@${legacy}\n\`\`\`\n@${legacy} := 原定义行`;
  const out=normalizeRuleReferences(source);assert(out.includes(`读取 @${canonical}`),legacy);assert(out.includes(`行内规则 \`@${canonical}\``));assert(out.includes(`<example>@${legacy}</example>`));assert(out.includes(`\`\`\`text\n@${legacy}\n\`\`\``));assert(out.includes(`@${legacy} := 原定义行`));assert.doesNotThrow(()=>assertRuleReferencesNormalized(out));
 }
});

test('final compiled configuration uses canonical person references without rewriting code literals',()=>{
 const source=structuredClone(baseline),style=source.prompts.find(row=>row.identifier==='tisya_pref_style');style.content+='\n心声外叙事=>@POV.PERSON；镜头=>@AUTH.MIND；字面示例`@POV.PERSON`不改。';
 const config={tags:structuredClone(DEFAULT_TAGS),prompts:{},story:{userName:'测试者',play:{choices:{N02:'N02-C'}}}},compiled=compilePrompts(source,config,{}),text=compiled.prompts.find(row=>row.identifier==='tisya_pref_style').content;
 assert.match(text,/心声外叙事=>@NARRATIVE.PERSON/);assert.match(text,/镜头=>@NARRATIVE.MIND/);assert.match(text,/`@NARRATIVE.PERSON`不改/);assert.match(compiled.prompts.find(row=>row.identifier==='tisya_pref_narrative').content,/PERSON:=第二人称互动叙事/);
 const task=compiled.prompts.find(row=>row.identifier==='tisya_task_start').content,flow=compiled.prompts.find(row=>row.identifier==='tisya_flow_gate').content;assert.match(task,/@TASK.PREF := <task>只执行当前有效<Pref_\*>；叙事栏必须显式继承@NARRATIVE.PERSON/);assert.match(flow,/@CHECK.PERSON := <task>叙事栏与<body>人称不得偏离@NARRATIVE.PERSON/);
});

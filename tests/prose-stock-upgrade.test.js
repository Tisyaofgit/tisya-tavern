import test from 'node:test';
import assert from 'node:assert/strict';
import registry0ceb from './fixtures/registry-0ceb3a96.json' with {type:'json'};
import stock from '../presets/Tisya-Matrix.json' with {type:'json'};
import fixture from './fixtures/returned-prose-stock.json' with {type:'json'};
import candidate31 from './fixtures/candidate31-prose.json' with {type:'json'};
import official97e from './fixtures/prompt-97e-official.json' with {type:'json'};
import official1d08 from './fixtures/prompt-1d08d2f-corpus.json' with {type:'json'};
import stale31fbRegistry from './fixtures/prompt-31fb-registry.json' with {type:'json'};
import emptyWrapperDc3d from './fixtures/prompt-dc3d-empty-wrappers.json' with {type:'json'};
import installedEmptyWrapperDc3d from './fixtures/prompt-dc3d-installed-empty-wrappers.json' with {type:'json'};
import formAttributeF7d from './fixtures/prompt-f7d-form-attributes.json' with {type:'json'};
import {baseline,compilePrompts,compilePromptText,applyCompiledMessages} from '../engine/config.mjs';
import {PROSE_STYLE_REVISIONS,resolveProseStyleText} from '../engine/prose-style-policy.mjs';
import {PREFERENCE_GROUPS} from '../engine/preferences.mjs';
import {digest} from '../engine/common.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';
import {normalizeRuleReferences} from '../engine/rule-references.mjs';

const clone=structuredClone;
const row=(source,id)=>source.prompts.find(prompt=>prompt.identifier===id);
const config=()=>({tags:clone(DEFAULT_TAGS),prompts:{},story:{userName:'阿青',play:{choices:{}}}});
function legacySource(variant='predecessor'){
 const source=clone(baseline);
 for(const [identifier,content]of Object.entries(fixture[variant]))row(source,identifier).content=content;
 return source;
}
const effect=(id,compiled)=>{const text=PREFERENCE_GROUPS.flatMap(group=>group.options).find(option=>option.id===id).effect;if(id!=='P00')return text;const body=/<body\b([^>]*)>/.exec(row(compiled,'tisya_registry').content)[1],read=key=>new RegExp(key+'="([^"]+)"').exec(body)[1];return text.replaceAll('min="MIN"','min="'+read('min')+'"').replaceAll('max="MAX"','max="'+read('max')+'"');};

test('bounded whole-stock digests migrate the predecessor, returned packet and already supported variants without mutation',()=>{
 assert(PROSE_STYLE_REVISIONS.length>=25);
 assert(PROSE_STYLE_REVISIONS.every(revision=>revision.legacyDigests.length<=7));
 for(const variant of ['predecessor','returned','earlier']){
  const source=legacySource(variant),before=clone(source),c=config(),saved=clone(c);
  for(const [identifier,old]of Object.entries(fixture[variant])){
   const revision=PROSE_STYLE_REVISIONS.find(revision=>revision.identifier===identifier);
   assert(revision.legacyDigests.includes(digest(old)),variant+': '+identifier);
   const current=row(stock,identifier).content;
   assert.equal(resolveProseStyleText(identifier,old),current);
   assert.equal(resolveProseStyleText(identifier,current),current,'current text is idempotent');
   assert.equal(resolveProseStyleText('unrelated_slot',old),old,'identity is part of the migration boundary');
  }
  assert.deepEqual(compilePrompts(source,c,{}),compilePrompts(baseline,c,{}));
  assert.deepEqual(source,before);assert.deepEqual(c,saved);
 }
});

test('one authored byte change prevents automatic prose migration, including unchanged stock clauses inside custom text',()=>{
 for(const variant of ['predecessor','returned','earlier'])for(const [identifier,original]of Object.entries(fixture[variant])){
  for(const content of [original+'字','\n'+original,'作者附注：保留以下原文。\n'+original]){
   assert.equal(resolveProseStyleText(identifier,content),content,variant+': '+identifier);
  }
 }
 for(const identifier of ['main','tisya_pref_style','tisya_pref_plot','tisya_kb_techniques']){
  const source=legacySource(),prompt=row(source,identifier);prompt.content+='\n作者附注：此处按我的写法。';
  const before=clone(source),c=config(),expected=normalizeRuleReferences(compilePromptText(prompt.content,c,{}));
  assert.equal(row(compilePrompts(source,c,{}),identifier).content,expected);
  assert.deepEqual(source,before);
 }
});

test('explicit saved official stock is migrated while authored prompt bytes stay custom',()=>{
 for(const variant of ['predecessor','returned','earlier']){
  const c=config(),ids=['main','tisya_pref_style','tisya_pref_plot','tisya_kb_techniques'].filter(id=>fixture[variant][id]);
  for(const identifier of ids)c.prompts[identifier]=fixture[variant][identifier];
  const before=clone(c),compiled=compilePrompts(baseline,c,{});
  for(const identifier of ids)assert.equal(row(compiled,identifier).content,row(compilePrompts(baseline,{...c,story:{...c.story,play:{choices:{}}}}),identifier).content);
  assert.deepEqual(c,before);
 }
});

test('explicit preferences replace the migrated default and custom clauses outside those directives survive',()=>{
 const source=legacySource(),c=config();c.story.play.choices={S01:'S01-A',P00:'P00',P02:'P02-B',TECH:['TECH-10']};
 const before=clone(c),compiled=compilePrompts(source,c,{});
 for(const [id,identifier]of [['S01-A','tisya_pref_style'],['TECH-10','tisya_kb_techniques']])assert.equal(row(compiled,identifier).content.split(effect(id,compiled)).length-1,1);
 const plot=row(compiled,'tisya_pref_plot').content;
 assert.equal(plot.split('LENGTH:=').length-1,1);
 assert.equal(plot.split('PACE:=').length-1,1);
 assert.match(plot,/守住当下.*共处时的小变化.*未经授权不跳时/);
 assert.match(plot,/常规在区间65%–95%.*留余量/);
 assert.deepEqual(c,before);
});

for(const merge of [false,true])test('known stock reaches native outgoing fragments once and preserves roles, order, history and source; merged='+merge,()=>{
 const source=legacySource(),saved=clone(source),c=config(),compiled=compilePrompts(source,c,{});
 const order=source.prompt_order.find(entry=>entry.character_id===100001).order;
 const enabled=new Set(order.filter(entry=>entry.enabled).map(entry=>entry.identifier)),messages=[];
 for(const entry of order){
  const prompt=row(source,entry.identifier);
  if(!prompt||prompt.marker||prompt.enabled===false||!enabled.has(prompt.identifier)||!prompt.content?.trim())continue;
  if(merge&&messages.at(-1)?.role===prompt.role)messages.at(-1).content+='\n\n'+prompt.content;
  else messages.push({role:prompt.role,content:prompt.content});
 }
 const history=[{role:'assistant',content:fixture.predecessor.tisya_pref_style},{role:'user',content:'旧笔录照原样留下。'},{role:'tool',content:JSON.stringify({quotation:fixture.predecessor.tisya_kb_techniques})}];
 messages.push(...clone(history));const old=clone(messages),result=applyCompiledMessages(messages,source,compiled);
 const active=result.slice(0,-history.length).map(message=>message.content).join('\n');
 for(const identifier of ['tisya_pref_style','tisya_pref_plot','tisya_kb_techniques']){
  assert.equal(active.split(row(compiled,identifier).content).length-1,1);
  assert(!active.includes(fixture.predecessor[identifier]));
 }
 assert.deepEqual(result.slice(-history.length),history);
 assert.deepEqual(result.map(message=>message.role),messages.map(message=>message.role));
 assert.deepEqual(compiled.prompt_order,source.prompt_order);
 assert.deepEqual(compiled.prompts.map(({content,...metadata})=>metadata),source.prompts.map(({content,...metadata})=>metadata));
 assert.deepEqual(compilePrompts(compiled,c,{}),compiled);
 assert.deepEqual(applyCompiledMessages(result,compiled,compilePrompts(compiled,c,{})),result);
 assert.deepEqual(messages,old);assert.deepEqual(source,saved);
});

test('installed candidate31 stock upgrades back to 4a text and body bounds while leaving source bytes unchanged',()=>{
 const source=clone(baseline);for(const [id,text]of Object.entries(candidate31))row(source,id).content=text;
 const before=clone(source),c=config();assert.deepEqual(compilePrompts(source,c,{}),compilePrompts(baseline,c,{}));assert.deepEqual(source,before);
});

test('retired person task and repair rules upgrade out of the current official rows',()=>{
 const task=row(stock,'tisya_task_start').content,flow=row(stock,'tisya_flow_gate').content;
 const previousTask=official97e.tisya_task_start.replace('FOLLOW(@NARRATIVE)','FOLLOW(<Pref_Narrative>)').replace('@ADOPT.PREF := @NARRATIVE|@STYLE','@ADOPT.PREF := <Pref_Narrative>|<Pref_Style>').replace('@ADOPT.LOCK :=','@TASK.PREF := <task>只执行当前有效<Pref_*>；叙事栏必须显式继承@NARRATIVE.PERSON，不得改选、留空或默认第三人称。正文与交付核验使用同一当前人称。\n@ADOPT.LOCK :=');
 const previousFlow=official97e.tisya_flow_gate.replace('\n\n@CHECK.DATA :=','\n@CHECK.PERSON := <task>叙事栏与<body>人称不得偏离@NARRATIVE.PERSON；冲突时按当前配置返修，禁止默认第三人称。\n\n@CHECK.DATA :=');
 for(const [identifier,previous,current]of [['tisya_task_start',previousTask,task],['tisya_flow_gate',previousFlow,flow]]){
  assert(PROSE_STYLE_REVISIONS.some(row=>row.identifier===identifier&&row.legacyDigests.includes(digest(previous))),identifier);
  assert.equal(resolveProseStyleText(identifier,previous),current);assert(!resolveProseStyleText(identifier,previous).includes('@TASK.PREF'));assert(!resolveProseStyleText(identifier,previous).includes('@CHECK.PERSON'));
 }
});

test('official DESIGN stage and Pref wrappers migrate to direct alias execution',()=>{
 const guide=row(stock,'tisya_creative_guide').content;
 const previousGuide=official97e.tisya_creative_guide.replace('@NARRATIVE.BIND := 读取@NARRATIVE，','@NARRATIVE.BIND := @NARRATIVE进入@DESIGN，').replace('@WORLD.BIND := 读取@PLOT与当前世界资料，','@WORLD.BIND := @PLOT与当前世界资料进入@DESIGN，').replace('@CHAR.BIND := @CHAR进入@RP.DEPTH，确定人物取舍。','@CHAR.BIND := @CHAR进入@RP.DEPTH，人物取舍交给@DESIGN。').replace('@AFTER :=','@DESIGN := 缇斯亚主动选定本轮戏眼、切入角度、镜头分配与最有味道的一次变动，不受配置条目牵着鼻子逐格填答。偏好负责指出想吃的滋味，人物负责把它搅出自己的腥甜与麻烦；旧梗、器物、关系旧账和当前处境都是随手可用的火种。一个巧思必须落成具体台词、动作、误会、选择或代价，并在场面里激起别人的真实回应。值得重墨的地方尽管铺开，该收刀时便让画面停在余劲最足处。\n\n@AFTER :=');
 assert(PROSE_STYLE_REVISIONS.some(row=>row.identifier==='tisya_creative_guide'&&row.legacyDigests.includes(digest(previousGuide))));assert.equal(resolveProseStyleText('tisya_creative_guide',previousGuide),guide);assert.doesNotMatch(guide,/进入@DESIGN/);assert.equal(guide.split('@DESIGN :=').length,2);
 const narrative=row(stock,'tisya_pref_narrative').content,tags=['Pref_Narrative','Pref_Player','Pref_Format'],blocks=official97e.tisya_pref_narrative.split('\n\n');assert.equal(blocks.length,3);
 const previousNarrative=blocks.map((block,index)=>'<'+tags[index]+'>\n'+block+'\n</'+tags[index]+'>').join('\n\n');
 assert(PROSE_STYLE_REVISIONS.some(row=>row.identifier==='tisya_pref_narrative'&&row.legacyDigests.includes(digest(previousNarrative))));assert.equal(resolveProseStyleText('tisya_pref_narrative',previousNarrative),narrative);assert(!resolveProseStyleText('tisya_pref_narrative',previousNarrative).includes('<Pref_'));
});

test('1d08 corpus and delivery stock upgrade to the rewritten corpus and final start phrase',()=>{
 for(const identifier of ['tisya_kb_techniques','tisya_delivery_warning'])assert.equal(resolveProseStyleText(identifier,official1d08[identifier]),row(stock,identifier).content);
 assert.match(row(stock,'tisya_kb_techniques').content,/@KB.USE := 全库可读、按需选用，禁止全量照抄/);assert.match(row(stock,'tisya_delivery_warning').content,/^开始响应吧。/);
});

test('dc3d official empty-wrapper prompts upgrade without overwriting personal additions',()=>{
 for(const [identifier,previous]of Object.entries(emptyWrapperDc3d)){
  const current=row(stock,identifier).content;assert.equal(resolveProseStyleText(identifier,previous),current);assert.equal(resolveProseStyleText(identifier,previous+'\n自写补充'),previous+'\n自写补充');
 }
 for(const [identifier,previous]of Object.entries(installedEmptyWrapperDc3d))assert.equal(resolveProseStyleText(identifier,previous),row(stock,identifier).content);
 assert.equal(digest(installedEmptyWrapperDc3d.tisya_registry),'6610166a3dce2b7cc22d8f5d49b97e00ce1a3c56997d376b0a7c9d25a6f421ea');
 const registry=row(stock,'tisya_registry').content,guide=row(stock,'tisya_creative_guide').content;
 assert(!registry.includes('format="form"'));assert(!guide.includes('format="form"'));
 assert.ok(registry.includes("<cells>\n按[CELL_PROMPTS]与@FORM.OWN填cells。组首写【表ID】或照抄已有【记录ID】。只写本表列出的变更行，禁止自编行号。人物只填档案。判断行填“是”或“否”，段号选填。@RULE 原文写“描述：原文”；@REF 填目标表已有或同块名称，缺名省略。任务第21行填状态；接受、进行、完成须在第23行写明接受依据，原任务已有证据可沿用。\n</cells>"));
 assert.ok(registry.includes("<archive>\n按[CELL_PROMPTS]与@FORM.OWN填archive。每组首行写【表ID】或照抄已有【记录ID】。每组首条写实际字段号与值。事件及参与者等各组均可省略正文段号。新事件省略第3行，程序编号；本块引用新事件写【e】，续接照抄已有事件编号。\n</archive>"));
 assert.doesNotMatch(registry,/无变化时整块|无变更时整块|无新增时整块/);assert.doesNotMatch(guide,/无提案时整块/);
});

test('f7d source and installed prompts drop form attributes and repeated empty rules without overwriting additions',()=>{
 for(const [kind,rows] of Object.entries(formAttributeF7d))for(const [identifier,previous] of Object.entries(rows)){
  const current=row(stock,identifier).content;
  assert.equal(resolveProseStyleText(identifier,previous),current,kind+':'+identifier);
  assert.equal(resolveProseStyleText(identifier,previous+'\n自写补充'),previous+'\n自写补充');
  assert(!current.includes('format="form"'));
 }
 assert.equal(digest(formAttributeF7d.source.tisya_registry),'05874df8b56b6cee21ff678e4b89216aa78a8840a88d0a5ae5fdcd2b4bcb993e');
 assert.equal(digest(formAttributeF7d.installed.tisya_registry),'5c46d830414b63522258ed47784487a1d3857d1729b959dbfaee3c315fb57a33');
 assert.equal(digest(formAttributeF7d.source.tisya_creative_guide),'bcd602e15e6cc174591adb25ade326f1975753b521806e1215e04a8df14e46eb');
});

test('31fb and verbose registries upgrade to the inline action first-cell limit without reviving body rules',()=>{
 const current=row(stock,'tisya_registry').content;
 assert.equal(resolveProseStyleText('tisya_registry',stale31fbRegistry.content),current);
 const verbose=emptyWrapperDc3d.tisya_registry.replace('例外（10字内）>|','例外>|').replace('<actions min="4" max="6">\n','<actions min="4" max="6">\n每条选项的第一栏控制在14字以内，只写行动名或短台词起手，不展开长句；具体动作与后果放入第二、三栏。\n');
 assert.equal(digest(verbose),'7cd527d3a29c3111ab87e82e94e71d4c95227dc2f79bebcee9b41afa6819850f');assert.equal(resolveProseStyleText('tisya_registry',verbose),current);
 assert.match(current,/例外（10字内）>\|/);assert.doesNotMatch(current,/每条选项的第一栏控制|14字以内|第1段控制在80–120字/);
});

// The historical digests below describe registries derived from 0ceb3a96.
// Do not reconstruct them from today's mutable delivery wording or envelope.
function historicalRegistry(preset){
 return preset===stock?registry0ceb.source:registry0ceb.source.replace('[REGISTRY]\n','[REGISTRY]\n'+registry0ceb.envelope);
}

test('numbered form instructions replace only intact source and installed stock registry blocks',()=>{
 const current=row(stock,'tisya_registry').content;
 for(const [kind,preset] of [['source',stock],['installed',baseline]]){
  const previous=beforeVariableTags(historicalRegistry(preset))
   .replace(/填cells。每组首行[^\n]+/,'填cells。')
   .replace(/填archive。每组首行[^\n]+/,'填archive并记录正文P段号。');
  assert.equal(digest(previous),kind==='source'?'47ee45563d71cffa8cd5a96d0294331e5a88daa7c9f4a45fa1ad4424ffefa249':'a2fcb6f2d3035987788955abbfa28b2f546befc46aa4384fe21659a310e66414');
  assert.equal(resolveProseStyleText('tisya_registry',previous),current);
  const personal=previous+'\n私人补充';
  assert.equal(resolveProseStyleText('tisya_registry',personal),personal);
 }
});

test('typed cells and event short codes migrate only intact numbered registry prompts',()=>{
 const current=row(stock,'tisya_registry').content;
 for(const [preset,hash] of [[stock,'83577b01e0535d74f7ae087f524bc0f0f35ad2f450d57e3963db0333ca0bc5a1'],[baseline,'4504ca5cf02046a7d347cb12cef06a586fbefc6941d98dcd50c023b83b1aa46d']]){
  const old=beforeEvidenceHints(historicalRegistry(preset))
   .replace('@OBS 只填是或否和本轮P段号，未知填 ?；@RULE 原文写“描述：原文”；@REF 只引用对应表的名称。','')
   .replace('新事件省略第3行，短码由程序分配；续接事件照抄本轮已有事件编号。','');
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),current);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

function beforeEvidenceHints(text){
 text=beforeVariableTags(text);
 return text.replace('任务第21行填状态；接受、进行、完成须在第23行写明接受依据，原任务已有证据可沿用。','').replace('本表的“行号：值”。每组至少一行末尾写 | P段号，取自本轮<body>；同批明细可沿用父记录段号。','本表的“行号：值 | P段号”。');
}
test('task and archive evidence instructions upgrade untouched stock only',()=>{
 const current=row(stock,'tisya_registry').content;
 for(const [preset,hash] of [[stock,'1dd9f19c5de57a85c3c8c23baa7c6eef7e5b9f81c0c8e00d299cb41a961999a8'],[baseline,'7ccf9d24d28b892acb12735219bd1e5156bd29af89260715aa2aec1d9180a5d1']]){
  const active=historicalRegistry(preset),old=beforeEvidenceHints(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),current);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
  for(const term of ['任务第21行填状态','每组首条写'])assert.equal(active.split(term).length,2);
 }
});

function beforeVariableTags(text){
 text=beforeBatchRefs(text);
 return text.replace('原生变量按原卡频次和空值规则填写。MVU 写完整 UpdateVariable，保留原卡要求的 Analysis、JSONPatch 子标签。','原生变量/MVU有变更时按原卡语法填写。');
}
test('native variable tags migrate only exact source and installed evidence registries',()=>{
 const current=row(stock,'tisya_registry').content;
 for(const [preset,hash] of [[stock,'cfb3769f1c28b47966d5ae578a5c9cc950a9d501bcb2377e4f3194686cc0bb72'],[baseline,'7b3fc996c63da21f6fa7d6c3be2715b8d9426b97de3ae6eed217200562d0435c']]){
  const active=historicalRegistry(preset),old=beforeVariableTags(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),current);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
  assert.equal(active.split('JSONPatch 两个子标签').length,2);
 }
});

function beforeBatchRefs(text){
 text=beforeObservedArchive(text);
 return text.replace('只填开放行，核对编号、类型、枚举。缺据按@MISSING。人物只填档案，实体自动建。','只填本表开放行，逐行核对编号、类型、枚举和引用；缺依据按@MISSING处理。').replace('@REF 只填目标表已有或同块名称，未登记则省略。','@REF 只引用对应表的名称。').replace('新事件省略第3行，程序编号；本块引用新事件写【双层历史事件／本批序号】，续接照抄已有事件编号。','双层历史事件归入本块。新事件省略第3行，短码由程序分配；续接事件照抄本轮已有事件编号。');
}
test('same-block guidance keeps custom registries intact',()=>{
 for(const [preset,hash] of [[stock,'18563639d66af6bdc4f50a81a480c262bf9c2cabd4695bcd16d2dfcb1376af72'],[baseline,'c5d4b4cda79457dd7984761d8146f1677b536a54e89401f377b24d71ff83e333']]){
  const active=historicalRegistry(preset),old=beforeBatchRefs(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),row(stock,'tisya_registry').content);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

function beforeObservedArchive(text){
 text=beforeInlineDecision(text);
 return text.replace('只填本轮有据的新建或变化行。缺据省略，禁止估造数值。人物只填档案。','只填开放行，核对编号、类型、枚举。缺据按@MISSING。人物只填档案，实体自动建。').replace('每组至少一行末标 | 本轮P段号；同批明细可沿用父记录段号。@OBS 只写是或否和段号，未知填 ?。','每组至少一行末尾写 | P段号，取自本轮<body>；同批明细可沿用父记录段号。');
}
test('short archive observation hints update only unedited registries',()=>{
 for(const [preset,hash] of [[stock,'f38c6e8d6b7da55dd507be3c1e01fdac4aea3ec4823e8a6bc1788a12fe76fad3'],[baseline,'d6b961cef455d3c853f5ce5714a747535f5cdebfbe9287c3d7903941fcaf5f21']]){
  const active=historicalRegistry(preset),old=beforeObservedArchive(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),row(stock,'tisya_registry').content);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

function beforeInlineDecision(text){
 text=beforeStrictPaths(text);
 return text.replace('只填有据的新增与变化，禁止估值。人物只填档案。判断行只填“是,Pn”或“否,Pn”，未知省略。','只填本轮有据的新建或变化行。缺据省略，禁止估造数值。人物只填档案。@OBS 只填是或否和本轮P段号，未知填 ?；').replace('。每组首条写“行号：值 | P段号”，含事件及参与者，段号取本轮正文。','，下接本表的“行号：值”。每组至少一行末标 | 本轮P段号；同批明细可沿用父记录段号。@OBS 只写是或否和段号，未知填 ?。');
}
test('inline decision hints update only unedited registries',()=>{
 for(const [preset,hash] of [[stock,'2bca1fa0905cb2c434426bf49bf1945d6e778014db1fdaa1436836b182e0de57'],[baseline,'ab78c0ea8b0c89f63e65e93cf5a6dadedae3466f524e6053d4b55e63be4335ae']]){
  const active=historicalRegistry(preset),old=beforeInlineDecision(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),row(stock,'tisya_registry').content);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

test('recompiled translation route honours a disabled slot, a language change and custom narrative text',()=>{
 const c=config(),first=compilePrompts(legacySource(),c,{});
 const hasTranslation=(p,options=c)=>row(compilePrompts(p,options,{}),'tisya_registry').content.includes('紧接下一段使用 @BODY.BLOCK.TRANSLATION');
 assert.ok(hasTranslation(first));
 const disabled=clone(first);row(disabled,'tisya_pref_narrative').enabled=false;
 assert.ok(!hasTranslation(disabled));
 const strict=config();strict.story.play.choices.N11='N11-B';assert.ok(!hasTranslation(first,strict));
 const custom=clone(first);row(custom,'tisya_pref_narrative').content='只写这一句。';
 assert.ok(!hasTranslation(custom));
});

function beforeRowLimits(text){
 text=text.replaceAll('【表ID】','【表名／本批序号】').replaceAll('【记录ID】','【表单编号】').replace('本块引用新事件写【e】','本块引用新事件写【双层历史事件／本批序号】');
 return text.replace('按[CELL_PROMPTS]与@FORM.OWN填cells。组首写【表名／本批序号】或照抄已有【表单编号】。只写本表列出的变更行，禁止自编行号。人物只填档案。','按[CELL_PROMPTS]与@FORM.OWN填cells。每组首行写【表名／本批序号】或照抄已有【表单编号】。只填剧情必需的新增和变化行。人物只填档案。').replace('@REF 填目标表已有或同块名称，缺名省略。','@REF 只填目标表已有或同块名称，未登记则省略。').replace('按原卡频次、空值与路径。MVU 用 <UpdateVariable> 包住 Analysis 和 JSONPatch 两个子标签。replace 只改已有路径。','遵守原卡频次和空值规则。MVU 按原卡路径写完整 UpdateVariable 与 Analysis、JSONPatch 子标签。replace 仅改已有路径。');
}
function beforeStrictPaths(text){
 text=beforeRowLimits(text);
 return text.replace('只填剧情必需的新增和变化行。人物只填档案。判断行限“是,Pn”或“否,Pn”。','只填有据的新增与变化，禁止估值。人物只填档案。判断行只填“是,Pn”或“否,Pn”，未知省略。').replace('每组首条写实际字段号与值，末标 | P段号，含事件及参与者。','每组首条写“行号：值 | P段号”，含事件及参与者，段号取本轮正文。').replace('遵守原卡频次和空值规则。MVU 按原卡路径写完整 UpdateVariable 与 Analysis、JSONPatch 子标签。replace 仅改已有路径。','原生变量按原卡频次和空值规则填写。MVU 写完整 UpdateVariable，保留原卡要求的 Analysis、JSONPatch 子标签。');
}
test('strict path hints update only unedited registries',()=>{
 for(const [preset,hash] of [[stock,'5f967ebf00f8aca3d2fd02708922e33d7aa00550cffde14b663f4c4ba92c8c83'],[baseline,'028ef58ae76d59ba02a2e33dbb0a22196253bd49608a4332739111c01b838176']]){
  const active=historicalRegistry(preset),old=beforeStrictPaths(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),row(stock,'tisya_registry').content);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

test('row and MVU wrapper instructions only replace the previous official registry',()=>{
 for(const [preset,hash] of [[stock,'cec6772588f629359220802d3a7c44aad5588cadde508a7383e0a133c0e27da7'],[baseline,'fe37e0e04dac960e657585b112b93b366c7b1cf25da6bf7e70cceed2bfdd2cbb']]){
  const active=historicalRegistry(preset),old=beforeRowLimits(active);
  assert.equal(digest(old),hash);
  assert.equal(resolveProseStyleText('tisya_registry',old),row(stock,'tisya_registry').content);
  assert.equal(resolveProseStyleText('tisya_registry',old+'自定'),old+'自定');
 }
});

test('pre-boundary stock and its installed forms upgrade even when a release was skipped',()=>{
 const id='tisya_registry',current=row(stock,id).content;
 const old=historicalRegistry(baseline);
 const last=old.replace('空机器区块在原位置使用对应自闭合标签，不保留同名外壳后再嵌套空标签。\n','');
 assert.equal(digest(old),'d19852cab8f24ca095bdbe0f3f51ee0e2ac4754af7c62f692cde69e0870df316');
 assert.equal(digest(last),'30ab956de6191f296c91be0b4d905214f098b169ff1b7c3279d30c401afada23');
 for(const source of [registry0ceb.source,old,last]){
  assert.equal(resolveProseStyleText(id,source),current);
  assert.equal(resolveProseStyleText(id,source+'用户编辑'),source+'用户编辑');
  const saved=clone(baseline);row(saved,id).content=source;
  assert.equal(row(compilePrompts(saved,config(),{}),id).content,row(compilePrompts(baseline,config(),{}),id).content);
 }
 const anchors=text=>text.slice(text.indexOf('<task>'),text.indexOf('<title>'));
 assert.equal(anchors(current),anchors(registry0ceb.source));
});

test('only the unedited previous official delivery text migrates to prose',()=>{
 const identifier='tisya_delivery_warning',previous=`[DELIVERY.NOW]
@REQUIRE DONE(PREPARE_STEP) 且 FROZEN(@DRAFT) 且 SENT=false
@REPLY_BLOCK := 立即在可见回复通道一次性完整交付@DRAFT。必须以 <reply> 开头，以 </reply> 结尾。根块前后不得有任何内容，连空白和代码围栏也不得添加。
@CONTINUE := 从首个标签起按序连续输出同一份成稿，流式分片也必须持续到 </reply> 完整闭合，随即停止。禁止将任何成稿区块放入思考通道，禁止中途等候确认、换稿、重启或追加第二份。
@CALL @DELIVER_ONCE once
[/DELIVERY.NOW]

开始响应吧缇斯亚`,today=row(stock,identifier).content;
 assert.equal(resolveProseStyleText(identifier,previous),today);
 for(const text of [previous+'！',previous.replace('缇斯亚','小缇'),today+'\n我自己的结尾']){
  assert.equal(resolveProseStyleText(identifier,text),text);
  const c=config();c.prompts[identifier]=text;
  assert.equal(row(compilePrompts(baseline,c,{}),identifier).content,text);
 }
});

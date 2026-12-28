import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import {PREFERENCE_GROUPS,preferenceTextKey,applyPreferences,defaultPreferenceSelection,effectivePreferences,wishPreferences,userPreferenceMaterial} from '../engine/preferences.mjs';
import {baseline,createConfiguration,compilePrompts} from '../engine/config.mjs';
import {mountMatrixConfiguration} from '../engine/ui.mjs';
import {BUILTIN_RESOURCES,RENDERING_CONTRACT,renderingResources,configureRenderingResources,configureRenderingMedia,resourcePromptSlots,resolveRendering,projectRendering} from '../rendering-resources.js';
import {inspectMatrix} from '../engine/display.mjs';
import {mountActionChoice} from '../actions.js';
import {mountHeartBlock} from '../reply-details.js';
import {preferenceFormValues,preferenceTextRows} from '../engine/preference-editor.mjs';
const clone=structuredClone;
const fixture=(actions='想怎么做都行|我打开门。|看清屋内')=>'<reply id="tisya-onepass-1"><task/><anchor phase="before">与用户互动|@rendering{emotion.好奇}|看看门后吧。</anchor><title>门前|夜|门外|世界</title><body>1 门上挂着一幅画。@rendering{scene.door}</body><anchor phase="after"/><extra>@rendering{sound.bell}</extra><cells/><vars/><archive/><actions>'+actions+'</actions></reply>';
const extra=[{id:'scene.door',name:'门边的画',kind:'image',slot:'body',url:'https://example.test/door.png'},{id:'sound.bell',name:'钟声',kind:'audio',slot:'extra',url:'https://example.test/bell.ogg'}];
const key=effect=>/^@([^\s:={]+)/u.exec(effect)[1];
const hasDirective=(text,directive)=>new RegExp('^@'+directive.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*(?::=|::|=)','mu').test(text);
const tick=()=>new Promise(r=>setTimeout(r,0));
const button=(root,text)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
const expectedEffect=(option,entries,wish='',avatar=option.id==='N01-B'?'基点书#7':'u01')=>{let text=option.effect.replaceAll('{{main_language}}','中文').replaceAll('{{active_avatar_dossier_id}}',avatar).replaceAll('{{user_custom_wish_raw_text}}',wish).replaceAll('personaDescription','tisya_user_identity');if(option.id==='P00'){const body=/<body\b([^>]*)>/.exec(entries.find(row=>row.identifier==='tisya_registry').content)[1],read=key=>new RegExp(key+'="([^"]+)"').exec(body)[1];text=text.replaceAll('min="MIN"','min="'+read('min')+'"').replaceAll('max="MAX"','max="'+read('max')+'"');}return text;};
test('all recovered and added choices compile their exact source effect once and remove competing choices',()=>{
 assert.equal(PREFERENCE_GROUPS.length,49);assert.equal(PREFERENCE_GROUPS.reduce((n,g)=>n+g.options.length,0),235);
 assert.equal(PREFERENCE_GROUPS.flatMap(g=>g.options).filter(o=>o.default===true).length,54);
 for(const id of ['S04-Sc9','S04-Sc10'])assert.equal(PREFERENCE_GROUPS.flatMap(g=>g.options).find(o=>o.id===id).default,false);
 for(const group of PREFERENCE_GROUPS)for(const option of group.options){
  const config={tags:{},prompts:{},story:{userName:'阿青',wish:'只写眼前的事。',play:{choices:{[group.id]:group.multiple?[option.id]:option.id},parameters:{main_language:'中文',active_avatar_dossier_id:'u01'}}}};
  if(option.id==='N01-B')config.story.userBinding={book:'基点书',uid:7};
  const entries=clone(baseline.prompts);applyPreferences(entries,config);
  const actual=group.id==='W'?wishPreferences(config):entries.map(p=>p.content).join('\n');
  const expected=expectedEffect(option,entries,config.story.wish);
  assert(actual.includes(expected),option.id+' did not reach its slot');
  if(!['TECH','CORP','LIT','MOTIF'].includes(group.id))for(const other of group.options)if(other.id!==option.id&&other.effect!==option.effect)assert(!actual.includes(other.effect),option.id+' retained '+other.id);
 }
 const defaults=clone(baseline.prompts);applyPreferences(defaults,{story:{}});
 for(const group of PREFERENCE_GROUPS){
  if(group.id==='W')continue;
  const row={content:defaults.map(prompt=>prompt.content).join('\n')},selection=defaultPreferenceSelection(group),selected=new Set(selection==null?[]:group.multiple?selection:[selection]);
  if(['TECH','CORP','LIT','MOTIF'].includes(group.id)){for(const option of group.options)assert(row.content.includes(option.effect),group.id+' open corpus missing '+option.id);continue;}
  for(const option of group.options){
   const expected=expectedEffect(option,defaults,'','user');
   if(selected.has(option.id))assert(row.content.includes(expected),group.id+' missing default '+option.id);
   else assert(!row.content.includes(expected),group.id+' retained unselected '+option.id);
  }
 }
 for(const option of PREFERENCE_GROUPS.find(row=>row.id==='N10-Plus').options){const row={content:defaults.map(prompt=>prompt.content).join('\n')};assert(!row.content.includes(option.effect),'N10-Plus leaked '+option.id);}
});
test('effective body configuration lives only in Pref entries and the registry references it without a second copy',()=>{
 const selected=(N02,blocks=[])=>compilePrompts(baseline,{tags:{},prompts:{},story:{userName:'林舟',play:{choices:{N02,'S09-Blocks':blocks,TECH:[],CORP:[]}}}},{});
 const first=selected('N02-B'),second=selected('N02-C',['S09-Dialogue','S09-Thought']),third=selected('N02-A');
 const content=(preset,id)=>preset.prompts.find(row=>row.identifier===id).content;
 assert.match(content(first,'tisya_pref_narrative'),/PERSON:=第一人称限知视角/);assert.doesNotMatch(content(first,'tisya_pref_narrative'),/DIALOGUE:=<body>中的直接对白/);
 assert.match(content(second,'tisya_pref_narrative'),/PERSON:=第二人称互动叙事/);assert.match(content(second,'tisya_registry'),/直接对白 => @BODY\.BLOCK\.DIALOGUE/);assert.match(content(second,'tisya_registry'),/内心独白 => @BODY\.BLOCK\.THOUGHT/);
 assert.match(content(third,'tisya_pref_narrative'),/PERSON:=第三人称全知旁白/);assert.doesNotMatch(content(third,'tisya_pref_narrative'),/PERSON:=第二人称互动叙事/);assert.doesNotMatch(content(third,'tisya_pref_narrative'),/至少一句第一人称心声/);
 for(const preset of [first,second,third]){
  const registry=content(preset,'tisya_registry'),all=JSON.stringify(preset.prompts);
  assert.doesNotMatch(registry,/\[FINAL_BODY_FORMAT\]|人称最终门禁|资料层格式防火墙|交付终检/);assert.match(registry,/继承CREATIVE.GUIDE已确认的配置与创作结论/);
  assert.equal(all.split('PERSON:=').length-1,1);assert.equal(all.split('主控使用其绑定后的真实角色名').length-1,1);
 }
});
test('selected scene configuration resolves protagonist macros and excludes competing narration',()=>{
 const choices={N02:'N02-C','S08-MindVoice':'S08-MindVoice-C','S09-Blocks':['S09-Dialogue','S09-Thought'],TECH:[],CORP:[]};
 const named=compilePrompts(baseline,{tags:{},prompts:{},story:{userName:'加茂澄',play:{choices}}},{}),all=JSON.stringify(named.prompts),narrative=named.prompts.find(row=>row.identifier==='tisya_pref_narrative').content,style=named.prompts.find(row=>row.identifier==='tisya_pref_style').content,registry=named.prompts.find(row=>row.identifier==='tisya_registry').content;
 assert.match(narrative,/PERSON:=第二人称互动叙事/);assert.doesNotMatch(narrative,/PERSON:=第三人称全知旁白/);
 assert.match(registry,/直接对白 => @BODY\.BLOCK\.DIALOGUE/);assert.match(registry,/内心独白 => @BODY\.BLOCK\.THOUGHT/);assert.match(narrative,/主控使用其绑定后的真实角色名/);assert.match(narrative,/DENY\(字面量user\|未展开用户宏\|档案ID\|内部占位符\)/);
 assert.match(style,/PSYCHOLOGY.VOICE:=当前镜头、体裁与心理比重均允许逐次直写心声时，对手戏人物每次开口或以动作回应，在相邻正文段写出其至少一句第一人称心声/);assert.doesNotMatch(registry,/\[FINAL_BODY_FORMAT\]|资料层格式防火墙|人称最终门禁|交付终检/);assert.equal(all.split('主控使用其绑定后的真实角色名').length-1,1);assert.equal(all.split('PERSON:=第二人称互动叙事').length-1,1);
 assert.doesNotMatch(all,/\{\{user\}\}/);
 const native=compilePrompts(baseline,{tags:{},prompts:{},story:{play:{choices}}},{});assert(JSON.stringify(native.prompts).includes('{{user}}'),'unbound protagonist must remain available for one native macro expansion');
});
test('story overrides inherit global choices and survive UI save, second save and cold reopen',async()=>{
 const w=new Window(),ctx={extensionSettings:{},chatId:'story',characterId:0};const store=createConfiguration({getContext:()=>ctx,persist:async()=>true});
 const v=store.read();v.playDefaults={choices:{N02:'N02-B'},parameters:{main_language:'中文'}};await store.save(v);
 const root=w.document.createElement('div');w.document.body.append(root);let ui=mountMatrixConfiguration(w.document,root,{service:{config:store}});await ui.ready;
 assert.equal(root.querySelectorAll('[data-preference-group]').length,47);
 let select=root.querySelector('[data-preference-group="N02"] input[type="radio"][value="N02-B"]');assert.equal(select.checked,true);select=root.querySelector('[data-preference-group="N02"] input[type="radio"][value="N02-C"]');select.checked=true;select.dispatchEvent(new w.Event('change'));
 button(root,'保存更改').click();await tick();select=root.querySelector('[data-preference-group="N02"] input[type="radio"][value="N02-D"]');select.checked=true;select.dispatchEvent(new w.Event('change'));button(root,'保存更改').click();await tick();assert.equal(store.read().story.play.choices.N02,'N02-D');
 ui.dispose();const reopened=createConfiguration({getContext:()=>ctx,persist:async()=>true});ui=mountMatrixConfiguration(w.document,root,{service:{config:reopened}});await ui.ready;assert.equal(root.querySelector('[data-preference-group="N02"] input[type="radio"][value="N02-D"]').checked,true);
 ctx.chatId='other';assert.equal(effectivePreferences(reopened.read()).choices.N02,'N02-B');ctx.chatId='story';
 const bad=reopened.read();bad.playDefaults.parameters.min_length=100;bad.story.play.parameters={max_length:50};await assert.rejects(()=>reopened.save(bad),/范围/);
 ui.dispose();await w.happyDOM.abort();
});
test('one multimedia declaration lists only registered literal IDs and their slots',()=>{
 const slots=resourcePromptSlots(extra),text=Object.values(slots).join('\n');assert.equal(Object.keys(slots).length,1);assert.equal(text.split('[/MULTIMEDIA]').length-1,0);assert.match(RENDERING_CONTRACT,/调用已登记/);assert.match(RENDERING_CONTRACT,/逐字使用下列ID/);assert.match(text,/tisya.mood：\{[^}]*emotion\.好奇/);assert.match(text,/scene\.door\.body：\{scene\.door\}/);assert.match(text,/sound\.bell\.extra：\{sound\.bell\}/);assert.doesNotMatch(text,/"meaning"|"type"|@rendering\.resources/);
 const compiled=compilePrompts(baseline,{tags:{body:'storyBody'},prompts:{},story:{userName:'阿青'}},resourcePromptSlots([{id:'body',name:'{{user}}',kind:'image',slot:'body',url:'https://example.test/p.png'}]));const media=compiled.prompts.find(p=>p.identifier==='tisya_selected_resources').content;assert.match(media,/body\.body：\{body\}/);assert.doesNotMatch(media,/"meaning"|"slot"/);
 assert.throws(()=>resolveRendering('@rendering{好奇}','anchor'),/未登记/);assert.throws(()=>resolveRendering('@rendering{scene.door}','extra',renderingResources(extra)),/未登记/);assert.equal(resolveRendering('@rendering{emotion.好奇}','anchor')[0].url,BUILTIN_RESOURCES.find(r=>r.name==='好奇').url);
 assert.throws(()=>renderingResources([{...extra[0],id:'emotion.好奇'}]),/重复/);assert.throws(()=>renderingResources([{...extra[0],url:''}]),/地址/);assert.throws(()=>renderingResources([{...extra[0],url:'javascript:alert(1)'}]),/地址/);
 assert.match(projectRendering('@rendering{scene.door}','body',renderingResources(extra)),/<img data-media-id="scene.door" src="https:\/\/example.test\/door.png"/);assert.match(projectRendering('@rendering{sound.bell}','extra',renderingResources(extra)),/<audio controls/);
 assert.match(projectRendering('@rendering{not.registered}','body'),/未登记/);
});
test('free and omitted action categories keep exact labels and submit only action text; mapped heart renders',async()=>{
 configureRenderingResources(extra);const raw=fixture('临时起意随口问问|我打开门。|看清屋内\n我坐下等一会儿。\n我敲敲门。|等人回应');const snapshot=raw,v=inspectMatrix(raw);assert.equal(raw,snapshot);assert.equal(v.actions.error,undefined);assert.deepEqual(v.actions.value.map(x=>x.type),['临时起意随口问问','','']);assert.match(v.body.value,/<img /);
 const w=new Window(),root=w.document.createElement('div');w.document.body.append(root);const calls=[];mountActionChoice(w.document,root,{rows:v.actions.value,onChoose:t=>calls.push(t)});assert.equal(root.querySelectorAll('.tisya-action-type').length,1);root.querySelectorAll('.action')[1].click();await tick();assert.deepEqual(calls,['我坐下等一会儿。']);
 const host=w.document.createElement('div');w.document.body.append(host);mountHeartBlock(w.document,host,{status:'有内容',items:[{type:'输入评价',mood:'@rendering{emotion.好奇}',text:'看看门后吧。'}]});await tick();assert.equal(host.querySelector('img')?.alt,'好奇');assert.match(host.querySelector('img')?.src,/assets\/emotions\/2.png/);
 configureRenderingResources([]);await w.happyDOM.abort();
});

test('heart mounting resolves a plain custom name through the same bound-media service',async()=>{
 const calls=[];configureRenderingMedia({rendering(id,slot){calls.push([id,slot]);return {id:'custom-happy',name:'自定义开心',kind:'image',slot,url:'https://example.test/custom-happy.png',use:'sticker',frame:{aspectRatio:'1 / 1'}};}});
 const w=new Window(),host=w.document.createElement('div');w.document.body.append(host);
 try{
  mountHeartBlock(w.document,host,{status:'有内容',items:[{type:'输入评价',mood:'自定义开心',text:'保留这条心声。'}]});await tick();
  assert.deepEqual(calls,[['自定义开心','anchor']]);assert.equal(host.querySelector('img')?.alt,'自定义开心');assert.equal(host.querySelector('img')?.src,'https://example.test/custom-happy.png');assert.match(host.textContent,/保留这条心声/);
 }finally{configureRenderingMedia(null);await w.happyDOM.abort();}
});

test('N02 visibly distinguishes and injects the user address for every person choice',()=>{
 const group=PREFERENCE_GROUPS.find(row=>row.id==='N02'),expected={
  'N02-A':['user＝姓名／他／她／它','{{user}}的旁白称谓=档案姓名|[他|她|它]'],
  'N02-B':['user＝我','{{user}}的旁白称谓=[我]'],
  'N02-C':['user＝你','{{user}}的旁白称谓=[你]'],
  'N02-D':['焦点人物＝我，user＝你','当前焦点对手戏人物的旁白自称=[我]，{{user}}的旁白称谓=[你]']
 };
 for(const option of group.options){
  const [label,effect]=expected[option.id];assert(option.label.includes(label));assert(option.effect.includes(effect));
  const entries=clone(baseline.prompts),config={tags:{},prompts:{},story:{userName:'阿青',play:{choices:{N02:option.id}}}};applyPreferences(entries,config);
  assert(entries.find(row=>row.identifier==='tisya_pref_narrative').content.includes(effect),option.id);
 }
});

test('existing preference forms own scope scales and boundaries in the read-only active material',()=>{
 const state={tables:{T_PREF_SCOPES:{p1:{values:{pref_id:'public-p1',name:'克制互动',compiled_directive:'用动作而不是解释表达靠近。',enabled:true,contrib_id:'tisya.preference-editor/1',user_selected_score:3,ai_estimated_score:1,expected_density:.6,desired_frequency_weight:2,freshness_need:'避免连续同构',must_ban_boundary:'禁止替用户决定',evidence_quote:'只留在证据里的原话',confirmation_state:'用户明确'}}},T_PREF_SCOPE_TARGETS:{s1:{values:{pref_ref:'public-p1',scope_level:'本轮',inheritance_status:'override',effective_explanation:'本轮明确修订优先'}}},T_PREF_CONTENT_SCALES:{c1:{values:{pref_ref:'public-p1',axis_name:'亲密浓度',axis_left:'克制',axis_right:'直白',target_min:2,target_max:4,current_est:2}}}}};
 const rows=preferenceTextRows(state),forms=preferenceFormValues(state),before=structuredClone(state),config={story:{userName:'阿青'}},text=userPreferenceMaterial(config,rows,forms);
 assert.match(text,/用户偏好：克制互动/);assert.match(text,/作用域：层级=本轮；继承=override/);assert.match(text,/内容尺：维度=亲密浓度；左端=克制；右端=直白；目标下限=2；目标上限=4/);assert.match(text,/用户亲选=3；AI估计=1/);assert.match(text,/必须／禁止=禁止替用户决定/);assert(!text.includes('只留在证据里的原话'));assert.deepEqual(state,before);
 const compiled=compilePrompts(baseline,{tags:{},prompts:{},story:{userName:'阿青',play:{choices:{}}}},{tisya_preference_texts:JSON.stringify(rows),tisya_preference_form_values:JSON.stringify(forms)}),wish=compiled.prompts.find(row=>row.identifier==='tisya_contractor_wish').content,guide=compiled.prompts.find(row=>row.identifier==='tisya_creative_guide').content;
 assert(wish.includes('作用域：层级=本轮'));assert(wish.includes('内容尺：维度=亲密浓度'));assert.match(guide,/@PREF.DEPTH := 有\[USER.PREFERENCES\]才按其有效项执行；新增或修订长期偏好=>@PROPOSALS。/);assert.doesNotMatch(guide,/作用域:=|内容尺:=|喜恶尺:=|选择:=先按权限/);
});

test('corpus uses one public contract with no item aliases or insertion markers, and explicit empty closes the corpus',()=>{
 const compile=choices=>compilePrompts(baseline,{tags:{},prompts:{},story:{userName:'阿青',play:{choices}}},{}).prompts.find(row=>row.identifier==='tisya_kb_techniques').content;
 const full=compile({});assert(full.includes('@KB.USE := 全库可读、按需选用'));assert(!/@KB_GATE|{{tisya_kb_techniques|古艳器物与场面|自然口语短句/.test(full));assert(!/^@(?:TECH|CORP|LIT|M0)[^\s:=]*\s*:=/m.test(full));assert(full.includes('让差异落在实际接触上'));
 const empty=compile({TECH:[],CORP:[],LIT:[],MOTIF:[]});assert(!empty.includes('让差异落在实际接触上'));assert(!empty.includes('私密关系揭开白日面具'));assert(!empty.includes('语义双关'));assert(!empty.includes('{{tisya_kb_techniques'));
 const one=compile({TECH:['TECH-01'],CORP:[],LIT:[],MOTIF:[]});assert(one.includes('让差异落在实际接触上'));assert(!one.includes('羞耻与顾忌把触觉放大'));assert(!one.includes('{{tisya_kb_techniques'));
});

test('pending user preferences cannot become active through enabled or global-story merge',()=>{
 const state={tables:{T_PREF_SCOPES:{}}},preferenceRecord=values=>({values});
 state.tables.T_PREF_SCOPES.pending=preferenceRecord({pref_id:'pending',name:'待定偏好',compiled_directive:'候选偏好不得提前生效',enabled:true,confirmation_state:'用户确认候选',contrib_id:'tisya.preference-editor/1'});
 state.tables.T_PREF_SCOPES.confirmed=preferenceRecord({pref_id:'confirmed',name:'已确认偏好',compiled_directive:'已确认偏好可以生效',enabled:true,confirmation_state:'用户明确',contrib_id:'tisya.preference-editor/1'});
 const rows=preferenceTextRows(state),forms=preferenceFormValues(state),text=userPreferenceMaterial({story:{userName:'阿青'}},rows,forms);
 assert.equal(rows['USER:"pending"'].enabled,false);assert.equal(rows['USER:"confirmed"'].enabled,true);assert(!text.includes('候选偏好不得提前生效'));assert(text.includes('已确认偏好可以生效'));
});

test('the translation trigger uses the selected narration language and supports the single-language lock',()=>{
 const config={tags:{},prompts:{},story:{userName:'阿青',play:{choices:{N11:'N11-A'},parameters:{main_language:'繁體中文'}}}};
 const text=()=>compilePrompts(baseline,config,{}).prompts.map(row=>row.content).join('\n');
 const bilingual=text();assert(bilingual.includes('MAIN:=全文使用地道繁體中文'));assert.equal(bilingual.split('=> 先写原语，紧接下一段使用 @BODY.BLOCK.TRANSLATION').length-1,1);assert.doesNotMatch(bilingual,/◆|行内译注|\{\{main_language\}\}/);
 config.story.play.choices.N11='N11-B';assert.doesNotMatch(text(),/=>.*@BODY\.BLOCK\.TRANSLATION/);
});

test('default and explicit half-play keep a long dialogue active without changing other modes or an edited directive',()=>{
 const narrative=(choices={},playDefaults={})=>compilePrompts(baseline,{tags:{},prompts:{},playDefaults,
  story:{userName:'苏荷',play:{choices,parameters:{min_length:2800,max_length:3200}}}},{}).prompts.find(p=>p.identifier==='tisya_pref_narrative').content;
 const act='ACT:=续接上轮<body>，写入@U本轮言行；让苏荷按脾性随局势接话、反问、过招，长场别只在开头出声；不改原意，不代作承诺、表态、泄密、亲密同意或重大决定，@U明示优先;';
 for(const c of [{},{N04:'N04-A'}]){
  const s=narrative(c);assert.deepEqual(s.split('\n').filter(row=>row.startsWith('ACT:=')),[act]);
  assert.match(s,/MIND:=.*留白给@U/);assert.match(s,/STOP:=.*发生前停笔/);
 }
 for(const [N04,expected]of [['N04-B','完整代演'],['N04-C','仅将@U本轮已提供'],['N04-D','只写对手与环境的回应及后果，不复述、扩写、代写主控']]){
  const s=narrative({N04});assert(s.includes(expected));assert(!s.includes('长场别只在开头出声'));
 }
 const key=preferenceTextKey('N04','N04-A'),s=narrative({N04:'N04-A'},{textOverrides:{[key]:{
  id:'custom-edit',group:'N04',selection:'"N04-A"',text:'仅保留手写规则',enabled:true}}});
 assert.match(s,/仅保留手写规则/);assert(!s.includes('长场别只在开头出声'));
});

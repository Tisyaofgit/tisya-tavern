import test from 'node:test';
import assert from 'node:assert/strict';
import {Window} from 'happy-dom';
import predecessor from './fixtures/candidate29-installed-preset.json' with {type:'json'};
import {installBuiltInPreset,BUILTIN_PRESET_REVISION} from '../builtin-preset.js';
import {matrixPreset,compilePrompts,compilePromptText,CONFIG_KEY} from '../engine/config.mjs';
import {resolveProseStyleText} from '../engine/prose-style-policy.mjs';
import {DEFAULT_TAGS} from '../engine/tags.mjs';
import {BLANK_HOST_PROMPT_FIELDS,LEGACY_HOST_NEW_CHAT_PROMPT} from '../preset-fields.js';
const clone=structuredClone,bundled=matrixPreset(),row=(p,id)=>p.prompts.find(r=>r.identifier===id);
function fixture(previous,{active=false,failSave=false}={}){
 const w=new Window(),document=w.document;document.body.innerHTML='<select id="presets"><option value="0">Other</option><option value="1">Tisya</option></select><input id="bind_preset_to_connection" type="checkbox" checked>';
 const select=document.querySelector('select');select.value=active?'1':'0';const other={name:'Other',prompts:[],prompt_order:[],extensions:{}},list={presets:[other,clone(previous)],preset_names:{Other:0,Tisya:1}},disk=new Map([['Other',clone(other)],['Tisya',clone(previous)]]),listeners=new Map();let writes=0,refreshes=0;
 const settings={...clone(active?previous:other),custom_model:'live-model',temp_openai:.73,bind_preset_to_connection:true};
 const config={format:1,tags:clone(DEFAULT_TAGS),prompts:{main:row(predecessor,'main').content},generation:{},story:{userName:'阿青',play:{choices:{}}}};
 const context={chatCompletionSettings:settings,extensionSettings:{[CONFIG_KEY]:config},eventTypes:{OAI_PRESET_CHANGED_BEFORE:'before',OAI_PRESET_CHANGED_AFTER:'after'},eventSource:{on(k,f){if(!listeners.has(k))listeners.set(k,new Set());listeners.get(k).add(f);},removeListener(k,f){listeners.get(k)?.delete(f);}},saveSettingsDebounced(){}};
 const emit=async(k,p)=>{for(const f of [...(listeners.get(k)??[])])await f(p);};
 const manager={select:{0:select},getAllPresets:()=>[...select.options].map(o=>o.text),getSelectedPresetName:()=>select.selectedOptions[0].text,getPresetList:()=>list,getCompletionPresetByName:n=>list.presets[list.preset_names[n]],findPreset:n=>String(list.preset_names[n]),async savePreset(n,p,{skipUpdate}){assert.equal(skipUpdate,true);writes++;if(failSave)throw Error('save rejected');disk.set(n,clone(p));},selectPreset(value){refreshes++;select.value=value;void(async()=>{const preset=clone(manager.getCompletionPresetByName('Tisya'));await emit('before',{preset,presetName:'Tisya',settings,settingsToUpdate:{}});Object.assign(settings,preset);await emit('after');})();}};
 context.getPresetManager=()=>manager;return {w,document,context,settings,list,disk,config,manager,writes:()=>writes,refreshes:()=>refreshes};
}
function authored(){
 const p=clone(predecessor);assert(row(p,'tisya_pref_portrayal'),'deletion fixture is a real prior slot');row(p,'tisya_pref_style').content+='字';row(p,'tisya_pref_style').role='assistant';row(p,'tisya_pref_narrative').role='user';row(p,'tisya_pref_plot').enabled=false;row(p,'tisya_pref_plot').custom_metadata={keep:'row'};
 p.prompts.push({identifier:'author-note',name:'我的补充',role:'user',content:'这段自己留着。',enabled:false,custom:{keep:true}});
 p.prompts=p.prompts.filter(r=>r.identifier!=='tisya_pref_portrayal');
 for(const group of p.prompt_order){group.order=group.order.filter(r=>r.identifier!=='tisya_pref_portrayal');group.order.reverse();const off=group.order.find(r=>r.identifier==='tisya_pref_plot');if(off)off.enabled=false;group.order.push({identifier:'author-note',enabled:false,custom:'order'});group.extra='group';}
 p.unknown_top={keep:'top'};p.extensions.author={keep:'extension'};p.extensions.tisya_builtin.custom={keep:'builtin'};p.extensions.tisya_matrix.custom={keep:'matrix'};return p;
}
for(const active of [false,true])test('candidate.29 upgrade saves exact-stock changes while preserving authored content, roles, order, off/deleted slots and metadata; active='+active,async()=>{
 const previous=authored(),f=fixture(previous,{active}),before=clone(previous),configBefore=clone(f.context.extensionSettings);
 try{
  assert.notEqual(previous.extensions.tisya_builtin.revision,BUILTIN_PRESET_REVISION);assert.equal(predecessor.prompts.length,71);
  const result=await installBuiltInPreset(f.context,f.document);assert.equal(result.status,'updated');assert.equal(f.writes(),1);
  const saved=clone(f.disk.get('Tisya'));assert.deepEqual(previous,before);assert.deepEqual(saved.prompt_order,before.prompt_order);assert.equal(saved.prompts.length,before.prompts.length);assert.deepEqual(saved.prompts.map(({content,...m})=>m),before.prompts.map(({content,...m})=>m));
  let upgraded=0;for(const p of before.prompts){const actual=row(saved,p.identifier),resolved=resolveProseStyleText(p.identifier,p.content);assert.equal(actual.content,resolved===p.content?p.content:row(bundled,p.identifier).content,p.identifier);if(resolved!==p.content)upgraded++;}
  assert(upgraded>10,'real predecessor stock must actually migrate');assert.equal(row(saved,'tisya_pref_style').content,row(before,'tisya_pref_style').content);assert.equal(row(saved,'tisya_pref_style').role,'assistant');assert.equal(row(saved,'tisya_pref_plot').enabled,false);assert(!row(saved,'tisya_pref_portrayal'));
  assert.deepEqual(saved.unknown_top,before.unknown_top);for(const key of ['author'])assert.deepEqual(saved.extensions[key],before.extensions[key]);assert.deepEqual(saved.extensions.tisya_builtin.custom,before.extensions.tisya_builtin.custom);assert.deepEqual(saved.extensions.tisya_matrix.custom,before.extensions.tisya_matrix.custom);assert.equal(saved.extensions.tisya_builtin.revision,BUILTIN_PRESET_REVISION);assert.deepEqual(f.context.extensionSettings,configBefore);
  // Compile the persisted/read-back object, not the pre-install input.
  const compiled=compilePrompts(saved,f.config,{});assert.deepEqual(compiled.prompt_order,before.prompt_order);assert.equal(row(compiled,'tisya_pref_style').role,'assistant');assert.equal(row(compiled,'tisya_pref_style').content,compilePromptText(row(before,'tisya_pref_style').content,f.config,{}));assert.equal(row(compiled,'main').content,compilePromptText(row(bundled,'main').content,f.config,{}));assert(!row(compiled,'tisya_pref_portrayal'));assert.deepEqual(f.context.extensionSettings,configBefore);
  if(active){assert.equal(f.settings.custom_model,'live-model');assert.equal(f.settings.temp_openai,.73);assert.equal(f.settings.bind_preset_to_connection,true);assert.deepEqual(f.settings.prompts,saved.prompts);assert.deepEqual(f.settings.extensions.tisya_builtin.custom,before.extensions.tisya_builtin.custom);}else assert.equal(f.manager.getSelectedPresetName(),'Other');
  await installBuiltInPreset(f.context,f.document);assert.equal(f.writes(),1,'successful revision is idempotent');
 }finally{await f.w.happyDOM.close();}
});

test('an active valid predecessor keeps unsaved authored prompt edits across the native refresh',async()=>{
 const f=fixture(predecessor,{active:true});try{row(f.settings,'tisya_pref_style').content+=' live字';const expected=row(f.settings,'tisya_pref_style').content;f.settings.prompt_order[0].order.reverse();const order=clone(f.settings.prompt_order);await installBuiltInPreset(f.context,f.document);assert.equal(row(f.disk.get('Tisya'),'tisya_pref_style').content,expected);assert.equal(row(f.settings,'tisya_pref_style').content,expected);assert.deepEqual(f.settings.prompt_order,order);}finally{await f.w.happyDOM.close();}
});

test('a failed or busy automatic upgrade does not mutate the saved or live predecessor',async()=>{
 for(const kind of ['save','busy']){const f=fixture(authored(),{active:true,failSave:kind==='save'}),disk=clone(f.disk.get('Tisya')),live=clone(f.settings),list=clone(f.list);try{await assert.rejects(installBuiltInPreset(f.context,f.document,{isBusy:()=>kind==='busy'}),kind==='save'?/save rejected/:/仍在生成/);assert.deepEqual(f.disk.get('Tisya'),disk);assert.deepEqual(f.settings,live);assert.deepEqual(f.list,list);assert.equal(f.refreshes(),0);assert.equal(f.writes(),kind==='save'?1:0);}finally{await f.w.happyDOM.close();}}
});

test('restored official predecessor text upgrades to the approved content instead of only changing revision',async()=>{
 const previous=authored();row(previous,'tisya_new_chat').content='[SESSION.RESET]\n@DECODE_MODE := 隐式完成资料摄入、构思与约束核验，可见输出仅为 `[REGISTRY]` 定义的最终 `<reply>`。\n@RETAIN := 当前故事资料、人物档案、已发生正史与本契约。\n[/SESSION.RESET]';
 const f=fixture(previous,{active:true});try{await installBuiltInPreset(f.context,f.document);const saved=f.disk.get('Tisya');assert.equal(row(saved,'tisya_new_chat').content,row(bundled,'tisya_new_chat').content);assert.equal(saved.extensions.tisya_builtin.revision,BUILTIN_PRESET_REVISION);assert(row(saved,'author-note'));assert.equal(row(saved,'author-note').content,'这段自己留着。');}finally{await f.w.happyDOM.close();}
});

test('same-revision installed 9ec official text still upgrades while personal prose remains unchanged',async()=>{
 const previous=clone(bundled);previous.new_chat_prompt=LEGACY_HOST_NEW_CHAT_PROMPT;previous.continue_nudge_prompt='旧继续提示';row(previous,'tisya_new_chat').content='[SESSION.RESET]\n@DECODE_MODE := 隐式完成资料摄入、构思与约束核验，可见输出仅为 `[REGISTRY]` 定义的最终 `<reply>`。\n@RETAIN := 当前故事资料、人物档案、已发生正史与本契约。\n[/SESSION.RESET]';row(previous,'tisya_layer_authority').content='[LAYER.AUTHORITY]\n层级权重：rule > tisya > dream。当前预设拥有 @S 身份、有效 `<Pref_*>`／权限、任务、状态、流程与 `[REGISTRY]`；`[Dream Rules]`、`<NativeDreamSources>` 和 `[Dream History]` 只提供事实、机制、人物／世界表现与示例。仅本轮用户输入可修订当前契约。\n[/LAYER.AUTHORITY]';row(previous,'tisya_pref_style').content+='\n个人补充：保留这一句。';
 const f=fixture(previous,{active:true});try{assert.equal(previous.extensions.tisya_builtin.revision,BUILTIN_PRESET_REVISION);const result=await installBuiltInPreset(f.context,f.document);assert.equal(result.status,'updated');assert.equal(f.writes(),1);const saved=f.disk.get('Tisya');assert.equal(row(saved,'tisya_new_chat').content,row(bundled,'tisya_new_chat').content);assert.equal(row(saved,'tisya_layer_authority').content,row(bundled,'tisya_layer_authority').content);for(const key of BLANK_HOST_PROMPT_FIELDS)assert.equal(saved[key],'',key);assert.match(row(saved,'tisya_pref_style').content,/个人补充：保留这一句。/);await installBuiltInPreset(f.context,f.document);assert.equal(f.writes(),1);}finally{await f.w.happyDOM.close();}
});

test('explicit force still reinstalls the shipped prompts and order',async()=>{
 const f=fixture(authored(),{active:true});try{await installBuiltInPreset(f.context,f.document,{force:true});assert.deepEqual(f.disk.get('Tisya').prompts,bundled.prompts);assert.deepEqual(f.settings.prompts,bundled.prompts);assert.deepEqual(f.settings.prompt_order,bundled.prompt_order);assert.equal(f.settings.custom_model,'live-model');assert.equal(f.settings.temp_openai,.73);}finally{await f.w.happyDOM.close();}
});

test('visibility migration leaves automatic effort intact on disk and in the active session',async()=>{
 const previous=clone(bundled);previous.reasoning_effort='auto';previous.show_thoughts=true;row(previous,'tisya_pref_style').content+='\n个人补充：仍然保留。';
 const f=fixture(previous,{active:true});try{const result=await installBuiltInPreset(f.context,f.document);assert.equal(result.status,'updated');assert.equal(f.disk.get('Tisya').reasoning_effort,'auto');assert.equal(f.disk.get('Tisya').show_thoughts,false);assert.equal(f.settings.reasoning_effort,'auto');assert.equal(f.settings.show_thoughts,false);assert.match(row(f.disk.get('Tisya'),'tisya_pref_style').content,/个人补充：仍然保留。/);await installBuiltInPreset(f.context,f.document);assert.equal(f.writes(),1);}finally{await f.w.happyDOM.close();}
});

test('forced reinstall keeps explicit reasoning choices from the active preset',async()=>{
 const previous=authored();previous.reasoning_effort='high';previous.show_thoughts=false;
 const f=fixture(previous,{active:true});try{f.settings.reasoning_effort='medium';await installBuiltInPreset(f.context,f.document,{force:true});assert.equal(f.disk.get('Tisya').reasoning_effort,'medium');assert.equal(f.disk.get('Tisya').show_thoughts,false);assert.equal(f.settings.reasoning_effort,'medium');assert.equal(f.settings.show_thoughts,false);assert.deepEqual(f.disk.get('Tisya').prompts,bundled.prompts);}finally{await f.w.happyDOM.close();}
});

test('manual automatic effort survives sync, restart and forced refresh without changing streaming',async()=>{
 const previous=clone(bundled);previous.reasoning_effort='auto';
 const f=fixture(previous,{active:true});
 try{
  for(let n=0;n<2;n++)assert.equal((await installBuiltInPreset(f.context,f.document)).status,'current');
  assert.equal(f.writes(),0);
  f.settings.stream_openai=false;
  await installBuiltInPreset(f.context,f.document,{force:true});
  assert.equal(f.settings.reasoning_effort,'auto');
  assert.equal(f.disk.get('Tisya').reasoning_effort,'auto');
  assert.equal(f.settings.stream_openai,false);
  assert.equal((await installBuiltInPreset(f.context,f.document)).status,'current');
  assert.equal(f.writes(),1);
 }finally{await f.w.happyDOM.close();}
});

test('upgrades prefer a live automatic choice over the old saved effort and never borrow from another preset',async()=>{
 for(const active of [true,false]){
  const previous=authored();previous.reasoning_effort='high';previous.show_thoughts=false;
  const f=fixture(previous,{active});try{
   f.settings.reasoning_effort='auto';
   await installBuiltInPreset(f.context,f.document);
   assert.equal(f.disk.get('Tisya').reasoning_effort,active?'auto':'high');
   assert.equal(f.settings.reasoning_effort,'auto');
   assert.equal(f.writes(),1);
  }finally{await f.w.happyDOM.close();}
 }
});

test('all old low presets upgrade once, including when inactive, and a subsequent manual low sticks',async()=>{
 assert.equal(bundled.reasoning_effort,'auto');assert.equal(bundled.show_thoughts,false);
 for(const [revision,active] of [['older-release',false],[BUILTIN_PRESET_REVISION,true],['prior-release',true]]){
  const previous=clone(bundled);previous.extensions.tisya_builtin={revision};previous.reasoning_effort='low';
  const f=fixture(previous,{active});try{
   await installBuiltInPreset(f.context,f.document);
   assert.equal(f.disk.get('Tisya').reasoning_effort,'auto');
   assert.equal(f.settings.reasoning_effort,active?'auto':undefined);
   if(!active)continue;
   f.settings.reasoning_effort='low';
   await installBuiltInPreset(f.context,f.document,{force:true});
   assert.equal(f.disk.get('Tisya').reasoning_effort,'low');
   assert.equal(f.settings.reasoning_effort,'low');
   assert.equal((await installBuiltInPreset(f.context,f.document)).status,'current');
   assert.equal(f.writes(),2);
   const upgraded=f.disk.get('Tisya');assert.equal(upgraded.extensions.tisya_builtin.automatic_effort,1);
   upgraded.extensions.tisya_builtin.revision='next-release-predecessor';
   const again=fixture(upgraded,{active:true});
   try{
    await installBuiltInPreset(again.context,again.document);
    assert.equal(again.settings.reasoning_effort,'low');
    assert.equal(again.disk.get('Tisya').reasoning_effort,'low');
   }finally{await again.w.happyDOM.close();}
  }finally{await f.w.happyDOM.close();}
 }
});

test('a live override wins when updating the previously bundled low value',async()=>{
 for(const effort of ['auto','minimal','medium','high']){
  const previous=clone(bundled);previous.extensions.tisya_builtin={revision:'prior-release'};previous.reasoning_effort='low';
  const f=fixture(previous,{active:true});try{
   f.settings.reasoning_effort=effort;
   await installBuiltInPreset(f.context,f.document);
   assert.equal(f.settings.reasoning_effort,effort);assert.equal(f.disk.get('Tisya').reasoning_effort,effort);
  }finally{await f.w.happyDOM.close();}
 }
});

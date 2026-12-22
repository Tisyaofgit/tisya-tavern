import {renderUserPreferences} from './user-preferences-ui.mjs';
import {renderPreferenceText} from './preference-text-ui.mjs';
import {preferenceStyles} from './preference-styles.mjs';
import {PREFERENCE_GROUPS,defaultPreferenceSelection,effectivePreferences,preferenceOptions,preferenceTextKey} from './preferences.mjs';
import {storyAvatar} from './identity.mjs';
import {renderingResources,RESOURCE_SLOTS} from '../rendering-resources.js';
import {renderMediaAtlas} from '../media-atlas-ui.js';
import {legacyMediaResources} from './legacy-migration.mjs';
import {renderMediaSourceManager} from './media-manager-ui.mjs';

export function renderPreferences(document,body,{config,changed,button,navigationButton=button,field,input,el,onIdentity,historyLimit,editor,download,assistant,openReviewPreferences,proposalReview=null,proposalRedraw=null,viewState={},onStyleRules}){
 const option=(label,value)=>{const n=el('option',label);n.value=value;return n;};
 let scope=viewState.scope??'story',category=viewState.category??'all',status=viewState.status??'all';const refreshers=new Map(),initial=structuredClone(config);
 body.classList.add('tisya-preferences');const style=el('style');style.textContent=preferenceStyles;body.append(style);
 const scopes=el('select');scopes.setAttribute('aria-label','偏好范围');
 for(const [id,label]of [['story','当前故事'],['global','所有故事默认']])scopes.append(option(label,id));scopes.value=scope;
 const toolbar=el('div');toolbar.className='tisya-preference-toolbar';
 const area=el('div'),proposalTarget=el('div'),search=input(viewState.search??'',()=>filter());proposalTarget.className='tisya-preference-review-host';area.className='tisya-preference-settings-stack';search.setAttribute('aria-label','搜索偏好');search.placeholder='搜索名称、当前规则或正文片段';
 toolbar.append(field('应用范围',scopes),field('搜索偏好',search));
 const categoryNav=el('nav');categoryNav.className='tisya-preference-category-nav';categoryNav.setAttribute('aria-label','偏好分类');
 const filters=el('div');filters.className='tisya-preference-status-filters';filters.setAttribute('aria-label','偏好状态筛选');
 body.append(proposalTarget,toolbar,categoryNav,filters,area);
 const owner=()=>scope==='global'?(config.playDefaults??={choices:{},parameters:{}}):(config.story.play??={choices:{},parameters:{}});
 const chosen=()=>scope==='global'?config.playDefaults??{}:effectivePreferences(config);
 const initialChosen=()=>scope==='global'?initial.playDefaults??{}:effectivePreferences(initial);
 const set=(id,value)=>{const target=owner();target.choices??={};target.choices[id]=value;changed();};
 const groupRecords=(source,id)=>Object.fromEntries(Object.entries(source??{}).filter(([,row])=>row.group===id));
 function isModified(group){
  if(JSON.stringify(chosen().choices?.[group.id]??null)!==JSON.stringify(initialChosen().choices?.[group.id]??null))return true;
  if(scope==='global')return JSON.stringify(groupRecords(config.playDefaults?.textOverrides,group.id))!==JSON.stringify(groupRecords(initial.playDefaults?.textOverrides,group.id));
  return JSON.stringify(groupRecords(editor?.rows,group.id))!==JSON.stringify(groupRecords(editor?.before,group.id));
 }
 const openState=()=>Object.fromEntries([...body.querySelectorAll('details[data-preference-section],details[data-preference-text],details[data-preference-group]')].map(n=>[n.dataset.preferenceSection??n.dataset.preferenceText??n.dataset.preferenceGroup,n.open]));
 function restoreOpen(state){for(const n of body.querySelectorAll('details[data-preference-section],details[data-preference-text],details[data-preference-group]')){const key=n.dataset.preferenceSection??n.dataset.preferenceText??n.dataset.preferenceGroup;if(Object.hasOwn(state,key))n.open=state[key];}}
 function addCustom(group,name=group.label+' · 自定义',text=''){const id=crypto.randomUUID(),selection=group.multiple?['custom:'+id]:'custom:'+id;const records=scope==='story'?editor.rows:((config.playDefaults??={}).textOverrides??={});records[preferenceTextKey(group.id,selection)]={id,group:group.id,selection:JSON.stringify(selection),kind:'custom',name,text,enabled:true};set(group.id,selection);const box=area.querySelector('[data-preference-group="'+group.id+'"]');if(box)box.open=true;refreshers.get(group.id)?.(true);filter();}
 function selectionText(group){
  const value=chosen().choices?.[group.id],resolved=value==null?defaultPreferenceSelection(group):value,ids=Array.isArray(resolved)?resolved:[resolved],labels=preferenceOptions(group,config,scope==='story'?editor?.rows:{}).filter(choice=>ids.includes(choice.id)).map(choice=>choice.label.replace(/\s*\([^()]*(?:\([^)]*\)[^()]*)*\)\s*$/u,''));
  if(!labels.length)return value==null?'沿用当前预设':'未启用';return (value==null&&scope==='story'?'默认继承 · ':'')+labels.join('、');
 }
 function mountGroup(group){
  const box=el('details');box.className='tisya-preference-group';box.dataset.preferenceGroup=group.id;if(group.id==='S09-Blocks')box.dataset.preferenceKeywords='角色 对白 对话 情绪 心声 格式 署名';if(group.id==='S08-MindVoice')box.dataset.preferenceKeywords='心声 内心 独白 第一人称';if(['S08-Dial','S08-Look','S08-Mind','S08-MindVoice'].includes(group.id))box.dataset.preferenceKeywords=(box.dataset.preferenceKeywords??'')+' 描写占比';
  const summary=el('summary'),title=el('span',group.label,'tisya-preference-group-title'),modified=el('span','已修改','tisya-preference-modified'),id=el('span',group.id,'tisya-preference-group-id'),chevron=el('span','⌄','tisya-preference-chevron'),excerpt=el('span',null,'tisya-preference-group-summary');summary.append(title,modified,id,chevron);box.append(summary,excerpt);
  const picker=el('div'),tools=el('div'),textHost=el('div');picker.className='tisya-preference-picker';tools.className='tisya-preference-actions';textHost.className='tisya-preference-text';box.append(picker,tools,textHost);
  let note,checks=[];
  const choose=value=>{set(group.id,value);refresh();filter();};
  function options(){
   picker.replaceChildren();checks=[];picker.setAttribute('role','group');picker.setAttribute('aria-label',group.label+' · 可选规则');
   if(!group.multiple){
    for(const choice of [{id:'',label:'使用本组默认'},...preferenceOptions(group,config,scope==='story'?editor?.rows:{})]){const check=el('input');check.type='radio';check.name='tisya-preference-'+scope+'-'+group.id;check.value=choice.id;check.setAttribute('aria-label',choice.id?choice.label:group.label+' · 使用本组默认');checks.push(check);check.onchange=()=>choose(check.value||null);const row=field(choice.label,check);row.classList.add('tisya-check-row','tisya-preference-choice');row.prepend(check);picker.append(row);}
   }else{
    note=el('small');picker.append(note);
    for(const choice of preferenceOptions(group,config,scope==='story'?editor?.rows:{})){const check=el('input');check.type='checkbox';check.value=choice.id;check.setAttribute('aria-label',choice.label);checks.push(check);check.onchange=()=>choose(checks.filter(n=>n.checked).map(n=>n.value));const row=field(choice.label,check);row.classList.add('tisya-check-row','tisya-preference-choice');row.prepend(check);picker.append(row);}
   }
  }
  if(group.multiple)tools.append(button('使用本组默认',()=>choose(null)),button('关闭本组',()=>choose([])));
  const inherit=button('恢复默认继承',()=>{delete config.story.play.choices[group.id];changed();refresh();filter();});if(scope==='story')tools.append(inherit);
  function refresh(rebuildOptions=false){
   if(rebuildOptions)options();const value=chosen().choices?.[group.id];excerpt.textContent=selectionText(group);modified.hidden=!isModified(group);
   if(group.multiple){note.textContent=value==null?'默认继承':'已选 '+(Array.isArray(value)?value.length:0)+' 项';for(const check of checks)check.checked=Array.isArray(value)&&value.includes(check.value);}else for(const check of checks)check.checked=check.value===(value??'');
   inherit.disabled=!Object.hasOwn(config.story.play?.choices??{},group.id);
   const opened=Object.fromEntries([...textHost.querySelectorAll('details')].map((n,i)=>[i,n.open]));textHost.replaceChildren();
   if(editor)try{renderPreferenceText(document,textHost,{group,scope,config,editor,changed:()=>{changed();refreshSummary();},button,input,field,el,onCopy:addCustom,onNew:()=>addCustom(group),assistant});}catch(error){const warning=el('p',error.message+'；本组原文编辑暂不可用。');warning.setAttribute('role','alert');textHost.append(warning);}
   [...textHost.querySelectorAll('details')].forEach((n,i)=>{if(Object.hasOwn(opened,i))n.open=opened[i];});
  }
  function refreshSummary(){excerpt.textContent=selectionText(group);modified.hidden=!isModified(group);}
  options();refresh();refreshers.set(group.id,refresh);return box;
 }
 function draw(){
  const opened=openState(),scroll=body.closest('.tisya-matrix-content'),top=scroll?.scrollTop;
  area.replaceChildren();refreshers.clear();const value=chosen(),sections=new Map(),avatar=storyAvatar(config),binding=avatar.binding;
  const summary=el('details');summary.dataset.avatarSummary='';summary.dataset.preferenceSection='avatar';summary.append(el('summary','主控化身 · '+(binding?config.story.userName||'已绑定':avatar.mode==='ensemble'?'无主控群像':'未绑定')));if(binding)summary.append(el('p','当前角色：'+(config.story.userName||'')+' · '+(binding.database?'当前表单 / '+binding.dossierId:binding.book+' / '+binding.uid)));summary.append(navigationButton('用户身份',onIdentity));area.append(summary);
  const params=el('section',null,'tisya-preference-parameters');params.dataset.preferenceSection='parameters';params.append(el('h3','输出与记忆'));
  for(const [id,label,type,fallback]of [['main_language','主语言','text','中文'],['history_messages','历史聊天条数','number',historyLimit?.()??50],['min_length','正文最少字数','number',2000],['max_length','正文最多字数','number',5000],['actions_min','行动最少数量','number',4],['actions_max','行动最多数量','number',6]]){
   const control=input(value.parameters?.[id]??(id==='history_messages'?fallback:''),v=>{const target=owner();target.parameters??={};if(v==='')delete target.parameters[id];else target.parameters[id]=type==='number'?Number(v):v;changed();},{type});control.placeholder=String(fallback);control.setAttribute('aria-label',label);if(type==='number'){control.min='0';control.step='1';}params.append(field(label,control));
  }
  area.append(params);
  for(const group of PREFERENCE_GROUPS){
   if(['W','N01'].includes(group.id))continue;let section=sections.get(group.section);
   if(!section){section=el('section');section.dataset.preferenceCategory=group.section;const heading=el('h3',group.section);heading.className='tisya-preference-category-heading';section.append(heading);sections.set(group.section,section);area.append(section);}
   if(group.id==='S08-Dial'){const heading=el('div');heading.className='tisya-preference-section-note';heading.append(el('h3','描写占比'));section.append(heading);}section.append(mountGroup(group));
  }
  if(editor)renderUserPreferences(document,area,{scope,config,editor,changed,draw,button,input,field,el,assistant,openReviewPreferences,proposalReview,proposalRedraw,proposalTarget,onStyleRules});
  restoreOpen(opened);drawNavigation();filter();if(scroll)scroll.scrollTop=top;
 }
 function drawNavigation(){
  categoryNav.replaceChildren();const names=['all',...new Set(PREFERENCE_GROUPS.filter(g=>!['W','N01'].includes(g.id)).map(g=>g.section))];
  for(const id of names){const count=id==='all'?PREFERENCE_GROUPS.filter(g=>!['W','N01'].includes(g.id)).length:PREFERENCE_GROUPS.filter(g=>g.section===id).length,n=el('button',(id==='all'?'全部偏好':id)+' '+count);n.type='button';n.dataset.preferenceCategoryButton=id;n.setAttribute('aria-pressed',String(category===id));n.onclick=()=>{category=id;drawNavigation();filter();};categoryNav.append(n);}
  filters.replaceChildren();for(const [id,label]of [['all','全部'],['modified','只看已修改']]){const n=el('button',label);n.type='button';n.dataset.preferenceStatus=id;n.setAttribute('aria-pressed',String(status===id));n.onclick=()=>{status=id;drawNavigation();filter();};filters.append(n);}
 }
 function filter(){
  const q=search.value.trim().toLocaleLowerCase();
  for(const box of area.querySelectorAll('[data-preference-group]')){const matchesText=!q||(box.dataset.preferenceKeywords??'').toLocaleLowerCase().includes(q)||box.textContent.toLocaleLowerCase().includes(q)||[...box.querySelectorAll('textarea')].some(n=>n.value.toLocaleLowerCase().includes(q)),matchesStatus=status!=='modified'||isModified(PREFERENCE_GROUPS.find(g=>g.id===box.dataset.preferenceGroup));box.hidden=!matchesText||!matchesStatus||category!=='all'&&box.closest('[data-preference-category]')?.dataset.preferenceCategory!==category;if(q&&!box.hidden)box.open=true;}
  for(const section of area.querySelectorAll('[data-preference-category]'))section.hidden=!!q&&![...section.querySelectorAll('[data-preference-group]')].some(n=>!n.hidden)||category!=='all'&&section.dataset.preferenceCategory!==category;
  for(const n of area.querySelectorAll('[data-avatar-summary],[data-preference-section="parameters"],[data-user-preferences]'))n.hidden=category!=='all'||status==='modified';
 }
 scopes.onchange=()=>{scope=scopes.value;draw();};draw();restoreOpen(viewState.open??{});filter();
 return {state:()=>({scope,search:search.value,category,status,open:openState()})};
}

export function renderResources(document,body,{config,changed,button,field,input,el,mediaAtlas=null,mediaCache=null,audio=null}){
 const localView=mediaAtlas?renderMediaAtlas(document,body,{atlas:mediaAtlas,audio,changed,button,field,input,el}):null;
 const sources=el('details',null,'tisya-media-source-fold');sources.append(el('summary','导入音乐、视频与 Git 素材'));
 if(mediaAtlas&&mediaCache&&audio){
  const host=body.querySelector('.tisya-media-atlas');
  if(host)host.insertBefore(sources,host.querySelector('.tisya-media-atlas-list'));else body.append(sources);
 }
 const sourceView=mediaAtlas&&mediaCache&&audio?renderMediaSourceManager(document,sources,{mediaAtlas,cache:mediaCache,audio,changed,button,field,input,el}):null,legacy=legacyMediaResources(config.resources??[]);
 const external=el('details');external.open=!mediaAtlas;external.append(el('summary','提示词与外链资源'));body.append(external);body=external;
 const list=el('div');body.append(list);
 function draw(){list.replaceChildren();for(const resource of renderingResources(config.resources??[])){const row=el('p',resource.id+' · '+resource.name+' · '+resource.kind+' · '+RESOURCE_SLOTS[resource.slot]);list.append(row);}}
 draw();const initial={id:'',name:'',kind:'audio',slot:'body',url:''},draft={...initial},controls={};
 const isDirty=()=>Object.keys(initial).some(key=>draft[key]!==initial[key]);
 const nextResources=()=>{const resources=[...(config.resources??[]),{...draft}];renderingResources(resources);return resources;};
 for(const [key,label]of [['id','参数 ID'],['name','资源含义'],['url','资源地址']]){const control=input('',value=>draft[key]=value);control.setAttribute('aria-label',label);controls[key]=control;body.append(field(label,control));}
 for(const [key,label,options]of [['kind','资源类型',['audio','video','emotion']],['slot','对应位置',Object.keys(RESOURCE_SLOTS)]]){const control=input(draft[key],value=>draft[key]=value,{options});control.setAttribute('aria-label',label);controls[key]=control;body.append(field(label,control));}
 body.append(button('加入资源列表',()=>{config.resources=nextResources();Object.assign(draft,initial);for(const [key,control]of Object.entries(controls)){control.value=draft[key];control.tisyaRefresh?.();}changed();draw();}));
 return {isDirty:()=>legacy.images.length>0||isDirty()||localView?.isDirty?.()||sourceView?.isDirty?.(),prepareSave:async()=>{if(legacy.images.length&&!mediaAtlas)throw Error('统一媒体服务尚未接入，旧外链图片仍保留');for(const row of legacy.images)await mediaAtlas.importExternal(row);config.resources=legacy.remaining;await localView?.prepareSave?.();await sourceView?.prepareSave?.();return isDirty()?{...config,resources:nextResources()}:config;},discard:()=>{localView?.discard?.();sourceView?.discard?.();},dispose:()=>{localView?.dispose?.();sourceView?.dispose?.();}};
}

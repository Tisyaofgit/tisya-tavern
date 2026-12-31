import {USER_PREFERENCE_GROUP,expandPreferenceText,effectivePreferences} from './preferences.mjs';
import {renderPreferenceAssistant} from './preference-assistant-ui.mjs';
import {compilePrompts} from './config.mjs';
import {materials} from './materials.mjs';
import {Runtime} from './runtime.mjs';
import {createTagRegistry,compileTagProjection,validateExtensionPack,preferenceExtensionPacks} from './tag-system.mjs';
import {normalizeIdentityName as tagKey} from './common.mjs';
import {tagForOwner,publicTagDefinition} from './tag-space.mjs';
import {mainProposalRows} from './main-proposals.mjs';
import {presentMainProposal} from './proposal-presentation.mjs';

export function renderUserPreferences(document,area,{scope,config,editor,changed,draw,button,input,field,el,assistant,openReviewPreferences,proposalReview=null,proposalRedraw=null,proposalTarget=area,onStyleRules}){
 proposalTarget.replaceChildren();
 const own=()=>editor.rows;
 const all=()=>editor.rows;
 for(const [key,row]of Object.entries(config.playDefaults?.textOverrides??{}))if(!own()[key])own()[key]={...row,scope_type:row.scope_type??'global'};
 for(const pack of config.tagExtensionPacks??[])if(!Object.values(own()).some(r=>r.owner_type==='extension_pack'&&r.tag_config_json===JSON.stringify(pack))){const id=crypto.randomUUID();own()['USER:'+JSON.stringify(id)]={id,group:'USER',selection:JSON.stringify(id),kind:'user',name:pack.manifest?.name??'迁移扩展包',text:'',evidence_quote:'',enabled:pack.enabled!==false,owner_type:'extension_pack',scope_type:'global',tag_config_json:JSON.stringify(pack)};}
 const panel=el('details');panel.dataset.userPreferences='';panel.dataset.preferenceSection='saved-user';panel.open=true;panel.append(el('summary','用户偏好'));
 const setting=Object.values(all()).find(r=>r.owner_type==='projection_setting'),tier=input(setting?.projection_tier??'full',value=>{const row=setting??{id:crypto.randomUUID(),group:'USER',kind:'user',name:'标签投影档位',text:'',evidence_quote:'',owner_type:'projection_setting',scope_type:'global',enabled:true};row.selection=JSON.stringify(row.id);row.projection_tier=value;row.tag_config_json=JSON.stringify({tier:value});put('USER:'+JSON.stringify(row.id),row);},{options:['full','brief','coordinate_only']});tier.setAttribute('aria-label','标签投影档位');panel.append(field('投影档位',tier));
 const registry=createTagRegistry(preferenceExtensionPacks(editor.database?.state,all())),rows=()=>Object.entries(all()).filter(([,r])=>r.group==='USER'&&(scope==='story'||(r.scope_type??'story')==='global'));
 const put=(key,record)=>{own()[key]={...record,legacy:false};changed();};
 const selectable=[...registry.tags.values()].filter(t=>publicTagDefinition(t)&&!registry.space.isDerived(t.id)).map(t=>{
  const tag=tagForOwner(t,'user');
  const terms=tagKey([tag.id,tag.label,tag.slot,tag.category,tag.summary,...(t.aliases??[]),...(tag.owners??[])].join(' '));
  return {tag,terms};
 });
 const existing=new Set(rows().map(([,r])=>r).filter(r=>r.tag_id&&(r.scope_type??'story')===scope&&
  (r.owner_type??'user')==='user'&&!r.subject_ref&&!r.applicable_context&&!r.exceptions)
  .map(r=>registry.space.resolveTag(r.tag_id)));
 const addTag=(tag,redraw=true)=>{const id=crypto.randomUUID(),key='USER:'+JSON.stringify(id);put(key,{id,group:'USER',selection:JSON.stringify(id),kind:'user',name:tag.label,text:'',evidence_quote:'',enabled:true,confirmation_state:'pending',tag_id:tag.id,owner_type:'user',scope_type:scope==='story'?'story':'global',subject_ref:'',projection_tier:'',strength:'喜爱',desired_frequency_weight:1,applicable_context:'',exceptions:'',tag_config_json:''});if(redraw)draw();};
 const library=el('details');library.dataset.preferenceSection='tisya-tag-library';library.append(el('summary','标签库 · 搜索并加入待确认'));const search=input('',()=>{renderOptions();});search.placeholder='搜索名称、ID、分类或语义槽';search.setAttribute('aria-label','搜索标签');
 const selectedTags=new Set(),results=el('div',null,'tisya-preference-tag-results'),selectionNote=el('p',null,'tisya-preference-tag-selection'),resultNote=el('p',null,'tisya-preference-tag-result-count');results.setAttribute('role','group');results.setAttribute('aria-label','标签搜索结果');selectionNote.setAttribute('aria-live','polite');
 const addSelected=button('将已选标签加入待确认',()=>{const tags=[...selectedTags].filter(id=>!existing.has(id)).map(id=>registry.tags.get(id)).filter(Boolean);if(!tags.length)return;for(const tag of tags)addTag(tag,false);draw();});addSelected.disabled=true;
 const syncSelection=()=>{const names=[...selectedTags].map(id=>registry.tags.get(id)?.label).filter(Boolean);addSelected.disabled=!names.length;addSelected.textContent=names.length?'将已选 '+names.length+' 个标签加入待确认':'将已选标签加入待确认';selectionNote.textContent=names.length?'已选：'+names.join('、'):'';};
 const renderOptions=()=>{
  const q=tagKey(search.value),matched=selectable.filter(({terms})=>terms.includes(q)),tags=matched.slice(0,60);
  results.replaceChildren();
  for(const {tag} of tags){
   const item=el('label',null,'tisya-preference-tag-option'),check=document.createElement('input');
   item.dataset.tagOption=tag.id;item.dataset.status=tag.status??'enabled';item.dataset.owner=(tag.owners??[]).join(',');item.dataset.slot=tag.slot??'';
   check.type='checkbox';check.checked=selectedTags.has(tag.id);check.disabled=existing.has(tag.id);
   check.setAttribute('aria-label','选择标签 '+tag.label);
   check.onchange=()=>{if(check.checked)selectedTags.add(tag.id);else selectedTags.delete(tag.id);syncSelection();};
   const text=el('span',null,'tisya-preference-tag-copy'),name=el('strong',tag.label);
   const meta=el('small',[tag.id,tag.slot,...(tag.owners??[]),check.disabled?'已添加':'',tag.trigger?.condition_ref?'条件：'+tag.trigger.condition_ref:''].filter(Boolean).join(' · '));
   text.append(name,meta);item.append(check,text);results.append(item);
  }
  if(!tags.length)results.append(el('p','没有匹配的标签。'));
  resultNote.textContent='匹配 '+matched.length+' 条 · 显示 '+tags.length+' 条';syncSelection();
 };
 renderOptions();
 library.append(field('标签搜索',search),selectionNote,results,resultNote,addSelected);
 const custom=el('details');custom.dataset.preferenceSection='custom-preference';custom.append(el('summary','自定义文字偏好'),button('新建自定义偏好',()=>{const id=crypto.randomUUID(),key='USER:'+JSON.stringify(id);put(key,{id,group:'USER',selection:JSON.stringify(id),kind:'user',name:'新偏好',text:'',evidence_quote:'',enabled:false,legacy:false,scope_type:scope==='story'?'story':'global'});draw();}));
 const lists={pending:el('details'),enabled:el('details'),disabled:el('details')};lists.pending.append(el('summary','待确认'));lists.enabled.append(el('summary','已启用'));lists.disabled.append(el('summary','已停用'));
 for(const [key,record]of rows()){
  if(openReviewPreferences&&record.confirmation_state==='pending'&&editor.before[key])continue;
  const target=record.confirmation_state==='pending'?lists.pending:record.enabled?lists.enabled:lists.disabled,row=el('details');row.dataset.userPreference=record.id;row.append(el('summary',record.name+' · '+(registry.space.resolveTag(record.tag_id)||record.tag_id||'自定义')+' · '+(record.confirmation_state==='pending'?'待确认':record.enabled?'启用':'停用')));
  const get=()=>own()[key]??record;
  const name=input(record.name,value=>{get().name=value;changed();});name.setAttribute('aria-label','用户偏好名称');row.append(field('名称',name));
  const isNew=!editor.before[key],evidence=input(record.evidence_quote,value=>{get().evidence_quote=value;changed();},{multi:true,rows:3,readOnly:!isNew});evidence.setAttribute('aria-label','用户反馈原话');row.append(field('反馈原话',evidence));
  if(record.tag_id){
   const owner=input(record.owner_type??'user',v=>{get().owner_type=v;changed();},{options:['user','character','relation']});row.append(field('偏好归属',owner));
   const scopeInput=input(record.scope_type??scope,v=>{get().scope_type=v;changed();},{options:['global','story','character','pair','scene']});row.append(field('作用域',scopeInput));
   const subject=input(record.subject_ref??'',v=>{get().subject_ref=v;changed();});row.append(field('对象／组合／场景引用',subject));
   const strength=input(typeof record.strength==='string'?record.strength:({0:'禁止',1:'偏好',2:'喜爱',3:'必须'}[record.strength??2]),v=>{get().strength=v;changed();},{options:['禁止','偏好','喜爱','必须']});row.append(field('强度',strength));
   const frequency=input(String(record.desired_frequency_weight??1),v=>{get().desired_frequency_weight=Number(v);changed();},{type:'number'});frequency.min='0';frequency.max='3';frequency.step='0.1';row.append(field('频率权重',frequency));
   row.append(field('适用情境',input(record.applicable_context??'',v=>{get().applicable_context=v;changed();},{multi:true,rows:2})),field('例外',input(record.exceptions??'',v=>{get().exceptions=v;changed();},{multi:true,rows:2})));
   const advanced=el('details');advanced.append(el('summary','阅读期坐标偏移'));
   advanced.append(input(record.tag_config_json??'',v=>{get().tag_config_json=v;changed();},{multi:true,rows:4}));row.append(advanced);
  }else{
   const putText=value=>{get().text=value;changed();},control=input(record.text,putText,{multi:true,rows:8});control.setAttribute('aria-label','用户偏好完整创作指令');row.append(field('完整创作指令',control));renderPreferenceAssistant(document,row,{assistant,group:USER_PREFERENCE_GROUP,initial:record,control,editor,config,put:putText,button,input,field,el});
  }
  const enabled=input('',()=>{});enabled.type='checkbox';enabled.checked=record.enabled;enabled.setAttribute('aria-label','启用用户偏好');enabled.onchange=()=>{get().enabled=enabled.checked;if(enabled.checked)get().confirmation_state='confirmed';changed();};row.append(field('启用',enabled));
  if(record.confirmation_state==='pending')row.append(button('确认并启用',()=>{get().confirmation_state='confirmed';get().enabled=true;changed();draw();}));
  const preview=el('pre');preview.style.cssText='white-space:pre-wrap;max-height:24rem;overflow:auto;font:inherit';row.append(button('查看确定性规则预览',()=>{
   const current=get();if(!current.enabled){preview.textContent='此条已停用，不进入生成投影。';return;}
   if(current.tag_id){const merged=scope==='story'?{...editor.rows,[key]:current}:{[key]:current};preview.textContent=compileTagProjection({state:editor.database?.state??{tables:{}},globalRows:merged,packs:[],tier:current.projection_tier||'full'}).text;return;}
   const view=scope==='global'?{...config,story:{...config.story,play:{}}}:config;let slots={...editor.slots};if(scope==='story'&&editor.database){const runtime=new Runtime(editor.database.state);for(const r of Object.values(editor.rows).filter(r=>r.group==='USER'&&r.legacy)){const target=runtime.rows('T_PREF_SCOPES')[r.id];if(target){target.values.compiled_directive=r.text;target.values.enabled=r.enabled;}}slots={...materials(runtime),...slots};}
   const compiled=compilePrompts(editor.source,view,{...slots,tisya_preference_texts:JSON.stringify(scope==='story'?editor.rows:{})}),text=expandPreferenceText(current.text,view,effectivePreferences(view).parameters).split('\n').find(v=>v.trim()),matches=compiled.prompts.filter(p=>text&&p.content?.includes(text));preview.textContent=matches.length?matches.map(p=>(p.name??p.identifier)+'\n'+p.content).join('\n\n'):'当前预设未找到这条原文的发送位置，请核对槽开关和已有表单条件。';
  }),preview);target.append(row);
 }
 const banned=el('details');banned.append(el('summary','禁用词'),button('管理手动禁词',()=>onStyleRules?.()));
 if(openReviewPreferences){lists.pending.hidden=lists.pending.children.length<=1;lists.pending.firstChild.textContent='未保存的候选';}
 panel.append(lists.pending,lists.enabled,lists.disabled,library,custom,banned);area.append(panel);
 if(openReviewPreferences){
  proposalTarget.replaceChildren(button('前往核验归档 · 偏好待确认',openReviewPreferences));
  return;
 }
 const proposalRows=mainProposalRows(editor.database?.state,{pendingOnly:true}),review=el('section');review.dataset.preferenceSection='main-proposals';review.className='tisya-preference-review tisya-preference-proposal-workbench';review.hidden=!proposalRows.length;
 const heading=el('div',null,'tisya-preference-proposal-heading'),title=el('h3','本轮待确认'),count=el('span',proposalRows.length+' 条','tisya-preference-count');heading.append(title,count);review.append(heading);
 const view=proposalTarget.__proposalView??={selected:'',search:''};proposalTarget.__proposalView=view;
 const proposalSearch=input(view.search,value=>{view.search=value;for(const item of review.querySelectorAll('[data-proposal-search]'))item.hidden=!!value&&!item.dataset.proposalSearch.includes(value.toLocaleLowerCase());});proposalSearch.placeholder='搜索提案、标签、对象或证据';proposalSearch.setAttribute('aria-label','搜索待确认提案');review.append(proposalSearch);
 const grid=el('div',null,'tisya-preference-proposal-grid'),list=el('div',null,'tisya-preference-proposal-list'),detail=el('article',null,'tisya-preference-proposal-detail');grid.append(list,detail);review.append(grid);
 if(!proposalRows.some(row=>row.recordId===view.selected))view.selected=proposalRows[0]?.recordId??'';
 for(const proposal of proposalRows){
  const item=presentMainProposal(proposal),button=el('button',null,'tisya-preference-proposal-item');button.type='button';button.dataset.mainProposal=proposal.recordId;button.dataset.proposalSearch=[item.title,item.kind,item.owner,item.scope,item.subject,item.tags.join(' '),item.evidence].join(' ').toLocaleLowerCase();button.setAttribute('aria-selected',String(item.recordId===view.selected));
  button.append(el('span',item.kind+(item.operation?' · '+item.operation:''),'proposal-badge'),el('strong',item.title),el('small',[item.owner,item.scope,item.subject,item.strength].filter(Boolean).join(' · ')));button.onclick=()=>{view.selected=item.recordId;renderDetail();};list.append(button);
 }
 function renderDetail(){
  list.querySelectorAll('[data-main-proposal]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.mainProposal===view.selected)));
  const proposal=proposalRows.find(row=>row.recordId===view.selected);detail.replaceChildren();if(!proposal)return;
  const item=presentMainProposal(proposal);detail.dataset.mainProposal=item.recordId;detail.open=true;
  const badges=el('div',null,'tisya-preference-proposal-badges');for(const value of [item.kind,item.operation,item.status].filter(Boolean))badges.append(el('span',value,'proposal-badge'));detail.append(badges,el('h4',item.title));
  const facts=el('dl',null,'tisya-preference-proposal-facts');for(const [label,value]of [['归属',item.owner],['作用域',item.scope],['对象',item.subject],['强度',item.strength],['来源',item.source],['事件',item.event]].filter(([,value])=>value)){facts.append(el('dt',label),el('dd',value));}detail.append(facts);
  if(item.tags.length){const tags=el('div',null,'tisya-preference-proposal-tags');for(const tag of item.tags)tags.append(el('span',tag,'proposal-tag'));detail.append(tags);}
  if(item.preview){const preview=el('section',null,'tisya-preference-proposal-preview');preview.append(el('h5','候选规则 · 尚未生效'),el('p',item.preview));detail.append(preview);}
  if(item.evidence){const evidence=el('details',null,'tisya-preference-proposal-evidence');evidence.append(el('summary','用户原话／正文证据'),el('p',item.evidence));detail.append(evidence);}
  const correction=input(proposal.review_instruction??'',()=>{},{multi:true,rows:3});correction.setAttribute('aria-label','提案修正指令');
  const act=async action=>{if(!proposalReview)throw Error('提案审核服务尚未接入');const result=await proposalReview({tableId:proposal.tableId,recordId:proposal.recordId,action,instruction:correction.value,contextKey:editor.database.contextKey,expectedRevision:editor.database.revision});editor.database=result;draw();};
  const actions=el('div',null,'tisya-preference-proposal-actions');actions.append(button('采用并生效',()=>act('accept')),button('打回，等待重绘',()=>{redrawBox.open=true;correction.focus();}),button('拒绝',()=>act('reject')));
  if(proposal.proposal_status==='redraw_pending')actions.append(button('使用专项 API 重绘',async()=>{if(!proposalRedraw)throw Error('专项重绘服务尚未接入');const result=await proposalRedraw({tableId:proposal.tableId,recordId:proposal.recordId});editor.database=result;draw();}));
  const redrawBox=el('details',null,'tisya-preference-proposal-redraw');redrawBox.append(el('summary','打回后专项重绘'),field('修正指令',correction),button('送出修正并等待重绘',()=>act('redraw')));detail.append(actions,redrawBox);
  const advanced=el('details',null,'tisya-preference-proposal-advanced');advanced.append(el('summary','字段、版本与内部标识'));const rows=el('dl');for(const [key,value]of item.advanced)rows.append(el('dt',key),el('dd',Array.isArray(value)?value.join('；'):String(value)));advanced.append(rows);detail.append(advanced);
 }
 renderDetail();proposalTarget.append(review);
}

import {collectStyleProfile,copyStyleItems,styleProfileList,styleProfileChange,PREFERENCE_TEXT_TABLE} from './preference-editor.mjs';
import {preferenceGroup} from './preferences.mjs';

export function renderStyleProfiles(document,body,{config,editor,service,el,button,changed,redraw}){
 const registry=createTagRegistry(),panel=el('details'),list=el('div'),preview=el('div'),stories=el('div'),notice=el('p');
 panel.dataset.styleProfiles='';panel.open=!!service.openStyleProfiles||!!editor.profileOpen;
 panel.ontoggle=()=>{editor.profileOpen=panel.open;};
 const profiles=styleProfileList(editor.globalDatabase.state,registry);
 const input=el('input');input.placeholder='古风、西幻……';input.setAttribute('aria-label','文风方案名称');input.className='text_pole';
 const check=(host,label,checked)=>{
  const row=el('label'),box=el('input');box.type='checkbox';box.checked=checked;row.style.cssText='display:block;white-space:pre-wrap;overflow-wrap:anywhere;margin:.5em 0';row.append(box,document.createTextNode(' '+label));host.append(row);return box;
 };
 function select(profile,name,save=false){
  preview.replaceChildren(el('h4',save?'选取要保存的偏好':name+' · 选取要继承的偏好'));
  const choices=Object.entries(profile.choices).map(([id,value])=>{
   const group=preferenceGroup(id),description=[value].flat().map(v=>group.options.find(o=>o.id===v)?.label).join('、');
   return [check(preview,group.label+' · '+(description||'关闭'),true),id,value];
  });
  const entries=profile.items.map(item=>[check(preview,item.name+(item.text?' · '+item.text:' · '+item.strength),!!item.tag_id||item.name==='本篇禁用词句'),item]);
  if(!choices.length&&!entries.length){preview.append(el('p','这里还没有可继承的文风选项、标签或偏好。'));return;}
  const selected=()=>({choices:Object.fromEntries(choices.filter(([c])=>c.checked).map(([,id,value])=>[id,value])),items:entries.filter(([c])=>c.checked).map(([,item])=>item)});
  if(save)preview.append(input);
  preview.append(button(save?'加入方案列表':'应用到本篇草稿',async()=>{
   const next=selected();
   if(!next.items.length&&!Object.keys(next.choices).length)throw Error('至少选择一项偏好。');
   if(save){
    if(profiles.some(p=>p.name===input.value.trim()))throw Error('已有同名方案，请另取一个名字。');
    const change=styleProfileChange(input.value,next);editor.profileChanges.push(change);
    profiles.push({...next,id:change.recordId,name:change.values.display_name});input.value='';display();preview.replaceChildren();changed();notice.textContent='方案已加入草稿，点「保存更改」后其他卡即可使用。';
   }else{
    const play=config.story.play??={};Object.assign(play.choices??={},next.choices);
    const added=copyStyleItems(editor.rows,next.items,registry);
    editor.profileNote='已在本篇草稿中应用 '+Object.keys(next.choices).length+' 组文风，新增 '+added.length+' 条偏好。重复项保留本篇设置。请核对后保存更改。';
    editor.profileOpen=true;changed();await redraw();
   }
  }),button('取消选择',()=>preview.replaceChildren()));
 }
 function display(){
  list.replaceChildren();
  for(const profile of profiles){
   const row=el('div');row.append(profile.invalid?el('span','无法读取的方案'):button(profile.name,()=>select(profile,profile.name)),
    button('移除方案',()=>{
     const i=editor.profileChanges.findIndex(c=>c.recordId===profile.id);
     if(i>=0)editor.profileChanges.splice(i,1);else editor.profileChanges.push({tableId:PREFERENCE_TEXT_TABLE,recordId:profile.id,remove:true});
     profiles.splice(profiles.indexOf(profile),1);preview.replaceChildren();display();changed();notice.textContent='保存更改后移除，已使用的故事不受影响。';
    }));list.append(row);
  }
 }
 const load=button('从其他卡继承',async()=>{
  const sources=await service.storyStyles();if(!panel.isConnected)return;
  stories.replaceChildren(el('p',sources.length?'选择来源故事，随后可逐项核对。':'还没有其他可用故事。'));
  for(const source of sources)stories.append(button(source.name,async()=>{const data=await source.read();if(panel.isConnected)select(data,source.name);}));
 });
 const save=button('将当前文风另存为方案',()=>select(collectStyleProfile(effectivePreferences(config),editor.rows,registry,{custom:true,state:editor.database?.state}),'',true));
 notice.textContent=editor.profileNote??'';notice.setAttribute('role','status');
 panel.append(el('summary','文风方案与跨卡继承'),el('p','复制到本篇后可单独调整。只替换勾选的文风组，标签和文字偏好按需追加。自定义文字请先检查是否提到原卡人物。'),list,load,save,stories,preview,notice);display();body.append(panel);
}

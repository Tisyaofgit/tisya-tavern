import {renderStyleProfiles} from './user-preferences-ui.mjs';
import {recordIdentityLabel} from './record-identity.mjs';
import {preferenceTextRows,preferenceTextChanges,preferenceTextFields} from './preference-editor.mjs';
import {renderPreferences,renderResources} from './preferences-ui.mjs';
import {baseline,configuration} from './config.mjs';
import {DEFAULT_TAGS,validateTags} from './tags.mjs';
import {validatePreferences,effectivePreferences} from './preferences.mjs';
import {renderingResources} from '../rendering-resources.js';
import {Runtime} from './runtime.mjs';
import {selectControl} from './form-controls.mjs';
import {mountUnsavedPrompt} from '../settings-unsaved.js';
import {downloadJson} from './browser-download.mjs';
import {createDraftWorkflow} from './draft-workflow.mjs';
import {missingFormNumbers} from './form-record-codes.mjs';
import {convertArchiveCheckpoint} from './form-format-migration.mjs';
import {convertStoryText} from './story-format-migration.mjs';
import {migrateLegacyPreferenceConfiguration} from './workshop-service.mjs';
import {renderWorldlineConfiguration} from './worldline-ui.mjs';
import {worldlineAsBook,stageWorldlineWorldbooks} from './worldline-worldbook.mjs';
import {worldlinePackAsWorkshop} from './worldline-package.mjs';
import {parseWorldlineZip} from './worldline-bundle.mjs';

const labels={reply:'回复外壳',task:'任务',anchor:'前后摘要',title:'标题',body:'正文',extra:'附加卡片',cells:'表单指令',vars:'原卡变量',archive:'归档',actions:'行动建议'};
const sections=[
 {id:'play',number:'01',label:'游玩体验',tabs:[['preferences','游玩偏好'],['worldline','世界与角色配置']]},
 {id:'output',number:'03',label:'输出与生成',tabs:[['tags','回复格式'],['prompts','完整预设'],['generation','生成设置']]},
 {id:'appearance',number:'04',label:'外观工坊',external:true,tabs:[]},
 {id:'data',number:'05',label:'数据与系统',tabs:[['tables','表单与存档']]}
];
const tabs=[...sections.flatMap(section=>section.tabs),['resources','多媒体资源'],['packages','内容包与程序包']];
const tabAliases={play:'preferences',world:'resources',output:'tags',model:'tags',api:'tags',data:'tables'};
const sectionFor=value=>sections.find(section=>section.id===value||section.tabs.some(([id])=>id===value))??sections[0];

export function matrixConfigurationService(matrixHost,tableService,extras={}){return {...matrixHost,preferenceDraft:tableService.preferenceDraft,reviewMainProposal:tableService.reviewMainProposal,redrawMainProposal:tableService.redrawMainProposal,...extras};}

export function mountMatrixConfiguration(document,root,{service,onError=()=>{},onClose=()=>{},onAppearance=()=>{},onIdentity=()=>{},onNative=()=>{},onStyleRules=()=>{},onWorldbook=null,onExtensions=null,onFormatting=null,onConnections=null,onAtlas=null,onBookTables=null,onContext=null,onCache=null,onCreateUser=null,onStateChange=()=>{},initialTab='preferences',initialTable='T_PREF_OUTPUT_CONFIG',initialRecord=null,embedded=false}){
 const requestedTab=tabAliases[initialTab]??initialTab;
 let dirty=false,formDirty=false,tab=tabs.some(([id])=>id===requestedTab)?requestedTab:'preferences';
 let config=service.config.read(),savedFingerprint=JSON.stringify(config),selectedTable=initialTable,selectedRecord=initialRecord??(requestedTab==='tables'&&initialTable==='T_PREF_OUTPUT_CONFIG'?config.story.outputConfigId??'':''),catalog;
 let preferenceView=null,renderedTab=null,theme=service.getThemeMode?.()===true?'night':'day',searchQuery='';
 let formDraft=null,resourceDraft=null,worldlineDraft=null,preferenceDraft=null,workflow,packageReady=false;
 const packageNotices=new Map();
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const option=(label,value)=>{const n=el('option',label);n.value=value;return n;};
 const shell=el('div',null,'tisya-matrix-shell'),aside=el('aside',null,'tisya-matrix-sidebar'),primaryNav=el('nav',null,'tisya-matrix-primary'),main=el('main',null,'tisya-matrix-main'),toolbar=el('div',null,'tisya-matrix-toolbar'),content=el('div',null,'tisya-matrix-content'),footer=el('footer',null,'tisya-settings-actions'),status=el('p'),dialogs=el('div');
 primaryNav.setAttribute('aria-label','设置分类');main.setAttribute('aria-label','设置工作区');
 const brand=el('div',null,'tisya-matrix-brand');brand.append(el('small','TISYA · SETTINGS'),el('strong','缇斯亚 · 设置中心'));
 const searchLabel=el('label',null,'tisya-matrix-search'),search=el('input');search.type='search';search.placeholder='搜索设置分类与页面';search.setAttribute('aria-label','搜索设置分类与页面');searchLabel.append(el('span','搜索'),search);if(!embedded)toolbar.append(searchLabel);
 const footActions=el('div',null,'tisya-matrix-footer-actions'),cancel=el('button','回退','menu_button'),closeButton=el('button','关闭','menu_button'),saveButton=el('button','保存更改','menu_button primary');
 cancel.type=closeButton.type=saveButton.type='button';footActions.append(cancel,closeButton,saveButton);footer.append(status,footActions);
 aside.append(brand,primaryNav);main.append(toolbar,content);shell.append(...(embedded?[main]:[aside,main]));
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const hostPage=!embedded&&root.parentElement?.matches('.tisya-page')?root.parentElement:null,hadHostClass=hostPage?.classList.contains('tisya-matrix-page');hostPage?.classList.add('tisya-matrix-page');
 root.setAttribute('role',embedded?'region':'dialog');if(!embedded)root.setAttribute('aria-modal','true');root.setAttribute('aria-label',embedded?'世界面板业务内容':'缇斯亚设置中心');
 const style=el('style');style.textContent=`
 .tisya-matrix-config{--ui-bg:#f3f1e9;--ui-paper:#fbfaf5;--ui-ink:#21372d;--ui-muted:#6b756e;--ui-line:#d9dcd2;--ui-accent:#244f3d;--ui-soft:#e6ebe3;--ui-nav:#173e31;--ui-nav-ink:#f1f0e6;display:flex;flex-direction:column;min-width:0;max-width:100%;min-height:0;height:var(--tisya-settings-height,100dvh);max-height:100dvh;overflow:hidden;overflow-wrap:anywhere;background:var(--ui-bg);color:var(--ui-ink);color-scheme:light;font-family:var(--tisya-global-font,TisyaReading),system-ui,sans-serif}
 .tisya-matrix-config[data-ui-theme=night]{--ui-bg:#111b18;--ui-paper:#182520;--ui-ink:#e5e9df;--ui-muted:#a2b1a8;--ui-line:#34473e;--ui-accent:#b8d3b5;--ui-soft:#24372e;--ui-nav:#0c1411;--ui-nav-ink:#e5e9df;color-scheme:dark}
 #tisya-shell.tisya-page-open:before{content:"";position:fixed;inset:0;background:#07150fbd;backdrop-filter:blur(7px);z-index:0}
 #tisya-shell.tisya-page-open .tisya-page.tisya-matrix-page{position:fixed;inset:3dvh 2vw;display:flex;flex-direction:column;width:min(1500px,96vw);max-width:none;height:94dvh;max-height:94dvh;margin:auto;padding:0;border:1px solid #75887b;border-radius:16px;overflow:hidden;background:#f3f1e9;box-shadow:0 28px 100px #0008;z-index:1}
 #tisya-shell .tisya-page.tisya-matrix-page>.tisya-sub-header,#tisya-shell .tisya-page.tisya-matrix-page>.tisya-sub-title{display:none}
 #tisya-shell .tisya-page.tisya-matrix-page>.tisya-matrix-config{flex:1 1 0;min-height:0;height:auto}
 .tisya-matrix-shell{display:grid;grid-template-columns:220px minmax(0,1fr);flex:1;min-height:0;overflow:hidden}
 .tisya-matrix-sidebar{display:flex;flex-direction:column;gap:22px;min-height:0;padding:28px 18px 20px;background:var(--ui-nav);color:var(--ui-nav-ink)}
 .tisya-matrix-brand{display:grid;gap:5px;padding:0 10px}.tisya-matrix-brand small{font-size:10px;letter-spacing:.16em;opacity:.68}.tisya-matrix-brand strong{font:500 20px/1.4 var(--tisya-title-font,var(--tisya-global-font,TisyaReading)),serif}
 .tisya-matrix-primary{display:grid;gap:6px}.tisya-matrix-primary button{display:grid;grid-template-columns:28px 1fr;align-items:center;width:100%;min-height:48px;padding:10px 12px;border:0;border-radius:8px;background:transparent;color:inherit;text-align:left}.tisya-matrix-primary button span{font-size:11px;opacity:.55}.tisya-matrix-primary button[aria-current=true]{background:#ffffff16;box-shadow:inset 2px 0 #c8d9bd}.tisya-matrix-primary button:hover{background:#ffffff0d}
 .tisya-matrix-theme{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:auto;padding:12px;border:1px solid #ffffff24;border-radius:10px;background:transparent;color:inherit;min-height:44px}.tisya-matrix-theme:after{content:"";width:30px;height:17px;border-radius:20px;background:#ffffff25;box-shadow:inset 0 0 0 1px #ffffff20}.tisya-matrix-theme[aria-checked=true]:after{background:#b8d3b5;box-shadow:inset -13px 0 0 0 #173e31}
 .tisya-matrix-main{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--ui-bg)}
 .tisya-matrix-toolbar{flex:none;padding:16px 28px 0}.tisya-matrix-search{display:flex;align-items:center;gap:12px;max-width:620px;padding:0 12px;border:1px solid var(--ui-line);border-radius:9px;background:var(--ui-paper);color:var(--ui-muted)}.tisya-matrix-search span{flex:none;font-size:12px}.tisya-matrix-search input{width:100%;min-width:0;min-height:40px;border:0!important;outline:0;background:transparent!important;color:var(--ui-ink)!important;box-shadow:none!important}
 .tisya-matrix-content{flex:1;min-height:0;padding:20px 28px 42px;overflow:auto;overscroll-behavior:contain;tisya-scroll-padding-block:12px}
 .tisya-matrix-page-heading{display:flex;align-items:end;justify-content:space-between;gap:16px;margin:0 0 18px}.tisya-matrix-page-heading small{color:var(--ui-muted);letter-spacing:.12em}.tisya-matrix-page-heading h3{margin:3px 0 0;color:var(--ui-ink);font:500 25px/1.3 var(--tisya-title-font,var(--tisya-global-font,TisyaReading)),serif}
 .tisya-matrix-subnav{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:18px;padding-bottom:12px;border-bottom:1px solid var(--ui-line)}.tisya-matrix-subnav button,.tisya-matrix-externals button{min-height:38px;padding:7px 13px;border:1px solid var(--ui-line);border-radius:8px;background:var(--ui-paper);color:var(--ui-ink)}.tisya-matrix-subnav button[aria-current=true]{border-color:var(--ui-accent);background:var(--ui-accent);color:var(--ui-bg)}
 .tisya-matrix-externals{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 16px}.tisya-matrix-search-results{display:flex;flex-wrap:wrap;gap:7px;margin-bottom:16px}.tisya-matrix-search-results button{min-height:38px;border:1px solid var(--ui-line);border-radius:8px;background:var(--ui-soft);color:var(--ui-ink)}
 .tisya-matrix-config .tisya-sub-card{max-width:none;margin:0;padding:0;border:0;background:transparent;color:var(--ui-ink)}
 .tisya-matrix-config .tisya-sub-card input,.tisya-matrix-config .tisya-sub-card textarea,.tisya-matrix-config .tisya-sub-card select{border-color:var(--ui-line);background:var(--ui-paper);color:var(--ui-ink)}
 .tisya-matrix-config .tisya-sub-card details{border-color:var(--ui-line);background:var(--ui-paper)}
 .tisya-matrix-config .tisya-settings-actions,#tisya-shell .tisya-matrix-config .tisya-settings-actions{position:relative;flex:none;display:flex;align-items:center;justify-content:space-between;width:100%;min-width:0;box-sizing:border-box;gap:16px;margin:0;padding:12px 20px max(12px,env(safe-area-inset-bottom,0px));border-top:1px solid var(--ui-line);background:var(--ui-paper);color:var(--ui-ink);z-index:3}
 .tisya-matrix-config .tisya-settings-actions p,#tisya-shell .tisya-matrix-config .tisya-settings-actions p{flex:1;min-width:0;margin:0;color:var(--ui-muted);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
 .tisya-matrix-config .tisya-settings-actions p:empty{display:none}.tisya-matrix-footer-actions{display:flex;gap:8px;margin-left:auto}
 .tisya-matrix-config .tisya-settings-actions button,#tisya-shell .tisya-matrix-config .tisya-settings-actions button{display:inline-flex;align-items:center;justify-content:center;width:auto;min-width:88px;min-height:42px;margin:0!important;padding:9px 16px!important;border:1px solid var(--ui-line);border-radius:8px;background:var(--ui-paper);color:var(--ui-ink);white-space:nowrap;word-break:keep-all;overflow-wrap:normal;writing-mode:horizontal-tb;line-height:1.4}
 .tisya-matrix-config .tisya-settings-actions button.primary,#tisya-shell .tisya-matrix-config .tisya-settings-actions button.primary{border-color:var(--ui-accent);background:var(--ui-accent);color:var(--ui-bg)}
 .tisya-matrix-config .tisya-settings-actions button:disabled{opacity:.45;cursor:default}
 .tisya-matrix-config .tisya-directory-buttons{display:flex;flex-wrap:wrap;gap:6px}.tisya-matrix-config .tisya-sub-card button{min-height:44px;white-space:normal;max-width:100%}.tisya-matrix-config .tisya-sub-card textarea{width:100%;resize:vertical}.tisya-matrix-config .tisya-sub-card fieldset{max-width:100%;box-sizing:border-box}.tisya-matrix-config [role=alert]{color:#b35f45}.tisya-matrix-config[data-ui-theme=night] [role=alert]{color:#efad91}
 .tisya-matrix-config button:focus-visible,.tisya-matrix-config input:focus-visible,.tisya-matrix-config select:focus-visible,.tisya-matrix-config textarea:focus-visible{outline:2px solid var(--ui-accent);outline-offset:2px}
 #tisya-shell .tisya-matrix-config :is(.tisya-matrix-primary,.tisya-matrix-subnav,.tisya-matrix-externals,.tisya-matrix-search-results) button.menu_button{margin:0;border-radius:8px;background:var(--ui-paper);color:var(--ui-ink);box-shadow:none}
 #tisya-shell .tisya-matrix-config .tisya-matrix-primary button.menu_button{border-color:transparent;background:transparent;color:var(--ui-nav-ink)}
 #tisya-shell .tisya-matrix-config .tisya-matrix-primary button.menu_button[aria-current=true]{border-color:transparent;background:#ffffff16;color:var(--ui-nav-ink)}
 #tisya-shell .tisya-matrix-config .tisya-matrix-subnav button.menu_button[aria-current=true]{border-color:var(--ui-accent);background:var(--ui-accent);color:var(--ui-bg)}
 #tisya-shell .tisya-matrix-config .tisya-matrix-theme.menu_button{margin:0;border:1px solid #ffffff24;border-radius:10px;background:transparent;color:var(--ui-nav-ink);box-shadow:none}
 #tisya-shell .tisya-matrix-config summary{color:var(--ui-ink);background:linear-gradient(90deg,var(--ui-soft),transparent)}
 #tisya-shell .tisya-matrix-config .tisya-settings-actions button.menu_button{flex:none;background:var(--ui-paper);color:var(--ui-ink);box-shadow:none}
 #tisya-shell .tisya-matrix-config .tisya-settings-actions button.menu_button.primary{background:var(--ui-accent);color:var(--ui-bg)}
 @media(max-width:760px){#tisya-shell.tisya-page-open .tisya-page.tisya-matrix-page{inset:0;width:100vw;height:100dvh;max-height:100dvh;border:0;border-radius:0}.tisya-matrix-shell{display:flex;flex-direction:column}.tisya-matrix-sidebar{flex:none;gap:12px;padding:14px 14px 10px}.tisya-matrix-brand{padding:0}.tisya-matrix-brand strong{font-size:17px}.tisya-matrix-primary{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px}.tisya-matrix-primary button{flex:none;grid-template-columns:auto auto;width:auto;min-height:40px;padding:8px 11px}.tisya-matrix-theme{position:absolute;top:12px;right:12px;width:auto;min-height:36px;margin:0;padding:7px 9px;font-size:12px}.tisya-matrix-brand{padding-right:105px}.tisya-matrix-toolbar{padding:12px 14px 0}.tisya-matrix-content{padding:16px 14px 34px}.tisya-matrix-config .tisya-settings-actions,#tisya-shell .tisya-matrix-config .tisya-settings-actions{align-items:stretch;flex-direction:column;gap:7px;padding:9px 12px max(9px,env(safe-area-inset-bottom,0px))}.tisya-matrix-footer-actions{display:grid;grid-template-columns:1fr 1fr 1.3fr;width:100%;margin:0}.tisya-matrix-config .tisya-settings-actions button,#tisya-shell .tisya-matrix-config .tisya-settings-actions button{width:100%;min-width:0;padding:9px 8px!important}}
 .tisya-matrix-embedded{height:auto;max-height:none;overflow:visible;background:transparent}.tisya-matrix-embedded .tisya-matrix-shell{display:block;overflow:visible}.tisya-matrix-embedded .tisya-matrix-main{overflow:visible;background:transparent}.tisya-matrix-embedded .tisya-matrix-content{padding:0;overflow:visible}.tisya-matrix-embedded .tisya-matrix-page-heading{margin-top:4px}
 @media(prefers-reduced-motion:reduce){#tisya-shell.tisya-page-open:before{backdrop-filter:none}}
 `;
 root.classList.add('tisya-matrix-config');if(embedded)root.classList.add('tisya-matrix-embedded');root.replaceChildren(style,shell,footer,dialogs);
 const hasChanges=()=>dirty||formDirty||!!worldlineDraft?.isDirty()||!!service.workshopDraft?.hasChanges();
 const state=()=>({dirty:hasChanges(),configDirty:dirty||!!worldlineDraft?.isDirty(),formDirty,busy:workflow.busy||prompt.state().busy,canSave:hasChanges()&&!workflow.busy,page:tab,section:sectionFor(tab).id,theme,reason:workflow.busy?'配置正在保存或读取':hasChanges()?'有未保存的修改':''});
 const prompt=mountUnsavedPrompt(document,dialogs,{onStateChange:()=>syncActions()});
 function applyTheme(){root.dataset.uiTheme=theme;if(hostPage)hostPage.dataset.uiTheme=theme;}
 function syncActions(){if(workflow.disposed)return;cancel.disabled=saveButton.disabled=workflow.busy||prompt.state().open||!hasChanges();closeButton.disabled=workflow.busy||prompt.state().open;content.inert=workflow.busy||prompt.state().open;root.setAttribute('aria-busy',String(workflow.busy));onStateChange(state());}
 function report(error){if(workflow.disposed)return;status.setAttribute('role','alert');status.textContent=error?.message||String(error);onError(error);}
 function changed(kind='config'){
  if(kind==='form')formDirty=!!formDraft&&Object.keys(formDraft.values).length>0;
  else dirty=JSON.stringify(config)!==savedFingerprint||!!resourceDraft?.isDirty()||!!preferenceDraft?.profileChanges?.length||!!preferenceDraft&&JSON.stringify(preferenceDraft.before)!==JSON.stringify(preferenceDraft.rows);syncActions();
  status.setAttribute('role','status');status.textContent=hasChanges()?'有未保存修改':'';syncActions();
 }
 const button=(text,fn)=>{const b=el('button',text,'menu_button');b.type='button';b.onclick=()=>run(fn);return b;};
 const routeButton=(text,fn,external=false)=>{const b=el('button',text,'menu_button');b.type='button';b.onclick=()=>route(fn,{external});return b;};
 const field=(label,control)=>{const row=el('label'),text=el('span',label);row.style.cssText='display:grid;gap:6px;margin:12px 0';row.append(text,control.tagName==='SELECT'?selectControl(document,control):control);return row;};
 const input=(value,change,{type='text',options,multi=false,rows=8,readOnly=false,track='config'}={})=>{
  const control=el(options?'select':multi?'textarea':'input');control.className='text_pole';control.style.cssText='max-width:100%;min-width:0;box-sizing:border-box';
  if(options){control.append(option('未填写',''));for(const value of options)control.append(option(String(value),String(value)));}else if(!multi)control.type=type;
  control.value=value??'';if(multi)control.rows=rows;control.disabled=readOnly;
  control.oninput=()=>{if(workflow.busy||workflow.disposed||readOnly)return;try{change(control.value);changed(track);}catch(error){report(error);}};
  return control;
 };
 const download=(name,data)=>downloadJson(document,name,data);
 function validateConfig(next){
  if(next.revision!==service.config.read().revision)throw Error('配置已被其他页面更新，当前修改仍保留；请取消修改后重新读取。');
  validateTags(next.tags);validatePreferences(next.playDefaults);validatePreferences(next.story?.play);validatePreferences(effectivePreferences(next));renderingResources(next.resources??[]);
 }
 function applyForm(engine,edit){
  if(edit.recordId){
   if(JSON.stringify(engine.rows(edit.tableId)[edit.recordId])!==edit.before)throw Error('表单记录已被其他页面修改，当前输入仍保留；请取消修改后重新读取。');
   for(const [key,value]of Object.entries(edit.values))engine.set([edit.tableId,edit.recordId,key,[]],value);
   return edit.recordId;
  }
  return engine.newRecord(edit.tableId,edit.values,edit.newId);
 }
 async function save(){
  if(!hasChanges())return true;
  const next=resourceDraft?await resourceDraft.prepareSave():config,edit=formDirty?formDraft:null,packageDraft=await service.workshopDraft?.prepareSave(next);
  // Validate every pending part before either independent store is changed.
  if(dirty||packageDraft)validateConfig(next);
  // Worldline user and NPC selections belong to Matrix, with a separate
  // revision from the global settings and the resources editor.
  if(worldlineDraft?.isDirty())worldlineDraft.validate();
  if(edit){
   edit.newId??=crypto.randomUUID();const current=await service.export();
   if(!current)throw Error('本会话尚未接入，表单输入仍保留。');
   applyForm(new Runtime(current.state),edit);
  }
  const globalKeys=new Set([...Object.keys(preferenceDraft?.globalBefore??{}),...Object.entries(preferenceDraft?.rows??{}).filter(([,row])=>row.group==='USER'&&row.scope_type==='global').map(([key])=>key)]);
  const globalRows=Object.fromEntries(Object.entries(preferenceDraft?.rows??{}).filter(([key])=>globalKeys.has(key))),storyBefore=Object.fromEntries(Object.entries(preferenceDraft?.before??{}).filter(([key])=>!globalKeys.has(key))),storyRows=Object.fromEntries(Object.entries(preferenceDraft?.rows??{}).filter(([key])=>!globalKeys.has(key)));
  const preferenceGlobalChanges=preferenceDraft?[...preferenceTextChanges(preferenceDraft.globalBefore??{},globalRows),...preferenceDraft.profileChanges]:[],preferenceChanges=preferenceDraft?preferenceTextChanges(storyBefore,storyRows):[],globalChanges=[...preferenceGlobalChanges,...(packageDraft?.changes??[])],storyChanges=[...preferenceChanges,...(packageDraft?.story?.changes??[])];
  if(globalChanges.length&&!service.commitGlobalPreferences)throw Error('全局偏好工作区尚未接入，原文草稿仍保留。');
  if(preferenceGlobalChanges.length&&packageDraft&&preferenceDraft.globalDatabase.revision!==packageDraft.expectedRevision)throw Error('全局偏好与扩展包版本不一致，请重新读取后保存。');
  if(storyChanges.length&&!preferenceDraft?.database&&!packageDraft?.story)throw Error('当前聊天表单尚未接入，原文草稿仍保留；请先接入聊天。');
  if(preferenceChanges.length&&packageDraft?.story&&preferenceDraft.database.revision!==packageDraft.story.expectedRevision)throw Error('故事偏好与扩展包版本不一致，请重新读取后保存。');
  let savedForm=false;
  try{
   if(globalChanges.length){
    const expectedRevision=packageDraft?.expectedRevision??preferenceDraft.globalDatabase.revision,contextKey=packageDraft?.contextKey??preferenceDraft.globalDatabase.contextKey;
    const operationId=packageDraft?(preferenceGlobalChanges.length?(preferenceDraft.globalOperationId??=crypto.randomUUID()):packageDraft.operationId):(preferenceDraft.globalOperationId??=crypto.randomUUID());
    const result=await service.commitGlobalPreferences({operationId,expectedRevision,contextKey,changes:globalChanges});
    if(packageDraft)await service.workshopDraft.committed(result,null,{finalize:!packageDraft.story});
    if(preferenceGlobalChanges.length){preferenceDraft.profileChanges=[];preferenceDraft.globalDatabase=result;preferenceDraft.globalBefore=structuredClone(globalRows);preferenceDraft.globalOperationId=null;}savedForm=true;
   }
   if(storyChanges.length){
    const expectedRevision=packageDraft?.story?.expectedRevision??preferenceDraft.database.revision,contextKey=packageDraft?.story?.contextKey??preferenceDraft.database.contextKey,operationId=packageDraft?.story?(preferenceChanges.length?(preferenceDraft.operationId??=crypto.randomUUID()):packageDraft.story.operationId):(preferenceDraft.operationId??=crypto.randomUUID());
    const result=await service.commitDatabase({operationId,expectedRevision,contextKey,changes:storyChanges,schema:[{id:'T_PREF_SELECTION_OPTIONS',fields:preferenceTextFields},...(packageDraft?.story?.schema??[])],source:{kind:packageDraft?'workshop':'tisya-preference-editor'}});
    if(packageDraft?.story)await service.workshopDraft.committed(null,result);
    if(preferenceChanges.length){preferenceDraft.database=result;preferenceDraft.before=structuredClone(preferenceDraft.rows);preferenceDraft.operationId=null;}savedForm=true;
   }
   if(edit){await service.mutate(engine=>applyForm(engine,edit));selectedRecord=edit.recordId||edit.newId;formDirty=false;formDraft=null;savedForm=true;}
   if(worldlineDraft?.isDirty()){await worldlineDraft.prepareSave();savedForm=true;}
   if(dirty){config=await service.config.save(next);savedFingerprint=JSON.stringify(config);dirty=false;resourceDraft?.dispose?.();resourceDraft=null;preferenceDraft=null;}
  }catch(error){
   // One store may have completed. Do not retry its write or clear the other draft.
   if(savedForm&&!workflow.disposed){throw new Error('表单记录已保存，配置保存未完成：'+error.message,{cause:error});}
   throw error;
  }
  if(!workflow.disposed){await render();status.setAttribute('role','status');status.textContent='已保存，本页修改下次使用时生效。';}
  return true;
 }
 async function discard(){
  const saved=service.config.read();config=saved;savedFingerprint=JSON.stringify(saved);dirty=false;formDirty=false;formDraft=null;resourceDraft?.dispose?.();resourceDraft=null;preferenceDraft=null;service.workshopDraft?.discard();packageNotices.clear();
  await render();status.setAttribute('role','status');status.textContent='已取消修改，恢复到上次保存的内容。';return true;
 }
 workflow=createDraftWorkflow({
  prompt,hasChanges,save,discard,onSync:syncActions,onReport:report,
  onRunStart:()=>{status.setAttribute('role','status');}
 });
 const {run,route,confirmLeave,saveDraft,discardDraft}=workflow;
 cancel.onclick=discardDraft;saveButton.onclick=saveDraft;closeButton.onclick=()=>route(onClose,{external:true});
 const escape=event=>{if(event.key!=='Escape'||!root.isConnected||prompt.state().open)return;event.preventDefault();event.stopPropagation();void route(onClose,{external:true});};root.addEventListener('keydown',escape);
 search.oninput=()=>{searchQuery=search.value.trim().toLowerCase();void run(render);};
 applyTheme();
 const packageViews=new Set();
 function closePackageViews(){for(const controller of packageViews)controller.abort();packageViews.clear();}
 async function render(){
  if(workflow.disposed)return;
   if(tab==='preferences'&&!preferenceDraft&&service.preferenceEditorSource){const data=await service.preferenceEditorSource();if(workflow.disposed)return;const rows={...preferenceTextRows(data.globalDatabase?.state),...preferenceTextRows(data.database?.state)};preferenceDraft={...data,profileChanges:[],rows,before:structuredClone(rows),globalBefore:structuredClone(preferenceTextRows(data.globalDatabase?.state))};}
  const keepPosition=renderedTab===tab,scrollTop=keepPosition?content.scrollTop:0,preferenceState=keepPosition?preferenceView?.state():undefined;renderedTab=tab;preferenceView=null;
  closePackageViews();content.replaceChildren();resourceDraft?.dispose?.();resourceDraft=null;worldlineDraft?.dispose();worldlineDraft=null;formDraft=null;
  saveButton.textContent='保存更改';cancel.textContent='回退';
  const currentSection=sectionFor(tab),currentTab=tabs.find(([id])=>id===tab);
  if(!embedded)primaryNav.replaceChildren();for(const section of embedded?[]:sections){const b=routeButton(section.label,async()=>{if(section.external)return onAppearance();tab=section.tabs[0][0];await run(render);},section.external);b.dataset.uiPage=section.id;b.setAttribute('aria-current',String(currentSection.id===section.id));const number=el('span',section.number);b.prepend(number);if(currentSection.id===section.id)b.onclick=()=>Promise.resolve(true);primaryNav.append(b);}
  const heading=el('header',null,'tisya-matrix-page-heading'),headingText=el('div');headingText.append(el('small',currentSection.number+' / '+currentSection.label),el('h3',currentTab?.[1]??currentSection.label));heading.append(headingText);content.append(heading);
  if(!embedded&&currentSection.tabs.length>1){const subnav=el('nav',null,'tisya-matrix-subnav');subnav.setAttribute('aria-label',currentSection.label+'页面');for(const [id,name]of currentSection.tabs){const b=routeButton(name,async()=>{tab=id;await run(render);});b.dataset.uiTab=id;if(id===tab)b.onclick=()=>Promise.resolve(true);b.setAttribute('aria-current',String(tab===id));subnav.append(b);}content.append(subnav);}
  const externalGroups={play:[['用户身份',onIdentity],['回复风格规则',onStyleRules]],resources:[['世界书与条件',onWorldbook],['扩展与自动化',onExtensions]],output:[['连接与模型',onConnections],['高级格式',onFormatting]],data:[['玩法表单',onBookTables],['请求检查',onContext],['聊天显示与缓存',onCache],['酒馆与系统',onNative]]};
  const externals=el('div',null,'tisya-matrix-externals');if(!embedded)for(const [name,fn]of externalGroups[currentSection.id]??[])if(typeof fn==='function')externals.append(routeButton(name,fn,true));if(externals.childNodes.length)content.append(externals);
  if(!embedded&&searchQuery){const results=el('div',null,'tisya-matrix-search-results');for(const section of sections)for(const [id,name]of section.tabs)if((section.label+' '+name).toLowerCase().includes(searchQuery)){const b=routeButton(section.label+' · '+name,async()=>{tab=id;searchQuery='';search.value='';await run(render);});results.append(b);}for(const [name,fn]of Object.values(externalGroups).flat())if(typeof fn==='function'&&name.toLowerCase().includes(searchQuery))results.append(routeButton(name,fn,true));if(!results.childNodes.length)results.append(el('p','没有匹配的分类或页面；偏好条目与图鉴仍可使用各自页面内搜索。'));content.append(results);}
  const body=el('section',null,'tisya-sub-card');content.append(body);
  if(tab==='preferences'){
   if(preferenceDraft?.globalDatabase&&service.storyStyles)renderStyleProfiles(document,body,{config,editor:preferenceDraft,service,el,button,changed,redraw:render});
   preferenceView=renderPreferences(document,body,{viewState:preferenceState,config,editor:preferenceDraft,assistant:service.preferenceDraft,openReviewPreferences:service.openReviewPreferences,proposalReview:service.reviewMainProposal,proposalRedraw:service.redrawMainProposal,download,changed:()=>changed(),button,navigationButton:(text,fn)=>routeButton(text,fn,true),field,input,el,historyLimit:()=>service.historyLimit?.()??50,onIdentity,onStyleRules});body.append(button('导入／迁移偏好与标签扩展包',async()=>{tab='packages';await render();}));content.scrollTop=scrollTop;
  }
  if(tab==='resources'){resourceDraft=renderResources(document,body,{config,changed:()=>changed(),button,field,input,el,mediaAtlas:service.mediaAtlas??null,mediaCache:service.mediaCache??null,audio:service.audio??null});if(resourceDraft.isDirty())changed();}
  if(tab==='worldline'){
   if(!service.worldlineConfig)body.append(el('p','世界配置服务尚未接入。'));
   else worldlineDraft=renderWorldlineConfiguration(document,body,{service:service.worldlineConfig,mediaAtlas:service.mediaAtlas??null,changed:()=>changed(),onError,onCreateUser,onSelectUser:onIdentity});
  }
  if(tab==='packages')await renderPackages(body);
  if(tab==='tags'){
   const mode=el('select');mode.className='text_pole';
   mode.append(option('标准格式','standard'),option('官逆兼容 · 纯文本分区','sections'));
   mode.value=config.story.sectionDelivery===true?'sections':'standard';
   mode.oninput=()=>{if(workflow.busy||workflow.disposed)return;config.story.sectionDelivery=mode.value==='sections';changed();};
   body.append(field('本聊天的回复模式',mode),el('p','官逆线路丢开头或吞标签时可试。按分区接收正文，校验结束标记后还原表单。不会自动补发。续写、自定义标签、格式指令不匹配或带工具的请求沿用标准格式。'));

   for(const key of Object.keys(DEFAULT_TAGS))body.append(field(labels[key],input(config.tags[key],value=>config.tags[key]=value)));
  }
  if(tab==='prompts'){
   for(const entry of baseline.prompts){if(entry.marker||!entry.content?.trim()||entry.enabled===false||/^\{\{tisya_/.test(entry.content??''))continue;const details=el('details');details.append(el('summary',entry.name??entry.identifier),field('提示词',input(config.prompts[entry.identifier]??entry.content,value=>config.prompts[entry.identifier]=value,{multi:true})));body.append(details);}
  }
  if(tab==='generation'){
   for(const [key,value]of Object.entries(configuration['生成参数与输出设置'])){if(['prompt_order','prompts'].includes(key)||value&&typeof value==='object')continue;body.append(field(key,input(config.generation[key]??service.generationValues?.()[key]??value,next=>{config.generation[key]=typeof value==='number'?Number(next):typeof value==='boolean'?next==='true':next;},{type:typeof value==='number'?'number':'text',multi:typeof value==='string',rows:3,options:typeof value==='boolean'?['true','false']:undefined})));}
  }
  if(tab==='tables'){
   await renderTables(body);
   if(service.config.migrateLegacy)body.append(button('手动迁移旧版偏好设置',async()=>{if(hasChanges())throw Error('请先保存当前修改。');const result=await service.config.migrateLegacy();config=service.config.read();savedFingerprint=JSON.stringify(config);status.textContent=result.migrated?'偏好已迁移。':'没有需要迁移的偏好。';}));
  }
  syncActions();
 }
 async function renderPackages(body){
  const manager=service.workshopDraft;if(!manager){body.append(el('p','扩展包服务尚未接入。'));return;}
  if(!packageReady){await (manager.ready??manager.refresh)();packageReady=true;if(workflow.disposed)return;}
  const file=el('input');file.type='file';file.accept='.json,.yaml,.yml,.zip,application/json,text/yaml,application/zip';file.hidden=true;file.setAttribute('aria-label','导入扩展包文件');
  file.onchange=()=>run(async()=>{const selected=file.files?.[0];if(!selected)return;let value;
  const sameVisit=service.controller?.captureVisit?.(),current=()=>!workflow.disposed&&sameVisit?.()!==false;
  if(/\.zip$/iu.test(selected.name)){
   if(!service.mediaAtlas?.importAsset)throw Error('统一媒体库尚未接入，ZIP 资源仍未导入');const parsed=await parseWorldlineZip(await selected.arrayBuffer()),locators={};
   for(const resource of parsed.pack.resources){if(!resource.file)continue;const bytes=parsed.assets[resource.file],ext=resource.file.split('.').at(-1).toLowerCase(),mime=resource.kind==='music'||resource.kind==='audio'||['mp3','ogg','wav','m4a','aac','flac'].includes(ext)?'audio/'+(ext==='mp3'?'mpeg':ext):resource.kind==='video'?'video/'+ext:'image/'+ext,file=new File([bytes],resource.file.split('/').at(-1),{type:mime}),kind=['music','ambience','sfx','audio'].includes(resource.kind)?'audio':resource.kind==='video'?'video':'image',saved=await service.mediaAtlas.importAsset({file,name:resource.source_id,kind,licenseSource:'世界整合包 '+parsed.pack.id});locators[resource.source_id]=saved.locator;}
   value=worldlinePackAsWorkshop(parsed.pack,{assets:locators});
  }else{const raw=await selected.text(),yaml=/\.ya?ml$/iu.test(selected.name);value=yaml?worldlinePackAsWorkshop(raw):JSON.parse(raw);}
  if(!value?.format&&value?.entries&&Object.values(value.entries).some(row=>row?.uid!=null&&typeof row.content==='string')){
   if(!current())throw Error('故事已切换，请重新选择世界书');
   if(!document.defaultView.confirm('只将世界书中的世界包定义放入当前故事草稿，普通设定条目请在世界书中导入。确认继续？'))return;
   const name=selected.name;
   const result=await stageWorldlineWorldbooks(manager,{names:[name],current,getContext:()=>({loadWorldInfo:async()=>value}),scope:'story'});
   if(!result.count)throw Error('未找到世界包。纯文字条目请用世界书的「导入文件」。');
   const notices=new Map(result.staged.filter(item=>!item.reused).map(item=>[item.packageId,item.differences]));
   for(const row of manager.list())if(notices.has(row.pack.manifest.id))packageNotices.set(row.recordId,notices.get(row.pack.manifest.id));
   await render();changed();
   status.textContent=result.staged.every(x=>x.reused)?'已存在相同世界包，未重复登记。':'世界包已放入当前故事草稿，请核对并保存。';return;
  }
  const result=await manager.stage(value);if(result.mapping)config=migrateLegacyPreferenceConfiguration(config,value);packageNotices.set(result.recordId,result.differences);await render();changed();});  body.append(button('导入／更新扩展包',()=>file.click()),file);
  const legacy=manager.legacyList();if(legacy.length){const section=el('section',null,'tisya-workshop-legacy');section.append(el('h4','待迁移的旧扩展记录'));for(const row of legacy){const item=el('article');item.append(el('strong',row.name),el('small',row.id),button('迁移为统一内容包',async()=>{const result=await manager.migrateLegacy(row.id,row.scope);packageNotices.set(result.recordId,result.differences);await render();changed();}));section.append(item);}body.append(section);}
  const rows=manager.list();if(!rows.length)body.append(el('p','尚未登记内容包或程序包。'));
  for(const row of rows){
   const card=el('article',null,'tisya-workshop-package'),manifest=row.pack.manifest,heading=el('div');heading.append(el('h4',manifest.name),el('small',manifest.id+' · '+manifest.version+' · '+(row.kind==='native'?'本地程序包':'声明式内容包')));card.append(heading);
   card.append(el('p','发布者：'+(manifest.publisher??'未署名')+'；状态：'+(row.enabled?'待启用／已启用':'已停用')+'；来源 SHA-256：'+row.sourceDigest));
   if(row.kind==='native'){
    card.append(el('p','权限：'+(row.pack.permissions.length?row.pack.permissions.join('、'):'无')+'；权限摘要：'+row.permissionDigest));
    const label=el('label'),check=el('input');check.type='checkbox';check.checked=row.authorization?.accepted===true;check.setAttribute('aria-label','授权 '+manifest.name);label.append(check,el('span','我已核对发布者、代码摘要和上述权限，明确授权此版本'));check.onchange=()=>{manager.authorize(row.recordId,check.checked);changed();void run(render);};card.append(label);
    if(row.previous&&(row.previous.sourceDigest!==row.sourceDigest||row.previous.permissionDigest!==row.permissionDigest))card.append(el('p','代码或权限已变化，旧授权不会继承。'));
   }
   const notices=packageNotices.get(row.recordId);if(notices?.length){const details=el('details');details.open=true;details.append(el('summary','导入／更新差异（'+notices.length+'）'));for(const difference of notices)details.append(el('p',difference));card.append(details);}
   const impact=el('details');impact.append(el('summary','停用与卸载影响'));for(const contribution of row.impact.contributions)impact.append(el('p',contribution.difference));if(row.impact.dependents.length)impact.append(el('p','连带依赖：'+row.impact.dependents.join('、')));impact.append(el('p',row.impact.warning));card.append(impact);
   const actions=el('div',null,'tisya-directory-buttons');actions.append(button('导出源包',()=>download(manifest.id+'.json',row.pack)),button(row.enabled?'停用':'启用',async()=>{manager.setEnabled(row.recordId,!row.enabled);await render();changed();}),button('卸载',async()=>{const current=manager.impact(row.recordId),text='将撤销 '+(current.contributions.length)+' 项贡献'+(current.dependents.length?'，并卸载依赖：'+current.dependents.join('、'):'')+'。故事与聊天数据保留。';if(!document.defaultView.confirm(text))return;manager.remove(row.recordId);packageNotices.delete(row.recordId);await render();changed();}));card.append(actions);
   if(row.kind==='content'&&row.previous&&row.pack.contributions.some(part=>part.point==='worldline.pack')){
    const version=row.previous.pack.manifest.version;
    if(manager.hasChanges())card.append(el('p','草稿尚未保存。可放弃改动后再选择恢复版本。'));
    else actions.append(button('预览恢复上一版 · '+version,async()=>{
     if(!document.defaultView.confirm('将 '+manifest.name+' 从 '+manifest.version+' 恢复到 '+version+' 的草稿。保存后替换包定义，保留已填记录、资源和故事进度。继续预览？'))return;
     const result=await manager.restorePrevious(row.recordId,row.sourceDigest);
     packageNotices.set(row.recordId,result.differences);await render();changed();
    }));
   }
   if(row.kind==='content')for(const part of row.pack.contributions??[]){
    if(part.point!=='worldline.pack')continue;
    const source=row.pack.entries[part.data.pack_ref.slice(6)];
    if(!source||source.entries?.extension_sources)continue;
    actions.append(button('分条导出世界书 · '+(source.name||source.id),()=>{
     if(!document.defaultView.confirm('导出此世界包的全部定义，包括自带条目、表单和前端。不会打包存档、其他贡献、外层依赖、媒体文件或本机资源映射。请核对包内私密内容和外部依赖。导入后请保留全部分条并保持停用。'))return;
     download(source.id+'.worldbook.json',worldlineAsBook(source));
    }));
   }
   if(row.kind==='native'&&row.enabled&&row.authorization?.accepted===true)for(const registration of manager.registrations(manifest.id)){
    if(registration.kind==='tool')card.append(button(registration.title,async()=>{await manager.invoke(registration.key);status.textContent='程序工具已执行：'+registration.title;}));
    else{
     const details=el('details');details.append(el('summary',registration.title));
     let view=null;
     details.addEventListener('toggle',()=>{
      if(view){view.abort();packageViews.delete(view);view=null;}
      if(!details.open||!details.isConnected)return;
      const panel=el('div'),controller=new AbortController();
      view=controller;packageViews.add(controller);details.append(panel);
      controller.signal.addEventListener('abort',()=>panel.remove(),{once:true});
      void run(async()=>{
       if(controller.signal.aborted)return;
       try{await manager.invoke(registration.key,panel,controller.signal);}
       catch(error){if(!controller.signal.aborted)throw error;}
      });
     });
     card.append(details);
    }
   }
   body.append(card);
  }
  body.append(button('从 Matrix 重新扫描',async()=>{if(hasChanges())throw Error('请先保存或回退当前修改。');await manager.refresh();packageNotices.clear();await render();}));
 }
 async function renderTables(body){
  catalog??=await service.catalog();const bundle=await service.export();if(workflow.disposed)return;
  const tools=el('div',null,'tisya-directory-buttons');
  const requireSaved=()=>{if(hasChanges())throw Error('请先使用底部按钮保存或取消本页修改。');};
  {
   const migration=el('details'),numberStatus=el('p');
   const missing=missingFormNumbers(bundle?.state);
   const summaryLabel=missing?'格式转换与迁移 · '+missing+' 张表单待补编号':'格式转换与迁移';
   if(missing)numberStatus.textContent='旧表单缺少修订编号。请先检查并分配编号，再继续生成。';
   migration.append(el('summary',summaryLabel),button('检查待编号的旧表单',async()=>{
    requireSaved();const preview=await service.previewNumberMigration();if(!preview)throw Error('当前聊天尚未绑定');
    numberStatus.replaceChildren('待补编号：'+preview.count+' 张。');
    if(preview.count)numberStatus.append(button('为这批表单分配编号',async()=>{
     requireSaved();await service.reviewAction({...preview,action:'numberForms'});await render();
    }));
   }),numberStatus);
   const backup=el('input'),summary=el('p'),saveCopy=button('导出转换后的存档副本',()=>{if(checkpoint)download('Tisya-migrated-checkpoint.json',checkpoint.bundle);});
   let checkpoint=null;backup.type='file';backup.accept='.json,application/json';backup.setAttribute('aria-label','选择旧存档');saveCopy.hidden=true;
   backup.onchange=()=>run(async()=>{checkpoint=null;saveCopy.hidden=true;summary.textContent='';
    const file=backup.files[0];if(!file)return;
    const converted=convertArchiveCheckpoint(JSON.parse(await file.text()));if(backup.files[0]!==file)return;
    checkpoint=converted;summary.textContent='待补编号 '+converted.newNumbers+' 张，旧版待归档 '+converted.blocked+' 批。副本以当前表单为起点；此前 '+converted.history+' 个日志条目的逐轮撤销保存在原文件。';saveCopy.hidden=false;
   });
   migration.append(el('h4','将旧存档转换为新版起点'),backup,summary,saveCopy);
   const original=el('textarea'),converted=el('textarea'),report=el('p');
   original.setAttribute('aria-label','待转换的旧正文区块');original.placeholder='粘贴带旧标题或 ■、◆ 外包裹的分段正文';
   converted.readOnly=true;converted.setAttribute('aria-label','转换后的正文');converted.hidden=true;
   migration.append(el('h4','正文区块转换'),original,button('转换并预览正文',()=>{
    const result=convertStoryText(original.value);report.textContent=['已转换 '+result.changed+' 处',...result.issues].join('。');converted.value=result.text;converted.hidden=false;
   }),report,converted);body.append(migration);
  }
  if(bundle){
   tools.append(button('同步回合',async()=>{requireSaved();await service.sync();await render();}),button('导出完整存档',async()=>{const current=await service.export();if(!current)throw Error('本会话尚未接入');download('Tisya-chat-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',current);}));
  }else tools.append(button('重试接入当前聊天',async()=>{requireSaved();if(typeof service.ensureBound!=='function')throw Error('当前聊天的自动接入服务尚未就绪');await service.ensureBound();await render();}));
  const archive=service.archiveStatus?.();
  if(archive){const label=archive.status==='saved'?'已同步':archive.status==='error'?'待重试':archive.status==='saving'?'保存中':archive.status==='prepared'?'已准备，待归档':'待归档';body.append(el('p','当前聊天存档：'+(archive.name??'待创建')+' · '+label));body.append(el('p','档案书：'+(archive.dossier_name??'待创建')+'；历史书：'+(archive.history_name??'待创建')));if(archive.error)body.append(el('p','本地数据已保留。'+archive.error));tools.append(button('归档到世界书',async()=>{requireSaved();await service.syncArchive();await render();}));}
  const file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
  file.onchange=()=>run(async()=>{requireSaved();if(file.files[0])await service.import(JSON.parse(await file.files[0].text()));await render();});
  tools.append(button('导入已有新版状态',()=>{requireSaved();file.click();}),file);body.append(tools);
  if(!bundle){body.append(el('p','当前聊天的表单尚未准备完成。'));return;}
  // A mounted book owns its edit permissions, edition stamp and schema.
  // Persisted rows may still exist after the player unloads the book.
  const available=catalog.tables.filter(({id})=>!bundle.state.schema[id]?.book_owner);
  if(!bundle.state.schema[selectedTable]||bundle.state.schema[selectedTable].book_owner){
   selectedTable=available.find(table=>bundle.state.schema[table.id])?.id??'';
   selectedRecord='';
  }
  const schema=bundle.state.schema[selectedTable];if(!schema)throw Error('存档没有可编辑的表单。');
  const tableSelect=el('select');tableSelect.className='text_pole';tableSelect.setAttribute('aria-label','表单');
  for(const table of available)tableSelect.append(option(table.label+' · '+table.id,table.id));tableSelect.value=selectedTable;
  tableSelect.onchange=()=>{const next=tableSelect.value;if(next===selectedTable)return Promise.resolve(true);tableSelect.value=selectedTable;tableSelect.tisyaRefresh?.();return route(async()=>{selectedTable=next;selectedRecord='';await run(render);});};body.append(field('表单',tableSelect));
  const records=bundle.state.tables[selectedTable]??{},record=el('select');record.className='text_pole';record.setAttribute('aria-label','记录');record.append(option('新建记录',''));
  for(const [id,row]of Object.entries(records))record.append(option(recordIdentityLabel(bundle.state,selectedTable,id)??id,id));record.value=selectedRecord;
  record.onchange=()=>{const next=record.value;if(next===selectedRecord)return Promise.resolve(true);record.value=selectedRecord;record.tisyaRefresh?.();return route(async()=>{selectedRecord=next;await run(render);});};body.append(field('记录',record));
  if(selectedRecord&&!records[selectedRecord])throw Error('所选记录已不存在，请重新选择记录。');
  if(selectedTable==='T_PREF_OUTPUT_CONFIG'&&selectedRecord){
   const selected=()=>config.story.outputConfigId===selectedRecord;
   const choose=button(selected()?'当前输出配置':'用作当前输出配置',()=>{config.story.outputConfigId=selectedRecord;changed();choose.textContent='当前输出配置（待保存）';});choose.disabled=selected();body.append(choose);
  }
  const edit=formDraft={tableId:selectedTable,recordId:selectedRecord,before:JSON.stringify(records[selectedRecord]),values:{}};
  for(const spec of schema.fields){
   if(spec.key==='row_uuid'||spec.alias_of)continue;
   const raw=records[selectedRecord]?.values[spec.key],complex=['JSON','ARRAY','OBJECT','REF_LIST','TEXT_LIST','CHILD_REF','BAG','TAGS'].includes(spec.type),value=raw!=null&&typeof raw==='object'?JSON.stringify(raw,null,2):raw;
   const control=input(value,next=>{if(next===String(value??''))delete edit.values[spec.key];else edit.values[spec.key]=next;},{track:'form',multi:complex||['LONGTEXT','LONG_TEXT','TEXT'].includes(spec.type)&&(spec.type!=='TEXT'||String(value??'').length>100),options:spec.enum??spec.options,readOnly:!!spec.read_only});
   control.setAttribute('aria-label',spec.label+' · '+spec.key);body.append(field(spec.label+' · '+spec.key,control));if(spec.description)body.append(el('small',spec.description));
  }
  const warnings=service.latest()?.result?.warnings??[];
  if(warnings.length){const details=el('details');details.append(el('summary','回合提示与失败记录（'+warnings.length+'）'));for(const warning of warnings)details.append(el('pre',JSON.stringify(warning,null,2)));body.append(details);}
 }
 const ready=run(render);
 return {root,ready,state,saveDraft,discardDraft,confirmLeave,settled:()=>workflow.settled(),
  refresh:()=>run(async()=>{if(hasChanges()){status.textContent='当前修改已保留；保存前会核对最新版本。';return false;}config=service.config.read();savedFingerprint=JSON.stringify(config);await render();}),
  requestLeave:()=>{const allowed=workflow.navigating||!workflow.busy&&!hasChanges()&&!prompt.state().open;return {allowed,dirty:hasChanges(),reason:allowed?'':workflow.busy?'配置正在保存或读取':'有未保存的修改'};},
  dispose(){closePackageViews();workflow.dispose();worldlineDraft?.dispose();root.removeEventListener('keydown',escape);if(hostPage&&!hadHostClass){hostPage.classList.remove('tisya-matrix-page');delete hostPage.dataset.uiTheme;}root.inert=false;root.removeAttribute('role');root.removeAttribute('aria-modal');root.replaceChildren();}
 };
}

import {classicPicker,topicEditor} from './extension-topic-editor.js';
import {columnCounts,macroText} from './engine/extension-topics.mjs';
import {MEDIA_USE_LABELS} from './media-contract.js';
import {views,viewLabels,sourceFields,sourcePresets,createSource,duplicateSource,measurePlan,measureSource,
 selectTheater,normalizeSource,channels,levels,realms,memberKinds,setAudience,sourceDetail,audienceField} from './engine/extension-sources.mjs';
import {THEATER_CAST,THEATER_TIMELINES} from './engine/theater.mjs';
import {addSourceBook,parseSourceBook,serializeSourceBook,asWorldbook,readSourceFile,builtinSourceBook} from './engine/extension-source-book.mjs';
import {SOURCE_PACK_YAML} from './engine/extension-source-defaults.mjs';
const css=[
 '.tisya-sources-panel .tisya-audience-picker{margin:8px 0;overflow-wrap:anywhere}',
 '.tisya-sources-panel .tisya-audience-picker button{min-height:36px;padding:6px 10px;line-height:1.45;white-space:normal;overflow-wrap:anywhere}',
 '.tisya-sources-panel .tisya-audience-picker button[aria-pressed=true]{border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor;font-weight:700}',
 '.tisya-sources-panel .tisya-audience-list{display:flex;flex-flow:row wrap;gap:6px;margin:8px 0}',
 '.tisya-sources-panel .tisya-audience-list button{flex:0 1 auto;border-radius:18px}',
 '.tisya-topics-panel-row{border-block-start:1px solid var(--edge,#8886);padding:10px 0;margin:8px 0}',
 '.tisya-topics-macros,.tisya-topics-panel{margin:10px 0;overflow-wrap:anywhere}',
 '.tisya-topics-macros button,.tisya-topics-panel button{font-size:14px;padding:6px 10px;min-height:36px}',
 '.tisya-topics-macros small,.tisya-topics-panel small{display:block;white-space:pre-wrap;margin:4px 0}',
 '.tisya-sources-panel .ts-source-tip{display:grid;gap:.35em;padding:.7em .85em;background:#f5c87912;border-inline-start:3px solid #debd82;color:#f3d398;line-height:1.55}',
 '.tisya-sources-panel{color:#193f40;background:#fffdf6;color-scheme:light;text-shadow:none;font:14px/1.55 system-ui,sans-serif;border:1px solid #b4c4b9;border-radius:12px;padding:12px;margin:0 0 12px;min-width:0;overflow-wrap:anywhere}',
 '.tisya-sources-panel *{box-sizing:border-box;min-width:0;max-width:100%;white-space:normal}',
 '.tisya-sources-panel .tisya-sources-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:7px 0}',
 '.tisya-sources-panel .tisya-sources-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(118px,100%),1fr));gap:8px;margin:6px 0}',
 '.tisya-sources-panel :is(b,strong,summary,span,label,small,output){color:#193f40!important;text-shadow:none!important}',
 '.tisya-sources-panel strong{font-size:17px;font-family:serif}',
 '.tisya-sources-panel :is(label,summary){display:block;margin:4px 0;line-height:1.6;font-weight:500}',
 '.tisya-sources-panel summary{display:list-item;min-height:36px;cursor:pointer;padding:5px 0;font-weight:650}',
 '.tisya-sources-panel :is(button,input:not([type=checkbox]),select,textarea){height:auto;max-width:100%;padding:7px 9px;min-height:37px;font:inherit;border-radius:7px;border:1px solid #b8c6bf;box-shadow:none!important;color:#173e3d!important;background:#fff!important;text-shadow:none!important}',
 '.tisya-sources-panel :is(input:not([type=checkbox]),select,textarea){display:block;width:100%;margin-top:2px;white-space:pre-wrap}',
 '.tisya-sources-panel input[type=checkbox]{width:17px;height:17px;vertical-align:middle;accent-color:#166767;margin-right:6px}',
 '.tisya-sources-panel :is(button,select,summary){cursor:pointer}',
 '.tisya-sources-panel button[aria-pressed=true],.tisya-sources-panel button[data-source-save]{background:#176768!important;color:#fffdf6!important;border-color:#176768}',
 '.tisya-sources-panel button:hover{border-color:#976a29}',
 '.tisya-sources-panel details{background:transparent;padding:5px 0;border:0;border-top:1px solid #d7dbce;border-radius:0;margin:6px 0}',
 '.tisya-sources-panel small{font-size:13px;display:block;line-height:1.5}',
 '.tisya-sources-panel output{display:block;background:#eef3ea;border-inline-start:3px solid #b98d44;padding:8px;margin:9px 0;font-variant-numeric:tabular-nums}',
 '.tisya-sources-panel [role=status]{color:#8b5019!important;line-height:1.6;font-weight:600}',
 '.tisya-sources-panel [inert]{pointer-events:none;opacity:.65}',
 '.tisya-sources-panel button:focus-visible{outline:2px solid #925f12;outline-offset:2px}'
].join('\n')+`
.tisya-world-panel .tisya-sources-panel[data-entry-view]{
 color-scheme:dark;color:var(--ivory);background:transparent;padding:0;border:none;font:inherit;line-height:1.6
}
.tisya-sources-panel[data-entry-view] :is(b,strong,summary,label,span,small,output){color:var(--ivory)!important}
.tisya-sources-panel[data-entry-view] :is(small,output){color:var(--jade)!important;line-height:1.6;font-size:14px}
.tisya-sources-panel[data-entry-view] :is(output,details){background:transparent;border-color:var(--edge);margin:10px 0}
.tisya-sources-panel[data-entry-view] :is(button,input:not([type=checkbox]),select,textarea){
 background:var(--deep,#001c16)!important;border-color:#4b6f60;color:var(--ivory)!important;min-height:42px;font-size:15px
}
.tisya-sources-panel[data-entry-view] :is(label,summary){margin-block:8px}
.tisya-sources-panel[data-entry-view] :is(summary,h3){font:600 17px/1.6 var(--tisya-title-font,serif);margin-top:14px}
.tisya-sources-panel[data-entry-view] :is([role=status],button[aria-pressed=true]){color:var(--gold)!important}
.tisya-sources-panel[data-entry-view] button[aria-pressed=true]{background:#153b30!important;border-color:#d7b36b}
.tisya-sources-panel[data-entry-view] button[data-source-save]{color:#10271c!important;background:#f6d688!important;border-color:#f6d688;margin-left:auto}
.tisya-sources-panel[data-entry-view] [role=status]:not(:empty){position:sticky;top:0;z-index:1;background:var(--base);padding:6px 0}
.tisya-sources-panel[data-entry-view] .tisya-sources-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.tisya-sources-panel[data-entry-view] .tisya-sources-row:last-child [data-source-save]{margin:0 auto 0 0}
.tisya-world-panel .tw-ext-hub{width:min(100%,780px);margin:0 auto;min-width:0;padding:6px 0 16px}
.tisya-world-panel .ts-unified .ts-top{display:flex;align-items:center;gap:5px;position:sticky;top:0;z-index:4;background:var(--base,#082720);padding:9px 0;border-bottom:1px solid var(--edge,#816e48)}
.ts-unified .ts-top b{margin-right:auto;font-size:16px;letter-spacing:.06em}
.ts-unified .ts-top button{padding:6px 9px;margin:0!important;white-space:nowrap}
.ts-unified .ts-box{display:block;padding:10px 13px;margin:10px 0;border:1px solid var(--edge,#91764e70);border-radius:13px;background:color-mix(in srgb,var(--jade,#90caa6) 4%,transparent)}
.ts-unified .ts-line{flex-wrap:nowrap!important;margin:0!important}
.ts-unified[data-entry-view] button.ts-title{display:flex;align-items:center;justify-content:space-between;flex:1;gap:8px;width:100%;padding:3px 0;text-align:left;box-shadow:none!important;border:0;background:transparent!important}
.ts-title span:first-child{display:grid;gap:2px}
.ts-title span:last-child{flex:none;font-size:14px}
.ts-title b{font:600 18px/1.55 var(--tisya-title-font,serif)}
.ts-unified .ts-line label.ts-switch{display:flex;margin:0 0 0 6px;font-size:0;align-items:center}
.ts-unified .ts-switch input[type=checkbox]{appearance:none!important;-webkit-appearance:none!important;background:#365047!important;border:1px solid #9bb5a2!important;border-radius:15px!important;width:44px!important;height:26px!important;min-height:0!important;box-shadow:none!important;cursor:pointer;margin:0;padding:3px!important}
.ts-unified .ts-switch input[type=checkbox]:before{content:"";display:block;width:18px;height:18px;background:#fff8df;border-radius:100%;transform:none}
.ts-unified .ts-switch input[type=checkbox]:checked{background:#ab8133!important;border-color:#f5d393!important}
.ts-unified .ts-switch input[type=checkbox]:checked:before{transform:translateX(18px)}
.ts-unified .ts-switch input[type=checkbox]:after{display:none}
.ts-unified .ts-switch input:focus-visible{outline:2px solid var(--gold);outline-offset:3px}
.ts-unified[data-entry-view] .ts-box>.tisya-sources-grid label{display:grid;gap:4px;margin:4px 0;font-size:13px}
.ts-unified .ts-inline{border-top:1px solid var(--edge);padding-top:4px}
.ts-unified .ts-top{flex-wrap:wrap}
.ts-unified .ts-top [role=status]{position:static!important;flex:0 0 100%;font-size:13px;padding:3px!important}
.ts-unified .ts-top [role=status]:empty{display:none}
.tisya-world-drawer .tisya-world-panel[data-tab=extras]>main:has(.tw-ext-hub){padding:0;background:var(--base)}
.ts-unified .ts-top+small{display:block;padding:8px 2px}
@media(max-width:370px){.ts-unified .ts-top b{font-size:0}.ts-unified .ts-top b:before{content:"扩展";font-size:15px}.ts-unified .ts-box{padding:8px}}

`;
const copy=value=>structuredClone(value);
function deliverySummary(draft,view,active){
 const plan=draft[view],c=draft.controls,route=c.routes[view],place=c.positions[view];
 if(!plan.enabled)return '未开启';
 if(route==='off')return '更新去向已关闭，请选择随正文或辅助合批';
 if(!active)return '当前预设未接入缇斯亚';
 let rows;
 try{rows=plan.sources.filter(s=>s.enabled&&columnCounts(s).total>0)}catch{return '请核对栏目和份数'}
 if(!rows.length)return !plan.sources.length?'尚未使用模板':plan.sources.some(s=>s.enabled)?'生成量为 0':'没有开启的来源';
 if(place.startsWith('off-'))return view==='theater'?'已隐藏，正文不会生成小剧场':'面板已隐藏，请选择显示位置';
 if(rows.every(s=>s.show===0))return '全部来源的显示上限为 0';
 const lane=route==='main'?'随正文':c.paused?'合批已暂停':c.every?'每 '+c.every+' 轮合批':'手动合批';
 return lane+' · '+(place==='ball'?'旅程':'正文下方')+' · '+rows.length+' 组';
}
const data=(n,key,value='')=>{n.dataset[key]=String(value);return n};
const estimate=x=>x.posts+' 帖 · '+x.replies+' 回 · '+x.lines+' 条弹幕 · 约 '+x.min+'–'+x.max+' 字';
const toggle=(items,k,on)=>on?[...new Set([...items,k])]:items.filter(x=>x!==k);
export function mountExtensionSources(document,root,{entry=null,openEntry=null,center=null,activePreset=()=>true,onReadLatest=null,onWorld=()=>{},service,listBooks,readBulletins,scanBooks=async()=>[],activePacks=()=>[],onAvailability=()=>{}}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const panel=el('section',null,'tisya-sources-panel'),body=el('div'),status=el('div');
 panel.setAttribute('aria-label','扩展区块来源');status.setAttribute('role','status');
 panel.append(el('style',css));
 if(entry){
  panel.dataset.entryView=entry;
  panel.append(status,body);
 }else panel.append(el('strong','扩展区块 · 来源'),body,status);
 root.replaceChildren(panel);
 let alive=true,busy=false,pending=Promise.resolve(),draft=null,baseline=null,undo=[],materials=[],view=views.includes(entry)?entry:'forum',books=[],expanded=false;
 const topicPages=new Map(),chosen={},openPanels=new Set();
 let base=null,lens=null,names=null,selectedBook='',pasted='';
 const dirty=()=>!!draft&&JSON.stringify(draft)!==JSON.stringify(baseline);
 const row=(...nodes)=>{const box=el('div',null,'tisya-sources-row');box.append(...nodes);return box};
 const grid=(...nodes)=>{const box=el('div',null,'tisya-sources-grid');box.append(...nodes);return box};
 const report=e=>{if(alive&&!draft){onAvailability(false);onWorld(e.code==='AUDIENCE_WORLD_CHOICE'?{kind:'choice'}:null);}if(alive)status.textContent=(e.code?e.code+' · ':'')+(e.message||'操作未完成')};
 function act(fn){
  if(!alive||busy)return;
  busy=true;body.setAttribute('inert','');status.textContent='正在处理…';
  pending=Promise.resolve().then(fn).then(text=>{if(alive)status.textContent=text??''}).catch(report).finally(()=>{
   busy=false;body.removeAttribute('inert');
  });
 }
 function button(label,run,key,value,pressed){
  const b=el('button',label);b.type='button';if(key)data(b,key,value);if(pressed!=null)b.setAttribute('aria-pressed',String(pressed));
  b.onclick=()=>{if(!alive||busy)return;status.textContent='';try{run()}catch(e){report(e)}};return b;
 }
 function section(key,label,...children){
  const d=el('details');d.open=openPanels.has(key);d.append(el('summary',label),...children);
  d.ontoggle=()=>{if(body.contains(d))d.open?openPanels.add(key):openPanels.delete(key)};return d;
 }
 function change(update,draw=true){
  undo.push(copy(draft));if(undo.length>(center?12:40))undo.shift();
  update();status.textContent='有未保存的修改';if(draw)render();
 }
 function check(label,checked,fn,key){
  const n=el('input');n.type='checkbox';n.checked=checked;if(key)data(n,'sourceField',key);
  n.onchange=()=>{if(!busy)change(()=>fn(n.checked))};
  const l=el('label');l.append(n,document.createTextNode(label));return l;
 }
 function select(label,value,options,fn,key){
  const n=el('select');if(key)data(n,'sourceField',key);
  for(const [id,text]of Object.entries(options)){const o=el('option',text);o.value=id;n.append(o)}
  n.value=value;n.onchange=()=>{if(!busy)change(()=>fn(n.value))};
  const l=el('label',label);l.append(n);return l;
 }
 const leave=()=>busy?{allowed:false,reason:'正在读写扩展来源'}:dirty()?{allowed:false,reason:'请先保存或放弃扩展修改'}:{allowed:true};
 function load(){act(async()=>{
  const value=await service.read({initialize:!!center});if(!alive)return;
  onWorld(service.world?.());onAvailability(true);draft=value;baseline=copy(value);undo=[];books=[];pasted='';names=null;materials=service.materials?.()??[];expanded=true;render();
 })}
 function add(s){
  const plan=draft[view];if(entry)openPanels.delete('add-'+view);plan.sources.push(s);chosen[view]=s.id;
  if(view==='theater')selectTheater(plan,s.id);
  else if(plan.sources.length===1&&!draft.controls)plan.enabled=true;
  if(draft.controls&&s.enabled)enablePlan(true);
 }
 function enablePlan(on,k=view){
  const plan=draft[k];plan.enabled=on;
  if(!on||!draft.controls)return;
  if(!plan.sources.length){
   const first=createSource(k,0);plan.sources.push(first);chosen[k]=first.id;
  }
  if(!plan.sources.some(s=>s.enabled))(plan.sources.find(s=>s.id===chosen[k])??plan.sources[0]).enabled=true;
  if(draft.controls.routes[k]==='off')draft.controls.routes[k]='main';
 }
 function save(){act(async()=>{
  const saved=await service.save(draft);if(!alive)return;
  onWorld(service.world?.());draft=saved;baseline=copy(saved);undo=[];render();return '已保存到当前世界';
 })}
 function download(asBook,builtin=false){
  const raw=builtin?SOURCE_PACK_YAML:serializeSourceBook(draft),win=document.defaultView;
  const blob=new win.Blob([asBook?JSON.stringify(asWorldbook(raw),null,2):raw],{type:asBook?'application/json':'application/yaml'});
  const a=el('a');a.href=win.URL.createObjectURL(blob);a.download='tisya-sources'+(builtin?'-basic':'')+(asBook?'.json':'.yaml');
  body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(a.href),1000);
 }
 function useTemplate(t){
  const plan=draft[view],prior=plan.sources.find(s=>s.origin?.id===t.id&&s.origin.version===t.version);
  if(draft.controls&&prior){
   chosen[view]=prior.id;
   if(view==='theater')selectTheater(plan,prior.id);else prior.enabled=true;
   enablePlan(true);return;
  }
  const s=duplicateSource(t);s.name=t.name;s.enabled=true;s.origin={id:t.id,version:t.version};add(s);
 }
 function starters(){
  const bar=row(el('b','内置来源'),...realms.map(realm=>button(realm,()=>{
   lens=lens===realm?null:realm;
   if(lens&&!base)base=builtinSourceBook();
   render();
  },'sourceLens',realm,lens===realm)));
  const block=el('div');
  const classic=classicPicker({view,el,row,section,button,page:topicPages,macro:service.macro?.(),use:t=>change(()=>{
   const prior=draft[view].sources.find(s=>s.origin?.id===t.id&&s.origin.version===t.version);
   if(prior){chosen[view]=prior.id;openPanels.delete('add-'+view);return}
   useTemplate(t);
  })});
  block.append(classic,bar);
  if(!lens){block.append(el('small','选择视角，添加玩家、读者、观众或同世界人物。'));return block}
  const cards=grid();
  for(const t of base.sources.filter(x=>x.view===view&&x.realm===lens)){
   const b=button('＋ '+t.members[0],()=>change(()=>useTemplate(t)),'sourceStarter',t.members[0]);
   b.append(el('small',t.name));b.title=t.focus??sourceDetail(t);
   cards.append(b);
  }
  block.append(cards,el('small','添加后可混选成员。视角只影响写法，知情范围单独设置。'));
  return block;
 }
 function profile(current){
  const group=el('div'),key=audienceField(view);
  const options={'':'自定义',...Object.fromEntries(realms.map(x=>[x,x]))};
  group.append(select('来源视角',current.realm??'',options,value=>{
   setAudience(current,value,current.members??[value==='高维'?'观众':'同世界人物']);
  },'realm'));
  if(current.realm){
   const choices=row(el('b','成员 · 可多选'));
   for(const member of memberKinds){
    const l=check(member,current.members.includes(member),on=>setAudience(current,current.realm,toggle(current.members,member,on)),'member');
    const n=l.querySelector('input');n.value=member;
    n.disabled=n.checked&&current.members.length===1;choices.append(l);
   }
   group.append(choices,el('small',view==='theater'?'成员决定讲述角度。实际出场人物仍由角色范围和时间线决定。':'成员说明发言身份。高维不自动获得未公开的信息。'));
   group.append(data(el('small',current[key]),'sourceIdentityPreview'));
  }
  return group;
 }
 function library(){
  const preview=read=>act(async()=>{
   if(books.length){books=[];openPanels.add('books');render()}
   return stage(await read());
  });
  const stage=found=>{
   if(!alive)return;
   books=found;openPanels.add('books');render();
   return books.length?'共 '+books.length+' 份来源包。核对后加入模板，再保存。':'没有找到来源包。请核对世界书条目是否停用。';
  };
  const file=el('input');file.type='file';file.accept='.yaml,.yml,.json';file.setAttribute('aria-label','导入来源文件');
  file.onchange=()=>{const f=file.files?.[0];if(!f)return;preview(async()=>{
   if(f.size>2000000)throw Error('请导入 2 MB 以内的来源文件。');
   return readSourceFile(await f.text());
  })};
  const scan=button(names?'刷新书名':'读取世界书',()=>act(async()=>{
   if(!listBooks)return stage(await scanBooks());
   const found=await listBooks();if(!alive)return;
   names=found;selectedBook=names.includes(selectedBook)?selectedBook:names[0]??'';
   books=[];openPanels.add('books');render();
   return names.length?'选择要载入的世界书。':'没有可选的世界书。';
  }),'sourceScan');
  const loaded=button('读取已加载的世界包',()=>preview(()=>activePacks().filter(p=>p.entries?.extension_sources).map(parseSourceBook)),'sourcePackages');
  const box=section('books','世界书与 YAML',el('small','来源包只登记写法和数量。不会替你开启区块、改选成员或授予秘密权限。'),row(scan,loaded));
  if(names?.length){
   const picker=data(el('select'),'sourceBookName');picker.setAttribute('aria-label','选择世界书');
   for(const name of names){const opt=el('option',name);opt.value=name;picker.append(opt)}
   picker.value=selectedBook;
   picker.onchange=()=>{selectedBook=picker.value;books=[];openPanels.add('books');render()};
   box.append(picker,button('载入所选世界书',()=>preview(()=>scanBooks([selectedBook])),'sourceLoadBook'));
  }
  const paste=data(el('textarea'),'sourceText');paste.rows=4;paste.maxLength=2000000;
  paste.setAttribute('aria-label','粘贴 YAML 或世界书 JSON');paste.value=pasted;
  paste.oninput=()=>{
   pasted=paste.value;
   if(books.length){
    books=[];
    for(const stale of box.querySelectorAll('[data-source-preview]'))stale.remove();
   }
  };
  box.append(el('small','选择 YAML 或世界书 JSON 文件。只读取停用的来源条目。'),file,
   section('paste','粘贴 YAML 或世界书 JSON',paste,button('预览内容',()=>preview(()=>readSourceFile(pasted)),'sourceParse')));
  for(const book of books){
   const list=el('div');
   for(const s of book.sources){
    const count=s.view==='theater'?s.length+' 字':s.view==='danmaku'?s.count+' 条':s.posts+' 帖 · '+(s.distribution==='per_post'?'每帖':'合计')+s.replies+' 回';
    list.append(el('small',viewLabels[s.view]+' · '+s.name+'　'+count+'　'+(s.direction??[s.identity,s.focus].filter(Boolean).join(' · '))));
   }
   const previewCard=data(el('div'),'sourcePreview');box.append(previewCard);
   previewCard.append(el('b',(book.book?book.book+' / ':'')+book.name+'　v'+book.version),list,button('加入 '+book.sources.length+' 个模板',()=>{
    const next=addSourceBook(draft,book);
    const n=views.reduce((sum,v)=>sum+next[v].templates.length-draft[v].templates.length,0);
    books=books.filter(x=>x!==book);
    if(n){change(()=>{draft=next});status.textContent='新增 '+n+' 个模板，保存来源后可选用。'}
    else{render();status.textContent='这些模板已经登记。'}
   },'sourceImport'));
  }
  box.append(row(button('导出 YAML',()=>download(false),'sourceYaml'),button('导出世界书',()=>download(true),'sourceBook')),
   row(button('基础 YAML',()=>download(false,true),'sourceBaseYaml'),button('基础世界书',()=>download(true,true),'sourceBaseBook')));
  return box;
 }

 let focus=center?.focus??'',definitions=null,receipts=null,penRole='';
 focus=({mail:'letter',handset:'phone',position:'positions',presentation:'other',templates:''})[focus]??focus;
 function history(page=0){act(async()=>{receipts=await readBulletins(page);if(alive)render()})}
 function readBooks(){act(async()=>{definitions=await service.definitions();if(alive)render()})}
 function render(){
  if(!center||!draft?.controls?.mail)return renderEditor();
  const c=draft.controls,info=service.info(),p=c.mail.prefs;
  const label={...info.labels,phone:'手机消息',news:'新闻',messages:'近日留言',notice:'公告',rumor:'风闻',settlement:'结算展示'};
  const routes={main:'随正文',aux:'辅助合批',off:'关闭'},locations={ball:'收入旅程',floor:'心声下方','off-ball':'隐藏旅程','off-floor':'隐藏正文下方'};
  panel.dataset.entryView=focus||'templates';panel.classList.add('ts-unified');
  const editor=el('div',null,'ts-inline');
  body.replaceChildren();
  if(views.includes(focus)){
   view=focus;renderEditor();editor.append(...body.children);
  }
  function reveal(k){
   const before=body.querySelector('[data-section="'+k+'"]')?.getBoundingClientRect().top;
   focus=k===focus?'':k;
   if(focus==='history')return history();
   if(focus==='other'&&!definitions)return readBooks();
   render();
   const after=body.querySelector('[data-section="'+k+'"]')?.getBoundingClientRect().top;
   const scroll=root.closest('main');
   if(scroll&&before!=null&&after!=null)scroll.scrollTop+=after-before;
  }
  const title=(k,hint)=>{
   const n=button(label[k],()=>reveal(k),'entry',k);
   n.className='ts-title';n.setAttribute('aria-expanded',String(focus===k));
   const desc=el('span');desc.append(el('b',label[k]),el('small',hint));
   n.replaceChildren(desc,el('span',focus===k?'收起':'设置'));return n;
  };
  function input(name,value,fn,key,max=100,type='number'){
   const l=el('label',name),n=el(type==='textarea'?'textarea':'input');n.dataset.setting=key;
   if(type!=='textarea')n.type=type;
   if(type==='number'){n.min='0';n.max=String(max);n.step='1'}else n.maxLength=max;
   n.value=value??'';let editing=false;
   n.oninput=()=>{
    if(busy)return;
    if(!editing){undo.push(copy(draft));if(undo.length>12)undo.shift();editing=true}
    fn(type==='number'?(n.value===''?null:Number(n.value)):n.value);status.textContent='有未保存的修改';
   };n.onblur=()=>{editing=false};
   l.append(n);return l;
  }
  function placement(k){
   const l=select('位置',c.positions[k],locations,v=>{c.positions[k]=v},'position-'+k);
   l.querySelector('select').setAttribute('aria-label',label[k]+'显示位置');return l;
  }
  function option(k){
   const value=(views.includes(k)&&!draft[k].enabled||c.other[k]&&!c.other[k].enabled)?'off':c.routes[k];
   const l=select('生成',value,routes,v=>{
    c.routes[k]=v;
    if(views.includes(k))enablePlan(v!=='off',k);
    if(c.other[k])c.other[k].enabled=v!=='off';
   },'route-'+k);
   l.querySelector('select').setAttribute('aria-label',label[k]+'生成去向');return l;
  }
  function flip(k,on){
   if(k==='letter')p.enabled=on;
   else{
    if(views.includes(k))enablePlan(on,k);
    if(on&&c.routes[k]==='off')c.routes[k]='main';
    if(!on&&k==='phone')c.routes.phone='off';
   }
   if(on&&c.positions[k]?.startsWith('off-'))c.positions[k]=c.positions[k].slice(4);
  }
  const checked=k=>k==='letter'?p.enabled:c.routes[k]!=='off'&&(draft[k]?.enabled??true);
  const top=el('div',null,'ts-top');
  top.append(el('b','扩展设置'),button('撤销',()=>{if(undo.length){draft=undo.pop();render()}},'sourceUndo'),
   button('重读',()=>{if(!dirty()||document.defaultView.confirm('放弃本页所有未保存的修改？')){definitions=null;receipts=null;load()}},'templateReload'));
  const apply=button('保存全部',save,'templateSave');apply.dataset.sourceSave='';top.append(apply,status);
  body.append(top);
  if(!activePreset())body.append(el('small','当前预设未接入缇斯亚，启用后也无法随正文生成。'));
  const list=el('div',null,'ts-stack');
  for(const k of [...views,'letter','phone']){
   const box=el('section',null,'ts-box');box.dataset.section=k;
   const on=checked(k),enabled=check('开启'+label[k],on,v=>flip(k,v),'enabled-'+k);
   enabled.className='ts-switch';enabled.querySelector('input').setAttribute('aria-label','开启'+label[k]);
   const hint=views.includes(k)?deliverySummary(draft,k,activePreset()):
    !on?'已关闭':c.positions[k].startsWith('off-')?'已隐藏':k==='letter'?
     info.bound?'每轮来信 '+p.letterChance+'%':'可先设规则，绑定主控与世界后收寄':routes[c.routes.phone];
   const line=row(title(k,hint),enabled);line.classList.add('ts-line');box.append(line);
   if(k==='letter')box.append(grid(placement(k),select('模式',p.mode,{journey:'旅程通讯',pen:'纯笔友信箱'},v=>p.mode=v,'mail-mode')));
   else box.append(grid(option(k),placement(k)));
   if(views.includes(k)){
    const names=draft[k].sources.filter(s=>s.enabled).map(s=>s.name).join('、')||'未选来源';
    const summary=el('small',(on?'当前来源':'已保留')+' · '+names);
    summary.style.overflowWrap='anywhere';box.append(summary);
   }
   if(focus===k){
    if(views.includes(k))box.append(editor);
    if(k==='letter'){
     const contacts=Object.fromEntries(info.contacts.map(x=>[x.id,x.name]));
     box.append(grid(
      select('收信范围',p.range,{all:'所有人',followed:'关注对象',met:'互动过的对象'},v=>p.range=v,'mail-range'),
      select('回复速度',p.speed,{fast:'快 · 1 段',normal:'平常 · 3 段',slow:'慢 · 6 段'},v=>p.speed=v,'mail-speed'),
      input('来信概率 %',p.letterChance,v=>p.letterChance=v,'letterChance'),
      input('礼物概率 %',p.giftChance,v=>p.giftChance=v,'giftChance'),
      select('寄件人',p.senderId,{'':'自动选择',...contacts},v=>p.senderId=v,'mail-from'),
      select('收件人',p.recipientId,{'':'当前主控',...contacts},v=>p.recipientId=v,'mail-to')));
     box.append(row(...Object.entries({personal:'私人来信',notice:'事务通知',work:'工作委托',anonymousSender:'寄件人匿名',anonymousRecipient:'收件人匿名'}).map(([id,text])=>check(text,p[id],v=>p[id]=v,'mail-'+id))));
     const fonts=Object.fromEntries((center.fonts?.()??[]).map(x=>[x.id,x.name]));
     box.append(grid(select('信纸',c.mail.paper,{vellum:'西幻羊皮纸',letter:'东方信笺',signal:'近未来面板'},v=>c.mail.paper=v,'paper'),
      select('字迹',c.mail.fonts.defaultId,{'':'默认字体',...fonts},v=>c.mail.fonts.defaultId=v,'font')));
     if(info.contacts.length&&Object.keys(fonts).length){
      const who=select('专属字迹',penRole,{'':'选一位联系人',...contacts},()=>{},'pen-role');
      const n=who.querySelector('select');n.onchange=()=>{penRole=n.value;render()};
      box.append(grid(who,...(penRole?[select('字体',c.mail.fonts.byRole[penRole]||'',{'':'默认字迹',...fonts},v=>{if(v)c.mail.fonts.byRole[penRole]=v;else delete c.mail.fonts.byRole[penRole]},'pen-font')]:[])));
     }
    }
    if(k==='phone')box.append(el('small','随正文只更新已安装或卡片自带的资讯应用。没有资讯应用时，只处理你主动排队的待回私聊。'),
     button('打开手机查看消息',()=>center.openPhone(),'entry','handset'));
   }
   list.append(box);
  }
  body.append(list);
  function group(k,name,desc,paint){
   label[k]=name;
   const box=el('section',null,'ts-box');box.dataset.section=k;box.append(title(k,desc));body.append(box);
   if(k===focus)paint(box);
  }
  const extra=Object.keys(c.positions).filter(k=>!['forum','danmaku','theater','letter','phone'].includes(k));
  if(extra.length)group('positions','其他面板位置',extra.length+' 个已注册区块',box=>{
   for(const k of extra)box.append(grid(el('b',label[k]||k),placement(k)));
  });
  group('other','新闻、留言与其他区块','内容定义、启停、去向和排版',box=>{
   if(!definitions){box.append(button('读取定义',readBooks));return}
   otherEditor(box,{c,definitions,option,check,select,input,el,grid,row,label});
  });
  const connection=info.connections.find(x=>x.id===c.api?.connection);
  const auto=Object.entries(c.routes).filter(([k,v])=>v==='aux'&&(c.other[k]?.enabled??draft[k]?.enabled??true)).length;
  group('schedule','辅助合批',(!connection?'未选连接':connection.name)+' · '+(c.paused?'已暂停':c.every?'每 '+c.every+' 轮':'仅手动'),box=>{
   const choices=Object.fromEntries(info.connections.map(x=>[x.id,x.name]));
   if(c.api&&!connection)choices[c.api.connection]='原连接已失效';
   box.append(select('手机与合批共用连接',c.api?.connection??'',{'':'不使用辅助连接',...choices},v=>{
    c.api=v?{connection:v,model:info.connections.find(x=>x.id===v)?.model??''}:null;if(!v)c.every=0;
   },'batch-connection'));
   if(c.api)box.append(input('模型 · 留空沿用连接',c.api.model,v=>c.api.model=v.trim(),'model',160,'text'));
   box.append(input('每 N 轮合批 · 0 为手动',c.every,v=>c.every=v,'every',999),
    el('small','只计已采纳的回合。周期大于 0 会按周期自动请求并可能计费。合批将已采纳正文和选中资料发给上述连接。切换连接也影响手机。'));
   if(c.paused)box.append(el('small','上次合批失败，自动更新已暂停。请在手机手动合批成功后恢复。'));
   box.append(button('查看待回短信与手动合批',()=>center.openBatch(),'openBatch'));
  });
  if(auto)body.append(el('small',auto+' 个区块选择了辅助合批。'+(!connection?'请在「辅助合批」选择连接。':c.every?'按已设置周期发送本轮正文，可能产生费用。':'当前只在手动合批时发送。')));
  group('history','合批记录','只读取本档可见的回执',box=>{
   if(!receipts){box.append(button('加载记录',()=>history()));return}
   if(!receipts.rows.length)box.append(el('small','本页暂无记录。'));
   for(const item of receipts.rows){
    const card=section('history-'+item.origin.count,'第 '+item.origin.count+' 轮');
    if(item.missingItems)card.append(el('small','有 '+item.missingItems+' 项缺少可用回文，未自动补跑。'));
    for(const value of item.items)card.append(el('b',value.label),el('p',value.text));box.append(card);
   }
   if(receipts.page)box.append(button('较早',()=>history(receipts.page-1)));
   if(receipts.page<receipts.last)box.append(button('较新',()=>history(receipts.page+1)));
  });
  if(center.maintenance)body.append(row(...[['refresh','缇斯亚刷新'],['reload','酒馆刷新'],['health','性能检测']].map(([key,name])=>button(name,()=>{
   if(key!=='health'&&dirty()){status.textContent='请先保存或重读设置';return}
   Promise.resolve(center.maintenance(key)).then(v=>{if(alive&&v)status.textContent=v}).catch(report);
  },'hubTool',key))));
 }

 function otherEditor(box,{c,definitions,option,check,select,input,el,grid,row,label}){
  const names={text:'文字',transfer:'转账',voice:'语音',image:'图片',news:'新闻',notice:'公告',rumor:'风闻',settlement:'结算'};
  for(const [k,p] of Object.entries(c.other)){
   const card=section('other-'+k,label[k]+(p.enabled&&c.routes[k]!=='off'?' · 已启用':' · 关闭'));box.append(card);
   const list=definitions.filter(x=>x.definition.kind==='extension'&&x.definition.view===k);
   const styles=definitions.filter(x=>x.definition.kind==='presentation'&&x.definition.views.includes(k));
   function bind(prefix,entry){
    for(const key of ['book','uid','digest'])p[prefix+'_'+key]=entry?String(entry.source[key]):null;
    if(prefix==='extension'&&entry){
     if(!p.enabled_kinds.length)p.enabled_kinds=[...entry.definition.allowedKinds];
     p.generate_count??=entry.definition.counts.default;
     p.display_limit??=entry.definition.counts.default;
    }
   }
   function picker(prefix,group,text){
    const index=group.findIndex(x=>['book','uid','digest'].every(key=>String(x.source[key])===p[prefix+'_'+key]));
    const choices={'':'未选择'};
    if(index===-1&&p[prefix+'_book'])choices.missing='原选择已失效';
    group.forEach((x,i)=>choices['v'+i]=x.definition.name+' · '+x.source.book);
    return select(text,index===-1?p[prefix+'_book']?'missing':'':'v'+index,choices,v=>{if(v!=='missing')bind(prefix,v?group[Number(v.slice(1))]:null)},k+'-'+prefix);
   }
   const choose=option(k),dest=choose.querySelector('select'),update=dest.onchange;
   dest.onchange=()=>{if(dest.value!=='off'&&!p.extension_book&&list.length){
    const entry=list.find(x=>x.definition.id==='extension.'+k)??(list.length===1?list[0]:null);
    if(entry){change(()=>{bind('extension',entry);p.enabled=true;c.routes[k]=dest.value});return}
   }update()};
   card.append(choose,picker('extension',list,'扩展内容定义'),picker('style',styles,'排版画风'));
   if(p.enabled&&(!p.extension_book||!p.enabled_kinds.length||!p.generate_count))card.append(el('small','还需选择内容定义、允许的内容和非零生成量。'));
   card.append(grid(input('每轮新增',p.generate_count,v=>p.generate_count=v,k+'-count',50),
    input('最多显示',p.display_limit,v=>p.display_limit=v,k+'-limit',200)));
   const kinds=list.find(x=>x.source.digest===p.extension_digest)?.definition.allowedKinds??Object.keys(names);
   card.append(row(...kinds.map(id=>check(names[id]??id,p.enabled_kinds.includes(id),v=>p.enabled_kinds=toggle(p.enabled_kinds,id,v),k+'-kind-'+id))));
   const advanced=section('other-more-'+k,'观众、主题与多媒体');
   advanced.append(select('观众',p.audience_kind??'',{'':'未指定',world_fans:'世界内',higher_dimensional:'高维',mixed:'混合',none:'无观众'},v=>p.audience_kind=v||null,k+'-audience'));
   for(const mode of ['prefer','avoid']){
    const current=p.topic_preferences.filter(t=>t.mode===mode);
    advanced.append(input(mode==='prefer'?'偏好主题 · 每行一项':'回避主题 · 每行一项',current.map(t=>t.topic).join('\n'),v=>{
     p.topic_preferences=p.topic_preferences.filter(t=>t.mode!==mode).concat(v.split('\n').map(s=>s.trim()).filter(Boolean).map(topic=>({topic,mode,weight:current.find(t=>t.topic===topic)?.weight??1})));
    },k+mode,6000,'textarea'));
   }
   advanced.append(check('允许已绑定多媒体',p.media_enabled,v=>p.media_enabled=v,k+'-media'));
   if(p.media_enabled)advanced.append(row(...Object.entries(MEDIA_USE_LABELS).map(([id,name])=>check(name,p.media_kinds.includes(id),v=>p.media_kinds=toggle(p.media_kinds,id,v),k+'-media-'+id))));
   for(const [key,name] of [['world_sources','世界材料引用'],['audience_sources','观众材料引用']]){
    advanced.append(input(name+' · JSON',typeof p[key]==='string'?p[key]:JSON.stringify(p[key]),v=>{
     try{const rows=JSON.parse(v);p[key]=Array.isArray(rows)?rows:v}catch{p[key]=v}
    },k+key,80000,'textarea'));
   }
   card.append(advanced);
  }
 }


 function renderEditor(){
  body.replaceChildren();
  const tabs=row(...views.map(k=>button(viewLabels[k],()=>{view=k;if(!draft)return load();expanded=true;render()},'sourceView',k,expanded&&view===k)));
  if(!entry){data(tabs.firstChild,'sourceOpen');body.append(tabs);}
  if(entry==='templates'&&!center){
   body.append(tabs);
   if(openEntry)body.append(row(...[['mail','旅途信箱'],['handset','手机消息'],['presentation','其他区块'],['schedule','全部更新去向']].map(([id,title])=>button(title,()=>openEntry(id),'templateOpen',id))));
  }
  if(readBulletins&&(!entry||entry==='history')){
   const display=el('div',null,entry?'tisya-config-history':'');
   const show=page=>act(async()=>{
    const news=await readBulletins(page);
    if(!alive||!display.parentNode)return;
    display.replaceChildren(el('strong','辅助更新 · 仅本档可见'));
    if(!news.rows.length)display.append(el('p','本页暂无可见的合批扩展。'));
    for(const record of news.rows.slice().reverse()){
     if(record.missingItems)display.append(el('small','有 '+record.missingItems+' 项缺少可用回文，未自动补跑。'));
     for(const item of record.items){
      const article=el('details'),text=el('p',item.text);
      text.style.whiteSpace='pre-wrap';
      article.append(el('summary','第 '+record.origin.count+' 轮 · '+item.label),text);
      display.append(article);
     }
    }
    const controls=entry?row():row(button('收起记录',()=>display.replaceChildren()));
    if(news.page>0)controls.append(button('较早',()=>show(news.page-1)));
    if(news.page<news.last)controls.append(button('较新',()=>show(news.page+1)));
    display.append(controls);
   });
   tabs.append(button('合批记录',()=>show(),'sourceBulletins'));body.append(display);
   if(entry==='history'){show();return}
  }
  if(entry&&!draft){body.append(button('重新读取',load,'sourceReload'));return}
  if(!expanded||!draft){body.append(el('small','选择区块，管理已保存的来源和启停。'));return}
  const plan=draft[view],theater=view==='theater',forum=view==='forum';
  const current=plan.sources.find(s=>s.id===chosen[view])??plan.sources.find(s=>s.enabled)??plan.sources[0];
  chosen[view]=current?.id;
  const sum=el('output'),single=el('small'),saveButton=button('保存来源',save,'sourceSave');
  const enable=check('开启'+viewLabels[view],plan.enabled&&draft.controls?.routes[view]!=='off',enablePlan,'planEnabled');
  const outcome=el('output');outcome.dataset.templateStatus='';
  const undoButton=button('撤销',()=>{if(undo.length){draft=undo.pop();render()}},'sourceUndo');
  if(entry){
   const header=el('div',null,'tisya-config-header');
   enable.classList.add('tisya-config-toggle');
   if(!center)header.append(enable);
   if(draft.controls){
    const c=draft.controls;
    if(!center)header.append(grid(select('生成去向',c.routes[view],{main:'随正文',aux:'辅助合批',off:'关闭'},next=>{
     c.routes[view]=next;enablePlan(next!=='off');
    },'route'),select('显示位置',c.positions[view],{ball:'收入旅程',floor:'正文下方','off-ball':'隐藏旅程','off-floor':'隐藏正文下方'},v=>{c.positions[view]=v},'position')));
    if(!plan.sources.length)header.append(el('small','直接开启将使用「'+sourcePresets(view)[0]+'」。也可以在下方先选模板。'));
    if(c.routes[view]==='aux')header.append(el('small','合批使用手机的辅助连接和周期。采纳后会发送本轮正文，手动模式需去手机点合批。'));
    if(center)header.append(outcome);else header.append(outcome,row(button('保存模板设置',save,'templateSave'),button('重读',()=>{
     if(!dirty()||document.defaultView.confirm('放弃未保存的模板修改并重读？'))load();
    },'templateReload')));
   }
   if(!theater&&onReadLatest){
    const open=button(forum?'查看本轮论坛':'回看本轮弹幕',async()=>{
     if(open.disabled)return;
     open.disabled=true;
     try{await onReadLatest(view)}catch(e){if(alive)report(e)}finally{open.disabled=false}
    },'sourceRead',view);
    const link=row(el('small','最近一条回复'),open);
    link.classList.add('tisya-config-read');
    header.append(link);
   }
   const note=el('small','', 'tw-material-hint');
   if(!theater)note.textContent='默认读取本轮完整正文，无需勾选。随正文生成时直接取本轮，辅 API 使用本轮已采纳的正文。';
   else note.textContent='一个方向可以写多幕，在「固定栏目与偏爱」设置每轮幕数。';
   if(note.textContent)header.append(note);
   body.append(header);
  }else body.append(row(enable,undoButton,saveButton),sum);
  const navigation=row();let active;
  for(const s of plan.sources){
   const b=button((s.enabled&&plan.enabled&&draft.controls?.routes[view]!=='off'?(theater?'使用中 · ':'● '):'')+s.name,()=>{chosen[view]=s.id;render()},'sourceSelect',s.id,current===s);
   navigation.append(b);if(current===s)active=b;
  }
  if(plan.sources.length)body.append(navigation);
  let topics;
  const refresh=()=>{
   topics?.paint();
   if(draft.controls)outcome.textContent=(dirty()?'待保存 · ':'已保存 · ')+viewLabels[view]+' · '+deliverySummary(draft,view,activePreset());
   const preview=body.querySelector('[data-source-identity-preview]');
   if(preview)preview.textContent=current[audienceField(view)];
   try{
    sum.textContent=(entry?'全部区块合计　':'合计　')+estimate(measurePlan(draft));
    for(const s of plan.sources){
     const n=measureSource(s);
     if(s===current)single.textContent=!plan.enabled||!s.enabled?'当前未启用':theater?columnCounts(s).total+' 幕 · 每幕约 '+s.length+' 字':forum?n.posts+' 帖共 '+n.replies+' 回 · '+n.min+'–'+n.max+' 字':n.lines+' 条 · '+n.min+'–'+n.max+' 字';
    }
    if(active)active.textContent=(current.enabled&&plan.enabled&&draft.controls?.routes[view]!=='off'?(theater?'使用中 · ':'● '):'')+macroText(current.name,service.macro?.()?.names);
   }catch(e){sum.textContent=e.message;single.textContent='待核对'}
  };
  const input=(k,label,type='text',nullable=false)=>{
   const n=el(type==='textarea'?'textarea':'input');data(n,'sourceField',k);
   if(type==='textarea')n.rows=3;else n.type=type;
   if(type==='number'){n.min=k==='length'?'50':'0';n.step='1';if(k==='length')n.max='1500';if(nullable)n.placeholder='不限'}
   else n.maxLength=k==='name'?40:k==='direction'?300:2000;
   const profiled=current.realm&&k===audienceField(view);
   if(profiled)n.maxLength-=current[k].length-sourceDetail(current).length+(sourceDetail(current)?0:1);
   n.value=profiled?sourceDetail(current):String(current[k]??'');let editing=false;
   n.oninput=()=>{
    if(busy)return;
    if(!editing){undo.push(copy(draft));if(undo.length>(center?12:40))undo.shift();editing=true}
    if(profiled)setAudience(current,current.realm,current.members,n.value);
    else current[k]=type==='number'?n.value===''?nullable?null:NaN:Number(n.value):n.value;
    status.textContent='有未保存的修改';refresh();
   };
   n.onblur=()=>{editing=false};
   const l=el('label',label);l.append(n);return l;
  };
  const number=(k,label,nullable)=>{
   if(!['show','showReplies'].includes(k))return input(k,label,'number',nullable);
   const group=el('div'),unlimited=current[k]===Number.MAX_SAFE_INTEGER;
   if(!unlimited)group.append(input(k,label,'number',nullable));
   group.append(check((unlimited?label+' · ':'')+'不限',unlimited,on=>current[k]=on?Number.MAX_SAFE_INTEGER:k==='showReplies'?30:forum?10:24,'unlimited-'+k));
   return group;
  };
  const presets=row(...sourcePresets(view).map((label,i)=>button('＋ '+label,()=>change(()=>add(createSource(view,i))),'preset',i)),
    button('＋ 自定义',()=>change(()=>add(createSource(view))),'sourceNew'));
  const templates=el('div');
  for(const t of plan.templates){
   const pick=button('使用 '+t.name,()=>change(()=>useTemplate(t)),'sourceTemplate',t.id);
   const parts=row(pick);
   if(current){
    const keys=theater?{direction:'内容方向',cast:'涉及角色',timeline:'时间线',length:'目标字数'}:sourceFields;
    const field=el('select');field.setAttribute('aria-label','复用字段');
    for(const [k,label]of Object.entries(keys)){const opt=el('option',label);opt.value=k;field.append(opt)}
    parts.append(field,button('只套用这项',()=>change(()=>{
     if(field.value===audienceField(view))setAudience(current,t.realm??'',t.members,sourceDetail(t));
     else current[field.value]=t[field.value];
    }),'sourceFieldCopy'));
   }
   parts.append(button('移除模板',()=>change(()=>{plan.templates=plan.templates.filter(x=>x!==t)})));
   templates.append(parts);
  }
  if(entry){
   presets.classList.add('tisya-config-presets');
   const choices=section('add-'+view,plan.sources.length?(theater?'＋ 新增或切换方向':'＋ 添加来源 · 可多开'):'选择来源 · 模板',starters(),el('b','快捷方案'),presets);
   const hint=el('div',null,'ts-source-tip');
   hint.append(el('b',theater?'小剧场每轮只用一个方向':'可同时开多个来源'),
    el('small',theater?'添加即切换，已有方向仍会保留。':'添加后一起生成，条数会叠加。只想换来源？选中要用的那组，点「只用这组」，再保存全部。'));
   body.append(hint);
   if(!plan.sources.length)choices.open=true;
   body.append(choices);
  }else body.append(starters(),presets);
  if(plan.templates.length)body.append(section('templates-'+view,'已存模板 · '+plan.templates.length,templates));
  if(current){
   if(entry)body.append(el('h3',theater?'剧本方向':'来源设置'));
   topics=topicEditor({current,draft,macro:service.macro?.(),page:topicPages,refresh,
    ui:{el,row,grid,check,select,button,section,change,flip:fn=>{fn();render()}}});
   body.append(input('name','来源名称'),topics.bar,single,profile(current));
   if(theater){
    if(!current.enabled)body.append(button('改用这套方向',()=>change(()=>{selectTheater(plan,current.id);if(draft.controls)enablePlan(true)}),'sourceUse'));
    body.append(input('direction',current.realm?'内容方向（不含成员）':'内容方向','textarea'),number('length','目标字数'),
     grid(select('涉及角色',current.cast,THEATER_CAST,v=>{current.cast=v},'cast'),select('时间线',current.timeline,THEATER_TIMELINES,v=>{current.timeline=v},'timeline')),topics.box);
   }else{
    if(plan.sources.length>1)body.append(button('只用这组 · '+current.name,()=>change(()=>{
     for(const s of plan.sources)s.enabled=s.id===current.id;
     enablePlan(true);
    }),'sourceSolo',current.id));
    body.append(check('启用这个来源',current.enabled,v=>{current.enabled=v;if(v&&draft.controls)enablePlan(true)},'enabled'));
    if(entry)body.append(el('h3','生成与显示'));
    if(forum)body.append(grid(number('posts','每轮主帖'),number('replies','回复数')),
     select('回复分配',current.distribution,{per_post:'每帖回复数',total:'本轮总回复数'},v=>{current.distribution=v},'distribution'),
     grid(number('postMin','主帖最少字数',true),number('postMax','主帖最多字数'),number('replyMin','回复最少字数',true),number('replyMax','回复最多字数')),
     grid(number('show','显示主帖上限'),number('showReplies','每帖显示回复')));
    else body.append(grid(number('count','每轮弹幕'),number('show','显示上限'),number('min','最少字数',true),number('max','最多字数')));
    body.append(el('small','生成量填 0 可暂停，显示上限填 0 仅隐藏。最少字数可留空。'),
     section('style','身份、口吻与关注点',...Object.entries(sourceFields).map(([k,v])=>k==='layout'?select(v,current.layout,{'跟随区块':'跟随区块','紧凑':'紧凑','舒展':'舒展'},val=>{current.layout=val},k):input(k,k==='identity'&&current.realm?'补充身份':v))));
    body.append(topics.box);
    if(entry)body.append(el('h3','知情范围与补充材料'));
    const mode=select('本组知情范围',current.mode,{public:'仅公开',levels:'指定秘密层级',all:'全知'},v=>{
     current.mode=v;if(v!=='public')delete current.receipt;current.levels=[];if(v==='public'&&!current.channels.length)current.channels=['scene'];
    },'mode');
    body.append(mode);
    if(current.mode==='public'&&!current.flavors?.night){
     body.append(select('主控能看见吗',current.receipt??'',{'':'不可见',旁听:'旁听 · 发言者不知',喊话:'观众知情 · 可喊话'},v=>{
      if(v)current.receipt=v;else delete current.receipt;
     },'receipt'));
     if(current.receipt)body.append(el('small',service.macro?.()?.names?.actor?'只对主控可见，不代为回应。':'未绑定可见主控，本次仅局外。'));
    }else body.append(el('small','仅公开且关闭深夜场时，可设主控旁听或观众喊话。'));
    if(current.mode==='all')body.append(el('small','本组可直接讨论正文里已经发生的事，包括心声、私下对话和幕后真相。'));
    else body.append(row(...Object.entries(channels).map(([k,v])=>check(v,current.channels.includes(k),on=>{current.channels=toggle(current.channels,k,on)}))));
    if(current.mode==='levels')body.append(row(...levels.map(k=>check(k,current.levels.includes(k),on=>{current.levels=toggle(current.levels,k,on)}))));
    const selected=plan.materials??[],available=materials.filter(m=>selected.includes(m.ref));
    const choices=section('material-'+view,'补充材料（可选）'+(available.length?' · 已选 '+available.length+' 项':''),
     el('small','可补充前文或其他材料。勾选的段落按公开场景处理。私信和秘密另按本组权限过滤，辅 API 仅接收公开补充材料。'));
    if(!materials.length)choices.append(el('small','当前还没有可核实的已采纳材料。'));
    const rounds=new Map();
    for(const m of materials){
     if(!rounds.has(m.at))rounds.set(m.at,[]);
     rounds.get(m.at).push(m);
    }
    for(const [at,rows]of [...rounds].sort(([a],[b])=>b-a)){
     const n=rows.filter(m=>selected.includes(m.ref)).length;
     const card=section('turn-'+view+'-'+at,'第 '+at+' 轮 · 已选 '+n+' / '+rows.length);
     const fill=()=>{
      if(card.childElementCount>1)return;
      for(const m of rows)card.append(check(m.label.replace(/^第 \d+ 轮 · /u,'')+'　'+m.text,selected.includes(m.ref),on=>{
       plan.materials=toggle(selected,m.ref,on);
      }));
     };
     if(card.open)fill();card.addEventListener('toggle',()=>{if(card.open)fill()});
     choices.append(card);
    }
    if(selected.length>available.length)choices.append(button('清理已失效的选择',()=>change(()=>{plan.materials=available.map(m=>m.ref)})));
    body.append(el('small','模型通读本轮全文，再按每组身份、发言时点和知情范围写回复。仅公开组只能谈公开渠道可知的事。'));
    body.append(choices);
   }
   for(const n of body.querySelectorAll('input[type=text][data-source-field],textarea[data-source-field]'))topics.watch(n);
   body.append(row(button('复制来源',()=>change(()=>add(duplicateSource(current))),'sourceCopy'),
    button('另存为模板',()=>{
     const t=duplicateSource(normalizeSource(view,current));t.name=current.name;
     change(()=>plan.templates.push(t));
    },'sourceRegister'),
    ...(!theater||!current.enabled?[button('移除来源',()=>change(()=>{plan.sources=plan.sources.filter(s=>s!==current)}),'sourceRemove')]:[])));
  }else body.append(el('small','可添加多个来源，分别设置数量、写法和知情范围。'));
  const actions=row(button('保存来源',save,'sourceSave'),button('放弃修改并重读',load,'sourceReload'));
  if(entry){
   actions.classList.add('tisya-config-actions');
   actions.firstChild.replaceWith(saveButton);
   actions.insertBefore(undoButton,actions.lastChild);
   body.append(library(),sum);if(!center)body.append(actions);
  }
  else{
   actions.append(button('收起',()=>{if(!leave().allowed){status.textContent=leave().reason;return}expanded=false;render()}));
   body.append(library(),actions);
  }
  refresh();
 }
 render();
 if(entry==='templates'||views.includes(entry))load();
 return {requestLeave:leave,confirmLeave:()=>{
   if(entry&&!busy&&dirty()&&document.defaultView.confirm('放弃本页尚未保存的扩展修改？')){
    draft=copy(baseline);undo=[];render();return true;
   }
   const state=leave();if(!state.allowed)status.textContent=state.reason;return state.allowed;
  },
  settled:()=>pending,dispose(){alive=false;draft=baseline=base=names=null;materials=[];books=[];pasted='';undo=[];root.replaceChildren()}};
}

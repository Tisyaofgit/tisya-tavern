import {views,viewLabels,sourceFields,sourcePresets,createSource,duplicateSource,measurePlan,measureSource,
 selectTheater,normalizeSource,channels,levels,realms,memberKinds,setAudience,sourceDetail,audienceField} from './engine/extension-sources.mjs';
import {THEATER_CAST,THEATER_TIMELINES} from './engine/theater.mjs';
import {addSourceBook,parseSourceBook,serializeSourceBook,asWorldbook,readSourceFile,builtinSourceBook} from './engine/extension-source-book.mjs';
import {SOURCE_PACK_YAML} from './engine/extension-source-defaults.mjs';
const css=[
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
`;
const copy=value=>structuredClone(value);
function deliverySummary(draft,view,active){
 const plan=draft[view],c=draft.controls,route=c.routes[view],place=c.positions[view];
 if(!plan.enabled)return '未开启';
 if(route==='off')return '更新去向已关闭，请选择随正文或辅助合批';
 if(!active)return '当前预设未接入缇斯亚';
 const rows=plan.sources.filter(s=>s.enabled&&(view==='theater'||(s.posts??s.count)>0));
 if(!rows.length)return !plan.sources.length?'尚未使用模板':plan.sources.some(s=>s.enabled)?'生成量为 0':'没有开启的来源';
 if(place.startsWith('off-'))return view==='theater'?'已隐藏，正文不会生成小剧场':'面板已隐藏，请选择显示位置';
 if(rows.every(s=>s.show===0))return '全部来源的显示上限为 0';
 const lane=route==='main'?'随正文':c.paused?'合批已暂停':c.every?'每 '+c.every+' 轮合批':'手动合批';
 return lane+' · '+(place==='ball'?'旅程':'正文下方')+' · '+rows.length+' 组';
}
const data=(n,key,value='')=>{n.dataset[key]=String(value);return n};
const estimate=x=>x.posts+' 帖 · '+x.replies+' 回 · '+x.lines+' 条弹幕 · 约 '+x.min+'–'+x.max+' 字';
const toggle=(items,k,on)=>on?[...new Set([...items,k])]:items.filter(x=>x!==k);
export function mountExtensionSources(document,root,{entry=null,openEntry=null,activePreset=()=>true,onReadLatest=null,onWorld=()=>{},service,listBooks,readBulletins,scanBooks=async()=>[],activePacks=()=>[],onAvailability=()=>{}}){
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
 const chosen={},openPanels=new Set();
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
  undo.push(copy(draft));if(undo.length>40)undo.shift();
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
 const leave=()=>busy?{allowed:false,reason:'正在读写扩展来源'}:dirty()?{allowed:false,reason:'请先保存或放弃来源修改'}:{allowed:true};
 function load(){act(async()=>{
  const value=await service.read();if(!alive)return;
  onWorld(service.world?.());onAvailability(true);draft=value;baseline=copy(value);undo=[];books=[];pasted='';names=null;materials=service.materials?.()??[];expanded=true;render();
 })}
 function add(s){
  const plan=draft[view];if(entry)openPanels.delete('add-'+view);plan.sources.push(s);chosen[view]=s.id;
  if(view==='theater')selectTheater(plan,s.id);
  else if(plan.sources.length===1&&!draft.controls)plan.enabled=true;
  if(draft.controls&&s.enabled)enablePlan(true);
 }
 function enablePlan(on){
  const plan=draft[view];plan.enabled=on;
  if(!on||!draft.controls)return;
  if(!plan.sources.length){
   const first=createSource(view,0);plan.sources.push(first);chosen[view]=first.id;
  }
  if(!plan.sources.some(s=>s.enabled))(plan.sources.find(s=>s.id===chosen[view])??plan.sources[0]).enabled=true;
  if(draft.controls.routes[view]==='off')draft.controls.routes[view]='main';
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
  const block=el('div');block.append(bar);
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
 function render(){
  body.replaceChildren();
  const tabs=row(...views.map(k=>button(viewLabels[k],()=>{view=k;if(!draft)return load();expanded=true;render()},'sourceView',k,expanded&&view===k)));
  if(!entry){data(tabs.firstChild,'sourceOpen');body.append(tabs);}
  if(entry==='templates'){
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
   header.append(enable);
   if(draft.controls){
    const c=draft.controls;
    header.append(grid(select('生成去向',c.routes[view],{main:'随正文',aux:'辅助合批',off:'关闭'},next=>{
     c.routes[view]=next;enablePlan(next!=='off');
    },'route'),select('显示位置',c.positions[view],{ball:'收入旅程',floor:'正文下方','off-ball':'隐藏旅程','off-floor':'隐藏正文下方'},v=>{c.positions[view]=v},'position')));
    if(!plan.sources.length)header.append(el('small','直接开启将使用「'+sourcePresets(view)[0]+'」。也可以在下方先选模板。'));
    if(c.routes[view]==='aux')header.append(el('small','合批使用手机的辅助连接和周期。采纳后会发送本轮正文，手动模式需去手机点合批。'));
    header.append(outcome,row(button('保存模板设置',save,'templateSave'),button('重读',()=>{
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
   else note.textContent='每轮使用一个剧本方向，切换后保留其他方向。';
   if(note.textContent)header.append(note);
   body.append(header);
  }else body.append(row(enable,undoButton,saveButton),sum);
  const navigation=row();let active;
  for(const s of plan.sources){
   const b=button((s.enabled&&plan.enabled&&draft.controls?.routes[view]!=='off'?(theater?'使用中 · ':'● '):'')+s.name,()=>{chosen[view]=s.id;render()},'sourceSelect',s.id,current===s);
   navigation.append(b);if(current===s)active=b;
  }
  if(plan.sources.length)body.append(navigation);
  const refresh=()=>{
   if(draft.controls)outcome.textContent=(dirty()?'待保存 · ':'已保存 · ')+viewLabels[view]+' · '+deliverySummary(draft,view,activePreset());
   const preview=body.querySelector('[data-source-identity-preview]');
   if(preview)preview.textContent=current[audienceField(view)];
   try{
    sum.textContent=(entry?'全部区块合计　':'合计　')+estimate(measurePlan(draft));
    for(const s of plan.sources){
     const n=measureSource(s);
     if(s===current)single.textContent=!plan.enabled||!s.enabled?'当前未启用':theater?'目标 '+s.length+' 字':forum?n.posts+' 帖共 '+n.replies+' 回 · '+n.min+'–'+n.max+' 字':n.lines+' 条 · '+n.min+'–'+n.max+' 字';
    }
    if(active)active.textContent=(current.enabled&&plan.enabled&&draft.controls?.routes[view]!=='off'?(theater?'使用中 · ':'● '):'')+current.name;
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
    if(!editing){undo.push(copy(draft));if(undo.length>40)undo.shift();editing=true}
    if(profiled)setAudience(current,current.realm,current.members,n.value);
    else current[k]=type==='number'?n.value===''?nullable?null:NaN:Number(n.value):n.value;
    status.textContent='有未保存的修改';refresh();
   };
   n.onblur=()=>{editing=false};
   const l=el('label',label);l.append(n);return l;
  };
  const number=(k,label,nullable)=>input(k,label,'number',nullable);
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
   const choices=section('add-'+view,plan.sources.length?'添加来源 · 选择模板':'选择来源 · 模板',starters(),el('b','快捷方案'),presets);
   if(!plan.sources.length)choices.open=true;
   body.append(choices);
  }else body.append(starters(),presets);
  if(plan.templates.length)body.append(section('templates-'+view,'已存模板 · '+plan.templates.length,templates));
  if(current){
   if(entry)body.append(el('h3',theater?'剧本方向':'来源设置'));
   body.append(input('name','来源名称'),single,profile(current));
   if(theater){
    if(!current.enabled)body.append(button('改用这套方向',()=>change(()=>{selectTheater(plan,current.id);if(draft.controls)enablePlan(true)}),'sourceUse'));
    body.append(input('direction',current.realm?'内容方向（不含成员）':'内容方向','textarea'),number('length','目标字数'),
     grid(select('涉及角色',current.cast,THEATER_CAST,v=>{current.cast=v},'cast'),select('时间线',current.timeline,THEATER_TIMELINES,v=>{current.timeline=v},'timeline')));
   }else{
    body.append(check('启用这个来源',current.enabled,v=>{current.enabled=v;if(v&&draft.controls)enablePlan(true)},'enabled'));
    if(entry)body.append(el('h3','生成与显示'));
    if(forum)body.append(grid(number('posts','每轮主帖'),number('replies','回复数')),
     select('回复分配',current.distribution,{per_post:'每帖回复数',total:'本轮总回复数'},v=>{current.distribution=v},'distribution'),
     grid(number('postMin','主帖最少字数',true),number('postMax','主帖最多字数'),number('replyMin','回复最少字数',true),number('replyMax','回复最多字数')),
     grid(number('show','显示主帖上限'),number('showReplies','每帖显示回复')));
    else body.append(grid(number('count','每轮弹幕'),number('show','显示上限'),number('min','最少字数',true),number('max','最多字数')));
    body.append(el('small','生成量填 0 可暂停，显示上限填 0 仅隐藏。最少字数可留空。'),
     section('style','身份、口吻与关注点',...Object.entries(sourceFields).map(([k,v])=>k==='layout'?select(v,current.layout,{'跟随区块':'跟随区块','紧凑':'紧凑','舒展':'舒展'},val=>{current.layout=val},k):input(k,k==='identity'&&current.realm?'补充身份':v))));
    if(entry)body.append(el('h3','知情范围与补充材料'));
    const mode=select('本组知情范围',current.mode,{public:'仅公开',levels:'指定秘密层级',all:'全知'},v=>{
     current.mode=v;current.levels=[];if(v==='public'&&!current.channels.length)current.channels=['scene'];
    },'mode');
    body.append(mode);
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
   body.append(library(),sum,actions);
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
   if(entry&&!busy&&dirty()&&document.defaultView.confirm('放弃本页尚未保存的来源修改？')){
    draft=copy(baseline);undo=[];render();return true;
   }
   const state=leave();if(!state.allowed)status.textContent=state.reason;return state.allowed;
  },
  settled:()=>pending,dispose(){alive=false;draft=baseline=base=names=null;materials=[];books=[];pasted='';undo=[];root.replaceChildren()}};
}

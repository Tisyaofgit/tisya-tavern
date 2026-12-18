import {views,viewLabels,sourceFields,sourcePresets,createSource,duplicateSource,measurePlan,measureSource,
 selectTheater,normalizeSource,channels,levels} from './engine/extension-sources.mjs';
import {THEATER_CAST,THEATER_TIMELINES} from './engine/theater.mjs';
import {addSourceBook,parseSourceBook,serializeSourceBook,asWorldbook} from './engine/extension-source-book.mjs';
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
].join('\n');
const copy=value=>structuredClone(value);
const data=(n,key,value='')=>{n.dataset[key]=String(value);return n};
const estimate=x=>x.posts+' 帖 · '+x.replies+' 回 · '+x.lines+' 条弹幕 · 约 '+x.min+'–'+x.max+' 字';
const toggle=(items,k,on)=>on?[...new Set([...items,k])]:items.filter(x=>x!==k);
export function mountExtensionSources(document,root,{service,scanBooks=async()=>[],activePacks=()=>[],onAvailability=()=>{}}){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
 const panel=el('section',null,'tisya-sources-panel'),body=el('div'),status=el('div');
 panel.setAttribute('aria-label','扩展区块来源');status.setAttribute('role','status');
 panel.append(el('style',css),el('strong','扩展区块 · 来源'),body,status);root.replaceChildren(panel);
 let alive=true,busy=false,pending=Promise.resolve(),draft=null,baseline=null,undo=[],materials=[],view='forum',books=[],expanded=false;
 const chosen={},openPanels=new Set();
 const dirty=()=>!!draft&&JSON.stringify(draft)!==JSON.stringify(baseline);
 const row=(...nodes)=>{const box=el('div',null,'tisya-sources-row');box.append(...nodes);return box};
 const grid=(...nodes)=>{const box=el('div',null,'tisya-sources-grid');box.append(...nodes);return box};
 const report=e=>{if(alive&&!draft)onAvailability(false);if(alive)status.textContent=(e.code?e.code+' · ':'')+(e.message||'操作未完成')};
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
  onAvailability(true);draft=value;baseline=copy(value);undo=[];materials=service.materials?.()??[];expanded=true;render();
 })}
 function add(s){
  const plan=draft[view];plan.sources.push(s);chosen[view]=s.id;
  if(view==='theater')selectTheater(plan,s.id);
  else if(plan.sources.length===1)plan.enabled=true;
 }
 function save(){act(async()=>{
  const saved=await service.save(draft);if(!alive)return;
  draft=saved;baseline=copy(saved);undo=[];render();return '已保存到当前世界';
 })}
 function download(asBook){
  const raw=serializeSourceBook(draft),win=document.defaultView;
  const blob=new win.Blob([asBook?JSON.stringify(asWorldbook(raw),null,2):raw],{type:asBook?'application/json':'application/yaml'});
  const a=el('a');a.href=win.URL.createObjectURL(blob);a.download=asBook?'tisya-sources.json':'tisya-sources.yaml';
  body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(a.href),1000);
 }
 function library(){
  const file=el('input');file.type='file';file.accept='.yaml,.yml,.json';file.setAttribute('aria-label','导入来源文件');
  file.onchange=()=>{const f=file.files?.[0];if(!f)return;act(async()=>{
   if(f.size>2000000)throw Error('请导入 2 MB 以内的来源文件。');
   const raw=await f.text(),obj=raw.trimStart().startsWith('{')?JSON.parse(raw):null;
   const entries=!obj?.format&&obj?.entries?Object.values(obj.entries).filter(x=>x.disable===true&&/extension_sources\s*:/u.test(x.content)).map(x=>x.content):[raw];
   if(!entries.length)throw Error('未找到停用的来源条目。');
   books=entries.map(parseSourceBook);if(alive)render();return '已读入，确认加入后再保存。';
  })};
  const scan=button('读取世界书',()=>act(async()=>{
   const found=await scanBooks();if(!alive)return;books=found;render();return '找到 '+books.length+' 份来源包';
  }),'sourceScan');
  const loaded=button('读取已加载的世界包',()=>{
   books=activePacks().filter(p=>p.entries?.extension_sources).map(parseSourceBook);render();status.textContent='找到 '+books.length+' 份来源包';
  },'sourcePackages');
  const box=section('books','世界书与 YAML',el('small','导入只登记模板。选择后可再修改。导出包含三类来源的写法和数量，不含开启状态、额外权限及剧情材料。'),file,row(scan,loaded));
  for(const book of books){
   const list=el('div');
   for(const s of book.sources)list.append(el('small',viewLabels[s.view]+' · '+s.name+'　'+(s.direction??(s.identity+' · '+s.focus))));
   box.append(el('b',(book.book?book.book+' / ':'')+book.name+'　v'+book.version),list,button('加入 '+book.sources.length+' 个模板',()=>{
    const next=addSourceBook(draft,book);change(()=>{draft=next;books=books.filter(x=>x!==book)});
   },'sourceImport'));
  }
  box.append(row(button('导出 YAML',()=>download(false),'sourceYaml'),button('导出世界书',()=>download(true),'sourceBook')));
  return box;
 }
 function render(){
  body.replaceChildren();
  const tabs=row(...views.map(k=>button(viewLabels[k],()=>{view=k;if(!draft)return load();expanded=true;render()},'sourceView',k,expanded&&view===k)));
  data(tabs.firstChild,'sourceOpen');body.append(tabs);
  if(!expanded||!draft){body.append(el('small','选择区块，管理已保存的来源和启停。'));return}
  const plan=draft[view],theater=view==='theater',forum=view==='forum';
  const current=plan.sources.find(s=>s.id===chosen[view])??plan.sources.find(s=>s.enabled)??plan.sources[0];
  chosen[view]=current?.id;
  const sum=el('output'),single=el('small'),saveButton=button('保存来源',save,'sourceSave');
  const line=row(check('开启'+viewLabels[view],plan.enabled,v=>{plan.enabled=v},'planEnabled'),button('撤销',()=>{
   if(undo.length){draft=undo.pop();render()}
  },'sourceUndo'),saveButton);
  body.append(line,sum);
  const navigation=row();let active;
  for(const s of plan.sources){
   const b=button((s.enabled?(theater?'使用中 · ':'● '):'')+s.name,()=>{chosen[view]=s.id;render()},'sourceSelect',s.id,current===s);
   navigation.append(b);if(current===s)active=b;
  }
  if(plan.sources.length)body.append(navigation);
  const refresh=()=>{
   try{
    sum.textContent='合计　'+estimate(measurePlan(draft));
    for(const s of plan.sources){
     const n=measureSource(s);
     if(s===current)single.textContent=!plan.enabled||!s.enabled?'当前未启用':theater?'目标 '+s.length+' 字':forum?n.posts+' 帖共 '+n.replies+' 回 · '+n.min+'–'+n.max+' 字':n.lines+' 条 · '+n.min+'–'+n.max+' 字';
    }
    if(active)active.textContent=(current.enabled?(theater?'使用中 · ':'● '):'')+current.name;
   }catch(e){sum.textContent=e.message;single.textContent='待核对'}
  };
  const input=(k,label,type='text',nullable=false)=>{
   const n=el(type==='textarea'?'textarea':'input');data(n,'sourceField',k);
   if(type==='textarea')n.rows=3;else n.type=type;
   if(type==='number'){n.min=k==='length'?'50':'0';n.step='1';if(k==='length')n.max='1500';if(nullable)n.placeholder='不限'}
   else n.maxLength=k==='name'?40:k==='direction'?300:2000;
   n.value=String(current[k]??'');let editing=false;
   n.oninput=()=>{
    if(busy)return;
    if(!editing){undo.push(copy(draft));if(undo.length>40)undo.shift();editing=true}
    current[k]=type==='number'?n.value===''?nullable?null:NaN:Number(n.value):n.value;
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
   const pick=button('使用 '+t.name,()=>change(()=>{
    const s=duplicateSource(t);s.name=t.name;s.enabled=true;s.origin={id:t.id,version:t.version};add(s);
   }),'sourceTemplate',t.id);
   const parts=row(pick);
   if(current){
    const keys=theater?{direction:'内容方向',cast:'涉及角色',timeline:'时间线',length:'目标字数'}:sourceFields;
    const field=el('select');field.setAttribute('aria-label','复用字段');
    for(const [k,label]of Object.entries(keys)){const opt=el('option',label);opt.value=k;field.append(opt)}
    parts.append(field,button('只套用这项',()=>change(()=>{current[field.value]=t[field.value]}),'sourceFieldCopy'));
   }
   parts.append(button('移除模板',()=>change(()=>{plan.templates=plan.templates.filter(x=>x!==t)})));
   templates.append(parts);
  }
  body.append(presets,templates);
  if(current){
   body.append(input('name','来源名称'),single);
   if(theater){
    if(!current.enabled)body.append(button('改用这套方向',()=>change(()=>selectTheater(plan,current.id)),'sourceUse'));
    body.append(input('direction','内容方向','textarea'),number('length','目标字数'),
     grid(select('涉及角色',current.cast,THEATER_CAST,v=>{current.cast=v},'cast'),select('时间线',current.timeline,THEATER_TIMELINES,v=>{current.timeline=v},'timeline')));
   }else{
    body.append(check('启用这个来源',current.enabled,v=>{current.enabled=v},'enabled'));
    if(forum)body.append(grid(number('posts','每轮主帖'),number('replies','回复数')),
     select('回复分配',current.distribution,{per_post:'每帖回复数',total:'本轮总回复数'},v=>{current.distribution=v},'distribution'),
     grid(number('postMin','主帖最少字数',true),number('postMax','主帖最多字数'),number('replyMin','回复最少字数',true),number('replyMax','回复最多字数')),
     grid(number('show','显示主帖上限'),number('showReplies','每帖显示回复')));
    else body.append(grid(number('count','每轮弹幕'),number('show','显示上限'),number('min','最少字数',true),number('max','最多字数')));
    body.append(el('small','生成量填 0 可暂停，显示上限填 0 仅隐藏。最少字数可留空。'),
     section('style','身份、口吻与关注点',...Object.entries(sourceFields).map(([k,v])=>k==='layout'?select(v,current.layout,{'跟随区块':'跟随区块','紧凑':'紧凑','舒展':'舒展'},val=>{current.layout=val},k):input(k,v))));
    const mode=select('本组知情范围',current.mode,{public:'仅公开',levels:'指定秘密层级',all:'全知'},v=>{
     current.mode=v;current.levels=[];if(v==='public'&&!current.channels.length)current.channels=['scene'];
    },'mode');
    body.append(mode);
    if(current.mode==='all')body.append(el('small','本组可用所选材料里的全部已发生信息，包括私信与秘密。所有组共用一次请求，模型会看到获准材料的合集。'));
    else body.append(row(...Object.entries(channels).map(([k,v])=>check(v,current.channels.includes(k),on=>{current.channels=toggle(current.channels,k,on)}))));
    if(current.mode==='levels')body.append(row(...levels.map(k=>check(k,current.levels.includes(k),on=>{current.levels=toggle(current.levels,k,on)}))));
    const selected=plan.materials??[],available=materials.filter(m=>selected.includes(m.ref));
    const choices=section('material-'+view,'本区块取材 · 已选 '+available.length+' 项',
     el('small','勾选正文段落即确认该段已公开。只选观众看得到的内容。私信和秘密仍按各组权限过滤。没有获准材料就跳过本组。'));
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
    if(!available.length)body.append(el('small','尚未选择本区块的材料，请展开取材。'));
    body.append(choices);
   }
   body.append(row(button('复制来源',()=>change(()=>add(duplicateSource(current))),'sourceCopy'),
    button('另存为模板',()=>{
     const t=duplicateSource(normalizeSource(view,current));t.name=current.name;
     change(()=>plan.templates.push(t));
    },'sourceRegister'),
    ...(!theater||!current.enabled?[button('移除来源',()=>change(()=>{plan.sources=plan.sources.filter(s=>s!==current)}),'sourceRemove')]:[])));
  }else body.append(el('small','可添加多个来源，分别设置数量、写法和知情范围。'));
  body.append(library(),row(button('保存来源',save,'sourceSave'),button('放弃修改并重读',load,'sourceReload'),
    button('收起',()=>{if(!leave().allowed){status.textContent=leave().reason;return}expanded=false;render()})));
  refresh();
 }
 render();
 return {requestLeave:leave,confirmLeave:()=>{const state=leave();if(!state.allowed)status.textContent=state.reason;return state.allowed},
  settled:()=>pending,dispose(){alive=false;draft=baseline=null;materials=[];undo=[];root.replaceChildren()}};
}

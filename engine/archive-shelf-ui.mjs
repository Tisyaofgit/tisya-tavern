import {copyContextText,exportContextText} from '../config/context-export.js';

export const shelfStyle=`
:is(#tisya-archive-shelf,#tisya-book-tables){--line:#cab2794a;--gold:#e2cb92;color:#e0dfcb;overflow-wrap:anywhere;padding-bottom:32px}
:is(#tisya-archive-shelf,#tisya-book-tables) :is(input,select,textarea,button){font:inherit;min-width:0;max-width:100%;min-height:44px;color:inherit;box-sizing:border-box;background:#092e26;border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin:0;box-shadow:none}
:is(#tisya-archive-shelf,#tisya-book-tables) :is(input,select,textarea){width:100%}
:is(#tisya-archive-shelf,#tisya-book-tables) :is(input,select,textarea,button):focus-visible{outline:2px solid var(--gold);outline-offset:2px}
:is(#tisya-archive-shelf,#tisya-book-tables) :is(small,p,label,summary){display:block;font-size:13px;color:#b1c3b5;margin:8px 0;line-height:1.65}
:is(#tisya-archive-shelf,#tisya-book-tables) :is(summary,button){cursor:pointer;white-space:normal}
:is(#tisya-archive-shelf,#tisya-book-tables) [role=status]:empty{margin:0}
:is(#tisya-archive-shelf,#tisya-book-tables) :is([role=status],summary,dt){color:var(--gold)}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-actions button{flex:1 1 auto}
:is(#tisya-archive-shelf,#tisya-book-tables) button[aria-pressed=true],:is(#tisya-archive-shelf,#tisya-book-tables) button.tisya-shelf-primary{background:#e0ca94;color:#13362a}
:is(#tisya-archive-shelf,#tisya-book-tables) button:disabled{opacity:.5}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-row{width:100%;text-align:left;background:transparent;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;border:0;border-bottom:1px solid var(--line);border-radius:0;padding:12px 2px;gap:3px 10px}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-row:hover{background:#bac6a30b}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-row strong{font-size:17px;font-weight:normal}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-row small{margin:0;grid-column:1}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-row::after{content:'›';font:22px Georgia;color:var(--gold);grid-column:2;grid-row:1/3}
:is(#tisya-archive-shelf,#tisya-book-tables) dl{margin:0}
:is(#tisya-archive-shelf,#tisya-book-tables) dt{font-size:12px;margin-top:14px}
:is(#tisya-archive-shelf,#tisya-book-tables) dd{margin:2px 0;white-space:pre-wrap}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-column{display:grid;grid-template-columns:24px minmax(0,1fr) minmax(0,1fr);align-items:center;gap:8px}
:is(#tisya-archive-shelf,#tisya-book-tables) [type=checkbox]{width:19px;min-height:19px;accent-color:var(--gold)}
:is(#tisya-archive-shelf,#tisya-book-tables) .tisya-shelf-preview{white-space:pre-wrap;user-select:text;padding:10px 0;border-block:1px solid var(--line);margin-top:8px}
`;

export function shelfControls(doc,run){
 const el=(tag,text,cls)=>{
  const n=doc.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 };
 const button=(name,fn,cls)=>{
  const b=el('button',name,cls);b.type='button';b.onclick=()=>run(fn,b);return b;
 };
 const actions=(...buttons)=>{const row=el('div',null,'tisya-shelf-actions');row.append(...buttons);return row;};
 const line=(title,meta,fn)=>{
  const b=button('',fn,'tisya-shelf-row');b.append(el('strong',title),el('small',meta));return b;
 };
 const option=(text,value)=>{const o=el('option',text);o.value=value;return o;};
 const field=(label,control)=>{const l=el('label',label);l.append(control);return l;};
 const input=(value,max=256)=>{const n=el('input');n.value=value;n.maxLength=max;return n;};
 return {el,button,actions,line,option,field,input};
}

const labels={objects:'对象',forms:'表单',history:'历史'};
const date=n=>n?new Date(n).toLocaleString('zh-CN',{hour12:false}):'早期存档';
const errorText=e=>({
 SHELF_STALE:'档案或账号已变化，请刷新存档库。',SAVE_CONFLICT:'其他窗口刚保存了更新，请刷新后再选。',
 SHELF_TIMEOUT:'本次操作超时，请刷新后核对保存结果。',COMPOSITION_UNIT:'单位已存在或不匹配，请检查字段表达。',
 COMPOSITION_BUDGET:'简表过长，请减少字段。',SHELF_UNAVAILABLE:'这份存档暂时无法读取，请检查本地存储。',
 SAVE_UNAVAILABLE:'未能核实这份存档的归属，已停止读取。'
})[e?.code]??(/^(COMPOSITION_|FORMAT_)/.test(e?.code)?'请勾选字段，核对宏名、双花括号和字段中的 {x}。':'操作未完成，请刷新后重试。');

export function mountArchiveShelf(main,{service,canImport=false,onImport,subscribe,saveFile,copy}){
 const doc=main.ownerDocument,win=doc.defaultView,session=service.open();
 const {el,button,actions,line,option,field,input}=shelfControls(doc,run);
 const status=el('p'),body=el('section'),slot=el('div'),note=text=>el('p',text);
 status.setAttribute('role','status');body.className='tisya-sub-card';
 let disposed=false,pending=false,book,selected,list=[],tab='objects',filter='',page=0,category='',item=null;
 const live=()=>!disposed&&session.current()&&main.isConnected;
 const say=text=>{status.textContent=text;};
 function reset(){
  book=null;selected=null;item=null;slot.replaceChildren();body.replaceChildren();
 }
 async function run(task){
  if(!live()||pending)return;
  pending=true;body.inert=true;slot.inert=true;say('正在核对存档…');
  try{
   await task();
   if(live()&&status.textContent==='正在核对存档…')say('');
  }catch(e){
   if(!live())return;
   if(['SAVE_UNAVAILABLE','SAVE_CONFLICT','SHELF_STALE','SHELF_TIMEOUT'].includes(e.code))reset();
   say(errorText(e));
  }finally{pending=false;body.inert=false;slot.inert=false;}
 }
 const announce=(message)=>{say(message);if(status.scrollIntoView)status.scrollIntoView({block:'nearest'});};
 const back=()=>{main.scrollIntoView?.({block:'start'});};
 const save=saveFile??((blob,name)=>exportContextText(blob,name,{document:doc,load:()=>import('/scripts/file-export.js').catch(()=>({}))}));
 async function copyText(text){
  if(!text||!live())return;
  try{await (copy??(value=>copyContextText(doc,value)))(text);if(live())announce('已复制。');}
  catch{
   if(!live())return;
   const box=el('textarea');box.readOnly=true;box.rows=5;box.value=text;
   slot.replaceChildren(box);box.focus();box.select();say('请长按选中的文字复制。');
  }
 }
 async function download(name,mode,text){
  if(!text||!live())return;
  const stem=name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,48)||'档案';
  await save(new Blob([text],{type:(mode==='yaml'?'application/yaml':mode==='md'?'text/markdown':'text/plain')+';charset=utf-8'}),stem+'.'+mode);
  if(live())announce('已交给系统保存，请妥善保管。');
 }
 async function downloadHistory(name,rows){
  await book.verify();
  await download(name,'txt',rows.map(r=>[r.time,r.title,r.text].filter(Boolean).join(' · ')).join('\n\n'));
 }
 async function refresh(){
  reset();list=[];list=await session.list();if(!live())return;
  if(!list.length){body.append(note('还没有能核实归属的本地存档。故事首次保存后会自动出现在这里。'));return;}
  const search=input('');search.type='search';search.placeholder='输入存档名或人物名';search.setAttribute('aria-label','查找存档或人物');
  const entries=el('div'),counts=new Map(),ordinals=new Map();
  for(const entry of list){
   const n=(counts.get(entry.name)??0)+1;
   counts.set(entry.name,n);ordinals.set(entry,n);
  }
  const caption=entry=>[entry.isCurrent?'当前故事':'',counts.get(entry.name)>1?'同名存档 '+ordinals.get(entry):'',
   date(entry.updatedAt),'版本 '+entry.revision].filter(Boolean).join(' · ');
  const draw=()=>{
   entries.replaceChildren();
   const found=list.filter(r=>r.name.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
   if(!found.length)entries.append(note('没有同名存档。找人物请点「跨档找人」。'));
   for(const entry of found)entries.append(line(entry.name,caption(entry),async()=>{
    const data=await entry.read();if(!live())return;
    selected=entry;book=data;choose('objects');back();
   }));
  };
  async function find(){
   if(!search.value.trim()){say('先写下人物名字或其中几个字。');search.focus();return;}
   const hits=await session.find(search.value);if(!live())return;
   entries.replaceChildren(note(hits.length?'找到 '+hits.length+' 份人物档案。':'没有找到可见的同名人物。'));
   let shown=0;
   function more(){
    for(const hit of hits.slice(shown,shown+32)){
     const {title,handle,index}=hit;
     entries.append(line(title,handle.name+' · '+caption(handle),async()=>{
      const data=await handle.read();if(!live())return;
      const person=data.objects.filter(x=>x.person)[index];
      if(person?.title!==title){say('档案已变化，请刷新。');return;}
      selected=handle;book=data;tab='objects';page=0;filter=category='';
      await inspect(person.id);
     }));
    }
    shown+=32;
    if(shown<hits.length){
     const next=button('更多人物',()=>{next.remove();more();});
     entries.append(next);
    }
   }
   more();
  }
  body.append(el('h3',list.length+' 份存档'),search,actions(button('查存档',draw),button('跨档找人',find)),entries);
  search.oninput=draw;search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();void run(find);}};draw();
 }
 function choose(kind){
  tab=kind;page=0;filter='';category='';browse();
 }
 function browse(){
  item=null;slot.replaceChildren();
  const rows=book[tab],history=tab==='history',tabs=actions();
  for(const [kind,label] of Object.entries(labels)){
   const b=button(label+' '+book[kind].length,()=>choose(kind));b.setAttribute('aria-pressed',String(tab===kind));tabs.append(b);
  }
  const type=el('select'),search=input(''),results=el('div');
  search.type='search';search.placeholder=history?'查找事件、摘要或字段变更':'查找名称或表名';
  search.setAttribute('aria-label',search.placeholder);search.value=filter;
  type.setAttribute('aria-label','筛选类别');type.append(option('全部类别',''));
  if(!history)for(const table of new Set(rows.map(r=>r.table)))type.append(option(table,table));
  type.value=category;
  body.replaceChildren(el('h3',selected.name),el('small',date(selected.updatedAt)+' · 版本 '+selected.revision),tabs);
  if(!history&&type.options.length>2)body.append(type);
  if(history){
   body.append(note('按故事时间查看已记录的事件和摘要。字段更新只列变动项目。'));
   if(rows.length)body.append(button('保存这份历史',()=>downloadHistory(selected.name+' · 历史',rows)));
  }
  body.append(search,results);
  function draw(){
   results.replaceChildren();
   const q=filter.toLocaleLowerCase().trim();
   const found=rows.filter(r=>(!category||r.table===category)&&[r.title,r.table,r.time,r.text].some(s=>s?.toLocaleLowerCase().includes(q)));
   if(!found.length)results.append(note(q?'没有匹配的条目。':'这份存档暂无可见'+labels[tab]+'。'));
   for(const row of found.slice(page*32,(page+1)*32)){
    const id=history?row.objectId:row.id;
    results.append(line(row.title,history?[row.time,row.text?.slice(0,110)].filter(Boolean).join(' · '):row.table,()=>inspect(id)));
   }
   if(found.length>32){
    const prev=button('上一页',()=>{page--;draw();back();}),next=button('下一页',()=>{page++;draw();back();});
    prev.disabled=!page;next.disabled=(page+1)*32>=found.length;
    results.append(actions(prev,el('small',(page+1)+' / '+Math.ceil(found.length/32)),next));
   }
  }
  search.oninput=()=>{filter=search.value;page=0;draw();};
  type.onchange=()=>{category=type.value;page=0;draw();};
  draw();back();
 }
 async function inspect(id){
  await book.verify();if(!live())return;
  item=book.detail(id);if(!item)return;
  const record=item,fields=el('dl'),history=el('details'),tools=actions();
  for(const f of record.fields)fields.append(el('dt',f.label),el('dd',f.value));
  body.replaceChildren(button('‹ 返回'+labels[tab],browse),el('small',selected.name+'  /  '+item.table),el('h3',item.title));
  if(item.person){
   if(canImport&&!selected.isCurrent)tools.append(button('带入当前故事',async()=>{
    const ticket=await book.transfer(id);if(live())await onImport(ticket);
   },'tisya-shelf-primary'));
   tools.append(button('保存人物 YAML',async()=>download(record.title,'yaml',await book.exportPerson(id,'yaml'))),
    button('复制人物',async()=>copyText(await book.exportPerson(id,'yaml'))));
  }
  tools.append(button('保存可读版',async()=>download(record.title,'md',await book.exportReading(id))));
  if(record.history.length)tools.append(button('保存相关历史',()=>downloadHistory(record.title+' · 相关历史',record.history)));
  body.append(tools);
  if(item.person)body.append(note('人物 YAML 可重新载入，关系、资产和旧故事进度留在原档。可读版和相关历史分开保存。'));
  const compose=el('div');
  body.append(button('选栏拼成简表',async()=>{
   const presets=await book.formats(record.tableKey);if(live())editFormat(record,presets,compose);
  }),compose,fields);
  if(record.history.length){
   history.append(el('summary','相关历史 · '+record.history.length));
   history.ontoggle=()=>{
    if(!history.open||history.children.length>1)return;
    for(const h of record.history)history.append(h.objectId===id?note([h.time,h.text].filter(Boolean).join(' · ')):
     line(h.title,h.time,()=>inspect(h.objectId)));
   };
   body.append(history);
  }
  back();
 }
 function editFormat(record,presets,container){
  const picker=el('select'),name=input('简表',36),outer=input('{{简表}}',2000),separator=input('，',16),options=el('div'),preview=el('div',null,'tisya-shelf-preview');
  const boxes=new Map();let previous='简表',saved;
  function setup(format){
   saved=format;options.replaceChildren();boxes.clear();preview.replaceChildren();
   name.value=previous=format?.name??'简表';separator.value=format?.separator??'，';outer.value=format?.template??'{{简表}}';
   const chosen=new Map(format?.columns?.map(c=>[c.key,c.expression]));
   for(const f of record.fields){
    const check=el('input'),expression=input(chosen.get(f.key)??'{x}');
    check.type='checkbox';check.checked=format?chosen.has(f.key):!boxes.size;
    check.setAttribute('aria-label','选取'+f.label);expression.setAttribute('aria-label',f.label+'的表达');
    const row=el('div',null,'tisya-shelf-column');row.append(check,el('span',f.label),expression);
    options.append(row);boxes.set(f.key,{check,expression});
   }
   remove.hidden=!format;
  }
  function reload(selected){
   picker.replaceChildren(option('新建模板',''));
   for(const f of presets.entries)picker.append(option(f.name,f.name));
   picker.value=selected;setup(presets.entries.find(x=>x.name===selected));
  }
  picker.onchange=()=>reload(picker.value);
  name.oninput=()=>{outer.value=outer.value.replaceAll('{{'+previous+'}}',()=> '{{'+name.value.trim()+'}}');previous=name.value.trim();};
  function form(){
   const columns=[];
   // Preserve bindings that are absent here. They are omitted at render time.
   const added=new Set();
   for(const c of saved?.columns??[])if(!boxes.has(c.key)||boxes.get(c.key).check.checked){
    columns.push({key:c.key,expression:boxes.get(c.key)?.expression.value??c.expression});added.add(c.key);
   }
   for(const [key,{check,expression}] of boxes)if(check.checked&&!added.has(key))columns.push({key,expression:expression.value});
   return {name:name.value.trim(),columns,separator:separator.value,template:outer.value};
  }
  const display=async()=>{
   const text=await book.preview(record.id,form());if(live())preview.textContent=text||'暂无可用字段。';return text;
  };
  const remove=button('移除模板',async()=>{
   if(!saved||!win.confirm('移除这份简表模板？存档内容会保留。'))return;
   presets=await book.store(record.id,saved,presets.revision,true);
   if(live()){reload('');announce('已移除模板。');}
  });
  const store=button('保存模板',async()=>{
   const next=form();
   if(saved?.name!==next.name&&presets.entries.some(f=>f.name===next.name)){announce('已有同名模板，请先选中它，或换个名称。');return;}
   presets=await book.store(record.id,next,presets.revision);
   if(live()){reload(next.name);announce('模板已保存，其他存档的同类表单也能使用。');}
  });
  container.oninput=()=>preview.replaceChildren();
  container.replaceChildren(field('同类表单可复用的模板',picker),field('宏名',name),field('外层模板',outer),
   field('分隔符',separator),note('勾选要用的栏。{x} 取可见值，数量可写成 {x}{单位}。保存后可在「宏与叙事模板」中选用，外层模板仅用于本地预览和复制。'),options,
   actions(button('预览',display),button('复制简表',async()=>copyText(await display())),store,remove),preview);
  reload(presets.entries[0]?.name??'');
 }
 const tools=actions(button('全部存档',refresh),button('刷新',async()=>{
  const previous=selected;
  await refresh();
  if(!live()||!previous)return;
  const entry=list.find(r=>r.matches(previous));
  if(!entry)return;
  const data=await entry.read();if(!live())return;
  selected=entry;book=data;choose(tab);
 }));
 main.replaceChildren(el('style',shelfStyle),note('保存在当前浏览器。删除聊天后，已保存的档案仍可查阅。换设备或清除网站数据前，请先导出。'),tools,status,slot,body);
 async function validate(){
  if(!live()||pending||!book)return;
  const original=book;
  try{await original.verify();}
  catch{if(live()&&book===original){reset();say('这份存档已更新，请刷新后查看。');}}
 }
 const stop=subscribe?.(validate);
 win?.addEventListener('focus',validate);
 const ready=run(refresh);
 return {kind:'archive-shelf',ready,dispose(){disposed=true;session.dispose();stop?.();win?.removeEventListener('focus',validate);main.replaceChildren();}};
}

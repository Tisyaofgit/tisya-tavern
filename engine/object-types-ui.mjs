import {compileObjectTypes} from './object-types.mjs';

const style=`
.tisya-object-types{--line:#cab2794a;--gold:#e2cb92;color:#e0dfcb;min-width:0;overflow-wrap:anywhere;padding-bottom:24px}
.tisya-object-types :is(input,select,textarea,button){font:inherit;color:inherit;min-width:0;max-width:100%;min-height:44px;box-sizing:border-box;background:#092e26;border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.tisya-object-types :is(input,select,textarea){display:block;width:100%;margin-top:5px}
.tisya-object-types :is(input,select,textarea,button):focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.tisya-object-types fieldset{min-width:0;margin:0;padding:0;border:0}
.tisya-object-types :is(label,p){display:block;font-size:13px;line-height:1.65;color:#b1c3b5;margin:8px 0}
.tisya-object-types p:empty{display:none}
.tisya-object-types [role=status],.tisya-object-types .ot-title{color:var(--gold)}
.tisya-object-types button{cursor:pointer;white-space:normal}
.tisya-object-types button:disabled{opacity:.5;cursor:default}
:is(#tisya-shell,body) .tisya-object-types button:is([aria-pressed=true],.ot-primary:enabled){background:#e0ca94;color:#13362a}
.tisya-object-types .ot-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:12px 0}
.tisya-object-types .ot-actions>*{flex:1 1 auto}
.tisya-object-types .ot-grid{display:grid;gap:0 12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr))}
.tisya-object-types .ot-group{max-height:260px;overflow:auto}
.tisya-object-types .ot-check{display:flex;gap:8px;align-items:center;min-height:44px;margin:0}
:is(#tisya-shell,body) .tisya-object-types [type=checkbox]{flex:0 0 20px;min-height:20px;height:20px;width:20px;margin:0;padding:0;accent-color:var(--gold)}
.tisya-object-types .ot-detail{padding:6px 0;border-block:1px solid var(--line);margin:10px 0}
.tisya-object-types .ot-list{display:grid;gap:8px}
.tisya-object-types .ot-list button{text-align:left}
`;
const tabs={types:'类型',objects:'对象',find:'查找'};
const errors={
 TYPE_SCHEMA:'请检查类型名称和填写格式。',TYPE_KEY:'稳定键和能力名限 1 至 64 个中英文、数字、下划线或连字符，请避开保留字。',
 TYPE_DUPLICATE:'稳定键或能力名重复，请检查。',TYPE_REFERENCE:'请先解除引用或重新选择类型。',
 TYPE_CYCLE:'这会让类型循环继承，未采用本次选择。',TYPE_DEPTH:'继承层级过深，请减少层级。',
 TYPE_LIMIT:'定义或绑定数量已达上限。',TYPE_BUSY:'请等待上一项操作完成。',
 TYPE_STORAGE:'类型登记不完整，请核对当前存档。',TYPE_UNAVAILABLE:'请先打开故事，再重新读取。'
};
const address=(table,id)=>JSON.stringify([table,id]);
const title=t=>t.label===t.id?t.label:t.label+'（'+t.id+'）';
const toggle=(items,id,on)=>on?[...new Set([...items,id])]:items.filter(x=>x!==id);
const capabilities=types=>[...new Set(types.flatMap(t=>t.capabilities))];
const blank=()=>({id:'',label:'',parents:[],capabilities:[]});

export function mountObjectTypes(main,{service}){
 const doc=main.ownerDocument,win=doc.defaultView;
 function el(tag,text,cls){
  const node=doc.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
 }
 const note=text=>el('p',text);
 function group(cls,...nodes){const n=el('div',null,cls);n.append(...nodes);return n;}
 const actions=(...nodes)=>group('ot-actions',...nodes);
 const grid=(...nodes)=>group('ot-grid',...nodes);
 const root=el('section',null,'tisya-object-types'),pane=el('fieldset'),nav=el('nav',null,'ot-actions');
 const body=el('section',null,'tisya-sub-card'),status=note(),summary=note();
 nav.setAttribute('aria-label','类型与能力');status.setAttribute('role','status');
 let session,version,draft,base,compiled,tables=[],records=new Map(),tab='types',typeId,tableId,recordId;
 let creating,dirty=false,busy=false,disposed=false,blocked=false,pending=Promise.resolve();
 let filterType='',filterCapability='',offset=0;
 const mounted=()=>!disposed&&root.parentNode===main;
 function live(){try{return mounted()&&session?.current()===true;}catch{return false;}}
 const unfinished=()=>!!creating&&(!!creating.id||!!creating.label||!!creating.parents.length||!!creating.capabilities.length);
 const unsaved=()=>dirty||unfinished();
 function expire(){
  body.replaceChildren();summary.textContent='';draft=base=creating=version=compiled=null;tables=[];records.clear();
  typeId=tableId=recordId=filterType=filterCapability='';blocked=true;dirty=false;
  status.textContent='当前故事或版本已变化，请打开已接入的故事并重新读取。';sync();
 }
 function active(){
  if(busy||blocked||!mounted())return false;
  if(!live()){expire();return false;}
  return true;
 }
 function button(text,action,fn){
  const b=el('button',text);b.type='button';b.dataset.typeAction=action;
  b.onclick=()=>{if(!busy&&mounted()&&!b.disabled&&root.contains(b)&&(action==='reload'||active()))fn();};
  return b;
 }
 function field(label,key,input){
  input.dataset.typeKey=key;input.setAttribute('aria-label',label);
  const row=el('label',label);row.append(input);return row;
 }
 function select(label,key,rows,value,change){
  const n=el('select');
  for(const row of rows){const o=el('option',row.label);o.value=row.id;n.append(o);}
  n.value=value;
  n.onchange=()=>{if(active()&&root.contains(n)&&rows.some(r=>r.id===n.value))change(n.value);};
  return field(label,key,n);
 }
 function checks(label,key,options,ids,change){
  const box=group('ot-group ot-grid');
  box.setAttribute('role','group');box.setAttribute('aria-label',label);
  for(const t of options){
   const input=el('input'),row=el('label',null,'ot-check');
   input.type='checkbox';input.dataset.typeKey=key;input.value=t.id;input.checked=ids.includes(t.id);
   input.onchange=()=>{if(active()&&root.contains(input)&&!change(t.id,input.checked))input.checked=!input.checked;};
   row.append(input,el('span',title(t)));box.append(row);
  }
  return [el('p',label,'ot-title'),box];
 }
 function sync(){
  pane.disabled=busy||blocked||!draft;reload.disabled=busy;
  save.disabled=busy||blocked||!dirty||unfinished();cancel.disabled=busy||!unsaved();
  root.setAttribute('aria-busy',String(busy));
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.typeTab===tab));
  if(draft)summary.textContent=draft.types.length+' 种类型 · '+capabilities(draft.types).length+' 项能力 · '+draft.assignments.length+' 个已绑定对象';
 }
 function edited(next){
  if(!creating){dirty=true;compiled=next;}
  status.textContent=unfinished()?'点击「创建类型」加入草稿。':dirty?'有尚未保存的修改。':'';
  sync();
 }
 function verify(config){
  try{return compileObjectTypes(config);}
  catch(e){status.textContent=errors[e?.code]??'请检查类型定义和对象绑定。';return null;}
 }
 // Selecting another table or refining a search does not change the graph.
 const graph=()=>compiled??=verify(draft);
 const typeRows=()=>draft.types.map(t=>({id:t.id,label:title(t)}));
 function describe(node,info,direct){
  const inherited=info?.types.filter(id=>!direct.includes(id))??[];
  const labels=typeRows().filter(t=>inherited.includes(t.id)).map(t=>t.label);
  node.replaceChildren(note('继承类型 · '+(labels.join('、')||'无')),note('全部能力 · '+(info?.capabilities.join('、')||'无')));
 }
 function typeEditor(){
  const types=draft.types;
  if(!types.length)creating??=blank();
  const current=types.find(t=>t.id===typeId)??types[0],row=creating??current;
  const detail=group('ot-detail');
  function inspect(){
   const book=verify({types,assignments:[]});
   if(book)describe(detail,book.describeType(row.id),[row.id]);else detail.replaceChildren();
  }
  if(!creating){
   const picker=select('编辑类型','type',typeRows(),row.id,id=>{typeId=id;draw();});
   body.append(picker,actions(button('新建类型','add',()=>{
    if(!verify({types,assignments:[]}))return;
    creating=blank();draw();body.querySelector('[data-type-key=id]').focus();
   }),button('删除类型','remove',()=>{
    if(types.some(t=>t.parents.includes(row.id))||draft.assignments.some(a=>a.types.includes(row.id))){
     status.textContent='仍有子类型或对象直接引用它，请先解除绑定。';return;
    }
    if(!win.confirm('从草稿删除「'+title(row)+'」？保存后生效。')||!active())return;
    draft.types=types.filter(t=>t!==row);typeId=null;edited();draw();
   })));
  }else body.append(note('一个对象可同时具备多个类型。稳定键创建后固定，显示名称可以修改。'));
  function input(key,value,change){
   const n=el(key==='capabilities'?'textarea':'input');
   if(key==='capabilities')n.rows=2;
   n.value=value;
   n.oninput=()=>{
    if(!active()||!root.contains(n)||n.readOnly)return;
    change(n.value);edited();
    if(!creating){
     body.querySelector('[data-type-key=type]').selectedOptions[0].textContent=title(row);
     inspect();
    }
   };
   return n;
  }
  const id=input('id',row.id,v=>{row.id=v;});id.readOnly=!creating;
  const label=input('label',row.label,v=>{row.label=v;});
  if(creating){id.placeholder='例如 渡船';label.placeholder='留空沿用稳定键';}
  body.append(grid(field('稳定键','id',id),field('显示名称','label',label)));
  const caps=input('capabilities',row.capabilities.join('，'),v=>{row.capabilities=v.split(/[，,、\n]/u).map(x=>x.trim()).filter(Boolean);});
  caps.placeholder='例如 载客，靠泊';body.append(field('直接能力','capabilities',caps),note('用逗号或换行分隔。能力用于匹配对象，不授予读写权限。'));
  const known=capabilities(types);
  if(known.length)body.append(select('复用已有能力','capability',[{id:'',label:'选择后加入'},...known.map(id=>({id,label:id}))],'',value=>{
   if(value&&!row.capabilities.includes(value)){
    caps.value=[...row.capabilities,value].join('，');caps.oninput();
   }
   body.querySelector('[data-type-key=capability]').value='';
  }));
  const candidates=types.filter(t=>t!==row);
  if(candidates.length)body.append(...checks('父类型 · 可多选','parent',candidates,row.parents,(key,on)=>{
   const parents=toggle(row.parents,key,on);
   if(!creating&&!verify({types:types.map(t=>t===row?{...row,parents}:t),assignments:[]}))return false;
   row.parents=parents;edited();if(!creating)inspect();return true;
  }));
  if(!creating){body.append(detail);inspect();return;}
  const create=button('创建类型','create',()=>{
   const next={...row,id:row.id.trim(),label:row.label.trim()||row.id.trim()};
   if(!next.id){status.textContent='请输入类型的稳定键。';return;}
   const proposed={...draft,types:[...types,next]};
   const book=verify(proposed);if(!book)return;
   draft=proposed;typeId=next.id;creating=null;edited(book);draw();
  });
  const controls=actions(create);
  if(types.length)controls.append(button('放弃新建','discard',()=>{creating=null;draw();status.textContent=dirty?'有尚未保存的修改。':'';}));
  body.append(controls);
 }
 function objectEditor(book){
  if(!tables.length){body.append(note('请先在当前故事中建立可用的对象档案。'));return;}
  const table=tables.find(t=>t.id===tableId)??tables[0];tableId=table.id;
  const record=table.records.find(r=>r.id===recordId)??table.records[0];recordId=record.id;
  body.append(grid(select('资料表','table',tables,tableId,v=>{tableId=v;recordId=null;draw();}),
   select('对象','recordId',table.records,recordId,v=>{recordId=v;draw();})));
  if(!draft.types.length){body.append(note('请先在「类型」中创建一个类型。'));return;}
  const detail=group('ot-detail'),same=a=>a.table===tableId&&a.recordId===recordId;
  let chosen=draft.assignments.find(same)?.types??[];
  body.append(...checks('直接绑定 · 可多选','assign',draft.types,chosen,(id,on)=>{
   const types=toggle(chosen,id,on),assignments=draft.assignments.filter(a=>!same(a));
   if(types.length)assignments.push({table:tableId,recordId,types});
   const next=verify({...draft,assignments});if(!next)return false;
   chosen=types;draft.assignments=assignments;edited(next);describe(detail,next.describe(tableId,recordId),chosen);return true;
  }),detail,note('取消所有勾选可解除绑定，原档案保留。'));
  describe(detail,book.describe(tableId,recordId),chosen);
 }
 function search(book){
  if(!draft.types.length){body.append(note('当前还没有可查找的类型。'));return;}
  const choices=capabilities(draft.types);
  if(!draft.types.some(t=>t.id===filterType))filterType='';
  if(!choices.includes(filterCapability))filterCapability='';
  body.append(grid(select('按类型','filterType',[{id:'',label:'全部类型'},...typeRows()],filterType,v=>{filterType=v;offset=0;draw();}),
   select('按能力','filterCapability',[{id:'',label:'全部能力'},...choices.map(id=>({id,label:id}))],filterCapability,v=>{filterCapability=v;offset=0;draw();})));
  const requirements={};
  if(filterType)requirements.types=[filterType];
  if(filterCapability)requirements.capabilities=[filterCapability];
  const results=(filterType||filterCapability?book.list(requirements):draft.assignments).filter(a=>records.has(address(a.table,a.recordId)));
  const page=20,list=group('ot-list');offset=Math.min(offset,Math.max(0,Math.floor((results.length-1)/page)*page));
  body.append(note('找到 '+results.length+' 个对象，含继承匹配。'),list);
  for(const a of results.slice(offset,offset+page)){
   const row=records.get(address(a.table,a.recordId));
   list.append(button(row,'result',()=>{tableId=a.table;recordId=a.recordId;tab='objects';draw();}));
  }
  if(results.length>page){
   const prev=button('上一页','prev',()=>{offset-=page;draw();}),next=button('下一页','next',()=>{offset+=page;draw();});
   prev.disabled=offset===0;next.disabled=offset+page>=results.length;
   body.append(actions(prev,note((offset+1)+' – '+Math.min(offset+page,results.length)),next));
  }
 }
 function draw(){
  body.replaceChildren();sync();
  if(!draft)return;
  if(tab==='types'){typeEditor();return;}
  const book=graph();if(!book)return;
  if(tab==='objects')objectEditor(book);else search(book);
 }
 function adopt(value){
  if(!live()){expire();return;}
  version=value.version;base=structuredClone(value.config);draft=structuredClone(base);
  records.clear();tables=value.tables.filter(t=>t.records.length).map(t=>{
   const counts=new Map(),seen=new Map();
   for(const r of t.records)counts.set(r.label,(counts.get(r.label)??0)+1);
   return {...t,records:t.records.map(r=>{
    const i=(seen.get(r.label)??0)+1;seen.set(r.label,i);
    const label=counts.get(r.label)>1?r.label+' · 同名 '+i:r.label;
    records.set(address(t.id,r.id),t.label+' · '+label);return {id:r.id,label};
   })};
  });
  blocked=dirty=false;creating=compiled=null;draw();
 }
 function run(kind,task){
  if(busy||!mounted())return pending;
  busy=true;status.textContent=kind==='save'?'正在保存…':'正在读取…';sync();
  pending=(async()=>{
   try{
    const result=await task();
    if(!mounted())return;
    adopt(result);
    if(live())status.textContent=kind==='save'?'已保存当前故事的类型与能力。':'';
   }catch(e){
    if(!mounted())return;
    if(!live()||/CONFLICT|STALE|CHANGED|ACCESS|DENIED|SCOPE|TIMEOUT|DETACHED/.test(e?.code??'')){expire();return;}
    status.textContent=errors[e?.code]??'操作未完成，请检查当前故事并重新读取。';
   }finally{busy=false;if(mounted())sync();}
  })();
  return pending;
 }
 function refresh(){
  if(unsaved()&&!win.confirm('重新读取将放弃草稿，继续吗？'))return;
  return run('read',()=>{
   if(!live()||blocked){session?.dispose();session=service.open();}
   return session.read();
  });
 }
 function revert(){
  creating=compiled=null;draft=structuredClone(base);dirty=false;status.textContent='';draw();
 }
 const reload=button('重新读取','reload',refresh);
 const cancel=button('取消修改','cancel',()=>{if(win.confirm('放弃尚未保存的修改？')&&active())revert();});
 const save=button('保存配置','save',()=>{
  if(!graph()||unfinished())return;
  return run('save',()=>session.save(structuredClone(draft),version));
 });save.className='ot-primary';
 for(const [key,label]of Object.entries(tabs)){
  const b=button(label,'tab',()=>{
   if(tab===key)return;
   if(unfinished()){status.textContent='请先创建类型或放弃新建。';return;}
   if(!graph())return;
   creating=null;tab=key;draw();
  });
  b.dataset.typeTab=key;nav.append(b);
 }
 pane.append(nav,body);
 root.append(el('style',style),summary,pane,actions(reload,cancel,save),status);main.replaceChildren(root);
 function checkScope(){if(mounted()&&!live())expire();}
 win.addEventListener('focus',checkScope);
 const ready=refresh();
 return {kind:'object-types',ready,settled:()=>pending,
  requestLeave(){checkScope();return {allowed:!busy&&!unsaved(),dirty:unsaved(),reason:busy?'正在处理，请稍候。':unsaved()?'还有尚未保存的修改。':''};},
  confirmLeave(){
   if(busy)return false;
   checkScope();
   if(!unsaved())return true;
   if(!win.confirm('放弃尚未保存的修改？'))return false;
   if(active())revert();return true;
  },
  dispose(){if(disposed)return;disposed=true;win.removeEventListener('focus',checkScope);session?.dispose();root.remove();}
 };
}

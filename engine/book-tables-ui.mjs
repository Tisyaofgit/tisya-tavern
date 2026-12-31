import {decode} from './common.mjs';
import {shelfControls,shelfStyle} from './archive-shelf-ui.mjs';

const labels={TEXT:'文本',LONG_TEXT:'长文本',INTEGER:'整数',NUMBER:'数值',BOOL:'是或否',ENUM:'选项'};
const limit=20;
const fallback='操作未完成，请核对输入和当前存档后重试。';
const errorMessage=code=>{
 if(['CHAT_CHANGED','ENGINE_NOT_BOUND','WORK_STALE'].includes(code))return '请在已接入的故事里重新打开玩法表单。';
 if(['SAVE_CONFLICT','BOOK_STALE','REFERENCE_BOOK_STALE','BOOK_TABLE_STALE'].includes(code))return '存档或世界书已变化。请先复制需要保留的输入，再重新读取。';
 if(code==='BOOK_VERSION_CONTENT')return '本档已使用过同一版本。请恢复原定义，或提升世界书的包版本。';
 if(code==='BOOK_DOWNGRADE')return '本档使用过较新的版本，请检查所选世界书。';
 if(code==='BOOK_SCHEMA_CHANGE')return '表结构与已有记录不兼容，请核对原字段、单位和取值约束。';
 if(code==='BOOK_ACCESS')return '表单已停用或记录、字段没有访问权限，请核对当前故事。';
 if(code==='BOOK_EDITION')return '本档的进度与当前世界书不兼容。请恢复原有版本。';
 if(typeof code!=='string')return fallback;
 if(code.startsWith('WORKSHOP_DEPENDENCY_'))return '请检查世界书的依赖与版本。';
 if(code.includes('DUPLICATE')||code.includes('EXISTS'))return '记录标识或定义已存在，请核对后重试。';
 if(code.startsWith('BOOK_'))return '请核对本故事的世界书、表单定义与字段内容。';
 return fallback;
};

function control(spec,raw,{el,option}){
 const choice=spec.type==='ENUM'||spec.type==='BOOL';
 const node=el(choice?'select':spec.type==='LONG_TEXT'?'textarea':'input');
 if(choice){
  node.append(option('未填写',''));
  if(spec.type==='BOOL')node.append(option('是','true'),option('否','false'));
  else for(const value of spec.enum)node.append(option(value,value));
 }else if(spec.type==='LONG_TEXT')node.rows=4;
 else if(spec.type==='INTEGER'||spec.type==='NUMBER')node.inputMode='decimal';
 node.dataset.bookField=spec.key;node.value=String(raw??'');
 node.required=!!spec.required;node.disabled=!!spec.read_only;
 return node;
}

function readValue(spec,node){
 if(!node.value.trim())return spec.required?undefined:null;
 if(['NUMBER','INTEGER'].includes(spec.type)&&!/^[+-]?\d+(?:\.\d+)?$/.test(node.value.trim()))return;
 try{
  const [value,state]=decode(node.value,spec);
  if(state==='known')return value;
 }catch{/* The editor points to the field without echoing raw values. */}
}

// The lightweight list retains only one projected page. Unsaved values live
// in the controls until a single revision-checked submission succeeds.
export function mountBookTables(main,{service,current=()=>true,onAtlas}){
 const doc=main.ownerDocument,win=doc.defaultView;
 const controls=shelfControls(doc,run),{el,actions,button,line,field,option,input}=controls;
 const status=el('p'),body=el('section',null,'tisya-sub-card');
 status.setAttribute('role','status');
 let busy=false,disposed=false,expired=false,dirty=false,pending=Promise.resolve();
 let page=null,tableId='',query='',offset=0;
 const reload=button('重新读取',()=>{if(discard())return load();});
 const tools=actions(reload);
 if(onAtlas)tools.prepend(button('回到图鉴',()=>{if(discard())return onAtlas();}));
 main.replaceChildren(el('style',shelfStyle),tools,status,body);
 function live(){
  if(disposed||expired||body.parentNode!==main)return false;
  if(current())return true;
  expired=true;dirty=false;page=null;body.replaceChildren();reload.disabled=true;
  status.textContent='当前故事已变化，请重新打开玩法表单。';
  return false;
 }
 function discard(){
  if(dirty&&!win.confirm('放弃尚未保存的输入？'))return false;
  dirty=false;return true;
 }
 function run(action,source){
  if(busy||!live()||source&&!main.contains(source))return;
  busy=true;body.inert=true;reload.disabled=true;status.textContent='';
  pending=(async()=>{
   try{await action();}
   catch(e){if(live())status.textContent=errorMessage(e?.code);}
   finally{busy=false;if(live()){body.inert=false;reload.disabled=false;}}
  })();
  return pending;
 }
 async function load(){
  body.replaceChildren();page=null;status.textContent='正在读取玩法表单…';
  const first=await service.open({limit});
  if(!live())return;
  if(!first.tables.length){
   status.textContent='当前故事还没有玩法表单。请在资料书中启用带表与字段定义的世界书。';
   return;
  }
  page=first;tableId=first.tableId;query='';offset=0;
  status.textContent='';list();
 }
 async function lookup(id,search='',start=0){
  const result=await service.read(id,{offset:start,limit,query:search});
  if(!live())return;
  if(!result.tables.some(t=>t.id===id))throw Object.assign(Error(),{code:'BOOK_STALE'});
  if(!result.rows.length&&start&&result.total<=start)return lookup(id,search);
  page=result;tableId=id;query=search;offset=start;
  status.textContent='';list();
 }
 function list(){
  const select=el('select'),search=input(query),{tables,rows,total}=page;
  for(const table of tables)select.append(option(table.label+' · '+table.id,table.id));
  select.value=tableId;select.dataset.bookTable='';
  select.onchange=()=>{const id=select.value;select.value=tableId;return run(()=>lookup(id));};
  search.type='search';search.placeholder='查找记录';search.setAttribute('aria-label','查找记录');
  const find=()=>lookup(tableId,search.value.trim());
  search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();run(find);}};
  const selected=tables.find(t=>t.id===tableId);
  body.replaceChildren(field('当前表单',select));
  if(selected.packageId)body.append(el('p',selected.packageId+' · '+selected.version));
  if(selected.native)body.append(el('p','与图鉴共用原记录。这里只显示基础书选定的栏位，其他栏位保持原样。'));
  body.append(search,
   actions(button('查找',find),button('新建记录',()=>edit(null),'tisya-shelf-primary')));
  body.append(el('p',total?'第 '+(offset+1)+'–'+(offset+rows.length)+' 条，共 '+total+' 条':
   query?'没有符合条件的记录。':'尚无记录。新建后会保存在当前故事中。'));
  for(const row of rows){
   const field=selected.fields.find(f=>f.type==='TEXT'&&row.values[f.key]);
   const caption=field?String(row.values[field.key]).slice(0,80):row.recordId;
   body.append(line(caption,caption===row.recordId?'查看与编辑':row.recordId,()=>edit(row)));
  }
  if(total>limit){
   const prev=button('上一页',()=>lookup(tableId,query,offset-limit));
   const next=button('下一页',()=>lookup(tableId,query,offset+limit));
   prev.disabled=!offset;next.disabled=offset+limit>=total;
   body.append(actions(prev,next));
  }
 }
 function edit(row){
  const {tables,contextKey,revision,stamp}=page,table=tables.find(t=>t.id===tableId);
  const key=input(row?.recordId??'',96),fields=[];
  let operationId;
  // Preserve a pasted native key in full. The transaction checks new IDs.
  if(table.native)key.removeAttribute('maxlength');
  key.readOnly=!!row;key.dataset.bookRecord='';
  if(!row)key.placeholder='留空时自动生成，也可填入宏引用的标识';
  body.replaceChildren(el('h3',table.label+' · '+(row?'编辑记录':'新建记录')),field('记录标识',key));
  const save=button('保存记录',commit,'tisya-shelf-primary');
  const changed=()=>{
   if(!live()||busy||!body.contains(key))return;
   operationId=null;status.textContent='';
   dirty=!!(!row&&key.value)||fields.some(({node,initial})=>node.value!==initial);
   save.disabled=!!row&&!dirty;
  };
  key.oninput=changed;
  for(const column of table.fields){
   const spec=row?.readOnly?.includes(column.key)?{...column,read_only:true}:column;
   const node=control(spec,row?.values[spec.key],controls);
   node.oninput=node.onchange=changed;
   const title=[spec.label,spec.key,labels[spec.type],
    spec.minimum!=null?'最小 '+spec.minimum:'',spec.maximum!=null?'最大 '+spec.maximum:'',
    spec.read_only?'只读':spec.required?'必填':''].filter(Boolean).join(' · ');
   body.append(field(title,node));
   fields.push({spec,node,initial:node.value});
  }
  save.disabled=!!row;
  body.append(actions(button('返回列表',()=>{if(discard())list();}),save));
  async function commit(){
   if(!body.contains(key)||save.disabled)return;
   const values={};
   for(const {spec,node,initial} of fields){
    if(spec.read_only||row&&node.value===initial)continue;
    const value=readValue(spec,node);
    if(value===undefined){
     status.textContent='请检查「'+spec.label+'」的必填、类型与范围。';node.focus();return;
    }
    if(row||value!==null)values[spec.key]=value;
   }
   if(!Object.keys(values).length){status.textContent='请至少填写一项。';return;}
   if(!row&&!key.value.trim())key.value=crypto.randomUUID();
   const recordId=row?.recordId??key.value.trim();
   const change={tableId,recordId,values};
   if(!row)change.create=true;
   operationId??=crypto.randomUUID();
   await service.commit({contextKey,expectedRevision:revision,stamp,changes:[change],operationId});
   if(!live())return;
   dirty=false;body.replaceChildren();page=null;
   try{await lookup(tableId,row?query:'',row?offset:0);}
   catch{if(live())status.textContent='记录已保存，列表暂时无法更新，请重新读取。';return;}
   if(live())status.textContent='已保存记录「'+recordId+'」。';
  }
 }
 const ready=run(load);
 win.addEventListener('focus',live);
 return {kind:'book-tables',ready,settled:()=>pending,
  requestLeave(){live();return {allowed:!busy&&!dirty,dirty,reason:busy?'正在处理表单，请稍候。':dirty?'还有未保存的输入。':''};},
  confirmLeave(){return !busy&&discard();},
  dispose(){
   disposed=true;page=null;win.removeEventListener('focus',live);main.replaceChildren();
  }
 };
}

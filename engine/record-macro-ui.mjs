// Only a saved command name and its configuration version can reach execute.
// Preview and editing use private drafts, never an executable command object.
const style=`
.tisya-record-macros{--line:#cab2794a;--gold:#e2cb92;color:#e0dfcb;overflow-wrap:anywhere;min-width:0;padding-bottom:24px}
.tisya-record-macros :is(input,select,textarea,button){font:inherit;min-width:0;max-width:100%;min-height:44px;color:inherit;box-sizing:border-box;background:#092e26;border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.tisya-record-macros :is(input,select,textarea){display:block;width:100%;margin-top:5px}
.tisya-record-macros :is(input,select,textarea,button):focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.tisya-record-macros fieldset{min-width:0;margin:0;padding:0;border:0}
.tisya-record-macros :is(p,label,small){display:block;font-size:13px;color:#b1c3b5;line-height:1.65;margin:8px 0}
.tisya-record-macros p:empty,.tisya-record-macros [hidden]{display:none!important}
.tisya-record-macros [role=status]{color:var(--gold)}
.tisya-record-macros button{cursor:pointer;white-space:normal}
.tisya-record-macros button:disabled{opacity:.5;cursor:default}
:is(#tisya-shell,body) .tisya-record-macros button:is([aria-pressed=true],.rm-primary:enabled){background:#e0ca94;color:#13362a}
.tisya-record-macros .rm-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0}
.tisya-record-macros .rm-actions>*{flex:1 1 auto}
.tisya-record-macros .rm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:0 12px}
.tisya-record-macros .rm-pills{display:flex;gap:6px;flex-wrap:wrap}
.tisya-record-macros .rm-pills button{font-size:13px;min-height:36px}
.tisya-record-macros .rm-enabled{display:flex;align-items:center;gap:8px;min-height:44px}
:is(#tisya-shell,body) .tisya-record-macros [type=checkbox]{flex:0 0 20px;width:20px;height:20px;min-height:20px;margin:0;padding:0;accent-color:var(--gold)}
.tisya-record-macros .rm-preview{white-space:pre-wrap;user-select:text;padding:12px 0;border-block:1px solid var(--line);line-height:1.75}
`;
const labels={macros:'资料宏',templates:'叙事模板',commands:'写入指令'};
const names={macros:'宏',templates:'模板',commands:'指令'};
const modes={value:'字段原值',expression:'字段表达',form:'整份简表'};
const roles={player:'当前主控',focus:'关注人物',interaction:'互动对象',record:'指定记录'};
const operations={set:'设为',add:'加上',toggle:'切换开关'};
const validName=text=>/^[\p{Script=Han}A-Za-z0-9_-]{1,36}$/u.test(text);
const dossier='T_CHAR_DOSSIER';
const choices=map=>Object.entries(map).map(([id,label])=>({id,label}));

export function mountRecordMacros(main,{service}){
 const doc=main.ownerDocument,win=doc.defaultView;
 function el(tag,text,cls){
  const n=doc.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
 }
 function group(cls,...nodes){const div=el('div',null,cls);div.append(...nodes);return div;}
 const actions=(...nodes)=>group('rm-actions',...nodes);
 const grid=(...nodes)=>group('rm-grid',...nodes);
 const note=text=>el('p',text);
 const root=el('section',null,'tisya-record-macros'),pane=el('fieldset'),nav=el('nav',null,'rm-actions');
 const body=el('section',null,'tisya-sub-card'),status=el('p'),preview=el('section',null,'rm-preview');
 nav.setAttribute('aria-label','配置类别');status.setAttribute('role','status');
 preview.setAttribute('aria-label','叙事预览');preview.hidden=true;
 let session,version,tables=[],draft,base,tab='macros',dirty=false,busy='',blocked=false,disposed=false;
 let pending=Promise.resolve(),executeButton;
 const linkedNames=new WeakMap();
 const selected={macros:0,templates:0,commands:0};
 const present=()=>!disposed&&root.parentNode===main;
 function live(){try{return present()&&session?.current()===true;}catch{return false;}}
 function hidePreview(){preview.hidden=true;preview.textContent='';}
 function expire(){
  if(!present())return;
  hidePreview();body.replaceChildren();draft=base=null;tables=[];version=undefined;
  dirty=false;blocked=true;status.textContent='当前故事已切换或访问已结束，请重新读取。';sync();
 }
 function active(){
  if(!present()||busy)return false;
  if(!live()){expire();return false;}
  return true;
 }
 function button(text,action,fn){
  const n=el('button',text);n.type='button';n.dataset.macroAction=action;
  n.onclick=()=>{if(!busy&&present()&&!n.disabled&&root.contains(n))fn();};
  return n;
 }
 function field(label,input,key){
  const n=el('label',label);
  input.setAttribute('aria-label',label);input.dataset.macroKey=key;n.append(input);return n;
 }
 function select(label,key,rows,value,change,empty='暂无可选项'){
  const n=el('select');
  for(const row of rows){
   const option=el('option',row.label);option.value=row.id;n.append(option);
  }
  if(!rows.some(r=>r.id===value)){
   const option=el('option',rows.length?(value?'原选项已不可用':'请选择'):empty);
   option.value='';option.disabled=true;n.prepend(option);value='';
  }
  n.value=value;n.disabled=!rows.length;
  n.onchange=()=>{if(active()&&root.contains(n)&&rows.some(r=>r.id===n.value))change(n.value);};
  return field(label,n,key);
 }
 function input(label,row,key,{lines,max,onEdit}={}){
  const n=el(lines?'textarea':'input');
  if(lines)n.rows=lines;
  if(max)n.maxLength=max;
  n.value=row[key]??'';
  n.oninput=()=>{
   if(!active()||!root.contains(n))return;
   row[key]=n.value;onEdit?.(n.value);edited();
  };
  return field(label,n,key);
 }
 function sync(){
  pane.disabled=!!busy||!draft;refresh.disabled=!!busy;
  save.disabled=!!busy||!dirty||blocked||!draft;
  show.disabled=!!busy||!draft||blocked;
  if(executeButton)executeButton.disabled=!!busy||dirty||blocked||!draft||!executeButton.available;
  root.setAttribute('aria-busy',String(!!busy));
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.macroTab===tab));
 }
 function edited(){
  dirty=true;hidePreview();status.textContent=blocked?'版本已变化，请先重新读取。':'有尚未保存的修改。';sync();
 }
 const tableFor=row=>tables.find(t=>t.id===row.table);
 const formatFor=row=>tableFor(row)?.formats.find(f=>f.name===row.format);
 function visibleFields(row){
  const fields=tableFor(row)?.fields??[];
  if(row.mode!=='expression')return fields;
  return (formatFor(row)?.columns??[]).map(c=>fields.find(f=>f.key===c.key)).filter(Boolean);
 }
 function commandFields(row){
  if(!tableFor(row)?.records.some(r=>r.id===row.recordId))return [];
  try{return session.commandOptions(row.table,row.recordId).filter(f=>f.ops.some(op=>Object.hasOwn(operations,op)));}
  catch{return [];}
 }
 function configureMacro(row){
  const table=tableFor(row);
  if(row.mode==='value')delete row.format;
  else row.format=table?.formats[0]?.name??'';
  if(row.mode==='form')delete row.field;
  else row.field=visibleFields(row)[0]?.key??'';
 }
 function configureCommand(row){
  const fields=commandFields(row);
  row.field=fields[0]?.key??'';row.op=fields[0]?.ops[0]??'set';
  resetValue(row);
 }
 function resetValue(row){
  if(row.op==='toggle')delete row.value;
  else row.value='';
 }
 function chooseTable(row,id){
  row.table=id;
  if(tab==='macros'){
   row.subject=id===dossier?'player':'record';
   if(row.subject==='record')row.recordId=tableFor(row)?.records[0]?.id??'';
   else delete row.recordId;
   configureMacro(row);
  }else{
   row.recordId=tableFor(row)?.records[0]?.id??'';
   configureCommand(row);
  }
 }
 function change(fn){fn();edited();draw();}
 function add(){
  if(!active())return;
  const list=draft[tab];
  let i=1;
  while(list.some(row=>row.name===names[tab]+i))i++;
  const row={name:names[tab]+i};
  if(tab==='templates')Object.assign(row,{template:'',enabled:false});
  else if(tab==='macros'){
   Object.assign(row,{mode:'value',separator:'、'});
   chooseTable(row,(tables.find(t=>t.id===dossier)??tables[0])?.id??'');
  }else chooseTable(row,tables.find(t=>t.records.length)?.id??'');
  selected[tab]=list.push(row)-1;edited();draw();
  body.querySelector('[data-macro-key=name]')?.select();
 }
 function tablePicker(row){
  return select('资料表','table',tables,row.table,value=>change(()=>chooseTable(row,value)));
 }
 function recordPicker(row){
  return select('指定记录','recordId',tableFor(row)?.records??[],row.recordId,value=>change(()=>{
   row.recordId=value;
   if(tab==='commands')configureCommand(row);
  }),'本表暂无可用记录');
 }
 const optionsFor=fields=>fields.map(f=>({id:f.key,label:f.label}));
 function macroEditor(row){
  const table=tableFor(row);
  const role=select('取材对象','subject',choices(roles).filter(r=>row.table===dossier||r.id==='record'),row.subject,value=>change(()=>{
   row.subject=value;
   if(value==='record')row.recordId=table?.records[0]?.id??'';
   else delete row.recordId;
  }));
  const controls=[tablePicker(row),role];
  if(row.subject==='record')controls.push(recordPicker(row));
  if(row.subject==='focus')controls.push(input('人物分隔符',row,'separator',{max:32}));
  controls.push(select('读取方式','mode',choices(modes),row.mode,value=>change(()=>{
   row.mode=value;configureMacro(row);
  })));
  if(row.mode!=='value')controls.push(select('已保存的简表','format',
   (table?.formats??[]).map(f=>({id:f.name,label:f.name})),row.format,value=>change(()=>{
    row.format=value;
    if(row.mode==='expression')row.field=visibleFields(row)[0]?.key??'';
   }),'请先在存档库保存简表'));
  if(row.mode!=='form')controls.push(select('读取字段','field',optionsFor(visibleFields(row)),row.field,value=>change(()=>{row.field=value;})));
  body.append(grid(...controls));
  if(row.mode!=='value'&&!table?.formats.length)body.append(note('请在存档库打开同类档案，勾选字段并保存简表。'));
  else body.append(note(row.mode==='form'?'按简表所选字段和分隔符组合。前后文在叙事模板中填写。':
   row.mode==='expression'?'使用所选简表中这个字段的表达。':'只取这一个字段的值。可在叙事模板中插入此宏。'));
 }
 function templateEditor(row){
  const label=input('模板正文',row,'template',{lines:5,max:8192}),area=label.querySelector('textarea');
  area.placeholder='本次乘船人 · {{主控名册}}';
  const bar=group('rm-pills');
  for(const macro of draft.macros.filter(m=>validName(m.name))){
   const token='{{'+macro.name+'}}';
   bar.append(button(token,'insert',()=>{
    if(!active())return;
    area.setRangeText(token,area.selectionStart,area.selectionEnd,'end');
    row.template=area.value;edited();area.focus();
   }));
  }
  const box=el('input');box.type='checkbox';box.dataset.macroKey='enabled';box.checked=row.enabled;
  box.onchange=()=>{if(active()&&root.contains(box)){row.enabled=box.checked;edited();}};
  const enabled=el('label',null,'rm-enabled');enabled.append(box,el('span','随当前故事发送'));
  body.append(label,note(bar.children.length?'点选宏名，在光标处插入。':'先在「资料宏」添加取材字段，再回来插入。'),bar,enabled,
   note('关闭发送也能预览。勾选并保存后，本段才会随当前故事的叙事请求发送。'));
 }
 function commandEditor(row){
  const fields=commandFields(row),spec=fields.find(f=>f.key===row.field);
  const controls=[tablePicker(row),recordPicker(row),
   select('写入字段','field',optionsFor(fields),row.field,value=>change(()=>{
    row.field=value;row.op=fields.find(f=>f.key===value).ops[0];resetValue(row);
   }),'这条记录没有可写字段'),
   select('操作','op',choices(operations).filter(op=>spec?.ops.includes(op.id)),row.op,
    value=>change(()=>{row.op=value;resetValue(row);}))];
  if(spec&&row.op!=='toggle'){
   if(['BOOLEAN','BOOL'].includes(spec.type))controls.push(select('写入值','value',choices({true:'是',false:'否'}),row.value,
    value=>{row.value=value;edited();}));
   else{
    const numeric=!spec.type.includes('TEXT');
    const control=input(row.op==='add'?'变化量':'写入值',row,'value',{lines:numeric?0:3});
    if(numeric)control.querySelector('input').inputMode='decimal';
    controls.push(control);
   }
  }
  executeButton=button('执行指令','execute',()=>execute(row));
  executeButton.available=!!spec?.ops.includes(row.op);
  body.append(grid(...controls),note('指令只改指定记录。保存配置后，手动确认才会执行一次。'),
   actions(executeButton));
 }
 function draw(){
  if(!draft)return;
  body.replaceChildren();executeButton=null;
  const list=draft[tab],index=selected[tab]=Math.max(0,Math.min(selected[tab],list.length-1));
  const row=list[index],create=button('新增'+names[tab],'add',add);
  create.disabled=list.length>=128||tab!=='templates'&&!tables.length;
  if(!row){
   body.append(note(!tables.length&&tab!=='templates'?'当前故事暂无可选资料。':
    {macros:'从一条记录、一个字段或已保存的简表开始。',templates:'用资料宏组合需要发送的文字。新模板默认关闭。',commands:'可按需设置一个字段、调整数字或切换开关。'}[tab]),actions(create));
   sync();return;
  }
  const picker=select('已配置的'+names[tab],'picker',list.map((r,i)=>({id:String(i),label:r.name||'未命名'})),String(index),v=>{selected[tab]=Number(v);draw();});
  const remove=button('删除'+names[tab],'remove',()=>{
   if(active()&&win.confirm('从草稿中删除「'+row.name+'」？保存配置后生效。'))change(()=>list.splice(index,1));
  });
  const controls=actions(create,remove);
  if(tab==='templates'&&list.length>1)for(const [label,step]of [['上移',-1],['下移',1]]){
   const move=button(label,step<0?'up':'down',()=>{
    if(active())change(()=>{list.splice(index,1);list.splice(index+step,0,row);selected[tab]+=step;});
   });
   move.disabled=!list[index+step];controls.append(move);
  }
  // A temporary duplicate while typing must not rename another macro's
  // references if the editor is rebuilt before the user finishes.
  if(tab==='macros'&&!linkedNames.has(row))linkedNames.set(row,row.name);
  const name=input(names[tab]+'名称',row,'name',{max:36,onEdit:value=>{
   picker.querySelector('select').options[index].textContent=value||'未命名';
   if(tab==='macros'&&validName(value)&&!list.some(m=>m!==row&&m.name===value)){
    const previous=linkedNames.get(row);
    if(validName(previous))for(const t of draft.templates)
     t.template=t.template.replaceAll('{{'+previous+'}}','{{'+value+'}}');
    linkedNames.set(row,value);
   }
  }});
  body.append(picker,controls,name);
  if(tab==='macros')macroEditor(row);
  else if(tab==='templates')templateEditor(row);
  else commandEditor(row);
  sync();
 }
 function validate(){
  for(const key of Object.keys(names)){
   const used=new Set();
   for(const row of draft[key]){
    if(!validName(row.name)||Object.hasOwn(Object.prototype,row.name))return '名称限 1 至 36 个中英文、数字、下划线或连字符。';
    if(used.has(row.name))return names[key]+'名称重复，请换个名称。';
    used.add(row.name);
   }
  }
  for(const row of draft.macros){
   if(!tableFor(row)||row.subject==='record'&&!tableFor(row).records.some(r=>r.id===row.recordId))return '请选择可用的资料表与记录。';
   if(row.mode!=='value'&&!formatFor(row))return '请为「'+row.name+'」选择已保存的简表。';
   if(row.mode!=='form'&&!visibleFields(row).some(f=>f.key===row.field))return '请为「'+row.name+'」选择可读字段。';
  }
  for(const t of draft.templates)if(!t.template.trim())return '请在「'+t.name+'」中插入资料宏。';
  for(const c of draft.commands){
   if(draft.macros.some(m=>m.name===c.name))return '资料宏和写入指令不能同名。';
   const spec=commandFields(c).find(f=>f.key===c.field&&f.ops.includes(c.op));
   if(!spec)return '请重新选择指令的记录、可写字段和操作。';
   if(c.op!=='toggle'&&!spec.type.includes('TEXT')&&!c.value?.trim())return '请为「'+c.name+'」填写写入值。';
  }
  return '';
 }
 function adopt(result,message){
  if(!live()){expire();return;}
  version=result.version;tables=result.tables;base=structuredClone(result.config);draft=structuredClone(base);
  dirty=false;blocked=false;hidePreview();draw();status.textContent=message;
 }
 function run(kind,task){
  if(busy||!present())return pending;
  busy=kind;status.textContent={read:'正在读取…',preview:'正在预览…',save:'正在保存…',execute:'正在执行…'}[kind];
  hidePreview();sync();
  pending=(async()=>{
   try{await task();}
   catch(e){
    if(!present())return;
    if(!live()){expire();return;}
    const code=String(e?.code??'');
    const stale=/CONFLICT|STALE|CHANGED|ACCESS|DENIED|SCOPE|TIMEOUT|DETACHED/.test(code);
    if(stale||kind==='execute')blocked=true;
    status.textContent=kind==='execute'?'未能核实执行结果。请重新读取并核对记录，避免重复执行。':
     stale?'权限或版本已变化。请重新读取，核对后再操作。':({
      MACRO_UNAVAILABLE:'请先打开故事，再重新读取。',MACRO_BUSY:'请等待上一项操作完成。',
      MACRO_NAME:'请检查是否有重名或无效名称。',MACRO_REFERENCE:'每个模板至少插入一个已定义的资料宏，请检查双花括号。',
      MACRO_FORMAT:'简表或字段已不可用，请重新选择。',COMMAND_VALUE:'请核对写入值的类型和范围。',
      COMPOSITION_UNIT:'单位已存在或不匹配，请检查简表。',COMPOSITION_BUDGET:'展开内容过长，请减少选取的资料。'
     })[code]??'操作未完成，请核对配置和当前故事。';
   }finally{busy='';if(present())sync();}
  })();
  return pending;
 }
 function reload(){
  if(dirty&&!win.confirm('重新读取会放弃尚未保存的修改，继续吗？'))return;
  return run('read',async()=>{
   if(!live()){session?.dispose();session=service.open();}
   if(!live()){expire();return;}
   adopt(await session.read(),'');
  });
 }
 function submit(kind){
  if(!active()||blocked||!draft)return;
  const invalid=validate();
  if(invalid){status.textContent=invalid;return;}
  const input=structuredClone(draft);
  return run(kind,async()=>{
   if(kind==='save'){adopt(await session.save(input,version),'已保存当前故事的配置。');return;}
   const text=await session.preview(input);
   if(!live()){expire();return;}
   preview.textContent=text||'暂无可展开的内容。';preview.hidden=false;
   status.textContent='以下为全部模板的预览，未执行写入。';
  });
 }
 function execute(row){
  if(!active()||blocked||dirty)return;
  const table=tableFor(row),record=table?.records.find(r=>r.id===row.recordId);
  const spec=commandFields(row).find(f=>f.key===row.field&&f.ops.includes(row.op));
  if(!record||!spec){blocked=true;sync();status.textContent='写入权限已变化，请重新读取。';return;}
  const action=operations[row.op]+(row.op==='toggle'?'':' '+row.value);
  if(!win.confirm('执行「'+row.name+'」一次？\n'+table.label+' · '+record.label+'\n'+spec.label+' · '+action))return;
  if(!active())return;
  return run('execute',async()=>{
   await session.execute(row.name,version,win.crypto.randomUUID());
   if(!live()){expire();return;}
   adopt(await session.read(),'指令已执行，已重新读取当前故事。');
  });
 }
 const refresh=button('重新读取','reload',reload),show=button('预览','preview',()=>submit('preview'));
 const save=button('保存配置','save',()=>submit('save'));save.className='rm-primary';
 for(const [key,label]of Object.entries(labels)){
  const b=button(label,'tab',()=>{if(active()&&draft){tab=key;draw();}});
  b.dataset.macroTab=key;nav.append(b);
 }
 pane.append(nav,body);
 root.append(el('style',style),note('仅用于当前故事。先选取资料，再用叙事模板安排文字。'),pane,
  actions(refresh,show,save),status,preview);
 main.replaceChildren(root);
 function checkScope(){if(present()&&!live())expire();}
 win.addEventListener('focus',checkScope);
 const ready=reload();
 return {kind:'record-macros',ready,settled:()=>pending,
  requestLeave(){checkScope();return {allowed:!busy&&!dirty,dirty,reason:busy?'正在处理，请稍候。':dirty?'还有尚未保存的修改。':''};},
  confirmLeave(){
   if(busy)return false;
   if(!dirty)return true;
   if(!win.confirm('放弃尚未保存的宏与模板修改？'))return false;
   dirty=false;draft=structuredClone(base);hidePreview();draw();return true;
  },
  dispose(){if(disposed)return;disposed=true;win.removeEventListener('focus',checkScope);session?.dispose();root.remove();}
 };
}

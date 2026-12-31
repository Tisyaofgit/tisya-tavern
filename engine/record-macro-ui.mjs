// Only a saved command name and its configuration version can reach execute.
// Preview and editing use private drafts, never an executable command object.
import {numericType,recordSubjects,singleSubject,subjectProjection} from './record-subjects.mjs';
import {comparisonType,parameterSlots} from './record-parameters.mjs';
import {effectiveIndex,effectiveOps,numeric as isCommandValue,renameEffective} from './record-effective.mjs';
import {compileCalendarFields} from './world-clock.mjs';
import {triggerLeaves,ruleGraph,conditionLimits,commandKeys,stateActions,timeKeys,triggerCommands,validateStateTriggers,guardEventTarget,
 compatibleComparison} from './record-triggers.mjs';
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
.tisya-record-macros nav.rm-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:520px){.tisya-record-macros nav.rm-actions{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(min-width:840px){.tisya-record-macros nav.rm-actions{grid-template-columns:repeat(6,minmax(0,1fr))}}
.tisya-record-macros .rm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:0 12px}
.tisya-record-macros .rm-conditions{grid-template-columns:repeat(auto-fit,minmax(min(100%,158px),1fr))}
.tisya-record-macros .rm-branch{margin:10px 0;border:1px solid var(--line);border-left:3px solid #d1be88;border-radius:8px;padding:0 clamp(5px,1.5vw,12px) 6px}
.tisya-record-macros .rm-branch[data-combine=any]{border-left-color:#79cbaa}
.tisya-record-macros .rm-branch .rm-actions{gap:5px;margin:6px 0}
.tisya-record-macros .rm-branch button{font-size:13px;padding:6px 8px}
.tisya-record-macros .rm-clause{border-top:1px solid var(--line)}
.tisya-record-macros .rm-join,.tisya-record-macros .rm-rule{color:var(--gold)}
.tisya-record-macros .rm-join{text-align:center;font-size:13px;line-height:1.8}
.tisya-record-macros .rm-pills{display:flex;gap:6px;flex-wrap:wrap}
.tisya-record-macros .rm-pills button{font-size:13px;min-height:36px}
.tisya-record-macros .rm-filters{margin:8px 0;padding:0 10px;border:1px solid var(--line);border-radius:8px}
.tisya-record-macros .rm-filters summary{cursor:pointer;color:var(--gold);padding:12px 0;font-size:14px}
.tisya-record-macros .rm-filters summary:focus-visible{outline:2px solid var(--gold)}
.tisya-record-macros .rm-filters button{min-height:44px;margin-bottom:6px}
.tisya-record-macros .rm-enabled{display:flex;align-items:center;gap:8px;min-height:44px}
:is(#tisya-shell,body) .tisya-record-macros [type=checkbox]{flex:0 0 20px;width:20px;height:20px;min-height:20px;margin:0;padding:0;accent-color:var(--gold)}
.tisya-record-macros .rm-preview{white-space:pre-wrap;user-select:text;padding:12px 0;border-block:1px solid var(--line);line-height:1.75}
`;
const labels={macros:'资料宏',templates:'叙事模板',commands:'写入指令',triggers:'自动触发',rules:'共享条件',calendarFields:'历法字段'};
const names={...labels,macros:'宏',templates:'模板',commands:'指令',triggers:'触发器'};
const modes={value:'字段原值',effective:'公式与修正后的有效值',expression:'字段表达',form:'整份简表',membership:'判断类型与能力',calendar:'历法读数'};
const sources={world:'世界时钟（分钟）',macro:'数值宏（累计刻度）',field:'上游字段的累计量'};
const conversions={step:'等长分组',parts:'不等长分段'};
const outputNames={total:'累计完成量',elapsed:'本段已过',remaining:'本段剩余',label:'当前段名',index:'段序号',cycle:'轮次'};
const outputHints={total:'从 0 开始，每跨过一个分界累加 1。可作持续状态的时间锚线。',
 elapsed:'本段开始时为 0。',remaining:'还要经过多少输入单位才会进入下一段。',
 label:'按顺序循环，显示当前这一段的名称。',index:'第一段为 1，每轮重新计数。',cycle:'第一轮为 1，每走完一整轮累加 1。'};
const outputsFor=field=>choices(outputNames).filter(o=>field?.parts||['total','elapsed','remaining'].includes(o.id));
const roles={player:'当前主控',focus:'关注人物',interaction:'互动对象',scene:'当前场景',record:'指定记录',linked:'从关联对象取材',matching:'本表符合条件的对象'};
const operations={set:'设为',add:'加上',toggle:'切换开关'};
const opNames={add:'加上',subtract:'减去',multiply:'乘以',divide:'除以',min:'取较小值（上限）',max:'取较大值（下限）'};
const timings={turn:'每个新普通回合',condition:'每个满足条件的回合',enter:'开始满足条件时',leave:'不再满足条件时',change:'观测值变化时',state:'持续状态'};
const clocks={'':'不计时',world:sources.world,macro:'数值宏或历法累计量'};
const stateGates={ruleRef:'开始条件',untilRef:'结束条件',pauseRef:'暂停条件',pulseRef:'每期结算条件'};
const usesMacro=c=>Object.hasOwn(c,'valueMacro');
const comparisonLeaf=row=>({macro:row.macro,compare:row.compare,...(usesMacro(row)?{valueMacro:row.valueMacro}:{value:row.value})});
const sameField=(a,b)=>a&&b&&a.table===b.table&&a.recordId===b.recordId&&a.field===b.field;
const conditionSources={macro:'单值比较',group:'已登记的标准条件组',shared:'共享条件'};
const combinations={all:'全部满足（且）',any:'任一满足（或）'};
const sourceOf=t=>Object.hasOwn(t,'ruleRef')?'shared':t.when?'combined':Object.hasOwn(t,'conditionRef')?'group':'macro';
const childrenOf=node=>node.all??node.any;
const sizeOf=node=>1+(childrenOf(node)??[]).reduce((sum,n)=>sum+sizeOf(n),0);
const comparisons={eq:'等于',ne:'不等于',lt:'小于',lte:'小于等于',gt:'大于',gte:'大于等于'};
const tests={gte:'合计 ≥ 目标',lte:'合计 ≤ 目标'};
const membership=m=>m?.mode==='membership';
const requiresFilter=m=>m.subject==='matching'||membership(m);
const calendar=m=>m?.mode==='calendar';
const segment=m=>calendar(m)&&m.output==='label';
const eligible=(m,key)=>isCommandValue(m)||key==='macro'&&(segment(m)||membership(m)&&singleSubject(m.subject));
const answers=['是','否'];
const byName=rows=>rows.map(r=>({id:r.name,label:r.name}));
const targetSlot=t=>t.mode==='state'?parameterSlots.pulseTarget:parameterSlots.target;
const dieOutputs=r=>['点数','合计','修正',...(parameterSlots.target.valid(r)?['结果']:[])];
const warning='正式普通回合发送前，启用的触发器可能自动修改存档。已结算的改动在取消发送或断网后仍会保留。预览不掷骰、不写入，重试不重掷。';
const ruleErrors={
 MACRO_COMPARE:'请选择同类型的单值资料宏。大小比较需要两边都是数字。',
 MACRO_TARGET:'请选择可读的数值宏作为判定目标。目标必须是安全整数。',
 COMMAND_SOURCE:'请选择可读的数值宏。可用单个对象的数值字段、有效值或数值历法读数。',
 MACRO_HISTORY:'无法核实该配置版本，请重新读取。',
 MACRO_EFFECTIVE:'请检查基础值、修正条件和操作数。公式不能直接或间接引用自身。',
 MACRO_VALUE:'请检查资料宏名称，选择单个对象的原值、有效值、判断结果或历法读数。',
 MACRO_EVENT_CONFLICT:'变化触发器不能改写自身的观测来源。请重新选择指令的目标字段。',
 MACRO_CALENDAR:'请检查历法字段的来源、引用和分段。起点用非负整数，分组大小和段长用正整数。',
 MACRO_TIME:'请核对时间来源，时长和间隔至少填一项，均用正整数。间隔需配一条加法指令。',
 MACRO_TIME_CONFLICT:'周期指令须专用，自动指令也不能写入计时字段。相互依赖的周期要选用同一计时来源。',
 MACRO_TIME_LIMIT:'本次需要补算的周期过多。请缩短时间跨度后重试。',
 MACRO_STATE:'请选择不同的开始和结束条件，并用两条「设为」指令给同一字段写入不同的固定值。',
 MACRO_STATE_CONFLICT:'状态字段只能由一个启用的持续状态控制。请检查其他触发器和附加指令的写入字段。',
 MACRO_RULE:'请选择可用的共享条件。',
 MACRO_RULE_CYCLE:'共享条件存在循环引用。请解除其中一处引用。',
 MACRO_RULE_LIMIT:'共享条件最多串联 '+conditionLimits.ruleDepth+' 层，计入各项引用后最多 '+conditionLimits.ruleNodes+' 个节点。'
};
const validName=text=>/^[\p{Script=Han}A-Za-z0-9_-]{1,36}$/u.test(text);
const dossier='T_CHAR_DOSSIER';
const choices=map=>Object.entries(map).map(([id,label])=>({id,label}));
const typeHint='在「设置 → 对象类型与能力」登记类型、能力和适用对象。';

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
 const conditionFields=(...nodes)=>group('rm-grid rm-conditions',...nodes);
 const note=text=>el('p',text);
 const root=el('section',null,'tisya-record-macros'),pane=el('fieldset'),nav=el('nav',null,'rm-actions');
 const versions=el('details',null,'rm-filters');versions.hidden=true;
 const body=el('section',null,'tisya-sub-card'),status=el('p'),preview=el('section',null,'rm-preview');
 nav.setAttribute('aria-label','配置类别');status.setAttribute('role','status');
 preview.setAttribute('aria-label','叙事预览');preview.hidden=true;
 let session,version,tables=[],conditions=[],draft,base,tab='macros',dirty=false,busy='',blocked=false,disposed=false;
 let pending=Promise.resolve(),executeButton,filters=[];
 const linkedNames=new WeakMap();
 const selected=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));
 const present=()=>!disposed&&root.parentNode===main;
 function live(){try{return present()&&session?.current()===true;}catch{return false;}}
 function hidePreview(trialResult){
  preview.hidden=true;preview.textContent='';
  for(const item of body.querySelectorAll('[data-macro-result]'))if(!trialResult||item===trialResult)item.textContent='';
 }
 function expire(){
  if(!present())return;
  hidePreview();body.replaceChildren();versions.replaceChildren();versions.hidden=true;draft=base=null;tables=[];conditions=[];filters=[];version=undefined;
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
   value=value??'';option.value=value;option.disabled=true;n.prepend(option);
  }
  n.value=value;n.disabled=!rows.length;
  n.onchange=()=>{if(active()&&root.contains(n)&&rows.some(r=>r.id===n.value))change(n.value);};
  return field(label,n,key);
 }
 function input(label,row,key,{lines,max,onEdit,optional=false,placeholder}={}){
  const n=el(lines?'textarea':'input');
  if(lines)n.rows=lines;
  if(max)n.maxLength=max;
  if(placeholder)n.placeholder=placeholder;
  n.value=row[key]??'';
  n.oninput=()=>{
   if(!active()||!root.contains(n))return;
   if(optional&&!n.value)delete row[key];else row[key]=n.value;
   onEdit?.(n.value);edited();
  };
  return field(label,n,key);
 }
 function checkbox(text,row){
  const box=el('input');box.type='checkbox';box.dataset.macroKey='enabled';box.checked=row.enabled;
  box.onchange=()=>{if(active()&&root.contains(box)){row.enabled=box.checked;edited();}};
  const label=el('label',null,'rm-enabled');label.append(box,el('span',text));return label;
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
 const linksFor=table=>(table?.links??[]).filter(link=>tableFor(link));
 const linkIndex=(links,via)=>links.findIndex(l=>l.table===via?.table&&l.field===via.field);
 function subjects(table,via=false){
  return recordSubjects(table?.id,{via,links:linksFor(table).length>0,matching:!via&&filters.some(g=>g.options.length)});
 }
 function setSubject(row,subject){
  delete row.recordId;delete row.via;
  row.subject=subject;
  if(subject==='record')row.recordId=tableFor(row)?.records[0]?.id??'';
  if(subject==='linked')setLink(row,linksFor(tableFor(row))[0]);
 }
 function setLink(row,{table,field}){
  row.via={table,field};
  setSubject(row.via,subjects(tableFor(row.via),true)[0]);
 }
 function validSubject(row,via=false){
  const table=tableFor(row);
  if(!table||!subjects(table,via).includes(row.subject))return false;
  if(row.subject==='record'?!table.records.some(r=>r.id===row.recordId):row.recordId!==undefined)return false;
  if(row.subject!=='linked')return row.via===undefined;
  return linkIndex(linksFor(table),row.via)>=0&&validSubject(row.via,true);
 }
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
 function numericSource(m,slot=parameterSlots.command){
  return (m.mode!=='value'||validSubject(m))&&slot.accepts(m,tableFor(m)?.fields.find(f=>f.key===m.field)?.type);
 }
 function numberControls(row,slot,sourceLabel,macroLabel,literal,onSwitch){
  const {ref,literal:key}=slot,dynamic=Object.hasOwn(row,ref);
  const source=select(sourceLabel,key+'Source',choices({literal:'固定值',macro:'数值宏'}),
   dynamic?'macro':'literal',mode=>change(()=>{
    delete row[key];delete row[ref];
    if(mode==='macro')row[ref]='';
    onSwitch(mode);
   }));
  if(!dynamic)return {fields:[source,literal()]};
  const refs=draft.macros.filter(m=>numericSource(m,slot)),selected=refs.find(m=>m.name===row[ref]);
  const pick=select(macroLabel,ref,byName(refs),selected?.name??(row[ref]?'?':''),
   name=>change(()=>{row[ref]=name;}),'请先创建数值宏');
  return {fields:[source,pick],selected};
 }
 const typeOf=m=>m?comparisonType(m,tableFor(m)?.fields.find(f=>f.key===m.field)?.type):null;
 function validComparison(leaf){
  const left=draft.macros.find(m=>m.name===leaf.macro&&eligible(m,'macro'));
  const right=draft.macros.find(m=>m.name===leaf.valueMacro&&eligible(m,'macro'));
  return left&&right&&!Object.hasOwn(leaf,'value')&&compatibleComparison(leaf.compare,typeOf(left),typeOf(right));
 }
 function configureMacro(row){
  const table=tableFor(row);
  if(row.mode==='value'||membership(row))delete row.format;
  else row.format=table?.formats[0]?.name??'';
  if(row.mode==='form'||membership(row))delete row.field;
  else row.field=visibleFields(row)[0]?.key??'';
 }
 // Visit each condition definition once, even if several triggers use it.
 function predicates(){
  return [...(draft.rules??[]),...(draft.triggers??[]).filter(t=>!Object.hasOwn(t,'ruleRef'))];
 }
 function clearComparisons(row){
  if(!draft.macros.some(m=>m!==row&&m.name===row.name)){
   function clear(leaf){
    if(leaf?.macro!==row.name)return;
    leaf.compare='eq';
    if(usesMacro(leaf))leaf.valueMacro='';
    else leaf.value='';
   }
   for(const t of predicates())if(t.mode!=='change')for(const leaf of triggerLeaves(t))clear(leaf);
   for(const m of draft.macros)if(m.mode==='effective')for(const step of m.steps)clear(step.when);
  }
 }
 function setMode(row,mode){
  if(row.mode===mode)return;
  // An earlier field comparison may govern an automatic write. Recheck
  // comparisons if the selected macro changes its kind of evidence.
  if(membership(row)||mode==='membership'||calendar(row)||mode==='calendar')clearComparisons(row);
  if(calendar(row)||mode==='calendar'||row.mode==='effective'||mode==='effective'){
   for(const key of Object.keys(row))if(key!=='name')delete row[key];
   if(mode==='effective'){
    Object.assign(row,{mode,base:draft.macros.find(m=>m!==row&&eligible(m,'bonus'))?.name??'',steps:[]});
   }else if(mode==='calendar'){
    Object.assign(row,{mode,field:draft.calendarFields?.[0]?.id??'',output:'total'});
   }else{
    Object.assign(row,{mode,separator:'、'});
    chooseTable(row,(tables.find(t=>t.id===dossier)??tables[0])?.id??'');
   }
   return;
  }
  row.mode=mode;configureMacro(row);
 }
 function configureCommand(row){
  const fields=commandFields(row);
  row.field=fields[0]?.key??'';row.op=fields[0]?.ops[0]??'set';
  resetValue(row);
 }
 function resetValue(row){
  delete row.valueMacro;
  if(row.op==='toggle')delete row.value;
  else row.value='';
 }
 function chooseTable(row,id){
  row.table=id;
  if(tab==='macros'){
   delete row.requires;
   setSubject(row,subjects(tableFor(row))[0]);
   configureMacro(row);
  }else{
   row.recordId=tableFor(row)?.records[0]?.id??'';
   configureCommand(row);
  }
 }
 function change(fn){fn();edited();draw();}
 function freshName(kind){
  let i=1;
  while(Object.values(draft).some(rows=>rows.some(row=>row.name===names[kind]+i)))i++;
  return names[kind]+i;
 }
 function newLeaf(kind){
  if(kind==='shared')return {ruleRef:''};
  const first=draft.macros.find(m=>eligible(m,'macro'));
  if(kind==='group'||(!kind&&!first))return {conditionRef:''};
  return {macro:first?.name??'',compare:'eq',value:membership(first)?'是':''};
 }
 function addRule(when){
  const row={name:freshName('rules'),id:win.crypto.randomUUID(),when};
  selected.rules=(draft.rules??=[]).push(row)-1;
  return row;
 }
 function focusName(){body.querySelector('[data-macro-key=name]')?.select();}
 function add(){
  if(!active())return;
  if(tab==='rules'){
   change(()=>addRule({all:[newLeaf()]}));focusName();return;
  }
  const list=draft[tab]??=[];
  const row={name:freshName(tab)};
  if(tab==='templates')Object.assign(row,{template:'',enabled:false});
  else if(tab==='calendarFields')Object.assign(row,{id:win.crypto.randomUUID(),source:'world',offset:'0',step:'1'});
  else if(tab==='triggers')Object.assign(row,{enabled:false,mode:'turn',dice:'d20'});
  else if(tab==='macros'){
   if(!tables.length)setMode(row,'calendar');
   else{
    Object.assign(row,{mode:'value',separator:'、'});
    chooseTable(row,(tables.find(t=>t.id===dossier)??tables[0])?.id??'');
   }
  }else chooseTable(row,tables.find(t=>t.records.length)?.id??'');
  selected[tab]=list.push(row)-1;edited();draw();
  focusName();
 }
 function tablePicker(row){
  return select('资料表','table',tables,row.table,value=>change(()=>chooseTable(row,value)));
 }
 function recordPicker(row,via=false){
  const records=tableFor(row)?.records??[];
  const selected=records.some(r=>r.id===row.recordId)?row.recordId:'';
  return select(via?'来源记录':'指定记录',via?'viaRecordId':'recordId',records,selected,value=>change(()=>{
   row.recordId=value;
   if(tab==='commands')configureCommand(row);
  }),'本表暂无可用记录');
 }
 function subjectPicker(row,via=false){
  const options=subjects(tableFor(row),via).filter(id=>!membership(row)||singleSubject(id)).map(id=>({id,label:roles[id]}));
  return select(via?'来源对象':'取材对象',via?'viaSubject':'subject',options,row.subject,
   value=>change(()=>setSubject(row,value)));
 }
 const optionsFor=fields=>fields.map(f=>({id:f.key,label:f.label}));
 function requirementOptions(catalog){
  const groups=[
   {key:'types',picker:'requiredType',label:'类型',options:catalog?.types??[]},
   {key:'capabilities',picker:'requiredCapability',label:'能力',options:(catalog?.capabilities??[]).map(id=>({id,label:id}))}
  ];
  for(const g of groups)g.labels=new Map(g.options.map(o=>[o.id,o.label]));
  return groups;
 }
 function unavailable(row){
  return filters.some(g=>row.requires?.[g.key]?.some(id=>!g.labels.has(id)));
 }
 function filterEditor(row){
  const required=requiresFilter(row);
  if(!filters.some(g=>g.options.length)&&!row.requires&&!required){body.append(note(typeHint));return;}
  const box=el('details',null,'rm-filters'),summary=el('summary'),picks=grid(),items=group('rm-pills');
  box.open=required||!!row.requires;
  box.append(summary,note(membership(row)?'至少选一项。对象同时满足全部条件时返回「是」，确认不满足时返回「否」。':
   required?'至少选一项。本表中同时满足全部条件的可读对象会按分隔符连接。':
   '只取同时满足全部条件的对象。'+(row.subject==='linked'?'筛选作用于关联指向的记录。':'')),picks,items,note(typeHint));
  body.append(box);
  function apply(next){
   if(filters.some(g=>next[g.key]?.length))row.requires=next;
   else delete row.requires;
   edited();paint();
  }
  function paint(){
   picks.replaceChildren();items.replaceChildren();
   const selected=row.requires??{types:[],capabilities:[]};
   let count=0;
   for(const {key,picker,label,options,labels} of filters){
    const ids=selected[key]??[],chosen=new Set(ids);
    if(options.length)picks.append(select('添加'+label,picker,options.filter(o=>!chosen.has(o.id)),'',
     id=>apply({...selected,[key]:[...ids,id]}),'已全部选中'));
    for(const id of ids)if(labels.has(id)){
     count++;
     const text=label+' · '+labels.get(id);
     const remove=button(text+' ×','removeRequirement',()=>{
      if(active())apply({...selected,[key]:ids.filter(x=>x!==id)});
     });
     remove.setAttribute('aria-label','移除'+text);
     items.append(remove);
    }
   }
   summary.textContent='类型与能力筛选 · '+(count?'已选 '+count+' 项':required?'必选':'可选');
   // Preserve inaccessible IDs in the draft only. Nothing can silently
   // broaden an existing selection when a type or capability disappears.
   if(unavailable(row)){
    items.append(note('部分筛选条件已不可用。请恢复登记，或移除失效项后重新核对范围。'),
     button('移除失效条件','removeUnavailable',()=>{
      if(active())apply(Object.fromEntries(filters.map(g=>[g.key,(selected[g.key]??[]).filter(id=>g.labels.has(id))])));
     }));
   }
  }
  paint();
 }
 const fieldById=id=>draft.calendarFields?.find(f=>f.id===id);
 const fieldOptions=excluded=>(draft.calendarFields??[]).filter(f=>!excluded?.has(f.id)).map(f=>({id:f.id,label:f.name||'未命名'}));
 function calendarDescendants(id){
  const children=new Map(),reached=new Set([id]);
  for(const field of draft.calendarFields??[])if(field.source==='field'){
   if(!children.has(field.ref))children.set(field.ref,[]);
   children.get(field.ref).push(field.id);
  }
  for(const key of reached)for(const child of children.get(key)??[])reached.add(child);
  return reached;
 }
 function numericInput(title,row,key,options){
  const label=input(title,row,key,options);
  label.querySelector('input').inputMode='numeric';
  return label;
 }
 function calendarEditor(row){
  const inputs=[select('计量来源','source',choices(sources),row.source,source=>change(()=>{
   if(row.source===source)return;
   row.source=source;
   if(source==='world')delete row.ref;else row.ref='';
  }))];
  if(row.source!=='world'){
   const upstream=row.source==='field';
   const options=upstream?fieldOptions(calendarDescendants(row.id)):clockOptions(false);
   inputs.push(select(upstream?'上游字段':'数值宏','ref',options,options.some(o=>o.id===row.ref)?row.ref:'',
    ref=>change(()=>{row.ref=ref;}),upstream?'请先新增另一个独立字段':'请先为指定记录创建数值原值宏'));
  }
  body.append(grid(...inputs),note(row.source==='world'?'从世界历法起点累计分钟。若世界没有日月年，可选用存档里的数值宏。':
   row.source==='field'?'上游每完成一个单位，这里的读数增加 1。已排除会形成循环的字段。':
   '选择持续递增的非负整数。同一个读数可以同时推算潮汐和轮班。'));
  const unit=row.source==='world'?'分钟':row.source==='field'?'上游单位':'刻度';
  body.append(grid(numericInput('起点（'+unit+'）',row,'offset'),
   select('换算方式','conversion',choices(conversions),row.parts?'parts':'step',mode=>change(()=>{
    if(mode==='parts'&&!row.parts){delete row.step;row.parts=[{label:'第一段',size:'1'},{label:'第二段',size:'1'}];}
    if(mode==='step'&&row.parts){delete row.parts;row.step='1';}
   }))),note('起点填 0 或正整数。尚未到达起点时，读数暂时未知。'));
  if(!row.parts){
   body.append(numericInput('每组大小（'+unit+'）',row,'step'),note('每满一组，累计完成量加 1。到「资料宏」选择「历法读数」，可单独取出累计量、已过量或剩余量。'));
   return;
  }
  const parts=row.parts;
  const summary=el('p',null,'rm-rule');
  function summarize(){
   const total=parts.reduce((n,p)=>/^[1-9]\d*$/.test(p.size)?n+Number(p.size):NaN,0);
   summary.textContent=Number.isSafeInteger(total)?'一轮共 '+parts.length+' 段，合计 '+total+' '+unit+'。':'请用正整数填写每段长度。';
  }
  summarize();
  body.append(note('依次走完各段后回到第一段。到「资料宏」选择「历法读数」，可取段名、序号和轮次。'),summary);
  parts.forEach((part,i)=>{
   const box=group('rm-branch');box.dataset.calendarPart=String(i);
   function editPart(label,action,fn,disabled){
    const b=button(label,action,()=>{if(active())change(fn);});
    b.disabled=disabled;b.setAttribute('aria-label',label+'第 '+(i+1)+' 段');
    return b;
   }
   const move=step=>{parts.splice(i,1);parts.splice(i+step,0,part);};
   box.append(grid(input('第 '+(i+1)+' 段名称',part,'label',{max:36}),
    numericInput('长度（'+unit+'）',part,'size',{onEdit:summarize})),
    actions(editPart('上移','upPart',()=>move(-1),i===0),editPart('下移','downPart',()=>move(1),i===parts.length-1),
     editPart('移除','removePart',()=>parts.splice(i,1),parts.length===1)));
   body.append(box);
  });
  const append=button('新增分段','addPart',()=>{
   if(!active())return;
   change(()=>parts.push({label:'',size:'1'}));
   body.querySelector('[data-calendar-part="'+(parts.length-1)+'"] [data-macro-key=label]')?.focus();
  });
  append.disabled=parts.length>=64;body.append(actions(append));
 }
 function readingEditor(row,mode){
  const field=fieldById(row.field),options=field?outputsFor(field):[];
  const available=options.some(o=>o.id===row.output);
  body.append(grid(mode,select('历法字段','field',fieldOptions(),field?.id??'',id=>change(()=>{
   if(row.field===id)return;
   clearComparisons(row);row.field=id;
   if(!outputsFor(fieldById(id)).some(o=>o.id===row.output))row.output='total';
  }),'请先新增历法字段'),select('读取内容','output',options,available?row.output:'',v=>change(()=>{
   if(row.output!==v)clearComparisons(row);
   row.output=v;
  }),'请先选择历法字段')));
  if(field){
   body.append(note(available?outputHints[row.output]:'原读数在当前换算方式下不可用，请重新选择。'),
    actions(button('编辑历法字段','editCalendar',()=>jump('calendarFields',draft.calendarFields.indexOf(field)))));
  }else body.append(note('到「历法字段」定义计量来源和换算方式，再回到这里选择读数。'));
 }
 function effectiveEditor(row,mode){
  const sources=draft.macros.filter(m=>m!==row&&eligible(m,'macro'));
  const numbers=byName(sources.filter(m=>eligible(m,'bonus')));
  body.append(grid(mode,select('基础值','base',numbers,row.base,id=>change(()=>{row.base=id;}),'请先创建数值宏')),
   note('从基础值开始，依次应用下面的修正。原记录保持不变。条件不满足时略过该步，条件未知时暂不返回有效值。'));
  row.steps.forEach((s,i)=>{
   const box=group('rm-branch'),literal=!Object.hasOwn(s,'macro');
   box.dataset.effectiveStep=String(i);
   const pick=(label,key,options,value,fn)=>select(label,key,options,value,id=>change(()=>fn(id)));
   box.append(el('p','第 '+(i+1)+' 步'),grid(
    pick('运算','op',effectiveOps.map(id=>({id,label:opNames[id]})),s.op,id=>{s.op=id;}),
    pick('操作数来源','stepSource',choices({literal:'固定数值',macro:'资料宏'}),literal?'literal':'macro',id=>{
     if(id==='literal'){delete s.macro;s.value='';}else{delete s.value;s.macro='';}
    }),literal?input('数值',s,'value',{placeholder:'例如 1.2 或 -3'}):
     pick('数值宏','macro',numbers,s.macro,id=>{s.macro=id;})));
   box.append(pick('修正生效条件','gate',[{id:'',label:'始终生效'},...byName(sources)],s.when?.macro??'',id=>{
    if(!id){delete s.when;return;}
    const m=sources.find(item=>item.name===id);
    s.when={macro:id,compare:'eq',value:membership(m)?'是':''};
   }));
   if(s.when)box.append(conditionFields(...comparisonControls(s.when,sources)));
   function move(label,action,by){
    const node=button(label,action,()=>change(()=>{
     row.steps.splice(i,1);
     if(by)row.steps.splice(i+by,0,s);
    }));
    node.setAttribute('aria-label',label+'第 '+(i+1)+' 步');
    node.disabled=!!by&&!row.steps[i+by];
    return node;
   }
   box.append(actions(move('上移','upStep',-1),move('下移','downStep',1),move('移除','removeStep',0)));
   body.append(box);
  });
  const append=button('新增修正','addStep',()=>change(()=>row.steps.push({op:'add',value:''})));
  append.disabled=row.steps.length>=64;
  body.append(actions(append));
 }
 function macroEditor(row){
  const table=tableFor(row);
  const options=choices(modes).filter(o=>o.id==='calendar'||o.id==='effective'||tables.length&&(o.id!=='membership'||singleSubject(row.subject)));
  const mode=select('读取方式','mode',options,row.mode,value=>change(()=>setMode(row,value)));
  if(calendar(row))return readingEditor(row,mode);
  if(row.mode==='effective')return effectiveEditor(row,mode);
  const controls=[tablePicker(row),subjectPicker(row)];
  if(row.subject==='linked'){
   const links=linksFor(table),index=linkIndex(links,row.via);
   controls.push(select('来源关联','viaLink',links.map((l,i)=>({id:String(i),label:l.label})),
    index<0?'':String(index),v=>change(()=>setLink(row,links[Number(v)])),'暂无可用的来源关联'));
   if(index>=0){
    controls.push(subjectPicker(row.via,true));
    if(row.via.subject==='record')controls.push(recordPicker(row.via,true));
   }
  }
  if(row.subject==='record')controls.push(recordPicker(row));
  if(row.subject==='focus')controls.push(input('人物分隔符',row,'separator',{max:32}));
  if(row.subject==='matching')controls.push(input('对象分隔符',row,'separator',{max:32}));
  controls.push(mode);
  if(!membership(row)&&row.mode!=='value')controls.push(select('已保存的简表','format',
   (table?.formats??[]).map(f=>({id:f.name,label:f.name})),row.format,value=>change(()=>{
    row.format=value;
    if(row.mode==='expression')row.field=visibleFields(row)[0]?.key??'';
   }),'请先在存档库保存简表'));
  if(!membership(row)&&row.mode!=='form')controls.push(select('读取字段','field',optionsFor(visibleFields(row)),row.field,value=>change(()=>{row.field=value;})));
  body.append(grid(...controls));
  if(subjectProjection(row.table,row.subject))body.append(note('跟随当前场景所指的地点。切换场景时更新，不会把同名地点混在一起。'));
  if(row.subject==='linked')body.append(note(linkIndex(linksFor(table),row.via)<0?
   '原关联已不可用。请重新选择来源关联或取材对象。':'跟随来源对象的关联，读取所选资料表中的记录。'));
  filterEditor(row);
  if(membership(row))body.append(note('可以把判断结果插入叙事模板或用作触发条件。无法确认时不输出，也不触发。'));
  else if(row.mode!=='value'&&!table?.formats.length)body.append(note('请在存档库打开同类档案，勾选字段并保存简表。'));
  else body.append(note(row.mode==='form'?'按简表所选字段和分隔符组合。前后文在叙事模板中填写。':
   row.mode==='expression'?'使用所选简表中这个字段的表达。':'只取这一个字段的值。可在叙事模板中插入此宏。'));
 }
 function templateEditor(row){
  const label=input('模板正文',row,'template',{lines:5,max:8192}),area=label.querySelector('textarea');
  area.placeholder='本次乘船人 · {{主控名册}}';
  const bar=group('rm-pills');
  function insert(token){
   return button(token,'insert',()=>{
    if(!active())return;
    area.setRangeText(token,area.selectionStart,area.selectionEnd,'end');
    row.template=area.value;edited();area.focus();
   });
  }
  for(const macro of draft.macros.filter(m=>validName(m.name)))bar.append(insert('{{'+macro.name+'}}'));
  const dice=(draft.triggers??[]).filter(t=>t.dice&&validName(t.name));
  body.append(label,note(bar.children.length||dice.length?'点选下方引用，在光标处插入。':'先添加资料宏或带骰子的触发器。'),bar);
  if(dice.length){
   const tokens=group('rm-pills');
   function options(name){
    const rule=dice.find(t=>t.name===name);
    tokens.replaceChildren(...dieOutputs(rule).map(k=>insert('{{'+name+'.'+k+'}}')),insert('<%= dice("'+name+'").total %>'));
   }
   options(dice[0].name);
   body.append(select('骰子引用','triggerRef',byName(dice),dice[0].name,options),tokens,
    note('预览不掷骰。「结果」只适用于有目标的骰子。'));
  }
  body.append(checkbox('随当前故事发送',row),
   note('关闭发送也能预览。勾选并保存后，本段才会随当前故事的叙事请求发送。'));
  sharedPicker(row,true);
 }
 function conditionText(node){
  const children=childrenOf(node);
  if(children)return '（'+children.map(conditionText).join(node.all?' 且 ':' 或 ')+'）';
  if(Object.hasOwn(node,'ruleRef')){
   const rule=ruleFor(draft,node);
   return rule?'共享条件「'+(rule.name||'未命名')+'」':'待选共享条件';
  }
  if(Object.hasOwn(node,'conditionRef'))return conditions.find(c=>c.id===node.conditionRef)?.label??'待选条件组';
  if(!node.macro)return '待选资料宏';
  if(usesMacro(node)){
   const right=validComparison(node)?'资料宏「'+node.valueMacro+'」':'待选资料宏';
   return '「'+node.macro+'」'+comparisons[node.compare]+right;
  }
  const op=membership(draft.macros.find(m=>m.name===node.macro))?'为':comparisons[node.compare];
  return '「'+node.macro+'」'+op+'「'+(node.value||'待填')+'」';
 }
 function trialAction(kind,title,read,label,container=body){
  const condition=kind==='testCondition';
  const result=el('p',null,condition?'rm-condition-result':undefined);
  result.dataset.macroResult=condition?'condition':'value';
  result.setAttribute('aria-live','polite');
  const check=button(title,kind,()=>{
   if(!active()||blocked)return;
   run(kind,async()=>{
    const text=await read();
    if(!live()){expire();return;}
    result.textContent=text??'暂时无法确认';
    status.textContent=dirty?'有尚未保存的修改。':'';
   },result);
  });
  if(label)check.setAttribute('aria-label',label);
  container.append(actions(check,result));
 }
 function trial(row,label=''){
  if(typeof session.testCondition!=='function')return;
  trialAction('testCondition','试判条件',async()=>{
   const condition=row.when?row:{when:{all:[comparisonLeaf(row)]}};
   const verdict=await session.testCondition(structuredClone(condition),structuredClone(draft.macros),
    structuredClone(draft.rules??[]),structuredClone(draft.calendarFields??[]));
   return verdict===true?'满足':verdict===false?'不满足':null;
  },label&&'试判'+label);
  body.append(note('只看当前条件，不判定是否触发，不掷骰或执行指令。'));
 }
 function trialValue(row,targetPanel){
  if(typeof session.testValue!=='function'||!eligible(row,'macro'))return;
  trialAction('testValue','试读当前值',async()=>{
   const {value,boundary,unit}=dirty?
    await session.testValue(row.name,structuredClone(draft.macros),structuredClone(draft.calendarFields??[])):
    await session.testValue(row.name);
   if(value==null)return null;
   if(targetPanel&&!Number.isSafeInteger(value))return '当前值无法用作整数目标，判定时会跳过。';
   const text=value===true?'是':value===false?'否':String(value);
   if(!calendar(row)||row.output!=='total'||boundary===undefined)return text;
   if(boundary===null)return text+' · 下一边界暂时无法确认';
   return text+' · 下一边界 · '+(unit==='minute'?'世界累计 '+boundary+' 分钟':'原始刻度 '+boundary);
  },targetPanel&&'试读判定目标',targetPanel);
 }
 function ruleFor(config,row){
  return config.rules?.find(r=>r.id===row.ruleRef);
 }
 function ruleInputs(row,graph=ruleGraph(draft.rules)){
  return row.id?graph.visit(row.id):graph.describe(row);
 }
 // Reference names stay in the expression. Show the underlying definitions
 // just once, even when several branches share the same dependency.
 function describeRule(rule){
  return '共享条件「'+(rule.name||'未命名')+'」'+conditionText(rule.when);
 }
 function dependencies(row){
  if(!triggerLeaves(row).some(leaf=>Object.hasOwn(leaf,'ruleRef')))return;
  let items;
  try{items=ruleInputs(row);}
  catch(e){body.append(note(ruleErrors[e.code]??ruleErrors.MACRO_RULE));return;}
  const details=el('details',null,'rm-filters rm-dependencies');
  const rules=[...items.shared.values()].filter(r=>r.id!==row.id);
  details.append(el('summary','查看引用的 '+rules.length+' 条共享条件'),
   note('最长引用链 '+items.depth+' / '+conditionLimits.ruleDepth+' 层，合计 '+items.nodes+' / '+conditionLimits.ruleNodes+' 个节点。同一条定义只计一次。'));
  for(const item of rules)details.append(el('p',describeRule(item),'rm-definition'));
  body.append(details);
 }
 function jump(kind,index){if(active()){tab=kind;selected[kind]=index;draw();}}
 function sharedPicker(row,optional=false,key='ruleRef'){
  const state=row.mode==='state';
  const label=state?stateGates[key]:optional?'发送条件':'共享条件';
  const rule=ruleFor(draft,{ruleRef:row[key]}),missing=!!row[key]&&!rule;
  const options=(draft.rules??[]).filter(r=>(key==='ruleRef'||key==='pulseRef'||r.id!==row.ruleRef)&&
   (key!=='pauseRef'||r.id!==row.untilRef)).map(r=>({id:r.id,label:r.name||'未命名'}));
  if(optional)options.unshift({id:'',label:key==='pauseRef'?'不暂停':key==='untilRef'?'仅到期结束（需填时长）':'不限条件'});
  body.append(select(label,key,options,missing?'?':row[key]??'',id=>change(()=>{
   if(id)row[key]=id;else delete row[key];
   if(key==='ruleRef'&&row.untilRef===id)delete row.untilRef;
   if((key==='ruleRef'||key==='untilRef')&&row.pauseRef===id)delete row.pauseRef;
  }),key==='untilRef'?'请另建一条结束条件':'请先在「共享条件」新建条件'));
  if(missing)body.append(note('原共享条件已不可用，请重新选择。'));
  if(!rule)return;
  body.append(el('p',conditionText(rule.when),'rm-rule'),
   actions(button('编辑共享条件','editRule',()=>jump('rules',draft.rules.indexOf(rule)))));
  if(optional&&!state)body.append(note('预览按当前资料判断，发送按结算后的资料判断。仅在满足时包含本段。'));
  dependencies(rule);
  trial({id:rule.id,when:rule.when},row.mode==='state'?label:'');
 }
 function ruleUses(id){
  // Reverse edges also cover incomplete or inactive drafts. They protect
  // deletion and identify the options that would introduce a cycle.
  const parents=new Map(),uses=new Map(),reached=new Set([id]);
  for(const kind of ['triggers','templates','rules'])(draft[kind]??[]).forEach((row,index)=>{
   const leaves=row.when?triggerLeaves(row):row.mode==='state'?Object.keys(stateGates).map(k=>({ruleRef:row[k]})):[row];
   for(const leaf of leaves){
    if(!leaf.ruleRef)continue;
    if(!parents.has(leaf.ruleRef))parents.set(leaf.ruleRef,[]);
    parents.get(leaf.ruleRef).push({kind,index,row});
   }
  });
  for(const ref of reached)for(const use of parents.get(ref)??[]){
   if(use.row.id===id||uses.has(use.row))continue;
   uses.set(use.row,{...use,indirect:ref!==id});
   if(use.kind==='rules')reached.add(use.row.id);
  }
  return [...uses.values()];
 }
 function ruleEditor(row,uses){
  if(uses.length){
   const details=el('details',null,'rm-filters');
   details.append(el('summary','已被 '+uses.length+' 项引用 · 修改后一起生效'),
    note('点名称可前往引用处。删除前请先解除所有引用，包括已停用的项目。'),
    group('rm-pills',...uses.map(u=>button(names[u.kind]+' · '+u.row.name+(u.indirect?'（间接）':'')+(u.row.enabled===false?'（已停用）':''),
     'viewUse',()=>jump(u.kind,u.index)))));
   body.append(details);
  }else body.append(note('尚未被引用。可在自动触发或叙事模板中选用。'));
  const excluded=new Set([row.id,...uses.filter(u=>u.kind==='rules').map(u=>u.row.id)]);
  conditionEditor(row,excluded);
 }
 // Direct triggers, nested conditions and per-step gates use the same
 // operand editor. Only the selected source is retained in the definition.
 function comparisonControls(leaf,sources,summarize){
  const left=sources.find(m=>m.name===leaf.macro),dynamic=usesMacro(leaf),type=typeOf(left);
  const controls=[];
  const options=choices(comparisons).filter(({id})=>dynamic?compatibleComparison(id,type,null):
   !segment(left)||['eq','ne'].includes(id));
  const update=key=>value=>{leaf[key]=value;edited();summarize?.();};
  if(dynamic||!membership(left))controls.push(select('比较方式','compare',options,leaf.compare,
   dynamic?op=>change(()=>{leaf.compare=op;}):update('compare')));
  controls.push(select('比较值来源','valueSource',choices({literal:'固定值',macro:'资料宏'}),dynamic?'macro':'literal',
   mode=>change(()=>{
    if(mode==='macro'){
     delete leaf.value;leaf.valueMacro='';
     if(!compatibleComparison(leaf.compare,type,null))leaf.compare='eq';
    }else{
     delete leaf.valueMacro;leaf.value=membership(left)?'是':'';
     if(membership(left))leaf.compare='eq';
    }
   })));
  if(dynamic){
   const refs=sources.filter(m=>compatibleComparison(leaf.compare,type,typeOf(m)));
   controls.push(select('比较资料宏','valueMacro',byName(refs),
    refs.some(m=>m.name===leaf.valueMacro)?leaf.valueMacro:leaf.valueMacro?'?':'',update('valueMacro'),'暂无可比较的单值资料宏'));
  }else if(segment(left)){
   const parts=new Set(fieldById(left.field)?.parts?.map(part=>part.label).filter(Boolean));
   controls.push(select('段名','value',[...parts].map(id=>({id,label:id})),parts.has(leaf.value)?leaf.value:'',
    update('value'),'请在历法字段中填写段名'));
  }else if(membership(left)){
   controls.push(select('判断结果为','value',answers.map(id=>({id,label:id})),leaf.compare==='eq'?leaf.value:'',
    value=>{leaf.compare='eq';update('value')(value);}));
  }else controls.push(input('比较值',leaf,'value',{onEdit:summarize}));
  return controls;
 }
 function conditionEditor(row,excluded){
  const options=(draft.rules??[]).filter(r=>!excluded?.has(r.id)).map(r=>({id:r.id,label:r.name||'未命名'}));
  const sources=draft.macros.filter(m=>eligible(m,'macro')),macros=byName(sources);
  const operand=name=>draft.macros.find(m=>m.name===name);
  const summary=el('p',null,'rm-rule');
  function summarize(){if(row.when)summary.textContent=conditionText(row.when);}
  function selectMacro(leaf,name){
   const before=operand(leaf.macro),after=operand(name);
   if(usesMacro(leaf)){
    if(!compatibleComparison(leaf.compare,typeOf(after),null))leaf.compare='eq';
   }else if(before!==after&&(membership(before)!==membership(after)||segment(before)||segment(after))){
    leaf.compare='eq';leaf.value=membership(after)?'是':'';
   }
   leaf.macro=name;
  }
  function leafEditor(host,leaf){
   if(Object.hasOwn(leaf,'ruleRef')){
    const item=ruleFor(draft,leaf),cycle=excluded?.has(leaf.ruleRef);
    host.append(select('共享条件','ruleRef',options,item&&!cycle?item.id:'',
     id=>change(()=>{leaf.ruleRef=id;}),'暂无可引用的共享条件'));
    if(cycle)host.append(note(ruleErrors.MACRO_RULE_CYCLE));
    else if(item)host.append(actions(button('编辑共享条件','editRule',()=>jump('rules',draft.rules.indexOf(item)))));
    else if(leaf.ruleRef)host.append(note('原共享条件已不可用，请重新选择。'));
    if(excluded)host.append(note('已排除当前条件和会造成循环的选项。'));
    return;
   }
   if(Object.hasOwn(leaf,'conditionRef')){
    // Keep unavailable IDs in the draft for deactivation, never in the UI.
    const available=conditions.some(c=>c.id===leaf.conditionRef);
    host.append(select('标准条件组','conditionRef',conditions,available?leaf.conditionRef:'',
     id=>change(()=>{leaf.conditionRef=id;}),'当前存档暂无可读的标准条件组'));
    if(leaf.conditionRef&&!available)host.append(note(tab==='rules'?
     '原条件组已不可用。请重新选择，或停用全部引用后保存。':'原条件组已不可用。请重新选择，或取消启用后保存。'));
    return;
   }
   const picker=select('条件资料宏','macro',macros,leaf.macro,name=>change(()=>selectMacro(leaf,name)),
    '请先添加单对象的原值宏、判断宏或历法读数');
   host.append(conditionFields(picker,...comparisonControls(leaf,sources,summarize)));
  }
  function branch(node,path,depth,count,remove){
   const op=node.all?'all':'any',children=node[op],box=group('rm-branch');
   box.dataset.conditionPath=path;box.dataset.combine=op;
   const add=(label,action,child,disabled)=>{
    const b=button(label,action,()=>{if(active())change(()=>children.push(child()));});
    b.disabled=disabled;return b;
   };
   const create=add('加条件','addClause',()=>newLeaf(),count>=conditionLimits.nodes);
   const sub=add('加子组','addConditionGroup',()=>({[op==='all'?'any':'all']:[newLeaf()]}),
    depth>=conditionLimits.depth||count+2>conditionLimits.nodes);
   box.append(select(depth===1?'组合方式':'子组方式','combine',choices(combinations),op,v=>change(()=>{
    delete node[op];node[v]=children;
   })),actions(create,sub,...(remove?[remove]:[])));
   children.forEach((leaf,i)=>{
    if(i)box.append(el('div',op==='all'?'且':'或','rm-join'));
    const nested=!!childrenOf(leaf),index=path+'.'+i;
    const erase=button(nested?'移除子组':'移除条件','removeClause',()=>{
     if(active())change(()=>children.splice(i,1));
    });
    erase.disabled=children.length===1;
    if(nested){box.append(branch(leaf,index,depth+1,count,erase));return;}
    const clause=group('rm-clause');clause.dataset.conditionPath=index;
    clause.append(select('条件来源','clauseSource',choices(conditionSources),sourceOf(leaf),
     kind=>change(()=>{children[i]=newLeaf(kind);})));
    leafEditor(clause,leaf);clause.append(actions(erase));box.append(clause);
   });
   return box;
  }
  if(!row.when){
   leafEditor(body,row);
   if(row.macro)trial(row);
   return;
  }
  const count=sizeOf(row.when);
  summarize();body.append(summary);
  dependencies(row);
  trial(tab==='rules'?{id:row.id,when:row.when}:row);
  body.append(branch(row.when,'0',1,count),
   note('每组至少保留一项。最多 '+conditionLimits.depth+' 层，条件与组共 '+count+' / '+conditionLimits.nodes+' 项。'),
   note('全部满足时，任一项为否就不成立。任一满足时，有一项为是就成立。'));
  if(tab==='triggers'){
   const share=button('转为共享条件','shareCondition',()=>{
    if(!active())return;
    change(()=>{
     const rule=addRule(row.when);
     delete row.when;row.ruleRef=rule.id;tab='rules';
    });
    focusName();
   });
   share.disabled=draft.rules?.length>=128;
   body.append(actions(share),note('把这组条件移到「共享条件」，本触发器自动引用它。'));
  }
 }
 function commandAction(c){
  if(c.op==='toggle')return operations[c.op];
  const value=usesMacro(c)?(draft.macros.some(m=>m.name===c.valueMacro&&numericSource(m))?
   '数值宏「'+c.valueMacro+'」':'待选数值宏'):c.value||'待填';
  return operations[c.op]+' '+value;
 }
 function commandLabel(c){
  const table=tableFor(c),record=table?.records.find(r=>r.id===c.recordId);
  const spec=commandFields(c).find(f=>f.key===c.field&&f.ops.includes(c.op));
  if(!record||!spec)return '「'+c.name+'」已不可用';
  return '「'+c.name+'」'+[table.label,record.label,spec.label].join(' · ')+' '+commandAction(c);
 }
 function clockSource(m,allowCalendar=true){
  if(allowCalendar&&calendar(m)&&m.output==='total'){
   const field=fieldById(m.field);
   if(field)return '「'+m.name+'」'+field.name+' · 累计完成量';
  }
  if(m?.mode!=='value'||m.subject!=='record')return;
  const table=tableFor(m),record=table?.records.find(r=>r.id===m.recordId),spec=table?.fields.find(f=>f.key===m.field);
  if(record&&numericType(spec?.type))return '「'+m.name+'」'+[table.label,record.label,spec.label].join(' · ');
 }
 function clockOptions(allowCalendar){
  return draft.macros.map(m=>({id:m.name,label:clockSource(m,allowCalendar)})).filter(o=>o.label);
 }
 function clockUnit(row){
  if(row.clock==='world')return '分钟';
  const m=draft.macros.find(m=>m.name===row.clockMacro);
  return calendar(m)?(fieldById(m.field)?.parts?'段':'组'):'刻度';
 }
 function timerEditor(row){
  body.append(select('时间锚线','clock',choices(clocks),row.clock??'',id=>change(()=>{
   if(!id){for(const key of timeKeys)delete row[key];return;}
   row.clock=id;
   if(id!=='macro')delete row.clockMacro;
   if(!row.untilRef)delete row.untilRef;
  })));
  if(!row.clock)return;
  if(row.clock==='macro'){
   const options=clockOptions(true);
   const missing=row.clockMacro&&!options.some(o=>o.id===row.clockMacro);
   body.append(select('计时宏','clockMacro',options,missing?'?':row.clockMacro??'',id=>change(()=>{row.clockMacro=id;}),
    '请先创建数值字段原值宏或历法累计量宏'),note('选择随时间递增的非负整数。历法累计量按跨过的分界计数。'));
  }
  const unit=clockUnit(row);
  const interval=(label,key,placeholder)=>numericInput(label+'（'+unit+'）',row,key,{optional:true,placeholder});
  body.append(grid(interval('有效时长','budget','留空则由结束条件决定'),interval('结算间隔','every','留空则不按周期结算')),
   note('时长和间隔至少填一项，均用正整数。暂停期间不计时。到期与周期重合时只退出，开始条件转为不满足后才能再次进入。'));
 }
 // Both kinds of roll use the same target controls. Keep the dice input
 // mounted when it becomes empty so editing does not interrupt typing.
 function diceEditor(row,fail,pass){
  const pulse=row.mode==='state',prefix=pulse?'每期':'',slot=targetSlot(row);
  const dieKey=pulse?'pulseDice':'dice',bonusKey=pulse?'pulseBonus':'bonus',testKey=pulse?'pulseTest':'test';
  const bonus=select(prefix+'数值修正宏',bonusKey,[{id:'',label:'无额外修正'},
   ...byName(draft.macros.filter(m=>eligible(m,'bonus')))],row[bonusKey]??'',id=>{
    if(id)row[bonusKey]=id;else delete row[bonusKey];
    edited();
   });
  const test=select(prefix+'判定方式',testKey,choices(tests),row[testKey]??'gte',v=>{row[testKey]=v;edited();});
  const trial=el('div');
  let targets=[];
  function outputs(){
   const hasDice=!!row[dieKey],check=pulse||!!row[slot.literal]||Object.hasOwn(row,slot.ref);
   for(const control of [bonus,...targets])control.hidden=!hasDice;
   test.hidden=fail.hidden=!hasDice||!check;
   test.querySelector('select').value=row[testKey]??'gte';
   if(pass){
    pass.firstChild.textContent=check?'成功时执行':'触发后执行';
    pass.querySelector('select').setAttribute('aria-label',pass.firstChild.textContent);
   }
  }
  function checkTarget(value){
   if(value||pulse)row[testKey]??='gte';
   else{delete row.test;delete row.onFail;fail.querySelector('select').value='';}
   outputs();
  }
  function installTargets(){
   const {fields,selected}=numberControls(row,slot,prefix+'目标来源',prefix+'目标数值宏',
    ()=>input(prefix+'判定目标',row,slot.literal,{optional:true,placeholder:pulse?'整数':'留空只记录点数',onEdit:checkTarget}),
    mode=>checkTarget(mode==='macro'));
   for(const node of targets)node.remove();
   targets=fields;bonus.after(...fields);
   trial.replaceChildren();
   if(Object.hasOwn(row,slot.ref)){
    trial.append(note(selected?(pulse?'每期按该期的值判定。':'按本回合的值判定。')+'目标须为整数，无法确认时不掷骰。':ruleErrors.MACRO_TARGET));
    if(selected)trialValue(selected,trial);
   }
  }
  const dice=input(prefix+'骰子公式',row,dieKey,{optional:true,placeholder:pulse?'留空则不掷骰':'d20 或 2d6+3',onEdit:v=>{
   if(!v){
    for(const key of [slot.literal,slot.ref,testKey,bonusKey,pulse?'onMiss':'onFail'])delete row[key];
    for(const node of [bonus,fail])node.querySelector('select').value='';
    installTargets();
   }else if(pulse)row.pulseTest??='gte';
   outputs();
  }});
  const group=conditionFields(dice,bonus,test);
  if(pulse)group.append(fail);
  installTargets();outputs();
  body.append(group,trial);
 }
 function stateEditor(row){
  body.append(note('结束优先。进入后开始条件失效不会自动退出。无法确认是否该切换时保持原状态。'));
  sharedPicker(row);timerEditor(row);sharedPicker(row,!!row.clock,'untilRef');
  if(row.clock)sharedPicker(row,true,'pauseRef');
  const descriptions=new Map(draft.commands.map(c=>[c,commandLabel(c)]));
  const assignments=draft.commands.filter(c=>c.op==='set'&&!usesMacro(c));
  const start=assignments.find(c=>c.name===row.activate);
  const ends=assignments.filter(c=>sameField(start,c)&&c.value!==start.value);
  const extras=draft.commands.filter(c=>!sameField(start,c));
  function action(label,key,rows,empty){
   const options=rows.map(c=>({id:c.name,label:descriptions.get(c)}));
   if(!empty)options.unshift({id:'',label:'不执行指令'});
   const missing=row[key]&&!options.some(c=>c.id===row[key]);
   return select(label,key,options,missing?'?':row[key]??'',id=>change(()=>{
    if(id)row[key]=id;else delete row[key];
    if(key==='activate')row.deactivate='';
   }),empty);
  }
  if(row.clock){
   const pulses=extras.filter(c=>c.op==='add'&&c.name!==row.onEnter&&c.name!==row.onLeave);
   body.append(action('周期指令','onPulse',pulses.filter(c=>c.name!==row.onMiss)),
    note('填写间隔后，选一条专用的「加上」指令。跨过多个周期时，每个完整周期结算一次。'));
   if(row.onPulse||row.pulseDice||row.pulseRef){
    sharedPicker(row,true,'pulseRef');
    diceEditor(row,action('每期未通过时','onMiss',pulses.filter(c=>c.name!==row.onPulse)));
    body.append(note('每期先判条件，满足才掷骰。未填骰子时，满足条件就执行周期指令。条件不明或不满足时跳过。'));
   }
  }
  const effects=extras.filter(c=>c.name!==row.onPulse&&c.name!==row.onMiss);
  body.append(note('用两条「设为」指令给同一字段指定两个固定值。当前值应为其中之一。进入和退出时可以另执行一条指令，保持期间不重复执行。'),
   grid(action('进入状态','activate',assignments,'请先新建「设为」指令'),
    action('退出状态','deactivate',ends,start?'需要同一字段的另一种值':'请先选择进入状态')),
   grid(action('进入时另执行','onEnter',effects),action('退出时另执行','onLeave',effects)));
 }
 function triggerEditor(row){
  const commands=byName(draft.commands);
  function source(kind){
   // Wrapping a single condition preserves it as the first operand. Other
   // source changes never retain stale operands from a different branch.
   const first=Object.hasOwn(row,'ruleRef')?{ruleRef:row.ruleRef}:Object.hasOwn(row,'conditionRef')?{conditionRef:row.conditionRef}:
    row.macro?comparisonLeaf(row):newLeaf();
   delete row.macro;delete row.compare;delete row.value;delete row.valueMacro;delete row.conditionRef;delete row.when;delete row.ruleRef;
   if(kind==='combined')row.when={all:[first]};
   else if(kind==='shared')row.ruleRef='';
   else if(kind!=='none')Object.assign(row,newLeaf(kind));
  }
  const controls=[select('触发时机','mode',choices(timings),row.mode,mode=>change(()=>{
   if(mode==='state'){
    if(!Object.hasOwn(row,'ruleRef'))source('shared');
    for(const k of ['dice','bonus','target','targetMacro','test','onPass','onFail'])delete row[k];
    Object.assign(row,{untilRef:'',activate:'',deactivate:''});
   }else{
    if(row.mode==='state')for(const k of ['untilRef',...stateActions,...timeKeys])delete row[k];
    if(mode==='change'){
     const selected=row.macro;
     source('none');
     row.macro=selected??draft.macros.find(m=>eligible(m,'macro'))?.name??'';
    }else if(mode==='turn')source('none');
    else if(row.mode==='turn'||row.mode==='change')source('macro');
   }
   row.mode=mode;
  }))];
  function choice(label,key){
   return select(label,key,[{id:'',label:'不执行指令'},...commands],row[key]??'',v=>{
    if(v)row[key]=v;else delete row[key];
    edited();
   });
  }
  if(row.mode==='change'){
   const options=byName(draft.macros.filter(m=>eligible(m,'macro')));
   controls.push(select('观测资料宏','macro',options,options.some(o=>o.id===row.macro)?row.macro:'',
    value=>change(()=>{row.macro=value;}),'请先创建单值、判断或历法读数宏'));
  }else if(row.mode!=='turn'&&row.mode!=='state')controls.push(select('条件来源','conditionSource',choices({...conditionSources,combined:'组合条件'}),
   sourceOf(row),kind=>change(()=>source(kind))));
  body.append(checkbox('启用此触发器',row),note(warning),conditionFields(...controls));
  if(draft.triggers.length>1)body.append(note('所有条件读取同一份回合初值。周期指令按完成的周期数结算。其他指令按触发器顺序执行，同一指令每回合只执行一次。'));
  if(row.mode==='state')return stateEditor(row);
  if(row.mode==='change'){
   body.append(note('首次读到值时只记下基准。之后若对象或读数改变，每个新普通回合触发一次。资料不可读后，首次恢复只重建基准。'));
  }else if(row.mode!=='turn'){
   const kind=sourceOf(row);
   if(kind==='shared')sharedPicker(row);
   else conditionEditor(row);
   body.append(note((row.mode==='enter'?'第一次判断就满足时也会触发。':
    row.mode==='leave'?'仅从满足变为不满足时触发。':'')+'条件未知时不触发。'+
    (kind==='group'?'只读取激活与过期条件，不触发世界书抽签和冷却。':
     kind==='macro'?'可选原值、有效值、类型与能力判断或历法读数。':'')));
  }

  const pass=choice('触发后执行','onPass'),fail=choice('失败时执行','onFail');
  diceEditor(row,fail,pass);
  body.append(note('例如 d20、2d6+3。清空骰子会移除修正、目标与失败指令，只执行触发后的指令。'),
   grid(pass,fail),note(commands.length?'指令随配置保存后生效。':'在「写入指令」新增指令后即可在这里选择。'));
 }
 function commandEditor(row){
  const fields=commandFields(row),spec=fields.find(f=>f.key===row.field);
  const numeric=numericType(spec?.type),dynamic=usesMacro(row);
  let source;
  const controls=[tablePicker(row),recordPicker(row),
   select('写入字段','field',optionsFor(fields),row.field,value=>change(()=>{
    row.field=value;row.op=fields.find(f=>f.key===value).ops[0];resetValue(row);
   }),'这条记录没有可写字段'),
   select('操作','op',choices(operations).filter(op=>spec?.ops.includes(op.id)),row.op,
    value=>change(()=>{row.op=value;resetValue(row);}))];
  if(spec&&row.op!=='toggle'){
   if(numeric){
    const editor=numberControls(row,parameterSlots.command,'取值方式','数值宏',()=>{
     const control=input(row.op==='add'?'变化量':'写入值',row,'value');
     control.querySelector('input').inputMode='decimal';
     return control;
    },mode=>{if(mode==='literal')resetValue(row);});
    controls.push(...editor.fields);source=editor.selected;
   }else if(['BOOLEAN','BOOL'].includes(spec.type))controls.push(select('写入值','value',choices({true:'是',false:'否'}),row.value,
    value=>{row.value=value;edited();}));
   else controls.push(input('写入值',row,'value',{lines:3}));
  }
  executeButton=button('执行指令','execute',()=>execute(row));
  executeButton.available=!!spec?.ops.includes(row.op)&&(!dynamic||!!source);
  body.append(grid(...controls));
  if(dynamic&&numeric){
   body.append(note(source?'按执行时的数值写入。周期指令按每期的数值分别结算。':ruleErrors.COMMAND_SOURCE));
   if(source)trialValue(source);
  }
  body.append(note('保存配置后可手动确认执行一次。关联的自动触发器启用后，也能执行此指令。'),
   actions(executeButton));
 }
 // Escaped braces are literal prose. Rename and guard only complete calls.
 function templateReference(text,previous,value){
  let used=false;
  const macro=tab==='macros';
  const result=text.replace(/\\[\\{}]|\{\{([^{}]+)\}\}|<%=\s*(dice|macro)\s*\(\s*(["'])([\p{L}\p{N}_-]+)\3\s*\)\s*(?:\.(?:total|faces|modifier|result)\s*)?%>/gu,
   (token,ref,call,quote,name)=>{
    if(call?name!==previous||call!==(macro?'macro':'dice'):macro?ref!==previous:!ref?.startsWith(previous+'.'))return token;
    used=true;
    if(!value)return token;
    return call?token.replace(quote+previous+quote,quote+value+quote):'{{'+value+ref.slice(previous.length)+'}}';
   });
  return value?result:used;
 }
 function rename(previous,value){
  if(!validName(previous)||previous===value)return;
  if(tab==='rules'||tab==='calendarFields')return;
  if(tab==='macros'){
   for(const t of predicates())for(const leaf of triggerLeaves(t)){
    if(leaf.macro===previous)leaf.macro=value;
    if(leaf.valueMacro===previous)leaf.valueMacro=value;
   }
   for(const t of draft.triggers??[])for(const key of ['macro','bonus','clockMacro','pulseBonus',targetSlot(t).ref])if(t[key]===previous)t[key]=value;
   for(const m of draft.macros)renameEffective(m,previous,value);
   for(const c of draft.commands)if(c.valueMacro===previous)c.valueMacro=value;
   for(const f of draft.calendarFields??[])if(f.source==='macro'&&f.ref===previous)f.ref=value;
  }
  if(tab==='commands'){
   for(const t of draft.triggers??[])for(const key of commandKeys(t))if(t[key]===previous)t[key]=value;
   return;
  }
  for(const t of draft.templates)t.template=templateReference(t.template,previous,value);
 }
 function calendarUses(row,linked){
  const uses=[];
  function collect(kind,accept){
   (draft[kind]??[]).forEach((r,index)=>{if(accept(r))uses.push({kind,index,row:r});});
  }
  if(tab==='calendarFields'){
   collect('calendarFields',f=>f.source==='field'&&f.ref===row.id&&f!==row);
   collect('macros',m=>calendar(m)&&m.field===row.id);
  }else if(tab==='macros'){
   collect('commands',c=>c.valueMacro===linked);
   collect('calendarFields',f=>f.source==='macro'&&f.ref===linked);
   collect('macros',m=>m.mode==='effective'&&m!==row&&(m.base===linked||
    m.steps.some(s=>s.macro===linked||s.when?.macro===linked||s.when?.valueMacro===linked)));
   const referenced=r=>triggerLeaves(r).some(l=>l.macro===linked||l.valueMacro===linked);
   collect('triggers',t=>referenced(t)||t.bonus===linked||t[targetSlot(t).ref]===linked);
   collect('rules',referenced);
   if(calendar(row)||row.mode==='effective')collect('templates',t=>templateReference(t.template,linked));
  }
  return uses;
 }
 function draw(){
  if(!draft)return;
  body.replaceChildren();executeButton=null;
  const list=draft[tab]??[],index=selected[tab]=Math.max(0,Math.min(selected[tab],list.length-1));
  const row=list[index],create=button('新增'+names[tab],'add',add);
  const noTable=(tab==='macros'&&!draft.calendarFields?.length||tab==='commands')&&!tables.length;
  create.disabled=list.length>=128||noTable;
  if(!row){
   body.append(note(noTable?'当前故事暂无可选资料。'+(tab==='macros'?'可先到「历法字段」定义世界时钟的读数。':''):
    {macros:'从一条记录、一个字段或已保存的简表开始。'+typeHint,templates:'用资料宏组合需要发送的文字。新模板默认关闭。',
     commands:'可按需设置一个字段、调整数字或切换开关。',rules:'一组条件可供多个触发器和模板共用。',
     calendarFields:'选择一个计数来源，再定义每组大小或各段长度。不同字段可以并行计时，也可以逐级换算。',
     triggers:'按回合、观测值变化或条件掷骰，也可以直接执行指令。新触发器默认关闭。'}[tab]),actions(create));
   sync();return;
  }
  const picker=select('已配置的'+names[tab],'picker',list.map((r,i)=>({id:String(i),label:r.name||'未命名'})),String(index),v=>{selected[tab]=Number(v);draw();});
  const uses=tab==='rules'?ruleUses(row.id):[];
  const linked=linkedNames.get(row)??row.name;
  const related=calendarUses(row,linked);
  const controlled=(draft.triggers??[]).filter(t=>t.mode==='state'&&
   (tab==='commands'&&triggerCommands(t).includes(linked)||tab==='macros'&&(t.clockMacro===linked||t.pulseBonus===linked)));
  const remove=button('删除'+names[tab],'remove',()=>{
   if(active()&&win.confirm('从草稿中删除「'+row.name+'」？保存配置后生效。'))change(()=>{
    list.splice(index,1);
    if(['triggers','rules','calendarFields'].includes(tab)&&!list.length&&!base[tab])delete draft[tab];
   });
  });
  remove.disabled=uses.length>0||controlled.length>0||related.length>0;
  const controls=actions(create,remove);
  if((tab==='templates'||tab==='triggers')&&list.length>1)for(const [label,step]of [['上移',-1],['下移',1]]){
   const move=button(label,step<0?'up':'down',()=>{
    if(active())change(()=>{list.splice(index,1);list.splice(index+step,0,row);selected[tab]+=step;});
   });
   move.disabled=!list[index+step];controls.append(move);
  }
  // A temporary duplicate while typing must not rename another macro's
  // references if the editor is rebuilt before the user finishes.
  if(tab!=='templates'&&!linkedNames.has(row))linkedNames.set(row,row.name);
  const name=input(names[tab]+'名称',row,'name',{max:36,onEdit:value=>{
   picker.querySelector('select').options[index].textContent=value||'未命名';
   if(tab!=='templates'&&validName(value)&&!list.some(m=>m!==row&&m.name===value)){
    rename(linkedNames.get(row),value);
    linkedNames.set(row,value);
   }
  }});
  body.append(picker,controls,name);
  if(related.length)body.append(note('以下项目仍在引用，解除引用后才能删除。'),group('rm-pills',...related.map(({kind,row:r,index:i})=>
   button(names[kind]+' · '+r.name+(r.enabled===false?'（已停用）':''),'viewUse',()=>jump(kind,i)))));
  if(controlled.length)body.append(note('删除前请先解除持续状态的引用。'),group('rm-pills',...controlled.map(t=>
   button('触发器 · '+t.name+(t.enabled?'':'（已停用）'),'viewUse',()=>jump('triggers',draft.triggers.indexOf(t))))));
  if(tab==='macros'){macroEditor(row);trialValue(row);}
  else if(tab==='calendarFields')calendarEditor(row);
  else if(tab==='templates')templateEditor(row);
  else if(tab==='triggers')triggerEditor(row);
  else if(tab==='rules')ruleEditor(row,uses);
  else commandEditor(row);
  sync();
 }
 function validate(){
  for(const key of Object.keys(names)){
   const used=new Set();
   for(const row of draft[key]??[]){
    if(!validName(row.name)||Object.hasOwn(Object.prototype,row.name))return '名称限 1 至 36 个中英文、数字、下划线或连字符。';
    if(used.has(row.name))return names[key]+'名称重复，请换个名称。';
    used.add(row.name);
   }
  }
  for(const f of draft.calendarFields??[]){
   if(f.source==='macro'&&!clockSource(draft.macros.find(m=>m.name===f.ref),false))
    return '请为「'+f.name+'」选择指定记录的数值字段原值宏。';
   if(f.source==='field'&&!fieldById(f.ref))return '请为「'+f.name+'」选择上游历法字段。';
  }
  for(const m of draft.macros)if(m.mode==='effective'){
   for(const {when} of m.steps)if(when&&usesMacro(when)&&!validComparison(when))
    return '「'+m.name+'」的修正条件需要调整。'+ruleErrors.MACRO_COMPARE;
  }
  let formulas;
  try{formulas=effectiveIndex(draft.macros);}
  catch{return ruleErrors.MACRO_EFFECTIVE;}
  let calendars;
  try{calendars=compileCalendarFields(draft.calendarFields,draft.macros);}
  catch{return ruleErrors.MACRO_CALENDAR;}
  for(const row of draft.macros){
   if(calendar(row)||row.mode==='effective')continue;
   if(unavailable(row))return '「'+row.name+'」的筛选条件已不可用，请恢复登记或移除失效项。';
   if(requiresFilter(row)&&!filters.some(g=>row.requires?.[g.key]?.length))return '请为「'+row.name+'」至少选择一项类型或能力。';
   if(!validSubject(row))return row.subject==='linked'?'请为「'+row.name+'」重新选择来源关联和对象。':'请选择可用的资料表与记录。';
   if(membership(row)){
    if(!singleSubject(row.subject))return '请为「'+row.name+'」选择单个对象。';
    continue;
   }
   if(row.mode!=='value'&&!formatFor(row))return '请为「'+row.name+'」选择已保存的简表。';
   if(row.mode!=='form'&&!visibleFields(row).some(f=>f.key===row.field))return '请为「'+row.name+'」选择可读字段。';
  }
  for(const t of draft.templates)if(!t.template.trim())return '请在「'+t.name+'」中插入资料宏或骰子引用。';
  for(const c of draft.commands){
   if(draft.macros.some(m=>m.name===c.name))return '资料宏和写入指令不能同名。';
   const spec=commandFields(c).find(f=>f.key===c.field&&f.ops.includes(c.op));
   if(!spec)return '请重新选择指令的记录、可写字段和操作。';
   if(usesMacro(c)){
    if(c.op==='toggle'||Object.hasOwn(c,'value')||!numericType(spec.type)||
     !draft.macros.some(m=>m.name===c.valueMacro&&numericSource(m)))return '「'+c.name+'」'+ruleErrors.COMMAND_SOURCE;
    continue;
   }
   if(c.op!=='toggle'&&!spec.type.includes('TEXT')&&!c.value?.trim())return '请为「'+c.name+'」填写写入值。';
  }
  const activeRules=new Set();
  let graph;
  try{graph=ruleGraph(draft.rules);}
  catch{return ruleErrors.MACRO_RULE;}
  for(const row of [...draft.templates,...(draft.triggers??[]),...(draft.rules??[])]){
   if(Object.hasOwn(row,'ruleRef')&&!ruleFor(draft,row))return '请为「'+row.name+'」选择可用的共享条件。';
   if(row.mode==='state'){
    if(!row.ruleRef)return '请为「'+row.name+'」选择开始条件。';
    if(row.untilRef?!ruleFor(draft,{ruleRef:row.untilRef})||row.untilRef===row.ruleRef:!row.clock||!row.budget)
     return '请为「'+row.name+'」选择与开始条件不同的结束条件，或设置有效时长。';
    if(row.pulseRef&&!ruleFor(draft,{ruleRef:row.pulseRef}))return '请检查每期结算条件。';
    if(row.pulseBonus&&!draft.macros.some(m=>m.name===row.pulseBonus&&eligible(m,'bonus')))return '请检查每期数值修正宏。';
    if(row.pauseRef&&!ruleFor(draft,{ruleRef:row.pauseRef}))return '请重新选择「'+row.name+'」的暂停条件。';
    if(row.clock==='macro'&&!clockSource(draft.macros.find(m=>m.name===row.clockMacro)))
     return '请为「'+row.name+'」选择指定记录的数值字段原值宏或历法累计量计时。';
   }
   if(!row.when&&!row.ruleRef)continue;
   try{
    const inputs=ruleInputs(row,graph);
    if(row.enabled)for(const id of inputs.shared.keys())activeRules.add(id);
   }catch(e){return '「'+row.name+'」'+(ruleErrors[e.code]??ruleErrors.MACRO_RULE);}
  }
  for(const t of predicates()){
   const prefix='「'+t.name+'」',shared=Object.hasOwn(t,'id');
   if(t.mode==='change'){
    const observed=draft.macros.find(m=>m.name===t.macro&&eligible(m,'macro'));
    if(!observed)return prefix+'请选择可用的观测资料宏。';
    try{
     for(const name of formulas.expand([observed.name])){
      const m=draft.macros.find(item=>item.name===name);
      guardEventTarget(t,calendar(m)?calendars.root(m.field):m,draft.commands);
     }
    }
    catch{return prefix+ruleErrors.MACRO_EVENT_CONFLICT;}
    continue;
   }
   for(const leaf of triggerLeaves(t)){
    if(Object.hasOwn(leaf,'ruleRef')){
     if(!ruleFor(draft,leaf))return prefix+ruleErrors.MACRO_RULE;
     continue;
    }
    if(Object.hasOwn(leaf,'conditionRef')){
     if(!leaf.conditionRef)return prefix+'请选择标准条件组。';
     if((shared?activeRules.has(t.id):t.enabled)&&!conditions.some(c=>c.id===leaf.conditionRef))
      return prefix+'原条件组已不可用，请重新选择或停用'+(shared?'全部引用。':'触发器。');
     continue;
    }
    const macro=draft.macros.find(m=>m.name===leaf.macro);
    if(!macro||!eligible(macro,'macro'))return prefix+'请重新选择单个对象的原值宏、判断宏或历法读数。';
    if(usesMacro(leaf)){
     if(!validComparison(leaf))return prefix+ruleErrors.MACRO_COMPARE;
     continue;
    }
    if(segment(macro)&&(!['eq','ne'].includes(leaf.compare)||!fieldById(macro.field).parts.some(p=>p.label===leaf.value)))
     return prefix+'请选择有效的段名。';
    if(membership(macro)&&(leaf.compare!=='eq'||!answers.includes(leaf.value)))
     return prefix+'请选择判断结果「是」或「否」。';
    if(!leaf.value?.trim())return prefix+'请选择条件资料宏并填写比较值。';
    if(!['eq','ne'].includes(leaf.compare)&&(!/^[+-]?\d+(?:\.\d+)?$/.test(leaf.value)||!Number.isFinite(Number(leaf.value))))
     return prefix+'大小比较需要数值。';
   }
  }
  for(const t of draft.triggers??[]){
   const prefix='「'+t.name+'」';
   if([draft.macros,draft.commands].some(list=>list.some(r=>r.name===t.name)))return prefix+'与资料宏或写入指令同名。';
   const slot=targetSlot(t),pulse=t.mode==='state',dynamic=Object.hasOwn(t,slot.ref);
   const goal=dynamic||Object.hasOwn(t,slot.literal);
   if(goal||pulse&&t.pulseDice){
    const target=slot.reference(t);
    if(dynamic&&!draft.macros.some(m=>m.name===target&&numericSource(m,slot)))
     return prefix+ruleErrors.MACRO_TARGET;
    if(!t[pulse?'pulseDice':'dice']||!slot.valid(t)||!Object.hasOwn(tests,t[pulse?'pulseTest':'test']))
     return prefix+'请填写有效的整数目标并选择判定方式。';
   }
   if(t.mode==='state')continue;
   if(t.bonus&&!draft.macros.some(m=>m.name===t.bonus&&eligible(m,'bonus')))
    return prefix+'数值修正只能选单个对象的字段原值宏或数值历法读数。';
   for(const key of ['onPass','onFail'])if(t[key]&&!draft.commands.some(c=>c.name===t[key]))
    return prefix+'请重新选择关联的指令。';
   if(!t.dice){
    if(!t.onPass)return prefix+'请填写骰子公式或选择触发后执行的指令。';
    continue;
   }
   const roll=/^([1-9]\d{0,2})?d([1-9]\d{0,6})([+-]\d{1,7})?$/i.exec(t.dice);
   if(!roll||Number(roll[1])>100||Number(roll[2])<2||Number(roll[2])>1000000||Math.abs(Number(roll[3]??0))>1000000)
    return prefix+'请用 1 至 100 枚骰子，每枚 2 至 1000000 面，整数修正不超过正负 1000000。';
   if(t.onFail&&!goal)return prefix+'失败指令需要判定目标。';
  }
  try{validateStateTriggers(draft.triggers,draft.commands,draft.macros,calendars);}
  catch(e){return ruleErrors[e.code]??ruleErrors.MACRO_STATE;}
  return {calendars,graph,formulas};
 }
 function confirmTriggers({calendars,graph:after,formulas}){
  // Edits to a referenced command or its source can change the actual effect
  // even when the user hasn't opened the trigger editor in this visit.
  function definitions(config,graph=ruleGraph(config.rules),calendars=compileCalendarFields(config.calendarFields,config.macros),
   formulas=effectiveIndex(config.macros)){
   const commands=new Map(config.commands.map(c=>[c.name,c]));
   return t=>{
    const {macros,shared}=graph.describe(t);
    if(t.mode==='change')macros.add(t.macro);
    const effects=triggerCommands(t).map(name=>commands.get(name));
    const operands=effects.map(c=>c?.valueMacro).filter(Boolean);
    for(const name of operands)macros.add(name);
    for(const name of formulas.expand(macros))macros.add(name);
    const pairs=new Set();
    for(const row of [t,...shared.values()])for(const leaf of triggerLeaves(row))if(usesMacro(leaf)){
     pairs.add(leaf.macro);pairs.add(leaf.valueMacro);
    }
    const inputs=config.macros.filter(m=>macros.has(m.name));
    for(const m of inputs)if(m.mode==='effective'&&m.steps.some(s=>s.when&&usesMacro(s.when)))pairs.add(m.name);
    const fields=new Set(),readings=inputs.filter(calendar);
    for(const m of readings){
     const source=calendars.root(m.field);
     if(source)macros.add(source.name);
     for(const f of calendars.chain(m.field))fields.add(f);
    }
    const snapshot=JSON.stringify([t,[...shared].map(([id,r])=>[id,r.when]),...config.macros.filter(m=>macros.has(m.name)),
     ...[...fields].map(({name,...definition})=>definition),...effects]);
    return {t,snapshot,fields,readings,operands,pairs};
   };
  }
  const previous=(base.triggers??[]).filter(t=>t.enabled);
  const active=(draft.triggers??[]).filter(t=>t.enabled);
  if(!active.length)return true;
  const retained=new Set(active.map(t=>t.name));
  let prior;
  try{
   prior=previous.filter(t=>retained.has(t.name)).map(definitions(base));
  }catch{prior=[];} // Incomplete prior bindings cannot authorize a replacement.
  const changes=active.map(definitions(draft,after,calendars,formulas)).filter((item,i)=>item.snapshot!==prior[i]?.snapshot);
  if(!changes.length)return true;
  const expanded=new Set();
  const nested=changes.some(({t})=>t.mode==='state'||triggerLeaves(ruleFor(draft,t)??t).some(leaf=>leaf.ruleRef));
  const condition=t=>{
   const rule=ruleFor(draft,t);
   if(rule&&!nested)return describeRule(rule);
   for(const entry of ruleInputs(t,after).shared.values())expanded.add(entry);
   return conditionText(t.when??t);
  };
  const describe=({t})=>{
   const parts=['「'+t.name+'」',timings[t.mode],t.mode==='change'?'观测「'+t.macro+'」':t.mode!=='turn'&&condition(t)];
   const slot=targetSlot(t),target=slot.reference(t),bonus=t.bonus||t.pulseBonus;
   const goal=target?'数值宏「'+target+'」':t[slot.literal];
   const roll=[t.dice||t.pulseDice,bonus&&'修正「'+bonus+'」',tests[t.test||t.pulseTest],goal].filter(Boolean).join(' ');
   if(t.mode==='state'){
    const action=key=>commandLabel(draft.commands.find(c=>c.name===t[key]));
    const unit=clockUnit(t);
    const timing=t.clock?[clocks[t.clock],t.clockMacro&&clockSource(draft.macros.find(m=>m.name===t.clockMacro)),
     t.budget&&'有效时长 '+t.budget+' '+unit,t.every&&'每 '+t.every+' '+unit+' '+action('onPulse'),
     t.pulseRef&&'每期条件 '+conditionText({ruleRef:t.pulseRef}),
     roll,
     t.onMiss&&'未通过时 '+action('onMiss'),
     t.pauseRef&&'暂停条件 '+conditionText({ruleRef:t.pauseRef})]:[];
    return [parts[0],parts[1]+'（结束优先）','开始条件 '+parts[2],action('activate'),t.onEnter&&action('onEnter'),
     ...timing,t.untilRef?'结束条件 '+conditionText({ruleRef:t.untilRef}):'到期结束',
     action('deactivate'),t.onLeave&&action('onLeave')].filter(Boolean).join(' · ');
   }
   const describeAction=name=>{
    const c=draft.commands.find(item=>item.name===name);
    return c?.valueMacro?commandLabel(c):'「'+name+'」';
   };
   return [...parts,roll,t.onPass&&(goal?'成功时':'触发后')+'执行'+describeAction(t.onPass),
    t.onFail&&'失败时执行'+describeAction(t.onFail)].filter(Boolean).join(' · ');
  };
  const rows=changes.map(describe);
  if(expanded.size)rows.push('','引用的共享条件',...[...expanded].map(describeRule));
  const operands=changes.flatMap(c=>c.operands);
  const pairs=changes.flatMap(c=>[...c.pairs]);
  const targets=changes.map(({t})=>targetSlot(t).reference(t)).filter(Boolean);
  if(operands.length||pairs.length||targets.length){
   const refs=formulas.expand([...operands,...pairs,...targets]);
   const sources=draft.macros.filter(m=>refs.has(m.name)&&!calendar(m));
   const kinds=[pairs.length&&'比较',operands.length&&'指令',targets.length&&'判定目标'].filter(Boolean);
   if(sources.length)rows.push('',kinds.join('与')+'取值来源');
   for(const m of sources){
    if(m.mode==='effective'){
     const steps=m.steps.map(s=>(s.when?'若'+conditionText(s.when)+'，':'')+opNames[s.op]+(s.macro?'「'+s.macro+'」':s.value));
     rows.push(['「'+m.name+'」取「'+m.base+'」',...steps].join(' → '));
    }else{
     const table=tableFor(m),subject=m.subject==='record'?table.records.find(r=>r.id===m.recordId).label:roles[m.subject];
     const item=membership(m)?modes.membership:table.fields.find(f=>f.key===m.field).label;
     rows.push('「'+m.name+'」取'+[table.label,subject,item].join(' · '));
    }
   }
  }
  const readings=new Set(changes.flatMap(c=>c.readings));
  if(readings.size){
   rows.push('','引用的历法读数');
   for(const m of readings)rows.push('「'+m.name+'」取「'+fieldById(m.field).name+'」的'+outputNames[m.output]);
   for(const f of new Set(changes.flatMap(c=>[...c.fields]))){
    const from=f.source==='world'?sources.world:f.source==='field'?'「'+fieldById(f.ref).name+'」累计量':
     clockSource(draft.macros.find(m=>m.name===f.ref),false);
    rows.push('「'+f.name+'」 · '+from+' · 起点 '+(f.offset??'0')+' · '+
     (f.parts?f.parts.map(p=>p.label+' × '+p.size).join('、'):'每 '+f.step+' 为一组'));
   }
  }
  return win.confirm('确认保存并启用以下自动触发？\n'+warning+'\n\n'+rows.join('\n'));
 }
 function versionPicker(editions=[],canAnchor=false){
  versions.replaceChildren();versions.open=false;
  if(canAnchor){
   versions.hidden=false;
   const anchor=button('以当前进度登记配置','anchor',()=>{
    if(!active()||blocked)return;
    if(dirty){status.textContent='请先保存草稿或重新读取。';return;}
    submit('save');
   });
   versions.append(el('summary','配置历史 · 尚未登记起点'),
    note('当前配置可继续使用。登记后，从此处建立的原生分支可以继承这些定义。'),actions(anchor));
   return;
  }
  const previous=editions.filter(e=>!e.active).reverse();
  versions.hidden=!previous.length||!session.restoreDraft;
  if(versions.hidden)return;
  const items=previous.map(e=>({id:String(e.revision),label:'版本 '+e.revision+' · 已有 '+e.count+' 条消息'}));
  const activeEdition=editions.find(e=>e.active);
  let value=items[0].id;
  versions.append(el('summary','配置历史 · '+(activeEdition?'当前版本 '+activeEdition.revision:'当前时间点未配置')),
   grid(select('历史版本','edition',items,value,id=>{value=id;}),
    actions(button('载入为草稿','restoreDraft',()=>{
     if(!active()||blocked||dirty&&!win.confirm('载入历史配置会替换未保存的草稿，继续吗？'))return;
     run('restoreDraft',async()=>{
      const prior=await session.restoreDraft(Number(value),version);
      if(!live()){expire();return;}
      draft=prior;
      for(const key of Object.keys(selected))selected[key]=0;
      dirty=true;versions.open=false;draw();
      status.textContent='已载入版本 '+value+'。保存后才会生效。';
     });
    }))),note('仅恢复宏、模板、指令、触发器、历法字段和条件的定义。已结算的数值与骰点保持原样。'));
 }
 function adopt(result,message){
  if(!live()){expire();return;}
  version=result.version;tables=result.tables;conditions=result.conditions??[];
  filters=requirementOptions(result.objectTypes);versionPicker(result.editions,result.canAnchor);
  base=structuredClone(result.config);draft=structuredClone(base);
  dirty=false;blocked=false;hidePreview();draw();status.textContent=message;
 }
 function run(kind,task,trialResult){
  if(busy||!present())return pending;
  busy=kind;status.textContent={restoreDraft:'正在载入配置…',read:'正在读取…',preview:'正在预览…',testCondition:'正在试判…',testValue:'正在试读…',save:'正在保存…',execute:'正在执行…'}[kind];
  hidePreview(trialResult);sync();
  pending=(async()=>{
   try{await task();}
   catch(e){
    if(!present())return;
    if(!live()){expire();return;}
    const code=String(e?.code??'');
    const stale=!Object.hasOwn(ruleErrors,code)&&/CONFLICT|STALE|CHANGED|ACCESS|DENIED|SCOPE|TIMEOUT|DETACHED/.test(code);
    if(stale||kind==='execute')blocked=true;
    if(trialResult)trialResult.textContent='暂时无法确认';
    status.textContent=kind==='execute'&&code==='COMMAND_SOURCE'?'无法取得指令所需的数值。请重新读取后试读数值宏，核对来源。':
     kind==='execute'?'未能核实执行结果。请重新读取并核对记录，避免重复执行。':
     stale?'权限或版本已变化。请重新读取，核对后再操作。':({
      MESSAGE_IDENTITY_MISSING:'聊天消息尚未保存，请等待载入后重新读取。',
      MACRO_UNAVAILABLE:'请先打开故事，再重新读取。',MACRO_BUSY:'请等待上一项操作完成。',
      ...ruleErrors,MACRO_NAME:'请检查是否有重名或无效名称。',MACRO_REFERENCE:'请检查模板中的资料宏和骰子引用。「结果」需要判定目标。',
      TRIGGER_DEFINITION:'请检查触发时机、比较条件和指令分支。',TRIGGER_REFERENCE:'请重新选择触发器引用的条件组、资料宏或指令。',
      TRIGGER_DICE:'请核对骰子公式、修正和判定目标。',TRIGGER_RANDOM:'骰子状态不可用，请重新读取。',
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
  const checks=validate();
  if(typeof checks==='string'){status.textContent=checks;return;}
  if(kind==='save'&&(!confirmTriggers(checks)||!active()))return;
  const input=structuredClone(draft);
  return run(kind,async()=>{
   if(kind==='save'){adopt(await session.save(input,version),'已保存当前故事的配置。');return;}
   const text=await session.preview(input);
   if(!live()){expire();return;}
   preview.textContent=text||'暂无可展开的内容。';preview.hidden=false;
   status.textContent='预览包含已关闭的模板，按当前条件筛选，未掷骰或执行写入。';
  });
 }
 function execute(row){
  if(!active()||blocked||dirty)return;
  const table=tableFor(row),record=table?.records.find(r=>r.id===row.recordId);
  const spec=commandFields(row).find(f=>f.key===row.field&&f.ops.includes(row.op));
  if(!record||!spec){blocked=true;sync();status.textContent='写入权限已变化，请重新读取。';return;}
  const action=commandAction(row)+(usesMacro(row)?'（执行时取值）':'');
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
 pane.append(nav,body,versions);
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
   if(!win.confirm('放弃尚未保存的配置修改？'))return false;
   dirty=false;draft=structuredClone(base);hidePreview();draw();return true;
  },
  dispose(){if(disposed)return;disposed=true;win.removeEventListener('focus',checkScope);session?.dispose();root.remove();}
 };
}

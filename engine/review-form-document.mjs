import {fateGroups,fateRow,fateHeading,separateFate} from './fate-turn.mjs';
import {paragraphEvidence} from './paragraph-evidence.mjs';
import {recordIdentityLabel,identityFieldHidden} from './record-identity.mjs';
import {turnDialogueHint,turnThoughtHint} from '../tables/foundation/narrative-contract.js';
import {prepareMatrixSheets,acceptMatrixSheets,matrixInputLine,normalizeSheetLine,sheetLine,existingRecordCandidates,reusesNamedRow,sheetSections,sheetHeading,matrixNewHeading} from '../tables/foundation/engine.js';
import {Runtime} from './runtime.mjs';
import {routeReplyForms} from './reply.mjs';

// A view of the existing protocol. Only the draft is edited. The normal review
// service still parses, validates and commits the whole turn.
export function describeReviewForms(state,blocks){
 const context=prepareMatrixSheets({state},{operationId:'tisya-review-editor',mode:'revise',task:'main',scope:{...state.runtime.scope,audience:'author'}});
 const routed=routeReplyForms(state,context,{cells:String(blocks.cells??''),archive:String(blocks.archive??'')});
 const result=Object.fromEntries(['cells','archive'].map(channel=>[channel,describeReviewDocument(state,context,routed[channel],channel)]));
 if(routed.stats.toCells||routed.stats.toArchive)result.routing=routed.stats;
 return result;
}
// A rejected coordinate is actionable only when the actual schema confirms that
// it is a derived clock component. Never guess from a visible field position.
function sceneClockRow(state,group,line){
 if(group.tableId!=='T_DYN_SCENE_SPACE')return;
 let n;
 try{n=sheetLine(normalizeSheetLine(line)).row;}catch{return;}
 const spec=state.schema[group.tableId].fields[n-1];
 if(spec?.read_only&&spec.derivation?.kind==='scene_time_component'&&!group.template.fields.some(f=>f.row===n)){
  return {number:n,label:spec.label};
 }
}
function reviewLineParts(text){
 const parts=[];let base=0;
 for(const part of text.match(/[^\r\n]*(?:\r\n|\n|\r|$)/g)??[]){
  if(!part)continue;let start=0;
  for(const match of part.matchAll(/[}｝](?=【[^】]+】)/g)){const end=match.index+1;parts.push({part:part.slice(start,end),offset:base+start});start=end;}
  parts.push({part:part.slice(start),offset:base+start});base+=part.length;
 }
 return parts;
}
function describeReviewDocument(state,context,text,channel){
 const groups=[];let group=null,compiled,echo,runtime;
 const plans=channel==='cells'&&text.includes('【奇')?fateGroups(state):[];
 const lines=plans.length?text.split(/\r?\n/).map(s=>s.trim()):[];
 const cells=plans.length?separateFate({original_delta_ops:lines,delta_ops:lines}).other.join('\n'):text;
 try{compiled=acceptMatrixSheets(context,{state},{blocks:{cells}});}catch{} // Invalid drafts remain editable; saving still uses the full validator.
 const changes=compiled?.proposal.matrix.changes??[],updates=new Map();
 for(const change of changes){
  if(!updates.has(change.tableId))updates.set(change.tableId,new Map());
  const records=updates.get(change.tableId);
  if(!records.has(change.recordId))records.set(change.recordId,change.values);
 }
 const valuesOf=ref=>updates.get(ref.tableId)?.get(ref.recordId);
 const form=text.split(/\r?\n/).some(line=>sheetHeading(line)),sections=form?sheetSections(text,{tolerant:true,context}):[];let sectionIndex=0;
 for(const {part,offset}of reviewLineParts(text)){
  const line=part.replace(/[\r\n]+$/,''),trimmed=line.trim(),sourceHeading=sheetHeading(trimmed),heading=sourceHeading&&(sections[sectionIndex++]?.heading??sourceHeading);
  if(!trimmed)continue;
  if(heading){
   echo=null;
   const code=fateHeading.exec(trimmed)?.[1],plan=code&&plans.find(p=>p.code===code);
   if(plan){
    group={title:({heart:'各怀心事',folio:'命途',chapter:'另一条章节线'})[plan.kind]+' · '+plan.name,heading,start:offset,plan,rows:[]};
    groups.push(group);continue;
   }
   const refs=existingRecordCandidates(context,heading);let ref=refs.length===1?refs[0]:null;
   const binding=compiled?.bindings.find(r=>r.heading===heading);if(binding)ref={...binding,...context.references.find(r=>r.tableId===binding.tableId&&r.recordId===binding.recordId)};
   const tableLabel=matrixNewHeading(heading)?.label,template=context.catalog.templates.find(t=>ref?t.id===ref.tableId:t.label===tableLabel);
   if(!ref&&template&&reusesNamedRow(context,template.id)){
    for(const line of sections.find(s=>s.heading===heading)?.lines??[]){
     let parsed;
     try{parsed=matrixInputLine(template,line);}catch{continue;}
     if(!['name','instance_name'].includes(parsed.field.key))continue;
     const matches=context.references.filter(r=>r.tableId===template.id&&r.name===parsed.raw.trim());
     if(matches.length===1)ref=matches[0];
     break;
    }
   }
   if(ref&&!ref.name){const value=valuesOf(ref)??{};ref.name=value.short_code??value.name??value.title??heading;}
   group={title:ref?(ref.formCode?'【'+ref.formCode+'】':'')+template?.label+' · '+ref.name:heading,heading,start:offset,tableId:template?.id,recordId:ref?.recordId,template,rows:[]};groups.push(group);continue;
  }
  if(!group||!form){if(!group||group.form){group={title:'本轮状态变化',rows:[]};groups.push(group);}}
  if(!group.rows.length&&!echo&&sections.find(s=>s.heading===group.heading)?.nameEcho===trimmed){
   echo={start:offset,end:offset+part.length};continue;
  }
  const row={channel,raw:line,start:offset,end:offset+line.length};
  if(echo&&!group.rows.length)row.nameEcho=echo;
  try{
   let spec,record,valueStart,valueEnd;
   const evidence=paragraphEvidence(line);
   if(group.plan){
    const m=fateRow.exec(trimmed),f=m&&group.plan.fill.find(x=>x.n===Number(m[1]));
    if(!f)throw Error('请核对本轮命途行号、内容和正文段号。');
    const first=offset+line.indexOf(trimmed)+m[1].length+1;
    Object.assign(row,{key:'fate'+m[1],label:f.name,type:'TEXT',help:f.hint,value:m[2],valueStart:first,valueEnd:first+m[2].length,evidence:m[3],delta:false,previousState:'unset'});
    group.rows.push(row);continue;
   }
   if(form){
    if(!group.template)throw Error('分组未匹配。修订请填本轮表单编号；旧标题请打开「格式转换与迁移」。');
    const parsed=matrixInputLine(group.template,trimmed);
    spec=state.schema[group.tableId].fields.find(f=>f.key===parsed.field.key);record=state.tables[group.tableId]?.[group.recordId];
    const indent=line.indexOf(trimmed);
    valueStart=indent+parsed.valueStart;valueEnd=indent+parsed.valueEnd;
    row.tableId=group.tableId;row.recordId=group.recordId;
   }else{
    const separator=line.search(/[：:]/);if(separator<0||trimmed.startsWith('@'))throw Error('此行是旧版指令，保留在原始内容中查看；不会自动改写。');
    runtime??=new Runtime(state); // Only imperative edits need a private mutable copy.
    const address=line.slice(0,separator).trim(),[tableId,recordId,key,path]=runtime.resolve(address);if(path.length)throw Error('此行修改嵌套内容，保留原始指令。');
    spec=runtime.spec(tableId,key);record=runtime.record(tableId,recordId);row.tableId=tableId;row.recordId=recordId;row.recordName=record.values.name??record.values.title??'已有记录';
    valueStart=separator+1;while(/\s/.test(line[valueStart]??'')&&valueStart<line.length)valueStart++;
    valueEnd=evidence?.index??line.length;
   }
   Object.assign(row,{key:spec.key,label:spec.label??spec.key,type:spec.type,options:spec.enum??spec.options,minimum:spec.minimum,maximum:spec.maximum,previous:record?.values[spec.key],previousState:record?.states[spec.key]??'unset',value:line.slice(valueStart,valueEnd),valueStart:offset+valueStart,valueEnd:offset+valueEnd,evidence:evidence?.[1]??'',delta:!form});
   const updated=valuesOf(row);
   if(form&&updated&&Object.hasOwn(updated,spec.key))row.proposed=updated[spec.key];
   const canonicalName=updated?.name;if(spec.key==='name'&&canonicalName&&canonicalName!==row.value)row.help='已识别为已有对象“'+canonicalName+'”，本轮更新原记录并沿用正式名称。';
   row.hidden=identityFieldHidden(row.tableId,spec.key);if(row.tableId==='T_DYN_EVENTS'&&spec.key==='short_code')row.label='事件编号';
   if(spec.ref&&row.previous!=null){const display=id=>{const r=state.tables[spec.ref]?.[id]?.values;if(!r)return '关联记录待核对';if(spec.ref==='M_QUANTITIES'){const u=state.tables.M_UNITS?.[r.unit_ref]?.values;return r.quantity_mode==='exact'?String(r.value)+' '+(u?.label??'单位待核对'):r.narrative??'尚未填写';}return recordIdentityLabel(state,spec.ref,id)??r.original_text??r.narrative??'已有关联明细';};row.previousDisplay=(Array.isArray(row.previous)?row.previous:[row.previous]).map(display).join('；');}
   if(['T_STATIC_PLACES','T_STATIC_ORGANIZATIONS','T_STATIC_ITEMS_SKILLS','T_CHAR_DOSSIER','T_SYS_ENTITIES'].includes(spec.ref))row.help='填写名称即可：已有档案自动引用，首次出现自动建立最小档案；其余资料按后续信息补充。';
   if(spec.key==='exact_dialogues')row.help=turnDialogueHint;
   if(spec.key==='current_thought')row.help=turnThoughtHint;
   if(spec.ref==='M_WORLD_TIME')row.help='可填写时间名称或模糊时间，如当晚、次日清晨；来源前缀统一“描述：”。仅保存描述，不推算历法或到期时间。已有精确时间请引用原记录，未知填“?”。';
   if(spec.ref==='M_QUANTITIES')row.help='可填 18岁、2小时、3米，或数值：3；单位：米。常见单位自动登记；自定义单位可在本轮单位定义中补充，不自动推算换算率。';
   if(!form){runtime.micro(line);row.proposed=runtime.get([row.tableId,row.recordId,row.key,[]]);}
  }catch(error){
   row.error=error.message;
   if(form&&channel==='cells'){
    const clock=sceneClockRow(state,group,line);
    if(clock)row.sceneClock=clock;
   }
  }
  group.rows.push(row);
 }
 for(const group of groups){delete group.template;delete group.plan;}
 return {text,groups};
}
export function editReviewDocument(document,changes){
 const edited=[];
 const isOmitted=row=>row.sceneClock&&row.channel==='cells'&&changes['omit:'+row.start]===true;
 for(const [index,group] of document.groups.entries()){
  const empty=group.rows.length>0&&group.rows.every(isOmitted);
  if(empty&&matrixNewHeading(group.heading)&&document.groups.slice(index+1).some(g=>g.tableId===group.tableId&&matrixNewHeading(g.heading))){
   throw Error('移除整组会改变后续场景编号，请在原始表单中核对。');
  }
  for(const row of group.rows){
   if(isOmitted(row))edited.push({...row,removeFrom:empty&&row===group.rows[0]?group.start:row.start});
   else if(Object.hasOwn(changes,row.start)||Object.hasOwn(changes,'evidence:'+row.start))edited.push(row);
  }
 }
 edited.sort((a,b)=>b.start-a.start);
 let text=document.text;
 for(const row of edited){
  if(row.removeFrom!==undefined){
   if(text.slice(row.start,row.end)!==row.raw)throw Error('表单已变化，请重新展开字段。');
   const newline=/^(?:\r\n|\n|\r)/.exec(text.slice(row.end));
   text=text.slice(0,row.removeFrom)+text.slice(row.end+(newline?.[0].length??0));
   continue;
  }
  if(row.error||!Number.isInteger(row.start))throw Error('此行不能通过字段编辑器改写。');
  if(Object.hasOwn(changes,row.start)){
   if(!Number.isInteger(row.valueStart))throw Error('此行不能通过字段编辑器改写。');
   const value=String(changes[row.start]);if(/[\r\n]/.test(value))throw Error('字段内容请保持一行；分段使用原表单约定。');
   text=text.slice(0,row.valueStart)+value+text.slice(row.valueEnd);
  }
  if(Object.hasOwn(changes,'evidence:'+row.start)){
   const lineEnd=text.indexOf('\n',row.start)<0?text.length:text.indexOf('\n',row.start),line=text.slice(row.start,lineEnd),current=paragraphEvidence(line),raw=String(changes['evidence:'+row.start]).trim();
   if(raw&&/[\r\n]/.test(raw))throw Error('正文段号依据请保持一行。');
   const atoms=raw.replace(/[;；，、,]/g,' ').trim().split(/\s+/).filter(Boolean).map(atom=>{
    const match=/^P?(\d+)(?:[.．]{2}P?(\d+))?$/i.exec(atom);if(!match)throw Error('正文段号依据请填写 P29 或 P29..P31。');
    return 'P'+match[1]+(match[2]?'..P'+match[2]:'');
   });
   const replacement=atoms.length?' | '+atoms.join('、'):'';
   text=current?text.slice(0,row.start+current.index)+replacement+text.slice(row.start+current.index+current[0].length):raw?text.slice(0,lineEnd).trimEnd()+replacement+text.slice(lineEnd):text;
  }
  if(row.nameEcho&&Object.hasOwn(changes,row.start))text=text.slice(0,row.nameEcho.start)+text.slice(row.nameEcho.end);
 }
 return text;
}

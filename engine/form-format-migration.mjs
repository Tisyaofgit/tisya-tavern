// Only user-initiated conversion commands call this module. Names are matched
// against the selected turn's snapshot; present-day names cannot rebind history.
import {REPLY_FORM_OWNERSHIP_VERSION,replyFormOwner} from './reply-form-ownership.mjs';
import {prepareMatrixSheets,sheetHeading,matrixNewHeading} from '../tables/foundation/engine.js';
import {registerFormNumber,formNumberIndex} from './form-record-codes.mjs';
import {isFieldHistoryRecord} from './field-history.mjs';
import {eventCodes,nextEventNumber} from './record-identity.mjs';
import {Runtime} from './runtime.mjs';
import {matrixFieldVisible} from './prompt-boundary.mjs';
import {digest,fail} from './common.mjs';

export function numberUnindexedForms(state){
 let count=0;
 const events=state.tables.T_DYN_EVENTS??{},codes=eventCodes(state);
 let next=nextEventNumber(codes);
 for(const [id,row] of Object.entries(events)){
  if(codes.has(id))continue;
  row.values.short_code=String(next++).padStart(2,'0');row.states.short_code='derived';count++;
 }
 for(const table of Object.keys(state.tables).sort())for(const id of Object.keys(state.tables[table])){
  if(state.tables[table][id].metadata?.phone_projection||isFieldHistoryRecord(table,state.tables[table][id]))continue;
  const key='$'+id;
  if(formNumberIndex(state)['$'+table]?.rows[key])continue;
  registerFormNumber(state,table,id);
  if(formNumberIndex(state)['$'+table]?.rows[key])count++;
 }
 return count;
}
function projection(state){
 return {...state,tables:{...state.tables,T_DYN_EVENTS:structuredClone(state.tables.T_DYN_EVENTS??{})},runtime:{...state.runtime,form_numbers:structuredClone(formNumberIndex(state))}};
}
export function previewNumberCount(state){
 return numberUnindexedForms(projection(state));
}
// Legacy relation headings vary in whitespace and arrow width. Match the
// ordered, visible endpoints only. Never reorder or fuzzy-match personal names.
function sameTitle(table,a,b){
 if(a===b)return true;
 if(table!=='T_DYN_RELATIONS_PACTS'||!a||!b)return false;
 const ends=text=>text.split(/\s*(?:→|->|－＞)\s*/u).map(x=>x.trim());
 const left=ends(a),right=ends(b);
 return left.length===2&&right.length===2&&left.every((name,i)=>name&&name===right[i]);
}
export function previewFormMigration(current,before,input){
 const projected=projection(current);
 const newNumbers=numberUnindexedForms(projected);
 const state=projection(before);state.runtime.form_numbers=projected.runtime.form_numbers;
 for(const [id,row] of Object.entries(state.tables.T_DYN_EVENTS)){
  const code=projected.tables.T_DYN_EVENTS[id]?.values.short_code;
  if(code)row.values.short_code=code;
 }
 const form=prepareMatrixSheets({state},{task:'main',mode:'revise',operationId:'manual-migration'}),refs=form.references;
 const issues=[],changes=[];
 const headings={matched:0,unresolved:0};
 const templates=new Map(form.catalog.templates.map(t=>[t.formId,t]));
 // Only in explicit migration. Do not let a copied catalog caption send
 // every numbered field through the legacy command converter.
 function reviewCaption(channel,line,lineNumber){
  const match=/^([ \t]*)((?:【[^】]+】|［[^］]+］|\[[^\]]+\]))[ \t　]*(\S.*)$/u.exec(line);
  if(!match)return null;
  const code=sheetHeading(match[2]);
  if(!code||!/^[a-z]+(?:[0-9]+|[／/][0-9０-９]+)?$/i.test(code))return null;
  const entry=matrixNewHeading(code),id=entry?.label??code;
  let template=templates.get(id);
  if(!template&&!entry&&/[0-9]$/.test(code)){
   const visible=refs.filter(r=>r.formCode===code);
   if(visible.length===1)template=form.catalog.templates.find(t=>t.id===visible[0].tableId);
  }
  const location=(channel==='cells'?'状态表单':'记忆归档')+' 第 '+lineNumber+' 行 '+match[2];
  if(!template||replyFormOwner(state,template.id)!==channel||match[3].trim()!==template.label){
   headings.unresolved++;
   issues.push(location+' 的编号、表名或标题内容需要核对，已保留整行。');
   return line;
  }
  headings.matched++;
  changes.push(location+' '+template.label+' → 【'+code+'】');
  return match[1]+'【'+code+'】';
 }
 function convert(channel){
  const source=input[channel]??'';
  const lines=source.split(/(\r\n|\n|\r)/);
  // Explicit preview only. A numbered short ID is not a record code.
  // A suffix is removable only when this template occurs exactly once.
  const occurrences=new Map(),numbered=new Map();
  for(let i=0;i<lines.length;i+=2){
   const match=/^[ \t]*(【[^】]+】|［[^］]+］|\[[^\]]+\])/u.exec(lines[i]);
   if(!match)continue;
   const code=sheetHeading(match[1]),entry=matrixNewHeading(code??'');
   if(!code)continue;
   const id=entry?.label??code;
   const template=templates.get(id.toLowerCase())??(entry&&form.catalog.templates.find(t=>t.label===id));
   if(template)occurrences.set(template.id,(occurrences.get(template.id)??0)+1);
   if(entry&&/^[a-z]+[0-9]*$/iu.test(id))numbered.set(i,{code,entry,template});
  }
  let grouped=false;
  for(let i=0;i<lines.length;i+=2){
   if(numbered.has(i)){
    grouped=true;
    const {code,entry,template}=numbered.get(i);
    const location=(channel==='cells'?'状态表单':'记忆归档')+' 第 '+(i/2+1)+' 行 【'+code+'】';
    const bare=lines[i].trim();
    if(!template||template.formId!==entry.label||replyFormOwner(state,template.id)!==channel||
       entry.number!=='1'||occurrences.get(template.id)!==1||!['【'+code+'】','［'+code+'］','['+code+']'].includes(bare)){
     headings.unresolved++;
     issues.push(location+' 无法确定唯一新增组，已保留整行。请核对表号、分组和所属区块。');
     continue;
    }
    const to='【'+template.formId+'】';
    changes.push(location+' → '+to+'（新增组去掉多写的序号）');
    lines[i]=lines[i].replace(bare,to);headings.matched++;
    continue;
   }
   if(sheetHeading(lines[i])){grouped=true;continue;}
   const reviewed=reviewCaption(channel,lines[i],i/2+1);
   if(reviewed!==null){grouped=true;lines[i]=reviewed;}
  }
  if(channel==='archive'&&source.trim()&&!grouped)issues.push('存在旧指令行，请先将业务字段整理为分组表单。');
  if(channel==='cells'&&source.trim()&&!grouped){
   const groups=new Map(),runtime=new Runtime(state);
   for(const [i,line] of source.split(/\r?\n/).entries()){
    if(!line.trim())continue;
    try{
     const m=/^([^:@]+?):\s*([=+-])\s*(.*?)\s*(\|\s*P[0-9][0-9P.,、，；; ]*)?$/u.exec(line.trim());
     if(!m)throw Error('需要人工核对的指令');
     const [table,id,key,path]=runtime.resolve(m[1].trim()),schema=state.schema[table]?.fields.find(f=>f.key===key);
     const ref=refs.find(r=>r.tableId===table&&r.recordId===id),field=form.catalog.templates.find(t=>t.id===table)?.fields.find(f=>f.key===key);
     if(!ref?.formCode||!field||path.length||!matrixFieldVisible(schema,state.tables[table][id],form.scope,table,state,id))throw Error('未找到可填写的目标');
     const isNumber=['INTEGER','NUMBER','DECIMAL'].includes(schema.type);
     if(!isNumber&&!['TEXT','LONG_TEXT','ENUM'].includes(schema.type))throw Error('此字段需要在表单内核对');
     const group=groups.get(ref.formCode)??new Map();groups.set(ref.formCode,group);
     if(group.has(key))throw Error('同一字段含多次写入，请核对最终值');
     let value=m[3];
     if(m[2]!=='='){
      const previous=state.tables[table][id].values[key],delta=Number(value);
      if(!isNumber||!Number.isSafeInteger(previous)||!/^\d+$/.test(value)||!Number.isSafeInteger(delta))throw Error('增减值或前置数值无法精确转换');
      const next=previous+(m[2]==='+'?delta:-delta);if(!Number.isSafeInteger(next))throw Error('超出精确数值范围');value=String(next);
     }
     if(!value||schema.type==='ENUM'&&!(schema.enum??schema.options??[]).map(String).includes(value))throw Error('缺少值或超出注册选项');
     group.set(key,field.row+'：'+value+(m[4]?' '+m[4]:''));
    }catch(error){issues.push(channel+' 第 '+(i+1)+' 行：'+error.message);}
   }
   if(issues.length)return source;
   const converted=[...groups].map(([code,fields])=>'【'+code+'】\n'+[...fields.values()].join('\n')).join('\n');
   if(converted)changes.push('cells · '+groups.size+' 组旧指令已按前置状态换算为绝对字段值');
   return converted||source;
  }
  return lines.map(line=>{
   const heading=sheetHeading(line);
   if(!heading||matrixNewHeading(heading)||form.catalog.templates.some(t=>t.formId===heading.toLowerCase()))return line;
   const numbered=refs.filter(r=>r.formCode===heading);
   if(numbered.length){
    if(numbered.length>1)issues.push(channel+' · '+heading+'（'+numbered.length+' 个编号候选）');
    return line;
   }
   const split=/^(.+?)[／/](?:已有[：:]\s*)?(.+)$/.exec(heading);
   const matches=refs.filter(r=>{
    if(!r.formCode)return false;
    if(r.tableId==='T_DYN_RELATIONS_PACTS'&&split&&state.schema[r.tableId].label===split[1]){
     return sameTitle(r.tableId,r.name,split[2])||r.display===heading;
    }
    return r.display===heading||r.legacyDisplay===heading||split&&state.schema[r.tableId].label===split[1]&&[r.name,r.legacyName].includes(split[2]);
   });
   if(matches.length!==1){issues.push(channel+' · '+heading+'（'+matches.length+' 个候选）');return line;}
   const to='【'+matches[0].formCode+'】';changes.push(channel+' · '+heading+' → '+to);return to;
  }).join('');
 }
 const cells=convert('cells'),archive=convert('archive');
 const signature=digest([input.uid,input.sourceHash,input.cells,input.archive,projected.runtime.form_numbers,cells,archive,issues]);
 return {newNumbers,changes,issues,cells,archive,signature,headings};
}
export function applyFormMigration(bundle,before,input){
 const result=previewFormMigration(bundle.state,before,input);
 const numbersOnly=input.migrationMode==='numbers'&&result.newNumbers>0;
 const partial=input.migrationMode==='matched'&&result.changes.length>0;
 if(result.signature!==input.signature||result.issues.length&&!numbersOnly&&!partial)fail('FORM_MIGRATION_CONFLICT','迁移预览已变化或标题尚有歧义，请重新检查。');
 numberUnindexedForms(bundle.state);
 if(numbersOnly)return {...result,changes:[],cells:input.cells,archive:input.archive};
 return result;
}

// Export a new checkpoint from the caller's file. A matching native chat
// becomes its baseline on import. The source backup keeps its full journal.
export function convertArchiveCheckpoint(source){
 const current=source?.state??source;
 if(!current?.schema||!current.tables||!current.runtime)fail('FORM_MIGRATION_SOURCE','请选择包含 Matrix 表单的完整存档或状态文件。');
 const state=structuredClone(current),newNumbers=numberUnindexedForms(state);
 const pending=(state.runtime.archive_queue??[]).filter(batch=>!['formal','blocked'].includes(batch.status));
 const blocked=pending.filter(batch=>batch.plan?.ownership_version!==REPLY_FORM_OWNERSHIP_VERSION);
 for(const batch of blocked){
  batch.status='blocked';batch.error={code:'ARCHIVE_VERSION',message:'旧版待归档内容保存在原始回复，可在核对工具中单独转换。'};
 }
 const metadata=source.state?{...source}:{};
 delete metadata.state;delete metadata.journal;delete metadata.manual_edits;
 return {bundle:{...structuredClone(metadata),state},
  newNumbers,blocked:blocked.length,history:source.journal?.entries?.length??0};
}

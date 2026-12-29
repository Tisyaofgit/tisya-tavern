import {quoteValue} from '../../engine/paragraph-quotes.mjs';
import {formTableIds,formNumberIndex,recordFormCode} from '../../engine/form-record-codes.mjs';
import {characterDossierId,characterEntityForDossier,characterOrigin,characterOriginChanges,characterOriginValues,characterProjection} from '../../engine/character-identity.mjs';
import {FORM_OWNERSHIP_CONTRACT} from '../../engine/form-semantics.mjs';
import {stripParagraphEvidence} from '../../engine/paragraph-evidence.mjs';
import {OBJECT_IDENTITY_FIELDS,OBJECT_IDENTITY_OPTIONAL_FIELDS,OBJECT_IDENTITY_TERMINAL_VALUES,namedIdentityTable,normalizeIdentityName,identityAliases} from '../../engine/object-identity.mjs';
import {eventCodes,recordIdentityLabel,identityFieldHidden} from '../../engine/record-identity.mjs';
import {commonUnit,unitFormInstructions} from './common-units.js';
import {parseQuantityNumber,parseQuantityShorthand} from './quantity-input.js';
import {addRegisteredUnits,enumReference,FORM_FORMAT_CONTRACT,MAIN_ENUM_REVIEW,formVocabulary,formVocabularyParts,formVocabularyText,formWriteSyntax,unitReference} from './form-vocabulary.js';
import {phoneFormReference,phoneFormReferenceCandidates,PHONE_FORM_LIST_REFERENCES,normalizePhoneFormValue} from '../../engine/phone-form-contract.mjs';
import {programOwnedTable,creationFieldAllowed,compactCreationSchema,matrixRecordVisible,matrixFieldVisible,modelFieldAllowed,modelTableAllowed,modelWriteFieldAllowed} from '../../engine/prompt-boundary.mjs';
import {replyFormOwner} from '../../engine/reply-form-ownership.mjs';
import {characterSubject} from '../../engine/character-knowledge.mjs';
import {Runtime} from '../../engine/runtime.mjs';
import {narrativeFormContract,dialogueFieldHint,unattributedDialogue,turnNarrativeContract,turnDialogueHint,turnThoughtHint} from './narrative-contract.js';
import {clone,digest,fail,decode,stableId} from '../../engine/common.mjs';
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const fieldRow=(template,field)=>field.row??template.fields.indexOf(field)+1;
const escapeRegExp=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const formBullet=/^(?:[-+*•]\s+)(?=[0-9０-９])/u;
const asciiFormDigits=text=>text.replace(/[０-９]/g,digit=>String(digit.charCodeAt(0)-0xff10));
export function normalizeSheetLine(line){
 const text=line.trim().replace(formBullet,'').replace(/^[0-9０-９]+/u,asciiFormDigits).replace(/^(\d+)[.．、](?=\s)/u,'$1 ');
 return text.replace(/^(\d+\s*)[{｛]([\s\S]*)[}｝]$/u,'$1{$2}');
}
export function sheetHeading(line){
 const text=stripParagraphEvidence(line).trim().replace(/^(?:\*\*|__)|(?:\*\*|__)$/g,'');
 const match=/^【([^】]+)】$|^［([^］]+)］$|^\[([^\]]+)\]$/u.exec(text);
 return match?.slice(1).find(Boolean)?.trim()??null;
}
export function matrixNewHeading(heading){
 const match=/^(.+?)[ \t]*[／/][ \t]*([0-9０-９]+)$/u.exec(heading);
 if(!match)return null;
 const number=asciiFormDigits(match[2]);
 return /^[1-9]\d*$/.test(number)?{label:match[1],number}:null;
}
// A short table selector refers to a local group, never to a persisted ID.
// Older numbered references and explicit record codes keep their own grammar.
function localSelector(context,raw){
 const text=sheetHeading(raw);
 if(!text)return null;
 const group=matrixNewHeading(text);
 const template=context.catalog.templates.find(t=>t.formId===(group?.label??text).toLowerCase());
 return template?{template,number:group?.number,heading:template.label+'／'+(group?.number??'1')}:null;
}
function formSelector(raw){
 const heading=sheetHeading(raw);
 return heading&&(matrixNewHeading(heading)||/^[a-z]+[0-9]+$/i.test(heading))?heading:null;
}
function compactLabel(body,field){
 if(!field)return '';
 const match=new RegExp('^'+escapeRegExp(field.label)+'(?:（[^）]*）|\\([^)]*\\))?\\s*[：:]\\s*').exec(body);
 return match?.[0]??'';
}
function explicitLabel(body){
 const label=/^([^：:]+)[：:]/.exec(body)?.[1].trimEnd();
 return label?.replace(/(?:（[^）]*）|\([^)]*\))$/,'').trimEnd();
}
export function compactFieldValue(body,field,fields=[]){
 const prefix=compactLabel(body,field);if(prefix)return {raw:body.slice(prefix.length),conflict:false};
 const label=explicitLabel(body),type=String(field?.type??field?.definition?.type??'').toUpperCase(),structured=field?.formStructured===true||['JSON','ARRAY','OBJECT'].includes(type);
 // Structured values may legitimately begin with another field's name, e.g.
 // 列表：0.内容=甲. Only scalar rows use a leading label as a conflict signal.
 return {raw:body,conflict:!structured&&fields.some(candidate=>candidate.label===label)};
}
export function matrixInputLine(template,line,{stripEvidence=true,multipleEvidence=true}={}){
 const trimmed=line.trim(),bullet=formBullet.exec(trimmed)?.[0].length??0;
 const text=normalizeSheetLine(stripEvidence?stripParagraphEvidence(trimmed,multipleEvidence):trimmed);
 const parsed=sheetLine(text);
 const current=template.fields.find(field=>fieldRow(template,field)===parsed.row);
 const bodyStart=parsed.valueStart??(/^(?:\d+\s*[：:]\s*|\d+\s+)/.exec(text)[0].length);
 let field=current,valueStart=bodyStart;
 if(parsed.compact){
  // Models often retain the visible label inside braces. Accept that label
  // only when it agrees with the schema coordinate; never store it as data.
  const compact=compactFieldValue(parsed.body,current,template.fields);
  const conflict=compact.conflict||template.unavailableLabels?.includes(explicitLabel(parsed.body));
  check(!conflict,'字段行号或名称未开放：'+template.label+'/'+parsed.row);
  valueStart+=parsed.body.length-compact.raw.length;
 }else{
  const labelMatches=field=>field&&parsed.body.startsWith(field.label)&&
   (!parsed.body.slice(field.label.length)||/^[\s：:]/.test(parsed.body.slice(field.label.length)));
  // Older labeled replies used positions within the visible field list.
  const legacy=template.fields[parsed.row-1];
  const labeled=[current,legacy,...template.fields].find(labelMatches);
  if(labeled){
   const suffix=parsed.body.slice(labeled.label.length);
   valueStart+=labeled.label.length+/^\s*(?:[：:]\s*)?/.exec(suffix)[0].length;
   field=labeled;
  }else{
   // A bare value uses the schema coordinate. An explicit conflicting
   // registered label still signals a mismatched field.
   const explicitLabel=/^([^：:]+)[：:]/.exec(parsed.body)?.[1].trimEnd();
   const conflict=template.fields.some(field=>field.label===explicitLabel)||
    template.unavailableLabels?.includes(explicitLabel);
   check(!conflict,'字段行号或名称未开放：'+template.label+'/'+parsed.row);
  }
 }
 check(field,'字段行号未开放：'+template.label+'/'+parsed.row);
 const valueEnd=parsed.valueEnd??text.length,value=text.slice(valueStart,valueEnd),raw=value==='？'?'?':value;
 if(field.formPlaceholder&&field.formPlaceholder!==field.label&&raw===field.formPlaceholder){const error=Error('字段值仍是填写说明，请替换为实际值：'+template.label+'／'+field.label);error.formLocation={tableId:template.id,field:field.key,label:field.label,rawValue:raw};throw error;}
 if(['所属世界','所属主体'].includes(field.label)&&/^@F\.(?:WORLD|OWNER)$/.test(raw))fail('FORM_ALIAS_LEAK','公共字段别名只能用于阅读模板，回答必须填写实际名称',{tableId:template.id,field:field.key,label:field.label,rawValue:raw});
 return {field,raw,valueStart:valueStart+bullet,valueEnd:valueEnd+bullet};
}
const permitsIdentityReuse=task=>['main','historyImport','templateInit'].includes(task);
// A state description, remaining duration or source of the latest change
// can change on every turn. Resolve the state before decoding those fields.
const stateOwners=Object.freeze({
 T_DYN_CONDITIONS:'entity_ref',T_DYN_ENTITY_STATE:'entity_id',
 T_DYN_ENTITY_GAUGES:'entity_id',T_DYN_GLOBAL_GAUGES:'scope_ref'
});
function usesStateName(context,row){
 return (context.task==='main')&&
  context.mode==='revise'&&row.name&&Object.hasOwn(stateOwners,row.tableId);
}
function normalizedExistingHeading(heading){
 const alternate=/^(.+?)[ \t]*[／/][ \t]*已有[：:][ \t]*(.+?)[ \t]*(?:〔([0-9０-９]+)〕|\[([0-9０-９]+)\]|［([0-9０-９]+)］|\(([0-9０-９]+)\)|（([0-9０-９]+)）)$/u.exec(heading);
 // The registered name stays literal. Only the protocol separators and the
 // enclosing ordinal brackets can vary, and all matches still count.
 return alternate?alternate[1]+'／已有：'+alternate[2]+'〔'+asciiFormDigits(alternate.slice(3).find(Boolean))+'〕':null;
}
export function existingRecordCandidates(context,heading){
 if(context.formNumbers){
  const qualified=/^(.+?)[ \t]*[／/][ \t]*([a-z]+[0-9０-９]+)$/iu.exec(heading);
  if(!qualified)return context.references.filter(r=>r.formCode&&r.formCode===heading);
  const code=asciiFormDigits(qualified[2]);
  return context.references.filter(r=>r.formCode===code&&context.schemas[r.tableId]?.label===qualified[1]);
 }
 const labels=new Map(context.catalog.templates.map(t=>[t.id,t.label])),normalized=normalizedExistingHeading(heading)??heading;
 const matches=context.references.filter(r=>r.display===normalized||
  permitsIdentityReuse(context.task)&&['／','/'].some(separator=>heading===labels.get(r.tableId)+separator+r.name));
 return [...new Map(matches.map(r=>[r.tableId+'#'+r.recordId,r])).values()];
}
const ambiguousExistingHeading=heading=>'已有记录标题有歧义，无法确定修订对象：'+heading;
function check(ok,message){if(!ok)fail('MATRIX_CREATION',message);}
// Shared reviewable workbook. This module never writes a canonical store.
export function normalizeSheetText(text){
 const input=text.replace(/^\uFEFF/,'').trim(),fence=/^```(?:text|txt)?\s*\n([\s\S]*)\n```$/i.exec(input),unwrapped=fence?fence[1]:input;
 // A compact field may be followed immediately by the next group heading.
 // Treat that heading as structure without changing the field's actual value.
 return unwrapped.replace(/([}｝])(?=【[^】]+】)/g,'$1\n');
}
// Give every repeated bare table heading a local coordinate before validation,
// grouping, evidence indexing or partial retries. Preserve the source text.
export function sheetSections(text,{tolerant=false,context}={}){
 if(typeof text!=='string'||!text.trim()){if(tolerant)return [];throw Error('没有可读取的表单内容');}
 const sections=[],seen=new Set(),counts=new Map();let current;
 const ids=new Map(context?.catalog.templates.filter(t=>t.formId).map(t=>[t.formId,t.label]));
 for(const raw of normalizeSheetText(text).split(/\r?\n/)){
  const line=raw.trim();if(!line)continue;const original=sheetHeading(line),label=ids.get(original?.toLowerCase());
  let heading=original;
  if(label){
   const number=(counts.get(label)??0)+1;counts.set(label,number);
   heading=label+'／'+number;
  }
  if(heading){if(seen.has(heading)&&!tolerant)throw Error('分组重复：'+heading);seen.add(heading);current={heading,lines:[],...(label?{sourceHeading:original}:{})};
   const title=stripParagraphEvidence(line);
   if(title!==line)current.ordinalEvidence=line.slice(title.length);
   sections.push(current);}
  else {if(!current){if(!tolerant)throw Error('结果须从分组标题开始');current={heading:'未分组内容',lines:[]};sections.push(current);}current.lines.push(line);}
 }
 // A named echo is redundant only immediately before the same dossier's explicit name.
 // Retain any paragraph suffix as group evidence. Never discard another field.
 for(const section of sections){
  const first=section.lines[0]??'',bare=stripParagraphEvidence(first);
  const ordinal=/^(?:序号|行号)\s*[:：]\s*([0-9０-９]+)$/.exec(bare);
  const group=matrixNewHeading(section.heading);
  const name=group?.label==='人物原点档案'&&/^序号\s*[:：]\s*([^\d０-９\s：:|｜【】][^：:|｜【】]*)$/u.exec(first);
  if(name&&stripParagraphEvidence(section.lines[1]??'').match(/^[3３]\s*[:：]\s*(.+)$/u)?.[1]===name[1]){
   section.nameEcho=section.lines.shift();
  }else if(ordinal&&section.lines.length>1&&group?.number===asciiFormDigits(ordinal[1])){
   section.lines.shift();
   if(first!==bare)section.ordinalEvidence=[section.ordinalEvidence,first.slice(bare.length)].filter(Boolean).join(' ');
  }
 }
 return sections;
}
export function sheetLine(line){
 const text=normalizeSheetLine(line),braced=/^(\d+\s*\{)([\s\S]*)\}$/.exec(stripParagraphEvidence(text));
 if(braced)return {row:Number.parseInt(braced[1],10),body:braced[2],compact:true,valueStart:braced[1].length,valueEnd:braced[1].length+braced[2].length};
 const compact=/^(\d+)\s*[：:]\s*([\s\S]*)$/.exec(line.trim());if(compact)return {row:Number(compact[1]),body:compact[2],compact:true};const match=/^(\d+)\s+(.+)$/.exec(line.trim());if(!match)throw Error('无法识别字段行：'+line);return {row:Number(match[1]),body:match[2],compact:false};}
export function sheetFieldText(line,cells){
 const parsed=sheetLine(line),cell=cells.find(c=>c.row===parsed.row);check(cell,'行号未开放：'+parsed.row);
 if(parsed.compact){const compact=compactFieldValue(parsed.body,cell,cells);check(!compact.conflict,'字段行号或名称未开放：'+parsed.row);const raw=compact.raw;check(!cell.formPlaceholder||cell.formPlaceholder===cell.label||raw!==cell.formPlaceholder,'字段值仍是填写说明，请替换为实际值：'+cell.label);return {row:parsed.row,cell,raw};}
 check(parsed.body.startsWith(cell.label),'字段名被修改：'+parsed.row);
 let raw=parsed.body.slice(cell.label.length);check(!raw||/^[\s：:]/.test(raw),'字段名被修改：'+parsed.row);raw=raw.trimStart();if(/^[：:]/.test(raw))raw=raw.slice(1).trimStart();return {row:parsed.row,cell,raw};
}
// Reference reachability is derived from registered field types and the same
// tisya-field-label parser, including rows that are still invalid for other reasons.
// It authorizes only dependencies of a repair target, never unrelated output.
export function matrixSheetReferenceGraph(context,text){
 const rows=sheetSections(text,{tolerant:true,context}).map(section=>{
  const candidates=existingRecordCandidates(context,section.heading),existing=candidates.length===1?candidates[0]:undefined,label=matrixNewHeading(section.heading)?.label,template=context.catalog.templates.find(t=>existing?t.id===existing.tableId:t.label===label),raw={},diagnostics=candidates.length>1?[ambiguousExistingHeading(section.heading)]:[];
  if(template)for(const line of section.lines)try{
   const parsed=matrixInputLine(template,line,{stripEvidence:context.task==='main'});
   if(parsed.raw)raw[parsed.field.key]=parsed.raw;
  }catch(error){diagnostics.push(error.message);}
  return {heading:section.heading,tableId:template?.id??null,name:raw.name??raw.label??raw.title??raw.instance_name??existing?.name??'',raw,diagnostics,dependencies:[]};
 });
 const table=raw=>context.catalog.templates.find(t=>t.id===raw||t.label===raw)?.id??raw;
 for(const row of rows){const dependencies=new Set();for(const [key,raw]of Object.entries(row.raw)){
  const spec=context.schemas[row.tableId]?.fields.find(f=>f.key===key);if(!spec)continue;
  let targets=phoneFormReference(row.tableId,key)??PHONE_FORM_LIST_REFERENCES[row.tableId]?.[key],tokens=[];
  if(spec.type==='CHILD_REF'&&spec.ref==='M_LIST_VALUES')tokens=raw.split(/[；;]/).map(token=>/^(?:关联|条目)[：:]\s*(.*)$/.exec(token.trim())?.[1]).filter(Boolean);
  else if(targets||['REF','CHILD_REF','REF_LIST','ROW_REF'].includes(spec.type)||/^(?:target|source|output)_row_uuid$/.test(key)){
   targets??=spec.ref?.startsWith('@')?table(row.raw[spec.ref.slice(1)]):spec.ref;
   if(/^(?:target|source|output)_row_uuid$/.test(key))targets=table(row.raw[key.replace(/_row_uuid$/,'_table')])??targets;
   tokens=(spec.type==='REF_LIST'||spec.type==='CHILD_REF'||PHONE_FORM_LIST_REFERENCES[row.tableId]?.[key]?raw.split(/[；;]/):[raw]).map(token=>token.trim());
  }
  for(const token of tokens){
   const selector=localSelector(context,token)?.heading??(context.formNumbers?formSelector(token):null);
   for(const candidate of rows)if((candidate.heading===token||candidate.heading===selector||candidate.name&&candidate.name===token)&&(!targets||(Array.isArray(targets)?targets:[targets]).some(target=>target===candidate.tableId||target==='T_SYS_ENTITIES'&&candidate.tableId==='T_CHAR_DOSSIER')))dependencies.add(candidate.heading);
  }
 }row.dependencies=[...dependencies];}
 return rows.map(({raw,...row})=>row);
}
export function createSheetEngine(catalog, validateValue) {
 const clone=x=>structuredClone(x),own=(o,k)=>Object.hasOwn(o,k),check=(ok,m)=>{if(!ok)throw Error(m);};
 const bad=new Set(['__proto__','prototype','constructor']);
 const templates=new Map(catalog.templates.map(t=>[t.id,t]));
 let state={format:'tisya.foundation-workbook/1',catalogVersion:catalog.version,records:[],revision:0},serial=0;
 const pending=new Map();
 const at=(o,path)=>path.reduce((v,k)=>v&&own(v,k)?v[k]:undefined,o);
 const put=(o,path,value)=>{let p=o;for(const key of path.slice(0,-1)){check(!bad.has(key),'字段路径无效');p=p[key]??={};}const key=path.at(-1);check(!bad.has(key),'字段路径无效');if(value===undefined)delete p[key];else p[key]=clone(value);};
 const template=id=>{const t=templates.get(id);check(t,'表单不存在');return t;};
 const record=id=>{const r=state.records.find(r=>r.id===id);check(r,'档案不存在');return r;};
 const field=(t,key)=>{const f=t.fields.find(f=>f.key===key);check(f,'未开放字段：'+key);return f;};
 function validate(v,def,refs){
  check(validateValue(v,def),'值类型或范围不符');
  if(v===null)return;
  if(def.type==='ref')check(refs.has(v),'引用对象不存在或未获授权');
  if(def.type==='refs')for(const id of v)check(refs.has(id),'引用对象不存在或未获授权');
  if(def.type==='array')for(const x of v)validate(x,def.items,refs);
  if(def.type==='map')for(const x of Object.values(v))validate(x,def.items,refs);
  if(def.type==='object'&&def.fields)for(const [k,x]of Object.entries(v))if(def.fields[k])validate(x,def.fields[k],refs);
 }
 const allowedRefs=()=>new Set(state.records.filter(r=>template(r.template).table!=='core-draft').map(r=>r.id));
 function validateRecordValues(values,t,refs){
  check(values&&typeof values==='object'&&!Array.isArray(values),'档案值无效');
  function walk(o,path=[]){for(const [key,v]of Object.entries(o)){check(!bad.has(key),'字段名称无效');const p=[...path,key],f=t.fields.find(f=>JSON.stringify(f.path)===JSON.stringify(p));if(f){validate(v,f.definition,refs);continue;}check(t.fields.some(f=>p.every((k,i)=>f.path[i]===k))&&v&&typeof v==='object'&&!Array.isArray(v),'未登记字段：'+p.join('.'));walk(v,p);}}
  walk(values);
 }
 const refsFor=ids=>state.records.filter(r=>ids.has(r.id)).map(r=>({值:r.id,名称:at(r.values,['名称'])||r.title}));
 function create(templateId){const t=template(templateId),id='draft-'+(++serial);const r={id,template:templateId,title:t.label+' '+(state.records.filter(r=>r.template===templateId).length+1),revision:0,values:{},manual:[]};state.records.push(r);state.revision++;return clone(r);}
 function edit(id,key,value){const r=record(id),f=field(template(r.template),key);if(value!==undefined){validate(value,f.definition,allowedRefs());if(r.parentId&&f.label==='主体')check(value===r.parentId,'主体必须属于当前人物');}put(r.values,f.path,value);if(!r.manual.includes(key))r.manual.push(key);syncObjects(r);r.revision++;state.revision++;return clone(r);}
 function markdownRequest(id,{keys,source='',referenceIds=[],rules={}}={}){
  const r=record(id),t=template(r.template);check(typeof source==='string','填写依据须为文本');
  const selected=keys??t.fields.filter(f=>at(r.values,f.path)===undefined).map(f=>f.key);check(Array.isArray(selected)&&selected.length&&new Set(selected).size===selected.length,'没有可填写的字段或字段重复');
  const fields=selected.map(key=>field(t,key));for(const f of fields)check(at(r.values,f.path)===undefined,'已填字段受保护：'+f.label);
  const known=allowedRefs();check(referenceIds.every(id=>known.has(id)),'引用对象未获授权');const refs=new Set(referenceIds);
  const types={text:'文字',time:'时间文字',duration:'数值',number:'数值',boolean:'true或false',enum:'单选',texts:'文字列表',ref:'对象编号',refs:'对象编号列表',json:'JSON值',array:'列表',map:'键值对象',object:'对象',type:'类型编号'};
  const shape=d=>({类型:types[d.type]??d.type,...(d.values?{选项:clone(d.values)}:{}),...(d.fields?{字段:Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,shape(v)]))}:{}),...(d.items?{条目:shape(d.items)}:{}),...(d.required?{必填:true}:{}),...(d.min!==undefined?{最小:d.min}:{}),...(d.max!==undefined?{最大:d.max}:{})});
  const hasRef=d=>['ref','refs'].includes(d.type)||Object.values(d.fields??{}).some(hasRef)||(d.items&&hasRef(d.items));
  const encode=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\\','\\\\').replaceAll('|','\\|').replaceAll('\n','<br>');
  const cells=fields.map(f=>({row:fieldRow(t,f),key:f.key,label:f.label,definition:f.definition,formStructured:f.formStructured}));
  const token='fill-'+(++serial),ticket={record:id,revision:r.revision,workbookRevision:state.revision,keys:selected,refs:[...refs],cells};pending.set(token,ticket);
  const typeRule=f=>{const def=f.definition;let text=types[def.type]??def.type;if(def.values)text+='，可选：'+def.values.join('／');if(def.min!==undefined)text+='，最小'+def.min;if(def.max!==undefined)text+='，最大'+def.max;if(['texts','refs'].includes(def.type))text+='，每项用<br>分行，无条目填[]';if(def.type==='text'&&!def.required)text+='，明确空文本填""';if(['object','array','map'].includes(def.type))text+='，结构：'+JSON.stringify(shape(def));return text;};
  const instructions=['表单：'+t.label,'档案：'+(at(r.values,['名称'])||r.title),'表级要求：根据资料填回下表；保留行号、A列和表头，只填B列。未知格留空，不拿0或否代替未知。只返回填好的表格。','列级要求：A为字段名，不修改；B为内容。文字中的竖线写\\|，换行写<br>，字面<br>写&lt;br&gt;。',...(rules.table?['本表补充：'+rules.table]:[]),...(rules.columns?.B?['B列补充：'+rules.columns.B]:[])];
  for(const type of new Set(cells.map(c=>c.definition.type)))if(rules.types?.[type])instructions.push('类型'+types[type]+'：'+rules.types[type]);
  for(const c of cells){instructions.push('B'+c.row+'：'+typeRule(c));if(rules.rows?.[c.row])instructions.push('第'+c.row+'行：'+rules.rows[c.row]);if(rules.cells?.['B'+c.row])instructions.push('B'+c.row+'补充：'+rules.cells['B'+c.row]);}
  if(fields.some(f=>hasRef(f.definition)))instructions.push('可引用对象（格内填编号；多个编号分行）：'+refsFor(refs).map(r=>r.值+'＝'+r.名称).join('；'));
  const grid='| 行 | A | B |\n| --- | --- | --- |\n'+cells.map(c=>'| '+c.row+' | '+encode(c.label)+' |  |').join('\n');
  const modelInput=instructions.join('\n')+'\n\n资料：\n'+source+'\n\n'+grid;
  return {token,recordId:id,modelInput};
 }
 function parseTable(ticket,text){
  check(typeof text==='string','请粘贴AI填好的表格');let input=text.trim();if(/^```(?:markdown|md)?\s*\n/.test(input))input=input.replace(/^```(?:markdown|md)?\s*\n/,'').replace(/\n```$/,'');
  const split=line=>{check(line.startsWith('|')&&line.endsWith('|'),'表格每行须以竖线开始和结束');const parts=[];let cell='';for(let i=1;i<line.length;i++){const c=line[i];if(c==='\\'){check(i+1<line.length,'表格转义不完整');cell+=line[++i];}else if(c==='|'){parts.push(cell.trim());cell='';}else cell+=c;}check(!cell,'表格结尾无效');return parts;};
  const decode=v=>v.replaceAll('<br>','\n').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
  const lines=input.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.trim());check(lines.length>=2,'未找到完整表格');const header=split(lines[0]);check(JSON.stringify(header)===JSON.stringify(['行','A','B']),'请保留“行 / A / B”表头');check(split(lines[1]).length===3&&split(lines[1]).every(c=>/^:?-{3,}:?$/.test(c)),'表格分隔行无效');
  const result={},seen=new Set();for(const line of lines.slice(2)){const row=split(line);check(row.length===3,'每行只能有行号、A、B三格');check(/^\d+$/.test(row[0]),'行号无效');const number=Number(row[0]),c=ticket.cells.find(c=>c.row===number);check(c&&!seen.has(number),'行号未开放或重复：'+row[0]);seen.add(number);check(decode(row[1])===c.label,'A列字段名被修改：A'+number);const raw=decode(row[2]);if(raw==='')continue;const d=c.definition;let value;
   if(['text','time','ref','type'].includes(d.type))value=raw==='""'&&d.type==='text'?'':raw;
   else if(['number','duration'].includes(d.type)){check(raw.trim()!==''&&Number.isFinite(Number(raw)),'数值无效：B'+number);value=Number(raw);}
   else if(d.type==='boolean'){check(['是','否','true','false'].includes(raw),'请填是/否：B'+number);value=['是','true'].includes(raw);}
   else if(d.type==='enum')value=raw;
   else if(['texts','refs'].includes(d.type))value=raw==='[]'?[]:raw.split('\n');
   else if(['array','map','object'].includes(d.type))value=JSON.parse(raw);
   else if(d.type==='json'){if(/^(?:[\[{"]|true$|false$|null$|-?\d)/.test(raw))value=JSON.parse(raw);else value=raw;}
   else throw Error('未支持的单元格类型');
   result[c.key]=value;
  }
  check(seen.size===ticket.cells.length,'请保留本次表格全部行；未知格留空');return result;
 }

 // Plain text is the default model surface; stable paths remain tisya-host-only.
 const childTypes={history:'前史',relationships:'关系',secrets:'隐情'};
 const childTemplate=t=>t.id.startsWith('origin.character.');
 function syncObjects(r){
  const t=template(r.template);if(!childTemplate(t)||r.manual.includes('对象'))return;
  if(at(r.values,['对象'])!==undefined&&!r.derived?.includes('对象'))return;
  const values=[];if(r.parentId)values.push(r.parentId);
  for(const f of t.fields)if(f.key!=='对象'&&['ref','refs'].includes(f.definition.type)){const v=at(r.values,f.path);if(v!==undefined&&v!==null)values.push(...(Array.isArray(v)?v:[v]));}
  if(!values.length){if(r.derived?.includes('对象'))put(r.values,['对象'],undefined);return;}
  put(r.values,['对象'],[...new Set(values)]);r.derived=[...new Set([...(r.derived??[]),'对象'])];
 }
 function createChild(parentId,kind){
  const parent=record(parentId);check(parent.template==='origin.character'&&childTypes[kind],'子表归属或类型无效');
  const made=create('origin.character.'+kind),r=record(made.id);r.parentId=parentId;
  const subject=template(r.template).fields.find(f=>f.label==='主体');if(subject)put(r.values,subject.path,parentId);
  syncObjects(r);return clone(r);
 }
 function selectedKeys(r,keys,deriveObjects){
  const t=template(r.template),selected=keys??t.fields.filter(f=>at(r.values,f.path)===undefined).map(f=>f.key);
  return selected.filter(k=>!(deriveObjects&&childTemplate(t)&&k==='对象'));
 }
 function makeAliases(refs){
  const items=refsFor(new Set(refs)),counts=new Map();for(const x of items)counts.set(x.名称,(counts.get(x.名称)??0)+1);
  return items.map(x=>({...x,显示:counts.get(x.名称)>1?x.名称+'〔'+x.值+'〕':x.名称}));
 }
 const listType=d=>['texts','refs'].includes(d.type);
 function plainInput(parts,source,refs,rules={}){
  const vocabulary=formVocabulary();
  const out=['档案：'+parts[0].ownerName,formWriteSyntax+'保留分组和行号；未知行只写序号和冒号，冒号后留空。'];
  if(parts.some(p=>p.cells.some(c=>listType(c.definition))))out.push('列表格多项用“；”分隔，明确没有条目填“无”；普通文字中的标点原样保留。');
  if(parts.some(p=>p.cells.some(c=>c.definition.multiline)))out.push('长文本字段：换行写\\n，字面反斜杠写\\\\；仍将完整内容填写在同一字段行。');
  if(rules.table)out.push(rules.table);if(rules.columns?.B)out.push(rules.columns.B);
  const all=parts.flatMap(p=>p.cells);for(const type of new Set(all.map(c=>c.definition.type)))if(rules.types?.[type])out.push(rules.types[type]);
  if(all.some(c=>['ref','refs'].includes(c.definition.type)))out.push('关联格填写已登记名称：'+refs.map(x=>x.显示).join('；')+'。同名对象使用所列完整名称。');
  const form=[];
  for(const p of parts){
   const groups=[...new Set(p.cells.map(c=>c.group))];
   for(const g of groups){const title=p.tid==='origin.character'?'人物／'+g:p.heading;form.push('【'+title+'】');
    for(const c of p.cells.filter(c=>c.group===g)){
     const d=c.definition;let hint=d.description??'';if(p.tid==='origin.character.secrets'&&c.label==='关联对象')hint='真相直接涉及的对象；物品来源人物不自动纳入，不据此推定知情。';
     if(listType(d))hint=(hint?hint+' ':'')+'多项';
     if(d.values)hint+=' 见'+enumReference(vocabulary,c.label,d.values);
     if(['number','duration'].includes(d.type))hint+=' 数值'+(d.min!==undefined?'，最小'+d.min:'')+(d.max!==undefined?'，最大'+d.max:'');
     if(d.type==='boolean')hint+=' 是或否';
     if(['array','map','object','json'].includes(d.type))hint+=' 此复杂值仍须JSON；尚未展开为子格';
     if(rules.rows?.[c.row])hint+=' '+rules.rows[c.row];if(rules.cells?.['B'+c.row])hint+=' '+rules.cells['B'+c.row];
     c.formPlaceholder=c.label+(hint?'，'+hint.trim():'');form.push(c.row+'：'+c.formPlaceholder);
    }
   }
  }
  return [formVocabularyText(vocabulary),...out].filter(Boolean).join('\n')+'\n\n资料：\n'+source+'\n\n待填写：\n'+form.join('\n');
 }
 function partFor(r,cells,heading){const t=template(r.template);return {record:r.id,tid:t.id,ownerName:at(record(r.parentId??r.id).values,['名称'])||record(r.parentId??r.id).title,heading:heading??t.label,cells:cells.map(c=>({...c,label:t.id==='origin.character.relationships'&&c.key==='关系底稿·对象'?'关系对象':c.label,group:field(t,c.key).group}))};}
 function request(id,options={}){
  if(options.format==='markdown')return markdownRequest(id,options);
  const r=record(id),keys=selectedKeys(r,options.keys,options.deriveObjects!==false);
  const task=markdownRequest(id,{...options,keys}),ticket=pending.get(task.token);
  ticket.deriveObjects=options.deriveObjects!==false;ticket.aliases=makeAliases(ticket.refs);ticket.parts=[partFor(r,ticket.cells,options.heading)];
  task.modelInput=plainInput(ticket.parts,options.source??'',ticket.aliases,options.rules);return task;
 }
 function requestDossier(id,{source='',referenceIds=[],recordIds,...options}={}){
  const root=record(id);check(root.template==='origin.character','请选择人物档案');check(typeof source==='string','填写依据须为文本');
  const chosen=recordIds??[id];check(Array.isArray(chosen)&&chosen.length&&chosen.includes(id)&&new Set(chosen).size===chosen.length,'请明确选择本次人物及子表');
  const records=chosen.map(record);check(records.every(r=>r.id===id||r.parentId===id),'不能混入其他人物子表');
  const known=allowedRefs();check(referenceIds.every(x=>known.has(x)),'引用对象未获授权');
  const counts={},parts=[];
  for(const r of records){const t=template(r.template),keys=selectedKeys(r,undefined,options.deriveObjects!==false),cells=keys.map(k=>{const f=field(t,k);return {row:fieldRow(t,f),key:k,label:f.label,definition:f.definition,formStructured:f.formStructured};});
   if(!cells.length)continue;const kind=r.template.split('.').at(-1),n=(counts[kind]??0)+1;counts[kind]=n;
   const num=['一','二','三','四','五','六','七','八','九','十'][n-1]??String(n);
   parts.push(partFor(r,cells,r.id===id?'人物':childTypes[kind]+'／'+num));
  }
  check(parts.length,'没有可填写的字段');const aliases=makeAliases(referenceIds),token='fill-'+(++serial);
  const ticket={record:id,workbookRevision:state.revision,parts,refs:[...referenceIds],aliases,deriveObjects:options.deriveObjects!==false};pending.set(token,ticket);
  return {token,recordId:id,modelInput:plainInput(parts,source,aliases,options.rules)};
 }
 // The same restricted fill parser also accepts registered tables beyond the
 // original character workbook. Coordinates and writable keys stay in tickets.
 function requestWorkbook(selections,{source='',referenceIds=[],rules={}}={}){
  check(Array.isArray(selections)&&selections.length&&new Set(selections.map(s=>s.recordId)).size===selections.length,'请明确选择本次表单记录');
  const known=allowedRefs();check(referenceIds.every(id=>known.has(id)),'引用对象未获授权');
  const parts=selections.map(({recordId,keys,heading})=>{const r=record(recordId),t=template(r.template),selected=selectedKeys(r,keys,false);check(selected.length&&new Set(selected).size===selected.length,'没有可填写的字段或字段重复');const cells=selected.map(key=>{const f=field(t,key);check(at(r.values,f.path)===undefined,'已填字段受保护：'+f.label);return {row:fieldRow(t,f),key,label:f.label,definition:f.definition,formStructured:f.formStructured};});return partFor(r,cells,heading);});
  const aliases=makeAliases(referenceIds),token='fill-'+(++serial),ticket={record:parts[0].record,workbookRevision:state.revision,parts,refs:[...referenceIds],aliases,deriveObjects:false};pending.set(token,ticket);
  return {token,recordId:parts[0].record,modelInput:plainInput(parts,source,aliases,rules)};
 }
 function resolveReference(raw,ticket){
  const matches=(ticket.aliases??[]).filter(x=>x.显示===raw||x.值===raw);check(matches.length===1,'引用名称不存在、重名或未获授权：'+raw);return matches[0].值;
 }
 function plainValue(raw,c,ticket){
  const d=c.definition;let value;
  if(['text','time','type'].includes(d.type))value=raw==='""'&&d.type==='text'?'':raw;
  else if(d.type==='ref')value=resolveReference(raw,ticket);
  else if(listType(d)){
   const items=['无','[]'].includes(raw)?[]:raw.split(/[；;\n]/).map(x=>x.trim());check(items.every(x=>x.length),'列表含空条目：'+c.label);
   value=d.type==='refs'?items.map(x=>resolveReference(x,ticket)):items;
  }else if(['number','duration'].includes(d.type)){check(Number.isFinite(Number(raw)),'数值无效：'+c.label);value=Number(raw);}
  else if(d.type==='boolean'){check(['是','否','true','false'].includes(raw),'请填是或否：'+c.label);value=['是','true'].includes(raw);}
  else if(d.type==='enum')value=raw;
  else if(['json','array','map','object'].includes(d.type)){value=JSON.parse(raw);}
  else throw Error('未支持的单元格类型');if(d.type==='text'&&d.multiline)value=value.replace(/\\(\\|n)/g,(_,c)=>c==='n'?'\n':'\\');return value;
 }
 function parsePlain(ticket,text){
  check(typeof text==='string','请粘贴填好的文本');const input=normalizeSheetText(text);
  const sections=new Map();for(const p of ticket.parts)for(const g of new Set(p.cells.map(c=>c.group))){const title=p.tid==='origin.character'?'人物／'+g:p.heading;check(!sections.has(title),'任务分组重复');sections.set(title,{part:p,cells:p.cells.filter(c=>c.group===g)});}
  let current=ticket.parts.length===1?{part:ticket.parts[0],cells:ticket.parts[0].cells}:null;const seenSections=new Set(),seen=new Set(),rawCells=[],result=new Map(ticket.parts.map(p=>[p.record,{}]));
  for(const rawLine of input.split(/\r?\n/)){
   const line=rawLine.trim();if(!line)continue;
   const heading=line.match(/^(?:\*\*|__)?【([^】]+)】(?:\*\*|__)?$/);if(heading){check(sections.has(heading[1])&&!seenSections.has(heading[1]),'分组未开放或重复：'+heading[1]);current=sections.get(heading[1]);seenSections.add(heading[1]);continue;}
   if(ticket.parts.length===1&&/^行\s+A\s+B$/.test(line)&&!seen.size)continue;
   check(current,'请保留分组标题');const {row:number,cell:c,raw}=sheetFieldText(line,current.cells);
   const identity=current.part.record+':'+number;check(!seen.has(identity),'行号重复：'+number);seen.add(identity);
   if(raw)rawCells.push({record:current.part.record,cell:c,raw});
  }
  check(seen.size===ticket.parts.reduce((n,p)=>n+p.cells.length,0),'请保留本次全部字段行；未知值留空');
  const aliases=clone(ticket.aliases??[]);for(const x of rawCells)if(x.cell.key==='名称'&&ticket.refs.includes(x.record)&&!aliases.some(a=>a.值===x.record&&a.显示===x.raw))aliases.push({值:x.record,名称:x.raw,显示:x.raw});
  for(const x of rawCells)result.get(x.record)[x.cell.key]=plainValue(x.raw,x.cell,{...ticket,aliases});return result;
 }
 function accept(token,text){
  const ticket=pending.get(token);check(ticket,'填值任务已失效或已使用');
  check(state.revision===ticket.workbookRevision,'表单或引用对象已变化，请重新生成填值任务');
  let answers;
  if(!ticket.parts||/^\s*(?:```(?:markdown|md)?\s*\n)?\|/.test(text)){
   check(!ticket.parts||ticket.parts.length===1,'多子表请使用分组文本');
   const part=ticket.parts?.[0];answers=new Map([[ticket.record,parseTable(part?{...ticket,cells:part.cells}:ticket,text)]]);
  }else answers=parsePlain(ticket,text);
  const changed=[],refs=new Set(ticket.refs);let count=0;
  for(const [id,answer]of answers){const r=record(id),t=template(r.template),next=clone(r),keys=ticket.parts?.find(p=>p.record===id)?.cells.map(c=>c.key)??ticket.keys;
   for(const [key,value]of Object.entries(answer)){check(keys.includes(key)&&!bad.has(key),'结果含本次未开放字段：'+key);const f=field(t,key);check(at(r.values,f.path)===undefined,'已填字段受保护：'+f.label);validate(value,f.definition,refs);put(next.values,f.path,value);count++;}
   if(next.parentId){const subject=t.fields.find(f=>f.label==='主体');if(subject&&at(next.values,subject.path)!==undefined)check(at(next.values,subject.path)===next.parentId,'主体必须属于当前人物');}if(ticket.deriveObjects)syncObjects(next);validateRecordValues(next.values,t,allowedRefs());changed.push(next);
  }
  check(count>0,'没有可回填的字段；原内容未改');
  for(const next of changed){next.revision++;state.records[state.records.findIndex(r=>r.id===next.id)]=next;}
  state.revision++;pending.delete(token);return clone(record(ticket.record));
 }
 function restore(input){
  check(input?.format===state.format&&input.catalogVersion===catalog.version&&Array.isArray(input.records),'不是兼容的表单草稿');check(input.records.length<=500,'草稿档案过多');
  const ids=new Set();for(const r of input.records){check(typeof r.id==='string'&&/^draft-\d+$/.test(r.id)&&!ids.has(r.id),'档案编号无效或重复');ids.add(r.id);template(r.template);check(typeof r.title==='string'&&Number.isSafeInteger(r.revision)&&r.revision>=0&&Array.isArray(r.manual),'草稿元数据无效');}
  for(const r of input.records){if(r.parentId!==undefined)check(childTemplate(template(r.template))&&input.records.some(p=>p.id===r.parentId&&p.template==='origin.character'),'子表归属无效');if(r.derived!==undefined)check(Array.isArray(r.derived)&&r.derived.every(k=>k==='对象')&&childTemplate(template(r.template)),'派生标记无效');}
  const refs=new Set(input.records.filter(r=>template(r.template).table!=='core-draft').map(r=>r.id));
  for(const r of input.records){const t=template(r.template);check(r.manual.every(key=>t.fields.some(f=>f.key===key)),'人工字段标记无效');validateRecordValues(r.values,t,refs);const subject=t.fields.find(f=>f.label==='主体');if(r.parentId&&subject&&at(r.values,subject.path)!==undefined)check(at(r.values,subject.path)===r.parentId,'主体必须属于当前人物');}
  const next={format:state.format,catalogVersion:catalog.version,records:clone(input.records),revision:state.revision+1};state=next;serial=Math.max(serial,...input.records.map(r=>Number(r.id.slice(6))),0);pending.clear();return snapshot();
 }
 function snapshot(){return clone(state);}
 function values(id){const r=record(id),t=template(r.template);return {template:r.template,table:t.table,kind:t.kind??null,values:clone(r.values),status:'draft-only',canonicalWrites:0};}
 return {create,createChild,edit,request,requestDossier,requestWorkbook,accept,restore,snapshot,values,read:id=>clone(record(id)),template:id=>clone(template(id)),references:()=>refsFor(new Set(state.records.filter(r=>template(r.template).table==='objects').map(r=>r.id))),get:(id,key)=>clone(at(record(id).values,field(template(record(id).template),key).path))};
}

// Canonical Matrix binding for the shared workbook. Callers own commit lifecycle.
export const FIRST_MENTION_TABLES=new Set(['T_STATIC_PLACES','T_STATIC_ORGANIZATIONS','T_STATIC_ITEMS_SKILLS','T_CHAR_DOSSIER','T_SYS_ENTITIES']);
// A scene is current state: continuing its unique visible name patches that row.
// Events use codes; directed relations use endpoints. Names only identify scenes.
export const reusesNamedRow=(context,tableId)=>FIRST_MENTION_TABLES.has(tableId)||((tableId!=='T_DYN_SCENE_SPACE')&&namedIdentityTable(tableId))||((tableId==='T_DYN_SCENE_SPACE'));
const ownerKeys=new Set(['owner_table','owner_form','owner_row_uuid','owner_field']);
const list=raw=>['无','[]'].includes(raw.trim())?[]:raw.split(/[；;\n]/).map(x=>x.trim()).filter(Boolean);
const atom=raw=>raw==='true'||raw==='是'?true:raw==='false'||raw==='否'?false:raw==='null'?null:/^[+-]?\d+(?:\.\d+)?$/.test(raw)?Number(raw):raw;
// A complex leaf can be entered as dotted cells; the model never builds a
// storage envelope. Registered business validation still owns its meaning.
function structuredCell(raw,array=false){
 const declared=/^(列表|对象|文字|值)[：:]\s*([\s\S]*)$/.exec(raw);if(declared){if(declared[1]==='文字')return declared[2];if(declared[1]==='值')return atom(declared[2]);array=declared[1]==='列表';raw=declared[2];}
 const parts=list(raw);if(!parts.length)return array?[]:{};
 if(parts.every(part=>!part.includes('=')))return array?parts.map(atom):atom(raw);
 const value=array?[]:{},paths=new Set();for(const part of parts){const at=part.indexOf('=');check(at>0,'结构化格请用 属性=值，多个属性用分号分隔');const path=part.slice(0,at).trim().split('.');check(path.every(k=>k&&!['__proto__','prototype','constructor'].includes(k)),'结构化格路径无效');const key=path.join('.');check(!paths.has(key),'结构化格路径重复：'+key);paths.add(key);let target=value;
  for(let i=0;i<path.length;i++){const k=path[i];if(Array.isArray(target))check(/^(0|[1-9]\d*)$/.test(k)&&Number(k)<500,'列表索引无效');if(i===path.length-1){check(!Object.hasOwn(target,k),'结构化格路径重叠：'+key);target[k]=atom(part.slice(at+1).trim());}else{if(!Object.hasOwn(target,k))target[k]=/^\d+$/.test(path[i+1])?[]:{};check(target[k]&&typeof target[k]==='object','结构化格路径重叠：'+key);target=target[k];}}
 }const complete=v=>{if(Array.isArray(v))check(Array.from({length:v.length},(_,i)=>Object.hasOwn(v,i)).every(Boolean),'列表索引须从0连续填写');if(v&&typeof v==='object')for(const child of Object.values(v))complete(child);};complete(value);return value;
}
function ownedTable(schema){return schema.fields.some(f=>f.key==='owner_row_uuid')&&schema.fields.some(f=>['owner_table','owner_form'].includes(f.key));}
function narrativeQuantityText(raw){
 const parsed=parseQuantityShorthand(raw);
 if(!parsed?.narrativeOnly||!commonUnit(parsed.unit))return null;
 // Approximations and period notes have no lossless exact-number representation.
 return raw.trim();
}
const scalarTypes={NUMBER:'@NUM',INTEGER:'@INT',BOOLEAN:'@BOOL',ENUM:'选项',BAG:'物品×数量，多项分号分隔',TAGS:'@LIST',ARRAY:'@JSON',JSON:'@JSON',OBJECT:'@JSON',TEXT_LIST:'@LIST',REF_LIST:'@LIST'};
const inlineChildHints={M_LIST_VALUES:'@LIST',M_FIELD_REFERENCES:'对象名称，可加 → 字段名',M_WORLD_TIME:'@TIME',M_TIME_RANGES:'@SPAN',M_QUANTITIES:'@QTY',M_CONDITIONS:'@OBS',M_EFFECTS:'@EFFECT',M_POLICY_RULES:'@RULE',M_ACCESS_RULES:'受众：公开/读者/作者/角色名；动作：读取/披露；决定：允许/禁止；依据：原文'};
export function parseConditionObservation(raw){
 const parts=/^([^;；]+)[;；]\s*([^;；\n]+)$/u.exec(String(raw).trim());
 const note=parts?.[2].trim();
 if(parts)check(note&&!/[PＰｐp]\s*[0-9０-９]|^(?:是|否)(?:$|[,，、])|[|｜]/u.test(note),'观察附注不得另列判断或段号');
 const syntax=asciiFormDigits((parts?.[1]??String(raw)).trim()).replace(/[．]/g,'.').replace(/[Ｐｐ]/g,'P').replace(/\s*[,，、]\s*/g,'、');
 const match=/^(是|否)(?:、(P\d+(?:\.\.P?\d+)?(?:、P\d+(?:\.\.P?\d+)?)*))?$/i.exec(syntax);
 if(!match)check(false,'条件写“是”或“否”，段号选填，如“是，P3”“否，P3..P5”或“是，P3、P7”；未知条件整格填“?”');
 return {observed:match[1]==='是',evidence:match[2]?.toUpperCase()??'',...(note?{note}:{})};
}
function uniqueFieldHint(hint){
 if(!hint)return '';
 const out=[];for(let part of hint.split(/[；。]/)){
  part=part.trim();if(!part)continue;
  part=part.split(/，(?=[^，；。]*(?:归|另填|不复|不重复|不复制))/)[0];
  if(part.includes('各归')||part.includes('另填')||/不复|不重复|不复制|不合并|不换词/.test(part)||/(?<!归属)归[\u4e00-\u9fff]/.test(part))continue;
  if(!out.includes(part))out.push(part);
 }
 return out.join('；');
}
export function prepareMatrixSheets(snapshot,options){
 return buildMatrixSheets(snapshot,options);
}
// One synchronous material pass owns this schema. The three output groups
// share it without sharing per-audience references, filters or dictionaries.
export function materialSheetBatch(state){
 const bases={schemas:compactCreationSchema(state),ids:formTableIds(state,'main')};
 return (options,referencesOnly=false)=>buildMatrixSheets({state},{...options,task:'main'},bases,referencesOnly);
}
// Guidance is specific to the main reply. Keep the underlying field types intact.
const mainFieldHints=new Map([
 ['e:3','新事件整行省略；仅续接同一旧事件时照抄原编号'],
 ['co:5','@REF(客观事实与命题)；本轮同时新增且唯一对应时用【fa】，不要猜编号。无对应事实则省略。认知原话写第13行。不得从人物知情推断获准披露'],
 ['e:47','主线或支线的稳定短名，可兼属'],
 ['e:48','只填本次有关的可见节点号，不填日期'],
 ['cl:26','伏笔、意象、默契梗三选一'],
 ['sp:8','依 @QTY 填数量，示例“数值：2；单位：米”。第9行填目标，本行不放名字、方位或“距”字'],
 ['cl:17','@REF(日程与倒计时)；只有期限、没有已登记日程时省略本行。不要用表号占位']
]);
function buildMatrixSheets(snapshot,{kind='world',mode='extend',operationId,task='tableGenesis',scope=snapshot.state.runtime?.scope??{},tableIds=null,expandReferences='all',formNumbers=task==='main'&&mode==='revise',numberIndex=null,quoteByParagraph=false,vocabulary=formVocabulary()}={},bases=null,referencesOnly=false){
 check(typeof operationId==='string'&&operationId.trim(),'简表任务需要稳定操作标识');
 const restrictReferences=task==='main'||!!characterSubject(scope);
 const tableIdsByName=bases?.ids??formTableIds(snapshot.state,task),allSchemas=bases?.schemas??compactCreationSchema(snapshot.state),selected=tableIds?new Set(tableIds):null,used=new Map(),labels=new Map();
 // Names and coordinates belong to the complete schema, not to the current
 // selection. Opening another table cannot renumber an existing form.
 for(const [id,schema]of Object.entries(allSchemas)){let label=schema.label&&schema.label!==id?schema.label:'资料表 '+(labels.size+1);const count=(used.get(label)??0)+1;used.set(label,count);labels.set(id,count>1?label+'〔'+count+'〕':label);}
 if(selected){let size;do{size=selected.size;for(const id of [...selected])for(const f of allSchemas[id]?.fields??[])if(f.ref&&allSchemas[f.ref]&&(expandReferences==='all'||f.type==='CHILD_REF'))selected.add(f.ref);}while(size!==selected.size);}
 const schemas=selected?Object.fromEntries(Object.entries(allSchemas).filter(([id])=>selected.has(id))):allSchemas,templates=[],schemaByTemplate={};
 for(const [id,schema]of Object.entries(schemas)){
  const isOwned=ownedTable(schema),allowed=f=>task!=='main'||scope.audience==='author'||!snapshot.state.schema[id].fields.find(x=>x.key===f.key)?.lock_level;
  const fields=schema.fields.filter(f=>allowed(f)&&!(isOwned&&ownerKeys.has(f.key))&&!(isOwned&&['sequence','value_state'].includes(f.key)));
  if(!fields.length)continue;
  const visibleSchema={...schema,fields:schema.fields.filter(allowed)};
  if(referencesOnly){
   templates.push({id});schemaByTemplate[id]=visibleSchema;continue;
  }
  const names=new Map(),fieldLabels=new Map();for(const f of allSchemas[id].fields){const name=f.label||f.key,n=(names.get(name)??0)+1;names.set(name,n);fieldLabels.set(f.key,n>1?name+'〔'+n+'〕':name);}
  const openKeys=new Set(fields.map(f=>f.key));
  const unavailableLabels=snapshot.state.schema[id].fields.filter(f=>!openKeys.has(f.key))
   .flatMap(f=>[f.label??f.key,fieldLabels.get(f.key)].filter(Boolean));
  const t={id,table:id,formId:tableIdsByName.get(id),label:labels.get(id),unavailableLabels,fields:fields.map(f=>({key:f.key,label:fieldLabels.get(f.key),row:f.row,path:[f.key],group:'内容',definition:{type:'text',...(f.type==='LONG_TEXT'?{multiline:true}:{})},formStructured:['JSON','ARRAY','OBJECT'].includes(f.type)}))};templates.push(t);schemaByTemplate[id]=visibleSchema;
 }
 const referenceTables=new Set(templates.map(t=>t.id));for(const schema of Object.values(schemaByTemplate))for(const f of schema.fields)if(allSchemas[f.ref])referenceTables.add(f.ref);
 for(const [id,schema]of Object.entries(schemaByTemplate))for(const field of schema.fields){const targets=phoneFormReference(id,field.key)??PHONE_FORM_LIST_REFERENCES[id]?.[field.key];for(const target of [targets].flat().filter(Boolean))if(allSchemas[target])referenceTables.add(target);}
 const indexByTable=formNumbers?(numberIndex??formNumberIndex(snapshot.state)):null;
 const identityCodes=eventCodes(snapshot.state),refs=[],refCounts=new Map(),legacyCounts=new Map(),recordMeta=new Map(Object.values(snapshot.state.tables.X_RECORD_META??{}).map(r=>[r.values.table_id+'#'+r.values.record_id,r.values]));for(const id of referenceTables)for(const [index,[recordId,row]]of Object.entries(snapshot.state.tables[id]??{}).entries()){
  if(row.metadata?.phone_projection)continue;
  const owner=row.values?.owner_table??row.values?.owner_form,parent=snapshot.state.tables[owner]?.[row.values.owner_row_uuid],ownerName=parent&&['name','label','title','instance_name'].map(key=>!restrictReferences||matrixFieldVisible(snapshot.state.schema[owner]?.fields.find(f=>f.key===key)??{key},parent,scope,owner,snapshot.state,row.values.owner_row_uuid)?parent.values[key]:undefined).find(value=>value!=null),ownerField=snapshot.state.schema[owner]?.fields.find(f=>f.key===row.values.owner_field)?.label;
  const visibleName=key=>!restrictReferences||matrixFieldVisible(snapshot.state.schema[id]?.fields.find(f=>f.key===key)??{key},row,scope,id,snapshot.state,recordId)?row.values?.[key]:undefined;
  const identityName=(recordIdentityLabel(snapshot.state,id,recordId,{codes:identityCodes,read:(tid,rid,key)=>{const r=snapshot.state.tables[tid]?.[rid];return r&&(!restrictReferences||matrixRecordVisible(snapshot.state,tid,rid,scope,recordMeta)&&matrixFieldVisible(snapshot.state.schema[tid]?.fields.find(f=>f.key===key)??{key},r,scope,tid,snapshot.state,rid))?r.values[key]:undefined;}}));
  const name=String(identityName??visibleName('name')??visibleName('label')??visibleName('title')??visibleName('instance_name')??(ownerName&&ownerField?(labels.get(owner)??owner)+'／'+ownerName+'／'+ownerField:'第'+(index+1)+'项')).trim();
  const base=labels.get(id)+'／已有：'+name,n=(refCounts.get(base)??0)+1;refCounts.set(base,n);
  const legacyName=String(visibleName('name')??visibleName('label')??visibleName('title')??'第'+(index+1)+'项').trim(),legacyBase=labels.get(id)+'／已有：'+legacyName,legacyNumber=(legacyCounts.get(legacyBase)??0)+1;legacyCounts.set(legacyBase,legacyNumber);
  if(restrictReferences&&!matrixRecordVisible(snapshot.state,id,recordId,scope,recordMeta))continue;
  refs.push({tableId:id,recordId,name,legacyName,...(formNumbers?{formCode:recordFormCode(indexByTable,id,recordId,identityCodes.get(recordId))}:{}),eventCode:id==='T_DYN_EVENTS'?identityName:undefined,aliases:identityAliases(snapshot.state,id,recordId,scope,recordMeta),base,display:base+'〔'+n+'〕',legacyDisplay:legacyBase+'〔'+legacyNumber+'〕'});
 }
 if(referencesOnly)return {references:refs};
 addRegisteredUnits(vocabulary,refs,snapshot.state,scope);
 const inline=spec=>Object.hasOwn(inlineChildHints,spec.ref)&&['CHILD_REF','REF'].includes(spec.type),hintFor=(spec,tableId)=>{
  let hint=['TEXT','LONG_TEXT'].includes(spec.type)?'':scalarTypes[spec.type]??(['REF','ROW_REF','CHILD_REF'].includes(spec.type)?'名称':'文字');
  if(spec.type==='CHILD_REF'&&spec.ref==='M_LIST_VALUES'||permitsIdentityReuse(task)&&inline(spec))hint=inlineChildHints[spec.ref];
  else if(spec.ref)hint='@REF('+(labels.get(spec.ref)??snapshot.state.schema[spec.ref]?.label??'关联对象')+')';
  if(task==='main'&&spec.ref==='T_DYN_EVENTS')hint='@事件号';
  if(task==='main'&&tableId==='T_DYN_HOLDINGS_INVENTORY'&&spec.key==='last_transfer_ref'&&spec.ref==='T_DYN_TRANSFERS')hint='同批填资产流转历史组号，无则省略';
  if(task==='main'&&tableId==='T_DYN_TRANSFERS'&&spec.key==='holding_ref'&&spec.ref==='T_DYN_HOLDINGS_INVENTORY')hint='背包组号或实例名称';
  if(task==='main'&&(tableId==='T_DYN_EVENT_PARTICIPANTS'&&spec.key==='event_ref'||['T_DYN_COGNITION','T_STATIC_FACTS'].includes(tableId)&&spec.key==='name'))hint+=(hint?'；':'')+'段号选填';
  if(tableId==='T_CHAR_DOSSIER'&&spec.key==='current_location_ref'&&!spec.ref)hint='@REF(地点底档)；细处填子位置';
  const phoneTargets=phoneFormReference(tableId,spec.key)??PHONE_FORM_LIST_REFERENCES[tableId]?.[spec.key];if(phoneTargets)hint='@REF('+[phoneTargets].flat().map(id=>labels.get(id)??snapshot.state.schema[id]?.label??'关联对象').join('／')+')';
  if((inline(spec))&&spec.ref==='M_WORLD_TIME'&&permitsIdentityReuse(task))hint='@TIME';
  const options=spec.enum??spec.options;
  if(options)hint='@ENUM('+enumReference(vocabulary,options.join('/')==='L1/L2/L3'?'知情锁级':spec.label??spec.key,options)+')';
  if(spec.ref==='M_QUANTITIES'&&inline(spec)&&permitsIdentityReuse(task)){
   const dimension=['age_raw','turn_elapsed'].includes(spec.key)?'time':null;
   unitReference(vocabulary,dimension);hint=spec.key==='age_raw'?'@AGE':task==='main'&&tableId==='T_DYN_SCENE_PARTICIPANTS'?'数值带单位':'@QTY';
  }
  if(task==='main'&&spec.ref==='M_ACCESS_RULES'&&inline(spec))hint='授权明确才填全四项：'+hint;
  if(spec.ref==='M_CONDITIONS')hint=task==='main'?'是/否，段号选填':'@OBS';
  if(spec.ref==='M_UNITS')hint='@UNIT';
  if(spec.unit)hint+=(hint?'；':'')+'单位 '+spec.unit;
  if(spec.minimum!==undefined)hint+=(hint?'；':'')+'≥'+spec.minimum;if(spec.maximum!==undefined)hint+=(hint?'；':'')+'≤'+spec.maximum;
  if(tableId==='T_DYN_EVENTS'&&spec.key==='exact_dialogues')hint=quoteByParagraph?turnDialogueHint:dialogueFieldHint;
  if(quoteByParagraph&&tableId==='T_CHAR_DOSSIER'&&spec.key==='current_thought')hint=turnThoughtHint;
  const own=uniqueFieldHint(spec.fill_hint);if(own)hint+=(hint?'；':'')+own;
  if(tableId==='T_DYN_RELATION_AXES'&&spec.key==='relation_ref')hint+=(hint?'；':'')+'同批可填“主体→客体”，已有关系填登记名称';
  if(spec.required)hint+=(hint?'；':'')+'@REQUIRED';return hint;
 };
 // Hide an unusable reference in the outgoing sheet only. Keep schema
 // coordinates, manual editing and strict validation of submitted rows.
 const targets=new Set(refs.map(r=>r.tableId));
 const openEventGroup=templates.some(t=>t.id==='T_DYN_EVENTS');
 const hasTarget=(t,f)=>{
  if(task!=='main')return true;
  const ref=schemaByTemplate[t.id].fields.find(spec=>spec.key===f.key)?.ref;
  if(ref==='T_SYS_TIME_ANCHORS')return targets.has(ref);
  if(ref==='T_STATIC_CALENDAR_CYCLES')return targets.has(ref)||templates.some(t=>t.id===ref&&modelTableAllowed(ref,snapshot.state.schema[ref],task));
  // cells settle before archive. A future event cannot be used there.
  if(ref==='T_DYN_EVENTS')return openEventGroup||targets.has(ref);
  return true;
 };
 const modelTemplates=templates.filter(t=>(!permitsIdentityReuse(task)||!Object.hasOwn(inlineChildHints,t.id))&&modelTableAllowed(t.id,snapshot.state.schema[t.id],task)).map(t=>({...t,fields:t.fields.filter(f=>hasTarget(t,f)&&!identityFieldHidden(t.id,f.key)&&modelWriteFieldAllowed(snapshot.state.schema[t.id].fields.find(x=>x.key===f.key),snapshot.state.schema[t.id],task))})).filter(t=>t.fields.length);
 const fieldAliases=new Map();
 const formSections=modelTemplates.map(t=>({tableId:t.id,text:(task==='main'?'@TABLE('+t.label+')\n【'+t.formId+'】':'【'+t.formId+'】 '+t.label)+'\n'+t.fields.map(f=>{
  const spec=schemaByTemplate[t.id].fields.find(s=>s.key===f.key);
  const mainHint=task==='main'?mainFieldHints.get(t.formId+':'+f.row):undefined;
  const hint=mainHint??(t.id==='T_DYN_EVENTS'&&f.key==='short_code'?'续接已有事件时填编号；新事件省略，由程序编号':hintFor(spec,t.id));
  const characterLabel=t.id==='T_CHAR_DOSSIER'?({name:'角色对外显示名称',true_name:'角色真名'})[f.key]:undefined,relationLabel=t.id==='T_DYN_RELATIONS_PACTS'?({subject_ref:'主体',target_ref:'客体'})[f.key]:undefined;
  const label=characterLabel??relationLabel??f.label;
  const content=label+(hint?'（'+hint+'）':'');
  f.formPlaceholder=content;
  const alias=label==='所属世界'&&hint==='@REF(世界与历法身份)'?'@F.WORLD':label==='所属主体'&&hint==='@REF(对象与实例注册)'?'@F.OWNER':null;
  if(alias)fieldAliases.set(alias,alias==='@F.WORLD'?'所属世界；只写@REF(世界与历法身份)中的名称。':'所属主体；只写@REF(对象与实例注册)中的名称。');
  return f.row+'：'+(alias??content);
 }).join('\n')})),registrationText=formSections.filter(s=>['M_UNITS','M_UNIT_RATIOS'].includes(s.tableId)).map(s=>s.text).join('\n\n'),fieldsText=formSections.filter(s=>!['M_UNITS','M_UNIT_RATIOS'].includes(s.tableId)).map(s=>s.text).join('\n\n');
 const fieldAliasText=fieldAliases.size?['公共字段别名（仅用于阅读模板；实际回答仍写“序号：实际值”，不得输出别名）：',...fieldAliases].map((row,index)=>index===0?row:row[0]+' := '+row[1]).join('\n'):'';
 const sharedInstructions=[
  task==='main'?'<cells>、<archive>、<proposals> 各用 [FORM.ALL_TABLES] 本块简表。只填本表列出的行号，禁止补号。':'<cells> 使用下列分组简表：',
  '1 @WRITE := '+(formNumbers?'新增只写【表ID】，如【ch】。每条另起一组，同表重复同一标题。修订照抄已有记录ID，如【Ch01】'+(task==='main'?'，大小写和前导零不变。@TABLE(...) 是查表用的说明。交表时只抄其下独占一行的【编号】，这一行到右括号为止。没有实际字段就不写这个组':''):'每条记录写【表ID】')+'；'+formWriteSyntax,
  '2 @MISSING := 未涉及＝省略整行；涉及但未知＝?；明确空文本＝""；普通列表为空＝无；JSON数组为空＝[]；0／false按原义。'+(task==='main'?'新记录缺少模型必填业务依据＝不创建；已有记录必填未知＝保留原值；程序派生字段由引擎补齐。':'必填字段不能用“?”、空值、0或否凑齐；无法确认时不要创建该记录，在<extra>写“待补：表名／字段名／缺少的依据”。'),
  '3 @IDENTITY := '+(formNumbers?'记录ID由程序分配。新增标题不带序号或表名。修订只填变化字段。@事件号照抄已有编号；本块新事件引用填【e】。修订已有人物档案（含主控）沿用原编号，显示名称省略即保留原值。同一档案只填一次，其他表引用名称。仅在引用同批重名对象或多个新事件时，用【表ID／同表出现次序】，从1起。':'同表每条新增重复同一标题，记录ID由程序分配；事件不拟标题，事件编号由程序生成；续写已有记录或事件时使用已有完整标题或编号；重名时使用“表名／已有：名称〔序号〕”完整标题。'+(mode==='revise'?'已有记录用“表名／名称”引用整行；同一档案只填一次，其他表引用名称。仅在引用同批重名对象或多个新事件时，用【表ID／同表出现次序】，从1起。修订已有人物档案（含主控）不得另起新增组，直接写“人物原点档案／已有名称”或完整已有标题；显示名称省略即保留原值。':'本次只新增，已有记录不改。'))+(('关系不拟名称：主体与客体填写人物名称并确定一条有向关系，程序生成“主体→客体”显示名；同批态度轴可引用该显示名，已有关系仍用登记名称或完整标题，反方向另算；态度标签、证据、生效时间随剧情更新；行为锚点按所属人物与锚点名称续接；旧节点保留当时状态；同一对象先复用身份与别名，物品模板共用一份，不同实体副本使用不同实例名。'))+(task==='main'?'同一对象的同一项当前状态续写原记录，只填变化的表现、当前值、有效性或时效，多人有同名状态时填写所属对象。':'')+('当前场景延续时保留原场景名称，唯一同名场景按修订只填本轮变化，'+(formNumbers?'多条同名记录按本轮资料中的编号区分。':'多条同名记录使用已有记录完整标题。')),
  '4 @REFERENCE := '+(task==='main'?'@事件号与@REF分开填。@事件号引用本批新事件，一件填【e】，多件依次填【e／1】【e／2】，每格只指实际对应的那件。@REF指向目标表的记录，按字段填已登记或同批显示名称，明确用编号时照抄目标的完整编号。没有对应记录则省略可选引用。':'引用只写已登记或同批显示名称；')+(task==='main'?'人物只填原点档案，程序自动注册实体、填写内部键和路径。':'row_uuid、record_id、内部表键和存储路径由程序填写。')+(permitsIdentityReuse(task)?'首次引用的新名称由插件建立最小档案，已登记名称直接复用。':'')+'列表多项以“；”分隔；普通文字列表直接写各项，混合列表按模板使用“关联：名称”“数值：0”“布尔：否”“文字：文本”或“条目：已有条目”。',
  '5 @OWN := 写块归属执行@FORM.OWN；同一信息只写一次，被修改字段填写合并后的完整当前值，未修改字段不复制。'+(task==='main'?'cells写当前状态、本轮业务变化与获准的新定义；archive写已发生事实与认知；proposals只写待确认候选。':'只按本次任务与来源填写。'),
  task==='main'?'6 @TYPE := @OBS 写“是”或“否”，可附本轮正文段号，如“是,P3”。依据可取已确认设定或本轮事实，没有依据则未知写 ?。未来打算、猜想和解释句都不能代替判定。任务接受也要当事人确已答应。数量带实际单位。@RULE、@EFFECT 的原文用“描述：”起头。@REF 只写目标表已登记或同批建立的名称。时间原文填 @TIME，时间锚身份只引用已有时间锚。时间名称或模糊时间写原文，不推算历法、精确时刻或到期触发。':'6 @TYPE := 时间、数量、年龄、枚举和JSON按字段声明填写；观察可据已确认设定或本轮事实判定，正文段号选填；来源前缀统一“描述：”。时间名称或模糊时间写原文，不推算历法、精确时刻或到期触发。'
 ].join('\n')+(quoteByParagraph?turnNarrativeContract:narrativeFormContract)+'\n'+FORM_OWNERSHIP_CONTRACT+'\n'+unitFormInstructions;
 const vocabularyParts=formVocabularyParts(vocabulary),formParts={guide:['[FORM.GUIDE]',FORM_FORMAT_CONTRACT,task==='main'&&MAIN_ENUM_REVIEW,sharedInstructions].filter(Boolean).join('\n\n'),dictionary:['[FORM.DICTIONARY]',fieldAliasText,vocabularyParts.units].filter(Boolean).join('\n\n'),enums:['[FORM.ENUMS]',vocabularyParts.enums].filter(Boolean).join('\n\n'),allTables:['[FORM.ALL_TABLES]',registrationText,fieldsText].filter(Boolean).join('\n\n')};
 return {format:'tisya.matrix-sheets/1',formNumbers,enforceDialogueAttribution:['historyImport','templateInit'].includes(task),operationId,kind,mode,task,scope:clone(scope),catalog:{version:1,templates},schemas:schemaByTemplate,references:refs,instructions:sharedInstructions,vocabularyText:formVocabularyText(vocabulary),formSections,formParts,form:Object.values(formParts).filter(Boolean).join('\n\n'),referenceText:refs.map(r=>(r.formCode?'【'+r.formCode+'】 '+labels.get(r.tableId)+' · '+r.name:r.display)).join('\n')};
}
function formIssue(error,location={}){
 const at={...location,...error.formLocation};
 return {code:error.code??'MATRIX_CREATION',message:String(error.message??error),...clone(at)};
}
function throwFormIssues(issues){
 if(!issues.length)return;
 fail('MATRIX_CREATION','表单有 '+issues.length+' 处需要修正：\n'+issues.map((issue,index)=>(index+1)+'. '+issue.message).join('\n'),{issues:clone(issues)});
}
// Partial acceptance uses the same codec and canonical validator. A failed
// group is removed, then the remaining batch is recompiled together. This
// naturally closes over references while allowing valid forward/cyclic links.
export function acceptMatrixSheets(context,snapshot,{blocks,parsed={},partial=false,recordIds={},newGroups=new Set(),collectErrors=false}){
 if(!partial)return acceptMatrixSheetBatch(context,snapshot,{blocks,parsed,collectErrors});
 check(plain(blocks),'简表需要已解析的回复区块');
 const sections=sheetSections(blocks.cells??'',{tolerant:true,context});check(sections.length<=500,'创作表单记录过多');
 const counts=new Map(),headingErrors=new Map();for(const section of sections)counts.set(section.heading,(counts.get(section.heading)??0)+1);
 const entries=sections.map((section,index)=>{
  const candidates=existingRecordCandidates(context,section.heading),prior=candidates.length===1?candidates[0]:undefined,match=matrixNewHeading(section.heading),template=prior?context.catalog.templates.find(t=>t.id===prior.tableId):context.catalog.templates.find(t=>t.label===match?.label);
  if(candidates.length>1)headingErrors.set(section.heading,Error(ambiguousExistingHeading(section.heading)));
  const tableId=prior?.tableId??template?.id??null,recordId=(Object.hasOwn(recordIds,section.heading)?recordIds[section.heading]:undefined)??prior?.recordId??stableId(context.operationId+'|'+(tableId??'pending')+'|'+(match?.[2]??index+1));
  const sourceHeading=newGroups.has(section.heading)?template?.formId:section.sourceHeading;
  return {...section,...(sourceHeading?{sourceHeading}:{}),key:stableId(context.operationId+'|group|'+recordId),tableId,recordId,raw:['【'+section.heading+'】',...section.lines].join('\n'),records:[]};
 });
 const graph=matrixSheetReferenceGraph(context,blocks.cells??'');for(const entry of entries)entry.dependencies=graph.find(row=>row.heading===entry.heading)?.dependencies??[];
 const pending=[],remaining=[];
 const reject=(entry,error)=>{const location=error.formLocation??{};pending.push({...clone(entry),reason:error.message,field:location.label??location.field??'',...(location.rawValue!==undefined?{rawValue:location.rawValue}:{}),errors:[{message:error.message,code:error.code??'MATRIX_CREATION',...clone(location)}],...(error.reference?{dependency:error.reference}:{})});};
 if(!entries.length)reject({key:stableId(context.operationId+'|empty'),heading:'未提供表单',tableId:null,recordId:stableId(context.operationId+'|empty-record'),raw:blocks.cells??'',lines:[],records:[]},Error('回复没有可读取的表单条目'));
 for(const entry of entries)if(counts.get(entry.heading)>1)reject(entry,Error('分组重复，须合并为一份记录：'+entry.heading));else if(headingErrors.has(entry.heading))reject(entry,headingErrors.get(entry.heading));else remaining.push(entry);
 let result=null;
 while(remaining.length){
  try{
   const ids=Object.fromEntries(remaining.map(e=>[e.heading,e.recordId]));
   result=acceptMatrixSheetBatch(context,snapshot,{blocks:{...blocks,cells:remaining.map(e=>e.raw).join('\n'),extra:''},parsed,partition:true,recordIds:ids,newGroups:new Set(remaining.filter(e=>e.sourceHeading||newGroups.has(e.heading)).map(e=>e.heading))});
   validateMatrixProposal(result.proposal,snapshot,{mode:context.mode,kind:context.kind==='character'&&result.proposal.matrix.binding?.entityId?'character':'world'});
   break;
  }catch(error){
   const location=error.formLocation??{},blocked=error.blockedHeadings??[];
   const bad=remaining.filter(e=>blocked.includes(e.heading)||location.heading===e.heading||location.tableId===e.tableId&&location.recordId===e.recordId||result?.groups?.find(g=>g.heading===e.heading)?.records.some(r=>r.tableId===location.tableId&&r.recordId===location.recordId));
   // An unlocalized protocol or infrastructure failure must remain visible.
   if(!bad.length)throw error;
   for(const entry of bad){reject(entry,error);remaining.splice(remaining.indexOf(entry),1);}result=null;
  }
 }
 if(!result)result={proposal:{name:((parsed.title??blocks.title??'').split('|')[0]??'').trim()||'待修创作',summary:parsed.body_normalized??blocks.body??'',unresolved:[],matrix:{changes:[]}},parsed,workbook:{format:'tisya.foundation-workbook/1',catalogVersion:context.catalog.version,records:[],revision:0},bindings:[],groups:[]};
 const accepted=remaining.map(entry=>({...clone(entry),records:clone(result.groups?.find(g=>g.heading===entry.heading)?.records??[{tableId:entry.tableId,recordId:entry.recordId}])}));
 const warnings=(blocks.extra??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(message=>({message:message.replace(/^(?:建议|优化|待补)[：:|]\s*/,''),severity:'suggestion'}));
 return {...result,acceptance:{accepted,acceptedCount:accepted.length,pending,warnings,rawCells:blocks.cells??''}};
}

// A place sometimes arrives with the next *unused* code instead of its
// bare heading. Treat it as a new row only with a fresh explicit name, a
// visible predecessor, no competing local place and no reserved number.
// The model's code is never used as a record ID or installed in the index.
function freshPlaceGroup(context,state,section,sections){
 if(!context.formNumbers||!/^Pl\d+$/.test(section.heading))return null;
 const id='T_STATIC_PLACES',index=formNumberIndex(state)['$'+id];
 const template=context.catalog.templates.find(t=>t.id===id);
 if(!template||!index?.last||index.prefix!=='Pl'||section.heading!=='Pl'+String(index.last+1).padStart(2,'0'))return null;
 const prior='Pl'+String(index.last).padStart(2,'0');
 if(!context.references.some(r=>r.tableId===id&&r.formCode===prior))return null;
 if(sections.some(s=>matrixNewHeading(s.heading)?.label===template.label))return null;
 const name=normalizeIdentityName(/^3[：:]\s*(.+)$/.exec(section.lines[0])?.[1]??'');
 if(!name||['?','~','!','无','""'].includes(name)||context.references.some(r=>r.tableId===id&&
   [r.name,...(r.aliases??[])].some(label=>normalizeIdentityName(label)===name)))return null;
 return {label:template.label,number:'1'};
}
function acceptMatrixSheetBatch(context,snapshot,{blocks,parsed={},partition=false,newGroups=new Set(),recordIds={},collectErrors=false}){
 const issues=[],deferState={value:false},capture=(error,location={})=>issues.push(formIssue(error,location)),checkpoint=()=>{if(!collectErrors||!deferState.value)throwFormIssues(issues);};
 check(plain(blocks),'简表需要已解析的回复区块');
 const cellText=context.task==='main'?(blocks.cells??'').split(/\r?\n/).map(line=>stripParagraphEvidence(line).trimEnd()).join('\n'):(blocks.cells??'');
 const sections=sheetSections(cellText,{context}),engine=createSheetEngine(context.catalog,v=>typeof v==='string'),rows=[],counts=new Map(),selections=[],seenRecords=new Set();
 check(sections.length<=500,'创作表单记录过多');
 for(const section of sections){
  if(section.sourceHeading)newGroups.add(section.heading);
  try{const candidates=existingRecordCandidates(context,section.heading);check(candidates.length<=1,ambiguousExistingHeading(section.heading));const existing=candidates[0];let t,number,recordId;
  if(existing){check(context.mode==='revise','新增创作不能覆盖已有记录');t=context.catalog.templates.find(t=>t.id===existing.tableId);check(t,'本次未开放该表修订：'+section.heading);recordId=existing.recordId;}
  else {const match=matrixNewHeading(section.heading)??context.archiveParticipantGroups?.get(section.heading)??freshPlaceGroup(context,snapshot.state,section,sections);check(match,(context.formNumbers?'表单标题须使用已有记录ID或新增表ID：':'表单标题须为已登记的表ID：')+section.heading);t=context.catalog.templates.find(t=>t.label===match.label);check(t,'表单未登记：'+match.label);number=match.number;
   // A reply may contain only the changed groups. Keep its literal key for references and replay.
   if(!partition&&context.task!=='main'){
    const expected=(counts.get(t.id)??0)+1;
    check(number===String(expected),'同表记录须从1连续编号：'+section.heading);
    counts.set(t.id,expected);
   }
   recordId=(Object.hasOwn(recordIds,section.heading)?recordIds[section.heading]:undefined)??stableId(context.operationId+'|'+t.id+'|'+number);}
  const identity=t.id+'#'+recordId;check(!seenRecords.has(identity),'同一记录重复，请合并为一个分组：'+section.heading);seenRecords.add(identity);
  const made=engine.create(t.id),keys=[],seenKeys=new Set();
  for(const [index,line]of section.lines.entries()){
   let field;
   try{
    const parsed=matrixInputLine(t,line,{stripEvidence:false});field=parsed.field;
    check(!seenKeys.has(field.key),'字段重复，请合并为一次填写：'+field.label);
    seenKeys.add(field.key);section.lines[index]=fieldRow(t,field)+'{'+parsed.raw+'}';keys.push(field.key);
   }catch(error){
    error.formLocation??={tableId:t.id,heading:section.heading,...(field?{field:field.key,label:field.label}:{})};
    if(!collectErrors)throw error;capture(error);
   }
  }
  if(collectErrors&&!keys.length)continue;check(keys.length,'不创建没有字段的记录：'+section.heading);selections.push({recordId:made.id,keys,heading:section.heading});rows.push({tableId:t.id,recordId,workbookId:made.id,heading:section.heading,existing:!!existing,values:{},states:{}});
  }catch(error){error.formLocation??={heading:section.heading};if(!collectErrors)throw error;capture(error);}
 }
 checkpoint();
 if(partition){for(const [index,selection]of selections.entries())try{const ticket=engine.requestWorkbook([selection]);engine.accept(ticket.token,['【'+sections[index].heading+'】',...sections[index].lines].join('\n'));}catch(error){error.formLocation??={heading:sections[index].heading};throw error;}}
 else {const ticket=engine.requestWorkbook(selections);engine.accept(ticket.token,sections.flatMap(s=>['【'+s.heading+'】',...s.lines]).join('\n'));}
 for(const row of rows){try{
  row.raw=engine.values(row.workbookId).values;
  // Only a self-attributed belief can serve as its own verbatim caption.
  if(context.task==='main'&&!row.existing&&row.tableId==='T_DYN_COGNITION'&&!Object.hasOwn(row.raw,'name')){
   const {subject_ref:actor,subjective_belief:belief}=row.raw;
   if(actor&&belief?.startsWith(actor+'认为')&&belief.length>actor.length+2&&!/[<>【】]/u.test(belief)){
    row.raw.name=belief;
   }
  }
  const previous=row.existing?snapshot.state.tables[row.tableId]?.[row.recordId]?.values:null;
  row.name=String(row.raw.name??row.raw.label??row.raw.title??row.raw.instance_name??previous?.name??previous?.label??previous?.title??previous?.instance_name??'').trim();
  if(context.enforceDialogueAttribution&&row.tableId==='T_DYN_EVENTS'&&row.raw.exact_dialogues!==previous?.exact_dialogues)check(!unattributedDialogue(row.raw.exact_dialogues),'关键原话台词须逐句注明说话人；归属不明请标说话人未明，原句保持不变');
  check(Object.keys(row.raw).length,'不创建所有字段均未知的空记录：'+row.heading);
  if(row.tableId==='T_STATIC_WORLDS')check(row.name,'世界身份需要明确名称：'+row.heading);
  const definitionName=(namedIdentityTable(row.tableId))||FIRST_MENTION_TABLES.has(row.tableId)||row.tableId==='T_DYN_SCENE_SPACE';
  const reusable=(row.tableId==='T_DYN_EVENTS'||permitsIdentityReuse(context.task)&&Object.hasOwn(OBJECT_IDENTITY_FIELDS,row.tableId));
  if(definitionName&&!row.existing&&row.name&&!usesStateName(context,row)&&!reusable&&!(permitsIdentityReuse(context.task)&&reusesNamedRow(context,row.tableId)))check(!context.references.some(r=>r.tableId===row.tableId&&((normalizeIdentityName(r.name)===normalizeIdentityName(row.name)||(r.aliases??[]).some(a=>normalizeIdentityName(a)===normalizeIdentityName(row.name))))),'【'+row.heading+'】已有同名记录，请明确选择修订对象：'+row.name);
  if(row.existing&&ownedTable(context.schemas[row.tableId]))row.owner=Object.fromEntries([...ownerKeys].filter(k=>Object.hasOwn(previous??{},k)).map(k=>[k,previous[k]]));
 }catch(error){error.formLocation??={tableId:row.tableId,recordId:row.recordId,heading:row.heading};if(!collectErrors)throw error;capture(error);}}
 checkpoint();
 deferState.value=true;
 // Identity tables are sparse patches keyed by a visible, unique name. Other
 // tables can legitimately contain separate same-name rows.
 if(permitsIdentityReuse(context.task)){
  // Resolve an explicit character's own dossier before the generic name index
  // can also find its entity and live state. Only a unique same-batch match
  // may use the existing typed origin path. Never bind on name alone.
  for(const row of rows){
   if(row.tableId!=='T_SYS_ENTITIES'||!['人物','角色','character'].includes(row.raw.kind)||
      !row.name||row.raw.origin_record_ref!==row.name)continue;
   const matches=rows.filter(r=>r.tableId==='T_CHAR_DOSSIER'&&r.name===row.name);
   if(matches.length!==1)continue;
   row.raw.kind='character';
   row.raw.origin_record_ref=snapshot.state.schema.T_CHAR_DOSSIER.label;
  }
  // An explicit new character has a distinct dossier and actor even
  // when another visible character shares its name.
  const named=new Map();
  for(const row of rows)if(!row.existing&&!(row.tableId==='T_CHAR_DOSSIER'&&newGroups.has(row.heading))&&row.name&&reusesNamedRow(context,row.tableId)&&!((row.tableId==='T_STATIC_PLACES')&&row.raw.parent_place_ref)){
   const matches=context.references.filter(r=>r.tableId===row.tableId&&!((row.tableId==='T_SYS_ENTITIES')&&row.raw.kind&&snapshot.state.tables.T_SYS_ENTITIES?.[r.recordId]?.values.kind&&row.raw.kind!==snapshot.state.tables.T_SYS_ENTITIES[r.recordId].values.kind&&!['unclassified'].includes(snapshot.state.tables.T_SYS_ENTITIES[r.recordId].values.kind))&&((normalizeIdentityName(r.name)===normalizeIdentityName(row.name)||(r.aliases??[]).some(a=>normalizeIdentityName(a)===normalizeIdentityName(row.name)))));
   check(matches.length<=1,'同表名称有重名，请使用已有记录完整标题：'+row.name);
   const key=row.tableId+'#'+((normalizeIdentityName(row.name))),previous=matches[0]??named.get(key);
   if(previous){row.recordId=previous.recordId;row.existing=!!snapshot.state.tables[row.tableId]?.[row.recordId];if((previous.name)&&row.raw.name){row.raw.name=previous.name;row.name=previous.name;}}
   named.set(key,row);
  }
 }
 // Build the canonical actor links before resolving references to newly created
 // people. These IDs are private to this draft and stable across save retries.
 const generated=[],actors=[],generatedParents=new Map(),identityOrigins=[],generatedIdentities=[];
 const referenceText=value=>normalizeIdentityName(String(value??'').replace(/〔\d+〕$/,'').replace(/(^|／)已有[：:]/,'$1'));
 const sameReference=(left,right)=>String(left??'').trim()!==''&&String(right??'').trim()!==''&&referenceText(left)===referenceText(right);
 const compatibleReference=(left,right)=>(sameReference(left,right));
 for(const row of rows.filter(r=>r.tableId==='T_CHAR_DOSSIER')){
  try{check(row.name,'【'+row.heading+'】人物档案需要显示名称；修订已有档案请使用本轮编号，或补写显示名称行');const schema=snapshot.state.schema.T_SYS_ENTITIES;check(schema,'人物主体表尚未登记');
  let existingEntity;if(row.existing){const entityId=characterEntityForDossier(snapshot.state,row.recordId);existingEntity=entityId?[entityId,snapshot.state.tables.T_SYS_ENTITIES[entityId]]:undefined;}
  if(!existingEntity&&permitsIdentityReuse(context.task)){
   const stored=newGroups.has(row.heading)?[]:context.references.filter(r=>r.tableId==='T_SYS_ENTITIES'&&r.name===row.name).map(r=>({recordId:r.recordId,values:snapshot.state.tables.T_SYS_ENTITIES[r.recordId].values,pending:false}));
   // An explicit object registration and its character dossier may share one
   // reply in either order. Reuse that unique pending subject instead of
   // manufacturing a second actor and making every later reference ambiguous.
   const pending=rows.filter(r=>r.tableId==='T_SYS_ENTITIES'&&!r.existing&&r.name===row.name).map(r=>({recordId:r.recordId,values:r.raw,pending:true}));
   const prior=context.references.find(r=>r.tableId==='T_CHAR_DOSSIER'&&r.recordId===row.recordId),dossierReferences=new Set([row.heading,(snapshot.state.schema.T_CHAR_DOSSIER?.label??'T_CHAR_DOSSIER')+'／'+row.name,prior?.display,prior?.legacyDisplay].filter(Boolean));
   const candidates=[...stored,...pending].filter(r=>{
    if(!['unclassified','character'].includes(r.values.kind))return false;
    const origin=String(r.values.origin_record_ref??'').trim();
    // A pre-filled origin is safe only when it names this exact dossier. An
    // unrelated or unresolved origin never becomes permission to merge actors.
    return !origin||r.pending&&(origin===snapshot.state.schema.T_CHAR_DOSSIER?.label||[...dossierReferences].some(reference=>sameReference(reference,origin)));
   });
   check(candidates.length<=1,'人物主体重名，请先明确对应记录：'+row.name);
   if(candidates.length)existingEntity=[candidates[0].recordId,{values:candidates[0].values,pending:candidates[0].pending}];
  }
  const entityId=existingEntity?.[0]??stableId(context.operationId+'|actor|'+row.recordId),values={};const has=k=>schema.fields.some(f=>f.key===k&&!f.read_only&&!f.alias_of);if(has('kind'))values.kind='character';if(has('name'))values.name=row.name;
  if(!existingEntity?.[1].values.origin_record_ref&&has('origin_record_ref')&&snapshot.state.schema.M_FIELD_REFERENCES){const link=stableId(context.operationId+'|origin|'+row.recordId);values.origin_record_ref=link;generated.push({tableId:'M_FIELD_REFERENCES',recordId:link,values:characterOriginValues(entityId,row.recordId)});}
  if(partition&&!existingEntity?.[1].pending&&existingEntity?.[1].values.origin_record_ref){
   const link=existingEntity[1].values.origin_record_ref,origin=characterOrigin(snapshot.state,entityId);
   check(existingEntity[1].values.kind==='character'&&origin?.originId===link&&origin.dossierId===row.recordId,'既有人物的稳定身份引用不一致');
   // Identity coordinates are reusable; live character attributes are not an
   // author definition and must never be silently copied into the worldbook.
   generated.push({tableId:'T_SYS_ENTITIES',recordId:entityId,values:{kind:'character',origin_record_ref:link}});
   generated.push({tableId:'M_FIELD_REFERENCES',recordId:link,values:characterOriginValues(entityId,row.recordId)});
  }
  if(existingEntity?.[1].pending&&has('kind')&&existingEntity[1].values.kind!==values.kind){const pendingRow=rows.find(row=>row.tableId==='T_SYS_ENTITIES'&&row.recordId===entityId);pendingRow.raw.kind=values.kind;existingEntity[1].values.kind=values.kind;}
  if(!existingEntity||values.origin_record_ref)generated.push({tableId:'T_SYS_ENTITIES',recordId:entityId,values});actors.push({tableId:'T_SYS_ENTITIES',recordId:entityId,name:row.name,display:(schema.label??'主体')+'／'+row.name,dossierId:row.recordId});
  if(snapshot.state.schema.T_CHAR_DOSSIER.fields.some(f=>f.key==='entity_ref'))row.values.entity_ref=entityId;}catch(error){error.formLocation??={tableId:row.tableId,recordId:row.recordId,heading:row.heading};if(!collectErrors)throw error;capture(error);}
 }
 checkpoint();
 const eventKey=value=>String(value??'').trim().replace(/^e(?=\d+$)/i,'');
 {
  // The timeline presents stored 01 as e01. Accept that displayed identifier
  // when editing, and reserve it when assigning the next code to a new event.
  const codes=eventCodes(snapshot.state),used=new Set([...codes.values()].map(eventKey));let next=Math.max(0,...[...used].filter(x=>/^\d+$/.test(x)).map(Number))+1;
  for(const row of rows.filter(r=>r.tableId==='T_DYN_EVENTS'))try{
   const requested=row.raw.short_code;
   if(requested){const matches=context.references.filter(r=>r.tableId===row.tableId&&eventKey(codes.get(r.recordId))===eventKey(requested));check(matches.length===1,'事件编号不存在或不唯一，请引用已有编号；新事件省略编号：'+requested);check(!row.existing||row.recordId===matches[0].recordId,'事件编号与所选记录不一致');row.recordId=matches[0].recordId;row.existing=true;}
   const code=codes.get(row.recordId)??String(next++).padStart(2,'0');codes.set(row.recordId,code);used.add(code);row.legacyName=row.name;row.name=code;row.raw.short_code=code;
   if(!row.existing&&!row.raw.title)row.raw.title='事件'+code;
  }catch(error){error.formLocation??={heading:row.heading};if(!collectErrors)throw error;capture(error);}
 }
 checkpoint();
 const references=[...context.references,...rows.map(r=>({tableId:r.tableId,recordId:r.recordId,name:r.name,legacyName:r.legacyName,eventCode:r.tableId==='T_DYN_EVENTS'?r.raw.short_code:undefined,display:r.heading})),...actors];
 const markers=['?','~','!','∅','—'];
 function tableId(raw){const matches=context.catalog.templates.filter(t=>t.label===raw||t.id===raw);check(matches.length===1,'表名不存在或不唯一：'+raw);return matches[0].id;}
 const numberedValue=text=>/^(【[a-z]+[0-9０-９]+】|［[a-z]+[0-9０-９]+］|\[[a-z]+[0-9０-９]+\])\s*(.*)$/iu.exec(text);
 function reference(raw,target,source){
  if(context.formNumbers&&target==='T_STATIC_PLACES'){
   const match=numberedValue(raw);
   if(match){
    const code=asciiFormDigits(sheetHeading(match[1])),name=match[2].trim();
    const hits=references.filter(r=>r.tableId===target&&r.formCode===code);
    check(hits.length===1&&(!name||hits[0].name===name),'地点编号不存在或与地点名称不符：'+code);
    return hits[0];
   }
  }
  if(raw==='同场景地点'&&target==='T_STATIC_PLACES'){
   const scenes=rows.filter(r=>r.tableId==='T_DYN_SCENE_SPACE'&&typeof r.raw.place_ref==='string'&&r.raw.place_ref!=='同场景地点');
   check(scenes.length===1,'同场景地点需要本批唯一且明确填写地点的场景；多个场景请填写具体地点');
   return reference(scenes[0].raw.place_ref,target,source);
  }
  const displayedEventCode=r=>r.tableId==='T_DYN_EVENTS'&&/^e?\d+$/i.test(String(raw).trim())&&eventKey(r.eventCode??r.name)===eventKey(raw);
  const targets=[target].flat().filter(Boolean),labelTargets=(targets.length?targets:Object.keys(snapshot.state.schema)).filter(id=>snapshot.state.schema[id]?.label===raw);
  // A forward reference may name only its target table. Resolve it solely from
  // this batch and only when the source object and target record share one
  // unique visible name; never infer from row order or stored same-name rows.
  if(source?.row&&labelTargets.length===1){
   const wanted=normalizeIdentityName(source.row.name),local=rows.filter(row=>row.tableId===labelTargets[0]&&normalizeIdentityName(row.name)===wanted);
   if(wanted&&local.length===1)return local[0];
  }
  // Only references, never new headings, need a discriminator for peers.
  const local=localSelector(context,raw);
  const selector=local?.heading??(context.formNumbers?formSelector(raw):null);
  if(local&&!local.number)check(rows.filter(row=>!row.existing&&row.tableId===local.template.id).length+
    context.references.filter(r=>r.tableId===local.template.id&&r.cellGroup).length===1,'同表新增引用须唯一，请标明出现次序：'+raw);
  const decorated=normalizedExistingHeading(raw),numbered=matrixNewHeading(selector??raw);
  const qualified=numbered&&context.catalog.templates.some(template=>template.label===numbered.label);
  // These two scalar fields can echo a visible record number without brackets.
  // Keep literal names in the same candidate set so a collision stays ambiguous.
  const bareCode=context.task==='main'&&context.formNumbers&&(
   (source?.row.tableId==='T_DYN_SCENE_PARTICIPANTS'&&source.field==='scene_ref'&&target==='T_DYN_SCENE_SPACE')||
   (source?.row.tableId==='T_DYN_COGNITION'&&source.field==='supersedes_ref'&&target==='T_DYN_COGNITION')
  )&&/^[A-Za-z]+[0-9]+$/.test(raw);
  // The scene projection starts with this sentence after its code. An
  // exact echo can identify a scene only via its visible pre-turn place.
  // Retain competing literal names so that ambiguity never selects a row.
  const sceneEcho=context.task==='main'&&context.formNumbers&&target==='T_DYN_SCENE_SPACE'&&
   source?.row.tableId==='T_DYN_SCENE_PARTICIPANTS'&&source.field==='scene_ref'&&/^当前场景在(.+)。$/.exec(raw);
  const placeIds=sceneEcho&&new Set(context.references.filter(r=>r.tableId==='T_STATIC_PLACES'&&r.name===sceneEcho[1]).map(r=>r.recordId));
  let candidates=references.filter(r=>{
   if(sceneEcho&&r.tableId===target&&r.formCode){
    const scene=snapshot.state.tables[target]?.[r.recordId],field=snapshot.state.schema[target].fields.find(f=>f.key==='place_ref');
    if(field&&scene&&placeIds.has(scene.values.place_ref)&&matrixFieldVisible(field,scene,context.scope,target,snapshot.state,r.recordId))return true;
   }
   if(bareCode&&r.tableId===target&&r.formCode===raw)return true;
   if(selector){
    if(!numbered)return r.formCode===selector;
    const group=r.cellGroup??(r.display&&matrixNewHeading(r.display));
    return !!group&&group.label===numbered.label&&group.number===numbered.number;
   }
   if(decorated)return [r.display,r.legacyDisplay].includes(decorated);
   if(qualified&&r.display){
    const display=matrixNewHeading(r.display);
    if(display&&display.label===numbered.label&&display.number===numbered.number)return true;
   }
   return displayedEventCode(r)||((normalizeIdentityName(r.name)===normalizeIdentityName(raw)||(r.aliases??[]).some(a=>normalizeIdentityName(a)===normalizeIdentityName(raw))))||r.legacyName===raw||r.display===raw||r.legacyDisplay===raw||raw===(snapshot.state.schema[r.tableId]?.label+'／'+r.name);
  });
  const visible=(tableId,recordId)=>references.find(r=>r.tableId===tableId&&r.recordId===recordId)??null;
  function characterView(row,wanted){
   let entity=null,actor=null;
   // A numbered character origin link is usable only through both visible
   // endpoints and the owner's exact, active link. Never infer from the ordinal.
   if(selector&&row.tableId==='M_FIELD_REFERENCES'&&wanted==='T_SYS_ENTITIES'){
    const link=snapshot.state.tables.M_FIELD_REFERENCES?.[row.recordId]?.values;
    if(link?.owner_table!=='T_SYS_ENTITIES'||link.owner_field!=='origin_record_ref'||link.target_table!=='T_CHAR_DOSSIER'||link.reference_kind!=='record')return null;
    const owner=visible('T_SYS_ENTITIES',link.owner_row_uuid);
    if(!owner||!visible('T_CHAR_DOSSIER',link.target_row_uuid)||snapshot.state.tables.T_SYS_ENTITIES[owner.recordId]?.values.origin_record_ref!==row.recordId)return null;
    return characterOrigin(snapshot.state,owner.recordId)?.originId===row.recordId?owner:null;
   }
   if(row.tableId==='T_SYS_ENTITIES')entity=row;
   else if(row.tableId==='T_CHAR_DOSSIER'){
    actor=actors.find(a=>a.dossierId===row.recordId)??null;
    const entityId=actor?.recordId??characterEntityForDossier(snapshot.state,row.recordId);
    entity=entityId?visible('T_SYS_ENTITIES',entityId):null;
   }else if(row.tableId==='T_DYN_ENTITY_STATE'){
    const projection=characterProjection(snapshot.state,row.tableId,row.recordId);
    entity=projection?visible(projection.tableId,projection.recordId):null;
   }
   if(!entity)return null;
   if(wanted==='T_SYS_ENTITIES')return entity;
   if(wanted!=='T_CHAR_DOSSIER')return null;
   actor??=actors.find(a=>a.recordId===entity.recordId)??null;
   const dossierId=actor?.dossierId??characterDossierId(snapshot.state,entity.recordId);
   return dossierId?visible('T_CHAR_DOSSIER',dossierId):null;
  }
  const applyTargets=rows=>{
   if(targets.length)rows=rows.map(row=>{
    if(targets.includes(row.tableId))return row;
    for(const wanted of targets){const mapped=characterView(row,wanted);if(mapped)return mapped;}
    return row;
   });
   else if(!/[／#]/.test(raw))rows=rows.map(row=>characterView(row,'T_SYS_ENTITIES')??row);
   return rows.filter(r=>!target||targets.includes(r.tableId));
  };
  const anchoredTargets=rows=>{
   const mapped=applyTargets(rows);
   if(targets.length===1&&targets[0]==='T_SYS_ENTITIES'){
    const dossiers=[...new Map(rows.filter(row=>row.tableId==='T_CHAR_DOSSIER').map(row=>[row.recordId,row])).values()];
        if(dossiers.length===1){
     const anchor=characterView(dossiers[0],'T_SYS_ENTITIES');
          if(anchor){const selected=[...new Map(mapped.filter(row=>row.tableId==='T_SYS_ENTITIES'&&row.recordId===anchor.recordId).map(row=>[row.tableId+'#'+row.recordId,row])).values()];if(selected.length===1)return selected;}
    }
   }
   return mapped;
  };
  let unique=[...new Map(anchoredTargets(candidates).map(r=>[r.tableId+'#'+r.recordId,r])).values()];
    // Exact stored headings always win. Decorated same-batch origin spellings
  // are only a zero-match fallback, never a way to merge exact duplicates.
  if((!unique.length&&decorated)){
   const sameBatch=rows.filter(row=>!row.existing&&row.name&&decorated===(context.catalog.templates.find(t=>t.id===row.tableId)?.label+'／已有：'+row.name+'〔1〕'));
   unique=[...new Map(anchoredTargets(sameBatch).map(row=>[row.tableId+'#'+row.recordId,row])).values()];
  }
  if((!unique.length&&!selector&&!decorated&&!qualified)){
   candidates=references.filter(r=>compatibleReference(r.name,raw)||(r.aliases??[]).some(a=>compatibleReference(a,raw))||compatibleReference(r.legacyName,raw)||compatibleReference(r.display,raw)||compatibleReference(r.legacyDisplay,raw)||compatibleReference(snapshot.state.schema[r.tableId]?.label+'／'+r.name,raw));
   unique=[...new Map(anchoredTargets(candidates).map(r=>[r.tableId+'#'+r.recordId,r])).values()];
  }
  if((target==='M_UNITS')&&unique.length>1&&unique.every(r=>r.name===raw)){const local=unique.filter(r=>unitValues(r).scope_world_id===unitScope());if(local.length)unique=local;}
  if(unique.length===1)return unique[0];
  // A holding and its transfer can point at each other. Some responses
  // compact that local reference to tra1 / ho1. Only resolve the precise
  // pair when no stored code or literal name can also denote that record.
  if(!unique.length&&newGroups.size&&context.task==='main'&&targets.length===1&&(
    source?.row.tableId==='T_DYN_HOLDINGS_INVENTORY'&&source.field==='last_transfer_ref'&&target==='T_DYN_TRANSFERS'||
    source?.row.tableId==='T_DYN_TRANSFERS'&&source.field==='holding_ref'&&target==='T_DYN_HOLDINGS_INVENTORY'
  )){
   const short=/^([a-z]+)([1-9]\d*)$/.exec(raw),table=context.catalog.templates.find(t=>t.id===target);
   if(short&&short[1]===table?.formId&&!context.references.some(r=>r.formCode?.toLowerCase()===raw)){
    const group=rows.find(row=>row.tableId===target&&newGroups.has(row.heading)&&row.heading===table.label+'／'+short[2]);
    if(group)return group;
   }
  }
  // A bare group ordinal is unambiguous only inside this reply and only when
  // the field already declares its target table. Never reinterpret names,
  // stored IDs, event codes or cross-table numbers as local group references.
  if(!unique.length&&/^[1-9]\d*$/.test(String(raw).trim())&&targets.length===1){
   const local=rows.filter(row=>row.tableId===targets[0]&&matrixNewHeading(row.heading)?.number===String(raw).trim());
   if(local.length===1)return local[0];
  }
  // Some transfers repeat the definition instead of the holding name.
  // Require both explicit identifiers on one new holding in this same batch.
  if(!unique.length&&context.task==='main'&&target==='T_DYN_HOLDINGS_INVENTORY'&&source?.row.tableId==='T_DYN_TRANSFERS'&&source.field==='holding_ref'&&!selector&&!qualified&&!decorated){
   const instance=source.row.raw.instance_ref;
   if(instance&&![raw,instance].some(value=>markers.includes(value)||/^\d+$|[【】／#]/u.test(value))){
    const pair=rows.filter(row=>!row.existing&&row.tableId===target&&row.raw.item_ref===raw&&row.raw.item_instance_ref===instance);
    if(pair.length===1)return pair[0];
   }
  }
  if((!unique.length)&&target==='M_UNITS'&&source){const unit=registerCommonUnit(source.row,raw,source.field);if(unit)return unit;}
  if(!unique.length&&!selector&&permitsIdentityReuse(context.task)&&targets.length===1&&FIRST_MENTION_TABLES.has(targets[0])&&source){
   const tableId=targets[0],schema=snapshot.state.schema[tableId];
   // Group selectors and unresolved coordinates are not new display names.
   check(schema&&raw.trim()&&!decorated&&!qualified&&!/[／#→]/.test(raw)&&!/^已有[：:]/.test(raw),'关联分组未找到，请核对对应记录：'+raw);
   const recordId=stableId(context.operationId+'|first-mention|'+digest(['world_ref','session_ref','branch_ref'].map(k=>context.scope?.[k]??null))+'|'+tableId+'|'+raw),values={name:raw};
   if(tableId==='T_SYS_ENTITIES'){delete values.name;values.instance_name=raw;values.kind='unclassified';}
   const change={tableId,recordId,values};generated.push(change);generatedIdentities.push(change);
   generatedParents.set(tableId+'#'+recordId,source.row.tableId+'#'+source.row.recordId);
   identityOrigins.push({tableId,recordId,parentTable:source.row.tableId,parentRecord:source.row.recordId,field:source.field});
   const ref={tableId,recordId,name:raw,display:schema.label+'／'+raw};references.push(ref);
   if(tableId==='T_CHAR_DOSSIER'){
    const reusable=(references.filter(r=>r.tableId==='T_SYS_ENTITIES'&&r.name===raw).filter(r=>{const v=snapshot.state.tables.T_SYS_ENTITIES?.[r.recordId]?.values??generated.find(g=>g.tableId===r.tableId&&g.recordId===r.recordId)?.values;return v&&!v.origin_record_ref&&['unclassified','character'].includes(v.kind);}));
    check(reusable.length<=1,'人物主体重名，请先明确对应记录：'+raw);
    const entityId=reusable[0]?.recordId??stableId(context.operationId+'|actor|'+recordId),linkId=stableId(context.operationId+'|origin|'+recordId);
    const [entity,link]=characterOriginChanges({entityId,dossierId:recordId,originId:linkId});
    for(const child of [entity,link]){generated.push(child);generatedIdentities.push(child);generatedParents.set(child.tableId+'#'+child.recordId,tableId+'#'+recordId);identityOrigins.push({tableId:child.tableId,recordId:child.recordId,parentTable:source.row.tableId,parentRecord:source.row.recordId,field:source.field});}
    const actor={tableId:'T_SYS_ENTITIES',recordId:entityId,name:raw,display:'对象与实例注册／'+raw,dossierId:recordId};actors.push(actor);references.push(actor);
   }
   return ref;
  }
  const wanted=targets.map(id=>snapshot.state.schema[id]?.label??id).join('／'),found=[...new Set(candidates.map(r=>snapshot.state.schema[r.tableId]?.label??r.tableId))].join('／');
  const eventHint=!unique.length&&targets.length===1&&targets[0]==='T_DYN_EVENTS'&&/^e?\d+$/i.test(String(raw).trim())?'；若指本批新事件，请补上对应的【双层历史事件】分组，程序会按事件分组顺序编号':'';
  throw Object.assign(Error('关联名称不存在、重名或表不匹配：'+raw+(wanted?'；需要 '+wanted:'')+(found?'；实际为 '+found:'')+eventHint),{code:'FORM_REFERENCE',reference:raw,target,actualTables:candidates.map(r=>r.tableId)});
 }
 // Owner and axis IDs, when supplied, retain their normal matching rules.
 // A numbered group can also carry just the visible state name and new prose.
 for(const row of rows.filter(r=>usesStateName(context,r)))try{
  const ownerKey=stateOwners[row.tableId],ownerRaw=row.raw[ownerKey],axis=row.raw.field_key;
  check(!markers.includes(ownerRaw)&&!markers.includes(axis),'【'+row.heading+'】所属对象和状态字段键须明确，沿用原值时请省略该格');
  if(row.existing){
   const old=snapshot.state.tables[row.tableId][row.recordId].values;
   if(ownerRaw&&old[ownerKey])check(reference(ownerRaw,'T_SYS_ENTITIES',{row,field:ownerKey}).recordId===old[ownerKey],'【'+row.heading+'】所选状态与所属对象不符');
   if(axis&&old.field_key)check(normalizeIdentityName(axis)===normalizeIdentityName(old.field_key),'【'+row.heading+'】所选状态与字段键不符');
   continue;
  }
  if(ownerRaw&&(row.tableId==='T_DYN_ENTITY_STATE'||row.tableId==='T_DYN_ENTITY_GAUGES'&&axis))continue;
  const name=normalizeIdentityName(row.name);
  // Live-state references are headed by their owner, while a sparse numbered
  // patch still carries the mutable state name in the legacy coordinate.
  const named=context.references.filter(r=>r.tableId===row.tableId&&normalizeIdentityName(row.tableId==='T_DYN_ENTITY_STATE'?r.legacyName:r.name)===name);
  if(!named.length)continue;
  const owner=ownerRaw?reference(ownerRaw,'T_SYS_ENTITIES',{row,field:ownerKey}).recordId:null;
  const valuesOf=r=>snapshot.state.tables[row.tableId][r.recordId].values;
  const sameOwner=named.filter(r=>(!owner||valuesOf(r)[ownerKey]===owner)&&(!axis||normalizeIdentityName(valuesOf(r).field_key)===normalizeIdentityName(axis)));
  // Distinct bearers may have identically named conditions. Ended instances
  // remain in history when a new current condition with that name starts.
  if(!sameOwner.length)continue;
  let matches=sameOwner.filter(r=>valuesOf(r).validity!=='失效');
  if(!matches.length){
   if(!owner&&row.tableId!=='T_DYN_GLOBAL_GAUGES')check(false,'【'+row.heading+'】同名状态已失效，新状态请填写所属实体：'+row.name);
   continue;
  }
  if(row.tableId==='T_DYN_CONDITIONS'&&(row.raw.stacking_policy==='separate_instances'||matches.some(r=>valuesOf(r).stacking_policy==='separate_instances'))){
   // An explicitly separate effect can have several sources on one bearer.
   const sources=['source_event_ref','source_asset_ref'].filter(k=>row.raw[k]&&!markers.includes(row.raw[k]));
   if(sources.length){
    for(const key of sources){
     const target=snapshot.state.schema[row.tableId].fields.find(f=>f.key===key).ref;
     const id=reference(row.raw[key],target,{row,field:key}).recordId;
     matches=matches.filter(r=>valuesOf(r)[key]===id);
    }
    if(!matches.length&&owner)continue;
   }
  }
  check(matches.length===1,'【'+row.heading+'】存在多条同名状态，请补全所属对象或引用已有记录完整标题：'+row.name);
  const target=matches[0],groupRef=references.find(r=>r.tableId===row.tableId&&r.display===row.heading&&r.recordId===row.recordId);
  row.recordId=target.recordId;row.existing=true;
  if(row.tableId!=='T_DYN_ENTITY_STATE'){row.raw.name=target.name;row.name=target.name;}
  groupRef.recordId=target.recordId;groupRef.name=target.name;
 }catch(error){error.formLocation??={heading:row.heading,tableId:row.tableId};throw error;}
 if((permitsIdentityReuse(context.task))){
  const resolved=[],identityRows=rows.filter(r=>Object.hasOwn(OBJECT_IDENTITY_FIELDS,r.tableId)&&(!namedIdentityTable(r.tableId)||r.tableId==='T_STATIC_PLACES'&&r.raw.parent_place_ref));
  // Directed pairs are named before any attitude axis is resolved. The second
  // pass keeps all other identity consumers on the existing unified path.
  for(const relationPass of [true,false])for(const row of identityRows.filter(r=>(r.tableId==='T_DYN_RELATIONS_PACTS')===relationPass))try{
   const relation=row.tableId==='T_DYN_RELATIONS_PACTS',old=snapshot.state.tables[row.tableId]?.[row.recordId]?.values??{},holding=(row.tableId==='T_DYN_HOLDINGS_INVENTORY'),merged={...old,...row.raw},namedHolding=(holding)&&!merged.item_instance_ref&&!merged.holding_end,keys=row.tableId==='T_STATIC_PLACES'?['name','parent_place_ref']:namedHolding?['item_ref','instance_name']:OBJECT_IDENTITY_FIELDS[row.tableId],optional=new Set(OBJECT_IDENTITY_OPTIONAL_FIELDS[row.tableId]??[]),terminal=OBJECT_IDENTITY_TERMINAL_VALUES[row.tableId],identity={};
   if(holding&&merged.holding_end)continue;
   for(const key of keys){
    const raw=row.raw[key],spec=snapshot.state.schema[row.tableId].fields.find(f=>f.key===key),target=spec?.ref;
    if(raw!==undefined)identity[key]=target?reference(raw,target,{row,field:key}).recordId:normalizeIdentityName(decode(raw,spec)[0]);
    else if(old[key]!==undefined&&old[key]!==null&&old[key]!=='')identity[key]=normalizeIdentityName(old[key]);
    else if(!optional.has(key))identity[key]=undefined;
   }
   if(keys.some(k=>!optional.has(k)&&(identity[k]===undefined||identity[k]===null||identity[k]===''))){if(relation||row.tableId==='T_CHAR_ANCHORS')check(false,'续接记录需要明确所属对象与身份字段：'+keys.join('、'));continue;}
   if(row.tableId==='T_CHAR_ANCHORS'&&row.raw.related_target_ref)identity.related_target_ref=reference(row.raw.related_target_ref,'T_SYS_ENTITIES',{row,field:'related_target_ref'}).recordId;
   if(row.existing&&relation)for(const key of keys)check(!old[key]||identity[key]===old[key],'已有关系不能改换主体或目标，请另建对应方向的关系');
   if(!row.existing){
    const matches=(candidates,valuesOf)=>{
     const exact=candidates.filter(r=>Object.entries(identity).every(([k,v])=>valuesOf(r,k)===v));if(exact.length)return exact;
     return candidates.filter(r=>Object.entries(identity).every(([k,v])=>optional.has(k)&&(valuesOf(r,k)===undefined||valuesOf(r,k)===null||valuesOf(r,k)==='')||valuesOf(r,k)===v));
    };
    const stored=r=>snapshot.state.tables[r.tableId]?.[r.recordId]?.values??{},candidates=context.references.filter(r=>r.tableId===row.tableId&&(!holding||!stored(r).holding_end)&&(!namedHolding||!stored(r).item_instance_ref));
    // A holding may have been opened before its physical instance was registered.
    // Only a visible reciprocal link proves the collision. Do not merge by name,
    // overwrite the former item definition or reopen an ended holding.
    if(holding&&context.task==='main'&&identity.item_instance_ref){
     const state=snapshot.state,T='T_DYN_TRANSFERS';
     const canRead=(table,id,key)=>matrixFieldVisible(state.schema[table].fields.find(f=>f.key===key),state.tables[table][id],context.scope,table,state,id);
     const conflict=candidates.some(r=>{
      const values=stored(r),id=values.last_transfer_ref,transfer=id&&state.tables[T]?.[id]?.values;
      return !values.item_instance_ref&&transfer?.holding_ref===r.recordId&&transfer.instance_ref===identity.item_instance_ref&&
       context.references.some(t=>t.tableId===T&&t.recordId===id)&&canRead(r.tableId,r.recordId,'last_transfer_ref')&&
       canRead(T,id,'holding_ref')&&canRead(T,id,'instance_ref');
     });
     check(!conflict,'同一物品实例的流转已关联现有持有记录，请用已有持有编号修订，不要重复新增。');
    }
    const all=matches(candidates,(r,k)=>snapshot.state.schema[row.tableId].fields.find(f=>f.key===k)?.ref?stored(r)[k]:normalizeIdentityName(stored(r)[k]));
    const live=matches(candidates.filter(r=>!terminal||!terminal.values.includes(stored(r)[terminal.field])),(r,k)=>snapshot.state.schema[row.tableId].fields.find(f=>f.key===k)?.ref?stored(r)[k]:normalizeIdentityName(stored(r)[k]));
    check(live.length<=1,'同表名称有重名，同一身份有多条旧记录，请使用已有完整分组标题：'+row.heading);
    check(live.length||!all.length,'同名记录已结束；如需修订或重开，请使用已有完整分组标题：'+row.name);
    const prior=live[0]??matches(resolved.filter(r=>r.tableId===row.tableId&&(!holding||!r.raw.holding_end)&&(!namedHolding||!r.raw.item_instance_ref)),(r,k)=>r.identity[k])[0];
    if(prior){const oldId=row.recordId;row.recordId=prior.recordId;row.existing=!!snapshot.state.tables[row.tableId]?.[row.recordId];for(const r of references)if(r.tableId===row.tableId&&r.recordId===oldId)r.recordId=row.recordId;for(const [k,v]of generatedParents)if(v===row.tableId+'#'+oldId)generatedParents.set(k,row.tableId+'#'+row.recordId);for(const o of identityOrigins)if(o.parentTable===row.tableId&&o.parentRecord===oldId)o.parentRecord=row.recordId;}
   }
   row.identity=identity;resolved.push(row);
   if(relation){const name=id=>references.find(r=>r.tableId==='T_SYS_ENTITIES'&&r.recordId===id)?.name??id;row.name=name(identity.subject_ref)+' → '+name(identity.target_ref);row.raw.name=row.name;const ref=references.find(r=>r.display===row.heading);if(ref){ref.legacyName=ref.name;ref.name=row.name;ref.aliases=[...new Set([...(ref.aliases??[]),row.name,row.name.replace(/\s*→\s*/g,'→')])];}}
  }catch(error){error.formLocation??={heading:row.heading};throw error;}
 }
 // All unit consumers resolve through the same reference registry. Definitions
 // are draft changes and become durable only with their owning form transaction.
 function unitScope(){
  const worlds=Object.keys(snapshot.state.tables.T_STATIC_WORLDS??{}),pending=rows.filter(r=>r.tableId==='T_STATIC_WORLDS'),active=context.scope?.world_ref;
  return active&&(worlds.includes(active)||pending.some(r=>r.recordId===active))?active:pending.length===1?pending[0].recordId:worlds.length===1?worlds[0]:'GLOBAL';
 }
 function unitValues(ref){
  const pending=rows.find(r=>r.tableId==='M_UNITS'&&r.recordId===ref.recordId),values={...snapshot.state.tables.M_UNITS?.[ref.recordId]?.values,...pending?.raw,...generated.find(r=>r.tableId==='M_UNITS'&&r.recordId===ref.recordId)?.values};
  if(pending&&!pending.existing&&!Object.hasOwn(values,'scope_world_id'))values.scope_world_id=unitScope();
  else if(pending?.raw.scope_world_id&&values.scope_world_id!=='GLOBAL'){const world=references.find(r=>r.tableId==='T_STATIC_WORLDS'&&(r.name===values.scope_world_id||r.display===values.scope_world_id));if(world)values.scope_world_id=world.recordId;}
  return values;
 }
 function registerCommonUnit(row,raw,field){
  const definition=commonUnit(raw);if(!definition)return null;
  const world=unitScope();
  let matches=references.filter(r=>r.tableId==='M_UNITS').filter(r=>{const u=unitValues(r);return commonUnit(r.name)?.label===definition.label&&u.dimension===definition.dimension&&(u.custom_dimension??null)===(definition.customDimension??null)&&(!u.scope_world_id||['GLOBAL',world].includes(u.scope_world_id));});
  matches=[...new Map(matches.map(r=>[r.recordId,r])).values()];
  const local=matches.filter(r=>unitValues(r).scope_world_id===world);if(local.length)matches=local;
  check(matches.length<=1,'当前世界有多个同名单位，请指定已登记单位全名：'+raw);if(matches.length)return matches[0];
  const recordId=stableId(context.operationId+'|common-unit|'+digest(context.scope??{})+'|'+world+'|'+definition.label),values={scope_world_id:world,label:definition.label,dimension:definition.dimension};
  if(definition.customDimension)values.custom_dimension=definition.customDimension;
  const worldRow=snapshot.state.tables.T_STATIC_WORLDS?.[world]?.values;
  const calendars=Object.entries(snapshot.state.tables.M_CALENDAR_RULES??{}).filter(([id,r])=>world!=='GLOBAL'&&(worldRow?.calendar_id?id===worldRow.calendar_id:r.values.world_ref===world));
  if(definition.component&&calendars.length===1&&calendars[0][1].values.world_ref===world)Object.assign(values,{calendar_ref:calendars[0][0],time_component:definition.component});
  const change={tableId:'M_UNITS',recordId,values};generated.push(change);generatedIdentities.push(change);generatedParents.set('M_UNITS#'+recordId,row.tableId+'#'+row.recordId);
  identityOrigins.push({tableId:'M_UNITS',recordId,parentTable:row.tableId,parentRecord:row.recordId,field});
  const ref={tableId:'M_UNITS',recordId,name:definition.label,display:'单位定义／'+definition.label};references.push(ref);return ref;
 }

 function quantityUnit(row,raw,field){

  try{return reference(raw,'M_UNITS',{row,field}).recordId;}catch(error){if(error.code==='FORM_REFERENCE'&&!references.some(r=>r.tableId==='M_UNITS'&&r.name===raw))error.message+='；自定义单位请在本轮【un】填写单位显示名和量纲后引用';throw error;}
 }
 const attach=(parent,field,child)=>{const schema=context.schemas[child.tableId];if(!schema||!ownedTable(schema))return;const metadata={...(schema.fields.some(f=>f.key==='owner_table')?{owner_table:parent.tableId}:{owner_form:parent.tableId}),owner_row_uuid:parent.recordId,owner_field:field.key};if(child.owner)check(digest(child.owner)===digest(metadata),'同一子表不能归属两个字段：'+child.heading);child.owner=metadata;};
 function inlineChild(row,spec,raw){
  const target=spec.ref;if(!Object.hasOwn(inlineChildHints,target)||target==='M_LIST_VALUES'||!['REF','CHILD_REF'].includes(spec.type))return null;
  // An explicit old group or registered child name still goes through the
  // original reference codec, including old saved replies and author tasks.
  const alternate=normalizedExistingHeading(raw);
  if(references.some(r=>r.tableId===target&&(!!alternate&&[r.display,r.legacyDisplay].includes(alternate)||compatibleReference(r.display,raw)||compatibleReference(r.legacyDisplay,raw)||compatibleReference(r.name,raw)||(target==='M_WORLD_TIME')&&compatibleReference(snapshot.state.schema[target].label+'／'+r.name,raw))))return null;
  const childSchema=snapshot.state.schema[target];check(childSchema,'填写所需子表尚未登记');
  const owned=Object.entries(snapshot.state.tables[target]??{}).filter(([,r])=>r.values.owner_table===row.tableId&&r.values.owner_row_uuid===row.recordId&&r.values.owner_field===spec.key);check(owned.length<=1,'多条已有明细须按原分组修订，不能压成单值：'+spec.label);
  const values={owner_table:row.tableId,owner_row_uuid:row.recordId,owner_field:spec.key},id=owned[0]?.[0]??stableId(context.operationId+'|inline|'+row.recordId+'|'+spec.key);
  if(childSchema.fields.some(f=>f.key==='sequence'))values.sequence=1;
  if(childSchema.fields.some(f=>f.key==='value_state'))values.value_state='known';
  const properties=()=>{const out={};for(const token of raw.split(/[；;]/)){const match=/^([^：:]+)[：:]\s*([\s\S]*)$/.exec(token.trim());check(match&&match[2].trim(),'填写需要明确的名称和值');check(!Object.hasOwn(out,match[1].trim()),'填写项重复：'+match[1]);out[match[1].trim()]=match[2].trim();}return out;};
  const previous=snapshot.state.tables[row.tableId]?.[row.recordId]?.values?.[spec.key],previousChildren=[...owned.map(([,r])=>r.values),...(Array.isArray(previous)?previous:[previous]).filter(Boolean).map(key=>snapshot.state.tables[target]?.[key]?.values).filter(Boolean)];
  const preserve=(field,allowed)=>check(previousChildren.every(child=>allowed.includes(child[field])),'已有精确值或执行规则不能改写为描述或观察：'+spec.label);
  const description=prefix=>{const match=new RegExp('^'+prefix+'[：:]\\s*([\\s\\S]+)$').exec(raw);check(match&&match[1].trim(),'请填写已有名称，或明确使用“'+prefix+'：原文”');const source=snapshot.state.schema[row.tableId].fields.find(f=>f.key===spec.key);check(['TEXT','LONG_TEXT','WORLD_TIME'].includes(source.source_type),'此字段没有描述型填写合同');return match[1].trim();};
  if(target==='M_FIELD_REFERENCES'){
   const coordinate=/^([\s\S]+?)\s*→\s*([^→]+)$/.exec(raw),ref=reference(coordinate?coordinate[1].trim():raw,undefined,{row,field:spec.key});Object.assign(values,{target_table:ref.tableId,target_row_uuid:ref.recordId,reference_kind:coordinate?'cell':'record',resolution_status:'resolved'});
   if(coordinate){const fields=snapshot.state.schema[ref.tableId]?.fields.filter(f=>f.label===coordinate[2].trim()||f.key===coordinate[2].trim())??[];check(fields.length===1,'关联字段名称不存在或重名：'+coordinate[2]);const record=snapshot.state.tables[ref.tableId]?.[ref.recordId]??{values:rows.find(r=>r.tableId===ref.tableId&&r.recordId===ref.recordId)?.raw??{}};check(context.task!=='main'||matrixFieldVisible(fields[0],record,context.scope??snapshot.state.runtime?.scope??{}),'关联字段本次不可读：'+coordinate[2]);values.target_field=fields[0].key;}
  }else if(target==='M_WORLD_TIME'){
   preserve('precision',['unknown']);
   let text;
   if((/^原文[：:]/.test(raw)))text=description('原文');
   else{
    const source=snapshot.state.schema[row.tableId].fields.find(f=>f.key===spec.key);
    check(['TEXT','LONG_TEXT','WORLD_TIME'].includes(source.source_type),'此字段没有描述型填写合同');
    // Explicit selectors must still resolve; a missing reference cannot silently
    // turn into prose. Plain text records no calendar, component or trigger.
    check(!(/[【】]|^[^／\r\n]+／|^[A-Z][A-Z0-9_]*#|^(?:关联|名称)[：:]/.test(raw)),'时间关联不存在或不唯一，请选择已有时间；填写时间名称或模糊时间，来源前缀统一“描述：”');
    check(raw.trim()&&raw!=='""','时间原文不能为空；未知请填“?”，明确无请填“∅”');text=raw;
   }
   Object.assign(values,{precision:'unknown',original_text:text});
  }else if(target==='M_TIME_RANGES'){
   if(/^描述[：:]/.test(raw)){preserve('time_basis',['narrative_only']);Object.assign(values,{time_basis:'narrative_only',narrative:description('描述')});}
   else{const input=properties();check(Object.keys(input).length===2&&Object.hasOwn(input,'起始轮次')&&Object.hasOwn(input,'结束轮次'),'区间填写起始轮次与结束轮次，或已有名称');const [start,startState]=decode(input['起始轮次'],{type:'INTEGER',minimum:0}),[end,endState]=decode(input['结束轮次'],{type:'INTEGER',minimum:0});check(startState==='known'&&endState==='known','区间端点须明确，未知请整格填“?”');check(end>=start,'结束轮次不能早于起始轮次');Object.assign(values,{time_basis:'turn_range',start_turn:start,end_turn:end});}
  }else if(target==='M_QUANTITIES'){
   // Sight and hearing can be bounded by a place rather than a measurement.
   const area=row.tableId==='T_DYN_SCENE_PARTICIPANTS'&&['visible_scope','audible_scope'].includes(spec.key)&&
    /^[\p{Script=Han}、， ]+$/u.test(raw)&&!/[零〇一二两兩三四五六七八九十百千万萬亿億半]/u.test(raw)&&!['无','未知','不详','数值','单位'].includes(raw.trim());
   const distance=row.tableId==='T_DYN_SCENE_PARTICIPANTS'&&spec.key==='distance_to_target'&&/^相距/.test(raw)
    ?parseQuantityShorthand(raw.slice(2)):null;
   if(distance)check(commonUnit(distance.unit)?.dimension==='length','相距需要明确的长度单位');
   const narrative=/^描述[：:]/.test(raw)?description('描述'):area||distance?.narrativeOnly?raw.trim():narrativeQuantityText(raw);
   if(narrative!==null){
    const source=snapshot.state.schema[row.tableId].fields.find(f=>f.key===spec.key);check(['TEXT','LONG_TEXT','WORLD_TIME'].includes(source.source_type),'此字段没有描述型填写合同');
    preserve('quantity_mode',['narrative_only']);Object.assign(values,{quantity_mode:'narrative_only',narrative});
   }else{
    const age=spec.key==='age_raw'&&/^数值[：:]\s*([^；;：:]+?)\s*[;；]\s*(岁|歲)$/.exec(raw);
    check(parseQuantityNumber(raw)===null,'数值缺少单位，按实际单位填写，未知填 ?');
    const short=distance??parseQuantityShorthand(age?age[1]+'岁':raw);
    let input=short&&!short.narrativeOnly?{'数值':String(short.value),'单位':short.unit}:properties();
    // A quantity may name its dimension instead of 数值. Require an explicit
    // recognised unit of that dimension; never turn arbitrary keys into values.
    if(Object.keys(input).length===2&&Object.hasOwn(input,'单位')&&!Object.hasOwn(input,'数值')){
     const key=Object.keys(input).find(k=>k!=='单位'),unit=commonUnit(input['单位']);
     const dimensions={长度:'length',面积:'area',质量:'mass',温度:'temperature',比例:'ratio',时间:'time',容量:'volume'};
     if(unit&&(key===unit.label||Object.hasOwn(dimensions,key)&&dimensions[key]===unit.dimension||
        key==='湿度'&&spec.key==='humidity'&&unit.dimension==='ratio')){
      input={'数值':input[key],'单位':input['单位']};
     }
    }
    // The visible age hint historically led models to write “数值：7 岁”.
    // Split only the numeric field when no separate unit was supplied; the
    // canonical two-property form remains unchanged and fully validated.
    if(Object.keys(input).length===1&&Object.hasOwn(input,'数值')){
     const combined=parseQuantityShorthand(input['数值']);
     if(combined&&!combined.narrativeOnly)input={'数值':String(combined.value),'单位':combined.unit};
    }
    check(Object.keys(input).length===2&&Object.hasOwn(input,'数值')&&Object.hasOwn(input,'单位'),'请填“7岁”或“三米”，或“数值：7；单位：岁”（单位按实际量纲替换），也可填已有名称');const parsedValue=parseQuantityNumber(input['数值']),[value,state]=parsedValue===null?decode(input['数值'],{type:'NUMBER'}):[parsedValue,'known'];check(state==='known','数值须明确，未知请整格填“?”');const unit=quantityUnit(row,input['单位'].trim(),spec.key);if(unit){preserve('quantity_mode',['exact','range','narrative_only']);Object.assign(values,{quantity_mode:'exact',value,unit_ref:unit});}else{preserve('quantity_mode',['narrative_only']);Object.assign(values,{quantity_mode:'narrative_only',narrative:raw});}
   }
  }else if(target==='M_CONDITIONS'){
   // A stated limit of knowledge is useful narrative, not a truth value.
   // Keep the observation unevaluated and never erase an existing predicate.
   if(context.task==='main'&&row.tableId==='T_DYN_COGNITION'&&spec.key==='understanding_scope'&&
      /^(?:仅|只|尚不|不知|并不|未曾|局限于|限于)[\p{Script=Han}，。、！？“”《》 ]{2,}$/u.test(raw)){
    check(previousChildren.every(child=>child.predicate_kind==='observed_boolean'&&child.value_state==='unknown'&&child.observed_result==null),'已有理解范围判断不能改写为描述');
    Object.assign(values,{group_key:id,combine:'all',predicate_kind:'observed_boolean',value_state:'unknown',narrative:raw});
   }else{
    const {observed,evidence,note}=parseConditionObservation(raw),count=parsed.fragments?.length;
    if(count)for(const token of evidence.matchAll(/(\d+)/g))check(Number(token[1])>=1&&Number(token[1])<=count,'正文段号不存在：'+token[0]);
    preserve('predicate_kind',['observed_boolean']);Object.assign(values,{group_key:id,combine:'all',predicate_kind:'observed_boolean',observed_result:observed,narrative:[evidence,note].filter(Boolean).join('；')});
   }
  }else if(target==='M_EFFECTS'){
   preserve('operation',['narrative_only']);Object.assign(values,{operation:'narrative_only',narrative:description('描述')});
  }else if(target==='M_POLICY_RULES'){
   if(context.task==='main'&&row.tableId==='T_DYN_SCENE_SPACE'&&spec.key==='turn_time_basis'&&
      /^[\p{Script=Han}、， ]{2,76}(?:推进|流逝|经过|耗时)$/u.test(raw))raw='描述：'+raw;
   preserve('implementation_kind',['narrative_only']);Object.assign(values,{implementation_kind:'narrative_only',narrative:description('描述')});
  }else if(target==='M_ACCESS_RULES'){
   const input=properties();check(Object.keys(input).length===4&&['受众','动作','决定','依据'].every(k=>Object.hasOwn(input,k)),'披露边界需要受众、动作、明确决定与依据');const audience={'公开':'public','读者':'player','作者':'author'}[input['受众']],permission={'读取':'read','披露':'disclose'}[input['动作']],decision={'允许':'allow','禁止':'deny'}[input['决定']];check(permission&&decision,'仅接受明确的读取/披露与允许/禁止');Object.assign(values,{audience_kind:audience??'character',permission,decision,narrative:input['依据']});if(!audience)values.audience_entity_ref=reference(input['受众'].replace(/^角色[：:]/,''),'T_SYS_ENTITIES',{row,field:spec.key}).recordId;
  }
  const states={};for(const key of Object.keys(owned[0]?.[1].values??{})){const field=childSchema.fields.find(f=>f.key===key);if(field&&creationFieldAllowed(field)&&!Object.hasOwn(values,key)){values[key]=null;states[key]='unset';}}
  generated.push({tableId:target,recordId:id,values,...(Object.keys(states).length?{states}:{})});return [id,'known'];
 }
 function projectedChild(row,spec,text){
  if(!context.formNumbers||!['M_WORLD_TIME','M_QUANTITIES','M_LIST_VALUES'].includes(spec.ref))return;
  const match=numberedValue(text);
  if(!match)return;
  const code=asciiFormDigits(sheetHeading(match[1])),suffix=match[2].trim(),tables=snapshot.state.tables;
  const candidates=references.filter(r=>r.tableId===spec.ref&&r.formCode===code);
  check(candidates.length===1,'本轮明细编号不存在或不唯一：'+code);
  const id=candidates[0].recordId,v=tables[spec.ref]?.[id]?.values,active=tables[row.tableId]?.[row.recordId]?.values[spec.key];
  check(v?.owner_table===row.tableId&&v.owner_row_uuid===row.recordId&&v.owner_field===spec.key&&
   [active].flat().includes(id),'明细编号不属于此记录的当前字段：'+code);
  if(suffix){
   let same=false;
   if(spec.ref==='M_LIST_VALUES')same=v.item_type==='text'&&v.text_value===suffix;
   if(spec.ref==='M_WORLD_TIME')same=v.original_text===suffix;
   if(spec.ref==='M_QUANTITIES'){
    const q=parseQuantityShorthand(suffix);
    same=v.quantity_mode==='exact'&&q&&!q.narrativeOnly&&q.value===v.value&&q.unit===tables.M_UNITS?.[v.unit_ref]?.values.label;
   }
   check(same,'明细编号后的值与原记录不符：'+code);
  }
  return id;
 }
 function fieldValue(row,spec,raw){
  // A new optional reference explicitly marked empty must not create a record named 无.
  if(raw==='无'&&!row.existing&&spec.type==='REF'&&!spec.required&&spec.ref&&
     !references.some(r=>r.tableId===spec.ref&&(r.name===raw||r.aliases?.includes(raw))))raw='∅';
  if(['?','~','!','∅','—'].includes(raw)){
   const decoded=decode(raw,spec),childSchema=snapshot.state.schema[spec.ref];
   if(spec.type==='CHILD_REF'&&Object.hasOwn(inlineChildHints,spec.ref)&&childSchema?.fields.some(f=>f.key==='value_state'))for(const [recordId,child]of Object.entries(snapshot.state.tables[spec.ref]??{}))if(child.values.owner_table===row.tableId&&child.values.owner_row_uuid===row.recordId&&child.values.owner_field===spec.key)generated.push({tableId:spec.ref,recordId,values:{owner_table:row.tableId,owner_row_uuid:row.recordId,owner_field:spec.key,value_state:decoded[1]}});
   return decoded;
  }
  if((raw==='GLOBAL')&&snapshot.state.schema[row.tableId]?.fields.find(f=>f.key===spec.key)?.allow_global)return ['GLOBAL','known'];
  if(spec.type==='TABLE_KEY'||['target_table','source_table','output_table'].includes(spec.key))return [tableId(raw),'known'];
  if(spec.type==='FIELD_KEY'||['target_field','source_field','output_field'].includes(spec.key)){
   const prefix=spec.key.replace(/_field(?:_key)?$/,'_table'),target=row.values[prefix]??row.values[prefix+'_id']??row.owner?.owner_table;const tables=target?[snapshot.state.schema[target]]:Object.values(snapshot.state.schema);const matches=tables.flatMap(t=>(t?.fields??[]).filter(f=>f.label===raw||f.key===raw));const keys=[...new Set(matches.map(f=>f.key))];check(keys.length===1,'字段名称不存在或不唯一：'+raw);return [keys[0],'known'];
  }
  const businessRef=phoneFormReference(row.tableId,spec.key),listRef=PHONE_FORM_LIST_REFERENCES[row.tableId]?.[spec.key];
  const phoneId=ref=>{const made=rows.find(r=>r.tableId===ref.tableId&&r.recordId===ref.recordId),old=snapshot.state.tables[ref.tableId]?.[ref.recordId]?.values;return made?.values.id??old?.id??ref.recordId;};
  if(businessRef){const ref=reference(raw,businessRef,{row,field:spec.key});return [ref.tableId.startsWith('X_')?phoneId(ref):ref.recordId,'known'];}
  if(listRef)return [list(raw).map(token=>{const ref=reference(token,listRef,{row,field:spec.key});return listRef.startsWith('X_')?phoneId(ref):ref.recordId;}),'known'];
  if(spec.ref!=='M_LIST_VALUES'){
   const reused=projectedChild(row,spec,raw);if(reused)return [reused,'known'];
  }
  const inline=inlineChild(row,spec,raw);if(inline)return inline;
  if(spec.type==='CHILD_REF'&&spec.ref==='M_LIST_VALUES'){
   const values=list(raw),ids=[];for(const [i,text]of values.entries()){
    const reused=projectedChild(row,spec,text);
    if(reused){check(!ids.includes(reused),'重复的列表条目编号');ids.push(reused);continue;}
    const typed=/^(关联|数值|布尔|条目|文字)[：:]\s*(.*)$/.exec(text);
    // A projected anchor can be echoed by its literal text. Only reuse the
    // active, visible child of this exact directed pair, never a global match.
    if(context.task==='main'&&row.tableId==='T_DYN_RELATIONS_PACTS'&&spec.key==='legacy_f0119'&&typed?.[1]==='条目'&&
       typed[2]&&!/[【】〔〕]/u.test(typed[2])&&!references.some(r=>r.tableId==='M_LIST_VALUES'&&[r.name,r.display,r.legacyDisplay].includes(typed[2]))){
     const active=snapshot.state.tables[row.tableId]?.[row.recordId]?.values[spec.key];
     const matches=Array.isArray(active)?active.filter(id=>{
      const v=snapshot.state.tables.M_LIST_VALUES?.[id]?.values;
      return v?.owner_table===row.tableId&&v.owner_row_uuid===row.recordId&&v.owner_field===spec.key&&v.item_type==='text'&&
       v.value_state==='known'&&v.text_value===typed[2]&&references.some(r=>r.tableId==='M_LIST_VALUES'&&r.recordId===id);
     }):[];
     if(matches.length===1){check(!ids.includes(matches[0]),'重复的锚点事件条目');ids.push(matches[0]);continue;}
    }
    // A literal tag or a named witness is not an instruction to move list
    // rows. Explicit selectors and registered child names stay on the strict path.
    if(context.task==='main'&&typed?.[1]==='条目'&&/^[\p{Script=Han}·]{1,60}$/u.test(typed[2])&&
       !references.some(r=>r.tableId==='M_LIST_VALUES'&&[r.name,r.display,r.legacyDisplay].includes(typed[2]))){
     if(row.tableId==='T_CHAR_DOSSIER'&&spec.key==='core_personality_tags')typed[1]='文字';
     if(row.tableId==='T_DYN_EVENTS'&&spec.key==='knowers'){
      const who=reference(typed[2]);check(who.tableId==='T_SYS_ENTITIES','知情人物条目必须指向已登记人物');typed[1]='关联';
     }
    }
    if(typed?.[1]==='条目'){const ref=reference(typed[2],'M_LIST_VALUES'),child=rows.find(r=>r.tableId===ref.tableId&&r.recordId===ref.recordId);if(child)attach(row,spec,child);else{const own=snapshot.state.tables.M_LIST_VALUES?.[ref.recordId]?.values;check(own?.owner_table===row.tableId&&own.owner_row_uuid===row.recordId&&own.owner_field===spec.key,'列表条目不能改挂另一字段');}ids.push(ref.recordId);continue;}
    const id=stableId(context.operationId+'|list|'+row.recordId+'|'+spec.key+'|'+i),item={owner_table:row.tableId,owner_row_uuid:row.recordId,owner_field:spec.key,sequence:i+1,value_state:'known'};ids.push(id);
    if(typed?.[1]==='关联'){const ref=reference(typed[2]);Object.assign(item,{item_type:'reference',target_table:ref.tableId,target_row_uuid:ref.recordId});}
    else if(typed?.[1]==='数值'){const value=Number(typed[2]);check(typed[2].trim()&&Number.isFinite(value),'列表数值无效');Object.assign(item,{item_type:'number',number_value:value});}
    else if(typed?.[1]==='布尔'){check(['是','否','true','false'].includes(typed[2]),'列表布尔值须为是或否');Object.assign(item,{item_type:'boolean',boolean_value:['是','true'].includes(typed[2])});}
    else Object.assign(item,{item_type:'text',text_value:typed?typed[2]:text});generated.push({tableId:'M_LIST_VALUES',recordId:id,values:item});
   }return [ids,'known'];
  }
  if(['REF','CHILD_REF','REF_LIST','ROW_REF'].includes(spec.type)||/^(?:target|source|output)_row_uuid$/.test(spec.key)){
   // Imported fate sheets declare this REF's target only in its description.
   // Route through the ordinary place resolver, including exact name reuse.
   let target=spec.ref??(row.tableId==='T_CHAR_DOSSIER'&&spec.key==='current_location_ref'?'T_STATIC_PLACES':undefined);
   if(target?.startsWith('@'))target=row.values[target.slice(1)];if(spec.type==='ROW_REF'){const prefix=spec.key.replace(/_row_uuid$/,'_table');target=row.values[prefix]??target;}
   if(/^(?:target|source|output)_row_uuid$/.test(spec.key))target=row.values[spec.key.replace(/_row_uuid$/,'_table')]??target;
   if(target&&!snapshot.state.schema[target])return decode(raw,spec);
   const many=spec.type==='REF_LIST'||spec.type==='CHILD_REF'&&/[；;]/.test(raw),tokens=many?list(raw):[raw],resolved=tokens.map(token=>reference(token,target,{row,field:spec.key}));for(const ref of resolved){const child=rows.find(r=>r.tableId===ref.tableId&&r.recordId===ref.recordId);if(child)attach(row,spec,child);else if(spec.type==='CHILD_REF'&&ownedTable(snapshot.state.schema[ref.tableId])){const own=snapshot.state.tables[ref.tableId]?.[ref.recordId]?.values;check((own?.owner_table??own?.owner_form)===row.tableId&&own.owner_row_uuid===row.recordId&&own.owner_field===spec.key,'已有子表不能改挂另一字段');}}return [many?resolved.map(r=>r.recordId):resolved[0]?.recordId,'known'];
  }
  if(['ARRAY','TEXT_LIST'].includes(spec.type))return decode(spec.type==='TEXT_LIST'?list(raw):structuredCell(raw,true),spec);
  if(['JSON','OBJECT'].includes(spec.type)){const value=structuredCell(raw);return decode(typeof value==='string'?JSON.stringify(value):value,spec);}
  if(spec.type==='ENUM'&&(spec.enum??spec.options)?.some(v=>typeof v==='boolean'))return decode(atom(raw),spec);
  return decode(raw,spec);
 }
 // Table selectors precede their row/field references. Value conversion is
 // canonical decode(), while the shared sheet engine owns surface parsing.
 for(const row of rows){
  const schema=context.schemas[row.tableId];
  const pairs=Object.entries(row.raw).sort(([a],[b])=>Number(/table/.test(b))-Number(/table/.test(a)));
  for(const [key,rawValue]of pairs){
   const spec=schema.fields.find(f=>f.key===key);
   try{
    // The event writer runs after cells. Defer only a typed, optional
    // same-reply event link until its actual archive binding is validated.
    if(context.task==='main'&&blocks.archive&&!spec.required&&spec.ref==='T_DYN_EVENTS'&&
       spec.type==='REF'&&replyFormOwner(snapshot.state,row.tableId)==='cells'){
     const target=localSelector(context,rawValue);
     if(target?.template.id==='T_DYN_EVENTS'){
      const events=sheetSections(blocks.archive,{context}).filter(s=>matrixNewHeading(s.heading)?.label===target.template.label);
      check(target.number||events.length===1,'同批来源事件须唯一，多个新事件请指明出现次序');
      check(events.some(s=>s.heading===target.heading),'本轮归档缺少引用的新事件');
      (row.eventLinks??=[]).push({field:key,heading:target.heading});
      continue;
     }
    }
    const input=context.task==='main'?quoteValue(row.tableId,key,rawValue,parsed,row.name):rawValue;
    const [value,state]=fieldValue(row,spec,input);
    row.values[key]=normalizePhoneFormValue(row.tableId,key,value);
    if(state!=='known')row.states[key]=state;
   }catch(error){
    // Restating an absent departure adds no event. First let the normal
    // resolver handle actual event names, aliases and ambiguous matches.
    if(context.task==='main'&&row.existing&&row.tableId==='T_DYN_SCENE_PARTICIPANTS'&&
       key==='departure_event_ref'&&rawValue==='无'&&spec.type==='REF'&&!spec.required&&spec.ref==='T_DYN_EVENTS'&&
       error.code==='FORM_REFERENCE'&&error.target===spec.ref&&!error.actualTables.includes(spec.ref)&&
       snapshot.state.tables[row.tableId][row.recordId].values[key]==null)continue;
    error.message='【'+row.heading+'】'+spec.label+'：'+error.message;
    error.formLocation={tableId:row.tableId,heading:row.heading,field:key,label:spec.label,rawValue};
    if(!collectErrors)throw error;capture(error);
   }
  }
 }
 checkpoint();
 for(const row of rows){if((row.tableId==='M_UNITS')&&!Object.hasOwn(row.raw,'scope_world_id')&&!row.existing)row.values.scope_world_id=unitScope();}
 for(const row of rows){try{const schema=context.schemas[row.tableId];if(ownedTable(schema)){check(row.owner&&Object.keys(row.owner).length,'子表需要从所属档案字段引用：'+row.heading);Object.assign(row.values,row.owner);if(schema.fields.some(f=>f.key==='value_state')&&!Object.hasOwn(row.values,'value_state'))row.values.value_state=Object.values(row.states).find(s=>['unknown','unset','none','not_applicable','cleared'].includes(s))??'known';if(schema.fields.some(f=>f.key==='sequence')&&!Object.hasOwn(row.values,'sequence'))row.values.sequence=row.existing?snapshot.state.tables[row.tableId][row.recordId].values.sequence:Number(row.heading.split('／').at(-1));}}catch(error){error.formLocation??={tableId:row.tableId,recordId:row.recordId,heading:row.heading};if(!collectErrors)throw error;capture(error);}}
 checkpoint();
 for(const row of rows)if(snapshot.state.schema[row.tableId]?.phone_internal&&snapshot.state.schema[row.tableId].fields.some(f=>f.key==='id')&&!row.existing)row.values.id=row.recordId;
 // Machine-owned keys are completed only after identity reuse and owner
 // attachment. Explicit values (including unknown markers) keep their normal
 // validation semantics; existing sparse patches never receive a new identity.
 for(const row of rows){if(row.existing)continue;for(const spec of snapshot.state.schema[row.tableId].fields){
  if(!creationFieldAllowed(spec)||!spec.prefill_template||Object.hasOwn(row.raw,spec.key)||Object.hasOwn(row.values,spec.key))continue;
  const variables={row_uuid:row.recordId,uuid:stableId(context.operationId+'|prefill|'+row.tableId+'|'+row.recordId+'|'+spec.key),owner_row_uuid:row.values.owner_row_uuid,owner_field:row.values.owner_field};
  const value=spec.prefill_template.replace(/\{([^{}]+)\}/g,(_,key)=>{check(typeof variables[key]==='string'&&variables[key],'生成稳定键缺少所属信息：'+row.heading+'／'+spec.label);return variables[key];});
  row.values[spec.key]=value;row.states[spec.key]='known';
 }}
 throwFormIssues(issues);
 const merged=new Map();
 for(const change of [...rows.map(({tableId,recordId,values,states})=>({tableId,recordId,values,...(Object.keys(states).length?{states}:{})})),...generated]){
  const key=change.tableId+'#'+change.recordId,prior=merged.get(key);
  if(!prior){merged.set(key,change);continue;}
  for(const [field,value]of Object.entries(change.values)){
   check(!Object.hasOwn(prior.values,field)||digest([prior.values[field],prior.states?.[field]??'known'])===digest([value,change.states?.[field]??'known']),'同一记录的字段填写冲突：'+snapshot.state.schema[change.tableId].label+'／'+field);
   prior.values[field]=value;if(change.states?.[field])(prior.states??={})[field]=change.states[field];
  }
 }
 const changes=[...merged.values()];
 if(context.kind==='character'&&(!partition||actors.length>1)){if(actors.length!==1)throw Object.assign(Error('创建单个人物时须有且只有一份人物原点档案'),{blockedHeadings:rows.filter(r=>r.tableId==='T_CHAR_DOSSIER').map(r=>r.heading)});}
 const world=rows.find(r=>r.tableId==='T_STATIC_WORLDS');if(!partition&&context.kind==='world'&&context.task==='tableGenesis'&&context.mode==='extend'&&snapshot.state.schema.T_STATIC_WORLDS)check(world,'创建新世界须填写世界与历法身份');
 const binding=context.kind==='character'&&actors.length===1?{entityId:actors[0].recordId,dossierId:actors[0].dossierId,...(world?{worldId:world.recordId}:{})}:world?{worldId:world.recordId}:undefined;
 const name=((parsed.title??blocks.title??'').split('|')[0]??'').trim()||rows.find(r=>r.name)?.name||(context.task==='main'?'本轮表单变更':'');check(name,'表单方案需要名称');const unresolved=context.task==='main'?[]:(blocks.extra??'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(s=>s.replace(/^待补[：:|]\s*/,''));
 const groups=rows.map(row=>({heading:row.heading,records:[{tableId:row.tableId,recordId:row.recordId}]}));
 const byRecord=new Map(rows.map((row,index)=>[row.tableId+'#'+row.recordId,groups[index]]));
 for(const actor of actors){const group=byRecord.get('T_CHAR_DOSSIER#'+actor.dossierId);byRecord.set('T_SYS_ENTITIES#'+actor.recordId,group);}
 let unassigned=[...generated];while(unassigned.length){let progress=false;unassigned=unassigned.filter(change=>{const values=change.values,group=byRecord.get(change.tableId+'#'+change.recordId)??byRecord.get(generatedParents.get(change.tableId+'#'+change.recordId))??byRecord.get((values.owner_table??values.owner_form)+'#'+values.owner_row_uuid);if(!group)return true;group.records.push({tableId:change.tableId,recordId:change.recordId});byRecord.set(change.tableId+'#'+change.recordId,group);progress=true;return false;});check(progress,'生成子记录缺少归属，未接纳');}
 return {proposal:{name,summary:parsed.body_normalized??blocks.body??'',unresolved,matrix:{changes,...(binding?{binding}:{})}},parsed,workbook:engine.snapshot(),groups,generatedIdentities,identityOrigins,bindings:rows.map(({tableId,recordId,workbookId,heading,eventLinks})=>({tableId,recordId,workbookId,heading,...(eventLinks?{eventLinks}:{})}))};
}
export function validateMatrixProposal(proposal,snapshot,{mode='extend',kind='world'}={}){
 check(plain(proposal)&&typeof proposal.name==='string'&&proposal.name.trim(),'创作结果缺少名称');
 check(Array.isArray(proposal.unresolved??[])&&(proposal.unresolved??[]).every(x=>typeof x==='string'),'待补事项格式无效');
 check(!proposal.artifacts&&!proposal.phone,'请使用当前表单规范字段，不接受旧原点或独立手机状态');
 check(plain(proposal.matrix)&&Array.isArray(proposal.matrix.changes),'创作结果缺少 matrix.changes');
 check(proposal.matrix.changes.length>0&&proposal.matrix.changes.length<=2000,'创作变更必须在1至2000条之间');
 const runtime=new Runtime(snapshot.state);applyMatrixChanges(runtime,proposal.matrix.changes,{mode});
 const binding=proposal.matrix.binding;
 if(kind==='character'){
  check(plain(binding)&&typeof binding.entityId==='string','新人物必须明确唯一主体 entityId');
  check(runtime.data.tables.T_SYS_ENTITIES?.[binding.entityId],'人物主体未登记在 T_SYS_ENTITIES');
  if(binding.dossierId)check(runtime.data.tables.T_CHAR_DOSSIER?.[binding.dossierId],'人物档案引用不存在');
  if(runtime.data.schema.M_FIELD_REFERENCES&&runtime.data.schema.T_SYS_ENTITIES.fields.some(f=>f.key==='origin_record_ref')){const entity=runtime.data.tables.T_SYS_ENTITIES[binding.entityId].values,origin=characterOrigin(runtime.data,binding.entityId);check(origin?.originId===entity.origin_record_ref&&origin.dossierId===binding.dossierId,'人物实体必须以规范原点引用连接所选档案');}
 }
 return clone(proposal);
}

export function applyMatrixChanges(runtime,changes,{mode='revise'}={}){
 check(Array.isArray(changes)&&changes.length>0&&changes.length<=2000,'表单变更必须在1至2000条之间');
 const seen=new Set();
 for(const change of changes){try{
  check(plain(change)&&typeof change.tableId==='string'&&typeof change.recordId==='string'&&change.recordId.trim(),'每条变更需要规范表ID和稳定记录ID');
  check(Object.keys(change).every(k=>['tableId','recordId','values','states'].includes(k)),'创作不能填写程序元数据或未声明的变更属性');
  check(!change.states||plain(change.states)&&Object.keys(change.states).every(k=>Object.hasOwn(change.values??{},k)&&['known','unknown','unset','none','not_applicable','cleared'].includes(change.states[k])),'创作值状态必须对应实际变更字段');
  const {tableId,recordId,values}=change,key=tableId+'#'+recordId;
  check(!seen.has(key),'同一记录须合并为一项变更：'+key);seen.add(key);
  check(runtime.data.schema[tableId]&&plain(values),'表或字段不存在：'+key);
  check(!programOwnedTable(tableId,runtime.data.schema[tableId]),'创作草稿不能编造程序回执或历史快照：'+tableId);
  check(!change.remove,'创作草稿不删除已有记录；请在表单中核对删除');
  const existing=runtime.data.tables[tableId]?.[recordId];check(!existing?.metadata?.phone_projection,'创作不能覆盖程序投影行，请修改其规范原点：'+key);
  check(mode!=='extend'||!existing,'补充创作不能覆盖已有记录：'+key);
  for(const [field,value] of Object.entries(values)){
   const def=runtime.data.schema[tableId].fields.find(f=>f.key===field);
   check(def,'未知字段：'+key+'.'+field);
   check(creationFieldAllowed(def),'创作不能直接填写派生字段：'+key+'.'+field);
  }
  if(!existing)runtime.newRecord(tableId,{},recordId);
  for(const [field,value]of Object.entries(values))runtime.set([tableId,recordId,field,[]],clone(value),change.states?.[field]??'known');
 }catch(error){error.formLocation??={tableId:change?.tableId,recordId:change?.recordId};throw error;}}
 for(const [rid,row]of Object.entries(runtime.rows('T_SYS_ENTITIES'))){const ref=runtime.rows('M_FIELD_REFERENCES')[row.values.origin_record_ref]?.values;if(ref?.target_table&&ref.target_row_uuid){const name=runtime.rows(ref.target_table)[ref.target_row_uuid]?.values?.[ref.target_field||'name'];if(typeof name==='string'&&runtime.data.schema.T_SYS_ENTITIES.fields.some(f=>f.key==='name'))runtime.set(['T_SYS_ENTITIES',rid,'name',[]],name,'derived');}}
 // References can target a later row in the same proposed batch.
 for(const change of changes){let activeSpec;try{const row=runtime.record(change.tableId,change.recordId);for(const spec of runtime.data.schema[change.tableId].fields){activeSpec=spec;
  const value=row.values[spec.key],state=row.states[spec.key],tableLabel=runtime.data.schema[change.tableId].label??change.tableId;check(!spec.required||spec.read_only||value!==undefined&&value!==null&&['known','derived'].includes(state),'【'+tableLabel+'】'+(spec.label??spec.key)+'：必填字段需要明确值；无法确认时保留待补，不用“?”或空值凑齐');
  if(value===null||value===undefined||!['known','derived'].includes(state))continue;const dynamic=/^(?:target|source|output)_row_uuid$/.test(spec.key);if(!['REF','CHILD_REF','REF_LIST','ROW_REF'].includes(spec.type)&&!dynamic)continue;
  const target=dynamic?row.values[spec.key.replace(/_row_uuid$/,'_table')]:spec.ref?.startsWith('@')?row.values[spec.ref.slice(1)]:spec.ref;if(!runtime.data.schema[target])continue;
  for(const ref of Array.isArray(value)?value:[value])if(typeof ref==='string'){
   if(ref==='GLOBAL'&&spec.allow_global)continue;
   const business=phoneFormReferenceCandidates(runtime.data,{tableId:change.tableId,recordId:change.recordId,field:spec.key,target,value:ref});
   if(business?.length>1)fail('REFERENCE_AMBIGUOUS','表单业务引用对应多条记录，请明确目标',{table:change.tableId,record:change.recordId,field:spec.key,target,reference:ref});
   check(business?business.length===1:runtime.data.tables[target]?.[ref],'引用记录不存在：'+change.tableId+'.'+spec.key+' → '+target+'#'+ref);
  }
 }}catch(error){const location=error.formLocation??={tableId:change.tableId,recordId:change.recordId};if(activeSpec){location.field??=activeSpec.key;location.label??=activeSpec.label??activeSpec.key;if(Object.hasOwn(change.values??{},activeSpec.key))location.rawValue??=change.states?.[activeSpec.key]==='unknown'?'?':change.values[activeSpec.key];}throw error;}}
 return {changes:clone(changes)};
}

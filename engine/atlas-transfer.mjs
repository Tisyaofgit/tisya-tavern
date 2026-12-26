import YAML from 'yaml';
import {decode} from './common.mjs';
import {characterOriginChanges} from './character-identity.mjs';
import {identityCandidates} from './object-identity.mjs';
import {worldAtlasData} from './world-atlas-data.mjs';
import {readDossierCheckpoint} from './chat-archive-book.mjs';
import {worldEditions} from './workshop-store.mjs';
import {matrixFieldVisible,matrixRecordVisible,modelWriteFieldAllowed} from './prompt-boundary.mjs';
import {castOf} from './atelier/genesis-cast.mjs';
import {previewPersonEdition} from './atelier/genesis-transfer.mjs';
import {newDraft,registerSheet,revise,selectedRows} from './atelier/genesis.mjs';
import {canRepairDossierField} from './genesis-ai.mjs';

const person='T_CHAR_DOSSIER',format='tisya.atlas-dossier/1';
export const adaptationNote='适配新世界的时代与画风。保留这个人独有的脾性、口吻和选择的代价，让身份、衣着、谋生手段和旧经历在当地说得通。只改确有冲突的栏，别替人物在当地认亲。';
const check=(ok,message='请选择从图鉴复制或导出的人物 YAML')=>{if(!ok)throw Error(message)};
const internal=/^(?:row_uuid|true_name(?:_lock)?|archive_links|owner_.*|source_.*|legacy_.*|native_ref|.*_(?:uuid|id|ids|token|url|path)|.*(?:password|secret|phone_number|home_address))$/i;
const children=new Set(['M_LIST_VALUES','M_WORLD_TIME','M_QUANTITIES']);
const portable=f=>!f.lock_level&&!f.program_owned&&!f.prompt_omit&&modelWriteFieldAllowed(f)&&!internal.test(f.key)&&!f.key.startsWith('current_')&&!f.read_only&&!f.formula&&!f.alias_of&&
 (['TEXT','LONG_TEXT','ENUM'].includes(f.type)&&!f.ref||f.type==='CHILD_REF'&&children.has(f.ref));
const order=new Map();
function group(key){
 return order.get(key)||'档案';
}
for(const [name,fields]of Object.entries({
 '相貌与仪态':'body_build height weight facial_features hair_color hairstyle skin_tone skin_texture eye_color gaze_features habitual_bearing habitual_attire body_scent body_temperature touch_impression presence_impression',
 '性情与选择':'core_personality_tags scene_personality_desc desire_double_helix core_contradiction choice_cost fears fracture_points value_priorities judgment_method emotion_pattern stress_response strengths weaknesses refusal_boundaries negotiation_conditions change_conditions alignment_axes mask_presentation mask_purpose mask_gap mask_fissures',
 '日常与打算':'livelihood routine interests likes_with_reasons dislikes_with_reasons long_term_goals short_term_plans',
 '谈吐与声线':'diction voice voice_pitch vocal_manner sentence_length sentence_structure speech_rate pause_pattern humor silence_conditions relational_diff banned_cliches signature_quote',
 '本领与经历':'skilled_abilities untrained_deficits workflow manifest shared_ability_costs shared_ability_limits narrative_role narrative_perspective irreplaceable_choice current_stage_anchor',
 '标签与坐标':'persona_dynamics persona_coordinates_json coordinate_growth_json'
}))for(const k of fields.split(' '))order.set(k,name);

// Reader-projected rows only. References become labels and never traversal
// instructions. Direct subordinate forms are for reading, never reattached.
export function dossierDocument(book,key,withParts=true){
 return projectedDocument(book,book.rows.find(x=>x.root&&x.key===key),withParts,new Map(book.rows.map(x=>[x.id,x])));
}
function projectedDocument(book,r,withParts,byId){
 check(r,'这份档案已不可见');
 const fields=x=>Object.entries(x.v).flatMap(([k,v])=>{
  if(internal.test(k)||!x.fields[k])return [];
  const linked=book.tags[x.type]?.[k];
  if(linked&&v===r.id)return [];
  const value=linked?byId.get(v)?.title:x.atoms?.[k]??v;
  if(value==null||value==='')return [];
  return [{字段:k,项目:x.fields[k],内容:Array.isArray(value)?value:String(value)}];
 });
 const parts=withParts?book.rows.filter(x=>!x.root&&Object.keys(book.tags[x.type]||{}).some(k=>x.v[k]===r.id))
  .map(x=>({表名:x.label,档案:fields(x)})).filter(x=>x.档案.length):[];
 return {format,类型:r.type,表名:r.label,名称:r.title,档案:fields(r),...(parts.length?{附表:parts}:{})};
}
const inline=value=>String(value).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])).replace(/([\\`*_{}\[\]()#!|~$])/g,'\\$1').replace(/\r?\n/g,'  \n  ');
export function renderDossier(doc,mode){
 if(mode==='yaml')return YAML.stringify(doc,{lineWidth:0,aliasDuplicateObjects:false});
 const lines=['# '+inline(doc.名称),'',inline(doc.表名),''];
 function section(title,rows){
  if(!rows.length)return;
  lines.push('## '+inline(title),'');
  for(const f of rows)lines.push('- **'+inline(f.项目)+'**　'+inline([f.内容].flat().join('、')));
  lines.push('');
 }
 const groups=new Map();
 for(const f of doc.档案){
  const label=doc.类型==='person'?group(f.字段):'档案';
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(f);
 }
 for(const [name,rows]of groups)section(name,rows);
 for(const p of doc.附表||[])section(p.表名,p.档案);
 return lines.join('\n');
}
export function parseDossier(text){
 check(typeof text==='string'&&text.length<=1048576,'档案文字请控制在 1 MB 内');
 let doc;
 try{doc=YAML.parse(text,{maxAliasCount:0,uniqueKeys:true,schema:'core',logLevel:'error'})}catch{throw Error('档案格式有误，请粘贴完整的人物 YAML')}
 check(doc?.format===format&&doc.类型==='person'&&Array.isArray(doc.档案)&&doc.档案.length<=256);
 return doc;
}
export function receivePerson(doc,snapshot){
 const specs=new Map(snapshot.state.schema[person].fields.map((x,i)=>[x.key,{...x,row:i+1}]));
 const rows=[],seen=new Set(),skipped=[];
 for(const f of doc.档案){
  const k=f?.字段,v=f?.内容,spec=specs.get(k);
  check(typeof k==='string'&&!seen.has(k),'档案中有重复或无效的字段');
  seen.add(k);
  const list=Array.isArray(v);
  const good=list?spec?.ref==='M_LIST_VALUES'&&v.length<=128&&v.length&&v.every(x=>typeof x==='string'&&x.trim()&&x.length<=8000):typeof v==='string'&&v.trim()&&v.length<=8000;
  if(!spec||!portable(spec)||!good){skipped.push(spec?.label||'未登记字段');continue}
  const value=list?v.join('、'):v;
  try{if(!spec.ref&&decode(value,spec)[1]!=='known')throw Error()}catch{skipped.push(spec.label);continue}
  rows.push({key:k,label:spec.label,value,items:list?v:null,canAdapt:k!=='name'&&canRepairDossierField(spec)});
 }
 check(rows.some(x=>x.key==='name'),'缺少可用的显示名称');
 return {rows,skipped,parts:Array.isArray(doc.附表)?doc.附表.length:0};
}
export function adaptationInput(rows,editable,setting,registry){
 const d=registerSheet(newDraft(),registry.forms),keys=[];
 d.approved=true;d.source=setting;
 for(const r of rows){
  const edit=r.canAdapt&&editable.has(r.key);
  if(edit)keys.push(r.key);
  revise(d,r.key,r.value,edit?'return':'pass');
 }
 check(keys.length,'请先勾选可改写的栏');
 return {d,keys};
}
export function personImportPatch(snapshot,rows){
 const specs=new Map(snapshot.state.schema[person].fields.map(x=>[x.key,x]));
 const id=crypto.randomUUID(),changes=[],values={};
 for(const r of rows){
  const spec=specs.get(r.key);
  check(spec&&portable(spec)&&!Object.hasOwn(values,r.key),'档案栏已变化，请重新预览');
  check(typeof r.value==='string'&&r.value.trim()&&r.value.length<=8000,'请核对「'+spec.label+'」');
  if(!spec.ref){
   const [value,state]=decode(r.value,spec);
   check(state==='known','请核对「'+spec.label+'」');
   values[r.key]=value;
   continue;
  }
  const items=spec.ref==='M_LIST_VALUES'&&r.items?.join('、')===r.value?r.items:[r.value];
  const refs=items.map((text,i)=>{
   const recordId=crypto.randomUUID();
   const data=spec.ref==='M_LIST_VALUES'?{sequence:i+1,item_type:'text',text_value:text}:
    spec.ref==='M_WORLD_TIME'?{precision:'unknown',original_text:text}:{quantity_mode:'narrative_only',narrative:text};
   changes.push({tableId:spec.ref,recordId,values:{owner_table:person,owner_row_uuid:id,owner_field:r.key,value_state:'known',...data}});
   return recordId;
  });
  values[r.key]=refs.length>1?refs:refs[0];
 }
 check(values.name&&values.name===values.name.trim(),'请核对人物名称');
 check(!identityCandidates(snapshot.state,person,{name:values.name}).length,'当前存档已有同名人物，请改名后再载入');
 changes.unshift({tableId:person,recordId:id,values},...characterOriginChanges({entityId:id,dossierId:id,originId:id+':origin'}));
 return {operationId:'import:'+id,contextKey:snapshot.contextKey,expectedRevision:snapshot.revision,changes,source:{kind:'shared-character-import'}};
}
export async function readDossierPeople(data,currentOwner){
 const snapshot=await readDossierCheckpoint(data,currentOwner);
 const book=worldAtlasData(snapshot),byId=new Map(book.rows.map(r=>[r.id,r]));
 return book.rows.filter(r=>r.key.startsWith(person+'#')&&r.v.name).map(r=>projectedDocument(book,r,false,byId));
}

// Project a single reviewed dossier. Never move the discussion, team looks,
// private attachments or another person's fields into the selected record.
function editionRows(item,approved){
 const people=[{record:1,name:item.values.name},...castOf(item.draft)];
 return people.flatMap(({record,name})=>{
  if(typeof name!=='string'||!name.trim())return [];
  const fields=item.fields.filter(f=>f.table===person&&f.record===record);
  const accepted=f=>item.draft.cells?.[f.key]?.status===approved&&item.draft.cells[f.key].value===item.values[f.key];
  if(!fields.some(f=>f.column===(record===1?'name':'true_name')&&accepted(f)&&item.values[f.key]===name))return [];
  const values={name};
  for(const f of fields)if(f.column!=='name'&&accepted(f))values[f.column]=item.values[f.key];
  return [{uid:item.uid,record,name,values,title:item.uid+' · '+(record===1?'定稿':'关联人物')+' · '+name}];
 });
}
export function worldCast(snapshot,target){
 const {version,book,library,team=[]}=worldEditions(snapshot);
 if(target)check(target.contextKey===snapshot.contextKey&&target.version===version&&target.book===book,'当前存档或定稿已变化，请重选');
 const result=library.filter(e=>/^P\d+$/.test(e.id)&&e.draft?.approved&&(!target||target.uid===e.uid))
  .flatMap(e=>editionRows(e,'pass')).reverse();
 if(target){
  const picked=result.filter(p=>p.record===target.record);
  check(picked.length===1,'当前定稿已变化，请重新选择');return picked;
 }
 return result.concat(team.flatMap((p,i)=>p?.values?.name?[{name:p.values.name,title:'本聊试演 '+(i?'同行 '+i:'主控')+' · '+p.values.name,values:p.values}]:[]));
}
export function fileCast(text,registry){
 const {draft}=previewPersonEdition(text,registry);
 const values=Object.fromEntries(Object.entries(draft.cells).map(([key,c])=>[key,c.value]));
 return editionRows({draft,values,uid:'成稿',fields:selectedRows(draft)},'review');
}
export function castFields(snapshot,item){
 const fields=snapshot.state.schema[person].fields;
 const doc={档案:fields.filter(f=>portable(f)&&Object.hasOwn(item.values,f.key)&&item.values[f.key])
  .map(f=>({字段:f.key,内容:item.values[f.key]}))};
 return receivePerson(doc,snapshot).rows;
}

const childText={M_LIST_VALUES:'text_value',M_QUANTITIES:'narrative',M_WORLD_TIME:'original_text'};
export function editablePerson(snapshot,id,bound=null){
 const {state}=snapshot,scope={...state.runtime.scope,audience:'reader'},row=state.tables[person]?.[id];
 check(row&&matrixRecordVisible(state,person,id,scope)&&!['L2','L3'].includes(row.values.lock_level),'档案已不可见');
 const out=[];
 for(const f of state.schema[person].fields){
  const k=f.key;
  if(!portable(f)||!matrixFieldVisible(f,row,scope,person,state,id)||row.states[k]==='derived'||row.formulas?.[k]||
     k==='name'&&bound?.database&&bound.dossierId===id)continue;
  const known=row.states[k]==='known',value=known?row.values[k]:'';
  if(!f.ref){
   if(typeof value==='string')out.push({key:k,label:f.label||k,value,options:f.enum,required:f.required===true});
   continue;
  }
  if(!known)continue;
  const ids=Array.isArray(value)?value:[value],child=childText[f.ref];
  for(const [index,recordId] of ids.entries()){
   const part=state.tables[f.ref]?.[recordId],v=part?.values,spec=state.schema[f.ref]?.fields.find(x=>x.key===child);
   if(!spec||!part||v.owner_table!==person||v.owner_row_uuid!==id||v.owner_field!==k||
    part.states[child]!=='known'||typeof v[child]!=='string'||!matrixRecordVisible(state,f.ref,recordId,scope)||
    !matrixFieldVisible(spec,part,scope,f.ref,state,recordId)||spec.read_only||spec.formula||part.formulas?.[child]||
    f.ref==='M_LIST_VALUES'&&v.item_type!=='text'||f.ref==='M_QUANTITIES'&&v.quantity_mode!=='narrative_only'||
    f.ref==='M_WORLD_TIME'&&v.precision!=='unknown')continue;
   out.push({key:k+'.'+index,label:f.label+(ids.length>1?' '+(index+1):''),value:v[child],table:f.ref,recordId,child});
  }
 }
 return out;
}
export function personEditPatch(snapshot,id,changes,bound){
 const fields=new Map(editablePerson(snapshot,id,bound).map(x=>[x.key,x]));
 const values={},parts=[];
 for(const [key,value] of Object.entries(changes)){
  const f=fields.get(key);
  check(f&&typeof value==='string'&&value.length<=8000,'档案栏已变化，请重新打开');
  if(value===f.value)continue;
  check(value.trim()||!f.required&&key!=='name'&&!f.child,'请核对「'+f.label+'」');
  if(key==='name')check(value===value.trim()&&!identityCandidates(snapshot.state,person,{name:value}).some(k=>k!==id),'当前存档已有同名人物或名称两端有空格');
  const spec=snapshot.state.schema[f.table||person].fields.find(x=>x.key===(f.child||key));
  let parsed;
  try{parsed=decode(value,spec)}catch{}
  check(parsed?.[1]==='known','请核对「'+f.label+'」的选项或文字');
  if(f.child)parts.push({tableId:f.table,recordId:f.recordId,values:{[f.child]:parsed[0]}});
  else values[key]=parsed[0];
 }
 if(Object.keys(values).length)parts.unshift({tableId:person,recordId:id,values});
 check(parts.length,'请先修改至少一栏');
 return {operationId:'atlas-edit:'+crypto.randomUUID(),expectedRevision:snapshot.revision,contextKey:snapshot.contextKey,
  changes:parts,source:{kind:'identity-form',dossierId:id}};
}

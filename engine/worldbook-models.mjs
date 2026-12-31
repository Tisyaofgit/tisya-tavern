// Definition-only object views. One mount has one record selector. A
// model stores column names, never values, identities or raw read grants.
import {fail,own} from './common.mjs';
import {validMacroName} from './record-macros.mjs';
import {recordSubjects,singleSubject} from './record-subjects.mjs';
import {validateRequirements} from './object-types.mjs';
import {compileObjectReading} from './worldbook-tags.mjs';

const check=v=>{if(!v)fail('BOOK_MODEL','请核对对象模型、部件、字段映射和单一主体。');};
const object=v=>v&&Object.getPrototypeOf(v)===Object.prototype;
const shape=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k));
const field=k=>typeof k==='string'&&!!k.trim()&&k.trim()===k&&k.length<=160&&
 !/[{}<>\u0000-\u001f]/u.test(k)&&k!=='prototype'&&!own(Object.prototype,k);
const caption=s=>typeof s==='string'&&s.length<=80&&!/[{}<>\\\u0000-\u001f]/u.test(s);
const names=a=>Array.isArray(a)&&a.length<=128&&a.every(field)&&new Set(a).size===a.length;

function partSpec(part,space,measures){
 check(shape(part,['key','field','format','form','locate','label','required','via']));
 check(['field','form','locate'].filter(k=>own(part,k)).length===1);
 if(own(part,'label'))check(caption(part.label));
 if(own(part,'required'))check(typeof part.required==='boolean');
 if(own(part,'format'))check(own(part,'field')&&validMacroName(part.format));
 if(own(part,'field'))check(field(part.field));
 if(own(part,'via'))check(shape(part.via,['table','field'])&&field(part.via.table)&&field(part.via.field));
 if(own(part,'form'))check(validMacroName(part.form));
 const reading=own(part,'locate')?compileObjectReading(part.locate,space,measures):null;
 return {part,reading};
}

// Includes follow the owning book's dependency closure. Reusing the
// original part object lets a diamond converge but rejects two definitions
// that merely happen to use the same key.
function templates(rows,space,compiled){
 const models=new Map(rows.filter(r=>r.kind==='model').map(r=>[r.id,r]));
 const visiting=new Set(),measures=new Map();
 function visit(id){
  const row=models.get(id);
  check(row&&!visiting.has(row));
  if(compiled.has(row))return compiled.get(row);
  visiting.add(row);
  const data=row.data;
  check(shape(data,['parts','include','separator']));
  const {parts=[],include=[],separator='｜'}=data;
  check(Array.isArray(parts)&&parts.length<=128&&names(include)&&caption(separator));
  const all=new Map();
  function add(name,spec){
   check(validMacroName(name)&&(!all.has(name)||all.get(name)===spec));
   all.set(name,spec);
   check(all.size<=128);
  }
  for(const parent of include)for(const [name,spec] of visit(parent).parts)add(name,spec);
  for(const part of parts)add(part?.key,partSpec(part,space,measures));
  check(all.size);
  visiting.delete(row);
  const model={parts:all,separator};
  compiled.set(row,model);
  return model;
 }
 for(const id of models.keys())visit(id);
 return visit;
}

function selector(binding){
 check(shape(binding,['model','table','subject','recordId','requires','via','take','map']));
 const {model,table,subject,recordId,requires,via}=binding;
 check(field(model)&&field(table)&&singleSubject(subject));
 const source={table,subject};
 function direct(target,linked){
  check(field(target.table)&&recordSubjects(target.table,{via:linked}).includes(target.subject));
  check(target.subject==='record'?field(target.recordId):!own(target,'recordId'));
 }
 if(subject==='linked'){
  check(!own(binding,'recordId')&&shape(via,['table','subject','field','recordId'])&&field(via.field));
  direct(via,true);
  source.via=via;
 }else{
  check(!own(binding,'via'));
  direct(binding,false);
  if(subject==='record')source.recordId=recordId;
 }
 if(own(binding,'requires'))source.requires=validateRequirements(requires);
 return source;
}

function mount(row,model){
 const {id,data}=row,source=selector(data),{map={},take=[...model.parts.keys()]}=data;
 check(names(take)&&take.length&&take.every(n=>model.parts.has(n))&&object(map));
 const slots=new Set(take),fields=new Set(),inputs=new Map(),macros=[],readings=new Map(),parts=[];
 // Field remapping concerns the table schema only. No replacement text,
 // other macro, or alternate subject is accepted here.
 for(const {part,reading} of model.parts.values()){
  if(part.via)fields.add(part.via.field);
  if(part.field)fields.add(part.field);
  if(reading)for(const key of reading.refs)fields.add(key);
 }
 for(const [k,v] of Object.entries(map))check(fields.has(k)&&field(v));
 const column=k=>own(map,k)?map[k]:k;
 function target(part){
  if(!part.via)return source;
  // A part may follow a single readable REF. Keep the parent's type
  // requirement on the parent, never transfer it to the destination.
  check(recordSubjects(source.table,{via:true}).includes(source.subject));
  return {table:part.via.table,subject:'linked',via:{...source,field:column(part.via.field)}};
 }
 function operand(root,key){
  const name=column(key),id=JSON.stringify([root.table,root.via?.field,name]);
  if(!inputs.has(id))inputs.set(id,{...root,field:name,mode:'value'});
  return inputs.get(id);
 }
 for(const [key,{part,reading}] of model.parts){
  if(!slots.has(key))continue;
  const name=id+'_'+key,root=target(part);
  check(validMacroName(name));
  parts.push({text:(part.label??'')+'{{'+name+'}}',required:part.required===true});
  if(reading){
   const bound=new Map([...reading.refs].map(k=>[k,operand(root,k)]));
   readings.set(name,{...reading,bound});
  }else if(part.form)macros.push({...root,name,mode:'form',format:part.form});
  else macros.push({...root,name,mode:part.format?'expression':'value',field:column(part.field),
   ...(part.format?{format:part.format}:{})});
 }
 return {macros,readings,inputs:[...inputs.values()],template:{parts,separator:model.separator}};
}

export function compileBookModels(rows,space,compiled){
 const model=templates(rows,space,compiled);
 const macros=[],readings=new Map(),templatesByName=new Map(),sources=[];
 for(const row of rows)if(row.kind==='object'){
  if(!compiled.has(row))compiled.set(row,mount(row,model(row.data.model)));
  const item=compiled.get(row);
  macros.push(...item.macros);
  sources.push(...item.macros,...item.inputs);
  for(const [name,plan] of item.readings){
   check(!readings.has(name));
   readings.set(name,plan);
  }
  templatesByName.set(row.id,item.template);
  check(macros.length+readings.size<=128&&sources.length<=4096);
 }
 const names=new Set([...templatesByName.keys(),...macros.map(m=>m.name),...readings.keys()]);
 return {macros,readings,templates:templatesByName,sources,names};
}

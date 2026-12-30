// This table belongs to the story. A definition is shared by assignments,
// which contain only coordinates and direct type IDs. No object is copied.
import {compileObjectTypes,validateRequirements} from './object-types.mjs';
import {fail,stableId,stable} from './common.mjs';

export const TYPE_TABLE='X_OBJECT_ROLES';
const head='definitions';
export const assignmentId=(table,recordId)=>stableId([TYPE_TABLE,table,recordId]);
export function typeSchema(){
 return {id:TYPE_TABLE,label:'对象类型与能力',program_owned:true,prompt_omit:true,
  fields:[{key:'row_uuid',label:'编号',type:'ID'},{key:'entry',label:'本档登记',type:'JSON'}]
   .map(f=>({...f,program_owned:true,prompt_omit:true}))};
}
const invalid=()=>fail('TYPE_STORAGE','当前存档的类型登记不完整。');
function entry(row){
 if(row?.states?.entry!=='known'||row.values?.entry==null)invalid();
 return row.values.entry;
}
export function typeRegistry(state){
 const rows=state?.tables?.[TYPE_TABLE]??{};
 const definition=rows[head],types=definition?entry(definition):[];
 const compiled=compileObjectTypes({types,assignments:[]});
 // A single authorized snapshot may ask several questions about the
 // same object (including through aliases). Only read its binding once.
 const bindings=new Map();
 function binding(table,recordId){
  const key=JSON.stringify([table,recordId]);
  if(bindings.has(key))return bindings.get(key);
  const row=rows[assignmentId(table,recordId)];
  if(!row){bindings.set(key,null);return null;}
  const a=entry(row);
  if(a.table!==table||a.recordId!==recordId||!compiled.describeTypes(a.types))invalid();
  bindings.set(key,a);return a;
 }
 function* assignments(table){
  for(const [id,row] of Object.entries(rows)){
   if(id===head)continue;
   const a=entry(row);
   if(table!==undefined&&a.table!==table)continue;
   if(id!==assignmentId(a.table,a.recordId)||!compiled.describeTypes(a.types))invalid();
   yield a;
  }
 }
 function matches(table,recordId,requires){
  const a=binding(table,recordId);
  return !!a&&compiled.supports(a.types,requires);
 }
 // The caller must establish a readable target before requesting a
 // negative answer. A retired requirement cannot prove a departure.
 function test(table,recordId,requires){
  const request=validateRequirements(requires);
  return compiled.recognizes(request)?matches(table,recordId,request):null;
 }
 function describe(table,recordId){
  const a=binding(table,recordId);
  return a?compiled.describeTypes(a.types):null;
 }
 function* find(requires,table){
  const test=validateRequirements(requires);
  for(const a of assignments(table))if(compiled.supports(a.types,test))yield {table:a.table,recordId:a.recordId};
 }
 return {types:compiled.config.types,assignments,describe,matches,test,find};
}
export function typeOptions(state){
 const types=state?.tables?.[TYPE_TABLE]?.[head]?typeRegistry(state).types:[];
 return {types:types.map(({id,label})=>({id,label})),capabilities:[...new Set(types.flatMap(t=>t.capabilities))]};
}

// Validate the whole graph once while editing. Only changed rows participate
// in the dispatcher transaction. Hidden bindings remain outside the editor.
export function typePatch(previous,input,visible){
 const next=compileObjectTypes(input).config;
 const blocked=()=>fail('TYPE_SCOPE','绑定的对象或类型仍在使用，或当前不可见。');
 for(const a of next.assignments)if(!visible(a.table,a.recordId))blocked();
 const hidden=previous.assignments.filter(a=>!visible(a.table,a.recordId));
 const known=new Set(next.types.map(t=>t.id));
 if(hidden.some(a=>a.types.some(id=>!known.has(id))))blocked();
 const full=hidden.length?compileObjectTypes({types:next.types,assignments:[...next.assignments,...hidden]}).config:next;
 const changes=[];
 const change=(recordId,entry)=>changes.push({tableId:TYPE_TABLE,recordId,values:{entry}});
 if(stable(previous.types)!==stable(full.types))change(head,full.types);
 const old=new Map(previous.assignments.map(a=>[assignmentId(a.table,a.recordId),a]));
 for(const a of full.assignments){
  const id=assignmentId(a.table,a.recordId);
  if(!old.has(id)||stable(old.get(id))!==stable(a))change(id,a);
  old.delete(id);
 }
 for(const recordId of old.keys())changes.push({tableId:TYPE_TABLE,recordId,remove:true});
 return changes;
}

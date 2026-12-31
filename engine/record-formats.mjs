// A named view stores its binding and wording, never the selected record or
// an expanded string. Resolve the fields against the next reader projection.
import {stableId,fail} from './common.mjs';
import {compileRecordComposition} from './record-composition.mjs';

export const FORMAT_TABLE='X_RECORD_FORMATS';
export const formatSchema=()=>({
 id:FORMAT_TABLE,label:'档案简表模板',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','ID'],['owner','TEXT'],['table_key','TEXT'],['template','JSON']]
  .map(([key,type])=>({key,label:key,type,program_owned:true,prompt_omit:true}))
});
const validName=s=>typeof s==='string'&&/^[\p{L}\p{N}_-]{1,36}$/u.test(s);
const requireValid=ok=>{if(!ok)fail('FORMAT_DEFINITION','请检查模板名、字段和表达式');};
const plain=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const binding=(owner,table,name)=>stableId([FORMAT_TABLE,owner,table,name]);

// Units come from the owning schema. A formatting template cannot grant
// itself a different unit by supplying one on a column.
export function bindRecordFormat({name,columns,separator,template,...extra},unitFor){
 requireValid(!Object.keys(extra).length&&validName(name)&&Array.isArray(columns)&&columns.length>0&&columns.length<=256&&
  typeof separator==='string'&&separator.length<=16&&typeof template==='string'&&template.length<=2000&&template.includes('{{'+name+'}}'));
 const fields={},parts=[],seen=new Set();
 for(const column of columns){
  requireValid(plain(column,['key','expression'])&&typeof column.key==='string'&&column.key.length>0&&column.key.length<=160&&!seen.has(column.key)&&typeof column.expression==='string'&&column.expression.length<=256);
  const alias='f'+parts.length;seen.add(column.key);
  fields[alias]={key:column.key,expression:column.expression,unit:unitFor?.(column.key)};
  parts.push('{'+alias+'}');
 }
 return compileRecordComposition({fields,forms:{row:{parts,separator}},macros:{[name]:{form:'row'}},template});
}
export function checkFormatChange(change,owner,previous){
 const {recordId,values}=change;
 requireValid(typeof owner==='string'&&owner&&typeof recordId==='string'&&(!previous||previous.values.owner===owner));
 if(change.remove){requireValid(previous&&!values);return;}
 requireValid(plain(values,['owner','table_key','template'])&&values.owner===owner&&!change.states&&
  typeof values.table_key==='string'&&values.table_key.length>0&&values.table_key.length<=160&&
  plain(values.template,['name','columns','separator','template'])&&recordId===binding(owner,values.table_key,values.template.name));
 bindRecordFormat(values.template);
}
export function formatsFor(snapshot,owner,table){
 const rows=snapshot.state.tables[FORMAT_TABLE]??{};
 const entries=Object.values(rows).map(row=>row.values).filter(v=>v.owner===owner&&v.table_key===table).map(v=>structuredClone(v.template));
 return {revision:snapshot.revision,entries};
}
export function formatChange(owner,table,format,remove=false){
 const recordId=binding(owner,table,format.name);
 return {tableId:FORMAT_TABLE,recordId,...(remove?{remove:true}:{values:{owner,table_key:table,template:format}})};
}
export async function composeRecordView(record,format,current,cells){
 const visible=new Map(record.fields.map(f=>[f.key,cells?.get(f)??{state:'known',value:f.value}]));
 const compiled=bindRecordFormat(format);
 const result=await compiled.render({subject:record.id,resolve:()=>record.id,current,
  permit:(id,key)=>id===record.id&&visible.has(key),
  read:(_id,keys)=>Object.fromEntries(keys.map(key=>[key,visible.get(key)]))});
 return result.text;
}

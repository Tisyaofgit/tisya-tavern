// Use the archive's sheet grammar with a closed, phone-only catalog. No
// conversation turn, paragraph evidence, or narrative archive job is required.
import {sheetSections,matrixNewHeading,matrixInputLine} from '../tables/foundation/engine.js';
import {DIRECTORY_TABLE,DIRECTORY_FIELDS,DIRECTORY_LIMITS} from './phone-directory.mjs';
import {fail} from './common.mjs';

export const phoneTemplate={
 id:DIRECTORY_TABLE,label:'手机联络档案',
 fields:Object.entries(DIRECTORY_FIELDS).map(([key,label],index)=>({key,label:key==='phone_number'?'电话':label,row:index+1,type:'TEXT'}))
};
const invalid=()=>fail('PHONE_SHEET_INVALID','请核对勾选的人物序号、表名、字段编号和名称。只填空项，每项一行，不可重复。');
export function openFields(row){
 return phoneTemplate.fields.filter(({key})=>key!=='name'&&!row.fields[key]&&!row.origins[key]);
}
export function phoneHeading(number){return '【'+phoneTemplate.label+'／'+number+'】'}
export function previewSheet(selected,text){
 if(!text||text.length>64000)invalid();
 const changes=new Map();
 try{
  for(const {heading,lines,ordinalEvidence}of sheetSections(text)){
   const group=matrixNewHeading(heading),number=Number(group?.number),row=selected.get(number);
   if(!row||group?.label!==phoneTemplate.label||changes.has(row)||!lines.length||ordinalEvidence)invalid();
   const fields=openFields(row),updates={};changes.set(row,updates);
   for(const line of lines){
    const {field,raw}=matrixInputLine(phoneTemplate,line,{stripEvidence:false});
    if(!fields.includes(field)||Object.hasOwn(updates,field.key)||
     !line.normalize('NFKC').startsWith(field.row+' '+field.label+':')||
     !raw.trim()||raw==='?'||raw.length>DIRECTORY_LIMITS[field.key]||/[\x00-\x1f]/.test(raw))invalid();
    updates[field.key]=raw.trim();
   }
  }
 }catch{invalid()}
 return changes;
}

export const PHONE_SHEET_BATCH=20;
export function auxiliaryFields(row){
 return openFields(row).filter(f=>['phone_number','address','handle','bio'].includes(f.key));
}
export function readPhoneSheet(selected,reply){
 if(typeof reply!=='string'||reply.length>65000)invalid();
 const match=reply.match(/^\s*<reply>\s*(?:<cells\s*\/>|<cells>([^<>]*)<\/cells>)\s*<\/reply>\s*$/u);
 if(!match)invalid();
 if(!match[1]?.trim())return new Map();
 const changes=previewSheet(selected,match[1]);
 for(const [row,fields] of changes){
  const allowed=auxiliaryFields(row).map(f=>f.key);
  for(const [key,value]of Object.entries(fields)){
   if(!allowed.includes(key)||/\|\s*[PＰ][0-9０-９]+\s*$/u.test(value))invalid();
   fields[key]=value.replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&apos;',"'");
  }
 }
 return changes;
}

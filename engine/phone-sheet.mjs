// Use the archive's sheet grammar with a closed, phone-only catalog. No
// conversation turn, paragraph evidence, or narrative archive job is required.
import {topicBatch} from './extension-topics.mjs';
import {smsParts} from './phone-multimedia.mjs';
import {sheetSections,matrixNewHeading,matrixInputLine} from '../tables/foundation/engine.js';
import {DIRECTORY_TABLE,DIRECTORY_FIELDS,DIRECTORY_LIMITS} from './phone-directory.mjs';
import {fail} from './common.mjs';

export const phoneTemplate={
 id:DIRECTORY_TABLE,label:'手机联络档案',
 fields:Object.entries(DIRECTORY_FIELDS).map(([key,label],index)=>({key,label:key==='phone_number'?'电话':label,row:index+1,type:'TEXT'}))
};
export const phoneMemoTemplate={
 label:'手机纪要',fields:['交流','约定','待办'].map((label,i)=>({label,key:['exchange','agreement','todo'][i],type:'TEXT',row:i+1}))
};
export const PHONE_MEMO_LIMIT=400;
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

function plainText(raw,limit){
 const text=raw.trim().replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&quot;','"').replaceAll('&apos;',"'").replaceAll('&amp;','&');
 return text&&text.length<=limit&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)?text:null;
}
function phoneArchive(content,recipient,text){
 if(!content.trim())invalid();
 const memo={},fields={},seen=new Set(),open=auxiliaryFields(recipient);
 for(const {heading,lines,ordinalEvidence} of sheetSections(content)){
  const group=matrixNewHeading(heading);
  const template=[phoneMemoTemplate,phoneTemplate].find(t=>t.label===group?.label);
  if(!template||group.number!=='1'||ordinalEvidence||!lines.length||seen.has(template))invalid();
  seen.add(template);
  const contact=template===phoneTemplate,patch=contact?fields:memo;
  for(const line of lines){
   const {field,raw}=matrixInputLine(template,line,{stripEvidence:false});
   if(!field||Object.hasOwn(patch,field.key)||!line.normalize('NFKC').startsWith(field.row+' '+field.label+':'))invalid();
   const value=plainText(raw,contact?DIRECTORY_LIMITS[field.key]:PHONE_MEMO_LIMIT);
   if(!value||['?','？','本轮要点','原文片段'].includes(value)||/\|\s*[PＰ][0-9０-９]+\s*$/u.test(value))invalid();
   if(contact&&(!open.includes(field)||!smsParts(text).some(p=>['text','voice','transfer'].includes(p.type)&&p.text.includes(value))))invalid();
   patch[field.key]=value;
  }
 }
 if(!seen.size)invalid();
 return {status:'pending',memo,fields};
}

// A complete, unambiguous SMS is independent of the optional previews.
// No raw model markup is retained, even on an archive or item error.
export function readPhoneTurn(raw,{recipient,targets=[],aside=false,privateTexts=[]}){
 const envelope=typeof raw==='string'&&raw.length<=64000&&raw.match(/^\s*<reply>\s*<extra>\s*<sms>([^<>]+)<\/sms>([\s\S]*?)<\/extra>([\s\S]*?)<\/reply>\s*$/u);
 const text=envelope&&plainText(envelope[1],2000);
 if(!text||text==='角色消息'||/<\/?(?:reply|extra|sms|body|actions|anchor)\b/i.test(envelope[2]+envelope[3]))
  fail('PHONE_SMS_FORMAT','手机消息缺失、重复或格式不完整，未写入。');
 const slots=topicBatch(targets,false);
 // Look up only actual replies. A sparse response never expands the full
 // user-selected count into an array, including a late five-digit ordinal.
 function slot(n){
  let lo=0,hi=slots.length;
  while(lo<hi){
   const mid=Math.floor((lo+hi)/2),group=slots[mid];
   if(n>group.end)lo=mid+1;
   else if(n<group.start)hi=mid;
   else return {target:group.target,ordinal:group.start===group.end?0:n-group.start+1};
  }
  return {};
 }
 const result={text},seen=new Set(),items=new Map();
 let tail=envelope[2].trim();
 const remark=tail.match(/<aside>([^<>]+)<\/aside>$/u);
 if(remark){
  const note=plainText(remark[1],500);
  if(aside&&note&&note!=='缇斯亚吐槽')result.aside=note;
  else result.itemsInvalid=true;
  tail=tail.slice(0,remark.index).trim();
 }
 while(tail){
  const part=tail.match(/^<item\s+n="([1-9]\d*)">([^<>]+)<\/item>/u);
  if(!part){result.itemsInvalid=true;break}
  tail=tail.slice(part[0].length).trimStart();
  const n=Number(part[1]),{target,ordinal}=slot(n),body=plainText(part[2],4000);
  const key=target&&JSON.stringify([target.id,ordinal]);
  if(!target||seen.has(key)){
   if(target)items.delete(key);
   result.itemsInvalid=true;continue;
  }
  seen.add(key);
  if(!body||body==='本项内容'||
     [text,...privateTexts].some(v=>v&&v.trim().length>=4&&body.includes(v.trim())&&!target.evidence?.some(t=>t.includes(v.trim())))){
   result.itemsInvalid=true;continue;
  }
  const receipt=target.access?.主控;
  const label=target.label+(['旁听','喊话'].includes(receipt)?' · '+receipt:'');
  items.set(key,{n,item:{target:target.id,label:label+(ordinal?' · '+ordinal:''),text:body,...(ordinal?{ordinal}:{})}});
 }
 if(items.size)result.items=[...items.values()].sort((a,b)=>a.n-b.n).map(v=>v.item);
 const missing=slots.reduce((n,g)=>n+(g.target.schedule?g.end-g.start+1:0),0)-
  [...items.values()].filter(v=>slot(v.n).target.schedule).length;
 if(missing>0){result.itemsInvalid=true;result.missingItems=missing}
 const archive=envelope[3].trim();
 if(!/^<archive\s*\/>$/.test(archive)){
  try{
   const match=archive.match(/^<archive>([^<>]+)<\/archive>$/u);
   if(!match)invalid();
   result.archive=phoneArchive(match[1],recipient,text);
  }catch{result.archive={status:'invalid'}}
 }
 return result;
}

// Read-only. Use the registry as the one source for exact example rows.
import preset from '../presets/Tisya-Matrix.json' with {type:'json'};
import {xmlTokens} from '../reader-core.js';
import {envelopeTags} from './tags.mjs';

const registry=preset.prompts.find(p=>p.identifier==='tisya_registry').content;
const phases=new Map();
for(const [,phase,body] of registry.matchAll(/<anchor phase="(before|after)">([\s\S]*?)<\/anchor>/g)){
 for(const row of body.trim().split(/\r?\n/))if(row.includes('|<'))phases.set(row,phase);
}
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const templateRows=new RegExp([...phases.keys()].map(escape).join('|'),'g');
const rowEnd=/^[ \t]*(?:$|\r?\n|\r|(?=[\p{Script=Han}]{1,16}\|))/u;

// The tokenizer must see the real nesting, code literals, CDATA and JSON.
// Mask only known examples at equal offsets during this pass. Never return
// the masked copy or remove matches from other slots, even when quoted.
export function anchorDisplaySource(source,stats){
 if(typeof source!=='string'||source.length>2000000||!source.includes('|<'))return source;
 const names=envelopeTags(source);
 if(!names||!source.includes('<'+names.anchor))return source;
 const matches=[];
 const masked=source.replace(templateRows,(row,start)=>{
  matches.push({start,end:start+row.length,phase:phases.get(row)});
  return ' '.repeat(row.length);
 });
 if(!matches.length)return source;
 const stack=[],parts=[];
 let at=0,cursor=0,count=0;
 for(const token of xmlTokens(masked,{literalAmpersands:true,rawVarsJSON:true,machineTags:names})){
  if(token.kind==='open'&&!token.selfClose)stack.push(token);
  if(token.kind==='close'&&stack.pop()?.name!==token.name)return source;
  if(token.kind!=='text'||token.literalCode||token.cdata||token.json||stack.length!==2||
     stack[0].name!==names.reply||stack[1].name!==names.anchor)continue;
  while(at<matches.length&&matches[at].start<token.end){
   const {start,end,phase}=matches[at++];
   if(start<token.start||end>token.end||stack[1].attrs.phase!==phase)continue;
   // Adjacent copied rows can be glued together when line breaks are lost.
   let line=start;
   while(line>cursor&&/[ \t]/.test(source[line-1]))line--;
   if(line!==cursor&&line!==stack[1].end&&!/[\r\n]/.test(source[line-1]))continue;
   const ending=rowEnd.exec(source.slice(end,token.end));
   if(!ending)continue;
   parts.push(source.slice(cursor,line));cursor=end+ending[0].length;count++;
  }
 }
 if(!count||stack.length)return source;
 if(stats)stats.anchorTemplatesSkipped=count;
 return parts.join('')+source.slice(cursor);
}

export function anchorDisplayDiagnostic(inspection){
 const n=inspection?.anchorTemplatesSkipped;
 return {status:inspection?.structured?'available':'empty',
  code:Number.isSafeInteger(n)&&n>0?'TISYA_DISPLAY_ANCHOR_TEMPLATE_SKIPPED':null,
  skipped:Number.isSafeInteger(n)&&n>0?n:0,bodyAvailable:typeof inspection?.body?.value==='string',
  actionsMalformed:inspection?.actions?.error==='TISYA_V3_REPLY_ACTION'};
}

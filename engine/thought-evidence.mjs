// Check only text the provider actually exposed. Keep a bounded partial tag
// across frames, never a transcript. Evidence cannot authorize a body join.
const number=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const order=['reply','task','/task','before','/anchor','title','/title','body'];
export function safeThoughtEvidence(value){
 if(!value||typeof value!=='object')return null;
 const parts=number(value.parts),textParts=number(value.textParts),chars=number(value.chars);
 const hasReply=value.hasReply===true,hasBody=value.hasBody===true,hasEnd=value.hasEnd===true;
 const firstParagraph=value.firstParagraph===true&&hasBody;
 const orderedOpening=firstParagraph&&hasReply&&value.orderedOpening===true;
 const code=!parts?'NO_PARTS':!textParts?'NO_TEXT':orderedOpening?'ORDERED_OPENING':
  hasReply||hasBody||hasEnd||value.otherTags===true?'TAGS':'TEXT_ONLY';
 return {code,parts,textParts,chars,hasReply,hasBody,hasEnd,otherTags:value.otherTags===true,
  firstParagraph,orderedOpening,beforeVisible:orderedOpening&&value.beforeVisible===true};
}

export function createThoughtEvidence(){
 const stats={parts:0,textParts:0,chars:0};
 let carry='',step=0,numberStart=0,visible=false;
 function prose(s){
  if(!numberStart||!s)return;
  if(numberStart===1){
   s=s.trimStart();
   if(!s)return;
   if(s[0]!=='1'){numberStart=0;return;}
   numberStart=2;s=s.slice(1);
   if(!s)return;
  }
  if(/^[ \t【]/.test(s)){
   stats.firstParagraph=true;
   if(step===order.length){
    stats.orderedOpening=true;
    if(!visible)stats.beforeVisible=true;
   }
  }
  numberStart=0;
 }
 function tag(raw){
  numberStart=0;
  const match=/^<(\/?)(reply|task|anchor|title|body|extra|archive|actions)(?=[\s/>])/i.exec(raw);
  if(!match)return;
  let key=match[1]+match[2].toLowerCase();
  if(key==='reply')stats.hasReply=true;
  else if(key==='/reply')stats.hasEnd=true;
  else if(key==='body')stats.hasBody=true;
  else stats.otherTags=true;
  if(key==='anchor'&&/\sphase\s*=\s*["']before["']/i.test(raw))key='before';
  if(/\/\s*>$/.test(raw)){step=0;return;}
  step=key==='reply'?1:key===order[step]?step+1:0;
  if(key==='body')numberStart=1;
 }
 return {
  push(text){
   stats.parts++;
   if(typeof text!=='string'||!text)return;
   stats.chars+=text.length;
   if(text.trim())stats.textParts++;
   const input=carry+text;carry='';
   let offset=0;
   for(const m of input.matchAll(/<[^<>]{0,254}>/g)){
    prose(input.slice(offset,m.index));tag(m[0]);offset=m.index+m[0].length;
   }
   const start=input.lastIndexOf('<');
   if(start>=offset&&input.length-start<256){
    prose(input.slice(offset,start));carry=input.slice(start);
   }else prose(input.slice(offset));
  },
  visible(){
   visible=true;step=0;numberStart=0;carry='';
  },
  result:()=>safeThoughtEvidence(stats),
 };
}

export function thoughtEvidenceNote(value){
 const row=safeThoughtEvidence(value);
 if(!row)return '此消息没有可核对的同一候选思考摘要。';
 const note={
  NO_PARTS:'没有检测到思考分片。',
  NO_TEXT:'检测到思考标记，未收到可读的摘要文字。',
  TEXT_ONLY:'摘要文字中未检测到回复区块标签。',
  TAGS:'摘要文字中检测到区块标签，未匹配到有序开头和第 1 段标记。',
  ORDERED_OPENING:row.beforeVisible?'可见回复前的摘要中，依次检测到回复开头、任务、前置锚点、标题、正文和第 1 段标记。':'摘要中检测到有序开头和第 1 段标记，无法确认它们先于可见回复。',
 }[row.code];
 return row.parts?note+' 共 '+row.parts+' 个分片，其中 '+row.textParts+' 个含文字。':note;
}

// Convert only complete numbered paragraphs. Code fences, embedded glyphs and
// text outside a recognized block belong to the author.
export function convertStoryText(source){
 const lines=source.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g)??[];
 let active=null,fence=null,changed=0;
 const issues=[];
 function close(end){
  if(!active)return;
  const {index,mark,number}=active;
  let text=lines.slice(index,end).join(''),boundary=text.indexOf('】')+1;
  const body=text.slice(boundary),trimmed=body.trim();
  if(mark&&(trimmed.startsWith(mark)||trimmed.endsWith(mark))){
   if(trimmed.length>=2&&trimmed.startsWith(mark)&&trimmed.endsWith(mark)&&!trimmed.slice(1,-1).includes(mark)){
    const offset=body.indexOf(trimmed);
    lines[index]=text.slice(0,boundary)+body.slice(0,offset)+trimmed.slice(1,-1)+body.slice(offset+trimmed.length);
    lines.fill('',index+1,end);changed++;
   }else issues.push('P'+number+' 的外包裹不完整或存在多组，请核对原文。');
  }
  active=null;
 }
 for(let i=0;i<lines.length;i++){
  const raw=lines[i],numbered=!fence&&/^(\d+)(?:[ \t　]*【([^】\r\n]+)】|[ \t　]+|(?=\r?\n|$))/.exec(raw);
  if(numbered){
   close(i);
   if(numbered[2]){
    let header=numbered[2];const old=/^([^/：@]+)：([^#@/]*)(?:\/([^#@]*))?(?:#([^@]*))?(@.*)?$/.exec(header);
    if(old){const [,kind,role,remark,emotion,effects]=old;header=kind+'/'+role+(emotion?'#'+emotion:'')+(remark?'/'+remark:'')+(effects??'');lines[i]=raw.replace('【'+numbered[2]+'】',()=> '【'+header+'】');changed++;}
    const kind=header.split(/[/@]/)[0];active={index:i,number:numbered[1],mark:({心声:'■',heart:'■',翻译:'◆',translation:'◆'})[kind]};
   }
  }
  const literal=numbered?raw.slice(numbered[0].length):raw;
  const match=/^ {0,3}(`{3,}|~{3,})([^\r\n]*)/.exec(literal);
  if(match){if(!fence)fence=match[1];else if(match[1][0]===fence[0]&&match[1].length>=fence.length&&!match[2].trim())fence=null;}
 }
 close(lines.length);
 return {text:lines.join(''),changed,issues};
}

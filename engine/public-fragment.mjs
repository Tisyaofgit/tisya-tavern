// Presentation only. Never supply a replacement envelope to history,
// settlement, candidate selection, actions or the original message.
import {envelope} from './reply.mjs';
import {parseNumberedFragment} from '../six/paragraphs.mjs';

function interruptedBody(source){
 if(!/^\s*<reply>/.test(source)||source.includes('</body>')||source.includes('</reply>'))return null;
 const open=/<body(?:\s[^<>]*)?>/.exec(source);
 if(!open||source.indexOf('<body',open.index+1)!==-1)return null;
 const body=source.slice(open.index+open[0].length);
 if(/[<>]/.test(body))return null;
 // Verify that the open body is a direct child after the public preamble.
 // Check a disposable copy and return only the original public bytes.
 const {blocks}=envelope(source+'</body></reply>');
 if(!/^(?:task\/)?(?:before\/)?(?:title\/)?body$/.test(Object.keys(blocks).join('/'))||blocks.body!==body)return null;
 return body;
}

export function publicFragment(source){
 if(typeof source!=='string'||source.length>2000000)return null;
 const missing=/^\s*([2-9]|[1-9]\d+)(?=[ \t　]|【)/.exec(source);
 if(!missing&&!/^\s*<reply>/.test(source))return null;
 try{
  let body;
  if(missing){
   const end=source.indexOf('</body>');
   if(end>=0){
    const tail=source.slice(end+7);
    if(/<\/?(?:reply|body)\b/i.test(tail.replace(/<\/reply>\s*$/,'')))return null;
    if(tail.trim()&&!/^\s*<(?:anchor|extra|cells|vars|archive|proposals|actions|\/reply)\b/.test(tail))return null;
    body=source.slice(0,end);
   }else body=source;
  }else body=interruptedBody(source);
  if(!body||/[<>|｜]|\x60{3}|~~~|@(?:rendering|record)\s*\{|\[\[手机[:：]/i.test(body))return null;
  // No guesses about the ownership of continuation lines or machine fields.
  for(const line of body.split(/\r\n?|\n/)){
   if(line.trim()&&!/^[1-9]\d*(?:[ \t　]+|(?=【))\S/.test(line))return null;
  }
  const first=missing?Number(missing[1]):1;
  const rows=parseNumberedFragment(body,first);
  if(rows.length<2)return null;
  const paragraphs=rows.map(({number:id,contentStart:start,contentEnd:end,blockStart,blockEnd})=>({
   id,start,end,blockStart,blockEnd,raw:body.slice(start,end)
  }));
  return {body,paragraphs,fragment:{code:missing?'HEAD_FRAGMENT':'OPEN_BODY',first,count:rows.length}};
 }catch{return null;}
}

export function fragmentNotice({code,first,count}){
 const where='第 '+first+' 段至第 '+(first+count-1)+' 段';
 return (code==='HEAD_FRAGMENT'?'回复开头缺失。':'正文中断，末句可能不完整。')+'只读显示'+where+'，原消息保留。';
}

// Read-only projection. Never use this view for adoption, MVU or edits.
// Only numbered prose can cross from a mislabeled prefix and the selected
// public suffix must prove the seam. Never cache or return the hidden input.
import {createThoughtEvidence} from './thought-evidence.mjs';
import {envelope} from './reply.mjs';
import {anchorDisplaySource} from './anchor-display.mjs';
import {parseNumberedBody} from '../six/paragraphs.mjs';

const limit=2000000;
const nextParagraph=/^\s*([2-9]|[1-9]\d+)(?=[ \t]|【)/;
const root=/^\s*<reply(?:\s|>)/;
const views=new WeakMap();
const plain=(source,code=null)=>({source,code});

function channels(extra,diagnostic=false){
 const parts=extra?.native?.gemini?.content?.parts;
 if(parts===undefined){
  const prefix=extra?.reasoning;
  return typeof prefix==='string'&&prefix.length<=limit?{prefix,visible:null}:null;
 }
 if(!Array.isArray(parts)||!parts.length)return null;
 const hidden=[],visible=[];
 let length=0;
 for(const part of parts){
  if(diagnostic&&part?.thought===true&&part.text==null)continue;
  if(typeof part?.text!=='string'||(length+=part.text.length)>limit)return null;
  if(!part.text)continue;
  if(part.thought===true){
   if(visible.length)return null;
   hidden.push(part.text);
  }else if(part.thought===undefined||part.thought===false)visible.push(part.text);
  else return null;
 }
 return {prefix:hidden.join(''),visible:visible.join('').trim()};
}

function selectChannels(message,diagnostic=false){
 const i=message.swipe_id??0;
 if(message.edited||message.extra?.edited||message.extra?.is_edited)return null;
 if(message.swipes&&(!Number.isSafeInteger(i)||message.swipes[i]!==message.mes))return null;
 const saved=message.swipe_info?.[i]?.extra;
 const current=channels(message.extra,diagnostic);
 if(message.swipes?.length>1||saved?.native?.gemini||saved?.reasoning){
  const active=channels(saved,diagnostic);
  if(!active||!current||active.visible!==current.visible||active.prefix!==current.prefix)return null;
 }
 return current;
}

// On-demand only, including old messages for which the live receipt is gone.
// Use the same active swipe and public text checks as the reading projection.
export function savedThoughtEvidence(message){
 if(message?.is_user||message?.is_system||typeof message?.mes!=='string'||message.mes.length>limit)return null;
 try{
  const current=selectChannels(message,true);
  if(!current||(current.visible!==null&&current.visible!==message.mes.trim()))return null;
  const evidence=createThoughtEvidence();
  if(current.visible===null){
   if(!current.prefix)return null;
   evidence.push(current.prefix);
  }else for(const part of message.extra.native.gemini.content.parts){
   if(part.thought===true)evidence.push(part.text);
   else if(part.text.trim())evidence.visible();
  }
  return evidence.result();
 }catch{return null;}
}

function checked(source){
 if(source.length>limit||!root.test(source)||!/<\/reply>\s*$/.test(source)||
  source.match(/<\/?reply\b/gi)?.length!==2||source.match(/<\/?body\b/gi)?.length!==2)return null;
 const {blocks}=envelope(anchorDisplaySource(source));
 const paragraphs=parseNumberedBody(blocks.body,{allowDividers:true});
 return {blocks,paragraphs};
}

function recoverHead(prefix,visible){
 const start=prefix.indexOf('<reply');
 if(start<0||start!==prefix.lastIndexOf('<reply')||start>0&&!/(?:^|[\r\n])[ \t]*$/.test(prefix.slice(0,start))||
    /\x60{3}|~~~|<\/?(?:reply|body)\b/i.test(prefix.slice(0,start)))return null;
 const head=prefix.slice(start),open=/<body(?:\s[^<>]*)?>/.exec(head);
 if(!open||!/<\/body>/.test(visible)||/\x60{3}|~~~/.test(head))return null;
 const first=head.slice(open.index+open[0].length);
 if(!/^\s*1(?=[ \t]|【)/.test(first)||/[<>]|@(?:record|rendering)\s*\{/.test(first)||
    first.split(/\r?\n/).some(line=>line.trim()&&!/^\s*[1-9]\d*(?=[ \t]|【)/.test(line)))return null;
 const expected=Number(nextParagraph.exec(visible)?.[1]);
 if(!expected||parseNumberedBody(first).length!==expected-1)return null;
 const seam=/[\r\n]\s*$/.test(first)?'':'\n';
 const proof=checked(head+seam+visible);
 if(!proof||Object.keys(proof.blocks).slice(0,4).join('/')!=='task/before/title/body'||
    proof.paragraphs.length<expected||!proof.blocks.body.startsWith(first+seam))return null;
 // Discard all other fields of the prefix. Public actions and afterword
 // stay on their original side of the boundary.
 return '<reply><anchor phase="before"/><title>~|~|~|~</title><body>'+first+seam+visible;
}

// A stream may stop in a later block. Validate the public prefix in
// isolation, then project only the finished body. The original envelope
// still fails settlement. Never complete partial actions or form rows.
const tailTags=['<anchor','<extra','<cells','<vars','<archive','<proposals','<actions','</reply'];
function closedPublicBody(message,raw,parts){
 const i=message.swipe_id??0;
 if(message.edited||message.extra?.edited||message.extra?.is_edited||
    message.swipes&&(!Number.isSafeInteger(i)||message.swipes[i]!==raw))return null;
 if(message.extra?.native?.gemini||message.swipe_info?.[i]?.extra?.native?.gemini){
  if(parts?.visible!==raw.trim())return null;
 }
 if(raw.match(/<reply\b/gi)?.length!==1||/<\/reply\s*>/i.test(raw)||raw.match(/<\/?body\b/gi)?.length!==2)return null;
 const end=raw.indexOf('</body>');
 if(end<0)return null;
 const tail=raw.slice(end+7).trimStart();
 if(tail&&!/^<(?:anchor|extra|cells|vars|archive|proposals|actions)\b/.test(tail)&&
    !tailTags.some(tag=>tag.startsWith(tail)))return null;
 const proof=checked(raw.slice(0,end+7)+'</reply>');
 if(!proof||!/^(?:task\/)?(?:before\/)?(?:title\/)?body$/.test(Object.keys(proof.blocks).join('/')))return null;
 const {body}=proof.blocks;
 if(/<\/?(?:task|think|thinking|analysis|reasoning|anchor|title|extra|cells|vars|archive|proposals|actions|UpdateVariable|JSONPatch|tool_call)\b/i.test(body))return null;
 return '<reply><anchor phase="before"/><title>~|~|~|~</title><body>'+body+'</body><anchor phase="after"/></reply>';
}

export function readingProjection(message){
 const raw=message?.mes;
 if(message?.is_user||message?.is_system||typeof raw!=='string'||raw.length>limit)return plain(raw);
 if(!raw.trim())return plain(raw,'EMPTY');
 const missing=nextParagraph.test(raw);
 if(!missing&&(!root.test(raw)||/<\/reply>\s*$/.test(raw)))return plain(raw);
 try{
  const parts=selectChannels(message);
  if(missing&&parts?.prefix&&(parts.visible===null||parts.visible===raw.trim())){
   const source=recoverHead(parts.prefix,raw.trim());
   if(source)return plain(source,'BODY_JOINED');
  }
  // A host trim can leave a strict prefix of the native PUBLIC text.
  // Never restore machine data or replace a divergent edit.
  if(!missing&&parts?.visible&&parts.visible.startsWith(raw.trim())&&
     /<body(?:\s[^<>]*)?>\s*1(?=[ \t]|【)/.test(raw)){
   const proof=checked(parts.visible);
   if(proof){
    const {before,title,body,after,actions}=proof.blocks;
    const view='<reply><anchor phase="before">'+(before??'')+'</anchor><title>'+(title??'~|~|~|~')+
     '</title><body>'+body+'</body><anchor phase="after">'+(after??'')+'</anchor>'+
     (actions?'<actions>'+actions+'</actions>':'')+'</reply>';
    return plain(view,'BODY_UNTRIMMED');
   }
  }
  if(!missing){
   const source=closedPublicBody(message,raw,parts);
   if(source)return plain(source,'BODY_CLOSED');
  }
 }catch{/* Bad native data cannot prevent reading the original. */}
 return plain(raw,missing?'HEAD_UNVERIFIED':'TAIL_UNVERIFIED');
}

// UI preparation verifies identity across asynchronous renders.
export function readingMessage(message){
 const {source}=readingProjection(message);
 if(source===message?.mes)return message;
 const cached=views.get(message);
 if(cached?.mes===source&&cached.swipe_id===message.swipe_id&&cached.extra===message.extra&&cached.name===message.name)return cached;
 const view={...message,mes:source};views.set(message,view);return view;
}

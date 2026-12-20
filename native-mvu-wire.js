// Read-only view of the original card's update block. Native MVU consumes the
// unchanged message. No operation is applied by this module.
export function nativeVarsJSON(text,parse){
 if(!text.trim().startsWith('<UpdateVariable>'))return text;
 const match=/^\s*<UpdateVariable>\s*(?:<Analysis>[\s\S]*?<\/Analysis>\s*)?<JSONPatch>\s*([\s\S]*?)\s*<\/JSONPatch>\s*<\/UpdateVariable>\s*$/.exec(text);
 if(!match)throw Object.assign(Error('TISYA_NATIVE_MVU_FORMAT'),{code:'TISYA_NATIVE_MVU_FORMAT'});
 const rows=parse(match[1]);
 if(!Array.isArray(rows)||rows.some(x=>!x||typeof x!=='object'||Array.isArray(x)||!['replace','delta','insert','add','remove','move'].includes(x.op)))throw Object.assign(Error('TISYA_NATIVE_MVU_FORMAT'),{code:'TISYA_NATIVE_MVU_FORMAT'});
 return JSON.stringify({protocol:'mvu-json-patch',operations:rows.map(row=>row.op==='move'&&row.to!==undefined?{...row,path:row.to}:row)});
}

// Historical native cards put one update after </reply>. Read it through the
// empty vars slot only; never modify mes, merge two updates, or apply a patch.
export function nativeUpdateTail(source,xmlTokens,parse){
 if(typeof source!=='string'||!/^\s*<reply\b/.test(source)||!source.includes('<UpdateVariable>'))return source;
 let depth=0,end=-1,vars=null;
 for(const t of xmlTokens(source,{rawVarsJSON:true})){
  if(t.kind==='open'){
   if(depth===1&&t.name==='vars')vars={start:t.start,openEnd:t.end,end:t.selfClose?t.end:null,empty:t.selfClose};
   if(!t.selfClose)depth++;
  }else if(t.kind==='close'){
   if(depth===2&&t.name==='vars'&&vars){vars.end=t.end;vars.empty=!source.slice(vars.openEnd,t.start).trim();}
   depth--;if(depth===0&&t.name==='reply'){end=t.end;break;}
  }
 }
 if(end<0||!vars?.empty||vars.end===null)return source;
 const tail=source.slice(end),marker=/<StatusPlaceHolderImpl\s*\/>\s*$/.exec(tail),update=(marker?tail.slice(0,marker.index):tail).trim();
 if(!update.startsWith('<UpdateVariable>'))return source;
 nativeVarsJSON(update,parse); // A malformed, duplicate or unknown payload fails visibly.
 return source.slice(0,vars.start)+'<vars format="xml">'+update+'</vars>'+source.slice(vars.end,end)+(marker?'\n'+marker[0]:'');
}

// MVU appends its status marker after rendering a reply. It is a native display
// attachment, never a second reply or a state operation. Preserve it only as an
// extra component in the parsing view; reject arbitrary trailing text normally.
export function nativeStatusTail(source,xmlTokens){
 if(typeof source!=='string'||!/<StatusPlaceHolderImpl\s*\/>\s*$/.test(source))return source;
 let depth=0,end=-1,extra=null;
 for(const t of xmlTokens(source,{rawVarsJSON:true})){
  if(t.kind==='open'){
   if(depth===1&&t.name==='extra')extra={start:t.start,end:t.end,selfClose:t.selfClose};
   if(depth===2&&extra&&!extra.selfClose&&extra.close===undefined&&t.name==='StatusPlaceHolderImpl'&&t.selfClose&&Object.keys(t.attrs).length===0)extra.marker=true;
   if(!t.selfClose)depth++;
  }else if(t.kind==='close'){
   if(depth===2&&t.name==='extra'&&extra)extra.close=t.start;
   depth--;if(depth===0&&t.name==='reply'){end=t.end;break;}
  }
 }
 if(end<0||!extra||!/^\s*<StatusPlaceHolderImpl\s*\/>\s*$/.test(source.slice(end)))return source;
 const head=source.slice(0,end);if(extra.marker)return head;
 return extra.selfClose?head.slice(0,extra.start)+'<extra><StatusPlaceHolderImpl/></extra>'+head.slice(extra.end):head.slice(0,extra.close)+'<StatusPlaceHolderImpl/>'+head.slice(extra.close);
}

// Unknown native protocols stay opaque: retain source for its own writer,
// report the boundary, and never fabricate operations or execute code.
export function sourceVarsJSON(text,parse){
 const value=text.trim();if(!value)return text;
 if(/^<UpdateVariable>/.test(value)&&/<JSONPatch>/.test(value))return nativeVarsJSON(value,parse);
 if(value.startsWith('<')||/^_\.[a-zA-Z]+\(/.test(value))return JSON.stringify({protocol:'external-native',opaque:true,source:value});
 return text;
}

// Locate a protocol block without letting JSON, CDATA or text-slot examples
// end it. Only text-slot boundary scans preserve script/style as HTML raw text;
// the full envelope and machine validators keep their strict XML rules.
export function opaqueBlockEnd(source,start,xmlTokens,protocolBlock=null,machineTags=null){
 const prefix='<reply>',stack=[],boundaryHTMLRawText=['task','anchor','title','body','actions'].includes(protocolBlock);
 for(const t of xmlTokens(prefix+source.slice(start),{literalAmpersands:true,protocolBlock,machineTags,rawVarsJSON:true,boundaryHTMLRawText})){
  if(t.kind==='open'){if(!t.selfClose)stack.push(t.name);}
  else if(t.kind==='close'){
   if(stack.at(-1)?.toLowerCase()!==t.name.toLowerCase())return null;
   if(stack.length===2)return {index:start+t.start-prefix.length,end:start+t.end-prefix.length};
   stack.pop();
  }
 }
 return null;
}

// Models sometimes repeat an empty machine slot inside its own wrapper. Only a
// canonical, attribute-checked outer slot with one attribute-free self-closing
// child and whitespace may collapse. The saved reply and all non-empty nesting
// remain untouched. The returned count feeds the unified diagnostic warnings.
export function collapseEmptyReplySlots(source,xmlTokens){
 if(typeof source!=='string'||!/^\s*<reply\b/.test(source))return {source,count:0};
 const targets=new Set(['cells','vars','archive','proposals']),stack=[],edits=[];
 for(const t of xmlTokens(source,{literalAmpersands:true,rawVarsJSON:true})){
  if(t.kind==='open'){
   const parent=stack.at(-1);
   if(parent?.candidate){
    if(t.name===parent.name&&t.selfClose&&!Object.keys(t.attrs).length&&!parent.inner)parent.inner=true;
    else parent.invalid=true;
   }
   let candidate=false;
   if(!t.selfClose&&targets.has(t.name)){
    const depth=stack.length,position=t.name==='cells'||t.name==='vars'?depth===2&&stack[0]?.name==='reply'&&stack[1]?.name==='extra':depth===1&&stack[0]?.name==='reply',attrs=Object.entries(t.attrs),attrsOk=attrs.length===0||t.name!=='vars'&&attrs.length===1&&attrs[0][0]==='format'&&attrs[0][1]==='form';
    candidate=position&&attrsOk;
   }
   if(!t.selfClose)stack.push({name:t.name,start:t.start,openEnd:t.end,candidate,inner:false,invalid:false});
  }else if(t.kind==='close'){
   const frame=stack.at(-1);
   if(frame?.candidate&&frame.inner&&!frame.invalid&&t.name===frame.name){const open=source.slice(frame.start,frame.openEnd).replace(/\s*>$/,'/>');edits.push([frame.start,t.end,open]);}
   stack.pop();
  }else{
   const frame=stack.at(-1);if(frame?.candidate&&String(t.value??'').trim())frame.invalid=true;
  }
 }
 for(const [a,b,value]of edits.sort((x,y)=>y[0]-x[0]))source=source.slice(0,a)+value+source.slice(b);
 return {source,count:edits.length};
}

// The current reply groups attachments and machine slots in extra. Existing
// consumers still receive their one canonical cells/vars slot in a read-only
// projection. Source bytes, receipts and the native writer are untouched.
export function groupedExtraSlots(source,xmlTokens,names={cells:'cells',vars:'vars'},diagnostics=null){
 if(typeof source!=='string'||!/^\s*<reply\b/.test(source))return source;
 const machine=new Map([['cells','cells'],['vars','vars'],[names.cells?.toLowerCase()??'cells','cells'],[names.vars?.toLowerCase()??'vars','vars']]),stack=[],nested=[],outer=new Set(),taskLiterals=[];let extra=null;
 const misplaced=new Set([names.archive??'archive','proposals',names.actions??'actions','UpdateVariable'].map(name=>name.toLowerCase()));
 const bad=code=>{throw Object.assign(Error(code),{code});};
 for(const t of xmlTokens(source,{literalAmpersands:true,machineTags:names,rawVarsJSON:true})){
  if(stack.at(-1)?.name==='task'){
   if(t.kind==='open'){if(!t.selfClose)taskLiterals.push(t.name);continue;}
   if(t.kind==='close'&&taskLiterals.at(-1)===t.name){taskLiterals.pop();continue;}
   if(t.kind==='close'&&t.name!=='task')continue;
  }
  if(t.kind==='open'){
   // Recover only the single missing boundary between the complete grouped
   // machine pair and the immediately following archive. Other gaps fail closed.
   if(t.name==='archive'&&stack.length===2&&stack[1].name==='extra'&&extra&&!extra.end&&
      nested.length===2&&nested[0].key==='cells'&&nested[1].key==='vars'&&nested.every(n=>n.end)&&
      !source.slice(nested[1].end,t.start).trim()&&!source.slice(t.start).includes('</extra>')){
    stack.pop();extra.end=t.start;extra.implicit=true;
   }
   const lower=t.name.toLowerCase(),inExtra=stack[1]?.name==='extra';
   // Envelope children were already normalized. Only grouped children retain
   // configured aliases; a canonical outer cells slot must not become vars
   // when the user's vars alias happens to be "cells".
   const key=stack.length===1?(['cells','vars'].includes(lower)?lower:null):machine.get(lower);
   const parent=stack.at(-1),owner=stack.findLast(frame=>frame.machine),insideMachine=!!owner;
   const nativeUpdate=parent?.machine==='vars'&&t.name==='UpdateVariable';
   // Reject protocol slots placed inside another slot. Once a vars payload
   // has entered its own native wrapper, its nested field names stay opaque.
   // A top-level reply slot inside an explicitly closed extra would otherwise
   // disappear at settlement. Preserve nested panel markup and custom aliases.
   if(inExtra&&stack.length===2&&!key&&misplaced.has(lower))bad('REPLY_MACHINE_NESTING');
   if(key&&insideMachine&&(parent?.machine||owner.machine==='cells')&&!nativeUpdate)bad('REPLY_MACHINE_NESTING');
   if(stack.length===1&&key){if(outer.has(key))bad('REPLY_DUPLICATE_BLOCK');outer.add(key);}
   if(stack.length===1&&t.name==='extra')extra={end:t.selfClose?t.end:null};
   let slot=null;
   if(inExtra&&key&&!insideMachine){
    if(stack.length!==2)bad('REPLY_MACHINE_NESTING');
    if(nested.some(n=>n.key===key))bad('REPLY_DUPLICATE_BLOCK');
    slot={key,name:t.name,start:t.start,openEnd:t.end,selfClose:t.selfClose};nested.push(slot);
    if(t.selfClose)slot.end=t.end;
   }
   // Count actual native update elements only at a vars payload boundary.
   // JSON strings and CDATA are text tokens, never a second update.
   if(nativeUpdate){
    parent.nativeUpdates=(parent.nativeUpdates??0)+1;
    if(parent.nativeUpdates>1)bad('TISYA_NATIVE_MVU_FORMAT');
   }
   if(!t.selfClose)stack.push({name:t.name,machine:stack.length===1||slot?key:null,slot});
  }else if(t.kind==='close'){
   // A complete, unique native update immediately before </extra> fixes the
   // end of the final vars child. Never infer a JSON or UpdateVariable close.
   const last=stack.at(-1);
   if(t.name==='extra'&&stack.length===3&&stack[1].name==='extra'&&last.machine==='vars'&&last.slot&&
      last.nativeUpdates===1&&last.updateEnd&&!source.slice(last.updateEnd,t.start).trim()){
    last.slot.end=t.start;last.slot.implicit=true;stack.pop();
    if(diagnostics)diagnostics.varsBoundary=1;
   }
   if(t.name==='UpdateVariable'&&stack.at(-2)?.machine==='vars')stack.at(-2).updateEnd=t.end;
   const frame=stack.at(-1);if(t.name==='task')taskLiterals.length=0;
   if(!frame||(frame.machine?frame.name.toLowerCase()!==t.name.toLowerCase():frame.name!==t.name))bad('REPLY_BLOCK');
   if(frame.slot){frame.slot.close=t.start;frame.slot.end=t.end;}
   if(stack.length===2&&t.name==='extra'&&extra)extra.end=t.end;
   stack.pop();if(!stack.length)break;
  }
 }
 if(!nested.length)return source;
 if(!extra?.end||nested.some(n=>!n.end))bad('REPLY_BLOCK');
 if(nested.some(n=>outer.has(n.key)))bad('REPLY_DUPLICATE_BLOCK');
 const canonical=n=>(source.slice(n.start,n.end)+(n.implicit?'</'+n.name+'>':'')).replace(new RegExp('^<'+n.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=[\\s/>])','i'),'<'+n.key).replace(new RegExp('</'+n.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*>$','i'),'</'+n.key+'>');
 if(diagnostics&&extra.implicit)diagnostics.extraBoundary=1;
 const edits=[[extra.end,extra.end,(extra.implicit?'</extra>':'')+nested.sort((a,b)=>a.key==='cells'?-1:b.key==='cells'?1:0).map(canonical).join('\n')],...nested.map(n=>[n.start,n.end,''])];
 for(const [a,b,value]of edits.sort((x,y)=>y[0]-x[0]))source=source.slice(0,a)+value+source.slice(b);
 return source;
}

// Native display attachments can precede or follow an update. Strip only
// recognized direct attachments from the reading copy, then validate the whole
// remaining update. JSON strings and nested CDATA data are never treated as UI.
function nativeDisplayParts(text,xmlTokens,parse){
 const prefix='<reply><vars>',wrap=value=>prefix+value+'</vars></reply>';
 let stack=[],edits=[];
 for(const t of xmlTokens(wrap(text),{literalAmpersands:true,rawVarsJSON:true})){
  if(t.kind==='open'){if(!t.selfClose)stack.push(t.name);}
  else if(t.kind==='close')stack.pop();
  else if(t.kind==='text'&&t.cdata&&stack.length===2)edits.push([t.start-prefix.length,t.end-prefix.length,t.value]);
 }
 for(const [a,b,value]of edits.reverse())text=text.slice(0,a)+value+text.slice(b);
 const attachments=[];let active=null;stack=[];
 for(const t of xmlTokens(wrap(text),{literalAmpersands:true,rawVarsJSON:true})){
  if(t.kind==='open'){
   if(stack.length===2&&Object.keys(t.attrs).length===0&&(t.name==='combat_driver'||t.name==='StatusPlaceHolderImpl'&&t.selfClose)){
    active={name:t.name,start:t.start-prefix.length};attachments.push(active);if(t.selfClose){active.end=t.end-prefix.length;active=null;}
   }
   if(!t.selfClose)stack.push(t.name);
  }else if(t.kind==='close'){
   if(stack.at(-1)!==t.name)throw Object.assign(Error('TISYA_NATIVE_MVU_FORMAT'),{code:'TISYA_NATIVE_MVU_FORMAT'});
   if(active&&stack.length===3){active.end=t.end-prefix.length;active=null;}
   stack.pop();
  }
 }
 const markers=attachments.filter(a=>a.name==='StatusPlaceHolderImpl');if(!markers.length)return null;
 if(markers.length!==1||attachments.some(a=>!a.end))throw Object.assign(Error('TISYA_NATIVE_MVU_FORMAT'),{code:'TISYA_NATIVE_MVU_FORMAT'});
 const display=attachments.map(a=>({name:a.name,raw:a.name==='StatusPlaceHolderImpl'?'<StatusPlaceHolderImpl/>':text.slice(a.start,a.end)}));let update=text;
 for(const a of [...attachments].reverse())update=update.slice(0,a.start)+update.slice(a.end);
 if(!update.trim().startsWith('<UpdateVariable>'))throw Object.assign(Error('TISYA_NATIVE_MVU_FORMAT'),{code:'TISYA_NATIVE_MVU_FORMAT'});
 nativeVarsJSON(update,parse);
 return {update,display};
}
export function nativeStatusInVars(source,xmlTokens,parse){
 if(typeof source!=='string'||!/^\s*<reply\b/.test(source)||!source.includes('StatusPlaceHolderImpl'))return source;
 const stack=[],slots=[];let slot=null,extra=null;
 for(const t of xmlTokens(source,{literalAmpersands:true,rawVarsJSON:true})){
  if(t.kind==='open'){
   if(stack.length===1&&t.name==='vars'){slot={start:t.end,end:t.selfClose?t.end:null};slots.push(slot);if(t.selfClose)slot=null;}
   if(stack.length===1&&t.name==='extra')extra={start:t.start,end:t.end,selfClose:t.selfClose};
   if(extra&&stack.length===2&&stack[1]==='extra'&&t.name==='StatusPlaceHolderImpl'&&t.selfClose&&Object.keys(t.attrs).length===0)extra.marker=true;
   if(!t.selfClose)stack.push(t.name);
  }else if(t.kind==='close'){
   if(stack.length===2&&t.name==='extra'&&extra)extra.close=t.start;
   if(stack.length===2&&t.name==='vars'&&slot){slot.end=t.start;slot=null;}
   stack.pop();if(!stack.length)break;
  }
 }
 if(slots.length!==1||!extra||slots[0].end===null)return source;
 const current=slots[0],parts=nativeDisplayParts(source.slice(current.start,current.end),xmlTokens,parse);if(!parts)return source;
 const display=parts.display.filter(p=>p.name!=='StatusPlaceHolderImpl'||!extra.marker).map(p=>p.raw).join('\n');
 const edits=[[current.start,current.end,parts.update]];
 if(display)edits.push(extra.selfClose?[extra.start,extra.end,'<extra>\n'+display+'\n</extra>']:[extra.close,extra.close,'\n'+display+'\n']);
 for(const [a,b,value]of edits.sort((x,y)=>y[0]-x[0]))source=source.slice(0,a)+value+source.slice(b);
 return source;
}

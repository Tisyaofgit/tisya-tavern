import {clone,fail} from './common.mjs';
import {compilePromptLayerPlan,LAYER_AUTHORITY_IDENTIFIER} from './prompt-layers.mjs';
import {occurrences} from './text-search.mjs';

export function wrapRequestLayer(text,layer){
 if(!['rule','tisya'].includes(layer))fail('REQUEST_LAYER','请求配置层级无效',{layer});
 // Rule and preference blocks already own explicit boundaries. Layer priority
 // stays in layerPlan metadata and never adds XML wrappers to the request.
 return text;
}

const CONFIG_MERGE_SLOTS=Object.freeze(['tisya_pref_narrative','tisya_pref_plot','tisya_pref_style','tisya_pref_portrayal','tisya_pref_lexical_ban']);

// Final projection only: the option registry remains authoritative, while the
// outgoing request contains one active configuration block inside the guide.
export function mergeConfigurationIntoGuide(messages,compiled,{expand=s=>s}={}){
 if(compiled.configMerge==='merged')return {messages,audit:{status:'already-merged',count:0}};
 const entries=compiled.layerPlan?.entries??compilePromptLayerPlan(compiled).entries,target=entries.find(entry=>entry.identifier==='tisya_creative_guide'&&entry.enabled&&!entry.marker);
 const sources=entries.filter(entry=>CONFIG_MERGE_SLOTS.includes(entry.identifier)&&entry.enabled&&!entry.marker&&expand(entry.content??'').trim());
 if(!target||!sources.length){compiled.configMerge='none';return {messages,audit:{status:target?'no-active-config':'guide-disabled',count:0}};}
 const out=clone(messages),map=createPromptSourceMap(out,compiled,{expand}),targetText=expand(target.content??'').trim();
 if(targetText.includes('[ACTIVE.CONFIG]'))fail('CONFIG_MERGE_DUPLICATE','创作引导已经包含当前配置区，未重复合并');
 const find=(entry,text)=>{const found=map.find(text,{role:entry.role??'system'}).found;if(found.length!==1)fail('CONFIG_MERGE_MATCH','配置合并定位缺失或重复',{identifier:entry.identifier,matches:found.length});return found[0];};
 const targetMatch=find(target,targetText),edits=[],sourceMessages=new Set();
 for(const source of sources){const text=expand(source.content??'').trim(),match=find(source,text);if(match.globalStart<targetMatch.globalEnd&&targetMatch.globalStart<match.globalEnd)fail('CONFIG_MERGE_OVERLAP','配置与创作引导重叠，未猜测拼接');edits.push({...match,text:''});sourceMessages.add(match.part.message);}
 const guideClose='[/CREATIVE.GUIDE]',block='[ACTIVE.CONFIG]\n'+sources.map(source=>expand(source.content??'').trim()).join('\n\n')+'\n[/ACTIVE.CONFIG]\n\n@GUIDE.ORDER := 先读人物认知与上述当前配置，再执行@NARRATIVE.BIND、@WORLD.BIND与@CHAR.BIND。输出骨架只继承结论，禁止重新分析或复读配置。';
 const targetBody=targetText.endsWith(guideClose)?targetText.slice(0,-guideClose.length)+block+'\n'+guideClose:targetText+'\n\n'+block;
 edits.push({...targetMatch,text:targetBody});
 for(const part of map.parts){
  let value=part.text;for(const edit of edits.filter(edit=>edit.part===part).sort((a,b)=>b.start-a.start))value=value.slice(0,edit.start)+edit.text+value.slice(edit.end);
  if(part.partIndex===null)part.message.content=value;else part.message.content[part.partIndex].text=value;
 }
 const result=out.filter(message=>!sourceMessages.has(message)||message===targetMatch.part.message||(typeof message.content==='string'?message.content.trim():message.content?.some(part=>part.type!=='text'||part.text.trim())));
 // Keep the compiled ownership directory aligned with the final guide text.
 // Otherwise system-authority projection would misclassify the merged guide as
 // foreign material and wrap it in DreamMaterial.
 target.content=targetBody;
 for(const source of sources){source.enabled=false;source.content='';}
 compiled.configMerge='merged';
 return {messages:result,audit:{status:'merged',target:target.identifier,sources:sources.map(source=>source.identifier),count:sources.length}};
}

// Shared by preset replacement and final projection. History is recognized
// through the enabled preset's exact anchors, never by a quoted short label.
export function createPromptSourceMap(messages,preset,{expand=s=>s}={}){
 if(!Array.isArray(messages))fail('REQUEST_LAYERS_MESSAGES','最终请求缺少消息列表');
 const parts=[];let cursor=0;
 for(const [messageIndex,message]of messages.entries()){
  const add=(text,partIndex)=>{const part={text,partIndex,messageIndex,message,role:message.role,base:cursor};parts.push(part);cursor+=text.length+1;};
  if(typeof message.content==='string')add(message.content,null);
  else if(Array.isArray(message.content))for(const [index,item]of message.content.entries())if(item?.type==='text'&&typeof item.text==='string')add(item.text,index);
 }
 const plan=preset.layerPlan??compilePromptLayerPlan(preset),active=plan.entries.filter(entry=>entry.enabled&&!entry.marker);
 const literalRanges=[];
 for(const entry of active){
  if(!entry.content?.includes('`')||!/DreamMaterial/i.test(entry.content))continue;
  const expanded=expand(entry.content);
  if(typeof expanded!=='string')fail('REQUEST_LAYER_CONTENT','提示词展开结果不是文本',{identifier:entry.identifier});
  const text=expanded.trim();
  const literals=[...text.matchAll(/`[^`\r\n]*`/g)].filter(match=>/DreamMaterial/i.test(match[0]));
  for(const part of parts){
   if(part.role!==entry.role)continue;
   for(const offset of occurrences(part.text,text))for(const literal of literals){
    const start=part.base+offset+literal.index;
    literalRanges.push({start,end:start+literal[0].length});
   }
  }
 }
 // Inline XML examples in the exact enabled prompt are ordinary prose.
 // An actual native boundary elsewhere still has to pass the XML checks.
 const all=parts.map(part=>part.text).join('\0'),ranges=[],tokens=[...all.matchAll(/<\s*\/?\s*DreamMaterial\b/gi)].filter(token=>!literalRanges.some(range=>token.index>=range.start&&token.index<range.end)).map(token=>{
  const at=token.index,tail=all.slice(at);return {at,closing:/^<\/DreamMaterial\s*>/.exec(tail),opening:/^<DreamMaterial\s+source="[^"<>\r\n]*"\s*>/.exec(tail)};
 });
 // Locate exact history anchors without mistaking a sealed native quotation
 // for those anchors. This preliminary pass does not yet validate literals:
 // ordinary history may discuss an unmatched opening or closing tag.
 let stack=[],lastPart=null;
 for(const token of tokens){
  const part=parts.find(part=>token.at>=part.base&&token.at<part.base+part.text.length);
  if(part!==lastPart){stack=[];lastPart=part;}
  if(token.opening)stack.push(token.at);
  else if(token.closing&&stack.length)ranges.push({kind:'native',start:stack.pop(),end:token.at+token.closing[0].length});
 }
 const protection=(part,start,end)=>{
  const a=part.base+start,b=part.base+end;
  // An owned configuration may expand a native outlet in its middle. Keep
  // that complete DreamMaterial child at its lower source authority. A whole
  // historical quotation remains historical even when it contains such a child.
  const containing=ranges.find(range=>a>=range.start&&b<=range.end);
  if(containing)return containing.kind;
  for(const range of ranges){
   if(range.kind==='native'&&a<=range.start&&b>=range.end)continue;
   if(a<range.end&&range.start<b)fail('REQUEST_SOURCE_OVERLAP','配置片段跨越资料边界，未猜测归属');
  }
  return null;
 };
 const find=(text,{role}={})=>{
  const found=[],ignored={native:0,history:0};let wrongRole=0;
  for(const part of parts)for(const start of occurrences(part.text,text)){
   const end=start+text.length,kind=protection(part,start,end);
   if(kind){ignored[kind]++;continue;}
   if(role!==undefined&&part.role!==role){wrongRole++;continue;}
   found.push({part,start,end,globalStart:part.base+start,globalEnd:part.base+end});
  }
  return {found,wrongRole,ignored};
 };
 const open=active.find(entry=>entry.identifier==='tisya_history_open'),close=active.find(entry=>entry.identifier==='tisya_history_close'),historyEnabled=plan.entries.some(entry=>entry.identifier==='chatHistory'&&entry.enabled&&entry.marker);
 let history=null;
 if(historyEnabled&&!open&&!close)fail('REQUEST_HISTORY_BOUNDARY','已启用聊天历史缺少可验证的资料边界');
 if(open||close){
  if(!open||!close)fail('REQUEST_HISTORY_BOUNDARY','历史资料边界只启用了一端');
  const expanded=entry=>{const text=expand(entry.content??'');if(typeof text!=='string')fail('REQUEST_LAYER_CONTENT','提示词展开结果不是文本',{identifier:entry.identifier});return text.trim();};
  const startText=expanded(open),endText=expanded(close);
  if(!startText||!endText)fail('REQUEST_HISTORY_BOUNDARY','已启用历史边界为空');
  const starts=find(startText,{role:open.role}).found,ends=find(endText,{role:close.role}).found;
  if(starts.length!==1||ends.length!==1)fail('REQUEST_HISTORY_BOUNDARY','历史资料边界缺失或重复，未猜测归属',{starts:starts.length,ends:ends.length});
  if(starts[0].globalEnd>ends[0].globalStart)fail('REQUEST_HISTORY_BOUNDARY','历史资料起止顺序无效');
  history={kind:'history',start:starts[0].globalEnd,end:ends[0].globalStart,open:starts[0],close:ends[0]};
 }
 // The verified history window is already lower-layer data. Ignore its literal
 // tags, then strictly validate every native delimiter outside that window.
 ranges.length=0;if(history)ranges.push(history);let opened=null;
 for(const {at,opening,closing}of tokens){
  if(history&&at>=history.start&&at<history.end)continue;
  if(closing){
   if(!opened)fail('REQUEST_SOURCE_BOUNDARY','原生资料结束标记缺少对应起点',{position:at});
   const end=at+closing[0].length;
   if(!parts.some(part=>opened.start>=part.base&&end<=part.base+part.text.length))fail('REQUEST_SOURCE_BOUNDARY','原生资料边界跨越消息或内容片段');
   if(history&&opened.start<history.end&&history.start<end)fail('REQUEST_SOURCE_OVERLAP','原生资料与历史边界交叉');
   ranges.push({kind:'native',start:opened.start,end});opened=null;
  }else if(opening){
   if(opened)fail('REQUEST_SOURCE_BOUNDARY','原生资料边界嵌套，未猜测归属',{position:at});
   opened={start:at};
  }else fail('REQUEST_SOURCE_BOUNDARY','原生资料边界格式无效',{position:at});
 }
 if(opened)fail('REQUEST_SOURCE_BOUNDARY','原生资料起点缺少对应结束标记',{position:opened.start});
 return {parts,ranges,history,protection,find};
}

// Native ingress must already have assigned source provenance. A quotation of
// a preset inside a sealed native source is not another owned preset fragment.
export function applyRequestLayers(messages,compiled,{expand=s=>s}={}){
 if(!Array.isArray(messages))fail('REQUEST_LAYERS_MESSAGES','最终请求缺少消息列表');
 if(compiled.configMerge==='merged'&&messages.some(message=>typeof message.content==='string'&&message.content.includes('[ACTIVE.CONFIG]')))return {messages,audit:{matched:[],wrapped:[],moved:[],skippedEmpty:[],nativeQuotedMatches:0,historyQuotedMatches:0,configMerge:{status:'already-merged',count:0}}};
 const out=clone(messages),plan=compiled.layerPlan??compilePromptLayerPlan(compiled),sourceMap=createPromptSourceMap(out,compiled,{expand}),{parts}=sourceMap;
 const active=plan.entries.filter(entry=>entry.enabled&&!entry.marker),matches=[];
 const audit={version:1,priority:[...plan.priority],matched:[],wrapped:[],moved:[],skippedEmpty:[],nativeQuotedMatches:0,historyQuotedMatches:0,historyBoundary:sourceMap.history?'unique':'not-enabled',boundary:'not-enabled',authority:{present:plan.authority.present,enabled:plan.authority.enabled,inserted:false}};
 const expanded=entry=>{const text=expand(entry.content??'');if(typeof text!=='string')fail('REQUEST_LAYER_CONTENT','提示词展开结果不是文本',{identifier:entry.identifier});return text.trim();};

 function locate(entry,{optional=false,ownedWrapper=false}={}){
  const text=expanded(entry);if(!text){audit.skippedEmpty.push(entry.identifier);return null;}
  const found=[],wrapper=['rule','tisya'].includes(entry.layer)?wrapRequestLayer(text,entry.layer):null;
  let wrongRole=0;
  for(const part of parts){
   const add=(start,end,alreadyWrapped=false)=>{
    const source=sourceMap.protection(part,start,end);if(source){audit[source==='native'?'nativeQuotedMatches':'historyQuotedMatches']++;return;}
    if(part.role!==entry.role){wrongRole++;return;}
    if(!found.some(row=>row.part===part&&row.start===start&&row.end===end))found.push({entry,part,start,end,text,alreadyWrapped,globalStart:part.base+start,globalEnd:part.base+end});
   };
   if(wrapper)for(const at of occurrences(part.text,wrapper))add(at,at+wrapper.length,true);
   if(!ownedWrapper)for(const at of occurrences(part.text,text)){
    if(found.some(row=>row.part===part&&row.alreadyWrapped&&at>=row.start&&at+text.length<=row.end))continue;
    add(at,at+text.length);
   }
  }
  if(found.length>1&&entry.identifier==='tisya_material_boundary_close')return found.at(-1);
  if(found.length>1)fail('REQUEST_LAYER_MATCH','已启用配置在最终请求中重复，未猜测归属',{identifier:entry.identifier,matches:found.length});
  if(!found.length){if(optional)return null;fail(wrongRole?'REQUEST_LAYER_ROLE':'REQUEST_LAYER_MISSING',wrongRole?'已启用配置的最终消息角色不匹配':'最终请求缺少已启用配置，未补造原文',{identifier:entry.identifier,role:entry.role});}
  return found[0];
 }

 const opening=active.find(entry=>entry.identifier==='tisya_material_boundary_open'),closing=active.find(entry=>entry.identifier==='tisya_material_boundary_close');
 let open=null,close=null;
 if(opening&&closing&&expanded(opening)&&expanded(closing)){
  open=locate(opening);close=locate(closing);
  if(open.globalEnd>close.globalStart)fail('REQUEST_LAYER_BOUNDARY','资料层起止顺序无效');
  audit.boundary='unique';
 }
 for(const entry of active){
  if(!['rule','tisya'].includes(entry.layer))continue;
  const match=locate(entry);if(!match)continue;
  if(matches.some(other=>match.globalStart<other.globalEnd&&other.globalStart<match.globalEnd))fail('REQUEST_LAYER_OVERLAP','已启用配置片段重叠，未猜测拆分',{identifier:entry.identifier});
  if(open&&[open,close].some(boundary=>match.globalStart<boundary.globalEnd&&boundary.globalStart<match.globalEnd))fail('REQUEST_LAYER_OVERLAP','配置片段与资料边界重叠',{identifier:entry.identifier});
  matches.push(match);audit.matched.push(entry.identifier);
 }
 const events=new Map(),event=(part,value)=>{if(!events.has(part))events.set(part,[]);events.get(part).push(value);};
 // Preset position belongs to the host. Its explicit layer wrapper carries
 // priority even when the user places a rule between the material markers.
 for(const match of matches){
  if(match.alreadyWrapped)continue;
  event(match.part,{kind:'replace',start:match.start,end:match.end,text:wrapRequestLayer(match.text,match.entry.layer)});
  audit.wrapped.push(match.entry.identifier);
 }
 let prepend=[];
 if(!plan.authority.present&&plan.authority.enabled){
  const authority={...plan.authority,identifier:LAYER_AUTHORITY_IDENTIFIER,layer:'rule'},existing=locate(authority,{optional:true,ownedWrapper:true});
  if(!existing){
   const message={role:authority.role,content:wrapRequestLayer(expanded(authority),'rule')},reset=matches.find(match=>match.entry.identifier==='tisya_new_chat');
   if(reset)event(reset.part,{kind:'insert',start:reset.end,messages:[message],priority:0});
   else prepend=[message];
   audit.authority.inserted=true;
  }
 }

 const result=[...prepend],partsByMessage=new Map();
 for(const part of parts){if(!partsByMessage.has(part.messageIndex))partsByMessage.set(part.messageIndex,new Map());partsByMessage.get(part.messageIndex).set(part.partIndex,part);}
 for(const [messageIndex,message]of out.entries()){
  const textParts=partsByMessage.get(messageIndex);
  if(!textParts||![...textParts.values()].some(part=>events.has(part))){result.push(message);continue;}
  const stringContent=typeof message.content==='string';let buffer=[];
  const append=(text,template)=>{if(text)buffer.push({...clone(template),text});};
  const flush=()=>{
   const content=stringContent?buffer.map(item=>item.text).join(''):buffer;
   const meaningful=stringContent?content.trim().length:content.some(item=>item.type!=='text'||item.text.trim().length);
   if(meaningful)result.push({...clone(message),content});
   buffer=[];
  };
  const items=stringContent?[{type:'text',text:message.content}]:message.content;
  for(const [partIndex,item]of items.entries()){
   const part=textParts.get(stringContent?null:partIndex),operations=part?events.get(part):null;
   if(!operations){buffer.push(clone(item));continue;}
   let at=0;
   for(const operation of operations.sort((a,b)=>a.start-b.start||Number(a.kind!=='insert')-Number(b.kind!=='insert')||(a.priority??0)-(b.priority??0))){
    if(operation.start<at)fail('REQUEST_LAYER_OVERLAP','配置改写与插入位置冲突');
    append(item.text.slice(at,operation.start),item);
    if(operation.kind==='insert'){flush();result.push(...operation.messages.map(message=>clone(message)));at=operation.start;}
    else{append(operation.text,item);at=operation.end;}
   }
   append(item.text.slice(at),item);
  }
  flush();
 }
 const merged=mergeConfigurationIntoGuide(result,compiled,{expand});return {messages:merged.messages,audit:{...audit,configMerge:merged.audit}};
}

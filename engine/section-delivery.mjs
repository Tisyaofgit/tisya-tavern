import {sectionKeys,sectionPrompt} from './section-prompt.mjs';
import {parseNumberedBody} from '../six/paragraphs.mjs';
import {sseData,transformSse} from '../vendor/vertex-transport/wire.mjs';

const codes=new Set(['OFF','PENDING','INCOMPATIBLE','PRESET','UNAVAILABLE','READING','ORDER','CONTENT','NUMBERING',
 'END','FINISH','PACKET','STALE','CANCELLED','NETWORK','TIMEOUT','OK']);
const states=new Set(['empty','collecting','available','unavailable','error','timeout']);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
export function safeSectionDelivery(row){
 return {status:states.has(row?.status)?row.status:'unavailable',code:codes.has(row?.code)?row.code:'UNAVAILABLE',
  sections:count(row?.sections),paragraphs:count(row?.paragraphs),chunks:count(row?.chunks),preview:row?.preview===true};
}

function sectionReader(plan,report,fail){
 let tail='',size=0,index=-1,preview='',pending='';
 const fields={};
 function line(text){
  const trimmed=text.trim(),marker=/^\[\[([a-zA-Z_][\w.-]*)\]\]$/.exec(trimmed);
  if(marker){
   if(marker[1]!==sectionKeys[index+1])fail('ORDER');
   const name=sectionKeys[index];
   if(name){
    fields[name]=fields[name].trim();
    if(['task','title','body'].includes(name)&&!fields[name])fail('CONTENT');
    if(name==='body'){
     try{report.paragraphs=parseNumberedBody(fields.body,{allowDividers:true}).length;}
     catch{fail('NUMBERING');}
    }
   }
   fields[marker[1]]='';report.sections=++index+1;
   return;
  }
  const name=sectionKeys[index];
  if(!name||name==='end'){if(trimmed)fail(name?'END':'ORDER');return;}
  if(/<\/?(?:reply|task|anchor|title|body|extra|cells|vars|archive|proposals|actions)(?=[\s/>]|$)/i.test(text))fail('CONTENT');
  fields[name]+=text+'\n';
  // Only publish complete body lines. Keep the machine blocks and every
  // closing boundary after the body until both the document and wire end.
  if(name!=='body')return;
  if(!preview){
   if(!trimmed)return;
   if(!/^1(?:[ \t　【]|$)/.test(trimmed))fail('NUMBERING');
   preview=head()+trimmed;
  }else if(trimmed)preview+=pending+text.trimEnd();
  else{pending+=text+'\n';return;}
  pending=text.slice(text.trimEnd().length)+'\n';
 }
 function head(){
  return '<reply>\n<task>'+fields.task+'</task>\n<anchor phase="before">'+fields.before+
   '</anchor>\n<title>'+fields.title+'</title>\n'+plan.body;
 }
 function feed(chunk){
  size+=chunk.length;if(size>8*1024*1024)fail('CONTENT');
  if(chunk)report.chunks++;
  const old=preview.length,lines=(tail+chunk).split('\n');tail=lines.pop();
  for(const s of lines)line(s.replace(/\r$/,''));
  return preview.slice(old);
 }
 function finish(){
  if(tail)line(tail.replace(/\r$/,''));
  if(sectionKeys[index]!=='end')fail('END');
  if(preview!==head()+fields.body)fail('CONTENT');
  return '</body>\n<anchor phase="after">'+fields.after+'</anchor>\n<extra>'+fields.extra+
   '<cells>'+fields.cells+'</cells><vars>'+fields.vars+'</vars></extra>\n<archive>'+fields.archive+
   '</archive>\n<proposals>'+fields.proposals+'</proposals>\n'+plan.actions+fields.actions+'</actions>\n</reply>';
 }
 return {feed,finish};
}

export function prepareSections(body,report,current){
 const record=(status,code)=>Object.assign(report,{status,code});
 const skip=code=>{record('unavailable',code);return null;};
 if(!current())return skip('STALE');
 const provider=body.chat_completion_source;
 if(provider&&!['openai','custom','makersuite'].includes(provider))return skip('INCOMPATIBLE');
 if(provider==='custom'&&body.custom_api_format&&!['openai_compat','gemini_generate_content'].includes(body.custom_api_format))return skip('INCOMPATIBLE');
 const mixed=body.messages.some(m=>['tool','function'].includes(m.role)||m.tool_calls?.length||m.function_call||m.tool_call_id);
 const schema=body.json_schema||body.responseSchema||body.responseMimeType&&body.responseMimeType!=='text/plain'||
  body.response_format?.type&&body.response_format.type!=='text';
 if(mixed||schema||body.tools?.length||body.functions?.length||body.function_call!=null||body.tool_choice!=null||
    body.web_search||body.enable_web_search||body.request_images||body.n>1||body.best_of>1)return skip('INCOMPATIBLE');
 const plan=sectionPrompt(body.messages);
 if(!plan)return skip('PRESET');
 Object.assign(report,{sections:0,paragraphs:0,chunks:0,preview:false});
 record('collecting','READING');
 function fail(code){
  record('error',code);
  throw Object.assign(new Error('分区回复未完整通过校验，已停止接收。可在原始响应中核对。'),{code:'SECTION_'+code});
 }
 const guard=()=>{if(!current())fail('STALE');};
 const reader=sectionReader(plan,report,fail);
 let protocol,terminal,hasText=false,previewReady=false,done=false;
 function packet(p){
  guard();
  if(!p||typeof p!=='object'||Array.isArray(p)||p.error||p.promptFeedback?.blockReason||p.candidates&&p.choices)fail('PACKET');
  const list=p.candidates??p.choices;
  if(list!=null&&!Array.isArray(list))fail('PACKET');
  if(!list?.length){
   if(!p.usageMetadata&&!p.usage&&!p.promptFeedback&&!p.modelVersion)fail('PACKET');
   return;
  }
  const c=list[0],kind=p.candidates?'gemini':'openai';
  if(terminal||list.length!==1||!c||(c.index??0)!==0||protocol&&kind!==protocol)fail('PACKET');
  protocol=kind;
  function text(part,key){
   if(part[key]==null)return;
   if(typeof part[key]!=='string')fail('PACKET');
   part[key]=reader.feed(part[key]);
   hasText=true;if(part[key])previewReady=true;
  }
  if(kind==='gemini'){
   if(c.content?.parts!=null&&!Array.isArray(c.content.parts))fail('PACKET');
   for(const part of c.content?.parts??[]){
    if(!part||part.functionCall||part.functionResponse||part.inlineData||part.fileData||part.executableCode||part.codeExecutionResult)fail('PACKET');
    if(!part.thought)text(part,'text');
   }
  }else{
   const msg=c.delta??c.message;
   if(c.delta&&c.message||msg?.tool_calls?.length||msg?.function_call||msg?.refusal)fail('PACKET');
   if(msg)text(msg,'content');
  }
  const finish=c.finishReason??c.finish_reason;
  if(finish){
   if(!['STOP','stop'].includes(finish))fail('FINISH');
   terminal=c;
  }
 }
 function close(){
  guard();
  if(!terminal||!hasText)fail('FINISH');
  const suffix=reader.finish();
  if(protocol==='gemini'){
   terminal.content??={role:'model'};
   const parts=terminal.content.parts??=[];
   const last=parts.findLast(part=>!part.thought&&typeof part.text==='string');
   if(last)last.text+=suffix;
   else parts.push({text:suffix});
  }else{
   const msg=terminal.message??(terminal.delta??={});
   msg.content=(msg.content??'')+suffix;
  }
  record('available','OK');
 }
 function parse(data){
  try{return JSON.parse(data);}catch{fail('PACKET');}
 }
 async function restore(response){
  guard();
  if(!response.ok||!response.body){record('error','NETWORK');return response;}
  if(!/text\/event-stream/i.test(response.headers.get('content-type')??'')){
   const p=parse(await response.text());
   for(const item of Array.isArray(p)?p:[p])packet(item);
   close();
   return new Response(JSON.stringify(p),{status:response.status,headers:{'content-type':'application/json; charset=utf-8'}});
  }
  const delayed=[];
  return transformSse(response,({data,raw},emit)=>{
   if(!data)return emit(raw+'\n\n');
   if(done)fail('PACKET');
   if(data.trim()==='[DONE]'){done=true;return;}
   const p=parse(data);packet(p);
   if(terminal){
    if(delayed.length>=12)fail('PACKET');
    delayed.push(p);
   }else{
    if(previewReady)report.preview=true;
    emit(sseData(p));
   }
  },emit=>{
   close();
   for(const p of delayed)emit(sseData(p));
   if(done)emit(sseData('[DONE]'));
  });
 }
 return {body:{...body,messages:plan.messages},restore};
}

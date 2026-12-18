// This data is private even when public diagnostics are enabled. Only the
// explicit response viewer can request a copy. No headers or request secrets.
import {createSseParser} from '../vendor/vertex-transport/wire.mjs';

export function privateCapture(){
 let status='pending',http=null,mime='',chunks=[],bytes=0,body=null;
 return {
  start(response){http=response.status;mime=response.headers.get('content-type')??'';status='receiving';},
  write(value){bytes+=value.byteLength;chunks.push(value.slice());},
  end(state){
   if(body)return;
   status=state;
   body=new Blob(chunks,{type:'application/octet-stream'});chunks=[];
  },
  info(){return {status,http,bytes};},
  read(){return {...this.info(),mime,body:body??new Blob(chunks,{type:'application/octet-stream'})};},
 };
}

// Observe the matched host response before ANY validation or restoration.
// Drain the response through EOF even if the host stops on a sentinel or
// never reads an HTTP error. Explicit cancellation still reaches the source.
export async function captureResponse(send,capture){
 if(!capture)return send();
 let response;
 try{response=await send();}
 catch(error){capture.end(error?.name==='AbortError'?'cancelled':'network_error');throw error;}
 try{
  capture.start(response);
  if(!response.body||response.bodyUsed||response.body.locked){
   capture.end(response.body?'unavailable':'complete');return response;
  }
  const source=response.body.getReader();
  let cancelled=false;
  const stream=new ReadableStream({
   async start(controller){
    try{
     while(!cancelled){
      const {done,value}=await source.read();
      if(cancelled)return;
      if(done){capture.end('complete');controller.close();return;}
      capture.write(value);
      controller.enqueue(value);
     }
    }catch(error){
     if(!cancelled){
      capture.end(error?.name==='AbortError'?'cancelled':'read_error');
      controller.error(error);
     }
    }finally{source.releaseLock();}
   },
   cancel(reason){cancelled=true;capture.end('cancelled');return source.cancel(reason);},
  });
  return new Response(stream,{status:response.status,statusText:response.statusText,headers:response.headers});
 }catch{capture.end('unavailable');return response;}
}

// Extract views on demand only. Unknown, malformed and non-text content is
// always available in the exact response body, independently of these views.
export function responseParts(text,mime=''){
 const groups=new Map();
 function read(value){
  if(Array.isArray(value)){for(const x of value)read(x);return;}
  if(!value||typeof value!=='object')return;
  const list=value.candidates??value.choices;
  if(!Array.isArray(list))return;
  for(const [i,c]of list.entries()){
   if(!c||typeof c!=='object')continue;
   const index=Number.isSafeInteger(c.index)?c.index:i;
   if(!groups.has(index))groups.set(index,{index,visible:[],summary:[],tools:[]});
   const group=groups.get(index),message=c.delta??c.message;
   if(Array.isArray(c.content?.parts))for(const part of c.content.parts){
    if(typeof part?.text==='string')group[part.thought===true?'summary':'visible'].push(part.text);
    if(part?.functionCall!=null||part?.functionResponse!=null)group.tools.push(part);
   }
   if(typeof message?.content==='string')group.visible.push(message.content);
   for(const key of ['reasoning_content','reasoning'])if(typeof message?.[key]==='string')group.summary.push(message[key]);
   if(message?.tool_calls!=null)group.tools.push(message.tool_calls);
   if(message?.function_call!=null)group.tools.push(message.function_call);
  }
 }
 const parse=raw=>{try{read(JSON.parse(raw));}catch{/* raw data stays intact */}};
 if(/text\/event-stream/i.test(mime)||/^data:/m.test(text)){
  const parser=createSseParser(({data})=>parse(data),Infinity);
  parser.push(new TextEncoder().encode(text));parser.finish();
 }else parse(text);
 return [...groups.values()].map(g=>({...g,visible:g.visible.join(''),summary:g.summary.join('')}));
}

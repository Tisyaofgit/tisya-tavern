const TARGETED_EVENTS=new Set(['MESSAGE_RECEIVED','MESSAGE_UPDATED','MESSAGE_EDITED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED']);

export function messageEventId(name,args){
 if(!TARGETED_EVENTS.has(name))return null;
 const id=args?.[0];
 return typeof id==='number'&&Number.isSafeInteger(id)||typeof id==='string'&&/^\d+$/u.test(id)?String(id):null;
}

// Coalesce host bursts without decorating the whole chat for a one-row edit.
// Unknown event payloads retain the conservative full refresh behavior.
export function createMessageEventScheduler({decorate,findById,onBefore=()=>{},onGenerationStart=null,onGenerationEnd=null,schedule=callback=>setTimeout(callback,0),cancel=clearTimeout}){
 let timer=null,all=false,started=null,ended=false,ids=new Set(),active=true;
 function flush(){
  timer=null;if(!active)return;
  const everything=all,start=started,finish=ended,targets=new Set(ids);all=false;started=null;ended=false;ids.clear();
  if(everything){decorate(null);return;}
  if(start&&!finish)onGenerationStart(start.type);
  if(finish){
   const tail=onGenerationEnd();
   if(tail!=null)targets.add(String(tail));
  }
  const nodes=[...targets].map(findById);
  if(nodes.some(node=>!node))decorate(null);else for(const node of nodes)decorate(node);
 }
 return {
  notify(name,args=[]){
   if(!active)return;onBefore();const id=messageEventId(name,args);
   if(name==='GENERATION_STARTED'&&onGenerationStart){started={type:args[0]};if(ended)all=true;}
   else if((name==='GENERATION_ENDED'||name==='GENERATION_STOPPED')&&onGenerationEnd)ended=true;
   else if(id===null)all=true;else ids.add(id);
   if(timer!==null)cancel(timer);timer=schedule(flush);
  },
  dispose(){active=false;if(timer!==null)cancel(timer);timer=null;ids.clear();all=false;},
 };
}

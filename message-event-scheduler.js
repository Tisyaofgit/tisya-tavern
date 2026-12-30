const TARGETED_EVENTS=new Set(['MESSAGE_RECEIVED','MESSAGE_UPDATED','MESSAGE_EDITED','MESSAGE_SWIPED','MESSAGE_SWIPE_DELETED']);

export function messageEventId(name,args){
 if(!TARGETED_EVENTS.has(name))return null;
 const id=args?.[0];
 return typeof id==='number'&&Number.isSafeInteger(id)||typeof id==='string'&&/^\d+$/u.test(id)?String(id):null;
}

// Coalesce host bursts without decorating the whole chat for a one-row edit.
// Unknown event payloads retain the conservative full refresh behavior.
export function createMessageEventScheduler({decorate,decorateBatch,findById,onBefore=()=>{},onGenerationStart=null,onGenerationEnd=null,schedule=callback=>setTimeout(callback,0),cancel=clearTimeout}){
 let pending=null,active=true;
 function cancelPending(){
  const batch=pending;
  pending=null;
  if(batch)cancel(batch.timer);
 }
 function flush(batch){
  // A cancelled task may already be runnable. Never drain another visit's IDs.
  if(batch!==pending)return;
  pending=null;
  const {all,started,ended,ids}=batch;
  if(all){decorate(null);return;}
  if(started&&!ended)onGenerationStart(started.type);
  if(ended){
   const tail=onGenerationEnd();
   if(tail!=null)ids.add(String(tail));
  }
  if(!ids.size)return;
  const nodes=new Set();
  for(const id of ids){
   const node=findById(id);
   if(!node){decorate(null);return;}
   nodes.add(node);
  }
  if(decorateBatch)decorateBatch([...nodes]);
  else for(const node of nodes)decorate(node);
 }
 return {
  notify(name,args=[]){
   if(!active)return;
   onBefore();
   if(!active)return;
   const batch=pending??{all:false,started:null,ended:false,ids:new Set()};
   const id=messageEventId(name,args);
   if(name==='GENERATION_STARTED'&&onGenerationStart){batch.started={type:args[0]};if(batch.ended)batch.all=true;}
   else if((name==='GENERATION_ENDED'||name==='GENERATION_STOPPED')&&onGenerationEnd)batch.ended=true;
   else if(id===null)batch.all=true;else if(!batch.all)batch.ids.add(id);
   if(pending)return;
   pending=batch;
   batch.timer=schedule(()=>flush(batch));
  },
  cancelPending,
  dispose(){active=false;cancelPending();},
 };
}

// Hold only idle decorations while the native host assembles the request.
// Never wait for an animation frame or for the model. A missed terminal
// event should neither freeze the scene nor affect a later generation.
export function createGenerationVisuals({apply,schedule=setTimeout,cancel=clearTimeout}){
 let current=null;
 const counts={holds:0,timeouts:0,errors:0};
 function set(held){
  try{apply(held);}catch{counts.errors++;}
 }
 function release(owner=current){
  if(!owner||owner!==current)return;
  current=null;cancel(owner.timer);set(false);
 }
 function begin(early=false){
  const previous=current,owner={};
  current=owner;
  if(previous)cancel(previous.timer);
  owner.timer=schedule(()=>{if(owner===current){if(!early)counts.timeouts++;release(owner);}},early?4000:45000);
  if(!previous){counts.holds++;set(true);}
  return owner;
 }
 function prime(event){
  if(!current&&event.target?.closest?.('#send_but')&&!event.defaultPrevented)begin(true);
 }
 return {prime,begin:()=>begin(),release,owner:()=>current,report:()=>({...counts,held:!!current})};
}

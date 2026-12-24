import {clone} from './common.mjs';

// Touch WebViews and small devices share their memory budget with the UI.
// An absent browser profile (CLI / SSR) keeps the normal desktop policy.
export function constrainedWorkspace(env=globalThis){
 const info=env.navigator;
 return Boolean(/Android|iPhone|iPad|iPod/i.test(info?.userAgent??'')||
  info?.deviceMemory>0&&info.deviceMemory<=4||
  info?.maxTouchPoints>0&&(env.matchMedia?.('(pointer: coarse)')?.matches===true||env.innerWidth<=768));
}
// Cache only exact input bytes. Revisions alone cannot identify mutable host evidence.
export function snapshotProjection(project,{retain=true}={}){
 if(!retain)return Object.assign((...args)=>project(...args),{clear(){}});

 let previousKey,previousValue;
 const run=(...args)=>{
  const key=JSON.stringify(args);
  if(key===previousKey)return clone(previousValue);
  const value=project(...args);
  previousValue=clone(value);previousKey=key;
  return value;
 };
 run.clear=()=>{previousKey=undefined;previousValue=undefined;};
 return run;
}

import {createConfiguration,CONFIG_KEY} from './engine/config.mjs';
import {storyAvatar} from './engine/identity.mjs';
import {performance} from 'node:perf_hooks';
for (const N of [1,100,500]){
 const ctx={characterId:0,chatId:'c'+(N-1),chatMetadata:{},extensionSettings:{}};
 const service=createConfiguration({getContext:()=>ctx});
 const data=ctx.extensionSettings[CONFIG_KEY]={format:1,stories:Object.fromEntries(Array.from({length:N},(_,i)=>[JSON.stringify(['character','0','c'+i]),{userMode:'bound',userBinding:{entityId:'a'+i},wish:'潮水'.repeat(1400)+i,phoneWorld:{worldId:'w'+i},play:{choices:{x:'z'}}}]))};
 const fn=()=>{if(service.extensionScope)return service.extensionScope();const story=service.read().story??{};return {ownerId:storyAvatar({story}).binding?.entityId??null,worldId:story.phoneWorld?.worldId??null,outputConfigId:story.outputConfigId??null};};
 let times=[];
 for(let i=0;i<115;i++){
  let t=performance.now(),s=JSON.stringify(fn());if(i>14)times.push(performance.now()-t);
  if(!s.includes('a'+(N-1)))throw Error();
 }
 times.sort((x,y)=>x-y);console.log(JSON.stringify({N,bytes:Buffer.byteLength(JSON.stringify(data)),median:times[49],p95:times[94]}));
}

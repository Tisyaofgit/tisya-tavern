import {stableId} from './common.mjs';

const tableId='T_PREF_WORLD_WORKSHOP';
const schema={id:tableId,label:'工坊 · 当前聊天',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','记录编号','ID'],['payload','工坊数据','JSON']].map(([key,label,type])=>({key,label,type,program_owned:true,prompt_omit:true}))};
const key=name=>stableId(['world-workshop',name]);
const invalid=()=>{throw Object.assign(Error('工坊进度不完整，未覆盖存档。'),{code:'WORKSHOP_DATA'})};
const rows=bundle=>bundle?.state?.tables?.[tableId]??{};
function read(row){
 if(!row?.values?.payload||row.states?.payload&&row.states.payload!=='known')invalid();
 try{return typeof row.values.payload==='string'?JSON.parse(row.values.payload):structuredClone(row.values.payload)}catch{invalid()}
}
// The manifest is the compare-and-swap fence shared by layout, roster and game.
// A layer or a character is rewritten only if its serialized value changed.
export function resumeWorkshop(bundle){
 const data=rows(bundle),manifest=data[key('head')];
 if(!manifest){if(Object.keys(data).length)invalid();return {version:null,progress:null}}
 const {version,layers,world}=read(manifest);
 if(!version||!Array.isArray(layers)||!layers.includes('w')||!world?.path?.length)invalid();
 const maps=Object.fromEntries(layers.map(id=>[id,read(data[key('map/'+id)])]));
 if(world.path.some(id=>!Object.hasOwn(maps,id)))invalid();
 const team=Array.from({length:4},(_,i)=>read(data[key('role/'+i)]));
 const game=read(data[key('game')]);
 return {version,progress:{atlas:{...world,team,maps,undo:[]},game}};
}
export function planWorkshop(bundle,expected,progress){
 const prior=rows(bundle),head=prior[key('head')];
 if((head?read(head).version:null)!==expected)throw Object.assign(Error('另一页已修改工坊，请重新打开。'),{code:'WORKSHOP_CONFLICT'});
 if(!head&&Object.keys(prior).length)invalid();
 const {maps,team,undo,...world}=progress.atlas;
 if(!maps.w||team.length!==4||!progress.game||!world.path.length||world.path.some(id=>!Object.hasOwn(maps,id)))invalid();
 const changes=[],retained=new Set(),version=crypto.randomUUID();
 function put(name,item){
  const recordId=key(name),payload=JSON.stringify(item);
  retained.add(recordId);
  const row=prior[recordId];
  if(row&&JSON.stringify(read(row))===payload)return;
  changes.push({tableId,recordId,values:{payload}});
 }
 for(const [id,m] of Object.entries(maps))put('map/'+id,m);
 team.forEach((p,i)=>put('role/'+i,p));
 put('game',progress.game);
 for(const recordId of Object.keys(prior))if(recordId!==key('head')&&!retained.has(recordId))changes.push({tableId,recordId,remove:true});
 if(!changes.length)return null;
 put('head',{version,layers:Object.keys(maps),world});
 return {version,patch:{operationId:'world-workshop:'+version,contextKey:bundle.contextKey,expectedRevision:bundle.revision,
  source:{kind:'world-workshop'},changes,schema:[schema]}};
}
export const workshopCodes=['OK','WORKSHOP_DATA','WORKSHOP_LOAD','WORKSHOP_SAVE','WORKSHOP_CONFLICT','WORKSHOP_TIMEOUT','CHAT_CHANGED','FLOW_DATA','FLOW_RULE'];
export function workshopSession({read,commit,live}){
 let version,contextKey,busy=false;
 const check=()=>{if(!live())throw Object.assign(Error('聊天已切换'),{code:'CHAT_CHANGED'})};
 return {
  async load(){
   check();const bundle=await read();check();
   if(!bundle?.contextKey)invalid();
   const value=resumeWorkshop(bundle);version=value.version;contextKey=bundle.contextKey;
   return value.progress;
  },
  async save(progress){
   check();if(busy||!contextKey)invalid();busy=true;
   try{
    const bundle=await read();check();
    if(bundle?.contextKey!==contextKey)invalid();
    const task=planWorkshop(bundle,version,progress);if(!task)return 0;
    await commit(task.patch,check);check();
    version=task.version;return task.patch.changes.length;
   }finally{busy=false}
  }
 };
}

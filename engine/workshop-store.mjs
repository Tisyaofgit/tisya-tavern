import {floorAt,linkedRoute} from './atelier/floor-links.mjs'
import {stableId} from './common.mjs';

const tableId='T_PREF_WORLD_WORKSHOP';
const schema={id:tableId,label:'工坊 · 当前聊天',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','记录编号','ID'],['payload','工坊数据','JSON']].map(([key,label,type])=>({key,label,type,program_owned:true,prompt_omit:true}))};
const key=name=>stableId(['world-workshop',name]);
const scopeKey=(scope={})=>stableId(['workshop-material',scope.world_ref||'',scope.session_ref||'',scope.branch_ref||'main']);
export function readWorkshopView(state,scope,owner){
 const data=state?.tables?.[tableId],head=data?.[key('head')];
 if(!head)return null;
 const {world,deliveryScope,layers}=read(head),settings=world?.share;
 if(!settings||(!settings.map&&!settings.owner)||deliveryScope!==scopeKey({...state.runtime?.scope,...scope}))return null;
 const path=[];
 if(settings.map===true){
  const ids=world.path;
  if(!Array.isArray(ids)||ids[0]!=='w'||ids.length>64)return null;
  for(const id of ids){
   if(!layers.includes(id))return null;
   if(path.length){
    const parent=path.at(-1),o=parent.items[parent.pick.x+','+parent.pick.y];
    if(!o?.inside||o.hidden||!floorAt(ids[path.length-1],o,id)){path.length=0;break}
   }
   path.push(read(data[key('map/'+id)]));
  }
 }
 const game=owner&&settings.owner===owner&&['numbers','words'].includes(settings.life)?read(data[key('game')]):null;
 return {path,settings,game};
}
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
 const {version,layers,world,deliveryScope}=read(manifest);
 if(world?.share&&deliveryScope!==scopeKey(bundle.state.runtime?.scope))delete world.share;
 if(!version||!Array.isArray(layers)||!layers.includes('w')||!world?.path?.length)invalid();
 const maps=Object.fromEntries(layers.map(id=>[id,read(data[key('map/'+id)])]));
 if(!linkedRoute(maps,world.path))invalid();
 const team=Array.from({length:4},(_,i)=>read(data[key('role/'+i)]));
 const game=read(data[key('game')]);
 return {version,progress:{atlas:{...world,team,maps,undo:[]},game}};
}
export function planWorkshop(bundle,expected,progress){
 const prior=rows(bundle),head=prior[key('head')];
 const saved=head&&read(head);
 if((saved?saved.version:null)!==expected)throw Object.assign(Error('另一页已修改工坊，请重新打开。'),{code:'WORKSHOP_CONFLICT'});
 if(!head&&Object.keys(prior).length)invalid();
 const {maps,team,undo,...world}=progress.atlas;
 if(!maps.w||team.length!==4||!progress.game||!world.path.length||!linkedRoute(maps,world.path))invalid();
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
 // Switching scope or delivery mode can be a manifest-only save.
 const layers=Object.keys(maps),deliveryScope=world.share?scopeKey(bundle.state.runtime?.scope):undefined;
 if(!changes.length&&saved?.deliveryScope===deliveryScope&&JSON.stringify(saved.world)===JSON.stringify(world)&&JSON.stringify(saved.layers)===JSON.stringify(layers))return null;
 put('head',{version,layers,world,...(deliveryScope?{deliveryScope}:{})});
 return {version,patch:{operationId:'world-workshop:'+version,contextKey:bundle.contextKey,expectedRevision:bundle.revision,
  source:{kind:'world-workshop'},changes,schema:[schema]}};
}
export const workshopCodes=['OK','WORKSHOP_DATA','WORKSHOP_LOAD','WORKSHOP_SAVE','WORKSHOP_CONFLICT','WORKSHOP_TIMEOUT','GEAR_MIGRATION','CHAT_CHANGED','FLOW_DATA','FLOW_RULE','ACTOR_RULE','ACTOR_DATA','ACTOR_LOCKED'];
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

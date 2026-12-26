import {floorAt,linkedRoute} from './atelier/floor-links.mjs'
import {stableId} from './common.mjs';

const tableId='T_PREF_WORLD_WORKSHOP';
const schema={id:tableId,label:'工坊 · 当前聊天',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','记录编号','ID'],['payload','工坊数据','JSON']].map(([key,label,type])=>({key,label,type,program_owned:true,prompt_omit:true}))};
const key=name=>stableId(['world-workshop',name]);
const scopeKey=(scope={})=>stableId(['workshop-material',scope.world_ref||'',scope.session_ref||'',scope.branch_ref||'main']);
export function readWorkshopView(state,scope,owner,allowed=()=>false){
 const data=state?.tables?.[tableId],head=data?.[key('head')];
 if(!head)return null;
 const {world,deliveryScope,layers}=read(head),settings=world?.share;
 if(!settings||(!settings.map&&!settings.owner&&!settings.appearances?.length)||deliveryScope!==scopeKey({...state.runtime?.scope,...scope}))return null;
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
 const looks=new Map();
 for(const link of (settings.appearances||[]).slice(0,4)){
  if(!Number.isInteger(link?.slot)||link.slot<0||link.slot>3||!allowed(link.dossier)||looks.has(link.dossier))continue;
  const look=read(data[key('role/'+link.slot)])?.look;
  if(look&&Array.isArray(link.fields))looks.set(link.dossier,{look,fields:link.fields});
 }
 return {path,settings,game,looks};
}
const invalid=()=>{throw Object.assign(Error('工坊进度不完整，未覆盖存档。'),{code:'WORKSHOP_DATA'})};
const rows=bundle=>bundle?.state?.tables?.[tableId]??{};
function read(row){
 if(!row?.values?.payload||row.states?.payload&&row.states.payload!=='known')invalid();
 try{return typeof row.values.payload==='string'?JSON.parse(row.values.payload):structuredClone(row.values.payload)}catch{invalid()}
}
// The manifest is the compare-and-swap fence shared by layout, roster and game.
// A layer or a character is rewritten only if its serialized value changed.
// Only read the current world's reviewed editions and roster, never maps or game saves.
export function worldEditions(bundle){
 const data=rows(bundle),head=data[key('head')],book=scopeKey(bundle.state.runtime?.scope)
 if(!head)return {library:[]}
 const {version,books=[],deliveryScope,teamScope}=read(head)
 const library=books.includes(book)?read(data[key('genesis/'+book)]).library:[]
 const owner=teamScope??deliveryScope
 const team=owner&&owner!==book?[]:Array.from({length:4},(_,i)=>read(data[key('role/'+i)]))
 if(!version||!Array.isArray(library))invalid()
 return {version,book,library,team}
}
export function resumeWorkshop(bundle){
 const data=rows(bundle),manifest=data[key('head')];
 if(!manifest){if(Object.keys(data).length)invalid();return {version:null,progress:null}}
 const {version,layers,world,deliveryScope,books=[]}=read(manifest);
 const book=scopeKey(bundle.state.runtime?.scope);
 if(books.includes(book))world.genesis=read(data[key('genesis/'+book)]);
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
 const {maps,team,undo,genesis,...world}=progress.atlas;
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
 const books=[...(saved?.books||[])],book=scopeKey(bundle.state.runtime?.scope);
 for(const id of books)retained.add(key('genesis/'+id));
 if(genesis){
  if(!books.includes(book))books.push(book);
  put('genesis/'+book,genesis);
 }
 for(const recordId of Object.keys(prior))if(recordId!==key('head')&&!retained.has(recordId))changes.push({tableId,recordId,remove:true});
 // Switching scope or delivery mode can be a manifest-only save.
 const teamScope=!saved||changes.some(c=>team.some((_,i)=>c.recordId===key('role/'+i)))?scopeKey(bundle.state.runtime?.scope):saved.teamScope??saved.deliveryScope;
 const layers=Object.keys(maps),deliveryScope=world.share?scopeKey(bundle.state.runtime?.scope):undefined;
 if(!changes.length&&saved?.deliveryScope===deliveryScope&&JSON.stringify(saved.world)===JSON.stringify(world)&&JSON.stringify(saved.layers)===JSON.stringify(layers))return null;
 put('head',{version,layers,world,...(teamScope?{teamScope}:{}),...(books.length?{books}:{}),...(deliveryScope?{deliveryScope}:{})});
 return {version,patch:{operationId:'world-workshop:'+version,contextKey:bundle.contextKey,expectedRevision:bundle.revision,
  source:{kind:'world-workshop'},changes,schema:[schema]}};
}
export const workshopCodes=['OK','WORKSHOP_DATA','WORKSHOP_LOAD','WORKSHOP_SAVE','WORKSHOP_CONFLICT','WORKSHOP_TIMEOUT','GEAR_MIGRATION','CHAT_CHANGED','FLOW_DATA','FLOW_RULE','ACTOR_RULE','ACTOR_DATA','ACTOR_LOCKED'];
export function workshopSession({read,commit,live}){
 let version,contextKey,origin,busy=false;
 const check=()=>{if(!live())throw Object.assign(Error('聊天已切换'),{code:'CHAT_CHANGED'})};
 return {
  editionTarget(uid,record){
   check()
   if(busy||!version||!contextKey)invalid()
   return {uid,record,contextKey,version,book:origin}
  },
  async load(){
   check();const bundle=await read();check();
   if(!bundle?.contextKey)invalid();
   const value=resumeWorkshop(bundle);version=value.version;contextKey=bundle.contextKey;origin=scopeKey(bundle.state.runtime?.scope);
   return value.progress;
  },
  async save(progress){
   check();if(busy||!contextKey)invalid();busy=true;
   try{
    const bundle=await read();check();
    if(bundle?.contextKey!==contextKey)invalid();
    if(progress.atlas?.genesis&&origin!==scopeKey(bundle.state.runtime?.scope))throw Object.assign(Error('创世所在分支已变化，请重开工坊'),{code:'WORKSHOP_CONFLICT'});
    const task=planWorkshop(bundle,version,progress);if(!task)return 0;
    await commit(task.patch,check);check();
    version=task.version;return task.patch.changes.length;
   }finally{busy=false}
  }
 };
}

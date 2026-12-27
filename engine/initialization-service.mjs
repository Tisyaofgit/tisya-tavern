import {clone,digest,fail,stableId} from './common.mjs';
import {normalizeWorldlineConfig,projectWorldlineConfig,worldlineChanges} from './worldline-config.mjs';
import {listWorldlineOpenings} from './worldline-openings.mjs';
import {characterDossierId} from './character-identity.mjs';
import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs';
import {carriedItemChanges} from './journey-mail-store.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const fresh=value=>check(value,'INITIALIZATION_STALE','聊天、人物或开局版本已变化，请重新核对');
const same=(a,b)=>digest(a)===digest(b);
const ITEMS='T_STATIC_ITEMS_SKILLS',PERSON='T_SYS_ENTITIES',DOSSIER='T_CHAR_DOSSIER';
// The Matrix journal already belongs to one save. Changing a line, branch,
// protagonist, item list or package version must never create a second grant.
const openingId='initial-opening:once';
function started(db){
 const receipt=db.state.runtime.receipts?.[openingId];
 if(!receipt)return false;
 const source=receipt.result?.source;
 check(receipt.status==='COMMITTED'&&receipt.operation_id===openingId&&source?.kind==='initial-opening'&&
  source.selection&&source.fingerprint===digest(source.selection),'INITIALIZATION_RECEIPT','开局凭据不完整，请核对原存档');
 return true;
}

export function createInitializationService({identity,worldline=null,database,workspace,getBinding=()=>null,archiveName=()=>'',capture=()=>()=>true}){
 check(identity&&typeof identity.read==='function','INITIALIZATION_SERVICE','初始化缺少用户身份服务');
 function plan({config,bundle,userMode,originRef=null,creation=null,conditionStates={},scope}={}){
  const normalized=normalizeWorldlineConfig(config),state=bundle?.state??bundle;
  // The persona may not exist at this stage. Project the selected cast
  // now and validate both actor references on the full database at start.
  const [change]=worldlineChanges({...normalized,user_ref:'',interaction_target_ref:''});
  const world=projectWorldlineConfig({state:{tables:{...state?.tables,[change.tableId]:{[change.recordId]:change}}}},{conditionStates});
  check(['existing','new'].includes(userMode),'INITIALIZATION_USER_MODE','用户来源须为既有原点或新建档案');
  if(userMode==='existing')check(originRef,'INITIALIZATION_ORIGIN_REQUIRED','请选择既有人物原点');
  if(userMode==='new')check(creation?.draft&&creation?.receipt,'INITIALIZATION_DRAFT_REQUIRED','请先完成并保存完整人物档案');
  return {format:'tisya.initialization-plan/1',worldline:normalized,worldProjection:{activeRoles:clone(world.activeRoles),excludedRoles:clone(world.excludedRoles)},user:{mode:userMode,originRef:clone(originRef),creation:clone(creation)},steps:['worldline','persona','dossier','entity','references','binding','media'],interaction_target_ref:normalized.interaction_target_ref,contextKey:bundle?.contextKey,scope:clone(scope)};
 }
 async function bindUser(id,{chat=true,character=false,global=false}={}){
  const selected=await identity.select({id,revision:identity.read().revision,chat,character,global});
  check(selected,'INITIALIZATION_BIND','用户身份绑定未返回回执');return selected;
 }
 async function snapshot(){
  if(!worldline)return null;
  return worldline.readSnapshot?worldline.readSnapshot():{config:await worldline.read()};
 }
 async function execute(input){
  const prepared=input?.format==='tisya.initialization-plan/1'?clone(input):plan(input);
  const {user,worldline:config,contextKey}=prepared,current=capture();
  check(['existing','new'].includes(user?.mode)&&(user.mode==='existing'?user.originRef:user.creation?.draft&&user.creation?.receipt)&&
   (input.userMode===undefined||input.userMode===user.mode)&&['originRef','creation'].every(k=>input[k]===undefined||same(input[k],user[k])),
   'INITIALIZATION_PLAN_CHANGED','人物来源与预览不一致，请重新核对');
  const before=await snapshot();fresh(current()&&(!before||((contextKey===undefined||contextKey===before.contextKey)&&same(config,before.config))));
  const slots=identity.read();
  const existing=user.mode==='existing'?(slots.personas??[]).filter(p=>{
   const origin=p.descriptor?.[user.originRef.database?'tisyaMatrixOrigin':'tisyaOrigin'];
   return origin&&same(origin,user.originRef);
  }):[];
  check(existing.length<2,'INITIALIZATION_AMBIGUOUS','同一原点有多个身份，请先选择身份');
  const created=existing.length?{id:existing[0].id,reference:user.originRef}:user.mode==='existing'?
   await identity.createFromOrigin(user.originRef):await identity.createFromMatrix(user.creation);
  check(created?.id,'INITIALIZATION_CREATE','人物原点创建未返回身份槽位');
  fresh(current());
  if(slots.active!==created.id||prepared.scope)await bindUser(created.id,prepared.scope);
  const reference=created.reference??user.originRef;
  let configured=config;
  if(worldline&&reference?.entityId&&!(existing.length&&config.user_ref===reference.entityId)){
   try{
    const latest=await snapshot();
    fresh(current()&&latest.contextKey===before.contextKey&&same(config,latest.config));
    configured=await worldline.save(normalizeWorldlineConfig({...config,user_ref:reference.entityId}),{contextKey:latest.contextKey});
   }catch(error){fail('INITIALIZATION_WORLDLINE_PENDING','用户身份已保存，世界配置尚未更新，请回到世界配置继续核对',{reference,cause:error});}
  }
  return {status:'initialized',personaId:created.id,reference:clone(reference),worldline:configured,interaction_target_ref:config.interaction_target_ref,steps:prepared.steps};
 }

 // Only the screen preview is transient. Replay authority always comes from
 // the committed Matrix receipt, even when every item has since been spent.
 const previews=new WeakMap(),stats={code:'OK',previews:0,committed:0,replayed:0,blocked:0};
 const replay=()=>{stats.code='ALREADY_STARTED';stats.replayed++;return {status:'already-started'};};
 function liveSelection(){
  const b=getBinding();
  return {archive:archiveName(),binding:b?{database:b.database===true,entity:b.entityId??'',dossier:b.dossierId??'',context:b.contextKey??''}:null};
 }
 function resolve(db,live,items){
  const {state}=db,{config,activeRoles,excludedRoles}=projectWorldlineConfig(db);
  const matches=listWorldlineOpenings({bundle:db,workspace,archiveName:live.archive}).filter(row=>
   config.opening_ref&&row.opening_ref===config.opening_ref&&row.worldline_ref===config.worldline_ref&&row.archive_ref===config.archive_ref);
  check(matches.length===1,'INITIALIZATION_SCENE','请先选定可用的历史、时代或世界包开局线');
  const scene=matches[0],b=live.binding,owner=config.user_ref||b?.entity;
  const scope={...state.runtime.scope,audience:'player',subject_ref:owner},meta=matrixRecordIndex(state);
  const visible=(t,id)=>id&&matrixRecordVisible(state,t,id,scope,meta);
  const field=(t,id,k)=>{
   const row=state.tables[t][id],spec=state.schema[t]?.fields.find(f=>f.key===k);
   return spec&&matrixFieldVisible(spec,row,scope,t,state,id)?row.values[k]:undefined;
  };
  const dossier=owner&&characterDossierId(state,owner);
  check(visible(PERSON,owner)&&visible(DOSSIER,dossier)&&(!b||(b.database&&owner===b.entity&&dossier===b.dossier&&(!b.context||b.context===db.contextKey))),
   'INITIALIZATION_ACTOR','请核对主控、当前身份和人物档案的绑定');
  if(scene.source==='matrix'){
   const [t,...parts]=scene.opening_ref.split('#');
   check(visible(t,parts.join('#')),'INITIALIZATION_SCENE','所选开场当前不可用');
  }
  const cast=[...new Set([owner,config.interaction_target_ref,...activeRoles.map(r=>r.entity_ref)].filter(Boolean))];
  check(cast.every(id=>visible(PERSON,id)&&!excludedRoles.some(r=>r.entity_ref===id)),'INITIALIZATION_CAST','所选人物未满足登场条件，请核对世界线');
  const choices=[];
  for(const itemRef of Object.keys(state.tables[ITEMS]??{})){
   if(!visible(ITEMS,itemRef))continue;
   const name=field(ITEMS,itemRef,'name'),category=field(ITEMS,itemRef,'category');
   if(typeof name!=='string'||!name.trim()||/技能|配方|货币|skill|recipe|currency/i.test(category??''))continue;
   choices.push({itemRef,name:name.trim()});
  }
  const byId=new Map(choices.map(row=>[row.itemRef,row]));
  check(Array.isArray(items)&&items.every(row=>byId.has(row?.itemRef)&&Number.isSafeInteger(row.quantity)&&row.quantity>0)&&
   new Set(items.map(row=>row.itemRef)).size===items.length,'INITIALIZATION_ITEMS','初始物品须可用且不重复，数量须为正整数');
  const goods=items.map(({itemRef,quantity})=>({...byId.get(itemRef),quantity})).sort((a,b)=>a.itemRef.localeCompare(b.itemRef));
  const selection={worldline:config.worldline_ref,opening:config.opening_ref,archive:config.archive_ref,version:scene.version??'',revision:config.revision,
   scene:digest(scene),owner,dossier,cast,variants:activeRoles.map(r=>[r.entity_ref,r.variant_ref??'']),items:goods.map(({itemRef,quantity})=>({itemRef,quantity}))};
  const names=cast.map(id=>field(PERSON,id,'name')||'已绑定人物');
  return {selection,view:{status:'ready',scene:scene.label,version:selection.version,actor:names[0],others:names.slice(1),choices,items:goods}};
 }
 async function previewOpening({items=[],from,contextKey,configRevision}={}){
  const visit=capture(),live=liveSelection(),db=await database.read();
  fresh(visit()&&same(live,liveSelection())&&(contextKey===undefined||db.contextKey===contextKey));
  if(started(db))return replay();
  const {selection,view}=resolve(db,live,items);
  const stamp=digest([db.contextKey,db.revision,live,{...selection,items:[]}]);
  fresh(configRevision===undefined||selection.revision===configRevision);
  if(from){const old=previews.get(from);fresh(old?.visit()&&old.stamp===stamp);}
  previews.set(view,{stamp,visit,live,contextKey:db.contextKey,revision:db.revision,selection,proof:digest(view)});
  stats.previews++;stats.code='OK';
  return view;
 }
 async function startOpening(view,isCurrent=()=>true){
  const p=previews.get(view);
  const guard=()=>{
   fresh(p&&p.visit()&&isCurrent()&&same(p.live,liveSelection()));
   if(p.selection.version)fresh(workspace.packDefinitions().some(pack=>pack.version===p.selection.version&&
    pack.openings?.some(row=>pack.id+':'+row.id===p.selection.opening)));
  };
  guard();fresh(p.proof===digest(view));
  const db=await database.read();guard();fresh(p.contextKey===db.contextKey);
  if(started(db))return replay();
  const {selection,view:next}=resolve(db,p.live,p.selection.items);
  fresh(p.revision===db.revision&&same(selection,p.selection)&&digest(next)===p.proof);
  const changes=next.items.flatMap(item=>carriedItemChanges(db,selection.owner,item,
   kind=>stableId([db.contextKey,openingId,item.itemRef,kind])));
  check(!changes.some(row=>db.state.tables[row.tableId]?.[row.recordId]),'INITIALIZATION_RECEIPT','已有开局物品，未找到对应凭据，请先核账');
  const source={kind:'initial-opening',selection,fingerprint:digest(selection)};
  let result;
  try{
   result=await database.commit({operationId:openingId,contextKey:db.contextKey,expectedRevision:db.revision,changes,source},{assertCurrent:guard});
  }catch(error){
   // A lost acknowledgement or a competing tab may have won. Never retry a write.
   guard();const latest=await database.read();guard();
   if(latest.contextKey===db.contextKey&&started(latest))return replay();
   throw error;
  }
  guard();fresh(result.contextKey===db.contextKey&&started(result));
  if(result.receipt?.replayed)return replay();
  stats.committed++;stats.code='OK';
  return {status:'started'};
 }
 const watch=fn=>async(...args)=>{try{return await fn(...args);}catch(error){stats.blocked++;stats.code='BLOCKED';throw error;}};
 return {plan,execute,previewOpening:watch(previewOpening),startOpening:watch(startOpening),openingReport:()=>({...stats})};
}

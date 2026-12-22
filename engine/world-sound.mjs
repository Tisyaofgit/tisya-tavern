import {resolveMediaTarget} from '../media-contract.js';

export const soundUses={music:'背景音乐',voice:'角色语音',sfx:'音效',ambience:'环境音'};
export const isSoundRule=rule=>Object.hasOwn(soundUses,rule.use)&&/^sound:(asset|queue|pack):/.test(rule.resource);
export const isSoundSlot=rule=>isSoundRule(rule)&&rule.role.startsWith('sound.');
const character=t=>t.table==='T_CHAR_DOSSIER'||t.group==='人物';
const scene=t=>['地点','设施'].includes(t.group)||['T_STATIC_PLACES','T_STATIC_FACILITIES'].includes(t.table);
const allowedId=id=>/^[a-zA-Z0-9_.:/-]+$/.test(id);
const slotNames={'sound.mute':'已停用','sound.world':'世界默认','sound.list':'仅收录','sound.scene':'场景','sound.object':'档案对象'};
export function soundLabel(rule,targets){
 if(rule.role==='sound.object')return targets.find(t=>t.entity===rule.value)?.label??'对象已不在当前档案';
 if(rule.role==='sound.scene')return rule.value;
 return slotNames[rule.role]??rule.field+' · '+String(rule.value);
}

// References only. Never save a temporary URL, duplicate file bytes or copy a
// world playlist into the user's personal queue.
export function worldSoundBank({workspace,config={},mediaAtlas,audio,contextKey}){
 const view=mediaAtlas?.view?.()??{};
 const valid=contextKey==null||view.contextKey===contextKey;
 const targets=valid?view.targets??[]:[],records=new Map((valid?view.rows??[]:[]).map(t=>[t.id,t]));
 const options=new Map(),world=new Map(),implicit=[];
 const rules=(config.binding_rules??[]).filter(r=>r.enabled!==false);
 const claimed=new Set(rules.filter(r=>isSoundRule(r)&&r.role!=='sound.list').map(r=>r.resource));
 const add=(key,track,uses,origin)=>{
  if(!track.url||!allowedId(track.id))return;
  options.set(key,{key,track,uses,label:track.name+' · '+origin});
 };
 const include=(item,label)=>{
  if(!item)return;
  const {track}=item;
  if(!world.has(track.id))world.set(track.id,{track,labels:new Set()});
  world.get(track.id).labels.add(label);
 };
 const visiblePacks=workspace.soundPackages?.(config.worldline_ref);
 const saved=new Map((audio?.playlist?.()??[]).map(t=>[t.id,t]));
 for(const t of valid?mediaAtlas?.audioCatalog?.()??[]:[]){
  const record=records.get(t.id),key='sound:asset:'+t.id;
  if(record?.applicable===false&&t.entity_ref||record?.trigger_condition&&view.conditions?.[t.id]?.state!=='matched')continue;
  const target=t.entity_ref&&targets.find(x=>x.entity===t.entity_ref);
  if(t.entity_ref&&!target)continue;
  add(key,{...saved.get(t.id),...t},Object.keys(soundUses),'资源库');
  if(!target||claimed.has(key)||!options.has(key))continue;
  const use=t.trackKind==='音乐'?'music':'sfx';
  implicit.push({role:'sound.object',use,value:target.entity,resource:key,implicit:true,priority:Number(record?.priority)||0});
 }
 for(const t of saved.values()){
  if(records.has(t.id)||t.url?.startsWith('blob:')||t.url?.startsWith('tisya-media://'))continue;
  add('sound:queue:'+t.id,t,['music'],'个人歌单');
 }
 for(const r of workspace.registries?.resources?.list?.()??[]){
  if(!Object.hasOwn(soundUses,r.kind)||!r.locator)continue;
  const key='sound:pack:'+r.id;
  add(key,{id:r.id,name:r.source_id??r.id,url:r.locator,cache_key:r.locator,sha256:r.digest},[r.kind],'世界包');
  if(r.kind==='music'&&(!visiblePacks||visiblePacks.has(r.package_id)))include(options.get(key),'世界包');
 }
 const entries=[...implicit,...rules.filter(r=>isSoundRule(r)&&r.role!=='sound.mute')];
 const unavailable=entries.filter(r=>!options.get(r.resource)?.uses.includes(r.use)).length;
 for(const rule of entries)if(rule.use==='music')include(options.get(rule.resource),soundLabel(rule,targets));
 const tracks=[...world.values()].map(({track,labels})=>({track,label:[...labels].join(' · ')}));
 const people=targets.filter(character),places=targets.filter(scene),others=targets.filter(t=>!character(t)&&!scene(t));
 function match(block,{role,fields,place,entity}){
  if(!entries.length)return new Map();
  const actor=entity?people.find(t=>t.entity===entity):block.role&&resolveMediaTarget(people,block.role);
  const names=[block.title,place,...String(place??'').split(/[、·／/＞>→｜|]/u)].map(s=>String(s??'').trim()).filter(Boolean);
  const found=new Set(names.map(n=>resolveMediaTarget(places,n)?.entity).filter(Boolean));
  if(block.title){const object=resolveMediaTarget(others,block.title);if(object)found.add(object.entity);}
  const best=new Map();
  for(const rule of entries){
   const item=options.get(rule.resource);
   if(!item?.uses.includes(rule.use))continue;
   let rank=0;
   if(rule.role==='sound.world')rank=10;
   else if(rule.role==='sound.scene'&&names.includes(rule.value))rank=40;
   else if(rule.role==='sound.object'){
    if(actor?.entity===rule.value)rank=60;
    else if(found.has(rule.value))rank=45;
   }else if(role&&rule.role===role){
    const v=fields[rule.field];
    if(v!=null&&(rule.operator==='min'?Number(v)>=Number(rule.value):rule.operator==='max'?Number(v)<=Number(rule.value):v===rule.value))rank=80;
   }
   if(!rank||rule.use==='voice'&&(!block.role||block.blockId!=='dialogue'))continue;
   if(rule.implicit)rank-=8;
   const previous=best.get(rule.use);
   if(!previous||rank>previous.rank||rank===previous.rank&&rule.priority>=previous.priority)
    best.set(rule.use,{...item.track,use:rule.use,rank,priority:rule.priority});
  }
  return best;
 }
 return {targets,options,tracks,implicit,unavailable,match};
}

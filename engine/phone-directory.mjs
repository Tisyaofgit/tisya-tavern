import {fail,stableId} from './common.mjs';

// The directory is the player's address book for this story, not a public
// character sheet. Only an explicit subset can be shared with a respondent.
export const DIRECTORY_TABLE='X_PHONE_DIRECTORY';
export const DIRECTORY_FIELDS=Object.freeze({
 name:'姓名',phone_number:'电话 / 联络号',address:'住址',handle:'社交账号',identity:'公开身份',
 bio:'简介',voice:'说话习惯',note:'私人备注'
});
export const directorySchema={
 id:DIRECTORY_TABLE,label:'手机 · 人物联络档案',phone_internal:true,program_owned:true,prompt_omit:true,
 fields:[['row_uuid','记录编号','ID'],['scope_key','手机归属'],['contact_key','人物索引'],['version','修订'],
  ['origins','逐项来源','JSON'],...Object.entries(DIRECTORY_FIELDS)]
  .map(([key,label,type='TEXT'])=>({key,label,type,program_owned:true,prompt_omit:true}))
};
export const DIRECTORY_LIMITS={name:100,phone_number:80,address:300,handle:160,identity:300,bio:800,voice:500,note:1500};
const invalid=()=>fail('PHONE_DIRECTORY_INVALID','请核对手机档案中的姓名、字段及长度。');
export const directoryId=(scope,key)=>stableId(['phone-directory',scope,key]);
const read=(row,key)=>row&&(!row.states?.[key]||['known','derived'].includes(row.states[key]))?row.values?.[key]:undefined;
const text=v=>typeof v==='string'?v.trim():'';
const room=(k,v)=>text(v).slice(0,DIRECTORY_LIMITS[k]);
export function savedContact(db,scope,key){
 const row=db?.state?.tables?.[DIRECTORY_TABLE]?.[directoryId(scope,key)]?.values;
 if(!row)return null;
 if(row.scope_key!==scope||row.contact_key!==key||!row.version||!row.origins)invalid();
 return row;
}
export function directoryChange(scope,row){
 const values={scope_key:scope,contact_key:row.key,version:crypto.randomUUID(),origins:{}};
 for(const [k,v] of Object.entries(row.fields)){
  if(!Object.hasOwn(DIRECTORY_LIMITS,k)||typeof v!=='string'||v.length>DIRECTORY_LIMITS[k]||/[\x00-\x08\x0b-\x1f]/.test(v))invalid();
  values[k]=v.trim();
  values.origins[k]=row.origins[k];
 }
 if(!values.name)invalid();
 return {tableId:DIRECTORY_TABLE,recordId:directoryId(scope,row.key),values};
}
export function editContact(base,patch){
 const next=structuredClone(base);
 for(const [k,v] of Object.entries(patch)){
  if(!Object.hasOwn(DIRECTORY_LIMITS,k)||typeof v!=='string')invalid();
  if(v.trim()!==(base.fields[k]??'')){
   next.fields[k]=v.trim();next.origins[k]='手填';next.changed=true;
  }
 }
 return next;
}
function permitted(tables,active){
 // Index metadata once, including entries marked unknown. Never infer that
 // another world's record is local from a matching name.
 const denied=new Map();
 function test(row){
  if(row.values?.deleted===true||read(row,'record_status')==='废弃'||
    ['D','E','Access D','Access E'].includes(read(row,'lock_level'))||
    ['D','E','Access D','Access E'].includes(read(row,'default_disclosure')))return false;
  return Object.entries({scope_world_id:active.world_ref,world_ref:active.world_ref,scope_branch_id:active.branch_ref,scope_session_id:active.session_ref}).every(([key,want])=>{
   if(!Object.hasOwn(row.values??{},key)&&!row.states?.[key])return true;
   if(['none','cleared','not_applicable'].includes(row.states?.[key]))return true;
   const ref=read(row,key);
   return ref==null?!row.states?.[key]:ref==='GLOBAL'||ref===want;
  });
 }
 for(const r of Object.values(tables.X_RECORD_META??{})){
  if(test(r)&&read(r,'table_id')&&read(r,'record_id'))continue;
  const {table_id:t,record_id:id}=r.values??{};
  if(!denied.has(t))denied.set(t,new Set());
  denied.get(t).add(id);
 }
 return (t,id)=>{const r=tables[t]?.[id];return r&&!denied.get(t)?.has(id)&&test(r)?r:null};
}
function directoryWorld(db,binding){
 const tables=db?.state?.tables??{},active=db?.state?.runtime?.scope??{};
 const worlds=Object.keys(tables.T_STATIC_WORLDS??{});
 const worldId=binding?.world?.worldId||(active.world_ref!=='GLOBAL'&&active.world_ref)||(worlds.length===1?worlds[0]:null);
 const get=permitted(tables,{...active,world_ref:worldId});
 const world=worldId?get('T_STATIC_WORLDS',worldId):null;
 if(db&&binding?.world?.worldId&&!world)fail('PHONE_WORLD_MISSING','已绑定的手机世界不可用，请先核对身份与世界。');
 const worldName=text(read(world,'name')),era=text(read(world,'era_name'));
 return {get,world,worldName,era,tables,worldId};
}
export function publicPhoneEra(state,binding){
 const {worldName,era}=directoryWorld({state},binding);
 return [era,worldName].join(' ');
}
export function projectDirectory(db,scope,binding,cards,user){
 const {get,world,worldName,era,tables,worldId}=directoryWorld(db,binding);
 const owner=binding?.character?.entityId,avatar=binding?.character?.dossierId;
 const context=[worldName,era,text(read(world,'core_proposition'))].filter(Boolean).join(' · ').slice(0,1000);
 const items=new Map(),byEntity=new Map(),origins=new Map();
 const each=(t,fn)=>{for(const id of Object.keys(tables[t]??{})){const row=get(t,id);if(row)fn(id,row)}};
 function make(key,source,self=false){
  const item={key,source,self,fields:{},origins:{},version:null,changed:false};
  items.set(key,item);return item;
 }
 function fill(item,source,values){
  for(const [k,v]of Object.entries(values)){
   const next=room(k,v);
   if(next&&!item.fields[k]){item.fields[k]=next;item.origins[k]=source}
  }
 }
 const take=(r,keys)=>Object.fromEntries(keys.map(k=>[k,read(r,k)]));
 function cardContact(card){
  const key=stableId(['card',card.avatar]),item=make(key,'角色卡');
  const profile=card.data?.extensions?.tisya_phone_profile??card.extensions?.tisya_phone_profile??{};
  fill(item,'角色卡',{name:card.name||card.data?.name,phone_number:profile.phone_number,address:profile.address,
   handle:profile.handle,identity:profile.identity,bio:profile.bio,voice:profile.voice||card.data?.personality||card.personality});
 }
 for(const c of cards)if(c?.avatar&&!items.has(stableId(['card',c.avatar])))cardContact(c);
 // An entity is linked through its selected, validated origin, never by name.
 each('T_SYS_ENTITIES',(id,r)=>{
  const ref=read(r,'origin_record_ref'),source=ref&&get('M_FIELD_REFERENCES',ref);
  let dossier;
  if(ref&&read(source,'owner_table')==='T_SYS_ENTITIES'&&read(source,'owner_row_uuid')===id&&
    read(source,'owner_field')==='origin_record_ref'&&read(source,'target_table')==='T_CHAR_DOSSIER'&&
    (!Object.hasOwn(source.values,'resolution_status')||read(source,'resolution_status')==='resolved'))dossier=read(source,'target_row_uuid');
  else if(!Object.hasOwn(r.values??{},'origin_record_ref')&&!r.states?.origin_record_ref)dossier=id;
  if(!dossier||!get('T_CHAR_DOSSIER',dossier))return;
  origins.set(dossier,origins.has(dossier)?null:id);
 });
 each('T_CHAR_DOSSIER',(id,r)=>{
  const name=text(read(r,'name'));if(!name)return;
  const entity=origins.get(id),self=!!avatar&&avatar===id&&(!owner||owner===entity);
  const item=make(stableId(['person',id]),'人物档案',self);
  if(entity)byEntity.set(entity,item);
  fill(item,'人物档案',{name,identity:read(r,'public_identity'),voice:[read(r,'diction'),read(r,'vocal_manner'),read(r,'speech_rate')].map(text).filter(Boolean).join('，'),
   ...take(r,['phone_number','address','handle'])});
 });
 if(!avatar&&!owner&&text(user))fill(make(stableId(['self',scope]),'当前主控',true),'当前主控',{name:user});
 const sameOwner=r=>{const ref=read(r,'owner_ref');return owner&&(ref===owner||ref==null&&(!r.states?.owner_ref||['none','cleared','not_applicable'].includes(r.states.owner_ref)))};
 each('X_PHONE_WORLD_CONFIG',(_,r)=>{
  if(!sameOwner(r)||!byEntity.get(owner)?.self)return;
  fill(byEntity.get(owner),'本人手机表',take(r,['phone_number','address']));
 });
 const publicAccounts=new Map();
 each('X_SOCIAL_ACCOUNTS',(id,r)=>{
  if(read(r,'visibility')!=='public')return;
  for(const alias of new Set([id,read(r,'id')].filter(Boolean)))publicAccounts.set(alias,publicAccounts.has(alias)?null:r);
 });
 each('X_SOCIAL_CONTACTS',(id,r)=>{
  if(!sameOwner(r))return;
  const account=publicAccounts.get(read(r,'accountId')),accountPerson=read(account,'personId');
  const target=read(r,'personId')||accountPerson;
  if(target&&!byEntity.has(target))return;
  if(r.states?.personId&&!read(r,'personId')&&!['none','cleared','not_applicable'].includes(r.states.personId))return;
  if(!target&&!text(read(r,'name')))return;
  const item=byEntity.get(target)??make(stableId(['contact',id]),'通讯录');
  fill(item,'通讯录',take(r,['name','phone_number','address','note']));
  if(account&&(!accountPerson||target===accountPerson))fill(item,'社交账号',take(account,['handle','bio']));
 });
 each('X_SOCIAL_ACCOUNTS',(_,r)=>{
  const id=read(r,'personId'),item=byEntity.get(id);
  if(!item||(!item.self&&read(r,'visibility')!=='public')||item.self&&!sameOwner(r))return;
  fill(item,'社交账号',take(r,['handle','bio']));
 });
 for(const item of items.values()){
  const stored=savedContact(db,scope,item.key);item.version=stored?.version??null;
  for(const k of Object.keys(DIRECTORY_FIELDS)){
   if(stored?.origins[k]){
    // A deliberate clearing is also a manual edit.
    item.fields[k]=stored[k]??'';item.origins[k]=stored.origins[k];
   }else if(item.fields[k])item.changed=true;
  }
 }
 return {worldName,context,era,rows:[...items.values()].sort((a,b)=>Number(b.self)-Number(a.self))};
}

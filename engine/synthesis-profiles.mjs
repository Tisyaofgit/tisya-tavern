import {normalizeMix,model} from './voice-recipe.mjs';
import {readings} from './local-voice.mjs';
import {stableId} from './common.mjs';
import {portNo,problem} from './synthesis-net.mjs';

// One private Matrix row per stable object. Neither the credential nor a
// transcript belongs here. Only accessed by the media shelf and a user tap.
const table='T_PREF_MEDIA_SYNTHESIS';
export const profileSchema={id:table,label:'资源库 · 声画绑定',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','记录编号','ID'],['binding','绑定版本','TEXT'],['profile','声画设置','JSON']]
 .map(([key,label,type])=>({key,label,type,prompt_omit:true,program_owned:true}))};
export const profileId=t=>stableId(['synthesis',t.card?'card':'entity',t.entity]);
const str=(v,limit)=>{
 if(v==null)return '';
 if(typeof v!=='string'||v.length>limit||/lat_(?:sk|tk)_|Bearer\s+|[\u0000-\u0008]/iu.test(v))throw problem('MEDIA_INPUT');
 return v.trim();
};
function percent(v){const n=Number(v??50);if(!Number.isInteger(n)||n<0||n>100)throw problem('MEDIA_INPUT');return n;}
export function normalizeProfile(value={}){
 const mode=value.mode??'off',resolution=value.resolution??'portrait';
 if(!['off','offline','local','multi','latent'].includes(mode)||!['portrait','landscape','square'].includes(resolution))throw problem('MEDIA_INPUT');
 const dictionary=str(value.dictionary,1200),pause=Number(value.pause??0);
 readings(dictionary);
 if(![0,150,300,500,800].includes(pause))throw problem('MEDIA_INPUT');
 const seed=str(value.seed,16);
 if(seed&&(!/^\d+$/.test(seed)||!Number.isSafeInteger(Number(seed))))throw problem('MEDIA_INPUT');
 return {mode,dictionary,pause,voice:mode==='offline'?model:str(value.voice,200),...(mode==='offline'?{mix:normalizeMix(value.mix)}:{}),port:portNo(value.port??8774),pitch:percent(value.pitch),speed:percent(value.speed),volume:percent(value.volume??100),
  tone:str(value.tone,60),dna:str(value.dna,1200),seed,resolution};
}
export function profileAt(bundle,target){
 const r=bundle?.state?.tables?.[table]?.[profileId(target)];
 if(!r)return {version:null,profile:normalizeProfile({resolution:target.card||target.group==='人物'?'portrait':target.group==='物品'?'square':'landscape'})};
 const v=r.values;
 if(!v?.binding||!v.profile||r.states?.profile&&r.states.profile!=='known')throw problem('MEDIA_CHANGED');
 return {version:v.binding,profile:normalizeProfile(typeof v.profile==='string'?JSON.parse(v.profile):v.profile)};
}
export function voiceTargets(view){
 const targets=(view.targets??[]).filter(t=>t.entity);
 const cards=(view.cards??[]).map(c=>({card:true,entity:c.id,label:c.name,group:'角色卡'}));
 return targets.concat(cards);
}
export const isActor=t=>t.card||t.group==='人物'||t.table==='T_CHAR_DOSSIER';
const unique=rows=>rows.length===1?rows[0]:null;
export function forSpeaker(view,{entity,name,contact}){
 const actors=voiceTargets(view).filter(isActor);
 if(contact){
  const record=unique(actors.filter(t=>t.card?stableId(['card',t.entity])===contact:
   t.origin_record_id&&stableId(['person',t.origin_record_id])===contact));
  if(!record)return null;
  return record;
 }
 if(entity){
  const exact=unique(actors.filter(t=>t.entity===entity));
  if(exact)return exact;
  return null;
 }
 const label=name?.trim();if(!label)return null;
 return unique(actors.filter(t=>t.label===label||t.aliases?.includes(label)));
}
export function profileChange(bundle,target,version,fields){
 const before=profileAt(bundle,target);
 if(before.version!==version)throw problem('MEDIA_CHANGED');
 const profile=normalizeProfile(fields);
 if(profile.mode!=='off'&&!profile.voice)throw problem('MEDIA_EMPTY');
 return {contextKey:bundle.contextKey,expectedRevision:bundle.revision,operationId:'synthesis:'+crypto.randomUUID(),
  changes:[{tableId:table,recordId:profileId(target),values:{binding:crypto.randomUUID(),profile:JSON.stringify(profile)}}],
  schema:[profileSchema],source:{kind:'media-synthesis'}};
}

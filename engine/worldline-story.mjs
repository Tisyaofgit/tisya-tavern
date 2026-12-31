import {builtinEffect,validateEffect} from './effect-runtime.mjs';
import {mediaTargetCandidates} from '../media-contract.js';
import {worldSoundBank,soundUses} from './world-sound.mjs';
import {fail} from './common.mjs';
import {readWorldlineConfig} from './worldline-config.mjs';
import {resolveWorldlineRole} from './worldline-matrix.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export function syncWorldlineEffects(workspace,runtime,previous=new Set(),{preview=false}={}){
 const definitions=new Map();
 for(const row of workspace.registries.effects.list()){
  // Do not inherit a preset owned only by the edition being retired.
  const base=definitions.get(row.preset)??(previous.has(row.preset)?null:runtime?runtime.definition(row.preset):builtinEffect(row.preset));
  check(base,'WORLDLINE_EFFECT_PARENT','世界包继承的动效不存在');
  const definition={...base,...(row.duration!==undefined?{duration:row.duration}:{}),...(row.frames?{frames:structuredClone(row.frames)}:{}),...(row.overlay?{overlay:row.overlay}:{})};
  validateEffect(row.id,definition);
  definitions.set(row.id,definition);
 }
 const next=new Set(definitions.keys());
 if(preview)return next;
 const before=new Map([...new Set([...next,...previous])].map(id=>[id,runtime.definition(id)]));
 try{
  for(const [id,definition]of definitions)runtime.register(id,definition,{replace:true});
  for(const id of previous)if(!next.has(id))runtime.unregister(id);
 }catch(error){
  for(const [id,prior]of before)if(prior)runtime.register(id,prior,{replace:true});else runtime.unregister(id);
  throw error;
 }
 return next;
}
export function createWorldlineStoryRuntime({workspace,reader,read,mediaAtlas,resolveResource,evaluateConditions=null,audio=null,getStoryBinding=()=>null,getScope=()=>null}={}){
 check(workspace&&reader&&typeof read==='function'&&typeof resolveResource==='function','WORLDLINE_STORY_RUNTIME','区块演出缺少规范服务');
 async function roleFor(state,config,label){
  if(!label)return '';const storyBinding=getStoryBinding?.();if(storyBinding&&label===(storyBinding.name??storyBinding.userName)){const matches=workspace.registries.characters.list().filter(row=>row.binding==='user');check(matches.length<=1,'WORLDLINE_STORY_ROLE','多个世界包主控角色无法消歧');if(matches.length===1)return 'character.'+matches[0].local_id;}if(storyBinding?.database)config={...config,user_ref:storyBinding.entityId};if(workspace.roleDefinition(label))return label;
  // A package binding on just one namesake cannot disambiguate a display name.
  const targets=mediaTargetCandidates(mediaAtlas.view().targets,label).filter(row=>!row.table||row.table==='T_CHAR_DOSSIER'||row.group==='人物');
  if(targets.length>1){stats.storyAmbiguous=(stats.storyAmbiguous??0)+1;return '';}
  if(!targets.length||targets[0].label!==label)return '';
  const roles=[];
  for(const character of workspace.registries.characters.list()){const role='character.'+character.local_id;let entity;try{entity=resolveWorldlineRole(state,role,workspace,config);}catch(error){if(error.code==='WORLDLINE_ROLE_UNBOUND')continue;throw error;}if(targets[0].entity===entity)roles.push(role);}
  check(new Set(roles).size<=1,'WORLDLINE_STORY_ROLE','区块角色对应多个世界包绑定');return roles[0]??'';
 }
 let inactiveSounds=0;
 const stats={storySkipped:0,storyReads:0,storyShared:0,storyStale:0};
 // A displayed document owns one private read. A new render always gets a
 // fresh resolver, even for the same message after an edit or candidate swap.
 function createBlockResolver({includeRole=false,place='',soundOnly=false,includeAudio=true}={}){
  const scope=getScope(),roles=new Map(),descriptions=new Map(),assets=new Map();
  let snapshot,conditions,bound;
  const hasBinding=()=>bound??=(workspace.hasStoryBindings?.()!==false||includeAudio&&!!mediaAtlas?.audioCatalog?.().some(t=>t.entity_ref));
  const stale=()=>{if(scope===getScope())return false;stats.storyStale++;return true;};
  // Cache the result, including a miss, for this document only.
  async function readAsset(resource){
   try{
    const url=await resolveResource(resource);
    if(url)return url;
   }catch{/* A failed local read must not discard other, independently selected assets. */}
   if(scope===getScope())stats.storyAssetMissing=(stats.storyAssetMissing??0)+1;
   return '';
  }
  async function load(){
   const bundle=await read();
   if(!bundle?.state)return null;
   const refs=[...new Set(workspace.packDefinitions().flatMap(pack=>pack.bindings.map(row=>row.condition_ref).filter(Boolean)))];
   const config=readWorldlineConfig(bundle);
   return {bundle,config,refs,bank:includeAudio?worldSoundBank({workspace,config,mediaAtlas,audio,contextKey:bundle.contextKey}):null};
  }
  return async function resolve(block){
   if(stale())return null;
   if(includeAudio&&mediaAtlas?.view?.().revision==='empty'&&mediaAtlas.request){
    await mediaAtlas.request();if(stale())return null;
   }
   if(!includeRole&&!hasBinding()){stats.storySkipped++;return null;}
   if(snapshot)stats.storyShared++;else{stats.storyReads++;snapshot=load();}
   const data=await snapshot;
   if(!data||stale())return null;
   const {bundle,config,refs}=data;
   if(data.bank)inactiveSounds=data.bank.unavailable;
   if(!roles.has(block.role))roles.set(block.role,roleFor(bundle.state,config,block.role));
   const role=await roles.get(block.role);
   if(stale())return null;
   if(role&&!descriptions.has(role))descriptions.set(role,reader.describeRole(role,bundle));
   const described=role?await descriptions.get(role):[];
   if(stale())return null;
   const fields=Object.fromEntries(described.map(row=>[row.key,row.value]));
   if(block.emotion)fields.emotion=block.emotion;
   const context={fields,scene:block.title||place,worldline:config.worldline_ref};
   let conditionStates={};
   if(refs.length&&evaluateConditions){
    conditions??=evaluateConditions({conditionRefs:refs},bundle);
    conditionStates=(await conditions).results??{};
    if(stale())return null;
   }
   let entity='';
   if(role&&data.bank?.targets.length){
    const binding=getStoryBinding?.();
    try{entity=resolveWorldlineRole(bundle.state,role,workspace,binding?.database?{...config,user_ref:binding.entityId}:config);}
    catch(e){if(e.code!=='WORLDLINE_ROLE_UNBOUND')throw e;}
   }
   const candidates=data.bank?.match(block,{role,fields,place,entity});
   const uses=new Set(soundOnly?[]:['background']),images=[],sounds=[];
   if(!soundOnly&&role){uses.add('portrait');if(block.emotion)uses.add('expression');}
   if(!soundOnly&&(block.blockId==='cg'||block.slot==='extra'))uses.add('cg');
   if(includeAudio)for(const use of Object.keys(soundUses))if(use!=='voice'||block.blockId==='dialogue')uses.add(use);
   for(const use of uses){
    const selected=workspace.selectResource({role,use,context,conditionStates}),direct=candidates?.get(use);
    const rank=({manual:100,'manual-match':80,condition:70,match:70,default:selected.resource?.role?50:5})[selected.rule]??0;
    if(direct&&direct.rank>=rank){sounds.push(direct);continue;}
    if(!selected.resource)continue;
    const resource=selected.resource,key=resource.id,isAudio=Object.hasOwn(soundUses,use);
    if(isAudio&&resource.locator){
     sounds.push({use,id:key,name:resource.source_id??key,url:resource.locator,cache_key:resource.locator,rank});
     continue;
    }
    if(!assets.has(key))assets.set(key,readAsset(resource));
    const url=await assets.get(key);if(stale())return null;if(!url)continue;
    const row={use,id:key,name:resource.source_id??key,url};
    if(isAudio)sounds.push({...row,rank});else images.push(row);
   }
   return {role,images,audio:sounds};
  };
 }
 const resolveBlock=block=>createBlockResolver({includeRole:true})(block);
 let lastFloor=null,lastPlayed=null,version=0;
 async function playAudio(row){
  if(!audio)return false;
  if(row.use==='sfx'||row.use==='voice')return audio.sfx(row);
  const state=audio.state();
  if(row.use==='music'&&(state.autoMusic===false||state.manualQueue||state.loadingMusic===row.id||state.track===row.id&&!state.loadingMusic&&!state.lastError)
   ||row.use==='ambience'&&state.ambience===row.id)return false;
  await audio.play(row,{manual:false,ambience:row.use==='ambience'});return true;
 }
 // Wait for one whole floor. A slower image on the first paragraph must not
 // choose the music for a later speaker or replay an old floor on scroll.
 async function playDocument(blocks,{place='',isCurrent=()=>true,resolve=null,musicOnly=false,message=null}={}){
  if(!audio||!isCurrent())return;
  const ticket=++version,scope=getScope(),current=()=>ticket===version&&scope===getScope()&&isCurrent();
  lastFloor={blocks:blocks.map(({blockId,role,title,emotion})=>({blockId,role,title,emotion})),place,current,isCurrent};
  const allowed=audio.capturePlayback?.();
  const select=resolve??createBlockResolver({place,soundOnly:true});
  const results=await Promise.all(blocks.filter(b=>b.blockId!=='translation').map(select));
  if(!current()||allowed&&!allowed('floor'))return;
  const best=new Map();
  for(const result of results)for(const row of result?.audio??[]){
   const previous=best.get(row.use);
   if(!previous||row.rank>previous.rank||row.rank===previous.rank&&(row.priority??0)>=(previous.priority??0))best.set(row.use,row);
  }
  lastFloor.missingMusic=!best.has('music');
  if(musicOnly)return best.has('music')&&playAudio(best.get('music'));
  const duplicate=message&&lastPlayed?.message===message&&lastPlayed.swipe===message.swipe_id&&lastPlayed.text===message.mes;
  if(message&&best.size)lastPlayed={message,swipe:message.swipe_id,text:message.mes};
  await Promise.all([...best.values()].filter(row=>(!allowed||allowed(row.use))&&(!duplicate||!['sfx','voice'].includes(row.use))).map(playAudio));
 }
 // On cold load the latest visible message may mount before its Matrix
 // settings arrive. Retry only missing BGM, never a voice or a manual choice.
 async function restoreMusic(){
  const state=audio?.state();
  if(!lastFloor?.missingMusic||!lastFloor.current()||!state?.autoMusic||state.manualQueue)return false;
  return playDocument(lastFloor.blocks,{place:lastFloor.place,isCurrent:lastFloor.isCurrent,musicOnly:true});
 }
 async function follow(){
  if(audio?.state().manualQueue)audio.releaseMusic();
  if(lastFloor?.current())return playDocument(lastFloor.blocks,{place:lastFloor.place,isCurrent:lastFloor.isCurrent,musicOnly:true});
  return false;
 }
 function chatChanged(){version++;inactiveSounds=0;lastFloor=lastPlayed=null;audio?.clearScene?.();}
 return {resolveBlock,createBlockResolver,playDocument,playAudio,follow,restoreMusic,chatChanged,soundReport:()=>({inactiveSounds}),report:()=>({...stats})};
}

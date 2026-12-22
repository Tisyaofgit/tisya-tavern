import {fail} from './common.mjs';
import {readWorldlineConfig} from './worldline-config.mjs';
import {resolveWorldlineRole} from './worldline-matrix.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
export function syncWorldlineEffects(workspace,runtime,previous=new Set()){
 const next=new Set(workspace.registries.effects.list().map(row=>row.id));for(const id of previous)if(!next.has(id))runtime.unregister(id);
 for(const row of workspace.registries.effects.list()){const base=runtime.definition(row.preset);check(base,'WORLDLINE_EFFECT_PARENT','世界包继承的动效不存在');const definition={...base,...(row.duration!==undefined?{duration:row.duration}:{}),...(row.frames?{frames:structuredClone(row.frames)}:{}),...(row.overlay?{overlay:row.overlay}:{})};runtime.register(row.id,definition,{replace:true});}
 return next;
}
export function createWorldlineStoryRuntime({workspace,reader,read,mediaAtlas,resolveResource,evaluateConditions=null,audio=null,getStoryBinding=()=>null,getScope=()=>null}={}){
 check(workspace&&reader&&typeof read==='function'&&typeof resolveResource==='function','WORLDLINE_STORY_RUNTIME','区块演出缺少规范服务');
 async function roleFor(state,config,label){
  if(!label)return '';const storyBinding=getStoryBinding?.();if(storyBinding&&label===(storyBinding.name??storyBinding.userName)){const matches=workspace.registries.characters.list().filter(row=>row.binding==='user');check(matches.length<=1,'WORLDLINE_STORY_ROLE','多个世界包主控角色无法消歧');if(matches.length===1)return 'character.'+matches[0].local_id;}if(storyBinding?.database)config={...config,user_ref:storyBinding.entityId};if(workspace.roleDefinition(label))return label;const targets=(mediaAtlas.view().targets??[]).filter(row=>row.label===label);if(!targets.length)return '';const roles=[];
  for(const character of workspace.registries.characters.list()){const role='character.'+character.local_id;let entity;try{entity=resolveWorldlineRole(state,role,workspace,config);}catch(error){if(error.code==='WORLDLINE_ROLE_UNBOUND')continue;throw error;}if(targets.some(row=>row.entity===entity))roles.push(role);}
  check(new Set(roles).size<=1,'WORLDLINE_STORY_ROLE','区块角色对应多个世界包绑定');return roles[0]??'';
 }
 const stats={storySkipped:0,storyReads:0,storyShared:0,storyStale:0};
 // A displayed document owns one private read. A new render always gets a
 // fresh resolver, even for the same message after an edit or candidate swap.
 function createBlockResolver({includeRole=false}={}){
  const scope=getScope(),roles=new Map(),descriptions=new Map(),assets=new Map();
  let snapshot,conditions;
  const stale=()=>{if(scope===getScope())return false;stats.storyStale++;return true;};
  async function load(){
   const bundle=await read();
   if(!bundle?.state)return null;
   const refs=[...new Set(workspace.packDefinitions().flatMap(pack=>pack.bindings.map(row=>row.condition_ref).filter(Boolean)))];
   return {bundle,config:readWorldlineConfig(bundle),refs};
  }
  return async function resolve(block){
   if(stale())return null;
   if(!includeRole&&workspace.hasStoryBindings?.()===false){stats.storySkipped++;return null;}
   if(snapshot)stats.storyShared++;else{stats.storyReads++;snapshot=load();}
   const data=await snapshot;
   if(!data||stale())return null;
   const {bundle,config,refs}=data;
   if(!roles.has(block.role))roles.set(block.role,roleFor(bundle.state,config,block.role));
   const role=await roles.get(block.role);
   if(stale())return null;
   if(role&&!descriptions.has(role))descriptions.set(role,reader.describeRole(role,bundle));
   const described=role?await descriptions.get(role):[];
   if(stale())return null;
   const fields=Object.fromEntries(described.map(row=>[row.key,row.value]));
   if(block.emotion)fields.emotion=block.emotion;
   const context={fields,scene:block.title,worldline:config.worldline_ref};
   let conditionStates={};
   if(refs.length&&evaluateConditions){
    conditions??=evaluateConditions({conditionRefs:refs});
    conditionStates=(await conditions).results??{};
    if(stale())return null;
   }
  const uses=new Set(['background','music','ambience','sfx']);if(role){uses.add('portrait');uses.add('voice');if(block.emotion)uses.add('expression');}if(block.blockId==='cg'||block.slot==='extra')uses.add('cg');const images=[],audio=[];
  for(const use of uses){const selected=workspace.selectResource({role,use,context,conditionStates});if(!selected.resource)continue;const key=selected.resource.id;
   if(!assets.has(key))assets.set(key,resolveResource(selected.resource));
   const url=await assets.get(key);if(stale())return null;if(!url)continue;const row={use,id:selected.resource.id,name:selected.resource.source_id??selected.resource.id,url};if(['music','ambience','sfx','voice'].includes(use))audio.push({...row,sha256:selected.resource.digest??'',cache_key:selected.resource.locator??''});else images.push(row);}
   return {role,images,audio};
  };
 }
 const resolveBlock=block=>createBlockResolver({includeRole:true})(block);
 async function playAudio(row){if(!audio)return false;if(row.use==='sfx'||row.use==='voice')return audio.sfx(row);const state=audio.state();if(row.use==='music'&&(state.track===row.id||state.manualQueue||state.loading)||row.use==='ambience'&&state.ambience===row.id)return false;await audio.play(row,{manual:false,ambience:row.use==='ambience'});return true;}
 return {resolveBlock,createBlockResolver,playAudio,report:()=>({...stats})};
}

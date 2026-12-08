import {clone,fail} from './common.mjs';
import {normalizeWorldlineConfig,projectWorldlineConfig} from './worldline-config.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};

// A single plan covers existing origins and newly created Matrix dossiers. The
// selected interaction target is deliberately not rewritten by user binding.
export function createInitializationService({identity,worldline=null}){
 check(identity&&typeof identity.read==='function','INITIALIZATION_SERVICE','初始化缺少用户身份服务');
 function plan({config,bundle,userMode,originRef=null,creation=null,conditionStates={}}={}){
  const normalized=normalizeWorldlineConfig(config),world=projectWorldlineConfig(bundle,{conditionStates});
  check(['existing','new'].includes(userMode),'INITIALIZATION_USER_MODE','用户来源须为既有原点或新建档案');
  if(userMode==='existing')check(originRef,'INITIALIZATION_ORIGIN_REQUIRED','请选择既有人物原点');
  if(userMode==='new')check(creation?.draft&&creation?.receipt,'INITIALIZATION_DRAFT_REQUIRED','请先完成并保存完整人物档案');
  return {format:'tisya.initialization-plan/1',worldline:normalized,worldProjection:{activeRoles:clone(world.activeRoles),excludedRoles:clone(world.excludedRoles)},user:{mode:userMode,originRef:clone(originRef),creation:clone(creation)},steps:['worldline','persona','dossier','entity','references','binding','media'],interaction_target_ref:normalized.interaction_target_ref};
 }
 async function bindUser(id,{chat=true,character=false,global=false}={}){
  const selected=await identity.select({id,revision:identity.read().revision,chat,character,global});
  check(selected,'INITIALIZATION_BIND','用户身份绑定未返回回执');return selected;
 }
 async function updateUserRef(config,reference){
  if(!worldline||!reference?.entityId)return null;
  const current=await worldline.read();check(current.revision===config.revision,'INITIALIZATION_WORLDLINE_STALE','用户身份已保存，但世界配置已变化；请重新核对后保存');
  const next=normalizeWorldlineConfig({...current,user_ref:reference.entityId});
  return worldline.save(next);
 }
 return {plan,async execute(input){
  const prepared=input?.format==='tisya.initialization-plan/1'?input:plan(input),config=prepared.worldline;let created=null;
  if(input.userMode==='existing')created=await identity.createFromOrigin(input.originRef);
  else created=await identity.createFromMatrix(input.creation);
  check(created?.id,'INITIALIZATION_CREATE','人物原点创建未返回身份槽位');
  const selected=await bindUser(created.id,input.scope);
  let configured=null;
  try{configured=await updateUserRef(config,created.reference??input.originRef);}catch(error){throw fail('INITIALIZATION_WORLDLINE_PENDING','用户身份已保存，世界配置尚未更新；请回到世界配置继续核对',{reference:created.reference??null,cause:error});}
  return {status:'initialized',personaId:created.id,reference:clone(created.reference??input.originRef),worldline:configured??config,interaction_target_ref:config.interaction_target_ref,steps:prepared.steps};
 }};
}

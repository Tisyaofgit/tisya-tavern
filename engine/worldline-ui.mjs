import {normalizeWorldlineConfig} from './worldline-config.mjs';
import {normalizeJourneyStatusProfile} from './journey-status.mjs';
import {isPhysiologyGate} from './physiology-features.mjs';

const presenceOptions=[['present','存在／可用'],['absent','本世界线不存在'],['conditional','条件存在'],['variant','使用指定基态']];
export function renderWorldlineConfiguration(document,body,{service,mediaAtlas=null,changed=()=>{},onError=()=>{},onCreateUser=null,onSelectUser=null}){
 let alive=true,base=null,current=null,contextKey,dirty=false,ready=false,conditions=[];
 const root=document.createElement('div');root.className='tisya-worldline-config';const status=document.createElement('p');status.setAttribute('role','status');body.append(root,status);
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const mark=()=>{dirty=base&&JSON.stringify(current)!==JSON.stringify(base);changed();};
 const input=(label,value,onchange,type='text')=>{const row=el('label'),caption=el('span',label),node=el('input');node.type=type;node.value=value??'';node.setAttribute('aria-label',label);node.oninput=()=>{try{onchange(node.value);mark();}catch(error){status.setAttribute('role','alert');status.textContent=error.message;onError(error);}};row.append(caption,node);return row;};
 const select=(label,value,options,onchange)=>{const row=el('label'),caption=el('span',label),node=el('select');node.setAttribute('aria-label',label);for(const [id,name]of options){const option=el('option',name);option.value=id;node.append(option);}node.value=value;node.onchange=()=>{onchange(node.value);mark();};row.append(caption,node);return row;};
 const button=(label,fn)=>{const n=el('button',label,'menu_button');n.type='button';n.onclick=async()=>{try{await fn();mark();}catch(error){onError(error);status.textContent=error.message;}};return n;};
 const entityOptions=()=>[['','未选择'],...(mediaAtlas?.view().targets??[]).map(row=>[row.entity,row.label+' · '+row.entity])];
 function draw(){
  root.replaceChildren();if(!ready){root.append(el('p','正在读取当前世界配置…'));return;}
  root.append(input('世界线稳定引用',current.worldline_ref,value=>current.worldline_ref=value));
  root.append(select('当前用户实体（身份）',current.user_ref,entityOptions(),value=>current.user_ref=value));
  root.append(select('当前互动对象（可为 NPC）',current.interaction_target_ref,entityOptions(),value=>current.interaction_target_ref=value));
  root.append(el('p','互动对象只决定当前关注与状态栏读取对象，不修改用户身份。','tisya-worldline-note'));
  const identityActions=el('div',null,'worldline-identity-actions');
  if(onSelectUser)identityActions.append(button('选择／绑定既有 user',()=>{if(dirty)throw Error('请先保存世界配置，再切换用户身份');return onSelectUser(current);}));
  if(onCreateUser)identityActions.append(button('按当前世界配置新建 user',()=>{if(dirty)throw Error('请先保存世界配置，再创建完整人物档案');return onCreateUser(current);}));
  root.append(identityActions);
  const features=el('section',null,'worldline-features');features.append(el('h3','世界功能开关'));
  Object.entries(current.feature_gates).filter(([key])=>!isPhysiologyGate(key)).forEach(([key,value])=>{const row=el('div',null,'worldline-feature-row');row.append(input('功能 ID',key,next=>{if(isPhysiologyGate(next))throw Error('此开关在世界面板的生理与繁育中设置');if(next!==key){delete current.feature_gates[key];current.feature_gates[next]=value;}}),input('布尔或枚举',String(value),next=>current.feature_gates[key]=next==='true'?true:next==='false'?false:next),button('移除',()=>delete current.feature_gates[key]));features.append(row);});
  features.append(button('＋添加功能开关',()=>{let index=1;while(current.feature_gates['feature.custom.'+index])index++;current.feature_gates['feature.custom.'+index]=true;}));root.append(features);
  const roles=el('section',null,'worldline-roles');roles.append(el('h3','通用角色配置'));
  current.role_rules.forEach((rule,index)=>{
   const card=el('div',null,'worldline-role-row');
   card.append(select('角色实体',rule.entity_ref,entityOptions(),value=>rule.entity_ref=value),select('存在与基态策略',rule.presence,presenceOptions,value=>rule.presence=value));
   card.append(input('角色显示名（未创建／排除时）',rule.label??'',value=>rule.label=value),input('规范条件 ID（条件存在时）',rule.condition_ref,value=>rule.condition_ref=value),input('时间线／造型基态（变体时）',rule.variant_ref,value=>rule.variant_ref=value),input('优先级',rule.priority,value=>rule.priority=Number(value),'number'));
   card.append(button('移除角色规则',()=>current.role_rules.splice(index,1)));roles.append(card);
  });
  roles.append(button('＋添加角色规则',()=>current.role_rules.push({entity_ref:entityOptions()[1]?.[0]??'',label:'',presence:'present',condition_ref:'',variant_ref:'',priority:0})));root.append(roles);
  const profile=el('section',null,'worldline-profile');profile.append(el('h3','世界自定义旅程状态栏'));
  profile.append(input('状态栏方案 ID',current.status_profile.id,value=>current.status_profile.id=value),input('状态栏标题',current.status_profile.title,value=>current.status_profile.title=value));
  current.status_profile.sections.forEach((section,index)=>{
   const card=el('details',null,'worldline-status-section');card.open=true;card.append(el('summary',section.title+' · '+section.id));
   card.append(input('分组 ID',section.id,value=>section.id=value),input('分组标题',section.title,value=>section.title=value),select('分组布局',section.layout,[['hero','主视觉'],['cards','卡片'],['list','列表'],['chips','标签']],value=>section.layout=value));
   const editor=input('字段 JSON（source／field／type）',JSON.stringify(section.fields),value=>{section.fields=JSON.parse(value);},'text');editor.querySelector('input').classList.add('worldline-json-field');card.append(editor);
   card.append(button('删除分组',()=>current.status_profile.sections.splice(index,1)));profile.append(card);
  });
  profile.append(button('＋添加状态栏分组',()=>current.status_profile.sections.push({id:'section.custom.'+Date.now().toString(36),title:'自定义分组',layout:'cards',fields:[{id:'name',label:'名称',source:'interaction',field:'name',type:'text'}]})));
  profile.append(el('small','字段 source 支持 user、interaction、role、world、scene；世界包提供默认 profile，当前聊天可以覆盖。'));root.append(profile);
 }
 function validate(){current=normalizeWorldlineConfig(current);current.status_profile=normalizeJourneyStatusProfile(current.status_profile);return current;}
 async function prepareSave(){
  const saved=await service.save(validate(),{contextKey});
  base=normalizeWorldlineConfig(saved);current=structuredClone(base);dirty=false;
  if(alive)draw();
  return base;
 }
 function discard(){if(base)current=structuredClone(base);dirty=false;draw();changed();}
 const initial=(async()=>{
  try{
   const snapshot=service.readSnapshot?await service.readSnapshot():{config:await service.read()};
   if(!alive)return;
   base=snapshot.config;contextKey=snapshot.contextKey;current=structuredClone(base);
   conditions=await mediaAtlas?.listConditions?.()??[];
   if(alive){ready=true;draw();}
  }catch(error){if(alive){status.setAttribute('role','alert');status.textContent=error.message;onError(error);}}
 })();
 return {ready:initial,isDirty:()=>dirty,prepareSave,discard,dispose(){alive=false;root.remove();status.remove();},validate,refresh:draw};
}

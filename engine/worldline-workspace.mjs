import {worldbookTransferReport} from './worldline-worldbook.mjs';
import {isSoundRule,soundUses} from './world-sound.mjs';
import {clone,fail} from './common.mjs';
import {parseWorldlinePack,worldlinePackDigest} from './worldline-package.mjs';
import {batchWorldlineRegistries,createWorldlineRegistry,createBlockRegistry,createMediaUseRegistry,registerBuiltinMediaUses,createPanelDefinitionRegistry} from './worldline-registries.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
function compare(binding,context,conditionStates){
 if(binding.default)return true;if(binding.condition_ref)return conditionStates?.[binding.condition_ref]==='matched';
 const match=binding.match;if(!match)return false;
 if(match.role&&match.role!==context.role||match.scene&&match.scene!==context.scene||match.worldline&&match.worldline!==context.worldline)return false;
 const value=context.fields?.[match.field];if(value===undefined||value===null)return false;
 if(match.equals!==undefined&&value!==match.equals)return false;
 if(match.min!==undefined&&!(Number(value)>=Number(match.min)))return false;
 if(match.max!==undefined&&!(Number(value)<=Number(match.max)))return false;
 return true;
}
function choose(rows){
 if(!rows.length)return null;const priority=Math.max(...rows.map(row=>row.priority??0)),top=rows.filter(row=>(row.priority??0)===priority);
 check(top.length===1,'WORLDLINE_BINDING_AMBIGUOUS','同优先级媒体绑定不唯一');return top[0];
}

export function createWorldlineWorkspace({blockRegistry=createBlockRegistry(),mediaUses=registerBuiltinMediaUses(createMediaUseRegistry()),panels=createPanelDefinitionRegistry()}={}){
 let packs=new Map();const resources=createWorldlineRegistry('resource'),characters=createWorldlineRegistry('character'),forms=createWorldlineRegistry('form'),effects=createWorldlineRegistry('effect'),pins=new Map();let revision=0,soundBindings=0,manualBindings=[];
 const registries={blocks:blockRegistry,mediaUses,panels,resources,characters,forms,effects};
 function atomic(apply,preview=false){
  const before=packs,version=revision;
  packs=new Map(packs);
  try{
   const result=batchWorldlineRegistries(Object.values(registries),apply,preview);
   if(preview){packs=before;revision=version;}
   return result;
  }catch(error){packs=before;revision=version;throw error;}
 }
 function importPackage(input,options){return atomic(()=>install(input,options));}
 // Rebuild the package-owned part in dependency order. Re-resolve inherited
 // definitions even when only their parent changed. Keep user registrations.
 function replacePackages(rows,{preview=false,renderers=null,checkReady=()=>{}}={}){
  return atomic(()=>{
   for(const {pack}of [...packs.values()])removePackage(pack.id);
   for(const {pack,assets}of rows)install(pack,{assets});
   if(renderers)for(const panel of panels.list())if(!panel.frontend)
    check(renderers.has(panel.renderer),'WORLDLINE_PANEL_RENDERER','世界包的面板渲染器尚未登记，请核对依赖');
   return checkReady(registries);
  },preview);
 }
 function install(input,{source=null,assets={}}={}){
  const pack=parseWorldlinePack(input),digest=worldlinePackDigest(pack),key=pack.id+'@'+pack.version,old=packs.get(key);if(old&&old.digest!==digest)fail('WORLDLINE_PACK_CONTENT','同包同版本的内容已变化');
  for(const row of pack.resources)row.locator=assets[row.source_id]??assets[row.id]??null;
  if(old){for(const row of pack.resources){resources.unregister(row.id);resources.register(row.id,{...clone(row),digest});}return {status:'replayed',digest,packageId:pack.id,counts:old.counts};}
  for(const row of pack.blocks){const base=row.extends?blockRegistry.get(row.extends):null;if(row.extends&&!base)fail('WORLDLINE_BLOCK_PARENT','区块父定义不存在');const {id:localId,...definition}=clone(row);blockRegistry.register(pack.id+':'+row.id,{...(base??{}),...definition,slot:row.slot??base.slot,attributes:[...new Set([...(base?.attributes??[]),...row.attributes])]});}
  for(const row of pack.characters)characters.register(pack.id+':'+row.id,{...clone(row),local_id:row.id,package_id:pack.id,digest});
  for(const row of pack.forms)forms.register(pack.id+':'+row.id,{...clone(row),local_id:row.id,package_id:pack.id,digest});
  for(const row of pack.media_uses)mediaUses.register(pack.id+':'+row.id,{label:row.label,target:row.target,media:row.media,renderer:row.renderer,package_id:pack.id});
  for(const row of pack.effects)effects.register(pack.id+':'+row.id,{...clone(row),package_id:pack.id,digest});
  for(const row of pack.resources)resources.register(row.id,{...clone(row),digest});
  for(const row of pack.panels)panels.register(pack.id+':'+row.id,{...clone(row),package_id:pack.id,digest});
  const counts={stages:pack.stages.length,characters:pack.characters.length,forms:pack.forms.length,resources:pack.resources.length,bindings:pack.bindings.length,panels:pack.panels.length,blocks:pack.blocks.length,mediaUses:pack.media_uses.length,effects:pack.effects.length};packs.set(key,{pack,digest,source:clone(source),counts});revision++;return {status:'imported',digest,packageId:pack.id,counts};
 }
 function removePackage(packageId){
  for(const [key,value]of packs)if(value.pack.id===packageId){for(const row of value.pack.resources)resources.unregister(row.id);for(const row of value.pack.panels)panels.unregister(value.pack.id+':'+row.id);for(const row of value.pack.blocks)blockRegistry.unregister(value.pack.id+':'+row.id);for(const row of value.pack.characters)characters.unregister(value.pack.id+':'+row.id);for(const row of value.pack.forms)forms.unregister(value.pack.id+':'+row.id);for(const row of value.pack.media_uses)mediaUses.unregister(value.pack.id+':'+row.id);for(const row of value.pack.effects)effects.unregister(value.pack.id+':'+row.id);packs.delete(key);revision++;}
 }
 function activePacks(){return [...packs.values()];}
 function soundPackages(world){
  const active=activePacks();
  const selected=active.filter(({pack})=>world&&(
   pack.id===world||pack.worldline===world||pack.worldline?.id===world||
   pack.openings.some(o=>o.worldline_ref===world||pack.id+':'+o.id===world)));
  return new Set((!world&&active.length===1?active:selected).map(({pack})=>pack.id));
 }
 function hasStoryBindings(){
  return soundBindings>0||pins.size>0||manualBindings.length>0||activePacks().some(({pack})=>pack.bindings.length>0);
 }
 function selectResource({role,use,context={},conditionStates={},explicit=''}={}){
  const pin=pins.get(role+'#'+use);if(pin)return {resource:resources.get(pin),rule:'manual'};
  if(explicit){const resource=resources.get(explicit);check(resource,'WORLDLINE_RESOURCE_MISSING','显式资源不存在');return {resource,rule:'explicit'};}
  const manual=manualBindings.filter(row=>row.role===role&&(!use||row.kind===use)&&compare(row,{...context,role},conditionStates));const manualSelected=choose(manual);if(manualSelected){const resource=resources.get(manualSelected.use);check(resource,'WORLDLINE_RESOURCE_MISSING','手动绑定资源未注册');return {resource,rule:'manual-match',binding:manualSelected.id};}
  const allowed=Object.hasOwn(soundUses,use)?soundPackages(context.worldline):null;
  const bindings=activePacks().filter(({pack})=>!allowed||allowed.has(pack.id)).flatMap(({pack})=>pack.bindings.filter(row=>(!row.role||row.role===role)&&(!use||resources.get(row.use)?.kind===use)).map(row=>({...row,package_id:pack.id})));
  const matched=bindings.filter(row=>!row.default&&compare(row,{...context,role},conditionStates));let selected=choose(matched);
  selected??=choose(bindings.filter(row=>row.default&&row.role===role));selected??=choose(bindings.filter(row=>row.default&&!row.role));
  if(!selected)return {resource:null,rule:'empty'};const resource=resources.get(selected.use);check(resource,'WORLDLINE_RESOURCE_MISSING','绑定资源未注册');return {resource,rule:selected.default?'default':selected.condition_ref?'condition':'match',binding:selected.id??null};
 }
 async function panelSnapshot(panelId,{readFields}={}){
  const panel=panels.get(panelId);check(panel,'WORLDLINE_PANEL_MISSING','面板不存在');check(typeof readFields==='function','WORLDLINE_PANEL_READER','面板缺少受控字段读取器');
  const values=await readFields({...clone(panel.target),package_id:panel.package_id});check(values&&typeof values==='object'&&!Array.isArray(values),'WORLDLINE_PANEL_VALUES','面板字段快照无效');
  const fields={};for(const key of panel.target.fields)if(Object.hasOwn(values,key))fields[key]=clone(values[key]);return {id:panelId,name:panel.name,kind:panel.kind,slot:panel.slot,fields,version:revision};
 }
 function modelProjection({role,context={},conditionStates={}}={}){
  const selected=[];for(const {pack}of activePacks())for(const binding of pack.bindings)if((!binding.role||binding.role===role)&&compare(binding,{...context,role},conditionStates))selected.push(binding.use);
  return {worldlines:activePacks().map(({pack})=>({id:pack.id,version:pack.version})),resources:[...new Set(selected)],stages:activePacks().flatMap(({pack})=>pack.stages.map(row=>({id:row.id,label:row.label})))};
 }
 function roleDefinition(role,packageId=''){
  if(!role)return null;
  if(packageId){
   const local=role.startsWith('character.')?role.slice(10):role;
   const key=packageId+':'+local;
   if(characters.has(key))return {...characters.get(key),id:key};
   if(characters.has(role))return {...characters.get(role),id:role};
   // A foreign local alias cannot stand in for a missing panel owner.
   return null;
  }
  const matches=characters.list().filter(row=>row.id===role||row.local_id===role||'character.'+row.local_id===role);check(matches.length<=1,'WORLDLINE_ROLE_AMBIGUOUS','世界包角色引用不唯一');return matches[0]??null;
 }
 function formDefinition(packageId,formId){
  const id=packageId+':'+formId,value=forms.get(id)??(formId?.includes(':')?forms.get(formId):null);check(value,'WORLDLINE_FORM_MISSING','世界表单定义不存在');return value;
 }
 function syncConfiguration(config){
  const rules=(config?.binding_rules??[]).filter(row=>row.enabled!==false);
  soundBindings=rules.filter(isSoundRule).length;
  manualBindings=rules.filter(row=>!isSoundRule(row)).map(row=>({id:'manual:'+row.id,role:row.role,kind:row.use,match:{role:row.role,field:row.field,[row.operator]:row.value},use:row.resource,priority:row.priority??1000}));revision++;
 }
 return {importPackage,replacePackages,removePackage,soundPackages,hasStoryBindings,selectResource,panelSnapshot,modelProjection,roleDefinition,formDefinition,syncConfiguration,packDefinitions:()=>activePacks().map(({pack})=>clone(pack)),listPackages:()=>activePacks().map(({pack,digest,counts})=>({id:pack.id,version:pack.version,digest,counts})),registries,setPin(role,use,resourceId){check(resources.has(resourceId),'WORLDLINE_RESOURCE_MISSING','手动钉选资源不存在');pins.set(role+'#'+use,resourceId);revision++;},clearPin(role,use){pins.delete(role+'#'+use);revision++;},report:()=>({worldbook:worldbookTransferReport(),packages:packs.size,characters:characters.count(),forms:forms.count(),resources:resources.count(),panels:panels.count(),blocks:blockRegistry.count(),effects:effects.count(),pins:pins.size,manualBindings:manualBindings.length,soundBindings,revision})};
}

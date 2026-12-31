import {clone,fail,stable} from './common.mjs';
import {compileInfluenceRules} from './factor-registry.mjs';
import {preferenceGroup,preferenceTextKey} from './preference-identity.mjs';
import {APPEARANCE_OWNERS,withAppearanceOverrides} from '../appearance-settings.js';
import {validateExtensionPack,createTagRegistry} from './tag-system.mjs';
import {parseWorldlinePack,worldlinePackDigest} from './worldline-package.mjs';
import {validateThemeFamily,validateFontAsset,validateEffectPreset} from './theme-pack.mjs';

export const WORKSHOP_PACK_FORMAT='tisya.workshop-pack/1';
const POINTS=['preference.option','preference.text','preference.user','corpus.item','theme.tokens','theme.pack','font.asset','effect.preset','tag.pack','worldline.pack','rule.influence'];
const MANIFEST_KEYS=['id','version','name','host_range','capabilities','dependencies','publisher'];
const CONTRIBUTION_KEYS=['id','point','target','data'];
const PACKAGE_KEYS=['format','manifest','contributions','entries'];
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys)=>plain(value)&&Object.keys(value).every(key=>keys.includes(key));
const identifier=value=>typeof value==='string'&&/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/i.test(value)&&value.length<=160;
const text=(value,label,max=100000)=>{if(typeof value!=='string'||!value.trim()||value.length>max)fail('WORKSHOP_TEXT',label+'必须是非空文本且不超过 '+max+' 字');return value;};
function version(value){
 const match=typeof value==='string'&&value.match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
 if(!match)fail('WORKSHOP_VERSION','版本必须使用 x.y.z，可带预发布后缀');
 // Decimal strings avoid silently aliasing distinct, large version components.
 return {core:match.slice(1,4).map(n=>n.replace(/^0+(?=\d)/,'')),preview:!!match[4]};
}
function compareRelease(actual,release){
 for(let i=0;i<3;i++){
  const a=actual.core[i],b=release.core[i];
  if(a!==b)return a.length===b.length?(a<b?-1:1):a.length-b.length;
 }
 return actual.preview?-1:0;
}
function assertJson(value,path='pack',stack=new Set(),depth=0){
 if(value===null||typeof value==='string'||typeof value==='boolean')return;
 if(typeof value==='number'&&Number.isFinite(value))return;
 if(typeof value!=='object'||depth>100)fail('WORKSHOP_JSON',path+' 必须只包含 JSON 数据');
 const array=Array.isArray(value),prototype=Object.getPrototypeOf(value);
 if(stack.has(value)||array&&prototype!==Array.prototype||!array&&prototype!==Object.prototype&&prototype!==null)fail('WORKSHOP_JSON',path+' 必须是无循环、无类实例的 JSON 数据');
 stack.add(value);
 if(array){
  const keys=Reflect.ownKeys(value);
  if(keys.length!==value.length+1||keys.some(key=>key!=='length'&&(typeof key!=='string'||!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length)))fail('WORKSHOP_JSON',path+' 包含非 JSON 数组属性');
  for(let index=0;index<value.length;index++){
   if(!Object.prototype.propertyIsEnumerable.call(value,index))fail('WORKSHOP_JSON',path+' 包含稀疏数组');
   assertJson(value[index],path+'['+index+']',stack,depth+1);
  }
 }else for(const key of Reflect.ownKeys(value)){
  if(typeof key!=='string'||!Object.prototype.propertyIsEnumerable.call(value,key))fail('WORKSHOP_JSON',path+' 包含非 JSON 对象属性');
  assertJson(value[key],path+'.'+key,stack,depth+1);
 }
 stack.delete(value);
}
function bounds(range){
 text(range,'版本范围',100);
 if(range.trim()==='*')return [];
 return range.trim().split(/\s+/).map(part=>{
  const match=part.match(/^(>=|<=|>|<)?(v?\d+\.\d+\.\d+)$/);
  if(!match)fail('WORKSHOP_VERSION_RANGE','版本范围只支持空格分隔的比较式');
  return {op:match[1]??'=',release:version(match[2])};
 });
}
function inRange(actual,range){
 return bounds(range).every(({op,release})=>{
  const delta=compareRelease(actual,release);
  return op==='>='?delta>=0:op==='<='?delta<=0:op==='>'?delta>0:op==='<'?delta<0:delta===0;
 });
}
async function digest(value){const bytes=new TextEncoder().encode(stable(value)),hash=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('');}
function entry(pack,reference,label){
 if(typeof reference!=='string'||!reference.startsWith('entry:'))fail('WORKSHOP_REFERENCE',label+'必须使用 entry: 稳定引用');
 const key=reference.slice(6);if(!identifier(key)||!Object.hasOwn(pack.entries,key))fail('WORKSHOP_REFERENCE_MISSING',label+'引用不存在：'+reference);return pack.entries[key];
}
function descriptor(point){return {
 point,version:1,targetKind:{ 'preference.option':'tisya-preference-group','preference.text':'tisya-preference-group','preference.user':'user-preference','corpus.item':'projection-slot','theme.tokens':'appearance-owner','theme.pack':'tisya-theme-family','font.asset':'font-asset','effect.preset':'effect-preset','tag.pack':'tisya-tag-registry','worldline.pack':'worldline-workspace','rule.influence':'influence-rules'}[point],
 capabilities:{ 'preference.option':['preference.project'],'preference.text':['preference.project'],'preference.user':['preference.project'],'corpus.item':['corpus.read'],'theme.tokens':['appearance.project'],'theme.pack':['appearance.project'],'font.asset':['font.read'],'effect.preset':['appearance.project'],'tag.pack':['tag.registry'],'worldline.pack':['worldline.project'],'rule.influence':['rule.influence.project']}[point],
 schema:{ 'preference.option':['name','text_ref','enabled'],'preference.text':['name','text_ref','selection','kind','enabled'],'preference.user':['record_ref'],'corpus.item':['label','full_ref','brief_ref'],'theme.tokens':['values_ref'],'theme.pack':['pack_ref'],'font.asset':['font_ref','license_ref'],'effect.preset':['preset_ref'],'tag.pack':['pack_ref'],'worldline.pack':['pack_ref','assets_ref'],'rule.influence':['rules_ref']}[point]
};}
export function createWorkshopRegistry(){
 const points=new Map();
 return {register(value){if(!exact(value,['point','version','targetKind','capabilities','schema'])||!POINTS.includes(value.point)||value.version!==1||points.has(value.point))fail('WORKSHOP_POINT','扩展点描述符无效或重复');points.set(value.point,Object.freeze(clone(value)));return this;},get(point){const value=points.get(point);return value?clone(value):null;},list(){return [...points.values()].map(clone);}};
}
export function createBuiltinWorkshopRegistry(){const registry=createWorkshopRegistry();for(const point of POINTS)registry.register(descriptor(point));return registry;}
export function parseWorkshopPack(value){
 if(!exact(value,PACKAGE_KEYS)||value.format!==WORKSHOP_PACK_FORMAT||!exact(value.manifest,MANIFEST_KEYS)||!plain(value.entries)||!Array.isArray(value.contributions)||!value.contributions.length||value.contributions.length>1000)fail('WORKSHOP_FORMAT','内容包格式或字段无效');
 assertJson(value);
 const pack=clone(value),m=pack.manifest;
 for(const key of ['id','version','name','host_range'])text(m[key],'manifest.'+key,key==='name'?120:160);if(!identifier(m.id))fail('WORKSHOP_PACKAGE_ID','包 ID 无效');version(m.version);if(m.publisher!==undefined)text(m.publisher,'发布者',120);
 if(!Array.isArray(m.capabilities)||m.capabilities.some(point=>!POINTS.includes(point))||new Set(m.capabilities).size!==m.capabilities.length)fail('WORKSHOP_CAPABILITIES','能力清单无效');
 if(m.dependencies!==undefined&&(!Array.isArray(m.dependencies)||m.dependencies.some(row=>!exact(row,['id','range'])||!identifier(row.id)||typeof row.range!=='string')))fail('WORKSHOP_DEPENDENCIES','依赖声明无效');
 if(Object.keys(pack.entries).some(key=>!identifier(key)))fail('WORKSHOP_ENTRY','资源条目 ID 无效');
 const ids=new Set();for(const row of pack.contributions){if(!exact(row,CONTRIBUTION_KEYS)||!identifier(row.id)||!POINTS.includes(row.point)||typeof row.target!=='string'||!plain(row.data))fail('WORKSHOP_CONTRIBUTION','贡献声明无效');if(ids.has(row.id))fail('WORKSHOP_DUPLICATE','贡献 ID 重复：'+row.id);ids.add(row.id);}
 return pack;
}
function resolve(pack,row,registry){
 const point=registry.get(row.point);if(!point)fail('WORKSHOP_POINT_UNKNOWN','未注册扩展点：'+row.point);if(!pack.manifest.capabilities.includes(row.point))fail('WORKSHOP_CAPABILITY_DENIED','清单未声明能力：'+row.point);if(!exact(row.data,point.schema))fail('WORKSHOP_DATA',row.point+' 参数无效');
 const id=pack.manifest.id+':'+row.id;
 if(row.point==='preference.option'){
  const group=preferenceGroup(row.target),selection=JSON.stringify('custom:'+id);return {point:row.point,id,target:row.target,key:preferenceTextKey(group.id,selection,true),record:{id,group:group.id,selection,kind:'custom',name:text(row.data.name,'选项名称',80),text:text(entry(pack,row.data.text_ref,'选项正文'),'选项正文'),enabled:row.data.enabled!==false},difference:'游玩偏好 → '+group.label+' → 新增选项'};
 }
 if(row.point==='preference.text'){
  const group=preferenceGroup(row.target),selection=JSON.stringify(row.data.selection);return {point:row.point,id,target:row.target,key:preferenceTextKey(group.id,selection,true),record:{id,group:group.id,selection,kind:row.data.kind,name:text(row.data.name,'条目名称',80),text:text(entry(pack,row.data.text_ref,'偏好正文'),'偏好正文'),enabled:row.data.enabled!==false},difference:'游玩偏好 → '+group.label+' → 迁移原文'};
 }
 if(row.point==='preference.user'){
  if(row.target!=='USER')fail('WORKSHOP_TARGET','用户偏好目标必须是 USER');const record=entry(pack,row.data.record_ref,'用户偏好');if(!plain(record))fail('WORKSHOP_PREFERENCE','用户偏好记录无效');return {point:row.point,id,target:'USER',key:preferenceTextKey('USER',id),record:{...clone(record),id,selection:JSON.stringify(id),group:'USER',enabled:record.enabled!==false},difference:'用户偏好 → 迁移 '+text(record.name,'用户偏好名称',120)};
 }
 if(row.point==='corpus.item'){
  text(row.target,'语料槽位',120);const full=text(entry(pack,row.data.full_ref,'语料正文'),'语料正文'),brief=row.data.brief_ref?text(entry(pack,row.data.brief_ref,'语料摘要'),'语料摘要'):full;
  return {point:row.point,id,target:row.target,resource:{id,label:text(row.data.label,'语料名称',120),slot:row.target,full,brief},difference:'知识库 → '+row.target+' → 新增语料'};
 }
 if(row.point==='rule.influence'){
  if(row.target!=='influences')fail('WORKSHOP_TARGET','影响规则目标必须为 influences');
  const rules=entry(pack,row.data.rules_ref,'影响规则');
  if(!Array.isArray(rules)||!rules.length||rules.length>1024)fail('INFLUENCE_RULE','影响规则须为非空定义列表');
  return {point:row.point,id,target:row.target,rules,difference:'影响规则 → '+rules.length+' 项定义'};
 }
 if(row.point==='worldline.pack'){
  if(row.target!=='worldline')fail('WORKSHOP_TARGET','世界整合包目标必须为 worldline');const raw=entry(pack,row.data.pack_ref,'世界整合包'),parsed=parseWorldlinePack(raw),assets=row.data.assets_ref?entry(pack,row.data.assets_ref,'世界包资源映射'):{};
  if(parsed.id===pack.manifest.id&&parsed.version!==pack.manifest.version.replace(/^v/,''))fail('WORKSHOP_WORLD_VERSION','世界 '+parsed.id+' 的版本 '+parsed.version+' 与同名清单 '+pack.manifest.version+' 不符');
  if(!plain(assets)||Object.values(assets).some(value=>typeof value!=='string'||!value))fail('WORKSHOP_REFERENCE','世界包资源映射无效');
  return {point:row.point,id,target:row.target,key:id,pack:parsed,source:clone(raw),assets:clone(assets),difference:'世界与资源 → '+parsed.name+' → '+parsed.resources.length+' 项资源／'+parsed.panels.length+' 个面板'};
 }
 if(row.point==='tag.pack'){
  if(row.target!=='tags')fail('WORKSHOP_TARGET','标签包目标必须是 tags');const value=entry(pack,row.data.pack_ref,'标签包'),errors=validateExtensionPack(value);if(errors.length)fail('WORKSHOP_TAG_PACK','标签包校验失败：'+errors.join('；'));
  return {point:row.point,id,target:'tags',pack:clone(value),difference:'回复格式与语料 → 完整标签包 → '+value.manifest.name};
 }
 if(row.point==='theme.pack'){
  if(row.target!=='family')fail('WORKSHOP_TARGET','主题包目标必须为 family');const value=validateThemeFamily(entry(pack,row.data.pack_ref,'主题包'));
  return {point:row.point,id,target:row.target,family:value.family,pack:value,difference:'外观工坊 → 主题族 → '+value.label};
 }
 if(row.point==='font.asset'){
  if(row.target!=='font')fail('WORKSHOP_TARGET','字体资源目标必须为 font');const value=validateFontAsset(entry(pack,row.data.font_ref,'字体资源'),entry(pack,row.data.license_ref,'字体许可'));
  return {point:row.point,id,target:row.target,font:value,difference:'外观工坊 → 字体 → '+value.name};
 }
 if(row.point==='effect.preset'){
  if(row.target!=='effect')fail('WORKSHOP_TARGET','效果预设目标必须为 effect');const value=validateEffectPreset(entry(pack,row.data.preset_ref,'效果预设'));
  return {point:row.point,id,target:row.target,effect:value,difference:'外观工坊 → 效果预设 → '+value.label};
 }
 const owner=row.target;if(!APPEARANCE_OWNERS[owner])fail('WORKSHOP_TARGET','外观区块不存在');const values=entry(pack,row.data.values_ref,'外观令牌');if(!plain(values))fail('WORKSHOP_THEME','外观令牌必须是对象');withAppearanceOverrides({},owner,values);
 return {point:row.point,id,target:owner,values:clone(values),difference:'外观工坊 → '+APPEARANCE_OWNERS[owner]+' → 新增外观令牌'};
}
// Validate an installation as one definition set. No host functions, bindings,
// current facts or permissions belong to an untrusted content package.
function influenceRules(contributions){
 const rules=[];
 for(const item of contributions)if(item.point==='rule.influence'){
  if(rules.length+item.rules.length>1024)fail('INFLUENCE_RULE','影响规则数量超出可装配范围');
  rules.push(...item.rules);
 }
 const program=compileInfluenceRules(rules);
 // Keep the checked declaration and program paired, even if a caller edits
 // its own preview object. The program never enters a pack or saved record.
 for(const rule of rules){
  rule.steps.forEach(Object.freeze);
  Object.freeze(rule.steps);
  Object.freeze(rule);
 }
 return Object.freeze({rules:Object.freeze(rules),program});
}
// Worldbook modules and workshop packages share one release comparator
// and one dependency traversal. Callers validate their own manifest fields.
export function comparePackageVersions(actual,release){
 return compareRelease(version(actual),version(release));
}
export function orderWorkshopPackages(records){
 const byId=new Map();for(const record of records){const id=record.pack.manifest.id;if(byId.has(id))fail('WORKSHOP_PACKAGE_DUPLICATE','包 ID 重复：'+id);byId.set(id,record);}
 const out=[],state=new Map();
 function visit(record){
  const {id,dependencies=[]}=record.pack.manifest,mark=state.get(id);
  if(mark===2)return;
  if(mark===1)fail('WORKSHOP_DEPENDENCY_CYCLE','扩展依赖存在循环，请核对 '+id);
  state.set(id,1);
  for(const dep of dependencies){
   const target=byId.get(dep.id),request=id+' 需要 '+dep.id+'（'+dep.range+'）';
   if(!target)fail('WORKSHOP_DEPENDENCY_MISSING','缺少依赖。'+request+'，请先导入依赖包。');
   if(record.scope==='global'&&target.scope==='story')fail('WORKSHOP_DEPENDENCY_SCOPE',request+'，全局包不能依赖仅在本故事登记的内容。');
   const found=target.pack.manifest.version;
   if(record.enabled&&!target.enabled)fail('WORKSHOP_DEPENDENCY_DISABLED','依赖未启用。'+request+'，已登记 '+found+'。');
   if(!inRange(version(found),dep.range))fail('WORKSHOP_DEPENDENCY_VERSION','依赖版本不符。'+request+'，实际为 '+found+'。请选用相符版本。');
   visit(target);
  }
  state.set(id,2);out.push(record);
 }
 for(const record of records)visit(record);
 return out;
}

export const manifestCodes=Object.freeze(['OK','WORKSHOP_INVALID','WORKSHOP_HOST_RANGE','WORKSHOP_VERSION','WORKSHOP_VERSION_RANGE','WORKSHOP_DEPENDENCIES',
 'WORKSHOP_DEPENDENCY_MISSING','WORKSHOP_DEPENDENCY_DISABLED','WORKSHOP_DEPENDENCY_CYCLE','WORKSHOP_DEPENDENCY_VERSION','WORKSHOP_DEPENDENCY_SCOPE',
 'WORKSHOP_PACKAGE_DUPLICATE','WORKSHOP_PACKAGE_SCOPE','WORKSHOP_VERSION_CONTENT','WORKSHOP_WORLD_DUPLICATE','WORKSHOP_WORLD_VERSION',
 'WORKSHOP_TAG_PACK','WORKSHOP_SOURCE_CHANGED','WORKSHOP_CAPABILITIES','WORKSHOP_CAPABILITY_DENIED','INFLUENCE_RULE','INFLUENCE_OPERATOR','FACTOR_SHAPE']);
function checkReplacement(prepared,replacing){
 const byId=new Map(prepared.map(row=>[row.pack.manifest.id,row]));
 for(const old of replacing){
  const {id,version}=old.pack.manifest,row=byId.get(id);
  if(!row)continue;
  if(old.scope!==row.scope)fail('WORKSHOP_PACKAGE_SCOPE',id+' 已在另一范围登记，请核对原包归属。');
  if(version.replace(/^v/,'')!==row.pack.manifest.version.replace(/^v/,'')||old.sourceDigest===row.sourceDigest)continue;
  // Standalone preference edits keep their existing review flow.
  const participates=pack=>pack.manifest.dependencies?.length||pack.contributions.some(c=>c.point==='worldline.pack'||c.point==='rule.influence');
  if(participates(row.pack)||participates(old.pack)||prepared.some(r=>r.pack.manifest.dependencies?.some(d=>d.id===id)))
   fail('WORKSHOP_VERSION_CONTENT',id+' 的 '+version+' 已有不同内容。请找回原稿或核对后使用新版本。');
 }
}
export function createWorkshopAssembler({hostVersion,registry=createBuiltinWorkshopRegistry()}={}){
 // The host advertises an API line, while dependencies resolve actual package releases.
 const host={...version(hostVersion),preview:false};
 const projections=new WeakMap();
 let latest={stage:'empty',code:'OK',packages:0,enabled:0,dependencies:0,checked:0};
 async function inspect(run){
  const report={stage:'collecting',code:'OK',packages:0,enabled:0,dependencies:0,checked:0};
  latest=report;
  try{
   const value=await run(report);
   report.stage=report.packages?'available':'empty';return value;
  }catch(error){
   report.stage='error';report.code=manifestCodes.includes(error?.code)?error.code:'WORKSHOP_INVALID';throw error;
  }
 }
 function validateTags(packs){
  if(packs.length)try{createTagRegistry(packs.map(p=>({...p,enabled:true})));}
  catch{fail('WORKSHOP_TAG_PACK','标签包的术语、维度或成长方向有冲突，请核对已有名称和引用。');}
 }
 async function prepare(value,enabled,report,assembling=false){
  const pack=parseWorkshopPack(value),m=pack.manifest;
  report.packages++;if(enabled)report.enabled++;report.dependencies+=m.dependencies?.length??0;
  if(!inRange(host,m.host_range))fail('WORKSHOP_HOST_RANGE',m.id+' 要求宿主 '+m.host_range+'，当前为 '+hostVersion);
  for(const dep of m.dependencies??[])bounds(dep.range);
  const contributions=pack.contributions.map(row=>resolve(pack,row,registry));
  if(!assembling||!enabled)influenceRules(contributions);
  if(!assembling)validateTags(contributions.filter(r=>r.point==='tag.pack').map(r=>r.pack));
  return {pack,enabled,sourceDigest:await digest(pack),contributions,differences:contributions.map(row=>row.difference)};
 }
 function preflight(value,{enabled=false}={}){return inspect(report=>prepare(value,enabled===true,report));}
 function project(records,{replacing=[],priorWorlds=[]}={}){return inspect(report=>assemble(records,replacing,priorWorlds,report));}
 async function assemble(records,replacing,priorWorlds,report){
  const prepared=[],worlds=new Set();
  for(const record of records){
   const {scope='global',sourceDigest}=record;
   if(scope!=='global'&&scope!=='story')fail('WORKSHOP_PACKAGE_SCOPE','内容包归属须为全局或当前故事');
   const row=await prepare(record.pack??record,record.enabled===true,report,true);
   if(Object.hasOwn(record,'sourceDigest')||record.recordId!==undefined){
    if(sourceDigest!==row.sourceDigest)fail('WORKSHOP_SOURCE_CHANGED',row.pack.manifest.id+' 的内容与登记摘要不符。请核对原包。');
    report.checked++;
   }
   row.scope=scope;
   prepared.push(row);
  }
  const ordered=orderWorkshopPackages(prepared);
  checkReplacement(prepared,replacing);
  // Validate the same inner identity the world runtime will mount, even across carriers.
  const mounted=new Map(priorWorlds.map(({pack})=>[pack.id,pack]));
  for(const row of ordered)if(row.enabled)for(const c of row.contributions)if(c.point==='worldline.pack'){
   const old=mounted.get(c.pack.id);
   if(old?.version===c.pack.version&&worldlinePackDigest(parseWorldlinePack(old))!==worldlinePackDigest(c.pack))
    fail('WORKSHOP_VERSION_CONTENT','世界 '+c.pack.id+' 的 '+c.pack.version+' 已有不同内容，请核对世界本身的版本。');
   if(worlds.has(c.pack.id))fail('WORKSHOP_WORLD_DUPLICATE','多个已启用的内容包提供同一世界 '+c.pack.id+'，请只保留一份。');
   worlds.add(c.pack.id);
  }
  const compiled=influenceRules(ordered.flatMap(record=>record.enabled?record.contributions:[]));
  const seen=new Set(),draft={preferenceTexts:{},appearance:{},corpora:[],tagPacks:[],worldlinePacks:[],themes:[],fonts:[],effects:[],influenceRules:compiled.rules},receipts=[];
  for(const record of ordered){if(!record.enabled)continue;for(const row of record.contributions){if(seen.has(row.id))fail('WORKSHOP_DUPLICATE','稳定贡献 ID 冲突：'+row.id);seen.add(row.id);if(row.point==='rule.influence')continue;if(['preference.option','preference.text','preference.user'].includes(row.point))draft.preferenceTexts[row.key]=clone(row.record);else if(row.point==='worldline.pack')draft.worldlinePacks.push({id:row.id,pack:clone(row.source??row.pack),assets:clone(row.assets??{})});else if(row.point==='theme.pack'){if(draft.themes.some(theme=>theme.family===row.family))fail('WORKSHOP_THEME_FAMILY_CONFLICT','多个包注册同一主题族：'+row.family);draft.themes.push({id:row.id,family:row.family,pack:clone(row.pack)});}else if(row.point==='font.asset'){if(draft.fonts.some(font=>font.url===row.font.url))fail('WORKSHOP_FONT_CONFLICT','多个包注册同一字体来源');draft.fonts.push({id:row.id,...clone(row.font)});}else if(row.point==='effect.preset'){if(draft.effects.some(effect=>effect.label===row.effect.label))fail('WORKSHOP_EFFECT_CONFLICT','多个包注册同名效果：'+row.effect.label);draft.effects.push({id:row.id,...clone(row.effect)});}else if(row.point==='corpus.item')draft.corpora.push(clone(row.resource));else if(row.point==='tag.pack')draft.tagPacks.push(clone(row.pack));else{const current=draft.appearance[row.target]??{};for(const key of Object.keys(row.values))if(Object.hasOwn(current,key))fail('WORKSHOP_THEME_CONFLICT','多个包修改同一外观令牌：'+key);draft.appearance[row.target]={...current,...clone(row.values)};}}
   receipts.push({packageId:record.pack.manifest.id,version:record.pack.manifest.version,sourceDigest:record.sourceDigest,contributions:record.contributions.length});}
  const result={draft,tagPack:createTagDraft(draft.corpora),receipts};
  if(draft.tagPacks.length)validateTags([...draft.tagPacks,result.tagPack]);
  projections.set(result,compiled);
  return result;
 }
 function influences(result){
  const compiled=projections.get(result);
  if(!compiled)fail('INFLUENCE_RULE','影响规则必须来自本次装配结果');
  return compiled;
 }
 return {preflight,project,influences,report:()=>({...latest})};
}
function createTagDraft(corpora){return {manifest:{package:'tisya.workshop.projection',name:'已启用内容包语料',version:'1.0.0',schema_version:1,namespace:'tisya.workshop'},poles:[],axes:[],corpora,techniques:[],chains:[],tags:[]};}

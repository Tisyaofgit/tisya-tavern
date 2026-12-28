import YAML from 'yaml';
import {clone,fail,digest} from './common.mjs';

export const WORLDLINE_PACK_FORMAT='tisya.worldline-pack/1';
const check=(value,code,message)=>{if(!value)fail(code,message);};
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
const exact=(value,keys,code='WORLDLINE_PACK_FIELDS')=>check(plain(value)&&Object.keys(value).every(key=>keys.includes(key)),code,'世界包包含未登记字段');
const id=value=>{check(typeof value==='string'&&/^[a-zA-Z0-9]+(?:[._:-][a-zA-Z0-9]+)*$/u.test(value)&&value.length<=160,'WORLDLINE_PACK_ID','稳定 ID 无效');return value;};
const text=(value,label)=>{check(typeof value==='string'&&value.trim()&&value.length<=100000,'WORLDLINE_PACK_TEXT',label+'须为非空文本');return value;};
const path=value=>{text(value,'资源路径');check(!value.startsWith('/')&&!value.includes('\\')&&!value.split('/').some(x=>!x||x==='.'||x==='..'),'WORLDLINE_PACK_PATH','资源路径必须是包内相对路径');return value;};
const array=(value,label,max=1000)=>{check(Array.isArray(value)&&value.length<=max,'WORLDLINE_PACK_ARRAY',label+'须为受限数组');return value;};
const unique=(rows,label)=>{const seen=new Set();for(const row of rows){id(row.id);check(!seen.has(row.id),'WORLDLINE_PACK_DUPLICATE',label+' ID 重复');seen.add(row.id);}};
const fieldTypes=new Set(['text','long_text','number','integer','boolean','enum','ref','json']);
const resourceKinds=new Set(['avatar','portrait','expression','cg','sticker','background','music','ambience','sfx','voice','video','image','audio']);
const panelSlots=new Set(['tisya-world-drawer','journey','inline','popup','barrage']);
const roleBindings=new Set(['entity','user','interaction']);
const effectScopes=new Set(['message','entity','journey','fullscreen']);

function normalizeStage(row){exact(row,['id','label','order','default']);return {id:id(row.id),label:text(row.label,'阶段名称'),order:Number.isSafeInteger(row.order)?row.order:0,default:row.default===true};}
function normalizeForm(row){
 exact(row,['id','label','fields']);const fields=array(row.fields,'表单字段',256).map(field=>{
  exact(field,['id','label','type','required','options','ref','description']);check(fieldTypes.has(field.type),'WORLDLINE_FORM_TYPE','字段类型未登记');
  if(field.type==='enum')check(Array.isArray(field.options)&&field.options.length&&field.options.every(x=>typeof x==='string'),'WORLDLINE_FORM_ENUM','枚举字段缺少选项');
  if(field.type==='ref')check(typeof field.ref==='string'&&field.ref,'WORLDLINE_FORM_REF','引用字段缺少目标表');
  return {id:id(field.id),label:text(field.label,'字段标签'),type:field.type,required:field.required===true,...(field.options?{options:[...field.options]}:{}),...(field.ref?{ref:field.ref}:{}),...(field.description?{description:String(field.description)}:{})};
 });unique(fields,'字段');return {id:id(row.id),label:text(row.label,'表单名称'),fields};
}
function normalizeResource(row){
 exact(row,['id','kind','file','role','stage','emotion','tags','license','default']);check(resourceKinds.has(row.kind),'WORLDLINE_RESOURCE_KIND','资源类型未登记');if(row.file)path(row.file);
 return {id:id(row.id),kind:row.kind,...(row.file?{file:row.file}:{}),...(row.role?{role:id(row.role)}:{}),...(row.stage?{stage:id(row.stage)}:{}),...(row.emotion?{emotion:text(row.emotion,'情绪')}:{}),...(row.tags?{tags:array(row.tags,'资源标签',64).map(String)}:{}),...(row.license?{license:String(row.license)}:{}),default:row.default===true};
}
function normalizeBinding(row){
 exact(row,['id','match','role','default','condition_ref','use','priority']);check(typeof row.use==='string'&&row.use,'WORLDLINE_BINDING_USE','绑定缺少资源引用');
 const hasMatch=row.match!==undefined,hasDefault=row.default===true;check(!(hasMatch&&hasDefault),'WORLDLINE_BINDING_MODE','同一绑定不能同时是匹配和默认');
 if(hasMatch){exact(row.match,['role','field','equals','min','max','scene','worldline']);check(typeof row.match.role==='string'&&row.match.role,'WORLDLINE_BINDING_ROLE','简单匹配缺少角色');check(typeof row.match.field==='string'&&row.match.field,'WORLDLINE_BINDING_FIELD','简单匹配缺少字段');check(['equals','min','max'].some(key=>row.match[key]!==undefined),'WORLDLINE_BINDING_VALUE','简单匹配缺少比较值');}
 else if(!hasDefault)check(typeof row.condition_ref==='string'&&row.condition_ref,'WORLDLINE_BINDING_CONDITION','绑定需要简单匹配、默认或规范条件');
 return {id:row.id?id(row.id):null,...(row.match?{match:clone(row.match)}:{}),...(row.role?{role:id(row.role)}:{}),default:hasDefault,...(row.condition_ref?{condition_ref:String(row.condition_ref)}:{}),use:row.use,priority:Number.isSafeInteger(row.priority)?row.priority:0};
}
function normalizePanel(row){
 exact(row,['id','name','target','renderer','slot','kind','frontend','interactions']);check(panelSlots.has(row.slot),'WORLDLINE_PANEL_SLOT','面板挂载位未登记');exact(row.target,['role','form','record','fields'],'WORLDLINE_PANEL_TARGET');check(Array.isArray(row.target.fields)&&row.target.fields.every(x=>typeof x==='string'&&x),'WORLDLINE_PANEL_FIELDS','面板字段清单无效');
 check(row.target.role||row.target.form,'WORLDLINE_PANEL_TARGET','面板需要角色或表单目标');
 return {id:id(row.id),name:text(row.name??row.id,'面板名称'),target:clone(row.target),renderer:text(row.renderer,'面板渲染器'),slot:row.slot,kind:row.kind??row.slot,...(row.frontend?{frontend:path(row.frontend)}:{}),...(row.interactions?{interactions:array(row.interactions,'面板交互',32).map(String)}:{})};
}
function normalizeCharacter(row){
 exact(row,['id','label','entity_ref','binding','form','record']);const binding=row.binding??(row.entity_ref?'entity':null);check(roleBindings.has(binding),'WORLDLINE_CHARACTER_BINDING','角色必须绑定已有实体、主控或当前互动对象');if(binding==='entity')text(row.entity_ref,'角色实体引用');else check(!row.entity_ref,'WORLDLINE_CHARACTER_BINDING','主控／互动角色不能另写实体引用');
 return {id:id(row.id),label:text(row.label??row.id,'角色名称'),binding,...(row.entity_ref?{entity_ref:row.entity_ref}:{}),...(row.form?{form:id(row.form)}:{}),...(row.record?{record:text(row.record,'角色扩展记录')}: {})};
}
function normalizeMediaUse(row){exact(row,['id','label','target','media','renderer']);check(['character','scene','world','global'].includes(row.target),'MEDIA_USE_TARGET','媒体用途目标未登记');check(['image','audio','video','any'].includes(row.media),'MEDIA_USE_MEDIA','媒体用途文件类型未登记');check(['body','anchor','extra','tisya-world-drawer','fullscreen','audio'].includes(row.renderer),'MEDIA_USE_RENDERER','媒体用途渲染器未登记');return {id:id(row.id),label:text(row.label,'用途名称'),target:row.target,media:row.media,renderer:row.renderer};}
function normalizeEffect(row){
 exact(row,['id','label','preset','duration','frames','overlay','scope']);text(row.preset,'继承动效');if(row.duration!==undefined)check(Number.isFinite(row.duration)&&row.duration>=0&&row.duration<=60000,'WORLDLINE_EFFECT_DURATION','动效时长无效');if(row.frames!==undefined)check(Array.isArray(row.frames)&&row.frames.length&&row.frames.length<=128&&row.frames.every(plain),'WORLDLINE_EFFECT_FRAMES','动效帧必须是受限对象数组');check(effectScopes.has(row.scope??'message'),'WORLDLINE_EFFECT_SCOPE','动效作用域未登记');return {id:id(row.id),label:text(row.label??row.id,'动效名称'),preset:row.preset,...(row.duration!==undefined?{duration:row.duration}:{}),...(row.frames?{frames:clone(row.frames)}:{}),...(row.overlay?{overlay:String(row.overlay)}:{}),scope:row.scope??'message'};
}
function normalizeOpening(row){exact(row,['id','label','worldline_ref','era','time','description']);return {id:id(row.id),label:text(row.label??row.id,'开局线名称'),worldline_ref:row.worldline_ref?id(row.worldline_ref):null,...(row.era?{era:text(row.era,'时代')}:{}),...(row.time!==undefined?{time:clone(row.time)}:{}),...(row.description?{description:String(row.description)}:{})};}
function normalizeBlock(row){exact(row,['id','extends','slot','attributes','default']);check(row.extends||row.slot,'WORLDLINE_BLOCK','新区块需要继承或槽位');return {id:id(row.id),...(row.extends?{extends:id(row.extends)}:{}),...(row.slot?{slot:row.slot}:{}),attributes:array(row.attributes??[],'区块属性',16).map(String),default:row.default===true};}

export function parseWorldlinePack(input){
 let value=typeof input==='string'?YAML.parse(input,{maxAliasCount:100}):input;check(plain(value),'WORLDLINE_PACK_FORMAT','世界包须为 YAML／JSON 对象');
 if(value.format===WORLDLINE_PACK_FORMAT&&Array.isArray(value.resources)&&value.resources.every(row=>row.package_id===value.id&&row.source_id))value={...value,resources:value.resources.map(({source_id,package_id,locator,digest,...row})=>({...row,id:source_id}))};
 const allowed=['format','id','version','name','worldline','openings','stages','characters','forms','resources','bindings','panels','blocks','media_uses','effects','frontend','entries','license'];exact(value,allowed,'WORLDLINE_PACK_FORMAT');
 check(value.format===undefined||value.format===WORLDLINE_PACK_FORMAT,'WORLDLINE_PACK_FORMAT','世界包格式版本不受支持');id(value.id);text(value.version,'包版本');check(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(value.version),'WORLDLINE_PACK_VERSION','包版本须为 x.y.z');
 const pack={format:WORLDLINE_PACK_FORMAT,id:value.id,version:value.version,name:text(value.name??value.id,'包名称'),worldline:typeof value.worldline==='string'?value.worldline:clone(value.worldline??{id:value.id}),openings:(value.openings??[]).map(normalizeOpening),stages:(value.stages??[]).map(normalizeStage),characters:(value.characters??[]).map(normalizeCharacter),forms:(value.forms??[]).map(normalizeForm),resources:(value.resources??[]).map(normalizeResource),bindings:(value.bindings??[]).map(normalizeBinding),panels:(value.panels??[]).map(normalizePanel),blocks:(value.blocks??[]).map(normalizeBlock),media_uses:(value.media_uses??[]).map(normalizeMediaUse),effects:(value.effects??[]).map(normalizeEffect),frontend:clone(value.frontend??{}),entries:clone(value.entries??{}),license:value.license??null};
 for(const rows of [['openings','开局线'],['stages','阶段'],['characters','角色'],['forms','表单'],['resources','资源'],['panels','面板'],['blocks','区块'],['media_uses','媒体用途'],['effects','动效']])unique(pack[rows[0]],rows[1]);
 const formIds=new Set(pack.forms.map(row=>row.id)),prefix=pack.id+':';
 const ownsForm=ref=>formIds.has(ref)||ref.startsWith(prefix)&&formIds.has(ref.slice(prefix.length));
 for(const row of [...pack.characters,...pack.panels.map(row=>row.target)])if(row.form){
  check(typeof row.form==='string'&&(ownsForm(row.form)||!row.form.startsWith(prefix)&&row.form.includes(':')),
   'WORLDLINE_FORM_MISSING','引用了未声明的世界表单');
 }
 for(const form of pack.forms)for(const field of form.fields){
  if(field.type==='ref'&&field.ref.startsWith(prefix))check(ownsForm(field.ref),'WORLDLINE_FORM_MISSING','字段引用了未声明的本包表单');
 }
 for(const character of pack.characters)if(character.binding==='entity')check(character.entity_ref!=='user'&&character.entity_ref!=='interaction','WORLDLINE_CHARACTER_BINDING','已有实体必须使用稳定引用');
 const resourceIds=new Set(pack.resources.map(row=>row.id));
 for(const binding of pack.bindings){
  const use=binding.use;
  if(resourceIds.has(use)){binding.use=prefix+use;continue;}
  const local=use.startsWith(prefix)?use.slice(prefix.length):use.startsWith('resource:')?use.slice(9):null;
  check(local===null?use.includes(':'):resourceIds.has(local),'WORLDLINE_BINDING_RESOURCE','绑定引用了未声明资源');
  if(local!==null)binding.use=prefix+local;
 }
 for(const panel of pack.panels)if(panel.frontend)check(Object.hasOwn(pack.frontend,panel.frontend),'WORLDLINE_FRONTEND_MISSING','面板前端文件未登记');
 pack.resources=pack.resources.map(row=>({...row,id:pack.id+':'+row.id,source_id:row.id,package_id:pack.id}));
 return pack;
}
export const parseWorldlineYaml=parseWorldlinePack;
export const worldlinePackDigest=pack=>digest(pack);

export function worldlinePackAsWorkshop(input,{assets={}}={}){
 const rawInput=typeof input==='string'?YAML.parse(input,{maxAliasCount:100}):clone(input),normalized=rawInput?.format===WORLDLINE_PACK_FORMAT&&rawInput.resources?.every(row=>row.package_id===rawInput.id),raw=normalized?{...rawInput,resources:rawInput.resources.map(({source_id,package_id,locator,digest,...row})=>({...row,id:source_id}))}:rawInput,pack=parseWorldlinePack(raw),data={pack_ref:'entry:world'};if(Object.keys(assets).length)data.assets_ref='entry:assets';return {format:'tisya.workshop-pack/1',manifest:{id:pack.id,version:pack.version,name:pack.name,host_range:'*',capabilities:['worldline.pack'],dependencies:[],publisher:'worldline-import'},contributions:[{id:'world',point:'worldline.pack',target:'worldline',data}],entries:{world:raw,...(Object.keys(assets).length?{assets}: {})}};
}

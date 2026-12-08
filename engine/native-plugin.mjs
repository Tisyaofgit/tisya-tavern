import {clone,fail,stable,sha256Async} from './common.mjs';

export const NATIVE_PLUGIN_FORMAT='tisya.native-plugin/1';
export const NATIVE_PLUGIN_PERMISSIONS=Object.freeze(['network','storage','chat.read','matrix.read','matrix.write','host.ui']);
const MANIFEST=['id','version','name','host_range','dependencies','publisher'];
const PACKAGE=['format','manifest','source','permissions'];
function plain(value){return value!==null&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);}
function exact(value,keys,path){if(!plain(value)||stable(Object.keys(value).sort())!==stable([...keys].sort()))fail('NATIVE_PLUGIN_FORMAT',path+' 字段不符');}
function text(value,path){if(typeof value!=='string'||!value.trim())fail('NATIVE_PLUGIN_FORMAT',path+' 必须是非空字符串');return value;}
function id(value){if(!/^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/.test(value??''))fail('NATIVE_PLUGIN_ID','程序包 ID 格式无效');return value;}
function version(value){if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(value??''))fail('NATIVE_PLUGIN_VERSION','程序包版本无效');return value;}
function json(value,path='plugin',stack=new Set()){
 if(value===null||['string','boolean'].includes(typeof value)||typeof value==='number'&&Number.isFinite(value))return;
 if(typeof value!=='object'||stack.has(value)||!Array.isArray(value)&&!plain(value))fail('NATIVE_PLUGIN_JSON',path+' 必须是无循环 JSON 数据');
 stack.add(value);
 if(Array.isArray(value)){
  for(let index=0;index<value.length;index++)if(!Object.prototype.propertyIsEnumerable.call(value,index))fail('NATIVE_PLUGIN_JSON',path+' 包含稀疏数组');
  for(const key of Reflect.ownKeys(value)){if(key==='length')continue;if(typeof key!=='string'||!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length||!Object.prototype.propertyIsEnumerable.call(value,key))fail('NATIVE_PLUGIN_JSON',path+' 包含非 JSON 数组属性');json(value[key],path+'['+key+']',stack);}
 }else for(const key of Reflect.ownKeys(value)){if(typeof key!=='string'||!Object.prototype.propertyIsEnumerable.call(value,key))fail('NATIVE_PLUGIN_JSON',path+' 包含非 JSON 属性');json(value[key],path+'.'+key,stack);}
 stack.delete(value);
}
export function parseNativePlugin(value,{hostVersion='0.0.0'}={}){
 exact(value,PACKAGE,'程序包');json(value);const pack=clone(value),m=pack.manifest;exact(m,MANIFEST,'程序包清单');id(m.id);version(m.version);text(m.name,'程序包名称');text(m.publisher,'发布者');
 if(m.host_range!=='*'&&m.host_range!==hostVersion&&!m.host_range.split(',').map(x=>x.trim()).includes(hostVersion))fail('NATIVE_PLUGIN_HOST','程序包不支持当前宿主版本');
 if(!Array.isArray(m.dependencies))fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖必须是列表');for(const dependency of m.dependencies)text(dependency,'程序包依赖');
 if(!Array.isArray(pack.permissions)||new Set(pack.permissions).size!==pack.permissions.length||pack.permissions.some(p=>!NATIVE_PLUGIN_PERMISSIONS.includes(p)))fail('NATIVE_PLUGIN_PERMISSION','程序包权限无效或重复');
 text(pack.source,'程序包入口源码');if(pack.source.length>2_000_000)fail('NATIVE_PLUGIN_SIZE','程序包入口源码过大');
 return pack;
}
export async function preflightNativePlugin(value,options={}){
 const pack=parseNativePlugin(value,options),sourceDigest=await sha256Async(pack.source),permissions=stable(pack.permissions);
 return Object.freeze({kind:'native',pack,sourceDigest,permissionDigest:await sha256Async(permissions),authorizationRequired:true,differences:['本地程序包 → '+pack.manifest.name+' → 默认停用，逐项授权后启用']});
}
function authorizationMatches(row,preflight){
 const authorization=row?.authorization;
 return authorization?.sourceDigest===preflight.sourceDigest&&authorization?.permissionDigest===preflight.permissionDigest&&authorization?.accepted===true;
}
function assertDependencies(active,pack){for(const dependency of pack.manifest.dependencies)if(!active.has(dependency))fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖未启用：'+dependency);}
// This is a capability boundary, not a claim of security isolation. Source runs
// in the host realm and receives only the explicitly granted service facades.
export function createNativePluginHost({hostVersion='0.0.0',capabilities={}}={}){
 const active=new Map(),registrations=new Map();
 function apiFor(pack){
  const api=Object.freeze({id:pack.manifest.id,version:pack.manifest.version});
  const granted={};
  for(const permission of pack.permissions){
   const capability=capabilities[permission];if(typeof capability!=='function')fail('NATIVE_PLUGIN_CAPABILITY','宿主未提供已声明权限对应的服务：'+permission);
   const service=capability(pack);if(service!==undefined){if(!plain(service))fail('NATIVE_PLUGIN_CAPABILITY','权限服务必须返回普通对象：'+permission);for(const [key,value]of Object.entries(service)){if(Object.hasOwn(api,key)||Object.hasOwn(granted,key))fail('NATIVE_PLUGIN_CAPABILITY','权限服务方法冲突：'+key);granted[key]=value;}}
  }
  return Object.freeze({...api,...granted});
 }
 function register(id,kind,descriptor){
  if(!active.has(id))fail('NATIVE_PLUGIN_REGISTRATION','只有正在启用或已启用的程序包可以注册能力');if(!plain(descriptor)||!/^[a-zA-Z0-9_-]+$/.test(descriptor.id??'')||typeof descriptor.title!=='string'||!descriptor.title.trim()||!['tool','panel'].includes(kind)||typeof descriptor.run!=='function')fail('NATIVE_PLUGIN_REGISTRATION','工具或面板注册描述无效');
  const key=id+':'+kind+':'+descriptor.id;if(registrations.has(key))fail('NATIVE_PLUGIN_REGISTRATION','同一程序包的注册 ID 重复');registrations.set(key,{...descriptor,packageId:id,kind,key,mounts:new Set()});return ()=>{const row=registrations.get(key);if(row)for(const dispose of row.mounts??[])try{dispose();}catch{}registrations.delete(key);};
 }
 async function releaseMounts(row){let failure=null;for(const dispose of row.mounts??[])try{await dispose();}catch(error){failure??=error;}row.mounts?.clear();if(failure)throw failure;}
 async function deactivate(id){const row=active.get(id);if(!row)return;active.delete(id);const errors=[];for(const [key,registration]of [...registrations])if(registration.packageId===id){registrations.delete(key);try{await releaseMounts(registration);await registration.dispose?.();}catch(error){errors.push(error);}}try{await row.instance?.deactivate?.();await row.instance?.dispose?.();}catch(error){errors.push(error);}if(errors.length)throw Error('程序包 '+id+' 停用失败：'+errors.map(error=>error.message).join('；'));}
 async function reconcile(input=[]){
  const records=[];
  for(const row of input.filter(row=>row.kind==='native')){
   const preflight=await preflightNativePlugin(row.pack,{hostVersion});
   if(row.sourceDigest!=null&&row.sourceDigest!==preflight.sourceDigest||row.permissionDigest!=null&&row.permissionDigest!==preflight.permissionDigest)fail('NATIVE_PLUGIN_INTEGRITY','程序包来源或权限摘要与 Matrix 登记不一致');
   records.push({...row,pack:preflight.pack,preflight});
  }
  const desired=new Map();for(const row of records){const id=row.pack.manifest.id;if(desired.has(id))fail('NATIVE_PLUGIN_PACKAGE_DUPLICATE','程序包 ID 重复：'+id);desired.set(id,row);}
  for(const id of [...active.keys()].reverse()){const previous=active.get(id),next=desired.get(id);if(!next||next.enabled!==true||!authorizationMatches(next,next.preflight)||previous.sourceDigest!==next.preflight.sourceDigest||previous.permissionDigest!==next.preflight.permissionDigest)await deactivate(id);}
  const pending=desired,ordered=[],visiting=new Set();
  const visit=row=>{const id=row.pack.manifest.id;if(ordered.includes(row))return;if(visiting.has(id))fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖存在循环');visiting.add(id);for(const dependency of row.pack.manifest.dependencies){const target=pending.get(dependency);if(!target)fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖未安装：'+dependency);visit(target);}visiting.delete(id);ordered.push(row);};
  for(const row of pending.values())visit(row);
  for(const row of ordered){
   const preflight=row.preflight??await preflightNativePlugin(row.pack,{hostVersion}),id=row.pack.manifest.id;
   if(row.enabled!==true||!authorizationMatches(row,preflight))continue;
   if(active.has(id))continue;assertDependencies(active,row.pack);
   let exported;try{active.set(id,{instance:null,sourceDigest:preflight.sourceDigest,permissionDigest:preflight.permissionDigest});const factory=new Function('api','"use strict";\n'+row.pack.source+'\n');exported=await factory(apiFor(row.pack));if(!plain(exported))fail('NATIVE_PLUGIN_EXPORT','程序包必须返回一个普通对象');active.get(id).instance=exported;if(exported.activate)await exported.activate();}
   catch(error){await deactivate(id);fail('NATIVE_PLUGIN_ACTIVATION','程序包 '+id+' 启用失败：'+error.message);}
  }
 }
 async function mount(reference,context){
  const match=/^native:([a-zA-Z0-9_.-]+):([a-zA-Z0-9_-]+)$/u.exec(String(reference??''));if(!match)fail('NATIVE_PLUGIN_PANEL_REFERENCE','受信面板引用格式无效');const row=[...registrations.values()].find(item=>item.packageId===match[1]&&item.kind==='panel'&&item.id===match[2]);if(!row||!active.has(row.packageId))fail('NATIVE_PLUGIN_AUTHORIZATION','受信面板程序包未启用或授权已失效');const value=await row.run(context);if(!active.has(row.packageId)||!registrations.has(row.key)){if(typeof value==='function')await value();fail('NATIVE_PLUGIN_PANEL_STALE','受信面板在挂载期间已停用');}let disposed=false;const dispose=async()=>{if(disposed)return;disposed=true;row.mounts.delete(dispose);if(typeof value==='function')await value();};row.mounts.add(dispose);context?.signal?.addEventListener?.('abort',()=>{void dispose();},{once:true});return dispose;
 }
 return {reconcile,register,mount,active:()=>[...active.keys()],registrations:(id=null)=>[...registrations.values()].filter(row=>!id||row.packageId===id).map(row=>({key:row.key,packageId:row.packageId,kind:row.kind,id:row.id,title:row.title})),invoke:async(key,input)=>{const row=registrations.get(key);if(!row||!active.has(row.packageId))fail('NATIVE_PLUGIN_REGISTRATION','注册能力不存在或程序包已停用');return row.run(input);},deactivate,dispose:async()=>{for(const id of [...active.keys()].reverse())await deactivate(id);}};
}

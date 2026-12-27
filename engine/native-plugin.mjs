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
 text(m.host_range,"宿主范围");if(m.host_range!=='*'&&m.host_range!==hostVersion&&!m.host_range.split(',').map(x=>x.trim()).includes(hostVersion))fail('NATIVE_PLUGIN_HOST','程序包不支持当前宿主版本');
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
const programCodes=new Set(['OK',...['FORMAT','HOST','ID','VERSION','JSON','SIZE','PERMISSION','DEPENDENCY','CAPABILITY','INTEGRITY','PACKAGE_DUPLICATE','AUTHORIZATION','ACTIVATION','DISPOSAL','REGISTRATION','PANEL_STALE'].map(code=>'NATIVE_PLUGIN_'+code)]);
export function safeProgramSummary(input={}){
 const count=key=>Number.isSafeInteger(input[key])&&input[key]>=0?input[key]:0;
 return {stage:['idle','checking','ready','blocked','failed'].includes(input.stage)?input.stage:'idle',
  code:programCodes.has(input.code)?input.code:'NATIVE_PLUGIN_INVALID',active:count('active'),
  blocked:count('blocked'),registrations:count('registrations'),mounts:count('mounts')};
}
// A service boundary for trusted code running in the host realm. Every handle
// belongs to one activation, even on an immediate reinstall with the same ID.
export function createNativePluginHost({hostVersion='0.0.0',capabilities={}}={}){
 const active=new Map(),registrations=new Map();
 let sequence=0,status={stage:'idle',code:'OK',blocked:0};
 const live=session=>active.get(session.id)===session;
 const visible=entry=>entry?.owner.ready&&live(entry.owner)&&registrations.get(entry.key)===entry;
 const activeIds=()=>[...active.keys()].filter(id=>active.get(id).ready);
 const entries=()=>[...registrations.values()].filter(visible);
 function report(){
  const rows=entries();
  return safeProgramSummary({...status,active:activeIds().length,registrations:rows.length,mounts:rows.reduce((n,r)=>n+r.mounts.size,0)});
 }
 function check(pack){
  for(const permission of pack.permissions)if(typeof capabilities[permission]!=='function')
   fail('NATIVE_PLUGIN_CAPABILITY','宿主未提供已声明权限对应的服务：'+permission);
 }
 function apiFor(pack,session){
  const api={id:session.id,version:pack.manifest.version};
  const guard=()=>{if(!live(session))fail('NATIVE_PLUGIN_AUTHORIZATION','程序包已停用或授权已失效');};
  check(pack);
  for(const permission of pack.permissions){
   const service=capabilities[permission](pack,guard);
   if(!plain(service))fail('NATIVE_PLUGIN_CAPABILITY','权限服务必须返回普通对象：'+permission);
   for(const [key,value] of Object.entries(service)){
    if(Object.hasOwn(api,key))fail('NATIVE_PLUGIN_CAPABILITY','权限服务方法冲突：'+key);
    api[key]=typeof value!=='function'?value:(...args)=>{
     // Only synchronous UI teardown notifications may outlive the grant.
     if(session.cleaning&&permission==='host.ui'&&key==='notify')return value(...args);
     guard();const result=value(...args);
     return result?.then?Promise.resolve(result).then(output=>{guard();return output;}):result;
    };
   }
  }
  return Object.freeze(api);
 }
 function cleanup(owner,callback){
  owner.cleaning=true;
  try{return callback();}finally{owner.cleaning=false;}
 }
 async function finish(jobs){
  let failed=false;
  for(const job of jobs)try{await job();}catch{failed=true;}
  if(failed){status={...status,stage:'failed',code:'NATIVE_PLUGIN_DISPOSAL'};fail(status.code,'程序包停用时部分清理操作失败');}
 }
 function detach(entry){
  if(registrations.get(entry.key)!==entry)return [];
  registrations.delete(entry.key);
  return [...entry.mounts,()=>cleanup(entry.owner,()=>entry.dispose?.())];
 }
 function register(id,kind,descriptor){
  const owner=active.get(id);
  if(!owner?.ui)fail('NATIVE_PLUGIN_REGISTRATION','只有已获界面权限的程序包可以注册能力');
  if(!plain(descriptor)||!/^[a-zA-Z0-9_-]+$/.test(descriptor.id??'')||typeof descriptor.title!=='string'||!descriptor.title.trim()||!['tool','panel'].includes(kind)||typeof descriptor.run!=='function')fail('NATIVE_PLUGIN_REGISTRATION','工具或面板注册描述无效');
  const key=id+':'+kind+':'+descriptor.id;
  if(registrations.has(key))fail('NATIVE_PLUGIN_REGISTRATION','同一程序包的注册 ID 重复');
  const entry={...descriptor,owner,packageId:id,kind,key,mounts:new Set()};
  registrations.set(key,entry);
  return ()=>{void finish(detach(entry)).catch(()=>{});};
 }
 function retire(ids){
  // Active is insertion ordered, with providers inserted before consumers.
  const jobs=[];
  for(const session of active.values())if(session.dependencies.some(dep=>ids.has(dep)))ids.add(session.id);
  for(const session of [...active.values()].reverse()){
   if(!ids.has(session.id))continue;
   active.delete(session.id);
   for(const entry of registrations.values())if(entry.owner===session)jobs.push(...detach(entry));
   for(const method of ['deactivate','dispose'])jobs.push(()=>cleanup(session,()=>session.instance?.[method]?.()));
  }
  return finish(jobs);
 }
 async function activate(row,token){
  const {pack,preflight}=row,{id,dependencies}=pack.manifest;
  const session={id,dependencies,ui:pack.permissions.includes('host.ui'),identity:row.identity,ready:false};
  active.set(id,session);
  try{
   const api=apiFor(preflight.pack,session);
   const factory=new Function('api','"use strict";\n'+pack.source+'\n');
   const instance=await factory(api);
   if(!plain(instance))fail('NATIVE_PLUGIN_EXPORT','程序包必须返回一个普通对象');
   if(!live(session)){await cleanup(session,()=>instance.dispose?.());return;}
   session.instance=instance;
   if(token===sequence&&instance.activate)await instance.activate();
   if(token===sequence&&live(session))session.ready=true;
   else if(live(session))await retire(new Set([id]));
  }catch(error){
   if(live(session))await retire(new Set([id]));
   if(token!==sequence)return;
   if(error?.code==='NATIVE_PLUGIN_CAPABILITY')throw error;
   fail('NATIVE_PLUGIN_ACTIVATION','程序包 '+id+' 启用失败：'+error.message);
  }
 }
 async function reconcile(input=[]){
  const token=++sequence,desired=new Map(),ordered=[],visiting=new Set(),eligible=new Set(),blocked=new Set();
  status={stage:'checking',code:'OK',blocked:0};
  try{
   for(const row of input.filter(row=>row.kind==='native')){
    const preflight=await preflightNativePlugin(row.pack,{hostVersion});
    if(token!==sequence)return;
    if(row.sourceDigest!=null&&row.sourceDigest!==preflight.sourceDigest||row.permissionDigest!=null&&row.permissionDigest!==preflight.permissionDigest)fail('NATIVE_PLUGIN_INTEGRITY','程序包来源或权限摘要与 Matrix 登记不一致');
    const {pack}=preflight,{id}=pack.manifest;
    if(desired.has(id))fail('NATIVE_PLUGIN_PACKAGE_DUPLICATE','程序包 ID 重复：'+id);
    const identity=stable([pack.manifest,preflight.sourceDigest,preflight.permissionDigest]);
    desired.set(id,{...row,pack,identity,preflight});
   }
   let issue=null;
   function visit(row){
    const {id,dependencies}=row.pack.manifest;
    if(eligible.has(id))return true;
    if(blocked.has(id)||row.enabled!==true)return false;
    if(visiting.has(id))fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖存在循环');
    if(!authorizationMatches(row,row.preflight)){blocked.add(id);return false;}
    check(row.pack);
    visiting.add(id);
    for(const dependency of dependencies){
     const target=desired.get(dependency);
     if(!target)fail('NATIVE_PLUGIN_DEPENDENCY','程序包依赖未安装：'+dependency);
     if(!visit(target)){blocked.add(id);return false;}
    }
    eligible.add(id);ordered.push(row);return true;
   }
   for(const [id,row] of desired){
    try{visit(row);}catch(error){issue??=error;blocked.add(id);}
    finally{visiting.clear();}
   }
   const obsolete=new Set();
   for(const [id,previous] of active)if(!eligible.has(id)||!previous.ready||previous.identity!==desired.get(id).identity)obsolete.add(id);
   await retire(obsolete);
   for(const row of ordered){
    if(token!==sequence)return;
    const {id,dependencies}=row.pack.manifest;
    if(active.has(id))continue;
    if(dependencies.some(dep=>!active.get(dep)?.ready)){blocked.add(id);continue;}
    try{await activate(row,token);}catch(error){issue??=error;blocked.add(id);}
   }
   if(token!==sequence)return;
   status={stage:blocked.size?'blocked':'ready',code:blocked.size?'NATIVE_PLUGIN_AUTHORIZATION':'OK',blocked:blocked.size};
   if(issue)throw issue;
  }catch(error){
   if(token!==sequence)return;
   status={stage:'failed',code:error.code,blocked:blocked.size};throw error;
  }
 }
 async function attach(entry,input,worldline,signal){
  const controller=new AbortController(),subscriptions=new Set();
  let release,closed=false;
  const guard=()=>{if(closed||signal?.aborted||!visible(entry))fail('NATIVE_PLUGIN_PANEL_STALE','受信面板已关闭或停用');};
  const abort=()=>{void dispose().catch(()=>{status={...status,stage:'failed',code:'NATIVE_PLUGIN_DISPOSAL'};});};
  function dispose(){
   if(closed)return;
   closed=true;entry.mounts.delete(dispose);signal?.removeEventListener?.('abort',abort);
   controller.abort();
   const jobs=[...subscriptions];subscriptions.clear();
   if(typeof release==='function')jobs.push(()=>cleanup(entry.owner,release));
   return finish(jobs);
  }
  guard();
  const context=worldline?{...input,signal:controller.signal}:input;
  if(worldline){
   if(input?.getState)context.getState=()=>{guard();return input.getState();};
   if(input?.subscribe)context.subscribe=listener=>{
    guard();const off=input.subscribe((...args)=>{if(!closed&&visible(entry))listener(...args);});
    subscriptions.add(off);return ()=>{if(subscriptions.delete(off))off();};
   };
   if(input?.actions)context.actions=Object.fromEntries(Object.entries(input.actions).map(([key,fn])=>[key,async(...args)=>{guard();const value=await fn(...args);guard();return value;}]));
  }
  entry.mounts.add(dispose);signal?.addEventListener?.('abort',abort,{once:true});
  try{
   release=await entry.run(context);
   if(closed&&typeof release==='function')await cleanup(entry.owner,release);
   guard();
   if(!worldline&&typeof release!=='function'){dispose();return release;}
   return dispose;
  }catch(error){await dispose();throw error;}
 }
 async function mount(reference,context){
  const match=/^native:([a-zA-Z0-9_.-]+):([a-zA-Z0-9_-]+)$/u.exec(String(reference??''));
  if(!match)fail('NATIVE_PLUGIN_PANEL_REFERENCE','受信面板引用格式无效');
  const entry=registrations.get(match[1]+':panel:'+match[2]);
  if(!visible(entry))fail('NATIVE_PLUGIN_AUTHORIZATION','受信面板程序包未启用或授权已失效');
  return attach(entry,context,true,context?.signal);
 }
 async function invoke(key,input,signal){
  const entry=registrations.get(key);
  if(!visible(entry))fail('NATIVE_PLUGIN_REGISTRATION','注册能力不存在或程序包已停用');
  if(entry.kind==='panel')return attach(entry,input,false,signal);
  const result=await entry.run(input);
  if(!visible(entry))fail('NATIVE_PLUGIN_AUTHORIZATION','程序包授权已失效');
  return result;
 }
 return {reconcile,register,mount,invoke,report,check,active:activeIds,
  registrations:(id=null)=>entries().filter(row=>!id||row.packageId===id).map(({key,packageId,kind,id,title})=>({key,packageId,kind,id,title})),
  deactivate(id){sequence++;return retire(new Set([id]));},
  async dispose(){sequence++;status={stage:'idle',code:'OK',blocked:0};await retire(new Set(active.keys()));}};
}

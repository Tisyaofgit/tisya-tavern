import {clone,fail} from './common.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
// A synchronous batch keeps existing registry identities and subscriptions.
// Definitions are frozen. Only indexes touched by the batch need a shallow copy.
const batches=new WeakMap();
export function batchWorldlineRegistries(registries,apply,preview=false){
 const edits=[];
 try{
  for(const registry of registries){
   const begin=batches.get(registry);
   check(begin,'WORLDLINE_REGISTRY','注册表不支持批量装配');
   edits.push(begin());
  }
  const result=apply();
  check(!result?.then,'WORLDLINE_REGISTRY','装配检查必须同步完成');
  if(preview){for(const e of edits)e.cancel();}
  else{
   for(const e of edits)e.finish();
   for(const e of edits)e.changed();
  }
  return result;
 }catch(error){for(const e of edits)e.cancel();throw error;}
}
export function createWorldlineRegistry(kind,{validate=value=>value,copy=clone}={}){
 let rows=new Map(),batch=null;
 const listeners=new Set();
 const notify=()=>{if(!batch)for(const refresh of listeners)refresh();};
 const write=()=>{if(batch&&rows===batch.before)rows=new Map(rows);return rows;};
 const registry=Object.freeze({
  kind,
  register(id,definition){
   check(typeof id==='string'&&/^[a-zA-Z0-9_.:\/-]+$/u.test(id),'REGISTRY_ID',kind+' ID 无效');check(!rows.has(id),'REGISTRY_DUPLICATE',kind+' ID 重复');
   const value=validate(copy(definition??{}),id);write().set(id,Object.freeze(value));notify();return value;
  },
  unregister(id){if(rows.has(id)&&write().delete(id))notify();},
  subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);},
  get(id){const row=rows.get(id);return row?copy(row):null;},
  has:id=>rows.has(id),
  list(){return [...rows.entries()].map(([id,value])=>Object.freeze({...copy(value),id}));},
  clear(){write().clear();notify();},
  count:()=>rows.size
 });
 batches.set(registry,()=>{
  check(!batch,'WORLDLINE_REGISTRY','注册表正在装配');
  const before=rows;batch={before};
  return {cancel(){rows=before;batch=null;},finish(){batch=null;},changed(){if(rows!==before)notify();}};
 });
 return registry;
}

const block=(slot,attributes=[])=>({slot,attributes,default:false});
export const BUILTIN_BLOCKS=Object.freeze({
 body:block('body'),dialogue:block('body',['role','emotion','title','effects']),heart:block('anchor',['role','emotion','title','effects']),translation:block('body',['role','emotion','title','effects']),task:block('task',['title']),status:block('status',['title','effects']),cg:block('extra',['title','effects','media']),actions:block('actions')
});
export function createBlockRegistry(){
 const registry=createWorldlineRegistry('block',{validate:(value,id)=>{
  check(Object.keys(value).every(key=>['slot','attributes','default','extends'].includes(key)),'BLOCK_DEFINITION','区块包含未登记属性');
  check(['body','anchor','task','status','extra','actions'].includes(value.slot),'BLOCK_SLOT','区块槽位未登记');
  check(Array.isArray(value.attributes)&&value.attributes.every(x=>['role','title','emotion','effects','media'].includes(x)),'BLOCK_ATTRIBUTES','区块属性未登记');
  if(value.extends)check(value.extends!==id,'BLOCK_EXTENDS','区块不能继承自身');
  return value;
 }});
 for(const [id,value]of Object.entries(BUILTIN_BLOCKS))registry.register(id,{...value,attributes:[...value.attributes],default:id==='body'});
 return registry;
}

export const BUILTIN_MEDIA_USES=Object.freeze({avatar:'头像',portrait:'立绘',expression:'表情',cg:'条件CG',sticker:'通用表情',background:'背景',music:'音乐',ambience:'环境音',sfx:'音效',voice:'角色特殊语音',video:'视频'});
export function createMediaUseRegistry(){
 return createWorldlineRegistry('tisya-media-use',{validate:value=>{
  check(typeof value.label==='string'&&value.label.trim(),'MEDIA_USE_DEFINITION','媒体用途缺少名称');
  check(['character','scene','world','global'].includes(value.target),'MEDIA_USE_TARGET','媒体用途目标未登记');
  check(['image','audio','video','any'].includes(value.media),'MEDIA_USE_MEDIA','媒体用途文件类型未登记');
  check(['body','anchor','extra','tisya-world-drawer','fullscreen','audio'].includes(value.renderer),'MEDIA_USE_RENDERER','媒体用途渲染器未登记');
  return value;
 }});
}
export function registerBuiltinMediaUses(registry){
 for(const [id,label]of Object.entries(BUILTIN_MEDIA_USES))if(!registry.has(id))registry.register(id,{label,target:id==='sticker'||['background','music','ambience','sfx'].includes(id)?'world':'character',media:['music','ambience','sfx','voice'].includes(id)?'audio':id==='video'?'video':'image',renderer:['music','ambience','sfx','voice'].includes(id)?'audio':id==='background'?'fullscreen':id==='cg'?'extra':'body'});
 return registry;
}

export function createPanelRendererRegistry(){
 return createWorldlineRegistry('tisya-panel-renderer',{copy:value=>({...value}),validate:value=>{
  check(typeof value.mount==='function','PANEL_RENDERER','面板渲染器必须提供 mount 函数');
  check(value.code===undefined||typeof value.code==='string','PANEL_RENDERER_CODE','前端代码摘要无效');
  return value;
 }});
}

export function createPanelDefinitionRegistry(){
 return createWorldlineRegistry('panel',{validate:value=>{
  check(value.target&&typeof value.target==='object'&&!Array.isArray(value.target),'PANEL_TARGET','面板缺少读取目标');
  check(typeof value.renderer==='string'&&value.renderer,'PANEL_RENDERER_REF','面板缺少渲染器引用');
  check(['tisya-world-drawer','journey','inline','popup','barrage'].includes(value.slot),'PANEL_SLOT','面板挂载位未登记');
  return value;
 }});
}

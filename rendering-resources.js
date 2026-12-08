import {EMOTIONS} from './emotion-catalog.js';

export const RESOURCE_SLOTS=Object.freeze({anchor:'心声',body:'正文',extra:'附加面板'});
export const BOUND_MEDIA_CSS='.tisya-bound-media{box-sizing:border-box;display:block;width:min(100%,42rem);margin:.8em auto;aspect-ratio:var(--tisya-media-ratio,auto);overflow:hidden}.tisya-bound-media[data-media-use=sticker]{display:inline-block;width:auto;max-width:min(100%,12rem);margin:0 .2em;vertical-align:middle;overflow:visible}.tisya-bound-media>img{display:block;width:100%;height:100%;max-width:100%;object-fit:contain}.tisya-bound-media[data-media-use=sticker]>img{width:auto;height:auto;max-height:12rem}';
export const BUILTIN_RESOURCES=Object.freeze(EMOTIONS.map(e=>Object.freeze({id:'emotion.'+e.name,name:e.name,kind:'emotion',slot:'anchor',url:e.url,assetId:e.id})));
let current=[...BUILTIN_RESOURCES],boundMedia=null;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderingResources(additional=[]){
 const result=[...BUILTIN_RESOURCES],seen=new Set(result.map(r=>r.id));
 for(const item of additional){
  const r={...item};
  if(typeof r.id!=='string'||!r.id||/[\s{},，|<>]/u.test(r.id)||seen.has(r.id))throw Error('资源参数重复或格式无效：'+r.id);
  if(!['emotion','image','audio','video'].includes(r.kind)||!Object.hasOwn(RESOURCE_SLOTS,r.slot)||!r.name?.trim())throw Error('资源类型、槽位或含义未填写：'+r.id);
  if((r.kind==='emotion')!==(r.slot==='anchor'))throw Error('心声槽对应表情资源：'+r.id);
  if(typeof r.url!=='string'||!r.url.trim())throw Error('资源地址未填写：'+r.id);
  const url=new URL(r.url,import.meta.url);if(!['https:','http:','file:','tauri:','asset:'].includes(url.protocol))throw Error('资源地址不可用：'+r.id);
  r.url=url.href;seen.add(r.id);result.push(r);
 }
 return result;
}
export const configureRenderingResources=additional=>{current=renderingResources(additional);return current;};
// The chat atlas is the sole owner of bound-object selection and CG conditions.
// This adapter only lets the established @rendering pipeline consume that API.
export function configureRenderingMedia(atlas=null){boundMedia=atlas&&typeof atlas.rendering==='function'?atlas:null;return boundMedia;}
export const getRenderingResources=()=>current.map(r=>({...r}));
export function renderingIds(value){
 const match=/^@rendering\{([^{}]*)\}$/u.exec(String(value).trim());
 if(!match)return null;
 const ids=match[1].split(/[,，]/u).map(s=>s.trim());
 if(!ids.length||ids.some(id=>!id))throw Error('资源参数为空');
 return ids;
}
export function resolveRendering(value,slot,resources=current){
 const ids=renderingIds(value);if(!ids)throw Error('资源格式应为 @rendering{参数ID}');
 return ids.map(id=>{
  const registered=resources.find(r=>r.id===id);if(registered){if(registered.slot!==slot)throw Error('资源参数未登记于'+RESOURCE_SLOTS[slot]+'：'+id);return registered;}
  if(boundMedia)return boundMedia.rendering(id,slot);
  throw Error('资源参数未登记于'+RESOURCE_SLOTS[slot]+'：'+id);
 });
}
export function resolveBoundHeart(name){
 if(!boundMedia||typeof name!=='string'||!name.trim()||renderingIds(name))return null;
 return boundMedia.rendering(name.trim(),'anchor');
}
export function resourcePromptSlots(additional=[]){
 const resources=renderingResources(additional),groups=new Map(),add=(slot,id)=>{if(!groups.has(slot))groups.set(slot,[]);if(!groups.get(slot).includes(id))groups.get(slot).push(id);};
 for(const row of resources)add(row.slot==='anchor'?'tisya.mood':row.id+'.'+row.slot,row.id);
 for(const row of boundMedia?.catalog?.()??[])add(row.slot==='anchor'?'tisya.mood':row.object+'.'+row.slot,row.id);
 const lines=[...groups].map(([slot,ids])=>slot+'：{'+ids.join('，')+'}');
 return {tisya_selected_resources:lines.join('\n')};
}
export const RENDERING_CONTRACT='[MULTIMEDIA]\n@rendering{ID[,ID…]} := 调用已登记的多媒体资源，参数逐字使用下列ID，不原创、翻译或改写。心声表情单选；正文与附加面板可按场面需要调用。';
export function projectRendering(text,slot,resources=current){
 return String(text??'').replace(/@rendering\{[^{}]*\}/gu,raw=>{
  try{return resolveRendering(raw,slot,resources).map(r=>{
   const location=new URL(r.url),moduleLocation=new URL(import.meta.url);
   const local=['tauri:','asset:'].includes(location.protocol)&&location.protocol===moduleLocation.protocol&&location.host===moduleLocation.host;
   const url=escape(local?location.pathname+location.search+location.hash:r.url),name=escape(r.name);
   if(r.kind==='image'){
    if(r.frame){
     const ratio=escape(r.frame.aspectRatio??'auto'),use=escape(r.use??'portrait'),tag=r.use==='sticker'?'span':'figure';
     return '<'+tag+' class="tisya-bound-media" data-media-use="'+use+'" data-media-id="'+escape(r.id)+'" style="--tisya-media-ratio:'+ratio+'"><img src="'+url+'" alt="'+name+'" loading="lazy" /></'+tag+'>';
    }
    return '<img data-media-id="'+escape(r.id)+'" src="'+url+'" alt="'+name+'" />';
   }
   if(r.kind==='audio'||r.kind==='video')return '<'+r.kind+' controls="controls" src="'+url+'" aria-label="'+name+'"></'+r.kind+'>';
   throw Error('此槽位不支持该资源');
  }).join('');}catch(e){return '<span class="tisya-resource-error" role="status">'+escape(e.message)+'</span>';}
 });
}

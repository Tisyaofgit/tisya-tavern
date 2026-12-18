import {SOURCE_PACK_ENTRY} from './extension-source-defaults.mjs';
import {clone,digest,fail} from './common.mjs';
import {parseWorldlinePack,worldlinePackAsWorkshop,WORLDLINE_PACK_FORMAT} from './worldline-package.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const marked=entry=>entry?.extensions?.tisyaWorldlinePack===true||entry?.extensions?.tisya_worldline_pack===true||/^【世界整合包】/u.test(String(entry?.comment??entry?.name??''));
const yamlPack=entry=>typeof entry?.content==='string'&&new RegExp('^\\s*format\\s*:\\s*["\']?'+WORLDLINE_PACK_FORMAT.replace('/','\\/')+'["\']?\\s*$','mu').test(entry.content);
async function readBook(name,{getContext,getHelper}){
 const context=getContext(),helper=getHelper();let rows;
 if(typeof context.loadWorldInfo==='function'){const book=await context.loadWorldInfo(name);check(book?.entries&&typeof book.entries==='object','WORLDLINE_WORLDBOOK_READ','世界书读取失败');rows=Object.values(book.entries);}
 else{check(typeof helper?.getWorldbook==='function','WORLDLINE_WORLDBOOK_API','宿主缺少世界书读取接口');rows=await helper.getWorldbook(name);}
 check(Array.isArray(rows)&&rows.length<=10000,'WORLDLINE_WORLDBOOK_READ','世界书条目格式或数量无效');return rows;
}
export async function listWorldlineBooks({getContext,getHelper=()=>globalThis.TavernHelper}={}){
 check(typeof getContext==='function','WORLDLINE_WORLDBOOK_API','世界书列表缺少宿主上下文');
 const context=getContext(),helper=getHelper();
 const names=typeof context.getWorldInfoNames==='function'?await context.getWorldInfoNames():
  typeof helper?.getWorldbookNames==='function'?await helper.getWorldbookNames():null;
 check(Array.isArray(names),'WORLDLINE_WORLDBOOK_LIST','未能取得世界书列表');
 return [...new Set(names.filter(n=>typeof n==='string'&&n))];
}
export async function scanWorldlineWorldbooks({getContext,getHelper=()=>globalThis.TavernHelper,names=null,maxBooks=100,acceptEntry=null}={}){
 check(typeof getContext==='function','WORLDLINE_WORLDBOOK_API','世界书扫描缺少宿主上下文');
 const bookNames=names??await listWorldlineBooks({getContext,getHelper});
 check(Array.isArray(bookNames)&&bookNames.length<=maxBooks,'WORLDLINE_WORLDBOOK_LIST','世界书列表无效或超过扫描上限');const candidates=[],seen=new Map();
 for(const name of [...new Set(bookNames.filter(row=>typeof row==='string'&&row))]){
  const entries=await readBook(name,{getContext,getHelper});
  for(const entry of entries){if(!marked(entry)&&!yamlPack(entry))continue;if(acceptEntry&&!acceptEntry(entry))continue;check(typeof entry.content==='string','WORLDLINE_WORLDBOOK_ENTRY','世界包条目正文无效');const pack=parseWorldlinePack(entry.content),key=pack.id+'@'+pack.version,sourceDigest=digest(pack),previous=seen.get(key);if(previous){check(previous.sourceDigest===sourceDigest,'WORLDLINE_WORLDBOOK_DUPLICATE','同版本世界包在不同世界书条目中内容不一致');continue;}const candidate={book:name,uid:String(entry.uid??entry.id??''),pack,sourceDigest};seen.set(key,candidate);candidates.push(candidate);}
 }
 return candidates.map(row=>({...row,pack:clone(row.pack)}));
}
export async function stageWorldlineWorldbooks(service,options={}){
 check(service&&typeof service.stage==='function','WORLDLINE_WORLDBOOK_SERVICE','世界书导入缺少创意工坊服务');
 // The installed source catalog has its own importer.
 const candidates=await scanWorldlineWorldbooks({...options,acceptEntry:entry=>
  entry?.extensions?.tisyaBuiltin?.entryId!==SOURCE_PACK_ENTRY&&(!options.acceptEntry||options.acceptEntry(entry))}),staged=[];
 for(const candidate of candidates){const result=await service.stage(worldlinePackAsWorkshop(candidate.pack),options.scope??'story');staged.push({packageId:candidate.pack.id,version:candidate.pack.version,differences:result.differences});}
 return {count:staged.length,staged};
}

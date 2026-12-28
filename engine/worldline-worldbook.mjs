import {SOURCE_PACK_ENTRY} from './extension-source-defaults.mjs';
import {mergeWorldlineBundle,splitWorldlineBundle} from './worldline-bundle.mjs';
import {digest,fail} from './common.mjs';
import {parseWorldlinePack,worldlinePackAsWorkshop,WORLDLINE_PACK_FORMAT} from './worldline-package.mjs';

const check=(value,code,message)=>{if(!value)fail(code,message);};
const marked=entry=>entry?.extensions?.tisyaWorldlinePack===true||entry?.extensions?.tisya_worldline_pack===true||/^【世界整合包】/u.test(String(entry?.comment??entry?.name??''));
const yamlPack=entry=>typeof entry?.content==='string'&&new RegExp('^\\s*format\\s*:\\s*["\']?'+WORLDLINE_PACK_FORMAT.replace('/','\\/')+'["\']?\\s*$','mu').test(entry.content);
const chapter='【创世定稿】',moduleLabel='【世界分条】';
const stats={exported:0,pages:0,assembled:0,blocked:0,reused:0};
export const worldbookTransferReport=()=>({...stats});
const disabled=(uid,comment,content,extensions={})=>({uid,displayIndex:uid,key:[],keysecondary:[],comment,
 content,constant:false,selective:true,disable:true,order:100,position:0,preventRecursion:true,excludeRecursion:true,extensions});

// Only explicitly checked, approved text crosses this boundary. No manuscript,
// private title, history or source record is carried in the native metadata.
export function manuscriptWorldbook(pages){
 check(Array.isArray(pages)&&pages.length>0&&pages.length<=10000,'WORLDLINE_BOOK_SELECTION','请勾选要公开的定稿栏');
 const entries={};
 for(const [uid,{label,text}] of pages.entries()){
  check(typeof label==='string'&&label.trim()&&typeof text==='string'&&text.trim(),'WORLDLINE_BOOK_SELECTION','请核对公开标题和正文');
  entries[uid]=disabled(uid,chapter+label,text,{tisyaManuscript:true});
 }
 stats.exported++;stats.pages+=pages.length;return {entries};
}
const prefix='# '+WORLDLINE_PACK_FORMAT+' ';
const isModule=entry=>entry?.content?.startsWith?.(prefix)||String(entry?.comment??entry?.name??'').startsWith(moduleLabel);
export function worldlineAsBook(input){
 const raw=worldlinePackAsWorkshop(input).entries.world,pack=parseWorldlinePack(raw);
 check(!pack.entries?.extension_sources,'WORLDLINE_BOOK_SOURCES','扩展来源请在来源设置中导出，保留来源权限');
 const files=splitWorldlineBundle(raw),names=Object.keys(files);
 check(names.length<=10000,'WORLDLINE_WORLDBOOK_READ','超过单本一万条的宿主上限，请用源包导出');
 const owner=pack.id+'@'+pack.version,hash=digest(files),entries={};
 names.forEach((path,uid)=>{
  const header=prefix+[owner,path,names.length,hash].join(' ');
  entries[uid]=disabled(uid,moduleLabel+owner+' / '+path,header+'\n'+files[path]);
 });
 stats.exported++;stats.pages+=names.length;return {entries};
}
function assemble(entries,acceptEntry){
 const groups=new Map(),out=[];
 for(const row of entries){
  if(row?.extensions?.tisyaManuscript===true||String(row?.comment??row?.name??'').startsWith(chapter))continue;
  if(acceptEntry&&!acceptEntry(row))continue;
  if(!isModule(row)){
   if(!marked(row)&&!yamlPack(row))continue;
   check(typeof row.content==='string','WORLDLINE_WORLDBOOK_ENTRY','世界包条目正文无效');
   out.push({entry:row,pack:parseWorldlinePack(row.content)});continue;
  }
  check((row.disable===true||row.enabled===false)&&row.disable!==false&&row.enabled!==true,'WORLDLINE_BOOK_ACTIVE','世界包分条请保持停用，避免进入正文');
  const content=String(row.content??'').replace(/\r\n/g,'\n'),at=content.indexOf('\n');
  const [owner,path,total,hash,...rest]=content.slice(prefix.length,at).split(' ');
  check(content.startsWith(prefix)&&at>0&&!rest.length&&owner&&/^(?:manifest|[a-z_]+\/[0-9]{5})\.yaml$/.test(path)&&/^[1-9]\d{0,4}$/.test(total)&&Number(total)<=10000&&/^[a-f0-9]{64}$/.test(hash),
   'WORLDLINE_BOOK_PAGE','世界包分条的归属或路径无效，请重新导出');
  const group=groups.get(owner)??{files:{},hash,total};groups.set(owner,group);
  check(group.hash===hash&&group.total===total&&!Object.hasOwn(group.files,path),'WORLDLINE_BOOK_COLLISION','同一世界包混入了重复页或其他版本');
  group.files[path]=content.slice(at+1);
  if(path==='manifest.yaml')group.entry=row;
 }
 for(const [owner,{entry,files,total,hash}]of groups){
  check(entry&&Object.keys(files).length===Number(total),'WORLDLINE_BOOK_INCOMPLETE','本书内的世界包分条不全，请找回原文件');
  check(digest(files)===hash,'WORLDLINE_BOOK_CHANGED','分条内容已更改，请从同一版本重新导出');
  const raw=mergeWorldlineBundle(files),pack=parseWorldlinePack(raw);
  check(owner===pack.id+'@'+pack.version,'WORLDLINE_BOOK_OWNER','分条与清单归属不一致');
  out.push({entry,pack,raw});stats.assembled++;
 }
 return out;
}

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
  let rows;
  try{rows=assemble(entries,acceptEntry);}catch(error){stats.blocked++;throw error;}
  for(const {entry,pack,raw} of rows){
   const key=pack.id+'@'+pack.version,sourceDigest=digest(pack),previous=seen.get(key);
   if(previous){
    check(previous.sourceDigest===sourceDigest,'WORLDLINE_WORLDBOOK_DUPLICATE','同版本世界包在不同世界书条目中内容不一致');
    continue;
   }
   const candidate={book:name,uid:String(entry.uid??entry.id??''),pack,sourceDigest,...(raw?{raw}:{})};
   seen.set(key,candidate);candidates.push(candidate);
  }
 }
 return candidates;
}
export async function stageWorldlineWorldbooks(service,options={}){
 check(service&&typeof service.stage==='function','WORLDLINE_WORLDBOOK_SERVICE','世界书导入缺少创意工坊服务');
 const c=options.getContext?.(),chat=c?.chatId,who=c?.characterId,group=c?.groupId,metadata=c?.chatMetadata;
 const guard=()=>{
  const now=options.getContext?.();
  check(now?.chatId===chat&&now?.characterId===who&&now?.groupId===group&&now?.chatMetadata===metadata&&options.current?.()!==false,
   'WORLDLINE_BOOK_STALE','扫描期间已切换故事，请在当前故事重新选择');
 };
 const candidates=await scanWorldlineWorldbooks({...options,acceptEntry:entry=>
  entry?.extensions?.tisyaBuiltin?.entryId!==SOURCE_PACK_ENTRY&&(!options.acceptEntry||options.acceptEntry(entry))});
 guard();
 if(!candidates.length)return {count:0,staged:[]};
 const scope=options.scope??'story',staged=[],seen=new Set(),installed=new Map();
 for(const row of service.list?.()??[]){
  if(row.scope!==scope)continue;
  for(const c of row.pack?.contributions??[])if(c.point==='worldline.pack'){
   const raw=row.pack.entries[c.data.pack_ref.slice(6)];
   if(raw?.id)installed.set(raw.id,raw);
  }
 }
 // Resolve all version conflicts before touching the workshop draft.
 const jobs=candidates.map(({pack,raw,sourceDigest})=>{
  check(!seen.has(pack.id),'WORLDLINE_WORLDBOOK_VERSION','发现同一世界包的多个版本，请只选择一个版本再导入');
  seen.add(pack.id);
  const prior=installed.get(pack.id);
  if(prior?.version===pack.version)check(digest(parseWorldlinePack(prior))===sourceDigest,
   'WORKSHOP_VERSION_CONTENT','同一世界包的当前版本已有不同内容，请先核对来源');
  const reused=prior?.version===pack.version;
  return {pack,reused,value:reused?null:worldlinePackAsWorkshop(raw??pack)};
 });
 for(const {pack,reused,value} of jobs){
  guard();
  const result=reused?{differences:[]}:await service.stage(value,scope);
  guard();if(reused)stats.reused++;
  staged.push({packageId:pack.id,version:pack.version,differences:result.differences,...(reused?{reused:true}:{})});
 }
 return {count:staged.length,staged};
}

import YAML from 'yaml';
import {clone,fail,stableId} from './common.mjs';
import {WORLDLINE_PACK_FORMAT,parseWorldlinePack} from './worldline-package.mjs';
import {scanWorldlineWorldbooks,listWorldlineBooks} from './worldline-worldbook.mjs';
import {createSource,normalizeSource,normalizePlan,views,sourceDetail,audienceField} from './extension-sources.mjs';
import {SOURCE_PACK_YAML} from './extension-source-defaults.mjs';

const fields={
 forum:['identity','style','voice','focus','layout','posts','replies','distribution','postMin','postMax','replyMin','replyMax','show','showReplies'],
 danmaku:['identity','style','voice','focus','layout','count','min','max','show'],
 theater:['direction','cast','timeline','length']
};
function portable(s){
 const out=Object.fromEntries(['view','name','about',...fields[s.view]].map(k=>[k,s[k]]));
 if(s.columns)out.columns=clone(s.columns);
 if(s.view==='theater'&&s.count!=null)out.count=s.count;
 if(s.realm)Object.assign(out,{realm:s.realm,members:[...s.members],[audienceField(s.view)]:sourceDetail(s)});
 return out;
}
const bad=()=>fail('SOURCE_BOOK_INVALID','请检查来源包的格式、编号、字段和数量。授权与启停只能在当前世界设置。');
const conflict=()=>fail('SOURCE_BOOK_CONFLICT','同一版本的来源内容冲突，请核对文件或更新版本号。');
function read(input){
 if(typeof input!=='string')return input;
 if(input.length>2000000)bad();
 try{
  const doc=YAML.parseDocument(input,{uniqueKeys:true});
  if(doc.errors.length||doc.warnings.length)bad();
  return doc.toJS({maxAliasCount:0});
 }catch{bad()}
}
// Sources are inert entries of the existing worldline pack. Never import world
// state, record links, active choices, grants, script or renderer bindings.
export function parseSourceBook(input){
 const pack=parseWorldlinePack(read(input)),rows=pack.entries.extension_sources;
 if(!Array.isArray(rows)||!rows.length||rows.length>1000)bad();
 const seen=new Set();
 const sources=rows.map(item=>{
  if(!item||!views.includes(item.view)||typeof item.id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(item.id)||
   !item.name||seen.has(item.id)||Object.keys(item).some(k=>!['id','view','name','about','realm','members','columns',...(item.view==='theater'?['count']:[]),...fields[item.view]].includes(k)))bad();
  seen.add(item.id);
  return normalizeSource(item.view,{...createSource(item.view),...item,id:stableId([pack.id,pack.version,item.id]),enabled:item.view!=='theater'});
 });
 return {id:pack.id,version:pack.version,name:pack.name,sources};
}
export function builtinSourceBook(){return parseSourceBook(SOURCE_PACK_YAML)}
// Native lorebooks use disable. TavernHelper returns enabled instead.
const disabledSource=entry=>!!entry&&(entry.disable===true||entry.enabled===false)&&
 entry.disable!==false&&entry.enabled!==true&&entry.extensions?.tisyaBuiltin?.retired!==true&&
 typeof entry.content==='string'&&/(?:^|[,{])\s*["']?extension_sources["']?\s*:/mu.test(entry.content);
export function readSourceFile(raw){
 const input=read(raw);
 if(input?.format||Array.isArray(input?.entries?.extension_sources))return [parseSourceBook(input)];
 const rows=Object.values(input?.entries??{}).filter(disabledSource);
 if(!rows.length)fail('SOURCE_BOOK_EMPTY','未找到来源包。世界书里的来源条目须为停用状态。');
 const books=new Map();
 for(const entry of rows){
  const book=parseSourceBook(entry.content),key=book.id+'@'+book.version;
  if(books.has(key)&&stableId(books.get(key))!==stableId(book))conflict();
  books.set(key,book);
 }
 return [...books.values()];
}
export function addSourceBook(draft,book){
 const next=clone(draft),seen=new Map(views.flatMap(view=>next[view].templates.map(s=>[s.id,s])));
 for(const s of book.sources){
  const old=seen.get(s.id);
  if(old){if(stableId(old)!==stableId(s))conflict();continue}
  next[s.view].templates.push(clone(s));seen.set(s.id,s);
 }
 for(const view of views)normalizePlan(view,next[view]);
 return next;
}
export function serializeSourceBook(draft){
 const rows=views.flatMap(v=>{
  const plan=normalizePlan(v,draft[v]);return [...plan.templates,...plan.sources].map(portable);
 });
 const unique=Array.from(new Map(rows.map(row=>[stableId(row),row])).values());
 if(!unique.length)bad();
 const pack={format:WORLDLINE_PACK_FORMAT,id:'sources.'+stableId(unique),version:'1.0.0',name:'扩展来源',entries:{
  extension_sources:unique.map((s,i)=>({id:'s'+(i+1),...s}))
 }};
 const yaml=YAML.stringify(pack,{lineWidth:0});parseSourceBook(yaml);return yaml;
}
export function asWorldbook(raw){
 const pack=parseSourceBook(raw);
 return {entries:{0:{uid:0,key:[],keysecondary:[],comment:'【世界整合包】'+pack.name,constant:false,selective:true,
  content:raw,disable:true,order:100,position:0,preventRecursion:true,excludeRecursion:true,extensions:{tisyaWorldlinePack:true}}}};
}
export async function scanSourceBooks(options){
 const rows=await scanWorldlineWorldbooks({...options,acceptEntry:disabledSource});
 return rows.filter(row=>row.pack.entries?.extension_sources).map(row=>({...parseSourceBook(row.pack),book:row.book}));
}

// Use the same book format when the host only exposes the native book gateway.
export function sourceBookPicker({getContext,getHelper=()=>globalThis.TavernHelper,nativeBooks}){
 const options={getHelper,getContext:()=>{
  const context=getContext(),helper=getHelper();
  if((typeof context.getWorldInfoNames==='function'||typeof helper?.getWorldbookNames==='function')&&
     (typeof context.loadWorldInfo==='function'||typeof helper?.getWorldbook==='function'))return context;
  return {getWorldInfoNames:()=>nativeBooks.sourceBookNames(),loadWorldInfo:name=>nativeBooks.readSourceBook(name)};
 }};
 return {listBooks:()=>listWorldlineBooks(options),scanBooks:names=>scanSourceBooks({...options,names})};
}

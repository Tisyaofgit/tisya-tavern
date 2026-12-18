import YAML from 'yaml';
import {clone,fail,stableId} from './common.mjs';
import {WORLDLINE_PACK_FORMAT,parseWorldlinePack} from './worldline-package.mjs';
import {scanWorldlineWorldbooks} from './worldline-worldbook.mjs';
import {createSource,normalizeSource,normalizePlan,views} from './extension-sources.mjs';

const fields={
 forum:['identity','style','voice','focus','layout','posts','replies','distribution','postMin','postMax','replyMin','replyMax','show','showReplies'],
 danmaku:['identity','style','voice','focus','layout','count','min','max','show'],
 theater:['direction','cast','timeline','length']
};
const portable=s=>Object.fromEntries(['view','name','about',...fields[s.view]].map(k=>[k,s[k]]));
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
   !item.name||seen.has(item.id)||Object.keys(item).some(k=>!['id','view','name','about',...fields[item.view]].includes(k)))bad();
  seen.add(item.id);
  return normalizeSource(item.view,{...createSource(item.view),...item,id:stableId([pack.id,pack.version,item.id]),enabled:item.view!=='theater'});
 });
 return {id:pack.id,version:pack.version,name:pack.name,sources};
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
 const rows=await scanWorldlineWorldbooks({...options,acceptEntry:entry=>/^\s*["']?extension_sources["']?\s*:/mu.test(entry.content)});
 return rows.filter(row=>row.pack.entries?.extension_sources).map(row=>({...parseSourceBook(row.pack),book:row.book}));
}

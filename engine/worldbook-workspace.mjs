import {digest,fail} from './common.mjs';
import {compileWorldbooks,preflightWorldbooks} from './worldbook-runtime.mjs';
import {isProgramEntry} from './worldbook-program.mjs';
import {planTableWrite,tablePage} from './worldbook-tables.mjs';
import {validMacroName} from './record-macros.mjs';

// Capture only public object coordinates, never caller-supplied fields or
// record selectors. Invalid requests cannot poison a neighbouring batch.
function objectSelection(requests){
 const invalid=()=>fail('BOOK_MODEL','请用世界书名称和已登记的对象宏申请资料。');
 if(!Array.isArray(requests)||requests.length>4096)invalid();
 const keys=[],unique=new Map();
 for(let i=0;i<requests.length;i++){
  const item=Object.getOwnPropertyDescriptor(requests,i)?.value;
  if(!item||Object.getPrototypeOf(item)!==Object.prototype||
     !Reflect.ownKeys(item).every(k=>k==='book'||k==='name'))invalid();
  const book=Object.getOwnPropertyDescriptor(item,'book')?.value;
  const name=Object.getOwnPropertyDescriptor(item,'name')?.value;
  if(typeof book!=='string'||!book.trim()||!validMacroName(name))invalid();
  const key=JSON.stringify([book,name]);
  keys.push(key);
  unique.set(key,{book,name});
 }
 return {keys,unique};
}

// The mount keeps a compiled plan, never a copy of the story database.
// Share concurrent source loads but recheck the actual native entries on
// reopen and before every write, even when the selection did not change.
export function createBookWorkspace({capture,select,load,definitions,projectObjects,write,settled,skin,onError}){
 let epoch=0,active=null,pending=null,lastSkin=null,latest=0,sourceRun=0,queued=null;
 const counts={reads:0,shared:0,reused:0,compiled:0,writes:0,rejected:0};
 let stage='empty',code='BOOK_DATA_EMPTY';
 const stale=()=>fail('BOOK_STALE','玩法书、故事或存档已经变化，请重新打开表单。');
 function paint(value){
  const mark=value?digest(value):null;
  if(lastSkin===mark)return;
  try{skin?.(value);lastSkin=mark;}catch(error){onError?.(error);}
 }
 function reset(){
  epoch++;latest++;sourceRun++;active=pending=queued=null;paint(null);
  stage='empty';code='BOOK_DATA_EMPTY';
 }
 function compile(books,defs){
  const stamp=digest([books.map(b=>[b.name,b.entries.filter(isProgramEntry)]),defs?.config??null,[...defs?.formats??[]]]);
  if(active?.stamp===stamp){counts.reused++;return active;}
  const program=compileWorldbooks(books,defs);
  counts.compiled++;
  return active={stamp,program};
 }
 function accept(program){
  latest++;
  paint(program?.skin??null);
 }
 function sources(visit,preview,fresh=false){
  if(!preview&&!fresh&&pending?.key===visit.key&&pending.valid()){
   counts.shared++;return pending.job;
  }
  const run=preview?null:++sourceRun;
  const ticket={key:visit.key,valid:visit.valid};
  let globalToken=null;
  ticket.job=Promise.all([load(visit.settings,preview),preview||visit.settings.story?.referenceBooks?.length?
   definitions(head=>{globalToken=head?.token??null;}):null]).then(([books,defs])=>{
   if(!visit.valid()||!preview&&run!==sourceRun)stale();
   if(preview)return {program:compileWorldbooks(books,defs)};
   return {...compile(books,defs),globalToken};
  }).finally(()=>{if(pending===ticket)pending=null;});
  if(!preview)pending=ticket;
  return ticket.job;
 }
 async function view(project,preview=null,fresh=false){
  const start=epoch,seq=preview?null:++latest;
  const visit=capture();
  let ready=false;
  const guard=()=>{if(start!==epoch||!visit.valid())stale();};
  if(!preview){stage='collecting';code='BOOK_DATA_COLLECTING';}
  try{
   await settled();
   guard();
   const {program,stamp:source,globalToken}=await sources(visit,preview,fresh);
   guard();
   const result=await select((snapshot,mark)=>{
    guard();
    const tables=preflightWorldbooks(program,snapshot);
    const stamp=digest(program.views.size?[visit.scope,source,[...program.views.keys()].map(id=>tables.get(id))]:[visit.scope,source]);
    ready=true;
    return project({program,tables,stamp,snapshot,mark,globalToken,guard(){guard();if(!preview&&active?.stamp!==source)stale();}});
   },program.views);
   guard();
   if(!result)stale();
   if(seq===latest){
    paint(program.skin);stage=program.books.length?'available':'empty';
    code=program.books.length?'BOOK_DATA_AVAILABLE':'BOOK_DATA_EMPTY';
   }
   return result;
  }catch(error){
   counts.rejected++;
   if(seq===latest){
    stage='error';code=['BOOK_STALE','BOOK_ACCESS','BOOK_CONFLICT','BOOK_SCHEMA','BOOK_SCHEMA_CHANGE','BOOK_SKIN','BOOK_MODEL','BOOK_VERSION_CONTENT','BOOK_EDITION','BOOK_DOWNGRADE'].includes(error?.code)?error.code:'BOOK_DATA_ERROR';
    if(!ready&&visit.valid())paint(null);
   }
   throw error;
  }
 }
 function read(id,options){
  counts.reads++;
  return view(({program,tables,snapshot,stamp})=>tablePage(snapshot,program,stamp,id,options,tables));
 }
 // One visit, one authorized snapshot and one result per unique request.
 // The promise is detached before selection, never cached across frames.
 async function readObjects(requests){
  const {keys,unique}=objectSelection(requests);
  if(!keys.length)return [];
  if(!queued?.current()){
   const visit=capture(),start=epoch;
   const batch=queued={requests:new Map(),current:()=>epoch===start&&visit.valid()};
   batch.job=Promise.resolve().then(async()=>{
    if(queued===batch)queued=null;
    if(!batch.current())stale();
    const entries=[...batch.requests.values()];
    counts.reads++;
    const values=await view(context=>context.snapshot.contextKey&&context.program.books.length?
     projectObjects(context,entries):entries.map(()=>null));
    if(!batch.current()||values.length!==entries.length)stale();
    const result=new Map();
    let i=0;
    for(const key of batch.requests.keys())result.set(key,values[i++]);
    return result;
   });
  }
  const batch=queued;
  let size=batch.requests.size;
  for(const key of unique.keys())if(!batch.requests.has(key)&&++size>4096)fail('BOOK_LIMIT','同批对象查询过多。');
  for(const [key,item] of unique)batch.requests.set(key,item);
  const result=await batch.job;
  if(!batch.current())stale();
  return keys.map(key=>result.get(key)??null);
 }
 async function commit(input){
  const {contextKey,expectedRevision,operationId,stamp,changes}=structuredClone(input??{});
  if(typeof operationId!=='string'||!operationId.trim()||operationId.length>160)fail('OPERATION_ID','请使用稳定的操作标识。');
  const start=epoch;
  const basis=await view(({snapshot,program,tables,stamp:now,guard})=>{
   if(!snapshot.contextKey||now!==stamp||contextKey!==snapshot.contextKey)stale();
   return {program,guard,sequence:latest,...planTableWrite(program,changes,snapshot,tables)};
  },null,true);
  // Never hold a dispatcher read while queuing a write.
  const {program,guard,schema,changes:batch}=basis;
  try{
   const result=await write({contextKey,expectedRevision,operationId:'worldbook-data:'+digest(operationId),
    schema,changes:batch,source:{kind:'worldbook-data',stamp}},program,guard);
   if(!result.receipt.replayed)counts.writes++;
   return {contextKey,revision:result.revision,stamp,replayed:!!result.receipt.replayed};
  }catch(error){
   counts.rejected++;
   if(start===epoch&&basis.sequence===latest){
    stage='error';code=['SAVE_CONFLICT','DUPLICATE_ID','BOOK_STALE','REQUIRED_FIELD','OPERATION_CONFLICT'].includes(error?.code)?error.code:'BOOK_DATA_WRITE';
   }
   throw error;
  }
 }
 async function refresh(){
  const visit=capture();
  if(!visit.settings.story?.referenceBooks?.length){reset();return true;}
  return view(()=>true,null,true);
 }
 async function preview(name,book){
  if(typeof name!=='string'||!name.trim()||!book?.entries)fail('BOOK_SCHEMA','请核对书名与条目。');
  return view(()=>true,{name,book:structuredClone(book)});
 }
 async function live(){
  const visit=capture();
  if(!visit.settings.story?.referenceBooks?.length)return null;
  const plan=await sources(visit);
  if(!visit.valid())stale();
  return plan.program;
 }
 return {reset,accept,compile,live,report:()=>({stage,code,...counts,nativeForms:stage==='available'?active?.program.views.size??0:0}),
  api:Object.freeze({open:options=>read(undefined,options),read,readObjects,commit,refresh,preview})};
}

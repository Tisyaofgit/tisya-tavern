import {blankMedia,checkMedia,stickerRoster,chooseDevice} from './phone-multimedia.mjs';
import {closesTopic} from './arc-design.mjs';
import {createCompanion} from './companion-service.mjs';
import {anchor,belongs,companionKey,companionRecord,defaults} from './companion-policy.mjs';
import {DIRECTORY_TABLE,directorySchema,projectDirectory,publicPhoneEra,savedContact,directoryChange,editContact} from './phone-directory.mjs';
import {auxiliaryFields,readPhoneSheet,readPhoneTurn,PHONE_SHEET_BATCH,phoneMemoTemplate,PHONE_MEMO_LIMIT} from './phone-sheet.mjs';
import {smsMessages,directoryMessages} from './phone-prompt.mjs';
import {phoneTargets} from './phone-targets.mjs';
import YAML from 'yaml';
import {clone,fail,stableId} from './common.mjs';

export const PHONE_APP_FORMAT='tisya.phone/1';
export const PHONE_PRIVATE_TABLE='X_PHONE_DESK';
export const PHONE_PAGE_SIZE=20;
const schema={id:PHONE_PRIVATE_TABLE,label:'手机本地内容',phone_internal:true,program_owned:true,prompt_omit:true,fields:[
 {key:'row_uuid',type:'ID',label:'记录编号'},
 ...['kind','scope','value'].map((key,i)=>({key,type:i===2?'JSON':'TEXT',label:['用途','归属','内容'][i],program_owned:true,prompt_omit:true}))
]};
const invalid=()=>fail('PHONE_APP_INVALID','请检查手机应用的格式、编号、类型和条目。只接受文字与列表。');
function exact(v,keys){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))invalid();
}
function clean(s,max,allowEmpty=false){
 if(typeof s!=='string'||!allowEmpty&&!s.trim()||s.length>max||/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(s))invalid();
 return s.trim();
}
export function parsePhoneApps(input){
 let v=input;
 try{
  if(typeof v==='string'){
   if(v.length>160000)invalid();
   const doc=YAML.parseDocument(v,{uniqueKeys:true});
   if(doc.errors.length||doc.warnings.length)invalid();
   v=doc.toJS({maxAliasCount:0});
  }
 }catch{invalid()}
 exact(v,['format','apps']);
 if(v.format!==PHONE_APP_FORMAT||!Array.isArray(v.apps)||!v.apps.length||v.apps.length>16)invalid();
 const ids=new Set();let size=0;
 return v.apps.map(app=>{
  exact(app,['id','name','type','items']);
  const {id,type}=app;
  if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,39}$/.test(id)||ids.has(id)||!['feed','notes','tasks','sms'].includes(type))invalid();
  ids.add(id);
  const result={id,name:clean(app.name,24),type};
  if(type==='feed'){
   if(!Array.isArray(app.items)||app.items.length>160)invalid();
   result.items=app.items.map(item=>{
    exact(item,['title','body']);
    const title=clean(item.title,100),body=clean(item.body,8000);
    size+=title.length+body.length;if(size>120000)invalid();
    return {title,body};
   });
  }else if(app.items!==undefined)invalid();
  return result;
 });
}
export function phoneCards(cards){
 const apps=[],contacts=[],seen=new Set();let invalidCards=0;
 for(const card of cards){
  if(typeof card?.avatar!=='string'||!card.avatar||seen.has(card.avatar))continue;
  seen.add(card.avatar);
  const key=stableId(['card',card.avatar]),name=String(card.name||card.data?.name||'角色').slice(0,80);
  contacts.push({key,name});
  const pack=card.data?.extensions?.tisya_phone??card.extensions?.tisya_phone;
  if(pack==null)continue;
  try{for(const app of parsePhoneApps(pack))apps.push({...app,key:'card/'+key+'/'+app.id,contact:key,by:name});}
  catch{invalidCards++}
 }
 return {apps,contacts,invalidCards};
}
const conflict=()=>fail('PHONE_DESK_CONFLICT','手机内容已更新，请重新打开后再操作。');
const changed=()=>fail('PHONE_DESK_CHANGED','聊天、卡片或身份已切换，请重新打开手机。');
const sameThread=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export function phoneIndicator(state,scopeKey,binding){
 const get=(kind,key)=>{
  const r=state?.tables?.X_PHONE_DESK?.[stableId([scopeKey,kind,key])]?.values;
  return r?.scope===scopeKey&&r.kind===kind?r.value:null;
 };
 const mode=get('media','profile')?.device;
 const era=!mode||mode==='auto'?publicPhoneEra(state,binding):'';
 const unread=(get('inbox','latest')??[]).some(p=>!p.origin||belongs({state},p.origin));
 return {device:chooseDevice(mode,era),unread};
}
// A private message stays in its original page. The formal Matrix archive
// unlocks its memo without a second write, including after replay or rewind.
function archivedThrough(db){
 const rt=db.state.runtime;
 return rt?.archive?.findLast(b=>b.status==='formal'&&b.sequence>0&&rt.turn_order?.[b.sequence-1]===b.source_key)?.sequence??0;
}
function visibleSms(db,row){
 return !row.pending&&(!row.origin||belongs(db,row.origin));
}
const hasMemo=a=>!!Object.keys(a?.memo??{}).length;
function memoReady(db,row,through){
 const a=row.archive;
 if(!hasMemo(a)||!visibleSms(db,row))return false;
 if(a.status==='saved')return true;
 if(a.status!=='pending')return false;
 if(row.origin)return through>=row.origin.count&&through>0;
 return !!a.after&&through>a.after.count&&(!a.after.count||belongs(db,a.after));
}
const ordered=(a,b)=>a.page-b.page||a.slot-b.slot;
const validMemoRefs=refs=>Array.isArray(refs)&&refs.length<=3&&refs.every(r=>r&&typeof r.id==='string'&&r.id&&
 Number.isSafeInteger(r.page)&&r.page>=0&&Number.isSafeInteger(r.slot)&&r.slot>=0&&r.slot<PHONE_PAGE_SIZE);
// The template editor and the phone must address the same schedule. Return a
// patch for the caller's CAS, never issue a second independent settings write.
function phoneRoutes(connections){
 return connections().filter(r=>/^(?:profile|target):.+/.test(r.id)).map(r=>({id:r.id,name:String(r.name),model:String(r.model??'')}));
}
export function templateDelivery(getScope,connections=()=>[]){
 const key=()=>companionKey(getScope());
 const routes=()=>phoneRoutes(connections);
 function api(db){
  const scope=key(),recordId=stableId([scope,'api','route']);
  const row=db.state.tables[PHONE_PRIVATE_TABLE]?.[recordId]?.values;
  if(row&&(row.scope!==scope||row.kind!=='api'))conflict();
  return {scope,recordId,value:row?.value??null};
 }
 function read(db){
  const scope=getScope();
  if(scope.key!==db.contextKey)changed();
  const record=companionRecord(db,scope);
  return {routes:{...defaults().views,...record?.options?.views},every:record?.options?.every??0,
   paused:!!record?.paused?.aux,api:clone(api(db).value)};
 }
 function patch(db,views,every=read(db).every,route=read(db).api){
  const scope=getScope(),area=companionKey(scope),before=read(db);
  const recordId=stableId([area,'companion','schedule']),prior=companionRecord(db,scope);
  if(!prior&&db.state.tables[PHONE_PRIVATE_TABLE]?.[recordId])conflict();
  const schedule=clone(prior??{options:defaults(),queue:[],base:anchor(db).count,planBase:anchor(db).count});
  let touched=false;
  for(const view of Object.keys(defaults().views)){
   const next=views[view];
   if(next===before.routes[view])continue;
   if(!['main','aux','off'].includes(next))invalid();
   schedule.options.views[view]=next;touched=true;
  }
  if(!Number.isInteger(every)||every<0||every>999)fail('PHONE_BATCH_INVALID','合批周期应为 0 至 999 的整数。');
  if(every&&(every!==before.every||touched||stableId([route])!==stableId([before.api]))&&!routes().some(r=>r.id===route?.connection))
   fail('PHONE_API_UNSET','自动合批需要可用的辅助连接。也可把周期设为 0 仅手动更新。');
  if(every!==before.every){
   schedule.options.every=every;schedule.base=anchor(db).count;touched=true;
   if(!every&&schedule.paused)delete schedule.paused.aux;
  }
  return touched?{schema,change:{tableId:PHONE_PRIVATE_TABLE,recordId,values:{scope:area,kind:'companion',value:schedule}}}:null;
 }
 function patches(db,c){
  const changes=[],prior=api(db),schedule=patch(db,c.routes,c.every,c.api);
  if(schedule)changes.push(schedule.change);
  if(stableId([prior.value])!==stableId([c.api])){
   const target={tableId:PHONE_PRIVATE_TABLE,recordId:prior.recordId};
   if(!c.api)changes.push({...target,remove:true});
   else{
    const connection=c.api.connection;
    if(!routes().some(r=>r.id===connection))fail('PHONE_API_UNSET','请选择仍然可用的酒馆连接。');
    changes.push({...target,values:{scope:prior.scope,kind:'api',value:{connection,model:clean(c.api.model,160,true)}}});
   }
  }
  return {schema,changes};
 }
 return {key,read,patch,patches,routes,configured:db=>!!companionRecord(db,getScope())?.options?.views};
}
export function createPhoneWorkspace({database,ensure,getScope,getCards,connections=()=>[],assertIdle=()=>{},getPersona,getPlanningContext,verifyStory,request}){
 const scope={...getScope()},scopeKey=companionKey(scope);
 const catalog=phoneCards(getCards());
 let disposed=false,busy=false,controller=null,cancelled=false;
 const suggestions=new WeakMap(),reviews=new WeakMap();
 function active(){
  current();
  if(cancelled)fail('PHONE_CANCELLED','请求已停止，未追加结果。');
 }
 function current(){
  const live=getScope();
  if(disposed||!scope.key||live.key!==scope.key||live.selection!==scope.selection||live.metadata!==scope.metadata||live.chat!==scope.chat||
    JSON.stringify(live.extensions)!==JSON.stringify(scope.extensions))changed();
 }
 const id=(kind,key)=>stableId([scopeKey,kind,key]);
 function value(db,kind,key){
  const row=db?.state.tables[PHONE_PRIVATE_TABLE]?.[id(kind,key)]?.values;
  if(!row)return;
  if(row.scope!==scopeKey||row.kind!==kind)conflict();
  return row.value;
 }
 function change(kind,key,data){
  const recordId=id(kind,key),target={tableId:PHONE_PRIVATE_TABLE,recordId};
  return data===undefined?{...target,remove:true}:{...target,values:{scope:scopeKey,kind,value:clone(data)}};
 }
 async function read(write=false,recordId){
  current();if(write)assertIdle();
  let db=await (recordId&&database.record?database.record(recordId):database.read());current();
  if(!db&&write){db=await ensure(current);current();}
  if((db&&db.contextKey!==scope.key)||(!db&&write))changed();
  return db;
 }
 async function write(db,changes,guard=current){
  guard();assertIdle();
  const touched=new Set(changes.map(c=>c.tableId));
  const result=await database.commit({contextKey:scope.key,expectedRevision:db.revision,schema:[schema,directorySchema].filter(s=>touched.has(s.id)),
   operationId:'phone-desk:'+crypto.randomUUID(),source:{kind:'phone-desk'},changes},guard);
  guard();return result;
 }
 function locked(fn){return async(...args)=>{
  current();if(busy)fail('PHONE_DESK_BUSY','上一项操作还在进行。');
  busy=true;cancelled=false;try{return await fn(...args)}finally{busy=false}
 }}
 function installed(db){
  const pack=value(db,'apps','local');
  return pack?parsePhoneApps(pack).map(a=>({...a,key:'local/'+a.id})):[];
 }
 function assertApp(db,key,type){
  if(key==='builtin/'+type&&['notes','sms','tasks'].includes(type))return;
  const app=catalog.apps.find(a=>a.key===key)??installed(db).find(a=>a.key===key);
  if(!app||app.type!==type)conflict();return app;
 }
 const settings=db=>value(db,'api','route')??null;
 function routes(){return phoneRoutes(connections)}
 function index(db,key,page){
  const last=value(db,'head',key)?.page??0;
  if(!Number.isSafeInteger(last)||last<0)conflict();
  page=page??last;
  if(!Number.isSafeInteger(page)||page<0||page>last)conflict();
  const rows=value(db,'page',[key,page])??[];
  if(!Array.isArray(rows)||rows.length>PHONE_PAGE_SIZE)conflict();
  return {page,last,rows:clone(rows)};
 }
 function append(db,key,row){
  const p=index(db,key);
  if(p.rows.length===PHONE_PAGE_SIZE){p.page++;p.rows=[];}
  p.rows.push(row);
  const changes=[change('page',[key,p.page],p.rows)];
  const head=value(db,'head',key);
  if(head?.page!==p.page)changes.push(change('head',key,{...head,page:p.page}));
  return changes;
 }
 function conversation(db,key,contact){
  const app=assertApp(db,key,'sms');
  const card=catalog.contacts.find(c=>c.key===contact)??savedContact(db,scopeKey,contact);
  if(!card||app?.contact&&app.contact!==contact)changed();
  return [key,contact];
 }
 function turnTargets(db,contact,projected,appsOnly=false){
  const apps=[...phoneCards(getCards()).apps,...installed(db)];
  const data=projected??(db?.state.tables.T_PREF_EXTENSION_PRESENTATION?projectDirectory(db,scopeKey,scope.binding,getCards(),scope.user):{});
  const requested=scope.extensions??{worldId:scope.binding?.world?.worldId,ownerId:scope.binding?.character?.entityId};
  return phoneTargets(appsOnly?null:db,requested,apps,contact,[data.worldName,data.era].filter(Boolean).join(' · '));
 }
 function inboxChange(db,thread,page,row){
  const entries=(value(db,'inbox','latest')??[]).filter(p=>!sameThread(p.thread,thread));
  entries.unshift({thread,page,id:row.id,...(row.origin?{origin:row.origin}:{})});
  return change('inbox','latest',entries);
 }
 const reads=new WeakMap();
 function threadView(db,thread,page,targets=turnTargets(db,thread[1])){
  const p=index(db,thread,page),current=new Set(targets.map(t=>t.id));
  p.rows=p.rows.filter(r=>r.pending||visibleSms(db,r));
  for(const row of p.rows)if(row.items)row.items=row.items.filter(e=>current.has(e.target));
  p.targets=targets.map(({id,label,kind})=>({id,label,kind}));
  const entries=value(db,'inbox','latest')??[];
  const seen=entries.find(e=>sameThread(e.thread,thread)&&e.page===p.page&&p.rows.some(r=>r.id===e.id)&&(!e.origin||belongs(db,e.origin)));
  if(seen)reads.set(p,{revision:db.revision,remaining:entries.filter(e=>e!==seen)});
  Object.defineProperty(p,'media',{value:clone(value(db,'media','profile')??blankMedia())});
  return p;
 }
 async function feedUpdates(key,page){
  const db=await read(),app=assertApp(db,key,'feed');
  const p=index(db,['updates',key],page);
  const current=phoneTargets(null,{},[app],app.contact,'')[0];
  p.rows=p.rows.flatMap(ref=>{
   if(!current||ref.target!==current.id)return [];
   const msg=index(db,ref.thread,ref.page).rows.find(m=>m.id===ref.message);
   if(msg?.origin&&!belongs(db,msg.origin))return [];
   const item=msg?.items?.find(i=>i.target===ref.target);
   return item?[{at:msg.at,text:item.text}]:[];
  });
  return p;
 }
 function directory(db){
  const data=projectDirectory(db,scopeKey,scope.binding,getCards(),scope.user);
  for(const row of data.rows)row.stamp=stableId([data.context,row.key,row.version,row.fields,row.origins]);
  return data;
 }
 // A review belongs to one received message, even when new pages have arrived.
 function reviewSource(db,{key,contact,page,messageId}){
  const thread=conversation(db,key,contact),p=index(db,thread,page);
  const message=p.rows.find(row=>row.id===messageId);
  if(!message||message.side!=='in'||!visibleSms(db,message)||
     (message.archive&&!['pending','invalid'].includes(message.archive.status)))conflict();
  const item=directory(db).rows.find(r=>r.key===contact&&!r.self);
  if(!item)changed();
  const stamp=stableId([item.stamp,message]);
  return {thread,p,message,item,stamp};
 }
 async function reviewSms(key,contact,page,messageId){
  const ref={key,contact,page,messageId},db=await read();
  const {message,item,stamp}=reviewSource(db,ref),available=auxiliaryFields(item);
  const proposed=message.archive?.fields??{};
  const fields=available.filter(f=>Object.hasOwn(proposed,f.key)).map(f=>f.key);
  const review={text:message.text,name:item.fields.name,available:available.map(f=>f.key),memo:clone(message.archive?.memo??{}),
   proposals:Object.fromEntries(fields.map(k=>[k,proposed[k]])),blocked:Object.keys(proposed).length-fields.length};
  reviews.set(review,{...ref,stamp});
  return review;
 }
 async function resolveSms(review,values,memo={},{contactOnly=false}={}){
  const ref=reviews.get(review);if(!ref)conflict();
  const db=await read(true);
  const {thread,p,message,item,stamp}=reviewSource(db,ref);
  if(stamp!==ref.stamp)conflict();
  const changes=[];
  if(values===null){
   message.archive={status:'ignored'};
  }else{
   const keys=Object.keys(values??{}),allowed=auxiliaryFields(item).map(f=>f.key);
   const notes=Object.keys(memo);
   if(!keys.length&&!notes.length||keys.some(k=>!allowed.includes(k)||typeof values[k]!=='string'||!values[k].trim())||
    notes.some(k=>!phoneMemoTemplate.fields.some(f=>f.key===k)||typeof memo[k]!=='string'||!memo[k].trim()||
      memo[k].length>PHONE_MEMO_LIMIT||/[\x00-\x1f]/.test(memo[k])))
    fail('PHONE_DIRECTORY_INVALID','请勾选并填写可入档的空项。');
   if(keys.length){
    const next=editContact(item,values);
    for(const k of keys)if(message.archive?.fields?.[k]===next.fields[k])next.origins[k]='短信归档';
    changes.push(directoryChange(scopeKey,next));
   }
   if(contactOnly&&hasMemo(message.archive)){
    const a=message.archive;
    a.keys=[...(a.keys??[]),...keys];for(const key of keys)delete a.fields[key];
   }else message.archive={status:'saved',keys};
   if(notes.length){
    message.archive.memo=Object.fromEntries(notes.map(k=>[k,memo[k].trim()]));
   }
  }
  const head=value(db,'head',thread),point={page:p.page,slot:p.rows.indexOf(message),id:message.id};
  const keep=ref=>ref.id!==point.id,memos=(head.memos??[]).filter(keep),queued=(head.queuedMemos??[]).filter(keep);
  if(!contactOnly&&message.archive.memo)memos.push(point);
  if(!contactOnly&&(message.archive.memo||head.queuedMemos?.some(ref=>!keep(ref))||head.memos?.some(ref=>!keep(ref))))
   changes.push(change('head',thread,{...head,memos:memos.sort(ordered).slice(-3),queuedMemos:queued}));
  changes.push(change('page',[thread,p.page],p.rows));
  const saved=await write(db,changes);
  reviews.delete(review);
  return threadView(saved,thread,p.page);
 }
 async function exchange(db,make,consume,route=settings(db),share=false,extensions=[]){
  active();
  if(!route||!routes().some(r=>r.id===route.connection))fail('PHONE_API_UNSET','请先在辅 API 中选择有效的酒馆连接。');
  if(!getPersona||!request)fail('PHONE_API_UNAVAILABLE','当前宿主没有可用的独立连接。');
  const {anchor,tail}=getScope();
  const ctrl=controller=new AbortController();
  const guard=()=>{
   current();
   if(ctrl.signal.aborted)fail('PHONE_CANCELLED','请求已停止，未追加回复。');
   const live=getScope();if(live.anchor!==anchor||live.tail!==tail)changed();
  };
  const timer=setTimeout(()=>ctrl.abort(),90000);
  try{
   if(share&&!getPlanningContext)fail('PHONE_PERSONA','无法读取规划偏好，请检查设置。');
   const {persona,directions}=share?await getPlanningContext(db.state,scope.binding):{persona:await getPersona(db.state)};
   guard();
   if(scope.extensions?.storyBinding?.sourceMode==='prose'&&extensions.some(t=>['forum','theater','danmaku'].includes(t.kind))){
    await verifyStory?.(scope.extensions.storyBinding);guard();
   }
   const messages=make(persona,directions);
   const result=await request({route:clone(route),messages,signal:ctrl.signal,guard});
   guard();return await consume(result,guard);
  }catch(e){
   guard();
   if(['EXTENSION_BATCH_CAPACITY','PHONE_PLAN_INVALID','PHONE_BATCH_REPLY','PHONE_COMPANION_STALE','PHONE_SHEET_INVALID','PHONE_SMS_FORMAT','PHONE_DESK_CONFLICT','SAVE_CONFLICT','PHONE_PERSONA','PHONE_DIRECTORY_INVALID','PHONE_APP_INVALID'].includes(e.code))throw e;
   fail('PHONE_API_FAILED','独立请求失败，请检查连接、模型与输出格式。可以单独重试。');
  }finally{clearTimeout(timer);controller=null}
 }
 async function fillDirectory(selected,progress=()=>{}){
  const db=await read(),live=directory(db),allowed=new Map(),changes=new Map();
  active();
  // The visible number is a temporary sheet coordinate, never a database ID.
  for(const [number,draft]of selected){
   const base=live.rows[number-1];
   if(!Number.isSafeInteger(number)||!base||base.key!==draft.key||base.stamp!==draft.stamp)conflict();
   if(!auxiliaryFields(draft).length)continue;
   allowed.set(number,draft);
  }
  const rows=[...allowed],count=Math.ceil(rows.length/PHONE_SHEET_BATCH),start=getScope();
  for(let i=0;i<rows.length;i+=PHONE_SHEET_BATCH){
   if(i&&database.record){
    const latest=await read(false,id('api','route'));active();
    if(latest?.revision!==db?.revision)conflict();
   }
   const liveScope=getScope();
   if(start.anchor!==liveScope.anchor||start.tail!==liveScope.tail)changed();
   const batch=new Map(rows.slice(i,i+PHONE_SHEET_BATCH));
   progress(1+i/PHONE_SHEET_BATCH,count);
   const people=[...batch].map(([number,row])=>{
    const {name,identity,bio}=row.fields;
    return {number,name,identity,bio,blanks:auxiliaryFields(row)};
   });
   const proposal=await exchange(db,persona=>directoryMessages({persona,people,world:live.context}),raw=>readPhoneSheet(batch,raw));
   active();for(const [row,fields]of proposal)changes.set(row,fields);
  }
  // No storage mutation. The same user confirmation covers edits and sources.
  for(const [row,fields]of changes)suggestions.set(row,{...suggestions.get(row),...fields});
  return changes;
 }
 // At most three prior confirmed and three waiting pointers. A burst of
 // messages before the next story turn must not evict confirmed memories.
 function memoRefs(db,thread){
  const head=value(db,'head',thread),ready=[],waiting=[];
  if(!head?.memos?.length&&!head?.queuedMemos?.length)return {ready,waiting};
  const through=archivedThrough(db);
  for(const ref of [...(head.memos??[]),...(head.queuedMemos??[])].sort(ordered)){
   const row=value(db,'page',[thread,ref.page])?.[ref.slot];
   if(row?.id!==ref.id||row.side!=='in'||!row.archive?.memo||!visibleSms(db,row))continue;
   if(memoReady(db,row,through))ready.push({ref,memo:row.archive.memo});
   else if(row.archive.status==='pending')waiting.push(ref);
  }
  return {ready:ready.slice(-3),waiting};
 }
 function confirmedMemos(db,thread){
  const notes=[];
  for(const {memo}of memoRefs(db,thread).ready){
   for(const f of phoneMemoTemplate.fields)if(memo[f.key])notes.push(f.label+'：'+memo[f.key]);
  }
  return notes;
 }
 // Opened only from the private fold of the regular archive. Resolve heads
 // by the current app/contact scope, then read just the requested page.
 async function archiveMessages(contextKey,thread,page){
  const db=await read();
  if(scope.key!==contextKey)changed();
  if(!db?.state.tables[PHONE_PRIVATE_TABLE])return {sessions:[]};
  const people=directory(db).rows.filter(r=>!r.self);
  if(!thread){
   const sessions=[];
   for(const a of [{type:'sms',key:'builtin/sms',name:'短信'},...catalog.apps,...installed(db)]){
    if(a.type!=='sms')continue;
    for(const person of people){
     if(a.contact&&person.key!==a.contact)continue;
     const key=[a.key,person.key],head=value(db,'head',key);
     if(!head)continue;
     const latest=value(db,'page',[key,head.page])?.findLast(r=>visibleSms(db,r));
     if(latest||head.page)sessions.push({thread:key,label:person.fields.name+' · '+a.name,at:latest?.at??0});
    }
   }
   return {sessions:sessions.sort((a,b)=>b.at-a.at)};
  }
  const [key,contact]=thread,person=people.find(r=>r.key===contact);
  if(!person)changed();
  const p=index(db,conversation(db,key,contact),page),through=archivedThrough(db);
  const available=auxiliaryFields(person);
  return {page:p.page,last:p.last,rows:p.rows.filter(r=>visibleSms(db,r)).map(r=>{
   const a=r.archive;
   const fields=a?.status==='pending'?available.filter(f=>Object.hasOwn(a.fields??{},f.key))
    .map(f=>({label:f.label,key:f.key,value:a.fields[f.key]})):[];
   return {id:r.id,from:r.side==='in'?person.fields.name:'我',at:r.at,text:r.text,fields,
    memo:phoneMemoTemplate.fields.filter(f=>a?.memo?.[f.key]).map(f=>f.label+' · '+a.memo[f.key]),
    ready:memoReady(db,r,through),legacy:hasMemo(a)&&a.status==='pending'&&!r.origin&&!a.after};
  })};
 }
 async function reply(key,contact,text,retryId,options){
  const start=getScope();
  const valid=()=>{active();const live=getScope();if(live.anchor!==start.anchor||live.tail!==start.tail)changed()};
  const db=await read(true),thread=conversation(db,key,contact),data=projectDirectory(db,scopeKey,scope.binding,getCards(),scope.user);
  const recipient=data.rows.find(r=>r.key===contact&&!r.self);
  if(!recipient)changed();
  const route=settings(db);
  if(!route||!routes().some(r=>r.id===route.connection))fail('PHONE_API_UNSET','请先在辅 API 中选择有效的酒馆连接。');
  const p=index(db,thread),last=p.rows.at(-1);
  if(retryId&&(!last?.pending||last.id!==retryId))conflict();
  if(!retryId&&last?.pending)fail('PHONE_PENDING','上一条尚未收到回复，请重试或撤回。');
  const available=turnTargets(db,contact,data);
  const choice=options??(retryId?last.options:null)??{selected:available.filter(t=>t.kind!=='app').map(t=>t.id)};
  const targets=available.filter(t=>choice.selected.includes(t.id)),aside=choice.aside===true;
  if(choice.selected.length!==targets.length)conflict();
  const app=assertApp(db,key,'sms')?.name??'短信',memos=confirmedMemos(db,thread);
  const row=retryId?last:{id:crypto.randomUUID(),side:'out',at:Date.now(),text:clean(text,2000),pending:true,
   options:{selected:targets.map(t=>t.id),aside}};
  valid();
  const sent=retryId?db:await write(db,append(db,thread,row),valid);
  const page=index(sent,thread),history=[...(page.page&&page.rows.length<12?index(sent,thread,page.page-1).rows:[]),...page.rows].filter(r=>r.pending||visibleSms(sent,r)).slice(-12);
  const user=data.rows.find(r=>r.self)?.fields.name||scope.user;
  return exchange(sent,persona=>smsMessages({stickers:stickerRoster(value(sent,'media','profile'),contact),persona,recipient:recipient.fields,world:data.context,user,history,app,memos,
   blanks:auxiliaryFields(recipient),targets,aside}),async(raw,guard)=>{
   const fields=recipient.fields;
   const parsed=readPhoneTurn(raw,{recipient,targets,aside,privateTexts:[...history.map(r=>r.text),...memos,fields.address,fields.phone_number,fields.handle]});
   const changes=storeReply(sent,thread,row.id,parsed,targets);
   return threadView(await write(sent,changes,guard),thread,undefined,available);
  },undefined,false,targets);
 }
 function storeReply(sent,thread,messageId,parsed,targets){
   const page=index(sent,thread);
   const incoming={id:crypto.randomUUID(),side:'in',at:Date.now(),generated:true,...parsed};
   const end=page.rows.at(-1);if(end?.id!==messageId)conflict();
   delete end.pending;delete end.options;delete end.lane;
   if(parsed.origin)end.origin=parsed.origin;
   const changes=parsed.origin?[]:companion.unqueue(sent,messageId);
   if(page.rows.length===PHONE_PAGE_SIZE){
    changes.push(change('page',[thread,page.page],page.rows));page.page++;page.rows=[];
   }
   const head={...value(sent,'head',thread),page:page.page};
   const addMemo=incoming.archive?.status==='pending'&&hasMemo(incoming.archive);
   if(addMemo){
    if(!incoming.origin)incoming.archive.after=anchor(sent);
    const {ready,waiting}=memoRefs(sent,thread);
    head.memos=ready.map(r=>r.ref);
    head.queuedMemos=[...waiting,{page:page.page,slot:page.rows.length,id:incoming.id}].slice(-3);
   }
   if(page.page!==page.last||addMemo)changes.push(change('head',thread,head));
   page.rows.push(incoming);changes.push(inboxChange(sent,thread,page.page,incoming),change('page',[thread,page.page],page.rows));
   for(const item of incoming.items??[]){
    const target=targets.find(t=>t.id===item.target);
    if(target?.appKey)changes.push(...append(sent,['updates',target.appKey],{thread,page:page.page,message:incoming.id,target:item.target}));
   }
   return changes;
 }
 const companion=createCompanion({scope,read,write,locked,value,change,index,append,conversation,assertApp,confirmedMemos,
  directory,turnTargets,routes,settings,exchange,storeReply,clean,active,pageSize:PHONE_PAGE_SIZE});
 return {
  catalog,current,companion,archiveMessages,
  mediaKeys:[scope.key,'desk/'+scopeKey],
  async media(){
   const db=await read(false,id('media','profile'));
   const profile=clone(value(db,'media','profile')??blankMedia());
   return {profile,version:stableId(profile)};
  },
  saveMedia:locked(async({profile,version})=>{
   const next=checkMedia(clone(profile)),db=await read(true);
   if(stableId(value(db,'media','profile')??blankMedia())!==version)conflict();
   const owners=new Set(directory(db).rows.filter(r=>!r.self).map(r=>r.key));
   const previous=value(db,'media','profile')?.stickers??[];
   for(const s of next.stickers)if(s.owner!==null&&!owners.has(s.owner)&&!previous.some(old=>stableId(old)===stableId(s)))changed();
   await write(db,[change('media','profile',next)]);
   return {profile:next,version:stableId(next)};
  }),
  async inbox(){
   const db=await read(),entries=value(db,'inbox','latest')??[];
   if(!entries.length)return null;
   const rows=directory(db).rows;
   for(const e of entries){
    if(e.origin&&!belongs(db,e.origin))continue;
    const [key,contact]=e.thread,r=rows.find(item=>item.key===contact&&!item.self);
    if(!r||!index(db,e.thread,e.page).rows.some(row=>row.id===e.id&&row.side==='in'))continue;
    conversation(db,key,contact);
    return {app:assertApp(db,key,'sms')??{key,name:'短信',type:'sms'},recipient:r,data:threadView(db,e.thread,e.page)};
   }
   return null;
  },
  markRead:locked(async page=>{
   const seen=reads.get(page);if(!seen)return false;
   await write(seen,[change('inbox','latest',seen.remaining.length?seen.remaining:undefined)]);
   reads.delete(page);return true;
  }),
  defer:async(key,contact,text,lane)=>{
   const db=await companion.defer(key,contact,text,lane);
   return threadView(db,[key,contact]);
  },
  async directory(){return directory(await read())},
  saveDirectory:locked(async draft=>{
   const db=await read(true),live=directory(db),lookup=new Map(live.rows.map(row=>[row.key,row]));
   if(!draft.length||new Set(draft.map(row=>row.key)).size!==draft.length)conflict();
   const changes=[];
   for(const item of draft){
    const row=lookup.get(item.key);
    if(!row||row.version!==item.version||row.stamp!==item.stamp)conflict();
    const next=editContact(row,item.fields);
    for(const k of Object.keys(next.fields))if(!row.origins[k]){
     if(item.origins?.[k]==='简表')next.origins[k]='简表';
     if(suggestions.get(item)?.[k]===next.fields[k])next.origins[k]='辅助拟填';
    }
    if(next.changed)changes.push(directoryChange(scopeKey,next));
   }
   if(changes.length)await write(db,changes);
   return changes.length;
  }),
  fillDirectory:locked(fillDirectory),reply:locked(reply),reviewSms,resolveSms:locked(resolveSms),
  stop(){cancelled=true;controller?.abort()},
  async desktop(){return installed(await read(false,id('apps','local')))},
  async preferences(){const db=await read(false,id('api','route'));return {route:clone(settings(db)),routes:routes()}},
  saveRoute:locked(async(connection,model,expected)=>{
   const db=await read(true);if(stableId([settings(db)])!==stableId([expected??null]))conflict();
   if(connection===null&&expected){await write(db,[change('api','route',undefined)]);return;}
   if(!routes().some(r=>r.id===connection))fail('PHONE_API_UNSET','请选择宿主中可用的连接。');
   await write(db,[change('api','route',{connection,model:clean(model,160,true)})]);
  }),
  install:locked(async raw=>{
   const added=parsePhoneApps(raw),db=await read(true);
   const prior=value(db,'apps','local')?.apps??[];
   if(added.some(a=>prior.some(b=>a.id===b.id)))fail('PHONE_APP_DUPLICATE','已安装同编号的应用，请更换编号。');
   const pack={format:PHONE_APP_FORMAT,apps:[...prior,...added]};parsePhoneApps(pack);
   await write(db,[change('apps','local',pack)]);
  }),
  removeApp:locked(async key=>{
   const db=await read(true),rows=value(db,'apps','local')?.apps??[],apps=rows.filter(a=>'local/'+a.id!==key);
   if(apps.length===rows.length)conflict();
   const entries=value(db,'inbox','latest')??[],keep=entries.filter(p=>p.thread[0]!==key);
   const changes=[change('apps','local',apps.length?{format:PHONE_APP_FORMAT,apps}:undefined)];
   if(keep.length!==entries.length)changes.push(change('inbox','latest',keep.length?keep:undefined));
   await write(db,changes);
  }),
  async list(key,type,page){
   const db=await read();if(!['notes','tasks'].includes(type))invalid();assertApp(db,key,type);
   return index(db,key,page);
  },
  async note(key,type,item){
   const db=await read();if(!['notes','tasks'].includes(type))invalid();assertApp(db,key,type);
   const record=value(db,'note',[key,item.id]);if(!record||record.version!==item.version)conflict();
   return clone(record);
  },
  saveNote:locked(async(key,type,{title,body,done=false},original=null,remove=false)=>{
   if(!['notes','tasks'].includes(type))invalid();
   const db=await read(true);assertApp(db,key,type);
   const target=original?.id??crypto.randomUUID(),p=index(db,key,original?.page);
   const pos=p.rows.findIndex(r=>r.id===target);
   if(original&&(pos<0||p.rows[pos].version!==original.version)||remove&&!original)conflict();
   const record=remove?null:{id:target,version:crypto.randomUUID(),title:clean(title,100),body:clean(body,12000,true),done:type==='tasks'&&done===true,at:Date.now()};
   const changes=[change('note',[key,target],record??undefined)];
   if(remove)p.rows.splice(pos,1);
   else{
    const {body:content,...summary}=record;summary.preview=content.slice(0,70);
    if(!original)changes.push(...append(db,key,summary));else p.rows[pos]=summary;
   }
   if(original){
    changes.push(change('page',[key,p.page],p.rows));
    if(!p.rows.length&&p.page===p.last&&p.page>0)changes.push(change('head',key,{page:p.page-1}));
   }
   const saved=await write(db,changes);
   return index(saved,key,remove?undefined:original?.page);
  }),
  feedUpdates,
  async messages(key,contact,page){const db=await read();return threadView(db,conversation(db,key,contact),page)},
  record:locked(async(key,contact,text,side)=>{
   if(!['out','in'].includes(side))invalid();
   const row={id:crypto.randomUUID(),side,text:clean(text,2000),at:Date.now()};
   const db=await read(true),thread=conversation(db,key,contact);
   if(index(db,thread).rows.at(-1)?.pending)conflict();
   const changes=append(db,thread,row);
   if(side==='in'){
    const p=index(db,thread);
    changes.push(inboxChange(db,thread,p.page+Number(p.rows.length===PHONE_PAGE_SIZE),row));
   }
   return threadView(await write(db,changes),thread);
  }),
  retract:locked(async(key,contact,messageId)=>{
   const db=await read(true),thread=conversation(db,key,contact),p=index(db,thread),last=p.rows.at(-1);
   if(!last||last.generated||last.id!==messageId)conflict();
   p.rows.pop();const changes=[change('page',[thread,p.page],p.rows),...companion.unqueue(db,messageId)];
   const entries=value(db,'inbox','latest')??[],keep=entries.filter(e=>e.id!==messageId);
   if(keep.length!==entries.length)changes.push(change('inbox','latest',keep.length?keep:undefined));
   if(!p.rows.length&&p.page>0)changes.push(change('head',thread,{...value(db,'head',thread),page:p.page-1}));
   return threadView(await write(db,changes),thread);
  }),
  dispose(){disposed=true;controller?.abort()}
 };
}

export function phoneDeskInspection(db){
 if(!db?.state?.tables)return {status:'unavailable'};
 const summary={status:'empty',apps:0,notes:0,pages:0,connections:0,contacts:0,phones:0,addresses:0,pending:0,
  smsArchive:{messages:0,automatic:0,pending:0,saved:0,ignored:0,invalid:0,memos:0,items:0,asides:0,invalidItems:0}};
 try{
  const through=archivedThrough(db);
  for(const r of Object.values(db.state.tables[DIRECTORY_TABLE]??{})){
   if(!r.values?.contact_key||!r.values?.name||!r.values?.scope_key)invalid();
   summary.status='available';summary.contacts++;
   if(r.values.phone_number)summary.phones++;
   if(r.values.address)summary.addresses++;
  }
  for(const row of Object.values(db.state.tables[PHONE_PRIVATE_TABLE]??{})){
   const {kind,value}=row.values;
   if(kind==='inbox'||kind==='media'){
    const m=summary.multimedia??={profiles:0,unread:0,images:0,backgrounds:0,universal:0,shared:0,personal:0};
    if(kind==='inbox'){
     if(!Array.isArray(value)||!value.every(e=>Array.isArray(e.thread)&&e.thread.length===2&&e.id&&Number.isInteger(e.page)))return {status:'error',error:'PHONE_INBOX_INVALID'};
     m.unread+=value.filter(e=>!e.origin||belongs(db,e.origin)).length;
    }else{
     try{checkMedia(value)}catch{return {status:'error',error:'PHONE_MEDIA_INVALID'}}
     m.profiles++;m.images+=value.images.length;
     m.backgrounds+=Number(!!value.background)+Object.values(value.threads).filter(t=>t.background).length;
     for(const s of value.stickers)m[s.owner===null?'universal':s.shared?'shared':'personal']++;
    }
   }else if(kind==='companion'){
    if(!Array.isArray(value.queue)||!value.options)invalid();
    const c=summary.companion??={profiles:0,queued:0,batches:0,planning:0,paused:0};
    c.profiles++;c.queued+=value.queue.length;
    if(value.options.every)c.batches++;
    if(value.options.planEvery)c.planning++;
    if(value.options.design===true&&value.options.sharePreferences===true)c.preferenceSharing=(c.preferenceSharing??0)+1;
    if(value.paused?.aux||value.paused?.plan){c.paused++;c.code='PHONE_AUTOMATION_PAUSED'}
   }else if(kind==='plan'){
    summary.plans=(summary.plans??0)+1;
    if(value?.design)summary.designs=(summary.designs??0)+1;
   }else if(kind==='implementation'){
    const d=summary.outline??={turns:0,rows:0,pending:0};
    if(!Array.isArray(value?.rows))invalid();
    d.turns++;d.rows+=value.rows.length;
    if(!value.issue)for(const row of value.rows)if(closesTopic(row.状态)){
     d.closedRows=(d.closedRows??0)+1;
     if(value.paragraphs>0&&Array.isArray(row.段号)&&!row.段号.includes(value.paragraphs))d.closedBeforeLast=(d.closedBeforeLast??0)+1;
     if(row.未决?.trim())d.closedWithPending=(d.closedWithPending??0)+1;
    }
    if(value.issue){d.pending++;d.code='PHONE_PROGRESS_INVALID'}
   }
   else if(kind==='api')summary.connections++;
   else if(kind==='note')summary.notes++;
   else if(kind==='page'&&Array.isArray(value)){
    summary.pages++;if(value.at(-1)?.pending)summary.pending++;
    for(const message of value){
     if(['in','out'].includes(message?.side)&&visibleSms(db,message))summary.smsArchive.messages++;
     if(message?.itemsInvalid){summary.smsArchive.invalidItems++;summary.smsArchive.itemError='PHONE_SMS_ITEMS_INVALID'}
     if(message?.aside)summary.smsArchive.asides++;
     summary.smsArchive.items+=message?.items?.length??0;
     if(!message?.archive)continue;
     const status=message.archive.status;
     if(message.side!=='in'||!['pending','saved','ignored','invalid'].includes(status))invalid();
     if(status==='pending'&&memoReady(db,message,through)){
      summary.smsArchive.automatic++;summary.smsArchive.memos++;
      if(!Object.keys(message.archive.fields??{}).length)continue;
     }
     summary.smsArchive[status]++;
     if(status==='saved'&&message.archive.memo)summary.smsArchive.memos++;
     if(status==='invalid')summary.smsArchive.error='PHONE_SMS_ARCHIVE_INVALID';
    }
   }
   else if(kind==='apps')summary.apps+=parsePhoneApps(value).length;
   else if(kind==='head'){
    if(!validMemoRefs(value.memos??[])||!validMemoRefs(value.queuedMemos??[]))
     return {status:'error',error:'PHONE_SMS_INDEX_INVALID'};
   }else invalid();
   summary.status='available';
  }
  return summary;
 }catch{return {status:'error',error:'PHONE_DESK_INVALID'}}
}

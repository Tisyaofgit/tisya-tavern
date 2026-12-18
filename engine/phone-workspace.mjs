import {DIRECTORY_TABLE,directorySchema,projectDirectory,savedContact,directoryChange,editContact} from './phone-directory.mjs';
import {auxiliaryFields,readPhoneSheet,PHONE_SHEET_BATCH} from './phone-sheet.mjs';
import {smsMessages,phoneBody,directoryMessages} from './phone-prompt.mjs';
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
export function createPhoneWorkspace({database,ensure,getScope,getCards,connections=()=>[],assertIdle=()=>{},getPersona,request}){
 const scope={...getScope()},scopeKey=stableId(['phone-desk',scope.key,scope.selection]);
 const catalog=phoneCards(getCards());
 let disposed=false,busy=false,controller=null,cancelled=false;
 const suggestions=new WeakMap();
 function active(){
  current();
  if(cancelled)fail('PHONE_CANCELLED','请求已停止，未追加结果。');
 }
 function current(){
  const live=getScope();
  if(disposed||!scope.key||live.key!==scope.key||live.selection!==scope.selection||live.metadata!==scope.metadata||live.chat!==scope.chat)changed();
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
  const result=await database.commit({contextKey:scope.key,expectedRevision:db.revision,schema:changes.some(c=>c.tableId===DIRECTORY_TABLE)?[directorySchema]:[schema],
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
 function routes(){return connections().filter(r=>/^(?:profile|target):.+/.test(r.id)).map(r=>({id:r.id,name:String(r.name),model:String(r.model??'')}))}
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
  return [change('page',[key,p.page],p.rows),change('head',key,{page:p.page})];
 }
 function conversation(db,key,contact){
  const app=assertApp(db,key,'sms');
  const card=catalog.contacts.find(c=>c.key===contact)??savedContact(db,scopeKey,contact);
  if(!card||app?.contact&&app.contact!==contact)changed();
  return [key,contact];
 }
 function directory(db){
  const data=projectDirectory(db,scopeKey,scope.binding,getCards(),scope.user);
  for(const row of data.rows)row.stamp=stableId([data.context,row.key,row.version,row.fields,row.origins]);
  return data;
 }
 async function exchange(db,make,consume){
  active();
  const route=settings(db);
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
   const persona=await getPersona(db.state);guard();
   const messages=make(persona);
   const result=await request({route:clone(route),messages,signal:ctrl.signal,guard});
   guard();return await consume(result,guard);
  }catch(e){
   guard();
   if(['PHONE_SHEET_INVALID','PHONE_SMS_FORMAT','PHONE_DESK_CONFLICT','SAVE_CONFLICT','PHONE_PERSONA','PHONE_DIRECTORY_INVALID','PHONE_APP_INVALID'].includes(e.code))throw e;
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
 async function reply(key,contact,text,retryId){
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
  const row=retryId?last:{id:crypto.randomUUID(),side:'out',at:Date.now(),text:clean(text,2000),pending:true};
  valid();
  const sent=retryId?db:await write(db,append(db,thread,row),valid);
  const page=index(sent,thread),history=[...(page.page&&page.rows.length<12?index(sent,thread,page.page-1).rows:[]),...page.rows].slice(-12);
  const user=data.rows.find(r=>r.self)?.fields.name||scope.user;
  return exchange(sent,persona=>smsMessages({persona,recipient:recipient.fields,world:data.context,user,history}),async(raw,guard)=>{
   const incoming={id:crypto.randomUUID(),side:'in',at:Date.now(),text:phoneBody(raw),generated:true};
   const end=page.rows.at(-1);if(end?.id!==row.id)conflict();
   delete end.pending;
   const changes=[];
   if(page.rows.length===PHONE_PAGE_SIZE){
    changes.push(change('page',[thread,page.page],page.rows));page.page++;page.rows=[];
    changes.push(change('head',thread,{page:page.page}));
   }
   page.rows.push(incoming);changes.push(change('page',[thread,page.page],page.rows));
   return index(await write(sent,changes,guard),thread);
  });
 }
 return {
  catalog,current,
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
  fillDirectory:locked(fillDirectory),reply:locked(reply),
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
   await write(db,[change('apps','local',apps.length?{format:PHONE_APP_FORMAT,apps}:undefined)]);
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
   await write(db,changes);
  }),
  async messages(key,contact,page){const db=await read();return index(db,conversation(db,key,contact),page)},
  record:locked(async(key,contact,text,side)=>{
   if(!['out','in'].includes(side))invalid();
   const row={id:crypto.randomUUID(),side,text:clean(text,2000),at:Date.now()};
   const db=await read(true),thread=conversation(db,key,contact);
   if(index(db,thread).rows.at(-1)?.pending)conflict();
   return index(await write(db,append(db,thread,row)),thread);
  }),
  retract:locked(async(key,contact,messageId)=>{
   const db=await read(true),thread=conversation(db,key,contact),p=index(db,thread),last=p.rows.at(-1);
   if(!last||last.generated||last.id!==messageId)conflict();
   p.rows.pop();const changes=[change('page',[thread,p.page],p.rows)];
   if(!p.rows.length&&p.page>0)changes.push(change('head',thread,{page:p.page-1}));
   await write(db,changes);
  }),
  dispose(){disposed=true;controller?.abort()}
 };
}

export function phoneDeskInspection(db){
 if(!db?.state?.tables)return {status:'unavailable'};
 const summary={status:'empty',apps:0,notes:0,pages:0,connections:0,contacts:0,phones:0,addresses:0,pending:0};
 try{
  for(const r of Object.values(db.state.tables[DIRECTORY_TABLE]??{})){
   if(!r.values?.contact_key||!r.values?.name||!r.values?.scope_key)invalid();
   summary.status='available';summary.contacts++;
   if(r.values.phone_number)summary.phones++;
   if(r.values.address)summary.addresses++;
  }
  for(const row of Object.values(db.state.tables[PHONE_PRIVATE_TABLE]??{})){
   const {kind,value}=row.values;
   if(kind==='api')summary.connections++;
   else if(kind==='note')summary.notes++;
   else if(kind==='page'&&Array.isArray(value)){summary.pages++;if(value.at(-1)?.pending)summary.pending++;}
   else if(kind==='apps')summary.apps+=parsePhoneApps(value).length;
   else if(kind!=='head')invalid();
   summary.status='available';
  }
  return summary;
 }catch{return {status:'error',error:'PHONE_DESK_INVALID'}}
}

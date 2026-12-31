// Books own definitions. Matrix owns rows and the minimal storage contract
// needed to replay them when the defining book is not mounted.
import {decode,digest,fail,immutableValue,own} from './common.mjs';
import {readerFieldAllowed} from './archive-reader.mjs';
import {materialFieldAllowed} from './prompt-boundary.mjs';
import {bindRecordFormat} from './record-formats.mjs';

const check=ok=>{if(!ok)fail('BOOK_SCHEMA','请检查包名、DLC_ 表标识、原子字段和取值范围。');};
const conflict=()=>fail('BOOK_CONFLICT','玩法表或字段重名，请核对所属包。');
const incompatible=()=>fail('BOOK_SCHEMA_CHANGE','已保存表的归属或字段约束不兼容。请保留原定义，或使用新的表标识。');
const plain=obj=>obj&&Object.getPrototypeOf(obj)===Object.prototype;
const exact=(data,keys)=>plain(data)&&Object.keys(data).every(k=>keys.includes(k));
const clean=s=>typeof s==='string'&&s.length<=96&&s.trim()===s&&s&&!/[\u0000-\u001f<>]/u.test(s);
export const bookTableId=id=>typeof id==='string'&&id.startsWith('DLC_');
const tableName=id=>bookTableId(id)&&/^DLC_[A-Z][A-Z0-9_]{0,58}$/.test(id);
const safe=s=>s!=='prototype'&&!own(Object.prototype,s);
const recordName=id=>typeof id==='string'&&/^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,95}$/u.test(id)&&safe(id);
const rowKey={key:'row_uuid',label:'稳定记录ID',type:'ID'};
function atomic({id,data}){
 check(exact(data,['table','key','label','type','expression','enum','minimum','maximum','required']));
 const {table,key=id,label=id,type,expression='{x}',required=false,enum:options,minimum,maximum}=data;
 check(table===undefined||tableName(table));
 check(typeof key==='string'&&/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key)&&safe(key)&&
  clean(label)&&typeof required==='boolean'&&readerFieldAllowed(key)&&materialFieldAllowed({key,type}));
 check(['TEXT','LONG_TEXT','NUMBER','INTEGER','BOOL','ENUM'].includes(type));
 const spec={key,label,type,required,expression};
 if(type==='ENUM'){
  check(Array.isArray(options)&&options.length&&options.length<=128&&new Set(options).size===options.length&&
   options.every(v=>clean(v)&&safe(v)&&!['?','~','!','∅','—'].includes(v)));
  spec.enum=options;
 }else check(options===undefined);
 for(const [k,v] of Object.entries({minimum,maximum}))if(v!==undefined){
  check(type==='INTEGER'?Number.isSafeInteger(v):type==='NUMBER'&&Number.isFinite(v));
  spec[k]=v;
 }
 check(minimum===undefined||maximum===undefined||minimum<=maximum);
 check(typeof expression==='string'&&expression.includes('{x}'));
 bindRecordFormat({name:'原子',columns:[{key,expression}],separator:'',template:'{{原子}}'});
 return spec;
}

// A reusable atom can live in a dependency. An attached field can extend
// only its own table. No installed book can mutate another owner's schema.
export function compileBookTables(records){
 const tables=new Map(),atoms=new Map();
 for(const record of records){
  const fields=new Map(),local=new Map();
  for(const dep of record.visible){
   if(dep===record)continue;
   for(const [name,spec] of atoms.get(dep)){
    if(fields.has(name))conflict();
    fields.set(name,spec);
   }
  }
  const attached=new Map();
  for(const row of record.declarations){
   if(row.kind!=='field')continue;
   check(record.version);
   const field=atomic(row),target=row.data.table;
   if(target){
    if(!attached.has(target))attached.set(target,[]);
    attached.get(target).push(field);
   }else{
    if(fields.has(row.id))conflict();
    fields.set(row.id,field);local.set(row.id,field);
   }
  }
  atoms.set(record,local);
  for(const {kind,id,data} of record.declarations){
   if(kind!=='table')continue;
   check(record.version&&tableName(id)&&exact(data,['label','fields'])&&clean(data.label));
   if(tables.has(id))conflict();
   const names=own(data,'fields')?data.fields:[];
   check(Array.isArray(names)&&names.length<=128&&names.every(name=>fields.has(name)));
   const specs=[...names.map(n=>fields.get(n)),...attached.get(id)??[]];
   attached.delete(id);
   check(specs.length>0&&specs.length<=128&&tables.size<128);
   if(new Set(specs.map(f=>f.key)).size!==specs.length)conflict();
   tables.set(id,immutableValue({id,label:data.label,fields:specs,packageId:record.pack.manifest.id,
    version:record.version,book_owner:record.key}));
  }
  check(!attached.size);
 }
 return tables;
}

export function visibleBookTables(record,tables,formats){
 const owners=new Set([...record.visible].map(r=>r.key));
 const allowed=new Map([...tables].filter(([,t])=>owners.has(t.book_owner)));
 const lookup=(table,key)=>{
  const spec=allowed.get(table)?.fields.find(f=>f.key===key);
  if(!spec)fail('BOOK_REFERENCE','玩法表或字段不可用，请检查依赖声明。');
  return spec;
 };
 for(const table of allowed.values()){
  const name='原子',slot=JSON.stringify([table.id,name]);
  if(formats.has(slot))conflict();
  formats.set(slot,{name,columns:table.fields.map(({key,expression})=>({key,expression})),separator:'，',template:'{{原子}}'});
 }
 for(const owner of record.visible)for(const m of owner.book.macros){
  if(bookTableId(m.table)){
   if(!allowed.has(m.table))fail('BOOK_REFERENCE','请先声明玩法表的来源包。');
   if(m.field)lookup(m.table,m.field);
  }
  if(bookTableId(m.via?.table))lookup(m.via.table,m.via.field);
 }
 for(const {kind,data} of [...record.visible].flatMap(r=>r.declarations)){
  if(kind==='form'&&bookTableId(data.table))for(const c of data.columns)lookup(data.table,c.key);
  if(kind==='assignment'&&bookTableId(data.table))check(allowed.has(data.table));
 }
 return allowed;
}

// Dormant storage contracts are never material for prompts. Only a live
// projection exposes the table to the approved reader and its field checks.
export function tableProjection(snapshot,tables){
 if(!tables?.size)return snapshot;
 const schema={...snapshot.state.schema};
 for(const [id,t] of tables){
  schema[id]={id,label:t.label,sheet:t.label,book_owner:t.book_owner,fields:[rowKey,...t.fields]};
 }
 return {...snapshot,state:{...snapshot.state,schema}};
}
function contract(f){
 const {key,type,required,minimum,maximum,enum:options}=f;
 return {key,type,...(required?{required}:{}),...(minimum!==undefined?{minimum}:{}),
  ...(maximum!==undefined?{maximum}:{}),...(options?{enum:options}:{})};
}
export function validateStoredTables(state,tables){
 for(const [id,t] of tables){
  const old=state.schema?.[id];
  if(!old){
   if(own(state.tables??{},id))incompatible();
   continue;
  }
  if(old.book_owner!==t.book_owner||old.prompt_omit!==true||!Array.isArray(old.fields))incompatible();
  const remaining=new Map(t.fields.map(f=>[f.key,f]));
  for(const field of old.fields){
   if(field.key==='row_uuid')continue;
   const next=remaining.get(field.key);
   if(!next||digest(contract(next))!==digest(contract(field)))incompatible();
   remaining.delete(field.key);
  }
  if([...remaining.values()].some(f=>f.required)&&Object.keys(state.tables[id]??{}).length)incompatible();
 }
}

export function tablePage(snapshot,program,stamp,id,options={}){
 const tables=[...program.tables.values()],base={contextKey:snapshot.contextKey,revision:snapshot.revision,stamp,tables:structuredClone(tables)};
 if(id===undefined){
  if(!tables.length||!options?.limit)return base;
  id=tables[0].id;
 }
 const table=program.tables.get(id);
 if(!table)fail('BOOK_ACCESS','此表尚未在当前故事启用。');
 const {offset=0,limit=Number.MAX_SAFE_INTEGER,query='',recordId:target}=options;
 check(target===undefined||recordName(target));
 check(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>0&&typeof query==='string');
 const search=query.trim().toLowerCase(),rows=[];
 let total=0;
 const records=snapshot.state.tables[id]??{};
 for(const recordId of target===undefined?Object.keys(records):own(records,target)?[target]:[]){
  const row=records[recordId];
  if(search&&![recordId,...table.fields.map(f=>row.values[f.key])].some(v=>v!=null&&String(v).toLowerCase().includes(search)))continue;
  if(total++<offset||rows.length>=limit)continue;
  const values=Object.fromEntries(table.fields.filter(f=>own(row.values,f.key)).map(f=>[f.key,row.values[f.key]]));
  rows.push({recordId,values:structuredClone(values)});
 }
 return {...base,tableId:id,total,rows};
}

export function planTableWrite(program,changes){
 const schema=new Map(),writes=new Map();
 check(Array.isArray(changes)&&changes.length>0&&changes.length<=512);
 for(const change of changes){
  check(exact(change,['tableId','recordId','values','create']));
  const {tableId,recordId,values,create=false}=change,table=program.tables.get(tableId);
  if(!table)fail('BOOK_ACCESS','只能修改本故事已启用的玩法表。');
  check(recordName(recordId)&&typeof create==='boolean'&&plain(values)&&Object.keys(values).length);
  if(!schema.has(tableId))schema.set(tableId,{id:tableId,label:tableId,book_owner:table.book_owner,prompt_omit:true,
   fields:[rowKey,...table.fields.map(contract)]});
  const address=JSON.stringify([tableId,recordId]);
  if(!writes.has(address))writes.set(address,{tableId,recordId,create,values:{}});
  const patch=writes.get(address);
  patch.create||=create;
  for(const [key,raw] of Object.entries(values)){
   const field=table.fields.find(f=>f.key===key);
   check(field&&(raw===null||['number','boolean','string'].includes(typeof raw)));
   if(typeof raw==='string'){
    check(raw.length<=65536);
    if(['INTEGER','NUMBER'].includes(field.type))check(/^[+-]?\d+(?:\.\d+)?$/.test(raw.trim()));
   }
   const [value,status]=decode(raw,field);
   check(status==='known'||raw===null);
   if(own(patch.values,key)&&patch.values[key]!==value)conflict();
   patch.values[key]=value;
  }
 }
 return {schema:[...schema.values()],changes:[...writes.values()]};
}

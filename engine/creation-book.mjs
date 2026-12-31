import {digest,fail,stable} from './common.mjs';
import {parseProgramEntry,parseWorldbookProgram} from './worldbook-program.mjs';
import {foundationChoices} from './worldbook-foundation.mjs';

// A manuscript owns an array of authored extension sources. Rebuild native
// entries from that list alone. Never serialize the atelier or its records.
const check=(ok,message='请检查玩法世界书的条目和版本。')=>{if(!ok)fail('GENESIS_BOOK_FORMAT',message);};
const guard=ok=>{if(!ok)fail('GENESIS_BOOK_STALE','当前故事、表单或选书已变，请重开写卡台再核对。');};
const refuse=message=>fail('GENESIS_BOOK_WRITE',message);
export const creationBookLimit=2*1024*1024;

// A starter is an ordinary editable dependency. Native columns, current
// values and triggering prose never enter its source.
function preset(id){
 check(foundationChoices.some(choice=>choice.id===id),'请选择内置基础书。');
 const manifest={version:'1.0.0',dependencies:[{id,range:'>=1.0.0 <2.0.0'}]};
 const name=id.replace(/^tisya\./,'my.foundation.');
 return [{content:'@tisya/1\n@define 基础\n@package '+name+' '+JSON.stringify(manifest),disable:false}];
}

export function creationBook(pages){
 check(Array.isArray(pages)&&pages.length>0&&pages.length<=128,'每册可编写 1 到 128 条扩展记录。');
 let size=0;
 const entries={};
 for(const [uid,page] of pages.entries()){
  const {content,disable=false}=page??{};
  check(typeof content==='string'&&typeof disable==='boolean'&&(size+=content.length)<=262144);
  const item=parseProgramEntry({content});
  check(item,'每条首行请填写 @tisya/1。');
  entries[uid]={uid,displayIndex:uid,content,comment:item.id,disable,key:[],keysecondary:[],constant:false,
   selective:true,selectiveLogic:0,order:100,position:0,excludeRecursion:true,preventRecursion:true,probability:100,useProbability:true};
 }
 const parsed=parseWorldbookProgram({name:'creation',entries:Object.values(entries)});
 const pack=parsed.declarations.find(d=>d.kind==='package');
 check(pack&&typeof pack.data.version==='string'&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(pack.data.version)&&
  pack.data.version.length<=100,'请在一条已启用的定义里填写 @package 包名 {"version":"1.0.0"}。');
 const full='Tisya-'+pack.id+'-'+pack.data.version;
 const name=full.length>120?full.slice(0,88)+'-'+digest(full).slice(0,24):full;
 return {name,book:{entries}};
}

export function builtinCreationBook(){
 return creationBook([
  {content:`@tisya/1
@define 守灯
@package harbor.light {"version":"1.0.0"}
@table DLC_LIGHTHOUSE {"label":"灯塔值班簿"}
@field 灯油 {"table":"DLC_LIGHTHOUSE","key":"hours","label":"可燃时数","type":"INTEGER","minimum":0,"required":true,"expression":"{x}小时"}
@field 值班人 {"table":"DLC_LIGHTHOUSE","key":"keeper","label":"守灯人","type":"TEXT"}
@macro 余油 {"table":"DLC_LIGHTHOUSE","recordId":"lamp","subject":"record","field":"hours","mode":"value"}`},
  {content:`@tisya/1
@entry 灯明
@when {"macro":"余油","compare":"gte","value":"1"}
---
灯油还能支撑 {{余油}} 小时。每隔半分钟，窗框的影子就扫过值班簿一次。`},
  {content:`@tisya/1
@entry 灯灭
@when {"macro":"余油","compare":"eq","value":"0"}
---
灯灭了。远处有艘船还照着旧节拍，向岸上打灯语。`}
 ]).book;
}

// Only native program entries can make the round trip. Refuse mixed content
// instead of silently dropping private pages or re-enabling disabled prose.
export function creationPages(text){
 check(typeof text==='string'&&text.length<=creationBookLimit);
 let data;
 try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{check(false,'无法读取玩法世界书 JSON。');}
 check(data?.entries&&typeof data.entries==='object'&&!Array.isArray(data.entries));
 const pages=Object.values(data.entries).map(row=>{
  check(row&&typeof row.content==='string'&&row.extensions?.tisyaWorldbook?.condition?.mode!=='external'&&
   !row.constant&&!row.key?.length&&!row.keysecondary?.length,'请选用纯玩法书。普通条目和外部触发请在世界书管理里编辑。');
  return {content:row.content,disable:row.disable??false};
 });
 creationBook(pages);
 return pages;
}

// Copy one approved group, checking both recorded and authored values. Never
// substitute discussion, a hidden field or an unreviewed convenience default.
function planRecord(edition,index,recordId,page){
 const row=edition?.records?.[index],table=page.tables.find(t=>t.id===row?.tableId);
 guard(table&&edition.draft?.approved&&row.book?.packageId===table.packageId&&row.book.version===table.version&&
  row.book.signature===digest(table));
 const {contextKey,revision,stamp}=page;
 const prior=page.rows.find(r=>r.recordId===recordId);
 // The native manuscript retains its full sheet. Never preview a hidden
 // value, or submit a partial group after a row-level permission change.
 const columns=table.native?table.fields.filter(f=>!f.read_only):table.fields;
 if(table.native){
  const approved=columns.filter(f=>Object.hasOwn(row.values,f.key));
  check(approved.length,'本组没有基础书可写入的简表栏位，请在原表维护。');
  if(prior&&(!Array.isArray(prior.readOnly)||approved.some(f=>prior.readOnly.includes(f.key))))
   fail('BOOK_ACCESS','本组含有当前不可写的栏位，请重新核对读写权限。');
 }
 const fields=[],values={};
 for(const f of columns){
  if(!Object.hasOwn(row.values,f.key)){
   guard(!f.required);
   continue;
  }
  const key=table.id+'.'+(row.group===1?'':row.group+'.')+f.key;
  const cell=edition.draft.cells[key];
  guard(cell?.status==='pass'&&typeof cell.value==='string'&&cell.value===edition.values[key]);
  const value=f.type==='BOOL'?cell.value==='true':['INTEGER','NUMBER'].includes(f.type)?Number(cell.value):cell.value;
  guard(row.values[f.key]===value&&(f.type!=='BOOL'||['true','false'].includes(cell.value)));
  if(prior?.values[f.key]===value)continue;
  values[f.key]=value;
  fields.push(f.label+'  '+(prior?JSON.stringify(prior.values[f.key]??null)+' → ':'')+JSON.stringify(value));
 }
 return {fields,title:(prior?'更新':'新建')+'「'+table.label+'」的「'+recordId+'」',
  request:{contextKey,expectedRevision:revision,stamp,operationId:crypto.randomUUID(),
   changes:[{tableId:table.id,recordId,values,create:!prior}]}};
}

export function createCreationBooks({native,config,tables,addForms,assertIdle=()=>{}}){
 const selected=()=>[...(config.read().story?.referenceBooks??[])];
 async function install(pages,replace,current){
  const {name,book}=creationBook(pages);
  const settings=config.read(),names=[...(settings.story.referenceBooks??[])];
  const ensure=()=>{
   const now=config.read();
   guard(current()&&now.contextKey===settings.contextKey&&now.revision===settings.revision);
   assertIdle();
  };
  ensure();
  guard(!replace||names.includes(replace));
  check(!names.includes(name),'当前故事已选中同名书，修改定义后请先提升版本。');
  settings.story.referenceBooks=replace?names.map(x=>x===replace?name:x):[...names,name];
  config.validate?.(settings);
  await tables.preview(replace||name,book);
  ensure();
  const exists=list=>list.some(n=>n.normalize('NFC').toLowerCase()===name.toLowerCase());
  const present=exists(await native.listBooks());
  ensure();
  // Failed configuration saves can leave a new book on disk. Exact retries
  // may attach that book, but must never update it by name.
  if(!present){
   await native.writeBook(name,book,ensure);
   ensure();
   if(!exists(await native.listBooks()))refuse('未确认新书，请核对宿主世界书列表。');
   ensure();
  }
  const saved=await native.readBook(name);
  ensure();
  if(stable(saved)!==stable(book))refuse('同名书内容不同或回读未通过。原书保留，请换包名或提升版本。');
  try{await config.save(settings);}
  catch{refuse('新书已保留，选书保存未获确认，请核对当前故事后重试。');}
  guard(current()&&config.read().contextKey===settings.contextKey&&selected().includes(name));
  try{
   const page=await tables.open();
   return {name,tables:page.tables};
  }
  catch{refuse('选书已保存，表单刷新未完成，请重新打开并检查依赖。');}
 }
 async function write(edition,index,recordId,current,confirm){
  guard(current());
  const row=edition?.records?.[index];
  guard(row?.book&&recordId);
  const page=await tables.read(row.tableId,{recordId});
  guard(current());
  const {title,fields,request}=planRecord(edition,index,recordId,page);
  if(!fields.length)return 'same';
  if(!confirm(title+'？\n'+fields.join('\n')))return 'cancelled';
  guard(current());assertIdle();
  await tables.commit(request);
  return 'written';
 }
 return {limit:creationBookLimit,selected,addForms,install,write,creationBook,creationPages,presets:foundationChoices,preset,
  example:()=>creationPages(JSON.stringify(builtinCreationBook()))};
}

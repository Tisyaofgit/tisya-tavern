// Reference books are mounted projections. Only an explicit dependency
// makes another book's declarations visible. Prose and pools stay private.
import {digest,fail,own} from './common.mjs';
import {orderWorkshopPackages,comparePackageVersions} from './workshop-pack.mjs';
import {bindRecordFormat} from './record-formats.mjs';
import {checkBookProgram} from './record-macros.mjs';
import {compileBookTypes} from './worldbook-types.mjs';
import {bookTableId,compileBookTables,visibleBookTables,tableProjection} from './worldbook-tables.mjs';
import {compileBookSkin} from './worldbook-skin.mjs';
import {compileBookModels} from './worldbook-models.mjs';
import {compileBookReadings,bookTagCatalog,checkBookTerms} from './worldbook-tags.mjs';
import {compileBookState} from './worldbook-state.mjs';

const empty={macros:[],rules:[],templates:[],commands:[]};
const shape=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).every(k=>keys.includes(k));
const check=ok=>{if(!ok)fail('BOOK_DECLARATION','请检查扩展定义、版本号与依赖声明。');};
const conflict=()=>fail('BOOK_CONFLICT','本书、依赖或故事中存在重名的定义，请核对来源。');
const stale=()=>fail('BOOK_EDITION','无法核对本档的扩展版本或状态，请检查原书和存档。');
const token=s=>typeof s==='string'&&s.length<=160&&/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(s);
const release=s=>typeof s==='string'&&s.length<=100&&/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(s);
const unique=names=>{if(new Set(names).size!==names.length)conflict();};
const address=(table,name)=>JSON.stringify([table,name]);
const asTree=node=>node.all||node.any?node:{all:[node]};

function describe(book,position,counts){
 const decl=book.declarations.find(d=>d.kind==='package');
 const manifest=decl?.data;
 if(decl){
  check(shape(manifest,['version','dependencies'])&&release(manifest.version));
  const deps=own(manifest,'dependencies')?manifest.dependencies:[];
  check(Array.isArray(deps)&&deps.length<=31&&deps.every(d=>shape(d,['id','range'])&&token(d.id)&&
   typeof d.range==='string'&&d.range.trim()&&d.range.length<=100));
  unique(deps.map(d=>d.id));
  counts.packages++;
  counts.dependencies+=deps.length;
 }
 // Unnamed books can be freely edited. A versioned book seals its public
 // definitions only; editing a piece of prose does not break its consumers.
 const key=decl?digest(['package',decl.id]):digest(['book',book.name]);
 const version=manifest?.version??null;
 const stamp=decl?digest([book.declarations,book.macros,book.rules]):null;
 const declarations=book.declarations.filter(d=>d.kind!=='package').map(d=>({...d,owner:key}));
 const local={book,position,key,version,stamp,declarations,scope:'story',enabled:true};
 if(decl)local.pack={manifest:{id:decl.id,version,dependencies:manifest.dependencies??[]}};
 return local;
}
function prepare(record,definitions,tables,compiled){
 const base=definitions?.config??empty;
 const macros=[...base.macros],rules=[...(base.rules??[])],calendarFields=[...(base.calendarFields??[])];
 const formats=new Map(definitions?.formats),machines=[],declarations=[];
 for(const owner of record.visible){
  macros.push(...owner.book.macros);
  rules.push(...owner.book.rules.map(row=>({...row,when:asTree(row.when)})));
  declarations.push(...owner.declarations);
 }
 const ids=new Set();
 for(const row of declarations){
  const {kind,id,data}=row;
  const key=kind+' '+id;
  if(ids.has(key))conflict();
  ids.add(key);
  switch(kind){
   case 'calendar':
    check(!own(data,'id'));
    calendarFields.push({id,name:id,...data});
    break;
   case 'formula':
    check(shape(data,['base','steps']));
    macros.push({name:id,mode:'effective',...data});
    break;
   case 'form': {
    check(shape(data,['table','columns','separator'])&&typeof data.table==='string'&&data.table.trim()&&data.table.length<=160);
    const slot=address(data.table,id);
    if(formats.has(slot))conflict();
    const format={name:id,columns:data.columns,separator:data.separator??'，',template:'{{'+id+'}}'};
    // DLC formats are validated once their own visible fields are known.
    if(!bookTableId(data.table))bindRecordFormat(format);
    formats.set(slot,format);
    break;
   }
   case 'state':machines.push(row);break;
   case 'model':case 'object':case 'tag':case 'axis':case 'graph':case 'dimension':case 'locate':case 'type':case 'assignment':case 'table':case 'field':case 'skin':break;
   default:check(false);
  }
 }
 const space=bookTagCatalog(declarations);
 const objects=compileBookModels(declarations,space,compiled);
 macros.push(...objects.macros);
 const visible=visibleBookTables(record,tables,formats,objects.sources);
 unique(rules.map(r=>r.id));
 unique(calendarFields.map(f=>f.id));
 for(const m of macros.slice(base.macros.length)){
  if(['expression','form'].includes(m.mode)){
   const format=formats.get(address(m.table,m.format));
   if(!format||m.mode==='expression'&&!format.columns.some(c=>c.key===m.field))
    fail('BOOK_REFERENCE','请检查本书宏所用简表及字段是否存在。');
  }
 }
 const readings=compileBookReadings(declarations,macros,compiled,space);
 unique([...macros.map(m=>m.name),...machines.map(m=>m.id),...readings.keys(),...objects.readings.keys(),...objects.templates.keys()]);
 for(const call of [...base.commands??[],...base.triggers??[]])if(objects.templates.has(call.name))conflict();
 for(const [name,reading] of objects.readings)readings.set(name,reading);
 const config=checkBookProgram({...base,templates:[],macros,rules,calendarFields},machines.map(m=>m.id),readings);
 const states=machines.map(({id,data,owner})=>{
  const machine=owner===record.key?compileBookState({id,data},config.macros):null;
  return {name:id,owner,machine};
 });
 const classify=compileBookTypes(declarations);
 const projection=snapshot=>classify(tableProjection(snapshot,visible));
 return {...record,config,formats,states,projection,readings,objects:objects.templates,objectNames:objects.names};
}
export function assembleBookDeclarations(parsed,definitions,counts,installed=new Set()){
 const records=parsed.map((book,i)=>describe(book,i,counts));
 const packages=orderWorkshopPackages(records.filter(r=>r.pack));
 const byId=new Map(packages.map(r=>[r.pack.manifest.id,r]));
 const ordered=[...packages,...records.filter(r=>!r.pack)];
 for(const record of ordered){
  // Set identity collapses the shared root of a dependency diamond.
  record.visible=new Set();
  for(const dep of record.pack?.manifest.dependencies??[]){
   for(const item of byId.get(dep.id).visible)record.visible.add(item);
  }
  record.visible.add(record);
  for(const {kind} of record.declarations)counts[kind==='axis'?'axes':kind+'s']++;
 }
 // A user-authored @form is still only a formatting definition. Only
 // forms from the bundled providers offer an editor on an existing table.
 const views=new Map();
 for(const record of ordered){
  const packageId=record.pack?.manifest.id;
  if(!installed.has(packageId))continue;
  for(const {kind,id,data} of record.declarations)if(kind==='form'){
   if(views.has(data.table))conflict();
   views.set(data.table,{id:data.table,format:id,columns:data.columns,book_owner:record.key,
    packageId,version:record.version,native:true});
  }
 }
 const vocabulary=checkBookTerms(ordered);
 const tables=compileBookTables(ordered);
 const skin=compileBookSkin(ordered.flatMap(r=>r.declarations));
 const compiled=new WeakMap();
 return {vocabulary,modules:ordered.map(record=>prepare(record,definitions,tables,compiled)),tables,skin,views};
}

// The only durable index points at committed Matrix receipts. Both the
// index and the receipt belong to the same reversible journal patch.
export function registerBookReceipt(runtime,operationId,turn){
 if(turn.editions){
  const heads=runtime.bookHeads??={};
  for(const key of Object.keys(turn.editions))heads[key]=operationId;
 }
 return turn;
}
function lastEdition(runtime,key){
 const id=runtime.bookHeads?.[key];
 if(id===undefined)return null;
 const receipt=runtime.receipts?.[id],turn=receipt?.result?.bookTurn;
 const saved=turn?.editions?.[key];
 if(typeof id!=='string'||!id.startsWith('worldbook-')||receipt?.operation_id!==id||
    receipt?.status!=='COMMITTED'||!['worldbook-program','worldbook-data'].includes(receipt.result?.source?.kind)||
    !saved||!shape(saved,['version','stamp','nodes'])||!shape(saved.nodes,Object.keys(saved.nodes??{})))stale();
 return saved;
}
// Reopening the same version must recover the same graph. An upgrade may
// carry a cursor forward only when the author kept the occupied node.
export function openBookEdition(book,runtime){
 const {key,version,stamp,states}=book;
 const machines=states.filter(s=>s.machine);
 if(!version&&!machines.length)return null;
 const old=lastEdition(runtime,key);
 if(old&&version){
  if(!release(old.version))stale();
  const delta=comparePackageVersions(version,old.version);
  if(delta<0)fail('BOOK_DOWNGRADE','本档已使用较新版本，请恢复新版或切换到对应存档。');
  if(delta===0&&stamp!==old.stamp)fail('BOOK_VERSION_CONTENT','同版本的定义已改变，请核对原包或提升版本号。');
 }
 if(version&&old?.version===version&&Object.keys(old.nodes).length!==machines.length)stale();
 const labels=new Map(),nodes={};
 for(const {machine:{name,initial,labels:values}} of machines){
  const slot=digest(name),saved=old?.nodes[slot];
  if(version&&old?.version===version&&saved===undefined)stale();
  if(saved!==undefined&&(!shape(saved,['at','hidden'])||typeof saved.at!=='string'||typeof saved.hidden!=='boolean'))stale();
  const label=saved===undefined?initial:values.find(value=>digest(value)===saved.at);
  if(label===undefined)stale();
  labels.set(name,{label,hidden:saved?.hidden??false});
  nodes[slot]={at:digest(label),hidden:saved?.hidden??false};
 }
 // A newer edition can add machines. It cannot silently retire a cursor
 // by deleting its entire definition or replacing it with a different one.
 if(version&&old&&old.version!==version&&Object.keys(old.nodes).some(slot=>!own(nodes,slot)))stale();
 return {labels,data:{version,stamp,nodes},upgrade:!!old&&old.version!==version,
  changed:!old||old.version!==version||digest(old.nodes)!==digest(nodes)};
}

export function stepBookStates(book,edition,frame,advance,outputs,stats){
 if(!edition)return;
 // All machines in the same package observe the same incoming frame.
 // A dependent book then sees the provider's already resolved outputs.
 for(const {machine,name} of book.states)if(machine){
  const {label,hidden}=edition.labels.get(name);
  const next=advance?machine.step(label,frame,stats):hidden?null:label;
  if(advance){
   stats.steps++;
   if(next===null)stats.blocked++;
   else if(next!==label)stats.transitions++;
   edition.data.nodes[digest(name)]={at:digest(next??label),hidden:next===null};
  }
  outputs.set(name,next);
 }
}

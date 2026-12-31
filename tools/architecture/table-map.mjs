// Offline audit of a *blank* workspace. Do not open a user database or
// persist this derived index in the runtime, its cache or the workshop.
import {readFileSync,existsSync} from 'node:fs';
import {resolve,normalize} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import catalog from '../../engine/catalog.json' with {type:'json'};
import {extendMatrixCatalog} from '../../engine/materials.mjs';
import {replyFormOwner} from '../../engine/reply-form-ownership.mjs';
import {genesisForms} from '../../engine/genesis-forms.mjs';
import {foundationChoices} from '../../engine/worldbook-foundation.mjs';
import {compileWorldbooks} from '../../engine/worldbook-runtime.mjs';
import {resolveBookTables,assertNativeWrites} from '../../engine/worldbook-tables.mjs';
import {programOwnedTable,MODEL_CONFIGURATION_TABLES,EXECUTOR_TABLES,EXECUTOR_FIELDS,
 modelTableAllowed,modelWriteFieldAllowed,creationFieldAllowed} from '../../engine/prompt-boundary.mjs';
import {OBJECT_ARCHIVE_TABLES} from '../../engine/object-archive.mjs';
import {PRIVATE_EVIDENCE_TABLES} from '../../engine/character-knowledge.mjs';
import {tableLinks} from './table-links.mjs';
import {tableGuide} from './table-guide.mjs';
import {domainOf,domains,onDemand,separate} from './table-domains.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const distinct=list=>[...new Set(list)].sort();
const sum=(rows,key)=>rows.reduce((n,r)=>n+r[key].length,0);
const pathOf=name=>normalize('engine/'+name+'.mjs').replaceAll('\\','/');

function checkSources(schema,graph,errors){
 const files=new Set(),ids=new Set(Object.keys(schema));
 const routes=Object.fromEntries(Object.entries(domains).map(([name,[note,...sources]])=>{
  const paths=sources.map(pathOf);
  for(const file of paths)files.add(file);
  return [name,{note,paths}];
 }));
 const modules=graph&&new Map(graph.modules.map(row=>[row.file,row.roots]));
 for(const group of [onDemand,separate])for(const {source,declaredIn=source,tables} of group){
  files.add(source);
  const text=readFileSync(resolve(root,declaredIn),'utf8');
  if(modules&&(!modules.has(source)||!!modules.get(source).length!==(group===onDemand)))errors.push('ENTRY_CHANGED '+source);
  for(const id of tables){
   if(ids.has(id))errors.push('DUPLICATE_TABLE '+id);
   ids.add(id);
   if(!text.includes("'"+id+"'")&&!text.includes('"'+id+'"'))errors.push('MISSING_DECLARATION '+id);
  }
 }
 for(const id of PRIVATE_EVIDENCE_TABLES)if(!ids.has(id))errors.push('UNMAPPED_EVIDENCE '+id);
 for(const file of files)if(!existsSync(resolve(root,file)))errors.push('MISSING_ENTRY '+file);
 return routes;
}

function nativeViews(state,errors){
 // Install real providers, not a second list of IDs, types or columns.
 const dependencies=foundationChoices.map(({id})=>({id,range:'*'}));
 const content='@tisya/1\n@define 核对\n@package audit.catalog '+JSON.stringify({version:'1.0.0',dependencies});
 const program=compileWorldbooks([{name:'audit',entries:[{uid:0,content}]}]);
 const views=resolveBookTables(state,program);
 const forms=genesisForms(state,[],{},[...views.values()]).forms;
 for(const [id,view] of views){
  const at=forms.filter(f=>f.id===id);
  if(at.length!==1)errors.push('AUTHOR_FORM_COUNT '+id);
  const [form]=at;
  const keys=view.fields.map(f=>f.key);
  if(new Set(keys).size!==keys.length)errors.push('DUPLICATE_COLUMN '+id);
  for(const field of view.fields){
   const key=field.key;
   if(!form?.bookBinding?.keys.includes(key)||!form.fields.some(f=>f.key===key&&f.type===field.type))
    errors.push('MISSING_AUTHOR_FIELD '+id+'.'+key);
   // No transaction is executed. A default-denied field must be reviewed
   // before advertising it as a freely authorable native column.
   try{assertNativeWrites({state},views,[{tableId:id,recordId:'audit',values:{[key]:null}}]);}
   catch(e){errors.push((e.code??'WRITE_GUARD')+' '+id+'.'+key);}
  }
 }
 return views;
}

export function tableMap(graph){
 const active=extendMatrixCatalog(catalog);
 const {tables}=active,errors=[];
 const base=new Map(catalog.tables.map(t=>[t.id,t.fields]));
 const schema=Object.fromEntries(tables.map(t=>[t.id,t]));
 const state={schema,tables:{},runtime:{}};
 const routes=checkSources(schema,graph,errors);
 if(Object.keys(schema).length!==tables.length)errors.push('DUPLICATE_TABLE');
 for(const [id,fields] of base)for(const f of fields)
  if(!schema[id]?.fields.some(next=>next.key===f.key))errors.push('DROPPED_FIELD '+id+'.'+f.key);
 const {links,unbound,derived,parameters}=tableLinks(active,errors);
 const edges=links.filter(l=>l.type==='table'&&l.from!=='@COMMON');
 const views=nativeViews(state,errors);
 const rows=tables.map(sheet=>{
  const {id,label,fields}=sheet;
  const reply=replyFormOwner(state,id),domain=domainOf(sheet,reply);
  if(!Object.hasOwn(routes,domain))errors.push('MISSING_OWNER '+id);
  const original=base.get(id);
  const added=fields.filter(f=>!original?.some(old=>old.key===f.key)).map(f=>f.key);
  const view=views.get(id);
  const executor=EXECUTOR_TABLES.includes(id);
  const policy=programOwnedTable(id,sheet)?'program':sheet.record_kind?.startsWith('registration_')?'registration':
   MODEL_CONFIGURATION_TABLES.includes(id)?'configuration':executor?'executor':reply;
  const writable=modelTableAllowed(id,sheet)?fields.filter(f=>creationFieldAllowed(f)&&modelWriteFieldAllowed(f,sheet)).length:0;
  return {id,label,domain,policy,reply,source:original?'catalog':'extension',fields:fields.length,added,
   archiveRoot:OBJECT_ARCHIVE_TABLES.includes(id),writable,executorFields:EXECUTOR_FIELDS[id]??[],
   derived:derived.filter(d=>d.from===id),parameters:parameters.filter(p=>p.table===id),
   foundation:view?{id:view.packageId,format:view.format,columns:view.fields.map(f=>f.key)}:null,
   requires:distinct(edges.filter(e=>e.from===id).map(e=>e.to)),usedBy:distinct(edges.filter(e=>e.to===id).map(e=>e.from))};
 });
 const summary={baseTables:base.size,baseFields:sum(catalog.tables,'fields'),tables:tables.length,fields:sum(tables,'fields'),
  addedTables:rows.filter(t=>!base.has(t.id)).length,extended:rows.filter(t=>base.has(t.id)&&t.added.length).length,
  domains:new Set(rows.map(r=>r.domain)).size,program:rows.filter(r=>r.policy==='program').length,
  relations:active.relations.length,derivations:derived.length,parameters:parameters.length,
  edges:edges.length,pairs:sum(rows,'requires'),self:rows.filter(t=>t.requires.includes(t.id)).length,
  common:links.filter(l=>l.from==='@COMMON'&&l.type==='table').length,
  dynamic:links.filter(l=>l.type==='dynamic').length,registry:links.filter(l=>l.type==='registry').length,
  noTarget:unbound.length,forms:views.size,columns:sum([...views.values()],'fields'),
  onDemand:sum(onDemand,'tables'),separate:sum(separate,'tables'),graphChecked:!!graph};
 return {summary,errors,routes,tables:rows,links,unbound,onDemand,separate,
  common:{fields:active.common_fields.map(f=>f.key),derived:derived.filter(d=>d.from==='@COMMON'),parameters:parameters.filter(p=>p.table==='@COMMON')}};
}

export function tableDetail(report,id){
 const table=report.tables.find(t=>t.id===id);
 if(!table)throw Error('UNKNOWN_TABLE '+id);
 return {table,domain:report.routes[table.domain],
  outbound:report.links.filter(l=>l.from===id),inbound:report.links.filter(l=>l.to===id),
  unbound:report.unbound.filter(f=>f.table===id)};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 let graph;
 if(args[0]==='--graph'){
  args.shift();
  graph=JSON.parse(readFileSync(args.shift(),'utf8'));
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
  if(graph.base!==head||execFileSync('git',['status','--porcelain','-uno'],{cwd:root,encoding:'utf8'}).trim())
   throw Error('STALE_MODULE_GRAPH');
 }
 const report=tableMap(graph);
 const {summary,errors}=report;
 if(errors.length||args.length===1&&args[0]==='--check'){
  console.log(JSON.stringify({summary,errors},null,2));
  if(errors.length)process.exitCode=1;
 }else if(args[0]==='--table'&&args.length===2)console.log(JSON.stringify(tableDetail(report,args[1]),null,2));
 else if(args.length===1&&args[0]==='--guide')process.stdout.write(tableGuide(report));
 else if(args.length===0)console.log(JSON.stringify(report,null,2));
 else throw Error('Usage: table-map.mjs [--graph architecture.json] [--check | --table TABLE_ID | --guide]');
}

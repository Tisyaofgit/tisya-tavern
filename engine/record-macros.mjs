import {fail,stableId,immutableValue} from './common.mjs';
import {compileRecordComposition} from './record-composition.mjs';
import {FORMAT_TABLE} from './record-formats.mjs';
import {validateCommand} from './record-commands.mjs';
import {createRecordSource} from './record-source.mjs';

// Formats travel between stories. A binding (including any write destination)
// belongs only to its local story and contractor. Never save an expansion.
export const ROUTES='X_RECORD_ROUTES';
export const routeSchema=()=>({
 id:ROUTES,label:'故事宏与叙事模板',program_owned:true,prompt_omit:true,
 fields:[['row_uuid','ID'],['owner','TEXT'],['story','TEXT'],['program','JSON']]
  .map(([key,type])=>({key,label:key,type,program_owned:true,prompt_omit:true}))
});
const routeId=(owner,story)=>stableId([ROUTES,owner,story]);
const address=(a,b)=>JSON.stringify([a,b]);
const validKey=x=>typeof x==='string'&&x.length<=200&&!!x.trim()&&!Object.hasOwn(Object.prototype,x);
const validName=s=>validKey(s)&&/^[\p{L}\p{N}_-]{1,36}$/u.test(s);
const shape=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).every(k=>keys.includes(k));
const check=(ok,code='MACRO_DEFINITION')=>{if(!ok)fail(code,'请检查宏的名称、绑定和模板引用');};
const blank=()=>({macros:[],templates:[],commands:[]});
const maxEntries=128;

function references(template){
 const names=[];
 const rest=template.replace(/\\[\\{}]|\{\{([^{}]+)\}\}/gu,(_,name)=>{
  if(name)names.push(name);
  return '';
 });
 check(names.length&&!/[{}]/.test(rest),'MACRO_REFERENCE');
 return names;
}

export function checkProgram(input){
 const data=immutableValue(input,'MACRO_DEFINITION');
 check(shape(data,['macros','templates','commands'])&&JSON.stringify(data).length<=131072);
 const {macros,templates,commands}=data;
 for(const items of [macros,commands,templates]){
  check(Array.isArray(items)&&items.length<=maxEntries);
  const names=new Set();
  for(const item of items){
   check(validName(item?.name)&&!names.has(item.name),'MACRO_NAME');
   names.add(item.name);
  }
 }
 const names=new Set(macros.map(m=>m.name));
 for(const m of macros){
  check(shape(m,['name','table','subject','mode','separator','field','recordId','format'])&&
   validKey(m.table)&&['value','expression','form'].includes(m.mode)&&
   (m.separator===undefined||typeof m.separator==='string'&&m.separator.length<=32));
  check(m.subject==='record'?validKey(m.recordId):
   ['player','focus','interaction'].includes(m.subject)&&m.table==='T_CHAR_DOSSIER'&&!m.recordId);
  check(m.mode==='form'||validKey(m.field));
  check(m.mode==='value'||validName(m.format));
 }
 for(const command of commands){
  check(!names.has(command.name),'MACRO_NAME');
  validateCommand(command);
 }
 for(const t of templates){
  check(shape(t,['name','enabled','template'])&&typeof t.enabled==='boolean'&&typeof t.template==='string'&&t.template.length<=8192);
  // This editor exposes named calls only. Never allow internal field aliases,
  // executable commands, native macros or a constant with no binding.
  for(const name of references(t.template))check(names.has(name),'MACRO_REFERENCE');
 }
 return data;
}

export function routeChange(owner,story,program){
 return {tableId:ROUTES,recordId:routeId(owner,story),values:{owner,story,program:checkProgram(program)}};
}
export function checkRouteChange(change,owner,story,previous){
 const v=change.values;
 check(validKey(owner)&&validKey(story)&&!change.remove&&!change.states&&shape(v,['owner','story','program'])&&
  v.owner===owner&&v.story===story&&change.recordId===routeId(owner,story)&&
  (!previous||previous.values.owner===owner&&previous.values.story===story),'MACRO_SCOPE');
 checkProgram(v.program);
}
export function programFor(global,owner,story){
 const table=global.state.tables?.[ROUTES];
 if(!table||!owner||!story)return null;
 const route=table[routeId(owner,story)]?.values;
 return route?.story===story&&route.owner===owner?route.program:null;
}
export function readDefinitions(global,owner,story,{delivery=false}={}){
 const saved=programFor(global,owner,story)??blank(),formats=new Map();
 let config=saved;
 if(delivery){
  const templates=saved.templates.filter(t=>t.enabled);
  if(!templates.length)return null;
  const names=new Set();
  for(const t of templates)for(const name of references(t.template))names.add(name);
  config={templates,macros:saved.macros.filter(m=>names.has(m.name)),commands:[]};
 }
 for(const row of Object.values(global.state.tables?.[FORMAT_TABLE]??{})){
  const v=row.values;
  if(!owner||v.owner!==owner)continue;
  if(!delivery||config.macros.some(m=>m.table===v.table_key&&m.format===v.template.name))
   formats.set(address(v.table_key,v.template.name),v.template);
 }
 return {config,formats};
}

// A saved short form supplies columns and their expressions. Its preview
// wrapper is replaced by the authored narrative template exactly once.
export function compileRecordRoutes(input,formats,{preview=false,strict=false}={}){
 const config=checkProgram(input),columns={},calls=Object.create(null),forms={},bindings=new Map();
 let n=0,missing=0;
 function column({key,expression}){
  const alias='f'+n++;
  columns[alias]={key,expression};
  return alias;
 }
 for(const m of config.macros){
  const format=m.mode==='value'?null:formats.get(address(m.table,m.format));
  const spec=m.mode==='value'?{key:m.field,expression:'{x}'}:format?.columns.find(c=>c.key===m.field);
  const subject='s'+bindings.size;
  const bound=m.mode==='form'?!!format:!!spec;
  if(!bound){
   check(!strict,'MACRO_FORMAT');
   missing++;
  }
  bindings.set(subject,bound?m:null);
  const common={subject,separator:m.separator??'、'};
  if(m.mode==='form'||!bound){
   forms[subject]={parts:bound?format.columns.map(c=>'{'+column(c)+'}'):[],separator:format?.separator??''};
   calls[m.name]={...common,form:subject};
  }else calls[m.name]={...common,field:column(spec),mode:m.mode};
 }
 const parts=config.templates.filter(t=>preview||t.enabled).map(t=>t.template);
 const plan=compileRecordComposition({fields:columns,forms,macros:calls,template:{parts,separator:'\n\n'}});
 return {plan,bindings,missing,templates:parts.length};
}

// All requests in one render use the identical reviewed snapshot, including
// during a swipe. The workspace query dispatcher coalesces physical reads.
// Only the reader-authorized projection can enter the composition service.
export async function renderRecordRoutes(compiled,{snapshot,playerBinding,current,queries}){
 const {plan,bindings,missing,templates}=compiled;
 if(!templates)return {text:'',missing,templates,batches:0,fields:0,reused:0};
 const source=createRecordSource({...snapshot,journal:{scope:{...snapshot.journal?.scope,playerBinding}}});
 const coords=new Map(),specs={},roles=new Map(),rows=new Map();
 let pipeline,reader;
 function resolve(subject){
  if(!roles.has(subject)){
   const m=bindings.get(subject);
   const ids=m?source.resolve(m).map(id=>{
    const key=address(m.table,id);
    rows.set(key,{tableId:m.table,recordId:id});
    return key;
   }):[];
   roles.set(subject,ids);
  }
  return roles.get(subject);
 }
 function permit(id,field,_mode,alias){
  if(!rows.has(id)||!resolve(alias).includes(id))return false;
  const key=address(id,field);
  if(!coords.has(key)){
   const name='p'+coords.size;
   specs[name]={...rows.get(id),field};
   coords.set(key,name);
  }
  return true;
 }
 async function read(id,keys){
  if(!pipeline){
   pipeline=queries({current,bindings:specs,permit:(owner,key,mode)=>
    owner==='MATERIAL'&&mode==='read'&&Object.hasOwn(specs,key)},snapshot,
    ({tableId,recordId,field})=>source.cell(tableId,recordId,field));
   reader=pipeline.bind('MATERIAL');
  }
  const names=keys.map(k=>coords.get(address(id,k)));
  const data=await reader.read(names);
  return Object.fromEntries(keys.map((key,i)=>[key,data[names[i]]]));
 }
 try{
  const {text}=await plan.render({resolve,permit,read,current});
  const report=pipeline?.report();
  return {text,missing,templates,fields:report?.fields??0,batches:report?.batches??0,reused:plan.report().reused};
 }finally{pipeline?.close();}
}

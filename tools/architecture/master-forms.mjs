// Start with the public, uncompiled form master. Only parse data sections.
// No checkout switches, compiler execution, host, book installation or user I/O.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual as same} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {initializeState} from '../../engine/materials.mjs';
import {materialSheetBatch} from '../../tables/foundation/engine.js';
import catalog from '../../engine/catalog.json' with {type:'json'};
import {WORLDLINE_SCHEMA} from '../../engine/worldline-config.mjs';
import {heartSchema,HEART_DEFAULT,HEART_WORLD} from '../../engine/heart-store.mjs';
import {profileSchema} from '../../engine/synthesis-profiles.mjs';
import {journeyClaimSchema} from '../../engine/journey-mail-reviewed.mjs';
import {directorySchema} from '../../engine/phone-directory.mjs';
import {PHONE_DATABASE_SCHEMAS} from '../../engine/phone-database.mjs';
import {replyFormOwner} from '../../engine/reply-form-ownership.mjs';
import {genesisForms} from '../../engine/genesis-forms.mjs';
import {modules,objectParts} from '../../engine/atelier/genesis-catalog.mjs';
import {sheetCatalog} from '../../tables/foundation/catalog.js';
import {tableMap} from './table-map.mjs';
import {normalizeJourneyStatusProfile} from '../../engine/journey-status.mjs';
import {checkViewSources} from './master-views.mjs';
import preferences from '../../engine/preference-options.json' with {type:'json'};
import supplement from '../../masters/runtime-supplement.json' with {type:'json'};

export const masterRevision='586b1fcedc0a0d0b991403ef52528b8d67ffa156';
const root=fileURLToPath(new URL('../../',import.meta.url));
const masterName='缇斯亚_未编译全配置提示词与路径.txt',formName='forms/缇斯亚_全表单未编译全览.txt';
const address=(...parts)=>JSON.stringify(parts);

export function section(text,key){
 const a='\n〖'+key+'起〗\n',b='\n〖'+key+'止〗';
 const start=text.indexOf(a),end=text.indexOf(b);
 if(start<0||end<start+a.length||text.lastIndexOf(a)!==start||text.lastIndexOf(b)!==end)
  throw Error('MASTER_SECTION '+key);
 return text.slice(start+a.length,end);
}

function masterSources(ref){
 if(ref===masterRevision){
  // Even a shallow checkout has the complete reviewed edition. The offline
  // assembler verifies all five digests before returning these two texts.
  const [revision,master,text]=JSON.parse(execFileSync('python3',['tools/master-files.py','--audit'],
   {cwd:root,encoding:'utf8',maxBuffer:32*1024*1024}));
  if(revision!==ref)throw Error('MASTER_REVISION');
  return {master,text};
 }
 if(!/^[a-f0-9]{40}$/.test(ref))throw Error('MASTER_REVISION');
 const blob=path=>execFileSync('git',['cat-file','blob',ref+':'+path],{cwd:root,maxBuffer:32*1024*1024});
 const files=new Map();
 for(const line of blob('SHA256SUMS').toString().trimEnd().split('\n')){
  const [hash,path]=line.split('  ');
  if(!path||files.has(path))throw Error('MASTER_MANIFEST');
  const bytes=blob(path);
  if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error('MASTER_DIGEST '+path);
  files.set(path,bytes.toString());
 }
 if(files.size!==5||!files.has(formName)||!files.has(masterName))throw Error('MASTER_FILES');
 return {text:files.get(formName),master:files.get(masterName)};
}

function readMaster(ref){
 const {master,text}=masterSources(ref);
 const version=/^〖(L\d+) 数据起〗$/m.exec(master)?.[1];
 const book=JSON.parse(section(master,version+' 数据'));
 for(const [tag,key] of [['字段注册','fields'],['表单路由','sheetIndex'],['填写模板注册','write']]){
  if(!same(JSON.parse(section(text,tag)),book[key]))throw Error('MASTER_MISMATCH '+tag);
 }
 const inline=[...text.matchAll(/^键 (\d{4})　.*?　([^　\n]+)\n　填写模板　([^\n]+)$/gm)];
 // The human index groups appended columns with their table. The backing
 // registry preserves declaration order. Compare by stable code, never index.
 const ids=new Set(book.fields.map(f=>f.code));
 if(inline.length!==book.fields.length||inline.some(([,n,id,template],i)=>
  Number(n)!==i+1||!ids.delete(id)||book.write.templates[id]!==template)||ids.size)throw Error('MASTER_INLINE');
 for(const id of Object.keys(book.sheetIndex)){
  if(!text.includes('\n写模板\n'+book.parts[id].text+'\n'))throw Error('MASTER_PART '+id);
 }
 return {version,fields:book.fields,templates:book.write.templates,sheets:book.sheetIndex,part:key=>section(text,key)};
}

// Independent ephemeral union, preserving declaration order. The host still
// registers these schemas only at their normal points of use.
export function unionState(errors){
 const state=initializeState(catalog);
 const extraTables=[],extraColumns=[];
 for(const table of [WORLDLINE_SCHEMA,heartSchema(HEART_DEFAULT),heartSchema(HEART_WORLD),
   profileSchema,journeyClaimSchema,directorySchema,...PHONE_DATABASE_SCHEMAS]){
  const current=state.schema[table.id];
  if(!current){
   state.schema[table.id]=structuredClone(table);
   state.tables[table.id]={};
   extraTables.push({id:table.id,count:table.fields.length});
   continue;
  }
  for(const f of table.fields){
   const prior=current.fields.find(x=>x.key===f.key);
   if(!prior){
    current.fields.push(structuredClone(f));
    extraColumns.push({id:table.id,key:f.key});
   }else if(prior.type!==f.type)errors.push('MASTER_COLUMN_TYPE '+table.id+'.'+f.key);
  }
 }
 return {state,extraTables,extraColumns};
}

export function writeRows(state){
 const batch=materialSheetBatch(state)({operationId:'table-audit',kind:'rows',mode:'revise',task:'main',quoteByParagraph:true});
 const forms=new Map(batch.catalog.templates.map(t=>[t.id,t]));
 // Only emitted lines count. The full catalog also contains internal rows.
 return batch.formSections.map(({tableId:id,text})=>{
  const form=forms.get(id),lines=text.split('\n'),fields=[];
  for(const line of lines.slice(2)){
   const n=Number(/^(\d+)：/.exec(line)?.[1]),key=form.fields.find(f=>f.row===n)?.key;
   if(!key)throw Error('MASTER_ROW '+id);
   fields.push([n,key]);
  }
  return {id,role:replyFormOwner(state,id),code:lines[1],fields,lines};
 });
}

function checkRoutes(state,sheets,native,match,errors){
 const printed=new Map(native.编译全文.map(r=>[r.tableId,r.text.split('\n')]));
 const rows=writeRows(state),differences=[],roles={};
 const destinations=new Map();
 if(rows.length!==Object.keys(sheets).length||rows.length!==printed.size)errors.push('MASTER_SHEETS');
 for(const {id,role,code,fields,lines} of rows){
  const sheet=sheets[id],source=printed.get(id);
  if(!sheet||!source||role!==sheet.role||code!==sheet.code||!same(fields,sheet.fields)){
   errors.push('MASTER_ROUTE '+id);continue;
  }
  const stat=roles[role]??={sheets:0,fields:0};
  stat.sheets++;stat.fields+=fields.length;
  if(lines.length!==source.length||lines[0]!==source[0]||lines[1]!==source[1])errors.push('MASTER_HEADER '+id);
  fields.forEach(([n,key],i)=>{
   destinations.set(address(id,key),(role==='owned'?'随父表':role)+code+n);
   const before=source[i+2],after=lines[i+2];
   if(before===after)return;
   // Register known hint drift without treating a new difference as accepted.
   const variant=before?.replace('是/否,Pn','是/否，段号选填')===after?'condition':
    before?.replace('每组本行末标 | Pn','段号选填')===after?'paragraph':'other';
   if(variant==='other')errors.push('MASTER_HINT '+id+'.'+key);
   differences.push({id,key,row:n,variant});
  });
 }
 for(const t of Object.values(state.schema)){
  if(replyFormOwner(state,t.id)!==native.角色[t.id]?.[0])errors.push('MASTER_OWNER '+t.id);
  for(const f of t.fields)match('库',t.id,f.key,{title:t.label,label:f.label,kind:f.type,row:destinations.get(address(t.id,f.key))??''});
 }
 return {roles,differences};
}

export function keyIndex(fields,errors){
 // An escaped dot in a table name is not a namespace separator.
 const coordinates=new Map(),codes=new Map(),groups=new Map();
 for(const f of fields){
  const id=address(f.tag,f.table,f.key);
  if(coordinates.has(id)||codes.has(f.code))errors.push('MASTER_DUPLICATE '+f.code);
  coordinates.set(id,f);codes.set(f.code,f);
  if(!groups.has(f.tag))groups.set(f.tag,new Map());
  const views=groups.get(f.tag);
  if(!views.has(f.table))views.set(f.table,[]);
  views.get(f.table).push(f);
 }
 return {coordinates,codes,groups};
}


function optionDiff(original,errors){
 const current=structuredClone(preferences.groups);
 const changes=[];
 for(const group of original){
  const active=current.find(g=>g.id===group.id);
  for(const item of group.options){
   const corresponding=active?.options.find(o=>o.id===item.id);
   if(!corresponding||same(item.effect,corresponding.effect))continue;
   changes.push(group.id+'/'+item.id+'.effect');
   corresponding.effect=item.effect;
  }
 }
 if(!same(original,current)||changes.some(id=>id!=='N04/N04-A.effect'))errors.push('MASTER_OPTIONS');
 return changes;
}

export function compareMaster(ref=masterRevision){
 const {version,fields,templates,sheets,part}=readMaster(ref);
 const errors=[],{coordinates,groups,codes}=keyIndex(fields,errors);
 const matched=new Set();
 const match=(tag,id,key,expected)=>{
  const f=coordinates.get(address(tag,id,key));
  if(!f||Object.entries(expected).some(([k,v])=>f[k]!==v)){
   errors.push('MASTER_FIELD '+(f?.code??address(tag,id,key)));return;
  }
  matched.add(f.code);
 };
 const data=key=>JSON.parse(part(key));
 const {state,extraTables,extraColumns}=unionState(errors);
 const raw=data('原始运行表');
 if(!same(raw,Object.values(state.schema))){
  errors.push('MASTER_SCHEMA');
  for(const t of raw)if(!same(t,state.schema[t.id]))errors.push('MASTER_TABLE '+t.id);
 }
 if(!same(data('公共字段'),catalog.common_fields))errors.push('MASTER_COMMON');
 if(!same(data('参数绑定'),state.definition_meta.parameter_bindings))errors.push('MASTER_BINDINGS');
 const {roles,differences}=checkRoutes(state,sheets,data('表单原生来源'),match,errors);
 const cold=initializeState(catalog);
 const {forms,media}=genesisForms(cold);
 for(const t of forms)for(const f of t.fields)
  match('创世',t.id,f.key,{title:t.title,label:f.label,kind:f.type,source:String(f.ref||f.row)});
 for(const f of media.fields)match('声画',media.id,f.key,{label:f.label,kind:f.type});
 for(const t of sheetCatalog().templates)for(const f of t.fields)
  match('基础',t.id,f.key,{title:t.label,label:f.label,kind:f.definition.type,alias:'基础.'+t.label+'.'+f.path.join('.')});
 if(!same(data('基础原件'),{modules,objectParts:[...objectParts.values()],directorySchema}))errors.push('MASTER_OUTLINES');
 for(const [tag,items] of [['手稿',modules],['物稿',objectParts.values()]]){
  for(const t of items)t.labels.forEach((label,i)=>match(tag,t.id,t.id+'_'+i,{title:t.title,label,kind:'TEXT'}));
 }
 for(const f of directorySchema.fields)match('通讯',directorySchema.id,f.key,{label:f.label,kind:f.type});
 for(const binding of state.definition_meta.parameter_bindings.filter(p=>p.table_id==='__COMMON__')){
  const f=catalog.common_fields.find(f=>f.key===binding.field_key);
  match('公共','__COMMON__',f.key,{kind:f.type,source:binding.parameter_key});
 }
 const direct=['库','创世','声画','基础','手稿','物稿','通讯','公共'];
 for(const f of fields){
  if(!Object.hasOwn(templates,f.code))errors.push('MASTER_TEMPLATE '+f.code);
  if(direct.includes(f.tag)&&!matched.has(f.code))errors.push('MASTER_UNPAIRED '+f.code);
 }
 if(codes.size!==Object.keys(templates).length)errors.push('MASTER_TEMPLATE_COUNT');
 const views=checkViewSources(part,fields,errors,matched);
 const options=optionDiff(data('游玩偏好各组原定义'),errors);
 const report=tableMap();
 // Confirm these editor attributes pass the actual validator without
 // claiming that a syntactic column option is a persistent Matrix field.
 const probe={id:'gauge',label:'读数',source:'role',entity_ref:'actor',table:'T_DYN_GLOBAL_GAUGES',
  field:'value',type:'progress',unit:'格',min:0,max:10,visible_if:[],empty:'未填'};
 const profile=normalizeJourneyStatusProfile({id:'audit',sections:[{id:'probe',title:'预览',fields:[probe]}]});
 const controls=Object.keys(profile.sections[0].fields[0]).sort();
 if(!same(controls,[...groups.get('此刻').get('自建').map(f=>f.key)].sort()))errors.push('MASTER_CONTROL');
 const known=new Set(raw.map(t=>t.id));
 const outside=report.onDemand.flatMap(g=>g.tables.filter(id=>!known.has(id)).map(id=>({id,source:g.source,domain:g.domain})));
 if(ref===masterRevision){
  const declared=Object.entries(supplement);
  if(declared.length!==outside.length||outside.some(({id,source})=>supplement[id]?.source!==source)||
    declared.some(([,v])=>!v.kind||!v.scope))errors.push('MASTER_SUPPLEMENT');
 }
 const nativeMaster=fields.filter(f=>f.tag==='库'&&f.row).length;
 if(nativeMaster!==Object.values(roles).reduce((n,g)=>n+g.fields,0))errors.push('MASTER_WRITES');
 errors.push(...report.errors);
 const mounted=[];
 for(const t of report.tables.filter(t=>t.foundation)){
  const {id,foundation}=t,section=sheets[id];
  const source=groups.get('创世').get(id)??[];
  const columns=foundation.columns.map(key=>{
   const n=section?.fields.find(([,name])=>name===key)?.[0];
   const record=coordinates.get(address('库',id,key)),draft=coordinates.get(address('创世',id,key));
   if(!n||!record||!draft||record.kind!==draft.kind||record.label!==draft.label||draft.source!==String(n)||
     record.gate!=='核准'||draft.gate!=='采纳后映射'||differences.some(d=>d.id===id&&d.key===key))
    errors.push('MASTER_FOUNDATION '+id+'.'+key);
   return {key,row:n};
  });
  mounted.push({id,provider:foundation.id,format:foundation.format,fields:t.fields,writes:section?.fields.length,
   code:section?.code,author:source.length,columns});
 }
 // Unmatched authoring coordinates are not suggestions to create columns.
 const drafts=fields.filter(f=>f.tag==='创世');
 const editionOnly=forms.filter(t=>t.phone||t.id==='origin.character.history').map(t=>t.id);
 const draftOnly=[],typeDifferences=[];
 for(const f of drafts){
  const db=coordinates.get(address('库',f.table,f.key));
  if(!db)draftOnly.push(f.code);
  else if(f.kind!==db.kind)typeDifferences.push(f.code);
 }
 const namespaces=[...groups].map(([tag,tables])=>({tag,views:tables.size,keys:[...tables.values()].flat().length,
  checked:[...tables.values()].flat().filter(f=>matched.has(f.code)).length,
  tables:[...tables].map(([id,items])=>({id,title:items[0].title,count:items.length,checked:items.filter(f=>matched.has(f.code)).length}))}));
 const summary={version,ref,views:namespaces.reduce((n,r)=>n+r.views,0),keys:fields.length,namespaces:namespaces.length,
  schemas:raw.length,columns:raw.reduce((n,t)=>n+t.fields.length,0),direct:matched.size,masterOnly:fields.length-matched.size,viewSources:views.sources,
  outside:outside.length,controlProbe:controls.length,onDemand:extraTables.reduce((n,t)=>n+t.count,0),appended:extraColumns.length,
  roles,sheets:Object.keys(sheets).length,writeRows:Object.values(roles).reduce((n,r)=>n+r.fields,0),
  hints:differences.length,affected:new Set(differences.map(d=>d.id)).size,options,
  columnsChecked:mounted.reduce((n,t)=>n+t.columns.length,0)};
 const index=fields.map(({code,tag,table,key,kind,gate,row,source})=>({code,tag,table,key,kind,gate,row,
  verified:matched.has(code),
  ...(tag==='创世'?{authorSource:source,editionOnly:editionOnly.includes(table)}:{}),
  foundation:tag==='库'?mounted.find(t=>t.id===table&&t.columns.some(c=>c.key===key))?.provider:undefined}));
 return {summary,errors,namespaces,extraTables,extraColumns,mounted,differences,editionOnly,draftOnly,typeDifferences,outside,index};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 const report=compareMaster();
 let out=report;
 if(report.errors.length||args.length===1&&args[0]==='--check')out={summary:report.summary,errors:report.errors};
 else if(args.length===2&&args[0]==='--key'){
  out=report.index.find(f=>f.code===args[1]);
  if(!out)throw Error('UNKNOWN_MASTER_KEY');
 }else if(args.length)throw Error('Usage: master-forms.mjs [--check | --key STABLE_CODE]');
 console.log(JSON.stringify(out,null,2));
 if(report.errors.length)process.exitCode=1;
}

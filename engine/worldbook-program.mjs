import {fail,immutableValue,own} from './common.mjs';
import {parseRecordTemplate,validMacroName} from './record-macros.mjs';
import {validRuleId} from './record-triggers.mjs';

// One native entry is one record. Keep the line-oriented header separate
// from the author's prose, including its original line endings and spaces.
const marker='@tisya/1';
export const isProgramEntry=entry=>typeof entry?.content==='string'&&/^[^\S\r\n]*@tisya/i.test(entry.content);
const errors={
 VERSION:'世界书程序首行应为 @tisya/1',
 HEADER:'请检查世界书条目类型、字段和标识',
 DUPLICATE:'世界书程序标识或字段重复',
 DATA:'请使用单行 JSON 对象填写定义或条件',
 NUMBER:'请检查条目概率、权重和顺序',
 BODY:'请检查正文分隔行和条目正文',
 TEMPLATE:'正文仅支持宏、骰子取值、抽取池插值与触发条目的整段概率条件',
 POOL:'抽取池缺少可用的候选定义',
 EXTERNAL:'世界书程序条目请用 @when 指定条件，不能叠加原生外部条件',
 LIMIT:'世界书程序超过容量限制'
};
function invalid(code,line=1){
 fail('BOOK_'+code,errors[code],{line});
}
function unique(set,id,line){
 if(set.has(id))invalid('DUPLICATE',line);
 set.add(id);
}
const object=value=>value&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
function data(text,line){
 let value;
 try{
  value=immutableValue(JSON.parse(text,(key,item)=>{
   if(key==='__proto__'||key==='constructor'||key==='prototype')invalid('DATA',line);
   return item;
  }));
 }catch{invalid('DATA',line);}
 if(!object(value)||!Object.keys(value).length)invalid('DATA',line);
 return value;
}
function number(key,token,line){
 const value=Number(token);
 if(key==='chance'){
  if(!/^\d+(?:\.\d{1,6})?$/.test(token)||value>100)invalid('NUMBER',line);
 }else if(!/^-?\d+$/.test(token)||!Number.isSafeInteger(value)||Math.abs(value)>1000000||key==='weight'&&value<1)
  invalid('NUMBER',line);
 return value;
}

// This one optional wrapper is syntax for the entry's existing chance.
// Only the inner prose reaches splitBody; any inner control tags still fail.
// Keep the original delimiters for form editing, never for evaluation.
const chanceOpen=/^(\s*<%\s*if\s*\(\s*chance\s*\(\s*)([^\s()]+)(\s*\)\s*\)\s*\{\s*%>)/u;
const chanceClose=/<%\s*\}\s*%>\s*$/u;
const breaks=text=>(text.match(/\r\n?|\n/g)??[]).length;

function unwrapChance(row,fields,start){
 const open=chanceOpen.exec(row.body);
 if(!open)return start;
 const line=start+breaks(open[0].slice(0,open[0].indexOf('<%')));
 const close=chanceClose.exec(row.body);
 if(row.kind!=='entry'||!close)invalid('TEMPLATE',line);
 unique(fields,'chance',line);
 row.chance=number('chance',open[2],line);
 row.chanceTags=[open[0],close[0]];
 row.body=row.body.slice(open[0].length,close.index);
 start+=breaks(open[0]);
 if(!row.body.trim())invalid('BODY',start);
 return start;
}

function wrapChance(row,line){
 const tags=row.chanceTags;
 if(row.kind!=='entry'||!Array.isArray(tags)||tags.length!==2||
    ![tags[0],tags[1]].every(tag=>typeof tag==='string'&&tag.length<=8192))invalid('TEMPLATE',line);
 const [head,tail]=tags,open=chanceOpen.exec(head);
 if(open?.[0]!==head||chanceClose.exec(tail)?.[0]!==tail)invalid('TEMPLATE',line);
 if(!Number.isFinite(row.chance))invalid('NUMBER',line);
 const same=number('chance',open[2],line)===row.chance;
 return (same?head:open[1]+row.chance+open[3])+(row.body??'')+tail;
}

// Split only authored pool outlets. Everything else is checked against the
// existing macro grammar and kept verbatim until the authorized render.
function splitBody(row,start){
 const {body,kind}=row,parts=[],picks=[];
 let cursor=0,offset=0,line=start;
 for(const match of body.matchAll(/\\[\\{}]|<%[\s\S]*?%>|<%|%>|\{\{[^{}]*\}\}|\{\{/gu)){
  const token=match[0];
  if(token.startsWith('\\'))continue;
  line+=breaks(body.slice(offset,match.index));
  offset=match.index;
  const pick=/^<%=\s*pick\s*\(\s*(["'])([^"']+)\1\s*\)\s*%>$/u.exec(token);
  if(!pick){
   try{parseRecordTemplate(token);}catch{invalid('TEMPLATE',line);}
   continue;
  }
  if(kind!=='entry'||!validRuleId(pick[2]))invalid('TEMPLATE',line);
  if(picks.length===32)invalid('LIMIT',line);
  if(match.index>cursor)parts.push({text:body.slice(cursor,match.index)});
  parts.push({pool:pick[2]});
  picks.push({pool:pick[2],line});
  cursor=match.index+token.length;
 }
 if(cursor<body.length)parts.push({text:body.slice(cursor)});
 return {parts,picks};
}

// An extension declaration is a named JSON object, never a new executable
// directive. Its consumer validates the schema after dependency resolution.
const declarationKinds=new Set(['package','calendar','formula','form','type','assignment','state','table','field','skin','tag','axis','graph','dimension','locate','model','object']);
function declarationId(kind,id){
 if(typeof id!=='string'||id==='prototype'||own(Object.prototype,id))return false;
 if(kind==='package'||kind==='tag'||kind==='axis'||kind==='graph'||kind==='dimension')return id.length<=160&&/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(id);
 return kind==='formula'||kind==='form'||kind==='state'||kind==='object'||kind==='locate'?validMacroName(id):validRuleId(id);
}
// One optional tag link per authored entry. The tag and its authorized
// source are resolved only when the complete dependency graph is known.
function guide(value,line){
 const link=data(value,line);
 const names=Array.isArray(link.via)?link.via:[link.via];
 if(!Object.keys(link).every(key=>['via','channel','min'].includes(key))||
    !['setting','narrative','aesthetic'].includes(link.channel)||
    !names.length||names.length>16||!names.every(validMacroName)||new Set(names).size!==names.length||
    own(link,'min')&&!(Number.isFinite(link.min)&&link.min>0&&link.min<=100))invalid('DATA',line);
 return link;
}

function readEntry({content},declared=new Set()){
 if(content.length>32768)invalid('LIMIT');
 const separator=/(?:\r\n?|\n)[ \t]*---[ \t]*(?:\r\n?|\n|$)/.exec(content);
 const lines=(separator?content.slice(0,separator.index):content).split(/\r\n?|\n/);
 if(lines[0].trim()!==marker)invalid('VERSION');
 const [type,first,second,...tail]=(lines[1]??'').trim().split(/\s+/);
 const kind=type.slice(1),item=kind==='item',id=item?second:first;
 if(!['@entry','@item','@define'].includes(type)||tail.length||!validRuleId(id)||
    (item?!validRuleId(first):second!==undefined))invalid('HEADER',2);
 const body=separator?content.slice(separator.index+separator[0].length):'';
 const row={kind,id,macros:[],rules:[],body};
 if(item)Object.assign(row,{pool:first,weight:1});
 if(kind==='entry')Object.assign(row,{chance:100,order:0});
 const fields=new Set(),macroLines=new Map(),ruleLines=new Map();
 for(let i=2;i<lines.length;i++){
  const header=lines[i].trim(),line=i+1;
  if(!header)continue;
  const match=/^@([a-z]+)\s+([\s\S]+)$/u.exec(header);
  if(!match)invalid('HEADER',line);
  const [,key,value]=match;
  if(key==='macro'||key==='rule'||declarationKinds.has(key)){
   const decl=/^(\S+)\s+([\s\S]+)$/u.exec(value);
   if(!decl)invalid('HEADER',line);
   if(declarationKinds.has(key)){
    if(kind!=='define'||!declarationId(key,decl[1]))invalid('HEADER',line);
    unique(declared,key==='package'?key:key+':'+decl[1],line);
    if(declared.size>128)invalid('LIMIT',line);
    (row.declarations??=[]).push({kind:key,id:decl[1],data:data(decl[2],line)});
    continue;
   }
   if(!validMacroName(decl[1]))invalid('HEADER',line);
   const name=decl[1],spec=data(decl[2],line),macro=key==='macro';
   const index=macro?macroLines:ruleLines;
   if(index.has(name))invalid('DUPLICATE',line);
   if(index.size===128)invalid('LIMIT',line);
   index.set(name,line);
   if(macro){
    if(own(spec,'name'))invalid('DATA',line);
    row.macros.push({name,...spec});
   }else row.rules.push({id:name,name,when:spec});
   continue;
  }
  if(key==='guide'&&kind!=='define'){
   unique(fields,key,line);
   row.guide=guide(value,line);
   continue;
  }
  if(kind==='define'||!(key==='when'||(item?key==='weight':key==='order'||key==='chance')))invalid('HEADER',line);
  unique(fields,key,line);
  row[key]=key==='when'?data(value,line):number(key,value,line);
 }
 const start=lines.length+2;
 if(kind==='define'){
  if(!row.macros.length&&!row.rules.length&&!row.declarations)invalid('HEADER',2);
  if(body.trim())invalid('BODY',start);
  row.body='';
 }else if(!separator||!body.trim())invalid('BODY',separator?start:start-1);
 if(body.length>8192)invalid('LIMIT',start);
 const proseLine=unwrapChance(row,fields,start);
 return {row,macroLines,ruleLines,...splitBody(row,proseLine)};
}

// Single-record editing deliberately permits unresolved pool references.
export function parseProgramEntry(entry){
 return isProgramEntry(entry)?readEntry(entry).row:null;
}
export function parseWorldbookProgram(book){
 if(typeof book?.name!=='string'||!book.name.trim()||!Array.isArray(book.entries))invalid('HEADER');
 const out={name:book.name,macros:[],rules:[],declarations:[],entries:[],pools:new Map(),definitions:0};
 const ids=new Set(),uids=new Set(),macros=new Set(),rules=new Set(),declared=new Set(),references=[];
 let size=0;
 for(const entry of book.entries){
  if(!isProgramEntry(entry)||entry.disable===true)continue;
  if(entry.extensions?.tisyaWorldbook?.condition?.mode==='external')invalid('EXTERNAL');
  if(!Number.isSafeInteger(entry.uid)||entry.uid<0)invalid('HEADER');
  unique(uids,entry.uid,1);
  size+=entry.content.length;
  if(uids.size>128||size>262144)invalid('LIMIT');
  const {row,macroLines,ruleLines,parts,picks}=readEntry(entry,declared);
  unique(ids,row.id,2);
  for(const [name,line] of macroLines)unique(macros,name,line);
  for(const [id,line] of ruleLines)unique(rules,id,line);
  if(macros.size>128||rules.size>128)invalid('LIMIT');
  out.macros.push(...row.macros);
  out.rules.push(...row.rules);
  if(row.declarations)out.declarations.push(...row.declarations);
  if(row.kind==='define'){out.definitions++;continue;}
  const common={id:row.id,uid:entry.uid,...(row.guide?{guide:row.guide}:{}),...(row.when?{when:row.when}:{}),parts};
  if(row.kind==='item'){
   if(!out.pools.has(row.pool))out.pools.set(row.pool,[]);
   out.pools.get(row.pool).push({...common,weight:row.weight});
  }else{
   out.entries.push({...common,order:row.order,chance:row.chance});
   references.push(...picks);
  }
 }
 for(const {pool,line} of references)if(!out.pools.has(pool))invalid('POOL',line);
 out.entries.sort((a,b)=>a.order-b.order);
 return out;
}

const rowFields=new Set(['kind','id','pool','macros','rules','declarations','guide','when','chance','chanceTags','order','weight','body']);
export function formatProgramEntry(row){
 if(!object(row)||Object.keys(row).some(key=>!rowFields.has(key))||
    !['entry','item','define'].includes(row.kind)||!validRuleId(row.id)||
    (row.kind==='item'?!validRuleId(row.pool):row.pool!==undefined))invalid('HEADER',2);
 const {kind,id,pool,macros=[],rules=[],declarations=[],body=''}=row;
 if(!Array.isArray(macros)||!Array.isArray(rules)||!Array.isArray(declarations)||typeof body!=='string')invalid('DATA');
 if(declarations.length>128)invalid('LIMIT');
 const lines=[marker,'@'+kind+' '+(pool?pool+' ':'')+id];
 function json(value){
  try{return JSON.stringify(immutableValue(value));}catch{invalid('DATA',lines.length+1);}
 }
 for(const decl of declarations){
  if(kind!=='define'||!object(decl)||Object.keys(decl).some(k=>!['kind','id','data'].includes(k))||
     !declarationKinds.has(decl.kind)||!declarationId(decl.kind,decl.id))invalid('HEADER',lines.length+1);
  lines.push('@'+decl.kind+' '+decl.id+' '+json(decl.data));
 }
 for(const macro of macros){
  if(!object(macro)||!validMacroName(macro.name))invalid('HEADER',lines.length+1);
  const {name,...spec}=macro;
  lines.push('@macro '+name+' '+json(spec));
 }
 for(const rule of rules){
  if(!object(rule)||!validMacroName(rule.id)||rule.name!==undefined&&rule.name!==rule.id||
     Object.keys(rule).some(key=>!['id','name','when'].includes(key)))invalid('HEADER',lines.length+1);
  lines.push('@rule '+rule.id+' '+json(rule.when));
 }
 if(row.guide!==undefined)lines.push('@guide '+json(row.guide));
 if(row.when!==undefined)lines.push('@when '+json(row.when));
 // A wrapper pasted into a blank form takes the place of its default 100.
 // Explicit @chance lines in source are always checked by unwrapChance.
 const wrapped=row.chanceTags!==undefined;
 for(const key of ['chance','weight','order'])if(row[key]!==undefined){
  if(key==='chance'&&(wrapped||kind==='entry'&&row.chance===100&&chanceOpen.test(body)))continue;
  if(!Number.isFinite(row[key]))invalid('NUMBER',lines.length+1);
  lines.push('@'+key+' '+row[key]);
 }
 if(wrapped)lines.push('---',wrapChance(row,lines.length+2));
 else if(kind!=='define'||body)lines.push('---',body);
 const content=lines.join('\n');
 readEntry({content});
 return content;
}

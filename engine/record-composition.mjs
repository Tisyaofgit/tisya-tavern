// Data-only record expressions. Only definitions are parsed. The host supplies
// a read-only projection for one audience, purpose, time and workspace visit.
import {narrativeValue} from './narrative-values.mjs';

class CompositionError extends Error {
 constructor(code){super(code);this.code=code;}
}
const check=(ok,code='COMPOSITION_DEFINITION')=>{if(!ok)throw new CompositionError(code);};
const shape=(o,allowed)=>o&&typeof o==='object'&&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null)&&
 (!allowed||Object.keys(o).every(key=>allowed.includes(key)));
const keyOf=s=>typeof s==='string'&&s.length<=512&&!!s.trim();
const name=s=>keyOf(s)&&s.trim()===s&&!/[{}:\\\r\n]/u.test(s);
const syntax=ok=>check(ok,'COMPOSITION_SYNTAX');
const reference=ok=>check(ok,'COMPOSITION_REFERENCE');
const bound=ok=>check(ok,'COMPOSITION_BUDGET');
const units=ok=>check(ok,'COMPOSITION_UNIT');

// Use only for literal text placed in a template by an editor. Field values
// never need escaping and never become syntax.
export function escapeCompositionText(text){
 check(typeof text==='string');
 return text.replace(/[\\{}]/g,ch=>'\\'+ch);
}

function parse(text,expression=false){
 const parts=[];
 let literal='';
 const flush=()=>{if(literal)parts.push(literal);literal='';};
 for(let i=0;i<text.length;){
  const ch=text[i++];
  if(ch==='\\'&&i<text.length&&'\\{}'.includes(text[i])){literal+=text[i++];continue;}
  syntax(ch!=='}');
  if(ch!=='{'){literal+=ch;continue;}
  flush();
  const macro=text[i]==='{';
  if(macro)i++;
  const end=text.indexOf(macro?'}}':'}',i);
  syntax(end>=i);
  const token=text.slice(i,end);
  i=end+(macro?2:1);
  if(expression){
   syntax(!macro&&(token==='x'||token==='单位'));
   parts.push({slot:token});
  }else if(macro){
   syntax(name(token));
   parts.push({macro:token});
  }else{
   const [field,mode='expression',...extra]=token.split(':');
   syntax(!extra.length&&name(field)&&(mode==='value'||mode==='expression'));
   parts.push({field,mode});
  }
 }
 flush();
 return parts;
}

// A missing token suppresses its complete fragment. Prefixes and separators
// are attached only to surviving fragments, never to an inaccessible row.
function join(values,separator,prefix,suffix,budget){
 let text='';
 for(const value of values){
  if(!value)continue;
  const before=text?separator:prefix;
  bound(text.length+before.length+value.length+suffix.length<=budget);
  text+=before+value;
 }
 return text?text+suffix:'';
}

export function compileRecordComposition({fields={},forms={},macros={},template,budget=16384}={}){
 check(shape(fields)&&shape(forms)&&shape(macros));
 bound(Number.isSafeInteger(budget)&&budget>0&&budget<=1048576);
 bound(Object.keys(fields).length+Object.keys(forms).length+Object.keys(macros).length<=4096);
 const columns=new Map(),groups=new Map(),calls=new Map();
 let sourceSize=0,partCount=0;
 function source(text){
  check(typeof text==='string');
  sourceSize+=text.length;
  bound(sourceSize<=1048576);
  return text;
 }
 for(const [alias,field]of Object.entries(fields)){
  check(name(alias)&&shape(field,['key','kind','expression','unit']));
  const {key,kind='scalar',unit,expression='{x}'}=field;
  check(keyOf(key)&&['scalar','number','text','boolean','quote','reference','enum'].includes(kind));
  if(unit!==undefined)units(keyOf(unit));
  const items=parse(source(expression),true);
  if(expression.trim()){
   syntax(items.filter(t=>t.slot==='x').length===1);
   units(items.filter(t=>t.slot==='单位').length<=1);
   if(kind==='quote')units(expression==='{x}'&&unit===undefined);
  }
  const dynamic=items.some(t=>t.slot==='单位');
  const suffix=items.length===2&&items[0].slot==='x'&&typeof items[1]==='string'?items[1].trim():'';
  if(unit&&!dynamic&&suffix)units(suffix===unit);
  columns.set(alias,{key,kind,unit,dynamic,suffix,items:expression.trim()?items:[]});
 }
 function group(raw){
  if(typeof raw==='string')raw={parts:[raw]};
  check(shape(raw,['parts','separator','prefix','suffix'])&&Array.isArray(raw.parts));
  partCount+=raw.parts.length;bound(partCount<=8192);
  const {separator='',prefix='',suffix=''}=raw;
  const parts=Array.from(raw.parts,part=>{
   if(typeof part==='string')part={text:part};
   check(shape(part,['text','required'])&&typeof (part.required??false)==='boolean');
   return {required:part.required===true,items:parse(source(part.text))};
  });
  return {parts,separator:source(separator),prefix:source(prefix),suffix:source(suffix)};
 }
 for(const [alias,form]of Object.entries(forms)){
  check(name(alias));
  groups.set(alias,group(form));
 }
 for(const [alias,spec]of Object.entries(macros)){
  check(name(alias)&&shape(spec,['subject','separator','form','field','mode','template']));
  const {subject,separator='、',form,field,mode='expression'}=spec;
  check(subject===undefined||name(subject));
  check(['form','field','template'].filter(k=>Object.hasOwn(spec,k)).length===1);
  check(Object.hasOwn(spec,'field')||spec.mode===undefined);
  let body;
  if(Object.hasOwn(spec,'form')){
   reference(groups.has(form));
   body=groups.get(form);
  }else if(Object.hasOwn(spec,'field')){
   reference(columns.has(field));
   check(mode==='value'||mode==='expression');
   body={parts:[{items:[{field,mode}]}],separator:'',prefix:'',suffix:''};
  }else body=group(spec.template);
  calls.set(alias,{subject,body,separator:source(separator)});
 }
 const root=group(template);
 // Check the whole declaration graph, including unused named definitions.
 const visiting=new Set(),heights=new Map();
 function inspect(body){
  check(!visiting.has(body),'COMPOSITION_CYCLE');
  if(heights.has(body))return heights.get(body);
  bound(visiting.size<32);
  visiting.add(body);
  let height=1;
  for(const {items}of body.parts)for(const token of items){
   if(typeof token==='string')continue;
   if(token.field)reference(columns.has(token.field));
   else{
    reference(calls.has(token.macro));
    height=Math.max(height,1+inspect(calls.get(token.macro).body));
   }
  }
  bound(height<=32);
  visiting.delete(body);heights.set(body,height);
  return height;
 }
 inspect(root);
 for(const body of groups.values())inspect(body);
 for(const {body}of calls.values())inspect(body);

 const counts={renders:0,reads:0,fields:0,reused:0,omitted:0,failed:0};
 async function render({subject,resolve,permit,read,current,includePart,separate=false}={}){
  counts.renders++;
  try{
   check([current,permit,read].every(fn=>typeof fn==='function'));
   check(subject===undefined||keyOf(subject));
   const guard=()=>{
    let valid=false;
    try{valid=current()===true;}catch{}
    check(valid,'COMPOSITION_STALE');
   };
   guard();
   const roles=new Map(),requests=new Map(),grants=new Map(),loaded=new Map();
   let nodes=0;
   function subjects(alias){
    check(typeof resolve==='function');
    const selected=resolve(alias);
    const ids=selected==null?[]:Array.isArray(selected)?[...selected]:[selected];
    bound(ids.length<=256);
    check(ids.every(keyOf),'COMPOSITION_READ');
    return ids;
   }
   function resolveOnce(alias){
    if(!roles.has(alias))roles.set(alias,subjects(alias));
    return roles.get(alias);
   }
   function plan(body,id,alias){
    nodes+=1+body.parts.length;bound(nodes<=8192);
    const parts=body.parts.map(({required,items})=>({required,items:items.map(token=>{
     bound(++nodes<=8192);
     if(typeof token==='string')return token;
     if(token.macro){
      const call=calls.get(token.macro);
      if(!call.subject)return plan(call.body,id,alias);
      const parts=resolveOnce(call.subject).map(person=>({items:[plan(call.body,person,call.subject)]}));
      return {parts,separator:call.separator,prefix:'',suffix:''};
     }
     const column=columns.get(token.field),{key}=column;
     if(!id||token.mode==='expression'&&!column.items.length)return null;
     const access=JSON.stringify([id,key,token.mode,alias]);
     if(!grants.has(access)){
      const allowed=()=>permit(id,key,token.mode,alias)===true;
      if(!allowed())return null;
      grants.set(access,allowed);
     }
     if(!requests.has(id))requests.set(id,new Set());
     const keys=requests.get(id);
     if(keys.has(key))counts.reused++;
     else{keys.add(key);counts.fields++;}
     return {id,column,mode:token.mode};
    })}));
    return {...body,parts};
   }
   // Choose whole root fragments before collecting their subjects or fields.
   // The compiled declaration stays immutable across previews and transfers.
   const selected=includePart?{...root,parts:root.parts.filter((_,i)=>includePart(i)===true)}:root;
   const tree=plan(selected,subject);
   bound(requests.size<=256);
   function verify(){
    guard();
    for(const [alias,ids]of roles){
     const now=subjects(alias);
     check(now.length===ids.length&&ids.every((id,i)=>now[i]===id),'COMPOSITION_STALE');
    }
    for(const valid of grants.values())check(valid(),'COMPOSITION_STALE');
    guard();
   }
   // Issue all projections in one turn so the workspace reader can merge
   // them. No row, derived inputs or historical text are stored in the plan.
   verify();
   await Promise.all([...requests].map(async([id,keys])=>{
    guard();counts.reads++;
    const row=await read(id,[...keys]);
    guard();
    if(row!=null)check(shape(row),'COMPOSITION_READ');
    loaded.set(id,row);
   }));
   verify();

   function fieldText({column,id,mode}){
    const row=loaded.get(id),{key,kind,unit,dynamic,suffix,items}=column;
    const cell=row&&Object.hasOwn(row,key)?row[key]:null;
    if(!cell||!['known','derived'].includes(cell.state))return '';
    const display=kind==='reference'||kind==='enum';
    const value=display||kind==='scalar'&&mode==='expression'&&cell.display!=null?cell.display:cell.value;
    if(value==null||typeof value==='string'&&!value.trim())return '';
    if(display||kind==='text'||kind==='quote'){if(typeof value!=='string')return '';}
    else if(kind==='number'){if(!Number.isFinite(value))return '';}
    else if(kind==='boolean'){if(typeof value!=='boolean')return '';}
    else if(!Number.isFinite(value)&&typeof value!=='string'&&typeof value!=='boolean')return '';
    const raw=String(value);
    if(mode==='value')return raw;
    const given=cell.unit;
    if(given!=null)units(keyOf(given)&&(!unit||unit===given));
    if(dynamic&&!given&&!unit)return '';
    if(!dynamic&&suffix&&given)units(suffix===given);
    if(typeof value==='string'&&((unit||dynamic)&&kind!=='quote'||suffix&&value.endsWith(suffix)))units(false);
    return join(items.map(item=>typeof item==='string'?item:item.slot==='x'?narrativeValue(value):given??unit),'','','',budget);
   }
   // Keep root boundaries for authorized API selections. A separator can
   // occur inside a field value, so rendered text is never split or parsed.
   const segments=separate?[]:null;
   function compose(body){
    const chunks=[];let size=0;
    for(const {items,required}of body.parts){
     let text='',previous=null;
     for(const item of items){
      const value=typeof item==='string'?item:!item?'':item.column?fieldText(item):compose(item);
      if(!value){text='';break;}
      if(typeof item==='string'&&previous?.column&&previous.mode!=='value'){
       const {suffix,unit,dynamic}=previous.column;
       const end=dynamic?loaded.get(previous.id)?.[previous.column.key]?.unit??unit:suffix;
       if(end&&item.startsWith(end))units(false);
      }
      bound(text.length+value.length<=budget);
      text+=value;previous=item;
     }
     // A batch of tool results is not a single prompt. Each selected
     // result and every nested model still has its own text budget.
     if(segments&&body===tree){
      segments.push(text.trim()?text:null);
      if(!text.trim())counts.omitted++;
      continue;
     }
     if(!text.trim()){
      counts.omitted++;
      if(required)return '';
     }else{
      size+=text.length+(chunks.length?body.separator.length:body.prefix.length+body.suffix.length);
      bound(size<=budget);
      chunks.push(text);
     }
    }
    return chunks.length?body.prefix+chunks.join(body.separator)+body.suffix:'';
   }
   const text=compose(tree);
   verify();
   return segments?{text,segments}:{text};
  }catch(error){
   counts.failed++;
   if(error instanceof CompositionError)throw error;
   throw new CompositionError('COMPOSITION_READ');
  }
 }
 return Object.freeze({render,report:()=>({...counts})});
}

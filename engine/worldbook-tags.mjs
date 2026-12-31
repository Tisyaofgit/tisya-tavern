// A book contributes names and projections, never object data or permissions.
// Only already authorized, single-value macro inputs can supply a reading.
import {fail,own} from './common.mjs';
import {singleSubject} from './record-subjects.mjs';
import {createTagSpace,builtinSpace} from './tag-space.mjs';
import builtin from '../data/tag-system/builtin.json' with {type:'json'};

const check=ok=>{if(!ok)fail('BOOK_DECLARATION','请核对维度、标签、坐标组、定位方式及引用的单值宏。');};
const plain=o=>o&&Object.getPrototypeOf(o)===Object.prototype;
const shape=(o,keys)=>plain(o)&&Object.keys(o).every(k=>keys.includes(k));
const text=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=80&&!/[<>{}\u0000-\u001f]/u.test(s);
const prose=s=>typeof s==='string'&&s.trim()&&s.length<=1024&&!/[\u0000-\u001f]|\{\{|<%/u.test(s);
const channels=['setting','narrative','aesthetic'];
const aliases=a=>Array.isArray(a)&&a.length<=16&&a.every(text);
const mark=(seen,key)=>{
 if(seen.has(key))fail('BOOK_CONFLICT','标签或坐标组的定义与可见来源重名。');
 seen.add(key);
};

function catalog(rows){
 if(!rows.some(r=>r.kind==='tag'||r.kind==='axis'||r.kind==='dimension'))return builtinSpace;
 const dimensions=[],tags=[...builtin.tags],axes=[...builtin.axes],poles=[...builtin.poles];
 const names=items=>new Set(items.flatMap(x=>[x.id,x.label,...(x.aliases??[])]));
 const tagNames=names(tags),axisNames=names(axes),poleNames=names(poles);
 for(const {kind,id,data:d} of rows){
  if(kind==='dimension'){
   check(shape(d,['label','aliases','unit','min','max'])&&text(d.label));
   dimensions.push({id,...d});
   continue;
  }
  if(kind!=='tag'&&kind!=='axis')continue;
  const keys=kind==='tag'?['label','aliases','profile','summary','tendency']:['label','aliases','x','y','quadrants'];
  check(text(id)&&shape(d,keys)&&text(d.label)&&(!own(d,'aliases')||aliases(d.aliases)));
  for(const key of new Set([id,d.label,...(d.aliases??[])]))mark(kind==='tag'?tagNames:axisNames,key);
  if(kind==='tag'){
   for(const field of ['summary','tendency'])if(own(d,field))check(prose(d[field]));
   tags.push({id,...d});
   continue;
  }
  // A pole ID is independent of its display name. An axis can also refer
  // to an existing pole by stable ID, without re-declaring the underlying value.
  const axis={id,label:d.label,aliases:d.aliases??[],independent:true};
  const used=new Set(),labels={};
  for(const dim of ['x','y']){
   check(shape(d[dim],['negative','positive']));
   axis[dim]={};labels[dim]=[];
   for(const sign of ['negative','positive']){
    const def=d[dim][sign];
    let pole;
    if(typeof def==='string'){
     pole=poles.find(p=>p.id===def);
     check(pole);
    }else{
     check(shape(def,['id','label','aliases'])&&text(def.id)&&text(def.label)&&(!own(def,'aliases')||aliases(def.aliases)));
     for(const key of new Set([def.id,def.label,...(def.aliases??[])]))mark(poleNames,key);
     pole={...def,axis:id};
     poles.push(pole);
    }
    mark(used,pole.id);
    labels[dim].push(pole.label);
    axis[dim][sign]=pole.id;
   }
  }
  const pairs=labels.x.flatMap(x=>labels.y.map(y=>x+'×'+y));
  check(!own(d,'quadrants')||shape(d.quadrants,pairs)&&Object.values(d.quadrants).every(text));
  axes.push({...axis,quadrants:d.quadrants??{}});
 }
 try{return createTagSpace({...builtin,tags,poles,axes,dimensions});}
 catch(error){
  if(['DIMENSION_PROFILE','DIMENSION_DEFINITION'].includes(error.code))check(false);
  throw error;
 }
}

function decode(value){
 if(typeof value!=='string'||value.length>32768)return null;
 try{
  const v=JSON.parse(value);
  return plain(v)||Array.isArray(v)?v:null;
 }catch{return null;}
}

function reading(data,space,macros){
 const refs=new Set();
 let required=refs;
 function input(name){
  const m=macros.get(name);
  check(m?.mode==='value'&&singleSubject(m.subject));
  required.add(name);
  return name;
 }
 const projection=(type,read)=>({type,refs,read:values=>{
  for(const key of refs)if(!values.has(key))return null;
  return read(values);
 }});
 function vector(plan,fields){
  check(plain(fields));
  const bindings=new Map();
  for(const [key,macro] of Object.entries(fields)){
   const id=space.dimensions.resolve(key);
   check(plan.ids.includes(id)&&!bindings.has(id));
   bindings.set(id,input(macro));
  }
  check(bindings.size===plan.ids.length);
  return values=>Object.fromEntries([...bindings].map(([id,name])=>[id,values.get(name)]));
 }
 function ranked(key,max,read){
  const tag=space.resolveTag(key),selected=own(data,'channels')?data.channels:channels;
  check(tag&&Array.isArray(selected)&&selected.every(c=>channels.includes(c))&&new Set(selected).size===selected.length);
  return {...projection('number',read),tag,max,channels:selected};
 }
 // Both single readings and ranked queries share the same compiled
 // metric. A candidate supplies only the field names for its own record.
 if(own(data,'comparison')||own(data,'profile')){
  const comparing=own(data,'comparison'),trend=comparing&&data.comparison?.mode==='trend';
  const selector=comparing?'comparison':'profile';
  const query=own(data,'candidates');
  const keys=query?['candidates','order','topK','min','max']:
   ['values',...(trend?['at','history']:comparing?[]:['channels'])];
  check(shape(data,[selector,...keys,...(comparing&&!trend?['reference']:[])]));
  let plan;
  try{plan=comparing?space.dimensions.compare(data.comparison):space.profile(data.profile);}
  catch(error){if(error.code==='DIMENSION_COMPARISON')check(false);throw error;}
  check(plan);
  const reference=comparing&&!trend?vector(plan,data.reference):null;
  function candidate(spec){
   const current=vector(plan,trend?spec?.values:spec);
   if(!trend)return (values,shared)=>({current:current(values),reference:shared});
   // Each sample binds the time and the value separately. No scanning
   // other stories or substituting nearby points for unreadable samples.
   const at=input(spec.at);
   check(Array.isArray(spec.history)&&spec.history.length>=2&&spec.history.length<=1024);
   const history=spec.history.map(row=>{
    check(shape(row,['at','values']));
    return {at:input(row.at),read:vector(plan,row.values)};
   });
   return values=>({current:{at:values.get(at),values:current(values)},
    reference:history.map(row=>({at:values.get(row.at),values:row.read(values)}))});
  }
  if(query){
   const {order='desc',topK=1,candidates}=data;
   check(plain(candidates)&&['asc','desc'].includes(order)&&Number.isInteger(topK)&&topK>=1&&topK<=64);
   const min=own(data,'min')?data.min:plan.min??Number.MIN_VALUE,max=own(data,'max')?data.max:plan.max??100;
   check(Number.isFinite(min)&&Number.isFinite(max)&&min>=(plan.min??0)&&max<=(plan.max??100)&&min<=max);
   const names=Object.keys(candidates);
   check(names.length>0&&names.length<=64);
   const readers=new Map(),sharedFields=[...refs];
   for(const name of names){
    check(text(name)&&!name.includes('、')&&(!trend||shape(candidates[name],['at','values','history'])));
    required=new Set();
    const read=candidate(candidates[name]);
    readers.set(name,{read,fields:[...required]});
    for(const key of required)refs.add(key);
   }
   // The dispatcher has already checked the rights to each physical field.
   // If one record is inaccessible, only its own score is unknown.
   return {type:'string',refs,read:values=>{
    const present=key=>values.has(key);
    if(!sharedFields.every(present))return null;
    const shared=reference?.(values);
    const hits=plan.search(names,{min,max,topK,order,
     allow:key=>readers.get(key).fields.every(present),
     read:key=>readers.get(key).read(values,shared)});
    return hits.length?hits.map(hit=>hit.key).join('、'):null;
   }};
  }
  const pair=candidate(trend?data:data.values);
  function score(values){
   const p=pair(values,reference?.(values));
   return plan.score(p.current,p.reference);
  }
  return comparing?projection('number',score):ranked(data.profile,100,score);
 }
 if(own(data,'describe')){
  check(shape(data,['describe','part'])&&['summary','tendency',...channels].includes(data.part));
  const direction=space.direction(data.describe);
  check(direction);
  const raw=direction[data.part],value=Array.isArray(raw)?raw.join('\n'):raw;
  return projection('string',()=>value||null);
 }
 if(own(data,'tag')){
  check(shape(data,['tag','from','channels']));
  const tag=space.resolveTag(data.tag),from=input(data.from);
  return ranked(tag,4,values=>space.strength(tag,decode(values.get(from))));
 }
 if(own(data,'dimension')){
  check(shape(data,['dimension','from']));
  const key=space.dimensions.resolve(data.dimension),from=input(data.from);
  check(key);
  return projection('number',values=>space.dimensions.value(key,values.get(from)));
 }
 const single=own(data,'pole');
 check(shape(data,[...(single?['pole']:['axis','output']),'from','growth','values']));
 const id=single?space.resolvePole(data.pole):space.resolveAxis(data.axis);
 check(id&&own(data,'from')!==own(data,'values'));
 if(!single)check(['x','y','quadrant'].includes(data.output));
 const entries=[];
 if(own(data,'values')){
  check(plain(data.values)&&Object.keys(data.values).length>0&&Object.keys(data.values).length<=4);
  const allowed=single?[id]:Object.keys(space.position(id,{})?.values??{});
  const seen=new Set();
  for(const [key,macro] of Object.entries(data.values)){
   const pole=space.resolvePole(key);
   check(allowed.includes(pole)&&!seen.has(pole));
   seen.add(pole);
   entries.push([pole,input(macro)]);
  }
 }else input(data.from);
 if(own(data,'growth'))input(data.growth);
 return projection(data.output==='quadrant'?'string':'number',values=>{
  const base=entries.length?Object.fromEntries(entries.map(([key,k])=>[key,values.get(k)])):decode(values.get(data.from));
  const growth=own(data,'growth')?decode(values.get(data.growth)):{};
  if(!plain(base)||!plain(growth))return null;
  if(single)return space.positionForPole(id,base,growth);
  return space.position(id,base,growth)?.[data.output]??null;
 });
}

export function compileBookReadings(rows,macros,compiled=new WeakMap()){
 const readings=new Map(),space=catalog(rows),sources=new Map(macros.map(m=>[m.name,m]));
 // The provider is assembled first. Consumers inherit its exact resolver,
 // so a new alias in an importing book cannot change an exported reading.
 for(const row of rows)if(row.kind==='locate'){
  if(!compiled.has(row))compiled.set(row,reading(row.data,space,sources));
  readings.set(row.id,compiled.get(row));
 }
 return readings;
}

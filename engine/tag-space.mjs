// Shared vocabulary only. Each call reads the supplied values, never a save,
// global preference, or derived projection from a previous turn.
import {createDimensions} from './dimensions.mjs';
import BUILTIN from '../data/tag-system/builtin.json' with {type:'json'};

const text=value=>typeof value==='string'?value.trim():'';
const record=value=>value!==null&&typeof value==='object'&&
 (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
const clamp=n=>Math.max(0,Math.min(100,n));
const entriesOf=rows=>rows instanceof Map?rows:Array.isArray(rows)?rows.map(row=>[row?.id,row]):[];

export const publicTagDefinition=row=>record(row)&&row.enabled!==false&&row.status!=='disabled'&&
 row.visible!==false&&row.private!==true&&row.visibility!=='private';

function vocabulary(rows){
 const labels=new Map(),names=new Map(),disabled=new Set();
 const entries=entriesOf(rows);
 for(const [key,row] of entries){
  const id=text(row?.id)||text(key);
  if(!id)continue;
  if(!publicTagDefinition(row)){disabled.add(id);continue;}
  const label=text(row?.label)||id;
  labels.set(id,label);
  for(const value of [label,...(Array.isArray(row?.aliases)?row.aliases:[])]){
   const name=text(value);
   if(name)names.set(name,names.has(name)&&names.get(name)!==id?null:id);
  }
 }
 const resolve=value=>{
  const name=text(value);
  const id=labels.has(name)||disabled.has(name)?name:names.get(name);
  return id&&!disabled.has(id)?id:null;
 };
 return {labels,resolve,entries};
}

// Public definitions only. Describing an idea never makes it an active tag,
// grants access to a subject, or advances a chain to a later stage.
function directionIndex(catalog,tags,resolveTag){
 const open=publicTagDefinition;
 const list=values=>Array.isArray(values)?values:[];
 const lines=values=>list(values).map(text).filter(Boolean);
 const unique=values=>Object.freeze([...new Set(values.filter(Boolean))]);
 function index(rows,project){
  const out=new Map();
  for(const [key,row] of rows){
   const id=text(row?.id)||text(key);
   if(id)out.set(id,!out.has(id)&&open(row)?project(row,id):null);
  }
  return out;
 }
 const corpora=index(entriesOf(catalog.corpora),row=>{
  const rules=lines(row.full?.world_rules);
  return {setting:rules.length?rules:[text(row.brief)||text(row.full)],
   cues:[...lines(row.full?.observable_signals),...lines(row.full?.consequences)]};
 });
 const techniques=index(entriesOf(catalog.techniques),row=>({
  purpose:text(row.purpose),brief:text(row.variants?.brief)||text(row.brief)
 }));
 const chains=index(entriesOf(catalog.chains),row=>{
  const first=list(row.stages)[0];
  return open(first)?text(first.brief):'';
 });
 // Copy references at registration. The same material may serve hundreds
 // of tags, so join and deduplicate only the directions actually requested.
 const definitions=index(tags,row=>({summary:text(row.summary),tendency:text(row.tendency),
  corpora:list(row.resources?.corpora).slice(),techniques:list(row.resources?.techniques).slice(),
  chains:list(row.resources?.chains).slice()}));
 return key=>{
  const id=resolveTag(key),row=definitions.get(id);
  if(!row)return null;
  if(row.result)return row.result;
  const linked=(keys,source)=>keys.map(k=>source.get(k)).filter(Boolean);
  const materials=linked(row.corpora,corpora),styles=linked(row.techniques,techniques);
  row.result=Object.freeze({id,summary:row.summary,
   tendency:row.tendency||styles.find(style=>style.purpose)?.purpose||'',
   setting:unique(materials.flatMap(m=>m.setting)),
   narrative:unique([...materials.flatMap(m=>m.cues),...linked(row.chains,chains)]),
   aesthetic:unique(styles.map(style=>style.brief))});
  return row.result;
 };
}

// Canonical keys take precedence over aliases, regardless of insertion order.
// Two equally authoritative names disagreeing on a value cannot be averaged.
function readings(source,resolve){
 const values=new Map(),canonical=new Set();
 if(record(source))for(const [name,value] of Object.entries(source)){
  const id=resolve(name);
  if(!id)continue;
  if(name===id){canonical.add(id);values.set(id,value);}
  else if(!canonical.has(id))values.set(id,values.has(id)&&values.get(id)!==value?null:value);
 }
 return values;
}

export function createTagSpace(catalog=BUILTIN){
 const {resolve:resolveTag,entries:tags}=vocabulary(catalog?.tags);
 const {resolve:resolvePole,labels,entries:poleDefs}=vocabulary(catalog?.poles);
 const {resolve:resolveAxis,entries}=vocabulary(catalog?.axes);
 // A coordinate trigger can also declare a local scalar without claiming
 // any of the four poles. Keep these inputs out of the axis registry.
 const scalars=new Set();
 for(const [,tag] of tags)if(resolveTag(tag?.id)&&tag.trigger?.types?.includes('coordinate')){
  for(const key of Object.keys(tag.trigger.center??{}))
   if(!resolvePole(key)&&!Object.hasOwn(Object.prototype,key))scalars.add(key);
 }
 // Four poles are a named view of ordinary numeric dimensions. A tag
 // may reference any subset, including dimensions with unrelated units.
 const dimensions=createDimensions([
  ...[...poleDefs].flatMap(([key,p])=>{
   const id=resolvePole(p?.id??key);
   if(!id)return [];
   const label=labels.get(id);
   const aliases=[...new Set(p.aliases??[])].filter(a=>a!==id&&a!==label&&resolvePole(a)===id);
   return [{id,label:resolvePole(label)===id?label:id,min:0,max:100,aliases}];
  }),
  ...(catalog.dimensions??[])
 ]);
 const profiles=new Map();
 for(const [key,tag] of tags){
  const id=resolveTag(tag?.id??key);
  if(!id)continue;
  if(Object.hasOwn(tag,'profile')){
   profiles.set(id,dimensions.compile(tag.profile));
   continue;
  }
  // Only convert complete, registered numeric centers. Other trigger
  // formats retain their existing matching policy.
  const trigger=tag.trigger;
  const center=Object.entries(trigger?.center??{});
  if(!center.length||!center.every(([k,n])=>resolvePole(k)&&Number.isFinite(n)&&n>=0&&n<=100))continue;
  const rows=center.map(([k,target])=>{
   const radius=Math.max(1,Number(trigger.radius?.[k])||25),weight=Number(trigger.weights?.[k])||1;
   return [k,{target,radius,weight,min:Math.max(0,target-radius),max:Math.min(100,target+radius)}];
  });
  profiles.set(id,dimensions.compile(Object.fromEntries(rows)));
 }
 const profile=key=>profiles.get(resolveTag(key))??null;
 const axes=new Map();
 for(const [key,axis] of entries){
  const id=resolveAxis(axis?.id??key);
  if(!id)continue;
  const four=axis?.x||axis?.y?[axis.x?.negative,axis.x?.positive,axis.y?.negative,axis.y?.positive]:axis?.poles;
  if(!Array.isArray(four)||four.length!==4)continue;
  const poles=four.map(resolvePole);
  if(poles.every(Boolean)&&new Set(poles).size===4)
   axes.set(id,{poles,names:new Map(Object.entries(axis.quadrants??{}))});
 }
 function effective(base,growth,offset){
  const b=readings(base,resolvePole),g=readings(growth,resolvePole),o=readings(offset,resolvePole);
  const read=id=>{
   const value=b.get(id),change=g.has(id)?g.get(id):0,shift=o.has(id)?o.get(id):0;
   if(!Number.isFinite(value)||!Number.isFinite(change)||!Number.isFinite(shift))return null;
   return clamp(clamp(value)+change+shift);
  };
  return {read,b,g,o};
 }
 function positionForPole(id,base,growth={},offset={}){
  const key=resolvePole(id);
  return key?effective(base,growth,offset).read(key):null;
 }
 function coordinates(base,growth={},offset={}){
  const {read,b,g,o}=effective(base,growth,offset);
  const ids=new Set([...b.keys(),...g.keys(),...o.keys()]);
  // Duplicate display names cannot safely represent independent readings.
  const output=new Map();
  for(const id of ids){
   const label=labels.get(id);
   output.set(label,resolvePole(label)===id?read(id):null);
  }
  for(const key of scalars)if(record(base)&&Object.hasOwn(base,key)){
   const b=base[key],g=record(growth)&&Object.hasOwn(growth,key)?growth[key]:0;
   const o=record(offset)&&Object.hasOwn(offset,key)?offset[key]:0;
   output.set(key,[b,g,o].every(Number.isFinite)?clamp(clamp(b)+g+o):null);
  }
  return Object.fromEntries(output);
 }
 function position(axisId,base,growth={},offset={}){
  const axis=axes.get(resolveAxis(axisId));
  if(!axis)return null;
  const {read}=effective(base,growth,offset);
  const values=Object.fromEntries(axis.poles.map(id=>[id,read(id)]));
  const [xn,xp,yn,yp]=axis.poles;
  const diff=(a,b)=>values[a]===null||values[b]===null?null:values[b]-values[a];
  const x=diff(xn,xp),y=diff(yn,yp);
  let quadrant=null;
  if(x&&y){
   const pair=labels.get(x>0?xp:xn)+'×'+labels.get(y>0?yp:yn);
   quadrant=text(axis.names.get(pair))||pair;
  }
  return {x,y,quadrant,known:Object.values(values).filter(Number.isFinite).length,values};
 }
 function strength(tagId,input){
  const id=resolveTag(tagId);
  if(!id)return null;
  if(Array.isArray(input)){
   let found=false;
   for(const key of input){
    const tag=resolveTag(key);
    if(!tag)return null;
    if(tag===id)found=true;
   }
   return found?1:0;
  }
  if(!record(input))return null;
  for(const [key,n] of Object.entries(input))
   if(!resolveTag(key)||!Number.isInteger(n)||n<0||n>4)return null;
  const scores=readings(input,resolveTag);
  return scores.has(id)?scores.get(id):0;
 }
 const poleLabel=key=>labels.get(resolvePole(key))??null;
 const direction=directionIndex(catalog,tags,resolveTag);
 return Object.freeze({resolveTag,resolvePole,poleLabel,resolveAxis,position,positionForPole,strength,coordinates,direction,
  dimensions,profile,get profiles(){return new Map(profiles);},
  poleLabels:Object.freeze([...labels.values()])});
}

export const builtinSpace=createTagSpace();

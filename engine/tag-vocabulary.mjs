// Shared between the full catalog and the small, names-only atelier build.
import {normalizeIdentityName as keyOf} from './common.mjs';

export const text=value=>typeof value==='string'?value.trim():'';
export const record=value=>value!==null&&typeof value==='object'&&
 (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);

export const entriesOf=rows=>rows instanceof Map?rows:Array.isArray(rows)?rows.map(row=>[row?.id,row]):[];

export const publicTagDefinition=row=>record(row)&&row.enabled!==false&&row.status!=='disabled'&&
 row.visible!==false&&row.private!==true&&row.visibility!=='private';

function vocabulary(rows){
 const labels=new Map(),names=new Map(),claimed=new Set(),exact=new Map();
 const entries=entriesOf(rows);
 for(const [key,row] of entries){
  const id=text(row?.id)||text(key);
  if(!id)continue;
  const label=text(row?.label)||id;
  for(const value of [id,label,...(row.aliases??[])]){
   const name=keyOf(value);
   claimed.add(name);
   if(publicTagDefinition(row)){names.set(name,id);exact.set(value,id);}
  }
  if(publicTagDefinition(row))labels.set(id,label);
 }
 return {labels,resolve:value=>exact.get(value)??names.get(keyOf(value))??null,entries,claims:value=>claimed.has(keyOf(value))};
}


// Canonical keys take precedence over aliases, regardless of insertion order.
// Two equally authoritative names disagreeing on a value cannot be averaged.
export function resolveReadings(source,resolve){
 const values=new Map(),canonical=new Set();
 if(record(source))for(const name of Object.keys(source)){
  const value=Object.getOwnPropertyDescriptor(source,name)?.value??null;
  const id=resolve(name);
  if(!id)continue;
  if(name===id){canonical.add(id);values.set(id,value);}
  else if(!canonical.has(id))values.set(id,values.has(id)&&values.get(id)!==value?null:value);
 }
 return values;
}

export function tagVocabulary(catalog,unassigned){
 const reserved=new Set(unassigned.map(keyOf));
 const {resolve:resolveTag,entries:tags,claims}=vocabulary(catalog?.tags);
 const claimsTag=name=>claims(name)||reserved.has(keyOf(name));
 const {resolve:findPole,labels,entries:poleDefs}=vocabulary(catalog?.poles);
 // Only legacy *coordinate fields* may use the historical pole spelling.
 const resolvePole=key=>findPole(key)??(key==='克制'?findPole('pole.controlled'):null);
 const {resolve:resolveAxis,entries}=vocabulary(catalog?.axes);
 const poleAliases=key=>{
  const id=resolvePole(key);
  if(!id)return [];
  const row=[...poleDefs].find(([k,p])=>(p.id??k)===id)?.[1];
  return [...(row?.aliases??[]),...(id==='pole.controlled'&&labels.get(id)==='冲突自制'?['克制']:[])];
 };
 const poleLabel=key=>labels.get(resolvePole(key))??null;
 return {resolveTag,claimsTag,resolvePole,poleAliases,poleLabel,resolveAxis,tags,labels,poleDefs,entries,
  poleLabels:Object.freeze([...labels.values()])};
}

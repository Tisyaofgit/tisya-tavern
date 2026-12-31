// Shared vocabulary only. Each call reads the supplied values, never a save,
// global preference, or derived projection from a previous turn.
import {tagVocabulary,text,record,entriesOf,publicTagDefinition,resolveReadings} from './tag-vocabulary.mjs';
import {createDimensions} from './dimensions.mjs';
import RAW from '../data/tag-system/builtin.json' with {type:'json'};
import terms from '../data/tag-system/terms.json' with {type:'json'};
import {compileTerms} from './parameter-registry.mjs';
import {normalizeIdentityName as keyOf} from './common.mjs';
import {compileTagGraph} from './tag-graph.mjs';
import {compileJourney} from './tag-journey.mjs';

// Source rows and stored IDs are archival. Only this view is selectable.
// A former ID remains an input spelling, never another output concept.
export function tagForOwner(tag,owner){
 if(!publicTagDefinition(tag)||!tag.facets||!Object.hasOwn(tag.facets,owner))return tag;
 const part=tag.facets[owner];
 if(tag.label===part.label&&tag.aliases===part.aliases&&!tag.trigger?.condition_ref)return part;
 return {...part,id:tag.id,label:tag.label,aliases:tag.aliases,trigger:{...part.trigger,condition_ref:tag.trigger?.condition_ref}};
}
function canonicalCatalog(source){
 const map=new Map(source.tags.map(row=>[row.id,row]));
 const union=(...lists)=>[...new Set(lists.flat().filter(Boolean))];
 for(const {id,from,as,label} of terms.merge){
  const root=map.get(id),part=map.get(from),name=label??root.label;
  const aliases=union(root.label,...root.aliases,from,part.label,...part.aliases).filter(n=>n!==name);
  const facets=Object.fromEntries(as.map(owner=>[owner,{...part,id,label:name,aliases}]));
  const resources=as.length?root.resources:Object.fromEntries(['corpora','techniques','chains']
   .map(k=>[k,union(root.resources[k],part.resources[k])]));
  map.set(id,{...root,label:name,aliases,facets,resources,owners:union(root.owners,part.owners),scopes:union(root.scopes,part.scopes)});
  map.delete(from);
 }
 const reserved=new Set(terms.unassigned.map(keyOf));
 const tags=[...map.values(),...terms.add].map(row=>({...row,...terms.update[row.id],
  aliases:[...new Map(row.aliases.filter(a=>!reserved.has(keyOf(a))).map(a=>[keyOf(a),a])).values()]}));
 const poles=source.poles.map(p=>p.id==='pole.controlled'?{...p,label:'冲突自制'}:p);
 const axes=source.axes.map(a=>a.id==='axis.conflict'?{...a,quadrants:Object.fromEntries(
  Object.entries(a.quadrants).map(([name,value])=>[name.replace('克制','冲突自制'),value]))}:a);
 return {...source,tags,poles,axes,graphs:terms.graphs,dimensions:terms.dimensions};
}
export const builtinCatalog=canonicalCatalog(RAW);
const BUILTIN=builtinCatalog;
const clamp=n=>Math.max(0,Math.min(100,n));
export {publicTagDefinition,resolveReadings};

// Check all names together, including disabled IDs, before granting access.
// The index is private to one installation. No definition crosses a book boundary.
export function checkTagTerms(groups){
 const rows=[];
 for(const group of groups)for(const [key,row] of entriesOf(group)){
  const id=text(row?.id)||text(key);
  if(!id)continue;
  const aliases=row.aliases??[];
  if(!Array.isArray(aliases)||!aliases.every(a=>text(a)))throw Object.assign(Error('TERM_DEFINITION'),{code:'TERM_DEFINITION'});
  rows.push({id,label:text(row.label)||id,aliases:[id,...aliases]});
 }
 for(const name of terms.unassigned)rows.push({id:'reserved:'+name,label:name});
 compileTerms({entries:rows,current:()=>true}).dispose();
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

export function createTagSpace(catalog=BUILTIN){
 const graphDefs=[...entriesOf(catalog.graphs)].map(([id,g])=>({...g,id:g?.id??id}));
 const checkTerms=rows=>checkTagTerms([catalog.tags,catalog.poles,catalog.axes,catalog.dimensions,graphDefs,rows]);
 checkTerms([]);
 const {resolveTag,claimsTag,resolvePole,poleAliases,poleLabel,resolveAxis,tags,labels,poleDefs,entries,poleLabels}=tagVocabulary(catalog,terms.unassigned);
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
   return [resolvePole(k),{target,radius,weight,min:Math.max(0,target-radius),max:Math.min(100,target+radius)}];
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
  const b=resolveReadings(base,resolvePole),g=resolveReadings(growth,resolvePole),o=resolveReadings(offset,resolvePole);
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
 const derived=new Set();
 const isDerived=key=>derived.size>0&&derived.has(resolveTag(key));
 function strength(tagId,input){
  const id=resolveTag(tagId);
  if(!id||derived.has(id))return null;
  if(Array.isArray(input)){
   let found=false;
   for(let i=0;i<input.length;i++){
    const tag=resolveTag(Object.getOwnPropertyDescriptor(input,i)?.value);
    if(!tag)return null;
    if(tag===id)found=true;
   }
   return found?1:0;
  }
  if(!record(input))return null;
  for(const key of Object.keys(input)){
   const n=Object.getOwnPropertyDescriptor(input,key)?.value;
   if(!resolveTag(key)||!Number.isInteger(n)||n<0||n>4)return null;
  }
  const scores=resolveReadings(input,resolveTag);
  return scores.has(id)?scores.get(id):0;
 }
 const directions=new Map();
 function direction(key,owner=''){
  const facet=['user','story','character','relation','world'].includes(owner)?owner:'';
  if(!directions.has(facet))directions.set(facet,directionIndex(catalog,
   [...tags].map(([id,t])=>[id,tagForOwner(t,facet)]),resolveTag));
  return directions.get(facet)(key);
 }
 direction('');
 const plans=new Map(),minimums=new Map();
 for(const [id,tag] of tags)if(publicTagDefinition(tag)&&Object.hasOwn(tag,'trajectory')){
  plans.set(id,compileJourney(tag.trajectory,{id,profile:profile(id),dimensions,resolveTag,resolvePole,claimsTag,strength}));
  minimums.set(id,tag.trajectory.min??1);
 }
 const journey=(key,values)=>plans.get(resolveTag(key))?.(values)??null;
 const hasJourney=key=>plans.has(resolveTag(key));
 const journeyMinimum=key=>minimums.get(resolveTag(key));
 const graphs=new Map(),byName=new Map(),graphTags=new Map(tags);
 const graphKey=name=>{
  const key=resolveTag(name),tag=graphTags.get(key);
  return tag&&!tag.trigger?.condition_ref?key:null;
 };
 for(const spec of graphDefs){
  // A disabled or conditional ingredient cannot be projected by a default view.
  if(terms.graphs.some(g=>g.id===spec.id)&&spec.vertices?.some?.(k=>!graphKey(k)))continue;
  const plan=compileTagGraph(spec,{resolveTag:graphKey,label:key=>graphTags.get(key)?.label??key,
   profile,resolveDimension:key=>dimensions.resolve(key)??resolvePole(key),clamp:dimensions.clamp,strength});
  for(const id of plan.ids){
   const allow=graphTags.get(id)?.owners;
   if(allow?.length&&!plan.owners.every(owner=>allow.includes(owner)))throw Object.assign(Error('TAG_GRAPH'),{code:'TAG_GRAPH'});
  }
  for(const key of plan.derived){
   if(derived.has(key))throw Object.assign(Error('TAG_GRAPH'),{code:'TAG_GRAPH'});
   derived.add(key);
  }
  graphs.set(plan.id,plan);
  for(const name of [plan.id,plan.label,...spec.aliases??[]])byName.set(keyOf(name),plan);
 }
 // No graph can launder a derived result into another graph's factual input.
 for(const plan of graphs.values())if(plan.ids.some(id=>derived.has(id)&&!plan.derived.includes(id)))
  throw Object.assign(Error('TAG_GRAPH'),{code:'TAG_GRAPH'});
 const graph=key=>byName.get(keyOf(key))??null;
 return Object.freeze({graph,isDerived,get graphs(){return new Map(graphs);},resolveTag,claimsTag,checkTerms,journey,hasJourney,journeyMinimum,resolvePole,poleAliases,poleLabel,resolveAxis,position,positionForPole,strength,coordinates,direction,
  dimensions,profile,get profiles(){return new Map(profiles);},
  poleLabels});
}

export const builtinSpace=createTagSpace();

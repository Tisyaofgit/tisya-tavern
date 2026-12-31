import {profileReader} from './tag-graph.mjs';
// A trajectory is a lens on one existing profile. No generated tag, time
// advance, cross-subject search or writeback. Growth is an explicit delta.
const own=(o,k)=>Object.getOwnPropertyDescriptor(o,k)?.value;
const record=o=>o!==null&&typeof o==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(o));
const shape=(o,allowed)=>record(o)&&Reflect.ownKeys(o).every(k=>
 allowed.includes(k)&&Object.hasOwn(Object.getOwnPropertyDescriptor(o,k),'value'));
const valid=ok=>{if(!ok)throw Object.assign(Error('TAG_TRAJECTORY'),{code:'TAG_TRAJECTORY'});};
const between=(n,lo,hi)=>Number.isFinite(n)&&lo<=n&&n<=hi;
const bound=n=>Math.max(0,Math.min(100,n));
const tidy=n=>Math.round(n*1e9)/1e9;
const channels=['setting','narrative','aesthetic'];
const metrics=['base','current','delta','mix','shift','effective'];

export function compileJourney(spec,{id,profile,dimensions,resolveTag,resolvePole,claimsTag,strength}){
 valid(profile&&shape(spec,['auto','group','min','influences','directions']));
 if(Object.hasOwn(spec,'group'))valid(typeof spec.group==='string'&&/^[a-z][a-z0-9._-]{0,79}$/.test(spec.group));
 const {auto=false,min=1,influences=[],directions=[]}=spec;
 valid(typeof auto==='boolean'&&between(min,Number.MIN_VALUE,100));
 valid(Array.isArray(influences)&&influences.length<=32&&Array.isArray(directions)&&directions.length<=64);
 const weights=new Map();
 let unavailable=false;
 for(const item of influences){
  valid(shape(item,['tag','weight']));
  const key=resolveTag(item.tag);
  valid(between(item.weight,-100,100)&&item.weight!==0);
  if(!key&&claimsTag(item.tag)){unavailable=true;continue;}
  valid(key&&key!==id&&!weights.has(key));
  weights.set(key,item.weight);
 }
 const routes=[];
 for(const row of directions){
  valid(shape(row,['channel','text',...metrics])&&channels.includes(row.channel));
  valid(typeof row.text==='string'&&row.text.trim()&&row.text.length<=1024&&!/[\u0000-\u001f]|\{\{|<%/u.test(row.text));
  const gates=[];
  for(const k of metrics)if(Object.hasOwn(row,k)){
   const interval=row[k],lo=['base','current','effective'].includes(k)?0:-100;
   valid(Array.isArray(interval)&&interval.length===2&&between(own(interval,0),lo,100)&&between(own(interval,1),interval[0],100));
   gates.push([k,interval[0],interval[1]]);
  }
  routes.push({channel:row.channel,text:row.text.trim(),gates});
 }
 const resolve=key=>dimensions.resolve(key)??resolvePole(key);
 return input=>{
  const sample=profileReader(input,resolve,dimensions.clamp)?.(profile);
  if(!sample)return null;
  const {base:start,current,shown}=sample;
  let mix=unavailable?null:0;
  if(!unavailable)for(const [other,weight] of weights){
   // Only attested co-occurrences participate. Never recurse through other
   // profiles or treat a missing roster as evidence of an empty roster.
   const level=strength(other,own(input,'tags'));
   if(level===null){mix=null;break;}
   mix+=weight*level/4;
  }
  if(mix!==null)mix=tidy(bound(current+mix)-current);
  const result={base:start,current,delta:tidy(current-start),mix,shift:tidy(shown-current),
   effective:mix===null?null:tidy(bound(shown+mix)),active:current>=min};
  const selected={setting:new Set(),narrative:new Set(),aesthetic:new Set()};
  if(result.active)for(const route of routes){
   if(route.gates.every(([key,lo,hi])=>between(result[key],lo,hi)))selected[route.channel].add(route.text);
  }
  result.directions=Object.freeze(Object.fromEntries(channels.map(k=>[k,Object.freeze([...selected[k]])])));
  return Object.freeze(result);
 };
}

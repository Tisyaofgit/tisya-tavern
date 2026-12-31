// A catalog owns names and numeric domains. Compiled profiles hold rules only,
// so every evaluation uses the caller's current, authorized sparse readings.
const record=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const name=x=>typeof x==='string'&&x.length>0&&x.length<=128&&x===x.trim()&&!/[\u0000-\u001f]/u.test(x);
const finite=Number.isFinite;
const inside=(v,min,max)=>finite(v)&&v>=min&&v<=max;
const data=(item,key)=>Object.getOwnPropertyDescriptor(item,key)?.value;
const definitionFields=['id','label','min','max','unit','aliases'];
const ruleFields=['min','max','target','radius','weight'];
const shape=(x,fields)=>record(x)&&Reflect.ownKeys(x).every(k=>{
 const field=Object.getOwnPropertyDescriptor(x,k);
 return fields.includes(k)&&field.enumerable&&Object.hasOwn(field,'value');
});
function check(ok,code='DIMENSION_PROFILE'){
 if(!ok)throw Object.assign(Error(code),{code});
}

// Power-of-two scaling preserves differences near a large time origin and
// keeps centering and squaring finite even across very large numeric domains.
const scale=span=>2**Math.min(1023,Math.floor(Math.log2(span)));
const delta=(a,b,unit)=>finite(a-b)?(a-b)/unit:a/unit-b/unit;
function slope(current,history,{id,domain}){
 if(!Array.isArray(history)||history.length<2||history.length>1024)return null;
 const points=[];
 let last=-Infinity,min=Infinity,max=-Infinity;
 for(let i=0;i<=history.length;i++){
  const point=i===history.length?current:data(history,i);
  if(!record(point))return null;
  const at=data(point,'at'),values=data(point,'values');
  if(!finite(at)||at<=last||!record(values))return null;
  const n=data(values,id);
  if(!inside(n,domain.min,domain.max))return null;
  points.push({x:at,y:n});
  last=at;
  min=Math.min(min,n);
  max=Math.max(max,n);
 }
 if(min===max)return 0;
 const start=points[0].x,sx=scale(last-start),sy=scale(max-min);
 let mx=0,my=0;
 for(const p of points){
  p.x=delta(p.x,start,sx);
  p.y=delta(p.y,min,sy);
  mx+=p.x;
  my+=p.y;
 }
 mx/=points.length;
 my/=points.length;
 let xx=0,xy=0;
 for(const {x,y} of points){
  xx+=(x-mx)**2;
  xy+=(x-mx)*(y-my);
 }
 const rate=xy/xx,ratio=sy/sx;
 const result=finite(ratio)&&ratio>0?rate*ratio:rate*sy/sx;
 return finite(result)?result:null;
}

// Ask for opaque keys first. Never load a candidate's readings before the
// caller explicitly grants access. Retain neither operands nor past results.
export function searchDimensions(plan,keys,options,evaluate=plan.score){
 const valid=ok=>check(ok,'DIMENSION_SEARCH');
 valid(Array.isArray(keys)&&keys.length<=4096&&shape(options,['allow','read','min','max','order','topK']));
 const {allow,read,order='desc',topK=4096}=options;
 // Zero is a useful signed offset or exact distance. For a tag profile
 // it also means the hard filter failed. Include it only by explicit opt-in.
 const min=Object.hasOwn(options,'min')?options.min:plan.mode?-Number.MAX_VALUE:Number.MIN_VALUE;
 const max=Object.hasOwn(options,'max')?options.max:Number.MAX_VALUE;
 valid(typeof allow==='function'&&typeof read==='function'&&finite(min)&&finite(max)&&min<=max);
 valid((order==='asc'||order==='desc')&&Number.isInteger(topK)&&topK>=1&&topK<=4096);
 const unique=new Set(),matches=[];
 for(let i=0;i<keys.length;i++){
  const key=data(keys,i);
  valid(name(key));
  unique.add(key);
 }
 for(const key of unique){
  if(allow(key)!==true)continue;
  const pair=read(key,plan.ids);
  if(!record(pair))continue;
  const score=evaluate(data(pair,'current'),plan.mode?data(pair,'reference'):undefined);
  if(inside(score,min,max))matches.push({key,score});
 }
 // Stable sort preserves the caller's precedence among ties.
 matches.sort(order==='asc'?(a,b)=>a.score-b.score:(a,b)=>b.score-a.score);
 return matches.slice(0,topK);
}
function searchable(plan){
 const search=(keys,options)=>searchDimensions(plan,keys,options);
 return Object.freeze({...plan,search});
}

function normalizeWeights(rules){
 // A common scale keeps even very large finite weights from overflowing.
 const max=Math.max(...rules.map(r=>r.weight));
 let total=0;
 for(const rule of rules){
  rule.weight/=max;
  total+=rule.weight;
 }
 return total;
}

// Both book macros and registered services bind exactly the axes the rule
// needs. Resolve aliases first, before asking the owner for a field.
export function bindDimensionFields(ids,fields,resolve,input,validate=check){
 validate(record(fields));
 const bindings=new Map();
 for(const key of Reflect.ownKeys(fields)){
  const field=Object.getOwnPropertyDescriptor(fields,key);
  const id=typeof key==='string'&&resolve(key);
  validate(field.enumerable&&Object.hasOwn(field,'value')&&ids.includes(id)&&!bindings.has(id));
  bindings.set(id,input(field.value));
 }
 validate(bindings.size===ids.length);
 return bindings;
}

export function createDimensions(defs=[]){
 const names=new Map(),domains=new Map();
 const valid=ok=>check(ok,'DIMENSION_DEFINITION');
 valid(Array.isArray(defs)&&defs.length<=1024);
 for(const def of defs){
  valid(shape(def,definitionFields));
  const {id,label,min,max}=def;
  valid(name(id)&&name(label)&&finite(min)&&finite(max)&&min<max);
  if(Object.hasOwn(def,'unit'))valid(name(def.unit));
  const aliases=Object.hasOwn(def,'aliases')?def.aliases:[];
  valid(Array.isArray(aliases)&&aliases.length<=16);
  for(const key of [id,...(label===id?[]:[label]),...aliases]){
   valid(name(key)&&!names.has(key));
   names.set(key,id);
  }
  domains.set(id,{min,max});
 }
 const resolve=key=>names.get(key)??null;
 function value(key,raw){
  const domain=domains.get(resolve(key));
  return domain&&inside(raw,domain.min,domain.max)?raw:null;
 }

 function compile(profile){
  check(record(profile));
  const keys=Reflect.ownKeys(profile);
  check(keys.length>=1&&keys.length<=64);
  const seen=new Set();
  const rules=keys.map(key=>{
   const id=resolve(key);
   check(id&&!seen.has(id));
   seen.add(id);
   const rule=Object.getOwnPropertyDescriptor(profile,key).value;
   check(shape(rule,ruleFields)&&Object.values(rule).every(finite));
   const domain=domains.get(id);
   const {min=domain.min,max=domain.max,target,radius,weight=1}=rule;
   check(min>=domain.min&&max<=domain.max&&min<=max&&weight>0);
   check(Object.hasOwn(rule,'min')||Object.hasOwn(rule,'max')||Object.hasOwn(rule,'target'));
   if(Object.hasOwn(rule,'target'))check(inside(target,domain.min,domain.max)&&radius>0);
   else check(!Object.hasOwn(rule,'radius'));
   return {id,domain,min,max,target,radius,weight};
  });
  const total=normalizeWeights(rules);
  const ids=Object.freeze([...seen]);
  function score(values){
   if(!record(values))return null;
   let sum=0,blocked=false;
   for(const {id,domain,min,max,target,radius,weight} of rules){
    const n=Object.getOwnPropertyDescriptor(values,id)?.value;
    if(!inside(n,domain.min,domain.max))return null;
    // Keep checking availability after a failed gate. Unknown wins over zero.
    if(n<min||n>max)blocked=true;
    const fit=target===undefined?1:Math.max(0,1-Math.abs(n-target)/radius);
    sum+=weight*fit;
   }
   return blocked?0:100*(sum/total);
  }
  function test(values,minScore=1){
   check(inside(minScore,0,100));
   const result=score(values);
   return result===null?null:result>=minScore;
  }
  return searchable({ids,score,test});
 }

 function compare(spec){
  const valid=ok=>check(ok,'DIMENSION_COMPARISON');
  valid(shape(spec,['mode','weights']));
  const {mode,weights}=spec;
  valid(['similarity','difference','offset','trend'].includes(mode)&&record(weights));
  const keys=Reflect.ownKeys(weights),single=mode==='offset'||mode==='trend';
  valid(keys.length>=1&&keys.length<=(single?1:64));
  const seen=new Set(),rules=keys.map(key=>{
   const id=resolve(key),field=Object.getOwnPropertyDescriptor(weights,key),weight=field.value;
   valid(id&&!seen.has(id)&&field.enumerable&&finite(weight)&&weight>0);
   seen.add(id);
   return {id,domain:domains.get(id),weight};
  });
  const ids=Object.freeze([...seen]),total=normalizeWeights(rules);
  const {domain}=rules[0];
  const max=mode==='trend'?Number.MAX_VALUE:mode==='offset'?Math.min(Number.MAX_VALUE,domain.max-domain.min):100;
  function score(current,reference){
   if(mode==='trend')return slope(current,reference,rules[0]);
   if(!record(current)||!record(reference))return null;
   let sum=0;
   for(const {id,domain:{min,max},weight} of rules){
    const a=data(current,id),b=data(reference,id);
    if(!inside(a,min,max)||!inside(b,min,max))return null;
    if(mode==='offset')return finite(a-b)?a-b:null;
    // An interval straddling zero can have two finite limits but infinite width.
    const unit=finite(max-min)?1:2;
    sum+=weight*Math.abs(delta(a,b,unit)/delta(max,min,unit));
   }
   const difference=Math.min(100,100*(sum/total));
   return mode==='difference'?difference:100-difference;
  }
  return searchable({mode,ids,min:single?-max:0,max,score});
 }
 function clamp(key,raw){
  const domain=domains.get(resolve(key));
  return domain&&finite(raw)?Math.max(domain.min,Math.min(domain.max,raw)):null;
 }
 return Object.freeze({resolve,value,clamp,compile,compare});
}

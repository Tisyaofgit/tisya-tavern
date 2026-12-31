// A catalog owns names and numeric domains. Compiled profiles hold rules only,
// so every evaluation uses the caller's current, authorized sparse readings.
const record=x=>x!==null&&typeof x==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
const name=x=>typeof x==='string'&&x.length>0&&x.length<=128&&x===x.trim()&&!/[\u0000-\u001f]/u.test(x);
const finite=Number.isFinite;
const inside=(v,min,max)=>finite(v)&&v>=min&&v<=max;
const definitionFields=['id','label','min','max','unit','aliases'];
const ruleFields=['min','max','target','radius','weight'];
const shape=(x,fields)=>record(x)&&Reflect.ownKeys(x).every(k=>{
 const field=Object.getOwnPropertyDescriptor(x,k);
 return fields.includes(k)&&field.enumerable&&Object.hasOwn(field,'value');
});
function check(ok,code='DIMENSION_PROFILE'){
 if(!ok)throw Object.assign(Error(code),{code});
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
  // A common scale keeps even very large finite weights from overflowing.
  const scale=Math.max(...rules.map(r=>r.weight));
  let total=0;
  for(const rule of rules){
   rule.weight/=scale;
   total+=rule.weight;
  }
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
  return Object.freeze({ids,score,test});
 }
 return Object.freeze({resolve,value,compile});
}

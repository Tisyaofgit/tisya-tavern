// Classifications refer to existing coordinates. The caller owns visibility,
// write access and dispatch. A capability key is data, never a callable grant.
import {EngineError,fail,own} from './common.mjs';

const limits={types:256,capabilities:512,assignments:8192,depth:32};
const messages={
 TYPE_SCHEMA:'请检查对象类型、显示名称与绑定格式。',
 TYPE_KEY:'请检查类型或能力的稳定键。',
 TYPE_LIMIT:'类型、能力或对象绑定数量超出范围。',
 TYPE_DUPLICATE:'类型、能力、父类型或对象绑定存在重复。',
 TYPE_REFERENCE:'父类型或绑定的类型尚未登记。',
 TYPE_CYCLE:'类型不能直接或间接继承自己。',
 TYPE_DEPTH:'类型继承最多支持 32 层。',
 TYPE_REQUIREMENTS:'请至少选择一种类型或能力。'
};
function check(ok,code='TYPE_SCHEMA'){
 if(!ok)fail(code,messages[code]);
}

// Only inspect ordinary JSON fields. Accessors and hidden properties cannot
// alter the value between validation and compilation.
function dataField(item,key){
 const prop=Object.getOwnPropertyDescriptor(item,key);
 check(prop?.enumerable&&own(prop,'value'));
 return prop.value;
}
function object(item,fields,optional=false){
 check(item&&typeof item==='object'&&Object.getPrototypeOf(item)===Object.prototype);
 const keys=Reflect.ownKeys(item);
 check(optional||keys.length===fields.length);
 for(const key of keys){
  check(fields.includes(key));
  dataField(item,key);
 }
}
function array(input,max,read){
 check(Array.isArray(input)&&Object.getPrototypeOf(input)===Array.prototype);
 check(input.length<=max,'TYPE_LIMIT');
 check(Reflect.ownKeys(input).length===input.length+1);
 const copy=[];
 for(let i=0;i<input.length;i++)copy.push(read(dataField(input,i)));
 return Object.freeze(copy);
}
const reserved=key=>key==='prototype'||own(Object.prototype,key);
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max&&
 value===value.trim()&&!/[\u0000-\u001f\u007f\u2028\u2029]/u.test(value);
function stableKey(key){
 check(typeof key==='string'&&/^[\p{L}\p{N}_-]{1,64}$/u.test(key)&&!reserved(key),'TYPE_KEY');
 return key;
}
function keys(raw,max){
 const result=array(raw,max,stableKey);
 check(result.length===new Set(result).size,'TYPE_DUPLICATE');
 return result;
}
function coordinate(table,recordId){
 check(text(table,200)&&text(recordId,200)&&!reserved(table)&&!reserved(recordId));
 return JSON.stringify([table,recordId]);
}

const validated=new WeakSet();
export function validateRequirements(input){
 if(validated.has(input))return input;
 object(input,['types','capabilities'],true);
 const result={};
 if(own(input,'types'))result.types=keys(input.types,limits.types);
 if(own(input,'capabilities'))result.capabilities=keys(input.capabilities,limits.capabilities);
 check(result.types?.length||result.capabilities?.length,'TYPE_REQUIREMENTS');
 validated.add(result);
 return Object.freeze(result);
}

export function compileObjectTypes(input){
 object(input,['types','assignments']);
 const definitions=new Map(),abilities=new Set();
 const types=array(input.types,limits.types,item=>{
  object(item,['id','label','parents','capabilities']);
  const id=stableKey(item.id);
  check(!definitions.has(id),'TYPE_DUPLICATE');
  check(text(item.label,120));
  const parents=keys(item.parents,limits.types),capabilities=keys(item.capabilities,limits.capabilities);
  for(const key of capabilities)abilities.add(key);
  check(abilities.size<=limits.capabilities,'TYPE_LIMIT');
  const definition=Object.freeze({id,label:item.label,parents,capabilities});
  definitions.set(id,definition);
  return definition;
 });

 // Compute a type's transitive membership once. Include a cached parent's
 // height so declaring the roots first cannot bypass the depth limit.
 const resolved=new Map(),visiting=new Set();
 function resolve(id){
  if(resolved.has(id))return resolved.get(id);
  const type=definitions.get(id);
  check(type,'TYPE_REFERENCE');
  check(!visiting.has(id),'TYPE_CYCLE');
  visiting.add(id);
  const parents=new Set([id]),capabilities=new Set(type.capabilities);
  let depth=1;
  for(const key of type.parents){
   const parent=resolve(key);
   depth=Math.max(depth,parent.depth+1);
   check(depth<=limits.depth,'TYPE_DEPTH');
   for(const ancestor of parent.types)parents.add(ancestor);
   for(const ability of parent.capabilities)capabilities.add(ability);
  }
  visiting.delete(id);
  const result={types:parents,capabilities,depth};
  resolved.set(id,result);
  return result;
 }
 for(const id of definitions.keys())resolve(id);

 function membership(ids){
  const direct=keys(ids,limits.types);
  check(direct.length);
  const members=direct.map(id=>resolved.get(id));
  check(members.every(Boolean),'TYPE_REFERENCE');
  return {direct,members};
 }
 // A reader can supply just the visible row's direct memberships. A stale
 // or malformed binding is unavailable as a whole, never a partial grant.
 function visible(ids){
  try{return membership(ids);}
  catch(error){if(error instanceof EngineError)return null;throw error;}
 }
 const entries=new Map();
 const assignments=array(input.assignments,limits.assignments,item=>{
  object(item,['table','recordId','types']);
  const {table,recordId}=item,address=coordinate(table,recordId);
  check(!entries.has(address),'TYPE_DUPLICATE');
  const entry=membership(item.types);
  entries.set(address,{...entry,target:Object.freeze({table,recordId})});
  return Object.freeze({table,recordId,types:entry.direct});
 });

 function projection(entry){
  if(!entry)return null;
  if(!entry.description){
   const types=new Set(entry.direct),capabilities=new Set();
   for(const member of entry.members){
    for(const key of member.types)types.add(key);
    for(const key of member.capabilities)capabilities.add(key);
   }
   entry.description=Object.freeze({types:Object.freeze([...types]),capabilities:Object.freeze([...capabilities])});
  }
  return entry.description;
 }
 function describe(table,recordId){return projection(entries.get(coordinate(table,recordId)));}
 function describeTypes(ids){return projection(visible(ids));}
 function describeType(id){return describeTypes([id]);}
 function satisfies(entry,{types,capabilities}){
  return !!entry&&(!types||types.every(key=>entry.members.some(m=>m.types.has(key))))&&
   (!capabilities||capabilities.every(key=>entry.members.some(m=>m.capabilities.has(key))));
 }
 // A missing definition is different from an object lacking a known type.
 function recognizes(requires){
  const {types,capabilities}=validateRequirements(requires);
  return (!types||types.every(id=>definitions.has(id)))&&
   (!capabilities||capabilities.every(id=>abilities.has(id)));
 }
 function supports(ids,requires){
  return satisfies(visible(ids),validateRequirements(requires));
 }
 function matches(table,recordId,requires){
  return satisfies(entries.get(coordinate(table,recordId)),validateRequirements(requires));
 }
 function list(requires){
  const query=validateRequirements(requires),result=[];
  for(const entry of entries.values())if(satisfies(entry,query))result.push(entry.target);
  return Object.freeze(result);
 }
 const config=Object.freeze({types,assignments});
 const stats=Object.freeze({types:types.length,assignments:assignments.length,capabilities:abilities.size});
 return Object.freeze({config,stats,describe,describeType,describeTypes,recognizes,supports,matches,list});
}

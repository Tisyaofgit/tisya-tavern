// Parameters name inputs, never storage. The dispatcher expands the collected
// references and supplies an authorized lookup for one observation point.
// No record, result or permission is cached in a parameter declaration.
import {fail,own} from './common.mjs';
import {numericType,singleSubject} from './record-subjects.mjs';

const name=s=>typeof s==='string'&&/^[\p{L}\p{N}_-]{1,36}$/u.test(s)&&!own(Object.prototype,s);
const modes=['value','effective','calendar','membership'];
const types=['scalar','number','integer','string','boolean'];
const known=(type,v)=>{
 if(typeof v==='number')return Number.isFinite(v)&&(type==='scalar'||type==='number'||type==='integer'&&Number.isSafeInteger(v));
 return (type==='scalar'||type===typeof v)&&(typeof v==='boolean'||typeof v==='string'&&!!v.trim());
};
export function comparisonType(m,fieldType){
 if(m?.mode==='membership')return 'boolean';
 if(m?.mode==='bookReading')return m.type;
 if(m?.mode==='bookState')return 'string';
 if(m?.mode==='calendar')return m.output==='label'?'string':'number';
 if(m?.mode==='effective')return 'number';
 if(m?.mode!=='value')return null;
 if(numericType(fieldType))return 'number';
 if(['BOOL','BOOLEAN'].includes(fieldType))return 'boolean';
 if(['TEXT','LONGTEXT','LONG_TEXT','ENUM','ID'].includes(fieldType))return 'string';
 return null;
}

// source modes match the existing single-value macro declarations. When the
// editor supplies the authorized catalog, an unknown numeric field fails
// closed. A portable program can defer that check to its actual frame.
export function defineParameter({literal='value',ref='valueMacro',type='number',sources=modes,raw=false}={}){
 if(!types.includes(type)||!Array.isArray(sources)||!sources.every(k=>modes.includes(k))||
    !(literal===null||name(literal))||!name(ref)||literal===ref||typeof raw!=='boolean'||
    (!sources.length&&literal===null))fail('PARAMETER_REGISTRY_INVALID','请检查参数的键、类型和允许来源。');
 const allowed=new Set(sources);
 function accepts(m,fieldType){
  if(!allowed.has(m?.mode)||(m.mode==='value'||m.mode==='membership')&&!singleSubject(m.subject))return false;
  const declared=comparisonType(m,fieldType);
  if(type==='scalar')return true;
  if(declared==null)return arguments.length<2;
  return declared===(type==='integer'?'number':type);
 }
 function decode(value){
  // Some existing literals belong to the destination field codec, including
  // empty text and localized booleans. Keep these intact until that step.
  if(typeof value!=='string')return null;
  if(raw)return value;
  if(type==='integer'||type==='number'){
   const syntax=type==='integer'?/^[+-]?\d+$/:/^[+-]?\d+(?:\.\d+)?$/;
   return syntax.test(value)&&known(type,Number(value))?Number(value):null;
  }
  if(type==='boolean')return value==='true'?true:value==='false'?false:null;
  return known(type,value)?value:null;
 }
 const hasLiteral=row=>literal!==null&&own(row,literal);
 function reference(row){
  if(!row||hasLiteral(row)||!allowed.size)return;
  const key=Object.getOwnPropertyDescriptor(row,ref)?.value;
  if(name(key))return key;
 }
 function fixed(row){
  if(!row||!hasLiteral(row)||own(row,ref))return null;
  return decode(Object.getOwnPropertyDescriptor(row,literal)?.value);
 }
 const valid=row=>reference(row)!==undefined||fixed(row)!==null;
 function read(row,lookup){
  const key=reference(row);
  if(key===undefined)return fixed(row);
  const value=lookup(key);
  return known(type,value)?value:null;
 }
 return Object.freeze({literal,ref,type,accepts,reference,valid,read,check:value=>known(type,value)});
}

export const parameterSlots=Object.freeze({
 comparison:defineParameter({type:'scalar',raw:true}),
 command:defineParameter({raw:true}),
 amount:defineParameter({ref:'macro'}),
 target:defineParameter({literal:'target',ref:'targetMacro',type:'integer'}),
 pulseTarget:defineParameter({literal:'pulseTarget',ref:'pulseTargetMacro',type:'integer'}),
 bonus:defineParameter({literal:null,ref:'bonus',type:'integer'})
});

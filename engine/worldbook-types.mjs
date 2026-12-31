// A declaration can classify existing objects, never create records or
// grant field access. Resolve aliases again against each story's reader view.
import {fail,immutableValue,own} from './common.mjs';
import {bookTypeView} from './object-registry.mjs';
import {createRecordSource} from './record-source.mjs';

export function compileBookTypes(declarations=[]){
 const types=[],assignments=[];
 for(const {kind,id,data} of declarations){
  if(kind!=='type'&&kind!=='assignment')continue;
  const item=immutableValue(data,'TYPE_SCHEMA');
  if(!item||Array.isArray(item)||typeof item!=='object'||own(item,'id'))
   fail('TYPE_SCHEMA','请检查本书的对象类型或绑定。');
  if(kind==='type')types.push({id,...item});
  else assignments.push(item);
 }
 if(!types.length&&!assignments.length)return snapshot=>snapshot;
 return snapshot=>{
  // Validate dormant bindings as well, so a missing/hidden target cannot
  // conceal a bad type reference. Only actual classification reads need a row.
  const reader=assignments.length?createRecordSource(snapshot):null;
  const state=bookTypeView(snapshot.state,types,assignments,reader?.identity);
  return {...snapshot,state};
 };
}

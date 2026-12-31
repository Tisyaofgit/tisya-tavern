// The same descriptors feed the native consumers and named book forms.
// Only the installed catalog owns types, labels, constraints and saved rows.
import {fail,immutableValue} from './common.mjs';

export const placeSenses=Object.freeze(['visual_atmosphere','background_sound','smell','light']);
export const foundationRoots=Object.freeze({place:'T_STATIC_PLACES',rumor:'T_DYN_RUMORS'});
const form=(name,table,columns)=>'@form '+name+' '+JSON.stringify({table,separator:'，',
 columns:columns.map(([key,expression='{x}'])=>({key,expression}))});
const modules=[
 {id:'tisya.base',label:'通用原子',lines:[
  '@field 基础名称 {"key":"name","label":"名称","type":"TEXT","required":true}',
  '@field 基础说明 {"key":"description","label":"说明","type":"LONG_TEXT"}',
  '@field 基础数量 {"key":"quantity","label":"数量","type":"INTEGER","minimum":0}',
  '@field 基础数值 {"key":"value","label":"数值","type":"NUMBER"}',
  '@field 基础启用 {"key":"enabled","label":"启用","type":"BOOL"}'
 ]},
 {id:'tisya.world',label:'地点资源与流言',dependencies:['tisya.places','tisya.resources','tisya.rumors','tisya.base']},
 {id:'tisya.places',label:'地点风物',lines:[
  form('地点速写',foundationRoots.place,[
   ['name'],['macro_region','位于{x}'],['openness'],...placeSenses.map(key=>[key]),
   ['sight_blocking'],['effective_range'],['common_crowds'],['common_clothing'],['fixed_layout'],['facilities'],['facility_uses']
  ])
 ]},
 {id:'tisya.resources',label:'环境与资源池',lines:[
  form('环境读数','T_DYN_GLOBAL_GAUGES',[
   ['name'],['value','当前{x}'],['minimum','下限{x}'],['maximum','上限{x}'],['resource_source','来源为{x}'],['resource_sink','消耗于{x}']
  ])
 ]},
 {id:'tisya.rumors',label:'世界态势与流言',lines:[
  form('流言简报',foundationRoots.rumor,[['name'],['content'],['spread_scope','流传于{x}'],['confirmation_status']])
 ]}
];
export const foundationChoices=immutableValue(modules.slice(1).map(({id,label})=>({id,label})));
const providers=new Map(modules.map(({id,label,dependencies,lines=[]})=>{
 const manifest={version:'1.0.0'};
 if(dependencies)manifest.dependencies=dependencies.map(id=>({id,range:'>=1.0.0 <2.0.0'}));
 const content=['@tisya/1','@define '+label,'@package '+id+' '+JSON.stringify(manifest),...lines].join('\n');
 return [id,{name:id,entries:[{uid:0,content}]}];
}));

// Never infer trust from a filename or imported metadata. Resolve only
// referenced providers, recursively, once per graph. The normal installer
// checks ranges and cycles, including edges to built-in providers.
export function appendFoundations(parsed,parse,counts){
 const external=parsed.flatMap(book=>book.declarations.filter(d=>d.kind==='package'));
 if(external.some(d=>providers.has(d.id)))fail('BOOK_CONFLICT','内置基础书的包名不可重复登记。');
 const installed=new Set(),queue=external.slice();
 for(const {data} of queue){
  if(!Array.isArray(data.dependencies))continue;
  for(const dep of data.dependencies){
   const source=providers.get(dep?.id);
   if(!source||installed.has(dep.id))continue;
   installed.add(dep.id);
   const book=parse(source);
   parsed.push(book);
   counts.definitions+=book.definitions;
   counts.builtins++;
   queue.push(...book.declarations.filter(d=>d.kind==='package'));
  }
 }
 return installed;
}

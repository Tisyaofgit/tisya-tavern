// The same descriptors feed the native consumers and named book forms.
// Only the installed catalog owns types, labels, constraints and saved rows.
import {fail,immutableValue} from './common.mjs';

export const placeSenses=Object.freeze(['visual_atmosphere','background_sound','smell','light']);
export const foundationRoots=Object.freeze({
 place:'T_STATIC_PLACES',rumor:'T_DYN_RUMORS',org:'T_STATIC_ORGANIZATIONS',site:'T_STATIC_FACILITIES',asset:'T_STATIC_ITEMS_SKILLS'
});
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
 ]},
 // Keep the original world bundle stable. Templates do not select their
 // members, upgrades, inventory, prices, identified descriptions or rules.
 {id:'tisya.workshop',label:'组织设施与物品技能',dependencies:['tisya.organizations','tisya.facilities','tisya.assets','tisya.base']},
 {id:'tisya.organizations',label:'组织势力',lines:[
  form('组织概览',foundationRoots.org,[
   ['name'],['full_name','全称{x}'],['org_type'],['doctrine','主张{x}'],['duty','职责为{x}'],['activity_scope','活动于{x}'],['purpose','宗旨为{x}']
  ])
 ]},
 {id:'tisya.facilities',label:'设施建筑模板',lines:[
  form('设施概览',foundationRoots.site,[
   ['name'],['base_function','用于{x}'],['space_requirement','所需空间为{x}'],['staff_slots','人员槽位{x}'],
   ['maintenance_funds','维护资金{x}'],['maintenance_energy','维护能耗{x}'],['maintenance_staff','维护人手{x}']
  ])
 ]},
 {id:'tisya.assets',label:'物品技能模板',lines:[
  form('物品技能外观',foundationRoots.asset,[['name'],['shape'],['material','材质为{x}'],['unidentified_sensory_desc']])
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

import {clone,fail,stable,immutableValue} from './common.mjs';

const COMMON_PARAMETER_FIELDS=Object.freeze({record_revision:'INTEGER',record_status:'ENUM',default_source_status:'ENUM',record_identity_only_reference:'BOOLEAN'});
const text=(value,label)=>{if(typeof value!=='string'||!value.trim())fail('PARAMETER_REGISTRY_INVALID',label+'须为非空文本');return value;};
const coordinate=(table,key)=>JSON.stringify([table,key]);
const emptyKeys=Object.freeze([]);
const conflict=()=>fail('PARAMETER_ATOM_CONFLICT','共享参数原子与已有定义、字段契约或引用不一致');

// Qualified, reviewed equivalences only. Homonyms (e.g. physical weight
// and random weight) never join by spelling, label, type, or current value.
const shared=new Map(),reserved=new Set();
function share(id,field,type,tables,unit=null,options=null){
 reserved.add(id);
 for(const table of tables)shared.set(coordinate(table,field),{id,type,unit,options});
}
share('switch.enabled','enabled','BOOLEAN',['T_PREF_SCOPES','T_SYS_SCHEMA_REGISTRY','T_SYS_FORMULA_AND_SM','T_SYS_NATIVE_BINDINGS']);
for(const key of ['value','minimum','maximum'])
 share('gauge.'+key,key,'NUMBER',['T_DYN_GLOBAL_GAUGES','T_DYN_ENTITY_GAUGES'],'unit');
share('container.capacity','capacity','NUMBER',['T_STATIC_FACILITY_LEVELS','T_SYS_ENTITIES'],'capacity_unit');
share('disclosure.lock_level','lock_level','ENUM',['T_CHAR_SECRETS','T_DYN_EVENTS'],null,['L1','L2','L3']);
share('state.validity','validity','ENUM',['T_DYN_CONDITIONS','T_DYN_ENTITY_GAUGES'],null,['有效','失效','待确认']);
share('schedule.execution_order','execution_order','INTEGER',['T_DYN_LIFELINE_NODES','T_SYS_FORMULA_AND_SM']);
share('prompt.injection_slot','injection_slot','INTEGER',['T_SYS_SCHEMA_REGISTRY','T_SYS_PROJECTIONS']);
share('source.sequence','source_sequence','INTEGER',['T_SYS_ARCHIVE_BATCHES','T_SYS_TIME_ANCHORS']);

function extensionId(id){
 if(typeof id!=='string'||!/^[-.\p{L}\p{N}_]{1,160}$/u.test(id)||id.startsWith('param.')||
    Object.hasOwn(Object.prototype,id)||id==='prototype'||reserved.has(id))conflict();
 return id;
}

// A binding owns its label, enum-set ID, policy and physical address. Atoms
// carry the reusable contract only. A changed built-in schema stays local.
function contract(definition,binding,field,columns){
 const key=definition.parameter_key,table=binding.table_id,member=binding.field_key;
 const spec=shared.get(coordinate(table,member));
 const traits={
  type:field.type??null,value_type:definition.effective_value_type??definition.value_type??field.type??null,
  enum:definition.effective_enum??field.enum??null,
  read_only:definition.effective_read_only===true||definition.read_only===true||field.read_only===true||field.editable===false,
  required:definition.required===true||field.required===true,required_when:definition.required_when??null,
  ref:field.ref??null,unit:field.unit??null,unit_field:field.unit_field??null,
  minimum:field.minimum??null,maximum:field.maximum??null
 };
 const sameType=traits.type===traits.value_type&&stable(traits.enum)===stable(field.enum??null);
 if(Object.hasOwn(definition,'atom_ref')){
  if(!sameType||spec)conflict();
  return {id:extensionId(definition.atom_ref),...traits};
 }
 if(spec&&key==='param.'+table.toLowerCase()+'.'+member&&sameType&&traits.type===spec.type&&
    stable(traits.enum)===stable(spec.options)&&!traits.read_only&&!traits.required&&traits.required_when===null&&
    traits.ref===null&&traits.minimum===null&&traits.maximum===null&&traits.unit===null&&
    (traits.unit_field===null||traits.unit_field===spec.unit)&&(!spec.unit||columns.get(spec.unit)?.type==='REF'))
  return {id:spec.id,...traits,unit_field:spec.unit};
 if(reserved.has(key))conflict();
 return {id:key,...traits};
}

// The catalog remains the durable source. This service only validates and
// projects it; it has no second store, write path, or parameter runtime.
export function createParameterRegistry(source={}){
 const fromState=!!(source.schema&&source.definition_meta);
 const catalog=source.catalog??source,definitions=catalog.parameter_definitions??source.definition_meta?.parameter_definitions??[],bindings=catalog.parameter_bindings??source.definition_meta?.parameter_bindings??[],tables=fromState?Object.values(catalog.schema):catalog.tables??[];
 if(!Array.isArray(definitions)||!Array.isArray(bindings)||!Array.isArray(tables))fail('PARAMETER_REGISTRY_INVALID','参数目录缺少定义、绑定或表结构');
 const schema=new Map(),byKey=new Map(),byBinding=new Map(),byCoordinate=new Map();
 const address=coordinate,atoms=new Map(),references=new Map();
 for(const table of tables){
  const id=text(table?.id,'表ID');
  if(schema.has(id)||!Array.isArray(table.fields))fail('PARAMETER_REGISTRY_INVALID','表标识重复或字段清单缺失');
  const columns=new Map();
  for(const field of table.fields){
   const key=text(field?.key,'字段键');
   if(columns.has(key))fail('DUPLICATE_PARAMETER_COORDINATE','表内字段键重复');
   columns.set(key,field);
  }
  schema.set(id,columns);
 }
 for(const definition of definitions){
  const key=text(definition?.parameter_key,'参数键'),bindingId=text(definition?.field_binding_ref,'参数绑定引用');
  if(byKey.has(key))fail('DUPLICATE_PARAMETER_DEFINITION','参数键重复：'+key,{parameter_key:key});
  byKey.set(key,{definition,binding:null,di:byKey.size});
 }
 for(const binding of bindings){
  const id=text(binding?.binding_id,'绑定ID'),key=text(binding?.parameter_key,'绑定参数键'),tableId=text(binding?.table_id,'绑定表'),fieldKey=text(binding?.field_key,'绑定字段'),coordinate=address(tableId,fieldKey),entry=byKey.get(key);
  if(byBinding.has(id))fail('DUPLICATE_PARAMETER_BINDING','参数绑定ID重复：'+id,{binding_id:id});
  if(byCoordinate.has(coordinate))fail('DUPLICATE_PARAMETER_COORDINATE','同一字段绑定了多个参数：'+coordinate,{table_id:tableId,field_key:fieldKey});
  if(!entry)fail('MISSING_PARAMETER_DEFINITION','绑定没有参数定义：'+key,{parameter_key:key,binding_id:id});
  if(entry.binding)fail('DUPLICATE_PARAMETER_DEFINITION','参数键存在多个绑定：'+key,{parameter_key:key});
  if(entry.definition.field_binding_ref!==id)fail('PARAMETER_BINDING_MISMATCH','参数定义与绑定互引不一致：'+key,{parameter_key:key,binding_id:id});
  const table=schema.get(tableId),commonType=tableId==='__COMMON__'?COMMON_PARAMETER_FIELDS[fieldKey]:null,field=tableId==='__COMMON__'
   ?commonType?{key:fieldKey,label:entry.definition.label??fieldKey,type:commonType,required:false}:null
   :table?.get(fieldKey);
  if(!field)fail('MISSING_PARAMETER_FIELD','参数绑定字段不存在：'+coordinate,{table_id:tableId,field_key:fieldKey});
  const current=entry.definition.current_field_ref;
  if(current&&(current.table_id!==tableId||current.field_key!==fieldKey))fail('PARAMETER_BINDING_MISMATCH','参数当前字段与绑定坐标不一致：'+key,{parameter_key:key,binding_id:id});
  entry.bi=byBinding.size;entry.binding=binding;entry.field=field;byBinding.set(id,entry);byCoordinate.set(coordinate,entry);
 }
 for(const [key,entry]of byKey){
  if(!entry.binding)fail('MISSING_PARAMETER_BINDING','参数定义没有绑定：'+key,{parameter_key:key});
  const {definition,binding,field}=entry;
  const atom=contract(definition,binding,field,schema.get(binding.table_id));
  if(!atoms.has(atom.id)){
   if(atom.id!==key&&byKey.has(atom.id))conflict();
   atoms.set(atom.id,immutableValue(atom,'PARAMETER_REGISTRY_INVALID'));
   references.set(atom.id,[]);
  }else if(stable(atoms.get(atom.id))!==stable(atom))conflict();
  entry.atom=atoms.get(atom.id);
  references.get(atom.id).push(key);
 }
 for(const keys of references.values())Object.freeze(keys);
 const allAtoms=Object.freeze([...atoms.values()]);
 const project=entry=>{
  const {definition,binding,field,atom}=entry;
  return Object.freeze({...clone(field),parameter_key:definition.parameter_key,binding_id:binding.binding_id,
   label:definition.label??field.label,description:definition.description??field.description??'',binding:clone(binding),
   atom_id:atom.id,type:atom.type,value_type:atom.value_type,read_only:atom.read_only,required:atom.required,
   required_when:atom.required_when,enum:atom.enum,ref:atom.ref});
 };
 return Object.freeze({
  atoms:()=>allAtoms,
  atom:id=>atoms.get(id)??null,
  atomFor:key=>byKey.get(key)?.atom??null,
  references:id=>references.get(id)??emptyKeys,
  get(parameterKey){const entry=byKey.get(parameterKey);return entry?project(entry):null;},
  forField(tableId,fieldKey){const entry=byCoordinate.get(address(tableId,fieldKey));return entry?project(entry):null;},
  // Pin just this pair. A definition change, removal or reordered catalog
  // invalidates the old view without a full registry scan on each read.
  guard(parameterKey){
   const entry=byKey.get(parameterKey);
   if(!entry)return ()=>false;
   const {di,bi}=entry,d=stable(entry.definition),b=stable(entry.binding);
   return state=>{
    const meta=state?.definition_meta;
    if(!meta)return !fromState;
    return stable(meta.parameter_definitions?.[di])===d&&stable(meta.parameter_bindings?.[bi])===b;
   };
  },
  formFields(tableId,{includeUnbound=true}={}){
   const table=schema.get(tableId);if(!table)return [];
   return [...table.values()].map(field=>{const entry=byCoordinate.get(address(tableId,field.key));return entry?project(entry):includeUnbound?Object.freeze(clone(field)):null;}).filter(Boolean);
  },
  keys:()=>Object.freeze([...byKey.keys()]),
  snapshot:()=>Object.freeze({parameter_definitions:clone(definitions),parameter_bindings:clone(bindings)})
 });
}

// One registration creates the schema field and its mechanical definition and
// binding together. Existing fields keep their current contract and binding.
export function registerCatalogParameters(catalog,registrations=[]){
 return prepareCatalogParameters(catalog,registrations).catalog;
}

export function prepareCatalogParameters(catalog,registrations=[]){
 if(!Array.isArray(registrations)||!Array.isArray(catalog?.tables))fail('PARAMETER_REGISTRY_INVALID','参数注册需要目录与登记清单');
 const next=clone(catalog);next.parameter_definitions??=[];next.parameter_bindings??=[];
 const tables=new Map(next.tables.map(table=>[table.id,table])),fields=new Map(),templates=new Map(),unused=new Set();
 const definitions=new Map(next.parameter_definitions.map(d=>[d.parameter_key,d]));
 const bound=new Map(next.parameter_bindings.map(b=>[coordinate(b.table_id,b.field_key),definitions.get(b.parameter_key)]));
 // Only index schema for tables reached by a declaration. Never load rows.
 function columns(tableId){
  const table=tables.get(tableId);
  if(!table)fail('MISSING_PARAMETER_TABLE','参数注册表不存在：'+tableId);
  if(!fields.has(tableId))fields.set(tableId,new Map(table.fields.map(f=>[f.key,f])));
  return fields.get(tableId);
 }
 function declare(id,field){
  extensionId(id);
  if(!plain(field))conflict();
  text(field.key,'原子字段键');text(field.type,'原子字段类型');
  const template={required:false,...field};
  if(templates.has(id)&&stable(templates.get(id))!==stable(template))conflict();
  templates.set(id,template);
 }
 // A saved reference travels in definition_meta. Its field template can
 // always be recovered from the original schema without a second catalog.
 for(const d of next.parameter_definitions)if(Object.hasOwn(d,'atom_ref')){
  const ref=d.current_field_ref;
  if(!ref)conflict();
  declare(d.atom_ref,columns(ref.table_id).get(ref.field_key));
 }
 const bindings=[];
 for(const row of registrations){
  if(!plain(row))fail('PARAMETER_REGISTRY_INVALID','参数注册项无效');
  if(Object.hasOwn(row,'atom')){
   if(!Object.keys(row).every(k=>k==='atom'||k==='field'))conflict();
   if(!templates.has(row.atom))unused.add(row.atom);
   declare(row.atom,row.field);
  }else bindings.push(row);
 }
 for(const registration of bindings){
  const tableId=text(registration.table_id,'注册表ID'),byField=columns(tableId);
  const explicit=Object.hasOwn(registration,'ref'),id=explicit?extensionId(registration.ref):null;
  if(explicit){
   if(!Object.keys(registration).every(k=>k==='table_id'||k==='ref'))conflict();
   if(!templates.has(id))fail('MISSING_PARAMETER_ATOM','未找到已登记的共享参数原子');
   unused.delete(id);
  }
  const source=explicit?templates.get(id):registration.field,fieldKey=text(source?.key,'注册字段键');
  const parameterKey='param.'+tableId.toLowerCase()+'.'+fieldKey,bindingId='binding.'+tableId.toLowerCase()+'.'+fieldKey,existing=byField.get(fieldKey);
  const location=coordinate(tableId,fieldKey),previous=bound.get(location);
  if(explicit&&((previous&&previous.atom_ref!==id)||(existing&&stable({required:false,...existing})!==stable(source))))conflict();
  if(existing&&registration.require_same===true&&stable(existing)!==stable(source))fail('PARAMETER_FIELD_CONFLICT','参数字段定义冲突：'+tableId+'#'+fieldKey);
  if(previous)continue;
  const field=existing??{required:false,...clone(source)};
  if(!existing){tables.get(tableId).fields.push(field);byField.set(fieldKey,field);}
  const readOnly=field.read_only===true||field.editable===false,valueType=field.type;
  next.parameter_definitions.push({...(explicit?{atom_ref:id}:{}),parameter_key:parameterKey,label:field.label??fieldKey,value_type:valueType,enum_set_ref:field.enum_set_id??null,required:field.required===true,required_when:field.required_when??null,read_only:readOnly,default_status:'未指定',default_assignment_ref:null,field_binding_ref:bindingId,key_status:'本轮登记键；非宿主存储键',description:field.description??'',source_read_only:readOnly,source_value_type:valueType,source_required:field.required===true,effective_read_only:readOnly,effective_value_type:valueType,current_field_ref:{table_id:tableId,field_key:fieldKey},access_authority:'current mechanical field schema and target table permissions',source_enum_set_ref:field.enum_set_id??null,effective_enum:field.enum?clone(field.enum):null});
  bound.set(location,next.parameter_definitions.at(-1));
  next.parameter_bindings.push({binding_id:bindingId,parameter_key:parameterKey,table_id:tableId,field_key:fieldKey,common_scope:'指定业务表字段',source_ref:'schema#/tables/'+tableId+'/fields/'+fieldKey,source_origin:'统一字段参数注册',existing_value_owner:tableId+'.'+fieldKey,assignment_policy:'既有业务值唯一真源；赋值记录引用原坐标',record_edit_mode:readOnly?'readonly':'manual',description:'坐标指向字段定义；实际记录值须再给Row_UUID及world/session/branch作用域。',row_resolution:{common_table:'explicit_source_table_or_owner_table',row:'explicit_source_row_uuid_else_matching_owner_else_unique_active_record',multiple_policy:'AMBIGUOUS_PARAMETER_ROW',no_record_policy:'MISSING_PARAMETER_VALUE',source_defaults_are_current_value:false},value_path:['tables',tableId,'records','{source_row_uuid}','values',fieldKey],value_state_path:['tables',tableId,'records','{source_row_uuid}','value_states',fieldKey],source_record_edit_mode:readOnly?'readonly':'manual',source_value_type:valueType,source_read_only:readOnly,effective_read_only:readOnly,effective_value_type:valueType,common_target_readonly_guard:readOnly,access_authority:'current mechanical field schema and target table permissions',effective_enum_set_ref:field.enum_set_id??null});
 }
 if(unused.size)fail('MISSING_PARAMETER_BINDING','共享参数原子需要至少一个表字段绑定');
 return {catalog:next,registry:createParameterRegistry(next)};
}

// This registration only restricts access to a bound subset of Matrix cells.
const check=(ok,code='WORK_DEFINITION')=>{
 if(!ok)throw Object.assign(Error(code),{code})
}
const plain=x=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype
const name=x=>typeof x==='string'&&/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(x)&&!Object.hasOwn(Object.prototype,x)
const list=xs=>Array.isArray(xs)&&[...xs].every(name)&&new Set(xs).size===xs.length

const reference=key=>typeof key==='string'&&!!key.trim()&&!Object.hasOwn(Object.prototype,key)&&key!=='prototype'
export const workContract=Object.freeze({check,plain,name,list,reference})
export function registerWorkParameters(definitions){
 check(plain(definitions))
 const specs=new Map()
 for(const [key,spec] of Object.entries(definitions)){
  check(name(key)&&plain(spec)&&name(spec.owner)&&typeof spec.check==='function')
  check(Object.keys(spec).every(k=>['owner','check','readers','writers'].includes(k)))
  const {owner,check:validate,readers=[],writers=[]}=spec
  check(list(readers)&&list(writers))
  specs.set(key,{validate,read:new Set([owner,...readers]),write:new Set([owner,...writers])})
 }
 function requireAccess(owner,key,mode){
  const spec=specs.get(key)
  check((mode==='read'||mode==='write')&&spec?.[mode].has(owner),'WORK_ACCESS')
 }
 function checked(key,value){
  const copy=immutableValue(value,'WORK_VALUE')
  check(specs.get(key)?.validate(copy)===true,'WORK_VALUE')
  return copy
 }
 return Object.freeze({requireAccess,checked})
}

// One disposable vocabulary for one owner-authorized scope. Values, old
// spellings in history and registration transactions stay with that owner.
import {normalizeIdentityName} from './common.mjs'

const word=x=>typeof x==='string'&&x.trim().length>0
const termTime=x=>Number.isSafeInteger(x)&&x>=0
const termCheck=(ok,code='TERM_DEFINITION')=>check(ok,code)
const unavailable=()=>({status:'unavailable'})
const readOnly=(_id,mode)=>mode==='read'

export function compileTerms({entries,normalize=normalizeIdentityName,current,mode='definition',
 domain=null,history=null,at=null,permit=readOnly}){
 termCheck(Array.isArray(entries)&&['definition','object'].includes(mode)&&
  [normalize,current,permit].every(x=>typeof x==='function')&&
  [domain,history].every(x=>x===null||word(x))&&(at===null||termTime(at)))
 const index=new Map(),labels=new Map()
 let disposed=false,duplicates=0,ambiguous=0,queries=0,misses=0
 function dispose(){
  disposed=true
  index.clear()
  labels.clear()
 }
 function live(){
  if(disposed)return false
  try{if(current()===true)return !disposed}catch{}
  dispose()
  return false
 }
 function granted(id,action){
  try{
   if(live()){
    const ok=permit(id,action)
    if(live()&&typeof ok==='boolean')return ok
   }
  }catch{}
  return null
 }
 function applies(row){
  const {domain:d=null,history:h=null,from=null,until=null}=row
  termCheck((d===null||word(d))&&(h===null||word(h))&&(from===null||termTime(from))&&
   (until===null||termTime(until)&&until>(from??0)))
  return (d===null||domain===d)&&(h===null||history===h)&&
   (from===null||at!==null&&at>=from)&&(until===null||at!==null&&at<until)
 }
 function keyOf(value){
  try{if(word(value))return normalize(value)}catch{}
 }
 termCheck(live(),'TERM_STALE')
 for(const entry of entries){
  termCheck(plain(entry)&&word(entry.id))
  if(!applies(entry))continue
  const allowed=granted(entry.id,'read')
  if(allowed===null)termCheck(false,live()?'TERM_UNAVAILABLE':'TERM_STALE')
  if(!allowed)continue
  const {id,label,aliases=[],within=null}=entry
  termCheck(word(label)&&Array.isArray(aliases)&&!labels.has(id)&&
    (within===null||mode==='object'&&word(within)))
  labels.set(id,{label,within})
  const seen=new Set()
  for(const alias of [label,...aliases]){
   if(plain(alias)){
    termCheck(Object.keys(alias).every(k=>['name','domain','history','from','until'].includes(k)))
    if(!applies(alias))continue
   }
   const key=keyOf(plain(alias)?alias.name:alias)
   termCheck(word(key))
   if(seen.has(key)){duplicates++;continue}
   seen.add(key)
   if(!index.has(key))index.set(key,[])
   const ids=index.get(key)
   termCheck(mode==='object'||!ids.length,'TERM_COLLISION')
   if(ids.length===1)ambiguous++
   ids.push(id)
  }
 }
 if(mode==='definition'){
  const ids=new Map()
  for(const id of labels.keys()){
   const key=keyOf(id)
   termCheck(word(key)&&!ids.has(key)&&!(index.get(key)??[]).some(other=>other!==id),'TERM_COLLISION')
   ids.set(key,id)
  }
 }
 termCheck(live(),'TERM_STALE')
 // Losing access invalidates an existing projection. Never silently retarget
 // an ambiguous name to the one remaining writer after a revocation.
 function visible(id){
  if(!live()||!labels.has(id))return false
  if(granted(id,'read'))return true
  dispose()
  return false
 }
 function matches(name,within){
  if(!live()||within!==null&&!word(within))return []
  const hits=index.get(keyOf(name))??[]
  if(!hits.every(visible)||!live())return []
  return within===null?[...hits]:hits.filter(id=>labels.get(id).within===within)
 }
 function resolve(name,within=null,action='read'){
  queries++
  const ids=matches(name,within)
  if(ids.length>1)return {status:'ambiguous'}
  if(ids.length===1&&(action==='read'||action==='write'&&granted(ids[0],'write'))&&live())
   return {status:'matched',id:ids[0]}
  misses++
  return unavailable()
 }
 function requireId(name,within=null,action='read'){
  const hit=resolve(name,within,action)
  termCheck(hit.status==='matched',hit.status==='ambiguous'?'TERM_AMBIGUOUS':'TERM_UNAVAILABLE')
  return hit.id
 }
 function select(names,{within=null,action='read'}={}){
  termCheck(Array.isArray(names)&&names.length>0,'TERM_UNAVAILABLE')
  const unique=new Map(),positions=[]
  for(const ref of names){
   const id=requireId(ref,within,action)
   if(!unique.has(id))unique.set(id,unique.size)
   positions.push(unique.get(id))
  }
  termCheck(live(),'TERM_UNAVAILABLE')
  return Object.freeze({ids:Object.freeze([...unique.keys()]),positions:Object.freeze(positions)})
 }
 return Object.freeze({resolve,requireId,select,dispose,
  label:id=>visible(id)?labels.get(id).label:undefined,
  candidates:(name,within=null)=>mode==='object'?matches(name,within):[],
  report:()=>live()?{entries:labels.size,terms:index.size,duplicates,ambiguous,queries,misses}:null})
}

// Public labels are fetched once per canonical ID. Re-resolve after the
// asynchronous read and return no IDs, candidates, source paths or raw rows.
export function termQuery({terms,grant,load}){
 termCheck([terms?.select,terms?.report,grant,load].every(f=>typeof f==='function'))
 return async function query(names,options={}){
  try{
   termCheck(Array.isArray(names)&&names.length>0&&names.length<=64)
   termCheck(plain(options)&&Object.keys(options).every(k=>k==='within'))
   const refs=[...names],{within=null}=options
   const first=terms.select(refs,{within})
   const authorize=()=>{
    for(const [i,ref] of refs.entries())termCheck(grant(ref,first.ids[first.positions[i]],'label')===true)
    termCheck(terms.report()!==null)
   }
   authorize()
   const result=await load([...first.ids],['label'])
   authorize()
   const last=terms.select(refs,{within})
   termCheck(first.positions.every((p,i)=>first.ids[p]===last.ids[last.positions[i]]))
   const {revision,rows}=result
   termCheck(termTime(revision)&&Array.isArray(rows)&&rows.length===first.ids.length)
   const items=first.ids.map((id,i)=>{
    const row=rows[i],values=row?.values
    termCheck(row?.id===id&&plain(values)&&Object.keys(values).length===1&&Object.hasOwn(values,'label'))
    const label=values.label
    termCheck(word(label))
    return Object.freeze({label})
   })
   termCheck(terms.report()!==null)
   return Object.freeze({revision,items:Object.freeze(items),positions:first.positions})
  }catch{termCheck(false,'TERM_UNAVAILABLE')}
 }
}

export function stateTerms({registry,kind,validateStateRegistry,...scope}){
 validateStateRegistry(registry)
 const revision=registry.revision
 return compileTerms({...scope,mode:'definition',current:()=>registry.revision===revision&&scope.current(),
  entries:registry.definitions.filter(d=>d.kind===kind).map(d=>({id:d.id,label:d.name,aliases:d.aliases}))})
}
export function gaugeTerms({fields,display={},...scope}){
 return compileTerms({...scope,mode:'definition',entries:Object.entries(fields).map(([id,aliases])=>
  ({id,label:Object.hasOwn(display,id)?display[id]:aliases[0],aliases}))})
}
// Knowledge owns both access decisions and historical revisions. Resolve a
// live reference every time rather than indexing copies of a book's aliases.
export function bookTerms({book,actor,current}){
 let disposed=false
 const dispose=()=>{disposed=true}
 function live(){
  try{if(!disposed&&current()===true)return true}catch{}
  dispose()
  return false
 }
 function resolve(name,within=null,action='read'){
  try{
   if(word(name)&&within===null&&action==='read'&&live()){
    const ref=book.lookup(actor,name.trim())?.ref
    if(live()&&word(ref))return {status:'matched',id:ref}
   }
  }catch{}
  return unavailable()
 }
 return Object.freeze({resolve,dispose})
}

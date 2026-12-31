// A foreign-key declaration, a real object owner and an installer dependency
// are three different things. Collect data dependencies without executing any.
import {phoneFormReference,PHONE_FORM_LIST_REFERENCES} from '../../engine/phone-form-contract.mjs';

const registries=new Set(['enum_sets','enum_options','field_bindings','parameter_definitions','field_registry','table_registry',
 'operator_parameter_signatures','registered_builtin_operators','actual_session_scope_ids','actual_branch_scope_ids',
 'actual_application_or_confirmation_receipts']);
const common='@COMMON';
const coordinate=(table,key)=>table+'.'+key;
export function tableLinks(catalog,errors){
 const fields=new Map([...catalog.tables.map(t=>[t.id,t.fields]),[common,catalog.common_fields]]);
 const seen=new Map(),unbound=[],derived=[],parameters=[];
 const has=(table,key)=>fields.get(table)?.some(f=>f.key===key);
 function requireField(table,key){
  if(!has(table,key))errors.push('MISSING_FIELD '+coordinate(table,key));
 }
 function link(from,field,to,kind,key=null,registry=false){
  if(!to)return;
  const type=fields.has(to)?'table':to.startsWith('@')?'dynamic':registry&&registries.has(to)?'registry':'missing';
  if(type==='missing')errors.push('MISSING_TABLE '+coordinate(from,field)+' -> '+to);
  requireField(from,field);
  if(key&&type==='table')requireField(to,key);
  const address=JSON.stringify([from,field,to]);
  if(!seen.has(address))seen.set(address,{from,field,to,type,evidence:[]});
  const evidence=seen.get(address).evidence;
  if(!evidence.some(e=>e.kind===kind&&e.key===key))evidence.push({kind,key});
 }
 for(const r of catalog.relations){
  link(r.parent_table_id,r.parent_field_key,r.child_table_id,r.direction==='reference'?'reference':'child',r.child_foreign_key);
 }
 for(const [id,specs] of fields){
  const keys=new Set();
  for(const f of specs){
   const field=f.key;
   if(keys.has(field))errors.push('DUPLICATE_FIELD '+coordinate(id,field));
   keys.add(field);
   const add=(target,kind,key,registry)=>link(id,field,target,kind,key,registry);
   add(f.ref,'ref',null,true);
   for(const kind of ['child_schema','element_ref','source_ref_target','field_table_ref'])add(f[kind],kind);
   add(f.registry_ref,'registry_ref',null,true);
   add(f.reference_selector?.target_table,'reference_selector',f.reference_selector?.target_field);
   add(f.computed_binding?.table_id,'computed_binding',f.computed_binding?.field);
   for(const src of f.derived_from??[])add(src.table_id,'derived_from',src.key);
   // Mirrors the two native reference paths in tables/foundation/engine.js.
   if(id==='T_CHAR_DOSSIER'&&field==='current_location_ref'&&!f.ref)add('T_STATIC_PLACES','current_location');
   const targets=phoneFormReference(id,field)??PHONE_FORM_LIST_REFERENCES[id]?.[field];
   for(const target of [targets].flat())add(target,'phone');
  }
 }
 for(const d of catalog.derivations){
  const {table_id:from,field_key:field}=d;
  requireField(from,field);
  derived.push({from,field,kind:d.kind,provider:d.provider??d.current_clock_source??d.calculator});
  for(const src of d.sources??[])link(from,field,src.table_id,'source',src.key);
  // A scene time component can have empty sources but still require an
  // anchor, a calendar cycle and the time component of an owned record.
  for(const [kind,to] of Object.entries(d))if(kind.endsWith('_table'))link(from,field,to,kind);
 }
 for(const p of catalog.parameter_bindings){
  const table=p.table_id==='__COMMON__'?common:p.table_id;
  requireField(table,p.field_key);
  parameters.push({table,field:p.field_key,key:p.parameter_key});
 }
 const links=[...seen.values()];
 const resolved=new Set(links.map(l=>coordinate(l.from,l.field)));
 for(const [id,specs] of fields)for(const f of specs){
  if(['REF','ROW_REF','REF_LIST','CHILD_REF'].includes(f.type)&&!resolved.has(coordinate(id,f.key)))
   unbound.push({table:id,field:f.key,type:f.type});
 }
 return {links,unbound,derived,parameters};
}

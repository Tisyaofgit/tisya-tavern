import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createParameterRegistry,registerCatalogParameters,prepareCatalogParameters} from '../engine/parameter-registry.mjs';
import {extendMatrixCatalog,initializeState} from '../engine/materials.mjs';

const catalog=()=>JSON.parse(fs.readFileSync(new URL('../engine/catalog.json',import.meta.url),'utf8'));

test('parameter registry validates every canonical definition and projects the owning form field',()=>{
 const extended=extendMatrixCatalog(catalog()),registry=createParameterRegistry(extended),keys=registry.keys();
 assert.equal(keys.length,extended.parameter_definitions.length);assert.equal(new Set(keys).size,keys.length);
 const width=registry.get('param.t_sys_media_assets.width');assert.equal(width.binding.table_id,'T_SYS_MEDIA_ASSETS');assert.equal(width.value_type,'INTEGER');assert.equal(width.read_only,false);
 const stage=registry.forField('T_SYS_MEDIA_ASSETS','life_stage');assert.equal(stage.label,'生命线阶段');assert.equal(stage.parameter_key,'param.t_sys_media_assets.life_stage');
 const enabled=registry.formFields('T_PREF_EXTENSION_PRESENTATION').find(field=>field.key==='media_enabled');assert.equal(enabled.value_type,'BOOLEAN');assert.equal(enabled.binding.field_key,'media_enabled');
 const state=initializeState(catalog());assert.equal(state.definition_meta.parameter_definitions.length,keys.length);assert.equal(state.schema.T_SYS_MEDIA_ASSETS.fields.some(field=>field.key==='scene_description'),true);
});

test('initialization validates one final catalog without changing table order or healing a dangling binding',()=>{
 const source=extendMatrixCatalog(catalog()),definitions=source.parameter_definitions;
 let scans=0;
 Object.defineProperty(definitions,Symbol.iterator,{value:function*(){
  scans++;
  yield* Array.prototype.values.call(this);
 }});
 const state=initializeState(source);
 assert.equal(scans,1);
 assert.deepEqual(Object.keys(state.schema),source.tables.map(t=>t.id));
 assert.deepEqual(Object.values(state.schema),source.tables);
 assert.deepEqual(state.definition_meta.parameter_bindings,source.parameter_bindings);
 const table_id='T_CHAR_DOSSIER',key='character_tag_ids';
 const broken=registerCatalogParameters(source,[{table_id,field:{key,type:'LONG_TEXT'}}]);
 const table=broken.tables.find(t=>t.id===table_id);
 table.fields=table.fields.filter(f=>f.key!==key);
 assert.throws(()=>initializeState(broken),{code:'MISSING_PARAMETER_FIELD'});
});

test('parameter registry fails closed on duplicate keys, bindings, coordinates and broken schema references',()=>{
 const base=extendMatrixCatalog(catalog());
 for(const [name,mutate,pattern]of [
  ['key',value=>value.parameter_definitions.push(structuredClone(value.parameter_definitions[0])),/参数键重复/],
  ['binding',value=>{const copy=structuredClone(value.parameter_bindings[0]);copy.binding_id='binding.other';copy.parameter_key=value.parameter_definitions[1].parameter_key;copy.field_binding_ref=undefined;value.parameter_bindings.push(copy);},/同一字段绑定了多个参数|参数定义与绑定互引不一致/],
  ['coordinate',value=>{const definition=structuredClone(value.parameter_definitions[0]),binding=structuredClone(value.parameter_bindings[0]);definition.parameter_key='param.test.other';definition.field_binding_ref='binding.test.other';binding.parameter_key=definition.parameter_key;binding.binding_id=definition.field_binding_ref;value.parameter_definitions.push(definition);value.parameter_bindings.push(binding);},/同一字段绑定了多个参数/],
  ['schema',value=>{value.parameter_bindings[0].field_key='not_a_field';},/参数绑定字段不存在/]
 ]){const changed=structuredClone(base);mutate(changed);assert.throws(()=>createParameterRegistry(changed),pattern,name);}
});

test('field registration is atomic in the catalog projection and never creates a second binding',()=>{
 const original=catalog(),field={key:'test_parameter',label:'测试参数',type:'TEXT',required:false};
 const once=registerCatalogParameters(original,[{table_id:'T_SYS_MEDIA_ASSETS',field}]),twice=registerCatalogParameters(once,[{table_id:'T_SYS_MEDIA_ASSETS',field}]);
 assert.deepEqual(twice,once);assert.equal(twice.parameter_bindings.filter(binding=>binding.table_id==='T_SYS_MEDIA_ASSETS'&&binding.field_key==='test_parameter').length,1);
 assert.equal(original.tables.find(table=>table.id==='T_SYS_MEDIA_ASSETS').fields.some(item=>item.key==='test_parameter'),false);
});

test('only reviewed contracts share an atom and all 256 original keys retain their own bindings',()=>{
 const source=catalog(),before=structuredClone(source.parameter_definitions),r=createParameterRegistry(source);
 assert.deepEqual(r.keys(),before.map(d=>d.parameter_key));
 assert.deepEqual([r.keys().length,r.atoms().length],[256,244]);
 assert.equal(r.atoms().filter(a=>r.references(a.id).length>1).length,10);
 assert.ok(Object.isFrozen(r.atoms()));
 const all=r.atoms().flatMap(a=>{
  assert.ok(Object.isFrozen(a)&&Object.isFrozen(r.references(a.id)));
  return r.references(a.id).map(k=>{
   assert.equal(r.atomFor(k),a);
   assert.equal(r.atom(a.id),a);
   return k;
  });
 });
 assert.deepEqual(all.sort(),[...r.keys()].sort());
 const left=r.forField('T_CHAR_SECRETS','lock_level'),right=r.forField('T_DYN_EVENTS','lock_level');
 assert.equal(left.atom_id,'disclosure.lock_level');
 assert.equal(left.enum,right.enum);
 assert.ok(Object.isFrozen(left.enum));
 assert.notEqual(left.enum_set_id,right.enum_set_id);
 assert.notEqual(left.binding_id,right.binding_id);
 assert.notEqual(left.label,right.label);
 assert.equal(r.atom('container.capacity').unit_field,'capacity_unit');
 for(const field of ['value','minimum','maximum']){
  const a=r.atom('gauge.'+field);
  assert.equal(a.unit_field,'unit');
  assert.deepEqual(r.references(a.id),['param.t_dyn_global_gauges.'+field,'param.t_dyn_entity_gauges.'+field]);
 }
 assert.equal(r.atomFor('missing'),null);
 assert.equal(r.atom('missing'),null);
 assert.deepEqual(r.references('missing'),[]);
 assert.ok(Object.isFrozen(r.references('missing')));
 assert.deepEqual(source.parameter_definitions,before);
});

test('homonyms, distinct scales, incompatible enums, derived projections and drifted historical rules stay separate',()=>{
 const source=catalog(),r=createParameterRegistry(source);
 const split=(k,...tables)=>assert.equal(new Set(tables.map(t=>r.forField('T_'+t,k).atom_id)).size,tables.length);
 split('weight','TYPE_SHARED_POOLS','STATIC_ITEMS_SKILLS');
 split('volume','STATIC_ITEMS_SKILLS','SYS_MEDIA_ASSETS');
 split('value','STATIC_CONSTANTS','DYN_RELATION_AXES','DYN_ENTITY_GAUGES');
 split('delta','SYS_SETTLEMENTS','SYS_SETTLEMENT_VALUES');
 assert.ok(r.forField('T_SYS_SETTLEMENTS','delta').read_only);
 assert.ok(!r.forField('T_SYS_SETTLEMENT_VALUES','delta').read_only);
 split('quantity','TYPE_SHARED_POOLS','STATIC_RECIPE_COMPONENTS','DYN_HOLDINGS_INVENTORY','DYN_TRANSFERS','DYN_ACTIVITY_RESOURCES','STATIC_FACILITY_MATERIALS');
 split('time_basis','DYN_CONDITIONS','DYN_TIMERS');
 split('validity','CHAR_ANCHORS','DYN_CONDITIONS');
 const field=(t,key)=>source.tables.find(item=>item.id===t).fields.find(f=>f.key===key);
 field('T_DYN_EVENTS','lock_level').enum.push('new');
 field('T_SYS_ENTITIES','capacity').unit='m3';
 field('T_DYN_ENTITY_GAUGES','value').read_only=true;
 const older=createParameterRegistry(source);
 assert.equal(older.atomFor('param.t_dyn_events.lock_level').id,'param.t_dyn_events.lock_level');
 assert.equal(older.atomFor('param.t_sys_entities.capacity').id,'param.t_sys_entities.capacity');
 assert.equal(older.atomFor('param.t_dyn_entity_gauges.value').id,'param.t_dyn_entity_gauges.value');
 assert.equal(older.atom('gauge.value').read_only,false);
});

const stock={atom:'stock',field:{key:'quantity',label:'数量',type:'NUMBER',minimum:0,unit:'kg'}};
const tables=()=>({tables:['A','B','C'].map(id=>({id,fields:[]}))});
const use=table_id=>({table_id,ref:'stock'});
test('one definition supports forward references, repeat registration, later tables and a cold Matrix projection without reading records',()=>{
 const initial=tables(),input=[use('A'),stock,use('B'),use('A'),structuredClone(stock)];
 const {catalog:both,registry}=prepareCatalogParameters(initial,input);
 assert.deepEqual(initial,tables());
 assert.deepEqual(registry.references('stock'),['param.a.quantity','param.b.quantity']);
 assert.deepEqual(registerCatalogParameters(both,input),both);
 assert.notEqual(both.tables[0].fields[0],both.tables[1].fields[0]);
 const next=registerCatalogParameters(both,[use('C')]);
 const state={schema:Object.fromEntries(next.tables.map(t=>[t.id,t])),definition_meta:createParameterRegistry(next).snapshot(),
  get tables(){throw Error('No business reads during registration')}};
 const cold=createParameterRegistry(state);
 assert.equal(cold.atoms().length,1);
 assert.equal(cold.atom('stock').minimum,0);
 assert.equal(cold.atom('stock').unit,'kg');
 assert.equal(cold.atomFor('param.a.quantity'),cold.atomFor('param.c.quantity'));
 assert.equal(cold.get('param.a.quantity').binding.table_id,'A');
 assert.equal(cold.get('param.c.quantity').binding.table_id,'C');
 const a=cold.guard('param.a.quantity'),c=cold.guard('param.c.quantity');
 state.definition_meta.parameter_definitions[0].effective_read_only=true;
 assert.ok(!a(state)&&c(state));
 assert.throws(()=>createParameterRegistry(state),{code:'PARAMETER_ATOM_CONFLICT'});
});

test('missing atoms, replacement of an existing binding and inconsistent contracts never overwrite the source catalog',()=>{
 const initial=tables();
 const error={code:'PARAMETER_ATOM_CONFLICT'};
 assert.throws(()=>prepareCatalogParameters(initial,[use('A')]),{code:'MISSING_PARAMETER_ATOM'});
 assert.throws(()=>prepareCatalogParameters(initial,[stock]),{code:'MISSING_PARAMETER_BINDING'});
 assert.throws(()=>prepareCatalogParameters(initial,[stock,{...stock,field:{...stock.field,unit:'lb'}},use('A')]),error);
 assert.throws(()=>prepareCatalogParameters(initial,[stock,{...use('A'),field:stock.field}]),error);
 assert.throws(()=>prepareCatalogParameters(initial,[{...stock,atom:'gauge.value'}]),error);
 const independent=registerCatalogParameters(initial,[{table_id:'A',field:stock.field}]);
 assert.throws(()=>registerCatalogParameters(independent,[stock,use('A')]),error);
 const pair=registerCatalogParameters(initial,[stock,use('A'),use('B')]);
 for(const change of [{unit:'lb'},{type:'INTEGER'},{minimum:-1},{read_only:true},{required:true},{enum:['x']}]){
  const changed=structuredClone(pair);
  Object.assign(changed.tables[1].fields[0],change);
  assert.throws(()=>createParameterRegistry(changed),error);
 }
 assert.deepEqual(initial,tables());
});

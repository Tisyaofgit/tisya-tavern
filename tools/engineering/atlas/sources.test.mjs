import test from 'node:test'
import assert from 'node:assert/strict'
import {matrixSources,tableForKind} from './sources.mjs'
import {sourceFixture} from './source-fixture.mjs'

const P=tableForKind('place'),O=tableForKind('organization'),E=tableForKind('instance')
const A=tableForKind('asset'),L='M_LIST_VALUES',R='M_FIELD_REFERENCES'
const find=(s,id)=>matrixSources(s).find(row=>row.id===id)
const set=(row,key,value)=>{row.values[key]=value;row.states[key]='known'}
const lock=(s,table,key)=>{s.state.schema[table].fields.find(f=>f.key===key).lock_level='D'}

test('project each requested identity once, even with homonyms, and keep unrequested qualifiers private',()=>{
 const s=sourceFixture(),before=structuredClone(s.state)
 assert.equal(tableForKind('__proto__'),undefined)
 assert.equal(matrixSources(s).length,10)
 assert.deepEqual(find(s,'old'),{kind:'place',id:'old',within:'east',label:'旧王宫',aliases:['王宫','Old Palace']})
 assert.deepEqual(find(s,'new'),{kind:'place',id:'new',within:'west',label:'新王宫',aliases:['王宫']})
 assert.deepEqual(find(s,'guild'),{kind:'organization',id:'guild',label:'灯会',aliases:['渡口灯会','灯社']})
 assert.deepEqual(find(s,'key'),{kind:'asset',id:'key',label:'铜钥匙',aliases:['宫钥']})
 assert.deepEqual(find(s,'gate'),{kind:'facility',id:'gate',label:'宫门',aliases:[]})
 assert.deepEqual(find(s,'door').template,{kind:'facility',id:'gate'})
 const one={kind:'instance',id:'left'}
 s.requests=[one,one,{kind:'instance',id:'q'},{kind:'instance',id:'__proto__'},{kind:'asset',id:'left'},null]
 assert.deepEqual(matrixSources(s),[{...one,label:'左钥',aliases:['小铜']}])
 s.requests=[{kind:'place',id:'old'}]
 assert.deepEqual(matrixSources(s),[{kind:'place',id:'old',label:'旧王宫',aliases:['王宫','Old Palace']}])
 assert.deepEqual(s.state,before)
})
test('a cyclic, hidden or unresolved ancestor also closes the location of a copy, leaving other branches usable',()=>{
 for(const change of [
  t=>set(t[P].east,'parent_place_ref','old'),
  t=>set(t[P].old,'parent_place_ref','old'),
  t=>set(t[P].east,'parent_place_ref','missing'),
  t=>t[P].east.states.parent_place_ref='unknown',
  t=>t[P].east.values.deleted=true,
  t=>t[P].east.values.scope_branch_id='west',
  t=>t[P].east.metadata.phone_projection=true,
  t=>t[P].east.values.lock_level='D'
 ]){
  const s=sourceFixture()
  change(s.state.tables)
  assert.equal(find(s,'old'),undefined)
  assert.equal(find(s,'left'),undefined)
  assert.equal(find(s,'right').within,'new')
 }
})
test('template names never become instance names. A type and an origin can agree on one asset',()=>{
 const s=sourceFixture(),t=s.state.tables,row=t[E].left
 set(row,'aliases','NOT_AN_INSTANCE_ALIAS')
 set(row,'name','NOT_AN_INSTANCE_NAME')
 set(row,'origin_record_ref','origin')
 const link=t[R].origin=structuredClone(t[R]['left-link'])
 Object.assign(link.values,{row_uuid:'origin',owner_field:'origin_record_ref'})
 const type=t[R]['left-link']
 set(type,'reference_kind','cell')
 set(type,'target_field','name')
 assert.deepEqual(find(s,'left'),{kind:'instance',id:'left',label:'左钥',aliases:['小铜'],
  within:'old',template:{kind:'asset',id:'key'}})
 assert.deepEqual(find(s,'right').template,{kind:'asset',id:'key'})
 t[A].another=structuredClone(t[A].key)
 Object.assign(t[A].another.values,{row_uuid:'another',asset_id:'another'})
 set(link,'target_row_uuid','another')
 assert.equal(find(s,'left'),undefined)
})
test('a malformed template link cannot become a standalone copy or borrow an origin from a different object',()=>{
 for(const change of [
  t=>t[E].left.states.instance_name='unknown',
  t=>t[E].left.states.type_ref='unknown',
  t=>t[E].left.values.kind='character',
  t=>t[R]['left-link'].values.owner_row_uuid='right',
  t=>t[R]['left-link'].values.owner_field='origin_record_ref',
  t=>t[R]['left-link'].values.target_table=P,
  t=>t[R]['left-link'].values.scope_world_id='ocean',
  t=>t[R]['left-link'].values.reference_kind='external',
  t=>t[R]['left-link'].values.resolution_status='unresolved',
  t=>set(t[R]['left-link'],'target_field','usage'),
  t=>set(t[R]['left-link'],'target_revision','other'),
  t=>t[A].key.values.deleted=true,
  t=>t[A].key.values.lock_level='D'
 ]){
  const s=sourceFixture()
  change(s.state.tables)
  assert.equal(find(s,'left'),undefined)
  assert.equal(find(s,'door').label,'南门')
 }
})
test('a list element must be local, active, typed, owned by this precise field and visible',()=>{
 for(const change of [
  row=>row.values.row_uuid='new-alias-0',
  row=>row.values.owner_table=E,
  row=>row.values.owner_row_uuid='new',
  row=>row.values.owner_field='instance_aliases',
  row=>row.values.value_state='unknown',
  row=>row.values.item_type='reference',
  row=>row.states.text_value='unknown',
  row=>row.values.scope_session_id='other',
  row=>row.values.deleted=true
 ]){
  const s=sourceFixture()
  change(s.state.tables[L]['old-alias-1'])
  assert.deepEqual(find(s,'old').aliases,['王宫'])
 }
 const s=sourceFixture()
 lock(s,O,'full_name')
 lock(s,E,'instance_aliases')
 lock(s,P,'aliases')
 assert.deepEqual(find(s,'guild').aliases,['灯社'])
 assert.deepEqual(find(s,'old').aliases,[])
 assert.deepEqual(find(s,'left').aliases,[])
 s.scope.audience='author'
 assert.deepEqual(find(s,'guild').aliases,['渡口灯会','灯社'])
})
test('role and historical scope are explicit. Missing, conflicting or stale proofs release no records',()=>{
 const s=sourceFixture()
 for(const patch of [
  {world_ref:'sea'},{session_ref:''},{branch_ref:'west'},{audience:'player'},
  {audience:'character'},{audience:'character',subject_ref:'left'}
 ])assert.deepEqual(matrixSources({...s,scope:{...s.scope,...patch}}),[])
 let live=true
 assert.deepEqual(matrixSources({...s,current:()=>{const result=live;live=false;return result}}),[])
 assert.deepEqual(matrixSources({...s,current:()=>{throw Error('PRIVATE')}}),[])
 const meta=s.state.tables.X_RECORD_META
 meta.duplicate=structuredClone(Object.values(meta)[0])
 assert.deepEqual(matrixSources(s),[])
})
test('one trusted character scope and one metadata projection can serve the entire batch',()=>{
 const s=sourceFixture()
 Object.assign(s.scope,{audience:'character',subject_ref:'q'})
 const expected=matrixSources(s)
 assert.equal(expected.length,10)
 s.meta=s.api.matrixRecordIndex(s.state)
 s.characterScope=s.api.indexedKnowledgeScope(s.state,s.scope)
 s.api.matrixRecordIndex=s.api.indexedKnowledgeScope=()=>{throw Error('second projection')}
 assert.deepEqual(matrixSources(s),expected)
 s.characterScope={...s.characterScope,subject_ref:'someone-else'}
 assert.deepEqual(matrixSources(s),[])
})
test('a story without a selected world requires an owner and cannot read foreign-world aliases or ancestors',()=>{
 const s=sourceFixture(),base=s.state.runtime.scope
 delete base.world_ref
 delete s.scope.world_ref
 assert.deepEqual(matrixSources(s),[])
 base.owner_ref=s.scope.owner_ref='session-owner'
 // Clearing a screen selection does not unbind records in another world.
 assert.deepEqual(matrixSources(s),[])
 for(const row of Object.values(s.state.tables.X_RECORD_META)){
  delete row.values.scope_world_id
  delete row.states.scope_world_id
 }
 assert.equal(find(s,'old').label,'旧王宫')
 s.state.tables[L]['old-alias-1'].values.scope_world_id='other'
 assert.deepEqual(find(s,'old').aliases,['王宫'])
 s.state.tables[P].east.values.scope_world_id='other'
 assert.equal(find(s,'old'),undefined)
 assert.equal(find(s,'new').label,'新王宫')
 assert.equal(Object.hasOwn(base,'world_ref'),false)
 s.scope.owner_ref='foreign'
 assert.deepEqual(matrixSources(s),[])
})

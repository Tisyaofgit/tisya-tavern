import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceFixture} from './source-fixture.mjs'
import {planNames} from './registration.mjs'
import {worldNames} from './world-names.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {Runtime}=await load('engine/runtime.mjs')
const {applyMatrixChanges}=await load('tables/foundation/engine.js')
const {assertObjectUniqueness}=await load('engine/object-identity.mjs')
const {digest}=await load('engine/common.mjs')
function author(){
 const f=sourceFixture({full:true})
 f.scope.audience='author'
 return {...f,api:{...f.api,Runtime,applyMatrixChanges,assertObjectUniqueness,digest},
  coverage:()=>true,grant:()=>true}
}
const palace={kind:'place',name:'旧王宫'},other={kind:'place',name:'新王宫'}
const key={kind:'asset',name:'铜钥匙'},copy={kind:'instance',name:'左钥'}
const O='T_STATIC_ORGANIZATIONS',L='M_LIST_VALUES'

test('preview flags a new homonym, preserves existing shared names, and leaves every source row unchanged',()=>{
 const f=author(),before=structuredClone(f.state)
 const plan=planNames(f,[{target:palace,rename:'宫城遗址',add:['旧王宫','White Hall','WHITE　HALL']},
  {target:other,add:['White Hall']}])
 assert.equal(plan.review.rows,5)
 assert.ok(plan.review.effects.some(e=>e.name==='White Hall'&&e.before==='unavailable'&&e.after==='ambiguous'))
 assert.deepEqual(f.state,before)
 const next=new Runtime(f.state)
 applyMatrixChanges(next,plan.changes)
 const names=worldNames({...f,state:next.data})
 assert.deepEqual(names.resolve({kind:'place',name:'White Hall'}),{status:'ambiguous'})
 assert.equal(names.resolve({kind:'place',name:'White Hall',within:['东岸']}).id,'old')
 assert.equal(names.resolve({kind:'place',name:'White Hall',within:['西岸']}).id,'new')
 assert.equal(names.resolve(palace).id,'old')
 assert.equal(names.resolve({kind:'place',name:'王宫'}).status,'ambiguous')
})
test('alias replacement uses the original child and detects a spelling changing referent in a single batch',()=>{
 const f=author()
 const {review,changes}=planNames(f,[{target:palace,replace:[{from:'Old Palace',to:'Museum'}]},
  {target:other,add:['Old Palace']}])
 assert.ok(review.effects.some(e=>e.name==='Old Palace'&&e.redirected))
 assert.deepEqual(changes[0],{tableId:L,recordId:'old-alias-1',values:{text_value:'Museum'}})
 assert.equal(review.rows,3)
})
test('a typed copy and a template retain distinct alias lists. No-op normalization cannot trigger a second write',()=>{
 const f=author()
 const edits=[{target:key,add:['key','ＫＥＹ']},{target:copy,add:['key']}]
 const {changes}=planNames(f,edits)
 assert.equal(changes.length,4)
 assert.deepEqual(changes.filter(c=>c.tableId===L).map(c=>c.values.owner_field),['aliases','instance_aliases'])
 const next=new Runtime(f.state)
 applyMatrixChanges(next,changes)
 assert.equal(planNames({...f,state:next.data},edits).review.rows,0)
 const names=worldNames({...f,state:next.data})
 assert.equal(names.resolve({kind:'instance',name:'key'}).id,'left')
 assert.equal(names.resolve({kind:'asset',name:'key'}).id,'key')
})
test('no arbitrary fields or partial writes on ambiguous targets, incomplete scope, malformed lists or a denied edit',()=>{
 const f=author(),guild={kind:'organization',name:'灯会'}
 const edits=[{target:palace,add:['王城']},{target:guild,add:['公会']}]
 for(const patch of [
  {grant:r=>r.tableId!==O},{coverage:()=>false},{current:()=>false},{scope:{...f.scope,audience:'reader'}}
 ])assert.throws(()=>planNames({...f,...patch},edits),{code:'WORLD_NAME_DENIED'})
 for(const change of [
  {target:{kind:'place',name:'王宫'},add:['别名']},{target:guild,field:'duty',add:['管理员']},
  {target:copy,rename:'右钥'},{target:palace,replace:[{from:'不存在',to:'A'}]},
  {target:palace,replace:[{from:'王宫',to:'Old Palace'}]},
  {target:{kind:'facility',name:'宫门'},add:['无别名字段']}
 ])assert.throws(()=>planNames(f,[change]))
 assert.throws(()=>planNames(f,[{target:palace,add:['甲']},{target:{kind:'place',name:'Old Palace'},add:['乙']}]),
  {code:'WORLD_NAME_DUPLICATE_EDIT'})
 f.state.tables[L]['old-alias-1'].values.owner_row_uuid='new'
 assert.throws(()=>planNames(f,edits),{code:'WORLD_NAME_LIST'})
 assert.equal(f.state.tables[O].guild.values.aliases.length,1)
})
test('pinned barrier uses different identity rules for places and organizations, even when both specify a location',()=>{
 const f=author(),P='T_STATIC_PLACES'
 function create(tableId,recordId,values){
  const e=new Runtime(f.state)
  const changes=[{tableId,recordId,values}]
  applyMatrixChanges(e,changes)
  assertObjectUniqueness(f.state,e.data,changes)
  return e.data
 }
 assert.doesNotThrow(()=>create(P,'other-site',{name:'旧王宫',parent_place_ref:'west'}))
 assert.throws(()=>create(P,'duplicate',{name:'旧王宫',parent_place_ref:'east'}),{code:'OBJECT_IDENTITY_EXISTS'})
 f.state.tables[O].guild.values.headquarters_ref='old'
 f.state.tables[O].guild.states.headquarters_ref='known'
 assert.throws(()=>create(O,'different',{name:'灯会',headquarters_ref:'new'}),{code:'OBJECT_IDENTITY_EXISTS'})
 const state=create(O,'different',{name:'西岸灯会',full_name:'渡口灯会',headquarters_ref:'new'})
 const index=worldNames({...f,state,requests:[...f.requests,{kind:'organization',id:'different'}]})
 const q={kind:'organization',name:'渡口灯会'}
 assert.deepEqual(index.resolve(q),{status:'ambiguous'})
 assert.equal(index.resolve({...q,headquarters:['旧王宫']}).id,'guild')
 assert.equal(index.resolve({...q,headquarters:['新王宫']}).id,'different')
})
test('editing a translation and later reusing its former spelling keeps both child identities distinct',()=>{
 const f=author()
 function save(edit){
  const {changes}=planNames(f,[edit])
  const e=new Runtime(f.state)
  applyMatrixChanges(e,changes)
  f.state=e.data
 }
 save({target:palace,add:['Pale Court']})
 save({target:palace,replace:[{from:'Pale Court',to:'Moon Court'}]})
 save({target:palace,add:['Pale Court']})
 const children=f.state.tables.T_STATIC_PLACES.old.values.aliases.slice(-2)
 assert.notEqual(children[0],children[1])
 assert.deepEqual(children.map(id=>f.state.tables[L][id].values.text_value),['Moon Court','Pale Court'])
})

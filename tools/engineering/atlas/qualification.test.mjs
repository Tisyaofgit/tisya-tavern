// Production controls plus a trusted adapter experiment. Resolve before
// compiling. Use the current sheet's own record code, never an ID or prose
// pasted from a previous sheet. All writes here are on a disposable Runtime.
import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceFixture} from './source-fixture.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {Runtime}=await load('engine/runtime.mjs')
const {assertObjectUniqueness,identityCandidates}=await load('engine/object-identity.mjs')
const {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges}=await load('tables/foundation/engine.js')
const P='T_STATIC_PLACES',O='T_STATIC_ORGANIZATIONS',E='T_SYS_ENTITIES',H='T_DYN_HOLDINGS_INVENTORY'

function sample(){
 const f=sourceFixture({full:true})
 f.scope.audience=f.state.runtime.scope.audience='author'
 // A generic display label and the individual copy's own name differ.
 f.state.tables[E].left.values.name='铜钥匙'
 return f
}
function sheets({state},operationId){
 const context=prepareMatrixSheets({state},{operationId,task:'main',mode:'revise'})
 function code(table,id){
  const rows=context.references.filter(r=>r.tableId===table&&r.recordId===id)
  assert.equal(rows.length,1)
  assert.ok(rows[0].formCode)
  return rows[0].formCode
 }
 function propose(table,values,id){
  const t=context.catalog.templates.find(t=>t.id===table)
  const heading=id?code(table,id):t.label+'／1'
  const cells=['【'+heading+'】',...Object.entries(values).map(([key,value])=>
   t.fields.find(f=>f.key===key).row+'：'+value+' | P1')].join('\n')
  return acceptMatrixSheets(context,{state},{blocks:{cells}}).proposal.matrix.changes
 }
 function apply(changes){
  const copy=new Runtime(state)
  applyMatrixChanges(copy,changes)
  assertObjectUniqueness(state,copy.data,changes)
  return copy.data.tables
 }
 return {code,propose,apply}
}
test('pinned sheets: a parent-qualified place alias diverges from canonical reuse and is rejected at the write barrier',()=>{
 const f=sample(),{propose,apply}=sheets(f,'place-control')
 const patch={parent_place_ref:'东岸',light:'红'}
 assert.equal(propose(P,{name:'Old Palace',light:'红'})[0].recordId,'old')
 assert.equal(propose(P,{...patch,name:'旧王宫'})[0].recordId,'old')
 const draft=propose(P,{...patch,name:'Old Palace'})
 assert.notEqual(draft[0].recordId,'old')
 assert.throws(()=>apply(draft),{code:'OBJECT_IDENTITY_EXISTS'})
 assert.equal(f.state.tables[P].old.values.light,undefined)
})
test('pinned sheets: an organization full name and a distinct copy name can each create an extra record',()=>{
 const f=sample(),{propose,apply}=sheets(f,'copy-control')
 const guild=propose(O,{name:'渡口灯会',duty:'值夜'})
 assert.notEqual(guild[0].recordId,'guild')
 assert.equal(Object.keys(apply(guild)[O]).length,Object.keys(f.state.tables[O]).length+1)
 const holding=propose(H,{item_ref:'铜钥匙',instance_name:'左钥',item_instance_ref:'左钥'})
 const duplicate=holding.find(r=>r.tableId===E)
 assert.equal(duplicate.values.kind,'unclassified')
 assert.equal(duplicate.values.instance_name,'左钥')
 assert.notEqual(duplicate.recordId,'left')
 assert.equal(Object.keys(apply(holding)[E]).length,Object.keys(f.state.tables[E]).length+1)
})

test('a qualified translation selects an existing record code. Ambiguity, missing parents and borrowed aliases do not',async()=>{
 const {worldNames}=await import('./world-names.mjs')
 const f=sample()
 const alias=f.state.tables[P].old.values.aliases[1]
 f.state.tables[P].new.values.aliases.push(alias)
 const spelling='ＯＬＤ　ＰＡＬＡＣＥ'
 // Old lookup checks the list row but not that it belongs to this parent.
 assert.deepEqual(identityCandidates(f.state,P,{name:spelling,parent_place_ref:'west'}),['new'])
 const terms=worldNames(f),lookup=(name,within)=>terms.resolve({kind:'place',name,...(within?{within}:{})})
 assert.deepEqual(lookup('王宫'),{status:'ambiguous'})
 assert.deepEqual(lookup(spelling,['西岸']),{status:'unavailable'})
 assert.deepEqual(lookup('王宫',['北岸']),{status:'unavailable'})
 const target={kind:'place',name:spelling,within:['东岸']}
 assert.deepEqual(terms.resolve(target),{status:'matched',id:'old'})
 const ref=terms.bind(target).reference()
 assert.deepEqual(ref,{tableId:P,recordId:'old'})
 const {propose,apply}=sheets(f,'qualified-patch')
 const draft=propose(ref.tableId,{light:'红'},ref.recordId)
 assert.deepEqual(draft.map(r=>[r.tableId,r.recordId]),[[P,'old']])
 const result=apply(draft)
 assert.deepEqual(Object.keys(result[P]),Object.keys(f.state.tables[P]))
 assert.equal(result[P].old.values.name,'旧王宫')
 assert.equal(result[P].old.values.light,'红')
 assert.equal(result[P].new.values.light,undefined)
 assert.equal(f.state.tables[P].old.values.light,undefined)
})
test('scoped form codes update the organization and link an existing physical copy without a second entity',async()=>{
 const {worldNames}=await import('./world-names.mjs')
 const f=sample(),terms=worldNames(f),{code,propose,apply}=sheets(f,'existing-copy')
 const guild=terms.bind({kind:'organization',name:'渡口灯会'}).reference()
 assert.deepEqual(guild,{tableId:O,recordId:'guild'})
 const organization=apply(propose(guild.tableId,{duty:'值夜'},guild.recordId))
 assert.equal(organization[O].guild.values.name,'灯会')
 assert.equal(organization[O].guild.values.duty,'值夜')
 assert.deepEqual(Object.keys(organization[O]),Object.keys(f.state.tables[O]))
 const copy=terms.bind({kind:'instance',name:'左钥'}).reference()
 assert.deepEqual(copy,{tableId:E,recordId:'left'})
 const changes=propose(H,{item_ref:'铜钥匙',instance_name:'左钥',item_instance_ref:'【'+code(copy.tableId,copy.recordId)+'】'})
 assert.deepEqual(changes.map(r=>r.tableId),[H])
 const result=apply(changes)
 assert.equal(result[H][changes[0].recordId].values.item_instance_ref,'left')
 assert.deepEqual(Object.keys(result[E]),Object.keys(f.state.tables[E]))
})

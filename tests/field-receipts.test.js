import test from 'node:test'
import assert from 'node:assert/strict'
import {inversePatch,matrixChanges} from '../engine/journal.mjs'
import {Runtime} from '../engine/runtime.mjs'

const state=()=>{
 const e=new Runtime()
 const field=(key,type='TEXT',ref)=>({key,type,...(ref?{ref}:{})})
 e.registerTable('A',[field('tag'),field('score','NUMBER'),field('bag','OBJECT'),field('team'),
  field('target','REF','@team'),field('details','CHILD_REF','B'),field('items','REF_LIST','B')])
 e.registerTable('B',[field('owner_table'),field('owner_row_uuid','REF','@owner_table'),field('owner_field'),
  field('weight','NUMBER'),field('parts','CHILD_REF','C')])
 e.registerTable('C',e.data.schema.B.fields)
 e.newRecord('A',{tag:'unchanged',score:0,team:'B',target:'x',bag:{a:[0,false]},items:['x'],details:'x'},'a#1')
 e.newRecord('A',{score:1},'a#2')
 e.newRecord('B',{owner_table:'A',owner_row_uuid:'a#1',owner_field:'details',parts:'y',weight:1},'x')
 e.newRecord('C',{owner_table:'B',owner_row_uuid:'x',owner_field:'parts',weight:1},'y')
 return e.data
}
const inspect=(before,after)=>matrixChanges(inversePatch(after,before),before,after)
const keys=receipt=>receipt.fields.map(({recordId,field,relation})=>[recordId,field,relation]).sort()

test('journal endpoints deduplicate nested edits, preserve source-only changes and omit private values',()=>{
 const before=state(),after=structuredClone(before),row=after.tables.A['a#1']
 row.values.bag.a[0]='PRIVATE_DATA'
 row.values.bag.a.push({note:'PRIVATE_BODY'})
 row.metadata.score={gauge_max:3}
 row.formulas.score='PRIVATE_FORMULA'
 row.states.score='derived'
 row.values.items.push('PRIVATE_IDENTIFIER')
 row.values.team='C' // the selected id remains "x"
 const patch=inversePatch(after,before)
 const result=matrixChanges([...patch,...patch],before,after)
 assert.equal(result.complete,true)
 assert.deepEqual(keys(result),[
  ['a#1','bag',false],['a#1','items',true],['a#1','score',false],['a#1','target',true],['a#1','team',true]
 ])
 assert.deepEqual(result.records,[])
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE/)
 for(const item of [result,result.fields,result.records,...result.fields])assert.ok(Object.isFrozen(item))
 assert.deepEqual(matrixChanges(patch,before,before),{complete:true,fields:[],records:[]})
 assert.deepEqual(inversePatch(after,before),patch)
})

test('child changes follow both owner chains without enumerating siblings or looking up a global reverse index',()=>{
 const before=state(),after=structuredClone(before)
 after.tables.C.y.values.weight=2
 const changes=inspect(before,after)
 assert.deepEqual(keys(changes),[['a#1','details',true],['x','parts',true],['y','weight',false]])
 after.tables.B.x.values.owner_row_uuid='a#2'
 const patch=inversePatch(after,before)
 for(const source of [before,after]){
  source.tables.A=new Proxy(source.tables.A,{ownKeys(){assert.fail('full-table scan')},
   get(target,key){if(key==='unrelated')assert.fail('unrelated row accessed');return target[key]}})
  Object.defineProperty(source.tables,'UNRELATED',{get(){assert.fail('unrelated table accessed')}})
 }
 assert.deepEqual(keys(matrixChanges(patch,before,after)),[
  ['a#1','details',true],['a#2','details',true],['x','owner_row_uuid',true],['x','parts',true],['y','weight',false]
 ])
})

test('membership changes invalidate a whole record once and propagate to its former parent in either direction',()=>{
 const before=state(),after=structuredClone(before)
 delete after.tables.B.x
 const forward=inspect(before,after)
 assert.deepEqual(forward.records,[{tableId:'B',recordId:'x',kind:'remove'}])
 assert.equal(Object.isFrozen(forward.records[0]),true)
 assert.deepEqual(keys(forward),[['a#1','details',true]])
 const reverse=inspect(after,before)
 assert.deepEqual(reverse.records,[{tableId:'B',recordId:'x',kind:'add'}])
 assert.deepEqual(reverse.fields,forward.fields)
})

test('field metadata and formula/state transitions are real differences even at the same displayed number',()=>{
 for(const [part,value] of [['metadata',{gauge_max:40}],['formulas','0+0'],['states','unknown']]){
  const before=state(),after=structuredClone(before)
  after.tables.A['a#1'][part].score=value
  assert.deepEqual(keys(inspect(before,after)),[['a#1','score',false]])
 }
 const before=state(),after=structuredClone(before)
 after.tables.A['a#1'].metadata.private_rule='PRIVATE_POLICY'
 assert.deepEqual(inspect(before,after),{complete:true,fields:[],records:[{tableId:'A',recordId:'a#1',kind:'metadata'}]})
})

test('separate disclosure records invalidate both subjects on rebinding without copying policy data',()=>{
 const e=new Runtime(state())
 e.registerTable('X_RECORD_META',['table_id','record_id','permission'].map(key=>({key,type:'TEXT'})))
 e.newRecord('X_RECORD_META',{table_id:'A',record_id:'a#1',permission:'PRIVATE_OLD'},'policy')
 const after=structuredClone(e.data)
 Object.assign(after.tables.X_RECORD_META.policy.values,{record_id:'a#2',permission:'PRIVATE_NEW'})
 const result=inspect(e.data,after)
 assert.deepEqual(result.records,[{tableId:'A',recordId:'a#1',kind:'metadata'},{tableId:'A',recordId:'a#2',kind:'metadata'}])
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE/)
})

test('a true Runtime write reports its final state, ignoring receipt bookkeeping, reverted values and replay',()=>{
 const before=state(),e=new Runtime(before)
 const op=()=>e.transaction('op',{},()=>{
  e.set(['A','a#1','score',[]],10)
  e.set(['A','a#1','score',[]],0)
  e.set(['A','a#2','score',[]],0)
 })
 assert.equal(op().status,'COMMITTED')
 const changed=inspect(before,e.data)
 assert.equal(changed.complete,true)
 assert.deepEqual(keys(changed),[['a#2','score',false]])
 const saved=structuredClone(e.data)
 assert.equal(op().status,'REPLAY')
 assert.deepEqual(inspect(saved,e.data),{complete:true,fields:[],records:[]})
})

test('first transaction on empty containers is identifiable, later timeline writes force a reload',()=>{
 const before=state()
 before.runtime={scope:{session_ref:'new',branch_ref:'main'}}
 const e=new Runtime(before)
 e.transaction('first',{},()=>e.set(['A','a#1','score',[]],1))
 const result=inspect(before,e.data)
 assert.equal(result.complete,true)
 assert.deepEqual(keys(result),[['a#1','score',false]])
 e.data.runtime.events.push({name:'PRIVATE_EVENT'})
 assert.equal(inspect(before,e.data).complete,false)
})

test('nested owner cycles terminate, source changes rebind once and unrelated cells stay unvisited',()=>{
 const before=state()
 Object.assign(before.tables.B.x.values,{owner_table:'C',owner_row_uuid:'y',owner_field:'parts'})
 const after=structuredClone(before)
 after.tables.B.x.values.weight=2
 const patch=inversePatch(after,before)
 Object.defineProperty(after.tables.B.x.values,'unrelated',{enumerable:true,get(){assert.fail('unrelated value read')}})
 assert.deepEqual(keys(matrixChanges(patch,before,after)),[['x','parts',true],['x','weight',false],['y','parts',true]])
})

test('unknown scope, schema, operation and unbounded replacements force a conservative fallback',()=>{
 const before=state(),after=structuredClone(before)
 after.tables.A['a#1'].values.score=4
 const patch=inversePatch(after,before)
 for(const unknown of [null,{op:'future',path:['tables','A','a#1','values','score']},
  ...[[],['tables'],['tables','A'],['runtime','scope','subject_ref'],['schema','A','fields'],
   ['tables','A','a#1','outside']].map(path=>({op:'set',path}))]){
  const result=matrixChanges([...patch,unknown],before,after)
  assert.deepEqual(result,{complete:false,fields:[],records:[]})
 }
})

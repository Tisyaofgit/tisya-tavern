// A fixed set of trusted deterministic GET + arithmetic formulas. Keep both
// branches on the original Runtime.transaction, expression and typed set paths.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createGraph} from './graph.mjs'
const {Runtime}=await import(pathToFileURL(resolve(process.argv[2],'engine/runtime.mjs')))
const spec=[
 ['p','a',['X#p.x'],"GET('X#p.x')+1"],
 ['p','b',['X#p.a'],"GET('X#p.a')*2"],
 ['p','c',['X#p.a'],"GET('X#p.a')*3"],
 ['p','d',['X#p.b','X#p.c'],"GET('X#p.b')+GET('X#p.c')"],
 ['q','a',['X#q.x'],"GET('X#q.x')*10"]
]
function run(incremental){
 const e=new Runtime()
 e.registerTable('X',['x','a','b','c','d'].map(key=>({key,type:'NUMBER'})))
 for(const [id,x] of [['p',1],['q',7]]){
  e.newRecord('X',{x},id)
  e.record('X',id).formulas=Object.fromEntries(spec.filter(([row])=>row===id).map(([,key,,expr])=>[key,expr]))
 }
 const evaluate=e.expression
 let calls=[],graph,candidate,patch
 const count=(id,env,...args)=>{
  calls.push(id)
  return evaluate.call(env,...args)
 }
 if(!incremental)e.expression=(...args)=>count(e.stack.at(-1),e,...args)
 else{
  // Only this fixture instance has an alternative recalculate method. The
  // manifest covers every expression in X. There is no general text parser.
  const rules=spec.map(([row,field,needs,expression])=>{
   const key='X#'+row+'.'+field
   return {key,needs,compute:view=>count(['X',row,field].join('/'),
     {get:k=>view[k]},expression,{},'X')}
  })
  e.recalculate=()=>{
   if(!graph){
    graph=createGraph({sources:{'X#p.x':e.get('X#p.x'),'X#q.x':e.get('X#q.x')},rules})
    for(const {key} of rules)e.set(key,graph.read(key),'derived',true)
   }else{
    candidate=graph.plan(patch)
    for(const key of candidate.changed)if(!Object.hasOwn(patch,key))
     e.set(key,candidate.read(key),'derived',true)
   }
   return {}
  }
 }
 const stats=[],snapshots=[]
 for(const [id,x] of [['prime'],['move',2],['same',2],['empty'],['move',2],['zero',0]]){
  calls=[];candidate=null;patch=x===undefined?{}:{'X#p.x':x}
  const result=e.transaction(id,patch,()=>{if(x!==undefined)e.set('X#p.x',x)})
  assert.equal(result.status,stats.length===4?'REPLAY':'COMMITTED')
  if(candidate)graph.accept(candidate)
  const snapshot=structuredClone(e.data.tables.X)
  assert.equal(snapshot.p.values.d,(snapshot.p.values.x+1)*5)
  assert.equal(snapshot.q.values.a,70)
  snapshots.push(snapshot)
  stats.push({calls:calls.length,shared:calls.filter(k=>k==='X/p/a').length,
   unrelated:calls.filter(k=>k==='X/q/a').length})
 }
 return {stats,snapshots}
}
const plain=run(false),delta=run(true)
assert.deepEqual(plain.snapshots,delta.snapshots)
assert.deepEqual(plain.stats.map(s=>s.calls),[10,10,10,10,0,10])
assert.deepEqual(delta.stats.map(s=>s.calls),[5,4,0,0,0,4])
assert.deepEqual(plain.stats[1],{calls:10,shared:4,unrelated:1})
assert.deepEqual(delta.stats[1],{calls:4,shared:1,unrelated:0})
console.log(JSON.stringify({sameRecords:true,steps:['prime','move','same','empty','replay','zero'],
 baseline:plain.stats,incremental:delta.stats}))

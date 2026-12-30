import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './workspace-fixture.mjs'
import {compileTerms} from '../engine/parameter-registry.mjs'
import {safeDataInspection} from '../inspection-report.js'

const current=()=>true,permit=()=>true
const termsFor=(extra={})=>compileTerms({current,permit,entries:[{id:'reason',label:'理性',aliases:['清明','理智']}],...extra})
const bindings={reason:{tableId:'T',recordId:'a',field:'left'}}
const parameters={reason:{owner:'RULE',check:Number.isSafeInteger}}
const req={intentRef:'once'}
function task(id,key,priority,apply){
 return {id,owner:'RULE',reads:[key],writes:[key],priority,
  run:({values})=>({changes:{[key]:apply(values[key])}})}
}
const make=(terms,tasks)=>({id:'rules',version:'1',terms,bindings,parameters,tasks,current,permit})

test('two spellings resolve before ordering, use one projection and return one occurrence across entry points',async()=>{
 const {host,edit,create}=await fixture()
 const terms=termsFor(),seen=[]
 await edit({left:35})
 const queries=host.openQueries({current,permit,terms,bindings})
 const [a,b]=await Promise.all([
  queries.bind('STORY').readTerms(['清明','理性']),queries.bind('TOOL').readTerms(['理智'])
 ])
 assert.equal(queries.report().fields,1)
 assert.equal(a.清明.value,35)
 assert.equal(a.理性.value,b.理智.value)
 assert.deepEqual(Object.keys(b),['理智'])
 const tasks=names=>[task('twice',names[0],10,x=>{seen.push(x);return x*2}),task('add',names[1],20,x=>{seen.push(x);return x+5})]
 const result=await host.openWork(make(terms,tasks(['清明','理智']))).run(req)
 assert.equal(result.changed,1)
 assert.deepEqual(seen,[35,40])
 assert.equal((await queries.bind('STORY').readTerms(['清明'])).清明.value,80)
 const other=create().openWork(make(terms,tasks(['理性','理性'])))
 assert.equal((await other.run(req)).status,'replay')
 assert.deepEqual(seen,[35,40])
 const report=safeDataInspection({dispatch:host.dispatchReport()})
 assert.equal(report.queries.fields,2)
 assert.ok(report.terms.merged>=1)
 assert.equal(report.settlement.committed,1)
 assert.equal(report.dispatch.draws,0)
 assert.doesNotMatch(JSON.stringify(report),/理性|清明|理智|reason|once/)
})
test('ambiguity, permission loss and duplicate aliases never grant a second address or a fallback target',async()=>{
 const {host,storage,owner}=await fixture()
 const before=await storage.stat(owner)
 let valid=true
 const terms=termsFor({current:()=>valid})
 const config=make(terms,[task('a','清明',1,x=>{valid=false;return x+2})])
 const view=host.openQueries({current,terms,bindings,permit:owner=>owner==='RULE'})
 await assert.rejects(view.bind('GUEST').readTerms(['清明']),{code:'DISPATCH_DENIED'})
 assert.throws(()=>host.openWork({...config,tasks:[{...config.tasks[0],writes:['清明','理智']}]}),{code:'WORK_DUPLICATE_BINDING'})
 const ambiguous=termsFor({mode:'object',entries:[{id:'reason',label:'清明'},{id:'other',label:'清明'}]})
 assert.throws(()=>host.openWork({...config,terms:ambiguous}),{code:'TERM_AMBIGUOUS'})
 await assert.rejects(host.openWork(config).run(req),{code:'TERM_UNAVAILABLE'})
 assert.deepEqual(await storage.stat(owner),before)
})
test('trusted pure tools coalesce until a commit, active jobs cannot finish into another visit',async()=>{
 const {host,edit}=await fixture()
 let calls=0
 const tools={sum:{pure:true,compute:({x,y})=>{calls++;return x+y},validate:Number.isSafeInteger}}
 const service=host.openQueries({current,permit,tools})
 const caller=service.bind('STORY'),other=service.bind('WORKSHOP')
 assert.deepEqual(await Promise.all([caller.call('sum',{x:1,y:2}),other.call('sum',{y:2,x:1})]),[3,3])
 assert.equal(calls,1)
 await caller.call('sum',{x:1,y:2})
 assert.equal(calls,1)
 await edit({right:18})
 await caller.call('sum',{x:1,y:2})
 assert.equal(calls,2)
 host.leaveChat()
 await assert.rejects(caller.call('sum',{x:1,y:2}),{code:'DISPATCH_STALE'})
 assert.equal(host.dispatchReport().queries.services,0)
})

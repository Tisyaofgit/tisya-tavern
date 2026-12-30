// Two speculative tasks, one trusted writer. The only DB is an isolated IDBFactory.
// A display query would use projections. This is an edit of the original bundle.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {updateOnly} from '../store/write.mjs'
import {createWork} from './work.mjs'

const root=resolve(process.argv[2])
const file=resolve(root,'engine/controller.mjs')
const {Runtime}=await import(pathToFileURL(resolve(root,'engine/runtime.mjs')))
const {Timeline}=await import(pathToFileURL(resolve(root,'engine/timeline.mjs')))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const factory=new IDBFactory()
const storage=await updateOnly(file,patch=>{
 patch('before,commonPrefix,expectedHead}={}){','before,commonPrefix,expectedHead,interrupt}={}){')
 // Both the updated owner and its new proof have been queued when this fails.
 patch('s.put(nextHead,headKey(key));committedToken=nextHead.token;',
  `s.put(nextHead,headKey(key));
   if(interrupt){tx.abort();reject(Object.assign(Error('INJECTED_FAILURE'),{code:'INJECTED_FAILURE'}));return;}
   committedToken=nextHead.token;`)
})
const owner='b0000000-0000-4000-8000-000000000004'
const seed=new Runtime()
seed.registerTable('LAMP',[{key:'oil',type:'INTEGER'},{key:'lit',type:'BOOLEAN'}])
seed.newRecord('LAMP',{oil:3,lit:false},'tower')
seed.registerTable('LOG',[{key:'kind',type:'TEXT'},{key:'code',type:'TEXT'},{key:'count',type:'INTEGER'}])
const admin=storage(factory)
await admin.set(owner,{local_revision:0,state:seed.data})
const disk=async()=>({bundle:await admin.get(owner),head:await admin.stat(owner)})
const before=await disk()
const parameters={oil:{owner:'RULE',check:Number.isSafeInteger},lit:{owner:'RULE',check:v=>typeof v==='boolean'}}
const history={kind:'history',code:'OIL_USED',count:1}
const check={kind:'check',code:'LAMP_OK',count:1}
const temporary='NOT_FOR_STORAGE'
const byCode=(a,b)=>a.code.localeCompare(b.code)
let started=0,attempts=0,saved=0
const tasks=[
 {id:'stock',owner:'RULE',priority:2,needs:[],reads:['oil','lit'],writes:['oil'],
  when:({values,input})=>!values.lit&&Number.isSafeInteger(input.units)&&input.units>0&&values.oil>=input.units,
  async run({values,input}){
   started++
   return {output:{units:input.units,temporary},changes:{oil:values.oil-input.units},records:[{...history,count:input.units}]}
  }},
 {id:'light',owner:'RULE',priority:1,needs:['stock'],reads:['lit'],writes:['lit'],
  when:({values})=>!values.lit,
  async run({upstream}){
   started++
   assert.equal(upstream.stock.temporary,temporary)
   assert.ok(upstream.stock.units>0)
   return {output:true,changes:{lit:true},records:[check]}
  }}
]
function worker({interrupt=false,barrier}={}){
 const store=storage(factory)
 async function open({intentRef,input,keys}){
  assert.deepEqual([...keys].sort(),['lit','oil'])
  let expectedHead
  const before=await store.get(owner,{onProjectionHead:h=>{expectedHead=h}})
  assert.equal(expectedHead.revision,before.local_revision)
  const rt=new Runtime(before.state)
  const request={action:'light-tower',units:input.units}
  // Use the original intent and payload check. Never treat an old receipt
  // as the current field values, or a new payload as the same operation.
  if(Object.hasOwn(rt.data.runtime.receipts,intentRef)){
   const prior=rt.transaction(intentRef,request,()=>assert.fail('Unexpected replay work'))
   assert.equal(prior.status,'REPLAY')
   return {replay:{revision:prior.receipt.revision,...prior.receipt.result}}
  }
  if(barrier)await barrier()
  const values=Object.fromEntries([...keys].map(k=>[k,rt.get('LAMP#tower.'+k)]))
  async function commit({changes,records}){
   assert.deepEqual(changes,{oil:2,lit:true})
   assert.deepEqual([...records].sort(byCode),[check,history])
   const receipt=rt.transaction(intentRef,request,()=>{
    for(const [k,value] of Object.entries(changes))rt.set('LAMP#tower.'+k,value)
    for(const record of records)rt.newRecord('LOG',record)
    return {entries:records.length}
   })
   assert.equal(receipt.status,'COMMITTED')
   const next={local_revision:before.local_revision+1,state:rt.data}
   attempts++
   if(!await store.commit(owner,before.local_revision,next,{before,expectedHead,interrupt}))
    throw Object.assign(Error('STALE_BASELINE'),{code:'STALE_BASELINE'})
   saved++
   return {revision:receipt.revision,...receipt.result}
  }
  return {values,commit}
 }
 return createWork({Timeline,parameters,tasks,open,limit:2})
}

const jobs=['night-a','night-b'].map(intentRef=>({intentRef,input:{units:1}}))
await assert.rejects(worker({interrupt:true})(jobs[0]),{code:'INJECTED_FAILURE'})
assert.deepEqual(await disk(),before)
assert.deepEqual([attempts,saved],[1,0])

// Force both windows to hold revision 0 before either one can submit.
const ready=Promise.withResolvers()
let waiting=0
const barrier=()=>{if(++waiting===2)ready.resolve();return ready.promise}
const race=await Promise.allSettled(jobs.map(job=>worker({barrier})(job)))
const winner=race.findIndex(r=>r.status==='fulfilled')
assert.notEqual(winner,-1)
assert.equal(race[1-winner].reason.code,'STALE_BASELINE')
assert.deepEqual(race[winner].value,{revision:1,entries:2})
const after=await disk()
const {state}=after.bundle
assert.equal(after.head.revision,1)
assert.equal(after.bundle.local_revision,1)
assert.equal(state.runtime.revision,1)
assert.deepEqual(Object.keys(state.runtime.receipts),[jobs[winner].intentRef])
assert.deepEqual(state.tables.LAMP.tower.values,{row_uuid:'tower',oil:2,lit:true})
assert.deepEqual(Object.values(state.tables.LOG).map(({values:{row_uuid,...fields}})=>fields).sort(byCode),[check,history])
assert.ok(!JSON.stringify(after).includes(temporary))

// A fresh runner, no shared task cache. Neither check re-runs a task or starts a CAS.
const replay=await worker()(jobs[winner])
assert.deepEqual(replay,race[winner].value)
await assert.rejects(worker()({...jobs[winner],input:{units:2}}),{code:'OPERATION_CONFLICT'})
assert.deepEqual(await disk(),after)
assert.deepEqual([started,attempts,saved],[6,3,1])
console.log(JSON.stringify({attempts,saved,rollback:true,stale:1,replay:1,conflict:1,entries:2,receipts:1,temporaryPersisted:false}))

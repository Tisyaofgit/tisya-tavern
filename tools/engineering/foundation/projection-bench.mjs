// Same binding and payload, with/without evidence of a complete change set.
// Includes validation & projection, excludes store reads, UI, networking and I/O.
import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {product} from '../rebirth/product.mjs'
const {createInfluenceReader}=await product('engine/influence-projection.mjs')
const scope={world_ref:'w',session_ref:'s',branch_ref:'b'}
const state={runtime:{scope}}
const size=10000
const targets=Array.from({length:size},(_,i)=>({
 id:String(i),rule:'value',unit:'u',base:i,groups:['all','g'+(i%100)]
}))
const sources=[{rule:'value',step:'offset',id:'a',groups:['all'],unit:'u',amount:2},
 {rule:'value',step:'rate',id:'b',groups:['g0'],unit:'1',amount:3}]
const rules=[{key:'value',steps:[{key:'offset',op:'add',version:1},{key:'rate',op:'multiply',version:1}]}]
let revision=0,patch
const runs=[false,true].map(delta=>{
 const reader=createInfluenceReader(async select=>select({revision,state}),()=>1)
 const view=reader.open({frame:()=>({...scope,actor:'a',purpose:'test',epoch:'1'}),permit:()=>true,
  project:(_,fromRevision)=>delta&&fromRevision!==null?{fromRevision,...patch}:{targets,sources}})
 return {view,reader,delta}
})
const samples={}
async function measure(name,run,work,touched){
 const start=performance.now(),out=await work()
 ;(samples[name]??=[]).push(performance.now()-start)
 assert.equal(run.reader.report().evaluated,touched)
 return out
}
for(const run of runs)await measure('load',run,()=>run.view.reload({rules},0),size)
for(let i=0;i<12;i++){
 const group=i%2===1
 if(group)sources[1]={...sources[1],amount:i+1}
 else targets[0]={...targets[0],base:10+i}
 patch=group?{targets:[],sources:[sources[1]]}:{targets:[targets[0]],sources:[]}
 revision++
 const ordered=i%4<2?runs:runs.slice().reverse()
 for(const run of ordered){
  const kind=run.delta?(group?'group':'single'):'full'
  const result=await measure(kind,run,()=>run.view.read(['0','1']),run.delta?(group?100:1):size)
  assert.deepEqual(result.rows.map(r=>r.value),[(targets[0].base+2)*sources[1].amount,3])
 }
}
for(const run of runs){
 await measure('reload',run,()=>run.view.reload({rules:[{key:'value',steps:rules[0].steps.slice().reverse()}]},1),size)
 run.view.close()
 assert.equal(run.reader.report().stage,'empty')
}
for(const [phase,ms] of Object.entries(samples)){
 ms.sort((a,b)=>a-b)
 const middle=ms.length/2
 console.log(JSON.stringify({phase,n:ms.length,medianMs:+((ms[middle-1]+ms[middle])/2).toFixed(3)}))
}

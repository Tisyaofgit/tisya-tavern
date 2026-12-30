// Run on the real timeline order. Every scenario starts from a new baseline.
// The audit positions are deliberate source order, independent of job timing.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createWork} from './work.mjs'
const {Timeline}=await import(pathToFileURL(resolve(process.argv[2],'engine/timeline.mjs')))
const parameters={oil:{owner:'RULE',writers:['WORLD'],readers:['WORLD'],check:x=>Number.isSafeInteger(x)&&x>=0}}

async function simulate(oil,defs,expected){
 const path=[],submitted=[],summary=[]
 const tasks=defs.map(([id,delta,priority,order,needs=[]])=>({
  id,owner:delta>0?'WORLD':'RULE',priority,order,needs,reads:['oil'],writes:['oil'],
  when:({values})=>values.oil+delta>=0,
  run({values}){
   path.push({id,before:values.oil,after:values.oil+delta})
   return {changes:{oil:values.oil+delta},
    records:[{kind:'history',code:delta>0?'OIL_ADDED':'OIL_USED',count:Math.abs(delta)}]}
  }
 })).reverse()
 const run=createWork({Timeline,parameters,tasks,diagnose:x=>summary.push(x),
  open:()=>({values:{oil},commit:batch=>{submitted.push(batch);return {saved:true}}})})
 const receipt=await run({intentRef:'01:night'})
 assert.equal(receipt.saved,true)
 assert.equal(submitted.length,1)
 const {changes,records}=submitted[0]
 assert.deepEqual(path.map(x=>[x.id,x.before,x.after]),expected)
 assert.deepEqual(changes,oil===expected.at(-1)[2]?{}:{oil:expected.at(-1)[2]})
 assert.equal(records.length,path.length)
 assert.equal(summary[0].peak,1)
 return {oil,defs,path,changes,records,summary:summary[0]}
}
const supply=['supply',2,10,1],lamp=['lamp',-1,30,2],spare=['spare',-1,20,3]
const cases={
 dependency:await simulate(3,[supply,[...lamp,['supply']]],[['supply',3,5],['lamp',5,4]]),
 priority:await simulate(3,[supply,lamp],[['lamp',3,2],['supply',2,4]]),
 twice:await simulate(3,[lamp,spare],[['lamp',3,2],['spare',2,1]]),
 last:await simulate(1,[lamp,spare],[['lamp',1,0]]),
 unchanged:await simulate(3,[[...supply.slice(0,2),30,1],lamp,[...spare.slice(0,2),30,3]],
  [['supply',3,5],['lamp',5,4],['spare',4,3]])
}
console.log(JSON.stringify(cases))

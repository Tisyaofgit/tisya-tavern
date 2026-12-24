import {Timeline,phase,timePoint} from './timeline.mjs'
import {decide} from './condition-engine.mjs'

// Each intent has a stable key. Initiative is committed at the start of a
// round, while eligibility is checked at resolution. Interrupts resolve before
// the next move and never resurrect a cancelled intent.
export function runRound(round,intents,{facts=()=>({}),ready=()=>true,resolve}){
 const queue=new Timeline(timePoint(round),{capacity:512,limit:512})
 const seen=new Set(),played=[],skipped=[]
 function submit(move,stage,order){
  if(!move.key||seen.has(move.key))throw Object.assign(Error('回合内动作编号重复'),{code:'TIME_EVENT'})
  seen.add(move.key)
  queue.schedule({...move,at:round,phase:stage,order})
 }
 intents.forEach((move,i)=>submit(move,move.phase??phase.act,i))
 queue.run(round,item=>{
  if(!ready(item)||!decide(item.when,facts(item)).value){skipped.push(item.key);return}
  played.push(item.key)
  resolve(item,{
   interrupt:key=>{if(queue.cancel(key))skipped.push(key)},
   react:move=>submit(move,item.phase===phase.act?phase.act-1:item.phase,-1),
   after:move=>submit(move,phase.finish,seen.size)
  })
 })
 return {played,skipped}
}

import {createDispatcher} from './dispatcher.mjs'

// Trusted host adapter. One subscription per scope feeds refresh(changed)
// after commit. Assemble the same authorized, zero-argument panel queries for
// every generation. Their reads metadata names the relevant change channels.
// Presenters receive their own result only and update synchronously.
export function bindDisplay({workspace,assemble,...options}){
 const waiting=new Set()
 const counts={rounds:0,displayed:0,unavailable:0}
 async function refresh(changed=null){
  if(changed!==null&&!changed.length)return
  const round=++counts.rounds
  if(round>1||changed!==null)workspace.invalidate()
  const signal=workspace.signal
  const d=createDispatcher({...options,workspace})
  const {units,panels}=assemble(d)
  const targets=new Map()
  const touched=changed===null?null:new Set(changed)
  for(const {unit,present} of panels){
   const {spec}=unit
   if(spec.kind!=='query'||spec.inputs.length||!spec.reads.length||
      targets.has(spec.id)||typeof present!=='function')throw Error('DISPATCH_PANEL')
   targets.set(spec.id,present)
   if(!touched||spec.reads.some(k=>touched.has(k)))waiting.add(spec.id)
  }
  // A failed proof, revocation or owner removal invalidates even values
  // from panels this change did not touch. A superseded round must not
  // clear the next one. Mask now and include every target on recovery.
  signal.addEventListener('abort',()=>{
   if(counts.rounds!==round)return
   waiting.clear()
   if(workspace.report().closed)return
   for(const id of targets.keys())waiting.add(id)
   for(const present of targets.values()){
    if(counts.rounds!==round)break
    counts.unavailable++
    try{present(null)}catch{/* independent renderers */}
   }
  },{once:true})
  await d.preview([...units,...panels.map(p=>p.unit)]).apply()
  // If the preceding round was overtaken mid-read its undelivered panels
  // are still in waiting. Reissue them against the latest proof.
  if(signal.aborted)return
  await Promise.all([...waiting].map(async id=>{
   if(signal.aborted)return
   const present=targets.get(id)
   if(!present){waiting.delete(id);return}
   let result
   try{result=await d.call(id)}
   catch{
    if(signal.aborted)return
    counts.unavailable++
    result=null // clear this view, never pass through a provider's error
   }
   if(signal.aborted)return
   waiting.delete(id)
   try{present(result);counts.displayed++}
   catch{counts.unavailable++}
  }))
 }
 return Object.freeze({refresh,report:()=>({...counts,waiting:waiting.size})})
}

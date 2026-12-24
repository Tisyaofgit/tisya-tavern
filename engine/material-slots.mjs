import {selectCandidates} from './condition-engine.mjs'

// Pure per-request selection. Adapters own record/field permissions and the
// output format. Only trusted registrations provide rank, conditions or read.
// A row's own data cannot supply its own authority or change its slot.
export function materialSlots(registrations,{facts={},authorize,limits={}}){
 if(typeof authorize!=='function')throw Object.assign(Error('缺少资料授权检查'),{code:'SLOT_AUTHORITY'})
 const result=new Map(),seen=new Map()
 const eligible=selectCandidates(registrations,facts,authorize)
 for(const entry of eligible){
  const {slot}=entry
  if(!result.has(slot)){result.set(slot,[]);seen.set(slot,new Set())}
  const rows=result.get(slot),used=seen.get(slot)
  const cap=Object.hasOwn(limits,slot)?limits[slot]:Infinity
  if(rows.length>=cap)continue
  for(const value of entry.read()){
   if(rows.length>=cap)break
   const id=entry.identity?entry.identity(value):value
   if(used.has(id))continue
   used.add(id)
   rows.push(value)
  }
 }
 return result
}
export function collectMaterial(slots){
 const sources=Object.entries(slots).map(([slot,values])=>({slot,read:()=>values}))
 // The matrix projection already applied both record and field visibility.
 return materialSlots(sources,{authorize:entry=>Object.hasOwn(slots,entry.slot)})
}
export function approvedEvidence(rows,scope,allowed){
 if(!scope?.world||!scope.branch||!scope.session||!Number.isFinite(scope.at))return []
 const entries=rows.map(row=>({slot:'evidence',row,read:()=>[row],identity:r=>r.ref??r}))
 const result=materialSlots(entries,{authorize:({row:m})=>m.adopted===true&&m.fieldApproved===true&&
   m.world===scope.world&&m.branch===scope.branch&&m.session===scope.session&&
   Number.isFinite(m.at)&&m.at>=0&&m.at<=scope.at&&allowed(m)})
 return result.get('evidence')||[]
}

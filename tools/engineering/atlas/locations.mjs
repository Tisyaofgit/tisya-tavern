// Directed location evidence. A headquarters is not an area of activity.
// A storage entry conveys neither title to a copy nor its possessor's name.
import {evidence,absent} from './evidence.mjs'
import {tableForKind} from './sources.mjs'

const H='T_DYN_HOLDINGS_INVENTORY',O=tableForKind('organization')
export function locations({state,api,scope,meta,rows,tick,holdings}){
 if(!scope||scope.audience==='character')return
 const {record,read,time}=evidence({state,api,scope,meta})
 const places=new Set(),instances=new Map()
 for(const row of rows){
  if(row.kind==='place')places.add(row.id)
  if(row.kind==='instance'&&row.template?.kind==='asset')instances.set(row.id,row)
 }
 for(const row of rows){
  if(row.kind!=='organization')continue
  const location=read(O,row.id,'headquarters_ref')
  if(places.has(location))row.headquarters=location
 }
 if(!Number.isSafeInteger(tick))return
 // A complete, authorized slice comes from the owner. Never choose between
 // two overlapping holdings, even when they both mention the same room.
 const relevant=new Map(),blocked=new Set()
 for(const id of new Set(holdings)){
  const holding=record(H,id),copy=read(H,id,'item_instance_ref')
  if(!holding||!instances.has(copy))continue
  const start=time(H,id,'holding_start')
  const end=absent(holding,'holding_end')?Infinity:time(H,id,'holding_end')
  if(!(start<end)){blocked.add(copy);continue}
  if(start>tick||end<=tick)continue
  const at=read(H,id,'location_ref')
  if(relevant.has(copy)||!places.has(at)||read(H,id,'item_ref')!==instances.get(copy).template.id){
   blocked.add(copy)
   continue
  }
  relevant.set(copy,at)
 }
 for(const [id,place] of relevant)if(!blocked.has(id))instances.get(id).storedAt=place
}

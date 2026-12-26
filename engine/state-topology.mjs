// S02 is an authoring check for one selected S01 domain. Its arrows describe
// structure only. Neither visiting a node nor finding a path adopts a fact.
import {validKey} from './condition-engine.mjs'
const check=ok=>{if(!ok)throw Object.assign(Error('Invalid state topology'),{code:'STATE_TOPOLOGY_RULE'})}
const shape=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).every(k=>keys.includes(k))
function search(starts,adjacent){
 const parents=new Map(starts.map(k=>[k,null]))
 for(const k of parents.keys())for(const n of adjacent.get(k))if(!parents.has(n))parents.set(n,k)
 return parents
}
// Iterative Kosaraju. Avoid recursion on long itineraries and never enumerate
// every cycle or create an all-pairs reachability matrix.
function loops(forward,reverse){
 const seen=new Set(),end=[],groups=[]
 for(const root of forward.keys()){
  if(seen.has(root))continue
  const stack=[[root,0]]
  seen.add(root)
  while(stack.length){
   const top=stack.at(-1),list=forward.get(top[0])
   if(top[1]===list.length){end.push(stack.pop()[0]);continue}
   const child=list[top[1]++]
   if(!seen.has(child)){seen.add(child);stack.push([child,0])}
  }
 }
 seen.clear()
 for(const k of end.reverse()){
  if(seen.has(k))continue
  const group=new Set([k])
  seen.add(k)
  for(const n of group)for(const p of reverse.get(n))if(!seen.has(p)){seen.add(p);group.add(p)}
  if(group.size>1||forward.get(k).includes(k))groups.push([...group])
 }
 return groups
}
export function inspectStateTopology(domain,graph){
 check(validKey(domain?.key)&&Array.isArray(domain.values)&&domain.values.length>=2&&domain.values.length<=256)
 const allowed=new Set(domain.values),key=domain.key
 check(allowed.size===domain.values.length&&[...allowed].every(validKey))
 check(shape(graph,['domain','start','nodes'])&&graph.domain===key&&Array.isArray(graph.nodes)&&graph.nodes.length>0&&graph.nodes.length<=16384)
 const forward=new Map(),reverse=new Map(),values=new Map(),terminals=[],ongoing=new Set(),deadEnds=[]
 let edges=0
 for(const row of graph.nodes){
  check(shape(row,['id','value','next','end','ongoing'])&&validKey(row.id)&&!forward.has(row.id)&&allowed.has(row.value))
  check(Array.isArray(row.next)&&(edges+=row.next.length)<=131072&&new Set(row.next).size===row.next.length)
  check([row.end,row.ongoing].every(x=>x===undefined||typeof x==='boolean'))
  if(row.end){check(!row.next.length&&!row.ongoing);terminals.push(row.id)}
  else if(row.ongoing)ongoing.add(row.id)
  else if(!row.next.length)deadEnds.push(row.id)
  values.set(row.id,row.value)
  forward.set(row.id,[...row.next]);reverse.set(row.id,[])
 }
 check(forward.has(graph.start))
 for(const [k,list] of forward)for(const n of list){check(forward.has(n));reverse.get(n).push(k)}
 const cycles=loops(forward,reverse),steady=[]
 // An intentional ongoing component must be cyclic, entirely declared, and
 // closed. A missing arrow cannot be waived by marking that node ongoing.
 for(const members of cycles){
  if(!members.some(k=>ongoing.has(k)))continue
  const group=new Set(members)
  for(const k of members)check(ongoing.delete(k)&&forward.get(k).every(n=>group.has(n)))
  steady.push(...members)
 }
 check(!ongoing.size)
 const reached=search([graph.start],forward),escaped=search([...terminals,...steady],reverse)
 const all=[...forward.keys()],unreachable=all.filter(k=>!reached.has(k)),trapped=all.filter(k=>!escaped.has(k))
 const ok=!unreachable.length&&!trapped.length
 const report={ok,nodes:all.length,edges,terminals,steady,cycles,unreachable,trapped,deadEnds}
 function route(from,to){
  if(!forward.has(from)||!forward.has(to))return null
  const parents=search([from],forward)
  if(!parents.has(to))return null
  const out=[]
  for(let n=to;n!==null;n=parents.get(n))out.push(n)
  return out.reverse()
 }
 // Multiple nodes may have the same value. Require an explicit candidate.
 // A readable value alone does not grant permission to use it.
 function accepts(view,id){
  if(!ok||!values.has(id))return false
  try{
   const current=view.get(key)
   return current?.key===key&&current.value===values.get(id)&&current.adopted===true
  }catch{return false}
 }
 return Object.freeze({inspect:()=>structuredClone(report),route,accepts,
  direct:(a,b)=>forward.get(a)?.includes(b)??false})
}
export const stateTopologyDataReader=(graph,reader)=>async()=>{
 const base=await reader?.()
 if(!graph)return {...base,stateTopology:{stage:'empty',code:'STATE_TOPOLOGY_EMPTY'}}
 try{
  const r=graph.inspect()
  const counts=[r.nodes,r.edges,r.terminals.length,r.steady.length,r.cycles.length,r.unreachable.length,r.trapped.length,r.deadEnds.length]
  check(counts.every(n=>Number.isSafeInteger(n)&&n>=0))
  return {...base,stateTopology:{stage:r.ok?'available':'error',code:r.ok?'STATE_TOPOLOGY_SUMMARY':'STATE_TOPOLOGY_BLOCKED',
   ...Object.fromEntries(['nodes','edges','ends','ongoing','cycles','unreachable','trapped','deadEnds'].map((k,i)=>[k,counts[i]]))}}
 }catch{return {...base,stateTopology:{stage:'error',code:'STATE_TOPOLOGY_DIAGNOSTIC'}}}
}

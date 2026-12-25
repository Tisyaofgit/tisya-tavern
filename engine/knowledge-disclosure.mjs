// The host binds authenticated identities, approved excerpts and verification.
// No command supplies prose, a destination, a grant duration or a belief.
import {clone,digest,fail,stableId} from './common.mjs'
const books='X_DISCLOSURE_BOOKS',routes='X_DISCLOSURE_ROUTES',beliefs='X_DISCLOSURE_BELIEFS'
const text=(s,n=200)=>typeof s==='string'&&s.length>0&&s.length<=n&&s.trim()===s
const requireOk=(ok,code='DISCLOSURE_DENIED')=>{if(!ok)fail(code,'此项不可用')}
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const read=(e,t,k)=>Object.hasOwn(e.rows(t),k)?e.record(t,k).values.entry:null
function put(e,t,k,entry){
 if(read(e,t,k))e.set([t,k,'entry',[]],entry)
 else e.newRecord(t,{entry},k)
}
const sender=new Set(['grant','deliver','revoke','interrupt'])
const receiver=new Set(['open','doubt','accept','decline'])
export function bindDisclosure(e,{id,policy,authorize,resolve,verify,mirror}){
 const domain=scope(e)
 requireOk(!e.inTransaction&&text(id)&&domain.every(x=>text(x))&&[authorize,resolve,verify].every(x=>typeof x==='function')&&
  (mirror===undefined||typeof mirror==='function')&&Array.isArray(policy?.routes)&&Array.isArray(policy?.initial),'DISCLOSURE_BIND')
 const {routes:list,initial}=clone(policy),index=new Map(),incoming=new Map()
 const restricted=new Set(list.filter(r=>r?.mode==='personal').map(r=>r.source))
 const book=stableId([books,domain,id]),version=digest([list,initial])
 const now=()=>e.clock().ordinal(),routeKey=k=>stableId([routes,book,k])
 const key=(actor,topic)=>stableId([beliefs,book,actor,topic])
 const belief=(actor,topic)=>read(e,beliefs,key(actor,topic))
 const row=r=>read(e,routes,routeKey(r.key))
 for(const r of list){
  requireOk(r&&typeof r==='object','DISCLOSURE_POLICY')
  requireOk([r.key,r.topic,r.from,r.to,r.source,r.channel].every(x=>text(x))&&r.to!==r.from&&
   !index.has(r.key)&&['quote','personal'].includes(r.mode)&&
   (r.until===undefined?(r.mode==='quote'&&r.minutes===undefined||Number.isSafeInteger(r.minutes)&&r.minutes>0):Number.isSafeInteger(r.until)&&r.minutes===undefined)&&
   (r.mode==='personal'||!restricted.has(r.source))&&
   (r.stopAfter===undefined||r.mode==='personal'&&Number.isSafeInteger(r.stopAfter)&&r.stopAfter>0)&&
   (r.independent===undefined||r.mode==='quote'&&typeof r.independent==='boolean')&&
   (r.forward===undefined||r.mode==='quote'&&typeof r.forward==='boolean'),'DISCLOSURE_POLICY')
  index.set(r.key,r)
  if(!incoming.has(r.to))incoming.set(r.to,[])
  incoming.get(r.to).push(r)
 }
 const current=()=>requireOk(domain.every((v,i)=>scope(e)[i]===v),'DISCLOSURE_SCOPE')
 function ready(){
  current()
  requireOk(read(e,books,book)?.version===version,'DISCLOSURE_POLICY')
 }
 function permit(actor,action,r){
  requireOk(text(actor)&&authorize({book,actor,action,route:r?.key,channel:r?.channel,from:r?.from,to:r?.to})===true)
 }
 function excerpt(source,historical=false){
  let x
  try{x=resolve({source,historical})}catch{requireOk(false)}
  requireOk(x?.source===source&&text(x.body,32000)&&(historical||x.active===true))
  return {source,body:x.body,seal:digest([source,x.body])}
 }
 // Recheck the entire permission chain at handoff. Revocation blocks new
 // disclosures, but cannot retroactively remove an observation.
 function live(r,x,visited=new Set(),received=false){
  requireOk(x&&!x.revoked&&!visited.has(r.key)&&(received||x.until===null||now()<x.until))
  visited.add(r.key)
  const a=excerpt(r.source)
  requireOk(a.seal===x.seal)
  if(r.mode==='quote'){
   const b=belief(r.from,r.topic)
   requireOk(b?.forward===true&&b.seal===x.seal&&b.via===x.via)
   if(b.via!==null){
    const prev=index.get(b.via),p=row(prev)
    requireOk(p?.state==='accepted'&&prev.forward===true&&prev.to===r.from&&p.seal===a.seal)
    // Separately authorized reprints still require an accepted source,
    // but do not inherit the first delivery window.
    if(!r.independent)live(prev,p,visited)
   }
  }
  return a
 }
 function remember(actor,topic,a,via,forward){
  const k=key(actor,topic),before=belief(actor,topic)
  const x={...a,via,forward,at:now(),revision:e.data.runtime.revision+1}
  put(e,beliefs,k,x)
  if(mirror)requireOk(mirror({actor,topic,body:a.body,source:a.source,channel:index.get(via)?.channel??null,
   ref:stableId([k,x.revision]),previous:before?stableId([k,before.revision]):null})===true,'DISCLOSURE_MIRROR')
 }
 function register(actor){
  permit(actor,'register')
  for(const t of [books,routes,beliefs]){
   if(!e.data.schema[t])e.registerTable(t,[{key:'entry',type:'JSON',read_only:true,program_owned:true,prompt_omit:true}])
   const f=e.spec(t,'entry')
   requireOk(f.type==='JSON'&&f.read_only===true&&f.program_owned===true&&f.prompt_omit===true,'DISCLOSURE_TABLE')
  }
  requireOk(!read(e,books,book),'DISCLOSURE_EXISTS')
  put(e,books,book,{version})
  for(const b of initial){
   requireOk(!restricted.has(b.source)&&[b.actor,b.topic,b.source].every(v=>text(v))&&typeof b.forward==='boolean'&&!belief(b.actor,b.topic),'DISCLOSURE_POLICY')
   remember(b.actor,b.topic,excerpt(b.source,true),null,b.forward)
  }
  return {state:'registered'}
 }
 function write(actor,action,k){
  if(action==='register'&&k===null)return register(actor)
  ready()
  const r=index.get(k)
  requireOk(r&&(sender.has(action)&&actor===r.from||receiver.has(action)&&actor===r.to))
  permit(actor,action,r)
  const prev=row(r),x=prev?clone(prev):null
  if(action==='grant'){
   requireOk(!x,'DISCLOSURE_USED')
   const a=excerpt(r.source)
   const grant={state:'granted',at:now(),seal:a.seal,until:r.until??(r.minutes===undefined?null:now()+r.minutes),
    via:r.mode==='quote'?belief(actor,r.topic)?.via:null,revoked:false}
   live(r,grant)
   put(e,routes,routeKey(k),grant)
   return {state:grant.state}
  }
  requireOk(x)
  if(action==='revoke'){
   requireOk(!x.revoked)
   x.revoked=true
  }else if(action==='deliver'){
   requireOk(x.state==='granted')
   live(r,x)
   x.state='delivered'
  }else if(action==='open'||action==='interrupt'){
   requireOk(x.state==='delivered')
   const a=live(r,x)
   if(action==='interrupt'){
    // The approved cut point is measured in code points, never supplied by
    // the caller. Consuming even a prefix ends this one-time hearing.
    const chars=Array.from(a.body)
    requireOk(r.mode==='personal'&&r.stopAfter>0&&r.stopAfter<chars.length)
    x.body=chars.slice(0,r.stopAfter).join('')
    x.state='interrupted'
    x.revoked=true
   }else{
    x.body=a.body
    x.state='opened'
   }
   x.heard=digest([r.source,x.body])
   x.base=belief(actor,r.topic)?.revision??null
  }else if(action==='decline'){
   requireOk(['delivered','opened','doubted'].includes(x.state))
   x.state='declined'
  }else{
   requireOk(r.mode==='quote'&&['opened','doubted'].includes(x.state))
   if(action==='doubt'){
    requireOk(x.state==='opened')
    x.state='doubted'
   }else{
    const a=live(r,x,new Set(),true)
    requireOk((belief(actor,r.topic)?.revision??null)===x.base,'DISCLOSURE_SUPERSEDED')
    requireOk(verify({actor,route:k,source:r.source,seal:a.seal})===true,'DISCLOSURE_UNVERIFIED')
    remember(actor,r.topic,a,k,r.forward===true)
    x.state='accepted'
   }
  }
  x[action+'At']=now()
  put(e,routes,routeKey(k),x)
  return {state:x.revoked?'revoked':x.state}
 }
 function execute(operation,revision,actor,action,k=null){
  current()
  requireOk(!e.inTransaction&&[operation,actor,action].every(v=>text(v))&&(k===null||text(k)),'DISCLOSURE_CONTEXT')
  return e.transaction(operation,{book,version,revision,actor,action,k},()=>{
   requireOk(e.data.runtime.revision===revision,'DISCLOSURE_STALE')
   return write(actor,action,k)
  })
 }
 // Private recall is for the authenticated subject only. Never use this
 // function for a post, outgoing message or shared prompt.
 function recall(actor,topic){
  ready();permit(actor,'recall');requireOk(text(topic))
  const b=belief(actor,topic),memories=[]
  let unread=0
  for(const r of incoming.get(actor)??[]){
   if(r.topic!==topic)continue
   const x=row(r)
   if(x?.state==='delivered'){
    try{live(r,x);unread++}catch{}
   }
   if(x?.body&&digest([r.source,x.body])===x.heard)memories.push({body:x.body,state:x.state,channel:r.channel})
  }
  return {belief:b?.body??null,unread,memories}
 }
 // Explicit, exact route. Personal hearing never enters the export path.
 function outgoing(actor,k,channel,to){
  try{
   ready()
   const r=index.get(k)
   requireOk(r?.mode==='quote'&&r.from===actor&&r.channel===channel&&r.to===to)
   permit(actor,'outgoing',r)
   const x=row(r)
   requireOk(x?.state==='delivered')
   return [live(r,x).body]
  }catch{return []}
 }
 function audit(actor){
  ready();permit(actor,'audit')
  return list.map(r=>{
   const x=row(r)
   let usable=false
   if(x)try{live(r,x);usable=true}catch{}
   return {key:r.key,state:x?.state??'idle',revoked:x?.revoked??false,until:x?.until??null,usable}
  })
 }
 return Object.freeze({execute,recall,outgoing,audit})
}
export function disclosureDiagnostics(data){
 try{
  const all=Object.values(data.tables[routes]??{}).map(r=>r.values.entry)
  const count=Object.keys(data.tables[beliefs]??{}).length
  return {stage:count||all.length?'available':'empty',code:'DISCLOSURE_SUMMARY',beliefs:count,grants:all.length,
   opened:all.filter(x=>x.openAt!==undefined||x.interruptAt!==undefined).length,accepted:all.filter(x=>x.state==='accepted').length,
   revoked:all.filter(x=>x.revoked).length}
 }catch{return {stage:'error',code:'DISCLOSURE_DIAGNOSTIC'}}
}
export const disclosureDataReader=(e,reader)=>async()=>({...await reader?.(),disclosure:disclosureDiagnostics(e.data)})

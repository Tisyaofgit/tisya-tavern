// The trusted host supplies witnessed excerpts, proof identities and actions.
// A model cannot turn a quotation or a proposed next step into fulfillment.
import {clone,fail,sha256,stableId} from './common.mjs'
import {quotePointer,quoteValue,displayParagraphQuote} from './paragraph-quotes.mjs'
const books='X_MEMORY_BOOKS',events='X_MEMORY_JOURNAL',choices='X_MEMORY_CHOICES',duties='X_MEMORY_DUTIES',proofs='X_MEMORY_PROOFS'
const tables=[books,events,choices,duties,proofs]
const text=(x,n=180)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n
const guard=(v,code='MEMORY_FIELDS')=>{if(!v)fail(code,'本次记录缺少依据或不可用')}
const own=(e,t,id)=>Object.hasOwn(e.rows(t),id)?e.record(t,id).values.entry:null
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const distinct=xs=>Array.isArray(xs)&&xs.length>0&&xs.every(x=>text(x))&&xs.length===new Set(xs).size
const phase=(d,now)=>d.closed??(d.credited===d.total?'awaiting':now>=d.due?'overdue':d.credited?'partial':'open')
const validMethods=new Set(['record','learn','choose','promise','credit','close','waive'])
const table='T_DYN_EVENTS',field='exact_dialogues'

// Save coordinates only, never a copy of dialogue or the source paragraph.
function pointer(e,q,domain){
 const s=e.data.runtime.sources?.[q?.source]
 const code='MEMORY_SOURCE'
 guard(s&&(s.world_ref??domain[0])===domain[0]&&(s.session_ref??domain[1])===domain[1]&&s.branch===domain[2]&&q.source===s.branch+'/'+s.entry_id+'@'+s.revision&&
  typeof s.body_raw==='string'&&s.body_sha256===sha256(s.body_raw)&&q.hash===s.body_sha256&&
  typeof q.paragraph==='string'&&/^P[1-9]\d*$/.test(q.paragraph)&&Array.isArray(s.fragments),code)
 const n=Number(q.paragraph.slice(1)),p=s.fragments[n-1]
 guard(p&&Number.isSafeInteger(p.source_start)&&Number.isSafeInteger(p.source_end)&&p.source_start>=0&&
  p.source_end>p.source_start&&p.source_end<=s.body_raw.length&&s.body_raw.slice(p.source_start,p.source_end)===p.raw_block&&
  sha256(p.raw_block)===p.sha256&&typeof p.chunk_text==='string'&&p.raw_block.trim().replace(/^\d+[ \t\u3000]*(?:\r?\n)?/u,'')===p.chunk_text.trim()&&
  Number(/^\s*(\d+)/.exec(p.raw_block)?.[1])===n,code)
 guard(quoteValue(table,field,q.paragraph,s)===q.paragraph,code)
 return {...quotePointer(table,field,q.paragraph),source_key:q.source,entry_id:s.entry_id,revision:s.revision,body_sha256:q.hash}
}
export function bindEventMemory(e,{id,authorize,capture,mirror}){
 const domain=scope(e)
 guard(!e.inTransaction&&text(id)&&domain.every(v=>text(v))&&typeof authorize==='function'&&typeof capture==='function'&&
  (mirror===undefined||typeof mirror==='function'),'MEMORY_BIND')
 const book=stableId([books,domain,id]),now=()=>e.clock().ordinal()
 const current=()=>guard(domain.every((x,i)=>scope(e)[i]===x),'MEMORY_SCOPE')
 const ref=(t,k)=>{guard(text(k));return stableId([t,book,k])}
 const read=(t,k)=>own(e,t,ref(t,k))
 const add=(t,k,data)=>e.newRecord(t,{entry:data},ref(t,k))
 const permit=(actor,action,key)=>guard(text(actor)&&authorize({actor,action,key,book})===true,'MEMORY_DENIED')
 function ready(){current();guard(own(e,books,book)?.book===book,'MEMORY_BIND')}
 function register(){
  for(const t of tables){
   if(!e.data.schema[t])e.registerTable(t,[{key:'entry',type:'JSON',read_only:true,program_owned:true,prompt_omit:true}])
   const f=e.spec(t,'entry')
   guard(f.type==='JSON'&&f.read_only===true&&f.program_owned===true&&f.prompt_omit===true,'MEMORY_TABLE')
  }
  guard(!own(e,books,book),'MEMORY_EXISTS')
  e.newRecord(books,{entry:{book}},book)
  return {state:'registered'}
 }
 function witness(items,action){
  guard(Array.isArray(items)&&new Set(items.map(i=>i.actor)).size===items.length,'MEMORY_WITNESS')
  return items.map(({actor,kind,memory})=>{
   guard(text(actor)&&(action==='learn'?kind==='later':['participant','witness','present'].includes(kind))&&
    (kind==='present'?memory===undefined:text(memory,4000)),'MEMORY_WITNESS')
   return kind==='present'?{actor,kind}:{actor,kind,memory}
  })
 }
 function settle(actor,action,k,x,at){
  const d=clone(read(duties,x.duty))
  guard(d&&!d.closed&&at>=d.opened&&(action==='credit'||at>=d.last),'MEMORY_INACTIVE')
  guard(actor===d.to,'MEMORY_RECEIVER')
  guard(text(x.proof)&&!read(proofs,x.proof),'MEMORY_PROOF')
  if(action==='credit'){
   guard(distinct(x.units)&&x.units.length<=d.total-d.credited,'MEMORY_COUNT')
   for(const u of x.units){
    const token=stableId([x.duty,u])
    guard(!own(e,proofs,token),'MEMORY_DUPLICATE_UNIT')
    e.newRecord(proofs,{entry:{event:k}},token)
   }
   d.credited+=x.units.length
   if(at>=d.due)d.late=true
  }else if(action==='close'){
   guard(d.credited===d.total,'MEMORY_UNFINISHED')
   d.closed='fulfilled'
  }else{
   guard(d.credited<d.total&&distinct(x.consent)&&x.consent.length===2&&x.consent.includes(d.from)&&x.consent.includes(d.to),'MEMORY_CONSENT')
   d.closed='waived'
   if(at>=d.due)d.late=true
  }
  add(proofs,x.proof,{event:k})
  d.last=Math.max(d.last,at);d.latest=k
  e.set([duties,ref(duties,x.duty),'entry',[]],d)
  return {duty:x.duty,credited:d.credited,state:phase(d,now()),total:d.total}
 }
 function write(actor,action,key){
  permit(actor,action,key)
  if(action==='register'&&key===null)return register()
  ready()
  guard(validMethods.has(action)&&text(key),'MEMORY_ACTION')
  guard(!read(events,key),'MEMORY_EXISTS')
  const x=capture({actor,action,key,book})
  guard(x&&x.action===action&&text(x.summary,4000)&&text(x.origin),'MEMORY_CAPTURE')
  const at=x.at??now()
  guard(Number.isSafeInteger(at)&&at<=now(),'MEMORY_TIME')
  const origin=stableId(['origin',book,x.origin])
  guard(!own(e,proofs,origin),'MEMORY_ORIGIN')
  const views=witness(x.views,action),pointerData=x.quote?pointer(e,x.quote,domain):null
  const row={at,recordedAt:now(),action,summary:x.summary,views,pointer:pointerData}
  if(x.parent!==undefined){
   const prior=read(events,x.parent)
   guard(prior&&prior.at<=at,'MEMORY_CAUSE')
   row.parent=x.parent
  }
  if(action==='learn')guard(row.parent&&views.length===1&&!pointerData,'MEMORY_LEARN')
  if(x.path!==undefined){
   const c=read(choices,x.path.group)
   guard(c&&c.option===x.path.option&&c.at<=at,'MEMORY_PATH')
   row.choice=c.event
  }
  let result={state:'recorded'}
  if(action==='choose'){
   guard(text(x.option)&&text(x.group)&&!read(choices,x.group)&&
    (x.before===undefined||Number.isSafeInteger(x.before)&&at<x.before),'MEMORY_CHOICE')
   add(choices,x.group,{option:x.option,event:key,at})
  }else if(action==='promise'){
   guard(actor===x.from&&text(x.to)&&x.from!==x.to&&Number.isSafeInteger(x.total)&&x.total>0&&
    Number.isSafeInteger(x.due)&&x.due>at&&text(x.label,500),'MEMORY_TERMS')
   guard([x.from,x.to].every(a=>views.some(w=>w.actor===a&&w.kind==='participant')),'MEMORY_PARTIES')
   const d={from:x.from,to:x.to,total:x.total,credited:0,label:x.label,due:x.due,opened:at,last:at,late:false,latest:key}
   add(duties,key,d)
   result={state:phase(d,now()),credited:0,total:d.total}
  }else if(['credit','close','waive'].includes(action)){
   result=settle(actor,action,key,x,at)
   row.settlement=result
  }
  e.newRecord(proofs,{entry:{event:key}},origin)
  add(events,key,row)
  if(mirror)guard(mirror({ref:ref(events,key),action,at,summary:x.summary,pointer:clone(pointerData),
   participants:views.map(({actor,kind})=>({actor,kind})),result:clone(result)})===true,'MEMORY_MIRROR')
  return result
 }
 function execute(op,revision,actor,action,key=null){
  current()
  guard(!e.inTransaction&&[op,actor,action].every(v=>text(v))&&(key===null||text(key)),'MEMORY_CONTEXT')
  return e.transaction(op,{book,revision,actor,action,key},()=>{
   guard(revision===e.data.runtime.revision,'MEMORY_STALE')
   return write(actor,action,key)
  })
 }
 function inspect(actor,key){
  ready();permit(actor,'inspect',key)
  const row=read(events,key)
  guard(row,'MEMORY_MISSING')
  const p=row.pointer
  let original=null
  if(p){
   const value=p.quote_paragraphs
   const s=e.data.runtime.sources?.[p.source_key]
   if((s?.world_ref??domain[0])!==domain[0]||(s?.session_ref??domain[1])!==domain[1])return {...clone(row),original:null}
   original=displayParagraphQuote(e.data,{audience:'author',branch_ref:domain[2]},table,
    {values:{[field]:value},metadata:{[field]:{source_pointer:p}}},field,value)
  }
  return {...clone(row),original}
 }
 function recall(actor,keys){
  ready();guard(Array.isArray(keys));permit(actor,'recall',null)
  const out=[]
  for(const key of new Set(keys)){
   if(!text(key)||authorize({actor,action:'remember',book,key})!==true)continue
   const x=read(events,key),v=x?.views.find(a=>a.actor===actor)
   if(v?.memory)out.push({at:x.at,kind:v.kind,memory:v.memory})
  }
  return out.sort((a,b)=>a.at-b.at)
 }
 function pending(actor,keys,{history=false}={}){
  ready();guard(Array.isArray(keys));permit(actor,'pending',null)
  const out=[]
  for(const key of new Set(keys)){
   if(!text(key)||authorize({actor,action:'balance',book,key})!==true)continue
   const d=read(duties,key)
   if(!d||![d.from,d.to].includes(actor)||d.closed&&!history)continue
   out.push({label:d.label,total:d.total,credited:d.credited,remaining:d.closed?0:d.total-d.credited,
    waived:d.closed==='waived'?d.total-d.credited:0,due:d.due,late:d.late||phase(d,now())==='overdue',state:phase(d,now())})
  }
  return out
 }
 return Object.freeze({execute,inspect,recall,pending})
}
export function memoryDiagnostics(data){
 try{
  const rows=t=>Object.values(data.tables[t]??{}).map(x=>x.values.entry)
  const a=rows(events),d=rows(duties)
  return {stage:a.length?'available':'empty',code:'MEMORY_SUMMARY',events:a.length,quotes:a.filter(x=>x.pointer).length,
   late:a.filter(x=>x.action==='learn').length,unresolved:d.filter(x=>!x.closed).length,
   fulfilled:d.filter(x=>x.closed==='fulfilled').length,waived:d.filter(x=>x.closed==='waived').length}
 }catch{return {stage:'error',code:'MEMORY_DIAGNOSTIC'}}
}
export const eventMemoryDataReader=(e,reader)=>async()=>({...await reader?.(),memory:memoryDiagnostics(e.data)})

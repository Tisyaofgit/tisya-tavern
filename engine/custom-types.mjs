// Optional world-defined objects. Descriptions are data, never executable effects.
// The trusted caller supplies identity and reference checks, even on re-open.
import {clone,digest,fail,stableId} from './common.mjs'
import {normalizeIdentityName as normalize} from './object-identity.mjs'

const heads='X_TYPE_HEADS',versions='X_TYPE_VERSIONS',items='X_TYPE_INSTANCES'
const editions='X_TYPE_EDITIONS',names='X_TYPE_NAMES',history='X_TYPE_HISTORY',receipts='X_TYPE_USES'
const read=(e,t,k)=>Object.hasOwn(e.rows(t),k)?e.record(t,k).values.entry:null
const add=(e,t,k,entry)=>e.newRecord(t,{entry},k)
const put=(e,t,k,v)=>e.set([t,k,'entry',[]],v)
const text=(x,n=200)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=n
const id=x=>text(x,80)&&/^[a-z][a-z0-9_-]*$/.test(x)&&!Object.hasOwn(Object.prototype,x)
const check=(v,code='TYPE_SCHEMA')=>{if(!v)fail(code,'对象类型、版本或操作条件不符')}
const plain=x=>x&&Object.getPrototypeOf(x)===Object.prototype
const shape=(o,allowed)=>check(plain(o)&&Object.keys(o).every(k=>allowed.includes(k)),'TYPE_FIELDS')
const int=Number.isSafeInteger
const unique=xs=>new Set(xs.map(normalize)).size===xs.length
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
function validate(c){
 shape(c,['id','title','version','fields','actions','ownerField','uniqueBy'])
 check(id(c.id)&&text(c.title)&&int(c.version)&&c.version>0)
 for(const list of [c.fields,c.actions]){
  check(Array.isArray(list)&&list.length>0&&list.every(f=>plain(f)&&id(f.id)&&text(f.label)))
  check(unique(list.map(f=>f.id))&&unique(list.map(f=>f.label)),'TYPE_DUPLICATE')
 }
 const fields=new Map(c.fields.map(f=>[f.id,f]))
 for(const f of c.fields){
  const types={reference:['target'],choice:['values'],integer:['min','max'],text:[],boolean:[]}
  check(typeof f.kind==='string'&&Object.hasOwn(types,f.kind))
  shape(f,['id','label','kind','required','visibility',...types[f.kind]])
  check(typeof f.required==='boolean'&&['owner','use','public'].includes(f.visibility))
  if(f.kind==='reference')check(id(f.target))
  if(f.kind==='choice')check(Array.isArray(f.values)&&f.values.length&&f.values.every(v=>text(v))&&unique(f.values))
  if(f.kind==='integer')check(int(f.min)&&int(f.max)&&f.min<=f.max)
 }
 const required=(k,kind)=>fields.get(k)?.required===true&&fields.get(k).kind===kind
 if(c.ownerField!==undefined)check(required(c.ownerField,'reference'))
 if(c.uniqueBy!==undefined)check(Array.isArray(c.uniqueBy)&&c.uniqueBy.length>0&&unique(c.uniqueBy)&&c.uniqueBy.every(k=>fields.get(k)?.required))
 for(const a of c.actions){
  check(['finalize','use','archive'].includes(a.verb))
  shape(a,a.verb==='use'?['id','label','verb','meter','channel','oncePerOccasion']:['id','label','verb'])
  if(a.oncePerOccasion!==undefined)check(typeof a.oncePerOccasion==='boolean')
  if(a.meter!==undefined)check(required(a.meter,'integer')&&fields.get(a.meter).min===0&&fields.get(a.meter).max>0)
  if(a.channel!==undefined)check(required(a.channel,'choice'))
 }
 check(c.actions.some(a=>a.verb==='finalize'))
}
function value(f,v){
 if(f.kind==='integer')return int(v)&&v>=f.min&&v<=f.max
 if(f.kind==='boolean')return typeof v==='boolean'
 if(f.kind==='choice')return f.values.includes(v)
 return text(v,f.kind==='text'?16000:200)
}
function projection(c,values,mode){
 return Object.fromEntries(c.fields.filter(f=>Object.hasOwn(values,f.id)&&(mode==='owner'||f.visibility==='public'||
  (mode==='use'&&f.visibility==='use'))).map(f=>[f.id,values[f.id]]))
}

export function compileCustomType(input){
 const c=clone(input)
 validate(c)
 const signature=digest(c),keys=c.fields.map(f=>f.id)
 const actions=new Map(c.actions.map(a=>[a.id,a]))
 const preview=Object.freeze({signature,version:c.version,fields:c.fields.length,actions:c.actions.length})
 function bind(e,{authorize,resolve,attestUse}={}){
  const s=scope(e)
  check(!e.inTransaction&&s.every(x=>text(x))&&typeof authorize==='function','TYPE_BIND')
  const family=stableId([heads,s,c.id]),version=stableId([versions,family,c.version])
  const current=()=>check(scope(e).every((x,i)=>x===s[i]),'TYPE_SCOPE')
  const head=()=>read(e,heads,family)
  const at=()=>e.clock().ordinal()
  const nameKey=(actor,title)=>stableId([names,version,actor,normalize(title)])
  function state(){
   current()
   const r=read(e,versions,version)
   if(!r)return 'unregistered'
   check(r.signature===signature&&digest(r.definition)===signature,'TYPE_VERSION')
   return r.active?'active':'retired'
  }
  function allow(actor,action,proof,context={}){
   check(text(actor)&&text(proof,2000)&&authorize({actor,action,proof,type:c.id,version:c.version,...context})===true,'TYPE_DENIED')
  }
  function register(actor,v){
   shape(v,['action','approve','proof'])
   check(v.approve===signature,'TYPE_APPROVAL')
   allow(actor,'register',v.proof)
   const h=head()
   check(state()==='unregistered'&&(!h?c.version===1:!h.active&&h.version+1===c.version),'TYPE_ORDER')
   for(const t of [heads,versions,items,editions,names,history,receipts]){
    if(!e.data.schema[t])e.registerTable(t,[{key:'entry',type:'JSON',read_only:true}])
    check(e.spec(t,'entry').type==='JSON'&&e.spec(t,'entry').read_only===true,'TYPE_TABLE')
   }
   const next={active:true,version:c.version,ref:version}
   if(h)put(e,heads,family,next)
   else add(e,heads,family,next)
   add(e,versions,version,{active:true,definition:c,signature,registered:at(),by:actor,proof:v.proof})
   return {registered:c.version}
  }
  function validateValues(values,actor){
   shape(values,keys)
   for(const f of c.fields){
    if(!Object.hasOwn(values,f.id)){check(!f.required,'TYPE_REQUIRED');continue}
    const v=values[f.id]
    check(value(f,v),'TYPE_VALUE')
    if(f.id===c.ownerField)check(actor===v,'TYPE_OWNER')
    if(f.kind==='reference')check(typeof resolve==='function'&&resolve({target:f.target,ref:v,field:f.id,actor,scope:[...s]})===true,'TYPE_REFERENCE')
   }
  }
  function get(ref){
   check(state()!=='unregistered','TYPE_MISSING')
   const row=text(ref)&&read(e,items,ref)
   check(row&&row.version===version&&row.ref===ref,'TYPE_LINK')
   return clone(row)
  }
  function edition(row){
   const frozen=read(e,editions,row.ref)
   check(frozen?.signature===signature&&digest(frozen.values)===row.seal,'TYPE_EDITION')
   return frozen
  }
  function audit(row,actor,v,verb,details={}){
   const n=++row.sequence
   add(e,history,stableId([history,row.ref,n]),{ref:row.ref,n,actor,verb,action:v.id??null,at:at(),op:e.activeOperation,proof:v.proof,...details})
   return {ref:row.ref,status:row.status,sequence:n}
  }
  function create(actor,v){
   shape(v,['action','title','values','proof'])
   check(text(v.title),'TYPE_TITLE')
   allow(actor,'create',v.proof)
   validateValues(v.values,actor)
   for(const a of c.actions)if(a.meter)check(v.values[a.meter]>0,'TYPE_EMPTY')
   const key=c.uniqueBy?c.uniqueBy.map(k=>v.values[k]):e.activeOperation
   const ref=stableId([items,version,actor,key])
   check(!read(e,items,ref),'TYPE_EXISTS')
   const row={ref,version,title:v.title,owner:actor,status:'draft',draft:v.values,remaining:{},sequence:0}
   const receipt=audit(row,actor,v,'create')
   add(e,items,ref,row)
   const k=nameKey(actor,row.title),prev=read(e,names,k)
   if(prev)put(e,names,k,{refs:[...prev.refs,ref]})
   else add(e,names,k,{refs:[ref]})
   return receipt
  }
  const useKey=(ref,occasion)=>stableId([receipts,ref,occasion])
  function act(actor,v,release){
   const a=actions.get(v.id)
   check(a,'TYPE_ACTION')
   shape(v,a.channel?['action','id','ref','proof','channel']:['action','id','ref','proof'])
   const row=get(v.ref),verb=a.verb
   check(row.owner===actor,'TYPE_OWNER')
   allow(actor,verb,v.proof,{ref:v.ref,id:a.id,channel:v.channel})
   const extra={}
   let permit
   if(verb==='finalize'){
    check(row.status==='draft','TYPE_STATE')
    validateValues(row.draft,actor)
    for(const rule of c.actions)if(rule.meter)row.remaining[rule.meter]=row.draft[rule.meter]
    add(e,editions,row.ref,{signature,at:at(),values:row.draft})
    row.seal=digest(row.draft);row.status='final';delete row.draft
   }else{
    check(row.status==='final','TYPE_STATE')
    const frozen=edition(row)
    if(verb==='archive')row.status='archived'
    else{
     validateValues(frozen.values,actor)
     if(a.channel){
      check(v.channel===frozen.values[a.channel],'TYPE_CHANNEL')
      extra.channel=v.channel
     }
     if(a.oncePerOccasion){
      check(typeof attestUse==='function','TYPE_PERMIT')
      const witness=attestUse({ref:v.ref,actor,id:a.id,proof:v.proof,channel:v.channel,values:projection(c,frozen.values,'public')})
      check(plain(witness)&&text(witness.occasion)&&text(witness.recipient),'TYPE_PERMIT')
      permit={recipient:witness.recipient,occasion:witness.occasion}
      check(!read(e,receipts,useKey(v.ref,permit.occasion)),'TYPE_USED')
      Object.assign(extra,permit)
     }
     if(a.meter){
      const n=row.remaining[a.meter]
      check(int(n)&&n>0,'TYPE_EMPTY')
      row.remaining[a.meter]=n-1;extra.before=n;extra.after=n-1
     }
     release(projection(c,frozen.values,'use'))
    }
   }
   const receipt=audit(row,actor,v,verb,extra)
   put(e,items,row.ref,row)
   if(permit)add(e,receipts,useKey(row.ref,permit.occasion),{...permit,ref:row.ref,sequence:row.sequence,at:at()})
   return receipt
  }
  function execute(op,revision,actor,cmd){
   current()
   check(!e.inTransaction&&text(op)&&text(actor)&&plain(cmd),'TYPE_CONTEXT')
   const v=clone(cmd)
   let released
   const result=e.transaction(op,{version,signature,revision,actor,v},()=>{
    check(revision===e.data.runtime.revision,'TYPE_STALE')
    if(v.action==='register')return register(actor,v)
    check(state()==='active'&&head()?.ref===version&&head().active,'TYPE_INACTIVE')
    if(v.action==='retire'){
     shape(v,['action','proof']);allow(actor,'retire',v.proof)
     put(e,versions,version,{...read(e,versions,version),active:false,retired:at(),retiredBy:actor,reason:v.proof})
     put(e,heads,family,{...head(),active:false})
     return {retired:c.version}
    }
    if(v.action==='create')return create(actor,v)
    check(v.action==='act','TYPE_ACTION')
    return act(actor,v,x=>{released=x})
   })
   // Disclose once after commit. Replays and persisted receipts never carry content.
   if(result.status==='COMMITTED'&&released)result.result.released=released
   return result
  }
  function inspect(actor,ref){
   const row=get(ref)
   allow(actor,'read','read',{ref,owner:row.owner})
   const owner=actor===row.owner
   check(owner||(row.status==='final'&&state()==='active'),'TYPE_DENIED')
   const frozen=row.status==='draft'?null:edition(row)
   const values=projection(c,frozen?.values??row.draft,owner?'owner':'public')
   const fields=c.fields.filter(f=>Object.hasOwn(values,f.id)).map(f=>({id:f.id,label:f.label,value:values[f.id]}))
   return {ref,version:c.version,title:row.title,status:row.status,active:state()==='active',fields,finalized:frozen?.at??null,
    ...(owner?{sequence:row.sequence,remaining:row.remaining}:{})}
  }
  function lookup(actor,title){
   check(state()!=='unregistered'&&text(title),'TYPE_TITLE')
   allow(actor,'lookup','lookup')
   return clone(read(e,names,nameKey(actor,title))?.refs??[])
  }
  function trace(actor,ref,n){
   const row=get(ref)
   check(actor===row.owner,'TYPE_OWNER')
   allow(actor,'trace','trace',{ref})
   check(int(n)&&n>0&&n<=row.sequence,'TYPE_SEQUENCE')
   const event=read(e,history,stableId([history,ref,n]))
   check(event?.ref===ref&&event.n===n,'TYPE_SEQUENCE')
   return clone(event)
  }
  function receipt(actor,ref,occasion){
   get(ref)
   check(text(occasion),'TYPE_PERMIT')
   allow(actor,'receipt','receipt',{ref,occasion})
   const r=read(e,receipts,useKey(ref,occasion))
   check(r&&r.recipient===actor&&r.ref===ref&&r.occasion===occasion,'TYPE_PERMIT')
   return {at:r.at,sequence:r.sequence,occasion:r.occasion}
  }
  function definition(actor){
   check(state()!=='unregistered','TYPE_MISSING')
   allow(actor,'definition','definition')
   return clone(c)
  }
  state()
  return Object.freeze({state,execute,inspect,lookup,trace,receipt,definition})
 }
 return Object.freeze({bind,preview})
}
// Re-open the exact retained definition, independent of any later catalog.
export function openCustomType(e,key,version,bindings){
 const s=scope(e)
 check(id(key)&&int(version)&&version>0&&s.every(x=>text(x)),'TYPE_LINK')
 const row=read(e,versions,stableId([versions,stableId([heads,s,key]),version]))
 check(row?.definition?.id===key&&row.definition.version===version,'TYPE_MISSING')
 return compileCustomType(row.definition).bind(e,bindings)
}
export function customTypeDiagnostics(data){
 try{
  const rows=Object.values(data.tables[versions]??{})
  return {stage:rows.length?'available':'empty',code:'TYPE_SUMMARY',versions:rows.length,active:rows.filter(r=>r.values.entry.active).length,
   instances:Object.keys(data.tables[items]??{}).length,finalized:Object.keys(data.tables[editions]??{}).length,operations:Object.keys(data.tables[history]??{}).length}
 }catch{return {stage:'error',code:'TYPE_DIAGNOSTIC'}}
}
export const customTypeDataReader=(e,reader)=>async()=>({...await reader?.(),customTypes:customTypeDiagnostics(e.data)})

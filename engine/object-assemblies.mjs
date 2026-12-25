// Optional, scoped physical identity. Commands use canonical refs. Names only
// find candidates. Authentication and attestation of evidence belong to the caller.
import {compileInventory} from './inventory.mjs'
import {clone,digest,fail,stableId} from './common.mjs'
import {normalizeIdentityName as norm} from './object-identity.mjs'

const books='X_OBJECT_BOOKS',items='X_OBJECT_INSTANCES',names='X_OBJECT_NAMES'
const history='X_OBJECT_EVIDENCE',worlds='X_WORLD_OPERATIONS'
const check=(v,code='OBJECT_CONFIG')=>{if(!v)fail(code,'对象、交接或引用条件不成立')}
const text=x=>check(typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200,'OBJECT_FIELD')
function key(x){text(x);check(/^[a-z][a-z0-9_-]{0,79}$/.test(x)&&!Object.hasOwn(Object.prototype,x),'OBJECT_KEY')}
const count=(n,min=1,max=1000000)=>check(Number.isSafeInteger(n)&&n>=min&&n<=max,'OBJECT_COUNT')
const fields=(row,s)=>check(row&&Object.getPrototypeOf(row)===Object.prototype&&Object.keys(row).every(k=>s.split(' ').includes(k)),'OBJECT_FIELD')
const list=(xs,max=4096)=>check(Array.isArray(xs)&&xs.length<=max,'OBJECT_LIST')
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const raw=(e,t,r)=>e.rows(t)[r]?.values.item
const create=(e,t,r,x)=>e.newRecord(t,{item:x},r)
const write=(e,t,r,x)=>e.set([t,r,'item',[]],x)
const complete=x=>x.active&&x.slots.every(s=>s.parts.length>=s.min)
const ready=x=>complete(x)&&!x.pending&&x.holder===x.owner
const summary=x=>({ref:x.ref,name:x.name,kind:x.kind,active:x.active})
const snapshot=x=>({...summary(x),owner:x.owner,holder:x.holder,quantity:x.quantity??null,pending:!!x.pending,quarantined:!!x.quarantined,
 ...(x.kind==='portable'?{position:x.position,remaining:x.remaining,opened:x.opened,loan:x.loan}:{}),
 slots:x.slots?.map(s=>({id:s.id,parts:[...s.parts]}))??null,parent:x.parent??null})
function evidence(e,book,ref,record){
 const row=clone(raw(e,items,ref))
 check(row?.book===book,'OBJECT_LINK')
 const id=stableId([book,ref,'history',++row.sequence])
 create(e,history,id,{book,ref,sequence:row.sequence,...record})
 write(e,items,ref,row)
}
// World clock only reads bound machines. The output is attributed at completion.
export function assemblyReady(e,ref){
 const x=raw(e,items,ref)
 check(x?.kind==='assembly'&&scope(e).every((v,i)=>v===x.scope[i]),'OBJECT_LINK')
 return ready(x)
}
export function recordAssemblyOutput(e,ref,at,quantity){
 check(assemblyReady(e,ref),'OBJECT_INCOMPLETE')
 const x=raw(e,items,ref)
 evidence(e,x.book,ref,{action:'produce',at,quantity,then:snapshot(x)})
}
function validate(c){
 fields(c,'id pack models assemblies parts lots inventory')
 key(c.id);if(c.pack!==undefined)text(c.pack)
 const seen=new Set(),models=new Map(),units=new Set(),parts=new Map(),taken=new Set()
 for(const k of ['models','assemblies','parts','lots'])list(c[k]===undefined?[]:c[k])
 function unique(k){key(k);check(!seen.has(k),'OBJECT_DUPLICATE');seen.add(k)}
 function basic(r){unique(r.id);text(r.name);text(r.owner);text(r.holder)}
 for(const m of c.models??[]){
  fields(m,'id name slots inspection')
  if(m.inspection!==undefined)check(typeof m.inspection==='boolean')
  unique(m.id);text(m.name);list(m.slots,128)
  const slots=new Map()
  for(const s of m.slots){
   fields(s,'id accepts min max');key(s.id);key(s.accepts)
   check(!slots.has(s.id),'OBJECT_DUPLICATE');count(s.max,1,128);count(s.min,0,s.max)
   slots.set(s.id,s)
  }
  models.set(m.id,m)
 }
 for(const p of c.parts??[]){
  fields(p,'id name owner holder spec');basic(p);key(p.spec);parts.set(p.id,p)
 }
 for(const a of c.assemblies??[]){
  fields(a,'id name owner holder model aliases unit fitted')
  basic(a);if(a.aliases!==undefined){list(a.aliases,128);a.aliases.forEach(text)}list(a.fitted)
  const m=models.get(a.model);check(m,'OBJECT_MODEL')
  if(a.unit!==undefined){key(a.unit);check(c.pack&&!units.has(a.unit),'OBJECT_UNIT');units.add(a.unit)}
  const counts=new Map()
  for(const f of a.fitted){
   fields(f,'slot part')
   const slot=m.slots.find(x=>x.id===f.slot),part=parts.get(f.part)
   check(part&&slot&&slot.accepts===part.spec,'OBJECT_FIT')
   check(!taken.has(part.id)&&a.holder===part.holder,'OBJECT_PLACEMENT')
   taken.add(part.id)
   const n=(counts.get(slot.id)??0)+1;count(n,1,slot.max);counts.set(slot.id,n)
  }
 }
 for(const x of c.lots??[]){
  fields(x,'id name owner holder spec quantity');basic(x);key(x.spec);count(x.quantity)
 }
 check(parts.size||c.lots?.length||c.assemblies?.length||c.inventory?.seeds?.length)
 return models
}
const commands={
 mount:'part slot',unmount:'part slot',swap:'part slot replacement',replace:'name keep',
 rename:'name',lend:'to',return:'',transfer:'to',retire:'',
 split:'quantity',merge:'other',single:'name',quarantine:'',inspect:''
}
export function compileAssemblies(definition){
 const c=clone(definition),models=validate(c),signature=digest(c)
 const inventory=c.inventory===undefined?null:compileInventory(c.inventory)
 if(inventory){const used=new Set(['models','assemblies','parts','lots'].flatMap(k=>(c[k]??[]).map(x=>x.id)))
  for(const x of c.inventory.seeds)check(!used.has(x.id),'OBJECT_DUPLICATE')
 }
 const preview=Object.freeze({signature,...(inventory?{portable:c.inventory.seeds.length}:{}),models:models.size,assemblies:c.assemblies?.length??0,parts:c.parts?.length??0,lots:c.lots?.length??0})
 function bind(e,bindings={}){
  const context=scope(e);context.forEach(text)
  const book=stableId([books,context,c.id]),world=c.pack?stableId([worlds,context,c.pack]):null
  const fixed=id=>stableId([book,'seed',id])
  const refFor=a=>a.unit?stableId([world,'machine',a.unit]):fixed(a.id)
  const seed=new Map([...(c.assemblies??[]),...(c.parts??[]),...(c.lots??[])].map(x=>[x.id,refFor(x)]))
  const cargo=inventory?.(e,{book,seed,fixed,current,get,
   add:(ref,item)=>add({...base(ref,'portable',item),...item}),
   save:(x,event)=>{write(e,items,x.ref,x);evidence(e,book,x.ref,{...event,then:snapshot(x)})},snapshot},bindings)
  const guard=()=>check(context.every((k,i)=>scope(e)[i]===k),'OBJECT_SCOPE')
  function current(){
   guard();check(raw(e,books,book)?.signature===signature,'OBJECT_VERSION')
  }
  function get(ref,live=true){
   check(typeof ref==='string','OBJECT_LINK')
   const x=raw(e,items,ref)
   check(x?.book===book&&x.ref===ref,'OBJECT_LINK')
   check(!live||x.active,'OBJECT_CLOSED')
   return clone(x)
  }
  function registerName(x,name){
   const id=stableId([book,'name',norm(name)]),row=raw(e,names,id)
   if(!row)create(e,names,id,{book,refs:[x.ref]})
   else if(!row.refs.includes(x.ref))write(e,names,id,{book,refs:[...row.refs,x.ref]})
  }
  function add(x){
   create(e,items,x.ref,x)
   for(const t of [x.name,...x.aliases])registerName(x,t)
  }
  function base(ref,kind,x){
   return {ref,book,kind,name:x.name,owner:x.owner,holder:x.holder,aliases:[],active:true,sequence:0}
  }
  function machine(id,expected){
   const state=clone(e.rows(worlds)[world]?.values.state)
   const m=state?.shop?.units.find(q=>q.id===id)
   check(state?.active&&m&&m.objectRef===expected&&m.mode!=='retired','OBJECT_UNIT')
   check(state.at===e.clock().ordinal()&&!m.due&&!m.work,'OBJECT_BUSY')
   return {m,state,save:()=>e.set([worlds,world,'state',[]],state)}
  }
  function install(approve){
   check(approve===signature,'OBJECT_APPROVAL')
   if(raw(e,books,book)){current();return {installed:false}}
   for(const t of [books,items,names,history]){
    if(!e.data.schema[t])e.registerTable(t,[{key:'item',type:'JSON',read_only:true}])
    const spec=e.spec(t,'item');check(spec.type==='JSON'&&spec.read_only===true,'OBJECT_SCHEMA')
   }
   create(e,books,book,{signature,definition:c})
   const placements=new Map()
   for(const a of c.assemblies??[]){
    const model=models.get(a.model),ref=seed.get(a.id)
    const x={...base(ref,'assembly',a),scope:context,model:model.id,unit:a.unit??null,
     aliases:[model.name,...(a.aliases??[])],slots:model.slots.map(s=>({...s,parts:[]}))}
    for(const f of a.fitted){
     const part=seed.get(f.part);x.slots.find(s=>s.id===f.slot).parts.push(part)
     placements.set(part,{ref,slot:f.slot})
    }
    if(x.unit){const w=machine(x.unit,undefined);w.m.objectRef=ref;w.save()}
    add(x)
   }
   for(const p of c.parts??[]){
    const ref=seed.get(p.id)
    add({...base(ref,'part',p),spec:p.spec,parent:placements.get(ref)??null})
   }
   for(const p of c.lots??[]){
    const ref=seed.get(p.id)
    add({...base(ref,'lot',p),spec:p.spec,lot:ref,quantity:p.quantity})
   }
   cargo?.register()
   return {installed:true}
  }
  function apply(op,v){
   const k=v.action
   check(typeof k==='string'&&Object.hasOwn(commands,k),'OBJECT_ACTION')
   fields(v,'action ref actor proof '+commands[k]);text(v.actor);text(v.proof)
   const x=get(v.ref),bound=x.unit?machine(x.unit,x.ref):null
   check(x.kind!=='portable','OBJECT_MANAGED')
   check(!x.parent,'OBJECT_ATTACHED')
   check(v.actor===x.holder,'OBJECT_CUSTODY')
   const before=new Map(),changed=new Map(),created=stableId([book,'operation',op])
   function touch(y){before.set(y.ref,snapshot(y));changed.set(y.ref,y);return y}
   function fresh(y){add(y);changed.set(y.ref,y);return y}
   const owner=()=>check(x.owner===x.holder,'OBJECT_OWNERSHIP')
   const attached=()=>x.slots.flatMap(s=>s.parts.map(ref=>{
    const p=get(ref)
    check(p.parent?.ref===x.ref&&p.parent.slot===s.id&&p.holder===x.holder,'OBJECT_PLACEMENT')
    return touch(p)
   }))
   touch(x)
   if(k==='inspect'){
    owner();check(x.kind==='assembly'&&x.pending&&complete(x),'OBJECT_INSPECTION')
    check(!bound||bound.m.mode==='ready','OBJECT_BUSY')
    x.pending=false
   }else if(['mount','unmount','swap'].includes(k)){
    owner()
    check(x.kind==='assembly','OBJECT_MODEL')
    if(models.get(x.model).inspection)x.pending=true
    const slot=x.slots.find(s=>s.id===v.slot);check(slot,'OBJECT_SLOT')
    if(k!=='mount'){
     const old=touch(get(v.part)),i=slot.parts.indexOf(old.ref)
     check(i>=0&&old.parent?.ref===x.ref&&old.parent.slot===v.slot,'OBJECT_PLACEMENT')
     slot.parts.splice(i,1);old.parent=null
    }
    if(k!=='unmount'){
     const p=touch(get(k==='swap'?v.replacement:v.part))
     check(p.kind==='part'&&p.spec===slot.accepts,'OBJECT_FIT')
     check(!p.parent&&p.holder===x.holder,'OBJECT_PLACEMENT')
     check(slot.parts.length<slot.max,'OBJECT_FULL')
     slot.parts.push(p.ref);p.parent={ref:x.ref,slot:v.slot}
    }
   }else if(k==='replace'||k==='retire'){
    owner()
    check(x.kind!=='lot','OBJECT_COUNT')
    if(k==='replace'){check(x.kind==='assembly','OBJECT_MODEL');text(v.name);list(v.keep)}
    const keep=k==='replace'?new Set(v.keep):new Set()
    check(keep.size===(v.keep?.length??0),'OBJECT_DUPLICATE')
    const parts=x.slots?attached():[]
    for(const p of parts){
     if(keep.delete(p.ref)){check(p.owner===x.owner,'OBJECT_OWNERSHIP');p.parent.ref=created}
     else p.parent=null
    }
    check(!keep.size,'OBJECT_PLACEMENT')
    if(bound){
     if(k==='replace'){
      const m=bound.m
      x.closedMachine={level:m.level,mode:m.mode,produced:m.produced,waste:m.waste}
      Object.assign(m,{objectRef:created,level:1,mode:'ready',produced:0,waste:0})
     }else bound.m.mode='retired'
     bound.save()
    }
    if(k==='replace'){
     const next={...base(created,'assembly',{...x,name:v.name}),model:x.model,scope:context,unit:x.unit,
      prior:x.ref,pending:!!models.get(x.model).inspection,aliases:[models.get(x.model).name],slots:x.slots.map(s=>({...s,parts:s.parts.filter(ref=>v.keep.includes(ref))}))}
     fresh(next);x.successor=created
    }
    x.active=false
    for(const slot of x.slots??[])slot.parts=[]
   }else if(k==='rename'){
    owner();text(v.name);check(norm(v.name)!==norm(x.name),'OBJECT_NAME')
    if(!x.aliases.includes(x.name))x.aliases.push(x.name)
    x.name=v.name;registerName(x,x.name)
   }else if(['transfer','lend','return'].includes(k)){
    if(k==='return')check(x.holder!==x.owner,'OBJECT_OWNERSHIP')
    else {owner();text(v.to);check(v.to!==x.owner,'OBJECT_OWNERSHIP')}
    if(k==='transfer'&&x.slots)check(complete(x),'OBJECT_INCOMPLETE')
    if(x.slots&&models.get(x.model).inspection)x.pending=true
    for(const y of [x,...(x.slots?attached():[])]){
     check(y.owner===before.get(x.ref).owner,'OBJECT_OWNERSHIP')
     y.holder=k==='return'?y.owner:v.to
     if(k==='transfer')y.owner=v.to
    }
   }else{
    check(x.kind==='lot','OBJECT_LOT')
    check(!x.quarantined,'OBJECT_QUARANTINE')
    if(k==='quarantine')x.quarantined=true
    else if(k==='merge'){
     const y=touch(get(v.other))
     check(!y.quarantined&&y.ref!==x.ref&&y.kind==='lot'&&x.lot===y.lot&&x.owner===y.owner&&x.holder===y.holder,'OBJECT_MERGE')
     x.quantity+=y.quantity;y.quantity=0;y.active=false;y.mergedInto=x.ref
    }else{
     const single=k==='single',amount=single?1:v.quantity
     count(amount,1,single?x.quantity:x.quantity-1)
     if(single)text(v.name)
     x.quantity-=amount
     if(!x.quantity)x.active=false
     fresh({...base(created,single?'unique':'lot',{...x,name:single?v.name:x.name}),lot:x.lot,origin:x.ref,spec:x.spec,quantity:amount})
    }
   }
   const time=e.data.runtime
   const at=time.calendar||time.calendar_record_id||Object.keys(e.rows('X_WORLD_CLOCKS')).length?e.clock().ordinal():null
   for(const y of changed.values()){
    write(e,items,y.ref,y)
    evidence(e,book,y.ref,{action:k,at,revision:time.revision+1,op,actor:v.actor,proof:v.proof,subject:x.ref,
     before:before.get(y.ref)??null,then:snapshot(y)})
   }
   return {changed:changed.size,created:changed.has(created)?created:null}
  }
  function execute(op,revision,v){
   guard();text(op);check(!Object.hasOwn(Object.prototype,op)&&!e.inTransaction,'OBJECT_OPERATION')
   return e.transaction(op,{book,signature,revision,v},()=>{
    check(revision===e.data.runtime.revision,'OBJECT_STALE')
    if(v.action==='register'){fields(v,'action approve');return install(v.approve)}
    current();return cargo&&v.action==='inventory'?cargo.apply(op,v):apply(op,v)
   })
  }
  function read(ref){
   current();const x=get(ref,false)
   return x.kind==='assembly'?{...x,complete:complete(x),eligible:ready(x)}:x
  }
  function lookup(name,{closed=false}={}){
   current();text(name)
   const index=raw(e,names,stableId([book,'name',norm(name)]))
   const hits=(index?.refs??[]).map(r=>get(r,false)).filter(x=>closed||x.active)
   return {status:hits.length===0?'unknown':hits.length===1?'found':'ambiguous',candidates:hits.map(summary)}
  }
  function trace(ref,sequence){
   current();const x=get(ref,false);count(sequence,1,x.sequence)
   const row=raw(e,history,stableId([book,ref,'history',sequence]))
   check(row?.book===book&&row.ref===ref,'OBJECT_EVIDENCE')
   return clone(row)
  }
  function initialRef(id){current();check(seed.has(id),'OBJECT_LINK');return seed.get(id)}
  // A single physical use and the event attempt share one rollback boundary.
  function useForEvent(runtime,ref,actor,proof){
   current();check(runtime===e&&e.inTransaction&&e.activeOperation,'OBJECT_OPERATION')
   return cargo.apply(e.activeOperation,{action:'inventory',verb:'use',ref,actor,proof})
  }
  return Object.freeze({execute,initialRef,read,trace,lookup,...(cargo?{useForEvent,at:cargo.at,carried:cargo.carried}:{})})
 }
 return Object.freeze({preview,bind})
}
export function assemblyDiagnostics(data){
 try{
  const rows=Object.values(data.tables[items]??{}).map(r=>r.values.item)
  return {stage:rows.length?'available':'empty',code:'OBJECT_READY',objects:rows.length,
   closed:rows.filter(x=>!x.active).length,incomplete:rows.filter(x=>x.active&&x.kind==='assembly'&&!complete(x)).length,
   attached:rows.filter(x=>!!x.parent).length,evidence:Object.keys(data.tables[history]??{}).length}
 }catch{return {stage:'error',code:'OBJECT_DIAGNOSTIC'}}
}
export const assemblyDataReader=(e,reader)=>async()=>({...await reader?.(),assemblies:assemblyDiagnostics(e.data)})

// Optional object-book extension. Every quantity lives on a single physical
// instance. The shelf and bag indexes hold references, never copies of stock.
import {clone,fail,stableId} from './common.mjs'
const index='X_OBJECT_LOCATIONS'
const check=(ok,code='INVENTORY_CONFIG')=>{if(!ok)fail(code,'物品、位置或凭据不符合当前条件')}
const text=x=>typeof x==='string'&&!!x&&x===x.trim()&&x.length<=200
const key=x=>text(x)&&/^[a-z][a-z0-9_-]{0,79}$/.test(x)&&!Object.hasOwn(Object.prototype,x)
const count=x=>Number.isSafeInteger(x)&&x>0&&x<=1000000
function fields(row,keys){
 check(row&&Object.getPrototypeOf(row)===Object.prototype&&Object.keys(row).every(k=>keys.includes(k)),'INVENTORY_FIELD')
}
export function compileInventory(raw){
 const c=clone(raw)
 fields(c,['seeds','types','slots'])
 for(const a of [c.seeds,c.types,c.slots])check(Array.isArray(a)&&a.length<=4096)
 const defs=new Map(),ids=new Set(),slots=new Set(),taken=new Set()
 for(const slot of c.slots){check(text(slot)&&!slots.has(slot));slots.add(slot)}
 for(const t of c.types){
  fields(t,['id','name','unit','capacity','dose','minutes','keep','tags','grade','product'])
  check(key(t.id)&&!defs.has(t.id)&&text(t.name)&&text(t.unit)&&count(t.capacity)&&count(t.dose)&&
   t.capacity%t.dose===0&&count(t.minutes)&&typeof t.keep==='boolean'&&Array.isArray(t.tags)&&
   t.tags.length<=64&&t.tags.every(text)&&new Set(t.tags).size===t.tags.length&&Number.isFinite(t.grade))
  if(t.product!==undefined)check(t.product===true&&t.capacity===1)
  defs.set(t.id,t)
 }
 for(const x of c.seeds){
  fields(x,['id','type','owner','slot','loanMinutes','source'])
  const t=defs.get(x.type)
  check(key(x.id)&&!ids.has(x.id)&&t&&!t.product&&text(x.owner)&&text(x.source))
  ids.add(x.id)
  if(x.slot!==undefined){check(slots.has(x.slot)&&!taken.has(x.slot),'INVENTORY_OCCUPIED');taken.add(x.slot)}
  if(x.loanMinutes!==undefined)check(t.keep&&x.slot&&count(x.loanMinutes))
 }
 return (e,objects,{authorize,production}={})=>{
  const {book,fixed,seed,current,get,add,save,snapshot}=objects
  for(const x of c.seeds)seed.set(x.id,fixed(x.id))
  const id=(kind,place)=>stableId([book,kind,place])
  const slotId=k=>{check(slots.has(k),'INVENTORY_SLOT');return id('slot',k)}
  const bagId=person=>{check(text(person),'INVENTORY_ACTOR');return id('bag',person)}
  const where=x=>x.position===null?bagId(x.holder):slotId(x.position)
  const read=k=>clone(e.rows(index)[k]?.values.item??{refs:[],reserved:null})
  const write=(k,r)=>e.rows(index)[k]?e.set([index,k,'item',[]],r):e.newRecord(index,{item:r},k)
  const now=()=>e.clock().ordinal()
  function insert(x){
   const k=where(x),r=read(k)
   check(!r.refs.includes(x.ref),'INVENTORY_INDEX')
   if(x.position!==null){
    check(!r.refs.length&&(!r.reserved||r.reserved===x.ref),'INVENTORY_OCCUPIED')
    r.reserved=null
   }
   r.refs.push(x.ref);write(k,r)
  }
  function remove(x,reserve=false){
   const k=where(x),r=read(k),n=r.refs.indexOf(x.ref)
   check(n!==-1,'INVENTORY_INDEX')
   r.refs.splice(n,1);if(reserve)r.reserved=x.ref
   write(k,r)
  }
  function spawn(ref,t,owner,position,source,loanMinutes=null,grade=t.grade){
   add(ref,{spec:t.id,name:t.name,owner,holder:owner,position,home:position,measure:t.unit,
    remaining:t.capacity,grade,source,opened:null,loanMinutes,loan:null})
   const x=get(ref);insert(x);return x
  }
  function register(){
   if(!e.data.schema[index])e.registerTable(index,[{key:'item',type:'JSON',read_only:true}])
   const f=e.spec(index,'item');check(f.type==='JSON'&&f.read_only===true,'INVENTORY_SCHEMA')
   for(const x of c.seeds)spawn(fixed(x.id),defs.get(x.type),x.owner,x.slot??null,x.source,x.loanMinutes)
  }
  function list(k){
   current()
   return read(k).refs.map(ref=>{
    const x=get(ref);check(where(x)===k&&x.kind==='portable','INVENTORY_INDEX');return x
   })
  }
  function apply(op,v){
   const {verb,actor,proof}=v
   const verbs={take:['ref'],store:['ref','slot'],use:['ref'],borrow:['ref'],return:['ref'],give:['ref','to'],make:['product','inputs'],spill:['product','inputs']}
   check(Object.hasOwn(verbs,verb),'INVENTORY_ACTION')
   fields(v,['action','actor','verb','proof',...verbs[verb]])
   check(text(actor)&&text(proof)&&typeof authorize==='function','INVENTORY_PROOF')
   const start=now(),changes=new Map(),refs=new Set()
   function allow(x,part){
    check(authorize({verb,part,actor,proof,at:start,slot:v.slot??null,product:v.product??null,to:v.to??null,
     item:clone(x)})===true,'INVENTORY_DENIED')
   }
   function open(ref){
    check(text(ref)&&!refs.has(ref),'INVENTORY_REF');refs.add(ref)
    const x=get(ref)
    check(x.kind==='portable'&&defs.has(x.spec)&&read(where(x)).refs.includes(ref),'INVENTORY_INDEX')
    changes.set(ref,{x,before:snapshot(x)});return x
   }
   function held(x){check(x.position===null&&x.holder===actor,'INVENTORY_CUSTODY')}
   function consume(x,n){
    held(x);check(count(n)&&x.remaining>=n,'INVENTORY_EMPTY')
    x.opened??=start;x.remaining-=n
    if(!x.remaining&&!defs.get(x.spec).keep){remove(x);x.active=false}
   }
   let created=null
   if(verb==='make'||verb==='spill'){
    const t=defs.get(v.product)
    check(t?.product&&Array.isArray(v.inputs)&&v.inputs.length&&v.inputs.length<=128&&
     typeof production?.makeMeasured==='function','INVENTORY_RECIPE')
    let i=0
    const withdraw=(spec,n,tag)=>{
     const x=open(v.inputs[i++]),d=defs.get(x.spec)
     check(x.spec===spec&&x.owner===actor&&!x.loan&&d.tags.includes(tag),'INVENTORY_INGREDIENT')
     allow(x,'input');consume(x,n)
     return {ref:x.ref,item:spec,units:n,tags:d.tags,grade:x.grade}
    }
    if(verb==='spill'){
     check(typeof production.loseMeasured==='function','INVENTORY_RECIPE')
     production.loseMeasured(v.product,actor,v.inputs.length,withdraw)
     check(i===v.inputs.length,'INVENTORY_RECIPE')
    }else{
     const result=production.makeMeasured(v.product,actor,withdraw)
     check(i===v.inputs.length&&result.name===t.name&&result.tags.length===t.tags.length&&
      t.tags.every(tag=>result.tags.includes(tag)),'INVENTORY_RECIPE')
     created=stableId([book,'product',op])
     const origin={...clone(result.lot),madeBy:actor,completed:now()}
     const x=spawn(created,t,actor,null,origin,null,result.lot.grade)
     changes.set(created,{x,before:null})
    }
   }else{
    const x=open(v.ref),d=defs.get(x.spec)
    allow(x,'item')
    if(verb==='give'){
     held(x);check(!x.loan&&x.owner===actor&&text(v.to)&&v.to!==actor,'INVENTORY_OWNER')
     remove(x);x.owner=x.holder=v.to;insert(x)
    }else if(verb==='take'||verb==='borrow'){
     const borrow=verb==='borrow'
     check(x.position!==null&&x.owner===x.holder&&!x.loan,'INVENTORY_LOCATION')
     check(borrow?x.loanMinutes&&actor!==x.owner&&x.remaining>0:actor===x.owner&&!x.loanMinutes,'INVENTORY_OWNER')
     remove(x,borrow)
     if(borrow){x.loan={from:x.position,at:start,due:start+x.loanMinutes,proof};x.holder=actor}
     x.position=null;insert(x)
    }else if(verb==='store'||verb==='return'){
     held(x)
     const back=verb==='return'
     check(back?!!x.loan:!x.loan&&actor===x.owner,'INVENTORY_LOAN')
     remove(x);x.position=back?x.loan.from:v.slot
     check(slots.has(x.position),'INVENTORY_SLOT')
     if(back){check(read(slotId(x.position)).reserved===x.ref,'INVENTORY_INDEX');x.holder=x.owner;x.loan=null}
     insert(x)
    }else{
     held(x);check(x.owner===actor||x.loan,'INVENTORY_OWNER')
     check(x.remaining>=d.dose,'INVENTORY_EMPTY')
     check(!x.loan||start<x.loan.due&&start+d.minutes<=x.loan.due,'INVENTORY_DUE')
     consume(x,d.dose);e.tick(d.minutes)
    }
   }
   const at=now()
   for(const {x,before} of changes.values())save(x,{action:verb,actor,op,proof,before,started:start,at,created,product:v.product??null,revision:e.data.runtime.revision+1})
   return {created,changed:changes.size,minutes:at-start}
  }
  return {register,apply,at:k=>list(slotId(k)),carried:k=>list(bagId(k))}
 }
}
export function inventoryDiagnostics(data){
 try{
  const rows=Object.values(data.tables[index]??{})
  return {stage:rows.length?'available':'empty',code:'INVENTORY_READY',positions:rows.length,
   assigned:rows.reduce((n,r)=>n+r.values.item.refs.length,0),reserved:rows.filter(r=>r.values.item.reserved).length}
 }catch{return {stage:'error',code:'INVENTORY_DIAGNOSTIC'}}
}
export const inventoryDataReader=(e,reader)=>async()=>({...await reader?.(),inventory:inventoryDiagnostics(e.data)})

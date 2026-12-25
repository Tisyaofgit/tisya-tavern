// Membership, delegated authority and personal consent have separate lifetimes.
// A trusted caller supplies the authenticated actor and checked proof references.
// No role, grant or identity is inferred from display names or reputation.
import {clone,fail,stableId,digest} from './common.mjs'
import {normalizeIdentityName as normalize} from './object-identity.mjs'

const orgs='T_STATIC_ORGANIZATIONS',members='X_MEMBERSHIPS'
const books='X_MANDATE_BOOKS',units='X_MANDATE_UNITS',people='X_MANDATE_MEMBERS'
const aliases='X_MANDATE_NAMES'
const deals='X_MANDATE_CASES',visits='X_MANDATE_VIEWS',log='X_MANDATE_EVENTS'
const check=(v,code='MANDATE_CONFIG')=>{if(!v)fail(code,'组织、任期或办理依据不符')}
const text=x=>check(typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200,'MANDATE_FIELD')
const key=x=>{text(x);check(/^[a-z][a-z0-9_-]{0,63}$/.test(x)&&!Object.hasOwn(Object.prototype,x),'MANDATE_KEY')}
const number=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>check(Number.isSafeInteger(x)&&x>=min&&x<=max,'MANDATE_NUMBER')
const shape=(x,fields)=>check(x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>fields.split(' ').includes(k)),'MANDATE_FIELD')
const scope=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const row=(e,t,id)=>e.rows(t)[id]?.values
const get=(e,t,id)=>clone(row(e,t,id)?.item)
const add=(e,t,id,item)=>e.newRecord(t,{item},id)
const set=(e,t,id,value)=>e.set([t,id,'item',[]],value)
const actions={
 join:'subject',appoint:'subject until cases',duty:'subject until',off:'subject',revoke:'subject',leave:'subject',
 establish:'',rename:'name',close:'',open:'caseId title artist quantity deadline',consent:'caseId',withdraw:'caseId',
 review:'caseId',sign:'caseId',deliver:'caseId',observe:'caseId'
}
const required={organization_ref:'TEXT',subject_ref:'TEXT',role:'TEXT',status:'TEXT',starts_at:'INTEGER',ends_at:'INTEGER'}
function schemas(e){
 for(const [t,fields] of [[orgs,{name:'TEXT'}],[members,required],...[books,units,people,deals,visits,log,aliases].map(t=>[t,{item:'JSON'}])]){
  if(!e.data.schema[t])e.registerTable(t,Object.entries(fields).map(([key,type])=>({key,type,read_only:true})))
  for(const [k,type]of Object.entries(fields)){
   const spec=e.spec(t,k)
   check((type===spec.type||(type==='TEXT'&&['ID','REF','ENUM'].includes(spec.type)))&&(k!=='item'||spec.read_only),'MANDATE_SCHEMA')
  }
 }
}
function validate(c){
 shape(c,'id organizations');key(c.id)
 check(Array.isArray(c.organizations)&&c.organizations.length>0&&c.organizations.length<=4096)
 const specs=new Map()
 for(const o of c.organizations){
  shape(o,'id name principal role capacity start dormant namedCases')
  key(o.id);text(o.name);text(o.principal);text(o.role);number(o.capacity,0,1000000)
  for(const f of ['dormant','namedCases'])if(o[f]!==undefined)check(typeof o[f]==='boolean')
  if(o.start!==undefined)number(o.start)
  check(!specs.has(o.id),'MANDATE_DUPLICATE');specs.set(o.id,o)
 }
 return specs
}
export function compileMandates(definition){
 const c=clone(definition),specs=validate(c),signature=digest(c)
 const preview=Object.freeze({signature,organizations:specs.size})
 function bind(e){
  const origin=scope(e);origin.forEach(text)
  const book=stableId([books,origin,c.id])
  const idOf=k=>{check(specs.has(k),'MANDATE_ORG');return stableId([book,'org',k])}
  const pid=(org,subject)=>stableId([book,org,'post',subject])
  const cid=(org,k)=>stableId([book,org,'case',k])
  const viewId=(id,who)=>stableId([book,'seen',id,who])
  const guard=()=>check(scope(e).every((k,i)=>k===origin[i]),'MANDATE_SCOPE')
  const ready=()=>{guard();check(row(e,books,book)?.item?.signature===signature,'MANDATE_VERSION')}
  const now=()=>e.clock().ordinal()
  function indexName(id,name){
   const k=stableId([book,'name',normalize(name)]),hit=get(e,aliases,k)
   if(!hit)add(e,aliases,k,{ids:[id]})
   else if(!hit.ids.includes(id)){hit.ids.push(id);set(e,aliases,k,hit)}
  }
  function lookup(name,{historical=false}={}){
   ready();text(name)
   const q=normalize(name),hit=get(e,aliases,stableId([book,'name',q]))
   const candidates=[]
   for(const id of hit?.ids??[]){
    const x=context(id)
    if(!x.unit.established||x.at<(x.o.start??0))continue
    if(historical||x.open&&normalize(x.name)===q)candidates.push({ref:x.org,name:x.name,active:x.open})
   }
   return {status:candidates.length>1?'ambiguous':candidates.length?'found':'unknown',candidates}
  }
  function register(approve){
   check(approve===signature,'MANDATE_APPROVAL')
   if(row(e,books,book)){ready();return {installed:false}}
   schemas(e);add(e,books,book,{signature,definition:c})
   for(const o of specs.values()){
    const org=idOf(o.id)
    e.newRecord(orgs,{name:o.name},org)
    indexName(o.id,o.name)
    add(e,units,org,{book,used:0,seat:null,established:!o.dormant,closed:false,oldNames:[],roster:[]})
   }
   return {installed:true}
  }
  function context(k){
   ready()
   const org=idOf(k),o=specs.get(k),unit=get(e,units,org),at=now()
   check(unit?.book===book,'MANDATE_ORG')
   const name=row(e,orgs,org).name,open=unit.established&&!unit.closed&&at>=(o.start??0)
   return {org,o,unit,at,name,open}
  }
  function valid(term,org,who,at,role){
   const r=term&&row(e,members,term)
   return !!r&&r.organization_ref===org&&r.subject_ref===who&&r.status==='active'&&r.role===role&&r.starts_at<=at&&(r.ends_at==null||at<r.ends_at)
  }
  function rights(ctx,who){
   const {org,o,unit,open,at}=ctx
   const p=get(e,people,pid(org,who))
   const member=open&&valid(p?.member,org,who,at,'member')
   const appointed=member&&valid(p.term,org,who,at,o.role)
   const onDuty=appointed&&p.shift!=null&&unit.seat===p.term&&at<p.until
   return {member,appointed,onDuty,post:p}
  }
  const mayHandle=(r,caseId)=>r.onDuty&&(!r.post.cases||r.post.cases.includes(caseId))
  function status(k,who){
   text(who)
   const ctx=context(k),{member,appointed,onDuty}=rights(ctx,who)
   return {member,appointed,onDuty}
  }
  function organization(k){
   const {name,unit,o,org,open}=context(k)
   return {ref:org,name,oldNames:unit.oldNames,active:open,established:unit.established,closed:unit.closed,capacity:o.capacity,used:unit.used}
  }
  function appointment(ctx,op,who,role,until){
   const id=stableId([book,op,role,'appointment'])
   const values={organization_ref:ctx.org,subject_ref:who,role,status:'pending',starts_at:ctx.at}
   if(until!==null)values.ends_at=until
   e.newRecord(members,values,id)
   e.operators.ASSIGN_ROLE({membership:id})
   return id
  }
  function end(id,at){
   const m=id&&row(e,members,id)
   if(!m||m.status!=='active')return
   e.set([members,id,'status',[]],'ended')
   if(m.ends_at==null||m.ends_at>at)e.set([members,id,'ends_at',[]],at)
  }
  function staffing(ctx,op,actor,k,who,until,cases){
   const {at,org,o,unit}=ctx,idx=pid(org,who)
   text(who)
   check(actor===o.principal||(actor===who&&k==='leave'),'MANDATE_PRINCIPAL')
   const {member,appointed,onDuty,post}=rights(ctx,who)
   const release=()=>{
    if(post.term&&unit.seat===post.term){unit.seat=null;set(e,units,org,unit)}
    post.shift=null;post.until=null
   }
   if(k==='join'){
    check(!member,'MANDATE_MEMBER')
    const p={member:appointment(ctx,op,who,'member',null),term:null,shift:null,until:null}
    if(post)set(e,people,idx,p);else add(e,people,idx,p)
    unit.roster.push(idx);set(e,units,org,unit)
    return {membership:p.member}
   }
   check(member,'MANDATE_MEMBER')
   if(k==='appoint'){
    check(!appointed,'MANDATE_TERM');number(until,at+1)
    if(o.namedCases||cases!==undefined){
     check(Array.isArray(cases)&&cases.length>0&&cases.length<=1024&&new Set(cases).size===cases.length,'MANDATE_LIST')
     for(const id of cases)getCase(ctx,id)
    }
    post.cases=cases?cases.slice():null
    release();end(post.term,at)
    post.term=appointment(ctx,op,who,o.role,until)
   }else if(k==='duty'){
    check(appointed,'MANDATE_TERM')
    number(until,at+1,row(e,members,post.term).ends_at)
    const prior=unit.seat&&row(e,members,unit.seat)
    check(!prior||!rights(ctx,prior.subject_ref).onDuty,'MANDATE_OCCUPIED')
    post.shift=stableId([book,op,'shift']);post.until=until
    unit.seat=post.term;set(e,units,org,unit)
   }else if(k==='off'){
    check(onDuty,'MANDATE_DUTY');release()
   }else{
    check(k==='leave'||appointed,'MANDATE_TERM')
    release();end(post.term,at)
    if(k==='leave'){
     end(post.member,at)
     unit.roster=unit.roster.filter(id=>id!==idx);set(e,units,org,unit)
    }
   }
   set(e,people,idx,post)
   return {membership:post.member,term:post.term,shift:post.shift}
  }
  function getCase(ctx,k){
   key(k);const id=cid(ctx.org,k),x=get(e,deals,id)
   check(x?.org===ctx.org&&x.book===book,'MANDATE_CASE')
   return {id,x}
  }
  const phase=(ctx,x)=>x.delivery?'delivered':x.signed?'signed':ctx.unit.closed?'closed':ctx.at>=x.deadline?'expired':'pending'
  function seen(id,actor,at){
   const k=viewId(id,actor)
   if(!row(e,visits,k))add(e,visits,k,{at})
  }
  // A prior sighting is not permission to fetch the source again.
  function read(k,caseId,viewer){
   text(viewer)
   const ctx=context(k),r=rights(ctx,viewer)
   key(caseId)
   const id=cid(ctx.org,caseId),x=get(e,deals,id)
   if(!x||x.book!==book||x.org!==ctx.org)return {access:false,seenAt:null}
   const memory=get(e,visits,viewId(id,viewer))?.at??null
   const access=viewer===x.artist||ctx.open&&(mayHandle(r,caseId)||viewer===ctx.o.principal)
   if(!access)return {access:false,seenAt:memory}
   return {access:true,seenAt:memory,phase:phase(ctx,x),title:x.title,quantity:x.quantity,deadline:x.deadline,
    consent:!!x.consent,reviewed:!!x.review&&r.onDuty&&x.review.shift===r.post.shift,
    signed:x.signed,delivery:x.delivery,issuer:ctx.name}
  }
  function handle(ctx,actor,v){
   const {org,o,unit,at,name}=ctx,k=v.action
   key(v.caseId)
   if(k==='open'){
    check(actor===o.principal,'MANDATE_PRINCIPAL')
    text(v.title);text(v.artist);number(v.quantity,1,o.capacity);number(v.deadline,at+1)
    const id=cid(org,v.caseId)
    check(!row(e,deals,id),'MANDATE_DUPLICATE')
    add(e,deals,id,{book,org,title:v.title,artist:v.artist,quantity:v.quantity,opened:at,deadline:v.deadline,
     consent:null,review:null,signed:null,delivery:null})
    return {caseRef:id}
   }
   const {id,x}=getCase(ctx,v.caseId),state=phase(ctx,x),r=rights(ctx,actor)
   if(k==='observe'){
    check(actor===x.artist||actor===o.principal||mayHandle(r,v.caseId),'MANDATE_DENIED')
    seen(id,actor,at);return {seen:true}
   }
   if(k==='deliver'){
    check(state==='signed','MANDATE_SIGNED')
    check(mayHandle(r,v.caseId)&&actor!==x.artist,'MANDATE_DUTY')
    x.delivery={actor,at,proof:v.proof,term:r.post.term}
   }else{
    check(state==='pending','MANDATE_PENDING')
    if(k==='consent'||k==='withdraw'){
     check(actor===x.artist,'MANDATE_PERSON')
     check(!!x.consent===(k==='withdraw'),'MANDATE_CONSENT')
     x.consent=k==='consent'?{actor,at,proof:v.proof}:null;x.review=null
    }else{
     check(mayHandle(r,v.caseId)&&actor!==x.artist,'MANDATE_DUTY')
     check(x.consent,'MANDATE_CONSENT')
     const {member,term,shift}=r.post
     if(k==='review'){
      check(x.review?.shift!==shift,'MANDATE_REVIEW')
      x.review={actor,member,term,shift,proof:v.proof,at}
     }else{
      check(k==='sign'&&x.review?.actor===actor&&x.review.term===term&&x.review.shift===shift,'MANDATE_REVIEW')
      check(unit.used+x.quantity<=o.capacity,'MANDATE_CAPACITY')
      unit.used+=x.quantity;set(e,units,org,unit)
      x.signed={org,name,actor,artist:x.artist,member,term,shift,at,proof:v.proof,review:x.review.proof,consent:x.consent.proof}
     }
    }
   }
   set(e,deals,id,x);seen(id,actor,at)
   return {caseRef:id,phase:phase(ctx,x)}
  }
  function execute(op,revision,actor,v){
   guard();text(op);text(actor)
   check(!Object.hasOwn(Object.prototype,op)&&!e.inTransaction,'MANDATE_OPERATION')
   return e.transaction(op,{book,signature,revision,actor,v},()=>{
    check(e.data.runtime.revision===revision,'MANDATE_STALE')
    const k=v.action
    if(k==='register'){shape(v,'action approve');return register(v.approve)}
    check(typeof k==='string'&&Object.hasOwn(actions,k),'MANDATE_ACTION')
    shape(v,'action org proof '+actions[k]);text(v.proof)
    const ctx=context(v.org),{org,unit,o,at}=ctx
    check(ctx.open||k==='establish','MANDATE_CLOSED')
    let result
    if(k==='rename'||k==='close'||k==='establish'){
     check(actor===o.principal,'MANDATE_PRINCIPAL')
     if(k==='establish'){
      check(!unit.established&&!unit.closed&&at>=(o.start??0),'MANDATE_CLOSED')
      unit.established=true
     }else if(k==='rename'){
      text(v.name);check(ctx.name!==v.name,'MANDATE_NAME')
      unit.oldNames.push(ctx.name);e.set([orgs,org,'name',[]],v.name)
      indexName(o.id,v.name)
     }else{
      for(const idx of unit.roster){
       const p=get(e,people,idx)
       end(p.term,at);end(p.member,at)
       p.shift=null;p.until=null
       set(e,people,idx,p)
      }
      unit.roster=[];unit.closed=true;unit.seat=null
     }
     set(e,units,org,unit);result={closed:unit.closed}
    }else if(actions[k].includes('subject'))result=staffing(ctx,op,actor,k,v.subject,v.until,v.cases)
    else result=handle(ctx,actor,v)
    add(e,log,stableId([book,op]),{book,org,at,actor,request:clone(v),result:clone(result)})
    return result
   })
  }
  return Object.freeze({execute,organization,status,read,lookup})
 }
 return Object.freeze({preview,bind})
}
export function mandateDiagnostics(data){
 try{
  const count=t=>Object.keys(data.tables[t]??{}).length
  return {stage:count(books)?'available':'empty',code:'MANDATE_READY',organizations:count(units),
   affiliations:count(people),cases:count(deals),views:count(visits),events:count(log)}
 }catch{return {stage:'error',code:'MANDATE_DIAGNOSTIC'}}
}
export const mandateDataReader=(e,reader)=>async()=>({...await reader?.(),mandates:mandateDiagnostics(e.data)})

// Opt-in consumer of pack.worldline.operations. The pack parser stays inert.
// The caller authorizes actions and supplies a fresh revision. No script fields.
import {clone,digest,fail,stableId} from './common.mjs'
import {parseWorldlinePack} from './worldline-package.mjs'
import {compilePools} from './event-pools.mjs'
import {createTagRegistry} from './tag-system.mjs'
import {assemblyReady,recordAssemblyOutput} from './object-assemblies.mjs'
import {settleBalances} from './settlement.mjs'

const table='X_WORLD_OPERATIONS', listeners=new WeakMap()
const check=(v,code='WORLD_CONFIG')=>{if(!v)fail(code,'世界规则或当前条件不成立')}
const field=(a,keys)=>check(a&&Object.getPrototypeOf(a)===Object.prototype&&Object.keys(a).every(k=>keys.split(' ').includes(k)),'WORLD_FIELD')
const num=(v,lo=1,hi=1000000)=>check(Number.isSafeInteger(v)&&v>=lo&&v<=hi,'WORLD_NUMBER')
const label=v=>check(typeof v==='string'&&v.trim()&&v.length<=500,'WORLD_TEXT')
const ref=x=>{label(x);check(/^[a-z][a-z0-9_-]{0,63}$/.test(x),'WORLD_ID')}
const sum=xs=>xs.reduce((a,b)=>a+b,0)
const scopeOf=e=>['world_ref','session_ref','branch_ref'].map(k=>e.data.runtime.scope[k])
const find=(xs,id)=>{const x=xs?.find(z=>z.id===id);check(x,'WORLD_TARGET');return x}
function list(xs,keys,fn){
 check(Array.isArray(xs)&&xs.length>0&&xs.length<=4096)
 const ids=new Set()
 for(const x of xs){field(x,keys);ref(x.id);check(!ids.has(x.id),'WORLD_DUPLICATE');ids.add(x.id);fn(x)}
}
function validate(c){
 field(c,'format hour layer regions shop seats display weather')
 check(c.format===1);num(c.hour,0,23)
 const {layer:l,regions:r,shop:p,seats:b,display:d,weather:w}=c
 check(l||r||p||b||d)
 if(l!==undefined){field(l,'place rate window');if(l.window!==undefined){
   check(Array.isArray(l.window)&&l.window.length===3);num(l.window[0],0,1439);num(l.window[1],l.window[0],1439);num(l.window[2],1,1440-l.window[1])
  }
  label(l.place);num(l.rate,1,10000)}
 if(r!==undefined)list(r,'id name count capacity stock limit rest mature source independent',z=>{
  label(z.name);num(z.capacity);num(z.count,0,z.capacity);num(z.limit);num(z.stock,0,z.limit);num(z.rest);num(z.mature)
  if('independent' in z)check(typeof z.independent==='boolean')
  if(z.source!==undefined){
   const a=z.source
   field(a,'level above chances')
   num(a.level,0);num(a.above,0)
   check(Array.isArray(a.chances)&&a.chances.length>0&&a.chances.length<=100)
   let last=-1
   for(const row of a.chances){
    field(row,'min percent');num(row.min,last+1);num(row.percent,0,100)
    if(last===-1)check(row.min===0)
    last=row.min
   }
  }
 })
 if(p!==undefined){
  field(p,'power raw storage outputLimit repair upgrade units local minutes')
  if('local' in p)check(typeof p.local==='boolean')
  if(p.local)check(p.raw===0)
  if('minutes' in p){num(p.minutes,1,1439);check(p.local)}
  num(p.power,0);num(p.storage);num(p.raw,0,p.storage);num(p.outputLimit);num(p.repair);num(p.upgrade)
  list(p.units,'id name mark region need yield',u=>{
   label(u.name);label(u.mark);if(p.local||u.region!==undefined)find(r,u.region)
   num(u.need);num(u.yield,2);check(u.yield%2===0)
  })
 }
 if(b!==undefined){
  field(b,'actors minutes stop resume')
  num(b.minutes);label(b.stop);label(b.resume)
  list(b.actors,'id ttl',x=>num(x.ttl))
 }
 if(d!==undefined){field(d,'capacity threshold sites backed')
  if('backed' in d)check(typeof d.backed==='boolean')
  if(d.backed)check(p?.local)
  num(d.capacity);num(d.threshold,1,d.capacity);list(d.sites,'id',x=>{if(d.backed)find(p.units,x.id)})}
 if(w!==undefined){
  check(r)
  list(w,'id weight growth',x=>{num(x.weight);num(x.growth,0,100)})
  const registry=createTagRegistry([{manifest:{name:'weather',version:'1',namespace:'env',package:'weather',schema_version:'1'},enabled:true,poles:[],axes:[],chains:[],techniques:[],corpora:[],tags:[{id:'env.local',label:'local'}]}])
  return compilePools({id:'climate',pools:[{id:'weather',title:'weather',tags:['env.local'],mode:'weighted',items:w.map(({id,weight})=>({id,weight,title:id}))}]},{registry})
 }
}
function initial(c,at){
 const s={active:true,at,days:0,weather:null}
 if(c.layer)s.layer={open:true,inside:false,until:0,inner:0,carried:[],returned:false}
 if(c.regions)s.regions=c.regions.map(({id,count,stock,rest,source})=>({id,count,stock,level:source?.level??0,newSites:0,occupied:0,age:0,sleep:stock?0:rest,arrived:0,left:0}))
 if(c.shop)s.shop={staffed:true,raw:c.shop.raw,power:0,goods:0,finished:0,units:c.shop.units.map(({id})=>({id,mode:'ready',work:0,level:1,produced:0,raw:0,goods:0,finished:0,waste:0,due:0,batch:0}))}
 if(c.display)s.display=c.display.sites.map(({id})=>({id,amount:0,ever:false}))
 if(c.seats)s.seats={until:0,queue:[],notice:'',winner:null}
 return s
}
function settleSeats(c,s,at){
 const b=s.seats
 if(!b)return
 b.queue=b.queue.filter(x=>x.deadline>at)
 if(b.until&&b.until<=at){b.until=0;b.notice=c.seats.resume}
 b.winner=b.until?null:b.queue[0]?.id??null
}
function daily(e,c,s,pool,at){
 ++s.days
 let growth=1
 if(pool){
  const {eligible}=pool.evaluate({now:at,minute:c.hour*60,tag:{'env.local':1}})
  let die=e.roll(sum(eligible.map(x=>x.weight)))
  s.weather=eligible.find(x=>(die-=x.weight)<=0).key
  growth=find(c.weather,s.weather).growth
 }
 for(const [i,z] of (s.regions??[]).entries()){
  const def=c.regions[i]
  if(!def.independent&&!z.count)continue
  if(z.sleep){
   if(--z.sleep)continue
   if(def.source&&e.roll(100)>def.source.chances.findLast(x=>z.level>=x.min).percent){
    z.sleep=1;continue
   }
   continue
  }
  if(z.stock>=def.limit)continue
  if(++z.age>=def.mature){
   z.age=0
   z.stock=Math.min(def.limit,z.stock+(def.independent?growth:Math.min(growth,z.count)))
  }
 }
 const a=s.shop,p=c.shop
 if(!a)return
 a.power=p.power
 for(const [i,m] of a.units.entries()){
  if(m.work){
   if(--m.work===0){if(m.mode==='upgrade')m.level++;m.mode='ready'}
   continue
  }
  if(!a.staffed||m.mode!=='ready'||!a.power)continue
  if(m.objectRef&&!assemblyReady(e,m.objectRef))continue
  const x=p.units[i],quantity=x.yield/(a.power<x.need?2:1)
  const depot=p.local?m:a
  if(depot.goods+quantity>p.outputLimit)continue
  if(!depot.raw&&p.local){
   const z=find(s.regions,x.region)
   if(z.stock)harvest(c,s,z,1,depot)
  }
  if(!depot.raw)continue
  const result=settleBalances({power:a.power,raw:depot.raw,goods:depot.goods},{raw:p.storage,power:p.power,goods:p.outputLimit},[
   {key:'raw',kind:'cost',value:1},{key:'power',kind:'drain',value:x.need},{key:'goods',kind:'gain',value:quantity}
  ])
  a.power=result.values.power;depot.raw=result.values.raw
  if(p.minutes){m.due=at+p.minutes;m.batch=quantity}
  else {
   depot.goods=result.values.goods;m.produced+=quantity
   if(m.objectRef)recordAssemblyOutput(e,m.objectRef,at,quantity)
  }
 }
}
function harvest(c,s,z,n,depot){
 check(depot&&z.stock>=n&&depot.raw+n<=c.shop.storage,'WORLD_STOCK')
 z.stock-=n;depot.raw+=n
 if(!z.stock){z.sleep=find(c.regions,z.id).rest;z.age=0}
}
function finishBatches(e,s,at){
 for(const m of s.shop?.units??[])if(m.due&&m.due<=at){
  if(m.objectRef)recordAssemblyOutput(e,m.objectRef,m.due,m.batch)
  m.goods+=m.batch;m.produced+=m.batch;m.batch=m.due=0
 }
}
function leave(l){l.inside=false;l.returned=true;l.until=0}
function advance(e,c,s,pool,from,to){
 check(s.at===from,'WORLD_CLOCK_GAP')
 const edge=c.hour*60
 let day=Math.floor((from-edge)/1440)+1
 check(Math.floor((to-edge)/1440)-day<4000,'WORLD_JUMP')
 if(s.layer?.inside){const l=s.layer
  l.inner+=(Math.min(l.until||to,to)-from)*c.layer.rate
  if(l.until&&l.until<=to)leave(l)
  num(s.layer.inner,0,Number.MAX_SAFE_INTEGER)}
 for(;day*1440+edge<=to;day++){
  const at=day*1440+edge
  finishBatches(e,s,at);daily(e,c,s,pool,at)
 }
 finishBatches(e,s,to)
 settleSeats(c,s,to);s.at=to
}
const fields={
 pause:'',resume:'',tick:'minutes',enter:'permit minutes cargo',exit:'',gate:'open',
 adjust:'id level',spawn:'id',occupy:'id n',release:'id n',migrate:'id to n',harvest:'id n unit',
 staff:'present',break:'id',repair:'id',upgrade:'id',retire:'id',finish:'present n id',
 invest:'id n',withdraw:'id n',reserve:'id proof',cancel:'id',crisis:''
}
function change(c,s,v){
 const {action:k,id,n}=v
 if('n' in v||fields[k].split(' ').includes('n'))num(n)
 const b=s.seats,l=s.layer,a=s.shop
 if(k==='pause'||k==='resume'){
  check(s.active===(k==='pause'),'WORLD_SWITCH')
  s.active=!s.active;return
 }
 if(['gate','enter','exit'].includes(k)){
  check(l,'WORLD_DISABLED')
  if(k==='gate'){check(typeof v.open==='boolean');l.open=v.open;if(!v.open&&l.inside&&c.layer.window)leave(l)}
  if(k==='enter'){
   check(!l.inside&&l.open&&v.permit===true,'WORLD_ENTRY')
   check(Array.isArray(v.cargo)&&new Set(v.cargo).size===v.cargo.length)
   if(c.layer.window){
    const [start,end,limit]=c.layer.window
    check(s.at%1440>=start&&s.at%1440<=end,'WORLD_WINDOW');l.until=s.at+limit
   }
   v.cargo.forEach(ref);l.carried=[...v.cargo];l.inside=true;l.returned=false
  }
  if(k==='exit'){check(l.inside,'WORLD_EXIT');leave(l)}
 }else if(['migrate','occupy','release','harvest','adjust','spawn'].includes(k)){
  const z=find(s.regions,id),d=find(c.regions,id)
  if(k==='adjust'){
   check(d.source,'WORLD_DISABLED');num(v.level,0);z.level=v.level
  }else if(k==='spawn'){
   check(d.source&&z.level>d.source.above&&z.count+z.occupied<d.capacity,'WORLD_SPAWN')
   z.occupied++;z.newSites++
  }else if(k==='migrate'){
   const t=find(s.regions,v.to)
   check(t!==z&&z.count>=n&&t.count+n+t.occupied<=find(c.regions,v.to).capacity,'WORLD_MIGRATE')
   z.count-=n;t.count+=n;z.left+=n;t.arrived+=n
   if(!z.count)z.age=0
  }else if(k==='harvest'){
   if(c.shop?.local)check(find(c.shop.units,v.unit).region===id,'WORLD_ORIGIN')
   harvest(c,s,z,n,c.shop?.local?find(a.units,v.unit):a)
  }else{
   z.occupied+=k==='occupy'?n:-n
   check(z.occupied>=z.newSites&&z.occupied+z.count<=d.capacity,'WORLD_SPACE')
  }
 }else if(k==='invest'||k==='withdraw'){
  const t=find(s.display,id)
  if(c.display.backed){
   const unit=find(a.units,id)
   unit.finished+=k==='invest'?-n:n
   check(unit.finished>=0,'WORLD_STOCK')
  }
  t.amount+=k==='invest'?n:-n
  check(t.amount>=0&&sum(s.display.map(x=>x.amount))<=c.display.capacity,'WORLD_CAP')
  if(t.amount>=c.display.threshold)t.ever=true
 }else if(k==='reserve'||k==='cancel'||k==='crisis'){
  check(b,'WORLD_DISABLED')
  if(k==='crisis'){
   check(!b.until,'WORLD_PAUSED');b.until=s.at+c.seats.minutes;b.notice=c.seats.stop
  }else{
   const actor=find(c.seats.actors,id),i=b.queue.findIndex(x=>x.id===id)
   if(k==='cancel'){check(i!==-1,'WORLD_QUEUE');b.queue.splice(i,1)}
   else{
    check(v.proof===true&&i===-1&&!b.until,'WORLD_QUEUE')
    b.queue.push({id,deadline:s.at+actor.ttl})
   }
  }
  settleSeats(c,s,s.at)
 }else if(k==='staff'){
  check(a&&typeof v.present==='boolean');a.staffed=v.present
 }else if(k==='finish'){
  const depot=c.shop?.local?find(a.units,id):a
  check(depot&&v.present===true&&depot.goods>=n,'WORLD_HAND')
  depot.goods-=n;depot.finished+=n
 }else{
  const m=find(a?.units,id)
  check((!m.due||k==='break')&&!m.work&&m.mode!=='retired','WORLD_BUSY')
  if(k==='retire'){check(!m.objectRef,'WORLD_OBJECT_BOUND');m.mode='retired';return}
  check(m.mode===(k==='repair'?'broken':'ready'),'WORLD_MACHINE')
  if(k==='break'){m.waste+=m.batch;m.batch=m.due=0;m.mode='broken';return}
  const depot=c.shop.local?m:a
  check(depot.raw>0,'WORLD_STOCK')
  --depot.raw;m.mode=k;m.work=c.shop[k]
 }
}
export function compileWorldOperations(input){
 const pack=parseWorldlinePack(input),world=pack.worldline.id
 label(world)
 const c=pack.worldline.operations,pool=validate(c),signature=digest({world,id:pack.id,version:pack.version,c})
 const preview=Object.freeze({signature,regions:c.regions?.length??0,units:c.shop?.units.length??0,
  sites:c.display?.sites.length??0,actors:c.seats?.actors.length??0,layer:!!c.layer,weather:!!pool})
 function bind(e){
  const scope=scopeOf(e)
  scope.forEach(label);check(scope[0]===world,'WORLD_SCOPE')
  const rid=stableId([table,scope,pack.id]),path=[table,rid,'state',[]]
  const current=()=>e.rows(table)[rid]?.values
  const ensure=()=>{
   check(scope.every((v,i)=>v===scopeOf(e)[i]),'WORLD_SCOPE')
   check(current()?.signature===signature,'WORLD_VERSION')
   const {day_hours=24,hour_minutes=60}=e.clock().c
   check(day_hours===24&&hour_minutes===60,'WORLD_CALENDAR')
  }
  function hook(){
   if(!listeners.has(e))listeners.set(e,new Set())
   if(listeners.get(e).has(rid))return
   listeners.get(e).add(rid)
   e.clockListeners.push((from,to)=>{
    if(!scope.every((v,i)=>v===scopeOf(e)[i])||!current()?.state.active)return []
    ensure()
    const s=clone(current().state)
    advance(e,c,s,pool,from,to);e.set(path,s);return []
   })
  }
  function run(op,revision,v){
   label(op);check(!Object.hasOwn(Object.prototype,op)&&!e.inTransaction,'WORLD_OPERATION')
   check(scope.every((x,i)=>x===scopeOf(e)[i]),'WORLD_SCOPE')
   return e.transaction(op,{signature,scope,revision,v},()=>{
    check(revision===e.data.runtime.revision,'WORLD_STALE')
    const at=e.clock().ordinal()
    if(v.action==='register'){
     field(v,'action approve');check(v.approve===signature,'WORLD_APPROVAL')
     if(!e.data.schema[table])e.registerTable(table,[{key:'signature',type:'TEXT',read_only:true},{key:'definition',type:'JSON',read_only:true},{key:'state',type:'JSON',read_only:true}])
     if(!current())e.newRecord(table,{signature,definition:c,state:initial(c,at)},rid)
     ensure()
     check(current().state.at===at||!current().state.active,'WORLD_CLOCK_GAP')
     return {registered:true}
    }
    ensure()
    check(typeof v.action==='string'&&Object.hasOwn(fields,v.action),'WORLD_ACTION');field(v,'action '+fields[v.action])
    let s=clone(current().state)
    if(v.action==='resume'&&!s.active){s.at=at;settleSeats(c,s,at)}
    else check(s.active&&at===s.at,'WORLD_OFFLINE')
    if(v.action==='tick'||v.action==='enter'){
     num(v.minutes,1,4000*1440)
     if(v.action==='enter')check(s.layer?.open&&v.permit===true&&!s.layer.inside,'WORLD_ENTRY')
     e.tick(v.minutes);s=clone(current().state)
     check(s.at===at+v.minutes,'WORLD_CLOCK_GAP')
    }
    if(v.action!=='tick'){change(c,s,v);e.set(path,s)}
    return {days:s.days,active:s.active}
   })
  }
  function execute(...args){
   const res=run(...args)
   if(res.status!=='FAILED'&&current()?.signature===signature)hook()
   return res
  }
  if(current()?.signature===signature){ensure();hook()}
  function read(){
   ensure();const s=clone(current().state)
   check(!s.active||e.clock().ordinal()===s.at,'WORLD_CLOCK_GAP')
   return s
  }
  function publicView(){
   const s=read()
   return {active:s.active,days:s.days,weather:s.weather,crisis:!!s.seats?.until,occupied:!!s.seats?.winner,
    notice:s.seats?.notice??'',open:s.display?.filter(x=>x.amount>=c.display.threshold).length??0}
  }
  return Object.freeze({execute,read,publicView})
 }
 return Object.freeze({preview,bind})
}

export function operationsDiagnostics(data){
 try{
  const rows=Object.values(data.tables[table]??{}).map(r=>r.values.state)
  return {stage:rows.length?'available':'empty',code:'WORLD_READY',worlds:rows.length,active:rows.filter(x=>x.active).length,
   regions:sum(rows.map(x=>x.regions?.length??0)),units:sum(rows.map(x=>x.shop?.units.length??0))}
 }catch{return {stage:'error',code:'WORLD_DIAGNOSTIC'}}
}
export function operationsDataReader(e,readData){
 return async()=>({...await readData?.(),worldOperations:operationsDiagnostics(e.data)})
}

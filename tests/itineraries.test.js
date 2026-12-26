import test from 'node:test'
import assert from 'node:assert/strict'
import {characterOriginChanges} from '../engine/character-identity.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {bindItineraries} from '../engine/itineraries.mjs'
import {registerOffstageRule} from '../engine/offstage-life.mjs'
import {compileWorldOperations} from '../engine/world-operations.mjs'
import {createMatrixHost} from '../engine/host.mjs'
import {baseline} from '../engine/config.mjs'
import {safeDataInspection} from '../inspection-report.js'
import catalog from '../engine/catalog.json' with {type:'json'}

const A='T_DYN_ACTIVITIES_LIFELINES',J='X_SCHEDULES',P='T_STATIC_PLACES',L='T_STATIC_PLACE_LINKS'
const G='T_DYN_ENTITY_GAUGES',E='T_SYS_ENTITIES',C='X_RESOURCE_CYCLES',U='M_UNITS'
const D='T_CHAR_DOSSIER',F='M_FIELD_REFERENCES',H='T_DYN_HOLDINGS_INVENTORY'
const world={world_ref:'local',session_ref:'one',branch_ref:'main'}
const plan={activity:'parcel',actor:'courier',origin:'shop',destination:'office',link:'cross',station:'window',
 depart:1430,opens:1440,closes:1448,minutes:6,priority:1,cost:{cycle:'power',units:1},
 when:{all:[{pole:'通透',min:60},{tag:'place.open',min:3},{flag:'permit'}]}}
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
function fixture({extra=[],adjust={},initial,setup=()=>{},observe}={}){
 const e=new Runtime(initial)
 if(!initial){
  e.data.runtime.scope={...world}
  for(const t of catalog.tables)if([A,J,P,L,G,E,C,U,D,F,H,'M_WORLD_TIME','T_SYS_OFFSTAGE_ADVANCES','T_DYN_TASKS','T_DYN_SCENE_PARTICIPANTS','X_RECORD_META'].includes(t.id))e.registerTable(t.id,t.fields,t.label)
 }
 const add=(t,id,v)=>e.newRecord(t,v,id)
 const plans=[{...plan,...adjust},...extra]
 if(!initial){
  e.data.runtime.calendar={mode:'MONTH_FIXED',hour:23,minute:48}
  for(const id of ['shop','office'])add(P,id,{name:id})
  add(U,'minutes',{scope_world_id:'local',unit_key:'minutes',label:'min',dimension:'time',time_component:'minute'})
  add(L,'cross',{from_place_ref:'shop',to_place_ref:'office',duration:8,duration_unit:'minutes',directionality:'单向'})
  for(const p of plans){
   if(!e.rows(E)[p.actor]){
    const id='d-'+p.actor
    add(D,id,{name:p.actor,current_location_ref:'shop'})
    for(const x of characterOriginChanges({entityId:p.actor,dossierId:id,originId:'ref-'+id}))add(x.tableId,x.recordId,x.values)
   }
   add(A,p.activity,{name:p.activity,subject_ref:p.actor,status:'计划',progress:0})
  }
  add(C,'power',{quantity:0,interval_minutes:1440,capacity:1,next_at:1446,enabled:true,regeneration:1,location_ref:'office'})
  setup(e)
 }
 const opt={tag:{'place.open':3},pole:{通透:60},flags:{permit:true},delay:0,revoked:false,allowed:true}
 const binding=bindItineraries(e,{plans,observe:q=>({...opt,...observe?.(q,e)})})
 const run=(d,id='t'+e.data.runtime.revision)=>e.transaction(id,{d},()=>e.tick(d))
 const advance=d=>ok(run(d))
 const read=(t,k)=>e.record(t,k).values
 const result=()=>[e.clock().ordinal(),read(A,'parcel').status,read(D,'d-courier').current_location_ref,read(C,'power').quantity]
 const start=()=>ok(e.transaction('signup',{},binding.register))
 const row=()=>Object.values(e.rows(J)).find(x=>x.values.trigger==='offstage-itinerary')
 return {e,run,advance,start,row,binding,read,opt,result}
}
test('R04 cross-midnight journey respects half-open intervals and same-minute replenishment',()=>{
 const f=fixture();assert.equal(f.start().created,1)
 const seq=[[1,'depart'],[1,'arrive'],[8,'begin'],[2,'finish'],[5,'finish'],[1,'done']]
 for(const [d,step] of seq){f.advance(d);assert.equal(f.row().values.arguments.step,step)}
 assert.deepEqual(f.result(),[1446,'完成','office',0])
 assert.equal(f.read(A,'parcel').progress,100)
 assert.equal(f.read(E,'courier').place_ref,'office')
 assert.equal(f.read('M_WORLD_TIME',f.read(A,'parcel').advanced_to).tick,1446)
 assert.equal(f.read(C,'power').next_at,2886)
})
test('R04 a single jump, minute steps, reopen while walking and replay produce one outcome',()=>{
 const a=fixture();a.start();ok(a.run(20,'original'))
 const b=fixture();b.start();for(let i=0;i<20;i++)b.advance(1)
 const c=fixture();c.start();c.advance(6)
 const d=fixture({initial:c.e.data});d.advance(14)
 for(const f of [b,d])assert.deepEqual(f.result(),a.result())
 const saved=JSON.stringify(a.e.data)
 assert.equal(a.run(20,'original').status,'REPLAY')
 assert.throws(()=>a.run(21,'original'),{code:'OPERATION_CONFLICT'})
 assert.equal(JSON.stringify(a.e.data),saved)
})
test('R04 arrival is physical, late start and missing authorization never backfill or charge',()=>{
 for(const [delay,revoked,status,where,n] of [[4,null,'完成','office',0],[5,null,'等待','office',1],[0,'depart','等待','shop',1],[0,'begin','等待','office',1],[0,'finish','等待','office',1]]){
  const f=fixture({observe:q=>({delay,revoked:q.step===revoked})})
  f.start();f.advance(20)
  assert.deepEqual(f.result(),[1448,status,where,n])
 }
})
test('R04 independent weather and actor checks, no authority from an unknown stamp or a player',()=>{
 for(const block of [f=>f.opt.flags={},f=>f.opt.pole={},f=>f.opt.delay=null,f=>f.opt.allowed=false,
   f=>f.e.offstageContext.playerBinding={entityId:'courier',database:true},f=>{
    f.e.newRecord('T_DYN_SCENE_PARTICIPANTS',{entity_ref:'courier',focus_level:'在场焦点'},'seen')
   }]){
  const f=fixture();f.start();block(f);f.advance(20)
  assert.deepEqual(f.result(),[1448,'等待','shop',1])
 }
})
test('R04 priority, no overlapping actor or station, completion releases a slot before a simultaneous start',()=>{
 const competing={...plan,actor:'runner',activity:'parcel2',priority:2}
 for(const same of [true,false]){
  const f=fixture({extra:[{...competing,actor:same?'courier':'runner'}]});f.start();f.advance(20)
  assert.equal(f.read(A,'parcel2').status,'完成');assert.equal(f.read(A,'parcel').status,'等待')
  assert.equal(f.read(D,'d-courier').current_location_ref,'office')
 }
 const f=fixture({extra:[{...competing,opens:1446,closes:1455,cost:undefined}].map(({cost,...p})=>p)})
 f.start();f.advance(24)
 for(const id of ['parcel','parcel2'])assert.equal(f.read(A,id).status,'完成')
})
test('R04 travel holds a routine, not its natural needs. Work resumes only after release',()=>{
 const f=fixture({setup:e=>registerOffstageRule(e,{name:'tea',slot_key:'tea',world_ref:'local',subject_ref:'courier',
  initial_value:0,minimum:0,maximum:100,threshold:1,release:0,rate_per_hour:60,routine:{minutes:3,effects:{tea:-20}}})})
 f.start()
 f.advance(2)
 const activity=()=>Object.values(f.e.rows(A)).find(x=>x.metadata.offstage_run)
 assert.equal(activity().metadata.offstage_run.worked,1)
 f.advance(16)
 assert.equal(activity().metadata.offstage_run.worked,1)
 assert.equal(Object.values(f.e.rows(G))[0].values.value,18)
 f.advance(2);assert.equal(activity().values.status,'完成')
 assert.equal(Object.values(f.e.rows(G))[0].values.value,0)
})
test('R04 changed branch cannot advance the original job, changed plan or unbound job cannot settle',()=>{
 const f=fixture();f.start()
 const wrong=fixture({initial:f.e.data,adjust:{minutes:1}})
 assert.equal(wrong.run(20).error.code,'ITINERARY_BIND')
 f.e.data.runtime.scope.branch_ref='fork';f.advance(20)
 assert.equal(f.read(A,'parcel').status,'计划')
 const b=fixture();b.start();b.binding.close()
 assert.equal(b.run(20).error.code,'ITINERARY_BIND')
 assert.deepEqual(b.result(),[1428,'计划','shop',0])
})
test('R04 final write failure rolls back calendar, location, occupied time and resources together',()=>{
 const f=fixture();f.start()
 const r=f.e.transaction('fault',{},()=>{f.e.tick(20);throw Error('PRIVATE')})
 assert.equal(r.status,'FAILED')
 assert.deepEqual(f.result(),[1428,'计划','shop',0])
 assert.equal(f.row().values.arguments.step,'depart')
 assert.equal(Object.keys(f.e.rows('M_WORLD_TIME')).length,0)
 f.advance(20);assert.deepEqual(f.result(),[1448,'完成','office',0])
})
test('R04 a carried original follows the actor and changes custody only on successful handover',()=>{
 for(const revoke of [false,true]){
  const f=fixture({adjust:{cargo:'case'},setup:e=>e.newRecord(H,{instance_name:'case',location_ref:'shop',container_ref:'courier'},'case'),observe:q=>({revoked:revoke&&q.step==='finish'})})
  f.start();f.advance(10)
  const bag=()=>f.read(H,'case')
  assert.deepEqual([bag().location_ref,bag().container_ref],['office','courier'])
  const report=safeDataInspection({database:{state:f.e.data}}).itineraries
  assert.equal(report.occupied,1)
  assert.doesNotMatch(JSON.stringify(report),/case|courier|parcel/)
  f.advance(10)
  assert.equal(bag().container_ref,revoke?'courier':null)
  assert.equal(f.read(C,'power').quantity,revoke?1:0)
 }
})
test('R04 route duration uses the active calendar and the original unit',()=>{
 const f=fixture({adjust:{depart:59,opens:60,closes:71},setup:e=>{
  e.data.runtime.calendar={mode:'MONTH_FIXED',day_hours:10,hour_minutes:6,hour:9,minute:4}
  e.newRecord(U,{scope_world_id:'local',unit_key:'hours',label:'hour',dimension:'time',time_component:'hour'},'hours')
  for(const [k,v] of [['duration',1],['duration_unit','hours']])e.set([L,'cross',k,[]],v)
  e.set([C,'power','next_at',[]],71)
 }})
 f.start();f.advance(6);assert.equal(f.result()[2],'shop')
 f.advance(1);assert.equal(f.result()[2],'office')
 f.advance(6);assert.deepEqual(f.result(),[71,'完成','office',0])
})
test('R04 world weather at departure supplies the live route delay',()=>{
 let api
 const f=fixture({observe:()=>({delay:api.publicView().weather==='rain'?4:0})})
 f.e.data.runtime.calendar={hour:22,minute:59}
 const lib=compileWorldOperations({id:'place',version:'1.0.0',worldline:{id:'local',operations:{format:1,hour:23,
  regions:[{id:'bay',name:'bay',count:2,capacity:5,stock:3,limit:6,rest:2,mature:1}],weather:[{id:'rain',weight:1,growth:1}]}}})
 api=lib.bind(f.e)
 ok(api.execute('world',f.e.data.runtime.revision,{action:'register',approve:lib.preview.signature}))
 f.advance(49);assert.equal(api.publicView().weather,'rain')
 f.start();f.advance(13);assert.equal(f.result()[2],'shop')
 f.advance(7);assert.deepEqual(f.result(),[1448,'完成','office',0])
})
async function seededHost(){
 const disk=new Map(),ctx={chatId:'trip',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveMetadata:async()=>true,saveChat:async()=>true,saveSettingsDebounced(){}}
 const storage={get:async k=>structuredClone(disk.get(k)),set:async(k,v)=>disk.set(k,structuredClone(v)),
  commit:async(k,r,v)=>{if((disk.get(k)?.local_revision??0)!==r)return false;disk.set(k,structuredClone(v));return true}}
 const launch=()=>createMatrixHost({manualReview:true,getContext:()=>ctx,getSource:()=>({prompts:structuredClone(baseline.prompts),order:structuredClone(baseline.prompt_order[1].order)}),
  loadCatalog:async()=>catalog,storage,persistSettings:async()=>true,persistMetadata:async()=>true})
 const h=launch()
 await h.ensureBound({syncArchive:false})
 // This synthetic save has an explicitly selected world.
 for(const bundle of disk.values()){
  Object.assign(bundle.state.runtime.scope,world)
  bundle.state.runtime.calendar={hour:23,minute:48}
  Object.assign(bundle.journal.scope,world)
 }
 const host=launch()
 await host.ensureBound({syncArchive:false})
 const base=await host.readDatabase()
 const f=fixture()
 const seed=[['T_STATIC_WORLDS','local',{name:'world'}]]
 for(const t of [P,U,L,D,E,F,A,C])for(const [key,x] of Object.entries(f.e.rows(t))){
  const values=Object.fromEntries(Object.entries(x.values).filter(([k])=>k!=='row_uuid'&&!f.e.spec(t,k).read_only))
  seed.push([t,key,values])
 }
 const initial=await host.commitDatabase({operationId:'seed',expectedRevision:base.revision,contextKey:base.contextKey,
  changes:seed.map(([tableId,recordId,values])=>({tableId,recordId,values}))})
 return {host,initial,launch,ctx}
}
test('R04 Matrix serializes confirmations, restores a pending journey and checks the live frame',async()=>{
 const {host,initial,launch,ctx}=await seededHost()
 const {opt}=fixture()
 let epoch='v1'
 const config={plans:[plan],frame:()=>({...world,actor:'staff',purpose:'clock',epoch,allowed:true,revoked:false}),observe:()=>opt}
 const open=h=>h.openItineraries(config)
 const page=open(host)
 const input={source:'night',from:1428,to:1434,revision:initial.revision,contextKey:initial.contextKey}
 const results=await Promise.all([page.advance(input),page.advance(input)])
 assert.deepEqual(results.map(x=>x.status),['committed','replay'])
 assert.equal(results[0].timing.departed,1)
 const h2=launch();await h2.ensureBound({syncArchive:false})
 const db=await h2.readDatabase(),other=open(h2)
 assert.equal(db.revision,initial.revision+1)
 assert.equal((await other.advance(input)).status,'replay')
 assert.equal((await other.advance({...input,to:1448})).status,'conflict')
 const next={...input,source:'day',from:1434,to:1448,revision:db.revision}
 assert.equal((await other.advance({...next,revision:initial.revision})).status,'stale')
 assert.equal((await other.advance(next)).timing.completed,1)
 assert.equal((await h2.readDatabase()).state.tables[A].parcel.values.status,'完成')
 epoch='v2'
 assert.equal((await other.advance(next)).status,'stale')
 const desk=open(h2);ctx.chatId='other'
 assert.equal((await desk.advance(next)).status,'stale')
})
test('R04 a mismatched holding or a character who came back on stage stays put',()=>{
 for(const change of [f=>f.e.set([H,'case','container_ref',[]],'someone'),f=>f.e.set([H,'case','location_ref',[]],'office'),
  f=>f.e.newRecord('T_DYN_SCENE_PARTICIPANTS',{entity_ref:'courier',focus_level:'在场焦点'},'now')]){
  const f=fixture({adjust:{cargo:'case'},setup:e=>e.newRecord(H,{instance_name:'case',location_ref:'shop',container_ref:'courier'},'case')})
  f.start();f.advance(3);change(f);f.advance(17)
  assert.deepEqual(f.result(),[1448,'等待','shop',1])
 }
})
test('R04 the original dossier controls the route, never a stale entity display or a duplicate plan',()=>{
 const f=fixture()
 f.e.set([E,'courier','place_ref',[]],'office','derived')
 f.start();assert.equal(ok(f.e.transaction('same',{},f.binding.register)).created,0)
 f.advance(20);assert.equal(f.result()[1],'完成')
 const g=fixture()
 g.e.set([D,'d-courier','current_location_ref',[]],'office')
 assert.equal(g.e.transaction('bad',{},g.binding.register).error.code,'ITINERARY_SOURCE')
 assert.throws(()=>bindItineraries(g.e,{plans:[plan,plan],observe:()=>g.opt}),{code:'ITINERARY_RULE'})
})

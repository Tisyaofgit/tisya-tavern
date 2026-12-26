import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {objectArchiveIdentity} from '../engine/object-archive.mjs'
import {bindStateDomains,stateDomainsDataReader} from '../engine/state-domains.mjs'

const table='T_STATIC_ITEMS_SKILLS',world={world_ref:'world',session_ref:'chat',branch_ref:'route'}
const secret='PRIVATE_PROOF_7'
const claim=(value,patch={})=>({value,proof:secret,from:10,until:20,revoked:false,...patch})
function setup(){
 const e=new Runtime()
 e.data.runtime.scope={...world}
 assert.equal(e.transaction('seed',{},()=>{
  e.registerTable(table,[{key:'name',type:'TEXT'}])
  for(const id of ['x','y'])e.newRecord(table,{name:'Same'},id)
  return true
 }).status,'COMMITTED')
 const scope={...world,archive:objectArchiveIdentity(e.data,table,'x').archive_id,instance:'order_a',scenario:'test'}
 const f={...scope,now:10,epoch:'a',actor:'a',purpose:'process'}
 const common={level:1,visible:{all:[{flag:'read'},{flag:'blocked',is:false}]},
  adopt:{all:[{stat:'checks',min:2},{flag:'signed'},{tag:'site.inspection',min:3},{pole:'通透',min:60}]}}
 const domains=[{...common,key:'sale',values:['sold','open'],owner:'orders'},
  {...common,key:'handover',values:['delivered','pending'],owner:'courier'},
  {...common,key:'review',values:['disputed','confirmed'],owner:'desk'},
  {...common,key:'notice',values:['heard','unaware'],owner:'people'}]
 const records={sale:[claim('sold')],handover:[claim('pending')],review:[claim('disputed')],notice:[claim('unaware')]}
 const flags={read:true,blocked:false,signed:true}
 const grants={allowed:true,adopt:true,revoked:false,clearance:1,flags,tag:{'site.inspection':3},pole:{通透:60},stat:{checks:2}}
 const log=[],over={},patch={}
 const cfg={domains,object:{table,record:'x'},scope,registry:{stats:['checks']},exclusions:[[['sale','open'],['handover','delivered']]],
  frame:()=>({...f,revision:e.data.runtime.revision,state:e.data}),
  readOwner:(owner,key,src)=>{log.push(key);assert(!('actor'in src));return {...src,owner,key,version:'v1',claims:records[key],...patch[key]}},
  access:(key,value,version,v)=>({...v,key,value,version,...grants,...over[key]})}
 return {cfg,view:bindStateDomains(cfg),e,f,scope,records,log,grants,patch,over}
}
test('independent facts coexist, a disclosed fact need not be approved for use',()=>{
 const {view,grants}=setup()
 assert.deepEqual(view.list().map(x=>x.value),['sold','pending','disputed','unaware'])
 assert(view.list().every(x=>x.adopted));grants.adopt=false
 assert.deepEqual(view.get('notice'),{key:'notice',value:'unaware',adopted:false})
})
test('absence, expired proof or withdrawal never selects the opposite state',()=>{
 const {view,records,f}=setup()
 for(const rows of [[],[claim('heard',{revoked:true})],[claim('heard',{from:11})]]){
  records.notice=rows;assert.equal(view.get('notice'),null);assert.equal(view.list().length,3)
 }
 f.now=19;assert(view.get('sale'));f.now=20;assert.deepEqual(view.list(),[])
})
test('corroboration, dispute, reversal and independent records are order independent',()=>{
 const {view,records}=setup()
 records.sale.push(claim('sold',{proof:'copy'}));assert(view.get('sale'))
 records.sale.push(claim('open',{proof:'conflicting'}));assert.equal(view.get('sale'),null)
 records.sale.reverse();assert.equal(view.get('sale'),null);assert.equal(view.get('review').value,'disputed')
 records.sale[0].revoked=true;assert.equal(view.get('sale').value,'sold')
 records.sale[1].revoked=true;assert.equal(view.get('sale').value,'sold')
})
test('incompatible pairs pause both sides at once even when one side is hidden',()=>{
 const {records,view,over}=setup()
 records.sale=[claim('open')];records.handover=[claim('delivered')]
 assert.deepEqual(view.list().map(x=>x.key),['review','notice'])
 over.handover={allowed:false};assert.equal(view.get('sale'),null)
 records.handover=[];assert(view.get('sale'))
})
test('foreign or incomplete frames are rejected before polling owners',()=>{
 const {f,scope,view,log}=setup()
 for(const k of [...Object.keys(scope),'actor','purpose','epoch','now']){
  const old=f[k];f[k]=k in scope?'other':null
  assert.deepEqual(view.list(),[]);f[k]=old
 }
 assert.deepEqual(log,[]);assert.equal(view.get(undefined),null);assert.equal(view.get('bad'),null)
})
test('only identical current owner snapshots and proof versions count',()=>{
 const {view,patch,scope,over}=setup()
 for(const k of [...Object.keys(scope),'now','revision','epoch','owner','key','version']){
  patch.sale={[k]:k==='version'?'':'mismatch'};assert.equal(view.get('sale'),null)
 }
 delete patch.sale;over.sale={version:'other'};assert.equal(view.get('sale'),null)
})
test('missing stamps, coerced numbers and perfect affinity never substitute for permission',()=>{
 const {view,grants:g}=setup()
 g.clearance=99;g.pole.通透=100;g.tag['site.inspection']=4
 for(const x of [1,'2',Infinity,undefined]){g.stat.checks=x;assert.equal(view.get('sale').adopted,false)}
 g.stat.checks=2;delete g.flags.blocked;assert.equal(view.get('sale'),null)
 g.flags.blocked=false;delete g.flags.signed;assert.equal(view.get('sale').adopted,false)
 g.flags.signed=true;g.allowed=false;assert.equal(view.get('sale'),null)
})
test('thresholds, exact permission stamps and conditions are independent',()=>{
 const {view,over}=setup()
 for(const p of [{pole:{通透:59}},{tag:{'site.inspection':2}},{tag:{'site.inspection':3.5}},{adopt:1}]){
  over.sale=p;assert.equal(view.get('sale').adopted,false)
 }
 for(const p of [{actor:'b'},{purpose:'different'},{value:'open'},{key:'review'},{revoked:0},{allowed:1},{clearance:0},{clearance:'9'}]){
  over.sale=p;assert.equal(view.get('sale'),null)
 }
})
test('foreign, locked, renamed and replaced records use identity, never display names',()=>{
 const {cfg,e,view}=setup(),r=e.data.tables[table].x
 assert.deepEqual(bindStateDomains({...cfg,object:{table,record:'y'}}).list(),[])
 r.values.name='Changed';assert.equal(view.list().length,4)
 r.values.deleted=true;assert.deepEqual(view.list(),[]);delete r.values.deleted
 r.values.lock_level='L2';assert.deepEqual(view.list(),[]);delete r.values.lock_level
 r.metadata.sourceDefinition={book:'another',uid:1,definitionId:'source'};assert.deepEqual(view.list(),[])
})
test('scope, authority or revision changes during evaluation discard the whole result',()=>{
 for(const change of [s=>s.f.actor='b',s=>s.f.epoch='b',s=>s.e.data.runtime.revision++,s=>s.e.data.runtime.scope.branch_ref='b']){
  const s=setup(),access=(...args)=>{change(s);return s.cfg.access(...args)}
  assert.deepEqual(bindStateDomains({...s.cfg,access}).list(),[])
 }
})
test('malformed owner data fails closed without hiding unrelated facts',()=>{
 const {records,view}=setup()
 records.sale=[claim('open')]
 for(const p of [{value:'other'},{from:1.5},{until:0},{revoked:undefined},{proof:''},{extra:true}]){
  records.handover=[claim('pending',p)]
  assert.equal(view.get('sale'),null);assert.equal(view.get('handover'),null);assert(view.get('notice'))
 }
})
test('no undeclared keys, illegal exclusions, ad hoc conditions or ambiguous domains',()=>{
 const {cfg}=setup(),a=cfg.domains[0]
 for(const patch of [{domains:[a,a]},{domains:[{...a,values:['sold','sold']}]},{domains:[{...a,visible:{stat:'bad',min:1}}]},
  {exclusions:[[['sale','sold'],['sale','open']]]},{exclusions:[[['sale','never'],['handover','pending']]]},
  {scope:{...cfg.scope,actor:'spoof'}},{domains:[{...a,effect:'side-effect'}]}])assert.throws(()=>bindStateDomains({...cfg,...patch}))
 assert.deepEqual(bindStateDomains({...cfg,domains:[],exclusions:[]}).list(),[])
})
test('targeted lookups only query the required owner and applicable neighbours',()=>{
 const {cfg,records,log}=setup()
 const add=Array.from({length:1500},(_,i)=>({...cfg.domains[0],key:'axis_'+i}))
 const view=bindStateDomains({...cfg,domains:[...cfg.domains,...add]})
 view.get('sale');assert.deepEqual(log,['sale']);log.length=0
 records.sale=[claim('open')];view.get('sale');assert.deepEqual(log,['sale','handover'])
})
test('read-only inspection exposes no private labels, names, states or proof IDs',async()=>{
 const {view,e,grants}=setup(),before=JSON.stringify(e.data)
 const report=stateDomainsDataReader(view,()=>({prior:true}))
 assert.deepEqual(await report(),{prior:true,stateDomains:{stage:'available',code:'STATE_DOMAINS_SUMMARY',visible:4,adopted:4}})
 grants.allowed=false;assert.equal((await report()).stateDomains.stage,'empty')
 const err=await stateDomainsDataReader({list(){throw Error(secret)}})()
 assert.deepEqual(err,{stateDomains:{stage:'error',code:'STATE_DOMAINS_DIAGNOSTIC'}})
 assert.equal(before,JSON.stringify(e.data))
})
test('S06 non-transactional text follows the original source, and inspection exports only its active count',async()=>{
 const {cfg,records,f,grants}=setup()
 const visible={key:'note',kind:'text',when:{not:{flag:'muted'}},text:secret,level:1,values:['sold']}
 cfg.domains[0].contents=[visible,{...visible,key:'past',kind:'receipt'},{...visible,key:'take',kind:'action'}]
 const v=bindStateDomains(cfg)
 assert.deepEqual(v.get('sale').contents,[])
 grants.flags.muted=false
 assert.deepEqual(v.get('sale').contents,[{key:'note',kind:'text',text:secret}])
 const report=await stateDomainsDataReader(v)()
 assert.equal(report.stateDomains.fragments,1);assert(!JSON.stringify(report).includes(secret))
 records.sale=[claim('open')];assert.deepEqual(v.get('sale').contents,[])
 records.sale=[claim('sold')];f.now=20;assert.equal(v.get('sale'),null)
})

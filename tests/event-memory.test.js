import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {sha256} from '../engine/common.mjs'
import {bindEventMemory,memoryDiagnostics,eventMemoryDataReader} from '../engine/event-memory.mjs'
import {modelTableAllowed,matrixRecordVisible} from '../engine/prompt-boundary.mjs'
const raw='1 🔖PRIVATE_QUOTE',summary='CANARY_SUMMARY',source='branch/note@1'
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const view=(actor,kind='participant')=>({actor,kind,...(kind==='present'?{}:{memory:'seen-'+actor})})
function setup(data){
 const e=new Runtime(data)
 if(!data){
  e.data.runtime.scope={world_ref:'world',session_ref:'session',branch_ref:'branch'}
  e.data.runtime.calendar={hour:5,minute:30}
  e.data.runtime.sources[source]={branch:'branch',entry_id:'note',revision:1,body_raw:raw,body_sha256:sha256(raw),
   fragments:[{paragraph_id:'P1',chunk_index:1,original_label:1,source_start:0,source_end:raw.length,raw_block:raw,chunk_text:raw.slice(2),sha256:sha256(raw)}]}
 }
 const time=()=>e.clock().ordinal(),rev=()=>e.data.runtime.revision
 const quote={source,paragraph:'P1',hash:sha256(raw)}
 const cases={
  old:{action:'record',quote,views:[view('a'),view('w','witness'),view('b','present')]},
  news:{action:'learn',parent:'old',views:[view('b','later')]},
  pick:{action:'choose',group:'roads',option:'upper',before:time()+1},
  vow:{action:'promise',from:'a',to:'b',label:'CANARY_LABEL',views:[view('a'),view('b')],total:3,due:time()+10,path:{group:'roads',option:'upper'}},
  first:{action:'credit',proof:'PROOF_1',units:['u','v'],duty:'vow'},
  last:{action:'credit',proof:'PROOF_2',units:['w'],duty:'vow'},
  end:{action:'close',proof:'PROOF_3',duty:'vow'},
  stop:{action:'waive',proof:'PROOF_4',duty:'vow',consent:['b','a']}
 }
 const gate={mirror:true,visible:true}
 const api=bindEventMemory(e,{id:'case',authorize:({actor,action})=>['register','inspect'].includes(action)?actor==='editor':
   ['a','b','w'].includes(actor)&&(!['remember','balance'].includes(action)||gate.visible),
  capture:({key})=>({summary,origin:'origin-'+key,views:[],...cases[key]}),mirror:()=>gate.mirror})
 const run=(k,actor=['credit','close','waive'].includes(cases[k].action)?'b':'a',revision=rev(),op='step-'+rev())=>api.execute(op,revision,actor,cases[k].action,k)
 if(!data)ok(api.execute('init',rev(),'editor','register'))
 const start=()=>{ok(run('pick'));ok(run('vow'))}
 const state=()=>api.pending('b',['vow'],{history:true})[0]
 return {e,api,run,time,rev,gate,start,state,cases}
}
test('author quote dereferences exactly one sealed paragraph, unavailable after source changes',()=>{
 const {e,api,run}=setup();ok(run('old'))
 assert.equal(api.inspect('editor','old').original,'〔P1〕 '+raw.slice(2))
 assert(!JSON.stringify(e.rows('X_MEMORY_JOURNAL')).includes('PRIVATE_QUOTE'))
 assert.throws(()=>api.inspect('a','old'),{code:'MEMORY_DENIED'})
 e.data.runtime.sources[source].body_raw+='?'
 assert.match(api.inspect('editor','old').original,/不可用/)
})
test('reject invalid pointers, false versions, future events and mismatched captures',()=>{
 const {cases,run,time,e}=setup()
 for(const delta of [{source:'elsewhere'},{hash:'wrong'},{paragraph:'P2'},{paragraph:'P1、P2'}]){
  cases.invalid={...cases.old,quote:{...cases.old.quote,...delta}}
  no(run('invalid'),'MEMORY_SOURCE')
 }
 cases.invalid={...cases.old,at:time()+1};no(run('invalid'),'MEMORY_TIME')
 e.data.runtime.sources[source].fragments[0].source_start=2;no(run('old'),'MEMORY_SOURCE')
})
test('presence does not imply hearing. Later knowledge never changes a past event',()=>{
 const {api,run,gate,e}=setup();no(run('news'),'MEMORY_CAUSE')
 ok(run('old'));const before=api.inspect('editor','old')
 assert.deepEqual(api.recall('b',['old']),[]);e.tick(3);ok(run('news'))
 assert.deepEqual(api.inspect('editor','old'),before)
 assert.deepEqual(api.recall('b',['old','news','news','missing']),[{at:before.at+3,kind:'later',memory:'seen-b'}])
 assert.equal(api.recall('w',['old','news'])[0].kind,'witness')
 assert(!JSON.stringify(api.recall('a',['old','news'])).includes(summary))
 gate.visible=false;assert.deepEqual(api.recall('a',['old']),[])
})
test('one path per decision, no fictional debt from a proposed path',()=>{
 const {run,cases,e,api}=setup()
 no(run('vow'),'MEMORY_PATH');ok(run('pick'))
 cases.other={...cases.pick,option:'lower'};no(run('other'),'MEMORY_CHOICE')
 cases.vow.path.option='lower';no(run('vow'),'MEMORY_PATH')
 assert.deepEqual(api.pending('a',['vow']),[])
 const f=setup();f.e.tick(1);no(f.run('pick'),'MEMORY_CHOICE')
})
test('evidence and units each count once. Receipt by a third person cannot close a duty',()=>{
 const {run,cases,state,start,api}=setup();start()
 no(run('first','w'),'MEMORY_RECEIVER');ok(run('first'))
 cases.copy={...cases.last,proof:cases.first.proof};no(run('copy'),'MEMORY_PROOF')
 cases.copy={...cases.last,units:['u']};no(run('copy'),'MEMORY_DUPLICATE_UNIT')
 cases.copy={...cases.last,units:['x','y']};no(run('copy'),'MEMORY_COUNT')
 no(run('end'),'MEMORY_UNFINISHED');assert.equal(state().remaining,1);assert.deepEqual(api.pending('w',['vow']),[])
 ok(run('last'));assert.equal(state().state,'awaiting');assert.equal(api.pending('a',['vow']).length,1)
 ok(run('end'));assert.deepEqual(api.pending('a',['vow']),[]);assert.equal(state().state,'fulfilled')
 no(run('stop'),'MEMORY_INACTIVE')
})
test('expiry preserves balance, waiver requires both parties, waived amount is not credited',()=>{
 const {e,start,state,run,cases}=setup();start();ok(run('first'));e.tick(10);assert.equal(state().state,'overdue')
 cases.stop.consent=['b'];no(run('stop'),'MEMORY_CONSENT')
 cases.stop.consent=['a','b'];ok(run('stop'))
 assert.equal(state().waived,1);assert.equal(state().credited,2);assert.equal(state().state,'waived')
 no(run('last'),'MEMORY_INACTIVE')
})
test('late delivery and explicit closure survive reopening',()=>{
 const {e,start,state,run}=setup();start();e.tick(20);ok(run('first'));assert.equal(state().state,'overdue')
 ok(run('last'));ok(run('end'))
 const s=setup(structuredClone(e.data));assert.deepEqual(s.state(),state());assert.equal(state().late,true);no(s.run('last'),'MEMORY_EXISTS')
})
test('rollback includes proof indexes, receipt and mirror. Stale and repeated operations',()=>{
 const {run,start,e,gate,rev,state}=setup();start();gate.mirror=false
 const before=JSON.stringify(e.data.tables),r=rev()
 no(run('first'),'MEMORY_MIRROR');assert.equal(JSON.stringify(e.data.tables),before)
 gate.mirror=true;ok(run('first','b',r,'submit'));assert.equal(run('first','b',r,'submit').status,'REPLAY')
 assert.throws(()=>run('last','b',r,'submit'),{code:'OPERATION_CONFLICT'})
 no(run('last','b',r),'MEMORY_STALE');assert.equal(state().credited,2)
})
test('independent event keys cannot reuse a source identity or invent witnesses',()=>{
 const {run,cases}=setup();ok(run('old'))
 cases.also={...cases.old,origin:'origin-old'};no(run('also'),'MEMORY_ORIGIN')
 cases.also={...cases.old,views:[{...view('a'),kind:'present'}]};no(run('also'),'MEMORY_WITNESS')
 cases.also={...cases.news,quote:cases.old.quote};no(run('also'),'MEMORY_LEARN')
})
test('private tables and stale bindings cannot supply character or model materials',()=>{
 const {e,run,start,api}=setup();start();ok(run('first'))
 for(const t of Object.keys(e.data.tables).filter(x=>x.startsWith('X_MEMORY_'))){
  const key=Object.keys(e.rows(t))[0];assert(key)
  assert(!modelTableAllowed(t,e.data.schema[t]));assert(!matrixRecordVisible(e.data,t,key,{audience:'author'}))
 }
 for(const field of ['world_ref','branch_ref','session_ref']){
  const scope=e.data.runtime.scope,old=scope[field];scope[field]='else'
  assert.throws(()=>api.recall('a',['vow']),{code:'MEMORY_SCOPE'})
  assert.throws(()=>run('last'),{code:'MEMORY_SCOPE'});scope[field]=old
 }
})
test('read-only diagnostics expose only fixed fields, counts and codes',async()=>{
 const {e,run,start}=setup();assert.equal(memoryDiagnostics(e.data).stage,'empty');assert.equal(memoryDiagnostics(null).stage,'error')
 start();ok(run('old'));ok(run('news'));ok(run('first'));const before=JSON.stringify(e.data)
 assert.deepEqual(await eventMemoryDataReader(e,async()=>({prior:1}))(),{prior:1,memory:{stage:'available',code:'MEMORY_SUMMARY',events:5,quotes:1,late:1,unresolved:1,fulfilled:0,waived:0}})
 assert.equal(JSON.stringify(e.data),before)
})
test('late discovery of an on-time receipt preserves both dates without inventing a late delivery',()=>{
 const {start,run,cases,state,e,time,api}=setup();start();cases.first.at=time()+2
 e.tick(5);ok(run('last'));e.tick(7);ok(run('first'))
 const x=api.inspect('editor','first');assert.equal(x.recordedAt-x.at,10)
 assert.equal(state().late,false);ok(run('end'));assert.equal(state().state,'fulfilled');assert.equal(state().late,false)
})
test('declared source ownership must match at capture and when viewing a quotation',()=>{
 const {e,api,run}=setup(),s=e.data.runtime.sources[source]
 s.world_ref='elsewhere';no(run('old'),'MEMORY_SOURCE')
 e.data.runtime.sources[source].world_ref='world';ok(run('old'))
 e.data.runtime.sources[source].session_ref='other'
 assert.equal(api.inspect('editor','old').original,null)
})

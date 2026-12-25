import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {bindDisclosure,disclosureDiagnostics,disclosureDataReader} from '../engine/knowledge-disclosure.mjs'
import {PRIVATE_EVIDENCE_TABLES,characterRecordVisible,characterFieldVisible} from '../engine/character-knowledge.mjs'
import {modelTableAllowed,modelFieldAllowed,matrixRecordVisible,matrixFieldVisible} from '../engine/prompt-boundary.mjs'

const secret='CANARY-PERSONAL',body='approved',old='yesterday'
const policy={initial:[{actor:'a',topic:'x',source:'new',forward:true},...['b','c'].map(actor=>({actor,topic:'x',source:'old',forward:false}))],
 routes:[{key:'one',mode:'quote',source:'new',from:'a',to:'b',channel:'desk',topic:'x',forward:true},
 {key:'two',mode:'quote',source:'new',from:'b',to:'c',channel:'inbox',topic:'x'},
 {key:'three',mode:'personal',source:'private',from:'d',to:'a',channel:'room',topic:'y',minutes:5}]}
const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code='DISCLOSURE_DENIED')=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code);assert(!JSON.stringify(r).includes(secret))}
function open(data,config={}){
 const e=new Runtime(data)
 if(!data){e.data.runtime.scope={world_ref:'w',session_ref:'s',branch_ref:'b'};e.data.runtime.calendar={hour:4,minute:30}}
 const gates={verified:true,current:true,reader:true,value:body,mirror:true}
 const cfg={id:'demo',policy,authorize:({actor,action})=>['audit','register'].includes(action)?actor==='host':gates.reader&&['a','b','c','d'].includes(actor),
  resolve:({source})=>({source,active:gates.current&&source!=='old',body:source==='new'?gates.value:source==='old'?old:secret}),
  verify:()=>gates.verified,mirror:()=>gates.mirror,...config}
 const api=bindDisclosure(e,cfg),rev=()=>e.data.runtime.revision
 const run=(actor,action,key,revision=rev(),op='step'+rev())=>api.execute(op,revision,actor,action,key)
 if(!data)ok(run('host','register'))
 const send=(actor,key)=>{ok(run(actor,'grant',key));ok(run(actor,'deliver',key))}
 return {api,e,gates,run,send,rev,cfg}
}
test('delivery, reading, doubt, verification and onward grant are independent',()=>{
 const {api,run,send,gates}=open()
 assert.deepEqual(api.recall('b','x'),{belief:old,memories:[],unread:0})
 no(run('b','grant','two'));send('a','one')
 assert.deepEqual(api.recall('b','x'),{belief:old,memories:[],unread:1})
 assert.deepEqual(api.outgoing('a','one','desk','b'),[body])
 for(const [actor,channel,to] of [['a','room','b'],['b','desk','b'],['a','desk','c']])assert.deepEqual(api.outgoing(actor,'one',channel,to),[])
 no(run('a','open','one'));no(run('b','accept','one'));ok(run('b','open','one'))
 assert.equal(api.recall('b','x').memories[0].body,body)
 ok(run('b','doubt','one'));no(run('b','grant','two'));gates.verified=false
 no(run('b','accept','one'),'DISCLOSURE_UNVERIFIED')
 assert.equal(api.recall('b','x').belief,old)
 gates.verified=true;ok(run('b','accept','one'));send('b','two')
 assert.equal(api.recall('b','x').belief,body);assert.equal(api.recall('c','x').belief,old)
 ok(run('c','decline','two'));no(run('c','open','two'))
 assert.deepEqual(api.recall('c','x'),{belief:old,memories:[],unread:0})
})
test('one private hearing, no exports, no knowledge transfer, retained after withdrawal',()=>{
 const {api,run,send,e}=open()
 send('d','three')
 assert.deepEqual(api.recall('a','y'),{belief:null,memories:[],unread:1})
 for(const c of ['room','inbox','forum'])assert.deepEqual(api.outgoing('d','three',c,'a'),[])
 no(run('b','open','three'));ok(run('a','open','three'));no(run('a','open','three'))
 no(run('a','grant','three'));no(run('a','accept','three'));ok(run('d','revoke','three'))
 no(run('d','grant','three'),'DISCLOSURE_USED')
 assert.equal(open(structuredClone(e.data)).api.recall('a','y').memories[0].body,secret)
 for(const v of [api.recall('b','y'),api.recall('a','x'),api.audit('host'),e.data.runtime.receipts,e.data.runtime.failures])assert(!JSON.stringify(v).includes(secret))
})
test('expiry is exclusive, including delivery just before expiry',()=>{
 for(const reason of ['time','revoke']){
  const {api,run,send,e}=open();send('d','three')
  if(reason==='time'){e.tick(4);assert.equal(api.recall('a','y').unread,1);e.tick(1)}
  else ok(run('d','revoke','three'))
  no(run('a','open','three'));assert.deepEqual(api.recall('a','y'),{belief:null,memories:[],unread:0})
 }
})
test('revocation upstream, withdrawn evidence and a changed excerpt all block pending handoff',()=>{
 for(const cause of ['grant','withdraw','edit']){
  const {api,run,send,gates}=open();send('a','one');ok(run('b','open','one'));ok(run('b','accept','one'));send('b','two')
  if(cause==='grant')ok(run('a','revoke','one'))
  else if(cause==='withdraw')gates.current=false
  else gates.value=secret
  assert.deepEqual(api.outgoing('b','two','inbox','c'),[]);no(run('c','open','two'))
  assert.equal(api.recall('b','x').belief,body);assert.equal(api.recall('c','x').belief,old)
 }
})
test('transaction rollback, revisions, duplicate operation, identity and branch',()=>{
 const {api,run,rev,e,send,gates,cfg}=open()
 const n=rev();ok(run('a','grant','one',n,'op'));assert.equal(run('a','grant','one',n,'op').status,'REPLAY')
 assert.throws(()=>run('a','deliver','one',n,'op'),{code:'OPERATION_CONFLICT'})
 no(run('a','deliver','one',n),'DISCLOSURE_STALE')
 ok(run('a','deliver','one'));ok(run('b','open','one'));gates.mirror=false
 const before=JSON.stringify(e.data.tables);no(run('b','accept','one'),'DISCLOSURE_MIRROR')
 assert.equal(JSON.stringify(e.data.tables),before)
 assert.throws(()=>api.audit('a'),{code:'DISCLOSURE_DENIED'})
 gates.reader=false;assert.throws(()=>api.recall('a','x'),{code:'DISCLOSURE_DENIED'})
 const other=bindDisclosure(e,{...cfg,policy:{...policy,routes:[]}})
 assert.throws(()=>other.audit('host'),{code:'DISCLOSURE_POLICY'})
 e.data.runtime.scope.branch_ref='other';assert.throws(()=>api.audit('host'),{code:'DISCLOSURE_SCOPE'})
 assert.throws(()=>send('d','three'),{code:'DISCLOSURE_SCOPE'})
})
test('another pending correction cannot silently supersede a newer belief',()=>{
 const extra={...policy.routes[0],key:'parallel'}
 const {api,run,send}=open(null,{policy:{...policy,routes:[...policy.routes,extra]}})
 for(const k of ['one','parallel']){send('a',k);ok(run('b','open',k))}
 ok(run('b','accept','parallel'));no(run('b','accept','one'),'DISCLOSURE_SUPERSEDED')
 assert.equal(api.recall('b','x').memories.length,2)
})
test('legacy raw records are excluded even when field metadata did not mark them private',()=>{
 for(const id of PRIVATE_EVIDENCE_TABLES){
  const field={key:'entry',type:'JSON'},schema={id,fields:[field]},r={values:{entry:secret}}
  const state={schema:{[id]:schema},tables:{[id]:{r}}}
  for(const audience of ['character','author']){
   const scope={subject_ref:'b',audience}
   for(const visible of [modelTableAllowed(id,schema),modelFieldAllowed(field,schema),matrixRecordVisible(state,id,'r',scope),
    matrixFieldVisible(field,r,scope,id,state,'r'),characterRecordVisible(state,id,'r',scope),characterFieldVisible(state,id,'r','entry',scope)])assert.equal(visible,false)
  }
 }
 assert(modelTableAllowed('X_QUEST_RULES',{}));assert(modelFieldAllowed({key:'public'},{id:'T_DYN_COGNITION'}))
})
test('diagnostic counts compose with other readers and disclose no private metadata',async()=>{
 assert.equal(disclosureDiagnostics({tables:{}}).stage,'empty')
 assert.equal(disclosureDiagnostics(null).stage,'error')
 const {e,send,run}=open();send('d','three');ok(run('a','open','three'))
 const before=JSON.stringify(e.data)
 const r=await disclosureDataReader(e,async()=>({prior:1}))()
 assert.deepEqual(r,{prior:1,disclosure:{stage:'available',code:'DISCLOSURE_SUMMARY',beliefs:3,grants:1,opened:1,accepted:0,revoked:0}})
 assert.equal(JSON.stringify(e.data),before)
})
test('a separately approved publication has its own fixed window, even after the first one closes',()=>{
 const start=open().e.clock().ordinal()
 const local={initial:policy.initial,routes:[{...policy.routes[0],until:start+1},{...policy.routes[1],independent:true,until:start+5}]}
 const {e,send,run,api}=open(null,{policy:local})
 send('a','one');ok(run('b','open','one'));e.tick(1);ok(run('b','accept','one'))
 send('b','two');assert.deepEqual(api.outgoing('b','two','inbox','c'),[body])
 e.tick(4);no(run('c','open','two'));assert.equal(api.recall('c','x').unread,0)
 const p=open(null,{policy:local});p.e.tick(1);no(p.run('a','grant','one'))
})
test('personal material cannot be registered as a quoted source even by a conflicting policy',()=>{
 const local={...policy,routes:[{...policy.routes[0],source:'private'},policy.routes[2]]}
 assert.throws(()=>open(null,{policy:local}),{code:'DISCLOSURE_POLICY'})
})
test('interrupted hearing consumes the grant and exposes only a trusted Unicode prefix',()=>{
 const local={...policy,routes:[{...policy.routes[2],stopAfter:2}]}
 const {api,run,send,e}=open(null,{policy:local,resolve:({source})=>({source,active:true,body:'🪶甲'+secret})})
 send('d','three');no(run('b','interrupt','three'));ok(run('d','interrupt','three'))
 no(run('a','open','three'));no(run('d','interrupt','three'))
 assert.deepEqual(api.recall('a','y').memories,[{channel:'room',body:'🪶甲',state:'interrupted'}])
 assert(!JSON.stringify(e.rows('X_DISCLOSURE_ROUTES')).includes(secret))
})

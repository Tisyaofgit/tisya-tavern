import test from 'node:test'
import assert from 'node:assert/strict'
import {bindStateTransitions,stateTransitionsDataReader} from '../engine/state-transitions.mjs'

const scope={world_ref:'world',session_ref:'chat',branch_ref:'main',archive:'private_item',scenario:'dry',instance:'ticket'}
const offer=(kind,patch={})=>({kind,sender:'private_sender',source:'source_'+kind,version:'v1',from:20,until:30,...patch})
const input=(...requests)=>({...scope,id:'batch',requests})
const event=input(offer('show'),offer('withdraw'))
const err={code:'STATE_TRANSITION_RULE'}
function fixture(modify=()=>{}){
 const frame={...scope,actor:'reader',purpose:'check',node:'desk',revision:1,now:20,epoch:'one'}
 const domain={key:'review',values:['open','closed']}
 const graph={domain:'review',start:'desk',nodes:[
  {id:'desk',value:'open',next:['shelf','stop']},{id:'shelf',value:'open',next:['desk']},{id:'stop',value:'closed',next:[],end:true}]}
 const when={all:[{flag:'consent'},{not:{flag:'revoked'}},{stat:'proof',min:2},{tag:'paper.same',min:3},{pole:'通透',min:60}]}
 const rules=[
  {key:'visit',from:'desk',to:'shelf',on:'show',level:2,when,priority:4,effects:['lend','mark']},
  {key:'back',from:'shelf',to:'desk',on:'return',level:2,when:{flag:'proof'},priority:4,effects:['mark']},
  {key:'stop',from:'desk',to:'stop',on:'withdraw',level:3,when:{flag:'own'},priority:9,effects:['close']}]
 const receipts=new Map(),seen=[],status={key:'review',value:'open',adopted:true}
 const facts={flags:{consent:true,revoked:false,own:true,proof:true},stat:{proof:2},tag:{'paper.same':3},pole:{通透:60}}
 const grant={revoked:false,allowed:true,clearance:3,projection:{get:()=>status},facts}
 const config={scope,domain,graph,events:['show','return','withdraw'],effects:['lend','mark','close'],rules,registry:{stats:['proof']},frame:()=>frame,
  access:q=>{seen.push(q);return {...q,...grant}},receipt:id=>receipts.get(id)??null}
 modify(config,{frame,receipts,grant,facts})
 return {config,frame,grant,facts,receipts,seen,status,...bindStateTransitions(config)}
}
test('only qualified offers compete, one effect group is returned, and the owner stays unchanged',()=>{
 const f=fixture(),before=structuredClone(f.frame)
 const a=f.preview(event),b=f.preview(input(...event.requests.toReversed()))
 assert.equal(a.status,'ready');assert.equal(a.count,2);assert.deepEqual(a,b)
 assert.deepEqual(a.plan.effects,['close']);assert.equal(a.plan.to,'stop')
 assert.deepEqual(f.frame,before);assert.equal(f.receipts.size,0)
 f.grant.clearance=2
 const c=f.preview(event);assert.deepEqual(c.plan.effects,['lend','mark']);assert.equal(c.count,1)
})
test('every scope component and source stamp must be current before ranking or accessing facts',()=>{
 for(const k of Object.keys(scope)){
  const f=fixture()
  assert.equal(f.preview({...event,[k]:'other'}).status,'invalid')
  f.frame[k]='other';assert.equal(f.preview(event).status,'stale');assert.equal(f.seen.length,0)
 }
 for(const k of [...Object.keys(scope),'sender','version','node','now','operation','purpose','epoch','revision','fingerprint','rule','actor']){
  const f=fixture();f.grant[k]='other';assert.equal(f.preview(event).status,'blocked',k)
 }
})
test('level, issuer, permission, owner adoption and terminal values cannot be inferred from an event',()=>{
 for(const patch of [{revoked:true},{allowed:false},{clearance:1},{sender:'somebody'},{projection:null}]){
  const f=fixture();Object.assign(f.grant,patch);assert.equal(f.preview(event).status,'blocked')
 }
 for(const patch of [{key:'different'},{value:'closed'},{adopted:false}]){
  const f=fixture();Object.assign(f.status,patch);assert.equal(f.preview(event).status,'blocked')
 }
 const f=fixture();f.frame.node='stop';assert.equal(f.preview(event).status,'blocked');assert.equal(f.seen.length,0)
})
test('same node and facts can be revisited only with valid evidence, including explicit false',()=>{
 const f=fixture(),x=input(offer('show'))
 for(const [group,k,low] of [['flags','revoked',true],['flags','consent',false],['stat','proof',1],['tag','paper.same',2],['pole','通透',59]]){
  const rec=f.facts[group],good=rec[k];delete rec[k];assert.equal(f.preview(x).status,'blocked')
  rec[k]=low;assert.equal(f.preview(x).status,'blocked')
  rec[k]=good;assert.equal(f.preview(x).status,'ready')
 }
 f.frame.node='shelf';assert.equal(f.preview(x).status,'blocked');assert.equal(f.preview(input(offer('return'))).plan.to,'desk')
})
test('an expired higher priority request cannot displace a live one, and availability is half-open',()=>{
 const f=fixture();f.frame.now=29
 assert.equal(f.preview(input(offer('withdraw',{until:29}),offer('show'))).plan.rule,'visit')
 f.frame.now=30;assert.equal(f.preview(event).status,'blocked')
 f.frame.now=19;assert.equal(f.preview(event).status,'blocked')
})
test('neither arrival order nor two partial grants can resolve a collision',()=>{
 const f=fixture(c=>{c.rules[2].priority=4})
 for(const x of [event,input(...event.requests.toReversed())])assert.deepEqual(f.preview(x),{status:'ambiguous',count:2})
 const x=input(offer('show',{source:'a'}),offer('show',{source:'b'}))
 assert.equal(f.preview(x).status,'ambiguous')
 const g=fixture((c,{grant})=>{c.access=q=>({...q,...grant,facts:{...grant.facts,flags:q.source==='a'?{consent:true}:{revoked:false}}})})
 assert.equal(g.preview(x).status,'blocked')
})
test('the owner receipt suppresses reordered retries after moving, and rejects different content under the same ID',()=>{
 const f=fixture(),p=f.preview(event).plan
 f.receipts.set(p.operation,{operation:p.operation,fingerprint:p.fingerprint})
 f.frame.node='stop';f.frame.revision++;f.seen.length=0
 assert.equal(f.preview(input(...event.requests.toReversed())).status,'replay')
 for(const patch of [{version:'new'},{sender:'other'},{until:35},{source:'new'}]){
  assert.equal(f.preview(input(offer('show',patch),offer('withdraw'))).status,'conflict')
 }
 assert.equal(f.seen.length,0)
})
test('unknown receipts and a changing frame never produce a plan',()=>{
 for(const read of [()=>undefined,()=>({}),()=>{throw Error('private')}]){
  assert.equal(fixture(c=>{c.receipt=read}).preview(event).status,'unavailable')
 }
 for(const k of ['revision','now','epoch','node','actor']){
  const f=fixture((c,{frame,grant})=>{c.access=q=>{frame[k]+='1';return {...q,...grant}}})
  assert.deepEqual(f.preview(event),{status:'stale',count:0})
 }
})
test('malformed, repeated, or injected offers are rejected before any permission checks',()=>{
 const f=fixture()
 for(const x of [null,input(),input(offer('show'),offer('show')),input(offer('show',{from:30})),input(offer('bad')),input(offer('show',{effects:['lend']})),{...event,priority:1}]){
  assert.equal(f.preview(x).status,'invalid')
 }
 assert.equal(f.seen.length,0)
})
test('only registered facts, effects, events and one-step edges compile',()=>{
 for(const patch of [{from:'stop'},{to:'desk'},{on:'absent'},{effects:['new']},{effects:['lend','lend']},{priority:-1},{priority:1.1},{key:'stop'},{when:{stat:'bad',min:0}},{apply:'execute'}]){
  assert.throws(()=>fixture(c=>Object.assign(c.rules[0],patch)),err)
 }
 assert.throws(()=>fixture(c=>{c.graph.nodes[0].next=['stop']}),err)
})
test('caller edits never change the compiled declarations and inspection reports contain counts only',async()=>{
 const f=fixture()
 f.config.rules[0].priority=99;f.preview(event).plan.effects.push('publish')
 assert.deepEqual(f.preview(event).plan.effects,['close'])
 const r=await stateTransitionsDataReader(()=>f.preview(event),()=>({keep:true}))()
 assert.deepEqual(r,{keep:true,stateTransitions:{stage:'available',code:'STATE_TRANSITION_READY',eligible:2}})
 assert.equal((await stateTransitionsDataReader(()=>null)()).stateTransitions.stage,'empty')
 for(const read of [()=>({status:'private'}),()=>{throw Error('private')}]){
  assert.deepEqual((await stateTransitionsDataReader(read)()).stateTransitions,{stage:'error',code:'STATE_TRANSITION_DIAGNOSTIC'})
 }
})

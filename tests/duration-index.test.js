import test from 'node:test'
import assert from 'node:assert/strict'
import {compileDuration,createDurationIndex} from '../engine/state-transitions.mjs'
import {precedence} from '../engine/timeline.mjs'

const scope={world:'local',history:'first',clock:'minute'}
const compile=(d={},clock=scope.clock)=>compileDuration({key:'interval',version:'1',clock,...d})
const fixed=compile({budget:6}),periodic=compile({every:3})
function entry(id,rule=fixed,binding={},now=0){
 const frame={binding:{...scope,subject:id,source:'start',generation:'one',...binding},
  value:null,now,current:()=>true,permit:()=>true,receipt:()=>null,
  facts:()=>{throw Error('not part of the index')}}
 const start=rule.preview(frame,{type:'start',ref:'open'})
 assert.equal(start.status,'ready')
 return {rule,frame:{...frame,value:start.value}}
}
function change({rule,frame},now,type,ref=type+now){
 const p=rule.preview({...frame,now},{type,ref})
 assert.equal(p.status,'ready')
 return {rule,frame:{...frame,value:p.value,now}}
}
function book(settings={}){
 const rows=new Map(),reads=[]
 const owner={revision:1,live:true,allowed:true}
 const input={...scope,current:()=>owner.live,permit:mode=>owner.allowed&&mode==='read',
  confirmed:n=>n===owner.revision,read:(id,at)=>{reads.push([id,at]);return rows.get(id)??null},...settings}
 const index=createDurationIndex(input)
 const restore=(ids=[...rows.keys()])=>index.restore({ids,revision:owner.revision})
 const accept=(ids,baseRevision=owner.revision-1)=>index.accept({ids,baseRevision,revision:owner.revision})
 return {owner,rows,reads,index,restore,accept,input}
}
const stale={code:'DURATION_STALE'},denied={code:'DURATION_DENIED'},conflict={code:'DURATION_CONFLICT'}

test('only verified revisions can expose or change the root; repeated peeks cannot advance a clock',()=>{
 const {index,owner,rows,reads,restore,accept}=book()
 assert.throws(()=>index.peek(90),stale)
 rows.set('a',entry('a',periodic))
 restore()
 assert.equal(index.peek(2),null)
 const first=index.peek(3)
 assert.equal(first.id,'a')
 assert.equal(first.wake.at,3)
 assert.deepEqual(index.peek(99),first)
 assert.equal(index.matches('a',first.wake.token,1),true)
 assert.throws(()=>{first.wake.at=22},TypeError)
 assert.throws(()=>index.peek(-1),{code:'DURATION_RANGE'})
 const proposed=change(rows.get('a'),3,'wake',first.wake.token)
 assert.throws(()=>index.accept({baseRevision:1,revision:2,ids:['a']}),stale)
 assert.deepEqual(index.peek(5),first)
 assert.deepEqual(reads,[['a',1]])
 rows.set('a',proposed)
 owner.revision=2
 assert.throws(()=>index.peek(90),stale)
 accept(['a','a'])
 assert.equal(index.peek(5),null)
 assert.equal(index.peek(6).wake.at,6)
 assert.equal(index.matches('a',first.wake.token),false)
 accept(['a'])
 assert.equal(index.report().accepted,1)
 assert.deepEqual(reads,[['a',1],['a',2]])
})

test('one world history and one time basis per index, including when the same record id is reused',()=>{
 for(const field of ['history','clock','world']){
  const other={...scope,[field]:'other'}
  const primary=book(),parallel=book(other)
  const item=entry('x',compile({every:3},other.clock),other)
  primary.rows.set('x',item)
  assert.throws(()=>primary.restore(),{code:'DURATION_BINDING'})
  parallel.rows.set('x',item)
  parallel.restore()
  primary.rows.set('x',entry('x',periodic))
  primary.restore()
  assert.notEqual(primary.index.peek(3).wake.key,parallel.index.peek(3).wake.key)
  assert.equal(primary.index.matches('x',parallel.index.peek(3).wake.token),false)
 }
})

test('same-tick expiries precede refresh in deterministic LIFE order, even on cold rebuild',()=>{
 const {index,rows,owner,restore,accept}=book()
 rows.set('period',entry('period',periodic))
 rows.set('two',entry('two',fixed,{until:3}))
 rows.set('one',entry('one',fixed,{until:3}))
 const order=Array.from(rows,([id,{rule,frame}])=>({id,wake:rule.resolve(frame).wake}))
  .sort((a,b)=>precedence(a.wake,b.wake))
 assert.equal(order.at(-1).id,'period')
 restore()
 for(const expected of order){
  assert.deepEqual(index.peek(200),expected)
  restore([...rows.keys()].reverse())
  assert.deepEqual(index.peek(3),expected)
  rows.set(expected.id,change(rows.get(expected.id),3,'wake',expected.wake.token))
  owner.revision++
  accept([expected.id])
 }
 assert.equal(index.peek(5),null)
 assert.equal(index.peek(6).id,'period')
 assert.equal(index.report().scheduled,1)
})

test('pauses, explicit removal, a merged receipt and rollback derive all timing from saved values',()=>{
 const {index,rows,owner,restore,accept}=book()
 const a=entry('a'),b=entry('b',fixed,{until:9})
 rows.set('a',a);rows.set('b',b)
 restore()
 const first=index.peek(6)
 rows.set('a',change(a,1,'pause'));rows.set('b',change(b,2,'pause'))
 owner.revision=4
 assert.throws(()=>accept(['a','b'],2),stale)
 accept(['a','b'],1)
 assert.equal(index.peek(8),null)
 assert.equal(index.peek(9).id,'b')
 rows.delete('b')
 owner.revision++
 accept(['b'])
 assert.equal(index.peek(100),null)
 rows.set('a',change(rows.get('a'),4,'resume'))
 owner.revision++
 accept(['a'])
 assert.equal(index.peek(9).wake.at,9)
 assert.equal(index.matches(first.id,first.wake.token),false)
 rows.set('a',a)
 owner.revision++
 accept(['a'])
 // Reverting the original fact restores its boundary but not its old ticket.
 assert.equal(index.matches(first.id,first.wake.token,1),false)
 assert.equal(index.matches(first.id,first.wake.token,owner.revision),true)
 rows.clear()
 owner.revision=1
 restore()
 assert.equal(index.peek(100),null)
 rows.set('a',a)
 restore()
 assert.deepEqual(index.peek(6),first)
})

test('confirmation drift or a failed late row cannot partially install a replacement',()=>{
 const {index,rows,owner,restore,accept}=book()
 const a=entry('a'),b=entry('b',periodic)
 rows.set('a',a);rows.set('b',b)
 restore()
 const before=index.peek(9)
 rows.delete('b')
 rows.set('a',entry('a',periodic,{generation:'new'}))
 rows.set('c',{...b,frame:{...b.frame,permit:()=>false}})
 owner.revision=2
 assert.throws(()=>accept(['b','a','c']),denied)
 assert.equal(index.report().scheduled,2)
 assert.equal(index.report().cancelled,0)
 owner.revision=1
 assert.deepEqual(index.peek(9),before)
 owner.revision=2
 rows.set('c',{...b,frame:{...b.frame,permit:()=>{owner.revision=3;return true}}})
 assert.throws(()=>accept(['b','a','c']),stale)
 owner.revision=1
 assert.deepEqual(index.peek(9),before)
 rows.set('c',b)
 owner.revision=2
 accept(['b','a','c'])
 assert.equal(index.matches('b',before.wake.token),false)
 assert.equal(index.report().scheduled,2)
})

test('duplicate active slots fail atomically. Exchanging two bindings is a single valid batch',()=>{
 const {index,owner,rows,restore,accept}=book()
 const a=entry('a'),b=entry('b',periodic)
 rows.set('a',a);rows.set('b',b)
 restore()
 const first=index.peek(3)
 rows.set('a',b)
 owner.revision++
 assert.throws(()=>accept(['a']),conflict)
 assert.throws(()=>accept(['a','b']),conflict)
 assert.throws(()=>restore(),conflict)
 assert.equal(index.report().scheduled,2)
 rows.set('b',a)
 accept(['a','b'])
 assert.equal(index.peek(3).id,'a')
 assert.deepEqual(index.peek(3).wake,first.wake)
 assert.equal(index.matches('b',first.wake.token),false)
})

test('an inserted earlier boundary supersedes an outstanding token without cancelling its later source',()=>{
 const {index,rows,restore,owner,accept}=book()
 rows.set('a',entry('a'))
 restore()
 const original=index.peek(8)
 rows.set('b',entry('b',periodic))
 owner.revision++
 accept(['b'])
 assert.equal(index.matches('a',original.wake.token),false)
 assert.equal(index.report().cancelled,0)
 rows.delete('b')
 owner.revision++
 accept(['b'])
 assert.deepEqual(index.peek(8),original)
})

test('unavailable, revoked and stale owners cannot return private state, diagnostics expose counts alone',()=>{
 const {index,owner,rows,reads,restore}=book()
 rows.set('CANARY',entry('CANARY'))
 owner.allowed=false
 assert.throws(()=>restore(),denied)
 assert.deepEqual(reads,[])
 owner.allowed=true
 restore()
 owner.allowed=false
 assert.throws(()=>index.peek(99),denied)
 owner.live=false
 assert.throws(()=>index.peek(99),stale)
 owner.live=owner.allowed=true
 assert.throws(()=>restore(),stale)
 assert.equal(index.report().disposed,true)
 assert.equal(index.report().scheduled,0)
 assert.doesNotMatch(JSON.stringify(index.report()),/CANARY|token|subject|binding|wake/)
 const fails=book({read:()=>{throw Error('CANARY')}})
 assert.throws(()=>fails.restore(['x']),{code:'DURATION_SOURCE',message:'DURATION_SOURCE'})
 const reentrant=book({read:()=>reentrant.index.peek(7)})
 assert.throws(()=>reentrant.restore(['x']),{code:'DURATION_BUSY'})
 const missing=book({read:()=>undefined})
 assert.throws(()=>missing.restore(['x']),{code:'DURATION_SOURCE'})
})

test('one edit among a thousand live slots projects one row and reschedules one wake',()=>{
 const {index,reads,rows,owner,restore,accept}=book()
 for(let i=0;i<1000;i++)rows.set('r'+i,entry('r'+i,fixed,{},i))
 restore()
 assert.equal(index.report().scheduled,1000)
 assert.equal(index.report().sourceReads,1000)
 assert.equal(index.peek(6).id,'r0')
 const before=index.report()
 rows.set('r0',entry('r0',fixed,{generation:'two'},50))
 owner.revision++
 accept(['r0','r0'])
 assert.equal(index.peek(8).id,'r1')
 const after=index.report()
 assert.equal(after.sourceReads-before.sourceReads,1)
 assert.equal(after.scheduledChanges-before.scheduledChanges,1)
 assert.equal(after.cancelled-before.cancelled,1)
 assert.equal(after.scheduled,1000)
 owner.revision++
 accept([])
 assert.equal(reads.length,1001)
 owner.revision++
 accept(['r1'])
 assert.equal(index.report().scheduledChanges,after.scheduledChanges)
 assert.equal(index.report().cancelled,after.cancelled)
})

test('history rebinding reads a verified prefix without spending elapsed time or replaying an action',()=>{
 const parent=entry('a',periodic,{until:13})
 const paused=change(parent,2,'pause')
 const resumed=change(paused,5,'resume')
 const ended=change(paused,6,'cancel')
 for(const {frame,rule} of [parent,paused,resumed,ended]){
  const before=structuredClone(frame.value)
  const source={...frame,now:frame.now+1,permit:mode=>mode==='read',
   receipt:()=>{throw Error('no receipt lookup')},facts:()=>{throw Error('no facts lookup')}}
  const value=rule.rebind(source,'child')
  assert.deepEqual({...value,binding:before.binding},before)
  assert.notEqual(value.binding,before.binding)
  assert.deepEqual(frame.value,before)
  assert.equal(Object.isFrozen(value),true)
  const child={...frame,value,now:source.now,binding:{...source.binding,history:'child'}}
  const old=rule.resolve(source),next=rule.resolve(child)
  assert.equal(next.status,old.status)
  assert.equal(next.elapsed,old.elapsed)
  if(old.wake){
   assert.equal(next.wake.at,old.wake.at)
   assert.notEqual(next.wake.key,old.wake.key)
   assert.notEqual(next.wake.token,old.wake.token)
   const due={...child,now:next.wake.at}
   assert.equal(rule.preview(due,{type:'wake',ref:old.wake.token}).status,'stale')
   assert.equal(rule.preview(due,{type:'wake',ref:next.wake.token}).status,'ready')
  }else assert.equal(next.wake,null)
  const restored=book({history:'child'})
  restored.rows.set('a',{rule,frame:child})
  restored.restore()
  assert.deepEqual(restored.index.peek(13)?.wake??null,next.wake)
 }
 assert.equal(periodic.rebind({...parent.frame,value:null},'child'),null)
})

test('branching cannot legitimize malformed values, a stale generation or revoked parent access',()=>{
 const {frame,rule}=change(entry('a',fixed),3,'pause')
 const mismatch={code:'DURATION_BINDING'}
 for(const history of ['',scope.history,null,' other '])assert.throws(()=>rule.rebind(frame,history),mismatch)
 for(const binding of [{generation:'next'},{subject:'b'},{history:'wrong'},{until:8}]){
  assert.throws(()=>rule.rebind({...frame,binding:{...frame.binding,...binding}},'child'),mismatch)
 }
 assert.throws(()=>rule.rebind({...frame,value:{...frame.value,elapsed:5}},'child'),mismatch)
 assert.throws(()=>rule.rebind({...frame,now:2},'child'),{code:'DURATION_ORDER'})
 assert.throws(()=>rule.rebind({...frame,current:()=>false},'child'),denied)
 assert.throws(()=>rule.rebind({...frame,permit:mode=>mode==='plan'},'child'),denied)
 let granted=true
 assert.throws(()=>rule.rebind({...frame,current:()=>granted,permit:()=>{granted=false;return true}},'child'),denied)
 assert.throws(()=>periodic.rebind(frame,'child'),mismatch)
})

test('rule identity is fixed for equivalent definitions and distinct for semantics affecting this rule',()=>{
 assert.equal(typeof periodic.identity,'string')
 assert.equal(compile({every:3}).identity,periodic.identity)
 assert.notEqual(periodic.identity,fixed.identity)
 assert.throws(()=>{periodic.identity='changed'},TypeError)
 const d={key:'test',version:'1',clock:'day',while:{not:{flag:'closed'}},onLoss:'end'}
 const strict=compileDuration(d)
 assert.equal(strict.identity,compileDuration(d,{flagModes:{closed:'evidence',extra:'switch'}}).identity)
 assert.notEqual(strict.identity,compileDuration(d,{flagModes:{closed:'switch'}}).identity)
})

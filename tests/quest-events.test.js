import test from 'node:test'
import assert from 'node:assert/strict'
import {Runtime} from '../engine/runtime.mjs'
import {compileAssemblies} from '../engine/object-assemblies.mjs'
import {compileQuestEvent,questEventDiagnostics} from '../engine/quest-events.mjs'

const ok=r=>{assert.equal(r.status,'COMMITTED',JSON.stringify(r.error));return r.result}
const no=(r,code)=>{assert.equal(r.status,'FAILED');assert.equal(r.error.code,code)}
const proof='PRIVATE-PROOF'
const pass={attempt:1,seen:true,met:true},submit={attempt:1}
const objects=compileAssemblies({id:'kit',inventory:{slots:['box'],types:[{id:'tool',name:'tool',capacity:1,keep:true,minutes:2,
 unit:'unit',grade:80,dose:1,tags:['demo.tool']}],seeds:[{id:'tool',type:'tool',owner:'ada',source:'lot'}]}})
function setup({state,alter={},authorize=()=>true,credit=true}={}){
 const e=new Runtime(state),rev=()=>e.data.runtime.revision,now=()=>e.clock().ordinal()
 if(!state){
  e.data.runtime.scope={world_ref:'town',session_ref:'demo',branch_ref:'draft'}
  e.data.runtime.calendar={hour:5,minute:50}
  e.registerTable('X_QUEST_RULES','actor_ref status repeatable:b requirements:j rewards:j times_completed:i'.split(' ').map(s=>{
   const [key,t]=s.split(':');return {key,type:({j:'JSON',i:'INTEGER',b:'BOOLEAN'})[t]??'TEXT'}
  }))
  e.registerTable('ACCOUNT',['points','reputation'].map(key=>({key,type:'INTEGER'})))
  e.newRecord('ACCOUNT',{points:0,reputation:0},'ada')
 }
 const physical=objects.bind(e,{authorize:()=>true})
 if(!state)ok(physical.execute('init',rev(),{action:'register',approve:objects.preview.signature}))
 const item=physical.initialRef('tool'),read=()=>physical.read(item)
 const c={id:'assignment',owner:'ada',issuer:'PRIVATE-ISSUER',reviewer:'clerk',place:'room',until:state?Object.values(e.rows('X_EVENT_QUESTS'))[0].values.state.until:now()+10,
  reviewMinutes:1,onExpiry:'late',paths:[{id:'use',minutes:2,item,units:1,reputation:2,points:4},{id:'alt',minutes:3,reputation:1,points:1,next:'again'}],
  witnesses:[{actor:'a',required:false},{actor:'b',required:true}],...alter}
 const cfg=compileQuestEvent(c)
 const q=cfg.bind(e,{authorize,physical,credit:x=>{e.delta('ACCOUNT#'+x.owner+'.'+x.kind,x.amount);return credit}})
 const send=(action,actor='ada',opt={},revision=rev(),op='cmd'+revision)=>q.execute(op,revision,actor,{action,proof,...opt})
 const act=(...args)=>ok(send(...args))
 if(!state)ok(e.transaction('offer',{},()=>q.offer('ada',proof)))
 const begin=(path='use')=>{act('accept');act('attempt','ada',{path})}
 const tick=n=>ok(e.transaction('time'+rev(),{n},()=>e.tick(n)))
 return {e,q,rev,send,act,c,begin,tick,now,read,physical,item,account:()=>e.rows('ACCOUNT').ada.values}
}

test('managed offer blocks direct acceptance/submission and preserves unbound actions',()=>{
 const {q,e,send,act}=setup()
 const raw=(action,quest=q.id)=>e.operators[action]({action,quest,actor:'ada',managed:true})
 assert.throws(()=>raw('QUEST_ACCEPT'),{code:'EVENT_MANAGED'})
 no(send('accept','visitor'),'EVENT_OWNER');act('accept')
 assert.throws(()=>raw('QUEST_SUBMIT'),{code:'EVENT_MANAGED'})
 e.newRecord('X_QUEST_RULES',{status:'open',repeatable:false,requirements:{},rewards:[]},'unbound')
 ok(e.transaction('regular',{},()=>{raw('QUEST_ACCEPT','unbound');raw('QUEST_SUBMIT','unbound')}))
 assert.equal(e.rows('X_QUEST_RULES').unbound.values.times_completed,1)
})
test('physical use linked once, role checks, review and two distinct awards',()=>{
 const {q,begin,send,act,rev,read,account,now,e}=setup()
 const start=now();begin()
 assert.equal(now()-start,2);assert.equal(q.trace(1).use.after,0)
 act('witness','a',pass);no(send('submit','clerk',submit),'EVENT_EVIDENCE')
 no(send('witness','ada',pass),'EVENT_WITNESS');act('witness','b',pass)
 no(send('submit','outsider',submit),'EVENT_REVIEWER')
 const n=rev();act('submit','clerk',submit)
 assert.equal(send('submit','clerk',submit,n).status,'REPLAY')
 assert.throws(()=>send('submit','clerk',{...submit,proof:'different'},n),{code:'OPERATION_CONFLICT'})
 no(send('submit','clerk',submit),'EVENT_CLOSED')
 assert.equal(account().reputation,2);assert.equal(account().points,0)
 assert.equal(e.rows('X_QUEST_RULES')[q.id].values.times_completed,1)
 no(send('claim','visitor'),'EVENT_OWNER');act('claim');no(send('claim'),'EVENT_CLAIM')
 assert.equal(account().points,4);assert.equal(now()-start,3);assert.equal(read().remaining,0)
})
test('attempt replacement invalidates old evidence, failed use costs remain, next node pays nothing',()=>{
 const {q,begin,act,send,read,account}=setup()
 begin();act('witness','b',{...pass,met:false});no(send('submit','clerk',submit),'EVENT_FAILED')
 no(send('attempt','ada',{path:'use',replace:1}),'INVENTORY_EMPTY')
 no(send('attempt','ada',{path:'alt'}),'EVENT_REPLACE')
 act('attempt','ada',{path:'alt',replace:1})
 no(send('witness','b',pass),'EVENT_ATTEMPT');assert(q.trace(1).failed)
 act('witness','b',{...pass,attempt:2});act('submit','clerk',{attempt:2});act('follow')
 no(send('follow'),'EVENT_FOLLOW');assert.equal(read().remaining,0);assert.equal(account().reputation,1);assert.equal(account().points,0)
})
test('withdrawn evidence is final for one attempt only',()=>{
 const {q,begin,act,send}=setup();begin();act('witness','b',pass)
 act('retract','b',submit);no(send('submit','clerk',submit),'EVENT_FAILED')
 no(send('witness','b',pass),'EVENT_FAILED');assert(q.trace(1).observations[0].retracted)
})
test('deadline strict through review, jumps preserve unanswered vs missed outcomes',()=>{
 for(const reason of ['unanswered','untried','missed','unsubmitted']){
  const {q,act,send,tick,account}=setup()
  if(reason!=='unanswered')act('accept')
  if(['missed','unsubmitted'].includes(reason)){
   act('attempt','ada',{path:'use'});act('witness','b',{...pass,seen:reason!=='missed'});tick(7)
   if(reason==='unsubmitted')no(send('submit','clerk',submit),'EVENT_WINDOW')
  }
  tick(reason==='unanswered'?10:120)
  const x=q.read();assert.equal(x.reason,reason);assert.equal(x.closed,x.until)
  no(send('claim'),'EVENT_CLAIM');act('follow');assert.equal(account().reputation,0)
 }
})
test('decline, withdrawal and settlement stay closed as clocks advance',()=>{
 for(const action of ['refused','withdrawn','completed']){
  const {q,begin,act,tick,send}=setup()
  if(action!=='refused')begin()
  if(action==='completed'){act('witness','b',pass);act('submit','clerk',submit)}else act('decline')
  const before=q.read();tick(21);assert.deepEqual(q.read(),before)
  no(send('accept'),'EVENT_CLOSED')
 }
})
test('last effect or final authorization failure rolls back time, account and completion',()=>{
 for(const opts of [{credit:false},{authorize:x=>!x.final}]){
  const {q,e,act,send,begin,account,now,rev}=setup(opts)
  begin();act('witness','b',pass)
  const before=[now(),rev(),JSON.stringify(e.data.tables)]
  no(send('submit','clerk',submit),opts.authorize?'EVENT_DENIED':'EVENT_CREDIT')
  assert.deepEqual([now(),rev(),JSON.stringify(e.data.tables)],before)
  assert.equal(q.read().status,'active');assert.equal(account().reputation,0)
 }
})
test('item costs and event clock must agree, no partial use or off-transaction calls',()=>{
 const {item}=setup()
 const {physical,e,act,send,now,read,q}=setup({alter:{paths:[{id:'use',minutes:3,item,units:1,reputation:0,points:0}]}})
 assert.throws(()=>physical.useForEvent(e,item,'ada',proof),{code:'OBJECT_OPERATION'})
 act('accept');const start=now()
 no(send('attempt','ada',{path:'use'}),'EVENT_COST')
 assert.equal(now(),start);assert.equal(read().remaining,1);assert.equal(q.read().count,0)
})
test('restore, isolation, definition drift, stale revisions and command shape',()=>{
 const {begin,e,send,c,q}=setup();begin()
 no(send('claim','ada',{},0),'EVENT_STALE')
 no(send('witness','b',{...pass,points:99}),'EVENT_FIELDS')
 const state=structuredClone(e.data)
 assert.deepEqual(setup({state}).q.trace(1),q.trace(1))
 assert.throws(()=>setup({state,alter:{reviewMinutes:3}}),{code:'EVENT_VERSION'})
 assert.throws(()=>compileQuestEvent({...c,paths:[...c.paths,c.paths[0]]}),{code:'EVENT_CONFIG'})
 e.data.runtime.scope.branch_ref='other';assert.throws(q.read,{code:'EVENT_SCOPE'})
})
test('read-only report contains only fixed codes and counts',async()=>{
 const {q,begin,e}=setup();begin()
 const before=JSON.stringify(e.data),r=await q.readData()
 assert(!JSON.stringify(r).includes('PRIVATE'));assert(!JSON.stringify(r).includes(q.id))
 assert.equal(r.questEvents.attempts,1);assert.equal(before,JSON.stringify(e.data))
 assert.equal(questEventDiagnostics({tables:{}}).stage,'empty')
 assert.equal(questEventDiagnostics(null).stage,'error')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {createInfluenceReader} from '../engine/influence-projection.mjs'
import {createDefinitionSlot} from '../engine/lifecycle.mjs'
import {safeDataInspection,collectInspectionReport} from '../inspection-report.js'
import {createMatrixHost} from '../engine/host.mjs'
import {fixture} from './fixtures/turn-review-host.js'

const scope={world_ref:'world',session_ref:'session',branch_ref:'main'}
const frame=()=>({...scope,actor:'PRIVATE_VIEWER',purpose:'preview',epoch:'epoch'})
const stage=(key,op,version=1)=>({key,op,version})
const bonus=stage('plus','add'),rate=stage('rate','multiply')
const config=(...steps)=>({rules:[{key:'capacity',steps:steps.length?steps:[bonus,rate]}]})
const target=(id='actor',unit='kg',base=10,groups=[])=>({id,rule:'capacity',unit,base,groups})
const source=(id,amount,targets=['actor'],unit='kg',step='plus')=>({id,step,rule:'capacity',amount,targets,unit})
const factor=(id='double',targets=['actor'])=>source(id,2,targets,'1','rate')
const inGroup=(id,group,amount,unit='kg')=>({...source(id,amount,[],unit),groups:[group]})
const pair=()=>({targets:[target()],sources:[source('A',5),factor()]})
const empty=()=>({targets:[],sources:[]})
const values=async(view,...keys)=>(await view.read(keys)).rows.map(row=>row.value)
function fixtureView(rows=pair()){
 const f={owner:'owner',revision:0,rows,frame:frame(),world:{...scope},grants:true}
 const reader=createInfluenceReader(async select=>{
  if(f.before)await f.before()
  const plan=select({state:{runtime:{scope:f.world}},revision:f.revision})
  if(f.after)await f.after()
  return plan
 },()=>f.owner)
 const view=reader.open({frame:()=>f.frame,permit:()=>f.grants,project:(_,previous)=>{
  if(f.error)throw f.error
  if(previous===null||f.full)return f.rows
  return {fromRevision:previous,...previous===f.revision?empty():f.delta}
 }})
 function update(delta){f.delta={...empty(),...delta};f.revision++}
 return Object.assign(f,{reader,view,update,stats:reader.report})
}

test('the same ordered rule binds to a person and a workshop, with independent field units',async()=>{
 const rows={targets:[target(),target('work','items/hour')],sources:[
  factor('B',['actor','work']),source('A',5),source('C',5,['work'],'items/hour')]}
 const saved=structuredClone(rows),f=fixtureView(rows)
 assert.deepEqual(await f.view.reload(config(),0),{generation:1,revision:0})
 assert.deepEqual(await values(f.view,'actor','work','actor'),[30,30])
 assert.deepEqual(rows,saved)
 assert.equal(f.stats().evaluated,0)
 f.update({targets:[target('actor','kg',13)]})
 assert.deepEqual(await values(f.view,'actor','work'),[36,30])
 assert.equal(f.stats().evaluated,1)
 f.update({removedSources:['A']})
 assert.deepEqual(await values(f.view,'actor','work'),[26,30])
 f.update({removedSources:['B']})
 assert.deepEqual(await values(f.view,'actor','work'),[13,15])
})

test('direct, overlapping and changing group membership only count a source once',async()=>{
 const a=target('actor','kg',10,['a','b']),b=target('b','kg',8,['b'])
 const plus={...source('A',5),groups:['a','b','a']}
 const f=fixtureView({targets:[a,b],sources:[plus,plus]})
 await f.view.reload(config(),0)
 assert.deepEqual(await values(f.view,'actor','b'),[15,13])
 f.update({sources:[inGroup('A','c',5)]})
 assert.deepEqual(await values(f.view,'actor','b'),[10,8])
 f.update({targets:[{...b,groups:['c']}]})
 assert.deepEqual(await values(f.view,'actor','b'),[10,13])
 f.update({targets:[b],removedTargets:['actor']})
 assert.deepEqual(await values(f.view,'actor','b'),[8])
 f.update({targets:[target('new','kg',0,['c'])]})
 assert.deepEqual(await values(f.view,'new'),[5])
})

test('equal numeric output still unlinks the earlier source',async()=>{
 const f=fixtureView()
 await f.view.reload(config(),0)
 f.update({removedSources:['A'],sources:[source('C',5)]})
 assert.deepEqual(await values(f.view,'actor'),[30])
 assert.equal(f.stats().changed,0)
 f.update({removedSources:['A']})
 assert.deepEqual(await values(f.view,'actor'),[30])
 assert.equal(f.stats().evaluated,0)
 f.update({removedSources:['C']})
 assert.deepEqual(await values(f.view,'actor'),[20])
})

test('invalid deltas leave both reverse indexes and prior revision intact',async()=>{
 const f=fixtureView()
 await f.view.reload(config(),0)
 f.update({removedSources:['A'],sources:[source('B',1,['actor'],'kg'),source('C',1,['actor'],'km')]})
 await assert.rejects(f.view.read(['actor']),{code:'INFLUENCE_UNIT'})
 f.delta={fromRevision:0,targets:[],sources:[source('A',6)]}
 assert.deepEqual(await values(f.view,'actor'),[32])
 f.update({fromRevision:0})
 await assert.rejects(f.view.read(['actor']),{code:'INFLUENCE_REVISION'})
 f.full=true
 assert.deepEqual(await values(f.view,'actor'),[30])
})

test('recomposition and a missing operator are both handled without restarting the view',async()=>{
 const rows=pair(),f=fixtureView(rows)
 await f.view.reload(config(),0)
 const reverse=config(rate,bonus)
 await f.view.reload(reverse,1)
 reverse.rules[0].steps.reverse()
 assert.deepEqual(await values(f.view,'actor'),[25])
 await assert.rejects(f.view.reload(config(stage('plus','missing'),rate),2),{code:'INFLUENCE_OPERATOR'})
 await assert.rejects(f.view.reload(config(rate),2),{code:'INFLUENCE_STEP'})
 await assert.rejects(f.view.reload(config(),1),{code:'DEFINITION_STALE'})
 assert.deepEqual(await values(f.view,'actor'),[25])
 assert.equal(f.stats().generation,2)
 rows.sources.push(source('limit',23,['actor'],'kg','limit'))
 await f.view.reload(config(bonus,rate,stage('limit','min')),2)
 assert.deepEqual(await values(f.view,'actor'),[23])
})

test('only the host extends operations and rules pin the precise implementation version',async()=>{
 const {view}=fixtureView()
 const op={key:'gap',version:2,dimension:'field',apply:(a,b)=>Math.abs(a-b)}
 const custom=config(stage('plus','gap',2),rate)
 await view.reload(custom,0,[op])
 op.apply=()=>0
 assert.deepEqual(await values(view,'actor'),[10])
 await assert.rejects(view.reload(custom,1,[{...op,version:3}]),{code:'INFLUENCE_OPERATOR'})
 await assert.rejects(view.reload(custom,1,[{...op,key:'multiply'}]),{code:'INFLUENCE_OPERATOR'})
 await assert.rejects(view.reload(custom,1,[op,op]),{code:'INFLUENCE_OPERATOR'})
 await assert.rejects(view.reload(custom,1,[{...op,apply:'PRIVATE_CODE'}]),{code:'INFLUENCE_OPERATOR'})
 await assert.rejects(view.reload(config({...rate,apply:()=>0},bonus),1),{code:'FACTOR_SHAPE'})
 for(const value of [Infinity,NaN,'1',false,null,Number.MAX_SAFE_INTEGER]){
  await assert.rejects(view.reload(custom,1,[{...op,apply:()=>value}]),{code:'INFLUENCE_NUMBER'})
 }
 assert.deepEqual(await values(view,'actor'),[10])
 await assert.rejects(view.reload({...custom,operators:[op]},1),{code:'INFLUENCE_RULE'})
 await assert.rejects(view.reload(custom,1,[]),{code:'INFLUENCE_OPERATOR'})
 await view.reload(custom,1)
 assert.deepEqual(await values(view,'actor'),[10])
 await view.reload(config(),2,[])
 assert.deepEqual(await values(view,'actor'),[30])
 await assert.rejects(view.reload(custom,3),{code:'INFLUENCE_OPERATOR'})
})

test('two conflicting rows cannot hide under one source identity, unrelated rows keep their own identities',async()=>{
 const f=fixtureView({targets:[target()],sources:[source('A',5),source('B',5)]})
 await f.view.reload(config(),0)
 assert.deepEqual(await values(f.view,'actor'),[20])
 f.update({sources:[source('A',4),source('A',3)]})
 await assert.rejects(f.view.read(['actor']),{code:'INFLUENCE_CONFLICT'})
 f.delta={...empty(),removedSources:['A'],sources:[source('A',2)]}
 await assert.rejects(f.view.read(['actor']),{code:'INFLUENCE_CONFLICT'})
 f.delta={...empty(),sources:[source('A',5)]}
 assert.deepEqual(await values(f.view,'actor'),[20])
})

test('a one-field update among 10,000 touches only that field',async()=>{
 const targets=Array.from({length:10000},(_,i)=>target('field'+i,'kg',10,['all']))
 const f=fixtureView({targets,sources:[inGroup('a','all',1)]})
 await f.view.reload(config(),0)
 assert.equal(f.stats().evaluated,10000)
 f.update({targets:[{...targets[701],base:8}]})
 assert.deepEqual(await values(f.view,'field0','field701'),[11,9])
 assert.equal(f.stats().evaluated,1)
 f.update({sources:[source('local',1,['field701'])]})
 assert.deepEqual(await values(f.view,'field701'),[10])
 assert.equal(f.stats().evaluated,1)
})

test('readers reject absent, stale or wrong-world evidence and never upgrade a rejected read',async()=>{
 const f=fixtureView()
 await assert.rejects(f.view.read([]),{code:'INFLUENCE_UNBOUND'})
 f.world.branch_ref='another'
 await assert.rejects(f.view.reload(config(),0),{code:'INFLUENCE_SCOPE'})
 f.world={...scope}
 await f.view.reload(config(),0)
 f.grants=false
 assert.deepEqual(await values(f.view,'actor'),[])
 f.grants=true
 f.frame.epoch='revoked'
 await assert.rejects(f.view.read(['actor']),{code:'DEFINITION_STALE'})
 f.owner='other'
 assert.equal(f.stats().stage,'empty')
})

test('a later candidate cannot be overwritten by an earlier, slower preflight',async()=>{
 const f=fixtureView()
 await f.view.reload(config(),0)
 const waiting=Promise.withResolvers()
 f.after=()=>waiting.promise
 const slow=f.view.reload(config(),1)
 f.after=null
 await f.view.reload(config(rate,bonus),1)
 waiting.resolve()
 await assert.rejects(slow,{code:'DEFINITION_STALE'})
 assert.deepEqual(await values(f.view,'actor'),[25])
 assert.equal(f.stats().generation,2)
})

test('a late read after reload, close or a chat switch is never delivered',async()=>{
 for(const kind of ['reload','close','switch','leave']){
  const f=fixtureView(),waiting=Promise.withResolvers()
  await f.view.reload(config(),0)
  f.after=()=>waiting.promise
  const read=f.view.read(['actor'])
  f.after=null
  if(kind==='reload')await f.view.reload(config(rate,bonus),1)
  if(kind==='close')f.view.close()
  if(kind==='switch')f.owner='another'
  if(kind==='leave')f.reader.clear()
  waiting.resolve()
  await assert.rejects(read,{code:'DEFINITION_STALE'})
  assert.equal(f.stats().stage,kind==='reload'?'available':'empty')
 }
})

test('read-only reports discard arbitrary errors, addresses, labels and amounts, including copied JSON',async()=>{
 const f=fixtureView({targets:[target('PRIVATE_ID','PRIVATE_UNIT',873621)],sources:[]})
 assert.equal(f.stats().stage,'empty')
 await f.view.reload(config(),0)
 const snapshot=await collectInspectionReport({readData:()=>safeDataInspection({influences:{...f.stats(),labels:['PRIVATE_LABEL']}})})
 assert.equal(snapshot.data.report.influences.targets,1)
 assert.doesNotMatch(JSON.stringify(snapshot),/PRIVATE|873621/)
 f.error=Object.assign(Error('PRIVATE_TEXT'),{code:'PRIVATE_CODE'})
 await assert.rejects(f.view.read(['PRIVATE_ID']),{code:'INFLUENCE_ERROR'})
 assert.deepEqual(f.stats(),{stage:'error',code:'INFLUENCE_ERROR'})
 const injected=safeDataInspection({influences:{stage:'error',code:'PRIVATE_CODE',url:'PRIVATE_URL'}})
 assert.deepEqual(injected.influences,f.stats())
 const late=Promise.withResolvers()
 const report=await collectInspectionReport({readData:()=>late.promise,timeout:5})
 late.resolve(injected)
 assert.equal(report.data.status,'timeout')
 assert.equal(report.data.report,null)
})

test('a generic definition slot retains the previous program on failed validation and refuses late publication',async()=>{
 const s=createDefinitionSlot(()=>true)
 await s.replace(0,()=>({key:'v1'}))
 const first=s.capture()
 await assert.rejects(s.replace(1,()=>null),{code:'DEFINITION_EMPTY'})
 first.check()
 assert.equal(s.capture().active.key,'v1')
 const waiting=Promise.withResolvers()
 const change=s.replace(1,()=>waiting.promise)
 s.close()
 waiting.resolve({key:'v2'})
 await assert.rejects(change,{code:'DEFINITION_STALE'})
 assert.throws(first.check,{code:'DEFINITION_STALE'})
})

test('Matrix host reads the selected field, survives a real commit and reopen, and leaves the save untouched by reload',async()=>{
 const {disk,options}=await fixture()
 for(const bundle of disk.values()){
  Object.assign(bundle.state.runtime.scope,scope)
  Object.assign(bundle.journal.scope,scope)
 }
 const host=createMatrixHost(options)
 const connect=h=>h.openInfluences({frame,permit:id=>id==='actor',project:({state})=>({
  targets:[target('actor','points',state.tables.ACTOR.a.values.hp)],sources:[source('A',5,['actor'],'points'),factor()]
 })})
 const original=structuredClone(disk),view=connect(host)
 await view.reload(config(),0)
 assert.deepEqual(await values(view,'actor'),[30])
 await view.reload(config(rate,bonus),1)
 assert.deepEqual(await values(view,'actor'),[25])
 assert.deepEqual(original,disk)
 const base=await host.readDatabase()
 await host.commitDatabase({operationId:'edit',expectedRevision:base.revision,contextKey:base.contextKey,
  changes:[{tableId:'ACTOR',recordId:'a',values:{hp:13}}]})
 assert.deepEqual(await values(view,'actor'),[31])
 const saved=structuredClone(disk),reopened=connect(createMatrixHost(options))
 await reopened.reload(config(rate,bonus),0)
 assert.deepEqual(await values(reopened,'actor'),[31])
 assert.deepEqual(saved,disk)
 host.leaveChat()
 await assert.rejects(view.read(['actor']),{code:'DEFINITION_STALE'})
})

test('two concurrent requests share a verified read and keep distinct selections',async()=>{
 const f=fixtureView({targets:[target(),target('work')],sources:[source('A',1)]})
 await f.view.reload(config(),0)
 let reads=0
 f.before=()=>{reads++}
 f.update({sources:[source('A',3)]})
 const [x,y]=await Promise.all([values(f.view,'actor'),values(f.view,'work')])
 assert.deepEqual([x,y],[[13],[10]])
 assert.equal(reads,1)
 f.grants=false
 assert.deepEqual(await values(f.view,'actor'),[])
 assert.equal(reads,2)
})

test('a failed update never unlinks live inputs and withdrawing an operator is atomic',async()=>{
 const f=fixtureView()
 await f.view.reload(config(),0)
 const flaw={key:'offset',version:1,dimension:'field',apply:()=>{throw Error('PRIVATE_DATA')}}
 await assert.rejects(f.view.reload(config(stage('plus','offset'),rate),1,[flaw]),{code:'INFLUENCE_OPERATION'})
 f.update({sources:[source('A',8)]})
 assert.deepEqual(await values(f.view,'actor'),[36])
 assert.equal(f.stats().generation,1)
})

test('incremental and rebuilt projections agree over joins, edits, replacement, exit and re-entry',async()=>{
 const targets=new Map(),sources=new Map()
 const f=fixtureView(empty())
 await f.view.reload(config(),0)
 const ids=Array.from({length:23},(_,i)=>'t'+i)
 const pick=()=>{seed=(1664525*seed+1013904223)>>>0;return seed}
 let seed=813
 for(let step=0;step<180;step++){
  const id=ids[pick()%ids.length],key='s'+(pick()%15),group='g'+(pick()%5)
  switch(step%5){
   case 0:case 1:{
    const t=target(id,'kg',pick()%30,[group,'g'+(pick()%5)])
    targets.set(id,t);f.update({targets:[t]});break
   }
   case 2:{
    const s={...inGroup(key,group,pick()%7),targets:[id]}
    sources.set(key,s);f.update({sources:[s]});break
   }
   case 3:targets.delete(id);f.update({removedTargets:[id]});break
   case 4:sources.delete(key);f.update({removedSources:[key]});break
  }
  const expected=ids.filter(k=>targets.has(k)).map(k=>{
   const t=targets.get(k)
   return [...sources.values()].reduce((v,s)=>v+(s.targets.includes(k)||t.groups.includes(s.groups[0])?s.amount:0),t.base)
  })
  assert.deepEqual(await values(f.view,...ids),expected)
  if(step%15===14){
   f.rows={targets:[...targets.values()].reverse(),sources:[...sources.values()].reverse()}
   f.full=true
   assert.deepEqual(await values(f.view,...ids),expected)
   f.full=false
  }
 }
})

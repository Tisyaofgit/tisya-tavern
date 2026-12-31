import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory} from 'fake-indexeddb'
import {indexedStorage} from '../engine/controller.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {createMatrixHost} from '../engine/host.mjs'
import {createWorkspaceDispatcher} from '../engine/lifecycle.mjs'
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs'
import {createWorkshopPackageService} from '../engine/workshop-service.mjs'
import {safeDataInspection} from '../inspection-report.js'

function manual(){
 const frames=[],errors=[]
 let owner=1
 const dispatch=createWorkspaceDispatcher({capture(){const visit=owner;return ()=>owner===visit},
  schedule:fn=>frames.push(fn),cancel:()=>{},onError:error=>errors.push(error)})
 return {dispatch,frames,errors,leave:()=>{owner++}}
}
test('settlements only join matching live work and never expose input, output or failure details',async()=>{
 const {dispatch,leave}=manual(),key='PRIVATE_INPUT'
 const first=Promise.withResolvers(),later=Promise.withResolvers()
 const a=dispatch.settle('reply',key,()=>first.promise)
 assert.equal(dispatch.settle('reply',key,()=>assert.fail()),a)
 assert.equal(await dispatch.settle('review',key,()=>42),42)
 leave();dispatch.clear()
 const b=dispatch.settle('reply',key,()=>later.promise)
 first.resolve('PRIVATE_OUTPUT');await a
 assert.equal(dispatch.settle('reply',key,()=>assert.fail()),b)
 later.reject(Error('PRIVATE_ERROR'));await assert.rejects(b,/PRIVATE_ERROR/)
 assert.equal(await dispatch.settle('reply',key,()=>23),23)
 const counts=dispatch.report()
 assert.equal(counts.replyRuns,3);assert.equal(counts.replyJoined,2);assert.equal(counts.replyFailed,1)
 assert.doesNotMatch(JSON.stringify(counts),/PRIVATE_/)
 const safe=safeDataInspection({dispatch:{context:{...counts,replyInput:key}}}).contextAssembly
 assert.equal(safe.replyJoined,2);assert.equal(safe.replyFailed,1);assert.equal(safe.reviewRuns,1)
 assert.doesNotMatch(JSON.stringify(safe),/PRIVATE_/)
})
test('one restoration for every caller in a visit, explicit refresh and retry after error',async()=>{
 const {dispatch,leave}=manual()
 let runs=0
 dispatch.register('package',async current=>{
  runs++
  assert.equal(current(),true)
  if(runs===2)throw Error('PRIVATE_FAILURE')
 })
 const ready=()=>dispatch.restore('package')
 assert.deepEqual(await Promise.all([ready(),ready(),ready()]),[true,true,true])
 assert.equal(await ready(),true)
 assert.equal(runs,1)
 await assert.rejects(dispatch.restore('package',{force:true}),/PRIVATE_FAILURE/)
 assert.equal(await ready(),true)
 assert.equal(runs,3)
 leave()
 await ready()
 assert.equal(runs,4)
 assert.equal(dispatch.report().joined,2)
 assert.throws(()=>dispatch.register('package',ready),{code:'WORKSPACE_REGISTRATION'})
 const data=safeDataInspection({dispatch:{...dispatch.report(),other:'PRIVATE_NAME',joined:'PRIVATE_TEXT'}})
 assert.equal(data.dispatch.joined,0)
 assert.equal(data.dispatch.stage,'available')
 assert.doesNotMatch(JSON.stringify(data),/PRIVATE/)
})

test('abandoned visit and late loader cannot populate a new one',async()=>{
 const {dispatch}=manual(),wait=Promise.withResolvers(),published=[]
 let n=0
 dispatch.register('x',async current=>{
  const ticket=++n
  if(ticket===1)await wait.promise
  if(current())published.push(ticket)
 })
 const old=dispatch.restore('x')
 await Promise.resolve()
 dispatch.clear()
 assert.equal(await dispatch.restore('x'),true)
 wait.resolve()
 assert.equal(await old,false)
 assert.deepEqual(published,[2])
 assert.equal(dispatch.report().pending,0)
})

test('one frame per burst, latest dirty region wins, independent regions share the frame',()=>{
 const {dispatch,frames}=manual(),paint=[]
 for(let i=0;i<100;i++)dispatch.render('a',()=>paint.push(i))
 dispatch.render('b',()=>paint.push('x'))
 assert.equal(frames.length,1)
 frames.shift()()
 assert.deepEqual(paint,[99,'x'])
 assert.equal(dispatch.report().merged,99)
 dispatch.render('a',()=>paint.push('late'))
 dispatch.clear()
 dispatch.render('a',()=>paint.push('new'))
 frames.shift()()
 frames.shift()()
 assert.deepEqual(paint,[99,'x','new'])
})

test('an asynchronous draw cannot publish stale content or run parallel copies',async()=>{
 const {dispatch,frames}=manual(),wait=Promise.withResolvers(),paint=[]
 dispatch.render('a',async live=>{await wait.promise;if(live())paint.push('old')})
 frames.shift()()
 dispatch.render('a',()=>paint.push('other'))
 dispatch.render('a',()=>paint.push('latest'))
 assert.equal(frames.length,0)
 wait.resolve()
 await new Promise(r=>setImmediate(r))
 frames.shift()()
 assert.deepEqual(paint,['latest'])
 assert.equal(dispatch.report().queued,0)
})

const scope={world_ref:'w',branch_ref:'main',session_ref:'s'}
const cfg={format:'tisya.workshop-pack/1',
 manifest:{id:'sample.capacity',version:'1.0.0',name:'PRIVATE_NAME',host_range:'*',capabilities:['rule.influence']},
 contributions:[{id:'rule',point:'rule.influence',target:'influences',data:{rules_ref:'entry:rules'}}],
 entries:{rules:[{key:'capacity',steps:[{key:'bonus',op:'add',version:1}]}]}}
const openView=host=>host.openInfluences({frame:()=>({...scope,actor:'reader',purpose:'test',epoch:'1'}),permit:()=>true,
 project:({state},_,has)=>has('capacity')?{
  targets:[{id:'a',rule:'capacity',base:state.tables.TEST.a.values.base,unit:'kg'}],
  sources:[{id:'bonus',rule:'capacity',step:'bonus',amount:5,unit:'kg',targets:['a']}]
 }:{targets:[],sources:[]}})
async function fixture(){
 const disk=indexedStorage(new IDBFactory())
 const ctx={chatId:'synthetic',characterId:0,chat:[],chatMetadata:{},extensionSettings:{},saveChat:async()=>true}
 const assembler=createWorkshopAssembler({hostVersion:'0.2.0'})
 const {sourceDigest}=await assembler.preflight(cfg)
 let owner,fullReads=0
 const storage={...disk,get:(id,...rest)=>{if(owner&&id===owner)fullReads++;return disk.get(id,...rest)}}
 const create=()=>createMatrixHost({getContext:()=>ctx,getSource:()=>({}),loadCatalog:async()=>({tables:[]}),storage,persistSettings:async()=>true,persistMetadata:async()=>true})
 const runtime=new Runtime()
 runtime.data.runtime.scope={...scope}
 runtime.registerTable('TEST',[{key:'base',type:'NUMBER'}])
 runtime.newRecord('TEST',{base:10},'a')
 runtime.registerTable('T_PREF_SCOPES',['owner_type','enabled','tag_config_json'].map(key=>({key,type:key==='enabled'?'BOOLEAN':'TEXT'})))
 runtime.newRecord('T_PREF_SCOPES',{owner_type:'workshop_pack',enabled:true,tag_config_json:JSON.stringify({pack:cfg,sourceDigest})},'workshop:sample.capacity')
 const warm=create()
 await warm.import({state:runtime.data})
 await warm.flushProjectionCache()
 owner=ctx.chatMetadata.tisya_engine.chat_uid
 const host=create(),stats={global:0,story:0,published:0}
 const manager=createWorkshopPackageService({assembler,store:{read:async()=>{
  stats.global++
  return {state:{tables:{}},contextKey:'global',revision:0}
 }},storyStore:{packages:()=>{stats.story++;return host.readStoryPackages()}},
 onRules:(rules,meta)=>{stats.published++;host.adoptInfluences(rules,meta)}})
 host.registerWorkshop(manager)
 return {host,ctx,disk,owner,stats,full:()=>fullReads}
}

test('cold IndexedDB workspace loads adopted rules once, without a second store or full database fetch',async()=>{
 const {host,ctx,disk,owner,stats,full}=await fixture()
 const before=await disk.stat(owner)
 const one=openView(host),two=openView(host)
 const [ok,a,b]=await Promise.all([host.restoreWorkspace(),one.read(['a']),two.read(['a'])])
 assert.equal(ok,true)
 assert.deepEqual(a.rows,[{id:'a',value:15,unit:'kg'}])
 assert.deepEqual(a,b)
 assert.equal(host.dispatchReport().reads,2) // one package projection, one for both callers
 assert.equal(host.dispatchReport().shared,1)
 assert.deepEqual(stats,{global:1,story:1,published:1})
 assert.equal(full(),0)
 assert.ok(host.projectionCacheReport().diskHits>=1)
 await one.read(['a'])
 assert.equal(full(),0)
 assert.deepEqual(await disk.stat(owner),before)
 assert.deepEqual(stats,{global:1,story:1,published:1})
 host.leaveChat()
 await assert.rejects(one.read(['a']),{code:'DEFINITION_STALE'})
 assert.equal(stats.story,1)
 await host.restoreWorkspace()
 assert.equal(stats.story,2)
 ctx.chatId='other'
 await assert.rejects(two.read(['a']),{code:'DEFINITION_STALE'})
})

test('same revision replacement and explicit rescan disable an adopted rule in an already open view',async()=>{
 const {host,disk,owner,stats}=await fixture(),view=openView(host)
 assert.equal((await view.read(['a'])).rows[0].value,15)
 const old=await disk.get(owner)
 old.state.tables.T_PREF_SCOPES['workshop:sample.capacity'].values.enabled=false
 await disk.set(owner,old)
 await host.restoreWorkspace({force:true})
 assert.deepEqual((await view.read(['a'])).rows,[])
 assert.equal(stats.published,2)
 assert.equal(host.dispatchReport().restored,2)
})

test('batched selectors share one verified input but not values, errors or the next read',async()=>{
 const {dispatch,leave}=manual()
 let reads=0
 const read=dispatch.reader(async project=>project({a:++reads,b:'PRIVATE'}))
 const result=await Promise.allSettled([read(s=>s.a),read(()=>{throw Error('refused')}),read(s=>s.b)])
 assert.equal(result[0].value,1)
 assert.equal(result[1].status,'rejected')
 assert.equal(result[2].value,'PRIVATE')
 assert.equal(await read(s=>s.a),2)
 const old=read(()=>assert.fail('stale'))
 leave()
 await assert.rejects(old,{code:'CHAT_CHANGED'})
 assert.equal(reads,2)
 assert.doesNotMatch(JSON.stringify(dispatch.report()),/PRIVATE|refused/)
})

test('dispatch health exposes only counts and fixed reasons, including a rejected stale preview',()=>{
 const safe=patch=>safeDataInspection({dispatch:{...patch,raw:'PRIVATE',code:'PRIVATE'}}).dispatch
 assert.equal(safe({}).stage,'empty')
 assert.equal(safe({pending:1}).stage,'collecting')
 assert.equal(safe({blocked:1}).code,'WORKSPACE_RESTORE_FAILED')
 const report=safe({checked:4,staleInputs:2,initialized:1})
 assert.equal(report.stage,'available')
 assert.equal(report.code,'WORKSPACE_STALE_REJECTED')
 assert.deepEqual([report.checked,report.staleInputs,report.initialized],[4,2,1])
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE/)
})

test('speculative work is single-use, cannot delay a cold send or publish after a visit',async()=>{
 const {dispatch,leave}=manual()
 const start=Promise.withResolvers(),finish=Promise.withResolvers()
 dispatch.preassemble(0,async live=>{start.resolve();await finish.promise;assert(!live());return 'old'},assert.fail)
 const tick=()=>new Promise(resolve=>setTimeout(resolve,10))
 await Promise.all([tick(),start.promise])
 assert.equal(dispatch.takePreparation(),undefined)
 dispatch.preassemble(0,()=>({id:1}),assert.fail)
 finish.resolve()
 await tick()
 assert.deepEqual(dispatch.takePreparation(),{id:1})
 assert.equal(dispatch.takePreparation(),null)
 dispatch.preassemble(0,()=>({id:2}),assert.fail)
 await tick()
 leave()
 assert.equal(dispatch.takePreparation(),null)
})

test('context reads are single-flight, rejected work is retryable and a write failure cannot poison the queue',async()=>{
 const {dispatch,leave}=manual(),order=[]
 const ctx=dispatch.openContext(()=>true)
 let reads=0
 const read=()=>++reads
 assert.deepEqual(await Promise.all([ctx.once('A',read),ctx.once('A',read)]),[1,1])
 assert.equal(await ctx.once('A',read),1)
 await assert.rejects(ctx.once('B',()=>{throw Error('fail')}),/fail/)
 assert.equal(await ctx.once('B',read),2)
 assert.deepEqual(await Promise.all([ctx.join('C',read),ctx.join('C',read)]),[3,3])
 assert.equal(await ctx.join('C',read),4)
 const one=dispatch.enqueue(async()=>{order.push(1);throw Error('write')})
 const two=dispatch.enqueue(async()=>{order.push(2);return 'ok'})
 assert.equal(dispatch.writing(),2)
 await assert.rejects(one,/write/)
 assert.equal(await two,'ok')
 await dispatch.barrier()
 assert.equal(dispatch.writing(),0)
 assert.deepEqual(order,[1,2])
 const pending=ctx.once('D',async()=>{leave();return 'PRIVATE_RESULT'})
 await assert.rejects(pending,{code:'PREPARATION_STALE'})
 assert.throws(()=>ctx.once('A',read),{code:'PREPARATION_STALE'})
 const report=safeDataInspection({dispatch:{context:{...dispatch.report(),checks:2,joined:1,bookReads:2,text:'PRIVATE_TEXT'}}})
 assert.equal(report.contextAssembly.checks,2)
 assert.equal(report.contextAssembly.bookReads,2)
 assert.doesNotMatch(JSON.stringify(report),/PRIVATE_/)
})

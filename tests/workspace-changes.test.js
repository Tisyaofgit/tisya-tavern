import {fixture,scope} from './workspace-fixture.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {safeDataInspection} from '../inspection-report.js'
import {createWorkspaceChanges,createWorkspaceDispatcher,watchWorkspaceChanges} from '../engine/lifecycle.mjs'

const turn=()=>new Promise(resolve=>setTimeout(resolve,0))
const source=field=>({tableId:'T',recordId:'a',field,select:cell=>cell.value})
const config={
 current:()=>true,permit:()=>true,bindings:{left:source('left'),right:source('right'),pick:source('pick')},
 rules:[{key:'result',needs:['left','right','pick'],compute:s=>s.pick?s.left:s.right}]
}

test('real commit feeds authorized views, stops on equal output, switches dependency and refuses stale owners',async()=>{
 const {host,edit,errors}=await fixture()
 let allowed=true
 const [a,b]=await Promise.all([host.openFields(config),host.openFields({...config,permit:()=>allowed})])
 assert.equal((await a.read('result')),10)
 const updates=[],hidden=[]
 a.subscribe(['result'],event=>updates.push(event))
 b.subscribe(['result'],e=>hidden.push(e))
 const reads=a.report().sourceReads
 await edit({note:'PRIVATE_TEXT'})
 await a.refresh()
 assert.equal(a.report().sourceReads,reads)
 await edit({pick:false})
 await a.refresh()
 assert.deepEqual(updates,[])
 const evaluated=a.report().evaluated
 await edit({left:12})
 assert.equal(await a.read('result'),10)
 assert.equal(a.report().evaluated,evaluated)
 allowed=false
 await edit({right:13})
 await Promise.all([a.refresh(),b.refresh()])
 assert.deepEqual(updates,[{changed:['result']}])
 assert.deepEqual(hidden,[])
 await assert.rejects(b.read('result'),{code:'DERIVED_DENIED'})
 const report=host.dispatchReport()
 assert.ok(report.incremental>0)
 const summary=safeDataInspection({dispatch:{...report,note:'PRIVATE_TEXT'}}).changes
 assert.equal(summary.stage,'available')
 assert.equal(summary.derived_initialized,2)
 assert.doesNotMatch(JSON.stringify(summary),/PRIVATE_TEXT|private|pick|right/)
 assert.deepEqual(errors,[])
 host.leaveChat()
 assert.equal(host.dispatchReport().views,0)
 await assert.rejects(a.read('result'),{code:'DERIVED_STALE'})
})

test('a failed CAS and replay cannot publish changes twice, an external replacement at the same revision invalidates the view',async()=>{
 const {host,input,storage,owner}=await fixture(),view=await host.openFields(config)
 const before=host.dispatchReport().commits,commit=storage.commit
 const request=await input({left:22})
 storage.commit=async()=>false
 await assert.rejects(host.commitDatabase(request),{code:'SAVE_CONFLICT'})
 assert.equal(await view.read('result'),10)
 assert.equal(host.dispatchReport().commits,before)
 storage.commit=commit
 await host.commitDatabase(request)
 await host.commitDatabase(request)
 assert.equal(host.dispatchReport().commits,before+1)
 assert.equal(await view.read('result'),22)
 const stored=await storage.get(owner)
 stored.state.tables.T.a.values.left=31
 await storage.set(owner,stored)
 assert.equal(await view.read('result'),31)
 assert.equal(view.report().fullReads,2)
})

test('a trusted influence projection receives the changed fields only across a proven journal chain',async()=>{
 const {host,edit}=await fixture(),plans=[]
 const view=host.openInfluences({frame:()=>({...scope,actor:'a',epoch:'1',purpose:'read'}),permit:()=>true,
  project:({state},from,has,delta)=>{
   const target={id:'load',rule:'load',base:state.tables.T.a.values.left,unit:'kg'}
   plans.push(delta)
   if(from===null)return {targets:[target],sources:[]}
   const hit=delta.fields.some(row=>row.tableId==='T'&&row.field==='left')
   return {fromRevision:from,targets:hit?[target]:[],sources:[]}
  }})
 await view.reload({rules:[{key:'load',steps:[{key:'bonus',op:'add',version:1}]}]},0)
 await edit({note:'PRIVATE_DATA'})
 await edit({left:18})
 assert.equal((await view.read(['load'])).rows[0].value,18)
 assert.equal(plans.at(-1).revision,plans.at(-1).baseRevision+2)
 assert.doesNotMatch(JSON.stringify(plans),/PRIVATE_DATA/)
 await edit({note:'more'})
 await view.read(['load'])
 assert.equal(host.influenceReport().evaluated,0)
})

test('frame merge covers superseded asynchronous work and a missing receipt forces full validation',async()=>{
 const queue=[],runs=[],gate=Promise.withResolvers()
 const d=createWorkspaceDispatcher({capture:()=>()=>true,schedule:fn=>queue.push(fn)})
 const delta=(i,field)=>({complete:true,baseRevision:i,revision:i+1,fields:[{tableId:'T',recordId:'a',field}],records:[]})
 d.render('panels',async current=>{await gate.promise;assert.equal(current(),false)},delta(0,'left'))
 queue.shift()()
 const draw=(_,changes)=>runs.push(changes)
 d.render('panels',draw,delta(1,'right'))
 d.render('panels',draw,delta(2,'left'))
 gate.resolve()
 await turn()
 queue.shift()()
 assert.deepEqual(runs[0].fields.map(r=>r.field),['left','right'])
 d.render('panels',draw,delta(3,'left'))
 d.render('panels',draw,delta(5,'right'))
 queue.shift()()
 assert.equal(runs[1],null)
})

test('change history is bounded, skips unproved revisions and keeps no business values',()=>{
 const d=createWorkspaceChanges(),snapshot=i=>{const s={revision:i};d.mark(s,{revision:i,token:'t'+i},'history');return s}
 const start=d.cursor(snapshot(0))
 for(let i=0;i<40;i++)d.append({complete:true,fields:[],records:[]},{revision:i,token:'t'+i},'t'+(i+1),'history')
 const end=snapshot(40)
 assert.equal(d.report().retained,32)
 assert.equal(d.since(start,end),null)
 const valid=d.cursor(snapshot(10))
 assert.equal(d.since(valid,end).revision,40)
 const replaced={revision:40}
 d.mark(replaced,{revision:40,token:'t40'},'different candidate')
 assert.equal(d.since(valid,replaced),null)
 assert.doesNotMatch(JSON.stringify(d.report()),/history|candidate|t40/)
})

function windows(){
 const channels=new Set(),messages=[]
 class Channel{
  constructor(){channels.add(this)}
  postMessage(data){messages.push(data);for(const other of channels)if(other!==this)other.onmessage({data})}
  close(){channels.delete(this)}
 }
 return {messages,channels,win:()=>Object.assign(new EventTarget(),{BroadcastChannel:Channel,document:new EventTarget()})}
}
test('only a hint crosses windows, suspended visits verify on return, and closing removes all listeners',async()=>{
 const {win,messages,channels}=windows()
 const a=win(),b=win()
 let checks=0
 const send=watchWorkspaceChanges(a,()=>assert.fail('no local echo'))
 const peer=watchWorkspaceChanges(b,()=>checks++)
 b.document.hidden=true
 send.signal()
 assert.equal(checks,0)
 b.document.hidden=false
 b.document.dispatchEvent(new Event('visibilitychange'))
 await turn()
 assert.equal(checks,1)
 send.signal()
 assert.equal(checks,2)
 assert.deepEqual(messages,[1,1])
 peer.dispose();b.dispatchEvent(new Event('focus'));send.signal()
 assert.equal(checks,2)
 send.dispose()
 assert.equal(channels.size,0)
})

test('two hosts on the same IndexedDB recheck version, renew definitions and notify without writing back',async()=>{
 const {host,create,storage,owner,edit}=await fixture(),other=create(),{win}=windows()
 let scans=0
 const stop=host.watchWorkspace(win()),stopOther=other.watchWorkspace(win())
 other.registerWorkshop({refresh:async({current})=>{scans++;other.adoptInfluences([], {program:null,current})}})
 await other.restoreWorkspace()
 const view=await other.openFields(config)
 const changed=Promise.withResolvers()
 view.subscribe(['result'],()=>changed.resolve(true))
 assert.equal(await other.refreshExternal(),false)
 const before=await storage.stat(owner)
 await edit({left:21})
 await changed.promise
 assert.equal(await view.read('result'),21)
 assert.equal(scans,2)
 assert.equal((await storage.stat(owner)).revision,before.revision+1)
 assert.equal(other.dispatchReport().externalChanges,1)
 assert.equal(await other.refreshExternal(),false)
 stop();stopOther()
})

test('a peer change while initial assembly is in flight cannot leave an obsolete baseline',async()=>{
 const {host,create,edit}=await fixture(),other=create(),{win}=windows()
 const stop=host.watchWorkspace(win()),end=other.watchWorkspace(win())
 const started=Promise.withResolvers(),release=Promise.withResolvers(),reads=[]
 other.registerWorkshop({refresh:async({current})=>{
  const {state}=await other.readDatabase()
  reads.push(state.tables.T.a.values.left)
  started.resolve()
  await release.promise
  other.adoptInfluences([],{program:null,current})
 }})
 const loading=other.restoreWorkspace()
 await Promise.race([started.promise,loading])
 await edit({left:21})
 await turn()
 release.resolve()
 await loading
 assert.deepEqual(reads,[10,21])
 assert.equal(await other.refreshExternal(),false)
 stop();end()
})

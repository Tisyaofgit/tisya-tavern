// Test the product shell fixture, not a second implementation of the shell.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
if(!process.argv[2])throw Error('Pass product checkout')
const load=path=>import(pathToFileURL(resolve(process.argv[2],path)))
const {setup,click,unexpectedErrors}=await load('tests/shell-fixture.js')
const {createWorldlineRegistry,batchWorldlineRegistries,createPanelRendererRegistry}=await load('engine/worldline-registries.mjs')
const {createWorldlinePanelRuntime}=await load('engine/worldline-panel-runtime.mjs')
const {createWorldlineWorkspace}=await load('engine/worldline-workspace.mjs')
// The fixture executes the entry script inside its own synthetic window.
// In the experimental arm only, retain the original event bus and the teardown handle.
function instrument(win){
 const evaluate=win.eval.bind(win)
 const install=win.fixture.installUserEditHistory
 win.fixture.installUserEditHistory=(doc,ctx,history)=>install(doc,()=>({...ctx()}),history)
 win.eval=script=>{
  win.eval=evaluate
  function swap(from,to){
   assert.equal(script.split(from).length,2)
   script=script.replace(from,to)
  }
  swap('installUserEditHistory(document,context,userEditHistory);',
    'hostBindings.push(installUserEditHistory(document,context,userEditHistory));')
  for(const fn of ['refresh','refreshStream']){
   swap('context().eventSource.on(event,'+fn+');cleanups.push(()=>context().eventSource.removeListener(event,'+fn+'));',
    'const bus=context().eventSource;bus.on(event,'+fn+');cleanups.push(()=>bus.removeListener(event,'+fn+'));')
  }
  swap('context().eventSource.on(context().eventTypes.CHAT_CHANGED,onChange);cleanups.push(()=>context().eventSource.removeListener(context().eventTypes.CHAT_CHANGED,onChange));',
    'const busForChange=context().eventSource,changeEvent=context().eventTypes.CHAT_CHANGED;busForChange.on(changeEvent,onChange);cleanups.push(()=>busForChange.removeListener(changeEvent,onChange));')
  return evaluate(script)
 }
}
async function shell(replaceSource,experiment=false){
 const active=[],trace={}
 const f=await setup({configureContext(ctx,{window}){
   if(experiment)instrument(window)
   const bus=ctx.eventSource,{on,removeListener}=bus
   bus.on=(event,fn)=>{active.push({event,fn});return on(event,fn)}
   bus.removeListener=(event,fn)=>{
     for(let n=active.length-1;n>=0;n--)if(active[n].event===event&&active[n].fn===fn)active.splice(n,1)
     return removeListener(event,fn)
   }
 }})
 const {w,ctx}=f
 const sample=stage=>trace[stage]={registrations:active.length,chat:active.filter(a=>a.event==='chat').length,
  shells:w.document.querySelectorAll('#tisya-shell').length}
 async function hide(persisted){
  const event=new w.Event('pagehide')
  Object.defineProperty(event,'persisted',{value:persisted})
  w.dispatchEvent(event)
  await w.happyDOM.whenAsyncComplete()
 }
 try{
  sample('opened')
  await f.emit('ready')
  await f.emit('ready')
  sample('readyAgain')
  assert.deepEqual(trace.readyAgain,trace.opened)
  assert.equal(trace.opened.shells,1)
  await hide(true)
  sample('persisted')
  assert.deepEqual(trace.persisted,trace.opened)
  await click(f,'menu')
  if(replaceSource)ctx.eventSource={on(){},removeListener(){}}
  await click(f,'disable')
  sample('disabled')
  assert.equal(trace.disabled.shells,0)
  await hide(false)
  sample('released')
  await hide(false)
  sample('again')
  assert.deepEqual(trace.released,trace.again)
  assert.deepEqual(unexpectedErrors(f.errors),[])
  return trace
 }finally{await w.happyDOM.abort()}
}
const normal=await shell(false),replaced=await shell(true)
const captured=await shell(false,true),capturedAfterSwap=await shell(true,true)
assert.equal(normal.released.registrations,3)
assert.equal(replaced.released.registrations,12)
for(const experiment of [captured,capturedAfterSwap]){
 assert.deepEqual(experiment.opened,normal.opened)
 assert.deepEqual(experiment.disabled,normal.disabled)
 assert.equal(experiment.released.registrations,0)
}
console.log(JSON.stringify({normal,replaced,captured,capturedAfterSwap}))

// A view can be replaced while a read is in flight. Real panel runtime, synthetic renderer.
const {createRequire}=await import('node:module')
const {Window}=await import(pathToFileURL(createRequire(resolve(process.argv[2],'package.json')).resolve('happy-dom')))
const w=new Window()
try{
 const workspace=createWorldlineWorkspace(),renderers=createPanelRendererRegistry()
 const root=w.document.createElement('div'),pending=Promise.withResolvers()
 let read=0,mounts=0,disposals=0,updates=0,stale
 workspace.importPackage({id:'a03.test',version:'1.0.0',resources:[],bindings:[],blocks:[],forms:[],stages:[],
  panels:[{id:'person',target:{role:'character.hero',fields:['name']},renderer:'status',slot:'tisya-world-drawer'}]})
 renderers.register('status',{mount(c){
  mounts++
  stale??=c
  c.root.textContent=c.getState().fields.name
  c.subscribe(value=>{updates++;c.root.textContent=value.fields.name})
  return ()=>disposals++
 }})
 const panel=createWorldlinePanelRuntime({root,workspace,renderers,
  readFields:()=>++read===2?pending.promise:{name:String(read),extra:'not shared'}})
 const open=async()=>{
  assert.equal((await panel.open('a03.test:person')).status,'mounted')
  assert.equal(panel.report().subscriptions,1)
 }
 await open()
 const late=panel.update()
 await panel.close()
 await open()
 pending.resolve({name:'stale'})
 assert.equal(await late,false)
 assert.equal(root.textContent,'3')
 assert.throws(()=>stale.getState(),{code:'WORLDLINE_PANEL_STALE'})
 await assert.rejects(stale.actions.perform('read'),{code:'WORLDLINE_PANEL_STALE'})
 for(let i=0;i<10;i++){
  await open()
  assert.equal(await panel.update(),true)
 }
 await panel.dispose()
 await panel.dispose()
 assert.equal(panel.report().subscriptions,0)
 assert.equal(mounts,12)
 assert.equal(disposals,mounts)
 assert.equal(updates,10)
 console.log(JSON.stringify({mounts,disposals,updates,lateIgnored:true,subscriptions:panel.report().subscriptions}))
}finally{await w.happyDOM.abort()}

// An observer can see an installation that a later notification rolls back.
const a=createWorldlineRegistry('first'),b=createWorldlineRegistry('second')
let noticed=0,visible=false
const off=a.subscribe(()=>{noticed++;visible=a.has('example')&&b.has('other')})
const stop=b.subscribe(()=>{throw Error('subscriber failed')})
const change=()=>{a.register('example',{});b.register('other',{})}
batchWorldlineRegistries([a,b],change,true)
assert.equal(noticed,0)
assert.equal(a.count()+b.count(),0)
assert.throws(()=>batchWorldlineRegistries([a,b],change),/subscriber failed/)
assert.equal(visible,true)
assert.equal(a.count()+b.count(),0)
stop()
batchWorldlineRegistries([a,b],change)
off()
assert.equal(noticed,2)
assert.equal(a.count()+b.count(),2)
console.log(JSON.stringify({previewNotices:0,seenBeforeRollback:visible,retainedAfterRollback:0,retryNotices:noticed-1}))

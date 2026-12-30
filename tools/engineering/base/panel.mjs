// Exercise the real panel workspace and runtime with a synthetic summary and DOM.
// node panel.mjs /absolute/path/to/clean-product
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const stale=()=>Object.assign(new Error('Panel is no longer active'),{code:'WORLDLINE_PANEL_STALE'})
const fields=['ready','revision','count']
const pack={
  id:'base.atlas',version:'1.0.0',
  forms:[{id:'summary',label:'图鉴摘要',fields:fields.map(id=>({
    id,label:id,type:id==='ready'?'boolean':'integer'
  }))}],
  panels:[{id:'preview',name:'图鉴预览',slot:'tisya-world-drawer',
    renderer:'atlas-summary',target:{form:'summary',fields}}]
}

export async function panelFixture(productRoot){
  const root=resolve(productRoot)
  const load=path=>import(pathToFileURL(resolve(root,path)).href)
  const {Window}=await load(createRequire(resolve(root,'package.json')).resolve('happy-dom'))
  const {createWorldlineWorkspace}=await load('engine/worldline-workspace.mjs')
  const {createWorldlinePanelRuntime}=await load('engine/worldline-panel-runtime.mjs')
  const {createPanelRendererRegistry}=await load('engine/worldline-registries.mjs')
  const workspace=createWorldlineWorkspace(), renderers=createPanelRendererRegistry()
  const {document}=new Window()
  let mounts=0,releases=0,subscriptions=0
  renderers.register('atlas-summary',{mount(view){
    const node=document.createElement('output')
    function draw({fields:data}){
      // This receives only fields allowed by the workspace declaration.
      if(typeof data.ready!=='boolean'||!Number.isSafeInteger(data.revision)||data.revision<0||
         !Number.isSafeInteger(data.count)||data.count<0)
        throw Object.assign(new Error('Invalid summary'),{code:'WORLDLINE_PANEL_VALUES'})
      node.textContent=JSON.stringify(data)
    }
    draw(view.getState())
    view.root.append(node)
    const off=view.subscribe(draw)
    mounts++
    subscriptions++
    return ()=>{off();node.remove();subscriptions--;releases++}
  }})
  workspace.replacePackages([{pack}],{renderers})

  async function mount({read,signal}){
    if(signal?.aborted)throw stale()
    const container=document.createElement('section')
    document.body.append(container)
    const runtime=createWorldlinePanelRuntime({
      root:container,workspace,renderers,
      readFields:()=>read()
    })
    const cancelled=Promise.withResolvers()
    let closing
    function dispose(){
      if(closing)return closing
      signal?.removeEventListener('abort',dispose)
      container.remove()
      cancelled.resolve({status:'stale'})
      closing=runtime.dispose()
      return closing
    }
    signal?.addEventListener('abort',dispose,{once:true})
    try{
      const result=await Promise.race([runtime.open('base.atlas:preview'),cancelled.promise])
      if(result.status!=='mounted'||signal?.aborted)throw stale()
      assert.equal(runtime.report().subscriptions,1)
      return {value:JSON.parse(container.textContent),dispose}
    }catch(error){
      await dispose()
      throw error
    }
  }
  return {mount,stats:()=>({mounts,releases,subscriptions,visible:!!document.querySelector('output')})}
}

async function check(root){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
  assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
  assert.equal(git('status','--porcelain','-uno'),'')
  const {mount,stats}=await panelFixture(root)
  const clean=n=>assert.deepEqual(stats(),{mounts:n,releases:n,subscriptions:0,visible:false})
  const expected={ready:false,revision:0,count:0}
  let reads=0
  const read=async()=>{reads++;return {...expected,privateNote:'not in the declared panel'}}
  for(let i=0;i<3;i++){
    const abort=new AbortController()
    const view=await mount({read,signal:abort.signal})
    assert.deepEqual(view.value,expected)
    assert.deepEqual(stats(),{mounts:i+1,releases:i,subscriptions:1,visible:true})
    if(i%2)abort.abort()
    await Promise.all([view.dispose(),view.dispose()])
    abort.abort()
    clean(i+1)
  }
  const prior=new AbortController()
  prior.abort()
  await assert.rejects(mount({read,signal:prior.signal}),{code:'WORLDLINE_PANEL_STALE'})
  assert.equal(reads,3)
  const pending=Promise.withResolvers(), started=Promise.withResolvers()
  const old=new AbortController()
  const delayed=mount({read:()=>{started.resolve();return pending.promise},signal:old.signal})
  await started.promise
  old.abort()
  await assert.rejects(delayed,{code:'WORLDLINE_PANEL_STALE'})
  clean(3)
  const controller=new AbortController()
  const first=await mount({read,signal:controller.signal})
  const second=await mount({read:async()=>({ready:true,revision:4,count:2})})
  assert.deepEqual(stats(),{mounts:5,releases:3,subscriptions:2,visible:true})
  pending.resolve({ready:true,revision:1,count:99})
  await new Promise(resolve=>setImmediate(resolve))
  controller.abort()
  await first.dispose()
  assert.deepEqual(second.value,{ready:true,revision:4,count:2})
  assert.deepEqual(stats(),{mounts:5,releases:4,subscriptions:1,visible:true})
  await second.dispose()
  await assert.rejects(mount({read:async()=>({ready:true,count:0})}),{code:'WORLDLINE_PANEL_VALUES'})
  clean(5)
  assert.equal(git('status','--porcelain','-uno'),'')
  console.log(JSON.stringify({...stats(),lateIgnored:true,twoWindowsIsolated:true,
    extraFieldOmitted:true,abortedBeforeRead:true,invalidSummaryRejected:true}))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('Pass a clean product checkout')
  await check(resolve(process.argv[2]))
}

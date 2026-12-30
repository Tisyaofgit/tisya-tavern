// Existing Tisya surfaces + isolated draft ownership experiment. No production UI changes.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
if(!process.argv[2])throw Error('Pass the trusted product checkout as argv[2]')
const path=p=>resolve(process.argv[2],p)
const load=p=>import(pathToFileURL(path(p)).href)
const {Window}=await import(pathToFileURL(createRequire(path('package.json')).resolve('happy-dom')).href)
const {mountWorldDrawer}=await load('engine/world-drawer.mjs')
const {renderWorldlineConfiguration}=await load('engine/worldline-ui.mjs')
const {createDraftWorkflow}=await load('engine/draft-workflow.mjs')
const {mountUnsavedPrompt}=await load('settings-unsaved.js')
const {createWorldlineConfigService,WORLDLINE_TABLE:T,WORLDLINE_RECORD:R,defaultWorldlineConfig,worldlineValues}=await load('engine/worldline-config.mjs')
const win=new Window(),doc=win.document
const targets=['player','one','two'].map(entity=>({entity,label:entity,table:'T_CHAR_DOSSIER'}))
const mediaAtlas={view:()=>({targets})}
const db={contextKey:'story',revision:10,state:{tables:{
 [T]:{[R]:{values:worldlineValues({...defaultWorldlineConfig(),user_ref:'player'})}},
 T_SYS_ENTITIES:Object.fromEntries(targets.map(t=>[t.entity,{values:{name:t.label}}]))
}}}
let commits=0,leaveCalls=0
const service=createWorldlineConfigService({
 read:async()=>structuredClone(db),
 commit:async patch=>{
  assert.equal(patch.expectedRevision,db.revision)
  assert.equal(patch.contextKey,db.contextKey)
  assert.equal(patch.changes.length,1)
  const [c]=patch.changes
  assert.deepEqual([c.tableId,c.recordId],[T,R])
  db.state.tables[T][R].values=structuredClone(c.values)
  db.revision++;commits++
  return structuredClone(db)
 }
})
// Same service, different draft ownership. This asserts the observed baseline discrepancy.
const drawer=mountWorldDrawer(doc,{workspace:{report:()=>({packages:0})},worldline:service,mediaAtlas,
 audio:{},effects:{},onError:e=>{throw e},onRequestLeave:async()=>{leaveCalls++;return false}})
const watch=()=>doc.querySelector('.tisya-world-watchlist input')
try{
 await drawer.open('overview')
 doc.querySelector('[data-overview=fav]').click()
 watch().click()
 assert.equal(watch().checked,true)
 assert.equal(drawer.requestLeave().allowed,true)
 await drawer.refresh()
 assert.equal(watch().checked,false)
 doc.querySelector('[data-overview=fav]').click()
 watch().click()
 assert.equal(await drawer.close(),true)
 assert.equal(leaveCalls,0)
 await drawer.open('overview')
 assert.equal(watch().checked,false)
 assert.equal(commits,0)
}finally{drawer.dispose()}
const editor=renderWorldlineConfiguration(doc,doc.body,{service,mediaAtlas})
const select=()=>doc.querySelector('select[aria-label="当前互动对象（可为 NPC）"]')
try{
 await editor.ready
 select().value='one'
 select().onchange()
 editor.refresh()
 assert.equal(select().value,'one')
 assert.equal(editor.isDirty(),true)
 assert.equal(commits,0)
 await editor.prepareSave()
 assert.equal(commits,1)
 assert.equal((await service.read()).interaction_target_ref,'one')
}finally{editor.dispose()}
// Design experiment only. Keep a watchlist delta outside the disposable controls.
// Merge a disjoint interaction change in a fixed world. A concurrent list edit blocks.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
let actions=0,denied=0
async function edit(selected){
 const base=await service.readSnapshot(),focus=base.config.focus_character_refs
 let dirty=true
 const workflow=createDraftWorkflow({
  prompt:mountUnsavedPrompt(doc,doc.body),
  hasChanges:()=>dirty,
  save:async()=>{
   const {config,contextKey}=await service.readSnapshot()
   if(base.contextKey!==contextKey||!equal(config.focus_character_refs,focus)){
    denied++;throw Error('DRAFT_STALE')
   }
   await service.save({...config,focus_character_refs:selected},{contextKey})
   dirty=false
  },
  discard:()=>{dirty=false}
 })
 return {workflow,dirty:()=>dirty,leave:()=>workflow.route(()=>{actions++})}
}
const choose=label=>[...doc.querySelectorAll('.tisya-unsaved-actions button')].find(n=>n.textContent===label).onclick()
try{
 const current=await edit(['one'])
 const before=await service.readSnapshot()
 await service.save({...before.config,interaction_target_ref:'two'},before)
 let leaving=current.leave()
 await choose('继续编辑')
 assert.equal(await leaving,false)
 assert(current.dirty())
 assert.equal(commits,2)
 leaving=current.leave()
 assert.equal(await current.leave(),false)
 const saving=choose('保存并切换')
 await choose('保存并切换')
 await saving
 assert.equal(await leaving,true)
 assert.equal(actions,1)
 assert.equal(commits,3)
 const after=await service.read()
 assert.equal(after.user_ref,'player')
 assert.equal(after.interaction_target_ref,'two')
 assert.deepEqual(after.focus_character_refs,['one'])
 current.workflow.dispose()
 const conflict=await edit(['two'])
 await service.save({...after,focus_character_refs:[]},{contextKey:db.contextKey})
 leaving=conflict.leave()
 await choose('保存并切换')
 assert.equal(doc.querySelector('[role=alert]').textContent,'DRAFT_STALE')
 assert(conflict.dirty())
 assert.equal(commits,4)
 assert.equal(actions,1)
 await choose('放弃修改')
 assert.equal(await leaving,true)
 conflict.workflow.dispose()
 const moved=await edit(['one'])
 db.contextKey='other'
 leaving=moved.leave()
 await choose('保存并切换')
 assert.equal(doc.querySelector('[role=alert]').textContent,'DRAFT_STALE')
 assert(moved.dirty())
 moved.workflow.dispose()
 assert.equal(await leaving,false)
 assert.equal(commits,4)
 assert.equal(denied,2)
 assert.equal(actions,2)
 assert.equal(doc.querySelectorAll('[role=dialog]').length,0)
 console.log(JSON.stringify({baseline:{overviewRefreshLost:true,closeLost:true,leaveCalls,settingsRefreshKept:true},
   experiment:{duplicateSaveWrites:1,disjointMerge:true,denied,dialogsLeft:0}}))
}finally{await win.happyDOM.close()}

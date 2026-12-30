// Review-only tests for settings persistence and report validity. No real credentials or messages.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
if(!process.argv[2])throw Error('Pass product checkout')
const load=path=>import(pathToFileURL(resolve(process.argv[2],path)))
const {createConfiguration,CONFIG_KEY}=await load('engine/config.mjs')
const {setup,click,waitForShell,unexpectedErrors}=await load('tests/shell-fixture.js')
const {collectInspectionReport,safeDataInspection,safeRuntimeInspection}=await load('inspection-report.js')
const sentinel='PRIVATE_FIXTURE_TEXT'
for(const mode of ['normal','reject','scope','rollback','replace','lost-ack']){
 const c={extensionSettings:{},chatMetadata:{},chatId:'story',characterId:0,chatCompletionSettings:{}}
 let calls=0,disk={},external
 const config=createConfiguration({getContext:()=>c,persist:async()=>{
   calls++
   if(mode==='reject'||(mode==='rollback'&&calls===2))return false
   disk=structuredClone(c.extensionSettings)
   if(mode==='lost-ack')throw Object.assign(Error('lost'),{code:'SIMULATED_LOSS'})
   if(['scope','rollback'].includes(mode))c.chatId='changed'
   if(mode==='replace'){
    external={...disk[CONFIG_KEY],revision:9}
    c.extensionSettings[CONFIG_KEY]=external
   }
   return true
 }})
 const first=config.read()
 first.story.wish=sentinel
 const codes={reject:'CONFIG_SAVE',scope:'CONFIG_SCOPE',rollback:'CONFIG_ROLLBACK_FAILED',
              replace:'CONFIG_ROLLBACK_FAILED','lost-ack':'SIMULATED_LOSS'}
 if(mode==='normal'){
  await config.save(first)
  assert.equal(config.read().story.wish,sentinel)
  await assert.rejects(config.save(first),{code:'CONFIG_CONFLICT'})
  c.chatId='other'
  await assert.rejects(config.save(first),{code:'CONFIG_SCOPE'})
  assert.equal(config.read().story.wish,'')
 }else await assert.rejects(config.save(first),{code:codes[mode]})
 if(external)assert.equal(c.extensionSettings[CONFIG_KEY],external)
 const live=c.extensionSettings[CONFIG_KEY]?.revision??0,saved=disk[CONFIG_KEY]?.revision??0
 const expected={normal:[1,1,1],reject:[1,0,0],scope:[2,0,0],rollback:[2,0,1],replace:[1,9,1],'lost-ack':[1,0,1]}
 assert.deepEqual([calls,live,saved],expected[mode])
 console.log(JSON.stringify({mode,calls,live,saved}))
}
const slow=Promise.withResolvers(),reclaimed=Promise.withResolvers()
let disposals=0
const view=await collectInspectionReport({version:'test',timeout:5,
 readDisplay:()=>slow.promise,onLateDisplay:object=>object.dispose(),
 readData:()=>safeDataInspection({database:{revision:1,private:sentinel}}),
 readRuntime:()=>safeRuntimeInspection({operation:{label:sentinel}})})
assert.equal(view.display.status,'timeout')
assert.equal(view.data.status,'available')
assert.equal(view.runtime.status,'available')
assert(!JSON.stringify(view).includes(sentinel))
slow.resolve({dispose(){disposals++;reclaimed.resolve()}})
await reclaimed.promise
assert.equal(disposals,1)
assert.equal(view.display.status,'timeout')
console.log(JSON.stringify({disposals,privateOmitted:true}))

// Change the selected candidate after a report reached its terminal state, before copy.
const f=await setup()
try{
 const doc=f.w.document
 let copied
 Object.defineProperty(f.w.navigator.clipboard,'writeText',{value:async text=>{copied=text},configurable:true})
 await click(f,'menu')
 await click(f,'complete-inspection')
 const copy=()=>doc.querySelector('[data-tisya-action="complete-inspection-copy"]')
 const out=()=>doc.querySelector('#tisya-complete-inspection')
 await waitForShell(()=>copy()?.disabled===false,'inspection ready')
 const complete=JSON.parse(out().textContent)
 const before=JSON.stringify(f.ctx.extensionSettings)
 assert.equal(complete.schema,'tisya.inspection-report/1')
 f.ctx.chat[0].mes=sentinel
 // Deliberately no event between changing the candidate and clicking.
 await click(f,'complete-inspection-copy')
 assert.deepEqual(JSON.parse(copied),complete)
 assert(!copied.includes(sentinel))
 assert.equal(JSON.stringify(f.ctx.extensionSettings),before)
 assert.equal(f.generated.length,0)
 assert.deepEqual(unexpectedErrors(f.errors),[])
 console.log(JSON.stringify({copiedPriorReport:true,privateOmitted:true,settingsUnchanged:true}))
}finally{await f.w.happyDOM.abort()}

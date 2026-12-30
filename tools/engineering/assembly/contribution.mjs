// Baseline f3469974. Synthetic story in an isolated in-memory IndexedDB.
// No native plugin, remote package or production installation is loaded.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
if(!process.argv[2])throw Error('Pass the trusted product checkout as argv[2]')
const file=p=>resolve(process.argv[2],p)
const load=m=>import(pathToFileURL(file('engine/'+m+'.mjs')).href)
const catalog=JSON.parse(readFileSync(file('engine/catalog.json'),'utf8'))
const {createMatrixHost}=await load('host')
const {indexedStorage}=await load('controller')
const {createWorkshopAssembler}=await load('workshop-pack')
const {createWorkshopPackageService}=await load('workshop-service')
const {createWorldlineWorkspace}=await load('worldline-workspace')
const {worldlinePackAsWorkshop}=await load('worldline-package')
const {worldlineFormTableId}=await load('worldline-schema')
const {IDBFactory}=createRequire(file('package.json'))('fake-indexeddb')
const idb=new IDBFactory()
const ctx={chatId:'package-test',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>{}}
const boot=()=>createMatrixHost({getContext:()=>ctx,storage:indexedStorage(idb),getSource:()=>({}),
  loadCatalog:async()=>catalog,persistSettings:async()=>{},persistMetadata:async()=>{},assertIdle:()=>{}})
const id='world.river',key='workshop:'+id,table=worldlineFormTableId(id,'port')
const edition=(version,{type='integer',extra=false,required=false}={})=>worldlinePackAsWorkshop({
  id,version,forms:[{id:'port',label:'渡口',fields:[
   {id:'fee',label:'渡资',type,required},...(extra?[{id:'note',label:'附记',type:'text'}]:[])
  ]}]
})
let host=boot(),workspace,service
const read=()=>host.readDatabase()
async function reopen(){
 host=boot()
 workspace=createWorldlineWorkspace()
 service=createWorkshopPackageService({
  assembler:createWorkshopAssembler({hostVersion:'0.2.0'}),
  store:{read:()=>host.readGlobalPreferences()},
  storyStore:{read},onProjection:projection=>workspace.replacePackages(projection.draft.worldlinePacks)
 })
 await service.refresh()
}
const saves=[],changes=[]
async function save(label,plan=undefined){
 plan??=await service.prepareSave({})
 assert.ok(plan.story)
 assert.equal(plan.changes.length,0)
 assert.deepEqual(plan.story.changes.map(x=>x.recordId),[key])
 const db=await host.commitDatabase({...plan.story,source:{kind:'workshop'}})
 await service.committed(null,db)
 assert.equal(db.revision,plan.story.expectedRevision+1)
 saves.push(label)
 changes.push(plan.story.schema.flatMap(t=>t.fields).length)
 return db
}
async function set(values,id){
 const db=await read()
 return host.commitDatabase({contextKey:db.contextKey,expectedRevision:db.revision,
  operationId:id,changes:[{tableId:table,recordId:'dock',values}]})
}
function row(db){return db.state.tables[table].dock.values}
const init=await host.ensureDatabase()
await reopen()
const first=edition('1.0.0')
await service.stage(first,'story')
assert.equal((await read()).revision,init.revision)
assert.equal(workspace.report().packages,0)
const db1=await save('install')
assert.equal(workspace.report().packages,1)
await service.stage(first,'story')
assert.equal(await service.prepareSave({}),null)
assert.equal((await read()).revision,db1.revision)
await assert.rejects(service.stage(edition('1.0.0',{extra:true}),'story'),{code:'WORKSHOP_VERSION_CONTENT'})
await set({fee:0},'set-zero')
await service.refresh()
await service.stage(edition('1.1.0',{extra:true}),'story')
const db2=await save('upgrade')
assert.equal(row(db2).fee,0)
assert.deepEqual(db2.state.schema[table].fields.slice(-1).map(f=>f.key),['note'])
assert.equal(service.list()[0].previous.pack.manifest.version,'1.0.0')
await set({note:'保留'},'set-note')
await reopen()
const prior=await read()
await service.stage(edition('1.2.0',{type:'text',extra:true}),'story')
await assert.rejects(service.prepareSave({}),{code:'WORLDLINE_SCHEMA_CONFLICT'})
assert.equal((await read()).revision,prior.revision)
assert.equal(workspace.packDefinitions()[0].version,'1.1.0')
service.discard()
await service.stage(edition('1.2.0',{extra:true,required:true}),'story')
const requiredPlan=await service.prepareSave({})
// Baseline divergence: required-only changes are absent from the schema plan.
assert.equal(requiredPlan.story.schema.length,0)
const db3=await save("required-only",requiredPlan)
assert.equal(workspace.packDefinitions()[0].forms[0].fields[0].required,true)
assert.equal(db3.state.schema[table].fields.find(f=>f.key==='fee').required,false)
await reopen()
assert.equal(workspace.packDefinitions()[0].forms[0].fields[0].required,true)
assert.equal((await read()).state.schema[table].fields.find(f=>f.key==='fee').required,false)
await assert.rejects(service.restorePrevious(key,'wrong'),{code:'WORKSHOP_RESTORE_STALE'})
await service.restorePrevious(key,service.list()[0].sourceDigest)
const restored=await save('restore')
assert.equal(workspace.packDefinitions()[0].version,'1.1.0')
assert.equal(row(restored).note,'保留')
service.setEnabled(key,false)
const disabled=await save('disable')
assert.equal(workspace.report().packages,0)
assert.equal(service.list().length,1)
assert.equal(row(disabled).fee,0)
service.setEnabled(key,true)
await save('enable')
assert.equal(workspace.report().packages,1)
service.remove(key)
const removed=await save('remove')
assert.equal(workspace.report().packages,0)
await reopen()
assert.equal(service.list().length,0)
assert.equal(workspace.report().packages,0)
const cold=await read()
assert.equal(cold.revision,removed.revision)
assert.equal(row(cold).fee,0)
assert.equal(row(cold).note,'保留')
assert(cold.state.schema[table].fields.some(f=>f.key==='note'))
console.log(JSON.stringify({saves,schemaFieldsPerSave:changes,repeatWrites:0,requiredOnly:{schemaChanges:0,
  mountedRequired:true,storedRequired:false,coldConfirmed:true},afterRemoval:{mounted:0,registered:0,rowRetained:true,zeroRetained:true}}))

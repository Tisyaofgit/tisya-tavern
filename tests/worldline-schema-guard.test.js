import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory} from 'fake-indexeddb'
import {indexedStorage} from '../engine/controller.mjs'
import {createMatrixHost} from '../engine/host.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {worldlineFormSchemas,missingWorldlineSchemas,ensureWorldlineSchemas} from '../engine/worldline-schema.mjs'
import {worldlinePackAsWorkshop} from '../engine/worldline-package.mjs'
import {createWorkshopAssembler} from '../engine/workshop-pack.mjs'
import {createWorkshopPackageService} from '../engine/workshop-service.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'

const conflict={code:'WORLDLINE_SCHEMA_CONFLICT'}
function pack(version='1.0.0'){
 return {id:'test.pier',version,forms:[
  {id:'pier',label:'渡口',fields:[
   {id:'fare',label:'渡资',type:'integer'},
   {id:'open',label:'开放',type:'boolean',required:true},
   {id:'season',label:'营业时间',type:'enum',options:['白昼','夜间']},
   {id:'destination',label:'目的地',type:'ref',ref:'pier'}
  ]},
  {id:'ship',label:'渡船',fields:[{id:'title',label:'船名',type:'text'}]}
 ]}
}
function installed(){
 const tables=worldlineFormSchemas(pack()),id=tables[0].id
 const state={schema:Object.fromEntries(tables.map(t=>[t.id,t])),
  tables:{[id]:{row:{values:{fare:0,open:false,season:null},states:{fare:'known',open:'known',season:'unknown'}}},[tables[1].id]:{}}}
 return {id,state}
}

test('changed requiredness, type, enumeration and reference targets never rewrite a populated definition',async()=>{
 const {state}=installed(),prior=structuredClone(state)
 let writes=0
 const db={read:async()=>({state,contextKey:'x',revision:7}),commit:async()=>{writes++}}
 for(const edit of [
  fields=>fields[0].required=true,
  fields=>fields[1].required=false,
  fields=>fields[0].type='number',
  fields=>fields[2].options.reverse(),
  fields=>fields[3].ref='ship',
  fields=>fields.push({id:'quota',type:'integer',label:'限额',required:true})
 ]){
  const next=pack('1.1.0')
  edit(next.forms[0].fields)
  await assert.rejects(ensureWorldlineSchemas(db,next),conflict)
 }
 assert.equal(writes,0)
 assert.deepEqual(state,prior)
})

test('presentation edits, equivalent reference spelling and retiring optional fields preserve stored rows',()=>{
 const {state}=installed(),before=structuredClone(state)
 const next=pack('1.1.0'),fields=next.forms[0].fields
 fields[3].ref='test.pier:pier'
 fields[0].label='渡船费'
 fields.splice(2,1)
 fields.reverse()
 assert.deepEqual(missingWorldlineSchemas(state,next),[])
 fields.push({id:'note',type:'text',label:'附记'})
 next.forms[1].fields.push({id:'length',type:'number',label:'船长',required:true})
 const plan=missingWorldlineSchemas(state,next)
 assert.deepEqual(plan.map(t=>t.fields.map(f=>f.key)),[['note'],['length']])
 assert.deepEqual(state,before)
 for(const t of plan)state.schema[t.id].fields.push(...t.fields)
 assert.deepEqual(missingWorldlineSchemas(state,next),[])
 assert.deepEqual(state.tables,before.tables)
})

test('installed malformed or conflicting facts are never silently reinterpreted as false',()=>{
 for(const edit of [
  table=>table.worldline_pack='test.different',
  table=>table.fields[2].required='false',
  table=>table.fields[2].read_only=true,
  table=>table.fields.push(structuredClone(table.fields[2])),
  table=>table.fields[4].options=['其他']
 ]){
  const {id,state}=installed()
  edit(state.schema[id])
  assert.throws(()=>missingWorldlineSchemas(state,pack()),conflict)
 }
})

test('an additive required field needs a proven empty target, while an unchanged declaration never reads rows',()=>{
 const {id,state}=installed(),next=pack('1.1.0')
 next.forms[0].fields.push({id:'condition',type:'text',label:'通行条件',required:true})
 const projected={schema:state.schema,worldlineOccupied:{}}
 assert.throws(()=>missingWorldlineSchemas(projected,next),conflict)
 projected.worldlineOccupied[id]=true
 assert.throws(()=>missingWorldlineSchemas(projected,next),conflict)
 projected.worldlineOccupied[id]=false
 assert.equal(missingWorldlineSchemas(projected,next)[0].fields[0].key,'condition')
 projected.tables=state.tables
 assert.throws(()=>missingWorldlineSchemas(projected,next),conflict,'actual records outrank a stale presence hint')
 Object.defineProperty(state.tables,id,{get(){assert.fail('unnecessary read')}})
 assert.deepEqual(missingWorldlineSchemas(state,pack()),[])
})

test('the real package reader verifies occupied and empty local tables without exposing the stored world',async t=>{
 const {id,state}=installed(),ctx={chatId:'world-check',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
 const host=createMatrixHost({getContext:()=>ctx,getSource:()=>({}),storage:indexedStorage(new IDBFactory()),
  loadCatalog:async()=>({tables:[]}),persistMetadata:async()=>true,persistSettings:async()=>true})
 t.after(()=>host.leaveChat())
 const engine=new Runtime()
 state.tables[id].row.metadata={note:'PRIVATE_STORY'}
 state.schema[id].fields[2].label='PRIVATE_LABEL'
 Object.assign(engine.data,state)
 await host.import({state:engine.data})
 const view=await host.readStoryPackages()
 assert.equal(view.state.worldlineOccupied[id],true)
 assert.equal(view.state.worldlineOccupied[Object.keys(state.schema)[1]],false)
 assert.equal(view.state.tables[id],undefined)
 assert.doesNotMatch(JSON.stringify(view),/PRIVATE/)
 assert.deepEqual(missingWorldlineSchemas(view.state,pack()),[])
 const next=pack('1.1.0')
 next.forms[0].fields[0].required=true
 assert.throws(()=>missingWorldlineSchemas(view.state,next),conflict)
})

test('an initial declaration with required fields installs once and never claims existing orphan records',async()=>{
 const state={tables:{},schema:{}},target=pack(),snapshot={state,contextKey:'blank',revision:1}
 let writes=0
 const db={read:async()=>structuredClone(snapshot),commit:async input=>{
  writes++
  for(const table of input.schema){state.schema[table.id]=table;state.tables[table.id]={}}
  return {revision:++snapshot.revision}
 }}
 assert.equal((await ensureWorldlineSchemas(db,target)).status,'committed')
 assert.equal((await ensureWorldlineSchemas(db,target)).status,'current')
 const [id]=Object.keys(state.schema)
 delete state.schema[id]
 state.tables[id].preserved={values:{fare:0}}
 await assert.rejects(ensureWorldlineSchemas(db,target),conflict)
 assert.equal(writes,1)
 assert.equal(state.tables[id].preserved.values.fare,0)
})

async function workspace(){
 const assembler=createWorkshopAssembler({hostVersion:'0.2.0'})
 const content=worldlinePackAsWorkshop(pack()),{sourceDigest}=await assembler.preflight(content)
 const values={owner_type:'workshop_pack',enabled:true,tag_config_json:JSON.stringify({pack:content,sourceDigest})}
 const global={contextKey:'global',revision:1,state:{tables:{T_PREF_SCOPES:{'workshop:test.pier':{values}}}}}
 const {id,state}=installed(),story={contextKey:'first',revision:3,state},published=[]
 const service=createWorkshopPackageService({assembler,store:{read:async()=>structuredClone(global)},
  storyStore:{read:async()=>structuredClone(story)},onProjection:result=>published.push(result.draft.worldlinePacks.length)})
 await service.refresh()
 return {service,global,id,story,published}
}

test('opening the same global world on a different story checks the actual local declarations before publication',async()=>{
 const {service,global,id,story,published}=await workspace()
 story.contextKey='another'
 const column=story.state.schema[id].fields.find(field=>field.key==='fare')
 column.required=true
 const before=structuredClone([global,story])
 await assert.rejects(service.refresh(),conflict)
 assert.deepEqual([global,story],before)
 assert.deepEqual(published,[1])
 assert.equal(service.releaseReport().blocked,1)
 column.required=false
 await service.refresh()
 assert.equal(service.releaseReport().code,'OK')
 assert.deepEqual(published,[1])
})

test('a conflicting workshop upgrade keeps the live package and its draft, records a safe reason, and can be discarded',async()=>{
 const {service,global,story,published}=await workspace(),before=structuredClone([global,story])
 const next=pack('1.1.0')
 next.forms[0].fields[0].required=true
 await service.stage(worldlinePackAsWorkshop(next))
 await assert.rejects(service.prepareSave({}),conflict)
 assert.equal(service.hasChanges(),true)
 assert.deepEqual([global,story],before)
 assert.deepEqual(published,[1])
 const release=safeRuntimeInspection({worldline:{release:service.releaseReport()}}).worldline.release
 assert.equal(release.code,conflict.code)
 assert.equal(release.blocked,1)
 assert.doesNotMatch(JSON.stringify(release),/pier|fare|first/)
 service.discard()
 assert.equal(service.list()[0].pack.manifest.version,'1.0.0')
 await service.stage(worldlinePackAsWorkshop(pack()))
 assert.equal(await service.prepareSave({}),null)
 assert.deepEqual(published,[1])
})

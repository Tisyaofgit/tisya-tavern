// Baseline behaviour, including known gaps. No existing data, browser, or model.
// node boundaries.mjs <clean-product-checkout>  (install product dev dependencies first)
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

if (!process.argv[2]) throw Error('Pass the product checkout')
const root=resolve(process.argv[2])
const expected='f3469974a8bad4752d06ae69730092b85ed3e702'
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
function verify(){
  assert.equal(git('rev-parse','HEAD'),expected)
  assert.equal(git('status','--porcelain','-uno'),'','Use a clean trusted checkout')
}
verify()
const load=path=>import(pathToFileURL(resolve(root,path)).href)
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {createMatrixHost}=await load('engine/host.mjs')
const {indexedStorage,NS}=await load('engine/controller.mjs')
const {readPersistentMatrixAtlas}=await load('tables/matrix-atlas-index.mjs')
const {characterOriginChanges}=await load('engine/character-identity.mjs')
const {createWorldlineConfigService,projectWorldlineConfig,readWorldlineConfig,worldlineChanges}=await load('engine/worldline-config.mjs')
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const report=result=>console.log(JSON.stringify(result))

// Reopen with a fresh product host and a fresh adapter over the same simulated disk.
// Count accepted CAS operations, not individual IndexedDB keys or reads.
const db=new IDBFactory()
const context={chatId:'fixture',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
let attempts=0,committed=0,refusing=false
function launch(){
  const storage=indexedStorage(db),commit=storage.commit
  storage.commit=async(...args)=>{
    attempts++
    if(refusing)return false
    const accepted=await commit(...args)
    if(accepted)committed++
    return accepted
  }
  return createMatrixHost({getContext:()=>context,getSource:()=>({}),storage,loadCatalog:async()=>catalog,
    persistMetadata:async()=>true,persistSettings:async()=>true,assertIdle:()=>{}})
}
const empty=await launch().ensureDatabase()
const owner=context.chatMetadata[NS].chat_uid
const disk=()=>indexedStorage(db).get(owner)
assert.ok(owner)
assert.ok(!empty.state.tables.X_ATLAS_META?.current)
const before=await disk(),start=committed,startAttempts=attempts
const sources=[]
function atlas(){
  const host=launch()
  return readPersistentMatrixAtlas({read:host.readDatabase,commit:input=>{
    assert.equal(input.source.lifecycle,'bootstrap')
    assert.equal(input.source.kind,'tisya-matrix-atlas-index')
    assert.equal(input.changes.length,0)
    sources.push(input.source.lifecycle)
    return host.commitDatabase(input)
  }})
}
refusing=true
await assert.rejects(atlas(),{code:'SAVE_CONFLICT'})
assert.equal(committed,start)
assert.equal(attempts,startAttempts+1)
assert.deepEqual(await disk(),before)
refusing=false
const first=await atlas()
assert.equal(first.data.revision,empty.revision+1)
assert.equal(committed,start+1)
const prepared=await disk()
assert.equal(prepared.state.tables.X_ATLAS_META.current.values.status,'archived')
const again=await atlas()
assert.equal(again.data.revision,first.data.revision)
assert.equal(committed,start+1)
assert.equal(attempts,startAttempts+2)
assert.deepEqual(sources,['bootstrap','bootstrap'])
assert.deepEqual(await disk(),prepared)
report({probe:'atlas',refusal:'SAVE_CONFLICT',failedWritePreservedBundle:true,
  firstReadCommits:1,coldReadCommits:0,revisionDelta:again.data.revision-empty.revision})

// Test a typed REF and a role reference inside a JSON field against the same entity.
const seeder=launch(),snapshot=await seeder.readDatabase()
const seed=await seeder.commitDatabase({
  operationId:'seed',expectedRevision:snapshot.revision,contextKey:snapshot.contextKey,
  changes:[{tableId:'T_CHAR_DOSSIER',recordId:'person',values:{name:'Sample'}},
    ...characterOriginChanges({entityId:'here',dossierId:'person',originId:'origin'})]
})
assert.ok(seed.state.tables.T_SYS_ENTITIES.here)
assert.ok(!seed.state.tables.T_SYS_ENTITIES.missing)
const save=async (name,patch)=>{
  const host=launch()
  const prior=await disk(),count=committed
  let requests=0
  const service=createWorldlineConfigService({read:host.readDatabase,readSettings:host.readWorldlineSettings,
    commit:input=>{requests++;return host.commitDatabase(input)}})
  const {config,contextKey}=await service.readSnapshot()
  let code='OK',projection='OK'
  try{await service.save({...config,...patch},{contextKey})}
  catch(e){if(!e.code)throw e;code=e.code}
  const reopened=await launch().readDatabase()
  const cold=readWorldlineConfig(reopened)
  const commits=committed-count
  assert.equal(reopened.revision,prior.local_revision+commits)
  if(!commits)assert.deepEqual(await disk(),prior)
  try{projectWorldlineConfig(reopened)}catch(e){if(!e.code)throw e;projection=e.code}
  const row={name,requests,commits,code,projection,target:cold.interaction_target_ref,role:cold.role_bindings.slot??''}
  report(row)
  return row
}
const missingRole='WORLDLINE_ROLE_BINDING_MISSING'
const good={target:'here',role:'here',projection:'OK'}
const bad={target:'here',role:'missing',projection:missingRole}
// These are observations to displace with positive regressions after the fix.
assert.deepEqual(await save('valid',{interaction_target_ref:'here',role_bindings:{slot:'here'}}),
  {name:'valid',requests:1,commits:1,code:'OK',...good})
if(process.argv.includes('--trial')){
  assert.deepEqual(await save('missing-typed',{interaction_target_ref:'missing'}),
    {name:'missing-typed',requests:0,commits:0,code:'WORLDLINE_TARGET_MISSING',...good})
  assert.deepEqual(await save('missing-json',{role_bindings:{slot:'missing'}}),
    {name:'missing-json',requests:0,commits:0,code:missingRole,...good})
  // Bypass the service to seed an invalid legacy row for the repair test.
  // This also shows the service-only overlay does not protect raw writes.
  const host=launch(),now=await host.readDatabase(),config=readWorldlineConfig(now)
  const prior=committed
  const stale={...config,revision:config.revision+1,role_bindings:{slot:'missing'}}
  await host.commitDatabase({operationId:'old-sample',expectedRevision:now.revision,
    contextKey:now.contextKey,changes:worldlineChanges(stale),source:{kind:'worldline-config'}})
  assert.equal(committed,prior+1)
  const reopened=await launch().readDatabase()
  assert.throws(()=>projectWorldlineConfig(reopened),{code:missingRole})
  report({probe:'direct-write',serviceBypassed:true,invalidRowPersisted:true})
  assert.deepEqual(await save('fix-json',{role_bindings:{slot:'here'}}),
    {name:'fix-json',requests:1,commits:1,code:'OK',...good})
}else{
assert.deepEqual(await save('missing-typed',{interaction_target_ref:'missing'}),
  {name:'missing-typed',requests:1,commits:0,code:'REFERENCE_MISSING',...good})
assert.deepEqual(await save('missing-json',{role_bindings:{slot:'missing'}}),
  {name:'missing-json',requests:1,commits:1,code:'OK',...bad})
assert.deepEqual(await save('fix-json',{role_bindings:{slot:'here'}}),
  {name:'fix-json',requests:0,commits:0,code:missingRole,...bad})
}
verify()

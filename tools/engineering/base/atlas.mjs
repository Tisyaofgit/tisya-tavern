// Synthetic author-only adapter. No host registration or access to user storage.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function atlasFixture(productRoot){
  if(!productRoot)throw Error('Pass a clean product checkout')
  const root=resolve(productRoot)
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
  assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
  assert.equal(git('status','--porcelain','-uno'),'')
  const load=file=>import(pathToFileURL(resolve(root,file)).href)
  const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
  const {createMatrixHost}=await load('engine/host.mjs')
  const {indexedStorage,NS}=await load('engine/controller.mjs')
  const {characterOriginChanges}=await load('engine/character-identity.mjs')
  const {indexedAtlas}=await load('tables/matrix-atlas-index.mjs')
  const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
  const context={chatId:'fixture',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
  const db=new IDBFactory()
  let writes=0,preparation
  function launch(writable){
    const storage=indexedStorage(db)
    const forbidden=()=>{throw Error('READ_CANNOT_WRITE')}
    const commit=storage.commit
    storage.set=forbidden
    storage.commit=writable?async(...args)=>{
      const accepted=await commit(...args)
      if(accepted)writes++
      return accepted
    }:forbidden
    return createMatrixHost({getContext:()=>context,getSource:()=>({}),storage,
      loadCatalog:async()=>catalog,persistMetadata:writable?async()=>true:forbidden,
      persistSettings:writable?async()=>true:forbidden,assertIdle:()=>{}})
  }
  // A fresh host and storage adapter per read. No ensureDatabase or implicit
  // bootstrap. Never export the author projection itself to the view.
  async function read(){
    const snapshot=await launch(false).readDatabase()
    const revision=snapshot?.revision??0
    const meta=snapshot?.state.tables.X_ATLAS_META?.current?.values
    const scope={...snapshot?.state.runtime?.scope,audience:'author'}
    if(meta?.status!=='archived'||meta.scope_key!==JSON.stringify(scope))
      return {ready:false,revision,count:0}
    const dossiers=indexedAtlas(snapshot).catalog().filter(row=>row.sourceTable==='T_CHAR_DOSSIER')
    return {ready:true,revision,count:dossiers.length}
  }
  async function seed(){
    const host=launch(true)
    const empty=await host.ensureDatabase()
    assert.ok(!empty.state.tables.X_ATLAS_META?.current)
    const id=context.chatMetadata[NS].chat_uid
    const disk=()=>indexedStorage(db).get(id)
    const before=await disk(),initial=writes
    assert.deepEqual(await read(),{ready:false,revision:empty.revision,count:0})
    assert.equal(writes,initial)
    assert.deepEqual(await disk(),before)
    // The ordinary business transaction already builds the index. Do not
    // issue a second bootstrap commit or count the entity and dossier twice.
    const result=await host.commitDatabase({
      operationId:'sample-person',expectedRevision:empty.revision,contextKey:empty.contextKey,
      changes:[{tableId:'T_CHAR_DOSSIER',recordId:'person',values:{name:'Synthetic sample'}},
        ...characterOriginChanges({entityId:'local',dossierId:'person',originId:'origin'})]
    })
    assert.equal(writes,initial+1)
    assert.ok(result.state.tables.T_SYS_ENTITIES.local)
    assert.equal(result.state.tables.X_ATLAS_META.current.values.status,'archived')
    return {ready:true,revision:result.revision,count:1}
  }
  const prepare=()=>preparation??=seed()
  return Object.freeze({read,prepare,stats:()=>({writes})})
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {read,prepare,stats}=await atlasFixture(process.argv[2])
  const unbound=await read()
  assert.deepEqual(unbound,{ready:false,revision:0,count:0})
  assert.deepEqual(stats(),{writes:0})
  const [expected,repeat]=await Promise.all([prepare(),prepare()])
  assert.deepEqual(expected,repeat)
  const prepared=stats()
  const first=await read(),reopened=await read()
  assert.deepEqual(first,expected)
  assert.deepEqual(reopened,first)
  assert.deepEqual(stats(),prepared)
  console.log(JSON.stringify({unbound,emptyIndexReadWrites:0,preparationWrites:prepared.writes,
    first,reopened,readWrites:stats().writes-prepared.writes}))
}

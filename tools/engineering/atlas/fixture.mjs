import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {loadTrial} from '../assembly/atlas-trial.mjs'
import {updateOnly} from '../store/write.mjs'

if(!process.argv[2])throw Error('Pass product checkout')
const root=resolve(process.argv[2])
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
assert.equal(git('rev-parse','HEAD'),'f3469974a8bad4752d06ae69730092b85ed3e702')
assert.equal(git('status','--porcelain'),'')
const load=p=>import(pathToFileURL(resolve(root,p)))
const {IDBFactory}=createRequire(resolve(root,'package.json'))('fake-indexeddb')
const {indexedStorage,NS,chatKey,captureMessages}=await load('engine/controller.mjs')
const old=await load('engine/host.mjs')
const {indexedAtlas}=await load('tables/matrix-atlas-index.mjs')
const {createMatrixAtlas,projectMatrixAtlasRecord}=await load('tables/matrix-atlas.js')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {normalizeIdentityName}=await load('engine/object-identity.mjs')
const {matrixFieldVisible,matrixRecordVisible,matrixRecordIndex}=await load('engine/prompt-boundary.mjs')
const {digest}=await load('engine/common.mjs')
const {Timeline}=await load('engine/timeline.mjs')
const {messageSignature}=await load('engine/message-identity.mjs')
const api={normalizeIdentityName,matrixRecordIndex,NS,chatKey,captureMessages,messageSignature,projectMatrixAtlasRecord,characterOrigin,matrixRecordVisible,matrixFieldVisible,digest,Timeline}
const {trial,overlay}=await loadTrial(root)
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'

const factory=new IDBFactory(),admin=indexedStorage(factory)
const update=await updateOnly(resolve(root,'engine/controller.mjs'))
const adapter=update(factory)
const launchFor=(ctx,version=trial,storage=admin)=>version.createMatrixHost({getContext:()=>ctx,storage,getSource:()=>({}),
 loadCatalog:async()=>catalog,persistMetadata:async()=>true,persistSettings:async()=>true,assertIdle:()=>{}})
const request=(snap,operationId,changes)=>({contextKey:snap.contextKey,expectedRevision:snap.revision,operationId,changes})
export {api,NS,trial,overlay,old,admin,adapter,launchFor,request,characterOriginChanges,indexedAtlas,
 createMatrixAtlas,projectMatrixAtlasRecord,D,E,R}

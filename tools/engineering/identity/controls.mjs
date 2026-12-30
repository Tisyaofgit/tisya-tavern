// Regression witness on the unmodified product. Only a disposable fake IDB.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {old,launchFor,request,characterOriginChanges,D,E,R} from '../atlas/fixture.mjs'
const {characterEntityForDossier}=await import(pathToFileURL(resolve(process.argv[2],'engine/character-identity.mjs')))
const ctx={chatId:'control',characterId:0,chatMetadata:{},chat:[],extensionSettings:{},saveChat:async()=>true}
const host=launchFor(ctx,old)
const seed=await host.ensureDatabase()
const rows=[1,2].flatMap(n=>[
 {tableId:D,recordId:'d'+n,values:{name:'角色'+n}},
 ...characterOriginChanges({entityId:'e'+n,dossierId:'d'+n,originId:'r'+n})])
const first=await host.commitDatabase(request(seed,'first',rows))
assert.equal(characterEntityForDossier(first.state,'d1'),'e1')
assert.equal(characterEntityForDossier(first.state,'d2'),'e2')
const bad=await host.commitDatabase(request(first,'link-only',[
 {tableId:R,recordId:'r2',values:{target_row_uuid:'d1'}}]))
assert.equal(bad.revision,first.revision+1)
const cold=await launchFor(ctx,old).readDatabase()
assert.equal(cold.state.tables[E].e2.values.name,'角色1')
assert.throws(()=>characterEntityForDossier(cold.state,'d1'),{code:'CHARACTER_IDENTITY_AMBIGUOUS'})
console.log(JSON.stringify({originalAcceptedLinkOnlyChange:true,ambiguousOnReopen:true}))

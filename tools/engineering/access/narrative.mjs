// Synthetic fixture against product f3469974. The stale-summary assertion documents
// the baseline discrepancy and must change after migration. Run npm ci in product first.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
if(!process.argv[2])throw Error('Provide the trusted product checkout path')
const path=part=>resolve(process.argv[2],part)
const load=part=>import(pathToFileURL(path(part+'.mjs')).href)
const {Window}=await import(pathToFileURL(createRequire(path('package.json')).resolve('happy-dom')).href)
const {historySendFixture}=await load('tests/fixtures/history-send')
const {createStoryIdentity,projectDatabaseIdentity}=await load('engine/identity')
const {characterOriginChanges}=await load('engine/character-identity')
const {worldlineChanges,defaultWorldlineConfig,WORLDLINE_SCHEMA,projectWorldlineConfig}=await load('engine/worldline-config')
const {worldAtlasData}=await load('engine/world-atlas-data')
const {renderPreferences}=await load('engine/preferences-ui')
const {host,ctx,send}=await historySendFixture()
const E='T_SYS_ENTITIES',D='T_CHAR_DOSSIER',e='actor-test',d='record-test'
const original='青松甲',edit='青松乙',viaForm='青松丙',marker='CANARY_DOSSIER_BODY_X1'
const database={read:()=>host.readDatabase(),commit:x=>host.commitDatabase(x)}
const identity=createStoryIdentity({config:host.config,getContext:()=>ctx,database})
const at=db=>({contextKey:db.contextKey,expectedRevision:db.revision})
const world={...defaultWorldlineConfig(),worldline_ref:'demo',user_ref:e,interaction_target_ref:e,
 focus_character_refs:[e,e],role_rules:[{entity_ref:e,presence:'present'}]}
await database.commit({...at(await database.read()),operationId:'make',schema:[WORLDLINE_SCHEMA],
 changes:[{tableId:D,recordId:d,values:{name:original,manifest:marker}},
 ...characterOriginChanges({entityId:e,dossierId:d,originId:'o'}),...worldlineChanges(world)],source:{kind:'worldline-config'}})
await identity.bind({dossierId:d})
function preferenceHeading(config){
 const win=new Window(),doc=win.document
 try{
  const el=(tag,text)=>Object.assign(doc.createElement(tag),{textContent:text??''})
  const body=el('section')
  doc.body.append(body)
  renderPreferences(doc,body,{config,el,changed(){},button:t=>el('button',t),input:()=>el('input'),
    field:(label,x)=>{const n=el('label',label);n.append(x);return n}})
  return body.querySelector('[data-avatar-summary] summary').textContent
 }finally{win.close()}
}
async function check(stage,name,summary=name){
 const db=await database.read(),config=host.config.read(),state=db.state
 const projected=projectWorldlineConfig(db),atlas=worldAtlasData(db)
 assert.deepEqual(projected.config.focus_character_refs,[e])
 assert.deepEqual(config.story.userBinding,{database:true,entityId:e,dossierId:d})
 assert.equal(state.tables[D][d].values.name,name)
 assert.equal(state.tables[E][e].states.name,'derived')
 assert.equal(state.tables[E][e].values.name,name)
 assert.equal(projected.interactionTarget.name,name)
 assert.equal(projectDatabaseIdentity(db,config.story.userBinding).name,name)
 assert.ok(atlas.ids.has(e))
 assert.equal(atlas.ids.get(e),atlas.ids.get(D+'#'+d))
 assert.deepEqual(atlas.rows.filter(x=>x.type==='person').map(x=>x.v.name),[name])
 const wire=(await send()).payload.messages.map(m=>m.content).join('\n')
 const count=x=>wire.split(x).length-1
 for(const x of ['<CharacterDossier>','主控绑定：@Ch01','【Ch01】'+name+'（完整版）',marker,'故事主角：'+name])
   assert.equal(count(x),1)
 for(const other of [original,edit,viaForm])if(other!==name)assert.equal(count(other),0)
 assert.equal(config.story.userName,summary)
 const heading=preferenceHeading(config)
 assert.equal(heading,'主控化身 · '+summary)
 assert.deepEqual(host.config.dialogueDisplay().playerDialogueNames,[summary])
 console.log({stage,focus:projected.config.focus_character_refs.length,bodyCount:count(marker),
   nameMentions:count(name),headingMatches:heading.endsWith(name),
   dialogueNameMatches:host.config.dialogueDisplay().playerDialogueNames.includes(name)})
 return db
}
const one=await check('bind',original)
const draft=await identity.previewEdit({dossierId:d,name:edit})
assert.deepEqual(draft.changes,[{tableId:D,recordId:d,values:{name:edit}}])
await identity.commitEdit(draft)
const two=await check('identity-edit',edit)
assert.equal(two.revision,one.revision+1)
await database.commit({...at(two),operationId:'rename-db',source:{kind:'test'},
 changes:[{tableId:D,recordId:d,values:{name:viaForm}}]})
const three=await check('database-edit',viaForm,edit)
assert.equal(three.revision,two.revision+1)

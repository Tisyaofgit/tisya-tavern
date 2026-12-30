// Product f3469974. Real form compiler, independent in-memory host and simulated preset assembly.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
if(!process.argv[2])throw Error('Pass the trusted product checkout path')
const path=part=>resolve(process.argv[2],part)
const load=part=>import(pathToFileURL(path(part)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {historySendFixture}=await load('tests/fixtures/history-send.mjs')
const {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges}=await load('tables/foundation/engine.js')
const {workshopActors}=await load('engine/workshop-actors.mjs')
const {heartScope}=await load('engine/heart-store.mjs')
const {characterEntityForDossier}=await load('engine/character-identity.mjs')
const {createStoryIdentity}=await load('engine/identity.mjs')
const {defaultWorldlineConfig,WORLDLINE_SCHEMA,worldlineChanges}=await load('engine/worldline-config.mjs')
const {verifyStory}=await load('engine/atelier/genesis-cast.mjs')
const {convertUnit}=await load('engine/mechanical_runtime.mjs')
const {compilePromptText}=await load('engine/config.mjs')
const D='T_CHAR_DOSSIER',Q='M_QUANTITIES',U='M_UNITS',E='T_SYS_ENTITIES'
const catalog=JSON.parse(readFileSync(path('engine/catalog.json'),'utf8'))
// Existing P01 validator checks an explicit Gregorian claim. It does not fill a missing age.
for(const [day,years]of [['2029-03-23',18],['2029-03-24',19]]){
 const draft={cells:{},linked:[0,0,0],extras:[],refDate:day}
 const base={name:'测试人物',birth_time:'2010-03-24',birth_precision:'day'}
 const claim=n=>verifyStory(draft,[],{...base,age_raw:'数值：'+n+'；单位：岁'})
 claim(years)
 assert.throws(()=>claim(years===19?18:19),/出生日期与年龄不符/)
 verifyStory(draft,[],base)
 assert.equal(Object.hasOwn(draft.cells,'age_raw'),false)
}
const state=initializeState(catalog)
const packet=prepareMatrixSheets({state},{operationId:'age-view',task:'main',mode:'revise'})
const form=(id,values)=>{
 const t=packet.catalog.templates.find(t=>t.id===id)
 return '【'+t.label+'／1】\n'+Object.entries(values).map(([k,v])=>t.fields.find(f=>f.key===k).row+'：'+v+' | P1').join('\n')
}
const name='星港来客',unit='潮年',mark='SYNTHETIC_AGE_DETAIL'
const cells=[form(D,{name,age_raw:'19 '+unit,manifest:mark}),form(U,{label:unit,dimension:'time',narrative:'当地记龄单位'})].join('\n')
const changes=acceptMatrixSheets(packet,{state},{blocks:{cells}}).proposal.matrix.changes
assert.equal(Object.keys(state.tables[D]??{}).length,0)
const memory=new Runtime(state)
applyMatrixChanges(memory,changes)
const d=Object.keys(memory.rows(D))[0]
const q=memory.rows(D)[d].values.age_raw
const u=memory.rows(Q)[q].values.unit_ref
assert.equal(memory.rows(U)[u].values.label,unit)
assert.equal(memory.rows(Q)[q].values.value,19)
assert.equal(memory.rows(Q)[q].values.owner_row_uuid,d)
assert.equal(Object.keys(memory.rows('M_UNIT_RATIOS')).length,0)
assert.throws(()=>convertUnit(19,u,'test-year-unit','time',[]),{code:'MISSING_CONVERSION'})
const entity=characterEntityForDossier(memory.data,d)
assert.ok(entity)
assert.equal(Object.keys(memory.rows(E)).length,1)
const {host,ctx,send}=await historySendFixture({initialState:memory.data})
const db={read:()=>host.readDatabase(),commit:r=>host.commitDatabase(r)}
const who=createStoryIdentity({config:host.config,getContext:()=>ctx,database:db})
const request=async (operationId,changes,schema=[])=>{
 const {contextKey,revision:expectedRevision}=await db.read()
 return db.commit({contextKey,expectedRevision,operationId,changes,schema,source:{kind:schema.length?'worldline-config':'test'}})
}
const world={...defaultWorldlineConfig(),worldline_ref:'demo',user_ref:entity,interaction_target_ref:entity,
 focus_character_refs:[entity,entity],role_rules:[{entity_ref:entity,presence:'present'}]}
await request('bind',[...worldlineChanges(world)],[WORLDLINE_SCHEMA])
await who.bind({dossierId:d})
async function check(age){
 const snap=await db.read()
 const profile=heartScope(snap).people.find(p=>p.entity===entity)
 const actor=workshopActors(snap.state,d)
 const {payload,accepted}=await send()
 const body=payload.messages.map(m=>m.content).join('\n')
 const section=body.match(/<CharacterDossier>[\s\S]*?<\/CharacterDossier>/)?.[0]||''
 assert.equal(accepted,true)
 assert.equal(body.split('<CharacterDossier>').length-1,1)
 assert.equal(body.split(mark).length-1,1)
 assert.equal(body.split('主控绑定：@Ch01').length-1,1)
 assert.ok(section.includes('年龄原值：'+age+' '+unit+'\n'))
 assert.ok(!section.includes(q)&&!section.includes(u))
 assert.equal(snap.state.tables[D][d].values.age_raw,q)
 assert.equal(snap.state.tables[Q][q].values.unit_ref,u)
 assert.equal(snap.state.tables[Q][q].values.value,age)
 // Capture the current discrepancy, not a target behavior.
 assert.equal(Object.hasOwn(actor,'age_raw'),false)
 assert.ok(profile.detail.endsWith(age+' 岁'))
 console.log({zero:age===0,workshopOmitsAge:true,statusForcesYears:true,requestUsesDeclaredUnit:true,archiveCopies:1})
}
await check(19)
await request('zero',[{tableId:Q,recordId:q,values:{value:0}}])
await check(0)

// Separate direct compiler check. It is not an end-to-end host macro test.
const token='{{tisya_material_character_archives}}'
const config=host.config.read()
const slots={tisya_user_name:name,tisya_material_character_archives:'A{{user}}B{{tisya_user_name}}C'}
assert.equal(compilePromptText('{{user}}',config,slots),name)
assert.equal(compilePromptText(token,config,slots),'A'+name+'B{{tisya_user_name}}C')
console.log({gregorianDates:2,missingConversionRejected:true,userExpandedInsideSlot:true,nestedTisyaExpanded:false})

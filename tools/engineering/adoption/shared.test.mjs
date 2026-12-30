import assert from 'node:assert/strict'
import test from 'node:test'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {sharedProfile} from './shared.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=file=>import(pathToFileURL(resolve(root,'engine',file+'.mjs')))
const {initializeState}=await load('materials')
const {Runtime}=await load('runtime')
const {characterOrigin,characterOriginChanges}=await load('character-identity')
const {projectSharedCharacters,portableCharacterField}=await load('shared-character-directory')
const {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible}=await load('prompt-boundary')
const {digest}=await load('common')
const api={characterOrigin,projectSharedCharacters,portableCharacterField,matrixRecordIndex,
 matrixRecordVisible,matrixFieldVisible,digest}
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES',X='X_RECORD_META'
const scope={session_ref:'crossing',branch_ref:'main',owner_ref:'contractor',world_ref:'river'}
const product=initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8')),scope)
const engine=new Runtime(product)
for(const id of ['east','west']){
 engine.newRecord(D,{name:'阿宁',voice:id==='east'?'沉静':'明亮',true_name:'PRIVATE',true_name_lock:'L3',
  public_identity:'LOCAL_ONLY',scene_personality_desc:'先听人讲完'},'d-'+id)
 for(const c of characterOriginChanges({entityId:id,dossierId:'d-'+id,originId:'r-'+id}))
  engine.newRecord(c.tableId,c.values,c.recordId)
 engine.set([E,id,'name',[]],'阿宁','derived')
}
const pick=all=>Object.fromEntries([D,E,R,X].map(id=>[id,all[id]]))
const base={local_revision:7,journal:{scope},state:{
 schema:pick(engine.data.schema),tables:pick(engine.data.tables),runtime:{scope}}}
const setup=()=>({owner:'origin',bundle:structuredClone(base),api,current:()=>true,grant:()=>true,entityId:'east'})
const denied=args=>assert.throws(()=>sharedProfile(args),{code:'SHARED_PROFILE_DENIED',message:'SHARED_PROFILE_DENIED'})

test('shared people retain distinct owners and dossier IDs, ignoring copies of the display name',()=>{
 const args=setup(),original=structuredClone(args.bundle)
 const p=sharedProfile(args)
 assert.deepEqual(p,{namespace:'shared',sourceId:digest(['origin','d-east']),version:7,
  fields:{name:'阿宁',voice:'沉静',scene_personality_desc:'先听人讲完'}})
 assert.doesNotMatch(JSON.stringify(p),/PRIVATE|LOCAL_ONLY|d-east|crossing|river|contractor|origin/)
 const other=sharedProfile({...args,entityId:'west'})
 assert.notEqual(p.sourceId,other.sourceId)
 assert.equal(other.fields.voice,'明亮')
 assert.notEqual(p.sourceId,sharedProfile({...args,owner:'another'}).sourceId)
 p.fields.name='别名'
 assert.deepEqual(args.bundle,original)
 denied({...args,entityId:'阿宁'})
 denied({...args,entityId:'d-east'})
})

test('a source rename keeps its reference and projections read only the selected current dossier',()=>{
 const args=setup(),before=sharedProfile(args)
 const {tables}=args.bundle.state
 tables[D]['d-east'].values.name=tables[E].east.values.name='白洲'
 args.bundle.local_revision++
 let calls=0
 const traced={...api,projectSharedCharacters(owner,bundle,selection){
  calls++
  assert.deepEqual([...selection],[['d-east',{entityId:'east'}]])
  return projectSharedCharacters(owner,bundle,selection)
 }}
 const after=sharedProfile({...args,api:traced})
 assert.equal(calls,1)
 assert.equal(after.sourceId,before.sourceId)
 assert.equal(after.version,8)
 assert.equal(after.fields.name,'白洲')
 const stale={...api,projectSharedCharacters:()=>[{dossierId:'d-east',entityId:'east',values:before.fields}]}
 denied({...args,api:stale})
})

test('a locked name never leaves through a display or a portable field, and current or calculated fields stay local',()=>{
 const args=setup(),{schema,tables}=args.bundle.state
 const row=tables[D]['d-east'],sample='PＲＩ ＶＡＴＥ'
 row.values.voice='听说他叫'+sample
 schema[D].fields.push({key:'current_thought',type:'TEXT'})
 row.values.current_thought='CANARY'
 row.states.current_thought='known'
 row.values.life_stage='幼年'
 row.states.life_stage='known'
 row.values.fears='CANARY'
 row.states.fears='known'
 row.formulas.fears='local'
 row.states.scene_personality_desc='derived'
 assert.match(projectSharedCharacters(args.owner,args.bundle)[0].values.voice,/听说/)
 assert.deepEqual(sharedProfile(args).fields,{name:'阿宁'})
 row.values.name=tables[E].east.values.name=sample
 denied(args)
})

test('grants apply separately from reader visibility, and late failures return only a fixed code',()=>{
 const args=setup()
 assert.deepEqual(sharedProfile({...args,grant:k=>k==='name'}).fields,{name:'阿宁'})
 denied({...args,grant:k=>k!=='name'})
 denied({...args,grant:()=>{throw Error('CANARY')}})
 let n=0
 denied({...args,current:()=>++n===1})
 let voice=0
 denied({...args,grant:k=>k!=='voice'||++voice===1})
 args.bundle.state.schema[D].fields.find(f=>f.key==='voice').lock_level='L3'
 assert.equal(sharedProfile(args).fields.voice,undefined)
 args.bundle.state.tables[D]['d-east'].values.lock_level='L3'
 denied(args)
})

test('broken links, duplicate owners, inconsistent scope and missing source metadata fail closed',()=>{
 for(const edit of [
  t=>{t[R]['r-east'].values.owner_row_uuid='west'},
  t=>{t[R]['r-west'].values.target_row_uuid='d-east'},
  t=>{t[E].east.values.origin_record_ref='r-west'},
  t=>{t[E].west.values.origin_record_ref='r-east'},
  t=>{t[D]['d-east'].values.entity_ref='west'},
  t=>{t[E].east.states.name='known'},
  t=>{t[D]['d-east'].values.scope_branch_id='other'},
  t=>{t[X]={}},
  t=>{delete t[R]['r-east']}
 ]){
  const args=setup()
  edit(args.bundle.state.tables)
  denied(args)
 }
 const args=setup()
 args.bundle.journal.scope={...scope,world_ref:'ocean'}
 denied(args)
})

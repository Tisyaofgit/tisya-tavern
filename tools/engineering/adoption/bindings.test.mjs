import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {bindingRoster} from './bindings.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=file=>import(pathToFileURL(resolve(root,'engine',file+'.mjs')))
const {createConfiguration,identitySlots}=await load('config')
const {Runtime}=await load('runtime')
const {initializeState}=await load('materials')
const {createStoryIdentity,projectDatabaseIdentity}=await load('identity')
const {characterOrigin,characterOriginChanges}=await load('character-identity')
const {matrixFieldVisible,matrixRecordIndex,matrixRecordVisible}=await load('prompt-boundary')
const api={matrixFieldVisible,matrixRecordIndex,matrixRecordVisible,characterOrigin}
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
const local=id=>({database:true,entityId:id,dossierId:'card-'+id})
const a=local('a'),b=local('b')
const denied={code:'PERSON_BINDING_UNAVAILABLE',message:'PERSON_BINDING_UNAVAILABLE'}
const host={world_ref:'shore',session_ref:'boat',branch_ref:'east',owner_ref:'host'}
const e=new Runtime(initializeState(catalog,host))
for(const {entityId,dossierId} of [a,b]){
 e.newRecord(D,{name:'阿宁',voice:entityId==='a'?'低声':'高声'},dossierId)
 for(const c of characterOriginChanges({entityId,dossierId,originId:'link-'+entityId}))
  e.newRecord(c.tableId,c.values,c.recordId)
 e.set([E,entityId,'name',[]],'阿宁','derived')
}
const initial={state:e.data,contextKey:'owner-a',revision:3}
const query=(overrides={})=>bindingRoster({snapshot:initial,scope:{...host,audience:'reader'},binding:a,focus:[b,a,b],
 api,purpose:'roster',current:()=>true,grant:()=>true,fields:['name','voice'],...overrides})

test('native local binding writes configuration once and rereads the selected origin after a local rename',async()=>{
 const ctx={chatId:'shore',characterId:0,chatMetadata:{},extensionSettings:{}}
 let saves=0,snapshot=initial
 const getContext=()=>ctx
 const config=createConfiguration({getContext,persist:async()=>{saves++;return true}})
 const database={read:async()=>snapshot,commit:async()=>assert.fail('unexpected database write'),
  listSharedCharacters:async()=>assert.fail('unexpected second import')}
 const roles=createStoryIdentity({config,database,getContext,getHelper:()=>null})
 await assert.rejects(roles.bind({...a,entityId:b.entityId}),/实体引用不匹配/)
 assert.equal(saves,0)
 await roles.bind(a)
 assert.equal(saves,1)
 const before=config.read(),binding=before.story.userBinding
 assert.deepEqual(binding,a)
 const changed=new Runtime(snapshot.state)
 changed.set([D,a.dossierId,'name',[]],'白洲')
 changed.set([E,a.entityId,'name',[]],'白洲','derived')
 snapshot={...snapshot,state:changed.data,revision:4}
 assert.equal(projectDatabaseIdentity(snapshot,binding).name,'白洲')
 assert.equal((await identitySlots(ctx,config.read(),'',snapshot)).tisya_user_name,'白洲')
 assert.deepEqual(await query({snapshot,binding,focus:[b,binding]}),{
  revision:4,items:[{name:'白洲',voice:'低声'},{name:'阿宁',voice:'高声'}],positions:[0,1,0]})
 assert.equal(saves,1)
 assert.deepEqual(config.read(),before)
})

test('one metadata pass and one lookup per distinct local person preserve all positions, even for identical labels',async()=>{
 let indexes=0,lookups=0
 const probe={...api,matrixRecordIndex(state){indexes++;return matrixRecordIndex(state)},
  characterOrigin(...args){lookups++;return characterOrigin(...args)}}
 const before=structuredClone(initial)
 const result=await query({api:probe,fields:['name','name']})
 assert.deepEqual(result,{revision:3,items:[{name:'阿宁'},{name:'阿宁'}],positions:[0,1,0,1]})
 assert.equal(indexes,1)
 assert.equal(lookups,2)
 assert.deepEqual(initial,before)
})

test('the focus slot cannot borrow main-only fields, even for the same person or another slot in the list',async()=>{
 const grant=(role,id,field,purpose,index)=>purpose==='roster'&&id==='a'&&
  (role==='main'||index===0||field==='name')
 await assert.rejects(query({focus:[a,a],grant}),denied)
 assert.deepEqual(await query({focus:[a,a],grant,fields:['name']}),
  {revision:3,items:[{name:'阿宁'}],positions:[0,0,0]})
 await assert.rejects(query({focus:[a],purpose:'phone',grant}),denied)
 await assert.rejects(query({focus:[a],fields:['true_name']}),denied)
 await assert.rejects(query({focus:[a],fields:['row_uuid']}),denied)
})

test('wrong history, stale selections, incomplete origins and hidden data fail without a partial roster',async()=>{
 const scope={...host,audience:'reader'}
 for(const invalid of [{branch_ref:'other'},{world_ref:'other'},{owner_ref:'other'},{audience:'character'}])
  await assert.rejects(query({scope:{...scope,...invalid}}),denied)
 for(const focus of [[{...a,dossierId:'card-b'}],[{...b,dossierId:'card-a'}],['阿宁'],[local('absent')]])
  await assert.rejects(query({focus}),denied)
 const snapshot=structuredClone(initial)
 snapshot.state.tables[R]['link-b'].values.target_row_uuid=a.dossierId
 await assert.rejects(query({snapshot}),denied)
 const hidden=structuredClone(initial)
 hidden.state.tables[D][b.dossierId].values.lock_level='D'
 await assert.rejects(query({snapshot:hidden}),denied)
 const missing=structuredClone(initial)
 missing.state.tables.X_RECORD_META={}
 await assert.rejects(query({snapshot:missing}),denied)
 const borrowed=structuredClone(initial)
 borrowed.state.tables[E].b.values.origin_record_ref='link-a'
 await assert.rejects(query({snapshot:borrowed,focus:[]}),denied)
 const locked=structuredClone(initial)
 Object.assign(locked.state.tables[D][a.dossierId].values,{true_name_lock:'D',true_name:'CANARY',voice:'CANARY'})
 await assert.rejects(query({snapshot:locked}),denied)
})

test('permission expiry while awaiting the field query invalidates all positions',async()=>{
 let live=true
 const pending=query({current:()=>live})
 live=false
 await assert.rejects(pending,denied)
 let reader=true
 const pendingGrant=query({grant:()=>reader})
 reader=false
 await assert.rejects(pendingGrant,denied)
 const focus=[a],selected=query({focus})
 focus[0]=b
 await assert.rejects(selected,denied)
})

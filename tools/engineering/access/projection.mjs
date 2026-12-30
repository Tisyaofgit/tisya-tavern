// Design fixture, never loaded by the product. Holds a fixed, validated set of origin links.
// Only names change for linked people. Unlinked records also exercise create/delete/recreate.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
if(!process.argv[2])throw Error('Pass product checkout as first argument')
const path=file=>resolve(process.argv[2],file)
const load=file=>import(pathToFileURL(path(file)).href)
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {characterOriginValues,characterEntityForDossier}=await load('engine/character-identity.mjs')
const {indexedAtlas,updateMatrixAtlasIndex}=await load('tables/matrix-atlas-index.mjs')
const {createMatrixAtlas}=await load('tables/matrix-atlas.js')
const catalog=JSON.parse(readFileSync(path('engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',R='M_FIELD_REFERENCES'
let runtime=new Runtime(initializeState(catalog,{world_ref:'test',branch_ref:'first'}))
const reverse=new Map()
for(let i=0;i<5;i++){
 const dossier='d'+i,entity='e'+i,ref='link-'+i
 runtime.newRecord(D,{name:'原'+i},dossier)
 runtime.newRecord(R,characterOriginValues(entity,dossier),ref)
 runtime.newRecord(E,{kind:'character',origin_record_ref:ref},entity)
 runtime.set([E,entity,'name',[]],'原'+i,'derived')
 reverse.set(dossier,entity)
}
for(const [id,entity]of reverse)assert.equal(characterEntityForDossier(runtime.data,id),entity)
updateMatrixAtlasIndex(runtime,{changes:[],operationId:'baseline',revision:0})
const snapshot=()=>({state:runtime.data,revision:runtime.data.runtime.revision})
const items=atlas=>atlas.catalog().filter(x=>x.sourceTable===D||x.sourceTable===E)
  .map(x=>[x.id,x.keys,x.paths]).sort(([a],[b])=>a.localeCompare(b))
function compare(){
 const db=snapshot()
 assert.deepEqual(items(indexedAtlas(db)),items(createMatrixAtlas(db)))
}
const row=(recordId,name)=>({tableId:D,recordId,values:{name}})
const del=recordId=>({tableId:D,recordId,remove:true})
function project(op,changes,fail=false){
 return runtime.transaction(op,{changes},()=>{
   const dirty=new Map()
   function touch(t,id){
     dirty.set(JSON.stringify([t,id]),{tableId:t,recordId:id})
   }
   for(const c of changes){
     const {tableId:t,recordId:id}=c
     assert.equal(t,D)
     if(c.remove)runtime.removeRecord(t,id)
     else if(runtime.rows(t)[id])runtime.set([t,id,'name',[]],c.values.name)
     else runtime.newRecord(t,c.values,id)
     touch(t,id)
   }
   let derived=0
   for(const {recordId:id}of [...dirty.values()]){
     const entity=reverse.get(id)
     if(!entity)continue
     if(!runtime.rows(D)[id])throw Error('UNRESOLVED_ORIGIN')
     const name=runtime.record(D,id).values.name
     if(runtime.record(E,entity).values.name!==name){
       runtime.set([E,entity,'name',[]],name,'derived')
       touch(E,entity)
       derived++
     }
   }
   const final=[...dirty.values()].map(c=>({...c,remove:!runtime.rows(c.tableId)[c.recordId]}))
   updateMatrixAtlasIndex(runtime,{changes:final,operationId:op,revision:runtime.data.runtime.revision+1})
   if(fail)throw Error('SIMULATED_LAST_STEP')
   return {targets:final.length,derived}
 })
}
compare()
const run=[
 [[row('d0','一')],2,1],
 [[row('d0','二'),row('d0','三')],2,1],
 [[row('d0','三')],1,0],
 [[del('d0'),row('d0','四')],2,1],
 [[row('d0','五'),row('d1','六')],4,2],
 [[row('tmp','创')],1,0],
 [[del('tmp'),row('tmp','再建')],1,0],
 [[row('tmp','改'),del('tmp')],1,0],
 [[row('tmp','新'),del('tmp')],1,0],
 [[row('tmp','又新'),del('tmp'),row('tmp','保留')],1,0]
]
for(const [i,[changes,targets,derived]]of run.entries()){
 const id='edit-'+i,receipt=project(id,changes)
 assert.equal(receipt.status,'COMMITTED',JSON.stringify(receipt.error))
 assert.deepEqual(receipt.result,{targets,derived})
 compare()
 const revision=runtime.data.runtime.revision
 runtime=new Runtime(JSON.parse(JSON.stringify(runtime.data)))
 compare()
 assert.equal(project(id,changes).status,'REPLAY')
 assert.equal(runtime.data.runtime.revision,revision)
 compare()
}
for(const [batch,fail]of [[[row('d0','停')],true],[[del('d1')],false]]){
 const before=JSON.stringify(runtime.data.tables),rev=runtime.data.runtime.revision
 const tx=project('fail-'+fail,batch,fail)
 assert.equal(tx.status,'FAILED')
 assert.match(tx.error.message,fail?/SIMULATED_LAST_STEP/:/UNRESOLVED_ORIGIN/)
 assert.equal(JSON.stringify(runtime.data.tables)===before,true)
 assert.equal(runtime.data.runtime.revision,rev)
 compare()
}
console.log(JSON.stringify({cases:run.length,reopens:run.length,replays:run.length,rollbacks:2,derivedOnFirst:1}))

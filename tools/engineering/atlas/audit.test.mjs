// Run from the product checkout or point TISYA_PRODUCT at that checkout.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {auditAtlas,inspectAtlas} from './audit.mjs'

const load=path=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',path)))
const {Runtime}=await load('engine/runtime.mjs')
const {projectMatrixAtlasRecord}=await load('tables/matrix-atlas.js')
const {updateMatrixAtlasIndex}=await load('tables/matrix-atlas-index.mjs')
const check=(s,options={})=>auditAtlas(s,{projectMatrixAtlasRecord,audience:'author',...options})
const fresh=()=>{
 const e=new Runtime()
 e.registerTable('ACTOR',[{key:'name',type:'TEXT'},{key:'friend',type:'REF',ref:'ACTOR'}])
 e.newRecord('ACTOR',{name:'PRIVATE_NAME'},'a')
 e.newRecord('ACTOR',{name:'B',friend:'a'},'b')
 updateMatrixAtlasIndex(e,{operationId:'base',revision:1})
 e.set('ACTOR#a.name','PRIVATE_EDIT')
 updateMatrixAtlasIndex(e,{operationId:'edit',revision:2,changes:[{tableId:'ACTOR',recordId:'a'}]})
 return {state:e.data,revision:3,contextKey:'PRIVATE_CONTEXT'}
}
const clean={code:'OK',checked:2,missing:0,extra:0,damaged:0,fields:0,links:0,different:0}
const unavailable={...clean,code:'ATLAS_AUDIT_UNAVAILABLE',checked:0}
const divergent=diff=>({...clean,code:'ATLAS_INDEX_DIVERGENCE',different:1,...diff})

test('compare one author snapshot without rewriting old revisions, state or receipts',()=>{
 const s=fresh(),before=structuredClone(s)
 assert.equal(s.state.tables.X_ATLAS_INDEX['ACTOR#b'].values.source_revision,1)
 assert.equal(s.state.tables.X_ATLAS_META.current.values.source_revision,2)
 assert.deepEqual(check(s),clean)
 assert.deepEqual(s,before)
})
test('distinguish missing and extra physical rows, including narrowed visibility',()=>{
 const s=fresh()
 delete s.state.tables.X_ATLAS_INDEX['ACTOR#a']
 s.state.tables.ACTOR.b.metadata.phone_projection=true
 assert.deepEqual(check(s),divergent({missing:1,extra:1,different:2}))
})
test('count malformed payloads, wrong owner keys and unproven future revisions as damaged',()=>{
 for(const patch of [{payload:'{'},{payload:'{}'},{source_table:'OTHER'},{source_revision:3},{status:'preparing'}]){
  const s=fresh()
  Object.assign(s.state.tables.X_ATLAS_INDEX['ACTOR#a'].values,patch)
  assert.deepEqual(check(s),divergent({damaged:1}))
 }
})
test('a bad edge is visible even when both names match. Two differences on one key count once',()=>{
 const s=fresh(),v=s.state.tables.X_ATLAS_INDEX['ACTOR#b'].values
 const row=JSON.parse(v.payload)
 row.paths[0].id='ACTOR#b'
 v.payload=JSON.stringify(row)
 assert.deepEqual(check(s),divergent({links:1}))
 row.keys.name='PRIVATE_WRONG'
 v.payload=JSON.stringify(row)
 assert.deepEqual(check(s),divergent({links:1,fields:1}))
})
test('reject missing or conflicting evidence without identifying private data',()=>{
 const s=fresh()
 for(const options of [{audience:'reader'},{expectedContext:'OTHER'},{expectedRevision:1},
  {projectMatrixAtlasRecord:()=>{throw Error('PRIVATE')}}])assert.deepEqual(check(s,options),unavailable)
 for(const mutate of [
  x=>{x.state.runtime.scope.world_ref='foreign'},
  x=>{x.state.runtime.scope.audience='reader'},
  x=>{x.state.tables.X_ATLAS_META.current.values.source_revision=4},
  x=>{delete x.state.tables.X_ATLAS_INDEX},
  x=>{delete x.state.tables.X_ATLAS_META},
  x=>{delete x.state.schema.ACTOR}
 ]){
  const copy=structuredClone(s)
  mutate(copy)
  assert.deepEqual(check(copy),unavailable)
 }
})

test('maintenance gets only visible source coordinates, with no partial targets on failed proof',()=>{
 const s=fresh(),options={audience:'author',projectMatrixAtlasRecord}
 delete s.state.tables.X_ATLAS_INDEX['ACTOR#a']
 s.state.tables.ACTOR.b.values.name='PRIVATE_CHANGED_AGAIN'
 const {report,targets}=inspectAtlas(s,options)
 assert.deepEqual(report,divergent({fields:1,missing:1,different:2}))
 assert.deepEqual(targets,[{tableId:'ACTOR',recordId:'a'},{tableId:'ACTOR',recordId:'b'}])
 assert.deepEqual(inspectAtlas(s,{...options,audience:'reader'}),{report:unavailable,targets:[]})
 s.state.tables.ACTOR.b.metadata.phone_projection=true
 assert.deepEqual(inspectAtlas(s,options),{report:divergent({missing:1,extra:1,different:2}),targets:targets.slice(0,1)})
 delete s.state.tables.ACTOR.b.states
 assert.deepEqual(inspectAtlas(s,options),{report:unavailable,targets:[]})
})
test('the unified data block contains only safe counts, rejects stale completions and never mutates the snapshot',async()=>{
 const {diagnosticReader}=await import('./diagnostics.mjs')
 const {collectInspectionReport,safeDataInspection}=await load('inspection-report.js')
 const s=fresh()
 const api={},options={projectMatrixAtlasRecord,audience:'author'}
 let valid=true,obtain=()=>s
 const readData=diagnosticReader({safeDataInspection,obtain:()=>obtain(),current:()=>valid,options,api})
 const read=async()=> (await collectInspectionReport({readData})).data
 const before=structuredClone(s)
 const available=await read()
 assert.deepEqual(available.report.atlas,{status:'available',report:{...clean,origins:0}})
 assert.doesNotMatch(JSON.stringify(available),/PRIVATE|ACTOR|CANARY/)
 assert.deepEqual(s,before)
 delete s.state.tables.X_ATLAS_INDEX['ACTOR#a']
 const issue=(await read()).report.atlas
 assert.equal(issue.status,'error')
 assert.equal(issue.report.missing,1)
 s.state.schema.M_FIELD_REFERENCES={fields:[],program_owned:true}
 s.state.tables.M_FIELD_REFERENCES={PRIVATE_ID:{values:{owner_field:'origin_record_ref',target_table:'T_CHAR_DOSSIER'}}}
 const invalid=(await read()).report.atlas
 assert.equal(invalid.report.code,'ATLAS_ORIGIN_INVALID')
 assert.doesNotMatch(JSON.stringify(invalid),/PRIVATE|ACTOR/)
 obtain=()=>undefined
 assert.equal((await read()).report.atlas.status,'unavailable')
 const empty=fresh()
 empty.state.tables.ACTOR={}
 empty.state.tables.X_ATLAS_INDEX={}
 obtain=()=>empty
 assert.equal((await read()).report.atlas.status,'empty')
 let finish
 obtain=()=>new Promise(resolve=>{finish=resolve})
 const stalled=(await collectInspectionReport({readData,timeout:5})).data
 assert.equal(stalled.status,'timeout')
 finish(s)
 assert.equal(stalled.report,null)
 obtain=()=>{valid=false;return s}
 assert.deepEqual((await read()).report.atlas,{status:'unavailable',report:null})
})

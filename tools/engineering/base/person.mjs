// In-memory author fixture for the product's real form parser. No user storage.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const E='T_SYS_ENTITIES', R='M_FIELD_REFERENCES', D='T_CHAR_DOSSIER'
const Q='M_QUANTITIES', U='M_UNITS', META='X_RECORD_META'
const known=value=>value==='known'||value==='derived'
const text=value=>typeof value==='string'&&value.trim().length>0

export async function personFixture(root){
  if(!root)throw Error('Pass a clean product checkout')
  const load=path=>import(pathToFileURL(resolve(root,path)).href)
  const {initializeState}=await load('engine/materials.mjs')
  const {Runtime}=await load('engine/runtime.mjs')
  const {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges}=await load('tables/foundation/engine.js')
  const {characterEntityForDossier,characterOrigin}=await load('engine/character-identity.mjs')
  const {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible}=await load('engine/prompt-boundary.mjs')

  const draft=initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8')))
  const packet=prepareMatrixSheets({state:draft},{operationId:'person-fields',task:'main',mode:'revise'})
  const form=(id,values)=>{
    const template=packet.catalog.templates.find(t=>t.id===id)
    const rows=Object.entries(values).map(([k,v])=>template.fields.find(f=>f.key===k).row+'：'+v+' | P1')
    return '【'+template.label+'／1】\n'+rows.join('\n')
  }
  const cells=[form(D,{name:'青禾',age_raw:'0 潮年',manifest:'SYNTHETIC_PRIVATE'}),
    form(U,{label:'潮年',dimension:'time',narrative:'当地记龄单位'})].join('\n')
  const {changes}=acceptMatrixSheets(packet,{state:draft},{blocks:{cells}}).proposal.matrix
  const runtime=new Runtime(draft)
  applyMatrixChanges(runtime,changes)
  const state=runtime.data
  state.runtime.scope.audience='author'
  const [dossierId]=Object.keys(state.tables[D])
  const entityId=characterEntityForDossier(state,dossierId)
  const quantityId=state.tables[D][dossierId].values.age_raw
  const unitId=state.tables[Q][quantityId].values.unit_ref

  // Only the fixture's trusted author context can call this projection. The host
  // must already have verified context, revision and completeness of metadata.
  function select(snapshot,id,field){
    if(!text(id)||(field!=='name'&&field!=='age'))return null
    const scope=snapshot?.runtime?.scope, tables=snapshot?.tables
    if(scope?.audience!=='author'||!tables?.[META]||!snapshot.schema)return null
    const meta=matrixRecordIndex(snapshot)
    function read(table,key,column){
      if(!text(key)||!Object.hasOwn(tables[table]??{},key))return null
      const row=tables[table][key]
      const spec=snapshot.schema[table]?.fields?.find(f=>f.key===column)
      if(!spec||spec.lock_level||!row?.values||row.values.lock_level||
          !known(row.states?.[column])||!Object.hasOwn(row.values,column))return null
      const recordMeta=meta.get(table+'#'+key)
      for(const [ref,coord] of [['world_ref','scope_world_id'],['session_ref','scope_session_id'],['branch_ref','scope_branch_id']]){
        if(!scope[ref]&&[row.values[coord],recordMeta?.[coord]].some(v=>v&&v!=='GLOBAL'))return null
      }
      if(!matrixRecordVisible(snapshot,table,key,scope,meta)||
          !matrixFieldVisible(spec,row,scope,table,snapshot,key))return null
      return row.values[column]
    }
    if(read(E,id,'kind')!=='character')return null
    const originId=read(E,id,'origin_record_ref')
    if(!text(originId)||read(R,originId,'resolution_status')!=='resolved'||
       read(R,originId,'reference_kind')!=='record')return null
    // A scalar forward link suffices. Do not traverse unrelated references.
    const origin=characterOrigin({tables:{[E]:{[id]:tables[E][id]},[R]:{[originId]:tables[R][originId]}}},id,read)
    if(!origin)return null
    const d=origin.dossierId
    if(field==='name'){
      const name=read(D,d,'name')
      return text(name)?name:null
    }
    const q=read(D,d,'age_raw')
    if(!text(q)||read(Q,q,'owner_table')!==D||read(Q,q,'owner_row_uuid')!==d||
       read(Q,q,'owner_field')!=='age_raw'||read(Q,q,'quantity_mode')!=='exact'||
       !known(read(Q,q,'value_state')))return null
    const value=read(Q,q,'value'), u=read(Q,q,'unit_ref')
    if(!Number.isFinite(value)||value<0||!text(u)||read(U,u,'dimension')!=='time')return null
    const unit=read(U,u,'label')
    return text(unit)?{value,unit}:null
  }
  return {state,entityId,dossierId,quantityId,unitId,select}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {state,entityId:e,dossierId:d,quantityId:q,unitId:u,select}=await personFixture(process.argv[2])
  const r=state.tables[E][e].values.origin_record_ref
  assert.equal(Object.keys(state.tables[E]).length,1)
  assert.equal(Object.keys(state.tables[D]).length,1)
  assert.equal(state.tables[D][d].values.manifest,'SYNTHETIC_PRIVATE')
  assert.equal(select(state,e,'name'),'青禾')
  assert.deepEqual(select(state,e,'age'),{value:0,unit:'潮年'})
  assert.equal(select(state,e,'manifest'),null)
  assert.equal(select(state,d,'name'),null)
  assert.equal(select({...state,runtime:{scope:{}}},e,'name'),null)
  let denied=3
  function deny(table,key,mutate,field='age'){
    const row=structuredClone(state.tables[table][key])
    mutate(row)
    const tables={...state.tables,[table]:{...state.tables[table],[key]:row}}
    assert.equal(select({...state,tables},e,field),null)
    denied++
  }
  deny(E,e,x=>x.values.origin_record_ref=[r,r],'name')
  deny(R,r,x=>x.values.resolution_status='unresolved','name')
  deny(R,r,x=>x.values.owner_row_uuid='other','name')
  deny(D,d,x=>x.values.name='  ','name')
  deny(D,d,x=>x.values.lock_level='D','name')
  deny(D,d,x=>x.metadata.phone_projection=true,'name')
  deny(D,d,x=>x.values.scope_world_id='other')
  deny(D,d,x=>delete x.states.age_raw)
  deny(Q,q,x=>x.values.owner_table=E)
  deny(Q,q,x=>x.values.owner_row_uuid='other')
  deny(Q,q,x=>x.values.owner_field='another_quantity')
  deny(Q,q,x=>x.values.value_state='unknown')
  deny(Q,q,x=>x.values.quantity_mode='range')
  deny(Q,q,x=>x.states.value='unknown')
  for(const invalid of ['0',null,false,NaN,Infinity,-1])deny(Q,q,x=>x.values.value=invalid)
  deny(U,u,x=>x.values.deleted=true)
  deny(U,u,x=>x.values.dimension='mass')
  deny(U,u,x=>x.values.label='')
  const tables={...state.tables,[META]:{entry:{values:{table_id:D,record_id:d,record_status:'废弃'}}}}
  assert.equal(select({...state,tables},e,'name'),null)
  const schema={...state.schema,[D]:{...state.schema[D],fields:state.schema[D].fields.map(f=>f.key==='name'?{...f,prompt_omit:true}:f)}}
  assert.equal(select({...state,schema},e,'name'),null)
  const slim={...state,tables:{[E]:state.tables[E],[R]:state.tables[R],[D]:state.tables[D],[META]:{}}}
  assert.equal(select(slim,e,'name'),'青禾')
  assert.equal(select(slim,e,'age'),null)
  console.log(JSON.stringify({fixture:'person',name:select(state,e,'name'),age:select(state,e,'age'),denied:denied+3,slimName:true}))
}

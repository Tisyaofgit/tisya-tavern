import test from 'node:test'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {sourceFixture} from '../atlas/source-fixture.mjs'
import {diagnosticReader} from '../atlas/diagnostics.mjs'
import {previewObjects,checkObjects} from './operations.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {Runtime}=await load('engine/runtime.mjs')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {digest}=await load('engine/common.mjs')
const {assertObjectUniqueness,identityCandidates}=await load('engine/object-identity.mjs')
const {safeDataInspection,collectInspectionReport}=await load('inspection-report.js')
const {applyMatrixChanges}=await load('tables/foundation/engine.js')
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',O='T_STATIC_ORGANIZATIONS'
const creation={action:'create',kind:'organization',slot:'east',name:'灯会'}
function sample(){
 const f=sourceFixture({full:true})
 f.scope.audience=f.state.runtime.scope.audience='author'
 const scope=f.scope,state=f.state
 const api={...f.api,digest,characterOrigin,characterOriginChanges}
 const calls=[]
 let tamper=false
 const submit=async(id,changes,source)=>{
  if(tamper)changes[0].values.name='CANARY'
  const copy=new Runtime(state)
  applyMatrixChanges(copy,changes)
  checkObjects(state,copy.data,changes,id,assertObjectUniqueness)
  calls.push({changes,id,source})
  return {changed:changes.length}
 }
 const pin=async()=>({snapshot:{state,revision:1},token:'head',detached:()=>false,submit})
 const access=()=>({grant:()=>true,source:()=>null})
 const env={scope,pin,api,access,owner:'vault',principal:'actor',current:()=>true}
 const preview=(steps,extra={})=>previewObjects({...env,...extra},{intentRef:'order',steps})
 return {calls,preview,state,alter:()=>{tamper=true}}
}
const run=plan=>plan.unit.run({input:{intentRef:plan.intentRef},guard:()=>{}})

test('neither a matching name nor an unrecognized address authorizes a new object or an update',async()=>{
 const {preview,calls}=sample()
 for(const invalid of [
  {kind:'organization',name:'灯会'}, {...creation,slot:''},{...creation,id:'guild'},
  {...creation,metadata:{sourceDefinition:{}}},{...creation,kind:'task'},
  {action:'rename',kind:'organization',id:'灯会',name:'新名'},
  {action:'rename',kind:'person',id:'dq',name:'新名'},
  {action:'adopt',kind:'place',sourceKey:'unknown'},
  {action:'create',kind:'instance',slot:'x',name:'铜钥匙',template:{kind:'asset',id:'铜钥匙'}}])
  await assert.rejects(preview([invalid]),{code:'IDENTITY_REVIEW'})
 await assert.rejects(preview([creation,creation]),{code:'IDENTITY_REVIEW'})
 await assert.rejects(preview([creation],{access:()=>({grant:()=>false})}),{code:'IDENTITY_DENIED'})
 assert.deepEqual(calls,[])
})

test('different slots survive identical payloads, different owners get distinct IDs, names are not ID material',async()=>{
 async function issue(name,owner){
  const {preview,calls}=sample()
  const plan=await preview([{...creation,name},{...creation,slot:'west',name}],{owner})
  assert.equal(plan.review.rows,2)
  await run(plan)
  const [one,two]=calls[0].changes
  assert.notEqual(one.recordId,two.recordId)
  assert.equal(one.values.name,name)
  return one.recordId
 }
 const ref=await issue('灯会','original')
 assert.equal(await issue('夜市','original'),ref)
 assert.notEqual(await issue('灯会','child'),ref)
})

test('a name shaped like another record ID remains a name, a selected ID stays typed',async()=>{
 const {preview,state,calls}=sample()
 const e=new Runtime(state)
 e.newRecord(O,{name:'guild'},'other')
 state.tables=e.data.tables
 assert.deepEqual(identityCandidates(state,O,{name:'guild'}),['other'])
 const rename={action:'rename',kind:'organization',id:'guild',name:'灯会'}
 const same=await preview([rename])
 assert.equal(same.status,'reuse')
 assert.equal(same.unit,undefined)
 await run(await preview([{...rename,name:'guild'}]))
 assert.equal(calls[0].changes[0].recordId,'guild')
 assert.equal(calls[0].changes[0].values.name,'guild')
})

test('mutating a prepared change or fabricating an unclassified instance never mints a ticket',async()=>{
 const {preview,state,alter,calls}=sample()
 const plan=await preview([creation])
 alter()
 await assert.rejects(run(plan),{code:'IDENTITY_DENIED'})
 assert.equal(calls.length,0)
 const next=new Runtime(state)
 next.newRecord(E,{kind:'unclassified',instance_name:'青禾'},'new')
 assert.throws(()=>checkObjects(state,next.data,[{tableId:E,recordId:'new'}],'user',assertObjectUniqueness),
  {code:'IDENTITY_DENIED'})
})

test('the storage barrier retains the original structural keys, including directed relations and live holdings',()=>{
 const {state}=sample()
 const pairs=[
  ['T_DYN_ENTITY_STATE',{entity_id:'q'}],
  ['T_DYN_ENTITY_GAUGES',{entity_id:'q',field_key:'focus'}],
  ['T_DYN_HOLDINGS_INVENTORY',{item_instance_ref:'left'}],
  ['T_DYN_RELATIONS_PACTS',{subject_ref:'q',target_ref:'second'}],
  ['T_DYN_EVENTS',{short_code:'meet'}]
 ]
 for(const [tableId,values] of pairs){
  const e=new Runtime(state)
  e.newRecord(tableId,values,'one')
  const next=new Runtime(e.data)
  next.newRecord(tableId,values,'two')
  assert.throws(()=>checkObjects(e.data,next.data,[{tableId,recordId:'two'}],'raw',assertObjectUniqueness),
   {code:'OBJECT_IDENTITY_EXISTS'})
 }
})

test('diagnostics whitelist counts only. Empty, error, expiry and timeout never return the probe content',async()=>{
 let current=true,obtain=()=>null
 const read=async(raw,timeout=500)=>{
  const readData=diagnosticReader({safeDataInspection,options:{},api:{},current:()=>current,
   identities:{report:()=>raw},obtain})
  const data=(await collectInspectionReport({readData,timeout})).data
  assert.doesNotMatch(JSON.stringify(data),/CANARY|灯会/)
  return data
 }
 for(const [checks,errors,status] of [[0,0,'empty'],[1,0,'available'],[2,1,'error'],[1,2,'error']]){
  const data=await read({checks,errors,name:'灯会',source:'CANARY'})
  assert.equal(data.report.identities.status,status)
 }
 assert.equal((await read(null)).report.identities.status,'unavailable')
 const slow=Promise.withResolvers()
 obtain=()=>slow.promise
 assert.equal((await read(null,5)).status,'timeout')
 slow.resolve(null)
 obtain=()=>{current=false;return null}
 assert.equal((await read(null)).report.identities,undefined)
})

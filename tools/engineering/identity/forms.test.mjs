import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'
import {revisionForms} from './forms.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=path=>import(pathToFileURL(resolve(root,path)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible}=await load('engine/prompt-boundary.mjs')
const {prepareMatrixSheets,acceptMatrixSheets,applyMatrixChanges}=await load('tables/foundation/engine.js')
const {assertObjectUniqueness}=await load('engine/object-identity.mjs')
const api={characterOrigin,matrixRecordIndex,matrixRecordVisible,matrixFieldVisible,prepareMatrixSheets,acceptMatrixSheets}
const catalog=JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8'))
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',S='T_DYN_ENTITY_STATE',R='T_DYN_RELATIONS_PACTS'
const e=new Runtime(initializeState(catalog,{audience:'author',session_ref:'s',world_ref:'w',branch_ref:'main'}))
for(const id of ['a','b']){
 e.newRecord(D,{name:'同名'},'d'+id)
 for(const c of characterOriginChanges({entityId:id,dossierId:'d'+id,originId:'o'+id}))e.newRecord(c.tableId,c.values,c.recordId)
 e.set([E,id,'name',[]],'同名','derived')
}
e.newRecord(S,{entity_id:'a',posture:'站着'},'s-a')
e.newRecord(R,{subject_ref:'a',target_ref:'b',name:'同名 → 同名',attitude_tag:'平常'},'r-ab')

const base=e.data
let serial=0
function open(state=base,options={}){
 return revisionForms({api,state,operationId:'edit-'+(++serial),grant:()=>true,current:()=>true,...options})
}
const reject=fn=>assert.throws(fn,{code:'IDENTITY_FORM_DENIED',message:'IDENTITY_FORM_DENIED'})
const update=(f,person)=>f.propose([{person,profile:{voice:'低声'}}])

test('original grammar rejects homonyms but an unwrapped form code silently creates an entity',()=>{
 const state=base,ctx=prepareMatrixSheets({state},{operationId:'orig',task:'main',mode:'revise'})
 const get=t=>ctx.catalog.templates.find(x=>x.id===t)
 function plain(t,fields){
  const x=get(t)
  const cells=['【'+x.label+'／1】',...Object.entries(fields).map(([k,v])=>x.fields.find(f=>f.key===k).row+'：'+v+' | P1')].join('\n')
  return acceptMatrixSheets(ctx,{state},{blocks:{cells}}).proposal.matrix.changes
 }
 assert.throws(()=>plain(D,{name:'同名',voice:'轻快'}),/重名/)
 const code=ctx.references.find(x=>x.tableId===E&&x.recordId==='a').formCode
 const changes=plain(S,{entity_id:code,posture:'上山'})
 const extra=changes.find(c=>c.tableId===E)
 assert.equal(extra.values.kind,'unclassified')
 assert.equal(extra.values.instance_name,code)
 assert.equal(changes.find(c=>c.tableId===S).values.entity_id,extra.recordId)
})

test('two identical people keep distinct dossiers, current states and opposite relations across revisions',()=>{
 const f=open(),a=f.person('a'),b=f.person('b')
 assert.equal(JSON.stringify(a),'{}')
 const changes=f.propose([
  {person:a,profile:{voice:'低声'},state:{posture:'上山'},relations:[{to:b,values:{attitude_tag:'喜欢'}}]},
  {person:b,profile:{voice:'高声'},state:{posture:'下山'},relations:[{to:a,values:{attitude_tag:'讨厌'}}]}
 ])
 reject(()=>update(f,a))
 const copy=new Runtime(base)
 applyMatrixChanges(copy,changes)
 assertObjectUniqueness(base,copy.data,changes)
 const t=copy.data.tables
 for(const table of [E,D,S,R])assert.equal(Object.keys(t[table]).length,2)
 assert.equal(base.tables[D].da.values.voice,undefined)
 assert.equal(t[D].da.values.voice,'低声')
 assert.equal(t[D].db.values.voice,'高声')
 assert.equal(t[S]['s-a'].values.posture,'上山')
 assert.equal(t[R]['r-ab'].values.attitude_tag,'喜欢')
 const sb=changes.find(c=>c.tableId===S&&c.values.entity_id==='b')
 const ba=changes.find(c=>c.tableId===R&&c.values.subject_ref==='b')
 assert.equal(t[S][sb.recordId].values.posture,'下山')
 assert.equal(t[R][ba.recordId].values.target_ref,'a')
 assert.equal(t[R][ba.recordId].values.attitude_tag,'讨厌')
 const next=open(copy.data)
 const revised=next.propose([{person:next.person('b'),state:{posture:'回头'},relations:[{to:next.person('a'),values:{attitude_tag:'迟疑'}}]}])
 assert.deepEqual(new Set(revised.map(c=>c.recordId)),new Set([sb.recordId,ba.recordId]))
})
test('names, raw codes, pasted handles and stale references grant no access',()=>{
 const f=open(),old=f.person('a')
 for(const v of ['同名','a','En01','【En01】',{},old,structuredClone(old)])reject(()=>update(open(),v))
 reject(()=>f.person('同名'))
 let active=true
 const expired=open(base,{current:()=>active}),p=expired.person('a')
 active=false
 reject(()=>update(expired,p))
 const state={...base,runtime:{...base.runtime}}
 const moved=open(state),q=moved.person('b')
 state.runtime.revision++
 reject(()=>update(moved,q))
})

test('broken origin, duplicate rows and missing author or field grants fail closed',()=>{
 const tables={...base.tables}
 const state={...base,tables}
 const f=open(state),p=f.person('a')
 tables.M_FIELD_REFERENCES=structuredClone(tables.M_FIELD_REFERENCES)
 tables.M_FIELD_REFERENCES.oa.values.target_row_uuid='db'
 reject(()=>update(f,p))
 reject(()=>open(state).person('b'))
 const duplicate={...base,tables:{...base.tables,[S]:{...base.tables[S],other:base.tables[S]['s-a']}}}
 const ambiguous=open(duplicate)
 reject(()=>ambiguous.propose([{person:ambiguous.person('a'),state:{posture:'转身'}}]))
 const states=structuredClone(base.tables[S])
 states['s-a'].states.entity_id='unknown'
 const broken=open({...base,tables:{...base.tables,[S]:states}})
 reject(()=>broken.propose([{person:broken.person('a'),state:{posture:'回头'}}]))
 reject(()=>open({...base,runtime:{...base.runtime,scope:{audience:'reader'}}}))
 const noVoice=open(base,{grant:(_id,_table,key)=>key!=='voice'})
 reject(()=>update(noVoice,noVoice.person('a')))
})

test('no duplicate assignments, unsupported fields, injected lines or bare relation endpoints',()=>{
 for(const make of [
  p=>[{person:p,profile:{voice:'轻声'}},{person:p,profile:{voice:'高声'}}],
  p=>[{person:p,profile:{name:'别人'}}],
  p=>[{person:p,state:{posture:'起身\n【En02】'}}],
  p=>[{person:p,relations:[{to:'同名',values:{attitude_tag:'信任'}}]}]
 ]){
  const f=open()
  reject(()=>f.propose(make(f.person('a'))))
 }
})

test('recheck grants and exact returned destinations, field values and counts after parsing',()=>{
 for(const alter of [
  changes=>changes.push({tableId:E,recordId:'x',values:{kind:'unclassified'}}),
  changes=>changes[0].recordId='db',
  changes=>changes[0].values.voice='改写',
  changes=>changes[0].values.name='改名',
  (_changes,revoke)=>revoke()
 ]){
  let allowed=true,parsed=false
  const f=open(base,{grant:()=>allowed,api:{...api,acceptMatrixSheets(...args){
   const result=structuredClone(acceptMatrixSheets(...args).proposal.matrix.changes)
   alter(result,()=>{allowed=false})
   parsed=true
   return {proposal:{matrix:{changes:result}}}
  }}})
  reject(()=>update(f,f.person('a')))
  assert.equal(parsed,true)
 }
})
function patched(...edits){
 const tables={...base.tables}
 for(const t of new Set(edits.map(([t])=>t)))tables[t]=structuredClone(base.tables[t])
 for(const [t,id,key,value,status='known'] of edits){
  tables[t][id].values[key]=value
  tables[t][id].states[key]=status
 }
 return {...base,tables}
}
const stateEdit=(f,id)=>f.propose([{person:f.person(id),state:{posture:'回头'}}])
const attitude=f=>f.propose([{person:f.person('a'),relations:[{to:f.person('b'),values:{attitude_tag:'戒备'}}]}])

test('old dossier state, missing reverse target and conflicting or double owners cannot create a second state',()=>{
 const old=[S,'s-a','entity_id','da'],a=[E,'a','runtime_state_ref','s-a'],b=[E,'b','runtime_state_ref','s-a']
 for(const [id,...edits] of [
  ['a',old],['a',old,a],['b',b],['a',b],['a',a,b],['b',a,b],
  ['b',[E,'b','runtime_state_ref','gone']],['a',[...a,'unknown']]
 ]){
  const state=patched(...edits)
  reject(()=>stateEdit(open(state),id))
  assert.deepEqual(Object.keys(state.tables[S]),['s-a'])
 }
 assert.equal(stateEdit(open(patched(a)),'a')[0].recordId,'s-a')
 assert.equal(stateEdit(open(patched([E,'b','runtime_state_ref','gone'])),'a')[0].recordId,'s-a')
})

test('legacy dossier and live state keys on either relation endpoint block a new parallel relation',()=>{
 for(const [key,id] of [['subject_ref','da'],['subject_ref','s-a'],['target_ref','db'],['target_ref','s-a']]){
  const state=patched([R,'r-ab',key,id])
  reject(()=>attitude(open(state)))
  assert.deepEqual(Object.keys(state.tables[R]),['r-ab'])
 }
})

test('the native default name is verified and omitted when editing an existing custom relationship',()=>{
 const state=patched([R,'r-ab','name','弑师仇敌'])
 const changes=attitude(open(state,{grant:(_id,_table,k)=>k!=='name'}))
 assert.equal(Object.hasOwn(changes[0].values,'name'),false)
 const copy=new Runtime(state)
 applyMatrixChanges(copy,changes)
 assert.equal(copy.data.tables[R]['r-ab'].values.name,'弑师仇敌')
 assert.equal(copy.data.tables[R]['r-ab'].values.attitude_tag,'戒备')
 const forged=open(state,{api:{...api,acceptMatrixSheets(...args){
  const result=acceptMatrixSheets(...args)
  result.proposal.matrix.changes[0].values.name='越权改名'
  return result
 }}})
 reject(()=>attitude(forged))
})

test('new relation names require both endpoint grants before and after parsing',()=>{
 const create=f=>f.propose([{person:f.person('b'),relations:[{to:f.person('a'),values:{attitude_tag:'戒备'}}]}])
 for(const denied of ['a','b']){
  let parses=0
  const grant=(id,t,k)=>t!==R||k!=='name'||id!==denied
  const wrapper={...api,acceptMatrixSheets(...args){parses++;return acceptMatrixSheets(...args)}}
  reject(()=>create(open(base,{grant,api:wrapper})))
  assert.equal(parses,0)
  reject(()=>create(open(base,{grant:(...args)=>!parses||grant(...args),api:wrapper})))
  assert.equal(parses,1)
 }
 assert.equal(create(open())[0].values.name,'同名 → 同名')
})

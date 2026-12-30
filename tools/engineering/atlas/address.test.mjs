import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {bindAddress} from './address.mjs'
import {personNames} from './names.mjs'
import {diagnosticReader} from './diagnostics.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'

const root=resolve(process.env.TISYA_PRODUCT||'.')
const load=path=>import(pathToFileURL(resolve(root,path)))
const {Runtime}=await load('engine/runtime.mjs')
const {initializeState}=await load('engine/materials.mjs')
const {matrixRecordVisible,matrixFieldVisible,matrixRecordIndex}=await load('engine/prompt-boundary.mjs')
const {characterOrigin,characterOriginChanges}=await load('engine/character-identity.mjs')
const {indexedKnowledgeScope}=await load('engine/character-knowledge.mjs')
const {normalizeIdentityName}=await load('engine/object-identity.mjs')
const api={matrixRecordVisible,matrixFieldVisible,matrixRecordIndex,characterOrigin,indexedKnowledgeScope,normalizeIdentityName}
const R='T_DYN_RELATIONS_PACTS',K='T_DYN_COGNITION',F='T_STATIC_FACTS',A='M_ACCESS_RULES'
const L='M_LIST_VALUES',E='T_DYN_EVENTS',P='T_DYN_EVENT_PARTICIPANTS',T='M_WORLD_TIME',D='T_CHAR_DOSSIER'
const scope={world_ref:'river',session_ref:'boat',branch_ref:'east'}
const engine=new Runtime(initializeState(JSON.parse(readFileSync(resolve(root,'engine/catalog.json'),'utf8')),scope))
const put=(table,id,data)=>engine.newRecord(table,data,id)
const owner=(owner_table,owner_row_uuid,owner_field)=>({owner_table,owner_row_uuid,owner_field})
function when(table,id,field,tick){
 const ref='time-'+id
 put(T,ref,{...owner(table,id,field),tick,precision:'tick',value_state:'known'})
 engine.set([table,id,field,[]],ref)
}
for(const [id,name] of [['q','青禾'],['z','周衡'],['w','阿芜'],['y','俞书']]){
 put(D,'d'+id,{name,true_name:'机密真名',true_name_lock:'L3'})
 for(const ch of characterOriginChanges({entityId:id,dossierId:'d'+id,originId:'r'+id}))
  put(ch.tableId,ch.recordId,ch.values)
 engine.set(['T_SYS_ENTITIES',id,'name',[]],name,'derived')
}
for(const [id,tick] of [['boat',12],['farewell',30]]){
 put(E,id,{title:'渡口'})
 when(E,id,'story_time',tick)
}
put(P,'caller',{event_ref:'boat',entity_ref:'q',role:'participant'})
for(const [id,target_ref] of [['pair','z'],['other','y']]){
 put(R,id,{name:'同船人',subject_ref:'q',target_ref})
 when(R,id,'effective_from',5)
}
for(const [id,object_ref,proposition,tick] of [['daily','z','周师傅',5],['wick','z','灯芯',10],['twin','y','灯芯',10]]){
 put(F,id,{name:'登记称谓',domain:'称谓',proposition,object_ref,validation_status:'已确认'})
 when(F,id,'effective_time',tick)
}
for(const [id,facts] of [['pair',['daily','wick']],['other',['twin']]]){
 for(const fact of facts)put(L,'link-'+fact,{...owner(R,id,'formation_chain'),item_type:'reference',
  target_table:F,target_row_uuid:fact,value_state:'known'})
 engine.set([R,id,'formation_chain',[]],facts.map(f=>'link-'+f))
}
function permission(id,k,recipient,decision){
 put(A,id,{...owner(K,k,'disclosure_permission'),audience_kind:recipient?'character':'public',
  ...(recipient?{audience_entity_ref:recipient}:{}),permission:'disclose',decision,value_state:'known'})
}
for(const [id,subject_ref,target_fact_ref,tick,grant] of [
 ['public','q','daily',5,'all'],['private','q','wick',11,'z'],['known','w','daily',6],['later','w','wick',20],['second','w','twin',25]
]){
 put(K,id,{name:'认得称谓',subject_ref,target_fact_ref,epistemic_level:'K3',belief_truth_status:'正确'})
 when(K,id,'acquisition_time',tick)
 if(grant){
  permission('allow-'+id,id,grant==='all'?null:grant,'allow')
  engine.set([K,id,'disclosure_permission',[]],['allow-'+id])
 }
}
permission('deny','private','z','deny')
put(K,'heard',{name:'亲耳听见',subject_ref:'w',event_ref:'boat',epistemic_level:'K1',
 acquisition_channel:'亲耳听见',proposition_granularity:'当面称呼原词',subjective_belief:'灯芯'})
when(K,'heard','acquisition_time',12)

const keys=[R,K,F,A,E,P,T,D,L,'T_SYS_ENTITIES','M_FIELD_REFERENCES','X_RECORD_META']
const pick=data=>Object.fromEntries(keys.map(k=>[k,data[k]]))
const fixture=()=>structuredClone({tables:pick(engine.data.tables),schema:pick(engine.data.schema),runtime:{scope}})
const common={...scope,kind:'direct',speaker:'q',tick:12}
const daily={relation:'pair',fact:'daily',knowledge:'public',until:null}
const privateForm={relation:'pair',fact:'wick',knowledge:'private',until:'farewell'}
const knownDaily={...daily,knowledge:'known'}
const later={...privateForm,knowledge:'later'}
const twin={relation:'other',fact:'twin',knowledge:'second',until:null}
const speak={...common,purpose:'suggest',subject:'q',target:'z',audience:['z'],bindings:[daily,privateForm]}
const listen={...common,purpose:'recognize',subject:'w',hearing:'heard',participant:'caller',bindings:[knownDaily,later,twin]}
const bind=(scene,state=fixture(),current=()=>true)=>bindAddress({state,api,scene,current})
const query=(scene,state)=>bind(scene,state).read()
const none={status:'unavailable'},heard={status:'heard'},recognized={status:'recognized',as:'周师傅'}
const dailyOnly={status:'available',choices:['周师傅']}
const both={status:'available',choices:['周师傅','灯芯']}
test('the same pair in private and in company. The speaker has to know the term at this tick',()=>{
 const s=fixture(),read=changes=>query({...speak,...changes},s)
 assert.deepEqual(read({}),both)
 assert.deepEqual(read({tick:4}),none)
 for(const tick of [5,10,30,31])assert.deepEqual(read({tick}),dailyOnly)
 for(const tick of [11,29])assert.deepEqual(read({tick}),both)
 assert.deepEqual(read({audience:['w','z']}),dailyOnly)
 assert.deepEqual(read({audience:['z','z']}),both)
 assert.deepEqual(read({bindings:[daily,daily,privateForm,privateForm]}),both)
})
test('hearing, learning the referent, and an equally plausible second person use separate clocks',()=>{
 const s=fixture(),read=tick=>query({...listen,tick},s)
 assert.deepEqual(read(11),none)
 assert.deepEqual(read(12),heard)
 assert.deepEqual(read(19),heard)
 assert.deepEqual(read(20),recognized)
 assert.deepEqual(read(25),{status:'ambiguous'})
 assert.deepEqual(query({...listen,tick:31,bindings:[knownDaily,later]},s),recognized)
 assert.deepEqual(query({...speak,tick:31},s),dailyOnly)
})
test('a direct form is neither reciprocal nor an automatic privilege of other speakers, witnesses or card IDs',()=>{
 const s=fixture()
 for(const changes of [
  {subject:'z',speaker:'z',target:'q',audience:['q']},
  {subject:'w',speaker:'w',tick:22,bindings:[later]},
  {subject:'w'},{target:'y',audience:['y']},{speaker:'dq',subject:'dq'},
  {audience:[]},{audience:null},{audience:['w']},{audience:['z','unverified']},
  {world_ref:'other'},{session_ref:'other'},{branch_ref:'west'},{kind:'quote'},{kind:'play'}
 ])assert.deepEqual(query({...speak,...changes},s),none)
 for(const changes of [
  {subject:'q'},{speaker:'w'},{participant:'absent'},{kind:'quote'},{kind:'play'},
  {hearing:'later'},{branch_ref:'west'}
 ])assert.deepEqual(query({...listen,tick:22,...changes},s),none)
})
test('rules cover every recipient. Denial wins in either order. Unknown or detached grants cannot open a private form',()=>{
 for(const mutate of [
  t=>t[K].private.values.disclosure_permission.push('deny'),
  t=>t[K].private.values.disclosure_permission.unshift('deny'),
  t=>t[K].private.values.disclosure_permission=[],
  t=>t[A]['allow-private'].values.owner_row_uuid='public',
  t=>t[A]['allow-private'].values.owner_field='name',
  t=>t[A]['allow-private'].values.permission='read',
  t=>t[A]['allow-private'].values.audience_entity_ref='w',
  t=>t[A]['allow-private'].values.decision='conditional',
  t=>t[A]['allow-private'].states.condition_ref='unknown',
  t=>t[A]['allow-private'].values.scope_branch_id='west'
 ]){
  const s=fixture()
  mutate(s.tables)
  assert.deepEqual(query(speak,s),dailyOnly)
  assert.deepEqual(query({...listen,tick:20},s),recognized)
 }
 const s=fixture(),row=s.tables[A].deny
 Object.assign(row.values,{audience_entity_ref:'w',decision:'allow'})
 s.tables[K].private.values.disclosure_permission.push('deny')
 assert.deepEqual(query({...speak,audience:['z','w']},s),both)
})
test('a broken link, disputed fact, conditional scope, locked name or untrusted time cannot resolve a form',()=>{
 for(const mutate of [
  t=>t[F].wick.values.validation_status='待核',
  t=>t[F].wick.values.object_ref='y',
  t=>t[F].wick.values.domain='普通命题',
  t=>t[F].wick.states.applicable_scope='unknown',
  t=>t[F].wick.states.condition='unknown',
  t=>t[F].wick.values.proposition='旧名（机密 真名）',
  t=>t[F].wick.values.deleted=true,
  t=>t[F].wick.values.scope_world_id='sea',
  t=>t[T]['time-wick'].values.owner_field='acquisition_time',
  t=>t[T]['time-wick'].values.precision='unknown',
  t=>t[T]['time-wick'].states.calendar_ref='unknown',
  t=>t[T]['time-wick'].values.tick=12.5,
  t=>t[T]['time-farewell'].values.scope_branch_id='west',
  t=>t[L]['link-wick'].values.owner_row_uuid='other',
  t=>t[L]['link-wick'].values.target_table=D,
  t=>t[L]['link-wick'].values.target_row_uuid='daily'
 ]){
  const s=fixture()
  mutate(s.tables)
  assert.deepEqual(query(speak,s),dailyOnly)
  assert.deepEqual(query({...listen,tick:20},s),heard)
 }
})
test('conflicting registrations for a single fact stay closed even with an open-ended or permissive duplicate',()=>{
 const s=fixture(),t=s.tables
 t[K].again=structuredClone(t[K].private)
 Object.assign(t[K].again.values,{row_uuid:'again',acquisition_time:'again',disclosure_permission:['deny']})
 t[T].again=structuredClone(t[T]['time-private'])
 Object.assign(t[T].again.values,{row_uuid:'again',owner_row_uuid:'again'})
 t[A].deny.values.owner_row_uuid='again'
 for(const [tick,change] of [[31,{until:null}],[12,{knowledge:'again'}]]){
  const items=[daily,privateForm,{...privateForm,...change}]
  for(const bindings of [items,items.toReversed()])assert.deepEqual(query({...speak,bindings,tick},s),dailyOnly)
 }
 const bindings=[later,{...later,until:null}]
 assert.deepEqual(query({...listen,bindings,tick:20},s),heard)
})
test('a rumor, a mistaken identification and an unknown source do not produce a verified referent',()=>{
 for(const mutate of [
  t=>t[K].later.values.epistemic_level='K_MIS',
  t=>t[K].later.values.belief_truth_status='错误',
  t=>t[K].later.values.subject_ref='z',
  t=>t[K].later.states.understanding_scope='unknown',
  t=>t[K].later.values.scope_session_id='shore',
  t=>t[T]['time-later'].values.tick=24,
  t=>t[K].heard.values.subjective_belief='他好像喊了灯芯'
 ]){
  const s=fixture()
  mutate(s.tables)
  assert.deepEqual(query({...listen,tick:20},s),heard)
 }
 for(const mutate of [
  t=>t[K].heard.values.acquisition_channel='转述',
  t=>t[K].heard.values.proposition_granularity='戏中台词',
  t=>t[P].caller.values.event_ref='farewell',
  t=>t[P].caller.values.role='witness',
  t=>t[T]['time-heard'].values.tick=13
 ]){
  const s=fixture()
  mutate(s.tables)
  assert.deepEqual(query({...listen,tick:20},s),none)
 }
})
test('a later correction closes only current knowledge. Earlier evidence, beliefs and dialogue remain untouched',()=>{
 const earlier=fixture(),now=structuredClone(earlier)
 const correction=now.tables[K].correction=structuredClone(now.tables[K].later)
 Object.assign(correction.values,{row_uuid:'correction',epistemic_level:'K2',supersedes_ref:'later'})
 correction.states.supersedes_ref='known'
 assert.deepEqual(query({...listen,tick:22},now),heard)
 assert.deepEqual(query({...listen,tick:21},earlier),recognized)
 assert.equal(now.tables[K].heard.values.subjective_belief,'灯芯')
})
test('a single cry of 师父 creates no relationship, alias, item, knowledge or change in the original words',()=>{
 const s=fixture()
 s.tables[K].heard.values.subjective_belief='师父'
 s.tables[R]={}
 const before=structuredClone(s)
 assert.deepEqual(query({...listen,tick:20},s),heard)
 assert.deepEqual(query(speak,s),none)
 const names=personNames({state:s,api,audience:'reader',entities:['z'],current:()=>true})
 for(const word of ['师父','灯芯','周师傅'])assert.deepEqual(names.terms.resolve(word),none)
 assert.equal(names.terms.resolve('周衡').id,'z')
 assert.deepEqual(s,before)
})
test('retiring a form stops suggestions. An old habit slipping out after the farewell is still intelligible',()=>{
 const s=fixture()
 s.tables[T]['time-boat'].values.tick=32
 s.tables[T]['time-heard'].values.tick=32
 s.tables[T]['time-second'].values.tick=40
 assert.deepEqual(query({...speak,tick:32},s),dailyOnly)
 assert.deepEqual(query({...listen,tick:32},s),recognized)
 // The same token before this pair ever used it is not evidence about them.
 s.tables[T]['time-boat'].values.tick=8
 s.tables[T]['time-heard'].values.tick=8
 assert.deepEqual(query({...listen,tick:32},s),heard)
})
test('dispatcher binds the full scene, rejects extra inputs, does not reuse late answers after a switch',async()=>{
 const s=fixture(),before=structuredClone(s),ctl=new AbortController()
 const workspace=createWorkspace({signal:ctl.signal,allowed:()=>false,load:()=>assert.fail()})
 const d=createDispatcher({workspace,owners:['CAST'],allow:(owner,id,p)=>owner==='CAST'&&p==='address-read'})
 let generation=1
 const scene=structuredClone(speak),port=bind(scene,s,()=>generation===1&&!ctl.signal.aborted)
 scene.audience.push('w')
 const id='cast.address.read'
 await d.preview([port.unit]).apply()
 await assert.rejects(d.call(id,{subject:'w'}),{code:'BASE_INPUT'})
 await assert.rejects(d.call(id,{text:'灯芯'}),{code:'BASE_INPUT'})
 assert.deepEqual((await d.call(id,{})).result,both)
 const pending=d.call(id,{})
 generation++
 const next=bind({...listen,tick:12},s,()=>generation===2&&!ctl.signal.aborted)
 const applied=d.preview([next.unit]).apply()
 await assert.rejects(pending,{code:'BASE_STALE'})
 await applied
 assert.deepEqual(port.read(),none)
 assert.equal(port.report(),null)
 assert.deepEqual((await d.call(id,{})).result,heard)
 const closing=d.call(id,{})
 ctl.abort()
 await assert.rejects(closing,{code:'BASE_STALE'})
 await d.dispose()
 assert.deepEqual(s,before)
})
test('unified diagnostics expose checks, never words or recognition results. Empty, error, timeout and stale reads stay safe',async()=>{
 const {collectInspectionReport,safeDataInspection}=await load('inspection-report.js')
 const state=fixture(),before=structuredClone(state)
 let active=true,obtain=()=>null
 const current=()=>active,port=bind(speak,state,current)
 const inspect=async(address=port,timeout=500)=>{
  const readData=diagnosticReader({safeDataInspection,obtain:()=>obtain(),current,options:{},api,address})
  const report=(await collectInspectionReport({readData,timeout})).data
  assert.doesNotMatch(JSON.stringify(report),/灯芯|周师傅|周衡|机密真名|allow-private|CANARY|recognized|wick/)
  return report
 }
 assert.equal((await inspect()).report.address.status,'empty')
 assert.deepEqual(port.read(),both)
 const visible=await inspect()
 assert.deepEqual(visible.report.address,{status:'available',report:{code:'ADDRESS_CHECKED',checks:1,errors:0}})
 const bad=bindAddress({state,api:{...api,matrixRecordIndex:()=>{throw Error('CANARY')}},scene:speak,current})
 assert.deepEqual(bad.read(),none)
 assert.deepEqual((await inspect(bad)).report.address,{status:'error',report:{code:'ADDRESS_ERROR',checks:1,errors:1}})
 assert.equal((await inspect({report:()=>null})).report.address.status,'unavailable')
 assert.equal((await inspect({report:()=>({checks:1,errors:0,word:'CANARY'})})).report.address.report.checks,1)
 const wait=Promise.withResolvers()
 obtain=()=>wait.promise
 const timed=await inspect(port,5)
 assert.equal(timed.status,'timeout')
 wait.resolve(null)
 assert.equal(timed.report,null)
 obtain=()=>{active=false;return null}
 assert.equal((await inspect()).report.address,undefined)
 assert.equal(port.report(),null)
 assert.deepEqual(state,before)
})
test('recognizing someone cannot supply their dossier name or another handle the listener has yet to learn',()=>{
 const s=fixture(),scene={...listen,tick:20}
 assert.deepEqual(query(scene,s),{status:'recognized',as:'周师傅'})
 s.tables[T]['time-known'].values.tick=24
 assert.deepEqual(query(scene,s),{status:'recognized'})
 assert.deepEqual(query({...scene,tick:24},s),{status:'recognized',as:'周师傅'})
 s.tables[K].known.values.subject_ref='y'
 assert.deepEqual(query({...scene,tick:24},s),{status:'recognized'})
})

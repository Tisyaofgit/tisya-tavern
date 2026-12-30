import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {sourceFixture} from './source-fixture.mjs'
import {worldNames} from './world-names.mjs'
import {createDispatcher} from '../dispatch/dispatcher.mjs'
import {createWorkspace} from '../store/workspace.mjs'
import {diagnosticReader} from './diagnostics.mjs'

const load=p=>import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.',p)))
const {conditionMatches,phraseMatch}=await load('tables/conditions.js')
const {Runtime}=await load('engine/runtime.mjs')
const P='T_STATIC_PLACES',E='T_SYS_ENTITIES',L='M_LIST_VALUES'
const none={status:'unavailable'},many={status:'ambiguous'}
const place=(name,...within)=>({kind:'place',name,...(within.length?{within}:{})})
const key={kind:'asset',name:'宫钥'},east=place('王宫','东岸')
const copy={kind:'instance',name:'小铜',within:['东岸','王宫'],template:key}
const hit=id=>({status:'matched',id})

test('type and every level of the path must match. Template words never identify a physical copy',()=>{
 const f=sourceFixture(),before=structuredClone(f.state)
 for(const requests of [f.requests,f.requests.toReversed()]){
  const {resolve}=worldNames({...f,requests})
  assert.deepEqual(resolve(place('王宫')),many)
  assert.deepEqual(resolve(place('王宫','西岸')),hit('new'))
  assert.deepEqual(resolve(east),hit('old'))
  assert.deepEqual(resolve(place('ＯＬＤ    palace','东岸')),hit('old'))
  assert.deepEqual(resolve({...copy,within:['王宫']}),many)
  assert.deepEqual(resolve(copy),hit('left'))
  assert.deepEqual(resolve({...copy,within:['西岸','王宫']}),hit('right'))
  assert.deepEqual(resolve({kind:'instance',name:'南门',template:{kind:'facility',name:'宫门'}}),hit('door'))
  for(const q of [{...copy,template:{kind:'facility',name:'宫门'}},{...copy,within:['东岸','新王宫']},
   {...copy,name:'铜钥匙'},place('白宫'),{...key,within:['旧王宫']},{...key,name:'左钥'},
   {...east,within:[]},{...east,within:'东岸'},{...east,id:'old'},{...east,subject:'author'},
   {...east,kind:'__proto__'},null,{kind:'organization',name:'东岸'}])assert.deepEqual(resolve(q),none)
 }
 assert.deepEqual(f.state,before)
})
test('one query de-duplicates stable references and keeps all positions. No labels from a partial failure',async()=>{
 const f=sourceFixture(),ctrl=new AbortController()
 let scans=0
 const original=f.api.matrixRecordIndex
 f.api.matrixRecordIndex=state=>{scans++;return original(state)}
 f.current=()=>!ctrl.signal.aborted
 const names=worldNames(f),queries=[east,place('旧王宫'),place('old palace'),key,copy,{...copy,name:'左钥'}]
 const workspace=createWorkspace({signal:ctrl.signal,allowed:()=>false,load:()=>assert.fail()})
 const dispatch=createDispatcher({workspace,owners:['WORLD'],allow:(owner,id,p)=>p==='world-names'})
 await dispatch.preview([names.unit]).apply()
 const ask=async queries=>(await dispatch.call('world.names.read',{queries})).result
 const result=await ask(queries)
 assert.deepEqual(result,{status:'matched',items:[{kind:'place',label:'旧王宫'},{kind:'asset',label:'铜钥匙'},
  {kind:'instance',label:'左钥'}],positions:[0,0,0,1,2,2]})
 assert.deepEqual(await ask([east,key,place('王宫')]),many)
 assert.deepEqual(await ask([east,place('未登记')]),none)
 assert.deepEqual(await ask([]),none)
 assert.deepEqual((await ask(['灯会','灯社','渡口灯会'].map(name=>({kind:'organization',name})))).positions,[0,0,0])
 assert.equal(scans,1)
 const late=ask(queries)
 ctrl.abort()
 await assert.rejects(late,{code:'BASE_STALE'})
 assert.deepEqual(names.read(queries),none)
 await dispatch.dispose()
})
test('bound field choices compare the actual reference. A mention is only a cue. Stale and unknown remain unknown',()=>{
 let active=true
 const f=sourceFixture(),names=worldNames({...f,current:()=>active})
 const term=names.bind(east),other={kind:'place',id:'new'}
 assert.equal(term.compare({kind:'place',id:'old'},conditionMatches),'matched')
 assert.equal(term.compare(other,conditionMatches),'unmatched')
 assert.equal(term.compare({kind:'place',id:'missing'},conditionMatches),'unknown')
 assert.equal(term.cue('她说去 Old Palace。',phraseMatch),true)
 assert.equal(term.cue('她说去 Old Palaces。',phraseMatch),false)
 assert.equal(term.cue('她说去王宫。',phraseMatch),false)
 assert.equal(names.bind(place('王宫')),null)
 assert.deepEqual(term.reference(),{tableId:P,recordId:'old'})
 active=false
 assert.equal(term.reference(),null)
 active=true
 assert.equal(term.reference(),null)
 assert.deepEqual(names.resolve(east),none)
 assert.equal(term.compare(other,conditionMatches),'unknown')
 assert.equal(term.cue('去旧王宫',phraseMatch),false)
})
test('the same row key in two tables never joins their identities',()=>{
 const f=sourceFixture(),org=f.state.tables.T_STATIC_ORGANIZATIONS
 org.old=structuredClone(org.guild)
 org.old.values={row_uuid:'old',name:'旧王宫'}
 f.requests.push({kind:'organization',id:'old'})
 const names=worldNames(f)
 assert.deepEqual(names.read([east,{kind:'organization',name:'旧王宫'}]).positions,[0,1])
 assert.equal(names.bind(east).compare({kind:'organization',id:'old'},conditionMatches),'unmatched')
})

const K='T_DYN_COGNITION',F='T_STATIC_FACTS',T='M_WORLD_TIME',R='M_FIELD_REFERENCES'
function memories(){
 const f=sourceFixture({full:true}),e=new Runtime(f.state)
 const scope={...f.scope,audience:'character',subject_ref:'q'}
 const observations=[]
 function when(table,id,key,tick){
  const clock='t-'+id
  e.newRecord(T,{owner_table:table,owner_row_uuid:id,owner_field:key,precision:'tick',tick,value_state:'known'},clock)
  e.set([table,id,key,[]],clock)
 }
 e.newRecord(E,{kind:'place',name:'旧王宫',origin_record_ref:'r-old'},'site')
 e.newRecord(R,{owner_table:E,owner_row_uuid:'site',owner_field:'origin_record_ref',target_table:P,
  target_row_uuid:'old',resolution_status:'resolved',reference_kind:'record'},'r-old')
 function learn(knowledge,word,tick,kind='place',id='old',object='site',domain='对象称名'){
  const fact='f-'+knowledge
  e.newRecord(F,{name:'见闻',domain,proposition:word,object_ref:object,validation_status:'已确认'},fact)
  when(F,fact,'effective_time',5)
  e.newRecord(K,{name:'认得',subject_ref:'q',target_fact_ref:fact,epistemic_level:'K3',belief_truth_status:'正确'},knowledge)
  when(K,knowledge,'acquisition_time',tick)
  observations.push({kind,id,knowledge})
 }
 learn('seen','那座烧毁的宫殿',7,'place','old','site','个人指称')
 learn('local','旧王宫',15)
 learn('english','Old Palace',22)
 learn('tool','小铜',9,'instance','left','left')
 return {...f,state:e.data,scope,observations}
}
const memory=memories()
test('an observer may recognize a ruin and one copy before learning their formal names, other regions or translations',()=>{
 const knows=tick=>worldNames({...memory,tick})
 const word=place('那座烧毁的宫殿')
 assert.deepEqual(knows(6).resolve(word),none)
 assert.deepEqual(knows(7).read([word]),{status:'matched',items:[{kind:'place',label:word.name}],positions:[0]})
 assert.deepEqual(knows(14).resolve(place('旧王宫')),none)
 assert.deepEqual(knows(15).resolve(place('旧王宫')),hit('old'))
 assert.deepEqual(knows(21).resolve(place('Old Palace')),none)
 assert.deepEqual(knows(22).read([place('旧王宫'),word,place('OLD PALACE')]).positions,[0,0,0])
 const names=knows(24)
 assert.deepEqual(names.resolve(east),none)
 assert.deepEqual(names.resolve({kind:'instance',name:'小铜'}),hit('left'))
 for(const q of [key,copy,{kind:'instance',name:'左钥'},place('王宫'),place('东岸')])assert.deepEqual(names.resolve(q),none)
 assert.deepEqual(worldNames({...memory,scope:{...memory.scope,audience:'reader'}}).resolve(word),none)
 assert.deepEqual(worldNames({...memory,observations:[],tick:30}).resolve(word),none)
})
test('personal descriptions require a verified, timed, direct origin. Neither rumors nor a template authorize them',()=>{
 for(const change of [
  t=>t[F]['f-seen'].values.domain='普通命题',
  t=>t[F]['f-seen'].states.applicable_scope='unknown',
  t=>t[K].seen.values.subject_ref='other',
  t=>t[K].seen.values.epistemic_level='K_MIS',
  t=>t[K].seen.values.belief_truth_status='错误',
  t=>t[T]['t-seen'].values.owner_row_uuid='other',
  t=>t[T]['t-seen'].values.scope_branch_id='west',
  t=>t[R]['r-old'].values.resolution_status='pending',
  t=>t[R]['r-old'].values.target_row_uuid='new',
  t=>t[R]['r-old'].values.owner_row_uuid='left'
 ]){
  const f=sourceFixture()
  for(const table of Object.keys(f.state.tables))f.state.tables[table]=structuredClone(memory.state.tables[table])
  change(f.state.tables)
  const names=worldNames({...memory,state:f.state,tick:10})
  assert.deepEqual(names.resolve(place('那座烧毁的宫殿')),none)
  assert.deepEqual(names.resolve({kind:'instance',name:'小铜'}),hit('left'))
 }
})
test('inspection exports only operation counts and codes, including access loss, errors and a stalled read',async()=>{
 const {safeDataInspection,collectInspectionReport}=await load('inspection-report.js')
 const f=sourceFixture(),before=structuredClone(f.state)
 let active=true,obtain=()=>null
 const current=()=>active,names=worldNames({...f,current})
 const inspect=async(probe=names,timeout=500)=>{
  const readData=diagnosticReader({safeDataInspection,obtain:()=>obtain(),current,names:probe,api:f.api,options:{}})
  const out=(await collectInspectionReport({readData,timeout})).data
  assert.doesNotMatch(JSON.stringify(out),/东岸|灯会|旧王宫|小铜|old-alias|PRIVATE|Palace|ambiguous/)
  return out
 }
 assert.equal((await inspect()).report.names.status,'empty')
 names.resolve(place('王宫'))
 names.resolve(copy)
 assert.deepEqual((await inspect()).report.names,{status:'available',report:{code:'WORLD_NAMES_CHECKED',checks:2,errors:0}})
 const broken=worldNames({...f,api:{...f.api,matrixRecordVisible:()=>{throw Error('PRIVATE')}}})
 assert.deepEqual((await inspect(broken)).report.names,{status:'error',report:{code:'WORLD_NAMES_ERROR',checks:1,errors:1}})
 assert.equal((await inspect({report:()=>null})).report.names.status,'unavailable')
 const wait=Promise.withResolvers()
 obtain=()=>wait.promise
 const delayed=await inspect(names,5)
 assert.equal(delayed.status,'timeout')
 wait.resolve(null)
 assert.equal(delayed.report,null)
 obtain=()=>{active=false;return null}
 assert.equal((await inspect()).report.names,undefined)
 assert.equal(names.report(),null)
 assert.deepEqual(f.state,before)
})
test('explicit selector uses only approved qualifiers, refuses indistinguishable choices and expires with this scene',()=>{
 const f=sourceFixture()
 let live=true
 const names=worldNames({...f,current:()=>live})
 const menu=names.selector(place('王宫'))
 assert.deepEqual(menu.items,[{label:'旧王宫',within:'东岸'},{label:'新王宫',within:'西岸'}])
 assert.equal(menu.choose(-1),null)
 assert.deepEqual(menu.choose(1).reference(),{tableId:P,recordId:'new'})
 assert.equal(menu.choose(0),null)
 assert.deepEqual(menu.items,[])
 assert.equal(names.selector({...copy,within:['王宫']}),null)
 const items=names.selector({kind:'instance',name:'小铜'})
 assert.deepEqual(items.items[0],{label:'左钥',within:'旧王宫',template:'铜钥匙'})
 live=false
 assert.equal(items.choose(0),null)
 assert.deepEqual(items.items,[])
 assert.equal(names.selector(place('王宫')),null)
 f.state.tables[P].new.values.name='旧王宫'
 f.state.tables[P].west.values.name='东岸'
 const same=worldNames(f).selector(place('王宫'))
 assert.equal(same.choose(0),null)
 assert.equal(same.choose(1),null)
})
test('a headquarters qualifies a shared organization name without implying that the local branch owns it',()=>{
 const f=sourceFixture({full:true}),e=new Runtime(f.state),O='T_STATIC_ORGANIZATIONS'
 e.set([O,'guild','headquarters_ref',[]],'old')
 e.newRecord(O,{name:'西岸公会',full_name:'灯社',headquarters_ref:'new'},'guild2')
 const group={kind:'organization',name:'灯社'}
 const requests=[...f.requests,{kind:'organization',id:'guild2'}]
 const {resolve,selector}=worldNames({...f,state:e.data,requests})
 assert.deepEqual(resolve(group),many)
 assert.deepEqual(resolve({...group,headquarters:['东岸','王宫']}),hit('guild'))
 assert.deepEqual(resolve({...group,headquarters:['西岸','王宫']}),hit('guild2'))
 assert.deepEqual(resolve({...group,within:['新王宫']}),none)
 assert.deepEqual(selector(group).items.map(x=>x.headquarters),['旧王宫','新王宫'])
})
test('timed custody uses the active holding, not the template or map. Overlap and missing times never pick a winner',()=>{
 const f=sourceFixture({full:true}),e=new Runtime(f.state),H='T_DYN_HOLDINGS_INVENTORY'
 const small={kind:'instance',name:'小铜',storedAt:['旧王宫']}
 const holdings=[]
 function add(id,copy,location,start,end){
  e.newRecord(H,{item_ref:'key',item_instance_ref:copy,instance_name:'小铜',location_ref:location},id)
  for(const [field,tick] of [['holding_start',start],['holding_end',end]]){
   if(tick===undefined)continue
   const ref=id+field
   e.newRecord(T,{owner_table:H,owner_row_uuid:id,owner_field:field,precision:'tick',tick,value_state:'known'},ref)
   e.set([H,id,field,[]],ref)
  }
  holdings.push(id)
 }
 add('before','left','old',1,10)
 add('after','left','new',10)
 add('delivered','right','old',10)
 const index=tick=>worldNames({...f,state:e.data,tick,holdings})
 assert.deepEqual(index(9).resolve(small),hit('left'))
 assert.deepEqual(index(10).resolve(small),hit('right'))
 assert.deepEqual(index(10).resolve({...small,within:['旧王宫']}),none)
 assert.deepEqual(index(10).resolve({...small,storedAt:['新王宫'],template:key}),hit('left'))
 assert.deepEqual(index().resolve(small),none)
 assert.deepEqual(worldNames({...f,state:e.data,tick:10}).resolve(small),none)
 add('duplicate','right','old',10)
 assert.deepEqual(index(11).resolve(small),none)
 add('missing','left','old',undefined)
 assert.deepEqual(index(11).resolve({...small,storedAt:['新王宫']}),none)
 assert.deepEqual(index(11).resolve(copy),hit('left'))
})

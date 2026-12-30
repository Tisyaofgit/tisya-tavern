import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {createArchiveShelfRecords,findShelfPeople} from '../engine/archive-shelf-records.mjs'
import {characterOriginChanges} from '../engine/character-identity.mjs'
import {parseDossier,receivePerson,personImportPatch} from '../engine/atlas-transfer.mjs'
import {initializeState} from '../engine/materials.mjs'
import {Runtime} from '../engine/runtime.mjs'

const scope={world_ref:'source',session_ref:'save',branch_ref:'main',audience:'author'}
const row=(values,metadata={})=>({values,metadata,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known']))})
const exposed=shelf=>JSON.stringify([shelf.list(),shelf.history(),shelf.report(),
 ...shelf.list().map(x=>[shelf.detail(x.id),shelf.person(x.id),shelf.exportPerson(x.id)])])
const poison=(target,key)=>Object.defineProperty(target,key,{enumerable:true,get(){assert.fail('unexpected read of '+key)}})
function fixture(){
 const schema=Object.fromEntries(catalog.tables.map(t=>[t.id,t]))
 const tables={
  T_CHAR_DOSSIER:{
   person_original:row({name:'苏荷',true_name:'CANARY hidden identity',diction:'说话总报准点',current_thought:'CANARY private',
    hair_color:'黑色',public_identity:'磅房女工',core_personality_tags:['atom_original','atom_hidden']}),
   friend_original:row({name:'小溪',diction:'只说短句'}),
   lost:row({name:'CANARY foreign'}),retired:row({name:'CANARY retired'}),
   ownerOnly:row({name:'CANARY hidden',lock_level:'D'})
  },
  M_LIST_VALUES:{
   atom_original:row({owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'person_original',
    owner_field:'core_personality_tags',sequence:0,item_type:'text',text_value:'沉着'}),
   atom_hidden:row({owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'ownerOnly',
    owner_field:'core_personality_tags',sequence:0,item_type:'text',text_value:'CANARY hidden atom'})
  },
  X_RECORD_META:{
   other:row({table_id:'T_CHAR_DOSSIER',record_id:'lost',scope_branch_id:'other'}),
   retired:row({table_id:'T_CHAR_DOSSIER',record_id:'retired',record_status:'废弃'})
  },
  T_STATIC_PLACES:{dock_original:row({name:'旧港'})},
  T_DYN_EVENTS:{
   later:row({title:'渡口交信',spine_digest:'苏荷把信交给船夫。',story_time:'rain',location_ref:'dock_original',
    exact_dialogues:'CANARY private quote',source_entry_id:'CANARY source'}, {archive_source:{entry_id:'CANARY metadata'}}),
   earlier:row({title:'雨前',spine_digest:'乌云压城。',story_time:'cloud'}),
   private_event:row({title:'CANARY event',lock_level:'D'})
  },
  M_WORLD_TIME:{
   rain:row({owner_table:'T_DYN_EVENTS',owner_row_uuid:'later',owner_field:'story_time',year:30,original_text:'三十年雨季'}),
   cloud:row({owner_table:'T_DYN_EVENTS',owner_row_uuid:'earlier',owner_field:'story_time',year:29,original_text:'二十九年'})
  },
  T_DYN_EVENT_PARTICIPANTS:{part_original:row({event_ref:'later',entity_ref:'entity_original',role:'participant',
   then_understanding:'CANARY only their perspective'})},
  T_DYN_TASKS:{task_original:row({name:'送信',event_ref:'later',progress_current:0,goal:'送达码头'})},
  T_CHAR_SECRETS:{secret:row({name:'CANARY secret'})},
  T_DYN_CLUES:{
   hidden:row({name:'CANARY plot',visibility:'仅作者可见',shown_content:'CANARY plot'}),
   shown:row({name:'沙粒',visibility:'全体公开',shown_content:'鞋里有沙',revealed_content:'CANARY solution'})
  }
 }
 for(const [entityId,dossierId] of [['entity_original','person_original'],['other_entity','lost']]){
  for(const {tableId,recordId,values} of characterOriginChanges({entityId,dossierId,
   originId:'link_'+entityId,entityValues:{name:'CANARY mirror'}}))
    (tables[tableId]??={})[recordId]=row(values)
 }
 return {state:{schema,tables,runtime:{scope}},revision:4}
}

test('one reader projection separates cards from forms, resolves typed references and orders shared events',()=>{
 const snapshot=fixture(),shelf=createArchiveShelfRecords(snapshot)
 assert.deepEqual(shelf.list('dossier').map(x=>x.title),['苏荷','小溪','旧港'])
 assert.deepEqual(shelf.list('form').map(x=>x.title),['送信','沙粒'])
 assert.equal(shelf.list('event').length,2)
 const [p,friend,dock]=shelf.list('dossier')
 assert.equal(p.tableKey,'T_CHAR_DOSSIER')
 assert.equal(p.table,'人物原点档案')
 assert.equal(p.person,true)
 assert.equal(dock.person,false)
 assert.equal(shelf.detail(p.id).fields.find(x=>x.key==='diction').value,'说话总报准点')
 assert.equal(shelf.detail(p.id).fields.find(x=>x.key==='core_personality_tags').value,'沉着')
 assert.equal(shelf.detail(shelf.list('form')[0].id).fields.find(x=>x.key==='progress_current').value,'0')
 assert.deepEqual(shelf.history().map(x=>x.title),['雨前','渡口交信'])
 const [moment]=shelf.history(p.id)
 assert.equal(moment.time,'三十年雨季')
 assert.equal(moment.text,'苏荷把信交给船夫。')
 assert.equal(shelf.detail(moment.objectId).fields.find(x=>x.key==='location_ref').value,'旧港')
 assert.deepEqual(shelf.detail(p.id).history,shelf.history(p.id))
 assert.deepEqual(shelf.history(friend.id),[])
 assert.deepEqual(shelf.history(dock.id),[moment])
 assert.deepEqual(shelf.history(shelf.list('form')[0].id),[moment])
 assert.doesNotMatch(exposed(shelf),/CANARY|_original|link_entity|M_FIELD_REFERENCES|T_CHAR_DOSSIER#|part_original/)
})

test('only the source reader can export a selected person. Transferred data is a real Atlas document',()=>{
 const source=fixture(),shelf=createArchiveShelfRecords(source),[a,,place]=shelf.list('dossier')
 const exported=shelf.exportPerson(a.id),doc=shelf.person(a.id)
 assert.deepEqual(parseDossier(exported),doc)
 assert.match(shelf.exportPerson(a.id,'md'),/谈吐与声线/)
 assert.doesNotMatch(exported,/小溪|CANARY|渡口|鞋里|_original|true_name|source_entry_id/)
 assert.match(shelf.exportReading(place.id),/旧港/)
 assert.doesNotMatch(shelf.exportReading(place.id),/CANARY|苏荷|渡口交信|_original/)
 assert.equal(shelf.person(place.id),null)
 assert.equal(shelf.exportPerson('T_CHAR_DOSSIER#ownerOnly'),null)
 const dest=new Runtime(initializeState(catalog,{session_ref:'target',branch_ref:'main'}))
 const snapshot={state:dest.data,revision:0,contextKey:'target'}
 const {rows}=receivePerson(doc,snapshot)
 assert.deepEqual(rows.find(x=>x.key==='core_personality_tags').items,['沉着'])
 assert.equal(rows.find(x=>x.key==='name').value,'苏荷')
 const patch=personImportPatch(snapshot,rows)
 assert.equal(patch.changes.find(x=>x.tableId==='T_CHAR_DOSSIER').values.diction,'说话总报准点')
 assert.doesNotMatch(JSON.stringify(patch),/CANARY|小溪|_original|渡口/)
 assert.equal(Object.keys(dest.rows('T_CHAR_DOSSIER')).length,0)
})

test('history contains visible commitments only, without values, log reasons, hidden fields or message reads',()=>{
 const source=fixture(),{tables}=source.state
 const change=(col_key,extra={})=>row({sheet_id:'T_CHAR_DOSSIER',target_row_uuid:'person_original',col_key,
  commit_status:'已提交',after_revision:'3',story_time:'rain',event_ref:'later',reason:'CANARY reason',...extra})
 tables.T_SYS_CHANGE_LOG={
  ok:change('diction'),second:change('public_identity'),other:change('true_name'),hidden:change('current_thought'),
  foreign:change('hair_color',{scope_branch_id:'elsewhere'}),
  hiddenEvent:change('hair_color',{event_ref:'private_event'}),pending:change('hair_color',{commit_status:'候选'}),
  member:change('core_personality_tags'),missing:change('diction',{target_row_uuid:'ownerOnly'}),
  clue:change('name',{sheet_id:'T_DYN_CLUES',target_row_uuid:'shown'})
 }
 for(const k of ['old_value','new_value','readback_value'])poison(tables.T_SYS_CHANGE_LOG.ok.values,k)
 for(const k of ['M_TYPED_VALUES','T_DYN_MESSAGE_CONTENT','T_SYS_SOURCE_FRAGMENTS','X_MEMORY_JOURNAL'])poison(tables,k)
 poison(source.state.runtime,'sources')
 poison(source,'messages')
 const shelf=createArchiveShelfRecords(source)
 const [actor]=shelf.list('dossier')
 assert.equal(shelf.history().length,3)
 const [event,changeSummary]=shelf.history(actor.id)
 assert.equal(changeSummary.time,event.time)
 assert.equal(changeSummary.objectId,actor.id)
 assert.match(changeSummary.text,/措辞/)
 assert.doesNotMatch(changeSummary.text,/发色|黑色|说话总报准点|磅房女工/)
 assert.doesNotMatch(exposed(shelf),/CANARY|old_value|readback|source_entry_id/)
})

test('archive-local handles are immutable and revoked permanently when the view or source authority expires',()=>{
 let allowed=true
 const snapshot=fixture(),view=createArchiveShelfRecords(snapshot,{current:()=>allowed})
 const [p]=view.list('dossier')
 assert.throws(()=>{p.title='伪造'},TypeError)
 assert.throws(()=>{view.detail(p.id).fields[0].value='伪造'},TypeError)
 assert.throws(()=>{view.person(p.id).档案.pop()},TypeError)
 assert.equal(createArchiveShelfRecords(snapshot).detail(p.id),null)
 allowed=false
 assert.deepEqual(view.list(),[])
 allowed=true
 assert.equal(view.detail(p.id),null)
 assert.equal(view.person(p.id),null)
 assert.equal(view.exportPerson(p.id),null)
 assert.deepEqual(view.history(),[])
 assert.equal(view.report().disposed,true)
 assert.equal(view.report().records,0)
 const denied=createArchiveShelfRecords({get state(){assert.fail()}},{current:()=>false})
 assert.deepEqual(denied.list(),[])
 assert.deepEqual(createArchiveShelfRecords({state:{schema:{},tables:{}}}).history(),[])
})

test('a selected checkpoint uses its own historical scope, with incomplete or absent supporting sheets',()=>{
 const snapshot=fixture()
 snapshot.state.runtime={scope:{...scope,branch_ref:'other'}}
 snapshot.journal={scope}
 const view=createArchiveShelfRecords(snapshot)
 assert.doesNotMatch(exposed(view),/CANARY/)
 delete snapshot.state.tables.M_FIELD_REFERENCES
 delete snapshot.state.tables.M_LIST_VALUES
 const restored=createArchiveShelfRecords(snapshot)
 const [actor]=restored.list('dossier')
 assert.equal(actor.title,'苏荷')
 assert.doesNotMatch(exposed(restored),/CANARY|_original/)
})

const grant=(table,id,field,extra={})=>row({owner_table:table,owner_row_uuid:id,owner_field:field,
 permission:'read',audience_kind:'public',decision:'allow',value_state:'known',...extra})
const dossier='T_CHAR_DOSSIER'
test('row defaults, cell denials, private audiences and unresolved gates protect children and change history',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const p=tables.T_CHAR_DOSSIER.person_original
 poison(p.values,'diction')
 tables.M_ACCESS_RULES={
  visible:grant(dossier,'person_original',''),
  cell:grant(dossier,'person_original','diction',{decision:'deny'}),
  conditional:grant(dossier,'person_original','hair_color',{decision:'conditional'}),
  child:grant('M_LIST_VALUES','atom_original','text_value',{audience_kind:'author'}),
  participant:grant('T_DYN_EVENT_PARTICIPANTS','part_original','event_ref',{value_state:'unknown'}),
  private:grant(dossier,'friend_original','',{audience_kind:'character'}),
  event:grant('T_DYN_EVENTS','earlier','',{decision:'deny'}),
  nameOnly:grant(dossier,'person_original','name',{permission:'commit',decision:'deny'})
 }
 tables.T_SYS_CHANGE_LOG={change:row({sheet_id:dossier,target_row_uuid:'person_original',col_key:'diction',
  commit_status:'已提交',after_revision:4})}
 tables.X_RECORD_META.selected=row({record_id:'person_original',table_id:dossier,default_disclosure:'visible'})
 const view=createArchiveShelfRecords(snapshot)
 assert.deepEqual(findShelfPeople(snapshot),[{title:'苏荷',index:0}])
 const [p1]=view.list('dossier')
 assert.equal(view.person(p1.id).名称,'苏荷')
 assert.deepEqual(view.history(p1.id),[])
 assert.doesNotMatch(exposed(view),/小溪|CANARY|雨前|措辞|黑色|沉着|只说短句/)
 tables.X_RECORD_META.selected.values.default_disclosure='missing'
 assert.deepEqual(findShelfPeople(snapshot),[])
 assert.doesNotMatch(exposed(createArchiveShelfRecords(snapshot)),/说话总报准点|CANARY mirror/)
})

test('cross-save name search touches only people and authorization, retaining duplicate names and stable person indexes',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 tables.T_CHAR_DOSSIER.unnamed=row({public_identity:'无名'})
 tables.T_CHAR_DOSSIER.blocked=row({name:'CANARY forbidden'})
 tables.T_CHAR_DOSSIER.locked=row({name:'CANARY locked',lock_level:'L3'})
 tables.T_CHAR_DOSSIER.second=row({name:'苏荷'})
 tables.T_CHAR_DOSSIER.roman=row({name:'Ｉｒｉｓ　Rose'})
 tables.M_ACCESS_RULES={secret:grant(dossier,'blocked','name',{audience_kind:'author'})}
 const expected=createArchiveShelfRecords(snapshot).list('dossier').filter(x=>x.person)
  .map(({title},index)=>({title,index}))
 assert.deepEqual(expected.map(x=>x.title),['苏荷','小溪','苏荷','Ｉｒｉｓ　Rose'])
 for(const id of ['T_DYN_EVENTS','M_LIST_VALUES','M_TYPED_VALUES','T_SYS_CHANGE_LOG','T_DYN_MESSAGE_CONTENT'])poison(tables,id)
 poison(tables.T_CHAR_DOSSIER.person_original.values,'diction')
 poison(tables.T_CHAR_DOSSIER.blocked.values,'name')
 poison(snapshot.state.runtime,'sources')
 assert.deepEqual(findShelfPeople(snapshot),expected)
 assert.deepEqual(findShelfPeople(snapshot,'苏'),[{title:'苏荷',index:0},{title:'苏荷',index:2}])
 assert.deepEqual(findShelfPeople(snapshot,' iris    ROSE '),[{title:'Ｉｒｉｓ　Rose',index:3}])
 assert.deepEqual(findShelfPeople(snapshot,'CANARY'),[])
 assert.deepEqual(findShelfPeople({}),[])
})

test('conditional, incomplete or stale public grants never authorize a hidden name',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const access=grant(dossier,'person_original','name')
 tables.M_ACCESS_RULES={access}
 for(const field of ['permission','decision','value_state','owner_field','audience_kind','condition_ref']){
  access.states[field]='unknown'
  assert.deepEqual(findShelfPeople(snapshot,'苏荷'),[])
  assert.equal(createArchiveShelfRecords(snapshot).list().some(x=>x.title==='苏荷'),false)
  delete access.states[field]
 }
 access.values.condition_ref='gate'
 assert.deepEqual(findShelfPeople(snapshot,'苏荷'),[])
 delete access.values.condition_ref
 tables.X_RECORD_META.bad=row({table_id:'M_ACCESS_RULES',record_id:'access',scope_branch_id:'other'})
 assert.deepEqual(findShelfPeople(snapshot,'苏荷'),[])
})

test('a denied field cannot reappear through a second reference to its atom or a restricted log',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const friend=tables.T_CHAR_DOSSIER.friend_original
 friend.values.core_personality_tags=['atom_original']
 friend.states.core_personality_tags='known'
 tables.T_SYS_CHANGE_LOG={x:row({sheet_id:dossier,target_row_uuid:'friend_original',col_key:'diction',
  commit_status:'已提交',after_revision:5})}
 tables.M_ACCESS_RULES={
  allow:grant(dossier,'person_original','core_personality_tags'),
  deny:grant(dossier,'person_original','core_personality_tags',{decision:'deny'}),
  privateLog:grant('T_SYS_CHANGE_LOG','x','old_value',{decision:'deny'})
 }
 const view=createArchiveShelfRecords(snapshot)
 assert.equal(view.history().length,2)
 assert.doesNotMatch(exposed(view),/沉着|CANARY/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {initializeState} from '../engine/materials.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {readerAccess} from '../engine/archive-reader.mjs'
import {TYPE_TABLE,assignmentId} from '../engine/object-registry.mjs'
import {createRecordSource} from '../engine/record-source.mjs'
import {characterOriginChanges} from '../engine/character-identity.mjs'
import {narrativeRoster} from '../engine/narrative-material.mjs'
import {compileRecordComposition} from '../engine/record-composition.mjs'
import {WORLDLINE_TABLE,WORLDLINE_RECORD} from '../engine/worldline-config.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',Q='M_QUANTITIES',L='M_LIST_VALUES'
const row=values=>({values,states:Object.fromEntries(Object.keys(values).map(k=>[k,'known'])),metadata:{}})
const scoped=(entityId,dossierId)=>({database:true,entityId,dossierId})
const person=subject=>({subject,table:D})
const explicit=(recordId,table=D)=>({subject:'record',table,recordId})
function scope(){
 return {world_ref:'w',session_ref:'s',branch_ref:'b',playerBinding:scoped('actor','main')}
}
function grant(table,id,key,extra={}){
 return row({owner_table:table,owner_row_uuid:id,owner_field:key,audience_kind:'public',permission:'read',
  decision:'deny',value_state:'known',...extra})
}
const poison=(object,key)=>Object.defineProperty(object,key,{enumerable:true,get(){assert.fail('unrequested field: '+key)}})
function member(table,id,key,values){
 return row({owner_table:table,owner_row_uuid:id,owner_field:key,value_state:'known',...values})
}
function fixture(){
 const schema=Object.fromEntries(catalog.tables.map(t=>[t.id,t]))
 const tables={
  [D]:{
   main:row({name:'苏荷',diction:'总报准点',age_raw:'years',birth_precision:'year',
    languages:['a','b','c','denied','hidden'],birth_place_ref:'port',true_name:'SECRET',current_thought:'SECRET'}),
   friend:row({name:'船夫'}),other:row({name:'船夫'}),lone:row({name:'看灯人'}),
   locked:row({name:'SECRET locked',lock_level:'L2'}),lost:row({name:'SECRET branch'})
  },
  [Q]:{years:member(D,'main','age_raw',{value:0,quantity_mode:'exact',unit_ref:'age'})},
  M_UNITS:{age:row({label:'岁'}),boxes:row({label:'箱'})},
  [L]:{
   a:member(D,'main','languages',{item_type:'text',text_value:'汉语'}),
   b:member(D,'main','languages',{item_type:'number',number_value:0}),
   c:member(D,'main','languages',{item_type:'boolean',boolean_value:false}),
   denied:member(D,'main','languages',{item_type:'reference',target_table:D,target_row_uuid:'locked'}),
   hidden:member(D,'main','languages',{item_type:'text',text_value:'SECRET word'})
  },
  T_STATIC_PLACES:{port:row({name:'旧港'})},
  T_DYN_ENTITY_GAUGES:{zero:row({name:'运量',value:0,unit:'boxes',entity_id:'actor'})},
  T_DYN_CLUES:{
   visible:row({name:'留沙',visibility:'全体公开',shown_content:'鞋上的沙',revealed_content:'SECRET end'}),
   private:row({name:'SECRET clue',visibility:'仅读者可见',shown_content:'SECRET clue details'})
  },
  T_CHAR_SECRETS:{private:row({name:'SECRET'})},
  X_RECORD_META:{forbidden:row({table_id:D,record_id:'lost',scope_branch_id:'sibling'})},
  M_ACCESS_RULES:{deny:grant(L,'hidden','text_value')}
 }
 schema[WORLDLINE_TABLE]={id:WORLDLINE_TABLE,fields:[]}
 tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:row({focus_character_refs:['guest','actor','friend','other','main','locked'],
  interaction_target_ref:'lone'})}
 for(const [entityId,dossierId] of [['actor','main'],['guest','friend'],['remote','other'],['secret','locked']]){
  for(const change of characterOriginChanges({entityId,dossierId,originId:'link-'+entityId,entityValues:{name:'SECRET stale entity'}}))
   (tables[change.tableId]??={})[change.recordId]=row(change.values)
 }
 return {state:{schema,tables,runtime:{scope:scope()}},revision:23,contextKey:'archive'}
}

test('real origin edges resolve each registered role, keep homonyms, and suppress duplicate references to the player',()=>{
 const snapshot=fixture(),roster=narrativeRoster(snapshot.state,snapshot.state.runtime.scope)
 const source=createRecordSource(snapshot,{roster,access:readerAccess(snapshot)})
 assert.deepEqual(source.resolve(person('player')),['main'])
 assert.deepEqual(source.resolve(person('focus')),['friend','other'])
 assert.deepEqual(source.resolve(person('interaction')),['lone'])
 assert.deepEqual(source.resolve({subject:'focus',table:E}),['guest','remote'])
 assert.deepEqual(source.resolve({subject:'interaction',table:E}),[])
 assert.deepEqual(source.resolve(explicit('other')),['other'])
 assert.deepEqual(source.resolve(explicit('船夫')),[])
 assert.deepEqual(source.resolve(explicit('secret',E)),[])
 assert.deepEqual(createRecordSource(snapshot).resolve(person('player')),['main'])
 assert.deepEqual(createRecordSource(snapshot).resolve(person('focus')),['friend','other'])
})

test('composition receives typed zero, a real unit, a translated enum and only public reference labels',async()=>{
 const snapshot=fixture(),source=createRecordSource(snapshot)
 const {cell}=source
 assert.deepEqual(cell(D,'main','age_raw'),{state:'known',value:0,unit:'岁'})
 assert.deepEqual(cell(D,'main','birth_precision'),{state:'known',value:'year',display:'精确到年'})
 assert.deepEqual(cell(D,'main','birth_place_ref'),{state:'known',value:'旧港',display:'旧港'})
 assert.equal(cell(D,'main','languages').value,'汉语、0、否')
 assert.deepEqual(cell('T_DYN_ENTITY_GAUGES','zero','value'),{state:'known',value:0,unit:'箱'})
 assert.equal(cell('T_DYN_ENTITY_GAUGES','zero','entity_id').display,'苏荷')
 const plan=compileRecordComposition({
  fields:{姓名:{key:'name'},年龄:{key:'age_raw',kind:'number',expression:'{x}{单位}'},
   精度:{key:'birth_precision',kind:'enum'},出生地:{key:'birth_place_ref',kind:'reference'},
   真名:{key:'true_name'},语言:{key:'languages'}},
  macros:{人物:{subject:'player',template:{parts:['{姓名}','{年龄}','{精度}','{出生地}','真名 {真名}','{语言}'],separator:'，'}}},
  template:'{{人物}}'})
 const result=await plan.render({current:()=>true,permit:()=>true,resolve:s=>source.resolve(person(s)),
  read:(id,keys)=>Object.fromEntries(keys.map(k=>[k,cell(D,id,k)]))})
 assert.equal(result.text,'苏荷，0岁，精确到年，旧港，汉语、0、否')
})

test('explicit entity names and references both use the current authorized origin without opening the old cache',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const actor=tables[E].actor
 poison(actor.values,'name')
 for(const state of ['known','derived']){
  actor.states.name=state
  tables[D].main.values.name='新名字'
  const source=createRecordSource(snapshot)
  assert.equal(source.cell(E,'actor','name').value,'新名字')
  assert.equal(source.cell('T_DYN_ENTITY_GAUGES','zero','entity_id').display,'新名字')
  assert.deepEqual(source.resolve(person('player')),['main'])
 }
 tables.M_ACCESS_RULES.hide=grant(D,'main','name')
 poison(tables[D].main.values,'name')
 const denied=createRecordSource(snapshot)
 assert.equal(denied.cell(E,'actor','name'),null)
 assert.equal(denied.cell('T_DYN_ENTITY_GAUGES','zero','entity_id'),null)
 assert.deepEqual(denied.resolve(person('player')),[])
})

test('role discovery masks denied identities and selections before the shared roster sees them',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const roster=narrativeRoster(snapshot.state,snapshot.state.runtime.scope)
 tables.M_ACCESS_RULES.hide=grant(D,'other','name')
 poison(tables[D].other.values,'name')
 poison(tables[E].remote.values,'name')
 assert.deepEqual(createRecordSource(snapshot).resolve(person('focus')),['friend'])
 for(const key of ['focus_character_refs','interaction_target_ref']){
  tables.M_ACCESS_RULES[key]=grant(WORLDLINE_TABLE,WORLDLINE_RECORD,key)
  poison(tables[WORLDLINE_TABLE][WORLDLINE_RECORD].values,key)
 }
 for(const source of [createRecordSource(snapshot),createRecordSource(snapshot,{roster})]){
  assert.deepEqual(source.resolve(person('focus')),[])
  assert.deepEqual(source.resolve(person('interaction')),[])
  assert.deepEqual(source.resolve(person('player')),['main'])
 }
})

test('discovering the cast does not open unrelated origins or suppress a later explicit request',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 tables[E].pier=row({name:'旧名',kind:'place',origin_record_ref:'location'})
 tables.M_FIELD_REFERENCES.location=row({...tables.M_FIELD_REFERENCES['link-actor'].values,
  owner_row_uuid:'pier',target_table:'T_STATIC_PLACES',target_row_uuid:'port'})
 let reads=0
 const places=tables.T_STATIC_PLACES
 Object.defineProperty(tables,'T_STATIC_PLACES',{get(){reads++;return places}})
 const source=createRecordSource(snapshot)
 assert.deepEqual(source.resolve(person('focus')),['friend','other'])
 assert.equal(reads,0)
 assert.equal(source.cell(E,'pier','name').value,'旧港')
})

test('explicit reads do not touch any unrelated sheet, roster, sibling row or unrequested property',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 poison(tables,'T_DYN_MESSAGE_CONTENT')
 poison(tables,'T_STATIC_PLACES')
 poison(tables[D],'other')
 poison(tables[D].main.values,'diction')
 poison(tables[D].main.values,'true_name')
 const source=createRecordSource(snapshot,{get roster(){assert.fail('unused roster')}})
 assert.deepEqual(source.resolve(explicit('main')),['main'])
 assert.deepEqual(source.cell(D,'main','name'),{state:'known',value:'苏荷'})
 assert.equal(source.cell(D,'main','true_name'),null)
 assert.equal(source.cell('T_DYN_MESSAGE_CONTENT','raw','content'),null)
})

test('denials apply to origin, dossier, label, helper, linked record and field. New grants require a fresh projection',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const roster=narrativeRoster(snapshot.state,snapshot.state.runtime.scope)
 const old=readerAccess(snapshot)
 tables.M_ACCESS_RULES.identity=grant('M_FIELD_REFERENCES','link-actor','target_row_uuid')
 tables.M_ACCESS_RULES.field=grant(D,'main','diction')
 tables.M_ACCESS_RULES.origin=grant('T_STATIC_PLACES','port','name',{decision:'conditional'})
 tables.M_ACCESS_RULES.hidden=grant(D,'other','',{audience_kind:'author',decision:'allow'})
 tables.M_ACCESS_RULES.quantity=grant(Q,'years','value',{decision:'allow',value_state:'unknown'})
 poison(tables[D].main.values,'diction')
 const source=createRecordSource(snapshot,{roster})
 assert.deepEqual(source.resolve(person('player')),[])
 assert.deepEqual(source.resolve(person('focus')),['friend'])
 assert.equal(source.cell(D,'main','age_raw'),null)
 assert.equal(source.cell(D,'main','birth_place_ref'),null)
 assert.equal(source.cell(D,'main','diction'),null)
 assert.equal(source.cell(E,'actor','name'),null)
 assert.equal(source.cell(D,'lost','name'),null)
 assert.equal(source.cell(D,'locked','name'),null)
 assert.equal(source.cell(D,'main','current_thought'),null)
 assert.equal(source.cell(Q,'years','value'),null)
 const separate=fixture()
 separate.state.tables.M_ACCESS_RULES.player=grant(D,'main','name')
 assert.equal(createRecordSource(separate,{access:old}).cell(D,'main','name'),null)
})

test('settings list only supported, authorized tables, records and columns without returning raw values',()=>{
 const snapshot=fixture()
 snapshot.state.tables.M_ACCESS_RULES.remove=grant(D,'main','diction')
 const source=createRecordSource(snapshot)
 const options=source.options(),d=options.find(t=>t.id===D)
 assert.equal(d.label,'人物原点档案')
 assert.deepEqual(d.records.map(r=>r.label),['苏荷','船夫','船夫','看灯人'])
 assert.equal(d.fields.find(x=>x.key==='name').label,'显示名称')
 assert.equal(d.fields.some(x=>x.key==='diction'),false)
 assert.doesNotMatch(JSON.stringify(options),/SECRET|总报准点|true_name|current_thought|M_ACCESS_RULES|M_QUANTITIES|M_LIST_VALUES|T_CHAR_SECRETS/)
 assert.throws(()=>d.records.pop(),TypeError)
 assert.equal(source.cell('T_DYN_CLUES','visible','revealed_content'),null)
 assert.equal(source.cell('T_DYN_CLUES','visible','shown_content').value,'鞋上的沙')
 assert.deepEqual(source.resolve(explicit('private','T_DYN_CLUES')),[])
})

test('Runtime-generated rows preserve typed quantities and ownership, unknown and borrowed child cells are never guessed',()=>{
 const engine=new Runtime(initializeState(catalog,scope()))
 engine.newRecord('M_UNITS',{label:'岁'},'y')
 engine.newRecord(D,{name:'禾苗',age_raw:'age'},'main')
 for(const change of characterOriginChanges({entityId:'actor',dossierId:'main',originId:'origin'}))
  engine.newRecord(change.tableId,change.values,change.recordId)
 engine.newRecord(Q,{owner_table:D,owner_row_uuid:'main',owner_field:'age_raw',value_state:'known',quantity_mode:'exact',value:0,unit_ref:'y'},'age')
 const snapshot={state:engine.data,revision:1}
 const source=createRecordSource(snapshot)
 assert.deepEqual(source.resolve(person('player')),['main'])
 assert.deepEqual(source.cell(D,'main','age_raw'),{state:'known',value:0,unit:'岁'})
 engine.rows(Q).age.states.value='derived'
 assert.deepEqual(createRecordSource(snapshot).cell(D,'main','age_raw'),{state:'derived',value:0,unit:'岁'})
 engine.rows(Q).age.states.value='unknown'
 assert.equal(createRecordSource(snapshot).cell(D,'main','age_raw'),null)
 engine.rows(Q).age.states.value='known'
 engine.rows(Q).age.values.owner_row_uuid='someone'
 assert.equal(createRecordSource(snapshot).cell(D,'main','age_raw'),null)
})

test('unknown and suppressed support metadata cannot turn into a default grant or an assumed exact quantity',()=>{
 const snapshot=fixture(),{tables}=snapshot.state
 const roster=narrativeRoster(snapshot.state,snapshot.state.runtime.scope)
 tables.M_ACCESS_RULES.origin=grant('M_FIELD_REFERENCES','link-actor','resolution_status')
 tables.M_ACCESS_RULES.quantity=grant(Q,'years','quantity_mode')
 tables.M_ACCESS_RULES.hiddenState=grant(L,'a','value_state')
 const source=createRecordSource(snapshot,{roster})
 assert.deepEqual(source.resolve(person('player')),[])
 assert.equal(source.cell(D,'main','age_raw'),null)
 assert.equal(source.cell(D,'main','languages').value,'0、否')
 assert.equal(source.cell(D,'main','not_a_field'),null)
 assert.deepEqual(createRecordSource({}).resolve(person('player')),[])
 assert.deepEqual(createRecordSource({}).options(),[])
})

test('private and model-owned fields cannot be selected; boolean false and scalar zero remain typed',()=>{
 const source=fixture(),{schema,tables}=source.state
 schema.Extra={label:'计数',id:'Extra',fields:[
  {key:'name',label:'名称',type:'TEXT'},{key:'enabled',label:'开关',type:'BOOLEAN'},
  {key:'n',label:'次数',type:'INTEGER'},{key:'trace',type:'TEXT',program_owned:true},
  {key:'acl',type:'TEXT',lock_level:'D'},{key:'expression',type:'EXPR'},
  {key:'detail',type:'TEXT',prompt_omit:true}
 ]}
 const protectedKeys=['trace','acl','expression','detail']
 const extra=row({name:'开关一',enabled:false,n:0})
 for(const k of protectedKeys){extra.states[k]='known';poison(extra.values,k)}
 tables.Extra={only:extra}
 const read=createRecordSource(source)
 assert.deepEqual(read.cell('Extra','only','enabled'),{state:'known',value:false})
 assert.deepEqual(read.cell('Extra','only','n'),{state:'known',value:0})
 for(const k of protectedKeys)assert.equal(read.cell('Extra','only',k),null)
 assert.deepEqual(read.options().find(t=>t.id==='Extra').fields.map(f=>f.key),['name','enabled','n'])
})

test('a requested scalar is read once per source without prefetching unrelated names or descriptions',()=>{
 const snapshot=fixture(),values=snapshot.state.tables[D].main.values
 let reads=0
 poison(values,'name')
 Object.defineProperty(values,'diction',{get(){reads++;return '短句'}})
 const source=createRecordSource(snapshot)
 assert.deepEqual(source.resolve(explicit('main')),['main'])
 assert.equal(source.cell(D,'main','diction').value,'短句')
 assert.equal(source.cell(D,'main','diction').value,'短句')
 assert.equal(reads,1)
})

test('current scene can supply a place without merging two scenes, equal labels or coincident row IDs',()=>{
 const s=fixture(),{tables,runtime}=s.state,scene='T_DYN_SCENE_SPACE',place='T_STATIC_PLACES'
 tables[place].night=row({name:'旧港',fixed_layout:'书摊'})
 tables[place].port=row({name:'旧港',fixed_layout:'石阶'})
 tables[scene]={night:row({name:'巡夜',place_ref:'port',weather:'雨'}),morning:row({name:'启程',place_ref:'port',weather:'晴'})}
 runtime.scope.scene_ref='night'
 const active={table:scene,subject:'scene'},local={table:place,subject:'scene'}
 const via={...active,field:'place_ref'},linked={table:place,subject:'linked',via}
 const who=()=>createRecordSource(s)
 const first=who()
 assert.deepEqual(first.resolve(active),['night'])
 assert.deepEqual(first.resolve(local),['port'])
 assert.deepEqual(first.resolve(linked),['port'])
 assert.ok(first.options().find(t=>t.id===place).links.some(v=>v.table===scene&&v.field==='place_ref'))
 assert.deepEqual(first.resolve({table:place,subject:'linked',via:{...person('player'),field:'birth_place_ref'}}),['port'])
 assert.deepEqual(first.resolve({...linked,table:D}),[])
 assert.deepEqual(first.resolve({...linked,via:{...via,field:'name'}}),[])
 assert.deepEqual(first.resolve({...linked,via:{...via,subject:'linked'}}),[])
 assert.deepEqual(first.resolve({...linked,via:{...via,subject:'focus'}}),[])
 runtime.scope.scene_ref='morning'
 assert.deepEqual(who().resolve(active),['morning'])
 assert.deepEqual(who().resolve(local),['port'])
 tables[scene].morning.values.place_ref='night'
 assert.deepEqual(who().resolve(local),['night'])
 tables.M_ACCESS_RULES.no=grant(scene,'morning','place_ref')
 assert.deepEqual(who().resolve(local),[])
 delete tables.M_ACCESS_RULES.no
 tables.M_ACCESS_RULES.no=grant(place,'night','')
 assert.deepEqual(who().resolve(local),[])
 runtime.scope.scene_ref='gone'
 assert.deepEqual(who().resolve(active),[])
 assert.deepEqual(who().resolve(local),[])
});

test('a registered group cannot use an unrevealed clue to select a macro branch',async()=>{
 const {createConditionService}=await import('../tables/condition-service.js')
 const source=fixture(),{tables}=source.state
 const service=createConditionService({getContext:()=>assert.fail(),database:{read:()=>assert.fail(),commitGate:()=>assert.fail()},draw:()=>assert.fail()})
 tables.T_SYS_SOURCE_ROUTES={gate:row({row_uuid:'gate',source_name:'线索入口',source_type:'worldbook',activation_condition:'check'})}
 tables.M_CONDITIONS={check:row({row_uuid:'check',owner_table:'T_SYS_SOURCE_ROUTES',owner_row_uuid:'gate',owner_field:'activation_condition',
  group_key:'gate',sequence:0,combine:'all',predicate_kind:'comparison',lhs_ref:'clue',comparator:'eq',rhs_kind:'text',rhs_text:'SECRET end',value_state:'known'})}
 tables.M_FIELD_REFERENCES.clue=row({row_uuid:'clue',owner_table:'M_CONDITIONS',owner_row_uuid:'check',owner_field:'lhs_ref',
  target_table:'T_DYN_CLUES',target_row_uuid:'visible',target_field:'revealed_content',reference_kind:'cell',resolution_status:'resolved'})
 assert.deepEqual(service.projectConditions(source),[])
 assert.equal(service.projectConditions(source,['gate']).has('gate'),false)
 const clue=tables.T_DYN_CLUES.visible
 clue.values.stage='已兑现';clue.states.stage='known'
 assert.equal(service.projectConditions(source,['gate']).get('gate')?.matched,true)
})

test('a membership predicate follows only readable, single role and reference targets',()=>{
 const s=fixture(),{tables}=s.state
 const place='T_STATIC_PLACES',requires={types:['导航'],capabilities:['引航']}
 const item=(table,recordId)=>row({entry:{table,recordId,types:['导航']}})
 tables[TYPE_TABLE]={definitions:row({entry:[{id:'导航',label:'导航',parents:[],capabilities:['引航']}]}),
  [assignmentId(D,'main')]:item(D,'main'),[assignmentId(place,'port')]:item(place,'port')}
 const linked={subject:'linked',table:place,via:{...person('player'),field:'birth_place_ref'}}
 const test=target=>createRecordSource(s).membership({...target,requires})
 assert.equal(test(person('player')),true)
 assert.equal(test({...person('player'),table:E}),true)
 assert.equal(test(person('interaction')),false)
 assert.equal(test(person('focus')),null)
 assert.equal(test(explicit('locked')),null)
 assert.equal(test(explicit('lost')),null)
 assert.equal(test(linked),true)
 tables.M_ACCESS_RULES.hidden=grant(D,'main','birth_place_ref')
 assert.equal(test(linked),null)
 assert.equal(test(person('player')),true)
 delete tables.M_ACCESS_RULES.hidden
 tables.M_ACCESS_RULES.target=grant(place,'port','name')
 assert.equal(test(linked),null)
 delete tables.M_ACCESS_RULES.target
 tables[D].main.values.birth_place_ref='unresolved'
 assert.equal(test(linked),null)
})

test('worldbook age profiles use the active dossier numeric child and honor its own access rule',async()=>{
 const {compileWorldbooks,deliverWorldbooks}=await import('../engine/worldbook-runtime.mjs')
 const {createWorkspaceQueries}=await import('../engine/workspace-queries.mjs')
 const snapshot=fixture(),{tables}=snapshot.state
 const program=compileWorldbooks([{name:'生长',entries:[
  {uid:0,content:'@tisya/1\n@define 人物\n@macro 年龄 {"table":"T_CHAR_DOSSIER","subject":"player","field":"age_raw","mode":"value"}'},
  {uid:1,content:'@tisya/1\n@entry 幼年\n@when {"macro":"年龄","compare":"lt","value":"12"}\n---\n幼年 {{年龄}}'},
  {uid:2,content:'@tisya/1\n@entry 少年\n@when {"macro":"年龄","compare":"gte","value":"12"}\n---\n少年 {{年龄}}'}
 ]}])
 const send=async()=> (await deliverWorldbooks(program,{snapshot,playerBinding:scope().playerBinding,lineage:'growth',messages:[],
  current:()=>true,type:'normal',queries:(opts,snap,project)=>createWorkspaceQueries({...opts,select:async f=>f(snap)},project)})).text
 tables[Q].years.values.value=5
 assert.match(await send(),/^幼年 5/)
 tables[Q].years.values.value=15
 assert.match(await send(),/^少年 15/)
 tables.M_ACCESS_RULES.age=grant(Q,'years','value')
 assert.equal(await send(),'')
})

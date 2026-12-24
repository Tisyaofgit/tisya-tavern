import {test} from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {initializeState,materials} from '../engine/materials.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {combineDossiers} from '../engine/dossier-routing.mjs'
import {WORLDLINE_TABLE,WORLDLINE_RECORD,WORLDLINE_SCHEMA} from '../engine/worldline-config.mjs'
import {planWorkshop} from '../engine/workshop-store.mjs'
import {publicGrid,publicLife} from '../engine/workshop-material.mjs'
import {atlas,current,enter,obj} from '../engine/atelier/atlas.mjs'
import {open,advance,defaults} from '../engine/atelier/game.mjs'
import {catalogRules} from '../engine/atelier/rules.mjs'
import {profiles} from '../engine/atelier/story.mjs'
import {createMap} from '../engine/atelier/grid.mjs'
import {historySendFixture} from './fixtures/history-send.mjs'
const binding={database:true,entityId:'p',dossierId:'p'}
const cfg={playerBinding:binding,narrativeReading:true}
const make=()=>new Runtime(initializeState(catalog))
function actor(e,id,name,level,values={}){
 e.newRecord('T_CHAR_DOSSIER',{name,gender:'女',public_identity:'钟楼职工',presence_impression:'仪态'+id,voice:'声口'+id,short_term_plans:'计划'+id,...values},id)
 e.newRecord('T_SYS_ENTITIES',{name,kind:'character'},id)
 if(level)e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'current',entity_ref:id,focus_level:level},'part-'+id)
}
const text=e=>{
 const slots=materials(e,cfg)
 combineDossiers(slots,()=>true)
 return slots.tisya_material_character_archives
}
test('watchlist and player never use an interaction place, explicit target ranks first and the fourth participant stays detailed',()=>{
 const e=make()
 e.data.schema[WORLDLINE_TABLE]=WORLDLINE_SCHEMA
 e.data.tables[WORLDLINE_TABLE]={[WORLDLINE_RECORD]:{states:{focus_character_refs:'known',interaction_target_ref:'known'},values:{focus_character_refs:['follow','follow','p'],interaction_target_ref:'d'}}}
 e.newRecord('T_DYN_SCENE_SPACE',{name:'候船台'},'current')
 actor(e,'p','阿衡','在场焦点',{manifest:'苏荷'.repeat(6)+'小陈'.repeat(5)+'同名'.repeat(8)})
 actor(e,'follow','常念')
 for(const id of ['a','b','c','d'])actor(e,id,'旅人'+id,'在场焦点')
 actor(e,'minor','在场同事','在场次要')
 actor(e,'bg','苏荷')
 actor(e,'low','小陈')
 actor(e,'one','同名');actor(e,'two','同名')
 const doc=text(e)
 assert.equal(doc.match(/完整版/g).length,5)
 assert.equal(doc.match(/详细版/g).length,2)
 assert.equal(doc.match(/简略版/g).length,1)
 assert.equal(doc.match(/简介版/g).length,3)
 assert.match(doc,/【Ch01】阿衡（完整版）/)
 assert.match(doc,/苏荷（简略版）[^【]*仪态bg/)
 assert.match(doc,/旅人c（详细版）[^【]*声口c/)
 assert.match(doc,/小陈（简介版）/)
 assert.match(doc,/计划d/);assert.match(doc,/计划follow/)
 assert.doesNotMatch(doc,/计划c|计划bg|仪态low|声口bg|计划minor|仪态one|仪态two/)
 assert.equal(doc.match(/【Ch\d+】/g).length,11)
 const separate=materials(e,cfg)
 combineDossiers(separate,k=>!k.endsWith('player_archive'))
 assert.doesNotMatch(separate.tisya_material_character_archives,/计划p/)
})
function progress(){
 const a=atlas()
 a.team=Array.from({length:4},()=>({values:{name:'SECRET_NAME'},visible:[]}))
 a.share={map:true,owner:'p',life:'numbers'}
 const g=profiles(createMap(open(defaults,{name:'青禾',wish:'SECRET_WISH'},1,null,{flow:{}},structuredClone(catalogRules))))
 return {atlas:a,game:g}
}
function committed(e,data){
 const bundle={state:e.data,revision:0,contextKey:'test'}
 const {patch}=planWorkshop(bundle,null,data)
 for(const schema of patch.schema){e.data.schema[schema.id]=schema;e.data.tables[schema.id]={}}
 for(const row of patch.changes)e.newRecord(row.tableId,row.values,row.recordId)
}
test('nested grid hides a private parent, has one physical location per prop and uses only observed surfaces',()=>{
 const {atlas:a}=progress()
 const parent=current(a),item=obj(parent)
 enter(a)
 const m=current(a);m.sky='星夜';m.walls=['青瓷砖','默认','默认','默认']
 const shown=publicGrid(a.path.map(id=>a.maps[id]))
 assert.match(shown,/Grid03/);assert.match(shown,/青瓷砖/);assert.match(shown,/星夜/)
 item.hidden=true
 assert.equal(publicGrid(a.path.map(id=>a.maps[id])),'')
})
test('workshop state attaches only to its bound story owner, map and life are independently switchable, no side effects',()=>{
 const e=make(),d=progress();actor(e,'p','沈川');actor(e,'q','同事')
 d.game=advance(d.game,'event','shore')
 const before=structuredClone(d.game)
 const words=publicLife(d.game,'words').join('\n')
 assert.doesNotMatch(words,/力量 \d|体力 \d|生命上限 \d|经验 \d|SECRET/)
 assert.deepEqual(publicLife(d.game,'off'),[])
 assert.deepEqual(d.game,before)
 committed(e,d)
 const all=materials(e,cfg)
 assert.match(all.tisya_material_player_archive,/体力 14\/16/)
 assert.equal(all.tisya_material_player_archive.match(/精力 \d+\/100/g).length,1)
 assert.match(all.tisya_material_location_context,/Grid02/)
 assert.doesNotMatch(Object.values(all).join(''),/SECRET_NAME|SECRET_WISH/)
 const other=materials(e,{...cfg,playerBinding:{database:true,entityId:'q',dossierId:'q'}})
 assert.doesNotMatch(other.tisya_material_player_archive,/力量 4/)
 for(const settings of [{...cfg,audience:'reader'},{...cfg,branch_ref:'elsewhere'},{...cfg,session_ref:'other'}]){
  const out=materials(e,settings)
  assert.doesNotMatch(Object.values(out).join(''),/体力 14\/16|【Grid01】/)
 }
})
test('final host messages have one dossier layer, preserve the player pointer, rules first and optional workshop data',async()=>{
 const e=make()
 e.newRecord('T_DYN_SCENE_SPACE',{name:'候船台'},'current')
 actor(e,'p','沈川');actor(e,'f','陆弥','在场焦点',{persona_dynamics:{values:{'desires.求亲.light':85}}})
 e.newRecord('T_DYN_ENTITY_GAUGES',{name:'理智',entity_id:'f',field_key:'resource.san',value:7,maximum:8},'sanity')
 e.newRecord('T_STATIC_WORLD_RULES',{name:'封闸',proposition:'十八点落潮封闸。'},'wr')
 const d=progress()
 committed(e,d)
 const {host,send}=await historySendFixture({initialState:e.data})
 const config=host.config.read();config.story={...config.story,userName:'沈川',userBinding:binding}
 await host.config.save(config)
 const {payload}=await send()
 const msg=payload.messages.map(m=>m.content).join('\n')
 for(const token of ['<ReadingContract>','<SystemGuide>','<CharacterDossier>','主控绑定：@Ch01','沈川（完整版）','陆弥（完整版）','资源槽　@Eg01','求亲·光＝亲近需求','求亲·光 85/100','【Grid01】','体力 16/16']){
  assert.equal(msg.split(token).length-1,1,token)
 }
 assert.ok(msg.indexOf('<ReadingContract>')<msg.indexOf('<SystemGuide>')&&msg.indexOf('<SystemGuide>')<msg.indexOf('<RuleMaterial>'))
 assert.doesNotMatch(msg,/SECRET_WISH|SECRET_NAME/)
})
test('a named mention and its participation link count once, without borrowing locked events',()=>{
 const e=make()
 actor(e,'p','沈川',null,{manifest:'苏荷'.repeat(4)})
 actor(e,'bg','苏荷')
 function event(id,lock_level,full_process){
  e.newRecord('T_DYN_EVENTS',{title:'港口旧事',full_process,lock_level},id)
  e.newRecord('T_DYN_EVENT_PARTICIPANTS',{entity_ref:'p',event_ref:id,role:'participant'},id+'-p')
  e.newRecord('T_DYN_EVENT_PARTICIPANTS',{entity_ref:'bg',event_ref:id,role:'mentioned_only'},id+'-bg')
 }
 event('a','L1','苏荷不在。')
 event('b','L3','苏荷还没来。')
 const read=()=>materials(e,cfg).tisya_material_cast_registry
 assert.match(read(),/苏荷（简介版）/)
 event('c','L1','信里捎了问候。')
 assert.match(read(),/苏荷（简略版）/)
})

test('workshop appearance follows the registered dossier, audience, depth, existing fields and saved scope',()=>{
 const e=make(),data=progress()
 e.newRecord('T_DYN_SCENE_SPACE',{name:'候船台'},'current')
 actor(e,'p','沈川');actor(e,'q','沈川','在场焦点',{body_build:'正式体型'});actor(e,'z','离场')
 data.atlas.share={appearances:['p','q','z'].map((dossier,slot)=>({dossier,slot,fields:['species','build','cheeks','hat','face','custom']}))}
 for(const p of data.atlas.team)p.look={species:1,build:1,cheeks:2,hat:5,face:1,custom:'CANARY_SECRET'}
 data.atlas.team[2].look.species=2
 committed(e,data)
 const out=text(e)
 assert.match(out,/工坊外形｜猫灵（尖耳、长尾）｜小巧｜糯米脸｜蝴蝶结｜弯眼/)
 assert.match(out,/工坊外形｜猫灵（尖耳、长尾）｜糯米脸｜蝴蝶结｜弯眼/)
 assert.doesNotMatch(out,/月兔|CANARY_SECRET/)
 for(const settings of [{...cfg,audience:'reader'},{...cfg,branch_ref:'elsewhere'},{...cfg,session_ref:'other'}])assert.doesNotMatch(Object.values(materials(e,settings)).join(''),/工坊外形/)
})

import catalog from '../engine/catalog.json' with {type:'json'}
import {combineDossiers} from '../engine/dossier-routing.mjs'
import {initializeState,materials,storyPacket} from '../engine/materials.mjs'
import {Runtime} from '../engine/runtime.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Window} from 'happy-dom'
import {mountReading,readSections} from '../engine/world-reading.mjs'
import {readingBook} from '../engine/reading-book.mjs'
import {channels,projector} from '../engine/reading-profile.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
test('the dossier projects one canonical name per saved tag and keeps the historical file intact',()=>{
 const table_id='T_CHAR_DOSSIER',record_id='hero'
 const ids=['style.restrained','persona.restrained','plot.childhood_sweethearts','幼驯染','world.soul_swap','world.body_swap','persona.indulgence']
 const values={character_tag_ids:JSON.stringify(ids)}
 const state={tables:{[table_id]:{hero:{values}}},schema:{[table_id]:{fields:[]}}}
 const roster={people:new Map([['hero',{id:'hero',dossier:'hero',depth:4}]])}
 const picked=projector(state,{},roster,[])({table_id,record_id,values})
 assert.deepEqual(picked.extraLines,['人物标签：克制，青梅竹马，身体互换，放纵'])
 assert.equal(values.character_tag_ids,JSON.stringify(ids))
 assert.doesNotMatch(JSON.stringify(picked),/幼驯染|style\.restrained|plot\.childhood_sweethearts|world\.soul_swap/)
})
test('object review resolves ownership, without mutating the archive or the prompt',()=>{
const scope={world_ref:'world',session_ref:'chat',branch_ref:'main'},e=new Runtime(initializeState(catalog,scope))
e.newRecord('T_CHAR_DOSSIER',{name:'阿衡',public_identity:'报时员'},'me')
e.newRecord('T_DYN_SCENE_SPACE',{name:'夜班'},'scene')
e.newRecord('T_CHAR_DOSSIER',{name:'苏荷',gender:'女',life_stage:'成年',public_identity:'磅房女工',facial_features:'左眉一道浅疤',hair_color:'黑',eye_color:'褐',habitual_attire:'蓝布短褂',diction:'总把钟点说到分',short_term_plans:'赶末班船',fears:'怕水',age_raw:'age',core_personality_tags:['t'],scene_personality_desc:'嘴硬，别人一受罚就抢着认账。',desire_double_helix:'想让人留下，又怕欠人情。',core_contradiction:'宁肯自己误船，也不肯开口求等。',value_priorities:'先保工钱，再讲面子',stress_response:'越急越把票角压平',refusal_boundaries:'不替别人签字',long_term_goals:'攒钱买自己的秤',pause_pattern:'说人名前停半拍',mask_gap:'报时是因为怕被丢下',persona_dynamics:{values:{'desires.求亲.light':89,'desires.求亲.shadow':32,'instincts.食':76}},persona_coordinates_json:JSON.stringify({内敛:80,迂回:70}),character_tag_ids:JSON.stringify(['persona.calm'])},'focus')
e.newRecord('T_SYS_ENTITIES',{name:'苏荷',kind:'character'},'focus')
e.newRecord('T_DYN_SCENE_PARTICIPANTS',{scene_ref:'scene',entity_ref:'focus',focus_level:'在场焦点'},'presence')

e.newRecord('M_QUANTITIES',{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'focus',owner_field:'age_raw',value:23},'age')
e.newRecord('M_LIST_VALUES',{owner_table:'T_CHAR_DOSSIER',owner_row_uuid:'focus',owner_field:'core_personality_tags',sequence:0,item_type:'text',text_value:'护短'},'t')
e.newRecord('T_TYPE_ATTRIBUTES',{axis_label:'力量',axis_key:'power',minimum:0,maximum:10},'power')
e.newRecord('T_CHAR_MEASURES',{char_ref:'focus',axis_ref:'power',value:6,upper_limit:10},'v')
const add=(t,v,id)=>e.newRecord(t,v,id)
add('T_STATIC_WORLDS',{name:'旧海行省',core_proposition:'工钱按钟点算，潮水不等钟。'},'world')
add('T_STATIC_WORLD_RULES',{name:'封闸',proposition:'十八点落潮封闸。'},'rule')

add('T_SYS_ENTITIES',{name:'阿衡',kind:'character'},'me')
add('T_STATIC_ITEMS_SKILLS',{name:'亡语者头盔',shape:'骨质蘑菇形',usage:'每日与亡者交谈一次'},'helm')
add('T_STATIC_ITEMS_SKILLS',{name:'听秤',usage:'听落锤声辨夹铅'},'listen')
add('T_CHAR_SKILLS',{char_ref:'focus',asset_ref:'listen',proficiency:36},'sk')
add('T_DYN_TASKS',{name:'补签磅单',responsible_ref:'focus',category:'日常',status:'进行',goal:'交班前核对第三张单'},'todo')
add('T_DYN_HOLDINGS_INVENTORY',{item_ref:'helm',holder_ref:['holdref'],storage_tier:'TIER_1_EQUIPPED',charges:1},'ho')
add('M_LIST_VALUES',{owner_table:'T_DYN_HOLDINGS_INVENTORY',owner_row_uuid:'ho',owner_field:'holder_ref',sequence:0,item_type:'reference',target_table:'T_SYS_ENTITIES',target_row_uuid:'focus'},'holdref')
add('T_DYN_ENTITY_GAUGES',{name:'等级',entity_id:'focus',field_key:'level',value:3},'level')
add('T_DYN_ENTITY_GAUGES',{name:'体力',entity_id:'focus',field_key:'resource.energy',value:15,maximum:16},'energy')
add('T_STATIC_ITEMS_SKILLS',{name:'铜币',category:'货币'},'coin')
add('T_DYN_CURRENCY_BALANCES',{owner_ref:'focus',currency_ref:'coin',balance:9},'money')
add('T_DYN_EVENTS',{title:'末班船',short_code:'07',spine_digest:'阿衡独自登船，苏荷留下交班。'},'old')
e.data.tables.T_DYN_EVENTS.old.metadata.archive_source={source_key:'kept'}
e.data.runtime.turn_order=['kept']
for(const entity_ref of ['focus','me'])add('T_DYN_EVENT_PARTICIPANTS',{entity_ref,event_ref:'old',role:'participant',psychology:entity_ref==='focus'?'别让他知道我还在等。':'船快开了。'},'at'+entity_ref)
const p={database:true,dossierId:'me',entityId:'me'}
const override={t:'T_CHAR_DOSSIER',id:'focus',setting:{tier:2,...Object.fromEntries(Object.keys(channels).map(k=>[k,true]))}}
add('T_DYN_TASKS',{name:'已办理勿显示',responsible_ref:'focus',status:'完成'},'closed')
add('T_DYN_HOLDINGS_INVENTORY',{holder_ref:['holdref'],instance_name:'已转手不再持有',holding_end:'yesterday'},'gone')
add('T_DYN_ENTITY_STATE',{entity_id:'focus',inner_thought:'PRIVATE-HIDDEN'},'now')
const raw=structuredClone(e.data)
const compare=depth=>readingBook({state:e.data},p,{...override,setting:{...override.setting,tier:3},previewDepth:depth})
assert.doesNotMatch(compare(1),/左眉一道浅疤|护短|怕水/)
assert.match(compare(2),/护短/)
assert.doesNotMatch(compare(2),/左眉一道浅疤|怕水/)
assert.match(compare(3),/左眉一道浅疤/)
assert.doesNotMatch(compare(3),/怕水/)
assert.match(compare(4),/怕水/)
const packet=storyPacket(e,{...scope,playerBinding:p})
const sent={...packet.materials}
combineDossiers(sent,()=>true,packet.dossierLinks)
const ch=sent.tisya_material_character_archives
assert.match(ch,/【Ch02】苏荷（完整版）\n等级与经验　@Eg01\n属性　@Mea01\n资源槽　@Eg02\n装备　@Ho01\n技能　@Ski01\n背包与持有　@Cb01\n上次出场与共同经历　@Ep01\n待办与日常　@Ta01/)
assert.match(sent.tisya_material_rule_material,/力量＝负重[\s\S]*体力＝肌肉/)
const noState={...packet.materials}
combineDossiers(noState,k=>!k.endsWith('current_state'),packet.dossierLinks)
assert.doesNotMatch(noState.tisya_material_character_archives,/@Ho01|@Eg01|@Cb01/)
assert.match(noState.tisya_material_character_archives,/@Ta01/)

const full=readingBook({state:e.data},p,override)
for(const s of ['【Ch01】阿衡','【Ch02】苏荷','亡语者头盔','本领定义：@It02','上次出场　@e07','亲近需求','占有欲','护短','@Ta01','与 @Ch01 同场','剩余次数：1','可用余额：9'])assert.ok(full.includes(s),s)
assert.equal(full.split('亡语者头盔').length,2)
assert.match(full.split('【Wo01】')[0],/力量＝负重[\s\S]*体力＝肌肉活动的余量/)
assert.doesNotMatch(full.split('【Ch02】')[1],/负重、施力|肌肉活动的余量/)
assert.equal(readingBook({state:initializeState(catalog,scope)},null),'')
assert.doesNotMatch(full,/PRIVATE-HIDDEN|已转手|已办理|报时是因为怕被丢下/)
assert.deepEqual(e.data,raw)
const authority=new Runtime(structuredClone(raw))
authority.newRecord('T_TYPE_ATTRIBUTES',{axis_key:'persona.desires.求亲.light',axis_label:'亲近',minimum:0,maximum:100,high_meaning:'有人作伴'},'need')
authority.newRecord('T_CHAR_MEASURES',{char_ref:'focus',axis_ref:'need',value:91,upper_limit:100,threshold:85,release_threshold:65},'meter')
const registered=readingBook({state:authority.data},p,override)
const [intro,records]=registered.split('【Wo01】')
assert.match(intro,/通用规则[\s\S]*体系解释[\s\S]*求亲·光＝亲近需求[\s\S]*高值 有人作伴，触发 85，解除 65｜适用 @Ch02/)
assert.match(records,/【Wr01】[\s\S]*【Ch02】[\s\S]*六欲：求亲·光 91\/100，求亲·影 32\/100/)
assert.doesNotMatch(records,/亲近需求|占有欲|有人作伴|触发 85|食＝饥饿|观望、先铺垫/)
assert.doesNotMatch(registered,/89\/100|persona\.desires|resource\.energy/)
const pair=new Runtime(structuredClone(authority.data))
pair.newRecord('T_CHAR_MEASURES',{char_ref:'me',axis_ref:'need',value:50,upper_limit:100,threshold:85,release_threshold:65},'second')
pair.newRecord('M_LIST_VALUES',{owner_table:'T_DYN_HOLDINGS_INVENTORY',owner_row_uuid:'ho',owner_field:'owner_ref',sequence:0,item_type:'reference',target_table:'T_SYS_ENTITIES',target_row_uuid:'me'},'title')
const item=pair.data.tables.T_DYN_HOLDINGS_INVENTORY.ho
item.values.owner_ref=['title'];item.states.owner_ref='known'
const stats={}
const merged=readingBook({state:pair.data},p,override,stats)
assert.equal(merged.split('求亲·光＝亲近需求').length,2)
assert.equal(merged.split('触发 85').length,2)
assert.match(merged,/触发 85，解除 65｜适用 @Ch0[12]、@Ch0[12]/)
assert.equal(stats.scales,1);assert.ok(stats.definitions>0)
assert.equal(merged.split('【Ho01】').length,2)
assert.equal(merged.split('剩余次数：1').length,2)
assert.match(merged,/【Ch01】[^【]*背包与持有　所有 @Ho01[^【]*求亲·光 50\/100/)
assert.match(merged,/【Ch02】[^【]*装备　@Ho01[^【]*求亲·光 91\/100/)
pair.data.tables.T_CHAR_MEASURES.second.values.threshold=77
const split=readingBook({state:pair.data},p,override,stats)
assert.match(split,/触发 77，解除 65｜适用 @Ch01\n/)
assert.match(split,/触发 85，解除 65｜适用 @Ch02\n/)
assert.equal(stats.scales,2)
const basic=readingBook({state:e.data},p,{...override,setting:{tier:1}})
assert.match(basic,/护短/);assert.match(basic,/五官轮廓/)
assert.doesNotMatch(basic,/亲近需求|力量：6|体力｜当前数值|核心矛盾|报时是因为怕被丢下|体力＝肌肉|力量＝负重|内敛＝/)
assert.doesNotMatch(readingBook({state:authority.data},p,{...override,setting:{tier:1}}),/求亲|有人作伴|触发 85|解除 65/)
assert.doesNotMatch(readingBook({state:e.data},p),/PRIVATE-HIDDEN/)
const fields=materials(e,{...scope,narrativeReading:true,playerBinding:p})
assert.match(fields.tisya_material_character_archives,/面具真实落差/)
assert.doesNotMatch(fields.tisya_material_character_archives,/亲近需求/)
})
test('the viewer separates snapshots from previews, handles hostile text and discards late results',async()=>{
 const w=new Window(),parent=w.document.body,canary='</pre><img src=x>PRIVATE'
 const messages=[{role:'system',content:'<CharacterDossier>'+canary+'</CharacterDossier>\n<recent_situation>'+('他'.repeat(64000))+'</recent_situation>'}]
 assert.equal(readSections(messages).length,2)
 let finish
 const page=mountReading(parent,{service:{snapshots:()=>[{at:new Date().toISOString(),dispatch:{stage:'tisya-host-fetch'},messages}],read:()=>new Promise(resolve=>{finish=resolve})},current:()=>true})
 assert.equal(page.diagnostic().observed,true)
 let first=parent.querySelector('details');first.open=true;first.ontoggle()
 assert.ok(first.textContent.includes(canary));assert.equal(parent.querySelector('img'),null)
 const safe=safeRuntimeInspection({contextReading:{...page.diagnostic(),raw:canary,code:canary,definitions:9,scales:1}}).contextReading
 assert.equal(safe.definitions,9);assert.equal(safe.scales,1);assert.equal(safe.sections,2);assert.doesNotMatch(JSON.stringify(safe),/PRIVATE/)
 parent.querySelector('[data-type=book]').click()
 assert.equal(page.diagnostic().stage,'collecting')
 parent.querySelector('[data-type=messages]').click()
 finish(null);await Promise.resolve()
 assert.equal(page.diagnostic().stage,'available')
 assert.equal(parent.querySelectorAll('details').length,2)
 page.dispose()
 assert.equal(parent.children.length,0);await w.happyDOM.close()
})
import {atlas,current,undo,enter,ground} from '../engine/atelier/atlas.mjs'
import {planLayout,acceptDesign,drawPlan,encodeDesign,designArea,designBrief,growLayer} from '../engine/atelier/layout.mjs'
test('a complete layout and partial replacement keep private and nested objects intact',()=>{
 const a=atlas(),city=current(a),locked=city.items['51,50']
 locked.hidden=true;locked.name='PRIVATE-ZONE'
 const spec=designBrief(city,'港口')
 assert.doesNotMatch(JSON.stringify(spec),/PRIVATE-ZONE/)
 assert.equal(spec.格图.length,100)
 const d=planLayout(city,{物件:[[1,14,'街屋','红瓦','住所']],布局:[[1,1,1,100,100,1,1]]})
 assert.ok(d.places.length>1000)
 const [first,other]=d.places
 const area=designArea(city,[first.x,first.y,first.x,first.y])
 const v=planLayout(city,{物件:[[2,26,'树','冬青','遮阴']],布局:[[2,first.x,first.y]]},area,d)
 assert.equal(v.places.find(o=>o.x===other.x&&o.y===other.y).k,other.k)
 assert.throws(()=>planLayout(city,{物件:[],布局:[],天空:'星夜'},area,d))
 assert.throws(()=>planLayout(city,{物件:[],布局:[[9,1,1]]}))
 assert.throws(()=>planLayout(city,{物件:[[1,14,'街屋','红瓦','住所']],布局:[[1,51,50]]}))
 assert.deepEqual(planLayout(city,encodeDesign(v)).places.length,v.places.length)
 const count=Object.keys(city.items).length
 acceptDesign(a,v);assert.equal(city.items['51,50'],locked)
 assert.throws(()=>acceptDesign(a,v))
 undo(a);assert.equal(Object.keys(city.items).length,count)
 const m=enter(a),room=planLayout(m,{物件:[],布局:[],地面:[['蓝白瓷砖',1,1,9,8]],四壁:['白灰墙','红砖','青瓷砖','胡桃木'],天空:'星夜'})
 assert.equal(drawPlan(room).sky,'星夜');assert.equal(m.sky,undefined)
 acceptDesign(a,room);assert.equal(ground(m,1,1),'porcelain');undo(a)
 assert.equal(m.sky,undefined);assert.equal(m.walls,undefined)
 assert.equal(growLayer(a),false);a.autoGrow=true;assert.equal(growLayer(a),true);assert.equal(growLayer(a),false)
})
import {advance,open,defaults} from '../engine/atelier/game.mjs'
test('a registered high motive is a plan until the resident has an opportunity',()=>{
 const s=open(defaults,{name:'灯塔'},1)
 let next=advance(s,'drive',[[0,0,0,99]])
 assert.equal(next.town.people[0].mind.plans.length,1)
 assert.equal(next.town.people[0].diary.length,0)
 assert.equal(s.town.people[0].mind.plans.length,0)
 next=advance(next,'drive',[[0,0,0,97]])
 assert.equal(next.town.people[0].mind.plans.length,1)
 next=advance(next,'shift')
 assert.equal(next.town.people[0].diary.length,1)
 assert.throws(()=>advance(next,'drive',[[0,0,0,101]]))
})

test('world reading loads just the selected entry and drops stale selections without revealing the previous body',async t=>{
 const win=new Window(),parent=win.document.body,reads=[]
 let visible=true
 const service={
  index:()=>[1,2].map(requestNumber=>({requestNumber,at:'2026-01-01T00:00:00Z',dispatch:{stage:'assembled'}})),
  snapshots:()=>assert.fail('full history read'),
  snapshot:id=>{reads.push(id);return visible?{messages:[{role:'system',content:'<WorldContext>PRIVATE_'+id+'</WorldContext>'}]}:null}
 }
 const page=mountReading(parent,{service,current:()=>true})
 t.after(async()=>{page.dispose();await win.happyDOM.close()})
 assert.deepEqual(reads,[2]);assert.equal(page.diagnostic().sections,1)
 const picker=parent.querySelector('select');picker.value='1';picker.onchange()
 const detail=parent.querySelector('details');detail.open=true;detail.ontoggle()
 assert.match(parent.textContent,/PRIVATE_1/);assert.deepEqual(reads,[2,1])
 visible=false;picker.value='0';picker.onchange()
 assert.equal(page.diagnostic().code,'CONTEXT_READ');assert.doesNotMatch(parent.textContent,/PRIVATE_/)
})

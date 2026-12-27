import test from 'node:test'
import assert from 'node:assert/strict'
import catalog from '../engine/catalog.json' with {type:'json'}
import {Runtime} from '../engine/runtime.mjs'
import {initializeState} from '../engine/materials.mjs'
import {workshopActors} from '../engine/workshop-actors.mjs'
import {openingDraft} from '../engine/atelier/actor-opening.mjs'
import {openingPanel} from '../engine/atelier/opening-panel.js'
import {basic,person,looks,styleWord,propose,appearanceSuggestion,setField} from '../engine/atelier/design.mjs'
import {dollRig} from '../engine/atelier/sprite.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
import {handoff} from '../engine/atelier/enroll.mjs'
import {historySendFixture} from './fixtures/history-send.mjs'
import {characterOriginChanges} from '../engine/character-identity.mjs'

const secret='PRIVATE_SOURCE_CANARY'
const team=()=>Array.from({length:4},(_,i)=>person(i))
const source='种族：猫灵\n体型：小巧\n脸型：糯米脸\n头饰：蝴蝶结\n神态：弯眼\n姓名：云岚\n职业：钟楼职工\n发色：海蓝\n眼睛：水蓝\n'+secret
const db=()=>new Runtime(initializeState(catalog))
test('three live builds only, no random fourth, invalid selection stays unselected without overwriting a save',()=>{
 assert.deepEqual(looks.build.slice(2),['匀称','小巧','修长'])
 const crew=team(),p=crew[0];p.look.build=3
 assert.equal(styleWord(p.look,'build'),'未选择')
 assert.deepEqual(dollRig(p.look),dollRig({...p.look,build:0}))
 assert.equal(p.look.build,3)
 const all=new Set()
 for(let i=0;i<42;i++)all.add(openingDraft(crew,0,basic,{seed:i,groups:{look:true}}).next.look.build)
 assert.deepEqual([...all].sort(),[0,1,2])
})
test('explicit labels, prose and locked selections work identically for world and single-person creation',()=>{
 const crew=team(),p=crew[1];p.locked=['look:cheeks','name'];p.linked[1].push({text:secret})
 const before=structuredClone(crew),groups={world:true,others:true,look:true,nature:true,identity:true}
 const make=()=>openingDraft(crew,1,basic,{source,groups,seed:'same'})
 const {next,skipped}=make()
 assert.deepEqual(make().next,next)
 assert.deepEqual(next.linked,p.linked);assert.deepEqual(next.visible,p.visible);assert.deepEqual(crew,before)
 assert.deepEqual(skipped,['显示名称','脸型'])
 assert.equal(next.values.public_identity,'钟楼职工')
 assert.equal(next.values.name,p.values.name)
 assert.equal(next.look.cheeks,p.look.cheeks)
 assert.deepEqual([next.look.species,next.look.build,next.look.hat,next.look.face],[1,1,5,1])
 const world=propose(basic,crew,'修长的月兔，长直发，雀斑脸',groups,'2')
 assert.deepEqual(['species','build','cheeks'].map(k=>styleWord(world.team[0].look,k)),['月兔','修长','雀斑脸'])
 assert.deepEqual(openingDraft(crew,2,basic,{source:'体型：随便'}).unknown,['体型'])
})
test('source and story profile are distinct paths, locks and custom pixels survive and raw text cannot be registered',()=>{
 const crew=team(),p=crew[0]
 p.locked=['eye_color','look:cheeks'];p.pixel={drawn:{sample:4}}
 const val=openingDraft(crew,0,basic,{profile:{name:'甲',eye_color:'金色',body_build:'修长',facial_features:'雀斑脸',public_identity:'领航员'}}).next
 assert.equal(val.look.build,2);assert.equal(val.look.cheeks,p.look.cheeks)
 assert.equal(val.values.eye_color,p.values.eye_color)
 assert.deepEqual(val.pixel,p.pixel)
 const {next}=openingDraft(crew,0,basic,{source})
 assert.doesNotMatch(JSON.stringify(next),/PRIVATE_SOURCE_CANARY/)
 next.values.species_archetype_ref='do_not_convert';next.visible.push('species_archetype_ref')
 assert.doesNotMatch(JSON.stringify(handoff(next,catalog.tables.find(t=>t.id==='T_CHAR_DOSSIER').fields)),/do_not_convert|drawn|猫灵/)
})
test('manual face and build suggestions never enable sharing, replace text or unlock fields',()=>{
 const p=openingDraft(team(),0,basic,{source}).next
 const schema=catalog.tables.find(t=>t.id==='T_CHAR_DOSSIER').fields
 assert.equal(appearanceSuggestion(p,'body_build'),'小巧')
 assert.equal(appearanceSuggestion(p,'facial_features'),'糯米脸')
 setField(p,'body_build',appearanceSuggestion(p,'body_build'))
 assert.equal(handoff(p,schema).values.body_build,undefined)
 p.visible.push('body_build');assert.equal(handoff(p,schema).values.body_build,'小巧')
 p.look.build=2;assert.equal(appearanceSuggestion(p,'body_build'),'')
 p.locked.push('facial_features')
 assert.equal(appearanceSuggestion(p,'facial_features'),'')
 assert.equal(appearanceSuggestion(p,'species_archetype_ref'),'')
})
test('reader visibility, unknown fields, references, duplicate names and revoked access',()=>{
 const e=db()
 for(const id of ['p','q'])e.newRecord('T_CHAR_DOSSIER',{name:'陆弥',public_identity:id,facial_features:'小尖脸',true_name:secret,manifest:secret,age_raw:secret,skin_tone:secret},id)
 const t=e.data.tables.T_CHAR_DOSSIER
 t.p.states.skin_tone='unknown'
 const before=structuredClone(t)
 assert.equal(workshopActors(e.data).length,2)
 assert.deepEqual(workshopActors(e.data,'p'),{name:'陆弥',public_identity:'p',facial_features:'小尖脸'})
 assert.deepEqual(t,before)
 t.p.values.deleted=true
 assert.equal(workshopActors(e.data).length,1)
 assert.throws(()=>workshopActors(e.data,'p'),{code:'ACTOR_DATA'})
})
test('opening drops stale asynchronous profiles and only exposes fixed diagnostic fields',async()=>{
 let reply,redraw=0
 const panel=openingPanel({read:()=>new Promise(r=>reply=r),live:()=>true,render:()=>{redraw++},context:()=>({index:1})})
 panel.act('initRead')
 assert.equal(panel.report().stage,'collecting')
 panel.reset(true);reply([{name:secret,id:secret}])
 await new Promise(r=>setImmediate(r))
 assert.equal(redraw,1)
 assert.equal(panel.report().stage,'empty')
 for(const stage of ['available','empty','collecting','timeout','error','unavailable']){
  const flow={stage,opening:{stage,code:secret,changes:3,skipped:1,unknown:1,raw:secret}}
  const before=structuredClone(flow)
  const report=safeRuntimeInspection({workshop:{stage,flow}})
  assert.deepEqual(report.actorOpening,{stage,code:'OK',changes:3,skipped:1,unknown:1})
  assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SOURCE_CANARY/)
  assert.deepEqual(flow,before)
 }
})
test('approved dossier handoff reaches the final host once, without raw notes, pixels or unselected fields',async()=>{
 const e=db(),p=openingDraft(team(),0,basic,{source:source+'\n措辞：'+secret+'\n身型体格：身量不高\n五官轮廓：左颊有梨涡'}).next
 p.visible.push('body_build','facial_features')
 const {name,values}=handoff(p,e.data.schema.T_CHAR_DOSSIER.fields)
 e.newRecord('T_CHAR_DOSSIER',{name,...values},'p')
 for(const c of characterOriginChanges({entityId:'ent',dossierId:'p',originId:'origin'}))e.newRecord(c.tableId,c.values,c.recordId)
 const {host,send}=await historySendFixture({initialState:e.data})
 const c=host.config.read();c.story={...c.story,userName:name,userBinding:{database:true,entityId:'ent',dossierId:'p'}}
 await host.config.save(c)
 const {payload}=await send()
 const text=payload.messages.map(m=>m.content).join('\n')
 const body=text.match(/<CharacterDossier>[\s\S]*?<\/CharacterDossier>/)?.[0]||''
 for(const word of ['云岚（完整版）','钟楼职工','海蓝','身量不高','左颊有梨涡'])assert.equal(body.split(word).length-1,1,word)
 assert.doesNotMatch(text,/PRIVATE_SOURCE_CANARY|工坊外形｜/)
})

test('L05 a duplicate town init or stale start cannot overwrite a loaded zero coin balance',async()=>{
 const {Window}=await import('happy-dom'),win=new Window(),old=globalThis.document;
 try{
  globalThis.document=win.document;
  const town=await import('../engine/atelier/quay.js');
  const team=[{values:{name:'test'},look:{}}];
  town.initTown(null,team,{});
  const data=town.saveTown();assert(data.coins>0);data.coins=0;
  town.initTown(data,team,{});town.initTown(null,team,{});
  const b=document.createElement('button');b.dataset.key='start';document.body.append(b);
  b.click();assert.equal(town.saveTown().coins,0);
  town.initTown(null,structuredClone(team),{});assert(town.saveTown().coins>0);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;await win.happyDOM.abort();}
});

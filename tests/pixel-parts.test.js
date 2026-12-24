import test from 'node:test'
import a from 'node:assert/strict'
import {Window} from 'happy-dom'
import {open,advance,defaults} from '../engine/atelier/game.mjs'
import {actorBase,actorSpec,costume,saveActorArt,flatSpec} from '../engine/atelier/pixel-spec.mjs'
import {person} from '../engine/atelier/design.mjs'
import {registerPart,readPart,removePart,wheelPosition,rgbHSV,hsv,stroke,applyPart} from '../engine/atelier/pixel-core.mjs'
import {wornIds,loadoutItems} from '../engine/atelier/loadout.mjs'
import {needsGearReview,equipmentReview} from '../engine/atelier/equipment-migration.mjs'
import {actorFacts} from '../engine/atelier/actor-world.mjs'
import {attributes} from '../engine/atelier/traveler.mjs'
import {checkFlow,contextFor} from '../engine/atelier/harbor.mjs'
import {scenePacket} from '../engine/atelier/stage.mjs'
import {catalogRules} from '../engine/atelier/rules.mjs'
import {current,atlas,edit,ground,undo,packAtlas} from '../engine/atelier/atlas.mjs'
import {setup} from '../engine/atelier/studio.js'
import {safeRuntimeInspection} from '../inspection-report.js'
import {mountWorkshop} from '../engine/world-workshop.mjs'
import {publicGrid,publicLife} from '../engine/workshop-material.mjs'
import {resumeWorkshop,planWorkshop} from '../engine/workshop-store.mjs'
const game=(rules=catalogRules)=>open(defaults,{name:'旅人'},1,null,{},rules)
const wear=(s,k,who='player',op='wear')=>advance(s,'gear',[who,op,k])
const part={format:'tisya.pixel-part/1',kind:'actor',w:56,h:56,layer:7,name:'柳叶结',note:'CANARY_PRIVATE',primary:'#abcdee',label:'蓝',ink:{'53':'#abcdee'}}
test('HSV, pixel clipping and validated single-layer parts ignore unknown fields without running or sharing them',()=>{
 for(const color of ['#112233','#ffffff','#ea2058','#000000'])a.equal(hsv(...rgbHSV(color)),color)
 a.equal(wheelPosition(1,0,1),'#ff0000')
 const pix={};stroke(pix,[-1,0],[3,0],4,3,1);a.deepEqual(pix,{0:4,1:4,2:4})
 const spec=actorSpec(person(0).look)
 a.deepEqual(readPart({...part,url:'CANARY'},spec),part)
 for(const patch of [{layer:44},{kind:'tile'},{w:0},{ink:{}},{ink:{'3136':'#ffffff'}},{name:'<link>'},{ink:{'2':'red'}}])
  a.throws(()=>readPart({...part,...patch},spec),{code:'PIXEL_PART'})
 a.throws(()=>readPart(part,flatSpec()),{code:'PIXEL_PART'})
 a.throws(()=>applyPart(spec.create(),part,spec,10),{code:'PIXEL_PART'})
 const book=registerPart({icons:{a:1}},part,spec,'actor:cap')
 a.throws(()=>registerPart({parts:Array(96)},part,spec))
 a.deepEqual(removePart(book,book.parts[0].id),{parts:[],bindings:{},icons:{a:1}})
})
test('a headpiece, forelock, bangs, hair, back and hand can coexist; removing only the gear restores the base',()=>{
 const p=person(0),spec=actorSpec(p.look),f=actorBase(p)
 a.equal(spec.order[0],10);a.equal(spec.order.length,11)
 f.parts[0]=1;f.parts[5]=2;f.parts[9]=3;f.parts[10]=4;f.parts[8]=2;f.pixels[7][45]=0
 saveActorArt(p,f)
 const old=structuredClone(p),book=registerPart({},part,spec,'actor:cap')
 const changed=costume(p,['actor:pack','actor:harbor_sword','actor:cap'],book)
 a.deepEqual([0,5,9,10,8].map(i=>changed.parts[i]),[1,2,3,1,1])
 a.equal(changed.custom[7].name,part.name);a.deepEqual(changed.pixels[7],{})
 a.equal(changed.share,false);a.notEqual(changed.note,part.note)
 a.deepEqual(costume(p,[],book),actorBase(p));a.deepEqual(p,old)
})
test('shop, recipe, rules, appearance, trigger stats and combat have one equipment ledger',()=>{
 let s=game()
 a.ok(!('gear' in s.life))
 a.throws(()=>advance(s,'life','craft'));a.equal(s.life.inventory.ore,1)
 s=advance(advance(s,'life','buy:ore'),'life','craft')
 s=advance(s,'life','purchase:harbor_coat')
 a.deepEqual(s.life.inventory,{bread:1,tea:0,ore:0})
 a.equal(s.actors.player.gear.stock.harbor_sword,1)
 a.throws(()=>advance(s,'life','purchase:harbor_coat'))
 s=wear(wear(wear(s,'harbor_sword'),'harbor_coat'),'pack')
 a.equal(actorFacts(s,'player').equipped.harbor_sword,1)
 a.equal(contextFor(s).stat.power,6);a.equal(attributes(s).hp,16)
 a.equal(advance(s,'duel').battle.hp,16)
 a.equal(loadoutItems(s).find(it=>it.key==='harbor_coat').spare,0)
 a.equal(publicLife(s,'numbers').join('').split('潮铁短剑').length,2)
 const patch={equipment:{wand:{slot:'weapon',title:'CANARY_PRIVATE',start:1,bonus:{power:3},modify:{poise:1}}}}
 s=advance(s,'appendActors',patch)
 const v=wear(s,'wand'),u=wear(v,'harbor_sword')
 a.equal(attributes(v).power,8);a.equal(contextFor(v).stat.power,8);a.equal(attributes(u).power,6)
 a.deepEqual(wornIds(v,0),['actor:harbor_coat','actor:pack','actor:wand'])
 a.equal(actorFacts(v,'player').equipped.harbor_sword,0)
 a.equal(loadoutItems(v).find(it=>it.key==='harbor_sword').spare,1)
 a.throws(()=>wear(v,'harbor_sword','player','remove'),{code:'ACTOR_LOCKED'})
 a.doesNotMatch(publicLife(v,'words').join(''),/CANARY_PRIVATE/)
 a.match(scenePacket(advance(v,'life','view-numbers')),/CANARY_PRIVATE/)
 a.throws(()=>advance(s,'appendActors',{equipment:{bad:{title:'X',start:1,slot:'back',bonus:{hp:-1}}}}))
 a.throws(()=>wear(v,'harbor_sword','resident_1'))
 const other=wear(v,'wand','resident_1')
 a.deepEqual(wornIds(other,1),['actor:wand']);a.deepEqual(wornIds(v,1),[])
 a.deepEqual(wornIds(v,0),wornIds(other,0));checkFlow(other)
})
test('ability registration is independent of equipment and preserves the same wear through activation',()=>{
 const r=structuredClone(catalogRules);delete r.systems
 let s=wear(advance(game(r),'life','purchase:harbor_coat'),'harbor_coat')
 a.equal(attributes(s).hp,16);checkFlow(s)
 const cfg=structuredClone(catalogRules.systems);delete cfg.actors
 s=advance(s,'activate',cfg);checkFlow(s)
 a.equal(contextFor(s).stat.hp,16);a.deepEqual(s.actors.player.skills,{})
 s=advance(s,'roster');checkFlow(s)
 a.equal(attributes(s).hp,16);a.equal(contextFor(s).stat.hp,16)
 a.equal(s.actors.player.gear.wear.armor,'harbor_coat')
})
function legacy(){
 const s=wear(wear(game(),'charm'),'charm','player','use')
 const d=s.rules.systems.actors
 for(const key of ['harbor_sword','harbor_coat']){
  delete d.equipment[key]
  for(const v of Object.values(s.actors))delete v.gear.stock[key]
 }
 s.life.inventory.sword=1;s.life.inventory.coat=0;s.life.gear={weapon:'sword',armor:''}
 const patch={equipment:{rod:{title:'木杖',slot:'weapon',start:1}}}
 return wear(advance(s,'appendActors',patch),'rod')
}
test('conversion is explicit and requires a choice for conflicts; both items, charges and source survive',()=>{
 const source=legacy(),old=structuredClone(source)
 const plan=equipmentReview(source)
 a.equal(plan.items[0].conflict,'木杖');a.throws(()=>plan.apply(),{code:'GEAR_MIGRATION'})
 const keep=plan.apply({harbor_sword:'keep'}),swap=plan.apply({harbor_sword:'replace'})
 a.equal(keep.actors.player.gear.wear.weapon,'rod');a.equal(keep.actors.player.gear.stock.harbor_sword,1)
 a.equal(swap.actors.player.gear.wear.weapon,'harbor_sword');a.equal(swap.actors.player.gear.stock.rod,1)
 a.equal(actorFacts(keep,'player').charges.charm,0);a.equal(swap.equipmentBackup.stock.sword,1)
 a.deepEqual(source,old);a.equal(needsGearReview(keep),false)
 a.throws(()=>equipmentReview(swap));checkFlow(keep);checkFlow(swap)
 source.life.inventory.sword=0;a.throws(()=>equipmentReview(source))
})
test('terrain art is scoped to the source tile, private by default, reversible and independent of passability',()=>{
 const g=setup(atlas()),m=current(g),p=m.pick,source=ground(m,p.x,p.y)
 const f=flatSpec(true,source).create();f.note=part.note;f.pixels[2][2]=5
 const path=()=>g.path.map(k=>g.maps[k])
 edit(g,'tileArt',f);a.doesNotMatch(publicGrid(path()),/CANARY_PRIVATE/)
 f.share=true;edit(g,'tileArt',f);a.match(publicGrid(path()),/CANARY_PRIVATE/)
 a.equal(ground(m,p.x,p.y),source);a.ok(packAtlas(g).includes(part.note))
 undo(g);a.doesNotMatch(publicGrid(path()),/CANARY_PRIVATE/)
 a.throws(()=>edit(g,'tileArt',{...f,source:'not-a-ground'}))
})
test('only counts and fixed codes reach the equipment and canvas diagnostics',()=>{
 const workshop={stage:'available',code:'GEAR_MIGRATION',flow:{stage:'available',gearItems:15,gearSlots:5,equipped:3,media:{parts:2,bindings:1,drawnTiles:5,secret:part.note}}}
 const before=structuredClone(workshop),report=safeRuntimeInspection({workshop})
 a.equal(report.equipment.items,15);a.equal(report.equipment.equipped,3);a.equal(report.mediaWorkshop.parts,2)
 a.doesNotMatch(JSON.stringify(report),/CANARY/);a.deepEqual(before,workshop)
})

test('the host waits for explicit preview, resolves a duplicate weapon, and only commits after save',async()=>{
 const w=new Window(),body=w.document.body
 const db={contextKey:'A',revision:1,state:{tables:{}}}
 const write=p=>{
  for(const c of p.changes)(db.state.tables[c.tableId]??={})[c.recordId]={values:c.values}
  db.revision++
 }
 write(planWorkshop(db,null,{game:legacy(),atlas:setup(atlas())}).patch)
 const prior=structuredClone(db)
 let started=null
 const service={read:async()=>db,commit:async(p,check)=>{check();write(p)},scope:()=>1,name:()=>'',
  load:async()=>({openAtelier(_,options){
   started=options
   return {snapshot:()=>options.data,editing:()=>false,dirty:()=>false,dispose(){},saved(){}}
  }})}
 const panel=mountWorkshop(body,{assetBase:'',service,current:()=>true})
 const button=label=>Array.from(body.querySelectorAll('button')).find(b=>b.textContent===label)
 try{
  body.querySelector('[data-workshop=hero]').click();await panel.settled()
  a.equal(started,null);button('预览合并').click()
  a.equal(button('采用并打开工坊').disabled,true)
  const pick=body.querySelector('select')
  pick.value='replace';pick.dispatchEvent(new w.Event('change'))
  button('采用并打开工坊').click()
  a.ok(started.converted);a.deepEqual(db,prior)
  button('保存').click();await panel.settled()
  const saved=resumeWorkshop(db).progress.game
  a.equal(saved.actors.player.gear.wear.weapon,'harbor_sword')
  a.equal(saved.actors.player.gear.stock.rod,1);a.ok(!needsGearReview(saved))
  a.ok(!JSON.stringify(panel.diagnostic()).includes('木杖'))
 }finally{panel.dispose();await w.happyDOM.close()}
})
test('old worlds without skills or gear definitions convert without enrolling abilities or creating free items',()=>{
 for(const mode of ['unregistered','plain','no-gear']){
  const s=legacy()
  if(mode==='no-gear'){
   delete s.rules.systems.actors.equipment;delete s.rules.systems.actors.gearSlots
   for(const v of Object.values(s.actors))delete v.gear
  }else{
   delete s.rules.systems.actors;delete s.actors
   if(mode==='plain'){delete s.rules.systems;delete s.flow}
  }
  const v=equipmentReview(s).apply()
  checkFlow(v);a.equal(attributes(v).power,6)
  a.equal(v.actors.player.gear.stock.harbor_coat,0);a.deepEqual(wornIds(v,1),[])
  if(mode!=='no-gear')a.equal(v.rules.systems?.actors,undefined)
 }
})

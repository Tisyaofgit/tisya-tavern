import {test} from 'node:test'
import a from 'node:assert/strict'
import {atlas,current,obj,enter,edit,undo,exitTo,packAtlas} from '../engine/atelier/atlas.mjs'
import {rollScene,planLayout,encodeDesign} from '../engine/atelier/layout.mjs'
import {tokens,tokenById,token} from '../engine/atelier/tokens.mjs'
import {facade,stroke,describeHouse,W,H} from '../engine/atelier/facade.mjs'
import {artPrompt} from '../engine/atelier/art-prompts.mjs'
import {connection,prepare,sendLocal,inspectModel,english,rewrite} from '../engine/atelier/local-art.mjs'
import {mediaReference,indexMedia,bindMedia} from '../engine/media-roles.mjs'
import {publicGrid} from '../engine/workshop-material.mjs'
import {safeRuntimeInspection} from '../inspection-report.js'
import {actorRules,actorFacts,appendActors} from '../engine/atelier/actor-world.mjs'
import {advance,open,defaults} from '../engine/atelier/game.mjs'
import {catalogRules} from '../engine/atelier/rules.mjs'
import {readActor,registerActors,changeActor} from '../engine/actor-registry.mjs'
import {changeGear} from '../engine/equipment.mjs'
import {person} from '../engine/atelier/design.mjs'
const path=g=>g.path.map(k=>g.maps[k])
test('map types have stable distinct IDs, nested layouts round trip and seeds do not mutate the source',()=>{
 a.equal(token('object','shop').id,15)
 a.equal(tokenById(101,'object'),undefined)
 a.equal(new Set(tokens.map(t=>t.id)).size,tokens.length)
 for(const t of tokens)a.ok(english(artPrompt(t.kind+':'+t.id,t.kind)))
 const g=atlas();exitTo(g,0)
 for(let i=0;i<7;i++){
  const m=current(g),before=structuredClone(m),draft=rollScene(m,'harbor')
  const code=encodeDesign(draft,true)
  a.deepEqual(code,encodeDesign(rollScene(m,'harbor'),true))
  a.ok(code.地面.every(t=>typeof t[0]==='number'))
  a.deepEqual(encodeDesign(planLayout(m,code),true),code)
  a.deepEqual(m,before)
  a.throws(()=>planLayout(m,{...code,天空:101}))
  if(obj(m)?.inside)enter(g)
 }
})
test('painting keeps layers isolated and scene contents intact, private palette never projected',()=>{
 const g=atlas(),m=current(g),orig=obj(m),f=facade()
 enter(g);const child=current(g);exitTo(g,1)
 stroke(f.pixels[4],[0,0],[W-1,H-1],2)
 a.equal(Object.keys(f.pixels[4]).length,H)
 stroke(f.pixels[4],[0,0],[3,0],-1)
 a.deepEqual(f.pixels[0],{})
 a.deepEqual(facade(f),f)
 a.match(describeHouse(f),/靛蓝双坡瓦顶/)
 f.labels[4]='private';f.note='只在退潮时开门'
 edit(g,'decorate',{facade:f})
 a.doesNotMatch(publicGrid(path(g)),/只在退潮|private|pixels/)
 f.share=true
 a.equal(obj(m).decor.facade.share,false)
 edit(g,'decorate',{facade:f})
 const re=JSON.parse(packAtlas(g))
 a.deepEqual(obj(current(re)).decor.facade,f)
 a.match(publicGrid(path(re)),/只在退潮时开门/)
 a.doesNotMatch(publicGrid(path(re)),/private|pixels|#414898/)
 obj(current(re)).hidden=true
 a.doesNotMatch(publicGrid(path(re)),/只在退潮/)
 undo(g);undo(g);a.deepEqual(obj(m),orig)
 enter(g);a.equal(current(g),child)
})
test('palette and sparse patches reject invalid entries',()=>{
 const f=facade({colors:['url(x)'],pixels:[{'-1':4,'6336':1,23:-2,44:15}],labels:['<script>'],note:'a\nb',parts:[99]})
 a.equal(f.note,'');a.equal(f.colors[0],facade().colors[0]);a.equal(f.parts[0],0)
 a.deepEqual(f.pixels[0],{44:15})
})
test('per actor slots exchange bonuses, reuse does not replenish daily charges, settings append to old rosters',()=>{
 const rules=structuredClone(catalogRules)
 let s=open(defaults,{name:'主控'},1,null,{flow:{}},rules)
 const swap=(op,id,who='player')=>s=advance(s,'gear',[who,op,id])
 const stat=()=>actorFacts(s,'player')
 const score=stat().attribute.finesse
 swap('wear','lens');a.equal(stat().attribute.finesse,score+2)
 swap('wear','cap');a.equal(stat().attribute.finesse,score);a.equal(stat().equipped.cap,1)
 swap('wear','lens','resident_1');a.equal(stat().equipped.lens,0)
 swap('wear','charm')
 const d=s.rules.systems.actors
 const v=changeActor(d,s.actors.player,5,{cost:{attention:2}})
 const used=changeGear(d,v,5,'use','charm',changeActor)
 const again=changeGear(d,changeGear(d,used,20,'remove','charm'),21,'wear','charm')
 a.equal(readActor(d,again,1439).charges.charm,0)
 a.equal(readActor(d,again,1440).charges.charm,1)
 a.throws(()=>changeGear(d,again,22,'use','charm',changeActor))
 const prior=structuredClone(s)
 delete prior.rules.systems.actors.gearSlots;delete prior.rules.systems.actors.equipment
 for(const v of Object.values(prior.actors))delete v.gear
 const next=appendActors(prior,{gearSlots:actorRules.gearSlots,equipment:actorRules.equipment})
 a.equal(next.actors.player.gear.stock.lens,1)
 a.equal(prior.actors.player.gear,undefined)
 const bad=structuredClone(actorRules);bad.equipment.cap.slot='nose'
 a.throws(()=>registerActors(bad,['player']))
})
test('reference registry keeps type and purpose separate without remote fetches',()=>{
 const loc='tisya-media://sha256-'+'a'.repeat(64),r=mediaReference('actor:2','sprite',loc)
 const m=bindMedia({},r),n=bindMedia(m,mediaReference('actor:2','voice',loc))
 a.equal(Object.keys(n).length,2);a.equal(Object.keys(m).length,1)
 a.throws(()=>bindMedia(m,{...r,kind:'audio'}))
 a.throws(()=>mediaReference('gear:cap','icon','https://example.invalid/picture'))
 a.deepEqual(indexMedia([r,{...r,locator:'blob:temp'}]),m)
})
test('manual local calls preview the actual request and reject remote URLs and non-English image prompts',async()=>{
 const conf=connection('http://127.0.0.1:8787/v1/','tuqu-text-task')
 for(const base of ['http://127.0.0.2','http://localhost.evil','http://a@localhost','https://other','http://127.0.0.1?key=x','http://localhost:9//foo'])a.throws(()=>connection(base))
 const input=artPrompt('actor:1','sprite',person(1).look)
 a.ok(english(input))
 const req=prepare('polish',conf,input)
 a.deepEqual(req.body.messages.map(r=>r.content),[rewrite,input]);a.equal(req.body.stream,false)
 a.throws(()=>prepare('image',conf,'钟表铺'))
 let sent=0
 const fake=async(url,v)=>{
  sent++;a.equal(url,req.url);a.equal(v.credentials,'omit');a.equal(v.redirect,'error')
  a.deepEqual(JSON.parse(v.body),req.body)
  return Response.json({choices:[{message:{content:'One shop.'}}]})
 }
 a.equal(await sendLocal(req,'secret',null,fake),'One shop.');a.equal(sent,1)
 a.ok(!JSON.stringify(req).includes('secret'))
 await a.rejects(sendLocal(prepare('image',conf,input),'',null,async()=>Response.json({data:[{url:'https://example.invalid/image'}]})))
 await a.rejects(sendLocal(req,'',null,async()=>Response.json({choices:[{message:{content:'中文'}}]})))
})
test('inspect local header without loading the weight body',async()=>{
 const h=JSON.stringify({'blocks.1.lora_down.weight':{dtype:'F16'}})
 const f=new Blob([new BigUint64Array([BigInt(h.length)]),h,'unread'])
 a.match(await inspectModel(f),/LoRA/)
 await a.rejects(inspectModel(new Blob(['notmodel'])))
})
test('workshop inspection exposes counts only and retains terminal states',()=>{
 for(const stage of ['empty','available','error','timeout','collecting']){
  const workshop={stage,flow:{stage,media:{references:2,configured:true,facades:1,note:'private-canary'}}}
  const before=structuredClone(workshop),report=safeRuntimeInspection({workshop})
  a.equal(report.mediaWorkshop.stage,stage);a.equal(report.mediaWorkshop.references,2)
  a.deepEqual(workshop,before);a.ok(!JSON.stringify(report).includes('private-canary'))
 }
})

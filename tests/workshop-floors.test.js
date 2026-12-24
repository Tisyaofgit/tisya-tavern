import test from 'node:test'
import assert from 'node:assert/strict'
import {safeRuntimeInspection} from '../inspection-report.js'
import {person,prng,randomize,setLook,styleWord,toCast} from '../engine/atelier/design.mjs'
import {actorBase,saveActorArt} from '../engine/atelier/pixel-spec.mjs'
import {dollRig,puppet} from '../engine/atelier/sprite.mjs'
import {atlas,current,enter,switchFloor,addFloor,obj,select,edit,undo,exitTo,packAtlas,ground} from '../engine/atelier/atlas.mjs'
import {levelContext,linkedRoute,landings,rectangle} from '../engine/atelier/floor-links.mjs'
import {planWorkshop,readWorkshopView,resumeWorkshop} from '../engine/workshop-store.mjs'
import {publicGrid} from '../engine/workshop-material.mjs'

function pixels(p,i=-1){
 const grid=new Map()
 puppet((x,y,w,h,c)=>{
  assert.match(c,/^#[0-9a-f]{6}$/i)
  for(let j=y;j<y+h;j++)for(let k=x;k<x+w;k++)grid.set(j*56+k,c)
 },28,51,p,i)
 return [...grid].sort((a,b)=>a[0]-b[0])
}
test('native models change actual silhouettes for every species and build on a shared foot line',()=>{
 const shapes=new Set()
 for(let species=0;species<5;species++)for(let build=0;build<4;build++){
  const look={...person().look,hat:0,accessory:0,build,species}
  const body=pixels(look).map(([n])=>n)
  assert.equal(Math.floor(body.at(-1)/56),51)
  shapes.add(body.join(','))
  assert.ok(dollRig(look).hand<56)
 }
 assert.equal(shapes.size,20)
 assert.ok(pixels({cut:6,species:1},0).length)
 assert.ok(pixels({hat:3},7).length)
 assert.notDeepEqual(pixels({cheeks:0},4),pixels({cheeks:1},4))
})
test('species, face and build respect locks, leave dossier values alone and keep the empty-face slot',()=>{
 const p=person(),before=structuredClone(p.values),words=toCast([p]).words
 setLook(p,'species',3);setLook(p,'build',1);setLook(p,'cheeks',2)
 assert.equal(styleWord(p.look,'species'),'绒羊')
 assert.deepEqual(p.values,before)
 assert.deepEqual(toCast([p]).words,words)
 const paint=actorBase(p)
 assert.equal(paint.parts[3],3)
 paint.parts[3]=4
 saveActorArt(p,paint)
 assert.equal(p.look.cheeks,3)
 const noFace=actorBase(p);noFace.parts[3]=2;saveActorArt(p,noFace)
 setLook(p,'build',3)
 assert.equal(actorBase(p).parts[3],2)
 p.locked=['look:species','look:build','look:cheeks']
 randomize(p,prng('同一只羊'),{look:true},0)
 assert.deepEqual([p.look.species,p.look.build,p.look.cheeks],[3,3,3])
})

const floor={kind:'room',name:'海风书屋',surface:'oak',w:8,h:7}
function street(){
 const g=atlas(),m=enter(g)
 select(m,1,1);assert.ok(!obj(m))
 return g
}
const pack=g=>JSON.parse(packAtlas(g))
test('empty cell owns 1F and 2F, desk stays on 1F and switching never adds a breadcrumb',()=>{
 const g=street(),depth=g.path.length
 const lo=addFloor(g,floor)
 edit(g,'place','desk')
 const desktop=enter(g)
 exitTo(g,depth)
 const hi=addFloor(g,{...floor,name:'夜读阁',surface:'slate',w:6},true)
 edit(g,'place','pot')
 assert.equal(g.path.length,depth+1)
 assert.equal(levelContext(g).number,2)
 assert.equal(ground(hi,1,1),'slate')
 assert.equal(switchFloor(g,1),lo)
 assert.equal(ground(lo,1,1),'oak')
 assert.equal(enter(g),desktop)
 exitTo(g,depth-1)
 assert.equal(enter(g,2),hi)
 assert.equal(obj(hi).k,'pot')
 assert.throws(()=>switchFloor(g,3))
 assert.equal(current(g),hi)
})
test('an existing building keeps its original 1F, undo releases only the new level and never recycles the key',()=>{
 const g=atlas(),first=enter(g)
 exitTo(g,1)
 addFloor(g,floor)
 const id=g.path.at(-1)
 assert.equal(switchFloor(g,1),first)
 undo(g)
 assert.ok(!g.maps[id])
 assert.equal(enter(g),first)
 addFloor(g,floor,true)
 assert.notEqual(g.path.at(-1),id)
 assert.equal(switchFloor(g,1),first)
})

test('reverse drag, voids, furniture and undo use one atomic rectangle operation',()=>{
 const g=street(),m=addFloor(g,floor)
 const cells=rectangle(m,{x:2,y:3},{x:1,y:1})
 assert.equal(cells.length,6)
 assert.deepEqual(rectangle(m,{x:1,y:3},{x:9,y:3}),[])
 edit(g,'pave',['void',cells])
 select(m,1,1)
 assert.throws(()=>edit(g,'place','bed'))
 assert.throws(()=>addFloor(g,floor))
 edit(g,'pave',['oak',[m.pick]])
 assert.equal(Object.keys(m.terrain).length,5)
 edit(g,'place','chair')
 const before=packAtlas(g)
 assert.throws(()=>edit(g,'pave',['void',cells]))
 assert.equal(packAtlas(g),before)
 undo(g);undo(g);undo(g)
 assert.deepEqual(m.terrain,{})
 assert.deepEqual(m.items,{})
})
test('100×100 stays sparse until edited, rejects invalid size, material and water entrances',()=>{
 const g=street(),start=packAtlas(g)
 for(const bad of [{w:101},{w:1.1},{h:0},{surface:'water'},{name:'<bad>'}]){
  assert.throws(()=>addFloor(g,{...floor,...bad}))
  assert.equal(packAtlas(g),start)
 }
 const m=addFloor(g,{...floor,kind:'city',w:100,h:100,surface:'grass'})
 assert.deepEqual(m.terrain,{})
 assert.equal(ground(m,100,100),'grass')
 const all=rectangle(m,{x:1,y:1},{x:100,y:100})
 edit(g,'pave',['water',all])
 assert.equal(Object.keys(m.terrain).length,10000)
 assert.throws(()=>addFloor(g,floor))
 undo(g)
 assert.deepEqual(m.terrain,{})
})
test('moving or removing the entrance moves or retires the full subtree, reversible before saving',()=>{
 const g=street(),parent=current(g),from=parent.pick
 addFloor(g,floor);edit(g,'place','desk');enter(g)
 exitTo(g,2);addFloor(g,floor);edit(g,'place','bed')
 const top=g.path.at(-1),saved=Object.keys(pack(g).maps).sort()
 exitTo(g,2);select(parent,1,2);edit(g,'move',from)
 assert.ok(!obj(parent,from))
 assert.equal(obj(enter(g,2)).k,'bed')
 assert.equal(g.path.at(-1),top)
 exitTo(g,2);edit(g,'remove')
 assert.equal(Object.keys(pack(g).maps).length,saved.length-3)
 undo(g);undo(g)
 assert.deepEqual(Object.keys(pack(g).maps).sort(),saved)
 select(parent,1,1)
 assert.equal(obj(enter(g,1)).k,'desk')
 assert.equal(enter(g).kind,'desk')
})
test('only siblings belonging to this entrance are valid, including on restore',()=>{
 const g=street()
 addFloor(g,floor)
 const wrong=[...g.path]
 exitTo(g,2);select(current(g),1,2);addFloor(g,floor)
 assert.ok(!linkedRoute(g.maps,wrong))
 assert.ok(linkedRoute(g.maps,g.path))
 const path=g.path.slice()
 assert.throws(()=>landings({inside:'room',id:'ou1',levels:['ou2~10']}),{code:'WORKSHOP_DATA'})
 assert.throws(()=>landings({inside:'room',id:'ou1',levels:['ou1~2','ou1~2']}),{code:'WORKSHOP_DATA'})
 assert.throws(()=>landings({inside:'room',id:'ou1',levels:['ou1~2/child']}),{code:'WORKSHOP_DATA'})
 assert.deepEqual(g.path,path)
})
test('hidden plots grant no map context, visible floors share no sibling content and change only manifest when switching',()=>{
 const g=street(),state={runtime:{scope:{}},tables:{}},bundle={revision:1,contextKey:'x',state}
 g.share={map:true};g.team=Array.from({length:4},(_,i)=>person(i))
 const save=()=>{
  const {version}=resumeWorkshop(bundle)
  const {patch}=planWorkshop(bundle,version,{atlas:pack(g),game:{}})
  for(const c of patch.changes){
   const table=state.tables[c.tableId]??={}
   if(c.remove)delete table[c.recordId]
   else table[c.recordId]={values:c.values}
  }
  return patch.changes.length
 }
 addFloor(g,{...floor,name:'一层私物'})
 addFloor(g,{...floor,name:'夜读阁'},true)
 const view=()=>publicGrid(readWorkshopView(state,{},null).path)
 save()
 assert.equal(view(),'')
 assert.equal(levelContext(resumeWorkshop(bundle).progress.atlas).number,2)
 exitTo(g,2);edit(g,'describe',{name:'书馆',desc:'',hidden:false});enter(g,2);save()
 assert.match(view(),/夜读阁/)
 assert.doesNotMatch(view(),/一层私物/)
 switchFloor(g,1)
 assert.equal(save(),1)
 assert.match(view(),/一层私物/)
 assert.doesNotMatch(view(),/夜读阁/)
 assert.equal(readWorkshopView(state,{branch_ref:'another'},null),null)
 const {version,progress}=resumeWorkshop(bundle)
 progress.atlas.path[3]+='~99'
 assert.throws(()=>planWorkshop(bundle,version,progress),{code:'WORKSHOP_DATA'})
})
test('floor diagnostics report only counts and fixed states',()=>{
 const privateName='私密楼名CANARY'
 for(const stage of ['available','empty','error','unavailable','timeout','collecting']){
  const workshop={stage,code:privateName,flow:{stage,floors:{level:2,levels:3,actors:4,custom:true,name:privateName}}}
  const before=structuredClone(workshop),report=safeRuntimeInspection({workshop})
  assert.deepEqual(report.floorEditor,{stage,code:'OK',level:2,levels:3,actors:4,custom:true})
  assert.doesNotMatch(JSON.stringify(report),/CANARY/)
  assert.deepEqual(workshop,before)
 }
})

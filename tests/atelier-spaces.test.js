import test from 'node:test'
import assert from 'node:assert/strict'
import {atlas,current,obj,select,enter,exitTo,switchFloor,packAtlas,brief} from '../engine/atelier/atlas.mjs'
import {levelKeys,linkedRoute} from '../engine/atelier/floor-links.mjs'
import {spaceFocus,paintSpace,drawPlan,extendSpace,checkSpace,walkSpace,spaceDiagnostics,spaceDataReader,permitSpace} from '../engine/atelier/spaces.mjs'
import {planWorkshop,resumeWorkshop,readWorkshopView} from '../engine/workshop-store.mjs'
const make=(x,y,type=5,gate=1)=>({op:'place',x,y,type,gate,name:'CANARY',desc:'private'})
const wall=(x,y)=>({x,y,op:'floor',surface:'void'})
const init=()=>{const a=atlas();a.team=[{},{},{},{}];return a}
const draw=(a,cells)=>drawPlan(a,current(a).pick,{owner:obj(current(a)).id,name:'test',cells})
const fixture=()=>draw(init(),[{...make(2,2,2),layers:[{name:'A',cells:[make(3,3,3,2)]},{name:'B',cells:[]}]},make(6,3)])
const layers=a=>levelKeys(a.path.at(-1),obj(current(a),{x:2,y:2}))
const check=(name,fn)=>test('spaces / '+name,fn)
check('linked floors round-trip through packAtlas',()=>{
 const a=JSON.parse(packAtlas(fixture())),parent=a.path.length-1
 select(current(a),2,2);assert.equal(enter(a).title,'A');assert.equal(switchFloor(a,2).title,'B')
 assert(linkedRoute(a.maps,a.path));exitTo(a,parent);assert.equal(obj(current(a)).name,'CANARY')
})
check('occupied and wrong W03 anchors cannot be replaced',()=>{
 const a=fixture();exitTo(a,1);assert.throws(()=>draw(a,[]),{code:'SPACE_ANCHOR'})
 assert.throws(()=>drawPlan(a,current(a).pick,{owner:'other',cells:[]}),{code:'SPACE_ANCHOR'})
})
check('nested failure leaves source intact',()=>{
 const a=init(),before=JSON.stringify(a)
 assert.throws(()=>draw(a,[{...make(1,2),layers:[{name:'B',cells:[make(3,2),make(3,2)]}]}]),{code:'SPACE_OCCUPIED'})
 assert.equal(JSON.stringify(a),before)
})
check('wall, occupied, bounds and inaccessible items are atomic',()=>{
 const a=fixture(),before=JSON.stringify(a)
 for(const list of [[wall(5,7)],[make(6,3)],[make(10,1)],[wall(1,2),wall(3,2),wall(2,1),wall(2,3)],[wall(6,3)],[make(2,3),make(2,3)]])assert.throws(()=>paintSpace(a,list))
 assert.equal(JSON.stringify(a),before)
})
check('sparse writes retain identity and submaps',()=>{
 const a=fixture(),[x,y]=layers(a),o=obj(current(a),{x:2,y:2})
 const b=paintSpace(a,[{...o,op:'move',to:{x:3,y:5}}])
 assert.equal(a.maps[x],b.maps[x]);assert.equal(a.maps[y],b.maps[y]);assert.equal(obj(current(b)).id,o.id)
 const c=spaceFocus(b,y);assert.equal(current(c).title,'B');assert(linkedRoute(c.maps,c.path))
 assert.throws(()=>paintSpace(a,[{...o,op:'remove'}]),{code:'SPACE_CHILD'})
})
check('add interior to furniture without changing its ref',()=>{
 const a=fixture(),o=obj(current(a),{x:6,y:3})
 const b=extendSpace(a,o,{owner:o.id,kind:'desk',surface:'desk',name:'top'})
 assert.equal(b.path.at(-1),a.path.at(-1)+'/'+o.id);assert(linkedRoute(b.maps,b.path))
 assert.throws(()=>extendSpace(a,o,{owner:'old',name:'X'}),{code:'SPACE_ID'})
})
check('walk to a free neighbor without crossing a wall',()=>{
 const a=paintSpace(fixture(),[wall(5,6),wall(4,6),wall(6,6)])
 const route=walkSpace(current(a),{x:6,y:3})
 assert(route.length>4);assert(!route.some(p=>obj(current(a),p)));assert.equal(walkSpace(current(a),{x:5,y:6}),null)
 assert.equal(walkSpace(current(a),current(a).home).length,1)
})
check('gates fail closed on absent or partial proof',()=>{
 for(let gate=2;gate<=5;gate++)assert(!permitSpace(gate))
 assert(!permitSpace(2,{onDuty:true}));assert(!permitSpace(3,{onDuty:1}))
 assert(permitSpace(4,{ticket:true,cleanShoes:true}));assert(!permitSpace(5,{reserved:true}))
 assert(permitSpace(5,{consent:true,reserved:true}));assert.throws(()=>permitSpace(6),{code:'SPACE_GATE'})
})
check('denied properties never enter the public atlas brief',()=>{
 const a=draw(init(),[make(4,6,6,4)]);assert(!brief(a,{},9).includes('private'))
})
check('numeric fields and names are validated before insertion',()=>{
 for(const v of [{name:'<tag>'},{desc:''},{type:0},{gate:'1'},{minutes:-1},{minutes:241},{type:15},{type:1.1}])
  assert.throws(()=>draw(init(),[{...make(3,2),...v}]),{code:'SPACE_POINT'})
})
check('matrix CAS, affected rows, reopen and sharing',()=>{
 const bundle={contextKey:'demo',revision:1,state:{tables:{},runtime:{scope:{world_ref:'wx'}}}}
 function save(a,expected=null){
  const p=planWorkshop(bundle,expected,{atlas:a,game:{ok:true}})
  for(const {tableId,recordId,values}of p.patch.changes)(bundle.state.tables[tableId]??={})[recordId]={values}
  bundle.revision++;return p
 }
 const a=spaceFocus(fixture(),layers(fixture())[0]);select(current(a),3,3)
 const p=save(a);assert.throws(()=>save(a),{code:'WORKSHOP_CONFLICT'})
 const b=resumeWorkshop(bundle).progress.atlas
 assert.deepEqual(current(b),JSON.parse(JSON.stringify(current(a))))
 const q=save(paintSpace(b,[wall(1,1)]),p.version)
 assert.equal(q.patch.changes.length,2);assert.equal(readWorkshopView(bundle.state,{},null),null)
})
check('scope rejects unrelated links and preserves author drilldown',()=>{
 const a=fixture();assert.throws(()=>spaceFocus(a,'w/foreign'),{code:'SPACE_LINK'})
 assert.equal(Object.keys(a.maps).length,5)
})
check('diagnostics contain counts only and distinguish invalid, empty and ready',async()=>{
 const a=fixture(),r=await spaceDataReader(a,async()=>({old:true}))()
 assert.equal(r.old,true);assert.equal(r.spaces.stage,'available');assert(!/CANARY|private|ou2/.test(JSON.stringify(r)))
 assert.equal(spaceDiagnostics(init()).stage,'empty')
 current(a).home={x:2,y:2};assert.equal(spaceDiagnostics(a).stage,'error')
})
check('100 by 100 floor supports isolated repaint',()=>{
 const a=init(),b=extendSpace(a,current(a).pick,{owner:obj(current(a)).id,w:100,h:100,name:'large'})
 const c=paintSpace(b,[make(70,80)])
 assert.equal(checkSpace(current(c)).walkable,9999);assert.equal(c.maps.w,a.maps.w)
})
import {arrangeSpace} from '../engine/atelier/spaces.mjs'
const room=(ref,parent=null)=>({op:'layer',name:'area',ref,parent,surface:'tile',w:7,h:5})
const thing=(ref,parent,x=0,y=0)=>({...make(x,y),op:'point',ref,parent})
const area=(x,y,x2,y2)=>({op:'area',parent:'root',surface:'void',x,y,x2,y2})
const render=(rows)=>{
 const a=init(),m=current(a);return drawPlan(a,m.pick,arrangeSpace(obj(m).id,rows))
}
check('flat plans respect fixed cells and construct linked levels and stairs',()=>{
 const rows=[thing('a','root'),room('up','a'),room('down','a'),room('root'),thing('b','root',1,1),area(2,2,2,4)]
 const a=render(rows),m=current(a)
 assert.equal(Object.keys(m.items).length,2);assert.equal(m.terrain['2,3'],'void')
 assert(obj(m,{x:1,y:1}));const o=Object.values(m.items).find(o=>o.inside)
 const children=levelKeys(a.path.at(-1),o)
 assert.equal(children.length,2)
 for(let id of children)assert(Object.values(a.maps[id].items).some(o=>o.space.type===4))
 assert.equal(packAtlas(render(rows)),packAtlas(a))
})
check('unreachable islands, duplicate names of refs and missing parents fail closed',()=>{
 for(const rows of [[room('a','q'),thing('q','a')],[thing('r','q')],[thing('root','root')],[room('other')],[thing('a','root',2,1),thing('b','root',2,1)],[area(4,5,4,5)],[thing('a','root',1,0)]]){
  assert.throws(()=>render([room('root'),...rows]))
 }
})
check('nested auto placement and child identity survive packing',()=>{
 const a=render([room('root'),thing('outer','root'),room('inner','outer'),thing('desk','inner'),room('drawer','desk'),thing('paper','drawer')])
 assert.equal(Object.keys(JSON.parse(packAtlas(a)).maps).length,5)
})
check('crowded automatic layouts return a fixed error instead of dropping objects',()=>{
 assert.throws(()=>render([{...room('root'),w:3,h:3},...Array.from({length:9},(_,i)=>thing('x'+i,'root'))]),{code:'SPACE_FULL'})
})
import {brushType,brushNumber} from '../engine/atelier/spaces.mjs'
check('every numbered brush survives a round-trip, distinct from display names',()=>{
 for(let n=1;n<=14;n++)assert.equal(brushNumber(brushType(n)),n)
 assert.throws(()=>brushType(0),{code:'SPACE_POINT'})
 assert.throws(()=>brushNumber(15),{code:'SPACE_POINT'})
})

import {test} from 'node:test'
import a from 'node:assert/strict'
import {atlas,brief,packAtlas,edit,undo,enter,exitTo,current,select,ground,obj,valid,peek,route,locateStory} from '../engine/atelier/atlas.mjs'
import {viewport,pan,zoom,project,point,draw} from '../engine/atelier/paint.mjs'
const down=(g,n)=>{while(n-->0)enter(g);return current(g)}
const room=()=>{let g=atlas();down(g,2);return g}
const pos=(m,x,y)=>select(m,x,y)
test('one cell to a city, no eager generation of all branches',()=>{
 const g=atlas(),w=exitTo(g,0)
 a.equal(Object.keys(g.maps).length,2)
 a.deepEqual(w.pick,{x:8,y:7})
 a.equal(Object.values(w.items).filter(t=>t.inside).length,5)
 const m=enter(g)
 a.equal(m.w*m.h,10000)
 for(let x=1;x<=100;x++)for(let y=1;y<=100;y++){
  a.notEqual(ground(m,x,y),'void')
  let o=obj(m,{x,y});if(o)a.equal(o.k==='ship',ground(m,x,y)==='water')
 }
 for(const p of [[101,99],[0,0],[1,0],[1.2,1],[1,NaN]])a.throws(()=>pos(m,...p))
 a.equal(Object.keys(g.maps).length,2)
 a.equal(peek(g).kind,'school');a.equal(Object.keys(g.maps).length,3)
 a.equal(peek(g),enter(g))
})
test('world to watch, distinct local frames, no leaked contents from previews',()=>{
 const g=atlas()
 for(let i=0;i<5;i++){
  peek(g);a.doesNotMatch(brief(g),/妈，这回|旧船票/)
  enter(g)
 }
 a.deepEqual(route(g).map(r=>r.kind),['world','city','school','lab','desk','drawer','box'])
 a.match(brief(g),/校时室 \(4,3\) → 校时长桌\n校时长桌 \(4,3\) → 带锁眼的抽屉/)
 a.match(brief(g),/旧船票/)
 for(const m of Object.values(g.maps))for(const o of Object.values(m.items))a.ok(valid(m,o.x,o.y))
})
test('camera, selection and edits persist independently across a round trip',()=>{
 let g=atlas(),m=current(g)
 pos(m,90,80);viewport(m);pan(m,89.5,77);zoom(m,.83);let copy=structuredClone(m)
 const inside=enter(g)
 viewport(inside);pan(inside,1,3);zoom(inside,2);edit(g,'describe',{name:'扳手',desc:'银灰色'})
 a.deepEqual(exitTo(g,1),copy)
 a.equal(obj(enter(g)).name,'扳手')
})
test('same address in another port is independent and does not duplicate story props',()=>{
 let g=atlas(),first=current(g),w=exitTo(g,0)
 pos(w,4,5);const second=enter(g)
 a.notEqual(first,second);a.notEqual(obj(first).name,obj(second).name)
 down(g,5);a.doesNotMatch(brief(g),/怀表|旧船票/)
 edit(g,'describe',{name:'OTHER',desc:'OTHER'})
 locateStory(g);down(g,5)
 a.doesNotMatch(brief(g),/OTHER/);a.match(brief(g),/怀表/)
})
test('moving a table retains its descendants and undo restores the old position',()=>{
 const g=room(),m=current(g),from=m.pick
 const end=down(g,3);edit(g,'describe',{name:'海鸥',desc:'金色'})
 exitTo(g,3);pos(m,2,3);edit(g,'move',from)
 a.equal(obj(m,from),undefined)
 a.equal(down(g,3),end);a.match(brief(g),/校时室 \(2,3\).*校时长桌/);a.match(brief(g),/金色/)
 undo(g);a.equal(current(g),m);pos(m,4,3);a.equal(down(g,3),end)
})
test('prune removed subtree on export, restore it by undo, keep new table separate',()=>{
 const g=room(),m=current(g);down(g,3);exitTo(g,3)
 edit(g,'remove');a.doesNotMatch(packAtlas(g),/旧船票/)
 edit(g,'place','desk');a.doesNotMatch(brief(g),/校时长桌/)
 down(g,3);a.doesNotMatch(brief(g),/旧船票/)
 undo(g);undo(g)
 a.equal(current(g),m);down(g,3);a.match(brief(g),/旧船票/)
})
test('optional new containers can nest repeatedly without fixed depth',()=>{
 let g=room(),m=current(g);pos(m,4,4)
 a.equal(peek(g),null);a.throws(()=>enter(g))
 for(let n=0;n<12;n++){
  edit(g,'attach');m=enter(g);a.equal(m.kind,'empty');edit(g,'place','cup')
 }
 a.equal(route(g).length,16)
 let restored=JSON.parse(packAtlas(g))
 a.equal(brief(restored),brief(g));a.equal(restored.undo.length,0)
})
test('hidden parent redacts the entire branch even after saving',()=>{
 let g=room()
 edit(g,'describe',{hidden:true,name:'暗格',desc:'秘密'})
 down(g,3)
 const frozen=JSON.parse(packAtlas(g))
 a.doesNotMatch(brief(frozen),/暗格|秘密|怀表|旧船票|抽屉/)
 a.match(brief(frozen),/未公开/)
 a.match(packAtlas(g),/秘密/)
 undo(g);a.equal(current(g).kind,'lab');a.equal(enter(g).title,'校时长桌')
})
test('save encodes markup safely, local descriptions survive',()=>{
 let g=room(),desc='</script><script>1</script>'
 edit(g,'describe',{name:'钟',desc})
 const raw=packAtlas(g)
 a.ok(!raw.includes('<'));a.equal(obj(current(JSON.parse(raw))).desc,desc)
})
test('empty space, water, collision and atomic stroke undo',()=>{
 let g=atlas(),m=current(g);pos(m,50,50)
 a.throws(()=>edit(g,'place','ship'));a.throws(()=>edit(g,'pave',['water',[m.pick,{x:51,y:50}]]))
 a.deepEqual(m.terrain,{})
 edit(g,'pave',['water',[m.pick,m.pick,{x:51,y:51}]])
 edit(g,'place','ship');a.throws(()=>edit(g,'place','ship'))
 a.throws(()=>edit(g,'pave',['road',[m.pick]]))
 undo(g);undo(g);a.deepEqual(m.terrain,{})
})
test('locator follows moved port and school, absent school leaves path intact',()=>{
 let g=atlas(),m=current(g),src=m.pick
 pos(m,50,50);edit(g,'move',src)
 let w=exitTo(g,0),from=w.pick
 const dest=Object.keys(Array(195).fill(1)).map(n=>({x:n%15+1,y:Math.floor(n/15)+1})).find(p=>!obj(w,p)&&ground(w,p.x,p.y)==='grass')
 pos(w,dest.x,dest.y);edit(g,'move',from)
 locateStory(g);a.deepEqual(w.pick,dest);a.deepEqual(current(g).pick,{x:50,y:50})
 edit(g,'remove');a.throws(()=>locateStory(g));a.equal(current(g),m)
})
test('nearby filter, slots, hidden residents and distance cap',()=>{
 let g=atlas(),m=current(g)
 a.doesNotMatch(brief(g),/北角灯塔/)
 pos(m,49,52);a.match(brief(g,{弥音:'紫瞳'}),/紫瞳/)
 edit(g,'describe',{name:'移居者',desc:'新帽'})
 a.match(brief(g,{弥音:'紫瞳'}),/移居者｜紫瞳新帽/)
 edit(g,'describe',{name:'移居者',desc:'新帽',hidden:true});pos(m,50,52)
 a.doesNotMatch(brief(g,{弥音:'紫瞳'}),/新帽|移居者|紫瞳/)
 a.ok(brief(g,{},100).split('\n').length<=18)
})
test('projection round trips, including boundary and zoom extremes',()=>{
 let m=current(atlas());viewport(m)
 for(let k of [.01,1.21,100]){
  zoom(m,k);const cam=viewport(m)
  for(let x=1;x<=100;x++)for(let y=1;y<=100;y++)a.deepEqual(point({cam,hits:[]},...project(cam,x,y)),{x,y})
 }
})
test('viewport culls most of the city; hot draw reuses sprites',()=>{
 let built=0
 const cv=()=>({getContext:()=>({fillRect(){},drawImage(){},createLinearGradient(){return {addColorStop(){}}}})})
 globalThis.document={createElement(){built++;return cv()}}
 try{
  const m=current(atlas()),c=cv()
  const first=draw(c,m),before=built
  a.ok(first.tileCnt>100&&first.tileCnt<500)
  draw(c,m);a.equal(before,built)
  console.log('initial city draw',first.tileCnt,'/ 10000')
  for(const p of [[1,1],[100,1],[1,100],[100,100]]){
   pan(m,...p);zoom(m,2)
   a.ok(draw(c,m).tileCnt<1200)
  }
 }finally{delete globalThis.document}
})

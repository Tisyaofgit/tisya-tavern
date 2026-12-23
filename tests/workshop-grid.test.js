import {test} from 'node:test'
import a from 'node:assert/strict'
import {createMap,foot,findRoom,link,path,door,ready,neighbors,dock,travelRoutes,dist,xy} from '../engine/atelier/grid.mjs'
import {open,advance,defaults,combo} from '../engine/atelier/game.mjs'
import {profiles,fields,bind,packet,records} from '../engine/atelier/story.mjs'
import {screen,hit} from '../engine/atelier/isle.mjs'
const start=()=>profiles(createMap(open(defaults,{name:'南枝',pronoun:'她',wish:'KEEP_PRIVATE'},1)))
const run=(s,...steps)=>steps.reduce((state,v)=>advance(state,...(typeof v==='string'?[v]:v)),s)
const read=(s,t,k)=>fields(s,t).find(x=>x.key===k)
const n=['person',0],b=['room',0]
test('all cell centers round-trip in a 320px view',()=>{
 for(let i=1;i<=10;i++)for(let j=1;j<=10;j++){
  let q=screen([i,j]);a.deepEqual(hit(...q.map(v=>Math.round(v*296/392)*392/296)),[i,j])
 }
})
test('route from dock, disconnection, resumption, no reward for disconnected room',()=>{
 const s=start(),u=run(s,['put',[0,1,'bell']])
 a.deepEqual(door(u.rooms[0]),[2,5])
 a.equal(path(u,dock,[2,5]).length,9)
 const v=run(u,['paint',['erase',[[3,5]]]],'shift')
 a.equal(v.quest,null);a.equal(v.coins-u.coins,6)
 a.match(packet(v),/暂时停业/);a.doesNotMatch(records(v).r1,/有人到访时/)
 a.ok(v.town.people.every(z=>z.at!==0))
 const w=run(v,['paint',['road',[[3,5]]]],'shift')
 a.equal(w.quest,'beat');a.equal(w.coins-v.coins,14)
})
test('out-of-map, occupied and trapped traveler rejected as a whole',()=>{
 const s=start(),snapshot=structuredClone(s)
 for(const v of [['paint',['road',[[8,7],[2,3]]]],['build',[2,'tea',[10,9],0]],['paint',['erase',[dock]]],['paint',['erase',[[5,6]]]],['walk',[1,1]],['build',[2,'tea',[2,4],0]],['relocate',[1,[1,1],0]]])a.throws(()=>run(s,v))
 a.deepEqual(s,snapshot)
})
test('rotate and move a furnished shop with its descriptions and location',()=>{
 let s=start()
 bind(s,['inside',0,0],'detail','', '等末班船的人总坐左边。',true)
 let t=run(s,['relocate',[0,[7,6],2]])
 a.deepEqual(door(t.rooms[0]),[8,5]);a.equal(t.rooms[0].access,true);a.equal(findRoom(t,[8,7]),0)
 a.match(packet(t,'all'),/\(7,6\) 室内 双人凳.*等末班船/)
 a.match(packet(t,'all','both',s),/更新 \(7,6\)/)
 a.doesNotMatch(packet(t,'all'),/\(2,3\) 室内 双人凳/)
})
test('cross-room move tears down combination and keeps custom prose with the object',()=>{
 const s=run(start(),['put',[0,3,'bell']]);a.equal(combo(s.rooms[0]),'beat')
 bind(s,['inside',0,3],'detail','', '系一根蓝绳。',true)
 const u=run(s,['transfer',[0,3,1,2]])
 a.equal(combo(u.rooms[0]),'');a.match(packet(u,'all'),/\(7,4\).*系一根蓝绳/)
 a.throws(()=>run(u,['transfer',[1,2,0,0]]))
})
test('real shared edges pay once; room order does not create incidental neighbors',()=>{
 let s=run(start(),['build',[2,'tea',[7,6],2]],['put',[2,0,'oven']])
 a.deepEqual(neighbors(s,0),[])
 s=run(s,'shift',['paint',['erase',[[9,4],[10,4]]]],['build',[3,'hall',[9,3],0]],['put',[3,2,'bench']])
 a.deepEqual(neighbors(s,1),[3])
 const u=run(s,'shift');a.equal(u.coins-s.coins,27)
})
test('arrival path, hero walking, scope and off-street records',()=>{
 let s=start(),u=run(s,'shift')
 for(let route of travelRoutes(s,u).filter(Boolean))for(let i=1;i<route.length;i++)a.equal(dist(route[i-1],route[i]),1)
 let t=run(u,['walk',[5,9]])
 a.doesNotMatch(packet(t),/讲习室/);a.match(packet(t,'all'),/讲习室/)
 a.equal(travelRoutes(u,t)[0].length,5)
 t=run(t,'shift','shift');a.doesNotMatch(packet(t,'all'),/人物 贺舟/)
})
test('visual, verbal, masked and local-only fields in full and incremental packets',()=>{
 const s=start(),p=structuredClone(s)
 bind(s,n,'eye','#a0253d','眨眼时眼尾有一点红',true)
 a.equal(s.map.actors[0].eye,'#a0253d')
 a.match(packet(s,'near','both',p),/更新 .*眼尾有一点红/)
 a.doesNotMatch(packet(s,'near','both',p),/人物 弥音/)
 bind(s,n,'eye','#4269ac','',true);a.match(packet(s),/海蓝色的眼睛/)
 a.doesNotMatch(packet(s),/眼尾有一点红/)
 bind(s,n,'eye','#4269ac','SECRET_EYE',false)
 for(let mode of ['both','grid','prose'])for(let scope of ['all','near']){
  for(let baseline of [null,p])a.doesNotMatch(packet(s,scope,mode,baseline),/SECRET_EYE|KEEP_PRIVATE|tickets|rng_state|threshold|海蓝色的眼睛|烟蓝色的眼睛/)
 }
 a.doesNotMatch(packet(s,'all','prose'),/\(\d+,\d+\)/)
})
test('custom appearance and effect apply only to the selected instance',()=>{
 const s=start()
 bind(s,b,'shape','clock','两点的钟声只响一下。',true)
 bind(s,b,'effect','income','',true);bind(s,b,'amount',7,'',true)
 a.match(records(s).r1,/两点的钟声/);a.match(records(s,'all','grid').r1,/效果量＝7/)
 a.equal(run(s,'shift').coins,129)
 a.equal(s.rules.sites.hall.effect,'bond')
 a.throws(()=>bind(s,b,'door','north','手写假坐标',true))
 a.throws(()=>bind(s,b,'effect','script','',true))
})
test('personality changes attendance, dynamic prose expires on value changes',()=>{
 const s=start(),t=['person',2]
 bind(s,t,'social',1,'她不爱与陌生人同桌。',true)
 bind(s,t,'hunger',1,'一刻钟前吃过饭。',true)
 a.match(records(s,'all').p2,/一刻钟/)
 const u=run(s,'shift');a.equal(u.town.people[1].at,0)
 a.doesNotMatch(records(u,'all').p2,/一刻钟/)
 a.equal(read(u,t,'social').value,1)
})
test('authored language follows the value, including when the original color returns',()=>{
 const s=start()
 bind(s,n,'eye','#a0253d','眼底一点红',true)
 bind(s,n,'eye','#4269ac','笑起来像一道海湾',true)
 a.doesNotMatch(packet(s),/眼底一点红/)
 s.map.actors[0].eye='#a0253d'
 a.match(packet(s),/眼底一点红/);a.doesNotMatch(packet(s),/笑起来像一道海湾/)
})

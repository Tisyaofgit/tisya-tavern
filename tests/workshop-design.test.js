import {test} from 'node:test'
import a from 'node:assert/strict'
import {tables} from '../engine/atelier/fields.mjs'
import {propose,basic,sets,looks,setLook,setField,styleWord,toCast,names} from '../engine/atelier/design.mjs'
import {atlas,current,enter,brief,obj,edit,undo,select,ground,sample,turn} from '../engine/atelier/atlas.mjs'
import {setup} from '../engine/atelier/studio.js'
const base=()=>setup(atlas())
const groups={identity:true,nature:true,look:true,world:true,others:true}
test('104 fields plus separate linked sheets',()=>{
 a.deepEqual(tables.map(t=>t.fields.length),[104,11,26,15])
 a.deepEqual(sets.flatMap(([,s,e])=>tables[0].fields.slice(s,e)),tables[0].fields)
 a.equal(new Set(tables[0].fields.map(t=>t[0])).size,104)
})
test('reproducible map, explicit text, locked fields and child records survive',()=>{
 const {team}=base();let p=team[0]
 setField(p,'eye_color','浅粉');p.locked.push('eye_color','name')
 p.linked[0].push({test:'个人旧事'})
 const src='雪夜山城的车站\n姓名：测试\n城市：白鹿镇\n眼睛：琥珀\n发色：银白\n身份：站长'
 const again=()=>propose(basic,team,src,groups,'145')
 const d=again();a.deepEqual(d,again())
 const t=d.team[0],s=d.spec
 a.equal(t.values.name,p.values.name);a.equal(t.look.eye,'#e789a1');a.equal(t.look.hair,'#e3e8f0')
 a.equal(s.theme,3);a.equal(s.layout,2);a.equal(s.focus,3);a.equal(t.values.public_identity,'站长')
 a.deepEqual(t.linked,p.linked);a.notEqual(t,p)
 const g=atlas(s.world,s.city,s.landmark,s);a.equal(current(g).title,'白鹿镇');a.equal(current(g).w,100);enter(g)
 a.doesNotMatch(brief(g,toCast(d.team)),/个人旧事|undefined/)
})
test('actor only reroll preserves world, other slots and names when excluded',()=>{
 const {team}=base(),d=propose(basic,team,'',{look:true},'9',2)
 a.deepEqual(d.spec,basic)
 for(let j of [0,1,3])a.deepEqual(d.team[j],team[j])
 a.notDeepEqual(d.team[2].look,team[2].look)
 a.equal(d.team[2].values.name,team[2].values.name)
})
test('wardrobe colors and visibility',()=>{
 for(let p of base().team){
  for(let k in looks)a.ok(styleWord(p.look,k))
  setLook(p,'coat','#e789a1');setLook(p,'dress',1);a.equal(p.values.habitual_attire,'浅粉长裙')
  p.visible=['habitual_attire'];p.values.public_identity='隐藏身份'
  a.doesNotMatch(toCast([p]).words[names[0]],/隐藏身份|undefined/)
 }
})
test('decor, stamp rollback and rotation',()=>{
 const g=base(),m=current(g)
 edit(g,'decorate',{badge:2});a.equal(obj(m).decor.badge,2)
 const mask=sample(m);a.deepEqual(turn(turn(turn(turn(mask)))),mask)
 undo(g);a.ok(!obj(m).decor)
 const spots=[{k:'bench',dx:0,dy:0},{k:'light',dx:1,dy:0}]
 let x=1;while(x<99&&[x,x+1].some(i=>obj(m,{x:i,y:18})||ground(m,i,18)==='water'))x++
 select(m,x,18);edit(g,'stamp',spots)
 let prev=JSON.stringify(m);a.throws(()=>edit(g,'stamp',spots));a.equal(JSON.stringify(m),prev);undo(g);a.ok(!obj(m))
})

import {loadoutItems} from './loadout.mjs'
// Review-only composer. This module is never imported by host request builders.
import {at,peopleAt,door,dist,foot,ready,streets} from './grid.mjs'
import {fields,spec,tileTitle} from './story.mjs'
import {catalog,dossier,lessons,fixtures,houseLabels,worlds,playProfile} from './game.mjs'
import {goods,task,attributes,calendar,lifeInfo} from './traveler.mjs'
import {contextFor,hooks} from './harbor.mjs'
import {inspectAction,groups,rowsInOrder} from '../world-mechanics.mjs'
import {tables} from './fields.mjs'

const clean=v=>String(v??'').replace(/[\r\n\t<>【】]+/g,' ').trim()
const headings=new Map(tables[0].fields)
const join=items=>[...new Set(items.filter(Boolean))].join('，').replace(/([。！？])，/g,'$1')
const ordered=(table,source)=>Object.keys(source).map(k=>[k,table[k]])
const seq=n=>String(n).padStart(2,'0')
export function referenceBook(){
 const seen=new Map(),counts=new Map()
 function define(kind,key,title,lines=[]){
  const id=kind+'/'+key
  let obj=seen.get(id)
  if(!obj){
   const n=(counts.get(kind)||0)+1
   counts.set(kind,n)
   obj={ref:kind+seq(n),title:clean(title),lines:new Set()}
   seen.set(id,obj)
  }
  for(const line of lines)if(line)obj.lines.add(line)
  return '@'+obj.ref
 }
 return {define,render:()=>[...seen.values()].map(o=>['【'+o.ref+'】'+o.title,...o.lines].join('\n')).join('\n\n')}
}
function publicDetails(p,keys,omit=[]){
 return join(keys.map(k=>p?.visible?.includes(k)&&!omit.includes(k)&&clean(p.values[k])?headings.get(k)+'·'+clean(p.values[k]):''))
}
const basics=['gender','pronouns','age_raw','life_stage','public_identity','body_build','height','weight','facial_features','skin_tone','skin_texture','gaze_features','body_scent','body_temperature','touch_impression','presence_impression','hair_color','hairstyle','eye_color','habitual_attire']
const primary=['core_personality_tags','desire_double_helix','core_contradiction','value_priorities','judgment_method','emotion_pattern','stress_response','refusal_boundaries','voice','voice_pitch','vocal_manner','sentence_length','sentence_structure','silence_conditions','relational_diff','scene_personality_desc','habitual_bearing','diction','speech_rate','pause_pattern','humor','signature_quote']
const extra=['choice_cost','likes_with_reasons','dislikes_with_reasons','cultural_background','languages','livelihood','interests','skilled_abilities','workflow']
const row=(label,value)=>value?label+'　'+value:''
const tones=['工业港口的日常与悬疑','乡土怪谈与人情往来','远航途中相互照应','校园日常与重复的时间']
import {sharedNote} from './pixel-core.mjs'
export function scenePacket(s,team=[],scope='near',facts={}){
 const cfg=s.rules.systems,scene=cfg?.scene||{},opportunities=[]
 if(s.flow){
  const ctx=contextFor(s,playProfile(s,facts))
  for(const [key,a] of rowsInOrder(cfg,s.flow,'actions'))if(!Object.hasOwn(hooks,key)&&a.when&&!inspectAction(key,a,ctx)){
   opportunities.push(clean(a.title))
  }
 }
 const book=referenceBook(),add=book.define,d=dossier(s.p),w=worlds[s.p.world]
 const full=s.life.view==='numbers',words=s.life.view==='words',show=full||words
 const hero=s.map?.hero,where=s.locale?.landmark||houseLabels[s.p.world],near=p=>scope==='all'||dist(hero,p)<=3
 const desc=(t,allowed)=>fields(s,t).filter(x=>x.public&&allowed(x)).map(x=>clean(x.description))
 const person=(j,p)=>{
  const seen=s.map?.actors[j]
  const visible=k=>!seen?.hidden?.[k]
  const blocked=Object.entries({hair_color:'hair',hairstyle:'cut',eye_color:'eye',habitual_attire:'dress'}).filter(([,k])=>!visible(k)).map(([k])=>k)
  if(!visible('coat'))blocked.push('habitual_attire')
  const face=join([publicDetails(p,basics,blocked),seen&&!blocked.length&&visible('ornament')&&p?.visible?.includes('ornament')?clean(sharedNote(p.pixel)):''])
  const anchor=publicDetails(p,['current_stage_anchor','long_term_goals','short_term_plans'])
  const disposition=seen&&visible('trait')?desc(['person',j],x=>x.key==='trait')[0]:''
  return {face,anchor,style:join([disposition,publicDetails(p,primary)]),past:publicDetails(p,extra),routine:publicDetails(p,['routine'])}
 }
 const me=person(0,team[0]),p=s.life
 const traveler=add('Ch','hero',s.core.name,[row('基本',join([me.face,d.role,d.duty]))])
 const street=add('Pl','street',where)
 const companion=add('Ch','companion',d.person,['开场故交，是否在场以舞台为准'])
 const memory=add('Ev','past','旧识',[traveler+' 与 '+companion+' · '+clean(d.bond)])
 const trade=add('It','profession',d.item,['职业随身物'])
 const state=[],{rank,power,hp}=attributes(s),bag=[],skills=[],gear=[]
 if(full)state.push('等级 '+rank+' · 经验 '+p.xp+' · 力量 '+power+' · 生命上限 '+hp+' · 声望 '+p.rep,
  '个人状态　饱腹 '+p.food+'/100，心情 '+p.mood+'/100'+(s.flow&&Object.values(s.rules.systems.slots).some(x=>x.bind==='energy')?'':'，精力 '+p.energy+'/100'))
 if(words)state.push(lifeInfo(s).split(' · ').slice(1).join(' · ').split('，').slice(0,3).join('，'))
 const owned=new Set()
 if(s.flow&&show){
  const ctx=contextFor(s)
  for(const [group,title] of Object.entries(groups)){
   const slots=[]
   for(const [key,v] of Object.entries(ctx.slots))if(v.group===group){
    const n=ctx.slot[key]
    if(v.bind)owned.add(v.bind)
    const level=n===0?'耗尽':n===v.max?'充足':v.bind==='money'?'还有结余':n*4<=v.max?'所剩不多':'尚有余量'
    if(words&&v.bind==='energy')continue
    slots.push(v.title+(full?' '+n+(v.bind==='money'?'':'/'+v.max):level))
   }
   if(slots.length)state.push(title+'资源　'+join(slots))
  }
 }
 if(show){
  for(const [k,n] of ordered(p.inventory,goods))if(n&&goods[k]&&!owned.has(k)){
   const [title,,detail]=goods[k]
   const it=add('It','good/'+k,title,[full?detail:({bread:'食用可充饥',tea:'提神',ore:'锻剑材料'})[k]])
   bag.push(it+(full?' × '+n:''))
  }
  for(const item of loadoutItems(s))if(item.n){
   const it=add('It',item.id,item.title,[full?item.desc||'':''])
   if(item.on)gear.push(item.slotTitle+' '+it+(full&&item.daily?'（'+item.left+'/'+item.daily+'）':''))
   if(item.spare)bag.push(it+(full?' × '+item.spare:''))
  }
  if(!owned.has('money'))bag.push(s.rules.economy.currency+(full?' '+s.coins:s.coins?'尚有结余':'用尽'))
  for(const [k,n] of ordered(s.skills,lessons))if(n&&lessons[k]){
   skills.push(add('Sk',k,lessons[k].title,[lessons[k].gain])+(full?' 熟练度 '+n+'/5':''))
  }
 }
 add('Ch','hero',s.core.name,[...state,row('装备',join(gear)),row('已学',join(skills)),row('持有',join([trade,...bag])),
  row('性情与声口',me.style),row('日常',me.routine),'与 '+companion+' 的共同经历见 '+memory,row('补充',me.past)])
 add('Ch','companion',d.person,['与 '+traveler+' 的共同经历见 '+memory])
 const actors=[traveler],nearby=[],buildings=new Map(),scenery=new Map()
 if(hero){
  for(const [i,t] of s.rooms.entries())if(t&&(foot(t).some(near)||near(door(t)))){
   const info=desc(['room',i],x=>!['amount','base','adjacent'].includes(x.key)&&(ready(t)||x.key!=='effect'))
   const id=add('Pl','site/'+t.id,spec(s,t).title,[street+' '+at(t.pos)+' · '+join(info)])
   buildings.set(i,id);nearby.push(id)
   const inside=t.items.map((k,j)=>k&&near(foot(t)[j])?add('It','fixture/'+t.id+'/'+j,fixtures[k][0],desc(['inside',i,j],x=>t.access||x.key!=='use').slice(0,full?2:1)):'')
   add('Pl','site/'+t.id,'',[row('室内',join(inside))])
  }
  for(const [j,pos] of peopleAt(s).entries())if(j&&pos&&near(pos)){
   const u=s.town.people[j-1],q=person(j,team[j])
   actors.push(add('Ch','resident/'+j,u.name,[row('基本',q.face),'位置　'+(buildings.get(u.at)||street)+' '+at(pos),
    row('性情与声口',q.style),row('眼下',clean(u.now)),row('个人计划',q.anchor),row('日常',q.routine),row('补充',q.past)]))
  }
  for(const [k,t] of Object.entries(s.map.tiles).sort((a,b)=>a[1].id-b[1].id)){
   const pos=k.split(',').map(Number)
   if(!near(pos)||t.kind==='road'||!streets[t.kind])continue
   const detail=desc(['prop',k],()=>true)
   if(!detail.length)continue
   const title=streets[t.kind][0],line=join(detail),key=t.kind+'/'+line
   const prior=scenery.get(key)
   // Same appearance, distinct objects. Never conflate two identities by name.
   const id=add('It','tile/'+t.id,prior?title+'（外观同 '+prior+'）':title,[street+' '+at(pos)+(prior?'':' · '+line)])
   if(!prior)scenery.set(key,id)
   nearby.push(id)
  }
 }
 const [request,goal,n,target]=task(s)
 const settled=s.flow?.log.filter(e=>e.notes.length).slice(0,2).reverse().map(e=>e.notes.map(clean).join(' '))||[]
 const world=['【W01】'+clean(s.locale?.city||d.world),'基调　'+(scene.tone||catalog[w.type]+' · '+tones[s.p.world]),
  '规则　'+(scene.rule||d.rule),'时间锚　'+(scene.anchor||d.clock),show?'通行货币　'+s.rules.economy.currency:'',
  '结算　下文只列已发生的变化。未结算的行动留给玩家，人物仍按各自的见闻说话。']
 const stage=['【Sc01】@W01 · '+calendar(s),'地点　'+street+(hero?' '+at(hero)+' · '+tileTitle(s,hero):''),
  row('环境',scene.setting),'主控　'+traveler,row('同场',join(actors.slice(1))),row('周边',join(nearby)),row('本班见闻',clean(s.customer))]
 const story=['【本轮】','开场目标　'+(scene.goal||d.goal),row('个人心愿',clean(s.core.wish)),
  '当前委托　'+request+' · '+goal+(full?'（'+n+'/'+target+'）':'')+(n>=target?'，已达成，待领取':''),
  s.quest?'待决定　是否学习「'+lessons[s.quest].title+'」':'',
  row('近期已结算',settled.join(' ')),row('现在可以尝试',join(opportunities.slice(0,3))),s.found?'已查证　'+clean(w.find):s.checked?'查证结果　'+clean(w.cost):'']
 return [world.filter(Boolean).join('\n'),stage.filter(Boolean).join('\n'),book.render(),story.filter(Boolean).join('\n')].join('\n\n')
}

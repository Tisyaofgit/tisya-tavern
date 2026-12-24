import {Timeline,precedence} from '../timeline.mjs'
import {PERSONA_GROUPS,reducePersona} from '../persona.mjs'
import {selectCandidates} from '../condition-engine.mjs'
import {autonomousSkills,beginSkill,finishSkill} from '../actor-registry.mjs'
import {actorFacts,minutesAt,residentId} from './actor-world.mjs'
import {ready} from './grid.mjs'

export const drives=PERSONA_GROUPS.desires
const sides=['light','shadow']
const source=(i,j)=>'desires.'+drives[i]+'.'+sides[j]
const cap=n=>Math.max(0,Math.min(100,n))
// Each motive has two different ways of meeting it. A missed opportunity
// stays pending, even when a more pressing matter took the whole shift.
const aims=[
 [['hall','核对回程时刻','把末班船的时刻誊到袖口'],['shop','检查门闩','逐个试过窗扣才肯坐下']],
 [['tea','喝一碗热汤','给汤吹了半天凉，连碗底的葱也吃净了'],['hall','寻找清静','搬了把椅子，独自坐到听不见钟声的角落']],
 [['friend','找人同坐','把自己的长凳分出去一半'],['friend','留住同伴','将散场的票根折成两只小船，借口等另一只靠岸']],
 [['hall','教人认钟','替新来的人画了张看钟的图'],['shop','证明自己','把别人退回的表拆开，又装好，摆在柜台最亮的地方']],
 [['shop','比试手艺','和墙上的秒针赛了一回装簧'],['hall','追回上次的输局','把上次答错的那张纸翻出来重算了一遍']],
 [['shop','学修怀表','捡起废簧，跟着师傅学了一遍收尾'],['hall','弄清旧账','翻到一册旧簿子，把前后两页对着光看']]
]
const value=(i,j)=>aims[i][j]
const current=(u,i,j)=>u.mind.values[source(i,j)]
export function awaken(u){
 const values={},rates={}
 for(let i=0;i<drives.length;i++)for(let j=0;j<2;j++){
  const k=source(i,j)
  const trait=[50,35,u.social,40,42,u.curiosity][i]
  values[k]=j?14+Math.round((100-trait)/5):22+Math.round(trait*.40)
  rates[k]=j ? .12 : (i===5||i===2 ? .18+trait/420 : .24)
 }
 u.mind=reducePersona(undefined,{kind:'configure',id:'open',values,rates})
 u.vigor=90;u.links=[0,0,0];u.diary=[]
}
function record(u,event){
 const m=reducePersona(u.mind,event)
 m.events=m.events.slice(-32)
 m.plans=m.plans.filter(p=>p.status==='pending')
 u.mind=m
}
export function setDrive(s,[actor,i,j,n]){
 if(!s.town.agency||![actor,i,j,n].every(Number.isInteger)||!drives[i]||!sides[j]||!s.town.people[actor]||n<0||n>100)throw Error('请选择居民、欲望和 0 到 100 的强度')
 const u=s.town.people[actor],k=source(i,j)
 record(u,{kind:'configure',id:'tune:'+s.rev+':'+k,values:{[k]:n}})
 if(n<=u.mind.release)u.mind.plans=u.mind.plans.filter(p=>p.source!==k)
}
export function switchAgency(s,enabled){
 if(typeof enabled!=='boolean')throw Error('请选择是否启用居民行动')
 if(enabled)for(const person of s.town.people)if(!person.mind)awaken(person)
 s.town.agency=enabled
}
export function elapse(s,minutes,step=''){
 if(!s.town.agency||!minutes)return
 for(const [i,u] of s.town.people.entries()){
  if(i===2&&s.town.passage?.choice==='sail')continue
  record(u,{kind:'tick',hours:minutes/60,id:'time:'+s.rev+step})
 }
}
function motives(u){
 const choices=drives.flatMap((name,i)=>sides.map((_,j)=>{
  const k=source(i,j),[site,goal,text]=value(i,j)
  return {site,goal,text,key:k,score:current(u,i,j),pending:u.mind.plans.find(p=>p.source===k),label:name+(j?' · 影':'')}
 }))
 return selectCandidates(choices.map(v=>({...v,priority:v.score})),{},v=>!!v.pending)
}
export function intention(u){
 const m=motives(u)[0]
 return m?m.label+' '+Math.round(m.score)+' · 想'+m.goal:'按原来的日程走'
}
export function seek(s,u,places,minutes=0,profile={}){
 const wants=motives(u),a=s.rules.systems?.actors
 const locate=t=>s.rooms.findIndex((r,i)=>ready(r)&&places[i].length<2&&(!t.fixture||r.items.includes(t.fixture))&&
  (t.site==='friend'?places[i].length>0:r.type===t.site))
 const actor=residentId(s.town.people.indexOf(u))
 const facts=a?actorFacts(s,actor,minutesAt(s),profile):{}
 // An explicit registered route replaces its generic errand. Missing tools,
 // insufficient time or an exhausted actor leave that particular plan pending.
 const routes=new Set(),choices=[]
 if(a){
  for(const d of Object.values(a.skills))if(d.auto?.drive)routes.add('desires.'+d.auto.drive)
  choices.push(...autonomousSkills(a,facts,wants,locate,s.flow.time?minutes:null,n=>actorFacts(s,actor,minutesAt(s)+n,profile)))
 }
 for(const m of wants){
  if(routes.has(m.key))continue
  const index=locate(m)
  if(index>=0)choices.push({...m,index,priority:m.score})
 }
 const chosen=selectCandidates(choices,facts)[0]
 return chosen?{...chosen,profile}:null
}
function commitGoal(s,i,goal,from,end){
 const u=s.town.people[i],token=s.rev+':'+end
 if(goal.skill){
  const id=residentId(i),start=from+goal.delay,defs=s.rules.systems.actors
  const begun=beginSkill(defs,s.actors[id],goal.skill,start,actorFacts(s,id,start,goal.profile),'resident')
  s.actors[id]=finishSkill(defs,begun,goal.skill,end)
 }
 if(goal.pending){
  record(u,{kind:'resolve',id:'done:'+token,itemId:goal.pending.id,status:'completed'})
  record(u,{kind:'delta',id:'relief:'+token,deltas:{[goal.key]:-(goal.relief??55)}})
 }
 u.now=goal.text
 u.why=goal.label+' · '+goal.goal+'，已达成'
}
export function settleResidents(s,decisions,minutes){
 if(!s.town.agency)return
 const a=s.town,changed=[]
 for(const [i,u] of a.people.entries()){
  if(i===2&&a.passage?.choice==='sail')continue
  const partners=a.people.map((v,j)=>u.at>=0&&i!==j&&u.at===v.at?j:-1).filter(j=>j>=0)
  if(u.at>=0)u.vigor=cap(u.vigor-(s.rooms[u.at].type==='tea'?3:12))
  else u.vigor=cap(u.vigor+(u.now==='在家休息'?58:10))
  for(const j of partners)u.links[j]++
  const planned=decisions[i]
  const goal=planned&&u.at===planned.index&&(planned.site!=='friend'||partners.length)?planned:null
  if(goal){
   const now=s.flow?minutesAt(s):s.life.days*1440
   commitGoal(s,i,goal,now,now+minutes)
   const target=partners[0]
   if(goal.site==='friend'){
    u.links[target]++
    a.people[target].links[i]++
   }else if(goal.site==='tea')u.vigor=cap(u.vigor+18)
   else u.learn++
   changed.push(i)
  }
  u.diary=[{shift:s.shifts,place:u.at>=0?s.rooms[u.at].type:null,action:u.now,partners,fulfilled:goal?.key||null,skill:goal?.skill||null},...u.diary.slice(0,4)]
 }
 a.focus=changed.slice(0,2)
}
export function residentPanel(u,i,E,btn){
 const fields=drives.map((name,k)=>'<div class="drive-row"><b>'+name+'</b>'+sides.map((_,j)=>{
  const n=Math.round(current(u,k,j))
  return '<label>'+value(k,j)[1]+'<input data-drive="'+[i,k,j].join(':')+'" aria-label="'+name+(j?'影端':'光端')+'" type="number" min="0" max="100" value="'+n+'"></label>'
 }).join('')+'</div>').join('')
 return '<p>'+E(intention(u))+'　·　体力 '+u.vigor+'</p><details class="drive-editor"><summary>六欲与行动记录</summary><small>左为光端，右为影端。达到 '+u.mind.threshold+' 加入计划，回落至 '+u.mind.release+' 可再次触发。未能成行的计划保留到下一班。修改强度后点采用。</small>'+fields+btn('drive:'+i,'采用强度','mini')+u.diary.map(v=>'<p>'+(v.atMinute!=null?'第 '+(1+Math.floor(v.atMinute/1440))+' 天 '+Math.floor(v.atMinute%1440/60)+' 时':'第 '+v.shift+' 班')+'　'+E(v.action)+'</p>').join('')+'</details>'
}

// Free time shares the world clock, never generates a second business shift.
// Each checkpoint can settle one registered activity per resident. A room
// under construction must also have been reachable before this player action.
export function freeTime(s,prev,elapsed,profiles){
 const a=s.rules.systems?.actors,period=a?.interval,t=s.town
 if(!t.agency||t.free===false||!period||!s.flow.time)return elapse(s,elapsed)
 const end=minutesAt(s),from=end-elapsed,q=new Timeline(from)
 const first=(Math.floor(from/period)+1)*period
 for(let at=first;at<=end;at+=period)q.schedule({key:String(at),at})
 q.run(end,({at})=>{
  const seats=s.rooms.map((_,index)=>t.people.filter(u=>u.at===index).length)
  const candidates=[]
  for(const [i,u] of t.people.entries()){
   if(i===2&&t.passage?.choice==='sail'||u.hunger>=4)continue
   if(u.vigor<12){u.vigor=cap(u.vigor+12);continue}
   const locate=d=>s.rooms.findIndex((r,j)=>{
    const old=prev.rooms[j]
    return ready(r)&&ready(old)&&r.type===d.site&&old.type===d.site&&
     (!d.fixture||r.items.includes(d.fixture)&&old.items.includes(d.fixture))&&(u.at===j||seats[j]<2)
   })
   const profile=profiles?.(i)
   const facts=actorFacts(s,residentId(i),at,profile)
   for(const plan of autonomousSkills(a,facts,motives(u),locate,period)){
    if(!plan.delay)candidates.push({...plan,i,profile})
   }
  }
  const moved=new Set()
  for(const goal of candidates.sort(precedence)){
   const {i,index}=goal,u=t.people[i]
   if(moved.has(i)||u.at!==index&&seats[index]>=2)continue
   commitGoal(s,i,goal,at,at)
   if(u.at>=0)seats[u.at]--
   seats[index]++
   u.at=index;u.onQuay=false;u.vigor=cap(u.vigor-4)
   u.diary=[{atMinute:at,shift:s.shifts,place:goal.site,action:u.now,partners:[],fulfilled:goal.key||null,skill:goal.skill},...u.diary.slice(0,4)]
   moved.add(i)
  }
  if(moved.size)s.seen=s.rooms.map((_,j)=>t.people.filter(u=>u.at===j).map(u=>u.name).join('、'))
 },(start,at)=>elapse(s,at-start,':'+at))
}

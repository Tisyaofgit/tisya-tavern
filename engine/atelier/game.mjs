import {changeGear} from '../equipment.mjs'
import {changeActor} from '../actor-registry.mjs'
import {minutesAt,roster} from './actor-world.mjs'
import {createRoster,tidyActors,enableRoster,appendActors} from './actor-world.mjs'
import {duelTurn} from './duel.mjs'
export {forecast} from './duel.mjs'
import {settleBalances,changes} from '../settlement.mjs'
import {setDrive,switchAgency,elapse,freeTime} from './agency.mjs'
import {hookFor,register,execute,gate,harborRules} from './harbor.mjs'
import {startFlow} from '../world-mechanics.mjs'
import {defaultLife,lifeAction,reward,attributes} from './traveler.mjs'
import {gridOps,mapAction,checkLot,link,initRoom,ready,neighbors} from './grid.mjs'
import {validate,catalogRules,initialTrack,unlock,arrival,claim} from './rules.mjs'
import {town,live,enact,order,crossing} from './town.mjs'
import {roll} from '../random.mjs'
import {worlds,houseLabels,fields,modes,people,links,plots,dossier,skill,defaults} from './worlds.mjs'
import {catalog} from './catalog.mjs'
export {catalog,worlds,houseLabels,fields,modes,people,links,plots,dossier,skill,defaults}
const need=(v,t)=>{if(!v)throw Error(t)}
const cp=structuredClone
export const options=(k,p)=>({world:worlds.map((_,i)=>i),job:Object.keys(worlds[p.world]?.jobs??{}),relation:Object.keys(links),plot:Object.keys(plots),persona:Object.keys(people)})[k]
export const key=(k,v)=>k==='world'?worlds[v].type:(k==='job'?'identity':k)+'.'+v
export const label=(k,v,p)=>k==='world'?worlds[v].title:k==='job'?worlds[p.world].jobs[v][0]:catalog[key(k,v)]
export function tagset(p,mode){return [...fields.map(k=>key(k,p[k])),...(mode?['genre.'+(mode===1?'quick_transmigration':'infinite_flow')]:['genre.management'])]}
export function valid(p){return p&&Number.isInteger(p.world)&&worlds[p.world]&&fields.every(k=>options(k,p).includes(p[k])&&catalog[key(k,p[k])])}
const choose=a=>{need(a.length,'锁定项之间没有兼容组合');return a[crypto.getRandomValues(new Uint32Array(1))[0]%a.length]}
export function draw(p,locks={},only='',exclude=-1){
 let q={...p}
 if((only===''||only==='world')&&!locks.world){
  const opts=options('world',q).filter(i=>i!==exclude&&(!locks.job||Object.hasOwn(worlds[i].jobs,p.job)))
  const alt=opts.filter(i=>i!==q.world)
  if(!alt.length&&only==='world')throw Error('该身份没有其他合适世界，请先解锁身份')
  q.world=choose(alt.length?alt:opts)
 }
 for(const k of fields.slice(1)){
  if(locks[k])continue
  const a=options(k,q)
  if(!only||only===k||!a.includes(q[k]))q[k]=choose(a.filter(t=>t!==p[k]))
 }
 need(valid(q),'组合无效');return q
}
export function generator(){
 const z=Array.from(crypto.getRandomValues(new Uint32Array(624)));z.push(624)
 return {rng_state:[3,z,null]}
}
function fill(pool){pool.tickets=Array.from({length:10},()=>[roll(pool.rng,100),roll(pool.rng,10)-1,roll(pool.rng,10)-1]);pool.next=0}
export function newPool(rng=generator()){let r={rng:cp(rng),tickets:[],next:0,count:0};fill(r);return r}
export function check(ticket,value,diff=1,mod=0){
 need(Number.isInteger(value)&&value>=1&&value<=100&&[1,2,5].includes(diff)&&Number.isInteger(mod)&&Math.abs(mod)<=2,'判定参数不正确')
 const scores=[ticket[0],...ticket.slice(1,1+Math.abs(mod)).map(n=>10*n+ticket[0]%10||100)]
 const n=mod>0?Math.min(...scores):Math.max(...scores),target=Math.floor(value/diff)
 return {scores,n,value,diff,mod,target,ok:n<=target,level:n>value?'失败':n<=Math.floor(value/5)?'极难成功':n<=Math.floor(value/2)?'困难成功':'普通成功'}
}
export function spend(pool,value,diff,mod){
 const v=check(pool.tickets[pool.next],value,diff,mod)
 v.no=++pool.count
 if(++pool.next===10)fill(pool)
 return v
}
import {fixtures} from './actor-world.mjs'
export {fixtures}
import {lessons} from './traveler.mjs'
export {lessons}
export function combo(x){
 if(!x)return ''
 const spec=({hall:['bell','bench','beat'],shop:['desk','lamp','break'],tea:['oven','bench','meal']})[x.type]
 return spec&&x.items.includes(spec[0])&&x.items.includes(spec[1])?spec[2]:''
}
export const eventDeck=['街边有人拿你的小名叫卖一种甜食。','小孩用半粒糖来换旁听的座位。','一把湿伞留在门后，伞骨缠了一截红毛线。','有人交来一张写满错字的寻人启事。','长街熄灯，窗台上却亮起一排萤火。','走廊里传来不合拍的脚步。']
export function open(p,core,mode,keep=null,random={},rules=catalogRules){
 rules=validate(rules)
 need(valid(p)&&modes[mode]&&core.name.trim()&&core.name.length<=24,'请先补全旅人名字和身份')
 let x=dossier(p)
 const skills=mode===2&&keep?{...keep.skills}:{beat:0,break:0}
 return {...createRoster(rules),...(rules.systems?{flow:startFlow(rules.systems,random.flow||generator())}:{}),life:defaultLife(),town:town(rules),rules,track:initialTrack(),eventRng:random.event?cp(random.event):generator(),p:cp(p),core:cp(core),mode,rev:0,visit:(keep?.visit||0)+1,history:keep?[...keep.history,{title:dossier(keep.p).world,role:dossier(keep.p).role,memo:keep.memo||'未留寄语',done:!!keep.found}]:[],memo:'',pool:newPool(random.dice),visitors:random.visitors?cp(random.visitors):generator(),bag:[],rooms:[{type:'hall',level:1,items:['bench','']},{type:'shop',level:1,items:['desk','']},null],shifts:0,coins:110,bond:0,skills,meal:false,quest:null,found:false,checks:[],pending:null,battle:null,won:false,customer:'',last:'添一只旧铜铃，下一班就有人来教你听拍。',seen:[],notes:[x.intro],lessonCount:0}
}
const log=(s,t)=>{s.last=t;s.notes.push(t)}
export function playProfile(s,facts={}){
 return {tags:{...Object.fromEntries(tagset(s.p,s.mode).filter(k=>!k.startsWith('persona.')||!s.map?.actors?.[0]?.hidden?.trait).map(k=>[k,1])),...facts.tags},poles:facts.poles||{}}
}
export function advance(prev,action,id,expected=prev.rev,facts={}){
 need(expected===prev.rev,'这个选择已经结算')
 const s=cp(prev),b=s.battle,w=worlds[s.p.world],x=dossier(s.p)
 const spendCoin=n=>{need(s.coins>=n,'余额不足，先开一班课');s.coins=settleBalances({coins:s.coins},{coins:Number.MAX_SAFE_INTEGER},changes({cost:{coins:n}})).values.coins}
 const fight=b?.status==='fighting'
 if(fight)need(action==='move','请先完成对练或退出')
 if(s.pending)need(action==='resolve'||action==='cancel','这次检定还在等待确认')
 const key=hookFor(action,id),profile=playProfile(s,facts)
 gate(s,key,profile)
 if(action==='roster'){
  enableRoster(s)
 }else if(action==='appendActors'){
  const next=appendActors(s,id)
  s.rules.systems.actors=next.definitions
  s.actors=next.actors
 }else if(action==='gear'){
  const [who,op,piece]=id
  need(s.actors&&roster.includes(who)&&(op!=='use'||who==='player'),'只可手动发动主控的装备')
  s.actors[who]=changeGear(s.rules.systems.actors,s.actors[who],minutesAt(s),op,piece,changeActor)
 }else if(action==='ability'){
  need(s.actors&&typeof id==='string'&&Object.hasOwn(s.rules.systems.actors.skills,id),'未登记技能')
  const result=execute(s,'skill:'+id,profile)
  log(s,'使用「'+result.title+'」。')
 }else if(action==='agency'){
  switchAgency(s,id)
 }else if(action==='free'){
  need(s.town.agency&&s.rules.systems?.actors?.interval&&typeof id==='boolean','请先开启自主行动并登记活动间隔')
  s.town.free=id
 }else if(action==='drive'){
  need(Array.isArray(id)&&id.length>=1&&id.length<=12,'请先选择欲望槽')
  for(const edit of id)setDrive(s,edit)
 }else if(action==='activate'){
  need(!s.rules.systems&&!s.flow,'本局已注册资源')
  register(s,id??harborRules,generator())
 }else if(action==='clock'){
  need(s.flow&&typeof id==='boolean','请先注册世界行动')
  s.flow.time=id
 }else if(action==='wait'){
  execute(s,'wait',profile,false,prev)
 }else if(action==='event'){
  execute(s,id,profile,true)
 }else if(action==='life'){lifeAction(s,id)}else if(gridOps.includes(action)){
  need(s.map,'未载入街区')
  mapAction(s,action,id)
 }else if(action==='build'){
  const [i,k,pos,dir]=id
  if(s.map)checkLot(s,pos,dir)
  need(Number.isInteger(i)&&i>=0&&i<(s.map?16:3)&&!s.rooms[i]&&Object.hasOwn(s.rules.sites,k),'须选空地和房型')
  need(!k.startsWith('x_')||s.track.earned[k],'这处铺面还未解锁')
  spendCoin(s.rules.sites[k].cost);s.rooms[i]={type:k,level:1,items:['','']};if(s.map){s.rooms[i]=initRoom(s.rooms[i],pos,dir,++s.map.counter);link(s)}log(s,'新开了'+s.rules.sites[k].title+'，还得添置家具。')
 }else if(action==='clear'){
  need(!s.map&&s.rooms[2]&&!s.quest,'请先处理待选课程或选中第三铺')
  s.rooms[2]=null;s.seen[2]='';s.town.service=s.rooms.filter(t=>t?.items.some(Boolean)).length
  for(const u of s.town.people)if(u.at===2){u.at=-1;u.now='搬去街口等候';u.why='原铺面已腾空'}
  log(s,'腾出了第三块地。旧家具随铺面移走，不返还费用。')
 }else if(action==='put'){
  const [i,j,k]=id,t=s.rooms[i];need(t&&Number.isInteger(j)&&j>=0&&j<t.items.length&&(!s.map||!t.items[j])&&Object.hasOwn(fixtures,k)&&!t.items.includes(k),'该房间已有这件家具或位置不对')
  if(k==='light')need(s.track.earned.street,'先取得街巷成就')
  if(k==='song')need(s.track.ship&&!s.rooms.some(r=>r?.items.includes(k)),'留声机还未到港或已放置')
  spendCoin(fixtures[k][1]);t.items[j]=k;if(s.map)link(s)
  log(s,s.rules.sites[t.type].title+'添了'+fixtures[k][0]+'。'+(combo(t)?'下一班能开「'+lessons[combo(t)].title+'」。':''))
 }else if(action==='up'){
  const t=s.rooms[id];need(t&&t.level<3,'已经满级');spendCoin(s.rules.sites[t.type].cost*t.level);t.level++;log(s,s.rules.sites[t.type].title+'扩建了，下一班能多收学费。')
 }else if(action==='shift'){
  need(!s.quest,'先决定上一班留下的事')
  s.shifts++;if(!s.bag.length)s.bag=eventDeck.map((_,i)=>i)
  s.customer=eventDeck[s.bag.splice(roll(s.visitors,s.bag.length)-1,1)[0]]
  let gain=0,near=0,news=[],candidates=[]
  s.rooms.forEach((t,i)=>{
    if(!ready(t))return
    const k=combo(t),other=s.rooms[i-1]
    const rule={...s.rules.sites[t.type],...t.custom}
    let n=t.level*rule.base+Number(t.items.includes('light'))*6+t.items.filter(Boolean).length*2
    if(s.map){const pairs=neighbors(s,i).filter(j=>j<i).length;n+=pairs*3;near+=pairs}
    else if(other&&other.items.some(Boolean)&&other.type!==t.type){n+=3;near++}
    if(k==='meal'){n+=10;s.meal=true;news.push('夜宵摊开了张')}
    if(k==='beat'||k==='break'){candidates.push(k);s.bond++;news.push(w.who+'来'+s.rules.sites[t.type].title+'搭手')}
    gain+=n
  })
  s.coins+=gain
  candidates=candidates.filter(k=>s.skills[k]<5)
  s.quest=candidates.find(k=>!s.skills[k])||candidates[(s.shifts-1)%Math.max(1,candidates.length)]||null

  const shiftMinutes=s.flow?(s.flow.time?s.rules.systems.actions.shift?.minutes||0:0):1440
  elapse(s,shiftMinutes)
  live(s,shiftMinutes,facts.resident)
  s.rooms.forEach((r,i)=>{
    if(!r||!s.town.people.some(u=>u.at===i))return
    const {amount,effect}={...s.rules.sites[r.type],...r.custom}
    if(effect==='income'){s.coins+=amount;gain+=amount}
    if(effect==='bond')s.bond+=amount
    if(effect==='fund')s.town.budget+=amount
  })
  if(s.town.trade>=4&&s.town.people[0].at>=0){s.coins+=6;gain+=6;news.push(s.town.people[0].name+'带徒开课，增收 6')}
  const arrivalText=arrival(s)
  if(arrivalText)news.push(arrivalText)
  const decision=crossing(s)
  if(decision)news.push(decision)
  log(s,'开班收入 '+(gain+(s.town.law==='ship'&&s.rooms.some(a=>a?.type==='shop'&&ready(a))?4:0))+' '+s.rules.economy.currency+(near?'，含邻铺加成 '+near*3:'')+'。'+(news.length?news.join('。')+'。':'')+s.customer)
 }else if(action==='claim'){log(s,claim(s,id))
 }else if(action==='order'){log(s,order(s))
 }else if(action==='law'){log(s,enact(s,id))
 }else if(action==='learn'||action==='pass'){
  const k=s.quest;need(k,'没有待选的课')
  if(action==='learn'){
   const was=s.skills[k];s.skills[k]=Math.min(5,was+1);s.lessonCount++
   log(s,was?'跟'+w.who+'再练了一遍「'+lessons[k].title+'」。':'和'+w.who+'学会「'+lessons[k].title+'」。')
  }else log(s,'这回只在旁边听，没有学新招。')
  s.quest=null
 }else if(action==='duel'){
  need(!s.quest,'先决定这节课要不要学');need(!s.won,'本次守门人已经认输')
  s.battle={hp:attributes(s).hp+(s.meal?2:0),enemy:18,status:'fighting',round:1,stam:4,soft:0,guard:false,last:'木偶摘下帽子，往空位鞠了一躬。'};s.meal=false
 }else if(action==='move'){
  need(fight,'已退场')
  duelTurn(s,id,need,log)
 }else if(action==='propose'){
  const [kind,diff,mod]=id
  need(['clue','training'].includes(kind)&&[1,2,5].includes(diff)&&[-2,-1,0,1,2].includes(mod),'检定条件无效')
  if(kind==='clue')need(!s.checked,'同一条证据只能检定一次')
  s.pending={kind,diff,mod,skill:Math.min(95,skill[s.p.job]+(s.won?5:0)),title:kind==='clue'?w.risk:'沙盘练习 · 在杂音里辨出铃声'}
 }else if(action==='cancel'){
  need(s.pending,'没有待判定事项');s.pending=null
 }else if(action==='resolve'){
  const q=s.pending;need(q,'请先约定检定条件')
  const v=spend(s.pool,q.skill,q.diff,q.mod)
  s.checks.push({...v,title:q.title})
  if(q.kind==='clue'){s.checked=true;s.found=v.ok;log(s,v.ok?w.find:w.cost)}
  s.pending=null
 }else if(action==='memo'){need(typeof id==='string'&&id.length<=100,'寄语限百字');s.memo=id
 }else throw Error('未知操作')
 if(key==='shift')execute(s,key,profile,false,prev)
 reward(s,action,prev)
 if(key!=='shift')execute(s,key,profile,false,prev)
 if(action==='resolve')execute(s,s.checks.at(-1).ok?'success':'failure',profile)
 if(action==='move'&&b.status!=='left')execute(s,'round',{...profile,round:prev.battle.round})
 if(action==='move'&&['won','lost'].includes(b.status))execute(s,b.status==='won'?'win':'lose',profile)
 if(action!=='shift'&&prev.flow&&s.flow){
  const elapsed=(s.life.days-prev.life.days)*1440+s.flow.minute-prev.flow.minute
  if(elapsed>0)freeTime(s,prev,elapsed,facts.resident)
 }
 tidyActors(s);unlock(s);s.rev++;return s
}
export function context(s){
 const d=dossier(s.p),w=worlds[s.p.world]
 return {旅人:s.core.name,称呼:s.core.pronoun,自定:s.core.wish,世界:w.title,本界职业:d.role,身份职责:d.duty,开场地点:w.spot,本界同行:w.who,旧事:d.bond,开场目的:d.goal,行事倾向:d.habit,街坊见闻:s.town.people.filter(u=>u.at>=0).map(u=>u.name+u.now),码头见闻:s.town.passage?.text,已学:Object.keys(s.skills).filter(k=>s.skills[k]).map(k=>lessons[k].title),近况:s.notes.slice(-2)}
}

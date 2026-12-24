import {playerBonus} from './actor-world.mjs'
import {settleBalances,changes,quantity,progression} from '../settlement.mjs'
export const lessons={
 beat:{title:'借拍',need:'讲习室 · 旧铜铃＋双人凳',gain:'预先让开重击，再借力回击。',text:'他把铃锤藏到身后。你们从前玩的规矩是，谁忍不住把最后一下补齐，谁就输了。今晚他等了好久，先笑出了声。'},
 break:{title:'拆簧',need:'修理铺 · 工作台＋鲸油灯',gain:'松开护甲，令后续攻击更痛。',text:'油灯把影子拉长了。对方的手还没碰上发条，你已经看见影子里那根松了的簧。'},
 meal:{title:'夜宵摊',need:'小食堂 · 茶炉＋双人凳',gain:'当班增收，下场对练额外得两点生命。',text:'夜里来吃饭的人不说姓名，只把工牌反扣在碗底。最后一碗留给打烊的人。'}
}
export const goods={
 bread:['热面包',6,'饱腹 +35'],tea:['薄荷茶',8,'精力 +30'],ore:['潮铁',12,'锻造短剑的材料'],
 sword:['潮铁短剑',0,'武器 · 直击 +2','weapon'],coat:['夹棉斗篷',34,'衣装 · 对练生命 +4','armor']
}
const clamp=n=>Math.min(100,Math.max(0,n))
const need=(v,t)=>{if(!v)throw Error(t)}
const cost=(s,k)=>quantity(goods[k][1],{percent:s.rules.economy.price,min:1})
export const defaultLife=()=>({xp:0,rep:0,days:0,food:85,energy:90,mood:68,goal:0,
 inventory:{bread:1,tea:0,ore:1,sword:0,coat:0},gear:{weapon:'',armor:''},view:'off'})
export function attributes(s){
 const base=baseAttributes(s),bonus=playerBonus(s)
 return {rank:base.rank,power:base.power+bonus.power,hp:base.hp+bonus.hp}
}
export function baseAttributes(s){
 const p=s.life,{rank}=progression(p.xp,s.rules.economy.pace)
 return {rank,power:quantity(4,{add:[Math.min(5,rank-1),p.gear.weapon?2:0]}),hp:quantity(12,{add:[Math.min(10,rank-1),p.gear.armor?4:0]})}
}
export function calendar(s){
 const {era,days,months}=s.rules.economy,n=s.life.days,m=Math.floor(n/days)
 return era+' '+(1+Math.floor(m/months))+' 年 '+(m%months+1)+' 月 '+(n%days+1)+' 日'+(s.flow?' '+[Math.floor(s.flow.minute/60),s.flow.minute%60].map(n=>String(n).padStart(2,'0')).join(':'):'')
}
export function task(s){
 const i=s.life.goal
 return [
  ['让街巷亮到收班','开班两次',s.shifts,2],
  ['借火做一把剑','合成潮铁短剑',s.life.inventory.sword,1],
  ['守门人的回礼','赢下一场对练',+s.won,1]
 ][i]||['给夜归人留一盏灯','累计开班',s.shifts,4+(i-3)*3]
}
function gain(s,amount){
 const xp=quantity(amount,{percent:s.rules.economy.growth,min:1})
 s.life.xp=settleBalances({xp:s.life.xp},{xp:Number.MAX_SAFE_INTEGER},changes({gain:{xp}})).values.xp
}
export function reward(s,k,prev){
 const p=s.life
 if(k==='shift'){
  if(!s.flow)p.days++
  p.food=clamp(p.food-12)
  if(!s.flow)p.energy=clamp(p.energy-10)
  p.mood=clamp(p.mood+(p.food<25||p.energy<20?-10:3))
  gain(s,p.food&&p.energy?12:4)
 }
 if(k==='learn')gain(s,8)
 if(k==='order'){gain(s,10);p.rep++}
 if(k==='move'&&s.won&&!prev.won){gain(s,30);p.rep+=3}
}
export function lifeAction(s,id){
 const p=s.life,b=p.inventory,[act,key]=String(id).split(':')
 if(id.startsWith('view-')){
  const v=id.slice(5);need(['off','words','numbers'].includes(v),'请选择显示方式');p.view=v;return
 }
 if(id==='rest'){
  need(p.energy<100||p.mood<100||s.flow&&Object.keys(s.rules.systems.actions.rest?.gain||{}).some(k=>s.flow.slots[k]<s.rules.systems.slots[k].max),'已经休息好了')
  if(!s.flow)p.days++
  if(!s.flow)p.energy=clamp(p.energy+50)
  p.mood=clamp(p.mood+15);p.food=clamp(p.food-8);return
 }
 if(id==='claim-'+p.goal){
  const [,,n,target]=task(s);need(n>=target,'委托条件未满足')
  p.goal++;p.rep+=2;gain(s,18);s.coins+=20;return
 }
 if(id==='craft'){
  need(!b.sword&&b.ore>=2,'需要两块潮铁，短剑限一把')
  Object.assign(b,settleBalances(b,{ore:99,sword:1},changes({cost:{ore:2},gain:{sword:1}})).values)
  gain(s,12);return
 }
 need(Object.hasOwn(goods,key),'未知物品')
 const [,price,,slot]=goods[key]
 if(act==='buy'){
  const n=cost(s,key)
  need(price&&s.coins>=n,'余额不足或不可购买');need(b[key]<(slot?1:99),'背包已满')
  const result=settleBalances({coins:s.coins,[key]:b[key]},{coins:Number.MAX_SAFE_INTEGER,[key]:slot?1:99},
   changes({cost:{coins:n},gain:{[key]:1}}))
  s.coins=result.values.coins;b[key]=result.values[key];return
 }
 need(act==='use'&&b[key]>0,'没有这件物品')
 if(slot){p.gear[slot]=p.gear[slot]===key?'':key;return}
 const field=key==='bread'?'food':'energy'
 need(['bread','tea'].includes(key)&&p[field]<100,'现在用不上')
 const {values}=settleBalances({[field]:p[field],[key]:b[key]},{[field]:100,[key]:99},
  changes({cost:{[key]:1},gain:{[field]:key==='bread'?35:30}}))
 p[field]=values[field];b[key]=values[key]
}
export function lifeInfo(s){
 const p=s.life
 if(p.view==='off')return ''
 const {rank,power,hp}=attributes(s)
 return calendar(s)+' · '+(p.view==='numbers'?
  '等级 '+rank+'，力量 '+power+'，生命上限 '+hp+'，饱腹 '+p.food+'/100，精力 '+p.energy+'/100，心情 '+p.mood+'/100，声望 '+p.rep:
  [p.food<30?'肚子饿得发疼':'还不饿',p.energy<30?'几乎睁不开眼':'脚步还轻快',p.mood<40?'闷闷不乐':'心情还好',p.gear.weapon?'腰侧挂着一柄潮铁短剑':'双手空空',p.gear.armor?'裹着夹棉斗篷':''].filter(Boolean).join('，')+'。')
}
export function travelerPage(s,btn,E,bar){
 const p=s.life,{rank,power,hp}=attributes(s),money=E(s.rules.economy.currency),pace=s.rules.economy.pace
 const [name,goal,n,target]=task(s)
 const doIt=(key,t,off=false)=>btn('life:'+key,t,'mini',off)
 return `<div class="cols"><div class="stack"><article class="tint"><small>${E(calendar(s))}</small>
 <div class="row"><h2>${E(s.core.name)}</h2><b>Lv. ${rank}</b></div>
 <p>${E(s.core.wish)}</p><div>${btn('register','登记新主控','mini')} <small>先核对公开字段</small></div><small>经验 ${p.xp%pace} / ${pace}　·　声望 ${p.rep}</small>${bar(p.xp%pace,pace)}
 <div class="row"><b>力量 ${power}　生命 ${hp}</b>${doIt('rest',s.flow?'休息':'休息一天')}</div>
 ${[['饱腹',p.food],['精力',p.energy],['心情',p.mood]].map(([t,v])=>'<small>'+t+'　'+v+' / 100</small>'+bar(v,100)).join('')}
 <small>${s.flow?(s.flow.time?'耗时依世界规则结算。':'行动计时已暂停。'):'每次开班推进一天。'}饱腹或精力耗尽时，开班所得经验减少。</small>
 <h3>战技</h3><p>借拍 ${s.skills.beat||'未学'}　·　拆簧 ${s.skills.break||'未学'}</p>
 <small>在讲习室装上旧铜铃，开班后选择学招。</small>
 <label>状态资料预览<select data-id="projection">${['off','words','numbers'].map((v,i)=>'<option value="'+v+'" '+(v===p.view?'selected':'')+'>'+['关闭','纯叙事','数值'][i]+'</option>').join('')}</select></label>
 <small>只影响「AI 资料」预览，不自动发送。</small></article>
 <article><h3>委托 · ${name}</h3><p>${goal}　${n} / ${target}</p>${doIt('claim-'+p.goal,'领 20 '+money+' · 声望 +2',n<target)}</article></div>
 <div class="stack"><article><h3>随身行囊</h3>
 <p>武器 · ${goods[p.gear.weapon]?.[0]||'空'}　衣装 · ${goods[p.gear.armor]?.[0]||'空'}</p>
 ${Object.entries(goods).filter(([k])=>p.inventory[k]).map(([k,[t,,desc,slot]])=>'<div class="row"><div>'+t+' × '+p.inventory[k]+'<br><small>'+desc+'</small></div>'+(k==='ore'?'':doIt('use:'+k,slot?p.gear[slot]?'卸下':'装备':'使用'))+'</div>').join('')}
 ${doIt('craft','潮铁 × 2　→　锻造短剑',!!p.inventory.sword||p.inventory.ore<2)}</article>
 <article><h3>街角杂货铺</h3>${Object.entries(goods).filter(([,v])=>v[1]).map(([k,[t,,desc,slot]])=>'<div class="row"><div>'+t+'<br><small>'+desc+'</small></div>'+doIt('buy:'+k,cost(s,k)+' '+money,s.coins<cost(s,k)||!!(slot&&p.inventory[k]))+'</div>').join('')}</article></div></div>`
}

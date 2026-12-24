import {contextFor} from './harbor.mjs'
import {inspectSkill} from '../actor-registry.mjs'
import {actorFacts,minutesAt,roster} from './actor-world.mjs'
import {attributes,lessons} from './traveler.mjs'

export const patchExample=`attributes:
  hearing: {title: 听力, start: 3, max: 10}
resources:
  wax: {title: 封蜡, start: 2, max: 5}
statuses:
  echo:
    title: 余音
    max: 1
    duration: 60
    modify: {hearing: 2}
skills:
  seal:
    title: 把潮声封进信里
    desc: 滴一滴蜡，趁它还热，听一遍海。
    start: 1
    max: 8
    minutes: 5
    practice: 1
    cooldown: 10
    when: {attribute: hearing, min: 3}
    use: {cost: {wax: 1}, add: {echo: 1}}`
const labels={attributes:'属性',resources:'个人资源',statuses:'状态',skills:'技能',gearSlots:'装备槽',equipment:'装备'}
const entries=Object.entries
export function patchSummary(patch){
 return entries(patch).flatMap(([group,items])=>entries(items).map(([k,d])=>labels[group]+' · '+d.title+' ('+k+')')).join('　')
}
export function actorPanel(s,seat,profile,btn,E,bar){
 const a=s.rules.systems?.actors
 if(!a)return '<article><h2>技能与状态</h2><p>本局尚未登记个人能力。启用后，主控和三位居民分别拥有自己的属性、专注、状态与技能。可撤回。</p>'+
  (s.flow?btn('roster','登记内置能力','main'):btn('tab:9','先在账本启用世界行动','main'))+'</article>'
 const player=seat===0,u=s.town.people[seat-1],id=roster[seat]
 const now=minutesAt(s),f=player?contextFor(s,profile):actorFacts(s,id,now,profile),v=s.actors[id]
 const span=(t,n)=>'<div class="row"><b>'+E(t)+'</b><span class="gold">'+E(n)+'</span></div>'
 const detail=t=>t?'<small>'+E(t)+'</small>':''
 const impact=mod=>entries(mod||{}).map(([k,n])=>a.attributes[k].title+' '+(n>0?'+':'')+n).join('、')
 const attrs=entries(a.attributes).map(([k,d])=>'<section>'+span(d.title,f.attribute[k]+' / '+d.max)+
  (v.attributes[k]!==f.attribute[k]?detail('基础 '+v.attributes[k]+' · 当前 '+f.attribute[k]):'')+detail(d.desc)+'</section>').join('')
 const resources=entries(a.resources).map(([k,d])=>'<section>'+span(d.title,f.resource[k]+' / '+d.max)+bar(f.resource[k],d.max)+detail(d.desc)+'</section>').join('')
 const statuses=entries(a.statuses).filter(([k])=>f.status[k]).map(([k,d])=>'<section>'+span(d.title,f.status[k]+' 层')+
  detail([impact(d.modify),v.statuses[k].end===null?'持续至解除':'剩 '+(v.statuses[k].end-now)+' 分钟'].filter(Boolean).join(' · '))+detail(d.desc)+'</section>').join('')
 const skills=entries(a.skills).map(([k,d])=>{
  const why=inspectSkill(a,k,f,player?'player':'resident')
  if(why==='角色不适用')return ''
  const x=d.use,list=[
   ...['cost','drain','gain'].flatMap(kind=>entries(x[kind]||{}).map(([r,n])=>a.resources[r].title+({cost:' −',gain:' +',drain:' 最多 −'})[kind]+n)),
   ...['worldCost','worldGain'].flatMap(kind=>entries(d[kind]||{}).map(([r,n])=>f.slots[r].title+(kind==='worldCost'?' −':' +')+n)),
   ...entries(x.add||{}).map(([r,n])=>a.statuses[r].title+' +'+n+' 层'),
   ...(x.clear||[]).map(r=>'解除'+a.statuses[r].title),
   ...entries(x.practice||{}).map(([r,n])=>a.skills[r].title+' 熟练 +'+n),impact(x.train),
   d.minutes?d.minutes+' 分钟':'',d.cooldown?'冷却 '+d.cooldown+' 分钟':''
  ].filter(Boolean)
  const auto=d.auto
  const plan=!player&&auto?detail((auto.drive?auto.drive.split('.')[0]+(auto.drive.endsWith('.light')?' · 光':' · 影'):'条件满足时')+' → '+s.rules.sites[auto.site].title):''
  return '<section>'+span(d.title,'熟练 '+f.skill[k]+' / '+d.max)+detail(d.desc)+detail(list.join(' · '))+plan+
   (why?'<small class="lock">'+E(why)+'</small>':'')+(player?btn('ability:'+k,why?'暂不可用':'使用','mini main',!!why):'')+'</section>'
 }).join('')
 const native=player?entries(f.slots).filter(([,d])=>d.group==='personal').map(([id,d])=>span(d.title,f.slot[id]+' / '+d.max)).join(''):
  u.mind?span('体力',u.vigor+' / 100'):''
 const statusList=entries(a.statuses).map(([,d])=>'<section>'+span(d.title,'上限 '+d.max+' 层')+detail(d.desc)+detail([impact(d.modify),d.duration?d.duration+' 分钟':'持续至解除'].filter(Boolean).join(' · '))+'</section>').join('')
 const gear=entries(a.gearSlots||{}).map(([slot,d])=>{
  const eq=v.gear.wear[slot]
  const parts=entries(a.equipment).filter(([k,g])=>g.slot===slot&&v.gear.stock[k]).map(([k,g])=>{
   const on=eq===k
   const button=btn('gear:'+(on?'remove':'wear')+':'+k,on?'卸下':'装备','mini')
   const use=on&&player&&g.daily?btn('gear:use:'+k,'发动 '+f.charges[k]+'/'+g.daily,'mini main',!f.charges[k]):''
   return '<section>'+span(g.title,'持有 '+v.gear.stock[k])+detail(g.desc)+detail(impact(g.modify))+'<div class="flex">'+button+use+'</div></section>'
  })
  return '<details><summary>'+E(d.title+' · '+(eq?a.equipment[eq].title:'空'))+'</summary>'+parts.join('')+'</details>'
 }).join('')
 const basic=player?span('力量 / 生命上限',attributes(s).power+' / '+attributes(s).hp):detail(u.now)+detail(u.why)
 const practiced=player?entries(s.skills).filter(([k,n])=>n&&lessons[k]).map(([k,n])=>'<section>'+span(lessons[k].title,'熟练 '+n+' / 5')+detail(lessons[k].gain)+'</section>').join(''):''
 return '<div class="tisya-actor-panel-root"><div class="flex mini">'+[s.core.name,...s.town.people.map(u=>u.name)].map((name,i)=>btn('seat:'+i,E(name),i===seat?'here':'')).join('')+
  '</div><div class="cols"><div class="stack"><article class="tint"><h2>'+E(player?'主控 · '+s.core.name:u.name)+'</h2>'+basic+
  '<h3>属性与个人资源</h3>'+attrs+resources+native+(gear?'<h3>装备槽</h3>'+gear:btn('gearDefaults','登记头部、饰品与三件装备','mini'))+'<h3>生效状态</h3>'+(statuses||detail('此刻没有附加状态'))+'<details><summary>已登记状态 · '+entries(a.statuses).length+'</summary>'+statusList+'</details></article>'+
  '<article><details><summary>本局登记 · 新增定义</summary><p>只追加新编号。预览后采用，已有进度不变。可撤回，保留到下次需保存本局。</p><textarea class="code" id="actor-yaml" aria-label="新增角色定义" spellcheck="false">'+E(patchExample)+'</textarea>'+
  btn('checkActors','预览登记','mini')+'<p id="actor-review"></p>'+btn('commitActors','采用登记','mini main',true)+'</details></article></div>'+
  '<article><h2>技能</h2>'+detail(player?(s.flow.time?'按经营时间计算持续与冷却。':'已暂停计时，状态和冷却也会暂停。'):s.town.agency?'居民自行决定，开班后结算。':'自主行动已关闭。')+
  (skills||detail('暂未登记技能'))+(practiced?'<h3>对练招式</h3>'+practiced:'')+'</article></div></div>'
}

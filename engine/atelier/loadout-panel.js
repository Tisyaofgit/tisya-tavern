import {loadout,defaultAdditions} from './loadout.mjs'
import {attributes} from './traveler.mjs'
export function loadoutPanel(s,seat,btn,E){
 const slots=loadout(s,seat),names=[s.core.name,...s.town.people.map(p=>p.name)]
 const stats=attributes(s),player=seat===0,addition=defaultAdditions(s)
 const rows=slots.map(slot=>{
  const active=slot.items.find(i=>i.on)
  const pieces=slot.items.map(it=>{
   const code='gear:'+(it.on?'remove':'wear')+':'+it.key
   const trigger=player&&it.on&&it.daily?btn('gear:use:'+it.key,'发动 '+it.left+'/'+it.daily,'mini main',!it.left):''
   return '<section class="gear-piece"><div data-pixel-icon="'+E(it.id)+'"></div><div><b>'+E(it.title)+'</b><small>持有 '+it.n+'</small><small>'+E([it.desc,it.impact].filter(Boolean).join(' · '))+'</small></div><div>'+btn(code,it.on?'卸下':active?'换上':'装备',it.on?'mini':'mini main')+trigger+'</div></section>'
  }).join('')
  return '<article><div class="row"><b>'+E(slot.title)+'</b><span class="gold">'+E(active?.title||'空')+'</span></div>'+(pieces||'<small>暂无可穿戴物品</small>')+'</article>'
 }).join('')
 return '<div class="outfit"><div class="flex mini">'+names.map((v,i)=>btn('seat:'+i,E(v),i===seat?'here':'')).join('')+
 '</div><article class="gear-model"><canvas id="wornPreview"></canvas><div><h2>'+E(names[seat])+'</h2><p>'+slots.filter(v=>v.items.some(i=>i.on)).length+' / '+slots.length+' 个槽位已装备</p>'+
 (player?'<small>力量 '+stats.power+' · 生命上限 '+stats.hp+'</small>':'')+
 '<small>卸下装备后恢复原造型。</small></div></article>'+
 (addition?btn('gearDefaults','补齐内置槽位与物品','outline'):'')+(!s.rules.systems?.actors?btn('tab:10','登记角色能力与装备','outline'):'')+
 '<div class="gear-slots">'+rows+'</div></div>'
}

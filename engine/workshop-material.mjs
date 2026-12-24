import {loadoutItems} from './atelier/loadout.mjs'
import {basics} from './atelier/actor-world.mjs'
// On-demand projection of an explicitly shared, committed workshop. Do not
// import the editor, YAML parser, templates or an unsaved iframe here.
import {at,obj,ground,tiles,near,valid,skies,walls} from './atelier/atlas.mjs'
import {sharedNote} from './atelier/pixel-core.mjs'
import {colorDecor} from './atelier/design.mjs'
import {attributes,task,goods,lessons,calendar} from './atelier/traveler.mjs'
import {contextFor} from './atelier/harbor.mjs'
import {groups} from './world-mechanics.mjs'
import {xmlText} from './prompt-sections.mjs'
import {readWorkshopView} from './workshop-store.mjs'

const clean=value=>typeof value==='string'?xmlText(value.replace(/[\u0000-\u001F{}]/gu,' ').trim().slice(0,180)):''
function position(m,p){
 const t=ground(m,p.x,p.y),f=m.tilesArt?.[p.x+','+p.y]
 return [tiles[t],f?.source===t?clean(sharedNote(f)):''].filter(Boolean).join('，')
}
const index=i=>String(i+1).padStart(2,'0')
export function publicGrid(path){
 const lines=[]
 for(const [i,m] of path.entries()){
  if(!m||!valid(m,m.pick?.x,m.pick?.y))return ''
  const site=obj(m)
  if(site?.hidden||i+1<path.length&&!site?.inside)return ''
  const ref='【Grid'+index(i)+'】'
  const link=i?'@Grid'+index(i-1)+' '+at(path[i-1].pick)+' → ':''
  lines.push(ref+link+clean(m.title)+'｜'+m.w+'×'+m.h)
 }
 const m=path.at(-1)
 if(!m)return ''
 const sky=skies.includes(m.sky)&&m.sky!=='默认'?m.sky:''
 const sides=(m.walls||[]).slice(0,4).map((v,i)=>walls.includes(v)&&v!=='默认'?'北东南西'[i]+'侧 '+v:'').filter(Boolean)
 lines.push(['地图焦点 '+at(m.pick),position(m,m.pick),sky,...sides].filter(Boolean).join('｜'))
 const visible=[]
 for(let y=Math.max(1,m.pick.y-3);y<=Math.min(m.h,m.pick.y+3);y++)
  for(let x=Math.max(1,m.pick.x-3);x<=Math.min(m.w,m.pick.x+3);x++){
   const o=obj(m,{x,y})
   if(!o||o.hidden||o.k==='guest'||near(m,{x,y})>3)continue
   visible.push({o,x,y})
  }
 visible.sort((a,b)=>near(m,a)-near(m,b))
 for(const [i,p] of visible.slice(0,16).entries()){
  const detail=new Set([p.o.desc,p.o.appearance,p.o.usage,colorDecor(p.o)].map(clean).filter(Boolean))
  lines.push(['【Prop'+index(i)+'】'+clean(p.o.name),'@Grid'+index(path.length-1)+' '+at(p),position(m,p),...detail].filter(Boolean).join('｜'))
 }
 return lines.join('\n')
}
const grade=(n,max)=>!n?'耗尽':n===max?'充足':n*4<=max?'所剩不多':'尚有余量'
export function publicLife(s,mode){
 if(!s||!['numbers','words'].includes(mode))return []
 const full=mode==='numbers',p=s.life,{rank,power,hp}=attributes(s)
 const lines=[],seen=new Set(),pack=[],gear=[]
 if(full){
  const pace=s.rules.economy.pace
  lines.push('等级与经验｜'+rank+' 级，经验 '+p.xp%pace+'/'+pace,'属性｜力量 '+power+'，生命上限 '+hp+'，声望 '+p.rep,
   '资源槽｜饱腹 '+p.food+'/100，心情 '+p.mood+'/100')
 }else lines.push('当前状态｜'+[p.food<30?'肚子饿得发疼':'还不饿',p.energy<30?'几乎睁不开眼':'脚步还轻快',p.mood<40?'闷闷不乐':'心情还好'].join('，'))
 if(s.flow){
  const ctx=contextFor(s)
  for(const [group,name] of Object.entries(groups)){
   const parts=[]
   for(const [id,slot] of Object.entries(ctx.slots)){
    if(slot.group!==group)continue
    if(slot.bind){if(seen.has(slot.bind))continue;seen.add(slot.bind)}
    if(!full&&slot.bind==='energy')continue
    const n=ctx.slot[id],money=slot.bind==='money'
    parts.push(clean(slot.title)+(full?' '+n+(money?'':'/'+slot.max):money&&n?'尚有结余':grade(n,slot.max)))
   }
   if(parts.length)lines.push(name+'资源｜'+parts.join('，'))
  }
 }
 if(full&&!seen.has('energy'))lines.push('精力｜'+p.energy+'/100')
 if(!seen.has('money'))pack.push(clean(s.rules.economy.currency)+(full?' '+s.coins:s.coins?'尚有结余':'用尽'))
 for(const [id,[title]] of Object.entries(goods)){
  if(p.inventory[id]&&!seen.has(id))pack.push(title+(full?' ×'+p.inventory[id]:''))
 }
 // Retain the original publication scope. Custom gear stays in the local preview.
 for(const item of loadoutItems(s)){
  const pub=Object.hasOwn(basics.equipment,item.key)&&basics.equipment[item.key]
  if(!pub||pub.slot!==item.slot)continue
  if(item.on)gear.push(basics.gearSlots[pub.slot].title+' '+pub.title+(full?'（'+pub.desc+'）':''))
  if(item.spare)pack.push(pub.title+(full?' ×'+item.spare:''))
 }
 if(gear.length)lines.push('装备｜'+gear.join('，'))
 for(const [id,v] of Object.entries(lessons))if(s.skills?.[id])lines.push('技能｜'+v.title+'，'+v.gain+(full?' 熟练度 '+s.skills[id]+'/5':''))
 if(pack.length)lines.push('背包与持有｜'+pack.join('，'))
 const [title,goal,n,target]=task(s)
 lines.push('委托｜'+title+'，'+goal+(full?' '+n+'/'+target:'')+(n>=target?'，已达成，待领取':'，进行中'))
 return lines
}
// Only render selected built-in silhouettes. Author notes and media stay local.
export const shareParts={species:'种族',build:'体型',cheeks:'脸型',hat:'头饰',face:'神态'}
const silhouettes={
 species:['人类','猫灵（尖耳、长尾）','月兔（长耳、短尾）','绒羊（卷角）','森精（尖耳）'],
 build:['匀称','小巧','修长'],cheeks:['软圆脸','小尖脸','糯米脸','雀斑脸'],
 hat:['','报童帽','花冠','兽耳','软呢帽','蝴蝶结'],face:['平静','弯眼','困倦','挑眉']
}
export function appearanceLine(binding,values={}){
 if(!binding)return ''
 const taken={species:values.species_archetype_ref,build:values.body_build,cheeks:values.facial_features,hat:values.ornament,face:values.gaze_features}
 const words=[]
 for(const [k,opts] of Object.entries(silhouettes)){
  const n=binding.look?.[k]
  if(taken[k]||!binding.fields.includes(k)||!Number.isInteger(n)||!opts[n])continue
  if(!Object.values(values).some(v=>typeof v==='string'&&v.includes(opts[n])))words.push(opts[n])
 }
 return words.length?'工坊外形｜'+words.join('｜'):''
}
export function workshopProjection(state,context,roster){
 try{
  const owner=roster.player?.dossierId
  const view=readWorkshopView(state,context,roster.defined.has(owner)?owner:null,id=>roster.defined.has(id)&&roster.depthByDossier.get(id)>=3)
  if(!view)return null
  const {path,game,settings}=view
  const lines=game?.life?.gear?[]:publicLife(game,settings.life)
  const map=publicGrid(path)
  const date=lines.length&&settings.life==='numbers'?clean(calendar(game)):''
  const rule=map?'地图坐标｜各层从 1 起算，横轴向右下，纵轴向左下。焦点是选中格，人物位置以在场记录为准。':''
  return {map,lines,owner:settings.owner,rule,date,looks:view.looks}
 }catch{return {map:'',lines:[],code:'WORKSHOP_DATA'}}
}

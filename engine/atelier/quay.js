import {loadoutPanel} from './loadout-panel.js'
import {defaultAdditions} from './loadout.mjs'
import {actorPanel,patchSummary} from './actor-panel.js'
import {actorRules,appendActors,registry} from './actor-world.mjs'
import {residentPanel} from './agency.mjs'
import {checkFlow} from './harbor.mjs'
import {ledger} from './ledger.js'
import {scenePacket} from './stage.mjs'
import {travelerPage,lifeInfo} from './traveler.mjs'
import {setLook} from './design.mjs'
import * as g from './game.mjs'
import {names} from './worlds.mjs'
import {milestones,ranks,laws} from './town.mjs'
import {catalogRules,tones,palette,extraSite,metrics,effects,shapes,validate,prizes} from './rules.mjs'
import {wearableOptions,wornIds} from './pixel-spec.mjs'
import {pixelDesk} from './pixel-desk.js'
import {composite,iconSpec,pixelFigure,showFigure,figure as drawActor} from './pixel-render.js'
import {portrait,scene} from './art.mjs'
import {isAlias,visit,parseDocument,stringify} from 'yaml'
const $=id=>document.getElementById(id)
const esc=t=>String(t??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
const btn=(k,t,c='',off=false)=>`<button data-key="${k}" class="${c}" ${off?'disabled':''}>${t}</button>`
const opts=(k,v,items)=>`<select aria-label="${k}" data-id="${k}">${Object.entries(items).map(([x,t])=>`<option value="${x}" ${String(v)===x?'selected':''}>${esc(t)}</option>`).join('')}</select>`
const input=(k,v,type='text',max=24)=>`<input data-id="${k}" value="${esc(v)}" type="${type}" ${type==='number'?'step="1" min="0" max="'+max+'"':'maxlength="'+max+'"'}>`
const field=(t,h)=>`<label>${t}${h}</label>`
const bar=(n,m)=>`<div class="rail"><i style="width:${Math.min(100,100*n/m)}%"></i></div>`
const art={},look={cut:1,hat:1,hair:'#fee0aa',coat:'#3b8382',skin:'#fdd0a6'}
let r=structuredClone(catalogRules),core={name:'南枝',pronoun:'她',wish:'想让最后下工的人也能坐上船。'},draft={...g.defaults},mode=1,locks={},tab=0,slot=0,room=0,s=null,old=null,undos=[],diff=1,mod=0,site='hall',actor=0,part='hero',timer,frame=0,epoch=0
let flowCode='OK',seat=0,reviewed=null
let partBook=()=>null
let storeParts
export const connectParts=(source,save)=>{partBook=source;storeParts=save}
export const partsForEquipment=()=>wearableOptions(s)
export const dressed=(p,i)=>pixelFigure(p,wornIds(s,i),partBook())
export const knownGear=()=>s?registry(s.rules).equipment||{}:actorRules.equipment
export function flowReport(){
 const f=s?.flow,c=s?.rules.systems,n=o=>Object.keys(o||{}).length
 const definitions=c?.actors,people=Object.values(s?.actors||{})
 return {registered:!!definitions,actorCount:definitions?people.length:0,gearSlots:n(registry(s.rules).gearSlots),gearItems:n(registry(s.rules).equipment),equipped:people.reduce((t,v)=>t+n(v.gear?.wear),0),actorSkills:n(definitions?.skills),actorAttributes:n(definitions?.attributes),
  actorResources:n(definitions?.resources),actorStatuses:n(definitions?.statuses),actorActive:people.reduce((t,v)=>t+n(v.statuses),0),
  actorUsed:s?.town.people.filter(u=>u.diary?.[0]?.shift===s.shifts&&u.diary[0].skill).length||0,
  stage:flowCode!=='OK'&&flowCode!=='FLOW_LOCKED'&&flowCode!=='ACTOR_LOCKED'?'error':f?'available':'empty',code:flowCode,
  slots:n(c?.slots),pools:n(c?.pools),draws:f?.draws||0,actions:n(c?.actions),triggers:n(c?.triggers),timed:!!f?.time,agency:!!s?.town.agency,residents:s?.town.people.length||0,
  jobs:f?.plan?.jobs?.length||0,cooldowns:n(f?.plan?.until),fired:f?.log?.[0]?.timing?.fired||0,retried:f?.log?.[0]?.timing?.retried||0,
  pending:s?.town.agency?s.town.people.reduce((n,u)=>n+u.mind.plans.length,0):0}
}
const tagFacts=(i=0)=>options.tagFacts?.(currentTeam?.[i])||{}
const tabNames=['旅人','命签','造物']
const captions=['世界','身份','故交','故事','性格']
const title=k=>esc(r.sites[k].title)
const roomNames=()=>Object.fromEntries(Object.keys(r.sites).map(k=>[k,r.sites[k].title]))
const notice=t=>{clearTimeout(timer);$('toast').hidden=false;$('toast').textContent=t;timer=setTimeout(()=>$('toast').hidden=true,3300)}
const tabrow=(arr,cur,key)=>arr.map((t,i)=>btn(key+':'+i,esc(t),i===cur?'on':'')).join('')
const file=()=>`<label class="file">导入 PNG<input type="file" id="image" accept="image/png"></label>`
const filters=()=>`<div class="trio">${tabrow(g.modes,mode,'mode')}</div><small>${['在当地扎根。换卡须另开一次旅程。','换身份，保留旅人、性格与手记，招式在新世界重学。','带着已学招式过关。当地的钱、建筑、人脉留在原处。'][mode]}</small>`
const enter=()=>btn('start',old?'确认换世界':'启程 · '+esc(g.dossier(draft).world),'main grow',!core.name.trim())
function traveler(){
 let d=g.dossier(draft)
 return `<div class="cols"><article><div class="row"><h2>旅人手札</h2>${btn('randomhero','掷签捏人','mini')}</div>
 <div class="row slim"><canvas id="face" class="avatar"></canvas><div class="grow pair">${field('名字',input('name',core.name))}${field('称呼',input('pronoun',core.pronoun,'text',8))}</div></div>
 <div class="pair">${field('发型',opts('cut',look.cut,['短发','垂发','双髻']))}${field('头饰',opts('hat',look.hat,['无','水手帽','小羊角','红耳罩']))}</div>
 <div class="trio">${['hair','coat','skin'].map((k,i)=>field(['发色','外衣','肤色'][i],input(k,look[k],'color'))).join('')}</div>
 ${field('最想做的事',input('wish',core.wish,'text',80))}<details><summary>替换整个人物像素图</summary><div class="flex">${file()}${btn('clearhero','恢复拼装','mini')}</div><small>建议 20 × 22 透明 PNG。导入后临时覆盖人物。</small></details>
 </article><article class="tint"><div class="row"><h2>这一次的身份</h2>${btn('rollall','换一组','mini')}</div>
 <div class="flex"><b>${d.role}</b><span class="pill">${g.label('relation',draft.relation,draft)}</span><span class="pill">${g.label('persona',draft.persona,draft)}</span></div><p class="lead">${d.intro}</p><div class="tagline">${d.goal}</div>${filters()}<div class="flex">${btn('tab:1','挑命签')}${enter()}</div></article></div>`
}
function fate(){
 let d=g.dossier(draft)
 return `<div class="cols"><article><div class="row"><h2>五枚命签</h2>${btn('rollall','重抽未锁定','mini')}</div>
 ${g.fields.map((k,i)=>`<div class="row slim"><small>${captions[i]}</small>${opts('pick.'+k,draft[k],Object.fromEntries(g.options(k,draft).filter(v=>k!=='world'||v!==old?.p.world).map(v=>[v,g.label(k,v,draft)]))).replace('<select',locks[k]?'<select disabled':'<select')}${btn('lock:'+k,locks[k]?'已锁':'锁住',locks[k]?'mini here':'mini',!!old&&k==='persona')}</div>`).join('')}
 <small>世界决定可选身份，锁住身份再抽只会去兼容的地方。${old?'换界保留原本性格。':''}</small>
 ${old?btn('back','留在上一界'):filters()}</article>
 <article class="tint"><h2>${d.world} · ${d.role}</h2><b>${d.clock}</b><p>${d.rule}</p><p>${d.duty}随身带着${d.item}。${d.habit}</p><div class="list"><b>${d.person}</b>${d.bond}</div><p class="lead">${d.intro}</p><p>${d.goal}</p><details><summary>查看标签来源</summary><pre>${g.tagset(draft,mode).join('\n')}</pre></details>${enter()}</article></div>`
}
function workshop(){
 let a=r.sites[site],u=r.residents[actor]
 return `<div class="cols"><div class="stack"><article><div class="row"><h2>造物工坊</h2>${opts('theme',r.theme,Object.fromEntries(Object.entries({...tones,custom:['自调色']}).map(([k,v])=>[k,v[0]])))}</div>
 ${r.theme==='custom'?`<div class="trio">${Object.keys(r.colors).map((k,i)=>field(['底色','面板','标题','强调','天幕','暮色','霞光'][i],input('colors.'+k,r.colors[k],'color'))).join('')}</div>`:''}
 <small>这里修改新旅程的规则。启程时固定这一版，冒险中不能临时改点。</small>
 <div class="trio">${Object.keys(r.sites).map(k=>btn('site:'+k,title(k),site===k?'here':'')).join('')}</div>
 <div class="pair">${field('建筑名',input('room.title',a.title,'text',12))}${field('屋瓦',input('room.roof',a.roof,'color'))}${field('屋顶样式',opts('room.shape',a.shape,shapes))}${field('建设与升级基价',input('room.cost',a.cost,'number',300))}${field('每级班费',input('room.base',a.base,'number',40))}${field('有人到访时',opts('room.effect',a.effect,effects))}</div>${field('效果量 · 0 到 10',input('room.amount',a.amount,'number',10))}
 ${site.startsWith('x_')?`<h3>解锁此建筑</h3><div class="pair">${field('对应成就',input('room.badge',a.badge,'text',12))}${field('达成条件',opts('room.metric',a.metric,metrics))}${field('达成门槛',input('room.goal',a.goal,'number',100))}${field('成就奖金',input('room.reward',a.reward,'number',100))}</div>${field('来这里做什么',input('room.activity',a.activity,'text',12))}`:''}
 ${btn('newsite','＋ 登记新铺面与成就','mini',Object.keys(r.sites).length>=12)}
 <details><summary>贴图与屋顶部件</summary><div class="flex">${opts('part',part,{hero:'旅人',...roomNames(),...Object.fromEntries(Object.entries(g.fixtures).map(([k,v])=>[k,v[0]]))})}${file()}${btn('clearpart','移除')}</div><small>屋顶 80 × 32，人物与家具 20 × 22。使用静态 PNG，每张不超过 256 像素和 160 KB。仅本页有效，图片不写入规则。</small></details></article>
 <article><h3>居民的取舍</h3><div class="trio">${tabrow(r.residents.map(x=>x.name),actor,'actor')}</div>
 <div class="pair">${field('名字',input('npc.name',u.name,'text',12))}${field('偏爱去处',opts('npc.want',u.want,roomNames()))}${field('求知欲 · 书柜',input('npc.curiosity',u.curiosity,'number',100))}${field('合群 · 同伴',input('npc.social',u.social,'number',100))}</div>${field('心愿',input('npc.wish',u.wish,'text',56))}<small>偏爱的去处加 50 分。求知欲与合群值各为 0 到 100。第一位还会考虑修表工作台，第三位要决定是否上船。心愿仅作人物文字。</small></article></div>
 <div class="stack"><article><h3>夜船来访</h3><div class="trio">${field('到访人次',input('visit.threshold',r.visit.threshold,'number',40))}${field('概率 %',input('visit.chance',r.visit.chance,'number',100))}${field('保底班次',input('visit.pity',r.visit.pity,'number',20))}</div><small>达标后每班独立判一次。保底填 0 即关闭。船只来一次。</small><h3>街巷成就</h3>${field('成就名',input('medal.title',r.medal.title,'text',12))}<div class="pair">${field('来客人次',input('medal.visits',r.medal.visits,'number',100))}${field('奖励金额',input('medal.reward',r.medal.reward,'number',100))}</div></article>
 <article><h3>历法与成长</h3><div class="flex">${['潮汐港','旧王都','新学期'].map((name,i)=>btn('economy:'+i,name,'mini')).join('')}</div><div class="pair">${Object.entries({era:'纪元',currency:'货币',days:'每月天数',months:'每年月份',pace:'每级经验',growth:'经验倍率 %',price:'商店物价 %'}).map(([k,t])=>field(t,input('economy.'+k,r.economy[k],typeof r.economy[k]==='string'?'text':'number',typeof r.economy[k]==='string'?10:500))).join('')}</div></article><article><h3>世界规则 · YAML</h3><details><summary>资源、耗时、机遇和解锁</summary>
 <p>systems.actors 按 attributes、resources、statuses、skills 登记。用 profiles 给 player 和 resident_1 至 resident_3 分配初值。技能可写 use、when、minutes、cooldown、auto。技能页能预览追加新定义。</p>
 <p>systems.time 控制行动计时。slots 注册生活、经营和个人资源。bind 共用 money、energy、bread 或 ore。每种余额只能绑定一次。</p>
 <p>可选 scene 填 tone 基调、rule 规则、anchor 时间锚、setting 舞台与 goal 主线。仅用于资料预览。</p><p>actions 写 cost、drain、gain、minutes 和 pool。cost 不够不能行动，drain 只扣到零。pools 支持 weighted 加权、bag 不放回、independent 逐项百分比。triggers 按到期分钟、优先度、匹配度和登记顺序依次检查。once 为真时只触发一次。</p>
 <p>delay 延后分钟，every 和 count 安排多次，retry 和 retries 约定缺料后等多久、重试几次。cooldown 控制再次触发，cancelOn 指定停工动作。on 可填 after:规则名 接续上一步。group 同名的候选在同一时点只执行一项。</p>
 <p>startWhen 在排队前判断，when 到点复查。prefer 按公开向量排序，例如 { 'pole.共生': 90, 'tag.craft.carving': 3 }。priority 越大越优先。combat 的 heroSpeed 和 foeSpeed 调整速度，priority 定义各招式先手，exposedTurns 调整松甲持续回合。</p>
 <p>when 用 all / any / not 组合 attribute、resource、skill、status、slot、stat、pole、tag、clock、similar 和 flag。示例 { pole: 直觉, min: 65 }。人物坐标来自档案公开项，未填不能解锁。</p></details><textarea class="code" id="yaml" spellcheck="false">${esc(stringify(r))}</textarea><small>编辑后先应用。上方直接改值会重写本栏。仅接收已有字段与效果。</small><div class="flex">${btn('import','校验并应用','main')}${btn('export','导出规则')}${btn('reset','还原')}</div></article></div></div>`
}
function shiftButton(){return btn('a:shift','开下一班  →','main',!!s.quest)}
import {W,H,draw,hit,screen} from './isle.mjs'
import {createMap,travelRoutes,valid,step,xy,at,door,foot,findRoom,streets,path,dock,peopleAt,checkLot,direction,neighbors} from './grid.mjs'
import {profiles,spec,choices,fields,bind,packet,actorName,tileTitle} from './story.mjs'
const initUI=()=>({p:[2,3],tool:'inspect',dir:0,grid:false,flat:false,zoom:false,plan:'tea',decor:'plum',pending:[],ri:undefined,char:0,fix:'bell',target:null,key:'hair',range:'near',form:'both',delta:false,hits:[]})
let view=initUI(),baseMap=null,gesture=null
function seed(u,keep){
 view=initUI();baseMap=null
 const actor=keep?keep.map.actors[0]:look
 profiles(createMap(u),actor)
 if(keep){delete u.map.actors[0].hidden;delete u.map.actors[0].senses}
 return u
}
const roomAt=()=>view.ri??findRoom(s,view.p)
const sticker=k=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${({
 inspect:'M3 9a6.5 6.5 0 1 0 13 0A6.5 6.5 0 1 0 3 9m11 5 7 7M6 9h6M9 6v6',
 house:'M2 11 12 2l10 9M5 9v12h14V9M10 21v-7h4v7M16 5V3h3v5',
 road:'M3 21 9 3m12 18L15 3M12 5V3m0 9V9m0 12v-5',
 plant:'M12 22v-8M4 17h16l-5-6h3L12 2l-6 9h3Z',
 furnish:'M6 14V7a6 4 0 0 1 12 0v7M4 11a2 2 0 0 0-2 2v5h20v-5a2 2 0 0 0-4 0v1H6v-1a2 2 0 0 0-2-2M5 18v3m14-3v3',
 erase:'M13 4 3 14l6 6h4l9-10L16 4Z M8 10l7 7m-6 3h12',
 walk:'M10 5h4m-2-2v4M8 21l3-6-2-4 4-3 2 4 5 1M11 15l5 2 1 4M9 11H6l-1 4'
})[k]}"/></svg>`
const tools={inspect:'查看',house:'建屋',road:'铺路',plant:'景物',furnish:'屋内',walk:'走动',erase:'移除'}
const getRows=()=>fields(s,view.target)
function city(){
 const i=roomAt(),t=s.rooms[i],m=view.tool,seat=s.map.tiles[xy(view.p)],h=s.quest&&g.lessons[s.quest]
 const sub=()=>`<div class="row slim"><h3>${t?esc(spec(s,t).title):tileTitle(s,view.p)}</h3><span class="pill">${at(view.p)}</span></div>`
 let editor=''
 if(m==='inspect'&&t){
  let z=spec(s,t),bonus=neighbors(s,i)
  editor=`${sub()}<div class="flex mini"><span class="swatch" style="background:${z.roof}"></span>${shapes[z.shape]}　${t.level} 级　·　${effects[z.effect]} +${z.amount}</div>
  <div class="list"><b class="${t.access?'':'loss'}">${t.access?'通往渡口 · '+(path(s,dock,door(t)).length-1)+' 格':'道路中断 · 暂停营业'}</b>
  <small>门外 ${at(door(t))}　占地 ${at(t.pos)} 至 ${at(foot(t)[3])}</small>
  <small>${t.items.filter(Boolean).map(k=>g.fixtures[k][0]).join('、')||'还没添家具'}　·　${esc(s.seen[i]||'暂时无人')}</small>
  ${bonus.length?'与 '+bonus.length+' 家异业相邻，每对增收 3':''}</div>
  <div class="pair smallgap">${btn('tool:furnish','布置屋内','main')}${btn('desc:room','外观与效果')}${btn('reloc','迁建或转向')}${btn('a:up:'+i,t.level>=3?'已满级':'升级 −'+t.level*z.cost,'',t.level>=3||s.coins<t.level*z.cost)}</div>
  ${i>=2?btn('bulldoze','拆掉这间铺面','mini'):''}`
 }else if(m==='house'||m==='move'){
  const z=m==='move'?spec(s,t):r.sites[view.plan]
  const townLot={pos:view.p,dir:view.dir}
  let error=''
  try{checkLot(s,view.p,view.dir,m==='move'?i:-1)}catch(e){error=e.message}
  const lock=m==='house'&&z.badge&&!s.track.earned[view.plan]
  editor=`<h3>${m==='move'?'移到新位置':'建一间铺面'}　${at(view.p)}</h3>
  ${m==='house'?opts('plan',view.plan,roomNames()):esc(z.title)}
  <div class="row"><small>门朝${direction[view.dir]}　门外 ${at(door(townLot))}</small>${btn('turn','↻ 转向','mini')}</div>
  <div class="strip mini">${esc(error||(lock?'先取得「'+z.badge+'」':path(s,dock,door(townLot))?'门外有路直通渡口。':'门外还没通路。可先落房再铺路。'))}</div>
  <small>点选占地最上角。绿色可建，红色冲突，金色菱形是门前落脚处。</small>
  <div class="pair smallgap">${btn('tool:inspect','取消')}${btn('lot',m==='house'?'建造 −'+z.cost:'确认迁建','main',!!error||!!lock||m==='house'&&s.coins<z.cost)}</div>`
 }else if(m==='furnish'||m==='carry'){
  const j=t?foot(t).findIndex(q=>xy(q)===xy(view.p)):-1,k=t&&t.items[j]
  const av=Object.fromEntries(Object.entries(g.fixtures).filter(([id])=>!(id==='light'&&!s.track.earned.street||id==='song'&&!s.track.ship)).map(([id,v])=>[id,v[0]+'　−'+v[1]]))
  editor=`${sub()}<small>${m==='carry'?'点另一格空位，可以跨屋搬动。':'每格可摆一件。点地板，或选下方坐标。'}</small>
   ${t?`<div class="pair smallgap">${foot(t).map((p,n)=>btn('floor:'+n,at(p)+' '+(g.fixtures[t.items[n]]?.[0]||'空位'),j===n?'here mini':'mini')).join('')}</div>
   ${m==='carry'?btn('drop','放到这里','main',!!k):k?`<p class="mini">${g.fixtures[k][2]}</p><div class="pair smallgap">${btn('carry','移动家具')}${btn('desc:inside','叙事描述')}</div>${btn('unfit','撤下这件家具','mini')}`:`${opts('fix',view.fix,av)}<small>${g.fixtures[view.fix][2]}</small>${btn('buy','放置 '+g.fixtures[view.fix][0],'main',s.coins<g.fixtures[view.fix][1]||t.items.includes(view.fix))}`}`:''}${btn('tool:inspect','盖回屋顶','mini')}`
 }else if(m==='inspect'){
  const chars=peopleAt(s).map((p,j)=>p&&xy(p)===xy(view.p)?j:-1).filter(j=>j>=0)
  editor=`${sub()}${chars.map(j=>btn('person:'+j,'查看 '+esc(actorName(s,j)),'main')).join('')}${seat?`<div class="list">${esc(fields(s,['prop',xy(view.p)])[0].description)}</div>${btn('desc:prop','修改叙事描述')}`:`<small>空地可铺路、栽树，也能作为建筑的起点。</small><div class="pair">${btn('tool:house','试放建筑','main')}${btn('tool:plant','摆景物')}</div>`}`
 }else{
  editor=`${sub()}${m==='plant'?opts('decor',view.decor,Object.fromEntries(Object.entries(streets).slice(1).map(([k,v])=>[k,v[0]]))):''}
  <p class="mini">${({road:'在空地上按住拖动铺路，也能逐格点。石板路会自动相接。',erase:'点景物或石板路移除。建筑需要在查看模式选中后拆除。',plant:'选好部件后，点空地放置，可连续操作。',walk:'沿路点击目的地。旅人会走最短的连通路线，附近三格跟着人走。'})[m]}</p>
  ${m==='walk'?btn('home','走回渡口'):''}${btn('tool:inspect','结束编辑','mini')}`
 }
 const info=`<article class="compact paper">${editor}</article>`
 const lesson=h?`<article class="tint compact"><div class="row"><h3>同上一课 · ${h.title}</h3><small>熟练 ${s.skills[s.quest]} / 5</small></div><p class="lead">${h.text}</p><small>${h.gain}</small><div class="pair">${btn('a:learn',s.skills[s.quest]?'再练一次':'跟着学','main')}${btn('a:pass','旁听')}</div></article>`:''
 return `<div class="board"><div class="stack compact"><figure><div class="maptop row"><div><b>${ranks[s.town.rank]}</b>　<span class="mini">第 ${s.shifts} 班　·　10 × 10</span></div><div class="flex mini">${btn('grid','坐标',view.grid?'here':'')}${btn('zoom',view.zoom?'全景':'放大')}</div></div>
 <div id="pan" class="${view.zoom?'zoom':''}"><canvas id="scene" tabindex="0" width="${W}" height="${H}" aria-label="街区地图，方向键选格，回车确认"></canvas></div>
 <div class="toolrow">${Object.entries(tools).map(([id,t])=>btn('tool:'+id,sticker(id)+'<span>'+t+'</span>',id===m?'here':'')).join('')}</div></figure>
 <div class="row"><small id="read">选中 ${at(view.p)} · ${t?esc(spec(s,t).title):tileTitle(s,view.p)}</small><div class="mini flex">${btn('undo','↶ 撤回','',!undos.length)}${h?'<b>有课待选</b>':shiftButton()}</div></div>
 <div class="largeOnly">${lesson}</div>
 <details class="quick"><summary>开班与拼接规则</summary><small>建筑要有家具，且门外的石板路要通往渡口 (5,10)。两个不同种类的营业铺面共用一条边，每班额外收 3 ${esc(s.rules.economy.currency)}。街景和道路免费摆放。</small>${Object.values(g.lessons).map(v=>`<p class="mini">${v.need} → ${v.title}</p>`).join('')}</details></div>
 <div class="stack compact"><div class="smallOnly">${lesson}</div>${info}<div class="strip mini">${esc(s.last)}${s.town.log.length?'<br>'+esc(s.town.log.join(' · ')):''}</div></div></div>`
}
function binding(){
 const target=view.target
 if(!target)return ''
 const list=getRows().filter(x=>x.kind!=='auto'),q=list.find(x=>x.key===view.key)||list[0]
 const a=target[0]==='person',j=target[1]
 const val=q.kind==='color'?input('editval',q.value,'color'):q.kind==='select'?opts('editval',q.value,choices[q.key]):q.kind==='number'?input('editval',q.value,'number',q.max):`<b>${esc(q.value)}</b>`
 const name=a?actorName(s,j):target[0]==='prop'?tileTitle(s,view.p):target[0]==='room'?spec(s,s.rooms[j]).title:g.fixtures[s.rooms[j].items[target[2]]][0]
 return `<div class="cols"><article class="compact"><div class="row"><h2>${esc(name)}</h2>${btn('tab:0','回街区','mini')}</div>
 ${a?`<div class="row slim"><canvas id="face" class="avatar"></canvas><div class="stack grow compact">${opts('cast',j,s.map.actors.map((_,i)=>actorName(s,i)))}<small>${peopleAt(s)[j]?'所在格 '+at(peopleAt(s)[j]):'当前在街区外'}</small></div></div>`:''}
 <div class="attribute">${list.map(x=>btn('property:'+x.key,`<span>${x.label}</span>${x.kind==='color'?`<span class="swatch" style="background:${x.value}"></span>`:''}<small>${x.public?x.manual?'自写':'联动':'隐藏'}</small>`,x.key===q.key?'here':'')).join('')}</div>
 <p class="mini">每种取值都能单写一句。换回原来的颜色或款式，也会找回写过的细节。留空使用默认句子。</p>
 </article><article class="tint"><div class="row"><h3>${q.label}</h3>${btn('tab:7','看 AI 资料','mini')}</div>${val}
 <div class="list"><small>随属性生成</small><b id="auto">${esc(q.words)}</b></div>
 ${field('叙事描述 · 最多 100 字',`<textarea id="description" rows="3" maxlength="100" placeholder="${esc(q.words)}">${q.manual?esc(q.description):''}</textarea>`)}
 <label class="check"><input type="checkbox" id="publish" ${q.public?'checked':''}>这条描述投影给 AI</label>
 ${btn('saveprop','应用到本局','main')}<small>位置、门朝向和通行从地图重算。隐藏只影响本地资料预览。</small>
 <div class="list" id="joint">${esc(list.filter(x=>x.public).map(x=>x.description.replace(/。$/,'')).join('，'))}</div>
 </article></div>`
}
function output(){
 const toggle=btn('scene',view.brief?'查看地图资料':'查看世界与对象档案','mini')
 if(view.brief){
  const packetText=scenePacket(s,currentTeam,view.range,tagFacts())
  return `<article><div class="row"><h2>世界与对象 · 预览</h2><small>${packetText.length} 字符</small></div>
   <div class="flex">${toggle}${btn('copy','复制资料','main')}</div>
   <p>仅供本地核对。状态口径与「旅人」相同，人物只带允许展示的资料。没有读取聊天私稿。</p>
   <div class="pair">${opts('range',view.range,{near:'附近三格',all:'整张地图'})}${opts('projection',s.life.view,{off:'关闭数值层',words:'纯叙事',numbers:'数值'})}</div>
   <pre id="packet">${esc(packetText)}</pre></article>`
 }
 const v=[lifeInfo(s),packet(s,view.range,view.form,view.delta?baseMap:null)].filter(Boolean).join('\n')
 return `<div class="stack"><article><div class="row"><h2>地图资料 · 本地预览</h2>${toggle}<b>${v.length} 字符</b></div>
 <div class="pair">${opts('range',view.range,{near:'旅人附近三格',all:'整张地图'})}${opts('form',view.form,{both:'坐标和叙事',grid:'逐项标注',prose:'纯叙事'})}</div><div class="flex mini">${btn('baseline','记下当前地图')}${btn('delta',view.delta?'返回全量':'只看之后的变化',view.delta?'here':'',!baseMap)}${btn('copy','复制资料','main')}</div>
 <small>以旅人的位置计算横纵合计距离。建筑相交时保留整栋的边界。增量只与手动记下的地图比较。未连接模型。</small>
 <pre id="packet">${esc(v)}</pre></article></div>`
}

function residents(){
 let a=s.town,m=milestones[a.trade],n=a.people[0].name
 return `<div class="cols"><div class="stack"><article><div class="row"><h2>街坊日常</h2>${s.quest?btn('tab:0','回去上课'):shiftButton()}</div>
 ${btn('agency',a.agency?'自主行动 · 开':'自主行动 · 关','mini '+(a.agency?'here':''))}${a.agency&&s.rules.systems?.actors?.interval?btn('free',a.free===false?'只在开班时行动':'闲时每 '+s.rules.systems.actors.interval+' 分钟行动','mini'):''}<small>本局居民各自安排时间。过班时按饥饿、体力、约定与场所空位选择去处。居民想法只在这里查看。</small>
 ${a.people.map((u,i)=>`<section><div class="row"><b>${esc(u.name)}</b><span class="pill">${u.at===-1?'街外':title(s.rooms[u.at].type)}</span></div><p>${esc(u.now)}</p><small>${esc(u.why)}</small><div class="mini">饥饿 ${u.hunger}　积蓄 ${u.coins}　研习 ${u.learn}</div><details><summary>心愿与性格</summary>${esc(u.wish)}<br>偏爱${title(u.want)}，求知 ${u.curiosity}，合群 ${u.social}</details>${a.agency?residentPanel(u,i,esc,btn):''}</section>`).join('')}
 <div class="list"><b>最后一个过桥的人</b><p>${esc(a.people[2].name)} 与 ${esc(a.people[0].name)} 同席 ${a.met[0]} 次，与 ${esc(a.people[1].name)} 同席 ${a.met[1]} 次。</p>
 ${a.passage?`<p class="lead">${esc(a.passage.text)}</p><small>第 ${a.passage.at} 班 · ${a.passage.why}</small>`:'<small>做好慢钟、等夜船靠岸后，这位常客会在到访时自己决定去留。常同席的人、合群值和夜课会影响选择。</small>'}</div>
 <small>先处理轮休、饥饿和手头的钱。可去的铺面按偏好、同伴、书柜和工作机会打分，每间两席，同分时先去先登记的铺面。</small></article></div>
 <div class="stack"><article class="tint"><h2>${esc(n)}的慢钟</h2><small>钟匠 · ${['旁听','学徒','校时员','制钟师','师傅'][a.trade]}　手艺 ${a.mastery}</small>
 ${m?`<h3>${m[0]}</h3><div>${m[2]}${bar(a.mastery,m[1])}<small>手艺 ${a.mastery} / ${m[1]} · ${title('shop')}里要有工作台，配鲸油灯更快。${a.trade?'铺面至少二级。':''}${a.trade===3?'还需要工匠街。':''}</small></div>${btn('a:order','交付 · 收 12 '+esc(s.rules.economy.currency),'main',a.mastery<m[1])}`:'师徒夜课已开放，师傅到访时增收 6 '+esc(s.rules.economy.currency)+'。'}
 ${a.orders.map(v=>`<p class="lead">${esc(v)}</p>`).join('')}</article>
 <article><h3>${ranks[a.rank]} · 议事厅</h3><b>公帑 ${a.budget}　到访 ${a.visits}　营业 ${a.service}</b><small>${['再累积到 3 人次开灯市','6 人次与首单交付后开工匠街','12 人次、三处营业与两单交付后开外港学区','已通往外港'][a.rank]}</small>
 ${Object.entries(laws).map(([k,v])=>btn('law:'+k,`<b>${a.law===k?'✓ ':''}${v[0]}</b><br><small>${v[1]}</small>`,'left',a.rank<1||a.budget<3||!!a.law)).join('')}<small>灯市开放后花 3 公帑，二选一，下一班生效。</small></article></div></div>`
}
function medals(){
 let a=s.track,t=r.visit
 return `<div class="cols"><article><h2>星印簿</h2>${Object.entries(prizes(s)).map(([k,[label,n,m,reward,note,metric]])=>`<section><div class="row"><h3>${a.earned[k]?'✦':'◇'} ${esc(label)}</h3><small>${n} / ${m}</small></div>${bar(n,m)}<p>${metric||['累计来访','听课习得','战胜守门偶','师徒委托'][Object.keys(prizes(s)).indexOf(k)]} · ${esc(note)}</p><div class="row"><small>${a.earned[k]?'第 '+a.earned[k].when+' 班达成':'进行中'}</small>${btn('claim:'+k,a.claimed[k]?'已领取':'领取 '+reward+' '+esc(s.rules.economy.currency),'mini',!a.earned[k]||!!a.claimed[k])}</div></section>`).join('')}</article>
 <article class="tint"><h2>夜船的留声机</h2><p>${a.ship?'靠岸了。去街巷选一处家具位，就能把留声机摆进去。':'船夫捎了一台留声机，里头存着上个港口的笑声。'}</p><b>${s.town.visits} / ${t.threshold} 人次　每班 ${t.chance}%</b><small>${t.pity?'第 '+t.pity+' 班保底，从够人数的那一班起算。':'无保底。'}来访和故事投骰各用一组随机数。</small>
 ${a.audit.length?a.audit.slice(-10).map(v=>`<div class="row strip"><small>第 ${v.at} 班</small><span>${v.guaranteed?'保底靠岸':v.n+' / 100'}</span><b>${v.ok?'到了':'未到'}</b></div>`).join(''):'<small>还没到判定的时候。</small>'}${btn('tab:0','去街巷')}</article></div>`
}
function battle(){
 let b=s.battle,active=b?.status==='fighting'
 return `<div class="cols"><article class="tint"><h2>守门的发条偶</h2>${active?`<b>回合 ${b.round}　${g.forecast(s)}</b><div>木偶　${b.enemy} / 18　${b.soft?'松甲还剩 '+b.soft+' 回合':''}${bar(b.enemy,18)}</div><div>你　${b.hp} 生命　${b.stam} / 5 体力${bar(b.hp,14)}</div><p>${b.last}</p><div class="pair">${[['hit','直击 −1',1],['guard','格挡 +1',0],['beat','借拍 −2',2],['break','拆簧 −1',1],['rest','喘息 +3',0],['leave','退场',0]].map(([k,t,n])=>btn('move:'+k,t,'',n>b.stam||s.skills[k]===0||k==='guard'&&b.guard)).join('')}</div>`:
 `<p>${s.won?'木偶朝空座位行了第二次礼。你得到 36 '+esc(s.rules.economy.currency)+'，本界检定技能提高 5。':b?.status==='lost'?'它扶住你，又把帽子戴回去了。可以再试一次。':'木偶每四拍重复一组动作。看清它的预备动作，挑一拍出手。'}</p>${s.quest?btn('tab:0','先决定要不要上课'):btn('a:duel',s.won?'已获胜':'向木偶行礼','main',s.won)}`}</article>
 <article><h3>招式</h3><p>直击基础 4 点，随等级和装备提升。格挡免伤，不能连用。喘息只回体力。木偶架盾时抵挡 4 点。</p><p>借拍 · ${s.skills.beat} / 5　受击时返还对手的伤害再加熟练，空等会浪费一回合。</p><p>拆簧 · ${s.skills.break} / 5　穿盾打 1 加熟练，之后两次行动趁松甲追击可多打 2 点。</p><small>在街巷添家具，和故事里的人一起学。${s.meal?'夜宵摊给下次对练额外 2 点生命。':''}</small></article></div>`
}
function dice(){
 const x=s.pending
 return `<div class="cols"><article><h2>下一投 · 第 ${s.pool.count+1} 枚</h2><small>预投十组百分骰，轮到时才揭开。职业技能 ${Math.min(95,g.skill[s.p.job]+(s.won?5:0))}，用完自动补十组。</small>
 ${x?`<h3>${x.title}</h3><p>所需点数 ≤ ${Math.floor(x.skill/x.diff)}，奖惩 ${x.mod}。</p><div class="pair">${btn('a:cancel','取消，不耗骰')}${btn('a:resolve','揭开骰子','main')}</div>`:
 `<div class="pair">${field('难度',opts('diff',diff,{1:'常规',2:'困难',5:'极难'}))}${field('奖惩骰',opts('mod',mod,{'-2':'罚二','-1':'罚一',0:'无',1:'奖一',2:'奖二'}))}</div>${btn('clue',s.checked?'本界证据已检定':g.worlds[s.p.world].risk,'main',s.checked)}${btn('training','沙盘练习 · 也耗一枚')}`}
 <small>简化百分骰。奖惩骰共用个位，普通、困难、极难取技能全值、二分之一、五分之一。未实现对抗和大成功、大失败。</small></article><article><h3>已用的骰子</h3>${s.checked?`<p class="lead">${s.found?g.worlds[s.p.world].find:g.worlds[s.p.world].cost}</p>`:''}
 ${s.checks.slice(-10).reverse().map(v=>`<section><small>第 ${v.no} 枚 · ${v.title}</small><p>${v.scores.join(' / ')} → ${v.n}　目标 ≤ ${v.target}</p><b class="${v.ok?'win':'loss'}">${v.ok?'通过':'未通过'} · ${v.level}</b></section>`).join('')||'还没有判定。'}</article></div>`
}
function journal(){
 const d=g.dossier(s.p)
 return `<div class="cols"><article><h2>第 ${s.visit} 站 · ${d.world}</h2><p class="lead">${d.intro}</p><b>${d.clock}</b><p>${d.goal}</p><p>${d.bond}</p>${field('写给下一站的寄语',input('memo',s.memo,'text',100))}
 ${s.mode?btn('next','抽取下一界','main',!!s.quest):'<small>定居模式不跨界。</small>'}<small>本页不自动保存。跨界只保留旅人、性格和手记。无限流再带走招式。${s.quest?'请先决定本班要不要上课。':''}</small>
 ${s.history.map(x=>`<div class="list"><b>${x.title} · ${x.role}</b>${esc(x.memo)}</div>`).join('')}${btn('restart','重开一局','mini')}</article>
 <article><h3>故事可读的近况 · 本地预览</h3><pre>${esc(JSON.stringify(g.context(s),null,2))}</pre><details><summary>回顾本界已发生的事</summary>${s.notes.map(t=>`<section>${esc(t)}</section>`).join('')}</details></article></div>`
}
const icon=`<svg width="29" height="32" viewBox="0 0 30 32" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 20q13 14 26 0M6 21q9 7 18 0M15 2Q14 12 6 15q8 1 9 8 1-7 9-8-8-3-9-13z" fill="currentColor"/><path d="m3 4 4 4m16 0 4-4M6 12H1m28 0h-5M15 28v3"/></svg>`
function pickTool(m){
 const t=s.rooms[roomAt()]
 view.tool=m;view.ri=undefined;view.pending=[]
 if(m==='house'){
  if(!valid(view.p)||!appropriate(view.p))view.p=[7,6]
  view.dir=2
 }
 if(m==='walk')view.p=s.map.hero
 if(m==='furnish'&&t){
  const j=t.items.findIndex(k=>!k)
  view.p=foot(t)[Math.max(0,j)]
  view.fix=t.type==='shop'?'lamp':t.type==='tea'?'oven':'bell'
 }
}
function appropriate(p){try{checkLot(s,p,2);return true}catch{return false}}
function editTarget(target){
 view.target=target;view.key=fields(s,target)[0].key
 changeTab(6)
}
function propertyValue(){
 const q=getRows().find(x=>x.key===view.key),el=document.querySelector('[data-id=editval]')
 const val=!el?q.value:typeof q.value==='number'?Number(el.value):el.value
 return [val,q]
}
function changeField(commit){
 const [value,q]=propertyValue(),temp=structuredClone(s)
 const text=commit?$('description').value:''
 bind(temp,view.target,q.key,value,text,$('publish').checked)
 if(commit){
  undos.push({s,tab,room,slot,view:structuredClone(view)})
  if(undos.length>35)undos.shift()
  s=temp;options.changed();s.rev++;draft={...s.p};notice('已更新「'+q.label+'」')
 }else{
  const words=fields(temp,view.target).find(x=>x.key===q.key).words
  const ref=view.target[0]==='person'?s.map.actors[view.target[1]]:view.target[0]==='room'?s.rooms[view.target[1]]:null
  const saved=ref?.senses?.[q.key]?.['v'+value]
  $('auto').textContent=words;$('description').value=saved||'';$('description').placeholder=words
  if($('face'))portrait($('face'),temp.map.actors[view.target[1]])
 }
}
function buttons(k,x){
 if(!s)return
 const i=roomAt(),t=s.rooms[i],j=t?foot(t).findIndex(p=>xy(p)===xy(view.p)):-1
 if(k==='tool')pickTool(x)
 if(k==='zoom')view.zoom=!view.zoom
 if(k==='grid')view.grid=!view.grid
 if(k==='reloc'){view.tool='move';view.ri=i;view.dir=t.dir;view.p=t.pos}
 if(k==='turn')view.dir=(view.dir+1)%4
 if(k==='lot'){
  if(view.tool==='move')act('relocate',[i,view.p,view.dir])
  else{
   let n=s.rooms.findIndex(t=>!t);if(n<0)n=s.rooms.length
   act('build',[n,view.plan,view.p,view.dir])
  }
  pickTool('inspect')
 }
 if(k==='floor')view.p=foot(t)[+x]
 if(k==='buy')act('put',[i,j,view.fix])
 if(k==='carry'){view.from=[i,j];view.tool='carry'}
 if(k==='drop'){act('transfer',[...view.from,i,j]);view.tool='furnish'}
 if(k==='unfit'&&confirm('撤下家具，不退回原价。可以撤回这一步。'))act('unfit',[i,j])
 if(k==='bulldoze'&&confirm('移除整栋铺面和屋内家具，不返还费用。可以撤回这一步。'))act('demolish',i)
 if(k==='home'){act('walk',dock);view.p=dock}
 if(k==='photo'){
  const out=document.createElement('canvas'),can=document.createElement('canvas')
  can.width=W;can.height=H;draw(can,s,{...view,p:[0,0],tool:'photo',grid:false,ri:-1},art,0)
  out.width=W*3;out.height=H*3
  const ctx=out.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(can,0,0,out.width,out.height)
  const link=document.createElement('a');link.href=out.toDataURL();link.download='Tisya-Quay.png';link.click()
 }
 if(k==='person')editTarget(['person',+x])
 if(k==='desc')editTarget(x==='room'?['room',i]:x==='inside'?['inside',i,j]:['prop',xy(view.p)])
 if(k==='property')view.key=x
 if(k==='saveprop')changeField(true)
 if(k==='baseline'){baseMap=structuredClone(s);view.delta=true;notice('已记下。可回到街区进行修改。')}
 if(k==='delta')view.delta=!view.delta
 if(k==='copy'){
  const str=$('packet').textContent
  const fallback=()=>{const rg=document.createRange();rg.selectNodeContents($('packet'));getSelection().removeAllRanges();getSelection().addRange(rg);notice(document.execCommand('copy')?'已复制':'已选中，请手动复制')}
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(str).then(()=>notice('已复制')).catch(fallback)
  else fallback()
 }
}
function point(e){
 const rect=$('scene').getBoundingClientRect()
 const X=(e.clientX-rect.left)*W/rect.width,Y=(e.clientY-rect.top)*H/rect.height
 const sel=view.tool==='inspect'&&[...view.hits].reverse().find(z=>Math.abs(X-z.x)<=z.w&&Math.abs(Y-z.y)<=z.h)
 return sel?sel.p:hit(X,Y)
}
function applyPoint(p,batch){
 if(!valid(p))return
 const m=view.tool
 view.p=p
 if(m==='walk')act('walk',p)
 if(['plant','erase','road'].includes(m))act('paint',[m==='plant'?view.decor:m,batch||[p]])
}
function addStroke(p){
 if(!valid(p))return
 let a=view.pending.at(-1)
 if(!a){view.pending=[p];return}
 let [x,y]=a
 const add=q=>{if(!view.pending.some(n=>xy(n)===xy(q)))view.pending.push(q)}
 while(x!==p[0]){x+=Math.sign(p[0]-x);add([x,y])}
 while(y!==p[1]){y+=Math.sign(p[1]-y);add([x,y])}
}
document.addEventListener('pointerdown',e=>{
 if(e.target.id!=='scene'||!s||tab!==0||!e.isPrimary)return
 const p=point(e)
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,stroke:view.tool==='road'&&!view.zoom}
 e.target.setPointerCapture(e.pointerId)
 if(gesture.stroke){view.pending=[];addStroke(p);paint()}
})
document.addEventListener('pointermove',e=>{
 if(!gesture||gesture.id!==e.pointerId||!$('scene'))return
 const p=point(e)
 if(gesture.stroke){addStroke(p);paint()}
 if(valid(p))$('read').textContent=(gesture.stroke?'铺路至 ':'指向 ')+at(p)
})
document.addEventListener('pointercancel',()=>{gesture=null;view.pending=[];paint()})
document.addEventListener('pointerup',e=>{
 if(!gesture||gesture.id!==e.pointerId||!$('scene'))return
 const g=gesture;gesture=null
 if(!g.stroke&&Math.abs(e.clientX-g.x)+Math.abs(e.clientY-g.y)>10)return
 const p=point(e)
 if(g.stroke)addStroke(p)
 const batch=view.pending;view.pending=[]
 try{applyPoint(p,g.stroke?batch:null)}catch(err){notice(err.message)}
 render()
})
document.addEventListener('keydown',e=>{
 if(!s||tab!==0||e.target.id!=='scene')return
 const d={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key]
 if(d){e.preventDefault();const q=step(view.p,d);if(valid(q))view.p=q;paint();$('read').textContent=at(view.p)}
 if(e.key==='Enter'){e.preventDefault();try{applyPoint(view.p);render();$('scene').focus()}catch(err){notice(err.message)}}
})
let movement=[],animation=0
function stopTravel(){
 cancelAnimationFrame(animation);movement=[]
}
function animate(before,after){
 stopTravel()
 if(matchMedia('(prefers-reduced-motion: reduce)').matches||tab!==0)return
 const routes=travelRoutes(before,after)
 if(!routes.some(Boolean))return
 let start=performance.now(),last=0
 function tick(now){
  if(s!==after||tab!==0||document.hidden){stopTravel();paint();return}
  if(now-last<65){animation=requestAnimationFrame(tick);return}
  last=now
  const v=Math.min(1,(now-start)/1150)
  movement=routes.map(route=>{
   if(!route||v===1)return null
   const n=v*(route.length-1),i=Math.floor(n),a=screen(route[i]),b=screen(route[i+1])
   return a.map((p,k)=>Math.round(p+(b[k]-p)*(n-i)))
  })
  paint()
  if(v<1)animation=requestAnimationFrame(tick)
  else stopTravel()
 }
 animation=requestAnimationFrame(tick)
}
function drawItemTools(){
 for(const el of document.querySelectorAll('#root [data-pixel-icon]')){
  const id=el.dataset.pixelIcon,spec=iconSpec(id),art=partBook()?.icons?.[id]
  const button=document.createElement('button')
  button.type='button';button.className='item-canvas'
  const canvas=composite(document.createElement('canvas'),spec.create(art),-1,spec)
  button.append(canvas,document.createTextNode('绘制'))
  button.onclick=()=>pixelDesk(art,(f,book)=>{
   book.icons={...book.icons,[id]:f};storeParts(book);render()
  },spec,partBook())
  el.append(button)
  if(art?.note){const caption=document.createElement('small');caption.textContent=art.note;el.append(caption)}
 }
 const figure=$('wornPreview')
 if(figure&&currentTeam?.[seat])showFigure(figure,art.figures?.[seat]||drawActor(currentTeam[seat]))
}
function paint(){
 if($('scene')){if(s)draw($('scene'),s,view,art,frame,movement);else scene($('scene'),draft,s,r,{...look,image:art.hero},art,frame)}
 if($('face')&&s&&art.figures?.[view.target[1]])showFigure($('face'),art.figures[view.target[1]])
 else if($('face'))portrait($('face'),s?s.map.actors[view.target[1]]:{...look,image:art.hero})
}
function blocked(){return s?.pending?4:s?.battle?.status==='fighting'?3:-1}
function render(){
 art.figures=s?currentTeam?.map((p,i)=>dressed(p,i)?.image||drawActor(p)):null
 reviewed=null
 const scroll=$('pan')?.scrollLeft
 if(!s&&tab===0)part='hero'
 const [,,panel,gold,mint]=palette(r),st=document.documentElement.style
 Object.entries({night:palette(r)[1],panel,gold,mint}).forEach(([k,v])=>st.setProperty('--'+k,v))
 let w=g.worlds[draft.world],a=s?.town
 const top=`<header><div><div class="eyebrow">缇斯亚　/　街区经营　·　${esc(s?.locale?.city||w.title)}</div><h1>${icon}${esc(s?.locale?.landmark||g.houseLabels[draft.world])}</h1></div>
 ${s?`<div class="stack compact" style="text-align:right"><span class="gold">◆ ${s.coins} ${esc(s.rules.economy.currency)}</span><small>${esc(core.name)}　·　情谊 ${s.bond}</small></div>`:`<b>新旅人</b>`}</header>`
 if(!s)$('root').innerHTML=top+(restart?btn('resume','取消重开，回到本局'):'')+`<figure><canvas id="scene" width="276" height="128"></canvas></figure><nav>${old?'下一界预览':tabrow(tabNames,tab,'tab')}</nav>${[traveler,fate,workshop][tab]()}`
 else{
  const tabs=['街区','档案','技能','居民','成就','账本','对练','投骰','旅记','AI 资料']
  $('root').innerHTML=top+`<nav class="topnav">${btn('tab:8','旅人',tab===8?'on':'')+btn('tab:11','装备',tab===11?'on':'')}${[0,6,10,1,2,9,3,4,5,7].map((k,i)=>btn('tab:'+k,k===6&&tab===6&&view.target[0]!=='person'?'描述':tabs[i],tab===k?'on':'')).join('')}</nav>
  ${tab===11?loadoutPanel(s,seat,btn,esc):tab===10?actorPanel(s,seat,seat?tagFacts(seat):g.playProfile(s,tagFacts()),btn,esc,bar):tab===9?ledger(s,g.playProfile(s,tagFacts()),btn,esc,bar,!!undos.length):tab===8?travelerPage(s,btn,esc,bar):[city,residents,medals,battle,dice,journal,binding,output][tab]()}
  <footer><span>当前聊天　·　手动保存</span><div class="flex mini">${tab!==0?btn('undo','↶ 撤回','',!undos.length):btn('photo','导出街景')}${btn('restart','新开局 / 造物')}</div></footer>`
 }
 if(tab===11||tab===8)drawItemTools()
 if($('pan')){
  if(view.zoom)$('pan').scrollLeft=scroll||($('pan').scrollWidth-$('pan').clientWidth)/2
  $('scene').style.touchAction=view.tool==='road'&&!view.zoom?'none':'auto'
 }
 paint()
}
const changeTab=i=>{if(blocked()>=0&&blocked()!==i)throw Error('请先结束当前对练或检定');tab=i;window.scrollTo(0,0)}
function act(k,x){
 const affected=k==='gear'||k==='ability'||k==='wait'||k==='event'||k==='resolve'||k==='move'||k==='life'||!!s.rules.systems?.actions[k]||Object.values(s.rules.systems?.triggers||{}).some(t=>t.on.includes(k))
 // Lazily project each resident's own approved fields once per command.
 const profiles=new Map()
 const resident=i=>{
  if(!profiles.has(i))profiles.set(i,tagFacts(i+1))
  return profiles.get(i)
 }
 const before=s,ns=g.advance(s,k,x,s.rev,{...(s.flow&&affected?tagFacts():{}),resident})
 flowCode='OK'
 undos.push({s,tab,room,slot,view:structuredClone(view)});if(undos.length>35)undos.shift()
 s=ns;options.changed()
 if(k==='shift'&&s.quest)changeTab(0)
 if(['shift','walk'].includes(k))animate(before,s)
 if(k==='shift'&&tab!==0)notice('已到第 '+s.shifts+' 班 · '+ranks[s.town.rank])
 if(['put','up','claim','law','order'].includes(k))notice(s.last)
 if(k==='move'&&s.battle.status!=='fighting')notice(s.last)
}
function download(){
 const url=URL.createObjectURL(new Blob([stringify(validate(r))],{type:'text/yaml;charset=utf-8'}))
 let a=document.createElement('a');a.href=url;a.download='night-school.yaml';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function parseRules(t){
 if(t.length>48000)throw Error('请只用普通 YAML，无别名或标签，限 48000 字')
 try{
  const doc=parseDocument(t,{merge:false})
  if(doc.errors.length||doc.warnings.length)throw Error()
  visit(doc,(_,n)=>{if(isAlias(n)||n?.tag||n?.anchor)throw Error()})
  return doc.toJS({maxAliasCount:0})
 }catch{throw Error('YAML 解析失败，请检查格式')}
}
function click(k,x,y){
 // Ignore a queued click from the previous panel, even after the new town rendered.
 if((k==='start'&&s)||(k==='restart'&&!s))return
 stopTravel()
 $('toast').hidden=true
 if(k==='resume'&&restart){s=restart;restart=null;loadState(s);render();return}
 if(k==='register')return
 if(k==='tab'){seat=0;changeTab(+x);if(tab===6){view.target=['person',0];view.key='hair'}}
 buttons(k,x)
 if(k==='copy'||k==='photo')return
 if(k==='mode')mode=+x
 if(k==='site')site=x
 if(k==='economy')r.economy={...catalogRules.economy,...[{}, {era:'王历',currency:'银铢',days:28,months:13,price:140,growth:80},{era:'校历',currency:'学分',days:30,months:12,price:70,growth:150}][+x]}
 if(k==='newsite'){
  let n=1;while(Object.hasOwn(r.sites,'x_shop'+n))n++
  site='x_shop'+n
  r.sites[site]={...extraSite,title:'新店'+n,badge:'初见'+n,goal:1,metric:'visits',activity:'过来坐坐'}
 }
 if(k==='actor')actor=+x
 if(k==='lock')locks[x]=!locks[x]
 if(k==='rollall')draft=g.draw(draft,locks,'',old?.p.world??-1)
 if(k==='randomhero'){
  core.name=names[Math.floor(Math.random()*names.length)]
  look.cut=Math.floor(Math.random()*3);look.hat=Math.floor(Math.random()*4);delete art.hero
  look.hair=['#653336','#f4dfb8','#80566b','#bec8df'][Math.floor(Math.random()*4)]
  look.coat=['#497c83','#c24f49','#627db2','#83518c'][Math.floor(Math.random()*4)]
 }
 if(k==='clearhero'||k==='clearpart'){epoch++;delete art[k==='clearhero'?'hero':part]}
 if(k==='reset'){site='hall';part='hero';r=structuredClone(catalogRules);epoch++;Object.keys(art).forEach(k=>delete art[k])}
 if(k==='export'){download();return}
 if(k==='import'){
  const obj=parseRules($('yaml').value)
  r=validate(obj);flowCode='OK';site='hall';part='hero';notice('已应用这份世界规则')
 }
 if(k==='start'){
  if(restart&&!confirm('启程将替换本局经营进度，像素地图保留。要继续吗？'))return
  options.changed();
  s=seed(g.open(draft,core,mode,old,{},r),old);old=null;room=0;slot=1;undos=[];changeTab(0);restart=null;s.locale=s.visit===1?locale:null;returnTeam(currentTeam);currentTeam[0].values.pronouns=core.pronoun;currentTeam[0].values.long_term_goals=core.wish
 }
 if(k==='jump'){$('available-actions').scrollIntoView({block:'start'});return}
 if(k==='free')act('free',s.town.free===false)
 if(k==='agency')act('agency',!s.town.agency)
 if(k==='drive'){
  const edits=[...$('root').querySelectorAll('[data-drive]')].filter(el=>el.dataset.drive.split(':')[0]===x&&el.value!==el.defaultValue)
  if(!edits.length){notice('还没有改动');return}
  act('drive',edits.map(el=>[...el.dataset.drive.split(':').map(Number),el.valueAsNumber]))
  notice('已采用，下一班按实际条件选择行动')
 }
 if(k==='seat'&&Number.isInteger(+x)&&+x>=0&&+x<=3)seat=+x
 if(k==='allGear')changeTab(11)
 if(k==='gearDefaults'){act('appendActors',defaultAdditions(s));r=structuredClone(s.rules)}
 if(k==='gear')act('gear',[seat?'resident_'+seat:'player',x,y])
 if(k==='ability'){act('ability',x);notice(s.last)}
 if(k==='roster'){act('roster');r=structuredClone(s.rules)}
 if(k==='checkActors'){
  const field=$('actor-yaml'),patch=parseRules(field.value)
  appendActors(s,patch)
  reviewed={s,field,text:field.value,patch}
  $('actor-review').textContent=patchSummary(patch)
  document.querySelector('[data-key="commitActors"]').disabled=false
  return
 }
 if(k==='commitActors'){
  if(reviewed?.s!==s||reviewed.field!==$('actor-yaml')||reviewed.text!==$('actor-yaml').value)throw Error('请重新预览')
  act('appendActors',reviewed.patch)
  r=structuredClone(s.rules)
  notice('已登记，保存本局后保留')
 }
 if(k==='event')act('event',x)
 if(k==='wait')act('wait')
 if(k==='clock')act('clock',!s.flow.time)
 if(k==='activate'){act('activate');r=structuredClone(s.rules)}
 if(k==='scene')view.brief=!view.brief
 if(k==='life')act('life',y?x+':'+y:x)
 if(k==='a'){act(x,y===undefined?undefined:Number(y));if(x==='shift')pickTool('inspect')}
 if(['law','move','claim'].includes(k))act(k,x)
 if(k==='training'||k==='clue')act('propose',[k,diff,mod])
 if(k==='undo'&&undos.length){
  options.changed();const u=undos.pop();s=u.s;r=structuredClone(s.rules);flowCode='OK';draft={...s.p};tab=u.tab;room=u.room;slot=u.slot;view=u.view;view.pending=[];notice('已撤回，随机结果随进度还原')
 }
 if(k==='next'){options.changed();locks={persona:true};draft=g.draw(s.p,locks,'',s.p.world);old=s;s=null;changeTab(1)}
 if(k==='back'){s=old;old=null;draft={...s.p};changeTab(5)}
 if(k==='restart'&&confirm('重新选择世界规则和旅人？启程后将替换经营进度。')){restart=s;s=null;old=null;locks={};undos=[];changeTab(0)}
 render()
 if(k==='event')$('available-actions').scrollIntoView({block:'start'})
}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-key]')
 if(!b||b.disabled)return
 try{click(...b.dataset.key.split(':'))}catch(e){
  if(['ACTOR_LOCKED','ACTOR_RULE','ACTOR_DATA','FLOW_LOCKED','FLOW_RULE','FLOW_DATA','TIME_LIMIT','TIME_POINT','TIME_EVENT','BALANCE_SHORT','BALANCE_VALUE','BALANCE_CAPACITY'].includes(e.code))flowCode=e.code
  notice(e.message)
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='actor-yaml'){
  reviewed=null
  $('actor-review').textContent=''
  document.querySelector('[data-key="commitActors"]').disabled=true
 }
 let k=e.target.dataset.id
 if(['name','pronoun','wish'].includes(k)){core[k]=e.target.value;if(k==='name')document.querySelector('[data-key=start]').disabled=!core.name.trim()}
 if(['hair','skin','coat'].includes(k)){look[k]=e.target.value;paint()}
 if(k==='memo'&&s){s.memo=e.target.value;options.changed()}
})
async function loadImage(el){
 const f=el.files[0],k=tab===0?'hero':part,here=++epoch
 if(!f)return
 if(f.size>163840||f.type!=='image/png')throw Error('请选择 160 KB 以内的 PNG')
 const d=new DataView(await f.slice(0,24).arrayBuffer())
 if(d.byteLength<24||d.getUint32(0)!==0x89504e47||d.getUint32(16)>256||d.getUint32(20)>256)throw Error('PNG 尺寸限制 256 × 256')
 let im=new Image(),url=URL.createObjectURL(f)
 try{im.src=url;await im.decode();if(epoch===here&&!s&&!old){art[k]=im;paint();notice('已替换本地部件')}}finally{URL.revokeObjectURL(url)}
}
document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='image'){loadImage(el).catch(e=>notice(e.message));return}
 const id=el.dataset.id
 if(!id||['name','pronoun','wish','memo','hair','skin','coat'].includes(id))return
 const [k,v]=id.split('.'),val=el.value
 try{
  if(s&&k==='projection'){act('life','view-'+val);render();return}
  if(s&&['plan','decor','fix','range','form'].includes(k)){view[k]=val;render();return}
  if(k==='cast'){editTarget(['person',+val]);render();return}
  if(k==='editval'){changeField(false);return}
  if(k==='pick'){
   const q={...draft,[v]:v==='world'?Number(val):val}
   if(!g.valid(q)){
    if(locks.job)throw Error('锁定的身份不适用于这里')
    q.job=g.options('job',q)[0]
   }
   if(!g.valid(q))throw Error('无效组合')
   draft=q
  }
  if(['cut','hat'].includes(k))look[k]=+val
  if(k==='part'){part=val;return}
  if(k==='diff')diff=+val
  if(k==='mod')mod=+val
  if(['theme','colors','room','npc','medal','visit','economy'].includes(k)){
   let a=structuredClone(r)
   if(k==='theme')a.theme=val
   else (k==='room'?a.sites[site]:k==='npc'?a.residents[actor]:a[k])[v]=el.type==='number'?el.valueAsNumber:val
   r=validate(a)
   if(el.tagName==='INPUT'&&k!=='colors'){
    $('yaml').value=stringify(r);paint()
    if(v==='name'||v==='title')document.querySelectorAll('[data-key^="actor:"],[data-key^="site:"]').forEach(b=>{let [prefix,j]=b.dataset.key.split(':');b.textContent=prefix==='actor'?r.residents[j].name:r.sites[j].title})
    return
   }
  }
  render()
 }catch(e){notice(e.message);render()}
})

// The town sprites have fewer poses. A compact pose is not written back over
// a more detailed design unless it actually changed in the town editor.
const visual=['hair','eye','skin','coat','cut','hat','dress']
let currentTeam,restart=null,poses=[],locale=null
function loadState(data){
 checkFlow(data);s=data;draft={...s.p};core={...s.core};mode=s.mode;r=validate(s.rules)
 old=null;view=initUI();tab=blocked()<0?0:blocked();site='hall'
 Object.assign(look,s.map.actors[0])
 poses=structuredClone(s.map.actors)
}
export function initTown(data,team,plan){
 if(data){loadState(data);restart=null}
 else if(team===currentTeam&&(s||restart))syncTeam(team,plan)
 else {restart=null;s=seed(g.open(draft,core,mode,null,{},r));syncTeam(team,plan)}
 currentTeam=team
 const [,,panel,gold,mint]=palette(r)
 Object.entries({night:palette(r)[1],panel,gold,mint}).forEach(([k,v])=>document.documentElement.style.setProperty('--'+k,v))
}
export function saveTown(){return structuredClone(s)}
export function editingTown(){return !s}
export function syncTeam(team,plan){
 if(!s)return
 currentTeam=team
 locale=plan?.generated?{city:plan.city,landmark:plan.landmark}:null
 s.locale=s.visit===1?locale:null
 const h=team[0].values
 core.name=h.name
 if(h.pronouns)core.pronoun=h.pronouns
 if(h.long_term_goals)core.wish=h.long_term_goals
 s.core={...core}
 team.forEach((p,i)=>{
  if(i)s.town.people[i-1].name=p.values.name
  for(const key of visual){
   const n=choices[key]?.length
   s.map.actors[i][key]=n?p.look[key]%n:p.look[key]
  }
 })
 Object.assign(look,s.map.actors[0])
 poses=structuredClone(s.map.actors)
}
export function returnTeam(team){
 if(!s)return
 team.forEach((p,i)=>{
  const a=s.map.actors[i]
  for(const k of visual)if(a[k]!==poses[i]?.[k])setLook(p,k,a[k])
  p.values.name=i?s.town.people[i-1].name:s.core.name
 })
 poses=structuredClone(s.map.actors)
}
export function showTown(section,plan){
 if(section==='rules'){
  restart=s;s=null;old=null;locks={};tab=2
 }else tab=blocked()>=0?blocked():section==='hero'?8:0
 render()
}

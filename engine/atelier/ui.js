import {genesisPanel} from './genesis-panel.js'
import {levelContext,rectangle} from './floor-links.mjs'
import {entrances,storeys,floorPanel,materialsFor} from './floor-panel.js'
import {addFloor,switchFloor} from './atlas.mjs'
import {createSalon,prepareAssets} from './salon.js'
import {connectParts,dressed,partsForEquipment,knownGear} from './quay.js'
import {appearanceLine,shareParts,publicGrid,publicLife} from '../workshop-material.mjs'
import {growLayer} from './layout.mjs'
import {layoutEditor} from './layout-editor.js'
import {mountEnrollment} from './enroll.mjs'
import {showTown,saveTown,initTown,syncTeam,returnTeam,editingTown} from './quay.js'
import {setField} from './design.mjs'
import {setup,studio} from './studio.js'
import {displayName} from './atlas.mjs'
import {toCast,names,professions} from './design.mjs'
import {poster} from './poster.mjs'
import {atlas,brief,valid,size,locateStory,packAtlas,obj,select,at,ground,tiles,kindName,edit,enter,exitTo,current,route,peek,undo,defs,floors,kit} from './atlas.mjs'
import {draw,mini,point,pan,zoom,viewport,inverse,DX,DY} from './paint.mjs'
const $=k=>document.getElementById(k),root=$('atlas')
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const b=(op,text,cls='',off=false)=>`<button class="${cls}" data-q="${op}" ${off?'disabled':''}>${text}</button>`
const icon=(d,sz=19)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const icons={inspect:'M4 4 10 20 13 13 20 10Z M17 16l4 4',place:'m3 7 9-5 9 5-9 5ZM3 7v10l9 5 9-5V7M12 12v10',pave:'M2 8l10-5 10 5-10 5ZM2 12l10 5 10-5M2 16l10 5 10-5',move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',remove:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',star:'M12 1Q11 10 2 12q9 1 10 11 1-10 10-11Q13 10 12 1ZM4 2v4M2 4h4m13 14v4m-2-2h4',grid:'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18',home:'M3 10l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',back:'M20 12H4m6-7-7 7 7 7',locate:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M2 12h5m10 0h5M12 2v5m0 10v5m0-10h.1',pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0'}
const ico=k=>icon(icons[k])
const markChange=()=>options.changed()
let roster=[],rosterSeq=0
let design,before=null,batch=[],a=setup(options.data?.atlas??atlas()),mode='inspect',choice='',moving=null,grid=false,fold=false,dialog='',timer,scene,raf,stroke=[],cast=toCast(a.team)
prepareAssets(a)
const M=()=>current(a)
const enrollment=mountEnrollment(document,options,i=>a.team[i])
export const locked=()=>enrollment.locked()
const toolNames={inspect:'查看',place:'放置',pave:'铺设',move:'移位',remove:'移除'}
const toast=t=>{clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,2300)}
const save=(name,url)=>{const el=document.createElement('a');el.download=name;el.href=url;el.click()}
const reset=()=>{mode='inspect';moving=null;dialog='';choice='';stroke=[]}
const center=(p=M().pick)=>{const m=M();viewport(m);pan(m,p.x,p.y)}
function safe(fn){try{fn()}catch(e){toast(e.message)}}
function applyEdit(...args){const v=edit(...args);markChange();return v}
function aim(m,x,y){select(m,x,y);center()}
function redraw(){
 if(root.hidden||!$('atlasMap'))return
 const m=M()
 scene=draw($('atlasMap'),m,{grid:grid||mode!=='inspect',flat:mode==='stamp'||mode==='pave'||mode==='place'||mode==='move',stroke,art:art.lookup,cast:cast.colors})
 if($('minimap'))mini($('minimap'),m)
 const label=$('liveXY')
 if(label)label.textContent='X '+Math.round(m.cam.x)+'　Y '+Math.round(m.cam.y)
}
function schedule(){if(raf)return;raf=requestAnimationFrame(()=>{raf=0;redraw()})}
function currentPanel(){
 const m=M(),o=obj(m),t=tiles[ground(m,m.pick.x,m.pick.y)],sub=mode==='inspect'?peek(a):null
 const open=!!o?.inside
 const caption=displayName(a,o)||t
 let actions=''
 if(mode==='inspect'){
  actions=`<div class="focusline"><div class="grow"><span class="caption">${t}　·　${at(m.pick)}</span><h2>${E(caption)}</h2></div>${open?b('enter',m.kind==='world'?'进入城市　›':'进入布局　›','main'):o&&o.k!=='guest'?b('attach','＋ 创建内部','outline'):!o?b('tool:place','＋ 布置','main'):b('studio:file','人物档案　›','main')}</div>
  ${entrances(a,b,E)}
  <p class="desc">${E(o?.k==='guest'?(cast.words[o.slot]?(cast.words[o.slot]+(o.desc!==defs.guest[1]?o.desc:'')):o.desc):o?.desc||'这格可以铺地或摆放新物件。')}</p>
  ${open?`<button data-q="enter" class="insidecard"><canvas id="preview" aria-label="下一层的实时缩略图"></canvas><span><small>${kindName[sub.kind]}　${size(sub)}</small><strong>${E(sub.title)}</strong><em>${Object.keys(sub.items).length} 件　·　展开 ›</em></span></button>`:''}
  ${o?`<div class="smallrow">${o.k==='guest'?b('studio:dress','外貌'):b('describe','名称与叙事')}${b('tool:move','移到别格')}${b('locate','定位')}</div>`:`<small>拖动画面平移，点小地图可跳转。</small>`}`
 }else if(mode==='stamp'){
  actions='<p>点中心格放置组合　'+batch.map(v=>defs[v.k][0]).join(' · ')+'</p>'+b('tool:inspect','完成')
 }else if(mode==='place'||mode==='pave'){
  const ids=mode==='place'?kit(m):[...floors(m),...(m.foundation?['void']:[])]
  actions=`<div class="row"><h3>${mode==='place'?'摆放物件':'更换地面'}</h3>${b('tool:inspect','完成','smallbtn')}</div>
  ${mode==='pave'?'<div class="pair">'+b('brush:line','连续铺设',area?'':'here')+b('brush:box','框选铺设',area?'here':'')+'</div>':''}
  <small>${mode==='place'?'点空格放置。带菱形的物件可以直接进入内部。':area?'从一角拖到对角，松开铺满框内。一次可整片撤回。':'在地图上拖动连续铺设。一次拖动可整笔撤回。'}</small>
  <div class="pieces">${ids.map(k=>b('choose:'+k,E(mode==='place'?defs[k][0]+(defs[k][2]?' ◇':''):tiles[k]),choice===k?'here':'')).join('')}</div>
  <small>${at(m.pick)}　${E(caption)}</small>`
 }else{
  actions=`<div class="row"><h3>${mode==='remove'?'移除物件':moving?'移到另一格':'选择要移的物件'}</h3>${b('tool:inspect','完成','smallbtn')}</div>
  <p class="desc">${mode==='remove'?'点要移除的物件。有关联布局的物件会再次询问。':moving?'带着「'+E(obj(m,moving).name)+'」和它的内部布局，点一格空地落下。':'点地图上的物件，再点一格空地。'}</p>`
 }
 return `<article class="focuscard">${actions}</article>`
}
function pop(){
 const m=M(),o=obj(m)
 if(!dialog)return ''
 let text='',name=''
 if(dialog==='newPlot'||dialog==='newLevel'){
  name=dialog==='newLevel'||o?.inside?'新增楼层':'开一张新地图'
  text=floorPanel(a,b,E,dialog==='newLevel')
 }else if(dialog==='layout'){name='整层布局';text=design.html()}else if(dialog==='gallery'){name='层级总览';text=gallery()}else if(dialog==='data'){
  const binding=options.player?.(),owner=binding?.database&&binding.dossierId
  const mode=owner&&a.share?.owner===owner?a.share.life:'off'
  const selected=a.share?.map===true
  const raw=[selected?publicGrid(a.path.map(k=>a.maps[k]))||'当前位置未公开，地图不发送。':'',...publicLife(saveTown(),mode)].filter(Boolean).join('\n')
  name='正文资料'
  text=`<small>保存到本聊天后，下一轮正文读取已勾选内容。只同步公开地图和指定旅人的状态。不会移动角色或代为结算。</small>
  <label class="check"><input id="storyMap" type="checkbox" ${selected?'checked':''}>地图 · 当前层和附近三格</label>
  <label>主控状态 · ${E(owner?binding.name||'已绑定':'请先登记主控')}<select id="storyLife" ${owner?'':'disabled'}>${['off','words','numbers'].map((v,i)=>'<option value="'+v+'" '+(v===mode?'selected':'')+'>'+['关闭','纯叙事','数值'][i]+'</option>').join('')}</select></label>
  <small>以当前存档的主控为准。换人后需重新指定。编辑器焦点只表示取景位置。</small>
  <details><summary>人物外形 · 按档案授权</summary><small>只给正文里的完整版和详细版人物。正式档案同类字段优先。换人时请重选。</small>
  ${a.team.map((p,i)=>{
   const match=a.share?.appearances?.find(r=>r.slot===i)
   const fields=match?.fields||[]
   const line=appearanceLine({look:p.look,fields})
   return `<label>${i?'同行 '+i:'主控'} · ${E(p.values.name)}
   <select data-link="${i}"><option value="">关闭</option>${roster.map(({id,name,identity},j)=>'<option value="'+(j+1)+'" '+(id===match?.dossier?'selected':'')+'>'+E(name+' '+(identity||'')+' · '+(j+1))+'</option>').join('')}</select></label>
   <div class="smallrow">${Object.entries(shareParts).map(([k,v])=>'<label class="check"><input type="checkbox" data-part="'+i+'" value="'+k+'" '+(fields.includes(k)?'checked':'')+'>'+v+'</label>').join('')}</div>
   <small>${E(line||'未选择外形')}</small>`
  }).join('')}</details>
  <pre id="aiText">${E(raw||brief(a,cast.words))}</pre><div class="row"><small>${raw?'待保存的正文资料':'仅本地预览，未开启正文同步'}</small>${b('copy','复制','main')}</div>`
 }else if(dialog==='describe'){
  name='名称与叙事'
  text=`<label>名称<input id="objName" value="${E(o.name)}" maxlength="18"></label><label>描述<textarea rows="4" maxlength="120" id="objDesc">${E(o.desc)}</textarea></label><label class="check"><input id="public" type="checkbox" ${o.hidden?'':'checked'}>在 AI 地图资料中显示</label><small>关闭后连同其中的内部布局一并隐藏。名称仍可在编辑地图上看到。</small>${b('saveDesc','应用','main')}`
 }else if(dialog==='goto'){
  name='跳到一格'
  text=`<div class="pair"><label>X · 1–${m.w}<input id="gotoX" min="1" max="${m.w}" type="number" value="${m.pick.x}"></label><label>Y · 1–${m.h}<input id="gotoY" min="1" max="${m.h}" type="number" value="${m.pick.y}"></label></div>${b('gotoOK','前往','main')}`
 }else if(dialog==='remove'){name='移除「'+o.name+'」';text=`<p>内部布局也会一同移走。可以撤回。</p>${b('removeOK','移除','main')}`}
 return `<div class="shade"><article class="modal" role="dialog" aria-modal="true" aria-label="${E(name)}"><div class="row"><h2>${E(name)}</h2>${b('close','关闭','smallbtn')}</div>${text}</article></div>`
}
function info(){
 const m=M(),items=Object.values(m.items)
 let list=m.kind==='city'?['o51,50','o46,50','o10,10','o90,80','o80,15','o10,85'].map(id=>items.find(o=>o.id===id)).filter(Boolean).map(o=>[o.x,o.y]):items.filter(t=>t.inside).map(t=>[t.x,t.y])
 if(m.home&&obj(m,m.home)?.inside&&!list.some(([x,y])=>x===m.home.x&&y===m.home.y))list.unshift([m.home.x,m.home.y])
 return `<article class="quickspots"><div class="row"><h3>本层地点</h3>${b('goto',ico('pin')+' 坐标','smallbtn')}</div><div class="destinations">${list.slice(0,12).map(([x,y])=>{let o=obj(m,{x,y});return o?b('pin:'+x+':'+y,E(o.name)+' <em>'+x+','+y+'</em>',m.pick.x===x&&m.pick.y===y?'here':''):''}).join('')}</div></article>`
}
function render(){
 if(writer.active())return
 const m=M(),stack=route(a),depth=stack.length-1,places=info(),job=professions[a.plan?.focus||0]
 root.innerHTML=`<header><div><div class="eyebrow">缇斯亚　/　世界工坊</div><h1>${icon(icons.star,26)}造物之旅</h1></div><div class="topactions">${b('genesis','写卡台','outline')+b('media','声画工坊','outline')+b('classic','街区经营','subtle')}${b('layout','整层布局','outline')+b('data','正文资料','outline')}</div></header>
 <div id="st-nav">${[['world','创世'],['dress','捏人'],['file','档案'],['orn','装点']].map(([k,t])=>b('studio:'+k,t)).join('')}</div>
 <div class="bread">${b('up','‹ 上层','up',!depth)}<div id="trail">${stack.map(({title},i)=>b('upTo:'+i,E(title),i===depth?'lit':'')+(i!==depth?'<i>›</i>':'')).join('')}</div>${b('gallery',ico('pave')+' 层级','smallbtn')}</div>
 <div class="atlasrow"><section class="leftmap">
 <div class="mframe"><div class="maphead"><span><b>${E(m.title)}</b><small>${size(m)}</small></span><span><small id="liveXY"></small>${b('fold',fold?'小地图':'收起小图','tiny')}</span></div>
 ${storeys(a,b,E)}
 <div class="stage"><canvas id="atlasMap" tabindex="0" aria-label="可拖动的等距地图，方向键选格，回车进入内部"></canvas>
 ${fold?'':`<canvas id="minimap" width="148" height="148" aria-label="本层小地图，点击跳转"></canvas>`}
 <div class="zoomtools">${b('plus','＋')}${b('minus','−')}${b('locate',ico('locate'))}</div>
 <div class="legend">${b('grid',ico('grid')+' 网格',grid?'here':'')}${b('goHome',ico('home'))}</div></div>
 <div class="maptools">${Object.entries(toolNames).map(([k,v])=>b('tool:'+k,ico(k)+v,mode===k?'active':'')).join('')}${b('undo',icon('M3 4v7h7M4 10c1-5 9-8 14-3s2 12-4 13')+'撤回','',!a.undo.length)}</div>
 </div><div class="note">${mode==='pave'&&area?'拖出矩形 · 松开铺设 · 可整片撤回':'拖动平移 · 双指缩放 · 再点选中物件进入布局'}</div>
 <div class="deskInfo">${places}</div></section>
 <section class="sidepanel">${currentPanel()}<div class="mobInfo">${places}</div>
 <div class="help"><b>${a.plan?.generated?E(a.plan.landmark):'七分钟的去处'}</b><p>${a.plan?.generated?E('去'+job[2]+'翻一翻工作桌。这次要找的东西是「'+job[7]+'」。'):'从潮生港的潮汐夜校出发。到校时室找一张长桌，看看钟为什么走得慢。'}</p>${b('trailhead','定位地标　↗','textbtn')}</div></section></div>
 <footer><span>当前聊天　·　手动保存</span><div class="smallrow">${before?b('restore','恢复上局'):''}${b('register','登记人物')}${b('poster','导出图鉴')}${b('photo','街景')}${b('snapshot','保存进度')}</div></footer>
 ${pop()}`
 $('trail').scrollLeft=$('trail').scrollWidth
 redraw()
 if(dialog==='layout')design.paint()
 if(dialog==='gallery')a.path.forEach((k,i)=>draw($('layer'+i),a.maps[k],{art:art.lookup,cast:cast.colors,clean:true}))
 if($('preview')){
  const cm=peek(a)
  draw($('preview'),cm,{art:art.lookup,cast:cast.colors,mini:true})
 }
}

function act(op,k,y){
 if(op==='data'){
  const epoch=++rosterSeq
  roster=[]
  Promise.resolve(options.actorSheet?.(null)).then(rows=>{
   if(epoch===rosterSeq&&dialog==='data'&&options.current()&&Array.isArray(rows)){roster=rows;render()}
  }).catch(()=>{if(epoch===rosterSeq&&options.current())toast('当前档案不可用')})
 }
 if(op==='genesis'){reset();return writer.open()}
 if(op==='media')return art.open()
 const m=M(),o=obj(m)
 $('toast').hidden=true
 if(op==='layout'){design=layoutEditor(a,E,b);dialog='layout';render();return}
 if(dialog==='layout'&&(op.endsWith('Layer')||op==='redesign'||op==='growSwitch')){
  if(design.act(op)){markChange();reset();render()}
  return
 }
 if(op==='register')return enrollment.choose()
 if(op==='studio'){reset();return bench.open(k,names.indexOf(o?.slot))}
 if(op==='poster')return poster(a,a.team,art.lookup)
 if(op==='restore'&&before){
  if(!confirm('恢复上局？本次布局可再次切回，保存后只保留当前采用的版本。'))return
  const t=a;a=before;before=t;if(t.genesis)a.genesis=t.genesis;options.changed();syncTeam(a.team,a.plan);reset();cast=toCast(a.team);render();return
 }
 if(op==='up'||op==='upTo'){
  exitTo(a,op==='up'?a.path.length-2:Number(k));reset()
 }else if(op==='newLevel'||op==='newPlot'){
  dialog=op
 }else if(op==='makeFloor'&&['newLevel','newPlot'].includes(dialog)){
  addFloor(a,{name:$('floorTitle').value,kind:$('floorKind').value,w:$('floorWidth').valueAsNumber,h:$('floorHeight').valueAsNumber,surface:$('floorSurface').value,hidden:!$('floorPublic')?.checked},dialog==='newLevel')
  markChange();reset();mode='pave';area=true;choice=M().foundation
 }else if(op==='switchFloor'){
  switchFloor(a,+k);markChange();reset()
 }else if(op==='brush'){
  area=k==='box'
 }else if(op==='enter'){
  enter(a,k?+k:1);if(growLayer(a))markChange();reset()
 }else if(op==='attach'){
  applyEdit(a,'attach');enter(a);growLayer(a);reset()
 }else if(op==='classic'){
  openTown('town');return
 }else if(op==='trailhead'){
  locateStory(a);center()
  reset()
 }else if(op==='tool'){
  reset();mode=k
  if(mode==='place')choice=kit(m)[0]
  if(mode==='pave')choice=floors(m)[0]
  if(mode==='move'&&o)moving={...m.pick}
 }else if(op==='choose'){choice=k}
 else if(op==='grid')grid=!grid
 else if(op==='fold')fold=!fold
 else if(op==='undo'){undo(a);markChange();reset();center()}
 else if(op==='plus'||op==='minus'){zoom(m,op==='plus'?.79:1.26);redraw();return}
 else if(op==='locate')center()
 else if(op==='goHome'){m.cam=null;select(m,m.home.x,m.home.y);reset()}
 else if(op==='pin'){reset();aim(m,Number(k),Number(y))}
 else if(op==='describe'||op==='gallery'||op==='data'||op==='goto')dialog=op
 else if(op==='gotoOK'){aim(m,$('gotoX').valueAsNumber,$('gotoY').valueAsNumber);reset()}
 else if(op==='saveDesc'){applyEdit(a,'describe',{name:$('objName').value,desc:$('objDesc').value,hidden:!$('public').checked});dialog=''}
 else if(op==='close')dialog=''
 else if(op==='removeOK'){applyEdit(a,'remove');dialog=''}
 else if(op==='photo'){
  const c=document.createElement('canvas'),exported=document.createElement('canvas')
  draw(c,m,{art:art.lookup,cast:cast.colors,clean:true})
  exported.width=c.width*2;exported.height=c.height*2
  const ctx=exported.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,exported.width,exported.height)
  save('Tisya-Scene.png',exported.toDataURL('image/png'));return
 }else if(op==='chart'){chart();return}
 else if(op==='snapshot'){options.save();return}
 else if(op==='copy'){
  const manual=()=>{const rg=document.createRange();rg.selectNodeContents($('aiText'));getSelection().removeAllRanges();getSelection().addRange(rg);toast(document.execCommand('copy')?'已复制':'已选中，请手动复制')}
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText($('aiText').textContent).then(()=>toast('已复制')).catch(manual)
  else manual()
  return
 }
 render()
 if(['pin','trailhead','upTo','gotoOK','enter','attach','makeFloor','switchFloor'].includes(op)&&$('atlasMap').getBoundingClientRect().top<0)window.scrollTo(0,0)
}
root.addEventListener('change',ev=>{
 if(ev.target.id==='floorKind'){$('floorSurface').innerHTML=materialsFor(ev.target.value);return}
 if(dialog==='data'&&ev.target.matches('[data-link],[data-part]')){
  const slot=Number(ev.target.dataset.link??ev.target.dataset.part)
  const dossier=roster[+root.querySelector('[data-link="'+slot+'"]').value-1]?.id||''
  const fields=[...root.querySelectorAll('[data-part="'+slot+'"]:checked')].map(n=>n.value)
  const appearances=(a.share?.appearances||[]).filter(x=>x.slot!==slot)
  if(dossier&&appearances.some(x=>x.dossier===dossier))toast('这个档案已关联另一位旅人')
  else{
   if(dossier||fields.length)appearances.push({slot,dossier,fields})
   a.share={...a.share,appearances};markChange()
  }
  const top=ev.target.closest('details').parentElement.scrollTop
  render()
  const panel=root.querySelector('[data-link]').closest('details')
  panel.open=true;panel.parentElement.scrollTop=top;return
 }
 if(dialog!=='data'||!['storyMap','storyLife'].includes(ev.target.id))return
 const player=options.player?.(),life=$('storyLife').value
 a.share={...a.share,map:$('storyMap').checked,life,owner:life!=='off'&&player?.database?player.dossierId:null}
 markChange();render()
})
root.addEventListener('click',ev=>{
 const el=ev.target.closest('[data-q]')
 if(el&&!el.disabled)safe(()=>act(...el.dataset.q.split(':')))
 if(ev.target.classList.contains('shade'))act('close')
})
$('returnWorld').onclick=()=>{if(editingTown())return toast('请先启程，或取消重开');returnTeam(a.team);root.hidden=false;$('classic').hidden=true;cast=toCast(a.team);window.scrollTo(0,0);render()}
function commitAt(p){
 const m=M()
 if(!valid(m,p.x,p.y)){toast('已到地图边缘');return}
 const same=m.pick.x===p.x&&m.pick.y===p.y
 select(m,p.x,p.y)
 const o=obj(m)
 if(mode==='inspect'){
  if(same&&o?.inside){act('enter');return}
 }else if(mode==='stamp')applyEdit(a,'stamp',batch)
 else if(mode==='place')applyEdit(a,'place',choice)
 else if(mode==='move'){
  if(!moving){if(!o)throw Error('请选择有物件的一格');moving=p}
  else if(moving.x===p.x&&moving.y===p.y)moving=null
  else{applyEdit(a,'move',moving);reset()}
 }else if(mode==='remove'){
  if(o?.inside)dialog='remove'
  else applyEdit(a,'remove')
 }else if(mode==='pave')applyEdit(a,'pave',[choice,stroke.length?stroke:[p]])
}
const fingers=new Map()
let drag=null,pinch=0,area=false
function local(e){
 const box=$('atlasMap').getBoundingClientRect(),cam=scene.cam
 return {x:(e.clientX-box.left)*cam.w/box.width,y:(e.clientY-box.top)*cam.h/box.height}
}
function pick(e){
 const u=local(e);return point(scene,u.x,u.y,mode==='stamp'||mode==='pave'||mode==='place'||mode==='move'&&!!moving)
}
function pave(q){
 if(!valid(M(),q.x,q.y))return
 if(area){drag.anchor??=q;stroke=rectangle(M(),drag.anchor,q);return}
 const tail=stroke.at(-1)
 if(!tail){stroke.push(q);return}
 let {x,y}=tail
 while(x!==q.x){x+=Math.sign(q.x-x);stroke.push({x,y})}
 while(y!==q.y){y+=Math.sign(q.y-y);stroke.push({x,y})}
}
function jump(e){
 const b=$('minimap').getBoundingClientRect(),m=M()
 const q=(n,size)=>Math.floor(Math.max(0,Math.min(.999999,n))*size)+1
 aim(m,q((e.clientX-b.left)/b.width,m.w),q((e.clientY-b.top)/b.height,m.h))
 schedule()
}
function span(){
 const [a,b]=fingers.values()
 return Math.hypot(a.x-b.x,a.y-b.y)
}
root.addEventListener('pointerdown',e=>{
 if(!['atlasMap','minimap'].includes(e.target.id)||e.button!==0)return
 e.preventDefault();e.target.setPointerCapture(e.pointerId)
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(fingers.size===2){drag=null;pinch=span();stroke=[];return}
 if(fingers.size>2)return
 drag={id:e.pointerId,from:local(e),mini:e.target.id==='minimap',moved:false,cam:{...scene.cam}}
 stroke=[]
 if(drag.mini)jump(e)
 else if(mode==='pave')pave(pick(e))
})
root.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 if(fingers.size>=2){
  const d=span();if(d>10&&pinch>10){zoom(M(),pinch/d);schedule()}pinch=d;return
 }
 if(!drag||drag.id!==e.pointerId)return
 if(drag.mini){jump(e);return}
 if(mode==='pave'){pave(pick(e));schedule();return}
 const d=local(e),dx=d.x-drag.from.x,dy=d.y-drag.from.y
 if(!drag.moved&&Math.hypot(dx,dy)<5)return
 drag.moved=true
 const m=M()
 pan(m,drag.cam.x-dx/(2*DX)-dy/(2*DY),drag.cam.y+dx/(2*DX)-dy/(2*DY))
 schedule()
})
root.addEventListener('pointerup',e=>{
 fingers.delete(e.pointerId)
 if(!drag||drag.id!==e.pointerId)return
 const prev=drag
 if(prev.moved){drag=null;return}
 if(!prev.mini)safe(()=>{const p=pick(e);if(mode==='pave')pave(p);commitAt(p)})
 else if(mode==='inspect')reset()
 drag=null;stroke=[];render()
})
root.addEventListener('pointercancel',()=>{fingers.clear();drag=null;stroke=[];schedule()})
root.addEventListener('wheel',e=>{
 if(e.target.id!=='atlasMap')return
 e.preventDefault()
 const m=M(),pos=local(e),cam=viewport(m)
 const old=inverse(cam,pos.x,pos.y)
 zoom(m,e.deltaY>0?1.1:.91)
 const next=viewport(m),after=inverse(next,pos.x*next.w/cam.w,pos.y*next.h/cam.h)
 pan(m,m.cam.x+old.x-after.x,m.cam.y+old.y-after.y);redraw()
},{passive:false})
document.addEventListener('keydown',e=>{
 if(root.hidden||writer.active()||bench.active()||art.active())return
 if(e.key==='Escape'){
  e.preventDefault()
  if(dialog)act('close')
  else if(mode!=='inspect')act('tool','inspect')
  else if(a.path.length>1)act('up')
  return
 }
 if(dialog||e.target.closest('input,textarea,button,select'))return
 const m=M(),d={ArrowDown:[0,1],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key]
 if(d){
  e.preventDefault()
  const x=m.pick.x+d[0],y=m.pick.y+d[1]
  if(valid(m,x,y)){aim(m,x,y);render()}
 }
 if(e.key==='Enter'){e.preventDefault();safe(()=>commitAt(m.pick));render()}
})
if(!options.data&&options.name){
 setField(a.team[0],'name',options.name.slice(0,24))
 a.team[0].locked.push('name')
}
initTown(options.data?.game,a.team,a.plan)
cast=toCast(a.team)
function openTown(section){
 syncTeam(a.team,a.plan)
 root.hidden=true;$('classic').hidden=false;showTown(section,a.plan);window.scrollTo(0,0)
}
connectParts(()=>a.partBook,next=>{a.partBook=next;markChange()})
const art=createSalon({get:()=>a,dressed,render,schedule,gear:knownGear,sync:()=>{cast=toCast(a.team);syncTeam(a.team,a.plan)}})
export function floorStats(){return {level:levelContext(a)?.number||0,levels:levelContext(a)?.keys.length||0,custom:!!M().foundation,actors:a.team.filter(p=>p.look.species||p.look.build||p.look.cheeks).length}}
export function artStats(){return {references:Object.keys(a.media||{}).length,configured:!!a.connections,facades:Object.values(M().items).filter(o=>o.decor?.facade).length,parts:a.partBook?.parts?.length||0,bindings:Object.keys(a.partBook?.bindings||{}).length,drawnActors:a.team.filter(p=>p.pixel).length,drawnTiles:Object.keys(M().tilesArt||{}).length,drawnProps:Object.values(M().items).filter(o=>o.decor?.pixel).length}}
const writer=genesisPanel({root,get:()=>a,options,toast,enroll:(slot,p)=>enrollment.preview(slot,false,p),leave:()=>{reset();render()},adopt:(slot,p)=>{
 a.team[slot]=p
 if(a.share?.appearances)a.share.appearances=a.share.appearances.filter(x=>x.slot!==slot)
 syncTeam(a.team,a.plan);reset();cast=toCast(a.team);markChange();render()
 bench.open('file',slot)
}})
export const genesisStats=writer.report
export const disposeArt=()=>{clearTimeout(timer);writer.dispose();art.dispose()}
export const openingStats=()=>bench.openingReport()
const bench=studio({root,actorSheet:options.actorSheet,current:options.current,dressed,partsForEquipment,art:art.lookup,get:()=>a,apply:next=>{
 if(next)options.changed()
 if(next&&a!==next){if(a.genesis)next.genesis=a.genesis;if(a.partBook)next.partBook=a.partBook;if(a.media)next.media=a.media;if(a.connections)next.connections=a.connections;before=a;a=next}
 syncTeam(a.team,a.plan)
 reset();cast=toCast(a.team);render()
},stamp:parts=>{batch=parts;mode='stamp';render()},toast,photo:(a,cast)=>poster(a,cast,art.lookup)})
document.addEventListener('click',e=>{
 if(e.target.closest('[data-key="register"]')){returnTeam(a.team);enrollment.preview()}
})
if(['town','hero','rules'].includes(options.entry))openTown(options.entry)
else if(options.entry==='genesis')writer.open()
else if(['dress','init','world'].includes(options.entry))bench.open(options.entry,0)
else {render();if(options.entry==='media')art.open()}
export function editing(){return !!document.querySelector('dialog.pixel-desk[open]')||bench.active()||editingTown()||dialog==='newLevel'||dialog==='newPlot'||dialog==='describe'||dialog==='layout'}
export function snapshot(){
 if(root.hidden)returnTeam(a.team)
 else syncTeam(a.team,a.plan)
 return {atlas:JSON.parse(packAtlas(a)),game:saveTown()}
}
function gallery(){
 return `<div class="routegrid">${a.path.map((id,i)=>{
  const m=a.maps[id]
  return b('upTo:'+i,`<canvas id="layer${i}"></canvas><span>${i+1} · ${E(m.title)}</span><small>${size(m)}　${at(m.pick)}</small>`,i===a.path.length-1?'here':'')
 }).join('')}</div><small>点缩略图回到保留的镜头。图片只导出最近六层，含编辑时可见的名称和画面。</small>${b('chart','导出层级图','main')}`
}
// Layouts have independent units. Keep the camera used in each one.
function chart(){
 const maps=a.path.slice(-6).map(id=>a.maps[id])
 const n=maps.length,cn=n===1?1:2,canvas=document.createElement('canvas')
 const w=548,h=388,pad=34,gap=22,head=144
 canvas.width=cn*w+(cn-1)*gap+2*pad
 canvas.height=head+Math.ceil(n/cn)*(h+104)+12
 const ctx=canvas.getContext('2d')
 ctx.imageSmoothingEnabled=false
 function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
 function txt(x,y,size,t,color,weight=500,align='left',max=w){
  ctx.fillStyle=color;ctx.textAlign=align;ctx.font=weight+' '+size+'px system-ui, sans-serif';ctx.fillText(t,x,y,max)
 }
 const night='#101a30',gold='#ffcf85',mint='#8adecf',light='#fff4dc'
 rect(0,0,canvas.width,canvas.height,night)
 txt(pad,48,19,'缇 斯 亚    /    旅 程     0 6',mint,700)
 txt(pad,106,44,'造物之旅',gold,700)
 txt(canvas.width-pad,102,23,maps[0].title+'  ›  '+maps.at(-1).title,light,500,'right',cn===1?290:580)
 for(let i=0;i<n;i++){
  const m=maps[i],x=pad+(i%cn)*(w+gap),y=head+Math.floor(i/cn)*(h+104)
  const c=document.createElement('canvas')
  draw(c,m,{art:art.lookup,cast:cast.colors,clean:true})
  rect(x-1,y-1,w+2,h+80,'#40506a')
  rect(x,y,w,h+78,'#1e2d48')
  ctx.drawImage(c,x,y,w,h)
  txt(x+16,y+h+49,23,String(a.path.length-n+i+1).padStart(2,'0'),gold,700)
  txt(x+65,y+h+50,28,m.title,light,700,'left',245)
  txt(x+w-16,y+h+48,19,size(m)+'    '+at(m.pick),mint,600,'right',205)
 }
 save('Tisya-Harbor.png',canvas.toDataURL('image/png'))
}

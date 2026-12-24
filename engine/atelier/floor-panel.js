import {levelContext,landings} from './floor-links.mjs'
import {current,inner,tabletop,obj,ground,at,tiles,floors} from './atlas.mjs'

export function storeys(a,b,E){
 const ctx=levelContext(a)
 if(!ctx)return ''
 const {o,keys,number}=ctx
 return `<div class="tisya-floor-nav"><span>入口　${E(o.name)} ${at(o)}</span>
 <div>${keys.map((key,i)=>b('switchFloor:'+(i+1),(i+1)+'F',i+1===number?'here':'')).join('')}</div>
 ${b('newLevel','＋ 同栋加层','outline')}</div>`
}
export function entrances(a,b,E){
 const m=current(a),o=obj(m),ids=landings(o)
 if(o?.k==='guest'||['void','water'].includes(ground(m,m.pick.x,m.pick.y)))return ''
 const choices=ids.length>1?ids.map((id,i)=>b('enter:'+(i+1),(i+1)+'F')).join(''):''
 return `<div class="tisya-floor-entrance">${choices}${b('newPlot',ids.length?'给「'+E(o.name)+'」加 '+(ids.length+1)+'F':'＋ 在此格开地图','outline')}</div>`
}
export function materialsFor(kind){
 return floors({kind}).map(k=>`<option value="${k}">${tiles[k]}</option>`).join('')
}
export function floorPanel(a,b,E,sibling){
 const ctx=sibling?levelContext(a):null
 const m=ctx?.m||current(a),o=obj(m),number=landings(o).length+1
 const base=sibling?current(a):null
 const kind=base?tabletop(base)?'desk':inner(base)?'room':'city':m.kind==='world'?'city':tabletop(m)?'desk':'room'
 const entryName=o?.name||'新入口'
 const label=number===1?o?.name||'':entryName.slice(0,18)
 const w=base?.w??(kind==='city'?24:9),h=base?.h??(kind==='city'?24:7)
 const size=(id,n,text)=>`<label>${text}<input type="number" inputmode="numeric" min="1" max="100" id="${id}" value="${n}"></label>`
 return `<div class="tisya-floor-bind"><small>入口所在格</small><b>${E(m.title)}　${at(m.pick)}　›　${number}F</b></div>
 <label>${number===1?'地图名称':'本层名称'}<input id="floorTitle" maxlength="18" value="${E(label)}" placeholder="例如　海风书屋"></label>
 <div class="pair"><label>地图类型<select id="floorKind">${[['room','室内'],['city','街区'],['desk','桌面']].map(([k,v])=>`<option value="${k}" ${kind===k?'selected':''}>${v}</option>`).join('')}</select></label>
 <label>初始地面<select id="floorSurface">${materialsFor(kind)}</select></label></div>
 <div class="pair">${size('floorWidth',w,'宽 · X')+size('floorHeight',h,'深 · Y')}</div>
 <small>每边 1 到 100 格。进入后用「框选」拖出区域，选「留空」可裁出院子与缺口。</small>
 ${!o?'<label class="check"><input id="floorPublic" type="checkbox">允许在公开地图资料中显示此入口与内部</label>':'<small>随入口的公开设置，当前'+(o.hidden?'隐藏':'可公开')+'。不会覆盖其他楼层。</small>'}
 ${b('makeFloor','创建并进入 '+number+'F','main')}`
}

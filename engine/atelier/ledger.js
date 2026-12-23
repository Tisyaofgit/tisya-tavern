import {inspectAction,groups,methods} from '../world-mechanics.mjs'
import {contextFor,hooks} from './harbor.mjs'
import {calendar} from './traveler.mjs'
import {catalog} from './catalog.mjs'

export function ledger(s,profile,btn,E,bar,canUndo){
 const cfg=s.rules.systems,f=s.flow
 if(!cfg)return `<article><h2>资源与机遇</h2><p>本局还没有注册资源。沿用现有钱袋、库存和历法，补入淡水、材料、体力与潮线遗物池。可撤回。</p>${btn('activate','本局启用 · 潮线遗物','main')}</article>`
 const ctx=contextFor(s,profile),rows=Object.entries,actions=rows(cfg.actions)
 const fmt=(v,prefix)=>f.order.slots.filter(k=>v?.[k]).map(k=>ctx.slots[k].title+' '+(prefix??(v[k]>0?'+':''))+v[k]).join('　')
 const line=a=>[fmt(a.cost,'−'),fmt(a.drain,'最多 −'),a.minutes&&f.time?a.minutes+' 分钟':'',fmt(a.gain,'+'),a.pool?cfg.pools[a.pool].title:''].filter(Boolean).join(' · ')
 const history=({title,notes,delta,minutes})=>`<section><div class="row"><b>${E(title)}</b><small>${minutes?'＋'+minutes+' 分钟':''}</small></div>${notes.length?'<p>'+E(notes.join(' '))+'</p>':''}<small>${E(fmt(delta))}</small></section>`
 const buttons=actions.filter(([k])=>!Object.hasOwn(hooks,k)).map(([k,a])=>{
  const reason=inspectAction(k,a,ctx)
  return `<section class="row"><div><b>${E(a.title)}</b><small>${E(line(a))}</small>${reason?'<small class="lock">'+E(reason)+'</small>':''}</div>${btn('event:'+k,reason?(a.once&&f.done[k]?'完成':'未解锁'):'行动',reason?'mini':'mini main',!!reason)}</section>`
 }).join('')
 const slots=rows(groups).map(([group,title])=>{
  const list=rows(ctx.slots).filter(([,v])=>v.group===group)
  return list.length?`<div class="stock"><small>${title}</small>${list.map(([k,v])=>{
   const n=ctx.slot[k],limit=v.max!==Number.MAX_SAFE_INTEGER
   return `<div><div class="row"><span>${E(v.title)}</span><b>${n}${limit?'<em> / '+v.max+'</em>':''}</b></div>${limit?bar(n,v.max):''}</div>`
  }).join('')}</div>`:''
 }).join('')
 return `<div class="cols ledger"><div class="stack"><article class="tint"><div class="row"><h2>随行账本</h2>${btn('clock',f.time?'计时 · 开':'计时 · 关','mini '+(f.time?'here':''))}</div>
 <small>${E(calendar(s))} · ${f.time?'按行动扣时':'日期暂停，照常结算物资'}</small><div class="mini flex">${btn('jump','去行动 ↓','mini')}${btn('undo','↶ 撤回','mini',!canUndo)}</div>${slots}</article>
 <article><details><summary>条件与机遇　·　${rows(cfg.pools).length} 池</summary>
 <h3>生效标签</h3><small>${E(rows(ctx.tag).map(([k,n])=>(catalog[k]||k)+'  Lv.'+n).join('　'))}</small>
 <small>四极 · ${E(rows(ctx.pole).map(([k,n])=>k+' '+n).join('　')||'未填写公开坐标')}</small>
 <p>角色档案里勾为公开的坐标和标签参与判断。标签可在行动中成长到四级。</p>
 ${rows(cfg.pools).map(([,p])=>`<section><b>${E(p.title)}</b><small>${p.chance}% 触发 · ${methods[p.method]} · ${p.entries.length} 项</small></section>`).join('')}
 <h3>原有操作的附加收支</h3>${actions.filter(([k])=>Object.hasOwn(hooks,k)).map(([k,a])=>'<small>'+E(hooks[k]+'　'+(line(a)||'无额外收支'))+'</small>').join('')}
 <p>在新开局的「造物 → 世界规则」编辑 systems，注册资源、行动、机遇池与触发条件。</p>
 </details></article></div>
 <div class="stack"><article id="available-actions"><h2>此刻能做的事</h2><small>先看收支，再行动。超出容量的部分不保留。</small>
 ${f.log.length?'<div class="receipt">'+history(f.log[0])+'</div>':''}${buttons||'<p>当前只有随其他操作结算的行动。</p>'}</article>
 ${f.log.length>1?'<article><details><summary>此前收支 · '+(f.log.length-1)+'</summary>'+f.log.slice(1).map(history).join('')+'</details></article>':''}</div></div>`
}

import {draftPins,draftAxis} from './genesis.mjs'
import {normalizeIdentityName as tagKey} from '../common.mjs'

// A local working copy keeps exploratory moves out of the accepted design.
const categoriesZh={genre:'题材',world:'世界',style:'风格',plot:'情节',relation:'关系',dynamic:'互动',persona:'性格',voice:'声口',micro:'微习惯',identity:'身份',look:'外貌',intimacy:'亲密',detail:'细节',dark:'暗面',nsfw:'成人',toy:'道具'}
const owners={character:'本人',relation:'与对方'}
const empty=()=>({base:[],owner:[],pins:[],use:true,counterpart:''})
export function mindPanel({root,esc,button,project}){
 let axis=0,temp,registry,kind,facet,query
 const who=t=>!t.owners||t.owners.includes(kind)
 const match=(w,t)=>temp.pins.some(([owner,id])=>owner===w&&t.id===id)
 const lookup=id=>registry.tags.find(t=>t.id===id)
 const options=()=>Object.entries(owners).map(([id,name])=>button('who:'+id,name,kind===id?'main':'')).join('')
 function start(d,r){
  registry=r;axis=0;facet=query=''
  temp=structuredClone(d.mind||empty())
  temp.pins=draftPins(registry,temp.pins,true).pins
  for(const [i,a] of registry.axes.entries()){
   temp.base[i]=draftAxis(a,temp.base[i])
   temp.owner[i]??=a.id==='axis.action'?'character':'relation'
  }
  temp.use=true;kind=temp.owner[axis]??'character'
 }
 function traces(mind,full=false){
  if(!mind?.use)return '<small>尚未启用。可只选标签，也可以从坐标开始。</small>'
  const rows=project(mind,registry).trace
  const chip=x=>'<span class="'+(x.来源==='手选'?'gs-pin':'')+'">'+esc(x.对象+' · '+x.标签)+'</span>'
  if(!rows.length)return '<small>暂无匹配，保留未定。</small>'
  const direction=x=>{
   const hint=lookup(x.键)?.tendency
   return hint?'<small>描写倾向 · '+esc(hint)+'</small>':''
  }
  return full?rows.map(x=>'<div class="gs-trace">'+chip(x)+' <small>'+esc([x.来源,x.槽,x.匹配方向&&Object.entries(x.匹配方向).map(([k,v])=>k+v).join(' / '),x.匹配度].filter(v=>v!=null).join(' · '))+'</small><p>'+esc(x.含义)+'</p>'+direction(x)+'</div>').join(''):'<div class="gs-actions">'+rows.map(chip).join('')+'</div>'
 }
 function summary(d,r){
  registry=r
  if(!project||!registry.axes?.length)return ''
  return `<div class="gs-mind"><div class="gs-line"><b>四极与核心元素</b>${d.mind?button('toggleMind',d.mind.use?'暂停使用':'重新启用'):''}</div>
  ${traces(d.mind)}
  <div class="gs-actions">${button('tune','调四极　›')+button('pins','选标签　›')}</div></div>`
 }
 function tune(){
  const a=registry.axes[axis],v=temp.base[axis]
  const centers=registry.tags.flatMap((t,i)=>who(t)&&t.trigger?.axes===a.id&&t.trigger?.center?[button('center:'+i,t.label)]:[])
  return `<div class="gs-axes">${registry.axes.map((x,i)=>button('axis:'+i,x.label,axis===i?'main':'')).join('')}</div>
  <div class="gs-actions">${options()+button('clearAxis','本组留空')}</div>
  <p>各方向可单独调节，未勾选的方向不参与匹配。</p>
  ${a.poles.map((p,i)=>`<div class="gs-slider"><label><input type="checkbox" data-pole="${i}" ${v[p]!=null?'checked':''}> ${esc(p)}</label><input aria-label="${esc(p)}" data-meter="${i}" type="range" min="0" max="100" value="${v[p]??50}"><output>${v[p]??'—'}</output></div>`).join('')}
  ${centers.length?'<details class="gs-tools"><summary>试填一组标签坐标</summary><div class="gs-actions">'+centers.join('')+'</div></details>':''}`
 }
 function results(){
  const pinned=temp.pins.map(([w,id],i)=>button('unpin:'+i,owners[w]+' · '+(lookup(id)?.label||id)+' ×','gs-gold')).join('')
  const words=tagKey(query).split(/\s+/)
  const tags=registry.tags.flatMap((t,i)=>{
   if(!who(t)||facet&&facet!==t.category)return []
   const terms=tagKey([t.label,t.id,t.category,t.summary,t.tendency,...(t.aliases||[])].join(' '))
   return words.every(q=>terms.includes(q))?[`<button type="button" data-g="pin:${i}" class="gs-match ${match(kind,t)?'gs-on':''}"><b>${match(kind,t)?'✓ ':''}${esc(t.label)}</b><small>${esc(t.summary)}</small></button>`]:[]
  })
  return '<div class="gs-actions">'+pinned+'</div><small>'+tags.length+' 项</small><div class="gs-matches">'+tags.join('')+'</div>'
 }
 function pins(){
  const categories=[...new Set(registry.tags.filter(who).map(t=>t.category).filter(Boolean))]
  return `<div class="gs-actions">${options()}</div><p>相同对象的同一表现槽，只保留最后手选的一项。</p>
  <input type="search" data-mind-query placeholder="搜标签、别名、释义或描写倾向" aria-label="搜索核心元素" value="${esc(query)}">
  <div class="gs-actions">${['',...categories].map(k=>button('facet:'+k,categoriesZh[k]||k||'全部',k===facet?'main':'')).join('')}</div>
  <div data-hits>${results()}</div>`
 }
 function view(isTune){
  return `<div class="gs-line"><h2>${isTune?'四极坐标':'挑核心元素'}</h2>${button('cancelMind','放弃修改')}</div>
  <label>关联对象<input data-for-whom maxlength="160" value="${esc(temp.counterpart)}" placeholder="填写对方的名字"></label>
  ${isTune?tune():pins()}
  <h2>本稿命中</h2><div data-trace>${traces(temp,true)}</div>
  <div class="gs-sticky">${button(isTune?'showPins':'showAxes',isTune?'挑标签':'调四极')+button('applyMind','采用坐标与标签','main')}</div>`
 }
 function input(n){
  const {pole,meter,mindQuery,forWhom}=n.dataset
  if(mindQuery!=null){query=n.value;root.querySelector('[data-hits]').innerHTML=results();return}
  if(forWhom!=null)temp.counterpart=n.value
  else if((pole??meter)!=null){
   const p=registry.axes[axis].poles[pole??meter],line=n.closest('.gs-slider')
   const checkbox=line.querySelector('[data-pole]'),range=line.querySelector('[data-meter]')
   if(meter!=null)checkbox.checked=true
   if(checkbox.checked)temp.base[axis][p]=Number(range.value)
   else delete temp.base[axis][p]
   line.querySelector('output').textContent=temp.base[axis][p]??'—'
  }else return
  root.querySelector('[data-trace]').innerHTML=traces(temp,true)
 }
 function update(op,k,isTune){
  if(op==='axis'){axis=Number(k);kind=temp.owner[axis]}
  if(op==='who'){kind=k;facet='';if(isTune)temp.owner[axis]=k}
  if(op==='showAxes')kind=temp.owner[axis]
  if(op==='showPins')facet=''
  if(op==='facet')facet=k
  if(op==='clearAxis')temp.base[axis]={}
  if(op==='center')temp.base[axis]=draftAxis(registry.axes[axis],registry.tags[k].trigger.center)
  if(op==='unpin')temp.pins.splice(Number(k),1)
  if(op==='pin'){
   const t=registry.tags[k],had=match(kind,t)
   temp.pins=temp.pins.filter(([w,id])=>w!==kind||(lookup(id)?.slot||id)!==(t.slot||t.id))
   if(!had)temp.pins.push([kind,t.id])
  }
 }
 return {start,summary,view,input,update,take:()=>structuredClone(temp)}
}

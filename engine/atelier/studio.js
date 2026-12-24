import {openingPanel} from './opening-panel.js'
import {pixelDesk} from './pixel-desk.js'
import {actorBase,actorSpec,saveActorArt} from './pixel-spec.mjs'
import {showFigure,figure} from './pixel-render.js'
import {houses} from './facade.mjs'
import {atlas,obj,current,ground,key,kit,sample,turn,edit,inner,tabletop,defs,peek,enter,exitTo,displayName,packAtlas} from './atlas.mjs'
import {tables} from './fields.mjs'
import {appearanceSuggestion,toCast,names,person,looks,swatches,styleWord,setLook,setField,randomize,prng,sets,quick,themes,layouts,professions,propose,basic,ornaments} from './design.mjs'
import {draw,iconFor,surfaceSpec} from './paint.mjs'
const $=k=>document.getElementById(k)
const E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const btn=(action,t,cls='')=>`<button data-st="${action}" class="${cls}">${t}</button>`
const input=(id,v='',max=80,extra='')=>`<input id="${id}" value="${E(v)}" maxlength="${max}" ${extra}>`
const label=(t,child)=>`<label>${t}${child}</label>`
const sel=(k,v,arr)=>`<select id="${k}">${arr.map((t,j)=>`<option value="${j}" ${v===j?'selected':''}>${E(t)}</option>`).join('')}</select>`
const tick=(k,v,t)=>`<label class="switch"><input id="${k}" type="checkbox" ${v?'checked':''}>${t}</label>`
const grid=r=>`<div class="st-grid">${r.join('')}</div>`
const opts={world:'地形与城镇',look:'外貌',identity:'姓名与身份',nature:'性格与目标',others:'同行三人'}
const fresh=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]).slice(0,8)
const preset=(k)=>k.map(([k,dx,dy])=>({k,dx,dy}))
const row=(a,b,c)=>preset([[a,-1,0],[b,0,0],[c,1,0]])
const formations=m=>tabletop(m)?[['夜读',row('lamp','book','cup')],['拆信',row('seal','paper','ink')]]:inner(m)?[['书房',row('shelf','desk','pot')],['起居',row('bed','rug','chair')]]:m.kind==='world'?[['林地',row('tree','pink','tree')]]:[['街角',row('pink','bench','light')],['集市',row('bakery','flower','shop')],['花池',preset([['well',0,0],['flower',0,1],['flower',1,0],['flower',-1,0],['flower',0,-1]])]]
const outline=s=>s==='here'?'here':''
const demo='雪原上的山城，末班火车停靠的车站。\n世界：北岬行省\n城市：白鹿镇\n地标：枕雪站\n姓名：弥灯\n发色：银白\n瞳色：琥珀\n身份：守夜站长\n代表台词：那盏灯是给回程留的。'
export function setup(a){
 a.team??=names.map((_,i)=>person(i))
 a.stencils??=[]
 return a
}
export function studio({root,get,actorSheet,current:live,apply,stamp,toast,photo,art,dressed,partsForEquipment}){
 let mode='',j=0,team,spec,where=0,full=false,source='',seed='',groups={world:true,look:true,identity:true,nature:true,others:false},proposal,hitCount,decor,stored,parts,returnPoint
 const reinitialized=new Set()
 function updateShares(a){
  if(a.share?.appearances)a.share.appearances=a.share.appearances.filter(x=>!reinitialized.has(x.slot)&&a.team[x.slot]?.values.name===team[x.slot]?.values.name)
 }
 const char=()=>team[j],now=()=>current(get())
 const cbtn=(k,t,v)=>btn(k,t,v?'here':'')
 const opening=openingPanel({btn,tick,input,E,fresh,read:actorSheet,live:()=>mode==='init'&&(!live||live()),render,context:()=>({team,index:j,spec})})
 const bar=()=>`<div id="st-nav">${[['world','创世'],['init','初始化'],['dress','捏人'],['file','档案'],['orn','装点']].map(([k,t])=>cbtn(k,t,k===mode)).join('')}</div>`
 function open(page,index){
  opening.reset(!mode)
  if(!mode){
   reinitialized.clear();team=structuredClone(get().team);spec={...(get().plan||basic)}
   source='';seed=spec.seed;proposal=null;j=Number.isInteger(index)&&index>=0?index:0
   decor={tint:'',flip:false,badge:0,...obj(now())?.decor}
   where=0;stored=structuredClone(get().stencils);parts=formations(now())[0][1]
   returnPoint=window.scrollY
  }
  mode=page;render();window.scrollTo(0,0)
 }
 function leave(){
  opening.reset(true);mode=''
  apply(null);window.scrollTo(0,returnPoint||0)
 }
 function who(){
  return `<div class="st-who">${team.map((p,i)=>cbtn('who:'+i,`<canvas id="who${i}"></canvas><span>${E(p.values.name||names[i])}</span>`,i===j)).join('')}</div>`
 }
 function world(){
  return `<h2>从一个点子开始</h2><p>写一段设定，或按档案里的字段名逐行填写。选中随机范围后，已识别的内容优先，锁定项保持原样。</p>
  <div class="row"><b>原始语料</b><div class="smallrow">${btn('sample','试用样例')}${btn('clear','清空')}</div></div>
  <textarea id="raw" rows="6" maxlength="24000" placeholder="例　春日群岛，港口的一间花店。&#10;姓名：春晓&#10;城市：潮生港&#10;发色：浅粉">${E(source)}</textarea>
  <small>本地关键词和逐行字段匹配。原文仅留在本次编辑，识别出的字段会进入草稿。</small>
  <div class="checks">${Object.entries(opts).map(([k,t])=>tick('rng-'+k,groups[k],t)).join('')}</div>
  <div class="row"><b>地图种子</b>${input('seed',seed,18)}${btn('shuffle','换一粒')}</div>
  <div class="st-acts">${btn('roll','生成预览','main')}${btn('file','填完整档案')}</div>
  <details ${proposal?'open':''}><summary>地貌、建筑与名称</summary>${grid(['世界','城市','地标'].map((l,i)=>{const k=['world','city','landmark'][i];return label(l,input('sp-'+k,spec[k],18))}).concat([label('建筑用途',sel('sp-focus',spec.focus,professions.map(v=>v[0]))),label('布局',sel('sp-layout',spec.layout,layouts)),label('色调',sel('sp-theme',spec.theme,themes)),label('街区密度',sel('sp-density',spec.density,['仅主街','疏朗','日常','繁忙']))]))}
  ${btn('plan','按这些设置排图','outline')}</details>`
 }
 function lock(key){const on=char().locked.includes(key);return cbtn('lock:'+key,on?'已锁':'锁定',on)}
 function init(){
  return '<div class="row"><h2>角色初始化</h2><small>本地生成</small></div>'+who()+opening.html()
 }
 function wardrobe(){
  const p=char()
  return `<div class="row"><h2>外貌工坊</h2>${btn('redress','随机未锁项','outline')}</div>${who()}
  <div class="st-closeup"><canvas id="puppet"></canvas><div><h3 id="nickname">${E(p.values.name)}</h3><p class="tisya-doll-profile">${['species','build','cheeks'].map(k=>styleWord(p.look,k)).join(' · ')}</p><p id="appearance"></p></div></div>
  <div class="st-acts">${btn('actorPixels','分层画布与装备','main')}${p.pixel?btn('actorReset','移除自绘层'):''}</div>
  <small>调整小人不会改写世界里的正式种族。装备卸下后恢复原造型。</small>
  <div class="st-looks">${['species','build','cheeks','face','cut','hair','eye','skin','dress','coat','trim','accessory','hat'].map(k=>{
   const f=looks[k]
   const paint=f.length===2,attr=f[1]||(k==='coat'?'habitual_attire':'look:'+k)
   return `<div class="st-line"><div class="row"><b>${f[0]}　<small id="text-${k}">${styleWord(p.look,k)}</small></b>${lock(attr)}</div>
   <div class="st-chips">${paint?swatches.map(([n,h])=>`<button title="${n}" aria-label="${f[0]+n}" style="background:${h}" data-st="set:${k}:${h}" class="dot ${p.look[k]===h?'here':''}"></button>`).join('')+`<input type="color" aria-label="自选${f[0]}" id="color-${k}" value="${p.look[k]}">`:f.slice(2).map((t,i)=>cbtn('set:'+k+':'+i,t,i===(p.look[k]??0))).join('')}</div></div>`
  }).join('')}</div>`
 }
 function files(){
  const p=char(),count=tables[0].fields.filter(([k])=>p.values[k]?.trim()).length
  const suggestion=k=>{
   const value=appearanceSuggestion(p,k)
   return value?btn('fromLook:'+k,'从小人填入「'+E(value)+'」','smallbtn'):''
  }
  const fields=full?tables[0].fields.slice(...sets[where].slice(1)):quick.map(k=>tables[0].fields.find(t=>t[0]===k))
  return `<div class="row"><h2>人物档案</h2>${tick('complete',full,'完整 104 栏')}</div>${who()}
  <p>本地开局草稿 · 已填 <b id="count">${count}</b> / 104</p>
  <small>手填自动锁定。勾选用于本地展示。登记人物时可写入勾选的普通文本字段，先预览再确认。关联子表留在工坊。</small>
  ${full?`<div class="st-chips">${sets.map(([v],i)=>cbtn('setgroup:'+i,v,i===where)).join('')}</div>`:''}
  <div class="st-book">${fields.map(([k,t])=>`<div class="st-line"><div class="row"><b>${t}</b><div class="smallrow">${k!=='name'?tick('pub-'+k,p.visible.includes(k),'公开'):''}${lock(k)}</div></div>
  ${k==='name'?input('field-name',p.values.name,18):`<textarea id="field-${k}" rows="2" maxlength="400">${E(p.values[k])}</textarea>`}${suggestion(k)}</div>`).join('')}</div>
  ${tick('pub-ornament',p.visible.includes('ornament'),'在本地资料里描述头饰、配饰和神态')}
  ${full?tables.slice(1).map((t,i)=>`<details class="recs"><summary>${t.title} · ${p.linked[i].length}</summary>
  ${p.linked[i].map((record,z)=>`<div class="row"><b>第 ${z+1} 条</b>${btn('unlink:'+i+':'+z,'移除')}</div>${grid(t.fields.map(([k,l])=>label(l,input('related-'+i+'-'+z+'-'+k,record[k],400))))}`).join('')}
  ${btn('link:'+i,'＋ 新增记录')}</details>`).join(''):''}
  <div class="st-acts">${btn('rollbio','随机身份与性格')}${btn('dress','调整外貌')}</div>`
 }


 function ornament(){
  const m=now(),o=obj(m),usable=o&&o.k!=='guest'
  const examples=formations(m).concat(stored.map((parts,i)=>['收藏 '+(i+1),parts]))
  return `<h2>布局与装点</h2><small>当前选格 (${m.pick.x},${m.pick.y})　${E(displayName(get(),o)||'空地')}</small>
  <div class="st-acts">${ground(m,m.pick.x,m.pick.y)==='void'?'<small>先铺设地面，再绘制地块。</small>':btn('tilePixels','绘制脚下地块')}${m.tilesArt?.[key(m.pick.x,m.pick.y)]?btn('clearTile','恢复铺面'):''}${usable&&!houses.includes(o.k)?btn('itemPixels','绘制物件','main'):''}${decor.pixel?btn('unbuild','恢复类型外观'):''}</div>
  ${houses.includes(o?.k)?`<div class="st-acts">${btn('pixels','部件拼装与画布','main')}${decor.facade?btn('unbuild','恢复类型外观'):''}</div><small>逐层换色、绘制与写叙事。仅影响这一格，保留室内布置。</small>`:''}
  ${decor.facade||decor.pixel?`<div class="st-closeup"><canvas id="deco"></canvas><div><h3>${E(o.name)}</h3>${tick('flip',decor.flip,'镜像翻转')}${btn('paint','应用到这件物品','main')}</div></div>`:usable?`<div class="st-closeup"><canvas id="deco"></canvas><div><h3>${E(o.name)}</h3>${tick('flip',decor.flip,'镜像翻转')}${label('点缀',sel('badge',decor.badge,ornaments))}</div></div>
  <div class="st-chips">${swatches.slice(0,12).map(([n,h])=>`<button title="${n}" aria-label="${n}" style="background:${h}" class="dot ${decor.tint===h?'here':''}" data-st="tint:${h}"></button>`).join('')}<input id="tint" aria-label="自选颜色" type="color" value="${decor.tint||'#af8888'}">${btn('tint','原色')}</div>
  ${btn('paint','应用到这件物品','main')}`:'<small>在地图点选建筑、景观或家具，就能单独换色和加装饰。</small>'}
  <h3>拼接组合</h3><small>以选格为中心，取 3 × 3 的公开物件造型。新拼的物件使用各自的默认内部，原有内容留在原处。</small>
  <div class="st-chips">${examples.map(([name,rows],n)=>btn('example:'+n,name)).join('')}</div>
  <div class="st-stamp">${Array.from({length:9},(_,n)=>{let o=parts.find(t=>t.dx===n%3-1&&t.dy===Math.floor(n/3)-1);return `<div class="${n===4?'mid':''}">${o?`<canvas id="part${n}"></canvas>${defs[o.k][0]}`:'·'}</div>`}).join('')}</div>
  <div class="st-acts">${btn('take','从地图取样')}${btn('rotate','旋转布局')}${btn('keep','收藏')}</div>
  ${btn('stamp','回地图选中心格放置','outline')}<small>如有格子被占用，整组保留原状。一次撤回可收起整组。</small>`
 }
 function panel(){
  const m=proposal?current(proposal):now()
  if(mode==='init')return '<aside class="st-pane tisya-init-tip"><b>只初始化人物</b><small>原地图、楼层、装备和经营进度保持原样。填入草稿后可继续捏人，核对档案，再采用并保存。</small></aside>'
  return `<div class="st-pane"><div class="row"><b id="sceneCaption">${E(m.title)}</b><small>${m.w} × ${m.h}</small></div><canvas id="modelScene"></canvas>
  <div id="st-cast">${team.map((p,i)=>btn('focus:'+i,`<canvas id="id${i}"></canvas><strong>${E(p.values.name)}</strong><small>${E(p.values.public_identity)}</small>`,j===i?'here':'')).join('')}</div>
  <div class="st-acts">${btn('apply',proposal?'采用新地图与人物':'采用人物改动','main')}${btn('card','导出图鉴')}</div>
  <small>${proposal?'新地图会重置当前布局。可回地图恢复上次开局。':'未采用的编辑保留在本次草稿中。'}</small>
  </div>`
 }
 function paint(){
  const cast=toCast(team),m=proposal?current(proposal):now()
  let view={...m}
  if(mode==='orn'&&obj(m)){
   const o=obj(m)
   view={...m,items:{...m.items,[o.x+','+o.y]:{...o,decor}}}
   if($('deco'))iconFor($('deco'),obj(view),m.plan?.theme||0)
  }
  if($('modelScene'))draw($('modelScene'),view,{art,cast:cast.colors,clean:true})
  const show=(canvas,p,i)=>{
   const image=dressed?.(p,i)?.image
   showFigure(canvas,image||figure(p))
  }
  team.forEach((p,i)=>{for(let key of ['id','who'])if($(key+i))show($(key+i),p,i)})
  if($('initActor'))show($('initActor'),opening.proposed(),j)
  if($('puppet')){
   show($('puppet'),char(),j)
   $('appearance').textContent=cast.words[names[j]]
  }
  for(let t of parts){let c=$('part'+((t.dy+1)*3+t.dx+1));if(c)iconFor(c,t)}
 }
 function render(){
  const y=window.scrollY
  root.innerHTML=`<header><div><div class="eyebrow">缇斯亚　/　世界工坊</div><h1>造物工坊</h1></div>${btn('leave','‹ 回地图','outline')}</header>${bar()}
  <div class="studio"><article class="st-main">${({world,init,dress:wardrobe,file:files,orn:ornament})[mode]()}</article>${panel()}</div>`
  paint();window.scrollTo(0,y)
 }


 function preview(){
  if(!spec.world.trim()||!spec.city.trim()||!spec.landmark.trim())throw Error('补齐世界、城市和地标名称')
  spec.seed=seed=seed||'1753';spec.generated=true
  proposal=setup(atlas(spec.world,spec.city,spec.landmark,structuredClone(spec)));proposal.team=team
  peek(proposal)
 }
 function change(e){
  if(!mode)return
  const {id,value,checked}=e.target,p=char()
  if(mode==='init'){opening.change(e.target);return}
  if(id==='raw')source=value
  if(id==='seed')seed=value
  if(id==='complete'){full=checked;render()}
  if(id.startsWith('rng-'))groups[id.slice(4)]=checked
  if(id.startsWith('sp-'))spec[id.slice(3)]=e.target.tagName==='SELECT'?+value:value
  if(id.startsWith('related-')){let [,n,z,k]=id.split('-');p.linked[n][z][k]=value}
  if(id.startsWith('field-')){
   let k=id.slice(6);setField(p,k,value)
   root.querySelector('[data-st="fromLook:'+k+'"]')?.remove()
   if(!p.locked.includes(k))p.locked.push(k)
   let b=root.querySelector('[data-st="lock:'+k+'"]');b.classList.add('here');b.textContent='已锁'
   $('count').textContent=tables[0].fields.filter(([q])=>p.values[q]?.trim()).length
   for(let k of ['id','who'])if($(k+j))$(k+j).nextElementSibling.textContent=p.values.name
   paint()
  }
  if(id.startsWith('pub-')){
   let k=id.slice(4);p.visible=p.visible.filter(i=>i!==k);if(checked)p.visible.push(k)
  }
  if(id.startsWith('color-')){
   const k=id.slice(6);setLook(p,k,value);$('text-'+k).textContent=value;paint()
  }
  if(id==='badge'||id==='flip'||id==='tint'){decor[id]=id==='flip'?checked:id==='badge'?Number(value):value;paint()}
 }
 const report=err=>toast(err.message)
 root.addEventListener('input',change)
 function handle(action){
  let [k,l,z]=action.split(':'),p=char(),m=now(),a=get()
  if(k==='leave'){if(!confirm('返回地图？未采用的人物和地图草稿将丢弃。'))return;return leave()}
  if(k.startsWith('init')&&k!=='init'){
   const next=opening.act(k)
   if(next){reinitialized.add(j);team[j]=next;return open('dress',j)}
   if(k==='initPreview'||k==='initBack')window.scrollTo(0,0)
   return
  }
  if(['world','init','dress','file','orn'].includes(k)){
   if(k==='init'&&proposal)return toast('先处理创世地图草稿，再单独初始化人物')
   if(k==='orn'&&proposal){toast('先采用这张新图，再给地图对象装点');return}
   return open(k)
  }
  if(k==='who'||k==='focus'){opening.reset();j=+l;if(k==='focus')return open('dress')}
  if(k==='sample')source=demo
  if(k==='clear')source=''
  if(k==='shuffle')seed=fresh()
  if(k==='roll'){
   if(!seed)seed=fresh()
   const data=propose(spec,team,source,groups,seed,j)
   if(groups.identity)team.forEach((_,i)=>{if(i===j||groups.others)reinitialized.add(i)})
   team=data.team;spec=data.spec;if(groups.world)seed=spec.seed;hitCount=data.hits
   if(groups.world)preview()
   render();toast('识别 '+hitCount+' 项 · 请先预览')
   $('modelScene').scrollIntoView({block:'center'});return
  }
  if(k==='plan'){preview();render();$('modelScene').scrollIntoView({block:'center'});return}
  if(k==='fromLook'){
   const v=appearanceSuggestion(p,l)
   if(!v)return toast('已有内容或已锁定，请直接编辑档案')
   setField(p,l,v);p.locked.push(l)
   toast('已填入草稿。是否公开由你选择')
  }
  if(k==='setgroup')where=+l
  if(k==='lock') {
   const key=action.slice(5);p.locked=p.locked.includes(key)?p.locked.filter(i=>i!==key):p.locked.concat(key)
  }
  if(k==='set')setLook(p,l,z.startsWith('#')?z:Number(z))
  if(k==='link'||k==='unlink'){
   if(k==='link')p.linked[l].push({})
   else if(confirm('移除这条草稿记录？'))p.linked[l].splice(+z,1)
   render();let det=root.querySelectorAll('.recs')[+l];det.open=true;det.scrollIntoView({block:'center'});return
  }
  if(k==='redress'||k==='rollbio')randomize(p,prng(fresh()),k==='redress'?{look:true}:{identity:true,nature:true},spec.focus)
  if(k==='tint')decor.tint=l||''
  if(k==='example')parts=structuredClone(formations(m).concat(stored.map(t=>['',t]))[+l][1])
  if(k==='take'){const items=sample(m);if(!items.length)throw Error('附近没有可复制的公开造型');parts=items}
  if(k==='rotate')parts=turn(parts)
  if(k==='keep'){stored.push(structuredClone(parts));a.stencils=structuredClone(stored);options.changed();toast('已加入组合，回地图后请保存')}
  if(k==='stamp'){
   if(!parts.every(t=>kit(m).includes(t.k)))throw Error('这个组合不适用于本层')
   mode='';stamp(parts);window.scrollTo(0,0);return
  }
  if(k==='actorReset'){delete p.pixel}
  if(k==='actorPixels'){
   if(proposal)throw Error('请先采用新地图')
   return pixelDesk(actorBase(p),(f,book)=>{
    if(team.some(v=>!v.values.name?.trim()||v.values.name.length>24))throw Error('请检查同行人名称')
    saveActorArt(p,f);updateShares(a);a.team=team;a.partBook=book;mode='';apply(a);window.scrollTo(0,returnPoint||0)
   },actorSpec(p.look),a.partBook,partsForEquipment())
  }
  if(k==='pixels'||k==='itemPixels'||k==='tilePixels'){
   const tile=k==='tilePixels',type=tile?ground(m,m.pick.x,m.pick.y):obj(m).k
   const spec=k==='pixels'?undefined:surfaceSpec(type,tile)
   const data=tile?m.tilesArt?.[key(m.pick.x,m.pick.y)]:decor.facade||decor.pixel
   return pixelDesk(!tile||data?.source===type?data:null,(f,book)=>{
    if(tile)edit(a,'tileArt',f)
    else edit(a,'decorate',{flip:decor.flip,[k==='pixels'?'facade':'pixel']:f})
    a.partBook=book;options.changed();leave()
   },spec,a.partBook)
  }
  if(k==='clearTile'){edit(a,'tileArt',null);options.changed();return leave()}
  if(k==='unbuild'){delete decor.facade;delete decor.pixel}
  if(k==='paint'){edit(a,'decorate',decor);options.changed();return leave()}
  if(k==='apply'){
   if(proposal&&(spec.seed!==seed||JSON.stringify(spec)!==JSON.stringify(proposal.plan)))throw Error('地图设置已改，请先回创世页按这些设置排图')
   if(team.some(p=>!p.values.name?.trim()||p.values.name.length>24))throw Error('人物需要 1 至 24 字的显示名称')
   if(proposal&&!confirm('采用新地图？原地图可以恢复一次。经营进度保留。'))return
   const next=proposal||a;if(next===a)updateShares(a);next.team=structuredClone(team);mode='';apply(next);window.scrollTo(0,0);return
  }
  if(k==='card'){photo(proposal||a,team);return}
  render()
 }
 root.addEventListener('click',e=>{
  const ctl=e.target.closest('[data-st]')
  if(!ctl||!mode)return
  try{handle(ctl.dataset.st)}catch(e){report(e)}
 })
 return {open,active:()=>!!mode,openingReport:opening.report}
}

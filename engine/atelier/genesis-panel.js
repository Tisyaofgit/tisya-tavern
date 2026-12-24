import {families,modules,catalog} from './genesis-catalog.mjs'
import {registerSheet,actor,newDraft,groups,sheet,cell,review,revise,confirmCore,archive,toPerson,parseChanges,stageChanges,applyChanges,problem,summary} from './genesis.mjs'
import {tables} from './fields.mjs'
import {interpret,person,propose} from './design.mjs'
import {artPrompt} from './art-prompts.mjs'
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(key,text,cls='',off=false)=>`<button type="button" class="${cls}" data-g="${esc(key)}" ${off?'disabled':''}>${esc(text)}</button>`
const option=(k,x,v)=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(x)}</option>`
const box=(id,v,ph='',size=2,max=8000,lock=false)=>`<textarea rows="${size}" maxlength="${max}" placeholder="${esc(ph)}" data-edit="${esc(id)}" ${lock?'readonly':''}>${esc(v)}</textarea>`
const state={empty:'待填',draft:'手稿',review:'待审',pass:'已过稿',return:'已打回',omit:'留白'}
const intro={plan:'靠什么生活？为了守住它，做过哪件不体面的事？',tags:'只留能改变选择的几个词',unique:'换一个人，哪场戏就不能发生了？',anchor:'最想玩到什么？哪些设定不能改？',trial:'写一个让选择落地的瞬间',open:'尚未决定的部分可留白',voicePrompt:'Pitch, texture, diction, pace, pauses, emotion…'}
const owner={cells:'资料表',archive:'归档表',tags:'标签与心性'}
const people=['主控','同行一','同行二','同行三']
const filters={any:'全部',open:'未审',back:'待修',done:'过稿',missing:'待填',history:'有改稿'}
const filterFor=(c,mode)=>({any:true,open:['draft','review'].includes(c.status),back:c.status==='return',done:c.status==='pass',missing:c.status==='empty',history:!!c.history.length})[mode]
const safeKey=k=>catalog.has(k)||/^P01\.[123]$/.test(k)
const blankBook=()=>({drafts:{},library:[],active:'P01'})
export const sample=`format: tisya.worldline-pack/1
id: harbor
version: 1.0.0
name: 港口居民
forms:
  - id: watch
    label: 值夜
    fields:
      - {id: shift, label: 班次, type: enum, options: [早班, 晚班], required: true}
      - {id: rounds, label: 巡逻次数, type: integer}`

export function genesisPanel({root,get,options,leave,adopt,toast,enroll}){
 let active=false,epoch=0,timer,book,registry,d,screen='core',part='P01',filter='any',picking='',family='P',selected='',status='empty',code='OK',changes=[],repair=false,ignored=0
 const scratch=new Map()
 let page=0
 const size=12
 const field=k=>d.cells[k]||{value:'',motif:'',tags:[],note:'',status:'empty',history:[]}
 const library=()=>book.library
 const changed=()=>{get().genesis=book;options.changed()}
 const currentSlot=()=>Number(book.active.split('.')[1])||0
 const go=target=>{page=0;screen=target;picking='';filter='any';window.scrollTo(0,0)}
 const byEdit=k=>root.querySelector('[data-edit="'+k+'"]')
 function load(key){
  if(!safeKey(key))return
  book.active=key
  d=registerSheet(book.drafts[key]??=newDraft(key.split('.')[0]),registry.forms)
  part=d.id;family=d.id[0]
  go(d.approved?'file':'core')
 }
 function banner(){
  const s=summary(d)
  return `<div class="gs-banner"><div class="gs-line"><div><small>缇斯亚　/　创世手稿　✦　${actor(d)?people[currentSlot()]:d.id}</small><h1>${esc(actor(d)?field('name').value||'人物写卡台':catalog.get(d.id).title)}</h1></div>${button('map','返回地图')}</div>
  <div class="gs-line"><select aria-label="当前手稿" data-sel="draft">${people.map((t,i)=>option(i?'P01.'+i:'P01',t,book.active)).join('')}${!actor(d)?option(d.id,catalog.get(d.id).title,book.active):''}</select>${button('blueprint','68 项蓝图',screen==='blueprint'?'main':'')}</div>
  <small>过稿 ${s.passed}　待审 ${s.pending}　打回 ${s.returned}　·　手动保存</small></div>
  <div class="gs-steps">${[['core','讨论'],['file','档案'],['check','审稿'],['library','定稿库']].map(([id,t])=>button('tab:'+id,t,id===screen?'gs-current':'',!d.approved&&['file','check'].includes(id))).join('')}</div>`
 }
 function fieldView(r){
  const {key:k,label}=r,c=field(k),lock=['pass','omit'].includes(c.status)
  const issue=c.value&&problem(k,c.value,r),opts=r.type==='BOOLEAN'?['true','false']:Array.isArray(r.options)?r.options:null
  const edit=opts&&!lock?`<select data-edit="v:${esc(k)}">${option('','请选择',c.value)+opts.map(x=>option(x,x,c.value)).join('')}</select>`:box('v:'+k,c.value,(actor(d)&&intro[k])||r.hint||'',k==='plan'||k==='portrait'?4:2,8000,lock)
  const must=r.required||['plan','tags','unique','anchor','name'].includes(k)
  const editTools=button('pick:'+k,'＋ 标签与母题')+(k==='portrait'&&!c.value?button('portrait','按像素外形起草'):'')+button('pass:'+k,'过稿','gs-ok')+(!must?button('omit:'+k,'留白'):'')
  return `<article class="gs-card gs-${c.status}" data-cell="${esc(k)}"><div class="gs-line"><b>${esc(label)}${must?' *':''}</b><small>${owner[r.owner]||'设计'} · ${state[c.status]}</small></div>
  ${r.type?`<details><summary>${r.row} · ${esc(r.type)} · ${esc(k)}</summary>${esc(r.hint)} ${r.ref?'引用 '+esc(r.ref):''}</details>`:''}
  ${edit}${issue?'<em>'+esc(issue)+'</em>':''}
  ${c.history.length?'<details><summary>对照旧稿 · '+c.history.length+'</summary>'+[...c.history].reverse().map(v=>'<p>'+esc(v.value)+'<br><em>'+esc(v.note)+'</em></p>').join('')+'</details>':''}
  <div class="gs-actions">${c.tags.map(t=>'<span>'+esc(t.label)+'</span>').join('')}${lock?button('edit:'+k,'重新编辑'):editTools}</div>
  ${c.motif?'<p>母题　'+esc(c.motif)+'</p>':''}
  ${picking===k?`<div class="gs-picker">${box('motif:'+k,c.motif,'这一栏独有的意象、物件或动作',2,600)}<input placeholder="检索标签或别名" data-edit="search"><div class="gs-actions" data-tags></div>${(['tags','character_tag_ids','core_personality_tags'].includes(k)?button('tagsToText:'+k,'用所选标签填入'):'')+button('pick:'+k,'收好')}</div>`:''}
  ${lock?'':`<details ${c.note?'open':''}><summary>修改意见与退回</summary>${box('note:'+k,c.note,'这一版哪里不对？下一版要保留什么？',2,2000)}${button('return:'+k,'打回这栏')}</details>`}
  </article>`
 }
 function refs(){
  return `<details><summary>参考定稿 · ${d.refs.length}</summary>${library().map(item=>`<article>${button('ref:'+item.uid,(d.refs.includes(item.uid)?'取消引用 ':'引用 ')+item.uid+' '+item.title)}<p>${esc(item.values.plan)}</p></article>`).join('')||'定稿后可以按版本引用。'}</details>`
 }
 function coreView(){
  return `<div class="gs-grid"><div><h2>起笔</h2>
  <label>原始语料　<small>仅本次打开可见</small>${box('source',scratch.get(book.active),'几句对白、场景、原设，或每行一个「字段名：内容」',5,24000)}</label>
  <label>灵感母题${box('motif',d.motif,'反复出现，意义却逐渐改变的东西')}</label>
  <label>讨论摘记${box('discussion',d.discussion,'备选方向、分歧和已敲定的取舍',4)}</label>
  <h2>逐次校准</h2>${d.notes.map((x,i)=>'<p class="gs-quote">'+(i+1)+'　'+esc(x)+'</p>').join('')}
  ${box('pendingNote',d.pendingNote,'把你刚说的那句原话留在这里')}${button('record','记下原话')}
  <p>定稿前可反复改。原始语料以外的手稿随工坊保存，留在本聊天。此页不会请求模型。</p>
  ${refs()}</div><div><h2>收束成方案</h2>${sheet(d).filter(x=>x.part==='core'&&!x.optional).map(fieldView).join('')}
  <details data-more><summary>创世命题 · 备选方向、写坏风险与审阅</summary>${sheet(d).filter(x=>x.optional).map(fieldView).join('')}</details>
  ${button('confirm',d.approved?'进入档案':'确认方案，展开档案','main gs-wide')}</div></div>`
 }
 function tools(){
  return `<details class="gs-tools"><summary>资料导入与选配表单</summary>
  ${actor(d)?`<p>仅补空栏，先看差异。</p><div class="gs-actions">${button('source','读取语料')+button('seed','随机候选')+button('team','读取工坊人物')+button('profile','选择本聊档案')}</div><div class="gs-actions">${tables.slice(1).map((t,i)=>button('link:'+i,'＋ '+t.title+' '+d.linked[i])).join('')}</div>
  <div class="gs-actions">${button('media:portrait','英文立绘')+button('media:voicePrompt','英文音色')}</div>`:''}
  <p>选配已注册的表单 · 加入当前分项</p>
  <div class="gs-line"><select aria-label="内置表单" data-sel="attached">${registry.forms.filter(f=>f.extra&&!f.pack&&!d.extras.some(x=>x.id===f.id)).map(f=>option(f.id,(owner[f.owner]||'')+' · '+f.title,'')).join('')}</select>${button('attach','加入本项')}</div>
  <p>已启用的世界包</p>
  <div class="gs-actions">${registry.forms.filter(f=>f.pack).map(f=>button('extra:'+f.id,f.pack+' / '+f.title,'',d.extras.some(e=>e.id===f.id))).join('')||'没有已启用且完成表注册的世界包。'}
  ${d.extras.map(x=>button('detach:'+x.id,'移除 '+x.title)).join('')}</div>
  <details><summary>世界包 YAML 示例</summary><p>保存为 .yaml，从设置的「内容包与程序包」导入并启用，重新打开写卡台。</p><pre>${esc(sample)}</pre></details></details>`
 }
 function shownRows(all){
  const rows=sheet(d).filter(r=>r.part!=='core'&&(all||r.part===part)&&filterFor(field(r.key),filter))
  const total=Math.ceil(rows.length/size)
  page=Math.min(page,Math.max(0,total-1))
  return {total,rows:rows.slice(page*size,(page+1)*size)}
 }
 function fileView(all){
  const {total,rows}=shownRows(all)
  const nav=total<2?'':'<div class="gs-line">'+button('previousPage','上一页','',page===0)+'<small>'+(page+1)+' / '+total+'</small>'+button('nextPage','下一页','',page+1===total)+'</div>'
  return `<div class="gs-line">${all?'<h2>全稿审阅</h2>':'<select data-sel="part" aria-label="档案分项">'+groups(d).map(k=>option(k,k+' '+catalog.get(k).title,part)).join('')+'</select>'}
  <select data-sel="filter" aria-label="筛选字段">${Object.entries(filters).map(([k,t])=>option(k,t,filter)).join('')}</select></div>
  ${all?'<p>过稿后锁定。未写的非必填栏可在入库时确认留白。</p>':tools()}
  <div class="gs-actions">${button('paste','粘贴改稿')+button('batch','通过本页已填栏','gs-ok')+(all?button('archive','定稿入库','main'):button('tab:check','审稿'))}</div>
  ${refs()}${nav}<div class="gs-fields">${rows.map(fieldView).join('')||'<p>这次筛选没有匹配的字段。</p>'}</div>
  ${nav}${all?button('archive','定稿入库','main gs-wide'):button('next','下一项　›','main gs-wide')}`
 }
 function moduleView(){
  return `<h2>创世蓝图</h2><div class="gs-actions">${Object.entries(families).map(([id,t])=>button('group:'+id,t,id===family?'main':'')).join('')}</div>
  <small>人物十项共用一份设计，其他分项可独立审稿和引用。</small>
  ${modules.filter(x=>x.id[0]===family).map(({id,title,labels})=>{
   const n=library().filter(i=>i.fields.some(r=>r.part===id)).length
   return `<div class="gs-index">${button('open:'+id,id+'　'+title+'　›')}<small>${n?n+' 份定稿　':''}${esc(labels.join(' · '))}</small></div>`
  }).join('')}`
 }
 function registration(item){
  const fields=registry.forms.find(t=>t.id===tables[0].id).fields
  const pick=fields.filter(x=>['TEXT','LONG_TEXT'].includes(x.type)&&!x.ref&&!['name','true_name','true_name_lock','current_thought'].includes(x.key)&&item.values[x.key])
  return '<details><summary>登记为新角色 · 选择公开内容</summary><p>上方选主控会在确认后绑定，选择同行会保留当前主控。原始语料、关联表和附表留在工坊。</p>'+pick.map(f=>'<label><input type="checkbox" data-visible="'+esc(f.key)+'"> '+esc(f.label)+'　'+esc(item.values[f.key])+'</label>').join('')+button('enroll','预览正式登记')+'</details>'
 }
 function libraryView(){
  const item=library().find(x=>x.uid===selected)
  if(item)return `${button('index','‹ 定稿库')}<h2>${esc(item.title)} · ${esc(item.uid)}</h2>
  ${item.fields.map(r=>'<div class="gs-index"><small>'+esc(r.part+' · '+r.label)+'</small><p>'+esc(item.values[r.key])+'</p></div>').join('')}
  ${actor(item)?`<label>载入位置<select data-sel="slot">${people.map((x,i)=>option(i,x,currentSlot())).join('')}</select></label>
  <p>载入会替换该位置的工坊人物。正式身份单独登记，只写入勾选的公开文本。</p>${button('apply','载入工坊人物','main')+registration(item)}`:''}
  ${button('fork','从这一版续改')}`
  return `<h2>本聊定稿库</h2>${[...library()].reverse().map(i=>'<div class="gs-index">'+button('view:'+i.uid,i.uid+'　'+i.title+'　›')+'<small>'+esc(catalog.get(i.id).title)+' · '+i.fields.length+' 栏</small></div>').join('')||'<p>还没有定稿。手稿和退回件会留在原处。</p>'}
  ${button('new','开一份新稿')}`
 }
 function draw(){
  if(!active)return
  root.innerHTML=`<section id="genesis">${banner()}<div class="gs-body">${screen==='core'?coreView():screen==='blueprint'?moduleView():screen==='library'?libraryView():screen==='paste'?pasteView():screen==='profile'?profiles():screen==='diff'?diffView():fileView(screen==='check')}</div></section>`
  if(picking)tagList('')
 }
 function tagList(q){
  const pane=root.querySelector('[data-tags]')
  if(!pane)return
  const tags=field(picking).tags
  pane.innerHTML=registry.tags.map((t,i)=>({t,i})).filter(({t})=>[t.label,t.category,t.id,...(t.aliases||[])].join(' ').toLowerCase().includes(q.toLowerCase())).map(({t,i})=>button('tag:'+i,t.label,tags.some(x=>x.id===t.id)?'main':'')).join('')||'没有匹配项'
 }

 let choices=[],paste='',home='file'
 function pasteView(){
  return `<h2>本地改稿</h2><p>可粘贴归档分组，例如「【人物原点档案／1】」换行后填编号和内容。也可每行写「字段名：新稿」。过稿与留白栏不会被替换。</p>
  ${box('paste',paste,'措辞：说起坏消息时，总要先报时。',9,60000)}
  <div class="gs-actions">${button('parse:back','只改打回栏','main')+button('parse:empty','只补空栏')+button('tab:file','取消')}</div>`
 }
 const profiles=()=>'<h2>本聊公开人物</h2>'+choices.map(({name,identity},i)=>button('read:'+i,name+' · '+(identity||'未填身份')+' · '+(i+1))).join('')+button('tab:file','取消')
 function diffView(){
  return `<h2>本次候选 · ${changes.length}</h2><p>${ignored?'跳过 '+ignored+' 行未匹配、重复或受保护的内容。':''}已过稿的不变，采用后仍要审稿。</p>
  ${changes.map((x,i)=>`<article class="gs-card"><label><input type="checkbox" data-change="${i}" checked> ${esc(x.label)}</label>
  ${x.prior?'<p>旧稿　'+esc(x.prior)+'</p>':''}${x.note?'<em>'+esc(x.note)+'</em>':''}<p>${esc(x.value)}</p></article>`).join('')}
  ${button('take','采用所选','main',!changes.length)+button('tab:'+home,'取消')}`
 }
 function preview(values){
  repair=false;ignored=0;home='file'
  changes=stageChanges(d,values)
  go('diff')
 }
 function edit(e){
  if(!active)return
  const n=e.target,key=n.dataset.edit
  if(!key)return
  const [kind,k]=key.split(':'),v=n.value
  if(kind==='search'){tagList(v);return}
  if(kind==='source'){scratch.set(book.active,v);return}
  if(kind==='paste'){paste=v;return}
  if(kind==='v')revise(d,k,v)
  else if(k)cell(d,k)[kind]=v
  else d[kind]=v
  changed()
 }
 function fail(e){
  const raw=e?.message
  toast(raw==='GENESIS_STALE'?'稿件已变化，请重新预览':/^[\u4e00-\u9fff]/.test(raw)?raw:'操作未完成，请检查字段或重读表单')
 }
 function select(e){
  if(!active)return
  const {sel}=e.target.dataset,v=e.target.value
  if(!sel)return
  page=0
  if(sel==='draft'){load(v);changed()}
  else if(sel==='part'){part=v;filter='any';picking=''}
  else if(sel==='filter'){filter=v;picking=''}
  else return
  draw()
 }
 async function read(fn,finish){
  const id=++epoch
  clearTimeout(timer)
  status='collecting';code='OK'
  root.inert=true
  const live=()=>active&&epoch===id&&options.current()
  try{
   const value=await Promise.race([fn(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),15000)})])
   if(!live())return
   status='available';finish(value);draw()
  }catch(e){
   if(!live())return
   status=e.message==='timeout'?'timeout':'error';code=status==='timeout'?'WORKSHOP_TIMEOUT':'GENESIS_SCHEMA'
   if(!d)close()
   toast('无法读取当前表单或人物，请重开工坊')
  }finally{if(epoch===id){root.inert=false;clearTimeout(timer)}}
 }
 function action(op,k){

  if(op==='map')return close()
  if(op==='nextPage'||op==='previousPage'){page+=op==='nextPage'?1:-1;picking='';window.scrollTo(0,0)}
  if(op==='tab'){selected='';go(k)}
  if(op==='group')family=k
  if(op==='blueprint')go('blueprint')
  if(op==='open'){
   load(k[0]==='P'?(actor(d)?book.active:'P01'):k)
   part=k;changed()
  }
  if(op==='next'){
   const next=groups(d)[groups(d).indexOf(part)+1]
   if(next){part=next;go('file')}else go('check')
  }
  if(op==='record'){
   if(!d.pendingNote.trim())throw Error('请先写下校准原话')
   d.notes.push(d.pendingNote);d.pendingNote='';changed()
  }
  if(op==='pick'){picking=picking===k?'':k}
  if(op==='tag'){
   const t=registry.tags[k],target=cell(d,picking)
   if(target.tags.some(x=>x.id===t.id))target.tags=target.tags.filter(x=>x.id!==t.id)
   else target.tags.push({id:t.id,label:t.label})
   changed()
   const q=byEdit('search').value,el=root.querySelector('[data-tags]'),offset=el.scrollTop
   tagList(q);el.scrollTop=offset;return
  }
  if(op==='tagsToText'){
   const selected=cell(d,k).tags
   if(!selected.length)throw Error('先选一个标签')
   revise(d,k,k==='character_tag_ids'?JSON.stringify(selected.map(t=>t.id)):selected.map(t=>t.label).join('、'))
   picking='';changed()
  }
  if(['pass','edit','return','omit'].includes(op)){
   review(d,k,op==='edit'?'draft':op);picking='';changed()
   if(!d.approved&&screen!=='core')go('core')
  }
  if(op==='confirm'){confirmCore(d);changed();go('file')}
  if(op==='batch'){
   const todo=shownRows(screen==='check').rows.filter(x=>['draft','review'].includes(field(x.key).status))
   if(!todo.length)throw Error('当前没有可通过的栏')
   for(const row of todo){const msg=problem(row.key,field(row.key).value,row);if(msg)throw Error('请核对「'+row.label+'」'+msg)}
   if(!confirm('确认已逐项看过这 '+todo.length+' 栏？打回项和空栏会保留。'))return
   for(const x of todo)review(d,x.key,'pass')
   changed()
  }
  if(op==='archive'){
   const s=summary(d)
   if(s.returned||s.pending){
    go('check');filter=s.returned?'back':'open';draw()
    toast(s.returned?'已定位打回栏，请先改稿':'已定位待审栏，请确认后入库');return
   }
   if(!confirm('将 '+s.passed+' 栏收入定稿库，另有 '+s.empty+' 栏空白。确认保留这些留白？'))return
   const item=archive(d,library(),true)
   selected=item.uid;changed();go('library');toast('已收入工坊定稿库，请点保存')
  }
  if(op==='fork'||op==='new'){
   const item=library().find(x=>x.uid===selected)
   const id=op==='new'?book.active:actor(item)?(actor(d)?book.active:'P01'):item.id
   if(!confirm('替换这一位置的工作稿？已有定稿会保留。'))return
   book.drafts[id]=op==='new'?newDraft(d.id):structuredClone(item.draft)
   scratch.delete(id);load(id);changed()
  }
  if(op==='view'){selected=k;window.scrollTo(0,0)}
  if(op==='index')selected=''
  if(op==='ref'){d.refs=d.refs.includes(k)?d.refs.filter(x=>x!==k):[...d.refs,k];changed()}
  if(op==='enroll'){
   const slot=Number(root.querySelector('[data-sel="slot"]').value)
   const p=toPerson(library().find(x=>x.uid===selected),slot)
   p.visible=[...root.querySelectorAll('[data-visible]:checked')].map(x=>x.dataset.visible)
   return enroll(slot,p)
  }
  if(op==='apply'){
   const slot=Number(root.querySelector('[data-sel="slot"]').value)
   if(!confirm('载入到'+people[slot]+'？此位置的工坊人物和外形将替换，外形共享关闭。'))return
   const item=library().find(x=>x.uid===selected)
   const p=toPerson(item,slot)
   active=false;adopt(slot,p);return
  }
  if(op==='attach'){k=root.querySelector('[data-sel="attached"]').value;op='extra'}
  if(op==='extra'){
   const form=registry.forms.find(x=>x.id===k&&x.extra)
   if(form&&!d.extras.some(x=>x.id===k))d.extras.push({part,id:k,title:form.title})
   changed();filter='any'
  }
  if(op==='detach'){
   if(!confirm('移除附表和本稿相应字段？已归档的版本不变。'))return
   for(const key of Object.keys(d.cells))if(key.startsWith(k+'.'))delete d.cells[key]
   d.extras=d.extras.filter(x=>x.id!==k);changed()
  }
  if(op==='link'){
   if(d.linked[k]>=24)throw Error('单表最多 24 条草稿')
   d.linked[k]++;part=['P10','P08','P09'][k];changed();filter='any'
  }
  if(op==='media'){
   if(!d.media.includes(k)){d.media.push(k);changed()}
   part=k==='portrait'?'P03':'P06';filter='any'
  }
  if(op==='portrait'){
   const values=Object.fromEntries(Object.entries(d.cells).filter(([,x])=>x.status!=='omit').map(([k,x])=>[k,x.value]))
   const p=toPerson({id:d.id,values,draft:d},currentSlot())
   preview({portrait:artPrompt('actor:0','portrait',p.look)})
  }
  if(op==='profile')return read(()=>options.actorSheet(null),rows=>{choices=rows;go('profile')})
  if(op==='read')return read(()=>options.actorSheet(choices[k].id),preview)
  if(op==='team')preview(get().team[currentSlot()].values)
  if(op==='source')preview(interpret(scratch.get(book.active)||'').facts)
  if(op==='seed'){
   const i=currentSlot(),team=people.map((_,j)=>person(j))
   preview(propose({focus:get().plan?.focus||0},team,scratch.get(book.active)||'',{identity:true,look:true,nature:true},String(Date.now()),i).team[i].values)
  }
  if(op==='paste'){paste='';go('paste')}
  if(op==='parse'){
   repair=k==='back';home='paste'
   if(paste.trim().startsWith('【')){
    const input=options.readGenesisSheet(paste,registry.forms,sheet(d))
    changes=stageChanges(d,input.result,repair)
    ignored=input.ignored+Object.keys(input.result).length-changes.length
   }else ({changes,ignored}=parseChanges(d,paste,repair))
   go('diff')
  }
  if(op==='take'){
   const picked=[...root.querySelectorAll('[data-change]:checked')].map(n=>changes[n.dataset.change])
   if(!picked.length)throw Error('请至少勾选一栏')
   applyChanges(d,picked,repair);changed();go('check');filter='open';changes=[];paste=''
  }
  if(['media','link','extra'].includes(op)){
   const prefix=op==='media'?k:op==='link'?'r'+k+'_'+(d.linked[k]-1)+'_':k+'.'
   const pos=sheet(d).filter(x=>x.part===part).findIndex(x=>x.key.startsWith(prefix))
   if(pos>=0)page=Math.floor(pos/size)
  }
  const more=root.querySelector('[data-more]')?.open
  draw()
  if(more&&root.querySelector('[data-more]'))root.querySelector('[data-more]').open=true
  if(op==='pick'&&picking)byEdit('search')?.focus()
  if(op==='media'||op==='link'||op==='extra'){
   const key=op==='media'?k:op==='link'?'r'+k+'_'+(d.linked[k]-1)+'_':k+'.'
   root.querySelector('[data-cell^="'+key+'"]')?.scrollIntoView({block:'center'})
  }
 }
 function close(){
  active=false;++epoch;clearTimeout(timer);root.inert=false
  if(status==='collecting')status='unavailable'
  leave()
 }
 root.addEventListener('input',edit)
 root.addEventListener('change',select)
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-g]')
  if(!active||!b||b.disabled)return
  try{action(...b.dataset.g.split(':'))}catch(error){fail(error)}
 })
 function open(){
  active=true;d=null;book=get().genesis||blankBook()
  root.innerHTML='<section id="genesis"><h2>正在读入归档表单…</h2></section>'
  return read(()=>options.genesis(),value=>{
   registry=value
   if(!registry.forms.some(f=>f.id===tables[0].id))throw Error('GENESIS_SCHEMA')
   load(safeKey(book.active)?book.active:'P01')
  })
 }
 return {open,active:()=>active,dispose(){++epoch;clearTimeout(timer);active=false;scratch.clear()},
  report(){
   const s=d?summary(d):{}
   return {stage:status,code,forms:registry?.forms.length||0,files:book?.library.length||0,passed:s.passed||0,returned:s.returned||0}
  }}
}

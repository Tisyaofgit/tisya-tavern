import {manuscriptWorldbook} from '../worldline-worldbook.mjs'
import {normalizeIdentityName as tagKey} from '../common.mjs'
import {downloadJson} from '../browser-download.mjs'
import {genesisBooks} from './genesis-books.js'
import {assignPerson,historyId,outline,castOf} from './genesis-cast.mjs'
import {exportPersonEdition,previewPersonEdition,emptyPersonDraft,editionLimit} from './genesis-transfer.mjs'
import {mindPanel} from './genesis-mind.js'
import {nameReview,revisionPanel,repeatedDetails,compareNotice,reviewToggle,showComparison,repairReview,waitingNotice} from './genesis-revision.mjs'
import {scenePanel,sceneHints} from './genesis-scene.mjs'
import {portrayalPanel} from './genesis-portrayal.mjs'
import {materialEditor} from './genesis-materials.mjs'
import {commission} from './genesis-commission.js'
import {assignMotif,motifReview,templateParts,previewTemplate,applyTemplate,compositionStats,editionPerson,selectForm,formCount,setPartEnabled,partEnabled,selectedRows,draftTags} from './genesis.mjs'
import {families,modules,catalog,objectParts} from './genesis-catalog.mjs'
import {recordOpinion,opinion,citeOpinions,basisFor,discussionStats,registerSheet,actor,objectDraft,partSpec,newDraft,groups,sheet,cell,review,revise,confirmCore,archive,toPerson,parseChanges,stageChanges,applyChanges,problem,summary} from './genesis.mjs'
import {tables} from './fields.mjs'
import {interpret,person,propose} from './design.mjs'
import {artPrompt} from './art-prompts.mjs'
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const button=(key,text,cls='',off=false)=>`<button type="button" class="${cls}" data-g="${esc(key)}" ${off?'disabled':''}>${esc(text)}</button>`
const option=(k,x,v)=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(x)}</option>`
const box=(id,v,ph='',size=2,max=8000,lock=false)=>`<textarea rows="${size}" ${max==null?'':'maxlength="'+max+'"'} placeholder="${esc(ph)}" data-edit="${esc(id)}" ${lock?'readonly':''}>${esc(v)}</textarea>`
const state={empty:'待填',draft:'手稿',review:'待审',pass:'已过稿',return:'已打回',omit:'留白'}
const objectIntro={plan:'写清对象的范围，是哪一个、哪一件、哪一处，还是这一类？',unique:'可以完全互换。写清在哪些条件下能换、换后有什么差别。'}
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
 let selectedPerson=1
 let active=false,epoch=0,timer,book,registry,d,screen='core',part='P01',filter='any',picking='',family='P',selected='',status='empty',code='OK',changes=[],repair=false,ignored=0
 let atlasList=null,identity=null
 const roles=portrayalPanel({button,esc,option,state,people})
 const revision=revisionPanel({root,esc,button,option})
 const scene=scenePanel({button,esc,option,people})
 const roleButton=()=>d.id==='G06'&&d.approved?button('rehearse','换场试演'):actor(d)||d.id==='G05'?button('portrayal','演绎对读'):''
 const materials=materialEditor({button,esc,box})
 const scratch=new Map(),atlasCopies=new Map(),replies=new Map(),marked=new Set()
 const ai=options.genesisAI
 const mind=mindPanel({root,esc,button,project:ai?.project})
 let incoming=null,returnPage='discuss',batchNote='',calls=0,staged=0
 const write=commission({root,sending:()=>calls++,api:ai,esc,box,button,draw,
  namesView:changes=>namesView(changes),live:()=>active&&screen==='request'&&options.current(),
  source:()=>({...d,companion:currentSlot()>0,source:scratch.get(book.active)||'',
   references:library().filter(x=>d.refs.includes(x.uid)).map(({uid,title,values})=>({uid,title,values:{plan:values.plan}}))}),
  indicator:(stage,key)=>{status=stage;code=key}
 })
 let page=0,theme=0,motifName=''
 const size=12
 const field=k=>d.cells[k]||{value:'',motif:'',tags:[],note:'',status:'empty',history:[]}
 const library=()=>book.library
 const changed=()=>{get().genesis=book;options.changed()}
 const programs=genesisBooks({root,api:options.creationBooks,book:()=>book,registry:()=>registry,part:()=>part,
  replaceForms:forms=>{registry.forms=forms;registerSheet(d,forms)},current:()=>active&&options.current(),
  esc,button,option,changed,toast,read})
 const currentSlot=()=>Number(book.active.split('.')[1])||0
 const go=target=>{
  if(screen==='scene')scene.clear()
  if(screen==='portrayal')roles.clear()
  if(screen==='materials')materials.leave()
  identity=null;atlasList=null;if(target!=='import')incoming=null;if(screen==='request')write.discard();page=0;screen=target;picking='';filter='any';window.scrollTo(0,0)}
 const byEdit=k=>root.querySelector('[data-edit="'+k+'"]')
 function load(key){
  if(!safeKey(key))return
  marked.clear();batchNote='';theme=0;motifName='';book.active=key
  d=registerSheet(book.drafts[key]??=newDraft(key.split('.')[0]),registry.forms)
  part=d.id;family=d.id[0]
  go(d.approved?'file':actor(d)?'discuss':'core')
 }
 const steps=[['discuss','讨论'],['core','核心'],['file','档案'],['check','审稿']]
 function banner(){
  const s=summary(d),name=actor(d)?field('name').value||'人物手稿':catalog.get(d.id).title
  const stage=screen==='motifs'?'check':['request','tune','pins','materials','portrayal','scene'].includes(screen)?returnPage:screen
  return `<div class="gs-toolbar">${button('map','‹ 地图')+button('blueprint','创世 · 68 项')+button('tab:library','定稿库')}</div>
  <div class="gs-banner">
  ${options.genesisBanner?'<img alt="" src="'+esc(options.genesisBanner)+'">':''}
  <small>缇斯亚　/　创世写卡台</small><h1>${esc(name)}</h1>
  <select aria-label="当前手稿" data-sel="draft">${people.map((t,i)=>option(i?'P01.'+i:'P01',t,book.active)).join('')}${!actor(d)?option(d.id,catalog.get(d.id).title,book.active):''}</select>
  </div>
  <div class="gs-steps">${steps.map(([id,t],i)=>button('tab:'+id,'0'+(i+1)+' '+t,id===stage?'gs-current':'',!d.approved&&['file','check'].includes(id))).join('')}</div>
  <div class="gs-meta"><small>过稿 ${s.passed}　待审 ${s.pending}　待修 ${s.returned}</small><small>随工坊手动保存</small></div>`
 }
 const quote=x=>x?'<p class="gs-quote"><small>第 '+x.n+' 句 · '+esc(x.source)+'</small><br>'+esc(x.text)+'</p>':'<em>原话已变化</em>'
 function cited(item,c){
  if(!c?.basis)return ''
  const found=basisFor(item,c)
  if(!found)return '<em>原话依据已变化，请重新核对</em>'
  return '<details><summary>原话依据 · '+found.map(x=>'第 '+x.n+' 句').join('、')+'</summary>'+found.map(quote).join('')+'</details>'
 }
 function evidence(r,c,lock){
  if(r.part!=='core'&&r.part!=='G01')return ''
  const info=cited(d,c)
  if(lock||!d.notes.length&&!c.basis)return info
  const k=r.key
  if(picking!=='basis.'+k)return info+button('basis:'+k,c.basis?'重新核对依据':'引用校准原话')
  const marked=new Set((basisFor(d,c)||[]).map(x=>x.n))
  return info+'<div class="gs-picker"><b>原话依据</b><small>只为本栏标明出处。改口可改选，旧稿仍记原来的依据。未选的意见保留在讨论里。</small>'+
   d.notes.map((_,i)=>{
    const item=opinion(d,i+1)
    if(!item)return '<em>第 '+(i+1)+' 句已变化</em>'
    return '<label class="gs-line"><input type="checkbox" data-opinion="'+item.n+'" '+(marked.has(item.n)?'checked':'')+'>'+quote(item)+'</label>'
   }).join('')+'<div class="gs-actions">'+button('cite:'+k,'采用所选依据','gs-ok')+(c.basis?button('uncite:'+k,'解除引用'):'')+button('basis:'+k,'取消')+'</div></div>'
 }
 function fieldView(r){
  const {key:k,label}=r,c=field(k),lock=['pass','omit'].includes(c.status)
  const issue=c.value&&problem(k,c.value,r),opts=r.type==='BOOLEAN'?['true','false']:Array.isArray(r.options)?r.options:null
  const edit=opts&&!lock?`<select data-edit="v:${esc(k)}">${option('','请选择',c.value)+opts.map(x=>option(x,x,c.value)).join('')}</select>`:box('v:'+k,c.value,(actor(d)&&intro[k])||(objectDraft(d)&&objectIntro[k])||sceneHints[k]||r.hint||'',sceneHints[k]?6:k==='plan'||k==='portrait'?4:2,8000,lock)
  const must=r.required||['plan','tags','unique','anchor','name'].includes(k)
  const compare=c.status!=='omit'&&(r.type==='LONG_TEXT'||!r.type&&r.part!=='core'||['trial','plan','unique','anchor'].includes(k))?button('reviseView:'+k,'换路对读'):''
  const editTools=button('pick:'+k,'＋ 标签与母题')+(k==='portrait'&&!c.value?button('portrait','按像素外形起草'):'')+button('pass:'+k,'过稿','gs-ok')+(!must?button('omit:'+k,'留白'):'')
  return `<article class="gs-card gs-${c.status}" data-cell="${esc(k)}"><div class="gs-line"><b>${r.part!=='core'&&!lock?'<input type="checkbox" aria-label="选择 '+esc(label)+'" data-mark="'+esc(k)+'" '+(marked.has(k)?'checked':'')+'> ':''}${esc(label)}${must?' *':''}</b><small>${r.part!=='core'&&(!r.table||r.owner==='tags'||['JSON','OBJECT'].includes(r.type))?'手填':owner[r.owner]||'设计'} · ${state[c.status]}</small></div>
  ${r.type?`<details><summary>${r.row} · ${esc(r.type)} · ${esc(k)}</summary>${esc(r.hint)} ${r.ref?'引用 '+esc(r.ref):''}</details>`:''}
  ${edit}${compare}${evidence(r,c,lock)}${issue?'<em>'+esc(issue)+'</em>':''}
  ${c.history.length?'<details><summary>对照旧稿 · '+c.history.length+'</summary>'+[...c.history].reverse().map(v=>'<p>'+esc(v.value)+(v.motif?'<br>母题　'+esc(v.motif):'')+'<br><em>'+esc(v.note)+'</em></p>'+cited(d,v)).join('')+'</details>':''}
  <div class="gs-actions">${draftTags(registry,c.tags).map(t=>'<span>'+esc(t.label)+'</span>').join('')}${lock?button('edit:'+k,'重新编辑'):editTools}</div>
  ${c.motif?'<p>母题　'+esc(c.motif)+'</p>':''}
  ${picking===k&&!lock?`<div class="gs-picker"><small>首行写母题，下一行可写这一栏独有的用法。</small>${box('motif:'+k,c.motif,'首行填母题，换行写这一栏独有的用法',2,600)}<input placeholder="检索标签或别名" data-edit="search"><div class="gs-actions" data-tags></div>${(['tags','character_tag_ids','core_personality_tags'].includes(k)?button('tagsToText:'+k,'用所选标签填入'):'')+button('pick:'+k,'收好')}</div>`:''}
  ${lock?'':`<details ${c.note?'open':''}><summary>修改意见与退回</summary>${box('note:'+k,c.note,'这一版哪里不对？下一版要保留什么？',2,2000)}${button('return:'+k,'打回这栏')}</details>`}
  </article>`
 }
 function refs(){
  const people=(d.atlasPeople||[]).map((name,i)=>button('unrefAtlas:'+i,'移除引用 · '+name,'',materials.applied(book.active))).join('')
  return (people?'<div class="gs-actions"><small>前史可引用的人物</small>'+people+'</div>':'')+`<details><summary>参考定稿 · ${d.refs.length}</summary>${library().map(item=>`<article>${button('ref:'+item.uid,(d.refs.includes(item.uid)?'取消引用 ':'引用 ')+item.uid+' '+item.title)}<p>${esc(item.values.plan)}</p></article>`).join('')||'定稿后可以按版本引用。'}</details>`
 }
 // Use the selected reference list, never the entire library or story text.
 // Additional names are transient DOM values, outside source() and the draft.
 let nameStats=null
 const namesView=(changes=[])=>{
  const proposed=changes.find(x=>x.key==='name')?.value
  return '<details class="gs-tools" data-name-review data-proposed="'+esc(proposed||'')+'"><summary data-name-summary>人名对读</summary>'+
   '<small>随本稿姓名、关联人物、已选人物定稿和图鉴引用核对。只查同名、短名常见近音和换姓同名。艺名、字辈和同一人的称呼可以保留。</small>'+
   '<label>这稿另有的称呼<input data-name-current maxlength="1600" placeholder="用顿号分开"></label>'+
   '<label>前稿称呼<input data-name-prior maxlength="1600" placeholder="只贴要比较的名字"></label>'+
   '<div data-name-hints role="status"></div>'+
   '<small>读出声试试。若容易听错，看看家里、同事和听众会怎么称呼这个人。临时名单不保存、不随稿发送，重绘时清空。</small></details>'
 }
 function refreshNames(){
  const el=root.querySelector('[data-name-review]')
  nameStats=null
  if(!el||!options.current())return
  const extra=key=>el.querySelector('[data-name-'+key+']').value.split(/[、，,;；\n]/u)
  const main=actor(d)?field('name').value.trim():'',proposed=el.dataset.proposed
  const selected=new Set(d.refs),prior=[...d.atlasPeople||[]]
  if(proposed&&main&&main!==proposed)prior.push(main)
  if(selected.size)for(const item of library())if(selected.has(item.uid)&&actor(item))prior.push(item.title)
  const local=[proposed||main,...castOf(d).map(x=>x.name),...extra('current')]
  const {hits,partial}=nameReview(local,[...prior,...extra('prior')])
  nameStats={hits:hits.length,partial}
  el.querySelector('[data-name-summary]').textContent='人名对读'+(hits.length?' · '+hits.length+' 处可核对':'')+(partial?' · 仅显示部分':'')
  el.querySelector('[data-name-hints]').innerHTML=hits.map(x=>'<p>'+esc(x.name)+' ／ '+esc(x.other)+' · '+x.reason+'</p>').join('')+
   (partial?'<small>两侧各取前 96 个称呼，最多显示 8 对。可分批检查。</small>':hits.length?'':'<small>暂未找到相似称呼。</small>')
 }
 function notes(stage){
  const r=replies.get(book.active+stage)
  return `<div class="gs-ask">
  ${stage==='core'&&r?.body?'<p class="gs-letter">'+esc(r.body)+'</p>':''}
  ${r?.choices?.map((x,i)=>`<button type="button" class="gs-choice" data-g="vote:${i}"><i>${String.fromCharCode(65+i)}</i><span>${esc(x.text)}<small>${esc(x.source)}</small></span></button>`).join('')||''}
  <label>${r?.choices?.length?'或写下自己的答案':'逐次校准'}${box('pendingNote',d.pendingNote,'想看哪一面？有什么地方不能写偏？')}</label>
  <div class="gs-line"><small>已记录 ${d.notes.length} 句 · ${d.approved?'核心已确认':'核心待确认'}</small>${button('record','记下原话')}</div>
  ${d.notes.length?'<small>逐次原话仍随本稿预览。引用只在工坊显示，不会替你筛掉旧话。新增意见后请核对核心。</small>':''}
  ${d.notes.length?'<details><summary>查看校准原话</summary>'+d.notes.map((_,i)=>quote(opinion(d,i+1))).join('')+'</details>':''}</div>`
 }
 const previewButton=stage=>{
  if(!actor(d))return ''
  if(!ai)return '<small>当前未接入创世 AI，可以手动填写。</small>'
  if(d.approved&&stage==='discuss')return '<small>核心已确认，重新打开方案后可继续讨论。</small>'
  const name={discuss:d.discussion?'与 AI 继续打磨':'与 AI 讨论',core:'AI 设计核心',profile:'AI 生成档案',repair:'AI 返修所选'}
  return button('prepare:'+stage,name[stage]+' · 先预览','main')
 }
 const blankDestination=()=>actor(d)&&emptyPersonDraft(d)&&!scratch.get(book.active)
 function fileInput(){
  if(!actor(d))return ''
  return blankDestination()?`<details class="gs-tools"><summary>从人物成稿载入</summary>
   <small>选一份缇斯亚人物 JSON。只在本地预览，确认后放入当前空白手稿。</small>
   <input aria-label="选择人物成稿" type="file" data-edition accept=".json,application/json"></details>`:
   '<small>载入外部成稿时，请在上方切换到空白人物手稿。</small>'
 }
 function importView(){
  const {name,records,fields,phone,missing,skipped}=incoming
  return `<h2>核对人物成稿</h2><div class="gs-index"><b>${esc(name)}　→　${people[currentSlot()]}</b>
   <small>${records} 条记录　·　${fields} 栏待审</small>
   ${phone?'<em>包含手机或账号资料，可能有私人住址、号码和未公开信息。</em>':''}
   ${missing.length?'<em>未注册的表单　'+esc(missing.join('、'))+'</em><p>可取消载入，先启用对应的 YAML 包后重试。</p>':''}
   ${skipped?'<em>当前注册表无法识别的字段或标签将跳过，共 '+skipped+' 项。</em>':''}
   <p>确认后只写入空白手稿。请先审核核心，再逐栏审定。不会登记角色或写入手机。</p></div>
   <div class="gs-actions">${button('tab:discuss','取消')+button('importEdition',missing.length||skipped?'跳过缺失项，载入其余待审':'确认载入待审','main')}</div>`
 }
 function chooseEdition(file){
  if(!file)return
  if(!blankDestination())throw Error('请先切换至空白人物手稿')
  if(file.size>editionLimit)throw Error('人物成稿超过 16 MB')
  const slot=book.active
  return read(async()=>previewPersonEdition(await file.text(),registry),result=>{
   if(slot!==book.active||!blankDestination())throw Error('当前手稿已变化，请重新选择')
   incoming={...result,slot};go('import')
  },true)
 }
 function downloadEdition(item){
  const text=exportPersonEdition(item)
  if(item.fields.some(x=>registry.forms.some(f=>f.id===x.table&&f.phone))&&!confirm('成稿含手机或账号资料。确认将这些内容一起保存到本机？'))return
  const file=new Blob([text],{type:'application/json;charset=utf-8'})
  const a=root.ownerDocument.createElement('a')
  a.download='Tisya-'+item.uid+'.json'
  a.href=URL.createObjectURL(file)
  try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
 }
 function atlasView(){
  if(!actor(d)||!options.atlasSources)return ''
  if(!atlasList)return button('atlas','从图鉴选参考 · 世界观与关联人物')
  return `<section class="gs-card"><b>图鉴参考</b><small>只将勾选的可见主档复制到上方语料。可编辑，随预览确认发送。</small>
   ${atlasList.map(({title,group},i)=>`<label class="gs-line"><input type="checkbox" data-atlas="${i}"><span>${esc(group)} · ${esc(title)}</span></label>`).join('')||'<p>当前图鉴还没有可选的世界、规则或人物。</p>'}
   <div class="gs-actions">${button('atlasCopy','加入原始语料','',!atlasList.length)+button('atlasClose','取消')}</div></section>`
 }
 function coreView(){
  const discuss=screen==='discuss'
  const prompt=`<h2>${actor(d)?'从一个人开始':'素材与命题'}</h2>
  <label>原始语料　<small>仅本次打开保留</small>${box('source',scratch.get(book.active),'可以从一段原设、一句对白或一个场景开始。',5,null,materials.applied(book.active))}</label>
  ${materials.tools(book.active)}${discuss?roleButton():''}
  ${materials.applied(book.active)?'':atlasView()}
  ${actor(d)&&discuss&&ai&&!d.approved?'<small>写下点子，点「与 AI 讨论」预览。确认发送后，回答可采用到手稿。要继续打磨，选一个回答或写下意见并点「记下原话」。</small>':''}
  ${actor(d)?calendarInput():''}
  <label>灵感母题${box('motif',d.motif,'反复出现，意义却逐渐改变的东西')}</label>
  <div data-people-refs>${refs()}</div>`
  const record=`<label>讨论与试写${box('discussion',d.discussion,'保留有用的试写，记下分歧与取舍',4,60000)}</label>`
  if(discuss)return `<div class="gs-grid"><div>${prompt}${fileInput()}${actor(d)?mind.summary(d,registry):''}</div>
   <div>${record}${notes('discuss')}</div></div><div class="gs-sticky">${previewButton('discuss')+button('tab:core','去核心页　›')}</div>`
  return `<div class="gs-grid"><div><h2>${actor(d)?'人物核心':'核心设计'} · 试案</h2>${actor(d)?mind.summary(d,registry):''}${notes('core')}
  ${namesView()}${roleButton()}<details><summary>回看讨论与素材</summary>${prompt}${record}</details></div>
  <div>${sheet(d).filter(x=>x.part==='core'&&!x.optional).map(fieldView).join('')}
  <details data-more><summary>创世命题 · 备选方向、写坏风险与审阅</summary>${sheet(d).filter(x=>x.optional).map(fieldView).join('')}</details>
  </div></div><div class="gs-sticky">${!d.approved?previewButton('core'):''}${button('confirm',d.approved?'进入档案':'确认方案，展开档案','main')}</div>`
 }
 function calendarInput(){
  return '<label>故事参照日 · 公历<input data-edit="refDate" type="date" value="'+esc(d.refDate)+'"></label><small>填写后核对出生日期与周岁。其他历法可以留空。</small>'
 }
 function peopleView(){
  const count=d.linked[2]
  if(!count)return ''
  return '<div class="tisya-genesis-people"><small>逐一填入已确定的姓名，每人另建一份候选档案。留空只写来往。与主档分开审阅，不会自动写入故事。</small>'+
    Array.from({length:count},(_,i)=>'<label>关系 '+(i+1)+' · 另立人物档案<input data-person="'+i+'" maxlength="160" placeholder="输入姓名" value="'+esc(d.cast?.[i])+'"></label>').join('')+'</div>'
 }
 function formsView(){
  if(objectDraft(d))return `<details class="gs-tools" data-scope><summary>对象十项　·　已选 ${groups(d).length-1} 项</summary>
   <p>按这份稿的需要勾选。取消后内容留在手稿，重新勾选可恢复。选配表单在 ${d.id} 主项管理。</p>
   <div class="gs-scope">${[...objectParts.values()].map(({id,title})=>`<label class="gs-form"><input type="checkbox" data-part="${id}" ${partEnabled(d,id)?'checked':''}>${id} ${esc(title)}</label>`).join('')}</div>
   ${button('scopeDone','收起，开始填稿')}</details>`
  if(!actor(d))return ''
  const forms=registry.forms.filter(f=>f.phone||f.pack)
  function row({id,title,maxRecords=1,pack}){
   const count=formCount(d,id)
   const pick=maxRecords>1?' <select data-count="'+esc(id)+'" aria-label="'+esc(title)+'">'+Array.from({length:maxRecords+1},(_,i)=>option(i,i?i+' 组':'关闭',count)).join('')+'</select>':''
   return `<label class="gs-form"><input type="checkbox" data-form="${esc(id)}" ${count?'checked':''}><span>${esc(pack?pack+' / '+title:title)}</span>${pick}</label>`
  }
  return `<details class="gs-tools" data-scope><summary>本角色要填哪些表　·　${selectedRows(d).filter(x=>x.part!=='core').length} 栏</summary>
  <h3>人物主档</h3><div class="gs-scope">${groups(d).map(id=>`<label class="gs-form"><input type="checkbox" data-part="${id}" ${partEnabled(d,id)?'checked':''}>${id} ${esc(catalog.get(id).title)}</label>`).join('')}</div>
  <h3>人物与时序</h3>
  ${field('name').status==='pass'?'<p>主档　'+esc(field('name').value)+'</p>':'<label>主档姓名<input data-edit="v:name" maxlength="160" value="'+esc(field('name').value)+'"></label>'}
  ${calendarInput()}
  ${row({id:historyId,title:'个人前史 · P08',maxRecords:24})}
  <div class="gs-scope">${outline(d).map(([title,,period],i)=>'<label>'+esc(title)+'<input data-period="'+i+'" maxlength="80" value="'+esc(period)+'"></label>').join('')}</div>
  <small>每段分开记录当年的选择、后果和今天的影响。选定后可更改时期。</small>
  <h3>手机与网络</h3>${forms.filter(f=>f.phone).map(row).join('')}
  <small>电话与住址建议填虚构信息。账号未指定可见范围时按私密处理。</small>
  <h3>关联记录与声画</h3><div class="gs-scope">${tables.slice(1).map(t=>row({...t,maxRecords:24})).join('')+row({id:'portrait',title:'立绘 · Anima'})+row({id:'voicePrompt',title:'英文音色'})}</div>
  ${peopleView()}
  <h3>已启用的世界包</h3>${forms.filter(f=>f.pack).map(row).join('')||'<small>可在「资料导入」查看 YAML 示例。</small>'}
  <p>取消选择会保留草稿，姓名始终保留。选配表可独立使用。创作题和程序字段按需手填，模型只填写拟发消息内的栏位。</p>${button('scopeDone','完成选表','main gs-wide')}</details>`
 }
 function templateTools(){
  const items=library().filter(x=>templateParts(x).length)
  const attached=d.extras.filter(x=>x.id!==historyId&&!registry.forms.find(f=>f.id===x.id)?.phone)
  const rows=attached.map(x=>{
   const f=registry.forms.find(r=>r.id===x.id)
   const n=formCount(d,x.id),name=f?.title||x.title
   const select=f?.pack?'<select data-repeat="'+esc(f.id)+'" aria-label="'+esc(name+'组数')+'">'+Array.from({length:f.maxRecords},(_,i)=>option(i+1,i+1+' 组',n)).join('')+'</select>':''
   const info=f?(f.pack?f.pack+' / ':'')+name+' · '+x.part+' · 每组 '+f.fields.length+' 栏'+(f.pack?'，必填 '+f.fields.filter(c=>c.required).length+' 栏':''):name+' · 未启用'
   return '<div class="gs-line"><span>'+esc(info)+'</span>'+select+button('detach:'+x.id,'移除 '+name)+'</div>'
  }).join('')
  const borrow=items.length?'<h3>从定稿借用选表</h3><small>只借普通附表和世界包的选表与组数，不带人物、前史、手机、声画或原稿内容。新表放在当前分项，已有的表只补足组数。</small><div class="gs-line"><select data-template aria-label="借用选表的定稿">'+items.map(x=>option(x.uid,x.uid+' · '+x.title,'')).join('')+'</select>'+button('borrow','预览组合')+'</div>':''
  return borrow+(rows?'<h3>本稿已选</h3>'+rows+'<small>缩减组数从末组开始，原稿保留。重新开组会恢复本稿已有内容。</small>':'')
 }
 function borrow(){
  const uid=root.querySelector('[data-template]')?.value
  const item=library().find(x=>x.uid===uid)
  if(!item||!options.current())throw Error('GENESIS_STALE')
  const preview=previewTemplate(d,item,part)
  const lines=preview.changes.map(x=>x.title+' · '+x.part+'　'+x.current+' → '+x.total+' 组')
  if(preview.restored)lines.push('将恢复本稿暂停的 '+preview.restored+' 栏，含原审稿状态。')
  if(!preview.changes.some(x=>x.total>x.current))return toast('本稿已有这些表和组数，内容保持不变')
  if(!confirm(['只借选表，不复制原稿内容。',...lines,'确认组合到本稿？'].join('\n')))return
  if(!options.current())throw Error('GENESIS_STALE')
  applyTemplate(d,item,part,preview)
  marked.clear();page=0;filter='any';picking='';changed()
 }
 const identityActive=()=>active&&screen==='file'&&part==='P02'&&d&&objectDraft(d)&&partEnabled(d,part)&&options.current()&&book.drafts[book.active]===d
 function identityView(){
  if(!identityActive()||!options.objectSources)return ''
  const a=identity?.result,detail=a?.detail
  const hint={O01:'实例',O02:'组织',O03:'地点或设施类型',O04:'持有记录与物品定义',O05:'任务或事件',O06:'已登记实例'}[d.id]
  const lookup='<div class="gs-actions">'+button('identitySearch',a?'重新查找':'查当前世界')+(identity?button('identityClear','收起并清空'):'')+'</div>'
  const note='<small>只读对照，不会抄进手稿或授予权限。未列出不等于没有。变动后请重新查找。</small>'
  const result=detail?'<h3>'+esc(detail.title)+'</h3>'+detail.values.map(([k,v])=>'<p><b>'+esc(k)+'</b>　'+esc(v)+'</p>').join('')+
   '<small>用法、保管和职务都不能单独证明有权转交、改动或代人决定。</small>'+button('identityList','返回候选'):
   a?(a.stale?'<p>档案或范围已变化，请重新核对候选。</p>':'')+
   (a.choices.length?a.choices.map((x,i)=>'<div class="gs-index">'+button('identityPick:'+i,(i+1)+'　'+x.title)+(x.same?'<small>同名，分别核对</small>':'')+'</div>').join(''):'<p>没有可见的匹配记录，可继续手填。</p>')+
   (a.more?'<small>只列前 40 条。请缩小查找范围。</small>':''):''
  return '<section class="gs-tools" data-identity><label>核对'+hint+'<input type="search" data-identity-query maxlength="120" placeholder="输入称呼或地点，可留空" value="'+esc(identity?.term||'')+'"></label>'+lookup+note+'<div data-identity-result>'+result+'</div></section>'
 }
 function identityStats(){
  if(!identityActive())return null
  const a=identity?.result
  return {stage:!options.objectSources?'unavailable':!identity||identity.input?'empty':!a?status:a.choices.length?'available':'empty',
   matches:a?.choices.length||0,same:a?.choices.filter(x=>x.same).length||0,detail:!!a?.detail,stale:!!a?.stale,more:!!a?.more}
 }
 function tools(){
  if(objectDraft(d)&&objectParts.has(part))return '<p class="gs-tools">'+esc(partSpec(d,part).guide)+'</p>'+identityView()
  return `<details class="gs-tools" data-template-tools><summary>资料导入与选配表单</summary>
  ${templateTools()}
  ${actor(d)?`<p>仅补空栏，先看差异。</p><div class="gs-actions">${button('source','读取语料')+button('seed','随机候选')+button('team','读取工坊人物')+button('profile','选择本聊档案')}</div><div class="gs-actions">${tables.slice(1).map((t,i)=>button('link:'+i,'＋ '+t.title+' '+d.linked[i])).join('')}</div>
  <div class="gs-actions">${button('media:portrait','英文立绘')+button('media:voicePrompt','英文音色')}</div>`:''}
  <p>选配已注册的表单 · 加入当前分项</p>
  <div class="gs-line"><select aria-label="内置表单" data-sel="attached">${registry.forms.filter(f=>f.extra&&f.id!==historyId&&!f.pack&&!f.phone&&!d.extras.some(x=>x.id===f.id)).map(f=>option(f.id,(owner[f.owner]||'')+' · '+f.title,'')).join('')}</select>${button('attach','加入本项')}</div>
  <p>已启用的世界包</p>${programs.launch()}
  <div class="gs-actions">${registry.forms.filter(f=>f.pack).map(f=>button('extra:'+f.id,f.pack+' / '+f.title,'',d.extras.some(e=>e.id===f.id))).join('')||'没有已启用且完成表注册的世界包。'}
  </div>
  <details><summary>世界包 YAML 示例</summary><p>保存为 .yaml，从设置的「内容包与程序包」导入并启用，重新打开写卡台。</p><pre>${esc(sample)}</pre></details></details>`
 }
 function shownRows(all){
  const rows=selectedRows(d).filter(r=>r.part!=='core'&&(all||r.part===part)&&filterFor(field(r.key),filter))
  const total=Math.ceil(rows.length/size)
  page=Math.min(page,Math.max(0,total-1))
  return {total,rows:rows.slice(page*size,(page+1)*size)}
 }
 function motifTools(){
  return '<details data-motif-tools><summary>分配母题</summary><small>先勾文字栏，可以跨页。只补没有母题的栏，保留本稿原文。人物委托仍会随对应字段发送母题。</small>'+
   '<label>共用的意象、物件或动作'+box('motifName',motifName,'只写一行。各栏的不同用法在「标签与母题」里续写。',2,600)+'</label>'+
   '<div class="gs-actions">'+(d.motif.trim()?button('takeMotif','取灵感母题首行'):'')+button('shareMotif','分给所选栏')+'</div></details>'
 }
 function motifView(){
  const {groups,stats}=motifReview(d)
  theme=Math.min(theme,Math.max(0,groups.length-1))
  const list=groups[theme]?.items||[]
  const count=Math.ceil(list.length/size)
  page=Math.min(page,Math.max(count-1,0))
  const nav=count<2?'':'<div class="gs-actions">'+button('previousPage','上一页','',page===0)+
   '<small>'+(page+1)+' / '+count+'</small>'+button('nextPage','下一页','',page===count-1)+'</div>'
  return button('tab:check','‹ 回到审稿')+'<h2>母题对读</h2>'+
   '<p>全稿 '+stats.themes+' 个母题 · '+stats.fields+' 栏 · 待填 '+stats.unfilled+' 栏 · 文字相同 '+stats.echoes+' 栏</p>'+
   '<small>按母题首行对读。仅标出同一母题下整栏文字相同的地方，忽略多余空白。照应可以保留，不影响过稿。</small>'+
   (list.length?'<select aria-label="对读母题" data-sel="theme">'+groups.map((g,i)=>option(i,g.name+' · '+g.items.length+' 栏',theme)).join('')+'</select>'+nav+
    list.slice(page*size,(page+1)*size).map(x=>'<article class="gs-card"><small>'+esc(x.part+' · '+x.label)+' · '+state[x.status]+'</small>'+
     (x.use?'<p>用法　'+esc(x.use)+'</p>':'')+'<p>'+esc(x.value||'尚未填写')+'</p>'+
     (x.echo?'<em>与本组其他栏文字相同</em>':'')+'<div class="gs-actions">'+button('locateMotif:'+x.key,'回到这栏')+'</div></article>').join('')+nav:
    '<p>先在审稿页勾选文字栏分配母题，或逐栏写「标签与母题」。</p>')
 }
 function multiView(){
  return `<div class="gs-tools">
  <div class="gs-line"><b data-marked>已选 ${marked.size} 栏</b>${button('markPage','选本页已填')+button('clearMarked','清空')}</div>
  <small>可跨页选栏，单栏意见与整批意见一起保留。手填项请直接修改后通过。</small>
  ${motifTools()}
  ${box('batchNote',batchNote,'整批意见，也可在每一栏单独写',2,1500)}
  <div class="gs-actions">${button('approveMarked','通过所选','main')+button('returnMarked','打回所选')+previewButton('repair')}</div></div>`
 }
 function multiReview(pass){
  if(!marked.size)throw Error('先勾选要一起处理的栏')
  const rows=selectedRows(d).filter(x=>marked.has(x.key))
  if(rows.length!==marked.size)throw Error('选表已变，请重新选择')
  const probe=registerSheet(structuredClone(d),registry.forms),index=new Map(rows.map(r=>[r.key,r]))
  for(const {key,label} of rows){
   const c=cell(probe,key)
   if(['omit','pass'].includes(c.status))throw Error('所选含已锁定的栏')
   if(!pass){
    if(!c.value.trim())throw Error('「'+label+'」尚未填写')
    c.note=[c.note,batchNote.trim()].filter(Boolean).join('\n')
   }
   try{review(probe,key,pass?'pass':'return',index)}catch(e){throw Error('「'+label+'」'+e.message)}
  }
  if(!confirm('确认'+(pass?'通过':'打回')+'所选 '+rows.length+' 栏？'))return
  for(const {key} of rows)d.cells[key]=probe.cells[key]
  if(pass)marked.clear()
  batchNote='';picking='';changed()
 }
 // This is a picker for an ordinary repair preview, never an unlock action.
 function supplementList(rows,query='',chosen=new Set()){
  const term=query.trim().toLowerCase(),out=[]
  let matches=0
  for(const {key,label,row,part,record} of rows){
   const title=part+' · '+row+' '+label+(record>1?'／'+record:'')
   const keep=chosen.has(key),match=!term||title.toLowerCase().includes(term)
   if(match)matches++
   if(!keep&&(!match||matches>100))continue
   out.push('<label><input type="checkbox" data-supplement="'+esc(key)+'" '+(keep?'checked':'')+'> '+esc(title)+'　'+state[field(key).status]+'</label>')
  }
  return out.join('')+(matches>100?'<small>仅显示前 100 项与已选栏，请按栏名或编号缩小范围。</small>':!matches?'<small>没有匹配栏。</small>':'')
 }
 let supplementRows=[]
 const picks=()=>[...root.querySelectorAll('[data-supplement]:checked')].map(el=>el.dataset.supplement)
 function supplementTools(targets){
  if(!targets)return ''
  const {existing,empty}=targets
  if(!existing.length&&empty)return ''
  const tip=empty?'生成档案只补 '+empty+' 个空栏。':'没有可由 AI 补写的空栏。手填项与留白保持原状。可在上方增选表单。'
  supplementRows=existing
  const back=targets.returned?button('pendingReview','查看待修栏'):''
  const n=d.notes.length
  const tools=!existing.length?'':!n?'<button type="button" data-supplement-core data-g="tab:core">去核心页记下补充设定</button>':
   '<details class="gs-tools" '+(!empty?'open':'')+'><summary>按校准补设定 · 选择已有栏</summary>'+
   '<small>最新校准原话</small>'+quote(opinion(d,n))+
   '<small>全部已记录原话仍会随稿预览。只改勾选栏，采用前不解锁原稿。</small>'+
   '<input type="search" aria-label="查找补写栏" placeholder="按分项、栏名或编号查找" data-supplement-search>'+
   '<div class="gs-index gs-matches" data-supplement-list>'+supplementList(existing)+'</div>'+
   '<div class="gs-line"><small data-supplement-count>已选 0 栏</small>'+button('prepare:supplement','补设定 · 先预览','main')+'</div></details>'
  return '<div class="gs-tools"><small>'+tip+'</small>'+back+tools+'</div>'
 }
 function fileView(all){
  const {total,rows}=shownRows(all)
  const targets=!all&&actor(d)&&ai?.profileTargets?ai.profileTargets(d,registry):null
  const nav=total<2?'':'<div class="gs-line">'+button('previousPage','上一页','',page===0)+'<small>'+(page+1)+' / '+total+'</small>'+button('nextPage','下一页','',page+1===total)+'</div>'
  return `${all?multiView():formsView()}
  <div class="gs-line">${all?'<h2>全稿审阅</h2>':'<select data-sel="part" aria-label="档案分项">'+groups(d).map(k=>option(k,k+' '+partSpec(d,k).title,part)).join('')+'</select>'}
  <select data-sel="filter" aria-label="筛选字段">${Object.entries(filters).map(([k,t])=>option(k,t,filter)).join('')}</select></div>
  ${all?'<p>过稿后锁定。未写的非必填栏可在入库时确认留白。</p>':tools()}
  <div class="gs-actions">${button('paste','粘贴改稿')+button('batch','通过本页已填栏','gs-ok')+(all?button('archive','定稿入库','main'):button('tab:check','一起审稿')+(targets?.empty===0?'':previewButton('profile')))}</div>
  ${supplementTools(targets)}
  ${scratch.get(book.active)?materials.tools(book.active):''}${button('motifs','母题对读')}${namesView()}${roleButton()}${refs()}${nav}<div class="gs-fields">${rows.map(fieldView).join('')||'<p>这次筛选没有匹配的字段。</p>'}</div>
  ${nav}${all?button('archive','定稿入库','main gs-wide'):button('next','下一项　›','main gs-wide')}`
 }
 function moduleView(){
  return `<h2>创世蓝图</h2>${programs.launch()}<div class="gs-actions">${Object.entries(families).map(([id,t])=>button('group:'+id,t,id===family?'main':'')).join('')}</div>
  <small>P01–P10 为对象十项。人物沿用主档，其他对象在 O01–O06 的档案页按需勾选，随原稿审定。</small>
  ${modules.filter(x=>x.id[0]===family).map(({id,title,labels})=>{
   const n=library().filter(i=>id[0]==='P'?actor(i)&&i.fields.some(r=>r.part===id):i.id===id).length
   return `<div class="gs-index">${button('open:'+id,id+'　'+title+'　›')}<small>${n?n+' 份定稿　':''}${esc(labels.join(' · '))}</small></div>`
  }).join('')}`
 }
 function registration(item){
  const fields=registry.forms.find(t=>t.id===tables[0].id).fields
  const pick=fields.filter(x=>['TEXT','LONG_TEXT'].includes(x.type)&&!x.ref&&!['name','true_name','true_name_lock','current_thought'].includes(x.key)&&item.values[x.key])
  return '<details><summary>其他操作 · 设为主控或手动登记同行</summary><p>上方选主控会在确认后绑定，选择同行会保留当前主控。原始语料、关联表和附表留在工坊。</p>'+pick.map(f=>'<label><input type="checkbox" data-visible="'+esc(f.key)+'"> '+esc(f.label)+'　'+esc(item.values[f.key])+'</label>').join('')+button('enroll','预览正式登记')+'</details>'
 }
 function publicField(edition,item,index){
  const field=item.fields[index]
  if(!field)return null
  const origin=selectedPerson===1?field:edition.fields.find(f=>f.table===field.table&&f.record===selectedPerson&&f.column===field.column)
  const cell=edition.draft?.cells?.[origin?.key]
  if(!origin||cell?.status!=='pass'||cell.value!==item.values[field.key]||typeof cell.value!=='string'||!cell.value.trim())return null
  if(registry.forms.some(f=>f.id===field.table&&f.phone))return null
  return {label:field.part+' · '+field.label,text:cell.value}
 }
 function exportPages(){
  const edition=library().find(x=>x.uid===selected)
  if(!options.current()||!edition||screen!=='library')throw Error('请重新打开当前定稿')
  const item=editionPerson(edition,selectedPerson)
  const pages=[...root.querySelectorAll('[data-book-field]:checked')].map(n=>{
   const page=publicField(edition,item,Number(n.dataset.bookField))
   if(!page||n.closest('.gs-index')?.querySelector('p')?.textContent!==page.text)throw Error('定稿已变化，请重新核对')
   return page
  })
  if(!pages.length)return toast('请先勾选要公开的栏位')
  const title=root.querySelector('[data-book-title]').value.trim()
  if(title)pages.forEach(p=>{p.label=title+' · '+p.label})
  if(!confirm('仅导出以下 '+pages.length+' 栏。文件可被他人直接阅读，请确认正文和标题可公开。\n'+pages.map(p=>p.label).join('、')))return
  downloadJson(root.ownerDocument,'Tisya-worldbook.json',manuscriptWorldbook(pages))
 }
 function libraryView(){
  const edition=library().find(x=>x.uid===selected)
  const cast=edition&&actor(edition)?castOf(edition.draft):[]
  const item=edition&&editionPerson(edition,selectedPerson)
  if(item)return `${button('index','‹ 定稿库')}<h2>${esc(item.title)} · ${esc(item.uid)}</h2>
  ${cast.length?'<label>查看与登记<select data-sel="person">'+option(1,edition.title+' · 全稿',selectedPerson)+cast.map(p=>option(p.record,p.name+' · 关联人物',selectedPerson)).join('')+'</select></label>':''}
  ${programs.records(item)}
  ${actor(item)?button('exportEdition','下载整份人物成稿 JSON','gs-ok'):''}
  <details class="gs-card"><summary>分条导出世界书</summary>
  <p>在下方勾选可公开的定稿栏，每栏一条。默认全部不选，手机表不提供勾选。仅下载文字，导入后条目保持停用，请在世界书设置触发词和启用范围。</p>
  <label>公开标题（可选）<input type="text" data-book-title maxlength="96" placeholder="不填则只用栏名"></label>
  ${button('exportPages','导出勾选栏为世界书 JSON','gs-ok')}</details>
  ${item.fields.map((r,i)=>'<div class="gs-index">'+(publicField(edition,item,i)?'<label><input type="checkbox" data-book-field="'+i+'">公开此栏</label>':'')+'<small>' +esc(r.part+' · '+r.label)+'</small><p>'+esc(item.values[r.key])+'</p>'+(item.draft.cells?.[r.key]?.motif?'<p>母题　'+esc(item.draft.cells[r.key].motif)+'</p>':'')+cited(item.draft,item.draft.cells?.[r.key])+'</div>').join('')}
  ${actor(item)&&options.openWorldEdition?`<section class="gs-card"><h3>当前世界 · 叙事图鉴</h3>
  <p>先保存工坊进度，再到图鉴核对「${esc(item.values.name)}」的公开字段。确认后才创建叙事档案，保留当前主控。</p>
  ${button('worldEdition','保存并预览导入图鉴','main gs-wide')}</section>`:''}
  ${actor(item)?`<details><summary>工坊试演与身份绑定</summary><label>载入位置<select data-sel="slot">${people.map((x,i)=>option(i,x,currentSlot())).join('')}</select></label>
  <p>试演只替换该位置的工坊人物，不创建叙事档案。</p>${button('apply','仅载入试演槽位')+registration(item)}</details>`:''}
  ${button('fork','从这一版续改')}`
  return `<h2>本聊定稿库</h2>${programs.launch()}${[...library()].reverse().map(i=>'<div class="gs-index">'+button('view:'+i.uid,i.uid+'　'+i.title+'　›')+'<small>'+esc(catalog.get(i.id).title)+' · '+i.fields.length+' 栏</small></div>').join('')||'<p>还没有定稿。手稿和退回件会留在原处。</p>'}
  ${button('new','开一份新稿')}${fileInput()}`
 }
 function draw(){
  if(!active)return
  revision.clear();supplementRows=[]
  root.innerHTML=`<section id="genesis">${banner()}<div class="gs-body">${screen==='import'?importView():screen==='scene'?scene.view(book,registry.forms,ai?.portrayalPreferences?.()||[]):screen==='portrayal'?roles.view(book,registry.forms,ai?.portrayalPreferences?.()||[]):screen==='materials'?materials.view():screen==='request'?write.view(materials.stats(book.active)):screen==='tune'||screen==='pins'?mind.view(screen==='tune'):screen==='core'||screen==='discuss'?coreView():screen==='motifs'?motifView():screen==='program'?programs.view():screen==='blueprint'?moduleView():screen==='library'?libraryView():screen==='paste'?pasteView():screen==='profile'?profiles():screen==='diff'?diffView():fileView(screen==='check')}</div></section>`
  refreshNames()
  if(picking)tagList('')
 }
 function tagList(q){
  const pane=root.querySelector('[data-tags]')
  if(!pane)return
  const tags=draftTags(registry,field(picking).tags),query=tagKey(q)
  pane.innerHTML=registry.tags.map((t,i)=>({t,i})).filter(({t})=>tagKey([t.label,t.category,t.id,...(t.aliases||[])].join(' ')).includes(query)).map(({t,i})=>button('tag:'+i,t.label,tags.some(x=>x.id===t.id)?'main':'')).join('')||'没有匹配项'
 }

 let choices=[],paste='',home='file'
 function pasteView(){
  return `<h2>本地改稿</h2><p>可粘贴归档分组，例如「【人物原点档案／1】」换行后填编号和内容。也可每行写「字段名：新稿」。过稿与留白栏不会被替换。</p>
  ${box('paste',paste,'措辞：说起坏消息时，总要先报时。',9,60000)}
  <div class="gs-actions">${button('parse:back','只改打回栏','main')+button('parse:empty','只补空栏')+button('tab:file','取消')}</div>`
 }
 const profiles=()=>'<h2>本聊公开人物</h2>'+choices.map(({name,identity},i)=>button('read:'+i,name+' · '+(identity||'未填身份')+' · '+(i+1))).join('')+button('tab:file','取消')
 function pendingRepairs(){
  const rows=selectedRows(d).filter(r=>d.approved?r.part!=='core':r.part==='core')
  return repairReview(d,rows,rows.map(r=>r.key),changes).waiting
 }
 function diffView(){
  return `<h2>本次候选 · ${changes.length}</h2><p>${ignored?'跳过 '+ignored+' 行未匹配、重复或受保护的内容。':''}已过稿的不变，采用后仍要审稿。</p>
  ${namesView(changes)}${repair?waitingNotice(pendingRepairs(),esc):''}
  ${changes.map((x,i)=>`<article class="gs-card"><label><input type="checkbox" data-change="${i}" checked> ${esc(x.label)}</label>
  ${x.prior?'<p>旧稿　<span data-old-text>'+esc(x.prior)+'</span></p>':''}${x.note?'<em>'+esc(x.note)+'</em>':''}<p data-new-text>${esc(x.value)}</p>${x.prior?compareNotice(repeatedDetails(x.prior,x.value),esc):''}${reviewToggle}</article>`).join('')}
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
  if(screen==='program'&&programs.input(n))return
  if(n.hasAttribute('data-identity-query')){
   if(identity){
    identity={term:n.value,input:true}
    const result=root.querySelector('[data-identity-result]')
    if(result)result.replaceChildren()
   }
   return
  }
  if(n.matches('[data-name-current],[data-name-prior]')){refreshNames();return}
  if(n.hasAttribute('data-supplement-search')){
   const list=root.querySelector('[data-supplement-list]')
   if(list&&screen==='file')list.innerHTML=supplementList(supplementRows,n.value,new Set(picks()))
   return
  }
  if(n.dataset.supplement){
   const label=root.querySelector('[data-supplement-count]')
   if(label)label.textContent='已选 '+picks().length+' 栏'
   return
  }
  if(!key){if(screen==='tune'||screen==='pins')mind.input(n);return}
  if(materials.edit(key,n.value))return
  if(key==='raw'){write.raw(n.value);return}
  if(key==='motifName'){motifName=n.value;return}
  if(key==='batchNote'){batchNote=n.value;return}
  const [kind,k]=key.split(/:(.*)/s),v=n.value
  if(kind==='search'){tagList(v);return}
  if(kind==='source'){
   if(materials.applied(book.active))return
   scratch.set(book.active,v)
   if(d.atlasPeople?.some(name=>!v.includes(name))){
    d.atlasPeople=d.atlasPeople.filter(name=>v.includes(name));changed()
    const chips=root.querySelector('[data-people-refs]')
    if(chips)chips.innerHTML=refs()
    refreshNames()
   }
   return
  }
  if(kind==='paste'){paste=v;return}
  if(kind==='v'){revise(d,k,v);if(k==='name')refreshNames()}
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
  if(screen==='program'&&e.target.dataset.programFile!=null){
   const file=e.target.files?.[0];e.target.value='';return programs.choose(file)
  }
  if(screen==='program'&&e.target.dataset.programPage!=null){programs.act('programPage',e.target.value);draw();return}
  if(e.target.dataset.edition!=null){const f=e.target.files?.[0];e.target.value='';return chooseEdition(f)}
  const n=e.target,{mark,form,count,part:section}=n.dataset
  if(n.dataset.scenePerson!=null){
   if(screen!=='scene'||!options.current())throw Error('GENESIS_STALE')
   try{scene.act(book,'person',n.value,root)}finally{draw()}
   return
  }
  if(n.dataset.portrayal!=null){
   if(screen!=='portrayal'||!options.current())throw Error('GENESIS_STALE')
   try{roles.select(book,n.dataset.portrayal,n.value)}finally{draw()}
   return
  }
  if(n.dataset.person!=null){
   const i=Number(n.dataset.person)
   try{assignPerson(d,i,n.value)}catch(e){n.value=d.cast?.[i]||'';throw e}
   changed();marked.clear();page=0;draw();root.querySelector('[data-scope]').open=true
   return
  }
  if(n.dataset.period!=null){
   const i=Number(n.dataset.period)
   ;(d.periods??=[])[i]=n.value.trim().slice(0,80)
   changed();return
  }
  if(mark){
   if(n.checked)marked.add(mark);else marked.delete(mark)
   const label=root.querySelector('[data-marked]')
   if(label)label.textContent='已选 '+marked.size+' 栏'
   return
  }
  if(n.dataset.repeat){
   const id=n.dataset.repeat
   try{selectForm(d,id,Number(n.value))}catch(error){n.value=String(formCount(d,id));throw error}
   marked.clear();page=0;picking='';changed();draw()
   root.querySelector('[data-template-tools]').open=true
   return
  }
  if(form||count||section){
   if(section){
    try{setPartEnabled(d,section,n.checked)}catch(error){n.checked=partEnabled(d,section);throw error}
    if(objectDraft(d)){
     identity=null
     if(n.checked)part=section
     else if(part===section)part=d.id
     filter='any'
    }
   }
   else try{selectForm(d,form||count,count?Number(n.value):n.checked?(form===historyId?4:1):0)}
   catch(error){
    if(count)n.value=String(formCount(d,count))
    else n.checked=!!formCount(d,form)
    throw error
   }
   marked.clear();page=0;picking='';changed();draw()
   root.querySelector('[data-scope]').open=true
   return
  }
  const {sel}=e.target.dataset,v=e.target.value
  if(!sel)return
  page=0
  if(sel==='theme')theme=Number(v)
  else if(sel==='person')selectedPerson=Number(v)
  else if(sel==='draft'){load(v);changed()}
  else if(sel==='part'){identity=null;part=v;filter='any';picking=''}
  else if(sel==='filter'){filter=v;picking=''}
  else return
  draw()
 }
 async function read(fn,finish,transfer=false,onError){
  const id=++epoch
  clearTimeout(timer)
  status='collecting';code='OK'
  root.inert=true
  let valid=true
  const live=()=>valid&&active&&epoch===id&&options.current()
  try{
   const value=await Promise.race([fn(live),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),15000)})])
   if(!live())return
   status='available';finish(value);draw()
  }catch(e){
   if(!live())return
   onError?.(e)
   status=e.message==='timeout'?'timeout':'error';code=status==='timeout'?'WORKSHOP_TIMEOUT':'GENESIS_SCHEMA'
   if(!d)close()
   if(transfer)fail(e);else toast('无法读取当前表单或人物，请重开工坊')
  }finally{valid=false;if(epoch===id){root.inert=false;clearTimeout(timer)}}
 }
 function action(op,k){
  if(op.startsWith('program')){
   try{
    const item=screen==='library'&&selectedPerson===1&&library().find(x=>x.uid===selected)
    if(op==='programAdopt'&&item){programs.adopt(item);go('program')}
    else if(op==='programWrite'&&item)return programs.act(op,k,item)
    else if(screen==='program'){
     const pending=programs.act(op,k)
     if(pending)return pending
    }else throw Error('GENESIS_STALE')
    draw()
   }catch(e){programs.error(e);throw e}
   return
  }
  if(['identitySearch','identityPick','identityList','identityClear'].includes(op)){
   if(!identityActive()||!options.objectSources)throw Error('GENESIS_STALE')
   if(op==='identityClear'){identity=null;draw();return}
   if(op==='identityList'&&identity?.result){identity.result.detail=null;draw();return}
   const pick=op==='identityPick'?identity?.result?.choices[Number(k)]?.token:null
   if(op==='identityPick'&&!pick)throw Error('GENESIS_STALE')
   const term=root.querySelector('[data-identity-query]').value.trim(),draft=d,request={term}
   identity=request
   draw()
   return read(async()=>{
    try{return await options.objectSources(draft.id,term,pick)}
    catch{throw Error('当前世界的对象资料不可用，请重新查找')}
   },result=>{
    if(identity===request&&d===draft&&identityActive())identity.result=result
   },true)
  }
  if(['reviseView','nextRoutes','checkRevision','closeRevision','makeRevision','takeRevision'].includes(op)){
   if(!options.current()||book.drafts[book.active]!==d||!['core','file','check'].includes(screen))throw Error('GENESIS_STALE')
   if(op==='reviseView'){
    const card=[...root.querySelectorAll('[data-cell]')].find(x=>x.dataset.cell===k)
    if(!card||!card.querySelector('[data-g^="reviseView:"]'))throw Error('GENESIS_STALE')
    revision.open(d,k,card,field(k).status==='pass',library)
   }else if(revision.act(d,op)){changed();toast('意见已追加，原稿未变。请核对后再打回。')}
   return
  }
  if(op.startsWith('mat')){
   if(!options.current())throw Error('GENESIS_STALE')
   const id=book.active,raw=scratch.get(id)||''
   if(op==='materials'){
    materials.open(id,raw,d.atlasPeople,atlasCopies.get(id),screen)
    returnPage=screen;go('materials')
   }else if(op==='matRestore'){
    const full=materials.restore(id)
    if(full!=null)scratch.set(id,full)
   }else{
    if(screen!=='materials')throw Error('GENESIS_STALE')
    const out=materials.act(op,k,id,raw)
    if(out?.text!=null)scratch.set(id,out.text)
    if(out?.back)go(out.back)
   }
   draw();return
  }
  if(['atlas','atlasCopy','unrefAtlas'].includes(op)&&materials.applied(book.active))throw Error('请先恢复全文，再调整图鉴参考')

  if(op==='atlas')return read(()=>options.atlasSources(),list=>{atlasList=list},true)
  if(op==='atlasClose')atlasList=null
  if(op==='unrefAtlas'&&d.atlasPeople?.[k]){
   const [name]=d.atlasPeople.splice(Number(k),1)
   const docs=atlasCopies.get(book.active),text=docs?.get(name)
   if(text){
    const raw=scratch.get(book.active)||''
    if(raw.includes(text))scratch.set(book.active,raw.replace(text,'').trim())
    else toast('已移除引用，请核对手动编辑过的语料')
    docs.delete(name)
   }
   changed()
  }
  if(op==='atlasCopy'&&atlasList){
   const items=Array.from(root.querySelectorAll('[data-atlas]:checked'),n=>atlasList[Number(n.dataset.atlas)])
   if(!items.length)throw Error('请先勾选参考')
   return read(()=>options.atlasSources(items),docs=>{
    const base=scratch.get(book.active)||''
    const text=[base,...new Set(docs.filter(v=>!base.includes(v)))].filter(Boolean).join('\n\n')
    const copies=atlasCopies.get(book.active)||new Map()
    const names=new Set(d.atlasPeople)
    items.forEach(({group,title},i)=>{
     if(group!=='关联人物')return
     if(!title||title.length>160||/[\n\r；、;【】]/.test(title)||items.some((x,j)=>i!==j&&x.group===group&&x.title===title))throw Error('请先区分同名人物并核对姓名')
     names.add(title)
    })
    items.forEach(({group,title},i)=>{if(group==='关联人物'&&!base.includes(docs[i]))copies.set(title,docs[i])})
    atlasCopies.set(book.active,copies)
    if(names.size){d.atlasPeople=[...names];changed()}
    scratch.set(book.active,text);atlasList=null
    toast('请在原始语料中核对参考内容')
   },true)
  }
  if(op==='map')return close()
  if(op==='exportPages')return exportPages()
  if(op==='exportEdition')return downloadEdition(library().find(x=>x.uid===selected))
  if(op==='importEdition'){
   if(!incoming||incoming.slot!==book.active||!blankDestination()||!options.current())throw Error('当前手稿已变化，请重新选择')
   book.drafts[book.active]=incoming.draft
   load(book.active);go('core');changed()
   toast('已载入待审手稿，请先核对核心设计')
  }
  if(op==='tune'||op==='pins'){
   returnPage=screen;mind.start(d,registry);go(op);draw();return
  }
  if(screen==='tune'||screen==='pins'){
   if(op==='applyMind'||op==='cancelMind'){
    if(op==='applyMind'){d.mind=mind.take();changed()}
    go(returnPage)
   }else if(!['tab','blueprint'].includes(op)){
    mind.update(op,k,screen==='tune')
    if(op==='showPins'||op==='showAxes')go(op==='showPins'?'pins':'tune')
    const offset=root.querySelector('.gs-matches')?.scrollTop
    draw()
    if(offset&&['pin','unpin'].includes(op))root.querySelector('.gs-matches').scrollTop=offset
    return
   }
  }
  if(op==='toggleMind'){d.mind.use=!d.mind.use;changed()}
  if(picking.startsWith('basis.')&&['pass','confirm','prepare','archive','batch','approveMarked'].includes(op))throw Error('请先采用原话依据或取消选择')
  if(op==='pendingReview'){go('check');filter='back'}
  if(op==='prepare'){
   if(compositionStats(d).conflict)throw Error('请先在选配表单中处理同名表或重叠字段')
   if(d.approved&&discussionStats(d).stale)throw Error('请先核对原话依据')
   if(d.pendingNote?.trim())throw Error('还有未记录的校准意见。请在核心页点「记下原话」，或清空后再预览。')
   if(k==='profile'&&ai?.profileTargets&&!ai.profileTargets(d,registry).empty){
    draw();toast('没有可由 AI 补写的空栏。请选已有栏补设定，或在审稿页处理待修栏。');return
   }
   if(k==='supplement'){
    if(screen!=='file'||!d.approved||!d.notes.length||!options.current()||book.drafts[book.active]!==d)throw Error('请先记录校准并确认核心')
    const keys=picks(),allowed=new Set(ai.profileTargets(d,registry).existing.map(r=>r.key))
    if(!keys.length||keys.some(id=>!allowed.has(id)))throw Error('请勾选可补设定的已有栏')
    returnPage=screen;go('request')
    return write.start('repair',keys,'',registry,true)
   }
   const repair=k==='repair',keys=repair?[...marked]:[]
   if(repair&&(!keys.length||keys.some(id=>field(id).status!=='return')))throw Error('请先打回要返修的栏，再勾选待修栏')
   returnPage=screen;go('request')
   return write.start(k,keys,repair?batchNote:'',registry)
  }
  if(op==='localOnly')return write.localOnly()
  if(op==='measure')return write.measure()
  if(op==='dispatch'||op==='importRaw'){
   return write.read(op==='dispatch')
  }
  if(op==='cancelRequest')go(returnPage)
  if(op==='adoptAI'){
   const result=write.adopt(d)
   staged+=result.keys.length;changed()
   if(result.stage==='discuss'||result.stage==='core'){
    replies.set(book.active+result.stage,result);go(result.stage)
   }else{
    marked.clear();batchNote='';go('check')
    for(const key of result.remaining)marked.add(key)
    filter=marked.size?'back':'open'
    if(marked.size)toast('仍有 '+marked.size+' 栏待修，已保留勾选。')
   }
  }
  if(op==='vote'){
   const answer=replies.get(book.active+screen)?.choices[Number(k)]
   if(!answer?.text)return
   recordOpinion(d,answer.text,screen,Number(k));changed()
  }
  if(op==='rehearse'){
   if(!options.current()||!['core','file','check','discuss'].includes(screen))throw Error('GENESIS_STALE')
   scene.open(d);returnPage=screen;go('scene')
  }
  if(['scene','closeScene','locateScene'].includes(op)){
   if(screen!=='scene'||!options.current())throw Error('GENESIS_STALE')
   if(op==='scene'){
    if(!['enter','pause','resume','end','restart'].includes(k))throw Error('GENESIS_STALE')
    try{scene.act(book,k,null,root)}finally{draw()}
    return
   }
   if(op==='closeScene')go(returnPage)
   if(op==='locateScene'&&!Object.hasOwn(sceneHints,k))throw Error('GENESIS_STALE')
  }
  if(op==='portrayal'){
   if(!options.current()||!actor(d)&&d.id!=='G05')throw Error('GENESIS_STALE')
   roles.open(book,screen);returnPage=screen;go('portrayal')
  }
  if(['roleTab','closeRole','locateRole'].includes(op)){
   if(screen!=='portrayal'||!options.current())throw Error('GENESIS_STALE')
   if(op==='roleTab')roles.tab(Number(k))
   if(op==='closeRole')go(roles.back())
   if(op==='locateRole'&&k==='trial')go('core')
  }
  if(op==='motifs')go('motifs')
  if(op==='takeMotif'){
   const title=d.motif.trim().split(/\r?\n/,1)[0]
   if(title.length>600)throw Error('请从灵感母题中摘取不超过 600 字的一行')
   motifName=title
   byEdit('motifName').value=motifName
   return
  }
  if(op==='shareMotif'){
   if(screen!=='check'||!options.current())throw Error('GENESIS_STALE')
   const n=assignMotif(d,[...marked],motifName)
   if(n)changed()
   marked.clear();motifName='';picking=''
   toast(n?'已分配到 '+n+' 栏，可在「标签与母题」中分行写各栏用法':'所选栏已有这个母题')
  }
  if(op==='locateScene'||op==='locateMotif'||op==='locateRole'&&k!=='trial'){
   const rows=selectedRows(d).filter(r=>r.part!=='core')
   const i=rows.findIndex(r=>r.key===k)
   if(i<0||!d.approved||!options.current())throw Error('GENESIS_STALE')
   go('check');page=Math.floor(i/size)
   if(!['pass','omit'].includes(field(k).status))picking=k
  }
  if(op==='markPage')for(const r of shownRows(true).rows)if(!['pass','omit'].includes(field(r.key).status)&&field(r.key).value.trim())marked.add(r.key)
  if(op==='clearMarked')marked.clear()
  if(op==='approveMarked'||op==='returnMarked')multiReview(op==='approveMarked')
  if(op==='scopeDone'){const scope=root.querySelector('[data-scope]');scope.open=false;scope.scrollIntoView({block:'start'});return}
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
   recordOpinion(d,d.pendingNote,screen);d.pendingNote='';changed()
  }
  if(op==='basis')picking=picking==='basis.'+k?'':'basis.'+k
  if(op==='cite'||op==='uncite'){
   if(picking!=='basis.'+k||!options.current())throw Error('GENESIS_STALE')
   const refs=op==='uncite'?[]:[...root.querySelectorAll('[data-opinion]:checked')].map(n=>Number(n.dataset.opinion))
   if(op==='cite'&&!refs.length)throw Error('请先选一句原话')
   citeOpinions(d,k,refs);picking='';changed()
  }
  if(op==='pick'){picking=picking===k?'':k}
  if(op==='tag'){
   const t=registry.tags[k],target=cell(d,picking)
   target.tags=draftTags(registry,target.tags)
   if(target.tags.some(x=>x.id===t.id))target.tags=target.tags.filter(x=>x.id!==t.id)
   else target.tags.push({id:t.id,label:t.label})
   changed()
   const q=byEdit('search').value,el=root.querySelector('[data-tags]'),offset=el.scrollTop
   tagList(q);el.scrollTop=offset;return
  }
  if(op==='tagsToText'){
   const selected=draftTags(registry,cell(d,k).tags)
   if(!selected.length)throw Error('先选一个标签')
   revise(d,k,k==='character_tag_ids'?JSON.stringify(selected.map(t=>t.id)):selected.map(t=>t.label).join('、'))
   picking='';changed()
  }
  if(['pass','edit','return','omit'].includes(op)){
   review(d,k,op==='edit'?'draft':op);marked.delete(k);picking='';changed()
   if(!d.approved&&screen!=='core')go('core')
  }
  if(op==='confirm'){
   if(d.pendingNote?.trim())throw Error('请先点「记下原话」，或清空未记录的意见')
   confirmCore(d)
   if(actor(d))for(const [from,to] of [['tags','core_personality_tags'],['unique','irreplaceable_choice']]){
    if(field(to).status!=='empty'||field(to).value||!sheet(d).some(x=>x.key===to))continue
    revise(d,to,field(from).value);review(d,to,'pass')
   }
   changed();go('file');draw()
   const scope=root.querySelector('[data-scope]')
   if(scope&&!root.querySelector('[data-supplement-list]')?.closest('details')?.open)scope.open=true
   return
  }
  if(op==='batch'){
   const todo=shownRows(screen==='check').rows.filter(x=>['draft','review'].includes(field(x.key).status))
   if(!todo.length)throw Error('当前没有可通过的栏')
   for(const row of todo){if(!basisFor(d,field(row.key)))throw Error('请先核对原话依据');const msg=problem(row.key,field(row.key).value,row);if(msg)throw Error('请核对「'+row.label+'」'+msg)}
   if(!confirm('确认已逐项看过这 '+todo.length+' 栏？打回项和空栏会保留。'))return
   const index=new Map(todo.map(r=>[r.key,r]))
   for(const x of todo){review(d,x.key,'pass',index);marked.delete(x.key)}
   changed()
  }
  if(op==='archive'){
   if(d.pendingNote?.trim())throw Error('请先在核心页点「记下原话」，或清空未记录的意见')
   const s=summary(d)
   if(s.returned||s.pending){
    go('check');filter=s.returned?'back':'open';draw()
    toast(s.returned?'已定位打回栏，请先改稿':'已定位待审栏，请确认后入库');return
   }
   if(!confirm('将 '+s.passed+' 栏收入定稿库，另有 '+s.empty+' 栏空白。确认保留这些留白？'))return
   const item=archive(d,library(),true)
   selectedPerson=1;selected=item.uid;changed();go('library');toast(actor(item)&&options.openWorldEdition?'已收入定稿库，可保存并预览导入图鉴':'已收入工坊定稿库，请点保存')
  }
  if(op==='fork'||op==='new'){
   const item=library().find(x=>x.uid===selected)
   const id=op==='new'?book.active:actor(item)?(actor(d)?book.active:'P01'):item.id
   if(!confirm('替换这一位置的工作稿？已有定稿会保留。'))return
   book.drafts[id]=op==='new'?newDraft(d.id):structuredClone(item.draft)
   materials.reset(id);scratch.delete(id);atlasCopies.delete(id);replies.delete(id+'discuss');replies.delete(id+'core');load(id);changed()
  }
  if(op==='view'){selectedPerson=1;selected=k;window.scrollTo(0,0)}
  if(op==='index')selected=''
  if(op==='ref'){d.refs=d.refs.includes(k)?d.refs.filter(x=>x!==k):[...d.refs,k];changed()}
  if(op==='worldEdition')return options.openWorldEdition(selected,selectedPerson)
  if(op==='enroll'){
   const slot=Number(root.querySelector('[data-sel="slot"]').value)
   const p=toPerson(editionPerson(library().find(x=>x.uid===selected),selectedPerson),slot)
   p.visible=[...root.querySelectorAll('[data-visible]:checked')].map(x=>x.dataset.visible)
   return enroll(slot,p)
  }
  if(op==='apply'){
   const slot=Number(root.querySelector('[data-sel="slot"]').value)
   if(!confirm('载入到'+people[slot]+'？此位置的工坊人物和外形将替换，外形共享关闭。'))return
   const item=library().find(x=>x.uid===selected)
   const p=toPerson(editionPerson(item,selectedPerson),slot)
   active=false;adopt(slot,p);return
  }
  if(op==='borrow')borrow()
  if(op==='attach'){k=root.querySelector('[data-sel="attached"]').value;op='extra'}
  if(op==='extra'){
   const form=registry.forms.find(x=>x.id===k&&x.extra)
   if(form&&!d.extras.some(x=>x.id===k))selectForm(d,k,1,part)
   changed();filter='any'
  }
  if(op==='detach'){
   if(!confirm('从本稿停用附表？手稿保留，已归档的版本不变。'))return
   selectForm(d,k,0);marked.clear();changed()
  }
  if(op==='link'){
   selectForm(d,tables[Number(k)+1].id,d.linked[k]+1);part=['P10','P08','P09'][k];changed();filter='any'
  }
  if(op==='media'){
   selectForm(d,k,1)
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
   const pos=selectedRows(d).filter(x=>x.part===part).findIndex(x=>x.key.startsWith(prefix))
   if(pos>=0)page=Math.floor(pos/size)
  }
  const keepTools=['borrow','extra','detach'].includes(op)&&root.querySelector('[data-template-tools]')?.open
  const more=root.querySelector('[data-more]')?.open
  draw()
  if(keepTools&&root.querySelector('[data-template-tools]'))root.querySelector('[data-template-tools]').open=true
  if(more&&root.querySelector('[data-more]'))root.querySelector('[data-more]').open=true
  if(['basis','cite','uncite','locateMotif','locateRole','locateScene'].includes(op))root.querySelector('[data-cell="'+k+'"]')?.scrollIntoView({block:'nearest'})
  if(op==='pick'&&picking)byEdit('search')?.focus()
  if(op==='media'||op==='link'||op==='extra'){
   const key=op==='media'?k:op==='link'?'r'+k+'_'+(d.linked[k]-1)+'_':k+'.'
   root.querySelector('[data-cell^="'+key+'"]')?.scrollIntoView({block:'center'})
  }
 }
 function close(){
  programs.dispose();identity=null
  supplementRows=[];write.discard();incoming=null;roles.clear();scene.clear();revision.clear();materials.clear();scratch.clear();atlasCopies.clear();replies.clear();active=false;++epoch;clearTimeout(timer);root.inert=false
  if(status==='collecting')status='unavailable'
  leave()
 }
 root.addEventListener('toggle',e=>showComparison(e,esc),true)
 root.addEventListener('input',edit)
 root.addEventListener('change',e=>{try{select(e)}catch(error){fail(error)}})
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-g]')
  if(!active||!b||b.disabled)return
  try{action(...b.dataset.g.split(/:(.*)/s))}catch(error){fail(error)}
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
 return {open,active:()=>active,dispose(){programs.dispose();identity=null;write.discard();incoming=null;replies.clear();++epoch;clearTimeout(timer);active=false;roles.clear();scene.clear();revision.clear();materials.clear();scratch.clear();atlasCopies.clear()},
  report(){
   const s=d?summary(d):{},discussion=discussionStats(d)
   const revisionStats=active&&options.current()&&d?(screen==='request'?write.revisionStats():
    screen==='diff'&&repair?{waiting:pendingRepairs().length,candidates:changes.length}:revision.stats(d)):null
   return {stage:status,code,calls,discussion,books:programs.report(),identity:identityStats(),names:active&&options.current()&&root.querySelector('[data-name-review]')?nameStats:null,commission:active&&screen==='request'?write.audit():null,revision:revisionStats,scene:active&&screen==='scene'&&options.current()?scene.stats(book):null,portrayal:active&&screen==='portrayal'&&options.current()?roles.stats(book,registry.forms):null,materials:{...materials.stats(book?.active),...write.stats()},motifs:motifReview(d).stats,composition:compositionStats(d),staged,marked:marked.size,forms:registry?.forms.length||0,files:book?.library.length||0,passed:s.passed||0,returned:s.returned||0}
  }}
}

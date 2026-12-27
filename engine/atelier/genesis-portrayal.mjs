// Local author comparison. No second draft, actor projection, or outbound material.
import {actor,registerSheet,selectedRows} from './genesis.mjs'
import {dossierId} from './genesis-cast.mjs'

export const lenses=[
 ['视角与判断','同一件事，他先看见什么？会拿什么作证，又会错过哪一点？',['narrative_perspective','judgment_method','narrative_role']],
 ['说话与沉默','这句话是为了让谁做什么？换个听众，他还会这样说吗？',['diction','sentence_structure','pause_pattern','silence_conditions','relational_diff','signature_quote']],
 ['情绪与转折','哪个看得见的变化让他改了主意？前后的做法差在哪儿？',['emotion_pattern','stress_response','change_conditions','mask_fissures']],
 ['选择与代价','同一件难事交到另一人手里，哪一种做法再也行不通？',['value_priorities','irreplaceable_choice','choice_cost','refusal_boundaries']],
 ['试写片段','遮掉称呼和口头禅，再看谁在作决定。试写不替玩家作出承诺。',['trial']]
]
const wanted=new Set(lenses.flatMap(x=>x[2]))
const line=s=>s.normalize('NFC').replace(/\s+/gu,' ').trim()
const eligible=r=>wanted.has(r.key)&&(r.key==='trial'?r.part==='core':
 r.table===dossierId&&r.column===r.key&&r.record===1&&!r.attachment)
const statuses=new Set(['draft','return','review','pass'])

// Only read the two explicitly chosen manuscripts. Disambiguate same names
// by their slot or immutable edition uid, never by the name on the sheet.
export function portrayalSources(book,people){
 const sources=[]
 for(const [i,label]of people.entries()){
  const slot=i?'P01.'+i:'P01',d=book.drafts[slot]
  if(!d||!actor(d))continue
  const name=d.cells.name
  sources.push({id:slot,label:label+(statuses.has(name?.status)&&name.value?' · '+name.value:''),read:()=>d})
 }
 for(const v of book.library)if(actor(v))sources.push({id:'edition.'+v.uid,label:'定稿 '+v.uid+' · '+v.title,edition:()=>v})
 return sources
}
function entries(source,forms){
 const out=new Map()
 if(!source)return out
 const d=source.read?.(),v=source.edition?.()
 const rows=d?selectedRows(registerSheet({...d},forms)):v.fields
 for(const r of rows){
  if(!eligible(r))continue
  const c=d?.cells[r.key],status=d?c?.status:'pass'
  if(d&&status==='omit')continue
  const raw=d?(statuses.has(status)?c.value:''):v.values[r.key]
  if(typeof raw!=='string')continue
  out.set(r.key,{key:r.key,part:r.part,label:r.label,value:raw,status:status||'empty'})
 }
 return out
}
export function comparePortrayal(sources,ids,forms){
 const selected=ids.map(id=>{
  if(!id)return null
  const found=sources.find(s=>s.id===id)
  if(!found)throw Error('请重新选择要对读的手稿')
  return found
 })
 if(ids[0]&&ids[0]===ids[1])throw Error('请选择不同手稿或定稿版本')
 const sides=selected.map(s=>entries(s,forms))
 const stats={subjects:selected.filter(Boolean).length,filled:0,paired:0,echoes:0}
 const sections=lenses.map(([title,hint,keys])=>{
  const rows=[]
  for(const key of keys){
   const pair=sides.map(s=>s.get(key))
   if(!pair.some(Boolean))continue
   const values=pair.map(c=>line(c?.value||'')).filter(Boolean)
   stats.filled+=values.length
   if(values.length===2)stats.paired++
   const echo=values.length===2&&values[0]===values[1]
   if(echo)stats.echoes++
   rows.push({key,pair,echo})
  }
  return {title,hint,rows}
 })
 return {selected:selected.map(s=>s&&{id:s.id,label:s.label}),sections,stats}
}

export function portrayalPanel({button,esc,option,state,people}){
 let ids,tab,back
 const clear=()=>{ids=null;tab=0;back=null}
 clear()
 function open(book,from){
  ids=[actor(book.drafts[book.active])?book.active:'','']
  back=from;tab=0
 }
 function select(book,side,value){
  if(!ids||!['0','1'].includes(side))throw Error('GENESIS_STALE')
  if(value&&ids[1-side]===value)throw Error('请选择不同手稿或定稿版本')
  if(value&&!portrayalSources(book,people).some(x=>x.id===value))throw Error('GENESIS_STALE')
  ids[side]=value
 }
 function inspect(book,forms){
  const sources=portrayalSources(book,people)
  return {sources,...comparePortrayal(sources,ids,forms)}
 }
 function view(book,forms,prefs){
  const {sources,selected,sections,stats}=inspect(book,forms)
  const {hint,rows}=sections[tab]
  const picks=ids.map((id,i)=>'<label>'+['甲','乙'][i]+' · 本聊人物<select data-portrayal="'+i+'">'+option('','未选',id)+
   sources.filter(x=>x.id!==ids[1-i]).map(x=>option(x.id,x.label,id)).join('')+'</select></label>').join('')
  const home=book.drafts[book.active]
  const key=['G05_0','G05_1','G05_2',null,'G05_3'][tab]
  const focus=key&&home.id==='G05'&&home.approved?button('locateRole:'+key,'回到 G05 · '+['叙事视角','角色声音','情绪弧光','','试写片段'][tab]):''
  const scene=home.id==='G05'?home.cells.trial:null
  const stage=scene&&statuses.has(scene.status)&&scene.value?
   '<details><summary>本场试写 · '+esc(state[scene.status])+'</summary><p>'+esc(scene.value)+'</p>'+button('locateRole:trial','回看核心试写')+'</details>':''
  const cards=rows.map(({key,pair,echo})=>{
   const cells=pair.map((c,i)=>{
    const s=selected[i]
    if(!s)return ''
    const text=c?.value?'<p>'+esc(c.value)+'</p>':'<small>'+(c?'尚未填写':'本稿未选用或已留白')+'</small>'
    const link=c&&s.id===book.active&&(home.approved||key==='trial')?button('locateRole:'+key,'回到原栏'):''
    return '<div><small>'+['甲','乙'][i]+' · '+esc(s.label)+(c?' · '+esc(state[c.status]):'')+'</small>'+text+link+'</div>'
   }).join('')
   return '<article class="gs-card"><b>'+esc(pair.find(Boolean).label)+'</b>'+(echo?'<em> · 同栏文字相同</em>':'')+
    '<div class="gs-grid">'+cells+'</div></article>'
  }).join('')
  return '<div class="gs-line"><h2>演绎对读</h2>'+button('closeRole','返回手稿')+'</div>'+
   '<small>作者自查，可能含私稿。只看本聊选中的人物原栏，不给角色增加知情，不会发送。当前手稿可定位，其他稿件只读。</small>'+
   '<details><summary>当前游玩偏好 · 叙事边界</summary>'+
   (prefs.length?prefs.map(([group,label])=>'<p>'+esc(group)+' · '+esc(label)+'</p>').join('')+'<small>只显示选项名称。自定义正文和本轮授权另行核对。</small>':'<p>未读到游玩偏好，请在当前世界核对。</p>')+'</details>'+
   stage+'<div class="gs-grid">'+picks+'</div><div class="gs-actions">'+sections.map((x,i)=>button('roleTab:'+i,x.title,i===tab?'main':'')).join('')+'</div>'+
   '<b>'+hint+'</b><p>共可对读 '+stats.paired+' 栏 · 同文 '+stats.echoes+' 栏。只提示同栏整段相同，呼应可以保留。</p>'+
   (cards||(stats.subjects?'<p>这一组没有启用的原栏。</p>':'<p>先选择一份人物手稿或定稿。</p>'))+
   '<div class="gs-actions">'+focus+button('closeRole','返回手稿')+'</div>'
 }
 return {open,select,view,clear,back:()=>back,tab(i){
  if(!ids||!Number.isInteger(i)||!lenses[i])throw Error('GENESIS_STALE')
  tab=i
 },stats(book,forms){return ids?inspect(book,forms).stats:null}}
}

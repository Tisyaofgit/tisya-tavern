import {contextSnapshotNote,contextEntries,contextEntry} from '../config/context-inspector.js'
import {tagNames} from './narrative-material.mjs'
import {channels,listing,tiers} from './reading-profile.mjs'
import {depthNames} from './dossier-routing.mjs'
import {readingBook} from './reading-book.mjs'

const sections=['ReadingContract','SystemGuide',...Object.values(tagNames),'recent_situation','history_record','history']
const titles={ReadingContract:'通用规则',SystemGuide:'体系解释',RuleMaterial:'世界法则',WorldContext:'世界观',FactionContext:'势力组织',AssetContext:'物品与技能',SceneAndSpace:'地点与场景',CurrentState:'实时状态',PendingTasks:'待办与日常',PlayerArchive:'主控',CharacterDossier:'人物档案',HoldingsAndInventory:'持有物',history_record:'前情归档',recent_situation:'上轮与用户输入','TAG.SYSTEM':'标签库'}
const body=m=>typeof m.content==='string'?m.content:JSON.stringify(m.content??'',null,2)
export function readSections(messages){
 const out=[]
 for(const [i,message] of messages.entries()){
  const s=body(message),chunks=[]
  for(const tag of [...sections,'TAG.SYSTEM']){
   const [open,close]=tag==='TAG.SYSTEM'?['[TAG.SYSTEM]','[/TAG.SYSTEM]']:['<'+tag+'>','</'+tag+'>']
   let start=0
   while((start=s.indexOf(open,start))>=0){
    const end=s.indexOf(close,start+open.length)
    if(end<0)break
    chunks.push({tag,start,end:end+close.length})
    start=end+close.length
   }
  }
  for(const block of chunks.sort((a,b)=>a.start-b.start))out.push({i,tag:block.tag,text:s.slice(block.start,block.end)})
 }
 return out
}
export function mountReading(container,{service,current}){
 const doc=container.ownerDocument
 const el=(tag,label)=>{const node=doc.createElement(tag);if(label!==undefined)node.textContent=label;return node}
 const root=el('section'),style=el('style'),nav=el('div'),panel=el('div')
 root.className='tisya-private-reading'
 style.textContent='.tisya-private-reading{padding:14px;color:#f7eed5;line-height:1.7;overflow-wrap:anywhere}.tisya-private-reading>div:first-of-type{display:flex;gap:6px;flex-wrap:wrap}.tisya-private-reading :is(button,select){font:inherit;border:1px solid #7c937d;border-radius:7px;color:#fff3d3;background:#173935;padding:7px 10px;min-height:42px;max-width:100%}.tisya-private-reading select{width:100%;margin:6px 0}.tisya-private-reading [aria-pressed=true]{background:#f6d79c;color:#15342f}.tisya-private-reading summary{cursor:pointer;color:#f0d39b;padding:11px 0;border-top:1px solid #51655c}.tisya-private-reading pre{font:15px/1.8 system-ui;white-space:pre-wrap;margin:0 0 12px;color:#cfe7df;background:#0b2926;padding:12px;border-radius:8px;word-break:break-word;overflow-wrap:anywhere}.tisya-private-reading label{display:inline-flex;gap:6px;margin:6px 14px 6px 0;align-items:center}.tisya-private-reading input[type=checkbox]{appearance:auto;width:18px;height:18px}'
 const button=(name,fn)=>{const b=el('button',name);b.type='button';b.onclick=fn;return b}
 const select=(label,options)=>{
  const node=el('select');node.setAttribute('aria-label',label)
  options.forEach((v,i)=>{const n=el('option',v);n.value=String(i);node.append(n)})
  return node
 }
 const detail=(title,content)=>{
  const d=el('details');d.append(el('summary',title))
  d.ontoggle=()=>{if(d.open&&!d.querySelector('pre'))d.append(el('pre',content))}
  return d
 }
 let version=0,dead=false,timer=null,stat
 const live=v=>v===version&&!dead&&current()
 function show(what){
  const v=++version
  clearTimeout(timer)
  panel.replaceChildren()
  stat={stage:'empty',code:'OK',messages:0,sections:0,objects:0,definitions:0,scales:0,observed:false}
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.type===what))
  if(what==='book')return preview(v)
  let records
  try{records=contextEntries(service).slice().reverse()}catch{return fail('CONTEXT_READ')}
  if(!records.length){
   panel.append(el('p','当前聊天还没有主回复快照。这里不会发起生成。可以查看本地对象试排。'));return
  }
  const picker=select('本次会话的快照',records.map((r,i)=>(i?'':'最近 · ')+new Date(r.at).toLocaleString()+(r.dispatch?.stage==='tisya-host-fetch'?' · 宿主入口':' · 已装配')))
  const view=el('div')
  picker.onchange=()=>{
   if(!live(v))return
   let r
   try{r=contextEntry(service,records[Number(picker.value)])}catch{return fail('CONTEXT_READ')}
   if(!r)return fail('CONTEXT_READ')
   const parts=readSections(r.messages)
   stat={...stat,stage:'available',messages:r.messages.length,sections:parts.length,observed:r.dispatch?.stage==='tisya-host-fetch'}
   view.replaceChildren(el('p',contextSnapshotNote(r)))
   if(what==='layers'){
    view.append(el('p',parts.length?'识别到 '+parts.length+' 个资料段。其他自定义内容可在完整消息查看。':'本次未识别到独立资料标签，请查完整消息。'))
    for(const p of parts)view.append(detail((titles[p.tag]||p.tag)+' · 消息 '+(p.i+1)+' · '+p.text.length+' 字符',p.text))
   }else{
    for(const [i,m] of r.messages.entries())view.append(detail((i+1)+' · '+m.role+' · '+body(m).length+' 字符',JSON.stringify(m,null,2)))
    view.append(detail('工具与生成参数',JSON.stringify({tools:r.tools,parameters:r.parameters},null,2)))
   }
  }
  panel.append(picker,view);picker.onchange()
 }
 function fail(code){
  stat={...stat,stage:code==='CONTEXT_TIMEOUT'?'timeout':'error',code}
  panel.replaceChildren(el('p',code==='CONTEXT_TIMEOUT'?'读取超时，可重新点开。':'无法读取这份资料。没有修改存档。'))
 }
 async function preview(v){
  stat.stage='collecting';panel.append(el('p','读取当前聊天…'))
  timer=setTimeout(()=>{if(live(v)){version++;fail('CONTEXT_TIMEOUT')}},15000)
  try{
   const db=await service?.read?.()
   if(!live(v))return
   clearTimeout(timer)
   panel.replaceChildren()
   if(!db?.state){stat.stage='unavailable';panel.append(el('p','当前聊天尚无可读取的存档。'));return}
   const rows=listing(db.state),out=el('div'),controls=el('div')
   stat.objects=rows.length;stat.stage=rows.length?'available':'empty'
   panel.append(el('p','本地试排只读当前获准的记录。可对照不同档位，不写入、不发送。即将发送的实际文字还会受在场、视角和历史窗口影响。'))
   const pick=select('对象',rows.map(r=>r.kind+' · '+r.name))
   let override
   const change=()=>{
    out.replaceChildren();controls.replaceChildren()
    const item=rows[Number(pick.value)]
    if(!item)return
    const person=item.t==='T_CHAR_DOSSIER'
    const levels=select('档案颗粒度',person?['本轮自动',...depthNames.slice(1)]:tiers)
    levels.value=person?'0':'3'
    override={...item,setting:{tier:3}}
    const boxes=[]
    controls.append(levels)
    if(item.t==='T_CHAR_DOSSIER')for(const [key,title] of Object.entries(channels)){
     const node=el('label'),c=el('input');c.type='checkbox';c.checked=true
     c.onchange=()=>{override.setting[key]=c.checked;out.replaceChildren()};c.onchange()
     boxes.push(c);node.append(c,el('span',title));controls.append(node)
    }
    levels.onchange=()=>{
     if(person)override.previewDepth=Number(levels.value)
     else override.setting.tier=Number(levels.value)
     for(const c of boxes)c.disabled=person&&override.previewDepth>0&&override.previewDepth<3
     out.replaceChildren()
    }
   }
   pick.onchange=change;change()
   const run=button('按当前档案试排',()=>{
    if(!live(v))return
    try{
     stat.code='OK';stat.definitions=stat.scales=stat.targets=stat.gameLines=stat.mapLines=0
     const result=readingBook(db,service.player?.(),override,stat)
     stat.stage=stat.code==='WORKSHOP_DATA'?'error':result?'available':'empty'
     out.replaceChildren(el('pre',result||'当前没有可组合的世界或对象记录。'))
    }catch{fail('CONTEXT_PREVIEW')}
   })
   if(rows.length)panel.append(pick,controls)
   panel.append(run,out)
  }catch{if(live(v)){clearTimeout(timer);fail('CONTEXT_READ')}}
 }
 for(const [key,title] of [['layers','资料层'],['messages','完整消息'],['book','对象试排']]){
  const b=button(title,()=>show(key));b.dataset.type=key;nav.append(b)
 }
 root.append(style,nav,el('small','仅本聊天 · 含私有内容 · 重新点击页签刷新'),panel)
 container.append(root);show('layers')
 return {diagnostic:()=>({...stat}),dispose(){dead=true;version++;clearTimeout(timer);root.remove()}}
}

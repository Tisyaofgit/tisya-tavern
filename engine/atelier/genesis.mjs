import {digest,normalizeIdentityName as tagKey} from '../common.mjs'
import {historyId,relationId,dossierId,castOf,relatedRows,placeholder,verifyStory,editionScope} from './genesis-cast.mjs'
import {catalog,objectParts} from './genesis-catalog.mjs'
import {tables} from './fields.mjs'
import {person,setField} from './design.mjs'
const workbench='T_SYS_GENESIS_WORKBENCH'
const discussionColumns={plan:'proposal',anchor:'core_anchors',open:'discussion_question',trial:'independent_narrative_slot'}
const optionalCore=['alternatives','writing_risks','excluded_items','material_purpose','confirmation_reason','template_layer','detail_level','template_scope','review_findings']
const proposal=[['plan','设计方案'],['tags','核心标签'],['unique','独特不可替代性'],['anchor','用户锚点方向'],['trial','试写一幕'],['open','仍需确认的问题']]
const ranges=[[2,0,26],[3,26,42],[4,42,63],[5,63,67],[6,67,79],[7,79,85],[1,85,89],[2,89,90],[8,90,91],[6,91,92],[3,92,94],[5,94,97],[8,97,99],[2,99,100],[4,100,104]]
const labels={persona_coordinates_json:'四极坐标（JSON）',coordinate_growth_json:'坐标成长（JSON）',character_tag_ids:'人物标签编号（JSON 数组）'}
const registrations=new WeakMap()
// The iframe gets only the public form projection. Its alias list was
// disambiguated by the active host registry, so no second catalog is needed.
const tagIndexes=new WeakMap()
// An old pole spelling is valid only inside this axis, never a tag pin.
export function draftAxis(axis,values={}){
 const result={...values}
 for(const key of Object.keys(values)){
  if(!axis?.names||!Object.hasOwn(axis.names,key))continue
  const name=axis.names[key]
  if(name===key)continue
  if(Object.hasOwn(result,name)&&result[name]!==values[key])throw Error('同一极点出现不同读数，请核对四极坐标')
  delete result[key]
  result[name]=values[key]
 }
 return result
}
function draftTag(registry,key){
 const tags=registry?.tags
 if(!Array.isArray(tags)||typeof key!=='string')return
 let index=tagIndexes.get(tags)
 if(!index){
  index=new Map(tags.map(t=>[tagKey(t.id),t]))
  for(const t of tags)for(const name of t.aliases||[])index.set(tagKey(name),t)
  tagIndexes.set(tags,index)
 }
 return index.get(tagKey(key))
}
export function draftPins(registry,pins=[],retainUnknown=false){
 const result=[],seen=new Set()
 let skipped=0
 for(const pair of pins){
  if(!Array.isArray(pair)||pair.length!==2||!['character','relation'].includes(pair[0])||typeof pair[1]!=='string'){skipped++;continue}
  const [owner,key]=pair,tag=draftTag(registry,key)
  if(!tag?.owners?.includes(owner)){
   if(retainUnknown)result.push(pair)
   skipped++;continue
  }
  const id=owner+'|'+tag.id
  if(!seen.has(id))result.push([owner,tag.id])
  seen.add(id)
 }
 return {pins:result,skipped}
}
export function draftTags(registry,rows=[]){
 const selected=new Map()
 for(const row of rows){
  const tag=draftTag(registry,row?.id)
  if(tag)selected.set(tag.id,{id:tag.id,label:tag.label})
 }
 return [...selected.values()]
}
const partByKey=new Map()
for(const [n,start,end] of ranges)for(const [key] of tables[0].fields.slice(start,end))partByKey.set(key,'P'+String(n).padStart(2,'0'))
const related=new Map(tables.slice(1).map((t,i)=>[t.id,{i,part:['P10','P08','P09'][i]}]))
export function registerSheet(d,forms){
 registrations.set(d,forms)
 return d
}
export const actor=d=>d.id.startsWith('P')
export function newDraft(id='P01'){
 if(!catalog.has(id))throw Error('GENESIS_ID')
 return {id,source:'',motif:'',notes:[],discussion:'',pendingNote:'',cells:{},extras:[],linked:[0,0,0],media:[],refs:[],round:0,approved:false}
}
const portraits=[...objectParts.keys()]
export const objectDraft=d=>/^O0[1-6]$/.test(d.id)
const portrait=(d,part)=>objectDraft(d)&&objectParts.has(part)
export const partSpec=(d,part)=>portrait(d,part)?objectParts.get(part):catalog.get(part)
export const groups=d=>actor(d)?[...portraits]:objectDraft(d)?[d.id,...portraits.filter(k=>partEnabled(d,k))]:[d.id]
const mediaKeys=new Set(['portrait','voicePrompt'])
const tagLabels={persona_dynamics:'五能七情六欲动态',...labels}
export const partEnabled=(d,part)=>portrait(d,part)?d.objectParts?.includes(part)===true:!d.excludedParts?.includes(part)
export function setPartEnabled(d,part,enabled){
 if(typeof enabled!=='boolean')throw Error('GENESIS_PART')
 if(portrait(d,part)){
  const next=selectionCopy(d)
  next.objectParts=portraits.filter(k=>k===part?enabled:partEnabled(d,k))
  replaceSelection(d,next)
  d.objectParts=next.objectParts
  return d
 }
 if(!groups(d).includes(part))throw Error('GENESIS_PART')
 const off=new Set(d.excludedParts)
 if(enabled)off.delete(part)
 else off.add(part)
 d.excludedParts=[...off]
 return d
}
export function formCount(d,id){
 if(mediaKeys.has(id))return Number(d.media.includes(id))
 if(related.has(id))return d.linked[related.get(id).i]
 const e=d.extras.find(x=>x.id===id)
 return e?(e.count??1):0
}
// Disabled records stay recoverable only in this draft. Never put them
// in the candidate set, the accepted edition, or a model request.
function configure(d,id,count,part){
 const form=registrations.get(d)?.find(f=>f.id===id)
 const link=related.get(id),media=mediaKeys.has(id)
 if(!media&&!(form&&(link||form.extra))&&!(count===0&&d.extras.some(e=>e.id===id)))throw Error('GENESIS_FORM')
 if((media||link||form?.phone||id===historyId)&&!actor(d))throw Error('GENESIS_ACTOR')
 const max=link?24:form?.maxRecords??1
 if(!Number.isSafeInteger(count)||count<0||count>max)throw Error('表单条数应为 0 至 '+max)
 if(media){
  d.media=d.media.filter(k=>k!==id)
  if(count)d.media.push(id)
 }else if(link)d.linked[link.i]=count
 else{
  if(form?.part)part=form.part
  part??=d.extras.find(e=>e.id===id)?.part??(actor(d)?'P05':d.id)
  if(count&&(portrait(d,part)||!groups(d).includes(part)))throw Error('GENESIS_PART')
  d.extras=d.extras.filter(e=>e.id!==id)
  if(count)d.extras.push({id,title:form.title,part,count})
 }
}
// A template borrows only optional table selections. Author data always
// stays on its original draft. Use the existing row addresses and limits.
const conflict=message=>{throw Object.assign(Error(message),{code:'GENESIS_COMPOSITION'})}
function checkSelection(d,rows){
 const ids=new Set(),titles=new Set(),seen=new Set(),enums=new Map(),forms=registrations.get(d)||[]
 for(const e of d.extras){
  if(ids.has(e.id))conflict('本稿已选这张表，请调整组数')
  ids.add(e.id)
 }
 const used=new Set(rows.map(x=>x.table))
 for(const form of forms)if(used.has(form.id)){
  const label=form.title.trim()
  if(form.pack&&(form.title!==label||/[／/]\s*[0-9０-９]+$|[\r\n【】]/u.test(label)))conflict('表名含有保留的分组标记，请先核对注册表名')
  if(titles.has(label))conflict('本稿存在同名表，请只选一张或先区分注册表名')
  titles.add(label)
 }
 for(const row of rows){
  if(row.type==='ENUM'&&row.table&&row.options){
   // The existing prompt uses the registered caption as its enum key.
   const choices=JSON.stringify(row.options),label=row.caption??row.label
   if(enums.has(label)&&enums.get(label)!==choices)conflict('枚举同名不同值，请先区分字段名')
   enums.set(label,choices)
  }
  if(seen.has(row.key))conflict('分组后字段地址重叠，请核对这张表的字段编号')
  seen.add(row.key)
 }
}
export function compositionStats(d){
 if(!d)return {forms:0,groups:0,missing:0,conflict:false}
 const ids=new Set((registrations.get(d)||[]).map(f=>f.id))
 let conflict=false
 try{checkSelection(d,sheet(d))}catch{conflict=true}
 return {forms:d.extras.length,groups:d.extras.reduce((n,f)=>n+(f.count??1),0),
  ...(objectDraft(d)?{objectParts:groups(d).length-1}:{}),
  missing:d.extras.filter(f=>!ids.has(f.id)).length,conflict}
}
function selectionCopy(d){
 return registerSheet({...d,linked:[...d.linked],media:[...d.media],extras:[...d.extras]},registrations.get(d))
}
// Prepare every change before moving even one cell between active and paused.
function replaceSelection(d,next,remove){
 const before=sheet(d),after=sheet(next)
 if(!remove)checkSelection(next,after)
 const active=new Set(after.map(x=>x.key)),hide=before.map(f=>f.key)
 if(remove)for(const k of Object.keys(d.cells))if(k.startsWith(remove+'.'))hide.push(k)
 Object.assign(d,{extras:next.extras,linked:next.linked,media:next.media})
 for(const key of hide)if(!active.has(key)&&d.cells[key]){
  d.pausedCells??={}
  d.pausedCells[key]=d.cells[key]
  delete d.cells[key]
 }
 if(d.pausedCells)for(const key of active)if(Object.hasOwn(d.pausedCells,key)){
  d.cells[key]??=d.pausedCells[key]
  delete d.pausedCells[key]
 }
 return d
}
export function selectForm(d,id,count,part){
 const next=selectionCopy(d)
 configure(next,id,count,part)
 return replaceSelection(d,next,count?null:id)
}
function reusable(form){
 return form?.extra&&!form.phone&&form.id!==historyId
}
export function templateParts(item){
 return (item?.draft?.extras??[]).filter(x=>x.id!==historyId&&!x.id.startsWith('X_'))
}
// One registered table has one destination in a draft. Combining templates
// keeps the destination's placement and the larger requested group count.
function combine(d,item,part){
 const next=selectionCopy(d),changes=[],seen=new Set()
 const registry=registrations.get(d),rows=templateParts(item)
 if(portrait(d,part))conflict('请在对象主项选配表单')
 if(!groups(d).includes(part)||!rows.length)conflict('没有可借用的选配表')
 for(const {id,count=1} of rows){
  const form=registry?.find(f=>f.id===id)
  if(!reusable(form)||seen.has(id))conflict('定稿所用的表未启用或重复，请先核对注册表')
  seen.add(id)
  const current=formCount(d,id),target=d.extras.find(f=>f.id===id)?.part??part
  if(!Number.isSafeInteger(count)||count<=0)conflict('定稿的选配组数无效')
  const total=Math.max(current,count)
  if(total>current)configure(next,id,total,target)
  changes.push({id,title:form.title,part:target,current,total})
 }
 const fields=sheet(next)
 checkSelection(next,fields)
 const restored=fields.filter(x=>d.pausedCells?.[x.key]).length
 return {next,preview:{changes,restored}}
}
export function previewTemplate(d,item,part){
 return combine(d,item,part).preview
}
export function applyTemplate(d,item,part,preview){
 const result=combine(d,item,part)
 if(JSON.stringify(result.preview)!==JSON.stringify(preview))throw Error('GENESIS_STALE')
 return replaceSelection(d,result.next)
}
// Part switches cover ordinary dossier fields. Explicit attachments, linked
// archives and media follow their independent controls. Name is mandatory.
export function selectedRows(d){
 return sheet(d).filter(x=>x.part==='core'||x.key==='name'||x.attachment||partEnabled(d,x.part))
}
export function sheet(d){
 const forms=registrations.get(d)||[]
 const spec=forms.find(f=>f.id===workbench)
 const rows=proposal.map(([key,label])=>{
  const column=discussionColumns[key],field=spec?.fields.find(x=>x.key===column)
  return {...field,key,label,part:'core',...(field?{column,table:workbench,record:1}:{})}
 })
 for(const f of spec?.fields||[])if(optionalCore.includes(f.key))rows.push({...f,part:'core',table:workbench,column:f.key,record:1,optional:true})
 const extras=new Map(d.extras.map(e=>[e.id,e]))
 const dossier=forms.find(f=>f.id===dossierId)
 const cast=actor(d)?castOf(d):[]
 const enabled=forms.filter(f=>f.id===dossierId||extras.has(f.id)||related.has(f.id)&&d.linked[related.get(f.id).i])
 for(const part of groups(d)){
  const add=(key,label,meta={})=>rows.push({...meta,key,label,part})
  partSpec(d,part).labels.forEach((label,i)=>add(part+'_'+i,label))
  if(portrait(d,part))continue
  const tags=new Map()
  if(part==='P09'&&dossier)for(const person of cast)for(const f of dossier.fields){
   if(!relatedRows.has(f.row))continue
   add('cast.'+person.record+'.'+f.key,person.name+' · '+f.label,{...f,record:person.record,table:dossier.id,column:f.key,owner:dossier.owner,attachment:true})
  }
  for(const form of enabled){
   const extra=extras.get(form.id)
   if(form.id===workbench||form.extra&&extra?.part!==part||!form.extra&&!actor(d))continue
   const link=related.get(form.id)
   if(link&&part!==link.part)continue
   if((form.phone||form.id===historyId)&&!actor(d))continue
   const count=form.extra||link?formCount(d,form.id):1
   if(!Number.isSafeInteger(count)||count<0||count>(link?24:form.maxRecords??1))throw Error('GENESIS_COUNT')
   for(let record=1;record<=count;record++)for(const f of form.fields){
    if(form.id===tables[0].id&&(partByKey.get(f.key)||'P01')!==part)continue
    const meta={...f,record,table:form.id,column:f.key,owner:form.owner,...f.type==='ENUM'?{caption:f.label}:{}}
    if(form.extra){
     const prefix=form.id+'.'+(record===1?'':record+'.'),key=prefix+f.key
     if(form.phone){
      const access=d.cells[prefix+'visibility']
      meta.phone=true
      meta.private=form.private||access?.status!=='pass'||access.value!=='公开'
     }
     add(key,form.title+(form.maxRecords>1&&(!form.pack||count>1)?' '+record:'')+' · '+f.label,{...meta,attachment:true})
    }else if(link){
     add('r'+link.i+'_'+(record-1)+'_'+f.key,form.title+' '+record+' · '+f.label,{...meta,attachment:true})
    }else if(form.id===tables[0].id){
     if(Object.hasOwn(tagLabels,f.key))tags.set(f.key,meta)
     else add(f.key,f.label,meta)
    }
   }
  }
  if(part==='P04')for(const [key,title] of Object.entries(tagLabels))add(key,title,{...tags.get(key),owner:'tags'})
  if(part==='P03'&&d.media.includes('portrait'))add('portrait','立绘 · Anima / English',{attachment:true})
  if(part==='P06'&&d.media.includes('voicePrompt'))add('voicePrompt','音色 · English',{attachment:true})
 }
 return rows
}
const blank=()=>({value:'',tags:[],motif:'',status:'empty',note:'',history:[]})
export const cell=(d,k)=>d.cells[k]??=blank()
// The name and optional direction remain the author's original per-cell hint.
// No persistent index or changes to the model's field contract.
const motifRow=r=>r.part!=='core'&&!r.phone&&!['name','true_name','voicePrompt','portrait'].includes(r.key)&&r.column!=='true_name'&&(!r.type||['TEXT','LONG_TEXT'].includes(r.type))
const motifText=v=>v?.trim().split(/\r?\n/,1)[0]||''
const sameLine=v=>v.normalize('NFC').replace(/\s+/gu,' ').trim()
export function assignMotif(d,keys,title){
 const name=title.trim(),wanted=new Set(keys)
 if(!name||name.length>600||/[\r\n]/.test(name))throw Error('请填一行母题，最多 600 字')
 if(!wanted.size||wanted.size!==keys.length)throw Error('先勾选要分配母题的文字栏，每栏只选一次')
 const rows=selectedRows(d).filter(r=>wanted.has(r.key))
 if(rows.length!==wanted.size||new Set(rows.map(r=>r.key)).size!==wanted.size)throw Error('选表已变，请重新选择')
 const pending=[]
 for(const r of rows){
  const c=d.cells[r.key]
  if(!motifRow(r))throw Error('请只选文字栏，姓名、手机、声画与结构字段单独填写')
  if(['pass','omit'].includes(c?.status))throw Error('所选含已锁定的栏')
  if(c?.motif?.trim()){
   if(sameLine(motifText(c.motif))!==sameLine(name))throw Error('「'+r.label+'」已有其他母题，请先单独核对')
  }else pending.push(r.key)
 }
 for(const k of pending)cell(d,k).motif=name
 return pending.length
}
export function motifReview(d){
 const groups=new Map(),stats={themes:0,fields:0,unfilled:0,echoes:0}
 if(d)for(const row of selectedRows(d)){
  const c=d.cells[row.key]
  if(!motifRow(row)||!c?.motif?.trim()||c.status==='omit')continue
  const name=sameLine(motifText(c.motif))
  if(!groups.has(name))groups.set(name,{name,items:[],seen:new Map()})
  const g=groups.get(name)
  const value=sameLine(c.value)
  const use=c.motif.trim().split(/\r?\n/).slice(1).join('\n').trim()
  const entry={key:row.key,label:row.label,part:row.part,status:c.status,use,value:c.value,echo:false}
  if(!value)stats.unfilled++
  else{
   const prior=g.seen.get(value)
   if(prior){
    if(!prior.echo){prior.echo=true;stats.echoes++}
    entry.echo=true;stats.echoes++
   }else g.seen.set(value,entry)
  }
  g.items.push(entry);stats.fields++
 }
 stats.themes=groups.size
 return {stats,groups:[...groups.values()].map(({name,items})=>({name,items}))}
}
export function revise(d,k,value,status='draft'){
 const c=cell(d,k)
 if(c.status==='pass'||c.status==='omit')throw Error('GENESIS_LOCK')
 if(c.status==='return'&&status==='draft')status='return'
 c.value=value;c.status=value.trim()?status:status==='return'?'return':'empty'
}
const required=(d,rows=selectedRows(d))=>['plan','tags','unique','anchor',...(actor(d)?['name']:[]),...rows.filter(x=>x.required&&(x.book||x.table===historyId||x.table?.startsWith('T_WORLDLINE_'))||x.table===dossierId&&x.record>1&&x.row===4||x.table===relationId&&d.cast?.[x.record-1]&&[3,4,5].includes(x.row)).map(x=>x.key)]
export function problem(key,v,field={}){
 if(placeholder(v))return '请补写具体内容，或主动选择留白'
 if(field.phone){
  if(field.limit&&v.length>field.limit)return '请控制在 '+field.limit+' 个字符内'
  if(field.column==='follower_count'&&!/^\d+$/.test(v))return '粉丝数量应为非负整数'
 }
 if(field.options?.length&&!field.options.includes(v))return '请选择登记的枚举项'
 if(field.type==='INTEGER'&&!Number.isSafeInteger(Number(v)))return '请填整数'
 if(field.type==='NUMBER'&&!Number.isFinite(Number(v)))return '请填数字'
 if(field.book&&['NUMBER','INTEGER'].includes(field.type)){
  if(!v.trim())return '请填数字'
  if(field.minimum!=null&&Number(v)<field.minimum)return '不能小于 '+field.minimum
  if(field.maximum!=null&&Number(v)>field.maximum)return '不能大于 '+field.maximum
 }
 if(field.type==='BOOLEAN'&&!['true','false'].includes(v))return '请选择是或否'
 if(field.type==='JSON'){try{JSON.parse(v)}catch{return '请输入有效的 JSON'}}

 if((key==='portrait'||key==='voicePrompt')&&(!/[a-z]{2}/i.test(v)||/[^\p{Script=Latin}\p{P}\p{N}\p{Z}\p{S}\s]/u.test(v)))return '请用英文写声画提示词'
 if(Object.hasOwn(labels,key)){
  try{
   const data=JSON.parse(v)
   if(key==='character_tag_ids'?Array.isArray(data)&&data.every(x=>typeof x==='string'&&x.trim()):data&&typeof data==='object'&&!Array.isArray(data))return ''
  }catch{}
  return '标签或坐标的 JSON 格式不对'
 }
 return ''
}
// Only the author's draft knows these references. A number identifies an
// occurrence, even if two answers are identical. Never copy scratch input.
const coreKey=k=>optionalCore.includes(k)||proposal.some(([id])=>id===k)
const canCite=(d,key)=>coreKey(key)||d.id==='G01'&&catalog.get('G01').labels.some((_,i)=>key==='G01_'+i)
export function recordOpinion(d,text,stage,choice=null){
 if(!['discuss','core'].includes(stage)||typeof text!=='string'||!text.trim()||
    choice!==null&&(!Number.isInteger(choice)||choice<0||choice>2))throw Error('请先核对校准原话')
 const n=d.notes.length+1
 d.noteOrigins??={}
 d.noteOrigins[n]={stage,choice,stamp:digest([n,text,stage,choice])}
 d.notes.push(text)
 d.approved=false
}
export function opinion(d,n){
 if(!Number.isSafeInteger(n)||n<1||n>d.notes.length)return null
 const text=d.notes[n-1],o=d.noteOrigins?.[n]
 if(typeof text!=='string'||!text.trim())return null
 if(!o)return {n,text,stamp:digest([n,text]),source:'原记录'}
 const {stage,choice,stamp}=o
 if(!['discuss','core'].includes(stage)||choice!==null&&(!Number.isInteger(choice)||choice<0||choice>2)||
    stamp!==digest([n,text,stage,choice]))return null
 const source=(stage==='core'?'核心':'讨论')+(choice===null?'手写':'点选 '+String.fromCharCode(65+choice))
 return {n,text,stamp,source}
}
export function basisFor(d,c){
 if(!c?.basis)return []
 const {field,refs}=c.basis
 if(!Array.isArray(refs)||!refs.length||field!==digest(c.value))return null
 const result=[]
 for(const ref of refs){
  const note=opinion(d,ref?.n)
  if(!note||note.stamp!==ref.stamp||note.n<=(result.at(-1)?.n||0))return null
  result.push(note)
 }
 return result
}
export function citeOpinions(d,key,numbers){
 const c=d.cells[key]
 if(!canCite(d,key)||!c||['pass','omit'].includes(c.status))throw Error('请先填写或重新编辑这栏')
 if(!Array.isArray(numbers)||new Set(numbers).size!==numbers.length)throw Error('请重新选择原话')
 const refs=[...numbers].sort((a,b)=>a-b).map(n=>{
  const source=opinion(d,n)
  if(!source)throw Error('原话已变化，请重新核对')
  return {n,stamp:source.stamp}
 })
 if(refs.length&&!c.value.trim())throw Error('请先填入内容')
 if(refs.length)c.basis={field:digest(c.value),refs}
 else delete c.basis
 if(coreKey(key))d.approved=false
}
export function discussionStats(d){
 let cited=0,stale=0
 for(const [key,c] of Object.entries(d?.cells||{}))if(canCite(d,key)&&c.basis){
  if(basisFor(d,c))cited++
  else stale++
 }
 return {opinions:d?.notes.length||0,cited,stale}
}
function checkBasis(d,c){
 if(!basisFor(d,c))throw Error('内容或原话已变，请在「原话依据」重新核对或解除引用')
}
const previousCell=(c,round)=>({round,value:c.value,note:c.note,status:c.status,...c.motif?{motif:c.motif}:{},...c.basis?{basis:c.basis}:{}})
export function review(d,k,status,index){
 const c=cell(d,k)
 if(!['pass','omit','return','draft'].includes(status))throw Error('GENESIS_STATUS')
 if(status==='omit'&&required(d).includes(k))throw Error('必填项不能留白')
 if(status==='pass'){
  checkBasis(d,c)
  if(!c.value.trim())throw Error('请先填入内容')
  const issue=problem(k,c.value,index?.get(k)??sheet(d).find(x=>x.key===k))
  if(issue)throw Error(issue)
 }
 if(c.status==='return'&&status==='pass'&&c.value===c.history.at(-1)?.value)throw Error('请改写退回内容再过稿')
 if(status==='return'&&!c.note.trim())throw Error('请先写下这栏的修改意见')
 if(status==='return'||c.status==='return'||c.status==='pass'||status==='omit'&&c.basis)c.history.push(previousCell(c,d.round))
 if(status==='omit')delete c.basis
 if(status==='pass'||status==='omit')c.note=''
 c.status=status
 if(coreKey(k)&&!['pass','omit'].includes(status))d.approved=false
}
export function confirmCore(d){
 const rows=sheet(d).filter(x=>x.part==='core'),must=required(d)
 if(rows.some(({key})=>d.cells[key]?.status==='return'||must.includes(key)&&!d.cells[key]?.value.trim()))throw Error('先处理退回项，填齐核心四栏')
 // Validate the entire selection before locking even the first field.
 for(const row of rows){
  const c=d.cells[row.key]
  if(!c||c.status==='omit')continue
  checkBasis(d,c)
  if(c.value.trim()){
   const issue=problem(row.key,c.value,row)
   if(issue)throw Error(issue)
  }
 }
 for(const {key} of rows)if(!['pass','omit'].includes(cell(d,key).status))review(d,key,cell(d,key).value.trim()&&cell(d,key).status!=='omit'?'pass':'omit')
 d.approved=true
}
// Local edit staging only. Never execute text, interpret it as a reference,
// or copy an unrelated section from a prior edition.
export function stageChanges(d,values,repair=false){
 const changes=[]
 const allowed=new Map(selectedRows(d).filter(x=>d.approved?x.part!=='core':x.part==='core').map(x=>[x.key,x.label]))
 for(const [k,v] of Object.entries(values)){
  const c=d.cells[k]||blank()
  if(!allowed.has(k)||typeof v!=='string'||v.length>8000||!v.trim()||v===c.value)continue
  if(repair?c.status!=='return':c.status!=='empty'||c.value)continue
  changes.push({key:k,label:allowed.get(k),...(objectDraft(d)?{module:d.id}:{}),prior:c.value,value:v,note:c.note})
 }
 return changes
}
export function applyChanges(d,changes,repair=false){
 const valid=stageChanges(d,Object.fromEntries(changes.map(x=>[x.key,x.value])),repair)
 if(!changes.length||JSON.stringify(valid)!==JSON.stringify(changes))throw Error('GENESIS_STALE')
 d.round++
 for(const {key,value} of changes){
  const c=cell(d,key)
  if(c.value||c.note)c.history.push(previousCell(c,d.round-1))
  revise(d,key,value,'review')
 }
}
export function parseChanges(d,body,repair){
 const fields=new Map()
 for(const {key,label} of selectedRows(d)){
  fields.set(key,key)
  fields.set(label,fields.has(label)?null:key)
 }
 const values={},unknown=[]
 for(const line of body.split(/\r?\n/).filter(s=>s.trim())){
  const m=line.match(/^([^:：]+)[:：]\s*(.+)$/)
  const k=m&&fields.get(m[1].trim())
  if(!k||Object.hasOwn(values,k)){unknown.push(line);continue}
  values[k]=m[2]
 }
 const changes=stageChanges(d,values,repair)
 return {changes,ignored:unknown.length+Object.keys(values).length-changes.length}
}
export function summary(d){
 const s={total:0,passed:0,returned:0,pending:0,empty:0,omitted:0}
 for(const {key} of selectedRows(d)){
  s.total++
  const c=d.cells[key]
  s[({pass:'passed',return:'returned',omit:'omitted',empty:'empty'})[c?.status||'empty']||'pending']++
 }
 return s
}
export function archive(d,library,blankOK=false){
 const s=summary(d)
 const rows=selectedRows(d),known=new Set(sheet(d).map(x=>x.key))
 if(d.extras.some(e=>!rows.some(x=>x.table===e.id))||Object.keys(d.cells).some(k=>d.cells[k].status==='pass'&&!known.has(k)))throw Error('有已停用的表单，请恢复注册或移除引用')
 if(rows.some(x=>d.cells[x.key]?.status==='pass'&&problem(x.key,d.cells[x.key].value,x)))throw Error('有字段不再符合当前注册规则')
 checkSelection(d,rows)
 verifyStory(d,rows,{},true,library.filter(i=>d.refs.includes(i.uid)).map(i=>i.title))
 const missing=required(d,rows).find(k=>d.cells[k]?.status!=='pass')
 if(missing)throw Error('请先审定「'+rows.find(x=>x.key===missing)?.label+'」')
 if(!d.approved||s.returned||s.pending||s.empty&&!blankOK)throw Error('还有必填、待审或退回栏')
 const entries=rows.filter(x=>d.cells[x.key]?.status==='pass')
 if(!entries.some(x=>x.part!=='core'&&x.key!=='name'))throw Error('请先审定档案内容')
 const values=Object.fromEntries(entries.map(({key})=>[key,d.cells[key].value]))
 for(const {key} of entries)checkBasis(d,d.cells[key])
 const title=values.name||values.plan.slice(0,22)
 const uid='V'+(library.length+1)
 const records=new Map()
 for(const f of entries){
  if(!f.table)continue
  const key=f.table+'/'+f.record
  if(!records.has(key))records.set(key,{tableId:f.table,group:f.record,values:{}})
  const row=records.get(key)
  const form=registrations.get(d)?.find(x=>x.id===f.table)
  if(f.book)row.book={packageId:form.pack,version:form.version,signature:form.signature}
  else if(form?.bookBinding?.keys.includes(f.column)){
   const {packageId,version,signature}=form.bookBinding
   row.book={packageId,version,signature}
  }
  if(f.phone)Object.assign(row,{editionOnly:true,private:f.private})
  const v=values[f.key]
  row.values[f.column]=['NUMBER','INTEGER'].includes(f.type)?Number(v):f.type==='BOOLEAN'?v==='true':f.type==='JSON'?JSON.parse(v):v
 }
 const design=records.get(workbench+'/1')?.values
 if(design)Object.assign(design,{module_id:d.id,mode:'定稿审阅',discussion_thread:d.discussion,version_label:uid,finalized_ptr:uid})
 for(const p of castOf(d)){
  const record=records.get(dossierId+'/'+p.record)
  record.values.name=p.name
  record.editionOnly=true
 }
 for(const row of records.values())if(row.tableId===historyId)row.editionOnly=true
 const snapshot=structuredClone(d)
 delete snapshot.atlasPeople
 delete snapshot.cast
 delete snapshot.periods
 Object.assign(snapshot,editionScope(d))
 snapshot.source='';snapshot.pendingNote=''
 delete snapshot.pausedCells
 const selected=new Set(rows.map(x=>x.key))
 for(const [k,v] of Object.entries(snapshot.cells)){
  if(!selected.has(k))delete snapshot.cells[k]
  else if(v.status==='omit')v.value=''
 }
 const item={uid,records:[...records.values()],title,id:d.id,values,draft:snapshot,
  fields:entries.map(({key,label,part,table,column,owner,type,row,record})=>({key,label,part,table,column,owner,type,row,record}))}
 library.push(item)
 return item
}
// A related dossier shares the edition, never the lead's phone, history or links.
export function editionPerson(item,record=1){
 if(record===1)return item
 const person=castOf(item.draft).find(p=>p.record===record)
 if(!person)throw Error('请重新选择定稿中的人物')
 const fields=item.fields.filter(f=>f.table===dossierId&&f.record===record)
 const values=Object.fromEntries(fields.map(f=>[f.column,item.values[f.key]]))
 if(values.true_name!==person.name)throw Error('请核对关联人物姓名')
 values.name=person.name
 return {id:item.id,uid:item.uid,title:person.name,values,draft:{linked:[0,0,0]},
  fields:fields.map(f=>({...f,key:f.column}))}
}
export function toPerson(item,slot){
 if(!actor(item))throw Error('GENESIS_ID')
 const p=person(slot)
 p.values={};p.visible=[]
 for(const [key] of tables[0].fields)if(item.values[key])setField(p,key,item.values[key])
 for(let t=0;t<3;t++)for(let j=0;j<item.draft.linked[t];j++){
  const values={}
  for(const [key] of tables[t+1].fields){
   const v=item.values['r'+t+'_'+j+'_'+key]
   if(v)values[key]=v
  }
  if(Object.keys(values).length)p.linked[t].push(values)
 }
 p.locked=Object.keys(p.values)
 p.edition=item.uid
 return p
}

import {catalog} from './genesis-catalog.mjs'
import {tables} from './fields.mjs'
import {person,setField} from './design.mjs'
const workbench='T_SYS_GENESIS_WORKBENCH'
const discussionColumns={plan:'proposal',anchor:'core_anchors',open:'discussion_question',trial:'independent_narrative_slot'}
const optionalCore=['alternatives','writing_risks','excluded_items','material_purpose','confirmation_reason','template_layer','detail_level','template_scope','review_findings']
const proposal=[['plan','设计方案'],['tags','核心标签'],['unique','独特不可替代性'],['anchor','用户锚点方向'],['trial','试写一幕'],['open','仍需确认的问题']]
const ranges=[[2,0,26],[3,26,42],[4,42,63],[5,63,67],[6,67,79],[7,79,85],[1,85,89],[2,89,90],[8,90,91],[6,91,92],[3,92,94],[5,94,97],[8,97,99],[2,99,100],[4,100,104]]
const labels={persona_coordinates_json:'四极坐标（JSON）',coordinate_growth_json:'坐标成长（JSON）',character_tag_ids:'人物标签编号（JSON 数组）'}
const registrations=new WeakMap()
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
export const groups=d=>actor(d)?Array.from({length:10},(_,i)=>'P'+String(i+1).padStart(2,'0')):[d.id]
export function sheet(d){
 const forms=registrations.get(d)||[]
 const spec=forms.find(f=>f.id===workbench)
 const rows=proposal.map(([key,label])=>{
  const column=discussionColumns[key],field=spec?.fields.find(x=>x.key===column)
  return {...field,key,label,part:'core',...(field?{column,table:workbench,record:1}:{})}
 })
 for(const f of spec?.fields||[])if(optionalCore.includes(f.key))rows.push({...f,part:'core',table:workbench,column:f.key,record:1,optional:true})
 const extras=new Map(d.extras.map(e=>[e.id,e.part]))
 for(const part of groups(d)){
  const add=(key,label,meta={})=>rows.push({...meta,key,label,part})
  catalog.get(part).labels.forEach((label,i)=>add(part+'_'+i,label))
  for(const form of forms){
   if(form.id===workbench||form.extra&&extras.get(form.id)!==part||!form.extra&&!actor(d))continue
   const link=related.get(form.id)
   if(link&&(!d.linked[link.i]||part!==link.part))continue
   for(const f of form.fields){
    const meta={...f,record:1,table:form.id,column:f.key,owner:form.owner}
    if(form.extra){
     if(d.extras.some(x=>x.id===form.id&&x.part===part))add(form.id+'.'+f.key,form.title+' · '+f.label,meta)
    }else if(actor(d)&&link?.part===part){
     for(let j=0;j<d.linked[link.i];j++)add('r'+link.i+'_'+j+'_'+f.key,form.title+' '+(j+1)+' · '+f.label,{...meta,record:j+1})
    }else if(actor(d)&&form.id===tables[0].id&&(partByKey.get(f.key)||'P01')===part)add(f.key,f.label,meta)
   }
  }
  if(part==='P04')for(const [key,title] of [['persona_dynamics','五能七情六欲动态'],...Object.entries(labels)])add(key,title,{owner:'tags'})
  if(part==='P03'&&d.media.includes('portrait'))add('portrait','立绘 · Anima / English')
  if(part==='P06'&&d.media.includes('voicePrompt'))add('voicePrompt','音色 · English')
 }
 return rows
}
const blank=()=>({value:'',tags:[],motif:'',status:'empty',note:'',history:[]})
export const cell=(d,k)=>d.cells[k]??=blank()
export function revise(d,k,value,status='draft'){
 const c=cell(d,k)
 if(c.status==='pass'||c.status==='omit')throw Error('GENESIS_LOCK')
 if(c.status==='return'&&status==='draft')status='return'
 c.value=value;c.status=value.trim()?status:status==='return'?'return':'empty'
}
const required=d=>['plan','tags','unique','anchor',...(actor(d)?['name']:[]),...sheet(d).filter(x=>x.table?.startsWith('T_WORLDLINE_')&&x.required).map(x=>x.key)]
export function problem(key,v,field={}){
 if(field.options?.length&&!field.options.includes(v))return '请选择登记的枚举项'
 if(field.type==='INTEGER'&&!Number.isSafeInteger(Number(v)))return '请填整数'
 if(field.type==='NUMBER'&&!Number.isFinite(Number(v)))return '请填数字'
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
export function review(d,k,status){
 const c=cell(d,k)
 if(!['pass','omit','return','draft'].includes(status))throw Error('GENESIS_STATUS')
 if(status==='omit'&&required(d).includes(k))throw Error('必填项不能留白')
 if(status==='pass'){
  if(!c.value.trim())throw Error('请先填入内容')
  const issue=problem(k,c.value,sheet(d).find(x=>x.key===k))
  if(issue)throw Error(issue)
 }
 if(c.status==='return'&&status==='pass'&&c.value===c.history.at(-1)?.value)throw Error('请改写退回内容再过稿')
 if(status==='return'&&!c.note.trim())throw Error('请先写下这栏的修改意见')
 if(status==='return'||c.status==='return'||c.status==='pass')c.history.push({round:d.round,value:c.value,note:c.note,status:c.status})
 if(status==='pass'||status==='omit')c.note=''
 c.status=status
 if((optionalCore.includes(k)||proposal.some(([id])=>id===k))&&!['pass','omit'].includes(status))d.approved=false
}
export function confirmCore(d){
 const rows=sheet(d).filter(x=>x.part==='core')
 if(rows.some(({key})=>cell(d,key).status==='return'||required(d).includes(key)&&!cell(d,key).value.trim()))throw Error('先处理退回项，填齐核心四栏')
 for(const {key} of rows)if(!['pass','omit'].includes(cell(d,key).status))review(d,key,cell(d,key).value.trim()&&cell(d,key).status!=='omit'?'pass':'omit')
 d.approved=true
}
// Local edit staging only. Never execute text, interpret it as a reference,
// or copy an unrelated section from a prior edition.
export function stageChanges(d,values,repair=false){
 const changes=[]
 const allowed=new Map(sheet(d).filter(x=>d.approved?x.part!=='core':x.part==='core').map(x=>[x.key,x.label]))
 for(const [k,v] of Object.entries(values)){
  const c=d.cells[k]||blank()
  if(!allowed.has(k)||typeof v!=='string'||v.length>8000||!v.trim()||v===c.value)continue
  if(repair?c.status!=='return':c.status!=='empty'||c.value)continue
  changes.push({key:k,label:allowed.get(k),prior:c.value,value:v,note:c.note})
 }
 return changes
}
export function applyChanges(d,changes,repair=false){
 const valid=stageChanges(d,Object.fromEntries(changes.map(x=>[x.key,x.value])),repair)
 if(!changes.length||JSON.stringify(valid)!==JSON.stringify(changes))throw Error('GENESIS_STALE')
 d.round++
 for(const {key,value} of changes){
  const c=cell(d,key)
  if(c.value||c.note)c.history.push({round:d.round-1,value:c.value,note:c.note,status:c.status})
  revise(d,key,value,'review')
 }
}
export function parseChanges(d,body,repair){
 const fields=new Map()
 for(const {key,label} of sheet(d)){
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
 for(const {key} of sheet(d)){
  s.total++
  const c=d.cells[key]
  s[({pass:'passed',return:'returned',omit:'omitted',empty:'empty'})[c?.status||'empty']||'pending']++
 }
 return s
}
export function archive(d,library,blankOK=false){
 const s=summary(d)
 const rows=sheet(d)
 if(d.extras.some(e=>!rows.some(x=>x.table===e.id))||Object.keys(d.cells).some(k=>d.cells[k].status==='pass'&&!rows.some(x=>x.key===k)))throw Error('有已停用的表单，请恢复注册或移除引用')
 if(rows.some(x=>d.cells[x.key]?.status==='pass'&&problem(x.key,d.cells[x.key].value,x)))throw Error('有字段不再符合当前注册规则')
 const missing=required(d).find(k=>d.cells[k]?.status!=='pass')
 if(missing)throw Error('请先审定「'+rows.find(x=>x.key===missing)?.label+'」')
 if(!d.approved||s.returned||s.pending||s.empty&&!blankOK)throw Error('还有必填、待审或退回栏')
 const entries=sheet(d).filter(x=>d.cells[x.key]?.status==='pass')
 if(!entries.some(x=>x.part!=='core'&&x.key!=='name'))throw Error('请先审定档案内容')
 const values=Object.fromEntries(entries.map(({key})=>[key,d.cells[key].value]))
 const title=values.name||values.plan.slice(0,22)
 const uid='V'+(library.length+1)
 const records=new Map()
 for(const f of entries){
  if(!f.table)continue
  const key=f.table+'/'+f.record
  if(!records.has(key))records.set(key,{tableId:f.table,group:f.record,values:{}})
  const row=records.get(key)
  const v=values[f.key]
  row.values[f.column]=['NUMBER','INTEGER'].includes(f.type)?Number(v):f.type==='BOOLEAN'?v==='true':f.type==='JSON'?JSON.parse(v):v
 }
 const design=records.get(workbench+'/1')?.values
 if(design)Object.assign(design,{module_id:d.id,mode:'定稿审阅',discussion_thread:d.discussion,version_label:uid,finalized_ptr:uid})
 const snapshot=structuredClone(d);snapshot.source='';snapshot.pendingNote='';for(const [k,v] of Object.entries(snapshot.cells))if(v.status==='omit')v.value='';const item={uid,records:[...records.values()],title,id:d.id,values,draft:snapshot,
  fields:entries.map(({key,label,part,table,column,owner,type,row,record})=>({key,label,part,table,column,owner,type,row,record}))}
 library.push(item)
 return item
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

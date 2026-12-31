import {assignPerson,editionScope,calendar,historyId} from './genesis-cast.mjs'
import {actor,groups,partEnabled,selectForm,setPartEnabled,registerSheet,newDraft,selectedRows,problem,revise} from './genesis.mjs'
import {tables} from './fields.mjs'

const format='tisya.person-edition/1'
export const editionLimit=16*1024*1024
const check=(ok,msg='请选择缇斯亚人物成稿 JSON')=>{if(!ok)throw Error(msg)}
const bounded=(a,max)=>Array.isArray(a)&&a.length<=max
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)
const owners=['character','relation']
const exceeds=text=>new TextEncoder().encode(text).length>editionLimit
const tooLarge='人物成稿超过 16 MB'
const validKey=k=>typeof k==='string'&&k.length>0&&k.length<512&&!Object.hasOwn(Object.prototype,k)
const countLinked=d=>tables.slice(1).flatMap((t,i)=>d.linked[i]?[[t.id,d.linked[i]]]:[])

// An edition is a data-only exchange. Never serialize records (they include
// discussion), draft metadata, notes, attachments, or inactive cells.
export function exportPersonEdition(item){
 const d=item?.draft
 check(d?.approved&&actor(d)&&Array.isArray(item.fields)&&plain(item.values),'请先完成人物定稿')
 const values=[]
 for(const {key} of item.fields){
  if(!validKey(key)||d.cells[key]?.status!=='pass')continue
  const value=item.values[key]
  check(typeof value==='string'&&value===d.cells[key].value,'已审内容与定稿不一致')
  values.push([key,value])
 }
 const data={format,...editionScope(d),parts:groups(d).filter(id=>partEnabled(d,id)),
  forms:[...countLinked(d),...d.media.map(id=>[id,1]),...d.extras.map(({id,count,part})=>[id,count??1,part])],values}
 if(d.mind?.use){
  const {owner,base,pins,counterpart}=d.mind
  data.mind={owner,base,pins,counterpart}
 }
 const text=JSON.stringify(data,null,2)
 check(!exceeds(text),tooLarge)
 return text
}
export function emptyPersonDraft(d){
 return actor(d)&&!d.approved&&!d.round&&!d.source&&!d.discussion&&!d.motif&&!d.pendingNote&&
  !d.notes.length&&!d.refs.length&&!d.extras.length&&!d.media.length&&!d.linked.some(Boolean)&&
  !d.mind&&!d.refDate&&!d.excludedParts?.length&&!Object.keys(d.pausedCells||{}).length&&
  Object.values(d.cells).every(x=>x.status==='empty'&&!x.value&&!x.tags.length&&!x.motif&&!x.note&&!x.history.length)
}
function coordinates(input,registry){
 const {base,owner,pins,counterpart=''}=input
 check(bounded(base,registry.axes.length)&&bounded(owner,registry.axes.length)&&base.length===registry.axes.length&&owner.length===base.length&&owner.every(x=>owners.includes(x)))
 check(typeof counterpart==='string'&&counterpart.length<=160&&bounded(pins,1024))
 const coords=base.map((v,i)=>{
  check(plain(v))
  const entries=Object.entries(v)
  check(entries.every(([k,n])=>registry.axes[i].poles.includes(k)&&Number.isFinite(n)&&n>=0&&n<=100),'有无法识别的四极坐标')
  return Object.fromEntries(entries)
 })
 const tags=new Map(registry.tags.map(t=>[t.id,t]))
 const valid=pins.filter(x=>bounded(x,2)&&x.length===2&&owners.includes(x[0])&&tags.get(x[1])?.owners?.includes(x[0]))
 return {mind:{use:true,owner,base:coords,counterpart,pins:valid},skipped:pins.length-valid.length}
}
export function previewPersonEdition(text,registry){
 check(typeof text==='string'&&text.length<=editionLimit&&!exceeds(text),tooLarge)
 let data
 try{data=JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error('无法读取人物成稿 JSON')}
 check(plain(data)&&data.format===format&&bounded(data.parts,10)&&bounded(data.forms,256)&&bounded(data.values,16000))
 const d=registerSheet(newDraft(),registry.forms),parts=groups(d)
 check(data.parts.every(k=>parts.includes(k)))
 for(const k of parts)setPartEnabled(d,k,data.parts.includes(k))
 const available=new Map(registry.forms.map(f=>[f.id,f]))
 const forms=new Set(),missing=[]
 for(const entry of data.forms){
  check(bounded(entry,3))
  const [id,count,part]=entry
  check(validKey(id)&&!forms.has(id)&&Number.isSafeInteger(count)&&count>0&&count<=24&&(!part||parts.includes(part)))
  forms.add(id)
  if(!available.has(id)&&!['portrait','voicePrompt'].includes(id)){missing.push(id);continue}
  selectForm(d,id,count,part)
 }
 if(data.cast){
  check(bounded(data.cast,d.linked[2])&&data.cast.every(n=>typeof n==='string'))
  data.cast.forEach((n,i)=>assignPerson(d,i,n))
 }
 if(data.periods){
  check(bounded(data.periods,d.extras.find(e=>e.id===historyId)?.count||0)&&data.periods.every(n=>typeof n==='string'&&n.length<=80))
  d.periods=data.periods
 }
 if(data.refDate){check(typeof data.refDate==='string');d.refDate=data.refDate;calendar(d)}
 let skipped=0,phone=false
 if(data.mind){
  const result=coordinates(data.mind,registry)
  d.mind=result.mind;skipped=result.skipped
 }
 const fields=new Map(selectedRows(d).map(r=>[r.key,r])),seen=new Set(),records=new Set()
 for(const pair of data.values){
  check(bounded(pair,2)&&pair.length===2)
  const [key,value]=pair
  check(validKey(key)&&!seen.has(key)&&typeof value==='string'&&value.trim()&&value.length<=8000)
  seen.add(key)
  const row=fields.get(key)
  if(!row){skipped++;continue}
  const issue=problem(key,value,row)
  check(!issue,'请核对「'+row.label+'」'+issue)
  revise(d,key,value,'review')
  if(row.table)records.add(row.table+'/'+row.record)
  if(row.phone)phone=true
 }
 check(['name','tags','plan','anchor','unique'].every(k=>d.cells[k]?.status==='review'),'缺少姓名或核心设计，请检查文件')
 return {draft:d,name:d.cells.name.value,records:records.size,fields:Object.keys(d.cells).length,phone,missing,skipped}
}

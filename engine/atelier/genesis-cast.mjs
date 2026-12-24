// A position is local to one reviewed edition. Never allocate live story IDs here.
export const historyId='origin.character.history',relationId='T_CHAR_RELATION_ORIGINS',dossierId='T_CHAR_DOSSIER'
export const relatedRows=new Set([4,7,13,14,15,16,17,25,32,39,46,71,73,98])
export const eras=['童年','少年','成长转折','独立发展','近期']
export const placeholder=v=>/^(?:n\s*\/?\s*a|unknown|null|undefined|暂无|不详|未定|待补|待定|未知|不适用|无资料|[-—~？?]+)$/i.test(v.trim())
const badName=s=>!s||s.length>160||placeholder(s)||/[\n\r；、;【】]/.test(s)
const groupKey=i=>'cast.'+(i+2)+'.'
export function castOf(d){
 return Array.from({length:d.linked[2]},(_,i)=>({i,name:d.cast?.[i]||'',record:i+2})).filter(x=>x.name)
}
export function assignPerson(d,i,value){
 const name=value.trim()
 if(!Number.isInteger(i)||i<0||i>=d.linked[2]||name&&badName(name))throw Error('请填一个具体姓名')
 if(name===(d.cast?.[i]||''))return
 if(name&&(name===d.cells.name?.value?.trim()||castOf(d).some(p=>p.name===name)))throw Error('同名人物请先区分')
 const prefixes=[groupKey(i),'r2_'+i+'_']
 if(Object.keys(d.cells).some(k=>prefixes.some(p=>k.startsWith(p))&&d.cells[k].value))throw Error('此人已有稿件，请先清空对应内容或另增一组')
 ;(d.cast??=[])[i]=name
}
export function outline(d){
 const n=d.extras.find(e=>e.id===historyId)?.count||0
 return Array.from({length:n},(_,i)=>['人物前史／'+(i+1),d.cells.name?.value?.trim()||'本稿人物',d.periods?.[i]?.trim()||eras[i]||'经历 '+(i+1)])
}
export function allocations(d,name){
 const people=castOf(d),history=outline(d)
 return {...people.length?{人物分配:[['人物原点档案',1,name],...people.map(p=>['人物原点档案',p.record,p.name,'人物关系底稿'+(d.linked[2]>1?'／'+(p.i+1):'')])]}:{},...history.length?{前史分配:history}:{}}
}
export function dateValue(s){
 if(!/^\d{4}-\d\d-\d\d$/.test(s))return false
 const date=new Date(s+'T00:00:00Z')
 return Number.isFinite(+date)&&date.toISOString().slice(0,10)===s
}
export function calendar(d){
 if(!d.refDate?.trim())return ''
 if(!dateValue(d.refDate))throw Error('请检查故事参照日')
 return '公历 '+d.refDate
}
export function validateNames(d,refs=[]){
 const names=[d.cells.name?.value?.trim(),...castOf(d).map(x=>x.name),...refs,...d.atlasPeople||[]]
 if(names.length>1&&names.some(n=>badName(n)||names.indexOf(n)!==names.lastIndexOf(n)))throw Error('请先填妥姓名并区分同名人物')
}
export function verifyStory(d,rows,changes={},final=false,refs=[]){
 const people=castOf(d),prior=k=>d.cells[k]?.status==='pass'?d.cells[k].value:undefined
 const get=k=>changes[k]??prior(k)
 const name=get('name')||d.cells.name?.value?.trim()
 if(!people.length&&!d.extras.some(e=>e.id===historyId)&&!d.refDate&&!get('birth_time')&&!get('birth_precision'))return
 calendar(d)
 validateNames(d,refs)
 const allowed=new Set([name,...people.map(x=>x.name),...refs,...d.atlasPeople||[]])
 for(const r of rows){
  const v=get(r.key)
  if(r.table===historyId){
   if(final&&r.required&&!v)throw Error('请审定「'+r.label+'」')
   if(!v)continue
   if(r.row===4&&v!==name)throw Error('请核对前史主体')
   if(r.row===7&&v.split('；').some(s=>!allowed.has(s.trim())))throw Error('前史中有未登记人物，请从图鉴添加引用或核对前史第 '+r.record+' 组第 7 栏')
   if(r.row===5&&d.refDate&&/^\d{4}-\d\d-\d\d$/.test(v)&&(!dateValue(v)||v>=d.refDate||get('birth_time')&&v<get('birth_time')))throw Error('前史日期应在出生至开局之间')
  }
  if(r.table===relationId&&d.cast?.[r.record-1]){
   if(final&&[3,4,5].includes(r.row)&&!v)throw Error('请审定「'+r.label+'」')
   if(v&&(r.row===3&&v!==name||r.row===4&&v!==d.cast[r.record-1]))throw Error('关系双方与选定姓名不符')
  }
 }
 for(const {i,name:person} of [{i:-1},...people]){
  const pre=i<0?'':groupKey(i),val=k=>get(pre+k)
  if(person){
   if(val('true_name')&&val('true_name')!==person)throw Error('关联人物姓名与所选对象不符')
   if(final&&!val('true_name'))throw Error('请先审定关联人物姓名')
  }
  const date=val('birth_time'),ref=val('age_reference_time')||d.refDate,precision=val('birth_precision')
  if(!date)continue
  if((d.refDate||/^\d{4}-\d\d-\d\d$/.test(date))&&!dateValue(date))throw Error('请检查出生日期')
  if(!dateValue(date))continue
  if(precision&&precision!=='day')throw Error('请核对出生日期与精度')
  if(d.refDate&&ref!==d.refDate)throw Error('请核对年龄参照日')
  if(!dateValue(ref))continue
  const age=val('age_raw')?.match(/^数值：(\d+)；单位：岁$/)
  if(ref<date||age&&+age[1]!==+ref.slice(0,4)- +date.slice(0,4)-Number(ref.slice(5)<date.slice(5)))throw Error('出生日期与年龄不符')
 }
}
export function editionScope(d){
 const n=outline(d).length
 return {...d.refDate?{refDate:d.refDate}:{},...n?{periods:outline(d).map(x=>x[2])}:{},...castOf(d).length?{cast:Array.from({length:d.linked[2]},(_,i)=>d.cast[i]||'')}:{}}
}

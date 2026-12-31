import {effectivePreferences,preferenceGroup,resolvedPreferenceSelection} from './preferences.mjs'
import {CREATION_CONTRACT,CREATION_REPLY_CONTRACT,CREATION_SOURCE_POLICY as sourcePolicy} from './creation.mjs'
import {SIMPLE_FORM_CONTRACT} from '../tables/task-profiles.js'
import {taskMessages} from '../tables/paired-preset.js'
import {publicTagDefinition} from './tag-space.mjs'
import {compileTagProjection,coordinateMatch} from './tag-system.mjs'
import {genesisTags,readGenesisSheet} from './genesis-forms.mjs'
import {registerSheet,actor,sheet,selectedRows,problem,draftPins,draftTags,draftAxis} from './atelier/genesis.mjs'
import {envelope} from './reply.mjs'
import {calendar,castOf,allocations,validateNames,verifyStory,historyId,relationId} from './atelier/genesis-cast.mjs'
import {genesisPreset,formText,stages,goals,output,grants} from './genesis-writing.mjs'

const dossier='T_CHAR_DOSSIER',workbench='T_SYS_GENESIS_WORKBENCH'
const stagesById=['discuss','core','profile','repair']
const mainKeys={core_personality_tags:'tags',irreplaceable_choice:'unique'}
const coreNames={plan:'方案',tags:'核心标签',unique:'独特选择',anchor:'用户锚点',writing_risks:'写坏风险',trial:'试场',open:'待裁定',alternatives:'备选方向'}
const ok=(test,message)=>{if(!test)throw Error(message)}

// Use only the definitions of the live tag registry. No live subject rows,
// accumulated growth, reading preferences or unrelated character memories.
export function project(cfg,registry,name='本稿人物'){
 const reg=genesisTags(registry),subjects={character:name,relation:name+' → '+(cfg?.counterpart?.trim()||'未指定对象')}
 const coords={character:{},relation:{}},pins={character:[],relation:[]}
 if(!cfg?.use)return {trace:[],coords,pins}
 ok(reg,'请重新读取本稿标签库')
 const base=registry.axes.map((axis,i)=>draftAxis(axis,cfg.base?.[i]))
 registry.axes.forEach(({poles},i)=>{
  const who=cfg.owner?.[i]||'character'
  ok(Object.hasOwn(coords,who),'请选择坐标归属')
  for(const k of poles){
   const v=base[i][k]
   if(v==null||v==='')continue
   ok(Number.isFinite(+v)&&v>=0&&v<=100,'四极坐标须为 0 至 100')
   coords[who][k]=+v
  }
 })
 for(const [who,id] of draftPins(registry,cfg.pins).pins)pins[who].push(id)
 const tables={T_CHAR_DOSSIER:{actor:{values:{persona_coordinates_json:JSON.stringify(coords.character),character_tag_ids:JSON.stringify(pins.character)}}},T_DYN_RELATION_AXES:{pair:{values:{relation_coordinates_json:JSON.stringify(coords.relation),relation_tag_ids:JSON.stringify(pins.relation)}}}}
 const result=compileTagProjection({state:{tables},registry:reg,tier:'brief'})
 const trace=result.hits.map(({tag:t,source})=>{
  const owner=source.owner,hand=pins[owner].includes(t.id),hit=coordinateMatch(t.trigger||{},coords[owner])
  return {对象:subjects[owner],来源:hand?'手选':'坐标候选',标签:t.label,槽:t.slot,含义:t.summary,键:t.id,...hand?{}:{匹配方向:t.trigger.center,匹配度:Math.round(hit.score*100)+'%'}}
 })
 const axes=registry.axes.map(({label,poles},i)=>[label,subjects[cfg.owner?.[i]||'character'],Object.fromEntries(poles.map(k=>[k,base[i][k]??'未定']))])
 return {trace,coords,pins,axes}
}
function actionMaterial(trace,reg){
 const tests={
 'dynamic.stance':['谁能得到此人的例外？给一个同样有理却被此人拒绝的人。','P04 / P09'],
 'dynamic.pacing':['两人谁先停手，谁有权让对方停？换掉压力来源再试一次。','P04 / P09'],
 'persona.core':['同一笔损失，自己承担和别人替此人承担时，此人会选同一招吗？','P01 / P04'],
 'micro.focus':['先让这个小动作在本行有用，再让熟人从它的一次偏差看出端倪。','P03 / P06'],
 'voice.style':['用相同称呼完成一次客气的拒绝和一次不能明说的照顾。','P06'],
 'look.core':['保住远看可辨的轮廓和干活时的一处不便。换了装哪些还在？','P03']
 }
 const unique=new Map(),r=[]
 for(const e of trace){
  const tag=reg.tags.get(e.键)
  const ids=tag.resources?.techniques||[]
  const [问,落位]=tests[tag.slot]||['选一个有代价的场合验证；不得从标签推导尚未确认的经历。','参考']
  const use=ids.filter(id=>publicTagDefinition(reg.techniques.get(id)))
  for(const id of use){
    const t=reg.techniques.get(id), value=t.variants?.brief||t.brief||t.purpose
    if(!unique.has(id)&&value)unique.set(id,[t.label,value])
  }
  r.push({主体:e.对象,元素:e.标签,检验:问,落位,可用技法:use.map(id=>reg.techniques.get(id).label)})
 }
 return {按对象试演:r,技法:[...unique.values()],边界:'只按所处情境取用一两项。标签摘要里的关系、道具、情节和技法例子都不是本稿事实。'}
}




const omitted={
 T_CHAR_DOSSIER:new Set([5,8,11,12,19,27,85,94,96,99,100,101,102,103,104,105,106,107,108,109,110]),
 T_CHAR_SECRETS:new Set([6]),T_CHAR_ANCHORS:new Set([8,22,23])
}
export function canRepairDossierField({type,row}){
 return !['JSON','OBJECT'].includes(type)&&!omitted[dossier].has(row)
}
function authorField(x){
 if(!x.hint&&x.row!==16)return x
 const hint=x.row===16?'原创公历用 YYYY-MM-DD':x.hint
  .replace('有来源支持的真名','本稿拟用真名').replace('来源明确的性别表述','本稿人物性别')
  .replace('来源明确的族裔身份','本稿族裔身份').replace('来源明确的国籍','本稿国籍')
  .replace('出生时间实际已知到何种精度；未知日期不能补成精确日','原创明确到日填 day，已有记录照原精度')
  .replace('来源明确的代表台词或语音文本','符合本人习惯的一句台词')
  .replace('只写来源明确的身份、位置和叙事状态，不复制完整人设。','与本稿身份、位置和时点相符，不代替人物前史。')
 return {...x,hint}
}
function authorRows(d,registry){
 return selectedRows(registerSheet(d,registry.forms)).map(r=>{
  if(r.table)return r
  const f=registry.media.fields.find(x=>x.key===r.key)
  return f?{...r,...f,table:registry.media.id,owner:registry.media.owner,column:f.key,record:1}:r
 })
}
// Profile generation and explicit revision must agree on the live author's
// sheet. A visible empty field may be intentionally manual-only.
function profileField({table,row,type,owner}){
 return !!table&&!!row&&table!==workbench&&owner!=='tags'&&!['JSON','OBJECT'].includes(type)&&
  !omitted[table]?.has(row)&&!(table==='T_CHAR_SECRETS'&&row>10)
}
const openField=c=>(!c?.status||c.status==='empty')&&!c?.value
function profileTargets(d,registry){
 const existing=[]
 let empty=0,returned=0
 if(actor(d)&&d.approved)for(const row of authorRows(d,registry)){
  if(!profileField(row))continue
  const c=d.cells[row.key]
  if(openField(c))empty++
  else if(c?.status==='return')returned++
  else if(['pass','review','draft'].includes(c?.status)&&c.value?.trim())existing.push(row)
 }
 return {existing,empty,returned}
}
function scope(d,stage,keys,registry){
 const i=stagesById.indexOf(stage),ids=new Set(keys)
 ok(i>=0&&actor(d),'请选择人物写作阶段')
 ok(i<2?!d.approved:d.approved,'请先核对本稿的核心状态')
 const forms=[...registry.forms,registry.media]
 const all=authorRows(d,registry)
 const rows=[]
 for(const item of i===1?sheet(d):all){
  const {table,row,column}=item
  if(!i||!table||!row)continue
  let r=item
  if(i===1){
   if(table===dossier&&Object.hasOwn(mainKeys,column))r={...item,key:mainKeys[column]}
   else if(table!==workbench||![10,11,17,18,19,30].includes(row))continue
  }else{
   if(!profileField(item))continue
  }
  const c=d.cells[r.key]
  if(i===3?ids.has(r.key)&&c?.status==='return':openField(c))rows.push(r)
 }
 if(i===3)ok(ids.size===rows.length,'勾选项中有未退回、未开放或只能手填的栏目')
 if(i)ok(rows.length,'本次没有可填栏')
 const list=[]
 for(const f of forms){
  const active=rows.filter(r=>r.table===f.id)
  for(const n of new Set(active.map(r=>r.record))){
   const cols=new Set(active.filter(r=>r.record===n).map(r=>r.column))
   const fields=f.fields.filter(x=>cols.has(x.key)).map(x=>f.id===dossier?authorField(x):x)
   const multi=all.some(x=>x.table===f.id&&x.record>1)
   list.push({...f,record:n,title:f.title+(multi?'／'+n:''),fields})
  }
 }
 const order=f=>f.id===historyId?-1:f.owner==='archive'?-2:0
 list.sort((a,b)=>a.id===dossier?-Number(b.id!==dossier):b.id===dossier?1:order(a)-order(b))
 return {all,rows,list,i,definitions:forms}
}

export function genesisMessages(options){return prepareContent(options).messages}
function prepareContent({d,stage,keys=[],batch='',registry,preset,references=d.references||[]}){
 const {i,all,rows,list}=scope(d,stage,keys,registry)
 const name=d.cells.name?.value||'本稿人物'
 let layers={状态:'本稿关闭标签联动'}
 if(d.mind?.use){
  const {trace,axes}=project(d.mind,registry,name)
  layers={四极:axes,尺度:'0 至 100，四向独立。本次只取草稿基础值，无事件成长或阅读偏移。',分派:trace,创作取用:actionMaterial(trace,genesisTags(registry))}
 }
 const labels=Object.fromEntries([...registry.forms,registry.media].map(f=>[f.id,f.title]))
 const pos=r=>[labels[r.table]||r.part,r.record||1,r.row||null,r.label]
 const frozen=all.filter(r=>r.part!=='core'&&d.cells[r.key]?.status==='pass').flatMap(r=>{
  const value=d.cells[r.key].value
  if(r.key!=='character_tag_ids')return [[...pos(r),value]]
  // Keep the approved archive verbatim. Resolve only the typed tag field
  // for this request; free prose and the writer's quotations stay untouched.
  let ids
  try{ids=JSON.parse(value)}catch{return []}
  if(!Array.isArray(ids))return []
  const labels=draftTags(registry,ids.map(id=>({id})))
  if(ids.length&&!labels.length)return []
  return [[...pos(r),JSON.stringify(labels.map(t=>t.id))]]
 })
 const hints=rows.flatMap(r=>{
  const cell=d.cells[r.key],tags=draftTags(registry,cell?.tags)
  return tags.length||cell?.motif?[[...pos(r),tags,cell.motif]]:[]
 })
 const core=Object.fromEntries(Object.entries(coreNames).filter(([k])=>d.cells[k]?.value&&d.cells[k].status!=='omit').map(([k,n])=>[n,d.cells[k].value]))
 const current={本稿主体:name,本次四极与标签:layers,已过稿只读:frozen,
  ...Object.keys(core).length?{核心依据:core,版本:d.approved?'本页已确认':'待裁定'}:{},
  ...hints.length?{逐栏标签与母题:hints}:{},
  ...i===3?{整批意见:batch,待修:rows.map(r=>({位置:pos(r),旧稿:d.cells[r.key].value,逐栏意见:d.cells[r.key].note}))}:{}}
 const refs=references.filter(x=>d.refs.includes(x.uid)).map(x=>[x.title,x.values?.plan||''])
 current.原创范围=grants[i]
 if(i&&calendar(d))current.历法与参照日=calendar(d)
 const people=i>=2?castOf(d):[]
 if(i>=2){
  if(people.length||d.extras.some(f=>f.id===historyId))validateNames(d,refs.map(x=>x[0]))
  Object.assign(current,allocations(d,name))
 }
 const history=d.notes.map((原文,n)=>({次序:n+1,原文}))
 const input={formContract:SIMPLE_FORM_CONTRACT,databaseContract:CREATION_CONTRACT,replyContract:CREATION_REPLY_CONTRACT,kind:'character',mode:'extend',goal:goals[i],sourcePolicy,
  source:{阶段:stages[i],原始语料:d.source,母题:d.motif,用户锚点原话:d.notes[0],本轮补充:history.at(-1)?.原文},
  sourceHistory:history.length||d.discussion?{范围:'仅本稿。原话按出现顺序保留，后来的明确修正优先，未选方案没有发生。',讨论试写:d.discussion,逐次校准:history}:undefined,
  archive:refs.length?{获准参考:refs}:undefined,references:[name,...people.map(p=>p.name),...refs.map(x=>x[0]),...d.atlasPeople||[]].join(people.length?'；':'、'),current,forms:formText(list,labels),
  template:{对象:d.companion?'同行角色':'主控',命题:['P01 · 讨论','P01 · 核心','P01–P10 · 人物分项','本稿勾选的待修栏'][i],可写:output[i],限定:'仅供审定。生成物和归档都是候选。未确认示例不作前史；不得改变生效中的存档。'}}
 const messages=taskMessages({task:'tableGenesis',input,preset:genesisPreset(preset,i),substitute:s=>s.replaceAll('{{user}}','契约者')})
 ok(messages.some(x=>x.content.includes('[GENESIS.DESIGN]'))&&messages.some(x=>x.content.includes('@FORM.OWN')),'当前创世骨架缺少引导或表单槽')
 // Derived exclusively from the selected rows and context used above. No
 // review metadata is appended to the host messages or stored in the draft.
 const exposure={writable:rows.length,frozen:frozen.length,core:Object.keys(core).length,
  coreFields:all.filter(r=>r.part==='core'&&Object.hasOwn(core,coreNames[r.key])).map(r=>({row:r.row,label:r.label})),
  frozenFields:frozen.map(([title,record,row,label])=>({title,record,row,label})),
  references:refs.length,opinions:history.length,discussion:!!d.discussion,source:!!d.source,
  groups:list.map(f=>({title:f.title,fields:f.fields.map(c=>({row:c.row,label:c.label}))}))}
 return {messages,exposure}
}


// The workshop has its own authoring boundary. Do not route these candidates
// into runtime archive, actions, variables or the phone.
export function genesisReply({d,stage,keys=[],raw,registry}){
 const {all,rows,list,i,definitions}=scope(d,stage,keys,registry)
 const {blocks}=envelope(raw)
 ok(!blocks.vars?.trim()&&!blocks.proposals?.trim(),'不接收变量或提案')
 const choices=(blocks.actions||'').split(/\r?\n/).filter(x=>x.trim()).map(line=>{
  const parts=line.split('|').map(v=>v.trim())
  ok(parts.length===3&&parts.every(Boolean),'选项须有三栏')
  const [type,text,source]=parts
  return {type,text,source}
 })
 ok(i<2?choices.length>=2&&choices.length<=3:!choices.length,'请核对本次征询的选项数量')
 const values=Object.create(null)
 for(const owner of ['cells','archive']){
  const content=blocks[owner]?.trim()
  if(!content)continue
  const forms=definitions.filter(f=>f.owner===owner&&list.some(x=>x.id===f.id))
  const {result,ignored}=readGenesisSheet(content,forms,rows,list.filter(f=>f.owner===owner))
  ok(!ignored,'含未开放或无效栏目')
  for(const [key,value] of Object.entries(result)){
   const field=rows.find(x=>x.key===key)
   ok(field&&!Object.hasOwn(values,key)&&value.length<=8000,'核对表单的编号与长度')
   const issue=problem(key,value,field)
   ok(!issue,'请核对「'+field.label+'」'+issue)
   values[key]=value
  }
 }
 if(i>=2)verifyStory(d,all,values,false,(d.references||[]).filter(x=>d.refs.includes(x.uid)).map(x=>x.title))
 return {body:[blocks.body.trim(),blocks.extra?.trim()].filter(Boolean).join('\n\n'),choices,values}
}

export function createGenesisAI({read,host,current,preferences}){
 const prepared=new WeakMap(),drafts=new WeakMap()
 const guard=()=>ok(current(),'本次创世页面已失效')
 return {project,profileTargets,
  portrayalPreferences(){
   if(!preferences||!current())return []
   try{
    const {choices}=effectivePreferences(preferences())
    const labels=['N01','N02','N03','N04','N05','N06','N08','N09','N11','S07'].map(id=>{
     const group=preferenceGroup(id),value=resolvedPreferenceSelection(group,choices[id])
     return [group.label,group.options.find(x=>x.id===value)?.label||(value?'自定义选项':'未选择')]
    })
    return current()?labels:[]
   }catch{return []}
  },
  async prepare(d,stage,keys=[],batch=''){
   guard()
   const registry=await read()
   guard()
   const signature=JSON.stringify(registry)
   drafts.set(d,{stage,keys:JSON.stringify(keys),signature})
   const {messages,exposure}=prepareContent({d,stage,keys,batch,registry,preset:host.taskPreset('tableGenesis')})
   const request=host.prepareGenesis(messages)
   const packet={messages,exposure,target:request.target,ready:request.ready,tracked:request.tracked===true}
   if(request.ready&&typeof request.measure==='function')packet.limit=request.limit
   const original=JSON.stringify(d),expected=JSON.stringify(packet)
   const verify=()=>ok(original===JSON.stringify(d)&&expected===JSON.stringify(packet),'稿件或预览已变化，请重新预览')
   prepared.set(packet,{signature,request,verify})
   return packet
  },
  localOnly(packet){prepared.delete(packet)},
  async measure(packet,signal){
   const entry=prepared.get(packet)
   const valid=()=>{
    guard()
    ok(entry?.request.ready&&entry===prepared.get(packet)&&!signal?.aborted,'请重新预览本次委托')
    entry.verify()
   }
   const verify=async()=>{
    valid()
    ok(JSON.stringify(await read())===entry.signature,'登记表已变化，请重新预览')
    valid()
   }
   await verify()
   const result=await entry.request.measure(valid,signal)
   await verify()
   return result
  },
  async send(packet,signal,observer={}){
   const entry=prepared.get(packet)
   prepared.delete(packet)
   const valid=()=>{
    guard()
    ok(entry?.request.ready&&!signal?.aborted,'请重新预览本次委托')
    observer.check?.()
    entry.verify()
   }
   valid()
   const registry=await read()
   valid()
   ok(JSON.stringify(registry)===entry.signature,'登记表已变化，请重新预览')
   const raw=await entry.request.send(valid,signal,observer.issued)
   valid()
   return raw
  },
  async reply(d,stage,keys,raw){
   guard()
   const registry=await read()
   guard()
   const original=drafts.get(d)
   ok(original?.stage===stage&&JSON.stringify(keys||[])===original.keys&&original.signature===JSON.stringify(registry),'稿件或登记表已变化，请重新预览')
   return genesisReply({d,stage,keys,raw,registry})
  }
 }
}

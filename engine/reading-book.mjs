import {appearanceLine} from './workshop-material.mjs'
// A private read-through of the routed rows. Never consult an author's atlas or
// project a row which was withheld from the requested narrative audience.
import {depthNames,holdingOwners} from './dossier-routing.mjs'
import {readingRules,scaleNotes} from './reading-rules.mjs'
import {Runtime} from './runtime.mjs'
import {inspectMaterials} from './materials.mjs'
import {renderBlocks} from './material-render.mjs'
import {recordFormCode,formNumberIndex} from './form-record-codes.mjs'
import {objectTypes,projector,joinAxis,measureGroup,core,action} from './reading-profile.mjs'

const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',H='T_DYN_HOLDINGS_INVENTORY',EV='T_DYN_EVENTS'
const headings=['基本','等级与经验','属性','资源槽','装备','技能','背包与持有','性情与声口','上次出场','待办与日常','关系与共同经历','补充']
const nameKey=(t,id)=>t+'#'+id
const rootTables=new Set([...Object.keys(objectTypes),'T_STATIC_WORLDS','T_STATIC_WORLD_RULES','T_STATIC_CONSTANTS','T_DYN_SCENE_SPACE','T_SYS_TIME_ANCHORS',EV,'T_DYN_TASKS'])
const order=t=>t==='T_STATIC_WORLDS'?0:t==='T_STATIC_WORLD_RULES'||t==='T_STATIC_CONSTANTS'||t==='T_SYS_TIME_ANCHORS'?1:t==='T_DYN_SCENE_SPACE'?2:t===D?3:t===EV?6:t==='T_DYN_TASKS'?5:4
export function readingBook(db,playerBinding,override,stats){
 const rules=readingRules()
 const e=new Runtime(db.state)
 return inspectMaterials(e,{...db.state.runtime.scope,narrativeReading:true,playerBinding,compare:override?.t===D?override:null},({projected,context,roster,references,game})=>{
  const state=e.data,ids=formNumberIndex(state),all=Object.values(projected).flat()
  const filter=projector(state,context,roster,all,override)
  const slots=Object.fromEntries(Object.entries(projected).map(([k,rows])=>[k,rows.map(filter).filter(Boolean)]))
  const roots=new Map(),byOwner=new Map(),index=new Map(),events=new Map(),seen=new Set(),scene=[]
  const get=(t,id)=>roots.get(nameKey(t,id))
  const put=(o,i,s)=>{if(o&&s)o.lines[i].add(s)}
  for(const rows of Object.values(slots))for(const b of rows){
   const {table_id:t,record_id:id,values:v}=b
   if(t!==H&&!rootTables.has(t))continue
   const code=recordFormCode(ids,t,id,v.short_code)
   if(!code||seen.has(code))continue
   seen.add(code)
   const o={code,t,id,b,title:v.name||v.title||v.instance_name||'',lines:headings.map(()=>new Set())}
   roots.set(nameKey(t,id),o)
   if(t===E||t===D)byOwner.set(id,o)
   if(t===EV){
    const source=state.tables[t][id].metadata?.archive_source?.source_key
    events.set(id,{o,rank:source?state.runtime.turn_order?.lastIndexOf(source)??-1:-1})
   }
  }
  for(const p of roster.people.values()){
   const o=get(D,p.dossier)
   if(!o)continue
   byOwner.set(p.id,o);o.role=p.level;o.depth=p.depth
   if(p.level!=='离场索引')scene.push(p.level+' @'+o.code)
  }
  const ref=(t,id)=>{
   const obj=t===E?byOwner.get(id):get(t,id)
   return obj?'@'+obj.code:''
  }
  const agents=new Map()
  function owners(b,only){
   const v=b.values,out=new Set()
   if(only){
    for(const id of holdingOwners(state,context,b,only))if(byOwner.has(id))out.add(byOwner.get(id))
    return out
   }
   function link(k){
    for(const x of [v[k]].flat())if(byOwner.has(x))out.add(byOwner.get(x))
   }
   if(b.group&&byOwner.has(b.group))out.add(byOwner.get(b.group))
   for(const k of ['char_ref','entity_id','owner_ref','subject_ref','responsible_ref','entity_ref'])link(k)
   return out
  }
  const record=(b,parts,content,title)=>{
   const {table_id:t,record_id:id,values:v}=b,o=get(t,id)
   const field=k=>parts.find(p=>p.key===k)?.text
   const line=p=>p.label+'：'+p.text
   if(t===H){
    if(!o)return
    rules.use('assets')
    const label={TIER_1_EQUIPPED:'已装备',TIER_2_CARRIED:'随身',TIER_3_STORED:'存放'}[v.storage_tier]
    const fields=parts.filter(p=>p.key!=='instance_name'&&(!label||p.key!=='storage_tier'))
    o.detail=[label,...fields.map(line)].filter(Boolean).join('｜')
    const holders=owners(b,'holder_ref'),titles=owners(b,'owner_ref')
    for(const who of new Set([...holders,...titles])){
     const held=holders.has(who)
     put(who,held&&v.storage_tier==='TIER_1_EQUIPPED'?4:6,(held?'':'所有 ')+'@'+o.code)
    }
    return
   }
   if(t===D&&o){
    const tier=override?.t===D&&override.id===id?override.setting.tier:3
    for(const p of parts){
     if(['character_tag_ids','persona_coordinates_json','coordinate_growth_json','current_thought'].includes(p.key)&&!tier)continue
     if(p.key==='current_thought')continue
     put(o,core.has(p.key)&&!/personality|diction|voice|vocal|sentence|speech|pause|humor|silence|signature/.test(p.key)?0:core.has(p.key)||action.has(p.key)?7:11,line(p))
    }
    for(const [group,label,meaning,scale] of b.definitions||[])rules.note(group,label,meaning,o.code,scale)
    if(tier>=3)put(o,0,appearanceLine(game?.looks?.get(id),v))
    for(const s of b.extraLines||[])put(o,7,s)
    return
   }
   if(o){
    if(t==='T_DYN_TASKS')rules.use('tasks')
    if(t==='T_STATIC_ITEMS_SKILLS')rules.use('assets')
    o.detail=t===EV?content:parts.map(line).join('｜')
    if(t==='T_DYN_TASKS'&&['发布','接受','进行'].includes(v.status))for(const who of owners(b))put(who,9,(v.category==='日常'?'未完日常 ':'')+'@'+o.code)
    return
   }
   for(const who of owners(b)){
    const compact=parts.filter(p=>!['owner_ref','char_ref','entity_id','subject_ref','responsible_ref','entity_ref','holder_ref','field_key'].includes(p.key)).map(line).join('｜')
    if(t==='T_CHAR_SKILLS'){rules.use('assets');put(who,5,compact)}
    else if(t==='T_DYN_CURRENCY_BALANCES'){rules.use('money');put(who,6,compact)}
    else if(t==='T_DYN_RELATIONS_PACTS'||t==='T_CHAR_RELATION_ORIGINS'||t==='T_DYN_PACTS'){rules.use('relations');put(who,10,compact)}
    else if(t==='T_DYN_ENTITY_STATE'&&compact)put(who,0,'当前　'+compact)
    else if(t==='T_CHAR_MEASURES'||t==='T_DYN_ENTITY_GAUGES'){
     const def=index.get(v.axis_ref),axis=def?.axis_key||(t==='T_DYN_ENTITY_GAUGES'?joinAxis(state,context,b):null)||v.name||''
     const label=def?.axis_label||field('axis_ref')||v.name
     const bucket=measureGroup(axis,label)
     rules.note(['','growth','measure','slots'][bucket],label||'未命名量尺',null,who.code,scaleNotes(def,v))
     if(t==='T_CHAR_MEASURES'){
      const amount=field('value')==null?(field('upper_limit')==null?'':'上限 '+field('upper_limit')):[field('value'),field('upper_limit')].filter(x=>x!=null).join(' / ')
      const facts=parts.filter(p=>!['axis_ref','value','upper_limit','threshold','release_threshold'].includes(p.key)).map(line)
      put(who,bucket,[[label,amount].filter(Boolean).join('：'),...facts].filter(Boolean).join('｜'))
     }else put(who,bucket,[v.name,compact].filter(Boolean).join('｜'))
    }else if(t==='T_DYN_EVENT_PARTICIPANTS'&&['participant','witness','参与','见证'].includes(v.role)){
     const ev=events.get(v.event_ref)
     if(!ev)return
     const list=agents.get(who)||[]
     list.push({...ev,mind:field('psychology')});agents.set(who,list)
    }else if(t==='T_CHAR_HABITS')put(who,7,compact)
    else if(t==='T_CHAR_ANCHORS'||t==='T_CHAR_GROWTH')put(who,11,[v.name,compact].filter(Boolean).join('｜'))
   }
  }
  for(const b of all)if(b.table_id==='T_TYPE_ATTRIBUTES')index.set(b.record_id,{...b.values,axis_key:joinAxis(state,context,b)})
  renderBlocks(e,slots,context,references,{narrative:true,roster,review:{ref,record}})
  const user=byOwner.get(roster.player?.entityId)
  if(user&&game?.owner===user.id)for(const line of game.lines){
   const i=/^等级/.test(line)?1:/^属性/.test(line)?2:/^装备/.test(line)?4:/^技能/.test(line)?5:/^背包/.test(line)?6:/^委托/.test(line)?9:3
   put(user,i,line)
  }
  const shared=new Set((agents.get(user)||[]).map(e=>e.o.code))
  for(const [who,list] of agents){
   const sorted=list.filter(e=>e.rank>=0).sort((a,b)=>b.rank-a.rank)
   for(const ev of sorted)if(ev.rank===sorted[0].rank)put(who,8,'@'+ev.o.code+(['在场焦点','主控'].includes(who.role)&&ev.mind?'｜当时心理：'+ev.mind:''))
   if(who!==user)for(const ev of list)if(shared.has(ev.o.code))put(who,10,'与 @'+user.code+' 同场 @'+ev.o.code)
  }
  const sorted=[...roots.values()].sort((a,b)=>order(a.t)-order(b.t)||Number(b.role==='主控')-Number(a.role==='主控'))
  if(!sorted.length&&!game?.map)return ''
  rules.use('space')
  if(shared.size)rules.use('relations')
  if(stats)Object.assign(stats,rules.counts(),{targets:roster.targetCount,gameLines:game?.lines.length||0,mapLines:game?.map?game.map.split('\n').length:0,...(game?.code?{code:game.code}:{})})
  const pages=sorted.map(o=>{
   const {t,code,title,detail}=o
   const head='【'+code+'】'+title+(o.role?'（'+o.role+' · '+depthNames[o.depth]+'）':'')
   const lines=o.lines.map((set,i)=>set.size?headings[i]+'　'+[...set].join('\n　'):'')
   return [head,detail,t==='T_DYN_SCENE_SPACE'?scene.join('，'):'',...lines].filter(Boolean).join('\n')
  })
  const i=sorted.findIndex(o=>order(o.t)>2)
  if(game?.map)pages.splice(i<0?pages.length:i,0,game.map)
  if(game?.date)pages.unshift('工坊历法｜'+game.date)
  return [rules.preface(game?.rule),...pages].join('\n\n')
 })
}

import {appearanceLine} from './workshop-material.mjs'
// Story material only. The roster's level still describes physical presence;
// reading depth must not confer presence, knowledge or control of a character.
import {matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs'
import {core,projector,joinAxis,measureGroup} from './reading-profile.mjs'
import {readingRules,scaleNotes} from './reading-rules.mjs'
import {xmlSection} from './prompt-sections.mjs'

const D='T_CHAR_DOSSIER'
const appeared=role=>['participant','witness','参与','见证'].includes(role)
export const depthNames=['','简介版','简略版','详细版','完整版']
const intro=new Set(['name','public_identity','social_identity_duty'])
const short=new Set([...intro,'gender','pronouns','life_stage','age_raw','species_archetype_ref','organization_ref','presence_impression','habitual_attire','core_personality_tags','diction'])
const detailed=new Set([...core,'organization_ref','authority_limits','emotion_pattern','stress_response','relational_diff','strengths','weaknesses','manifest','skilled_abilities','workflow','routine','interests','mask_presentation'])
const levels=[null,intro,short,detailed]
export const dossierFields=(values,depth)=>depth===4?values:Object.fromEntries(Object.entries(values).filter(([k])=>levels[depth].has(k)))

// Count only a direct mention in a visible, related person's background or
// a visible scene/event they took part in. A same-name ambiguity grants nothing.
function mentions(state,blocks,roster){
 const rows=Object.values(blocks).flat()
 const people=roster.byIdentity
 const candidates=new Map(),byName=new Map(),events=new Set()
 const counts=new Map()
 for(const p of roster.people.values()){
  if(!p.dossier){byName.set(p.name,null);continue}
  if(p.depth===1)candidates.set(p.dossier,p)
  const other=byName.get(p.name)
  if(!byName.has(p.name)||other?.dossier===p.dossier)byName.set(p.name,p)
  else byName.set(p.name,null)
 }
 if(!candidates.size)return
 const listed=new Map()
 for(const {table_id:t,values:v} of rows){
  if(t!=='T_DYN_EVENT_PARTICIPANTS'||!v.event_ref)continue
  const p=people.get(v.entity_ref)
  if(p?.depth>=3&&appeared(v.role))events.add(v.event_ref)
  if(v.role==='mentioned_only'&&candidates.has(p?.dossier)){
   if(!listed.has(v.event_ref))listed.set(v.event_ref,new Set())
   listed.get(v.event_ref).add(p.dossier)
  }
 }
 const trie=new Map()
 for(const [word,p] of byName){
  if(typeof word!=='string'||!word.trim())continue
  let node=trie
  for(const char of word){if(!node.has(char))node.set(char,new Map());node=node.get(char)}
  node.person=p
 }
 function add(p){
  if(!p||!candidates.has(p.dossier))return
  const n=(counts.get(p.dossier)||0)+1
  counts.set(p.dossier,n)
  if(n>5){p.depth=2;candidates.delete(p.dossier)}
 }
 function scan(text,listed){
  if(typeof text!=='string'||!candidates.size)return
  const chars=Array.from(text)
  for(let i=0;i<chars.length&&candidates.size;i++){
   let node=trie,p=null,end=i
   for(let j=i;j<chars.length&&(node=node.get(chars[j]));j++)if(Object.hasOwn(node,'person')){p=node.person;end=j}
   if(p){add(p);listed?.delete(p.dossier)}
   i=end
  }
 }
 for(const b of rows){
  const {table_id:t,record_id:id,values:v}=b
  if(t===D){
   const p=people.get(id)
   if(p?.depth>=3){
    const background=dossierFields(v,p.depth)
    for(const k of ['manifest','cultural_background','social_identity_duty','public_identity','scene_personality_desc','desire_double_helix','core_contradiction','choice_cost','value_priorities','judgment_method','strengths','weaknesses','negotiation_conditions','change_conditions','livelihood','routine','interests','long_term_goals','short_term_plans','relational_diff','current_stage_anchor','mask_gap','story_function','life_arc'])scan(background[k])
   }
  }else if(t==='T_DYN_EVENTS'&&events.has(id)&&!['L2','L3'].includes(state.tables[t][id]?.values?.lock_level)){
   const refs=listed.get(id)
   scan(v.full_process||v.spine_digest||v.title,refs)
   for(const ref of refs||[])add(candidates.get(ref))
  }else if((t==='T_CHAR_RELATION_ORIGINS'||t==='T_DYN_RELATIONS_PACTS')&&people.get(v.subject_ref)?.depth>=3){
   const refs=new Set([people.get(v.target_ref)?.dossier])
   for(const k of ['formation_process','interaction_pattern','relation_explanation','shared_event_chain','unresolved_tension'])scan(v[k],refs)
   for(const ref of refs)add(candidates.get(ref))
  }
 }
}
export function rankDossiers(state,scope,roster,blocks){
 const people=[...roster.people.values()],lookup=new Map()
 for(const p of people){if(p.dossier)lookup.set(p.dossier,p);lookup.set(p.id,p)}
 roster.byIdentity=lookup
 const targets=new Set()
 for(const p of people){
  const watched=roster.watchlist.has(p.id)||roster.watchlist.has(p.dossier)
  p.depth=p.level==='主控'||watched?4:p.level==='离场索引'?1:3
 }
 function target(p){
  if(!p||!p.dossier||p.depth===4||targets.size>=3)return
  targets.add(p.dossier);p.depth=4
 }
 target(lookup.get(roster.target))
 for(const id of roster.focusOrder)target(lookup.get(id))
 for(const p of people)if(p.level==='在场焦点')target(p)
 mentions(state,blocks,roster)
 roster.targetCount=targets.size
 roster.depthByDossier=new Map()
 for(const p of people)if(p.dossier)roster.depthByDossier.set(p.dossier,Math.max(roster.depthByDossier.get(p.dossier)||0,p.depth))
 for(const p of people)if(p.dossier)p.depth=roster.depthByDossier.get(p.dossier)
}
export function* holdingOwners(state,context,b,field){
 const {table_id:t,record_id:id,values:v}=b
 for(const ref of [v[field]].flat()){
  if(!ref)continue
  const list='M_LIST_VALUES',c=state.tables[list]?.[ref]
  const f=state.schema[list]?.fields.find(x=>x.key==='target_row_uuid')
  if(c&&(!f||c.values.owner_table!==t||c.values.owner_row_uuid!==id||c.values.owner_field!==field||
      c.values.item_type!=='reference'||c.values.target_table!=='T_SYS_ENTITIES'||c.states.target_row_uuid!=='known'||
      !matrixRecordVisible(state,list,ref,context)||!matrixFieldVisible(f,c,context,list,state,ref)))continue
  yield c?c.values.target_row_uuid:ref
 }
}
export function projectDossiers(state,context,roster,projected,game,references){
 const all=Object.values(projected).flat()
 const select=projector(state,context,roster,all)
 const defs=new Map(all.filter(b=>b.table_id==='T_TYPE_ATTRIBUTES').map(b=>[b.record_id,b]))
 const codes=new Map(references.map(r=>[r.tableId+'#'+r.recordId,r.formCode]))
 const labels=['','等级与经验','属性','资源槽']
 const link=(id,slot,group,b)=>{
  const p=roster.byIdentity.get(id)
  const code=codes.get(b.table_id+'#'+b.record_id)
  if(!context.dossierLinks||!p||p.depth<3||!roster.defined.has(p.dossier)||!code)return
  context.dossierLinks.push([roster.code(p.dossier),slot,group,code])
 }
 const rules=readingRules()
 if(context.dossierLinks&&all.some(b=>b.table_id==='T_DYN_EVENT_PARTICIPANTS')){
  const latest=new Map(),shared=new Set(),entries=[]
  const order=new Map((state.runtime.turn_order||[]).map((k,i)=>[k,i]))
  for(const [slot,rows] of Object.entries(projected))for(const b of rows){
   if(b.table_id!=='T_DYN_EVENT_PARTICIPANTS')continue
   const {role,event_ref:event,entity_ref:who}=b.values
   if(!appeared(role))continue
   const actor=roster.byIdentity.get(who)
   if(!actor?.dossier||actor.depth<3)continue
   const rank=order.get(state.tables.T_DYN_EVENTS?.[event]?.metadata?.archive_source?.source_key)
   if(rank==null)continue
   if(actor.level==='主控')shared.add(event)
   latest.set(actor.dossier,Math.max(latest.get(actor.dossier)??-1,rank))
   entries.push({actor,slot,b,event,rank})
  }
  for(const {actor,slot,b,event,rank} of entries){
   const recent=rank===latest.get(actor.dossier),common=actor.level!=='主控'&&shared.has(event)
   if(recent||common)link(actor.id,slot,recent?common?'上次出场与共同经历':'上次出场':'关系与共同经历',b)
  }
 }
 const has=t=>all.some(b=>b.table_id===t)
 const present=has(D)
 if(present||game?.map)rules.use('space')
 if(has('T_CHAR_SKILLS')||has('T_DYN_HOLDINGS_INVENTORY'))rules.use('assets')
 if(has('T_DYN_CURRENCY_BALANCES'))rules.use('money')
 if(has('T_DYN_TASKS'))rules.use('tasks')
 if(has('T_DYN_RELATIONS_PACTS'))rules.use('relations')
 if(has('T_CHAR_MEASURES')||has('T_DYN_ENTITY_GAUGES'))rules.use('measure','slots','growth')
 for(const [slot,rows] of Object.entries(projected))projected[slot]=rows.map(b=>{
  const {table_id:t,record_id:id,values:v}=b
  if(t==='T_CHAR_MEASURES'||t==='T_DYN_ENTITY_GAUGES'){
   if(!select(b))return null
   const def=defs.get(v.axis_ref),owner=b.group||v.entity_id
   const axis=def?joinAxis(state,context,def):t==='T_DYN_ENTITY_GAUGES'?joinAxis(state,context,b):null
   const label=def?.values.axis_label||v.name
   const i=measureGroup(axis,label)
   link(owner,slot,labels[i],b)
   const p=roster.byIdentity.get(owner)
   if(!label||!p?.dossier||!roster.defined.has(p.dossier))return b
   const scale=scaleNotes(def?.values,v)
   rules.note(['','growth','measure','slots'][i],label,null,roster.code(p.dossier),scale)
   if(!scale||t!=='T_CHAR_MEASURES')return b
   const {threshold,release_threshold,...values}=v
   return {...b,values}
  }
  if(t==='T_CHAR_SKILLS')link(b.group,slot,'技能',b)
  if(t==='T_DYN_TASKS')link(b.group||v.responsible_ref,slot,v.category==='日常'?'待办与日常':'待办',b)
  if(t==='T_DYN_CURRENCY_BALANCES')link(v.owner_ref,slot,'背包与持有',b)
  if(t==='T_DYN_RELATIONS_PACTS'||t==='T_CHAR_RELATION_ORIGINS')link(v.subject_ref,slot,'关系与共同经历',b)
  if(t==='T_DYN_HOLDINGS_INVENTORY')for(const field of ['holder_ref','owner_ref']){
   for(const owner of holdingOwners(state,context,b,field))link(owner,slot,field==='holder_ref'&&v.storage_tier==='TIER_1_EQUIPPED'?'装备':'背包与持有',b)
  }
  if(t!==D)return b
  const row=select(b),depth=roster.depthByDossier.get(b.record_id)
  const code=roster.code(b.record_id)
  for(const [group,label,meaning,scale] of row.definitions||[])rules.note(group,label,meaning,code,scale)
  const look=appearanceLine(game?.looks?.get(b.record_id),row.values)
  if(look)row.extraLines=[...(row.extraLines||[]),look]
  if(game?.owner===b.record_id&&game.lines.length){
   row.extraLines=[...(row.extraLines||[]),...game.lines]
   rules.use('growth','measure','slots','assets','money','tasks')
  }
  return {...row,depth}
 }).filter(Boolean)
 return present||game?.map?rules.preface(game?.rule):''
}

// Keep the independent preset switches. Only combine channels which the
// current preset would actually send. Raw history and reply forms stay intact.
const key=s=>'tisya_material_'+s
const channels=[['player_archive','PlayerArchive'],['character_archives','CharacterDossier'],['present_entities','PresentCast'],['cast_registry','CastRegistry']]
const linkOrder=['等级与经验','属性','资源槽','装备','技能','背包与持有','上次出场','上次出场与共同经历','待办','待办与日常','关系与共同经历']
function activeLinks(slots,enabled,links){
 const found=new Map(),result=new Map()
 for(const [actor,slot,group,code] of links){
  if(!found.has(slot))found.set(slot,new Set(enabled(slot)?Array.from((slots[slot]||'').matchAll(/^【([A-Za-z]+\d+)】/gm),m=>m[1]):[]))
  if(!found.get(slot).has(code))continue
  if(!result.has(actor))result.set(actor,new Map())
  const index=result.get(actor)
  if(!index.has(group))index.set(group,new Set())
  index.get(group).add('@'+code)
 }
 return result
}
export function combineDossiers(slots,enabled,links=[]){
 const attached=activeLinks(slots,enabled,links)
 const indexed=(heading,code)=>{
  const map=attached.get(code)
  if(!map)return heading
  attached.delete(code)
  const lines=[heading]
  for(const group of linkOrder){
   const refs=map.get(group)
   if(!refs)continue
   if(group==='背包与持有')for(const r of map.get('装备')||[])refs.delete(r)
   if(refs.size)lines.push(group+'　'+[...refs].join('、'))
  }
  return lines.join('\n')
 }
 const texts=[],keys=[]
 let player=''
 for(const [k,tag] of channels){
  const id=key(k),v=slots[id]
  if(!v||!enabled(id)||!v.startsWith('<'+tag+'>\n')||!v.endsWith('\n</'+tag+'>'))continue
  const body=v.slice(tag.length+3,-tag.length-4)
  if(!/^【Ch\d+】.*（(?:完整|详细|简略|简介)版）/m.test(body))continue
  if(k==='player_archive')player=body.match(/^【(Ch\d+)】/)?.[1]||''
  keys.push(id);texts.push(body.replace(/^【(Ch\d+)】.*（(?:完整|详细|简略|简介)版）$/gm,indexed))
 }
 if(!texts.length)return
 for(const k of keys)slots[k]=''
 const target=keys.includes(key('character_archives'))?key('character_archives'):keys[0]
 if(player)slots[key('player_archive')]=xmlSection('PlayerArchive','主控绑定：@'+player)
 slots[target]=[slots[target],xmlSection('CharacterDossier',texts.join('\n\n'),{escaped:true})].filter(Boolean).join('\n')
}

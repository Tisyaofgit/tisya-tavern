import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs'
import {characterCoordinates,createTagRegistry,preferenceExtensionPacks} from './tag-system.mjs'
import {PERSONA_PATHS} from './codex-character-view.mjs'
import {meanings,scaleNotes} from './reading-rules.mjs'
const D='T_CHAR_DOSSIER',E='T_SYS_ENTITIES',T='T_TYPE_ATTRIBUTES'
export const tiers=['沿用','基础','行动','完整']
export const channels={tags:'人物标签',poles:'四极坐标',instincts:'五能',emotions:'七情',desires:'六欲',measures:'属性与资源',skills:'技能'}
export const objectTypes={[D]:'人物',[E]:'其他实体',T_STATIC_ORGANIZATIONS:'势力与组织',T_STATIC_ITEMS_SKILLS:'物品与技能',T_STATIC_PLACES:'地点',T_TYPE_ARCHETYPES:'种族与物种',T_STATIC_FACILITIES:'设施'}
const set=s=>new Set(s.split(' '))
export const core=set('name aliases gender gender_identity forms_of_address pronouns species_archetype_ref life_stage age_raw public_identity social_identity_duty body_build height weight facial_features hair_color hairstyle skin_tone skin_texture eye_color gaze_features habitual_bearing habitual_attire body_scent body_temperature touch_impression presence_impression core_personality_tags scene_personality_desc diction voice voice_pitch vocal_manner sentence_length sentence_structure speech_rate pause_pattern humor silence_conditions signature_quote current_form')
export const action=set('organization_ref authority_limits desire_double_helix core_contradiction choice_cost value_priorities judgment_method emotion_pattern stress_response strengths weaknesses refusal_boundaries negotiation_conditions change_conditions livelihood routine interests long_term_goals short_term_plans relational_diff banned_cliches skilled_abilities untrained_deficits workflow manifest shared_ability_costs shared_ability_limits current_stage_anchor')
const basicOther=set('name instance_name full_name kind aliases description category org_type duty purpose type_ref parent_type_ref core_ecology_summary quality_rank unidentified_sensory_desc shape material parent_place_ref macro_region spatial_scale visual_atmosphere background_sound smell base_function')
const actionOther=set('place_ref location_ref parent_container_ref capacity capacity_unit access_condition appearance_condition leader_ref structure power_source enforcement_capacity controlled_resources headquarters_ref activity_scope doctrine baseline_player_attitude sensory_structure nutrition_maintenance adaptation_weakness territory_habits rhythm_trigger rhythm_duration rhythm_relief usage rule_effect usage_conditions consumption cooldown duration side_effect usage_cost base_value value_currency_ref narrative_manifest identified_full_desc effective_range openness sound_insulation sight_blocking light temperature humidity access_conditions curfew_rules resource_pool_ref maintenance_funds maintenance_period staff_slots')
const json=v=>{try{return typeof v==='string'?JSON.parse(v):v}catch{return null}}
const known=(row,key)=>['known','derived'].includes(row?.states?.[key])

function settings(v){
 const tier=[1,2,3].includes(v?.tier)?v.tier:0
 return {tier,...Object.fromEntries(Object.keys(channels).map(k=>[k,!!tier&&v?.[k]===true]))}
}
export function listing(state){
 const scope={...state.runtime?.scope,audience:'reader'},meta=matrixRecordIndex(state),out=[]
 const people=new Set(Object.keys(state.tables[D]||{}))
 for(const [t,kind] of Object.entries(objectTypes))for(const [id,r] of Object.entries(state.tables[t]||{})){
  if(!matrixRecordVisible(state,t,id,scope,meta))continue
  const get=k=>{const f=state.schema[t]?.fields.find(x=>x.key===k)
   if(f&&known(r,k)&&matrixFieldVisible(f,r,scope,t,state,id))return r.values[k]}
  const name=get('name')||get('instance_name'),type=get('kind')
  if(!name||t===E&&(people.has(id)||!type||/^(character|person|npc|player|人物|角色|主控|未分类|unknown)$/i.test(type)))continue
  out.push({t,id,kind:t===E?type:kind,name})
 }
 return out
}
const trim=(values,level,b,a)=>Object.fromEntries(Object.entries(values).filter(([k])=>level===3||b.has(k)||level===2&&a.has(k)))
// These machine keys are for joining and classifying already visible rows only.
// Their raw values must never be included in the preview or sent to a model.
export function joinAxis(state,scope,b){
 const {table_id:t,record_id:id}=b
 const k=t===T?'axis_key':'field_key'
 const row=state.tables[t]?.[id],f=state.schema[t]?.fields.find(x=>x.key===k)
 if(!f||!known(row,k)||!matrixFieldVisible(f,row,scope,t,state,id))return
 const v=row.values[k]
 return typeof v==='string'?v:undefined
}
export function measureGroup(axis,label){
 const keys=[axis,label]
 if(keys.some(k=>/^(level|rank|xp|experience|等级|经验)(\.|$)/i.test(k)))return 1
 return keys.some(k=>/^(resource\.|体力|理智|精力|生命|饥饿|干渴|困倦|体温|寒冷负荷)/.test(k))?3:2
}
export function projector(state,scope,roster,entries,override=null){
 const complete=settings({tier:3,...Object.fromEntries(Object.keys(channels).map(k=>[k,true]))})
 const cache=new Map(),axes=new Map(),formal=new Map(),limits=new Map()
 const lookup=(t,id)=>{
  const key=t+'#'+id
  if(!cache.has(key))cache.set(key,override?.t===t&&override.id===id?settings(override.setting):complete)
  return cache.get(key)
 }
 let registry
 const rich=new Set([...roster.people.values()].filter(p=>p.depth!=null?p.depth===4:['主控','在场焦点'].includes(p.level)).map(p=>p.dossier))
 const dossier=new Map([...roster.people.values()].map(p=>[p.id,p.dossier]))
 for(const b of entries)if(b.table_id===T){axes.set(b.record_id,joinAxis(state,scope,b));limits.set(b.record_id,b.values)}
 for(const b of entries)if(b.table_id==='T_CHAR_MEASURES'){
  const axis=axes.get(b.values.axis_ref)
  if(axis?.startsWith('persona.'))formal.set((dossier.get(b.group)||b.group)+'#'+axis.slice(8),{...limits.get(b.values.axis_ref),...b.values})
 }
 function extras(b,p){
  const id=b.record_id,v=b.values,out=[],definitions=[]
  if(p.tags||p.poles){
   if(!registry)try{registry=createTagRegistry(preferenceExtensionPacks(state))}catch{registry=createTagRegistry()}
   const ids=json(v.character_tag_ids)
   if(p.tags&&Array.isArray(ids)){
    const labels=[...new Set(ids.filter(k=>!registry.space.isDerived(k)).map(k=>registry.tags.get(registry.space.resolveTag(k))?.label).filter(Boolean))]
    if(labels.length){definitions.push(['tags']);out.push('人物标签：'+labels.join('，'))}
   }
   if(p.poles){
    const coords=characterCoordinates({values:v},{space:registry.space}),poles=new Set([...registry.poles.values()].map(x=>x.label))
    const values=Object.entries(coords).filter(([k,n])=>poles.has(k)&&Number.isFinite(n)).map(([k,n])=>{
     const pole=[...registry.poles.values()].find(x=>x.label===k)
     definitions.push(['poles',k,pole?.semantics])
     return k+' '+n
    })
    if(values.length)out.push('四极坐标：'+values.join('，'))
   }
  }
  const r=state.tables[D][id],f=state.schema[D].fields.find(x=>x.key==='persona_dynamics')
  const live=f&&known(r,f.key)&&matrixFieldVisible(f,r,scope,D,state,id)?json(r.values.persona_dynamics)?.values:null
  for(const group of ['instincts','emotions','desires'])if(p[group]){
   const list=[]
   for(const path of PERSONA_PATHS){
    const [g,name,side]=path.split('.')
    if(g!==group)continue
    const token=id+'#'+path,registered=formal.get(token),n=registered?registered.value:live?.[path]
    const maximum=registered?.upper_limit??registered?.maximum??100
    if(Number.isFinite(n)&&Number.isFinite(maximum)&&n>=(registered?.minimum??0)&&n<=maximum){
     const meaning=side?meanings[name]?.[side==='light'?0:1]:meanings[name]
     const label=name+(side?side==='light'?'·光':'·影':'')
     definitions.push([group,label,meaning,scaleNotes(registered,registered)])
     list.push(label+' '+n+'/'+maximum)
    }
   }
   if(list.length)out.push(channels[group]+'：'+list.join('，'))
  }
  return {extraLines:out,definitions}
 }
 return b=>{
  const {table_id:t,record_id:id,values:v}=b
  if(Object.hasOwn(objectTypes,t)){
   const p=lookup(t,id)
   if(!p.tier)return b
   if(t!==D)return {...b,values:trim(v,p.tier,basicOther,actionOther)}
   const values=trim(v,p.tier,core,action)
   for(const k of ['character_tag_ids','persona_coordinates_json','coordinate_growth_json'])delete values[k]
   return {...b,values,...(rich.has(id)?extras(b,p):{extraLines:[]})}
  }
  if(t==='T_DYN_ENTITY_GAUGES'){
   const owner=dossier.get(v.entity_id)
   if(owner){
    const setting=lookup(D,owner)
    if(setting.tier&&!setting.measures)return null
   }
  }
  if(!t.startsWith('T_CHAR_')||!b.group)return b
  const p=lookup(D,dossier.get(b.group)||b.group)
  if(!p.tier)return b
  if(t==='T_CHAR_MEASURES'){
   const axis=axes.get(v.axis_ref)
   if(axis?.startsWith('persona.')&&['instincts','emotions','desires'].includes(axis.split('.')[1]))return null
   return p.measures?b:null
  }
  if(t==='T_CHAR_SKILLS')return p.skills?b:null
  return p.tier===3||p.tier===2&&['T_CHAR_HABITS','T_CHAR_PHYSIOLOGY','T_CHAR_TYPE_BINDINGS'].includes(t)?b:null
 }
}

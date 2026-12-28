import {digest} from './common.mjs'
import {normalizeIdentityName} from './object-identity.mjs'
import {projectMatrixAtlasRecord} from '../tables/matrix-atlas.js'
import {matrixRecordIndex,matrixRecordVisible,matrixFieldVisible} from './prompt-boundary.mjs'

// A selector needs labels only. Read a single public profile on a separate
// click. Keep the live identity service's editable (author) rows out of the iframe.
const table='T_CHAR_DOSSIER'
const basics=['name','gender','life_stage','age_raw','public_identity','body_build','facial_features',
 'hair_color','hairstyle','skin_tone','eye_color','habitual_attire','presence_impression','habitual_bearing']
export function workshopActors(state,id=null){
 const scope={...state.runtime?.scope,audience:'reader'},index=matrixRecordIndex(state)
 const source=state.tables?.[table]||{},fields=new Map((state.schema?.[table]?.fields||[]).map(f=>[f.key,f]))
 const labels=[]
 for(const key of id===null?Object.keys(source):[id]){
  if(!Object.hasOwn(source,key)||!matrixRecordVisible(state,table,key,scope,index))continue
  const row=source[key],values={}
  for(const k of id===null?['name','public_identity']:basics){
   const f=fields.get(k),v=row.values?.[k]
   if(!f||f.ref||!['known','derived'].includes(row.states?.[k])||!matrixFieldVisible(f,row,scope,table,state,key))continue
   if(typeof v==='string'&&v.trim()&&v.length<=(k==='name'?24:400))values[k]=v.trim()
  }
  if(!values.name)continue
  if(id!==null)return values
  labels.push({id:key,name:values.name,identity:values.public_identity||''})
 }
 if(id!==null)throw Object.assign(Error('人物资料已变化，请重选。'),{code:'ACTOR_DATA'})
 return labels
}

// P02 uses a reader's current Matrix projection, never the editable author
// view. A label is searchable but cannot be passed back as a record address.
const entity='T_SYS_ENTITIES',asset='T_STATIC_ITEMS_SKILLS',inventory='T_DYN_HOLDINGS_INVENTORY'
const place='T_STATIC_PLACES',org='T_STATIC_ORGANIZATIONS',facility='T_STATIC_FACILITIES'
const event='T_DYN_EVENTS',task='T_DYN_TASKS'
const families=new Map([['O01',[entity]],['O02',[org]],['O03',[place,facility]],
 ['O04',[inventory,asset]],['O05',[task,event]],['O06',[entity]]])
const category={[entity]:'实例',[org]:'组织',[place]:'地点',[facility]:'设施类型',
 [inventory]:'持有记录',[asset]:'物品或技能定义',[task]:'任务',[event]:'事件'}
const labelTables=new Set([entity,table,org,place,asset,facility])
const clean=x=>typeof x==='string'&&x.trim()&&!['?','!','—','∅'].includes(x.trim())?x.trim():''
const known=(r,key)=>['known','derived'].includes(r?.states?.[key])?r.values[key]:undefined
export function workshopObjectSources(snapshot,module,term='',pick=null){
 const {state}=snapshot,tables=families.get(module)
 if(!tables||typeof term!=='string')throw Error('GENESIS_PART')
 const scope={...state.runtime?.scope,audience:'reader'},meta=matrixRecordIndex(state)
 const context=[snapshot.contextKey??'',snapshot.revision??null,scope.world_ref??'',scope.session_ref??'',scope.branch_ref??'',module]
 const rows=(t,id)=>typeof id==='string'&&Object.hasOwn(state.tables[t]||{},id)?state.tables[t][id]:null
 // No long-lived cache. Only project records of the requested type and their direct links.
 const cache=new Map()
 function visible(t,id){
  const r=rows(t,id)
  if(!r||['L2','L3'].includes(r.values.lock_level))return null
  const key=t+'#'+id
  if(!cache.has(key))cache.set(key,projectMatrixAtlasRecord(snapshot,scope,meta,t,id)?.[1].keys??null)
  return cache.get(key)
 }
 function label(t,id){
  if(!labelTables.has(t))return ''
  const v=visible(t,id)
  const name=clean(v?.instance_name)||clean(v?.name)
  if(name||t!==entity)return name
  const link=origin(id,v)
  return link&&link[0]!==entity?label(...link):''
 }
 function child(t,id,k,ct,cid){
  const r=rows(ct,cid)
  if(known(r,'owner_table')!==t||known(r,'owner_row_uuid')!==id||known(r,'owner_field')!==k)return null
  return visible(ct,cid)
 }
 function list(t,id,v,k){
  const entries=[]
  for(const cid of [v[k]].flat()){
   const a=child(t,id,k,'M_LIST_VALUES',cid),r=rows('M_LIST_VALUES',cid)
   if(!a||!['known','AUTO',undefined].includes(known(r,'value_state')))continue
   const type=known(r,'item_type')
   const text=type==='reference'?label(known(r,'target_table'),known(r,'target_row_uuid')):type==='text'?clean(a.text_value):''
   if(text)entries.push(text)
  }
  return entries.join('、')
 }
 function origin(id,v){
  const ref=v?.origin_record_ref,a=child(entity,id,'origin_record_ref','M_FIELD_REFERENCES',ref)
  if(!a||a.resolution_status!=='resolved'||a.reference_kind!=='record')return null
  const r=rows('M_FIELD_REFERENCES',ref)
  return [known(r,'target_table'),known(r,'target_row_uuid')]
 }
 // Two active statements about one instance cannot settle a dispute. Do
 // not expose another branch's existence by counting its rows here.
 const claims=new Set(),disputed=new Set()
 if(module==='O04')for(const [id,r] of Object.entries(state.tables[inventory]||{})){
  const ref=known(r,'item_instance_ref')
  if(!ref||r.values.holding_end)continue
  if(!matrixRecordVisible(state,inventory,id,scope,meta)||['L2','L3'].includes(r.values.lock_level))continue
  if(claims.has(ref))disputed.add(ref)
  claims.add(ref)
 }
 const termKey=normalizeIdentityName(term.slice(0,120)),found=[],seen=new Map()
 let more=false
 for(const t of tables)for(const id of Object.keys(state.tables[t]||{})){
  const r=rows(t,id)
  if(t===inventory&&r.values.holding_end)continue
  const v=visible(t,id)
  if(!v)continue
  const values=[],add=(title,value)=>{if(clean(value))values.push([title,clean(value)])}
  let name=clean(v.instance_name)||clean(v.name)||clean(v.title),aliases='',qualifier=''
  if(t===inventory){
   const instance=visible(entity,v.item_instance_ref),source=origin(v.item_instance_ref,instance)
   // A hidden, broken or contradictory reference is not evidence of ownership.
   if(r.values.item_instance_ref&&!instance||r.values.item_ref&&!visible(asset,v.item_ref))continue
   if(rows(entity,v.item_instance_ref)?.values.origin_record_ref&&!source)continue
   if(source&&v.item_ref&&(source[0]!==asset||source[1]!==v.item_ref))continue
   const item=label(asset,v.item_ref),copy=label(entity,v.item_instance_ref)
   name=name||copy||item
   qualifier=label(place,v.location_ref)
   add('定义',item);add('实例',copy)
   if(disputed.has(v.item_instance_ref)){
    qualifier='多条在用记录'
    add('待核','同一实例有多条未结束的持有记录，先核对流转，暂不列出归属和位置。')
   }else{
    add('所有者',list(t,id,v,'owner_ref'));add('实际保管',list(t,id,v,'holder_ref'))
    add('存放地点',qualifier);add('直接容器',label(entity,v.container_ref))
   }
  }else{
   if(t===entity){
    const link=origin(id,v)
    name=name||label(t,id)
    if(link)add('原点档案',label(...link))
    qualifier=label(place,v.place_ref)
    add('所在地点',qualifier);add('所在容器',label(entity,v.parent_container_ref))
    if(v.instance_name)add('通称',v.name)
   }
   if(t===org){
    qualifier=clean(v.full_name)||label(place,v.headquarters_ref)
    add('全称',v.full_name);add('负责人',label(entity,v.leader_ref))
    add('职责',v.duty);add('权力来源',v.power_source)
   }
   if(t===place){qualifier=label(place,v.parent_place_ref);add('上级地点',qualifier);add('开放属性',v.openness)}
   if(t===facility)add('基本用途',v.base_function)
   if(t===task){
    qualifier=label(entity,v.responsible_ref)
    add('发布者',label(entity,v.publisher_ref));add('负责者',qualifier);add('任务状态',v.status)
   }
   if(t===event){qualifier=label(place,v.location_ref);add('发生地点',qualifier);add('时间原文',v.time_original_text)}
   if(t===asset){
    add('类别',v.category);add('用途',v.usage);add('绑定对象',label(entity,v.bound_owner_ref))
    if(typeof v.tradeable==='boolean')add('定义允许交易',v.tradeable?'是':'否')
   }
   const k=t===entity?'access_condition':t===place?'access_conditions':t===asset?'usage_conditions':null
   if(k)for(const cid of [v[k]].flat())add('条件原文',child(t,id,k,'M_CONDITIONS',cid)?.narrative)
   aliases=t===entity?[clean(v.aliases),list(t,id,v,'instance_aliases')].filter(Boolean).join('、'):list(t,id,v,'aliases')
   add('别称',aliases)
  }
  if(!name)continue
  const title=[category[t],name,qualifier===name?'':qualifier].filter(Boolean).join(' · ')
  if(termKey&&![title,aliases,...values.map(x=>x[1])].some(x=>normalizeIdentityName(x).includes(termKey)))continue
  if(found.length===40){more=true;break}
  const token=digest([...context,t,id,title,values])
  const key=normalizeIdentityName(name)
  seen.set(key,(seen.get(key)||0)+1)
  found.push({key,title,token,values})
 }
 const choices=found.map(({key,title,token})=>({title,token,same:seen.get(key)>1}))
 const match=pick&&found.find(x=>x.token===pick)
 return {choices,more,stale:pick!==null&&!match,detail:match?{title:match.title,values:match.values}:null}
}

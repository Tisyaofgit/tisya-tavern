// A request-scoped reader. Only options() walks the available sheets. A send
// resolves stable role references and reads individual cells of one snapshot.
import {typeRegistry} from './object-registry.mjs'
import {recordSubjects,singleSubject,subjectProjection} from './record-subjects.mjs'
import {readerAccess,readerAuxiliary,readerFieldAllowed,readerTableAllowed,readerTitleKeys} from './archive-reader.mjs'
import {matrixFieldVisible,matrixRecordVisible,materialFieldAllowed,modelTableAllowed} from './prompt-boundary.mjs'
import {currentSceneId,materialKnown,narrativeRoster} from './narrative-material.mjs'
import {narrativeFieldValue,narrativeValue} from './narrative-values.mjs'
import {offstageMaterialFields} from './offstage-life.mjs'
import {WORLDLINE_TABLE,WORLDLINE_RECORD} from './worldline-config.mjs'

const dossier='T_CHAR_DOSSIER',entity='T_SYS_ENTITIES'
const list='M_LIST_VALUES',quantity='M_QUANTITIES',time='M_WORLD_TIME',unit='M_UNITS',link='M_FIELD_REFERENCES'
const blocked=new Set(['T_CORE_ADAPTATION','T_CORE_WORLD_MAPPINGS','T_DYN_EVENT_LINKS','T_DYN_EVENT_PARTICIPANTS'])
const hidden=new Set(['origin_record_ref','persona_dynamics','thought_authorization','raw_text_status'])
const clue='T_DYN_CLUES'
const empty=Object.freeze([])
const own=(object,key)=>object!=null&&Object.hasOwn(object,key)
const declared=(row,key)=>own(row.values,key)||own(row.states,key)
const name=x=>typeof x==='string'&&!!x.trim()&&!['?','!','—','∅'].includes(x.trim())
const primitive=x=>typeof x==='boolean'||Number.isFinite(x)||name(x)
const cellText=(state,display)=>name(display)?Object.freeze({state,value:display,display}):null
const stateOf=(state,child)=>state==='derived'||child==='derived'?'derived':'known'

export function createRecordSource(snapshot,settings={}){
 const supplied=settings.access
 const access=supplied?.source===snapshot?.state&&supplied?.scope?.audience==='reader'?supplied:readerAccess(snapshot)
 const {source,schema,meta,filter}=access,scope={...access.scope}
 const tables=source.tables??{},specs=new Map(),cache=new Map()
 // A character-scoped generation can only see a subset of a reader's data.
 const audience=source.runtime?.scope?.audience
 if(scope.subject_ref&&audience&&!['author','reader','player'].includes(audience))scope.audience=audience
 function allowedTable(table){
  return name(table)&&own(schema,table)&&!blocked.has(table)&&readerTableAllowed(table,schema[table])&&
   modelTableAllowed(table,schema[table])
 }
 function spec(table,key){
  if(!specs.has(table))specs.set(table,new Map(schema[table].fields.map(field=>[field.key,field])))
  return specs.get(table).get(key)
 }
 // Internal pointers are permitted for ownership/identity checks only. They
 // are never themselves offered as a macro, value or fallback display name.
 function readable(entry,key,pointer=false){
  if(!entry)return false
  const {table,id,row,mask}=entry,field=spec(table,key)
  if(!field||!own(row.values,key)||!materialKnown(row,key)||mask&&!mask.has(key))return false
  if(!matrixFieldVisible(field,row,scope,table,source,id))return false
  if(pointer)return true
  if(field.classification==='derived_projection'&&key!=='remaining'&&
   (table===entity?key!=='name':row.states[key]==='derived'))return false
  if(!materialFieldAllowed(field,schema[table])||!readerFieldAllowed(key,field.ref)||hidden.has(key))return false
  if(table===clue)return key==='name'||key==='shown_content'||
   key==='revealed_content'&&['部分揭示','已兑现'].includes(value(entry,'stage',true))
  return true
 }
 function value(entry,key,pointer=false){
  if(!readable(entry,key,pointer))return
  if(!entry.values.has(key)){
   // Entity names are projections. The cached text can predate a rename
   // or a permissions change, even when its old state still says known.
   const raw=entry.table===entity&&key==='name'?
    (entry.origin?value(entry.origin,'name'):value(entry,'instance_name')):entry.row.values[key]
   entry.values.set(key,raw)
  }
  return entry.values.get(key)
 }
 function base(table,id,castOnly=false){
  if(!allowedTable(table)||!name(id)||!own(tables,table)||!own(tables[table],id))return null
  if(!cache.has(table))cache.set(table,new Map())
  const byId=cache.get(table)
  if(byId.has(id))return byId.get(id)
  byId.set(id,null)
  const original=tables[table][id]
  if(!original?.values)return null
  const row=filter(table,id,original)
  if(!row||!matrixRecordVisible(source,table,id,scope,meta))return null
  const mask=offstageMaterialFields(source,table,row)
  if(mask===null)return null
  const entry={table,id,row,mask,values:new Map()}
  if(table===clue&&(value(entry,'visibility',true)!=='全体公开'||
    ![value(entry,'shown_content'),value(entry,'revealed_content')].some(name)))return null
  if(table===dossier&&!readable(entry,'name'))return null
  if(table===entity){
   if(declared(row,'origin_record_ref')){
    const ref=value(entry,'origin_record_ref',true)
    const edge=child(entry,'origin_record_ref',link,ref)
    // Role discovery must not open item/place archives. This is not a
    // denial: a later explicit request can still resolve that origin.
    if(castOnly&&value(edge,'target_table',true)!==dossier){byId.delete(id);return null}
    const origin=target(edge)
    if(!origin||origin.table===entity)return null
    entry.origin=origin
   }else if(own(tables[dossier],id)){
    entry.origin=base(dossier,id)
    if(!entry.origin)return null
   }
  }
  byId.set(id,entry)
  return entry
 }
 function child(parent,key,table,id){
  const entry=base(table,id)
  if(!entry||value(entry,'owner_table',true)!==parent.table||value(entry,'owner_row_uuid',true)!==parent.id||
   value(entry,'owner_field',true)!==key)return null
  if(declared(entry.row,'value_state')&&!['known','derived','AUTO'].includes(value(entry,'value_state',true)))return null
  return entry
 }
 function target(entry){
  if(!entry)return null
  if(declared(entry.row,'resolution_status')&&value(entry,'resolution_status',true)!=='resolved')return null
  const table=value(entry,'target_table',true),id=value(entry,'target_row_uuid',true)
  if(!table||readerAuxiliary(table))return null
  const other=base(table,id)
  if(declared(entry.row,'target_field')&&!['none','unset','not_applicable','cleared'].includes(entry.row.states?.target_field)&&
   !readable(other,value(entry,'target_field',true)))return null
  return other
 }
 function title(entry){
  if(!entry)return ''
  const referenced=entry.origin??entry
  for(const key of readerTitleKeys){
   if(spec(referenced.table,key)?.ref)continue
   const candidate=value(referenced,key)
   if(name(candidate))return candidate
  }
  return ''
 }

 function amount(entry,key,n,state){
  if(!Number.isFinite(n))return null
  const {table}=entry
  const units=[key+'_unit',key.replace(/_(?:value|remaining|current|target)$/,'')+'_unit']
  if(['value','minimum','maximum','range_min','range_max','quantity','reserved_quantity'].includes(key))
   units.push('unit','unit_ref')
  const selector=units.find(k=>spec(table,k)?.ref===unit)
  const suffix=selector?title(base(unit,value(entry,selector))):spec(table,key)?.unit
  return Object.freeze({state,value:n,...(name(suffix)?{unit:suffix}:{})})
 }
 function atom(entry){
  if(!entry)return ''
  const type=value(entry,'item_type',true)
  if(declared(entry.row,'item_type')&&!['reference','text','number','boolean'].includes(type))return ''
  if(type==='reference'||own(entry.row.values,'target_row_uuid'))return title(target(entry))
  const key=type==='number'?'number_value':type==='boolean'?'boolean_value':'text_value'
  const raw=value(entry,key)
  return primitive(raw)?narrativeValue(raw):''
 }
 function reference(entry,key,table,id){
  if(table===list)return atom(child(entry,key,table,id))
  if(table===link)return title(target(child(entry,key,table,id)))
  if(table===time){
   const detail=child(entry,key,table,id)
   const original=value(detail,'original_text')
   if(name(original))return original
   return [['year','年'],['season','季'],['month','月'],['day','日'],['hour','时'],['minute','分']]
    .map(([k,suffix])=>{const x=value(detail,k);return Number.isFinite(x)?x+suffix:''}).join('')
  }
  if(readerAuxiliary(table)&&table!==unit&&table!=='M_CALENDAR_RULES')return ''
  return title(base(table,id))
 }
 function cell(table,recordId,key){
  if(readerAuxiliary(table)||!name(key))return null
  const entry=base(table,recordId),raw=value(entry,key)
  if(raw==null)return null
  const field=spec(table,key),state=entry.row.states[key]
  if(field.ref){
   const ref=field.ref.startsWith('@')?value(entry,field.ref.slice(1),true):field.ref
   if(!name(ref))return null
   if(ref===quantity){
    const detail=child(entry,key,ref,raw)
    if(!detail)return null
    const mode=value(detail,'quantity_mode')
    if(mode==='narrative_only')return cellText(state,value(detail,'narrative'))
    if(declared(detail.row,'quantity_mode')&&mode!=='exact')return null
    return amount(detail,'value',value(detail,'value'),stateOf(state,detail.row.states.value))
   }
   const parts=(Array.isArray(raw)?raw:[raw]).map(id=>reference(entry,key,ref,id)).filter(name)
   return cellText(state,parts.join('、'))
  }
  if(['REF','REF_LIST','CHILD_REF'].includes(field.type))return null
  if(Array.isArray(raw))return field.type==='TEXT_LIST'&&raw.every(primitive)?cellText(state,narrativeValue(raw)):null
  if(!primitive(raw))return null
  if(field.type==='ENUM'){
   const options=field.enum??field.options
   if(Array.isArray(options)&&!options.includes(raw))return null
   return Object.freeze({state,value:raw,display:narrativeFieldValue(table,key,raw)})
  }
  if(['INTEGER','NUMBER'].includes(field.type)&&!Number.isFinite(raw)||field.type==='BOOLEAN'&&typeof raw!=='boolean')return null
  return Number.isFinite(raw)?amount(entry,key,raw,state):Object.freeze({state,value:raw})
 }

 // The shared roster resolves roles before the requested columns are read.
 // Give it only authorized identities, active scene membership and controls.
 // In particular, neither a denied name nor a cached alias may seed a role.
 function rosterView(controls){
  const view={[link]:Object.create(null),[WORLDLINE_TABLE]:controls?{[WORLDLINE_RECORD]:controls}:{}}
  for(const [table,keys] of [[dossier,['name']],[entity,['instance_name','kind','origin_record_ref']],
   ['T_DYN_SCENE_SPACE',[]],['T_DYN_SCENE_PARTICIPANTS',['entity_ref','focus_level','scene_ref']]]){
   const rows=view[table]=Object.create(null)
   for(const id of Object.keys(tables[table]??{})){
    const entry=base(table,id,true)
    if(!entry||entry.origin&&entry.origin.table!==dossier)continue
    const fields=entry.origin?['origin_record_ref']:keys
    const values=Object.fromEntries(fields.map(k=>[k,value(entry,k,k==='origin_record_ref')]))
    rows[id]={values,states:entry.row.states}
    if(values.origin_record_ref&&entry.origin?.table===dossier){
     const ref=base(link,values.origin_record_ref)
     if(ref)view[link][ref.id]=ref.row
    }
   }
  }
  return {schema,tables:view}
 }

 let cast
 function roles(){
  if(cast)return cast
  const raw=tables[WORLDLINE_TABLE]?.[WORLDLINE_RECORD]
  const row=raw&&matrixRecordVisible(source,WORLDLINE_TABLE,WORLDLINE_RECORD,scope,meta)?
   filter(WORLDLINE_TABLE,WORLDLINE_RECORD,raw):null
  const allowed=key=>!raw||!!row&&(!declared(raw,key)||own(row.values,key)&&materialKnown(row,key)&&
   matrixFieldVisible(spec(WORLDLINE_TABLE,key)??{key},row,scope,WORLDLINE_TABLE,source,WORLDLINE_RECORD))
  const controls=row&&{states:row.states,values:Object.fromEntries(
   ['focus_character_refs','interaction_target_ref'].filter(allowed).map(k=>[k,row.values[k]]))}
  const active=settings.roster??narrativeRoster(rosterView(controls),scope,meta)
  const aliases=new Map()
  for(const person of active.people?.values()??[]){
   for(const key of new Set([person.id,person.dossier].filter(name)))
    aliases.set(key,aliases.has(key)?null:person)
  }
  const player=active.player
  const selected=new Set([player?.entityId,player?.dossierId].filter(name))
  cast={active,aliases,selected,allowed}
  return cast
 }
 // A reference can satisfy the requested role only through a declared,
 // visible scalar edge. No lookup by label, guessed ID or inverse join.
 function linked(table,via){
  if(!via||!recordSubjects(via.table,{via:true}).includes(via.subject))return empty
  const ids=resolve(via)
  if(ids.length!==1)return empty
  const parent=base(via.table,ids[0]),field=spec(via.table,via.field)
  if(field?.type!=='REF'||field.ref!==table||!readable(parent,via.field))return empty
  const id=value(parent,via.field)
  return name(id)&&base(table,id)?Object.freeze([id]):empty
 }
 // Only a character's proven live projection and origin are aliases.
 // Two physical instances can share a template without sharing membership.
 function identity(table,id){
  if(readerAuxiliary(table))return null
  const item=base(table,id)
  if(!item)return null
  const anchor=table===entity&&item.origin?.table===dossier?item.origin:item
  return {table:anchor.table,recordId:anchor.id}
 }
 let registry
 // Resolve a single target *before* applying its requirement. A filtered
 // list alone cannot distinguish a visible nonmember from a missing target.
 function membership(macro,onResolved){
  if(!singleSubject(macro?.subject)||!macro.requires)return null
  const targets=direct(macro)
  if(targets.length!==1)return null
  const a=identity(macro.table,targets[0])
  if(!a)return null
  registry??=typeRegistry(source)
  const result=registry.test(a.table,a.recordId,macro.requires)
  if(result!==null)onResolved?.(a)
  return result
 }
 function resolve(macro){
  if(macro?.subject!=='matching'&&!own(macro,'requires'))return direct(macro)
  if(!macro?.requires||!allowedTable(macro.table)||readerAuxiliary(macro.table))return empty
  registry??=typeRegistry(source)
  const {table,requires}=macro
  if(macro.subject==='matching'&&table!==entity){
   const ids=[]
   for(const row of registry.find(requires,table))if(base(table,row.recordId))ids.push(row.recordId)
   return Object.freeze(ids)
  }
  const targets=macro.subject==='matching'?Object.keys(tables[table]??{}):direct(macro)
  const seen=new Set(),items=[]
  for(const id of targets){
   const a=identity(table,id)
   if(!a||!registry.matches(a.table,a.recordId,requires))continue
   const key=JSON.stringify([a.table,a.recordId])
   if(!seen.has(key)){seen.add(key);items.push(id)}
  }
  return Object.freeze(items)
 }
 function direct(macro){
  const {table,subject,recordId}=macro??{}
  if(!allowedTable(table)||readerAuxiliary(table)||!own(tables,table))return empty
  if(subject==='record')return base(table,recordId)?Object.freeze([recordId]):empty
  const via=subject==='linked'?macro.via:subjectProjection(table,subject)
  if(via)return linked(table,via)
  if(subject==='scene'&&table==='T_DYN_SCENE_SPACE'){
   const id=settings.roster?.scene??currentSceneId(source,scope,meta)
   return base(table,id)?Object.freeze([id]):empty
  }
  if(![dossier,entity].includes(table)||!['player','focus','interaction'].includes(subject))return empty
  const {active,aliases,selected,allowed}=roles()
  if(subject!=='player'&&!allowed(subject==='focus'?'focus_character_refs':'interaction_target_ref'))return empty
  const refs=subject==='player'?[active.player?.entityId??active.player?.dossierId]:
   subject==='interaction'?[active.target]:(active.watchlist??[])
  const result=new Set()
  for(const ref of refs){
   const person=aliases.get(ref)
   if(!person)continue
   if(subject==='focus'&&(selected.has(person.id)||selected.has(person.dossier)||person.level==='主控'))continue
   if(subject==='player'&&active.player?.dossierId&&person.dossier!==active.player.dossierId)continue
   const identity=base(entity,person.id)
   if(own(tables[entity],person.id)&&!identity)continue
   if(identity&&person.dossier&&(identity.origin?.table!==dossier||identity.origin.id!==person.dossier))continue
   if(!identity&&person.id!==person.dossier)continue
   const row=table===entity?identity:base(dossier,person.dossier)
   if(row)result.add(row.id)
  }
  return Object.freeze([...result])
 }
 function options(){
  const available=[],links=new Map()
  for(const table of Object.keys(tables)){
   if(!allowedTable(table)||readerAuxiliary(table))continue
   const definition=schema[table],label=definition.label||table
   const records=[],fields=[],used=new Set()
   for(const id of Object.keys(tables[table])){
    const entry=base(table,id)
    if(!entry)continue
    let visible=false
    for(const key of Object.keys(entry.row.values)){
     if(visible&&used.has(key))continue
     if(cell(table,id,key)){used.add(key);visible=true}
    }
    if(visible)records.push(Object.freeze({id,label:title(entry)||label+' · '+(records.length+1)}))
   }
   if(!records.length)continue
   for(const field of definition.fields)if(used.has(field.key)){
    fields.push(Object.freeze({key:field.key,label:field.label||field.key}))
    if(field.type!=='REF'||!name(field.ref)||readerAuxiliary(field.ref)||!allowedTable(field.ref))continue
    if(!links.has(field.ref))links.set(field.ref,[])
    links.get(field.ref).push(Object.freeze({table,field:field.key,label:label+' · '+(field.label||field.key)}))
   }
   available.push({id:table,label,records:Object.freeze(records),fields:Object.freeze(fields)})
  }
  return Object.freeze(available.map(t=>Object.freeze(links.has(t.id)?{...t,links:Object.freeze(links.get(t.id))}:t)))
 }
 return Object.freeze({resolve,cell,options,identity,membership})
}

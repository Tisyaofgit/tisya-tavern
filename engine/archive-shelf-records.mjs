import {readerAccess} from './archive-reader.mjs'
import {createMatrixAtlas} from '../tables/matrix-atlas.js'
import {matrixFieldVisible,matrixRecordVisible,modelFieldAllowed,modelTableAllowed} from './prompt-boundary.mjs'
import {normalizeIdentityName} from './object-identity.mjs'
import {dossierDocument,renderDossier} from './atlas-transfer.mjs'
import {immutableValue} from './common.mjs'

const people='T_CHAR_DOSSIER',entities='T_SYS_ENTITIES',events='T_DYN_EVENTS',summaries='T_DYN_STAGE_SUMMARIES'
const edges=new Set(['T_DYN_EVENT_LINKS','T_DYN_EVENT_PARTICIPANTS'])
const helpers=new Set(['M_LIST_VALUES','M_QUANTITIES','M_WORLD_TIME','M_UNITS','M_FIELD_REFERENCES',
 'M_TIME_RANGES','M_CALENDAR_RULES','M_CONDITIONS','T_SYS_TIME_ANCHORS'])
const privateSheets=new Set(['T_DYN_MESSAGE_CONTENT','T_DYN_EXTENSION_BLOCKS','T_DYN_EXTENSION_ITEMS',
 'T_CHAR_SECRETS','T_DYN_COGNITION','T_PREF_SCOPES','T_SYS_SOURCE_FRAGMENTS'])
const internal=/^(?:row_uuid|true_name(?:_lock)?|archive_links|owner_.*|source_.*|legacy_.*|scope_.*|native_ref|lock_level|current_thought|inner_thought|multi_party_psychology|exact_dialogues|.*_(?:uuid|ids|token|url|path)|.*(?:password|secret|phone_number|home_address))$/i
const empty=Object.freeze([])
const readText=x=>typeof x==='boolean'?(x?'是':'否'):Number.isFinite(x)?String(x):
 typeof x==='string'&&!['?','!','—','∅'].includes(x.trim())?x.trim():''
const text=x=>Array.isArray(x)?x.map(readText).filter(Boolean).join('、'):readText(x)
const titleKeys=['name','title','instance_name','label','matrix_name','proposition','summary_text','shown_content','content']
function sheet(id,table){
 if(!Array.isArray(table?.fields)||table.phone_internal||privateSheets.has(id))return false
 if(helpers.has(id)||id===entities)return true
 if(!modelTableAllowed(id,table)||['REG','M','IV'].includes(table.partition))return false
 if(id.startsWith('X_'))return table.partition==='EXT'&&!['偏好与演出','宿主与投影'].includes(table.sheet)
 return !/^(?:M_|R_|T_SYS_|T_PREF_)/.test(id)
}
function kindOf(table){
 if(table===events||table===summaries)return 'event'
 return table===people||table===entities||table.startsWith('T_STATIC_')?'dossier':'form'
}
function clock(row){
 if(!row)return ''
 const v=row.keys
 return text(v.original_text)||[['year','年'],['season','季'],['month','月'],['day','日'],['hour','时'],['minute','分']]
  .map(([key,unit])=>Number.isFinite(v[key])?v[key]+unit:'').filter(Boolean).join('')
}

// Cross-save selection needs only the name, owner and its access evidence.
// Preserve order among all exportable people before applying the name filter.
export function findShelfPeople(snapshot,query=''){
 const {source,schema,scope,meta,filter}=readerAccess(snapshot)
 const table=schema[people],name=table?.fields?.find(f=>f.key==='name')
 if(!name||!sheet(people,table)||!modelFieldAllowed(name,table)||typeof query!=='string')return empty
 const needle=normalizeIdentityName(query),results=[]
 let index=0
 for(const [id,raw] of Object.entries(source.tables?.[people]??{})){
  const row=filter(people,id,raw)
  if(!row||!Object.hasOwn(row.values,'name')||!['known','derived'].includes(row.states?.name)||!matrixRecordVisible(source,people,id,scope,meta)||
    !matrixFieldVisible(name,row,scope,people,source,id))continue
  const title=text(row.values.name)
  if(!title)continue
  if(normalizeIdentityName(title).includes(needle))results.push(Object.freeze({title,index}))
  index++
 }
 return Object.freeze(results)
}

// Pin the source history's reader projection. Never use a destination chat's
// identity, a persisted author index, raw messages or the journal's payloads.
function project(snapshot){
 const {source,schema,scope,filter}=readerAccess(snapshot)
 const tables={X_RECORD_META:source.tables?.X_RECORD_META??{}}
 for(const id of Object.keys(source.tables??{})){
  if(!sheet(id,schema[id]))continue
  const selected=Object.create(null)
  for(const [key,row] of Object.entries(source.tables[id]??{})){
   const projected=filter(id,key,row)
   if(projected)selected[key]=projected
  }
  tables[id]=selected
 }
 const state={schema,tables,runtime:{scope}}
 const atlas=createMatrixAtlas({state,revision:snapshot?.revision??snapshot?.local_revision??0},{scope})
 const catalog=atlas.catalog(),visible=new Map(catalog.map(row=>[row.id,row]))
 const titles=new Map(),aliases=new Map()
 // Only a verified origin edge can join an entity to a dossier. Withhold
 // proxies for hidden origins, even if their cached label remains readable.
 for(const row of catalog){
  if(helpers.has(row.sourceTable)||edges.has(row.sourceTable))continue
  if(row.sourceTable===entities){
   const id=row.id.slice(entities.length+1)
   if(tables[entities][id].values.origin_record_ref){
    const ref=row.keys.origin_record_ref,link=visible.has('M_FIELD_REFERENCES#'+ref)&&tables.M_FIELD_REFERENCES?.[ref]?.values
    if(link&&link.owner_table===entities&&link.owner_row_uuid===id&&link.owner_field==='origin_record_ref'){
     const target=link.target_table+'#'+link.target_row_uuid
     if(visible.has(target)&&link.target_table!==entities)aliases.set(row.id,target)
    }
    continue
   }
  }
  const value=titleKeys.map(k=>!row.refs[k]&&text(row.keys[k])).find(Boolean)
  titles.set(row.id,value||row.kind)
 }
 const target=id=>aliases.get(id)??id
 function reference(id){
  const row=visible.get(id)
  if(!row)return ''
  if(!helpers.has(row.sourceTable))return titles.get(target(id))??''
  const v=row.keys
  if(row.sourceTable==='M_WORLD_TIME')return clock(row)
  if(row.sourceTable==='M_FIELD_REFERENCES'||row.sourceTable==='M_LIST_VALUES'){
   const raw=tables[row.sourceTable][id.slice(row.sourceTable.length+1)].values
   if(raw.target_table||raw.target_row_uuid)return titles.get(target(raw.target_table+'#'+raw.target_row_uuid))??''
  }
  if(row.sourceTable==='M_QUANTITIES'&&readText(v.value)){
   const unit=visible.get('M_UNITS#'+v.unit_ref)
   return text(v.narrative)||[readText(v.value),text(unit?.keys.label)].filter(Boolean).join(' ')
  }
  return text(v.narrative??v.text_value??v.label??v.original_text??v.number_value??v.boolean_value)
 }
 const cards=new Map(),byId=new Map(),related=new Map()
 let personCount=0
 const prefix=crypto.randomUUID().slice(0,8)+'-'
 for(const row of catalog){
  if(!titles.has(row.id))continue
  const fields=[],atoms={},seen=new Map()
  for(const [key,value] of Object.entries(row.keys)){
   const label=row.labels[key],count=(seen.get(label)??0)+1
   seen.set(label,count)
   if(internal.test(key)||!row.refs[key]&&/(?:_ref|_id)$/.test(key))continue
   let shown
   if(row.refs[key]){
    const path=count===1?label:label+'〔'+count+'〕'
    const parts=row.paths.filter(x=>x.path[0]===path).map(x=>reference(x.id)).filter(Boolean)
    shown=parts.join('、')
    if(row.refs[key]==='M_LIST_VALUES')atoms[key]=parts
   }else shown=text(value)
   if(shown)fields.push(Object.freeze({key,label,value:shown}))
  }
  if(!fields.length)continue
  const id=prefix+cards.size,tableKey=row.sourceTable
  const person=tableKey===people&&fields.some(x=>x.key==='name')
  const summary=Object.freeze({id,kind:kindOf(tableKey),title:titles.get(row.id),table:row.kind,tableKey,person})
  const entry={summary,fields:Object.freeze(fields),history:[],atoms}
  cards.set(row.id,entry);byId.set(id,entry)
  if(person)personCount++
 }

 // Index approved references once. Reuse the atlas chronology; equal names
 // are never evidence of participation, and links are not separate cards.
 for(const row of catalog){
  if(!cards.has(row.id)&&!edges.has(row.sourceTable))continue
  const keys=new Set([row.id,...row.paths.map(p=>target(p.id))].filter(k=>cards.has(k)))
  for(const key of keys)if(cards.get(key).summary.kind==='event'){
   if(!related.has(key))related.set(key,new Set())
   const links=related.get(key)
   for(const other of keys)links.add(other)
  }
 }
 const history=[]
 function append(card,time,body,links){
  const {id,title}=card.summary
  const item=Object.freeze({id:prefix+'h'+history.length,title,time,text:body,objectId:id})
  history.push(item)
  for(const key of links)cards.get(key).history.push(item)
 }
 const timeline=atlas.timeline().items.map(x=>[x.id,x.time.label])
 for(const row of catalog)if(row.sourceTable===summaries)timeline.push([row.id,''])
 for(const [key,time] of timeline){
  const card=cards.get(key)
  if(!card)continue
  const body=['spine_digest','summary_text','description','result'].map(k=>card.fields.find(f=>f.key===k)?.value).find(Boolean)
  append(card,time,body??'',related.get(key)??[key])
 }
 // Change records are evidence that a visible field changed, never permission
 // to read its previous contents, hidden references, reasons or conversation.
 const changes=new Map()
 for(const [logId,log] of Object.entries(source.tables?.T_SYS_CHANGE_LOG??{})){
  const v=filter('T_SYS_CHANGE_LOG',logId,log)?.values
  if(v?.commit_status!=='已提交'||v.sheet_id==='T_DYN_CLUES')continue
  const key=v.sheet_id+'#'+v.target_row_uuid,card=cards.get(key)
  if(!card||visible.get(key).refs[v.col_key])continue
  const field=card.fields.find(f=>f.key===v.col_key)
  if(!field||v.event_ref&&!cards.has(events+'#'+v.event_ref))continue
  const revision=Number(v.after_revision)
  if(!Number.isSafeInteger(revision)||revision<0)continue
  const group=JSON.stringify([key,revision,v.event_ref,v.story_time])
  if(!changes.has(group))changes.set(group,{key,card,revision,time:clock(visible.get('M_WORLD_TIME#'+v.story_time)),labels:new Set()})
  changes.get(group).labels.add(field.label)
 }
 for(const {key,card,time,revision,labels} of [...changes.values()].sort((a,b)=>a.revision-b.revision))
  append(card,time||'修订 '+revision,'更新了「'+[...labels].join('」「')+'」',[key])
 const all=Object.freeze(Array.from(byId.values(),x=>x.summary))
 const lists=new Map(['dossier','form','event'].map(kind=>[kind,Object.freeze(all.filter(x=>x.kind===kind))]))
 for(const card of byId.values())Object.freeze(card.history)
 return {all,lists,byId,history:Object.freeze(history),personCount}
}

export function createArchiveShelfRecords(snapshot,{current=()=>true}={}){
 let closed=false,data
 const dispose=()=>{closed=true;data=null}
 function live(){
  if(!closed)try{if(current()===true)return !closed}catch{}
  dispose()
  return false
 }
 if(live()){data=project(snapshot);live()}
 function detail(id){
  const entry=live()&&data.byId.get(id)
  return entry?Object.freeze({...entry.summary,fields:entry.fields,history:entry.history}):null
 }
 // Build only the requested document. No subordinate record, attachment,
 // storage coordinate, sibling or history can travel with the selected row.
 function documentFor(id,onlyPerson){
  const entry=live()&&data.byId.get(id)
  if(!entry||onlyPerson&&!entry.summary.person)return null
  const {summary,fields,atoms}=entry
  const item={id,key:id,type:summary.person?'person':summary.kind,root:true,title:summary.title,label:summary.table,atoms,
   fields:Object.fromEntries(fields.map(x=>[x.key,x.label])),v:Object.fromEntries(fields.map(x=>[x.key,x.value]))}
  return immutableValue(dossierDocument({rows:[item],tags:{}},id,false),'ARCHIVE_SHELF_INVALID')
 }
 const person=id=>documentFor(id,true)
 function exportReading(id){
  const doc=documentFor(id,false)
  return doc?renderDossier(doc,'md'):null
 }
 function exportPerson(id,mode='yaml'){
  const doc=person(id)
  return doc?renderDossier(doc,mode):null
 }
 return Object.freeze({detail,person,exportPerson,exportReading,dispose,
  list:kind=>live()?(kind==null?data.all:data.lists.get(kind)??empty):empty,
  history:id=>live()?(id==null?data.history:data.byId.get(id)?.history??empty):empty,
  report:()=>live()?{records:data.all.length,dossiers:data.lists.get('dossier').length,
   forms:data.lists.get('form').length,events:data.lists.get('event').length,
   history:data.history.length,people:data.personCount,disposed:false}:
   {records:0,dossiers:0,forms:0,events:0,history:0,people:0,disposed:true}})
}

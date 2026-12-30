// Trusted rehearsal only. The original host owns the approval, pinned
// workspace and commit. This module never writes independently.
import {isDeepStrictEqual as equal} from 'node:util'
import {randomUUID} from 'node:crypto'

const T='T_PREF_WORLD_WORKSHOP'
const recordId=(api,book)=>api.stableId(['world-workshop','genesis/'+book])
const positive=x=>Number.isSafeInteger(x)&&x>0
const text=x=>typeof x==='string'&&!!x.trim()
const denied=()=>{throw Object.assign(Error('EDITION_LINK_REVIEW'),{code:'EDITION_LINK_REVIEW'})}
const check=x=>{if(!x)denied()}
const safe=read=>{try{return read()}catch{denied()}}
const uuid=x=>text(x)&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x)

// A local position chooses a row in ONE reviewed edition. Only a persisted
// personId links two positions in different editions.
function inspect(snapshot,api){
 const {book,version,library}=api.worldEditions(snapshot)
 const row=snapshot.state.tables[T]?.[recordId(api,book)]
 const links=row?.metadata?.editionLinks??[]
 check(Array.isArray(links))
 const byUid=new Map(),latest=new Map(),owners=new Map()
 const editions=new Map(library.map((item,index)=>[item.uid,{item,index}]))
 check(editions.size===library.length)
 let cursor=-1
 for(const item of links){
  const {bindingDigest,...binding}=item
  // Detect inconsistent stored links. Only a trusted host may issue a new
  // mapping. The checksum cannot authenticate an untrusted import.
  check(bindingDigest===api.digest([book,binding]))
  const {uid,workId,revision,people}=binding
  const source=editions.get(uid),index=source?.index
  check(text(uid)&&uuid(workId)&&positive(revision)&&index>cursor&&Array.isArray(people)&&people.length)
  cursor=index
  const previous=latest.get(workId)
  check(revision===(previous?.revision??0)+1&&item.digest===api.digest(source.item))
  const peopleSeen=new Set(),records=new Set()
  for(const {personId,record,editionDigest} of people){
   check(uuid(personId)&&positive(record)&&text(editionDigest)&&
    !records.has(record)&&!peopleSeen.has(personId))
   if(owners.has(personId))check(owners.get(personId)===workId&&previous?.people.some(x=>x.personId===personId))
   owners.set(personId,workId)
   records.add(record)
   peopleSeen.add(personId)
  }
  byUid.set(uid,item)
  latest.set(workId,item)
 }
 return {book,version,library,links,byUid,latest}
}

function member(snapshot,api,target){
 const list=api.worldCast(snapshot,target)
 check(list.length===1&&list[0].uid===target.uid&&list[0].record===target.record)
 return api.digest(list[0])
}

export function editionResolver({snapshot,api,current}){
 return selection=>safe(()=>{
  check(current()===true)
  const {book,version,byUid}=inspect(snapshot,api)
  const {uid,record}=selection
  const exact={contextKey:snapshot.contextKey,book,version,uid,record}
  check(equal(selection,exact))
  const item=byUid.get(uid),person=item?.people.find(p=>p.record===record)
  check(person&&person.editionDigest===member(snapshot,api,exact)&&current()===true)
  return {...exact,workId:item.workId,revision:item.revision,personId:person.personId,editionDigest:person.editionDigest}
 })
}

// Preview only the native workshop rows touched by this exact save.
function projected(snapshot,patch){
 const rows={...snapshot.state.tables[T]}
 for(const change of patch.changes){
  check(change.tableId===T&&!change.metadata)
  if(change.remove)delete rows[change.recordId]
  else rows[change.recordId]={...rows[change.recordId],values:change.values}
 }
 return {...snapshot,state:{...snapshot.state,tables:{...snapshot.state.tables,[T]:rows}}}
}

export function planEdition({snapshot,api,progress,expected,current,grant,decision}){
 return safe(()=>{
  const request=structuredClone(decision)
  const valid=()=>check(current()===true&&grant(structuredClone(request))===true)
  valid()
  const prior=inspect(snapshot,api)
  const {patch,version}=api.planWorkshop(snapshot,expected,progress)
  const next=projected(snapshot,patch)
  const {book,library}=api.worldEditions(next)
  const item=library.at(-1)
  check((!prior.book||book===prior.book)&&text(item.uid)&&equal(library.slice(0,-1),prior.library)&&
   !prior.library.some(x=>x.uid===item.uid))
  const change=patch.changes.find(c=>c.recordId===recordId(api,book))
  check(change&&!change.remove)
  check(equal(Object.keys(request).sort(),['people','previous']))
  const {previous,people}=request
  const old=prior.byUid.get(previous)
  check(previous===null||(old&&old===prior.latest.get(old.workId)))
  const cast=api.worldCast(next).filter(p=>p.uid===item.uid)
  check(Array.isArray(people)&&people.length>0&&cast.length===people.length)
  const selected=new Set(),used=new Set(),chosen=[]
  for(const choice of people){
   check(equal(Object.keys(choice).sort(),['from','record']))
   const {record,from}=choice
   check(positive(record)&&!selected.has(record))
   selected.add(record)
   if(from!==null){
    const parent=old?.people.find(p=>p.personId===from)
    check(parent&&!used.has(from))
    used.add(from)
    check(parent.editionDigest===member(snapshot,api,{contextKey:snapshot.contextKey,
     book,version:prior.version,uid:previous,record:parent.record}))
   }
   const target={contextKey:next.contextKey,book,version,uid:item.uid,record}
   chosen.push({record,personId:from??randomUUID(),editionDigest:member(next,api,target)})
  }
  const entry={uid:item.uid,workId:old?.workId??randomUUID(),revision:(old?.revision??0)+1,
   digest:api.digest(item),people:chosen}
  entry.bindingDigest=api.digest([book,entry])
  change.metadata={editionLinks:[...structuredClone(prior.links),entry]}
  valid()
  // Retry the exact submitted request. Never reallocate IDs on retry.
  return ()=>safe(()=>{valid();return structuredClone(patch)})
 })
}

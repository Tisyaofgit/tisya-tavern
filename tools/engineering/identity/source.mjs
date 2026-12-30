// Trusted preflight only. The original book gateway resolves UID, parses
// the canonical definition and owns the dependency closure. Never take these
// references from a prompt. Check the source again before the host commits.
import {readScope} from '../atlas/sources.mjs'

const text=x=>typeof x==='string'&&!!x.trim()
const uid=x=>text(x)||Number.isSafeInteger(x)&&x>=0
const key=({tableId,recordId})=>JSON.stringify([tableId,recordId])
const valid=x=>text(x?.book)&&uid(x.uid)&&text(x.definitionId)&&Number.isSafeInteger(x.version)&&
 x.version>0&&text(x.digest)&&text(x.definitionDigest)
const unavailable=()=>({status:'unavailable'})
const review=()=>({status:'review'})

// Native sourceArchives entry without prose or definition values.
export function sourceProof(document,digest){
 try{
  const {book,uid,entry,definition:d}=document
  if(entry.uid!==uid||d.format!=='tisya.matrix-definition/1'||document.digest!==digest({book,entry})||
     digest(JSON.parse(entry.content))!==digest(d)||!['world','character'].includes(d.kind))return null
  const records=d.matrix.changes.map(({tableId,recordId})=>({tableId,recordId}))
  const proof={book,uid,definitionId:d.id,version:d.revision,digest:document.digest,
   definitionDigest:digest(d),operationId:d.operationId??null,kind:d.kind,records}
  if(!valid(proof)||!records.length||!records.every(r=>text(r.tableId)&&text(r.recordId))||
     new Set(records.map(key)).size!==records.length)return null
  return proof
 }catch{return null}
}

function decide(state,api,scope,meta,source,{tableId,recordId}){
 if(!text(tableId)||!text(recordId)||!Object.hasOwn(state.schema,tableId)||
    !Object.hasOwn(state.tables,tableId)||api.programOwnedTable(tableId,state.schema[tableId])||
    Object.hasOwn(Object.prototype,recordId))return review()
 const records=state.tables[tableId]
 // Runtime.removeRecord leaves metadata. Never resurrect such a coordinate
 // simply because an older document still has it in its list.
 if(!Object.hasOwn(records,recordId)){
  return meta.has(tableId+'#'+recordId)?review():{status:'create'}
 }
 const binding=meta.get(tableId+'#'+recordId)
 if(!binding?.scope_branch_id||!binding.scope_session_id||
    api.matrixRecordVisible(state,tableId,recordId,scope,meta)!==true)return unavailable()
 const row=records[recordId],prior=row.metadata?.sourceDefinition
 if(row.values?.row_uuid!==recordId||row.states?.row_uuid!=='known'||!valid(prior))return review()
 const {identity}=api.objectArchiveIdentity(state,tableId,recordId)
 if(identity.kind!=='source'||identity.book!==source.book||identity.uid!==String(source.uid)||
    identity.definitionId!==source.definitionId||identity.table!==tableId||identity.record_id!==recordId)return review()
 // A newer edition is a review of the SAME source. An unchanged definition
 // may be reused even after unrelated presentation metadata changed.
 if(prior.version!==source.version||prior.definitionDigest!==source.definitionDigest)return review()
 return {status:'reuse'}
}

// A single visibility index for the complete set of verified definitions.
// All or nothing: withhold even the independent creation candidates if one
// record is disputed. The host still validates the proposed rows and edges.
export function sourcePlan({state,scope,api,current,sources,metadata}){
 try{
  if(current()!==true||scope.audience!=='author'||!(scope=readScope(state,scope)))return unavailable()
  if(!Array.isArray(sources)||!sources.length)return review()
  const meta=metadata??api.matrixRecordIndex(state),seen=new Set(),owners=new Set(),items=[]
  if(meta.size!==Object.keys(state.tables.X_RECORD_META??{}).length)return unavailable()
  // Verify a moved or renumbered definition even when none of its new
  // coordinates are occupied. One scan per adoption, never one per row.
  const ownerKey=s=>JSON.stringify([s.book,String(s.uid)])
  const original=new Map()
  for(const [tableId,table] of Object.entries(state.tables)){
   for(const [recordId,row] of Object.entries(table)){
    const ref=row.metadata?.sourceDefinition
    if(!ref)continue
    const id=ownerKey(ref)
    if(!original.has(id))original.set(id,[])
    original.get(id).push({ref,record:{tableId,recordId}})
   }
  }
  // A surviving receipt may block a second adoption after deletion. It
  // cannot grant permission to reuse a row without its own matching origin.
  const history=new Set()
  for(const receipt of Object.values(state.runtime.receipts??{})){
   const saved=receipt.result?.source
   for(const ref of [saved?.sourceArchive,...(saved?.sourceArchive?.entries??[]),...(saved?.sourceArchives??[])]){
    if(!ref?.book||!uid(ref.uid))continue
    const id=ownerKey(ref)
    history.add(id)
   }
  }
  for(const source of sources){
   if(!valid(source)||!Array.isArray(source.records)||!source.records.length)return review()
   const owner=ownerKey(source)
   if(history.has(owner)&&!original.has(owner))return review()
   const requested=new Set(source.records.map(key))
   for(const {ref,record} of original.get(owner)??[]){
    if(!requested.has(key(record))||ref.definitionId!==source.definitionId||ref.version!==source.version||
       ref.definitionDigest!==source.definitionDigest)return review()
   }
   if(owners.has(owner))return review()
   owners.add(owner)
   for(const record of source.records){
    if(seen.has(key(record)))return review()
    seen.add(key(record))
    const result=decide(state,api,scope,meta,source,record)
    if(!['create','reuse'].includes(result.status))return result
    items.push({tableId:record.tableId,recordId:record.recordId,status:result.status})
   }
  }
  return current()===true?{status:'ready',items}:unavailable()
 }catch{return unavailable()}
}

export function sourceDecision({source,tableId,recordId,...options}){
 const plan=sourcePlan({...options,sources:[source]})
 if(plan.status!=='ready')return plan
 const row=plan.items.find(r=>r.tableId===tableId&&r.recordId===recordId)
 return row?{status:row.status}:review()
}

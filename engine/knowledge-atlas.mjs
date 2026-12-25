// The catalog is a projection, never another knowledge store. The host
// provides current actor-bound evidence; only approved cards reach a view.
import {stableId} from './common.mjs'
import {validateCondition,validKey} from './condition-engine.mjs'
import {knowledgeConditionValue} from './knowledge-retrieval.mjs'
import {objectArchiveIdentity,OBJECT_ARCHIVE_TABLES} from './object-archive.mjs'
import {matrixRecordIndex} from './prompt-boundary.mjs'
import {projectMatrixAtlasRecord} from '../tables/matrix-atlas.js'

const domain=['world_ref','session_ref','branch_ref']
const binding=[...domain,'channel','actor','now','revision']
const own=(x,k)=>x!=null&&Object.hasOwn(x,k)
const same=(a,b,keys)=>keys.every(k=>own(a,k)&&own(b,k)&&a[k]===b[k])
const number=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const text=(x,n=256)=>typeof x==='string'&&!!x.trim()&&x.length<=n
const fields=(x,keys)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).every(k=>keys.includes(k))
const normalize=x=>x.normalize('NFKC').trim().toLowerCase()
const check=x=>{if(!x)throw Object.assign(Error('Invalid knowledge atlas'),{code:'KNOWLEDGE_ATLAS_RULE'})}
const allow=(c,g)=>knowledgeConditionValue(c,g)===true
function compile(id,scope,entries,registry){
 check(text(id)&&fields(scope,[...domain,'channel'])&&[...domain,'channel'].every(k=>text(scope[k])))
 check(Array.isArray(entries)&&entries.length<=50000)
 const rows=new Map(),index=new Map(),children=new Map()
 for(const r of structuredClone(entries)){
  check(fields(r,['key','parent','group','level','when','detailWhen','links','object','pin']))
  check(validKey(r.key)&&!rows.has(r.key)&&text(r.group,80)&&number(r.level,99))
  validateCondition(r.when,registry)
  if(own(r,'detailWhen'))validateCondition(r.detailWhen,registry)
  if(own(r,'parent'))check(validKey(r.parent))
  if(own(r,'pin'))check(text(r.pin))
  if(own(r,'object')){
   const o=r.object
   check(fields(o,['table','record','archive'])&&OBJECT_ARCHIVE_TABLES.includes(o.table)&&text(o.record)&&text(o.archive))
  }
  if(own(r,'links'))check(Array.isArray(r.links)&&r.links.length<=128&&r.links.every(validKey))
  r.ref=stableId(['knowledge-atlas',id,scope,r.key])
  r.peers=new Set()
  rows.set(r.key,r);index.set(r.ref,r)
  const parent=r.parent??null
  if(!children.has(parent))children.set(parent,[])
  children.get(parent).push(r.key)
 }
 for(const r of rows.values()){
  let q=r,depth=0
  while(q.parent){q=rows.get(q.parent);check(q&&++depth<=64)}
  for(const key of [...(r.links??[]),...(r.parent?[r.parent]:[])]){
   check(rows.has(key)&&key!==r.key)
   r.peers.add(key);rows.get(key).peers.add(r.key)
  }
 }
 return {rows,index,children}
}
const valid=f=>binding.slice(0,5).every(k=>text(f[k]))&&number(f.now)&&number(f.revision)&&
 same(f,f.state?.runtime?.scope,domain)&&f.revision===f.state?.runtime?.revision

// frame() returns the authenticated scope and live Matrix state. Access grants
// are per source version. A different reading purpose uses a different channel.
// cover(), detail() and point() are trusted projections, never raw source rows.
export function bindKnowledgeAtlas({id,scope,entries,registry={},frame,access,cover,detail,point,connect}){
 const area={...scope},book=compile(id,area,entries,registry)
 check([frame,access,cover].every(x=>typeof x==='function'))
 check([detail,point,connect].every(x=>x===undefined||typeof x==='function'))
 function read(fn,otherwise){
  try{
   const {state,...ctx}=frame(),f=Object.freeze(ctx)
   if(!same(f,area,[...domain,'channel'])||!valid({...f,state}))return otherwise
   const visible=new Map(),snapshot={state,revision:f.revision}
   const projection={...area,subject_ref:f.actor,audience:'character'}
   let meta
   function card(key){
    if(visible.has(key))return visible.get(key)
    visible.set(key,null)
    try{
     const r=book.rows.get(key)
     if(!r||r.parent&&!card(r.parent))return null
     const g={...access(key,f)}
     if(!same(f,g,binding)||g.key!==key||!text(g.version)||g.allowed!==true||g.revoked!==false||
      !number(g.clearance,99)||g.clearance<r.level||!allow(r.when,g))return null
     let name
     if(r.object){
      const {table,record,archive}=r.object
      const raw=state.tables?.[table]?.[record]
      if(!raw||['L2','L3','D','E','Access D','Access E'].includes(raw.values?.lock_level)||
       objectArchiveIdentity(state,table,record).archive_id!==archive)return null
      meta??=matrixRecordIndex(state)
      const data=projectMatrixAtlasRecord(snapshot,projection,meta,table,record)?.[1]
      if(!data)return null
      if(g.object===true&&text(data.keys.name)&&['known','derived'].includes(state.tables[table][record].states?.name))name=data.keys.name
     }
     const front=cover(key,f,g.version)
     if(!text(front?.title,160)||!text(front.summary,1024))return null
     const token=r.ref+'.'+stableId([r.ref,f.actor,g.version])
     const brief={id:token,group:r.group,title:front.title,summary:front.summary}
     if(r.parent){
      const parent=card(r.parent)
      if(connect?.(r.key,r.parent,f,g.version,parent.g.version)!==true)return null
      brief.parent=parent.brief.id
     }
     if(name)brief.object=name
     if(r.pin&&g.map===true&&point){
      const p=point(key,f,g.version)
      if(p?.id===r.pin&&number(p.x,100)&&number(p.y,100)&&p.x&&p.y)brief.point={x:p.x,y:p.y}
     }
     const aliases=Array.isArray(front.aliases)?front.aliases.filter(x=>text(x,120)):[]
     const hit={r,g,brief,aliases}
     visible.set(key,hit)
     return hit
    }catch{return null}
   }
   function resolve(token){
    if(!text(token,100))return null
    const r=book.index.get(token.split('.')[0]),hit=r&&card(r.key)
    return hit?.brief.id===token?hit:null
   }
   const result=fn({card,resolve,f})
   const end=frame()
   return end.state===state&&valid(end)&&same(f,end,binding)?result:otherwise
  }catch{return otherwise}
 }
 // Skip and count only after per-entry visibility and filtering. A folder
 // lookup never visits other branches; a missing parent cannot mean root.
 function browse(query,surface,parent,offset,limit){
  const empty={rows:[],more:false}
  if(typeof query!=='string'||query.length>256||!['catalog','map','objects'].includes(surface))return empty
  const needle=normalize(query)
  return read(({card,resolve})=>{
   const folder=parent===null?null:resolve(parent)?.r.key
   if(parent!==undefined&&folder===undefined)return empty
   const keys=parent===undefined?book.rows.keys():book.children.get(folder)??[]
   const rows=[]
   for(const key of keys){
    const hit=card(key)
    if(!hit)continue
    const b=hit.brief
    if(surface==='map'&&!b.point||surface==='objects'&&!b.object)continue
    if(needle&&![b.title,b.summary,b.group,b.object,...hit.aliases].some(x=>x&&normalize(x).includes(needle)))continue
    if(offset>0){offset--;continue}
    if(rows.length===limit)return {rows,more:true}
    rows.push(b)
   }
   return {rows,more:false}
  },empty)
 }
 const list=(query='',surface='catalog')=>browse(query,surface,undefined,0,Infinity).rows
 function page({query='',surface='catalog',parent=null,offset=0,limit=24}={}){
  return number(offset)&&number(limit,100)&&limit>0?browse(query,surface,parent,offset,limit):{rows:[],more:false}
 }
 function open(token){
  return read(({resolve,card,f})=>{
   const hit=resolve(token)
   if(!hit)return null
   const {r,g,brief}=hit,out={...brief,related:[]}
   if(detail&&g.detail===true&&r.detailWhen&&allow(r.detailWhen,g)){
    const body=detail(r.key,f,g.version)
    if(text(body,32000))out.body=body
   }
   // Both endpoints and the relationship itself must be visible.
   if(connect)for(const other of r.peers){
    const peer=card(other)
    if(peer&&connect(r.key,other,f,g.version,peer.g.version)===true){
     out.related.push({id:peer.brief.id,title:peer.brief.title})
    }
   }
   return out
  },null)
 }
 return Object.freeze({list,page,open})
}
export const knowledgeAtlasDataReader=(atlas,reader)=>async()=>{
 const base=await reader?.()
 try{
  const rows=atlas.list()
  return {...base,knowledgeAtlas:{stage:rows.length?'available':'empty',code:'KNOWLEDGE_ATLAS_SUMMARY',
   visible:rows.length,points:rows.filter(x=>x.point).length,objects:rows.filter(x=>x.object).length}}
 }catch{return {...base,knowledgeAtlas:{stage:'error',code:'KNOWLEDGE_ATLAS_DIAGNOSTIC'}}}
}

// Trusted host adapter for the two-history rehearsal. Context, observer,
// subject, permissions and storage come from the host, never a form payload.
import {isDeepStrictEqual as equal} from 'node:util'
import {personNames} from './names.mjs'
import {bindAuthor} from './author.mjs'

const fail=code=>{throw Object.assign(Error(code),{code})}
const check=(ok,code='ATLAS_HISTORY_STALE')=>{if(!ok)fail(code)}
const text=x=>typeof x==='string'&&!!x.trim()

export function bindHistory({context,api,storage,launch,scope,actor,audience,entity,granted}){
 const {chatKey,captureMessages,messageSignature,NS}=api
 const ctx=context(),meta=ctx.chatMetadata?.[NS],owner=meta?.chat_uid,contextKey=chatKey(ctx)
 check(text(owner)&&text(contextKey)&&meta.owner_chat_key===contextKey&&text(actor)&&text(entity))
 check(['reader','author'].includes(audience)&&!meta.binding_pending)
 const original=structuredClone(scope)
 const evidence=()=>captureMessages(context()).map(m=>[m.uid,m.role,messageSignature(m)])
 const proof=evidence()
 const current=permission=>{
  try{
   const c=context(),binding=c.chatMetadata?.[NS]
   return chatKey(c)===contextKey&&binding?.chat_uid===owner&&binding.owner_chat_key===contextKey&&
    !binding.binding_pending&&equal(evidence(),proof)&&granted(actor,audience,entity,'read')===true&&
    (permission==='read'||(audience==='author'&&granted(actor,audience,entity,permission)===true))
  }catch{return false}
 }
 const principal=api.digest([actor,original,proof])
 // Only user/system anchors in this exercise. A pending/reviewed assistant
 // turn needs its own adopted projection proof. Do not offer edits for it.
 const aligned=bundle=>equal(original,bundle.journal?.scope)&&
  proof.every(([,role])=>role==='user'||role==='system')&&
  equal(proof,bundle.journal.entries.filter(e=>e.role!=='manual').map(e=>[e.uid,e.role,e.signature]))

 async function read(active){
  const guard=()=>check(active()&&current('read'))
  guard()
  let head,synced=false,reads=0
  // Use native reconciliation even when the head looks unchanged. A
  // just-removed message can already have detached the last manual edit.
  const host=launch({
   async get(key){
    guard()
    check(key===owner&&++reads===1)
    const before=await storage.get(owner,{onProjectionHead:value=>{head=value}})
    guard()
    check(before&&head?.owner===owner&&head.revision===before.local_revision&&text(head.token))
    check(equal(before.state.runtime.scope,original)&&equal(before.journal.scope,original))
    synced=aligned(before)
    return before
   }
  })
  const view=await host.readDatabase()
  guard()
  check(head&&view?.revision===head.revision&&view.contextKey===contextKey&&equal(view.state.runtime.scope,original))
  const names=personNames({state:view.state,api,audience,entities:[entity],current:()=>active()&&current('read')})
  const selected=names.person(entity)
  const {token,revision}=head
  const result={token,revision,values:{}}
  if(!selected)return result
  const {card,link,destination}=selected
  result.values.person=card
  result.matches=query=>names.terms.resolve(query).id===entity
  if(synced&&current('edit')){
   result.open=({signal,active,committed})=>{
    const guard=p=>active()&&current(p)
    check(guard('edit'))
    const author=bindAuthor({api,owner,contextKey,signal,guard,scope:original,principal,aligned,launch,
     storage:{
      get:(...args)=>storage.get(...args),
      async commit(key,expected,next,options){
       check(guard('edit'))
       const ok=await storage.commit(key,expected,next,{...options,stillCurrent:()=>guard('edit')})
       // A real success belongs to this owner even if the originating view
       // has left while the backing store was returning its receipt.
       if(ok)committed()
       return ok
      }
     },notify:()=>{}})
    const job=author.editor({link,destination},{token,revision})
    return {apply:(intentRef,name)=>job.apply({intentRef,expected:revision,name}),close:job.close}
   }
  }
  return result
 }
 return Object.freeze({owner,read,current})
}

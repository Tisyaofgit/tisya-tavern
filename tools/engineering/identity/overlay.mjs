// Node only. Restrict the change to the expected in-memory A10 host.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function loadStable(root,overlay){
 const host=pathToFileURL(resolve(root,'engine/host.mjs')).href
 const original=overlay.get(host+'?a10')
 const anchor='assertObjectUniqueness(current.state,e.data,touched);'
 assert.equal(original.split(anchor).length,2,'Pinned host changed')
 const url=new URL('./operations.mjs',import.meta.url)
 const source='import {checkObjects} from '+JSON.stringify(url.href)+';\n'+original.replace(anchor,
  'checkObjects(current.state,e.data,touched,operationId,assertObjectUniqueness);')
 const candidate=host+'?stable'
 const handle=registerHooks({load(href,ctx,next){
  if(href===candidate)return {format:'module',shortCircuit:true,source}
  return next(href,ctx)
 }})
 try{return await import(candidate)}
 finally{handle.deregister()}
}

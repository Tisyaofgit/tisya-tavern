// Node-only overlay shared by the pinned A10 and dispatch rehearsals.
// A user's source fields cannot grant permission to schedule index maintenance.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {registerHooks} from 'node:module'
const approved=new WeakMap()
export function takeMaintenance(changes){
 const rows=approved.get(changes)??[]
 approved.delete(changes)
 return rows
}
export function maintenanceChanges(targets){
 const changes=[]
 approved.set(changes,structuredClone(targets))
 return changes
}
export async function loadTrial(root){
 const url=path=>pathToFileURL(resolve(root,path)).href
 const source=file=>readFileSync(resolve(root,file),'utf8')
 const host='engine/host.mjs',index='tables/matrix-atlas-index.mjs'
 function swap(text,before,after){
  assert.equal(text.split(before).length,2,'Product shape changed')
  return text.replace(before,()=>after)
 }
 // Leave the original ordered changes, permissions, history, receipt counts and business writes intact.
 // Reduce just the validation targets by final existence before validating surviving rows.
 let candidate=swap(source(host),"from '../tables/matrix-atlas-index.mjs';","from '../tables/matrix-atlas-index.mjs?a10';")
 candidate=swap(candidate,'// Entity summaries are derived','const indexChanges=[...touched,...takeMaintenance(changes)];\n   // Entity summaries are derived')
 candidate=swap(candidate,"if(typeof name==='string')e.set(['T_SYS_ENTITIES',rid,'name',[]],name,'derived');",`if(typeof name==='string'){
   const changed=row.values.name!==name||row.states.name!=='derived';
   if(changed)e.set(['T_SYS_ENTITIES',rid,'name',[]],name,'derived');
   if(changed)indexChanges.push({tableId:'T_SYS_ENTITIES',recordId:rid});
 }`)
 candidate=swap(candidate,'updateMatrixAtlasIndex(e,{changes:touched,operationId','updateMatrixAtlasIndex(e,{changes:indexChanges,operationId')
 candidate=swap(candidate,'for(const change of touched){if(change.remove)continue;const tid=change.tableId??change.table,rid=change.recordId??change.id,row=e.record(tid,rid);',
  `const finalRows=new Map();
   for(const c of touched){
     const tableId=c.tableId??c.table,recordId=c.recordId??c.id;
     finalRows.set(JSON.stringify([tableId,recordId]),{tableId,recordId});
   }
   for(const {tableId:tid,recordId:rid} of finalRows.values()){
     if(!Object.hasOwn(e.rows(tid),rid))continue;
     const row=e.record(tid,rid);`)
 const patchIndex=swap(source(index),'const seen=new Set();for(const change of touched){',
  'const seen=new Set();for(const change of touched){change.remove=!Object.hasOwn(state.tables[change.tableId]??{},change.recordId);')
 candidate="import {takeMaintenance} from "+JSON.stringify(import.meta.url)+";\n"+candidate
 const overlay=new Map([[url(host)+'?a10',candidate],[url(index)+'?a10',patchIndex]])
 const handle=registerHooks({load(href,ctx,next){
  if(overlay.has(href))return {format:'module',shortCircuit:true,source:overlay.get(href)}
  return next(href,ctx)
 }})
 try{return {trial:await import(url(host)+'?a10'),overlay}}
 finally{handle.deregister()}
}

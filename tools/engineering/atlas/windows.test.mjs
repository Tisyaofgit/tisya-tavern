import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createWindows} from './windows.mjs'
import {diagnosticReader} from './diagnostics.mjs'
import {compileTerms} from '../base/terms.mjs'

function fixture(){
 const hub=createWindows(),events=[]
 const view=hub.window(v=>events.push(v?.name??null))
 const binding=(owner,name,custom={})=>({owner,current:()=>true,
  read:async()=>({revision:3,token:'private-token',values:{person:{name}}}),...custom})
 return {view,events,binding,hub}
}
test('switch masks synchronously. Leaving and reentering the original owner cannot revive an earlier read',async()=>{
 const {view,events,binding,hub}=fixture()
 await view.show(binding('a','one'))
 const entered=Promise.withResolvers(),release=Promise.withResolvers()
 const pending=view.show(binding('b','hidden',{async read(){
  entered.resolve()
  await release.promise
  return {revision:3,token:'private-token',values:{person:{name:'late'}}}
 }}))
 assert.equal(events.at(-1),null)
 await entered.promise
 await view.show(binding('a','two'))
 release.resolve()
 assert.equal(await pending,false)
 assert.equal(events.at(-1),'two')
 assert.equal(events.includes('late'),false)
 assert.equal(view.matches('one'),false)
 view.close()
 assert.deepEqual(hub.report(),{windows:0})
 await assert.rejects(view.show(binding('a','closed')),{code:'ATLAS_HISTORY_STALE'})
})
test('revoking and restoring the same principal does not restore the old submission or search',async()=>{
 const {view,events,binding}=fixture()
 let allow=true,attempts=0
 const b=binding('a','one',{current:()=>allow,read:async()=>({revision:1,token:'private',
  values:{person:{name:'one'}},matches:query=>query==='private-alias',
  open:()=>({apply(){attempts++},async close(){}})})})
 assert.equal(await view.show(b),true)
 const original=view.form()
 assert.equal(view.matches('private-alias'),true)
 allow=false
 assert.equal(view.matches('one'),false)
 assert.equal(events.at(-1),null)
 assert.equal(view.matches('private-alias'),false)
 allow=true
 await view.show(b)
 await assert.rejects(original.save('op','changed'),{code:'ATLAS_HISTORY_STALE'})
 assert.equal(attempts,0)
 view.close()
})
test('an owner change clears just the affected windows, failed or missing sources stay blank',async()=>{
 const {view,events,binding,hub}=fixture()
 const other=hub.window(()=>{})
 await view.show(binding('one','a'))
 await other.show(binding('two','b'))
 hub.changed('one')
 assert.equal(events.at(-1),null)
 assert.equal(other.matches('b'),true)
 assert.equal(await view.show(binding('one','a',{read:async()=>{throw Error('PRIVATE')}})),false)
 assert.equal(await view.show(binding('one','a',{read:async()=>({revision:3,token:'private',values:{}})})),false)
 assert.equal(events.at(-1),null)
 other.close()
 view.close()
 assert.equal(hub.report().windows,0)
})
test('unified report accepts only window and vocabulary counters. An expired inspector receives neither',async()=>{
 const {safeDataInspection,collectInspectionReport}=await import(pathToFileURL(resolve(process.env.TISYA_PRODUCT||'.','inspection-report.js')))
 const {view,binding}=fixture()
 let active=true
 const current=()=>active
 const terms=compileTerms({entries:[{id:'PRIVATE',label:'PRIVATE_LABEL',aliases:['PRIVATE_ALIAS']}],
  normalize:s=>s.trim(),current})
 const readData=diagnosticReader({safeDataInspection,obtain:()=>null,current,view,terms,options:{},api:{}})
 const read=async()=> (await collectInspectionReport({readData})).data.report
 assert.equal((await read()).atlasWindow.status,'empty')
 await view.show(binding('PRIVATE','PRIVATE_NAME'))
 terms.resolve('PRIVATE_LABEL')
 const result=await read()
 assert.equal(result.atlasWindow.report.shown,1)
 assert.equal(result.terms.report.queries,1)
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|private-token/)
 active=false
 const stale=await read()
 assert.equal(stale.terms,undefined)
 assert.equal(stale.atlasWindow,undefined)
 view.close()
})
